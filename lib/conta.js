/* Micro no Controle — a conta do cliente é o número do WhatsApp. Aqui ficam:
   1) moverNumero: o cliente trocou ou perdeu o chip → um atendente confere e leva tudo para o número novo
      (lançamentos, comprovantes, perfil, agenda, cardápio, pedidos, conferências e a assinatura).
   2) conferirRetorno: número que ficou mais de 90 dias parado e tem dados guardados pode ter sido
      reciclado pela operadora para outra pessoa. Antes de mostrar qualquer coisa, o robô pede o nome do negócio. */
import { arquivosDe, moverArquivo } from './arquivos.js';

export const PARADO_DIAS = 90;
const RANK = { ativo: 6, essencial: 6, completo: 6, cortesia: 5, atrasado: 3, teste: 2, cancelado: 1 };
const LONGE = '2099-01-01T00:00:00Z';

/* "61 99999-0000", "(61) 9999-0000", "+55 61 99999 0000" → 5561999990000. Arquivo antigo: 0 + número (fica como está). */
export function normalizarTel(s) {
  const bruto = String(s || '').replace(/\D/g, '');
  if (/^0{1,3}55\d{10,11}$/.test(bruto)) return bruto;
  let d = bruto.replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  const m = d.match(/^55(\d{2})([6-9]\d{7})$/);
  if (m) d = '55' + m[1] + '9' + m[2];
  return /^55\d{10,11}$/.test(d) ? d : '';
}
export function telNoTexto(texto) {
  const m = String(texto || '').match(/(?:\+?55[\s.-]?)?\(?\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}/);
  return m ? normalizarTel(m[0]) : '';
}

function melhorPlano(a, b) { return (RANK[a] || 0) >= (RANK[b] || 0) ? (a || b || 'teste') : b; }
function json(s) { try { return JSON.parse(s); } catch (e) { return null; } }
const q = encodeURIComponent;

/* Linhas de wa_mensagens que levam o número no id: perfil:TEL, pedido:TEL:…, conciliacao:TEL:… etc. */
async function linhasDo(env, sb, tel) {
  const l = (await sb(env, 'wa_mensagens?id=like.' + q('*:' + tel + '*') + '&select=id,telefone,criado_em')) || [];
  return l.filter(function (r) { return String(r.id).split(':')[1] === tel && !/^(wamid|diag|config|compra)/.test(r.id); });
}

export async function resumoDoNumero(env, ctx, tel) {
  const sb = ctx.sb;
  const [cli, lanc, arqs, perfil] = await Promise.all([
    sb(env, 'wa_clientes?telefone=eq.' + q(tel) + '&limit=1').then(function (r) { return (r || [])[0] || null; }),
    sb(env, 'wa_lancamentos?telefone=eq.' + q(tel) + '&select=id').catch(function () { return []; }),
    arquivosDe(env, tel).catch(function () { return {}; }),
    ctx.lerPerfil(env, tel)
  ]);
  return { existe: !!cli, nome: (cli && cli.nome) || '', plano: (cli && cli.plano) || '', criado: cli && cli.criado_em, negocio: perfil.negocio || '', email: perfil.email || '',
    lancamentos: (lanc || []).length, arquivos: Object.keys(arqs).length };
}

