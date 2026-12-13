/* Micro no Controle — declaração anual do MEI (DASN-SIMEI) e lançamentos para o sistema do contador.
   A DASN pede três coisas: receita de comércio/indústria/refeições (campo do ICMS), receita de serviços
   e se teve empregado. Separamos as vendas anotadas pela atividade do CNPJ (CNAE) ou pelo que o cliente disse
   ("sou comércio", "sou serviço", "faço os dois"); com os dois, a palavra da venda decide. */

function brl(n) { return 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.'); }
function semAcento(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function r2(n) { return Math.round(n * 100) / 100; }
function dataDe(l) { return l.data || String(l.criado_em || '').slice(0, 10); }

/* Divisão do CNAE (2 primeiros dígitos): indústria 10–33, comércio 45–47, alimentação 56 (fornecimento de
   refeições entra no campo do comércio). Transporte (49) depende de ser municipal ou não: não decidimos. */
export function tipoDoCnae(cnae) {
  const d = +String(cnae || '').replace(/\D/g, '').slice(0, 2);
  if (!d) return '';
  if ((d >= 5 && d <= 33) || (d >= 45 && d <= 47) || d === 56) return 'comercio';
  if (d === 49) return '';
  return 'servico';
}

/* O que vale para o cliente: o que ele disse > CNAE principal (com atividades secundárias, pode ser os dois) */
export function tipoDoNegocio(perfil) {
  const p = perfil || {};
  if (p.tipoDasn) return p.tipoDasn;
  const t = tipoDoCnae(p.cnae);
  if (t && +p.secundarias > 0) return 'ambos:' + t;
  return t;
}

const SERVICO = /\b(servico|conserto|concerto|reparo|manutencao|instalac|mao de obra|diaria|corte|escova|unha|manicure|pedicure|sobrancelha|cilios|maquiagem|tranca|depilac|massagem|aula|consulta|frete|entrega|carreto|mudanca|limpeza|faxina|pintura|reforma|montagem|formatac|design|arte|edicao|foto|filmagem|lavagem|lava jato|banho e tosa|tosa|costura|ajuste|bainha|projeto|assessoria|consultoria)(s|es)?\b/;
const MERCADORIA = /\b(produto|mercadoria|peca|pecas|kit|caixa de|pacote|unidade|unidades|bolo|salgado|doce|marmita|lanche|pastel|bebida|refri|cerveja|roupa|camisa|blusa|calca|vestido|sapato|tenis|bolsa|perfume|cosmetico|racao|planta|flor|artesanato|caneca|camiseta)(s|es)?\b/;

/* comércio ou serviço de uma venda */
export function tipoDaVenda(l, tipoNegocio) {
  const t = String(tipoNegocio || '');
  if (t === 'comercio' || t === 'servico') return t;
  const txt = semAcento((l.descricao || '') + ' ' + (l.nome || ''));
  if (SERVICO.test(txt)) return 'servico';
  if (MERCADORIA.test(txt)) return 'comercio';
  if (t.indexOf('ambos:') === 0) return t.slice(6);
  return '';
}

/* ano da declaração: de janeiro a maio é a do ano passado; depois, o ano em curso (parcial) */
export function anoDaDeclaracao(hoje) { return +hoje.slice(5, 7) <= 5 ? +hoje.slice(0, 4) - 1 : +hoje.slice(0, 4); }

export function resumoDasn(lanc, ano, perfil) {
  const tipo = tipoDoNegocio(perfil);
  const r = { ano: +ano, tipo: tipo, comercio: 0, servico: 0, indefinido: 0, total: 0, n: 0, fiado: 0 };
  (lanc || []).forEach(function (l) {
    if (l.tipo !== 'venda' || dataDe(l).slice(0, 4) !== String(ano)) return;
    const v = Number(l.valor || 0), k = tipoDaVenda(l, tipo) || 'indefinido';
    r[k] += v; r.total += v; r.n++;
    if (l.forma === 'fiado') r.fiado += v;
  });
  ['comercio', 'servico', 'indefinido', 'total', 'fiado'].forEach(function (k) { r[k] = r2(r[k]); });
  return r;
}

export function textoDasn(r, hoje) {
  const prazo = '31/05/' + (r.ano + 1);
  const parcial = String(r.ano) === hoje.slice(0, 4);
  let t = '📋 *Declaração anual do MEI (DASN-SIMEI) de ' + r.ano + '*' + (parcial ? ' — até agora' : '') +
    '\nEntrega de 1º de janeiro até ' + prazo + ', no Portal do Empreendedor (gov.br/mei), em "Declaração anual".';
  if (!r.n) return t + '\n\nAinda não tenho vendas anotadas em ' + r.ano + '. Se não faturou nada, a declaração é entregue com R$ 0,00 nos campos de receita.';
  t += '\n\n' + (parcial ? 'Com o que você anotou até hoje, ficaria assim:' : 'Copie estes valores no formulário:') +
    '\n• Comércio, indústria e refeições: *' + brl(r.comercio) + '*' +
    '\n• Serviços: *' + brl(r.servico) + '*' +
    (r.indefinido ? '\n• Ainda sem tipo: *' + brl(r.indefinido) + '* (some em um dos dois campos acima)' : '') +
    '\n• Teve empregado? Marque *Sim* só se teve funcionário registrado em ' + r.ano + '.' +
    '\n\nTotal do ano: ' + brl(r.total) + ' em ' + r.n + (r.n > 1 ? ' vendas anotadas' : ' venda anotada') + (r.fiado ? ' (' + brl(r.fiado) + ' foram no fiado)' : '') + '.';
  if (r.indefinido) t += '\n\n💡 Para eu separar sozinho, me diga: *sou comércio*, *sou serviço* ou *faço os dois*. Ou mande "meu cnpj é …" que eu vejo pela atividade.';
  else if (!r.tipo) t += '\n\n💡 Separei pela descrição das vendas. Se estiver errado, me diga: *sou comércio*, *sou serviço* ou *faço os dois*.';
  t += '\n\n⚠️ Conta só o que foi anotado comigo. Se vendeu algo sem anotar, some antes de enviar; na dúvida, confirme com o seu contador.';
  if (parcial) t += '\n\nEm janeiro eu te aviso que a declaração está pronta.';
  return t;
}

/* "sou comércio" / "sou serviço" / "faço os dois" → valor salvo no perfil (tipoDasn) */
export function tipoDito(t) {
  const s = semAcento(t).replace(/[?!.]+$/, '').trim();
  if (/^(sou|meu negocio e|trabalho com|e) (de )?(comercio|loja|revenda|venda de produtos|industria|comida|alimentacao|restaurante|lanchonete)$/.test(s)) return 'comercio';
  if (/^(sou|meu negocio e|trabalho com|e) (de )?(prestacao de )?servicos?$|^(sou )?prestador(a)? de servicos?$|^presto servicos?$/.test(s)) return 'servico';
  if (/^(faco|sou|tenho|trabalho com) (os )?dois$|^(vendo|vendo produtos?) e (presto|faco) servicos?$|^comercio e servicos?$|^sou (os )?dois$/.test(s)) return 'ambos:comercio';
  return '';
}

/* pedido de declaração: "declaração", "declaração anual 2026", "dasn", "como fazer a declaração do mei" */
export function pedidoDasn(t) {
  const s = semAcento(t).replace(/[?!.]+$/, '').trim();
  const m = s.match(/^(?:(?:minha|a|fazer( a)?|como (?:fazer|faco|declarar)(?: a)?|quero (?:fazer )?a|me (?:manda|mostra) a) )?(?:declaracao(?: anual)?(?: do mei| de faturamento)?|dasn(?:[ -]simei)?|imposto de renda do mei)(?: (?:de |do ano )?(20\d\d))?$/);
  if (!m) return null;
  return { ano: m[2] ? +m[2] : 0 };
}

/* Aviso proativo: a partir de 15/01 e de novo a partir de 15/05, para quem vendeu no ano da declaração */
export function faseAvisoDasn(hoje) {
  const md = hoje.slice(5);
  if (md >= '01-15' && md <= '05-31') return md >= '05-15' ? 'final' : 'inicio';
  return '';
}
export function textoAvisoDasn(r, fase) {
  return '📋 ' + (fase === 'final' ? '*Faltam poucos dias:* a' : 'A') + ' declaração anual do MEI de ' + r.ano + ' vence em 31/05. ' +
    'Já separei os valores com o que você anotou (' + brl(r.total) + ' no ano). Mande *declaração* que eu te mostro o que copiar no formulário.';
}

/* ---------- lançamentos para o sistema do contador (Domínio, Alterdata, Contabit e outros importam
   Excel com data, conta débito, conta crédito, valor e histórico). Os nomes das contas são nossos:
   o contador faz o de-para com o plano de contas dele uma vez. ---------- */
const CONTAS = {
  caixa: 'Caixa e bancos', clientes: 'Clientes a receber (fiado)', recCom: 'Receita de vendas (comércio)', recServ: 'Receita de serviços',
  recInd: 'Receita de vendas', retirada: 'Retiradas do titular', aPagar: 'Contas a pagar'
};
const CATS = { contas: 'Despesa: luz, água e internet', aluguel: 'Despesa: aluguel', impostos: 'Despesa: impostos (DAS)', transporte: 'Despesa: transporte',
  pessoal: 'Despesa: ajudantes', maquina: 'Despesa: taxa da maquininha', mercadoria: 'Compra de mercadoria', boleto: 'Despesa: boletos',
  'tarifa do banco': 'Despesa: tarifas bancárias', extrato: 'Despesa: saídas do banco', outros: 'Despesa: outras' };

export function lancamentosContabeis(lanc, mes, perfil) {
  const tipo = tipoDoNegocio(perfil);
  const out = [];
  (lanc || []).filter(function (l) { return dataDe(l).slice(0, 7) === mes && l.tipo !== 'horario'; })
    .sort(function (a, b) { return dataDe(a) < dataDe(b) ? -1 : dataDe(a) > dataDe(b) ? 1 : 0; })
    .forEach(function (l) {
      const v = r2(Number(l.valor || 0)); if (!v) return;
      const quem = l.nome ? ' - ' + l.nome : '', desc = (l.descricao || '').trim();
      let d = '', c = '', h = '';
      if (l.tipo === 'venda') {
        const tv = tipoDaVenda(l, tipo);
        d = l.forma === 'fiado' ? CONTAS.clientes : CONTAS.caixa;
        c = tv === 'servico' ? CONTAS.recServ : tv === 'comercio' ? CONTAS.recCom : CONTAS.recInd;
        h = (tv === 'servico' ? 'Serviço' : 'Venda') + (l.forma ? ' (' + l.forma + ')' : '') + quem + (desc ? ' - ' + desc : '');
      } else if (l.tipo === 'receb') {
        d = CONTAS.caixa; c = CONTAS.clientes; h = 'Recebimento de fiado' + quem;
      } else if (l.tipo === 'despesa' || l.tipo === 'conta') {
        d = CATS[l.categoria] || (l.tipo === 'conta' ? 'Despesa: contas pagas' : CATS.outros);
        c = l.tipo === 'conta' && !l.pago ? CONTAS.aPagar : CONTAS.caixa;
        h = (desc || (l.tipo === 'conta' ? 'Conta' : 'Gasto')) + quem + (l.tipo === 'conta' && !l.pago ? ' (em aberto)' : '');
      } else if (l.tipo === 'retirada') {
        d = CONTAS.retirada; c = CONTAS.caixa; h = 'Retirada para uso pessoal' + (desc ? ' - ' + desc : '');
      } else return;
      out.push([dataDe(l), d, c, v, h.slice(0, 120), String(l.id || '').slice(0, 12)]);
    });
  return out;
}

export function abasContabeis(lanc, mes, perfil) {
  const linhas = lancamentosContabeis(lanc, mes, perfil);
  const usadas = {};
  linhas.forEach(function (x) { usadas[x[1]] = 1; usadas[x[2]] = 1; });
  return [
    { nome: 'Lançamentos contábeis', colunas: [{ titulo: 'Data', tipo: 'data', largura: 12 }, { titulo: 'Conta débito', largura: 34 }, { titulo: 'Conta crédito', largura: 34 },
      { titulo: 'Valor', tipo: 'dinheiro', largura: 14 }, { titulo: 'Histórico', largura: 50 }, { titulo: 'Documento', largura: 14 }], linhas: linhas },
    { nome: 'De-para (contador)', titulo: 'Preencha uma vez o código de cada conta no seu plano de contas. Depois é só importar a aba "Lançamentos contábeis" (Domínio, Alterdata e outros importam Excel com data, débito, crédito, valor e histórico).',
      colunas: [{ titulo: 'Conta no Micro no Controle', largura: 40 }, { titulo: 'Código no seu plano de contas', largura: 30 }],
      linhas: Object.keys(usadas).sort().map(function (k) { return [k, '']; }) }
  ];
}

export function abaDasn(lanc, ano, perfil, hoje) {
  const r = resumoDasn(lanc, ano, perfil);
  const linhas = [['Comércio, indústria e refeições', r.comercio], ['Serviços', r.servico]];
  if (r.indefinido) linhas.push(['Ainda sem tipo (some em um dos campos acima)', r.indefinido]);
  return { nome: 'Declaração anual (DASN)', titulo: 'DASN-SIMEI de ' + ano + ': entregue até 31/05/' + (+ano + 1) + ' em gov.br/mei. Conta só o que foi anotado com o robô.' + (String(ano) === String(hoje || '').slice(0, 4) ? ' Valores até hoje.' : ''),
    colunas: [{ titulo: 'Campo da declaração', largura: 46 }, { titulo: 'Valor', tipo: 'dinheiro', largura: 18 }], linhas: linhas, total: 'Valor', totalRotulo: 'Receita bruta total' };
}
