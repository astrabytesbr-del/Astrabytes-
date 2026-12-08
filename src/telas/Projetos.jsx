import React, { useMemo, useState } from 'react';
import { FolderKanban, Plus, Pencil, Trash2, SquareCheckBig, CircleCheck, History, Eraser, ScrollText, SlidersHorizontal } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSplit, NcSearch, NcChip, NcSpacer, NcButton,
  NcList, NcRow, NcTag, NcKv, NcEmpty, NcSection, NcProgress, NcAvatar,
  NcDock, NcModal, NcSelect, NcMetrics, NcMetric,
} from '../neo';
import { NcTexto, NcTextoLongo, NcData, NcSegmentado, NcCampo } from '../neo/NcFields.jsx';
import {
  useCollection, store, progressoProjeto, progressoDe, nomeCliente, nomeColaborador,
  iniciais, ehAtrasada, concluida, CURRENT_USER,
} from '../dados/store.js';
import { quando, hojeBR, dataRelativa, lerBR } from '../dados/datas.js';
import ModalTarefa, { PRIORIDADES, TONS_PRIORIDADE, NOMES_PRIORIDADE } from '../app/ModalTarefa.jsx';
import { ESTADOS_PROJETO, opEstadosProjeto, situacao, projetoEncerrado, criarProjeto } from './projetos/comum.js';
import { avisarPessoa } from './tarefas/regras.js';
import { opColaboradores, opClientes } from '../app/opcoes.js';
import BotaoFluxo, { SugestaoFluxo } from '../app/fluxos/BotaoFluxo.jsx';
import { qtd } from '../dados/texto.js';

/* Projetos: lista à esquerda, ficha à direita. O progresso NÃO
   é digitado — sai das tarefas ligadas ao projeto, no quadro.
   Regras do RainByte que valem aqui:
   • nome, responsável, início e prazo são obrigatórios;
   • criar avisa o responsável (se não for você);
   • apagar o projeto apaga também as tarefas dele no quadro. */

const vazio = () => ({
  nome: '', descricao: '', cliente_id: '', responsavel_id: CURRENT_USER.colaborador_id, prioridade: 'alta',
  inicio: hojeBR(), prazo: dataRelativa(30), status: 'andamento',
});

const FILTROS = [
  { value: 'ativos', label: 'Projetos ativos' },
  { value: 'atrasados', label: 'Só os atrasados' },
  ...opEstadosProjeto(),
  { value: 'todos', label: 'Todas as situações' },
];

/* Filtros do original (AdvancedFilterModal de PROJETOS):
   prioridade, responsável e cliente. A situação fica na barra. */
const FILTROS_VAZIOS = { prioridade: '', responsavel: '', cliente: '' };

