import React, { useEffect, useState } from 'react';
import { Radio, Pencil, Plane, Clock4, CopyCheck } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcSplit, NcMetrics, NcMetric, NcList, NcRow, NcAvatar, NcTag, NcKv,
  NcSection, NcEmpty, NcDock, NcModal, NcButton, NcSpacer, NcChip,
} from '../../neo';
import { NcHora, NcSwitch, NcCheckbox } from '../../neo/NcFields.jsx';
import { useCollection, store } from '../../dados/store.js';
import { noMesAtual, diasAte } from '../../dados/datas.js';
import { ausenteHoje } from './Ausencias.jsx';
import { pode, semPermissao, minutos, fimDe } from './regras.js';
import { qtd } from '../../dados/texto.js';

/* Presença e jornada (PresencaView do RainByte): quem está de
   turno agora, quem está de plantão e quem está fora.

   • A escala mora no cadastro da pessoa e pode ter horário
     diferente por dia. Sem escala, vale a padrão do RainByte
     (seg a sex, 08:00 às 18:00).
   • Ausência APROVADA tira a pessoa do turno — e do plantão —
     sozinha; ninguém precisa editar a escala para dar férias.
   • Plantão (sobreaviso) é quem atende urgência fora do expediente.
   • Editar escala exige escala:gerenciar. */

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const ESCALA_PADRAO = { ini: '08:00', fim: '18:00', dias: [1, 2, 3, 4, 5], plantao: false };

export const escalaDe = (c) => ({ ...ESCALA_PADRAO, ...(c.escala || {}) });
/** Horário de um dia da semana (o do dia, se houver; senão o geral). */
export const horarioDoDia = (e, dia) => ({ ini: e.horarios?.[dia]?.ini || e.ini, fim: e.horarios?.[dia]?.fim || e.fim });

export function resumoEscala(c) {
  const e = escalaDe(c);
  if (!e.dias.length) return 'Sem turno definido';
  const faixas = [...new Set(e.dias.map((d) => { const h = horarioDoDia(e, d); return `${h.ini}–${h.fim}`; }))];
  return `${e.dias.map((d) => DIAS[d]).join(' ')} · ${faixas.join(' / ')}${c.escala ? '' : ' (padrão)'}`;
}

/** Está numa reunião agora? (agendada/em andamento, hoje, dentro do horário) */
function emReuniao(c, reunioes, agora) {
  const m = agora.getHours() * 60 + agora.getMinutes();
  return reunioes.find((r) => ['agendada', 'andamento'].includes(r.status) && diasAte(r.data) === 0
    && (r.organizador_id === c.id || (r.participantes || []).includes(c.id))
    && m >= (minutos(r.hora) ?? 9999) && m < (minutos(fimDe(r)) ?? 0)) || null;
}

/** Situação de agora: ausente → em turno → fora do turno; plantão à parte. */
export function situacaoAgora(c, ausencias, agora = new Date(), reunioes = []) {
  const fora = ausenteHoje(c.id, ausencias);
  if (fora) return { rotulo: fora.tipo === 'Férias' ? 'De férias' : `Fora (${fora.tipo.toLowerCase()})`, tone: 'gray', turno: false, plantao: false };
  const e = escalaDe(c);
  const plantao = !!e.plantao;
  const dia = agora.getDay();
  const h = horarioDoDia(e, dia);
  const m = agora.getHours() * 60 + agora.getMinutes();
  const ini = minutos(h.ini); const fim = minutos(h.fim);
  const dentro = e.dias.includes(dia) && ini != null && fim != null
    && (fim > ini ? (m >= ini && m < fim) : (m >= ini || m < fim)); // fim < início: o turno vira a noite
  const reuniao = dentro ? emReuniao(c, reunioes, agora) : null;
  if (reuniao) return { rotulo: 'Em reunião', tone: 'blue', turno: true, plantao, reuniao };
  if (dentro) return { rotulo: 'Em turno', tone: 'green', turno: true, plantao };
  if (plantao) return { rotulo: 'De sobreaviso', tone: 'orange', turno: false, plantao };
  return { rotulo: 'Fora do turno', tone: 'gray', turno: false, plantao };
}

