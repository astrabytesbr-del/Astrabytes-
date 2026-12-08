import { rpcOO, tabelaOO, reais, nomePlano } from '../../integracoes/orcaoneAdmin.js';
import { fichasDe, situacaoDaLinha, ehPro, suspensa, testeAtivo, diasAte, CONFERIR_TESTE, DIAS_SEM_USO, rotuloAcao, rotuloEntidade } from '../orcaone/assinantesDados.js';
import { carregarCrescimentoBase, carregarCrescimentoPeriodo, carregarEmailsLog } from '../orcaone/CrescimentoDados.js';
import {
  carregarRegistro, carregarSaudeAuditoria, carregarAcessos, resumoRegistro, refCurto, nomeCampo,
  ACAO_ADMIN, ACAO_ORCAMENTO, ENTIDADE_ADMIN, QUEM_FEZ,
} from '../orcaone/SegurancaDados.js';
import { carregarReceita, carregarLgpd, carregarAvisos, calcularNps, prazoLgpd, PRAZO_LGPD_DIAS } from '../../integracoes/orcaoneNegocio.js';
import { duracaoLegivel } from './relatoriosCentral.js';
import { carregarEconomia, carregarUso, calcularEconomia, montarUso, nomeDoPlano, PERIODOS_ECONOMIA } from '../orcaone/economiaDados.js';
import {
  DIA, num, inteiro, pct, quando, dia, simNao, noPeriodo, comPeriodo, lerTabela, diasDoPeriodo, nomesDasContas,
  listaDeContas, opcoesDeAssinante, mascararIp, navegador, curto, media, comContexto, ctxDe,
} from './relatoriosOrcaoneLeitura.js';
import { qtd } from '../../dados/texto.js';

/* =========================================================
   RELATÓRIOS AO VIVO DO ORCAONE (Central de relatórios)
   =========================================================
   Cada relatório lê o OrcaOne na hora (carregar → Promise),
   pelas mesmas RPCs/tabelas que as telas da casa OrcaOne usam
   — e com as mesmas permissões: sem a área, a prévia mostra a
   frase do erroOO ("Sua conta do OrcaOne não tem acesso…").

   Período: quando a RPC/tabela aceita datas, o recorte vai ao
   servidor; senão, filtra-se aqui (noPeriodo). Nada é gravado
   no store do AstraBytes.

   LGPD: nome de cliente final nunca aparece. Eventos de
   orçamento/cliente/pagamento citam o registro pelo código
   curto (O-A1B2), e o `summary` livre dessas entidades é
   ignorado mesmo quando o servidor o devolve.
   ========================================================= */

const S = (nome) => `OrcaOne · ${nome}`;
const nomeConta = (l) => l.business_name || l.user_business_name || 'Sem nome';
const situacaoTexto = (l, ficha) => situacaoDaLinha(l, ficha)[0];
const diasDesde = (iso) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / DIA) : null);

/* Rótulos que só os relatórios usam. */
const SITUACAO_ASSINATURA = {
  active: 'Ativa', trialing: 'Em teste', past_due: 'Atrasada', unpaid: 'Não paga', incomplete: 'Pagamento não concluído',
  incomplete_expired: 'Pagamento expirou', canceled: 'Cancelada', suspended: 'Suspensa', inactive: 'Sem assinatura',
};
const situacaoAssinatura = (s) => SITUACAO_ASSINATURA[s] || s || '—';
const CHAMADO_SITUACAO = { open: 'Aberto', in_progress: 'Em atendimento', waiting: 'Esperando o assinante', resolved: 'Resolvido', closed: 'Fechado' };
const CHAMADO_PRIORIDADE = { urgent: 'Urgente', high: 'Alta', medium: 'Média', low: 'Baixa' };
const CHAMADO_CATEGORIA = { technical: 'Problema técnico', billing: 'Cobrança e plano', bug: 'Erro no sistema', feature_request: 'Sugestão', other: 'Outro assunto' };
const resolvido = (t) => ['resolved', 'closed'].includes(t.status);
const EMAIL_SITUACAO = {
  sent: 'Enviado', pending: 'Na fila', failed: 'Falhou', bounced: 'Devolvido', complained: 'Marcado como spam',
  rate_limited: 'Barrado por limite', suppressed: 'Bloqueado', dlq: 'Desistiu de enviar',
};
const EMAIL_FALHA = ['failed', 'bounced', 'complained', 'dlq'];
const MOTIVO_BLOQUEIO = { unsubscribe: 'Pediu para não receber', bounce: 'Endereço devolveu', complaint: 'Marcou como spam' };
const tipoEmail = (t) => (t ? String(t).replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : 'E-mail');
const RISCO_SITUACAO = { open: 'Aberto', email_sent: 'E-mail enviado', recovered: 'Recuperado', resolved: 'Encerrado', ignored: 'Ignorado' };
const LGPD_SITUACAO = { pending: 'Pendente', processing: 'Em andamento', completed: 'Concluído', failed: 'Falhou', rejected: 'Recusado', cancelled: 'Cancelado' };
const GRAVIDADE = { critical: 'Crítica', warning: 'Atenção', info: 'Informativa', high: 'Alta', medium: 'Média', low: 'Baixa' };
const TESTE_SITUACAO = { success: 'Passou', failed: 'Falhou', timeout: 'Estourou o tempo', running: 'Rodando' };
const CICLO = { month: 'Mensal', year: 'Anual', week: 'Semanal' };
const MOTIVO_FATURA = {
  subscription_create: 'Primeira cobrança', subscription_cycle: 'Renovação', subscription_update: 'Troca de plano', manual: 'Manual',
};
const ORIGEM = { app: 'App', link: 'Link público', trigger: 'Banco de dados', webhook: 'Integração', admin: 'Painel admin', edge: 'Servidor', cron: 'Rotina automática' };
/* Entidades cujo texto livre embute nome de cliente final (CLAUDE.md do OrcaOne). */
const ENTIDADES_COM_CLIENTE = ['quote', 'client', 'payment', 'receipt', 'order', 'appointment'];
const PREFIXO_REF = { quote: 'O', client: 'C', payment: 'P', receipt: 'R', order: 'D', appointment: 'A' };

function acaoLegivel(acao) {
  if (ACAO_ORCAMENTO[acao]) return ACAO_ORCAMENTO[acao][0];
  const verbo = String(acao || '').split('.').pop();
  return rotuloAcao(verbo);
}

/* =========================================================
   ASSINANTES E CONTAS
   ========================================================= */

async function contasCriadas({ ini, fim }) {
  const { contas, recorte } = await listaDeContas({ de: ini, ate: fim, limite: 3000 });
  return comContexto(contas.map((l) => ({ ...l })), { recorte });
}

/** Janela das contas mais novas + ficha das grátis mais novas (para saber quem está em teste). */
async function contasComSituacao() {
  const { contas, total, recorte } = await listaDeContas({ limite: 2000 });
  const gratis = contas.filter((l) => !ehPro(l.plan_type) && !suspensa(l.subscription_status));
  const conferir = gratis.slice(0, CONFERIR_TESTE);
  const fichas = await fichasDe(conferir.map((l) => l.user_id));
  const avisoTeste = gratis.length > CONFERIR_TESTE ? `Teste grátis conferido nas ${CONFERIR_TESTE} contas grátis mais novas (a lista do OrcaOne não traz o fim do teste).` : '';
  return { contas, fichas, total, recorte: [recorte, avisoTeste].filter(Boolean).join(' ') };
}

function grupoDaSituacao(l, ficha) {
  if (suspensa(l.subscription_status, ficha?.subscription)) return 'suspenso';
  if (ehPro(l.plan_type)) return 'pagante';
  if (ficha && testeAtivo(ficha.trial_ends_at)) return 'teste';
  return 'gratis';
}

async function assinantesPorSituacao({ extra }) {
  const { contas, fichas, total, recorte } = await contasComSituacao();
  const linhas = contas.map((l) => ({ ...l, _grupo: grupoDaSituacao(l, fichas[l.user_id]), _situacao: situacaoTexto(l, fichas[l.user_id]), _fimTeste: fichas[l.user_id]?.trial_ends_at || null }));
  const cont = { pagante: 0, teste: 0, gratis: 0, suspenso: 0 };
  linhas.forEach((l) => { cont[l._grupo] += 1; });
  const filtradas = extra ? linhas.filter((l) => l._grupo === extra) : linhas;
  return comContexto(filtradas, { total, cont, recorte });
}

async function testesQueAcabam({ ini, fim }) {
  const { contas, fichas, recorte } = await contasComSituacao();
  const linhas = contas
    .map((l) => ({ ...l, _fimTeste: fichas[l.user_id]?.trial_ends_at || null }))
    .filter((l) => l._fimTeste && !ehPro(l.plan_type) && noPeriodo(l._fimTeste, ini, fim))
    .sort((a, b) => String(a._fimTeste).localeCompare(String(b._fimTeste)));
  return comContexto(linhas, { recorte });
}

async function contasSemUso() {
  const { contas, total, recorte } = await listaDeContas({ limite: 2000 });
  const limite = Date.now() - DIAS_SEM_USO * DIA;
  const linhas = contas
    .filter((l) => !suspensa(l.subscription_status) && (!l.last_activity_at || new Date(l.last_activity_at).getTime() < limite))
    .map((l) => ({ ...l }))
    .sort((a, b) => String(a.last_activity_at || '').localeCompare(String(b.last_activity_at || '')));
  return comContexto(linhas, { total, lidas: contas.length, recorte });
}

async function quemEstaAtivo({ ini, fim }) {
  const { contas, total, recorte } = await listaDeContas({ limite: 2000 });
  const linhas = contas.filter((l) => noPeriodo(l.last_activity_at, ini, fim)).map((l) => ({ ...l }))
    .sort((a, b) => String(b.last_activity_at).localeCompare(String(a.last_activity_at)));
  return comContexto(linhas, { total, recorte });
}

async function alertasDeRisco({ ini, fim }) {
  const dados = await lerTabela(comPeriodo(
    tabelaOO('churn_alerts').select('id, user_id, detected_at, inactive_days, plan_type, status, email_sent_at, recovered_at, notes'),
    'detected_at', ini, fim,
  ).order('detected_at', { ascending: false }).limit(1000), 'crescimento');
  const nome = await nomesDasContas(dados.map((a) => a.user_id));
  return dados.filter((a) => noPeriodo(a.detected_at, ini, fim)).map((a) => ({ ...a, _conta: nome(a.user_id) }));
}

/* =========================================================
   DINHEIRO
   ========================================================= */

async function assinaturas({ extra }) {
  const lista = (await rpcOO('get_admin_subscriptions', { p_limit: 2000, p_offset: 0, p_plan_filter: null, p_status_filter: extra || null }, 'super admin')) || [];
  return lista.slice().sort((a, b) => String(a.current_period_end || '').localeCompare(String(b.current_period_end || '')));
}

async function cancelamentos({ ini, fim }) {
  const dados = await lerTabela(comPeriodo(
    tabelaOO('subscription_events').select('id, user_id, event_type, from_status, to_status, from_plan, to_plan, cancel_at_period_end, occurred_at'),
    'occurred_at', ini, fim,
  ).order('occurred_at', { ascending: false }).limit(2000), 'financeiro');
  const eventos = dados.filter((e) => noPeriodo(e.occurred_at, ini, fim)
    && (e.event_type === 'canceled' || e.to_status === 'canceled' || (e.cancel_at_period_end === true && e.event_type === 'updated')));
  const nome = await nomesDasContas(eventos.map((e) => e.user_id));
  return eventos.map((e) => ({ ...e, _conta: nome(e.user_id) }));
}

