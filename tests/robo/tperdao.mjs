// Perdão das dívidas do MEI (DAS jan–jun/2027) e aviso de nota em venda para empresa
import { db, instalar, manda as mb, enviados, env } from './mock.mjs';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
import { semaforo, textoPerdao, avisoPerdaoDoDia, pedidoPerdao, ehDAS, competenciaDoPagamento, vencimentoDAS, feriadosMoveis, avisoNotaEmpresa } from '../../lib/perdao.js';
instalar({ outro: (u) => { throw new Error('fetch ' + u); } });
const ok = (c, msg) => { if (!c) { console.log('❌ FALHOU: ' + msg); process.exitCode = 1; } else console.log('✅ ' + msg); };

ok(vencimentoDAS('2027-03') === '2027-04-20' && vencimentoDAS('2027-06') === '2027-07-20', 'DAS da competência vence dia 20 do mês seguinte');
ok(JSON.stringify(feriadosMoveis(2027)) === JSON.stringify(['2027-02-08', '2027-02-09', '2027-03-26', '2027-05-27']) && feriadosMoveis(2026)[2] === '2026-04-03', 'feriados móveis pela Páscoa');
ok(vencimentoDAS('2027-01') === '2027-02-22' && vencimentoDAS('2027-05') === '2027-06-21' && vencimentoDAS('2026-11') === '2026-12-21', 'dia 20 em fim de semana: vence no próximo dia útil');
ok(ehDAS({ tipo: 'despesa', descricao: 'DAS', categoria: 'impostos' }) && !ehDAS({ tipo: 'despesa', descricao: 'Gás' }) && !ehDAS({ tipo: 'conta', descricao: 'DAS', pago: false }), 'reconhece pagamento de DAS');
ok(competenciaDoPagamento({ data: '2027-02-15', descricao: 'DAS' }) === '2027-01', 'pago em fevereiro conta como DAS de janeiro');
ok(competenciaDoPagamento({ data: '2027-04-02', descricao: 'DAS', texto: 'paguei o das de fevereiro' }) === '2027-02', 'mês dito pelo cliente vale');
ok(competenciaDoPagamento({ data: '2027-01-10', descricao: 'DAS', texto: 'paguei o das de dezembro' }) === '2026-12', 'dezembro pago em janeiro é do ano anterior');
for (const f of ['perdão', 'perdao das dividas', 'meus DAS', 'semáforo', 'DAS 2027', 'e o perdão?']) ok(pedidoPerdao(f), '"' + f + '" pede o semáforo');
for (const f of ['paguei o das 81', 'perdão pelo atraso, vendi 50']) ok(!pedidoPerdao(f), '"' + f + '" não pede');

const L = [{ tipo: 'despesa', descricao: 'DAS', categoria: 'impostos', valor: 81.05, data: '2027-02-12' }, { tipo: 'despesa', descricao: 'DAS', categoria: 'impostos', valor: 81.05, data: '2027-03-25' }];
const s = semaforo(L, '2027-04-18');
ok(s[0].status === 'pago' && s[1].status === 'pago_atraso' && s[2].status === 'vence' && s[2].faltam === 2 && s[3].status === 'futuro', 'semáforo: pago, pago com atraso, vence em 2 dias, futuro');
const t = textoPerdao(L, '2027-04-18', {});
ok(/✅ DAS de jan: pago em 12\/02/.test(t) && /⚠️ DAS de fev: pago com atraso/.test(t) && /⏳ DAS de mar: vence 20\/04 \(faltam 2 dias\)/.test(t) && /Atraso pode cancelar o perdão/.test(t), 'texto do semáforo');
ok(/vencidas até 13\/10\/2026/.test(t) && /janeiro a junho de 2027/.test(t), 'explica a regra certa');
ok(/não está como MEI/.test(textoPerdao([], '2027-02-01', { mei: false })), 'quem não é MEI recebe o aviso certo');
ok(/🔴 DAS de jan: venceu em 22\/02/.test(textoPerdao([], "2027-02-25", {})), "atrasado aparece em vermelho (20/02 é sábado: vence 22/02)");

