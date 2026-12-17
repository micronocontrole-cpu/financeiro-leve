/* Micro no Controle — caderno do fiado: saldo de um cliente, apelidos e data combinada.
   Apelidos ficam no perfil (perfil.apelidos = { "ze": "José da Silva" }) e a data combinada em perfil.prazos = { "jose da silva": "2026-12-20" }.
   O que o robô e a tela de balcão gravam é sempre o nome completo, para o saldo não se dividir em dois. */

export function chave(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
function brl(v) { return 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function dm(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : ''; }
function ehFiado(l) { return !!l.nome && ((l.tipo === 'venda' && l.forma === 'fiado') || l.tipo === 'receb'); }

function nomeDoApelido(v) { return v && typeof v === 'object' ? v.n : v; }
export function resolverNome(nome, apelidos) {
  const k = chave(nome);
  return (apelidos && k && nomeDoApelido(apelidos[k])) || nome;
}

/* Todos os clientes que já tiveram fiado, com saldo, início da dívida e último pagamento */
export function clientesFiado(lanc, apelidos) {
  const por = {};
  (lanc || []).forEach(function (l) {
    if (!ehFiado(l)) return;
    const nome = resolverNome(l.nome, apelidos), k = chave(nome);
    if (!por[k]) por[k] = { nome: nome, deve: 0, movs: [] };
    const p = por[k], v = Number(l.valor) || 0;
    p.deve += l.tipo === 'receb' ? -v : v;
    p.movs.push({ id: l.id, data: l.data || String(l.criado_em || '').slice(0, 10), tipo: l.tipo === 'receb' ? 'pagou' : 'comprou', valor: v, descricao: l.descricao || '' });
  });
  return Object.values(por).map(function (p) {
    p.deve = Math.round(p.deve * 100) / 100;
    p.movs.sort(function (a, b) { return (b.data || '').localeCompare(a.data || ''); });
    return p;
  }).sort(function (a, b) { return b.deve - a.deve || a.nome.localeCompare(b.nome); });
}

/* Acha o cliente pelo que o dono falou: apelido, nome exato, começo do nome ou uma palavra do nome */
export function acharCliente(falado, lanc, apelidos) {
  const lista = clientesFiado(lanc, apelidos), k = chave(falado);
  if (!k) return { nenhum: true };
  if (apelidos && apelidos[k]) { const n = nomeDoApelido(apelidos[k]), c = lista.find(function (p) { return chave(p.nome) === chave(n); }); return c ? { cliente: c } : { nenhum: true, nome: n }; }
  const exato = lista.filter(function (p) { return chave(p.nome) === k; });
  if (exato.length) return { cliente: exato[0] };
  const comeca = lista.filter(function (p) { return chave(p.nome).indexOf(k) === 0; });
  if (comeca.length === 1) return { cliente: comeca[0] };
  const palavra = lista.filter(function (p) { return (' ' + chave(p.nome) + ' ').indexOf(' ' + k + ' ') >= 0; });
  const achados = comeca.length ? comeca : palavra;
  if (achados.length === 1) return { cliente: achados[0] };
  if (achados.length > 1) return { varios: achados.slice(0, 10) };
  return { nenhum: true };
}

const NAO_NOME = /^(estao|estão|tao|tão|eles|elas|voces|vocês|vcs|me|ta|tá|esta|está|clientes|todos|todo mundo|o pessoal|pessoal|a galera|galera|cada um|cada cliente|ainda|eu|ele|ela|quem)$/i;
const ARTIGO = '(?:o |a |os |as |do |da |dos |das |de |seu |sua |dona |seu |sr\\.? |sra\\.? )?';
/* "quanto o Zé deve?", "quanto a Maria me deve", "conta do Zé", "saldo da Dona Cida", "fiado do João", "o Zé deve quanto?" */
export function pedidoSaldo(fala) {
  const t = String(fala || '').trim().replace(/[?!.]+$/, '');
  let m = t.match(new RegExp('^quanto\\s+' + ARTIGO + '([^\\d]{2,40}?)\\s+(?:me\\s+|ainda\\s+|ta\\s+|tá\\s+|está\\s+)?(?:deve|devendo|me deve|ta me devendo|tá me devendo|está me devendo)$', 'i'));
  if (m && !NAO_NOME.test(m[1].trim())) return m[1].trim();
  m = t.match(new RegExp('^(?:a\\s+)?(?:conta|saldo|fiado|caderneta|ficha)\\s+(?:d[oa]s?|de)\\s+' + '(?:dona |seu |sr\\.? |sra\\.? )?' + '([^\\d]{2,40})$', 'i'));
  if (m && !/^(mes|semana|hoje|ano|luz|agua|gas|internet|telefone|aluguel|banco|caixa|pix|cartao|maquininha|dia|fornecedor|mes passado|semana passada)$/.test(chave(m[1])) && !NAO_NOME.test(m[1].trim())) return m[1].trim();
  m = t.match(new RegExp('^' + ARTIGO + '([^\\d]{2,40}?)\\s+(?:me\\s+)?deve\\s+quanto$', 'i'));
  if (m && !NAO_NOME.test(m[1].trim())) return m[1].trim();
  return '';
}

/* "Zé = José da Silva", "apelido: Zé = José da Silva", "apelido do José da Silva é Zé" */
export function pedidoApelido(fala) {
  const t = String(fala || '').trim().replace(/[.!]+$/, '');
  let m = t.match(/^(?:apelido\s*:?\s*)?([^=\d:]{2,30}?)\s*=\s*([^=\d:]{2,60})$/i);
  if (m) return { a: m[1].trim(), b: m[2].trim() };
  m = t.match(/^(?:o\s+)?apelido\s+d[oa]\s+(.{2,60}?)\s+(?:é|e|eh)\s+(.{2,30})$/i);
  if (m) return { a: m[2].trim(), b: m[1].trim() };
  return null;
}

/* Decide qual lado é o apelido: o nome completo é o que já existe no caderno (ou o mais comprido) */
export function separarApelido(p) {
  const pal = function (x) { return x.trim().split(/\s+/).length; };
  if (pal(p.a) !== pal(p.b)) return pal(p.a) < pal(p.b) ? { apelido: p.a, nome: p.b } : { apelido: p.b, nome: p.a };
  return p.b.length < p.a.length ? { apelido: p.b, nome: p.a } : { apelido: p.a, nome: p.b };
}

export function apelidoDe(nome, apelidos) {
  const k = chave(nome);
  const a = Object.keys(apelidos || {}).filter(function (x) { return chave(nomeDoApelido(apelidos[x])) === k; })[0];
  if (!a) return '';
  return (apelidos[a] && typeof apelidos[a] === 'object' && apelidos[a].a) || a;
}

export function textoSaldo(c, hojeIso, prazo, apelido) {
  const cab = '📒 *' + c.nome + '*' + (apelido ? ' (' + apelido + ')' : '');
  const linhas = c.movs.slice(0, 6).map(function (m) { return '• ' + dm(m.data) + ' ' + (m.tipo === 'pagou' ? 'pagou ' : 'comprou ') + brl(m.valor) + (m.descricao ? ' · ' + m.descricao : ''); });
  let situacao;
  if (c.deve > 0.009) situacao = 'Deve ' + brl(c.deve);
  else if (c.deve < -0.009) situacao = 'Tem ' + brl(-c.deve) + ' de crédito com você';
  else situacao = 'Está quite 🙌';
  let combinado = '';
  if (prazo && c.deve > 0.009) combinado = '\n📅 Combinado pagar até ' + dm(prazo) + (hojeIso && prazo < hojeIso ? ' (já passou)' : '');
  return cab + '\n' + situacao + combinado + '\n\n' + (linhas.length ? 'Últimos movimentos:\n' + linhas.join('\n') : '') +
    (c.movs.length > 6 ? '\n(e mais ' + (c.movs.length - 6) + ' antes)' : '') +
    '\n\nPagou agora? Mande *' + (apelido || c.nome.split(' ')[0]) + ' pagou 20*.';
}
