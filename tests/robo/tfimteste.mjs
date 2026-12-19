// Regra do fim do teste: consultas e ferramentas grátis continuam; o trabalho do assistente pede assinatura;
// cardápio no ar fica aberto mais 7 dias, com um aviso ao dono.
import { instalar, manda as mb, db, env } from './mock.mjs';
import { onRequestPost as wpost, cardapioLiberado, msgSoAssinante, agenteDoDia } from '../../functions/api/whatsapp.js';
import { onRequestGet as cget, onRequestPost as cpost } from '../../functions/api/cardapio.js';
instalar();
const manda = (de, m) => mb(wpost, de, m);
const ok = (c, msg) => { if (!c) { console.log('❌ FALHOU: ' + msg); process.exitCode = 1; } else console.log('✅ ' + msg); };
const TEL = '5561990000777', dias = n => new Date(Date.now() - n * 864e5).toISOString();
const pago = /plano pago|assine|assinar/i;

// funções puras
ok(cardapioLiberado({ plano: 'teste', criado_em: dias(3) }, env), 'no teste: cardápio liberado');
ok(cardapioLiberado({ plano: 'teste', criado_em: dias(10) }, env), '3 dias depois do teste: cardápio ainda no ar');
ok(!cardapioLiberado({ plano: 'teste', criado_em: dias(15) }, env), '8 dias depois do teste: cardápio fechado');
ok(cardapioLiberado({ plano: 'ativo', criado_em: dias(90) }, env), 'assinante: cardápio liberado');
ok(!msgSoAssinante({ plano: 'teste', criado_em: dias(2) }, env), 'no teste: nada bloqueado');
ok(/quem me deve/.test(msgSoAssinante({ plano: 'teste', criado_em: dias(9) }, env)), 'mensagem de bloqueio lembra o que continua grátis');

// durante o teste: monta cardápio e anota fiado
await manda(TEL, 'meu negócio é lanchonete teste');
const c1 = await manda(TEL, 'cardápio:\nX-burguer 25\nCoca lata 6');
ok(/lanchonete-teste/.test(c1), 'no teste: cardápio criado');
await manda(TEL, 'o Zé levou 30 fiado');
const pend = db.wa_pendentes.find(p => p.telefone === TEL);
if (pend) await manda(TEL, { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'ok:' + pend.id } } });
ok(db.wa_lancamentos.some(l => l.telefone === TEL && l.nome === 'Zé'), 'no teste: fiado anotado');

// teste acabou há 2 dias
db.wa_clientes.find(c => c.telefone === TEL).criado_em = dias(9);
ok(/Zé/.test(await manda(TEL, 'quem me deve')), 'depois: "quem me deve" continua');
ok(/30/.test(await manda(TEL, 'quanto o Zé deve?')), 'depois: saldo do cliente continua');
ok(/plaquinha|google/i.test(await manda(TEL, 'plaquinha')) && !pago.test(await manda(TEL, 'plaquinha')), 'depois: plaquinha continua grátis');
ok(pago.test(await manda(TEL, 'a Ana levou 20 fiado')), 'depois: anotar pede assinatura');
ok(pago.test(await manda(TEL, { type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'cobrar:' + encodeURIComponent('Zé') } } })), 'depois: cobrança pronta pede assinatura');
ok(pago.test(await manda(TEL, 'cardápio:\nX-tudo 30')), 'depois: editar cardápio pede assinatura');
ok(pago.test(await manda(TEL, 'criar agenda')), 'depois: criar agenda pede assinatura');
ok(pago.test(await manda(TEL, 'promoção: x-burguer por 20 hoje')), 'depois: arte de promoção pede assinatura');
ok(pago.test(await manda(TEL, 'responder avaliação: adorei o lanche, muito bom')), 'depois: responder avaliação pede assinatura');

// cardápio continua no ar (carência) e o dono recebe um aviso, uma vez
const g = await (await cget({ request: new Request('https://x/api/cardapio?n=lanchonete-teste'), env })).json();
ok(g.ok && !g.fechado, 'carência: página do cardápio aberta');
const env2 = Object.assign({}, env);
db.wa_mensagens = db.wa_mensagens.filter(m => !String(m.id).startsWith('agente:'));
await agenteDoDia(env2, TEL, '');
const aviso = db.wa_mensagens.find(m => m.id === 'gracaaviso:' + TEL);
ok(!!aviso, 'carência: dono avisado até quando o cardápio fica no ar');

// carência acabou
db.wa_clientes.find(c => c.telefone === TEL).criado_em = dias(15);
const g2 = await (await cget({ request: new Request('https://x/api/cardapio?n=lanchonete-teste'), env })).json();
ok(g2.ok && g2.fechado, 'depois da carência: cardápio aparece fechado');
const r = await (await cpost({ request: new Request('https://x/api/cardapio', { method: 'POST', body: JSON.stringify({ n: 'lanchonete-teste', nome: 'Maria', itens: [{ i: 0, q: 1 }] }) }), env })).json();
ok(!r.ok && /Fechado/.test(r.msg), 'depois da carência: pedido não entra');

// assinou: tudo volta
db.wa_clientes.find(c => c.telefone === TEL).plano = 'ativo';
ok(!pago.test(await manda(TEL, 'a Ana levou 20 fiado')), 'assinante: anota de novo');
const g3 = await (await cget({ request: new Request('https://x/api/cardapio?n=lanchonete-teste'), env })).json();
ok(!g3.fechado, 'assinante: cardápio aberto de novo');
