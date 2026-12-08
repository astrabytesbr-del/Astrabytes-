/* Uso e custo do Resend (e-mails do OrcaOne).

   O número real vem da função `admin-resend-uso` do OrcaOne, que lê
   GET /usage do Resend com a chave que só existe lá. Aqui chegam só
   contagens e limites. O preço do plano não vem da API: fica numa
   tabela local (conferida em out/2026) e o admin escolhe o plano e a
   cotação do dólar — guardados em settings.orcaoneResend. */

import { store } from '../../dados/store.js';
import { funcaoOO } from '../../integracoes/orcaoneAdmin.js';

/** Planos de e-mail transacional do Resend (USD/mês). Conferido em out/2026. */
export const PLANOS_RESEND = [
  { id: 'free', nome: 'Free', usd: 0, limite: 3000, excedente: null },
  { id: 'pro50', nome: 'Pro 50 mil', usd: 20, limite: 50000, excedente: 0.9 },
  { id: 'pro100', nome: 'Pro 100 mil', usd: 35, limite: 100000, excedente: 0.9 },
  { id: 'scale100', nome: 'Scale 100 mil', usd: 90, limite: 100000, excedente: 0.9 },
  { id: 'scale200', nome: 'Scale 200 mil', usd: 160, limite: 200000, excedente: 0.8 },
  { id: 'scale500', nome: 'Scale 500 mil', usd: 350, limite: 500000, excedente: 0.7 },
  { id: 'scale1m', nome: 'Scale 1 milhão', usd: 650, limite: 1000000, excedente: 0.65 },
];
export const PRECOS_CONFERIDOS_EM = 'out/2026';

const PADRAO = { plano: 'auto', dolar: 0, avisos: {} };
export const configResend = () => ({ ...PADRAO, ...(store.settings().orcaoneResend || {}) });
export const salvarConfigResend = (c) => store.saveSettings('orcaoneResend', c);

export async function carregarUsoResend() {
  return funcaoOO('admin-resend-uso', {}, 'financeiro');
}

/** Plano escolhido, ou deduzido do limite mensal que o Resend devolveu. */
export function planoEfetivo(cfg, limite) {
  if (cfg.plano && cfg.plano !== 'auto') return PLANOS_RESEND.find((p) => p.id === cfg.plano) || PLANOS_RESEND[0];
  return PLANOS_RESEND.find((p) => p.limite === Number(limite)) || null;
}

const n = (v) => Number(v) || 0;

/** Contas do mês: uso, projeção, gasto previsto e custo por 1.000. */
export function calcularUsoResend(d, cfg, agora = new Date()) {
  const mensal = d?.resend?.emails?.monthly || null;
  const diario = d?.resend?.emails?.daily || null;
  const plano = planoEfetivo(cfg, mensal?.limit);

  const ano = agora.getUTCFullYear();
  const mes = agora.getUTCMonth();
  const diasMes = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const decorrido = Math.max(0.5, (agora - Date.UTC(ano, mes, 1)) / 864e5);

  const usado = n(mensal?.used);
  const limite = mensal?.limit != null ? n(mensal.limit) : plano?.limite || 0;
  const pct = limite ? Math.round((usado / limite) * 100) : 0;
  const projecao = Math.round((usado / decorrido) * diasMes);
  const pctProjecao = limite ? Math.round((projecao / limite) * 100) : 0;

  const extra = (qtd) => (plano?.excedente && qtd > limite ? Math.ceil((qtd - limite) / 1000) * plano.excedente : 0);
  const usdAgora = plano ? plano.usd + extra(usado) : null;
  const usdPrevisto = plano ? plano.usd + extra(projecao) : null;
  const dolar = n(cfg.dolar);
  const brl = (usd) => (usd == null || !dolar ? null : usd * dolar);

  const enviadosResend = mensal?.sent != null ? n(mensal.sent) : null;
  const enviadosLog = d?.log?.enviados_mes;
  const semRegistro = enviadosResend != null && enviadosLog != null ? Math.max(0, enviadosResend - n(enviadosLog)) : null;

  return {
    plano,
    // Escolheu um plano cujo limite não bate com o que o Resend informa: vale o do Resend.
    planoDivergente: Boolean(plano && mensal?.limit != null && plano.limite !== n(mensal.limit)),
    usado,
    recebidos: n(mensal?.received),
    limite,
    pct,
    projecao,
    pctProjecao,
    diario: diario?.limit ? { usado: n(diario.used), limite: n(diario.limit), pct: Math.round((n(diario.used) / n(diario.limit)) * 100) } : null,
    usdAgora,
    usdPrevisto,
    brlAgora: brl(usdAgora),
    brlPrevisto: brl(usdPrevisto),
    porMilBrl: projecao > 0 && brl(usdPrevisto) != null ? (brl(usdPrevisto) / projecao) * 1000 : null,
    porMilUsd: projecao > 0 && usdPrevisto != null ? (usdPrevisto / projecao) * 1000 : null,
    enviadosResend,
    enviadosLog: enviadosLog ?? null,
    semRegistro,
    diasRestantes: Math.max(0, Math.ceil(diasMes - decorrido)),
    // Free não cobra a mais: passou do limite, o e-mail para de sair.
    bloqueia: plano?.id === 'free',
  };
}

/** Avisa no sino uma vez por mês ao passar de 80% e de 100% da cota. */
export function avisarCotaResend(c, cfg, agora = new Date()) {
  const chave = `${agora.getUTCFullYear()}-${String(agora.getUTCMonth() + 1).padStart(2, '0')}`;
  const nivel = c.pct >= 100 ? 100 : c.pct >= 80 ? 80 : 0;
  if (!nivel || (cfg.avisos?.[chave] || 0) >= nivel) return;
  store.notificar({
    titulo: nivel === 100 ? 'Cota do Resend esgotada' : 'Resend passou de 80% da cota do mês',
    detalhe: c.bloqueia
      ? `${c.usado.toLocaleString('pt-BR')} de ${c.limite.toLocaleString('pt-BR')} e-mails. No plano Free os e-mails do OrcaOne param de sair.`
      : `${c.usado.toLocaleString('pt-BR')} de ${c.limite.toLocaleString('pt-BR')} e-mails. Acima do limite o Resend cobra por 1.000 extras.`,
    categoria: 'Sistema',
    prioridade: 'alta',
    rota: 'orcaone-emails',
  });
  salvarConfigResend({ avisos: { ...(cfg.avisos || {}), [chave]: nivel } });
}
