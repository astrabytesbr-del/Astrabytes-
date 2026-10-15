import React, { useMemo, useState } from 'react';
import {
  ListOrdered, ArrowRightToLine, KanbanSquare, Lightbulb, Ban, RotateCcw, Headset, ListPlus, SquareCheckBig,
} from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { NcModal, NcSelect } from '../../neo';
import { NcTexto } from '../../neo/NcFields.jsx';
import { store, nomeColaborador, nomeProjeto, nomeCliente, iniciais, concluida } from '../../dados/store.js';
import { opColaboradores, opProjetos, opClientes } from '../../app/opcoes.js';
import { hojeBR, dataRelativa, quando } from '../../dados/datas.js';
import { TONS_PRIORIDADE, NOMES_PRIORIDADE } from '../../app/ModalTarefa.jsx';
import { criarTarefa } from '../tarefas/regras.js';

/* =========================================================
   BACKLOG — o Backlog de Produto do RainByte
   =========================================================
   Três recortes na mesma tela:

   • Itens de produto (coleção `backlog`): o que pode virar
     trabalho, priorizado por MoSCoW e, dentro dele, pelo score
     impacto ÷ esforço. "Promover" cria a tarefa no quadro, na
     sprint escolhida, com os pontos informados.
   • Tarefas sem sprint: o que já está no quadro esperando sprint.
   • Vindos do atendimento: chamados abertos que ainda não viraram
     item (o "Importar de chamados").
   ========================================================= */

export const TIPOS_BACKLOG = {
  feature: ['Novidade', 'purple'],
  bug: ['Correção', 'coral'],
  melhoria: ['Melhoria', 'blue'],
  debt: ['Dívida técnica', 'gray'],
};
const MOSCOW = {
  must: ['Essencial', 'coral'],
  should: ['Importante', 'orange'],
  could: ['Desejável', 'blue'],
  wont: ['Agora não', 'gray'],
};
const RANK = { must: 0, should: 1, could: 2, wont: 3 };
export const ESTADOS_BACKLOG = {
  novo: ['Novo', 'gold'],
  priorizado: ['Priorizado', 'blue'],
  'em-sprint': ['Em sprint', 'green'],
  descartado: ['Descartado', 'gray'],
};

/** Score de prioridade = impacto ÷ esforço, com duas casas. */
export const score = (i) => Math.round(((Number(i.impacto) || 1) / (Number(i.esforco) || 1)) * 100) / 100;
const fmtScore = (n) => String(n).replace('.', ',');
const NOTAS = [1, 2, 3, 4, 5].map((v) => ({ value: v, label: String(v) }));
const ORDEM_PRIORIDADE = { alta: 0, media: 1, baixa: 2 };
const sprintAtual = () => store.list('sprints').find((s) => s.status === 'andamento');
const ativo = (i) => i.status !== 'descartado' && i.status !== 'em-sprint';

/** Cria o item a partir de um chamado (BacklogImportModal). */
export function chamadoParaBacklog(ch) {
  return store.insert('backlog', {
    codigo: store.proximoCodigo('backlog', 'BKL'), titulo: ch.assunto || 'Chamado', descricao: ch.descricao || '',
    tipo: 'feature', impacto: 3, esforco: 3, moscow: 'should', status: 'novo',
    cliente_id: ch.cliente_id || null, origem_tipo: 'chamado', origem_id: ch.id, criado_em: hojeBR(),
  });
}

