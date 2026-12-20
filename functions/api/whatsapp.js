/* Micro no Controle — robô do WhatsApp (API oficial da Meta, sem intermediário).
   Recebe mensagens no webhook, transcreve áudio na própria Cloudflare (Workers AI),
   entende com regras fixas (lib/robo.js), pede confirmação com botões e guarda no Supabase.
   Variáveis (Cloudflare Pages › Settings › Variables, como segredo):
     WA_VERIFY_TOKEN, WA_APP_SECRET, WA_TOKEN, WA_PHONE_ID, SUPABASE_URL, SUPABASE_SERVICE_KEY
   Ligação de IA (Pages › Settings › Bindings › Workers AI): AI */
import { lerDocumento, lerTabelaPrecos } from '../../lib/documento.js';
import { assinarLink, lerLink } from '../../lib/link.js';
import { moverNumero, resumoDoNumero, conferirRetorno, normalizarTel, telNoTexto, destinoAtual } from '../../lib/conta.js';
import { contasPorSemana, textoSemanas, planilhaContas, conferenciaParaGuardar, idConferencia, resumoConferencia, textoConferencias, planilhaConferencias, conferenciasDoMes, mesPedido, nomeMes } from '../../lib/semana.js';
import { MIME_XLSX } from '../../lib/xlsx.js';
import { chavePix, pixCopiaECola } from '../../lib/pix.js';
import { resumoDoDia, mensagemDeVolta } from '../../lib/agentes.js';
import { pedidoSaldo, pedidoApelido, separarApelido, acharCliente, textoSaldo, resolverNome, apelidoDe, chave } from '../../lib/caderno.js';
import { lerProdutos, salvarCardapio, mostrarCardapio, abrirFecharCardapio, anotarPedido, mudarPedido, qrMesas, slugDoTel, linkCardapio } from '../../lib/cardapio.js';
import { negocioDe, linkAgenda, ativarAgenda, salvarServicos, salvarExpediente, agendaDoDia, responderPedido, lerServicos, lerExpediente } from '../../lib/agenda.js';
import { guardarTemporario, guardarArquivo, extensao, moverArquivo, apagarArquivos, arquivosDe, linkAssinado, pedidoDeArquivo, escolherLancamentos } from '../../lib/arquivos.js';
import { pedidoPromo, lerPromo, legendas, textoOferta, COMO_PROMO, telefoneBonito } from '../../lib/promo.js';
import { pedidoResposta, prepararResposta, negativa, ehDelivery, planoDelivery, mensagemCortesia, ehPlaquinha, linkPlaquinha, COMO_RESPONDER, DICAS_AVALIACAO } from '../../lib/avaliacao.js';
import { pedidoPerdao, textoPerdao, avisoPerdaoDoDia, avisoNotaEmpresa } from '../../lib/perdao.js';
import { pedidoPreco, textoPreco } from '../../lib/preco.js';
import { museLigado, museConfig, entenderFrase, lerExtratoMuse } from '../../lib/muse.js';
import { lerExtratoArquivo, lerExtratoTexto, pareceExtrato, conciliar, textoConciliacao, limparDesc } from '../../lib/extrato.js';
import { pareceNota, lerNota, lancamentoDaNota, limiteMEI, NOME_MODELO } from '../../lib/notas.js';
import { consultarCnpj, textoCnpj, limparCnpj, cnpjValido, formatarCnpj } from '../../lib/cnpj.js';
import { resumoCliques } from '../../lib/cliques.js';
import { textoFunil } from '../../lib/funil.js';
import { resumoDasn, textoDasn, pedidoDasn, tipoDito, anoDaDeclaracao, faseAvisoDasn, textoAvisoDasn } from '../../lib/dasn.js';
import { passoDesafio, ehDesafio, ehRecomecar } from '../../lib/desafio.js';
import { linhasDoArquivo, identificar, conferirMaquininha, conferirRepasses, conferirIFood, conferirIFoodConciliacao, conferirIFoodPedidos } from '../../lib/relatorios.js';
import { contaVencida, interpretar, resumoPendente, faltaAlgo, MENU, ehMenu, nichoDe, NICHOS, comando, textoFiado, textoResumo, devedores, idadeFiado, brl } from '../../lib/robo.js';

const GRAPH = 'https://graph.facebook.com/';
const LIMITE_TESTE = 30; // (antigo) só para referência em textos
export const DIAS_TESTE = 7;
const ASSINAR = 'https://pay.hotmart.com/B108619350I?off=k9v7dqdz'; // Essencial mensal (Hotmart)
export function linkAssinar(env) { return (env && env.HOTMART_CHECKOUT_URL) || ASSINAR; }
const PLANOS_ATIVOS = ['ativo', 'cortesia', 'essencial', 'completo'];

/* Quem pode anotar coisa nova. Consultas (resumo, contas, comprovantes, painel) continuam liberadas sempre. */
export function acesso(cli, env) {
  const p = (cli && cli.plano) || 'teste';
  if (PLANOS_ATIVOS.indexOf(p) >= 0) return { ok: true, plano: p };
  if (p === 'teste') {
    const dias = (Date.now() - new Date((cli && cli.criado_em) || Date.now()).getTime()) / 864e5;
    if (dias < DIAS_TESTE) return { ok: true, plano: p, resta: Math.max(1, Math.ceil(DIAS_TESTE - dias)) };
    return { ok: false, plano: p, msg: 'Seus ' + DIAS_TESTE + ' dias grátis terminaram. 🎉 Tudo o que você anotou continua guardado. Para continuar anotando, assine por R$ 29,99/mês: ' + linkAssinar(env) + '\n\nOu o plano anual, R$ 299,90 à vista (2 meses grátis): ' + SITE + '/assinar/anual\n\nO pagamento é pela Hotmart (cartão, Pix ou boleto). Use no pagamento este mesmo número de WhatsApp que eu libero sozinho.' };
  }
  if (p === 'atrasado') return { ok: false, plano: p, msg: 'O pagamento da sua assinatura ainda não caiu. Assim que a Hotmart confirmar, eu libero sozinho. Se precisar, pague por aqui: ' + linkAssinar(env) };
  return { ok: false, plano: p, msg: 'Sua assinatura está cancelada. Seus dados continuam guardados. Para voltar a anotar: ' + linkAssinar(env) };
}

/* Depois do teste: o que já foi anotado continua à vista (quem me deve, painel, planilhas) e as ferramentas grátis continuam.
   O trabalho do assistente (anotar, cobrar, resumo do dia, responder avaliação, arte, montar cardápio e agenda) pede assinatura.
   Cardápio já no ar fica aberto por mais GRACA_CARDAPIO dias depois do fim do teste, para o cliente do dono não dar com a porta fechada sem aviso. */
export const GRACA_CARDAPIO = 7;
export function diasAposTeste(cli) { return (Date.now() - new Date((cli && cli.criado_em) || Date.now()).getTime()) / 864e5 - DIAS_TESTE; }
export function cardapioLiberado(cli, env) {
  const a = acesso(cli, env);
  if (a.ok || a.plano === 'atrasado') return true;
  return a.plano === 'teste' && diasAposTeste(cli) < GRACA_CARDAPIO;
}
export function msgSoAssinante(cli, env) {
  const a = acesso(cli, env);
  if (a.ok) return '';
  const base = a.plano === 'teste' ? 'Essa função é do plano pago, e seus ' + DIAS_TESTE + ' dias grátis terminaram.' : (a.plano === 'atrasado' ? 'Essa função volta assim que o pagamento da assinatura cair.' : 'Essa função é do plano pago, e sua assinatura está cancelada.');
  return base + ' Tudo o que você anotou continua aqui: mande *quem me deve*, *painel* ou *planilha do ano* quando quiser.\n\nPara voltar a usar tudo: R$ 29,99/mês → ' + linkAssinar(env) + '\nOu o anual, R$ 299,90 (2 meses grátis): ' + SITE + '/assinar/anual\n\nNo pagamento, use este mesmo número de WhatsApp que eu libero sozinho.';
}

/* Perfil do negócio (nome, cidade, chave Pix, link do Google, e-mail): linha perfil:<tel> em wa_mensagens, JSON no campo telefone. */
export async function lerPerfil(env, tel) {
  try { const l = ((await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('perfil:' + tel) + '&select=telefone')) || [])[0]; return l ? JSON.parse(l.telefone) : {}; }
  catch (e) { return {}; }
}
export async function salvarPerfil(env, tel, novo) {
  const p = Object.assign(await lerPerfil(env, tel), novo || {});
  await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: [{ id: 'perfil:' + tel, telefone: JSON.stringify(p), criado_em: '2099-01-01T00:00:00Z' }] });
  return p;
}

/* ---------- utilidades ---------- */
export function hojeSP(agora) {
  return (agora || new Date()).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}
function hex(buf) { return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join(''); }
export async function assinaturaValida(segredo, corpo, cabecalho) {
  if (!segredo || !cabecalho || !cabecalho.startsWith('sha256=')) return false;
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const esperado = hex(await crypto.subtle.sign('HMAC', chave, new TextEncoder().encode(corpo)));
  const recebido = cabecalho.slice(7);
  if (esperado.length !== recebido.length) return false;
  let dif = 0; for (let i = 0; i < esperado.length; i++) dif |= esperado.charCodeAt(i) ^ recebido.charCodeAt(i);
  return dif === 0;
}
function base64(buf) {
  const b = new Uint8Array(buf); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}

/* ---------- Supabase (chave de serviço, só no servidor) ---------- */
export function sb(env, caminho, op) {
  op = op || {};
  return fetch(env.SUPABASE_URL + '/rest/v1/' + caminho, {
    method: op.method || 'GET',
    headers: Object.assign({ apikey: env.SUPABASE_SERVICE_KEY, Authorization: 'Bearer ' + env.SUPABASE_SERVICE_KEY, 'Content-Type': 'application/json' }, op.headers || {}),
    body: op.body ? JSON.stringify(op.body) : undefined
  }).then(async function (r) {
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { j = t; }
    if (!r.ok) throw new Error('supabase ' + r.status + ' ' + t.slice(0, 200));
    return j;
  });
}

/* Diagnóstico: guarda o último evento de cada tipo (uma linha por tipo, em wa_mensagens com id "diag:…").
   Lido em GET /api/whatsapp?diag=<WA_VERIFY_TOKEN>. Nunca derruba o robô. */
export function registrar(env, tipo, info) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return Promise.resolve();
  return sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: [{ id: 'diag:' + tipo, telefone: String(info || '').slice(0, 600), criado_em: new Date().toISOString() }] }).catch(function () {});
}

/* No Brasil a Meta às vezes entrega o celular sem o 9 (55 61 8225-4407). Para responder, usamos com o 9. */
export function numeroBR(n) {
  const s = String(n || '').replace(/\D/g, '');
  const m = s.match(/^55(\d{2})([6-9]\d{7})$/);
  return m ? '55' + m[1] + '9' + m[2] : s;
}

/* ---------- quantas mensagens o robô manda (desde 01/10/2026 a Meta cobra a partir de 1.000 por mês) ----------
   uso:<tel>:<AAAA-MM> = mensagens enviadas a esse cliente no mês; uso:total:<AAAA-MM> = todas. */
export const PRECO_MSG = 0.035; // R$ por mensagem depois das 1.000 grátis (tarifa de utilidade no Brasil, out/2026)
export function comUso(env) { return Object.assign({}, env, { _uso: {} }); }
export async function gravarUso(env) {
  const uso = env && env._uso; if (!uso) return;
  const tels = Object.keys(uso); if (!tels.length) return;
  const mes = hojeSP().slice(0, 7), total = tels.reduce(function (a, t) { return a + uso[t]; }, 0);
  const ids = tels.map(function (t) { return 'uso:' + t + ':' + mes; }).concat(['uso:total:' + mes]);
  try {
    const atuais = (await sb(env, 'wa_mensagens?id=in.(' + encodeURIComponent(ids.map(function (i) { return '"' + i + '"'; }).join(',')) + ')&select=id,telefone')) || [];
    const ja = {}; atuais.forEach(function (r) { ja[r.id] = parseInt(r.telefone, 10) || 0; });
    await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: tels.map(function (t) { const id = 'uso:' + t + ':' + mes; return { id: id, telefone: String((ja[id] || 0) + uso[t]), criado_em: '2099-01-01T00:00:00Z' }; })
        .concat([{ id: 'uso:total:' + mes, telefone: String((ja['uso:total:' + mes] || 0) + total), criado_em: '2099-01-01T00:00:00Z' }]) });
  } catch (e) { /* contar não pode derrubar o robô */ }
  env._uso = {};
}
export async function textoUso(env, mes) {
  const l = (await sb(env, 'wa_mensagens?id=like.' + encodeURIComponent('uso:') + '*' + encodeURIComponent(':' + mes) + '&select=id,telefone')) || [];
  let total = 0; const por = [];
  l.forEach(function (r) { const n = parseInt(r.telefone, 10) || 0, t = r.id.split(':')[1]; if (t === 'total') total = n; else por.push({ tel: t, n: n }); });
  por.sort(function (a, b) { return b.n - a.n; });
  const pagas = Math.max(0, total - 1000), media = por.length ? total / por.length : 0;
  return '📊 Mensagens do robô em ' + mes.slice(5) + '/' + mes.slice(0, 4) + ': ' + total + ' (1.000 grátis)\n💰 Custo estimado na Meta: ' + brl(pagas * PRECO_MSG) +
    '\n👥 ' + por.length + ' clientes · média ' + media.toFixed(0) + ' por cliente (≈ ' + brl(media * PRECO_MSG) + ' cada, sem contar as grátis)' +
    (por.length ? '\n\nQuem mais usa:\n' + por.slice(0, 10).map(function (x) { return '• ' + x.tel + ': ' + x.n; }).join('\n') : '');
}

/* ---------- envio pelo WhatsApp ---------- */
async function wa(env, para, mensagem) {
  const r = await fetch(GRAPH + (env.WA_GRAPH_VERSION || 'v25.0') + '/' + env.WA_PHONE_ID + '/messages', {
    method: 'POST', headers: { Authorization: 'Bearer ' + env.WA_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ messaging_product: 'whatsapp', recipient_type: 'individual', to: numeroBR(para) }, mensagem))
  });
  if (r.ok && env._uso) { const k = numeroBR(para); env._uso[k] = (env._uso[k] || 0) + 1; }
  if (!r.ok) {
    const t = await r.text().catch(function () { return ''; });
    console.log('erro envio', r.status, t.slice(0, 300));
    await registrar(env, 'envio', r.status + ' ' + t.slice(0, 500));
  } else await registrar(env, 'enviada', 'ok para ' + numeroBR(para).slice(0, 6) + '…');
  return r;
}
export const texto = function (env, para, corpo) { return wa(env, para, { type: 'text', text: { body: (String(corpo || '').trim() || 'Pronto.').slice(0, 4096), preview_url: false } }); };
export const botoes = function (env, para, corpo, lista) {
  return wa(env, para, { type: 'interactive', interactive: { type: 'button', body: { text: corpo.slice(0, 1024) },
    action: { buttons: lista.slice(0, 3).map(function (b) { return { type: 'reply', reply: { id: b.id, title: b.titulo.slice(0, 20) } }; }) } } });
};
const listaOpcoes = function (env, para, corpo, botao, linhas) {
  return wa(env, para, { type: 'interactive', interactive: { type: 'list', body: { text: corpo.slice(0, 1024) },
    action: { button: botao.slice(0, 20), sections: [{ title: 'Escolha', rows: linhas.slice(0, 10).map(function (l) { return { id: l.id.slice(0, 200), title: l.titulo.slice(0, 24), description: (l.desc || '').slice(0, 72) }; }) }] } } });
};

/* Botão com link (abre a página de escanear já com o número do cliente) */
/* Mensagem de modelo aprovado (fora da janela de 24 h). params = textos {{1}}…; payloads = um por botão de resposta rápida */
export function modelo(env, para, nome, params, payloads) {
  const comp = [{ type: 'body', parameters: (params || []).map(function (p) { return { type: 'text', text: String(p).slice(0, 200) }; }) }];
  (payloads || []).forEach(function (p, i) { comp.push({ type: 'button', sub_type: 'quick_reply', index: String(i), parameters: [{ type: 'payload', payload: p }] }); });
  return wa(env, para, { type: 'template', template: { name: nome, language: { code: 'pt_BR' }, components: comp } });
}
/* O cliente falou com o robô nas últimas ~23 h? (só aí dá para mandar mensagem livre de graça) */
export async function janelaAberta(env, tel) {
  try {
    const l = ((await sb(env, 'wa_mensagens?telefone=eq.' + encodeURIComponent(tel) + '&id=like.wamid*&order=criado_em.desc&limit=1&select=criado_em')) || [])[0];
    return !!l && Date.now() - new Date(l.criado_em).getTime() < 23 * 3600e3;
  } catch (e) { return true; }
}
export const ctxRobo = { sb: sb, texto: function (e, p, c) { return texto(e, p, c); }, botoes: function (e, p, c, l) { return botoes(e, p, c, l); },
  modelo: function (e, p, n, a, b) { return modelo(e, p, n, a, b); }, janelaAberta: function (e, t) { return janelaAberta(e, t); },
  lerPerfil: function (e, t) { return lerPerfil(e, t); }, salvarPerfil: function (e, t, n) { return salvarPerfil(e, t, n); },
  registrar: function (e, t, i) { return registrar(e, t, i); } };

/* Links pessoais (painel, pedidos, escanear): assinados com a versão "links" do perfil.
   "cancelar meus links" sobe a versão e derruba todos os links antigos de uma vez. */
export async function linkPessoal(env, tel, finalidade, dias) {
  const p = await lerPerfil(env, numeroBR(tel));
  return assinarLink(env.WA_APP_SECRET, numeroBR(tel), finalidade, dias, +p.links || 0);
}
export async function linkDoCliente(env, token, finalidade) {
  const l = await lerLink(env.WA_APP_SECRET, token, finalidade);
  if (!l) return null;
  const p = await lerPerfil(env, l.tel);
  return (+p.links || 0) === l.versao ? l.tel : null;
}
async function cancelarLinks(env, tel) {
  const p = await lerPerfil(env, tel);
  await salvarPerfil(env, tel, { links: (+p.links || 0) + 1 });
  return texto(env, tel, '🔒 Pronto: todos os seus links antigos (painel, painel de pedidos e escanear) pararam de funcionar agora, em qualquer celular ou computador.\n\nPara abrir de novo, peça um link novo: *relatório* (painel) ou *painel de pedidos*.\n\nOs links da sua agenda e do seu cardápio, que são para os seus clientes, continuam iguais.');
}

export async function botaoPainel(env, para, corpo) {
  if (!env.WA_APP_SECRET) return texto(env, para, 'O painel ainda não está disponível.');
  const t = await linkPessoal(env, para, 'painel', 30);
  return wa(env, para, { type: 'interactive', interactive: { type: 'cta_url', body: { text: corpo.slice(0, 1024) },
    action: { name: 'cta_url', parameters: { display_text: '📊 Abrir meu painel', url: SITE + '/painel/#t=' + t } } } });
}

