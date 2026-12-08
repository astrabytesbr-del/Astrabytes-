import React from 'react';
import { Database, HardDrive, BarChart3, Gauge, Globe, Lock } from 'lucide-react';
import { NcMetrics, NcMetric, NcSection, NcList, NcRow, NcTag, NcEmpty, NcNote, NcBarras } from '../../neo';
import { rpcOO, tabelaOO, erroOO, dataBR } from '../../integracoes/orcaoneAdmin.js';
import { EstadoOrcaone } from './Estado.jsx';
import { useLeituraOO } from './SegurancaDados.js';
import { qtd } from '../../dados/texto.js';

/* Uso do sistema OrcaOne — só leitura (referência: SystemTab.tsx
   e PerformanceTestDashboard.tsx do painel admin). Rodar teste de
   carga continua no OrcaOne: aqui só se leem os resultados. */

const num = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'));
export function bytes(b) {
  const n = Number(b) || 0;
  if (n < 1024) return `${n} B`;
  const u = ['KB', 'MB', 'GB', 'TB']; let v = n / 1024; let i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i += 1; }
  return `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${u[i]}`;
}
const ms = (v) => (v == null ? '—' : `${Math.round(Number(v)).toLocaleString('pt-BR')} ms`);
const pct = (v) => (v == null ? '—' : `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`);

const NOME_TABELA = {
  profiles: 'Contas', quotes: 'Orçamentos', clients: 'Clientes dos assinantes', receipts: 'Recibos', item_library: 'Biblioteca de itens',
  cost_profiles: 'Perfis de custo', subscriptions: 'Assinaturas', activities: 'Auditoria (atividades)', quote_responses: 'Respostas a orçamentos',
  quote_negotiation_history: 'Negociações', whatsapp_templates: 'Modelos de WhatsApp', item_categories: 'Categorias', push_subscriptions: 'Notificações no celular',
  user_roles: 'Papéis de admin', admin_audit_logs: 'Registro de admins', feature_flags: 'Recursos', data_deletion_requests: 'Pedidos de exclusão',
};
const NOME_ENTIDADE = { quote: 'Orçamentos', client: 'Clientes', payment: 'Pagamentos', receipt: 'Recibos', order: 'Pedidos', appointment: 'Agenda', profile: 'Perfil', item: 'Itens' };
const TIPO_TESTE = { load: 'Carga', stress: 'Estresse', spike: 'Pico', endurance: 'Resistência' };
const ESTADO_TESTE = { completed: ['Concluído', 'green'], failed: ['Falhou', 'coral'], running: ['Rodando', 'blue'], pending: ['Esperando', 'gray'] };

const ler = {
  banco: () => rpcOO('get_system_database_stats', {}, 'manutencao'),
  arquivos: () => rpcOO('get_system_storage_stats', {}, 'manutencao'),
  uso: () => rpcOO('get_system_api_stats', {}, 'manutencao'),
  desempenho: async () => {
    const { data, error } = await tabelaOO('performance_tests')
      .select('id, test_name, test_type, status, num_users, duration_seconds, total_requests, failed_requests, error_rate, p50_response_time, p95_response_time, p99_response_time, requests_per_second, notes, created_at')
      .order('created_at', { ascending: false }).limit(20);
    if (error) throw erroOO(error, 'manutencao');
    return data || [];
  },
};

export function UsoDoSistema({ aba, onIr }) {
  const d = useLeituraOO(`saude:${aba}`, ler[aba], { validade: 120000 });
  return EstadoOrcaone({ d, area: 'manutencao (super admin)', onIr }) || (
    <>
      {aba === 'banco' && <Banco s={d.valor} />}
      {aba === 'arquivos' && <Arquivos s={d.valor} />}
      {aba === 'uso' && <Uso s={d.valor} />}
      {aba === 'desempenho' && <Desempenho testes={d.valor} />}
    </>
  );
}

function Banco({ s }) {
  const tabelas = (s.tables || []).filter((t) => t.row_count > 0);
  const maior = tabelas[0];
  return (
    <>
      <NcMetrics>
        <NcMetric label="Registros" value={num(s.total_rows)} hint="nas tabelas principais" tone="blue" />
        <NcMetric label="Tabelas" value={num(s.table_count)} hint="no banco do OrcaOne" tone="gray" />
        <NcMetric label="Tamanho estimado" value={s.total_size_formatted || '—'} hint="conta aproximada, não o disco" tone="purple" />
        <NcMetric label="Maior tabela" value={maior ? NOME_TABELA[maior.table_name] || maior.table_name : '—'} hint={maior ? `${num(maior.row_count)} registros` : ''} tone="orange" />
      </NcMetrics>
      <NcSection title="Tabelas com mais registros">
        {tabelas.length === 0 ? <NcEmpty Icon={Database} title="Sem contagem disponível" /> : (
          <NcBarras horizontal titulo="Registros por tabela do OrcaOne" dados={tabelas.slice(0, 10).map((t) => ({ rotulo: NOME_TABELA[t.table_name] || t.table_name, valor: Number(t.row_count) }))} />
        )}
      </NcSection>
      <NcNote>O tamanho vem de uma estimativa do próprio OrcaOne (registros × tamanho médio por tabela). Para o tamanho real do disco, veja o painel do Supabase.</NcNote>
    </>
  );
}

