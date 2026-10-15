import { useSyncExternalStore } from 'react';
import { createClient } from '@supabase/supabase-js';
import { store, CURRENT_USER, registrar, COLUNA_FINAL, concluida, moverTarefa } from '../dados/store.js';
import { horaAgora, dataRelativa } from '../dados/datas.js';

/* =========================================================
   ORCAONE — chamados dos clientes no suporte do RainByte
   =========================================================
   O OrcaOne continua sendo a fonte da verdade: os chamados
   vivem nas tabelas `support_tickets` e `support_messages` do
   Supabase DELE. O RainByte entra lá com uma conta de admin
   (área "suporte") e usa só o que essa conta já pode:

     ler   → RPC get_admin_support_tickets (traz e-mail e empresa)
             + support_messages (RLS "Admins can manage all messages")
     falar → insert em support_messages, sender_type 'admin'
             (o cliente vê no app, com o contador de não lidas)
     status→ update em support_tickets (Resolver/Reabrir daqui)

   Nenhuma mudança no banco do OrcaOne, nenhuma service_role no
   navegador: chave pública + login. A sessão fica guardada à
   parte (storageKey próprio), sem misturar com o login do app.

   Sem Realtime nessas tabelas no OrcaOne → leitura a cada 15 s
   (só na aba líder), com a aba visível.
   ========================================================= */

const URL_OO = import.meta.env.VITE_ORCAONE_URL || '';
const CHAVE_OO = import.meta.env.VITE_ORCAONE_ANON_KEY || '';
export const EMAIL_PADRAO_OO = import.meta.env.VITE_ORCAONE_EMAIL || '';
export const orcaoneReady = Boolean(URL_OO && CHAVE_OO);
export const CANAL_OO = 'OrcaOne';

const oo = orcaoneReady
  ? createClient(URL_OO, CHAVE_OO, { auth: { storageKey: 'rbneo-orcaone-auth', persistSession: true, autoRefreshToken: true } })
  : null;

/* ---------- estado observável ---------- */
let estado = { conexao: orcaoneReady ? 'verificando' : 'off', conta: '', erro: '', sync: null };
const ouvintes = new Set();
function mudar(p) {
  const novo = { ...estado, ...p };
  if (Object.keys(novo).every((k) => novo[k] === estado[k])) return;
  estado = novo;
  ouvintes.forEach((fn) => fn());
}
export const useOrcaone = () => useSyncExternalStore((fn) => { ouvintes.add(fn); return () => ouvintes.delete(fn); }, () => estado);

export const ROTULO_OO = {
  off: ['Não configurado', 'gray'], verificando: ['Verificando…', 'gray'], 'sem-login': ['Falta entrar', 'orange'],
  'sem-permissao': ['Conta sem acesso ao suporte', 'coral'], offline: ['OrcaOne fora do ar', 'coral'], open: ['Sincronizando', 'green'],
};

/* ---------- mapas entre os dois mundos ---------- */
const STATUS_DO_OO = { open: 'aguardando', in_progress: 'andamento', waiting: 'andamento', resolved: 'resolvido', closed: 'resolvido' };
const PRIORIDADE_DO_OO = { urgent: 'alta', high: 'alta', medium: 'media', low: 'baixa' };
const CATEGORIA_DO_OO = { technical: 'Problema técnico', billing: 'Cobrança e plano', bug: 'Erro no sistema', feature_request: 'Sugestão', other: 'Outro assunto' };
const dataHora = (iso) => {
  const d = new Date(iso);
  return { data: d.toLocaleDateString('pt-BR'), hora: d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), em: d.getTime() };
};
const clientePorEmail = (email) => store.list('clientes').find((c) => c.email && c.email.toLowerCase() === String(email || '').toLowerCase());

/* Status que já está igual nos dois lados — para saber se uma
   mudança no store veio DAQUI (e precisa subir) ou do OrcaOne. */
const statusSincronizado = new Map();   // chamado.id → status do store
const pendente = new Map();             // chamado.id → { status, ate } subindo agora

/* ---------- sessão ---------- */
async function contaAtual() {
  if (!oo) return null;
  const { data } = await oo.auth.getSession();
  return data?.session?.user || null;
}

