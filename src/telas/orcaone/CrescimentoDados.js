import { rpcOO, tabelaOO, erroOO } from '../../integracoes/orcaoneAdmin.js';

/* =========================================================
   CRESCIMENTO E E-MAILS DO ORCAONE — leitura ao vivo
   =========================================================
   Só números agregados (contagens, taxas, somas). Nada de dado
   pessoal de assinante passa por aqui, e nada vai para o store
   do AstraBytes: o cache é o de useConsultaOO, em memória.

   Cada pedaço é lido por conta própria: se uma função não
   existe no banco ou a conta não tem a área, só aquele bloco
   mostra o aviso — o resto da tela continua de pé.
   ========================================================= */

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const DIA = 864e5;
const isoDias = (n) => new Date(Date.now() - n * DIA).toISOString();

/** Roda um pedaço e devolve { ok, v } ou { ok:false, erro }. */
async function parte(area, fn) {
  try { return { ok: true, v: await fn() }; } catch (e) { return { ok: false, erro: erroOO(e, area).message }; }
}

/** Supabase query builder → valor ou erro. */
async function ler(consulta) {
  const { data, error, count } = await consulta;
  if (error) throw error;
  return { data, count };
}

const linha1 = (d) => (Array.isArray(d) ? d[0] : d) || null;

function resumoGeral(r) {
  if (!r) return null;
  return {
    assinantes: num(r.total_users),
    ativos30: num(r.active_users_30d),
    orcMes: num(r.quotes_this_month),
    orcMesPassado: num(r.quotes_last_month),
    aprovadosMes: num(r.approved_quotes_this_month),
    taxaAprovacao: num(r.conversion_rate),
    novosMes: num(r.new_users_this_month),
    novosMesPassado: num(r.new_users_last_month),
    clientes: num(r.total_clients),
    orcTotal: num(r.total_quotes),
  };
}

/** Contas novas e orçamentos criados nas últimas 8 semanas (só contagem). */
async function semanas() {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const fim = new Date(hoje.getTime() + DIA);
  const faixas = Array.from({ length: 8 }, (_, i) => {
    const ate = new Date(fim.getTime() - (7 - i) * 7 * DIA);
    const de = new Date(ate.getTime() - 7 * DIA);
    return { de, ate };
  });
  const contar = (tabela, { de, ate }) => {
    let q = tabelaOO(tabela).select('id', { count: 'exact', head: true }).gte('created_at', de.toISOString()).lt('created_at', ate.toISOString());
    if (tabela === 'quotes') q = q.is('deleted_at', null);
    return ler(q).then((r) => r.count || 0);
  };
  const [contas, orcs] = await Promise.all([
    Promise.all(faixas.map((f) => contar('profiles', f))),
    Promise.all(faixas.map((f) => contar('quotes', f))),
  ]);
  return faixas.map((f, i) => ({
    rotulo: f.de.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
    contas: contas[i],
    orcamentos: orcs[i],
  }));
}

/** Coortes mensais: soma os modos de uso (orçamento, agenda, loja) num número só por mês de entrada. */
async function coortes() {
  const desde = new Date(); desde.setDate(1); desde.setMonth(desde.getMonth() - 6);
  const { data } = await ler(
    tabelaOO('cohort_retention_monthly')
      .select('cohort_month,primary_mode,month_number,users_in_cohort,active_users')
      .gte('cohort_month', desde.toISOString().slice(0, 10))
      .lte('month_number', 6)
      .limit(1000),
  );
  const porMes = new Map();
  (data || []).forEach((r) => {
    const k = String(r.cohort_month).slice(0, 7);
    if (!porMes.has(k)) porMes.set(k, { mes: k, tamanho: 0, modos: new Set(), ativos: {} });
    const c = porMes.get(k);
    if (!c.modos.has(r.primary_mode)) { c.modos.add(r.primary_mode); c.tamanho += num(r.users_in_cohort); }
    const m = num(r.month_number);
    c.ativos[m] = (c.ativos[m] || 0) + num(r.active_users);
  });
  const agora = new Date();
  const mesesDesde = (k) => (agora.getFullYear() - Number(k.slice(0, 4))) * 12 + agora.getMonth() - (Number(k.slice(5, 7)) - 1);
  return [...porMes.values()]
    .sort((a, b) => b.mes.localeCompare(a.mes))
    .map((c) => {
      const passados = mesesDesde(c.mes);
      const taxa = (m) => (m > passados || !c.tamanho ? null : Math.round((100 * (c.ativos[m] || 0)) / c.tamanho));
      return { id: c.mes, mes: c.mes, tamanho: c.tamanho, m0: taxa(0), m1: taxa(1), m2: taxa(2), m3: taxa(3), m6: taxa(6) };
    });
}

