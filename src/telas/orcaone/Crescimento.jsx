import React, { useState } from 'react';
import { RefreshCw, Sprout, TriangleAlert, LayoutDashboard, Filter, Repeat, Briefcase, Boxes } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcTabs, NcChip, NcSpacer, NcMetrics, NcMetric, NcSection, NcKv, NcList, NcRow, NcTag,
  NcProgress, NcEmpty, NcNote, NcDock, NcBarras, NcFunil, NcTabela, brlCurto,
} from '../../neo';
import { useConsultaOO, reais, invalidarOO } from '../../integracoes/orcaoneAdmin.js';
import UsoPorPlano from './UsoPorPlano.jsx';
import { carregarCrescimentoBase, carregarCrescimentoPeriodo } from './CrescimentoDados.js';
import { EstadoOrcaone } from './Estado.jsx';
import { qtd } from '../../dados/texto.js';

/* Crescimento do OrcaOne: quantas contas chegam, até onde vão no
   funil de ativação, quantas continuam usando mês a mês e de que
   ramo são. Tudo lido ao vivo das funções de métricas do OrcaOne
   (área "crescimento"); só número agregado, nada de assinante.
   Os alertas individuais de risco de cancelamento não aparecem
   aqui: eles já viram tarefa sozinhos. Aqui fica só o placar. */

const ABAS = [
  { id: 'geral', label: 'Visão geral', Icon: LayoutDashboard },
  { id: 'funil', label: 'Funil', Icon: Filter },
  { id: 'retencao', label: 'Retenção', Icon: Repeat },
  { id: 'ramos', label: 'Ramos', Icon: Briefcase },
  { id: 'uso', label: 'Uso por plano', Icon: Boxes },
];
const PERIODOS = [7, 30, 90];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const nomeMes = (k) => `${MESES[Number(k.slice(5, 7)) - 1]}/${k.slice(2, 4)}`;
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
const fmt = (n) => Number(n || 0).toLocaleString('pt-BR');

function variacao(atual, anterior) {
  if (!anterior) return atual ? 'primeiro mês com movimento' : 'igual ao mês passado';
  const v = Math.round(((atual - anterior) / anterior) * 100);
  return v === 0 ? 'igual ao mês passado' : `${v > 0 ? '+' : ''}${v}% vs. mês passado`;
}

/** Um pedaço da tela que pode não ter carregado (função ausente, sem área). */
function Parte({ p, children }) {
  if (!p) return <NcEmpty title="Lendo o OrcaOne…" />;
  if (!p.ok) return <NcEmpty Icon={TriangleAlert} title="Não deu para ler esta parte">{p.erro}</NcEmpty>;
  if (p.v == null) return <NcEmpty title="Sem dados ainda" />;
  return children(p.v);
}

