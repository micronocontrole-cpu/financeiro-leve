/* /assinar → checkout da Hotmart (HOTMART_CHECKOUT_URL na Cloudflare). Sem ele, volta para os planos do site. */
export function onRequestGet({ env }) {
  return Response.redirect(env.HOTMART_CHECKOUT_URL || 'https://pay.hotmart.com/B108619350I?off=k9v7dqdz', 302);
}
