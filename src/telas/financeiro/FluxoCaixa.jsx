import React, { useMemo, useState } from 'react';
import { TrendingUp, Plus } from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcTabs, NcSpacer, NcChip, NcMetrics, NcMetric, NcSection, NcList, NcRow, NcTag,
  NcEmpty, NcDock, NcLinha, TOM_GRAFICO, brlCurto,
} from '../../neo';
import { useCollection, nomeCliente } from '../../dados/store.js';
import { paraBR, diasAte, quando, chaveBR } from '../../dados/datas.js';
import { saldoEmCaixa, ativos } from './regras.js';
import { qtd } from '../../dados/texto.js';

/* Fluxo de caixa: para onde o saldo vai, contando o que ainda
   está em aberto. Começa no saldo de hoje (pago e recebido) e
   soma, dia a dia, o que vence. Vencido e não pago entra hoje —
   é dinheiro que se espera, mas não está garantido.
   "Título a título" é a tabela do FluxoCaixaView do RainByte:
   cada conta em aberto, por vencimento, com o saldo corrente. */

const HORIZONTES = [
  { id: '30', label: '30 dias', Icon: TrendingUp },
  { id: '60', label: '60 dias', Icon: TrendingUp },
  { id: '90', label: '90 dias', Icon: TrendingUp },
];

