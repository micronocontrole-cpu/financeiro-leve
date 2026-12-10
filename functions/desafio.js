/* micronocontrole.com/desafio → abre o WhatsApp do robô com "DESAFIO" já escrito (link da bio e do "Comenta QUERO") */
export function onRequestGet() {
  return Response.redirect('https://wa.me/5561982254407?text=DESAFIO', 302);
}
