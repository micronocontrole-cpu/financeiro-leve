(function () {
  'use strict';
  var t = (location.hash.match(/t=([^&]+)/) || [])[1] || '';
  var $ = function (id) { return document.getElementById(id); };
  var vistos = null, audio = null, somLigado = false, ST = { novo: 'Novo', recebido: 'Recebido', pronto: 'Pronto', entregue: 'Entregue' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function brl(n) { return 'R$ ' + Number(n || 0).toFixed(2).replace('.', ','); }
  function hora(iso) { var d = new Date(iso); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function bip() {
    if (!somLigado || !audio) return;
    [0, 0.25, 0.5].forEach(function (s) { var o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 880; o.connect(g); g.connect(audio.destination);
      g.gain.setValueAtTime(0.25, audio.currentTime + s); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + s + 0.2); o.start(audio.currentTime + s); o.stop(audio.currentTime + s + 0.2); });
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }
  $('som').onclick = function () {
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); somLigado = true; this.textContent = '🔔 Som ligado'; this.classList.add('on'); bip(); } catch (e) { this.textContent = 'Sem som neste aparelho'; }
  };
  function onde(p) { return p.mesa ? (/^balc/i.test(p.mesa) ? 'Balcão' : 'Mesa ' + esc(p.mesa)) : (p.entrega ? '🛵 Entrega' : '🏪 Retirada'); }
  function desenhar(lista) {
    if (!lista.length) { $('lista').innerHTML = '<p class="vazio">Nenhum pedido nas últimas 24 horas. Quando chegar, aparece aqui com um aviso. 🔔</p>'; return; }
    var ordem = { novo: 0, recebido: 1, pronto: 2, entregue: 3 };
    lista.sort(function (a, b) { return (ordem[a.status] || 0) - (ordem[b.status] || 0) || (a.criado_em < b.criado_em ? 1 : -1); });
    $('lista').innerHTML = lista.map(function (p) {
      var st = p.status || 'novo';
      return '<article class="ped ' + st + '"><div class="topo"><span class="onde">' + onde(p) + '</span><span class="hora">#' + esc(p.cod) + ' · ' + hora(p.criado_em) + '</span></div>' +
        '<span class="st ' + st + '">' + ST[st] + '</span>' + (p.anotado ? ' <span class="st pronto">No caixa</span>' : '') +
        '<ul>' + (p.itens || []).map(function (i) { return '<li><b>' + i.q + 'x</b> ' + esc(i.nome) + '</li>'; }).join('') + '</ul>' +
        (p.obs ? '<div class="obs">📝 ' + esc(p.obs) + '</div>' : '') +
        '<div class="info">' + esc(p.nome) + (p.entrega ? ' · ' + esc(p.endereco) : '') + '<br>' + brl(p.total) + ' · ' + esc(p.pagamento || 'pagamento a combinar') + '</div>' +
        '<div class="acoes">' + (st === 'novo' ? '<button class="p" data-a="recebido" data-id="' + p.id + '">👍 Recebido</button>' : '') +
        (st === 'novo' || st === 'recebido' ? '<button data-a="pronto" data-id="' + p.id + '">🍽️ Pronto</button>' : '') +
        (st === 'pronto' ? '<button class="p" data-a="entregue" data-id="' + p.id + '">✔️ Entregue</button>' : '') +
        (!p.anotado ? '<button data-a="anotar" data-id="' + p.id + '">💰 Anotar no caixa</button>' : '') + '</div></article>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-a]'), function (b) { b.onclick = function () { acao(b.dataset.id, b.dataset.a, b); }; });
  }
  function acao(id, a, b) {
    b.disabled = true;
    fetch('/api/pedidos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: t, id: id, acao: a }) }).then(function () { carregar(); }).catch(function () { b.disabled = false; });
  }
  function carregar() {
    fetch('/api/pedidos?t=' + encodeURIComponent(t)).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) { $('lista').innerHTML = '<div class="erro">' + esc(j.msg || 'Não consegui abrir os pedidos.') + '</div>'; return; }
      if (j.nome) { $('nome').textContent = j.nome; document.title = 'Pedidos — ' + j.nome; }
      $('estado').textContent = (j.fechado ? '⏸️ Cardápio fechado · ' : '') + 'Atualizado às ' + hora(new Date().toISOString());
      var ids = {}; j.pedidos.forEach(function (p) { ids[p.id] = 1; });
      if (vistos && j.pedidos.some(function (p) { return !vistos[p.id]; })) bip();
      vistos = ids; desenhar(j.pedidos);
    }).catch(function () { $('estado').textContent = '⚠️ Sem conexão, tentando de novo…'; });
  }
  if (!t) { $('lista').innerHTML = '<div class="erro">Link incompleto. Mande "painel de pedidos" para o robô no WhatsApp.</div>'; return; }
  carregar(); setInterval(carregar, 8000);
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(function () {}); } catch (e) { /* tela pode apagar */ }
})();
