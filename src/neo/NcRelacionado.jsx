import { empilharCamada } from './camadas.js';
import { NcBotaoNovo } from './NcWork.jsx';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search, Plus, Check, Lock, Loader, X, TriangleAlert, Settings2 } from 'lucide-react';
import { NcCampo } from './NcFields.jsx';
import './campos.css';

/* =========================================================
   SELETOR RELACIONADO (Fonte 12)
   =========================================================

   O campo que aparece em quase todo formulário do RainByte:
   escolher um cliente, uma categoria, um município. Parece um
   `select` e não é — um `select` não busca, não sabe que a
   opção depende de outro campo, não cria no contexto e não
   distingue "não existe" de "você não pode".

   Os nove estados que a fonte exige, e por que cada um importa:

     inicial            instrução curta, sem erro prematuro
     dependência ausente motivo textual, não lista vazia — lista
                        vazia parece defeito do sistema
     buscando           estrutura preservada, largura estável
     sem resultado      explica E oferece o caminho permitido
     criando            o rascunho principal fica intacto
     criado             confirmação discreta, sem modal de sucesso
     sem permissão      não promete criação que não vai acontecer
     inativo            legível no histórico, indisponível para novo
     falha              preserva a busca e o rascunho

   A regra que mais se quebra: **cancelar a criação auxiliar não
   pode descartar o formulário principal.** Quem perdeu vinte
   campos por criar uma categoria no meio do caminho não tenta
   de novo.
   ========================================================= */

