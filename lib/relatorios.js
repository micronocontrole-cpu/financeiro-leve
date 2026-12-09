/* Relatórios de venda no robô: maquininha (taxas e repasses) e iFood.
   Usa os mesmos motores das ferramentas do site (regras fixas, sem IA):
   auditoria-maquininha/motor.js, conferir/conciliador.js e app/ifood.js.
   Regras do dia a dia da conferência de cartões:
   - confere separado por tipo (débito, crédito, parcelado, voucher, Pix);
   - vale-refeição (Alelo, VR, Pluxee, Ticket) tem prazo e taxa próprios e pode cair por outro nome no extrato;
   - crédito que não se sabe de onde veio não vira venda: fica para o dono identificar;
   - venda online (iFood, 99Food, site) é conferida no relatório da plataforma, não no da maquininha. */
import Motor from '../auditoria-maquininha/motor.js';
import Conciliador from '../conferir/conciliador.js';
import IFood from '../app/ifood.js';
import { tabelasMarkdown } from './extrato.js';

const fmt = function (n) { return 'R$ ' + Motor.fmtBR(Math.abs(Number(n) || 0)); };
const pct = function (n) { return (Math.round((Number(n) || 0) * 100) / 100).toFixed(2).replace('.', ',') + '%'; };
function dm(d) { return d ? ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) : ''; }
function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function deIso(s) { const p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }

/* arquivo (CSV ou Excel) → linhas de tabela */
export async function linhasDoArquivo(env, bytes, mime, nome) {
  const n = String(nome || '').toLowerCase(), m = String(mime || '').toLowerCase();
  if (/\.(xlsx|xls|ods)$/.test(n) || /sheet|excel|opendocument\.spreadsheet/.test(m)) {
    if (!env.AI || !env.AI.toMarkdown) return [];
    try {
      const r = await env.AI.toMarkdown({ name: nome || 'relatorio.xlsx', blob: new Blob([bytes], { type: mime || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) });
      const x = Array.isArray(r) ? r[0] : r;
      return tabelasMarkdown((x && x.format !== 'error' && x.data) || '');
    } catch (e) { return []; }
  }
  let texto = '';
  try { texto = new TextDecoder('utf-8').decode(bytes); if (/�/.test(texto.slice(0, 4000))) texto = new TextDecoder('latin1').decode(bytes); } catch (e) { return []; }
  if (/<STMTTRN>/i.test(texto)) return [];
  return Motor.lerCSV(texto);
}

/* Descobre se as linhas são um relatório do iFood ou de vendas da maquininha. */
export function identificar(linhas, nome) {
  if (!linhas || linhas.length < 2) return null;
  const amostra = linhas.slice(0, 15).map(function (l) { return l.join(' '); }).join(' ') + ' ' + (nome || '');
  const fi = IFood.detectar(linhas);
  // modo "extrato" do iFood (tipo + valor) parece extrato de banco: só vale com número de pedido ou a palavra iFood
  if (fi.ok && (fi.modo === 'pedido' || fi.mapa.pedido >= 0 || /ifood/i.test(amostra))) return { tipo: 'ifood', det: fi };
  const fm = Motor.detectar(linhas);
  if (fm.ok) return { tipo: 'maquininha', det: fm };
  return null;
}

/* Maquininha: taxa de cada venda + o que deve cair no banco */
export function conferirMaquininha(linhas, det) {
  const v = Motor.vendas(linhas, det);
  if (!v.vendas.length) return { texto: 'Achei as colunas da maquininha, mas nenhuma venda válida. Confira se é o relatório de *vendas* do período.' };
  const a = Motor.auditar(v.vendas, {}, 0.05);
  const L = ['💳 *Conferi o relatório da maquininha*', a.qtd + ' vendas' + (a.inicio ? ' de ' + dm(a.inicio) + ' a ' + dm(a.fim) : '') + ', ' + fmt(a.bruto) + ' vendidos.',
    '🧾 Taxas pagas: *' + fmt(a.desconto) + '* (' + pct(a.taxaMedia) + ' em média)', '', '*Por tipo de venda:*'];
  a.grupos.forEach(function (g) {
    if (g.mod === 'outro') return;
    L.push('• ' + g.nome + ': ' + pct(g.ref) + (g.variacao ? ' (variou de ' + pct(g.min) + ' a ' + pct(g.max) + ')' : '') + ', ' + g.qtd + (g.qtd === 1 ? ' venda' : ' vendas'));
  });
  L.push('');
  if (a.acima.length) {
    L.push('⚠️ *' + a.acima.length + (a.acima.length === 1 ? ' venda pagou' : ' vendas pagaram') + ' taxa acima do normal*, somando ' + fmt(a.totalAcima) + '. As maiores:');
    a.acima.slice(0, 5).forEach(function (x) {
      L.push('• ' + dm(x.venda.data) + ' ' + (Motor.MODS[x.venda.mod] || '') + ' de ' + fmt(x.venda.bruto) + ': ' + pct(x.venda.taxa) + ' em vez de ' + pct(x.ref) + ' (+' + fmt(x.dif) + ')');
    });
    if (a.anualAcima) L.push('Nesse ritmo, isso dá uns ' + fmt(a.anualAcima) + ' por ano.');
  } else L.push('✅ Nenhuma venda com taxa fora do padrão.');
  L.push('', 'Comparei com a taxa que mais se repete no seu próprio relatório. Se a combinada com a maquininha for menor, a diferença é ainda maior: vale conferir o contrato.');
  if (a.grupos.some(function (g) { return g.mod === 'voucher'; })) L.push('🍽️ Vale-refeição (Alelo, VR, Pluxee, Ticket) tem prazo e taxa próprios. Se ele não aparece aqui, mande também o relatório de cada um.');
  // o que deve cair no banco (para cruzar quando o extrato chegar)
  let prev = [];
  const lv = Conciliador.lerVendas(linhas);
  if (lv.ok) prev = Conciliador.previstos(lv.vendas).map(function (p) { return { d: iso(p.data), v: p.valor, vd: iso(p.venda.data), m: p.venda.mod, p: p.parcela }; });
  if (prev.length) L.push('', '🏦 Agora me mande o *extrato do banco* do mesmo período (OFX é o melhor) que eu confiro se cada repasse caiu inteiro.');
  return { texto: L.join('\n'), previstos: prev, resumo: { qtd: a.qtd, bruto: a.bruto, taxas: a.desconto, acima: a.totalAcima } };
}

/* Cruza o que devia cair (guardado da maquininha) com os créditos do extrato do banco */
export function conferirRepasses(previstos, movs, maquininha) {
  if (!previstos || !previstos.length || !movs || !movs.length) return null;
  const prev = previstos.map(function (p) { return { data: deIso(p.d), valor: p.v, parcela: p.p || 0, venda: { data: deIso(p.vd), mod: p.m } }; });
  const cred = movs.filter(function (x) { return x.valor > 0; }).map(function (x) { return { data: deIso(x.data), valor: x.valor, desc: x.desc || '' }; });
  if (!cred.length) return null;
  const datas = movs.map(function (x) { return x.data; }).sort();
  const r = Conciliador.conciliar(prev, { creditos: cred, fim: deIso(datas[datas.length - 1]) });
  const L = ['💳🏦 *Repasses da maquininha no banco*', 'Devia ter caído: ' + fmt(r.devia) + '. Caiu: ' + fmt(r.caiu) + '.'];
  if (r.qtd.ok) L.push('✅ ' + r.qtd.ok + (r.qtd.ok === 1 ? ' repasse certo.' : ' repasses certos.'));
  const prob = r.grupos.filter(function (g) { return g.status === 'menos' || g.status === 'naocaiu'; });
  if (prob.length) {
    L.push('⚠️ *Faltou dinheiro:* ' + fmt(r.confirmado + r.provavel) + (r.provavel ? ' (' + fmt(r.provavel) + ' precisa confirmar no app da maquininha)' : ''));
    prob.slice(0, 6).forEach(function (g) { L.push('• ' + dm(g.data) + ': devia ' + fmt(g.valor) + ', caiu ' + fmt(g.caiu || 0) + (g.certeza === 'provavel' ? ' (confira)' : '')); });
    const pior = prob.filter(function (g) { return g.certeza === 'confirmada'; })[0];
    if (pior) L.push('', 'Mensagem pronta para a maquininha:', Conciliador.textoCobranca(pior, maquininha || ''));
  } else if (r.devia) L.push('Tudo o que já devia ter caído, caiu. 🙌');
  if (r.aguardando) L.push('⏳ ' + fmt(r.aguardando) + ' ainda vão cair depois do fim desse extrato.');
  if (r.sobras && r.sobras.length && r.filtrouAdquirente) L.push('❓ ' + r.sobras.length + ' crédito(s) da maquininha no banco sem venda correspondente. Pode ser venda de outro período ou de vale-refeição: deixei para você identificar.');
  return L.join('\n');
}

/* iFood: comissão, taxa de pagamento, mensalidade, promoções, cancelamentos */
export function conferirIFood(linhas, det) {
  const lido = IFood.ler(linhas, det);
  if (!lido || !lido.pedidos || (!lido.pedidos.length && !(lido.avulsos || []).length)) return { texto: 'Achei as colunas do iFood, mas nenhum pedido válido. Mande o relatório financeiro ou de pedidos do Portal do Parceiro.' };
  const c = IFood.conferir(lido, {}, 0.1), s = c.somas;
  const L = ['🛵 *Conferi o relatório do iFood*', s.pedidos + ' pedidos' + (s.cancelados ? ' (+' + s.cancelados + ' cancelados)' : '') + (c.inicio ? ' de ' + dm(c.inicio) + ' a ' + dm(c.fim) : '') + ', ' + fmt(s.bruto) + ' em vendas.'];
  if (c.sobraDe100 != null) L.push('💡 De cada R$ 100 vendidos, sobraram *R$ ' + Motor.fmtBR(c.sobraDe100) + '* (' + pct(c.efetivo) + ' ficaram com o iFood).');
  L.push('', '*Para onde foi:*');
  [['Comissão', s.comissao, c.refCom], ['Taxa de pagamento', s.taxaPag, c.refTx], ['Mensalidade', s.mensalidade], ['Promoções pagas pela loja', s.promoLoja], ['Anúncios', s.anuncios],
    ['Cancelamentos descontados', s.cancelamentos], ['Entrega cobrada', s.entregaCobrada], ['Antecipação', s.antecipacao], ['Outros descontos', s.outros]].forEach(function (x) {
    if (x[1] > 0) L.push('• ' + x[0] + ': ' + fmt(x[1]) + (x[2] != null ? ' (' + pct(x[2]) + ')' : ''));
  });
  L.push('');
  if (c.achados.length) {
    L.push('⚠️ *Cobranças acima do normal: ' + fmt(c.totalAchado) + '*');
    c.achados.slice(0, 5).forEach(function (x) { L.push('• ' + x.tipo + (x.pedido && x.pedido !== '—' ? ' no pedido ' + x.pedido : '') + (x.data ? ' (' + dm(x.data) + ')' : '') + ': +' + fmt(x.dif)); });
  } else L.push('✅ Comissão e taxa de pagamento dentro do padrão.');
  if (c.conferir.length) {
    L.push('', '🔎 *Vale conferir no portal:*');
    c.conferir.slice(0, 4).forEach(function (x) { L.push('• ' + x.tipo + (x.pedido && x.pedido !== '—' ? ' (pedido ' + x.pedido + ')' : '') + (x.valor ? ': ' + fmt(x.valor) : '')); });
  }
  L.push('', 'Comparei com a comissão e a taxa que mais se repetem no próprio relatório. Confira se batem com o seu plano no iFood.');
  return { texto: L.join('\n') };
}

export { Motor, IFood, Conciliador };