/* Comandos de cadastro e conta. Devolve undefined se a frase não for um deles. */
function semAcento(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); }
async function comandoConfig(env, tel, cli, fala) {
  const t = semAcento(fala).replace(/[?!.]+$/, '');
  // divulgar uma promoção: "promoção: bolo de pote 3 por 20 até sábado"
  const soAss = msgSoAssinante(cli, env);
  const pPromo = pedidoPromo(fala);
  if (pPromo) return soAss ? texto(env, tel, soAss) : criarPromo(env, tel, pPromo.texto, null);
  // responder avaliação do Google: "responder avaliação da Maria: demorou muito"
  const pAval = pedidoResposta(fala);
  if (pAval && soAss) return texto(env, tel, soAss);
  if (pAval) {
    if (pAval.texto.length < 3) return texto(env, tel, COMO_RESPONDER);
    const perfil = await lerPerfil(env, tel);
    const r = await prepararResposta(env, pAval, perfil.negocio || cli.nome, telefoneBonito(tel));
    registrar(env, 'resp_avaliacao', r.ia ? 'ia' : 'modelo');
    if (negativa(pAval.texto, pAval.estrelas) && ehDelivery(pAval.texto)) {
      const slug = await slugDoTel(env, ctxRobo, tel);
      await texto(env, tel, planoDelivery(pAval) + '\n\nAs próximas duas mensagens são para copiar 👇');
      await texto(env, tel, r.texto);
      return texto(env, tel, mensagemCortesia(pAval, perfil.negocio || cli.nome, slug ? linkCardapio(slug) : ''));
    }
    await texto(env, tel, '✍️ Resposta pronta' + (negativa(pAval.texto, pAval.estrelas) ? ' (é uma crítica: respondi com calma, sem discutir, chamando para resolver no privado)' : '') +
      '. Confira, mude o que quiser, copie a próxima mensagem e cole em *Responder* na avaliação do Google 👇');
    return texto(env, tel, r.texto);
  }
  // caderno do fiado: "quanto o Zé deve?", "Zé = José da Silva", "caderno"
  const pSaldo = pedidoSaldo(fala);
  if (pSaldo) return consultarSaldo(env, tel, pSaldo);
  const pApel = pedidoApelido(fala);
  if (pApel) return salvarApelido(env, tel, pApel);
  if (/^(meu |o |abrir (o )?)?(caderno|caderneta)( do fiado| de fiado)?$|^(tela do |tela de )?(balcao|fiado no balcao)$|^tela do fiado$/.test(t)) return botaoCaderno(env, tel);
  // precificador: "preço: custo 5,50, iFood 27%" (só "preço" sozinho continua sendo o preço da assinatura)
  const pPreco = pedidoPreco(fala);
  if (pPreco && (pPreco.custo > 0 || /^(calcul|precific|quanto)/.test(t))) { await registrar(env, 'preco', String(pPreco.custo)); return texto(env, tel, textoPreco(pPreco)); }
  // perdão das dívidas do MEI: semáforo dos DAS de jan a jun/2027
  if (pedidoPerdao(fala)) {
    const [lp, pp] = await Promise.all([lancamentosDe(env, tel), lerPerfil(env, tel)]);
    await registrar(env, 'perdao', '');
    return texto(env, tel, textoPerdao(lp, hojeSP(), pp));
  }
  // declaração anual do MEI (DASN-SIMEI): "declaração", "declaração anual 2026", "dasn"
  const pDasn = pedidoDasn(fala);
  if (pDasn) return responderDasn(env, tel, pDasn.ano);
  const tDito = tipoDito(fala);
  if (tDito) {
    await salvarPerfil(env, tel, { tipoDasn: tDito });
    return texto(env, tel, '✅ Anotado: ' + (tDito === 'comercio' ? 'comércio (vendas de produtos ou comida)' : tDito === 'servico' ? 'prestação de serviços' : 'comércio e serviços. Vendas com palavras como "conserto", "corte" ou "aula" eu separo como serviço') + '.\n\nMande *declaração* para ver os valores da declaração anual do MEI.');
  }
  if (/^((ativar|criar|quero|fazer|montar|configurar)( a| minha| uma)? agenda( online)?|agenda online|(meu )?link (de|da) agenda(mento)?|minha agenda online)$/.test(t)) return soAss ? texto(env, tel, soAss) : ativarAgenda(env, ctxRobo, tel, cli);
  if (/^(?:meu |o |link (?:do|de) )?(?:cardapio|catalogo)(?: digital| online)?$|^(?:ativar|criar|montar|fazer|quero) (?:o |meu |um )?(?:cardapio|catalogo)(?: digital| online)?$/.test(t)) return soAss ? texto(env, tel, soAss) : mostrarCardapio(env, ctxRobo, tel);
  if (/^(?:cardapio|catalogo|produtos)\s*[:\n-]/.test(t)) return soAss ? texto(env, tel, soAss) : salvarCardapio(env, ctxRobo, tel, cli, lerProdutos(fala));
  let mQr = t.match(/^(?:gerar |quero |meu |os |o )?(?:qr ?codes?|qrcodes?|qr)(?: (?:das|para as|pras|de) mesas| mesas?)?\s*(\d{1,2})?(?: mesas)?$/);
  if (mQr) return soAss ? texto(env, tel, soAss) : qrMesas(env, ctxRobo, tel, mQr[1] ? +mQr[1] : 10);
  if (/^(painel (de|dos) pedidos|meus pedidos|pedidos|tela da cozinha|cozinha)$/.test(t)) {
    const tk = await linkPessoal(env, tel, 'pedidos', 30);
    return wa(env, tel, { type: 'interactive', interactive: { type: 'cta_url', body: { text: '📟 Painel de pedidos: deixe aberto no celular ou tablet da cozinha. Cada pedido novo toca um aviso, com a mesa e as observações. O link é só seu e vale 30 dias.' },
      action: { name: 'cta_url', parameters: { display_text: '📟 Abrir painel', url: SITE + '/pedidos/#t=' + tk } } } });
  }
  if (/^(fechar|pausar) (o )?cardapio$/.test(t)) return abrirFecharCardapio(env, ctxRobo, tel, false);
  if (/^(abrir|reabrir) (o )?cardapio$/.test(t)) return soAss ? texto(env, tel, soAss) : abrirFecharCardapio(env, ctxRobo, tel, true);
  if (/^servi[c]?os?\s*[:\n-]/.test(t) || /^servicos\s*$/.test(t)) return soAss ? texto(env, tel, soAss) : salvarServicos(env, ctxRobo, tel, lerServicos(fala));
  if (/^(horario de funcionamento|funcionamento|expediente|atendo|abro)\b/.test(t)) return soAss ? texto(env, tel, soAss) : salvarExpediente(env, ctxRobo, tel, lerExpediente(fala));
  let mAg = t.match(/^(?:minha |a )?agenda(?: de| da| pra| para)?(?: (hoje|amanha|depois de amanha))?$|^(?:meus )?horarios(?: de)?(?: (hoje|amanha))?$|^(?:quem|o que) (?:tem|vem) (hoje|amanha)$/);
  if (mAg) {
    const qual = mAg[1] || mAg[2] || mAg[3] || 'hoje', base = new Date(hojeSP() + 'T12:00:00Z');
    base.setUTCDate(base.getUTCDate() + (qual === 'amanha' ? 1 : qual === 'depois de amanha' ? 2 : 0));
    return agendaDoDia(env, ctxRobo, tel, base.toISOString().slice(0, 10));
  }
  if (/^(cancelar|sair de|desligar|bloquear|trocar|invalidar) (todos )?(os )?(meus )?links?$|^(sair de todos os links|alguem pegou meu link)$/.test(t)) return cancelarLinks(env, tel);
  if (/^(minhas )?contas (por|da|desta|dessa|de|na) semana$|^contas semana a semana$|^semana das contas$/.test(t)) return contasDaSemana(env, tel, false);
  if (/^(planilha|tabela|excel) (de |das |dos )?(contas|boletos|contas a pagar|vencimentos)( (da|por|de) semana)?$/.test(t)) return contasDaSemana(env, tel, true);
  if (ehDesafio(t) || ehRecomecar(t)) return desafio(env, tel, cli, ehRecomecar(t));
  if (/^(lembrete|lembrar|aviso|me lembra|me avisa)( d[oe]| para pagar o| pra pagar o)? (das|guia do mei|imposto do mei)$|^(das|guia do das)$/.test(t))
    return wa(env, tel, { type: 'interactive', interactive: { type: 'cta_url', body: { text: '🏛️ *DAS do MEI: vence todo dia 20*\n\nToque abaixo, escolha o dia do aviso e o calendário do seu celular passa a lembrar todo mês (e da declaração anual, até 31 de maio). Funciona no Android e no iPhone.\n\nO valor da guia sai no app MEI ou em gov.br/mei.' },
      action: { name: 'cta_url', parameters: { display_text: 'Pôr o lembrete', url: SITE + '/ferramentas/lembrete-das/' } } } });
  if (/^(fazer |gerar |emitir |criar |quero (fazer )?)?(um |uma |o )?(recibo|orcamento)s?( em pdf)?$/.test(t))
    return wa(env, tel, { type: 'interactive', interactive: { type: 'cta_url', body: { text: '🧾 *Recibo e orçamento em PDF*\n\nPreencha no celular, com o nome do seu negócio, os itens e o valor (o recibo já sai com o valor por extenso). Toque em Enviar e mande o PDF direto no WhatsApp do seu cliente.\n\nÉ grátis e o que você digita fica no seu celular.' },
      action: { name: 'cta_url', parameters: { display_text: 'Fazer recibo', url: SITE + '/ferramentas/recibo/' } } } });
  if (/^(minhas |as |ver |quero (as )?)?(planilhas|modelos( de planilhas?)?|planilhas prontas)$/.test(t))
    return botaoPainel(env, tel, '📊 Suas planilhas ficam no painel, na parte *Planilhas*:\n• já preenchidas com o que você anotou aqui: contas por semana, quem me deve, seu ano mês a mês (com a declaração anual do MEI) e o pacote do mês para o contador (já com os lançamentos para o sistema contábil);\n• e 7 modelos prontos (Gestão do Mês, Preço e Margem, Estoque, MEI em Dia, Fechamento de Caixa e mais).\n\nPor aqui também mando: *planilha de contas*, *planilha do fiado* ou *planilha do ano*.');
  if (/^(planilha|tabela|excel) (do |de |dos )?(fiado|fiados|quem me deve|devedores)$/.test(t)) {
    const hj = hojeSP();
    return (await enviarPlanilha(env, tel, 'fiado', '', 'fiado-' + hj + '.xlsx', '📎 Quem me deve: quanto cada cliente comprou fiado, já pagou e ainda deve, com os movimentos.')) || texto(env, tel, 'Não consegui gerar agora.');
  }
  if (/^(planilha|tabela|excel|resumo|faturamento) (do |de )?(ano|meu ano|ano todo)( mes a mes)?$|^(meu )?faturamento do ano$/.test(t)) {
    const ano = hojeSP().slice(0, 4);
    return (await enviarPlanilha(env, tel, 'ano', '&ano=' + ano, 'ano-' + ano + '.xlsx', '📎 Seu ' + ano + ' mês a mês: vendido, dinheiro que entrou, gastos, pra casa e quanto sobrou.')) || texto(env, tel, 'Não consegui gerar agora.');
  }
  // pacote do mês para o contador (a mesma planilha do painel): "planilha do mês", "pacote do contador", "manda o pacote do mês passado"
  if (/^((a |minha |o |meu )?(planilha|pacote|relatorio)( (do|de|pro|para o|pra o))? (mes|mes passado|contador)( (do|de) mes( passado)?)?|(manda|mande|mandar|envia|envie|enviar|gera|gerar)( o| a)? (pacote|planilha)( (do|de|pro|para o|pra o))? (contador|mes)( (do|de) mes( passado)?)?( passado)?)$/.test(t)) {
    const hj = hojeSP(); let mes = hj.slice(0, 7);
    if (/passado/.test(t)) { const d = new Date(hj + 'T12:00:00Z'); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); mes = d.toISOString().slice(0, 7); }
    return (await enviarPlanilha(env, tel, 'pacote', '&mes=' + mes, 'pacote-contador-' + mes + '.xlsx', '📎 Pacote de ' + mes.slice(5) + '/' + mes.slice(0, 4) + ' para o contador: o resumo do mês, todos os lançamentos (vendas, gastos, contas e pra casa) e uma aba pronta para importar no sistema contábil. É só encaminhar para ele.')) || texto(env, tel, 'Não consegui gerar agora.');
  }
  if (/^(minhas |as )?(conciliac(ao|oes)|conferencias?( do banco)?|extratos conferidos)( d[oae]s?\b.*| \d{1,2}\/\d{2,4})?$/.test(t)) return conferencias(env, tel, fala);
  if (/\b(troquei|mudei|perdi|roubaram|clonaram|bloquearam)\b.{0,25}\b(numero|chip|celular|whatsapp|telefone|linha)\b|\bnumero antigo\b|^(trocar|mudar) (de |o |meu )?(numero|whatsapp|chip)/.test(t) && !/\d+ ?(reais|conto|pila)|r\$/.test(t))
    return pedirTrocaNumero(env, tel, cli, fala);
  if (/^(meu |o )?(relatorio|relatorios|painel|planilha|minha planilha|ver tudo|dashboard|extrato do mes|meus numeros)$/.test(t))
    return botaoPainel(env, tel, '📊 Seu painel: resumo do mês, contas, fiado, comprovantes e planilha para baixar. O link é só seu, vale 30 dias, e não precisa de senha.');
  if (/^(como (eu )?(faco para |faco pra |posso )?cancel(o|ar)( a assinatura| o plano| minha assinatura| meu plano)?|cancelar( a| minha| o| meu)? (assinatura|plano)|quero cancelar( a assinatura| o plano| minha assinatura)|cancelamento|renova sozinho|renovacao( automatica)?|como funciona a renovacao)\??$/.test(t))
    return texto(env, tel, '📄 *Cancelar é simples e sem multa:* pela própria Hotmart, a qualquer momento. Entre em consumer.hotmart.com (Minhas compras) ou use o link do e-mail da compra.\n\n🔁 A assinatura renova sozinha na mesma data (todo mês ou todo ano) enquanto não for cancelada.\n\n↩️ Comprou há menos de 7 dias e se arrependeu? Peça o reembolso lá mesmo.\n\n📦 O que você anotou continua guardado. Quer levar tudo? Mande *planilha do ano* e eu te mando o Excel.\n\n(Queria apagar uma anotação? Use o botão ↩️ Desfazer que vem junto dela.)');
  if (/^(minha assinatura|meu plano|assinatura|plano|assinar|quero assinar|pagar assinatura|como assino|quanto custa|preco|valor)$/.test(t)) {
    const a = acesso(cli, env);
    if (PLANOS_ATIVOS.indexOf(a.plano) >= 0) return texto(env, tel, '✅ Sua assinatura está ativa. Obrigado por usar o Micro no Controle!');
    if (a.ok) return texto(env, tel, '🎁 Você está no teste grátis: falta' + (a.resta > 1 ? 'm ' + a.resta + ' dias' : ' 1 dia') + '. Para assinar por R$ 29,99/mês: ' + linkAssinar(env) + '\n\nOu o plano anual, R$ 299,90 à vista (2 meses grátis): ' + SITE + '/assinar/anual\n\nO pagamento é pela Hotmart (cartão, Pix ou boleto). Use no pagamento este mesmo número de WhatsApp que eu libero sozinho na hora.');
    return texto(env, tel, a.msg);
  }
  let m = fala.match(/^\s*ativar\s+([\w.+-]+@[\w-]+\.[\w.]+)\s*$/i);
  if (m) return ativarPorEmail(env, tel, m[1].toLowerCase());
  m = fala.match(/^\s*(?:a\s+)?(?:minha\s+)?chave\s+(?:do\s+)?pix\s*(?:é|e|eh|:|=)?\s*(.+)$/i);
  if (m) {
    const k = chavePix(m[1]);
    if (!k) return texto(env, tel, 'Não reconheci essa chave. Pode ser CPF, CNPJ, celular, e-mail ou chave aleatória. Ex.: "minha chave pix é 61999990000".');
    await salvarPerfil(env, tel, { pix: k });
    return texto(env, tel, '✅ Chave Pix salva: ' + k + '\nAgora, quando você tocar em *Cobrar* no fiado, eu mando o Pix copia e cola com o valor certinho.' +
      ((await lerPerfil(env, tel)).negocio ? '' : '\n\nMe diga também o nome do negócio: "meu negócio é Barbearia do Zé".'));
  }
  m = fala.match(/^\s*(?:o\s+)?(?:meu\s+neg[oó]cio|nome\s+do\s+neg[oó]cio|minha\s+empresa|minha\s+loja)\s*(?:é|e|eh|se chama|:)\s*(.{2,40})$/i);
  if (m) {
    let nome = m[1].trim();
    if (nome === nome.toLowerCase()) nome = nome.replace(/(^|\s)([a-zà-ú])/g, function (x, e, l) { return e + l.toUpperCase(); }).replace(/\s(D[aoe]s?|E)\s/g, function (x) { return x.toLowerCase(); });
    await salvarPerfil(env, tel, { negocio: nome });
    await sb(env, 'negocios?robo_tel=eq.' + encodeURIComponent(tel), { method: 'PATCH', body: { nome: nome.slice(0, 80) } }).catch(function () {});
    return texto(env, tel, '✅ Anotei: ' + nome + '. Vou usar esse nome nas cobranças, nos pedidos de avaliação e na sua agenda online.');
  }
  m = fala.match(/(https?:\/\/(?:g\.page|maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.[a-z.]+|search\.google\.com|g\.co)\/\S+)/i);
  if (m && /google|avalia/i.test(fala + m[1])) {
    await salvarPerfil(env, tel, { google: m[1] });
    return texto(env, tel, '✅ Link do Google salvo! Agora, quando você anotar uma venda ou horário com o nome do cliente, eu ofereço o botão *⭐ Pedir avaliação* e mando a mensagem pronta para você encaminhar. Também dá para mandar "pedir avaliação para Maria" quando quiser, ou *plaquinha* para receber a placa com QR code para o balcão.\n\nRegra do Google: peça para todos os clientes do mesmo jeito, sem oferecer brinde ou desconto em troca de nota.');
  }
  if (ehPlaquinha(t)) {
    const perfil = await lerPerfil(env, tel);
    if (!perfil.google) return pedirAvaliacao(env, tel, cli, '');
    return texto(env, tel, '⭐ Sua plaquinha com QR code para o balcão já está montada com o seu link do Google. Abra, escolha a cor e baixe para imprimir (A6, cabe num display de acrílico):\n' + linkPlaquinha(SITE, perfil.google, perfil.negocio || cli.nome) +
      '\n\nRegra do Google: a plaquinha pode pedir avaliação para todos, mas não pode oferecer nada em troca (desconto, brinde, sobremesa).');
  }
  m = t.match(/^(?:pedir |pede |mandar |manda )?(?:uma )?avaliac(?:ao|oes)(?: (?:pra|para|pro|do|da|de) (.{2,40}))?$/);
  if (!m && /^(?:como )?(?:aumentar|melhorar|subir) (?:a |minha |minhas |as )?(?:nota|avaliac\w*)/.test(t)) {
    if ((await lerPerfil(env, tel)).google) return texto(env, tel, DICAS_AVALIACAO);
    await texto(env, tel, DICAS_AVALIACAO);
    return pedirAvaliacao(env, tel, cli, '');
  }
  if (m) return pedirAvaliacao(env, tel, cli, m[1] ? ((fala.match(/(?:pra|para|pro|do|da|de)\s+([^?!.]{2,40})[?!.]*\s*$/i) || [])[1] || '') : '');
  if (/^(falar com (um |uma )?)?(atendente|humano|pessoa|suporte|ajuda humana|atendimento)$/.test(t)) return pedirAtendente(env, tel, cli, fala);
  if (/^(apagar|excluir|deletar) (meus dados|tudo|minha conta|meu cadastro)$/.test(t))
    return botoes(env, tel, '⚠️ Isso apaga para sempre tudo o que você anotou comigo: vendas, gastos, contas, fiado, comprovantes e o cadastro do negócio. Não dá para desfazer.\n\nQuer mesmo apagar?', [{ id: 'apagartudo:sim', titulo: '🗑️ Apagar tudo' }, { id: 'naoapagar:x', titulo: '✖️ Não apagar' }]);
  m = fala.match(/^\s*regra\s+do\s+sinal\s*[:\-]?\s*(.*)$/i);
  if (m) {
    const regra = m[1].trim().slice(0, 160);
    if (soAss) return texto(env, tel, soAss);
    if (!regra || /^(nenhuma|tirar|apagar|sem regra)$/i.test(regra)) { await salvarPerfil(env, tel, { sinalRegra: '' }); return texto(env, tel, '✅ Regra do sinal apagada.'); }
    await salvarPerfil(env, tel, { sinalRegra: regra });
    return texto(env, tel, '✅ Regra salva. Ela vai escrita junto com o Pix do sinal, antes do cliente pagar:\n\n📌 ' + regra);
  }
  m = t.match(/^(?:cobrar |pedir )?sinal(?: de)?\s*(?:r\$\s*)?(\d{1,4}(?:[.,]\d{1,2})?)\s*(%|por ?cento|reais)?$/);
  if (m || /^(sem sinal|tirar sinal|nao cobrar sinal)$/.test(t)) {
    const sinal = m ? (m[2] && /%|cento/.test(m[2]) ? { pct: Math.min(100, parseFloat(m[1].replace(',', '.'))) } : { valor: parseFloat(m[1].replace(',', '.')) }) : null;
    const perfil = await salvarPerfil(env, tel, { sinal: sinal });
    if (!sinal) return texto(env, tel, '✅ Sem sinal: a confirmação do horário vai sem cobrança.');
    return texto(env, tel, '✅ Sinal salvo: ' + (sinal.pct ? sinal.pct + '% do serviço' : brl(sinal.valor)) + '. Quando você confirmar um horário, a mensagem para o cliente já vai com o Pix copia e cola do sinal.' +
      (perfil.sinalRegra ? '' : '\n\n📌 Quer deixar a regra escrita antes do Pix? Mande, com as suas palavras: *regra do sinal: desmarcando com 24h de antecedência, o sinal vale para remarcar*') +
      (perfil.pix ? '' : '\n\n⚠️ Falta sua chave Pix: mande *minha chave pix é …*'));
  }
  m = fala.match(/^\s*(?:o\s+)?(?:meu\s+|nosso\s+)?cnpj\s*(?:é|e|eh|:|=|n[ºo°.]*)?\s*([0-9A-Za-z][0-9A-Za-z.\/\- ]{12,22})\s*$/i);
  if (m && limparCnpj(m[1]).length === 14) return salvarCnpj(env, tel, m[1]);
  if (/^(meu |o )?cnpj$|^consultar? (o |meu )?cnpj$/.test(t)) {
    const p = await lerPerfil(env, tel);
    if (p.cnpj) return salvarCnpj(env, tel, p.cnpj);
    return texto(env, tel, 'Me mande assim: "meu cnpj é 12.345.678/0001-90". Eu confiro na Receita se está ativo, se é MEI e a atividade, e guardo para separar suas notas de venda e de compra.');
  }
  m = fala.match(/^\s*(?:minha\s+)?cidade\s*(?:é|e|eh|:)\s*(.{2,30})$/i);
  if (m) { await salvarPerfil(env, tel, { cidade: m[1].trim() }); return texto(env, tel, '✅ Cidade salva: ' + m[1].trim() + '.'); }
  return undefined;
}

