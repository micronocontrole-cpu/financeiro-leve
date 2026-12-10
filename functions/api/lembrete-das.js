/* GET /api/lembrete-das?dia=15&hora=9&anual=1 → arquivo .ics com o lembrete do DAS (e da declaração anual) */
import { ics } from '../../lib/lembrete.js';
export function onRequestGet({ request }) {
  const q = new URL(request.url).searchParams;
  const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const corpo = ics({ dia: q.get('dia'), hora: q.get('hora'), anual: q.get('anual') === '1', hoje: hoje });
  return new Response(corpo, { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="lembrete-das-mei.ics"', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
