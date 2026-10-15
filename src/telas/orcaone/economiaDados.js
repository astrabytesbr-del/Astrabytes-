import { store } from '../../dados/store.js';
import { rpcOO } from '../../integracoes/orcaoneAdmin.js';

/* =========================================================
   ECONOMIA E USO DO ORCAONE — leitura agregada
   =========================================================
   Lê duas funções de admin do OrcaOne (docs/orcaone-sql/
   20261014000001_astrabytes_economia_e_uso.sql):

     admin_economia_por_plano(p_dias) → por plano: contas, ativas,
       receita recebida, WhatsApp (mensagens e custo registrado),
       e-mails enviados.
     admin_uso_de_recursos(p_dias) → por plano e recurso: quantas
       contas usaram e quantos registros criaram.

   Só números por plano — nenhum assinante identificado, nada vai
   para o store. O que fica no store são os CUSTOS DE REFERÊNCIA
   (configuração da empresa, não dado de assinante).
   ========================================================= */

export const PERIODOS_ECONOMIA = [
  { value: 30, label: '30 dias' },
  { value: 90, label: '90 dias' },
  { value: 365, label: '12 meses' },
];

const ARQUIVO_SQL = 'docs/orcaone-sql/20261014000001_astrabytes_economia_e_uso.sql';
/* Função ainda não criada no OrcaOne: diz qual arquivo aplicar. */
const comDica = (p) => p.catch((e) => {
  throw /ainda não existe/.test(e.message) ? new Error(`${e.message} Aplique ${ARQUIVO_SQL} no banco do OrcaOne.`) : e;
});
export const carregarEconomia = (dias) => comDica(rpcOO('admin_economia_por_plano', { p_dias: dias }, 'financeiro'));
export const carregarUso = (dias) => comDica(rpcOO('admin_uso_de_recursos', { p_dias: dias }, 'crescimento'));

/* ---------- custos de referência ---------- */
export const CUSTOS_PADRAO = {
  whatsappFixoMensal: 0,     // mensalidade do provedor (ex.: Z-API), R$ por mês
  whatsappPorMensagem: 0,    // R$ por mensagem quando o OrcaOne não registrou o custo
  emailPorMil: 0,            // R$ por 1.000 e-mails
  infraMensal: 0,            // hospedagem, banco, etc. — R$ por mês
};
export const custosDeReferencia = () => ({ ...CUSTOS_PADRAO, ...(store.settings().orcaoneCustos || {}) });
export const salvarCustos = (c) => store.saveSettings('orcaoneCustos', c);
export const semCustoDeReferencia = (c) => Object.values(c).every((v) => !Number(v));

const n = (v) => Number(v) || 0;
export const NOMES_PLANO = { free: 'Grátis', pro: 'Pro', premium: 'Premium', sistema: 'Sistema (sem dono)' };
export const nomeDoPlano = (p) => NOMES_PLANO[p] || p;

/**
 * Linhas por plano com custo e margem. Fixos (WhatsApp e infra) são
 * rateados no período (dias/30): WhatsApp pela parte das mensagens,
 * infra pela parte das contas. E-mail "sem dono" (sistema) fica na
 * linha própria.
 */
