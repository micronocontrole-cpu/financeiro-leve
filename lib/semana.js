/* Micro no Controle — contas a pagar semana a semana e conferências do banco guardadas.
   Usado pelo robô ("contas da semana", "planilha de contas", "conferência de novembro")
   e pelo portal (/painel/ e /api/planilha). Semana = segunda a domingo. */
import { planilhaXlsx } from './xlsx.js';
import { limparDesc } from './extrato.js';
import { abasContabeis, abaDasn } from './dasn.js';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
function brl(n) { return 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.'); }
function dm(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : ''; }
function soma(l) { return Math.round(l.reduce(function (a, x) { return a + Number(x.valor || 0); }, 0) * 100) / 100; }
function porData(a, b) { return (a.data || '9999') < (b.data || '9999') ? -1 : (a.data || '9999') > (b.data || '9999') ? 1 : 0; }
export function maisDias(iso, n) { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export function segunda(iso) { const d = new Date(iso + 'T12:00:00Z'); return maisDias(iso, -((d.getUTCDay() + 6) % 7)); }
function diaSemana(iso) { return DIAS[new Date(iso + 'T12:00:00Z').getUTCDay()]; }
export function nomeMes(mes) { return MESES[+mes.slice(5, 7) - 1] + ' de ' + mes.slice(0, 4); }
function rotuloSemana(ini) { return dm(ini) + ' a ' + dm(maisDias(ini, 6)); }

/* ---------- contas por semana ---------- */
export function contasPorSemana(lanc, hoje, nSemanas) {
  const n = nSemanas || 4, seg = segunda(hoje);
  const contas = (lanc || []).filter(function (l) { return l.tipo === 'conta'; });
  const abertas = contas.filter(function (l) { return !l.pago; });
  const comData = abertas.filter(function (l) { return l.data && !l.sem_data; });
  const vencidas = comData.filter(function (l) { return l.data < hoje; }).sort(porData);
  const semanas = [];
  for (let i = 0; i < n; i++) {
    const ini = maisDias(seg, 7 * i), fim = maisDias(ini, 6);
    const lista = comData.filter(function (l) { return l.data >= (i === 0 ? hoje : ini) && l.data <= fim; }).sort(porData);
    semanas.push({ inicio: ini, fim: fim, rotulo: i === 0 ? 'Esta semana' : i === 1 ? 'Próxima semana' : 'Daqui a ' + i + ' semanas', periodo: rotuloSemana(ini), contas: lista, total: soma(lista) });
  }
  const limite = maisDias(seg, 7 * n - 1);
  const depois = comData.filter(function (l) { return l.data > limite; }).sort(porData);
  const semData = abertas.filter(function (l) { return !l.data || l.sem_data; });
  const pagasSemana = contas.filter(function (l) { return l.pago && l.data && l.data >= seg && l.data <= hoje; }).sort(porData);
  return { hoje: hoje, vencidas: vencidas, totalVencidas: soma(vencidas), semanas: semanas, depois: depois, totalDepois: soma(depois),
    semData: semData, pagasSemana: pagasSemana, totalPagasSemana: soma(pagasSemana), totalAberto: soma(abertas) };
}

function linhaConta(l, mostrarDia) { return '• ' + (l.descricao || l.nome || 'Conta') + ' — ' + brl(l.valor) + (mostrarDia && l.data ? ' · ' + diaSemana(l.data) + ' ' + dm(l.data) : ''); }

export function textoSemanas(r) {
  const t = ['📅 *Contas a pagar, semana a semana*'];
  const bloco = function (titulo, lista, max, dia) {
    t.push('', titulo);
    lista.slice(0, max).forEach(function (l) { t.push(linhaConta(l, dia)); });
    if (lista.length > max) t.push('• … e mais ' + (lista.length - max));
  };
  if (r.vencidas.length) bloco('⚠️ *Vencidas:* ' + brl(r.totalVencidas), r.vencidas.map(function (l) { return Object.assign({}, l, { descricao: (l.descricao || 'Conta') + ' (venceu ' + dm(l.data) + ')' }); }), 6, false);
  r.semanas.forEach(function (s) {
    if (!s.contas.length) { t.push('', '📆 *' + s.rotulo + '* (' + s.periodo + '): nada a pagar'); return; }
    bloco('📆 *' + s.rotulo + '* (' + s.periodo + '): ' + brl(s.total), s.contas, 8, true);
  });
  if (r.depois.length) t.push('', '🗓️ Depois disso: ' + r.depois.length + (r.depois.length === 1 ? ' conta, ' : ' contas, ') + brl(r.totalDepois));
  if (r.semData.length) t.push('', '❓ Sem data: ' + r.semData.map(function (l) { return (l.descricao || 'Conta') + ' ' + brl(l.valor); }).slice(0, 4).join(', ') + (r.semData.length > 4 ? '…' : '') + '\nMe diga quando vence: "vence dia 10".');
  if (r.pagasSemana.length) t.push('', '✅ Pagas nesta semana: ' + r.pagasSemana.length + ' · ' + brl(r.totalPagasSemana));
  if (!r.vencidas.length && !r.semData.length && !r.depois.length && r.semanas.every(function (s) { return !s.contas.length; })) t.push('', 'Nenhuma conta em aberto. 🙌 Mande a foto do boleto quando chegar que eu anoto e te lembro.');
  return t.join('\n').slice(0, 4000);
}

/* Planilha: aba 1 com todas as contas (abertas e pagas nos últimos 3 meses), aba 2 com o total de cada semana. */
export function planilhaContas(lanc, hoje, negocio, comArquivo) {
  const arq = comArquivo || {};
  const desde = maisDias(hoje, -92);
  const contas = (lanc || []).filter(function (l) { return l.tipo === 'conta' && (!l.pago || (l.data && l.data >= desde)); }).slice().sort(porData);
  const linhas = contas.map(function (l) {
    const semData = !l.data || l.sem_data, sem = semData ? 'Sem data' : rotuloSemana(segunda(l.data)) + '/' + l.data.slice(0, 4);
    const sit = l.pago ? 'Paga' : semData ? 'Sem data' : l.data < hoje ? 'Vencida' : 'A pagar';
    return [sem, l.pago || semData ? '' : l.data, l.descricao || l.nome || 'Conta', Number(l.valor), sit, l.pago ? l.data : '', arq[l.id] ? 'sim' : ''];
  });
  const porSemana = {};
  contas.forEach(function (l) {
    if (!l.data || l.sem_data) return;
    const k = segunda(l.data); porSemana[k] = porSemana[k] || { aPagar: 0, pagas: 0, vencidas: 0, qtd: 0 };
    porSemana[k].qtd++;
    if (l.pago) porSemana[k].pagas += Number(l.valor); else if (l.data < hoje) porSemana[k].vencidas += Number(l.valor); else porSemana[k].aPagar += Number(l.valor);
  });
  const resumo = Object.keys(porSemana).sort().map(function (k) { const s = porSemana[k]; return [rotuloSemana(k) + '/' + k.slice(0, 4), s.qtd, s.aPagar, s.vencidas, s.pagas]; });
  return planilhaXlsx([
    { nome: 'Contas por semana', titulo: 'Contas a pagar' + (negocio ? ' — ' + negocio : '') + ' (gerada em ' + dm(hoje) + '/' + hoje.slice(0, 4) + ')',
      colunas: [{ titulo: 'Semana', largura: 22 }, { titulo: 'Vencimento', tipo: 'data', largura: 13 }, { titulo: 'Conta', largura: 34 }, { titulo: 'Valor', tipo: 'dinheiro', largura: 15 },
        { titulo: 'Situação', largura: 12 }, { titulo: 'Pago em', tipo: 'data', largura: 13 }, { titulo: 'Comprovante', largura: 13 }],
      linhas: linhas, total: 'Valor', totalRotulo: 'Total da lista' },
    { nome: 'Total por semana', titulo: 'Total de cada semana (segunda a domingo)',
      colunas: [{ titulo: 'Semana', largura: 22 }, { titulo: 'Contas', tipo: 'numero', largura: 9 }, { titulo: 'A pagar', tipo: 'dinheiro', largura: 15 },
        { titulo: 'Vencidas', tipo: 'dinheiro', largura: 15 }, { titulo: 'Pagas', tipo: 'dinheiro', largura: 15 }],
      linhas: resumo }
  ]);
}

/* ---------- conferências do banco (conciliação) ---------- */
/* Mês que mais aparece no extrato */
export function mesDoExtrato(movs) {
  const c = {}; (movs || []).forEach(function (m) { if (m && m.data) c[m.data.slice(0, 7)] = (c[m.data.slice(0, 7)] || 0) + 1; });
  return Object.keys(c).sort(function (a, b) { return c[b] - c[a] || (a < b ? 1 : -1); })[0] || '';
}

/* O que fica guardado de cada conferência (linha conciliacao:<tel>:<início>_<fim> em wa_mensagens) */
export function conferenciaParaGuardar(movs, r) {
  const chave = function (data, v, desc) { return data + '|' + Math.round(Math.abs(v) * 100) + '|' + String(desc || ''); };
  const pagas = {}, nao = {};
  r.pagas.forEach(function (p) { const k = chave(p.data, p.lanc.valor, p.desc); pagas[k] = (pagas[k] || []).concat([p]); });
  r.naoAnotadas.forEach(function (s) { const k = chave(s.data, s.v, s.desc); nao[k] = (nao[k] || 0) + 1; });
  const movimentos = (movs || []).filter(function (m) { return m && m.data && m.valor; }).slice().sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0; }).slice(0, 600).map(function (m) {
    let sit = 'Entrada', conta = '';
    if (m.valor < 0) {
      const k = chave(m.data, m.valor, m.desc);
      if (pagas[k] && pagas[k].length) { sit = 'Conta paga'; conta = pagas[k].shift().lanc.descricao || 'Conta'; }
      else if (nao[k]) { sit = 'Não estava anotada'; nao[k]--; }
      else sit = 'Já estava anotada';
    }
    return { data: m.data, desc: limparDesc(m.desc || ''), valor: Math.round(m.valor * 100) / 100, sit: sit, conta: conta };
  });
  return {
    mes: mesDoExtrato(movs), inicio: r.inicio, fim: r.fim, total: r.total, entradas: r.totalEntradas, saidas: r.totalSaidas,
    pagas: r.pagas.map(function (p) { return { conta: p.lanc.descricao || 'Conta', valor: Number(p.lanc.valor), data: p.data }; }),
    jaAnotadas: r.jaAnotadas, naoAnotadas: r.naoAnotadas.length, somaNaoAnotadas: soma(r.naoAnotadas.map(function (s) { return { valor: s.v }; })),
    movimentos: movimentos, quando: new Date().toISOString(), aplicado: ''
  };
}

