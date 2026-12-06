/* Micro no Controle — lembrete das 8h, sem o cliente precisar mandar mensagem.
   Quem chama: o agendador do Supabase (pg_cron + pg_net, supabase/007_lembretes.sql), a cada 2 minutos entre 8:00 e 8:58.
   Cada chamada atende até 8 clientes (limite de chamadas por requisição da Cloudflare) e nunca repete o mesmo cliente no dia.
   Proteção: cabeçalho x-chave igual à linha config:cron_chave do banco (criada pelo próprio SQL; não fica no código nem na Cloudflare).
   Quem recebe: clientes com plano ativo ou no teste, com conta vencida ou vencendo em até 3 dias, ou com horário marcado hoje.
   Dentro das 24 h da última conversa: o resumo do dia completo (contas, fiado parado, clientes sumidos, agenda) com botões.
   Fora das 24 h: o modelo aprovado "resumo_contas" (só contas), que a Meta cobra como mensagem de utilidade. */
import { sb, janelaAberta, agenteDoDia, modelo, registrar, comConfig, comUso, gravarUso, hojeSP, acesso } from './whatsapp.js';
import { contasUrgentes } from '../../lib/agentes.js';
import { quando, inicioDe } from '../../lib/agenda.js';

const json = function (o, status) { return new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }); };
const q = encodeURIComponent;
function mais(iso, n) { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function brl(n) { return 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.'); }
function ddmm(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }

export function textoAgendaHoje(lista) {
  if (!lista || !lista.length) return '';
  const pend = lista.filter(function (h) { return h.status === 'pendente'; }).length;
  const prim = lista.slice(0, 4).map(function (h) { const x = quando(inicioDe(h.periodo)); return x.hora + ' ' + (h.cliente_nome || 'cliente') + (h.servico_nome ? ' (' + h.servico_nome + ')' : ''); });
  return '✂️ Hoje: ' + lista.length + (lista.length === 1 ? ' horário' : ' horários') + ' — ' + prim.join(', ') + (lista.length > 4 ? '…' : '') +
    (pend ? '\n⏳ ' + pend + (pend === 1 ? ' pedido esperando' : ' pedidos esperando') + ' você confirmar.' : '') + '\nMande *agenda* para ver tudo.';
}

export function textoModelo(contas, hoje) {
  const l = contasUrgentes(contas.map(function (c) { return Object.assign({ tipo: 'conta', pago: false }, c); }), hoje);
  const partes = l.slice(0, 4).map(function (c) {
    return (c.descricao || 'Conta') + ' ' + brl(c.valor) + (c.data < hoje ? ' venceu ' + ddmm(c.data) : c.data === hoje ? ' vence hoje' : c.data === mais(hoje, 1) ? ' vence amanhã' : ' vence ' + ddmm(c.data));
  });
  return { lista: (partes.join(', ') + (l.length > 4 ? ' e mais ' + (l.length - 4) : '')).slice(0, 200), total: brl(l.reduce(function (a, c) { return a + Number(c.valor); }, 0)), qtd: l.length };
}

export async function rodarLembretes(env, max, agora) {
  const hoje = hojeSP(agora), desde = mais(hoje, -30), ate = mais(hoje, 3);
  const contas = (await sb(env, 'wa_lancamentos?tipo=eq.conta&pago=eq.false&sem_data=eq.false&data=gte.' + desde + '&data=lte.' + ate + '&select=telefone,descricao,valor,data&limit=5000')) || [];
  const porTel = {};
  const de = function (t) { return (porTel[t] = porTel[t] || { contas: [], horarios: [] }); };
  contas.forEach(function (c) { de(c.telefone).contas.push(c); });
  try {
    const negs = (await sb(env, 'negocios?robo_tel=not.is.null&select=id,robo_tel')) || [];
    if (negs.length) {
      const ini = new Date(hoje + 'T00:00:00-03:00').toISOString(), fim = new Date(new Date(hoje + 'T00:00:00-03:00').getTime() + 864e5).toISOString();
      const telDe = {}; negs.forEach(function (n) { telDe[n.id] = n.robo_tel; });
      const hor = (await sb(env, 'horarios?status=in.(pendente,confirmado)&periodo=ov.' + q('[' + ini + ',' + fim + ')') + '&select=negocio,periodo,status,cliente_nome,servico_nome&order=periodo')) || [];
      hor.forEach(function (h) { if (telDe[h.negocio]) de(telDe[h.negocio]).horarios.push(h); });
    }
  } catch (e) { await registrar(env, 'lembretes', 'agenda: ' + String(e && e.message || e).slice(0, 150)); }

  const ja = {}; ((await sb(env, 'wa_mensagens?id=like.' + q('lembrete:' + hoje + ':') + '*&select=id')) || []).forEach(function (r) { ja[r.id.split(':')[2]] = 1; });
  const candidatos = Object.keys(porTel).filter(function (t) { return !ja[t]; });
  if (!candidatos.length) return { ok: true, dia: hoje, enviados: 0, modelos: 0, faltam: 0 };
  const clis = (await sb(env, 'wa_clientes?telefone=in.(' + q(candidatos.map(function (t) { return '"' + t + '"'; }).join(',')) + ')&select=telefone,plano,criado_em')) || [];
  const fila = clis.filter(function (c) { return acesso(c, env).ok; }).map(function (c) { return c.telefone; });

  let enviados = 0, modelos = 0, nada = 0;
  for (const tel of fila.slice(0, max)) {
    const novo = await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: [{ id: 'lembrete:' + hoje + ':' + tel, telefone: tel }] });
    if (Array.isArray(novo) && !novo.length) continue; // outra chamada já pegou
    const x = porTel[tel];
    try {
      if (await janelaAberta(env, tel)) { if (await agenteDoDia(env, tel, textoAgendaHoje(x.horarios))) enviados++; else nada++; }
      else if (x.contas.length) {
        const t = textoModelo(x.contas, hoje);
        if (t.qtd) { await modelo(env, tel, 'resumo_contas', [t.lista, t.total]); modelos++; } else nada++;
      } else nada++;
    } catch (e) { await registrar(env, 'lembretes', 'falhou ' + tel.slice(0, 6) + '…: ' + String(e && e.message || e).slice(0, 150)); }
  }
  const r = { ok: true, dia: hoje, enviados: enviados, modelos: modelos, nada: nada, faltam: Math.max(0, fila.length - max) };
  await registrar(env, 'lembretes', JSON.stringify(r));
  return r;
}

export async function onRequestPost({ request, env }) {
  env = comUso(await comConfig(env));
  const cfg = ((await sb(env, 'wa_mensagens?id=eq.config:cron_chave&select=telefone').catch(function () { return []; })) || [])[0];
  const chave = request.headers.get('x-chave') || '';
  if (!cfg || String(cfg.telefone || '').length < 32 || chave !== cfg.telefone) return json({ ok: false }, 401);
  const pedido = parseInt(new URL(request.url).searchParams.get('max'), 10);
  const max = isNaN(pedido) ? 8 : Math.min(20, Math.max(0, pedido)); // max=0 só confere a ligação, sem mandar nada
  const r = await rodarLembretes(env, max);
  await gravarUso(env);
  return json(r);
}
export function onRequestGet() { return json({ ok: false }, 405); }
