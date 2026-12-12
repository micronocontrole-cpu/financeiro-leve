// Mock do Supabase (PostgREST + Storage) e da Meta para os testes do robô
import crypto from 'node:crypto';
export const db = { wa_mensagens: [], wa_clientes: [], wa_pendentes: [], wa_lancamentos: [], negocios: [], horarios: [], servicos: [] };
export const storage = {}, enviados = [], midias = {};
const glob = p => new RegExp('^' + p.split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 's');
function lista(v) { return v.slice(1, -1).match(/"[^"]*"|[^,]+/g).map(x => x.replace(/^"|"$/g, '')); }
function passa(r, k, v) {
  if (['select', 'order', 'limit', 'offset'].includes(k)) return true;
  const x = r[k] == null ? '' : String(r[k]);
  if (v.startsWith('eq.')) return x === v.slice(3);
  if (v.startsWith('neq.')) return x !== v.slice(4);
  if (v.startsWith('like.')) return glob(v.slice(5)).test(x);
  if (v.startsWith('not.like.')) return !glob(v.slice(9)).test(x);
  if (v.startsWith('gte.')) return x >= v.slice(4);
  if (v.startsWith('lte.')) return x <= v.slice(4);
  if (v === 'not.is.null') return x !== '';
  if (v === 'is.null') return x === '';
  if (v.startsWith('ov.')) return true;
  if (v.startsWith('lt.')) return x < v.slice(3);
  if (v.startsWith('in.')) return lista(v.slice(3)).includes(x);
  throw new Error('filtro ' + k + '=' + v);
}
export function instalar(opc = {}) {
  globalThis.fetch = async (url, op = {}) => {
    const u = new URL(url), m = op.method || 'GET';
    if (u.hostname === 'sb.test' && u.pathname.startsWith('/storage/v1/')) {
      const p = decodeURIComponent(u.pathname.slice('/storage/v1/'.length));
      if (p === 'object/move') { const b = JSON.parse(op.body); if (!storage[b.sourceKey]) return new Response('{}', { status: 404 }); storage[b.destinationKey] = storage[b.sourceKey]; delete storage[b.sourceKey]; return new Response('{}'); }
      if (p === 'object/list/documentos') { const b = JSON.parse(op.body); return new Response(JSON.stringify(Object.keys(storage).filter(k => k.startsWith(b.prefix) && !k.slice(b.prefix.length).includes('/')).map(k => ({ name: k.slice(b.prefix.length), metadata: { mimetype: storage[k].mime } })))); }
      if (p.startsWith('object/sign/documentos/')) { const k = p.slice('object/sign/documentos/'.length); return storage[k] ? new Response(JSON.stringify({ signedURL: '/object/sign/documentos/' + k + '?token=abc' })) : new Response('{}', { status: 404 }); }
      if (p === 'object/documentos' && m === 'DELETE') { JSON.parse(op.body).prefixes.forEach(k => delete storage[k]); return new Response('[]'); }
      if (p.startsWith('object/documentos/') && m === 'POST') { storage[p.slice('object/documentos/'.length)] = { mime: op.headers['Content-Type'], n: (op.body && op.body.byteLength) || 0 }; return new Response('{}'); }
      if (p === 'bucket') return new Response('{}');
      if (p.startsWith('object/documentos/') && m === 'GET') { const k = p.slice('object/documentos/'.length); return storage[k] ? new Response(new Uint8Array(storage[k].n || 5).fill(65)) : new Response('', { status: 404 }); }
      throw new Error('storage ' + m + ' ' + p);
    }
    if (u.hostname === 'sb.test') {
      const tab = u.pathname.split('/').pop(); if (!db[tab]) throw new Error('tabela ' + tab);
      const q = [...u.searchParams];
      const filt = r => q.every(([k, v]) => passa(r, k, v));
      const pref = (op.headers || {}).Prefer || '';
      if (m === 'GET') { let rows = db[tab].filter(filt); const lim = u.searchParams.get('limit'); if (lim) rows = rows.slice(0, +lim); return new Response(JSON.stringify(rows.map(r => ({ ...r })))); }
      if (m === 'POST') {
        const out = [];
        for (const r0 of JSON.parse(op.body)) {
          const r = { ...r0 };
          if (tab !== 'wa_clientes' && !r.id) r.id = crypto.randomUUID();
          if (tab === 'wa_clientes') { r.plano = r.plano || 'teste'; }
          r.criado_em = r.criado_em || new Date().toISOString();
          const k = tab === 'wa_clientes' ? 'telefone' : 'id';
          const ex = db[tab].find(x => x[k] === r[k]);
          if (ex) { if (/merge-duplicates/.test(pref)) { Object.assign(ex, r0); out.push(ex); } continue; }
          if (tab === 'negocios' && r.robo_tel && db.negocios.some(n => n.robo_tel === r.robo_tel)) return new Response('dup', { status: 409 });
          db[tab].push(r); out.push(r);
        }
        return new Response(/representation/.test(pref) ? JSON.stringify(out) : '');
      }
      if (m === 'PATCH') { const b = JSON.parse(op.body); if (tab === 'negocios' && b.robo_tel && db.negocios.some(n => n.robo_tel === b.robo_tel)) return new Response('dup', { status: 409 }); db[tab].filter(filt).forEach(r => Object.assign(r, b)); return new Response(''); }
      if (m === 'DELETE') { db[tab] = db[tab].filter(r => !filt(r)); return new Response(''); }
    }
    if (u.hostname === 'graph.facebook.com') {
      if (m === 'POST') { const b = JSON.parse(op.body); if (!u.pathname.includes('templates')) enviados.push(b); return new Response('{}'); }
      const id = u.pathname.split('/').pop(); if (midias[id]) return new Response(JSON.stringify({ url: 'https://midia.test/' + id, mime_type: midias[id][1] }));
      return new Response('{}');
    }
    if (u.hostname === 'midia.test') return new Response(midias[u.pathname.slice(1)][0]);
    if (opc.outro) return opc.outro(u, op);
    throw new Error('fetch ' + url);
  };
}
export const env = { WA_APP_SECRET: 's', WA_TOKEN: 't', WA_PHONE_ID: '1', SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'k', ADMIN_WHATSAPP: '61982254407', HOTMART_HOTTOK: 'hot' };
export const fmt = u => u.type === 'text' ? u.text.body : u.type === 'document' ? '[DOC ' + u.document.filename + ' ' + u.document.link + '] ' + (u.document.caption || '') :
  u.type === 'interactive' ? (u.interactive.body.text + (u.interactive.action.buttons ? ' [' + u.interactive.action.buttons.map(b => b.reply.id).join(' | ') + ']' : u.interactive.action.sections ? ' [lista: ' + u.interactive.action.sections[0].rows.map(r => r.id).join(' | ') + ']' : ' [link ' + u.interactive.action.parameters.url + ']')) : JSON.stringify(u);
let mid = 0;
export async function manda(wpost, de, msg) {
  const antes = enviados.length;
  const p = JSON.stringify({ entry: [{ changes: [{ value: { contacts: [{ wa_id: de, profile: { name: 'Zé' } }], messages: [Object.assign({ from: de, id: 'wamid.' + (++mid) }, typeof msg === 'string' ? { type: 'text', text: { body: msg } } : msg)] } }] }] });
  await wpost({ request: new Request('https://x', { method: 'POST', body: p, headers: { 'x-hub-signature-256': 'sha256=' + crypto.createHmac('sha256', 's').update(p).digest('hex') } }), env });
  return enviados.slice(antes).map(m => '→ ' + m.to + ': ' + fmt(m)).join('\n');
}
export const btn = id => ({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id } } });
