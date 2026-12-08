import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { ArrowRightLeft, ArrowRight, Check } from 'lucide-react';
import { NcModal, NcList, NcRow, NcTag } from './NcWork.jsx';
import './quadro-movel.css';
import { qtd } from '../dados/texto.js';

/* =========================================================
   QUADRO NO CELULAR — uma etapa por vez (Fonte 18 §53, Fonte 29)
   =========================================================
   No celular o kanban de colunas vira:

   • abas de etapa com contador (e "cheia" / atrasadas à vista);
   • uma página por etapa, lado a lado: deslizar a lista troca de
     etapa (rolagem nativa com encaixe), tocar na aba também;
   • cards na largura toda, baixos, com o botão "Mover" — arrastar
     não existe no toque, e gesto sozinho não é acessível;
   • segurar o card abre o mesmo "Mover para…".

   É a "alternativa por lista" que a Fonte 18 §53 pede para o
   kanban. As regras (limite de WIP, histórico, deploy) continuam
   na tela: este componente só desenha e avisa a intenção.
   ========================================================= */

/* Mouse (computador com janela estreita, ou modo celular do
   navegador): arrastar o card até a ABA da etapa move; arrastar o
   fundo da lista desliza de etapa. No toque, nada disso: deslizar
   é nativo e mover é pelo botão / segurar. */
const ArrastoCtx = createContext(null);
const ponteiroFino = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches;

/**
 * etapas: [{ id, nome, total, wip, alerta }]
 * onSoltar(itemId, etapaId) — opcional: habilita arrastar card até a aba (mouse)  (alerta = nº de atrasadas)
 * atual: id da etapa visível · onTrocar(id)
 * renderEtapa(etapa) → conteúdo da página (lista de NcCartaoMovel ou NcEmpty)
 */
