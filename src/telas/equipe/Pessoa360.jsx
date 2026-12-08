import React, { useState } from 'react';
import { LayoutGrid, History, Inbox, SquareCheckBig, CalendarDays, Heart } from 'lucide-react';
import { NcModal, NcTabs, NcMetrics, NcMetric, NcList, NcRow, NcTag, NcEmpty, NcSection } from '../../neo';
import { useCollection, concluida, nomeColaborador } from '../../dados/store.js';
import { quando } from '../../dados/datas.js';
import { qtd } from '../../dados/texto.js';

/* Atividade 360 (Colaborador360Modal do RainByte): tudo o que
   passa por uma pessoa — auditoria, atendimentos, tarefas,
   agenda, reconhecimentos e check-ins — numa janela só. */

const ABAS = [
  { id: 'resumo', label: 'Resumo', Icon: LayoutGrid },
  { id: 'atividade', label: 'Atividade', Icon: History },
  { id: 'chamados', label: 'Atendimentos', Icon: Inbox },
  { id: 'tarefas', label: 'Tarefas', Icon: SquareCheckBig },
  { id: 'agenda', label: 'Agenda', Icon: CalendarDays },
  { id: 'interacoes', label: 'Interações', Icon: Heart },
];

const dataHora = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso || '') : `${d.toLocaleDateString('pt-BR')} ${d.toTimeString().slice(0, 5)}`;
};

export default function Pessoa360({ pessoa, onFechar, onIr }) {
  const [aba, setAba] = useState('resumo');
  const auditoria = useCollection('auditoria');
  const chamados = useCollection('chamados');
  const tarefas = useCollection('tarefas');
  const reunioes = useCollection('reunioes');
  const deploys = useCollection('deploys');
  const kudos = useCollection('kudos');
  const checkins = useCollection('checkins');
  const ausencias = useCollection('ausencias');

  const id = pessoa.id;
  const eventos = auditoria.filter((e) => e.quem === pessoa.nome).slice(0, 200);
  const atendimentos = chamados.filter((c) => c.responsavel_id === id);
  const minhas = tarefas.filter((t) => t.responsavel_id === id);
  const agenda = reunioes.filter((r) => r.organizador_id === id || (r.participantes || []).includes(id));
  const meusDeploys = deploys.filter((d) => d.por_id === id);
  const reconhecimentos = kudos.filter((k) => k.para_id === id || k.de_id === id);
  const meusCheckins = checkins.filter((c) => c.colaborador_id === id);
  const fora = ausencias.filter((a) => a.colaborador_id === id);

  const ir = (rota) => { onFechar(); onIr(rota); };
  const vazio = (texto) => <NcEmpty title={texto} />;

  return (
    <NcModal title={`Atividade 360 — ${pessoa.nome}`} description={`${pessoa.cargo || 'Sem cargo'} · ${pessoa.dept || 'Sem área'} · ${pessoa.nivel || ''}`} fecharLabel="Fechar" onClose={onFechar}>
      <NcTabs tabs={ABAS} active={aba} onChange={setAba} label="O que ver desta pessoa" />

      {aba === 'resumo' && (
        <NcSection>
          <NcMetrics>
            <NcMetric label="Atendimentos" value={atendimentos.length} hint="sob responsabilidade" tone="blue" />
            <NcMetric label="Tarefas" value={minhas.filter((t) => !concluida(t)).length} hint={`abertas · ${minhas.length} no total`} tone="purple" />
            <NcMetric label="Reuniões" value={agenda.length} hint={`${meusDeploys.length} ${qtd(meusDeploys.length, 'deploy', 'deploys')} · ${eventos.length} ${qtd(eventos.length, 'evento', 'eventos')}`} tone="green" />
            <NcMetric label="Ausências" value={fora.length} hint="registradas" tone="coral" />
          </NcMetrics>
        </NcSection>
      )}

      {aba === 'atividade' && (eventos.length ? (
        <NcList>
          {eventos.map((e) => (
            <NcRow key={e.id} statica>
              <span className="nc-row-main"><strong>{e.texto}</strong><small>{dataHora(e.em)}</small></span>
            </NcRow>
          ))}
        </NcList>
      ) : vazio('Sem eventos de auditoria desta pessoa.'))}

      {aba === 'chamados' && (atendimentos.length ? (
        <NcList>
          {atendimentos.map((c) => (
            <NcRow key={c.id} onClick={() => ir(`chamados/${c.id}`)}>
              <span className="nc-row-main"><strong>{c.assunto}</strong><small>{c.codigo} · {c.canal}</small></span>
              <span className="nc-row-side"><NcTag tone={c.status === 'resolvido' ? 'green' : 'orange'}>{c.status === 'resolvido' ? 'Resolvido' : 'Aberto'}</NcTag></span>
            </NcRow>
          ))}
        </NcList>
      ) : vazio('Nenhum atendimento.'))}

      {aba === 'tarefas' && (minhas.length ? (
        <NcList>
          {minhas.map((t) => (
            <NcRow key={t.id} onClick={() => ir(`tarefas/${t.id}`)}>
              <span className="nc-row-main"><strong>{t.titulo}</strong><small>{t.codigo} · prazo {quando(t.prazo)}</small></span>
              <span className="nc-row-side"><NcTag tone={concluida(t) ? 'green' : 'blue'}>{concluida(t) ? 'Feita' : 'Aberta'}</NcTag></span>
            </NcRow>
          ))}
        </NcList>
      ) : vazio('Nenhuma tarefa atribuída.'))}

      {aba === 'agenda' && (agenda.length ? (
        <NcList>
          {agenda.map((r) => (
            <NcRow key={r.id} onClick={() => ir(`agenda/${r.id}`)}>
              <span className="nc-row-time">{r.hora}</span>
              <span className="nc-row-main"><strong>{r.assunto}</strong><small>{r.data} · {quando(r.data)}</small></span>
            </NcRow>
          ))}
        </NcList>
      ) : vazio('Sem reuniões na agenda.'))}

      {aba === 'interacoes' && (
        <>
          <NcSection title="Reconhecimentos">
            {reconhecimentos.length ? (
              <NcList>
                {reconhecimentos.slice(0, 20).map((k) => (
                  <NcRow key={k.id} statica>
                    <span className="nc-row-main"><strong>{nomeColaborador(k.de_id).split(' ')[0]} para {nomeColaborador(k.para_id).split(' ')[0]}</strong><small>{k.mensagem}</small></span>
                  </NcRow>
                ))}
              </NcList>
            ) : vazio('Sem reconhecimentos.')}
          </NcSection>
          <NcSection title="Check-ins">
            {meusCheckins.length ? (
              <NcList>
                {meusCheckins.slice(0, 20).map((c) => (
                  <NcRow key={c.id} statica>
                    <span className="nc-row-main"><strong>{c.data}: {c.vou_fazer || c.fiz || '—'}</strong><small>{c.bloqueio ? `Trava: ${c.bloqueio}` : 'Nada travando'}</small></span>
                  </NcRow>
                ))}
              </NcList>
            ) : vazio('Sem check-ins.')}
          </NcSection>
        </>
      )}
    </NcModal>
  );
}
