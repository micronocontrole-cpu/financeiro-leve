/* Lembretes do MEI no calendário do celular: DAS todo mês e declaração anual (DASN-SIMEI, até 31 de maio).
   Gera o arquivo .ics (iPhone, Outlook) e o link do Google Agenda (Android). Sem dependências. */
export const PORTAL = 'https://www.gov.br/mei';
const DAS_TIT = 'Pagar o DAS do MEI (vence dia 20)';
const DAS_TXT = 'Gere e pague a guia no app MEI ou no Portal do Empreendedor (gov.br). Depois do dia 20 a guia sai com multa e juros.';
const DASN_TIT = 'Declaração anual do MEI (DASN-SIMEI) até 31 de maio';
const DASN_TXT = 'Informe o faturamento do ano passado no app MEI ou no Portal do Empreendedor (gov.br). O prazo vai até 31 de maio.';

const p2 = n => String(n).padStart(2, '0');
/* próxima data (AAAAMMDD) com aquele dia do mês e mês (opcional), a partir de hoje (AAAA-MM-DD) */
export function proxima(hojeIso, dia, mes) {
  let [a, m, d] = hojeIso.split('-').map(Number);
  if (mes) { if (m > mes || (m === mes && d > dia)) a++; return a + p2(mes) + p2(dia); }
  if (d > dia) { m++; if (m > 12) { m = 1; a++; } }
  return a + p2(m) + p2(dia);
}
function esc(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
/* dobra linhas em 75 bytes (regra do formato) */
function dobra(l) {
  const out = []; let atual = '', bytes = 0;
  for (const ch of l) { const b = new TextEncoder().encode(ch).length; if (bytes + b > (out.length ? 74 : 75)) { out.push(atual); atual = ''; bytes = 0; } atual += ch; bytes += b; }
  out.push(atual); return out.join('\r\n ');
}
function evento(uid, data, hora, regra, tit, txt, carimbo) {
  return ['BEGIN:VEVENT', 'UID:' + uid, 'DTSTAMP:' + carimbo, 'DTSTART;TZID=America/Sao_Paulo:' + data + 'T' + p2(hora) + '0000', 'DURATION:PT15M', 'RRULE:' + regra,
    'SUMMARY:' + esc(tit), 'DESCRIPTION:' + esc(txt + '\n' + PORTAL), 'URL:' + PORTAL, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(tit), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'];
}
export function ics(opc) {
  const dia = Math.min(20, Math.max(1, parseInt(opc.dia, 10) || 15)), hora = Math.min(21, Math.max(6, parseInt(opc.hora, 10) || 9));
  const carimbo = new Date(opc.agora || Date.now()).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Micro no Controle//Lembretes do MEI//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:MEI em dia',
    'BEGIN:VTIMEZONE', 'TZID:America/Sao_Paulo', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:-0300', 'TZOFFSETTO:-0300', 'TZNAME:-03', 'END:STANDARD', 'END:VTIMEZONE']
    .concat(evento('das-dia-' + dia + '@micronocontrole.com', proxima(opc.hoje, dia), hora, 'FREQ=MONTHLY;BYMONTHDAY=' + dia, DAS_TIT, DAS_TXT, carimbo));
  if (opc.anual) l.push.apply(l, evento('dasn-simei@micronocontrole.com', proxima(opc.hoje, 2, 5), hora, 'FREQ=YEARLY;BYMONTH=5;BYMONTHDAY=2', DASN_TIT, DASN_TXT, carimbo));
  l.push('END:VCALENDAR');
  return l.map(dobra).join('\r\n') + '\r\n';
}
export function linkGoogle(opc, qual) {
  const dia = qual === 'anual' ? 2 : (parseInt(opc.dia, 10) || 15), hora = parseInt(opc.hora, 10) || 9;
  const d = qual === 'anual' ? proxima(opc.hoje, 2, 5) : proxima(opc.hoje, dia);
  const q = new URLSearchParams({ action: 'TEMPLATE', text: qual === 'anual' ? DASN_TIT : DAS_TIT, details: (qual === 'anual' ? DASN_TXT : DAS_TXT) + '\n' + PORTAL,
    dates: d + 'T' + p2(hora) + '0000/' + d + 'T' + p2(hora) + '1500', ctz: 'America/Sao_Paulo',
    recur: qual === 'anual' ? 'RRULE:FREQ=YEARLY;BYMONTH=5;BYMONTHDAY=2' : 'RRULE:FREQ=MONTHLY;BYMONTHDAY=' + dia });
  return 'https://calendar.google.com/calendar/render?' + q.toString();
}