export async function entrarOrcaone(email, senha) {
  if (!oo) throw new Error('OrcaOne não configurado (.env.local)');
  const { error } = await oo.auth.signInWithPassword({ email, password: senha });
  if (error) throw new Error(error.message === 'Invalid login credentials' ? 'E-mail ou senha não conferem.' : error.message);
  mudar({ conexao: 'verificando', erro: '' });
  await sincronizarOrcaone();
}

export async function sairOrcaone() {
  if (oo) { try { await oo.auth.signOut(); } catch { /* segue */ } }
  mudar({ conexao: 'sem-login', conta: '' });
}

/* ---------- entrada ---------- */
let rodando = null;
export function sincronizarOrcaone() {
  if (!oo) return Promise.resolve(0);
  if (rodando) return rodando;
  rodando = (async () => {
    try {
      const user = await contaAtual();
      if (!user) { mudar({ conexao: 'sem-login', conta: '' }); return 0; }

      const { data: tickets, error } = await oo.rpc('get_admin_support_tickets', { p_limit: 200, p_offset: 0 });
      if (error) {
        const negado = /denied|permiss|admin|area|área/i.test(error.message || '');
        mudar({ conexao: negado ? 'sem-permissao' : 'offline', conta: user.email, erro: error.message });
        return 0;
      }
      const ids = (tickets || []).map((t) => t.id);
      let mensagens = [];
      if (ids.length) {
        const r = await oo.from('support_messages').select('id, ticket_id, sender_type, sender_id, message, attachments, created_at')
          .in('ticket_id', ids).order('created_at', { ascending: true }).limit(5000);
        if (r.error) { mudar({ conexao: 'offline', erro: r.error.message }); return 0; }
        mensagens = r.data || [];
      }
      const novas = ingerir(tickets || [], mensagens, user.id);
      const antes = estado.conexao;
      mudar({ conexao: 'open', conta: user.email, erro: '', sync: Date.now() });
      // Acabou de conectar (login, ou o OrcaOne voltou): lê os alertas já.
      if (antes !== 'open') setTimeout(() => rotinaLenta(), 0);
      return novas;
    } catch (e) {
      mudar({ conexao: 'offline', erro: e?.message || String(e) });
      return 0;
    } finally { rodando = null; }
  })();
  return rodando;
}

let primeira = true;
function ingerir(tickets, mensagens, meuId) {
  const porTicket = new Map();
  mensagens.forEach((m) => { if (!porTicket.has(m.ticket_id)) porTicket.set(m.ticket_id, []); porTicket.get(m.ticket_id).push(m); });
  const vistas = new Set(store.list('falas').filter((f) => f.oo_id).map((f) => f.oo_id));
  let novas = 0;

  tickets.forEach((t) => {
    const status = STATUS_DO_OO[t.status] || 'aguardando';
    let ch = store.list('chamados').find((c) => c.oo_id === t.id);
    const aberto = dataHora(t.created_at);
    const cli = clientePorEmail(t.user_email);
    const dados = {
      canal: CANAL_OO, oo_id: t.id, oo_user: t.user_id, oo_categoria: t.category, email: t.user_email || '', contato: t.user_business_name || t.user_email || 'Cliente OrcaOne',
      assunto: t.subject, prioridade: PRIORIDADE_DO_OO[t.priority] || 'media', categoria: CATEGORIA_DO_OO[t.category] || 'Outro assunto',
      status,
    };
    if (!ch) {
      ch = store.insert('chamados', {
        codigo: `OO-${t.id.slice(0, 6).toUpperCase()}`, cliente_id: cli?.id || null, aberto: `${aberto.data} ${aberto.hora}`,
        nao_lidas: 0, responsavel_id: null, tarefa_id: null, ...dados,
      });
      // Bug e sugestão do cliente já nascem como trabalho do time.
      if (status !== 'resolvido' && ['bug', 'feature_request'].includes(t.category)) tarefaDoChamado(ch, t);
    } else {
      // Resolver/Reabrir daqui ainda subindo: o OrcaOne pode responder
      // com o status antigo por alguns segundos — não desfaz o clique.
      const p = pendente.get(ch.id);
      if (p && Date.now() < p.ate && p.status !== status) delete dados.status;
      else pendente.delete(ch.id);
      const muda = Object.keys(dados).some((k) => ch[k] !== dados[k]);
      if (muda) {
        if (dados.status) statusSincronizado.set(ch.id, dados.status);   // veio de lá: não sobe de volta
        ch = store.update('chamados', ch.id, dados);
      }
    }
    statusSincronizado.set(ch.id, ch.status);

    // A descrição do chamado é a primeira fala do cliente.
    const chaveDesc = `t:${t.id}`;
    if (!vistas.has(chaveDesc)) {
      store.insert('falas', { chamado_id: ch.id, de: 'deles', texto: t.description || t.subject, hora: aberto.hora, em: aberto.em, oo_id: chaveDesc });
      vistas.add(chaveDesc);
    }

    let deles = 0;
    (porTicket.get(t.id) || []).forEach((m) => {
      if (vistas.has(m.id)) return;
      const q = dataHora(m.created_at);
      const nossa = m.sender_type === 'admin';
      // Resposta que saiu daqui: a bolha já existe, só ganha o id.
      if (nossa) {
        const local = store.list('falas').find((f) => f.chamado_id === ch.id && f.de === 'nossa' && !f.oo_id && f.texto === m.message);
        if (local) { store.update('falas', local.id, { oo_id: m.id, envio: 'enviada' }); vistas.add(m.id); return; }
      }
      const anexos = Array.isArray(m.attachments) && m.attachments.length
        ? m.attachments.map((a, i) => ({ index: i, nome: a.name || a.nome || a.filename || `anexo-${i + 1}`, tipo: a.type || '', tamanho: a.size || 0 }))
        : null;
      store.insert('falas', {
        chamado_id: ch.id, de: nossa ? 'nossa' : 'deles', texto: m.message, hora: q.hora, em: q.em, oo_id: m.id,
        ...(nossa ? { envio: m.sender_id === meuId ? 'enviada' : 'painel' } : {}),
        ...(anexos ? { anexos } : {}),
      });
      vistas.add(m.id);
      if (!nossa) deles += 1;
    });

    if (deles > 0) {
      const atual = store.get('chamados', ch.id);
      store.update('chamados', ch.id, { nao_lidas: (atual.nao_lidas || 0) + deles });
      novas += deles;
      if (!primeira) {
        store.notificar({ titulo: `${dados.contato} escreveu no OrcaOne`, detalhe: t.subject, categoria: 'Suporte', prioridade: 'alta', rota: `atendimento/${ch.id}` });
      }
    }
  });
  primeira = false;
  return novas;
}

