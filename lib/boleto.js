/* Micro no Controle — leitura de boleto pela linha digitável ou código de barras.
   Sem IA: confere os dígitos verificadores (Febraban) e tira valor, vencimento e banco.
   Boleto bancário: 47 dígitos (linha) ou 44 (barras). Convênio (luz, água, telefone, imposto): 48 dígitos começando com 8. */

const BANCOS = {
  '001': 'Banco do Brasil', '033': 'Santander', '041': 'Banrisul', '070': 'BRB', '077': 'Inter', '104': 'Caixa',
  '136': 'Unicred', '208': 'BTG', '212': 'Banco Original', '237': 'Bradesco', '260': 'Nubank', '290': 'PagBank',
  '323': 'Mercado Pago', '336': 'C6 Bank', '341': 'Itaú', '380': 'PicPay', '389': 'Mercantil', '422': 'Safra',
  '633': 'Rendimento', '655': 'Votorantim', '707': 'Daycoval', '745': 'Citibank', '748': 'Sicredi', '756': 'Sicoob'
};
const SEGMENTOS = { '1': 'Prefeitura', '2': 'Água e esgoto', '3': 'Luz ou gás', '4': 'Telefone ou internet', '5': 'Órgão do governo', '6': 'Boleto de empresa', '7': 'Multa de trânsito', '9': 'Conta' };

const so = function (s) { return String(s || '').replace(/\D/g, ''); };

function mod10(num) {
  let soma = 0, peso = 2;
  for (let i = num.length - 1; i >= 0; i--) {
    let p = +num[i] * peso; if (p > 9) p = Math.floor(p / 10) + (p % 10);
    soma += p; peso = peso === 2 ? 1 : 2;
  }
  return (10 - (soma % 10)) % 10;
}
function mod11Banco(num) {
  let soma = 0, peso = 2;
  for (let i = num.length - 1; i >= 0; i--) { soma += +num[i] * peso; peso = peso === 9 ? 2 : peso + 1; }
  const dv = 11 - (soma % 11);
  return (dv === 0 || dv === 10 || dv === 11) ? 1 : dv;
}
function mod11Convenio(num) {
  let soma = 0, peso = 2;
  for (let i = num.length - 1; i >= 0; i--) { soma += +num[i] * peso; peso = peso === 9 ? 2 : peso + 1; }
  const r = soma % 11;
  return (r === 0 || r === 1) ? 0 : 11 - r;
}

const iso = function (d) { return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); };
const diaUTC = function (a, m, d) { return new Date(Date.UTC(a, m - 1, d)); };

/* Fator de vencimento: dias desde 07/10/1997. Em 22/02/2025 o fator chegou a 9999 e recomeçou em 1000.
   Fica com a data mais perto de hoje. */
export function vencimentoPorFator(fator, hojeIso) {
  const f = +fator; if (!f) return null;
  const hoje = hojeIso ? new Date(hojeIso + 'T00:00:00Z') : new Date();
  const velho = diaUTC(1997, 10, 7); velho.setUTCDate(velho.getUTCDate() + f);
  if (f < 1000) return iso(velho);
  const novo = diaUTC(2025, 2, 22); novo.setUTCDate(novo.getUTCDate() + (f - 1000));
  return Math.abs(novo - hoje) < Math.abs(velho - hoje) ? iso(novo) : iso(velho);
}

/* Linha digitável bancária (47) → código de barras (44) */
function linhaParaBarras(d) {
  return d.slice(0, 4) + d[32] + d.slice(33, 47) + d.slice(4, 9) + d.slice(10, 20) + d.slice(21, 31);
}

function bancario(barras, linha, hojeIso) {
  const dv = mod11Banco(barras.slice(0, 4) + barras.slice(5));
  if (+barras[4] !== dv) return null;
  if (linha) {
    if (mod10(linha.slice(0, 9)) !== +linha[9] || mod10(linha.slice(10, 20)) !== +linha[20] || mod10(linha.slice(21, 31)) !== +linha[31]) return null;
  }
  const banco = barras.slice(0, 3);
  return { tipo: 'bancario', banco: banco, bancoNome: BANCOS[banco] || '', valor: +barras.slice(9, 19) / 100,
    vencimento: vencimentoPorFator(barras.slice(5, 9), hojeIso), barras: barras, linha: linha || '' };
}