function VisaoGeral({ b, per, dias }) {
  return (
    <>
      <Parte p={b.geral}>
        {(g) => (
          <NcMetrics>
            <NcMetric label="Assinantes" value={fmt(g.assinantes)} hint={`+${fmt(g.novosMes)} neste mês · ${variacao(g.novosMes, g.novosMesPassado)}`} tone="blue" />
            <NcMetric label="Ativos em 30 dias" value={fmt(g.ativos30)} hint={`${pct(g.ativos30, g.assinantes)}% da base usou de verdade`} tone={pct(g.ativos30, g.assinantes) >= 30 ? 'green' : 'orange'} />
            <NcMetric label="Orçamentos no mês" value={fmt(g.orcMes)} hint={variacao(g.orcMes, g.orcMesPassado)} tone="purple" />
            <NcMetric label="Taxa de aprovação" value={`${g.taxaAprovacao}%`} hint="dos orçamentos enviados, desde o início" tone="green" />
          </NcMetrics>
        )}
      </Parte>

      <NcSection title="Contas novas por semana">
        <Parte p={b.serie}>
          {(s) => <NcBarras dados={s.map((x) => ({ rotulo: x.rotulo, valor: x.contas }))} titulo="Contas novas por semana nas últimas 8 semanas" />}
        </Parte>
      </NcSection>
      <NcSection title="Orçamentos criados por semana">
        <Parte p={b.serie}>
          {(s) => <NcBarras dados={s.map((x) => ({ rotulo: x.rotulo, valor: x.orcamentos }))} tone={1} titulo="Orçamentos criados por semana nas últimas 8 semanas" />}
        </Parte>
      </NcSection>

      <NcSection title={`Volume de negócio — últimos ${dias} dias`}>
        <Parte p={per?.volume}>
          {(v) => (
            <>
              <NcKv label="Orçamentos criados">{fmt(v.criados)}</NcKv>
              <NcKv label="Enviados ao cliente">{fmt(v.enviados)} <small>({pct(v.enviados, v.criados)}% dos criados)</small></NcKv>
              <NcKv label="Aprovados">{fmt(v.aprovados)} <small>({v.taxa}% dos enviados · {fmt(v.recusados)} {qtd(fmt(v.recusados), 'recusado', 'recusados')})</small></NcKv>
              <NcKv label="Pagos">{fmt(v.pagos)}</NcKv>
              <NcKv label="Valor aprovado">{reais(v.valorAprovado)} <small>({reais(v.valorPago)} já pago)</small></NcKv>
            </>
          )}
        </Parte>
      </NcSection>

      <NcSection title="Dinheiro que passa pelo OrcaOne">
        <Parte p={b.gmv}>
          {(m) => (
            <>
              <NcKv label="Recebido pelos assinantes (GMV)">{brlCurto(m.total)} <small>desde o início — dinheiro dos clientes deles, não receita do OrcaOne</small></NcKv>
              <NcKv label="Assinantes que já receberam">{fmt(m.pagantes)} de {fmt(m.contas)} <small>({m.taxa}%)</small></NcKv>
              {m.pagantes > 0 && <NcKv label="Média por quem recebe">{reais(m.porPagante)}</NcKv>}
            </>
          )}
        </Parte>
      </NcSection>
    </>
  );
}

function Funil({ b, per, dias }) {
  return (
    <>
      <Parte p={per?.funil}>
        {(f) => {
          if (!f.length) return <NcEmpty Icon={Filter} title="Funil vazio" />;
          const topo = f[0].valor;
          const ultimo = f[f.length - 1];
          let pior = null;
          f.forEach((e, i) => {
            if (i === 0 || !f[i - 1].valor) return;
            const perda = 100 - pct(e.valor, f[i - 1].valor);
            if (!pior || perda > pior.perda) pior = { perda, de: f[i - 1].rotulo, para: e.rotulo };
          });
          return (
            <>
              <NcMetrics>
                <NcMetric label="Contas novas" value={fmt(topo)} hint={`criadas nos últimos ${dias} dias`} tone="blue" />
                <NcMetric label={ultimo.rotulo} value={fmt(ultimo.valor)} hint={`${pct(ultimo.valor, topo)}% das contas novas`} tone={pct(ultimo.valor, topo) >= 30 ? 'green' : 'orange'} />
                <NcMetric label="Maior perda" value={pior ? `${pior.perda}%` : '—'} hint={pior ? `entre "${pior.de}" e "${pior.para}"` : 'sem contas no período'} tone={pior && pior.perda >= 50 ? 'coral' : 'gray'} />
              </NcMetrics>
              <NcSection title={`Até onde chegaram as contas criadas nos últimos ${dias} dias`}>
                {topo ? <NcFunil etapas={f} /> : <NcEmpty Icon={Filter} title="Nenhuma conta criada no período" />}
              </NcSection>
              <NcNote>Queda maior que a metade de uma etapa para a seguinte é onde o assinante desiste — é ali que vale mexer no app ou no onboarding.</NcNote>
            </>
          );
        }}
      </Parte>

      <NcSection title="Saúde da base — todas as contas">
        <Parte p={b.base}>
          {(h) => (
            <>
              <NcKv label="Contas novas">{fmt(h.novas7)} em 7 dias <small>· {fmt(h.novas30)} em 30 dias · {fmt(h.total)} no total</small></NcKv>
              <NcList>
                {[
                  ['Concluíram o cadastro', h.cadastro],
                  ['Montaram o catálogo', h.catalogo],
                  ['Puseram a logo', h.logo],
                ].map(([rot, n]) => (
                  <NcRow key={rot} statica>
                    <span className="nc-row-main">
                      <strong>{rot}</strong>
                      <small>{fmt(n)} de {fmt(h.total)} {qtd(fmt(h.total), 'conta', 'contas')} · {pct(n, h.total)}%</small>
                      <NcProgress value={pct(n, h.total)} tone={pct(n, h.total) >= 50 ? 'green' : 'orange'} />
                    </span>
                  </NcRow>
                ))}
              </NcList>
            </>
          )}
        </Parte>
      </NcSection>
    </>
  );
}

