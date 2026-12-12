import crypto from 'node:crypto'; import fs from 'node:fs';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
const jpg = fs.readFileSync('./assets/teste/boleto-exemplo.jpg');
const db = { wa_mensagens: [], wa_clientes: [], wa_pendentes: [], wa_lancamentos: [], negocios: [], servicos: [], expediente: [], horarios: [] }, enviados = [];
globalThis.fetch = async (url, op = {}) => {
  const u = new URL(url), m = op.method || 'GET';
  if (u.hostname === 'sb.test' && u.pathname.startsWith('/storage/')) return new Response('{}');
  if (u.hostname === 'sb.test') {
    const tab = u.pathname.split('/').pop(); const q = u.searchParams; let rows = db[tab];
    const filt = r => [...q].every(([k, v]) => ['select', 'order', 'limit'].includes(k) || !v.startsWith('eq.') || String(r[k]) === v.slice(3));
    if (m === 'GET') return new Response(JSON.stringify(rows.filter(filt)));
    if (m === 'POST') { const out = []; for (const r of JSON.parse(op.body)) { if (!r.id && tab !== 'wa_clientes') r.id = crypto.randomUUID(); r.criado_em = r.criado_em || new Date().toISOString(); if (tab === 'wa_clientes') r.plano = 'teste'; const k = r.id || r.telefone; if (rows.find(x => (x.id || x.telefone) === k)) continue; rows.push(r); out.push(r); } return new Response(JSON.stringify(out)); }
    if (m === 'PATCH') { const b = JSON.parse(op.body); rows.filter(filt).forEach(r => Object.assign(r, b)); return new Response('[]'); }
    if (m === 'DELETE') { db[tab] = rows.filter(r => !filt(r)); return new Response('[]'); }
  }
  if (u.hostname === 'graph.facebook.com') { if (m === 'POST') { enviados.push(JSON.parse(op.body)); return new Response('{}'); } return new Response(JSON.stringify({ url: 'https://midia.test/x', mime_type: 'image/jpeg' })); }
  if (u.hostname === 'midia.test') return new Response(jpg);
  throw new Error('fetch ' + url);
};
let resposta = '{"itens":[{"nome":"Manicure","preco":"R$ 30,00"},{"nome":"Pedicure","preco":"35"},{"nome":"Pé e mão","preco":"60,00"},{"nome":"Esmaltação em gel","preco":"80","minutos":"60 min"}]}';
const env = { WA_APP_SECRET: 's', WA_TOKEN: 't', WA_PHONE_ID: '1', SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'k', AI: { toMarkdown: async () => [{ data: '' }], run: async () => ({ response: resposta }) } };
let mid = 0;
const fmt = u => u.type === 'text' ? u.text.body : u.interactive.body.text + ' [' + JSON.stringify((u.interactive.action.buttons || []).map(b => b.reply.id)) + ']';
async function manda(msg) {
  const antes = enviados.length;
  const p = JSON.stringify({ entry: [{ changes: [{ value: { messages: [Object.assign({ from: '556199000001', id: 'wamid.' + (++mid) }, msg)] } }] }] });
  await wpost({ request: new Request('https://x', { method: 'POST', body: p, headers: { 'x-hub-signature-256': 'sha256=' + crypto.createHmac('sha256', 's').update(p).digest('hex') } }), env });
  return enviados.slice(antes).map(fmt).join('\n---\n');
}
await manda({ type: 'text', text: { body: 'meu negócio é esmalteria da ana' } });
console.log('== foto com legenda\n' + await manda({ type: 'image', image: { id: 'x', mime_type: 'image/jpeg', caption: 'minha tabela de preços' } }));
console.log('== salvar\n' + await manda({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'tabok:' + db.wa_pendentes.at(-1).id } } }));
console.log('negócio:', db.negocios.map(n => [n.nome, n.slug]), '| serviços:', db.servicos.filter(s => s.ativo).map(s => s.nome + ' ' + s.minutos));
resposta = '{"tipo":"tabela_precos","texto":"Corte 40 Barba 30"}';
const r1 = await manda({ type: 'image', image: { id: 'y', mime_type: 'image/jpeg' } });
console.log('== foto sem legenda (IA diz que é tabela) →\n' + r1.slice(0, 300));
