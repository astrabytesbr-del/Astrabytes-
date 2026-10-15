import React, { useState } from 'react';
import { Lightbulb } from 'lucide-react';
import { NcSection, NcTabela, NcEmpty, NcNote, NcChip, NcList, NcRow, NcTag, NcMetrics, NcMetric } from '../../neo';
import { useConsultaOO } from '../../integracoes/orcaoneAdmin.js';
import { EstadoOrcaone } from './Estado.jsx';
import { PERIODOS_ECONOMIA, carregarUso, montarUso, nomeDoPlano } from './economiaDados.js';

/* Uso de cada recurso por plano (aba de Crescimento).
   % das contas de cada plano que usaram o recurso no período e
   quantos registros criaram. Os "sinais" dizem o que isso sugere
   para preço e roadmap. Só números por plano. */

export default function UsoPorPlano({ onIr }) {
  const [dias, setDias] = useState(30);
  const d = useConsultaOO(`uso-recursos-${dias}`, () => carregarUso(dias));
  const estado = EstadoOrcaone({ d, area: 'crescimento ou financeiro', onIr });
  const u = d.valor ? montarUso(d.valor) : null;
  const periodo = PERIODOS_ECONOMIA.find((p) => p.value === dias).label;
  const usados = u ? u.recursos.filter((r) => r.pctGeral > 0) : [];
  const maisUsado = usados.length ? [...usados].sort((a, b) => b.pctGeral - a.pctGeral)[0] : null;
  const total = u ? Object.values(u.contasDo).reduce((s, x) => s + x, 0) : 0;

  return (
    <>
      <div className="nc-chips" role="group" aria-label="Período do uso">
        {PERIODOS_ECONOMIA.map((p) => <NcChip key={p.value} active={dias === p.value} onClick={() => setDias(p.value)}>{p.label}</NcChip>)}
      </div>
      {estado || (u.planos.length === 0 ? (
        <NcEmpty title="Ninguém usou nada no período">Tente um período maior.</NcEmpty>
      ) : (
        <>
          <NcMetrics>
            <NcMetric label="Contas" value={total} hint={u.planos.map((p) => `${u.contasDo[p]} ${nomeDoPlano(p)}`).join(' · ')} tone="purple" />
            <NcMetric label="Recursos em uso" value={`${usados.length} de ${u.recursos.length}`} hint={`alguém usou em ${periodo}`} tone="blue" />
            <NcMetric label="Mais usado" value={maisUsado ? maisUsado.nome : '—'} hint={maisUsado ? `${maisUsado.pctGeral}% das contas` : ''} tone="green" />
            <NcMetric label="Quase ninguém usa" value={u.recursos.filter((r) => r.pctGeral < 5).length} hint="menos de 5% das contas" tone="gray" />
          </NcMetrics>

          <NcSection title={`Quem usou o quê — ${periodo}`}>
            <NcTabela
              chave="id"
              colunas={[
                { id: 'nome', label: 'Recurso', ordenavel: false },
                ...u.planos.map((p) => ({
                  id: p, label: `${nomeDoPlano(p)} (${u.contasDo[p]})`, tipo: 'numero', ordenavel: false,
                  formatar: (r) => (r.porPlano[p].contas ? `${r.porPlano[p].pct}% · ${r.porPlano[p].registros.toLocaleString('pt-BR')}` : '—'),
                })),
                { id: 'pctGeral', label: 'Todas', tipo: 'numero', ordenavel: false, formatar: (r) => `${r.pctGeral}%` },
              ]}
              linhas={u.recursos}
            />
            <NcNote>Em cada plano: % das contas que usaram · quantos registros criaram. "Equipe" conta quem tem 2 ou mais pessoas na conta (não depende do período).</NcNote>
          </NcSection>

          {u.sinais.length > 0 && (
            <NcSection title="O que isso sugere">
              <NcList>
                {u.sinais.map((s) => (
                  <NcRow key={s.texto} statica>
                    <span className="nc-row-lead"><Lightbulb strokeWidth={1.8} aria-hidden="true" className={`nc-icon ${s.tom}`} /></span>
                    <span className="nc-row-main">
                      <strong>{s.texto}</strong>
                      <small>
                        {s.tipo === 'pouco' && 'Candidato a sair, a ser explicado melhor no app ou a virar recurso de plano pago.'}
                        {s.tipo === 'base' && 'Manter no Grátis: é o motivo da conta existir.'}
                        {s.tipo === 'diferencial' && 'Destacar na página de preços e no aviso de upgrade.'}
                      </small>
                    </span>
                    <span className="nc-row-side"><NcTag tone={s.tom}>{s.tipo === 'pouco' ? 'Pouco uso' : s.tipo === 'base' ? 'Base' : 'Diferencial'}</NcTag></span>
                  </NcRow>
                ))}
              </NcList>
            </NcSection>
          )}
        </>
      ))}
    </>
  );
}
