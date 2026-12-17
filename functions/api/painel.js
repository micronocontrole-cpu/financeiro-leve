/* Micro no Controle — portal do cliente (página /painel/). O link vem do robô ("relatório"), é assinado (lib/link.js),
   vale 30 dias, não precisa de senha e para de valer com "cancelar meus links".
   GET  ?t=…            → lançamentos, perfil, conferências, cardápio e serviços da agenda
   GET  ?t=…&arquivo=ID → abre o comprovante (link assinado do Storage, 10 minutos)
   POST {t, acao, …}    → editar | apagar | pagar (lançamento) · perfil · cardapio · servicos · fiado · cliente (caderno do fiado)
   Tudo o que muda aqui não gasta mensagem do WhatsApp. */
import { arquivosDe, linkAssinado, apagarArquivos } from '../../lib/arquivos.js';
import { chavePix } from '../../lib/pix.js';
import { slugDoTel, cardapioDoSlug, linkCardapio } from '../../lib/cardapio.js';
import { negocioDe, linkAgenda } from '../../lib/agenda.js';
import { sb, lerPerfil, salvarPerfil, acesso, linkAssinar, hojeSP, linkDoCliente, conferenciasDe, ctxRobo } from './whatsapp.js';
import { resumoConferencia } from '../../lib/semana.js';
import { chave, resolverNome } from '../../lib/caderno.js';

const json = function (o, status) { return new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } }); };
const VENCEU = 'Esse link venceu. Mande "relatório" para o robô no WhatsApp que ele manda um novo.';
const q = encodeURIComponent;

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const tel = await linkDoCliente(env, u.searchParams.get('t') || '', 'painel');
  if (!tel) return json({ ok: false, msg: VENCEU }, 401);
  const enc = q(tel);

  const arquivo = u.searchParams.get('arquivo');
  if (arquivo) {
    if (!/^[0-9a-f-]{36}$/i.test(arquivo)) return json({ ok: false }, 400);
    const a = (await arquivosDe(env, tel))[arquivo];
    const link = a ? await linkAssinado(env, a.caminho, 600) : '';
    return link ? Response.redirect(link, 302) : json({ ok: false, msg: 'Comprovante não encontrado.' }, 404);
  }

  const [cli, lanc, arqs, perfil, confs, slug, neg] = await Promise.all([
    sb(env, 'wa_clientes?telefone=eq.' + enc + '&limit=1').then(function (r) { return (r || [])[0] || {}; }),
    sb(env, 'wa_lancamentos?telefone=eq.' + enc + '&order=data.desc.nullsfirst,criado_em.desc&limit=3000&select=id,tipo,valor,nome,descricao,data,hora,forma,categoria,sem_data,pago,criado_em,origem'),
    arquivosDe(env, tel).catch(function () { return {}; }),
    lerPerfil(env, tel),
    conferenciasDe(env, tel).catch(function () { return []; }),
    slugDoTel(env, ctxRobo, tel),
    negocioDe(env, ctxRobo, tel)
  ]);
  const [card, servicos] = await Promise.all([
    slug ? cardapioDoSlug(env, ctxRobo, slug) : null,
    neg ? sb(env, 'servicos?negocio=eq.' + neg.id + '&ativo=eq.true&order=ordem&select=nome,preco,minutos').catch(function () { return []; }) : null
  ]);
  const a = acesso(cli, env);
  return json({
    ok: true, hoje: hojeSP(),
    negocio: perfil.negocio || cli.nome || '',
    plano: { nome: a.plano, ativo: a.ok, resta: a.resta || 0, assinar: linkAssinar(env) },
    perfil: { negocio: perfil.negocio || '', cidade: perfil.cidade || '', pix: perfil.pix || '', google: perfil.google || '', sinal: perfil.sinal || null },
    fiado: { apelidos: perfil.apelidos || {}, prazos: perfil.prazos || {} },
    cardapio: card ? { link: linkCardapio(slug), fechado: !!card.fechado, itens: (card.itens || []).map(function (i) { return { nome: i.nome, preco: i.preco, cat: i.cat || '' }; }) } : null,
    agenda: neg ? { link: linkAgenda(neg), servicos: servicos || [] } : null,
    lancamentos: (lanc || []).map(function (l) { return Object.assign(l, { arquivo: !!arqs[l.id] }); }),
    conferencias: confs.map(function (c) { return resumoConferencia(c._id, c); })
  });
}

/* ---------- edição pelo portal ---------- */
const TIPOS = ['venda', 'despesa', 'retirada', 'receb', 'conta'];
const FORMAS = ['', 'pix', 'dinheiro', 'cartao', 'credito', 'debito', 'fiado', 'boleto', 'banco'];
function limpo(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max); }
function valor(v) { const n = typeof v === 'number' ? v : parseFloat(String(v || '').replace(/\./g, '').replace(',', '.')); return isFinite(n) && n > 0 && n < 1e7 ? Math.round(n * 100) / 100 : null; }
function dataIso(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !isNaN(Date.parse(v)) ? v : null; }