async function faturas({ ini, fim }, status) {
  const campo = status === 'paid' ? 'paid_at' : 'created_at';
  const dados = await lerTabela(comPeriodo(
    tabelaOO('saas_invoices').select('id, user_id, stripe_invoice_id, plan_type, billing_reason, status, amount_paid_cents, amount_due_cents, interval, interval_count, period_end, paid_at, created_at').eq('status', status),
    campo, ini, fim,
  ).order(campo, { ascending: false }).limit(3000), 'financeiro');
  const lista = dados.filter((f) => f.status === status && noPeriodo(f[campo], ini, fim));
  const nome = await nomesDasContas(lista.map((f) => f.user_id));
  return lista.map((f) => ({ ...f, _conta: nome(f.user_id) }));
}

async function receitaPorMes({ ini, fim }) {
  const r = await carregarReceita();
  const mesDentro = (m) => {
    const [a, mm] = m.split('-').map(Number);
    const inicio = new Date(a, mm - 1, 1); const final = new Date(a, mm, 0, 23, 59, 59);
    return (!ini || final >= ini) && (!fim || inicio <= fim);
  };
  const linhas = r.serie.filter((s) => mesDentro(s.mes)).slice().reverse().map((s) => ({ ...s }));
  return comContexto(linhas, { r });
}

async function gmv() {
  const [lista, resumo] = await Promise.all([
    lerTabela(tabelaOO('user_ltv_base').select('user_id, business_name, email, current_plan, total_revenue, transaction_count, days_active, customer_segment, status')
      .order('total_revenue', { ascending: false }).limit(500), 'financeiro'),
    rpcOO('get_admin_gmv_resumo', {}, 'financeiro').catch(() => null),
  ]);
  return comContexto(lista.filter((l) => num(l.total_revenue) > 0).map((l) => ({ ...l })), { resumo });
}

/* =========================================================
   SUPORTE
   ========================================================= */

/** Chamados (até 1000, mais urgentes primeiro) + mensagens, para medir os tempos. */
async function chamadosComTempos() {
  const tickets = (await rpcOO('get_admin_support_tickets', { p_limit: 1000, p_offset: 0 }, 'suporte')) || [];
  const ids = tickets.map((t) => t.id);
  const mensagens = [];
  for (let i = 0; i < ids.length; i += 150) {
    // eslint-disable-next-line no-await-in-loop
    const parte = await lerTabela(tabelaOO('support_messages').select('ticket_id, sender_type, created_at').in('ticket_id', ids.slice(i, i + 150))
      .order('created_at', { ascending: true }).limit(5000), 'suporte');
    mensagens.push(...parte);
  }
  const primeira = new Map();
  mensagens.forEach((m) => {
    if (m.sender_type !== 'admin' || !ids.includes(m.ticket_id)) return;
    const atual = primeira.get(m.ticket_id);
    if (!atual || m.created_at < atual) primeira.set(m.ticket_id, m.created_at);
  });
  return tickets.map((t) => {
    const resp = primeira.get(t.id) || null;
    const ms = (a, b) => (a && b ? Math.max(0, new Date(b).getTime() - new Date(a).getTime()) : null);
    return { ...t, _primeiraResposta: resp, _msResposta: ms(t.created_at, resp), _msResolver: t.resolved_at ? ms(t.created_at, t.resolved_at) : null };
  });
}

async function chamadosAbertos({ ini, fim }) {
  return (await chamadosComTempos()).filter((t) => noPeriodo(t.created_at, ini, fim))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}
async function chamadosResolvidos({ ini, fim }) {
  return (await chamadosComTempos()).filter((t) => t.resolved_at && noPeriodo(t.resolved_at, ini, fim))
    .sort((a, b) => String(b.resolved_at).localeCompare(String(a.resolved_at)));
}
async function chamadosAgrupados({ ini, fim }) {
  const lista = (await chamadosComTempos()).filter((t) => noPeriodo(t.created_at, ini, fim));
  const grupos = [
    ['Categoria', (t) => CHAMADO_CATEGORIA[t.category] || t.category || 'Sem categoria'],
    ['Prioridade', (t) => CHAMADO_PRIORIDADE[t.priority] || t.priority || '—'],
    ['Situação', (t) => CHAMADO_SITUACAO[t.status] || t.status || '—'],
  ];
  const linhas = [];
  grupos.forEach(([grupo, chave]) => {
    const m = new Map();
    lista.forEach((t) => { const k = chave(t); if (!m.has(k)) m.set(k, []); m.get(k).push(t); });
    [...m.entries()].sort((a, b) => b[1].length - a[1].length).forEach(([valor, ts]) => linhas.push({
      grupo, valor, total: ts.length, resolvidos: ts.filter(resolvido).length,
      resposta: media(ts.map((t) => t._msResposta)), resolver: media(ts.map((t) => t._msResolver)),
    }));
  });
  return comContexto(linhas, { lista });
}

async function mensagensDeSuporte({ ini, fim }) {
  const tickets = (await rpcOO('get_admin_support_tickets', { p_limit: 1000, p_offset: 0 }, 'suporte')) || [];
  const porId = new Map(tickets.map((t) => [t.id, t]));
  const msgs = await lerTabela(comPeriodo(
    tabelaOO('support_messages').select('id, ticket_id, sender_type, message, created_at'), 'created_at', ini, fim,
  ).order('created_at', { ascending: false }).limit(3000), 'suporte');
  return msgs.filter((m) => noPeriodo(m.created_at, ini, fim)).map((m) => ({ ...m, _ticket: porId.get(m.ticket_id) || null }));
}

/* =========================================================
   USO E ATIVIDADE
   ========================================================= */

/** Linha do tempo de UM assinante. Auditoria completa (área conformidade) ou, sem ela, as atividades (área suporte). */
async function atividadeDoAssinante({ ini, fim, extra }) {
  if (!extra) throw new Error('Escolha o assinante.');
  let fonte = 'auditoria';
  let eventos;
  try {
    eventos = (await rpcOO('admin_user_audit_filtered', {
      p_user_id: extra, p_area: null, p_action_kind: null, p_actor: null,
      p_from: ini ? ini.toISOString() : null, p_to: fim ? fim.toISOString() : null, p_limit: 2000,
    }, 'conformidade')) || [];
    // "Quem auditou quem": abrir a linha do tempo de alguém fica registrado no OrcaOne (como no painel de lá).
    rpcOO('log_admin_audit_access', { p_target_user: extra, p_reason: 'relatório de atividade do assinante (AstraBytes)' }, 'conformidade').catch(() => {});
  } catch (e) {
    if (!/não tem acesso|não tem permissão|não existe/i.test(e.message)) throw e;
    fonte = 'atividades';
    eventos = (await rpcOO('get_user_activities', {
      p_limit: 2000, p_offset: 0, p_user_id: extra, p_email_search: null, p_entity: null, p_action: null, p_status: null,
      p_date_from: ini ? ini.toISOString() : null, p_date_to: fim ? fim.toISOString() : null,
    }, 'suporte')) || [];
  }
  const linhas = eventos.filter((a) => noPeriodo(a.created_at, ini, fim)).map((a) => {
    const entidade = a.entity || String(a.action || '').split('.')[0];
    const comCliente = ENTIDADES_COM_CLIENTE.includes(entidade);
    const ref = a.entity_id ? refCurto(a.entity_id, PREFIXO_REF[entidade] || 'R') : '';
    // LGPD: summary livre de entidade com cliente final nunca aparece; vale o código curto.
    const detalhe = comCliente ? ref : (a.summary ? curto(a.summary, 90) : ref);
    return {
      id: a.id, created_at: a.created_at, _ator: QUEM_FEZ[a.actor_type] || (fonte === 'atividades' ? 'Assinante' : a.actor_type || '—'),
      _area: rotuloEntidade(entidade), _acao: acaoLegivel(a.action), _detalhe: detalhe || '—',
      _campos: Array.isArray(a.changed_fields) && a.changed_fields.length ? a.changed_fields.map(nomeCampo).join(', ') : '—',
      _origem: ORIGEM[a.source] || a.source || '—', _situacao: a.status === 'error' ? `Erro${a.error_message ? `: ${curto(a.error_message, 40)}` : ''}` : 'OK',
      _ip: mascararIp(a.ip_address), actor_type: a.actor_type || 'user',
    };
  });
  return comContexto(linhas, { fonte });
}

async function funilDeAtivacao({ ini }) {
  const dias = diasDoPeriodo(ini);
  const { funil } = await carregarCrescimentoPeriodo(dias);
  if (!funil.ok) throw new Error(funil.erro);
  const inicio = funil.v[0]?.valor || 0;
  const linhas = funil.v.map((e, i) => ({
    etapa: e.rotulo, total: e.valor,
    doInicio: inicio ? (100 * e.valor) / inicio : 0,
    daAnterior: i === 0 ? 100 : (funil.v[i - 1].valor ? (100 * e.valor) / funil.v[i - 1].valor : 0),
  }));
  return comContexto(linhas, { dias });
}

async function volumeDeNegocio({ ini }) {
  const dias = diasDoPeriodo(ini);
  const { volume } = await carregarCrescimentoPeriodo(dias);
  if (!volume.ok) throw new Error(volume.erro);
  const v = volume.v || {};
  const linhas = [
    { indicador: 'Orçamentos criados', valor: inteiro(v.criados) },
    { indicador: 'Enviados ao cliente', valor: inteiro(v.enviados) },
    { indicador: 'Aprovados', valor: inteiro(v.aprovados) },
    { indicador: 'Recusados', valor: inteiro(v.recusados) },
    { indicador: 'Pagos', valor: inteiro(v.pagos) },
    { indicador: 'Valor aprovado', valor: reais(v.valorAprovado) },
    { indicador: 'Valor recebido', valor: reais(v.valorPago) },
    { indicador: 'Taxa de aprovação', valor: pct(v.taxa) },
  ];
  return comContexto(linhas, { v, dias });
}

/** Parte da leitura base do Crescimento; erro dela vira o erro do relatório. */
async function parteDoCrescimento(nome) {
  const partes = await carregarCrescimentoBase();
  const p = partes[nome];
  if (!p.ok) throw new Error(p.erro);
  return { valor: p.v, partes };
}

async function retencao() {
  const { valor, partes } = await parteDoCrescimento('coorte');
  return comContexto((valor || []).map((c) => ({ ...c })), { ret: partes.retencao.ok ? partes.retencao.v : null });
}

async function usoPorRamo() {
  const { valor } = await parteDoCrescimento('ramos');
  return (valor || []).map((r) => ({ ...r, taxa: r.contas ? (100 * r.ativos) / r.contas : 0 })).sort((a, b) => b.contas - a.contas);
}

async function atividadeDiaria({ ini, fim }) {
  const s = (await rpcOO('get_system_api_stats', {}, 'manutencao')) || {};
  const linhas = (s.daily_activity || []).filter((d) => noPeriodo(`${String(d.date).slice(0, 10)}T12:00:00`, ini, fim))
    .map((d) => ({ dia: String(d.date).slice(0, 10), acoes: num(d.count) })).sort((a, b) => b.dia.localeCompare(a.dia));
  return comContexto(linhas, { s });
}

