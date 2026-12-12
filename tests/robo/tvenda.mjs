import crypto from 'node:crypto';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
import { onRequestPost as hpost } from '../../functions/api/hotmart.js';
import { onRequestGet as pget } from '../../functions/api/painel.js';
const db = { wa_mensagens: [], wa_clientes: [], wa_pendentes: [], wa_lancamentos: [] }, enviados = []; let seq = 0;
globalThis.fetch = async (url, op = {}) => {
  const u = new URL(url), m = op.method || 'GET';
  if (u.hostname === 'sb.test' && u.pathname.startsWith('/storage/')) return new Response(u.pathname.includes('/list/') ? '[]' : '{}');
  if (u.hostname === 'sb.test') {
    const tab = u.pathname.split('/').pop(); const q = u.searchParams; let rows = db[tab];
    const filt = r => [...q].every(([k, v]) => ['select', 'order', 'limit'].includes(k) || !v.startsWith('eq.') || String(r[k]) === v.slice(3));
    if (m === 'GET') return new Response(JSON.stringify(rows.filter(filt)));
    if (m === 'POST') { const merge = /merge-duplicates/.test((op.headers || {}).Prefer || ''); const out=[]; for (const r of JSON.parse(op.body)) { if (!r.id && tab !== 'wa_clientes') r.id = 'p' + (++seq); if (tab === 'wa_clientes' && !r.criado_em) r.criado_em = new Date().toISOString(), r.plano = r.plano || 'teste'; const k = r.id || r.telefone; const ex = rows.find(x => (x.id || x.telefone) === k); if (ex) { if (merge) Object.assign(ex, r); continue; } rows.push(r); out.push(r); } return new Response(JSON.stringify(out)); }
    if (m === 'DELETE') { db[tab] = rows.filter(r => !filt(r)); return new Response('[]'); }
    if (m === 'PATCH') { const b = JSON.parse(op.body); rows.filter(filt).forEach(r => Object.assign(r, b)); return new Response('[]'); }
  }
  if (u.hostname === 'graph.facebook.com') { enviados.push(JSON.parse(op.body)); return new Response('{}'); }
  throw new Error('fetch ' + url);
};
const env = { WA_APP_SECRET: 's', WA_TOKEN: 't', WA_PHONE_ID: '1', SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'k', HOTMART_HOTTOK: 'hot', HOTMART_CHECKOUT_URL: 'https://pay.hotmart.com/X123' };
let mid = 0;
const fmt = u => u.type === 'text' ? u.text.body : u.interactive.type === 'cta_url' ? u.interactive.body.text + ' [' + u.interactive.action.parameters.display_text + ' → ' + u.interactive.action.parameters.url.slice(0, 60) + '…]' : u.interactive.body.text + ' [' + JSON.stringify(u.interactive.action.buttons || u.interactive.action.sections[0].rows.map(r => r.id)) + ']';
async function manda(body, tel = '556199000001', tipo) {
  const antes = enviados.length;
  const msg = tipo ? body : { type: 'text', text: { body } };
  const p = JSON.stringify({ entry: [{ changes: [{ value: { messages: [Object.assign({ from: tel, id: 'm' + (++mid) }, msg)] } }] }] });
  await wpost({ request: new Request('https://x', { method: 'POST', body: p, headers: { 'x-hub-signature-256': 'sha256=' + crypto.createHmac('sha256', 's').update(p).digest('hex') } }), env });
  return enviados.slice(antes).map(fmt).join('\n---\n');
}
const btn = id => ({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id } } });
const r0 = await manda('assinatura'); console.log(JSON.stringify(db.wa_mensagens.filter(x=>x.id.startsWith('diag')))); console.log('== teste novo\n' + await manda('assinatura'));
console.log('== anota\n' + await manda('vendi 50 fiado pro João'));
if (db.wa_pendentes.length) await manda(btn('ok:' + db.wa_pendentes.at(-1).id), undefined, 1); // frase clara já é anotada direto
console.log('== cobrar sem pix\n' + await manda(btn('cobrar:João'), undefined, 1));
console.log('== chave\n' + await manda('minha chave pix é (61) 99999-0000'));
console.log('== negocio\n' + await manda('meu negócio é Barbearia do Zé'));
console.log('== cobrar com pix\n' + await manda(btn('cobrar:João'), undefined, 1));
console.log('== relatório\n' + await manda('relatório'));
// teste vencido
db.wa_clientes[0].criado_em = new Date(Date.now() - 8 * 864e5).toISOString();
console.log('== vencido anota\n' + await manda('vendi 30 no pix'));
console.log('== vencido consulta\n' + await manda('resumo'));
// hotmart
const hm = (body, tok = 'hot') => hpost({ request: new Request('https://x', { method: 'POST', body: JSON.stringify(body), headers: { 'x-hotmart-hottok': tok } }), env }).then(r => r.json());
console.log('== hotmart token errado', await hm({ event: 'PURCHASE_APPROVED', data: {} }, 'x'));
console.log('== hotmart aprovado', await hm({ event: 'PURCHASE_APPROVED', data: { buyer: { email: 'Ze@Gmail.com', name: 'Zé', checkout_phone: '61999000001' }, purchase: { transaction: 'HP1' }, subscription: { subscriber: { code: 'S1' } } } }));
console.log('clientes:', db.wa_clientes.map(c => [c.telefone, c.plano]));
console.log('== após pagar\n' + await manda('vendi 30 no pix'));
console.log('== hotmart outro número', await hm({ event: 'PURCHASE_APPROVED', data: { buyer: { email: 'maria@x.com', checkout_phone: '' } } }));
console.log('== ativar email (cliente novo)\n' + await manda('ativar maria@x.com', '556188887777'));
console.log('clientes:', db.wa_clientes.map(c => [c.telefone, c.plano]));
console.log('== cancelamento por assinatura', await hm({ event: 'SUBSCRIPTION_CANCELLATION', data: { subscriber: { email: 'ze@gmail.com', phone: { dddPhone: '61', phone: '999000001' } } } }));
console.log('clientes:', db.wa_clientes.map(c => [c.telefone, c.plano]));
// painel
const cta = enviados.find(e => e.interactive && e.interactive.type === 'cta_url' && /painel/.test(e.interactive.action.parameters.url)).interactive.action.parameters.url;
const tok = cta.split('#t=')[1];
const r = await pget({ request: new Request('https://x/api/painel?t=' + tok), env }); const j = await r.json();
console.log('== painel', r.status, j.negocio, j.plano, j.lancamentos.length);
const r2 = await pget({ request: new Request('https://x/api/painel?t=xx.yy'), env }); console.log('painel falso', r2.status);
import fs from 'node:fs'; fs.writeFileSync('/tmp/painel.json', JSON.stringify(j));
console.log('\n===== AVALIAÇÃO / SUPORTE / APAGAR');
db.wa_clientes.find(c => c.telefone === '5561999000001').plano = 'ativo';
console.log('== avaliação sem link\n' + await manda('pedir avaliação'));
console.log('== link\n' + await manda('meu link do google é https://g.page/r/CabcXYZ/review'));
console.log('== venda com nome\n' + await manda('vendi 45 de corte pro Pedro no pix'));
if (db.wa_pendentes.length) console.log(await manda(btn('ok:' + db.wa_pendentes.at(-1).id), undefined, 1));
console.log('== botão avaliar\n' + await manda(btn('avaliar:Pedro'), undefined, 1));
console.log('== texto avaliação\n' + await manda('pedir avaliação para Maria Clara'));
env.ADMIN_WHATSAPP = '61982250000';
console.log('== atendente\n' + await manda('falar com atendente'));
console.log('== admin suporte\n' + await manda('suporte', '556182250000'));
console.log('== admin responde\n' + await manda('responder 5561999000001 Oi! Já vi seu caso.', '556182250000'));
console.log('== apagar\n' + await manda('apagar meus dados'));
console.log(await manda(btn('apagartudo:sim'), undefined, 1));
console.log('lanc restantes:', db.wa_lancamentos.filter(l => l.telefone === '5561999000001').length, '| cliente:', db.wa_clientes.find(c => c.telefone === '5561999000001'));