function convenio(barras, blocos) {
  if (barras[0] !== '8') return null;
  const id = barras[2];
  if (!/[6789]/.test(id)) return null;
  const calc = (id === '6' || id === '7') ? mod10 : mod11Convenio;
  if (calc(barras.slice(0, 3) + barras.slice(4)) !== +barras[3]) return null;
  if (blocos) for (let i = 0; i < 4; i++) { const b = blocos.slice(i * 12, i * 12 + 12); if (calc(b.slice(0, 11)) !== +b[11]) return null; }
  const real = id === '6' || id === '8';
  return { tipo: 'convenio', segmento: barras[1], segmentoNome: SEGMENTOS[barras[1]] || 'Conta', valor: real ? +barras.slice(4, 15) / 100 : 0,
    vencimento: null, barras: barras, linha: blocos || '' };
}

/* Aceita linha digitável ou código de barras, com ou sem pontos e espaços. Devolve null se não fechar os dígitos verificadores. */
export function lerBoleto(codigo, hojeIso) {
  const d = so(codigo);
  if (d.length === 47) return bancario(linhaParaBarras(d), d, hojeIso);
  if (d.length === 48 && d[0] === '8') return convenio(d.slice(0, 11) + d.slice(12, 23) + d.slice(24, 35) + d.slice(36, 47), d);
  if (d.length === 44) return d[0] === '8' ? convenio(d, null) : bancario(d, null, hojeIso);
  return null;
}

/* Boleto plausível: valor até R$ 999 mil e vencimento a no máximo 3 anos de hoje (evita "achar" boleto em número qualquer) */
export function plausivel(b, hojeIso) {
  if (!b) return false;
  if (b.valor && (b.valor < 0.01 || b.valor > 999999.99)) return false;
  if (b.vencimento) {
    const hoje = hojeIso ? new Date(hojeIso + 'T00:00:00Z') : new Date(), v = new Date(b.vencimento + 'T00:00:00Z');
    if (Math.abs(v - hoje) > 3 * 366 * 86400000) return false;
  }
  return true;
}

/* Lê e, se a leitura veio com UM dígito a mais (erro comum de OCR), tenta tirar cada dígito:
   só aceita se exatamente um resultado fechar os dígitos verificadores. */
export function lerBoletoTolerante(codigo, hojeIso, valorDica) {
  const d = so(codigo);
  const b = lerBoleto(d, hojeIso);
  if (b) return plausivel(b, hojeIso) ? b : null;
  if (d.length !== 48 && d.length !== 49 && d.length !== 45) return null;
  const achados = {};
  for (let i = 0; i < d.length; i++) {
    const t = d.slice(0, i) + d.slice(i + 1), r = lerBoleto(t, hojeIso);
    if (r && plausivel(r, hojeIso)) achados[r.barras] = r;
  }
  let lista = Object.values(achados);
  if (lista.length > 1 && valorDica) lista = lista.filter(function (r) { return Math.abs(r.valor - valorDica) < 0.01; }); // desempata pelo valor impresso
  return lista.length === 1 ? Object.assign(lista[0], { corrigido: true }) : null;
}

/* Procura um boleto válido dentro de um texto qualquer (PDF lido, OCR, mensagem colada).
   Só junta blocos de números inteiros (como estão impressos), nunca corta um bloco no meio. */
export function acharBoleto(texto, hojeIso, valorDica) {
  const linhas = String(texto || '').split(/\n/);
  for (const linha of linhas) {
    const blocos = linha.match(/\d+/g) || [];
    for (let i = 0; i < blocos.length; i++) {
      let junto = '';
      for (let j = i; j < blocos.length && junto.length < 50; j++) {
        junto += blocos[j];
        if (junto.length >= 44) { const b = lerBoletoTolerante(junto, hojeIso, valorDica); if (b) return b; }
      }
    }
  }
  return null;
}

/* Vencimento e beneficiário escritos no próprio documento (ajuda no boleto de convênio, que não traz a data no código). */
export function vencimentoNoTexto(texto) {
  const m = String(texto || '').match(/venc[a-zçã]*\W{0,25}(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/i);
  if (!m) return null;
  let a = +m[3]; if (a < 100) a += 2000;
  const mes = +m[2], dia = +m[1];
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  return a + '-' + String(mes).padStart(2, '0') + '-' + String(dia).padStart(2, '0');
}
export function beneficiarioNoTexto(texto) {
  const m = String(texto || '').match(/(?:benefici[aá]rio|cedente)\s*(?:final)?\s*[:\-]?\s*\n?\s*([A-ZÀ-Ú0-9][^\n|]{2,60})/i);
  if (!m) return '';
  return m[1].replace(/\b(CNPJ|CPF)\b.*$/i, '').replace(/[\s\-–:]+$/, '').trim().slice(0, 40);
}

/* Nome curto para mostrar na conta a pagar */
export function nomeDoBoleto(b, beneficiario) {
  if (beneficiario) return beneficiario;
  if (b.tipo === 'convenio') return b.segmentoNome;
  return 'Boleto' + (b.bancoNome ? ' ' + b.bancoNome : '');
}
