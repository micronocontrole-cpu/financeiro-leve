/* Micro no Controle — webhook da Hotmart (Postback 2.0).
   Na Hotmart: Ferramentas → Webhook → URL https://micronocontrole.com/api/hotmart, versão 2.0.0,
   eventos de compra e assinatura. O "hottok" que a Hotmart mostra vai na Cloudflare como segredo HOTMART_HOTTOK.
   Compra aprovada → plano "ativo" no número de WhatsApp usado no checkout.
   Cancelamento, reembolso ou chargeback → "cancelado". Atraso → "atrasado".
   Se o número do checkout não for o do WhatsApp, o cliente manda "ativar seu@email.com" para o robô. */
import { sb, registrar, numeroBR, salvarPerfil } from './whatsapp.js';
import { destinoAtual } from '../../lib/conta.js';

const json = function (o, status) { return new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } }); };

const ATIVA = ['PURCHASE_APPROVED', 'PURCHASE_COMPLETE', 'SUBSCRIPTION_REACTIVATED'];
const CANCELA = ['PURCHASE_CANCELED', 'PURCHASE_REFUNDED', 'PURCHASE_CHARGEBACK', 'SUBSCRIPTION_CANCELLATION', 'PURCHASE_EXPIRED'];
const ATRASA = ['PURCHASE_DELAYED', 'PURCHASE_PROTEST'];

/* telefone em qualquer formato da Hotmart → 55 + DDD + número (formato do robô) */
export function telefoneHotmart(d) {
  const b = (d && d.buyer) || {}, s = (d && d.subscriber) || {};
  const candidatos = [];
  if (b.checkout_phone) candidatos.push(String(b.checkout_phone));
  [b.phone, s.phone].forEach(function (p) {
    if (!p) return;
    if (typeof p === 'string') candidatos.push(p);
    else candidatos.push(String(p.ddi || '') + String(p.dddPhone || p.ddd || p.local_code || '') + String(p.phone || p.number || ''));
  });
  if (b.cellphone) candidatos.push(String(b.cellphone));
  for (const c of candidatos) {
    let d2 = c.replace(/\D/g, '').replace(/^0+/, '');
    if (d2.length === 10 || d2.length === 11) d2 = '55' + d2;
    if (/^55\d{10,11}$/.test(d2)) return numeroBR(d2);
  }
  return '';
}

export async function onRequestPost({ request, env }) {
  let corpo; try { corpo = await request.json(); } catch (e) { return json({ ok: false }, 400); }
  const hottok = request.headers.get('x-hotmart-hottok') || corpo.hottok || '';
  if (!env.HOTMART_HOTTOK || hottok !== env.HOTMART_HOTTOK) { await registrar(env, 'hotmart', 'hottok inválido').catch(function () {}); return json({ ok: false }, 401); }
  const evento = String(corpo.event || '').toUpperCase(), d = corpo.data || {};
  const plano = ATIVA.indexOf(evento) >= 0 ? 'ativo' : CANCELA.indexOf(evento) >= 0 ? 'cancelado' : ATRASA.indexOf(evento) >= 0 ? 'atrasado' : '';
  const email = String(((d.buyer || {}).email) || ((d.subscriber || {}).email) || '').toLowerCase().trim();
  const tel = telefoneHotmart(d);
  const assinatura = String(((d.subscription || {}).subscriber || {}).code || (d.subscriber || {}).code || '');
  const transacao = String((d.purchase || {}).transaction || '');
  await registrar(env, 'hotmart', evento + ' ' + (tel ? tel.slice(0, 6) + '…' : 'sem tel') + ' ' + (email ? email.replace(/(.{2}).*@/, '$1…@') : 'sem email') + ' → ' + (plano || 'ignorado'));
  if (!plano) return json({ ok: true, ignorado: evento });

  // guarda a compra pelo e-mail (para "ativar email" e para achar o número no cancelamento)
  let anterior = null;
  if (email) {
    try { const l = ((await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('compra:' + email) + '&select=telefone')) || [])[0]; anterior = l ? JSON.parse(l.telefone) : null; } catch (e) { anterior = null; }
    await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: [{ id: 'compra:' + email, telefone: JSON.stringify({ plano: plano, status: evento, tel: tel || (anterior && anterior.tel) || '', ativadoPor: (anterior && anterior.ativadoPor) || '', assinatura: assinatura, transacao: transacao, quando: new Date().toISOString() }), criado_em: '2099-01-01T00:00:00Z' }] });
  }
  // se o cliente trocou de número (comando "mover" do atendimento), a assinatura segue para o número novo
  const alvo = await destinoAtual(env, sb, (anterior && anterior.ativadoPor) || tel || (anterior && anterior.tel) || '');
  if (!alvo) return json({ ok: true, guardado: 'email' });
  // cria o cliente se ainda não falou com o robô (comprou direto pelo site) e aplica o plano
  await sb(env, 'wa_clientes', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: [{ telefone: alvo, nome: String((d.buyer || d.subscriber || {}).name || '').slice(0, 60) }] });
  await sb(env, 'wa_clientes?telefone=eq.' + encodeURIComponent(alvo), { method: 'PATCH', body: { plano: plano } });
  if (email) await salvarPerfil(env, alvo, { email: email, assinatura: assinatura });
  return json({ ok: true, plano: plano });
}
