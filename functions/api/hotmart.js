/* Micro no Controle — webhook da Hotmart (Postback 2.0).
   Na Hotmart: Ferramentas → Webhook → URL https://micronocontrole.com/api/hotmart, versão 2.0.0,
   eventos de compra e assinatura. O "hottok" que a Hotmart mostra vai na Cloudflare como segredo HOTMART_HOTTOK.
   Compra aprovada → plano "ativo" no número de WhatsApp usado no checkout (e o robô avisa, se a conversa estiver aberta).
   Reembolso ou chargeback → "cancelado". Assinatura cancelada → "cancelado" (se for o plano que está ativo).
   Tentativa que não foi paga (cartão recusado, Pix/boleto vencido) → não mexe em quem está no teste nem em outra compra ativa.
   Atraso na recorrência → "atrasado". Pedido de reembolso só fica registrado: o acesso muda quando o reembolso sai.
   Se o número do checkout não for o do WhatsApp, o cliente manda "ativar seu@email.com" para o robô. */
import { sb, registrar, numeroBR, salvarPerfil, texto, janelaAberta } from './whatsapp.js';
import { destinoAtual } from '../../lib/conta.js';

const json = function (o, status) { return new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } }); };

const ATIVA = ['PURCHASE_APPROVED', 'PURCHASE_COMPLETE', 'SUBSCRIPTION_REACTIVATED'];
const REEMBOLSO = ['PURCHASE_REFUNDED', 'PURCHASE_CHARGEBACK'];   // o dinheiro voltou
const NAO_PAGOU = ['PURCHASE_CANCELED', 'PURCHASE_EXPIRED'];      // tentativa que não se concretizou
const CANCELA_ASS = ['SUBSCRIPTION_CANCELLATION'];
const ATRASA = ['PURCHASE_DELAYED'];
// PURCHASE_PROTEST (pedido de reembolso), PURCHASE_BILLET_PRINTED etc.: só registra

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

/* qual plano/produto o evento traz (para não cancelar o anual quando o cliente cancela o mensal antigo) */
export function planoDoEvento(d) {
  const s = (d && d.subscription) || {}, p = s.plan || {};
  return { plano: String(p.id || p.name || ''), produto: String(((d && d.product) || {}).id || '') };
}
function mesmoPlano(a, b) {
  if (!a || !b) return true;
  if (a.plano && b.plano) return a.plano === b.plano;
  if (a.produto && b.produto) return a.produto === b.produto;
  return true;
}

/* Decide o que muda. atual = plano do cliente hoje ('' se ainda não existe); compra = registro anterior desse e-mail.
   Volta { cliente: novo plano do cliente ou '' (não mexe), compra: situação da compra para o "ativar e-mail" }. */
export function decidir(evento, atual, compra, ev) {
  const c = compra || {}, antes = c.plano || '';
  const outraTransacao = !!(c.transacaoAtiva && ev.transacao && c.transacaoAtiva !== ev.transacao && antes === 'ativo');
  if (ATIVA.indexOf(evento) >= 0) return { cliente: 'ativo', compra: 'ativo' };
  if (ATRASA.indexOf(evento) >= 0) return { cliente: atual === 'ativo' ? 'atrasado' : '', compra: antes === 'ativo' ? 'atrasado' : antes };
  if (NAO_PAGOU.indexOf(evento) >= 0) {
    if (outraTransacao) return { cliente: '', compra: antes };
    return { cliente: (atual === 'ativo' || atual === 'atrasado') ? 'cancelado' : '', compra: 'cancelado' };
  }
  if (REEMBOLSO.indexOf(evento) >= 0) {
    if (outraTransacao) return { cliente: '', compra: antes };
    return { cliente: atual === 'cortesia' ? '' : 'cancelado', compra: 'cancelado' };
  }
  if (CANCELA_ASS.indexOf(evento) >= 0) {
    if (antes === 'ativo' && !mesmoPlano(c.planoAtivo, ev.plano)) return { cliente: '', compra: antes };
    return { cliente: (atual === 'teste' || atual === 'cortesia') ? '' : 'cancelado', compra: 'cancelado' };
  }
  return { cliente: '', compra: antes };
}

