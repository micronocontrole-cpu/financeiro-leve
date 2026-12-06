/* Micro no Controle — planilha Excel (.xlsx) de verdade, sem biblioteca: XML dentro de um ZIP sem compressão.
   planilhaXlsx([{ nome: 'Contas', colunas: [{ titulo, largura, tipo: 'texto'|'dinheiro'|'data' }], linhas: [[...]], total: 'Valor' }])
   → Uint8Array. Datas vão como "AAAA-MM-DD" e viram data do Excel (dd/mm/aaaa). Dinheiro vira número com R$. */

const enc = new TextEncoder();
const TABELA = (function () {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TABELA[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

export function zip(arquivos) {
  const partes = [], central = []; let pos = 0;
  arquivos.forEach(function (a) {
    const nome = enc.encode(a.nome), dados = typeof a.dados === 'string' ? enc.encode(a.dados) : a.dados, crc = crc32(dados);
    const loc = new DataView(new ArrayBuffer(30));
    loc.setUint32(0, 0x04034b50, true); loc.setUint16(4, 20, true); loc.setUint16(6, 0x0800, true); loc.setUint16(8, 0, true);
    loc.setUint16(10, 0, true); loc.setUint16(12, 0x21, true); loc.setUint32(14, crc, true); loc.setUint32(18, dados.length, true);
    loc.setUint32(22, dados.length, true); loc.setUint16(26, nome.length, true); loc.setUint16(28, 0, true);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true); cen.setUint16(10, 0, true);
    cen.setUint16(12, 0, true); cen.setUint16(14, 0x21, true); cen.setUint32(16, crc, true); cen.setUint32(20, dados.length, true); cen.setUint32(24, dados.length, true);
    cen.setUint16(28, nome.length, true); cen.setUint32(42, pos, true);
    partes.push(new Uint8Array(loc.buffer), nome, dados); central.push(new Uint8Array(cen.buffer), nome);
    pos += 30 + nome.length + dados.length;
  });
  const tamCentral = central.reduce(function (s, p) { return s + p.length; }, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamCentral, true); fim.setUint32(16, pos, true);
  const tudo = partes.concat(central, [new Uint8Array(fim.buffer)]);
  const out = new Uint8Array(tudo.reduce(function (s, p) { return s + p.length; }, 0)); let o = 0;
  tudo.forEach(function (p) { out.set(p, o); o += p.length; });
  return out;
}

function xml(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
function coluna(i) { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; }
function serial(iso) { const t = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)); return Math.round(t / 864e5) + 25569; }

// estilos: 0 normal · 1 cabeçalho · 2 dinheiro · 3 data · 4 título · 5 total (dinheiro em negrito) · 6 texto em negrito
const ESTILOS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<numFmts count="2"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00;[Red]-&quot;R$&quot; #,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/></numFmts>' +
  '<fonts count="3"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0E3B3C"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
  '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
  '<xf numFmtId="164" fontId="2" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>' +
  '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

function celula(ref, v, tipo, estilo) {
  if (v === null || v === undefined || v === '') return '';
  if (tipo === 'dinheiro' && isFinite(+v)) return '<c r="' + ref + '" s="' + (estilo === 'total' ? 5 : 2) + '"><v>' + (Math.round(+v * 100) / 100) + '</v></c>';
  if (tipo === 'numero' && isFinite(+v)) return '<c r="' + ref + '"><v>' + (+v) + '</v></c>';
  if (tipo === 'data' && /^\d{4}-\d{2}-\d{2}$/.test(String(v))) return '<c r="' + ref + '" s="3"><v>' + serial(String(v)) + '</v></c>';
  return '<c r="' + ref + '" t="inlineStr"' + (estilo === 'total' ? ' s="6"' : '') + '><is><t xml:space="preserve">' + xml(v) + '</t></is></c>';
}

function aba(a) {
  const cols = a.colunas, linhas = [];
  let r = 1;
  if (a.titulo) { linhas.push('<row r="1"><c r="A1" t="inlineStr" s="4"><is><t>' + xml(a.titulo) + '</t></is></c></row>'); r = 3; }
  const cab = r;
  linhas.push('<row r="' + r + '">' + cols.map(function (c, i) { return '<c r="' + coluna(i) + r + '" t="inlineStr" s="1"><is><t>' + xml(c.titulo) + '</t></is></c>'; }).join('') + '</row>');
  const inicio = r + 1;
  (a.linhas || []).forEach(function (l) {
    r++;
    linhas.push('<row r="' + r + '">' + cols.map(function (c, i) { return celula(coluna(i) + r, l[i], c.tipo); }).join('') + '</row>');
  });
  // total com fórmula (soma da coluna), para continuar certo se a pessoa editar
  if (a.total && (a.linhas || []).length) {
    const tots = (Array.isArray(a.total) ? a.total : [a.total]).map(function (t) { return cols.findIndex(function (c) { return c.titulo === t; }); }).filter(function (i) { return i > 0; });
    if (tots.length) {
      const fim = r; r += 2;
      linhas.push('<row r="' + r + '">' + celula('A' + r, a.totalRotulo || 'Total', 'texto', 'total') +
        tots.sort(function (x, y) { return x - y; }).map(function (i) { const col = coluna(i); return '<c r="' + col + r + '" s="5"><f>SUM(' + col + inicio + ':' + col + fim + ')</f></c>'; }).join('') + '</row>');
    }
  }
  const larg = '<cols>' + cols.map(function (c, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + (c.largura || 14) + '" customWidth="1"/>'; }).join('') + '</cols>';
  const congela = '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' + cab + '" topLeftCell="A' + (cab + 1) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>';
  const filtro = (a.linhas || []).length ? '<autoFilter ref="A' + cab + ':' + coluna(cols.length - 1) + (cab + a.linhas.length) + '"/>' : '';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    congela + larg + '<sheetData>' + linhas.join('') + '</sheetData>' + filtro + '</worksheet>';
}

export const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function planilhaXlsx(abas) {
  const nomes = abas.map(function (a, i) { return String(a.nome || 'Planilha ' + (i + 1)).replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31); });
  const arquivos = [
    { nome: '[Content_Types].xml', dados: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      abas.map(function (a, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>' },
    { nome: '_rels/.rels', dados: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { nome: 'xl/workbook.xml', dados: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      nomes.map(function (n, i) { return '<sheet name="' + xml(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets>' +
      (function () { const d = abas.map(function (a, i) { if (!(a.linhas || []).length) return ''; const cab = a.titulo ? 3 : 1; return '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">\'' + xml(nomes[i]).replace(/'/g, "''") + '\'!$A$' + cab + ':$' + coluna(a.colunas.length - 1) + '$' + (cab + a.linhas.length) + '</definedName>'; }).join(''); return d ? '<definedNames>' + d + '</definedNames>' : ''; })() +
      '</workbook>' },
    { nome: 'xl/_rels/workbook.xml.rels', dados: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      abas.map(function (a, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
      '<Relationship Id="rId' + (abas.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { nome: 'xl/styles.xml', dados: ESTILOS }
  ].concat(abas.map(function (a, i) { return { nome: 'xl/worksheets/sheet' + (i + 1) + '.xml', dados: aba(a) }; }));
  return zip(arquivos);
}
