import React, { useState } from 'react';
import { Activity, Siren, CircleCheck, TriangleAlert, Database, HardDrive, BarChart3, Gauge } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcMetrics, NcMetric, NcSection, NcList, NcRow, NcTag, NcDock, NcEmpty, NcModal, NcButton, NcTabs,
} from '../../neo';
import { NcTexto, NcTextoLongo, NcSegmentado } from '../../neo/NcFields.jsx';
import { useDadoOrcaone, carregarSaude, abrirIncidente, encerrarIncidente } from '../../integracoes/orcaoneNegocio.js';
import { EstadoOrcaone } from './Estado.jsx';
import { UsoDoSistema } from './SaudeUso.jsx';
import { qtd } from '../../dados/texto.js';

/* Saúde do OrcaOne em produção: incidentes, testes automáticos
   (cadastro, orçamento, agenda, pedido) e alertas das últimas 24 h.
   Incidente aberto aqui aparece como faixa de aviso para todos os
   usuários do OrcaOne — é a página de status.
   As outras abas mostram o uso do sistema (banco, arquivos,
   atividade e testes de carga) — só leitura, em SaudeUso.jsx. */

const ABAS = [
  { id: 'agora', label: 'Agora', Icon: Activity },
  { id: 'banco', label: 'Banco de dados', Icon: Database },
  { id: 'arquivos', label: 'Arquivos', Icon: HardDrive },
  { id: 'uso', label: 'Uso', Icon: BarChart3 },
  { id: 'desempenho', label: 'Testes de carga', Icon: Gauge },
];

const TIPO = { user_signup: 'Cadastro de conta', quote_flow: 'Fazer orçamento', appointment_flow: 'Agendamento', order_flow: 'Pedido na vitrine' };
const ESTADO_TESTE = { success: ['Funcionando', 'green'], failed: ['Falhou', 'coral'], timeout: ['Lento demais', 'orange'], pending: ['Esperando', 'gray'], running: ['Rodando', 'blue'] };
const GRAV = { info: ['Informação', 'blue'], warning: ['Atenção', 'orange'], critical: ['Fora do ar', 'coral'] };