/* ---------- contas por semana e conferências guardadas ---------- */
async function enviarPlanilha(env, tel, tipo, extra, nomeArquivo, legendaTxt) {
  if (!env.WA_APP_SECRET) return null;
  const t = await linkPessoal(env, tel, 'planilha', 1);
  const url = SITE + '/api/planilha?t=' + encodeURIComponent(t) + '&tipo=' + tipo + (extra || '');
  return wa(env, tel, { type: 'document', document: { link: url, filename: nomeArquivo, caption: legendaTxt } });
}
async function contasDaSemana(env, tel, planilha) {
  const hoje = hojeSP(), lanc = await lancamentosDe(env, tel), r = contasPorSemana(lanc, hoje, 4);
  if (!planilha || !lanc.some(function (l) { return l.tipo === 'conta'; })) return texto(env, tel, textoSemanas(r) + (planilha ? '' : '\n\n📎 Quer em planilha (Excel)? Mande *planilha de contas*.'));
  const leg = '📎 Contas a pagar por semana (abre no Excel ou no Google Planilhas).\n' + (r.vencidas.length ? '⚠️ Vencidas: ' + brl(r.totalVencidas) + '\n' : '') +
    r.semanas.slice(0, 2).map(function (x) { return '📆 ' + x.rotulo + ': ' + (x.contas.length ? brl(x.total) : 'nada'); }).join('\n') + (r.semData.length ? '\n❓ Sem data: ' + r.semData.length : '');
  return (await enviarPlanilha(env, tel, 'contas', '', 'contas-a-pagar-' + hoje + '.xlsx', leg)) || texto(env, tel, textoSemanas(r));
}
export async function conferenciasDe(env, tel) {
  const l = (await sb(env, 'wa_mensagens?id=like.' + encodeURIComponent('conciliacao:' + tel + ':') + '*&select=id,telefone')) || [];
  return l.map(function (r) { try { return Object.assign(JSON.parse(r.telefone), { _id: r.id }); } catch (e) { return null; } }).filter(Boolean)
    .sort(function (a, b) { return a.inicio < b.inicio ? 1 : -1; });
}
async function conferencias(env, tel, fala) {
  const hoje = hojeSP(), todas = await conferenciasDe(env, tel);
  if (!todas.length) return texto(env, tel, '🏦 Você ainda não me mandou nenhum extrato do banco. ' + COMO_EXTRATO + '\n\nEu confiro com o que você anotou, marco as contas que já foram pagas e guardo a conferência de cada mês para você.');
  const mes = mesPedido(fala, hoje) || todas[0].mes;
  const doMes = conferenciasDoMes(todas, mes);
  if (!doMes.length) {
    const meses = Array.from(new Set(todas.map(function (c) { return c.mes; }))).slice(0, 8);
    return texto(env, tel, 'Não tenho conferência de ' + nomeMes(mes) + '. Tenho de: ' + meses.map(nomeMes).join(', ') + '.\n\nMande, por exemplo, "conferência de ' + nomeMes(meses[0]).split(' ')[0] + '". Ou me mande o extrato desse mês que eu confiro agora.');
  }
  const txt = textoConferencias(doMes, mes), rod = '\n\n📎 Na planilha: todos os movimentos, com o que já estava anotado e o que não estava.';
  let leg = txt + rod;
  if (leg.length > 1024) { await texto(env, tel, txt); leg = rod.trim(); }
  return (await enviarPlanilha(env, tel, 'conciliacao', '&mes=' + mes, 'conferencia-banco-' + mes + '.xlsx', leg)) || texto(env, tel, txt);
}

/* ---------- troca de número ---------- */
async function pedirTrocaNumero(env, tel, cli, fala) {
  const antigo = telNoTexto(fala.replace(new RegExp(tel.slice(2)), ''));
  if (!antigo || antigo === tel) return texto(env, tel, '📱 Trocou de número? Sem problema: seus dados não se perdem.\n\nMe mande assim: *meu número antigo era 61 99999-0000* (com DDD). Se tiver, mande também o e-mail que você usou na assinatura ou o nome do seu negócio.\n\nUm atendente confere e passa tudo para este número em até 1 dia útil.');
  await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: [{ id: 'suporte:' + tel, telefone: JSON.stringify({ quando: new Date().toISOString(), nome: cli.nome || '', texto: 'TROCA DE NÚMERO: ' + String(fala).slice(0, 260), antigo: antigo }), criado_em: '2099-01-01T00:00:00Z' }] });
  if (env.ADMIN_WHATSAPP) {
    const r = await resumoDoNumero(env, ctxRobo, antigo).catch(function () { return { existe: false }; });
    const info = r.existe ? 'Antigo ' + antigo + ': ' + (r.negocio || r.nome || 'sem nome') + ', plano ' + r.plano + ', ' + r.lancamentos + ' lançamentos, ' + r.arquivos + ' comprovantes' + (r.email ? ', e-mail ' + r.email : '') + '.'
      : 'O número ' + antigo + ' não tem cadastro.';
    await texto(env, telAdmin(env), '📱 Pedido de troca de número de ' + (cli.nome || 'cliente') + ' (' + tel + '): "' + String(fala).slice(0, 200) + '"\n' + info +
      (r.existe ? '\n\nConfira com a pessoa (nome do negócio, e-mail, últimos lançamentos). Para mover: mover ' + antigo + ' ' + tel : '')).catch(function () {});
  }
  return texto(env, tel, '📱 Recebi! Um atendente confere se o número ' + antigo.slice(2, 4) + ' ' + antigo.slice(4, -4) + '-' + antigo.slice(-4) + ' é seu e passa tudo para este número em até 1 dia útil. Ele pode te fazer uma ou duas perguntas por aqui para confirmar.\n\nEnquanto isso, pode usar normalmente.');
}

async function pedirAvaliacao(env, tel, cli, nome, doBotao) {
  const perfil = await lerPerfil(env, tel);
  if (!perfil.google) return texto(env, tel, '⭐ Eu ajudo você a ganhar avaliações no Google, que fazem seu negócio aparecer primeiro no Maps.\n\n1. Abra o Google, pesquise o nome do seu negócio e toque em *Pedir avaliações* (ou, no app Perfil da Empresa: *Clientes → Avaliações → Compartilhar perfil*).\n2. Copie o link.\n3. Me mande assim: *meu link do google é* e cole o link.\n\nDepois disso, a cada cliente atendido eu já entrego a mensagem pronta para você encaminhar.');
  const quem = (nome || '').trim(), neg = perfil.negocio || cli.nome || 'nosso negócio';
  if (!doBotao) await texto(env, tel, 'Encaminhe a próxima mensagem para ' + (quem || 'o cliente') + ' 👇\n(Peça para todos os clientes do mesmo jeito, sem oferecer brinde em troca de nota: é regra do Google.)');
  return texto(env, tel, 'Oi' + (quem ? ', ' + quem : '') + '! Obrigado pela preferência na ' + neg + '. 😊 Se puder, deixa sua avaliação no Google: leva 30 segundos e ajuda muito a gente a crescer.\n' + perfil.google);
}

function telAdmin(env) { let d = String(env.ADMIN_WHATSAPP || '').replace(/\D/g, ''); if (d.length === 10 || d.length === 11) d = '55' + d; return d ? numeroBR(d) : ''; }

async function pedirAtendente(env, tel, cli, fala) {
  await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: [{ id: 'suporte:' + tel, telefone: JSON.stringify({ quando: new Date().toISOString(), nome: cli.nome || '', texto: String(fala).slice(0, 300) }), criado_em: '2099-01-01T00:00:00Z' }] });
  if (env.ADMIN_WHATSAPP) await texto(env, telAdmin(env), '🙋 Pedido de atendimento de ' + (cli.nome || 'cliente') + ' (' + tel + '): "' + String(fala).slice(0, 200) + '"\nResponda com: responder ' + tel + ' sua mensagem').catch(function () {});
  return texto(env, tel, '🙋 Pronto, chamei um atendente. Ele responde por aqui mesmo, em até 1 dia útil. Pode escrever sua dúvida em seguida.');
}

/* Mensagens do número do dono (ADMIN_WHATSAPP): "responder <tel> texto" e "suporte" (lista quem pediu ajuda) */
async function comandoAdmin(env, tel, fala) {
  if (!env.ADMIN_WHATSAPP || telAdmin(env) !== tel) return undefined;
  let m = fala.match(/^\s*responder\s+(\d{10,13})\s+([\s\S]+)$/i);
  if (m) {
    const para = numeroBR(m[1]);
    await texto(env, para, '🙋 Atendimento Micro no Controle:\n' + m[2].trim());
    return texto(env, tel, '✅ Enviado para ' + para + '.');
  }
  /* Usuários de lançamento: "cortesia 61999998888" libera o uso sem cobrança; "fim cortesia 61999998888" volta ao fluxo normal (teste vencido → assinar) */
  m = fala.match(/^\s*(fim\s+(?:da\s+)?)?cortesia\s+([\d\s()+-]{10,22})\s*$/i);
  if (m) {
    let dg = m[2].replace(/\D/g, ''); if (dg.length === 10 || dg.length === 11) dg = '55' + dg;
    const alvo = numeroBR(dg);
    const c = ((await sb(env, 'wa_clientes?telefone=eq.' + encodeURIComponent(alvo) + '&select=telefone,plano&limit=1')) || [])[0];
    if (!c) return texto(env, tel, 'Não achei ' + alvo + ' entre os clientes. A pessoa precisa mandar uma mensagem para o robô primeiro.');
    const novo = m[1] ? 'teste' : 'cortesia';
    if (m[1] && c.plano !== 'cortesia') return texto(env, tel, alvo + ' não está em cortesia (plano: ' + c.plano + ').');
    await sb(env, 'wa_clientes?telefone=eq.' + encodeURIComponent(alvo), { method: 'PATCH', body: { plano: novo } });
    await registrar(env, 'cortesia', alvo + ' ' + novo);
    return texto(env, tel, m[1] ? '✅ ' + alvo + ' saiu da cortesia. Se o teste já venceu, o robô passa a pedir a assinatura.' : '✅ ' + alvo + ' está em cortesia: usa tudo sem cobrança até você mandar "fim cortesia ' + alvo + '".');
  }
  if (/^\s*cortesias\s*$/i.test(fala)) {
    const l = (await sb(env, 'wa_clientes?plano=eq.cortesia&select=telefone,nome&limit=50')) || [];
    return texto(env, tel, l.length ? '🎁 *Em cortesia* (' + l.length + ')\n' + l.map(function (c) { return '• ' + c.telefone + (c.nome ? ' (' + c.nome + ')' : ''); }).join('\n') : 'Ninguém em cortesia agora.');
  }
  if (/^\s*funil\s*$/i.test(fala)) {
    const [cl, de, co] = await Promise.all([
      sb(env, 'wa_clientes?select=plano,criado_em&limit=20000').catch(function () { return []; }),
      sb(env, 'wa_mensagens?id=like.' + encodeURIComponent('desafio:') + '*&select=telefone&limit=20000').catch(function () { return []; }),
      sb(env, 'wa_mensagens?id=like.' + encodeURIComponent('compra:') + '*&select=telefone&limit=20000').catch(function () { return []; })]);
    return texto(env, tel, textoFunil(cl || [], (de || []).map(function (r) { return r.telefone; }), (co || []).map(function (r) { return r.telefone; })));
  }
  if (/^\s*cliques\s*$/i.test(fala)) {
    const r = await resumoCliques(env, 7);
    if (!r.soma) return texto(env, tel, 'Nenhum clique no WhatsApp registrado nos últimos 7 dias.');
    const top = Object.keys(r.total).sort(function (a, b) { return r.total[b] - r.total[a]; }).slice(0, 15);
    return texto(env, tel, '📊 *Cliques no WhatsApp* (' + r.dias.length + ' dias, ' + r.soma + ' no total)\n' + top.map(function (k) { return '• ' + k + ': ' + r.total[k]; }).join('\n'));
  }
  if (/^\s*suporte\s*$/i.test(fala)) {
    const l = (await sb(env, 'wa_mensagens?id=like.suporte:*&select=id,telefone')) || [];
    if (!l.length) return texto(env, tel, 'Ninguém pediu atendimento. 🙌');
    return texto(env, tel, l.slice(0, 15).map(function (r) { let x = {}; try { x = JSON.parse(r.telefone); } catch (e) { x = {}; } return '• ' + r.id.slice(8) + ' ' + (x.nome || '') + ': "' + (x.texto || '') + '"'; }).join('\n') + '\n\nResponda com: responder NUMERO mensagem. Para fechar: fechar NUMERO');
  }
  m = fala.match(/^\s*mover\s+([\d\s()+-]{10,22}?)\s+(?:para\s+|pra\s+|->\s*)?([\d\s()+-]{10,22})\s*$/i);
  if (m) {
    const de = normalizarTel(m[1]), para = normalizarTel(m[2]);
    if (!de || !para || de === para) return texto(env, tel, 'Use assim: mover NUMERO_ANTIGO NUMERO_NOVO (com DDD). Ex.: mover 61999990000 61988887777');
    const [a, b] = await Promise.all([resumoDoNumero(env, ctxRobo, de), resumoDoNumero(env, ctxRobo, para)]);
    if (!a.existe) return texto(env, tel, 'O número ' + de + ' não tem cadastro.');
    return botoes(env, tel, '📱 Mover tudo de ' + de + ' para ' + para + '?\n\nAntigo: ' + (a.negocio || a.nome || 'sem nome') + ' · plano ' + a.plano + ' · ' + a.lancamentos + ' lançamentos · ' + a.arquivos + ' comprovantes' + (a.email ? ' · ' + a.email : '') +
      '\nNovo: ' + (b.existe ? (b.negocio || b.nome || 'sem nome') + ' · plano ' + b.plano + ' · ' + b.lancamentos + ' lançamentos (vão se juntar)' : 'ainda sem cadastro') +
      '\n\nSó confirme depois de conferir que a pessoa é mesmo a dona do número antigo.', [{ id: 'mover:' + de + ':' + para, titulo: '✅ Mover agora' }, { id: 'cancelar:x', titulo: '✖️ Cancelar' }]);
  }
  m = fala.match(/^\s*n[uú]mero\s+([\d\s()+-]{10,22})\s*$/i);
  if (m) {
    const n = normalizarTel(m[1]); const r = n ? await resumoDoNumero(env, ctxRobo, n) : { existe: false };
    return texto(env, tel, r.existe ? n + ': ' + (r.negocio || r.nome || 'sem nome') + ' · plano ' + r.plano + ' · desde ' + String(r.criado || '').slice(0, 10) + ' · ' + r.lancamentos + ' lançamentos · ' + r.arquivos + ' comprovantes' + (r.email ? ' · ' + r.email : '') : 'Sem cadastro: ' + (n || m[1]));
  }
  m = fala.match(/^\s*uso(?:\s+(\d{1,2})\/(\d{4}))?\s*$/i);
  if (m) return texto(env, tel, await textoUso(env, m[1] ? m[2] + '-' + m[1].padStart(2, '0') : hojeSP().slice(0, 7)));
  m = fala.match(/^\s*fechar\s+(\d{10,13})\s*$/i);
  if (m) { await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('suporte:' + numeroBR(m[1])), { method: 'DELETE' }); return texto(env, tel, '✅ Atendimento fechado.'); }
  return undefined;
}

