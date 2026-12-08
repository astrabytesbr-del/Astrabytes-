import React, { useState } from 'react';
import {
  RefreshCw, Wallet, CreditCard, ShieldCheck, LayoutDashboard, UserRound, Ban, CircleCheck, TriangleAlert, Scale,
} from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcMetrics, NcMetric, NcSection, NcKv, NcTag, NcDock, NcLinha, TOM_GRAFICO, brl, brlCurto,
  NcTabs, NcChip, NcSplit, NcList, NcRow, NcEmpty, NcButton, NcModal, NcNote,
} from '../../neo';
import { NcTextoLongo, NcRadios } from '../../neo/NcFields.jsx';
import { useDadoOrcaone, carregarReceita } from '../../integracoes/orcaoneNegocio.js';
import {
  useConsultaOO, rpcOO, funcaoOO, acaoOO, dataBR, dataHoraBR, reais, nomePlano, invalidarOO,
} from '../../integracoes/orcaoneAdmin.js';
import Margem from './Margem.jsx';
import { EstadoOrcaone } from './Estado.jsx';
import { qtd } from '../../dados/texto.js';

/* Receita e pagamentos do OrcaOne.
   • Visão geral: o MRR medido pelas faturas pagas (ou a estimativa,
     dita como estimativa). Os meses recebidos já entram sozinhos no
     caixa do RainByte (orcaoneNegocio → lancarNoCaixa).
   • Assinaturas: lista ao vivo, por situação; cancelar pede motivo.
   • Pagamentos: conferência do módulo de recebimentos e o volume que
     os assinantes movimentam (GMV). Nada disso é guardado aqui. */

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const ABAS = [
  { id: 'geral', label: 'Visão geral', Icon: LayoutDashboard },
  { id: 'assinaturas', label: 'Assinaturas', Icon: CreditCard },
  { id: 'pagamentos', label: 'Pagamentos', Icon: ShieldCheck },
  { id: 'margem', label: 'Margem por plano', Icon: Scale },
];

/* Situação da assinatura (status do Stripe) em português. */
const SITUACAO = {
  active: ['Ativa', 'green'],
  trialing: ['Em teste', 'blue'],
  past_due: ['Atrasada', 'orange'],
  unpaid: ['Não paga', 'coral'],
  incomplete: ['Pagamento não concluído', 'orange'],
  incomplete_expired: ['Pagamento expirou', 'coral'],
  canceled: ['Cancelada', 'gray'],
  suspended: ['Suspensa', 'coral'],
  inactive: ['Sem assinatura', 'gray'],
};
const situacao = (s) => SITUACAO[s] || [s || '—', 'gray'];

/* Filtros: cada um vira uma ou mais leituras de get_admin_subscriptions
   (a RPC só aceita um status por vez). */
const FILTROS = [
  { id: 'ativas', label: 'Ativas', status: ['active'] },
  { id: 'teste', label: 'Em teste', status: ['trialing'] },
  { id: 'atrasadas', label: 'Atrasadas ou falharam', status: ['past_due', 'unpaid', 'incomplete', 'incomplete_expired'] },
  { id: 'canceladas', label: 'Canceladas', status: ['canceled'] },
  { id: 'todas', label: 'Todas', status: [null] },
];
const LIMITE = 200;

async function carregarAssinaturas(filtro) {
  const f = FILTROS.find((x) => x.id === filtro) || FILTROS[0];
  const partes = await Promise.all(f.status.map((st) => rpcOO('get_admin_subscriptions', {
    p_limit: LIMITE, p_offset: 0, p_plan_filter: null, p_status_filter: st,
  }, 'admin')));
  const lista = partes.flat().filter(Boolean).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return { lista, cheio: partes.some((p) => (p || []).length >= LIMITE) };
}

/* As duas leituras de "Pagamentos" são independentes: uma sem acesso
   não apaga a outra. */
