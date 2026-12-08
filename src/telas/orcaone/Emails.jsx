import React, { useState } from 'react';
import { RefreshCw, MailCheck, MailWarning, MailX, Ban, Send, TriangleAlert, Gauge } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcTabs, NcChip, NcSearch, NcSpacer, NcMetrics, NcMetric, NcSection, NcList, NcRow, NcTag,
  NcEmpty, NcNote, NcDock,
} from '../../neo';
import { useConsultaOO, dataHoraBR, dataBR } from '../../integracoes/orcaoneAdmin.js';
import { carregarEmailsResumo, carregarEmailsLog } from './CrescimentoDados.js';
import { EstadoOrcaone } from './Estado.jsx';
import UsoResend from './UsoResend.jsx';
import { qtd } from '../../dados/texto.js';

/* E-mails do OrcaOne: a pergunta é uma só — o e-mail está saindo?
   Orçamento enviado que o cliente nunca recebe é venda perdida
   sem ninguém saber. Por isso o aviso de silêncio vem antes dos
   números: zero falha com zero envio não é saúde, é falta de sinal.
   O endereço vem mascarado do OrcaOne (é dado do cliente do
   assinante); ver inteiro exige a capacidade "reveal_data" lá.
   Endereço bloqueado não sai daqui: a lista de supressão do
   OrcaOne é só de inclusão e não há função de admin para retirar. */

const SILENCIO_HORAS = 12;
const ABAS = [
  { id: 'envios', label: 'Envios', Icon: Send },
  { id: 'bloqueados', label: 'Endereços bloqueados', Icon: Ban },
  { id: 'uso', label: 'Uso e custo', Icon: Gauge },
];
const FILTROS = [
  { id: '', label: 'Tudo' },
  { id: 'failed', label: 'Falharam' },
  { id: 'bounced', label: 'Devolvidos' },
  { id: 'dlq', label: 'Desistiu' },
  { id: 'sent', label: 'Enviados' },
];
const SITUACAO = {
  sent: ['Enviado', 'green'], pending: ['Na fila', 'blue'], failed: ['Falhou', 'coral'], bounced: ['Devolvido', 'coral'],
  complained: ['Marcado como spam', 'coral'], rate_limited: ['Barrado por limite', 'orange'], suppressed: ['Bloqueado', 'gray'],
  dlq: ['Desistiu de enviar', 'coral'],
};
const MOTIVO = { unsubscribe: 'Pediu para não receber', bounce: 'Endereço devolveu', complaint: 'Marcou como spam' };
const tipo = (t) => (t ? String(t).replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : 'E-mail');

function horasDesde(iso) {
  return iso ? (Date.now() - new Date(iso).getTime()) / 36e5 : null;
}
function tempo(h) {
  if (h < 1) return 'menos de 1 hora';
  if (h < 48) return `${Math.floor(h)} ${qtd(Math.floor(h), 'hora', 'horas')}`;
  return `${Math.floor(h / 24)} ${qtd(Math.floor(h / 24), 'dia', 'dias')}`;
}

