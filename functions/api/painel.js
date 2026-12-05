/* Micro no Controle — dados do painel do cliente (página /painel/).
   O link vem do robô ("relatório"), é assinado (lib/link.js), vale 30 dias e não precisa de senha.
   GET ?t=…            → JSON com lançamentos, perfil e quais têm comprovante
   GET ?t=…&arquivo=ID → abre o comprovante (link assinado do Storage, 10 minutos) */
import { arquivosDe, linkAssinado } from '../../lib/arquivos.js';
import { sb, lerPerfil, acesso, linkAssinar, hojeSP, linkDoCliente, conferenciasDe } from './whatsapp.js';
import { resumoConferencia } from '../../lib/semana.js';

const json = function (o, status) { return new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } }); };

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const tel = await linkDoCliente(env, u.searchParams.get('t') || '', 'painel');
  if (!tel) return json({ ok: false, msg: 'Esse link venceu. Mande "relatório" para o robô no WhatsApp que ele manda um novo.' }, 401);
  const enc = encodeURIComponent(tel);

  const arquivo = u.searchParams.get('arquivo');
  if (arquivo) {
    if (!/^[0-9a-f-]{36}$/i.test(arquivo)) return json({ ok: false }, 400);
    const a = (await arquivosDe(env, tel))[arquivo];
    const link = a ? await linkAssinado(env, a.caminho, 600) : '';
    return link ? Response.redirect(link, 302) : json({ ok: false, msg: 'Comprovante não encontrado.' }, 404);
  }

  const [cli, lanc, arqs, perfil, confs] = await Promise.all([
    sb(env, 'wa_clientes?telefone=eq.' + enc + '&limit=1').then(function (r) { return (r || [])[0] || {}; }),
    sb(env, 'wa_lancamentos?telefone=eq.' + enc + '&order=data.desc.nullsfirst,criado_em.desc&limit=3000&select=id,tipo,valor,nome,descricao,data,hora,forma,categoria,sem_data,pago,criado_em,origem'),
    arquivosDe(env, tel).catch(function () { return {}; }),
    lerPerfil(env, tel),
    conferenciasDe(env, tel).catch(function () { return []; })
  ]);
  const a = acesso(cli, env);
  return json({
    ok: true, hoje: hojeSP(),
    negocio: perfil.negocio || cli.nome || '',
    plano: { nome: a.plano, ativo: a.ok, resta: a.resta || 0, assinar: linkAssinar(env) },
    lancamentos: (lanc || []).map(function (l) { return Object.assign(l, { arquivo: !!arqs[l.id] }); }),
    conferencias: confs.map(function (c) { return resumoConferencia(c._id, c); })
  });
}
