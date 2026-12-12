/* Funil do Micro no Controle para o admin ("funil" no WhatsApp): só contagens, nenhum dado de cliente.
   clientes = linhas de wa_clientes {plano, criado_em}; desafios e compras = o campo "telefone" (JSON) das linhas
   desafio:* ({dia, data}) e compra:* ({plano, status, quando}) de wa_mensagens. */
const DIA = 864e5;
function json(s) { try { return typeof s === 'string' ? JSON.parse(s) : s; } catch (e) { return null; } }
function pct(a, b) { return b ? ' (' + String(Math.round(a / b * 1000) / 10).replace('.', ',') + '%)' : ''; }

export function textoFunil(clientes, desafios, compras, agora) {
  const t = agora || Date.now();
  const cl = (clientes || []).filter(function (c) { return c && c.criado_em; });
  const idade = function (c) { return (t - new Date(c.criado_em).getTime()) / DIA; };
  const de = function (p) { return cl.filter(function (c) { return (c.plano || 'teste') === p; }); };
  const novos7 = cl.filter(function (c) { return idade(c) < 7; }).length, novos30 = cl.filter(function (c) { return idade(c) < 30; });
  const teste = de('teste'), noTeste = teste.filter(function (c) { return idade(c) < 7; }), vencendo = noTeste.filter(function (c) { return idade(c) >= 5; });
  const venceu = teste.length - noTeste.length;
  const pagantes = cl.filter(function (c) { return ['ativo', 'essencial', 'completo'].indexOf(c.plano) >= 0; });
  const des = (desafios || []).map(json).filter(function (d) { return d && d.dia; });
  const dia3 = des.filter(function (d) { return +d.dia >= 3; }).length, dia7 = des.filter(function (d) { return +d.dia >= 7; }).length;
  const comp = (compras || []).map(json).filter(function (c) { return c && c.quando && t - new Date(c.quando).getTime() < 30 * DIA; });
  const aprovadas = comp.filter(function (c) { return c.plano === 'ativo'; }).length;
  const saiu = comp.filter(function (c) { return c.plano === 'cancelado' && /REFUND|CHARGEBACK|CANCELLATION/.test(c.status || ''); }).length;
  const assinou30 = novos30.filter(function (c) { return ['ativo', 'essencial', 'completo', 'atrasado', 'cancelado'].indexOf(c.plano) >= 0; }).length;
  return '📈 *Funil do Micro no Controle*\n\n' +
    '🆕 Números novos: ' + novos7 + ' em 7 dias, ' + novos30.length + ' em 30 dias\n' +
    '🎁 No teste agora: ' + noTeste.length + (vencendo.length ? ' (' + vencendo.length + ' vencendo em até 2 dias)' : '') + '\n' +
    '⌛ Teste vencido sem assinar: ' + venceu + '\n' +
    '🎯 Desafio: ' + des.length + ' começaram, ' + dia3 + ' chegaram ao dia 3, ' + dia7 + ' ao dia 7\n\n' +
    '💳 Pagantes: ' + pagantes.length + ' ativos, ' + de('atrasado').length + ' atrasados, ' + de('cancelado').length + ' cancelados\n' +
    '🤝 Cortesia: ' + de('cortesia').length + '\n' +
    '🧾 Hotmart, 30 dias: ' + aprovadas + ' compras ativas, ' + saiu + ' cancelamentos ou reembolsos\n\n' +
    '➡️ Dos números novos em 30 dias, assinaram: ' + assinou30 + ' de ' + novos30.length + pct(assinou30, novos30.length) + '\n' +
    'Para ver de onde vieram os cliques: mande *cliques*.';
}
