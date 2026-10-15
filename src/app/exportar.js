/* Exporta linhas como CSV para o Excel em português:
   - BOM UTF-8 no começo (acentos certos ao abrir com dois cliques);
   - separador ";" (o Excel PT-BR usa a vírgula como decimal);
   - quebra de linha CRLF; aspas quando a célula tem ; " ou quebra;
   - célula que começa com = + - @ (e não é número) ganha um
     apóstrofo na frente, para o Excel não executar como fórmula. */

const PARECE_NUMERO = /^[-+]?\d[\d.,]*$/;

export function celulaCsv(v) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !PARECE_NUMERO.test(s)) s = `'${s}`;
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function montarCsv(colunas, linhas) {
  return [
    colunas.map((c) => celulaCsv(c.rotulo)).join(';'),
    ...linhas.map((l) => colunas.map((c) => celulaCsv(typeof c.valor === 'function' ? c.valor(l) : l[c.valor])).join(';')),
  ].join('\r\n');
}

export function baixarCsv(nome, colunas, linhas) {
  const blob = new Blob(['﻿', montarCsv(colunas, linhas)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = /\.csv$/i.test(nome) ? nome : `${nome}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