export async function onRequestPost({ request, env }) {
  let corpo; try { corpo = await request.json(); } catch (e) { return json({ ok: false }, 400); }
  const hottok = request.headers.get('x-hotmart-hottok') || corpo.hottok || '';
  if (!env.HOTMART_HOTTOK || hottok !== env.HOTMART_HOTTOK) { await registrar(env, 'hotmart', 'hottok inválido').catch(function () {}); return json({ ok: false }, 401); }
  const evento = String(corpo.event || '').toUpperCase(), d = corpo.data || {};
  const email = String(((d.buyer || {}).email) || ((d.subscriber || {}).email) || '').toLowerCase().trim();
  const tel = telefoneHotmart(d);
  const assinatura = String(((d.subscription || {}).subscriber || {}).code || (d.subscriber || {}).code || '');
  const transacao = String((d.purchase || {}).transaction || '');
  const conhecido = ATIVA.concat(REEMBOLSO, NAO_PAGOU, CANCELA_ASS, ATRASA).indexOf(evento) >= 0;

  // compra anterior desse e-mail (para "ativar email", trocas de número e para não cancelar a compra errada)
  let anterior = null;
  if (email) { try { const l = ((await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('compra:' + email) + '&select=telefone')) || [])[0]; anterior = l ? JSON.parse(l.telefone) : null; } catch (e) { anterior = null; } }
  // se o cliente trocou de número (comando "mover" do atendimento), a assinatura segue para o número novo
  const alvo = conhecido ? await destinoAtual(env, sb, (anterior && anterior.ativadoPor) || tel || (anterior && anterior.tel) || '') : '';
  const cli = alvo ? ((await sb(env, 'wa_clientes?telefone=eq.' + encodeURIComponent(alvo) + '&select=plano&limit=1')) || [])[0] : null;
  const atual = (cli && cli.plano) || '';
  const ev = { transacao: transacao, plano: planoDoEvento(d) };
  const dec = conhecido ? decidir(evento, atual, anterior, ev) : { cliente: '', compra: (anterior && anterior.plano) || '' };
  await registrar(env, 'hotmart', evento + ' ' + (tel ? tel.slice(0, 6) + '…' : 'sem tel') + ' ' + (email ? email.replace(/(.{2}).*@/, '$1…@') : 'sem email') + ' → ' + (dec.cliente || (conhecido ? 'sem mudança' : 'ignorado')) + (atual ? ' (era ' + atual + ')' : ''));

  if (email && conhecido) {
    const ativa = dec.compra === 'ativo' && ATIVA.indexOf(evento) >= 0;
    await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: [{ id: 'compra:' + email, telefone: JSON.stringify({ plano: dec.compra || 'cancelado', status: evento, tel: tel || (anterior && anterior.tel) || '', ativadoPor: (anterior && anterior.ativadoPor) || '', assinatura: assinatura || (anterior && anterior.assinatura) || '',
        transacao: transacao, transacaoAtiva: ativa ? transacao : ((anterior && anterior.transacaoAtiva) || ''), planoAtivo: ativa ? ev.plano : ((anterior && anterior.planoAtivo) || null), quando: new Date().toISOString() }), criado_em: '2099-01-01T00:00:00Z' }] });
  }
  if (!conhecido) return json({ ok: true, ignorado: evento });
  if (!alvo) return json({ ok: true, guardado: 'email' });
  if (!dec.cliente) return json({ ok: true, plano: atual || null, mudou: false });
  // cria o cliente se ainda não falou com o robô (comprou direto pelo site) e aplica o plano
  await sb(env, 'wa_clientes', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: [{ telefone: alvo, nome: String((d.buyer || d.subscriber || {}).name || '').slice(0, 60) }] });
  await sb(env, 'wa_clientes?telefone=eq.' + encodeURIComponent(alvo), { method: 'PATCH', body: { plano: dec.cliente } });
  if (email) await salvarPerfil(env, alvo, { email: email, assinatura: assinatura });
  // assinatura nova (não renovação): agradece na conversa, se ela estiver aberta (mensagem livre só vale dentro de 24 h)
  if (dec.cliente === 'ativo' && atual !== 'ativo' && evento !== 'PURCHASE_COMPLETE' && cli && await janelaAberta(env, alvo)) {
    await texto(env, alvo, '✅ Pagamento confirmado pela Hotmart! Sua assinatura do Micro no Controle está ativa e você pode continuar anotando normalmente.\n\nObrigado pela confiança. 🙌 Qualquer dúvida, é só escrever aqui.').catch(function () {});
  }
  return json({ ok: true, plano: dec.cliente });
}
