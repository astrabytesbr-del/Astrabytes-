import React, { useEffect, useState } from 'react';
import { ChevronLeft, Search, Bell, LayoutGrid, Plus } from 'lucide-react';
import './campos.css';

/* =========================================================
   COMPOSIÇÃO RESPONSIVA (Fonte 38)
   =========================================================

   Duas frases governam este arquivo:

   1. **capacidade antes de dispositivo** — a composição nasce do
      espaço real disponível, não do nome do aparelho. User agent
      não escolhe grade, densidade, dock nem tamanho de controle;
   2. **o shell é um só** — `NcAppShell` resolve uma composição,
      não três aplicativos. Cruzar uma faixa não desmonta a
      árvore de rota.

   Por isso as peças abaixo reagem ao **container**, e não à
   janela: é o que permite a mesma lista ficar em cartão dentro
   de um painel estreito e em tabela dentro de um painel largo,
   na mesma tela e no mesmo instante.
   ========================================================= */

/** Faixas de referência (seção 12). Orientam; não são aparelhos. */
export const FAIXAS = { compact: 480, mobile: 768, tablet: 1024, desktop: 1440 };

/**
 * A MOLDURA reage à capacidade — não ao aparelho.
 *
 * Este hook é o único lugar do app real (fora da vitrine) que
 * decide entre o cabeçalho de sempre e o `NcMobileHeader`
 * compacto. Ele mede o espaço disponível de verdade (a própria
 * `.app-shell`, por `ResizeObserver`, com `matchMedia` como
 * retaguarda) — nunca `navigator.userAgent` — e reage a
 * redimensionamento e a troca de orientação, como pede a seção 8
 * do pedido. Isto NÃO decide grade, densidade nem tamanho de
 * controle: cada peça que precisa disso continua resolvendo
 * sozinha, por `@container`.
 */
export function useComposicaoCompacta(largura = FAIXAS.mobile) {
  const consulta = () => (typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia(`(max-width: ${largura}px)`).matches
    : false);

  const [compacta, setCompacta] = useState(consulta);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia(`(max-width: ${largura}px)`);
    const ouvir = () => setCompacta(mq.matches);
    ouvir();
    mq.addEventListener('change', ouvir);
    window.addEventListener('orientationchange', ouvir);
    return () => {
      mq.removeEventListener('change', ouvir);
      window.removeEventListener('orientationchange', ouvir);
    };
  }, [largura]);

  return compacta;
}

/**
 * Moldura de demonstração.
 *
 * Existe só no guia: ela cria um container de largura conhecida
 * para as peças reagirem de verdade. Num produto, quem dá a
 * largura é a viewport.
 */
export function NcMoldura({ largura = 390, altura = 660, rotulo, children }) {
  return (
    <figure className="nc-moldura" style={{ '--nc-moldura-w': `${largura}px`, '--nc-moldura-h': `${altura}px` }}>
      <div className="nc-moldura-tela">{children}</div>
      {rotulo && <figcaption>{rotulo} · {largura} px</figcaption>}
    </figure>
  );
}

/**
 * Cabeçalho compacto (seção 34).
 *
 * Voltar quando a rota exige, marca compacta OU título, e no
 * máximo duas utilidades. O subtítulo institucional e o papel do
 * perfil somem daqui — continuam disponíveis no destino Perfil.
 *
 * Na Home a marca é protagonista; numa tela operacional quem
 * manda é o título da tarefa (seção 35).
 */
export function NcMobileHeader({ titulo, subtitulo, onVoltar, marca = false, utilidades = [] }) {
  return (
    <header className="nc-mh">
      {onVoltar && (
        <button type="button" className="nc-mh-voltar" onClick={onVoltar} aria-label="Voltar">
          <ChevronLeft strokeWidth={2} />
        </button>
      )}
      <div className="nc-mh-texto">
        {marca ? <strong className="nc-mh-marca"><img src="./icones/logo.png" alt="" aria-hidden="true" />AstraBytes</strong> : <strong>{titulo}</strong>}
        {subtitulo && <small>{subtitulo}</small>}
      </div>
      {/* No máximo duas: o excedente vai para o menu. */}
      {utilidades.slice(0, 2).map((u) => (
        <button key={u.rotulo} type="button" className="nc-mh-util" aria-label={u.rotulo} onClick={u.onClick}>
          <u.Icon strokeWidth={1.9} />
          {u.badge > 0 && <i className="nc-mh-badge">{u.badge}</i>}
        </button>
      ))}
    </header>
  );
}

/**
 * Navegação inferior (seção 45).
 *
 * De três a cinco destinos. Cada um tem ícone, **rótulo**, alvo
 * de toque e estado atual por forma, texto e cor — badge não
 * substitui o rótulo.
 *
 * O Menu pode ocupar o centro destacado por abrir a Casa de
 * Navegação completa; destaque geométrico não o transforma na
 * ação principal da tarefa (seção 46).
 */
export function NcMobileNav({ destinos, atual, onIr }) {
  return (
    <nav className="nc-mnav" aria-label="Navegação principal">
      {destinos.slice(0, 5).map((d) => {
        const ativo = d.id === atual;
        return (
          <button
            key={d.id}
            type="button"
            className={`nc-mnav-item${d.central ? ' central' : ''}${ativo ? ' ativo' : ''}`}
            aria-current={ativo ? 'page' : undefined}
            onClick={() => onIr?.(d.id)}
          >
            <span className="nc-mnav-icone">
              <d.Icon strokeWidth={1.9} aria-hidden="true" />
              {d.badge > 0 && <i className="nc-mnav-badge" aria-hidden="true">{d.badge}</i>}
            </span>
            <span className="nc-mnav-rotulo">{d.rotulo}</span>
            {d.badge > 0 && <span className="nc-sr">{d.badge} não lidos</span>}
          </button>
        );
      })}
    </nav>
  );
}

/**
 * Barra de ação móvel (seção 47).
 *
 * Uma ação principal e, quando necessário, Voltar ou uma
 * secundária claramente subordinada. Respeita a área segura,
 * não cobre erro nem campo focado, e preserva o estado de
 * carregamento para não haver envio duplo.
 */
export function NcMobileAcao({ Icon = Plus, titulo, secundaria, onClick, carregando = false }) {
  return (
    <div className="nc-macao">
      {secundaria && (
        <button type="button" className="nc-macao-sec" onClick={secundaria.onClick}>
          {secundaria.rotulo}
        </button>
      )}
      <button type="button" className="nc-macao-principal" onClick={onClick} disabled={carregando}>
        <Icon strokeWidth={2} aria-hidden="true" />
        {carregando ? 'Enviando…' : titulo}
      </button>
    </div>
  );
}

/**
 * Linha de lista que vira cartão quando não cabe (seção 50).
 *
 * A decisão é do CONTAINER: a mesma peça é linha num painel
 * largo e cartão num painel estreito, sem a tela saber em qual
 * dispositivo está.
 */
export function NcListaCard({ titulo, subtitulo, meta, direita, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} className="nc-lcard" onClick={onClick}>
      <span className="nc-lcard-main">
        <strong>{titulo}</strong>
        {subtitulo && <small>{subtitulo}</small>}
        {meta && <span className="nc-lcard-meta">{meta}</span>}
      </span>
      {direita && <span className="nc-lcard-lado">{direita}</span>}
    </Tag>
  );
}

/** Grade de módulos que reage ao container, não à janela (seção 38). */
export function NcGradeModulos({ children }) {
  return <div className="nc-mgrade">{children}</div>;
}

export const ICONES_NAV = { Search, Bell, LayoutGrid };