export function idConferencia(tel, c) { return 'conciliacao:' + tel + ':' + c.inicio + '_' + c.fim; }

/* Resumo curto, sem a lista de movimentos (para o portal e para listar no robô) */
export function resumoConferencia(id, c) {
  return { id: id.split(':').slice(2).join(':'), mes: c.mes, inicio: c.inicio, fim: c.fim, total: c.total, entradas: c.entradas, saidas: c.saidas,
    pagas: (c.pagas || []).length, somaPagas: soma(c.pagas || []), jaAnotadas: c.jaAnotadas, naoAnotadas: c.naoAnotadas, somaNaoAnotadas: c.somaNaoAnotadas, aplicado: c.aplicado || '', quando: c.quando };
}

export function textoConferencias(lista, mes) {
  if (!lista.length) return '';
  const t = ['🏦 *Conferência do banco — ' + nomeMes(mes) + '*'];
  lista.forEach(function (c) {
    t.push('', '📄 Extrato de ' + dm(c.inicio) + ' a ' + dm(c.fim) + ' (' + c.total + ' movimentos)',
      '📥 Entradas: ' + brl(c.entradas) + '   📤 Saídas: ' + brl(c.saidas),
      '✅ Contas pagas encontradas: ' + (c.pagas || []).length + ((c.pagas || []).length ? ' · ' + brl(soma(c.pagas)) : ''),
      '👍 Saídas que já estavam anotadas: ' + (c.jaAnotadas || 0),
      '📝 Saídas que não estavam anotadas: ' + (c.naoAnotadas || 0) + (c.naoAnotadas ? ' · ' + brl(c.somaNaoAnotadas) : '') +
        (c.aplicado === 'tudo' ? ' (anotadas como gasto)' : c.aplicado === 'contas' ? ' (você escolheu não anotar)' : ''));
  });
  return t.join('\n');
}

