/* Micro no Controle — cardápio digital: dados da página (GET ?n=slug) e pedido (POST). */
import { cardapioDoSlug, receberPedido } from '../../lib/cardapio.js';
import { pixCopiaECola } from '../../lib/pix.js';
import { comConfig, ctxRobo, lerPerfil, registrar, comUso, gravarUso, sb, cardapioLiberado } from './whatsapp.js';

/* fim do teste: o cardápio fica no ar mais 7 dias e depois aparece como fechado (os dados continuam guardados) */
async function liberado(env, tel) {
  try { const cli = ((await sb(env, 'wa_clientes?telefone=eq.' + encodeURIComponent(tel) + '&select=plano,criado_em&limit=1')) || [])[0]; return !cli || cardapioLiberado(cli, env); }
  catch (e) { return true; }
}

const json = function (o, status) { return new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }); };

export async function onRequestGet({ request, env }) {
  const slug = String(new URL(request.url).searchParams.get('n') || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  const c = slug && await cardapioDoSlug(env, ctxRobo, slug);
  if (!c) return json({ ok: false, msg: 'Cardápio não encontrado.' }, 404);
  const [perfil, lib] = await Promise.all([lerPerfil(env, c.tel), liberado(env, c.tel)]);
  return json({ ok: true, nome: c.nome, fechado: !!c.fechado || !lib, temPix: !!perfil.pix, itens: (c.itens || []).map(function (i) { return { nome: i.nome, preco: i.preco, cat: i.cat || '' }; }) });
}

export async function onRequestPost({ request, env }) {
  if (+(request.headers.get('content-length') || 0) > 20000) return json({ ok: false }, 413);
  let d; try { d = await request.json(); } catch (e) { return json({ ok: false, msg: 'Pedido inválido.' }, 400); }
  env = comUso(await comConfig(env));
  // identifica o aparelho sem guardar o IP: resumo (hash) com o segredo do robô
  const ip = request.headers.get('cf-connecting-ip') || '';
  d._ip = '';
  if (ip) {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + (env.WA_APP_SECRET || 'mnc')));
    d._ip = Array.from(new Uint8Array(h)).slice(0, 8).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  const slug = String(d.n || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  const c = slug && await cardapioDoSlug(env, ctxRobo, slug);
  if (c && c.tel && !(await liberado(env, c.tel))) return json({ ok: false, msg: 'Fechado no momento. Tente mais tarde.' });
  try { const r = await receberPedido(env, ctxRobo, d, pixCopiaECola); await gravarUso(env); return json(r, r && r.limite ? 429 : 200); }
  catch (e) { await registrar(env, 'cardapio', 'pedido falhou: ' + String(e && e.message || e).slice(0, 200)); return json({ ok: false, msg: 'Não deu para enviar agora. Tente de novo.' }, 500); }
}
