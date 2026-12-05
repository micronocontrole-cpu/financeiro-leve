/* Micro no Controle — cardápio / catálogo digital com pedido no WhatsApp (o "Anota Aí" do MEI).
   Guardado em wa_mensagens (sem tabela nova): cardapio:<slug> = JSON do cardápio, cardslug:<tel> = slug.
   O cliente final monta o pedido em /cardapio/<slug>; o pedido abre o WhatsApp do dono com o texto pronto
   e o robô oferece "Anotar venda" para o caixa. */
import { slugDe } from './agenda.js';

const SITE = 'https://micronocontrole.com';
function brl(n) { return 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.'); }
export function linkCardapio(slug) { return SITE + '/cardapio/' + slug; }

/* "x-burguer 25", "Coca lata - R$ 6,00", "pastel de carne ..... 12" ; linha que termina com ":" vira categoria */
export function lerProdutos(texto) {
  const out = []; let cat = '';
  String(texto || '').replace(/^\s*(card[aá]pio|cat[aá]logo|produtos|menu)\s*[:\-]?\s*/i, '').split(/\n|;/).forEach(function (linha) {
    const l = linha.trim().replace(/^[-•*]\s*/, '');
    if (!l) return;
    if (/^[^\d]{2,40}:$/.test(l)) { cat = l.replace(/:$/, '').trim(); return; }
    const m = l.match(/^(.+?)[\s.…_:\-–]+(?:r\$\s*)?(\d{1,5}(?:[.,]\d{1,2})?)\s*(?:reais)?$/i);
    if (!m) return;
    const nome = m[1].replace(/[\s.…_:\-–]+$/, '').trim();
    const preco = Math.round(parseFloat(m[2].replace(',', '.')) * 100) / 100;
    if (nome.length >= 2 && preco > 0) out.push({ nome: nome.charAt(0).toUpperCase() + nome.slice(1, 60), preco: preco, cat: cat.slice(0, 30) });
  });
  return out.slice(0, 120);
}

async function ler(env, ctx, id) {
  try { const l = ((await ctx.sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent(id) + '&select=telefone')) || [])[0]; return l ? JSON.parse(l.telefone) : null; }
  catch (e) { return null; }
}
async function gravar(env, ctx, id, valor) {
  return ctx.sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: [{ id: id, telefone: typeof valor === 'string' ? valor : JSON.stringify(valor), criado_em: '2099-01-01T00:00:00Z' }] });
}
export async function cardapioDoSlug(env, ctx, slug) { return ler(env, ctx, 'cardapio:' + slug); }
export async function slugDoTel(env, ctx, tel) {
  try { const l = ((await ctx.sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('cardslug:' + tel) + '&select=telefone')) || [])[0]; return l ? l.telefone : ''; }
  catch (e) { return ''; }
}

/* Salva (ou troca) os itens do cardápio; cria o link na primeira vez */
export async function salvarCardapio(env, ctx, tel, cli, itens) {
  if (!itens.length) return ctx.texto(env, tel, 'Não entendi os produtos. Mande um por linha, com nome e preço:\n\ncardápio:\nX-burguer 25\nX-salada 28\nCoca lata 6\n\nOu mande a *foto do cardápio* com a legenda "cardápio".');
  const perfil = await ctx.lerPerfil(env, tel);
  const nome = (perfil.negocio || cli.nome || '').trim();
  if (nome.length < 2) return ctx.texto(env, tel, 'Antes, me diga o nome do negócio: *meu negócio é Lanchonete do Zé*. Depois mande o cardápio de novo.');
  let slug = await slugDoTel(env, ctx, tel), novo = !slug;
  if (!slug) {
    const base = slugDe(nome); slug = base;
    for (let i = 2; i < 30; i++) { const c = await cardapioDoSlug(env, ctx, slug); if (!c || c.tel === tel) break; slug = base.slice(0, 33) + '-' + i; }
  }
  const atual = (await cardapioDoSlug(env, ctx, slug)) || {};
  await gravar(env, ctx, 'cardapio:' + slug, Object.assign(atual, { slug: slug, tel: tel, nome: nome.slice(0, 80), itens: itens.slice(0, 120), atualizado: new Date().toISOString() }));
  if (novo) await gravar(env, ctx, 'cardslug:' + tel, slug);
  const porCat = itens.slice(0, 15).map(function (i) { return '• ' + i.nome + ' — ' + brl(i.preco); }).join('\n') + (itens.length > 15 ? '\n• … e mais ' + (itens.length - 15) : '');
  return ctx.texto(env, tel, (novo ? '✅ Seu cardápio digital está no ar!' : '✅ Cardápio atualizado!') + '\n🔗 ' + linkCardapio(slug) + '\n\n' + porCat +
    '\n\nSeu cliente abre o link, escolhe os itens e o pedido chega no *seu* WhatsApp, com total e forma de pagamento. Eu te aviso aqui para anotar a venda no caixa.' +
    (perfil.pix ? '' : '\n\n💡 Cadastre sua chave Pix (*minha chave pix é …*) que o cliente já recebe o Pix copia e cola com o valor do pedido.') +
    '\n📌 Coloque o link na bio do Instagram, no status e mande para seus clientes.');
}