export function planilhaConferencias(lista, mes, negocio) { return planilhaXlsx(abasConferencias(lista, mes, negocio)); }
export function abasConferencias(lista, mes, negocio) {
  const abas = [{
    nome: 'Resumo', titulo: 'Conferência do banco — ' + nomeMes(mes) + (negocio ? ' — ' + negocio : ''),
    colunas: [{ titulo: 'Extrato de', tipo: 'data', largura: 13 }, { titulo: 'Até', tipo: 'data', largura: 13 }, { titulo: 'Movimentos', tipo: 'numero', largura: 12 },
      { titulo: 'Entradas', tipo: 'dinheiro', largura: 15 }, { titulo: 'Saídas', tipo: 'dinheiro', largura: 15 }, { titulo: 'Contas pagas', tipo: 'numero', largura: 13 },
      { titulo: 'Já anotadas', tipo: 'numero', largura: 12 }, { titulo: 'Não anotadas', tipo: 'numero', largura: 13 }, { titulo: 'Valor não anotado', tipo: 'dinheiro', largura: 17 }],
    linhas: lista.map(function (c) { return [c.inicio, c.fim, c.total, c.entradas, c.saidas, (c.pagas || []).length, c.jaAnotadas || 0, c.naoAnotadas || 0, c.somaNaoAnotadas || 0]; })
  }];
  const movs = [];
  lista.forEach(function (c) { (c.movimentos || []).forEach(function (m) { movs.push([m.data, m.desc, m.valor > 0 ? m.valor : '', m.valor < 0 ? -m.valor : '', m.sit, m.conta || '']); }); });
  abas.push({ nome: 'Movimentos', colunas: [{ titulo: 'Data', tipo: 'data', largura: 12 }, { titulo: 'Descrição no banco', largura: 40 }, { titulo: 'Entrada', tipo: 'dinheiro', largura: 14 },
    { titulo: 'Saída', tipo: 'dinheiro', largura: 14 }, { titulo: 'Situação', largura: 20 }, { titulo: 'Conta encontrada', largura: 24 }], linhas: movs });
  return abas;
}

