import React, { useState } from 'react';
import { Settings2, TriangleAlert } from 'lucide-react';
import {
  NcMetrics, NcMetric, NcSection, NcTabela, NcEmpty, NcNote, NcButton, NcChip, NcModal, NcTag, brl, brlCurto,
} from '../../neo';
import { NcDinheiro } from '../../neo/NcFields.jsx';
import { lerDecimal, formatarDecimal } from '../../neo/mascaras.js';
import { useConsultaOO, reais } from '../../integracoes/orcaoneAdmin.js';
import { EstadoOrcaone } from './Estado.jsx';
import {
  PERIODOS_ECONOMIA, carregarEconomia, calcularEconomia, custosDeReferencia, salvarCustos, semCustoDeReferencia, nomeDoPlano,
} from './economiaDados.js';

/* Margem por plano (aba de Receita e pagamentos).
   Receita recebida no período × custo variável (WhatsApp, e-mail)
   e fixo rateado (mensalidade do WhatsApp, infraestrutura). O custo
   que o OrcaOne não registra vem dos "custos de referência" — sem
   eles, a tela diz que só o custo registrado está contando. */

const CAMPOS = [
  { k: 'whatsappFixoMensal', l: 'Mensalidade do WhatsApp (por mês)', ajuda: 'Ex.: a assinatura do provedor (Z-API). Rateada pelas mensagens de cada plano.' },
  { k: 'whatsappPorMensagem', l: 'Custo por mensagem de WhatsApp', ajuda: 'Só para as mensagens em que o OrcaOne não registrou o custo.' },
  { k: 'emailPorMil', l: 'Custo por 1.000 e-mails', ajuda: 'Ex.: o plano do Resend dividido pelo volume.' },
  { k: 'infraMensal', l: 'Infraestrutura (por mês)', ajuda: 'Banco, hospedagem, domínio. Rateada pelo número de contas de cada plano.' },
];

