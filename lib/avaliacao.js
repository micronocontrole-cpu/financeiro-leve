/* Micro no Controle — responder avaliações do Google pelo WhatsApp.
   O dono cola (ou encaminha) a avaliação; o robô devolve uma resposta pronta para ele colar no Google.
   Ele prepara, o dono aprova e publica. Nada é publicado pelo robô. */

function sa(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); }

const GATILHO = /^\s*(?:me\s+ajud[ae]\s+a\s+)?(?:responder|responda|responde|resposta\s+(?:para|pra|a|da))\s+(?:(?:essa|esta|esse|este|a|uma|na|o|um|minha|meu)\s+)?(?:avalia[cç](?:[aã]o|[oõ]es)|coment[aá]rio|review)(?:\s+(?:do|no)\s+google)?(?:\s+(?:da|do|de)\s+([A-Za-zÀ-ú][A-Za-zÀ-ú]+(?:\s+[A-Za-zÀ-ú][A-Za-zÀ-ú]+)?))?\s*[:\-–]?\s*([\s\S]*)$/i;
const GATILHO2 = /^\s*avalia[cç][aã]o\s+(?:do|no)\s+google\s*(?:(?:da|do|de)\s+([A-Za-zÀ-ú]+))?\s*[:\-–]\s*([\s\S]+)$/i;