const COLUNAS_COORTE = [
  { id: 'mes', label: 'Entrou em', tipo: 'texto', ordenavel: false, formatar: (c) => nomeMes(c.mes) },
  { id: 'tamanho', label: 'Contas', tipo: 'numero', ordenavel: false, formatar: (c) => fmt(c.tamanho) },
  ...[['m0', 'No 1º mês'], ['m1', '1 mês depois'], ['m2', '2 meses'], ['m3', '3 meses'], ['m6', '6 meses']].map(([id, label]) => ({
    id, label, tipo: 'numero', ordenavel: false, formatar: (c) => (c[id] == null ? '—' : `${c[id]}%`),
  })),
];

function Retencao({ b }) {
  return (
    <>
      <Parte p={b.retencao}>
        {(r) => (
          <NcMetrics>
            <NcMetric label="Ativos em 7 dias" value={fmt(r.ativos7)} hint={`${pct(r.ativos7, r.total)}% das contas`} tone="green" />
            <NcMetric label="Ativos em 30 dias" value={fmt(r.ativos30)} hint={`${pct(r.ativos30, r.total)}% das contas`} tone="blue" />
            <NcMetric label="Usaram uma vez só" value={fmt(r.umaVez)} hint="1 orçamento e não voltaram" tone={r.umaVez ? 'orange' : 'green'} />
            <NcMetric label="Nunca usaram" value={fmt(r.nunca)} hint="conta criada, zero orçamentos" tone={r.nunca ? 'coral' : 'green'} />
          </NcMetrics>
        )}
      </Parte>
      <NcNote>"Ativo" = criou orçamento no período. Só abrir o app sem produzir nada não conta como uso.</NcNote>

      <NcSection title="Quem continua usando, por mês de entrada">
        <Parte p={b.coorte}>
          {(c) => (
            <>
              <NcTabela colunas={COLUNAS_COORTE} linhas={c} vazio={<NcEmpty Icon={Repeat} title="Ainda não há meses suficientes" />} />
              <NcNote>Percentual das contas de cada mês que usaram o OrcaOne (orçamento, agenda, pedido ou ordem de serviço) naquele mês. "—" é mês que ainda não chegou.</NcNote>
            </>
          )}
        </Parte>
      </NcSection>

      <NcSection title="Risco de cancelamento — placar dos últimos 90 dias">
        <Parte p={b.risco}>
          {(t) => (t.total === 0 ? <NcEmpty Icon={Repeat} title="Nenhum alerta de risco no período" /> : (
            <>
              <NcKv label="Alertas de risco">{fmt(t.total)}</NcKv>
              <NcKv label="Voltaram a usar">{fmt(t.recuperados)} <small>({pct(t.recuperados, t.total)}% dos alertas)</small></NcKv>
              <NcKv label="Ainda em aberto">{fmt(t.abertos)} <small>· cada um já é uma tarefa no AstraBytes</small></NcKv>
            </>
          ))}
        </Parte>
      </NcSection>
    </>
  );
}

