import React from 'react';
import { Map as MapIcon, Bug, Boxes, Sparkles, ListPlus, Lightbulb } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { NcSection, NcList, NcRow, NcTag, NcProgress, NcKv } from '../../neo';
import { store, concluida } from '../../dados/store.js';
import { opReleases } from '../../app/opcoes.js';
import { hojeBR, quando, chaveBR } from '../../dados/datas.js';
import { pegar } from './comum.js';
import { qtd } from '../../dados/texto.js';

/* Roadmap: recursos, correções e módulos, cada um ligado à
   versão em que deve sair (NewRoadmapItemModal do RainByte:
   tipo, título, versão alvo e severidade). O progresso de cada
   versão sai das tarefas ligadas a ela no quadro. Item que vira
   trabalho segue para o Backlog de produto, sem redigitar. */

export const ESTADOS_ROADMAP = {
  ideia: ['Ideia', 'gray'],
  planejado: ['Planejado', 'purple'],
  'em-andamento': ['Em andamento', 'blue'],
  entregue: ['Entregue', 'green'],
};
const TIPOS = { recurso: ['Recurso', Sparkles, 'green'], bug: ['Correção', Bug, 'coral'], modulo: ['Módulo', Boxes, 'purple'] };
export const SEVERIDADES = { critica: ['Crítica', 'coral'], alta: ['Alta', 'orange'], media: ['Média', 'blue'], baixa: ['Baixa', 'green'] };
/** Tipo do item; um tipo desconhecido é tratado como recurso. */
const tipoDe = (i) => TIPOS[i.tipo] || TIPOS.recurso;
const estadoDe = (i) => pegar(ESTADOS_ROADMAP, i.status);
const RANK_SEV = { critica: 0, alta: 1, media: 2, baixa: 3 };
const RANK_ESTADO = { 'em-andamento': 0, planejado: 1, ideia: 2, entregue: 3 };

/** Severidade do item. Itens antigos sem severidade usam o impacto. */
export const sevDe = (i) => {
  // O RainByte gravava a severidade em CAIXA ALTA (CRITICA, ALTA…).
  const s = String(i.sev || '').toLowerCase();
  if (SEVERIDADES[s]) return s;
  return ({ alto: 'alta', medio: 'media', baixo: 'baixa' }[i.impacto]) || 'media';
};

/** Correções críticas ainda abertas numa versão. A regra do
    RainByte: a versão só fecha com elas zeradas. */
export const criticasAbertas = (releaseId) => store.list('roadmap')
  .filter((x) => x.release_id === releaseId && x.tipo === 'bug' && sevDe(x) === 'critica' && x.status !== 'entregue');

const nomeRelease = (id) => {
  const r = store.get('releases', id);
  return r ? r.versao : 'sem versão';
};
/** Versão do item: a release ligada ou, em item antigo, a versão
    digitada como texto (o campo "Versão alvo" livre do RainByte). */
const versaoDe = (i) => (i.release_id ? nomeRelease(i.release_id) : (i.ver || 'sem versão'));
const abertas = () => store.list('releases').filter((r) => r.status !== 'lancada');

/** Progresso de uma versão = tarefas concluídas ÷ tarefas ligadas. */
function progressoVersao(releaseId) {
  const ts = store.list('tarefas').filter((t) => t.release_id === releaseId);
  const feitas = ts.filter(concluida).length;
  return { total: ts.length, feitas, pct: ts.length ? Math.round((feitas / ts.length) * 100) : 0 };
}

