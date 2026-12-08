/* =========================================================
   QUADROS POR DEPARTAMENTO (KanbanHub + GenericBoard)
   =========================================================
   Coleção `quadros`: { id, nome, departamento, tipo, ordem,
     colunas: [{ id, nome, wip, final, ordem }],
     cards:   [{ id, titulo, coluna_id, responsavel_id, responsaveis,
                 prioridade, prazo, descricao, ordem, movida_em,
                 arquivada_em, origem }] }
   Coleção `modelos_quadro`: { id, nome, departamento, tipo, colunas: [nomes] }

   Regras (ARQUITETURA-KANBAN.md §4):
     1. WIP bloqueia a entrada numa coluna cheia.
     2. UMA coluna de entrega por quadro.
     3. Quadro com departamento só aparece para aquele time
        (Administrador e Gestor veem todos).
     4. Movimento auditado; concluir avisa os responsáveis.
     5. Excluir quadro leva colunas e cards; coluna só sai vazia.
   ========================================================= */

import { store, CURRENT_USER, registrar } from '../../dados/store.js';
import { hojeBR } from '../../dados/datas.js';
import { avisarPessoa, responsaveisDe, eu, meuPapel, meuDepartamento } from './regras.js';
import { qtd } from '../../dados/texto.js';

/* Modelos do RainByte (seed `board_templates`) — usados enquanto a
   coleção `modelos_quadro` não existe na semente. */
export const MODELOS_PADRAO = [
  { id: 'tpl_sup', nome: 'Suporte', departamento: 'Suporte', tipo: 'suporte', colunas: ['Triagem', 'Em atendimento', 'Aguardando cliente', 'Resolvido'] },
  { id: 'tpl_com', nome: 'Comercial', departamento: 'Comercial', tipo: 'pipeline', colunas: ['Lead', 'Qualificado', 'Proposta', 'Negociação', 'Ganho'] },
  { id: 'tpl_rh', nome: 'Recrutamento', departamento: 'RH', tipo: 'recrutamento', colunas: ['Vagas', 'Triagem', 'Entrevista', 'Proposta', 'Contratado'] },
  { id: 'tpl_mkt', nome: 'Marketing', departamento: 'Marketing', tipo: 'marketing', colunas: ['Backlog', 'Em produção', 'Revisão', 'Publicado'] },
  { id: 'tpl_gen', nome: 'Genérico', departamento: '', tipo: 'generico', colunas: ['A fazer', 'Fazendo', 'Feito'] },
];

const novoId = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function listaModelos(colecao) {
  return colecao.length ? colecao : MODELOS_PADRAO;
}

/* Enquanto a coleção está vazia o padrão é só leitura; na primeira
   mudança ele é gravado para a mudança ter onde morar. */
function materializar() {
  if (!store.list('modelos_quadro').length) {
    MODELOS_PADRAO.slice().reverse().forEach((m) => store.insert('modelos_quadro', { ...m }));
  }
}

export function salvarModelo({ nome, departamento, colunas }) {
  materializar();
  return store.insert('modelos_quadro', { id: novoId('tpl_'), nome, departamento, tipo: 'custom', colunas });
}

export function apagarModelo(m) {
  materializar();
  store.remove('modelos_quadro', m.id);
}

/** makeColumns: a última coluna nasce como a de entrega. */
export function montarColunas(nomes) {
  return nomes.map((nome, i) => ({ id: `c${i}_${Math.random().toString(36).slice(2, 6)}`, nome, wip: 0, final: i === nomes.length - 1, ordem: i }));
}

export function criarQuadro({ nome, departamento, tipo, colunas }) {
  const ordem = store.list('quadros').length;
  return store.insert('quadros', { id: novoId('brd_'), nome, departamento, tipo, colunas: montarColunas(colunas), cards: [], ordem });
}

