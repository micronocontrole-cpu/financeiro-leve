/* Contagem de cliques no WhatsApp por origem, sem cookies e sem pixel.
   Uma linha por dia em wa_mensagens: id "cliques:AAAA-MM-DD", telefone = {"home-hero": 3, "recibo": 1, ...} */
export const NUMERO_ROBO = '5561982254407';
const ROBO_UA = /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|discord|curl|wget/i;

export function limparOrigem(o) { return String(o || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) || 'site'; }
export function ehRobo(ua) { return !ua || ROBO_UA.test(ua); }
export function hojeSP(d) { return (d || new Date()).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }); }

function sb(env, caminho, op) {
  op = op || {};
  return fetch(env.SUPABASE_URL + '/rest/v1/' + caminho, {
    method: op.method || 'GET',
    headers: Object.assign({ apikey: env.SUPABASE_SERVICE_KEY, Authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY, 'Content-Type': 'application/json' }, op.headers || {}),
    body: op.body ? JSON.stringify(op.body) : undefined
  }).then(function (r) { return r.text().then(function (t) { if (!r.ok) throw new Error('supabase ' + r.status); try { return t ? JSON.parse(t) : null; } catch (e) { return null; } }); });
}

export async function contarClique(env, origem) {
  if (!env || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return;
  const id = 'cliques:' + hojeSP();
  try {
    const l = ((await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent(id) + '&select=telefone')) || [])[0];
    let c = {}; try { c = l ? JSON.parse(l.telefone) || {} : {}; } catch (e) { c = {}; }
    c[origem] = (c[origem] || 0) + 1;
    await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: [{ id: id, telefone: JSON.stringify(c), criado_em: '2099-01-01T00:00:00Z' }] });
  } catch (e) { /* contar é extra: nunca atrapalha o clique */ }
}

/* Para o admin: soma dos últimos N dias */
export async function resumoCliques(env, dias) {
  const l = (await sb(env, 'wa_mensagens?id=like.cliques:*&select=id,telefone&order=id.desc&limit=' + (dias || 7))) || [];
  const total = {}; let soma = 0;
  l.forEach(function (r) { let c = {}; try { c = JSON.parse(r.telefone) || {}; } catch (e) {} Object.keys(c).forEach(function (k) { total[k] = (total[k] || 0) + c[k]; soma += c[k]; }); });
  return { dias: l.map(function (r) { return r.id.slice(8); }), total: total, soma: soma };
}
