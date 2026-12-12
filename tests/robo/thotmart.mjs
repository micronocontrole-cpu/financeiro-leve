// Webhook da Hotmart: casos reais de pagamento (aprovação, renovação, pedido de reembolso, tentativa recusada, troca de plano, reembolso, atraso, cortesia)
import { db, instalar, manda as mb, enviados, env } from './mock.mjs';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
import { onRequestPost as hotPost, telefoneHotmart, decidir } from '../../functions/api/hotmart.js';
instalar({ outro: (u) => { throw new Error('fetch ' + u); } });
const ok = (c, msg) => { if (!c) { console.log('❌ FALHOU: ' + msg); process.exitCode = 1; } else console.log('✅ ' + msg); };
const hp = (body, tok = 'hot') => hotPost({ request: new Request('https://x/api/hotmart', { method: 'POST', headers: { 'x-hotmart-hottok': tok }, body: JSON.stringify(body) }), env });
const plano = t => (db.wa_clientes.find(c => c.telefone === t) || {}).plano;
const compra = e => JSON.parse(db.wa_mensagens.find(x => x.id === 'compra:' + e).telefone);
const ev = (event, email, phone, transaction, planId, extra) => Object.assign({ event, data: { buyer: { email, checkout_phone: phone, name: 'Cliente' }, purchase: { transaction }, subscription: planId ? { plan: { id: planId }, subscriber: { code: 'S-' + email } } : undefined, product: { id: 'P1' } } }, extra || {});

// telefone
ok(telefoneHotmart({ buyer: { checkout_phone: '(61) 99911-2233' } }) === '5561999112233', 'telefone com máscara');
ok(telefoneHotmart({ buyer: { checkout_phone: '+55 61 99911-2233' } }) === '5561999112233', 'telefone com +55');
ok(telefoneHotmart({ buyer: { checkout_phone: '061999112233' } }) === '5561999112233', 'telefone com 0 na frente');
ok(telefoneHotmart({ buyer: { phone: { ddi: '55', ddd: '61', number: '999112233' } } }) === '5561999112233', 'telefone em partes');
ok(telefoneHotmart({ buyer: {} }) === '', 'sem telefone');

// regras puras
ok(decidir('PURCHASE_PROTEST', 'ativo', { plano: 'ativo' }, {}).cliente === '', 'pedido de reembolso não muda o acesso');
ok(decidir('PURCHASE_CANCELED', 'teste', null, { transacao: 'X' }).cliente === '', 'cartão recusado não corta o teste');

// token
let r = await hp(ev('PURCHASE_APPROVED', 'a@x.com', '61999112233', 'T1', 'mensal'), 'errado');
ok(r.status === 401, 'hottok errado é recusado');

// A: estava no teste, conversa aberta → assina
const A = '5561999112233';
await mb(wpost, A, 'vendi 50 no pix');
let n = enviados.length;
r = await (await hp(ev('PURCHASE_APPROVED', 'a@x.com', '(61) 99911-2233', 'T1', 'mensal'))).json();
ok(plano(A) === 'ativo' && r.plano === 'ativo', 'compra aprovada ativa o número do checkout');
ok(enviados.slice(n).some(m => m.type === 'text' && /Pagamento confirmado/.test(m.text.body)), 'robô agradece na conversa aberta');
n = enviados.length; await hp(ev('PURCHASE_APPROVED', 'a@x.com', '61999112233', 'T2', 'mensal'));
ok(plano(A) === 'ativo' && !enviados.slice(n).some(m => m.type === 'text' && /Pagamento confirmado/.test(m.text.body)), 'renovação mensal: continua ativo e não manda mensagem de novo');
await hp(ev('PURCHASE_PROTEST', 'a@x.com', '61999112233', 'T2', 'mensal'));
ok(plano(A) === 'ativo', 'pedido de reembolso: continua ativo até o reembolso sair');
await hp(ev('PURCHASE_CANCELED', 'a@x.com', '61999112233', 'T9', 'mensal'));
ok(plano(A) === 'ativo', 'outra tentativa recusada não derruba a assinatura paga');
await hp(ev('PURCHASE_REFUNDED', 'a@x.com', '61999112233', 'T2', 'mensal'));
ok(plano(A) === 'cancelado', 'reembolso da compra ativa cancela');

// B: no teste, gerou Pix/boleto e não pagou
const B = '5561988887777';
await mb(wpost, B, 'oi');
await hp(ev('PURCHASE_EXPIRED', 'b@x.com', '61988887777', 'T5', 'mensal'));
ok(plano(B) === 'teste', 'Pix/boleto vencido não corta o teste grátis');
r = await mb(wpost, B, 'ativar b@x.com'); ok(!/ativada/.test(r), '"ativar e-mail" não libera compra que não foi paga');
await hp(ev('PURCHASE_DELAYED', 'b@x.com', '61988887777', 'T5', 'mensal'));
ok(plano(B) === 'teste', 'atraso não mexe em quem está no teste');

// C: mensal → anual, depois cancela o mensal antigo
const C = '5561977771111';
await hp(ev('PURCHASE_APPROVED', 'c@x.com', '61977771111', 'T10', 'mensal'));
await hp(ev('PURCHASE_APPROVED', 'c@x.com', '61977771111', 'T11', 'anual'));
await hp(ev('SUBSCRIPTION_CANCELLATION', 'c@x.com', '61977771111', '', 'mensal'));
ok(plano(C) === 'ativo', 'cancelar o mensal antigo não derruba o anual que está ativo');
await hp(ev('SUBSCRIPTION_CANCELLATION', 'c@x.com', '61977771111', '', 'anual'));
ok(plano(C) === 'cancelado', 'cancelar o plano ativo cancela');
ok(compra('c@x.com').plano === 'cancelado', 'registro da compra acompanha');

// D: atraso na recorrência
const D = '5561966662222';
await hp(ev('PURCHASE_APPROVED', 'd@x.com', '61966662222', 'T20', 'mensal'));
await hp(ev('PURCHASE_DELAYED', 'd@x.com', '61966662222', 'T21', 'mensal'));
ok(plano(D) === 'atrasado', 'recorrência atrasada → atrasado');
await hp(ev('PURCHASE_APPROVED', 'd@x.com', '61966662222', 'T21', 'mensal'));
ok(plano(D) === 'ativo', 'pagou o atrasado → volta a ativo');

// E: cortesia
const E = '5561955553333';
db.wa_clientes.push({ telefone: E, plano: 'cortesia', criado_em: new Date().toISOString() });
await hp(ev('PURCHASE_REFUNDED', 'e@x.com', '61955553333', 'T30', 'mensal'));
ok(plano(E) === 'cortesia', 'reembolso de outra coisa não tira a cortesia');
await hp(ev('PURCHASE_APPROVED', 'e@x.com', '61955553333', 'T31', 'mensal'));
ok(plano(E) === 'ativo', 'cortesia que assina vira ativo');

// evento desconhecido
r = await (await hp(ev('PURCHASE_BILLET_PRINTED', 'f@x.com', '61944444444', 'T40', 'mensal'))).json();
ok(r.ignorado === 'PURCHASE_BILLET_PRINTED' && !db.wa_clientes.some(c => c.telefone === '5561944444444'), 'boleto impresso só registra');

// quem comprou pelo site sem nunca falar com o robô: cria o cliente ativo, sem mensagem
n = enviados.length; await hp(ev('PURCHASE_APPROVED', 'g@x.com', '61933334444', 'T50', 'anual'));
ok(plano('5561933334444') === 'ativo' && !enviados.slice(n).length, 'compra direta pelo site: cria ativo e não manda mensagem (conversa fechada)');