/** RBAC por departamento. */
export function quadrosVisiveis(quadros) {
  const podeTudo = ['ADMIN', 'GESTOR'].includes(meuPapel());
  const norm = (x) => String(x || '').trim().toLowerCase();
  const dept = norm(meuDepartamento());
  return [...quadros]
    .sort((a, b) => (a.ordem || 0) - (b.ordem || 0))
    .filter((q) => podeTudo || !q.departamento || norm(q.departamento) === dept);
}

/* ---------- colunas ---------- */

export function colunasDe(q) {
  return [...(q.colunas || [])].sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
}

export function salvarColuna(q, coluna, patch) {
  q = store.get('quadros', q.id) || q;
  let colunas;
  if (!coluna) {
    const nova = { id: novoId('c'), nome: patch.nome, wip: patch.wip || 0, final: !!patch.final, ordem: (q.colunas || []).length };
    colunas = [...(q.colunas || []), nova];
    if (nova.final) colunas = colunas.map((c) => (c.id === nova.id ? c : { ...c, final: false }));
  } else {
    colunas = (q.colunas || []).map((c) => (c.id === coluna.id ? { ...c, ...patch } : c));
    // Regra: UMA coluna de entrega por quadro.
    if (patch.final) colunas = colunas.map((c) => (c.id === coluna.id ? c : { ...c, final: false }));
  }
  store.update('quadros', q.id, { colunas });
}

/** Coluna só sai vazia. Devolve a frase de erro, ou null. */
export function apagarColuna(q, coluna) {
  q = store.get('quadros', q.id) || q;
  if ((q.cards || []).some((c) => c.coluna_id === coluna.id && !c.arquivada_em)) return 'Essa coluna tem cards. Mova-os antes de apagar.';
  store.update('quadros', q.id, { colunas: (q.colunas || []).filter((c) => c.id !== coluna.id) });
  return null;
}

/* ---------- cards ---------- */

const ativos = (q) => (q.cards || []).filter((c) => !c.arquivada_em);

export function wipCheioNoQuadro(q, coluna) {
  const wip = Number(coluna?.wip) || 0;
  return wip > 0 && ativos(q).filter((c) => c.coluna_id === coluna.id).length >= wip;
}

export function criarCard(q, dados) {
  q = store.get('quadros', q.id) || q;
  const naColuna = ativos(q).filter((c) => c.coluna_id === dados.coluna_id);
  const ordem = naColuna.reduce((mx, c) => Math.max(mx, Number.isFinite(c.ordem) ? c.ordem : 0), -1) + 1;
  const card = { id: novoId('card_'), ...dados, origem: null, ordem, movida_em: new Date().toISOString(), criada_em: hojeBR() };
  store.update('quadros', q.id, { cards: [...(q.cards || []), card] });
  responsaveisDe(card).filter((p) => p !== eu()).forEach((p) => avisarPessoa({ para: p, tipo: 'tarefa', titulo: `Você recebeu o card "${card.titulo}" no quadro ${q.nome}`, rota: 'tarefas' }));
  return card;
}

export function salvarCard(q, card, dados) {
  q = store.get('quadros', q.id) || q;
  const antes = responsaveisDe(card);
  store.update('quadros', q.id, { cards: (q.cards || []).map((c) => (c.id === card.id ? { ...c, ...dados } : c)) });
  responsaveisDe(dados).filter((p) => !antes.includes(p) && p !== eu()).forEach((p) => avisarPessoa({ para: p, tipo: 'tarefa', titulo: `Você recebeu o card "${dados.titulo}" no quadro ${q.nome}`, rota: 'tarefas' }));
}

export function apagarCard(q, card) {
  q = store.get('quadros', q.id) || q;
  store.update('quadros', q.id, { cards: (q.cards || []).filter((c) => c.id !== card.id) });
}

/** Cards na ordem manual (a do arrasto); sem `ordem`, vale a posição. */
export function cardsNaOrdem(lista) {
  const pos = new Map(lista.map((c, i) => [c.id, i]));
  const chave = (c) => (Number.isFinite(c.ordem) ? c.ordem : pos.get(c.id));
  return [...lista].sort((a, b) => chave(a) - chave(b));
}

