import fs from 'node:fs'; import crypto from 'node:crypto';
import { db, storage, enviados, midias, instalar, env, manda as mandaBase, btn } from './mock.mjs';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
import { onRequestGet as painelGet } from '../../functions/api/painel.js';
import { onRequestGet as planilhaGet } from '../../functions/api/planilha.js';
import { onRequestGet as pedidosGet } from '../../functions/api/pedidos.js';
import { onRequestPost as cardPost } from '../../functions/api/cardapio.js';
import { onRequestPost as hotPost } from '../../functions/api/hotmart.js';
instalar();
const manda = (de, msg) => mandaBase(wpost, de, msg);
const A = '5561999000001', N = '5561988887777', ADM = '5561982254407';
const ok = (c, msg) => { if (!c) { console.log('❌ FALHOU: ' + msg); process.exitCode = 1; } else console.log('✅ ' + msg); };
const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const dia = n => { const d = new Date(hoje + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const lanc = (tipo, extra) => db.wa_lancamentos.push(Object.assign({ id: crypto.randomUUID(), telefone: A, tipo, valor: 10, criado_em: new Date().toISOString(), pago: false, sem_data: false }, extra));

// ---------- dados do cliente A
let r = await manda(A, 'oi');
lanc('conta', { descricao: 'Luz', valor: 180, data: dia(-2) });
lanc('conta', { descricao: 'Aluguel', valor: 900, data: dia(3) });
lanc('conta', { descricao: 'Internet', valor: 99.9, data: dia(9) });
lanc('conta', { descricao: 'Fornecedor', valor: 320, sem_data: true });
lanc('conta', { descricao: 'Água', valor: 75, data: dia(0), pago: true });
lanc('venda', { nome: 'Pedro', valor: 40, data: dia(-1), forma: 'pix' });
storage[A + '/' + db.wa_lancamentos[0].id + '.pdf'] = { mime: 'application/pdf', n: 10 };
await manda(A, 'meu negócio é barbearia do zé');

console.log('\n== 1. contas da semana');
r = await manda(A, 'contas da semana'); console.log(r);
ok(/Vencidas/.test(r) && /Esta semana/.test(r) && /Aluguel/.test(r) && /Sem data/.test(r), 'visão semanal no robô');
r = await manda(A, 'planilha de contas'); console.log(r.split('\n').slice(-1)[0]);
const docUrl = (r.match(/\[DOC \S+ (\S+)\]/) || [])[1];
ok(docUrl && docUrl.includes('/api/planilha?t='), 'robô manda a planilha como documento');
let res = await planilhaGet({ request: new Request(docUrl), env });
const xlsx = Buffer.from(await res.arrayBuffer()); fs.writeFileSync('/tmp/contas.xlsx', xlsx);
ok(res.status === 200 && xlsx.slice(0, 2).toString() === 'PK', 'planilha de contas baixa (.xlsx)');
r = await manda(A, btn('contas')); ok(/Esta semana/.test(r) && /quitar:/.test(r), 'botão Contas da semana com visão semanal e marcar paga');

console.log('\n== 2. cancelar links');
r = await manda(A, 'relatório');
const tk = decodeURIComponent((r.match(/#t=([^\]\s]+)/) || [])[1] || '');
res = await painelGet({ request: new Request('https://micronocontrole.com/api/painel?t=' + encodeURIComponent(tk)), env }); let j = await res.json();
ok(j.ok && Array.isArray(j.conferencias), 'painel abre e traz conferências');
r = await manda(A, 'cancelar meus links'); console.log(r);
res = await painelGet({ request: new Request('https://micronocontrole.com/api/painel?t=' + encodeURIComponent(tk)), env });
ok(res.status === 401, 'link antigo do painel parou de valer');
res = await planilhaGet({ request: new Request(docUrl), env }); ok(res.status === 401, 'link antigo da planilha parou de valer');
r = await manda(A, 'relatório'); const tk2 = decodeURIComponent((r.match(/#t=([^\]\s]+)/) || [])[1] || '');
res = await painelGet({ request: new Request('https://micronocontrole.com/api/painel?t=' + encodeURIComponent(tk2)), env }); ok((await res.json()).ok, 'link novo funciona');

console.log('\n== 3. extrato e conferência guardada');
const mesAtual = hoje.slice(0, 7), d1 = hoje.slice(0, 8) + '01', ymd = s => s.replace(/-/g, '');
const OFX = `OFXHEADER:100\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>${ymd(d1)}<TRNAMT>-180.00<MEMO>PAGTO CONTA ENERGIA</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>${ymd(d1)}<TRNAMT>-12.90<MEMO>TARIFA CESTA DE SERVICOS</STMTTRN>
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>${ymd(d1)}<TRNAMT>300.00<MEMO>PIX RECEBIDO MARIA</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>${ymd(d1)}<TRNAMT>-50.00<MEMO>PIX ENVIADO JOAO</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
midias.ofx = [Buffer.from(OFX), 'application/octet-stream'];
r = await manda(A, { type: 'document', document: { id: 'ofx', mime_type: 'application/octet-stream', filename: 'extrato.ofx' } }); console.log(r);
const conc = db.wa_mensagens.find(x => x.id.startsWith('conciliacao:' + A));
ok(conc && JSON.parse(conc.telefone).movimentos.length === 4, 'conferência guardada com os movimentos');
const pend = db.wa_pendentes.slice(-1)[0];
r = await manda(A, btn('extok:' + pend.id)); console.log(r);
ok(JSON.parse(db.wa_mensagens.find(x => x.id === conc.id).telefone).aplicado === 'tudo', 'conferência marcada como aplicada');
const mesNome = ['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'][+mesAtual.slice(5) - 1];
r = await manda(A, 'conciliação de ' + mesNome); console.log(r);
ok(/Conferência do banco/.test(r) && /\[DOC conferencia-banco-/.test(r), 'conferência do mês no robô com planilha');
const docC = (r.match(/\[DOC \S+ (\S+)\]/) || [])[1];
res = await planilhaGet({ request: new Request(docC), env }); fs.writeFileSync('/tmp/conf.xlsx', Buffer.from(await res.arrayBuffer()));
ok(res.status === 200, 'planilha da conferência baixa');
r = await manda(A, 'conferência de março'); console.log(r); ok(/Não tenho conferência de março/.test(r), 'mês sem conferência explica');

console.log('\n== 4. cardápio: limite de pedidos');
r = await manda(A, 'cardápio:\nX-burguer 25\nCoca 6');
const slug = db.wa_mensagens.find(x => x.id === 'cardslug:' + A).telefone;
let st = [];
for (let i = 0; i < 7; i++) {
  const resp = await cardPost({ request: new Request('https://x/api/cardapio', { method: 'POST', headers: { 'cf-connecting-ip': '1.2.3.4', 'content-type': 'application/json' }, body: JSON.stringify({ n: slug, mesa: '3', itens: [{ i: 0, q: 1 }] }) }), env });
  st.push(resp.status);
}
console.log(st.join(' ')); ok(st.slice(0, 6).every(s => s === 200) && st[6] === 429, '7º pedido do mesmo aparelho em 15 min é barrado');
const outro = await cardPost({ request: new Request('https://x/api/cardapio', { method: 'POST', headers: { 'cf-connecting-ip': '5.6.7.8' }, body: JSON.stringify({ n: slug, mesa: '4', itens: [{ i: 1, q: 2 }] }) }), env });
ok(outro.status === 200, 'outro aparelho continua pedindo');
db.negocios.push({ id: crypto.randomUUID(), robo_tel: A, nome: 'Barbearia do Zé', slug: 'barbearia-do-ze' });

console.log('\n== 5. troca de número');
r = await manda(N, 'oi');
r = await manda(N, 'troquei de número, o antigo era 61 99900-0001'); console.log(r);
ok(/Recebi!/.test(r) && r.includes('→ ' + ADM) && /mover 5561999000001 5561988887777/.test(r), 'pedido vai para o atendente com o comando pronto');
r = await manda(ADM, 'mover 61 99900-0001 61 98888-7777'); console.log(r);
ok(/mover:5561999000001:5561988887777/.test(r), 'admin vê o resumo e o botão');
r = await manda(A, btn('mover:5561999000001:5561988887777')); ok(!/Movido/.test(r), 'cliente comum não consegue usar o botão de mover');
r = await manda(ADM, btn('mover:5561999000001:5561988887777')); console.log(r);
ok(db.wa_lancamentos.every(l => l.telefone === N), 'lançamentos foram para o número novo');
ok(Object.keys(storage).some(k => k.startsWith(N + '/')) && !Object.keys(storage).some(k => k.startsWith(A + '/') && !k.includes('/tmp/')), 'comprovantes foram para o número novo');
ok(db.wa_mensagens.some(x => x.id === 'perfil:' + N) && !db.wa_mensagens.some(x => x.id === 'perfil:' + A), 'perfil foi junto');
ok(JSON.parse(db.wa_mensagens.find(x => x.id === 'cardapio:' + slug).telefone).tel === N, 'cardápio aponta para o número novo');
ok(db.wa_mensagens.some(x => x.id.startsWith('conciliacao:' + N)) && db.wa_mensagens.filter(x => x.id.startsWith('pedido:' + N)).length === 7, 'conferências e pedidos foram juntos');
ok(db.negocios[0].robo_tel === N, 'agenda foi junto');
ok(!db.wa_clientes.some(c => c.telefone === A) && db.wa_mensagens.find(x => x.id === 'migrou:' + A).telefone === N, 'cadastro antigo saiu e ficou o apelido para a Hotmart');
r = await manda(N, 'resumo'); ok(/Vendas|vendas|Resumo|resumo/.test(r), 'número novo já vê os dados');
const pedTk = await (await import('../../functions/api/whatsapp.js')).linkPessoal(env, N, 'pedidos', 30);
res = await pedidosGet({ request: new Request('https://x/api/pedidos?t=' + encodeURIComponent(pedTk)), env }); j = await res.json();
ok(j.ok && j.pedidos.length === 7, 'painel de pedidos do número novo mostra os pedidos');

console.log('\n== 6. Hotmart depois da troca');
const hp = body => hotPost({ request: new Request('https://x/api/hotmart', { method: 'POST', headers: { 'x-hotmart-hottok': 'hot' }, body: JSON.stringify(body) }), env });
await hp({ event: 'PURCHASE_APPROVED', data: { buyer: { email: 'ze@ex.com', checkout_phone: '61999000001' }, purchase: { transaction: 'T1' } } });
ok(db.wa_clientes.find(c => c.telefone === N).plano === 'ativo' && !db.wa_clientes.some(c => c.telefone === A), 'renovação com o número antigo ativa o número novo');
r = await manda('5561977776666', 'oi'); r = await manda('5561977776666', 'ativar ze@ex.com'); console.log(r);
ok(/já está ligada a outro número/.test(r), 'e-mail de compra não libera outro número quando o do checkout já usa o robô');
r = await manda(N, 'ativar ze@ex.com'); console.log(r); ok(/ativada/.test(r), 'dono (número novo) ativa pelo e-mail');
r = await manda('5561977776666', 'ativar ze@ex.com'); ok(/já está ligada a outro número/.test(r), 'segunda tentativa continua barrada');
await hp({ event: 'PURCHASE_APPROVED', data: { buyer: { email: 'ana@ex.com', checkout_phone: '11 3333-4444' }, purchase: { transaction: 'T2' } } });
r = await manda('5561977776666', 'ativar ana@ex.com'); ok(/ativada/.test(r), 'quem pagou com outro telefone ativa pelo e-mail');
r = await manda('5561966665555', 'oi'); r = await manda('5561966665555', 'ativar ana@ex.com'); ok(/já está ligada/.test(r), 'mas só um número por compra');

console.log('\n== 7. número reciclado');
db.wa_mensagens.find(x => x.id === 'visto:' + N).telefone = JSON.stringify({ dia: dia(-120) });
r = await manda(N, 'oi'); console.log(r); ok(/3 meses/.test(r) && /trava:novo/.test(r), 'número parado há 120 dias pede confirmação');
const antesResumo = enviados.length;
r = await manda(N, 'resumo'); ok(!/Vendas recebidas|Sobrou/.test(r) && /não confere/.test(r), 'não mostra dados antes de confirmar');
r = await manda(N, 'Barbearia do Zé'); console.log(r); ok(/Confirmado/.test(r), 'nome certo libera');
r = await manda(N, 'resumo'); ok(!/3 meses/.test(r), 'depois de liberado segue normal');
// sou novo
db.wa_mensagens.find(x => x.id === 'visto:' + N).telefone = JSON.stringify({ dia: dia(-200) });
r = await manda(N, 'oi'); r = await manda(N, btn('trava:novo')); console.log(r);
ok(/Comecei do zero/.test(r) && !db.wa_lancamentos.some(l => l.telefone === N) && db.wa_lancamentos.every(l => l.telefone === '0' + N), 'Sou novo: dados antigos arquivados, começa do zero');
ok(db.wa_clientes.find(c => c.telefone === N).plano === 'teste', 'novo dono começa no teste grátis');
r = await manda(N, 'resumo'); ok(!/3 meses/.test(r), 'novo dono usa normalmente');
console.log('\nEnviados no total:', enviados.length);
