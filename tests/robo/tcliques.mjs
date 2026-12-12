import { onRequestGet as w } from '../../functions/w.js';
import { onRequestGet as des } from '../../functions/desafio.js';
import { resumoCliques } from '../../lib/cliques.js';
const ok = (c, m) => { if (!c) { console.log('❌ FALHOU: ' + m); process.exitCode = 1; } else console.log('✅ ' + m); };
const db = {};
globalThis.fetch = async (url, op = {}) => { const u = new URL(url);
  if (op.method === 'POST') { for (const r of JSON.parse(op.body)) db[r.id] = r; return new Response('', { status: 201 }); }
  const id = (u.searchParams.get('id') || '');
  if (id.startsWith('eq.')) { const r = db[id.slice(3)]; return new Response(JSON.stringify(r ? [r] : [])); }
  if (id.startsWith('like.cliques:')) return new Response(JSON.stringify(Object.values(db).filter(r => r.id.startsWith('cliques:'))));
  return new Response('[]'); };
const env = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_KEY: 'k' };
const pend = []; const ctx = (url, ua) => ({ request: new Request(url, { headers: { 'user-agent': ua } }), env, waitUntil: p => pend.push(p) });
const UA = 'Mozilla/5.0 (Linux; Android 14) Chrome/130';
let r = w(ctx('https://m.com/w?o=home-hero&text=Oi%2C%20quero%20testar%20o%20Micro%20no%20Controle', UA));
ok(r.status === 302 && r.headers.get('location') === 'https://wa.me/5561982254407?text=Oi%2C%20quero%20testar%20o%20Micro%20no%20Controle', '/w redireciona com o texto certo');
await Promise.all(pend.splice(0));
w(ctx('https://m.com/w?o=home-hero', UA)); await Promise.all(pend.splice(0));
w(ctx('https://m.com/w?o=RECIBO<script>', UA)); await Promise.all(pend.splice(0));
w(ctx('https://m.com/w?o=home-hero', 'WhatsApp/2.23 A')); await Promise.all(pend.splice(0));
des(ctx('https://m.com/desafio?o=bio', UA)); await Promise.all(pend.splice(0));
const dia = Object.keys(db)[0]; const c = JSON.parse(db[dia].telefone); console.log(dia, c);
ok(c['home-hero'] === 2 && c['reciboscript'] === 1 && c['desafio-bio'] === 1, 'conta por origem, limpa a origem e ignora a prévia do WhatsApp');
const s = await resumoCliques(env, 7); ok(s.soma === 4, 'resumo soma 4 cliques');
r = w(ctx('https://m.com/w', UA)); ok(r.headers.get('location') === 'https://wa.me/5561982254407', 'sem texto abre o WhatsApp puro');
