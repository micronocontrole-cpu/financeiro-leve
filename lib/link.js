/* Link pessoal assinado (sem login): leva o número do cliente e a validade, com assinatura HMAC.
   Usado no botão "📄 Escanear conta" e, depois, no link do painel. */
const enc = new TextEncoder();
const b64url = function (bytes) { let s = ''; new Uint8Array(bytes).forEach(function (b) { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const deB64url = function (s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return atob(s); };

async function hmac(segredo, texto) {
  const chave = await crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url((await crypto.subtle.sign('HMAC', chave, enc.encode(texto))).slice(0, 18));
}

export async function assinarLink(segredo, telefone, finalidade, dias) {
  const exp = Math.floor(Date.now() / 1000) + Math.round((dias || 2) * 86400);
  const corpo = b64url(enc.encode(finalidade + '|' + telefone + '|' + exp));
  return corpo + '.' + await hmac(segredo, corpo);
}

/* Devolve o telefone se o link for válido, desta finalidade e ainda no prazo; senão null. */
export async function validarLink(segredo, token, finalidade) {
  if (!segredo || !token || token.indexOf('.') < 0) return null;
  const [corpo, assinatura] = token.split('.');
  if ((await hmac(segredo, corpo)) !== assinatura) return null;
  let partes; try { partes = deB64url(corpo).split('|'); } catch (e) { return null; }
  if (partes.length !== 3 || partes[0] !== finalidade) return null;
  if (+partes[2] < Math.floor(Date.now() / 1000)) return null;
  return /^\d{10,15}$/.test(partes[1]) ? partes[1] : null;
}
