/* =========================================================
   ESTADO GLOBAL REATIVO — ÚNICA FONTE DE VERDADE
   =========================================================

   Mesmo contrato do guia-react e do RainByte:

     store.list(colecao)                → array
     store.get(colecao, id)             → registro
     store.insert(colecao, registro)    → registro criado
     store.update(colecao, id, campos)  → registro atualizado
     store.remove(colecao, id)          → boolean
     store.subscribe(colecao, fn)       → cancelador

   Dois adaptadores, escolhidos sozinhos:

   • LOCAL  — sem chaves do Supabase. Tudo em localStorage.
   • REMOTO — com chaves e login. Cada coleção vira uma linha
     jsonb na tabela `app_state` do RainByte (mesmo modelo de
     documento), com o prefixo "neo:" para não misturar com as
     coleções do app retrô, que têm outro formato. Realtime
     sincroniza as outras sessões.

   Escritas passam por debounce de 350 ms. Nenhuma tela sabe de
   onde vêm os dados — é proibido array mockado dentro de tela.
   ========================================================= */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { criarSemente, criarConfiguracoes, CURRENT_USER, ORG } from './seed.js';
import { supabase } from './supabase.js';
import { lerBR, noMesAtual, diasAte, hojeBR } from './datas.js';

const CHAVE_LOCAL = 'rainbyte_neo_v2';
const PREFIXO = 'neo:';
const DEBOUNCE = 350;

const clonar = (v) => JSON.parse(JSON.stringify(v));

function base() {
  return { ...criarSemente(), settings: criarConfiguracoes() };
}

function carregarLocal() {
  try {
    const bruto = localStorage.getItem(CHAVE_LOCAL);
    if (!bruto) return base();
    const salvo = JSON.parse(bruto);
    const b = base();
    // Tipo de cadastro novo (ex.: respostas prontas) chega com a semente
    // sem mexer nos itens que a pessoa já tinha.
    const tipos = new Set((salvo.cadastros || []).map((c) => c.tipo));
    const cadastros = salvo.cadastros ? [...salvo.cadastros, ...b.cadastros.filter((c) => !tipos.has(c.tipo))] : b.cadastros;
    return { ...b, ...salvo, cadastros, settings: { ...b.settings, ...(salvo.settings || {}) } };
  } catch {
    return base();
  }
}

let estado = carregarLocal();
let orgId = null;            // org do usuário logado (modo remoto)
let canal = null;            // canal Realtime
const ouvintes = new Map();  // colecao → Set<fn>
const sujas = new Set();     // coleções com escrita remota pendente
const revs = {};             // rev conhecida de cada coleção
const timers = {};
let timerLocal = null;

const remoto = () => Boolean(supabase && orgId);

function avisar(colecao) {
  ouvintes.get(colecao)?.forEach((fn) => { try { fn(estado[colecao]); } catch { /* segue */ } });
}

/* ---------- persistência ---------- */

function salvarLocal() {
  clearTimeout(timerLocal);
  timerLocal = setTimeout(() => {
    try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify(estado)); } catch { /* segue em memória */ }
  }, DEBOUNCE);
}

async function gravarRemoto(colecao, tentativa = 0) {
  const nome = PREFIXO + colecao;
  const rev = revs[colecao] || 0;
  const corpo = { org_id: orgId, collection: nome, data: estado[colecao], rev: rev + 1, updated_at: new Date().toISOString() };
  try {
    const { data, error } = await supabase.from('app_state')
      .update(corpo).eq('org_id', orgId).eq('collection', nome).eq('rev', rev).select('rev');
    if (error) throw error;
    if (data?.length) { revs[colecao] = rev + 1; sujas.delete(colecao); return; }

    const { data: atual, error: e2 } = await supabase.from('app_state')
      .select('rev').eq('org_id', orgId).eq('collection', nome).maybeSingle();
    if (e2) throw e2;
    if (!atual) {
      const { error: e3 } = await supabase.from('app_state').insert(corpo);
      if (e3) throw e3;
      revs[colecao] = rev + 1; sujas.delete(colecao); return;
    }
    // Outra sessão salvou antes: assume a rev remota e regrava (última escrita vence).
    revs[colecao] = Number(atual.rev) || 0;
    if (tentativa < 2) return gravarRemoto(colecao, tentativa + 1);
    sujas.delete(colecao);
  } catch (e) {
    console.error('[store] falha ao salvar', colecao, e?.message || e);
    if (tentativa < 5) {
      timers[colecao] = setTimeout(() => gravarRemoto(colecao, tentativa + 1), 2000 * (tentativa + 1));
    } else {
      sujas.delete(colecao);
    }
  }
}

