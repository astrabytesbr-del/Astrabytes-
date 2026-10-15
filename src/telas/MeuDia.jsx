import React, { useEffect, useState } from 'react';
import { Sunrise, Plus, CalendarClock, SquareCheckBig, ListChecks, Gavel, Megaphone, Send, Bell, CircleCheck } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcTabs, NcMetrics, NcMetric, NcList, NcRow,
  NcTag, NcAvatar, NcAvatars, NcEmpty, NcDock, NcSection, NcButton, NcKv, brlCurto,
} from '../neo';
import { NcTexto, NcSegmentado } from '../neo/NcFields.jsx';
import { HUMOR } from './equipe/Checkins.jsx';
import {
  useCollection, useResumo, store, iniciais, iniciaisDe, ehAtrasada, concluida,
  nomeCliente, nomeProjeto, CURRENT_USER,
} from '../dados/store.js';
import { diasAte, quando, saudacao, hojePorExtenso, hojeBR, chaveBR } from '../dados/datas.js';
import ModalTarefa, { TONS_PRIORIDADE, NOMES_PRIORIDADE } from '../app/ModalTarefa.jsx';
import { ehResponsavel, meusAvisos, meuPapel, alertasAutomaticos, arquivada } from './tarefas/regras.js';
import { useMeusRascunhos } from '../app/fluxos/rascunhos.js';
import { DEFINICOES, rotaDoFluxo } from '../app/fluxos/index.js';

/* O que a pessoa abre às 8h: o dia dela, e nada mais
   (MeusItensView: Meu dia + Meus itens). */

const ABAS = [
  { id: 'hoje', label: 'Hoje', Icon: Sunrise },
  { id: 'semana', label: 'Próximos 7 dias', Icon: CalendarClock },
  { id: 'tudo', label: 'Meus itens', Icon: ListChecks },
];

const CHECKIN_VAZIO = { fiz: '', vou_fazer: '', bloqueio: '' };

