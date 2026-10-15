import React from 'react';
import { Check } from 'lucide-react';
import './campos.css';

/* =========================================================
   FLUXOS GUIADOS (Fonte 26) E TUTORIAL (Fontes 06 e 07)
   =========================================================

   Um fluxo guiado não é preferência estética. Ele existe quando
   a tarefa tem etapas de verdade — decisões que dependem umas
   das outras, ou consequência séria no fim. Espalhar um
   formulário de oito campos em quatro telas não simplifica
   nada: só esconde o tamanho do trabalho, e a fonte chama isso
   de falsa simplicidade.

   Uma decisão importante por etapa. Se a etapa tem três
   decisões independentes, ela é grande demais; se ela tem só um
   campo trivial, é pequena demais e devia estar junto da
   vizinha.
   ========================================================= */

/**
 * Indicador de etapas.
 *
 * Mostra onde a pessoa está e quanto falta — sem isso, um fluxo
 * de cinco telas parece infinito na terceira.
 */
export function NcEtapas({ etapas, atual, alcancada, onEscolher }) {
  /* `onEscolher` (opcional) deixa reabrir etapa JÁ ALCANÇADA pelo
     indicador (Fonte 26 §53). Etapa futura nunca é clicável: o
     indicador não é menu livre (§54). */
  const limite = alcancada ?? atual;
  return (
    <div className="nc-etapas" role="list" aria-label={`Etapa ${atual + 1} de ${etapas.length}`}>
      {etapas.map((e, i) => {
        const feita = i < atual || (i !== atual && i <= limite && e.ok !== false);
        const ehAtual = i === atual;
        const clicavel = onEscolher && !ehAtual && i <= limite;
        const conteudo = (
          <>
            <span className="nc-etapa-disco" aria-hidden="true">
              {feita ? <Check strokeWidth={3} /> : i + 1}
            </span>
            <span className="nc-etapa-nome">{e.nome}</span>
          </>
        );
        return (
          <React.Fragment key={e.id}>
            <div
              className={`nc-etapa${feita ? ' feita' : ''}${ehAtual ? ' atual' : ''}`}
              role="listitem"
              aria-current={ehAtual ? 'step' : undefined}
            >
              {clicavel ? (
                <button
                  type="button"
                  className="nc-etapa-botao"
                  aria-label={`Voltar para a etapa ${i + 1}: ${e.nome}`}
                  onClick={() => onEscolher(i)}
                >
                  {conteudo}
                </button>
              ) : conteudo}
            </div>
            {i < etapas.length - 1 && <span className={`nc-etapa-linha${i < atual ? ' feita' : ''}`} aria-hidden="true" />}
          </React.Fragment>
        );
      })}
    </div>
  );
}

/**
 * Card de escolha — a peça de uma etapa que faz uma pergunta.
 *
 * Diferente do card de canal: aqui a descrição é obrigatória,
 * porque escolher entre alternativas exige entender cada uma.
 * O card de canal navega; este decide.
 */
export function NcEscolhaCard({ Icon, tone = 'blue', titulo, descricao, selecionado, onClick, desabilitado, motivo }) {
  /* Alternativa indisponível continua visível e diz POR QUÊ
     (Fonte 26 §45) — some só o clique. */
  return (
    <button
      type="button"
      className="nc-escolha-card"
      aria-pressed={!!selecionado}
      disabled={!!desabilitado}
      onClick={onClick}
    >
      {Icon && (
        <span className={`nc-escolha-icone channel-icon ${tone}`} aria-hidden="true">
          <Icon strokeWidth={1.7} />
        </span>
      )}
      <strong>{titulo}</strong>
      {descricao && <small>{descricao}</small>}
      {desabilitado && motivo && <small className="nc-escolha-motivo">{motivo}</small>}
    </button>
  );
}

export function NcEscolhaCards({ children }) {
  return <div className="nc-escolha-cards">{children}</div>;
}

/**
 * Destaque de tutorial.
 *
 * Só o elemento atual ganha contorno e elevação; o resto perde
 * atenção discretamente e continua reconhecível. Máscara escura
 * agressiva, várias setas e balões concorrentes são proibidos —
 * eles transformam ensino em interrupção.
 */
export function NcDestaque({ ativo, children }) {
  return (
    <div className={ativo ? 'nc-destaque ativo' : 'nc-destaque'}>
      {children}
    </div>
  );
}

/**
 * Balão do tutorial. Cada passo diz o objetivo, onde agir e o
 * resultado esperado — e sempre oferece saída não destrutiva.
 */
export function NcPasso({
  numero, total, titulo, children, onProximo, onVoltar, onPular, onSair,
  rotuloProximo = 'Entendi',
}) {
  return (
    <div className="nc-passo" role="dialog" aria-label={`Passo ${numero} de ${total}: ${titulo}`}>
      <div className="nc-passo-topo">
        <span className="nc-passo-conta">Passo {numero} de {total}</span>
        {onSair && (
          <button type="button" className="nc-btn sm quiet" onClick={onSair}>
            Sair do tutorial
          </button>
        )}
      </div>
      <strong>{titulo}</strong>
      <p>{children}</p>
      <div className="nc-passo-acoes">
        {onVoltar && (
          <button type="button" className="nc-btn sm quiet" onClick={onVoltar}>Voltar</button>
        )}
        {onPular && (
          <button type="button" className="nc-btn sm quiet" onClick={onPular}>Pular esta orientação</button>
        )}
        <span className="nc-spacer" />
        <button type="button" className="nc-btn sm solid" onClick={onProximo}>{rotuloProximo}</button>
      </div>
    </div>
  );
}
