/* Micro no Controle — aviso de pedido de horário para o dono, no WhatsApp.
   A página /agendar/ chama POST /api/agenda {id} logo depois de pedir o horário.
   Não precisa de segredo: o servidor confere no banco que o pedido existe, veio do link,
   foi criado há menos de 20 minutos e ainda não foi avisado (cada pedido avisa uma vez só). */
import { avisarPedido } from '../../lib/agenda.js';
import { comConfig, ctxRobo, registrar, comUso, gravarUso } from './whatsapp.js';

const json = function (o, status) { return new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }); };

export async function onRequestPost({ request, env }) {
  let d; try { d = await request.json(); } catch (e) { return json({ ok: false }, 400); }
  if (!/^[0-9a-f-]{36}$/i.test(String(d.id || ''))) return json({ ok: false }, 400);
  env = comUso(await comConfig(env));
  try { const r = await avisarPedido(env, ctxRobo, d.id); await gravarUso(env); return json(r); }
  catch (e) { await registrar(env, 'agenda', 'aviso falhou: ' + String(e && e.message || e).slice(0, 200)); return json({ ok: false }, 500); }
}
