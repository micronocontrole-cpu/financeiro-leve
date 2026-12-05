(function () {
  'use strict';
  var slug = (new URLSearchParams(location.search).get('n') || decodeURIComponent(location.pathname.split('/')[2] || '')).toLowerCase().replace(/[^a-z0-9-]/g, '');
  var $ = function (id) { return document.getElementById(id); };
  var mesa = (new URLSearchParams(location.search).get('mesa') || '').replace(/[^\w -]/g, '').slice(0, 12);
  var C = null, qtd = {}, entrega = 'retirada', pag = mesa ? 'Pagar no caixa' : 'Pix';
  var balcao = /^balc/i.test(mesa), rotuloMesa = balcao ? 'Balcão' : 'Mesa ' + mesa;
  if (mesa) {
    $('boxReceber').hidden = true; $('lNome').textContent = 'Seu nome (opcional)'; $('enviar').textContent = 'Enviar pedido para a cozinha';
    $('pagCaixa').hidden = false;
    Array.prototype.forEach.call($('pag').querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', b.id === 'pagCaixa' ? 'true' : 'false'); });
  }
  function brl(n) { return 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function total() { return C.itens.reduce(function (a, it, i) { return a + it.preco * (qtd[i] || 0); }, 0); }
  function qtdTotal() { return Object.keys(qtd).reduce(function (a, k) { return a + qtd[k]; }, 0); }

  function desenhar() {
    var cats = [], por = {};
    C.itens.forEach(function (it, i) { var c = it.cat || ''; if (!por[c]) { por[c] = []; cats.push(c); } por[c].push(i); });
    $('itens').innerHTML = cats.map(function (c) {
      return (c ? '<h2>' + esc(c) + '</h2>' : '<h2>Itens</h2>') + '<div class="lista">' + por[c].map(function (i) {
        var it = C.itens[i];
        return '<div class="it" id="it' + i + '"><div class="q"><b>' + esc(it.nome) + '</b><span>' + brl(it.preco) + '</span></div><div class="qtd">' +
          '<button class="menos" data-i="' + i + '" data-d="-1" aria-label="Tirar ' + esc(it.nome) + '">−</button><b id="q' + i + '"></b><button data-i="' + i + '" data-d="1" aria-label="Adicionar ' + esc(it.nome) + '">+</button></div></div>';
      }).join('') + '</div>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-d]'), function (b) { b.onclick = function () { mudar(+b.dataset.i, +b.dataset.d); }; });
  }
  function mudar(i, d) {
    qtd[i] = Math.max(0, Math.min(99, (qtd[i] || 0) + d)); if (!qtd[i]) delete qtd[i];
    $('q' + i).textContent = qtd[i] || ''; $('it' + i).classList.toggle('tem', !!qtd[i]);
    var n = qtdTotal(); $('barra').classList.toggle('on', n > 0 && $('fechar').hidden);
    $('verPedido').textContent = 'Ver pedido · ' + n + (n === 1 ? ' item' : ' itens') + ' · ' + brl(total());
    if (!$('fechar').hidden) resumo();
  }
  function resumo() {
    $('resumo').innerHTML = Object.keys(qtd).map(function (k) { var it = C.itens[k]; return '<div><b>' + qtd[k] + 'x</b> ' + esc(it.nome) + ' — ' + brl(it.preco * qtd[k]) + '</div>'; }).join('') || 'Nenhum item.';
    $('total').textContent = brl(total());
  }
  function chips(id, cb) { Array.prototype.forEach.call($(id).querySelectorAll('button'), function (b) { b.onclick = function () {
    Array.prototype.forEach.call($(id).querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); cb(b.dataset.v); }; }); }

  $('verPedido').onclick = function () { $('fechar').hidden = false; $('barra').classList.remove('on'); resumo(); $('fechar').scrollIntoView({ behavior: 'smooth' }); };
  chips('entrega', function (v) { entrega = v; $('boxEnd').hidden = v !== 'entrega'; });
  chips('pag', function (v) { pag = v; });
  try { var salvo = JSON.parse(localStorage.getItem('mnc_cliente') || '{}'); if (salvo.nome) $('fNome').value = salvo.nome; if (salvo.end) $('fEnd').value = salvo.end; } catch (e) { /* sem memória */ }

  $('enviar').onclick = function () {
    var b = this, msg = $('msg');
    if (!qtdTotal()) { msg.innerHTML = '<div class="aviso erro">Escolha pelo menos um item.</div>'; return; }
    b.disabled = true; b.textContent = 'Enviando…'; msg.innerHTML = '';
    var corpo = { n: slug, mesa: mesa, nome: $('fNome').value, entrega: entrega, endereco: $('fEnd').value, pagamento: pag, obs: $('fObs').value,
      itens: Object.keys(qtd).map(function (k) { return { i: +k, q: qtd[k] }; }) };
    fetch('/api/cardapio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }).then(function (r) { return r.json(); }).then(function (r) {
      b.disabled = false; b.textContent = mesa ? 'Enviar pedido para a cozinha' : 'Enviar pedido pelo WhatsApp';
      if (!r.ok) { msg.innerHTML = '<div class="aviso erro">' + esc(r.msg || 'Não deu para enviar.') + '</div>'; return; }
      try { localStorage.setItem('mnc_cliente', JSON.stringify({ nome: corpo.nome, end: corpo.endereco })); } catch (e) { /* ok */ }
      $('fechar').hidden = true;
      if (r.cozinha) {
        qtd = {}; Array.prototype.forEach.call(document.querySelectorAll('.it.tem'), function (el) { el.classList.remove('tem'); });
        Array.prototype.forEach.call(document.querySelectorAll('[id^=q]'), function (el) { if (/^q\d+$/.test(el.id)) el.textContent = ''; });
        $('fim').innerHTML = '<div class="card"><h2 style="margin-top:0">Pedido #' + esc(r.cod) + ' enviado para a cozinha ✅</h2><p class="resumo">' + esc(rotuloMesa) + ' · Total: <b>' + brl(r.total) + '</b>. É só aguardar! Quer mais alguma coisa? Escolha acima e envie de novo.</p>' +
          (r.pix ? '<label>Pix copia e cola</label><div class="pix">' + esc(r.pix) + '</div><button class="btn s" id="copiar">Copiar código Pix</button>' : '') + '</div>';
        if (r.pix) $('copiar').onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(r.pix) : Promise.reject()).then(function () { $('copiar').textContent = 'Copiado ✓'; }, function () { $('copiar').textContent = 'Segure o código acima para copiar'; }); };
        $('fim').scrollIntoView({ behavior: 'smooth' }); return;
      }
      $('fim').innerHTML = '<div class="card"><h2 style="margin-top:0">Pedido #' + esc(r.cod) + ' pronto ✅</h2><p class="resumo">Toque no botão para mandar o pedido no WhatsApp de ' + esc(C.nome) + '. Total: <b>' + brl(r.total) + '</b></p>' +
        (r.pix ? '<label>Pix copia e cola</label><div class="pix" id="pix">' + esc(r.pix) + '</div><button class="btn s" id="copiar">Copiar código Pix</button>' : '') +
        '<a class="btn p" style="margin-top:10px;text-decoration:none" href="' + esc(r.whatsapp) + '">Mandar pedido no WhatsApp</a></div>';
      if (r.pix) $('copiar').onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(r.pix) : Promise.reject()).then(function () { $('copiar').textContent = 'Copiado ✓'; }, function () { $('copiar').textContent = 'Segure o código acima para copiar'; }); };
      $('fim').scrollIntoView({ behavior: 'smooth' });
    }).catch(function () { b.disabled = false; b.textContent = 'Enviar pedido pelo WhatsApp'; msg.innerHTML = '<div class="aviso erro">Sem conexão. Tente de novo.</div>'; });
  };

  if (!slug) { $('itens').innerHTML = '<div class="aviso erro">Link incompleto.</div>'; return; }
  fetch('/api/cardapio?n=' + encodeURIComponent(slug)).then(function (r) { return r.json(); }).then(function (j) {
    if (!j.ok) { $('itens').innerHTML = '<div class="aviso erro">' + esc(j.msg || 'Cardápio não encontrado.') + '</div>'; return; }
    C = j; document.title = j.nome + ' — Cardápio'; $('nome').textContent = j.nome;
    if (mesa) $('sub').textContent = rotuloMesa + ' · escolha os itens e envie para a cozinha.';
    if (j.fechado) { $('sub').textContent = 'Fechado no momento.'; $('itens').innerHTML = '<div class="aviso am">⏸️ Não estamos recebendo pedidos agora. Volte mais tarde!</div>'; return; }
    desenhar();
  }).catch(function () { $('itens').innerHTML = '<div class="aviso erro">Sem conexão. Recarregue a página.</div>'; });
})();