export async function mostrarCardapio(env, ctx, tel) {
  const slug = await slugDoTel(env, ctx, tel);
  if (!slug) return ctx.texto(env, tel, '🍔 Monte seu cardápio digital (como o do Anota Aí, sem taxa por pedido): mande a *foto do cardápio* com a legenda "cardápio", ou digite:\n\ncardápio:\nX-burguer 25\nX-salada 28\nCoca lata 6');
  const c = await cardapioDoSlug(env, ctx, slug);
  return ctx.texto(env, tel, '🍔 Seu cardápio digital: ' + linkCardapio(slug) + '\n' + ((c && c.itens) || []).length + ' itens. Para trocar tudo, mande "cardápio:" com a lista nova ou a foto com a legenda "cardápio".' +
    '\nPara pausar os pedidos: *fechar cardápio*. Para voltar: *abrir cardápio*.');
}

export async function abrirFecharCardapio(env, ctx, tel, aberto) {
  const slug = await slugDoTel(env, ctx, tel);
  if (!slug) return mostrarCardapio(env, ctx, tel);
  const c = (await cardapioDoSlug(env, ctx, slug)) || {};
  c.fechado = !aberto;
  await gravar(env, ctx, 'cardapio:' + slug, c);
  return ctx.texto(env, tel, aberto ? '✅ Cardápio aberto: já pode receber pedidos.' : '⏸️ Cardápio fechado: o link mostra "fechado no momento" até você mandar *abrir cardápio*.');
}

