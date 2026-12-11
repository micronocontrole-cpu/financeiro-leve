/* /w?o=ORIGEM&text=TEXTO → conta o clique (sem cookies) e abre o WhatsApp do robô com o texto */
import { NUMERO_ROBO, limparOrigem, ehRobo, contarClique } from '../lib/cliques.js';
export function onRequestGet(ctx) {
  const u = new URL(ctx.request.url), t = u.searchParams.get('text');
  const destino = 'https://wa.me/' + NUMERO_ROBO + (t ? '?text=' + encodeURIComponent(t.slice(0, 300)) : '');
  if (!ehRobo(ctx.request.headers.get('user-agent'))) ctx.waitUntil(contarClique(ctx.env, limparOrigem(u.searchParams.get('o'))));
  return new Response(null, { status: 302, headers: { Location: destino, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
