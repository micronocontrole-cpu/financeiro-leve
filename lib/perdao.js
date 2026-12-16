/* Micro no Controle — perdão das dívidas do MEI (LC 238/2026 e Portaria Conjunta RFB/PGFN 740/2026).
   O perdão é automático a partir de 01/01/2027; para mantê-lo, quem continua MEI paga em dia o DAS das
   competências de janeiro a junho de 2027 (cada uma vence no dia 20 do mês seguinte).
   Também: aviso de nota fiscal quando a venda é para empresa (CNPJ), que sempre exige nota. */

const COMPS = ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function sa(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function mesSeguinte(c) { let a = +c.slice(0, 4), m = +c.slice(5, 7) + 1; if (m > 12) { m = 1; a++; } return a + '-' + String(m).padStart(2, '0'); }
function mesAnterior(c) { let a = +c.slice(0, 4), m = +c.slice(5, 7) - 1; if (m < 1) { m = 12; a--; } return a + '-' + String(m).padStart(2, '0'); }
// DAS vence dia 20; sem expediente bancário (fim de semana ou feriado nacional), vale o dia útil seguinte
const FIXOS = new Set(['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']);
// feriados móveis sem expediente bancário (Carnaval, Sexta-feira Santa, Corpus Christi), calculados pela Páscoa
function moveis(ano) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const pascoa = Date.UTC(ano, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1, 12);
  return [-48, -47, -2, 60].map(function (dd) { return new Date(pascoa + dd * 864e5).toISOString().slice(0, 10); });
}
function ehUtil(iso) { const w = new Date(iso + 'T12:00:00Z').getUTCDay(); return w !== 0 && w !== 6 && !FIXOS.has(iso.slice(5)) && moveis(+iso.slice(0, 4)).indexOf(iso) < 0; }
export { moveis as feriadosMoveis };
export function vencimentoDAS(comp) {
  let d = new Date(mesSeguinte(comp) + '-20T12:00:00Z');
  while (!ehUtil(d.toISOString().slice(0, 10))) d = new Date(d.getTime() + 864e5);
  return d.toISOString().slice(0, 10);
}
function dm(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }
function dias(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5); }
function dataDe(l) { return l.data || String(l.criado_em || '').slice(0, 10); }

/* é pagamento de DAS? */
export function ehDAS(l) {
  if (!l || !(l.tipo === 'despesa' || (l.tipo === 'conta' && l.pago))) return false;
  const d = sa(l.descricao);
  return /\b(das|das mei|simples nacional|guia do mei|boleto do mei|imposto do mei)\b/.test(d) || (l.categoria === 'impostos' && /\bmei\b/.test(d));
}