export default function Margem({ onIr, onAviso }) {
  const [dias, setDias] = useState(30);
  const [custos, setCustos] = useState(custosDeReferencia);
  const [editando, setEditando] = useState(null);
  const d = useConsultaOO(`economia-${dias}`, () => carregarEconomia(dias));

  const estado = EstadoOrcaone({ d, area: 'financeiro', onIr });
  const { planos, total } = d.valor ? calcularEconomia(d.valor, dias, custos) : { planos: [], total: null };
  const free = planos.find((p) => p.plano === 'free');
  const pagos = planos.filter((p) => !['free', 'sistema'].includes(p.plano) && p.contas);
  const semReferencia = semCustoDeReferencia(custos);
  const periodo = PERIODOS_ECONOMIA.find((p) => p.value === dias).label;

  function abrirCustos() {
    setEditando(Object.fromEntries(CAMPOS.map((c) => [c.k, custos[c.k] ? formatarDecimal(custos[c.k]) : ''])));
  }
  function salvar() {
    const novo = Object.fromEntries(CAMPOS.map((c) => [c.k, lerDecimal(editando[c.k]) || 0]));
    salvarCustos(novo);
    setCustos(novo);
    setEditando(null);
    onAviso('Custos de referência salvos. A margem já foi recalculada.');
  }

  return (
    <>
      <div className="nc-chips">
        {PERIODOS_ECONOMIA.map((p) => <NcChip key={p.value} active={dias === p.value} onClick={() => setDias(p.value)}>{p.label}</NcChip>)}
        <NcButton size="sm" variant="quiet" Icon={Settings2} onClick={abrirCustos}>Custos de referência</NcButton>
      </div>

      {estado || (
        <>
          <NcMetrics>
            <NcMetric label="Receita recebida" value={brlCurto(total.receita)} hint={`faturas pagas em ${periodo}`} tone="purple" />
            <NcMetric label="Custo de operação" value={brlCurto(total.custo)} hint={semReferencia ? 'só o que o OrcaOne registrou' : 'variável + fixo rateado'} tone="orange" />
            <NcMetric label="Margem" value={brlCurto(total.margem)} hint={total.receita ? `${Math.round((total.margem / total.receita) * 100)}% da receita` : 'sem receita no período'} tone={total.margem >= 0 ? 'green' : 'coral'} />
            <NcMetric label="Custo por conta grátis" value={free?.custoPorConta != null ? reais(free.custoPorConta) : '—'} hint={free ? `${free.contas} contas no Grátis` : 'sem contas no Grátis'} tone={free?.custo > 0 ? 'coral' : 'gray'} />
          </NcMetrics>

          {semReferencia && (
            <NcNote>
              <TriangleAlert strokeWidth={1.9} className="nc-icon orange" aria-hidden="true" /> Os custos de referência estão zerados: só entra o custo que o próprio OrcaOne
              registrou nas mensagens{total.msgsSemCusto ? ` (${total.msgsSemCusto} mensagens de WhatsApp sem custo registrado)` : ''}. Defina a mensalidade do WhatsApp,
              o custo do e-mail e a infraestrutura para a margem ficar real.{' '}
              <NcButton size="sm" variant="quiet" onClick={abrirCustos}>Definir agora</NcButton>
            </NcNote>
          )}

          <NcSection title={`Por plano — ${periodo}`}>
            <NcTabela
              chave="plano"
              colunas={[
                { id: 'plano', label: 'Plano', ordenavel: false, formatar: (r) => nomeDoPlano(r.plano) },
                { id: 'contas', label: 'Contas (ativas)', tipo: 'numero', ordenavel: false, formatar: (r) => (r.plano === 'sistema' ? '—' : `${r.contas} (${r.ativas})`) },
                { id: 'receita', label: 'Receita', tipo: 'numero', ordenavel: false, formatar: (r) => reais(r.receita) },
                { id: 'msgs', label: 'WhatsApp', tipo: 'numero', ordenavel: false, formatar: (r) => `${r.msgs} msg · ${reais(r.custoWa)}` },
                { id: 'emails', label: 'E-mails', tipo: 'numero', ordenavel: false, formatar: (r) => `${r.emails} · ${reais(r.custoEmail)}` },
                { id: 'custo', label: 'Custo total', tipo: 'numero', ordenavel: false, formatar: (r) => reais(r.custo) },
                { id: 'porConta', label: 'Custo por conta', tipo: 'numero', ordenavel: false, formatar: (r) => (r.custoPorConta != null ? reais(r.custoPorConta) : '—') },
                { id: 'margem', label: 'Margem', tipo: 'numero', ordenavel: false, formatar: (r) => `${reais(r.margem)}${r.margemPct != null ? ` (${r.margemPct}%)` : ''}` },
              ]}
              linhas={planos}
              vazio={<NcEmpty title="Nenhum dado no período" />}
            />
          </NcSection>

          <NcSection title="O que isso quer dizer">
            {free && free.contas > 0 && (
              <p className="nc-note">
                Cada conta grátis custou <strong>{brl(free.custoPorConta || 0)}</strong> em {periodo}
                {free.ativas ? `; ${free.ativas} de ${free.contas} usaram o sistema` : ''}.
                {pagos.length > 0 && pagos[0].receitaPorConta && free.custoPorConta > 0 ? ` Uma conta ${nomeDoPlano(pagos[0].plano)} pagou ${brl(pagos[0].receitaPorConta)}: cada pagante cobre o custo de ${Math.floor(pagos[0].receitaPorConta / free.custoPorConta)} contas grátis.` : ''}
              </p>
            )}
            {pagos.filter((p) => p.margem < 0).map((p) => (
              <p key={p.plano} className="nc-note"><NcTag tone="coral" dot>{nomeDoPlano(p.plano)} no prejuízo</NcTag> custa {brl(p.custo)} e trouxe {brl(p.receita)} no período.</p>
            ))}
            <p className="nc-note">Só números por plano: nenhum assinante aparece aqui. E-mails sem dono registrado (cadastro, cobrança) ficam na linha "Sistema".</p>
          </NcSection>
        </>
      )}

      {editando && (
        <NcModal
          title="Custos de referência"
          description="O que a operação do OrcaOne custa e o banco não registra. Fica guardado no AstraBytes; vale para todos os períodos."
          fecharLabel="Cancelar"
          acaoLabel="Salvar custos"
          acao={salvar}
          onClose={() => setEditando(null)}
        >
          {CAMPOS.map((c) => (
            <NcDinheiro key={c.k} label={c.l} ajuda={c.ajuda} value={editando[c.k]} onChange={(v) => setEditando((e) => ({ ...e, [c.k]: v }))} opcional />
          ))}
        </NcModal>
      )}
    </>
  );
}