/* ---------- saída ---------- */

/** Responde o chamado no OrcaOne (o cliente vê no app dele). */
export async function responderNoOrcaone(chamado, texto) {
  const fala = store.insert('falas', { chamado_id: chamado.id, de: 'nossa', autor: CURRENT_USER.colaborador_id, texto, hora: horaAgora(), em: Date.now(), envio: 'enviando' });
  try {
    const user = await contaAtual();
    if (!user) throw new Error('Entre no OrcaOne em Configurações → Integrações.');
    const { data, error } = await oo.from('support_messages')
      .insert({ ticket_id: chamado.oo_id, sender_type: 'admin', sender_id: user.id, message: texto })
      .select('id').single();
    if (error) throw new Error(error.message);
    store.update('falas', fala.id, { envio: 'enviada', oo_id: data.id, erro: null });
    // Igual ao painel do OrcaOne: respondeu um "aberto" → "em análise".
    await oo.from('support_tickets').update({ status: 'in_progress' }).eq('id', chamado.oo_id).eq('status', 'open');
  } catch (e) {
    store.update('falas', fala.id, { envio: 'falhou', erro: e.message });
    throw e;
  }
  return fala;
}

export async function reenviarNoOrcaone(fala) {
  const ch = store.get('chamados', fala.chamado_id);
  store.update('falas', fala.id, { envio: 'enviando', erro: null });
  try {
    const user = await contaAtual();
    if (!user) throw new Error('Entre no OrcaOne em Configurações → Integrações.');
    const { data, error } = await oo.from('support_messages')
      .insert({ ticket_id: ch.oo_id, sender_type: 'admin', sender_id: user.id, message: fala.texto }).select('id').single();
    if (error) throw new Error(error.message);
    store.update('falas', fala.id, { envio: 'enviada', oo_id: data.id });
  } catch (e) {
    store.update('falas', fala.id, { envio: 'falhou', erro: e.message });
    throw e;
  }
}

/* Resolver / Reabrir aqui → status no OrcaOne. Ouve o store: vale
   para o botão de Conversas, o painel de Chamados e qualquer outro. */
