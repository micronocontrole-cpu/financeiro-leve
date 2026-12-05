/* Link pessoal assinado (sem login): leva o número do cliente e a validade, com assinatura HMAC.
   Usado no botão "📄 Escanear conta" e, depois, no link do painel. */
const enc = new TextEncoder();
const b64url = function (bytes) { let s = ''; new Uint8Array(bytes).forEach(function (b) { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const deB64url = function (s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return atob(s); };

async function hmac(segredo, texto) {
  const chave = await crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url((await crypto.subtle.sign('HMAC', chave, enc.encode(texto))).slice(0, 18));
}

/* versao: número guardado no perfil do cliente ("links"). Quando ele manda "cancelar meus links",
   a versão sobe e todos os links antigos param de valer, mesmo dentro do prazo. */
export async function assinarLink(segredo, telefone, finalidade, dias, versao) {
  const exp = Math.floor(Date.now() / 1000) + Math.round((dias || 2) * 86400);
  const corpo = b64url(enc.encode(finalidade + (versao ? '.' + versao : '') + '|' + telefone + '|' + exp));
  return corpo + '.' + await hmac(segredo, corpo);
}

/* Lê um link válido desta finalidade e ainda no prazo: { tel, versao }; senão null. */
export async function lerLink(segredo, token, finalidade) {
  if (!segredo || !token || typeof token !== 'string' || token.indexOf('.') < 0) return null;
  const [corpo, assinatura] = token.split('.');
  if ((await hmac(segredo, corpo)) !== assinatura) return null;
  let partes; try { partes = deB64url(corpo).split('|'); } catch (e) { return null; }
  if (partes.length !== 3) return null;
  const fin = partes[0].split('.');
  if (fin[0] !== finalidade || fin.length > 2 || (fin[1] !== undefined && !/^\d{1,6}$/.test(fin[1]))) return null;
  if (+partes[2] < Math.floor(Date.now() / 1000)) return null;
  return /^\d{10,16}$/.test(partes[1]) ? { tel: partes[1], versao: +(fin[1] || 0) } : null;
}

/* Só o telefone (sem conferir a versão). Prefira linkDoCliente() em functions/api/whatsapp.js. */
export async function validarLink(segredo, token, finalidade) {
  const l = await lerLink(segredo, token, finalidade);
  return l ? l.tel : null;
}
