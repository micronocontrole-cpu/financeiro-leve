import fs from 'node:fs';
import { lerDocumento, jpegsDoPdf, valorDoTexto } from '../../lib/documento.js';
const A = './assets/teste/';
const pdfEsc = fs.readFileSync(A + 'boleto-escaneado.pdf'), pdfTxt = fs.readFileSync(A + 'boleto-texto.pdf'), jpg = fs.readFileSync(A + 'boleto-exemplo.jpg');
console.log('jpegs no pdf escaneado:', jpegsDoPdf(pdfEsc).map(x => x.length), 'jpg original:', jpg.length);
console.log('valores:', valorDoTexto('R$ 1.234,56'), valorDoTexto('187,45'), valorDoTexto('187.45'), valorDoTexto(''));
const chamadas = [];
const env = { AI: {
  toMarkdown: async (f) => { chamadas.push('toMarkdown ' + f.name); return [{ name: f.name, format: 'markdown', data: f.name.includes('texto') ? 'Beneficiário: DISTRIBUIDORA EXEMPLO LTDA\nVencimento: 20/12/2026\n999-9 99991.23459 67890.123457 67890.123457 6 16660000018745' : '' }]; },
  run: async (m, inp) => { chamadas.push('run ' + m.split('/').pop() + ' img=' + inp.messages[0].content[1].image_url.url.slice(0, 22)); return { response: '```json\n{"tipo":"boleto","linha_digitavel":"99991.23459 67890.123457 67890.123457 6 16660000018745","vencimento":"20/12/2026","valor":"187,45","beneficiario":"DISTRIBUIDORA EXEMPLO LTDA","texto":""}\n```' }; } } };
for (const [nome, b, mime] of [['boleto-texto.pdf', pdfTxt, 'application/pdf'], ['boleto-escaneado.pdf', pdfEsc, 'application/pdf'], ['foto.jpg', jpg, 'image/jpeg']]) {
  chamadas.length = 0;
  const r = await lerDocumento(env, b.buffer.slice(b.byteOffset, b.byteOffset + b.length), mime, nome, '2026-12-04');
  console.log(nome, '→', JSON.stringify(r.itens.map(i => [i.tipo, i.desc, i.valor, i.data])), 'conferido=' + r.conferido, 'aviso=' + r.aviso, '|', chamadas.join(', '));
}
// visão erra 1 dígito: valor vem do campo, com aviso
env.AI.run = async () => ({ response: '{"tipo":"boleto","linha_digitavel":"99991.23459 67890.123457 67890.123457 6 16660000018746","vencimento":"20/12/2026","valor":"187,45","beneficiario":"DISTRIBUIDORA X"}' });
const r2 = await lerDocumento(env, jpg.buffer, 'image/jpeg', 'f.jpg', '2026-12-04'); console.log('linha errada →', JSON.stringify(r2.itens.map(i => [i.tipo, i.desc, i.valor, i.data])), 'aviso=' + r2.aviso);
env.AI.run = async () => { throw new Error('5006: modelo indisponível'); };
const r3 = await lerDocumento(env, jpg.buffer, 'image/jpeg', 'f.jpg', '2026-12-04'); console.log('IA fora →', r3.itens.length, r3.erros);