export function NcQuadroMovel({ etapas, atual, onTrocar, renderEtapa, rotulo = 'Etapas do quadro', onSoltar }) {
  const paginas = useRef(null);
  const abas = useRef(null);
  const idx = Math.max(0, etapas.findIndex((e) => e.id === atual));
  const rolandoPorCodigo = useRef(false);
  const [arrastando, setArrastando] = useState(null); // id do card arrastado (mouse)
  const [abaAlvo, setAbaAlvo] = useState(null);
  const puxar = useRef(null); // arrastar o fundo da lista com o mouse

  function puxarInicio(e) {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('button, a, input, [draggable="true"]')) return;
    const el = paginas.current;
    puxar.current = { x: e.clientX, left: el.scrollLeft, moveu: false };
    el.setPointerCapture?.(e.pointerId);
  }
  function puxarMove(e) {
    const p = puxar.current;
    if (!p) return;
    const dx = e.clientX - p.x;
    if (!p.moveu && Math.abs(dx) < 6) return;
    p.moveu = true;
    paginas.current.classList.add('puxando');
    paginas.current.scrollLeft = p.left - dx;
  }
  function puxarFim() {
    const p = puxar.current;
    puxar.current = null;
    const el = paginas.current;
    if (!p || !el) return;
    el.classList.remove('puxando');
    if (!p.moveu) return;
    const i = Math.max(0, Math.min(etapas.length - 1, Math.round(el.scrollLeft / el.clientWidth)));
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
    if (etapas[i] && etapas[i].id !== atual) onTrocar(etapas[i].id);
  }

  // Aba escolhida → a página vai até ela (e a aba aparece inteira).
  useEffect(() => {
    const el = paginas.current;
    if (el) {
      const alvo = idx * el.clientWidth;
      if (Math.abs(el.scrollLeft - alvo) > 4) {
        rolandoPorCodigo.current = true;
        el.scrollTo({ left: alvo, behavior: 'smooth' });
        setTimeout(() => { rolandoPorCodigo.current = false; }, 450);
      }
    }
    abas.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [idx]);

  // Deslizou a lista → a aba acompanha quando a rolagem assenta.
  useEffect(() => {
    const el = paginas.current;
    if (!el) return undefined;
    let t = null;
    const aoRolar = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        if (rolandoPorCodigo.current || !el.clientWidth) return;
        const i = Math.round(el.scrollLeft / el.clientWidth);
        if (etapas[i] && etapas[i].id !== atual) onTrocar(etapas[i].id);
      }, 90);
    };
    el.addEventListener('scroll', aoRolar, { passive: true });
    return () => { el.removeEventListener('scroll', aoRolar); clearTimeout(t); };
  }, [etapas, atual, onTrocar]);

  function teclado(e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const prox = etapas[idx + (e.key === 'ArrowRight' ? 1 : -1)];
    if (prox) {
      onTrocar(prox.id);
      requestAnimationFrame(() => abas.current?.querySelector('[aria-selected="true"]')?.focus());
    }
  }

  return (
    <ArrastoCtx.Provider value={onSoltar && ponteiroFino() ? { arrastando, setArrastando } : null}>
    <div className={`nc-qm${arrastando ? ' arrastando' : ''}`}>
      <div className="nc-qm-abas" role="tablist" aria-label={rotulo} ref={abas} onKeyDown={teclado}>
        {etapas.map((e) => {
          const cheia = e.wip > 0 && e.total >= e.wip;
          const sel = e.id === atual;
          return (
            <button
              key={e.id}
              type="button"
              role="tab"
              id={`qm-aba-${e.id}`}
              aria-selected={sel}
              aria-controls={`qm-pag-${e.id}`}
              tabIndex={sel ? 0 : -1}
              className={`nc-qm-aba${cheia ? ' cheia' : ''}${abaAlvo === e.id ? ' alvo' : ''}`}
              onClick={() => onTrocar(e.id)}
              onDragOver={arrastando ? (ev) => { ev.preventDefault(); if (abaAlvo !== e.id) setAbaAlvo(e.id); } : undefined}
              onDragLeave={arrastando ? () => setAbaAlvo(null) : undefined}
              onDrop={arrastando ? (ev) => {
                ev.preventDefault();
                const id = arrastando;
                setArrastando(null); setAbaAlvo(null);
                if (e.id !== atual) onSoltar(id, e.id);
              } : undefined}
            >
              <span>{e.nome}</span>
              <span className="nc-qm-conta">{e.wip ? `${e.total}/${e.wip}` : e.total}</span>
              {e.alerta > 0 && <span className="nc-qm-alerta" aria-label={`${e.alerta} ${qtd(e.alerta, 'atrasada', 'atrasadas')}`} />}
            </button>
          );
        })}
      </div>
      <div
        className="nc-qm-paginas"
        ref={paginas}
        onPointerDown={puxarInicio}
        onPointerMove={puxarMove}
        onPointerUp={puxarFim}
        onPointerCancel={puxarFim}
      >
        {etapas.map((e) => (
          <section
            key={e.id}
            id={`qm-pag-${e.id}`}
            role="tabpanel"
            aria-labelledby={`qm-aba-${e.id}`}
            className="nc-qm-pagina"
            // Página fora da tela não recebe Tab.
            inert={e.id !== atual}
          >
            {renderEtapa(e)}
          </section>
        ))}
      </div>
    </div>
    </ArrastoCtx.Provider>
  );
}

/**
 * Card do quadro no celular.
 * titulo · meta (nós: tags curtas) · lado (avatares) · rodape (código, prazo)
 * onAbrir · onMover (botão e "segurar") · moverRotulo (aria)
 */
