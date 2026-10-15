import { useEffect, useRef } from 'react';
import { rpcOO, tabelaOO, erroOO, acaoOO, useConsultaOO } from '../../integracoes/orcaoneAdmin.js';
import { exigirSessao } from '../../integracoes/orcaone.js';

/* =========================================================
   SEGURANÇA DO ORCAONE — leituras, ações e humanização
   =========================================================
   Quem é admin (super ou por área), o registro de ações
   administrativas, a auditoria de orçamentos e o "quem
   consultou a auditoria de quem". Tudo lido ao vivo; nada de
   dado de assinante vai para o store do AstraBytes.

   LGPD (CLAUDE.md do OrcaOne, "Client-name minimization"):
   o `summary` de evento de orçamento embute o nome do cliente
   final — aqui ele NUNCA aparece. O orçamento é citado pelo
   código curto (O-A1B2) e campos com nome/contato/PIX vêm
   mascarados. Revelar nome completo continua só no OrcaOne,
   para quem tem a capacidade "Revelar dados".
   ========================================================= */

export const AREAS_OO = [
  { value: 'suporte', label: 'Suporte e assinantes', hint: 'Assinantes, chamados, atividades' },
  { value: 'financeiro', label: 'Financeiro', hint: 'Receita, cobranças, cancelamentos' },
  { value: 'crescimento', label: 'Crescimento', hint: 'Métricas, funil, anúncios' },
  { value: 'conformidade', label: 'Conformidade', hint: 'Auditoria e LGPD' },
  { value: 'manutencao', label: 'Manutenção', hint: 'Sistema, recursos, admins' },
];
export const nomeArea = (a) => AREAS_OO.find((x) => x.value === a)?.label || a;

export const CAPACIDADES_OO = [
  { value: 'impersonate', label: 'Entrar na conta de um assinante', hint: 'Só pelo painel do OrcaOne' },
  { value: 'reveal_data', label: 'Revelar dados', hint: 'Ver PIX e nome de cliente sem máscara' },
  { value: 'delete_accounts', label: 'Excluir contas e dados', hint: 'Remoção definitiva' },
  { value: 'export_data', label: 'Exportar dados', hint: 'Baixar dados em massa' },
  { value: 'manage_admins', label: 'Gerir admins', hint: 'Criar e promover administradores' },
  { value: 'manage_flags', label: 'Ligar e desligar recursos', hint: 'Recursos e beta' },
];

/**
 * useConsultaOO que RELÊ depois de invalidarOO. O hook base só lê
 * quando a chave/conexão muda; depois de uma ação, o cache some e a
 * tela ficaria parada em "Lendo…". (Pedido no relatório: levar isso
 * para o próprio useConsultaOO.)
 */
export function useLeituraOO(chave, carregar, opcoes = {}) {
  const d = useConsultaOO(chave, carregar, opcoes);
  const ativo = opcoes.ativo ?? true;
  const visto = useRef('');
  useEffect(() => {
    // Quando chave/conexão/ativo acabaram de mudar, quem lê é o hook base.
    const marca = `${chave}|${d.conexao}|${ativo}`;
    if (visto.current !== marca) { visto.current = marca; return; }
    if (ativo && d.conexao === 'open' && d.em == null && !d.carregando && !d.erro) d.recarregar();
  }); // eslint-disable-line react-hooks/exhaustive-deps
  return d;
}

