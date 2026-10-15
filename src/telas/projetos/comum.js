import { store, CURRENT_USER } from '../../dados/store.js';
import { diasAte, hojeBR, dataRelativa } from '../../dados/datas.js';
import { criarTarefa, avisarPessoa } from '../tarefas/regras.js';

/* =========================================================
   PROJETOS — regras comuns do hub
   =========================================================
   Tudo que mais de uma tela do hub Projetos precisa saber:
   as situações do projeto (as seis do RainByte), o estado
   derivado (atrasado é calculado, não digitado), os modelos
   de projeto e a criação de projeto com aviso ao responsável.
   ========================================================= */

/** As situações que a pessoa escolhe (NewProjectModal do RainByte).
    "Atrasado" não está aqui: sai do prazo, sozinho. */
export const ESTADOS_PROJETO = {
  planejado: ['Planejado', 'purple'],
  andamento: ['Em andamento', 'blue'],
  teste: ['Em teste', 'orange'],
  pausado: ['Pausado', 'gray'],
  concluido: ['Concluído', 'green'],
  arquivado: ['Arquivado', 'gray'],
};

export const opEstadosProjeto = () => Object.entries(ESTADOS_PROJETO)
  .filter(([id]) => id !== 'pausado')
  .map(([value, [label]]) => ({ value, label }));

/** Encerrado = não conta mais como ativo. */
export const projetoEncerrado = (p) => ['concluido', 'arquivado'].includes(p.status);

/** Estado do projeto como a pessoa entende. Atraso só vale para
    o que ainda está aberto; planejado e em teste mantêm o nome. */
export function situacao(p) {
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

/** Cria o projeto com código e avisa o responsável (regra do
    createProject do RainByte: notifica quem não é você). */
export function criarProjeto(dados) {
  const p = store.insert('projetos', {
    cliente_id: null, responsavel_id: CURRENT_USER.colaborador_id, prioridade: 'media',
    inicio: hojeBR(), prazo: dataRelativa(30), status: 'andamento', descricao: '',
    ...dados,
    codigo: store.proximoCodigo('projetos', 'PRJ'),
  });
  if (p.responsavel_id && p.responsavel_id !== CURRENT_USER.colaborador_id) {
    // Aviso para o responsável (não para quem criou), como o
    // api.notifications.push(resp, "projeto", …) do original.
    avisarPessoa({
      para: p.responsavel_id, tipo: 'projeto',
      titulo: `Você é responsável pelo novo projeto "${p.nome}"`,
      detalhe: `Prazo ${p.prazo}`, rota: `projetos/${p.id}`,
    });
  }
  return p;
}

/* ---------- Modelos de projeto (aba Templates das Sprints) ----------
   Moram na coleção `modelos_projeto`. Enquanto a semente não
   traz a coleção, os quatro modelos do RainByte entram uma vez
   (marcado em Configurações → projetos), como uma lista mestra. */
export const MODELOS_PADRAO = [
  { nome: 'Implantação de ERP', tarefas: ['Levantamento de requisitos', 'Configuração inicial', 'Migração de dados', 'Treinamento', 'Go-live'] },
  { nome: 'Desenvolvimento de app', tarefas: ['Protótipo', 'Backend', 'Frontend', 'Testes', 'Publicação'] },
  { nome: 'Projeto de integração', tarefas: ['Mapear APIs', 'Implementar conector', 'Homologação', 'Deploy'] },
  { nome: 'Portal / site', tarefas: ['UX/UI', 'Maquetação', 'Implementação', 'Conteúdo', 'Lançamento'] },
];

export function garantirModelos() {
  if (store.list('modelos_projeto').length) return;
  if (store.settings().projetos?.modelosIniciados) return;
  MODELOS_PADRAO.forEach((m) => store.insert('modelos_projeto', { nome: m.nome, tarefas: m.tarefas.join('\n') }));
  store.saveSettings('projetos', { modelosIniciados: true });
}

/** "Criar projeto" a partir de um modelo: o projeto + uma tarefa
    em A fazer para cada etapa (criarDoTemplate do RainByte). */
export function criarDoModelo(modelo, extra = {}) {
  // `extra` (cliente, responsável, prazo, nome) vem dos fluxos guiados.
  const p = criarProjeto({ nome: modelo.nome, descricao: `Projeto a partir do modelo "${modelo.nome}".`, ...extra });
  // Cada etapa entra pelo mesmo caminho do quadro (código RB,
  // histórico e datas do fluxo), em A fazer.
  (modelo.tarefas || []).forEach((titulo) => {
    criarTarefa({
      titulo, projeto_id: p.id, responsavel_id: null, prioridade: 'media', prazo: p.prazo,
      coluna_id: 'todo', sprint_id: null, release_id: null, pontos: null, tags: [],
    });
  });
  return p;
}

/** Rótulo e tom de um estado. Registro antigo, com situação fora
    da lista (ou sem situação), mostra o valor cru em cinza em vez
    de quebrar a tela. */
export const pegar = (mapa, k) => mapa[k] || [k ? String(k) : '—', 'gray'];

/** Linhas de texto → lista (uma etapa por linha). */
export const linhas = (texto) => String(texto || '').split('\n').map((s) => s.trim()).filter(Boolean);
