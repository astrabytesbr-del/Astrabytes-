import React, { useMemo, useState } from 'react';
import { KanbanSquare, Plus, Columns3, Archive, History, Settings2, SlidersHorizontal, CheckCheck, Hourglass } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSearch, NcChip, NcSpacer, NcTag, NcAvatars, NcEmpty, NcDock, NcModal, NcButton,
  NcQuadroMovel, NcCartaoMovel, NcMoverPara, useComposicao,
} from '../../neo';
import { NcMore } from '../../neo/NcMore.jsx';
import { iniciais, nomeColaborador, store } from '../../dados/store.js';
import { diasAte, chaveBR } from '../../dados/datas.js';
import { TONS_PRIORIDADE, NOMES_PRIORIDADE } from '../../app/ModalTarefa.jsx';
import { responsaveisDe, ehResponsavel, eu, diasParada } from './regras.js';
import {
  colunasDe, salvarColuna, apagarColuna, criarCard, salvarCard, apagarCard, moverCard,
  arquivarCardsConcluidos, restaurarCard, cardsNaOrdem, reordenarCard,
} from './quadros.js';
import { ModalEtapa, ModalCard, ModalHistorico, ModalFiltros, itemDeHistorico, FILTROS_VAZIOS } from './ModaisQuadro.jsx';
import BarraQuadroMovel from './BarraQuadroMovel.jsx';
import { etapaLembrada, lembrarEtapa } from '../../neo/quadroMovelEtapa.js';
import { qtd } from '../../dados/texto.js';

/* GenericBoard do RainByte: quadro de um departamento, com
   colunas próprias (nome, limite, entrega), cards com
   responsáveis e prazo, arquivamento e histórico. */

const ORDEM_PRIO = { alta: 0, media: 1, baixa: 2 };
const ORDENS_CARD = [
  { value: 'manual', label: 'Do jeito que está' },
  { value: 'prioridade', label: 'Prioridade' },
  { value: 'prazo', label: 'Prazo' },
  { value: 'responsavel', label: 'Responsável' },
];

