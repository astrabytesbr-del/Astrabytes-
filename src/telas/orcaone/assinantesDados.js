import { rpcOO, funcaoOO, tabelaOO } from '../../integracoes/orcaoneAdmin.js';
import { fichaDaConta, exigirSessao, clienteOrcaone } from '../../integracoes/orcaone.js';
import { qtd } from '../../dados/texto.js';

/* =========================================================
   ASSINANTES DO ORCAONE — leituras e escritas da tela
   =========================================================
   Tudo AO VIVO, pelas mesmas RPCs/edges do painel admin do
   OrcaOne (UsersTab, UserDetailsModal, UserNotesSection,
   useUserActivities). Nada daqui vai para o store do AstraBytes.

   Lista ........ get_admin_users_list + get_admin_users_count (área "suporte")
   Ficha ........ get_admin_user_details (via fichaDaConta)
   Notas ........ get_user_notes  /  insert em user_notes (RLS de admin)
   Atividades ... get_user_activities + count_user_activities
   Senha ........ admin_get_password_reset_info + auth.resetPasswordForEmail
   ========================================================= */

export const POR_PAGINA = 20;
/* Filtros que a RPC da lista não sabe fazer (suspenso, sem uso,
   em teste) rodam aqui sobre as contas mais novas. */
export const JANELA = 500;
/* "Em teste" precisa da ficha de cada conta (a lista não traz o
   fim do teste): conferimos só as mais novas. */
export const CONFERIR_TESTE = 60;
export const DIAS_SEM_USO = 30;

const DIA = 864e5;
const PRO = ['pro', 'orca', 'premium'];

export const SITUACOES = [
  { value: '', label: 'Todas as situações' },
  { value: 'teste', label: 'Em teste' },
  { value: 'pagante', label: 'Pagante' },
  { value: 'gratis', label: 'Grátis' },
  { value: 'suspenso', label: 'Suspenso' },
  { value: 'semuso', label: `Sem uso há ${DIAS_SEM_USO} dias` },
];
export const PLANOS = [
  { value: '', label: 'Todos os planos' },
  { value: 'free', label: 'Grátis' },
  { value: 'pro', label: 'Pro' },
];

export const ehPro = (plano) => PRO.includes(plano);
export const suspensa = (status, sub) => status === 'suspended' || sub?.is_suspended === true;
export const testeAtivo = (iso) => Boolean(iso && new Date(iso).getTime() > Date.now());
export const diasAte = (iso) => Math.ceil((new Date(iso).getTime() - Date.now()) / DIA);
const semUso = (l) => !l.last_activity_at || Date.now() - new Date(l.last_activity_at).getTime() > DIAS_SEM_USO * DIA;

/** Situação de uma linha da lista (+ ficha, quando já lida). */
export function situacaoDaLinha(l, ficha) {
  if (suspensa(l.subscription_status, ficha?.subscription)) return ['Suspenso', 'coral'];
  if (ehPro(l.plan_type)) {
    if (l.subscription_status === 'past_due') return ['Pagamento atrasado', 'orange'];
    if (l.subscription_status === 'canceled') return ['Pro cancelado', 'gray'];
    return ['Pagante', 'green'];
  }
  if (ficha && testeAtivo(ficha.trial_ends_at)) return [`Em teste · ${diasAte(ficha.trial_ends_at)} ${qtd(diasAte(ficha.trial_ends_at), 'dia', 'dias')}`, 'purple'];
  return ['Grátis', 'gray'];
}

const argsFiltro = ({ busca, plano }) => ({ p_search: busca?.trim() || null, p_plan_filter: plano || null, p_date_from: null, p_date_to: null });

async function lerLista(args, limite, offset) {
  const linhas = await rpcOO('get_admin_users_list', { p_limit: limite, p_offset: offset, ...args }, 'suporte');
  return linhas || [];
}

/** Lê a ficha de várias contas, poucas por vez (cache de 60 s do orcaone.js). */
export async function fichasDe(ids, simultaneas = 6) {
  const fichas = {};
  const fila = [...ids];
  async function trabalhador() {
    while (fila.length) {
      const id = fila.shift();
      try { fichas[id] = await fichaDaConta(id); } catch { fichas[id] = null; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(simultaneas, ids.length) }, trabalhador));
  return fichas;
}

/**
 * Uma página da lista. Sem filtro de situação (ou "pagante"), a
 * paginação é do servidor. Com "suspenso", "sem uso", "em teste"
 * ou "grátis", lemos as JANELA contas mais novas e filtramos aqui.
 * Retorna { linhas, total, fichas, recorte } — `recorte` explica
 * quando o filtro não olhou a base inteira.
 */