export default function MeuDia({ nav, onAviso, canal, onIr }) {
  const tarefas = useCollection('tarefas');
  const colunas = useCollection('colunas');
  const reunioes = useCollection('reunioes');
  const chamados = useCollection('chamados');
  const checkins = useCollection('checkins');
  const comunicados = useCollection('comunicados');
  const ausencias = useCollection('ausencias');
  const reembolsos = useCollection('reembolsos');
  const despesas = useCollection('despesas');
  const notificacoes = useCollection('notificacoes');
  const horas = useCollection('horas');
  const resumo = useResumo();
  const rascunhos = useMeusRascunhos();
  const eu = CURRENT_USER.colaborador_id;
  const gestor = ['ADMIN', 'GESTOR', 'FINANCEIRO'].includes(meuPapel());

  useEffect(() => { alertasAutomaticos(); }, []);

  const [humor, setHumor] = useState('bem');
  const [ci, setCi] = useState(CHECKIN_VAZIO);
  const [tentouCi, setTentouCi] = useState(false);
  const [aba, setAba] = useState('hoje');
  const [criando, setCriando] = useState(false);

  const limite = aba === 'hoje' ? 0 : 7;
  const todasMinhas = tarefas.filter((t) => ehResponsavel(t, eu));
  const minhas = todasMinhas.filter((t) => !concluida(t));
  const minhasAtrasadas = minhas.filter(ehAtrasada);
  const doPeriodo = minhas
    .filter((t) => { const n = diasAte(t.prazo); return n == null || n <= limite; })
    .sort((a, b) => (ehAtrasada(b) - ehAtrasada(a)) || (chaveBR(a.prazo) || '99999999').localeCompare(chaveBR(b.prazo) || '99999999'));

  const comigo = (r) => r.participantes.includes(eu) || r.organizador_id === eu;
  const agenda = reunioes
    .filter((r) => { const n = diasAte(r.data); return n != null && n >= 0 && n <= limite && comigo(r) && r.status !== 'cancelada'; })
    .sort((a, b) => (chaveBR(a.data) + a.hora).localeCompare(chaveBR(b.data) + b.hora));
  const reunioesHoje = reunioes.filter((r) => diasAte(r.data) === 0 && comigo(r) && r.status !== 'cancelada' && r.status !== 'concluida');

  const esperando = chamados.filter((c) => c.status === 'aguardando');
  const meuCheckin = checkins.find((c) => c.colaborador_id === eu && diasAte(c.data) === 0);
  const naoLidos = comunicados.filter((c) => !(c.lido_por || []).includes(eu));
  const avisosNaoLidos = meusAvisos(notificacoes).filter((n) => !n.lido).length;
  const aprovacoes = gestor ? [
    ...ausencias.filter((a) => a.status === 'pendente').map((a) => ({ id: a.id, titulo: `${a.tipo} de ${store.get('colaboradores', a.colaborador_id)?.nome}`, sub: `${a.inicio} a ${a.fim}`, rota: `ausencias/${a.id}` })),
    ...reembolsos.filter((r) => r.status === 'pendente').map((r) => ({ id: r.id, titulo: `Reembolso: ${r.descricao}`, sub: brlCurto(r.valor), rota: `reembolsos/${r.id}` })),
    ...despesas.filter((d) => d.status === 'pendente').map((d) => ({ id: d.id, titulo: `Despesa: ${d.descricao}`, sub: brlCurto(d.valor), rota: `despesas/${d.id}` })),
  ] : [];

  const minhasHoras = horas.filter((h) => h.colaborador_id === eu).reduce((s, h) => s + (Number(h.horas) || 0), 0);
  const minhasAusencias = ausencias.filter((a) => a.colaborador_id === eu);
  const nomeColuna = (id) => colunas.find((c) => c.id === id)?.nome || '—';

  const erroCi = tentouCi && !ci.vou_fazer.trim() && !ci.fiz.trim() ? 'Conte o que fez ou o que vai fazer.' : null;
  function publicarCheckin() {
    setTentouCi(true);
    if (!ci.vou_fazer.trim() && !ci.fiz.trim()) return;
    store.insert('checkins', { colaborador_id: eu, data: hojeBR(), humor, fiz: ci.fiz.trim(), vou_fazer: ci.vou_fazer.trim(), bloqueio: ci.bloqueio.trim() });
    setCi(CHECKIN_VAZIO);
    setTentouCi(false);
    onAviso('Check-in publicado. Bom trabalho hoje!');
  }
  const muda = (k) => (v) => setCi((x) => ({ ...x, [k]: v }));
  const pedem = doPeriodo.length + esperando.length;

  const linhaTarefa = (t, comColuna = false) => (
    <NcRow key={t.id} onClick={() => onIr(`tarefas/${t.id}`)} aria-label={`Abrir ${t.codigo} ${t.titulo} no quadro`}>
      <span className="nc-row-lead">
        {concluida(t)
          ? <CircleCheck strokeWidth={1.9} aria-hidden="true" className="nc-icon green" />
          : <SquareCheckBig strokeWidth={1.9} aria-hidden="true" className="nc-icon gray" />}
      </span>
      <span className="nc-row-main">
        <strong>{t.titulo}</strong>
        <small>{t.codigo} · {comColuna ? `${nomeColuna(t.coluna_id)}${arquivada(t) ? ' (arquivada)' : ''}` : nomeProjeto(t.projeto_id)} · {t.prazo ? `prazo ${quando(t.prazo)}` : 'sem prazo'}</small>
      </span>
      <span className="nc-row-side">
        {ehAtrasada(t) && <NcTag tone="coral" dot>Atrasada</NcTag>}
        {(comColuna || t.prioridade === 'alta') && <NcTag tone={TONS_PRIORIDADE[t.prioridade]}>{NOMES_PRIORIDADE[t.prioridade]}</NcTag>}
      </span>
    </NcRow>
  );

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title={`${saudacao()}, ${CURRENT_USER.nome.split(' ')[0]}`}
          subtitle={`${hojePorExtenso()}. ${pedem ? `${pedem} coisa${pedem === 1 ? '' : 's'} pede${pedem === 1 ? '' : 'm'} você.` : 'Nada urgente por aqui.'}`}
        />

        <NcPanel toolbar={<NcTabs tabs={ABAS} active={aba} onChange={setAba} label="Período do meu dia" />}>
          {aba === 'tudo' ? (
            <>
              <NcMetrics>
                <NcMetric label="Minhas tarefas" value={todasMinhas.length} hint={`${minhas.length} abertas`} tone="blue" />
                <NcMetric label="Minhas horas" value={`${minhasHoras.toFixed(1).replace('.', ',')} h`} hint="registradas" tone="green" />
                <NcMetric label="Minhas ausências" value={minhasAusencias.length} hint={`${minhasAusencias.filter((a) => a.status === 'pendente').length} esperando aprovação`} tone="purple" />
              </NcMetrics>
              <NcSection title="Todas as suas tarefas">
                {todasMinhas.length === 0 ? (
                  <NcEmpty Icon={SquareCheckBig} title="Nenhuma tarefa com você">Quando alguém te passar uma tarefa, ela aparece aqui.</NcEmpty>
                ) : (
                  <NcList>{[...todasMinhas].sort((a, b) => concluida(a) - concluida(b)).map((t) => linhaTarefa(t, true))}</NcList>
                )}
              </NcSection>
            </>
          ) : (
            <>
              <NcMetrics>
                <NcMetric
                  label="Suas tarefas"
                  value={minhas.length}
                  hint={minhasAtrasadas.length ? `${minhasAtrasadas.length} atrasada${minhasAtrasadas.length === 1 ? '' : 's'}` : 'em dia'}
                  tone={minhasAtrasadas.length ? 'coral' : 'green'}
                />
                <NcMetric
                  label="Reuniões hoje"
                  value={reunioesHoje.length}
                  hint={resumo.proximaReuniao && comigo(resumo.proximaReuniao) ? `próxima às ${resumo.proximaReuniao.hora}` : 'com você'}
                  tone="purple"
                />
                {gestor && <NcMetric label="Aprovações" value={aprovacoes.length} hint="esperando você" tone={aprovacoes.length ? 'orange' : 'teal'} />}
                <NcMetric label="Avisos" value={avisosNaoLidos} hint="não lidos" tone={avisosNaoLidos ? 'gold' : 'green'} />
              </NcMetrics>

              {/* Cadastros guiados deixados pela metade (Fonte 26 §74). */}
              {rascunhos.length > 0 && (
                <NcSection title={`Continuar de onde parou · ${rascunhos.length}`}>
                  <NcList>
                    {rascunhos.map((r) => {
                      const rota = rotaDoFluxo(r.fluxo);
                      const def = DEFINICOES[rota];
                      if (!def) return null;
                      return (
                        <NcRow key={r.id} onClick={() => onIr(r.estado?.param ? `${rota}/${r.estado.param}` : rota)}>
                          <span className="nc-row-main">
                            <strong>{def.titulo}</strong>
                            <small>{def.descrever ? def.descrever({ ...def.inicial(r.estado?.param), ...r.estado?.dados }) : 'rascunho'} · salvo {new Date(r.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</small>
                          </span>
                          <span className="nc-row-side"><NcTag tone="gray">Rascunho</NcTag></span>
                        </NcRow>
                      );
                    })}
                  </NcList>
                </NcSection>
              )}

              <NcSection title="Seu check-in de hoje">
                {meuCheckin ? (
                  <>
                    <NcKv label="Fiz">{meuCheckin.fiz || '—'}</NcKv>
                    <NcKv label="Vou fazer">{meuCheckin.vou_fazer || '—'}</NcKv>
                    <NcKv label="Bloqueio">{meuCheckin.bloqueio || 'Nenhum'}</NcKv>
                  </>
                ) : (
                  <>
                    <NcSegmentado label="Como você está?" value={humor} onChange={setHumor} options={Object.entries(HUMOR).map(([value, [label, Icon]]) => ({ value, label, Icon }))} />
                    <NcTexto label="O que você fez (ontem ou hoje cedo)?" value={ci.fiz} onChange={muda('fiz')} opcional />
                    <NcTexto label="O que vai fazer hoje?" value={ci.vou_fazer} onChange={muda('vou_fazer')} erro={erroCi} placeholder="Ex.: fechar o TEF do Mercado Sapucaí" />
                    <NcTexto label="Algum bloqueio?" value={ci.bloqueio} onChange={muda('bloqueio')} opcional />
                    <NcButton size="sm" Icon={Send} onClick={publicarCheckin}>Publicar check-in</NcButton>
                  </>
                )}
              </NcSection>

              <NcSection title={`Suas tarefas${minhasAtrasadas.length ? ` · ${minhasAtrasadas.length} atrasada${minhasAtrasadas.length === 1 ? '' : 's'}` : ''}`}>
                {doPeriodo.length === 0 ? (
                  <NcEmpty Icon={SquareCheckBig} title="Nada para este período">
                    Seu dia está limpo. Se quiser adiantar algo, o botão do rodapé cria uma tarefa nova.
                  </NcEmpty>
                ) : (
                  <NcList>{doPeriodo.map((t) => linhaTarefa(t))}</NcList>
                )}
              </NcSection>

              <NcSection title="Sua agenda">
                {agenda.length === 0 ? (
                  <NcEmpty Icon={CalendarClock} title="Agenda livre">
                    Nenhuma reunião com você {aba === 'hoje' ? 'hoje' : 'nos próximos dias'}.
                  </NcEmpty>
                ) : (
                  <NcList>
                    {agenda.map((r) => (
                      <NcRow key={r.id} onClick={() => onIr(`agenda/${r.id}`)}>
                        <span className="nc-row-time">{r.hora}</span>
                        <span className="nc-row-main">
                          <strong>{r.assunto}</strong>
                          <small>{quando(r.data)} · {r.local} · {r.participantes.length} pessoas</small>
                        </span>
                        <span className="nc-row-side">
                          <NcAvatars ids={r.participantes} resolve={iniciais} />
                          {r.status === 'concluida' && <NcTag tone="gray">Já aconteceu</NcTag>}
                        </span>
                      </NcRow>
                    ))}
                  </NcList>
                )}
              </NcSection>

              {gestor && (
                <NcSection title={`Esperando sua aprovação${aprovacoes.length ? ` · ${aprovacoes.length}` : ''}`}>
                  {aprovacoes.length === 0 ? (
                    <NcEmpty Icon={Gavel} title="Nenhuma aprovação pendente" />
                  ) : (
                    <NcList>
                      {aprovacoes.map((a) => (
                        <NcRow key={a.id} onClick={() => onIr(a.rota)}>
                          <span className="nc-row-lead"><Gavel strokeWidth={1.8} aria-hidden="true" className="nc-icon blue" /></span>
                          <span className="nc-row-main"><strong>{a.titulo}</strong><small>{a.sub}</small></span>
                          <span className="nc-row-side"><NcTag tone="orange" dot>Decidir</NcTag></span>
                        </NcRow>
                      ))}
                    </NcList>
                  )}
                </NcSection>
              )}

              <NcSection title="Comunicados e avisos">
                {naoLidos.length === 0 ? (
                  <NcEmpty Icon={Megaphone} title="Nenhum comunicado novo" />
                ) : (
                  <NcList>
                    {naoLidos.slice(0, 3).map((c) => (
                      <NcRow key={c.id} onClick={() => onIr(`comunicacao/${c.id}`)}>
                        <span className="nc-row-lead"><Megaphone strokeWidth={1.8} aria-hidden="true" className="nc-icon orange" /></span>
                        <span className="nc-row-main"><strong>{c.titulo}</strong><small>{quando(c.data)}</small></span>
                      </NcRow>
                    ))}
                  </NcList>
                )}
                <div className="nc-chips">
                  <NcButton size="sm" variant="quiet" Icon={Megaphone} onClick={() => onIr('comunicacao')}>Comunicados</NcButton>
                  <NcButton size="sm" variant="quiet" Icon={Bell} onClick={() => onIr('avisos')}>{`Avisos${avisosNaoLidos ? ` (${avisosNaoLidos})` : ''}`}</NcButton>
                </div>
              </NcSection>

              {esperando.length > 0 && (
                <NcSection title="Clientes esperando resposta">
                  <NcList>
                    {esperando.map((c) => (
                      <NcRow key={c.id} onClick={() => onIr(`atendimento/${c.id}`)}>
                        <span className="nc-row-lead">
                          <NcAvatar iniciais={iniciaisDe(nomeCliente(c.cliente_id))} size="sm" />
                        </span>
                        <span className="nc-row-main">
                          <strong>{c.assunto}</strong>
                          <small>{nomeCliente(c.cliente_id)} · {c.canal} · aberto {c.aberto}</small>
                        </span>
                        <span className="nc-row-side">
                          {c.nao_lidas > 0 && <NcTag tone="coral" dot>{c.nao_lidas} não lidas</NcTag>}
                        </span>
                      </NcRow>
                    ))}
                  </NcList>
                </NcSection>
              )}
            </>
          )}
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{
          Icon: resumo.proximaReuniao ? CalendarClock : SquareCheckBig,
          title: resumo.proximaReuniao ? `Próxima às ${resumo.proximaReuniao.hora}` : 'Agenda de hoje',
          subtitle: resumo.proximaReuniao
            ? `${resumo.proximaReuniao.assunto} · ${doPeriodo.length} tarefas suas`
            : `${doPeriodo.length} tarefas · ${esperando.length} clientes esperando`,
        }}
        action={{ Icon: Plus, title: 'Nova tarefa', subtitle: 'Entra no seu dia', onClick: () => setCriando(true) }}
      />

      {criando && (
        <ModalTarefa
          inicial={{ responsavel_id: eu }}
          onClose={() => setCriando(false)}
          onSalvo={(t) => { setCriando(false); onAviso(`Pronto, ${t.codigo} entrou no seu dia.`); }}
        />
      )}
    </>
  );
}
