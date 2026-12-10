/* Micro no Controle — arquivo de comprovantes (Supabase Storage, balde privado "documentos").
   Cada foto/PDF que o cliente manda fica em  <telefone>/<id do lançamento>.<ext>.
   Enquanto o cliente não confirma, fica em  <telefone>/tmp/<uuid>.<ext>.
   Só o servidor (chave de serviço) lê e grava; para devolver no WhatsApp geramos um link assinado curto. */

export const BALDE = 'documentos';
const LIMITE = 10 * 1024 * 1024;

function base(env) { return String(env.SUPABASE_URL || '').replace(/\/$/, '') + '/storage/v1'; }
function cab(env, extra) { return Object.assign({ apikey: env.SUPABASE_SERVICE_KEY, Authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY }, extra || {}); }
function caminhoUrl(c) { return c.split('/').map(encodeURIComponent).join('/'); }

export function extensao(mime, nome) {
  const m = String(mime || '').toLowerCase(), n = String(nome || '').toLowerCase();
  if (/pdf/.test(m) || /\.pdf$/.test(n)) return 'pdf';
  if (/xml/.test(m) || /\.xml$/.test(n)) return 'xml';
  if (/png/.test(m)) return 'png';
  if (/webp/.test(m)) return 'webp';
  return 'jpg';
}
export function tipoMime(ext) { return { pdf: 'application/pdf', png: 'image/png', webp: 'image/webp', xml: 'application/xml' }[ext] || 'image/jpeg'; }

export async function garantirBalde(env) {
  const r = await fetch(base(env) + '/bucket', { method: 'POST', headers: cab(env, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ id: BALDE, name: BALDE, public: false, file_size_limit: LIMITE }) });
  return r.ok || r.status === 409 || r.status === 400; // 400/409 = já existe
}

async function enviar(env, caminho, bytes, mime) {
  return fetch(base(env) + '/object/' + BALDE + '/' + caminhoUrl(caminho), {
    method: 'POST', headers: cab(env, { 'Content-Type': mime || 'application/octet-stream', 'x-upsert': 'true' }), body: bytes });
}

/* Grava e devolve o caminho (ou '' se não deu: o robô segue sem o arquivo). */
export async function guardarArquivo(env, caminho, bytes, mime) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY || !bytes || bytes.byteLength > LIMITE) return '';
  let r = await enviar(env, caminho, bytes, mime);
  if (!r.ok) { await garantirBalde(env); r = await enviar(env, caminho, bytes, mime); }
  if (!r.ok) throw new Error('storage ' + r.status + ' ' + (await r.text().catch(function () { return ''; })).slice(0, 160));
  return caminho;
}

export async function guardarTemporario(env, tel, bytes, mime, nome) {
  const ext = extensao(mime, nome);
  return guardarArquivo(env, tel + '/tmp/' + crypto.randomUUID() + '.' + ext, bytes, tipoMime(ext));
}

export async function moverArquivo(env, de, para) {
  const r = await fetch(base(env) + '/object/move', { method: 'POST', headers: cab(env, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ bucketId: BALDE, sourceKey: de, destinationKey: para }) });
  return r.ok;
}

export async function apagarArquivos(env, caminhos) {
  const l = (caminhos || []).filter(Boolean);
  if (!l.length) return true;
  const r = await fetch(base(env) + '/object/' + BALDE, { method: 'DELETE', headers: cab(env, { 'Content-Type': 'application/json' }), body: JSON.stringify({ prefixes: l }) });
  return r.ok;
}

