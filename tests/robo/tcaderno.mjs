// Caderno do fiado: saldo de um cliente, apelidos e tela de balcão (API do painel)
import { instalar, manda as mb, db, env } from './mock.mjs';
import { onRequestGet as pget, onRequestPost as ppost } from '../../functions/api/painel.js';
import { linkPessoal } from '../../functions/api/whatsapp.js';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
import { clientesFiado, acharCliente, pedidoSaldo, pedidoApelido, separarApelido, textoSaldo } from '../../lib/caderno.js';
instalar();
const manda = (de, m) => mb(wpost, de, m);
const ok = (c, msg) => { if (!c) { console.log('❌ FALHOU: ' + msg); process.exitCode = 1; } else console.log('✅ ' + msg); };

const L = [
  { id: '1', tipo: 'venda', forma: 'fiado', nome: 'José da Silva', valor: 50, data: '2026-12-03' },
  { id: '2', tipo: 'receb', nome: 'José da Silva', valor: 20, data: '2026-12-05' },
  { id: '3', tipo: 'venda', forma: 'fiado', nome: 'Zé', valor: 10, data: '2026-12-06' },
  { id: '4', tipo: 'venda', forma: 'fiado', nome: 'Maria Souza', valor: 40, data: '2026-12-07' },
  { id: '5', tipo: 'venda', forma: 'fiado', nome: 'Maria Lima', valor: 15, data: '2026-12-08' },
  { id: '6', tipo: 'venda', forma: 'pix', nome: 'Ana', valor: 99, data: '2026-12-08' }
];
const ap = { ze: { n: 'José da Silva', a: 'Zé' } };
const cs = clientesFiado(L, ap);
ok(cs.length === 3 && cs.find(c => c.nome === 'José da Silva').deve === 40, 'apelido soma no nome completo; venda no Pix não entra no fiado');
ok(acharCliente('zé', L, ap).cliente.nome === 'José da Silva', 'acha pelo apelido');
ok(acharCliente('maria souza', L, ap).cliente.deve === 40, 'acha pelo nome completo');
ok(acharCliente('maria', L, ap).varios.length === 2, 'nome repetido: pergunta qual');
ok(acharCliente('Pedro', L, ap).nenhum, 'quem não está no caderno');
ok(pedidoSaldo('quanto o Zé deve?') === 'Zé' && pedidoSaldo('conta da Maria') === 'Maria' && !pedidoSaldo('quanto me devem') && !pedidoSaldo('conta de luz'), 'entende o pedido de saldo sem confundir');
ok(JSON.stringify(separarApelido(pedidoApelido('Zé = José da Silva'))) === JSON.stringify({ apelido: 'Zé', nome: 'José da Silva' }), 'separa apelido e nome');
ok(JSON.stringify(separarApelido(pedidoApelido('José da Silva = Zé'))) === JSON.stringify({ apelido: 'Zé', nome: 'José da Silva' }), 'nome primeiro também funciona');
const tx = textoSaldo(cs.find(c => c.nome === 'José da Silva'), '2026-12-17', '2026-12-10', 'Zé');
ok(/Deve R\$ 40,00/.test(tx) && /já passou/.test(tx) && /pagou R\$ 20,00/.test(tx) && /Zé pagou 20/.test(tx), 'texto do saldo com movimentos e data combinada');

// pelo WhatsApp
const T = '5561999000066';
await manda(T, 'oi');
await manda(T, 'o José da Silva levou 50 fiado');
await manda(T, 'o Zé levou 10 fiado');
let r = await manda(T, 'Zé = José da Silva'); console.log(r);
ok(/Zé\* é \*José da Silva/.test(r) && /Juntei 1 anotação/.test(r), 'salva o apelido e junta o que estava com o apelido');
ok(!db.wa_lancamentos.some(l => l.telefone === T && l.nome === 'Zé'), 'nenhuma anotação ficou com o apelido');
await manda(T, 'o Zé levou 5 fiado');
ok(db.wa_lancamentos.some(l => l.telefone === T && l.nome === 'José da Silva' && Number(l.valor) === 5), 'anotar com o apelido grava no nome completo');
r = await manda(T, 'quanto o Zé deve?'); console.log(r);
ok(/José da Silva/.test(r) && /Deve R\$ 65,00/.test(r) && /\(Zé\)/.test(r) && /cobrar:/.test(r), 'saldo pelo apelido, com botão de cobrar');
r = await manda(T, 'quanto o Pedro deve?'); ok(/Não achei "Pedro"/.test(r), 'cliente que não existe');

// tela de balcão (API do painel)
const tk = await linkPessoal(env, T, 'painel', 30);
const P = body => ppost({ request: new Request('https://x/api/painel', { method: 'POST', body: JSON.stringify(Object.assign({ t: tk }, body)) }), env }).then(r => r.json());
let j = await (await pget({ request: new Request('https://x/api/painel?t=' + encodeURIComponent(tk)), env })).json();
ok(j.ok && j.fiado && j.fiado.apelidos.ze && j.fiado.apelidos.ze.n === 'José da Silva', 'painel traz os apelidos');
j = await P({ acao: 'fiado', nome: 'Zé', valor: '15,00', mov: 'pagou', descricao: 'no pix' });
ok(j.ok && j.lancamento.nome === 'José da Silva' && j.lancamento.tipo === 'receb' && db.wa_lancamentos.some(l => l.id === j.lancamento.id && l.telefone === T && l.origem === 'balcao'), 'balcão: pagamento pelo apelido vai para o nome completo');
j = await P({ acao: 'fiado', nome: 'Dona Cida', valor: '32,5', mov: 'comprou' });
ok(j.ok && j.lancamento.forma === 'fiado' && j.lancamento.valor === 32.5, 'balcão: compra fiado de cliente novo');
j = await P({ acao: 'fiado', nome: 'Cida', valor: '-1', mov: 'comprou' }); ok(!j.ok, 'balcão: recusa valor inválido');
j = await P({ acao: 'fiado', nome: 'Cida', valor: '10', mov: 'roubou' }); ok(!j.ok, 'balcão: recusa movimento desconhecido');
j = await P({ acao: 'cliente', nome: 'Dona Cida', apelido: 'Cida', prazo: '2026-12-30' });
ok(j.ok && j.fiado.apelidos.cida.n === 'Dona Cida' && j.fiado.prazos['dona cida'] === '2026-12-30', 'balcão: salva apelido e data combinada');
r = await manda(T, 'quanto a Cida deve?'); ok(/Dona Cida/.test(r) && /32,50/.test(r) && /30\/12/.test(r), 'robô usa o apelido e a data salvos pelo balcão');
db.wa_clientes.find(c => c.telefone === T).criado_em = '2020-01-01T00:00:00Z';
j = await P({ acao: 'fiado', nome: 'Cida', valor: '5', mov: 'comprou' }); ok(!j.ok && /teste grátis terminou/.test(j.msg), 'balcão: teste vencido não anota');

r = await manda(T, 'caderno'); ok(/Caderno do fiado/.test(r) || /não está disponível/.test(r), 'comando caderno responde');
