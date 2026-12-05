/* Link curto da agenda: micronocontrole.com/agendar/barbearia-do-ze → a mesma página de /agendar/?n=… */
export async function onRequestGet({ request, env, params, next }) {
  if (!/^[a-z0-9-]{3,40}$/i.test(params.slug || '')) return next(); // arquivos da página (agendar.js etc.)
  const r = await env.ASSETS.fetch(new URL('/agendar/', request.url));
  return new Response(r.body, { status: r.status, headers: r.headers });
}