/* =========================================================
   AUDITORIA E SEGURANÇA
   ========================================================= */

async function acoesDosAdmins({ ini, fim }) {
  const lista = (await carregarRegistro(null)) || [];
  // get_admin_audit_logs não filtra data: pede mais e recorta aqui.
  const mais = lista.length >= 200 ? ((await rpcOO('get_admin_audit_logs', { p_limit: 2000, p_offset: 0, p_entity_type: null }, 'manutencao')) || lista) : lista;
  return mais.filter((l) => noPeriodo(l.created_at, ini, fim)).map((l) => ({ ...l }));
}

async function acessosAAuditoria({ ini, fim }) {
  const lista = (await carregarAcessos()) || [];
  const mais = lista.length >= 200 ? ((await rpcOO('admin_access_history', { p_limit: 1000 }, 'conformidade')) || lista) : lista;
  return mais.filter((l) => noPeriodo(l.created_at, ini, fim)).map((l) => ({ ...l }));
}

async function saudeDaAuditoria() {
  const r = await carregarSaudeAuditoria();
  const linhas = [];
  (r.saude?.areas || []).forEach((a) => linhas.push({
    tipo: 'Conferência', item: a.area,
    situacao: a.ativa === false ? 'Ainda não ativa' : a.ok ? 'Batendo' : 'Faltam eventos',
    detalhe: `${inteiro(a.fato)} ${qtd(inteiro(a.fato), 'registro', 'registros')} × ${inteiro(a.evento)} ${qtd(inteiro(a.evento), 'evento', 'eventos')} em ${r.saude.dias || 7} dias — ${a.detalhe || ''}`.trim(),
    quando: a.ultimo || r.saude.ultimo_evento || null, _ok: a.ativa === false || a.ok,
  }));
  if (r.erroSaude) linhas.push({ tipo: 'Conferência', item: 'Auditoria × fatos', situacao: 'Sem acesso', detalhe: r.erroSaude, quando: null, _ok: false });
  (r.jobs || []).forEach((j) => linhas.push({
    tipo: 'Rotina de retenção', item: j.jobname,
    situacao: !j.active ? 'Desligada' : j.ultimo_status === 'succeeded' ? 'Rodou bem' : j.ultimo_status ? 'Falhou' : 'Nunca rodou',
    detalhe: `agenda ${j.schedule}`, quando: j.ultima_execucao, _ok: j.active && j.ultimo_status === 'succeeded',
  }));
  if (r.erroJobs) linhas.push({ tipo: 'Rotina de retenção', item: 'Rotinas', situacao: 'Sem acesso', detalhe: r.erroJobs, quando: null, _ok: false });
  return comContexto(linhas, { ultimo: r.saude?.ultimo_evento || null });
}

async function tentativasDeLogin({ ini, fim }) {
  const dados = await lerTabela(comPeriodo(
    tabelaOO('login_attempts').select('id, email, ip, success, user_agent, created_at'), 'created_at', ini, fim,
  ).order('created_at', { ascending: false }).limit(3000), 'super admin');
  return dados.filter((l) => noPeriodo(l.created_at, ini, fim)).map((l) => ({ ...l }));
}

async function sessoesDeImpersonacao({ ini, fim }) {
  const dados = await lerTabela(comPeriodo(
    tabelaOO('impersonation_sessions').select('id, admin_id, target_user_id, reason, started_at, expires_at, ended_at, actions_log'), 'started_at', ini, fim,
  ).order('started_at', { ascending: false }).limit(1000), 'super admin');
  const lista = dados.filter((s) => noPeriodo(s.started_at, ini, fim));
  const nome = await nomesDasContas(lista.flatMap((s) => [s.admin_id, s.target_user_id]));
  return lista.map((s) => {
    const fimReal = s.ended_at || (new Date(s.expires_at) < new Date() ? s.expires_at : null);
    return { ...s, _admin: nome(s.admin_id), _alvo: nome(s.target_user_id), _ms: fimReal ? new Date(fimReal) - new Date(s.started_at) : Date.now() - new Date(s.started_at), _aberta: !fimReal, _acoes: Array.isArray(s.actions_log) ? s.actions_log.length : 0 };
  });
}

/* =========================================================
   COMUNICAÇÃO
   ========================================================= */

async function enviosDeEmail({ ini, fim, extra }) {
  const lista = await carregarEmailsLog(extra || null);
  return comContexto(lista.filter((e) => noPeriodo(e.created_at, ini, fim)).map((e) => ({ ...e })), { cheio: lista.length >= 200 });
}

async function enderecosBloqueados({ ini, fim }) {
  const lista = (await rpcOO('get_admin_email_suppressed', { p_limit: 200 }, 'manutencao')) || [];
  return lista.filter((e) => noPeriodo(e.created_at, ini, fim)).map((e) => ({ ...e }));
}

async function avisosNoApp({ ini, fim }) {
  return (await carregarAvisos()).filter((a) => noPeriodo(a.created_at, ini, fim)).map((a) => ({ ...a }));
}

async function respostasNps({ ini, fim }) {
  const dados = await lerTabela(comPeriodo(
    tabelaOO('nps_responses').select('id, user_id, score, comment, created_at'), 'created_at', ini, fim,
  ).order('created_at', { ascending: false }).limit(2000), 'crescimento');
  const lista = dados.filter((r) => noPeriodo(r.created_at, ini, fim));
  const nome = await nomesDasContas(lista.map((r) => r.user_id));
  return comContexto(lista.map((r) => ({ ...r, _conta: nome(r.user_id) })), { nps: calcularNps(lista) });
}

/* =========================================================
   SISTEMA
   ========================================================= */

async function pedidosLgpd({ ini, fim }) {
  const r = await carregarLgpd();
  const lista = [...r.exclusoes, ...r.exportacoes].filter((p) => noPeriodo(p.requested_at, ini, fim))
    .sort((a, b) => String(b.requested_at).localeCompare(String(a.requested_at)));
  const nome = await nomesDasContas(lista.map((p) => p.user_id));
  return lista.map((p) => {
    const aberto = p.tipo === 'exclusao' ? ['pending', 'processing'].includes(p.status) : ['pending', 'failed'].includes(p.status);
    return { ...p, _conta: nome(p.user_id), _aberto: aberto, _prazo: prazoLgpd(p), _atrasado: aberto && prazoLgpd(p) < new Date() };
  });
}

async function incidentes({ ini, fim }) {
  const dados = await lerTabela(comPeriodo(
    tabelaOO('system_incidents').select('id, started_at, ended_at, severity, title, message'), 'started_at', ini, fim,
  ).order('started_at', { ascending: false }).limit(500), 'manutencao');
  return dados.filter((i) => noPeriodo(i.started_at, ini, fim)).map((i) => ({ ...i }));
}

async function testesAutomaticos({ ini, fim }) {
  const dados = await lerTabela(comPeriodo(
    tabelaOO('synthetic_monitoring').select('id, test_name, test_type, status, error_message, total_duration_seconds, duration_vs_baseline_percent, alert_severity, started_at'),
    'started_at', ini, fim,
  ).order('started_at', { ascending: false }).limit(3000), 'manutencao');
  return dados.filter((t) => noPeriodo(t.started_at, ini, fim)).map((t) => ({ ...t }));
}

async function alertasDoMonitoramento({ ini, fim }) {
  const dados = await lerTabela(comPeriodo(
    tabelaOO('synthetic_monitoring_alerts').select('id, alert_type, severity, message, created_at'), 'created_at', ini, fim,
  ).order('created_at', { ascending: false }).limit(2000), 'manutencao');
  return dados.filter((a) => noPeriodo(a.created_at, ini, fim)).map((a) => ({ ...a }));
}

async function recursos() {
  return lerTabela(tabelaOO('feature_flags').select('id, key, name, description, enabled_for_all, enabled_for_admin, created_at, updated_at').order('name'), 'manutencao');
}
const estadoRecurso = (f) => (f.enabled_for_all ? 'Para todos' : f.enabled_for_admin ? 'Só admins (beta)' : 'Desligado');

/* =========================================================
   O CATÁLOGO
   ========================================================= */

const colConta = { rotulo: 'Assinante', valor: '_conta' };

