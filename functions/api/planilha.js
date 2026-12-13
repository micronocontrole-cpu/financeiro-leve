/* Micro no Controle — planilhas em Excel (.xlsx) do cliente.
   GET ?t=…&tipo=contas                 → contas a pagar por semana
   GET ?t=…&tipo=conciliacao&mes=AAAA-MM → conferência do banco do mês (resumo + movimentos)
   GET ?t=…&tipo=pacote&mes=AAAA-MM      → pacote do mês para o contador (resumo, lançamentos, conferência do banco)
   GET ?t=…&tipo=comprovantes&mes=AAAA-MM → .zip com os comprovantes do mês (até 40 arquivos por vez)
   GET ?t=…&tipo=fiado                  → quem me deve, com os movimentos do fiado
   GET ?t=…&tipo=ano&ano=AAAA           → o ano mês a mês (vendido, entrou, gastos, pra casa, sobrou)
   GET ?t=…&tipo=powerbi                → todos os lançamentos numa tabela simples, para o curso de Power BI
   O link vem do painel (t do painel, 30 dias) ou do robô (t "planilha", 1 dia, para o WhatsApp buscar o arquivo).
   Os dois param de valer se o cliente mandar "cancelar meus links". */
import { lerLink } from '../../lib/link.js';
import { arquivosDe, baixarArquivo } from '../../lib/arquivos.js';
import { planilhaContas, planilhaConferencias, conferenciasDoMes, planilhaPacote, planilhaFiado, planilhaAno, planilhaPowerBI, dataDe } from '../../lib/semana.js';
import { MIME_XLSX, zip } from '../../lib/xlsx.js';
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
  } else if (tipo === 'powerbi') {
    const lanc = (await sb(env, 'wa_lancamentos?telefone=eq.' + encodeURIComponent(tel) + '&select=id,tipo,valor,nome,descricao,data,forma,categoria,pago,criado_em&limit=10000')) || [];
    bytes = planilhaPowerBI(lanc); nome = 'meus-dados-power-bi.xlsx';
  } else if (tipo === 'fiado' || tipo === 'ano') {
    const lanc = (await sb(env, 'wa_lancamentos?telefone=eq.' + encodeURIComponent(tel) + '&select=id,tipo,valor,nome,descricao,data,forma,pago,criado_em&limit=5000')) || [];
    if (tipo === 'fiado') { bytes = planilhaFiado(lanc, hoje, negocio); nome = 'fiado-' + hoje + '.xlsx'; }
    else {
      const ano = String(u.searchParams.get('ano') || hoje.slice(0, 4)).replace(/\D/g, '').slice(0, 4);
      if (!/^20\d\d$/.test(ano)) return erro('Ano inválido.', 400);
      bytes = planilhaAno(lanc, ano, negocio, dono.perfil, hoje); nome = 'ano-' + ano + '.xlsx';
    }
  } else if (tipo === 'pacote' || tipo === 'comprovantes') {
    const mes = String(u.searchParams.get('mes') || '').replace(/[^\d-]/g, '');
    if (!/^\d{4}-\d{2}$/.test(mes)) return erro('Mês inválido.', 400);
    const [lanc, arqs] = await Promise.all([
      sb(env, 'wa_lancamentos?telefone=eq.' + encodeURIComponent(tel) + '&select=id,tipo,valor,nome,descricao,data,forma,categoria,sem_data,pago,criado_em&limit=5000'),
      arquivosDe(env, tel).catch(function () { return {}; })
    ]);
    if (tipo === 'pacote') {
      const confs = conferenciasDoMes(await conferenciasDe(env, tel).catch(function () { return []; }), mes);
      bytes = planilhaPacote(lanc || [], mes, negocio, arqs, confs, dono.perfil); nome = 'pacote-contador-' + mes + '.xlsx';
    } else {
      // comprovantes do mês num .zip (sem compressão: fotos e PDFs já vêm comprimidos)
      const doMes = (lanc || []).filter(function (l) { return arqs[l.id] && dataDe(l).slice(0, 7) === mes; }).sort(function (a, b) { return dataDe(a) < dataDe(b) ? 1 : -1; });
      if (!doMes.length) return erro('Não há comprovantes guardados nesse mês.', 404);
      const arquivos = [], usados = {};
      let total = 0;
      for (const l of doMes.slice(0, 40)) {
        const b = await baixarArquivo(env, arqs[l.id].caminho).catch(function () { return null; });
        if (!b || total + b.length > 60e6) continue;
        total += b.length;
        let n = (dataDe(l) + ' ' + (l.descricao || l.nome || 'comprovante') + ' R$ ' + Number(l.valor || 0).toFixed(2).replace('.', ',')).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
        while (usados[n]) n += ' (2)'; usados[n] = 1;
        arquivos.push({ nome: n + '.' + arqs[l.id].ext, dados: b });
      }
      if (doMes.length > arquivos.length) arquivos.push({ nome: 'LEIA-ME.txt', dados: 'Este arquivo tem ' + arquivos.length + ' de ' + doMes.length + ' comprovantes de ' + mes + ' (os mais recentes). Os outros você abre um por um no painel, em "Lançamentos do mês" > "Com comprovante".\r\n' });
      return new Response(zip(arquivos), { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="comprovantes-' + mes + '.zip"', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
    }
  } else return erro('Tipo de planilha desconhecido.', 400);
  return new Response(bytes, { headers: { 'Content-Type': MIME_XLSX, 'Content-Disposition': 'attachment; filename="' + nome + '"', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
