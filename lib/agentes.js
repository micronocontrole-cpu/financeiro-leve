/* Micro no Controle — agentes que trabalham sozinhos olhando os dados de cada cliente.
   Resumo do dia: na primeira conversa do dia (dentro da janela grátis do WhatsApp) o robô avisa
   o que pede ação — contas vencendo, cliente que sumiu, fiado parado — com botões para resolver. */

function sa(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim(); }
function brl(n) { return 'R$ ' + Number(n || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.'); }
function dias(a, b) { return Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5); }
function ddmm(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7); }

/* Clientes que costumavam voltar e sumiram (barbearia, salão, manicure, lanchonete…) */
export function clientesSumidos(lanc, hojeIso, jaAvisados) {
  const por = {};
  lanc.forEach(function (l) {
    if (!l.nome || !l.data || !(l.tipo === 'venda' || l.tipo === 'horario' || l.tipo === 'receb')) return;
    const k = sa(l.nome); if (!por[k]) por[k] = { nome: l.nome, datas: {}, futuro: false, gasto: 0 };
    if (l.data > hojeIso) { if (l.tipo === 'horario') por[k].futuro = true; return; }
    por[k].datas[l.data] = 1; if (l.tipo !== 'receb') por[k].gasto += Number(l.valor || 0);
  });
  const out = [];
  Object.keys(por).forEach(function (k) {
    const p = por[k], ds = Object.keys(p.datas).sort();
    if (!ds.length || p.futuro || (jaAvisados && jaAvisados[k])) return;
    const ult = ds[ds.length - 1], parado = dias(ult, hojeIso);
    let ritmo = null;
    if (ds.length >= 2) ritmo = Math.round(dias(ds[0], ult) / (ds.length - 1));
    const limiar = ritmo ? Math.max(14, Math.round(ritmo * 1.4)) : 35;
    if (parado >= limiar && parado <= 150) out.push({ nome: p.nome, parado: parado, ritmo: ritmo, visitas: ds.length, gasto: p.gasto, ultima: ult });
  });
  return out.sort(function (a, b) { return (b.visitas * 10 + b.gasto / 10) - (a.visitas * 10 + a.gasto / 10); });
}

/* Fiado parado há mais de 15 dias */
export function fiadoParado(lanc, hojeIso) {
  const por = {};
  lanc.forEach(function (l) {
    if (!l.nome) return; const k = sa(l.nome);
    if (!por[k]) por[k] = { nome: l.nome, deve: 0, desde: '' };
    if (l.tipo === 'venda' && l.forma === 'fiado') { por[k].deve += Number(l.valor); if (l.data && (!por[k].desde || l.data < por[k].desde)) por[k].desde = l.data; }
    if (l.tipo === 'receb') por[k].deve -= Number(l.valor);
  });
  return Object.keys(por).map(function (k) { return por[k]; })
    .filter(function (p) { return p.deve > 0.009 && p.desde && dias(p.desde, hojeIso) >= 15; })
    .map(function (p) { return Object.assign(p, { dias: dias(p.desde, hojeIso) }); })
    .sort(function (a, b) { return b.deve - a.deve; });
}

export function contasUrgentes(lanc, hojeIso) {
  return lanc.filter(function (l) { return l.tipo === 'conta' && !l.pago && l.data && !l.sem_data && dias(hojeIso, l.data) <= 3; })
    .sort(function (a, b) { return a.data < b.data ? -1 : 1; });
}

/* Monta o resumo; devolve null se não houver nada que peça ação */
export function resumoDoDia(lanc, hojeIso, jaAvisados) {
  const contas = contasUrgentes(lanc, hojeIso), sumidos = clientesSumidos(lanc, hojeIso, jaAvisados).slice(0, 3), fiado = fiadoParado(lanc, hojeIso).slice(0, 3);
  if (!contas.length && !sumidos.length && !fiado.length) return null;
  const partes = [], linhas = [];
  if (contas.length) {
    partes.push('📅 Contas: ' + contas.slice(0, 4).map(function (l) {
      const d = dias(hojeIso, l.data);
      return (l.descricao || 'Conta') + ' ' + brl(l.valor) + (d < 0 ? ' (venceu ' + ddmm(l.data) + ')' : d === 0 ? ' (vence hoje)' : d === 1 ? ' (amanhã)' : ' (' + ddmm(l.data) + ')');
    }).join(', ') + (contas.length > 4 ? ' e mais ' + (contas.length - 4) : ''));
    linhas.push({ id: 'contas', titulo: '📅 Ver contas', desc: contas.length + (contas.length === 1 ? ' conta pede atenção' : ' contas pedem atenção') });
  }
  if (sumidos.length) {
    partes.push('💈 Clientes sumidos: ' + sumidos.map(function (s) { return s.nome + ' (' + s.parado + ' dias' + (s.ritmo ? ', costumava vir a cada ' + s.ritmo : '') + ')'; }).join(', '));
    sumidos.forEach(function (s) { linhas.push({ id: 'volta:' + encodeURIComponent(s.nome).slice(0, 190), titulo: '📲 Chamar ' + s.nome, desc: 'Não volta há ' + s.parado + ' dias' }); });
  }
  if (fiado.length) {
    partes.push('🤝 Fiado parado: ' + fiado.map(function (f) { return f.nome + ' ' + brl(f.deve) + ' (' + f.dias + ' dias)'; }).join(', '));
    fiado.forEach(function (f) { linhas.push({ id: 'cobrar:' + encodeURIComponent(f.nome).slice(0, 190), titulo: '💰 Cobrar ' + f.nome, desc: 'Deve ' + brl(f.deve) + ' há ' + f.dias + ' dias' }); });
  }
  return { texto: '☀️ Seu resumo de hoje:\n\n' + partes.join('\n\n') + '\n\nToque abaixo que eu já deixo a mensagem pronta.', linhas: linhas.slice(0, 10), sumidos: sumidos };
}

export function mensagemDeVolta(nome, negocio, link) {
  return 'Oi, ' + nome + '! Tudo bem? Faz um tempinho que você não aparece' + (negocio ? ' aqui na ' + negocio : '') + ' e eu lembrei de você. 😊 ' +
    (link ? 'Quer marcar? É só escolher o melhor horário aqui: ' + link : 'Quer marcar um horário essa semana? Me fala o melhor dia!');
}
