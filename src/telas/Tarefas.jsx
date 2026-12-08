import React, { useEffect, useMemo, useState } from 'react';
import {
  KanbanSquare, Plus, Archive, History, SlidersHorizontal, Settings2, LayoutTemplate, Trash2, SquarePlus, Hourglass, Rocket,
} from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSearch, NcChip, NcSpacer, NcTag, NcAvatars, NcEmpty, NcDock, NcModal, NcSelect,
  NcQuadroMovel, NcCartaoMovel, NcMoverPara, useComposicao,
} from '../neo';
import { NcMore } from '../neo/NcMore.jsx';
import {
  useCollection, store, iniciais, ehAtrasada, progressoDe, nomeColaborador, nomeProjeto, nomeCliente,
} from '../dados/store.js';
import { chaveBR } from '../dados/datas.js';
import ModalTarefa, { TONS_PRIORIDADE, NOMES_PRIORIDADE } from '../app/ModalTarefa.jsx';
import {
  responsaveisDe, ehResponsavel, eu, arquivada, moverNoQuadro, arquivarConcluidas, restaurarTarefa,
  autoArquivar, alertasAutomaticos, diasParada, naOrdem, reordenarNaEtapa, deslocarNaEtapa, apagarTarefa,
} from './tarefas/regras.js';
import ModalDeploy from './tarefas/ModalDeploy.jsx';
import { listaModelos, criarQuadro, quadrosVisiveis, salvarModelo, apagarModelo } from './tarefas/quadros.js';
import {
  ModalEtapa, ModalFiltros, ModalHistorico, ModalNovoQuadro, ModalModelos, ModalConfigQuadro, itemDeHistorico, FILTROS_VAZIOS,
} from './tarefas/ModaisQuadro.jsx';
import DetalheTarefa from './tarefas/DetalheTarefa.jsx';
import QuadroGenerico from './tarefas/QuadroGenerico.jsx';
import BarraQuadroMovel from './tarefas/BarraQuadroMovel.jsx';
import { etapaLembrada, lembrarEtapa } from '../neo/quadroMovelEtapa.js';
import { qtd } from '../dados/texto.js';

/* O quadro do time (KanbanHub): o quadro de Desenvolvimento,
   ligado a Projetos, e os quadros de cada departamento.
   Arrastar entre colunas, ou abrir o card e escolher a etapa —
   teclado e ponteiro fazem a mesma coisa. A coluna cheia (WIP)
   não recebe card. O progresso do dock é DERIVADO do quadro. */

const ORDEM_PRIO = { alta: 0, media: 1, baixa: 2 };
const clienteDa = (t) => t.cliente_id || store.get('projetos', t.projeto_id)?.cliente_id || '';

