import React, { useMemo } from 'react';
import { Activity, Hourglass, KanbanSquare } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcMetrics, NcMetric, NcSection, NcList, NcRow, NcTag, NcAvatar,
  NcEmpty, NcDock, NcBarras,
} from '../../neo';
import { useCollection, iniciais, concluida } from '../../dados/store.js';
import { lerBR } from '../../dados/datas.js';
import { arquivada } from '../tarefas/regras.js';
import { qtd } from '../../dados/texto.js';

/* Fluxo de entrega: as métricas de Kanban do RainByte, todas
   calculadas das datas que o quadro grava ao mover um card.

     lead time     da criação à conclusão (média)
     throughput    entregues por semana (média das últimas 8)
     WIP           tarefas ainda não concluídas
     idade do WIP  há quantos dias cada uma está na etapa atual
   ========================================================= */

const DIA = 86400000;
const entre = (a, b) => Math.max(0, Math.round((lerData(b) - lerData(a)) / DIA));
const media = (xs) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : null);
const decimal = (n) => String(n).replace('.', ',');
const segunda = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const FAIXAS = [['0 a 2 dias', 0, 2], ['3 a 6 dias', 3, 6], ['7 a 13 dias', 7, 13], ['14 dias ou mais', 14, Infinity]];

/** Lê data em dd/mm/aaaa (como o quadro grava concluída/criada)
    ou ISO (como o quadro grava `movida_em`). */
const lerData = (v) => {
  if (!v) return null;
  const br = lerBR(v);
  if (br) return br;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
};
/** Desde quando a tarefa está na etapa atual (card[14] do RainByte). */
const entrouNaEtapa = (t) => lerData(t.movida_em) || lerData(t.iniciada_em) || lerData(t.criada_em);
const diasDesde = (d) => { if (!d) return 0; const h = new Date(); h.setHours(0, 0, 0, 0); return Math.max(0, Math.floor((h - d) / DIA)); };

export default function FluxoEntrega({ nav, onIr, canal }) {
  const tarefas = useCollection('tarefas');
  const colunas = useCollection('colunas');

  const m = useMemo(() => {
    const feitas = tarefas.filter((t) => concluida(t) && t.concluida_em);
    const lead = media(feitas.filter((t) => t.criada_em).map((t) => entre(t.criada_em, t.concluida_em)));
    const estaSemana = segunda(new Date());
    const semanas = Array.from({ length: 8 }, (_, k) => {
      const ini = new Date(estaSemana.getTime() - (7 - k) * 7 * DIA);
      return {
        rotulo: `${String(ini.getDate()).padStart(2, '0')}/${String(ini.getMonth() + 1).padStart(2, '0')}`,
        valor: feitas.filter((t) => lerData(t.concluida_em) && segunda(lerData(t.concluida_em)).getTime() === ini.getTime()).length,
      };
    });
    const vazao = Math.round((semanas.reduce((s, x) => s + x.valor, 0) / semanas.length) * 10) / 10;
    // WIP = tudo que não chegou ao fim e não foi arquivado.
    const wip = tarefas
      .filter((t) => !concluida(t) && !arquivada(t))
      .map((t) => ({ ...t, idade: diasDesde(entrouNaEtapa(t)) }));
    const idadeMedia = media(wip.map((t) => t.idade)) ?? 0;
    const faixas = FAIXAS.map(([rotulo, de, ate]) => ({ rotulo, valor: wip.filter((t) => t.idade >= de && t.idade <= ate).length }));
    const envelhecidas = wip.filter((t) => t.idade >= 7 && t.coluna_id !== 'todo').sort((a, b) => b.idade - a.idade);
    return { lead, semanas, vazao, wip, idadeMedia, faixas, envelhecidas, entregues: tarefas.filter(concluida).length };
  }, [tarefas]);

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Fluxo de entrega" subtitle={`Quanto entra, quanto sai e quanto demora — calculado pelo quadro. ${m.entregues} tarefas entregues no total.`} />
        <NcPanel>
          <NcMetrics>
            <NcMetric label="Lead time médio" value={m.lead != null ? `${decimal(m.lead)} dias` : '—'} hint="da criação à conclusão" tone="purple" />
            <NcMetric label="Throughput" value={`${decimal(m.vazao)} por semana`} hint="média das últimas 8 semanas" tone="green" />
            <NcMetric label="Trabalho em aberto" value={m.wip.length} hint="tarefas ainda não concluídas" tone="blue" />
            <NcMetric label="Idade média" value={`${decimal(m.idadeMedia)} dias`} hint="na etapa atual" tone="orange" />
          </NcMetrics>

          <div className="nc-graficos">
            <NcSection title="Entregues por semana — últimas 8">
              <NcBarras dados={m.semanas} titulo="Tarefas concluídas por semana" tone={1} />
            </NcSection>
            <NcSection title="Há quanto tempo o trabalho está parado">
              <NcBarras dados={m.faixas} horizontal titulo="Tarefas abertas por tempo na etapa atual" />
            </NcSection>
          </div>

          <NcSection title="Envelhecidas — 7 dias ou mais na mesma etapa">
            {m.envelhecidas.length === 0 ? (
              <NcEmpty Icon={Hourglass} title="Nada parado">Nenhuma tarefa está há uma semana ou mais sem terminar.</NcEmpty>
            ) : (
              <NcList>
                {m.envelhecidas.map((t) => (
                  <NcRow key={t.id} onClick={() => onIr(`tarefas/${t.id}`)}>
                    <span className="nc-row-lead"><NcAvatar iniciais={iniciais(t.responsavel_id)} size="sm" /></span>
                    <span className="nc-row-main"><strong>{t.titulo}</strong><small>{t.codigo} · {colunas.find((c) => c.id === t.coluna_id)?.nome}</small></span>
                    <span className="nc-row-side"><NcTag tone={t.idade >= 14 ? 'coral' : 'orange'} dot>{t.idade} dias nesta etapa</NcTag></span>
                  </NcRow>
                ))}
              </NcList>
            )}
          </NcSection>
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: Activity, title: m.lead != null ? `Lead time de ${decimal(m.lead)} dias` : 'Lead time ainda sem dados', subtitle: `${m.envelhecidas.length} ${qtd(m.envelhecidas.length, 'tarefa envelhecida', 'tarefas envelhecidas')}` }}
        action={{ Icon: KanbanSquare, title: 'Abrir o quadro', subtitle: 'Destravar o que está parado', onClick: () => onIr('tarefas') }}
      />
    </>
  );
}