/* Arquivos definitivos de um cliente: { idDoLancamento: { caminho, ext, mime } } */
export async function arquivosDe(env, tel) {
  const out = {};
  for (let offset = 0; offset < 5000; offset += 1000) {
    const r = await fetch(base(env) + '/object/list/' + BALDE, { method: 'POST', headers: cab(env, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ prefix: tel + '/', limit: 1000, offset: offset, sortBy: { column: 'name', order: 'asc' } }) });
    if (!r.ok) break;
    const l = await r.json().catch(function () { return []; });
    (l || []).forEach(function (o) {
      const m = /^([0-9a-f-]{36})\.(\w+)$/i.exec(o.name || '');
      if (m) out[m[1]] = { caminho: tel + '/' + o.name, ext: m[2].toLowerCase(), mime: (o.metadata && o.metadata.mimetype) || tipoMime(m[2].toLowerCase()) };
    });
    if (!l || l.length < 1000) break;
  }
  return out;
}

export async function linkAssinado(env, caminho, segundos) {
  const r = await fetch(base(env) + '/object/sign/' + BALDE + '/' + caminhoUrl(caminho), { method: 'POST', headers: cab(env, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ expiresIn: segundos || 3600 }) });
  if (!r.ok) return '';
  const j = await r.json().catch(function () { return null; });
  const u = j && (j.signedURL || j.signedUrl);
  return u ? (/^https?:/.test(u) ? u : base(env) + (u.charAt(0) === '/' ? '' : '/') + u) : '';
}

/* ---------- pedido de arquivo na conversa ---------- */
function sa(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const NAO_TERMO = /^(dia|hoje|ontem|anteontem|semana|mes|mês|passad[oa]|agora|todos?|todas?|que|q|eu|meu|minha|meus|minhas|esse|essa|este|esta|ultim[oa]s?)$/;
function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

/* "me manda os comprovantes de ontem", "cadê o boleto da luz", "comprovantes dia 05/12" → { data, termo } ou null */
export function pedidoDeArquivo(fala, hojeIso) {
  const t = sa(fala).replace(/[?!.,]/g, ' ').replace(/\s+/g, ' ').trim();
  const objeto = /\b(comprovantes?|boletos?|arquivos?|documentos?|recibos?|notas?( fiscal| fiscais)?|pdfs?|fotos?|contas? (que|q) (eu )?paguei)\b/;
  const verbo = /\b(manda|mande|me manda|envia|envie|reenvia|me passa|passa|me da|quero|queria|cade|kd|mostra|mostre|ver|preciso|tem como|acha|achar|busca|buscar|procura)\b/;
  if (/\b(gastei|vendi|recebi|comprei|pagou|deve|devendo)\b/.test(t) || (/\bpaguei\b/.test(t) && !/\b(que|q) (eu )?paguei\b/.test(t))) return null; // é lançamento, não pedido
  if (!objeto.test(t) || !(verbo.test(t) || /^(comprovantes?|meus comprovantes|boletos? (de|do|da)|contas? (que|q) (eu )?paguei)\b/.test(t))) return null;
  const hoje = new Date(hojeIso + 'T12:00:00');
  let data = '';
  if (/\banteontem\b/.test(t)) { const d = new Date(hoje); d.setDate(d.getDate() - 2); data = iso(d); }
  else if (/\bontem\b/.test(t)) { const d = new Date(hoje); d.setDate(d.getDate() - 1); data = iso(d); }
  else if (/\bhoje\b/.test(t)) data = hojeIso;
  else {
    const m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/) || t.match(/\bdia (\d{1,2})\b(?:\s+de\s+([a-z]+))?/);
    if (m) {
      const dia = +m[1]; let mes = hoje.getMonth(), ano = hoje.getFullYear(), temMes = false;
      if (m[2] && /^\d+$/.test(m[2])) { mes = +m[2] - 1; temMes = true; }
      else if (m[2] && MESES.indexOf(m[2]) >= 0) { mes = MESES.indexOf(m[2]); temMes = true; }
      if (m[3]) { ano = +m[3] < 100 ? 2000 + +m[3] : +m[3]; }
      let d = new Date(ano, mes, dia, 12);
      const futuro = /\bvence\b|\bvai vencer\b|\bvencer\b/.test(t);
      if (!m[3] && !futuro && d > hoje) d = temMes ? new Date(ano - 1, mes, dia, 12) : new Date(ano, mes - 1, dia, 12);
      if (!m[3] && futuro && !temMes && d < hoje) d = new Date(ano, mes + 1, dia, 12);
      if (dia >= 1 && dia <= 31) data = iso(d);
    }
  }
  // mês inteiro: "comprovantes de novembro"
  let mesPedido = '';
  if (!data) {
    const mm = t.match(/\b(?:de|do mes de|em)\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/);
    if (mm) { const k = MESES.indexOf(mm[1]); let ano = hoje.getFullYear(); if (k > hoje.getMonth()) ano--; mesPedido = ano + '-' + String(k + 1).padStart(2, '0'); }
    else if (/\b(desse|deste|este|esse) mes\b/.test(t)) mesPedido = hojeIso.slice(0, 7);
    else if (/\bmes passado\b/.test(t)) { const d = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1, 12); mesPedido = iso(d).slice(0, 7); }
  }
  // termo: "boleto da luz", "comprovante do fornecedor de bebida", "nota do João"
  let termo = '';
  const sem = t.replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, ' ').replace(/\bdia \d{1,2}\b/g, ' ');
  const mt = sem.match(/\b(?:comprovantes?|boletos?|arquivos?|documentos?|recibos?|notas?|pdfs?|fotos?|contas?)\b(?:\s+(?:fiscal|fiscais))?\s+(?:d[aoe]s?|que paguei d[aoe]s?|q paguei d[aoe]s?|para|pra|pro)\s+([a-z]+(?:\s+[a-z]+){0,4})/);
  if (mt) {
    const palavras = [];
    for (const p of mt[1].split(' ')) {
      if (/^(que|q|vence|venceu|vencer|paguei|pago|dia|hoje|ontem|anteontem|semana|mes|passado|desse|deste|esse|este)$/.test(p) || MESES.indexOf(p) >= 0) break;
      if (!NAO_TERMO.test(p) && !/^(de|do|da|dos|das|pro|pra|para|o|a|os|as|e|no|na)$/.test(p)) palavras.push(p);
    }
    if (palavras.length) termo = palavras.slice(0, 3).join(' ');
  }
  return { data: data, mes: mesPedido, termo: termo };
}

