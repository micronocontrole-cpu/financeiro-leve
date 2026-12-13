// Declaração anual do MEI (DASN-SIMEI), aviso de janeiro/maio e lançamentos para o sistema do contador
import { db, instalar, manda as mb, enviados, env } from './mock.mjs';
import { onRequestPost as wpost, avisoDasn } from '../../functions/api/whatsapp.js';
import { tipoDoCnae, tipoDoNegocio, tipoDaVenda, anoDaDeclaracao, resumoDasn, textoDasn, pedidoDasn, tipoDito, faseAvisoDasn, lancamentosContabeis, abasContabeis, abaDasn } from '../../lib/dasn.js';
import { planilhaPacote, planilhaAno } from '../../lib/semana.js';
import fs from 'node:fs';
instalar({ outro: (u) => { throw new Error('fetch ' + u); } });
const ok = (c, msg) => { if (!c) { console.log('❌ FALHOU: ' + msg); process.exitCode = 1; } else console.log('✅ ' + msg); };
const hojeSP = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);

// 1) atividade pelo CNAE
ok(tipoDoCnae('4781400') === 'comercio' && tipoDoCnae('1091102') === 'comercio' && tipoDoCnae('5611201') === 'comercio', 'comércio, indústria e restaurante vão para o campo do comércio');
ok(tipoDoCnae('9602501') === 'servico' && tipoDoCnae('4321500') === 'servico' && tipoDoCnae('8599604') === 'servico', 'cabeleireiro, eletricista e aulas são serviço');
ok(tipoDoCnae('4930201') === '' && tipoDoCnae('') === '', 'transporte e CNAE vazio ficam sem decidir');
ok(tipoDoNegocio({ cnae: '9602501', secundarias: 2 }) === 'ambos:servico' && tipoDoNegocio({ cnae: '9602501', tipoDasn: 'comercio' }) === 'comercio', 'atividades secundárias = os dois; o que o cliente disse vale mais');
ok(tipoDaVenda({ descricao: 'corte e escova' }, 'ambos:comercio') === 'servico' && tipoDaVenda({ descricao: '3 bolos' }, 'ambos:servico') === 'comercio' && tipoDaVenda({ descricao: 'x' }, 'ambos:servico') === 'servico', 'com os dois, a palavra da venda decide');
ok(tipoDaVenda({ descricao: 'conserto' }, 'comercio') === 'comercio', 'só comércio: tudo no comércio');
ok(tipoDaVenda({ descricao: 'venda' }, '') === '', 'sem atividade e sem pista: fica sem tipo');

// 2) ano e frases
ok(anoDaDeclaracao('2027-03-10') === 2026 && anoDaDeclaracao('2027-05-31') === 2026 && anoDaDeclaracao('2026-12-13') === 2026 && anoDaDeclaracao('2027-06-01') === 2027, 'jan–mai: ano passado; depois, o ano em curso');
for (const f of ['declaração', 'Declaração anual', 'declaracao do mei', 'dasn', 'DASN-SIMEI', 'como fazer a declaração do MEI?', 'declaração 2026', 'declaração anual de 2025'])
  ok(!!pedidoDasn(f), '"' + f + '" é pedido de declaração');
ok(pedidoDasn('declaração 2025').ano === 2025 && pedidoDasn('declaração').ano === 0, 'ano pedido');
for (const f of ['vendi 50 no pix', 'paguei a declaração', 'declaração de imposto de renda pessoa física']) ok(!pedidoDasn(f), '"' + f + '" não é');
ok(tipoDito('sou comércio') === 'comercio' && tipoDito('Sou prestador de serviços') === 'servico' && tipoDito('faço os dois') === 'ambos:comercio' && tipoDito('vendo produtos e presto serviço') === 'ambos:comercio', 'cliente diz a atividade');
ok(tipoDito('sou o João') === '' && tipoDito('vendi 50') === '', 'outras frases não mudam a atividade');
ok(faseAvisoDasn('2027-01-14') === '' && faseAvisoDasn('2027-01-15') === 'inicio' && faseAvisoDasn('2027-05-15') === 'final' && faseAvisoDasn('2027-06-01') === '', 'aviso de 15/01 a 31/05');

