(function () {
  'use strict';
  var t = (location.hash.match(/t=([^&]+)/) || [])[1] || '';
  var $ = function (id) { return document.getElementById(id); };
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var CATS = { contas: 'Contas (luz, água, internet)', aluguel: 'Aluguel', impostos: 'Impostos', transporte: 'Transporte', pessoal: 'Ajudantes', maquina: 'Maquininha', mercadoria: 'Mercadoria', boleto: 'Boletos', 'tarifa do banco': 'Tarifas do banco', extrato: 'Saídas do banco', outros: 'Outros' };
  var TIPOS = { venda: 'Venda', despesa: 'Gasto', retirada: 'Pra casa', receb: 'Fiado recebido', conta: 'Conta', horario: 'Horário' };
  var dados = null, mes = '', filtro = 'todos';

  function brl(n) { return 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function dm(d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) : 'sem data'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function sa(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function nomeL(l) { return l.descricao || l.nome || TIPOS[l.tipo] || ''; }
  function link(l) { return l.arquivo ? ' <a class="clip" target="_blank" rel="noopener" href="/api/painel?t=' + encodeURIComponent(t) + '&arquivo=' + l.id + '">📎 ver</a>' : ''; }
  function somaMes(f) { return doMes().filter(f).reduce(function (a, l) { return a + Number(l.valor); }, 0); }
  function dataL(l) { return l.data || (l.criado_em || '').slice(0, 10); }
  function doMes() { return dados.lancamentos.filter(function (l) { return dataL(l).slice(0, 7) === mes; }).sort(function (a, b) { return dataL(a) < dataL(b) ? 1 : -1; }); }
  function ehEntrada(l) { return (l.tipo === 'venda' && l.forma !== 'fiado') || l.tipo === 'receb'; }
  function ehSaida(l) { return l.tipo === 'despesa' || l.tipo === 'retirada' || (l.tipo === 'conta' && l.pago); }

  function mostrar() {
    var p = mes.split('-'); $('mesNome').textContent = MESES[+p[1] - 1] + ' ' + p[0];
    $('prox').disabled = mes >= dados.hoje.slice(0, 7);
    var vendas = somaMes(function (l) { return l.tipo === 'venda' && l.forma !== 'fiado'; }), receb = somaMes(function (l) { return l.tipo === 'receb'; });
    var gastos = somaMes(function (l) { return l.tipo === 'despesa' || (l.tipo === 'conta' && l.pago); }), casa = somaMes(function (l) { return l.tipo === 'retirada'; });
    var sob = vendas + receb - gastos - casa;
    $('sobrou').textContent = (sob < 0 ? '− ' : '') + brl(Math.abs(sob)); $('sobrou').className = 'v' + (sob < 0 ? ' neg' : '');
    $('vendas').textContent = brl(vendas); $('receb').textContent = brl(receb); $('gastos').textContent = brl(gastos); $('casa').textContent = brl(casa);

    // contas em aberto (todas, não só do mês)
    var hoje = dados.hoje, sete = new Date(hoje + 'T12:00:00'); sete.setDate(sete.getDate() + 7); sete = sete.toISOString().slice(0, 10);
    var abertas = dados.lancamentos.filter(function (l) { return l.tipo === 'conta' && !l.pago; }).sort(function (a, b) { return (a.data || '9999') < (b.data || '9999') ? -1 : 1; });
    $('contasTot').textContent = abertas.length ? brl(abertas.reduce(function (a, l) { return a + Number(l.valor); }, 0)) : '';
    $('contas').innerHTML = abertas.length ? abertas.slice(0, 30).map(function (l) {
      var tag = !l.data ? '<span class="tag logo">sem data</span>' : l.data < hoje ? '<span class="tag venc">venceu ' + dm(l.data) + '</span>' : l.data <= sete ? '<span class="tag logo">vence ' + dm(l.data) + '</span>' : '<span class="tag ok">vence ' + dm(l.data) + '</span>';
      return '<li class="it"><div class="q"><b>' + esc(nomeL(l)) + '</b>' + tag + link(l) + '</div><div class="val">' + brl(l.valor) + '</div></li>';
    }).join('') : '<li class="vazio">Nenhuma conta em aberto. 🙌</li>';

    // fiado
    var por = {};
    dados.lancamentos.forEach(function (l) { if (!l.nome) return; var k = sa(l.nome); por[k] = por[k] || { nome: l.nome, deve: 0 };
      if (l.tipo === 'venda' && l.forma === 'fiado') por[k].deve += Number(l.valor); if (l.tipo === 'receb') por[k].deve -= Number(l.valor); });
    var dev = Object.keys(por).map(function (k) { return por[k]; }).filter(function (p) { return p.deve > 0.009; }).sort(function (a, b) { return b.deve - a.deve; });
    $('fiadoTot').textContent = dev.length ? brl(dev.reduce(function (a, p) { return a + p.deve; }, 0)) : '';
    $('fiado').innerHTML = dev.length ? dev.map(function (p) { return '<li class="it"><div class="q"><b>' + esc(p.nome) + '</b></div><div class="val">' + brl(p.deve) + '</div></li>'; }).join('') +
      '<li class="vazio" style="padding-top:8px">Para cobrar com Pix, toque em <b>Quem me deve</b> no WhatsApp.</li>' : '<li class="vazio">Ninguém está te devendo. 🙌</li>';

    // categorias
    var c = {}; doMes().filter(ehSaida).forEach(function (l) { var k = l.tipo === 'retirada' ? 'Pra casa' : (CATS[l.categoria] || 'Outros'); c[k] = (c[k] || 0) + Number(l.valor); });
    var ks = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }), max = ks.length ? c[ks[0]] : 0;
    $('cats').innerHTML = ks.length ? ks.map(function (k) { return '<div class="cat"><div class="t"><span>' + esc(k) + '</span><b>' + brl(c[k]) + '</b></div><div class="b"><i style="width:' + Math.max(3, c[k] / max * 100).toFixed(0) + '%"></i></div></div>'; }).join('') : '<p class="vazio">Nenhum gasto anotado neste mês.</p>';

    // lista
    var l2 = doMes().filter(function (l) { return filtro === 'todos' || (filtro === 'ent' && ehEntrada(l)) || (filtro === 'sai' && (ehSaida(l) || l.tipo === 'conta')) || (filtro === 'arq' && l.arquivo); });
    $('qtd').textContent = l2.length + (l2.length === 1 ? ' item' : ' itens');
    $('lista').innerHTML = l2.length ? l2.map(function (l) {
      var ent = ehEntrada(l), extra = l.tipo === 'venda' && l.forma === 'fiado' ? ' · fiado' : (l.forma ? ' · ' + l.forma : '');
      var st = l.tipo === 'conta' ? (l.pago ? ' · paga' : ' · em aberto') : '';
      return '<li class="it"><div class="q"><b>' + esc(nomeL(l)) + '</b><span>' + dm(l.data) + ' · ' + (TIPOS[l.tipo] || l.tipo) + extra + st + '</span>' + link(l) + '</div><div class="val ' + (ent ? 'ent' : 'sai') + '">' + (ent ? '+ ' : '') + brl(l.valor) + '</div></li>';
    }).join('') : '<li class="vazio">Nada anotado aqui ainda. Mande um áudio para o robô, tipo "vendi 50 no pix".</li>';
  }

  function csv(lista, nome) {
    var cab = ['Data', 'Tipo', 'Descrição', 'Pessoa', 'Forma', 'Categoria', 'Situação', 'Valor'];
    var linhas = lista.map(function (l) {
      return [l.data ? dm(l.data) + '/' + l.data.slice(0, 4) : '', TIPOS[l.tipo] || l.tipo, nomeL(l), l.nome || '', l.forma || '', CATS[l.categoria] || l.categoria || '',
        l.tipo === 'conta' ? (l.pago ? 'paga' : 'em aberto') : '', Number(l.valor).toFixed(2).replace('.', ',')].map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(';');
    });
    var blob = new Blob(['﻿' + [cab.join(';')].concat(linhas).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  function erro(msg) { $('carregando').hidden = true; var d = document.createElement('div'); d.className = 'erro'; d.textContent = msg; document.querySelector('main').appendChild(d); }

  if (!t) return erro('Link incompleto. Mande "relatório" para o robô no WhatsApp que ele manda o link certo.');
  fetch('/api/painel?t=' + encodeURIComponent(t)).then(function (r) { return r.json(); }).then(function (j) {
    if (!j.ok) return erro(j.msg || 'Não consegui abrir seu painel.');
    dados = j; mes = j.hoje.slice(0, 7);
    if (j.negocio) $('titulo').textContent = j.negocio;
    if (j.plano && j.plano.nome === 'teste') $('aviso').innerHTML = '<div class="teste">' + (j.plano.ativo ? '🎁 Teste grátis: falta' + (j.plano.resta > 1 ? 'm ' + j.plano.resta + ' dias' : ' 1 dia') + '. ' : '⏰ Seu teste grátis terminou. ') + '<a href="' + esc(j.plano.assinar) + '">Assinar por R$ 29,90/mês</a></div>';
    else if (j.plano && !j.plano.ativo) $('aviso').innerHTML = '<div class="teste">Sua assinatura não está ativa. <a href="' + esc(j.plano.assinar) + '">Reativar</a></div>';
    $('carregando').hidden = true; $('app').hidden = false; mostrar();
  }).catch(function () { erro('Sem conexão. Tente de novo em instantes.'); });

  $('ant').onclick = function () { var d = new Date(mes + '-15T12:00:00'); d.setMonth(d.getMonth() - 1); mes = d.toISOString().slice(0, 7); mostrar(); };
  $('prox').onclick = function () { var d = new Date(mes + '-15T12:00:00'); d.setMonth(d.getMonth() + 1); mes = d.toISOString().slice(0, 7); mostrar(); };
  Array.prototype.forEach.call(document.querySelectorAll('[data-f]'), function (b) { b.onclick = function () {
    filtro = b.dataset.f; Array.prototype.forEach.call(document.querySelectorAll('[data-f]'), function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); mostrar(); }; });
  $('baixarMes').onclick = function () { csv(doMes(), 'micro-no-controle-' + mes + '.csv'); };
  $('baixarTudo').onclick = function () { csv(dados.lancamentos, 'micro-no-controle-completo.csv'); };
})();