async function carregarPagamentos() {
  const [saude, gmv] = await Promise.allSettled([
    rpcOO('admin_payment_financial_health_check', {}, 'admin'),
    rpcOO('get_admin_gmv_resumo', {}, 'financeiro'),
  ]);
  return {
    saude: saude.status === 'fulfilled' ? saude.value : null,
    erroSaude: saude.status === 'rejected' ? saude.reason.message : '',
    gmv: gmv.status === 'fulfilled' ? gmv.value : null,
    erroGmv: gmv.status === 'rejected' ? gmv.reason.message : '',
  };
}

const nomeDe = (a) => a?.business_name || a?.email || 'Assinante';

export default function ReceitaOrcaone({ nav, onIr, onAviso, canal }) {
  const [aba, setAba] = useState('geral');
  const [filtro, setFiltro] = useState('ativas');
  const [aberta, setAberta] = useState(null);
  const [cancelar, setCancelar] = useState(null);

  const d = useDadoOrcaone('receita', carregarReceita);
  const r = d.valor;
  const assin = useConsultaOO(`dinheiro-assinaturas-${filtro}`, () => carregarAssinaturas(filtro), { ativo: aba === 'assinaturas' });
  const pag = useConsultaOO('dinheiro-pagamentos', carregarPagamentos, { ativo: aba === 'pagamentos' });

  const serie = (r?.serie || []).slice(-12).map((s) => ({ rotulo: MESES[Number(s.mes.slice(5, 7)) - 1], recebido: Math.round(s.recebido), pagantes: s.pagantes }));
  const lista = assin.valor?.lista || [];
  const escolhida = lista.find((a) => a.user_id === aberta) || null;

  function atualizar() {
    if (aba === 'assinaturas') return assin.recarregar().then(() => onAviso('Assinaturas atualizadas.'));
    if (aba === 'pagamentos') return pag.recarregar().then(() => onAviso('Pagamentos conferidos agora.'));
    if (aba === 'margem') { invalidarOO('economia'); onAviso('Margem relida do OrcaOne.'); return undefined; }
    return d.recarregar().then(() => onAviso('Receita atualizada.'));
  }

  async function confirmarCancelamento() {
    const c = cancelar;
    if (c.motivo.trim().length < 5) { onAviso('Escreva o motivo do cancelamento.'); return; }
    const quando = c.modo === 'immediate' ? 'na hora' : 'no fim do período pago';
    try {
      await acaoOO({
        texto: `cancelou a assinatura de ${nomeDe(c.assinatura)} (${quando}) — motivo: ${c.motivo.trim()}`,
        executar: () => funcaoOO('admin-cancel-subscription', { user_id: c.assinatura.user_id, mode: c.modo, reason: c.motivo.trim() }, 'admin'),
        invalidar: ['dinheiro-assinaturas', 'assinantes'],
      });
      setCancelar(null);
      assin.recarregar(); // invalidarOO esvazia o cache; a releitura é explícita
      d.recarregar();
      onAviso(c.modo === 'immediate' ? 'Assinatura cancelada agora — a conta volta ao plano grátis.' : 'Assinatura vai acabar no fim do período já pago.');
    } catch (e) { onAviso(e.message); }
  }

  const titulo = aba === 'geral'
    ? (r ? `${r.medido ? 'Medida pelas faturas pagas' : 'Estimativa — ainda sem faturas registradas'} · ${brlCurto(r.mrr)} por mês` : 'Assinaturas, receita mensal e cobranças')
    : aba === 'assinaturas'
      ? (assin.valor ? `${lista.length}${assin.valor.cheio ? '+' : ''} ${qtd(assin.valor.cheio ? '+' : '', 'assinatura', 'assinaturas')} em "${FILTROS.find((f) => f.id === filtro).label}"` : 'Lista ao vivo do OrcaOne')
      : aba === 'margem'
        ? 'Quanto cada plano traz e quanto custa — só números por plano'
        : 'Conferência dos recebimentos e volume dos assinantes';

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Receita e pagamentos" subtitle={titulo} />
        <NcPanel
          flush
          toolbar={
            <>
              <NcTabs tabs={ABAS} active={aba} onChange={setAba} label="Partes da receita" />
              {aba === 'assinaturas' && (
                <div className="nc-chips">
                  {FILTROS.map((f) => (
                    <NcChip key={f.id} active={filtro === f.id} onClick={() => { setFiltro(f.id); setAberta(null); }}>{f.label}</NcChip>
                  ))}
                </div>
              )}
            </>
          }
        >
          {aba === 'geral' && (
            <div className="nc-pane">
              {EstadoOrcaone({ d, area: 'financeiro', onIr }) || (
                <>
                  <NcMetrics>
                    <NcMetric label="Receita mensal (MRR)" value={brlCurto(r.mrr)} hint={r.medido ? 'medida pelas faturas pagas' : 'estimativa pelo preço de tabela'} tone="purple" />
                    <NcMetric label="Pagantes" value={r.pagantes} hint={`${r.gratis} no grátis · ${r.total} contas`} tone="green" />
                    <NcMetric label="Cancelaram no mês" value={r.cancelaramNoMes} hint="assinaturas encerradas" tone={r.cancelaramNoMes ? 'coral' : 'green'} />
                    <NcMetric label="Cobranças com falha" value={r.falhasNoMes} hint="no mês — cartão recusado etc." tone={r.falhasNoMes ? 'orange' : 'green'} />
                  </NcMetrics>
                  {r.falhasNoMes > 0 && (
                    <NcNote>
                      Cobrança que falha é o começo do cancelamento sem querer: a assinatura ainda está lá, o cartão é que não passou.{' '}
                      <NcButton size="sm" variant="quiet" onClick={() => { setFiltro('atrasadas'); setAba('assinaturas'); }}>Ver atrasadas</NcButton>
                    </NcNote>
                  )}
                  {serie.length > 1 && (
                    <NcSection title="Recebido mês a mês">
                      <NcLinha dados={serie} series={[{ id: 'recebido', label: 'Recebido (R$)', cor: TOM_GRAFICO.purple || TOM_GRAFICO.blue }]} titulo="Receita do OrcaOne nos últimos meses" />
                    </NcSection>
                  )}
                  <NcSection title="Para o caixa e as metas">
                    <NcKv label="Receita anual projetada">{brl(r.arr)} <small>(receita mensal × 12 — projeção, não promessa)</small></NcKv>
                    {r.arpu > 0 && <NcKv label="Ticket médio">{brl(r.arpu)} por assinante</NcKv>}
                    <NcKv label="No caixa do AstraBytes">
                      {r.medido
                        ? <NcTag tone="green" dot>Cada mês recebido entra como receita em Lançamentos (categoria OrcaOne)</NcTag>
                        : <NcTag tone="gray">Estimativa não entra no caixa — só valor medido</NcTag>}
                    </NcKv>
                    <NcKv label="Metas">Escreva o resultado com <strong>@mrr</strong>, <strong>@pagantes</strong>, <strong>@nps</strong> ou <strong>@ativos</strong> no fim (ex.: "MRR do OrcaOne = 5000 @mrr") e ele se atualiza sozinho.</NcKv>
                  </NcSection>
                </>
              )}
            </div>
          )}

          {aba === 'assinaturas' && (
            EstadoOrcaone({ d: assin, area: 'admin', onIr }) ? <div className="nc-pane">{EstadoOrcaone({ d: assin, area: 'admin', onIr })}</div> : (
              <NcSplit wide>
                <div className="nc-pane">
                  {lista.length === 0 ? (
                    <NcEmpty Icon={CreditCard} title="Nenhuma assinatura nessa situação">Escolha outra situação acima.</NcEmpty>
                  ) : (
                    <>
                      <NcList>
                        {lista.map((a) => {
                          const [rot, tom] = situacao(a.status);
                          return (
                            <NcRow key={a.user_id} selected={aberta === a.user_id} onClick={() => setAberta(a.user_id)}>
                              <span className="nc-row-main">
                                <strong>{nomeDe(a)}</strong>
                                <small>{nomePlano(a.plan_type)} · {a.current_period_end ? `renova ${dataBR(a.current_period_end)}` : `desde ${dataBR(a.created_at)}`}</small>
                              </span>
                              <span className="nc-row-side"><NcTag tone={tom} dot>{rot}</NcTag></span>
                            </NcRow>
                          );
                        })}
                      </NcList>
                      {assin.valor.cheio && <NcNote>Mostrando as {LIMITE} mais recentes de cada situação.</NcNote>}
                    </>
                  )}
                </div>
                <div className="nc-pane">
                  {!escolhida ? (
                    <NcEmpty Icon={CreditCard} title="Escolha uma assinatura">Os detalhes e o cancelamento aparecem aqui.</NcEmpty>
                  ) : (
                    <>
                      <div className="nc-chips nc-ficha-acoes">
                        <NcButton size="sm" Icon={UserRound} onClick={() => onIr(`orcaone-assinantes/${escolhida.user_id}`)}>Ver assinante</NcButton>
                        {escolhida.stripe_subscription_id && escolhida.status !== 'canceled' && (
                          <NcButton size="sm" variant="quiet" Icon={Ban} onClick={() => setCancelar({ assinatura: escolhida, modo: 'at_period_end', motivo: '' })}>Cancelar assinatura</NcButton>
                        )}
                      </div>
                      <NcSection title={nomeDe(escolhida)}>
                        <NcKv label="Situação"><NcTag tone={situacao(escolhida.status)[1]} dot>{situacao(escolhida.status)[0]}</NcTag></NcKv>
                        <NcKv label="Plano">{nomePlano(escolhida.plan_type)}</NcKv>
                        {escolhida.email && <NcKv label="E-mail">{escolhida.email}</NcKv>}
                        <NcKv label="Período pago até">{dataBR(escolhida.current_period_end)}</NcKv>
                        <NcKv label="Assinante desde">{dataBR(escolhida.created_at)}</NcKv>
                        <NcKv label="Cobrança">
                          {escolhida.stripe_subscription_id
                            ? 'Cartão, pelo Stripe'
                            : 'Sem assinatura no Stripe — plano dado à mão (mude em Assinantes)'}
                        </NcKv>
                      </NcSection>
                    </>
                  )}
                </div>
              </NcSplit>
            )
          )}

          {aba === 'margem' && (
            <div className="nc-pane"><Margem onIr={onIr} onAviso={onAviso} /></div>
          )}

          {aba === 'pagamentos' && (
            <div className="nc-pane">
              {EstadoOrcaone({ d: pag, area: 'admin', onIr }) || <Pagamentos p={pag.valor} />}
            </div>
          )}
        </NcPanel>
      </NcStage>

      {cancelar && (
        <NcModal
          title={`Cancelar a assinatura de ${nomeDe(cancelar.assinatura)}?`}
          description="O cancelamento vai direto para o Stripe. Não há como desfazer por aqui — a pessoa teria de assinar de novo."
          fecharLabel="Não cancelar"
          acaoLabel="Sim, cancelar assinatura"
          acaoDisabled={cancelar.motivo.trim().length < 5}
          acao={confirmarCancelamento}
          onClose={() => setCancelar(null)}
        >
          <NcRadios
            label="Quando acaba?"
            value={cancelar.modo}
            onChange={(v) => setCancelar({ ...cancelar, modo: v })}
            options={[
              { value: 'at_period_end', label: 'No fim do período já pago', descricao: `Continua com o plano até ${dataBR(cancelar.assinatura.current_period_end)} e não renova.` },
              { value: 'immediate', label: 'Agora', descricao: 'Encerra na hora e a conta volta ao plano grátis.' },
            ]}
          />
          <NcTextoLongo label="Motivo" value={cancelar.motivo} onChange={(v) => setCancelar({ ...cancelar, motivo: v })} placeholder="Ex.: pediu pelo suporte, chamado #123" ajuda="Fica na Auditoria do AstraBytes." />
        </NcModal>
      )}

      <NcDock
        nav={nav}
        context={{ Icon: Wallet, title: r ? `Receita mensal ${brlCurto(r.mrr)}` : 'Receita e pagamentos', subtitle: r ? `${r.pagantes} pagantes · ${r.medido ? 'medido' : 'estimado'}` : 'OrcaOne' }}
        action={{ Icon: RefreshCw, title: 'Atualizar', subtitle: 'Lê o OrcaOne agora', onClick: atualizar }}
      />
    </>
  );
}

