/* Micro no Controle — ler foto ou PDF que o cliente manda (boleto, nota, comprovante).
   1. PDF com texto: a Cloudflare (Workers AI, Markdown Conversion) tira o texto, e lib/boleto.js acha a linha digitável.
   2. Foto, ou PDF escaneado (só imagem): um modelo de visão lê o papel e devolve os campos.
   3. Valor e vencimento do boleto só são aceitos sem aviso se a linha digitável fechar os dígitos verificadores.
   Nada é salvo aqui: o robô mostra o que leu e pede "Está certo?". */
import { museLigado, lerDocumentoMuse } from './muse.js';
import { lerBoletoTolerante, acharBoleto, vencimentoNoTexto, beneficiarioNoTexto, nomeDoBoleto } from './boleto.js';

const MODELOS_VISAO = ['@cf/meta/llama-4-scout-17b-16e-instruct', '@cf/google/gemma-4-26b-a4b-it'];
const LIMITE_BYTES = 4 * 1024 * 1024;

function base64(bytes) {
  const b = new Uint8Array(bytes); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}

/* PDF escaneado (o "Digitalizar documento" do WhatsApp gera assim): pega a maior foto JPEG de dentro do PDF */
export function jpegsDoPdf(bytes) {
  const b = new Uint8Array(bytes), achados = [];
  const acha = function (alvo, de) {
    outer: for (let i = de; i <= b.length - alvo.length; i++) { for (let k = 0; k < alvo.length; k++) if (b[i + k] !== alvo.charCodeAt(k)) continue outer; return i; }
    return -1;
  };
  let pos = 0;
  while (achados.length < 5) {
    const f = acha('/DCTDecode', pos); if (f < 0) break;
    const s = acha('stream', f); if (s < 0) break;
    let ini = s + 6; if (b[ini] === 13) ini++; if (b[ini] === 10) ini++;
    const fim = acha('endstream', ini); if (fim < 0) break;
    if (b[ini] === 0xFF && b[ini + 1] === 0xD8) achados.push(b.slice(ini, fim));
    pos = fim + 9;
  }
  return achados.sort(function (x, y) { return y.length - x.length; });
}

export function valorDoTexto(v) {
  if (typeof v === 'number') return v > 0 ? Math.round(v * 100) / 100 : 0;
  const s = String(v || '').replace(/[^\d,.\-]/g, '');
  if (!s) return 0;
  const n = /,\d{1,2}$/.test(s) ? +s.replace(/\./g, '').replace(',', '.') : +s.replace(/,/g, '');
  return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}
function dataDoTexto(v) {
  const m = String(v || '').match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/);
  if (!m) return null;
  let a = +m[3]; if (a < 100) a += 2000;
  if (+m[2] < 1 || +m[2] > 12 || +m[1] < 1 || +m[1] > 31) return null;
  return a + '-' + String(+m[2]).padStart(2, '0') + '-' + String(+m[1]).padStart(2, '0');
}

const PEDIDO = 'Você lê documentos brasileiros de pequenos comércios. Olhe a imagem e responda SOMENTE um JSON, sem texto antes ou depois:\n' +
  '{"tipo":"boleto|conta|nota|comprovante|outro","linha_digitavel":"","vencimento":"dd/mm/aaaa","valor":"0,00","beneficiario":"","texto":""}\n' +
  'Regras: copie a linha digitável exatamente como está impressa (só os números, sem inventar). "beneficiario" é quem recebe o dinheiro ' +
  '(a empresa do boleto ou a loja da nota). "valor" é o total a pagar. Em "texto" copie as linhas principais do documento. Se não souber um campo, deixe vazio.';

function jsonDaResposta(r) {
  let out = r && (r.response !== undefined ? r.response : (r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content));
  if (out && typeof out === 'object') return out;
  out = String(out || '');
  const m = out.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch (e) { /* segue */ } }
  return { texto: out };
}

/* Lê uma imagem com modelo de visão. Devolve {campos, modelo, erros}. */
export async function lerImagem(env, bytes, mime) {
  const url = 'data:' + (mime || 'image/jpeg') + ';base64,' + base64(bytes), erros = [];
  for (const modelo of MODELOS_VISAO) {
    try {
      const r = await env.AI.run(modelo, {
        messages: [{ role: 'user', content: [{ type: 'text', text: PEDIDO }, { type: 'image_url', image_url: { url: url } }] }],
        max_tokens: 600, temperature: 0
      });
      return { campos: jsonDaResposta(r), modelo: modelo, erros: erros };
    } catch (e) { erros.push(modelo.split('/').pop() + ': ' + String(e && e.message || e).slice(0, 160)); }
  }
  return { campos: null, modelo: '', erros: erros };
}

export async function textoDoPdf(env, bytes, nome) {
  try {
    const r = await env.AI.toMarkdown({ name: nome || 'documento.pdf', blob: new Blob([bytes], { type: 'application/pdf' }) });
    const x = Array.isArray(r) ? r[0] : r;
    return (x && x.format !== 'error' && x.data) || '';
  } catch (e) { return ''; }
}