/** Reposiciona o card na coluna dele: antes de `antesDeId` (ou no fim). */
export function reordenarCard(q, card, antesDeId = null) {
  q = store.get('quadros', q.id) || q;
  const atual = (q.cards || []).find((c) => c.id === card.id) || card;
  const lista = cardsNaOrdem(ativos(q).filter((c) => c.coluna_id === atual.coluna_id && c.id !== atual.id));
  const i = antesDeId ? lista.findIndex((c) => c.id === antesDeId) : -1;
  lista.splice(i < 0 ? lista.length : i, 0, atual);
  const nova = new Map(lista.map((c, n) => [c.id, n]));
  store.update('quadros', q.id, { cards: (q.cards || []).map((c) => (nova.has(c.id) ? { ...c, ordem: nova.get(c.id) } : c)) });
}

/** Devolve { ok, motivo }. */
export function moverCard(q, card, colunaId) {
  q = store.get('quadros', q.id) || q;
  if (!card || card.coluna_id === colunaId) return { ok: false, motivo: null };
  const destino = (q.colunas || []).find((c) => c.id === colunaId);
  if (!destino) return { ok: false, motivo: null };
  if (wipCheioNoQuadro(q, destino)) return { ok: false, motivo: `"${destino.nome}" já está no limite (${destino.wip}). Conclua antes de puxar mais.` };
  const origem = (q.colunas || []).find((c) => c.id === card.coluna_id);
  const fim = ativos(q).filter((c) => c.coluna_id === colunaId).reduce((mx, c) => Math.max(mx, Number.isFinite(c.ordem) ? c.ordem : 0), -1) + 1;
  store.update('quadros', q.id, { cards: (q.cards || []).map((c) => (c.id === card.id ? { ...c, coluna_id: colunaId, movida_em: new Date().toISOString(), ordem: fim } : c)) });
  registrar({ categoria: 'dados', acao: 'moveu', colecao: 'quadros', texto: `moveu o card "${card.titulo}" de ${origem?.nome || '—'} para ${destino.nome} (${q.nome})` });
  if (destino.final) {
    responsaveisDe(card).filter((p) => p !== eu()).forEach((p) => avisarPessoa({ para: p, tipo: 'tarefa', titulo: `Seu card "${card.titulo}" foi concluído por ${CURRENT_USER.nome}`, detalhe: q.nome, rota: 'tarefas' }));
  }
  return { ok: true };
}

/** Arquiva os cards da coluna de entrega. Devolve { n, motivo }. */
export function arquivarCardsConcluidos(q) {
  q = store.get('quadros', q.id) || q;
  const final = (q.colunas || []).find((c) => c.final);
  if (!final) return { n: 0, motivo: 'Defina uma coluna de entrega (configuração da coluna) antes de arquivar.' };
  const alvo = ativos(q).filter((c) => c.coluna_id === final.id);
  if (!alvo.length) return { n: 0, motivo: 'Nenhum card concluído para arquivar.' };
  const ids = new Set(alvo.map((c) => c.id));
  const iso = new Date().toISOString();
  store.update('quadros', q.id, { cards: (q.cards || []).map((c) => (ids.has(c.id) ? { ...c, arquivada_em: iso } : c)) });
  registrar({ categoria: 'dados', acao: 'arquivou', colecao: 'quadros', texto: `arquivou ${alvo.length} ${qtd(alvo.length, 'card concluído', 'cards concluídos')} em ${q.nome}` });
  return { n: alvo.length, motivo: null };
}

export function restaurarCard(q, card) {
  q = store.get('quadros', q.id) || q;
  store.update('quadros', q.id, { cards: (q.cards || []).map((c) => (c.id === card.id ? { ...c, arquivada_em: null } : c)) });
  registrar({ categoria: 'dados', acao: 'restaurou', colecao: 'quadros', texto: `restaurou o card "${card.titulo}" em ${q.nome}` });
}