/* "responder avaliação da Maria: demorou muito" -> { texto, nome, estrelas } ; "responder avaliação" sozinho -> { texto: '' } */
export function pedidoResposta(fala) {
  const s = String(fala || '');
  const m = s.match(GATILHO) || s.match(GATILHO2);
  if (!m) return null;
  let texto = (m[2] || '').trim().replace(/^["“”']+|["“”']+$/g, '').trim();
  const estrelas = lerEstrelas(texto);
  texto = texto.replace(/^\s*(?:\(?\s*[1-5]\s*estrelas?\s*\)?|nota\s*[1-5]|★+☆*)\s*[:\-–,]?\s*/i, '').trim();
  return { texto: texto.slice(0, 1500), nome: (m[1] || '').trim(), estrelas: estrelas };
}

export function lerEstrelas(t) {
  const s = String(t || '');
  const cheias = (s.match(/★/g) || []).length;
  if (cheias) return Math.min(5, cheias);
  const m = sa(s).match(/(?:^|\D)([1-5])\s*estrelas?\b|\bnota\s*([1-5])\b/);
  return m ? Number(m[1] || m[2]) : 0;
}

const RUIM = /demor|ruim|pessim|horrivel|horroros|frio|fria|grosseir|mal educad|sujo|suja|caro demais|nunca mais|decepcion|errad|atras|reclam|nao recomendo|desrespeit|veio faltando|faltou|queimad|cru\b|crua\b|estragad|nao gostei|pior/;
export function negativa(texto, estrelas) {
  if (estrelas) return estrelas <= 3;
  return RUIM.test(sa(texto));
}

function primeiroNome(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }

/* resposta sem IA, curta e educada */
export function respostaModelo(p, negocio, contato) {
  const nome = primeiroNome(p.nome), neg = negocio || 'nossa equipe';
  const oi = nome ? 'Olá, ' + nome + '!' : 'Olá!';
  if (negativa(p.texto, p.estrelas)) {
    return oi + ' Obrigado por contar como foi. Sentimos muito que a sua experiência não tenha sido boa, e isso não é o que queremos para nenhum cliente. ' +
      'Gostaríamos de entender melhor o que aconteceu e resolver' + (contato ? ': fale com a gente direto pelo WhatsApp ' + contato + '.' : '. Pode falar com a gente direto quando quiser.') + '\n' + neg;
  }
  return oi + ' Muito obrigado pela avaliação e pela confiança. Ficamos felizes em saber que você gostou! Esperamos te ver de novo em breve. 😊\n' + neg;
}

const PROIBIDO = /desconto|brinde|cupom|gratis|de graca|cortesia|mude a nota|mudar a nota|alterar a nota|apagar a avaliac|remover a avaliac|excluir a avaliac|5 estrelas|cinco estrelas/;
/* confere a resposta da IA: curta, em português, sem oferecer nada em troca nem pedir para mudar a nota */
export function respostaValida(r) {
  const s = String(r || '').trim();
  if (s.length < 30 || s.length > 700) return false;
  if (PROIBIDO.test(sa(s))) return false;
  if (/\b(the|thank you|sorry|we)\b/i.test(s)) return false;
  return true;
}

export function pedidoIA(p, negocio, contato) {
  return 'Você escreve a resposta pública do dono de um pequeno negócio brasileiro a uma avaliação no Google.\n' +
    'Regras: português do Brasil, tom humano e educado, no máximo 4 frases curtas, sem exagero. Agradeça. ' +
    'Se for crítica: peça desculpas sem discutir, não culpe o cliente, não invente fatos nem desculpas, e convide para conversar' + (contato ? ' pelo WhatsApp ' + contato : ' em particular') + '. ' +
    'NUNCA ofereça desconto, brinde, cupom ou nada em troca, NUNCA peça para mudar ou apagar a nota, não cite dados pessoais. ' +
    (ehDelivery(p.texto) && negativa(p.texto, p.estrelas) ? 'Se for problema de entrega ou pedido, convide para falar com o restaurante para resolver, sem prometer nada em público. ' : '') +
    'Termine com o nome do negócio' + (negocio ? ' (' + negocio + ')' : '') + '. Responda só com o texto da resposta, sem aspas.\n\n' +
    'Nome do cliente: ' + (primeiroNome(p.nome) || 'não informado') + '\n' + (p.estrelas ? 'Nota: ' + p.estrelas + ' de 5\n' : '') + 'Avaliação: ' + p.texto;
}

export async function prepararResposta(env, p, negocio, contato) {
  if (env && env.AI) {
    for (const modelo of ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/google/gemma-4-26b-a4b-it']) {
      try {
        const r = await env.AI.run(modelo, { messages: [{ role: 'user', content: pedidoIA(p, negocio, contato) }], max_tokens: 300, temperature: 0.4 });
        const t = String((r && (r.response || (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content))) || '').trim().replace(/^["“]|["”]$/g, '');
        if (respostaValida(t)) return { texto: t, ia: true };
      } catch (e) { /* tenta o próximo; se nenhum, usa o modelo */ }
    }
  }
  return { texto: respostaModelo(p, negocio, contato), ia: false };
}

export const COMO_RESPONDER = '⭐ *Responder avaliação do Google*\n\nAbra a avaliação no Google (Maps ou app Perfil da Empresa), toque e segure no texto para copiar e me mande assim:\n\n*responder avaliação da Maria:* e cole o que ela escreveu (se souber, diga as estrelas: "2 estrelas").\n\nEu devolvo a resposta pronta. Você confere, cola em *Responder* no Google e publica.';

export const DICAS_AVALIACAO = '📈 *Como subir sua nota no Google, do jeito certo:*\n\n1. Peça para *todos* os clientes, do mesmo jeito: eu preparo a mensagem com o seu link (mande *pedir avaliação para Maria*).\n2. Deixe a *plaquinha com QR code* no balcão: mande *plaquinha* que eu monto com o seu link.\n3. Responda *todas* as avaliações, as boas e as ruins, em até 2 dias: mande *responder avaliação* e cole o texto.\n4. Na crítica, peça desculpas e chame para resolver no privado. Quem lê vê que você se importa.\n\n🚫 Regra do Google: nada de brinde ou desconto em troca de nota, e nada de avaliação comprada ou de parente.';

/* ===== Restaurante/delivery: reclamação de entrega vira chance de trazer o cliente para o pedido direto ===== */
export function ehDelivery(texto) { return /entreg|delivery|ifood|motoboy|motoqueiro|chegou fri|veio fri|demor|pedido|veio errad|faltando|rappi|99 ?food|aiqfome|keeta/.test(sa(texto)); }
export function viaApp(texto) { return /ifood|rappi|99 ?food|aiqfome|keeta/.test(sa(texto)); }

/* mensagem para quando o cliente procurar o restaurante: desculpa + cortesia SEM condição + pedido direto */
export function mensagemCortesia(p, negocio, linkCardapio) {
  const nome = primeiroNome(p.nome);
  return 'Oi' + (nome ? ', ' + nome : '') + '! Aqui é ' + (negocio ? 'da ' + negocio : 'do restaurante') + '. Obrigado por falar com a gente e, de novo, desculpe pelo problema no seu pedido. ' +
    'Como pedido de desculpas, o seu próximo pedido vai com uma cortesia nossa: [escreva aqui a cortesia, ex.: a sobremesa ou a entrega grátis]. ' +
    'Se quiser, pode pedir direto com a gente' + (linkCardapio ? ', pelo nosso cardápio: ' + linkCardapio : ', é só mandar o pedido por aqui') + '. Vai ser um prazer te atender do jeito que você merece! 😊';
}

export function planoDelivery(p) {
  const app = viaApp(p.texto);
  return '🍽️ *Reclamação de entrega: o que eu faria*\n\n' +
    '1️⃣ Responda em público com calma (2ª mensagem). Quem lê vê que você se importa.\n' +
    '2️⃣ Quando o cliente te chamar, mande a 3ª mensagem: desculpa + uma *cortesia* + o convite para pedir *direto com você*.\n\n' +
    '💰 *Por que vale a pena:* você recupera o cliente; o próximo pedido vem pelo seu canal, sem a comissão do aplicativo; e a cortesia custa menos que perder o cliente.\n\n' +
    '⚖️ *Duas regras para não ter problema:*\n• A cortesia é desculpa, *sem condição*. Nunca peça para mudar ou apagar a avaliação em troca: o Google proíbe e pode remover avaliações e punir o perfil.\n' +
    (app ? '• A reclamação veio do aplicativo: responda por lá e *não use o telefone ou os dados do pedido* para chamar o cliente fora. O contrato do iFood proíbe usar os dados dos clientes dos pedidos. Espere ele te procurar.' :
      '• Não use dados de pedido de aplicativo (iFood e outros) para chamar o cliente fora dele: o contrato proíbe. Espere ele te procurar.');
}

export function ehPlaquinha(t) {
  return /^(?:a |minha |quero (?:a |uma )?|fazer (?:a |uma )?|gerar (?:a |uma )?|criar (?:a |uma )?)?(?:plaquinha|plaqueta|placa)(?: (?:d[aeo]|para|pra|no|na))?(?: (?:avaliac\w*|google|balcao|mesa))*$/.test(t) && !/^(?:minha )?placa$/.test(t) ||
    /^(?:quero |gerar |o |um )?qr ?code (?:d[aeo]|para|pra) (?:avaliac\w*|google)$/.test(t);
}
export function linkPlaquinha(site, google, negocio) { return site + '/ferramentas/placa-avaliacao/#g=' + encodeURIComponent(google) + (negocio ? '&n=' + encodeURIComponent(negocio) : ''); }
