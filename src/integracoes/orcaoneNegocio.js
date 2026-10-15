import { useEffect, useState, useSyncExternalStore } from 'react';
import { store, CURRENT_USER, registrar, concluida, moverTarefa, COLUNA_FINAL } from '../dados/store.js';
import { dataRelativa, paraBR } from '../dados/datas.js';
import { clienteOrcaone, conexaoOrcaone, fichaDaConta, registrarRotinaLenta, useOrcaone } from './orcaone.js';

/* =========================================================
   ORCAONE — O NEGÓCIO DENTRO DO RAINBYTE
   =========================================================
   Receita, satisfação (NPS), pedidos LGPD, saúde do sistema e
   avisos no app. Mesmo princípio do suporte: o OrcaOne é o dono
   do dado; aqui se lê ao vivo e se age pelas permissões de admin
   que já existem lá. Do lado de cá só fica o que vira TRABALHO
   (tarefa, lançamento no caixa, aviso) — nunca a base de pessoas.

   Rotina de ~5 min (registrada no laço do OrcaOne):
     receita → lançamentos no caixa (um por mês) + metas "@mrr"
     NPS     → detrator recente vira tarefa de contato
     LGPD    → pedido de exclusão aberto vira tarefa com prazo
     saúde   → incidente/alerta crítico novo vira aviso no sino
   ========================================================= */

const oo = () => clienteOrcaone();
const conectado = () => Boolean(oo()) && conexaoOrcaone() === 'open';
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/* ---------- cache observável por chave ---------- */
const dados = {};
const ouvintes = new Set();
function guardar(chave, valor) { dados[chave] = { valor, em: Date.now() }; ouvintes.forEach((fn) => fn()); }
const assinar = (fn) => { ouvintes.add(fn); return () => ouvintes.delete(fn); };
let versao = 0;
ouvintes.add(() => { versao += 1; });

/** Lê `chave` com `carregar()` ao montar; a rotina de 5 min mantém fresco. */
export function useDadoOrcaone(chave, carregar) {
  useSyncExternalStore(assinar, () => versao);
  const { conexao } = useOrcaone();
  const [erro, setErro] = useState('');
  useEffect(() => {
    if (conexao !== 'open') return;
    if (dados[chave] && Date.now() - dados[chave].em < 60000) return;
    carregar().then(() => setErro('')).catch((e) => setErro(e.message));
  }, [chave, conexao]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    conexao, erro, valor: dados[chave]?.valor ?? null, em: dados[chave]?.em ?? null,
    recarregar: () => carregar().then(() => setErro('')).catch((e) => setErro(e.message)),
  };
}

const negado = (e) => /denied|permiss|area|área|admin/i.test(e?.message || '');
function erroDe(e, area) {
  return new Error(negado(e) ? `Sua conta do OrcaOne não tem a área "${area}".` : (e?.message || String(e)));
}

/* =========================================================
   5. RECEITA
   ========================================================= */
export async function carregarReceita() {
  const [medida, estimada] = await Promise.all([
    oo().rpc('get_admin_saas_revenue', { p_meses: 12 }),
    oo().rpc('get_admin_revenue_metrics'),
  ]);
  if (medida.error && estimada.error) throw erroDe(medida.error, 'financeiro');
  const m = medida.data || {};
  const e = estimada.data || {};
  const r = {
    medido: m.razao_populado === true,
    mrr: m.razao_populado ? Number(m.mrr || 0) : Number(e.mrr || 0),
    arr: m.razao_populado ? Number(m.arr_projetado || 0) : Number(e.arr || 0),
    pagantes: Number(m.assinaturas_ativas_com_fatura || e.active_subscribers || e.pro_users || 0),
    gratis: Number(e.free_users || 0),
    total: Number(e.total_subscribers || 0),
    cancelaramNoMes: Number(e.churned_this_month || 0),
    falhasNoMes: Number(m.cobrancas_falhas_mes || 0),
    arpu: Number(e.arpu || 0),
    serie: (Array.isArray(m.serie_mensal) ? m.serie_mensal : [])
      .map((x) => ({ mes: String(x.mes).slice(0, 7), recebido: Number(x.recebido || 0), faturas: Number(x.faturas || 0), pagantes: Number(x.pagantes || 0) }))
      .sort((a, b) => a.mes.localeCompare(b.mes)),
  };
  guardar('receita', r);
  return r;
}

/* A receita medida entra no caixa do RainByte: um lançamento por
   mês ("Receita OrcaOne — out/2026"), atualizado enquanto o mês
   corre. Fluxo de caixa, DRE e Visão geral passam a somar as duas
   empresas sem ninguém digitar nada. Estimativa NÃO entra no caixa. */