async function apagarTudo(env, tel) {
  const enc = encodeURIComponent(tel);
  const arqs = await arquivosDe(env, tel).catch(function () { return {}; });
  await apagarArquivos(env, Object.keys(arqs).map(function (k) { return arqs[k].caminho; })).catch(function () {});
  await sb(env, 'wa_lancamentos?telefone=eq.' + enc, { method: 'DELETE' });
  await sb(env, 'wa_pendentes?telefone=eq.' + enc, { method: 'DELETE' });
  await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('perfil:' + tel), { method: 'DELETE' });
  await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('suporte:' + tel), { method: 'DELETE' });
  await sb(env, 'wa_clientes?telefone=eq.' + enc, { method: 'PATCH', body: { nome: '' } }); // fica só o número e o plano, para a assinatura continuar valendo
  return texto(env, tel, '🗑️ Pronto, apaguei tudo o que você tinha anotado comigo. Se quiser recomeçar, é só me mandar uma mensagem.');
}

/* Resumo do dia: uma vez por dia, depois da primeira conversa (janela grátis aberta) */
/* Nos 2 últimos dias do teste grátis, uma vez por dia (na primeira conversa do dia, dentro da janela de 24h):
   avisa até quando vai o teste e como continuar. Cortesia e assinantes não recebem. */
export async function avisoFimDoTeste(env, tel) {
  const cli = ((await sb(env, 'wa_clientes?telefone=eq.' + encodeURIComponent(tel) + '&select=plano,criado_em&limit=1')) || [])[0];
  if (!cli || !cli.criado_em) return '';
  const a = acesso(cli, env);
  if (a.plano !== 'teste' || !a.ok || a.resta > 2) return '';
  const fim = new Date(new Date(cli.criado_em).getTime() + DIAS_TESTE * 864e5 - 3 * 3600e3).toISOString().slice(0, 10); // horário de Brasília
  return '⏳ Seu teste grátis vai até ' + fim.slice(8) + '/' + fim.slice(5, 7) + '. Tudo o que você anotou continua guardado.\n\nPara continuar anotando depois: R$ 29,99/mês → ' + linkAssinar(env) +
    '\nOu o plano anual, R$ 299,90 à vista (2 meses grátis): ' + SITE + '/assinar/anual\n\nNo pagamento, use este mesmo número de WhatsApp que eu libero sozinho.';
}

/* Uma vez só, no dia seguinte ao fim do teste: se tem cardápio no ar, avisa até quando ele fica aberto. */
export async function avisoCardapioGraca(env, tel, cli) {
  const a = acesso(cli, env);
  if (a.plano !== 'teste' || a.ok) return false;
  const resta = GRACA_CARDAPIO - diasAposTeste(cli);
  if (resta <= 0) return false;
  const temCard = await slugDoTel(env, ctxRobo, tel);
  if (!temCard) return false;
  const nv = await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: [{ id: 'gracaaviso:' + tel, telefone: tel, criado_em: '2099-01-01T00:00:00Z' }] }).catch(function () { return []; });
  if (!Array.isArray(nv) || !nv.length) return false;
  const fim = new Date(new Date(cli.criado_em).getTime() + (DIAS_TESTE + GRACA_CARDAPIO) * 864e5 - 3 * 3600e3).toISOString().slice(0, 10);
  await texto(env, tel, '📋 Seu teste grátis terminou, mas deixei o seu cardápio no ar até ' + fim.slice(8) + '/' + fim.slice(5, 7) + ', para os seus clientes não darem com a porta fechada. Depois disso ele aparece como fechado (os produtos continuam guardados).\n\nPara manter aberto e voltar a usar tudo: ' + linkAssinar(env));
  return true;
}

export async function agenteDoDia(env, tel, extra) {
  try {
    const dia = hojeSP();
    const novo = await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: [{ id: 'agente:' + tel + ':' + dia, telefone: tel }] });
    if (!Array.isArray(novo) || !novo.length) return false;
    const fimTeste = await avisoFimDoTeste(env, tel).catch(function () { return ''; });
    if (fimTeste) await texto(env, tel, fimTeste);
    const dasn = await avisoDasn(env, tel, dia).catch(function () { return ''; });
    if (dasn) await texto(env, tel, dasn);
    const [lanc, av] = await Promise.all([lancamentosDe(env, tel), sb(env, 'wa_mensagens?id=like.' + encodeURIComponent('avisado:' + tel + ':') + '*&select=id').catch(function () { return []; })]);
    // perdão das dívidas do MEI: aviso em janeiro/2027 e antes de cada DAS de jan a jun/2027 (uma vez cada)
    const avP = avisoPerdaoDoDia(lanc, dia);
    if (avP) {
      const perfilP = await lerPerfil(env, tel).catch(function () { return {}; });
      if (perfilP.mei !== false) {
        const nv = await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: [{ id: 'perdaoaviso:' + tel + ':' + avP.chave, telefone: tel, criado_em: '2099-01-01T00:00:00Z' }] }).catch(function () { return []; });
        if (Array.isArray(nv) && nv.length) await texto(env, tel, avP.texto);
      }
    }
    // depois do teste: avisos de prazo (DAS, DASN, perdão) continuam; o resumo do dia é do plano pago
    const cliD = ((await sb(env, 'wa_clientes?telefone=eq.' + encodeURIComponent(tel) + '&select=plano,criado_em&limit=1').catch(function () { return []; })) || [])[0];
    if (cliD && !acesso(cliD, env).ok) { await avisoCardapioGraca(env, tel, cliD).catch(function () {}); return false; }
    const ja = {}; (av || []).forEach(function (r) { ja[r.id.split(':').slice(2).join(':')] = 1; });
    const r = resumoDoDia(lanc, dia, ja);
    if (!r) { if (extra) await texto(env, tel, '☀️ Bom dia!\n' + extra); return !!extra; }
    let corpo = (extra ? '☀️ Bom dia!\n' + extra + '\n\n' : '') + r.texto;
    if (corpo.length > 1024) corpo = corpo.slice(0, 1000).replace(/\n[^\n]*$/, '') + '\n…';
    await listaOpcoes(env, tel, corpo, 'Resolver agora', r.linhas);
    if (r.sumidos.length) await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: r.sumidos.map(function (x) { return { id: 'avisado:' + tel + ':' + semAcento(x.nome), telefone: tel }; }) });
    return true;
  } catch (e) { await registrar(env, 'agente', 'falhou: ' + String(e && e.message || e).slice(0, 200)); return false; }
}

async function ativarPorEmail(env, tel, email) {
  const l = ((await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('compra:' + email) + '&select=telefone')) || [])[0];
  let c = null; try { c = l ? JSON.parse(l.telefone) : null; } catch (e) { c = null; }
  if (!c) return texto(env, tel, 'Ainda não achei compra com o e-mail ' + email + '. Se acabou de pagar, espere uns minutos e mande de novo. Pagamento por boleto leva até 2 dias úteis.');
  if (c.plano !== 'ativo') return texto(env, tel, 'Achei a compra de ' + email + ', mas ela está como "' + c.status + '". Assim que o pagamento for aprovado, eu libero.');
  // uma compra libera um número só (evita alguém usar o e-mail de outra pessoa)
  let dono = c.ativadoPor || '';
  if (!dono && c.tel) {
    // o número do checkout já usa o robô? então a compra é dele (o "ativar e-mail" é para quem pagou com outro número)
    const doCheckout = await destinoAtual(env, sb, c.tel);
    if (doCheckout !== tel && ((await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('visto:' + doCheckout) + '&select=id')) || []).length) dono = doCheckout;
  }
  if (dono && dono !== tel) return texto(env, tel, 'Essa compra já está ligada a outro número de WhatsApp. Se você trocou de número, mande *troquei de número* que um atendente passa tudo para cá.');
  c.ativadoPor = tel;
  await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('compra:' + email), { method: 'PATCH', body: { telefone: JSON.stringify(c) } });
  await sb(env, 'wa_clientes?telefone=eq.' + encodeURIComponent(tel), { method: 'PATCH', body: { plano: 'ativo' } });
  await salvarPerfil(env, tel, { email: email, assinatura: c.assinatura || '' });
  return texto(env, tel, '✅ Assinatura ativada! Obrigado por assinar o Micro no Controle. É só continuar me mandando suas vendas, gastos e boletos. 🚀');
}

export async function botaoEscanear(env, para, corpo) {
  if (!env.WA_APP_SECRET) return null;
  const t = await linkPessoal(env, para, 'escanear', 2);
  return wa(env, para, { type: 'interactive', interactive: { type: 'cta_url', body: { text: corpo.slice(0, 1024) },
    action: { name: 'cta_url', parameters: { display_text: '📄 Escanear conta', url: SITE + '/escanear/#t=' + t } } } });
}
const SITE = 'https://micronocontrole.com';

async function baixarMidia(env, mediaId) {
  const v = env.WA_GRAPH_VERSION || 'v25.0';
  const info = await fetch(GRAPH + v + '/' + mediaId, { headers: { Authorization: 'Bearer ' + env.WA_TOKEN } }).then(function (r) { return r.json(); });
  if (!info || !info.url) throw new Error('midia sem url');
  const bytes = await fetch(info.url, { headers: { Authorization: 'Bearer ' + env.WA_TOKEN } }).then(function (r) { return r.arrayBuffer(); });
  return { bytes: bytes, mime: info.mime_type || '' };
}

async function transcrever(env, mediaId) {
  const audio = (await baixarMidia(env, mediaId)).bytes;
  const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: base64(audio), language: 'pt' });
  return String((r && r.text) || '').trim();
}

export const GUIA_SCANNER = '📄 Para o papel sair nítido, manda pelo scanner do próprio WhatsApp:\n' +
  '1. Toque no clipe 📎 (no iPhone, no +)\n2. Escolha *Documento*\n3. Toque em *Digitalizar documento* e aponte a câmera para o boleto\n4. Ajuste as bordas e envie\n\n' +
  'Ou me manda um áudio com o valor e o vencimento, que eu anoto.';

/* ---------- regras da conversa ---------- */
/* Divulgar: guarda a promoção (e a foto), manda o link da arte e a legenda pronta */
async function criarPromo(env, tel, textoPromo, arq) {
  if (!textoPromo) return texto(env, tel, COMO_PROMO);
  const p = lerPromo(textoPromo);
  if (!p.produto) return texto(env, tel, 'Qual é o produto da promoção? Me mande assim: "promoção: bolo de pote 3 por 20 até sábado".');
  const pid = Date.now().toString(36);
  let foto = '';
  if (arq && arq.bytes) {
    try { foto = await guardarArquivo(env, tel + '/promo/' + pid + '.' + extensao(arq.mime), arq.bytes, arq.mime || 'image/jpeg'); }
    catch (e) { await registrar(env, 'promo', 'foto não guardou: ' + String(e && e.message || e).slice(0, 120)); }
  }
  const perfil = await lerPerfil(env, tel);
  const leg = legendas(p, perfil, tel, Date.now() >> 10);
  await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: [{ id: 'promo:' + tel + ':' + pid, telefone: JSON.stringify({ p: p, leg: leg, foto: foto, quando: new Date().toISOString() }), criado_em: '2099-01-01T00:00:00Z' }] });
  await registrar(env, 'promo', p.produto + (foto ? ' (com foto)' : ''));
  const t = await linkPessoal(env, tel, 'promo', 30);
  const oferta = textoOferta(p);
  const corpo = '✅ Sua promoção está pronta!\n\n*' + p.produto.charAt(0).toUpperCase() + p.produto.slice(1) + '*' + (oferta ? ' — ' + oferta : '') + (p.validade ? ', ' + p.validade : '') +
    '\n\nNa arte você escolhe o estilo (bilhete, quadro de giz ou cores fortes), o formato (feed ou Status) e o jeito da legenda (carinhoso, direto ou divertido), e compartilha direto no Instagram, no Facebook ou no Status do WhatsApp.' +
    '\n\n⏰ Bons horários para postar: entre 11h e 13h ou entre 18h e 20h, quando mais gente está no celular. Na arte tem um botão para o celular te lembrar.' +
    (foto ? '' : '\n\n📸 Com foto fica melhor: mande a foto do produto com a frase da promoção na legenda.') +
    (oferta ? '' : '\n\n💰 Faltou o preço. Se quiser, mande de novo com ele: "promoção ' + p.produto + ' por 20 até sábado".') +
    '\n\nA legenda vem na próxima mensagem: é só copiar.';
  await wa(env, tel, { type: 'interactive', interactive: { type: 'cta_url', body: { text: corpo.slice(0, 1024) },
    action: { name: 'cta_url', parameters: { display_text: '🎨 Abrir minha arte', url: SITE + '/divulgar/#t=' + t + '&p=' + pid } } } });
  return texto(env, tel, leg.feed);
}

/* valores da declaração anual (DASN-SIMEI) com as vendas anotadas */
async function vendasDe(env, tel) {
  return (await sb(env, 'wa_lancamentos?telefone=eq.' + encodeURIComponent(tel) + '&tipo=eq.venda&select=id,tipo,valor,nome,descricao,data,forma,criado_em&limit=10000')) || [];
}
async function responderDasn(env, tel, ano) {
  const hoje = hojeSP(), a = ano || anoDaDeclaracao(hoje);
  const [vendas, perfil] = await Promise.all([vendasDe(env, tel), lerPerfil(env, tel)]);
  await registrar(env, 'dasn', String(a));
  return texto(env, tel, textoDasn(resumoDasn(vendas, a, perfil), hoje));
}
/* de 15/01 a 31/05 (duas vezes: no início e na reta final), para quem vendeu no ano da declaração e não saiu do MEI */
export async function avisoDasn(env, tel, hoje) {
  const fase = faseAvisoDasn(hoje);
  if (!fase) return '';
  const perfil = await lerPerfil(env, tel);
  if (perfil.mei === false) return '';
  const ano = +hoje.slice(0, 4) - 1;
  const r = resumoDasn(await vendasDe(env, tel), ano, perfil);
  if (!r.n) return '';
  const novo = await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
    body: [{ id: 'dasnaviso:' + tel + ':' + ano + ':' + fase, telefone: tel, criado_em: '2099-01-01T00:00:00Z' }] });
  if (!Array.isArray(novo) || !novo.length) return '';
  return textoAvisoDasn(r, fase);
}

async function lancamentosDe(env, tel) {
  return sb(env, 'wa_lancamentos?telefone=eq.' + encodeURIComponent(tel) + '&order=criado_em.desc&limit=1000');
}

/* O número do robô já foi o WhatsApp pessoal do dono, então códigos de login (Facebook, Instagram, Meta) podem chegar aqui.
   Nesses casos o robô não trata como cliente: repassa o texto ao ADMIN_WHATSAPP e fica quieto. */
function textoDaMensagem(m) {
  return [m.text && m.text.body, m.button && m.button.text, m.interactive && JSON.stringify(m.interactive), m.type === 'unsupported' && m.errors && JSON.stringify(m.errors)]
    .filter(Boolean).join(' ');
}
export async function repassarCodigo(env, m, contato) {
  const nome = String((contato && contato.profile && contato.profile.name) || '');
  const corpo = textoDaMensagem(m);
  const marca = /\b(facebook|instagram|meta|messenger)\b/i;
  const remetenteMeta = /^\s*(facebook|instagram|meta|messenger)\s*$/i.test(nome);
  const temCodigo = /\b\d{4,8}\b/.test(corpo) && /c[oó]digo|code|seguran|login|verifica|confirm/i.test(corpo);
  const ehCodigo = (temCodigo && (remetenteMeta || marca.test(corpo))) || (remetenteMeta && !corpo);
  if (!ehCodigo) return false;
  if (env.ADMIN_WHATSAPP) await texto(env, telAdmin(env), '🔐 Chegou no número do robô uma mensagem de segurança' + (nome ? ' de ' + nome : '') + ' (' + String(m.from) + '):\n\n' + (corpo || '[tipo ' + m.type + ', sem texto]') + '\n\nO robô não respondeu.').catch(function () {});
  await registrar(env, 'codigo', 'repassado ao admin, de ' + String(m.from).slice(0, 6) + '… tipo ' + m.type);
  return true;
}

