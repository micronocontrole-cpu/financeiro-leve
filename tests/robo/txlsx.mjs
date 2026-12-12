import { planilhaXlsx } from '../../lib/xlsx.js';
import fs from 'node:fs';
const b = planilhaXlsx([{ nome: 'Contas por semana', titulo: 'Contas a pagar — Barbearia do Zé', colunas: [{ titulo: 'Semana', largura: 22 }, { titulo: 'Vencimento', tipo: 'data', largura: 13 }, { titulo: 'Conta', largura: 30 }, { titulo: 'Valor', tipo: 'dinheiro', largura: 14 }, { titulo: 'Situação', largura: 14 }],
  linhas: [['07/12 a 13/12', '2026-12-10', 'Aluguel & <água>', 900, 'em aberto'], ['07/12 a 13/12', '2026-12-12', 'Luz', 180.5, 'paga']], total: 'Valor' },
  { nome: 'Resumo', colunas: [{ titulo: 'Semana' }, { titulo: 'Total', tipo: 'dinheiro' }], linhas: [] }]);
fs.writeFileSync('/tmp/t.xlsx', b); console.log(b.length);
