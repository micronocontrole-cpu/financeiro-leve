/* Micro no Controle — extrato do banco no robô.
   Lê OFX, CSV, Excel (via Workers AI toMarkdown) e PDF (texto), e confere com o que o cliente anotou:
   • conta a pagar em aberto com uma saída do mesmo valor perto do vencimento → foi paga
   • saída que já está anotada como gasto (mesmo valor, até 3 dias) → ignora
   • o resto das saídas → oferece anotar como gasto
   Movimento: { data: 'AAAA-MM-DD', valor: número (negativo = saída), desc } */

function sa(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); }
function arred(n) { return Math.round(n * 100 + (n >= 0 ? 1e-7 : -1e-7)) / 100; }
function iso(a, m, d) { return a + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); }
export function brl(n) { return 'R$ ' + Number(Math.abs(n) || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.'); }
function dm(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) : ''; }
function dias(a, b) { return Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 86400000); }

/* "1.234,56" "-1.234,56" "1234.56" "(50,00)" "R$ 50,00 D" → número; NaN se não for valor */
export function numero(v) {
  if (typeof v === 'number') return v;
  let s = String(v == null ? '' : v).trim();
  if (!s) return NaN;
  const neg = /^\(.*\)$/.test(s) || /-\s*(r\$\s*)?\d/i.test(s) || /\d\s*-$/.test(s) || /\d\s*(d|deb)\.?$/i.test(s);
  s = s.replace(/[()\sR$+]|[a-z]/gi, '').replace(/-/g, '');
  if (!/\d/.test(s)) return NaN;
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/\.\d{1,2}$/.test(s) && (s.match(/\./g) || []).length === 1) s = s.replace(/,/g, '');
  else s = s.replace(/[.,]/g, '');
  const n = parseFloat(s);
  return isNaN(n) ? NaN : (neg ? -n : n);
}

/* datas: 05/11/2026, 05/11/26, 2026-11-05, 05-11-2026, 05/11 (ano pelo contexto), serial do Excel */
export function data(v, hojeIso) {
  if (v == null || v === '') return '';
  if (typeof v === 'number' || /^\d{5}(\.\d+)?$/.test(String(v).trim())) {
    const n = Math.floor(+v); if (n < 30000 || n > 70000) return '';
    const d = new Date(Date.UTC(1899, 11, 30) + n * 86400000);
    return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\b/);
  if (!m) return '';
  const dia = +m[1], mes = +m[2]; if (dia < 1 || dia > 31 || mes < 1 || mes > 12) return '';
  let ano = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : +(hojeIso || '2026').slice(0, 4);
  let r = iso(ano, mes, dia);
  if (!m[3] && hojeIso && r > hojeIso) r = iso(ano - 1, mes, dia);
  return r;
}

export function lerOFX(texto) {
  const lista = [];
  String(texto).split(/<STMTTRN>/i).slice(1).forEach(function (b) {
    const tag = function (n) { const m = b.match(new RegExp('<' + n + '>([^<\\r\\n]*)', 'i')); return m ? m[1].trim() : ''; };
    const dt = tag('DTPOSTED'), valor = parseFloat(tag('TRNAMT').replace(',', '.'));
    if (!/^\d{8}/.test(dt) || isNaN(valor)) return;
    lista.push({ data: iso(+dt.slice(0, 4), +dt.slice(4, 6), +dt.slice(6, 8)), valor: arred(valor), desc: (tag('MEMO') || tag('NAME')).replace(/\s+/g, ' ').trim() });
  });
  return lista;
}

export function lerCSV(texto) {
  const linhas = String(texto).replace(/^﻿/, '').split(/\r?\n/).filter(function (l) { return l.trim(); });
  if (!linhas.length) return [];
  const amostra = linhas.slice(0, 10).join('\n');
  const sep = ['\t', ';', ','].map(function (c) { return { c: c, n: amostra.split(c).length }; }).sort(function (a, b) { return b.n - a.n; })[0].c;
  return linhas.map(function (l) {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < l.length; i++) {
      const ch = l[i];
      if (ch === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (ch === sep && !q) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out.map(function (x) { return x.trim(); });
  });
}

/* tabelas em markdown (saída do toMarkdown para Excel/PDF) → linhas */
export function tabelasMarkdown(md) {
  return String(md).split(/\r?\n/).filter(function (l) { return /^\s*\|.*\|\s*$/.test(l) && !/^\s*\|[\s:|-]+\|\s*$/.test(l); })
    .map(function (l) { return l.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); }); });
}