ok(avisoPerdaoDoDia([], '2026-12-20') === null && avisoPerdaoDoDia([], '2027-08-01') === null, 'fora de jan–jul/2027 não avisa');
ok(avisoPerdaoDoDia([], '2027-01-10').chave === 'intro', 'janeiro: avisa da novidade');
let a = avisoPerdaoDoDia([], '2027-02-18');
ok(a && a.chave === '2027-01' && /DAS de janeiro vence dia 22\/02/.test(a.texto), '4 dias antes do vencimento: lembra');
ok(avisoPerdaoDoDia(L, '2027-02-16') === null || avisoPerdaoDoDia(L, '2027-02-16').chave !== '2027-01', 'já pago: não lembra daquele mês');

ok(/precisa de nota fiscal/.test(avisoNotaEmpresa([{ tipo: 'venda', texto: 'vendi 300 pra empresa do João' }], '')), 'venda para empresa: avisa da nota');
ok(/precisa de nota/.test(avisoNotaEmpresa([{ tipo: 'venda', texto: 'serviço de 500 pra prefeitura' }], '')) && /precisa de nota/.test(avisoNotaEmpresa([{ tipo: 'venda', texto: 'vendi 80, o cliente tem CNPJ' }], '')), 'prefeitura e CNPJ também');
ok(avisoNotaEmpresa([{ tipo: 'venda', texto: 'vendi 50 no pix pro João' }], '') === '' && avisoNotaEmpresa([{ tipo: 'despesa', texto: 'paguei 50 pra empresa de gás' }], '') === '' && avisoNotaEmpresa([{ tipo: 'venda', texto: 'vendi 3 peças da loja' }], '') === '', 'venda comum, gasto e "da loja" não avisam');

// pelo robô
const A = '5561999334455';
let r = await mb(wpost, A, 'vendi 300 pra empresa do João no pix');
ok(/Anotado/.test(r) && /precisa de nota fiscal/.test(r), 'robô anota e avisa da nota');
r = await mb(wpost, A, 'vendi 50 no pix pro Carlos');
ok(/Anotado/.test(r) && !/nota fiscal/.test(r), 'venda comum sem aviso');
r = await mb(wpost, A, 'perdão');
ok(/Perdão das dívidas do MEI/.test(r) && /DAS de jun/.test(r), 'robô mostra o semáforo');

// precificador
import { pedidoPreco, calcPreco, textoPreco } from '../../lib/preco.js';
const pp = pedidoPreco('preço: custo 5,50, iFood 27%');
ok(pp.custo === 5.5 && pp.taxa === 0.27 && pp.lucro === 0.3 && pp.plataforma === 'ifood', 'lê custo, taxa e plataforma');
const cc = calcPreco(5.5, 0.27, 0.3);
ok(cc.preco === 12.8 && cc.minimo === 7.54 && Math.abs(cc.sobraSomando + 0.4) < 0.01, 'conta certa: 12,80; mínimo 7,54; somar a taxa dá prejuízo de 0,40');
ok(/Preço sugerido: R\$ 12,80/.test(textoPreco(pp)) && /você perderia R\$ 0,40 por venda/.test(textoPreco(pp)) && /o iFood/.test(textoPreco(pp)), 'texto mostra o preço e o erro comum');
ok(pedidoPreco('preço custo 7.5 maquininha 3,5%').custo === 7.5 && pedidoPreco('preço custo 1.250,00 taxa 4%').custo === 1250, 'números com ponto e milhar');
ok(/não sobra espaço/.test(textoPreco(pedidoPreco('preço 10 ifood 30% lucro 70%'))), 'taxa + lucro demais: avisa');
r = await mb(wpost, A, 'preço: custo 5,50, iFood 27%');
ok(/Preço sugerido: R\$ 12,80/.test(r), 'robô calcula o preço');
r = await mb(wpost, A, 'preço');
ok(!/Preço sugerido/.test(r) && /29,99/.test(r), '"preço" sozinho continua mostrando a assinatura');
r = await mb(wpost, A, 'quanto cobrar');
ok(/Calcular o preço/.test(r), '"quanto cobrar" ensina a usar');
