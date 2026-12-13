// Divulgar: promoção pelo WhatsApp → arte (link), legenda, texto do Status e lembrete
import { db, instalar, manda as mb, enviados, env, midias, storage } from './mock.mjs';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
import { onRequestGet as promoGet } from '../../functions/api/promo.js';
import { pedidoPromo, lerPromo, textoOferta, legendas, hashtags, icsPostar } from '../../lib/promo.js';
instalar({ outro: (u) => { throw new Error('fetch ' + u); } });
const ok = (c, msg) => { if (!c) { console.log('❌ FALHOU: ' + msg); process.exitCode = 1; } else console.log('✅ ' + msg); };

// 1) frases
const casos = [
  ['promoção: bolo de pote 3 por 20 até sábado', 'bolo de pote', '3 por R$ 20', 'até sábado'],
  ['Promoção corte + escova de 80 por 60 só hoje', 'corte + escova', 'De R$ 80 por R$ 60', 'só hoje'],
  ['faz uma promoção de pastel por 8 reais até domingo', 'pastel', 'Por R$ 8', 'até domingo'],
  ['oferta: camiseta básica R$ 39,90 até dia 20', 'camiseta básica', 'Por R$ 39,90', 'até dia 20'],
  ['divulgar marmita fitness 2 por 35 enquanto durar o estoque', 'marmita fitness', '2 por R$ 35', 'enquanto durar o estoque'],
  ['promo brigadeiro gourmet 20% de desconto neste fim de semana', 'brigadeiro gourmet', '20% de desconto', 'neste fim de semana'],
  ['post leve 3 pague 2 em sabonete artesanal até sexta-feira', 'sabonete artesanal', 'Leve 3, pague 2', 'até sexta-feira'],
  ['promoção de natal: panetone caseiro por 45', 'panetone caseiro', 'Por R$ 45', '']
];
for (const [f, prod, of, val] of casos) {
  const q = pedidoPromo(f), p = lerPromo(q.texto);
  ok(p.produto === prod && textoOferta(p) === of && p.validade === val, '"' + f + '" → ' + [p.produto, textoOferta(p), p.validade].join(' | '));
}
ok(lerPromo('natal: panetone caseiro por 45').tema === 'Natal', 'tema da promoção');
ok(pedidoPromo('promoção').texto === '' && pedidoPromo('Promoção!').texto === '', 'só a palavra pede instruções');
for (const f of ['vendi 50 no pix', 'postei 20', 'promocional', 'paguei 30 de gás', 'a Maria pagou 50 do fiado']) ok(pedidoPromo(f) === null, '"' + f + '" não é promoção');
const leg = legendas(lerPromo('bolo de pote 3 por 20 até sábado'), { negocio: 'Doces da Ana', cidade: 'Brasília/DF' }, '5561999001122', 0);
ok(/PROMOÇÃO: Bolo de pote!/.test(leg.tons.direto.feed) && /3 por R\$ 20, até sábado/.test(leg.tons.direto.feed) && /\(61\) 99900-1122/.test(leg.feed) && /Doces da Ana/.test(leg.feed) && /#bolodepote/.test(leg.feed) && /#brasilia/.test(leg.feed), 'legenda do feed com oferta, WhatsApp, negócio e hashtags');
ok(/^🔥 Bolo de pote: 3 por R\$ 20 até sábado!/.test(leg.tons.direto.status), 'texto do Status (direto)');
ok(leg.feed === leg.tons.carinho.feed && /💛/.test(leg.feed) && /Bolo de pote está saindo 3 por R\$ 20, até sábado\./.test(leg.feed) && /que eu separo o seu/.test(leg.feed) && /Conto com vocês/.test(leg.feed), 'padrão é o jeito carinhoso, como o dono fala');
ok(/Alerta de promoção/.test(leg.tons.divertido.feed) && /ninguém avisou/.test(leg.tons.divertido.feed), 'jeito divertido');
const legS = legendas(lerPromo('corte + escova de 80 por 60 só hoje'), {}, '5561999001122', 1);
ok(/marcar o seu horário/.test(legS.feed) && /marcar o seu horário/.test(legS.tons.carinho.status), 'serviço: marcar horário em vez de separar');
const pd = lerPromo('bolo de pote 3 por 20 até sábado. Receita da minha avó');
ok(pd.produto === 'bolo de pote' && pd.extra === 'Receita da minha avó.' && /Receita da minha avó\./.test(legendas(pd, {}, '5561999001122', 0).feed), 'detalhe do dono entra na legenda');
ok(!/R\$ 39\./.test(lerPromo('camiseta R$ 39,90 até dia 20').extra || ''), 'vírgula do preço não quebra a frase');
ok(hashtags({ produto: 'x' }, {}).length >= 2, 'hashtags sem cidade');
const ics = icsPostar('bolo de pote', '2026-12-20', 18, 'https://x');
ok(/DTSTART:20261220T210000Z/.test(ics) && /BEGIN:VALARM/.test(ics) && /Postar a promoção: bolo de pote/.test(ics), 'lembrete às 18h de Brasília');

// 2) pelo robô, só texto
const A = '5561999778899';
let n = enviados.length;
await mb(wpost, A, 'promoção: bolo de pote 3 por 20 até sábado');
let novos = enviados.slice(n);
const bot = novos.find(m => m.type === 'interactive' && m.interactive.type === 'cta_url');
ok(bot && /promoção está pronta/.test(bot.interactive.body.text) && /3 por R\$ 20/.test(bot.interactive.body.text) && /Com foto fica melhor/.test(bot.interactive.body.text), 'robô responde com o botão da arte');
const url = bot && bot.interactive.action.parameters.url;
ok(/^https:\/\/micronocontrole\.com\/divulgar\/#t=[^&]+&p=[a-z0-9]+$/.test(url || ''), 'link da arte com token no # (não vai para o servidor)');
ok(novos.some(m => m.type === 'text' && /Bolo de pote/.test(m.text.body) && /#promocao/.test(m.text.body)), 'legenda pronta numa mensagem separada');
ok(db.wa_mensagens.some(r => r.id.startsWith('promo:' + A + ':')), 'promoção guardada');
const h = new URLSearchParams(url.split('#')[1]);
let r = await promoGet({ request: new Request('https://x/api/promo?t=' + encodeURIComponent(h.get('t')) + '&p=' + h.get('p')), env });
let j = await r.json();
ok(r.status === 200 && j.produto === 'bolo de pote' && j.oferta === '3 por R$ 20' && j.validade === 'até sábado' && j.foto === false && /Bolo de pote/.test(j.legenda) && j.tons && j.tons.divertido && /Alerta/.test(j.tons.divertido.feed) && j.whats === '(61) 99977-8899', 'API devolve a promoção para a página');
r = await promoGet({ request: new Request('https://x/api/promo?t=' + encodeURIComponent(h.get('t')) + '&p=' + h.get('p') + '&ics=20'), env });
ok(r.status === 200 && /text\/calendar/.test(r.headers.get('Content-Type')) && /T230000Z/.test(await r.text()), 'API devolve o lembrete .ics');
r = await promoGet({ request: new Request('https://x/api/promo?t=errado&p=' + h.get('p')), env });
ok(r.status === 401, 'token errado não abre');
r = await promoGet({ request: new Request('https://x/api/promo?t=' + encodeURIComponent(h.get('t')) + '&p=zzz'), env });
ok(r.status === 404, 'promoção de outro id não abre');

// 3) só a palavra e sem produto
n = enviados.length; await mb(wpost, A, 'promoção');
ok(enviados.slice(n).some(m => m.type === 'text' && /Divulgar uma promoção/.test(m.text.body)), '"promoção" sozinho ensina como mandar');
n = enviados.length; await mb(wpost, A, 'promoção por 20');
ok(enviados.slice(n).some(m => m.type === 'text' && /Qual é o produto/.test(m.text.body)), 'sem produto: pergunta o produto');
n = enviados.length; await mb(wpost, A, 'promoção pão de mel');
ok(enviados.slice(n).some(m => m.type === 'interactive' && /Faltou o preço/.test(m.interactive.body.text)), 'sem preço: faz a arte e avisa que faltou o preço');

// 4) foto com legenda
midias.pf1 = [new Uint8Array(3000).fill(7), 'image/jpeg'];
n = enviados.length;
await mb(wpost, A, { type: 'image', image: { id: 'pf1', mime_type: 'image/jpeg', caption: 'promoção marmita fitness 2 por 35 até sexta' } });
novos = enviados.slice(n);
const bot2 = novos.find(m => m.type === 'interactive' && m.interactive.type === 'cta_url');
ok(bot2 && !/Com foto fica melhor/.test(bot2.interactive.body.text) && /2 por R\$ 35/.test(bot2.interactive.body.text), 'foto com legenda vira promoção com foto');
ok(Object.keys(storage).some(k => k.startsWith(A + '/promo/') && k.endsWith('.jpg')), 'foto guardada no armazenamento');
const h2 = new URLSearchParams(bot2.interactive.action.parameters.url.split('#')[1]);
j = await (await promoGet({ request: new Request('https://x/api/promo?t=' + encodeURIComponent(h2.get('t')) + '&p=' + h2.get('p')), env })).json();
ok(j.foto === true, 'API diz que tem foto');
r = await promoGet({ request: new Request('https://x/api/promo?t=' + encodeURIComponent(h2.get('t')) + '&p=' + h2.get('p') + '&foto=1'), env });
ok(r.status === 200 && /image\/jpeg/.test(r.headers.get('Content-Type')), 'API entrega a foto pelo mesmo domínio');
ok(!db.wa_lancamentos.some(l => l.telefone === A), 'promoção não vira lançamento no caixa');
