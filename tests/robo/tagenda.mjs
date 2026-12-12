import crypto from 'node:crypto';
import { lerServicos, lerExpediente, textoExpediente, slugDe } from '../../lib/agenda.js';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
import { onRequestPost as apost } from '../../functions/api/agenda.js';
console.log(lerServicos('serviços:\ncorte 40 30min\nbarba - R$ 30 - 20 min\nprogressiva 150 2h\nsobrancelha 25,00 15m\n- pé e mão 55 1h30\nlixo sem preço'));
const e = lerExpediente('funcionamento seg a sex 9h às 19h, sábado das 8h às 13h'); console.log(textoExpediente(e));
console.log(textoExpediente(lerExpediente('atendo terça a sábado 10:00-20:00 e domingo 9 às 12')));
console.log(slugDe('Barbearia do Zé'), slugDe('Zé'));
const db = { wa_mensagens: [], wa_clientes: [], wa_pendentes: [], wa_lancamentos: [], negocios: [], servicos: [], expediente: [], horarios: [] }, enviados = []; let seq = 0;
globalThis.fetch = async (url, op = {}) => {
  const u = new URL(url), m = op.method || 'GET';
  if (u.hostname === 'sb.test') {
    const tab = u.pathname.split('/').pop(); const q = u.searchParams; let rows = db[tab];
    const filt = r => [...q].every(([k, v]) => ['select', 'order', 'limit', 'periodo'].includes(k) || (v.startsWith('in.') ? v.slice(4, -1).split(',').includes(String(r[k])) : v.startsWith('like.') ? String(r[k]).startsWith(v.slice(5).replace('*', '')) : !v.startsWith('eq.') || String(r[k]) === v.slice(3)));
    if (m === 'GET') return new Response(JSON.stringify(rows.filter(filt)));
    if (m === 'POST') { const out = []; for (const r of JSON.parse(op.body)) { if (!r.id && tab !== 'wa_clientes') r.id = crypto.randomUUID(); if (!r.criado_em) r.criado_em = new Date().toISOString(); if (tab === 'wa_clientes') r.plano = r.plano || 'teste'; const k = r.id || r.telefone; if (rows.find(x => (x.id || x.telefone) === k)) continue; rows.push(r); out.push(r); } return new Response(JSON.stringify(out)); }
    if (m === 'PATCH') { const b = JSON.parse(op.body); rows.filter(filt).forEach(r => Object.assign(r, b)); return new Response('[]'); }
    if (m === 'DELETE') { db[tab] = rows.filter(r => !filt(r)); return new Response('[]'); }
  }
  if (u.hostname === 'graph.facebook.com') { enviados.push(JSON.parse(op.body)); return new Response('{}'); }
  throw new Error('fetch ' + url);
};
const env = { WA_APP_SECRET: 's', WA_TOKEN: 't', WA_PHONE_ID: '1', SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'k', WA_MODELO_HORARIO: 'novo_pedido_horario' };
let mid = 0;
const fmt = u => u.type === 'text' ? u.text.body : u.type === 'template' ? '[MODELO ' + u.template.name + ' ' + JSON.stringify(u.template.components) + ']' : u.interactive.body.text + ' [' + JSON.stringify((u.interactive.action.buttons || []).map(b => b.reply.id)) + ']';
async function manda(body, tipo) {
  const antes = enviados.length;
  const msg = tipo ? body : { type: 'text', text: { body } };
  const p = JSON.stringify({ entry: [{ changes: [{ value: { messages: [Object.assign({ from: '556199000001', id: 'wamid.' + (++mid) }, msg)] } }] }] });
  await wpost({ request: new Request('https://x', { method: 'POST', body: p, headers: { 'x-hub-signature-256': 'sha256=' + crypto.createHmac('sha256', 's').update(p).digest('hex') } }), env });
  return enviados.slice(antes).map(fmt).join('\n---\n');
}
console.log('== agenda sem negócio\n' + await manda('agenda'));
console.log('== ativar sem nome\n' + await manda('ativar agenda'));
await manda('meu negócio é Barbearia do Zé');
console.log('== ativar\n' + await manda('ativar agenda'));
console.log('== serviços\n' + await manda('Serviços:\ncorte 40 30min\nbarba 30 20min'));
console.log('== funcionamento\n' + await manda('funcionamento seg a sex 9h às 19h, sáb 8h às 13h'));
console.log('== link de agenda\n' + await manda('link da agenda'));
// cliente pede pelo link
const neg = db.negocios[0]; const ini = new Date(Date.now() + 864e5); ini.setUTCHours(18, 0, 0, 0);
const h = { id: crypto.randomUUID(), negocio: neg.id, periodo: '["' + ini.toISOString().replace('T', ' ').replace('.000Z', '+00') + '","x")', status: 'pendente', servico_nome: 'Corte', preco: 40, cliente_nome: 'Pedro', cliente_fone: '61988887777', origem: 'link', criado_em: new Date().toISOString() };
db.horarios.push(h);
const av = async () => (await apost({ request: new Request('https://x', { method: 'POST', body: JSON.stringify({ id: h.id }) }), env })).json();
let antes = enviados.length; console.log('== aviso', await av(), '\n' + enviados.slice(antes).map(fmt).join('\n'));
console.log('== aviso repetido', await av());
console.log('== confirmar\n' + await manda({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'hok:' + h.id } } }, 1));
console.log('status:', db.horarios[0].status, '| lanc:', db.wa_lancamentos.map(l => [l.tipo, l.nome, l.descricao, l.data, l.hora]));
console.log('== agenda amanhã\n' + await manda('agenda de amanhã'));
// fora da janela: modelo
const h2 = Object.assign({}, h, { id: crypto.randomUUID(), cliente_nome: 'Ana', status: 'pendente' }); db.horarios.push(h2);
db.wa_mensagens.filter(x => x.id.startsWith('wamid')).forEach(x => x.criado_em = new Date(Date.now() - 30 * 3600e3).toISOString());
antes = enviados.length; console.log('== aviso fora da janela', await (await apost({ request: new Request('https://x', { method: 'POST', body: JSON.stringify({ id: h2.id }) }), env })).json(), '\n' + enviados.slice(antes).map(fmt).join('\n'));
console.log('== resposta pelo botão do modelo\n' + await manda({ type: 'button', button: { payload: 'hno:' + h2.id, text: 'Recusar' } }, 1));
