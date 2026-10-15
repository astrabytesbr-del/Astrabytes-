import React, { useEffect } from 'react';
import { Repeat, Play, Flag, Timer, SquareCheckBig, LayoutTemplate, FolderPlus } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { NcSection, NcList, NcRow, NcTag, NcProgress, NcEmpty, NcBarras } from '../../neo';
import { store, nomeProjeto, concluida, nomeColaborador } from '../../dados/store.js';
import { opProjetos, opReleases } from '../../app/opcoes.js';
import { garantirModelos, criarDoModelo, linhas, pegar } from './comum.js';
import { quando, dataRelativa, hojeBR, diasAte, lerBR } from '../../dados/datas.js';

/* Sprints: a cadência. O que cada sprint promete e entrega sai
   das tarefas ligadas a ela no quadro — pontos concluídos são
   a velocidade, nunca um número digitado. */

export const ESTADOS_SPRINT = {
  planejada: ['Planejada', 'purple'],
  andamento: ['Em andamento', 'blue'],
  concluida: ['Concluída', 'green'],
  cancelada: ['Cancelada', 'gray'],
};

/** Pontos e tarefas de uma sprint, derivados do quadro. */
export function numerosDaSprint(sprintId) {
  const ts = store.list('tarefas').filter((t) => t.sprint_id === sprintId);
  const feitas = ts.filter(concluida);
  const pontos = ts.reduce((s, t) => s + (t.pontos || 0), 0);
  const pontosFeitos = feitas.reduce((s, t) => s + (t.pontos || 0), 0);
  // Sem pontos estimados, o progresso cai para a contagem de tarefas (sprintStats do RainByte).
  const pct = pontos ? Math.round((pontosFeitos / pontos) * 100) : (ts.length ? Math.round((feitas.length / ts.length) * 100) : 0);
  return { tarefas: ts, total: ts.length, feitas: feitas.length, pontos, pontosFeitos, restantes: pontos - pontosFeitos, pct };
}

const velocidadeMedia = (todas) => {
  const feitas = todas.filter((s) => s.status === 'concluida');
  return feitas.length ? Math.round(feitas.reduce((x, s) => x + numerosDaSprint(s.id).pontosFeitos, 0) / feitas.length) : 0;
};
const nomeRelease = (id) => { const r = id && store.get('releases', id); return r ? `${r.versao}${r.nome ? ` — ${r.nome}` : ''}` : null; };