/* Pedido vindo da página. Calcula o total pelos preços guardados (o navegador não decide preço). */
export async function receberPedido(env, ctx, dados, pixCopiaECola) {
  const slug = String(dados.n || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  const c = await cardapioDoSlug(env, ctx, slug);
  if (!c || !c.itens) return { ok: false, msg: 'Cardápio não encontrado.' };
  if (c.fechado) return { ok: false, msg: 'Fechado no momento. Tente mais tarde.' };
  const linhas = [], escolhidos = [];
  (Array.isArray(dados.itens) ? dados.itens : []).slice(0, 60).forEach(function (x) {
    const it = c.itens[+x.i], q = Math.max(0, Math.min(99, parseInt(x.q, 10) || 0));
    if (it && q) { escolhidos.push({ nome: it.nome, preco: it.preco, q: q }); linhas.push(q + 'x ' + it.nome + ' — ' + brl(it.preco * q)); }
  });
  if (!escolhidos.length) return { ok: false, msg: 'Escolha pelo menos um item.' };
  const total = Math.round(escolhidos.reduce(function (a, e) { return a + e.preco * e.q; }, 0) * 100) / 100;
  const nome = String(dados.nome || '').trim().slice(0, 60), entrega = dados.entrega === 'entrega';
  const endereco = String(dados.endereco || '').trim().slice(0, 200), pagamento = String(dados.pagamento || '').slice(0, 20), obs = String(dados.obs || '').trim().slice(0, 200);
  if (nome.length < 2) return { ok: false, msg: 'Escreva seu nome.' };
  if (entrega && endereco.length < 5) return { ok: false, msg: 'Escreva o endereço de entrega.' };
  const id = crypto.randomUUID(), cod = id.slice(0, 4).toUpperCase();
  const texto = '🛒 *Pedido #' + cod + '* — ' + c.nome + '\n' + linhas.join('\n') + '\n*Total: ' + brl(total) + '*\n\n👤 ' + nome + '\n' +
    (entrega ? '🛵 Entrega: ' + endereco : '🏪 Vou retirar') + '\n💳 Pagamento: ' + (pagamento || 'combinar') + (obs ? '\n📝 ' + obs : '');
  await ctx.sb(env, 'wa_mensagens', { method: 'POST', headers: { Prefer: 'return=minimal' },
    body: [{ id: 'pedido:' + id, telefone: JSON.stringify({ slug: slug, tel: c.tel, total: total, nome: nome, pagamento: pagamento, itens: escolhidos, cod: cod }) }] });
  // aviso no robô (só dentro da janela de 24 h; o pedido em si chega pelo WhatsApp do cliente)
  try {
    if (await ctx.janelaAberta(env, c.tel)) await ctx.botoes(env, c.tel, '🛒 Pedido #' + cod + ' de ' + nome + ' pelo seu cardápio: ' + brl(total) + ' (' + (pagamento || 'pagamento a combinar') + ').\nA mensagem do cliente vai chegar no seu WhatsApp. Quando receber, toque abaixo para anotar no caixa.',
      [{ id: 'pedok:' + id, titulo: '✅ Anotar venda' }]);
  } catch (e) { /* o pedido não depende do aviso */ }
  const perfil = await ctx.lerPerfil(env, c.tel);
  const pix = /pix/i.test(pagamento) && perfil.pix ? pixCopiaECola(perfil.pix, perfil.negocio || c.nome, perfil.cidade || 'Brasil', total, 'PED' + cod) : '';
  const fone = String(c.tel).replace(/\D/g, '');
  return { ok: true, cod: cod, total: total, whatsapp: 'https://wa.me/' + fone + '?text=' + encodeURIComponent(texto + (pix ? '\n\n(Vou pagar pelo Pix copia e cola)' : '')), pix: pix };
}

export async function anotarPedido(env, ctx, tel, id, hojeIso) {
  const p = await ler(env, ctx, 'pedido:' + id);
  if (!p || p.tel !== tel) return ctx.texto(env, tel, 'Não achei esse pedido (os pedidos ficam guardados por 7 dias).');
  if (p.anotado) return ctx.texto(env, tel, 'Esse pedido já foi anotado. 👍');
  const forma = /pix/i.test(p.pagamento) ? 'pix' : /dinheiro/i.test(p.pagamento) ? 'dinheiro' : /cr[eé]dito/i.test(p.pagamento) ? 'credito' : /d[eé]bito/i.test(p.pagamento) ? 'debito' : null;
  await ctx.sb(env, 'wa_lancamentos', { method: 'POST', body: [{ id: crypto.randomUUID(), telefone: tel, tipo: 'venda', valor: p.total, nome: p.nome || null,
    descricao: 'Pedido #' + p.cod + ' (cardápio)', data: hojeIso, hora: null, forma: forma, categoria: null, sem_data: false, pago: false, recorrencia: 'nao', origem: 'cardapio',
    texto: p.itens.map(function (i) { return i.q + 'x ' + i.nome; }).join(', ').slice(0, 300) }] });
  p.anotado = true;
  await ctx.sb(env, 'wa_mensagens?id=eq.' + encodeURIComponent('pedido:' + id), { method: 'PATCH', body: { telefone: JSON.stringify(p) } });
  return ctx.texto(env, tel, '✅ Venda do pedido #' + p.cod + ' anotada: ' + brl(p.total) + (forma ? ' no ' + forma : '') + '.');
}