function lancarNoCaixa(r) {
  if (!r.medido || !r.serie.length) return;
  const hoje = new Date();
  const registros = r.serie.filter((s) => s.recebido > 0).map((s) => {
    const [ano, mes] = s.mes.split('-').map(Number);
    const atual = ano === hoje.getFullYear() && mes === hoje.getMonth() + 1;
    const fim = atual ? hoje : new Date(ano, mes, 0);
    return {
      oo_mes: s.mes, descricao: `Receita OrcaOne (assinaturas) — ${MESES[mes - 1]}/${ano}`, tipo: 'receita',
      valor: Math.round(s.recebido * 100) / 100, data: paraBR(fim), pago: true, categoria: 'OrcaOne (SaaS)', conta: 'Stripe',
      cliente_id: null,
    };
  });
  store.mesclar('lancamentos', registros, 'oo_mes', { texto: 'lançou {n} mês(es) de receita do OrcaOne no caixa' });
}

/* Metas: resultado com "@mrr", "@pagantes", "@nps" ou "@ativos"
   no fim se atualiza sozinho. */
export const FONTES_META = { mrr: 'MRR do OrcaOne (R$)', pagantes: 'assinantes pagantes', nps: 'NPS do OrcaOne', ativos: 'contas no OrcaOne' };
function atualizarMetas(valores) {
  store.list('metas').forEach((m) => {
    let mudou = false;
    const krs = m.krs.map((k) => {
      if (!k.fonte || valores[k.fonte] == null) return k;
      const v = Math.round(valores[k.fonte]);
      if (v === Number(k.atual)) return k;
      mudou = true;
      return { ...k, atual: v };
    });
    if (mudou) store.update('metas', m.id, { krs });
  });
}

/* =========================================================
   6. SATISFAÇÃO (NPS)
   ========================================================= */
export function calcularNps(respostas) {
  // Só a resposta mais recente de cada pessoa conta.
  const ultima = new Map();
  respostas.forEach((r) => { const a = ultima.get(r.user_id); if (!a || a.created_at < r.created_at) ultima.set(r.user_id, r); });
  const lista = [...ultima.values()];
  const prom = lista.filter((r) => r.score >= 9).length;
  const det = lista.filter((r) => r.score <= 6).length;
  const neutros = lista.length - prom - det;
  return { nps: lista.length ? Math.round(((prom - det) / lista.length) * 100) : null, total: lista.length, prom, neutros, det, lista };
}

export async function carregarNps() {
  const desde = new Date(Date.now() - 90 * 864e5).toISOString();
  const { data, error } = await oo().from('nps_responses').select('id, user_id, score, comment, created_at')
    .gte('created_at', desde).order('created_at', { ascending: false }).limit(1000);
  if (error) throw erroDe(error, 'admin');
  const r = calcularNps(data || []);
  guardar('nps', { ...r, respostas: data || [] });
  return r;
}

/** Última nota de uma conta (ficha do cliente). */
export async function npsDaConta(userId) {
  if (!conectado() || !userId) return null;
  const { data } = await oo().from('nps_responses').select('score, comment, created_at').eq('user_id', userId)
    .order('created_at', { ascending: false }).limit(1);
  return data?.[0] || null;
}

async function detratoresViramTarefa(respostas) {
  const limite = Date.now() - 30 * 864e5;
  const tarefas = store.list('tarefas');
  for (const r of respostas) {
    if (r.score > 6 || new Date(r.created_at).getTime() < limite) continue;
    if (tarefas.some((t) => t.oo_nps === r.id)) continue;
    let nome = 'assinante do OrcaOne';
    try { const f = await fichaDaConta(r.user_id); nome = f?.business_name || f?.email || nome; } catch { /* nome genérico */ }
    const t = store.insert('tarefas', {
      codigo: store.proximoCodigo('tarefas', 'RB'),
      titulo: `Entender a nota ${r.score} de ${nome} no NPS`,
      descricao: `${r.comment ? `Comentário: "${r.comment}". ` : 'Sem comentário. '}Avaliou em ${new Date(r.created_at).toLocaleDateString('pt-BR')}. Fale com a pessoa (WhatsApp, e-mail ou ligação) antes que ela vá embora; ao concluir, registre o que ouviu.`,
      projeto_id: null, sprint_id: null, responsavel_id: CURRENT_USER.colaborador_id,
      prioridade: r.score <= 3 ? 'alta' : 'media', prazo: dataRelativa(2), coluna_id: 'todo',
      tags: ['NPS', 'OrcaOne'], oo_nps: r.id, oo_user: r.user_id,
    });
    store.notificar({ titulo: `Nota ${r.score} no NPS: ${nome}`, detalhe: r.comment || 'sem comentário', categoria: 'Clientes', prioridade: r.score <= 3 ? 'alta' : 'normal', rota: `tarefas/${t.id}` });
  }
}