export default function QuadroGenerico({ quadro, nav, canal, onAviso, seletor, acoesHub, trocar }) {
  const [termo, setTermo] = useState('');
  const [soMeus, setSoMeus] = useState(false);
  const [soAtrasados, setSoAtrasados] = useState(false);
  const [filtros, setFiltros] = useState(FILTROS_VAZIOS);
  const [modal, setModal] = useState(null); // {tipo, ...}
  const [arrastando, setArrastando] = useState(null);
  const [alvo, setAlvo] = useState(null);
  // Celular: uma coluna por vez e "Mover para…" (NcQuadroMovel).
  const { estreita } = useComposicao();
  const [etapaMovel, setEtapaMovel] = useState(null);
  const [movendo, setMovendo] = useState(null);

  const colunas = colunasDe(quadro);
  const todos = quadro.cards || [];
  const cards = todos.filter((c) => !c.arquivada_em);
  const arquivados = todos.filter((c) => c.arquivada_em);
  const final = colunas.find((c) => c.final);
  const concluidos = final ? cards.filter((c) => c.coluna_id === final.id).length : 0;
  const atrasado = (c, col) => !col?.final && (diasAte(c.prazo) ?? 0) < 0;

  const passa = (c, col) => {
    const t = termo.trim().toLowerCase();
    if (t && !`${c.titulo} ${responsaveisDe(c).map(nomeColaborador).join(' ')} ${c.descricao || ''}`.toLowerCase().includes(t)) return false;
    if (soMeus && !ehResponsavel(c, eu())) return false;
    if (soAtrasados && !atrasado(c, col)) return false;
    if (filtros.responsavel && !ehResponsavel(c, filtros.responsavel)) return false;
    if (!filtros.prioridades.includes(c.prioridade || 'media')) return false;
    return true;
  };
  const ordenar = (arr) => {
    const a = cardsNaOrdem(arr);
    if (filtros.ordem === 'prioridade') a.sort((x, y) => (ORDEM_PRIO[x.prioridade] ?? 9) - (ORDEM_PRIO[y.prioridade] ?? 9));
    if (filtros.ordem === 'prazo') a.sort((x, y) => (chaveBR(x.prazo) || '99999999').localeCompare(chaveBR(y.prazo) || '99999999'));
    if (filtros.ordem === 'responsavel') a.sort((x, y) => nomeColaborador(responsaveisDe(x)[0]).localeCompare(nomeColaborador(responsaveisDe(y)[0])));
    return a;
  };
  const filtrosAtivos = useMemo(() => [filtros.responsavel, filtros.prioridades.length < 3, filtros.ordem !== 'manual'].filter(Boolean).length, [filtros]);

  function mover(card, colunaId, { desfazer = false } = {}) {
    const de = card.coluna_id;
    const r = moverCard(quadro, card, colunaId);
    const texto = `"${card.titulo}" foi para ${colunas.find((c) => c.id === colunaId)?.nome}.`;
    if (r.motivo) onAviso(r.motivo);
    else if (r.ok && desfazer) {
      // Desfazer = mover de volta, pela mesma regra (limite da coluna).
      onAviso({
        texto,
        acao: {
          rotulo: 'Desfazer',
          onClick: () => {
            const q = store.get('quadros', quadro.id);
            const atual = (q?.cards || []).find((c) => c.id === card.id);
            if (!q || !atual) return;
            const v = moverCard(q, atual, de);
            onAviso(v.motivo || `"${card.titulo}" voltou para ${colunas.find((c) => c.id === de)?.nome}.`);
          },
        },
      });
    } else if (r.ok) onAviso(texto);
  }

  /* Soltar sobre um card: entra antes dele (ordem manual). */
  function soltarSobre(alvoCard) {
    const card = cards.find((c) => c.id === arrastando);
    if (!card || card.id === alvoCard.id) return;
    if (card.coluna_id !== alvoCard.coluna_id) {
      const r = moverCard(quadro, card, alvoCard.coluna_id);
      if (r.motivo) { onAviso(r.motivo); return; }
      if (!r.ok) return;
    }
    reordenarCard(quadro, { ...card, coluna_id: alvoCard.coluna_id }, alvoCard.id);
    if (filtros.ordem !== 'manual') onAviso('A nova posição vale na ordem manual ("Do jeito que está").');
  }

  const fechar = () => setModal(null);

  /* ---------- celular: uma coluna por vez ---------- */
  const etapasMovel = colunas.map((col) => {
    const lista = cards.filter((c) => c.coluna_id === col.id);
    return { id: col.id, nome: col.nome, total: lista.length, wip: Number(col.wip) || 0, alerta: lista.filter((c) => atrasado(c, col)).length };
  });
  const etapaAtual = etapaMovel && colunas.some((c) => c.id === etapaMovel)
    ? etapaMovel
    : etapaLembrada(quadro.id, colunas, cards.filter((c) => ehResponsavel(c, eu())));
  const trocarEtapa = (id) => { setEtapaMovel(id); lembrarEtapa(quadro.id, id); };
  const acoesQuadro = [
    { id: 'coluna', nome: 'Nova coluna', Icon: Columns3, onClick: () => setModal({ tipo: 'etapa', coluna: null }) },
    { id: 'arquivar', nome: 'Arquivar concluídos', Icon: Archive, onClick: () => setModal({ tipo: 'arquivar' }) },
    { id: 'historico', nome: `Histórico${arquivados.length ? ` (${arquivados.length})` : ''}`, Icon: History, onClick: () => setModal({ tipo: 'historico' }) },
    ...acoesHub,
  ];
  const quadroMovel = colunas.length ? (
    <NcQuadroMovel
      rotulo={`Colunas do quadro ${quadro.nome}`}
      etapas={etapasMovel}
      atual={etapaAtual}
      onTrocar={trocarEtapa}
      onSoltar={(id, etapa) => { const c = cards.find((x) => x.id === id); if (c) mover(c, etapa, { desfazer: true }); }}
      renderEtapa={(e) => {
        const col = colunas.find((c) => c.id === e.id);
        const lista = cards.filter((c) => c.coluna_id === e.id);
        const visiveis = ordenar(lista.filter((c) => passa(c, col)));
        if (!visiveis.length) {
          return <NcEmpty title="Nada aqui">{lista.length ? `${lista.length} ${qtd(lista.length, 'escondido', 'escondidos')} pelos filtros.` : 'Use “Mover” num card de outra coluna, ou crie um card aqui.'}</NcEmpty>;
        }
        return (
          <>
            {visiveis.map((c) => (
              <NcCartaoMovel
                key={c.id}
                id={c.id}
                titulo={c.titulo}
                meta={(
                  <>
                    <NcTag tone={TONS_PRIORIDADE[c.prioridade]}>{NOMES_PRIORIDADE[c.prioridade] || 'Média'}</NcTag>
                    {atrasado(c, col) && <NcTag tone="coral" dot>Atrasado</NcTag>}
                    {!col.final && diasParada(c) >= 7 && <NcTag tone="orange">parado há {diasParada(c)}d</NcTag>}
                  </>
                )}
                rodape={<span className={atrasado(c, col) ? 'atrasada' : ''}>{c.prazo || 'Sem prazo'}</span>}
                lado={responsaveisDe(c).length ? <NcAvatars ids={responsaveisDe(c)} resolve={iniciais} /> : null}
                onAbrir={() => setModal({ tipo: 'card', card: c })}
                onMover={() => setMovendo(c)}
                moverRotulo={`Mover ${c.titulo} para outra coluna`}
              />
            ))}
            {visiveis.length < lista.length && <small>{lista.length - visiveis.length} {qtd(lista.length - visiveis.length, 'escondido', 'escondidos')} pelos filtros</small>}
          </>
        );
      }}
    />
  ) : null;

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title={quadro.nome}
          subtitle={`Quadro de ${quadro.departamento || 'todos os times'} — ${cards.length} card${cards.length === 1 ? '' : 's'}, ${concluidos} concluído${concluidos === 1 ? '' : 's'}.`}
        />
        <NcPanel
          flush
          toolbar={estreita && trocar ? (
            <BarraQuadroMovel
              quadroNome={quadro.nome}
              quadros={trocar.opcoes}
              quadroAtual={quadro.id}
              onTrocarQuadro={trocar.onTrocar}
              termo={termo}
              onTermo={setTermo}
              rotuloBusca="Buscar cards"
              rapidos={[
                { id: 'meus', label: 'Só os meus', active: soMeus, onClick: () => setSoMeus((v) => !v) },
                { id: 'atrasados', label: 'Atrasados', active: soAtrasados, onClick: () => setSoAtrasados((v) => !v) },
              ]}
              filtrosAtivos={filtrosAtivos}
              onMaisFiltros={() => setModal({ tipo: 'filtros' })}
              mais={<NcMore rotulo={`o quadro ${quadro.nome}`} acoes={acoesQuadro} />}
            />
          ) : (
            <>
              {seletor}
              <NcSearch value={termo} onChange={setTermo} placeholder="Buscar card" label="Buscar cards" />
              <div className="nc-chips">
                <NcChip active={soMeus} onClick={() => setSoMeus((v) => !v)}>Só os meus</NcChip>
                <NcChip active={soAtrasados} onClick={() => setSoAtrasados((v) => !v)}>Atrasados</NcChip>
                <NcChip Icon={SlidersHorizontal} active={filtrosAtivos > 0} onClick={() => setModal({ tipo: 'filtros' })}>
                  {filtrosAtivos ? `Filtros (${filtrosAtivos})` : 'Filtros'}
                </NcChip>
              </div>
              <NcSpacer />
              <NcMore
                rotulo={`o quadro ${quadro.nome}`}
                acoes={acoesQuadro}
              />
            </>
          )}
        >
          {estreita && quadroMovel ? quadroMovel : (
          <div className="nc-board nc-pane">
            {colunas.map((col) => {
              const lista = cards.filter((c) => c.coluna_id === col.id);
              const visiveis = ordenar(lista.filter((c) => passa(c, col)));
              const wip = Number(col.wip) || 0;
              const cheia = wip > 0 && lista.length >= wip;
              return (
                <div
                  className={`nc-col${alvo === col.id ? ' alvo' : ''}`}
                  key={col.id}
                  onDragOver={(e) => { e.preventDefault(); if (alvo !== col.id) setAlvo(col.id); }}
                  onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAlvo(null); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    mover(cards.find((c) => c.id === arrastando), col.id);
                    setArrastando(null);
                    setAlvo(null);
                  }}
                >
                  <div className="nc-col-head">
                    {col.final && <CheckCheck strokeWidth={1.9} aria-label="Coluna de entrega" className="nc-icon green" />}
                    <strong>{col.nome}</strong>
                    {wip ? (
                      <span className={`nc-wip${cheia ? ' cheio' : ''}`}>{lista.length} de {wip}{cheia ? ' · cheia' : ''}</span>
                    ) : (
                      <span className="nc-count">{lista.length}</span>
                    )}
                    <NcSpacer />
                    <NcMore
                      rotulo={`a coluna ${col.nome}`}
                      acoes={[
                        { id: 'novo', nome: 'Novo card aqui', Icon: Plus, onClick: () => setModal({ tipo: 'card', colunaId: col.id }) },
                        { id: 'config', nome: 'Configurar coluna', Icon: Settings2, onClick: () => setModal({ tipo: 'etapa', coluna: col }) },
                      ]}
                    />
                  </div>
                  <div className="nc-col-body">
                    {visiveis.length === 0 ? (
                      <NcEmpty title="Nada aqui">{lista.length ? `${lista.length} ${qtd(lista.length, 'escondido', 'escondidos')} pelos filtros.` : 'Arraste um card para esta coluna.'}</NcEmpty>
                    ) : (
                      visiveis.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          draggable="true"
                          className={`nc-card${arrastando === c.id ? ' arrastando' : ''}`}
                          aria-label={`${c.titulo}, em ${col.nome}. Abrir.`}
                          onDragStart={(e) => { setArrastando(c.id); e.dataTransfer.effectAllowed = 'move'; }}
                          onDragEnd={() => { setArrastando(null); setAlvo(null); }}
                          onDragOver={(e) => { e.preventDefault(); if (alvo !== col.id) setAlvo(col.id); }}
                          onDrop={(e) => { e.preventDefault(); e.stopPropagation(); soltarSobre(c); setArrastando(null); setAlvo(null); }}
                          onClick={() => setModal({ tipo: 'card', card: c })}
                        >
                          <span className="nc-card-title">{c.titulo}</span>
                          <span className="nc-card-meta">
                            <NcTag tone={TONS_PRIORIDADE[c.prioridade]}>{NOMES_PRIORIDADE[c.prioridade] || 'Média'}</NcTag>
                            {atrasado(c, col) && <NcTag tone="coral" dot>Atrasado</NcTag>}
                            {!col.final && diasParada(c) >= 7 && <NcTag tone="orange"><Hourglass strokeWidth={1.9} aria-hidden="true" /> parado há {diasParada(c)}d</NcTag>}
                          </span>
                          <span className="nc-card-foot">
                            {responsaveisDe(c).length ? <NcAvatars ids={responsaveisDe(c)} resolve={iniciais} /> : <span>Sem responsável</span>}
                            <NcSpacer />
                            <span className={atrasado(c, col) ? 'atrasada' : ''}>{c.prazo || 'Sem prazo'}</span>
                          </span>
                        </button>
                      ))
                    )}
                    {visiveis.length > 0 && visiveis.length < lista.length && <small>{lista.length - visiveis.length} {qtd(lista.length - visiveis.length, 'escondido', 'escondidos')} pelos filtros</small>}
                  </div>
                </div>
              );
            })}
            {colunas.length === 0 && (
              <NcEmpty Icon={Columns3} title="Quadro sem colunas">
                Use o menu do quadro para criar a primeira coluna.
                <NcButton size="sm" Icon={Columns3} onClick={() => setModal({ tipo: 'etapa', coluna: null })}>Criar coluna</NcButton>
              </NcEmpty>
            )}
          </div>
          )}
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{ Icon: KanbanSquare, title: `${quadro.nome} — ${cards.length} card${cards.length === 1 ? '' : 's'}`, subtitle: `${concluidos} concluído${concluidos === 1 ? '' : 's'} · ${quadro.departamento || 'todos os times'}` }}
        action={estreita && colunas.length
          ? { Icon: Plus, title: 'Novo card', subtitle: `Entra em ${colunas.find((c) => c.id === etapaAtual)?.nome || colunas[0].nome}`, onClick: () => setModal({ tipo: 'card', colunaId: etapaAtual || colunas[0].id }) }
          : { Icon: Plus, title: 'Novo card', subtitle: colunas[0] ? `Entra em ${colunas[0].nome}` : 'Crie uma coluna antes', onClick: () => (colunas.length ? setModal({ tipo: 'card', colunaId: colunas[0].id }) : setModal({ tipo: 'etapa', coluna: null })) }}
      />

      {movendo && (
        <NcMoverPara
          titulo={`“${movendo.titulo}”`}
          etapas={etapasMovel}
          atual={movendo.coluna_id}
          onEscolher={(id) => { const c = movendo; setMovendo(null); mover(c, id, { desfazer: true }); }}
          onClose={() => setMovendo(null)}
        />
      )}

      {modal?.tipo === 'filtros' && (
        <ModalFiltros filtros={filtros} comProjeto={false} ordens={ORDENS_CARD} onAplicar={(f) => { setFiltros(f); fechar(); }} onClose={fechar} />
      )}

      {modal?.tipo === 'card' && (
        <ModalCard
          colunas={colunas}
          colunaInicial={modal.colunaId}
          card={modal.card}
          onClose={fechar}
          onApagar={modal.card ? () => { apagarCard(quadro, modal.card); fechar(); onAviso('Card apagado.'); } : undefined}
          onSalvar={(dados) => {
            if (modal.card) {
              const mudouColuna = dados.coluna_id !== modal.card.coluna_id;
              salvarCard(quadro, modal.card, { ...dados, coluna_id: modal.card.coluna_id });
              if (mudouColuna) mover({ ...modal.card, ...dados, coluna_id: modal.card.coluna_id }, dados.coluna_id);
              else onAviso('Card salvo.');
            } else {
              criarCard(quadro, dados);
              onAviso(`"${dados.titulo}" entrou no quadro.`);
            }
            fechar();
          }}
        />
      )}

      {modal?.tipo === 'etapa' && (
        <ModalEtapa
          coluna={modal.coluna}
          mostrarFinal
          onClose={fechar}
          onApagar={modal.coluna ? () => { const erro = apagarColuna(quadro, modal.coluna); onAviso(erro || 'Coluna apagada.'); fechar(); } : undefined}
          onSalvar={(patch) => { salvarColuna(quadro, modal.coluna, patch); onAviso(modal.coluna ? 'Coluna atualizada.' : 'Coluna criada.'); fechar(); }}
        />
      )}

      {modal?.tipo === 'arquivar' && (
        <NcModal
          title="Arquivar os concluídos?"
          description="Os cards da coluna de entrega saem do quadro e ficam no histórico, de onde podem voltar."
          fecharLabel="Não, deixar no quadro"
          acaoLabel="Sim, arquivar"
          acao={() => { const r = arquivarCardsConcluidos(quadro); onAviso(r.motivo || `${r.n} ${qtd(r.n, 'card arquivado', 'cards arquivados')} — veja no histórico.`); fechar(); }}
          onClose={fechar}
        />
      )}

      {modal?.tipo === 'historico' && (
        <ModalHistorico
          titulo={`Histórico — ${quadro.nome}`}
          itens={arquivados.map((c) => itemDeHistorico(c))}
          arquivo={`historico-${String(quadro.nome || 'quadro').toLowerCase().replace(/\s+/g, '-')}`}
          onRestaurar={(item) => { restaurarCard(quadro, todos.find((c) => c.id === item.id)); onAviso('Card de volta ao quadro.'); }}
          onClose={fechar}
        />
      )}
    </>
  );
}
