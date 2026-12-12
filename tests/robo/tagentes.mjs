import crypto from 'node:crypto';
import { clientesSumidos, fiadoParado, resumoDoDia } from '../../lib/agentes.js';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
const hoje = '2026-12-05';
const L = [];
const add = (tipo, nome, data, valor, extra) => L.push(Object.assign({ id: crypto.randomUUID(), telefone: '5561999000001', tipo, nome, data, valor, criado_em: data + 'T12:00:00Z' }, extra || {}));
['2026-09-01', '2026-09-22', '2026-10-13', '2026-10-30'].forEach(d => add('venda', 'Pedro', d, 40, { forma: 'pix', descricao: 'Corte' }));      // ritmo ~20 dias, parado 36
['2026-11-20', '2026-12-01'].forEach(d => add('venda', 'Ana', d, 60, { forma: 'pix' }));                                                         // em dia
add('venda', 'Carlos', '2026-09-10', 40, { forma: 'pix' });                                                                                         // 1 visita, 86 dias
add('venda', 'Bia', '2026-10-01', 40, { forma: 'pix' }); add('horario', 'Bia', '2026-12-10', 40);                                                   // já marcou
add('venda', 'João', '2026-11-10', 50, { forma: 'fiado' });                                                                                         // fiado 25 dias
add('conta', null, '2026-12-06', 180, { descricao: 'Luz', pago: false }); add('conta', null, '2026-12-20', 900, { descricao: 'Aluguel', pago: false });
console.log(clientesSumidos(L, hoje).map(s => [s.nome, s.parado, s.ritmo]));
console.log(fiadoParado(L, hoje).map(f => [f.nome, f.deve, f.dias]));
const r = resumoDoDia(L, hoje, {}); console.log(r.texto); console.log(r.linhas.map(l => l.id + ' | ' + l.titulo + ' | ' + l.desc));
// fluxo no webhook
const db = { wa_mensagens: [], wa_clientes: [], wa_pendentes: [], wa_lancamentos: L, negocios: [] }, enviados = [];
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
const fmt = u => u.type === 'text' ? u.text.body : u.interactive.body.text + ' [' + JSON.stringify((u.interactive.action.buttons || (u.interactive.action.sections || [{ rows: [] }])[0].rows).map(b => (b.reply || b).id)) + ']';
async function manda(msg) {
  const antes = enviados.length;
  const p = JSON.stringify({ entry: [{ changes: [{ value: { messages: [Object.assign({ from: '556199000001', id: 'wamid.' + (++mid) }, typeof msg === 'string' ? { type: 'text', text: { body: msg } } : msg)] } }] }] });
  await wpost({ request: new Request('https://x', { method: 'POST', body: p, headers: { 'x-hub-signature-256': 'sha256=' + crypto.createHmac('sha256', 's').update(p).digest('hex') } }), env });
  return enviados.slice(antes).map(fmt).join('\n---\n');
}
console.log('\n== primeira mensagem do dia\n' + await manda('resumo'));
console.log('\n== segunda mensagem (sem resumo)\n' + (await manda('fiado')).slice(0, 200));
console.log('\n== chamar de volta\n' + await manda({ type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: 'volta:Pedro' } } }));
console.log('\n== sinal\n' + await manda('sinal 30%'));
