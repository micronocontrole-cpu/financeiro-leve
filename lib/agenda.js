/* Micro no Controle — agenda online comandada pelo robô do WhatsApp.
   Usa as mesmas tabelas do link de agendamento (supabase/001_agenda.sql); o negócio do robô
   fica ligado ao número em negocios.robo_tel (supabase/006_agenda_robo.sql), sem login no app.
   As funções recebem ctx = { sb, texto, botoes, wa, modelo, lerPerfil, salvarPerfil } para não importar o webhook. */

import { pixCopiaECola } from './pix.js';

const SITE = 'https://micronocontrole.com';
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
const NOMES_DIA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

function sa(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function brl(n) { return 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.'); }
function hhmm(h, m) { return String(h).padStart(2, '0') + ':' + String(m || 0).padStart(2, '0'); }

export function slugDe(nome) {
  let s = sa(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36).replace(/-+$/, '');
  if (s.length < 3) s = (s + '-agenda').replace(/^-/, '');
  return s;
}

/* "corte 40 30min", "barba - R$ 30 - 20 min", "progressiva 150 2h", "sobrancelha 25,00 15m" */
export function lerServicos(texto) {
  const out = [];
  String(texto || '').replace(/^\s*servi[cç]os?\s*[:\-]?\s*/i, '').split(/\n|;|\|/).forEach(function (linha) {
    const l = linha.trim().replace(/^[-•*\d.)\s]+(?=[a-zà-ú])/i, '');
    if (!l) return;
    const m = l.match(/^(.+?)[\s:,\-–]+(?:r\$\s*)?(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:reais|real|r\$)?[\s,\-–]*(?:em\s+|de\s+|por\s+)?(?:(\d{1,3})\s*(?:min(?:utos?)?|m)\b|(\d)\s*h(?:oras?)?\s*(?:e\s*)?(\d{1,2})?\s*(?:min)?)\s*$/i);
    if (!m) return;
    const minutos = m[3] ? +m[3] : (+m[4] * 60 + (+m[5] || 0));
    const nome = m[1].replace(/[\s:,\-–]+$/, '').trim();
    if (nome.length < 2 || minutos < 5 || minutos > 600) return;
    out.push({ nome: nome.charAt(0).toUpperCase() + nome.slice(1, 60), preco: Math.round(parseFloat(m[2].replace(',', '.')) * 100) / 100, minutos: minutos });
  });
  return out;
}

/* "seg a sex 9h às 18h, sáb 8h às 13h" → [{dia, inicio, fim}] */
export function lerExpediente(texto) {
  let t = sa(texto).replace(/segunda(-feira)?/g, 'seg').replace(/terca(-feira)?/g, 'ter').replace(/quarta(-feira)?/g, 'qua').replace(/quinta(-feira)?/g, 'qui')
    .replace(/sexta(-feira)?/g, 'sex').replace(/sabados?/g, 'sab').replace(/domingos?/g, 'dom').replace(/\bdas?\b/g, ' ').replace(/\s+/g, ' ');
  const D = '(seg|ter|qua|qui|sex|sab|dom)';
  const re = new RegExp(D + '((?:\\s*(?:a|ate|-|à)\\s*' + D + ')?)((?:\\s*(?:,|e)\\s*' + D + ')*)\\s*:?\\s*(\\d{1,2})(?:[:h](\\d{2}))?\\s*h?\\s*(?:as|a|ate|-|à)\\s*(\\d{1,2})(?:[:h](\\d{2}))?', 'g');
  const out = []; let m;
  while ((m = re.exec(t))) {
    let dias = [DIAS.indexOf(m[1])];
    if (m[3]) { const a = DIAS.indexOf(m[1]), b = DIAS.indexOf(m[3]); dias = []; for (let d = a; ; d = (d + 1) % 7) { dias.push(d); if (d === b || dias.length > 7) break; } }
    if (m[4]) (m[4].match(/(seg|ter|qua|qui|sex|sab|dom)/g) || []).forEach(function (x) { dias.push(DIAS.indexOf(x)); });
    const ini = hhmm(+m[6], m[7]), fim = hhmm(+m[8], m[9]);
    if (+m[6] > 23 || +m[8] > 24 || fim <= ini) continue;
    dias.forEach(function (d) { out.push({ dia: d, inicio: ini, fim: fim }); });
  }
  return out;
}

export function textoExpediente(lista) {
  const por = {};
  lista.forEach(function (e) { (por[e.dia_semana != null ? e.dia_semana : e.dia] = por[e.dia_semana != null ? e.dia_semana : e.dia] || []).push(String(e.inicio).slice(0, 5) + '–' + String(e.fim).slice(0, 5)); });
  return [1, 2, 3, 4, 5, 6, 0].filter(function (d) { return por[d]; }).map(function (d) { return NOMES_DIA[d] + ' ' + por[d].join(', '); }).join(' · ') || 'nenhum dia';
}

/* hora local (America/Sao_Paulo, sem horário de verão) de um timestamptz */
export function quando(ts) {
  const d = new Date(new Date(ts).getTime() - 3 * 3600e3);
  return { dia: d.toISOString().slice(0, 10), hora: d.toISOString().slice(11, 16), semana: NOMES_DIA[d.getUTCDay()] };
}
export function inicioDe(periodo) { const m = String(periodo || '').match(/["\[(]?"?([^",]+)"?,/); return m ? m[1] : ''; }
function ddmm(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }

/* ---------- banco ---------- */
export async function negocioDe(env, ctx, tel) {
  try { return ((await ctx.sb(env, 'negocios?robo_tel=eq.' + encodeURIComponent(tel) + '&limit=1')) || [])[0] || null; }
  catch (e) { return null; }
}
export function linkAgenda(n) { return SITE + '/agendar/' + n.slug; }

export async function ativarAgenda(env, ctx, tel, cli, opcoes) {
  let n = await negocioDe(env, ctx, tel);
  if (n) return mostrarConfig(env, ctx, tel, n);
  const perfil = await ctx.lerPerfil(env, tel);
  const nome = (perfil.negocio || cli.nome || '').trim();
  if (nome.length < 2) return ctx.texto(env, tel, (opcoes && opcoes.semPedirServicos ? 'Guardei a lista, mas antes preciso do nome do negócio. ' : '') + 'Vamos criar sua agenda online! Primeiro, me diga o nome do negócio assim:\n*meu negócio é Barbearia do Zé*\n\nDepois mande *ativar agenda* de novo.');
  let slug = slugDe(nome), tentativa = 1;
  while (tentativa < 20) {
    const existe = ((await ctx.sb(env, 'negocios?slug=eq.' + slug + '&select=id&limit=1')) || []).length;
    if (!existe) break;
    tentativa++; slug = slugDe(nome).slice(0, 33) + '-' + tentativa;
  }
  n = ((await ctx.sb(env, 'negocios', { method: 'POST', headers: { Prefer: 'return=representation' },
    body: [{ slug: slug, nome: nome.slice(0, 80), whatsapp: tel.slice(-13), robo_tel: tel, aceitar_auto: false, antecedencia: 60, dias_a_frente: 30, passo: 15, espera_resposta: 240 }] })) || [])[0];
  // expediente padrão: segunda a sábado, 9h às 18h (o dono muda depois)
  await ctx.sb(env, 'expediente', { method: 'POST', body: [1, 2, 3, 4, 5, 6].map(function (d) { return { negocio: n.id, dia_semana: d, inicio: '09:00', fim: '18:00' }; }) });
  await ctx.texto(env, tel, '✅ Sua agenda online foi criada!\n🔗 ' + linkAgenda(n) + '\n\nComo funciona: seu cliente abre o link, escolhe o serviço, o dia e um horário livre. O pedido chega aqui para você *Confirmar* ou *Recusar*. Ninguém marca no mesmo horário de outro.');
  if (opcoes && opcoes.semPedirServicos) return ctx.texto(env, tel, 'Horário de funcionamento: deixei *segunda a sábado, 9h às 18h*. Para mudar, mande por exemplo:\n*funcionamento seg a sex 9h às 19h, sáb 8h às 13h*');
  return ctx.texto(env, tel, 'Agora falta me dizer seus *serviços*, um por linha, com preço e tempo. Copie e ajuste:\n\nserviços:\ncorte 40 30min\nbarba 30 20min\ncorte e barba 60 50min\n\nHorário: deixei *segunda a sábado, 9h às 18h*. Para mudar, mande por exemplo:\n*funcionamento seg a sex 9h às 19h, sáb 8h às 13h*');
}

async function mostrarConfig(env, ctx, tel, n) {
  const [serv, exp] = await Promise.all([
    ctx.sb(env, 'servicos?negocio=eq.' + n.id + '&ativo=eq.true&order=ordem,nome'),
    ctx.sb(env, 'expediente?negocio=eq.' + n.id)
  ]);
  return ctx.texto(env, tel, '📅 Sua agenda online:\n🔗 ' + linkAgenda(n) +
    '\n\n✂️ Serviços: ' + ((serv || []).length ? serv.map(function (s) { return s.nome + ' ' + brl(s.preco) + ' (' + s.minutos + ' min)'; }).join(' · ') : 'nenhum ainda — mande "serviços:" e a lista') +
    '\n🕘 Funcionamento: ' + textoExpediente(exp || []) +
    '\n\nComandos: *agenda de hoje*, *agenda de amanhã*, *serviços:* (lista nova), *funcionamento* (dias e horas).\n💡 Coloque o link na bio do Instagram e no status do WhatsApp.');
}

export async function salvarServicos(env, ctx, tel, lista) {
  const n = await negocioDe(env, ctx, tel);
  if (!n) return ctx.texto(env, tel, 'Primeiro crie sua agenda: mande *ativar agenda*.');
  if (!lista.length) return ctx.texto(env, tel, 'Não entendi os serviços. Mande um por linha, com nome, preço e tempo:\n\nserviços:\ncorte 40 30min\nbarba 30 20min');
  await ctx.sb(env, 'servicos?negocio=eq.' + n.id, { method: 'PATCH', body: { ativo: false } });
  await ctx.sb(env, 'servicos', { method: 'POST', body: lista.slice(0, 30).map(function (s, i) { return { negocio: n.id, nome: s.nome, preco: s.preco, minutos: s.minutos, ativo: true, ordem: i }; }) });
  return ctx.texto(env, tel, '✅ Serviços salvos:\n' + lista.map(function (s) { return '• ' + s.nome + ' — ' + brl(s.preco) + ' (' + s.minutos + ' min)'; }).join('\n') + '\n\nJá aparecem no seu link: ' + linkAgenda(n));
}

export async function salvarExpediente(env, ctx, tel, lista) {
  const n = await negocioDe(env, ctx, tel);
  if (!n) return ctx.texto(env, tel, 'Primeiro crie sua agenda: mande *ativar agenda*.');
  if (!lista.length) return ctx.texto(env, tel, 'Não entendi os horários. Exemplo:\n*funcionamento seg a sex 9h às 19h, sáb 8h às 13h*');
  await ctx.sb(env, 'expediente?negocio=eq.' + n.id, { method: 'DELETE' });
  await ctx.sb(env, 'expediente', { method: 'POST', body: lista.map(function (e) { return { negocio: n.id, dia_semana: e.dia, inicio: e.inicio, fim: e.fim }; }) });
  return ctx.texto(env, tel, '✅ Funcionamento salvo: ' + textoExpediente(lista));
}

export async function agendaDoDia(env, ctx, tel, diaIso) {
  const n = await negocioDe(env, ctx, tel);
  if (!n) return ctx.texto(env, tel, '📅 Você ainda não tem agenda online. Com ela, seus clientes marcam horário sozinhos por um link e o pedido chega aqui.\n\nPara criar, mande *ativar agenda*.');
  const ini = new Date(diaIso + 'T00:00:00-03:00').toISOString(), fim = new Date(new Date(diaIso + 'T00:00:00-03:00').getTime() + 864e5).toISOString();
  const l = (await ctx.sb(env, 'horarios?negocio=eq.' + n.id + '&status=in.(pendente,confirmado,atendido,bloqueio)&periodo=ov.' + encodeURIComponent('[' + ini + ',' + fim + ')') + '&order=periodo')) || [];
  const d = new Date(diaIso + 'T12:00:00Z');
  const titulo = '📅 ' + NOMES_DIA[d.getUTCDay()] + ', ' + ddmm(diaIso);
  if (!l.length) return ctx.texto(env, tel, titulo + ': nenhum horário marcado.\n🔗 Seu link: ' + linkAgenda(n));
  return ctx.texto(env, tel, titulo + '\n' + l.map(function (h) {
    const q = quando(inicioDe(h.periodo));
    return (h.status === 'pendente' ? '⏳ ' : '✅ ') + q.hora + ' ' + (h.cliente_nome || 'Bloqueado') + (h.servico_nome ? ' — ' + h.servico_nome : '') + (h.status === 'pendente' ? ' (esperando você confirmar)' : '');
  }).join('\n'));
}

/* Aviso de pedido novo (chamado por /api/agenda depois que o cliente pede pelo link) */
export async function avisarPedido(env, ctx, id) {
  const h = ((await ctx.sb(env, 'horarios?id=eq.' + id + '&limit=1')) || [])[0];
  if (!h || h.origem !== 'link') return { ok: false, motivo: 'nao' };
  if (Date.now() - new Date(h.criado_em).getTime() > 20 * 60e3) return { ok: false, motivo: 'antigo' };
  const n = ((await ctx.sb(env, 'negocios?id=eq.' + h.negocio + '&limit=1')) || [])[0];
  if (!n || !n.robo_tel) return { ok: true, motivo: 'app' };
  const novo = await ctx.sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: [{ id: 'aviso:' + id, telefone: n.robo_tel }] });
  if (Array.isArray(novo) && !novo.length) return { ok: true, motivo: 'repetido' };
  const q = quando(inicioDe(h.periodo));
  const resumo = (h.cliente_nome || 'Cliente') + ' quer ' + (h.servico_nome || 'um horário') + ' ' + q.semana + ' ' + ddmm(q.dia) + ' às ' + q.hora;
  const corpo = '📅 Novo pedido pelo seu link!\n' + resumo + (h.preco ? ' (' + brl(h.preco) + ')' : '') + (h.obs ? '\n📝 ' + h.obs : '') + '\n📱 ' + (h.cliente_fone || '');
  if (h.status === 'confirmado') { await ctx.texto(env, n.robo_tel, corpo.replace('Novo pedido', 'Horário marcado') + '\n\nJá entrou confirmado na sua agenda.'); return { ok: true }; }
  // Fora da janela de 24 h a Meta só entrega modelo aprovado (mensagem paga, poucos centavos)
  if (!(await ctx.janelaAberta(env, n.robo_tel)) && env.WA_MODELO_HORARIO) {
    await ctx.modelo(env, n.robo_tel, env.WA_MODELO_HORARIO, [h.cliente_nome || 'Cliente', h.servico_nome || 'um horário', q.semana + ' ' + ddmm(q.dia) + ' às ' + q.hora], ['hok:' + id, 'hno:' + id]);
    return { ok: true, via: 'modelo' };
  }
  await ctx.botoes(env, n.robo_tel, corpo + '\n\nO horário fica reservado por 4 horas esperando sua resposta.', [{ id: 'hok:' + id, titulo: '✅ Confirmar' }, { id: 'hno:' + id, titulo: '❌ Recusar' }]);
  return { ok: true };
}

/* Dono tocou em Confirmar/Recusar */
export async function responderPedido(env, ctx, tel, id, confirmar) {
  const n = await negocioDe(env, ctx, tel);
  const h = n && ((await ctx.sb(env, 'horarios?id=eq.' + encodeURIComponent(id) + '&negocio=eq.' + n.id + '&limit=1')) || [])[0];
  if (!h) return ctx.texto(env, tel, 'Não achei esse pedido.');
  if (h.status !== 'pendente') return ctx.texto(env, tel, 'Esse pedido já está como "' + h.status + '".' + (h.status === 'expirado' ? ' Passou o prazo de resposta e o horário foi liberado.' : ''));
  await ctx.sb(env, 'horarios?id=eq.' + h.id, { method: 'PATCH', body: { status: confirmar ? 'confirmado' : 'recusado', expira_em: null } });
  const q = quando(inicioDe(h.periodo));
  const fone = String(h.cliente_fone || '').replace(/\D/g, ''), para = (fone.length <= 11 ? '55' : '') + fone;
  const perfil = await ctx.lerPerfil(env, tel);
  let sinalTxt = '';
  if (confirmar && perfil.sinal && perfil.pix) {
    const v = perfil.sinal.pct ? Math.round(Number(h.preco || 0) * perfil.sinal.pct) / 100 : Number(perfil.sinal.valor || 0);
    if (v > 0) sinalTxt = '\n\nPara garantir seu horário, faça o sinal de ' + brl(v) + ' (o valor é descontado no dia).' + (perfil.sinalRegra ? '\n📌 ' + perfil.sinalRegra : '') + '\n\nPix copia e cola:\n' + pixCopiaECola(perfil.pix, perfil.negocio || n.nome, perfil.cidade || 'Brasil', v, 'SINAL');
  }
  const msg = confirmar
    ? 'Oi, ' + (h.cliente_nome || '') + '! Seu horário de ' + (h.servico_nome || 'atendimento') + ' está confirmado: ' + q.semana + ', ' + ddmm(q.dia) + ' às ' + q.hora + ', na ' + n.nome + '. Te espero! 😊' + sinalTxt
    : 'Oi, ' + (h.cliente_nome || '') + '! Infelizmente não consigo atender ' + q.semana + ' ' + ddmm(q.dia) + ' às ' + q.hora + '. Pode escolher outro horário aqui: ' + linkAgenda(n);
  if (confirmar) {
    // entra no financeiro como horário marcado (base para o lembrete de retorno do cliente)
    await ctx.sb(env, 'wa_lancamentos', { method: 'POST', body: [{ id: crypto.randomUUID(), telefone: tel, tipo: 'horario', valor: Number(h.preco || 0), nome: h.cliente_nome || null, descricao: h.servico_nome || null,
      data: q.dia, hora: q.hora, forma: null, categoria: null, sem_data: false, pago: false, recorrencia: 'nao', origem: 'agenda', texto: 'agenda:' + h.id }] }).catch(function () {});
  }
  return ctx.texto(env, tel, (confirmar ? '✅ Confirmado!' : '❌ Recusado, o horário foi liberado.') + '\n\nAvise ' + (h.cliente_nome || 'o cliente') + ' com um toque (abre o seu WhatsApp com a mensagem pronta):\nhttps://wa.me/' + para + '?text=' + encodeURIComponent(msg));
}