export async function tratar(env, m, contato, agora) {
  const tel = numeroBR(m.from), hoje = hojeSP(agora);
  // não processa a mesma mensagem duas vezes (a Meta pode reenviar)
  const novo = await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: [{ id: m.id, telefone: tel }] });
  if (Array.isArray(novo) && !novo.length) return 'repetida';
  // código de segurança do Facebook/Instagram/Meta que caiu no número do robô: repassa ao admin e não responde
  if (await repassarCodigo(env, m, contato)) return 'repassada';
  await sb(env, 'wa_clientes', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: [{ telefone: tel, nome: (contato && contato.profile && contato.profile.name) || '' }] });
  const cli = (await sb(env, 'wa_clientes?telefone=eq.' + encodeURIComponent(tel) + '&limit=1'))[0] || { plano: 'teste' };

  // número parado há mais de 90 dias com dados guardados: confirma o dono antes de mostrar qualquer coisa
  const volta = await conferirRetorno(env, ctxRobo, tel, cli, m, hoje);
  if (volta) {
    if (volta.suporte) await pedirAtendente(env, tel, cli, 'Número travado (parado há mais de 3 meses) pediu atendente para confirmar que é o dono.');
    if (volta.novo) { await texto(env, tel, '👋 Bem-vindo! Comecei do zero para você, com ' + DIAS_TESTE + ' dias grátis.'); await botoes(env, tel, MENU.texto, MENU.botoes); }
    return 'travado';
  }

  // botões e listas
  // resposta a botão de modelo (mensagem fora da janela) vira o mesmo caminho dos botões normais
  if (m.type === 'button' && m.button) m = Object.assign({}, m, { type: 'interactive', interactive: { button_reply: { id: m.button.payload || '' } } });
  if (m.type === 'interactive') {
    const id = (m.interactive.button_reply || m.interactive.list_reply || {}).id || '';
    const [acao, ref] = id.split(':');
    if (acao === 'contas' || acao === 'fiado' || acao === 'resumo') return responderConsulta(env, tel, acao, hoje);
    if (acao === 'saldo') return consultarSaldo(env, tel, decodeURIComponent(ref || ''));
    if (acao === 'cobrar') {
      const soAssC = msgSoAssinante(cli, env); if (soAssC) return texto(env, tel, soAssC);
      const nome = decodeURIComponent(ref || ''); const d = devedores(await lancamentosDe(env, tel)).find(function (p) { return p.nome === nome; });
      if (!d) return texto(env, tel, nome + ' não está devendo nada agora.');
      const perfil = await lerPerfil(env, tel);
      const idade = idadeFiado(d, hoje);
      const conferir = '🔎 Antes de encaminhar: confira no app do banco se ' + nome + ' já não te pagou. Só vale o Pix que caiu na conta, comprovante na tela não é dinheiro. Se já pagou, me mande *' + nome + ' pagou ' + brl(d.deve).replace('R$ ', '') + '* que eu tiro da lista.' + (idade ? '\n📒 ' + nome + ': ' + brl(d.deve) + ' · ' + idade : '');
      if (!perfil.pix) {
        return texto(env, tel, conferir + '\n\nCopie e mande para ' + nome + ':\n\nOi, ' + nome + '! Tudo bem? Passando pra lembrar do fiado de ' + brl(d.deve) + '. Se puder acertar no Pix, me avisa que eu te mando a chave. Obrigado!' +
          '\n\n💡 Dica: me mande *minha chave pix é* e a sua chave, que nas próximas cobranças eu já mando o Pix copia e cola com o valor certinho.');
      }
      await texto(env, tel, conferir + '\n\nA mensagem para encaminhar vem logo abaixo 👇');
      const codigo = pixCopiaECola(perfil.pix, perfil.negocio || perfil.nomePix || cli.nome || 'Recebedor', perfil.cidade || 'Brasil', d.deve, 'FIADO');
      await texto(env, tel, 'Oi, ' + nome + '! Tudo bem? Passando pra lembrar do fiado de ' + brl(d.deve) + (perfil.negocio ? ' aqui na ' + perfil.negocio : '') + '. Pra facilitar, segue o Pix copia e cola com o valor certinho (é só colar no app do banco, em Pix → Copia e cola). Obrigado! 🙏');
      return texto(env, tel, codigo);
    }
    if (acao === 'notaeu') {
      const l = (await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('nota:' + tel) + '&select=telefone')) || [];
      if (!l.length) return texto(env, tel, 'Não achei a nota. Pode mandar o XML de novo?');
      const g = JSON.parse(l[0].telefone || '{}'), meu = ref === 'd' ? g.n.dest.doc : g.n.emit.doc;
      await salvarPerfil(env, tel, { cnpj: meu });
      await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('nota:' + tel), { method: 'DELETE' });
      return anotarNota(env, tel, g.n, meu, g.caminho);
    }
    if (acao === 'desafio') return desafio(env, tel, cli, false);
    if (acao === 'quitar') return quitarConta(env, tel, ref, hoje);
    if (acao === 'hok' || acao === 'hno') return responderPedido(env, ctxRobo, tel, ref, acao === 'hok');
    if (acao === 'pedok') return anotarPedido(env, ctxRobo, tel, ref, hoje);
    if (acao === 'pedrec' || acao === 'pedpro') {
      const p = await mudarPedido(env, ctxRobo, tel, ref, { status: acao === 'pedrec' ? 'recebido' : 'pronto' });
      if (!p) return texto(env, tel, 'Não achei esse pedido.');
      return texto(env, tel, (acao === 'pedrec' ? '👍 Recebido: ' : '🍽️ Pronto: ') + (p.mesa ? 'mesa ' + p.mesa : p.nome) + ', pedido #' + p.cod + '.');
    }
    if (acao === 'volta') {
      const nome = decodeURIComponent(ref || ''), perfil = await lerPerfil(env, tel), n = await negocioDe(env, ctxRobo, tel);
      return texto(env, tel, mensagemDeVolta(nome, perfil.negocio || cli.nome || '', n ? linkAgenda(n) : ''));
    }
    if (acao === 'avaliar') return pedirAvaliacao(env, tel, cli, decodeURIComponent(ref || ''), true);
    if (acao === 'desfazer') return desfazer(env, tel, ref);
    if (acao === 'apagartudo') return apagarTudo(env, tel);
    if (acao === 'mover') {
      if (!env.ADMIN_WHATSAPP || telAdmin(env) !== tel) return texto(env, tel, 'Não entendi esse botão. Manda "menu" para ver as opções.');
      const p = id.split(':'), r = await moverNumero(env, ctxRobo, p[1], p[2]);
      if (!r.ok) return texto(env, tel, '❌ ' + r.msg);
      await registrar(env, 'mover', p[1].slice(0, 6) + '… → ' + p[2].slice(0, 6) + '… ' + r.lancamentos + ' lançamentos');
      await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('suporte:' + p[2]), { method: 'DELETE' }).catch(function () {});
      await texto(env, p[2], '✅ Pronto! Trouxe para este número tudo o que você tinha no Micro no Controle: ' + r.lancamentos + ' lançamentos' + (r.arquivos ? ', ' + r.arquivos + ' comprovantes' : '') +
        (r.agenda ? ', sua agenda online' : '') + (r.cardapio ? ', seu cardápio' : '') + '. Seus links de agenda e cardápio continuam os mesmos.\n\nPor segurança, os links antigos do painel pararam de funcionar: mande *relatório* para receber um novo.').catch(function () {});
      return texto(env, tel, '✅ Movido: ' + r.lancamentos + ' lançamentos, ' + r.arquivos + ' comprovantes, ' + r.linhas + ' registros, plano ' + r.plano + (r.agenda ? ', agenda' : '') + (r.cardapio ? ', cardápio' : '') + '.' + (r.avisos.length ? '\n⚠️ ' + r.avisos.join('\n⚠️ ') : '') + '\nAvisei o cliente no número novo.');
    }
    if (acao === 'naoapagar') return texto(env, tel, 'Tudo certo, não apaguei nada. 👍');
    if (acao === 'cancelar') return texto(env, tel, 'Ok, cancelado. Nada foi mudado.');
    const pend = ref ? (await sb(env, 'wa_pendentes?id=eq.' + ref + '&telefone=eq.' + encodeURIComponent(tel) + '&limit=1'))[0] : null;
    if (!pend) return texto(env, tel, 'Esse pedido já foi resolvido. Se quiser anotar de novo, é só mandar.');
    await sb(env, 'wa_pendentes?id=eq.' + ref, { method: 'DELETE' });
    if (acao === 'corrigir') {
      if (Array.isArray(pend.itens)) await apagarArquivos(env, pend.itens.map(function (i) { return i.arq; })).catch(function () {});
      if (pend.origem === 'extrato') { await marcarConferencia(env, tel, pend.itens && pend.itens.conc, 'nada'); return texto(env, tel, 'Tudo bem, não mexi em nada. A conferência ficou guardada mesmo assim. Quando quiser, é só mandar o extrato de novo.'); }
      if (pend.origem === 'tabela') return texto(env, tel, 'Tudo bem, não salvei. Você pode mandar a lista digitada, um serviço por linha:\n\nserviços:\ncorte 40 30min\nbarba 30 20min');
      return texto(env, tel, 'Sem problema, não anotei nada. Manda de novo do seu jeito, com o valor. Ex.: "paguei 320 pro fornecedor de bebida".');
    }
    if (acao === 'cardok') return salvarCardapio(env, ctxRobo, tel, cli, ((pend.itens && pend.itens.servicos) || []).map(function (i) { return { nome: i.nome, preco: i.preco, cat: '' }; }));
    if (acao === 'tabok') {
      const lista = (pend.itens && pend.itens.servicos) || [];
      if (!(await negocioDe(env, ctxRobo, tel))) await ativarAgenda(env, ctxRobo, tel, cli, { semPedirServicos: true });
      return salvarServicos(env, ctxRobo, tel, lista);
    }
    if (acao === 'extok' || acao === 'extpagas') return aplicarExtrato(env, tel, cli, pend.itens || {}, acao === 'extok');
    if (acao === 'ok' || acao === 'pago' || acao === 'apagar') {
      const r = await salvarItens(env, tel, pend.itens, acao, pend.origem || 'texto', hoje);
      const resp = '✅ Anotado!' + (r.guardou ? ' 📁 Guardei o arquivo: quando precisar, me pede "manda o comprovante de ' + ((r.itens[0] && r.itens[0].descricao) || 'tal conta').toLowerCase() + '".' : '') + r.extras.map(function (x) { return '\n' + x; }).join('');
      return responderAnotado(env, tel, resp, r, false);
    }
    return texto(env, tel, 'Não entendi esse botão. Manda "menu" para ver as opções.');
  }

  // ajuste rápido: "vence dia 10" corrige a última conta sem data
  let fala = '', origem = 'texto';
  if (m.type === 'text') fala = m.text.body;
  else if (m.type === 'audio') {
    if (!env.AI) return texto(env, tel, 'Ainda não consigo ouvir áudio por aqui. Me manda por escrito, por favor.');
    try { fala = await transcrever(env, m.audio.id); origem = 'audio'; } catch (e) { return texto(env, tel, 'Não consegui ouvir esse áudio. Pode mandar de novo, ou escrever?'); }
    if (!fala) return texto(env, tel, 'O áudio veio sem fala. Pode mandar de novo?');
  } else if (m.type === 'image' || m.type === 'document') {
    const midia = m.image || m.document || {}, nome = (m.document && m.document.filename) || '', mime = midia.mime_type || '';
    if (!/image|pdf/i.test(mime) && !/\.pdf$/i.test(nome)) {
      // extrato do banco: OFX, CSV, Excel ou texto
      let movs = [], arq = null;
      try { arq = await baixarMidia(env, midia.id); } catch (e) { await registrar(env, 'extrato', 'não baixou: ' + String(e && e.message || e)); }
      if (arq) {
        // nota fiscal em XML (NF-e, NFC-e, NFS-e)?
        if (pareceNota(arq.bytes, nome, mime || arq.mime)) return responderNota(env, tel, arq, nome);
        // relatório de vendas da maquininha ou do iFood? (antes do extrato do banco)
        try {
          const linhas = await linhasDoArquivo(env, arq.bytes, mime || arq.mime, nome);
          const rel = identificar(linhas, nome);
          if (rel) return responderRelatorio(env, tel, rel, linhas, nome);
        } catch (e) { await registrar(env, 'relatorio', 'falhou: ' + String(e && e.message || e).slice(0, 200)); }
        try { movs = await lerExtratoArquivo(env, arq.bytes, mime || arq.mime, nome, hoje); }
        catch (e) { await registrar(env, 'extrato', 'falhou: ' + String(e && e.message || e)); }
      }
      await registrar(env, 'extrato', (nome || mime) + ': ' + movs.length + ' movimentos');
      if (movs.length >= 2) return responderExtrato(env, tel, movs);
      if (/\.(xlsx?|csv|ods|ofx|txt)$/i.test(nome) || /sheet|excel|csv|ofx/i.test(mime))
        return texto(env, tel, 'Recebi o arquivo, mas não achei os movimentos de um extrato (data e valor). ' + COMO_EXTRATO);
      return texto(env, tel, 'Esse tipo de arquivo eu ainda não leio. Manda foto ou PDF do boleto, o extrato do banco (OFX, Excel ou PDF), o relatório de vendas da maquininha ou do iFood (Excel ou CSV), o XML de uma nota fiscal, ou um áudio.');
    }
    const legendaFoto = String(midia.caption || '');
    // foto com legenda "promoção ..." → arte da promoção com a foto
    const pFoto = /image/i.test(mime) ? pedidoPromo(legendaFoto) : null;
    if (pFoto) {
      let arqP = null;
      try { arqP = await baixarMidia(env, midia.id); } catch (e) { await registrar(env, 'promo', 'foto não baixou: ' + String(e && e.message || e).slice(0, 120)); }
      return criarPromo(env, tel, pFoto.texto, arqP && Object.assign(arqP, { mime: mime || arqP.mime }));
    }
    if (!env.AI) return texto(env, tel, 'Ainda não consigo ler arquivos por aqui. Me manda num áudio o valor e o vencimento.');
    if (/image/i.test(mime) && /(tabela|pre[cç]os?|servi[cç]os|card[aá]pio|\bmenu\b)/i.test(legendaFoto)) {
      try { return tabelaDePrecos(env, tel, await baixarMidia(env, midia.id), legendaFoto); }
      catch (e) { await registrar(env, 'tabela', 'falhou: ' + String(e && e.message || e)); return texto(env, tel, 'Não consegui abrir essa foto. Tenta mandar de novo.'); }
    }
    let lido, arq;
    try { arq = await baixarMidia(env, midia.id); lido = await lerDocumento(env, arq.bytes, mime || arq.mime, nome, hoje, { muse: function () { return reservarMuse(env, tel); } }); }
    catch (e) { await registrar(env, 'leitura', 'falhou: ' + String(e && e.message || e)); return texto(env, tel, 'Não consegui abrir esse arquivo. ' + GUIA_SCANNER); }
    if (lido.tabela && /image/i.test(mime || arq.mime)) return tabelaDePrecos(env, tel, arq, legendaFoto);
    // extrato do banco em PDF
    if (lido.textoPdf && pareceExtrato(lido.textoPdf) && !(lido.itens[0] && lido.itens[0].cat === 'boleto')) {
      let movs = lerExtratoTexto(lido.textoPdf, hoje);
      if (movs.length < 3 && museLigado(env)) {
        try { if (await reservarMuse(env, tel)) { movs = await lerExtratoMuse(env, lido.textoPdf, hoje); await registrar(env, 'muse', 'extrato: ' + movs.length + ' movimentos'); } }
        catch (e) { await registrar(env, 'muse', 'extrato falhou: ' + String(e && e.message || e).slice(0, 200)); }
      }
      await registrar(env, 'extrato', 'pdf ' + (nome || '') + ': ' + movs.length + ' movimentos');
      if (movs.length >= 3) return responderExtrato(env, tel, movs);
      return texto(env, tel, 'Parece um extrato do banco, mas não consegui separar os movimentos desse PDF. ' + COMO_EXTRATO);
    }
    const bloqueio = await limiteTeste(env, tel, cli); if (bloqueio) return texto(env, tel, bloqueio);
    await registrar(env, 'leitura', (lido.itens.length ? 'ok ' + lido.itens[0].tipo + ' ' + lido.itens[0].valor + (lido.conferido ? ' conferido' : ' a conferir') : 'nada') + (lido.erros.length ? ' | ' + lido.erros.join(' | ') : '') + ' | ' + lido.lido.replace(/\s+/g, ' ').slice(0, 300));
    if (lido.aviso === 'grande') return texto(env, tel, 'Esse arquivo é grande demais para mim. ' + GUIA_SCANNER);
    if (!lido.itens.length) return (await botaoEscanear(env, tel, 'Não consegui ler o valor desse papel. ' + GUIA_SCANNER + '\n\nOu toque abaixo para escanear pelo nosso leitor.')) || texto(env, tel, 'Não consegui ler o valor desse papel. ' + GUIA_SCANNER);
    const extra = (lido.conferido ? '\n🔎 Conferi pelos números do boleto.' : (lido.aviso === 'conferir' ? '\n⚠️ Li pela imagem: confira o valor e a data antes de confirmar.' : '')) +
      (lido.porMuse ? '\n🤖 Li com a ajuda da IA.' : '');
    if (lido.porMuse) await registrar(env, 'muse', 'documento lido' + (lido.conferido ? ' e conferido' : ''));
    try { const c = await guardarTemporario(env, tel, arq.bytes, mime || arq.mime, nome); if (c) lido.itens[0].arq = c; }
    catch (e) { await registrar(env, 'arquivo', 'não guardou: ' + String(e && e.message || e)); }
    return pedirConfirmacao(env, tel, lido.itens, /pdf/i.test(mime) ? 'pdf' : 'foto', '', extra, { direto: !!lido.conferido });
  } else return texto(env, tel, 'Por enquanto eu entendo texto e áudio. Manda "menu" para ver as opções.');

  const vence = fala.match(/^\s*vence\s+(?:dia\s+)?(\d{1,2})(?:\/(\d{1,2}))?\s*$/i);
  if (vence) {
    const ult = (await sb(env, 'wa_lancamentos?telefone=eq.' + encodeURIComponent(tel) + '&sem_data=eq.true&order=criado_em.desc&limit=1'))[0];
    if (!ult) return texto(env, tel, 'Não achei conta sem data para ajustar.');
    const base = new Date(hoje + 'T12:00:00'); let d = new Date(base.getFullYear(), vence[2] ? +vence[2] - 1 : base.getMonth(), +vence[1], 12);
    if (!vence[2] && d < base) d = new Date(base.getFullYear(), base.getMonth() + 1, +vence[1], 12);
    const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    await sb(env, 'wa_lancamentos?id=eq.' + ult.id, { method: 'PATCH', body: { data: iso, sem_data: false } });
    return texto(env, tel, '✅ Conta de ' + (ult.descricao || 'fornecedor') + ' (' + brl(ult.valor) + ') vence ' + iso.slice(8) + '/' + iso.slice(5, 7) + '. Eu te lembro.');
  }
  const nicho = nichoDe(fala);
  if (nicho) {
    await salvarPerfil(env, tel, { nicho: nicho }).catch(function () {});
    await registrar(env, 'nicho', nicho);
    const N = NICHOS[nicho];
    return N.botoes ? botoes(env, tel, N.texto, N.botoes) : texto(env, tel, N.texto);
  }
  if (ehMenu(fala)) return botoes(env, tel, MENU.texto, MENU.botoes);
  const adm = await comandoAdmin(env, tel, fala); if (adm !== undefined) return adm;
  const ajuste = await comandoConfig(env, tel, cli, fala); if (ajuste !== undefined) return ajuste;
  const pedido = pedidoDeArquivo(fala, hoje); if (pedido) return enviarArquivos(env, tel, pedido);
  const cmd = comando(fala); if (cmd) return responderConsulta(env, tel, cmd, hoje);

  if (/^\s*(boleto|escanear|scanner|digitalizar|como (mando|envio) (o )?boleto)\b/i.test(fala)) return (await botaoEscanear(env, tel, GUIA_SCANNER + '\n\nOu, mais fácil: toque abaixo e aponte a câmera para o papel.')) || texto(env, tel, GUIA_SCANNER);
  const bloqueio = await limiteTeste(env, tel, cli); if (bloqueio) return texto(env, tel, bloqueio);
  const todos = await lancamentosDe(env, tel);
  const nomes = Array.from(new Set(todos.map(function (l) { return l.nome; }).filter(Boolean)));
  const itens = interpretar(fala, hoje, nomes);
  // "a Maria pagou 10" sem falar "fiado": se a Maria deve no fiado, é pagamento do fiado, não venda nova
  if (/\b(pagou|acertou|abateu|devolveu|quitou)\b/i.test(fala) && !/\b(vendi|levou|comprou|pediu)\b/i.test(fala)) {
    const dev = devedores(todos);
    itens.forEach(function (i) { if (i.tipo === 'venda' && i.nome && dev.some(function (d) { return d.nome.toLowerCase() === i.nome.toLowerCase(); })) { i.tipo = 'receb'; if (i.forma === 'fiado') i.forma = ''; } });
  }
  if (!resumoPendente(itens, '').podeConfirmar && museLigado(env) && fala.trim().split(/\s+/).length >= 2) {
    try {
      if (await reservarMuse(env, tel)) {
        const m = await entenderFrase(env, fala, hoje);
        await registrar(env, 'muse', 'frase: ' + m.itens.length + ' itens' + (m.uso ? ' · ' + (m.uso.total_tokens || '') + ' tokens' : ''));
        if (m.itens.length) return pedirConfirmacao(env, tel, m.itens, origem, origem === 'audio' ? fala : '', '\n🤖 Entendi com a ajuda da IA: confira antes de confirmar.');
      }
    } catch (e) { await registrar(env, 'muse', 'frase falhou: ' + String(e && e.message || e).slice(0, 200)); }
  }
  return pedirConfirmacao(env, tel, itens, origem, origem === 'audio' ? fala : '', '', { direto: true });
}

