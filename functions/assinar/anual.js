/* /assinar/anual → checkout do plano anual na Hotmart (HOTMART_CHECKOUT_ANUAL na Cloudflare, se quiser trocar). */
export function onRequestGet({ env }) {
  return Response.redirect(env.HOTMART_CHECKOUT_ANUAL || 'https://pay.hotmart.com/B108619350I?off=d3ab9sgb', 302);
}