function persistir(colecao) {
  if (remoto()) {
    sujas.add(colecao);
    clearTimeout(timers[colecao]);
    timers[colecao] = setTimeout(() => gravarRemoto(colecao), DEBOUNCE);
  } else {
    salvarLocal();
  }
}

function escrever(colecao, valor) {
  estado = { ...estado, [colecao]: valor };
  persistir(colecao);
  avisar(colecao);
}

/* ---------- auditoria ----------
   Toda escrita em coleção de negócio vira uma linha em
   `auditoria`, em linguagem humana. Campos de leitura (não
   lidas, visualizações, lido) não são "edição" e não registram.
   O log guarda os últimos 600 eventos. */
const SEM_AUDITORIA = new Set(['auditoria', 'settings', 'falas', 'notificacoes', 'chat_msgs', 'chat_visto', 'sessoes', 'rascunhos_fluxo']);
// Com "Registrar todas as ações" desligado, estas categorias continuam no log.
const SEMPRE_NO_LOG = new Set(['auth', 'seguranca', 'exportacao', 'sistema']);
// Categoria do aviso → chave em Configurações → Notificações.
const EVENTO_DA_CATEGORIA = {
  'Sua tarefa': 'evtTarefa', 'Sua equipe': 'evtTarefa', Suporte: 'evtChamado', Atendimento: 'evtChamado',
  Clientes: 'evtContrato', Financeiro: 'evtFinanceiro', 'Aprovações': 'evtAprov', Projetos: 'evtProjeto',
  'Reuniões': 'evtReuniao', Comercial: 'evtComercial', Sistema: 'evtSistema', Conformidade: 'evtSistema',
  Prazo: 'evtPrazo', Chat: 'evtMensagem', Comunicados: 'evtSistema',
};
const CAMPOS_DE_LEITURA = new Set(['nao_lidas', 'visualizacoes', 'lido', 'lido_por', 'online', 'envio', 'wa_id', 'respondido', 'msg_id', 'uid']);
const LIMITE_LOG = 3000;   // log de auditoria: entradas, saídas, telas e ações (o Auditoria limpa pelo prazo de retenção)

const ENTIDADE = {
  tarefas: 'a tarefa', projetos: 'o projeto', clientes: 'o cliente', chamados: 'o atendimento',
  reunioes: 'a reunião', lancamentos: 'o lançamento', colaboradores: 'a pessoa', artigos: 'o artigo',
  leads: 'a oportunidade', contratos: 'o contrato', faturas: 'a fatura', assinaturas: 'a assinatura',
  despesas: 'a despesa', orcamentos: 'o orçamento', ausencias: 'a ausência', reembolsos: 'o reembolso',
  onboardings: 'a entrada/saída', umaum: 'a conversa 1:1', feedbacks: 'o feedback', kudos: 'o reconhecimento',
  checkins: 'o check-in', decisoes: 'a decisão', metas: 'a meta', sprints: 'a sprint', releases: 'a release',
  roadmap: 'o item do roadmap', horas: 'o registro de horas', apps: 'o app', repos: 'o repositório',
  pulls: 'o pull request', pipelines: 'a execução de CI', deploys: 'o deploy', documentos: 'o documento',
  comunicados: 'o comunicado', emails: 'o e-mail', ligacoes: 'a chamada de vídeo', cadastros: 'o cadastro', usuarios: 'o usuário',
  papeis: 'o papel', modulos: 'o módulo', backlog: 'o item do backlog', modelos_projeto: 'o modelo de projeto',
  quadros: 'o quadro', modelos_quadro: 'o modelo de quadro', colunas: 'a etapa',
};

function nomeDoRegistro(r) {
  return r?.codigo || r?.titulo || r?.nome || r?.descricao || r?.assunto || r?.objetivo || r?.empresa || '';
}

