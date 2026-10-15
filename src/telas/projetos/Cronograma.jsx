import React, { useState } from 'react';
import { GanttChartSquare, FolderKanban, Repeat, Rocket } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcTabs, NcSpacer, NcChip, NcDock, NcCronograma, NcEmpty, NcSection, NcMetrics, NcMetric,
} from '../../neo';
import { useCollection, progressoProjeto, nomeColaborador } from '../../dados/store.js';
import { situacao, projetoEncerrado, pegar } from './comum.js';
import { lerBR } from '../../dados/datas.js';
import { numerosDaSprint, ESTADOS_SPRINT } from './Sprints.jsx';
import { ESTADOS_RELEASE } from './Releases.jsx';

/* Cronograma: a linha do tempo dos projetos, das sprints e das
   versões. A barra mostra o período; o preenchimento mostra o
   progresso derivado; a linha vermelha é hoje. */

const ABAS = [
  { id: 'projetos', label: 'Projetos', Icon: FolderKanban },
  { id: 'sprints', label: 'Sprints', Icon: Repeat },
  { id: 'releases', label: 'Versões', Icon: Rocket },
];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function janela(datas) {
  const ts = datas.filter(Boolean).map((d) => d.getTime());
  const hoje = Date.now();
  const ini = new Date(Math.min(hoje, ...ts));
  const fim = new Date(Math.max(hoje, ...ts));
  ini.setDate(1);
  fim.setMonth(fim.getMonth() + 1, 0);
  const marcas = [];
  const m = new Date(ini);
  while (m <= fim) { marcas.push({ rotulo: `${MESES[m.getMonth()]}/${String(m.getFullYear()).slice(2)}`, data: new Date(m) }); m.setMonth(m.getMonth() + 1); }
  return { ini, fim, marcas };
}

export default function Cronograma({ nav, onIr, canal }) {
  const projetos = useCollection('projetos');
  const tarefas = useCollection('tarefas');
  const sprints = useCollection('sprints');
  const releases = useCollection('releases');
  const [aba, setAba] = useState('projetos');
  const [concluidos, setConcluidos] = useState(false);

  let itens = [];
  if (aba === 'projetos') {
    itens = projetos.filter((p) => concluidos || !projetoEncerrado(p)).map((p) => {
      const s = situacao(p);
      return {
        id: p.id, rotulo: [p.codigo, p.nome].filter(Boolean).join(' · '), sub: nomeColaborador(p.responsavel_id),
        inicio: lerBR(p.inicio), fim: lerBR(p.prazo), tone: s.tone,
        pct: progressoProjeto(p.id, tarefas).pct, estado: `${s.rotulo} · ${progressoProjeto(p.id, tarefas).pct}%`,
        periodo: `${p.inicio} a ${p.prazo}`,
      };
    });
  } else if (aba === 'sprints') {
    itens = sprints.filter((s) => concluidos || s.status !== 'concluida').map((s) => ({
      id: s.id, rotulo: s.nome, sub: s.objetivo, inicio: lerBR(s.inicio), fim: lerBR(s.fim),
      tone: pegar(ESTADOS_SPRINT, s.status)[1], pct: numerosDaSprint(s.id).pct,
      estado: `${pegar(ESTADOS_SPRINT, s.status)[0]} · ${numerosDaSprint(s.id).pct}%`, periodo: `${s.inicio} a ${s.fim}`,
    }));
  } else {
    itens = releases.filter((r) => concluidos || r.status !== 'lancada').map((r) => {
      const d = lerBR(r.data);
      return {
        id: r.id, rotulo: r.nome ? `${r.versao} — ${r.nome}` : r.versao, sub: pegar(ESTADOS_RELEASE, r.status)[0],
        inicio: d ? new Date(d.getTime() - 3 * 86400000) : null, fim: d, tone: pegar(ESTADOS_RELEASE, r.status)[1],
        estado: r.data, periodo: r.data,
      };
    });
  }
  itens = itens.filter((i) => i.inicio && i.fim).sort((a, b) => a.inicio - b.inicio);
  const { ini, fim, marcas } = janela(itens.flatMap((i) => [i.inicio, i.fim]));

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Cronograma" subtitle="O período de cada entrega, o quanto já andou e onde está hoje." />
        <NcPanel
          toolbar={
            <>
              <NcTabs tabs={ABAS} active={aba} onChange={setAba} label="O que mostrar na linha do tempo" />
              <NcChip active={concluidos} onClick={() => setConcluidos((v) => !v)}>Mostrar encerrados</NcChip>
              <NcSpacer />
            </>
          }
        >
          <NcMetrics>
            <NcMetric label="Na linha do tempo" value={itens.length} hint={ABAS.find((a) => a.id === aba).label.toLowerCase()} tone="blue" />
            <NcMetric label="Projetos atrasados" value={projetos.filter((p) => situacao(p).atrasado).length} hint="fora do prazo" tone="coral" />
          </NcMetrics>
          {itens.length === 0 ? (
            <NcEmpty Icon={GanttChartSquare} title="Nada no período">Mostre os encerrados ou crie uma entrega com datas.</NcEmpty>
          ) : (
            <NcSection title={`${itens.length} na linha do tempo · a linha vermelha é hoje`}>
              <NcCronograma itens={itens} inicio={ini} fim={fim} marcas={marcas} />
            </NcSection>
          )}
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: GanttChartSquare, title: `${itens.length} ${ABAS.find((a) => a.id === aba).label.toLowerCase()}`, subtitle: `${marcas[0]?.rotulo || ''} a ${marcas[marcas.length - 1]?.rotulo || ''}` }}
        action={{ Icon: FolderKanban, title: 'Abrir projetos', subtitle: 'Ajustar datas e responsáveis', onClick: () => onIr('projetos') }}
      />
    </>
  );
}