/* Grava os itens (confirmados ou anotados direto) e devolve o que vai junto na resposta */
/* ---------- caderno do fiado (lib/caderno.js) ---------- */
async function consultarSaldo(env, tel, falado) {
  const [lanc, perfil] = await Promise.all([lancamentosDe(env, tel), lerPerfil(env, tel)]);
  const apel = perfil.apelidos || {}, r = acharCliente(falado, lanc || [], apel);
  if (r.varios) return listaOpcoes(env, tel, 'Achei mais de um com "' + falado + '". Qual deles?', 'Escolher', r.varios.map(function (c) { return { id: 'saldo:' + encodeURIComponent(c.nome), titulo: c.nome.slice(0, 24), desc: (c.deve > 0.009 ? 'Deve ' + brl(c.deve) : 'Quite').slice(0, 72) }; }));
  if (!r.cliente) return texto(env, tel, 'Não achei "' + (r.nome || falado) + '" no seu fiado. Para anotar, mande do seu jeito: "' + (r.nome || falado) + ' levou 30 fiado".\n\nSe ele tem apelido, me diga quem é: *Zé = José da Silva*.');
  const c = r.cliente, corpo = textoSaldo(c, hojeSP(), (perfil.prazos || {})[chave(c.nome)], apelidoDe(c.nome, apel));
  if (c.deve > 0.009) return botoes(env, tel, corpo.slice(0, 1024), [{ id: 'cobrar:' + encodeURIComponent(c.nome), titulo: '💰 Cobrar' }]);
  return texto(env, tel, corpo);
}
async function salvarApelido(env, tel, p) {
  const lanc = (await lancamentosDe(env, tel)) || [], s = separarApelido(p);
  const perfil = await lerPerfil(env, tel), apel = Object.assign({}, perfil.apelidos || {});
  if (chave(s.apelido) === chave(s.nome)) return texto(env, tel, 'O apelido precisa ser diferente do nome. Ex.: *Zé = José da Silva*.');
  if (Object.keys(apel).length >= 300) return texto(env, tel, 'Você já tem 300 apelidos salvos. Apague algum pelo caderno antes de salvar outro.');
  apel[chave(s.apelido)] = { n: s.nome, a: s.apelido };
  await salvarPerfil(env, tel, { apelidos: apel });
  // o que já foi anotado com o apelido passa para o nome completo, para o saldo não ficar dividido
  const juntar = lanc.filter(function (l) { return l.nome && chave(l.nome) === chave(s.apelido); }).map(function (l) { return l.id; });
  if (juntar.length) await sb(env, 'wa_lancamentos?telefone=eq.' + encodeURIComponent(tel) + '&id=in.(' + juntar.join(',') + ')', { method: 'PATCH', body: { nome: s.nome } });
  return texto(env, tel, '✅ Combinado: *' + s.apelido + '* é *' + s.nome + '*.' + (juntar.length ? ' Juntei ' + juntar.length + (juntar.length > 1 ? ' anotações que estavam' : ' anotação que estava') + ' como ' + s.apelido + '.' : '') +
    '\n\nAgora pode falar "' + s.apelido + ' levou 30 fiado" ou "quanto o ' + s.apelido + ' deve?" que eu entendo.');
}
async function botaoCaderno(env, tel) {
  if (!env.WA_APP_SECRET) return texto(env, tel, 'O caderno ainda não está disponível.');
  const t = await linkPessoal(env, tel, 'painel', 30);
  return wa(env, tel, { type: 'interactive', interactive: { type: 'cta_url', body: { text: '📒 *Caderno do fiado* para o balcão: procure pelo nome ou apelido, veja o saldo na hora e toque em *Comprou* ou *Pagou*. Fica tudo junto com o que você anota aqui.\n\nAbra no celular ou no computador do caixa. O link vale 30 dias e é só seu: não mande para ninguém.' },
    action: { name: 'cta_url', parameters: { display_text: '📒 Abrir o caderno', url: SITE + '/painel/fiado/#t=' + t } } } });
}

async function salvarItens(env, tel, lista, acao, origem, hoje) {
  const validos = (Array.isArray(lista) ? lista : []).filter(function (i) { return i.tipo && (i.valor || i.tipo === 'horario'); });
  if (validos.some(function (i) { return i.nome && (i.tipo === 'receb' || i.forma === 'fiado'); })) {
    const apel = (await lerPerfil(env, tel)).apelidos || {};
    validos.forEach(function (i) { if (i.nome && (i.tipo === 'receb' || i.forma === 'fiado')) i.nome = resolverNome(i.nome, apel); });
  }
  const itens = validos.map(function (i) {
    const pagoAgora = acao === 'pago' && i.tipo === 'conta' && (i.semData || contaVencida(i));
    return { id: crypto.randomUUID(), telefone: tel, tipo: i.tipo, valor: i.valor, nome: i.nome || null, descricao: i.desc || null,
      data: pagoAgora ? hoje : ((i.tipo === 'conta' && i.semData) ? null : i.data), hora: i.hora || null, forma: i.forma || null, categoria: i.cat || null,
      sem_data: i.tipo === 'conta' && i.semData && !pagoAgora, pago: pagoAgora, recorrencia: i.rec || 'nao', origem: origem || 'texto', texto: i.texto };
  });
  if (itens.length) await sb(env, 'wa_lancamentos', { method: 'POST', body: itens });
  let guardou = false;
  for (let k = 0; k < validos.length; k++) {
    const a = validos[k].arq; if (!a) continue;
    const ext = (a.match(/\.(\w+)$/) || [])[1] || 'jpg';
    if (await moverArquivo(env, a, tel + '/' + itens[k].id + '.' + ext).catch(function () { return false; })) guardou = true;
    else await registrar(env, 'arquivo', 'não moveu ' + a);
  }
  const extras = [];
  const temFiado = itens.some(function (i) { return (i.tipo === 'receb' || (i.tipo === 'venda' && i.forma === 'fiado')) && i.nome; });
  if (temFiado) {
    const todos = await lancamentosDe(env, tel), dev = devedores(todos);
    itens.forEach(function (i) {
      if ((i.tipo === 'receb' || (i.tipo === 'venda' && i.forma === 'fiado')) && i.nome) {
        const d = dev.find(function (p) { return p.nome.toLowerCase() === i.nome.toLowerCase(); });
        const teveFiado = todos.some(function (l) { return l.tipo === 'venda' && l.forma === 'fiado' && l.nome && l.nome.toLowerCase() === i.nome.toLowerCase(); });
        if (d) extras.push(i.nome + ' ainda deve ' + brl(d.deve) + '.');
        else if (teveFiado) extras.push(i.nome + ' está quite. 🙌');
      }
    });
  }
  itens.forEach(function (i) { if (i.sem_data) extras.push('Quando vence a conta de ' + (i.descricao || 'fornecedor') + '? Me manda "vence dia 10" que eu ajusto.'); });
  const atendido = itens.find(function (i) { return (i.tipo === 'venda' || i.tipo === 'horario') && i.nome; });
  return { itens: itens, guardou: guardou, extras: extras, atendido: atendido };
}

/* Uma mensagem só: o que foi anotado + botão Desfazer (quando anotou direto) + Pedir avaliação (quando tem cliente e link do Google) */
async function responderAnotado(env, tel, corpo, r, desfazer) {
  const lista = [];
  if (desfazer && r.itens.length) lista.push({ id: 'desfazer:' + r.itens.map(function (i) { return i.id; }).join(','), titulo: '↩️ Desfazer' });
  if (r.atendido) {
    const perfil = await lerPerfil(env, tel);
    if (perfil.google) {
      corpo += '\n\n⭐ Quer pedir para ' + r.atendido.nome + ' avaliar você no Google? Toque abaixo que eu mando a mensagem pronta para encaminhar.';
      lista.push({ id: 'avaliar:' + encodeURIComponent(r.atendido.nome).slice(0, 200), titulo: '⭐ Pedir avaliação' });
    }
  }
  return lista.length ? botoes(env, tel, corpo, lista) : texto(env, tel, corpo);
}

async function desfazer(env, tel, ref) {
  const ids = String(ref || '').split(',').filter(function (x) { return /^[0-9a-f-]{36}$/i.test(x); });
  const enc = encodeURIComponent(tel);
  const achados = ids.length ? ((await sb(env, 'wa_lancamentos?telefone=eq.' + enc + '&id=in.(' + ids.join(',') + ')&select=id')) || []) : [];
  if (!achados.length) return texto(env, tel, 'Isso já tinha sido desfeito. 👍');
  const arqs = await arquivosDe(env, tel).catch(function () { return {}; });
  await apagarArquivos(env, achados.map(function (a) { return arqs[a.id] && arqs[a.id].caminho; }).filter(Boolean)).catch(function () {});
  await sb(env, 'wa_lancamentos?telefone=eq.' + enc + '&id=in.(' + achados.map(function (a) { return a.id; }).join(',') + ')', { method: 'DELETE' });
  return texto(env, tel, '↩️ Desfeito, apaguei. Manda de novo do seu jeito, com o valor. Ex.: "vendi 50 no pix pro João".');
}

export async function limiteTeste(env, tel, cli) {
  const a = acesso(cli, env);
  return a.ok ? '' : a.msg;
}

export async function pedirConfirmacao(env, tel, itens, origem, ouvido, extra, opcoes) {
  extra = (extra || '') + avisoNotaEmpresa(itens, ouvido);
  const res = resumoPendente(itens, ouvido);
  if (!res.podeConfirmar) return texto(env, tel, res.texto);
  // frase clara: anota direto e oferece Desfazer (uma mensagem só, em vez de "está certo?" + "anotado")
  if (opcoes && opcoes.direto && !res.perguntaPago && itens.length <= 5 && itens.every(function (i) { return !faltaAlgo(i); })) {
    const r = await salvarItens(env, tel, itens, 'ok', origem, hojeSP());
    if (r.itens.length) {
      const corpo = res.texto.replace('Anotei assim:', '✅ Anotado:').replace(/\n\nEstá certo\?$/, '') + (extra || '') +
        (r.guardou ? '\n📁 Guardei o arquivo: quando precisar, me pede "manda o comprovante de ' + ((r.itens[0] && r.itens[0].descricao) || 'tal conta').toLowerCase() + '".' : '') +
        r.extras.map(function (x) { return '\n' + x; }).join('');
      return responderAnotado(env, tel, corpo, r, true);
    }
  }
  const pend = (await sb(env, 'wa_pendentes', { method: 'POST', headers: { Prefer: 'return=representation' }, body: [{ telefone: tel, itens: itens, origem: origem }] }))[0];
  const lista = res.perguntaPago
    ? [{ id: 'pago:' + pend.id, titulo: '✅ Já paguei' }, { id: 'apagar:' + pend.id, titulo: '📅 Vou pagar' }, { id: 'corrigir:' + pend.id, titulo: '✏️ Corrigir' }]
    : [{ id: 'ok:' + pend.id, titulo: '✅ Está certo' }, { id: 'corrigir:' + pend.id, titulo: '✏️ Corrigir' }];
  const corpo = extra ? res.texto.replace(/\n\nEstá certo\?$/, extra + '\n\nEstá certo?') : res.texto;
  return botoes(env, tel, corpo + (res.perguntaPago ? '\nEssa conta já foi paga?' : ''), lista);
}

async function responderConsulta(env, tel, qual, hoje) {
  const lanc = await lancamentosDe(env, tel);
  if (qual === 'contas') {
    const sem = textoSemanas(contasPorSemana(lanc, hoje, 2));
    const abertas = lanc.filter(function (l) { return l.tipo === 'conta' && !l.pago; })
      .sort(function (a, b) { return (a.data || '9999') < (b.data || '9999') ? -1 : 1; });
    if (!abertas.length) return texto(env, tel, sem);
    const pergunta = '\n\nJá pagou alguma? Toque em *Marcar paga*. Em planilha: mande *planilha de contas*.';
    let corpo = sem + pergunta;
    if (corpo.length > 1024) { await texto(env, tel, sem); corpo = pergunta.trim(); }
    return listaOpcoes(env, tel, corpo, '✅ Marcar paga', abertas.slice(0, 10).map(function (l) {
      return { id: 'quitar:' + l.id, titulo: l.descricao || 'Conta', desc: brl(l.valor) + (l.data && !l.sem_data ? ' · vence ' + l.data.slice(8) + '/' + l.data.slice(5, 7) : ' · sem data') };
    }));
  }
  if (qual === 'resumo' || qual.indexOf('resumo:') === 0) return texto(env, tel, textoResumo(lanc, hoje, qual.split(':')[1]));
  const d = devedores(lanc);
  if (!d.length) return texto(env, tel, textoFiado(lanc, hoje));
  return listaOpcoes(env, tel, textoFiado(lanc, hoje).split('\n\n')[0] + '\n\nToque em *Cobrar alguém* e escolha: eu mando a mensagem pronta' + ((await lerPerfil(env, tel)).pix ? ' e o Pix copia e cola' : '') + ' para você encaminhar.\n\n📒 No balcão, mande *caderno*: acha o cliente pelo nome ou apelido e anota com um toque.', 'Cobrar alguém', d.slice(0, 10).map(function (p) { return { id: 'cobrar:' + encodeURIComponent(p.nome), titulo: p.nome, desc: ('Deve ' + brl(p.deve) + (p.desde ? ' · ' + idadeFiado({ desde: p.desde }, hoje) : '')).slice(0, 72) }; }));
}

/* ---------- tabela de preços por foto → serviços da agenda ---------- */
async function tabelaDePrecos(env, tel, arq, legenda) {
  const r = await lerTabelaPrecos(env, arq.bytes, arq.mime, { muse: function () { return reservarMuse(env, tel); } });
  await registrar(env, 'tabela', r.itens.length + ' itens' + (r.porMuse ? ' (IA de reforço)' : '') + (r.erros.length ? ' | ' + r.erros.join('; ') : ''));
  if (!r.itens.length) return texto(env, tel, 'Não consegui ler os preços dessa foto. Tente uma foto mais de perto e reta, ou mande digitado:\n\nserviços:\ncorte 40 30min\nbarba 30 20min');
  const pend = (await sb(env, 'wa_pendentes', { method: 'POST', headers: { Prefer: 'return=representation' }, body: [{ telefone: tel, itens: { servicos: r.itens }, origem: 'tabela' }] }))[0];
  const estimou = r.itens.some(function (i) { return i.tempoEstimado; });
  let corpo = '📋 Li sua tabela (' + r.itens.length + (r.itens.length === 1 ? ' item' : ' itens') + '):\n' + r.itens.slice(0, 25).map(function (i) { return '• ' + i.nome + ' — ' + brl(i.preco) + ' (' + i.minutos + ' min' + (i.tempoEstimado ? '*' : '') + ')'; }).join('\n') +
    (r.itens.length > 25 ? '\n• … e mais ' + (r.itens.length - 25) : '') + (estimou ? '\n\n* tempo que eu estimei. Depois você ajusta mandando "serviços:" com o tempo certo.' : '') + (r.porMuse ? '\n🤖 Li com a ajuda da IA.' : '');
  const ehCardapio = /card[aá]pio|menu|produto|cat[aá]logo|lanche|pedido/i.test(legenda || '');
  const pergunta = '\n\nOnde eu salvo? *Agenda* = serviços com horário marcado. *Cardápio* = produtos para o cliente pedir pelo link.';
  if (corpo.length + pergunta.length > 1024) corpo = corpo.slice(0, 1000 - pergunta.length).replace(/\n[^\n]*$/, '\n• …');
  const agenda = { id: 'tabok:' + pend.id, titulo: '📅 Agenda' }, card = { id: 'cardok:' + pend.id, titulo: '🍔 Cardápio' };
  return botoes(env, tel, corpo + pergunta, (ehCardapio ? [card, agenda] : [agenda, card]).concat([{ id: 'corrigir:' + pend.id, titulo: '✏️ Corrigir' }]));
}

/* ---------- contas pagas, comprovantes e extrato ---------- */
const COMO_EXTRATO = 'No app do banco, abra o *Extrato*, toque em *Exportar* (ou Compartilhar) e escolha *OFX* — é o formato que eu leio melhor. Excel, CSV e PDF também servem.';
function ddmm(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : ''; }

async function quitarConta(env, tel, id, hoje) {
  const l = (await sb(env, 'wa_lancamentos?id=eq.' + encodeURIComponent(id || '') + '&telefone=eq.' + encodeURIComponent(tel) + '&limit=1'))[0];
  if (!l) return texto(env, tel, 'Não achei essa conta. Toque em *📅 Contas da semana* para ver a lista de novo.');
  if (l.pago) return texto(env, tel, 'Essa conta já estava marcada como paga. 👍');
  await sb(env, 'wa_lancamentos?id=eq.' + l.id + '&telefone=eq.' + encodeURIComponent(tel), { method: 'PATCH', body: { pago: true, data: hoje, sem_data: false } });
  return texto(env, tel, '✅ ' + (l.descricao || 'Conta') + ' de ' + brl(l.valor) + ' marcada como paga hoje (' + ddmm(hoje) + ').');
}

function legenda(l) {
  const quando = l.tipo === 'conta' ? (l.pago ? ' · paga ' + ddmm(l.data) : (l.data && !l.sem_data ? ' · vence ' + ddmm(l.data) : ' · sem data')) : (l.data ? ' · ' + ddmm(l.data) : '');
  return (l.descricao || l.nome || 'Comprovante') + ' · ' + brl(l.valor) + quando;
}

async function enviarArquivos(env, tel, pedido) {
  const r = await Promise.all([lancamentosDe(env, tel), arquivosDe(env, tel).catch(function () { return {}; })]);
  const achados = escolherLancamentos(r[0], r[1], pedido, function (d) { return hojeSP(d); });
  const comArq = achados.filter(function (a) { return a.arq; });
  const filtro = (pedido.termo ? ' de "' + pedido.termo + '"' : '') + (pedido.data ? ' do dia ' + ddmm(pedido.data) : '') + (pedido.mes ? ' de ' + pedido.mes.slice(5) + '/' + pedido.mes.slice(0, 4) : '');
  if (!comArq.length) {
    const anotados = (pedido.data || pedido.mes || pedido.termo) ? achados.slice(0, 8) : [];
    if (anotados.length) return texto(env, tel, 'Não tenho o arquivo' + filtro + ', só o que ficou anotado:\n' + anotados.map(function (a) { return '• ' + legenda(a.l); }).join('\n') +
      '\n\nDaqui pra frente eu guardo toda foto e PDF que você me manda.');
    if (!pedido.data && !pedido.mes && !pedido.termo) return texto(env, tel, 'Ainda não tenho comprovante seu guardado. Me manda a foto ou o PDF do boleto ou do recibo que eu leio, anoto e guardo pra você. 📁');
    return texto(env, tel, 'Não achei comprovante' + filtro + '. Tenta com outra data ("comprovantes de 05/12") ou com o nome ("boleto da luz").\n\nSe era para anotar um boleto novo, é só me mandar a foto ou o PDF.');
  }
  const max = (pedido.data || pedido.mes || pedido.termo) ? 5 : 3, lista = comArq.slice(0, max);
  await texto(env, tel, '📁 Achei ' + comArq.length + (comArq.length === 1 ? ' comprovante' : ' comprovantes') + filtro +
    (comArq.length > lista.length ? '. Mando os ' + lista.length + ' mais recentes:' : ':'));
  for (const a of lista) {
    const url = await linkAssinado(env, a.arq.caminho, 3600).catch(function () { return ''; });
    if (!url) { await registrar(env, 'arquivo', 'sem link ' + a.arq.caminho); continue; }
    const leg = legenda(a.l);
    if (a.arq.ext === 'pdf') await wa(env, tel, { type: 'document', document: { link: url, filename: leg.split(' · ')[0].replace(/[^\wÀ-ú -]/g, '').slice(0, 40) + '.pdf', caption: leg } });
    else await wa(env, tel, { type: 'image', image: { link: url, caption: leg } });
  }
  return null;
}

