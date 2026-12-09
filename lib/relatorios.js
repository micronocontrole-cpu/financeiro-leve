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
  const of = detectarIFoodOficial(linhas);
  if (of) return { tipo: 'ifood-' + of.formato, det: of.cab };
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
export function conferirRepasses(previstos, movs, maquininha, fonte) {
  if (!previstos || !previstos.length || !movs || !movs.length) return null;
  const prev = previstos.map(function (p) { return { data: deIso(p.d), valor: p.v, parcela: p.p || 0, venda: { data: deIso(p.vd), mod: p.m } }; });
  const cred = movs.filter(function (x) { return x.valor > 0; }).map(function (x) { return { data: deIso(x.data), valor: x.valor, desc: x.desc || '' }; });
  if (!cred.length) return null;
  const datas = movs.map(function (x) { return x.data; }).sort();
  const r = Conciliador.conciliar(prev, { creditos: cred, fim: deIso(datas[datas.length - 1]) }, { folga: fonte === 'ifood' ? 1 : 3 });
  const ehIfood = fonte === 'ifood';
  const L = [ehIfood ? '🛵🏦 *Repasses do iFood no banco*' : '💳🏦 *Repasses da maquininha no banco*', 'Devia ter caído: ' + fmt(r.devia) + '. Caiu: ' + fmt(r.caiu) + '.'];
  if (r.qtd.ok) L.push('✅ ' + r.qtd.ok + (r.qtd.ok === 1 ? ' repasse certo.' : ' repasses certos.'));
  const prob = r.grupos.filter(function (g) { return g.status === 'menos' || g.status === 'naocaiu'; });
  if (prob.length) {
    L.push('⚠️ *Faltou dinheiro:* ' + fmt(r.confirmado + r.provavel) + (r.provavel ? ' (' + fmt(r.provavel) + ' precisa confirmar no ' + (ehIfood ? 'portal do iFood' : 'app da maquininha') + ')' : ''));
    prob.slice(0, 6).forEach(function (g) { L.push('• ' + dm(g.data) + ': devia ' + fmt(g.valor) + ', caiu ' + fmt(g.caiu || 0) + (g.certeza === 'provavel' ? ' (confira)' : '')); });
    const pior = prob.filter(function (g) { return g.certeza === 'confirmada'; })[0] || (ehIfood ? prob[0] : null);
    if (pior) L.push('', ehIfood ? 'Mensagem pronta para o suporte do iFood:' : 'Mensagem pronta para a maquininha:', ehIfood ? 'Olá! O repasse previsto para ' + dm(pior.data) + ', no valor de ' + fmt(pior.valor) + ', ' + (pior.status === 'menos' ? 'caiu só ' + fmt(pior.caiu) + ' na minha conta.' : 'não caiu na minha conta.') + ' Podem verificar e me mandar o comprovante, por favor?' : Conciliador.textoCobranca(pior, maquininha || ''));
  } else if (r.devia) L.push('Tudo o que já devia ter caído, caiu. 🙌');
  if (r.aguardando) L.push('⏳ ' + fmt(r.aguardando) + ' ainda vão cair depois do fim desse extrato.');
  if (r.sobras && r.sobras.length && r.filtrouAdquirente) L.push('❓ ' + r.sobras.length + ' crédito(s) ' + (ehIfood ? 'do iFood' : 'da maquininha') + ' no banco sem repasse correspondente. Pode ser venda de outro período ou de vale-refeição: deixei para você identificar.');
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

/* ===== iFood: formatos oficiais do Portal do Parceiro =====
   1) Relatório de conciliação (financeiro): uma linha por lançamento, com tipo_lancamento, descricao_lancamento, valor,
      base_calculo, percentual_taxa, data_repasse_esperada e impacto_no_repasse. O repasse de cada data é a soma dos
      lançamentos com impacto SIM. Venda em vale-refeição entra com impacto NÃO: o dinheiro vem pela empresa do vale,
      não pelo iFood, que só desconta comissão e taxas. Promoção da loja também vem com NÃO (já sai do valor da venda).
   2) Relatório de pedidos: uma linha por pedido, com valor dos itens, taxas e comissões e valor líquido. */
function semAc(x) { return String(x == null ? '' : x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }
function num(x) { if (typeof x === 'number') return x; const n = Motor.numero(x); return isNaN(n) ? 0 : n; }
function dataBR(x) {
  if (x instanceof Date) return x;
  if (typeof x === 'number' && x > 30000 && x < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.round(x) * 86400000); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); }
  const s = String(x || '').trim(); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if (m) return new Date(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2] - 1, +m[1]);
  const n = Number(s); return isFinite(n) && n > 30000 ? dataBR(n) : null;
}
function moda(lista) { const c = {}; let best = null; lista.forEach(function (v) { const k = (Math.round(v * 10) / 10).toFixed(1); c[k] = (c[k] || 0) + 1; if (best == null || c[k] > c[best]) best = k; }); return best == null ? null : +best; }