const PARA_OO = { resolvido: 'resolved', andamento: 'in_progress', aguardando: 'open' };
function subirStatus() {
  store.list('chamados').filter((c) => c.oo_id).forEach((c) => {
    const antes = statusSincronizado.get(c.id);
    if (antes === undefined || antes === c.status) return;
    statusSincronizado.set(c.id, c.status);
    const novo = PARA_OO[c.status];
    if (!novo || !oo) return;
    pendente.set(c.id, { status: c.status, ate: Date.now() + 30000 });
    oo.from('support_tickets')
      .update({ status: novo, ...(novo === 'resolved' ? { resolved_at: new Date().toISOString() } : { resolved_at: null }) })
      .eq('id', c.oo_id)
      .then(({ error }) => {
        // Confirmado lá: dali em diante vale o que o OrcaOne disser.
        if (error) mudar({ erro: `Status não subiu: ${error.message}` }); else pendente.delete(c.id);
      });
  });
}

/* ---------- laço ---------- */
/* =========================================================
   BUG E SUGESTÃO → TRABALHO DO TIME
   =========================================================
   Chamado de categoria "bug" vira tarefa no quadro (prazo
   curto); "sugestão" vira item do Backlog (sem sprint, sem
   pressa). Os dois ficam ligados à conversa: quando a tarefa
   termina, a conversa recebe uma nota "pode avisar o cliente"
   e chega um aviso no sino. A resposta ao cliente continua
   sendo sua — nada sai sozinho para ele.
   ========================================================= */
function tarefaDoChamado(ch, t) {
  const bug = t.category === 'bug';
  const tarefa = store.insert('tarefas', {
    codigo: store.proximoCodigo('tarefas', 'RB'),
    titulo: `${bug ? 'Bug' : 'Sugestão'} do OrcaOne: ${t.subject}`,
    descricao: `${t.description || ''}\n\nPedido por ${ch.contato} (${ch.codigo}).`.trim(),
    projeto_id: null, sprint_id: null,
    responsavel_id: null,
    prioridade: bug ? (t.priority === 'urgent' || t.priority === 'high' ? 'alta' : 'media') : 'baixa',
    prazo: dataRelativa(bug ? 2 : 30),
    coluna_id: 'todo',
    tags: [bug ? 'bug' : 'sugestão', 'OrcaOne'],
    chamado_id: ch.id, oo_user: t.user_id,
  });
  store.update('chamados', ch.id, { tarefa_id: tarefa.id });
  store.insert('falas', {
    chamado_id: ch.id, de: 'nota', texto: `${bug ? 'Bug' : 'Sugestão'} registrado como ${tarefa.codigo} ${bug ? 'no quadro' : 'no Backlog'}.`,
    hora: horaAgora(), em: Date.now() + 1,
  });
  return tarefa;
}

/* =========================================================
   RISCO DE CANCELAMENTO → TAREFA DE RETENÇÃO
   =========================================================
   O OrcaOne já detecta quem parou de usar (churn_alerts). Cada
   alerta aberto vira UMA tarefa "Reter <empresa>", com dono e
   prazo. Concluir a tarefa marca o alerta como tratado lá; se
   a pessoa volta a usar (alerta "recuperado" lá), a tarefa se
   fecha sozinha aqui.
   ========================================================= */