export default function EmailsOO({ nav, onIr, onAviso, canal }) {
  const [aba, setAba] = useState('envios');
  const [filtro, setFiltro] = useState('');
  const [busca, setBusca] = useState('');
  const d = useConsultaOO('emails:resumo', carregarEmailsResumo);
  const lg = useConsultaOO(`emails:log:${filtro}`, () => carregarEmailsLog(filtro), { validade: 30000 });
  const r = d.valor;
  const h = r ? horasDesde(r.ultimoOk) : null;
  const silencio = r && (h === null || h > SILENCIO_HORAS);

  const termo = busca.trim().toLowerCase();
  const envios = (lg.valor || []).filter((l) => !termo || [l.template_name, l.recipient_email, l.error_message].some((x) => String(x || '').toLowerCase().includes(termo)));
  const bloqueados = (r?.bloqueados || []).filter((b) => !termo || [b.email, MOTIVO[b.reason] || b.reason].some((x) => String(x || '').toLowerCase().includes(termo)));

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title="E-mails do OrcaOne"
          subtitle={r ? (silencio ? 'Atenção: nenhum e-mail saiu recentemente' : `Último envio com sucesso há ${tempo(h)}`) : 'Orçamentos, avisos e senhas — o que saiu e o que ficou pelo caminho'}
        />
        <NcPanel
          toolbar={(
            <>
              <NcTabs tabs={ABAS} active={aba} onChange={setAba} label="Seções dos e-mails" />
              <NcSpacer />
              {aba !== 'uso' && <NcSearch value={busca} onChange={setBusca} placeholder={aba === 'envios' ? 'Buscar por tipo, domínio ou erro' : 'Buscar por domínio ou motivo'} label="Buscar e-mails" />}
            </>
          )}
        >
          {EstadoOrcaone({ d, area: 'manutencao', onIr }) || (
            <>
              {silencio && (
                <NcEmpty Icon={MailWarning} title={r.ultimoOk ? `Nenhum e-mail sai há ${tempo(h)}` : 'Nenhum envio com sucesso registrado'}>
                  Num app em uso isso costuma ser remetente errado: sem o segredo RESEND_FROM_EMAIL o OrcaOne usa o domínio de teste do Resend, que aceita e descarta a mensagem sem dar erro. Confira os segredos das funções no Supabase do OrcaOne.
                </NcEmpty>
              )}
              <NcMetrics>
                <NcMetric label="Enviados em 24 h" value={r.enviados24} hint={`${r.enviados7} nos últimos 7 dias`} tone="green" />
                <NcMetric label="Falhas em 24 h" value={r.falhas24} hint={`${r.falhas7} em 7 dias · recusado, devolvido ou limite`} tone={r.falhas24 ? 'orange' : 'green'} />
                <NcMetric label="Desistiu de enviar" value={r.dlqTotal} hint={r.dlqTotal ? 'tentou várias vezes — ninguém recebeu' : 'nada parado'} tone={r.dlqTotal ? 'coral' : 'green'} />
                <NcMetric label="Endereços bloqueados" value={r.totalBloqueados} hint="descadastro, devolução ou spam" tone="gray" />
              </NcMetrics>

              {aba === 'envios' && (
                <NcSection title="Últimos envios">
                  <div className="nc-chips" role="group" aria-label="Situação do envio">
                    {FILTROS.map((f) => <NcChip key={f.id || 'tudo'} active={filtro === f.id} onClick={() => setFiltro(f.id)}>{f.label}</NcChip>)}
                  </div>
                  {lg.erro ? <NcEmpty Icon={TriangleAlert} title="Não deu para ler o histórico">{lg.erro}</NcEmpty>
                    : !lg.valor ? <NcEmpty Icon={MailCheck} title="Lendo o histórico…" />
                      : envios.length === 0 ? (
                        <NcEmpty Icon={MailCheck} title={termo || filtro ? 'Nenhum e-mail com esse filtro' : 'Nenhum e-mail registrado ainda'}>
                          {termo || filtro ? 'Troque a busca ou a situação.' : 'Envie um orçamento de teste no OrcaOne para conferir a entrega de ponta a ponta.'}
                        </NcEmpty>
                      ) : (
                        <NcList>
                          {envios.map((l) => {
                            const [rot, tone] = SITUACAO[l.status] || [l.status, 'gray'];
                            const Ic = l.status === 'sent' ? MailCheck : l.status === 'dlq' ? MailX : MailWarning;
                            return (
                              <NcRow key={l.id} statica>
                                <span className="nc-row-lead"><Ic strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${tone}`} /></span>
                                <span className="nc-row-main">
                                  <strong>{tipo(l.template_name)}</strong>
                                  <small>para {l.recipient_email || '—'} · {dataHoraBR(l.created_at)}{l.error_message ? ` · ${l.error_message}` : ''}</small>
                                </span>
                                <span className="nc-row-side"><NcTag tone={tone}>{rot}</NcTag></span>
                              </NcRow>
                            );
                          })}
                        </NcList>
                      )}
                  <NcNote>Mostra os 200 envios mais recentes da situação escolhida. O endereço vem mascarado (ex.: ma***@gmail.com) — para diagnosticar a entrega, o domínio basta.</NcNote>
                </NcSection>
              )}

              {aba === 'uso' && <UsoResend onAviso={onAviso} />}

              {aba === 'bloqueados' && (
                <NcSection title="Endereços bloqueados">
                  {r.erroBloqueados ? <NcEmpty Icon={TriangleAlert} title="Não deu para ler os bloqueados">{r.erroBloqueados}</NcEmpty>
                    : bloqueados.length === 0 ? <NcEmpty Icon={Ban} title={termo ? 'Nenhum endereço com essa busca' : 'Nenhum endereço bloqueado'} /> : (
                      <NcList>
                        {bloqueados.map((b) => (
                          <NcRow key={b.id} statica>
                            <span className="nc-row-lead"><Ban strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${b.reason === 'unsubscribe' ? 'gray' : 'coral'}`} /></span>
                            <span className="nc-row-main"><strong>{b.email}</strong><small>desde {dataBR(b.created_at)}</small></span>
                            <span className="nc-row-side"><NcTag tone={b.reason === 'unsubscribe' ? 'gray' : 'coral'}>{MOTIVO[b.reason] || b.reason}</NcTag></span>
                          </NcRow>
                        ))}
                      </NcList>
                    )}
                  <NcNote>Para estes endereços o OrcaOne deixa de enviar de propósito: insistir em quem devolveu ou marcou como spam suja a reputação do domínio e piora a entrega para todos. A lista só aceita inclusão — retirar alguém dela precisa ser feito no próprio OrcaOne.</NcNote>
                </NcSection>
              )}
            </>
          )}
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{
          Icon: silencio ? MailWarning : MailCheck,
          title: r ? (silencio ? 'E-mail parado' : `${r.enviados24} e-mail(s) em 24 h`) : 'E-mails do OrcaOne',
          subtitle: r ? `${r.falhas24} ${qtd(r.falhas24, 'falha', 'falhas')} em 24 h · ${r.dlqTotal} sem entrega` : 'lendo…',
        }}
        action={{
          Icon: RefreshCw, title: 'Atualizar', subtitle: 'Lê a entrega agora',
          onClick: () => (d.conexao === 'open'
            ? Promise.all([d.recarregar(), lg.recarregar()]).then(() => onAviso('E-mails atualizados.'))
            : onAviso('Entre no OrcaOne em Integrações.')),
        }}
      />
    </>
  );
}