export async function listarAssinantes({ busca, plano, situacao, pagina }) {
  const offset = (pagina - 1) * POR_PAGINA;
  const conflito = (situacao === 'pagante' && plano === 'free') || (['teste', 'gratis'].includes(situacao) && plano === 'pro');
  if (conflito) return { linhas: [], total: 0, fichas: {}, recorte: null };

  if (!situacao || situacao === 'pagante') {
    const args = argsFiltro({ busca, plano: situacao === 'pagante' ? 'pro' : plano });
    const [linhas, total] = await Promise.all([
      lerLista(args, POR_PAGINA, offset),
      rpcOO('get_admin_users_count', args, 'suporte'),
    ]);
    // Grátis visíveis: a ficha diz se está em teste (a lista não traz).
    const fichas = await fichasDe(linhas.filter((l) => !ehPro(l.plan_type) && !suspensa(l.subscription_status)).map((l) => l.user_id));
    return { linhas, total: Number(total) || 0, fichas, recorte: null };
  }

  const args = argsFiltro({ busca, plano: ['teste', 'gratis'].includes(situacao) ? 'free' : plano });
  const [janela, totalBase] = await Promise.all([lerLista(args, JANELA, 0), rpcOO('get_admin_users_count', args, 'suporte')]);
  let recorte = Number(totalBase) > JANELA ? `Filtro aplicado nas ${JANELA} contas mais novas (de ${totalBase}).` : null;
  let filtradas;
  let fichas = {};
  if (situacao === 'suspenso') filtradas = janela.filter((l) => suspensa(l.subscription_status));
  else if (situacao === 'semuso') filtradas = janela.filter((l) => !suspensa(l.subscription_status) && semUso(l));
  else {
    const candidatas = janela.filter((l) => !ehPro(l.plan_type) && !suspensa(l.subscription_status));
    const conferir = candidatas.slice(0, CONFERIR_TESTE);
    if (candidatas.length > CONFERIR_TESTE) recorte = `Teste grátis conferido nas ${CONFERIR_TESTE} contas grátis mais novas (de ${candidatas.length}) — a lista do OrcaOne não traz o fim do teste.`;
    fichas = await fichasDe(conferir.map((l) => l.user_id));
    const emTeste = (l) => testeAtivo(fichas[l.user_id]?.trial_ends_at);
    filtradas = conferir.filter((l) => (situacao === 'teste' ? emTeste(l) : !emTeste(l)));
  }
  const linhas = filtradas.slice(offset, offset + POR_PAGINA);
  if (situacao !== 'teste' && situacao !== 'gratis') {
    fichas = await fichasDe(linhas.filter((l) => !ehPro(l.plan_type) && !suspensa(l.subscription_status)).map((l) => l.user_id));
  }
  return { linhas, total: filtradas.length, fichas, recorte };
}

/** Os quatro números do alto: todos, pagantes, grátis, novos em 30 dias. */
export async function contagens() {
  const base = { p_search: null, p_plan_filter: null, p_date_from: null, p_date_to: null };
  const desde = new Date(Date.now() - 30 * DIA).toISOString();
  const [todos, pro, gratis, novos] = await Promise.all([
    rpcOO('get_admin_users_count', base, 'suporte'),
    rpcOO('get_admin_users_count', { ...base, p_plan_filter: 'pro' }, 'suporte'),
    rpcOO('get_admin_users_count', { ...base, p_plan_filter: 'free' }, 'suporte'),
    rpcOO('get_admin_users_count', { ...base, p_date_from: desde }, 'suporte'),
  ]);
  return { todos: Number(todos) || 0, pro: Number(pro) || 0, gratis: Number(gratis) || 0, novos: Number(novos) || 0 };
}

/* ---------- ficha ---------- */
export const lerFicha = (id) => fichaDaConta(id, { forcar: true });

export async function lerNotas(id) {
  return (await rpcOO('get_user_notes', { p_user_id: id }, 'suporte')) || [];
}

/** Igual ao painel (useUserNotes.addNote): insert direto, RLS "Admins can manage user notes". */
export async function gravarNota(id, nota, fixar = false) {
  const eu = await exigirSessao();
  const { error } = await tabelaOO('user_notes').insert({ user_id: id, admin_id: eu.id, note: nota, is_pinned: fixar });
  if (error) throw new Error(error.message);
}

export async function fixarNota(notaId, fixar) {
  const { error } = await tabelaOO('user_notes').update({ is_pinned: fixar }).eq('id', notaId);
  if (error) throw new Error(error.message);
}