/* acha a linha de cabeçalho (data + valor, ou data + crédito/débito) e lê as linhas abaixo */
export function lerLinhas(linhas, hojeIso) {
  let melhor = null;
  for (let r = 0; r < Math.min(linhas.length, 40) && !melhor; r++) {
    const cab = linhas[r].map(sa), m = { data: -1, desc: -1, valor: -1, cred: -1, deb: -1, tipo: -1 };
    cab.forEach(function (h, i) {
      if (m.data < 0 && /^data|data (do )?lancamento|data mov|^dt\b/.test(h)) m.data = i;
      else if (m.desc < 0 && /hist|descri|lancamento|detalhe|memo|titulo|estabelecimento|identifica/.test(h)) m.desc = i;
      else if (m.cred < 0 && /^credito|^entrada/.test(h)) m.cred = i;
      else if (m.deb < 0 && /^debito|^saida/.test(h)) m.deb = i;
      else if (m.valor < 0 && /^valor|quantia|montante|^amount/.test(h)) m.valor = i;
      else if (m.tipo < 0 && /^(tipo|natureza|d\/c|c\/d)$/.test(h)) m.tipo = i;
    });
    if (m.data >= 0 && (m.valor >= 0 || m.cred >= 0 || m.deb >= 0)) melhor = { linha: r, m: m };
  }
  if (!melhor) return [];
  const m = melhor.m, lista = [];
  for (let k = melhor.linha + 1; k < linhas.length; k++) {
    const L = linhas[k]; if (!L) continue;
    const d = data(L[m.data], hojeIso); if (!d) continue;
    let v = NaN;
    if (m.valor >= 0) v = numero(L[m.valor]);
    if ((isNaN(v) || v === 0) && m.cred >= 0) { const c = numero(L[m.cred]); if (!isNaN(c) && c !== 0) v = Math.abs(c); }
    if ((isNaN(v) || v === 0) && m.deb >= 0) { const db = numero(L[m.deb]); if (!isNaN(db) && db !== 0) v = -Math.abs(db); }
    if (isNaN(v) || v === 0) continue;
    if (m.tipo >= 0 && v > 0 && /^(d|debito|saida)/.test(sa(L[m.tipo]))) v = -v;
    const desc = m.desc >= 0 ? String(L[m.desc] || '').trim() : L.filter(function (_, i) { return i !== m.data && i !== m.valor; }).join(' ');
    if (/^saldo\b|saldo (anterior|do dia|final|disponivel)/.test(sa(desc))) continue;
    lista.push({ data: d, valor: arred(v), desc: desc.replace(/\s+/g, ' ').slice(0, 120) });
  }
  return lista;
}

/* extrato em texto corrido (PDF): "05/11 PIX ENVIADO FULANO -50,00" ou "05/11/2026 Pagamento de boleto 180,00 D" */
const PALAVRAS_SAIDA = /(enviad|pagamento|pagto|pgto|compra|debito|tarifa|saque|transf\w* envi|pix envi|boleto pago|darf|\bdas\b|aplicac|cesta|mensalidade|juros)/;
const PALAVRAS_ENTRADA = /(recebid|deposito|credito|transf\w* receb|pix receb|estorno|rendimento|resgate|venda|antecipa)/;
export function lerTextoCorrido(texto, hojeIso) {
  const lista = [];
  const VAL = '(?:R\\$\\s*)?[-+]?\\s?\\d{1,3}(?:\\.\\d{3})*,\\d{2}';
  const re = new RegExp('^\\s*(\\d{2}\\/\\d{2}(?:\\/\\d{2,4})?)\\s+(.+?)\\s+([-+]?)\\s*(' + VAL + ')\\s*([DC\\-+])?(?:\\s+' + VAL + '\\s*[DC\\-]?)?\\s*$', 'i');
  String(texto).split(/\r?\n/).forEach(function (bruta) {
    const l = bruta.replace(/\|/g, ' ').replace(/\s+/g, ' ');
    const m = l.match(re); if (!m) return;
    const d = data(m[1], hojeIso); if (!d) return;
    const desc = m[2].trim(), sd = sa(desc);
    if (/^saldo\b|saldo (anterior|do dia|final|disponivel)|^total\b/.test(sd)) return;
    let v = Math.abs(numero(m[4])); if (!v) return;
    const antes = m[3], depois = (m[5] || '').toUpperCase();
    if (antes === '-' || /-\s?\d/.test(m[4]) || depois === 'D' || depois === '-') v = -v;
    else if (antes === '+' || depois === 'C' || depois === '+') v = +v;
    else if (PALAVRAS_SAIDA.test(sd)) v = -v;
    else if (!PALAVRAS_ENTRADA.test(sd)) return; // sem sinal e sem pista: não arrisca
    lista.push({ data: d, valor: arred(v), desc: desc.slice(0, 120) });
  });
  return lista;
}