function camposLancamento(c) {
  const out = {};
  if (c.tipo !== undefined) { if (TIPOS.indexOf(c.tipo) < 0) return { erro: 'Tipo inválido.' }; out.tipo = c.tipo; }
  if (c.valor !== undefined) { const v = valor(c.valor); if (v === null) return { erro: 'Valor inválido.' }; out.valor = v; }
  if (c.data !== undefined) { if (c.data === '' || c.data === null) { out.data = null; out.sem_data = true; } else { const d = dataIso(c.data); if (!d) return { erro: 'Data inválida.' }; out.data = d; out.sem_data = false; } }
  if (c.descricao !== undefined) out.descricao = limpo(c.descricao, 80) || null;
  if (c.nome !== undefined) out.nome = limpo(c.nome, 60) || null;
  if (c.forma !== undefined) { const f = limpo(c.forma, 12).toLowerCase(); if (FORMAS.indexOf(f) < 0) return { erro: 'Forma de pagamento inválida.' }; out.forma = f || null; }
  if (c.pago !== undefined) out.pago = !!c.pago;
  if (out.tipo && out.tipo !== 'conta' && out.sem_data) return { erro: 'Coloque a data.' };
  return out;
}

export async function onRequestPost({ request, env }) {
  if (+(request.headers.get('content-length') || 0) > 60000) return json({ ok: false }, 413);
  let d; try { d = await request.json(); } catch (e) { return json({ ok: false, msg: 'Pedido inválido.' }, 400); }
  const tel = await linkDoCliente(env, d.t || '', 'painel');
  if (!tel) return json({ ok: false, msg: VENCEU }, 401);
  const enc = q(tel), acao = String(d.acao || '');

  if (acao === 'editar' || acao === 'apagar' || acao === 'pagar') {
    if (!/^[0-9a-f-]{36}$/i.test(String(d.id || ''))) return json({ ok: false, msg: 'Lançamento inválido.' }, 400);
    const l = ((await sb(env, 'wa_lancamentos?id=eq.' + d.id + '&telefone=eq.' + enc + '&limit=1')) || [])[0];
    if (!l) return json({ ok: false, msg: 'Não achei esse lançamento.' }, 404);
    const filtro = 'wa_lancamentos?id=eq.' + d.id + '&telefone=eq.' + enc;
    if (acao === 'apagar') {
      const a = (await arquivosDe(env, tel).catch(function () { return {}; }))[l.id];
      if (a) await apagarArquivos(env, [a.caminho]).catch(function () {});
      await sb(env, filtro, { method: 'DELETE' });
      return json({ ok: true, apagado: l.id });
    }
    const campos = acao === 'pagar' ? { pago: true, data: dataIso(d.data) || hojeSP(), sem_data: false } : camposLancamento(d.campos || {});
    if (campos.erro) return json({ ok: false, msg: campos.erro }, 400);
    if (!Object.keys(campos).length) return json({ ok: true, lancamento: l });
    await sb(env, filtro, { method: 'PATCH', body: campos });
    return json({ ok: true, lancamento: Object.assign(l, campos) });
  }

  if (acao === 'perfil') {
    const p = d.perfil || {}, novo = {};
    if (p.negocio !== undefined) novo.negocio = limpo(p.negocio, 40);
    if (p.cidade !== undefined) novo.cidade = limpo(p.cidade, 30);
    if (p.pix !== undefined) {
      if (!limpo(p.pix, 80)) novo.pix = '';
      else { const k = chavePix(p.pix); if (!k) return json({ ok: false, msg: 'Chave Pix não reconhecida. Pode ser CPF, CNPJ, celular, e-mail ou chave aleatória.' }, 400); novo.pix = k; }
    }
    if (p.google !== undefined) {
      const g = limpo(p.google, 300);
      if (g && !/^https:\/\/(g\.page|maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.[a-z.]+|search\.google\.com|g\.co)\//i.test(g)) return json({ ok: false, msg: 'Esse não parece um link do Google. Copie o link de "Pedir avaliações" do seu Perfil da Empresa.' }, 400);
      novo.google = g;
    }
    if (p.sinal !== undefined) {
      const s = p.sinal || {};
      if (s.pct) { const n = parseFloat(String(s.pct).replace(',', '.')); if (!(n > 0 && n <= 100)) return json({ ok: false, msg: 'Sinal em % deve ser de 1 a 100.' }, 400); novo.sinal = { pct: n }; }
      else if (s.valor) { const v = valor(s.valor); if (v === null) return json({ ok: false, msg: 'Valor do sinal inválido.' }, 400); novo.sinal = { valor: v }; }
      else novo.sinal = null;
    }
    const perfil = await salvarPerfil(env, tel, novo);
    if (novo.negocio) await sb(env, 'negocios?robo_tel=eq.' + enc, { method: 'PATCH', body: { nome: novo.negocio } }).catch(function () {});
    return json({ ok: true, perfil: { negocio: perfil.negocio || '', cidade: perfil.cidade || '', pix: perfil.pix || '', google: perfil.google || '', sinal: perfil.sinal || null } });
  }

  if (acao === 'cardapio') {
    const slug = await slugDoTel(env, ctxRobo, tel);
    const c = slug && await cardapioDoSlug(env, ctxRobo, slug);
    if (!c) return json({ ok: false, msg: 'Você ainda não tem cardápio. Mande "cardápio:" com os produtos para o robô no WhatsApp.' }, 404);
    const itens = (Array.isArray(d.itens) ? d.itens : []).slice(0, 120).map(function (i) { return { nome: limpo(i.nome, 60), preco: valor(i.preco), cat: limpo(i.cat, 30) }; })
      .filter(function (i) { return i.nome && i.preco !== null; });
    if (!itens.length) return json({ ok: false, msg: 'O cardápio precisa de pelo menos um item com nome e preço.' }, 400);
    Object.assign(c, { itens: itens, fechado: !!d.fechado, atualizado: new Date().toISOString() });
    await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: [{ id: 'cardapio:' + slug, telefone: JSON.stringify(c), criado_em: '2099-01-01T00:00:00Z' }] });
    return json({ ok: true, cardapio: { link: linkCardapio(slug), fechado: c.fechado, itens: itens } });
  }

  if (acao === 'servicos') {
    const n = await negocioDe(env, ctxRobo, tel);
    if (!n) return json({ ok: false, msg: 'Você ainda não tem agenda. Mande "ativar agenda" para o robô no WhatsApp.' }, 404);
    const lista = (Array.isArray(d.servicos) ? d.servicos : []).slice(0, 30).map(function (s) {
      const m = parseInt(s.minutos, 10);
      return { nome: limpo(s.nome, 60), preco: s.preco === '' || s.preco == null ? null : valor(s.preco), minutos: m >= 5 && m <= 600 ? m : 30 };
    }).filter(function (s) { return s.nome; });
    if (!lista.length) return json({ ok: false, msg: 'Coloque pelo menos um serviço.' }, 400);
    await sb(env, 'servicos?negocio=eq.' + n.id, { method: 'PATCH', body: { ativo: false } });
    await sb(env, 'servicos', { method: 'POST', body: lista.map(function (s, i) { return { negocio: n.id, nome: s.nome, preco: s.preco, minutos: s.minutos, ativo: true, ordem: i }; }) });
    return json({ ok: true, agenda: { link: linkAgenda(n), servicos: lista } });
  }

  /* caderno do fiado (tela de balcão): lançar compra/pagamento e salvar apelido e data combinada */
  if (acao === 'fiado') {
    const cli = ((await sb(env, 'wa_clientes?telefone=eq.' + enc + '&limit=1')) || [])[0] || {};
    const a = acesso(cli, env);
    if (!a.ok) return json({ ok: false, msg: 'Seu teste grátis terminou. Para continuar anotando no caderno, assine: ' + linkAssinar(env) }, 402);
    const perfil = await lerPerfil(env, tel);
    const nome = resolverNome(limpo(d.nome, 60), perfil.apelidos || {}), v = valor(d.valor), mov = String(d.mov || '');
    if (!nome) return json({ ok: false, msg: 'Coloque o nome do cliente.' }, 400);
    if (v === null) return json({ ok: false, msg: 'Valor inválido.' }, 400);
    if (mov !== 'comprou' && mov !== 'pagou') return json({ ok: false, msg: 'Escolha Comprou ou Pagou.' }, 400);
    const l = { id: crypto.randomUUID(), telefone: tel, tipo: mov === 'pagou' ? 'receb' : 'venda', forma: mov === 'pagou' ? null : 'fiado', valor: v, nome: nome,
      descricao: limpo(d.descricao, 80) || null, data: dataIso(d.data) || hojeSP(), sem_data: false, pago: false, recorrencia: 'nao', origem: 'balcao' };
    await sb(env, 'wa_lancamentos', { method: 'POST', body: [l] });
    delete l.telefone;
    return json({ ok: true, lancamento: l });
  }
  if (acao === 'cliente') {
    const perfil = await lerPerfil(env, tel), nome = limpo(d.nome, 60);
    if (!nome) return json({ ok: false, msg: 'Cliente inválido.' }, 400);
    const apel = Object.assign({}, perfil.apelidos || {}), prazos = Object.assign({}, perfil.prazos || {}), k = chave(nome);
    if (d.apelido !== undefined) {
      Object.keys(apel).forEach(function (x) { const n = apel[x] && typeof apel[x] === 'object' ? apel[x].n : apel[x]; if (chave(n) === k) delete apel[x]; });
      const ap = limpo(d.apelido, 30);
      if (ap && chave(ap) !== k) { if (Object.keys(apel).length >= 300) return json({ ok: false, msg: 'Limite de 300 apelidos.' }, 400); apel[chave(ap)] = { n: nome, a: ap }; }
    }
    if (d.prazo !== undefined) { const p = dataIso(d.prazo); if (p) prazos[k] = p; else delete prazos[k]; }
    const novo = await salvarPerfil(env, tel, { apelidos: apel, prazos: prazos });
    return json({ ok: true, fiado: { apelidos: novo.apelidos || {}, prazos: novo.prazos || {} } });
  }

  return json({ ok: false, msg: 'Ação desconhecida.' }, 400);
}