const sprints = {
  colecao: 'sprints',
  depende: ['tarefas', 'colaboradores', 'projetos', 'releases', 'modelos_projeto', 'settings'],
  nomePlural: 'sprints',
  objetivo: (todos) => `Velocidade média de ${velocidadeMedia(todos)} pontos por sprint`,
  metricas: (todos) => [
    { label: 'Em andamento', value: todos.filter((s) => s.status === 'andamento').length, hint: 'sprints ativas', tone: 'blue' },
    { label: 'Velocidade média', value: `${velocidadeMedia(todos)} pts`, hint: 'por sprint concluída', tone: 'green' },
    { label: 'Pontos no quadro', value: store.list('tarefas').filter((t) => t.sprint_id).reduce((x, t) => x + (t.pontos || 0), 0), hint: 'somados em todas as sprints', tone: 'purple' },
    { label: 'Modelos de projeto', value: store.list('modelos_projeto').length, hint: 'prontos para usar', tone: 'gold' },
  ],
  busca: (s) => `${s.nome} ${s.objetivo || ''}`,
  chips: Object.entries(ESTADOS_SPRINT).slice(0, 3).map(([id, [label]]) => ({ id, label, filtro: (s) => s.status === id })),
  ordenar: (a, b) => ['andamento', 'planejada', 'concluida', 'cancelada'].indexOf(a.status) - ['andamento', 'planejada', 'concluida', 'cancelada'].indexOf(b.status),
  linha: (s) => {
    const n = numerosDaSprint(s.id);
    return {
      lead: { Icon: Repeat, tone: pegar(ESTADOS_SPRINT, s.status)[1] },
      titulo: s.nome,
      sub: `${s.inicio || '?'} a ${s.fim || '?'} · ${n.pontosFeitos} de ${n.pontos} pontos`,
      tags: [{ texto: pegar(ESTADOS_SPRINT, s.status)[0], tone: pegar(ESTADOS_SPRINT, s.status)[1], dot: s.status === 'andamento' }],
    };
  },
  detalhe: (s) => {
    const n = numerosDaSprint(s.id);
    return [
      ['Objetivo', s.objetivo || 'sem objetivo definido'],
      ['Projeto', nomeProjeto(s.projeto_id)],
      ['Versão alvo', nomeRelease(s.release_id) || 'nenhuma'],
      ['Período', `${s.inicio || '?'} a ${s.fim || '?'}`],
      ['Situação', s.status === 'andamento' ? `${pegar(ESTADOS_SPRINT, s.status)[0]} · termina ${quando(s.fim)}` : pegar(ESTADOS_SPRINT, s.status)[0]],
      ['Entregue', `${n.feitas} de ${n.total} tarefas · ${n.pontosFeitos} de ${n.pontos} pontos`],
      ['Falta', n.restantes > 0 ? `${n.restantes} pontos` : 'nada — tudo entregue'],
    ];
  },
  extra: (s, { onIr }) => {
    const n = numerosDaSprint(s.id);
    const ultimas = store.list('sprints').filter((x) => x.status === 'concluida' || x.id === s.id).slice(-6);
    return (
      <>
        <NcSection title={`Progresso · ${n.pct}%`}>
          <NcProgress value={n.pct} tone={n.pct === 100 ? 'green' : 'blue'} />
        </NcSection>
        <NcSection title="Tarefas da sprint">
          {n.tarefas.length === 0 ? (
            <NcEmpty Icon={SquareCheckBig} title="Nenhuma tarefa ainda">Puxe itens pelo Backlog.</NcEmpty>
          ) : (
            <NcList>
              {n.tarefas.map((t) => (
                <NcRow key={t.id} onClick={() => onIr(`tarefas/${t.id}`)}>
                  <span className="nc-row-main"><strong>{t.titulo}</strong><small>{t.codigo} · {nomeColaborador(t.responsavel_id)} · {t.pontos ?? '?'} pts</small></span>
                  <span className="nc-row-side"><NcTag tone={concluida(t) ? 'green' : 'blue'}>{concluida(t) ? 'Concluída' : 'Aberta'}</NcTag></span>
                </NcRow>
              ))}
            </NcList>
          )}
        </NcSection>
        {ultimas.length > 1 && (
          <NcSection title="Velocidade (pontos entregues)">
            <NcBarras dados={ultimas.map((x) => ({ rotulo: x.nome.split('—')[0].trim(), valor: numerosDaSprint(x.id).pontosFeitos }))} titulo="Pontos entregues por sprint" />
          </NcSection>
        )}
      </>
    );
  },
  acoes: (s, { onAviso, onIr }) => {
    const emAndamento = store.list('sprints').find((x) => x.status === 'andamento');
    return [
      s.status === 'planejada' && !emAndamento && {
        label: 'Começar sprint', Icon: Play,
        onClick: () => { store.update('sprints', s.id, { status: 'andamento', inicio: hojeBR() }); onAviso(`${s.nome} começou.`); },
      },
      s.status === 'andamento' && {
        label: 'Encerrar sprint', Icon: Flag,
        onClick: () => {
          const n = numerosDaSprint(s.id);
          n.tarefas.filter((t) => !concluida(t)).forEach((t) => store.update('tarefas', t.id, { sprint_id: null }));
          store.update('sprints', s.id, { status: 'concluida', fim: diasAte(s.fim) > 0 ? hojeBR() : s.fim });
          onAviso(`${s.nome} encerrada: ${n.pontosFeitos} pontos entregues. O que sobrou voltou para o backlog.`);
        },
      },
      s.status === 'andamento' && { label: 'Ver sprint atual', Icon: Timer, quiet: true, onClick: () => onIr('sprint-atual') },
    ];
  },
  campos: [
    { k: 'nome', l: 'Como se chama?', t: 'texto', obrigatorio: true, foco: true, placeholder: 'Ex.: Sprint 16 — Fiscal' },
    { k: 'projeto_id', l: 'De qual projeto?', t: 'select', opcoes: () => opProjetos('Vários projetos') },
    { k: 'inicio', l: 'Começa em', t: 'data', meia: true },
    { k: 'fim', l: 'Termina em', t: 'data', meia: true },
    { k: 'objetivo', l: 'O que ela precisa entregar?', t: 'texto' },
    { k: 'status', l: 'Em que pé está?', t: 'select', opcoes: Object.entries(ESTADOS_SPRINT).map(([value, [label]]) => ({ value, label })), meia: true },
    { k: 'release_id', l: 'Para qual versão?', t: 'select', opcoes: () => opReleases('Nenhuma'), meia: true },
  ],
  form: {
    titulo: 'Qual é a próxima sprint?',
    descricao: 'Um objetivo só, em uma frase. As tarefas entram depois, pelo backlog.',
    acao: 'Planejar sprint',
    dock: 'Nova sprint', dockSub: 'Objetivo e datas',
    // O NovaSprintModal do RainByte abria em "Em andamento". Aqui abre
    // em Planejada de propósito: só uma sprint fica em andamento por
    // vez, e ela começa pela ação "Começar sprint" (que grava o início).
    padrao: () => {
      const dias = Number(store.settings().operacao?.sprintDias) || 14;
      return { status: 'planejada', inicio: dataRelativa(4), fim: dataRelativa(4 + dias - 1), projeto_id: '', release_id: '' };
    },
    validar: (f) => ({ fim: lerBR(f.inicio) && lerBR(f.fim) && lerBR(f.fim) < lerBR(f.inicio) ? 'O fim vem depois do início.' : null }),
    preparar: (d) => ({ ...d, projeto_id: d.projeto_id || null, release_id: d.release_id || null }),
    avisoCriado: (s) => `${s.nome} planejada.`,
  },
  apagar: {
    descricao: (s) => {
      const n = numerosDaSprint(s.id).total;
      return n ? `As ${n} tarefas dela continuam no quadro e voltam para o backlog, sem sprint.` : 'Ela sai da lista. Isso não volta atrás.';
    },
    executar: (s) => {
      store.list('tarefas').filter((t) => t.sprint_id === s.id).forEach((t) => store.update('tarefas', t.id, { sprint_id: null }));
      store.list('backlog').filter((b) => b.sprint_id === s.id && b.status === 'em-sprint').forEach((b) => store.update('backlog', b.id, { sprint_id: null }));
      store.remove('sprints', s.id);
    },
    aviso: 'Sprint apagada. As tarefas dela voltaram para o backlog.',
  },
  dock: {
    contexto: (vis, sel) => {
      if (sel) { const n = numerosDaSprint(sel.id); return { title: `${sel.nome} — ${n.pct}%`, subtitle: `${n.pontosFeitos} de ${n.pontos} pontos` }; }
      return { title: `${vis.length} sprints`, subtitle: 'planejadas, em andamento e concluídas' };
    },
  },
};