export function pareceExtrato(texto) {
  return /\bextrato\b|saldo anterior|saldo do dia|saldo final|saldo em conta|movimenta[cç][aã]o/i.test(String(texto || ''));
}

/* arquivo do WhatsApp → movimentos. env.AI.toMarkdown converte Excel. */
export async function lerExtratoArquivo(env, bytes, mime, nome, hojeIso) {
  const n = String(nome || '').toLowerCase(), m = String(mime || '').toLowerCase();
  let texto = '';
  const ehExcel = /\.(xlsx|xls|ods)$/.test(n) || /sheet|excel|opendocument\.spreadsheet/.test(m);
  if (!ehExcel) { try { texto = new TextDecoder('utf-8').decode(bytes); if (/�/.test(texto.slice(0, 4000))) texto = new TextDecoder('latin1').decode(bytes); } catch (e) { texto = ''; } }
  if (/<STMTTRN>/i.test(texto)) return lerOFX(texto);
  if (ehExcel) {
    if (!env.AI || !env.AI.toMarkdown) return [];
    try {
      const r = await env.AI.toMarkdown({ name: nome || 'extrato.xlsx', blob: new Blob([bytes], { type: mime || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) });
      const x = Array.isArray(r) ? r[0] : r;
      texto = (x && x.format !== 'error' && x.data) || '';
    } catch (e) { return []; }
    return lerLinhas(tabelasMarkdown(texto), hojeIso);
  }
  const l = lerLinhas(lerCSV(texto), hojeIso);
  return l.length ? l : lerTextoCorrido(texto, hojeIso);
}

/* texto de PDF já extraído → movimentos (tabelas primeiro, depois texto corrido) */
export function lerExtratoTexto(texto, hojeIso) {
  const t = lerLinhas(tabelasMarkdown(texto), hojeIso);
  const c = lerTextoCorrido(texto, hojeIso);
  return t.length >= c.length ? t : c;
}

/* ---------- conferência com o que foi anotado ---------- */
export function limparDesc(desc) {
  let s = String(desc || '').replace(/\b\d{6,}\b/g, ' ').replace(/\d{3}\.\d{3}\.\d{3}-\d{2}|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/g, ' ')
    .replace(/[*•]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  s = s.replace(/\s*-\s*$/, '');
  return (s.charAt(0).toUpperCase() + s.slice(1)).slice(0, 40) || 'Saída do banco';
}

export function conciliar(movs, lanc) {
  const ok = movs.filter(function (m) { return m && m.data && m.valor; });
  if (!ok.length) return null;
  const inicio = ok.reduce(function (a, m) { return m.data < a ? m.data : a; }, ok[0].data);
  const fim = ok.reduce(function (a, m) { return m.data > a ? m.data : a; }, ok[0].data);
  const saidas = ok.filter(function (m) { return m.valor < 0; }).map(function (m) { return { data: m.data, v: Math.abs(m.valor), desc: m.desc, usado: false }; });
  const entradas = ok.filter(function (m) { return m.valor > 0; });

  // 1) contas em aberto que aparecem pagas no banco (mesmo valor; de 15 dias antes a 20 dias depois do vencimento)
  const abertas = lanc.filter(function (l) { return l.tipo === 'conta' && !l.pago; });
  const pares = [];
  abertas.forEach(function (l) {
    saidas.forEach(function (s) {
      if (Math.abs(s.v - Number(l.valor)) > 0.01) return;
      const semData = !l.data || l.sem_data;
      const dd = semData ? 0 : dias(l.data, s.data);
      if (!semData && (dd < -15 || dd > 20)) return;
      if (semData && l.criado_em && s.data < String(l.criado_em).slice(0, 10)) { /* pago antes de anotar: ainda vale */ }
      pares.push({ l: l, s: s, dist: Math.abs(dd) });
    });
  });
  pares.sort(function (a, b) { return a.dist - b.dist; });
  const pagas = [], lUsada = {};
  pares.forEach(function (p) { if (!p.s.usado && !lUsada[p.l.id]) { p.s.usado = true; lUsada[p.l.id] = true; pagas.push({ lanc: p.l, data: p.s.data, desc: p.s.desc }); } });

  // 2) saídas já anotadas como gasto (mesmo valor, até 3 dias de diferença)
  const gastos = lanc.filter(function (l) { return (l.tipo === 'despesa' || l.tipo === 'retirada' || (l.tipo === 'conta' && l.pago)) && l.data; });
  const gUsado = {}; let jaAnotadas = 0;
  saidas.forEach(function (s) {
    if (s.usado) return;
    const g = gastos.find(function (l) { return !gUsado[l.id] && Math.abs(Number(l.valor) - s.v) <= 0.01 && Math.abs(dias(l.data, s.data)) <= 3; });
    if (g) { gUsado[g.id] = true; s.usado = true; jaAnotadas++; }
  });

  // 3) entradas já anotadas (venda/fiado recebido) só para informar
  const ganhos = lanc.filter(function (l) { return (l.tipo === 'venda' && l.forma !== 'fiado') || l.tipo === 'receb'; });
  const eUsado = {}; let entradasAnotadas = 0;
  entradas.forEach(function (e) {
    const g = ganhos.find(function (l) { return !eUsado[l.id] && l.data && Math.abs(Number(l.valor) - e.valor) <= 0.01 && Math.abs(dias(l.data, e.data)) <= 3; });
    if (g) { eUsado[g.id] = true; entradasAnotadas++; }
  });

  const naoAnotadas = saidas.filter(function (s) { return !s.usado; }).sort(function (a, b) { return a.data < b.data ? -1 : 1; });
  return {
    inicio: inicio, fim: fim, total: ok.length, pagas: pagas, jaAnotadas: jaAnotadas, naoAnotadas: naoAnotadas,
    totalSaidas: arred(saidas.reduce(function (a, s) { return a + s.v; }, 0)),
    totalEntradas: arred(entradas.reduce(function (a, e) { return a + e.valor; }, 0)), qtdEntradas: entradas.length, entradasAnotadas: entradasAnotadas
  };
}

export function textoConciliacao(r) {
  let t = '🏦 Extrato de ' + dm(r.inicio) + ' a ' + dm(r.fim) + ': ' + r.total + ' movimentos.\n';
  t += '📥 Entradas: ' + brl(r.totalEntradas) + '   📤 Saídas: ' + brl(r.totalSaidas) + '\n';
  if (r.pagas.length) {
    t += '\n✅ Contas que já saíram do banco (vou marcar como pagas):\n' + r.pagas.slice(0, 8).map(function (p) {
      return '• ' + (p.lanc.descricao || 'Conta') + ' ' + brl(p.lanc.valor) + ' — pago ' + dm(p.data);
    }).join('\n') + (r.pagas.length > 8 ? '\n• … e mais ' + (r.pagas.length - 8) : '') + '\n';
  } else t += '\nNenhuma conta em aberto bateu com as saídas do banco.\n';
  if (r.jaAnotadas) t += '\n👍 ' + r.jaAnotadas + (r.jaAnotadas === 1 ? ' saída já estava anotada.' : ' saídas já estavam anotadas.') + '\n';
  if (r.naoAnotadas.length) {
    const soma = r.naoAnotadas.reduce(function (a, s) { return a + s.v; }, 0);
    t += '\n📝 Saídas que você não me contou: ' + r.naoAnotadas.length + ', somando ' + brl(soma) + '\n' + r.naoAnotadas.slice(0, 6).map(function (s) {
      return '• ' + dm(s.data) + ' ' + limparDesc(s.desc) + ' ' + brl(s.v);
    }).join('\n') + (r.naoAnotadas.length > 6 ? '\n• … e mais ' + (r.naoAnotadas.length - 6) : '') + '\n';
  }
  return t.trim();
}