/* competência de cada pagamento: a do mês citado ("das de janeiro") ou o mês anterior ao pagamento */
export function competenciaDoPagamento(l) {
  const d = dataDe(l), t = sa((l.descricao || '') + ' ' + (l.texto || ''));
  const m = t.match(/\b(?:das|competencia|referente)\s+(?:de|do|da)?\s*(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/);
  if (m) {
    const idx = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'].indexOf(m[1]) + 1;
    let ano = +d.slice(0, 4); if (idx > +d.slice(5, 7)) ano--;
    return ano + '-' + String(idx).padStart(2, '0');
  }
  return mesAnterior(d.slice(0, 7));
}

export function semaforo(lanc, hoje) {
  const pagos = {};
  (lanc || []).filter(ehDAS).sort(function (a, b) { return dataDe(a) < dataDe(b) ? -1 : 1; }).forEach(function (l) {
    let c = competenciaDoPagamento(l);
    if (pagos[c]) { const prox = COMPS.find(function (x) { return !pagos[x] && x <= dataDe(l).slice(0, 7); }); if (prox) c = prox; }
    if (!pagos[c]) pagos[c] = dataDe(l);
  });
  return COMPS.map(function (c) {
    const venc = vencimentoDAS(c), pg = pagos[c];
    let st;
    if (pg) st = pg <= venc ? 'pago' : 'pago_atraso';
    else if (hoje > venc) st = 'atrasado';
    else if (hoje.slice(0, 7) >= mesSeguinte(c)) st = 'vence';
    else st = 'futuro';
    return { comp: c, venc: venc, pago: pg || '', status: st, faltam: dias(hoje, venc) };
  });
}

export function pedidoPerdao(t) {
  const s = sa(t).replace(/[?!.]+$/, '').trim();
  return /^(o |meu |sobre o |como fica o |e o )?(perdao|perdao das dividas|perdao do mei|perdao das dividas do mei|remissao)( do mei| das dividas)?$|^(semaforo|semaforo do das|meus das|das (de )?2027|minhas dividas do mei|dividas do mei)$/.test(s);
}

export function textoPerdao(lanc, hoje, perfil) {
  if (perfil && perfil.mei === false) return 'O perdão das dívidas vale para o MEI. Pelo seu CNPJ, você não está como MEI hoje: confirme com o seu contador.';
  const sem = semaforo(lanc, hoje);
  const icone = { pago: '✅', pago_atraso: '⚠️', atrasado: '🔴', vence: '⏳', futuro: '⚪' };
  let t = '🧾 *Perdão das dívidas do MEI*\nAs dívidas do INSS do DAS vencidas até 13/10/2026 são canceladas automaticamente a partir de 1º de janeiro de 2027. Para manter o perdão, quem continua MEI precisa pagar em dia o DAS de janeiro a junho de 2027.\n\n';
  t += sem.map(function (s) {
    const mes = MESES[+s.comp.slice(5, 7) - 1];
    const det = s.status === 'pago' ? 'pago em ' + dm(s.pago) : s.status === 'pago_atraso' ? 'pago com atraso, em ' + dm(s.pago) : s.status === 'atrasado' ? 'venceu em ' + dm(s.venc) + ', ainda não anotado' :
      s.status === 'vence' ? 'vence ' + dm(s.venc) + (s.faltam === 0 ? ' (hoje!)' : ' (faltam ' + s.faltam + (s.faltam === 1 ? ' dia)' : ' dias)')) : 'vence ' + dm(s.venc);
    return icone[s.status] + ' DAS de ' + mes + ': ' + det;
  }).join('\n');
  if (sem.some(function (s) { return s.status === 'atrasado' || s.status === 'pago_atraso'; })) t += '\n\n⚠️ Atraso pode cancelar o perdão. Se já pagou e não me contou, mande "paguei o DAS de [mês] [valor]". Na dúvida, confirme a situação no app MEI ou com o seu contador.';
  t += '\n\nQuando pagar, me mande "paguei o DAS 81,05" (o valor que você pagou). Eu conto como o DAS do mês anterior ao pagamento, ou do mês que você disser.\nVocê vê o valor e gera a guia no app MEI ou em gov.br/mei.';
  return t;
}

/* aviso no agente do dia: uma vez em janeiro de 2027 e uma vez por vencimento (até 5 dias antes) */
export function avisoPerdaoDoDia(lanc, hoje) {
  if (hoje < '2027-01-05' || hoje > '2027-07-20') return null;
  const sem = semaforo(lanc, hoje);
  const prox = sem.find(function (s) { return (s.status === 'vence' || s.status === 'futuro') && s.faltam >= 0 && s.faltam <= 5; });
  if (prox) {
    const mes = MESES_LONGO[+prox.comp.slice(5, 7) - 1];
    return { chave: prox.comp, texto: '⏰ O DAS de ' + mes + ' vence ' + (prox.faltam === 0 ? 'hoje' : 'dia ' + dm(prox.venc)) + '. Pagar em dia mantém o perdão das dívidas do MEI. Quando pagar, me mande "paguei o DAS" com o valor. Para ver todos: *perdão*.' };
  }
  if (hoje <= '2027-01-31') return { chave: 'intro', texto: '🧾 Novidade de 2027: o perdão das dívidas do INSS do MEI (vencidas até 13/10/2026) é automático. Para não perder, pague em dia o DAS de janeiro a junho de 2027. Eu te aviso antes de cada vencimento. Mande *perdão* para ver o seu semáforo.' };
  return null;
}

/* venda para empresa (CNPJ) sempre exige nota fiscal */
const RX_EMPRESA = /\b(pra|para|pro)\s+(a\s+|o\s+)?(empresa|firma|loja|escritorio|prefeitura|escola|clinica|condominio|mercado|restaurante|construtora|igreja)\b|\bcnpj\b|\bltda\b|\beireli\b|\borgao publico\b|\bcontrata\+? ?brasil\b/;
export function avisoNotaEmpresa(itens, ouvido) {
  const algum = (itens || []).some(function (i) { return i.tipo === 'venda' && RX_EMPRESA.test(sa((i.texto || '') + ' ' + (i.nome || '') + ' ' + (i.desc || i.descricao || ''))); }) ||
    ((itens || []).some(function (i) { return i.tipo === 'venda'; }) && RX_EMPRESA.test(sa(ouvido || '')));
  return algum ? '\n🧾 Venda para empresa precisa de nota fiscal. Emita no emissor que você usa e me mande o XML: eu guardo para o contador.' : '';
}