function quandoFoi(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

export default function Projetos({ nav, onAviso, onIr, canal, param }) {
  const projetos = useCollection('projetos');
  const tarefas = useCollection('tarefas');
  // Assinadas para a tela redesenhar quando o "+" cadastra alguém (as listas vêm de opClientes/opColaboradores).
  useCollection('clientes');
  useCollection('colaboradores');
  const colunas = useCollection('colunas');
  const auditoria = useCollection('auditoria');

  const [termo, setTermo] = useState('');
  const [filtro, setFiltro] = useState('ativos');
  const [filtros, setFiltros] = useState(FILTROS_VAZIOS);
  const [rascunho, setRascunho] = useState(null); // filtros sendo escolhidos no modal
  const ehNovo = param === 'novo' || param === 'nova';
  const [selecionado, setSelecionado] = useState((!ehNovo && param) || projetos.find((p) => !projetoEncerrado(p))?.id || null);
  const [editando, setEditando] = useState(ehNovo ? 'novo' : null);
  const [form, setForm] = useState(vazio);
  const [tentou, setTentou] = useState(false);
  const [apagar, setApagar] = useState(null);
  const [novaTarefa, setNovaTarefa] = useState(false);

  const filtrados = useMemo(() => {
    const t = termo.trim().toLowerCase();
    return projetos.filter((p) => {
      if (filtro === 'ativos' && projetoEncerrado(p)) return false;
      if (filtro === 'atrasados' && !situacao(p).atrasado) return false;
      if (!['ativos', 'atrasados', 'todos'].includes(filtro) && p.status !== filtro) return false;
      if (filtros.prioridade && p.prioridade !== filtros.prioridade) return false;
      if (filtros.responsavel && p.responsavel_id !== filtros.responsavel) return false;
      if (filtros.cliente === 'interno' ? Boolean(p.cliente_id) : (filtros.cliente && p.cliente_id !== filtros.cliente)) return false;
      if (t && !`${p.codigo} ${p.nome} ${nomeCliente(p.cliente_id)} ${nomeColaborador(p.responsavel_id)}`.toLowerCase().includes(t)) return false;
      return true;
    });
  }, [projetos, termo, filtro, filtros]);
  const qtdFiltros = Object.values(filtros).filter(Boolean).length;
  const nomeColuna = (id) => colunas.find((c) => c.id === id)?.nome || '—';

  const projeto = projetos.find((p) => p.id === selecionado) || null;
  const doProjeto = projeto ? tarefas.filter((t) => t.projeto_id === projeto.id) : [];
  const prog = projeto ? progressoProjeto(projeto.id, tarefas) : null;
  const ativos = projetos.filter((p) => !projetoEncerrado(p));
  const atrasados = ativos.filter((p) => situacao(p).atrasado).length;
  const geral = progressoDe(tarefas);

  // Atividade recente do projeto: o log de auditoria que cita o
  // projeto ou alguma tarefa dele (ATIVIDADES RECENTES do RainByte).
  const atividade = useMemo(() => {
    if (!projeto) return [];
    const chaves = [projeto.codigo, projeto.nome, ...doProjeto.map((t) => t.codigo)].filter(Boolean);
    return auditoria.filter((e) => chaves.some((c) => String(e.texto || '').includes(c))).slice(0, 5);
  }, [auditoria, projeto, doProjeto]);

  const muda = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const erros = tentou ? {
    nome: !form.nome.trim() ? 'Dê um nome ao projeto.' : null,
    responsavel_id: !form.responsavel_id ? 'Escolha quem conduz.' : null,
    inicio: !lerBR(form.inicio) ? 'Informe quando começa.' : null,
    prazo: !lerBR(form.prazo) ? 'Informe o prazo.' : null,
  } : {};

  function abrirNovo() { setForm(vazio()); setTentou(false); setEditando('novo'); }
  function abrirEdicao() { setForm({ ...vazio(), ...projeto, cliente_id: projeto.cliente_id || '' }); setTentou(false); setEditando(projeto.id); }

  function salvar() {
    setTentou(true);
    if (!form.nome.trim() || !form.responsavel_id || !lerBR(form.inicio) || !lerBR(form.prazo)) {
      onAviso('Confira os campos marcados.');
      return;
    }
    const dados = { ...form, nome: form.nome.trim(), cliente_id: form.cliente_id || null };
    if (editando === 'novo') {
      const criado = criarProjeto(dados);
      setSelecionado(criado.id);
      onAviso(`${criado.nome} começou.`);
    } else {
      const antes = projetos.find((p) => p.id === editando);
      store.update('projetos', editando, { ...dados, concluido_auto: false });
      if (antes && antes.responsavel_id !== dados.responsavel_id && dados.responsavel_id !== CURRENT_USER.colaborador_id) {
        avisarPessoa({ para: dados.responsavel_id, tipo: 'projeto', titulo: `Você agora é responsável pelo projeto "${dados.nome}"`, detalhe: `Prazo ${dados.prazo}`, rota: `projetos/${editando}` });
      }
      onAviso('Alterações salvas.');
    }
    setEditando(null);
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title="Projetos"
          subtitle={`${ativos.length} ativo${ativos.length === 1 ? '' : 's'}${atrasados ? ` · ${atrasados} atrasado${atrasados === 1 ? '' : 's'}` : ' · todos no prazo'}`}
        />

        <NcPanel
          flush
          toolbar={
            <>
              <NcSearch value={termo} onChange={setTermo} placeholder="Buscar por nome, código, cliente ou responsável" label="Buscar projetos" />
              <NcSelect compacto label="Qual situação?" value={filtro} onChange={setFiltro} options={FILTROS} />
              <NcChip Icon={SlidersHorizontal} active={qtdFiltros > 0} onClick={() => setRascunho(filtros)}>
                {qtdFiltros ? `Filtros (${qtdFiltros})` : 'Filtros'}
              </NcChip>
              <NcSpacer />
              <BotaoFluxo rota="fluxo-projeto" rotulo="Projeto guiado" onIr={onIr} />
            </>
          }
        >
          <div className="nc-pane nc-pane-topo">
            <NcMetrics>
              <NcMetric label="Ativos" value={ativos.length} hint={`de ${projetos.length} projetos`} tone="blue" />
              <NcMetric label="Atrasados" value={atrasados} hint="passaram do prazo" tone={atrasados ? 'coral' : 'green'} />
              <NcMetric label="Concluídos" value={projetos.filter((p) => p.status === 'concluido').length} hint={`${projetos.length ? Math.round((projetos.filter((p) => p.status === 'concluido').length / projetos.length) * 100) : 0}% do total`} tone="green" />
              <NcMetric label="Tarefas" value={`${geral.feitas} de ${geral.total}`} hint={`produtividade de ${geral.pct}% · ${tarefas.filter(ehAtrasada).length} ${qtd(tarefas.filter(ehAtrasada).length, 'atrasada', 'atrasadas')}`} tone="purple" />
            </NcMetrics>
          </div>
          <NcSplit wide>
            <div className="nc-pane">
              {filtrados.length === 0 ? (
                <NcEmpty Icon={FolderKanban} title="Nenhum projeto aqui">
                  Tente outra busca, troque a situação ou comece um projeto pelo rodapé.
                </NcEmpty>
              ) : (
                <NcList>
                  {filtrados.map((p) => {
                    const s = situacao(p);
                    const pg = progressoProjeto(p.id, tarefas);
                    return (
                      <NcRow key={p.id} selected={selecionado === p.id} onClick={() => setSelecionado(p.id)}>
                        <span className="nc-row-lead">
                          <NcAvatar iniciais={iniciais(p.responsavel_id)} size="sm" />
                        </span>
                        <span className="nc-row-main">
                          <strong>{p.nome}</strong>
                          <small>{p.codigo} · {nomeCliente(p.cliente_id)} · {pg.feitas}/{pg.total} tarefas · {pg.pct}%</small>
                        </span>
                        <span className="nc-row-side">
                          {p.prioridade === 'alta' && <NcTag tone={TONS_PRIORIDADE.alta}>Alta</NcTag>}
                          <NcTag tone={s.tone} dot={s.atrasado}>{s.rotulo}</NcTag>
                        </span>
                      </NcRow>
                    );
                  })}
                </NcList>
              )}
            </div>

            <div className="nc-pane">
              {!projeto ? (
                <NcEmpty Icon={FolderKanban} title="Escolha um projeto">
                  A ficha abre aqui, com o progresso e as tarefas dele.
                </NcEmpty>
              ) : (
                <>
                  <div className="nc-chips nc-ficha-acoes">
                    <NcButton size="sm" Icon={Pencil} onClick={abrirEdicao}>Editar</NcButton>
                    {!projetoEncerrado(projeto) && (
                      <NcButton
                        size="sm"
                        Icon={CircleCheck}
                        onClick={() => { store.update('projetos', projeto.id, { status: 'concluido', concluido_auto: false }); onAviso(`${projeto.nome} foi concluído.`); }}
                      >
                        Concluir
                      </NcButton>
                    )}
                    <NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => setApagar(projeto)}>Apagar</NcButton>
                  </div>

                  <NcSection title={projeto.nome}>
                    <NcProgress value={prog.pct} tone={situacao(projeto).tone} />
                    <NcKv label="Progresso">{prog.feitas} de {prog.total} tarefas concluídas · {prog.pct}%</NcKv>
                    <NcKv label="Situação">{ESTADOS_PROJETO[projeto.status]?.[0] || '—'}{situacao(projeto).atrasado ? ' · atrasado' : ''}{projeto.concluido_auto ? ' · sozinho, ao entregar todas as tarefas' : ''}</NcKv>
                    <NcKv label="Código">{projeto.codigo}</NcKv>
                    <NcKv label="Cliente">
                      {projeto.cliente_id
                        ? <button type="button" className="nc-link" onClick={() => onIr(`clientes/${projeto.cliente_id}`)}>{nomeCliente(projeto.cliente_id)}</button>
                        : 'Interno (RainByte)'}
                    </NcKv>
                    <NcKv label="Prioridade">{NOMES_PRIORIDADE[projeto.prioridade] || '—'}</NcKv>
                    <NcKv label="Responsável">{nomeColaborador(projeto.responsavel_id)}</NcKv>
                    <NcKv label="Período">{projeto.inicio || '—'} a {projeto.prazo} · prazo {quando(projeto.prazo)}</NcKv>
                    {projeto.descricao && <NcKv label="Objetivo">{projeto.descricao}</NcKv>}
                  </NcSection>

                  <NcSection title={`Tarefas no quadro · ${doProjeto.length}`}>
                    {doProjeto.length === 0 ? (
                      <NcEmpty Icon={SquareCheckBig} title="Nenhuma tarefa ainda">
                        Sem tarefas, o progresso fica em zero. Crie a primeira abaixo.
                      </NcEmpty>
                    ) : (
                      <NcList>
                        {doProjeto.slice(0, 30).map((t) => (
                          <NcRow key={t.id} onClick={() => onIr(`tarefas/${t.id}`)}>
                            <span className="nc-row-main">
                              <strong>{t.titulo}</strong>
                              <small>{t.codigo} · {nomeColuna(t.coluna_id)}{t.arquivada_em ? ' (arquivada)' : ''} · {nomeColaborador(t.responsavel_id)} · {t.prazo ? quando(t.prazo) : 'sem prazo'}</small>
                            </span>
                            <span className="nc-row-side">
                              {concluida(t)
                                ? <NcTag tone="green" dot>Concluída</NcTag>
                                : ehAtrasada(t)
                                  ? <NcTag tone="coral" dot>Atrasada</NcTag>
                                  : <NcTag tone={TONS_PRIORIDADE[t.prioridade]}>{NOMES_PRIORIDADE[t.prioridade]}</NcTag>}
                            </span>
                          </NcRow>
                        ))}
                      </NcList>
                    )}
                    <NcButton size="sm" Icon={Plus} onClick={() => setNovaTarefa(true)}>Tarefa neste projeto</NcButton>
                  </NcSection>

                  <NcSection title="O que mudou por último">
                    {atividade.length === 0 ? (
                      <NcEmpty Icon={History} title="Sem atividade registrada ainda" />
                    ) : (
                      <NcList>
                        {atividade.map((e) => (
                          <NcRow key={e.id} statica>
                            <span className="nc-row-main"><strong>{e.quem} {e.texto}</strong><small>{quandoFoi(e.em)}</small></span>
                          </NcRow>
                        ))}
                      </NcList>
                    )}
                    <NcButton size="sm" variant="quiet" Icon={ScrollText} onClick={() => onIr('auditoria')}>Ver todas as atividades</NcButton>
                  </NcSection>
                </>
              )}
            </div>
          </NcSplit>
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{
          Icon: FolderKanban,
          title: projeto ? `${projeto.nome} — ${prog.pct}%` : `${filtrados.length} projetos`,
          subtitle: projeto ? `${prog.total - prog.feitas} tarefas abertas · prazo ${quando(projeto.prazo)}` : 'escolha um para ver a ficha',
        }}
        action={{ Icon: Plus, title: 'Novo projeto', subtitle: 'Nome, responsável e prazo', onClick: abrirNovo }}
      />

      {editando && (
        <NcModal
          title={editando === 'novo' ? 'Qual é o novo projeto?' : `Editar ${projeto?.nome}`}
          description="O progresso não se digita: ele vem das tarefas que você ligar ao projeto."
          fecharLabel="Cancelar"
          acaoLabel={editando === 'novo' ? 'Começar projeto' : 'Salvar alterações'}
          acao={salvar}
          onClose={() => setEditando(null)}
        >
          {editando === 'novo' && <SugestaoFluxo rota="fluxo-projeto" texto="Vai usar um modelo e já criar as tarefas?" onIr={onIr} />}
          <NcTexto label="Como se chama?" value={form.nome} onChange={muda('nome')} erro={erros.nome} placeholder="Ex.: RainERP 5.1" autoFocus />
          <NcTextoLongo label="Qual é o objetivo?" opcional value={form.descricao} onChange={muda('descricao')} maxLength={240} />
          <div className="nc-form-row">
            <NcSelect
              label="Para qual cliente?"
              value={form.cliente_id}
              onChange={muda('cliente_id')}
              options={opClientes('Interno (RainByte)')}
            />
            <NcSelect label="Em que pé está?" value={form.status} onChange={muda('status')} options={opEstadosProjeto()} />
          </div>
          <NcSelect
            label="Quem conduz?"
            value={form.responsavel_id}
            onChange={muda('responsavel_id')}
            options={opColaboradores('Escolha alguém')}
          />
          {erros.responsavel_id && <NcCampo erro={erros.responsavel_id} />}
          <div className="nc-form-row">
            <NcData label="Começa em" value={form.inicio} onChange={muda('inicio')} erro={erros.inicio} />
            <NcData label="Qual é o prazo?" value={form.prazo} onChange={muda('prazo')} erro={erros.prazo} />
          </div>
          <NcSegmentado label="Qual a prioridade?" value={form.prioridade} onChange={muda('prioridade')} options={PRIORIDADES} />
          <NcButton size="sm" variant="quiet" Icon={Eraser} onClick={() => { setForm(editando === 'novo' ? vazio() : { ...vazio(), ...projeto, cliente_id: projeto?.cliente_id || '' }); setTentou(false); }}>
            {editando === 'novo' ? 'Limpar o formulário' : 'Desfazer as mudanças'}
          </NcButton>
        </NcModal>
      )}

      {rascunho && (
        <NcModal
          title="Filtrar os projetos"
          description="Os filtros só mudam o que aparece na lista."
          acaoLabel="Aplicar filtros"
          acao={() => { setFiltros(rascunho); setRascunho(null); }}
          onClose={() => setRascunho(null)}
        >
          <NcSelect label="Qual prioridade?" value={rascunho.prioridade} onChange={(v) => setRascunho((f) => ({ ...f, prioridade: v }))} options={[{ value: '', label: 'Todas as prioridades' }, ...PRIORIDADES]} />
          <NcSelect label="Quem conduz?" value={rascunho.responsavel} onChange={(v) => setRascunho((f) => ({ ...f, responsavel: v }))} options={opColaboradores('Todas as pessoas')} novo={false} />
          <NcSelect label="Para qual cliente?" value={rascunho.cliente} onChange={(v) => setRascunho((f) => ({ ...f, cliente: v }))} options={[{ value: '', label: 'Todos os clientes' }, { value: 'interno', label: 'Interno (RainByte)' }, ...opClientes().filter((o) => o.value)]} />
          <NcButton size="sm" variant="quiet" Icon={Eraser} onClick={() => setRascunho(FILTROS_VAZIOS)}>Limpar filtros</NcButton>
        </NcModal>
      )}

      {novaTarefa && projeto && (
        <ModalTarefa
          inicial={{ projeto_id: projeto.id, responsavel_id: projeto.responsavel_id }}
          onClose={() => setNovaTarefa(false)}
          onSalvo={(t) => { setNovaTarefa(false); onAviso(`${t.codigo} entrou em ${projeto.nome}.`); }}
        />
      )}

      {apagar && (
        <NcModal
          title={`Apagar ${apagar.nome}?`}
          description={doProjeto.length
            ? `As ${doProjeto.length} tarefas dele no quadro também serão apagadas. Isso não volta atrás.`
            : 'Ele sai da lista. Isso não volta atrás.'}
          fecharLabel="Não, manter o projeto"
          acaoLabel="Sim, apagar projeto e tarefas"
          acao={() => {
            doProjeto.forEach((t) => store.remove('tarefas', t.id));
            store.list('apps').filter((a) => a.projeto_id === apagar.id).forEach((a) => store.update('apps', a.id, { projeto_id: null }));
            store.remove('projetos', apagar.id);
            setSelecionado(null);
            setApagar(null);
            onAviso(`${apagar.nome} e suas tarefas foram apagados.`);
          }}
          onClose={() => setApagar(null)}
        />
      )}
    </>
  );
}
