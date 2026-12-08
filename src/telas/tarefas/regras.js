/* =========================================================
   REGRAS DO QUADRO — as mesmas do RainByte (App.jsx +
   services.js), num lugar só, para o quadro, o Meu Dia, o
   Painel e o diálogo de tarefa decidirem igual.

     • WIP: coluna com limite cheio não recebe card (bloqueia).
     • Coluna de entrega: mover para ela conclui; sair dela reabre.
     • Todo movimento grava histórico (criar/mover) no card e
       a data em que ele entrou na coluna (aging/estagnação).
     • Card concluído avisa os responsáveis que não são você.
     • Card que nasceu de um chamado leva o chamado junto.
     • Concluídas antigas se arquivam sozinhas (Operação).
     • Alertas automáticos viram avisos, uma vez por item.
     • Ordem manual na etapa (arrastar sobre outro card).
     • Projeto com todas as tarefas entregues se conclui sozinho.
     • Concluir sem deploy ligado pergunta pelo deploy.
   ========================================================= */

import { store, CURRENT_USER, COLUNA_FINAL, concluida, registrar, nomeColaborador, nomeCliente } from '../../dados/store.js';
import { hojeBR, diasAte, lerBR } from '../../dados/datas.js';
import { sincronizarComTarefas } from '../suporte/chamado.js';
import { avisarNoCelular } from '../../integracoes/pushEnviar.js';
import { qtd } from '../../dados/texto.js';

export const eu = () => CURRENT_USER.colaborador_id;

/* ---------- responsáveis (o original aceita vários) ---------- */

/** Todos os responsáveis do card: o principal primeiro. */
export function responsaveisDe(t) {
  const lista = [t?.responsavel_id, ...((t?.responsaveis) || [])].filter(Boolean);
  return [...new Set(lista)];
}

export function ehResponsavel(t, id) {
  return responsaveisDe(t).includes(id);
}

export function nomesResponsaveis(t) {
  const ids = responsaveisDe(t);
  if (!ids.length) return 'Sem responsável';
  return ids.map(nomeColaborador).join(', ');
}

/* ---------- colunas ---------- */

export function colunaFinalId(colunas) {
  return colunas.find((c) => c.final)?.id || COLUNA_FINAL;
}

export const arquivada = (t) => Boolean(t?.arquivada_em);

/** Quantos cards ativos (não arquivados) estão na coluna. */
export function ocupacao(colunaId, tarefas) {
  return tarefas.filter((t) => t.coluna_id === colunaId && !arquivada(t)).length;
}

/** Regra WIP: limite > 0 e coluna já cheia = entrada bloqueada. */
export function wipCheio(coluna, tarefas) {
  const wip = Number(coluna?.wip) || 0;
  return wip > 0 && ocupacao(coluna.id, tarefas) >= wip;
}

/** Dias sem movimento (só fora da coluna de entrega). */
export function diasParada(t) {
  if (concluida(t) || !t.movida_em) return 0;
  const ms = Date.now() - new Date(t.movida_em).getTime();
  return Number.isFinite(ms) ? Math.max(0, Math.floor(ms / 864e5)) : 0;
}

/* ---------- avisos (api.notifications.push) ---------- */

const GATILHO = { tarefa: 'evtTarefa', projeto: 'evtProjeto', chamado: 'evtChamado', reuniao: 'evtReuniao', financeiro: 'evtFinanceiro', contrato: 'evtContrato', aprovacao: 'evtAprov' };
const CATEGORIA = { tarefa: 'Sua tarefa', projeto: 'Projetos', chamado: 'Clientes', contrato: 'Clientes', financeiro: 'Financeiro', aprovacao: 'Aprovações', sistema: 'Sistema' };

/** Aviso para UMA pessoa (`para` = id do colaborador). Respeita
    Configurações → Notificações (sino ligado e o tipo ligado).
    `chave` evita repetir o mesmo alerta. */
export function avisarPessoa({ para, tipo = 'sistema', titulo, detalhe = '', rota = null, chave = null, prioridade = 'normal' }) {
  const cfg = store.settings().notificacoes || {};
  if (cfg.canalApp === false) return null;
  if (GATILHO[tipo] && cfg[GATILHO[tipo]] === false) return null;
  if (chave && store.list('notificacoes').some((n) => n.chave === chave)) return null;
  // Para outra pessoa: também no celular dela (se tiver o app e não estiver com ele aberto).
  if (para && para !== eu()) avisarNoCelular({ para, categoria: ['tarefa', 'projeto'].includes(tipo) ? 'tarefas' : tipo === 'chamado' ? 'conversas' : 'sistema', titulo, corpo: detalhe, rota: rota || '' });
  return store.insert('notificacoes', {
    para: para || eu(), tipo, categoria: CATEGORIA[tipo] || 'Sistema', titulo, detalhe, rota,
    chave, prioridade, em: new Date().toISOString(), quando: 'agora', lido: false,
  });
}

