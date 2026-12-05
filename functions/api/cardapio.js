/* Micro no Controle — cardápio digital: dados da página (GET ?n=slug) e pedido (POST). */
import { cardapioDoSlug, receberPedido } from '../../lib/cardapio.js';
import { pixCopiaECola } from '../../lib/pix.js';
import { comConfig, ctxRobo, lerPerfil, registrar } from './whatsapp.js';

const json = function (o, status) { return new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }); };

export async function onRequestGet({ request, env }) {
  const slug = String(new URL(request.url).searchParams.get('n') || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  const c = slug && await cardapioDoSlug(env, ctxRobo, slug);
  if (!c) return json({ ok: false, msg: 'Cardápio não encontrado.' }, 404);
  const perfil = await lerPerfil(env, c.tel);
  return json({ ok: true, nome: c.nome, fechado: !!c.fechado, temPix: !!perfil.pix, itens: (c.itens || []).map(function (i) { return { nome: i.nome, preco: i.preco, cat: i.cat || '' }; }) });
}

export async function onRequestPost({ request, env }) {
  if (+(request.headers.get('content-length') || 0) > 20000) return json({ ok: false }, 413);
  let d; try { d = await request.json(); } catch (e) { return json({ ok: false, msg: 'Pedido inválido.' }, 400); }
  env = await comConfig(env);
  try { return json(await receberPedido(env, ctxRobo, d, pixCopiaECola)); }
  catch (e) { await registrar(env, 'cardapio', 'pedido falhou: ' + String(e && e.message || e).slice(0, 200)); return json({ ok: false, msg: 'Não deu para enviar agora. Tente de novo.' }, 500); }
}