export default function Presenca({ nav, onAviso, onIr, canal }) {
  const colaboradores = useCollection('colaboradores');
  const ausencias = useCollection('ausencias');
  const reunioes = useCollection('reunioes');
  const horas = useCollection('horas');
  const [agora, setAgora] = useState(() => new Date());
  const [selecionado, setSelecionado] = useState(null);
  const [soTurno, setSoTurno] = useState(false);
  const [editando, setEditando] = useState(null);

  useEffect(() => { const id = setInterval(() => setAgora(new Date()), 60000); return () => clearInterval(id); }, []);

  const ativos = colaboradores.filter((c) => c.ativo);
  const sit = Object.fromEntries(ativos.map((c) => [c.id, situacaoAgora(c, ausencias, agora, reunioes)]));
  const lista = ativos.filter((c) => !soTurno || sit[c.id].turno);
  const pessoa = ativos.find((c) => c.id === selecionado) || lista[0] || null;
  const emTurno = ativos.filter((c) => sit[c.id].turno);
  const plantao = ativos.filter((c) => sit[c.id].plantao);
  const fora = ativos.filter((c) => ausenteHoje(c.id, ausencias));
  const horasMes = horas.filter((h) => noMesAtual(h.data)).reduce((s, h) => s + (Number(h.horas) || 0), 0);
  const nomes = (l) => l.map((c) => c.nome.split(' ')[0]).slice(0, 3).join(', ');

  function abrirEscala(c) {
    if (!pode('escala:gerenciar')) { onAviso(semPermissao('escala:gerenciar')); return; }
    const e = escalaDe(c);
    const horarios = Object.fromEntries(DIAS.map((_, d) => [d, horarioDoDia(e, d)]));
    setEditando({ id: c.id, dias: [...e.dias], plantao: !!e.plantao, horarios });
  }

  function mudaDia(d, campo, v) {
    setEditando((x) => ({ ...x, horarios: { ...x.horarios, [d]: { ...x.horarios[d], [campo]: v } } }));
  }

  function aplicarSegunda() {
    const base = editando.horarios[1];
    setEditando((x) => ({ ...x, horarios: Object.fromEntries(DIAS.map((_, d) => [d, x.dias.includes(d) ? { ...base } : x.horarios[d]])) }));
  }

  function salvarEscala() {
    const dias = [...editando.dias].sort();
    const primeiro = editando.horarios[dias[0] ?? 1];
    const escala = {
      ini: primeiro.ini, fim: primeiro.fim, dias, plantao: editando.plantao,
      horarios: Object.fromEntries(dias.map((d) => [d, editando.horarios[d]])),
    };
    store.update('colaboradores', editando.id, { escala });
    onAviso(`Escala de ${store.get('colaboradores', editando.id)?.nome} atualizada.`);
    setEditando(null);
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Presença e jornada" subtitle={`Agora são ${agora.toTimeString().slice(0, 5)} — ${emTurno.length} ${qtd(emTurno.length, 'pessoa', 'pessoas')} em turno, ${fora.length} fora hoje.`} />
        <NcPanel
          flush
          toolbar={
            <>
              <NcChip active={soTurno} onClick={() => setSoTurno((v) => !v)}>Só quem está em turno</NcChip>
              <NcSpacer />
              <NcButton size="sm" variant="quiet" Icon={Clock4} onClick={() => onIr('horas')}>Horas apontadas</NcButton>
              {pessoa && <NcButton size="sm" Icon={Pencil} onClick={() => abrirEscala(pessoa)}>Editar escala</NcButton>}
            </>
          }
        >
          <div className="nc-pane nc-pane-topo">
            <NcMetrics>
              <NcMetric label="Em turno agora" value={emTurno.length} hint={emTurno.length ? nomes(emTurno) : 'ninguém no expediente'} tone="green" />
              <NcMetric label="De sobreaviso" value={plantao.length} hint={plantao.length ? nomes(plantao) : 'sem plantão'} tone="orange" />
              <NcMetric label="Conectadas" value={ativos.filter((c) => c.online).length} hint={`de ${ativos.length} pessoas`} tone="blue" />
              <NcMetric label="Horas no mês" value={`${String(Math.round(horasMes * 10) / 10).replace('.', ',')} h`} hint="apontadas pelo time" tone="purple" />
            </NcMetrics>
          </div>
          <NcSplit wide>
            <div className="nc-pane">
              {lista.length === 0 ? <NcEmpty Icon={Radio} title="Ninguém em turno agora" /> : (
                <NcList>
                  {lista.map((c) => (
                    <NcRow key={c.id} selected={pessoa?.id === c.id} onClick={() => setSelecionado(c.id)}>
                      <span className="nc-row-lead"><NcAvatar iniciais={c.iniciais} online={c.online} size="sm" /></span>
                      <span className="nc-row-main">
                        <strong>{c.nome}</strong>
                        <small>{c.dept} · {resumoEscala(c)}</small>
                      </span>
                      <span className="nc-row-side">
                        {sit[c.id].plantao && sit[c.id].turno && <NcTag tone="orange">Plantão</NcTag>}
                        <NcTag tone={sit[c.id].tone} dot={sit[c.id].turno}>{sit[c.id].rotulo}</NcTag>
                      </span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </div>
            <div className="nc-pane">
              {pessoa ? (
                <>
                  <NcSection title={pessoa.nome}>
                    <NcKv label="Agora">{sit[pessoa.id].rotulo}{sit[pessoa.id].reuniao ? ` — ${sit[pessoa.id].reuniao.assunto}` : ''}</NcKv>
                    <NcKv label="Área">{pessoa.dept || '—'}</NcKv>
                    <NcKv label="Plantão">{escalaDe(pessoa).plantao ? 'Sim, atende urgência fora do expediente' : 'Não'}</NcKv>
                    <NcKv label="Sistema">{pessoa.online ? 'Conectado agora' : 'Desconectado'}</NcKv>
                  </NcSection>
                  <NcSection title={pessoa.escala ? 'Escala da semana' : 'Escala da semana (padrão)'}>
                    {DIAS.map((rotulo, d) => {
                      const e = escalaDe(pessoa);
                      const h = horarioDoDia(e, d);
                      return <NcKv key={rotulo} label={rotulo}>{e.dias.includes(d) ? `${h.ini} às ${h.fim}` : 'folga'}</NcKv>;
                    })}
                  </NcSection>
                  <NcSection title="Ausências aprovadas">
                    {ausencias.filter((a) => a.colaborador_id === pessoa.id && a.status === 'aprovada').length === 0
                      ? <NcEmpty Icon={Plane} title="Nenhuma ausência aprovada" />
                      : (
                        <NcList>
                          {ausencias.filter((a) => a.colaborador_id === pessoa.id && a.status === 'aprovada').map((a) => (
                            <NcRow key={a.id} onClick={() => onIr(`ausencias/${a.id}`)}>
                              <span className="nc-row-main"><strong>{a.tipo}</strong><small>{a.inicio} a {a.fim}</small></span>
                            </NcRow>
                          ))}
                        </NcList>
                      )}
                  </NcSection>
                </>
              ) : <NcEmpty Icon={Radio} title="Escolha alguém" />}
            </div>
          </NcSplit>
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{ Icon: Radio, title: `${emTurno.length} em turno · ${plantao.length} de sobreaviso`, subtitle: plantao.length ? `Plantão: ${nomes(plantao)}` : 'ninguém de plantão agora' }}
        action={{ Icon: Plane, title: 'Ausências e férias', subtitle: 'Pedidos e aprovações', onClick: () => onIr('ausencias') }}
      />

      {editando && (
        <NcModal
          title={`Escala de ${store.get('colaboradores', editando.id)?.nome}`}
          description="Ausência aprovada (férias, folga, atestado) tira a pessoa do turno sozinha — inclusive do plantão."
          fecharLabel="Cancelar"
          acaoLabel="Salvar escala"
          acao={salvarEscala}
          onClose={() => setEditando(null)}
        >
          {DIAS.map((rotulo, d) => {
            const ligado = editando.dias.includes(d);
            return (
              <div className="nc-form-row" key={rotulo}>
                <NcCheckbox
                  label={rotulo}
                  descricao={ligado ? 'trabalha' : 'folga'}
                  checked={ligado}
                  onChange={(m) => setEditando((x) => ({ ...x, dias: m ? [...x.dias, d] : x.dias.filter((y) => y !== d) }))}
                />
                {ligado && <NcHora label="Começa às" value={editando.horarios[d].ini} onChange={(v) => mudaDia(d, 'ini', v)} />}
                {ligado && <NcHora label="Termina às" value={editando.horarios[d].fim} onChange={(v) => mudaDia(d, 'fim', v)} ajuda="Antes do começo = vira a noite." />}
              </div>
            );
          })}
          <NcButton size="sm" variant="quiet" Icon={CopyCheck} onClick={aplicarSegunda}>Usar o horário de segunda em todos os dias marcados</NcButton>
          <NcSwitch label="Fica de plantão para urgências fora do expediente" checked={editando.plantao} onChange={(v) => setEditando({ ...editando, plantao: v })} />
        </NcModal>
      )}
    </>
  );
}
