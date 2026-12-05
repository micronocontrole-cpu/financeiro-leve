/* micronocontrole.com/cardapio/lanchonete-do-ze → página do cardápio */
export async function onRequestGet({ request, env, params, next }) {
  if (!/^[a-z0-9-]{3,40}$/i.test(params.slug || '')) return next();
  const r = await env.ASSETS.fetch(new URL('/cardapio/', request.url));
  return new Response(r.body, { status: r.status, headers: r.headers });
}
