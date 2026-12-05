/* /assinar → checkout da Hotmart (HOTMART_CHECKOUT_URL na Cloudflare). Sem ele, volta para os planos do site. */
export function onRequestGet({ env }) {
  return Response.redirect(env.HOTMART_CHECKOUT_URL || 'https://micronocontrole.com/#planos', 302);
}