export default function FluxoCaixa({ nav, onIr, canal }) {
  const lancamentos = useCollection('lancamentos');
  const [horizonte, setHorizonte] = useState('30');
  const [detalhe, setDetalhe] = useState(false);
  const dias = Number(horizonte);

  const { serie, semanas, menor, final, inicio, titulos, entradas, saidas } = useMemo(() => {
    const ini = saldoEmCaixa(lancamentos);
    const abertos = ativos(lancamentos).filter((l) => !l.pago);
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    let saldo = ini;
    let menorV = { valor: ini, dia: paraBR(hoje) };
    const pts = [];
    const passo = Math.max(1, Math.round(dias / 10));
    for (let i = 0; i <= dias; i += 1) {
      const dia = new Date(hoje.getTime() + i * 86400000);
      abertos.filter((l) => { const n = diasAte(l.data); return i === 0 ? n <= 0 : n === i; })
        .forEach((l) => { saldo += l.tipo === 'receita' ? l.valor : -l.valor; });
      if (saldo < menorV.valor) menorV = { valor: saldo, dia: paraBR(dia) };
      if (i % passo === 0 || i === dias) pts.push({ rotulo: paraBR(dia).slice(0, 5), saldo: Math.round(saldo) });
    }
    const sem = [];
    for (let s = 0; s < Math.ceil(dias / 7); s += 1) {
      const a = s * 7; const b = a + 6;
      const doPeriodo = abertos.filter((l) => { const n = diasAte(l.data); return s === 0 ? n <= b : n >= a && n <= b; });
      const entra = doPeriodo.filter((l) => l.tipo === 'receita').reduce((x, l) => x + l.valor, 0);
      const sai = doPeriodo.filter((l) => l.tipo === 'despesa').reduce((x, l) => x + l.valor, 0);
      if (entra || sai) sem.push({ id: s, rotulo: s === 0 ? 'Esta semana (com vencidos)' : `Semana de ${paraBR(new Date(hoje.getTime() + a * 86400000)).slice(0, 5)}`, entra, sai, n: doPeriodo.length });
    }
    const noHorizonte = abertos.filter((l) => { const n = diasAte(l.data); return n != null && n <= dias; })
      .sort((a, b) => chaveBR(a.data).localeCompare(chaveBR(b.data)));
    let corrente = ini;
    const tit = noHorizonte.map((l) => { corrente += l.tipo === 'receita' ? l.valor : -l.valor; return { ...l, corrente }; });
    const ent = noHorizonte.filter((l) => l.tipo === 'receita').reduce((x, l) => x + l.valor, 0);
    const sai = noHorizonte.filter((l) => l.tipo === 'despesa').reduce((x, l) => x + l.valor, 0);
    return { serie: pts, semanas: sem, menor: menorV, final: saldo, inicio: ini, titulos: tit, entradas: ent, saidas: sai };
  }, [lancamentos, dias]);

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone="gold" title="Fluxo de caixa" subtitle="O saldo de hoje mais o que vai entrar e sair — dia a dia." />
        <NcPanel toolbar={<><NcTabs tabs={HORIZONTES} active={horizonte} onChange={setHorizonte} label="Horizonte da projeção" /><NcChip active={detalhe} onClick={() => setDetalhe((v) => !v)}>Título a título</NcChip><NcSpacer /></>}>
          <NcMetrics>
            <NcMetric label="Saldo hoje" value={brlCurto(inicio)} hint="pago e recebido" tone="gold" />
            <NcMetric label={`Em ${dias} dias`} value={brlCurto(final)} hint="se tudo vencer em dia" tone={final >= 0 ? 'green' : 'coral'} />
            <NcMetric label="Ponto mais baixo" value={brlCurto(menor.valor)} hint={`em ${menor.dia}`} tone={menor.valor < 0 ? 'coral' : 'blue'} />
            <NcMetric label="Variação" value={brlCurto(final - inicio)} hint={`${brlCurto(entradas)} entra · ${brlCurto(saidas)} sai`} tone={final >= inicio ? 'green' : 'orange'} />
          </NcMetrics>
          <NcSection title="Saldo projetado">
            <NcLinha dados={serie} series={[{ id: 'saldo', label: 'Saldo previsto', cor: TOM_GRAFICO.gold }]} titulo={`Saldo previsto para os próximos ${dias} dias`} />
          </NcSection>
          {detalhe ? (
            <NcSection title="Título a título">
              {titulos.length === 0 ? <NcEmpty Icon={TrendingUp} title="Sem títulos em aberto no período" /> : (
                <NcList>
                  {titulos.map((l) => (
                    <NcRow key={l.id} onClick={() => onIr(`${l.tipo === 'receita' ? 'receber' : 'pagar'}/${l.id}`)}>
                      <span className="nc-row-time">{l.data.slice(0, 5)}</span>
                      <span className="nc-row-main"><strong>{l.descricao}</strong><small>{l.cliente_id ? nomeCliente(l.cliente_id) : (l.fornecedor || l.categoria)} · saldo depois: {brlCurto(l.corrente)}</small></span>
                      <span className="nc-row-side">
                        <NcTag tone={l.tipo === 'receita' ? 'green' : 'coral'}>{l.tipo === 'receita' ? 'Entrada' : 'Saída'}</NcTag>
                        <span className={`nc-row-value ${l.tipo}`}>{l.tipo === 'despesa' ? '− ' : ''}{brlCurto(l.valor)}</span>
                      </span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </NcSection>
          ) : (
            <NcSection title="Semana a semana">
              {semanas.length === 0 ? <NcEmpty Icon={TrendingUp} title="Nada em aberto no período" /> : (
                <NcList>
                  {semanas.map((s) => (
                    <NcRow key={s.id} statica>
                      <span className="nc-row-main"><strong>{s.rotulo}</strong><small>{s.n} {qtd(s.n, 'lançamento', 'lançamentos')} · {brlCurto(s.entra)} entra · {brlCurto(s.sai)} sai</small></span>
                      <span className="nc-row-side">
                        <NcTag tone={s.entra - s.sai >= 0 ? 'green' : 'coral'}>{s.entra - s.sai >= 0 ? 'Sobra' : 'Falta'}</NcTag>
                        <span className={`nc-row-value ${s.entra - s.sai >= 0 ? 'receita' : 'despesa'}`}>{brlCurto(Math.abs(s.entra - s.sai))}</span>
                      </span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </NcSection>
          )}
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: TrendingUp, title: `Daqui a ${dias} dias — ${brlCurto(final)}`, subtitle: `menor saldo ${brlCurto(menor.valor)} em ${quando(menor.dia)}` }}
        action={{ Icon: Plus, title: 'Novo lançamento', subtitle: 'Muda a projeção na hora', onClick: () => onIr('lancamentos/novo') }}
      />
    </>
  );
}