/* ---------- pacote do mês para o contador ---------- */
const TIPOS = { venda: 'Venda', despesa: 'Gasto', retirada: 'Pra casa', receb: 'Fiado recebido', conta: 'Conta', horario: 'Horário' };
const CATS = { contas: 'Contas (luz, água, internet)', aluguel: 'Aluguel', impostos: 'Impostos', transporte: 'Transporte', pessoal: 'Ajudantes', maquina: 'Maquininha', mercadoria: 'Mercadoria', boleto: 'Boletos', 'tarifa do banco': 'Tarifas do banco', extrato: 'Saídas do banco', outros: 'Outros' };
function entra(l) { return (l.tipo === 'venda' && l.forma !== 'fiado') || l.tipo === 'receb'; }
function sai(l) { return l.tipo === 'despesa' || l.tipo === 'retirada' || (l.tipo === 'conta' && l.pago); }
export function dataDe(l) { return l.data || String(l.criado_em || '').slice(0, 10); }

export function planilhaPacote(lanc, mes, negocio, arquivos, conferencias, perfil) {
  const arq = arquivos || {};
  const doMes = (lanc || []).filter(function (l) { return dataDe(l).slice(0, 7) === mes && l.tipo !== 'horario'; })
    .sort(function (a, b) { return dataDe(a) < dataDe(b) ? -1 : 1; });
  const soma = function (f) { return Math.round(doMes.filter(f).reduce(function (a, l) { return a + Number(l.valor || 0); }, 0) * 100) / 100; };
  const resumo = [['Vendas recebidas', soma(function (l) { return l.tipo === 'venda' && l.forma !== 'fiado'; })], ['Fiado recebido', soma(function (l) { return l.tipo === 'receb'; })]];
  const porCat = {};
  doMes.filter(function (l) { return sai(l) && l.tipo !== 'retirada'; }).forEach(function (l) { const k = CATS[l.categoria] || (l.tipo === 'conta' ? 'Contas pagas' : 'Outros gastos'); porCat[k] = (porCat[k] || 0) + Number(l.valor || 0); });
  Object.keys(porCat).sort(function (a, b) { return porCat[b] - porCat[a]; }).forEach(function (k) { resumo.push(['Gasto: ' + k, -Math.round(porCat[k] * 100) / 100]); });
  resumo.push(['Retirada pra casa', -soma(function (l) { return l.tipo === 'retirada'; })]);
  const fiado = soma(function (l) { return l.tipo === 'venda' && l.forma === 'fiado'; });
  const linhas = doMes.map(function (l) {
    const v = Number(l.valor || 0);
    return [dataDe(l), TIPOS[l.tipo] || l.tipo, l.descricao || TIPOS[l.tipo] || '', l.nome || '', l.forma || '', CATS[l.categoria] || l.categoria || '',
      l.tipo === 'conta' ? (l.pago ? 'Paga' : 'Em aberto') : (l.tipo === 'venda' && l.forma === 'fiado' ? 'A receber' : ''), entra(l) ? v : '', sai(l) ? v : '', arq[l.id] ? 'sim' : ''];
  });
  const abas = [
    { nome: 'Resumo do mês', titulo: 'Resumo de ' + nomeMes(mes) + (negocio ? ' — ' + negocio : '') + (fiado ? ' (vendido fiado e ainda não recebido: ' + brl(fiado) + ')' : ''),
      colunas: [{ titulo: 'Item', largura: 40 }, { titulo: 'Valor', tipo: 'dinheiro', largura: 16 }], linhas: resumo, total: 'Valor', totalRotulo: 'Sobrou no mês' },
    { nome: 'Lançamentos', colunas: [{ titulo: 'Data', tipo: 'data', largura: 12 }, { titulo: 'Tipo', largura: 14 }, { titulo: 'Descrição', largura: 30 }, { titulo: 'Cliente ou fornecedor', largura: 22 },
      { titulo: 'Forma', largura: 10 }, { titulo: 'Categoria', largura: 22 }, { titulo: 'Situação', largura: 12 }, { titulo: 'Entrada', tipo: 'dinheiro', largura: 14 }, { titulo: 'Saída', tipo: 'dinheiro', largura: 14 }, { titulo: 'Comprovante', largura: 12 }],
      linhas: linhas }
  ];
  return planilhaXlsx(abas.concat((conferencias && conferencias.length) ? abasConferencias(conferencias, mes, negocio).map(function (a, i) { return Object.assign(a, { nome: i ? 'Banco - movimentos' : 'Banco - conferência' }); }) : [])
    .concat(abasContabeis(lanc, mes, perfil || {})));
}