export function relatoriosOrcaone() {
  return [
    /* ---------- Assinantes e contas ---------- */
    {
      chave: 'oo-uso-recursos', setor: S('Uso e atividade'), nome: 'Uso de recursos por plano',
      desc: 'Quantas contas de cada plano usaram cada recurso e quantos registros criaram', arquivo: 'orcaone-uso-por-plano',
      porPeriodo: false,
      extra: { label: 'Olhar quanto tempo para trás?', opcoes: () => PERIODOS_ECONOMIA.map((p) => ({ value: String(p.value), label: p.label })) },
      carregar: async (f) => {
        const u = montarUso(await carregarUso(Number(f.extra) || 30));
        return u.recursos.flatMap((r) => u.planos.map((p) => ({ recurso: r.nome, plano: p, contasPlano: u.contasDo[p], ...r.porPlano[p] })));
      },
      notaPdf: 'Fonte: admin_uso_de_recursos (OrcaOne), só agregados por plano.',
      colunas: [
        { rotulo: 'Recurso', valor: 'recurso' }, { rotulo: 'Plano', valor: (l) => nomeDoPlano(l.plano) }, { rotulo: 'Contas no plano', valor: 'contasPlano' },
        { rotulo: 'Contas que usaram', valor: 'contas' }, { rotulo: '% do plano', valor: (l) => `${l.pct}%` }, { rotulo: 'Registros', valor: 'registros' },
      ],
      resumo: (ls) => [
        { rotulo: 'Recursos em uso', valor: new Set(ls.filter((l) => l.contas).map((l) => l.recurso)).size, dica: 'alguém usou' },
        { rotulo: 'Sem uso', valor: [...new Set(ls.map((l) => l.recurso))].filter((r) => !ls.some((l) => l.recurso === r && l.contas)).length, dica: 'ninguém usou', tom: 'orange' },
      ],
    },
    {
      chave: 'oo-contas-novas', setor: S('Assinantes e contas'), nome: 'Contas criadas no período',
      desc: 'Quem se cadastrou, de que ramo, e se já começou a usar', arquivo: 'orcaone-contas-novas',
      carregar: contasCriadas, notaPdf: 'Fonte: get_admin_users_list (OrcaOne), filtrada por data de criação no servidor.',
      colunas: [
        { rotulo: 'Criada em', valor: (l) => quando(l.created_at) }, { rotulo: 'Negócio', valor: nomeConta }, { rotulo: 'E-mail', valor: 'email' },
        { rotulo: 'Ramo', valor: (l) => l.industry || '—' }, { rotulo: 'Plano', valor: (l) => nomePlano(l.plan_type) },
        { rotulo: 'Situação', valor: (l) => situacaoTexto(l) }, { rotulo: 'Cadastro completo', valor: (l) => simNao(l.onboarding_completed) },
        { rotulo: 'Orçamentos', valor: (l) => inteiro(l.quotes_count) }, { rotulo: 'Clientes', valor: (l) => inteiro(l.clients_count) },
        { rotulo: 'Último orçamento', valor: (l) => dia(l.last_activity_at) },
      ],
      resumo: (ls) => [
        { rotulo: 'Contas novas', valor: ls.length, dica: ctxDe(ls).recorte || 'no período' },
        { rotulo: 'Completaram o cadastro', valor: ls.filter((l) => l.onboarding_completed).length, dica: pct((100 * ls.filter((l) => l.onboarding_completed).length) / ls.length) },
        { rotulo: 'Já fizeram orçamento', valor: ls.filter((l) => num(l.quotes_count) > 0).length, dica: pct((100 * ls.filter((l) => num(l.quotes_count) > 0).length) / ls.length) },
        { rotulo: 'Já pagam', valor: ls.filter((l) => ehPro(l.plan_type)).length, dica: 'plano Pro' },
      ],
    },
    {
      chave: 'oo-assinantes-situacao', setor: S('Assinantes e contas'), nome: 'Assinantes por plano e situação',
      desc: 'Quem paga, quem está em teste, quem é grátis e quem está suspenso', arquivo: 'orcaone-assinantes-situacao',
      porPeriodo: false, carregar: assinantesPorSituacao,
      extra: { label: 'Qual situação?', opcoes: () => [
        { value: 'pagante', label: 'Pagantes' }, { value: 'teste', label: 'Em teste grátis' }, { value: 'gratis', label: 'Grátis' }, { value: 'suspenso', label: 'Suspensos' },
      ] },
      aviso: `A situação "em teste" é conferida nas ${CONFERIR_TESTE} contas grátis mais novas — a lista do OrcaOne não traz o fim do teste.`,
      colunas: [
        { rotulo: 'Negócio', valor: nomeConta }, { rotulo: 'E-mail', valor: 'email' }, { rotulo: 'Plano', valor: (l) => nomePlano(l.plan_type) },
        { rotulo: 'Situação', valor: '_situacao' }, { rotulo: 'Fim do teste', valor: (l) => dia(l._fimTeste) },
        { rotulo: 'Criada em', valor: (l) => dia(l.created_at) }, { rotulo: 'Orçamentos', valor: (l) => inteiro(l.quotes_count) },
        { rotulo: 'Último orçamento', valor: (l) => dia(l.last_activity_at) },
      ],
      resumo: (ls) => { const c = ctxDe(ls).cont || {}; return [
        { rotulo: 'Pagantes', valor: c.pagante ?? 0, dica: `de ${inteiro(ctxDe(ls).total)} contas` },
        { rotulo: 'Em teste', valor: c.teste ?? 0, dica: 'teste grátis ativo' },
        { rotulo: 'Grátis', valor: c.gratis ?? 0, dica: 'sem plano pago' },
        { rotulo: 'Suspensos', valor: c.suspenso ?? 0, dica: 'acesso bloqueado', tom: c.suspenso ? 'coral' : undefined },
      ]; },
    },
    {
      chave: 'oo-testes-acabando', setor: S('Assinantes e contas'), nome: 'Testes grátis que acabam no período',
      desc: 'Quem está para sair do teste — hora de mostrar o valor do Pro', arquivo: 'orcaone-testes-acabando',
      carregar: testesQueAcabam, periodoPadrao: 'Esta semana',
      aviso: `O período aqui é a data em que o teste acaba. Conferido nas ${CONFERIR_TESTE} contas grátis mais novas.`,
      colunas: [
        { rotulo: 'Negócio', valor: nomeConta }, { rotulo: 'E-mail', valor: 'email' }, { rotulo: 'Fim do teste', valor: (l) => quando(l._fimTeste) },
        { rotulo: 'Faltam', valor: (l) => { const d = diasAte(l._fimTeste); return d >= 0 ? `${d} ${qtd(d, 'dia', 'dias')}` : `acabou há ${-d} ${qtd(-d, 'dia', 'dias')}`; } },
        { rotulo: 'Cadastro completo', valor: (l) => simNao(l.onboarding_completed) }, { rotulo: 'Orçamentos', valor: (l) => inteiro(l.quotes_count) },
        { rotulo: 'Último orçamento', valor: (l) => dia(l.last_activity_at) },
      ],
      resumo: (ls) => [
        { rotulo: 'Testes no período', valor: ls.length, dica: 'acabam ou acabaram' },
        { rotulo: 'Ainda em teste', valor: ls.filter((l) => testeAtivo(l._fimTeste)).length, dica: 'dá tempo de converter' },
        { rotulo: 'Sem nenhum orçamento', valor: ls.filter((l) => !num(l.quotes_count)).length, dica: 'não viram o produto', tom: 'orange' },
      ],
    },
    {
      chave: 'oo-contas-sem-uso', setor: S('Assinantes e contas'), nome: `Contas sem uso há ${DIAS_SEM_USO} dias ou mais`,
      desc: 'Quem não cria orçamento há um mês (ou nunca criou)', arquivo: 'orcaone-contas-sem-uso',
      porPeriodo: false, carregar: contasSemUso,
      colunas: [
        { rotulo: 'Negócio', valor: nomeConta }, { rotulo: 'E-mail', valor: 'email' }, { rotulo: 'Plano', valor: (l) => nomePlano(l.plan_type) },
        { rotulo: 'Criada em', valor: (l) => dia(l.created_at) }, { rotulo: 'Último orçamento', valor: (l) => dia(l.last_activity_at) },
        { rotulo: 'Dias sem uso', valor: (l) => (l.last_activity_at ? inteiro(diasDesde(l.last_activity_at)) : 'nunca usou') },
        { rotulo: 'Orçamentos', valor: (l) => inteiro(l.quotes_count) },
      ],
      resumo: (ls) => [
        { rotulo: 'Contas paradas', valor: ls.length, dica: `de ${inteiro(ctxDe(ls).lidas)} lidas` },
        { rotulo: 'Nunca usaram', valor: ls.filter((l) => !l.last_activity_at).length, dica: 'nenhum orçamento' },
        { rotulo: 'Pagantes parados', valor: ls.filter((l) => ehPro(l.plan_type)).length, dica: 'risco de cancelar', tom: ls.some((l) => ehPro(l.plan_type)) ? 'coral' : undefined },
      ],
    },
    {
      chave: 'oo-quem-ativo', setor: S('Uso e atividade'), nome: 'Quem usou o app no período',
      desc: 'Contas que criaram orçamento no período (último orçamento)', arquivo: 'orcaone-contas-ativas',
      carregar: quemEstaAtivo,
      colunas: [
        { rotulo: 'Negócio', valor: nomeConta }, { rotulo: 'E-mail', valor: 'email' }, { rotulo: 'Plano', valor: (l) => nomePlano(l.plan_type) },
        { rotulo: 'Ramo', valor: (l) => l.industry || '—' }, { rotulo: 'Último orçamento', valor: (l) => quando(l.last_activity_at) },
        { rotulo: 'Orçamentos', valor: (l) => inteiro(l.quotes_count) }, { rotulo: 'Clientes', valor: (l) => inteiro(l.clients_count) },
      ],
      resumo: (ls) => [
        { rotulo: 'Contas ativas', valor: ls.length, dica: `${pct((100 * ls.length) / (ctxDe(ls).total || ls.length))} da base` },
        { rotulo: 'Pagantes ativos', valor: ls.filter((l) => ehPro(l.plan_type)).length, dica: 'plano Pro' },
        { rotulo: 'Grátis ativos', valor: ls.filter((l) => !ehPro(l.plan_type)).length, dica: 'candidatos ao Pro' },
      ],
    },
    {
      chave: 'oo-risco', setor: S('Assinantes e contas'), nome: 'Alertas de risco de cancelamento',
      desc: 'Contas que pararam de usar, detectadas pelo OrcaOne', arquivo: 'orcaone-risco-cancelamento',
      carregar: alertasDeRisco,
      colunas: [
        { rotulo: 'Detectado em', valor: (a) => quando(a.detected_at) }, colConta, { rotulo: 'Plano', valor: (a) => nomePlano(a.plan_type) },
        { rotulo: 'Dias parado', valor: (a) => inteiro(a.inactive_days) }, { rotulo: 'Situação', valor: (a) => RISCO_SITUACAO[a.status] || a.status },
        { rotulo: 'Recuperado em', valor: (a) => dia(a.recovered_at) },
      ],
      resumo: (ls) => [
        { rotulo: 'Alertas', valor: ls.length, dica: 'no período' },
        { rotulo: 'Em aberto', valor: ls.filter((a) => ['open', 'email_sent'].includes(a.status)).length, dica: 'precisam de contato', tom: 'orange' },
        { rotulo: 'Recuperados', valor: ls.filter((a) => a.status === 'recovered').length, dica: 'voltaram a usar', tom: 'green' },
        { rotulo: 'Pagantes em risco', valor: ls.filter((a) => ehPro(a.plan_type) && ['open', 'email_sent'].includes(a.status)).length, dica: 'receita em jogo' },
      ],
    },

    /* ---------- Dinheiro ---------- */
    {
      chave: 'oo-margem-plano', setor: S('Dinheiro'), nome: 'Margem por plano',
      desc: 'Receita, custo de WhatsApp, e-mail e infraestrutura, e margem de cada plano', arquivo: 'orcaone-margem-por-plano',
      porPeriodo: false,
      extra: { label: 'Olhar quanto tempo para trás?', opcoes: () => PERIODOS_ECONOMIA.map((p) => ({ value: String(p.value), label: p.label })) },
      carregar: async (f) => { const dias = Number(f.extra) || 30; return calcularEconomia(await carregarEconomia(dias), dias).planos; },
      notaPdf: 'Fonte: admin_economia_por_plano (OrcaOne), só agregados por plano. Custos fixos e sem registro vêm dos custos de referência do AstraBytes.',
      colunas: [
        { rotulo: 'Plano', valor: (p) => nomeDoPlano(p.plano) }, { rotulo: 'Contas', valor: (p) => p.contas }, { rotulo: 'Ativas', valor: (p) => p.ativas },
        { rotulo: 'Receita', valor: (p) => reais(p.receita) }, { rotulo: 'Mensagens WhatsApp', valor: (p) => p.msgs }, { rotulo: 'Custo WhatsApp', valor: (p) => reais(p.custoWa) },
        { rotulo: 'E-mails', valor: (p) => p.emails }, { rotulo: 'Custo e-mail', valor: (p) => reais(p.custoEmail) }, { rotulo: 'Infraestrutura', valor: (p) => reais(p.custoInfra) },
        { rotulo: 'Custo total', valor: (p) => reais(p.custo) }, { rotulo: 'Custo por conta', valor: (p) => (p.custoPorConta != null ? reais(p.custoPorConta) : '—') },
        { rotulo: 'Margem', valor: (p) => reais(p.margem) }, { rotulo: 'Margem %', valor: (p) => (p.margemPct != null ? `${p.margemPct}%` : '—') },
      ],
      resumo: (ls) => {
        const rec = ls.reduce((s, p) => s + p.receita, 0); const cus = ls.reduce((s, p) => s + p.custo, 0);
        return [
          { rotulo: 'Receita', valor: reais(rec), dica: 'faturas pagas', tom: 'green' },
          { rotulo: 'Custo', valor: reais(cus), dica: 'variável + fixo rateado', tom: 'orange' },
          { rotulo: 'Margem', valor: reais(rec - cus), dica: rec ? `${Math.round(((rec - cus) / rec) * 100)}% da receita` : '', tom: rec - cus >= 0 ? 'green' : 'coral' },
        ];
      },
    },
    {
      chave: 'oo-assinaturas', setor: S('Dinheiro'), nome: 'Assinaturas: situação e renovação',
      desc: 'Cada assinatura, quando renova e como é cobrada', arquivo: 'orcaone-assinaturas',
      porPeriodo: false, carregar: assinaturas,
      extra: { label: 'Qual situação?', opcoes: () => ['active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'canceled'].map((v) => ({ value: v, label: situacaoAssinatura(v) })) },
      colunas: [
        { rotulo: 'Negócio', valor: nomeConta }, { rotulo: 'E-mail', valor: 'email' }, { rotulo: 'Plano', valor: (s) => nomePlano(s.plan_type) },
        { rotulo: 'Situação', valor: (s) => situacaoAssinatura(s.status) },
        { rotulo: 'Renova ou termina em', valor: (s) => dia(s.current_period_end) },
        { rotulo: 'Cobrança', valor: (s) => (s.stripe_subscription_id ? 'Cartão (Stripe)' : 'Sem Stripe (manual)') },
        { rotulo: 'Desde', valor: (s) => dia(s.created_at) },
      ],
      resumo: (ls) => [
        { rotulo: 'Ativas', valor: ls.filter((s) => s.status === 'active').length, dica: 'pagando em dia', tom: 'green' },
        { rotulo: 'Em teste', valor: ls.filter((s) => s.status === 'trialing').length, dica: 'ainda não pagaram' },
        { rotulo: 'Atrasadas', valor: ls.filter((s) => ['past_due', 'unpaid', 'incomplete'].includes(s.status)).length, dica: 'cobrança com problema', tom: 'orange' },
        { rotulo: 'Renovam em 7 dias', valor: ls.filter((s) => s.status === 'active' && s.current_period_end && diasAte(s.current_period_end) >= 0 && diasAte(s.current_period_end) <= 7).length, dica: 'próximas cobranças' },
      ],
    },
    {
      chave: 'oo-cancelamentos', setor: S('Dinheiro'), nome: 'Cancelamentos no período',
      desc: 'Quem cancelou a assinatura, e se foi na hora ou no fim do período', arquivo: 'orcaone-cancelamentos',
      carregar: cancelamentos, notaPdf: 'Fonte: subscription_events (histórico do Stripe gravado pelo webhook do OrcaOne).',
      colunas: [
        { rotulo: 'Quando', valor: (e) => quando(e.occurred_at) }, colConta, { rotulo: 'Plano', valor: (e) => nomePlano(e.from_plan || e.to_plan) },
        { rotulo: 'De → para', valor: (e) => `${situacaoAssinatura(e.from_status)} → ${situacaoAssinatura(e.to_status)}` },
        { rotulo: 'Como', valor: (e) => (e.cancel_at_period_end ? 'No fim do período pago' : 'Na hora') },
      ],
      resumo: (ls) => [
        { rotulo: 'Cancelamentos', valor: ls.length, dica: 'no período', tom: ls.length ? 'coral' : undefined },
        { rotulo: 'Contas', valor: new Set(ls.map((e) => e.user_id)).size, dica: 'distintas' },
        { rotulo: 'No fim do período', valor: ls.filter((e) => e.cancel_at_period_end).length, dica: 'ainda dá para reverter' },
      ],
    },
    {
      chave: 'oo-cobrancas-falhas', setor: S('Dinheiro'), nome: 'Cobranças que falharam',
      desc: 'Faturas do Stripe recusadas no período', arquivo: 'orcaone-cobrancas-falhas',
      carregar: (f) => faturas(f, 'payment_failed'),
      colunas: [
        { rotulo: 'Quando', valor: (f) => quando(f.created_at) }, colConta, { rotulo: 'Plano', valor: (f) => nomePlano(f.plan_type) },
        { rotulo: 'Valor devido', valor: (f) => reais(num(f.amount_due_cents) / 100) }, { rotulo: 'Ciclo', valor: (f) => CICLO[f.interval] || '—' },
        { rotulo: 'Motivo da cobrança', valor: (f) => MOTIVO_FATURA[f.billing_reason] || f.billing_reason || '—' },
        { rotulo: 'Fatura', valor: (f) => f.stripe_invoice_id || '—' },
      ],
      resumo: (ls) => [
        { rotulo: 'Cobranças recusadas', valor: ls.length, dica: 'no período', tom: ls.length ? 'coral' : undefined },
        { rotulo: 'Valor em jogo', valor: reais(ls.reduce((s, f) => s + num(f.amount_due_cents), 0) / 100), dica: 'soma devida' },
        { rotulo: 'Contas', valor: new Set(ls.map((f) => f.user_id)).size, dica: 'distintas' },
      ],
    },
    {
      chave: 'oo-faturas-pagas', setor: S('Dinheiro'), nome: 'Faturas pagas (dinheiro que entrou)',
      desc: 'Cada cobrança paga do OrcaOne no período', arquivo: 'orcaone-faturas-pagas',
      carregar: (f) => faturas(f, 'paid'),
      colunas: [
        { rotulo: 'Pago em', valor: (f) => quando(f.paid_at) }, colConta, { rotulo: 'Plano', valor: (f) => nomePlano(f.plan_type) },
        { rotulo: 'Valor', valor: (f) => reais(num(f.amount_paid_cents) / 100) }, { rotulo: 'Ciclo', valor: (f) => CICLO[f.interval] || '—' },
        { rotulo: 'Motivo', valor: (f) => MOTIVO_FATURA[f.billing_reason] || f.billing_reason || '—' },
        { rotulo: 'Cobre até', valor: (f) => dia(f.period_end) },
      ],
      resumo: (ls) => { const total = ls.reduce((s, f) => s + num(f.amount_paid_cents), 0) / 100; return [
        { rotulo: 'Recebido', valor: reais(total), dica: 'no período', tom: 'green' },
        { rotulo: 'Faturas', valor: ls.length, dica: 'pagas' },
        { rotulo: 'Pagantes', valor: new Set(ls.map((f) => f.user_id)).size, dica: 'contas distintas' },
        { rotulo: 'Ticket médio', valor: reais(ls.length ? total / ls.length : 0), dica: 'por fatura' },
      ]; },
    },
    {
      chave: 'oo-receita-mensal', setor: S('Dinheiro'), nome: 'Receita do OrcaOne mês a mês',
      desc: 'Quanto entrou em cada mês (faturas pagas) e quantos pagaram', arquivo: 'orcaone-receita-mensal',
      carregar: receitaPorMes, periodoPadrao: 'Este ano',
      colunas: [
        { rotulo: 'Mês', valor: (s) => { const [a, m] = s.mes.split('-'); return `${m}/${a}`; } }, { rotulo: 'Recebido', valor: (s) => reais(s.recebido) },
        { rotulo: 'Faturas', valor: (s) => inteiro(s.faturas) }, { rotulo: 'Pagantes', valor: (s) => inteiro(s.pagantes) },
        { rotulo: 'Média por pagante', valor: (s) => reais(s.pagantes ? s.recebido / s.pagantes : 0) },
      ],
      resumo: (ls) => { const r = ctxDe(ls).r || {}; return [
        { rotulo: r.medido ? 'MRR (medido)' : 'MRR (estimado)', valor: reais(r.mrr), dica: r.medido ? 'pelas faturas pagas' : 'sem faturas registradas' },
        { rotulo: 'Recebido no período', valor: reais(ls.reduce((s, x) => s + num(x.recebido), 0)), dica: `${ls.length} ${qtd(ls.length, 'mês', 'mêses')}`, tom: 'green' },
        { rotulo: 'Pagantes', valor: inteiro(r.pagantes), dica: 'hoje' },
        { rotulo: 'Cobranças falhas no mês', valor: inteiro(r.falhasNoMes), dica: 'mês atual', tom: r.falhasNoMes ? 'coral' : undefined },
      ]; },
    },
    {
      chave: 'oo-gmv', setor: S('Dinheiro'), nome: 'Quanto os assinantes movimentam (GMV)',
      desc: 'Dinheiro que passa pelos assinantes, do maior para o menor', arquivo: 'orcaone-gmv',
      porPeriodo: false, carregar: gmv,
      aviso: 'Sem recorte de período: o OrcaOne soma o volume desde o início de cada conta. A tabela traz as 500 contas que mais movimentam.',
      colunas: [
        { rotulo: 'Negócio', valor: (l) => l.business_name || 'Sem nome' }, { rotulo: 'E-mail', valor: 'email' }, { rotulo: 'Plano', valor: (l) => nomePlano(l.current_plan) },
        { rotulo: 'Movimentado', valor: (l) => reais(l.total_revenue) }, { rotulo: 'Transações', valor: (l) => inteiro(l.transaction_count) },
        { rotulo: 'Dias ativo', valor: (l) => inteiro(l.days_active) }, { rotulo: 'Segmento', valor: (l) => l.customer_segment || '—' },
      ],
      resumo: (ls) => { const g = ctxDe(ls).resumo; return g ? [
        { rotulo: 'GMV total', valor: reais(g.gmv_total), dica: 'base inteira', tom: 'green' },
        { rotulo: 'Contas que movimentam', valor: inteiro(g.pagantes), dica: `${pct(g.taxa_pagantes)} de ${inteiro(g.contas)}` },
        { rotulo: 'Média por conta ativa', valor: reais(g.gmv_medio_por_pagante), dica: 'quem movimenta' },
        { rotulo: 'Alto valor em risco', valor: inteiro(g.em_risco), dica: 'contas grandes paradas', tom: g.em_risco ? 'orange' : undefined },
      ] : [{ rotulo: 'Movimentado (lista)', valor: reais(ls.reduce((s, l) => s + num(l.total_revenue), 0)), dica: `${ls.length} contas` }]; },
    },

    /* ---------- Suporte ---------- */
    ...relatoriosDeSuporte(),

    /* ---------- Uso e atividade ---------- */
    {
      chave: 'oo-atividade-assinante', setor: S('Uso e atividade'), nome: 'O que um assinante fez (linha do tempo)',
      desc: 'Cada ação da conta: quem fez, em que área, o quê e quando', arquivo: 'orcaone-atividade-assinante',
      carregar: atividadeDoAssinante, periodoPadrao: 'Este mês',
      extra: { label: 'Qual assinante?', opcoes: opcoesDeAssinante, obrigatorio: true },
      aviso: 'Abrir a linha do tempo de alguém fica registrado no OrcaOne ("quem consultou a auditoria de quem"). Nomes de clientes finais não aparecem: o registro é citado pelo código curto.',
      notaPdf: 'LGPD: nomes de clientes finais omitidos; registros citados por código curto (ex.: O-A1B2). Fonte: admin_user_audit_filtered (ou get_user_activities sem a área de conformidade).',
      colunas: [
        { rotulo: 'Quando', valor: (a) => quando(a.created_at) }, { rotulo: 'Quem fez', valor: '_ator' }, { rotulo: 'Área', valor: '_area' },
        { rotulo: 'Ação', valor: '_acao' }, { rotulo: 'Registro', valor: '_detalhe' }, { rotulo: 'Campos mudados', valor: '_campos' },
        { rotulo: 'Origem', valor: '_origem' }, { rotulo: 'Resultado', valor: '_situacao' }, { rotulo: 'IP', valor: '_ip' },
      ],
      resumo: (ls) => [
        { rotulo: 'Ações', valor: ls.length, dica: ctxDe(ls).fonte === 'atividades' ? 'atividades (sem auditoria completa)' : 'auditoria completa' },
        { rotulo: 'Dias com atividade', valor: new Set(ls.map((a) => String(a.created_at).slice(0, 10))).size, dica: 'no período' },
        { rotulo: 'Feitas por outros', valor: ls.filter((a) => a.actor_type !== 'user').length, dica: 'admin, suporte, cliente ou sistema' },
        { rotulo: 'Última ação', valor: dia(ls[0]?.created_at), dica: ls[0]?._acao || '' },
      ],
    },
    {
      chave: 'oo-funil', setor: S('Uso e atividade'), nome: 'Funil de ativação das contas novas',
      desc: 'Das contas criadas no período, quantas completaram o cadastro, orçaram e enviaram', arquivo: 'orcaone-funil-ativacao',
      carregar: funilDeAtivacao, periodoPadrao: 'Este mês',
      aviso: 'O OrcaOne conta "dos últimos N dias até hoje": o período vale pela data de início.',
      colunas: [
        { rotulo: 'Etapa', valor: 'etapa' }, { rotulo: 'Contas', valor: (e) => inteiro(e.total) },
        { rotulo: '% do início', valor: (e) => pct(e.doInicio) }, { rotulo: '% da etapa anterior', valor: (e) => pct(e.daAnterior) },
      ],
      resumo: (ls) => [
        { rotulo: 'Criaram conta', valor: inteiro(ls[0]?.total), dica: `últimos ${ctxDe(ls).dias} dias` },
        { rotulo: 'Enviaram ao cliente', valor: inteiro(ls[ls.length - 1]?.total), dica: 'ativaram de verdade' },
        { rotulo: 'Ativação', valor: pct(ls[ls.length - 1]?.doInicio), dica: 'do cadastro ao envio', tom: 'green' },
      ],
    },
    {
      chave: 'oo-volume', setor: S('Uso e atividade'), nome: 'Volume de negócio dos assinantes',
      desc: 'Orçamentos criados, enviados, aprovados e pagos, e quanto valeram', arquivo: 'orcaone-volume-negocio',
      carregar: volumeDeNegocio, periodoPadrao: 'Este mês',
      aviso: 'O OrcaOne conta "dos últimos N dias até hoje": o período vale pela data de início.',
      colunas: [{ rotulo: 'Indicador', valor: 'indicador' }, { rotulo: 'Valor', valor: 'valor' }],
      resumo: (ls) => { const v = ctxDe(ls).v || {}; return [
        { rotulo: 'Orçamentos', valor: inteiro(v.criados), dica: `últimos ${ctxDe(ls).dias} dias` },
        { rotulo: 'Aprovados', valor: inteiro(v.aprovados), dica: `${pct(v.taxa)} de aprovação` },
        { rotulo: 'Valor aprovado', valor: reais(v.valorAprovado), dica: 'pelos clientes finais', tom: 'green' },
        { rotulo: 'Recebido', valor: reais(v.valorPago), dica: 'marcado como pago' },
      ]; },
    },
    {
      chave: 'oo-retencao', setor: S('Uso e atividade'), nome: 'Retenção por mês de entrada',
      desc: 'De quem entrou em cada mês, quantos % seguem usando', arquivo: 'orcaone-retencao',
      porPeriodo: false, carregar: retencao,
      colunas: [
        { rotulo: 'Mês de entrada', valor: (c) => { const [a, m] = c.mes.split('-'); return `${m}/${a}`; } }, { rotulo: 'Contas', valor: (c) => inteiro(c.tamanho) },
        ...[['m0', 'No mês'], ['m1', '1 mês depois'], ['m2', '2 meses'], ['m3', '3 meses'], ['m6', '6 meses']].map(([k, r]) => ({ rotulo: r, valor: (c) => (c[k] == null ? '—' : `${c[k]}%`) })),
      ],
      resumo: (ls) => { const r = ctxDe(ls).ret; return r ? [
        { rotulo: 'Ativos em 7 dias', valor: inteiro(r.ativos7), dica: `de ${inteiro(r.total)} contas` },
        { rotulo: 'Ativos em 30 dias', valor: inteiro(r.ativos30), dica: pct(r.total ? (100 * r.ativos30) / r.total : 0) },
        { rotulo: 'Usaram uma vez só', valor: inteiro(r.umaVez), dica: 'não voltaram', tom: 'orange' },
        { rotulo: 'Nunca usaram', valor: inteiro(r.nunca), dica: 'nenhum orçamento' },
      ] : []; },
    },
    {
      chave: 'oo-uso-ramo', setor: S('Uso e atividade'), nome: 'Uso por ramo de atividade',
      desc: 'Quantas contas cada profissão tem e quantas usam', arquivo: 'orcaone-uso-por-ramo',
      porPeriodo: false, carregar: usoPorRamo,
      colunas: [
        { rotulo: 'Ramo', valor: 'ramo' }, { rotulo: 'Contas', valor: (r) => inteiro(r.contas) },
        { rotulo: 'Ativas em 30 dias', valor: (r) => inteiro(r.ativos) }, { rotulo: '% ativas', valor: (r) => pct(r.taxa) },
      ],
      resumo: (ls) => { const tot = ls.reduce((s, r) => s + r.contas, 0); const at = ls.reduce((s, r) => s + r.ativos, 0); return [
        { rotulo: 'Ramos', valor: ls.length, dica: 'profissões' },
        { rotulo: 'Maior ramo', valor: ls[0]?.ramo || '—', dica: `${inteiro(ls[0]?.contas)} contas` },
        { rotulo: 'Ativas em 30 dias', valor: inteiro(at), dica: `${pct(tot ? (100 * at) / tot : 0)} das ${inteiro(tot)}` },
      ]; },
    },
    {
      chave: 'oo-atividade-diaria', setor: S('Uso e atividade'), nome: 'Movimento diário no app',
      desc: 'Quantas ações os assinantes fizeram por dia', arquivo: 'orcaone-atividade-diaria',
      carregar: atividadeDiaria, periodoPadrao: 'Este mês',
      aviso: 'O OrcaOne guarda a série dos últimos dias; períodos maiores mostram só o que existe.',
      colunas: [{ rotulo: 'Dia', valor: (d) => dia(`${d.dia}T12:00:00`) }, { rotulo: 'Ações no app', valor: (d) => inteiro(d.acoes) }],
      resumo: (ls) => { const s = ctxDe(ls).s || {}; return [
        { rotulo: 'Ações no período', valor: inteiro(ls.reduce((t, d) => t + d.acoes, 0)), dica: `${ls.length} ${qtd(ls.length, 'dia', 'dias')}` },
        { rotulo: 'Pessoas hoje', valor: inteiro(s.unique_users_today), dica: `${inteiro(s.unique_users_this_week)} na semana` },
        { rotulo: 'Pessoas no mês', valor: inteiro(s.unique_users_this_month), dica: 'contas distintas' },
        { rotulo: 'Erros na semana', valor: inteiro(s.errors_this_week), dica: `${inteiro(s.errors_today)} hoje`, tom: num(s.errors_today) ? 'orange' : undefined },
      ]; },
    },

    /* ---------- Auditoria e segurança ---------- */
    {
      chave: 'oo-acoes-admins', setor: S('Auditoria e segurança'), nome: 'O que os admins do OrcaOne fizeram',
      desc: 'Papéis, recursos, avisos e contas mexidos pela equipe', arquivo: 'orcaone-acoes-admins',
      carregar: acoesDosAdmins,
      colunas: [
        { rotulo: 'Quando', valor: (l) => quando(l.created_at) }, { rotulo: 'Admin', valor: (l) => l.admin_email || '—' },
        { rotulo: 'Ação', valor: (l) => ACAO_ADMIN[l.action_type] || l.action_type }, { rotulo: 'Área', valor: (l) => ENTIDADE_ADMIN[l.entity_type] || l.entity_type || '—' },
        { rotulo: 'Detalhe', valor: (l) => resumoRegistro(l, () => null) },
      ],
      resumo: (ls) => [
        { rotulo: 'Ações', valor: ls.length, dica: 'no período' },
        { rotulo: 'Admins', valor: new Set(ls.map((l) => l.admin_email)).size, dica: 'pessoas distintas' },
        { rotulo: 'Mudanças de papel', valor: ls.filter((l) => ['user_role', 'admin_area', 'admin_capability'].includes(l.entity_type)).length, dica: 'quem pode o quê', tom: 'orange' },
        { rotulo: 'Recursos mexidos', valor: ls.filter((l) => l.entity_type === 'feature_flag').length, dica: 'liga/desliga' },
      ],
    },
    {
      chave: 'oo-acessos-auditoria', setor: S('Auditoria e segurança'), nome: 'Quem consultou a auditoria de quem',
      desc: 'Cada vez que alguém da equipe abriu o histórico de um assinante', arquivo: 'orcaone-acessos-auditoria',
      carregar: acessosAAuditoria,
      colunas: [
        { rotulo: 'Quando', valor: (l) => quando(l.created_at) }, { rotulo: 'Quem consultou', valor: (l) => l.admin_email || '—' },
        { rotulo: 'Conta consultada', valor: (l) => l.target_email || 'Conta excluída' }, { rotulo: 'Motivo', valor: (l) => l.reason || 'sem motivo' },
        { rotulo: 'IP', valor: (l) => mascararIp(l.ip_address) },
      ],
      resumo: (ls) => [
        { rotulo: 'Consultas', valor: ls.length, dica: 'no período' },
        { rotulo: 'Quem consultou', valor: new Set(ls.map((l) => l.admin_email)).size, dica: 'pessoas' },
        { rotulo: 'Contas consultadas', valor: new Set(ls.map((l) => l.target_email)).size, dica: 'distintas' },
        { rotulo: 'Sem motivo', valor: ls.filter((l) => !l.reason).length, dica: 'vale perguntar', tom: ls.some((l) => !l.reason) ? 'orange' : undefined },
      ],
    },
    {
      chave: 'oo-saude-auditoria', setor: S('Auditoria e segurança'), nome: 'Saúde da auditoria e rotinas de retenção',
      desc: 'A auditoria está gravando tudo? As limpezas da LGPD estão rodando?', arquivo: 'orcaone-saude-auditoria',
      porPeriodo: false, carregar: saudeDaAuditoria,
      colunas: [
        { rotulo: 'Tipo', valor: 'tipo' }, { rotulo: 'Item', valor: 'item' }, { rotulo: 'Situação', valor: 'situacao' },
        { rotulo: 'Detalhe', valor: 'detalhe' }, { rotulo: 'Último registro', valor: (l) => quando(l.quando) },
      ],
      resumo: (ls) => [
        { rotulo: 'Itens conferidos', valor: ls.length, dica: 'conferências e rotinas' },
        { rotulo: 'Com problema', valor: ls.filter((l) => !l._ok).length, dica: 'precisam de olhar', tom: ls.some((l) => !l._ok) ? 'coral' : 'green' },
        { rotulo: 'Último evento', valor: dia(ctxDe(ls).ultimo), dica: 'gravado na auditoria' },
      ],
    },
    {
      chave: 'oo-logins', setor: S('Auditoria e segurança'), nome: 'Tentativas de login no OrcaOne',
      desc: 'Quem tentou entrar, de onde, e quantas vezes errou', arquivo: 'orcaone-tentativas-login',
      carregar: tentativasDeLogin, periodoPadrao: 'Esta semana',
      notaPdf: 'IPs com o final escondido (LGPD).',
      colunas: [
        { rotulo: 'Quando', valor: (l) => quando(l.created_at) }, { rotulo: 'E-mail', valor: 'email' },
        { rotulo: 'Resultado', valor: (l) => (l.success ? 'Entrou' : 'Errou a senha') }, { rotulo: 'IP', valor: (l) => mascararIp(l.ip) },
        { rotulo: 'Navegador', valor: (l) => navegador(l.user_agent) },
      ],
      resumo: (ls) => {
        const falhas = ls.filter((l) => !l.success);
        const porEmail = new Map(); falhas.forEach((l) => porEmail.set(l.email, (porEmail.get(l.email) || 0) + 1));
        const suspeitos = [...porEmail.values()].filter((n) => n >= 5).length;
        return [
          { rotulo: 'Tentativas', valor: ls.length, dica: 'no período' },
          { rotulo: 'Erraram a senha', valor: falhas.length, dica: pct(ls.length ? (100 * falhas.length) / ls.length : 0), tom: falhas.length ? 'orange' : undefined },
          { rotulo: 'E-mails com 5+ erros', valor: suspeitos, dica: 'possível ataque', tom: suspeitos ? 'coral' : undefined },
          { rotulo: 'Lugares (IP)', valor: new Set(ls.map((l) => l.ip)).size, dica: 'distintos' },
        ];
      },
    },
    {
      chave: 'oo-impersonacao', setor: S('Auditoria e segurança'), nome: 'Entradas da equipe na conta de assinantes',
      desc: 'Quando alguém do suporte entrou na conta de um assinante, por quê e por quanto tempo', arquivo: 'orcaone-impersonacao',
      carregar: sessoesDeImpersonacao,
      colunas: [
        { rotulo: 'Início', valor: (s) => quando(s.started_at) }, { rotulo: 'Quem entrou', valor: '_admin' }, { rotulo: 'Conta acessada', valor: '_alvo' },
        { rotulo: 'Motivo', valor: (s) => s.reason || 'sem motivo' }, { rotulo: 'Duração', valor: (s) => duracaoLegivel(s._ms) },
        { rotulo: 'Situação', valor: (s) => (s._aberta ? 'Ainda aberta' : s.ended_at ? 'Encerrada' : 'Expirou') },
        { rotulo: 'Ações registradas', valor: (s) => inteiro(s._acoes) },
      ],
      resumo: (ls) => [
        { rotulo: 'Entradas', valor: ls.length, dica: 'no período' },
        { rotulo: 'Contas acessadas', valor: new Set(ls.map((s) => s.target_user_id)).size, dica: 'distintas' },
        { rotulo: 'Sem motivo', valor: ls.filter((s) => !s.reason).length, dica: 'deveriam ter', tom: ls.some((s) => !s.reason) ? 'coral' : undefined },
        { rotulo: 'Ainda abertas', valor: ls.filter((s) => s._aberta).length, dica: 'sessões ativas' },
      ],
    },

    /* ---------- Comunicação ---------- */
    {
      chave: 'oo-emails', setor: S('Comunicação'), nome: 'E-mails enviados pelo OrcaOne',
      desc: 'Cada envio: tipo, para quem (mascarado) e se chegou', arquivo: 'orcaone-emails',
      carregar: enviosDeEmail, periodoPadrao: 'Esta semana',
      extra: { label: 'Qual situação?', opcoes: () => ['sent', 'failed', 'bounced', 'dlq', 'pending', 'suppressed'].map((v) => ({ value: v, label: EMAIL_SITUACAO[v] })) },
      aviso: 'O OrcaOne entrega no máximo os 200 envios mais recentes por consulta.',
      colunas: [
        { rotulo: 'Quando', valor: (e) => quando(e.created_at) }, { rotulo: 'Tipo', valor: (e) => tipoEmail(e.template_name) },
        { rotulo: 'Para', valor: (e) => e.recipient_email || '—' }, { rotulo: 'Situação', valor: (e) => EMAIL_SITUACAO[e.status] || e.status },
        { rotulo: 'Erro', valor: (e) => curto(e.error_message, 80) },
      ],
      resumo: (ls) => { const f = ls.filter((e) => EMAIL_FALHA.includes(e.status)).length; return [
        { rotulo: 'Envios', valor: ls.length, dica: ctxDe(ls).cheio ? 'só os 200 mais recentes' : 'no período' },
        { rotulo: 'Entregues', valor: ls.filter((e) => e.status === 'sent').length, dica: 'saíram bem', tom: 'green' },
        { rotulo: 'Falharam', valor: f, dica: 'falha, devolução ou desistência', tom: f ? 'coral' : undefined },
        { rotulo: 'Taxa de falha', valor: pct(ls.length ? (100 * f) / ls.length : 0), dica: 'do total' },
      ]; },
    },
    {
      chave: 'oo-emails-bloqueados', setor: S('Comunicação'), nome: 'Endereços de e-mail bloqueados',
      desc: 'Endereços que o OrcaOne não envia mais (devolveu, spam, descadastro)', arquivo: 'orcaone-emails-bloqueados',
      carregar: enderecosBloqueados, periodoPadrao: 'Tudo',
      colunas: [
        { rotulo: 'Bloqueado em', valor: (e) => quando(e.created_at) }, { rotulo: 'Endereço', valor: 'email' },
        { rotulo: 'Motivo', valor: (e) => MOTIVO_BLOQUEIO[e.reason] || e.reason || '—' },
      ],
      resumo: (ls) => [
        { rotulo: 'Bloqueados', valor: ls.length, dica: 'no período' },
        { rotulo: 'Devolveram', valor: ls.filter((e) => e.reason === 'bounce').length, dica: 'endereço não existe' },
        { rotulo: 'Spam', valor: ls.filter((e) => e.reason === 'complaint').length, dica: 'marcaram como spam', tom: ls.some((e) => e.reason === 'complaint') ? 'coral' : undefined },
        { rotulo: 'Descadastro', valor: ls.filter((e) => e.reason === 'unsubscribe').length, dica: 'pediram para sair' },
      ],
    },
    {
      chave: 'oo-avisos', setor: S('Comunicação'), nome: 'Avisos publicados no app',
      desc: 'Faixas de aviso que os assinantes viram no OrcaOne', arquivo: 'orcaone-avisos-app',
      carregar: avisosNoApp, periodoPadrao: 'Tudo',
      colunas: [
        { rotulo: 'Publicado em', valor: (a) => quando(a.created_at) }, { rotulo: 'Texto', valor: (a) => curto(a.content, 140) },
        { rotulo: 'Link', valor: (a) => a.link || '—' }, { rotulo: 'Prioridade', valor: (a) => inteiro(a.priority) }, { rotulo: 'No ar', valor: (a) => simNao(a.is_active) },
      ],
      resumo: (ls) => [
        { rotulo: 'Avisos', valor: ls.length, dica: 'no período' },
        { rotulo: 'No ar agora', valor: ls.filter((a) => a.is_active).length, dica: 'aparecendo no app', tom: 'green' },
      ],
    },
    {
      chave: 'oo-nps', setor: S('Comunicação'), nome: 'Respostas do NPS',
      desc: 'Notas de 0 a 10 que os assinantes deram e o que comentaram', arquivo: 'orcaone-nps',
      carregar: respostasNps,
      colunas: [
        { rotulo: 'Quando', valor: (r) => quando(r.created_at) }, colConta, { rotulo: 'Nota', valor: (r) => String(r.score) },
        { rotulo: 'Tipo', valor: (r) => (r.score >= 9 ? 'Promotor' : r.score <= 6 ? 'Detrator' : 'Neutro') },
        { rotulo: 'Comentário', valor: (r) => curto(r.comment, 160) },
      ],
      resumo: (ls) => { const n = ctxDe(ls).nps || {}; return [
        { rotulo: 'NPS', valor: n.nps == null ? '—' : n.nps, dica: 'última nota de cada pessoa', tom: n.nps >= 50 ? 'green' : n.nps < 0 ? 'coral' : undefined },
        { rotulo: 'Respostas', valor: ls.length, dica: `${inteiro(n.total)} ${qtd(inteiro(n.total), 'pessoa', 'pessoas')}` },
        { rotulo: 'Promotores', valor: n.prom ?? 0, dica: 'notas 9 e 10', tom: 'green' },
        { rotulo: 'Detratores', valor: n.det ?? 0, dica: 'notas 0 a 6', tom: n.det ? 'coral' : undefined },
      ]; },
    },

    /* ---------- Sistema ---------- */
    {
      chave: 'oo-lgpd', setor: S('Sistema'), nome: 'Pedidos LGPD (exclusão e exportação)',
      desc: `Pedidos dos titulares e o prazo de ${PRAZO_LGPD_DIAS} dias`, arquivo: 'orcaone-pedidos-lgpd',
      carregar: pedidosLgpd, periodoPadrao: 'Tudo',
      colunas: [
        { rotulo: 'Pedido em', valor: (p) => quando(p.requested_at) }, { rotulo: 'Tipo', valor: (p) => (p.tipo === 'exclusao' ? 'Excluir dados' : 'Exportar dados') },
        colConta, { rotulo: 'Situação', valor: (p) => LGPD_SITUACAO[p.status] || p.status },
        { rotulo: 'Prazo', valor: (p) => (p._aberto ? `${dia(p._prazo.toISOString())}${p._atrasado ? ' (vencido)' : ''}` : '—') },
        { rotulo: 'Concluído em', valor: (p) => quando(p.processed_at || p.completed_at) },
        { rotulo: 'Observação', valor: (p) => curto(p.error_message || p.admin_notes || '', 80) },
      ],
      resumo: (ls) => [
        { rotulo: 'Pedidos', valor: ls.length, dica: 'no período' },
        { rotulo: 'Em aberto', valor: ls.filter((p) => p._aberto).length, dica: 'a tratar', tom: 'orange' },
        { rotulo: 'Prazo vencido', valor: ls.filter((p) => p._atrasado).length, dica: `mais de ${PRAZO_LGPD_DIAS} dias`, tom: ls.some((p) => p._atrasado) ? 'coral' : 'green' },
        { rotulo: 'Concluídos', valor: ls.filter((p) => p.status === 'completed').length, dica: 'atendidos' },
      ],
    },
    {
      chave: 'oo-incidentes', setor: S('Sistema'), nome: 'Incidentes do OrcaOne',
      desc: 'Quedas e lentidões avisadas aos assinantes, e quanto duraram', arquivo: 'orcaone-incidentes',
      carregar: incidentes, periodoPadrao: 'Este ano',
      colunas: [
        { rotulo: 'Início', valor: (i) => quando(i.started_at) }, { rotulo: 'Fim', valor: (i) => (i.ended_at ? quando(i.ended_at) : 'em andamento') },
        { rotulo: 'Duração', valor: (i) => duracaoLegivel((i.ended_at ? new Date(i.ended_at) : new Date()) - new Date(i.started_at)) },
        { rotulo: 'Gravidade', valor: (i) => GRAVIDADE[i.severity] || i.severity || '—' }, { rotulo: 'Título', valor: 'title' },
        { rotulo: 'Mensagem', valor: (i) => curto(i.message, 120) },
      ],
      resumo: (ls) => {
        const dur = ls.filter((i) => i.ended_at).map((i) => new Date(i.ended_at) - new Date(i.started_at));
        return [
          { rotulo: 'Incidentes', valor: ls.length, dica: 'no período' },
          { rotulo: 'Em andamento', valor: ls.filter((i) => !i.ended_at || new Date(i.ended_at) > new Date()).length, dica: 'ainda no ar', tom: ls.some((i) => !i.ended_at) ? 'coral' : 'green' },
          { rotulo: 'Críticos', valor: ls.filter((i) => i.severity === 'critical').length, dica: 'gravidade crítica' },
          { rotulo: 'Duração média', valor: duracaoLegivel(media(dur)), dica: 'dos encerrados' },
        ];
      },
    },
    {
      chave: 'oo-monitoramento', setor: S('Sistema'), nome: 'Testes automáticos do OrcaOne',
      desc: 'Robôs que simulam o uso (cadastro, orçamento) e se passaram', arquivo: 'orcaone-testes-automaticos',
      carregar: testesAutomaticos, periodoPadrao: 'Hoje',
      colunas: [
        { rotulo: 'Quando', valor: (t) => quando(t.started_at) }, { rotulo: 'Teste', valor: (t) => t.test_name || t.test_type },
        { rotulo: 'Resultado', valor: (t) => TESTE_SITUACAO[t.status] || t.status },
        { rotulo: 'Duração', valor: (t) => (t.total_duration_seconds == null ? '—' : `${num(t.total_duration_seconds).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s`) },
        { rotulo: 'Vs. normal', valor: (t) => (t.duration_vs_baseline_percent == null ? '—' : `${num(t.duration_vs_baseline_percent) > 0 ? '+' : ''}${pct(t.duration_vs_baseline_percent)}`) },
        { rotulo: 'Erro', valor: (t) => curto(t.error_message, 80) },
      ],
      resumo: (ls) => { const f = ls.filter((t) => ['failed', 'timeout'].includes(t.status)).length; return [
        { rotulo: 'Execuções', valor: ls.length, dica: 'no período' },
        { rotulo: 'Falharam', valor: f, dica: 'falha ou tempo estourado', tom: f ? 'coral' : 'green' },
        { rotulo: 'Taxa de sucesso', valor: pct(ls.length ? (100 * (ls.length - f)) / ls.length : 0), dica: 'das execuções' },
      ]; },
    },
    {
      chave: 'oo-alertas-monitor', setor: S('Sistema'), nome: 'Alertas do monitoramento',
      desc: 'Avisos que os testes automáticos dispararam', arquivo: 'orcaone-alertas-monitoramento',
      carregar: alertasDoMonitoramento, periodoPadrao: 'Esta semana',
      colunas: [
        { rotulo: 'Quando', valor: (a) => quando(a.created_at) }, { rotulo: 'Tipo', valor: (a) => tipoEmail(a.alert_type) },
        { rotulo: 'Gravidade', valor: (a) => GRAVIDADE[a.severity] || a.severity || '—' }, { rotulo: 'Mensagem', valor: (a) => curto(a.message, 140) },
      ],
      resumo: (ls) => [
        { rotulo: 'Alertas', valor: ls.length, dica: 'no período' },
        { rotulo: 'Críticos', valor: ls.filter((a) => a.severity === 'critical').length, dica: 'precisam de ação', tom: ls.some((a) => a.severity === 'critical') ? 'coral' : 'green' },
      ],
    },
    {
      chave: 'oo-recursos', setor: S('Sistema'), nome: 'Recursos ligados e desligados',
      desc: 'Cada recurso do app e para quem está liberado', arquivo: 'orcaone-recursos',
      porPeriodo: false, carregar: recursos,
      colunas: [
        { rotulo: 'Recurso', valor: (f) => f.name || f.key }, { rotulo: 'Chave', valor: 'key' }, { rotulo: 'Estado', valor: estadoRecurso },
        { rotulo: 'Para que serve', valor: (f) => curto(f.description, 100) }, { rotulo: 'Mudou em', valor: (f) => quando(f.updated_at || f.created_at) },
      ],
      resumo: (ls) => [
        { rotulo: 'Recursos', valor: ls.length, dica: 'cadastrados' },
        { rotulo: 'Para todos', valor: ls.filter((f) => f.enabled_for_all).length, dica: 'liberados', tom: 'green' },
        { rotulo: 'Em beta', valor: ls.filter((f) => !f.enabled_for_all && f.enabled_for_admin).length, dica: 'só admins', tom: 'orange' },
        { rotulo: 'Desligados', valor: ls.filter((f) => !f.enabled_for_all && !f.enabled_for_admin).length, dica: 'ninguém vê' },
      ],
    },
  ];
}

/* Suporte: três recortes do mesmo conjunto de chamados + as mensagens. */
function relatoriosDeSuporte() {
  const tempo = (ms) => (ms == null ? '—' : duracaoLegivel(ms));
  const colunasChamado = [
    { rotulo: 'Aberto em', valor: (t) => quando(t.created_at) }, { rotulo: 'Assinante', valor: (t) => t.user_business_name || t.user_email || '—' },
    { rotulo: 'Assunto', valor: (t) => curto(t.subject, 80) }, { rotulo: 'Categoria', valor: (t) => CHAMADO_CATEGORIA[t.category] || t.category || '—' },
    { rotulo: 'Prioridade', valor: (t) => CHAMADO_PRIORIDADE[t.priority] || t.priority || '—' }, { rotulo: 'Situação', valor: (t) => CHAMADO_SITUACAO[t.status] || t.status },
    { rotulo: 'Responsável', valor: (t) => t.assigned_to_email || '—' },
    { rotulo: 'Até a 1ª resposta', valor: (t) => tempo(t._msResposta) }, { rotulo: 'Resolvido em', valor: (t) => quando(t.resolved_at) },
    { rotulo: 'Até resolver', valor: (t) => tempo(t._msResolver) }, { rotulo: 'Mensagens', valor: (t) => inteiro(t.messages_count) },
  ];
  const nota = 'Tempos medidos pelas mensagens do OrcaOne: 1ª resposta = primeira mensagem da equipe; resolver = abertura até "resolvido".';
  return [
    {
      chave: 'oo-chamados-abertos', setor: S('Suporte'), nome: 'Chamados de suporte abertos no período',
      desc: 'Cada chamado, quanto demorou a 1ª resposta e a solução', arquivo: 'orcaone-chamados-abertos',
      carregar: chamadosAbertos, notaPdf: nota, colunas: colunasChamado,
      resumo: (ls) => [
        { rotulo: 'Abertos', valor: ls.length, dica: 'no período' },
        { rotulo: 'Já resolvidos', valor: ls.filter(resolvido).length, dica: pct(ls.length ? (100 * ls.filter(resolvido).length) / ls.length : 0), tom: 'green' },
        { rotulo: '1ª resposta (média)', valor: tempo(media(ls.map((t) => t._msResposta))), dica: `${ls.filter((t) => !t._primeiraResposta).length} sem resposta`, tom: ls.some((t) => !t._primeiraResposta && !resolvido(t)) ? 'orange' : undefined },
        { rotulo: 'Até resolver (média)', valor: tempo(media(ls.map((t) => t._msResolver))), dica: 'dos resolvidos' },
      ],
    },
    {
      chave: 'oo-chamados-resolvidos', setor: S('Suporte'), nome: 'Chamados de suporte resolvidos no período',
      desc: 'O que a equipe fechou e quanto levou', arquivo: 'orcaone-chamados-resolvidos',
      carregar: chamadosResolvidos, notaPdf: nota, colunas: colunasChamado,
      resumo: (ls) => [
        { rotulo: 'Resolvidos', valor: ls.length, dica: 'no período', tom: 'green' },
        { rotulo: 'Até resolver (média)', valor: tempo(media(ls.map((t) => t._msResolver))), dica: 'da abertura ao fim' },
        { rotulo: '1ª resposta (média)', valor: tempo(media(ls.map((t) => t._msResposta))), dica: 'da abertura à equipe' },
        { rotulo: 'Urgentes ou altos', valor: ls.filter((t) => ['urgent', 'high'].includes(t.priority)).length, dica: 'prioridade' },
      ],
    },
    {
      chave: 'oo-chamados-grupos', setor: S('Suporte'), nome: 'Chamados por categoria, prioridade e situação',
      desc: 'Onde está o volume do suporte e quanto cada tipo demora', arquivo: 'orcaone-chamados-por-tipo',
      carregar: chamadosAgrupados, notaPdf: nota,
      colunas: [
        { rotulo: 'Agrupado por', valor: 'grupo' }, { rotulo: 'Valor', valor: 'valor' }, { rotulo: 'Chamados', valor: (g) => inteiro(g.total) },
        { rotulo: 'Resolvidos', valor: (g) => inteiro(g.resolvidos) }, { rotulo: '1ª resposta (média)', valor: (g) => tempo(g.resposta) },
        { rotulo: 'Até resolver (média)', valor: (g) => tempo(g.resolver) },
      ],
      resumo: (ls) => { const l = ctxDe(ls).lista || []; const cat = ls.find((g) => g.grupo === 'Categoria'); return [
        { rotulo: 'Chamados', valor: l.length, dica: 'abertos no período' },
        { rotulo: 'Categoria que mais aparece', valor: cat?.valor || '—', dica: `${inteiro(cat?.total)} ${qtd(inteiro(cat?.total), 'chamado', 'chamados')}` },
        { rotulo: 'Em aberto', valor: l.filter((t) => !resolvido(t)).length, dica: 'ainda sem solução', tom: 'orange' },
      ]; },
    },
    {
      chave: 'oo-mensagens-suporte', setor: S('Suporte'), nome: 'Mensagens de suporte no período',
      desc: 'A conversa dos chamados: quem escreveu e quando', arquivo: 'orcaone-mensagens-suporte',
      carregar: mensagensDeSuporte,
      colunas: [
        { rotulo: 'Quando', valor: (m) => quando(m.created_at) }, { rotulo: 'Chamado', valor: (m) => curto(m._ticket?.subject || refCurto(m.ticket_id, 'T'), 60) },
        { rotulo: 'Assinante', valor: (m) => m._ticket?.user_business_name || m._ticket?.user_email || '—' },
        { rotulo: 'Quem escreveu', valor: (m) => (m.sender_type === 'admin' ? 'Equipe' : 'Assinante') }, { rotulo: 'Mensagem', valor: (m) => curto(m.message, 140) },
      ],
      resumo: (ls) => [
        { rotulo: 'Mensagens', valor: ls.length, dica: 'no período' },
        { rotulo: 'Da equipe', valor: ls.filter((m) => m.sender_type === 'admin').length, dica: 'respostas' },
        { rotulo: 'Dos assinantes', valor: ls.filter((m) => m.sender_type !== 'admin').length, dica: 'perguntas e retornos' },
        { rotulo: 'Chamados', valor: new Set(ls.map((m) => m.ticket_id)).size, dica: 'com conversa' },
      ],
    },
  ];
}
