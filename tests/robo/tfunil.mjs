// Comando "funil" do admin: só contagens, sem dados de cliente
import { db, instalar, manda as mb, env } from './mock.mjs';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
import { textoFunil } from '../../lib/funil.js';
instalar({ outro: (u) => { throw new Error('fetch ' + u); } });
const ok = (c, msg) => { if (!c) { console.log('❌ FALHOU: ' + msg); process.exitCode = 1; } else console.log('✅ ' + msg); };
const T = Date.parse('2026-12-20T12:00:00Z'), d = k => new Date(T - k * 864e5).toISOString();
const cl = [{ plano: 'teste', criado_em: d(1) }, { plano: 'teste', criado_em: d(5.5) }, { plano: 'teste', criado_em: d(10) }, { plano: 'ativo', criado_em: d(12) },
  { plano: 'cortesia', criado_em: d(3) }, { plano: 'cancelado', criado_em: d(40) }, { plano: 'atrasado', criado_em: d(20) }];
const des = [JSON.stringify({ dia: 1, data: '2026-12-19' }), JSON.stringify({ dia: 4, data: '2026-12-18' }), JSON.stringify({ dia: 7, data: '2026-12-15' }), 'lixo'];
const co = [JSON.stringify({ plano: 'ativo', status: 'PURCHASE_APPROVED', quando: d(2) }), JSON.stringify({ plano: 'cancelado', status: 'PURCHASE_REFUNDED', quando: d(4) }),
  JSON.stringify({ plano: 'cancelado', status: 'PURCHASE_EXPIRED', quando: d(4) }), JSON.stringify({ plano: 'ativo', status: 'PURCHASE_APPROVED', quando: d(60) })];
const t = textoFunil(cl, des, co, T); console.log(t);
ok(/3 em 7 dias, 6 em 30 dias/.test(t), 'números novos em 7 e 30 dias');
ok(/No teste agora: 2 \(1 vencendo/.test(t) && /Teste vencido sem assinar: 1/.test(t), 'teste em andamento, vencendo e vencido');
ok(/3 começaram, 2 chegaram ao dia 3, 1 ao dia 7/.test(t), 'desafio por dia (ignora linha inválida)');
ok(/1 ativos, 1 atrasados, 1 cancelados/.test(t) && /Cortesia: 1/.test(t), 'planos');
ok(/1 compras ativas, 1 cancelamentos ou reembolsos/.test(t), 'Hotmart: só 30 dias e não conta Pix vencido como cancelamento');
ok(/assinaram: 2 de 6 \(33,3%\)/.test(t), 'conversão dos números novos');
ok(!/\d{10,}/.test(t), 'sem telefone no texto');
// pelo robô: só o admin
const ADM = '55' + env.ADMIN_WHATSAPP.replace(/^(\d{2})(\d{8})$/, '$19$2');
let r = await mb(wpost, '5561999112233', 'funil'); ok(!/Funil do Micro/.test(r), 'cliente comum não vê o funil');
r = await mb(wpost, ADM, 'funil'); console.log(r); ok(/Funil do Micro no Controle/.test(r), 'admin vê o funil');