/* nota fiscal em XML: anota como venda (emitente = cliente) ou compra (destinatário = cliente) e guarda o XML */
function cortar(t, n) { t = String(t || '').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
async function responderNota(env, tel, arq, nome) {
  let n = null;
  try { n = lerNota(new TextDecoder('utf-8').decode(arq.bytes)); } catch (e) { n = null; }
  if (!n || !n.valor) return texto(env, tel, 'Recebi o XML, mas não consegui ler essa nota. Mande o XML da NF-e, NFC-e ou NFS-e do jeito que o emissor gera.');
  if (n.cancelada) return texto(env, tel, '🚫 Essa nota consta como *cancelada*, então não anotei.');
  await registrar(env, 'nota', NOME_MODELO[n.modelo] + ' ' + (n.numero || '') + ' ' + n.valor);
  let caminho = null;
  try { caminho = await guardarTemporario(env, tel, arq.bytes, 'application/xml', nome || 'nota.xml'); } catch (e) { await registrar(env, 'arquivo', 'nota não guardou: ' + String(e && e.message || e)); }
  const perfil = await lerPerfil(env, tel), meu = limparCnpj(perfil.cnpj);
  if (meu && (n.emit.doc === meu || n.dest.doc === meu)) return anotarNota(env, tel, n, meu, caminho);
  await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: [{ id: 'nota:' + tel, telefone: JSON.stringify({ n: n, caminho: caminho }), criado_em: '2099-01-01T00:00:00Z' }] });
  const titulo = NOME_MODELO[n.modelo] + (n.numero ? ' nº ' + n.numero : '');
  return botoes(env, tel, '🧾 Recebi a ' + titulo + ' de ' + brl(n.valor) + '.\n\nPara eu saber se é *venda* ou *compra*, qual destes é o seu negócio?' + (meu ? '\n(O CNPJ que eu tinha guardado não está nessa nota.)' : '') + '\n\nEmitente: ' + (n.emit.nome || n.emit.doc) + '\nCliente/tomador: ' + (n.dest.nome || n.dest.doc || 'não identificado'),
    [{ id: 'notaeu:e', titulo: cortar(n.emit.nome || 'Emitente', 20) }].concat(n.dest.doc ? [{ id: 'notaeu:d', titulo: cortar(n.dest.nome || 'Cliente', 20) }] : []));
}
/* Desafio 7 dias: estado na linha desafio:<tel> de wa_mensagens */
async function desafio(env, tel, cli, recomecar) {
  const id = 'desafio:' + tel, hoje = hojeSP();
  let estado = null;
  try { const l = ((await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent(id) + '&select=telefone')) || [])[0]; estado = l ? JSON.parse(l.telefone) : null; } catch (e) { estado = null; }
  const r = passoDesafio(estado, hoje, recomecar);
  if (r.fim) return texto(env, tel, '🏆 Você já fez os 7 dias do desafio! Agora é manter: anote no dia a dia e mande *resumo* toda semana.\n\nPara fazer de novo, mande *desafio de novo*.');
  await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: [{ id: id, telefone: JSON.stringify(r.estado), criado_em: '2099-01-01T00:00:00Z' }] });
  if (!estado || recomecar || (estado.dia !== r.estado.dia)) await registrar(env, 'desafio', 'dia ' + r.estado.dia);
  let corpo = r.texto;
  if (r.estado.dia === 1 && (!estado || recomecar)) { const a1 = acesso(cli, env); if (a1.plano === 'teste' && a1.ok) corpo += '\n\n🎁 Você está no teste grátis: falta' + (a1.resta > 1 ? 'm ' + a1.resta + ' dias' : ' 1 dia') + '.'; }
  if (r.ultimo) {
    const a = acesso(cli, env);
    corpo += '\n\n🏆 *Último dia!* Em uma semana você anotou, conferiu e organizou o caixa pelo WhatsApp.' +
      (PLANOS_ATIVOS.indexOf(a.plano) >= 0 ? ' Obrigado por ser assinante!' : a.ok ? ' Seu teste grátis termina em ' + (a.resta > 1 ? a.resta + ' dias' : '1 dia') + '. Para continuar: ' + linkAssinar(env) : ' Para continuar anotando: ' + linkAssinar(env));
  }
  if (r.botao && corpo.length <= 1024) return botoes(env, tel, corpo, [{ id: 'desafio', titulo: '🎯 Próximo dia' }]);
  return texto(env, tel, corpo);
}
/* "📈 Vendas anotadas em 2026: R$ x de R$ 81.000 do limite do MEI (y%)" */
async function linhaLimite(env, tel, ano, mais) {
  const lim = limiteMEI(ano);
  const fat = (await lancamentosDe(env, tel)).filter(function (l) { return l.tipo === 'venda' && String(l.data || '').slice(0, 4) === String(ano); }).reduce(function (a, l) { return a + Number(l.valor || 0); }, 0) + (mais || 0);
  return '📈 Vendas anotadas em ' + ano + ': ' + brl(fat) + ' de ' + brl(lim) + ' do limite do MEI (' + Math.round(fat / lim * 100) + '%).' + (fat / lim >= 0.8 ? ' ⚠️ Perto do limite: vale conversar com o seu contador.' : '');
}
/* "meu cnpj é …": confere na BrasilAPI e guarda no perfil (nome do negócio, atividade e se é MEI) */
async function salvarCnpj(env, tel, bruto) {
  const c = limparCnpj(bruto);
  if (!cnpjValido(c)) return texto(env, tel, 'Esse CNPJ não fecha: confira os números. Ex.: "meu cnpj é 12.345.678/0001-90".');
  const r = await consultarCnpj(c);
  const perfil = await lerPerfil(env, tel), novo = { cnpj: c };
  if (!r.ok) {
    await salvarPerfil(env, tel, novo);
    if (r.erro === 'nao-encontrado') return texto(env, tel, '✅ Guardei o CNPJ ' + formatarCnpj(c) + ', mas não achei ele na Receita Federal. Se acabou de abrir, pode levar alguns dias para aparecer.');
    return texto(env, tel, '✅ Guardei o CNPJ ' + formatarCnpj(c) + '. A consulta na Receita está fora do ar agora; mais tarde mande de novo que eu confiro a situação.');
  }
  const d = r.dados;
  if (!perfil.negocio && (d.fantasia || d.razao)) novo.negocio = (d.fantasia || d.razao).slice(0, 40);
  novo.atividade = d.atividade; novo.cnae = d.cnae; novo.mei = d.mei; if (!perfil.cidade && d.cidade) novo.cidade = d.cidade;
  await salvarPerfil(env, tel, novo);
  await registrar(env, 'cnpj', d.situacao + (d.mei ? ' MEI' : '') + ' ' + d.cnae);
  let fim = '';
  if (!d.ativa) fim = '\n\n⚠️ O CNPJ não está ativo. Vale falar com o seu contador ou ver no Portal do Empreendedor (gov.br) o que falta regularizar.';
  else if (d.mei) fim = '\n\n' + (await linhaLimite(env, tel, +hojeSP().slice(0, 4), 0)) + '\n🧾 Mande o XML das suas notas que eu anoto e separo venda de compra pelo seu CNPJ.';
  return texto(env, tel, textoCnpj(d) + (novo.negocio ? '\n\n✅ Vou chamar seu negócio de *' + novo.negocio + '* nas cobranças e na agenda. Para trocar: "meu negócio é …".' : '\n\n✅ CNPJ guardado.') + fim);
}
async function anotarNota(env, tel, n, meu, caminho) {
  const item = lancamentoDaNota(n, meu);
  if (!item) return texto(env, tel, 'Essa nota não tem o seu CNPJ, então não anotei.');
  if (caminho) item.arq = caminho;
  let extra = '\n🧾 ' + (item.tipo === 'venda' ? 'Venda' : 'Compra') + ' pela nota' + (n.data ? ' de ' + n.data.split('-').reverse().slice(0, 2).join('/') : '') + '. O XML fica guardado para o contador.';
  if (item.tipo === 'venda' && n.data) {
    extra += '\n' + (await linhaLimite(env, tel, +n.data.slice(0, 4), item.valor));
  }
  return pedirConfirmacao(env, tel, [item], 'nota', '', extra, { direto: true });
}

/* relatório da maquininha (taxas; guarda o que deve cair no banco) ou do iFood */
async function guardarRepasses(env, tel, chave, prev) {
  if (!prev || !prev.length) return;
  try {
    await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: [{ id: chave + tel, telefone: JSON.stringify({ quando: Date.now(), prev: prev.slice(0, 2500) }), criado_em: '2099-01-01T00:00:00Z' }] });
  } catch (e) { await registrar(env, 'relatorio', 'não guardou repasses: ' + String(e && e.message || e).slice(0, 200)); }
}
async function responderRelatorio(env, tel, rel, linhas, nome) {
  if (rel.tipo === 'ifood-conciliacao') {
    const r = conferirIFoodConciliacao(linhas, rel.det);
    await registrar(env, 'relatorio', 'ifood financeiro ' + (nome || '') + ': ' + r.previstos.length + ' repasses');
    await guardarRepasses(env, tel, 'repasses-ifood:', r.previstos);
    return texto(env, tel, r.texto.slice(0, 4000));
  }
  if (rel.tipo === 'ifood-pedidos') {
    await registrar(env, 'relatorio', 'ifood pedidos ' + (nome || ''));
    return texto(env, tel, conferirIFoodPedidos(linhas, rel.det).texto.slice(0, 4000));
  }
  if (rel.tipo === 'ifood') {
    const r = conferirIFood(linhas, rel.det);
    await registrar(env, 'relatorio', 'ifood ' + (nome || ''));
    return texto(env, tel, r.texto.slice(0, 4000));
  }
  const r = conferirMaquininha(linhas, rel.det);
  await registrar(env, 'relatorio', 'maquininha ' + (nome || '') + ': ' + (r.resumo ? r.resumo.qtd + ' vendas' : 'sem vendas'));
  await guardarRepasses(env, tel, 'repasses:', r.previstos);
  return texto(env, tel, r.texto.slice(0, 4000));
}

/* se a maquininha mandou vendas nos últimos 10 dias, cruza os repasses com este extrato */
async function repassesPendentes(env, tel, movs) {
  for (const [chave, fonte] of [['repasses:', ''], ['repasses-ifood:', 'ifood']]) {
    try {
      const l = (await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent(chave + tel) + '&select=telefone')) || [];
      if (!l.length) continue;
      const g = JSON.parse(l[0].telefone || '{}');
      if (!g.prev || Date.now() - (g.quando || 0) > 15 * 86400000) continue;
      const t = conferirRepasses(g.prev, movs, '', fonte);
      if (!t) continue;
      await texto(env, tel, t.slice(0, 4000));
      await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent(chave + tel), { method: 'DELETE' });
    } catch (e) { await registrar(env, 'relatorio', 'repasses falhou: ' + String(e && e.message || e).slice(0, 200)); }
  }
}

async function responderExtrato(env, tel, movs) {
  await repassesPendentes(env, tel, movs);
  const lanc = await lancamentosDe(env, tel);
  const r = conciliar(movs, lanc);
  if (!r) return texto(env, tel, 'Não achei movimentos nesse extrato. ' + COMO_EXTRATO);
  const corpo = textoConciliacao(r);
  // guarda a conferência (fica para sempre: "conferência de novembro" no robô e no painel)
  let conc = '';
  try {
    const c = conferenciaParaGuardar(movs, r); conc = idConferencia(tel, c);
    if (!r.pagas.length && !r.naoAnotadas.length) c.aplicado = 'nada';
    await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: [{ id: conc, telefone: JSON.stringify(c), criado_em: '2099-01-01T00:00:00Z' }] });
  } catch (e) { await registrar(env, 'conferencia', 'não guardou: ' + String(e && e.message || e).slice(0, 200)); conc = ''; }
  const guardada = conc ? '\n\n🗂️ Guardei esta conferência. Para ver depois: "conferência de ' + nomeMes(r.fim.slice(0, 7)).split(' ')[0] + '".' : '';
  if (!r.pagas.length && !r.naoAnotadas.length) return texto(env, tel, corpo + '\n\nEstá tudo batendo com o que você me contou. 🙌' + guardada);
  const itens = { conc: conc,
    quitar: r.pagas.slice(0, 20).map(function (p) { return { id: p.lanc.id, data: p.data }; }),
    novas: r.naoAnotadas.slice(0, 40).map(function (s) { return { tipo: 'despesa', valor: s.v, desc: limparDesc(s.desc), data: s.data, cat: /tarifa|cesta|pacote de servi/i.test(s.desc) ? 'tarifa do banco' : 'extrato', texto: s.desc }; })
  };
  const pend = (await sb(env, 'wa_pendentes', { method: 'POST', headers: { Prefer: 'return=representation' }, body: [{ telefone: tel, itens: itens, origem: 'extrato' }] }))[0];
  const lista = [];
  let pergunta;
  if (itens.quitar.length && itens.novas.length) {
    pergunta = '\n\nMarco as contas como pagas e anoto as saídas como gastos?';
    lista.push({ id: 'extok:' + pend.id, titulo: '✅ Sim, tudo' }, { id: 'extpagas:' + pend.id, titulo: '📅 Só as contas' });
  } else if (itens.quitar.length) {
    pergunta = '\n\nMarco essas contas como pagas?';
    lista.push({ id: 'extpagas:' + pend.id, titulo: '✅ Marcar pagas' });
  } else {
    pergunta = '\n\nAnoto essas saídas como gastos?' + (r.naoAnotadas.length > 40 ? ' (as 40 primeiras)' : '');
    lista.push({ id: 'extok:' + pend.id, titulo: '✅ Anotar gastos' });
  }
  lista.push({ id: 'corrigir:' + pend.id, titulo: '✖️ Não mexer' });
  let msg = corpo + pergunta;
  if (msg.length > 1024) msg = msg.slice(0, 1000 - pergunta.length).replace(/\n[^\n]*$/, '\n• …') + pergunta;
  return botoes(env, tel, msg, lista);
}

async function marcarConferencia(env, tel, id, aplicado) {
  if (!id || id.indexOf('conciliacao:' + tel + ':') !== 0) return;
  try {
    const l = ((await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent(id) + '&select=telefone')) || [])[0];
    if (!l) return;
    const c = JSON.parse(l.telefone); c.aplicado = aplicado;
    await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { telefone: JSON.stringify(c) } });
  } catch (e) { /* a conferência não depende disso */ }
}
async function aplicarExtrato(env, tel, cli, x, anotar) {
  const quitar = x.quitar || [], novas = anotar ? (x.novas || []) : [];
  await marcarConferencia(env, tel, x.conc, anotar ? 'tudo' : 'contas');
  for (const q of quitar) await sb(env, 'wa_lancamentos?id=eq.' + encodeURIComponent(q.id) + '&telefone=eq.' + encodeURIComponent(tel) + '&pago=eq.false', { method: 'PATCH', body: { pago: true, data: q.data, sem_data: false } });
  let resp = quitar.length ? '✅ ' + quitar.length + (quitar.length === 1 ? ' conta marcada como paga.' : ' contas marcadas como pagas.') : '';
  if (novas.length) {
    const ac = acesso(cli, env);
    const cabe = ac.ok ? novas.length : 0;
    if (cabe) {
      await sb(env, 'wa_lancamentos', { method: 'POST', body: novas.slice(0, cabe).map(function (i) {
        return { id: crypto.randomUUID(), telefone: tel, tipo: 'despesa', valor: i.valor, nome: null, descricao: i.desc, data: i.data, hora: null, forma: 'banco', categoria: i.cat,
          sem_data: false, pago: false, recorrencia: 'nao', origem: 'extrato', texto: String(i.texto || '').slice(0, 300) };
      }) });
      resp += (resp ? '\n' : '') + '📝 ' + cabe + (cabe === 1 ? ' gasto anotado' : ' gastos anotados') + ' a partir do extrato.';
    }
    if (cabe < novas.length) resp += (resp ? '\n\n' : '') + ac.msg;
  }
  return texto(env, tel, (resp || 'Pronto.') + '\n\nToque em *📊 Resumo do mês* para ver como ficou.');
}

