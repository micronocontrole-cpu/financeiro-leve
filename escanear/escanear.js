/* Micro no Controle — scanner no navegador do cliente.
   Recorta o papel pela claridade, melhora o contraste (efeito scanner), tenta ler o código de barras
   com o leitor do próprio celular (BarcodeDetector) e manda para /api/escanear. Nada fica guardado aqui. */
(function () {
  var token = (location.hash.match(/t=([^&]+)/) || [])[1] || '';
  var $ = function (id) { return document.getElementById(id); };
  var envio = null;

  function aviso(txt, tipo) { var a = $('aviso'); a.textContent = txt; a.className = 'aviso ' + tipo; a.style.display = 'block'; }
  if (!token) {
    aviso('Abra este leitor pelo botão "📄 Escanear conta" no WhatsApp do Micro no Controle.', 'erro');
    $('inicio').style.display = 'none';
    $('voltar').style.display = 'flex';
    return;
  }

  function carregarImagem(file) {
    return new Promise(function (ok, erro) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () { ok(img); };
      img.onerror = erro;
      img.src = url;
    });
  }

  /* Efeito scanner: reduz, recorta a parte clara (o papel), passa para cinza e estica o contraste */
  function escanear(img) {
    var max = 1700, esc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    var w = Math.round(img.naturalWidth * esc), h = Math.round(img.naturalHeight * esc);
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, cinza = new Uint8ClampedArray(w * h), hist = new Array(256).fill(0);
    for (var i = 0, p = 0; i < d.length; i += 4, p++) { var g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0; cinza[p] = g; hist[g]++; }
    // limiar de Otsu separa papel claro do fundo
    var total = w * h, soma = 0, sB = 0, wB = 0, melhor = 0, lim = 128;
    for (var t = 0; t < 256; t++) soma += t * hist[t];
    for (t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; var wF = total - wB; if (!wF) break; sB += t * hist[t];
      var mB = sB / wB, mF = (soma - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF); if (v > melhor) { melhor = v; lim = t; } }
    // linhas e colunas com bastante papel definem o recorte
    var linhas = [], colunas = new Array(w).fill(0);
    for (var yy = 0; yy < h; yy++) { var n = 0; for (var xx = 0; xx < w; xx++) if (cinza[yy * w + xx] > lim) { n++; colunas[xx]++; } linhas.push(n); }
    var t0 = 0, t1 = h - 1, e0 = 0, e1 = w - 1;
    while (t0 < h && linhas[t0] < w * 0.35) t0++; while (t1 > t0 && linhas[t1] < w * 0.35) t1--;
    while (e0 < w && colunas[e0] < h * 0.35) e0++; while (e1 > e0 && colunas[e1] < h * 0.35) e1--;
    var cw = e1 - e0, ch = t1 - t0;
    if (cw < w * 0.4 || ch < h * 0.25) { t0 = 0; e0 = 0; cw = w; ch = h; } // não achou papel claro: usa tudo
    var m = 8; e0 = Math.max(0, e0 - m); t0 = Math.max(0, t0 - m); cw = Math.min(w - e0, cw + 2 * m); ch = Math.min(h - t0, ch + 2 * m);
    // contraste: estica entre os percentis 2% e 98% do recorte
    var h2 = new Array(256).fill(0), qtd = cw * ch;
    for (yy = t0; yy < t0 + ch; yy++) for (xx = e0; xx < e0 + cw; xx++) h2[cinza[yy * w + xx]]++;
    var acc = 0, lo = 0, hi = 255;
    for (t = 0; t < 256; t++) { acc += h2[t]; if (acc >= qtd * 0.02) { lo = t; break; } }
    acc = 0; for (t = 255; t >= 0; t--) { acc += h2[t]; if (acc >= qtd * 0.02) { hi = t; break; } }
    if (hi - lo < 40) { lo = 0; hi = 255; }
    var o = document.createElement('canvas'); o.width = cw; o.height = ch;
    var ox = o.getContext('2d'), od = ox.createImageData(cw, ch), q = od.data, k = 0;
    for (yy = t0; yy < t0 + ch; yy++) for (xx = e0; xx < e0 + cw; xx++) {
      var vv = (cinza[yy * w + xx] - lo) * 255 / (hi - lo); vv = vv < 0 ? 0 : vv > 255 ? 255 : vv;
      vv = 255 * Math.pow(vv / 255, 1.15); // escurece um pouco a tinta
      q[k++] = vv; q[k++] = vv; q[k++] = vv; q[k++] = 255;
    }
    ox.putImageData(od, 0, 0);
    return o;
  }

  /* Leitor de código de barras do próprio celular (Android/Chrome). Boleto usa o padrão ITF com 44 números. */
  function lerCodigo(fonte) {
    if (!('BarcodeDetector' in window)) return Promise.resolve('');
    return BarcodeDetector.getSupportedFormats().then(function (f) {
      if (f.indexOf('itf') < 0) return '';
      return new BarcodeDetector({ formats: ['itf'] }).detect(fonte).then(function (r) {
        for (var i = 0; i < r.length; i++) { var v = (r[i].rawValue || '').replace(/\D/g, ''); if (v.length === 44) return v; }
        return '';
      });
    }).catch(function () { return ''; });
  }

  function mostrar(src, meta) {
    $('img').src = src; $('meta').textContent = meta;
    $('inicio').style.display = 'none'; $('previa').style.display = 'block'; $('aviso').style.display = 'none';
  }

  function aoEscolher(ev) {
    var file = ev.target.files && ev.target.files[0]; ev.target.value = '';
    if (!file) return;
    if (/pdf/i.test(file.type) || /\.pdf$/i.test(file.name)) {
      if (file.size > 5.5 * 1024 * 1024) return aviso('Esse PDF é grande demais. Tente uma foto do boleto.', 'erro');
      var fr = new FileReader();
      fr.onload = function () { envio = { arquivo: fr.result, nome: file.name, codigo: '' }; mostrar('data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="160"><rect width="600" height="160" fill="#fff"/><text x="30" y="90" font-family="sans-serif" font-size="28" fill="#152224">📄 ' + file.name.replace(/[<&>"]/g, '').slice(0, 30) + '</text></svg>'), 'PDF pronto para enviar.'); };
      fr.readAsDataURL(file);
      return;
    }
    aviso('Preparando a imagem…', 'ok');
    carregarImagem(file).then(function (img) {
      var c = escanear(img);
      return lerCodigo(img).then(function (codigo) {
        envio = { arquivo: c.toDataURL('image/jpeg', 0.85), nome: 'scanner.jpg', codigo: codigo };
        mostrar(envio.arquivo, codigo ? 'Código de barras lido ✓' : 'Confira se o papel aparece inteiro e nítido.');
      });
    }).catch(function () { aviso('Não consegui abrir essa imagem. Tente de novo.', 'erro'); });
  }
  $('camera').addEventListener('change', aoEscolher);
  $('arquivo').addEventListener('change', aoEscolher);
  $('outra').addEventListener('click', function () { envio = null; $('previa').style.display = 'none'; $('inicio').style.display = 'block'; $('aviso').style.display = 'none'; });

  $('enviar').addEventListener('click', function () {
    if (!envio) return;
    var b = $('enviar'); b.disabled = true; b.innerHTML = '<span class="girando" aria-hidden="true"></span> Lendo…';
    fetch('/api/escanear', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ t: token, arquivo: envio.arquivo, nome: envio.nome, codigo: envio.codigo }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        aviso(j.msg || (j.ok ? 'Pronto!' : 'Não deu certo. Tente de novo.'), j.ok ? 'ok' : 'erro');
        if (j.ok) { $('previa').style.display = 'none'; $('voltar').style.display = 'flex'; }
      })
      .catch(function () { aviso('Sem internet agora. Tente de novo em instantes.', 'erro'); })
      .then(function () { b.disabled = false; b.textContent = 'Enviar para o robô'; });
  });
})();