const PLANO_NOME = { pro: 'Pro', free: 'Grátis' };
let lendoAlertas = false;
export async function sincronizarAlertas() {
  if (!oo || lendoAlertas || estado.conexao !== 'open') return 0;
  lendoAlertas = true;
  let criadas = 0;
  try {
    const desde = new Date(Date.now() - 60 * 864e5).toISOString();
    const { data, error } = await oo.from('churn_alerts')
      .select('id, user_id, detected_at, inactive_days, plan_type, status, notes')
      .gte('detected_at', desde).order('detected_at', { ascending: false }).limit(300);
    if (error) return 0;
    const tarefas = store.list('tarefas');
    for (const a of data || []) {
      const t = tarefas.find((x) => x.oo_alerta === a.id);
      const aberto = ['open', 'email_sent'].includes(a.status);
      if (!t && aberto) {
        let nome = 'assinante do OrcaOne';
        try { const f = await fichaDaConta(a.user_id); nome = f?.business_name || f?.email || nome; } catch { /* segue com nome genérico */ }
        const pro = a.plan_type === 'pro';
        const nova = store.insert('tarefas', {
          codigo: store.proximoCodigo('tarefas', 'RB'),
          titulo: `Reter ${nome}: ${a.inactive_days} dias sem usar o OrcaOne`,
          descricao: `Plano ${PLANO_NOME[a.plan_type] || a.plan_type || 'Grátis'} · alerta de ${new Date(a.detected_at).toLocaleDateString('pt-BR')}${a.status === 'email_sent' ? ' · o OrcaOne já mandou o e-mail de reengajamento' : ''}. Ligue ou mande mensagem; ao concluir, o alerta é marcado como tratado no OrcaOne.`,
          projeto_id: null, sprint_id: null, responsavel_id: CURRENT_USER.colaborador_id,
          prioridade: pro ? 'alta' : 'media', prazo: dataRelativa(pro ? 1 : 3), coluna_id: 'todo',
          tags: ['retenção', 'OrcaOne'], oo_alerta: a.id, oo_user: a.user_id,
        });
        criadas += 1;
        store.notificar({ titulo: `Risco de cancelamento: ${nome}`, detalhe: `${a.inactive_days} dias sem usar · virou ${nova.codigo}`, categoria: 'Clientes', prioridade: pro ? 'alta' : 'normal', rota: `tarefas/${nova.id}` });
      } else if (t && !aberto && !concluida(t)) {
        // Resolvido lá (voltou a usar, ou alguém tratou no painel): fecha aqui.
        concluidas.add(t.id);
        moverTarefa(t, COLUNA_FINAL);
        if (a.status === 'recovered') store.notificar({ titulo: 'Cliente voltou a usar o OrcaOne', detalhe: t.titulo.replace(/^Reter /, '').replace(/:.*/, ''), categoria: 'Clientes', rota: `tarefas/${t.id}` });
      }
    }
  } finally { lendoAlertas = false; }
  return criadas;
}

/* Tarefa concluída aqui → efeito lá (alerta) ou na conversa (bug/sugestão). */
const concluidas = new Set(store.list('tarefas').filter((t) => concluida(t)).map((t) => t.id));
function aoMudarTarefas() {
  store.list('tarefas').forEach((t) => {
    const feita = concluida(t);
    if (!feita) { concluidas.delete(t.id); return; }
    if (concluidas.has(t.id)) return;
    concluidas.add(t.id);
    if (t.oo_alerta && oo) {
      oo.from('churn_alerts')
        .update({ status: 'resolved', notes: `Tratado no AstraBytes (${t.codigo}) em ${new Date().toLocaleDateString('pt-BR')}` })
        .eq('id', t.oo_alerta).in('status', ['open', 'email_sent'])
        .then(({ error }) => { if (!error) registrar({ categoria: 'integracao', acao: 'orcaone', texto: `alerta de cancelamento tratado (${t.codigo})` }); });
    }
    if (t.chamado_id && store.get('chamados', t.chamado_id)) {
      store.insert('falas', {
        chamado_id: t.chamado_id, de: 'nota',
        texto: `${t.codigo} foi concluída. Pode avisar o cliente que ${(t.tags || []).includes('bug') ? 'o problema foi corrigido' : 'a sugestão foi feita'}.`,
        hora: horaAgora(), em: Date.now(),
      });
      store.notificar({ titulo: `${t.codigo} pronta — avise o cliente`, detalhe: t.titulo, categoria: 'Suporte', rota: `atendimento/${t.chamado_id}` });
    }
  });
}

/* Rotinas de ~5 min. Os módulos de negócio se registram aqui
   (evita import circular): receita, NPS, LGPD, saúde. */
const rotinas = [];
export const registrarRotinaLenta = (fn) => { rotinas.push(fn); };
export async function rotinaLenta() {
  const n = await sincronizarAlertas();
  for (const fn of rotinas) { try { await fn(); } catch { /* uma rotina não derruba as outras */ } }
  return n;
}

let iniciado = false;
export function iniciarOrcaone(souLider) {
  if (!orcaoneReady || iniciado) return;
  iniciado = true;
  store.subscribe('chamados', subirStatus);
  store.subscribe('tarefas', aoMudarTarefas);
  let volta = 0;
  const tick = () => {
    if (document.hidden || !souLider()) return;
    volta += 1;
    sincronizarOrcaone().then(() => { if (volta % 20 === 1) rotinaLenta(); });   // alertas, receita, NPS, LGPD, saúde: a cada ~5 min
  };
  sincronizarOrcaone().then(() => rotinaLenta());
  setInterval(tick, 15000);
}


