import fs from 'node:fs'; import crypto from 'node:crypto';
import { db, instalar, env, manda as mb } from './mock.mjs';
import { onRequestPost as wpost, linkPessoal } from '../../functions/api/whatsapp.js';
import { onRequestGet as plan } from '../../functions/api/planilha.js';
instalar();
const ok = (c, msg) => { if (!c) { console.log('❌ FALHOU: ' + msg); process.exitCode = 1; } else console.log('✅ ' + msg); };
const A = '5561999000001';
let r = await mb(wpost, A, 'curso'); ok(/Desafio 7 dias/.test(r) && !/cursos\/power-bi/.test(r), '"curso" agora leva ao desafio (Power BI fora do ar por enquanto)');
r = await mb(wpost, A, 'power bi'); ok(/Dia 1 de 7/.test(r), '"power bi" também');
db.wa_lancamentos.push({ id: crypto.randomUUID(), telefone: A, tipo: 'venda', valor: 50, forma: 'fiado', nome: 'Maria', data: '2026-12-01', criado_em: new Date().toISOString() },
  { id: crypto.randomUUID(), telefone: A, tipo: 'receb', valor: 20, nome: 'Maria', data: '2026-12-03', criado_em: new Date().toISOString() });
const t = await linkPessoal(env, A, 'painel', 30);
const res = await plan({ request: new Request('https://x/api/planilha?t=' + encodeURIComponent(t) + '&tipo=powerbi'), env });
fs.writeFileSync('/tmp/meus.xlsx', Buffer.from(await res.arrayBuffer())); ok(res.status === 200, 'dados para o Power BI baixam');