/* "conferência de novembro", "conciliação 11/2026", "conciliação do mês passado" → "AAAA-MM" (ou '' = mais recente) */
export function mesPedido(texto, hoje) {
  const t = String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const ano = +hoje.slice(0, 4), mesHoje = +hoje.slice(5, 7);
  if (/mes passado|ultimo mes/.test(t)) { const d = new Date(Date.UTC(ano, mesHoje - 2, 15)); return d.toISOString().slice(0, 7); }
  if (/(deste|desse|este|esse) mes|do mes$/.test(t)) return hoje.slice(0, 7);
  let m = t.match(/\b(\d{1,2})\s*\/\s*(\d{2,4})\b/);
  if (m && +m[1] >= 1 && +m[1] <= 12) return (m[2].length === 2 ? '20' + m[2] : m[2]) + '-' + String(+m[1]).padStart(2, '0');
  const nomes = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  for (let i = 0; i < 12; i++) {
    if (new RegExp('\\b' + nomes[i] + '\\b').test(t)) {
      const a = (t.match(/\b(20\d{2})\b/) || [])[1];
      return (a ? +a : (i + 1 > mesHoje ? ano - 1 : ano)) + '-' + String(i + 1).padStart(2, '0');
    }
  }
  return '';
}

/* As conferências que tocam o mês pedido (o extrato pode pegar o fim de um mês e o começo do outro) */
export function conferenciasDoMes(linhas, mes) {
  return linhas.filter(function (c) { return c.mes === mes || (c.inicio && c.fim && c.inicio.slice(0, 7) <= mes && c.fim.slice(0, 7) >= mes); })
    .sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; });
}

