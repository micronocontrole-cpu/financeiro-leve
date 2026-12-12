import { acharBoleto, lerBoletoTolerante } from '../../lib/boleto.js';
import { lerDocumento } from '../../lib/documento.js';
const H = '2026-12-04';
const lidoReal = '\n999-9 99991.23459 67890.123457 67890.123457 6 166600000018745\nDISTRIBUIDORA EXEMPLO LTDA 20/12/2026 R$ 187,45\nVencimento 20/12/2026';
const b = acharBoleto(lidoReal, H); console.log('texto do OCR real →', b && [b.valor, b.vencimento, b.corrigido]);
console.log('linha certa →', lerBoletoTolerante('99991.23459 67890.123457 67890.123457 6 16660000018745', H)?.valor);
console.log('número qualquer longo →', acharBoleto('pedido 1234567890123456789012345678901234567890123456789 tel 61999999999', H));
// fluxo completo com a resposta real do modelo
const env = { AI: { toMarkdown: async () => [{ data: '' }], run: async () => ({ response: '{"tipo":"boleto","linha_digitavel":"99991.23459 67890.123457 67890.123457 6 166600000018745","vencimento":"20/12/2026","valor":"R$ 187,45","beneficiario":"DISTRIBUIDORA EXEMPLO LTDA"}' }) } };
const r = await lerDocumento(env, new ArrayBuffer(10), 'image/jpeg', 'f.jpg', H); console.log('fluxo →', r.itens.map(i => [i.desc, i.valor, i.data]), 'conferido', r.conferido, r.aviso);
// OCR com 2 dígitos errados: não pode inventar, usa valor lido com aviso
env.AI.run = async () => ({ response: '{"tipo":"boleto","linha_digitavel":"99991.23459 67890.123457 67890.123457 6 166600000018799","vencimento":"20/12/2026","valor":"187,45","beneficiario":"X"}' });
const r2 = await lerDocumento(env, new ArrayBuffer(10), 'image/jpeg', 'f.jpg', H); console.log('2 erros →', r2.itens.map(i => [i.desc, i.valor, i.data]), 'conferido', r2.conferido, r2.aviso);
