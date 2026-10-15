import React from 'react';
import { AArrowDown, AArrowUp, RotateCcw } from 'lucide-react';
import { NcButton } from './NcWork.jsx';

/* =========================================================
   ESCALA DA INTERFACE — texto e componentes juntos
   =========================================================
   Regra do projeto (docs/regra-escala.md), apoiada na Fonte 31
   §49–51 e §104 (ampliação de texto, zoom e reflow, preferência
   do sistema) e na Fonte 18 (capacidade é altura útil).

   1. UMA preferência só: `escala`. Ela aumenta ou diminui o texto
      E os componentes na mesma proporção — botão, campo, card,
      dock, cabeçalho. Não existe "só a fonte": letra grande em
      botão pequeno corta rótulo e fura o alvo de toque.
   2. Passos fixos: 80 · 90 · 100 · 110 · 125 · 150 · 175 · 200 %.
      Nada de valor livre — passo fixo é o que dá para testar.
   3. Quem aplica é o provider de aparência, uma vez, na raiz
      (`--nc-escala` + `zoom` no <html>). Tela nenhuma muda
      `font-size`, usa `transform: scale()` ou mexe em `zoom`.
   4. É reflow, não lupa: com a escala maior, a moldura passa a
      ter menos espaço útil e se recompõe (tablet/celular) como
      no zoom do navegador. Por isso a composição mede o espaço
      dividido pela escala.
   5. A escala aplicada nunca deixa a área útil abaixo de 320 ×
      480 px (Fonte 31 §50): se o aparelho não comporta o passo
      escolhido, aplica o maior que cabe e diz isso.
   6. É da pessoa NESTE aparelho (125% no notebook não é 125% na
      TV da sala): fica guardada no navegador, não no cadastro.
   7. Não substitui o zoom do navegador nem o texto ampliado do
      sistema — soma com eles (Fonte 31 §104). O viewport nunca
      bloqueia zoom por gesto.
   8. CSS novo não usa `100vw`/`100vh`/`NNvw` de tamanho de caixa
      direto: divide por `var(--nc-escala)` (ver tokens.css), senão
      a caixa estoura quando a escala passa de 100%.
   ========================================================= */

export const ESCALAS = [0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
const CHAVE = 'rbneo_escala';
export const AREA_MINIMA = { largura: 320, altura: 480 };

export const rotuloEscala = (z) => `${Math.round(z * 100)}%`;

export function lerEscala() {
  try {
    const v = Number(localStorage.getItem(CHAVE));
    return ESCALAS.includes(v) ? v : 1;
  } catch { return 1; }
}

export function guardarEscala(z) {
  try { localStorage.setItem(CHAVE, String(z)); } catch { /* sem armazenamento: vale só nesta sessão */ }
}

/** Maior passo que cabe no aparelho sem deixar a área útil abaixo do mínimo. */
export function escalaQueCabe(escolhida) {
  if (typeof window === 'undefined') return escolhida;
  const limite = Math.min(window.innerWidth / AREA_MINIMA.largura, window.innerHeight / AREA_MINIMA.altura);
  if (escolhida <= limite) return escolhida;
  const cabem = ESCALAS.filter((z) => z <= limite && z <= escolhida);
  return cabem.length ? cabem[cabem.length - 1] : Math.min(1, escolhida);
}

/** Escala aplicada agora (lida da raiz — quem escreve é o provider). */
export function escalaAtual() {
  if (typeof document === 'undefined') return 1;
  const v = Number(document.documentElement.dataset.ncEscala);
  return v > 0 ? v : 1;
}

export function aplicarNaRaiz(z) {
  const raiz = document.documentElement;
  raiz.style.setProperty('--nc-escala', String(z));
  raiz.dataset.ncEscala = String(z);
}

export const proximaEscala = (z, passo) => {
  const i = ESCALAS.indexOf(z);
  const atual = i < 0 ? ESCALAS.indexOf(1) : i;
  return ESCALAS[Math.max(0, Math.min(ESCALAS.length - 1, atual + passo))];
};

/**
 * Controle canônico da escala: A− · valor · A+ · Padrão.
 * Recebe o retorno de `useAparencia()`. Nenhuma tela monta o
 * seu — usa este.
 */
export function NcEscala({ ap }) {
  const { escala, escalaAplicada } = ap;
  const limitada = escalaAplicada !== escala;
  return (
    <div className="nc-escala" role="group" aria-label="Tamanho do texto e dos componentes">
      <NcButton
        Icon={AArrowDown}
        aria-label="Diminuir"
        disabled={escala <= ESCALAS[0]}
        onClick={ap.diminuirEscala}
      >
        <span className="nc-rotulo-longo">Diminuir</span>
      </NcButton>
      <output className="nc-escala-valor" aria-live="polite">
        <strong>{rotuloEscala(escala)}</strong>
        <small>{limitada ? `aplicado ${rotuloEscala(escalaAplicada)} — é o que cabe nesta tela` : escala === 1 ? 'tamanho padrão' : 'só neste aparelho'}</small>
      </output>
      <NcButton
        Icon={AArrowUp}
        aria-label="Aumentar"
        disabled={escala >= ESCALAS[ESCALAS.length - 1]}
        onClick={ap.aumentarEscala}
      >
        <span className="nc-rotulo-longo">Aumentar</span>
      </NcButton>
      <NcButton variant="quiet" Icon={RotateCcw} disabled={escala === 1} onClick={ap.restaurarEscala}>
        100%
      </NcButton>
    </div>
  );
}
