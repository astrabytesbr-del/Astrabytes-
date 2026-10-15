import './mobile.css';
import { escalaAtual } from './escala.jsx';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

/* =========================================================
   COMPOSIÇÃO DO SHELL — o que a tela precisa saber (Fonte 38)
   =========================================================
   Um shell só. Em espaço compacto (celular, tablet em pé) a
   moldura muda de forma, e as peças canônicas se recompõem
   sozinhas — nenhuma tela precisa saber em que aparelho está:

     NcDock   → contexto sobe para o cabeçalho; a ação vira o
                botão flutuante acima da navegação inferior;
     NcSplit  → no celular, lista e detalhe viram duas "páginas"
                (abrir um item empurra o detalhe; Voltar — o do
                cabeçalho, o do Android ou o gesto — volta à lista);
                no tablet ficam lado a lado;
     MenuStage→ a grade 4×3 com setas vira a grade de ícones
                rolável, todas as páginas juntas.

   A decisão é por capacidade (largura e altura reais), nunca
   por user agent.
   ========================================================= */

const Ctx = createContext({ compacta: false, estreita: false, publicarDock: () => {}, empilharVoltar: () => () => {} });

export const useComposicao = () => useContext(Ctx);

function medir() {
  if (typeof window === 'undefined') return { compacta: false, estreita: false, baixa: false };
  // Com a escala maior a moldura tem menos espaço útil (reflow, não lupa).
  const z = escalaAtual();
  const w = window.innerWidth / z;
  const h = window.innerHeight / z;
  // Compacta: celular, tablet em pé e celular deitado (pouca altura).
  // Ampliado (escala > 100%) e a moldura de mesa não cabe na altura
  // (ela pede 680 px úteis): recompõe em vez de cortar (Fonte 31 §49).
  const compacta = (w <= 1024 && (w < h || w <= 900 || h <= 560)) || (z > 1 && (h < 680 || w < 1100));
  // Celular deitado: pouca altura manda mais que a largura.
  const baixa = compacta && h < 500;
  return { compacta, estreita: compacta && (w < 700 || baixa), baixa };
}

export function useMedidaDoShell() {
  const [m, setM] = useState(medir);
  useEffect(() => {
    const ouvir = () => setM((atual) => { const n = medir(); return n.compacta === atual.compacta && n.estreita === atual.estreita && n.baixa === atual.baixa ? atual : n; });
    window.addEventListener('resize', ouvir);
    window.addEventListener('orientationchange', ouvir);
    ouvir(); // a escala pode ter sido aplicada antes deste ouvinte existir
    return () => { window.removeEventListener('resize', ouvir); window.removeEventListener('orientationchange', ouvir); };
  }, []);
  return m;
}

/**
 * Provider do shell. Guarda:
 * - o dock publicado pela tela (contexto vai para o cabeçalho,
 *   ação vira o botão flutuante);
 * - a pilha de "voltar" interna (detalhe aberto, folha aberta):
 *   o botão Voltar do cabeçalho e o Voltar do sistema consomem
 *   essa pilha antes de mudar de rota.
 */
export function NcComposicaoProvider({ medida, children }) {
  const [dock, setDock] = useState(null);
  const pilha = useRef([]);
  /* Fechar uma camada por dentro tira a entrada dela do histórico,
     mas NÃO na hora: a remoção espera o fim do tique. Se no mesmo
     tique outra camada abrir (React StrictMode em desenvolvimento
     monta → desmonta → monta; ou um modal que troca por outro), ela
     REAPROVEITA a entrada em vez de empilhar outra.

     Por que: history.back() é assíncrono e o alvo é calculado na
     hora da chamada. Voltar e empilhar no mesmo tique deixava o
     histórico um passo atrás — o popstate atrasado fechava o modal
     novo (o modal "piscava" e sumia) e o próximo Voltar saía da
     tela. `voltasNossas` faz o popstate que NÓS pedimos não fechar
     ninguém. */
  const voltasNossas = useRef(0);
  const aRemover = useRef({ n: 0, hash: '', timer: null });

  const publicarDock = useCallback((d) => setDock(d), []);

  /* Cada camada interna empurra uma entrada no histórico. Assim
     o Voltar do Android, o gesto do iOS e o botão do cabeçalho
     fazem a mesma coisa: fecham a camada de cima. */
  const empilharVoltar = useCallback((fechar) => {
    const item = { fechar, vivo: true, hash: window.location.hash };
    pilha.current.push(item);
    const r = aRemover.current;
    if (r.n > 0 && r.hash === window.location.hash) {
      r.n -= 1;                                  // reaproveita a entrada que ia sair
      if (!r.n) { clearTimeout(r.timer); r.timer = null; }
    } else {
      try { window.history.pushState({ ncCamada: pilha.current.length }, ''); } catch { /* sem history */ }
    }
    return () => {
      if (!item.vivo) return;
      item.vivo = false;
      pilha.current = pilha.current.filter((x) => x !== item);
      // Fechada por dentro (não pelo Voltar): tira a entrada do histórico
      // também — mas só se ainda estamos na mesma rota. Se a camada sumiu
      // porque a pessoa foi para outra tela, voltar desfaria essa ida.
      if (window.location.hash !== item.hash) return;
      const rem = aRemover.current;
      if (rem.n && rem.hash !== item.hash) rem.n = 0;
      rem.n += 1;
      rem.hash = item.hash;
      if (!rem.timer) {
        rem.timer = setTimeout(() => {
          const k = rem.n;
          rem.n = 0; rem.timer = null;
          if (!k || window.location.hash !== rem.hash) return;
          voltasNossas.current += 1;
          try { window.history.go(-k); } catch { voltasNossas.current -= 1; }
        }, 0);
      }
    };
  }, []);

  useEffect(() => {
    const aoVoltar = () => {
      if (voltasNossas.current > 0) { voltasNossas.current -= 1; return; }
      const topo = pilha.current.pop();
      if (topo && topo.vivo) { topo.vivo = false; topo.fechar(); }
    };
    window.addEventListener('popstate', aoVoltar);
    return () => window.removeEventListener('popstate', aoVoltar);
  }, []);

  const temCamada = useCallback(() => pilha.current.some((x) => x.vivo), []);
  const voltarCamada = useCallback(() => {
    if (!temCamada()) return false;
    try { window.history.back(); } catch { /* sem history */ }
    return true;
  }, [temCamada]);

  const valor = useMemo(() => ({
    ...medida, dock, publicarDock, empilharVoltar, voltarCamada, temCamada,
  }), [medida, dock, publicarDock, empilharVoltar, voltarCamada, temCamada]);

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

/** Enquanto `ativo`, a camada responde ao Voltar chamando `fechar`. */
export function useCamadaVoltar(ativo, fechar) {
  const { empilharVoltar } = useComposicao();
  const ref = useRef(fechar);
  ref.current = fechar;
  useEffect(() => {
    if (!ativo) return undefined;
    return empilharVoltar(() => ref.current());
  }, [ativo, empilharVoltar]);
}