/* Aba Pagamentos: conferência automática do módulo de recebimentos
   (registros manuais, parcelas, estornos) e o volume dos assinantes. */
function Pagamentos({ p }) {
  const s = p.saude;
  const falhas = (s?.checks || []).filter((c) => !c.ok);
  const g = p.gmv;
  return (
    <>
      <NcSection title="Conferência dos recebimentos">
        {p.erroSaude ? <NcEmpty Icon={TriangleAlert} title="Não deu para conferir">{p.erroSaude}</NcEmpty> : (
          <>
            <NcKv label="Resultado">
              {s.ok
                ? <NcTag tone="green" dot>Tudo certo — {s.checks?.length || 0} verificações</NcTag>
                : <NcTag tone="coral" dot>{falhas.length} {qtd(falhas.length, 'problema', 'problemas')} em {s.checks?.length || 0} verificações</NcTag>}
            </NcKv>
            <NcKv label="Conferido em">{dataHoraBR(s.checkedAt)}</NcKv>
            {(s.anomalies || []).length > 0 && <NcKv label="Parcelas sem cobrança">{s.anomalies.length} {qtd(s.anomalies.length, 'parcela aberta', 'parcelas abertas')} que não aparecem em "A receber"</NcKv>}
            {(s.duplicateClients || []).length > 0 && <NcKv label="Clientes duplicados">{s.duplicateClients.length} {qtd(s.duplicateClients.length, 'grupo', 'grupos')} com o mesmo contato</NcKv>}
            {falhas.length > 0 && (
              <NcList>
                {falhas.map((c) => (
                  <NcRow key={c.key} statica>
                    <span className="nc-row-lead"><TriangleAlert strokeWidth={1.8} aria-hidden="true" className="nc-icon coral" /></span>
                    <span className="nc-row-main"><strong>{c.label}</strong><small>{c.detail}</small></span>
                  </NcRow>
                ))}
              </NcList>
            )}
            {s.ok && <NcEmpty Icon={CircleCheck} title="Recebimentos, parcelas e estornos batem">Nenhuma parcela perdida, nenhum pagamento sem baixa.</NcEmpty>}
          </>
        )}
      </NcSection>

      <NcSection title="Volume que os assinantes movimentam">
        {p.erroGmv ? <NcEmpty Icon={TriangleAlert} title="Não deu para ler">{p.erroGmv}</NcEmpty> : (
          <>
            <NcKv label="Total recebido pelos assinantes">{reais(g.gmv_total)} <small>(dinheiro dos clientes deles — não é receita do OrcaOne)</small></NcKv>
            <NcKv label="Contas que já receberam algo">{g.pagantes} de {g.contas} ({g.taxa_pagantes}%)</NcKv>
            <NcKv label="Média por conta que recebe">{reais(g.gmv_medio_por_pagante)}</NcKv>
            <NcKv label="Contas valiosas em risco">
              {g.em_risco ? <NcTag tone="orange" dot>{g.em_risco} movimentam bem e pararam de usar</NcTag> : <NcTag tone="green">Nenhuma</NcTag>}
            </NcKv>
          </>
        )}
      </NcSection>

      <NcSection title="Pagamentos manuais">
        <NcNote>
          Registrar e estornar pagamento por fora (Pix, dinheiro) é do próprio assinante, dentro do OrcaOne: o banco só aceita quando
          quem registra é o dono do orçamento. Pelo painel de admin não dá para lançar nem estornar em nome dele.
        </NcNote>
      </NcSection>
    </>
  );
}
