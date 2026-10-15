import { CURRENT_USER } from '../dados/store.js';

/* =========================================================
   PDF NO ESTILO NEO CLASSIC — um só para o app inteiro
   =========================================================
   Todo relatório e toda impressão do AstraBytes passam por aqui,
   para sair com a mesma cara: porcelana clara, cabeçalho com a
   marca, quadro de números (até 4, como nas telas), gráfico de
   barras quando o relatório tem um, tabela em cartão com
   cabeçalho suave e linhas alternadas, e rodapé com quem gerou,
   quando e a página ("Página 2 de 5").

   O PDF é feito pelo diálogo de impressão do navegador ("Salvar
   como PDF"): texto de verdade (pesquisável, acentos certos) e
   nenhuma biblioteca pesada. Cores saem porque a página pede
   `print-color-adjust: exact`.

   Paginação: a página inteira é uma tabela cujo <thead> é o
   cabeçalho com a marca — o navegador repete esse cabeçalho no
   topo de cada folha; o <thead> de cada tabela de dados também
   se repete quando ela quebra. Linhas não se partem no meio,
   títulos não ficam órfãos no pé da folha e o quadro de números
   e o gráfico não se dividem.

   gerarPdfNeo({
     titulo, subtitulo?, filtros?,            // textos do topo
     resumo?: [{ rotulo, valor, dica? }],     // até 4 números
     grafico?: { titulo, rotulos, valores },  // barras (ou uma lista deles)
     secoes?: [{ titulo?, texto?, colunas, linhas, grafico? }],
     colunas?, linhas?,                       // atalho: uma tabela só
     paisagem?: boolean,                      // padrão: automático (> 6 colunas)
     nota?: string,                           // texto do pé da última folha
     arquivo?: string,                        // nome sugerido ao salvar (vira o <title>)
   }) → true se abriu a janela
   ========================================================= */

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function valorDaCelula(col, r) {
  const v = typeof col.valor === 'function' ? col.valor(r) : r[col.valor];
  return v == null ? '' : String(v);
}

const pareceNumero = (s) => /^[-+]?(R\$\s?)?[\d.,]+(\s?%|\s?h|\s?min|\s?s|\s?dias?)?$/.test(String(s).trim()) && /\d/.test(s);

