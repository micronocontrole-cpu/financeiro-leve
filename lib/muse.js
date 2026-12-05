/* Micro no Controle — IA de reforço (Muse Spark ou outro modelo compatível com a API da OpenAI).
   Só é chamada quando o caminho grátis falha:
   1) frase que as regras não entenderam  2) foto/PDF que a leitura grátis não leu ou não conferiu
   3) extrato em PDF que o nosso leitor não separou.
   Configuração (Cloudflare → variáveis): MUSE_API_KEY (segredo), MUSE_BASE_URL, MUSE_MODEL, MUSE_LIMITE_DIA.
   Padrão: OpenRouter + meta/muse-spark-1.3 (Standard). Modelos "contributor" são recusados: a Meta treina com os dados. */

export const MUSE_PADRAO = { base: 'https://openrouter.ai/api/v1', modelo: 'meta/muse-spark-1.3', limiteDia: 300 };

export function museConfig(env) {
  const modelo = String(env.MUSE_MODEL || MUSE_PADRAO.modelo).trim();
  return {
    chave: String(env.MUSE_API_KEY || '').trim(),
    base: String(env.MUSE_BASE_URL || MUSE_PADRAO.base).trim().replace(/\/+$/, ''),
    modelo: modelo,
    limiteDia: isNaN(parseInt(env.MUSE_LIMITE_DIA, 10)) ? MUSE_PADRAO.limiteDia : Math.max(0, parseInt(env.MUSE_LIMITE_DIA, 10)),
    bloqueado: /contributor/i.test(modelo)
  };
}
export function museLigado(env) { const c = museConfig(env); return !!c.chave && !c.bloqueado && c.limiteDia > 0; }

function base64(bytes) {
  const b = new Uint8Array(bytes); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s);
}

