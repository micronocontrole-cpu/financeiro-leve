// Resumo por período ("quanto vendi hoje"), novas frases de contas e fiado, pacote do mês e aviso de fim do teste
import { db, instalar, manda as mb, enviados } from './mock.mjs';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
import { comando, textoResumo } from '../../lib/robo.js';
instalar({ outro: (u) => { throw new Error('fetch ' + u); } });
const ok = (c, msg) => { if (!c) { console.log('❌ FALHOU: ' + msg); process.exitCode = 1; } else console.log('✅ ' + msg); };
const hojeSP = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);

// 1) frases → consulta
const casos = [['quanto vendi hoje', 'resumo:hoje'], ['Quanto vendi hoje?', 'resumo:hoje'], ['quanto eu vendi hj', 'resumo:hoje'], ['vendas de ontem', 'resumo:ontem'],
  ['como foi a semana', 'resumo:semana'], ['resumo da semana', 'resumo:semana'], ['resumo do mês', 'resumo'], ['resumo', 'resumo'], ['fechamento do caixa', 'resumo:hoje'],
  ['fechar o caixa', 'resumo:hoje'], ['quanto sobrou', 'resumo'], ['quanto gastei essa semana', 'resumo:semana'], ['como estou', 'resumo'], ['caixa', 'resumo:hoje'],
  ['contas de hoje', 'contas'], ['boletos a pagar', 'contas'], ['o que tenho pra pagar essa semana', 'contas'], ['contas', 'contas'], ['o que vence hoje', 'contas'],
  ['quanto me devem', 'fiado'], ['quem tá me devendo', 'fiado'], ['fiado', 'fiado'],
  ['vendi 50 no pix', ''], ['a Maria pagou 20', ''], ['bom dia', ''], ['o fornecedor deixou as bebidas', '']];
for (const [f, esp] of casos) ok(comando(f) === esp, '"' + f + '" → ' + (esp || 'anotação/nada') + (comando(f) !== esp ? ' (veio ' + comando(f) + ')' : ''));

// 2) textoResumo por período, sem rede
const H = '2026-12-16'; // quarta
const L = [{ tipo: 'venda', valor: 100, forma: 'pix', data: '2026-12-16' }, { tipo: 'despesa', valor: 30, data: '2026-12-16' }, { tipo: 'venda', valor: 50, forma: 'fiado', data: '2026-12-15' },
  { tipo: 'retirada', valor: 20, data: '2026-12-14' }, { tipo: 'venda', valor: 999, forma: 'pix', data: '2026-12-13' }, { tipo: 'conta', valor: 80, pago: false, data: '2026-12-16', descricao: 'Luz' }];
let t = textoResumo(L, H, 'hoje');
ok(/Hoje \(16\/12\)/.test(t) && /Vendas recebidas: R\$ 100,00/.test(t) && /Gastos: R\$ 30,00/.test(t) && /Sobrou: R\$ 70,00/.test(t) && /Vence hoje: R\$ 80,00 \(Luz\)/.test(t), 'hoje: vendas, gastos, sobrou e o que vence hoje');
t = textoResumo(L, H, 'semana');
ok(/Esta semana \(14\/12 a 16\/12\)/.test(t) && /Vendas recebidas: R\$ 100,00/.test(t) && /Vendido fiado: R\$ 50,00/.test(t) && /Pra casa: R\$ 20,00/.test(t) && !/999/.test(t), 'semana começa na segunda e não pega o domingo anterior');
t = textoResumo(L, H, 'ontem');
ok(/Ontem \(15\/12\)/.test(t) && /Vendido fiado: R\$ 50,00/.test(t), 'ontem');
t = textoResumo([], H, 'hoje');
ok(/nada anotado ainda/.test(t) && /vendi 50 no pix/.test(t), 'sem nada no dia: ensina como anotar');
t = textoResumo(L, H);
ok(/Este mês até agora/.test(t) && /1\.099,00|1099,00/.test(t), 'sem período continua o resumo do mês');

// 3) pelo robô
const A = '5561999112233';
await mb(wpost, A, 'vendi 150 no pix'); await mb(wpost, A, 'paguei 30 de gás');
let r = await mb(wpost, A, 'quanto vendi hoje?'); console.log(r);
ok(/Hoje \(/.test(r) && /Vendas recebidas: R\$ 150,00/.test(r) && /Sobrou: R\$ 120,00/.test(r), 'robô responde "quanto vendi hoje" com o resumo do dia');
r = await mb(wpost, A, 'como foi a semana'); ok(/Esta semana/.test(r), 'robô responde a semana');
r = await mb(wpost, A, 'quanto me devem'); ok(/Ninguém está te devendo|Te devem/.test(r), '"quanto me devem" vai para o fiado');
let n = enviados.length; await mb(wpost, A, 'planilha do mês');
let d = enviados.slice(n).find(m => m.type === 'document');
const mes = hojeSP().slice(0, 7);
ok(d && d.document.filename === 'pacote-contador-' + mes + '.xlsx' && /tipo=pacote&mes=/.test(d.document.link) && /contador/.test(d.document.caption), '"planilha do mês" manda o pacote do contador do mês');
n = enviados.length; await mb(wpost, A, 'manda o pacote do contador do mês passado');
d = enviados.slice(n).find(m => m.type === 'document');
const pass = new Date(hojeSP() + 'T12:00:00Z'); pass.setUTCDate(1); pass.setUTCMonth(pass.getUTCMonth() - 1);
ok(d && d.document.filename === 'pacote-contador-' + pass.toISOString().slice(0, 7) + '.xlsx', 'mês passado também');

// 4) aviso de fim do teste: uma vez por dia, só nos 2 últimos dias, nunca para cortesia
const B = '5561999223344', C = '5561999334455', D = '5561999445566';
const dias = k => new Date(Date.now() - k * 864e5).toISOString();
db.wa_clientes.push({ telefone: B, plano: 'teste', criado_em: dias(6.2) }, { telefone: C, plano: 'teste', criado_em: dias(2) }, { telefone: D, plano: 'cortesia', criado_em: dias(6.5) });
n = enviados.length; await mb(wpost, B, 'vendi 10 no pix');
const aviso = enviados.slice(n).filter(m => m.type === 'text' && /Seu teste grátis vai até/.test(m.text.body));
ok(aviso.length === 1 && /29,99/.test(aviso[0].text.body) && /assinar\/anual/.test(aviso[0].text.body), 'dia 7 do teste: avisa até quando vai e como continuar');
n = enviados.length; await mb(wpost, B, 'vendi 20 no pix');
ok(!enviados.slice(n).some(m => m.type === 'text' && /Seu teste grátis vai até/.test(m.text.body)), 'não repete no mesmo dia');
n = enviados.length; await mb(wpost, C, 'vendi 10 no pix');
ok(!enviados.slice(n).some(m => m.type === 'text' && /Seu teste grátis vai até/.test(m.text.body)), 'no 3º dia do teste não avisa');
n = enviados.length; await mb(wpost, D, 'vendi 10 no pix');
ok(!enviados.slice(n).some(m => m.type === 'text' && /Seu teste grátis vai até/.test(m.text.body)), 'cortesia não recebe aviso');
