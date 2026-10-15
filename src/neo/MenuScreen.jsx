import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, LayoutGrid, ArrowLeft, Mail, Star } from 'lucide-react';
import { NeoClock } from './NeoShell.jsx';
import { MenuCardEmpty } from './MenuCard.jsx';
import './chrome.css';
import { useComposicao } from './composicao.jsx';

/** Toda tela de menu tem a mesma grade: 4 colunas × 3 linhas. */
export const SLOTS_POR_PAGINA = 12;

/**
 * PALCO DE CARDS CANÔNICO
 * =======================
 *
 * Mesma área útil, mesma grade e mesmas setas em toda tela de menu.
 * Como a grade é sempre 4×3, os cards têm exatamente o mesmo tamanho
 * na home e em qualquer casa de domínio — mesmo que a casa tenha só
 * 6 opções. Os espaços restantes ficam vazios, como na referência:
 * espaço vazio é parte do molde, não uma falha a preencher.
 */
export function MenuStage({ children, onPrev, onNext, labelPrev = 'Página anterior', labelNext = 'Próxima página' }) {
  const itens = React.Children.toArray(children);
  const vazios = Math.max(0, SLOTS_POR_PAGINA - itens.length);
  const { compacta } = useComposicao();

  /* Compacto: sem setas nem páginas — a grade de ícones rola,
     como a tela inicial de um celular. Vazio não ocupa lugar. */
  if (compacta) {
    return (
      <section className="menu-stage grade-app">
        <div className="channel-grid">{itens}</div>
      </section>
    );
  }

  return (
    <section className="menu-stage">
      <button type="button" className="page-arrow left" onClick={onPrev} aria-label={labelPrev}>
        <ChevronLeft />
      </button>

      <div className="channel-grid">
        {itens}
        {Array.from({ length: vazios }).map((_, i) => (
          <MenuCardEmpty key={`vazio-${i}`} />
        ))}
      </div>

      <button type="button" className="page-arrow right" onClick={onNext} aria-label={labelNext}>
        <ChevronRight />
      </button>
    </section>
  );
}

/**
 * DOCK INFERIOR CANÔNICO — REGRA INVIOLÁVEL
 * =========================================
 *
 * Uma peça única de vidro fosco em formato de cápsula, com as duas
 * extremidades totalmente semicirculares (`border-radius: 999px`),
 * flutuando sobre o fundo com margem lateral e inferior.
 *
 * Três áreas fixas, em toda tela do sistema:
 *
 *   ESQUERDA  navegação — Menu ou Voltar, sempre em disco perfeito 1:1
 *   CENTRO    contexto  — o que é esta tela, quantos itens, o próximo passo
 *   DIREITA   ação      — UMA única ação contextual, em cápsula completa
 *
 * O conteúdo muda de tela para tela. Posição, tamanho, geometria,
 * materiais e divisão NUNCA mudam. Nenhuma tela monta o próprio
 * rodapé: todas consomem este componente.
 *
 * Ver CLAUDE.md, seção "Regras do dock inferior".
 *
 * @param {object}  nav      { Icon, label, onClick } — disco da esquerda.
 * @param {object}  context  { Icon, title, subtitle } — área central.
 * @param {boolean} clock    Mostra o relógio no centro (só quando não há
 *                           contexto mais útil — guia, seção 18).
 * @param {object}  action   { Icon, title, subtitle, badge, onClick } —
 *                           a única ação da área direita.
 */
/**
 * Casas dentro de um painel — a grade de cards de canal da casa do
 * domínio, no espaço de um NcPanel (ex.: Central de relatórios).
 * No máximo 10 cards (5 × 2); no compacto vira a grade de ícones.
 * Os cards são MenuCard — esta peça só posiciona.
 */
export function NcCasasPainel({ rotulo, children }) {
  const { compacta } = useComposicao();
  return (
    <div className={`nc-casas-painel${compacta ? ' grade-app' : ''}`} role="group" aria-label={rotulo}>
      <div className="channel-grid">{React.Children.toArray(children).slice(0, 10)}</div>
    </div>
  );
}

export function NcDock({ nav, context, clock = false, action }) {
  /* Compacto: o dock não encolhe — ele se manifesta diferente
     (Fonte 38). Contexto sobe para o cabeçalho, a ação vira o
     botão flutuante e a navegação é a barra inferior do shell. */
  const { compacta, publicarDock } = useComposicao();
  const ultimo = useRef(action);
  ultimo.current = action;
  useEffect(() => {
    if (!compacta) return undefined;
    publicarDock({
      title: context?.title, subtitle: context?.subtitle,
      acao: action ? { Icon: action.Icon, title: action.title, badge: action.badge, onClick: () => ultimo.current?.onClick?.() } : null,
    });
    return () => publicarDock(null);
  }, [compacta, publicarDock, context?.title, context?.subtitle, action?.title, action?.badge, action?.Icon]); // eslint-disable-line react-hooks/exhaustive-deps
  if (compacta) return null;

  const NavIcon = nav?.Icon || LayoutGrid;
  const ActionIcon = action?.Icon || Mail;
  const CtxIcon = context?.Icon;

  return (
    <footer className="bottom-dock">
      <button
        type="button"
        className="dock-nav"
        onClick={nav?.onClick}
        aria-label={nav?.label || 'Menu'}
      >
        <span className="dock-orb">
          <NavIcon strokeWidth={1.8} />
        </span>
        <span className="dock-nav-label">{nav?.label || 'Menu'}</span>
      </button>

      <span className="dock-divider" aria-hidden="true" />

      <div className="dock-context">
        {context && (
          <div className="dock-context-item">
            {CtxIcon && (
              <span className="dock-context-icon" aria-hidden="true">
                <CtxIcon strokeWidth={1.6} />
              </span>
            )}
            <span className="dock-context-text">
              <strong>{context.title}</strong>
              {context.subtitle && <small>{context.subtitle}</small>}
            </span>
          </div>
        )}
        {clock && <NeoClock />}
      </div>

      {action && (
        <button type="button" className="dock-action" onClick={action.onClick}>
          <span className="dock-action-icon" aria-hidden="true">
            <ActionIcon strokeWidth={1.6} />
            {action.badge > 0 && <em>{action.badge}</em>}
          </span>
          <span className="dock-action-text">
            <strong>{action.title}</strong>
            {action.subtitle && <small>{action.subtitle}</small>}
          </span>
        </button>
      )}
    </footer>
  );
}

/**
 * Dock da home — atalho para a configuração de três áreas usada na
 * tela inicial: Menu · Acesso Rápido e horário · Mensagens.
 */
export function MenuDock({ messages = 0, onMenu, onQuickAccess, onMessages }) {
  return (
    <NcDock
      nav={{ Icon: LayoutGrid, label: 'Menu', onClick: onMenu }}
      context={{ Icon: Star, title: 'Acesso Rápido', subtitle: 'Favoritos e atalhos' }}
      clock
      action={{
        Icon: Mail,
        title: 'Mensagens',
        subtitle: messages > 0 ? `${messages} não lidas` : 'Tudo em dia',
        badge: messages,
        onClick: onMessages,
      }}
    />
  );
}

/** Disco de voltar — usado pelas telas internas na área esquerda. */
export const DOCK_VOLTAR = { Icon: ArrowLeft, label: 'Voltar' };
export const DOCK_MENU = { Icon: LayoutGrid, label: 'Menu' };

/** O botão do acesso rápido, quando a tela quiser reaproveitá-lo. */
export function useQuickAccessContext() {
  return { Icon: Star, title: 'Acesso Rápido', subtitle: 'Favoritos e atalhos' };
}
