// Boas-vindas por tipo de negócio (cards do site) e "ficou devendo" virando fiado
import { instalar, manda as mb, db } from './mock.mjs';
import { onRequestPost as wpost } from '../../functions/api/whatsapp.js';
import { nichoDe, interpretar } from '../../lib/robo.js';
instalar();
const manda = (de, m) => mb(wpost, de, m);
const ok = (c, msg) => { if (!c) { console.log('❌ FALHOU: ' + msg); process.exitCode = 1; } else console.log('✅ ' + msg); };
const casos = {
  'Oi, tenho um mercadinho e quero testar o Micro no Controle': 'fiado',
  'Oi, tenho um salão e quero testar o Micro no Controle': 'agenda',
  'Oi, sou manicure e quero testar': 'agenda',
  'Oi, tenho uma lanchonete e quero testar o Micro no Controle': 'cardapio',
  'Oi, tenho uma loja e quero testar o Micro no Controle': 'loja',
  'Oi, sou prestador de serviço e quero testar o Micro no Controle': 'servico',
  'Oi, quero mais avaliações no Google e quero testar o Micro no Controle': 'avaliacao',
  'Oi, quero testar o Micro no Controle': '',
  'vendi 30 no bar': '',
  'tenho que pagar a barbearia 40': ''
};
for (const [f, n] of Object.entries(casos)) ok(nichoDe(f) === n, '"' + f + '" → ' + (n || 'nenhum'));
const v = interpretar('a Lúcia ficou devendo 180 do conserto', '2026-12-20', [])[0];
ok(v.tipo === 'venda' && v.forma === 'fiado' && v.nome === 'Lúcia' && v.valor === 180, '"ficou devendo" vira venda fiado');
const p = interpretar('a Maria pagou 20 do que tava devendo', '2026-12-20', [])[0];
ok(p.tipo === 'receb', '"pagou ... devendo" continua pagamento');
const T = '5561990000555';
const r = await manda(T, 'Oi, tenho um mercadinho e quero testar o Micro no Controle');
ok(/caderno do fiado/.test(r) && /o Zé levou 30 fiado/.test(r) && /fiado/.test(r), 'mercadinho recebe o teste do caderno do fiado');
const perf = db.wa_mensagens.find(m => m.id === 'perfil:' + T);
ok(perf && JSON.parse(perf.telefone).nicho === 'fiado', 'nicho guardado no perfil');
const r2 = await manda(T, 'Oi, quero testar o Micro no Controle');
ok(/braço direito/.test(r2), 'sem nicho: menu de sempre');
