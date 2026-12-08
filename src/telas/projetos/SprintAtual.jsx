import React, { useMemo, useState } from 'react';
import { Timer, Repeat, ListOrdered } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcMetrics, NcMetric, NcSection, NcList, NcRow, NcTag, NcAvatar,
  NcEmpty, NcDock, NcLinha, TOM_GRAFICO, NcSpacer, NcButton, NcSelect,
} from '../../neo';
import { useCollection, iniciais, concluida, nomeProjeto, nomeColaborador, store } from '../../dados/store.js';
import { moverNoQuadro, precisaPerguntarDeploy } from '../tarefas/regras.js';
import { ModalDeployTarefa } from '../tarefas/ModalDeploy.jsx';
import { ESTADOS_SPRINT, numerosDaSprint } from './Sprints.jsx';
import { lerBR, paraBR, diasAte, quando } from '../../dados/datas.js';
import { TONS_PRIORIDADE, NOMES_PRIORIDADE } from '../../app/ModalTarefa.jsx';
import { qtd } from '../../dados/texto.js';

/* Sprint atual: a execução. O burndown compara o que falta
   (pontos ainda abertos, dia a dia, pela data de conclusão das
   tarefas) com a linha ideal. Tudo derivado do quadro.
   Como no RainByte, dá para acompanhar qualquer sprint: abre na
   que está em andamento e o seletor troca. A capacidade sugerida
   é a velocidade média das sprints já encerradas. */

