/* Micro no Controle — cérebro do robô do WhatsApp (sem IA para entender).
   Recebe o que o dono falou ou escreveu, separa em lançamentos e monta as respostas.
   Usa o mesmo motor do "Falar" do app (app/falar.js). Roda na Cloudflare e no Node (testes). */
import falar from '../app/falar.js';

const TIPOS = {
  venda: '💰 Venda', despesa: '🧾 Despesa', retirada: '🏠 Pra casa',
  receb: '🤝 Fiado pago', conta: '📅 Conta a pagar', horario: '✂️ Horário'
};
const FORMAS = { dinheiro: 'dinheiro', pix: 'Pix', debito: 'débito', credito: 'crédito', ifood: 'iFood', fiado: 'fiado' };

function sa(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
export function brl(n) { return 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.'); }
function dm(iso) { if (!iso) return ''; const p = iso.split('-'); return p[2] + '/' + p[1]; }
function hojeIsoSP() { return new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10); }
function dma(iso) { if (!iso) return ''; const p = iso.split('-'); return p[2] + '/' + p[1] + (p[0] !== hojeIsoSP().slice(0, 4) ? '/' + p[0] : ''); }
export function contaVencida(i) { return i.tipo === 'conta' && !i.semData && !!i.data && i.data < hojeIsoSP(); }
function diasAte(iso) { return Math.round((new Date(iso + 'T00:00:00Z') - new Date(hojeIsoSP() + 'T00:00:00Z')) / 86400000); }
/* Texto do vencimento com alerta: vencida, vence hoje, amanhã ou nos próximos 7 dias */
function textoVencimento(iso) {
  const d = diasAte(iso);
  if (d < 0) return ' ⚠️ venceu em ' + dma(iso) + (d === -1 ? ' (ontem)' : ' (há ' + (-d) + ' dias)');
  if (d === 0) return ' 🔴 vence HOJE (' + dma(iso) + ')';
  if (d === 1) return ' 🟠 vence amanhã (' + dma(iso) + ')';
  if (d <= 7) return ' 🟡 vence em ' + d + ' dias (' + dma(iso) + ')';
  return ' vence ' + dma(iso);
}

/* Separa uma fala comprida em pedaços, um por lançamento.
   "o cara da Skol deixou 5 caixas, foi 320, e o Zé pagou 50" -> 2 pedaços */
const VERBOS = '(?:vendi|vendeu|gastei|comprei|paguei|pagou|recebi|tirei|levou|deixou|entregou|trouxe|marca|marcar|agenda|anota|conta|boleto|acertou|abateu|deve|devendo)';
export function dividir(texto) {
  const t = String(texto || '').replace(/\s+/g, ' ').trim();
  if (!t) return [];
  const pedacos = t.split(/(?<=[.!?;])\s+|\n+/).flatMap(function (frase) {
    // quebra em " e " / ", e " / " depois " / " também " quando o que vem depois tem verbo de lançamento
    return frase.split(new RegExp('\\s*(?:,\\s*)?\\b(?:e|depois|tamb[eé]m|e tamb[eé]m|e depois)\\s+(?=(?:\\S+\\s+){0,6}?' + VERBOS + '\\b)', 'i'));
  }).map(function (p) { return p.replace(/^[,\s]+|[,\s.]+$/g, ''); }).filter(Boolean);
  // junta pedaço sem número ao anterior (ex.: "anota aí")
  const out = [];
  pedacos.forEach(function (p) { if (!/\d|\b(cem|cinquenta|vinte|trinta|quarenta|sessenta|setenta|oitenta|noventa|mil|dez|quinze)\b/i.test(p) && out.length) out[out.length - 1] += ', ' + p; else out.push(p); });
  return out;
}

/* Ajustes do robô por cima do motor do Falar, para o jeito que o dono fala no áudio */
function ajustar(r, pedaco) {
  const t = falar.palavrasParaNumeros(sa(pedaco));
  // fornecedor entregou e "foi/deu/ficou X" -> conta a pagar do fornecedor (pergunta se já pagou)
  const entrega = /\b(deixou|entregou|trouxe|chegou|mandou)\b/.test(t);
  const foi = t.match(/\b(?:foi|deu|ficou|custou|saiu|sao|e)\s+(?:r\$\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\b/);
  if (entrega && foi) {
    r.valor = Math.round(parseFloat(foi[1].replace(/\./g, '').replace(',', '.')) * 100) / 100;
    if (!/\b(paguei|ja paguei|pago)\b/.test(t)) { r.tipo = 'conta'; r.semData = !/\b(dia \d|amanha|vence|semana que vem)\b/.test(t); }
    else r.tipo = 'despesa';
    if (!r.cat || r.cat === 'outros') r.cat = 'mercadoria';
    if (r.nome) { r.desc = r.nome; r.nome = ''; }
  }
  // "o cliente do fiado pagou", "o Zé pagou 50 do fiado" -> fiado pago
  if (/\bfiado\b/.test(t) && /\b(pagou|acertou|abateu|deu|devolveu)\b/.test(t) && !/\b(vendi|levou)\b/.test(t)) { r.tipo = 'receb'; r.forma = r.forma === 'fiado' ? '' : r.forma; }
  // "a Lúcia ficou devendo 180", "o Zé tá devendo 40", "pendurou 30" -> venda fiado (não é pagamento)
  if (/\b(ficou devendo|ficou me devendo|ta devendo|esta devendo|pendurou|vai pagar depois|paga depois|vai me pagar)\b/.test(t) && !/\b(pagou|acertou|abateu)\b/.test(t)) { r.tipo = 'venda'; r.forma = 'fiado'; }
  // "levou X fiado" -> venda fiado
  if (/\blevou\b/.test(t) && /\b(fiado|pendura|pendurou|anota|na conta)\b/.test(t)) { r.tipo = 'venda'; r.forma = 'fiado'; }
  // nome composto no fiado: "o José da Silva levou 50 fiado" fica "José da Silva", não só "Silva"
  if (r.nome && (r.tipo === 'receb' || (r.tipo === 'venda' && r.forma === 'fiado'))) {
    const mc = String(pedaco).match(/(?:^|\b(?:o|a|seu|dona|sr\.?|sra\.?)\s+)([A-ZÀ-Ý][a-zà-ÿ]+(?:\s+(?:d[aeo]s?\s+)?[A-ZÀ-Ý][a-zà-ÿ]+){1,3})\s+(?:levou|pagou|acertou|abateu|deu|devolveu|pendurou|comprou|ficou)\b/);
    if (mc && (' ' + sa(mc[1]) + ' ').indexOf(' ' + sa(r.nome) + ' ') >= 0) r.nome = mc[1];
  }
  return r;
}

export function interpretar(texto, hojeIso, nomes) {
  return dividir(texto).map(function (p) {
    const r = ajustar(falar.entender(p, hojeIso, nomes || []), p);
    return { tipo: r.tipo, valor: r.valor || 0, nome: r.nome || '', desc: r.desc || '', data: r.data, hora: r.hora || '',
      forma: r.forma || '', cat: r.cat || '', semData: !!r.semData, rec: r.rec || 'nao', texto: p };
  });
}

export function faltaAlgo(i) {
  if (!i.tipo) return 'não entendi se é venda, gasto ou conta';
  if (!i.valor && i.tipo !== 'horario') return 'faltou o valor';
  if ((i.tipo === 'receb') && !i.nome) return 'faltou quem pagou';
  if (i.tipo === 'horario' && (!i.nome || !i.hora)) return 'faltou o nome ou a hora';
  return '';
}

export function linha(i, n) {
  const pre = (n ? n + '. ' : '') + (TIPOS[i.tipo] || '❓');
  if (!i.tipo) return pre + ' ' + '"' + i.texto + '"';
  const quem = i.nome || i.desc;
  let s = pre + ': ' + (quem ? quem + ' ' : '') + (i.tipo === 'horario' ? '' : brl(i.valor));
  if (i.tipo === 'horario') s += dm(i.data) + ' às ' + i.hora + (i.desc ? ' (' + i.desc + ')' : '');
  else if (i.tipo === 'conta') s += i.semData ? ' (sem data de vencimento)' : textoVencimento(i.data);
  else if (i.forma) s += ' no ' + FORMAS[i.forma];
  const f = faltaAlgo(i); if (f) s += ' ⚠️ ' + f;
  return s;
}

export function resumoPendente(itens, ouvido) {
  const ok = itens.filter(function (i) { return !faltaAlgo(i); });
  let txt = (ouvido ? '🎧 Ouvi: "' + ouvido.slice(0, 300) + '"\n\n' : '') + 'Anotei assim:\n' + itens.map(function (i, k) { return linha(i, itens.length > 1 ? k + 1 : 0); }).join('\n');
  if (!ok.length) txt += '\n\nNão consegui entender o suficiente. Manda de novo com o valor, por exemplo: "vendi 50 no pix pro João".';
  else txt += '\n\nEstá certo?';
  return { texto: txt, podeConfirmar: ok.length > 0, perguntaPago: itens.some(function (i) { return i.tipo === 'conta' && (i.semData || contaVencida(i)); }) };
}

export const MENU = {
  texto: 'Oi! Eu sou o braço direito do seu negócio aqui no WhatsApp. 🙌 Me manda um áudio ou uma mensagem do jeito que você fala, que eu anoto:\n\n' +
    '• "vendi 80 no pix pro João"\n• "o fornecedor deixou as bebidas, foi 320"\n• "a Maria pagou 50 do fiado"\n• "conta de luz 180 dia 10"\n• 📄 a foto ou o PDF do boleto (eu guardo pra você)\n• 🏦 o extrato do banco: eu confiro o que já foi pago\n• 💳 o relatório da maquininha ou do iFood: eu confiro as taxas e se o dinheiro caiu\n• 🧾 o XML da nota fiscal: eu anoto e guardo para o contador\n• "me manda o boleto da luz"\n• "planilhas": contas por semana, fiado e o seu ano no Excel\n• "relatório": seu painel com tudo\n• "ativar agenda" ou "cardápio": link para seus clientes marcarem ou pedirem\n• "recibo": recibo ou orçamento em PDF para o seu cliente\n• "promoção bolo de pote 3 por 20": arte e legenda para divulgar\n• "declaração" e "perdão": declaração anual e seus DAS de 2027\n• "desafio": 7 dias para organizar o caixa, uma tarefa por dia\n\nOu toque num botão:',
  botoes: [{ id: 'contas', titulo: '📅 Contas da semana' }, { id: 'fiado', titulo: '🤝 Quem me deve' }, { id: 'resumo', titulo: '📊 Resumo do mês' }]
};

/* Quem chega pelo card de um tipo de negócio no site ("Oi, tenho um mercadinho e quero testar...")
   recebe o ponto forte daquele negócio e um teste de 30 segundos, em vez do menu inteiro. */
export const NICHOS = {
  fiado: { re: /\b(mercadinho|mercearia|mercado|minimercado|bar|boteco|adega|padaria|conveniencia|quitanda|acougue|hortifruti|emporio|distribuidora)\b/,
    texto: '👋 Oi! No mercadinho, o ponto forte é o *caderno do fiado*. Faz o teste agora, leva 30 segundos:\n\n1️⃣ Mande um áudio ou escreva: *o Zé levou 30 fiado*\n2️⃣ Depois pergunte: *quanto o Zé deve?*\n3️⃣ Toque em *Quem me deve*: a cobrança sai pronta com o Pix, e você encaminha para quem quiser.\n\nPode usar o nome de um cliente de verdade: só você vê. São 7 dias grátis, sem cartão.',
    botoes: [{ id: 'fiado', titulo: '🤝 Quem me deve' }] },
  agenda: { re: /\b(salao|barbearia|barbeiro|manicure|pedicure|cabeleireir[oa]|nail|unhas?|esmalteria|estetica|sobrancelha|cilios|maquiadora|depilacao|massagem|tatuagem|studio)\b/,
    texto: '👋 Oi! Para salão, barbearia e manicure, o ponto forte é a *agenda com sinal no Pix*. Faz o teste:\n\n1️⃣ Mande: *ativar agenda* (eu crio o seu link)\n2️⃣ Mande seus serviços, um por linha, com preço e tempo:\nserviços:\nCorte 40 30min\nEscova 60 45min\n3️⃣ Marque um horário você mesmo pelo link: o pedido chega aqui e você confirma com um toque, já com o Pix do sinal.\n\nSão 7 dias grátis, sem cartão.' },
  cardapio: { re: /\b(lanchonete|restaurante|hamburgueria|pizzaria|delivery|marmita|marmitaria|acai|pastelaria|food ?truck|cozinha|sorveteria|cafeteria|confeitaria|doceria|salgados?)\b/,
    texto: '👋 Oi! Para lanchonete e restaurante, o ponto forte é o *cardápio com QR e pedido no seu WhatsApp*. Faz o teste:\n\n1️⃣ Mande a foto do cardápio com a legenda *cardápio*, ou escreva:\ncardápio:\nX-burguer 25\nCoca lata 6\n2️⃣ Eu devolvo o link. Mande *qr mesas 10* para os QR das mesas.\n3️⃣ Faça um pedido de teste pelo link: ele chega aqui com o total e o Pix, e vira venda com um toque.\n\nTem iFood? Mande o relatório que eu confiro se o repasse caiu certo. São 7 dias grátis, sem cartão.' },
  loja: { re: /\b(loja|lojinha|revenda|revendedora|revendo|brecho|boutique|atelie|papelaria|presentes|cosmeticos|perfumaria|moda|roupas)\b/,
    texto: '👋 Oi! Para loja e revenda, os pontos fortes são o *fiado* e a *promoção pronta*. Faz o teste:\n\n1️⃣ Escreva: *a Ana levou 80 fiado*\n2️⃣ Depois: *a Ana pagou 30* (eu abato do saldo)\n3️⃣ Agora: *promoção: kit 3 por 50 até sábado* e eu faço a arte e a legenda.\n\nSão 7 dias grátis, sem cartão.',
    botoes: [{ id: 'fiado', titulo: '🤝 Quem me deve' }] },
  avaliacao: { re: /\b(avaliac(ao|oes)|google|estrelas)\b/,
    texto: '👋 Oi! Para ter mais avaliações no Google, faz o teste:\n\n1️⃣ Mande o link do seu negócio no Google (no Maps, toque em *Compartilhar* e cole aqui)\n2️⃣ Mande *plaquinha*: eu devolvo a plaquinha com QR code para imprimir e deixar no balcão\n3️⃣ Cole uma avaliação que você recebeu assim:\nresponder avaliação: o lanche estava ótimo\ne a resposta educada sai pronta.\n\nSão 7 dias grátis, sem cartão.' },
  servico: { re: /\b(prestador|eletricista|encanador|diarista|faxina|faxineira|costureira|costura|mecanico|oficina|pintor|pedreiro|marceneiro|serralheiro|tecnico|refrigeracao|fotografo|personal|professora?|aulas?|frete|carreto|jardineiro|montador)\b/,
    texto: '👋 Oi! Para quem presta serviço, o ponto forte é *saber quem já pagou e quem ficou devendo*. Faz o teste:\n\n1️⃣ Escreva: *a Lúcia ficou devendo 180 do conserto*\n2️⃣ Depois: *a Lúcia pagou 100*\n3️⃣ Toque em *Quem me deve*: ela aparece devendo R$ 80, com a cobrança pronta com o Pix para você encaminhar.\n\nPrecisa de recibo ou orçamento? Mande *recibo*. São 7 dias grátis, sem cartão.',
    botoes: [{ id: 'fiado', titulo: '🤝 Quem me deve' }] }
};
export function nichoDe(texto) {
  const t = sa(texto);
  if (t.length > 160 || !/\b(quero testar|quero conhecer|vim pelo site|vim do site|vi no site)\b/.test(t)) return '';
  if (/\d/.test(t)) return ''; // "vendi 30 no bar" é para anotar
  for (const k of ['avaliacao', 'agenda', 'cardapio', 'fiado', 'servico', 'loja']) if (NICHOS[k].re.test(t)) return k;
  return '';
}

export function ehMenu(texto) {
  const t = String(texto || '').trim();
  return /^(oi|ola|olá|bom dia|boa tarde|boa noite|menu|ajuda|inicio|início|comecar|começar)\W*$/i.test(t) ||
    /\b(quero testar|quero conhecer|vim pelo site|vim do site|vi no instagram|vim pelo instagram|como funciona)\b/i.test(t);
}
export function comando(texto) {
  const t = sa(texto).replace(/[?!.]+$/, '').trim();
  if (/\d/.test(t)) return ''; // "conta de luz 180 dia 10" é para anotar, não consulta
  if (/^(minhas )?(contas?|boletos?)( (da|desta|dessa|de) semana| a pagar| pra pagar| para pagar| do mes| de hoje| em aberto)?$|^o que (vence|tenho (que|pra|para) pagar)( hoje| essa semana| esta semana| no mes| esse mes| este mes)?$|^vencimentos?$/.test(t)) return 'contas';
  if (/^(quem me deve|fiado|fiados|devedores|quem (ta|esta|tá) me devendo|quanto (me devem|estao me devendo|tenho (pra|para|a) receber( do fiado)?))\b/.test(t)) return 'fiado';
  const per = periodoResumo(t);
  if (per) return per;
  if (/^(resumo|como estou|como to|como foi o mes|balanco)\b/.test(t)) return 'resumo';
  return '';
}

/* Perguntas de resumo com período: "quanto vendi hoje", "como foi a semana", "fechamento do caixa".
   Volta 'resumo:hoje', 'resumo:ontem', 'resumo:semana' ou 'resumo' (mês). */
export function periodoResumo(t) {
  if (!/^(e )?(quanto (eu )?(ja )?(vendi|faturei|gastei|sobrou|lucrei|ganhei|entrou|recebi|tirei)|(minhas |as )?vendas|(o |meu )?(resumo|fechamento|balanco|lucro|saldo|faturamento|caixa)|como (foi|esta|ta|to|estou|anda)|fechar o caixa)\b/.test(t)) return '';
  if (/\b(hoje|hj|do dia|de hoje)\b/.test(t)) return 'resumo:hoje';
  if (/\bontem\b/.test(t)) return 'resumo:ontem';
  if (/\bsemana\b/.test(t)) return 'resumo:semana';
  if (/\b(mes|mensal)\b/.test(t)) return 'resumo';
  if (/\bcaixa\b/.test(t)) return 'resumo:hoje';
  return 'resumo';
}

/* Período do resumo: hoje, ontem ou esta semana (de segunda até hoje). Mês = null. */
export function intervaloResumo(periodo, hojeIso) {
  const d = new Date(hojeIso + 'T12:00:00Z');
  if (periodo === 'hoje') return { de: hojeIso, ate: hojeIso, titulo: 'Hoje (' + dm(hojeIso) + ')' };
  if (periodo === 'ontem') { d.setUTCDate(d.getUTCDate() - 1); const o = d.toISOString().slice(0, 10); return { de: o, ate: o, titulo: 'Ontem (' + dm(o) + ')' }; }
  if (periodo === 'semana') { d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); const ini = d.toISOString().slice(0, 10); return { de: ini, ate: hojeIso, titulo: 'Esta semana (' + dm(ini) + ' a ' + dm(hojeIso) + ')' }; }
  return null;
}

/* Respostas dos botões de consulta, a partir dos lançamentos salvos */
export function textoContas(lanc, hojeIso) {
  const lim = new Date(hojeIso + 'T12:00:00'); lim.setDate(lim.getDate() + 7);
  const limIso = lim.toISOString().slice(0, 10);
  const abertas = lanc.filter(function (l) { return l.tipo === 'conta' && !l.pago; });
  const venc = abertas.filter(function (l) { return l.data && l.data < hojeIso; });
  const semana = abertas.filter(function (l) { return l.data && l.data >= hojeIso && l.data <= limIso; });
  const sem = abertas.filter(function (l) { return !l.data || l.sem_data; });
  if (!abertas.length) return 'Nenhuma conta em aberto anotada. 🙌';
  const soma = function (a) { return a.reduce(function (s, l) { return s + Number(l.valor); }, 0); };
  let t = '';
  if (venc.length) t += '🔴 Vencidas: ' + brl(soma(venc)) + '\n' + venc.map(function (l) { return '• ' + (l.descricao || 'Conta') + ' ' + brl(l.valor) + ' (venceu ' + dm(l.data) + ')'; }).join('\n') + '\n\n';
  if (semana.length) t += '📅 Próximos 7 dias: ' + brl(soma(semana)) + '\n' + semana.map(function (l) { return '• ' + (l.descricao || 'Conta') + ' ' + brl(l.valor) + ' (' + dm(l.data) + ')'; }).join('\n') + '\n\n';
  const depois = abertas.filter(function (l) { return l.data && l.data > limIso; }).sort(function (a, b) { return a.data < b.data ? -1 : 1; });
  if (sem.length) t += '❔ Sem data: ' + sem.map(function (l) { return (l.descricao || 'Conta') + ' ' + brl(l.valor); }).join(', ') + '\n\n';
  if (!venc.length && !semana.length) t = '✅ Nada vence nos próximos 7 dias.\n\n' + t;
  if (depois.length) t += '🗓️ Mais pra frente: ' + depois.slice(0, 8).map(function (l) { return (l.descricao || 'Conta') + ' ' + brl(l.valor) + ' (' + dm(l.data) + ')'; }).join(', ');
  return t.trim();
}

export function devedores(lanc) {
  const por = {};
  lanc.forEach(function (l) {
    if (!l.nome) return;
    const k = sa(l.nome);
    if (!por[k]) por[k] = { nome: l.nome, deve: 0, desde: '', ultPag: '', ultValor: 0 };
    const p = por[k], d = l.data || String(l.criado_em || '').slice(0, 10);
    if (l.tipo === 'venda' && l.forma === 'fiado') { p.deve += Number(l.valor); if (d && (!p.desde || d < p.desde)) p.desde = d; }
    if (l.tipo === 'receb') { p.deve -= Number(l.valor); if (d && d >= p.ultPag) { p.ultPag = d; p.ultValor = Number(l.valor); } }
  });
  return Object.values(por).filter(function (p) { return p.deve > 0.009; }).sort(function (a, b) { return b.deve - a.deve; });
}
function diasEntre(a, b) { return Math.max(0, Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5)); }
/* "desde 03/12 (13 dias) · pagou R$ 20,00 em 05/12" */
export function idadeFiado(p, hojeIso) {
  const partes = [];
  if (p.desde) { const n = hojeIso ? diasEntre(p.desde, hojeIso) : null; partes.push('desde ' + dm(p.desde) + (n === null ? '' : n === 0 ? ' (hoje)' : n === 1 ? ' (1 dia)' : ' (' + n + ' dias)')); }
  if (p.ultPag) partes.push('pagou ' + brl(p.ultValor) + ' em ' + dm(p.ultPag));
  return partes.join(' · ');
}
export function textoFiado(lanc, hojeIso) {
  const d = devedores(lanc);
  if (!d.length) return 'Ninguém está te devendo no fiado. 🙌';
  const tot = d.reduce(function (s, p) { return s + p.deve; }, 0);
  return '🤝 Te devem ' + brl(tot) + ':\n' + d.slice(0, 15).map(function (p) { const i = idadeFiado(p, hojeIso); return '• ' + p.nome + ': ' + brl(p.deve) + (i ? ' · ' + i : ''); }).join('\n') + '\n\nQuer cobrar? Toque no nome na lista e eu escrevo a mensagem com o Pix.';
}
export function textoResumo(lanc, hojeIso, periodo) {
  const per = intervaloResumo(periodo, hojeIso);
  if (per) {
    const doPer = lanc.filter(function (l) { return l.data && l.data >= per.de && l.data <= per.ate && !(l.tipo === 'conta' && !l.pago); });
    const venceHoje = periodo === 'hoje' ? lanc.filter(function (l) { return l.tipo === 'conta' && !l.pago && l.data === hojeIso; }) : [];
    const avisoHoje = venceHoje.length ? '\n📅 Vence hoje: ' + brl(venceHoje.reduce(function (a, l) { return a + Number(l.valor); }, 0)) + ' (' + venceHoje.map(function (l) { return l.descricao || 'conta'; }).slice(0, 3).join(', ') + ')' : '';
    if (!doPer.length) return '📊 ' + per.titulo + ': nada anotado ainda.' + avisoHoje + '\n\nManda do seu jeito, num áudio ou escrito: "vendi 50 no pix" ou "paguei 30 de gás".';
    const sp = function (f) { return doPer.filter(f).reduce(function (a, l) { return a + Number(l.valor); }, 0); };
    const v = sp(function (l) { return l.tipo === 'venda' && l.forma !== 'fiado'; }), fi = sp(function (l) { return l.tipo === 'venda' && l.forma === 'fiado'; }), g = sp(function (l) { return l.tipo === 'despesa' || (l.tipo === 'conta' && l.pago); });
    const c = sp(function (l) { return l.tipo === 'retirada'; }), rc = sp(function (l) { return l.tipo === 'receb'; });
    return '📊 ' + per.titulo + ':\n💰 Vendas recebidas: ' + brl(v) + '\n📒 Vendido fiado: ' + brl(fi) + '\n🤝 Fiado recebido: ' + brl(rc) + '\n🧾 Gastos: ' + brl(g) + '\n🏠 Pra casa: ' + brl(c) +
      '\n\n= Sobrou: ' + brl(v + rc - g - c) + avisoHoje + '\n\n(Só o que foi anotado comigo. O mês todo: mande *resumo*.)';
  }
  const mes = hojeIso.slice(0, 7);
  const doMes = lanc.filter(function (l) { return (l.data || '').slice(0, 7) === mes; });
  const s = function (f) { return doMes.filter(f).reduce(function (a, l) { return a + Number(l.valor); }, 0); };
  const vendas = s(function (l) { return l.tipo === 'venda' && l.forma !== 'fiado'; }), fiado = s(function (l) { return l.tipo === 'venda' && l.forma === 'fiado'; }), gastos = s(function (l) { return l.tipo === 'despesa' || (l.tipo === 'conta' && l.pago); });
  const casa = s(function (l) { return l.tipo === 'retirada'; }), receb = s(function (l) { return l.tipo === 'receb'; });
  const apagar = doMes.filter(function (l) { return l.tipo === 'conta' && !l.pago; }).reduce(function (a, l) { return a + Number(l.valor); }, 0);
  return '📊 Este mês até agora:\n💰 Vendas recebidas: ' + brl(vendas) + '\n📒 Vendido fiado: ' + brl(fiado) + '\n🤝 Fiado recebido: ' + brl(receb) + '\n🧾 Gastos: ' + brl(gastos) + '\n🏠 Pra casa: ' + brl(casa) +
    '\n\n= Sobrou: ' + brl(vendas + receb - gastos - casa) + (apagar ? '\n📅 Ainda a pagar no mês: ' + brl(apagar) : '') + '\n\n(Só o que foi anotado comigo.)';
}
