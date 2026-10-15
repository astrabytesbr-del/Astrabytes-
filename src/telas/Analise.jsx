import React, { useMemo } from 'react';
import { ChartPie, Wallet } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcMetrics, NcMetric, NcSection, NcEmpty,
  NcDock, NcLinha, NcBarras, NcRosca, TOM_GRAFICO, brlCurto,
} from '../neo';
import { useCollection, doMes } from '../dados/store.js';
import { lerBR, nomeDoMes } from '../dados/datas.js';
import { ativos, totais, efetivo, variacao, doMesRef, ehTransferencia } from './financeiro/regras.js';

/* Análise do mês: quatro números que resolvem e quatro gráficos
   que respondem a quatro perguntas — como evoluiu nos últimos
   meses, como o mês andou dia a dia (o FLUXO DE CAIXA DIÁRIO do
   RainByte), para onde foi o dinheiro e de onde ele veio.
   Estornados ficam de fora; na baixa vale o que foi pago. */

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function porCategoria(lista) {
  const mapa = {};
  lista.forEach((l) => { const k = l.categoria || 'Outros'; mapa[k] = (mapa[k] || 0) + efetivo(l); });
  return Object.entries(mapa)
    .map(([rotulo, valor]) => ({ rotulo, valor: Math.round(valor) }))
    .sort((a, b) => b.valor - a.valor);
}

export default function Analise({ nav, onIr, canal }) {
  const todos = useCollection('lancamentos');
  const lancamentos = useMemo(() => ativos(todos), [todos]);

  const mes = doMes(lancamentos);
  const { receita, despesa, saldo } = totais(mes);
  const hoje = new Date();
  const anterior = totais(doMesRef(lancamentos, new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)));
  const margem = receita ? Math.round((saldo / receita) * 100) : 0;
  const pctEntrou = receita + despesa ? Math.round((receita / (receita + despesa)) * 100) : 0;

  /* Últimos 6 meses, inclusive o atual. */
  const evolucao = useMemo(() => {
    const h = new Date();
    return Array.from({ length: 6 }, (_, i) => {
      const ref = new Date(h.getFullYear(), h.getMonth() - (5 - i), 1);
      const s = totais(doMesRef(lancamentos, ref));
      return { rotulo: MESES[ref.getMonth()], entrou: Math.round(s.receita), saiu: Math.round(s.despesa) };
    });
  }, [lancamentos]);

  /* O mês dia a dia, acumulado: a distância entre as linhas é o resultado. */
  const diaADia = useMemo(() => {
    const h = new Date();
    const dias = new Date(h.getFullYear(), h.getMonth() + 1, 0).getDate();
    const porDia = Array.from({ length: dias }, () => ({ r: 0, d: 0 }));
    doMes(lancamentos).forEach((l) => {
      const d = lerBR(l.data);
      if (!d || ehTransferencia(l)) return;
      porDia[d.getDate() - 1][l.tipo === 'receita' ? 'r' : 'd'] += efetivo(l);
    });
    let r = 0;
    let d = 0;
    return porDia.map((x, i) => { r += x.r; d += x.d; return { rotulo: String(i + 1).padStart(2, '0'), entrou: Math.round(r), saiu: Math.round(d) }; });
  }, [lancamentos]);

  const saidas = porCategoria(mes.filter((l) => l.tipo === 'despesa'));
  const entradas = porCategoria(mes.filter((l) => l.tipo === 'receita')).slice(0, 5);

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone="gold" title="Análise do mês" subtitle={`${nomeDoMes()} — de onde veio e para onde foi o dinheiro.`} />

        <NcPanel>
          <NcMetrics>
            <NcMetric label="Entrou" value={brlCurto(receita)} hint={variacao(receita, anterior.receita)} tone="green" />
            <NcMetric label="Saiu" value={brlCurto(despesa)} hint={variacao(despesa, anterior.despesa)} tone="coral" />
            <NcMetric label="Sobrou" value={brlCurto(saldo)} hint={variacao(saldo, anterior.saldo)} tone="gold" />
            <NcMetric label="Margem" value={`${margem}%`} hint={`${pctEntrou}% do movimento foi entrada`} tone={margem >= 0 ? 'blue' : 'coral'} />
          </NcMetrics>

          {mes.length === 0 ? (
            <NcEmpty Icon={Wallet} title="Nenhum lançamento neste mês">
              Assim que você lançar entradas e saídas, a análise aparece aqui.
            </NcEmpty>
          ) : (
            <div className="nc-graficos">
              <NcSection title="Como evoluiu — últimos 6 meses">
                <NcLinha
                  dados={evolucao}
                  series={[
                    { id: 'entrou', label: 'Entrou', cor: TOM_GRAFICO.green },
                    { id: 'saiu', label: 'Saiu', cor: TOM_GRAFICO.coral },
                  ]}
                  titulo="Entradas e saídas nos últimos seis meses"
                />
              </NcSection>
              <NcSection title="O mês dia a dia — acumulado">
                <NcLinha
                  dados={diaADia}
                  series={[
                    { id: 'entrou', label: 'Entrou até o dia', cor: TOM_GRAFICO.green },
                    { id: 'saiu', label: 'Saiu até o dia', cor: TOM_GRAFICO.coral },
                  ]}
                  titulo="Entradas e saídas acumuladas, dia a dia, no mês"
                />
              </NcSection>
              <NcSection title="Para onde foi o dinheiro">
                {saidas.length
                  ? <NcBarras dados={saidas} horizontal titulo="Saídas do mês por categoria" tone={5} />
                  : <NcEmpty title="Nenhuma saída neste mês" />}
              </NcSection>
              <NcSection title="De onde veio">
                {entradas.length
                  ? <NcRosca dados={entradas} titulo="Entradas do mês por categoria" />
                  : <NcEmpty title="Nenhuma entrada neste mês" />}
              </NcSection>
            </div>
          )}
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={{ Icon: ChartPie, title: `Margem do mês — ${margem}%`, subtitle: `${brlCurto(saldo)} de resultado previsto` }}
        action={{ Icon: Wallet, title: 'Ver lançamentos', subtitle: 'O detalhe por trás dos números', onClick: () => onIr('lancamentos') }}
      />
    </>
  );
}
