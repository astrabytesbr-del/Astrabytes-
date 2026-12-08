import React, { useMemo } from 'react';
import { Landmark, Plus, TrendingUp, TrendingDown, TriangleAlert, ArrowLeftRight } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcMetrics, NcMetric, NcSection, NcList, NcRow, NcTag, NcEmpty, NcDock, NcKv,
  NcLinha, NcBarras, TOM_GRAFICO, brlCurto,
} from '../../neo';
import { useCollection, useDependencias, doMes, lancamentoVencido, nomeCliente } from '../../dados/store.js';
import { quando, chaveBR, nomeDoMes, diasAte } from '../../dados/datas.js';
import { ativos, totais, efetivo, saldoEmCaixa, saldoPorConta, variacao, doMesRef, ehTransferencia } from './regras.js';
import { qtd } from '../../dados/texto.js';

/* Visão geral do financeiro: a saúde do caixa numa tela — a aba
   FLUXO DE CAIXA do FinanceView do RainByte. Saldo em caixa é a
   soma do que já foi pago e recebido; o resto é previsão. Alertas
   primeiro — é o que pede ação hoje. Depois o resumo do mês
   (saldo anterior, mês, disponível, previsão de 30 dias), as
   contas bancárias e as categorias que mais pesam. */

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/* Mantido aqui por compatibilidade: outras telas importam daqui. */
export { saldoEmCaixa };