export function registrar(evento) {
  if (estado.settings?.auditoria?.audOn === false && !SEMPRE_NO_LOG.has(evento.categoria)) return;
  const linha = {
    id: `log${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    em: new Date().toISOString(),
    quem: CURRENT_USER.nome,
    colaborador_id: CURRENT_USER.colaborador_id,   // filtro por pessoa não depende do nome
    ...evento,
  };
  const lista = [linha, ...(estado.auditoria || [])].slice(0, LIMITE_LOG);
  estado = { ...estado, auditoria: lista };
  persistir('auditoria');
  avisar('auditoria');
}

function auditar(colecao, acao, registro, campos) {
  if (SEM_AUDITORIA.has(colecao)) return;
  if (campos && Object.keys(campos).every((k) => CAMPOS_DE_LEITURA.has(k))) return;
  const alvo = nomeDoRegistro(registro);
  registrar({
    categoria: 'dados',
    acao,
    colecao,
    texto: `${acao} ${ENTIDADE[colecao] || colecao}${alvo ? ` ${alvo}` : ''}`,
    campos: campos ? Object.keys(campos) : undefined,
  });
}

/* ---------- API pública ---------- */

function novoId(colecao) {
  return `${colecao.slice(0, 2)}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
}

export const store = {
  list(colecao) {
    return estado[colecao] || [];
  },

  get(colecao, id) {
    return (estado[colecao] || []).find((r) => r.id === id) || null;
  },

  insert(colecao, registro) {
    const criado = { id: registro.id || novoId(colecao), ...registro };
    escrever(colecao, [criado, ...(estado[colecao] || [])]);
    auditar(colecao, 'criou', criado);
    return criado;
  },

  update(colecao, id, campos) {
    let atualizado = null;
    const lista = (estado[colecao] || []).map((r) => {
      if (r.id !== id) return r;
      atualizado = { ...r, ...campos };
      return atualizado;
    });
    escrever(colecao, lista);
    if (atualizado) auditar(colecao, 'editou', atualizado, campos);
    return atualizado;
  },

  remove(colecao, id) {
    const alvo = (estado[colecao] || []).find((r) => r.id === id);
    if (alvo) auditar(colecao, 'apagou', alvo);
    const antes = (estado[colecao] || []).length;
    escrever(colecao, (estado[colecao] || []).filter((r) => r.id !== id));
    return (estado[colecao] || []).length < antes;
  },

  /** Sincronia em lote (WhatsApp/e-mail): insere ou atualiza pela
      `chave`, numa escrita só, e audita uma linha. `limite` corta
      os mais antigos para o store não inchar. */
  mesclar(colecao, registros, chave, { limite = 0, texto = '' } = {}) {
    if (!registros.length) return { novos: [], alterados: 0 };
    const atual = estado[colecao] || [];
    const porChave = new Map(atual.filter((r) => r[chave]).map((r) => [r[chave], r]));
    const novos = [];
    let alterados = 0;
    const trocas = new Map();
    registros.forEach((r) => {
      const ja = porChave.get(r[chave]);
      if (!ja) { const n = { id: novoId(colecao), ...r }; novos.push(n); porChave.set(r[chave], n); return; }
      const muda = Object.keys(r).some((k) => JSON.stringify(ja[k]) !== JSON.stringify(r[k]));
      if (muda) { trocas.set(ja.id, { ...ja, ...r }); alterados += 1; }
    });
    if (!novos.length && !alterados) return { novos, alterados };
    let lista = [...novos, ...atual.map((r) => trocas.get(r.id) || r)];
    if (limite && lista.length > limite) lista = lista.slice(0, limite);
    escrever(colecao, lista);
    if (novos.length && texto) registrar({ categoria: 'integracao', acao: 'sincronizou', colecao, texto: texto.replace('{n}', novos.length) });
    return { novos, alterados };
  },

  settings() {
    return estado.settings || {};
  },

  saveSettings(secao, campos) {
    const atual = estado.settings || {};
    escrever('settings', { ...atual, [secao]: { ...(atual[secao] || {}), ...campos } });
    if (secao !== 'aparencia') registrar({ categoria: 'sistema', acao: 'configurou', texto: `alterou as configurações de ${secao}` });
    return estado.settings[secao];
  },

  subscribe(colecao, fn) {
    if (!ouvintes.has(colecao)) ouvintes.set(colecao, new Set());
    ouvintes.get(colecao).add(fn);
    return () => ouvintes.get(colecao)?.delete(fn);
  },

  /** Notificação para a central de avisos (o sino). */
  notificar({ titulo, detalhe = '', categoria = 'Sistema', prioridade = 'normal', rota = null }) {
    // Configurações → Notificações: sino desligado ou tipo de aviso desligado.
    const cfgN = estado.settings?.notificacoes || {};
    if (cfgN.canalApp === false) return null;
    const chave = EVENTO_DA_CATEGORIA[categoria];
    if (chave && cfgN[chave] === false) return null;
    const n = { id: novoId('notificacoes'), titulo, detalhe, categoria, prioridade, rota, quando: 'agora', em: new Date().toISOString(), lido: false };
    escrever('notificacoes', [n, ...(estado.notificacoes || [])]);
    return n;
  },

  /** Próximo código humano de uma coleção: RB-1062, KB-007… */
  proximoCodigo(colecao, prefixo, digitos = 4) {
    const nums = (estado[colecao] || [])
      .map((r) => parseInt(String(r.codigo || '').replace(/\D/g, ''), 10))
      .filter(Number.isFinite);
    const prox = (nums.length ? Math.max(...nums) : 0) + 1;
    return `${prefixo}-${String(prox).padStart(digitos, '0')}`;
  },

  /** Cópia de segurança: todas as coleções, como estão agora. */
  exportar() {
    return clonar(estado);
  },

  /** Restaura uma cópia exportada. Coleção desconhecida é ignorada. */
  importar(copia) {
    const conhecidas = Object.keys(base());
    let n = 0;
    conhecidas.forEach((c) => {
      if (copia && c in copia) { estado = { ...estado, [c]: copia[c] }; persistir(c); avisar(c); n += 1; }
    });
    registrar({ categoria: 'sistema', acao: 'restaurou', texto: `restaurou uma cópia de segurança (${n} coleções)` });
    return n;
  },

  /** Esvazia/substitui coleções sem registrar "restaurou" (quem chama audita). */
  substituir(copia) {
    const conhecidas = Object.keys(base());
    conhecidas.forEach((c) => { if (copia && c in copia) { estado = { ...estado, [c]: copia[c] }; persistir(c); avisar(c); } });
  },

  /** Grava já no navegador (sem esperar o debounce) — para o
      fechamento da aba não perder a última escrita. */
  gravarAgora() {
    if (remoto()) return;
    clearTimeout(timerLocal);
    try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify(estado)); } catch { /* segue */ }
  },

  /** Org do login (modo remoto) — pasta dos arquivos no Storage. */
  org() {
    return orgId;
  },

  /** Onde os dados moram agora — mostrado em Configurações. */
  modo() {
    return remoto() ? 'remoto' : 'local';
  },

  /** Volta tudo à semente. No remoto, re-semeia o Supabase. */
  reset() {
    const novo = base();
    Object.keys(novo).forEach((c) => {
      estado = { ...estado, [c]: novo[c] };
      persistir(c);
      avisar(c);
    });
    if (!remoto()) { try { localStorage.removeItem(CHAVE_LOCAL); } catch { /* ignora */ } }
  },

  /* ---- modo remoto ---- */

  /** Liga o Supabase para a org do usuário: hidrata e assina o Realtime. */
  async conectar(org) {
    if (!supabase || !org) return;
    orgId = org;
    const colecoes = Object.keys(base());
    const { data, error } = await supabase.from('app_state')
      .select('collection,data,rev').eq('org_id', orgId).like('collection', `${PREFIXO}%`);
    if (error) throw error;
    const porNome = Object.fromEntries((data || []).map((r) => [r.collection.slice(PREFIXO.length), r]));
    const semente = base();
    colecoes.forEach((c) => {
      const linha = porNome[c];
      if (linha) {
        estado = { ...estado, [c]: linha.data };
        revs[c] = Number(linha.rev) || 0;
      } else {
        // Primeira vez nesta org: a semente sobe para o Supabase.
        estado = { ...estado, [c]: semente[c] };
        persistir(c);
      }
      avisar(c);
    });
    ligarRealtime();
  },

  desconectar() {
    if (canal) { try { supabase.removeChannel(canal); } catch { /* ignora */ } canal = null; }
    orgId = null;
    estado = carregarLocal();
    ouvintes.forEach((_, c) => avisar(c));
  },
};

