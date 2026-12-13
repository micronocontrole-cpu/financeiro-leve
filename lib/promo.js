/* Micro no Controle — "Divulgar": o cliente manda a promoção (texto, áudio ou foto com legenda)
   e recebe a arte (feed e status), a legenda com hashtags e o texto do Status.
   Sem IA paga: a frase é lida por regras e as legendas saem de modelos. */

import { tipoDaVenda } from './dasn.js';

function sa(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function brl(n) { const v = Math.round(Number(n) * 100) / 100; return 'R$ ' + (Number.isInteger(v) ? String(v) : v.toFixed(2).replace('.', ',')).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function num(s) { s = String(s || '').replace(/\s/g, ''); if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, ''); return Number(s.replace(',', '.')); }
function cap(s) { s = String(s || '').trim(); return s.charAt(0).toUpperCase() + s.slice(1); }

/* "promoção: bolo de pote 3 por 20 até sábado", "faz uma oferta de ...", "divulgar ...", "post ..." → texto da promoção ('' = só a palavra) */
export function pedidoPromo(t) {
  const s = String(t || '').trim();
  const m = sa(s).match(/^(?:(?:faz|faca|fazer|cria|criar|monta|montar|gera|gerar|quero|preciso de)\s+)?(?:uma\s+|um\s+|a\s+|o\s+|minha\s+|meu\s+)?(promocao|promo|oferta|divulgacao|divulgar|divulga|anuncio|anunciar|post|postagem|arte da promocao|arte de promocao)(?=$|[\s:,.!-])/);
  if (!m) return null;
  let resto = s.slice(m[0].length).replace(/^\s*(?:d[eoa]s?|pra|para|sobre)?\s*[:,.!-]*\s*/i, '').trim();
  return { texto: resto };
}

const DIAS = 'segunda|terca|quarta|quinta|sexta|sabado|domingo';
const RX_VALIDADE = new RegExp('\\b(?:(?:so|somente|valido|valida|vale)\\s+)?(?:(?:ate|até)\\s+(?:(?:o|a|este|esta|esse|essa|o proximo|a proxima)\\s+)?(?:' + DIAS + '|amanha|hoje|o fim de semana|fim de semana|dia\\s+\\d{1,2}(?:\\s+de\\s+\\w+)?|\\d{1,2}\\/\\d{1,2})(?:-feira)?|(?:so\\s+)?hoje|amanha|neste fim de semana|nesse fim de semana|este fim de semana|esse fim de semana|no fim de semana|enquanto durar o estoque|enquanto durarem os estoques)\\b');

/* lê produto, preço e validade */
export function lerPromo(texto) {
  // a primeira frase traz produto, preço e validade; o resto é o detalhe do dono ("receita da minha avó")
  const partes = String(texto || '').split(/(?<=[.!?])\s+|\n+|\s+[—–]\s+/).map(function (x) { return x.trim(); }).filter(Boolean);
  const detalhe = partes.slice(1).join(' ').replace(/\s+/g, ' ').slice(0, 160);
  const orig = String(partes[0] || '').replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim();
  let s = sa(orig).replace(/r\$\s*/g, 'r$');
  const p = { produto: '', preco: 0, de: 0, qtd: 0, desconto: 0, leve: '', validade: '', extra: '' };
  // validade
  const v = s.match(RX_VALIDADE);
  if (v) { p.validade = validadeBonita(v[0]); s = s.replace(v[0], ' '); }
  let m;
  // leve 3 pague 2
  if ((m = s.match(/\bleve\s+(\d+)\s+(?:e\s+)?pague\s+(\d+)\b/))) { p.leve = 'Leve ' + m[1] + ', pague ' + m[2]; s = s.replace(m[0], ' '); }
  // 20% de desconto / 20% off
  if ((m = s.match(/\b(\d{1,2})\s*%\s*(?:de\s+desconto|off|de\s+off|desconto)?/))) { p.desconto = +m[1]; s = s.replace(m[0], ' '); }
  // de 30 por 20
  if ((m = s.match(/\bde\s+(?:r\$)?(\d[\d.,]*)\s*(?:reais)?\s+(?:por|a|pra|para)\s+(?:so\s+|apenas\s+)?(?:r\$)?(\d[\d.,]*)(?:\s*reais)?/))) { p.de = num(m[1]); p.preco = num(m[2]); s = s.replace(m[0], ' '); }
  // 3 por 20 / 2 unidades por 15
  else if ((m = s.match(/\b(\d{1,3})\s*(?:unidades?|un|pecas?|potes?|fatias?|caixas?|kits?)?\s+(?:por|a|pra)\s+(?:so\s+|apenas\s+)?(?:r\$)?(\d[\d.,]*)(?:\s*reais)?/)) && +m[1] < 50) { p.qtd = +m[1]; p.preco = num(m[2]); s = s.replace(m[0], ' '); }
  // por 20 / a 20 / r$20 / 20 reais
  else if ((m = s.match(/(?:\b(?:por|a|so|apenas|valor|preco)\s+(?:r\$)?(\d[\d.,]*)(?:\s*reais)?|r\$(\d[\d.,]*)|\b(\d[\d.,]*)\s*reais)/))) { p.preco = num(m[1] || m[2] || m[3]); s = s.replace(m[0], ' '); }
  if (!(p.preco > 0)) p.preco = 0;
  if (detalhe) p.extra = detalhe.charAt(0).toUpperCase() + detalhe.slice(1) + (/[.!?…]$/.test(detalhe) ? '' : '.');
  // o que sobra é o produto (no texto original, com acento)
  p.produto = produtoDe(orig, s);
  // "natal: panetone caseiro" → tema Natal, produto panetone caseiro
  const dois = p.produto.match(/^([^:]{2,25}):\s*(.+)$/);
  if (dois) { p.tema = cap(dois[1].trim()); p.produto = dois[2].trim(); }
  return p;
}
function validadeBonita(v) {
  let t = v.trim().replace(/^(so|somente|valido|valida|vale)\s+/, '');
  const mapa = { terca: 'terça', sabado: 'sábado', amanha: 'amanhã', ate: 'até' };
  t = t.replace(/\b(terca|sabado|amanha|ate)\b/g, function (x) { return mapa[x]; });
  if (/^hoje$/.test(t)) return 'só hoje';
  if (/^amanhã$/.test(t)) return 'até amanhã';
  return t;
}
function produtoDe(orig, restoSemAcento) {
  // mantém as palavras do original cuja forma sem acento ficou no resto
  const ficou = {}; restoSemAcento.split(/\s+/).filter(Boolean).forEach(function (w) { ficou[w] = (ficou[w] || 0) + 1; });
  const out = [];
  orig.split(/\s+/).forEach(function (w) {
    const k = sa(w).replace(/r\$\s*/g, 'r$');
    if (ficou[k]) { ficou[k]--; out.push(w); }
  });
  let t = out.join(' ').replace(/[,;:.!]+$/g, '').replace(/^[\s,;:.-]+/, '')
    .replace(/^(?:de|do|da|dos|das|no|na|em|o|a|os|as|um|uma|nosso|nossa|meu|minha)\s+/i, '')
    .replace(/\s+(?:de|do|da|e|com|por|a|o|no|na|em)$/i, '').trim();
  return t.slice(0, 60);
}

export function textoOferta(p) {
  if (p.leve) return p.leve;
  if (p.de && p.preco) return 'De ' + brl(p.de) + ' por ' + brl(p.preco);
  if (p.qtd && p.preco) return p.qtd + ' por ' + brl(p.preco);
  if (p.preco) return 'Por ' + brl(p.preco);
  if (p.desconto) return p.desconto + '% de desconto';
  return '';
}

export function faltaNaPromo(p) {
  if (!p.produto) return 'produto';
  if (!textoOferta(p)) return 'preco';
  return '';
}

function tag(s) { return '#' + sa(s).replace(/[^a-z0-9]+/g, ''); }
export function hashtags(p, perfil) {
  const t = ['#promocao', '#oferta'];
  const prod = sa(p.produto).replace(/\b(de|do|da|com|e|no|na|o|a|os|as|kit|caixa|unidade|unidades)\b/g, ' ').trim().split(/\s+/).filter(function (w) { return w.length > 2; });
  if (prod.length) { t.push(tag(String(p.produto).split(/\s+/).slice(0, 3).join(''))); if (prod.length > 1) t.push(tag(prod[0])); }
  const cidade = perfil && perfil.cidade ? String(perfil.cidade).split('/')[0] : '';
  if (cidade) { t.push(tag(cidade)); if (prod.length) t.push(tag(prod[0] + cidade)); }
  return t.filter(function (x, i) { return x.length > 2 && t.indexOf(x) === i; }).slice(0, 7);
}

export function telefoneBonito(tel) {
  const d = String(tel || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  if (d.length === 11) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
  if (d.length === 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
  return d;
}

/* "Bolo de pote está saindo 3 por R$ 20" */
export function fraseOferta(p) {
  const o = textoOferta(p);
  if (!o) return '';
  if (p.leve) return ' está no ' + o.charAt(0).toLowerCase() + o.slice(1);
  if (p.desconto && !p.preco) return ' está com ' + o;
  return ' está saindo ' + o.charAt(0).toLowerCase() + o.slice(1);
}

/* legendas do feed (Instagram/Facebook) e textos curtos do Status, em três jeitos:
   carinho (padrão, como o dono fala com a clientela), direto e divertido. Nada de inventar fatos sobre o produto. */
export function legendas(p, perfil, tel, semente) {
  const oferta = textoOferta(p), prod = cap(p.produto), val = p.validade ? (oferta ? ', ' : ' vale ') + p.validade : '';
  const fone = telefoneBonito(tel), neg = perfil && perfil.negocio ? '\n' + perfil.negocio : '';
  const tags = hashtags(p, perfil).join(' '), extra = p.extra ? '\n' + p.extra : '';
  const k = Math.abs(Number(semente) || 0) % 3, fr = fraseOferta(p);
  const tema = p.tema ? ' de ' + p.tema : '';
  const abreC = ['Oi, gente! Essa semana tem promoção' + tema + ' por aqui 💛', 'Passando pra contar uma novidade boa 💛', 'Preparei uma promoção' + tema + ' especial pra vocês 💛'][k];
  const servico = tipoDaVenda({ descricao: p.produto }, '') === 'servico';
  const carinho = abreC + '\n\n' + prod + fr + val + '.' + extra + '\n\n' + (servico ? 'É só me chamar no WhatsApp pra marcar o seu horário: ' : 'É só me chamar no WhatsApp que eu separo o seu: ') + fone + neg + '\n\nConto com vocês 🙏\n\n' + tags;
  const abreD = ['🔥 PROMOÇÃO' + tema.toUpperCase() + ': ' + prod + '!', '📣 Oferta especial de ' + prod + '!', '😍 Tá na promoção: ' + prod + '!'][k];
  const chama = ['📲 Peça pelo WhatsApp: ' + fone, '📲 Chama no WhatsApp e garante o seu: ' + fone, '📲 Faça seu pedido pelo WhatsApp: ' + fone][k];
  const direto = abreD + '\n\n' + (oferta ? '👉 ' + oferta + val + '.' : (p.validade ? '👉 Vale ' + p.validade + '.' : '')) + extra + '\n\n' + chama + neg + '\n\n' + tags;
  const divertido = 'Alerta de promoção' + tema + '! 🚨\n\n' + prod + fr + val + '. Depois não vale dizer que ninguém avisou 😅' + extra + '\n\n📲 Chama no WhatsApp: ' + fone + neg + '\n\n' + tags;
  const curto = prod + fr + (p.validade ? ' ' + p.validade : '');
  const tons = {
    carinho: { feed: carinho, status: '💛 ' + curto + (servico ? '! Me chama aqui pra marcar o seu horário' : '! Me chama aqui que eu separo o seu') },
    direto: { feed: direto, status: '🔥 ' + prod + (oferta ? ': ' + oferta.charAt(0).toLowerCase() + oferta.slice(1) : '') + (p.validade ? ' ' + p.validade : '') + '! Me chama aqui pra pedir 👇' },
    divertido: { feed: divertido, status: '🚨 Alerta de promoção: ' + curto.charAt(0).toLowerCase() + curto.slice(1) + '! Corre 😅' }
  };
  Object.keys(tons).forEach(function (t) { tons[t].feed = tons[t].feed.replace(/\n{3,}/g, '\n\n').replace(/\.\./g, '.'); });
  return { feed: tons.carinho.feed, status: tons.carinho.status, tons: tons };
}

export const COMO_PROMO = '📣 *Divulgar uma promoção*\n\nMe diga o produto, o preço e até quando vale. Por exemplo:\n• "promoção: bolo de pote 3 por 20 até sábado"\n• "promoção corte + escova de 80 por 60 só hoje"\n\n💛 Quer com a sua cara? Depois do preço, conte um detalhe seu: "promoção: bolo de pote 3 por 20 até sábado. Receita da minha avó."\n\n📸 Fica mais bonito com foto: mande a foto do produto com a frase na legenda.\n\nEu devolvo a arte para o feed e para o Status, a legenda com hashtags e o melhor horário para postar.';

/* arquivo .ics de um lembrete só (hora de Brasília, UTC-3) */
export function icsPostar(produto, dataIso, hora, link) {
  const h = Math.max(6, Math.min(23, +hora || 18));
  const ini = new Date(dataIso + 'T' + String(h).padStart(2, '0') + ':00:00-03:00');
  const fim = new Date(ini.getTime() + 15 * 60e3);
  const z = function (d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); };
  const esc = function (s) { return String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n'); };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Micro no Controle//Divulgar//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    'UID:postar-' + z(ini) + '-' + Math.random().toString(36).slice(2, 8) + '@micronocontrole.com', 'DTSTAMP:' + z(new Date()), 'DTSTART:' + z(ini), 'DTEND:' + z(fim),
    'SUMMARY:' + esc('📣 Postar a promoção: ' + produto), 'DESCRIPTION:' + esc('Abra a arte e toque em Compartilhar: ' + (link || '')),
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc('Hora de postar a promoção'), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
}