const cfg = {
  colecao: 'roadmap',
  depende: ['releases', 'tarefas', 'backlog'],
  nomePlural: 'itens',
  objetivo: () => {
    const vs = abertas();
    const geral = vs.length ? Math.round(vs.reduce((s, r) => s + progressoVersao(r.id).pct, 0) / vs.length) : 0;
    const prox = [...vs].sort((a, b) => chaveBR(a.data).localeCompare(chaveBR(b.data)))[0];
    return `Progresso geral das versões: ${geral}%${prox ? ` · próximo marco ${prox.versao}, ${quando(prox.data)}` : ''}`;
  },
  placeholder: 'Buscar no roadmap',
  busca: (i) => `${i.codigo || ''} ${i.titulo} ${versaoDe(i)}`,
  abas: [
    { id: 'todos', label: 'Tudo', Icon: MapIcon, filtro: () => true },
    { id: 'recurso', label: 'Recursos', Icon: Sparkles, filtro: (i) => i.tipo === 'recurso' },
    { id: 'bug', label: 'Correções', Icon: Bug, filtro: (i) => i.tipo === 'bug' },
    { id: 'modulo', label: 'Módulos', Icon: Boxes, filtro: (i) => i.tipo === 'modulo' },
  ],
  chips: [
    { id: 'aberto', label: 'Só em aberto', filtro: (i) => i.status !== 'entregue' },
    { id: 'critica', label: 'Críticos', filtro: (i) => sevDe(i) === 'critica' },
  ],
  ordenar: (a, b) => ((RANK_ESTADO[a.status] ?? 9) - (RANK_ESTADO[b.status] ?? 9)) || (RANK_SEV[sevDe(a)] - RANK_SEV[sevDe(b)]),
  metricas: (todos) => [
    { label: 'Versões planejadas', value: abertas().length, hint: 'ainda não lançadas', tone: 'green' },
    { label: 'Recursos', value: todos.filter((i) => i.tipo === 'recurso').length, hint: 'planejados', tone: 'blue' },
    { label: 'Correções', value: todos.filter((i) => i.tipo === 'bug').length, hint: `${todos.filter((i) => i.tipo === 'bug' && sevDe(i) === 'critica' && i.status !== 'entregue').length} ${qtd(todos.filter((i) => i.tipo === 'bug' && sevDe(i) === 'critica' && i.status !== 'entregue').length, 'crítica', 'críticas')} em aberto`, tone: 'coral' },
    { label: 'Módulos futuros', value: todos.filter((i) => i.tipo === 'modulo').length, hint: 'novas frentes', tone: 'purple' },
  ],
  linha: (i) => ({
    lead: { Icon: tipoDe(i)[1], tone: tipoDe(i)[2] },
    titulo: i.titulo,
    sub: [i.codigo, tipoDe(i)[0], versaoDe(i)].filter(Boolean).join(' · '),
    tags: [
      { texto: SEVERIDADES[sevDe(i)][0], tone: SEVERIDADES[sevDe(i)][1] },
      { texto: estadoDe(i)[0], tone: estadoDe(i)[1] },
    ],
  }),
  detalhe: (i) => [
    i.codigo && ['Código', i.codigo],
    ['Tipo', tipoDe(i)[0]],
    ['Versão alvo', versaoDe(i)],
    ['Severidade', SEVERIDADES[sevDe(i)][0]],
    ['Situação', estadoDe(i)[0]],
    i.backlog_id && ['No backlog', store.get('backlog', i.backlog_id)?.codigo || '—'],
  ],
  extra: (i) => {
    const r = i.release_id && store.get('releases', i.release_id);
    if (!r) return null;
    const p = progressoVersao(r.id);
    const irmaos = store.list('roadmap').filter((x) => x.release_id === r.id && x.id !== i.id);
    const criticas = criticasAbertas(r.id).length;
    return (
      <NcSection title={`${r.versao} — ${p.pct}% pronta · ${p.feitas} de ${p.total} tarefas`}>
        <NcProgress value={p.pct} tone={p.pct === 100 ? 'green' : 'blue'} />
        <NcKv label="Para lançar">
          {criticas ? `${criticas} ${qtd(criticas, 'correção crítica', 'correções críticas')} ainda em aberto — a versão só fecha com elas zeradas` : 'Nenhuma correção crítica em aberto'}
        </NcKv>
        {irmaos.length > 0 && (
          <NcList>
            {irmaos.map((x) => (
              <NcRow key={x.id} statica>
                <span className="nc-row-main"><strong>{x.titulo}</strong><small>{tipoDe(x)[0]}</small></span>
                <span className="nc-row-side"><NcTag tone={estadoDe(x)[1]}>{estadoDe(x)[0]}</NcTag></span>
              </NcRow>
            ))}
          </NcList>
        )}
      </NcSection>
    );
  },
  acoes: (i, { onAviso, onIr }) => [
    !i.backlog_id && i.status !== 'entregue' && {
      label: 'Mandar para o backlog', Icon: ListPlus,
      onClick: () => {
        const sev = sevDe(i);
        const b = store.insert('backlog', {
          codigo: store.proximoCodigo('backlog', 'BKL'), titulo: i.titulo, descricao: `Do roadmap (${versaoDe(i)}).`,
          tipo: i.tipo === 'bug' ? 'bug' : 'feature', impacto: { critica: 5, alta: 4, media: 3, baixa: 2 }[sev], esforco: 3,
          moscow: sev === 'critica' ? 'must' : 'should', status: 'novo', cliente_id: null,
          origem_tipo: 'roadmap', origem_id: i.id, criado_em: hojeBR(),
        });
        store.update('roadmap', i.id, { backlog_id: b.id, status: i.status === 'ideia' ? 'planejado' : i.status });
        onAviso(`Virou ${b.codigo} no backlog.`);
      },
    },
    i.backlog_id && { label: 'Ver no backlog', Icon: Lightbulb, quiet: true, onClick: () => onIr(`backlog/${i.backlog_id}`) },
  ],
  campos: [
    { k: 'titulo', l: 'O que é?', t: 'texto', obrigatorio: true, foco: true, placeholder: 'Ex.: Integração com WhatsApp' },
    { k: 'tipo', l: 'Que tipo?', t: 'segmentado', opcoes: Object.entries(TIPOS).map(([value, [label]]) => ({ value, label })) },
    { k: 'release_id', l: 'Em qual versão?', t: 'select', opcoes: () => opReleases('Sem versão ainda'), meia: true },
    { k: 'sev', l: 'Qual a severidade?', t: 'select', opcoes: Object.entries(SEVERIDADES).map(([value, [label]]) => ({ value, label })), meia: true },
    { k: 'status', l: 'Em que pé está?', t: 'select', opcoes: Object.entries(ESTADOS_ROADMAP).map(([value, [label]]) => ({ value, label })) },
  ],
  form: {
    titulo: 'O que entra no roadmap?',
    acao: 'Incluir no roadmap',
    dock: 'Novo item', dockSub: 'Recurso, correção ou módulo',
    padrao: () => ({ tipo: 'recurso', status: 'planejado', sev: 'alta', release_id: '' }),
    // Código sequencial RM-0001 (genId("RM") do RainByte), só na criação.
    preparar: (d, original) => ({
      ...d, release_id: d.release_id || null,
      ...(original ? {} : { codigo: store.proximoCodigo('roadmap', 'RM') }),
    }),
    avisoCriado: (i) => `“${i.titulo}” entrou no roadmap.`,
  },
  apagar: { descricao: () => 'O item sai do roadmap. Se já foi para o backlog, o item de lá continua.' },
  dock: {
    contexto: (vis, sel) => (sel
      ? { title: sel.titulo, subtitle: `${versaoDe(sel)} · ${estadoDe(sel)[0]}` }
      : { title: `${vis.length} itens no roadmap`, subtitle: 'em andamento primeiro, depois a severidade' }),
  },
};

export default function Roadmap(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}
