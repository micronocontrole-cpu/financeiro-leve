import fs from 'node:fs'; import crypto from 'node:crypto';
import { onRequestPost } from '../../functions/api/whatsapp.js';
const jpg = fs.readFileSync('./assets/teste/boleto-exemplo.jpg');
const db = { wa_mensagens: [], wa_clientes: [], wa_pendentes: [], wa_lancamentos: [] }, enviados = []; let seq = 0;
globalThis.fetch = async (url, op = {}) => {
  const u = new URL(url), m = op.method || 'GET';
  if (u.hostname === 'sb.test') {
    const tab = u.pathname.split('/').pop(); const q = u.searchParams; let rows = db[tab];
    const filt = r => [...q].every(([k, v]) => ['select', 'order', 'limit'].includes(k) || !v.startsWith('eq.') || String(r[k]) === v.slice(3));
    if (m === 'GET') return new Response(JSON.stringify(rows.filter(filt)));
    if (m === 'POST') { const out = []; for (const r of JSON.parse(op.body)) { if (!r.id && tab !== 'wa_clientes') r.id = 'p' + (++seq); const k = r.id || r.telefone; if (rows.some(x => (x.id || x.telefone) === k)) continue; rows.push(r); out.push(r); } return new Response(JSON.stringify(out)); }
    if (m === 'DELETE') { db[tab] = rows.filter(r => !filt(r)); return new Response('[]'); }
    return new Response('[]');
  }
  if (u.hostname === 'graph.facebook.com') { if (m === 'POST') { enviados.push(JSON.parse(op.body)); return new Response('{}'); } return new Response(JSON.stringify({ url: 'https://midia.test/x', mime_type: 'image/jpeg' })); }
  if (u.hostname === 'midia.test') return new Response(jpg);
  throw new Error('fetch ' + url);
};
const env = { WA_APP_SECRET: 's', WA_TOKEN: 't', WA_PHONE_ID: '1', SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'k',
  AI: { toMarkdown: async () => [{ data: '' }], run: async () => ({ response: '{"tipo":"boleto","linha_digitavel":"99991.23459 67890.123457 67890.123457 6 16660000018745","vencimento":"20/12/2026","valor":"187,45","beneficiario":"DISTRIBUIDORA EXEMPLO LTDA"}' }) } };
let mid = 0;
async function manda(msg) {
  const p = JSON.stringify({ entry: [{ changes: [{ value: { messages: [Object.assign({ from: '556199000001', id: 'm' + (++mid) }, msg)] } }] }] });
  await onRequestPost({ request: new Request('https://x', { method: 'POST', body: p, headers: { 'x-hub-signature-256': 'sha256=' + crypto.createHmac('sha256', 's').update(p).digest('hex') } }), env });
  const u = enviados[enviados.length - 1]; return u.type === 'text' ? u.text.body : u.interactive.body.text + '\n  [' + (u.interactive.action.buttons ? u.interactive.action.buttons.map(b => b.reply.title + ' {' + b.reply.id + '}').join(' | ') : u.interactive.action.parameters ? 'link: ' + u.interactive.action.parameters.display_text : 'lista') + ']';
}
console.log('FOTO:\n' + await manda({ type: 'image', image: { id: 'img1', mime_type: 'image/jpeg' } }));
// frase clara (boleto lido e conferido) é anotada direto, com o botão Desfazer: não há mais o passo "Está certo?"
const conta = db.wa_lancamentos.find(l => l.tipo === 'conta');
if (!conta || Number(conta.valor) !== 187.45) { console.log('❌ FALHOU: foto do boleto não virou conta a pagar'); process.exitCode = 1; } else console.log('✅ foto do boleto virou conta a pagar de R$ 187,45');
if (db.wa_pendentes[0]) console.log('\nOK:\n' + await manda({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'ok:' + db.wa_pendentes[0].id } } }));
console.log('\nsalvo:', db.wa_lancamentos.map(l => [l.tipo, l.descricao, l.valor, l.data, l.origem]));
console.log('\nBOLETO (texto):\n' + await manda({ type: 'text', text: { body: 'boleto' } }));
console.log('\nPLANILHA:\n' + await manda({ type: 'document', document: { id: 'd1', mime_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', filename: 'x.xlsx' } }));
env.AI.run = async () => ({ response: 'não sei' });
console.log('\nFOTO ILEGÍVEL:\n' + await manda({ type: 'image', image: { id: 'img2', mime_type: 'image/jpeg' } }));
console.log('\nMENU:\n' + await manda({ type: 'text', text: { body: 'oi' } }));
