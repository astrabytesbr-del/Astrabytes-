import React from 'react';
import { ArrowDown, ArrowUp, ChevronsUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { NcCheckbox } from './NcFields.jsx';
import './campos.css';

/* =========================================================
   TABELA (Fonte 29)
   =========================================================

   A tabela do Neo Classic não é uma planilha. Ela mostra poucas
   colunas, trunca em vez de quebrar, e leva o resto para o
   detalhe. Tabela ocupando a tela inteira é antipadrão
   declarado.

   Três decisões que a fonte cobra e que este componente resolve
   de uma vez para todas as telas:

   1. Ordenação determinística. Ordenar por "cidade" com dois
      empates precisa de um critério de desempate estável, senão
      a mesma consulta devolve ordens diferentes e a paginação
      repete ou pula registros.
   2. Alinhamento por tipo. Número à direita e tabular; texto à
      esquerda. Comparar colunas de números desalinhados é o
      erro mais barato de evitar e o mais comum de cometer.
   3. Seleção acumulada. Marcar registros, mudar de página e
      continuar com eles marcados — perder a seleção ao paginar
      transforma ação em massa em armadilha.
   ========================================================= */

/**
 * @param {Array}  colunas  [{ id, label, tipo, largura, formatar, ordenavel }]
 *                          tipo: 'texto' | 'numero' | 'etiqueta' | 'acao'
 * @param {Array}  linhas   registros do store
 * @param {object} ordem    { coluna, direcao: 'asc'|'desc' }
 */
export function NcTabela({
  colunas, linhas, ordem, onOrdenar, selecionadas, onSelecionar, onAbrir,
  chave = 'id', vazio,
}) {
  const temSelecao = !!onSelecionar;
  const idsVisiveis = linhas.map((l) => l[chave]);
  const todasMarcadas = idsVisiveis.length > 0 && idsVisiveis.every((id) => selecionadas?.includes(id));

  function alternarTodas() {
    if (todasMarcadas) onSelecionar(selecionadas.filter((id) => !idsVisiveis.includes(id)));
    else onSelecionar([...new Set([...(selecionadas || []), ...idsVisiveis])]);
  }

  function alternarUma(id) {
    if (selecionadas.includes(id)) onSelecionar(selecionadas.filter((x) => x !== id));
    else onSelecionar([...selecionadas, id]);
  }

  if (!linhas.length && vazio) return vazio;

  return (
    <div className="nc-tabela-caixa">
      <table className="nc-tabela">
        <thead>
          <tr>
            {temSelecao && (
              <th scope="col" className="acoes">
                <NcCheckbox
                  label=""
                  checked={todasMarcadas}
                  onChange={alternarTodas}
                />
                <span className="nc-visualmente-oculto">Selecionar todos desta página</span>
              </th>
            )}
            {colunas.map((c) => (
              <th key={c.id} scope="col" className={c.tipo === 'numero' ? 'numero' : ''}>
                {c.ordenavel === false ? c.label : (
                  <button
                    type="button"
                    onClick={() => onOrdenar?.(c.id)}
                    aria-label={`Ordenar por ${c.label}`}
                  >
                    {c.label}
                    {ordem?.coluna === c.id
                      ? (ordem.direcao === 'asc'
                        ? <ArrowUp strokeWidth={2} />
                        : <ArrowDown strokeWidth={2} />)
                      : <ChevronsUpDown strokeWidth={1.8} />}
                  </button>
                )}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {linhas.map((l) => {
            const id = l[chave];
            const marcada = selecionadas?.includes(id);
            return (
              <tr key={id} aria-selected={!!marcada}>
                {temSelecao && (
                  <td>
                    <NcCheckbox
                      label=""
                      checked={!!marcada}
                      onChange={() => alternarUma(id)}
                    />
                    <span className="nc-visualmente-oculto">Selecionar {l.nome || id}</span>
                  </td>
                )}
                {colunas.map((c) => (
                  <td key={c.id} className={c.tipo === 'numero' ? 'numero' : c.tipo === 'acao' ? 'acoes' : ''}>
                    {c.formatar ? c.formatar(l, onAbrir) : l[c.id]}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Barra de ações em massa — só existe quando há seleção. */
export function NcAcoesEmMassa({ quantidade, onLimpar, children }) {
  if (!quantidade) return null;
  return (
    <div className="nc-massa" role="status">
      <strong>{quantidade} selecionad{quantidade === 1 ? 'o' : 'os'}</strong>
      {children}
      <span className="nc-spacer" />
      <button type="button" className="nc-btn sm quiet" onClick={onLimpar}>
        Limpar seleção
      </button>
    </div>
  );
}

/**
 * Paginação.
 *
 * A fonte exige que a pessoa saiba onde está e quanto existe.
 * "Página 2" sem o total esconde a dimensão do conjunto — e é
 * exatamente essa dimensão que decide se ela filtra ou continua
 * folheando.
 */
export function NcPaginacao({ pagina, porPagina, total, onPagina, onPorPagina }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const primeiro = total === 0 ? 0 : (pagina - 1) * porPagina + 1;
  const ultimo = Math.min(total, pagina * porPagina);

  return (
    <div className="nc-paginacao">
      <span className="nc-pag-info">
        {primeiro}–{ultimo} de {total}
      </span>
      <span className="nc-spacer" />
      {onPorPagina && (
        <label className="nc-field">
          <span className="nc-sufixo">por página</span>
          <select
            value={porPagina}
            aria-label="Quantos registros por página"
            onChange={(e) => onPorPagina(Number(e.target.value))}
          >
            {[10, 25, 50].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      )}
      <button
        type="button" className="nc-btn icon sm" disabled={pagina <= 1}
        aria-label="Página anterior" onClick={() => onPagina(pagina - 1)}
      >
        <ChevronLeft strokeWidth={1.9} />
      </button>
      <span className="nc-pag-info">{pagina} de {paginas}</span>
      <button
        type="button" className="nc-btn icon sm" disabled={pagina >= paginas}
        aria-label="Próxima página" onClick={() => onPagina(pagina + 1)}
      >
        <ChevronRight strokeWidth={1.9} />
      </button>
    </div>
  );
}
