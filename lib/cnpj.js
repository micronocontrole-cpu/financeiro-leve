/* Micro no Controle — consulta de CNPJ pela BrasilAPI (projeto aberto e grátis: github.com/BrasilAPI/BrasilAPI).
   Aceita o CNPJ numérico e o alfanumérico (12 letras ou números + 2 dígitos, em uso desde julho de 2026).
   Sem dependências: roda na Cloudflare, no navegador e no Node (testes). */

export const BRASILAPI_CNPJ = 'https://brasilapi.com.br/api/cnpj/v1/';

export function limparCnpj(s) { return String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); }

/* Dígitos verificadores: cada caractere vale (código ASCII - 48), pesos de 2 a 9 da direita para a esquerda */
function dv(base) {
  let soma = 0, peso = 2;
  for (let i = base.length - 1; i >= 0; i--) { soma += (base.charCodeAt(i) - 48) * peso; peso = peso === 9 ? 2 : peso + 1; }
  const r = soma % 11;
  return r < 2 ? 0 : 11 - r;
}
export function cnpjValido(s) {
  const c = limparCnpj(s);
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(c) || /^(\d)\1{13}$/.test(c)) return false;
  const d1 = dv(c.slice(0, 12)), d2 = dv(c.slice(0, 12) + d1);
  return c.slice(12) === String(d1) + String(d2);
}
export function formatarCnpj(s) {
  const c = limparCnpj(s);
  return c.length === 14 ? c.slice(0, 2) + '.' + c.slice(2, 5) + '.' + c.slice(5, 8) + '/' + c.slice(8, 12) + '-' + c.slice(12) : c;
}

/* A razão social do MEI costuma terminar com o CPF do dono: não mostramos esse número */
export function semCpf(nome) { return String(nome || '').replace(/^\s*\d{2}\.?\d{3}\.?\d{3}\s+/, '').replace(/[\s.-]*\d{3}\.?\d{3}\.?\d{3}-?\d{2}\s*$/, '').trim(); }

function dataBR(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
}
function titulo(s) {
  return String(s || '').toLowerCase().replace(/(^|[\s(/-])([a-zà-ú])/g, function (x, e, l) { return e + l.toUpperCase(); })
    .replace(/\s(D[aoe]s?|E|Em|Para|Por|Com)\s/g, function (x) { return x.toLowerCase(); });
}

function frase(s) { s = String(s || '').trim().toLowerCase(); return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

/* Só o que interessa ao dono do negócio. Não guarda nem repassa sócios, e-mail, telefone ou endereço. */
export function resumoCnpj(d) {
  d = d || {};
  const situacao = String(d.descricao_situacao_cadastral || '').toUpperCase();
  const mei = d.opcao_pelo_mei === true && !d.data_exclusao_do_mei;
  const nome = semCpf(d.razao_social);
  return {
    cnpj: formatarCnpj(d.cnpj),
    razao: nome,
    fantasia: titulo(d.nome_fantasia || ''),
    situacao: situacao || 'NÃO INFORMADA',
    ativa: situacao === 'ATIVA',
    desdeSituacao: dataBR(d.data_situacao_cadastral),
    mei: mei,
    desdeMei: mei ? dataBR(d.data_opcao_pelo_mei) : '',
    saiuMei: d.data_exclusao_do_mei ? dataBR(d.data_exclusao_do_mei) : '',
    simples: d.opcao_pelo_simples === true && !d.data_exclusao_do_simples,
    atividade: frase(d.cnae_fiscal_descricao),
    cnae: d.cnae_fiscal ? String(d.cnae_fiscal) : '',
    secundarias: (d.cnaes_secundarios || []).filter(function (x) { return x && x.codigo; }).length,
    porte: titulo(d.porte || ''),
    natureza: d.natureza_juridica || '',
    abertura: dataBR(d.data_inicio_atividade),
    cidade: titulo(d.municipio || ''),
    uf: String(d.uf || '').toUpperCase()
  };
}

/* Busca na BrasilAPI. Devolve { ok, dados } ou { ok:false, erro: 'invalido'|'nao-encontrado'|'fora-do-ar' } */
export async function consultarCnpj(cnpj, opcoes) {
  const c = limparCnpj(cnpj);
  if (!cnpjValido(c)) return { ok: false, erro: 'invalido' };
  const f = (opcoes && opcoes.fetch) || fetch;
  try {
    const r = await f(BRASILAPI_CNPJ + c, { headers: { Accept: 'application/json', 'User-Agent': 'MicroNoControle/1.0 (+https://micronocontrole.com)' },
      cf: { cacheTtl: 86400, cacheEverything: true } });
    if (r.status === 404) return { ok: false, erro: 'nao-encontrado' };
    if (r.status === 400) return { ok: false, erro: 'invalido' };
    if (!r.ok) return { ok: false, erro: 'fora-do-ar' };
    return { ok: true, dados: resumoCnpj(await r.json()) };
  } catch (e) { return { ok: false, erro: 'fora-do-ar' }; }
}

/* Texto curto para o WhatsApp */
export function textoCnpj(r) {
  const linhas = ['🏢 *' + (r.fantasia || r.razao || 'Empresa') + '*' + (r.fantasia && r.razao ? '\n' + r.razao : ''), 'CNPJ ' + r.cnpj];
  linhas.push((r.ativa ? '✅' : '⚠️') + ' Situação: ' + r.situacao + (r.desdeSituacao && !r.ativa ? ' desde ' + r.desdeSituacao : ''));
  if (r.mei) linhas.push('🟢 MEI' + (r.desdeMei ? ' desde ' + r.desdeMei : ''));
  else if (r.saiuMei) linhas.push('🔸 Saiu do MEI em ' + r.saiuMei + (r.simples ? ' (está no Simples Nacional)' : ''));
  else if (r.simples) linhas.push('🔸 Simples Nacional (não é MEI)');
  if (r.atividade) linhas.push('🧰 Atividade: ' + r.atividade);
  if (r.cidade) linhas.push('📍 ' + r.cidade + (r.uf ? '/' + r.uf : ''));
  if (r.abertura) linhas.push('📅 Aberto em ' + r.abertura);
  return linhas.join('\n');
}