/* ---------- quem me deve (fiado) ---------- */
export function planilhaFiado(lanc, hoje, negocio) {
  const mov = (lanc || []).filter(function (l) { return l.nome && ((l.tipo === 'venda' && l.forma === 'fiado') || l.tipo === 'receb'); })
    .sort(function (a, b) { return dataDe(a) < dataDe(b) ? -1 : 1; });
  const por = {};
  mov.forEach(function (l) {
    const k = String(l.nome).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const p = por[k] = por[k] || { nome: l.nome, comprou: 0, pagou: 0, ultima: '' };
    if (l.tipo === 'receb') p.pagou += Number(l.valor || 0); else { p.comprou += Number(l.valor || 0); p.ultima = dataDe(l); }
  });
  const dias = function (iso) { return iso ? Math.round((Date.parse(hoje) - Date.parse(iso)) / 864e5) : ''; };
  const linhas = Object.keys(por).map(function (k) { const p = por[k]; return [p.nome, p.comprou, p.pagou, Math.round((p.comprou - p.pagou) * 100) / 100, p.ultima, dias(p.ultima)]; })
    .sort(function (a, b) { return b[3] - a[3]; });
  return planilhaXlsx([
    { nome: 'Quem me deve', titulo: 'Fiado' + (negocio ? ' — ' + negocio : '') + ' (gerada em ' + dm(hoje) + '/' + hoje.slice(0, 4) + ')',
      colunas: [{ titulo: 'Cliente', largura: 26 }, { titulo: 'Comprou fiado', tipo: 'dinheiro', largura: 15 }, { titulo: 'Já pagou', tipo: 'dinheiro', largura: 15 },
        { titulo: 'Deve', tipo: 'dinheiro', largura: 15 }, { titulo: 'Última compra fiado', tipo: 'data', largura: 18 }, { titulo: 'Dias desde a última', tipo: 'numero', largura: 18 }],
      linhas: linhas, total: ['Comprou fiado', 'Já pagou', 'Deve'] },
    { nome: 'Movimentos do fiado', colunas: [{ titulo: 'Data', tipo: 'data', largura: 12 }, { titulo: 'Cliente', largura: 26 }, { titulo: 'O que foi', largura: 18 }, { titulo: 'Valor', tipo: 'dinheiro', largura: 15 }],
      linhas: mov.map(function (l) { return [dataDe(l), l.nome, l.tipo === 'receb' ? 'Pagou' : 'Comprou fiado', Number(l.valor || 0)]; }) }
  ]);
}

/* ---------- o ano mês a mês ---------- */
export function planilhaAno(lanc, ano, negocio, perfil, hoje) {
  const meses = [];
  for (let m = 1; m <= 12; m++) meses.push(ano + '-' + String(m).padStart(2, '0'));
  const linhas = meses.map(function (mes) {
    const doMes = (lanc || []).filter(function (l) { return dataDe(l).slice(0, 7) === mes; });
    const s = function (f) { return Math.round(doMes.filter(f).reduce(function (a, l) { return a + Number(l.valor || 0); }, 0) * 100) / 100; };
    const vendas = s(function (l) { return l.tipo === 'venda' && l.forma !== 'fiado'; }), receb = s(function (l) { return l.tipo === 'receb'; });
    const fiado = s(function (l) { return l.tipo === 'venda' && l.forma === 'fiado'; });
    const gastos = s(function (l) { return l.tipo === 'despesa' || (l.tipo === 'conta' && l.pago); }), casa = s(function (l) { return l.tipo === 'retirada'; });
    const nm = MESES[+mes.slice(5) - 1];
    return [nm.charAt(0).toUpperCase() + nm.slice(1), vendas + fiado, vendas + receb, gastos, casa, Math.round((vendas + receb - gastos - casa) * 100) / 100];
  });
  return planilhaXlsx([{ nome: 'Ano ' + ano, titulo: 'Seu ' + ano + ' mês a mês' + (negocio ? ' — ' + negocio : '') + ' (só o que foi anotado com o robô)',
    colunas: [{ titulo: 'Mês', largura: 14 }, { titulo: 'Vendido (com fiado)', tipo: 'dinheiro', largura: 19 }, { titulo: 'Dinheiro que entrou', tipo: 'dinheiro', largura: 19 },
      { titulo: 'Gastos', tipo: 'dinheiro', largura: 15 }, { titulo: 'Pra casa', tipo: 'dinheiro', largura: 15 }, { titulo: 'Sobrou', tipo: 'dinheiro', largura: 15 }],
    linhas: linhas, total: ['Vendido (com fiado)', 'Dinheiro que entrou', 'Gastos', 'Pra casa', 'Sobrou'], totalRotulo: 'Total do ano' }, abaDasn(lanc, ano, perfil || {}, hoje)]);
}