/* Leva tudo de "de" para "para". opcoes.alias (padrão true): renovações da Hotmart no número antigo caem no novo. */
export async function moverNumero(env, ctx, de, para, opcoes) {
  opcoes = opcoes || {};
  const sb = ctx.sb, avisos = [];
  if (!de || !para || de === para) return { ok: false, msg: 'Números iguais ou inválidos.' };
  const [cliDe, cliPara] = await Promise.all([de, para].map(function (t) { return sb(env, 'wa_clientes?telefone=eq.' + q(t) + '&limit=1').then(function (r) { return (r || [])[0] || null; }); }));
  if (!cliDe) return { ok: false, msg: 'Não achei cadastro no número ' + de + '.' };

  // 1) cliente: o número novo fica com o melhor plano e a data de entrada mais antiga
  const plano = melhorPlano(cliDe.plano, cliPara && cliPara.plano);
  const criado = cliPara && cliPara.criado_em && cliPara.criado_em < cliDe.criado_em ? cliPara.criado_em : cliDe.criado_em;
  await sb(env, 'wa_clientes', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: [{ telefone: para, nome: cliDe.nome || (cliPara && cliPara.nome) || '', plano: plano, criado_em: criado }] });

  // 2) lançamentos e pendências
  const lanc = (await sb(env, 'wa_lancamentos?telefone=eq.' + q(de) + '&select=id')) || [];
  if (lanc.length) await sb(env, 'wa_lancamentos?telefone=eq.' + q(de), { method: 'PATCH', body: { telefone: para } });
  await sb(env, 'wa_pendentes?telefone=eq.' + q(de), { method: 'DELETE' }).catch(function () {});

  // 3) comprovantes (Storage)
  const arqs = await arquivosDe(env, de).catch(function () { return {}; });
  let movidos = 0;
  for (const id of Object.keys(arqs)) {
    const a = arqs[id];
    if (await moverArquivo(env, a.caminho, para + '/' + a.caminho.split('/').pop()).catch(function () { return false; })) movidos++;
    else avisos.push('comprovante não movido: ' + a.caminho);
  }

  // 4) perfil, cardápio, pedidos, conferências, avisos… (linhas com o número no id)
  const [linhas, doNovo] = await Promise.all([linhasDo(env, sb, de), linhasDo(env, sb, para)]);
  const perfilNovo = json((doNovo.find(function (r) { return r.id === 'perfil:' + para; }) || {}).telefone) || {};
  const novas = [], velhas = [];
  let slug = '';
  linhas.forEach(function (r) {
    velhas.push(r.id);
    const partes = String(r.id).split(':'), prefixo = partes[0];
    if (prefixo === 'visto') return;                               // o número novo tem o próprio histórico de uso
    partes[1] = para;
    let valor = r.telefone;
    if (prefixo === 'perfil') {
      const p = Object.assign({}, perfilNovo, json(r.telefone) || {});
      p.links = Math.max(+p.links || 0, +perfilNovo.links || 0) + 1;  // links antigos param de valer
      delete p.trava;
      valor = JSON.stringify(p);
    } else if (prefixo === 'cardslug') slug = r.telefone;
    else if (valor === de) valor = para;
    else { const o = json(valor); if (o && typeof o === 'object' && o.tel === de) { o.tel = para; valor = JSON.stringify(o); } }
    novas.push({ id: partes.join(':'), telefone: valor, criado_em: r.criado_em || LONGE });
  });
  if (novas.length) await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: novas });
  for (let i = 0; i < velhas.length; i += 40) {
    const lote = velhas.slice(i, i + 40).map(function (id) { return '"' + id.replace(/"/g, '') + '"'; }).join(',');
    await sb(env, 'wa_mensagens?id=in.(' + q(lote) + ')', { method: 'DELETE' });
  }

  // 5) cardápio digital (o JSON guarda o dono)
  let cardapio = false;
  if (slug) {
    const l = ((await sb(env, 'wa_mensagens?id=eq.' + q('cardapio:' + slug) + '&select=id,telefone')) || [])[0];
    const c = l && json(l.telefone);
    if (c) { c.tel = para; await sb(env, 'wa_mensagens?id=eq.' + q('cardapio:' + slug), { method: 'PATCH', body: { telefone: JSON.stringify(c) } }); cardapio = true; }
  }

  // 6) agenda online
  let agenda = false;
  try {
    const n = (await sb(env, 'negocios?robo_tel=eq.' + q(de) + '&select=id')) || [];
    if (n.length) {
      const jaTem = (await sb(env, 'negocios?robo_tel=eq.' + q(para) + '&select=id')) || [];
      if (jaTem.length) avisos.push('o número novo já tinha agenda própria; a antiga ficou ligada ao número antigo');
      else { await sb(env, 'negocios?robo_tel=eq.' + q(de), { method: 'PATCH', body: { robo_tel: para } }); agenda = true; }
    }
  } catch (e) { avisos.push('agenda: ' + String(e && e.message || e).slice(0, 80)); }

  // 7) compras da Hotmart ligadas ao número antigo
  try {
    const compras = (await sb(env, 'wa_mensagens?id=like.compra:*&telefone=like.' + q('*' + de + '*') + '&select=id,telefone')) || [];
    for (const c of compras) {
      const o = json(c.telefone); if (!o) continue;
      if (o.tel === de) o.tel = para;
      if (o.ativadoPor === de) o.ativadoPor = para;
      await sb(env, 'wa_mensagens?id=eq.' + q(c.id), { method: 'PATCH', body: { telefone: JSON.stringify(o) } });
    }
  } catch (e) { avisos.push('compras: ' + String(e && e.message || e).slice(0, 80)); }

  // 8) apelido para renovações da assinatura e remoção do cadastro antigo
  if (opcoes.alias !== false) await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: [{ id: 'migrou:' + de, telefone: para, criado_em: LONGE }] });
  await sb(env, 'wa_mensagens?id=eq.' + q('migrou:' + para), { method: 'DELETE' }).catch(function () {}); // voltou para um número que já tinha saído
  await sb(env, 'wa_clientes?telefone=eq.' + q(de), { method: 'DELETE' });

  return { ok: true, de: de, para: para, plano: plano, lancamentos: lanc.length, arquivos: movidos, linhas: novas.length, agenda: agenda, cardapio: cardapio, avisos: avisos };
}

