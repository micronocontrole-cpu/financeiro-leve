import crypto from 'node:crypto'; import fs from 'node:fs';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
import { onRequestPost as cpost } from '../../functions/api/cardapio.js';
import { onRequestGet as pget, onRequestPost as ppost } from '../../functions/api/pedidos.js';
const db = { wa_mensagens: [], wa_clientes: [], wa_pendentes: [], wa_lancamentos: [], negocios: [] }, enviados = [];
globalThis.fetch = async (url, op = {}) => {
  const u = new URL(url), m = op.method || 'GET';
  if (u.hostname === 'sb.test') {
    const tab = u.pathname.split('/').pop(); const q = u.searchParams; let rows = db[tab];
    const filt = r => [...q].every(([k, v]) => ['select', 'order', 'limit'].includes(k) || (v.startsWith('in.') ? v.slice(4, -1).split(',').includes(String(r[k])) : v.startsWith('like.') ? String(r[k]).startsWith(decodeURIComponent(v.slice(5)).replace('*', '')) : !v.startsWith('eq.') || String(r[k]) === v.slice(3)));
    if (m === 'GET') return new Response(JSON.stringify(rows.filter(filt)));
    if (m === 'POST') { const merge = /merge-duplicates/.test((op.headers || {}).Prefer || ''); const out = []; for (const r of JSON.parse(op.body)) { if (!r.id && tab !== 'wa_clientes') r.id = crypto.randomUUID(); r.criado_em = r.criado_em || new Date().toISOString(); if (tab === 'wa_clientes') r.plano = 'teste'; const k = r.id || r.telefone; const ex = rows.find(x => (x.id || x.telefone) === k); if (ex) { if (merge) Object.assign(ex, r); continue; } rows.push(r); out.push(r); } return new Response(JSON.stringify(out)); }
    if (m === 'PATCH') { const b = JSON.parse(op.body); rows.filter(filt).forEach(r => Object.assign(r, b)); return new Response('[]'); }
    if (m === 'DELETE') { db[tab] = rows.filter(r => !filt(r)); return new Response('[]'); }
  }
  if (u.hostname === 'graph.facebook.com') { if (op.body && !u.pathname.includes('templates')) enviados.push(JSON.parse(op.body)); return new Response('{}'); }
  throw new Error('fetch ' + url);
};
const env = { WA_APP_SECRET: 's', WA_TOKEN: 't', WA_PHONE_ID: '1', SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'k' };
let mid = 0;
const fmt = u => u.type === 'text' ? u.text.body : u.interactive.type === 'cta_url' ? u.interactive.body.text + ' → ' + u.interactive.action.parameters.url : u.interactive.body.text + ' [' + JSON.stringify((u.interactive.action.buttons || []).map(b => b.reply.id)) + ']';
async function manda(msg) {
  const antes = enviados.length;
  const p = JSON.stringify({ entry: [{ changes: [{ value: { messages: [Object.assign({ from: '556199000001', id: 'wamid.' + (++mid) }, typeof msg === 'string' ? { type: 'text', text: { body: msg } } : msg)] } }] }] });
  await wpost({ request: new Request('https://x', { method: 'POST', body: p, headers: { 'x-hub-signature-256': 'sha256=' + crypto.createHmac('sha256', 's').update(p).digest('hex') } }), env });
  return enviados.slice(antes).map(fmt).join('\n---\n');
}
await manda('meu negócio é lanchonete do zé'); await manda('cardápio:\nX-burguer 25\nCoca lata 6');
console.log('== qr\n' + await manda('qr mesas 8'));
const painel = await manda('painel de pedidos'); console.log('== painel\n' + painel);
const tk = painel.split('#t=')[1];
let antes = enviados.length;
const r = await (await cpost({ request: new Request('https://x', { method: 'POST', body: JSON.stringify({ n: 'lanchonete-do-ze', mesa: '5', itens: [{ i: 0, q: 2 }, { i: 1, q: 1 }], obs: 'sem cebola', pagamento: 'Pagar no caixa' }) }), env })).json();
console.log('== pedido mesa', JSON.stringify(r)); console.log('aviso:', enviados.slice(antes).map(fmt).join(' | '));
const id = db.wa_mensagens.find(x => x.id.startsWith('pedido:')).id.split(':').pop();
console.log('== botão recebido\n' + await manda({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'pedrec:' + id } } }));
const g = await (await pget({ request: new Request('https://x/api/pedidos?t=' + tk), env })).json(); console.log('== painel GET', g.nome, g.pedidos.map(p => [p.mesa, p.status, p.cod, p.obs, p.total]));
console.log('pronto', await (await ppost({ request: new Request('https://x', { method: 'POST', body: JSON.stringify({ t: tk, id, acao: 'pronto' }) }), env })).json());
console.log('anotar', await (await ppost({ request: new Request('https://x', { method: 'POST', body: JSON.stringify({ t: tk, id, acao: 'anotar' }) }), env })).json());
console.log('lanc:', db.wa_lancamentos.map(l => [l.tipo, l.valor, l.descricao]));
const g2 = await (await pget({ request: new Request('https://x/api/pedidos?t=' + tk), env })).json(); fs.writeFileSync('/tmp/pedidos.json', JSON.stringify(g2));
console.log('falso', (await pget({ request: new Request('https://x/api/pedidos?t=a.b'), env })).status);
