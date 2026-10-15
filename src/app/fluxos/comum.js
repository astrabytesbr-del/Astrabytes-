import { brl } from '../../neo';
import { lerDecimal, validarData } from '../../neo/mascaras.js';
import { lerBR } from '../../dados/datas.js';

/* Pequenas peças comuns às definições de fluxo guiado. */

/** "1.234,56" (máscara) → número, ou 0. */
export const valorDe = (texto) => lerDecimal(texto) || 0;

/** Número → "R$ 1.234,56". */
export const reais = (n) => `R$ ${brl(Number(n) || 0)}`;

/** Divide um total em n parcelas que somam exatamente o total (centavo de sobra na última). */
export function dividir(total, n) {
  const qtd = Math.max(1, Math.round(Number(n) || 1));
  const centavos = Math.round((Number(total) || 0) * 100);
  const base = Math.floor(centavos / qtd);
  return Array.from({ length: qtd }, (_, i) => (i === qtd - 1 ? centavos - base * (qtd - 1) : base) / 100);
}

/** Erro de data obrigatória (vazia ou inválida). */
export function erroData(v, rotulo = 'a data', politica = 'any') {
  if (!v) return `Diga ${rotulo}.`;
  return validarData(v, politica);
}

/** fim < início? */
export const antesDe = (fim, inicio) => Boolean(lerBR(fim) && lerBR(inicio) && lerBR(fim) < lerBR(inicio));

/** Nome de uma opção { value, label } pelo valor. */
export const rotuloDe = (opcoes, valor) => opcoes.find((o) => o.value === valor)?.label || '';