export function NcRelacionado({
  label,
  value,                 // id selecionado
  onChange,
  opcoes = [],           // [{ id, nome, detalhe, inativo }]
  buscar,                // (termo) => Promise — opcional, para busca remota
  dependeDe,             // { rotulo, preenchido } — trava enquanto o pai falta
  podeCriar = true,
  rotuloCriar,
  onCriar,               // abre a tarefa auxiliar
  podeGerenciar = false,
  onGerenciar,
  incluirInativos = false,
  opcional = false,
  ajuda,
  erro,
  criadoAgora,           // id recém-criado — mostra a confirmação discreta
  falha,                 // mensagem de falha da busca
  novo,                  // entidade do cadastro rápido ('cadastro:tipo'…) — mostra o "+" ao lado
  onNovo,                // (valor criado) => void
}) {
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState('');
  const [buscando, setBuscando] = useState(false);
  const caixa = useRef(null);
  const id = useId();

  const travado = dependeDe && !dependeDe.preenchido;
  const escolhido = opcoes.find((o) => o.id === value) || null;

  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => { if (caixa.current && !caixa.current.contains(e.target)) setAberto(false); };
    // A lista aberta é uma camada: o Esc fecha ela, não o modal de baixo.
    const tirar = empilharCamada({ aoEsc: () => setAberto(false) });
    document.addEventListener('mousedown', fora);
    return () => {
      document.removeEventListener('mousedown', fora);
      tirar();
    };
  }, [aberto]);

  /* Busca remota simulada: o estado "buscando" existe porque
     silêncio de meio segundo já parece travamento. */
  useEffect(() => {
    if (!buscar || !termo) return undefined;
    setBuscando(true);
    const t = setTimeout(() => setBuscando(false), 420);
    return () => clearTimeout(t);
  }, [termo, buscar]);

  const resultados = useMemo(() => {
    const t = termo.trim().toLowerCase();
    return opcoes.filter((o) => {
      if (o.inativo && !incluirInativos) return false;
      if (!t) return true;
      return `${o.nome} ${o.detalhe || ''}`.toLowerCase().includes(t);
    });
  }, [opcoes, termo, incluirInativos]);

  /* Estado do campo, em uma palavra — é o que decide tudo o que
     aparece abaixo. */
  const estado = travado ? 'travado'
    : falha ? 'falha'
      : buscando ? 'buscando'
        : (termo && resultados.length === 0) ? 'sem-resultado'
          : 'normal';

  const dica = {
    travado: `Selecione ${dependeDe?.rotulo} primeiro.`,
    falha: null,
    buscando: 'Procurando…',
    'sem-resultado': null,
    normal: ajuda,
  }[estado];

  return (
    <NcCampo
      label={label}
      opcional={opcional}
      erro={erro}
      aviso={falha}
      ok={criadoAgora && criadoAgora === value ? `${escolhido?.nome} criado e selecionado.` : null}
      ajuda={dica}
      htmlFor={id}
    >
      <div className={`nc-popover${novo ? ' nc-com-novo' : ''}`} ref={caixa}>
        <label
          className={`nc-field block${erro ? ' erro' : ''}${travado ? ' leitura desabilitado' : ''}`}
          htmlFor={id}
        >
          {travado ? <Lock strokeWidth={1.7} aria-hidden="true" /> : <Search strokeWidth={1.7} aria-hidden="true" />}
          <input
            id={id}
            type="text"
            value={aberto ? termo : (escolhido ? escolhido.nome : '')}
            placeholder={travado ? `Selecione ${dependeDe.rotulo} primeiro` : 'Pesquisar por nome'}
            aria-label={label}
            aria-expanded={aberto}
            aria-invalid={!!erro}
            disabled={travado}
            onFocus={() => { if (!travado) { setAberto(true); setTermo(''); } }}
            onChange={(e) => { setTermo(e.target.value); setAberto(true); }}
          />
          {escolhido && opcional && !travado && (
            <button
              type="button"
              className="nc-btn icon sm quiet"
              aria-label={`Limpar ${label}`}
              onClick={(e) => { e.preventDefault(); onChange(''); }}
            >
              <X strokeWidth={1.9} />
            </button>
          )}
        </label>
        {novo && !travado && <NcBotaoNovo entidade={novo} termo={aberto ? termo : ''} onCriado={(v) => { setAberto(false); (onNovo || onChange)(v); }} />}

        {aberto && !travado && (
          <div className="nc-popover-painel nc-rel-lista" role="listbox" aria-label={label}>
            {estado === 'buscando' && (
              <div className="nc-rel-vazio">
                <Loader strokeWidth={1.8} aria-hidden="true" />
                <span>Procurando…</span>
              </div>
            )}

            {estado === 'falha' && (
              <div className="nc-rel-vazio">
                <TriangleAlert strokeWidth={1.8} aria-hidden="true" />
                <span>
                  <strong>Não conseguimos buscar agora</strong>
                  <small>O que você digitou foi mantido. Tente de novo em instantes.</small>
                </span>
              </div>
            )}

            {estado === 'sem-resultado' && (
              <div className="nc-rel-vazio">
                <Search strokeWidth={1.8} aria-hidden="true" />
                <span>
                  <strong>Nada encontrado para “{termo}”</strong>
                  <small>
                    {podeCriar
                      ? 'Você pode cadastrar agora, sem perder o que já preencheu.'
                      : 'Você não tem permissão para cadastrar aqui — peça a quem administra.'}
                  </small>
                </span>
              </div>
            )}

            {estado === 'normal' && resultados.map((o) => (
              <button
                key={o.id}
                type="button"
                role="option"
                aria-selected={o.id === value}
                className={`nc-rel-item${o.inativo ? ' inativo' : ''}`}
                onClick={() => { onChange(o.id); setAberto(false); setTermo(''); }}
              >
                <span className="nc-rel-item-main">
                  <strong>{o.nome}</strong>
                  {o.detalhe && <small>{o.detalhe}</small>}
                </span>
                {o.inativo && <span className="nc-tag gray">Inativo</span>}
                {o.id === value && <Check strokeWidth={2.4} aria-hidden="true" />}
              </button>
            ))}

            {/* A criação é uma ação com nome, não um "+" solto que
                só quem já conhece o sistema descobre. */}
            {(podeCriar || podeGerenciar) && estado !== 'buscando' && (
              <div className="nc-rel-rodape">
                {podeCriar && (
                  <button
                    type="button"
                    className="nc-btn sm quiet"
                    onClick={() => { setAberto(false); onCriar?.(termo); }}
                  >
                    <Plus strokeWidth={2} />
                    {rotuloCriar || `Cadastrar ${termo ? `“${termo}”` : 'novo'}`}
                  </button>
                )}
                {podeGerenciar && (
                  <button type="button" className="nc-btn sm quiet" onClick={() => { setAberto(false); onGerenciar?.(); }}>
                    <Settings2 strokeWidth={2} />
                    Gerenciar
                  </button>
                )}
              </div>
            )}

            {!podeCriar && estado === 'normal' && (
              <div className="nc-rel-rodape">
                <span className="nc-campo-ajuda">
                  <Lock strokeWidth={1.8} />
                  Só quem administra o cadastro pode incluir novas opções.
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </NcCampo>
  );
}

/**
 * Diálogo de vínculos.
 *
 * Aparece antes de apagar, e é o que separa "sumiu" de "eu sabia
 * o que ia acontecer". O serviço no servidor diz o que depende do
 * registro e qual ação é possível — o navegador não conta nada
 * sozinho, porque ele não enxerga o que o usuário não pode ver.
 */
export function NcVinculos({ impacto, onFechar, onAcao }) {
  const acao = {
    delete: ['Apagar de vez', 'coral'],
    deactivate: ['Inativar', 'orange'],
    archive: ['Arquivar', 'gray'],
    cancel: ['Cancelar', 'coral'],
    reverse: ['Estornar', 'orange'],
    merge: ['Mesclar com outro', 'purple'],
  }[impacto.recomendada] || ['Continuar', 'blue'];

  const motivo = {
    legal: 'exigência legal',
    history: 'histórico do sistema',
    retention: 'política de retenção',
    permission: 'você não tem acesso a estes',
    'official-data': 'base oficial',
  };

  return (
    <div className="nc-overlay" role="dialog" aria-modal="true" aria-label="O que depende deste registro">
      <div className="nc-dialog">
        <h3>{impacto.pergunta}</h3>
        <p>{impacto.explicacao}</p>

        {impacto.bloqueios.length > 0 && (
          <section className="nc-section">
            <h3>Por que não dá para apagar</h3>
            <div className="nc-list">
              {impacto.bloqueios.map((b) => (
                <div className="nc-row static" key={b.relacao}>
                  <span className="nc-row-lead">
                    <Lock strokeWidth={1.9} className="nc-icon coral" aria-hidden="true" />
                  </span>
                  <span className="nc-row-main">
                    <strong>{b.count} {b.relacao}</strong>
                    <small>{motivo[b.reason] || b.reason}</small>
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {impacto.dependencias.length > 0 && (
          <section className="nc-section">
            <h3>O que fica ligado a ele</h3>
            <div className="nc-list">
              {impacto.dependencias.map((d) => (
                <div className="nc-row static" key={d.relacao}>
                  <span className="nc-row-main">
                    <strong>{d.count} {d.relacao}</strong>
                    {d.exemplo && <small>{d.exemplo}</small>}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="nc-dialog-actions">
          <button type="button" className="nc-btn quiet" onClick={onFechar}>
            Não, deixar como está
          </button>
          <button type="button" className="nc-btn solid" onClick={() => onAcao(impacto.recomendada)}>
            {acao[0]}
          </button>
        </div>
      </div>
    </div>
  );
}