// 3) resumo e texto
const L = [{ tipo: 'venda', valor: 1000, descricao: 'corte', data: '2026-03-01' }, { tipo: 'venda', valor: 300, descricao: 'kit shampoo', data: '2026-04-01', forma: 'fiado' },
  { tipo: 'venda', valor: 50, data: '2025-12-31' }, { tipo: 'receb', valor: 300, data: '2026-05-01' }, { tipo: 'despesa', valor: 99, data: '2026-03-01' }];
let r = resumoDasn(L, 2026, { cnae: '9602501', secundarias: 1 });
ok(r.servico === 1000 && r.comercio === 300 && r.total === 1300 && r.n === 2 && r.fiado === 300, 'soma por campo, só o ano pedido, sem contar o fiado recebido de novo');
let t = textoDasn(r, '2027-02-10');
ok(/DASN-SIMEI\) de 2026\*/.test(t) && /31\/05\/2027/.test(t) && /Comércio, indústria e refeições: \*R\$ 300,00\*/.test(t) && /Serviços: \*R\$ 1\.000,00\*/.test(t) && /empregado/.test(t) && /Copie estes valores/.test(t), 'texto com os campos do formulário');
ok(/até agora/.test(textoDasn(r, '2026-12-13')) && /Em janeiro eu te aviso/.test(textoDasn(r, '2026-12-13')), 'no ano em curso: parcial');
t = textoDasn(resumoDasn([{ tipo: 'venda', valor: 80, data: '2026-02-02' }], 2026, {}), '2027-02-10');
ok(/Ainda sem tipo: \*R\$ 80,00\*/.test(t) && /sou comércio/.test(t), 'sem atividade: pede para dizer');
ok(/R\$ 0,00/.test(textoDasn(resumoDasn([], 2026, {}), '2027-02-10')), 'sem vendas: lembra que declara com zero');

// 4) lançamentos contábeis
const M = [{ id: 'a1', tipo: 'venda', valor: 100, forma: 'pix', nome: 'Ana', descricao: 'corte', data: '2026-11-03' }, { id: 'a2', tipo: 'venda', valor: 40, forma: 'fiado', descricao: 'bolo', data: '2026-11-04' },
  { id: 'a3', tipo: 'receb', valor: 40, nome: 'Zé', data: '2026-11-10' }, { id: 'a4', tipo: 'despesa', valor: 30, categoria: 'mercadoria', descricao: 'farinha', data: '2026-11-05' },
  { id: 'a5', tipo: 'conta', valor: 180, pago: true, categoria: 'contas', descricao: 'Luz', data: '2026-11-10' }, { id: 'a6', tipo: 'conta', valor: 90, pago: false, descricao: 'Internet', data: '2026-11-20' },
  { id: 'a7', tipo: 'retirada', valor: 200, data: '2026-11-15' }, { id: 'a8', tipo: 'horario', valor: 0, data: '2026-11-15' }, { id: 'a9', tipo: 'venda', valor: 5, data: '2026-10-31' }];
