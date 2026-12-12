import crypto from 'node:crypto';
import { db, enviados, instalar, env, manda as mb, fmt } from './mock.mjs';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
import { onRequestPost as lemb } from '../../functions/api/lembretes.js';
instalar();
const ok = (c, msg) => { if (!c) { console.log('❌ FALHOU: ' + msg); process.exitCode = 1; } else console.log('✅ ' + msg); };
const hoje = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const dia = n => { const d = new Date(hoje + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const A = '5561999000001', B = '5561988887777', C = '5561977776666', D = '5561966665555';
const velho = new Date(Date.now() - 3 * 864e5).toISOString();
db.wa_clientes.push({ telefone: A, plano: 'ativo', criado_em: velho }, { telefone: B, plano: 'ativo', criado_em: velho }, { telefone: C, plano: 'cancelado', criado_em: velho }, { telefone: D, plano: 'teste', criado_em: velho });
const L = (tel, extra) => db.wa_lancamentos.push(Object.assign({ id: crypto.randomUUID(), telefone: tel, tipo: 'conta', valor: 100, pago: false, sem_data: false, criado_em: velho }, extra));
L(A, { descricao: 'Luz', valor: 180, data: dia(-1) }); L(A, { descricao: 'Aluguel', valor: 900, data: dia(0) }); L(A, { descricao: 'Internet', valor: 99.9, data: dia(10) });
L(B, { descricao: 'Água', valor: 75, data: dia(1) });
L(C, { descricao: 'Gás', valor: 120, data: dia(0) });
// A falou com o robô há 2 h (janela aberta); B não fala há dias (fora da janela)
db.wa_mensagens.push({ id: 'wamid.x1', telefone: A, criado_em: new Date(Date.now() - 2 * 3600e3).toISOString() });
// D tem agenda com 2 horários hoje e nenhuma conta
const neg = crypto.randomUUID(); db.negocios.push({ id: neg, robo_tel: D, nome: 'Salão da Bia' });
db.wa_mensagens.push({ id: 'wamid.x2', telefone: D, criado_em: new Date(Date.now() - 3600e3).toISOString() });
db.horarios.push({ negocio: neg, periodo: '["' + hoje + ' 12:00:00+00","' + hoje + ' 12:30:00+00")', status: 'confirmado', cliente_nome: 'Carla', servico_nome: 'Escova' },
  { negocio: neg, periodo: '["' + hoje + ' 17:00:00+00","' + hoje + ' 18:00:00+00")', status: 'pendente', cliente_nome: 'Duda', servico_nome: 'Unha' });
const chama = (chave) => lemb({ request: new Request('https://x/api/lembretes', { method: 'POST', headers: chave ? { 'x-chave': chave } : {} }), env });
let r = await chama('qualquer'); ok(r.status === 401, 'sem chave configurada: recusa');
const chave = 'a'.repeat(64); db.wa_mensagens.push({ id: 'config:cron_chave', telefone: chave, criado_em: '2099-01-01' });
r = await chama('errada'); ok(r.status === 401, 'chave errada: recusa');
r = await chama(chave); const j = await r.json(); console.log(j);
for (const e of enviados) console.log('→ ' + e.to + ': ' + (e.type === 'template' ? '[MODELO ' + e.template.name + '] ' + e.template.components[0].parameters.map(p => p.text).join(' | ') : fmt(e)));
ok(enviados.some(e => e.to === A && e.type === 'interactive' && /Luz/.test(e.interactive.body.text)), 'A (janela aberta): resumo do dia com as contas e botões');
ok(enviados.some(e => e.to === B && e.type === 'template' && e.template.name === 'resumo_contas'), 'B (fora da janela): modelo aprovado resumo_contas');
ok(!enviados.some(e => e.to === C), 'C (cancelado): não recebe');
ok(enviados.some(e => e.to === D && /Hoje: 2 horários/.test(fmt(e))), 'D (agenda): recebe os horários de hoje');
const antes = enviados.length; r = await (await chama(chave)).json(); ok(enviados.length === antes && r.enviados === 0, 'segunda chamada no mesmo dia não repete');
// cliente que já falou hoje antes das 8h e recebeu o resumo não recebe de novo
ok(db.wa_mensagens.filter(x => x.id.startsWith('uso:total')).length === 1, 'mensagens contadas no uso');