/* Entrada principal. Devolve { itens, aviso, conferido, erros, lido, textoPdf, porMuse } — itens no formato do robô (lib/robo.js).
   opcoes.muse: função async que devolve true se pode usar a IA de reforço agora (limite do dia). */
export async function lerDocumento(env, bytes, mime, nome, hojeIso, opcoes) {
  const res = { itens: [], aviso: '', conferido: false, erros: [], lido: '', textoPdf: '', porMuse: false };
  if (!env.AI) { res.erros.push('sem Workers AI'); return res; }
  if (bytes.byteLength > LIMITE_BYTES) { res.erros.push('arquivo grande'); res.aviso = 'grande'; return res; }
  const ehPdf = /pdf/i.test(mime || '') || /\.pdf$/i.test(nome || '');
  let texto = '', campos = null;

  if (ehPdf) {
    texto = await textoDoPdf(env, bytes, nome);
    res.textoPdf = texto.slice(0, 200000); // inteiro, para ler extrato de banco em PDF
    if (!acharBoleto(texto, hojeIso) && texto.replace(/\s/g, '').length < 300) {
      const fotos = jpegsDoPdf(bytes);
      if (fotos.length) { const l = await lerImagem(env, fotos[0], 'image/jpeg'); campos = l.campos; res.erros = l.erros; }
    }
  } else {
    const l = await lerImagem(env, bytes, mime); campos = l.campos; res.erros = l.erros;
  }
  montar(res, texto, campos, hojeIso);

  // Reforço: não leu nada, ou leu mas não conseguiu conferir pelos números do boleto
  const extratoPdf = ehPdf && /\bextrato\b|saldo anterior|saldo do dia/i.test(texto);
  if (!extratoPdf && (!res.itens.length || res.aviso === 'conferir') && res.aviso !== 'grande' && opcoes && opcoes.muse && museLigado(env)) {
    try {
      if (await opcoes.muse()) {
        const c2 = await lerDocumentoMuse(env, bytes, mime, nome, PEDIDO);
        const r2 = { itens: [], aviso: '', conferido: false, erros: [], lido: '', textoPdf: res.textoPdf, porMuse: true };
        montar(r2, texto, c2, hojeIso);
        if (r2.itens.length && (!res.itens.length || r2.conferido)) { r2.erros = res.erros; return r2; }
      }
    } catch (e) { res.erros.push('muse: ' + String(e && e.message || e).slice(0, 160)); }
  }
  return res;
}

function montar(res, texto, campos, hojeIso) {
  if (campos) texto += '\n' + [campos.linha_digitavel, campos.texto, campos.vencimento ? 'Vencimento ' + campos.vencimento : ''].filter(Boolean).join('\n');
  res.lido = texto.slice(0, 1500);

  const valorDica = campos ? valorDoTexto(campos.valor) : 0;
  const boleto = (campos && lerBoletoTolerante(campos.linha_digitavel, hojeIso, valorDica)) || acharBoleto(texto, hojeIso, valorDica);
  const benef = ((campos && campos.beneficiario) || beneficiarioNoTexto(texto) || '').toString().trim().slice(0, 40);
  const vencLido = (campos && dataDoTexto(campos.vencimento)) || vencimentoNoTexto(texto);
  const valorLido = campos ? valorDoTexto(campos.valor) : 0;

  if (boleto) {
    const data = boleto.vencimento || vencLido;
    const valor = boleto.valor || valorLido;
    res.conferido = !!boleto.valor && !(valorLido && Math.abs(valorLido - boleto.valor) > 0.01);
    if (!valor) { res.aviso = 'sem_valor'; return res; }
    res.itens.push({ tipo: 'conta', valor: valor, nome: '', desc: nomeDoBoleto(boleto, benef), data: data || null, hora: '', forma: '', cat: 'boleto',
      semData: !data, rec: 'nao', texto: 'boleto ' + (boleto.linha || boleto.barras) });
    if (!res.conferido) res.aviso = 'conferir';
    if (boleto.corrigido) res.lido += '\n(linha digitável corrigida pelos dígitos verificadores)';
    return res;
  }
  const tipo = String((campos && campos.tipo) || '').toLowerCase();
  if (valorLido && /boleto|conta/.test(tipo)) {
    res.itens.push({ tipo: 'conta', valor: valorLido, nome: '', desc: benef || 'Conta', data: vencLido, hora: '', forma: '', cat: 'boleto',
      semData: !vencLido, rec: 'nao', texto: 'foto de conta' });
    res.aviso = 'conferir';
    return res;
  }
  if (valorLido && /nota|comprovante|recibo|cupom/.test(tipo)) {
    res.itens.push({ tipo: 'despesa', valor: valorLido, nome: '', desc: benef || 'Compra', data: hojeIso, hora: '', forma: '', cat: '',
      semData: false, rec: 'nao', texto: 'foto de ' + tipo });
    res.aviso = 'conferir';
  }
  return res;
}
