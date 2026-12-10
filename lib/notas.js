/* Notas fiscais em XML que o cliente encaminha (sem certificado digital):
   NF-e (modelo 55), NFC-e (modelo 65), NFS-e do Padrão Nacional (nfse.gov.br) e NFS-e municipal no padrão ABRASF.
   Lê número, data, valor, emitente e destinatário/tomador. Quem é o cliente sai do CNPJ guardado no perfil:
   emitente = venda dele; destinatário/tomador = compra dele. Leitor próprio por regras, sem dependências,
   inspirado nos layouts que bibliotecas abertas como nfelib (Python) e open-nfse (TypeScript) implementam. */

function semNs(xml) { return String(xml || '').replace(/<(\/?)[A-Za-z0-9_]+:/g, '<$1'); }
function bloco(xml, tag) { const m = xml.match(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>')); return m ? m[1] : ''; }
function campo(xml, tag) {
  const m = xml.match(new RegExp('<' + tag + '(?:\\s[^>]*)?>\\s*([^<]*?)\\s*</' + tag + '>'));
  return m ? m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'") : '';
}
function primeiro(xml, tags) { for (const t of tags) { const v = campo(xml, t); if (v) return v; } return ''; }
function doc(b) { return (primeiro(b, ['CNPJ', 'CPF', 'Cnpj', 'Cpf']) || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); } // CNPJ pode ter letras desde jul/2026
function nome(b) { return primeiro(b, ['xNome', 'RazaoSocial', 'NomeFantasia', 'xFant']); }
function data(s) { const m = String(s || '').match(/(\d{4})-(\d{2})-(\d{2})/); return m ? m[1] + '-' + m[2] + '-' + m[3] : ''; }
function valor(s) { const n = parseFloat(String(s || '').replace(',', '.')); return isFinite(n) ? Math.round(n * 100) / 100 : 0; }

export function pareceNota(bytes, nome, mime) {
  const n = String(nome || '').toLowerCase(), m = String(mime || '').toLowerCase();
  if (!/\.xml$/.test(n) && !/xml/.test(m) && !/text\/plain|octet-stream/.test(m)) return false;
  let ini = '';
  try { ini = new TextDecoder('utf-8').decode(bytes.slice ? bytes.slice(0, 4000) : bytes); } catch (e) { return false; }
  return /<(\w+:)?(nfeProc|NFe|infNFe|NFSe|infNFSe|CompNfse|Nfse|InfNfse|ConsultarNfse)/.test(ini);
}

export function lerNota(texto) {
  const x = semNs(texto);
  // NF-e / NFC-e
  const inf = bloco(x, 'infNFe');
  if (inf) {
    const ide = bloco(inf, 'ide'), emit = bloco(inf, 'emit'), dest = bloco(inf, 'dest'), tot = bloco(inf, 'ICMSTot');
    const itens = []; const re = /<xProd>([^<]*)<\/xProd>/g; let m; while ((m = re.exec(inf)) && itens.length < 3) itens.push(m[1].trim());
    const mod = campo(ide, 'mod');
    const chave = ((x.match(/<infNFe[^>]*Id="NFe(\d{44})"/) || [])[1]) || campo(x, 'chNFe');
    return { modelo: mod === '65' ? 'nfce' : 'nfe', numero: campo(ide, 'nNF'), data: data(campo(ide, 'dhEmi') || campo(ide, 'dEmi')), valor: valor(campo(tot, 'vNF')),
      emit: { doc: doc(emit), nome: nome(emit) }, dest: { doc: doc(dest), nome: nome(dest) }, desc: itens.join(', '), chave: chave, cancelada: /<cStat>101<\/cStat>/.test(x) };
  }
  // NFS-e Padrão Nacional
  const infN = bloco(x, 'infNFSe');
  if (infN) {
    const emit = bloco(infN, 'emit'), dps = bloco(infN, 'infDPS') || bloco(x, 'infDPS'), toma = bloco(dps, 'toma'), vals = bloco(infN, 'valores'), servDps = bloco(dps, 'serv');
    const v = valor(campo(bloco(dps, 'vServPrest'), 'vServ')) || valor(campo(vals, 'vLiq')) || valor(campo(vals, 'vBC'));
    return { modelo: 'nfse', numero: campo(infN, 'nNFSe'), data: data(campo(dps, 'dhEmi') || campo(infN, 'dhProc')), valor: v,
      emit: { doc: doc(emit), nome: nome(emit) }, dest: { doc: doc(toma), nome: nome(toma) }, desc: campo(servDps, 'xDescServ').slice(0, 120), chave: ((x.match(/<infNFSe[^>]*Id="NFS(\d+)"/) || [])[1]) || '' };
  }
  // NFS-e municipal (ABRASF)
  const infA = bloco(x, 'InfNfse');
  if (infA) {
    const prest = bloco(infA, 'PrestadorServico') || bloco(infA, 'Prestador'), toma = bloco(infA, 'TomadorServico') || bloco(infA, 'Tomador') || bloco(x, 'Tomador');
    const serv = bloco(infA, 'Servico') || bloco(x, 'Servico');
    return { modelo: 'nfse', numero: campo(infA, 'Numero'), data: data(campo(infA, 'DataEmissao') || campo(x, 'DataEmissao')),
      valor: valor(campo(bloco(serv, 'Valores'), 'ValorServicos') || campo(x, 'ValorServicos')),
      emit: { doc: doc(prest), nome: nome(prest) }, dest: { doc: doc(toma), nome: nome(toma) }, desc: campo(serv, 'Discriminacao').slice(0, 120), chave: campo(infA, 'CodigoVerificacao') };
  }
  return null;
}

export const NOME_MODELO = { nfe: 'NF-e', nfce: 'NFC-e', nfse: 'NFS-e' };

/* Limite do MEI por ano (LC 238/2026): R$ 81 mil até 2026, R$ 110 mil em 2027, R$ 140 mil a partir de 2028. */
export function limiteMEI(ano) { return ano <= 2026 ? 81000 : ano === 2027 ? 110000 : 140000; }

/* Transforma a nota em lançamento, sabendo o CNPJ/CPF do cliente. */
export function lancamentoDaNota(n, meuDoc) {
  if (!n || !n.valor) return null;
  const titulo = NOME_MODELO[n.modelo] + (n.numero ? ' nº ' + n.numero : '');
  if (meuDoc && n.emit.doc === meuDoc) return { tipo: 'venda', valor: n.valor, nome: n.dest.nome || null, desc: titulo + (n.desc ? ': ' + n.desc : ''), data: n.data, texto: titulo };
  if (meuDoc && n.dest.doc === meuDoc) return { tipo: 'despesa', valor: n.valor, desc: (n.emit.nome || 'Fornecedor') + ' (' + titulo + ')', cat: 'compra', data: n.data, texto: titulo };
  return null;
}