/** Alertas de risco de cancelamento dos últimos 90 dias — só o placar (cada um já é tarefa). */
async function placarRisco() {
  const { data } = await ler(tabelaOO('churn_alerts').select('status').gte('detected_at', isoDias(90)).limit(1000));
  const t = { total: 0, abertos: 0, recuperados: 0, encerrados: 0 };
  (data || []).forEach((a) => {
    t.total += 1;
    if (a.status === 'recovered') t.recuperados += 1;
    else if (['open', 'email_sent'].includes(a.status)) t.abertos += 1;
    else t.encerrados += 1;
  });
  return t;
}

/** Tudo que não depende do período escolhido. */
export async function carregarCrescimentoBase() {
  const A = 'crescimento';
  const [geral, retencao, base, ramos, gmv, serie, coorte, risco] = await Promise.all([
    parte('super admin', () => rpcOO('get_admin_dashboard_stats', {}, 'super admin').then(resumoGeral)),
    parte(A, () => rpcOO('admin_retention_stats', {}, A).then(linha1).then((r) => r && {
      ativos7: num(r.ativos_7d), ativos30: num(r.ativos_30d), total: num(r.total_contas), umaVez: num(r.usou_uma_vez_so), nunca: num(r.nunca_usou),
    })),
    parte(A, () => rpcOO('admin_base_health', {}, A).then(linha1).then((r) => r && {
      total: num(r.total_contas), novas7: num(r.novas_7d), novas30: num(r.novas_30d), cadastro: num(r.onboarding_ok), logo: num(r.com_logo), catalogo: num(r.com_catalogo),
    })),
    parte(A, () => rpcOO('admin_industry_breakdown', {}, A).then((d) => (d || []).map((r) => ({ id: String(r.profissao), ramo: String(r.profissao), contas: num(r.contas), ativos: num(r.ativos_30d) })))),
    parte(A, () => rpcOO('get_admin_gmv_resumo', {}, A).then((r) => r && {
      contas: num(r.contas), pagantes: num(r.pagantes), total: num(r.gmv_total), porPagante: num(r.gmv_medio_por_pagante), taxa: num(r.taxa_pagantes),
    })),
    parte(A, semanas),
    parte(A, coortes),
    parte(A, placarRisco),
  ]);
  const partes = { geral, retencao, base, ramos, gmv, serie, coorte, risco };
  const todas = Object.values(partes);
  if (todas.every((p) => !p.ok)) throw new Error(geral.erro || retencao.erro);
  return partes;
}

/** Funil e volume de negócio de um período (7, 30 ou 90 dias). */
export async function carregarCrescimentoPeriodo(dias) {
  const A = 'crescimento';
  const [funil, volume] = await Promise.all([
    parte(A, () => rpcOO('admin_activation_funnel', { p_days: dias }, A).then((d) => (d || [])
      .map((r) => ({ rotulo: String(r.etapa), ordem: num(r.ordem), valor: num(r.total) }))
      .sort((a, b) => a.ordem - b.ordem))),
    parte(A, () => rpcOO('admin_business_volume', { p_days: dias }, A).then(linha1).then((r) => r && {
      criados: num(r.criados), enviados: num(r.enviados), aprovados: num(r.aprovados), recusados: num(r.recusados), pagos: num(r.pagos),
      valorAprovado: num(r.valor_aprovado), valorPago: num(r.valor_pago), taxa: num(r.taxa_conversao),
    })),
  ]);
  return { funil, volume };
}

/* ---------------- E-mails ---------------- */

/** Resumo de entrega + endereços bloqueados (área manutenção). */
export async function carregarEmailsResumo() {
  const A = 'manutencao';
  const [saude, bloqueados] = await Promise.all([
    rpcOO('get_admin_email_health', {}, A),
    parte(A, () => rpcOO('get_admin_email_suppressed', { p_limit: 200 }, A)),
  ]);
  const s = saude || {};
  return {
    enviados24: num(s.enviados_24h),
    falhas24: num(s.falhados_24h),
    dlq24: num(s.dlq_24h),
    suprimidos24: num(s.suprimidos_24h),
    enviados7: num(s.enviados_7d),
    falhas7: num(s.falhados_7d),
    dlqTotal: num(s.dlq_total),
    ultimoOk: s.ultimo_envio_ok || null,
    totalBloqueados: num(s.total_suprimidos),
    bloqueados: bloqueados.ok ? (bloqueados.v || []) : [],
    erroBloqueados: bloqueados.ok ? '' : bloqueados.erro,
  };
}

/** Últimos envios (até 200), com filtro de situação feito no banco. */
export async function carregarEmailsLog(status) {
  const d = await rpcOO('get_admin_email_log', { p_status: status || null, p_limit: 200 }, 'manutencao');
  return d || [];
}