/* Escolhe os lançamentos pedidos. lanc = linhas de wa_lancamentos; arqs = arquivosDe(). */
export function escolherLancamentos(lanc, arqs, pedido, hojeSPde) {
  const termo = sa(pedido.termo || '');
  const palavras = termo.split(' ').filter(function (p) { return p.length >= 3; });
  return lanc.filter(function (l) {
    if (pedido.data) {
      const criado = l.criado_em ? hojeSPde(new Date(l.criado_em)) : '';
      if (l.data !== pedido.data && criado !== pedido.data) return false;
    }
    if (pedido.mes) {
      const criado = l.criado_em ? hojeSPde(new Date(l.criado_em)) : '';
      if ((l.data || '').slice(0, 7) !== pedido.mes && criado.slice(0, 7) !== pedido.mes) return false;
    }
    if (palavras.length) {
      const alvo = sa((l.descricao || '') + ' ' + (l.nome || '') + ' ' + (l.categoria || '') + ' ' + (l.forma || '') + ' ' + (l.texto || ''));
      if (!palavras.every(function (p) { return alvo.indexOf(p) >= 0 || alvo.indexOf(p.replace(/s$/, '')) >= 0; })) return false;
    }
    return true;
  }).sort(function (a, b) { return (b.criado_em || '') < (a.criado_em || '') ? -1 : 1; })
    .map(function (l) { return { l: l, arq: arqs[l.id] || null }; });
}

/* Baixa o arquivo guardado (só no servidor, com a chave de serviço) */
export async function baixarArquivo(env, caminho) {
  const r = await fetch(base(env) + '/object/' + BALDE + '/' + caminhoUrl(caminho), { headers: cab(env) });
  if (!r.ok) return null;
  return new Uint8Array(await r.arrayBuffer());
}
