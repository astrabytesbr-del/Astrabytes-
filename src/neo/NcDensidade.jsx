import React, { useEffect, useRef, useState, useCallback } from 'react';
import './campos.css';

/* =========================================================
   DENSIDADE, VIEWPORT, SCROLL E VIRTUALIZAÇÃO — Fonte 18
   =========================================================

   Três ideias que costumam ser confundidas:

   1. DENSIDADE é variante de componente, não CSS de tela.
      Compacto controlado reduz padding secundário, gaps e
      descrições redundantes. NÃO reduz alvo de toque abaixo de
      44 px, corpo legível, contraste, foco, rótulo essencial
      nem o espaço do erro (seção 14).

   2. CAPACIDADE é altura útil, não breakpoint horizontal.
      colunas × linhas calculados sobre a região que sobra
      depois de cabeçalho, contexto, dock e margens (seção 12).

   3. SCROLL é decisão, não consequência de overflow.
      Uma tela tem no máximo UMA região vertical rolável
      principal, e nunca é o documento que rola para alcançar
      a ação principal (seções 16 a 19).
   ========================================================= */

/**
 * Escopo de densidade.
 *
 * Envolve uma lista, tabela ou painel e troca a variante das
 * peças que estão dentro. A tela decide QUANDO usar; o quanto
 * cada peça encolhe está em `campos.css`, junto com o piso de
 * 44 px que nenhum modo pode furar.
 */
export function NcDensidade({ modo = 'confortavel', children }) {
  return (
    <div className={modo === 'compacto' ? 'nc-densidade compacto' : 'nc-densidade'} data-densidade={modo}>
      {children}
    </div>
  );
}

/**
 * Altura útil da região principal (seções 7, 10 e 12).
 *
 * Mede de verdade: viewport dinâmica menos cabeçalho, contexto,
 * dock e margens. É o número que decide capacidade — supor
 * "cabem 12" sem medir é como a grade quebra em notebook.
 */
export function useAlturaUtil() {
  const [medida, setMedida] = useState({ viewport: 0, cabecalho: 0, contexto: 0, dock: 0, util: 0 });

  const medir = useCallback(() => {
    const alturaDe = (sel) => {
      const el = document.querySelector(sel);
      return el ? Math.round(el.getBoundingClientRect().height) : 0;
    };
    const viewport = Math.round(window.innerHeight);
    const cabecalho = alturaDe('.neo-topbar') || alturaDe('header');
    const dock = alturaDe('.nc-dock') || alturaDe('.menu-dock');
    const contexto = alturaDe('.nc-screen-title');
    const margens = 96; // as margens e gaps da moldura, já reservados
    setMedida({
      viewport,
      cabecalho,
      contexto,
      dock,
      util: Math.max(0, viewport - cabecalho - contexto - dock - margens),
    });
  }, []);

  useEffect(() => {
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, [medir]);

  return { ...medida, remedir: medir };
}

/**
 * Capacidade da grade (seção 12).
 *
 * O cálculo vem primeiro; o limite semântico vem depois. Se
 * doze couberem matematicamente mas produzirem excesso
 * cognitivo, usa-se menos e pagina.
 */
export function capacidadeDaGrade({ largura, altura, itemLargura, itemAltura, gap = 24, teto = 12 }) {
  const colunas = Math.max(1, Math.floor((largura + gap) / (itemLargura + gap)));
  const linhas = Math.max(1, Math.floor((altura + gap) / (itemAltura + gap)));
  const bruta = colunas * linhas;
  return { colunas, linhas, bruta, aplicada: Math.min(bruta, teto) };
}

/**
 * Lista virtualizada (seções 48 e 49).
 *
 * Renderiza só o que está visível mais um overscan pequeno.
 * Chaves estáveis, altura estimada constante, sem salto de
 * posição, e a quantidade total é anunciada — porque o que
 * está fora do DOM não é encontrado pela busca do navegador.
 *
 * Não virtualizar tabela de quinze linhas por moda: o custo de
 * manutenção é real e o ganho, nenhum.
 */
export function NcVirtual({ itens, altura = 360, alturaItem = 56, overscan = 4, render, rotulo = 'itens' }) {
  const caixa = useRef(null);
  const [topo, setTopo] = useState(0);

  const total = itens.length;
  const primeiro = Math.max(0, Math.floor(topo / alturaItem) - overscan);
  const visiveis = Math.ceil(altura / alturaItem) + overscan * 2;
  const ultimo = Math.min(total, primeiro + visiveis);
  const fatia = itens.slice(primeiro, ultimo);

  return (
    <>
      <div
        className="nc-virtual"
        ref={caixa}
        style={{ height: altura }}
        onScroll={(e) => setTopo(e.currentTarget.scrollTop)}
        tabIndex={0}
        role="region"
        aria-label={`${total} ${rotulo}, lista rolável`}
      >
        <div style={{ height: total * alturaItem, position: 'relative' }}>
          <div style={{ transform: `translateY(${primeiro * alturaItem}px)` }}>
            {fatia.map((item, i) => (
              <div key={item.id} style={{ height: alturaItem }} className="nc-virtual-item">
                {render(item, primeiro + i)}
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="nc-virtual-status" aria-live="polite">
        Mostrando {primeiro + 1}–{ultimo} de {total.toLocaleString('pt-BR')} {rotulo} · {fatia.length} nós no DOM
      </p>
    </>
  );
}

/**
 * Core Web Vitals medidos nesta sessão (seção 71).
 *
 * Metas no percentil 75: LCP ≤ 2,5 s · INP ≤ 200 ms · CLS ≤ 0,1.
 * Aqui é uma amostra de uma visita só — serve para mostrar o
 * contrato, não para substituir medição de campo segmentada por
 * rota, dispositivo, rede e versão.
 */
export function useVitals() {
  const [vitals, setVitals] = useState({ lcp: null, cls: 0, inp: null });

  useEffect(() => {
    if (typeof PerformanceObserver === 'undefined') return undefined;
    const obs = [];
    const observar = (tipo, fn, extra = {}) => {
      try {
        const o = new PerformanceObserver(fn);
        o.observe({ type: tipo, buffered: true, ...extra });
        obs.push(o);
      } catch { /* navegador sem suporte: a tela mostra “—”, não quebra */ }
    };

    observar('largest-contentful-paint', (l) => {
      const e = l.getEntries().at(-1);
      if (e) setVitals((v) => ({ ...v, lcp: Math.round(e.startTime) }));
    });
    observar('layout-shift', (l) => {
      let soma = 0;
      l.getEntries().forEach((e) => { if (!e.hadRecentInput) soma += e.value; });
      if (soma) setVitals((v) => ({ ...v, cls: +(v.cls + soma).toFixed(3) }));
    });
    observar('event', (l) => {
      const pior = l.getEntries().reduce((m, e) => Math.max(m, e.duration), 0);
      if (pior) setVitals((v) => ({ ...v, inp: Math.max(v.inp || 0, Math.round(pior)) }));
    }, { durationThreshold: 16 });

    return () => obs.forEach((o) => o.disconnect());
  }, []);

  return vitals;
}
