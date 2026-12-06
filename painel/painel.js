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
  function mais(iso, n) { var d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function segunda(iso) { var d = new Date(iso + 'T12:00:00Z'); return mais(iso, -((d.getUTCDay() + 6) % 7)); }
  function soma(l) { return l.reduce(function (a, x) { return a + Number(x.valor); }, 0); }
  var DSEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  function grupo(cls, titulo, periodo, lista, tag) {
    return '<div class="grupo ' + cls + '"><h3>' + esc(titulo) + '<span>' + esc(periodo) + '</span>' + (lista.length ? '<b>' + brl(soma(lista)) + '</b>' : '') + '</h3>' +
      (lista.length ? '<ul>' + lista.map(function (l) {
        var dia = l.data && !l.sem_data ? DSEM[new Date(l.data + 'T12:00:00Z').getUTCDay()] + ' ' + dm(l.data) : '';
        return '<li class="it ed" data-id="' + l.id + '" tabindex="0">' + (tag ? '' : '<span class="dia">' + dia + '</span>') + '<div class="q"><b>' + esc(nomeL(l)) + '</b>' + (tag ? tag(l) : '') + link(l) + '</div><div class="val">' + brl(l.valor) + '</div></li>';
      }).join('') + '</ul>' : '<p class="nada">Nada a pagar.</p>') + '</div>';
  }
  function conferencias() {
    var c = dados.conferencias || [];
    if (!c.length) { $('confs').innerHTML = '<p class="vazio">Mande o extrato do banco no WhatsApp (OFX, Excel ou PDF). Eu confiro com o que você anotou, marco as contas pagas e guardo a conferência de cada mês aqui.</p>'; return; }
    var feitos = {};
    $('confs').innerHTML = c.map(function (x) {
      var p = x.mes.split('-'), primeiro = !feitos[x.mes]; feitos[x.mes] = 1;
      var nm = MESES[+p[1] - 1]; return '<div class="conf"><b>' + nm.charAt(0).toUpperCase() + nm.slice(1) + ' de ' + p[0] + '</b><p>Extrato de ' + dm(x.inicio) + ' a ' + dm(x.fim) + ' · ' + x.total + ' movimentos · entradas ' + brl(x.entradas) + ' · saídas ' + brl(x.saidas) + '</p>' +
        '<div class="n">' + (x.pagas ? '<span class="tag ok">' + x.pagas + (x.pagas === 1 ? ' conta paga encontrada' : ' contas pagas encontradas') + '</span>' : '') +
        (x.jaAnotadas ? '<span class="tag ok">' + x.jaAnotadas + ' já anotadas</span>' : '') +
        (x.naoAnotadas ? '<span class="tag logo">' + x.naoAnotadas + ' não anotadas · ' + brl(x.somaNaoAnotadas) + (x.aplicado === 'tudo' ? ' (anotadas depois)' : '') + '</span>' : '') +
        (!x.pagas && !x.naoAnotadas ? '<span class="tag ok">tudo batendo</span>' : '') + '</div>' +
        (primeiro ? '<a href="/api/planilha?t=' + encodeURIComponent(t) + '&tipo=conciliacao&mes=' + x.mes + '" download>Baixar planilha de ' + MESES[+p[1] - 1] + ' (Excel)</a>' : '') + '</div>';
    }).join('');
  }

  function mostrar() {
    var p = mes.split('-'); $('mesNome').textContent = MESES[+p[1] - 1] + ' ' + p[0];
    $('prox').disabled = mes >= dados.hoje.slice(0, 7);
    var vendas = somaMes(function (l) { return l.tipo === 'venda' && l.forma !== 'fiado'; }), receb = somaMes(function (l) { return l.tipo === 'receb'; });
    var gastos = somaMes(function (l) { return l.tipo === 'despesa' || (l.tipo === 'conta' && l.pago); }), casa = somaMes(function (l) { return l.tipo === 'retirada'; });
    var sob = vendas + receb - gastos - casa;
    $('sobrou').textContent = (sob < 0 ? '− ' : '') + brl(Math.abs(sob)); $('sobrou').className = 'v' + (sob < 0 ? ' neg' : '');
    $('vendas').textContent = brl(vendas); $('receb').textContent = brl(receb); $('gastos').textContent = brl(gastos); $('casa').textContent = brl(casa);

    // contas a pagar, semana a semana (segunda a domingo)
    var hoje = dados.hoje, seg = segunda(hoje), contas = dados.lancamentos.filter(function (l) { return l.tipo === 'conta'; });
    var abertas = contas.filter(function (l) { return !l.pago; }), comData = abertas.filter(function (l) { return l.data && !l.sem_data; });
    var porD = function (a, b) { return a.data < b.data ? -1 : 1; }, html = [];
    $('contasTot').textContent = abertas.length ? brl(soma(abertas)) + ' em aberto' : '';
    var vencidas = comData.filter(function (l) { return l.data < hoje; }).sort(porD);
    if (vencidas.length) html.push(grupo('venc', 'Vencidas', '', vencidas, function (l) { return '<span class="tag venc">venceu ' + dm(l.data) + '</span>'; }));
    for (var i = 0; i < 4; i++) {
      var ini = mais(seg, 7 * i), fim = mais(ini, 6);
      var lista = comData.filter(function (l) { return l.data >= (i === 0 ? hoje : ini) && l.data <= fim; }).sort(porD);
      html.push(grupo('', i === 0 ? 'Esta semana' : i === 1 ? 'Próxima semana' : 'Semana', dm(ini) + ' a ' + dm(fim), lista, null));
    }
    var depois = comData.filter(function (l) { return l.data > mais(seg, 27); }).sort(porD);
    if (depois.length) html.push(grupo('', 'Depois', 'a partir de ' + dm(mais(seg, 28)), depois, null));
    var semData = abertas.filter(function (l) { return !l.data || l.sem_data; });
    if (semData.length) html.push(grupo('', 'Sem data', 'mande "vence dia 10" no WhatsApp', semData, function () { return '<span class="tag logo">sem data</span>'; }));
    var pagas = contas.filter(function (l) { return l.pago && l.data && l.data >= seg && l.data <= hoje; }).sort(porD);
    if (pagas.length) html.push(grupo('paga', 'Pagas nesta semana', '', pagas, function (l) { return '<span class="tag ok">paga ' + dm(l.data) + '</span>'; }));
    $('contas').innerHTML = abertas.length || pagas.length ? html.join('') : '<p class="vazio">Nenhuma conta em aberto. 🙌 Mande a foto do boleto no WhatsApp que eu anoto e te lembro.</p>';
    $('baixarContas').hidden = !contas.length;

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
      return '<li class="it ed" data-id="' + l.id + '" tabindex="0"><div class="q"><b>' + esc(nomeL(l)) + '</b><span>' + dm(l.data) + ' · ' + (TIPOS[l.tipo] || l.tipo) + extra + st + '</span>' + link(l) + '</div><div class="val ' + (ent ? 'ent' : 'sai') + '">' + (ent ? '+ ' : '') + brl(l.valor) + '</div></li>';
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
    $('carregando').hidden = true; $('app').hidden = false; mostrar(); conferencias(); configuracoes();
    $('baixarContas').href = '/api/planilha?t=' + encodeURIComponent(t) + '&tipo=contas';
  }).catch(function () { erro('Sem conexão. Tente de novo em instantes.'); });

  $('ant').onclick = function () { var d = new Date(mes + '-15T12:00:00'); d.setMonth(d.getMonth() - 1); mes = d.toISOString().slice(0, 7); mostrar(); };
  $('prox').onclick = function () { var d = new Date(mes + '-15T12:00:00'); d.setMonth(d.getMonth() + 1); mes = d.toISOString().slice(0, 7); mostrar(); };
  Array.prototype.forEach.call(document.querySelectorAll('[data-f]'), function (b) { b.onclick = function () {
    filtro = b.dataset.f; Array.prototype.forEach.call(document.querySelectorAll('[data-f]'), function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); mostrar(); }; });
  $('baixarMes').onclick = function () { csv(doMes(), 'micro-no-controle-' + mes + '.csv'); };
  $('baixarTudo').onclick = function () { csv(dados.lancamentos, 'micro-no-controle-completo.csv'); };

  /* ---------- portal: editar sem gastar mensagem ---------- */
  function post(corpo) {
    corpo.t = t;
    return fetch('/api/painel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, msg: 'Erro ' + r.status }; }); })
      .catch(function () { return { ok: false, msg: 'Sem conexão. Tente de novo.' }; });
  }
  function aviso(el, ok, msg) { el.className = 'msg ' + (ok ? 'ok' : 'erro'); el.textContent = msg; el.hidden = false; if (ok) setTimeout(function () { el.hidden = true; }, 2600); }
  function contador() {
    var p = mes.split('-'), nm = MESES[+p[1] - 1], base = '/api/planilha?t=' + encodeURIComponent(t);
    $('pacote').href = base + '&tipo=pacote&mes=' + mes; $('pacoteNome').textContent = 'Pacote de ' + nm + ' para o contador';
    $('zipLi').hidden = !doMes().some(function (l) { return l.arquivo; }); $('zip').href = base + '&tipo=comprovantes&mes=' + mes; $('zipNome').textContent = 'Comprovantes de ' + nm;
    $('plContas').href = base + '&tipo=contas'; $('plFiado').href = base + '&tipo=fiado'; $('plPbi').href = base + '&tipo=powerbi';
    $('plAno').href = base + '&tipo=ano&ano=' + p[0]; $('plAnoNome').textContent = 'Seu ' + p[0] + ' mês a mês';
  }
  var mostrarOriginal = mostrar;
  mostrar = function () { mostrarOriginal(); contador(); };

  // editar lançamento
  var dlg = $('editar'), atual = null, confirmaApagar = false;
  document.addEventListener('click', function (e) {
    var li = e.target.closest && e.target.closest('li[data-id]');
    if (!li || e.target.closest('a')) return;
    abrir(li.dataset.id);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches && e.target.matches('li[data-id]')) abrir(e.target.dataset.id); });
  function abrir(id) {
    atual = dados.lancamentos.find(function (l) { return l.id === id; }); if (!atual) return;
    confirmaApagar = false; $('eApagar').textContent = 'Apagar';
    $('eTipo').value = atual.tipo === 'horario' ? 'venda' : atual.tipo; $('eDesc').value = atual.descricao || ''; $('eNome').value = atual.nome || '';
    $('eValor').value = Number(atual.valor || 0).toFixed(2).replace('.', ','); $('eData').value = atual.sem_data ? '' : (atual.data || '');
    $('eForma').value = atual.forma || ''; $('ePago').checked = !!atual.pago; tipoMudou();
    $('eMsg').hidden = true; $('eArq').innerHTML = link(atual);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }
  function tipoMudou() { var c = $('eTipo').value === 'conta'; $('lPago').hidden = !c; $('ePagar').hidden = !c || !!(atual && atual.pago); $('lData').firstChild.textContent = c ? 'Vencimento (ou data em que pagou)' : 'Data'; }
  $('eTipo').onchange = tipoMudou;
  function fechar() { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
  $('eFechar').onclick = fechar;
  function aplicar(r) {
    if (!r.ok) return aviso($('eMsg'), false, r.msg || 'Não deu certo.');
    if (r.apagado) dados.lancamentos = dados.lancamentos.filter(function (l) { return l.id !== r.apagado; });
    else Object.assign(atual, r.lancamento);
    fechar(); mostrar();
  }
  $('eSalvar').onclick = function () {
    var campos = { tipo: $('eTipo').value, descricao: $('eDesc').value, nome: $('eNome').value, valor: $('eValor').value, data: $('eData').value, forma: $('eForma').value };
    if (campos.tipo === 'conta') campos.pago = $('ePago').checked;
    this.disabled = true; var b = this;
    post({ acao: 'editar', id: atual.id, campos: campos }).then(function (r) { b.disabled = false; aplicar(r); });
  };
  $('ePagar').onclick = function () { var b = this; b.disabled = true; post({ acao: 'pagar', id: atual.id }).then(function (r) { b.disabled = false; aplicar(r); }); };
  $('eApagar').onclick = function () {
    if (!confirmaApagar) { confirmaApagar = true; this.textContent = 'Toque de novo para apagar'; return; }
    var b = this; b.disabled = true; post({ acao: 'apagar', id: atual.id }).then(function (r) { b.disabled = false; aplicar(r); });
  };

  // meu negócio, cardápio e serviços
  function configuracoes() {
    var p = dados.perfil || {};
    $('pNeg').value = p.negocio || ''; $('pCid').value = p.cidade || ''; $('pPix').value = p.pix || ''; $('pGoo').value = p.google || '';
    var s = p.sinal || null; $('pSinTipo').value = s && s.pct ? 'pct' : s && s.valor ? 'valor' : ''; $('pSinVal').value = s ? String(s.pct || s.valor).replace('.', ',') : ''; sinal();
    if (dados.cardapio) { $('secCard').hidden = false; $('cLink').href = dados.cardapio.link; $('cLink').textContent = dados.cardapio.link.replace(/^https?:\/\//, ''); $('cAberto').checked = !dados.cardapio.fechado; linhas('cItens', dados.cardapio.itens, ['nome', 'preco', 'cat']); }
    if (dados.agenda) { $('secServ').hidden = false; $('sLink').href = dados.agenda.link; $('sLink').textContent = dados.agenda.link.replace(/^https?:\/\//, ''); linhas('sItens', dados.agenda.servicos, ['nome', 'preco', 'minutos']); }
  }
  function sinal() { $('pSinVal').hidden = !$('pSinTipo').value; $('pSinVal').placeholder = $('pSinTipo').value === 'pct' ? 'Ex.: 30' : 'Ex.: 15,00'; }
  $('pSinTipo').onchange = sinal;
  $('pSalvar').onclick = function () {
    var b = this, st = $('pSinTipo').value, v = $('pSinVal').value, sin = st === 'pct' ? { pct: v } : st === 'valor' ? { valor: v } : null;
    b.disabled = true;
    post({ acao: 'perfil', perfil: { negocio: $('pNeg').value, cidade: $('pCid').value, pix: $('pPix').value, google: $('pGoo').value, sinal: sin } }).then(function (r) {
      b.disabled = false;
      if (!r.ok) return aviso($('pMsg'), false, r.msg || 'Não deu certo.');
      dados.perfil = r.perfil; if (r.perfil.negocio) $('titulo').textContent = r.perfil.negocio; configuracoes(); aviso($('pMsg'), true, 'Salvo.');
    });
  };
  var ROT = { nome: 'Nome', preco: 'Preço', cat: 'Categoria', minutos: 'Min' };
  function linhas(id, lista, campos) {
    $(id).innerHTML = '';
    (lista || []).forEach(function (x) { addLinha(id, campos, x); });
    if (!(lista || []).length) addLinha(id, campos, {});
  }
  function addLinha(id, campos, x) {
    var d = document.createElement('div'); d.className = 'lin';
    d.innerHTML = campos.map(function (c) {
      var v = x[c] == null ? '' : (c === 'preco' ? Number(x[c]).toFixed(2).replace('.', ',') : x[c]);
      return '<input aria-label="' + ROT[c] + '" placeholder="' + ROT[c] + '" data-c="' + c + '" class="c-' + c + '" value="' + esc(v) + '"' + (c === 'preco' || c === 'minutos' ? ' inputmode="decimal"' : '') + '>';
    }).join('') + '<button type="button" class="x" aria-label="Remover">×</button>';
    d.querySelector('.x').onclick = function () { d.remove(); };
    $(id).appendChild(d);
  }
  function ler(id) {
    return Array.prototype.map.call($(id).querySelectorAll('.lin'), function (d) {
      var o = {}; Array.prototype.forEach.call(d.querySelectorAll('input'), function (i) { o[i.dataset.c] = i.value.trim(); }); return o;
    }).filter(function (o) { return o.nome; });
  }
  $('cMais').onclick = function () { addLinha('cItens', ['nome', 'preco', 'cat'], {}); };
  $('sMais').onclick = function () { addLinha('sItens', ['nome', 'preco', 'minutos'], {}); };
  $('cSalvar').onclick = function () {
    var b = this; b.disabled = true;
    post({ acao: 'cardapio', itens: ler('cItens'), fechado: !$('cAberto').checked }).then(function (r) {
      b.disabled = false; if (!r.ok) return aviso($('cMsg'), false, r.msg || 'Não deu certo.');
      dados.cardapio = r.cardapio; configuracoes(); aviso($('cMsg'), true, 'Cardápio salvo. Já está no seu link.');
    });
  };
  $('sSalvar').onclick = function () {
    var b = this; b.disabled = true;
    post({ acao: 'servicos', servicos: ler('sItens') }).then(function (r) {
      b.disabled = false; if (!r.ok) return aviso($('sMsg'), false, r.msg || 'Não deu certo.');
      dados.agenda = r.agenda; configuracoes(); aviso($('sMsg'), true, 'Serviços salvos. Já aparecem no seu link.');
    });
  };
})();