/** Avisos visíveis para mim: os meus e os gerais (sem destinatário). */
export function meusAvisos(lista) {
  return lista.filter((n) => !n.para || n.para === eu());
}

/** "hoje 14:32", "ontem 09:10", "12/05 16:10" — a partir de `em`. */
export function quandoAviso(n) {
  if (!n.em) return n.quando || '';
  const d = new Date(n.em);
  if (Number.isNaN(d.getTime())) return n.quando || '';
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const dia = new Date(d); dia.setHours(0, 0, 0, 0);
  const dif = Math.round((hoje - dia) / 864e5);
  if (dif === 0) return `hoje ${hora}`;
  if (dif === 1) return `ontem ${hora}`;
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hora}`;
}

/* ---------- histórico do card (task_history) ---------- */

function evento(tipo, de = null, para = null, extra = {}) {
  return { em: new Date().toISOString(), quem: CURRENT_USER.nome, tipo, de, para, ...extra };
}

/* ---------- chamado ligado ---------- */

export function chamadoDaTarefa(t) {
  if (!t) return null;
  return (t.chamado_id && store.get('chamados', t.chamado_id))
    || store.list('chamados').find((c) => c.tarefa_id === t.id) || null;
}

/** chamadoStatusFromCol: a etapa da tarefa vira a situação do
    chamado. Quem sabe o mapa etapa → situação é o Atendimento
    (suporte/chamado.js — dev, desenvolvimento, validação, cliente,
    pronto); aqui só disparamos a sincronia logo após o movimento,
    para o chamado seguir a tarefa mesmo com o Atendimento fechado. */
function sincronizarChamado(t) {
  if (!chamadoDaTarefa(t)) return;
  sincronizarComTarefas();
}

/* ---------- ordem manual dentro da etapa (ARQUITETURA-KANBAN §4.6) ----------
   `ordem` é opcional: card antigo sem ordem fica na posição em que
   está no store. Ordenar só muda a exibição; reordenar grava. */

/** Cards ativos da etapa, na ordem manual (a do arrasto). */
export function naOrdem(lista) {
  const pos = new Map(lista.map((t, i) => [t.id, i]));
  const chave = (t) => (Number.isFinite(t.ordem) ? t.ordem : pos.get(t.id));
  return [...lista].sort((a, b) => chave(a) - chave(b));
}

/** Menor e maior posição da etapa. Se algum card ainda não tem
    `ordem`, a etapa inteira é numerada antes (fica estável). */
function ordemDasPontas(colunaId) {
  let lista = naOrdem(store.list('tarefas').filter((t) => t.coluna_id === colunaId && !arquivada(t)));
  if (lista.some((t) => !Number.isFinite(t.ordem))) {
    store.mesclar('tarefas', lista.map((t, n) => ({ id: t.id, ordem: n })), 'id');
    lista = lista.map((t, n) => ({ ...t, ordem: n }));
  }
  const chaves = lista.map((t) => t.ordem);
  return { min: chaves.length ? Math.min(...chaves) : 0, max: chaves.length ? Math.max(...chaves) : -1 };
}

/**
 * Reposiciona o card na etapa em que ele está: antes de `antesDeId`
 * (ou no fim, se nulo). Regrava a ordem da etapa inteira de uma vez.
 */
export function reordenarNaEtapa(t, antesDeId = null) {
  const atual = store.get('tarefas', t.id) || t;
  const lista = naOrdem(store.list('tarefas').filter((x) => x.coluna_id === atual.coluna_id && !arquivada(x) && x.id !== atual.id));
  const i = antesDeId ? lista.findIndex((x) => x.id === antesDeId) : -1;
  lista.splice(i < 0 ? lista.length : i, 0, atual);
  store.mesclar('tarefas', lista.map((x, n) => ({ id: x.id, ordem: n })), 'id');
}

/** Sobe (-1) ou desce (+1) uma posição — o mesmo do arrasto, pelo teclado. */
export function deslocarNaEtapa(t, passo) {
  const lista = naOrdem(store.list('tarefas').filter((x) => x.coluna_id === t.coluna_id && !arquivada(x)));
  const i = lista.findIndex((x) => x.id === t.id);
  const j = i + passo;
  if (i < 0 || j < 0 || j >= lista.length) return false;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  store.mesclar('tarefas', lista.map((x, n) => ({ id: x.id, ordem: n })), 'id');
  return true;
}

/* ---------- campos que mudam quando o card troca de coluna ---------- */

export function camposDeMovimento(t, colunaId, final = COLUNA_FINAL) {
  const campos = {
    coluna_id: colunaId,
    movida_em: new Date().toISOString(),
    concluida_em: colunaId === final ? hojeBR() : null,
    // Chega no fim da etapa, como no arrasto do original.
    ordem: ordemDasPontas(colunaId).max + 1,
    historico: [...(t.historico || []), evento('mover', t.coluna_id, colunaId)],
  };
  if (colunaId !== 'todo' && !t.iniciada_em) campos.iniciada_em = hojeBR();
  return campos;
}

/* ---------- projeto: concluído quando todas as tarefas concluem ----------
   recalcProjectProgress do RainByte: 100% das tarefas na entrega
   conclui o projeto. Se ele foi concluído assim e uma tarefa
   reabre, ele volta para "Em andamento" (o progresso manda). */
export function conferirProjeto(projetoId) {
  if (!projetoId) return;
  const p = store.get('projetos', projetoId);
  if (!p || ['arquivado', 'pausado'].includes(p.status)) return;
  const final = colunaFinalId(store.list('colunas'));
  const doProjeto = store.list('tarefas').filter((t) => t.projeto_id === projetoId);
  const todas = doProjeto.length > 0 && doProjeto.every((t) => t.coluna_id === final);
  if (todas && p.status !== 'concluido') {
    store.update('projetos', p.id, { status: 'concluido', concluido_auto: true, status_antes: p.status });
    if (p.responsavel_id) {
      avisarPessoa({ para: p.responsavel_id, tipo: 'projeto', titulo: `O projeto "${p.nome}" chegou a 100%`, detalhe: 'Todas as tarefas foram concluídas — ele foi marcado como concluído.', rota: `projetos/${p.id}` });
    }
  } else if (!todas && p.status === 'concluido' && p.concluido_auto) {
    store.update('projetos', p.id, { status: p.status_antes || 'andamento', concluido_auto: false });
  }
}

/* ---------- entregas no código (deploys e pull requests ligados) ---------- */

export const deploysDaTarefa = (t) => store.list('deploys').filter((d) => d.tarefa_id === t?.id);
export const pullsDaTarefa = (t) => store.list('pulls').filter((p) => p.tarefa_id === t?.id);

/** Concluída sem deploy ligado e sem "não precisa" → perguntar. */
export function pedeDeploy(t) {
  return Boolean(t) && !t.sem_deploy && deploysDaTarefa(t).length === 0;
}

/** Já está na entrega e ainda pede a pergunta do deploy (quadro, sprint, aba "Sem deploy"). */
export function precisaPerguntarDeploy(t) {
  return Boolean(t) && t.coluna_id === colunaFinalId(store.list('colunas')) && pedeDeploy(t);
}

export function ligarDeploy(t, deployId) {
  store.update('deploys', deployId, { tarefa_id: t.id });
  if (t.sem_deploy) store.update('tarefas', t.id, { sem_deploy: false });
}

export function dispensarDeploy(t) {
  store.update('tarefas', t.id, { sem_deploy: true });
}

/**
 * Mover um card do quadro de desenvolvimento.
 * Devolve { ok, motivo, tarefa } — o motivo é a frase para o aviso.
 */
export function moverNoQuadro(t, colunaId, { forcarWip = false } = {}) {
  if (!t || t.coluna_id === colunaId) return { ok: false, motivo: null };
  const colunas = store.list('colunas');
  const tarefas = store.list('tarefas');
  const destino = colunas.find((c) => c.id === colunaId);
  if (!destino) return { ok: false, motivo: 'Essa etapa não existe mais.' };
  if (!forcarWip && wipCheio(destino, tarefas)) {
    return { ok: false, motivo: `"${destino.nome}" já está no limite (${destino.wip}). Conclua uma tarefa antes de puxar outra.` };
  }
  const final = colunaFinalId(colunas);
  const origem = colunas.find((c) => c.id === t.coluna_id);
  const tarefa = store.update('tarefas', t.id, camposDeMovimento(t, colunaId, final));
  registrar({ categoria: 'dados', acao: 'moveu', colecao: 'tarefas', texto: `moveu a tarefa ${t.codigo} de ${origem?.nome || '—'} para ${destino.nome}` });

  if (colunaId === final) {
    responsaveisDe(t).filter((p) => p !== eu()).forEach((p) => avisarPessoa({
      para: p, tipo: 'tarefa', titulo: `Sua tarefa ${t.codigo} foi para "${destino.nome}"`,
      detalhe: `“${t.titulo}” — movida por ${CURRENT_USER.nome}.`, rota: `tarefas/${t.id}`,
    }));
  }
  sincronizarChamado(t);
  conferirProjeto(t.projeto_id);
  return { ok: true, tarefa, pedirDeploy: colunaId === final && pedeDeploy(tarefa) };
}

/** Criar tarefa no quadro dev (createTask). */
export function criarTarefa(dados) {
  const colunaId = dados.coluna_id || 'todo';
  const final = colunaFinalId(store.list('colunas'));
  const t = store.insert('tarefas', {
    tags: [],
    ...dados,
    codigo: store.proximoCodigo('tarefas', 'RB'),
    criada_em: hojeBR(),
    movida_em: new Date().toISOString(),
    iniciada_em: colunaId !== 'todo' ? hojeBR() : null,
    concluida_em: colunaId === final ? hojeBR() : null,
    // Tarefa nova entra no topo da etapa (tasks.unshift do original).
    ordem: ordemDasPontas(colunaId).min - 1,
    historico: [evento('criar', null, colunaId)],
    comentarios: [],
  });
  responsaveisDe(t).forEach((p) => avisarPessoa({
    para: p, tipo: 'tarefa', titulo: `Você foi atribuído à tarefa ${t.codigo}`, detalhe: `“${t.titulo}”`, rota: `tarefas/${t.id}`,
  }));
  conferirProjeto(t.projeto_id);
  return t;
}

/** Editar tarefa: se a etapa mudou, conta como movimento. */
export function editarTarefa(original, dados) {
  let campos = { ...dados };
  const mudouEtapa = dados.coluna_id && dados.coluna_id !== original.coluna_id;
  if (mudouEtapa) {
    campos = { ...campos, ...camposDeMovimento(original, dados.coluna_id, colunaFinalId(store.list('colunas'))) };
  }
  const nova = store.update('tarefas', original.id, campos);
  if (mudouEtapa) sincronizarChamado(original);
  // Quem entrou agora como responsável fica sabendo.
  const antes = responsaveisDe(original);
  responsaveisDe(nova).filter((p) => !antes.includes(p) && p !== eu()).forEach((p) => avisarPessoa({
    para: p, tipo: 'tarefa', titulo: `Você foi atribuído à tarefa ${nova.codigo}`, detalhe: `“${nova.titulo}”`, rota: `tarefas/${nova.id}`,
  }));
  conferirProjeto(nova.projeto_id);
  if (original.projeto_id && original.projeto_id !== nova.projeto_id) conferirProjeto(original.projeto_id);
  return nova;
}

/** Apagar tarefa (o projeto dela reavalia o progresso). */
export function apagarTarefa(t) {
  store.remove('tarefas', t.id);
  conferirProjeto(t.projeto_id);
}

export function comentar(t, texto) {
  const c = { id: `cm${Date.now().toString(36)}`, em: new Date().toISOString(), quem: CURRENT_USER.nome, quem_id: eu(), texto };
  return store.update('tarefas', t.id, { comentarios: [...(t.comentarios || []), c] });
}

/* ---------- arquivamento (archiveDoneCards / restoreCard) ---------- */

/**
 * Arquiva as concluídas. `dias` null = todas (manual); número =
 * só as que estão na coluna de entrega há pelo menos esse tempo.
 * Arquivada sai do quadro, mas continua contando no progresso.
 */
export function arquivarConcluidas(dias = null) {
  const final = colunaFinalId(store.list('colunas'));
  const agora = Date.now();
  const alvo = store.list('tarefas').filter((t) => {
    if (t.coluna_id !== final || arquivada(t)) return false;
    if (dias == null) return true;
    const desde = t.movida_em ? new Date(t.movida_em).getTime() : lerBR(t.concluida_em)?.getTime();
    return Boolean(desde) && agora - desde >= dias * 864e5;
  });
  if (!alvo.length) return 0;
  const iso = new Date().toISOString();
  store.mesclar('tarefas', alvo.map((t) => ({ id: t.id, arquivada_em: iso })), 'id');
  registrar({ categoria: 'dados', acao: 'arquivou', colecao: 'tarefas', texto: `arquivou ${alvo.length} ${qtd(alvo.length, 'tarefa concluída', 'tarefas concluídas')}${dias == null ? '' : ' automaticamente'}` });
  return alvo.length;
}

export function restaurarTarefa(t) {
  store.update('tarefas', t.id, { arquivada_em: null });
  registrar({ categoria: 'dados', acao: 'restaurou', colecao: 'tarefas', texto: `restaurou a tarefa ${t.codigo} ao quadro` });
}

let jaAutoArquivou = false;
/** Roda uma vez por sessão (Configurações → Operação). */
export function autoArquivar() {
  if (jaAutoArquivou) return 0;
  jaAutoArquivou = true;
  const cfg = store.settings().operacao || {};
  if (cfg.kbAutoArq === false) return 0;
  return arquivarConcluidas(Number(cfg.kbArqDias) || 14);
}

/* ---------- alertas automáticos (runAutoAlerts) ---------- */

let jaAlertou = false;
/** Uma vez por sessão; cada item só avisa uma vez (chave). */
export function alertasAutomaticos() {
  if (jaAlertou) return;
  jaAlertou = true;
  // 1) Contratos vigentes vencendo em até 30 dias
  store.list('contratos').forEach((c) => {
    if (c.status && c.status !== 'vigente') return;
    const n = diasAte(c.fim);
    if (n == null || n < 0 || n > 30) return;
    avisarPessoa({ tipo: 'contrato', chave: `contrato-venc:${c.id}:${c.fim}`, prioridade: 'atencao', titulo: `Contrato de ${nomeCliente(c.cliente_id)} vence em ${c.fim}`, detalhe: `${c.codigo || ''} · renovar ou encerrar`, rota: `contratos/${c.id}` });
  });
  // 2) Lançamentos vencidos
  store.list('lancamentos').forEach((l) => {
    if (l.pago) return;
    const n = diasAte(l.data);
    if (n == null || n >= 0) return;
    avisarPessoa({ tipo: 'financeiro', chave: `fin-venc:${l.id}`, prioridade: 'atencao', titulo: `Lançamento vencido: ${l.descricao}`, detalhe: `venceu em ${l.data}`, rota: `${l.tipo === 'receita' ? 'receber' : 'pagar'}/${l.id}` });
  });
  // 3) Faturas em atraso
  store.list('faturas').forEach((f) => {
    if (['paga', 'cancelada'].includes(f.status)) return;
    const n = diasAte(f.vencimento);
    if (f.status !== 'atrasada' && (n == null || n >= 0)) return;
    avisarPessoa({ tipo: 'financeiro', chave: `fatura-venc:${f.id}`, prioridade: 'atencao', titulo: `Fatura ${f.codigo} de ${nomeCliente(f.cliente_id)} em atraso`, detalhe: `venceu em ${f.vencimento}`, rota: `faturamento/${f.id}` });
  });
  // 4) Tarefas atrasadas → responsável principal
  const final = colunaFinalId(store.list('colunas'));
  store.list('tarefas').forEach((t) => {
    if (t.coluna_id === final || arquivada(t)) return;
    const n = diasAte(t.prazo);
    if (n == null || n >= 0) return;
    avisarPessoa({ para: responsaveisDe(t)[0] || eu(), tipo: 'tarefa', chave: `tarefa-atraso:${t.id}:${t.prazo}`, prioridade: 'atencao', titulo: `Tarefa ${t.codigo} está atrasada`, detalhe: `“${t.titulo}” — prazo era ${t.prazo}`, rota: `tarefas/${t.id}` });
  });
  // 5) Chamado aberto há mais de 24 h (SLA) → atendente
  store.list('chamados').forEach((c) => {
    if (c.status === 'resolvido') return;
    const d = lerBR(c.aberto);
    if (!d) return;
    const [, hm = '00:00'] = String(c.aberto).split(' ');
    const [h, m] = hm.split(':').map(Number);
    d.setHours(h || 0, m || 0);
    if ((Date.now() - d.getTime()) / 36e5 < 24) return;
    avisarPessoa({ para: c.responsavel_id || eu(), tipo: 'chamado', chave: `chamado-sla:${c.id}`, prioridade: 'atencao', titulo: `Atendimento ${c.codigo} aberto há mais de 24 h`, detalhe: `${c.assunto} · ${nomeCliente(c.cliente_id)}`, rota: `atendimento/${c.id}` });
  });
}

/* ---------- papel (dashboard e quadros por departamento) ---------- */

/** Código do papel atual: ADMIN, GESTOR, COLABORADOR, SUPORTE, FINANCEIRO. */
export function meuPapel() {
  const p = store.list('papeis').find((x) => x.nome === CURRENT_USER.papel);
  return p?.codigo || (CURRENT_USER.papel === 'Administrador' ? 'ADMIN' : 'COLABORADOR');
}

export function meuDepartamento() {
  return store.get('colaboradores', eu())?.dept || '';
}