function Ramos({ b }) {
  return (
    <Parte p={b.ramos}>
      {(lista) => {
        const informados = lista.filter((r) => r.ramo !== 'Não informado');
        const sem = lista.find((r) => r.ramo === 'Não informado');
        const total = lista.reduce((s, r) => s + r.contas, 0);
        const maior = informados[0];
        return (
          <>
            <NcMetrics>
              <NcMetric label="Ramos diferentes" value={informados.length} hint="declarados no cadastro" tone="blue" />
              <NcMetric label="Maior ramo" value={maior ? maior.ramo : '—'} hint={maior ? `${fmt(maior.contas)} ${qtd(fmt(maior.contas), 'conta', 'contas')} · ${pct(maior.contas, total)}%` : ''} tone="purple" />
              <NcMetric label="Sem ramo informado" value={fmt(sem?.contas || 0)} hint={`${pct(sem?.contas || 0, total)}% das contas`} tone={sem?.contas ? 'orange' : 'green'} />
            </NcMetrics>
            <NcSection title="Quem usa o OrcaOne">
              {lista.length === 0 ? <NcEmpty Icon={Briefcase} title="Nenhuma conta ainda" /> : (
                <NcList>
                  {lista.slice(0, 20).map((r) => {
                    const uso = pct(r.ativos, r.contas);
                    const fraco = r.contas >= 5 && uso < 20;
                    return (
                      <NcRow key={r.id} statica>
                        <span className="nc-row-main">
                          <strong>{r.ramo}</strong>
                          <small>{fmt(r.contas)} {qtd(fmt(r.contas), 'conta', 'contas')} · {fmt(r.ativos)} {qtd(fmt(r.ativos), 'ativa', 'ativas')} em 30 dias ({uso}%)</small>
                          <NcProgress value={uso} tone={fraco ? 'orange' : 'green'} />
                        </span>
                        {fraco && <span className="nc-row-side"><NcTag tone="orange">Pouco uso</NcTag></span>}
                      </NcRow>
                    );
                  })}
                </NcList>
              )}
            </NcSection>
            <NcNote>Ramo com muitas contas e pouco uso indica que o app não atende bem aquele público — vale conversar com alguns deles.</NcNote>
          </>
        );
      }}
    </Parte>
  );
}

export default function CrescimentoOO({ nav, onIr, onAviso, canal }) {
  const [aba, setAba] = useState('geral');
  const [dias, setDias] = useState(30);
  const d = useConsultaOO('crescimento:base', carregarCrescimentoBase);
  const p = useConsultaOO(`crescimento:periodo:${dias}`, () => carregarCrescimentoPeriodo(dias));
  const b = d.valor;
  const geral = b?.geral?.ok ? b.geral.v : null;
  const ret = b?.retencao?.ok ? b.retencao.v : null;
  const total = geral?.assinantes ?? ret?.total;
  const ativos = geral?.ativos30 ?? ret?.ativos30;
  const usaPeriodo = aba === 'geral' || aba === 'funil';

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title="Crescimento do OrcaOne"
          subtitle={total != null ? `${fmt(total)} ${qtd(fmt(total), 'conta', 'contas')} · ${fmt(ativos)} ${qtd(fmt(ativos), 'ativa', 'ativas')} nos últimos 30 dias` : 'Ativação, retenção e quem usa o app'}
        />
        <NcPanel
          toolbar={(
            <>
              <NcTabs tabs={ABAS} active={aba} onChange={setAba} label="Seções do crescimento" />
              <NcSpacer />
              {usaPeriodo && (
                <div className="nc-chips" role="group" aria-label="Período">
                  {PERIODOS.map((n) => <NcChip key={n} active={dias === n} onClick={() => setDias(n)}>{n} dias</NcChip>)}
                </div>
              )}
            </>
          )}
        >
          {aba === 'uso' ? <div className="nc-pane"><UsoPorPlano onIr={onIr} /></div> : EstadoOrcaone({ d, area: 'crescimento', onIr }) || (
            <>
              {aba === 'geral' && <VisaoGeral b={b} per={p.valor} dias={dias} />}
              {aba === 'funil' && <Funil b={b} per={p.valor} dias={dias} />}
              {aba === 'retencao' && <Retencao b={b} />}
              {aba === 'ramos' && <Ramos b={b} />}
            </>
          )}
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: Sprout, title: total != null ? `${fmt(total)} ${qtd(fmt(total), 'conta', 'contas')} no OrcaOne` : 'Crescimento do OrcaOne', subtitle: ativos != null ? `${fmt(ativos)} ${qtd(fmt(ativos), 'ativa', 'ativas')} em 30 dias` : 'lendo…' }}
        action={{
          Icon: RefreshCw, title: 'Atualizar', subtitle: 'Lê os números agora',
          onClick: () => (d.conexao === 'open'
            ? (aba === 'uso'
              ? (invalidarOO('uso-recursos'), onAviso('Uso por plano relido do OrcaOne.'))
              : Promise.all([d.recarregar(), p.recarregar()]).then(() => onAviso('Números do crescimento atualizados.')))
            : onAviso('Entre no OrcaOne em Integrações.')),
        }}
      />
    </>
  );
}