export function jsonDe(conteudo) {
  if (conteudo && typeof conteudo === 'object') return conteudo;
  const s = String(conteudo || '').replace(/```(?:json)?/gi, '');
  const m = s.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch (e) { return null; }
}

/* Chamada genérica. conteudo = string ou lista de partes (texto, imagem, arquivo). Devolve o JSON da resposta ou lança erro. */
export async function perguntarMuse(env, sistema, conteudo, opcoes) {
  const c = museConfig(env), o = opcoes || {};
  if (c.bloqueado) throw new Error('modelo contributor recusado: ' + c.modelo);
  if (!c.chave) throw new Error('sem MUSE_API_KEY');
  const corpo = {
    model: c.modelo,
    messages: [{ role: 'system', content: sistema }, { role: 'user', content: conteudo }],
    max_tokens: o.max || 900,
    temperature: 0,
    response_format: { type: 'json_object' }
  };
  if (/openrouter\.ai/.test(c.base)) {
    corpo.reasoning = { effort: o.esforco || 'low', exclude: true };          // pensa pouco: mais rápido e barato
    corpo.provider = { data_collection: 'deny', allow_fallbacks: true };      // nunca manda para quem guarda/treina com os dados
  }
  const r = await fetch(c.base + '/chat/completions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + c.chave, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://micronocontrole.com', 'X-Title': 'Micro no Controle' },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(o.tempo || 25000)
  });
  const t = await r.text();
  if (!r.ok) throw new Error('muse ' + r.status + ': ' + t.slice(0, 200));
  let j; try { j = JSON.parse(t); } catch (e) { throw new Error('muse resposta inválida'); }
  const msg = j.choices && j.choices[0] && j.choices[0].message;
  const out = jsonDe(msg && msg.content);
  if (!out) throw new Error('muse sem JSON: ' + String(msg && msg.content || '').slice(0, 120));
  out._uso = j.usage || null;
  return out;
}

/* ---------- 1) frase que as regras não entenderam ---------- */
const TIPOS = ['venda', 'despesa', 'retirada', 'receb', 'conta', 'horario'];
const FORMAS = ['dinheiro', 'pix', 'debito', 'credito', 'ifood', 'fiado'];
const CATS = ['contas', 'aluguel', 'impostos', 'transporte', 'pessoal', 'maquina', 'mercadoria', 'boleto', 'outros'];

function sistemaFrase(hojeIso) {
  return 'Você é o assistente financeiro de um pequeno comércio brasileiro (MEI). Hoje é ' + hojeIso + '. ' +
    'Transforme a mensagem do dono em lançamentos. Responda SOMENTE um JSON {"itens":[...]} . Cada item: ' +
    '{"tipo": um de venda|despesa|retirada|receb|conta|horario, "valor": número em reais (ex. 15.5), "nome": pessoa citada ou "", ' +
    '"desc": descrição curta em português (ex. "Luz", "Bebidas", "Corte"), "data": "AAAA-MM-DD" ou "", "hora": "HH:MM" ou "", ' +
    '"forma": um de dinheiro|pix|debito|credito|ifood|fiado ou "", "cat": um de ' + CATS.join('|') + ' ou ""}. ' +
    'Regras: venda = dinheiro que entrou por venda/serviço (fiado = vendeu e a pessoa vai pagar depois); receb = alguém pagou um fiado antigo; ' +
    'despesa = gasto já pago do negócio; retirada = dinheiro que o dono tirou para casa/uso pessoal; conta = conta a pagar com vencimento (ainda não paga); ' +
    'horario = agendamento de cliente (valor pode ser 0). Datas: "ontem", "dia 5", "sexta" relativos a hoje; venda/despesa sem data = hoje; conta sem data = "". ' +
    'Se a mensagem não for um lançamento (pergunta, conversa, saudação), responda {"itens":[]}. Nunca invente valor que não foi dito.';
}

function dataOk(d) { return /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? d : ''; }

/* devolve itens no formato do robô (lib/robo.js) */
export async function entenderFrase(env, fala, hojeIso) {
  const j = await perguntarMuse(env, sistemaFrase(hojeIso), String(fala).slice(0, 1500), { max: 700 });
  const itens = (Array.isArray(j.itens) ? j.itens : []).slice(0, 6).map(function (i) {
    const tipo = TIPOS.indexOf(String(i.tipo || '').toLowerCase()) >= 0 ? String(i.tipo).toLowerCase() : '';
    const valor = Math.round(Math.abs(parseFloat(String(i.valor || 0).replace(',', '.'))) * 100) / 100 || 0;
    let data = dataOk(i.data);
    if (!data && tipo !== 'conta') data = hojeIso;
    const forma = FORMAS.indexOf(String(i.forma || '').toLowerCase()) >= 0 ? String(i.forma).toLowerCase() : '';
    const cat = CATS.indexOf(String(i.cat || '').toLowerCase()) >= 0 ? String(i.cat).toLowerCase() : ((tipo === 'conta' || tipo === 'despesa') ? 'outros' : '');
    return { tipo: tipo, valor: valor, nome: String(i.nome || '').slice(0, 40), desc: String(i.desc || '').slice(0, 40), data: data || null,
      hora: /^\d{2}:\d{2}$/.test(String(i.hora || '')) ? i.hora : '', forma: forma, cat: cat, semData: tipo === 'conta' && !data, rec: 'nao',
      texto: String(fala).slice(0, 300) };
  }).filter(function (i) { return i.tipo && (i.valor > 0 || i.tipo === 'horario') && i.valor < 1000000; });
  return { itens: itens, uso: j._uso };
}

/* ---------- 2) foto ou PDF de boleto/conta/nota ---------- */
export async function lerDocumentoMuse(env, bytes, mime, nome, pedido) {
  const ehPdf = /pdf/i.test(mime || '') || /\.pdf$/i.test(nome || '');
  const uri = 'data:' + (ehPdf ? 'application/pdf' : (mime || 'image/jpeg')) + ';base64,' + base64(bytes);
  const parte = ehPdf ? { type: 'file', file: { filename: nome || 'documento.pdf', file_data: uri } } : { type: 'image_url', image_url: { url: uri } };
  return perguntarMuse(env, pedido, [{ type: 'text', text: 'Leia este documento.' }, parte], { max: 900 });
}

/* ---------- 3) extrato em PDF que o leitor não separou ---------- */
export async function lerExtratoMuse(env, texto, hojeIso) {
  const sistema = 'Você lê extratos de conta bancária brasileiros. Hoje é ' + hojeIso + '. Responda SOMENTE um JSON ' +
    '{"movimentos":[{"data":"AAAA-MM-DD","valor":número,"desc":"texto"}]} com TODOS os lançamentos do extrato. ' +
    'valor NEGATIVO para saídas (débito, pix enviado, pagamento, tarifa, saque) e POSITIVO para entradas. Ignore linhas de saldo e totais.';
  const j = await perguntarMuse(env, sistema, String(texto).slice(0, 60000), { max: 8000, tempo: 28000 });
  return (Array.isArray(j.movimentos) ? j.movimentos : []).map(function (m) {
    const v = Math.round(parseFloat(String(m.valor).replace(',', '.')) * 100) / 100;
    return { data: dataOk(m.data), valor: v, desc: String(m.desc || '').slice(0, 120) };
  }).filter(function (m) { return m.data && m.valor && !isNaN(m.valor) && m.data <= hojeIso; });
}
