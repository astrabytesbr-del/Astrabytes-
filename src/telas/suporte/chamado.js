import { store, CURRENT_USER, nomeColaborador, registrar } from '../../dados/store.js';
import { lerBR, hojeBR, horaAgora, dataRelativa } from '../../dados/datas.js';
import { opCadastro } from '../../app/opcoes.js';
import { criarTarefa } from '../tarefas/regras.js';
import { enviarWhatsapp, responderChamadoPorEmail, quemNoChamado } from '../../integracoes/sincronia.js';
import { CANAL_OO, responderNoOrcaone } from '../../integracoes/orcaone.js';
import { numeroBloqueado, remetenteBloqueado, comAssinatura } from './expediente.js';
import { cancelarRobo } from './automacoes.js';
import { pode } from '../equipe/regras.js';
import { avisarNoCelular } from '../../integracoes/pushEnviar.js';

/* =========================================================
   REGRAS DO CHAMADO — uma fonte só para Chamados e Conversas
   =========================================================
   Paridade com o RainByte (TicketsView + services.tickets +
   FLUXO-SUPORTE-DEV): situações do chamado, prazo de resposta
   (SLA), triagem para o desenvolvimento, sincronia com o
   quadro, finalização com registro e o aviso ao cliente.

   Situações (original → Neo):
     PENDENTE ............ aguardando      (cliente escreveu, falta a nossa resposta)
     ABERTO/ANDAMENTO .... andamento
     AGUARDANDO .......... cliente         (esperando o retorno do cliente)
     AGUARDANDO DEV ...... dev
     EM DESENVOLVIMENTO .. desenvolvimento
     EM VALIDACAO ........ validacao
     RESOLVIDO ........... pronto          (o dev entregou; falta avisar o cliente)
     FECHADO ............. resolvido       (atendimento encerrado)
   ========================================================= */

export const ESTADOS = {
  aguardando: { nome: 'Esperando resposta', tone: 'coral', grupo: 'pendentes' },
  andamento: { nome: 'Em andamento', tone: 'blue', grupo: 'abertos' },
  cliente: { nome: 'Esperando o cliente', tone: 'orange', grupo: 'pendentes' },
  dev: { nome: 'Com o desenvolvimento', tone: 'purple', grupo: 'pendentes' },
  desenvolvimento: { nome: 'Em desenvolvimento', tone: 'purple', grupo: 'abertos' },
  validacao: { nome: 'Em validação', tone: 'purple', grupo: 'abertos' },
  pronto: { nome: 'Pronto para avisar', tone: 'green', grupo: 'abertos' },
  resolvido: { nome: 'Resolvido', tone: 'green', grupo: 'fechados' },
};

/** Situação legível de um status, à prova de valor desconhecido. */
export const estadoDe = (status) => ESTADOS[status] || ESTADOS.andamento;

/** Mapa no formato antigo [rótulo, tom] — o que as telas já usavam. */
export const ESTADO = Object.fromEntries(Object.entries(ESTADOS).map(([k, v]) => [k, [v.nome, v.tone]]));
export const opEstados = () => Object.entries(ESTADOS).map(([value, v]) => ({ value, label: v.nome }));

export const fechado = (c) => c.status === 'resolvido';

/* ---------------- ciclo do atendimento (Conversas, WhatsApp, E-mail) ----------------
     aguardando  chegou e ninguém assumiu: a equipe VÊ, mas não responde
                 (só a triagem automática fala); "Assumir" leva para Abertos
     aberto      tem dono (quem assumiu, ou para quem foi passado): só o
                 dono responde; outro atendente pode assumir para si
     encerrado   resolvido; "Reabrir" volta para Abertos com quem reabriu
   Registros antigos sem `assumido` contam o responsável como dono. */
export const temDono = (c) => !!c && !fechado(c) && (c.assumido === true || (c.assumido == null && !!c.responsavel_id));
export const etapaDoAtendimento = (c) => (fechado(c) ? 'encerrado' : temDono(c) ? 'aberto' : 'aguardando');
export const souDono = (c) => temDono(c) && c.responsavel_id === CURRENT_USER.colaborador_id;

/* Privacidade da carteira (Configurações → Suporte → "Atendente vê só os
   próprios atendimentos"). Ligada: Aguardando é de todos; Abertos e
   Encerrados, só os do próprio atendente. Quem tem "Ver atendimentos de
   todos" (admin, gestor) continua vendo tudo. Desligada: todos veem tudo. */
