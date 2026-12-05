/* Micro no Controle — recebe o papel escaneado na página /escanear/ e responde no WhatsApp do cliente.
   O link da página é pessoal e assinado (lib/link.js): sem login, vale 2 dias. */
import { lerBoletoTolerante, nomeDoBoleto } from '../../lib/boleto.js';
import { lerDocumento } from '../../lib/documento.js';
import { guardarTemporario } from '../../lib/arquivos.js';
import { comConfig, sb, texto, registrar, limiteTeste, pedirConfirmacao, hojeSP, GUIA_SCANNER, reservarMuse, linkDoCliente, comUso, gravarUso } from './whatsapp.js';

const LIMITE = 6 * 1024 * 1024;
const json = function (o, status) { return new Response(JSON.stringify(o), { status: status || 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } }); };

function bytesDeDataUrl(d) {
  const m = String(d || '').match(/^data:([\w\/+.\-]+);base64,(.+)$/);
  if (!m) return null;
  const bin = atob(m[2]), b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  return { mime: m[1], bytes: b.buffer };
}

export async function onRequestPost({ request, env }) {
  if (+(request.headers.get('content-length') || 0) > LIMITE * 1.4) return json({ ok: false, msg: 'Arquivo grande demais.' }, 413);
  let dados; try { dados = await request.json(); } catch (e) { return json({ ok: false, msg: 'Envio inválido.' }, 400); }
  const tel = await linkDoCliente(env, dados.t, 'escanear');
  if (!tel) return json({ ok: false, msg: 'Esse link venceu. Peça outro ao robô mandando "boleto" no WhatsApp.' }, 401);
  env = comUso(await comConfig(env));
  const hoje = hojeSP();
  const cli = (await sb(env, 'wa_clientes?telefone=eq.' + encodeURIComponent(tel) + '&limit=1'))[0] || { plano: 'teste' };
  const bloqueio = await limiteTeste(env, tel, cli);
  if (bloqueio) { await texto(env, tel, bloqueio); return json({ ok: false, msg: 'Seu teste grátis acabou. Mandei os detalhes no WhatsApp.' }); }

  let itens = [], extra = '';
  // 1) código de barras lido pelo próprio celular: exato, sem IA
  const b = dados.codigo ? lerBoletoTolerante(dados.codigo, hoje) : null;
  if (b && b.valor) {
    itens = [{ tipo: 'conta', valor: b.valor, nome: '', desc: nomeDoBoleto(b, ''), data: b.vencimento, hora: '', forma: '', cat: 'boleto', semData: !b.vencimento, rec: 'nao', texto: 'boleto ' + (b.linha || b.barras) }];
    extra = '\n🔎 Conferi pelo código de barras.';
  }
  // 2) imagem ou PDF: mesma leitura das fotos mandadas no WhatsApp
  const arq = bytesDeDataUrl(dados.arquivo);
  if (arq && arq.bytes.byteLength > LIMITE) return json({ ok: false, msg: 'Arquivo grande demais.' }, 413);
  if (arq) {
    const lido = await lerDocumento(env, arq.bytes, arq.mime, dados.nome || '', hoje, { muse: function () { return reservarMuse(env, tel); } });
    await registrar(env, 'leitura', 'scanner ' + (lido.itens.length ? lido.itens[0].tipo + ' ' + lido.itens[0].valor : 'nada') + (lido.erros.length ? ' | ' + lido.erros.join(' | ') : ''));
    if (lido.itens.length) {
      const l = lido.itens[0];
      if (itens.length) { // completa o nome e o vencimento do boleto lido pelo código
        if (l.desc && !/^Boleto/.test(l.desc)) itens[0].desc = l.desc;
        if (!itens[0].data && l.data) { itens[0].data = l.data; itens[0].semData = false; }
      } else {
        itens = lido.itens;
        extra = (lido.conferido ? '\n🔎 Conferi pelos números do boleto.' : (lido.aviso === 'conferir' ? '\n⚠️ Li pela imagem: confira o valor e a data antes de confirmar.' : '')) + (lido.porMuse ? '\n🤖 Li com a ajuda da IA.' : '');
      }
    }
  }
  if (!itens.length) {
    await texto(env, tel, 'Recebi o papel do scanner, mas não consegui ler o valor. Tenta de novo com mais luz e o papel inteiro na tela. ' + GUIA_SCANNER);
    return json({ ok: false, msg: 'Não consegui ler o valor. Tente de novo com mais luz e o papel inteiro na tela.' });
  }
  if (arq) {
    try { const c = await guardarTemporario(env, tel, arq.bytes, arq.mime, dados.nome || ''); if (c) itens[0].arq = c; }
    catch (e) { await registrar(env, 'arquivo', 'scanner não guardou: ' + String(e && e.message || e)); }
  }
  await pedirConfirmacao(env, tel, itens, 'scanner', '', extra);
  await gravarUso(env);
  return json({ ok: true, msg: 'Pronto! Mandei no seu WhatsApp o que eu li. É só confirmar por lá.' });
}

export function onRequestGet() { return json({ ok: false }, 405); }