/* ---------- rotas ---------- */
async function diagnostico(env, assinar) {
  const out = { quando: new Date().toISOString(),
    variaveis: { WA_TOKEN: !!env.WA_TOKEN, WA_APP_SECRET: !!env.WA_APP_SECRET, WA_PHONE_ID: !!env.WA_PHONE_ID, WA_VERIFY_TOKEN: !!env.WA_VERIFY_TOKEN,
      SUPABASE_URL: !!env.SUPABASE_URL, SUPABASE_SERVICE_KEY: !!env.SUPABASE_SERVICE_KEY, AI: !!env.AI } };
  const mc = museConfig(env);
  out.muse = { ligado: museLigado(env), chave: !!mc.chave, base: mc.base, modelo: mc.modelo, limite_dia: mc.limiteDia, recusado_contributor: mc.bloqueado };
  try {
    const linhas = await sb(env, 'wa_mensagens?id=like.diag:*&select=id,telefone,criado_em&order=criado_em.desc');
    out.banco = 'ok'; out.eventos = linhas;
    out.mensagens_recebidas = ((await sb(env, 'wa_mensagens?id=like.wamid*&select=id')) || []).length;
    const u = ((await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('uso:total:' + hojeSP().slice(0, 7)) + '&select=telefone')) || [])[0];
    out.mensagens_enviadas_no_mes = u ? +u.telefone : 0;
    out.custo_estimado_meta = 'R$ ' + (Math.max(0, out.mensagens_enviadas_no_mes - 1000) * PRECO_MSG).toFixed(2);
  } catch (e) { out.banco = String(e.message || e).slice(0, 300); }
  try {
    const r = await fetch(GRAPH + (env.WA_GRAPH_VERSION || 'v25.0') + '/' + env.WA_PHONE_ID + '?fields=display_phone_number,verified_name,quality_rating,status,code_verification_status,platform_type,is_on_biz_app,name_status',
      { headers: { Authorization: 'Bearer ' + env.WA_TOKEN } });
    const j = await r.json().catch(function () { return null; });
    out.token = r.ok ? { ok: true, numero: j && j.display_phone_number, nome: j && j.verified_name, status: j && j.status, codigo: j && j.code_verification_status, plataforma: j && j.platform_type, no_app: j && j.is_on_biz_app, nome_status: j && j.name_status }
      : { ok: false, erro: j && j.error ? (j.error.code + ' ' + j.error.message) : r.status };
  } catch (e) { out.token = { ok: false, erro: String(e.message || e).slice(0, 200) }; }
  try {
    const d = await fetch(GRAPH + (env.WA_GRAPH_VERSION || 'v25.0') + '/debug_token?input_token=' + encodeURIComponent(env.WA_TOKEN || '') + '&access_token=' + encodeURIComponent(env.WA_TOKEN || ''))
      .then(function (r) { return r.json(); });
    const x = (d && d.data) || {};
    out.permissoes = { tipo: x.type, app: x.app_id, valido: x.is_valid, vence: x.expires_at === 0 ? 'nunca' : x.expires_at,
      escopos: x.scopes, alvos: (x.granular_scopes || []).map(function (g) { return g.scope + ': ' + (g.target_ids || ['todos']).join(','); }),
      erro: d && d.error ? d.error.message : undefined };
  } catch (e) { out.permissoes = { erro: String(e.message || e).slice(0, 200) }; }
  // conta do WhatsApp (WABA): o token enxerga? o app está inscrito para receber as mensagens?
  const waba = env.WA_WABA_ID || '1328661309075035', v = env.WA_GRAPH_VERSION || 'v25.0', auth = { Authorization: 'Bearer ' + env.WA_TOKEN };
  const lerJ = function (r) { return r.json().catch(function () { return null; }); };
  const resumo = function (j) { return j && j.error ? { erro: j.error.code + ' ' + j.error.message } : j; };
  try {
    if (assinar) out.inscrever = resumo(await fetch(GRAPH + v + '/' + waba + '/subscribed_apps', { method: 'POST', headers: auth }).then(lerJ));
    out.conta = resumo(await fetch(GRAPH + v + '/' + waba + '?fields=id,name,currency,message_template_namespace', { headers: auth }).then(lerJ));
    out.apps_inscritos = resumo(await fetch(GRAPH + v + '/' + waba + '/subscribed_apps', { headers: auth }).then(lerJ));
    out.numeros = resumo(await fetch(GRAPH + v + '/' + waba + '/phone_numbers?fields=id,display_phone_number,status,code_verification_status,platform_type', { headers: auth }).then(lerJ));
  } catch (e) { out.conta = { erro: String(e.message || e).slice(0, 200) }; }
  return new Response(JSON.stringify(out, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

/* Configuração guardada no banco (sobrepõe as variáveis do Cloudflare): número e conta ativos do robô.
   Fica em wa_mensagens com id "config:…" e data no futuro, para a limpeza automática não apagar. */
/* Limite diário da IA de reforço (protege os créditos): linha config:muse_dia = "AAAA-MM-DD|n" */
export async function reservarMuse(env, tel) {
  if (!museLigado(env)) return false;
  const lim = museConfig(env).limiteDia, hoje = hojeSP();
  try {
    if (tel) {
      // limite por cliente no mês (protege o preço de R$ 29,99): MUSE_LIMITE_CLIENTE_MES, padrão 30
      const limCli = parseInt(env.MUSE_LIMITE_CLIENTE_MES, 10) || 30, chave = 'musecli:' + tel + ':' + hoje.slice(0, 7);
      const lc = ((await sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent(chave) + '&select=telefone')) || [])[0];
      const usado = lc ? (parseInt(lc.telefone, 10) || 0) : 0;
      if (usado >= limCli) { await registrar(env, 'muse', 'limite do cliente no mês (' + limCli + ')'); return false; }
      await sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: [{ id: chave, telefone: String(usado + 1), criado_em: '2099-01-01T00:00:00Z' }] });
    }
    const l = ((await sb(env, 'wa_mensagens?id=eq.config:muse_dia&select=telefone')) || [])[0];
    const p = String((l && l.telefone) || '').split('|');
    const n = p[0] === hoje ? (parseInt(p[1], 10) || 0) : 0;
    if (n >= lim) { await registrar(env, 'muse', 'limite do dia atingido (' + lim + ')'); return false; }
    await salvarConfig(env, 'muse_dia', hoje + '|' + (n + 1));
    return true;
  } catch (e) { return false; }
}

export async function comConfig(env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return env;
  try {
    const linhas = await sb(env, 'wa_mensagens?id=in.(config:phone_id,config:waba_id,config:modelos)&select=id,telefone');
    const c = {}; (linhas || []).forEach(function (l) { c[l.id] = l.telefone; });
    return Object.assign({}, env, { WA_PHONE_ID: c['config:phone_id'] || env.WA_PHONE_ID, WA_WABA_ID: c['config:waba_id'] || env.WA_WABA_ID,
      WA_MODELO_HORARIO: env.WA_MODELO_HORARIO || 'novo_pedido_horario', _modelosCriados: !!c['config:modelos'] });
  } catch (e) { return env; }
}
function salvarConfig(env, chave, valor) {
  return sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: [{ id: 'config:' + chave, telefone: String(valor), criado_em: '2099-01-01T00:00:00Z' }] });
}

/* Ativação do número (uma vez): página protegida pelo WA_VERIFY_TOKEN.
   O dono digita o código do SMS e escolhe o PIN; o servidor só repassa para a Meta. */
async function ativacao(env, u) {
  const v = env.WA_GRAPH_VERSION || 'v25.0', auth = { Authorization: 'Bearer ' + env.WA_TOKEN, 'Content-Type': 'application/json' };
  const waba = env.WA_WABA_ID || '1328661309075035';
  let id = env.WA_PHONE_ID;
  const acao = u.searchParams.get('acao') || '';
  let msg = '';
  const erroMeta = function (j) { return 'Erro da Meta: ' + j.error.code + ' – ' + (j.error.error_user_msg || j.error.message); };
  const chamar = async function (caminho, corpo) {
    const r = await fetch(GRAPH + v + '/' + id + caminho, { method: 'POST', headers: auth, body: corpo ? JSON.stringify(corpo) : undefined });
    const j = await r.json().catch(function () { return {}; });
    return j && j.error ? erroMeta(j) : 'Pronto: ' + JSON.stringify(j);
  };
  if (acao === 'cadastrar') {
    const tel = (u.searchParams.get('telefone') || '').replace(/\D/g, '').replace(/^55/, '');
    const nome = (u.searchParams.get('nome') || 'Micro No Controle').slice(0, 60);
    const r = await fetch(GRAPH + v + '/' + waba + '/phone_numbers?cc=55&phone_number=' + encodeURIComponent(tel) + '&verified_name=' + encodeURIComponent(nome), { method: 'POST', headers: auth });
    const j = await r.json().catch(function () { return {}; });
    if (j && j.id) { id = j.id; await salvarConfig(env, 'phone_id', id); msg = 'Número cadastrado na conta (ID ' + id + '). Agora peça o código.'; }
    else msg = j && j.error ? erroMeta(j) : 'Resposta inesperada: ' + JSON.stringify(j);
  }
  if (acao === 'conta') { const nova = (u.searchParams.get('id') || '').replace(/\D/g, ''); if (nova) { await salvarConfig(env, 'waba_id', nova); msg = 'Conta do WhatsApp trocada para ' + nova + '. Recarregue a página.'; } }
  if (acao === 'usar') { const novo = (u.searchParams.get('id') || '').replace(/\D/g, ''); if (novo) { id = novo; await salvarConfig(env, 'phone_id', id); msg = 'O robô agora usa o número de ID ' + id + '.'; } }
  if (acao === 'pedir') msg = await chamar('/request_code?code_method=' + (u.searchParams.get('via') === 'VOICE' ? 'VOICE' : 'SMS') + '&language=pt_BR');
  if (acao === 'confirmar') msg = await chamar('/verify_code?code=' + encodeURIComponent((u.searchParams.get('codigo') || '').replace(/\D/g, '')));
  if (acao === 'registrar') msg = await chamar('/register', { messaging_product: 'whatsapp', pin: (u.searchParams.get('pin') || '').replace(/\D/g, '').slice(0, 6) });
  let info = '', lista = [], erroLista = '';
  try {
    const j = await fetch(GRAPH + v + '/' + id + '?fields=display_phone_number,verified_name,status,code_verification_status,platform_type', { headers: auth }).then(function (r) { return r.json(); });
    info = j.error ? 'nenhum número ativo (cadastre no passo 0)' : (j.display_phone_number + ' · ' + j.verified_name + ' · status ' + j.status + ' · código ' + j.code_verification_status + ' · ' + j.platform_type);
  } catch (e) { info = String(e.message || e); }
  try {
    const j = await fetch(GRAPH + v + '/' + waba + '/phone_numbers?fields=id,display_phone_number,status,code_verification_status', { headers: auth }).then(function (r) { return r.json(); });
    if (j.error) erroLista = erroMeta(j); else lista = j.data || [];
  } catch (e) { erroLista = String(e.message || e); }
  const esc = function (x) { return String(x).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  const tk = '<input type="hidden" name="ativar" value="' + esc(u.searchParams.get('ativar')) + '">';
  const numeros = erroLista ? '<p class="m">Conta ' + esc(waba) + ': ' + esc(erroLista) + '</p>'
    : (lista.length ? '<ul>' + lista.map(function (n) {
      return '<li>' + esc(n.display_phone_number) + ' · ' + esc(n.status) + ' · ' + esc(n.code_verification_status) + (n.id === id ? ' <b>(em uso)</b>' : ' <a href="?ativar=' + encodeURIComponent(u.searchParams.get('ativar')) + '&acao=usar&id=' + esc(n.id) + '">usar este</a>') + '</li>';
    }).join('') + '</ul>' : '<p>Nenhum número na conta ainda.</p>');
  const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">' +
    '<title>Ativar número do robô</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:560px;margin:24px auto;padding:0 16px;color:#16241d}' +
    'form{border:1px solid #cfd8d3;border-radius:10px;padding:14px;margin:14px 0}input{font:inherit;padding:8px;border:1px solid #9aa9a1;border-radius:6px;width:10em}' +
    'button{font:inherit;padding:8px 14px;border:0;border-radius:6px;background:#0f6b4b;color:#fff;cursor:pointer}.m{background:#eef6f1;padding:10px;border-radius:8px;word-break:break-word}</style>' +
    '<h1>Ativar número do robô</h1><p>Em uso: <b>' + esc(info) + '</b></p>' + (msg ? '<p class="m">' + esc(msg) + '</p>' : '') +
    '<p>Números na conta do WhatsApp:</p>' + numeros +
    '<form><b>0. Cadastrar o número na conta</b><p>Só se ele não aparecer na lista acima. Precisa estar fora do app WhatsApp do celular.</p>' + tk + '<input type="hidden" name="acao" value="cadastrar">' +
    '<input name="telefone" value="61 98225-4407" inputmode="tel"> <input name="nome" value="Micro No Controle"> <button>Cadastrar</button></form>' +
    '<form><b>1. Pedir o código</b><br>' + tk + '<input type="hidden" name="acao" value="pedir">' +
    '<label><input type="radio" name="via" value="SMS" checked style="width:auto"> SMS</label> <label><input type="radio" name="via" value="VOICE" style="width:auto"> Ligação</label> <button>Pedir código</button></form>' +
    '<form><b>2. Digitar o código que chegou</b><br>' + tk + '<input type="hidden" name="acao" value="confirmar"><input name="codigo" inputmode="numeric" autocomplete="one-time-code" placeholder="código"> <button>Confirmar</button></form>' +
    '<form><b>3. Criar um PIN de 6 dígitos e ligar o número</b><p>Guarde esse PIN: a Meta pede se o número for registrado de novo.</p>' + tk + '<input type="hidden" name="acao" value="registrar"><input name="pin" inputmode="numeric" maxlength="6" placeholder="PIN"> <button>Ligar número</button></form>';
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}

/* Modelos de mensagem (fora da janela de 24 h). ?diag=…&modelos=ver | criar. A Meta aprova em minutos ou horas. */
const MODELOS = [
  { name: 'novo_pedido_horario', language: 'pt_BR', category: 'UTILITY', components: [
    { type: 'BODY', text: 'Novo pedido de horário pelo seu link de agendamento: {{1}} quer {{2}} em {{3}}. Toque abaixo para confirmar ou recusar.', example: { body_text: [['Pedro', 'Corte', 'sábado 06/12 às 15:00']] } },
    { type: 'BUTTONS', buttons: [{ type: 'QUICK_REPLY', text: 'Confirmar' }, { type: 'QUICK_REPLY', text: 'Recusar' }] }] },
  { name: 'resumo_contas', language: 'pt_BR', category: 'UTILITY', components: [
    { type: 'BODY', text: 'Bom dia! Lembrete das suas contas: {{1}}. Total: {{2}}. Responda "contas" para ver a lista e marcar as que já pagou.', example: { body_text: [['Luz vence hoje, Aluguel vence em 3 dias', 'R$ 1.380,00']] } }] }
];
async function criarModelosUmaVez(env) {
  try {
    await salvarConfig(env, 'modelos', 'pedido ' + new Date().toISOString());
    const r = await modelosMeta(env, true);
    const j = await r.json().catch(function () { return {}; });
    await registrar(env, 'modelos', (j.criados || []).map(function (c) { return c.nome + ' ' + c.status + ' ' + String(c.resposta || '').slice(0, 120); }).join(' | '));
  } catch (e) { await registrar(env, 'modelos', 'falhou: ' + String(e && e.message || e).slice(0, 200)); }
}
async function modelosMeta(env, criar) {
  const waba = env.WA_WABA_ID, base = GRAPH + (env.WA_GRAPH_VERSION || 'v25.0') + '/' + waba + '/message_templates', out = { waba: waba, criados: [] };
  if (criar) for (const m of MODELOS) {
    const r = await fetch(base, { method: 'POST', headers: { Authorization: 'Bearer ' + env.WA_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(m) });
    out.criados.push({ nome: m.name, status: r.status, resposta: (await r.text()).slice(0, 300) });
  }
  const r = await fetch(base + '?fields=name,status,category,language&limit=50', { headers: { Authorization: 'Bearer ' + env.WA_TOKEN } });
  out.modelos = await r.json().catch(function () { return null; });
  return new Response(JSON.stringify(out, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}

/* Teste da leitura de documento com um arquivo do próprio site (ex.: ?diag=…&ler=/assets/teste/boleto-exemplo.jpg) */
async function testeLeitura(env, u) {
  const alvo = new URL(u.searchParams.get('ler'), u.origin);
  if (alvo.origin !== u.origin) return new Response('só arquivos do próprio site', { status: 400 });
  const r = await fetch(alvo.toString());
  const bytes = await r.arrayBuffer(), mime = r.headers.get('content-type') || '';
  const t0 = Date.now();
  const lido = await lerDocumento(env, bytes, mime, alvo.pathname.split('/').pop(), hojeSP());
  return new Response(JSON.stringify({ arquivo: alvo.pathname, mime: mime, bytes: bytes.byteLength, ms: Date.now() - t0, itens: lido.itens, aviso: lido.aviso, conferido: lido.conferido, erros: lido.erros, lido: lido.lido }, null, 2),
    { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  if (u.searchParams.get('hub.mode') === 'subscribe' && env.WA_VERIFY_TOKEN && u.searchParams.get('hub.verify_token') === env.WA_VERIFY_TOKEN)
    return new Response(u.searchParams.get('hub.challenge') || '', { status: 200 });
  if (env.WA_VERIFY_TOKEN && u.searchParams.get('ativar') === env.WA_VERIFY_TOKEN) return ativacao(await comConfig(env), u);
  if (env.WA_VERIFY_TOKEN && u.searchParams.get('diag') === env.WA_VERIFY_TOKEN && u.searchParams.get('ler')) return testeLeitura(env, u);
  if (env.WA_VERIFY_TOKEN && u.searchParams.get('diag') === env.WA_VERIFY_TOKEN && u.searchParams.get('modelos')) return modelosMeta(await comConfig(env), u.searchParams.get('modelos') === 'criar');
  if (env.WA_VERIFY_TOKEN && u.searchParams.get('diag') === env.WA_VERIFY_TOKEN && u.searchParams.get('muse')) {
    // teste da IA de reforço: ?diag=…&muse=vendi trinta conto no pix pro zé
    const inicio = Date.now(); let out;
    try { out = Object.assign({ ok: true }, await entenderFrase(env, u.searchParams.get('muse'), hojeSP())); }
    catch (e) { out = { ok: false, erro: String(e && e.message || e).slice(0, 300) }; }
    out.config = (function (c) { return { base: c.base, modelo: c.modelo, chave: !!c.chave, recusado_contributor: c.bloqueado }; })(museConfig(env));
    out.ms = Date.now() - inicio;
    return new Response(JSON.stringify(out, null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  }
  if (env.WA_VERIFY_TOKEN && u.searchParams.get('diag') === env.WA_VERIFY_TOKEN) return diagnostico(await comConfig(env), u.searchParams.get("inscrever") === "1");
  return new Response('ok', { status: env.WA_VERIFY_TOKEN ? 403 : 200 });
}

export async function onRequestPost({ request, env, waitUntil }) {
  const corpo = await request.text();
  if (!(await assinaturaValida(env.WA_APP_SECRET, corpo, request.headers.get('x-hub-signature-256')))) {
    const nota = registrar(env, 'assinatura', 'recusada; segredo cadastrado: ' + (env.WA_APP_SECRET ? 'sim' : 'não') + '; cabeçalho: ' + (request.headers.get('x-hub-signature-256') ? 'sim' : 'não'));
    if (typeof waitUntil === 'function') waitUntil(nota); else await nota;
    return new Response('assinatura inválida', { status: 401 });
  }
  let dados; try { dados = JSON.parse(corpo); } catch (e) { return new Response('json', { status: 400 }); }
  env = comUso(await comConfig(env));
  const tarefas = [];
  (dados.entry || []).forEach(function (en) {
    (en.changes || []).forEach(function (ch) {
      const v = ch.value || {};
      (v.statuses || []).forEach(function (st) {
        const err = (st.errors || []).map(function (e) { return e.code + ' ' + (e.title || '') + ' ' + ((e.error_data && e.error_data.details) || ''); }).join('; ');
        tarefas.push(registrar(env, 'status', st.status + ' para ' + String(st.recipient_id || '').slice(0, 6) + '…' + (err ? ' | ' + err : '')));
      });
      (v.messages || []).forEach(function (m) {
        const contato = (v.contacts || []).find(function (c) { return c.wa_id === m.from; });
        tarefas.push(registrar(env, 'recebida', 'de ' + String(m.from).slice(0, 6) + '… (' + String(m.from).length + ' dígitos), tipo ' + m.type)
          .then(function () { return tratar(env, m, contato); })
          .then(function (r) { if (r !== 'repetida' && r !== 'travado' && r !== 'repassada') return agenteDoDia(env, numeroBR(m.from)); })
          .catch(function (e) { console.log('erro robo', e && e.message); return registrar(env, 'erro', String(e && e.message || e)); }));
      });
    });
  });
  if (!env._modelosCriados && env.WA_TOKEN && env.WA_WABA_ID && tarefas.length) tarefas.push(criarModelosUmaVez(env));
  const tudo = Promise.all(tarefas).then(function () { return gravarUso(env); });
  if (typeof waitUntil === 'function') waitUntil(tudo); else await tudo;
  return new Response('ok', { status: 200 });
}