/* Modelos prontos (planilhas premium do site) */
export const MODELOS = [
  { arq: 'gestao-do-mes', nome: 'Gestão do Mês', desc: 'Tudo o que entra e sai e o painel do ano que mostra se o negócio dá lucro de verdade.' },
  { arq: 'conferencia-de-recebimentos', nome: 'Conferência de Recebimentos', desc: 'O que devia cair da maquininha, do vale e do aplicativo, e o que caiu.' },
  { arq: 'preco-e-margem', nome: 'Preço e Margem', desc: 'O preço mínimo para não ter prejuízo e o preço que dá o lucro que você quer.' },
  { arq: 'contas-e-fiado', nome: 'Contas e Fiado', desc: 'Contas a pagar e o que os clientes devem, com aviso do que vence.' },
  { arq: 'controle-de-estoque', nome: 'Controle de Estoque', desc: 'Quanto tem de cada produto, quanto vale o estoque e o que repor.' },
  { arq: 'mei-em-dia', nome: 'MEI em Dia', desc: 'O faturamento do ano contra o limite do MEI, com projeção e o DAS de cada mês.' },
  { arq: 'fechamento-de-caixa', nome: 'Fechamento de Caixa', desc: 'Feche o caixa todo dia e veja no fim do mês quanto faltou e em quais dias.' }
];

/* ---------- dados do cliente prontos para o Power BI (curso, módulo 7) ----------
   Uma tabela só, cabeçalho na linha 1, nomes de coluna sem acento (mais fácil de escrever no DAX). */
export function planilhaPowerBI(lanc) {
  const linhas = (lanc || []).filter(function (l) { return l.tipo !== 'horario' && dataDe(l); })
    .sort(function (a, b) { return dataDe(a) < dataDe(b) ? -1 : 1; })
    .map(function (l) {
      const v = Number(l.valor || 0);
      const situacao = l.tipo === 'conta' ? (l.pago ? 'Paga' : 'Em aberto') : (l.tipo === 'venda' && l.forma === 'fiado' ? 'A receber' : 'Feito');
      return [dataDe(l), TIPOS[l.tipo] || l.tipo, l.descricao || '', l.nome || '', l.forma || '', CATS[l.categoria] || l.categoria || '', situacao, v, entra(l) ? v : 0, sai(l) ? v : 0];
    });
  return planilhaXlsx([{ nome: 'Lancamentos', colunas: [{ titulo: 'Data', tipo: 'data', largura: 12 }, { titulo: 'Tipo', largura: 15 }, { titulo: 'Descricao', largura: 30 },
    { titulo: 'Cliente', largura: 20 }, { titulo: 'Forma', largura: 11 }, { titulo: 'Categoria', largura: 24 }, { titulo: 'Situacao', largura: 12 },
    { titulo: 'Valor', tipo: 'dinheiro', largura: 13 }, { titulo: 'Entrada', tipo: 'dinheiro', largura: 13 }, { titulo: 'Saida', tipo: 'dinheiro', largura: 13 }], linhas: linhas }]);
}
