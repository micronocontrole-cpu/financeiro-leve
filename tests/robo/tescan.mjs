import fs from 'node:fs';
import { assinarLink, validarLink } from '../../lib/link.js';
import { onRequestPost } from '../../functions/api/escanear.js';
const t = await assinarLink('s', '5561990000010', 'escanear', 2);
console.log('link ok:', await validarLink('s', t, 'escanear'), '| outra finalidade:', await validarLink('s', t, 'painel'), '| alterado:', await validarLink('s', t.slice(0, -2) + 'xx', 'escanear'));
const db = { wa_mensagens: [], wa_clientes: [], wa_pendentes: [], wa_lancamentos: [] }, enviados = []; let seq = 0;
globalThis.fetch = async (url, op = {}) => { const u = new URL(url), m = op.method || 'GET';
  if (u.hostname === 'sb.test') { const tab = u.pathname.split('/').pop(); if (m === 'POST') { const out = JSON.parse(op.body).map(r => (r.id = r.id || 'p' + (++seq), db[tab].push(r), r)); return new Response(JSON.stringify(out)); } return new Response('[]'); }
  if (u.hostname === 'graph.facebook.com') { enviados.push(JSON.parse(op.body)); return new Response('{}'); } throw new Error(url); };
const env = { WA_APP_SECRET: 's', WA_TOKEN: 'x', WA_PHONE_ID: '1', SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'k', AI: { toMarkdown: async () => [{ data: '' }], run: async () => ({ response: '{"tipo":"boleto","linha_digitavel":"","vencimento":"20/12/2026","valor":"187,45","beneficiario":"DISTRIBUIDORA EXEMPLO LTDA"}' }) } };
const jpg = 'data:image/jpeg;base64,' + fs.readFileSync('./assets/teste/boleto-exemplo.jpg').toString('base64');
const req = b => new Request('https://x/api/escanear', { method: 'POST', body: JSON.stringify(b) });
let r = await onRequestPost({ request: req({ t, arquivo: jpg, codigo: '99996166600000187451234567890123456789012345' }), env });
console.log('com código:', (await r.json()).msg, '\n  WhatsApp →', enviados.at(-1).interactive.body.text.replace(/\n/g, ' / '));
r = await onRequestPost({ request: req({ t, arquivo: jpg }), env });
console.log('só imagem:', (await r.json()).msg, '\n  WhatsApp →', enviados.at(-1).interactive.body.text.replace(/\n/g, ' / '));
r = await onRequestPost({ request: req({ t: 'abc.def', arquivo: jpg }), env }); console.log('link falso:', r.status, (await r.json()).msg);
