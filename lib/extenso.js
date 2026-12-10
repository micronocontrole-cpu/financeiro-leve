/* Valor em reais por extenso, para recibos: 1234,56 → "mil duzentos e trinta e quatro reais e cinquenta e seis centavos" */
const UNI = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'catorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CEN = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

function ate999(n) {
  if (n === 100) return 'cem';
  const c = Math.floor(n / 100), r = n % 100, p = [];
  if (c) p.push(CEN[c]);
  if (r) p.push(r < 20 ? UNI[r] : DEZ[Math.floor(r / 10)] + (r % 10 ? ' e ' + UNI[r % 10] : ''));
  return p.join(' e ');
}
/* precisa de "e" antes do resto? (mil e vinte, mil e quinhentos; mas mil duzentos e trinta) */
function liga(resto) { return resto < 100 || (resto < 1000 && resto % 100 === 0) ? ' e ' : ' '; }

export function inteiroExtenso(n) {
  n = Math.floor(Math.abs(n));
  if (!n) return 'zero';
  const mi = Math.floor(n / 1e6), mil = Math.floor(n / 1000) % 1000, un = n % 1000;
  let s = '';
  if (mi) s = (mi === 1 ? 'um milhão' : ate999(mi) + ' milhões');
  if (mil) s += (s ? (un === 0 && (mil < 100 || mil % 100 === 0) ? ' e ' : ' ') : '') + (mil === 1 ? 'mil' : ate999(mil) + ' mil');
  if (un) s += (s ? liga(un) : '') + ate999(un);
  return s;
}

export function reaisPorExtenso(valor) {
  const total = Math.round(Math.abs(Number(valor) || 0) * 100);
  const r = Math.floor(total / 100), c = total % 100, p = [];
  if (r) p.push(inteiroExtenso(r) + (r % 1e6 === 0 ? ' de' : '') + (r === 1 ? ' real' : ' reais'));
  if (c) p.push(inteiroExtenso(c) + (c === 1 ? ' centavo' : ' centavos'));
  return p.length ? p.join(' e ') : 'zero reais';
}