function ligarRealtime() {
  if (canal) { try { supabase.removeChannel(canal); } catch { /* ignora */ } }
  canal = supabase
    .channel(`neo_app_state_${orgId}`)
    .on('postgres_changes',
      { event: '*', schema: 'public', table: 'app_state', filter: `org_id=eq.${orgId}` },
      (payload) => {
        const linha = payload.new;
        if (!linha?.collection?.startsWith(PREFIXO)) return;
        const c = linha.collection.slice(PREFIXO.length);
        if (sujas.has(c)) return; // edição local pendente vence; a rev resolve
        try { if (JSON.stringify(estado[c]) === JSON.stringify(linha.data)) { revs[c] = Number(linha.rev) || 0; return; } } catch { /* segue */ }
        estado = { ...estado, [c]: linha.data };
        revs[c] = Number(linha.rev) || 0;
        avisar(c);
      })
    .subscribe();
}

/* ---------------------------------------------------------
   Hooks
   --------------------------------------------------------- */

export function useCollection(colecao) {
  const [dados, setDados] = useState(() => store.list(colecao));
  useEffect(() => {
    setDados(store.list(colecao));
    return store.subscribe(colecao, (novo) => setDados(novo || []));
  }, [colecao]);
  return dados;
}

/** Re-renderiza quando QUALQUER uma das coleções mudar —
    para telas que leem dados derivados de outras coleções. */