export default function SprintAtual({ nav, onAviso, onIr, canal }) {
  const sprints = useCollection('sprints');
  const tarefas = useCollection('tarefas');
  const colunas = useCollection('colunas');
  const releases = useCollection('releases');
  const [escolhida, setEscolhida] = useState('');
  const [perguntarDeploy, setPerguntarDeploy] = useState(null);
  const sprint = sprints.find((s) => s.id === escolhida) || sprints.find((s) => s.status === 'andamento') || sprints[0];
  const concluidas = sprints.filter((s) => s.status === 'concluida');
  const capacidade = concluidas.length ? Math.round(concluidas.reduce((x, s) => x + numerosDaSprint(s.id).pontosFeitos, 0) / concluidas.length) : 0;

  const dados = useMemo(() => {
    if (!sprint) return null;
    const ts = tarefas.filter((t) => t.sprint_id === sprint.id);
    const total = ts.reduce((s, t) => s + (t.pontos || 0), 0);
    const ini = lerBR(sprint.inicio);
    const fim = lerBR(sprint.fim);
    if (!ini || !fim || fim < ini) return { ts, total, feitos: ts.filter(concluida).reduce((s, t) => s + (t.pontos || 0), 0), serie: [] };
    const dias = Math.max(1, Math.round((fim - ini) / 86400000));
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    // Até 31 pontos no eixo, sempre do primeiro ao último dia — a
    // linha ideal termina em zero no fim da sprint (RainByte).
    const n = Math.min(31, dias + 1);
    const serie = [];
    for (let k = 0; k < n; k += 1) {
      const i = Math.round((k * dias) / (n - 1));
      const dia = new Date(ini.getTime() + i * 86400000);
      const feitosAte = ts.filter((t) => concluida(t) && t.concluida_em && lerBR(t.concluida_em) <= dia)
        .reduce((s, t) => s + (t.pontos || 0), 0);
      serie.push({
        rotulo: paraBR(dia).slice(0, 5),
        ideal: Math.round(total - (total * i) / dias),
        restante: dia <= hoje ? total - feitosAte : null,
      });
    }
    const feitos = ts.filter(concluida).reduce((s, t) => s + (t.pontos || 0), 0);
    return { ts, total, feitos, serie };
  }, [sprint, tarefas]);

  if (!sprint) {
    return (
      <>
        <NcStage>
          <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Sprint atual" subtitle="Nenhuma sprint cadastrada ainda." />
          <NcPanel>
            <NcEmpty Icon={Timer} title="Nenhuma sprint ainda">
              Crie uma sprint em Sprints, com início, fim e tarefas com pontos, para acompanhar o burndown aqui.
            </NcEmpty>
          </NcPanel>
        </NcStage>
        <NcDock nav={nav} context={{ Icon: Timer, title: 'Sem sprint em andamento', subtitle: 'planeje a próxima' }} action={{ Icon: Repeat, title: 'Ir para Sprints', subtitle: 'Planejar ou começar', onClick: () => onIr('sprints') }} />
      </>
    );
  }

  const { ts, total, feitos, serie } = dados;
  const faltam = diasAte(sprint.fim);
  const prontas = ts.filter(concluida);
  const pct = total ? Math.round((feitos / total) * 100) : (ts.length ? Math.round((prontas.length / ts.length) * 100) : 0);
  const release = sprint.release_id && releases.find((r) => r.id === sprint.release_id);
  // Ritmo: pontos que faltam vs. o que a linha ideal permitiria hoje.
  const idealHoje = serie.filter((p) => p.restante != null).slice(-1)[0]?.ideal ?? total;
  const atraso = (total - feitos) - idealHoje;

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title={sprint.nome}
          subtitle={[sprint.objetivo || 'Sem objetivo definido', nomeProjeto(sprint.projeto_id), `${sprint.inicio || '?'} a ${sprint.fim || '?'}`, release && `versão ${release.versao}`].filter(Boolean).join(' · ')}
        />
        <NcPanel
          toolbar={
            <>
              <NcSelect
                compacto
                label="Qual sprint acompanhar?"
                value={sprint.id}
                onChange={setEscolhida}
                options={sprints.map((s) => ({ value: s.id, label: `${s.nome} · ${ESTADOS_SPRINT[s.status]?.[0] || s.status || '—'}` }))}
              />
              <NcButton size="sm" variant="quiet" Icon={ListOrdered} onClick={() => onIr('backlog')}>Puxar do backlog</NcButton>
              <NcSpacer />
            </>
          }
        >
          <NcMetrics>
            <NcMetric label="Comprometido" value={`${total} pts`} hint={`${ts.length} tarefas na sprint`} tone="purple" />
            <NcMetric label="Concluído" value={`${feitos} pts`} hint={`${prontas.length} tarefas prontas · ${pct}%`} tone="green" />
            <NcMetric label="Restante" value={`${total - feitos} pts`} hint={faltam != null ? `faltam ${Math.max(0, faltam)} ${qtd(Math.max(0, faltam), 'dia', 'dias')}${atraso > 0 ? ` · ${atraso} pts atrás do ideal` : ''}` : 'sem data de fim'} tone={total - feitos > 0 ? 'orange' : 'green'} />
            <NcMetric label="Capacidade sugerida" value={`${capacidade} pts`} hint="velocidade média das sprints encerradas" tone="blue" />
          </NcMetrics>

          <NcSection title="Burndown — pontos que faltam">
            {serie.length === 0 ? (
              <NcEmpty Icon={Timer} title="Sem datas para desenhar">Defina início e fim na sprint para ver o burndown.</NcEmpty>
            ) : (
            <NcLinha
              /* Depois de hoje não há dado real: a linha fica parada no
                 último valor conhecido, sem inventar previsão. */
              dados={serie.map((p, i) => ({ ...p, restante: p.restante ?? serie.slice(0, i).filter((x) => x.restante != null).slice(-1)[0]?.restante ?? total }))}
              series={[
                { id: 'ideal', label: 'Linha ideal', cor: TOM_GRAFICO.purple },
                { id: 'restante', label: 'Faltando de verdade', cor: TOM_GRAFICO.blue },
              ]}
              titulo="Pontos restantes ao longo da sprint"
            />
            )}
          </NcSection>

          <NcSection title="Cards da sprint">
            {ts.length === 0 ? (
              <NcEmpty Icon={ListOrdered} title="Sprint sem tarefas">Puxe itens do backlog para começar.</NcEmpty>
            ) : (
              <NcList>
                {[...ts].sort((a, b) => colunas.findIndex((c) => c.id === a.coluna_id) - colunas.findIndex((c) => c.id === b.coluna_id)).map((t) => {
                  const i = colunas.findIndex((c) => c.id === t.coluna_id);
                  const prox = colunas[i + 1];
                  return (
                    <NcRow
                      key={t.id}
                      aria-label={prox ? `Avançar ${t.titulo} para ${prox.nome}` : `${t.titulo}, concluída`}
                      onClick={() => {
                        if (!prox) { onIr(`tarefas/${t.id}`); return; }
                        // Mesma regra do quadro: limite de WIP, datas do fluxo,
                        // aviso ao responsável e o chamado de origem acompanhando.
                        const r = moverNoQuadro(t, prox.id);
                        if (!r.ok) { if (r.motivo) onAviso(r.motivo); return; }
                        onAviso(`${t.codigo} foi para ${prox.nome}.`);
                        const movida = store.get('tarefas', t.id);
                        if (precisaPerguntarDeploy(movida)) setPerguntarDeploy(movida);
                      }}
                    >
                      <span className="nc-row-lead"><NcAvatar iniciais={iniciais(t.responsavel_id)} size="sm" /></span>
                      <span className="nc-row-main"><strong>{t.titulo}</strong><small>{t.codigo} · {nomeColaborador(t.responsavel_id)} · {t.pontos ?? '?'} pontos{prox ? ' · clique para avançar' : ''}</small></span>
                      <span className="nc-row-side">
                        <NcTag tone={TONS_PRIORIDADE[t.prioridade]}>{NOMES_PRIORIDADE[t.prioridade]}</NcTag>
                        <NcTag tone={concluida(t) ? 'green' : 'blue'} dot={!concluida(t)}>{colunas[i]?.nome}</NcTag>
                      </span>
                    </NcRow>
                  );
                })}
              </NcList>
            )}
          </NcSection>
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{ Icon: Timer, title: `${String(sprint.nome || 'Sprint').split('—')[0].trim()} — ${pct}%`, subtitle: `${total - feitos} pontos faltando${faltam != null ? ` · ${Math.max(0, faltam)} dias` : ''}` }}
        action={{ Icon: Repeat, title: 'Encerrar ou planejar', subtitle: 'Abre Sprints', onClick: () => onIr(`sprints/${sprint.id}`) }}
      />
      {perguntarDeploy && <ModalDeployTarefa tarefa={perguntarDeploy} onAviso={onAviso} onClose={() => setPerguntarDeploy(null)} />}
    </>
  );
}