export default function Tarefas({ nav, onAviso, onIr, canal, param }) {
  const tarefas = useCollection('tarefas');
  const colunas = useCollection('colunas');
  const quadrosTodos = useCollection('quadros');
  const modelosColecao = useCollection('modelos_quadro');
  const deploys = useCollection('deploys');

  useEffect(() => {
    const n = autoArquivar();
    if (n) onAviso(n === 1 ? 'Uma tarefa concluída há tempo foi para o histórico.' : `${n} tarefas concluídas há tempo foram para o histórico.`);
    alertasAutomaticos();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [quadroId, setQuadroId] = useState('dev');
  const [termo, setTermo] = useState('');
  const [soMinhas, setSoMinhas] = useState(false);
  const [soAtrasadas, setSoAtrasadas] = useState(param === 'atrasadas');
  const [filtros, setFiltros] = useState(FILTROS_VAZIOS);
  const ehNovo = param === 'novo' || param === 'nova';
  const [aberta, setAberta] = useState(ehNovo || param === 'atrasadas' ? null : (param || null));
  const [editando, setEditando] = useState(ehNovo ? { nova: true } : null); // null | {nova, coluna_id} | tarefa
  const [apagar, setApagar] = useState(null);
  const [modal, setModal] = useState(null); // filtros | etapa | arquivar | historico | novo-quadro | modelos | config-quadro | apagar-quadro
  const [arrastando, setArrastando] = useState(null);
  const [alvo, setAlvo] = useState(null);
  const [deployDe, setDeployDe] = useState(null); // tarefa recém-entregue sem deploy
  // Celular: uma etapa por vez (NcQuadroMovel) e "Mover para…" no lugar de arrastar.
  const { estreita } = useComposicao();
  const [etapaMovel, setEtapaMovel] = useState(null);
  const [movendo, setMovendo] = useState(null);

  const quadros = quadrosVisiveis(quadrosTodos);
  const modelos = listaModelos(modelosColecao);
  const quadro = quadros.find((q) => q.id === quadroId) || null;

  const ativas = tarefas.filter((t) => !arquivada(t));
  const historico = tarefas.filter(arquivada);

  const filtradas = useMemo(() => {
    const t = termo.trim().toLowerCase();
    return ativas.filter((x) => {
      if (t && !`${x.codigo} ${x.titulo} ${x.descricao || ''} ${(x.tags || []).join(' ')} ${responsaveisDe(x).map(nomeColaborador).join(' ')}`.toLowerCase().includes(t)) return false;
      if (soMinhas && !ehResponsavel(x, eu())) return false;
      if (soAtrasadas && !ehAtrasada(x)) return false;
      if (filtros.projeto && x.projeto_id !== filtros.projeto) return false;
      if (filtros.cliente && clienteDa(x) !== filtros.cliente) return false;
      if (filtros.responsavel && !ehResponsavel(x, filtros.responsavel)) return false;
      if (!filtros.prioridades.includes(x.prioridade || 'media')) return false;
      return true;
    });
  }, [ativas, termo, soMinhas, soAtrasadas, filtros]);

  const ordenar = (lista) => {
    const a = naOrdem(lista);
    if (filtros.ordem === 'prioridade') a.sort((x, y) => (ORDEM_PRIO[x.prioridade] ?? 9) - (ORDEM_PRIO[y.prioridade] ?? 9));
    if (filtros.ordem === 'prazo') a.sort((x, y) => (chaveBR(x.prazo) || '99999999').localeCompare(chaveBR(y.prazo) || '99999999'));
    if (filtros.ordem === 'responsavel') a.sort((x, y) => nomeColaborador(responsaveisDe(x)[0]).localeCompare(nomeColaborador(responsaveisDe(y)[0])));
    if (filtros.ordem === 'cliente') a.sort((x, y) => nomeCliente(clienteDa(x) || null).localeCompare(nomeCliente(clienteDa(y) || null)));
    return a;
  };
  const filtrosAtivos = [filtros.projeto, filtros.cliente, filtros.responsavel, filtros.prioridades.length < 3, filtros.ordem !== 'manual'].filter(Boolean).length;

  const progresso = progressoDe(tarefas);
  const atrasadas = ativas.filter(ehAtrasada).length;
  const tarefa = tarefas.find((t) => t.id === aberta) || null;

  function mover(t, colunaId, { desfazer = false } = {}) {
    const de = t.coluna_id;
    const r = moverNoQuadro(t, colunaId);
    const texto = `${t.codigo} foi para ${colunas.find((c) => c.id === colunaId)?.nome}.`;
    if (r.motivo) onAviso(r.motivo);
    else if (r.ok && desfazer) {
      // Desfazer passa pela MESMA regra (limite, histórico): é um movimento de volta.
      onAviso({
        texto,
        acao: {
          rotulo: 'Desfazer',
          onClick: () => {
            const v = moverNoQuadro(store.get('tarefas', t.id), de);
            onAviso(v.motivo || `${t.codigo} voltou para ${colunas.find((c) => c.id === de)?.nome}.`);
          },
        },
      });
    } else if (r.ok) onAviso(texto);
    if (r.pedirDeploy) setDeployDe(r.tarefa);
    return r.ok;
  }

  /* Soltar sobre um card: entra antes dele (ordem manual). */
  function soltarSobre(alvoCard) {
    const t = tarefas.find((x) => x.id === arrastando);
    if (!t || t.id === alvoCard.id) return;
    if (t.coluna_id !== alvoCard.coluna_id && !mover(t, alvoCard.coluna_id)) return;
    reordenarNaEtapa(t, alvoCard.id);
    if (filtros.ordem !== 'manual') onAviso('A nova posição vale na ordem manual ("Do jeito que está").');
  }

  const qtdDeploys = (t) => deploys.filter((d) => d.tarefa_id === t.id).length;

  function proximaColuna(t) {
    const i = colunas.findIndex((c) => c.id === t.coluna_id);
    return colunas[i + 1] || null;
  }

  const fechar = () => setModal(null);

  /* ---- seletor de quadro + ações do hub (as mesmas nos dois tipos) ---- */
  const seletor = (
    <NcSelect
      compacto
      label="Qual quadro?"
      value={quadro ? quadro.id : 'dev'}
      onChange={setQuadroId}
      options={[{ value: 'dev', label: 'Desenvolvimento' }, ...quadros.map((q) => ({ value: q.id, label: q.nome }))]}
    />
  );
  const acoesHub = [
    { id: 'novo-quadro', nome: 'Novo quadro', Icon: SquarePlus, onClick: () => setModal('novo-quadro') },
    { id: 'modelos', nome: 'Modelos de quadro', Icon: LayoutTemplate, onClick: () => setModal('modelos') },
    ...(quadro ? [
      { id: 'config-quadro', nome: 'Configurar este quadro', Icon: Settings2, onClick: () => setModal('config-quadro') },
      { id: 'apagar-quadro', nome: 'Apagar este quadro', Icon: Trash2, perigosa: true, onClick: () => setModal('apagar-quadro') },
    ] : []),
  ];

  const modaisHub = (
    <>
      {modal === 'novo-quadro' && (
        <ModalNovoQuadro
          modelos={modelos}
          onGerenciar={() => setModal('modelos')}
          onClose={fechar}
          onCriar={(dados) => { const q = criarQuadro(dados); setQuadroId(q.id); fechar(); onAviso(`Quadro ${q.nome} criado.`); }}
        />
      )}
      {modal === 'modelos' && (
        <ModalModelos
          modelos={modelos}
          onClose={fechar}
          onAdicionar={(m) => { salvarModelo(m); onAviso(`Modelo ${m.nome} adicionado.`); }}
          onApagar={(m) => { apagarModelo(m); onAviso(`Modelo ${m.nome} apagado.`); }}
        />
      )}
      {modal === 'config-quadro' && quadro && (
        <ModalConfigQuadro quadro={quadro} onClose={fechar} onSalvar={(patch) => { store.update('quadros', quadro.id, patch); fechar(); onAviso('Quadro atualizado.'); }} />
      )}
      {modal === 'apagar-quadro' && quadro && (
        <NcModal
          title={`Apagar o quadro ${quadro.nome}?`}
          description={`Saem junto as ${(quadro.colunas || []).length} colunas e os ${(quadro.cards || []).length} cards. Isso não volta atrás.`}
          fecharLabel="Não, manter o quadro"
          acaoLabel="Sim, apagar"
          acao={() => { store.remove('quadros', quadro.id); setQuadroId('dev'); fechar(); onAviso(`Quadro ${quadro.nome} apagado.`); }}
          onClose={fechar}
        />
      )}
    </>
  );

  if (quadro) {
    return (
      <>
        <QuadroGenerico
          key={quadro.id} quadro={quadro} nav={nav} canal={canal} onAviso={onAviso} seletor={seletor} acoesHub={acoesHub}
          trocar={{ opcoes: [{ value: 'dev', label: 'Desenvolvimento' }, ...quadros.map((q) => ({ value: q.id, label: q.nome }))], onTrocar: setQuadroId }}
        />
        {modaisHub}
      </>
    );
  }

  /* ---------- celular: uma etapa por vez ---------- */
  const etapasMovel = colunas.map((col) => {
    const daColuna = ativas.filter((t) => t.coluna_id === col.id);
    return { id: col.id, nome: col.nome, total: daColuna.length, wip: Number(col.wip) || 0, alerta: daColuna.filter(ehAtrasada).length };
  });
  const etapaAtual = etapaMovel && colunas.some((c) => c.id === etapaMovel)
    ? etapaMovel
    : etapaLembrada('dev', colunas, ativas.filter((t) => ehResponsavel(t, eu())));
  const trocarEtapa = (id) => { setEtapaMovel(id); lembrarEtapa('dev', id); };
  const nomeEtapa = (id) => colunas.find((c) => c.id === id)?.nome || 'A fazer';
  const acoesQuadro = [
    { id: 'arquivar', nome: 'Arquivar concluídas', Icon: Archive, onClick: () => setModal('arquivar') },
    { id: 'historico', nome: `Histórico${historico.length ? ` (${historico.length})` : ''}`, Icon: History, onClick: () => setModal('historico') },
    ...acoesHub,
  ];

  const quadroMovel = (
    <NcQuadroMovel
      rotulo="Etapas do quadro de Desenvolvimento"
      etapas={etapasMovel}
      atual={etapaAtual}
      onTrocar={trocarEtapa}
      onSoltar={(id, etapa) => { const t = tarefas.find((x) => x.id === id); if (t) mover(t, etapa, { desfazer: true }); }}
      renderEtapa={(e) => {
        const daColuna = ativas.filter((t) => t.coluna_id === e.id);
        const visiveis = ordenar(filtradas.filter((t) => t.coluna_id === e.id));
        if (!visiveis.length) {
          return (
            <NcEmpty title="Nada aqui">
              {daColuna.length ? `${daColuna.length} ${qtd(daColuna.length, 'escondida', 'escondidas')} pelos filtros.` : 'Use “Mover” num card de outra etapa, ou crie uma tarefa aqui.'}
            </NcEmpty>
          );
        }
        return (
          <>
            {visiveis.map((t) => {
              const ids = responsaveisDe(t);
              return (
                <NcCartaoMovel
                  key={t.id}
                  id={t.id}
                  titulo={t.titulo}
                  selecionado={aberta === t.id}
                  meta={(
                    <>
                      <NcTag tone={TONS_PRIORIDADE[t.prioridade]}>{NOMES_PRIORIDADE[t.prioridade]}</NcTag>
                      {ehAtrasada(t) && <NcTag tone="coral" dot>Atrasada</NcTag>}
                      {diasParada(t) >= 7 && <NcTag tone="orange">parada há {diasParada(t)}d</NcTag>}
                    </>
                  )}
                  rodape={(
                    <>
                      <span>{t.codigo}</span>
                      <span className={ehAtrasada(t) ? 'atrasada' : ''}>{t.prazo || 'Sem prazo'}</span>
                    </>
                  )}
                  lado={ids.length ? <NcAvatars ids={ids} resolve={iniciais} /> : null}
                  onAbrir={() => setAberta(t.id)}
                  onMover={() => setMovendo(t)}
                  moverRotulo={`Mover ${t.codigo} para outra etapa`}
                />
              );
            })}
            {visiveis.length < daColuna.length && <small>{daColuna.length - visiveis.length} {qtd(daColuna.length - visiveis.length, 'escondida', 'escondidas')} pelos filtros</small>}
          </>
        );
      }}
    />
  );

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title="Tarefas"
          subtitle={estreita ? 'Uma etapa por vez: deslize a lista ou toque na etapa.' : 'Arraste os cards entre as etapas, ou abra um card para mudar tudo de uma vez.'}
        />

        <NcPanel
          flush
          toolbar={estreita ? (
            <BarraQuadroMovel
              quadroNome="Desenvolvimento"
              quadros={[{ value: 'dev', label: 'Desenvolvimento' }, ...quadros.map((q) => ({ value: q.id, label: q.nome }))]}
              quadroAtual="dev"
              onTrocarQuadro={setQuadroId}
              termo={termo}
              onTermo={setTermo}
              rapidos={[
                { id: 'minhas', label: 'Só as minhas', active: soMinhas, onClick: () => setSoMinhas((v) => !v) },
                { id: 'atrasadas', label: 'Atrasadas', active: soAtrasadas, onClick: () => setSoAtrasadas((v) => !v) },
              ]}
              filtrosAtivos={filtrosAtivos}
              onMaisFiltros={() => setModal('filtros')}
              mais={<NcMore rotulo="o quadro de Desenvolvimento" acoes={acoesQuadro} />}
            />
          ) : (
            <>
              {seletor}
              <NcSearch value={termo} onChange={setTermo} placeholder="Buscar por código, nome ou etiqueta" label="Buscar tarefas" />
              <div className="nc-chips">
                <NcChip active={soMinhas} onClick={() => setSoMinhas((v) => !v)}>Só as minhas</NcChip>
                <NcChip active={soAtrasadas} onClick={() => setSoAtrasadas((v) => !v)}>Atrasadas</NcChip>
                <NcChip Icon={SlidersHorizontal} active={filtrosAtivos > 0} onClick={() => setModal('filtros')}>
                  {filtrosAtivos ? `Filtros (${filtrosAtivos})` : 'Filtros'}
                </NcChip>
              </div>
              <NcSpacer />
              <NcMore
                rotulo="o quadro de Desenvolvimento"
                acoes={acoesQuadro}
              />
            </>
          )}
        >
          {estreita ? quadroMovel : (
          <div className="nc-board nc-pane">
            {colunas.map((col) => {
              const daColuna = ativas.filter((t) => t.coluna_id === col.id);
              const visiveis = ordenar(filtradas.filter((t) => t.coluna_id === col.id));
              const wip = Number(col.wip) || 0;
              const cheia = wip > 0 && daColuna.length >= wip;
              return (
                <div
                  className={`nc-col${alvo === col.id ? ' alvo' : ''}`}
                  key={col.id}
                  onDragOver={(e) => { e.preventDefault(); if (alvo !== col.id) setAlvo(col.id); }}
                  onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAlvo(null); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    mover(tarefas.find((t) => t.id === arrastando), col.id);
                    setArrastando(null);
                    setAlvo(null);
                  }}
                >
                  <div className="nc-col-head">
                    <strong>{col.nome}</strong>
                    {wip ? (
                      <span className={`nc-wip${cheia ? ' cheio' : ''}`}>{daColuna.length} de {wip}{cheia ? ' · cheia' : ''}</span>
                    ) : (
                      <span className="nc-count">{daColuna.length}</span>
                    )}
                    <NcSpacer />
                    <NcMore
                      rotulo={`a etapa ${col.nome}`}
                      acoes={[
                        { id: 'nova', nome: 'Nova tarefa aqui', Icon: Plus, onClick: () => setEditando({ nova: true, coluna_id: col.id }) },
                        { id: 'config', nome: 'Configurar etapa', Icon: Settings2, onClick: () => setModal({ tipo: 'etapa', coluna: col }) },
                      ]}
                    />
                  </div>
                  <div className="nc-col-body">
                    {visiveis.length === 0 ? (
                      <NcEmpty title="Nada aqui">
                        {daColuna.length ? `${daColuna.length} ${qtd(daColuna.length, 'escondida', 'escondidas')} pelos filtros.` : 'Arraste um card para esta etapa.'}
                      </NcEmpty>
                    ) : (
                      visiveis.map((t) => {
                        const parada = diasParada(t);
                        const ids = responsaveisDe(t);
                        return (
                          <button
                            key={t.id}
                            type="button"
                            draggable="true"
                            className={`nc-card${arrastando === t.id ? ' arrastando' : ''}`}
                            aria-selected={aberta === t.id}
                            aria-label={`${t.codigo} ${t.titulo}, em ${col.nome}. Abrir.`}
                            onDragStart={(e) => { setArrastando(t.id); e.dataTransfer.effectAllowed = 'move'; }}
                            onDragEnd={() => { setArrastando(null); setAlvo(null); }}
                            onDragOver={(e) => { e.preventDefault(); if (alvo !== col.id) setAlvo(col.id); }}
                            onDrop={(e) => { e.preventDefault(); e.stopPropagation(); soltarSobre(t); setArrastando(null); setAlvo(null); }}
                            onClick={() => setAberta(t.id)}
                          >
                            <span className="nc-card-title">{t.titulo}</span>
                            <span className="nc-card-meta">
                              <NcTag tone={TONS_PRIORIDADE[t.prioridade]}>{NOMES_PRIORIDADE[t.prioridade]}</NcTag>
                              {ehAtrasada(t) && <NcTag tone="coral" dot>Atrasada</NcTag>}
                              {parada >= 7 && <NcTag tone="orange"><Hourglass strokeWidth={1.9} aria-hidden="true" /> parada há {parada}d</NcTag>}
                              {(t.tags || []).slice(0, 2).map((tg) => <NcTag key={tg} tone="purple">{tg}</NcTag>)}
                              {qtdDeploys(t) > 0 && <NcTag tone="green"><Rocket strokeWidth={1.9} aria-hidden="true" /> {qtdDeploys(t)} deploy{qtdDeploys(t) === 1 ? '' : 's'}</NcTag>}
                            </span>
                            <span className="nc-card-foot">
                              {ids.length ? <NcAvatars ids={ids} resolve={iniciais} /> : <span>Sem responsável</span>}
                              <span>{t.codigo}</span>
                              <NcSpacer />
                              <span className={ehAtrasada(t) ? 'atrasada' : ''}>{t.prazo || 'Sem prazo'}</span>
                            </span>
                          </button>
                        );
                      })
                    )}
                    {visiveis.length > 0 && visiveis.length < daColuna.length && <small>{daColuna.length - visiveis.length} {qtd(daColuna.length - visiveis.length, 'escondida', 'escondidas')} pelos filtros</small>}
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{
          Icon: KanbanSquare,
          title: `Quadro do time — ${progresso.pct}% concluído`,
          subtitle: `${progresso.total - progresso.feitas} abertas · ${atrasadas} atrasada${atrasadas === 1 ? '' : 's'}`,
        }}
        action={estreita
          ? { Icon: Plus, title: 'Nova tarefa', subtitle: `Entra em ${nomeEtapa(etapaAtual)}`, onClick: () => setEditando({ nova: true, coluna_id: etapaAtual }) }
          : { Icon: Plus, title: 'Nova tarefa', subtitle: `Entra em ${colunas[0]?.nome || 'A fazer'}`, onClick: () => setEditando({ nova: true }) }}
      />

      {tarefa && !editando && !apagar && !modal && !deployDe && (
        <DetalheTarefa
          tarefa={tarefa}
          colunas={colunas}
          proxima={proximaColuna(tarefa)}
          onProxima={() => { if (mover(tarefa, proximaColuna(tarefa).id)) setAberta(null); }}
          onMover={(v) => mover(tarefa, v)}
          onEditar={() => setEditando(tarefa)}
          onApagar={() => setApagar(tarefa)}
          onSubir={() => { if (!deslocarNaEtapa(tarefa, -1)) onAviso('Ela já é a primeira da etapa.'); }}
          onDescer={() => { if (!deslocarNaEtapa(tarefa, 1)) onAviso('Ela já é a última da etapa.'); }}
          onIr={onIr}
          onAviso={onAviso}
          onClose={() => setAberta(null)}
        />
      )}

      {editando && (
        <ModalTarefa
          tarefa={editando.nova ? null : editando}
          inicial={{
            ...(filtros.projeto ? { projeto_id: filtros.projeto } : {}),
            ...(editando.coluna_id ? { coluna_id: editando.coluna_id } : {}),
          }}
          onClose={() => setEditando(null)}
          onSalvo={(t, nova, pedirDeploy) => {
            setEditando(null);
            onAviso(nova ? `${t.codigo} entrou no quadro.` : 'Alterações salvas.');
            if (pedirDeploy) setDeployDe(t);
          }}
        />
      )}

      {apagar && (
        <NcModal
          title={`Apagar ${apagar.codigo}?`}
          description={`“${apagar.titulo}” sai do quadro e do progresso do projeto. Isso não volta atrás.`}
          fecharLabel="Não, manter a tarefa"
          acaoLabel="Sim, apagar"
          acao={() => {
            apagarTarefa(apagar);
            onAviso(`${apagar.codigo} foi apagada.`);
            setApagar(null);
            setAberta(null);
          }}
          onClose={() => setApagar(null)}
        />
      )}

      {movendo && (
        <NcMoverPara
          titulo={`${movendo.codigo}: ${movendo.titulo}`}
          etapas={etapasMovel}
          atual={movendo.coluna_id}
          onEscolher={(id) => { const t = movendo; setMovendo(null); mover(t, id, { desfazer: true }); }}
          onClose={() => setMovendo(null)}
        />
      )}

      {deployDe && <ModalDeploy tarefa={deployDe} onAviso={onAviso} onClose={() => setDeployDe(null)} />}

      {modal === 'filtros' && (
        <ModalFiltros filtros={filtros} onAplicar={(f) => { setFiltros(f); fechar(); }} onClose={fechar} />
      )}

      {modal?.tipo === 'etapa' && (
        <ModalEtapa
          coluna={modal.coluna}
          onClose={fechar}
          onSalvar={(patch) => { store.update('colunas', modal.coluna.id, patch); fechar(); onAviso('Etapa atualizada.'); }}
        />
      )}

      {modal === 'arquivar' && (
        <NcModal
          title="Arquivar as concluídas?"
          description="Elas saem do quadro e ficam no histórico, de onde podem voltar. O progresso dos projetos não muda."
          fecharLabel="Não, deixar no quadro"
          acaoLabel="Sim, arquivar"
          acao={() => { const n = arquivarConcluidas(null); onAviso(n ? `${n} ${qtd(n, 'tarefa concluída arquivada', 'tarefas concluídas arquivadas')}.` : 'Nenhuma tarefa concluída para arquivar.'); fechar(); }}
          onClose={fechar}
        />
      )}

      {modal === 'historico' && (
        <ModalHistorico
          titulo="Histórico do quadro"
          comProjeto
          arquivo="tarefas-arquivadas"
          itens={historico.map((t) => itemDeHistorico(t, {
            projeto: t.projeto_id ? nomeProjeto(t.projeto_id) : '',
            extras: [
              ['Sprint', store.get('sprints', t.sprint_id)?.nome || '—'],
              ['Pontos', t.pontos || 0],
              ['Release', store.get('releases', t.release_id)?.versao || '—'],
              ['Etiquetas', (t.tags || []).join(', ') || '—'],
            ],
          }))}
          onRestaurar={(item) => { restaurarTarefa(tarefas.find((t) => t.id === item.id)); onAviso('Tarefa de volta ao quadro.'); }}
          onClose={fechar}
        />
      )}

      {modaisHub}
    </>
  );
}