/* =========================================================
   7. LGPD
   ========================================================= */
export const PRAZO_LGPD_DIAS = 15;
export async function carregarLgpd() {
  const [exc, exp] = await Promise.all([
    oo().from('data_deletion_requests').select('id, user_id, requested_at, processed_at, status, reason, admin_notes').order('requested_at', { ascending: false }).limit(200),
    oo().from('data_export_requests').select('id, user_id, requested_at, completed_at, status, error_message').order('requested_at', { ascending: false }).limit(200),
  ]);
  if (exc.error) throw erroDe(exc.error, 'conformidade');
  const r = {
    exclusoes: (exc.data || []).map((x) => ({ ...x, tipo: 'exclusao' })),
    exportacoes: (exp.data || []).map((x) => ({ ...x, tipo: 'exportacao' })),
  };
  guardar('lgpd', r);
  return r;
}

const abertoLgpd = (p) => (p.tipo === 'exclusao' ? ['pending', 'processing'].includes(p.status) : ['pending', 'failed'].includes(p.status));
export const prazoLgpd = (p) => new Date(new Date(p.requested_at).getTime() + PRAZO_LGPD_DIAS * 864e5);

async function lgpdViraTarefa(r) {
  const pedidos = [...r.exclusoes, ...r.exportacoes];
  const tarefas = store.list('tarefas');
  for (const p of pedidos) {
    const t = tarefas.find((x) => x.oo_lgpd === p.id);
    if (!t && abertoLgpd(p)) {
      let nome = 'titular';
      try { const f = await fichaDaConta(p.user_id); nome = f?.business_name || f?.email || nome; } catch { /* conta pode já ter sido apagada */ }
      const exclusao = p.tipo === 'exclusao';
      const nova = store.insert('tarefas', {
        codigo: store.proximoCodigo('tarefas', 'RB'),
        titulo: `LGPD: ${exclusao ? 'excluir os dados' : 'refazer a exportação de dados'} de ${nome}`,
        descricao: `${exclusao ? 'Pedido de exclusão' : 'Exportação que falhou'} feito em ${new Date(p.requested_at).toLocaleDateString('pt-BR')}. Prazo de referência: ${PRAZO_LGPD_DIAS} dias (até ${prazoLgpd(p).toLocaleDateString('pt-BR')}).${p.admin_notes ? ` Nota do sistema: ${p.admin_notes}` : ''}${p.error_message ? ` Erro: ${p.error_message}` : ''} Trate no painel LGPD do OrcaOne; a tarefa fecha sozinha quando o pedido for concluído lá.`,
        projeto_id: null, sprint_id: null, responsavel_id: CURRENT_USER.colaborador_id,
        prioridade: 'alta', prazo: paraBR(prazoLgpd(p)), coluna_id: 'todo',
        tags: ['LGPD', 'OrcaOne'], oo_lgpd: p.id,
      });
      store.notificar({ titulo: 'Pedido LGPD com prazo', detalhe: nova.titulo, categoria: 'Conformidade', prioridade: 'alta', rota: `tarefas/${nova.id}` });
    } else if (t && !abertoLgpd(p) && !concluida(t)) {
      moverTarefa(t, COLUNA_FINAL);
    }
  }
}

/* =========================================================
   8. SAÚDE DO SISTEMA
   ========================================================= */
export async function carregarSaude() {
  const desde = new Date(Date.now() - 864e5).toISOString();
  const [inc, testes, alertas] = await Promise.all([
    oo().from('system_incidents').select('id, started_at, ended_at, severity, title, message').order('started_at', { ascending: false }).limit(30),
    oo().from('synthetic_monitoring').select('id, test_name, test_type, status, error_message, total_duration_seconds, duration_vs_baseline_percent, alert_severity, started_at').gte('started_at', desde).order('started_at', { ascending: false }).limit(200),
    oo().from('synthetic_monitoring_alerts').select('id, alert_type, severity, message, created_at').gte('created_at', desde).order('created_at', { ascending: false }).limit(50),
  ]);
  if (inc.error) throw erroDe(inc.error, 'manutencao');
  const porTipo = new Map();
  (testes.data || []).forEach((t) => { if (!porTipo.has(t.test_type)) porTipo.set(t.test_type, t); });
  const r = {
    incidentes: inc.data || [],
    ativos: (inc.data || []).filter((i) => !i.ended_at || new Date(i.ended_at) > new Date()),
    testes: [...porTipo.values()],
    falhas24h: (testes.data || []).filter((t) => ['failed', 'timeout'].includes(t.status)).length,
    execucoes24h: (testes.data || []).length,
    alertas: alertas.data || [],
  };
  guardar('saude', r);
  return r;
}