export function NcCartaoMovel({ id, titulo, meta, lado, rodape, onAbrir, onMover, moverRotulo, selecionado }) {
  const arrasto = useContext(ArrastoCtx);
  const segurar = useRef(null);
  const segurou = useRef(false);

  const comecar = (e) => {
    if (e.pointerType === 'mouse' || !onMover) return;
    segurou.current = false;
    const x = e.clientX; const y = e.clientY;
    segurar.current = { x, y, t: setTimeout(() => { segurou.current = true; navigator.vibrate?.(12); onMover(); }, 520) };
  };
  const mexer = (e) => {
    const s = segurar.current;
    if (s && (Math.abs(e.clientX - s.x) > 8 || Math.abs(e.clientY - s.y) > 8)) { clearTimeout(s.t); segurar.current = null; }
  };
  const soltar = () => { if (segurar.current) clearTimeout(segurar.current.t); segurar.current = null; };

  return (
    <div
      className={`nc-qm-card${selecionado ? ' selecionado' : ''}${arrasto?.arrastando === id ? ' arrastado' : ''}`}
      draggable={arrasto && id ? 'true' : undefined}
      onDragStart={arrasto && id ? (e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id); arrasto.setArrastando(id); } : undefined}
      onDragEnd={arrasto && id ? () => arrasto.setArrastando(null) : undefined}
    >
      <button
        type="button"
        className="nc-qm-card-abrir"
        onClick={() => { if (segurou.current) { segurou.current = false; return; } onAbrir(); }}
        onPointerDown={comecar}
        onPointerMove={mexer}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        onContextMenu={(e) => { if (onMover) e.preventDefault(); }}
      >
        <span className="nc-qm-card-titulo">{titulo}</span>
        {meta && <span className="nc-qm-card-meta">{meta}</span>}
        <span className="nc-qm-card-rodape">{rodape}{lado && <span className="nc-qm-card-lado">{lado}</span>}</span>
      </button>
      {onMover && (
        <button type="button" className="nc-btn icon sm quiet nc-qm-card-mover" aria-label={moverRotulo} onClick={onMover}>
          <ArrowRightLeft strokeWidth={1.9} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/**
 * "Mover para…" — folha de baixo com as etapas.
 * A próxima etapa vem primeiro (é o movimento mais comum).
 * Etapa cheia aparece, desabilitada, dizendo por quê.
 */
export function NcMoverPara({ titulo, etapas, atual, onEscolher, onClose }) {
  const i = etapas.findIndex((e) => e.id === atual);
  const proxima = etapas[i + 1];
  const cheia = (e) => e.wip > 0 && e.total >= e.wip;
  return (
    <NcModal title={`Mover ${titulo}`} description="Para qual etapa?" fecharLabel="Cancelar" onClose={onClose}>
      <NcList>
        {proxima && (
          <NcRow onClick={cheia(proxima) ? undefined : () => onEscolher(proxima.id)} disabled={cheia(proxima)}>
            <span className="nc-row-lead"><ArrowRight strokeWidth={1.9} className="nc-icon blue" aria-hidden="true" /></span>
            <span className="nc-row-main"><strong>Avançar para {proxima.nome}</strong><small>{cheia(proxima) ? `Cheia: ${proxima.total} de ${proxima.wip}` : 'A próxima etapa'}</small></span>
          </NcRow>
        )}
        {etapas.filter((e) => e.id !== proxima?.id).map((e) => (
          <NcRow
            key={e.id}
            onClick={e.id === atual || cheia(e) ? undefined : () => onEscolher(e.id)}
            statica={e.id === atual}
            disabled={e.id !== atual && cheia(e)}
          >
            <span className="nc-row-main"><strong>{e.nome}</strong><small>{e.wip ? `${e.total} de ${e.wip}` : `${e.total} aqui`}</small></span>
            <span className="nc-row-side">
              {e.id === atual && <NcTag tone="blue"><Check strokeWidth={2.2} aria-hidden="true" /> Está aqui</NcTag>}
              {e.id !== atual && cheia(e) && <NcTag tone="orange">Cheia</NcTag>}
            </span>
          </NcRow>
        ))}
      </NcList>
    </NcModal>
  );
}
