// Roda todos os testes do robô do WhatsApp, do painel, da Hotmart e das ferramentas.
// Uso, da raiz do repositório: node tests/robo/rodar.mjs   (ou só alguns: node tests/robo/rodar.mjs hotmart resumo)
// Tudo roda sem rede, com dados de exemplo (mock do Supabase e da Meta em mock.mjs), no fuso UTC como na Cloudflare.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const pasta = path.dirname(fileURLToPath(import.meta.url)), raiz = path.join(pasta, '..', '..');
const so = process.argv.slice(2);
const arqs = fs.readdirSync(pasta).filter(f => /^t.*\.mjs$/.test(f) && (!so.length || so.some(x => f.includes(x)))).sort();
const falhas = []; const t00 = Date.now();
for (const f of arqs) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join(pasta, f)], { cwd: raiz, encoding: 'utf8', timeout: 180000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, TZ: 'UTC' } });
  const saida = (r.stdout || '') + (r.stderr || '');
  const nF = (saida.match(/❌ FALHOU/g) || []).length, ok = r.status === 0 && nF === 0;
  console.log((ok ? '✅ ' : '❌ ') + f.padEnd(16) + (nF ? nF + ' falha(s) ' : '') + '(' + (Date.now() - t0) + ' ms)');
  if (!ok) { falhas.push(f); console.log(saida.split('\n').filter(l => /FALHOU|Error|^\s+at /.test(l)).slice(0, 15).join('\n')); }
}
console.log('\n' + (falhas.length ? '❌ ' + falhas.length + ' de ' + arqs.length + ' arquivos com falha: ' + falhas.join(', ') : '✅ ' + arqs.length + ' arquivos de teste passaram') + ' em ' + Math.round((Date.now() - t00) / 1000) + ' s');
process.exit(falhas.length ? 1 : 0);