export function calcularEconomia(linhas, dias, custos = custosDeReferencia()) {
  const fator = dias / 30;
  const planos = (linhas || []).map((l) => ({
    plano: l.plano,
    contas: n(l.contas),
    ativas: n(l.contas_ativas),
    receita: n(l.receita_centavos) / 100,
    faturas: n(l.faturas_pagas),
    msgs: n(l.whatsapp_mensagens),
    msgsSemCusto: n(l.whatsapp_sem_custo),
    custoWaRegistrado: n(l.whatsapp_custo_centavos) / 100,
    emails: n(l.emails_enviados),
    emailsFalhos: n(l.emails_falhos),
  }));
  const totMsgs = planos.reduce((s, p) => s + p.msgs, 0);
  const totContas = planos.reduce((s, p) => s + p.contas, 0);
  const waFixo = n(custos.whatsappFixoMensal) * fator;
  const infra = n(custos.infraMensal) * fator;

  const res = planos.map((p) => {
    const custoWa = p.custoWaRegistrado + p.msgsSemCusto * n(custos.whatsappPorMensagem) + (totMsgs ? waFixo * (p.msgs / totMsgs) : 0);
    const custoEmail = (p.emails / 1000) * n(custos.emailPorMil);
    const custoInfra = totContas ? infra * (p.contas / totContas) : 0;
    const custo = custoWa + custoEmail + custoInfra;
    const margem = p.receita - custo;
    return {
      ...p,
      custoWa, custoEmail, custoInfra, custo, margem,
      margemPct: p.receita ? Math.round((margem / p.receita) * 100) : null,
      custoPorConta: p.contas ? custo / p.contas : null,
      receitaPorConta: p.contas ? p.receita / p.contas : null,
    };
  });
  const total = res.reduce((t, p) => ({
    receita: t.receita + p.receita, custo: t.custo + p.custo, contas: t.contas + p.contas, ativas: t.ativas + p.ativas,
    msgs: t.msgs + p.msgs, emails: t.emails + p.emails, msgsSemCusto: t.msgsSemCusto + p.msgsSemCusto,
  }), { receita: 0, custo: 0, contas: 0, ativas: 0, msgs: 0, emails: 0, msgsSemCusto: 0 });
  // Fixo do WhatsApp sem nenhuma mensagem no período ainda é custo: vai no total.
  if (!totMsgs && waFixo) total.custo += waFixo;
  total.margem = total.receita - total.custo;
  return { planos: res, total };
}

/* ---------- uso de recursos ---------- */
export const RECURSOS = {
  orcamentos: 'Orçamentos',
  ordens_servico: 'Ordens de serviço',
  agenda: 'Agenda',
  pedidos: 'Pedidos',
  estoque: 'Estoque',
  calculadora: 'Calculadora',
  recibos: 'Recibos',
  clientes: 'Clientes cadastrados',
  biblioteca: 'Biblioteca de itens',
  vitrine: 'Vitrine / link na bio',
  promocoes: 'Promoções da loja',
  pedidos_de_orcamento: 'Pedidos de orçamento pela vitrine',
  whatsapp: 'WhatsApp',
  equipe: 'Equipe (2+ pessoas)',
};

/**
 * Matriz recurso × plano: % das contas do plano que usaram e
 * registros. Mais os sinais para preço e roadmap.
 */
export function montarUso(linhas) {
  const planos = [...new Set((linhas || []).map((l) => l.plano))]
    .sort((a, b) => ['free', 'pro', 'premium'].indexOf(a) - ['free', 'pro', 'premium'].indexOf(b));
  const contasDo = Object.fromEntries((linhas || []).map((l) => [l.plano, n(l.contas_plano)]));
  const recursos = Object.keys(RECURSOS).map((id) => {
    const porPlano = Object.fromEntries(planos.map((p) => {
      const l = (linhas || []).find((x) => x.plano === p && x.recurso === id);
      const contas = n(l?.contas_usando);
      return [p, { contas, registros: n(l?.registros), pct: contasDo[p] ? Math.round((contas / contasDo[p]) * 100) : 0 }];
    }));
    const contasTotal = planos.reduce((s, p) => s + porPlano[p].contas, 0);
    const baseTotal = planos.reduce((s, p) => s + (contasDo[p] || 0), 0);
    return { id, nome: RECURSOS[id], porPlano, pctGeral: baseTotal ? Math.round((contasTotal / baseTotal) * 100) : 0 };
  });

  const pagos = planos.filter((p) => p !== 'free');
  const sinais = [];
  recursos.forEach((r) => {
    if (r.pctGeral < 5) sinais.push({ tom: 'gray', texto: `${r.nome}: quase ninguém usa (${r.pctGeral}% das contas).`, tipo: 'pouco' });
    const free = r.porPlano.free?.pct ?? null;
    const melhorPago = pagos.length ? Math.max(...pagos.map((p) => r.porPlano[p].pct)) : null;
    if (free != null && free >= 50) sinais.push({ tom: 'green', texto: `${r.nome}: ${free}% do Grátis usa — é o que segura a conta.`, tipo: 'base' });
    if (free != null && melhorPago != null && melhorPago - free >= 25) sinais.push({ tom: 'purple', texto: `${r.nome}: ${melhorPago}% nos pagos contra ${free}% no Grátis — diferencial do plano pago.`, tipo: 'diferencial' });
  });
  return { planos, contasDo, recursos, sinais };
}