/* Modelos de projeto (aba TEMPLATES do RainByte): um modelo é
   um nome e as etapas; "Criar projeto" monta o projeto e uma
   tarefa em A fazer por etapa. */
const etapas = (m) => (Array.isArray(m.tarefas) ? m.tarefas : linhas(m.tarefas));

const modelos = {
  colecao: 'modelos_projeto',
  depende: ['projetos', 'tarefas', 'settings'],
  nomePlural: 'modelos',
  objetivo: () => 'Modelos prontos: viram um projeto com as tarefas já no quadro.',
  busca: (m) => `${m.nome} ${etapas(m).join(' ')}`,
  metricas: sprints.metricas,
  linha: (m) => ({
    lead: { Icon: LayoutTemplate, tone: 'purple' },
    titulo: m.nome,
    sub: etapas(m).slice(0, 3).join(' · '),
    tags: [{ texto: `${etapas(m).length} tarefas`, tone: 'purple' }],
  }),
  detalhe: (m) => etapas(m).map((e, i) => [`Etapa ${i + 1}`, e]),
  acoes: (m, { onAviso, onIr }) => [{
    label: 'Criar projeto', Icon: FolderPlus,
    onClick: () => {
      const p = criarDoModelo({ nome: m.nome, tarefas: etapas(m) });
      onAviso(`Projeto "${p.nome}" criado com ${etapas(m).length} tarefas.`);
      onIr(`projetos/${p.id}`);
    },
  }],
  campos: [
    { k: 'nome', l: 'Como se chama o modelo?', t: 'texto', obrigatorio: true, foco: true, placeholder: 'Ex.: Implantação de ERP' },
    { k: 'tarefas', l: 'Quais são as etapas?', t: 'longo', obrigatorio: true, ajuda: 'Uma etapa por linha. Cada uma vira uma tarefa em A fazer.' },
  ],
  form: {
    titulo: 'Novo modelo de projeto', acao: 'Salvar modelo', dock: 'Novo modelo', dockSub: 'Nome e etapas',
    preparar: (d) => ({ ...d, tarefas: linhas(d.tarefas).join('\n') }),
    avisoCriado: (m) => `Modelo "${m.nome}" salvo.`,
  },
  dock: { contexto: (v, sel) => (sel ? { title: sel.nome, subtitle: `${etapas(sel).length} etapas` } : { title: `${v.length} modelos`, subtitle: 'viram projeto com um clique' }) },
};

const cfg = {
  secoes: [
    { id: 'sprints', label: 'Sprints', Icon: Repeat, cfg: sprints },
    { id: 'modelos', label: 'Modelos de projeto', Icon: LayoutTemplate, cfg: modelos },
  ],
};

export default function Sprints(props) {
  useEffect(() => { garantirModelos(); }, []);
  return <TelaRegistros cfg={cfg} {...props} />;
}