export default function SaudeOrcaone({ nav, onIr, onAviso, canal }) {
  const d = useDadoOrcaone('saude', carregarSaude);
  const s = d.valor;
  const [abrindo, setAbrindo] = useState(false);
  const [form, setForm] = useState({ titulo: '', mensagem: '', gravidade: 'warning' });
  const [encerrar, setEncerrar] = useState(null);
  const [aba, setAba] = useState('agora');
  const ok = s && s.ativos.length === 0 && s.testes.every((t) => t.status === 'success');

  async function salvar() {
    if (!form.titulo.trim() || !form.mensagem.trim()) { onAviso('Diga o que aconteceu e o que os usuários devem saber.'); return; }
    try { await abrirIncidente(form); setAbrindo(false); setForm({ titulo: '', mensagem: '', gravidade: 'warning' }); onAviso('Incidente aberto — já aparece para os usuários do OrcaOne.'); } catch (e) { onAviso(e.message); }
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Saúde do sistema" subtitle={s ? (ok ? 'Tudo funcionando no OrcaOne' : `${s.ativos.length} ${qtd(s.ativos.length, 'incidente ativo', 'incidentes ativos')} · ${s.falhas24h} ${qtd(s.falhas24h, 'teste', 'testes')} falharam em 24 h`) : 'OrcaOne em produção'} />
        <NcPanel toolbar={<NcTabs tabs={ABAS} active={aba} onChange={setAba} label="Partes da saúde do sistema" />}>
          {aba !== 'agora' ? <UsoDoSistema aba={aba} onIr={onIr} /> : EstadoOrcaone({ d, area: 'manutencao', onIr }) || (
            <>
              <NcMetrics>
                <NcMetric label="Incidentes ativos" value={s.ativos.length} hint="faixa visível aos usuários" tone={s.ativos.length ? 'coral' : 'green'} />
                <NcMetric label="Testes em 24 h" value={s.execucoes24h} hint={`${s.falhas24h} com falha`} tone={s.falhas24h ? 'orange' : 'green'} />
                <NcMetric label="Alertas em 24 h" value={s.alertas.length} hint={`${s.alertas.filter((a) => a.severity === 'critical').length} ${qtd(s.alertas.filter((a) => a.severity === 'critical').length, 'crítico', 'críticos')}`} tone={s.alertas.some((a) => a.severity === 'critical') ? 'coral' : 'green'} />
                <NcMetric label="Fluxos testados" value={s.testes.length} hint="último resultado de cada" tone="blue" />
              </NcMetrics>

              <NcSection title="Incidentes">
                {s.incidentes.length === 0 ? <NcEmpty Icon={CircleCheck} title="Nenhum incidente registrado" /> : (
                  <NcList>
                    {s.incidentes.slice(0, 10).map((i) => {
                      const ativo = s.ativos.includes(i);
                      const [g, tone] = GRAV[i.severity] || GRAV.info;
                      return (
                        <NcRow key={i.id} statica>
                          <span className="nc-row-lead"><Siren strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${ativo ? tone : 'gray'}`} /></span>
                          <span className="nc-row-main"><strong>{i.title}</strong><small>{i.message} · desde {new Date(i.started_at).toLocaleString('pt-BR')}{i.ended_at ? ` · encerrado ${new Date(i.ended_at).toLocaleString('pt-BR')}` : ''}</small></span>
                          <span className="nc-row-side">
                            <NcTag tone={ativo ? tone : 'gray'}>{ativo ? g : 'Encerrado'}</NcTag>
                            {ativo && <NcButton size="sm" variant="quiet" Icon={CircleCheck} onClick={() => setEncerrar(i)}>Encerrar</NcButton>}
                          </span>
                        </NcRow>
                      );
                    })}
                  </NcList>
                )}
              </NcSection>

              <NcSection title="Testes automáticos — último resultado">
                {s.testes.length === 0 ? <NcEmpty Icon={Activity} title="Nenhum teste nas últimas 24 h">Confira se o monitoramento sintético do OrcaOne está agendado.</NcEmpty> : (
                  <NcList>
                    {s.testes.map((t) => {
                      const [rot, tone] = ESTADO_TESTE[t.status] || [t.status, 'gray'];
                      return (
                        <NcRow key={t.id} statica>
                          <span className="nc-row-lead"><Activity strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${tone}`} /></span>
                          <span className="nc-row-main"><strong>{TIPO[t.test_type] || t.test_name}</strong><small>{Number(t.total_duration_seconds).toFixed(1)} s{t.duration_vs_baseline_percent ? ` · ${t.duration_vs_baseline_percent > 0 ? '+' : ''}${Math.round(t.duration_vs_baseline_percent)}% vs. normal` : ''} · {new Date(t.started_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}{t.error_message ? ` · ${t.error_message}` : ''}</small></span>
                          <span className="nc-row-side"><NcTag tone={tone}>{rot}</NcTag></span>
                        </NcRow>
                      );
                    })}
                  </NcList>
                )}
              </NcSection>

              {s.alertas.length > 0 && (
                <NcSection title="Alertas das últimas 24 h">
                  <NcList>
                    {s.alertas.slice(0, 10).map((a) => (
                      <NcRow key={a.id} statica>
                        <span className="nc-row-lead"><TriangleAlert strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${a.severity === 'critical' ? 'coral' : 'orange'}`} /></span>
                        <span className="nc-row-main"><strong>{a.message}</strong><small>{new Date(a.created_at).toLocaleString('pt-BR')}</small></span>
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
        context={{ Icon: Activity, title: s ? (ok ? 'OrcaOne funcionando' : `${s.ativos.length} ${qtd(s.ativos.length, 'incidente ativo', 'incidentes ativos')}`) : 'Saúde do OrcaOne', subtitle: s ? `${s.falhas24h} ${qtd(s.falhas24h, 'falha', 'falhas')} de teste em 24 h` : 'lendo…' }}
        action={{ Icon: Siren, title: 'Abrir incidente', subtitle: 'Avisa os usuários do OrcaOne', onClick: () => (d.conexao === 'open' ? setAbrindo(true) : onAviso('Entre no OrcaOne em Integrações.')) }}
      />
      {abrindo && (
        <NcModal title="Abrir incidente no OrcaOne" description="Aparece na hora como faixa de aviso para todos os usuários do OrcaOne. Escreva para o cliente, não para o time." fecharLabel="Cancelar" acaoLabel="Abrir incidente" acao={salvar} onClose={() => setAbrindo(false)}>
          <NcSegmentado label="Gravidade" value={form.gravidade} onChange={(v) => setForm({ ...form, gravidade: v })} options={[{ value: 'info', label: 'Informação' }, { value: 'warning', label: 'Atenção' }, { value: 'critical', label: 'Fora do ar' }]} />
          <NcTexto label="Título" value={form.titulo} onChange={(v) => setForm({ ...form, titulo: v })} placeholder="Ex.: Envio de PDF instável" autoFocus />
          <NcTextoLongo label="Mensagem para os usuários" value={form.mensagem} onChange={(v) => setForm({ ...form, mensagem: v })} placeholder="Ex.: Estamos corrigindo. Seus orçamentos estão salvos." />
        </NcModal>
      )}
      {encerrar && (
        <NcModal title={`Encerrar "${encerrar.title}"?`} description="A faixa some do app dos usuários. O incidente fica no histórico." fecharLabel="Não" acaoLabel="Sim, encerrar"
          acao={() => encerrarIncidente(encerrar).then(() => { setEncerrar(null); onAviso('Incidente encerrado.'); }).catch((e) => onAviso(e.message))} onClose={() => setEncerrar(null)} />
      )}
    </>
  );
}
