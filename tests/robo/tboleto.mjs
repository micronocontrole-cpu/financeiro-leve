import { lerBoleto, acharBoleto, vencimentoNoTexto, beneficiarioNoTexto, nomeDoBoleto, vencimentoPorFator } from '../../lib/boleto.js';
const ex = ['07790.00116 12064.449908 08159.365561 7 90020000015130', '846700000005 573200481018 150820204176 494672890166', '42297.11504 00001.954411 60020.034520 2 68610000054659', '23793.38128 60082.677139 66003.996703 2 85750000016790'];
for (const e of ex) { const b = lerBoleto(e, '2026-12-04'); console.log(e, '->', b ? { tipo: b.tipo, banco: b.bancoNome, seg: b.segmentoNome, valor: b.valor, venc: b.vencimento } : 'INVÁLIDO'); }
// erro de 1 dígito deve ser recusado
console.log('1 dígito trocado:', lerBoleto('07790.00116 12064.449908 08159.365561 7 90020000015131'));
console.log('fatores:', vencimentoPorFator(1000, '2026-12-04'), vencimentoPorFator(1650, '2026-12-04'), vencimentoPorFator(9002, '2024-01-01'));
const txt = 'BANCO INTER\nBeneficiário: ACME DISTRIBUIDORA LTDA CNPJ 00.000.000/0001-00\nVencimento: 10/12/2026\nLinha: 07790.00116 12064.449908 08159.365561 7 90020000015130 Valor 151,30';
const b = acharBoleto(txt, '2026-12-04'); console.log('no texto:', !!b, b && b.valor, vencimentoNoTexto(txt), '|' + beneficiarioNoTexto(txt) + '|', nomeDoBoleto(b, beneficiarioNoTexto(txt)));