function itensDeProduto(abrirPromover) {
  return {
    colecao: 'backlog',
    depende: ['sprints', 'tarefas', 'clientes', 'chamados'],
    nomePlural: 'itens',
    objetivo: (todos) => `${todos.filter(ativo).length} itens a priorizar · essencial primeiro, depois o que dá mais retorno por esforço`,
    placeholder: 'Buscar no backlog',
    busca: (i) => `${i.codigo} ${i.titulo} ${i.descricao || ''} ${nomeCliente(i.cliente_id)}`,
    abas: [
      { id: 'todos', label: 'Tudo', Icon: ListOrdered, filtro: () => true },
      ...Object.entries(TIPOS_BACKLOG).map(([id, [label]]) => ({ id, label, Icon: Lightbulb, filtro: (i) => i.tipo === id })),
    ],
    chips: [
      { id: 'ativos', label: 'Ativos', filtro: ativo },
      { id: 'novo', label: 'Novos', filtro: (i) => i.status === 'novo' },
      { id: 'em-sprint', label: 'Em sprint', filtro: (i) => i.status === 'em-sprint' },
      { id: 'descartado', label: 'Descartados', filtro: (i) => i.status === 'descartado' },
    ],
    chipInicial: 'ativos',
    ordenar: (a, b) => ((RANK[a.moscow] ?? 9) - (RANK[b.moscow] ?? 9)) || (score(b) - score(a)),
    metricas: (todos) => [
      { label: 'Itens', value: todos.length, hint: 'no backlog', tone: 'blue' },
      { label: 'Novos', value: todos.filter((i) => i.status === 'novo').length, hint: 'a priorizar', tone: 'gold' },
      { label: 'Essenciais', value: todos.filter((i) => i.moscow === 'must' && ativo(i)).length, hint: 'em aberto, no topo', tone: 'coral' },
      { label: 'Em sprint', value: todos.filter((i) => i.status === 'em-sprint').length, hint: 'já promovidos', tone: 'green' },
    ],
    linha: (i) => ({
      lead: { Icon: Lightbulb, tone: TIPOS_BACKLOG[i.tipo]?.[1] || 'gray' },
      titulo: i.titulo,
      sub: `${i.codigo || ''} · ${TIPOS_BACKLOG[i.tipo]?.[0] || i.tipo} · impacto ${i.impacto} ÷ esforço ${i.esforco} = ${fmtScore(score(i))}`,
      tags: [
        { texto: MOSCOW[i.moscow]?.[0] || '—', tone: MOSCOW[i.moscow]?.[1] || 'gray' },
        { texto: ESTADOS_BACKLOG[i.status]?.[0] || i.status, tone: ESTADOS_BACKLOG[i.status]?.[1] || 'gray', dot: i.status === 'novo' },
      ],
    }),
    detalhe: (i) => [
      ['Código', i.codigo],
      ['Tipo', TIPOS_BACKLOG[i.tipo]?.[0]],
      ['Quão necessário', MOSCOW[i.moscow]?.[0]],
      ['Impacto e esforço', `${i.impacto} e ${i.esforco} (de 1 a 5) · score ${fmtScore(score(i))}`],
      ['Situação', ESTADOS_BACKLOG[i.status]?.[0]],
      ['Origem', i.origem_tipo === 'chamado' ? `Atendimento ${store.get('chamados', i.origem_id)?.codigo || ''}`.trim() : nomeCliente(i.cliente_id)],
      i.sprint_id && ['Sprint', store.get('sprints', i.sprint_id)?.nome || '—'],
      i.tarefa_id && ['No quadro', store.get('tarefas', i.tarefa_id)?.codigo || '—'],
      i.descricao && ['Descrição', i.descricao],
    ],
    acoes: (i, { onAviso, onIr }) => [
      i.status !== 'em-sprint' && i.status !== 'descartado' && { label: 'Promover para sprint', Icon: ArrowRightToLine, onClick: () => abrirPromover(i) },
      i.status === 'novo' && { label: 'Marcar priorizado', Icon: ListOrdered, quiet: true, onClick: () => store.update('backlog', i.id, { status: 'priorizado' }) },
      i.status !== 'descartado' && i.status !== 'em-sprint' && {
        label: 'Descartar', Icon: Ban, quiet: true,
        onClick: () => { store.update('backlog', i.id, { status: 'descartado' }); onAviso(`"${i.titulo}" foi descartado.`); },
      },
      i.status === 'descartado' && { label: 'Reativar', Icon: RotateCcw, onClick: () => store.update('backlog', i.id, { status: 'novo' }) },
      i.tarefa_id && { label: 'Ver no quadro', Icon: KanbanSquare, quiet: true, onClick: () => onIr(`tarefas/${i.tarefa_id}`) },
      i.origem_tipo === 'chamado' && i.origem_id && { label: 'Ver atendimento', Icon: Headset, quiet: true, onClick: () => onIr(`atendimento/${i.origem_id}`) },
    ],
    // Função do formulário: o score aparece ao vivo enquanto a pessoa
    // escolhe impacto e esforço (NovoBacklogModal do RainByte).
    campos: (f) => [
      { k: 'titulo', l: 'O que é?', t: 'texto', obrigatorio: true, foco: true, placeholder: 'Ex.: Exportar relatório em PDF' },
      { k: 'tipo', l: 'Que tipo?', t: 'select', opcoes: Object.entries(TIPOS_BACKLOG).map(([value, [label]]) => ({ value, label })), meia: true },
      { k: 'cliente_id', l: 'Pedido de algum cliente?', t: 'select', opcoes: () => opClientes('Nenhum em especial'), meia: true },
      { k: 'descricao', l: 'Conte mais', t: 'longo' },
      { k: 'impacto', l: 'Quanto ajuda? (1 a 5)', t: 'segmentado', opcoes: NOTAS },
      { k: 'esforco', l: 'Quanto trabalho dá? (1 a 5)', t: 'segmentado', opcoes: NOTAS, ajuda: `Score de prioridade: ${fmtScore(score(f))} (impacto ÷ esforço). Quanto maior, mais cedo.` },
      { k: 'moscow', l: 'Quão necessário é?', t: 'select', opcoes: Object.entries(MOSCOW).map(([value, [label]]) => ({ value, label })) },
    ],
    form: {
      titulo: 'O que entra no backlog?',
      descricao: 'Essencial vem primeiro. Dentro de cada nível, sobe o que ajuda muito e dá pouco trabalho.',
      acao: 'Incluir no backlog',
      dock: 'Novo item', dockSub: 'Priorize por impacto e esforço',
      padrao: () => ({ tipo: 'feature', impacto: 3, esforco: 3, moscow: 'should', cliente_id: '', status: 'novo', descricao: '' }),
      preparar: (d, original) => ({
        ...d,
        impacto: Number(d.impacto) || 1,
        esforco: Number(d.esforco) || 1,
        cliente_id: d.cliente_id || null,
        ...(original ? {} : { codigo: store.proximoCodigo('backlog', 'BKL'), criado_em: hojeBR() }),
      }),
      avisoCriado: (i) => `"${i.titulo}" entrou no backlog com score ${fmtScore(score(i))}.`,
    },
    apagar: { descricao: () => 'O item sai do backlog. Se já foi promovido, a tarefa continua no quadro.' },
    dock: {
      contexto: (vis, sel) => (sel
        ? { title: sel.titulo, subtitle: `${MOSCOW[sel.moscow]?.[0]} · score ${fmtScore(score(sel))}` }
        : { title: `Backlog — ${vis.length} itens`, subtitle: 'essencial primeiro, depois o score' }),
    },
    vazio: { Icon: Lightbulb, titulo: 'Backlog vazio', texto: 'Crie um item ou traga um pedido do atendimento.' },
  };
}

