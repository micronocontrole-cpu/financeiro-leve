/* micronocontrole.com/desafio → abre o WhatsApp do robô com "DESAFIO" já escrito (link da bio e dos posts).
   ?o=ORIGEM conta de onde veio o clique (ex.: /desafio?o=bio, /desafio?o=reel5), sem cookies. */
import { NUMERO_ROBO, limparOrigem, ehRobo, contarClique } from '../lib/cliques.js';
export function onRequestGet(ctx) {
  const u = new URL(ctx.request.url);
  if (!ehRobo(ctx.request.headers.get('user-agent'))) ctx.waitUntil(contarClique(ctx.env, 'desafio-' + limparOrigem(u.searchParams.get('o') || 'direto')));
  return new Response(null, { status: 302, headers: { Location: 'https://wa.me/' + NUMERO_ROBO + '?text=DESAFIO', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