function tabela({ colunas, linhas }) {
  if (!linhas.length) return '<p class="vazio">Nada neste período.</p>';
  const celulas = linhas.map((r) => colunas.map((c) => valorDaCelula(c, r)));
  // Coluna numérica (todas as células com número) alinha à direita.
  const direita = colunas.map((c, i) => c.alinhar === 'direita' || (c.alinhar !== 'esquerda' && celulas.every((l) => !l[i] || pareceNumero(l[i]))));
  return `<table class="dados"><thead><tr>${colunas.map((c, i) => `<th${direita[i] ? ' class="num"' : ''}>${esc(c.rotulo)}</th>`).join('')}</tr></thead>
<tbody>${celulas.map((l) => `<tr>${l.map((v, i) => `<td${direita[i] ? ' class="num"' : ''}>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

const numeroBR = (v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const cortar = (t, n) => { const s = String(t ?? ''); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

/** Gráfico de barras horizontais em SVG — desenhado aqui, sem biblioteca. */
export function graficoSvg(g) {
  if (!g || !Array.isArray(g.rotulos) || !Array.isArray(g.valores)) return '';
  const pares = g.rotulos.map((r, i) => [r, Number(g.valores[i]) || 0]).filter(([, v]) => v > 0).slice(0, 14);
  if (!pares.length) return '';
  const L = 720; const ROT = 210; const VAL = 64; const H = 24; const GAP = 8; const TOP = 4;
  const util = L - ROT - VAL - 12;
  const max = Math.max(...pares.map(([, v]) => v), 1);
  const alto = TOP + pares.length * (H + GAP);
  const barras = pares.map(([rot, v], i) => {
    const y = TOP + i * (H + GAP);
    const w = Math.max(4, Math.round((v / max) * util));
    return `<text class="g-rot" x="${ROT - 10}" y="${y + H / 2 + 4}" text-anchor="end">${esc(cortar(rot, 32))}</text>
<rect x="${ROT}" y="${y}" width="${util}" height="${H}" rx="${H / 2}" fill="#edf3f9"/>
<rect x="${ROT}" y="${y}" width="${w}" height="${H}" rx="${H / 2}" fill="url(#gBarra)"/>
<rect x="${ROT + 2}" y="${y + 2}" width="${Math.max(0, w - 4)}" height="${H / 2 - 2}" rx="${H / 4}" fill="#ffffff" opacity=".28"/>
<text class="g-val" x="${ROT + util + 10}" y="${y + H / 2 + 4}">${esc(numeroBR(v))}</text>`;
  }).join('');
  return `<section class="secao grafico">${g.titulo ? `<h2>${esc(g.titulo)}</h2>` : ''}
<svg viewBox="0 0 ${L} ${alto}" width="100%" role="img" aria-label="${esc(g.titulo || 'Gráfico')}" xmlns="http://www.w3.org/2000/svg">
<defs><linearGradient id="gBarra" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fb3ea"/><stop offset="1" stop-color="#1679bd"/></linearGradient></defs>
${barras}</svg></section>`;
}

const CSS = `
@page { size: A4 PAGINA; margin: 10mm 11mm 14mm;
  @bottom-left { content: "RODAPE"; font: 8.5px Inter, system-ui, sans-serif; color: #6b7f94; }
  @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 8.5px Inter, system-ui, sans-serif; color: #6b7f94; } }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; background: #f3f7fb; color: #1d3247; font: 11px/1.45 Inter, "Segoe UI", system-ui, sans-serif; }
table.pagina { width: 100%; border-collapse: collapse; }
table.pagina > thead { display: table-header-group; }
table.pagina > thead > tr > td, table.pagina > tbody > tr > td { padding: 0; }
table.pagina > thead > tr > td { padding-bottom: 10px; }
.topo { display: flex; align-items: center; gap: 14px; padding: 12px 16px; border-radius: 18px;
  background: linear-gradient(180deg, #ffffff, #eef4fa); border: 1px solid #d9e4ef;
  box-shadow: inset 0 1px 0 #fff, 0 6px 16px rgba(20, 50, 80, .08); }
.topo img { width: 40px; height: 40px; object-fit: contain; }
.marca { display: grid; line-height: 1.1; }
.marca strong { font-size: 15px; letter-spacing: -.02em; }
.marca small { font-size: 9px; color: #6b7f94; }
.titulo { margin-left: auto; text-align: right; display: grid; gap: 2px; }
.titulo h1 { margin: 0; font-size: 17px; font-weight: 700; letter-spacing: -.02em; color: #12304b; }
.titulo span { font-size: 10px; color: #4f6680; }
.filtros { margin: 0 4px 0; font-size: 10px; color: #4f6680; }
.resumo { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 10px; margin: 12px 0 4px; break-inside: avoid; }
.num-card { padding: 10px 12px; border-radius: 14px; background: #fff; border: 1px solid #dbe6f0;
  box-shadow: inset 0 1px 0 #fff, 0 3px 8px rgba(20, 50, 80, .06); }
.num-card span { display: block; font-size: 9px; color: #5b7189; text-transform: uppercase; letter-spacing: .04em; }
.num-card strong { display: block; font-size: 17px; color: #0b6fb3; margin-top: 2px; overflow-wrap: anywhere; }
.num-card small { display: block; font-size: 9px; color: #6b7f94; }
.secao { margin-top: 12px; padding: 12px; border-radius: 16px; background: #fff; border: 1px solid #dbe6f0;
  box-shadow: inset 0 1px 0 #fff, 0 4px 12px rgba(20, 50, 80, .06);
  -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.secao.grafico { break-inside: avoid; }
.secao h2 { margin: 0 0 8px 2px; font-size: 12px; color: #12304b; break-after: avoid; }
.secao p.texto { margin: 0 0 8px 2px; color: #4f6680; white-space: pre-wrap; }
.g-rot { font: 10px Inter, system-ui, sans-serif; fill: #35536f; }
.g-val { font: 600 10px Inter, system-ui, sans-serif; fill: #12304b; }
table.dados { width: 100%; border-collapse: separate; border-spacing: 0; }
table.dados thead { display: table-header-group; }
table.dados th { text-align: left; font-size: 8.5px; text-transform: uppercase; letter-spacing: .04em; color: #35536f;
  background: #e8f1fa; padding: 6px 7px; border-bottom: 1px solid #cfdeec; }
table.dados th:first-child { border-top-left-radius: 10px; } table.dados th:last-child { border-top-right-radius: 10px; }
table.dados td { padding: 5px 7px; border-bottom: 1px solid #edf2f7; vertical-align: top; overflow-wrap: anywhere; }
table.dados tbody tr:nth-child(even) td { background: #f7fafd; }
table.dados tr { break-inside: avoid; page-break-inside: avoid; }
.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.vazio { margin: 6px 2px; color: #6b7f94; }
.pe { margin: 12px 4px 0; font-size: 9px; color: #6b7f94; break-inside: avoid; }
@media screen { body { padding: 16px; } table.pagina { max-width: 1100px; margin: 0 auto; } }
`;

export function gerarPdfNeo({ titulo, arquivo = '', subtitulo = '', filtros = '', resumo = [], grafico, secoes, colunas, linhas, paisagem, nota = '' }) {
  const lista = secoes || [{ colunas, linhas }];
  const maxCols = Math.max(...lista.map((s) => (s.colunas || []).length), 0);
  const deitado = paisagem ?? maxCols > 6;
  const quando = new Date().toLocaleString('pt-BR');
  // Vai dentro de uma string CSS (content: "…"): sem aspas, barra ou < >.
  const rodape = `AstraBytes · ${titulo} · gerado em ${quando} por ${CURRENT_USER.nome}`.replace(/["\\]/g, "'").replace(/[<>]/g, '').replace(/\n/g, ' ');
  const logo = new URL('./icones/logo.png', window.location.href).href;
  const nums = (resumo || []).slice(0, 4);
  const graficos = [].concat(grafico || []).filter(Boolean);
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(arquivo || `${titulo} — AstraBytes`)}</title>
<style>${CSS.replace('PAGINA', deitado ? 'landscape' : 'portrait').replace('RODAPE', () => rodape)}</style></head><body>
<table class="pagina"><thead><tr><td>
<header class="topo"><img src="${logo}" alt=""><div class="marca"><strong>AstraBytes</strong><small>Command Center</small></div>
<div class="titulo"><h1>${esc(titulo)}</h1>${subtitulo ? `<span>${esc(subtitulo)}</span>` : ''}</div></header>
</td></tr></thead><tbody><tr><td>
${filtros ? `<p class="filtros">${esc(filtros)}</p>` : ''}
${nums.length ? `<section class="resumo" style="--n:${nums.length}">${nums.map((n) => `<div class="num-card"><span>${esc(n.rotulo)}</span><strong>${esc(n.valor)}</strong>${n.dica ? `<small>${esc(n.dica)}</small>` : ''}</div>`).join('')}</section>` : ''}
${graficos.map(graficoSvg).join('')}
${lista.map((s) => `${s.grafico ? graficoSvg(s.grafico) : ''}<section class="secao">${s.titulo ? `<h2>${esc(s.titulo)}</h2>` : ''}${s.texto ? `<p class="texto">${esc(s.texto)}</p>` : ''}${s.colunas ? tabela({ colunas: s.colunas, linhas: s.linhas || [] }) : ''}</section>`).join('')}
<p class="pe">${nota ? `${esc(nota)}<br>` : ''}${esc(`Gerado em ${quando} por ${CURRENT_USER.nome}.`)}</p>
</td></tr></tbody></table>
</body></html>`;
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  // Espera a marca carregar antes de abrir o diálogo (senão sai sem logo).
  let foi = false;
  const imprimir = () => { if (foi) return; foi = true; try { w.focus(); w.print(); } catch { /* janela fechada */ } };
  const img = w.document.querySelector('img');
  if (img && !img.complete) { img.onload = imprimir; img.onerror = imprimir; setTimeout(imprimir, 1500); } else setTimeout(imprimir, 150);
  return true;
}