function Arquivos({ s }) {
  const buckets = s.buckets || [];
  const por = new Map((s.files_by_bucket || []).map((b) => [b.bucket_id, b]));
  return (
    <>
      <NcMetrics>
        <NcMetric label="Arquivos" value={num(s.total_files)} hint="logos, fotos, PDFs" tone="blue" />
        <NcMetric label="Espaço usado" value={bytes(s.total_size_bytes)} hint="soma de todos os arquivos" tone="purple" />
        <NcMetric label="Pastas" value={buckets.length} hint="áreas de armazenamento" tone="gray" />
        <NcMetric label="Pastas públicas" value={buckets.filter((b) => b.public).length} hint="abrem sem login" tone={buckets.some((b) => b.public) ? 'orange' : 'green'} />
      </NcMetrics>
      <NcSection title="Pastas de arquivos">
        {buckets.length === 0 ? <NcEmpty Icon={HardDrive} title="Nenhuma pasta" /> : (
          <NcList>
            {buckets.map((b) => {
              const f = por.get(b.id) || {};
              return (
                <NcRow key={b.id} statica>
                  <span className="nc-row-lead">{b.public ? <Globe strokeWidth={1.8} aria-hidden="true" className="nc-icon orange" /> : <Lock strokeWidth={1.8} aria-hidden="true" className="nc-icon green" />}</span>
                  <span className="nc-row-main"><strong>{b.name}</strong><small>{num(f.file_count || 0)} {qtd(num(f.file_count || 0), 'arquivo', 'arquivos')} · {bytes(f.total_size || 0)} · criada em {dataBR(b.created_at)}</small></span>
                  <span className="nc-row-side"><NcTag tone={b.public ? 'orange' : 'green'}>{b.public ? 'Pública' : 'Privada'}</NcTag></span>
                </NcRow>
              );
            })}
          </NcList>
        )}
      </NcSection>
    </>
  );
}

function Uso({ s }) {
  const dias = (s.daily_activity || []).slice(-14).map((x) => ({ rotulo: String(x.date).slice(8, 10), valor: Number(x.count) }));
  return (
    <>
      <NcMetrics>
        <NcMetric label="Ações hoje" value={num(s.activities_today)} hint={`${num(s.activities_this_week)} na semana`} tone="blue" />
        <NcMetric label="Assinantes ativos hoje" value={num(s.unique_users_today)} hint={`${num(s.unique_users_this_week)} na semana · ${num(s.unique_users_this_month)} no mês`} tone="green" />
        <NcMetric label="Erros hoje" value={num(s.errors_today)} hint={`${num(s.errors_this_week)} na semana`} tone={Number(s.errors_today) ? 'coral' : 'green'} />
        <NcMetric label="Ações no mês" value={num(s.activities_this_month)} hint={`${num(s.activities_total)} desde o início`} tone="gray" />
      </NcMetrics>
      {dias.length > 1 && (
        <NcSection title="Ações por dia (últimas 2 semanas)">
          <NcBarras titulo="Ações registradas por dia no OrcaOne" dados={dias} />
        </NcSection>
      )}
      <NcSection title="Onde mais se mexe (30 dias)">
        {(s.by_entity || []).length === 0 ? <NcEmpty Icon={BarChart3} title="Sem atividade registrada" /> : (
          <NcBarras horizontal titulo="Ações por parte do OrcaOne em 30 dias" dados={(s.by_entity || []).slice(0, 8).map((e) => ({ rotulo: NOME_ENTIDADE[e.entity] || e.entity, valor: Number(e.count) }))} />
        )}
      </NcSection>
    </>
  );
}

function Desempenho({ testes }) {
  const feitos = testes.filter((t) => t.status === 'completed');
  const [u, ant] = feitos;
  const variacao = u && ant && Number(ant.p95_response_time) > 0 ? ((u.p95_response_time - ant.p95_response_time) / ant.p95_response_time) * 100 : null;
  if (!testes.length) return <NcEmpty Icon={Gauge} title="Nenhum teste de carga registrado">Os testes são disparados no painel do OrcaOne; os resultados aparecem aqui.</NcEmpty>;
  return (
    <>
      <NcMetrics>
        <NcMetric label="Resposta (95%)" value={u ? ms(u.p95_response_time) : '—'} hint="95% das respostas abaixo disso" tone={u && u.p95_response_time > 1000 ? 'orange' : 'blue'} />
        <NcMetric label="Taxa de erro" value={u ? pct(u.error_rate) : '—'} hint={u ? `${num(u.failed_requests)} de ${num(u.total_requests)} pedidos` : ''} tone={u && u.error_rate > 1 ? 'coral' : 'green'} />
        <NcMetric label="Pedidos por segundo" value={u ? num(Math.round(u.requests_per_second)) : '—'} hint={u ? `${num(u.num_users)} usuários simulados` : ''} tone="purple" />
        <NcMetric label="Vs. teste anterior" value={variacao == null ? '—' : `${variacao > 0 ? '+' : ''}${Math.round(variacao)}%`} hint={variacao == null ? 'precisa de 2 testes' : variacao > 10 ? 'ficou mais lento' : 'sem piora'} tone={variacao > 10 ? 'coral' : 'green'} />
      </NcMetrics>
      <NcSection title="Últimos testes">
        <NcList>
          {testes.map((t) => {
            const [rot, tone] = ESTADO_TESTE[t.status] || [t.status, 'gray'];
            return (
              <NcRow key={t.id} statica>
                <span className="nc-row-lead"><Gauge strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${tone}`} /></span>
                <span className="nc-row-main">
                  <strong>{t.test_name} · {TIPO_TESTE[t.test_type] || t.test_type}</strong>
                  <small>{dataBR(t.created_at)} · {num(t.num_users)} usuários · 95% em {ms(t.p95_response_time)} · erro {pct(t.error_rate)} · {num(Math.round(t.requests_per_second))}/s</small>
                </span>
                <span className="nc-row-side"><NcTag tone={tone}>{rot}</NcTag></span>
              </NcRow>
            );
          })}
        </NcList>
      </NcSection>
    </>
  );
}