export const soOsMeus = () => (store.settings().suporte || {}).soOsMeus === true;
export function podeVerAtendimento(c, verTodos = pode('atendimento:ver_todos')) {
  if (!c || !soOsMeus() || verTodos) return true;
  if (etapaDoAtendimento(c) === 'aguardando') return true;
  return c.responsavel_id === CURRENT_USER.colaborador_id;
}
/** Quanto tempo está na fila ("5 min", "2 h", "3 dias"), pela 1ª mensagem. */
export function esperaDe(c, primeiraEm) {
  const ms = Date.now() - (Number(primeiraEm) || 0);
  if (!primeiraEm || ms < 0) return '';
  const min = Math.floor(ms / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h} h` : `${Math.floor(h / 24)} dia${h >= 48 ? 's' : ''}`;
}
export const comDev = (c) => ['dev', 'desenvolvimento', 'validacao'].includes(c.status);

export const PRIO = { alta: ['Alta', 'coral'], media: ['Média', 'orange'], baixa: ['Baixa', 'gray'] };

/* Listas do RainByte usadas como reserva enquanto o cadastro
   (Configurações → Cadastros) não tiver o tipo preenchido. */
export const RESERVA = {
  canal: ['WhatsApp', 'E-mail', 'Portal', 'Telefone'],
  sistema: ['RainERP', 'RainPDV', 'RainByte Fiscal', 'RainByte Bridge', 'Outro'],
  categoria_chamado: ['Suporte', 'Fiscal', 'Estoque', 'PDV', 'TEF', 'Financeiro', 'Relatório', 'Infraestrutura'],
  departamento: ['Suporte', 'Desenvolvimento', 'Comercial', 'Financeiro'],
  tag: [],
};
/** Opções de um cadastro, com a lista do original como reserva. */
export function opLista(tipo, vazio) {
  const doCadastro = opCadastro(tipo);
  const base = doCadastro.length ? doCadastro : (RESERVA[tipo] || []).map((n) => ({ value: n, label: n }));
  return vazio ? [{ value: '', label: vazio }, ...base] : base;
}

/** Padrão do seletor de cadastro (CadastroSelect `padrao`) para os tipos do chamado. */
export const padraoChamado = (tipo) => RESERVA[tipo] || [];

/* ---------------- quem pode o quê ---------------- */

/** Papel de quem está usando (ADMIN, GESTOR, SUPORTE…). Sem usuário = ADMIN, como o original. */
export function meuPapel() {
  const u = store.list('usuarios').find((x) => x.colaborador_id === CURRENT_USER.colaborador_id);
  const p = u ? store.get('papeis', u.papel_id) : null;
  return String(p?.codigo || 'ADMIN').toUpperCase();
}

/** Departamento travado (original: TicketsView deptFilter). ADMIN e GESTOR veem
    todos; os demais, só o do próprio cadastro. Chamado sem departamento é de todos
    (o original olhava a categoria; aqui o campo certo é `departamento`). */
export function departamentoTravado() {
  if (['ADMIN', 'GESTOR'].includes(meuPapel())) return '';
  return store.get('colaboradores', CURRENT_USER.colaborador_id)?.dept || '';
}
export function podeVerDepartamento(c, travado = departamentoTravado()) {
  if (!travado || !c.departamento) return true;
  return norm(c.departamento) === norm(travado);
}
const norm = (x) => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/** Responder ao cliente (original: atendimento:enviar). O papel Suporte do
    Neo traz chamado:atender — vale também, para não travar quem atende. */
export const podeResponder = () => pode('atendimento:enviar') || pode('chamado:atender');

/** Contato bloqueado (WhatsApp ou remetente de e-mail): some das filas. */
export const contatoBloqueado = (c) => (c.canal === 'WhatsApp' && numeroBloqueado(c.telefone)) || (c.canal === 'E-mail' && remetenteBloqueado(c.email));

/* ---------------- prazo de resposta (SLA) ---------------- */

/* Padrão do RainByte (TicketsView._slaHoras): 2 h · 8 h · 24 h,
   sobrescrito por Configurações → Suporte. */
const SLA_PADRAO = { alta: 2, media: 8, baixa: 24 };

/** Horas desde a abertura e se estourou o prazo. Chamado fechado
    não estoura; chamado parado no desenvolvimento também não — o
    prazo de atendimento é sobre comunicação, não sobre o dev
    (FLUXO-SUPORTE-DEV §7). */
export function sla(c) {
  const s = store.settings().suporte || {};
  const limite = Number({ alta: s.slaAlta, media: s.slaMedia, baixa: s.slaBaixa }[c.prioridade]) || SLA_PADRAO[c.prioridade] || 8;
  const [data, hora = '00:00'] = String(c.aberto || '').split(' ');
  const d = lerBR(data);
  if (!d) return { horas: 0, limite, estourou: false };
  const [h, m] = hora.split(':').map(Number);
  d.setHours(h || 0, m || 0);
  const horas = Math.max(0, (Date.now() - d.getTime()) / 36e5);
  return { horas, limite, estourou: !fechado(c) && !comDev(c) && horas > limite };
}

export const fmtHoras = (h) => (h < 1 ? `${Math.round(h * 60)} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} dias`);

/** Última fala é do cliente → ele está esperando a nossa resposta. */
export function semResposta(c, falas = store.list('falas')) {
  const ult = falas.filter((f) => f.chamado_id === c.id && f.de !== 'nota')
    .sort((a, b) => (b.em || 0) - (a.em || 0))[0];
  return !!ult && ult.de === 'deles';
}

/** Fechado neste mês (métrica "Concluídos no mês"). */
export function fechadoNoMes(c) {
  if (!fechado(c) || !c.fechado_em) return false;
  const d = lerBR(c.fechado_em);
  const n = new Date();
  return !!d && d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
}

function nota(chamadoId, texto) {
  store.insert('falas', { chamado_id: chamadoId, de: 'nota', autor: CURRENT_USER.colaborador_id, texto, hora: horaAgora(), em: Date.now() });
}

/* ---------------- falar no canal ---------------- */

/** Assinatura do WhatsApp (Configurações → Suporte → assinarWa, ligada por
    padrão): "*Nome:*" em cima, com quem ESTÁ respondendo (original: addTicketMsg). */
export function assinarWhatsapp(texto) {
  if ((store.settings().suporte || {}).assinarWa === false || !texto) return texto;
  const quem = CURRENT_USER.nome || '';
  return quem && !texto.startsWith(`*${quem}:*`) ? `*${quem}:*\n${texto}` : texto;
}

/** Manda texto para o cliente pelo canal do chamado (sem anexos). Assinado
    como no original: WhatsApp com o nome, e-mail com a assinatura do atendente. */
export function falarNoCanal(ch, texto) {
  cancelarRobo(ch.id);
  if (ch.canal === 'WhatsApp') return enviarWhatsapp(ch, assinarWhatsapp(texto));
  if (ch.canal === 'E-mail') return responderChamadoPorEmail(ch, comAssinatura(texto), []);
  if (ch.canal === CANAL_OO) return responderNoOrcaone(ch, texto);
  return Promise.resolve(store.insert('falas', { chamado_id: ch.id, de: 'nossa', autor: CURRENT_USER.colaborador_id, texto, hora: horaAgora(), em: Date.now() }));
}

/** RESOLVIDO → avisa o cliente e espera a confirmação dele (original: AVISAR CLIENTE). */
export function avisarCliente(ch) {
  const tarefa = ch.tarefa_id ? store.get('tarefas', ch.tarefa_id) : null;
  const texto = `Olá! Sua solicitação (chamado ${ch.codigo}${tarefa ? `, tarefa ${tarefa.codigo}` : ''}) foi concluída pela nossa equipe técnica. Pode validar quando puder — qualquer coisa, estamos à disposição!`;
  store.update('chamados', ch.id, { status: 'cliente', atualizado: `${hojeBR()} ${horaAgora()}` });
  return falarNoCanal(ch, texto);
}

/** Encaminhar: o chamado passa a esperar o retorno do cliente. */
export function esperarCliente(ch) {
  store.update('chamados', ch.id, { status: 'cliente', atualizado: `${hojeBR()} ${horaAgora()}` });
}

/** Na fila (original: PENDENTE · AGUARDANDO · AGUARDANDO DEV) — dá para espiar e iniciar. */
export const naFila = (c) => estadoDe(c.status).grupo === 'pendentes';

/** Assumir / iniciar atendimento: quem clicou vira o responsável e o
    atendimento passa a "Em andamento" (original: iniciarAtendimento →
    ABERTO). Com o desenvolvimento, a situação segue a do quadro.
    `assumido` cala a triagem automática nesta conversa. */
export function assumir(ch) {
  const deFila = ['aguardando', 'cliente'].includes(ch.status);
  store.update('chamados', ch.id, {
    responsavel_id: CURRENT_USER.colaborador_id,
    iniciado_em: ch.iniciado_em || `${hojeBR()} ${horaAgora()}`,
    assumido: true,
    ...(deFila ? { status: 'andamento' } : {}),
    atualizado: `${hojeBR()} ${horaAgora()}`,
  });
  registrar({ categoria: 'dados', acao: 'iniciou', colecao: 'chamados', texto: `iniciou o atendimento ${ch.codigo}` });
}

/** Espiar: leitura sem assumir e sem confirmação de leitura no WhatsApp.
    Fica no registro de atividades (original: leitura/espiar_chamado). */
export function registrarEspiada(ch) {
  registrar({ categoria: 'leitura', acao: 'espiou', colecao: 'chamados', texto: `espiou o chamado ${ch.codigo} sem assumir` });
}

/** Visibilidade (original: podeVerChamado). A fila é de todos; o que já
    está em atendimento ou fechado só aparece para quem atende ou para
    quem tem atendimento:ver_todos. */
export function podeVerChamado(c, verTodos) {
  if (verTodos) return true;
  if (naFila(c)) return true;
  return !c.responsavel_id || c.responsavel_id === CURRENT_USER.colaborador_id;
}

/** Transferência (Gerenciar chamado): responsável, departamento, urgência e tags.
    Trocar o responsável deixa nota interna — o histórico mostra quem passou para quem. */
export function gerenciar(ch, { responsavel_id, departamento, prioridade, tags }) {
  store.update('chamados', ch.id, { responsavel_id: responsavel_id || null, departamento: departamento || '', prioridade, tags: tags || [], atualizado: `${hojeBR()} ${horaAgora()}` });
  if (responsavel_id && responsavel_id !== ch.responsavel_id) {
    nota(ch.id, `Chamado transferido para ${nomeColaborador(responsavel_id)}${departamento ? ` (${departamento})` : ''}.`);
    if (responsavel_id !== CURRENT_USER.colaborador_id) {
      store.notificar({ titulo: `${ch.codigo} foi passado para ${nomeColaborador(responsavel_id).split(' ')[0]}`, detalhe: `${quemNoChamado(ch)} · ${ch.assunto || ''}`, categoria: 'Atendimento', rota: `atendimento/${ch.id}` });
      avisarNoCelular({ para: responsavel_id, categoria: 'conversas', titulo: `${CURRENT_USER.nome.split(' ')[0]} passou uma conversa para você`, corpo: `${quemNoChamado(ch)} · ${ch.codigo}${ch.assunto ? ` · ${ch.assunto}` : ''}`, rota: `atendimento/${ch.id}`, tag: `ch:${ch.id}` });
    }
  }
  registrar({ categoria: 'dados', acao: 'gerenciou', colecao: 'chamados', texto: `atualizou ${ch.codigo}: ${nomeColaborador(responsavel_id) || 'sem responsável'}${departamento ? ` · ${departamento}` : ''} · urgência ${PRIO[prioridade]?.[0] || 'Média'}` });
}

/** Finalizar com registro do atendimento (original: FINALIZAR CHAMADO → FECHADO). */
export function finalizar(ch, { assunto, descricao, responsavel_id }) {
  store.update('chamados', ch.id, {
    assunto: assunto || ch.assunto,
    responsavel_id,
    registro: descricao || '',
    status: 'resolvido',
    nao_lidas: 0,
    fechado_em: hojeBR(),
    atualizado: `${hojeBR()} ${horaAgora()}`,
  });
  registrar({ categoria: 'dados', acao: 'finalizou', colecao: 'chamados', texto: `finalizou o atendimento ${ch.codigo}` });
}

export function reabrir(ch, origem = '') {
  // Quem reabre vira o dono: a conversa volta para Abertos com alguém responsável.
  store.update('chamados', ch.id, { status: 'andamento', fechado_em: null, assumido: true, responsavel_id: CURRENT_USER.colaborador_id, atualizado: `${hojeBR()} ${horaAgora()}` });
  registrar({ categoria: 'dados', acao: 'reabriu', colecao: 'chamados', texto: `reabriu o atendimento ${ch.codigo}${origem ? ` (${origem})` : ''}` });
}

/* ---------------- Suporte → Desenvolvimento ---------------- */

export const TIPOS_DEV = [
  { value: 'bug', label: 'Bug' },
  { value: 'correcao', label: 'Correção' },
  { value: 'solicitacao', label: 'Solicitação' },
];
export const AMBIENTES = ['Produção', 'Homologação', 'Local'];

/** Ficha técnica no mesmo texto do original (vai na descrição da tarefa). */
export function montarFicha(ch, f) {
  return [
    `Tipo: ${TIPOS_DEV.find((t) => t.value === f.tipo)?.label || f.tipo}`,
    `Cliente: ${quemNoChamado(ch) || '-'}  ·  Chamado: ${ch.codigo}`,
    `Módulo/Sistema: ${f.modulo || '-'}  ·  Ambiente: ${f.ambiente}`,
    `Prioridade: ${PRIO[ch.prioridade]?.[0] || 'Média'}`,
    '',
    `Passos para reproduzir: ${f.passos || '-'}`,
    `Resultado esperado: ${f.esperado || '-'}`,
    `Resultado obtido: ${f.obtido || '-'}`,
  ].join('\n');
}

/** Converte o chamado em tarefa do quadro (vínculo nos dois sentidos).
    O chamado vai para "Com o desenvolvimento"; o responsável é avisado. */
export function converterEmTarefa(ch, f) {
  if (ch.tarefa_id && store.get('tarefas', ch.tarefa_id)) return { erro: `Esse chamado já virou a tarefa ${store.get('tarefas', ch.tarefa_id).codigo}.` };
  const ficha = montarFicha(ch, f);
  const tipo = TIPOS_DEV.find((t) => t.value === f.tipo)?.label || 'Bug';
  const responsavel = ch.responsavel_id || CURRENT_USER.colaborador_id;
  // Regra única do quadro: código, histórico, ordem no topo, aviso e projeto.
  const tarefa = criarTarefa({
    titulo: ch.assunto || 'Chamado',
    descricao: ficha,
    projeto_id: f.projeto_id || null,
    responsavel_id: responsavel,
    prioridade: ch.prioridade || 'media',
    prazo: dataRelativa(ch.prioridade === 'alta' ? 1 : 5),
    coluna_id: 'todo',
    tags: [tipo, 'Suporte'],
    chamado_id: ch.id,
  });
  store.update('chamados', ch.id, { tarefa_id: tarefa.id, tipo: f.tipo, ficha, status: 'dev', dev_coluna: 'todo', atualizado: `${hojeBR()} ${horaAgora()}` });
  registrar({ categoria: 'dados', acao: 'triagem', colecao: 'chamados', texto: `enviou ${ch.codigo} para o desenvolvimento (${tarefa.codigo})` });
  store.notificar({ titulo: `Novo card ${tarefa.codigo} (${tipo}) na fila do quadro`, detalhe: `Veio do chamado ${ch.codigo} — ${nomeColaborador(responsavel)}`, categoria: 'Sua equipe', rota: `tarefas/${tarefa.id}` });
  return { tarefa };
}

/** Coluna do quadro → situação do chamado (original: chamadoStatusFromCol,
    robusto a colunas renomeadas). null = coluna sem mapeamento. */
export function statusPelaColuna(colunaId) {
  const col = store.get('colunas', colunaId);
  const t = `${colunaId} ${col?.nome || ''}`.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (col?.final || /CONCLU|DONE|PRONTO|FINALIZ|FEITO/.test(t)) return 'pronto';
  if (/AGUARD/.test(t)) return 'cliente';
  if (/TESTE|VALID|HOMOLOG|REVIEW|QA/.test(t)) return 'validacao';
  if (/ANDAMENTO|PROGRESS|DESENV|DOING/.test(t)) return 'desenvolvimento';
  if (/FAZER|TRIAGEM|BACKLOG|TODO/.test(t)) return 'dev';
  return null;
}

/** Quadro → chamado. Compara a coluna atual da tarefa com a última
    que o chamado viu (`dev_coluna`), então só reage a movimento
    de verdade — não desfaz um "Avisar o cliente" feito depois. */
export function sincronizarComTarefas() {
  store.list('chamados').forEach((ch) => {
    if (!ch.tarefa_id || fechado(ch)) return;
    const tarefa = store.get('tarefas', ch.tarefa_id);
    if (!tarefa || tarefa.coluna_id === ch.dev_coluna) return;
    const novo = statusPelaColuna(tarefa.coluna_id);
    const campos = { dev_coluna: tarefa.coluna_id };
    if (novo && novo !== ch.status) campos.status = novo;
    store.update('chamados', ch.id, campos);
    if (campos.status) {
      registrar({ categoria: 'dados', acao: 'sincronizou', colecao: 'chamados', texto: `${ch.codigo} seguiu a tarefa ${tarefa.codigo} (quadro → chamado)` });
      if (novo === 'pronto') {
        store.notificar({
          titulo: `Tarefa ${tarefa.codigo} concluída — avise o cliente do chamado ${ch.codigo}`,
          detalhe: `${quemNoChamado(ch)} · com ${nomeColaborador(ch.responsavel_id)}`,
          categoria: 'Atendimento', prioridade: 'atencao', rota: `chamados/${ch.id}`,
        });
      }
    }
  });
}
