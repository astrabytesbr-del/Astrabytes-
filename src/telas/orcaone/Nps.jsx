import React, { useEffect, useState } from 'react';
import { RefreshCw, Smile } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcMetrics, NcMetric, NcSection, NcList, NcRow, NcTag, NcDock, NcEmpty,
} from '../../neo';
import { useDadoOrcaone, carregarNps } from '../../integracoes/orcaoneNegocio.js';
import { fichaDaConta } from '../../integracoes/orcaone.js';
import { useCollection } from '../../dados/store.js';
import { EstadoOrcaone } from './Estado.jsx';
import { qtd } from '../../dados/texto.js';

/* Satisfação: o NPS dos últimos 90 dias (a nota mais recente de
   cada assinante). Nota até 6 dos últimos 30 dias vira tarefa de
   contato sozinha — a pessoa insatisfeita que não abriu chamado. */

const tom = (n) => (n >= 9 ? 'green' : n >= 7 ? 'orange' : 'coral');

function NomeDaConta({ userId }) {
  const [nome, setNome] = useState('');
  useEffect(() => { let vivo = true; fichaDaConta(userId).then((f) => vivo && setNome(f?.business_name || f?.email || 'assinante')).catch(() => vivo && setNome('assinante')); return () => { vivo = false; }; }, [userId]);
  return nome || '…';
}

export default function NpsOrcaone({ nav, onIr, onAviso, canal }) {
  const d = useDadoOrcaone('nps', carregarNps);
  const tarefas = useCollection('tarefas');
  const n = d.valor;
  const recentes = n ? [...n.lista].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 30) : [];
  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Satisfação (NPS)" subtitle={n && n.nps != null ? `NPS ${n.nps} com ${n.total} ${qtd(n.total, 'resposta', 'respostas')} nos últimos 90 dias` : 'O que os assinantes acham do OrcaOne'} />
        <NcPanel>
          {EstadoOrcaone({ d, area: 'admin', onIr }) || (
            <>
              <NcMetrics>
                <NcMetric label="NPS" value={n.nps ?? '—'} hint="promotores − detratores (%)" tone={n.nps == null ? 'gray' : n.nps >= 50 ? 'green' : n.nps >= 0 ? 'orange' : 'coral'} />
                <NcMetric label="Promotores" value={n.prom} hint="nota 9 ou 10" tone="green" />
                <NcMetric label="Neutros" value={n.neutros} hint="nota 7 ou 8" tone="orange" />
                <NcMetric label="Detratores" value={n.det} hint="nota até 6 — viram tarefa" tone={n.det ? 'coral' : 'green'} />
              </NcMetrics>
              <NcSection title="Respostas mais recentes">
                {recentes.length === 0 ? <NcEmpty Icon={Smile} title="Ninguém respondeu ainda" /> : (
                  <NcList>
                    {recentes.map((r) => {
                      const t = tarefas.find((x) => x.oo_nps === r.id);
                      return (
                        <NcRow key={r.id} onClick={t ? () => onIr(`tarefas/${t.id}`) : undefined} statica={!t}>
                          <span className="nc-row-lead"><NcTag tone={tom(r.score)}>{r.score}</NcTag></span>
                          <span className="nc-row-main"><strong><NomeDaConta userId={r.user_id} /></strong><small>{r.comment || 'sem comentário'} · {new Date(r.created_at).toLocaleDateString('pt-BR')}</small></span>
                          {t && <span className="nc-row-side"><NcTag tone="blue">{t.codigo}</NcTag></span>}
                        </NcRow>
                      );
                    })}
                  </NcList>
                )}
              </NcSection>
            </>
          )}
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: Smile, title: n?.nps != null ? `NPS ${n.nps}` : 'Satisfação', subtitle: n ? `${n.det} ${qtd(n.det, 'detrator', 'detratores')} · ${n.total} ${qtd(n.total, 'resposta', 'respostas')}` : 'lendo…' }}
        action={{ Icon: RefreshCw, title: 'Atualizar', subtitle: 'Lê as respostas agora', onClick: () => d.recarregar().then(() => onAviso('NPS atualizado.')) }}
      />
    </>
  );
}
