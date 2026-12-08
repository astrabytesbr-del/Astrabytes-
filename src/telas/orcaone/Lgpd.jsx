import React from 'react';
import { RefreshCw, ShieldCheck, Trash2, Download } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcMetrics, NcMetric, NcSection, NcList, NcRow, NcTag, NcDock, NcEmpty, NcNote,
} from '../../neo';
import { useDadoOrcaone, carregarLgpd, prazoLgpd, PRAZO_LGPD_DIAS } from '../../integracoes/orcaoneNegocio.js';
import { useCollection } from '../../dados/store.js';
import { EstadoOrcaone } from './Estado.jsx';
import { qtd } from '../../dados/texto.js';

/* Pedidos LGPD dos assinantes: exclusão de dados e exportação.
   Pedido aberto vira tarefa com prazo e dono; a tarefa fecha
   sozinha quando o pedido termina no OrcaOne. A execução em si
   (apagar, exportar) continua no OrcaOne, que tem a chave para isso. */

const ESTADO = {
  pending: ['Esperando', 'orange'], processing: ['Em processamento', 'blue'], completed: ['Concluído', 'green'],
  failed: ['Falhou', 'coral'], rejected: ['Recusado', 'gray'],
};

export default function LgpdOrcaone({ nav, onIr, onAviso, canal }) {
  const d = useDadoOrcaone('lgpd', carregarLgpd);
  const tarefas = useCollection('tarefas');
  const r = d.valor;
  const todos = r ? [...r.exclusoes, ...r.exportacoes].sort((a, b) => b.requested_at.localeCompare(a.requested_at)) : [];
  const abertos = todos.filter((p) => (p.tipo === 'exclusao' ? ['pending', 'processing'] : ['pending', 'failed']).includes(p.status));
  const vencidos = abertos.filter((p) => prazoLgpd(p) < new Date());
  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Pedidos LGPD" subtitle={r ? `${abertos.length} ${qtd(abertos.length, 'aberto', 'abertos')} · ${vencidos.length} fora do prazo de ${PRAZO_LGPD_DIAS} dias` : 'Exclusão e exportação de dados dos assinantes'} />
        <NcPanel>
          {EstadoOrcaone({ d, area: 'conformidade', onIr }) || (
            <>
              <NcMetrics>
                <NcMetric label="Abertos" value={abertos.length} hint="cada um virou tarefa" tone={abertos.length ? 'orange' : 'green'} />
                <NcMetric label="Fora do prazo" value={vencidos.length} hint={`mais de ${PRAZO_LGPD_DIAS} dias`} tone={vencidos.length ? 'coral' : 'green'} />
                <NcMetric label="Exclusões" value={r.exclusoes.length} hint="pedidas até hoje" tone="gray" />
                <NcMetric label="Exportações" value={r.exportacoes.length} hint="a maioria sai sozinha" tone="gray" />
              </NcMetrics>
              <NcSection title="Pedidos">
                {todos.length === 0 ? <NcEmpty Icon={ShieldCheck} title="Nenhum pedido">Ninguém pediu exclusão ou exportação de dados.</NcEmpty> : (
                  <NcList>
                    {todos.slice(0, 50).map((p) => {
                      const t = tarefas.find((x) => x.oo_lgpd === p.id);
                      const [rotulo, tone] = ESTADO[p.status] || [p.status, 'gray'];
                      return (
                        <NcRow key={p.id} onClick={t ? () => onIr(`tarefas/${t.id}`) : undefined} statica={!t}>
                          <span className="nc-row-lead">{p.tipo === 'exclusao' ? <Trash2 strokeWidth={1.8} aria-hidden="true" className="nc-icon coral" /> : <Download strokeWidth={1.8} aria-hidden="true" className="nc-icon blue" />}</span>
                          <span className="nc-row-main">
                            <strong>{p.tipo === 'exclusao' ? 'Exclusão de dados' : 'Exportação de dados'}</strong>
                            <small>pedido em {new Date(p.requested_at).toLocaleDateString('pt-BR')} · prazo {prazoLgpd(p).toLocaleDateString('pt-BR')}{p.admin_notes ? ` · ${p.admin_notes}` : ''}{p.error_message ? ` · ${p.error_message}` : ''}</small>
                          </span>
                          <span className="nc-row-side">{t && <NcTag tone="blue">{t.codigo}</NcTag>}<NcTag tone={tone}>{rotulo}</NcTag></span>
                        </NcRow>
                      );
                    })}
                  </NcList>
                )}
              </NcSection>
              <NcNote>O prazo de {PRAZO_LGPD_DIAS} dias é o de referência da LGPD para atender o titular. A exclusão é feita pelo próprio OrcaOne (com a chave de servidor dele); aqui ficam o controle, o dono e o alarme.</NcNote>
            </>
          )}
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: ShieldCheck, title: r ? `${abertos.length} ${qtd(abertos.length, 'pedido aberto', 'pedidos abertos')}` : 'Pedidos LGPD', subtitle: r ? `${vencidos.length} fora do prazo` : 'lendo…' }}
        action={{ Icon: RefreshCw, title: 'Atualizar', subtitle: 'Lê os pedidos agora', onClick: () => d.recarregar().then(() => onAviso('Pedidos atualizados.')) }}
      />
    </>
  );
}