const tarefasSemSprint = {
  colecao: 'tarefas',
  depende: ['sprints', 'colaboradores', 'projetos'],
  nomePlural: 'tarefas',
  base: (t) => !t.sprint_id && !concluida(t),
  objetivo: (todos) => {
    const n = todos.filter((t) => !t.sprint_id && !concluida(t));
    return `${n.length} tarefas no quadro esperando sprint · ${n.reduce((s, t) => s + (t.pontos || 0), 0)} pontos`;
  },
  placeholder: 'Buscar por código ou nome',
  busca: (t) => `${t.codigo} ${t.titulo}`,
  chips: [
    { id: 'alta', label: 'Prioridade alta', filtro: (t) => t.prioridade === 'alta' },
    { id: 'semdono', label: 'Sem responsável', filtro: (t) => !t.responsavel_id },
  ],
  ordenar: (a, b) => (ORDEM_PRIORIDADE[a.prioridade] - ORDEM_PRIORIDADE[b.prioridade]) || ((a.pontos || 99) - (b.pontos || 99)),
  linha: (t) => ({
    lead: { iniciais: iniciais(t.responsavel_id) },
    titulo: t.titulo,
    sub: `${t.codigo} · ${nomeProjeto(t.projeto_id)} · ${t.pontos ?? '?'} pontos`,
    tags: [{ texto: NOMES_PRIORIDADE[t.prioridade], tone: TONS_PRIORIDADE[t.prioridade] }],
  }),
  detalhe: (t) => [
    ['Código', t.codigo],
    ['Projeto', nomeProjeto(t.projeto_id)],
    ['Responsável', nomeColaborador(t.responsavel_id)],
    ['Esforço', t.pontos != null ? `${t.pontos} pontos` : 'sem estimativa — estimar antes da sprint'],
    ['Prazo', t.prazo ? `${t.prazo} · ${quando(t.prazo)}` : 'sem prazo'],
    t.tags?.length && ['Etiquetas', t.tags.join(', ')],
  ],
  acoes: (t, { onAviso, onIr }) => {
    const s = sprintAtual();
    return [
      s && {
        label: 'Puxar para a sprint', Icon: ArrowRightToLine,
        onClick: () => { store.update('tarefas', t.id, { sprint_id: s.id }); onAviso(`${t.codigo} entrou em ${s.nome}.`); },
      },
      { label: 'Ver no quadro', Icon: KanbanSquare, quiet: true, onClick: () => onIr(`tarefas/${t.id}`) },
    ];
  },
  campos: [
    { k: 'titulo', l: 'O que precisa ser feito?', t: 'texto', obrigatorio: true, foco: true },
    { k: 'projeto_id', l: 'De qual projeto?', t: 'select', opcoes: () => opProjetos('Sem projeto'), meia: true },
    { k: 'responsavel_id', l: 'Quem faz?', t: 'select', opcoes: () => opColaboradores('Ninguém ainda'), meia: true },
    { k: 'prioridade', l: 'Qual a prioridade?', t: 'segmentado', opcoes: [{ value: 'alta', label: 'Alta' }, { value: 'media', label: 'Média' }, { value: 'baixa', label: 'Baixa' }] },
    { k: 'pontos', l: 'Esforço (pontos)', t: 'select', opcoes: ['1', '2', '3', '5', '8', '13'].map((v) => ({ value: v, label: `${v} pontos` })), meia: true },
    { k: 'prazo', l: 'Para quando?', t: 'data', meia: true },
  ],
  form: {
    titulo: 'Qual tarefa espera sprint?',
    descricao: 'Entra no quadro, em A fazer, sem sprint. Pontos medem esforço, não horas.',
    acao: 'Incluir no quadro',
    dock: 'Nova tarefa', dockSub: 'Entra esperando sprint',
    padrao: () => ({ prioridade: 'media', pontos: '3', prazo: dataRelativa(14), projeto_id: '', responsavel_id: '', coluna_id: 'todo', sprint_id: null, tags: [] }),
    preparar: (d, original) => ({
      ...d,
      pontos: Number(d.pontos) || null,
      projeto_id: d.projeto_id || null,
      responsavel_id: d.responsavel_id || null,
      ...(original ? {} : { codigo: store.proximoCodigo('tarefas', 'RB'), criada_em: hojeBR(), movida_em: new Date().toISOString() }),
    }),
    avisoCriado: (t) => `${t.codigo} entrou no quadro, esperando sprint.`,
  },
  apagar: { descricao: (t) => `${t.codigo} sai do quadro. Isso não volta atrás.` },
  dock: {
    contexto: (vis, sel) => {
      const s = sprintAtual();
      return sel
        ? { title: sel.titulo, subtitle: s ? `pode entrar em ${s.nome}` : 'nenhuma sprint em andamento' }
        : { title: `${vis.length} tarefas sem sprint`, subtitle: `${vis.reduce((x, t) => x + (t.pontos || 0), 0)} pontos esperando` };
    },
  },
  vazio: { Icon: SquareCheckBig, titulo: 'Nada esperando sprint', texto: 'Tudo já está em alguma sprint. Bom sinal — ou hora de planejar.' },
};