/* Para onde vão as renovações da Hotmart de um número que já mudou (segue até 3 trocas) */
export async function destinoAtual(env, sb, tel) {
  let t = tel;
  for (let i = 0; i < 3 && t; i++) {
    const l = ((await sb(env, 'wa_mensagens?id=eq.' + q('migrou:' + t) + '&select=telefone').catch(function () { return []; })) || [])[0];
    if (!l || !l.telefone || l.telefone === t) break;
    t = l.telefone;
  }
  return t;
}

/* ---------- número reciclado ---------- */
function limpo(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\b(a|o|as|os|da|do|das|dos|de|e)\b/g, ' ').replace(/\s+/g, ' ').trim(); }
export function nomeConfere(resposta, nomes) {
  const r = limpo(resposta);
  if (r.length < 3) return false;
  return nomes.map(limpo).filter(function (n) { return n.length >= 3; }).some(function (n) {
    return r === n || (n.length >= 4 && r.indexOf(n) >= 0) || (r.length >= 4 && n.indexOf(r) >= 0 && r.length >= n.length * 0.6);
  });
}

const PERGUNTA = '🔒 Este número ficou mais de 3 meses sem falar comigo e tem informações guardadas. Como as operadoras repassam números parados para outras pessoas, preciso confirmar que é você.\n\n' +
  'Me responda com o *nome do seu negócio* (ou o seu nome) como estava cadastrado.';

