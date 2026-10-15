import React from 'react';
import './guia.css';

/* =========================================================
   PEÇAS COMPLEMENTARES
   =========================================================

   `NcNote` pertence à biblioteca: a classe `.nc-note` já existe em
   `work.css` e faltava um componente para ela.

   `NcVitrine`, `NcCodigo` e `NcRegras` são peças de EXPOSIÇÃO —
   existem para mostrar um componente e explicar a regra dele.
   Não são para telas de produto.
   ========================================================= */

/** Observação curta dentro de um painel — texto de apoio, nunca alerta. */
export function NcNote({ children }) {
  return <p className="nc-note">{children}</p>;
}

/**
 * Vitrine: um componente ao vivo, com o nome dele e a regra que o
 * governa. É o formato de toda demonstração do guia.
 */
export function NcVitrine({ nome, regra, children, coluna = false }) {
  return (
    <section className="guia-vitrine">
      <header>
        <strong>{nome}</strong>
        {regra && <small>{regra}</small>}
      </header>
      <div className={coluna ? 'guia-palco coluna' : 'guia-palco'}>{children}</div>
    </section>
  );
}

/**
 * Tabela de configuração da tela: abas, opções, caminhos, focos.
 *
 * Existe para deixar claro — para quem lê e para o auditor — que
 * um array assim NÃO é dado mockado. Ele descreve a própria tela
 * e não vem de lugar nenhum: trocar o Supabase não muda o nome
 * de uma aba. Registros, esses sim, vêm do store.
 */
export function configuracaoDaTela(itens) {
  return itens;
}

/** Trecho de código — mostrado como referência, nunca como decoração. */
export function NcCodigo({ children }) {
  return <pre className="guia-codigo"><code>{children}</code></pre>;
}

/** Lista de regras invioláveis, cada uma com o certo e o errado. */
export function NcRegras({ itens }) {
  return (
    <ul className="guia-regras">
      {itens.map((item, i) => (
        <li key={i} className={item.proibido ? 'proibido' : 'exigido'}>
          <span aria-hidden="true">{item.proibido ? '×' : '✓'}</span>
          <span>
            <strong>{item.titulo}</strong>
            {item.detalhe && <small>{item.detalhe}</small>}
          </span>
        </li>
      ))}
    </ul>
  );
}