const doAtendimento = {
  colecao: 'chamados',
  depende: ['backlog', 'clientes'],
  nomePlural: 'atendimentos',
  base: (c) => c.status !== 'resolvido' && c.status !== 'encerrado'
    && !store.list('backlog').some((b) => b.origem_tipo === 'chamado' && b.origem_id === c.id),
  objetivo: () => 'Atendimentos abertos que ainda não viraram item. Traga os que são trabalho de produto.',
  busca: (c) => `${c.codigo} ${c.assunto} ${nomeCliente(c.cliente_id)}`,
  linha: (c) => ({
    lead: { Icon: Headset, tone: 'blue' },
    titulo: c.assunto,
    sub: `${c.codigo} · ${nomeCliente(c.cliente_id)}`,
    tags: [{ texto: NOMES_PRIORIDADE[c.prioridade] || '—', tone: TONS_PRIORIDADE[c.prioridade] || 'gray' }],
  }),
  detalhe: (c) => [['Atendimento', c.codigo], ['Cliente', nomeCliente(c.cliente_id)], ['Canal', c.canal], ['Aberto', c.aberto]],
  acoes: (c, { onAviso }) => [{
    label: 'Mandar para o backlog', Icon: ListPlus,
    onClick: () => { const b = chamadoParaBacklog(c); onAviso(`"${b.titulo}" entrou no backlog como ${b.codigo}.`); },
  }],
  apagar: false,
  dock: {
    contexto: (vis) => ({ title: `${vis.length} atendimentos para avaliar`, subtitle: 'abertos e ainda fora do backlog' }),
    acao: { Icon: Headset, title: 'Abrir atendimento', subtitle: 'Ver as conversas' },
  },
  vazio: { Icon: Headset, titulo: 'Nada para importar', texto: 'Nenhum atendimento aberto ficou fora do backlog.' },
};

