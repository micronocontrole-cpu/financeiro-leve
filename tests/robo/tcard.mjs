import crypto from 'node:crypto'; import fs from 'node:fs';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
import { onRequestGet as cget, onRequestPost as cpost } from '../../functions/api/cardapio.js';
const db = { wa_mensagens: [], wa_clientes: [], wa_pendentes: [], wa_lancamentos: [], negocios: [] }, enviados = [];
globalThis.fetch = async (url, op = {}) => {
  const u = new URL(url), m = op.method || 'GET';
  if (u.hostname === 'sb.test') {
    const tab = u.pathname.split('/').pop(); const q = u.searchParams; let rows = db[tab];
    const filt = r => [...q].every(([k, v]) => ['select', 'order', 'limit'].includes(k) || (v.startsWith('in.') ? v.slice(4, -1).split(',').includes(String(r[k])) : v.startsWith('like.') ? String(r[k]).startsWith(v.slice(5).replace('*', '')) : !v.startsWith('eq.') || String(r[k]) === v.slice(3)));
    if (m === 'GET') return new Response(JSON.stringify(rows.filter(filt)));
    if (m === 'POST') { const merge = /merge-duplicates/.test((op.headers || {}).Prefer || ''); const out = []; for (const r of JSON.parse(op.body)) { if (!r.id && tab !== 'wa_clientes') r.id = crypto.randomUUID(); r.criado_em = r.criado_em || new Date().toISOString(); if (tab === 'wa_clientes') r.plano = 'teste'; const k = r.id || r.telefone; const ex = rows.find(x => (x.id || x.telefone) === k); if (ex) { if (merge) Object.assign(ex, r); continue; } rows.push(r); out.push(r); } return new Response(JSON.stringify(out)); }
    if (m === 'PATCH') { const b = JSON.parse(op.body); rows.filter(filt).forEach(r => Object.assign(r, b)); return new Response('[]'); }
    if (m === 'DELETE') { db[tab] = rows.filter(r => !filt(r)); return new Response('[]'); }
  }
  if (u.hostname === 'graph.facebook.com') { if (op.body && !u.pathname.includes('message_templates')) enviados.push(JSON.parse(op.body)); return new Response('{}'); }
  throw new Error('fetch ' + url);
};
const env = { WA_APP_SECRET: 's', WA_TOKEN: 't', WA_PHONE_ID: '1', WA_WABA_ID: '9', SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'k' };
let mid = 0;
const fmt = u => u.type === 'text' ? u.text.body : u.interactive ? u.interactive.body.text + ' [' + JSON.stringify((u.interactive.action.buttons || []).map(b => b.reply.id)) + ']' : JSON.stringify(u).slice(0, 120);
async function manda(msg) {
  const antes = enviados.length;
  const p = JSON.stringify({ entry: [{ changes: [{ value: { messages: [Object.assign({ from: '556199000001', id: 'wamid.' + (++mid) }, typeof msg === 'string' ? { type: 'text', text: { body: msg } } : msg)] } }] }] });
  await wpost({ request: new Request('https://x', { method: 'POST', body: p, headers: { 'x-hub-signature-256': 'sha256=' + crypto.createHmac('sha256', 's').update(p).digest('hex') } }), env });
  return enviados.slice(antes).map(fmt).join('\n---\n');
}
console.log('== cardápio sem nada\n' + await manda('cardápio'));
await manda('meu negócio é lanchonete do zé'); await manda('minha chave pix é 61999990000');
console.log('== salvar\n' + await manda('cardápio:\nLanches:\nX-burguer 25\nX-salada 28\nBebidas:\nCoca lata 6'));
console.log('modelos criados?', db.wa_mensagens.find(x => x.id === 'diag:modelos'));
const g = await (await cget({ request: new Request('https://x/api/cardapio?n=lanchonete-do-ze'), env })).json(); console.log('GET', JSON.stringify(g));
fs.writeFileSync('/tmp/cardapio.json', JSON.stringify(g));
const pedido = { n: 'lanchonete-do-ze', nome: 'Maria', entrega: 'entrega', endereco: 'Rua 5, casa 10', pagamento: 'Pix', itens: [{ i: 0, q: 2 }, { i: 2, q: 1 }, { i: 99, q: 3 }] };
let antes = enviados.length;
const r = await (await cpost({ request: new Request('https://x/api/cardapio', { method: 'POST', body: JSON.stringify(pedido) }), env })).json();
console.log('POST', r.ok, r.cod, r.total, r.pix ? 'pix ok' : 'sem pix', '\n', decodeURIComponent(r.whatsapp.split('text=')[1]));
console.log('aviso robô:', enviados.slice(antes).map(fmt).join(' | '));
const pid = db.wa_mensagens.find(x => x.id.startsWith('pedido:')).id.slice(7);
console.log('== anotar\n' + await manda({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'pedok:' + pid } } }));
console.log(await manda({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'pedok:' + pid } } }));
console.log('lanc:', db.wa_lancamentos.map(l => [l.tipo, l.valor, l.forma, l.descricao, l.texto]));
console.log('== fechar\n' + await manda('fechar cardápio'));
console.log('POST fechado', await (await cpost({ request: new Request('https://x/api/cardapio', { method: 'POST', body: JSON.stringify(pedido) }), env })).json());
