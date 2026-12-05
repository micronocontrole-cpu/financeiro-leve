/* Pix copia-e-cola (BR Code estático, padrão EMV do Banco Central) — sem banco no meio, grátis. */
function campo(id, valor) { const v = String(valor); return id + String(v.length).padStart(2, '0') + v; }
function crc16(s) {
  let crc = 0xFFFF;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
function limpar(s, max) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .,-]/g, '').trim().slice(0, max).toUpperCase();
}
/* Normaliza a chave: CPF/CNPJ só números, celular +55…, e-mail minúsculo, aleatória como veio. */
export function chavePix(bruta) {
  const s = String(bruta || '').trim();
  if (/^[\w.+-]+@[\w-]+\.[\w.]+$/.test(s)) return s.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return s.toLowerCase();
  const d = s.replace(/\D/g, '');
  if (/^\+/.test(s) || (/^\(?\d{2}\)?\s?9?\d{4}-?\d{4}$/.test(s) && d.length >= 10 && d.length <= 11)) {
    if (d.length === 10 || d.length === 11) return '+55' + d;
    if (d.length >= 12) return '+' + d;
  }
  if (d.length === 11 || d.length === 14) return d; // CPF ou CNPJ
  return '';
}
export function pixCopiaECola(chave, nome, cidade, valor, txid) {
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', chave);
  let p = campo('00', '01') + campo('26', conta) + campo('52', '0000') + campo('53', '986');
  if (valor && valor > 0) p += campo('54', Number(valor).toFixed(2));
  p += campo('58', 'BR') + campo('59', limpar(nome, 25) || 'RECEBEDOR') + campo('60', limpar(cidade, 15) || 'BRASIL');
  p += campo('62', campo('05', limpar(txid, 25).replace(/[^A-Z0-9]/g, '') || '***'));
  p += '6304';
  return p + crc16(p);
}