export default function Backlog(props) {
  const [promover, setPromover] = useState(null);
  const [sprintId, setSprintId] = useState('');
  const [pontos, setPontos] = useState('');

  const cfg = useMemo(() => ({
    secoes: [
      { id: 'produto', label: 'Itens de produto', Icon: Lightbulb, cfg: itensDeProduto((i) => { setPromover(i); setSprintId(sprintAtual()?.id || ''); setPontos(''); }) },
      { id: 'tarefas', label: 'Tarefas sem sprint', Icon: SquareCheckBig, cfg: tarefasSemSprint },
      { id: 'atendimento', label: 'Vindos do atendimento', Icon: Headset, cfg: { ...doAtendimento, dock: { ...doAtendimento.dock, acao: { ...doAtendimento.dock.acao, onClick: () => props.onIr('atendimento') } } } },
    ],
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  function confirmarPromocao() {
    const i = promover;
    const sprint = sprintId ? store.get('sprints', sprintId) : null;
    // Mesma criação do quadro (código RB, histórico, datas do fluxo e
    // aviso ao responsável). Essencial vira prioridade alta.
    const t = criarTarefa({
      titulo: i.titulo, descricao: i.descricao || '', projeto_id: sprint?.projeto_id || null, responsavel_id: null,
      prioridade: i.moscow === 'must' ? 'alta' : 'media', prazo: sprint?.fim || '', coluna_id: 'todo',
      sprint_id: sprint?.id || null, release_id: sprint?.release_id || null, pontos: Number(String(pontos).replace(',', '.')) || null,
      tags: [i.tipo === 'bug' ? 'Bug' : (TIPOS_BACKLOG[i.tipo]?.[0] || 'Melhoria')],
      cliente_id: i.cliente_id || null, backlog_id: i.id,
    });
    store.update('backlog', i.id, { status: 'em-sprint', sprint_id: sprint?.id || null, tarefa_id: t.id });
    props.onAviso(`"${i.titulo}" virou ${t.codigo}${sprint ? ` em ${sprint.nome}` : ' no quadro'}.`);
    setPromover(null);
  }

  return (
    <>
      <TelaRegistros cfg={cfg} {...props} />
      {promover && (
        <NcModal
          title="Promover para sprint"
          description={`"${promover.titulo}" vira uma tarefa no quadro, em A fazer, ligada à sprint escolhida.`}
          fecharLabel="Cancelar"
          acaoLabel="Promover"
          acao={confirmarPromocao}
          onClose={() => setPromover(null)}
        >
          <div className="nc-form-row">
            <NcSelect
              label="Em qual sprint?"
              value={sprintId}
              onChange={setSprintId}
              options={[{ value: '', label: 'Sem sprint (só o quadro)' }, ...store.list('sprints').filter((s) => s.status !== 'concluida' && s.status !== 'cancelada').map((s) => ({ value: s.id, label: s.nome }))]}
            />
            <NcTexto label="Quantos pontos?" opcional value={pontos} onChange={setPontos} inputMode="decimal" placeholder="Ex.: 5" />
          </div>
        </NcModal>
      )}
    </>
  );
}

