/* Micro no Controle — planilhas em Excel (.xlsx) do cliente.
   GET ?t=…&tipo=contas                 → contas a pagar por semana
   GET ?t=…&tipo=conciliacao&mes=AAAA-MM → conferência do banco do mês (resumo + movimentos)
   O link vem do painel (t do painel, 30 dias) ou do robô (t "planilha", 1 dia, para o WhatsApp buscar o arquivo).
   Os dois param de valer se o cliente mandar "cancelar meus links". */
import { lerLink } from '../../lib/link.js';
import { arquivosDe } from '../../lib/arquivos.js';
import { planilhaContas, planilhaConferencias, conferenciasDoMes } from '../../lib/semana.js';
import { MIME_XLSX } from '../../lib/xlsx.js';
import { sb, lerPerfil, hojeSP, conferenciasDe } from './whatsapp.js';

const erro = function (msg, status) { return new Response(msg, { status: status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } }); };

async function donoDoLink(env, token) {
  for (const fin of ['planilha', 'painel']) {
    const l = await lerLink(env.WA_APP_SECRET, token, fin);
    if (l) { const p = await lerPerfil(env, l.tel); return (+p.links || 0) === l.versao ? { tel: l.tel, perfil: p } : null; }
  }
  return null;
}

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const dono = await donoDoLink(env, u.searchParams.get('t') || '');
  if (!dono) return erro('Esse link venceu. Peça um novo ao robô no WhatsApp: "planilha de contas" ou "relatório".', 401);
  const tel = dono.tel, hoje = hojeSP(), tipo = u.searchParams.get('tipo') || 'contas';
  const negocio = dono.perfil.negocio || '';
  let bytes, nome;
  if (tipo === 'contas') {
    const [lanc, arqs] = await Promise.all([
      sb(env, 'wa_lancamentos?telefone=eq.' + encodeURIComponent(tel) + '&tipo=eq.conta&select=id,tipo,valor,nome,descricao,data,sem_data,pago,criado_em&limit=3000'),
      arquivosDe(env, tel).catch(function () { return {}; })
    ]);
    bytes = planilhaContas(lanc || [], hoje, negocio, arqs); nome = 'contas-a-pagar-' + hoje + '.xlsx';
  } else if (tipo === 'conciliacao') {
    const mes = String(u.searchParams.get('mes') || '').replace(/[^\d-]/g, '');
    if (!/^\d{4}-\d{2}$/.test(mes)) return erro('Mês inválido.', 400);
    const lista = conferenciasDoMes(await conferenciasDe(env, tel), mes);
    if (!lista.length) return erro('Não há conferência do banco para esse mês.', 404);
    bytes = planilhaConferencias(lista, mes, negocio); nome = 'conferencia-banco-' + mes + '.xlsx';
  } else return erro('Tipo de planilha desconhecido.', 400);
  return new Response(bytes, { headers: { 'Content-Type': MIME_XLSX, 'Content-Disposition': 'attachment; filename="' + nome + '"', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