export const ATIVIDADES_POR_VEZ = 15;
export async function lerAtividades(id, quantas = ATIVIDADES_POR_VEZ) {
  const filtro = { p_user_id: id, p_email_search: null, p_entity: null, p_action: null, p_status: null, p_date_from: null, p_date_to: null };
  const [itens, total] = await Promise.all([
    rpcOO('get_user_activities', { p_limit: quantas, p_offset: 0, ...filtro }, 'suporte'),
    rpcOO('count_user_activities', filtro, 'suporte').catch(() => null),
  ]);
  return { itens: itens || [], total: total == null ? null : Number(total) };
}

/* Rótulos do painel (useUserActivities). */
const ENTIDADE = {
  quote: 'Orçamento', quotes: 'Orçamento', client: 'Cliente', clients: 'Cliente', receipt: 'Recibo', receipts: 'Recibo',
  profile: 'Perfil', profiles: 'Perfil', item_library: 'Catálogo', cost_profile: 'Perfil de custo', cost_profiles: 'Perfil de custo',
  appointment: 'Agendamento', appointments: 'Agendamento', order: 'Pedido', orders: 'Pedido', coupon: 'Cupom', coupons: 'Cupom',
  payment: 'Pagamento', payment_records: 'Pagamento', subscription: 'Assinatura', user: 'Conta',
};
const ACAO = {
  created: 'Criou', updated: 'Atualizou', deleted: 'Excluiu', bulk_deleted: 'Excluiu em massa', sent: 'Enviou', approved: 'Aprovou',
  rejected: 'Recusou', viewed: 'Visualizou', login: 'Entrou', logout: 'Saiu', cancelled: 'Cancelou', confirmed: 'Confirmou',
  completed: 'Concluiu', no_show: 'Não compareceu', rescheduled: 'Reagendou', status_changed: 'Mudou a situação',
  payment_updated: 'Atualizou pagamento', payment_registered: 'Registrou pagamento', payment_reversed: 'Estornou pagamento',
  stock_adjusted: 'Ajustou estoque', admin_cancel_subscription: 'Admin cancelou a assinatura', admin_update_email: 'Admin trocou o e-mail',
};
export const rotuloEntidade = (e) => ENTIDADE[e] || e;
export const rotuloAcao = (a) => ACAO[a] || a;

/* ---------- ações (sempre chamadas dentro de acaoOO) ---------- */

/** Pedido de troca de senha — o mesmo fluxo do painel ("Enviar reset"). */
export async function mandarTrocaDeSenha(id) {
  const info = await rpcOO('admin_get_password_reset_info', { p_user_id: id }, 'suporte');
  const email = info?.email;
  if (!email) throw new Error('A conta não tem e-mail no OrcaOne.');
  const base = import.meta.env.VITE_ORCAONE_APP_URL;
  const { error } = await clienteOrcaone().auth.resetPasswordForEmail(email, base ? { redirectTo: `${String(base).replace(/\/$/, '')}/update-password` } : undefined);
  if (error) throw new Error(error.message);
}

export const trocarEmail = (id, novo) => funcaoOO('admin-update-user-email', { user_id: id, new_email: novo.trim().toLowerCase() }, 'suporte');
export const cancelarAssinatura = (id, modo) => funcaoOO('admin-cancel-subscription', { user_id: id, mode: modo }, 'financeiro');

/* Nova conta: a edge admin-create-user cria conta DA EQUIPE (admin),
   com áreas e capacidades — é o que o painel do OrcaOne faz
   (AdminAreaManager). Assinante se cadastra sozinho no app. */
export const AREAS_OO = [
  { value: 'suporte', label: 'Suporte e assinantes' },
  { value: 'financeiro', label: 'Financeiro' },
  { value: 'crescimento', label: 'Crescimento' },
  { value: 'conformidade', label: 'Auditoria e LGPD' },
  { value: 'manutencao', label: 'Manutenção' },
];
export const CAPACIDADES_OO = [
  { value: 'reveal_data', label: 'Revelar dados', descricao: 'Ver PIX e nome de cliente sem máscara' },
  { value: 'delete_accounts', label: 'Excluir e suspender contas', descricao: 'Remoção definitiva' },
  { value: 'export_data', label: 'Exportar dados', descricao: 'Baixar dados em massa' },
  { value: 'manage_admins', label: 'Gerir admins', descricao: 'Criar e promover administradores' },
  { value: 'manage_flags', label: 'Ligar e desligar recursos', descricao: 'Feature flags' },
  { value: 'impersonate', label: 'Entrar na conta de alguém', descricao: 'Só pelo painel do OrcaOne' },
];
export function criarConta({ nome, email, superAdmin, niveis, capacidades }) {
  const grants = Object.entries(niveis).filter(([, n]) => n !== 'none').map(([area, level]) => ({ area, level }));
  return funcaoOO('admin-create-user', { email: email.trim(), name: nome.trim(), super: superAdmin, grants, capabilities: capacidades }, 'manutencao');
}