export function useDependencias(colecoes = []) {
  const [, setVersao] = useState(0);
  const chave = colecoes.join('|');
  useEffect(() => {
    const cancelar = colecoes.map((c) => store.subscribe(c, () => setVersao((v) => v + 1)));
    return () => cancelar.forEach((fn) => fn());
  }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps
}

export function useSettings() {
  const [cfg, setCfg] = useState(() => store.settings());
  useEffect(() => store.subscribe('settings', () => setCfg(store.settings())), []);
  const salvar = useCallback((secao, campos) => store.saveSettings(secao, campos), []);
  return [cfg, salvar];
}

/* ---------------------------------------------------------
   Consultas derivadas — a regra mora aqui, não na tela.
   --------------------------------------------------------- */

export const COLUNA_FINAL = 'feito';

export function colaborador(id) {
  return store.get('colaboradores', id);
}
export function iniciais(id) {
  return store.get('colaboradores', id)?.iniciais || '··';
}
export function nomeColaborador(id) {
  return store.get('colaboradores', id)?.nome || 'Sem responsável';
}
export function primeiroNome(id) {
  return nomeColaborador(id).split(' ')[0];
}
export function nomeCliente(id) {
  return id ? (store.get('clientes', id)?.nome || 'Cliente removido') : 'Interno';
}
export function iniciaisDe(nome) {
  return String(nome || '··').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
}
export function nomeProjeto(id) {
  return store.get('projetos', id)?.nome || 'Sem projeto';
}

export function concluida(tarefa) {
  return tarefa.coluna_id === COLUNA_FINAL;
}

/** Mover tarefa de etapa: registra as datas do fluxo (lead e cycle time). */
export function moverTarefa(tarefa, colunaId) {
  if (!tarefa || tarefa.coluna_id === colunaId) return tarefa;
  const campos = { coluna_id: colunaId, movida_em: new Date().toISOString() };
  if (colunaId === COLUNA_FINAL) campos.concluida_em = hojeBR();
  else campos.concluida_em = null;
  if (colunaId !== 'todo' && !tarefa.iniciada_em) campos.iniciada_em = hojeBR();
  return store.update('tarefas', tarefa.id, campos);
}

export function ehAtrasada(tarefa) {
  if (concluida(tarefa)) return false;
  const n = diasAte(tarefa.prazo);
  return n != null && n < 0;
}

/** Progresso é sempre derivado do quadro — nunca um campo digitado. */
export function progressoDe(tarefas) {
  const total = tarefas.length;
  const feitas = tarefas.filter(concluida).length;
  return { total, feitas, pct: total ? Math.round((feitas / total) * 100) : 0 };
}

export function progressoProjeto(projetoId, tarefas) {
  return progressoDe(tarefas.filter((t) => t.projeto_id === projetoId));
}

/** Estado do projeto como a pessoa entende: no prazo, atrasado, concluído. */
export function situacaoProjeto(p) {
  if (p.status === 'concluido') return { rotulo: 'Concluído', tone: 'green' };
  if (p.status === 'arquivado') return { rotulo: 'Arquivado', tone: 'gray' };
  if (p.status === 'pausado') return { rotulo: 'Pausado', tone: 'gray' };
  const n = diasAte(p.prazo);
  if (n != null && n < 0) return { rotulo: 'Atrasado', tone: 'coral', atrasado: true };
  if (p.status === 'planejado') return { rotulo: 'Planejado', tone: 'purple' };
  if (p.status === 'teste') return { rotulo: 'Em teste', tone: 'orange' };
  if (n != null && n <= 7) return { rotulo: 'Reta final', tone: 'orange' };
  return { rotulo: 'No prazo', tone: 'blue' };
}

/** Carga de uma pessoa = tarefas abertas atribuídas a ela. */
export function cargaDe(colabId, tarefas) {
  const abertas = tarefas.filter((t) => t.responsavel_id === colabId && !concluida(t));
  return { abertas: abertas.length, atrasadas: abertas.filter(ehAtrasada).length };
}

export function saldoDe(lancamentos) {
  // Estornado não conta; transferência fica de fora pelo tipo.
  const validos = lancamentos.filter((l) => !l.estornado);
  const v = (l) => (l.pago && l.valor_pago != null ? l.valor_pago : l.valor);
  const receita = validos.filter((l) => l.tipo === 'receita').reduce((s, l) => s + v(l), 0);
  const despesa = validos.filter((l) => l.tipo === 'despesa').reduce((s, l) => s + v(l), 0);
  return { receita, despesa, saldo: receita - despesa };
}

export function lancamentoVencido(l) {
  if (l.pago || l.estornado) return false;
  const n = diasAte(l.data);
  return n != null && n < 0;
}

export function doMes(lancamentos) {
  return lancamentos.filter((l) => noMesAtual(l.data));
}

export function contratoVencendo(cliente, dias = 30) {
  if (cliente.status !== 'ativo' || !cliente.contrato_fim) return false;
  const n = diasAte(cliente.contrato_fim);
  return n != null && n >= 0 && n <= dias;
}

export function ordenarPorData(lista, campo = 'data', desc = false) {
  const k = (r) => lerBR(r[campo])?.getTime() || 0;
  return [...lista].sort((a, b) => (desc ? k(b) - k(a) : k(a) - k(b)));
}

export function useResumo() {
  const tarefas = useCollection('tarefas');
  const notificacoes = useCollection('notificacoes');
  const chamados = useCollection('chamados');
  const lancamentos = useCollection('lancamentos');
  const reunioes = useCollection('reunioes');

  return useMemo(() => {
    const abertas = tarefas.filter((t) => !concluida(t));
    const mes = doMes(lancamentos);
    const { receita, despesa, saldo } = saldoDe(mes);
    const deHoje = reunioes
      .filter((r) => diasAte(r.data) === 0 && r.status !== 'cancelada')
      .sort((a, b) => a.hora.localeCompare(b.hora));
    const agora = new Date().toTimeString().slice(0, 5);
    return {
      tarefas: tarefas.length,
      abertas: abertas.length,
      atrasadas: abertas.filter(ehAtrasada).length,
      progresso: progressoDe(tarefas),
      avisosNaoLidos: notificacoes.filter((n) => !n.lido).length,
      mensagens: chamados.reduce((s, c) => s + (c.status !== 'resolvido' ? (c.nao_lidas || 0) : 0), 0),
      chamadosAbertos: chamados.filter((c) => c.status !== 'resolvido').length,
      aguardando: chamados.filter((c) => c.status === 'aguardando').length,
      reunioesHoje: deHoje.length,
      proximaReuniao: deHoje.find((r) => r.status === 'agendada' && r.hora >= agora) || null,
      aReceber: lancamentos.filter((l) => l.tipo === 'receita' && !l.pago).reduce((s, l) => s + l.valor, 0),
      aPagar: lancamentos.filter((l) => l.tipo === 'despesa' && !l.pago).reduce((s, l) => s + l.valor, 0),
      vencidos: lancamentos.filter(lancamentoVencido).length,
      receita,
      despesa,
      saldo,
    };
  }, [tarefas, notificacoes, chamados, lancamentos, reunioes]);
}

export { CURRENT_USER, ORG };