/* Chamada em toda mensagem, antes de responder. Devolve null (segue normal) ou { travado|novo|suporte } depois de já ter respondido. */
export async function conferirRetorno(env, ctx, tel, cli, m, hoje) {
  const sb = ctx.sb, id = 'visto:' + tel;
  let v = null;
  try { const l = ((await sb(env, 'wa_mensagens?id=eq.' + q(id) + '&select=telefone')) || [])[0]; v = l ? json(l.telefone) : null; } catch (e) { return null; }
  const salvar = function (x) { return sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: [{ id: id, telefone: JSON.stringify(x), criado_em: LONGE }] }); };
  if (!v || !v.dia) { await salvar({ dia: hoje }); return null; }

  if (!v.trava) {
    const dias = (Date.parse(hoje) - Date.parse(v.dia)) / 864e5;
    if (!(dias >= PARADO_DIAS)) { if (v.dia !== hoje) await salvar({ dia: hoje }); return null; }
    const tem = ((await sb(env, 'wa_lancamentos?telefone=eq.' + q(tel) + '&select=id&limit=1').catch(function () { return []; })) || []).length;
    if (!tem) { await salvar({ dia: hoje }); return null; }
    await salvar({ dia: v.dia, trava: { desde: hoje, tentativas: 0 } });
    await ctx.botoes(env, tel, PERGUNTA + '\n\nSe você é novo por aqui, toque em *Sou novo aqui*.', [{ id: 'trava:novo', titulo: '🆕 Sou novo aqui' }, { id: 'trava:suporte', titulo: '🙋 Falar com atendente' }]);
    return { travado: true };
  }

  // travado: só sai respondendo o nome, começando do zero ou com o atendente
  const botao = m.type === 'interactive' ? ((m.interactive.button_reply || m.interactive.list_reply || {}).id || '') : (m.type === 'button' && m.button ? m.button.payload || '' : '');
  if (botao === 'trava:suporte') return { suporte: true };
  if (botao === 'trava:novo') {
    let arquivo = '';
    for (const p of ['0', '00', '000']) {
      const ja = ((await sb(env, 'wa_clientes?telefone=eq.' + q(p + tel) + '&select=telefone')) || []).length;
      if (!ja) { arquivo = p + tel; break; }
    }
    if (!arquivo) arquivo = '0' + tel;
    const r = await moverNumero(env, ctx, tel, arquivo, { alias: false });
    await sb(env, 'wa_mensagens?id=eq.' + q(id), { method: 'DELETE' }).catch(function () {});
    await sb(env, 'wa_clientes', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: [{ telefone: tel, nome: '', plano: 'teste', criado_em: new Date().toISOString() }] });
    await salvar({ dia: hoje });
    if (typeof ctx.registrar === 'function') await ctx.registrar(env, 'reciclado', tel.slice(0, 6) + '… arquivado em ' + arquivo.slice(0, 8) + '… (' + (r.lancamentos || 0) + ' lançamentos)');
    return { novo: true };
  }
  const perfil = await ctx.lerPerfil(env, tel);
  const nomes = [perfil.negocio, cli && cli.nome].filter(Boolean);
  const resposta = m.type === 'text' ? m.text.body : '';
  if (resposta && nomes.length && nomeConfere(resposta, nomes)) {
    await salvar({ dia: hoje });
    await ctx.texto(env, tel, '✅ Confirmado! Que bom te ver de volta. Está tudo guardado do jeito que você deixou. Mande *menu* para ver o que eu faço.');
    return { travado: true, liberado: true };
  }
  const tent = (+v.trava.tentativas || 0) + (resposta ? 1 : 0);
  await salvar({ dia: v.dia, trava: { desde: v.trava.desde, tentativas: tent } });
  if (!nomes.length || tent >= 3) {
    await ctx.botoes(env, tel, '🔒 Não consegui confirmar por aqui. Para proteger as informações deste número, um atendente confere com você. Se você é novo por aqui, toque em *Sou novo aqui* que eu começo do zero.',
      [{ id: 'trava:suporte', titulo: '🙋 Falar com atendente' }, { id: 'trava:novo', titulo: '🆕 Sou novo aqui' }]);
    return { travado: true };
  }
  await ctx.botoes(env, tel, (resposta ? 'Esse nome não confere. ' : '') + PERGUNTA, [{ id: 'trava:novo', titulo: '🆕 Sou novo aqui' }, { id: 'trava:suporte', titulo: '🙋 Falar com atendente' }]);
  return { travado: true };
}
