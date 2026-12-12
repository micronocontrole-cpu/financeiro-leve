import fs from 'node:fs'; import crypto from 'node:crypto';
import { onRequestPost } from '../../functions/api/whatsapp.js';
const jpg = fs.readFileSync('./assets/teste/boleto-exemplo.jpg');
const OFX = `OFXHEADER:100\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261203120000[-3:BRT]<TRNAMT>-99.90<MEMO>PAGAMENTO BOLETO NET SERVICOS</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261202<TRNAMT>-50.00<MEMO>PIX ENVIADO - JOAO DA SILVA 123456789</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261201<TRNAMT>-12.90<MEMO>TARIFA CESTA DE SERVICOS</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261202<TRNAMT>300.00<MEMO>PIX RECEBIDO MARIA</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261204<TRNAMT>-180.00<MEMO>PAGTO CONTA ENERGIA</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
const CSV = 'Data;Histórico;Valor;Saldo\n01/12/2026;Saldo anterior;;1.000,00\n02/12/2026;PIX ENVIADO JOSE;-1.250,00;\n03/12/2026;COMPRA CARTAO MERCADO;-87,35;\n03/12/2026;PIX RECEBIDO;450,00;\n';
const XLSMD = '# Planilha1\n| Data | Descrição | Crédito | Débito |\n|---|---|---|---|\n| 46357 | Pix enviado gás | | 120,00 |\n| 46358 | Depósito | 500,00 | |\n';
const PDFTXT = 'Banco Exemplo\nEXTRATO DE CONTA CORRENTE\nPeríodo 01/12/2026 a 04/12/2026\nData Histórico Valor Saldo\n01/12 SALDO ANTERIOR 1.000,00\n02/12 PIX ENVIADO FULANO 75,00 D 925,00\n03/12 PIX RECEBIDO CICLANO 200,00 C 1.125,00\n03/12/2026 Pagamento de boleto ENERGIA -180,00 945,00\n04/12 TARIFA PACOTE 15,90 D 929,10\n';
const midias = { img1: [jpg, 'image/jpeg'], img2: [jpg, 'image/jpeg'], ofx: [Buffer.from(OFX), 'application/octet-stream'], csv: [Buffer.from(CSV, 'latin1'), 'text/csv'],
  xls: [Buffer.from('x'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], pdfx: [Buffer.from('%PDF'), 'application/pdf'] };
const db = { wa_mensagens: [], wa_clientes: [], wa_pendentes: [], wa_lancamentos: [] }, enviados = [], storage = {}; let seq = 0, toMd = '';
globalThis.fetch = async (url, op = {}) => {
  const u = new URL(url), m = op.method || 'GET';
  if (u.hostname === 'sb.test' && u.pathname.startsWith('/storage/v1/')) {
    const p = decodeURIComponent(u.pathname.slice('/storage/v1/'.length));
    if (p === 'bucket') return new Response('{}');
    if (p === 'object/move') { const b = JSON.parse(op.body); if (!storage[b.sourceKey]) return new Response('{}', { status: 404 }); storage[b.destinationKey] = storage[b.sourceKey]; delete storage[b.sourceKey]; return new Response('{}'); }
    if (p === 'object/list/documentos') { const b = JSON.parse(op.body); return new Response(JSON.stringify(Object.keys(storage).filter(k => k.startsWith(b.prefix) && !k.slice(b.prefix.length).includes('/')).map(k => ({ name: k.slice(b.prefix.length), metadata: { mimetype: storage[k].mime } })))); }
    if (p.startsWith('object/sign/documentos/')) { const k = p.slice('object/sign/documentos/'.length); return storage[k] ? new Response(JSON.stringify({ signedURL: '/object/sign/documentos/' + k + '?token=abc' })) : new Response('{}', { status: 404 }); }
    if (p === 'object/documentos' && m === 'DELETE') { JSON.parse(op.body).prefixes.forEach(k => delete storage[k]); return new Response('[]'); }
    if (p.startsWith('object/documentos/') && m === 'POST') { storage[p.slice('object/documentos/'.length)] = { mime: op.headers['Content-Type'], n: op.body.byteLength }; return new Response('{}'); }
    throw new Error('storage ' + m + ' ' + p);
  }
  if (u.hostname === 'sb.test') {
    const tab = u.pathname.split('/').pop(); const q = u.searchParams; let rows = db[tab];
    const filt = r => [...q].every(([k, v]) => ['select', 'order', 'limit'].includes(k) || !v.startsWith('eq.') || String(r[k]) === v.slice(3));
    if (m === 'GET') return new Response(JSON.stringify(rows.filter(filt)));
    if (m === 'POST') { const out = []; for (const r of JSON.parse(op.body)) { if (!r.id && tab !== 'wa_clientes') r.id = 'p' + (++seq); if (tab === 'wa_lancamentos') r.criado_em = r.criado_em || new Date().toISOString(); const k = r.id || r.telefone; if (rows.some(x => (x.id || x.telefone) === k)) continue; rows.push(r); out.push(r); } return new Response(JSON.stringify(out)); }
    if (m === 'PATCH') { const b = JSON.parse(op.body); rows.filter(filt).forEach(r => Object.assign(r, b)); return new Response('[]'); }
    if (m === 'DELETE') { db[tab] = rows.filter(r => !filt(r)); return new Response('[]'); }
  }
  if (u.hostname === 'graph.facebook.com') { if (m === 'POST') { enviados.push(JSON.parse(op.body)); return new Response('{}'); } const id = u.pathname.split('/').pop(); return new Response(JSON.stringify({ url: 'https://midia.test/' + id, mime_type: midias[id][1] })); }
  if (u.hostname === 'midia.test') return new Response(midias[u.pathname.slice(1)][0]);
  throw new Error('fetch ' + url);
};
const env = { WA_APP_SECRET: 's', WA_TOKEN: 't', WA_PHONE_ID: '1', SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'k',
  AI: { toMarkdown: async () => [{ data: toMd }], run: async () => ({ response: '{"tipo":"boleto","linha_digitavel":"99991.23459 67890.123457 67890.123457 6 16660000018745","vencimento":"20/12/2026","valor":"187,45","beneficiario":"DISTRIBUIDORA EXEMPLO LTDA"}' }) } };
let mid = 0;
function fmt(u) {
  if (u.type === 'text') return u.text.body;
  if (u.type === 'image') return '[IMAGEM ' + u.image.link + ' | ' + u.image.caption + ']';
  if (u.type === 'document') return '[DOC ' + u.document.filename + ' | ' + u.document.caption + ']';
  const a = u.interactive.action;
  return u.interactive.body.text + '\n  [' + (a.buttons ? a.buttons.map(b => b.reply.title + ' {' + b.reply.id + '}').join(' | ') : a.button ? a.button + ': ' + a.sections[0].rows.map(r => r.title + ' (' + r.description + ') {' + r.id + '}').join(' | ') : 'cta') + ']';
}
async function manda(msg, todos) {
  const antes = enviados.length;
  const p = JSON.stringify({ entry: [{ changes: [{ value: { messages: [Object.assign({ from: '556199000001', id: 'm' + (++mid) }, msg)] } }] }] });
  await onRequestPost({ request: new Request('https://x', { method: 'POST', body: p, headers: { 'x-hub-signature-256': 'sha256=' + crypto.createHmac('sha256', 's').update(p).digest('hex') } }), env });
  return enviados.slice(antes).map(fmt).join('\n---\n');
}
const btn = id => ({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id } } });
const lst = id => ({ type: 'interactive', interactive: { type: 'list_reply', list_reply: { id } } });
const txt = body => ({ type: 'text', text: { body } });
const ultPend = () => db.wa_pendentes[db.wa_pendentes.length - 1].id;

// ===== relatórios: maquininha + repasses + iFood (dados fictícios dos exemplos do site) =====
import Motor from '../../auditoria-maquininha/motor.js';
import IFood from '../../app/ifood.js';
const em = Motor.exemplo(), ei = IFood.exemplo();
const csvM = Array.isArray(em) ? Motor.linhasParaCSV(em) : String(em.csv || em);
const csvI = Array.isArray(ei) ? Motor.linhasParaCSV(ei) : String(ei.csv || ei);
midias.maq = [Buffer.from(csvM), 'text/csv']; midias.ifd = [Buffer.from(csvI), 'text/csv'];
console.log('== MAQUININHA\n' + (await manda({ type: 'document', document: { id: 'maq', mime_type: 'text/csv', filename: 'vendas-setembro.csv' } })).slice(0, 600));
const rep = db.wa_mensagens.find(r => r.id === 'repasses:5561999000001'); console.log('guardou repasses:', !!rep, rep && JSON.parse(rep.telefone).prev.length);
// extrato que paga quase tudo de outubro, menos um dia
const prev = JSON.parse(rep.telefone).prev; const porDia = {}; prev.forEach(p => { porDia[p.d] = Math.round(((porDia[p.d] || 0) + p.v) * 100) / 100; });
const dias = Object.keys(porDia).sort().filter(d => d <= '2026-10-31');
let ofx = 'OFXHEADER:100\n<OFX><BANKTRANLIST>\n'; dias.forEach((d, i) => { if (i === 3) return; ofx += '<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>' + d.replace(/-/g, '') + '<TRNAMT>' + porDia[d].toFixed(2) + '<MEMO>CREDITO VENDAS STONE</STMTTRN>\n'; });
ofx += '<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261005<TRNAMT>-80.00<MEMO>PIX ENVIADO GAS</STMTTRN>\n</BANKTRANLIST></OFX>';
midias.ext = [Buffer.from(ofx), 'application/octet-stream'];
console.log('== EXTRATO DEPOIS DA MAQUININHA\n' + (await manda({ type: 'document', document: { id: 'ext', mime_type: 'application/octet-stream', filename: 'extrato-out.ofx' } })).slice(0, 1400));
console.log('apagou repasses:', !db.wa_mensagens.find(r => r.id === 'repasses:5561999000001'));
console.log('== IFOOD\n' + (await manda({ type: 'document', document: { id: 'ifd', mime_type: 'text/csv', filename: 'relatorio-ifood.csv' } })).slice(0, 500));
console.log('== EXTRATO CSV NORMAL (não pode virar maquininha)\n' + (await manda({ type: 'document', document: { id: 'csv', mime_type: 'text/csv', filename: 'extrato.csv' } })).slice(0, 300));