/* =========================================================
   CONTA DO CLIENTE NO ORCAONE — ficha e ações de admin
   =========================================================
   Lido AO VIVO a cada abertura (cache de 60 s em memória) e
   nunca gravado no store do RainByte: dado pessoal de assinante
   fica num lugar só (LGPD). Do lado de cá guardamos só o id.

   As ações usam as MESMAS funções do painel admin do OrcaOne —
   com as mesmas regras (trial no máximo 90 dias, plano free/pro,
   suspensão com motivo) e a mesma auditoria de lá.
   ========================================================= */
const cacheFicha = new Map();   // user_id → { em, dados }
const cacheEmail = new Map();   // e-mail → user_id | null

export async function exigirSessao() {
  const user = await contaAtual();
  if (!user) throw new Error('Entre no OrcaOne em Configurações → Integrações.');
  return user;
}

/** Ficha completa: plano, trial, uso, estatísticas. */
export async function fichaDaConta(userId, { forcar = false } = {}) {
  if (!oo || !userId) return null;
  const c = cacheFicha.get(userId);
  if (!forcar && c && Date.now() - c.em < 60000) return c.dados;
  await exigirSessao();
  const { data, error } = await oo.rpc('get_admin_user_details', { p_user_id: userId });
  if (error) throw new Error(/denied/i.test(error.message) ? 'Sua conta do OrcaOne não tem a área "suporte".' : error.message);
  cacheFicha.set(userId, { em: Date.now(), dados: data });
  return data;
}

/** Acha a conta pelo e-mail (ficha do Cliente no RainByte). */
export async function contaPorEmail(email) {
  if (!oo || !email) return null;
  const chave = email.trim().toLowerCase();
  if (cacheEmail.has(chave)) return cacheEmail.get(chave);
  await exigirSessao();
  const { data, error } = await oo.rpc('get_admin_users_list', { p_limit: 5, p_offset: 0, p_search: chave });
  if (error) throw new Error(error.message);
  const achou = (data || []).find((u) => String(u.email || '').toLowerCase() === chave);
  cacheEmail.set(chave, achou?.user_id || null);
  return achou?.user_id || null;
}

/** Toda ação na conta de um assinante entra na Auditoria do RainByte também. */
function registrarAcao(texto) {
  registrar({ categoria: 'integracao', acao: 'orcaone', texto });
}

/** Novo fim do teste grátis. `dias` soma a partir do fim atual (ou de hoje). null = encerrar. */
export async function ajustarTrial(userId, dias, fimAtual) {
  await exigirSessao();
  let nova = null;
  if (dias != null) {
    const base = fimAtual && new Date(fimAtual) > new Date() ? new Date(fimAtual) : new Date();
    nova = new Date(base.getTime() + dias * 864e5);
    const limite = new Date(Date.now() + 90 * 864e5);
    if (nova > limite) nova = limite;   // regra do OrcaOne: no máximo 90 dias daqui
  }
  const { error } = await oo.rpc('admin_set_trial_ends_at', { p_user_id: userId, p_nova_data: nova ? nova.toISOString() : null });
  if (error) throw new Error(error.message);
  cacheFicha.delete(userId);
  return nova;
}

export async function mudarPlano(userId, plano) {
  await exigirSessao();
  const { error } = await oo.rpc('admin_update_user_plan', { p_user_id: userId, p_plan_type: plano });
  if (error) throw new Error(/admin role/i.test(error.message) ? 'Só admin do OrcaOne muda plano.' : error.message);
  cacheFicha.delete(userId);
}

export async function chamarFuncao(nome, body) {
  await exigirSessao();
  const { data, error } = await oo.functions.invoke(nome, { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context?.json?.(); msg = j?.error || msg; } catch { /* corpo vazio */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

export async function suspenderConta(userId, suspender, motivo) {
  const r = await chamarFuncao('admin-suspend-user', { user_id: userId, suspend: suspender, reason: motivo || null });
  cacheFicha.delete(userId);
  return r?.aviso || null;
}

export async function enviarEmailConta(userId, assunto, mensagem) {
  await chamarFuncao('admin-send-user-email', { user_id: userId, subject: assunto, message: mensagem });
}

export { registrarAcao };

/* Para os módulos de negócio (receita, NPS, LGPD, saúde, avisos). */
export const clienteOrcaone = () => oo;
export const conexaoOrcaone = () => estado.conexao;
