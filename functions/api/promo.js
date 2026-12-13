/* GET /api/promo?t=<token>&p=<id>          → dados da promoção para a página /divulgar/
   GET /api/promo?t=<token>&p=<id>&foto=1   → a foto do produto (mesmo domínio, para o canvas poder exportar a arte)
   GET /api/promo?t=<token>&p=<id>&ics=18   → lembrete no calendário do celular para postar às 18h (hoje ou amanhã) */
import { sb, lerPerfil, linkDoCliente, hojeSP } from './whatsapp.js';
import { baixarArquivo, tipoMime } from '../../lib/arquivos.js';
import { textoOferta, telefoneBonito, icsPostar } from '../../lib/promo.js';

const json = function (o, status) { return new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } }); };

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const tel = await linkDoCliente(env, u.searchParams.get('t') || '', 'promo');
  if (!tel) return json({ erro: 'Esse link venceu. Mande a promoção de novo para o assistente no WhatsApp.' }, 401);
  const pid = String(u.searchParams.get('p') || '').replace(/[^a-z0-9]/g, '').slice(0, 16);
  if (!pid) return json({ erro: 'Promoção não encontrada.' }, 404);
  const linha = ((await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('promo:' + tel + ':' + pid) + '&select=telefone')) || [])[0];
  let d = null; try { d = linha ? JSON.parse(linha.telefone) : null; } catch (e) { d = null; }
  if (!d || !d.p) return json({ erro: 'Promoção não encontrada. Mande de novo para o assistente.' }, 404);

  if (u.searchParams.get('foto')) {
    if (!d.foto) return new Response('sem foto', { status: 404 });
    const b = await baixarArquivo(env, d.foto).catch(function () { return null; });
    if (!b) return new Response('sem foto', { status: 404 });
    return new Response(b, { headers: { 'Content-Type': tipoMime(d.foto.split('.').pop()), 'Cache-Control': 'private, max-age=3600' } });
  }
  if (u.searchParams.get('ics')) {
    const hora = Math.max(6, Math.min(23, +u.searchParams.get('ics') || 18));
    const hoje = hojeSP(), agoraH = +new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 13);
    let dia = hoje;
    if (hora <= agoraH) { const x = new Date(hoje + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); dia = x.toISOString().slice(0, 10); }
    const link = 'https://micronocontrole.com/divulgar/#t=' + encodeURIComponent(u.searchParams.get('t')) + '&p=' + pid;
    return new Response(icsPostar(d.p.produto, dia, hora, link), { headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="postar-promocao.ics"', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
  }
  const perfil = await lerPerfil(env, tel);
  return json({ produto: d.p.produto, tema: d.p.tema || '', oferta: textoOferta(d.p), validade: d.p.validade || '', extra: d.p.extra || '', legenda: d.leg.feed, status: d.leg.status,
    tons: d.leg.tons || { carinho: { feed: d.leg.feed, status: d.leg.status } },
    negocio: perfil.negocio || '', whats: telefoneBonito(tel), foto: !!d.foto });
}
