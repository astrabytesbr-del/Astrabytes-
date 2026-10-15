import React, { useRef, useState } from 'react';
import { CircleAlert, Zap, Clock, GripVertical } from 'lucide-react';
import './campos.css';

/* =========================================================
   GESTÃO DO TRABALHO (Fonte 49)
   =========================================================

   Kanban **não** é qualquer quadro com colunas. Para ser um
   sistema de fluxo, precisam estar explícitos: os itens, o ponto
   de compromisso, o ponto de entrega, os estados, o controle de
   WIP, as políticas e a expectativa de nível de serviço.

   Sobre arrastar (seções 111 a 114), quatro exigências que este
   arquivo implementa e que quase todo quadro ignora:

   1. **preview do destino e feedback** — a coluna alvo se
      declara antes de soltar, e a posição exata aparece;
   2. **teclado e menu fazem a mesma transição** — ninguém
      depende de movimento preciso do ponteiro. Espaço pega,
      setas movem, Enter solta, Esc cancela;
   3. **movimento otimista, confirmação autoritativa** — o card
      responde na hora, mas só confirma a posição depois de
      persistir; falha ou conflito restaura o estado real,
      mantém o foco e explica sem duplicar comando;
   4. **rank fracionário** — reordenar grava a posição de UM
      item, sem renumerar o conjunto inteiro.
   ========================================================= */

/** Cabeçalho de coluna com o limite declarado, e área de soltar. */
export function NcColunaFluxo({
  nome, quantidade, limite, politica, children,
  onSoltar, onAlvo, alvo = false, podeReceber = true,
}) {
  const excedido = limite != null && quantidade > limite;
  const cheio = limite != null && quantidade === limite;

  return (
    <section
      className={`nc-coluna${excedido ? ' excedida' : ''}${alvo ? (podeReceber ? ' alvo' : ' alvo-negado') : ''}`}
      /* A coluna inteira é área de soltar — inclusive o espaço
         vazio. Exigir mira num slot é a diferença entre arrastar e
         acertar. */
      onDragOver={(e) => {
        if (!onSoltar) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = podeReceber ? 'move' : 'none';
        onAlvo?.();
      }}
      onDrop={(e) => { e.preventDefault(); onSoltar?.(); }}
    >
      <header className="nc-coluna-topo">
        <strong>{nome}</strong>
        {limite != null ? (
          <span className={`nc-wip${excedido ? ' excedido' : cheio ? ' cheio' : ''}`}>
            {/* Texto acessível: cor reforça, nunca informa sozinha. */}
            {quantidade} de {limite} em andamento
          </span>
        ) : (
          <span className="nc-wip livre">{quantidade} {quantidade === 1 ? 'item' : 'itens'}</span>
        )}
      </header>
      {politica && <p className="nc-coluna-politica">{politica}</p>}
      <div className="nc-coluna-corpo">{children}</div>
      {excedido && (
        <p className="nc-coluna-aviso">
          Acima do limite. Puxar novo item aqui está bloqueado; concluir ou
          desbloquear o que já está em andamento continua permitido.
        </p>
      )}
      {alvo && !podeReceber && (
        <p className="nc-coluna-aviso">Sem espaço: o limite desta coluna já está completo.</p>
      )}
    </section>
  );
}

/** Marca onde o item cairia — o preview de posição da seção 111. */
export function NcDropPosicao({ ativo }) {
  return <div className={`nc-drop${ativo ? ' ativo' : ''}`} aria-hidden="true" />;
}

/**
 * Card de item de trabalho, arrastável e operável por teclado.
 *
 * A hierarquia é a da seção 63: identificador humano, título, e
 * só então os metadados. Idade e bloqueio aparecem porque são do
 * fluxo — não porque são do responsável.
 */
