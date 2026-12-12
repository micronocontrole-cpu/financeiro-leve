// Testa o reforço da IA com respostas simuladas (sem chave real)
import fs from 'node:fs'; import crypto from 'node:crypto';
import { onRequestPost, onRequestGet } from '../../functions/api/whatsapp.js';
import { museConfig, museLigado } from '../../lib/muse.js';
const jpg = fs.readFileSync('./assets/teste/boleto-exemplo.jpg');
const db = { wa_mensagens: [], wa_clientes: [], wa_pendentes: [], wa_lancamentos: [] }, enviados = [], chamadas = []; let seq = 0, museResp = null;
globalThis.fetch = async (url, op = {}) => {
  const u = new URL(url), m = op.method || 'GET';
  if (u.hostname === 'openrouter.ai') { const b = JSON.parse(op.body); chamadas.push(b); return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(museResp(b)) } }], usage: { total_tokens: 321 } })); }
  if (u.hostname === 'sb.test' && u.pathname.startsWith('/storage/')) return new Response('{}');
  if (u.hostname === 'sb.test') {
    const tab = u.pathname.split('/').pop(); const q = u.searchParams; let rows = db[tab];
    const filt = r => [...q].every(([k, v]) => ['select', 'order', 'limit'].includes(k) || !v.startsWith('eq.') || String(r[k]) === v.slice(3));
    if (m === 'GET') return new Response(JSON.stringify(rows.filter(filt)));
    if (m === 'POST') { const merge = /merge-duplicates/.test((op.headers || {}).Prefer || ''); const out = []; for (const r of JSON.parse(op.body)) { if (!r.id && tab !== 'wa_clientes') r.id = 'p' + (++seq); const k = r.id || r.telefone; const ex = rows.find(x => (x.id || x.telefone) === k); if (ex) { if (merge) Object.assign(ex, r); continue; } rows.push(r); out.push(r); } return new Response(JSON.stringify(out)); }
    if (m === 'PATCH') { const b = JSON.parse(op.body); rows.filter(filt).forEach(r => Object.assign(r, b)); return new Response('[]'); }
    if (m === 'DELETE') { db[tab] = rows.filter(r => !filt(r)); return new Response('[]'); }
  }
  if (u.hostname === 'graph.facebook.com') { if (m === 'POST') { enviados.push(JSON.parse(op.body)); return new Response('{}'); } return new Response(JSON.stringify({ url: 'https://midia.test/x', mime_type: 'image/jpeg' })); }
  if (u.hostname === 'midia.test') return new Response(jpg);
  throw new Error('fetch ' + url);
};
const base = { WA_APP_SECRET: 's', WA_TOKEN: 't', WA_PHONE_ID: '1', WA_VERIFY_TOKEN: 'v', SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'k',
  AI: { toMarkdown: async () => [{ data: '' }], run: async () => ({ response: '{"tipo":"outro","texto":"borrado"}' }) } };
let env = { ...base, MUSE_API_KEY: 'sk-x' };
let mid = 0;
const fmt = u => u.type === 'text' ? u.text.body : u.interactive ? u.interactive.body.text : u.type;
async function manda(msg) {
  const antes = enviados.length;
  const p = JSON.stringify({ entry: [{ changes: [{ value: { messages: [Object.assign({ from: '556199000001', id: 'm' + (++mid) }, msg)] } }] }] });
  await onRequestPost({ request: new Request('https://x', { method: 'POST', body: p, headers: { 'x-hub-signature-256': 'sha256=' + crypto.createHmac('sha256', 's').update(p).digest('hex') } }), env });
  return enviados.slice(antes).map(fmt).join('\n---\n');
}
console.log('config padrão:', museConfig(env), 'ligado:', museLigado(env));
console.log('contributor recusado:', museLigado({ MUSE_API_KEY: 'x', MUSE_MODEL: 'meta/muse-spark-1.3-contributor' }));
console.log('sem chave:', museLigado({}));
museResp = () => ({ itens: [{ tipo: 'venda', valor: 30, nome: 'Zé', desc: 'Corte', data: '2026-12-05', forma: 'pix' }] });
console.log('\n== frase que as regras não pegam\n' + await manda({ type: 'text', text: { body: 'o zé acertou comigo aquele serviço de semana passada, caiu no pix agora' } }));
const c = chamadas.at(-1) || {}; console.log('chamadas IA:', chamadas.length); console.log('modelo:', c.model, '| provider:', JSON.stringify(c.provider), '| reasoning:', JSON.stringify(c.reasoning));
const n1 = chamadas.length; console.log('\n== frase que as regras pegam (não chama IA)\n' + await manda({ type: 'text', text: { body: 'vendi 50 no pix' } }), '\n chamou IA?', chamadas.length > n1);
museResp = () => ({ itens: [] });
console.log('\n== conversa (IA devolve vazio)\n' + await manda({ type: 'text', text: { body: 'quanto eu vendi essa semana mais ou menos' } }));
museResp = () => ({ tipo: 'boleto', linha_digitavel: '99991.23459 67890.123457 67890.123457 6 16660000018745', vencimento: '20/12/2026', valor: '187,45', beneficiario: 'DISTRIBUIDORA EXEMPLO LTDA' });
console.log('\n== foto que a leitura grátis não leu\n' + await manda({ type: 'image', image: { id: 'x', mime_type: 'image/jpeg' } }));
console.log('parte enviada:', chamadas.at(-1).messages[1].content[1].type);
env = { ...base, MUSE_API_KEY: 'sk-x', MUSE_LIMITE_DIA: '0' };
console.log('\n== limite 0 → não chama\n', museLigado(env));
env = { ...base, MUSE_API_KEY: 'sk-x', MUSE_LIMITE_DIA: '5' };
console.log('uso registrado:', db.wa_mensagens.find(r => r.id === 'config:muse_dia'));
museResp = () => ({ itens: [{ tipo: 'despesa', valor: 12, desc: 'Café' }] });
const r = await onRequestGet({ request: new Request('https://x/api/whatsapp?diag=v&muse=' + encodeURIComponent('tomei um café de doze')), env });
console.log('\n== diag muse\n' + (await r.text()).slice(0, 600));
