import { db, instalar, env, manda as mb } from './mock.mjs';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
const OKB = { cnpj: '19131243000197', razao_social: 'MARIA DE SOUZA 12345678900', nome_fantasia: 'LANCHE DA MARIA', descricao_situacao_cadastral: 'ATIVA', opcao_pelo_mei: true,
  data_opcao_pelo_mei: '2023-03-01', data_exclusao_do_mei: null, opcao_pelo_simples: true, cnae_fiscal: 5611203, cnae_fiscal_descricao: 'Lanchonetes, casas de chá, de sucos e similares',
  porte: 'MICRO EMPRESA', municipio: 'BRASILIA', uf: 'DF', data_inicio_atividade: '2023-03-01', qsa: [{ nome_socio: 'MARIA' }], email: 'x@y.z' };
let fora = false, chamadas = 0;
instalar({ outro: (u) => {
  if (u.hostname === 'brasilapi.com.br') { chamadas++; if (fora) return new Response('x', { status: 503 }); const c = u.pathname.split('/').pop();
    return c === '19131243000197' ? new Response(JSON.stringify(OKB)) : new Response(JSON.stringify({ message: 'não encontrado' }), { status: 404 }); }
  throw new Error('fetch ' + u); } });
const ok = (c, msg) => { if (!c) { console.log('❌ FALHOU: ' + msg); process.exitCode = 1; } else console.log('✅ ' + msg); };
const A = '5561999112233', btn = id => ({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id } } });
const ontem = () => { const r = db.wa_mensagens.find(x => x.id === 'desafio:' + A); const e = JSON.parse(r.telefone); const d = new Date(e.data + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); e.data = d.toISOString().slice(0, 10); r.telefone = JSON.stringify(e); };

let r = await mb(wpost, A, 'DESAFIO'); console.log(r);
ok(/Dia 1 de 7: Anote falando/.test(r) && /\[desafio\]/.test(r) && /teste grátis: faltam 7 dias/.test(r), 'DESAFIO começa no dia 1 com botão e aviso do teste');
r = await mb(wpost, A, btn('desafio')); ok(/Dia 1 de 7/.test(r) && /dia 2 libera amanhã/.test(r), 'no mesmo dia repete o dia 1 e avisa que o 2 libera amanhã');
for (let d = 2; d <= 6; d++) { ontem(); r = await mb(wpost, A, d % 2 ? 'próximo dia' : btn('desafio')); ok(new RegExp('Dia ' + d + ' de 7').test(r), 'libera o dia ' + d); }
ontem(); r = await mb(wpost, A, 'desafio'); console.log(r); ok(/Dia 7 de 7/.test(r) && /Último dia/.test(r) && /pay\.hotmart/.test(r) && !/\[desafio\]/.test(r), 'dia 7 fecha com o link de assinatura e sem botão');
ontem(); r = await mb(wpost, A, 'desafio'); ok(/já fez os 7 dias/.test(r), 'depois do dia 7: parabéns');
r = await mb(wpost, A, 'desafio de novo'); ok(/Dia 1 de 7/.test(r), 'desafio de novo recomeça');
r = await mb(wpost, A, 'curso'); ok(/Dia 1 de 7/.test(r) && !/Power BI/.test(r), '"curso" leva ao desafio, não ao Power BI');
r = await mb(wpost, A, 'recibo'); ok(/ferramentas\/recibo/.test(r), '"recibo" manda o link do gerador');
r = await mb(wpost, A, 'orçamento'); ok(/ferramentas\/recibo/.test(r), '"orçamento" também');

// CNPJ
r = await mb(wpost, A, 'meu cnpj é 19.131.243/0001-97'); console.log(r);
let p = JSON.parse(db.wa_mensagens.find(x => x.id === 'perfil:' + A).telefone);
ok(/Lanche da Maria/.test(r) && /MEI desde 01\/03\/2023/.test(r) && /limite do MEI/.test(r) && !/12345678900/.test(r) && !/x@y\.z/.test(r), 'CNPJ conferido, sem CPF nem e-mail na resposta');
ok(p.cnpj === '19131243000197' && p.negocio === 'Lanche da Maria' && p.mei === true && p.cnae === '5611203' && !('qsa' in p), 'perfil guardou cnpj, nome, MEI e CNAE');
r = await mb(wpost, A, 'cnpj 19131243000198'); ok(/não fecha/.test(r), 'CNPJ com dígito errado é recusado');
r = await mb(wpost, A, 'meu cnpj é 00.000.000/0001-91'); ok(/não achei ele na Receita/.test(r), 'CNPJ que não existe na Receita: guarda e avisa');
fora = true; r = await mb(wpost, A, 'meu cnpj é 19131243000197'); ok(/fora do ar/.test(r), 'BrasilAPI fora do ar: guarda e avisa');
fora = false; r = await mb(wpost, A, 'meu cnpj'); ok(/Lanche da Maria/.test(r), '"meu cnpj" reconsulta o guardado');
r = await mb(wpost, A, 'cnpj'); ok(/Lanche da Maria/.test(r), '"cnpj" também');
r = await mb(wpost, A, 'meu cnpj é 12.ABC.345/01DE-35'); ok(/não achei ele na Receita/.test(r), 'aceita CNPJ com letras');
r = await mb(wpost, A, 'lembrete do das'); ok(/ferramentas\/lembrete-das/.test(r), '"lembrete do das" manda o link');
r = await mb(wpost, A, 'das'); ok(/ferramentas\/lembrete-das/.test(r), '"das" também');
r = await mb(wpost, A, 'menu'); ok(/"desafio"/.test(r) && /"recibo"/.test(r), 'menu mostra recibo e desafio');