export function NcItemTrabalho({
  item, sle, responsavel, onClick, selecionado,
  arrastando = false, pendente = false,
  onDragStart, onDragEnd, onTecla,
}) {
  const velho = sle != null && item.dias > sle;
  return (
    <div
      className={`nc-item${selecionado ? ' selecionado' : ''}${item.bloqueio ? ' bloqueado' : ''}`
        + `${arrastando ? ' arrastando' : ''}${pendente ? ' pendente' : ''}`}
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      role="button"
      tabIndex={0}
      aria-pressed={selecionado}
      aria-grabbed={arrastando || undefined}
      aria-roledescription="item de trabalho arrastável"
      onClick={onClick}
      onKeyDown={onTecla}
    >
      <span className="nc-item-topo">
        <span className="nc-item-pega" aria-hidden="true"><GripVertical strokeWidth={2} /></span>
        <code>{item.codigo}</code>
        {item.classe === 'expedite' && (
          <span className="nc-item-classe">
            <Zap strokeWidth={2} aria-hidden="true" /> expedite
          </span>
        )}
        {pendente && <span className="nc-item-pendente">salvando…</span>}
      </span>
      <strong>{item.titulo}</strong>
      <span className="nc-item-meta">
        {responsavel || 'sem responsável — fila'}
        {' · '}
        {item.estimativa == null ? 'sem estimativa' : `${item.estimativa} h`}
      </span>
      <span className="nc-item-rodape">
        <span className={`nc-item-idade${velho ? ' velho' : ''}`}>
          <Clock strokeWidth={1.9} aria-hidden="true" />
          {item.dias} {item.dias === 1 ? 'dia' : 'dias'} no fluxo
          {velho && sle != null ? ` · acima dos ${sle} usuais` : ''}
        </span>
      </span>
      {item.bloqueio && (
        <span className="nc-item-bloqueio">
          <CircleAlert strokeWidth={1.9} aria-hidden="true" />
          Bloqueado há {item.dias} dias: {item.bloqueio}
        </span>
      )}
    </div>
  );
}

/**
 * Rank fracionário (seção 108).
 *
 * Devolve a posição entre dois vizinhos sem renumerar ninguém.
 * É o que permite reordenar um item numa coluna de mil sem
 * escrever mil linhas.
 */
export function rankEntre(anterior, proximo) {
  if (anterior == null && proximo == null) return 1000;
  if (anterior == null) return proximo - 1;
  if (proximo == null) return anterior + 1;
  return (anterior + proximo) / 2;
}

/**
 * Barra de capacidade (seções 161 a 173).
 *
 * Mostra os componentes do cálculo, e não só o número final:
 * nominal, o que foi descontado e o que sobrou. Sobrealocação
 * aparece **antes** do compromisso, com causa e período.
 */
export function NcCapacidade({ registro, pessoa }) {
  const liquida = registro.nominal - registro.ausencias - registro.reuniao - registro.continuo - registro.reserva;
  const uso = liquida > 0 ? Math.round((registro.alocado / liquida) * 100) : 0;
  const sobre = registro.alocado > liquida;

  return (
    <div className={`nc-cap${sobre ? ' sobre' : ''}`}>
      <div className="nc-cap-topo">
        <strong>{pessoa}</strong>
        <span className="nc-cap-numero">
          {registro.alocado} de {liquida} {registro.unidade} · {uso}%
        </span>
      </div>

      <div className="nc-cap-barra" role="img" aria-label={`${registro.alocado} de ${liquida} ${registro.unidade} alocadas, ${uso} por cento`}>
        <i style={{ width: `${Math.min(100, uso)}%` }} />
        {sobre && <em style={{ width: `${Math.min(40, uso - 100)}%` }} />}
      </div>

      <p className="nc-cap-conta">
        {registro.nominal} nominal − {registro.ausencias} ausência − {registro.reuniao} reunião
        {' '}− {registro.continuo} operação contínua − {registro.reserva} reserva ={' '}
        <strong>{liquida} {registro.unidade} líquidas</strong>
      </p>

      {sobre && (
        <p className="nc-cap-aviso">
          Sobrealocado em {registro.alocado - liquida} {registro.unidade} neste período.
          A restrição continua no painel mesmo se alguém autorizar exceção.
        </p>
      )}
    </div>
  );
}

/** Progresso derivado de entregas aceitas, com o peso à vista. */
export function progressoPorEntregas(entregas) {
  const total = entregas.reduce((s, e) => s + e.peso, 0);
  const feito = entregas.filter((e) => e.aceita).reduce((s, e) => s + e.peso, 0);
  return { total, feito, pct: total ? Math.round((feito / total) * 100) : 0 };
}

/**
 * Região que anuncia o que está acontecendo com o arrasto.
 *
 * Sem ela, quem usa leitor de tela sabe que pegou o card e não
 * sabe onde ele está — que é o mesmo que não poder arrastar.
 */
export function NcAnuncio({ texto }) {
  return <p className="nc-sr" role="status" aria-live="polite">{texto}</p>;
}
