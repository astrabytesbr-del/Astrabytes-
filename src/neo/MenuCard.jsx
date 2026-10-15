import React from 'react';
import './menu-card.css';

/**
 * CARD DE MENU — COMPONENTE CANÔNICO DO NEO CLASSIC
 * =================================================
 *
 * Todo card de qualquer tela de menu do ERP é este componente.
 * Menu principal, Menu de Vendas, Produtos, Financeiro — todos.
 *
 * REGRA (ver DESIGN-SYSTEM.md):
 * não recriar, não copiar, não "adaptar" este card em outra tela.
 * Precisa mudar? Muda aqui e em menu-card.css, e vale para todos.
 *
 * A tela que usa o card decide apenas:
 *   - quais opções existem;
 *   - como o grid as posiciona;
 *   - o que acontece no clique.
 *
 * Aparência, tamanhos, sombras, estados e animação são deste
 * componente e não se alteram de tela para tela.
 *
 * @param {string}   label      Texto sempre visível. Obrigatório —
 *                              nenhuma função é representada só por ícone.
 * @param {Function} Icon       Componente de ícone (lucide-react ou NeoIcons).
 * @param {string}   tone       Cor semântica: blue, green, purple, teal,
 *                              skyblue, orange, gold, lime, gray, coral.
 * @param {boolean}  selected   Estado selecionado (contorno luminoso).
 * @param {number}   delay      Atraso da animação de entrada, em ms.
 */
export function MenuCard({
  label,
  Icon,
  tone = 'blue',
  selected = false,
  delay = 0,
  disabled = false,
  onClick,
  onFocus,
  ...rest
}) {
  return (
    <button
      type="button"
      className={selected ? 'channel selected' : 'channel'}
      style={{ '--delay': `${delay}ms` }}
      onClick={onClick}
      onFocus={onFocus}
      disabled={disabled}
      aria-pressed={selected}
      {...rest}
    >
      <span className={`channel-icon ${tone}`}>
        <Icon strokeWidth={1.7} />
      </span>
      <span className="channel-label">{label}</span>
    </button>
  );
}

/** Espaço vazio do grid — mantém o ritmo visual sem virar alvo de clique. */
export function MenuCardEmpty() {
  return <div className="channel empty" aria-hidden="true" />;
}

export default MenuCard;
