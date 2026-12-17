// Melhorias do "balcão de fiado": idade do fiado, conferir antes de cobrar, cancelamento claro, regra do sinal, Desafio por tipo de negócio
import { db, instalar, manda as mb, btn } from './mock.mjs';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
import { devedores, idadeFiado, textoFiado } from '../../lib/robo.js';
import { DIAS } from '../../lib/desafio.js';
instalar();
const manda = (de, m) => mb(wpost, de, m);
const ok = (c, msg) => { if (!c) { console.log('❌ FALHOU: ' + msg); process.exitCode = 1; } else console.log('✅ ' + msg); };
const L = [{ tipo: 'venda', forma: 'fiado', nome: 'Maria', valor: 40, data: '2026-12-03' }, { tipo: 'venda', forma: 'fiado', nome: 'maria', valor: 30, data: '2026-12-10' }, { tipo: 'receb', nome: 'Maria', valor: 20, data: '2026-12-05' }];
const d = devedores(L)[0];
ok(d.deve === 50 && d.desde === '2026-12-03' && d.ultPag === '2026-12-05' && d.ultValor === 20, 'devedores guarda desde quando e o último pagamento');
ok(idadeFiado(d, '2026-12-16') === 'desde 03/12 (13 dias) · pagou R$ 20,00 em 05/12', 'idade do fiado em texto');
ok(/Maria: R\$ 50,00 · desde 03\/12 \(13 dias\)/.test(textoFiado(L, '2026-12-16')), 'Quem me deve mostra há quantos dias');
const A = '5561999000077';
let r = await manda(A, 'oi');
r = await manda(A, 'a Joana levou 35 fiado');
r = await manda(A, 'quem me deve'); console.log(r); ok(/Joana: R\$ 35,00 · desde/.test(r), 'lista do fiado com a data');
r = await manda(A, btn('cobrar:Joana')); console.log(r); ok(/confira no app do banco/.test(r) && /Só vale o Pix que caiu/.test(r) && /Joana pagou 35,00/.test(r), 'antes de cobrar: conferir se já pagou');
r = await manda(A, 'Joana pagou 35,00'); console.log(r); ok(db.wa_lancamentos.some(l => l.tipo === 'receb' && Number(l.valor) === 35), '"Joana pagou 35,00" baixa o fiado');
for (const f of ['como cancelo?', 'como cancelar a assinatura', 'cancelar minha assinatura', 'renova sozinho?']) { r = await manda(A, f); ok(/Hotmart/.test(r) && /sem multa/.test(r) && /renova sozinha/.test(r), 'cancelamento claro: "' + f + '"'); }
r = await manda(A, 'quero cancelar'); ok(!/consumer\.hotmart/.test(r || ''), '"quero cancelar" sozinho não vira cancelamento de assinatura');
r = await manda(A, 'regra do sinal: desmarcando com 24h, o sinal vale para remarcar'); console.log(r); ok(/Regra salva/.test(r), 'salva a regra do sinal');
const linha = db.wa_mensagens.find(x => x.id === 'perfil:' + A); const perfil = linha && JSON.parse(linha.telefone);
ok(perfil && perfil.sinalRegra === 'desmarcando com 24h, o sinal vale para remarcar', 'regra guardada no perfil');
ok(/Loja, mercadinho, revenda/.test(DIAS[0].texto) && /Hora marcada/.test(DIAS[0].texto) && /Encomenda/.test(DIAS[0].texto), 'Desafio dia 1 com exemplo por tipo de negócio');
ok(/só vale o Pix que caiu/.test(DIAS[4].texto), 'Desafio lembra que comprovante não é dinheiro');