export default function VisaoFinanceira({ nav, onIr, canal }) {
  const todos = useCollection('lancamentos');
  const faturas = useCollection('faturas');
  useDependencias(['cadastros', 'clientes']);
  const lancamentos = ativos(todos);

  const mes = doMes(lancamentos);
  const { receita, despesa, saldo } = totais(mes);
  const hoje = new Date();
  const anterior = totais(doMesRef(lancamentos, new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)));
  const caixa = saldoEmCaixa(lancamentos);
  const vencidos = lancamentos.filter(lancamentoVencido);
  const semana = lancamentos.filter((l) => !l.pago && diasAte(l.data) >= 0 && diasAte(l.data) <= 7);
  const abertos = lancamentos.filter((l) => !l.pago);
  const aReceber = abertos.filter((l) => l.tipo === 'receita').reduce((s, l) => s + l.valor, 0);
  const aPagar = abertos.filter((l) => l.tipo === 'despesa').reduce((s, l) => s + l.valor, 0);
  const em30 = abertos.filter((l) => { const n = diasAte(l.data); return n != null && n <= 30; });
  const previsao30 = caixa + em30.reduce((s, l) => s + (l.tipo === 'receita' ? l.valor : -l.valor), 0);
  const contas = saldoPorConta(todos);

  const serie = useMemo(() => {
    const h = new Date();
    return Array.from({ length: 6 }, (_, i) => {
      const ref = new Date(h.getFullYear(), h.getMonth() - (5 - i), 1);
      const s = totais(doMesRef(lancamentos, ref));
      return { rotulo: MESES[ref.getMonth()], entrou: Math.round(s.receita), saiu: Math.round(s.despesa) };
    });
  }, [lancamentos]);

  /* Top 5 categorias de despesa (CATEGORIAS — TOP 5 DESPESAS). */
  const topCategorias = useMemo(() => {
    const mapa = {};
    lancamentos.filter((l) => l.tipo === 'despesa').forEach((l) => { const k = l.categoria || 'Outros'; mapa[k] = (mapa[k] || 0) + efetivo(l); });
    return Object.entries(mapa).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([rotulo, valor]) => ({ rotulo, valor: Math.round(valor) }));
  }, [lancamentos]);

  const recentes = [...lancamentos].sort((a, b) => chaveBR(b.data).localeCompare(chaveBR(a.data))).filter((l) => diasAte(l.data) <= 0).slice(0, 6);
  const faturasAbertas = faturas.filter((f) => f.status === 'emitida');

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone="gold" title="Visão geral" subtitle={`${nomeDoMes()} — como o caixa está agora.`} />
        <NcPanel>
          <NcMetrics>
            <NcMetric label="Em caixa" value={brlCurto(caixa)} hint="saldo das contas mais o que já entrou e saiu" tone="gold" />
            <NcMetric label="Resultado do mês" value={brlCurto(saldo)} hint={variacao(saldo, anterior.saldo)} tone={saldo >= 0 ? 'green' : 'coral'} />
            <NcMetric label="Vence em 7 dias" value={brlCurto(semana.reduce((s, l) => s + (l.tipo === 'receita' ? l.valor : -l.valor), 0))} hint={`${semana.length} ${qtd(semana.length, 'lançamento', 'lançamentos')}`} tone="blue" />
            <NcMetric label="Vencidos" value={vencidos.length} hint={brlCurto(vencidos.reduce((s, l) => s + l.valor, 0))} tone={vencidos.length ? 'coral' : 'green'} />
          </NcMetrics>

          {vencidos.length > 0 && (
            <NcSection title="Pede ação hoje">
              <NcList>
                {vencidos.map((l) => (
                  <NcRow key={l.id} onClick={() => onIr(`${l.tipo === 'receita' ? 'receber' : 'pagar'}/${l.id}`)}>
                    <span className="nc-row-lead"><TriangleAlert strokeWidth={1.9} aria-hidden="true" className="nc-icon coral" /></span>
                    <span className="nc-row-main"><strong>{l.descricao}</strong><small>venceu {quando(l.data)}{l.cliente_id ? ` · ${nomeCliente(l.cliente_id)}` : ''}</small></span>
                    <span className="nc-row-side"><NcTag tone="coral" dot>{l.tipo === 'receita' ? 'Cobrar' : 'Pagar'}</NcTag><span className={`nc-row-value ${l.tipo}`}>{brlCurto(l.valor)}</span></span>
                  </NcRow>
                ))}
              </NcList>
            </NcSection>
          )}

          <div className="nc-graficos">
            <NcSection title="Resumo do mês">
              <NcKv label="Saldo anterior">{brlCurto(caixa - saldo)}</NcKv>
              <NcKv label="Entrou no mês">{brlCurto(receita)} · {variacao(receita, anterior.receita)}</NcKv>
              <NcKv label="Saiu no mês">{brlCurto(despesa)} · {variacao(despesa, anterior.despesa)}</NcKv>
              <NcKv label="Resultado do mês">{brlCurto(saldo)}</NcKv>
              <NcKv label="Disponível em caixa">{brlCurto(caixa)}</NcKv>
              <NcKv label="A receber · a pagar">{brlCurto(aReceber)} · {brlCurto(aPagar)}</NcKv>
              <NcKv label="Previsão para 30 dias">{brlCurto(previsao30)}</NcKv>
            </NcSection>
            <NcSection title="Contas bancárias">
              {contas.length === 0 ? <NcEmpty Icon={Landmark} title="Nenhuma conta cadastrada" /> : (
                <NcList>
                  {contas.map((c) => (
                    <NcRow key={c.nome} onClick={() => onIr('cadastros/conta')}>
                      <span className="nc-row-lead"><Landmark strokeWidth={1.9} aria-hidden="true" className="nc-icon gray" /></span>
                      <span className="nc-row-main"><strong>{c.nome}</strong><small>{c.movimentos} {qtd(c.movimentos, 'movimento', 'movimentos')}{c.cadastrada ? '' : ' · fora do cadastro'}</small></span>
                      <span className="nc-row-side"><NcTag tone={c.saldo >= 0 ? 'green' : 'coral'}>{c.saldo >= 0 ? 'Positivo' : 'Negativo'}</NcTag><span className={`nc-row-value ${c.saldo >= 0 ? 'receita' : 'despesa'}`}>{brlCurto(c.saldo)}</span></span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </NcSection>
          </div>

          <div className="nc-graficos">
            <NcSection title="Entradas e saídas — 6 meses">
              <NcLinha dados={serie} series={[{ id: 'entrou', label: 'Entrou', cor: TOM_GRAFICO.green }, { id: 'saiu', label: 'Saiu', cor: TOM_GRAFICO.coral }]} titulo="Entradas e saídas mês a mês" />
            </NcSection>
            <NcSection title="Onde mais se gasta — 5 maiores categorias">
              {topCategorias.length
                ? <NcBarras dados={topCategorias} horizontal titulo="As cinco categorias de despesa que mais pesam" tone={5} />
                : <NcEmpty title="Sem despesas registradas" />}
            </NcSection>
          </div>

          <NcSection title="Últimos lançamentos">
            {recentes.length === 0 ? <NcEmpty Icon={Landmark} title="Nada lançado ainda" /> : (
              <NcList>
                {recentes.map((l) => (
                  <NcRow key={l.id} onClick={() => onIr(`lancamentos/${l.id}`)}>
                    <span className="nc-row-lead">{ehTransferencia(l) ? <ArrowLeftRight strokeWidth={1.9} className="nc-icon blue" aria-hidden="true" /> : l.tipo === 'receita' ? <TrendingUp strokeWidth={1.9} className="nc-icon green" aria-hidden="true" /> : <TrendingDown strokeWidth={1.9} className="nc-icon coral" aria-hidden="true" />}</span>
                    <span className="nc-row-main"><strong>{l.descricao}</strong><small>{l.data} · {l.categoria}{l.conta ? ` · ${l.conta}` : ''}</small></span>
                    <span className="nc-row-side"><NcTag tone={ehTransferencia(l) ? 'blue' : l.pago ? 'green' : 'orange'}>{ehTransferencia(l) ? 'Transferido' : l.pago ? (l.tipo === 'receita' ? 'Recebido' : 'Pago') : 'Em aberto'}</NcTag><span className={`nc-row-value ${ehTransferencia(l) ? '' : l.tipo}`.trim()}>{l.tipo === 'despesa' ? '− ' : ''}{brlCurto(efetivo(l))}</span></span>
                  </NcRow>
                ))}
              </NcList>
            )}
          </NcSection>

          {faturasAbertas.length > 0 && (
            <NcSection title={`Faturas emitidas esperando pagamento · ${brlCurto(faturasAbertas.reduce((s, f) => s + f.valor, 0))}`}>
              <NcList>
                {faturasAbertas.map((f) => (
                  <NcRow key={f.id} onClick={() => onIr(`faturamento/${f.id}`)}>
                    <span className="nc-row-main"><strong>{nomeCliente(f.cliente_id)}</strong><small>{f.codigo} · vence {quando(f.vencimento)}</small></span>
                    <span className="nc-row-side"><span className="nc-row-value receita">{brlCurto(f.valor)}</span></span>
                  </NcRow>
                ))}
              </NcList>
            </NcSection>
          )}
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: Landmark, title: `Em caixa — ${brlCurto(caixa)}`, subtitle: `resultado do mês ${brlCurto(saldo)} · em 30 dias ${brlCurto(previsao30)}` }}
        action={{ Icon: Plus, title: 'Novo lançamento', subtitle: 'Entrou ou saiu', onClick: () => onIr('lancamentos/novo') }}
      />
    </>
  );
}