function cabecalho(linhas, exigidas) {
  for (let r = 0; r < Math.min(linhas.length, 15); r++) {
    const h = linhas[r].map(semAc);
    if (exigidas.every(function (e) { return h.some(function (x) { return x === e || x.indexOf(e) >= 0; }); })) {
      const ix = {}; h.forEach(function (x, i) { if (x && ix[x] == null) ix[x] = i; });
      const col = function (nome) { if (ix[nome] != null) return ix[nome]; for (let i = 0; i < h.length; i++) if (h[i].indexOf(nome) >= 0) return i; return -1; };
      return { linha: r, col: col };
    }
  }
  return null;
}

export function detectarIFoodOficial(linhas) {
  const c = cabecalho(linhas, ['tipo_lancamento', 'descricao_lancamento', 'valor', 'impacto_no_repasse']);
  if (c) return { formato: 'conciliacao', cab: c };
  const p = cabecalho(linhas, ['valor dos itens', 'taxas e comissoes', 'valor liquido', 'status final do pedido']);
  if (p) return { formato: 'pedidos', cab: p };
  return null;
}

export function conferirIFoodConciliacao(linhas, cab) {
  const C = cab.col, I = { tipo: C('tipo_lancamento'), desc: C('descricao_lancamento'), valor: C('valor'), base: C('base_calculo'), pct: C('percentual_taxa'),
    pedido: C('pedido_associado_ifood_curto'), repasse: C('data_repasse_esperada'), impacto: C('impacto_no_repasse'), metodo: C('metodo_pagamento'), fato: C('fato_gerador'), criado: C('data_criacao_pedido_associado') };
  const s = { vendas: 0, vendasFora: 0, comissao: 0, baseCom: 0, taxaPag: 0, baseTx: 0, servico: 0, entregas: 0, promoLoja: 0, promoIfood: 0, promoRede: 0, ocorrencias: 0, cancel: 0, ressarc: 0, outros: 0 };
  const pedidos = {}, pedidosVR = {}, repasses = {}, pctCom = [], pctTx = [], achados = [], ocorr = [];
  let ini = null, fim = null;
  for (let r = cab.linha + 1; r < linhas.length; r++) {
    const L = linhas[r]; if (!L) continue;
    const v = num(L[I.valor]); if (!v) continue;
    const tipo = semAc(L[I.tipo]), desc = semAc(L[I.desc]), imp = semAc(L[I.impacto]) === 'sim', met = semAc(L[I.metodo]), ped = I.pedido >= 0 ? String(L[I.pedido] || '') : '';
    const base = I.base >= 0 ? num(L[I.base]) : 0, pctInf = I.pct >= 0 ? num(L[I.pct]) : 0;
    const dc = I.criado >= 0 ? dataBR(L[I.criado]) : null; if (dc) { if (!ini || dc < ini) ini = dc; if (!fim || dc > fim) fim = dc; }
    if (imp && I.repasse >= 0) { const d = dataBR(L[I.repasse]); if (d) { const k = iso(d); repasses[k] = Math.round(((repasses[k] || 0) + v) * 100) / 100; } }
    if (/entrada financeira/.test(desc)) { if (imp) s.vendas += v; else { s.vendasFora += v; if (ped) pedidosVR[ped] = 1; } if (ped) pedidos[ped] = 1; continue; }
    if (/comissao/.test(desc)) {
      s.comissao += -v; s.baseCom += base;
      if (base > 0) { const real = -v / base * 100; pctCom.push(real); if (pctInf > 0 && -v - base * pctInf > 0.05) achados.push({ tipo: 'Comissão maior que o percentual informado', pedido: ped, dif: -v - base * pctInf }); }
      continue;
    }
    if (/taxa de transacao|pagamento online/.test(desc)) {
      s.taxaPag += -v; s.baseTx += base;
      if (base > 0) { pctTx.push(-v / base * 100); if (pctInf > 0 && -v - base * pctInf > 0.05) achados.push({ tipo: 'Taxa de transação maior que o percentual informado', pedido: ped, dif: -v - base * pctInf }); }
      if (/vale|dinheiro|entrega/.test(met) && /entrega/.test(met)) achados.push({ tipo: 'Taxa de pagamento online em pedido pago na entrega', pedido: ped, dif: -v });
      continue;
    }
    if (/taxa de servico/.test(desc)) { s.servico += -v; continue; }
    if (/entrega/.test(desc)) { s.entregas += -v; continue; }
    if (/promocao|subsidio/.test(desc) || /subsidio/.test(tipo)) { if (/loja/.test(desc)) s.promoLoja += -v; else if (/rede/.test(desc)) s.promoRede += v; else s.promoIfood += v; continue; }
    if (/ocorrencia/.test(tipo) || /ocorrencia/.test(desc)) { s.ocorrencias += -v; ocorr.push({ desc: /anuncio/.test(desc) ? 'Pacote de anúncios' : String(L[I.desc] || '').slice(0, 60), valor: -v }); continue; }
    if (/cancel/.test(tipo) || /cancel/.test(desc)) { if (v < 0) s.cancel += -v; else s.ressarc += v; continue; }
    if (/ressarc|indeniz|reembolso/.test(tipo + ' ' + desc)) { s.ressarc += v; continue; }
    s.outros += -v;
  }
  Object.keys(s).forEach(function (k) { s[k] = Math.round(s[k] * 100) / 100; });
  const refCom = moda(pctCom), refTx = moda(pctTx);
  const totalRep = Math.round(Object.keys(repasses).reduce(function (a, k) { return a + repasses[k]; }, 0) * 100) / 100;
  const L = ['🛵 *Conferi o relatório financeiro do iFood*', Object.keys(pedidos).length + ' pedidos' + (ini ? ' de ' + dm(ini) + ' a ' + dm(fim) : '') + '.',
    '💰 Vendas pagas pelo app: ' + fmt(s.vendas)];
  if (s.vendasFora) L.push('🍽️ Vendas em vale-refeição: ' + fmt(s.vendasFora) + ' (' + Object.keys(pedidosVR).length + ' pedidos). *Esse dinheiro não vem no repasse do iFood*: cai pela empresa do vale (Alelo, VR, Pluxee…). O iFood só desconta a comissão e as taxas.');
  L.push('', '*O que o iFood descontou:*');
  [['Comissão', s.comissao, s.baseCom ? s.comissao / s.baseCom * 100 : null], ['Taxa de transação', s.taxaPag, s.baseTx ? s.taxaPag / s.baseTx * 100 : null], ['Taxa de serviço (paga pelo cliente, fica com o iFood)', s.servico],
    ['Entregas do iFood', s.entregas], ['Promoções pagas pela loja', s.promoLoja], ['Anúncios e outras ocorrências', s.ocorrencias], ['Cancelamentos', s.cancel], ['Outros', s.outros]].forEach(function (x) {
    if (x[1] > 0.004) L.push('• ' + x[0] + ': ' + fmt(x[1]) + (x[2] != null ? ' (' + pct(x[2]) + ' em média)' : ''));
  });
  if (s.promoIfood > 0.004 || s.promoRede > 0.004 || s.ressarc > 0.004) L.push('➕ Créditos: ' + [s.promoIfood ? 'promoções pagas pelo iFood ' + fmt(s.promoIfood) : '', s.promoRede ? 'pela rede ' + fmt(s.promoRede) : '', s.ressarc ? 'ressarcimentos ' + fmt(s.ressarc) : ''].filter(Boolean).join(', '));
  const reps = Object.keys(repasses).sort();
  if (reps.length) { L.push('', '🏦 *Repasses previstos* (total ' + fmt(totalRep) + '):'); reps.slice(0, 8).forEach(function (k) { L.push('• ' + dm(deIso(k)) + ': ' + fmt(repasses[k])); }); }
  L.push('');
  // percentuais fora do padrão do próprio relatório
  const somaAch = Math.round(achados.reduce(function (a, x) { return a + x.dif; }, 0) * 100) / 100;
  if (achados.length) { L.push('⚠️ *' + achados.length + ' cobrança(s) acima do combinado*, somando ' + fmt(somaAch) + ':'); achados.slice(0, 5).forEach(function (x) { L.push('• ' + x.tipo + (x.pedido ? ' (pedido ' + x.pedido + ')' : '') + ': +' + fmt(x.dif)); }); }
  else L.push('✅ Comissão e taxas batem com os percentuais que o próprio iFood informou' + (refCom != null ? ' (comissão de ' + pct(refCom) + (refTx != null ? ', transação de ' + pct(refTx) : '') + ')' : '') + '.');
  if (ocorr.length) { L.push('', '🔎 *Vale conferir:*'); ocorr.slice(0, 3).forEach(function (o) { L.push('• ' + o.desc + ': ' + fmt(o.valor)); }); }
  if (reps.length) L.push('', '🏦 Me mande o *extrato do banco* do período que eu confiro se cada repasse caiu inteiro (o iFood às vezes divide o repasse em mais de um depósito no mesmo dia).');
  const previstos = reps.map(function (k) { return { d: k, v: repasses[k], vd: k, m: 'ifood', p: 0 }; });
  return { texto: L.join('\n'), previstos: previstos };
}

