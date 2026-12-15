/* Micro no Controle — precificador: preço que cobre o custo, a taxa (iFood, maquininha, marketplace) e o lucro.
   O erro comum é SOMAR a taxa ao custo; o certo é DIVIDIR: preço = custo ÷ (1 − taxa − lucro). */

function sa(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function num(s) { s = String(s || '').replace(/\s/g, ''); if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, ''); return Number(s.replace(',', '.')); }
function brl(n) { return 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.'); }
function pct(n) { return String(Math.round(n * 1000) / 10).replace('.', ',') + '%'; }

export const COMO_PRECO = '🧮 *Calcular o preço*\n\nMe diga o custo de uma unidade e a taxa da plataforma ou da maquininha. Por exemplo:\n• "preço: custo 5,50, iFood 27%"\n• "preço: custo 20, taxa 4%, lucro 40%"\n\nSe não disser o lucro, eu uso 30%.';

/* "preço custo 5,50 ifood 27% lucro 30%" → { custo, taxa, lucro } (taxa e lucro em fração) */
export function pedidoPreco(t) {
  const s = sa(t).replace(/r\$\s*/g, '');
  if (!/^(?:qual (?:o )?|calcular (?:o )?|calcula (?:o )?|meu )?(?:preco|precificar|precificacao)\b|^quanto (?:devo |eu devo |tenho que )?cobrar\b/.test(s)) return null;
  const p = { custo: 0, taxa: 0, lucro: 0.3, lucroDito: false, plataforma: '' };
  const pl = s.match(/\b(ifood|i food|maquininha|cartao|shopee|mercado livre|ml|marketplace|99food|rappi|uber eats|aiqfome)\b/);
  if (pl) p.plataforma = pl[1] === 'i food' ? 'ifood' : pl[1];
  const mLucro = s.match(/\b(?:lucro|margem|ganhar)\s*(?:de\s*)?(\d{1,2}(?:[.,]\d+)?)\s*%/) || s.match(/(\d{1,2}(?:[.,]\d+)?)\s*%\s*de\s*(?:lucro|margem)/);
  if (mLucro) { p.lucro = num(mLucro[1]) / 100; p.lucroDito = true; }
  let resto = mLucro ? s.replace(mLucro[0], ' ') : s;
  const mTaxa = resto.match(/(\d{1,2}(?:[.,]\d+)?)\s*%/);
  if (mTaxa) { p.taxa = num(mTaxa[1]) / 100; resto = resto.replace(mTaxa[0], ' '); }
  const mCusto = resto.match(/\b(?:custo|custa|gasto|gasta|sai por|me custa)\s*(?:de\s*)?(\d+(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/) || resto.match(/(\d+(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/);
  if (mCusto) p.custo = num(mCusto[1]);
  if (!(p.custo > 0)) p.custo = 0;
  return p;
}

export function calcPreco(custo, taxa, lucro) {
  const resto = 1 - taxa - lucro;
  const minimo = taxa < 1 ? custo / (1 - taxa) : 0;
  const preco = resto > 0.05 ? custo / resto : 0;
  const somando = custo * (1 + taxa); // o jeito errado
  return {
    preco: Math.ceil(preco * 10) / 10, // arredonda para cima, de 10 em 10 centavos
    minimo: Math.ceil(minimo * 100) / 100,
    somando: somando,
    sobraSomando: somando * (1 - taxa) - custo,
    impossivel: !(resto > 0.05)
  };
}

export function textoPreco(p) {
  if (!p || !p.custo) return COMO_PRECO;
  const NOMES = { ifood: ['iFood', 'o'], shopee: ['Shopee', 'a'], 'mercado livre': ['Mercado Livre', 'o'], ml: ['Mercado Livre', 'o'], maquininha: ['maquininha', 'a'], cartao: ['cartão', 'o'], marketplace: ['marketplace', 'o'], '99food': ['99Food', 'o'], rappi: ['Rappi', 'o'], 'uber eats': ['Uber Eats', 'o'], aiqfome: ['aiqfome', 'o'] };
  const nm = NOMES[p.plataforma] || null;
  const c = calcPreco(p.custo, p.taxa, p.lucro), onde = nm ? nm[1] + ' ' + nm[0] : 'a taxa';
  if (c.impossivel) return '⚠️ Com taxa de ' + pct(p.taxa) + ' e lucro de ' + pct(p.lucro) + ', não sobra espaço para o custo. Diminua o lucro desejado ou procure uma taxa menor.';
  let t = '🧮 *Preço sugerido: ' + brl(c.preco) + '*\n\n' +
    '• Custo: ' + brl(p.custo) + '\n' + (p.taxa ? '• Taxa' + (nm ? ' (' + nm[0] + ')' : '') + ': ' + pct(p.taxa) + ' = ' + brl(c.preco * p.taxa) + '\n' : '') +
    '• Lucro: ' + pct(p.lucro) + ' = ' + brl(c.preco * p.lucro) + (p.lucroDito ? '' : ' (eu usei 30%)') + '\n\n' +
    (p.taxa ? '📉 Preço mínimo, sem lucro nenhum: ' + brl(c.minimo) + '.\n\n' : '');
  if (p.taxa) t += '⚠️ Cuidado com o erro comum: somar a taxa ao custo dá ' + brl(c.somando) + ', mas ' + onde + ' leva a porcentagem do preço inteiro: ' + (c.sobraSomando < 0 ? 'você perderia ' + brl(-c.sobraSomando) + ' por venda' : 'sobraria só ' + brl(c.sobraSomando)) + '. O certo é dividir: custo ÷ (1 − taxa − lucro).\n\n';
  t += 'Lembre de pôr no custo também embalagem, entrega e uma parte das contas fixas (aluguel, luz, gás).';
  return t;
}