const CHAVE_VISTOS = 'rbneo_oo_saude_vistos';
function avisarSaude(r) {
  let vistos;
  try { vistos = new Set(JSON.parse(localStorage.getItem(CHAVE_VISTOS) || '[]')); } catch { vistos = new Set(); }
  const primeiraVez = vistos.size === 0;
  const novos = [
    ...r.ativos.map((i) => ({ id: `i:${i.id}`, titulo: `OrcaOne: ${i.title}`, detalhe: i.message, critico: i.severity === 'critical' })),
    ...r.alertas.filter((a) => a.severity === 'critical').map((a) => ({ id: `a:${a.id}`, titulo: 'OrcaOne: teste automático falhou', detalhe: a.message, critico: true })),
  ].filter((x) => !vistos.has(x.id));
  novos.forEach((x) => {
    vistos.add(x.id);
    if (!primeiraVez) store.notificar({ titulo: x.titulo, detalhe: x.detalhe, categoria: 'Sistema', prioridade: x.critico ? 'alta' : 'normal', rota: 'orcaone-saude' });
  });
  try { localStorage.setItem(CHAVE_VISTOS, JSON.stringify([...vistos].slice(-300))); } catch { /* sem storage */ }
}

/** Abrir incidente = faixa de aviso para os usuários do OrcaOne. */
export async function abrirIncidente({ titulo, mensagem, gravidade }) {
  const { data: s } = await oo().auth.getSession();
  const { error } = await oo().from('system_incidents').insert({ title: titulo, message: mensagem, severity: gravidade, created_by: s?.session?.user?.id || null });
  if (error) throw erroDe(error, 'manutencao');
  registrar({ categoria: 'integracao', acao: 'orcaone', texto: `abriu incidente no OrcaOne: ${titulo}` });
  return carregarSaude();
}
export async function encerrarIncidente(inc) {
  const { error } = await oo().from('system_incidents').update({ ended_at: new Date().toISOString() }).eq('id', inc.id);
  if (error) throw erroDe(error, 'manutencao');
  registrar({ categoria: 'integracao', acao: 'orcaone', texto: `encerrou incidente no OrcaOne: ${inc.title}` });
  return carregarSaude();
}

/* =========================================================
   9. AVISOS NO APP (announcements)
   ========================================================= */
export async function carregarAvisos() {
  const { data, error } = await oo().from('announcements').select('id, content, is_active, link, link_text, priority, created_at').order('created_at', { ascending: false }).limit(50);
  if (error) throw erroDe(error, 'admin');
  guardar('avisos', data || []);
  return data || [];
}
export async function publicarAviso({ texto, link, linkTexto, prioridade = 0 }) {
  const { data, error } = await oo().from('announcements')
    .insert({ content: texto, link: link || null, link_text: link ? (linkTexto || 'Saiba mais') : null, priority: prioridade, is_active: true })
    .select('id').single();
  if (error) throw erroDe(error, 'admin');
  registrar({ categoria: 'integracao', acao: 'orcaone', texto: `publicou aviso no app do OrcaOne: ${texto.slice(0, 60)}` });
  await carregarAvisos();
  return data.id;
}
export async function alternarAviso(id, ativo) {
  const { error } = await oo().from('announcements').update({ is_active: ativo }).eq('id', id);
  if (error) throw erroDe(error, 'admin');
  registrar({ categoria: 'integracao', acao: 'orcaone', texto: `${ativo ? 'reativou' : 'tirou do ar'} um aviso no app do OrcaOne` });
  return carregarAvisos();
}

/* =========================================================
   ROTINA
   ========================================================= */
registrarRotinaLenta(async () => {
  if (!conectado()) return;
  const valores = {};
  try { const r = await carregarReceita(); lancarNoCaixa(r); valores.mrr = r.mrr; valores.pagantes = r.pagantes; valores.ativos = r.total; } catch { /* sem área financeiro */ }
  try { const n = await carregarNps(); valores.nps = n.nps; await detratoresViramTarefa(dados.nps.valor.respostas); } catch { /* sem acesso */ }
  try { const l = await carregarLgpd(); await lgpdViraTarefa(l); } catch { /* sem área conformidade */ }
  try { const s = await carregarSaude(); avisarSaude(s); } catch { /* sem área manutenção */ }
  atualizarMetas(valores);
});
