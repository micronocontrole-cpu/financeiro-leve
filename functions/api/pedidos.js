/* Micro no Controle — painel de pedidos da cozinha (página /pedidos/). Link assinado "pedidos", 30 dias, sem senha.
   GET ?t=… → pedidos das últimas 24 h ; POST {t, id, acao: recebido|pronto|entregue|anotar} */
import { validarLink } from '../../lib/link.js';
import { pedidosDe, mudarPedido, anotarPedido, slugDoTel, cardapioDoSlug } from '../../lib/cardapio.js';
import { ctxRobo, hojeSP } from './whatsapp.js';

const json = function (o, status) { return new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } }); };
const VENCEU = 'Esse link venceu. Mande "painel de pedidos" para o robô no WhatsApp que ele manda um novo.';

export async function onRequestGet({ request, env }) {
  const tel = await validarLink(env.WA_APP_SECRET, new URL(request.url).searchParams.get('t') || '', 'pedidos');
  if (!tel) return json({ ok: false, msg: VENCEU }, 401);
  const desde = Date.now() - 24 * 3600e3;
  const [lista, slug] = await Promise.all([pedidosDe(env, ctxRobo, tel), slugDoTel(env, ctxRobo, tel)]);
  const c = slug ? await cardapioDoSlug(env, ctxRobo, slug) : null;
  return json({ ok: true, nome: (c && c.nome) || '', fechado: !!(c && c.fechado), pedidos: lista.filter(function (p) { return new Date(p.criado_em).getTime() > desde; }) });
}

export async function onRequestPost({ request, env }) {
  let d; try { d = await request.json(); } catch (e) { return json({ ok: false }, 400); }
  const tel = await validarLink(env.WA_APP_SECRET, d.t || '', 'pedidos');
  if (!tel) return json({ ok: false, msg: VENCEU }, 401);
  if (!/^[0-9a-f-]{36}$/i.test(String(d.id || ''))) return json({ ok: false }, 400);
  if (d.acao === 'anotar') return json({ ok: !!(await anotarPedido(env, ctxRobo, tel, d.id, hojeSP(), true)) });
  if (['recebido', 'pronto', 'entregue'].indexOf(d.acao) < 0) return json({ ok: false }, 400);
  return json({ ok: !!(await mudarPedido(env, ctxRobo, tel, d.id, { status: d.acao })) });
}