/* ---------- LGPD: minimização ---------- */
export const refCurto = (id, prefixo = 'O') => (id ? `${prefixo}-${String(id).replace(/-/g, '').slice(0, 4).toUpperCase()}` : '—');
export function mascararNome(n) {
  const partes = String(n || '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '—';
  return partes.length === 1 ? `${partes[0][0]}.` : `${partes[0]} ${partes[partes.length - 1][0]}.`;
}
const SENSIVEL = /client|cliente|customer|contato|nome|name|phone|telefone|whats|email|e_mail|pix|cpf|cnpj|document|address|endereco|cep/i;
const EH_NOME = /name|nome/i;
/** Valor de um campo pronto para mostrar, com máscara quando é dado pessoal. */
export function valorSeguro(chave, v) {
  if (v == null || v === '') return '—';
  if (SENSIVEL.test(chave)) return typeof v === 'string' && EH_NOME.test(chave) ? mascararNome(v) : '•••';
  if (typeof v === 'object') return Array.isArray(v) ? `${v.length} item(ns)` : '{…}';
  if (typeof v === 'boolean') return v ? 'sim' : 'não';
  const s = String(v);
  return s.length > 48 ? `${s.slice(0, 48)}…` : s;
}

/* ---------- rótulos ---------- */
const CAMPO = {
  status: 'Situação', total: 'Total', total_value: 'Total', client_name: 'Cliente', client_phone: 'Telefone do cliente', client_email: 'E-mail do cliente',
  title: 'Título', valid_until: 'Validade', discount: 'Desconto', items: 'Itens', payment_status: 'Pagamento', deleted_at: 'Excluído em', notes: 'Observações',
};
export const nomeCampo = (c) => CAMPO[c] || c.replace(/_/g, ' ');
export const ACAO_ORCAMENTO = {
  'quote.created': ['Criado', 'green'], 'quote.updated': ['Atualizado', 'blue'], 'quote.items_changed': ['Itens alterados', 'blue'],
  'quote.status_changed': ['Situação mudou', 'purple'], 'quote.payment_status_changed': ['Pagamento', 'orange'],
  'quote.deleted': ['Excluído', 'coral'], 'quote.restored': ['Restaurado', 'green'], 'quote.approved_by_client': ['Aprovado pelo cliente', 'green'],
  'quote.rejected_by_client': ['Recusado pelo cliente', 'coral'], 'quote.signed': ['Assinado', 'green'], 'quote.link_copied': ['Link copiado', 'gray'],
  'quote.whatsapp_opened': ['Aberto no WhatsApp', 'gray'], 'quote.viewed_public': ['Visto pelo cliente', 'blue'], 'quote.pdf_generated': ['PDF gerado', 'gray'],
  'payment.confirmed': ['Pago', 'green'], 'payment.marked_paid_manual': ['Pago (manual)', 'orange'], 'payment.failed': ['Falha no pagamento', 'coral'],
};
export const QUEM_FEZ = {
  user: 'Assinante', admin: 'Admin', public_client: 'Cliente (link público)', system: 'Sistema', webhook: 'Integração automática', support_impersonation: 'Suporte (dentro da conta)',
};
export const ACAO_ADMIN = {
  role_granted: 'Virou super admin', role_revoked: 'Deixou de ser super admin', role_changed: 'Papel mudou',
  add_admin: 'Adicionou admin', remove_admin: 'Removeu admin',
  flag_created: 'Criou recurso', flag_updated: 'Mudou recurso', flag_deleted: 'Excluiu recurso',
  create_flag: 'Criou recurso', update_flag: 'Mudou recurso', delete_flag: 'Excluiu recurso',
  toggle_flag_all: 'Ligou/desligou recurso para todos', toggle_flag_admin: 'Ligou/desligou recurso para admins',
  announcement_created: 'Publicou aviso', announcement_updated: 'Mudou aviso', announcement_deleted: 'Excluiu aviso',
  impersonate_user: 'Entrou na conta de um assinante', impersonate: 'Entrou na conta de um assinante',
  motivo_registrado: 'Motivo registrado',
};
export const ENTIDADE_ADMIN = { user_role: 'Admins', feature_flag: 'Recursos', announcement: 'Avisos', user: 'Contas' };

/* ---------- leituras ---------- */
const tabela = async (q, area) => { const { data, error } = await q; if (error) throw erroOO(error, area); return data || []; };

/** Super admins (user_roles) + admins por área (admin_area_grants), juntos por pessoa. */
export async function carregarAdmins() {
  const eu = await exigirSessao();
  const [supers, grants] = await Promise.all([
    rpcOO('get_admin_users', {}, 'manutencao'),
    // `level` só existe depois da migração 20260721000009 — sem ela, todo grant é "gerir".
    tabela(tabelaOO('admin_area_grants').select('user_id, area, level, created_at'), 'manutencao')
      .catch(() => tabela(tabelaOO('admin_area_grants').select('user_id, area, created_at'), 'manutencao')),
  ]);
  const porId = new Map();
  (supers || []).forEach((s) => porId.set(s.user_id, { user_id: s.user_id, email: s.email, super: true, desde: s.created_at, areas: {} }));
  grants.forEach((g) => {
    const a = porId.get(g.user_id) || { user_id: g.user_id, email: null, super: false, desde: g.created_at, areas: {} };
    a.areas[g.area] = g.level || 'manage';
    porId.set(g.user_id, a);
  });
  // Admin só por área não aparece em get_admin_users: o e-mail vem da ficha.
  await Promise.all([...porId.values()].filter((a) => !a.email).map(async (a) => {
    try { const f = await rpcOO('get_admin_user_details', { p_user_id: a.user_id }); a.email = f?.email || null; } catch { /* fica o código */ }
  }));
  const lista = [...porId.values()].sort((x, y) => Number(y.super) - Number(x.super) || String(x.email).localeCompare(String(y.email)));
  return { eu: eu.id, lista };
}

export const carregarCapacidades = (userId) => rpcOO('admin_user_capabilities', { p_user_id: userId }, 'manutencao')
  .then((r) => (r || []).map((x) => x.capability));

export const carregarRegistro = (tipo) => rpcOO('get_admin_audit_logs', { p_limit: 200, p_offset: 0, p_entity_type: tipo || null }, 'manutencao');

/** Saúde da auditoria + jobs de retenção. Cada metade pode faltar sem derrubar a outra. */
export async function carregarSaudeAuditoria() {
  const [saude, jobs] = await Promise.allSettled([
    rpcOO('get_admin_audit_health', { p_dias: 7 }, 'conformidade'),
    rpcOO('admin_retention_jobs_status', {}, 'manutencao'),
  ]);
  if (saude.status === 'rejected' && jobs.status === 'rejected') throw saude.reason;
  return {
    saude: saude.status === 'fulfilled' ? saude.value : null,
    erroSaude: saude.status === 'rejected' ? saude.reason.message : '',
    jobs: jobs.status === 'fulfilled' ? jobs.value || [] : null,
    erroJobs: jobs.status === 'rejected' ? jobs.reason.message : '',
  };
}

export const carregarAcessos = () => rpcOO('admin_access_history', { p_limit: 200 }, 'conformidade');

export async function buscarPessoa(email) {
  const r = await rpcOO('find_user_by_email', { p_email: email.trim() }, 'manutencao');
  return (r || [])[0] || null;
}

/* ---------- ações (sempre com acaoOO) ---------- */
/** Grava o motivo no registro do OrcaOne (não fatal: a ação já aconteceu). */
async function registrarMotivo(entidade, id, motivo, extra = {}) {
  try { await rpcOO('log_admin_action', { p_action_type: 'motivo_registrado', p_entity_type: entidade, p_entity_id: id, p_old_value: null, p_new_value: null, p_metadata: { motivo, via: 'AstraBytes', ...extra } }); } catch { /* segue */ }
}

export const concederArea = (adm, area, nivel) => acaoOO({
  texto: `deu a área "${nomeArea(area)}" (${nivel === 'view' ? 'só ver' : 'pode agir'}) para ${adm.email || refCurto(adm.user_id, 'U')}`,
  executar: () => rpcOO('grant_admin_area', { p_user_id: adm.user_id, p_area: area, p_level: nivel }, 'manutencao'),
  invalidar: ['seg:admins', 'seg:registro'],
});

export const revogarArea = (adm, area, motivo) => acaoOO({
  texto: `tirou a área "${nomeArea(area)}" de ${adm.email || refCurto(adm.user_id, 'U')} — motivo: ${motivo}`,
  executar: async () => { await rpcOO('revoke_admin_area', { p_user_id: adm.user_id, p_area: area }, 'manutencao'); await registrarMotivo('admin_area', adm.user_id, motivo, { area, acao: 'revogou' }); },
  invalidar: ['seg:admins', 'seg:registro'],
});

export const tornarSuper = (adm, motivo) => acaoOO({
  texto: `tornou ${adm.email || refCurto(adm.user_id, 'U')} super admin — motivo: ${motivo}`,
  executar: async () => { await rpcOO('add_admin_role', { p_user_id: adm.user_id }, 'manutencao'); await registrarMotivo('user_role', adm.user_id, motivo, { acao: 'tornou super admin' }); },
  invalidar: ['seg:admins', 'seg:registro'],
});

export function tirarSuper(adm, motivo, eu) {
  if (adm.user_id === eu) return Promise.reject(new Error('Você não pode tirar o seu próprio acesso de super admin.'));
  return acaoOO({
    texto: `tirou o super admin de ${adm.email || refCurto(adm.user_id, 'U')} — motivo: ${motivo}`,
    executar: async () => {
      try { await rpcOO('remove_admin_role', { p_user_id: adm.user_id }, 'manutencao'); } catch (e) {
        if (/your own/i.test(e.message)) throw new Error('Você não pode tirar o seu próprio acesso de super admin.');
        if (/last admin/i.test(e.message)) throw new Error('Não dá para tirar o último super admin do OrcaOne.');
        throw e;
      }
      await registrarMotivo('user_role', adm.user_id, motivo, { acao: 'tirou super admin' });
    },
    invalidar: ['seg:admins', 'seg:registro'],
  });
}

export const mudarCapacidade = (adm, cap, dar, motivo) => acaoOO({
  texto: `${dar ? 'deu' : 'tirou'} "${CAPACIDADES_OO.find((c) => c.value === cap)?.label || cap}" ${dar ? 'para' : 'de'} ${adm.email || refCurto(adm.user_id, 'U')}${motivo ? ` — motivo: ${motivo}` : ''}`,
  executar: async () => {
    await rpcOO(dar ? 'grant_capability' : 'revoke_capability', { p_user_id: adm.user_id, p_cap: cap }, 'manutencao');
    if (motivo) await registrarMotivo('admin_capability', adm.user_id, motivo, { capacidade: cap, acao: dar ? 'deu' : 'tirou' });
  },
  invalidar: [`seg:caps:${adm.user_id}`, 'seg:registro'],
});

/** Abrir a auditoria de um orçamento deixa rastro no OrcaOne ("quem consultou de quem"). */
export function registrarConsulta(ownerId, quoteId, motivo) {
  if (!ownerId) return Promise.resolve();
  return acaoOO({
    texto: `consultou a auditoria do orçamento ${refCurto(quoteId)}`,
    executar: () => rpcOO('log_admin_audit_access', { p_target_user: ownerId, p_reason: motivo || `auditoria do orçamento ${refCurto(quoteId)} (AstraBytes)` }, 'conformidade'),
    invalidar: ['seg:acessos'],
  }).catch(() => { /* consulta segue mesmo sem o rastro */ });
}

/** Resumo legível de uma linha de admin_audit_logs (sem dado de cliente final). */
export function resumoRegistro(l, nomeDe) {
  const n = l.new_value || {}; const o = l.old_value || {}; const m = l.metadata || {};
  if (l.entity_type === 'feature_flag') {
    const nome = n.name || o.name || n.key || o.key || l.entity_id;
    const mud = [];
    if ('enabled_for_all' in n && n.enabled_for_all !== o.enabled_for_all) mud.push(n.enabled_for_all ? 'ligado para todos' : 'desligado para todos');
    if ('enabled_for_admin' in n && n.enabled_for_admin !== o.enabled_for_admin) mud.push(n.enabled_for_admin ? 'ligado para admins' : 'desligado para admins');
    return `${nome}${mud.length ? ` · ${mud.join(', ')}` : ''}`;
  }
  if (l.entity_type === 'user_role' || l.entity_type === 'admin_area' || l.entity_type === 'admin_capability') {
    const quem = nomeDe(l.entity_id) || o.email || refCurto(l.entity_id, 'U');
    return `${quem}${m.motivo ? ` · motivo: ${m.motivo}` : ''}${m.area ? ` · área ${nomeArea(m.area)}` : ''}`;
  }
  if (l.entity_type === 'announcement') return valorSeguro('conteudo', n.content || o.content || '');
  return m.motivo ? `motivo: ${m.motivo}` : refCurto(l.entity_id, 'R');
}