const C = lancamentosContabeis(M, '2026-11', { tipoDasn: 'ambos:comercio' });
const lin = id => C.find(x => x[5] === id);
ok(C.length === 7, 'um lançamento por anotação do mês (sem horário e sem outro mês)');
ok(lin('a1')[1] === 'Caixa e bancos' && lin('a1')[2] === 'Receita de serviços' && /Ana/.test(lin('a1')[4]), 'venda de serviço no pix: D caixa, C receita de serviços');
ok(lin('a2')[1] === 'Clientes a receber (fiado)' && lin('a2')[2] === 'Receita de vendas (comércio)', 'venda fiado: D clientes, C receita de vendas');
ok(lin('a3')[1] === 'Caixa e bancos' && lin('a3')[2] === 'Clientes a receber (fiado)', 'fiado recebido baixa o cliente');
ok(lin('a4')[1] === 'Compra de mercadoria' && lin('a5')[1] === 'Despesa: luz, água e internet' && lin('a5')[2] === 'Caixa e bancos', 'gastos pela categoria, pagos pelo caixa');
ok(lin('a6')[2] === 'Contas a pagar' && /em aberto/.test(lin('a6')[4]), 'conta em aberto vai para contas a pagar');
ok(lin('a7')[1] === 'Retiradas do titular', 'pra casa = retirada do titular');
const abas = abasContabeis(M, '2026-11', {});
ok(abas.length === 2 && abas[1].linhas.some(x => x[0] === 'Caixa e bancos') && abas[1].linhas.every(x => x[1] === ''), 'aba de-para com as contas usadas para o contador preencher');
const ad = abaDasn(L, 2026, { cnae: '9602501', secundarias: 1 }, '2027-01-20');
ok(ad.linhas.length === 2 && ad.total === 'Valor' && /31\/05\/2027/.test(ad.titulo), 'aba da DASN na planilha do ano');

// 5) planilhas abrem com as abas novas (o arquivo vai para /tmp para conferir no Excel)
const pac = planilhaPacote(M, '2026-11', 'Salão da Ana', {}, [], { tipoDasn: 'ambos:comercio' });
const ano = planilhaAno(L, '2026', 'Salão da Ana', { cnae: '9602501', secundarias: 1 }, '2027-01-20');
ok(pac && pac.length > 1000 && ano && ano.length > 1000, 'pacote e ano geram o arquivo');
try { fs.writeFileSync('/tmp/teste-pacote.xlsx', pac); fs.writeFileSync('/tmp/teste-ano.xlsx', ano); } catch (e) {}

// 6) pelo robô
const A = '5561999556677';
await mb(wpost, A, 'vendi 120 no pix'); await mb(wpost, A, 'fiz um conserto de 80 no dinheiro');
let resp = await mb(wpost, A, 'declaração'); console.log(resp);
ok(/DASN-SIMEI\) de 2026\*/.test(resp) || /DASN-SIMEI\) de 20\d\d\*/.test(resp), 'robô responde a declaração');
ok(/Total do ano: R\$ 200,00/.test(resp) || +hojeSP().slice(5, 7) <= 5, 'soma as vendas anotadas');
resp = await mb(wpost, A, 'sou prestador de serviços');
ok(/prestação de serviços/.test(resp) && /declaração/.test(resp), 'robô guarda a atividade');
resp = await mb(wpost, A, 'declaração ' + hojeSP().slice(0, 4));
ok(/Serviços: \*R\$ 200,00\*/.test(resp) && !/Ainda sem tipo/.test(resp), 'depois de dizer a atividade, tudo vai para serviços');

// 7) aviso de janeiro: uma vez por fase, só para quem vendeu no ano
const B = '5561999667788', ANT = +hojeSP().slice(0, 4);
db.wa_lancamentos.push({ id: 'v1', telefone: B, tipo: 'venda', valor: 500, descricao: 'bolo', data: ANT + '-06-10', criado_em: ANT + '-06-10T12:00:00Z' });
const jan = (ANT + 1) + '-01-20';
let av = await avisoDasn(env, B, jan).catch(e => 'ERRO ' + e.message);
ok(/declaração anual do MEI de \d{4} vence em 31\/05/.test(av) && /R\$ 500,00/.test(av), 'em janeiro avisa que a declaração está pronta');
av = await avisoDasn(env, B, jan);
ok(av === '', 'não repete na mesma fase');
av = await avisoDasn(env, B, (ANT + 1) + '-05-20');
ok(/Faltam poucos dias/.test(av), 'reta final de maio avisa de novo');
av = await avisoDasn(env, '5561999000999', jan);
ok(av === '', 'quem não vendeu não recebe');
ok((await avisoDasn(env, B, (ANT + 1) + '-08-01')) === '', 'fora do período não avisa');