export function conferirIFoodPedidos(linhas, cab) {
  const C = cab.col, I = { itens: C('valor dos itens'), pago: C('total pago pelo cliente'), status: C('status final do pedido'), promoIf: C('incentivo promocional do ifood'), promoLoja: C('incentivo promocional da loja'),
    promoRede: C('incentivo promocional da rede'), servico: C('taxa de servico'), taxas: C('taxas e comissoes'), liq: C('valor liquido'), forma: C('forma de pagamento'), data: C('data e hora do pedido'), pedido: C('id curto do pedido') };
  const s = { ok: 0, cancel: 0, itens: 0, taxas: 0, promoLoja: 0, promoIfood: 0, liquido: 0, vr: 0, vrQtd: 0, entrega: 0, entregaQtd: 0 }, pcts = [], lista = [];
  let ini = null, fim = null;
  for (let r = cab.linha + 1; r < linhas.length; r++) {
    const L = linhas[r]; if (!L || !String(L[I.itens] || '').trim()) continue;
    const st = semAc(L[I.status]);
    if (/cancel/.test(st)) { s.cancel++; continue; }
    const itens = num(L[I.itens]), tx = Math.abs(num(L[I.taxas])), liq = num(L[I.liq]), forma = semAc(L[I.forma]);
    const d = I.data >= 0 ? dataBR(L[I.data]) : null; if (d) { if (!ini || d < ini) ini = d; if (!fim || d > fim) fim = d; }
    s.ok++; s.itens += itens; s.taxas += tx; s.promoLoja += Math.abs(num(L[I.promoLoja])); s.promoIfood += Math.abs(num(L[I.promoIf])); s.liquido += liq;
    if (/vale/.test(forma)) { s.vr += itens; s.vrQtd++; }
    if (/entrega|dinheiro|maquin/.test(forma) && !/app/.test(forma)) { s.entrega += itens; s.entregaQtd++; }
    if (itens > 0 && tx > 0) { const p = tx / itens * 100; pcts.push(p); lista.push({ p: p, pedido: String(L[I.pedido] || ''), itens: itens, tx: tx, d: d }); }
  }
  Object.keys(s).forEach(function (k) { s[k] = Math.round(s[k] * 100) / 100; });
  const ref = moda(pcts), acima = ref == null ? [] : lista.filter(function (x) { return x.p - ref > 1.0; }).map(function (x) { x.dif = Math.round((x.tx - x.itens * ref / 100) * 100) / 100; return x; }).sort(function (a, b) { return b.dif - a.dif; });
  const L = ['🛵 *Conferi o relatório de pedidos do iFood*', s.ok + ' pedidos concluídos' + (s.cancel ? ' (+' + s.cancel + ' cancelados)' : '') + (ini ? ' de ' + dm(ini) + ' a ' + dm(fim) : '') + ', ' + fmt(s.itens) + ' em itens.',
    '🧾 Taxas e comissões: *' + fmt(s.taxas) + '* (' + pct(s.itens ? s.taxas / s.itens * 100 : 0) + ' dos itens' + (ref != null ? ', o normal no seu relatório é ' + pct(ref) : '') + ')'];
  if (s.promoLoja) L.push('🎁 Promoções pagas pela loja: ' + fmt(s.promoLoja) + (s.promoIfood ? ' (o iFood bancou mais ' + fmt(s.promoIfood) + ')' : ''));
  L.push('💰 Valor líquido do período: ' + fmt(s.liquido));
  if (s.vrQtd) L.push('🍽️ ' + s.vrQtd + ' pedidos em vale-refeição (' + fmt(s.vr) + '): aparecem com líquido negativo porque o dinheiro vem pela empresa do vale, não pelo iFood. Confira se caiu na conta do vale.');
  if (s.entregaQtd) L.push('🤝 ' + s.entregaQtd + ' pedidos pagos na entrega (' + fmt(s.entrega) + '): esse dinheiro ficou com a loja; o iFood só desconta a comissão.');
  if (acima.length) L.push('', 'ℹ️ Pedidos pequenos pagam proporcionalmente mais, por causa das taxas fixas (entrega, mínimo por pedido). ' + acima.length + ' pedidos passaram de ' + pct(ref + 1) + '.');
  L.push('', 'Este relatório mostra o total por pedido. Para conferir *cobrança por cobrança* (comissão e taxa contra o percentual combinado) e o *repasse no banco*, mande o relatório *financeiro* (conciliação) do Portal do Parceiro e depois o extrato.');
  return { texto: L.join('\n') };
}

export { Motor, IFood, Conciliador };
