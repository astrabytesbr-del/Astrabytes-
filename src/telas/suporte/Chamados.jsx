import React, { useEffect, useMemo, useState } from 'react';
import {
  Inbox, MessagesSquare, UserCheck, CircleCheck, RotateCcw, Hourglass, MessageSquarePlus, Code2, KanbanSquare,
  Send, Archive, Settings2, Eye, History, Ban, FileSpreadsheet,
} from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { store, nomeCliente, nomeColaborador, iniciaisDe, CURRENT_USER, useCollection } from '../../dados/store.js';
import { opColaboradores, opClientes } from '../../app/opcoes.js';
import { quemNoChamado } from '../../integracoes/sincronia.js';
import { hojeBR, horaAgora } from '../../dados/datas.js';
import {
  ESTADOS, estadoDe, opEstados, PRIO, sla, fmtHoras, semResposta, fechado, fechadoNoMes,
  assumir, avisarCliente, esperarCliente, reabrir, sincronizarComTarefas, opLista, naFila, podeVerChamado,
  padraoChamado, contatoBloqueado, departamentoTravado, podeVerDepartamento,
} from './chamado.js';
import { iniciarAutomacoes } from './automacoes.js';
import {
  ModalTriagem, ModalFinalizar, ModalGerir, ModalEspiar, ModalContato360, ModalBloquear, abrirEspiada,
} from './ModaisChamado.jsx';
import { numeroBloqueado, bloquearNumero } from './expediente.js';
import { pode, semPermissao } from '../equipe/regras.js';
import { blockContact } from '../../integracoes/evolution.js';

/* Chamados: o painel completo do suporte — todos os canais numa
   lista, com o prazo de resposta (SLA) de Configurações → Suporte.
   Paridade com o TicketsView do RainByte: abas Abertos · Pendentes
   · Fechados, encaminhar, enviar para o dev (ficha técnica), avisar
   o cliente quando o dev entrega e finalizar com registro. A
   conversa em si abre em Conversas. */

/* Contato bloqueado sai das filas (original: a ingestão ignorava o número);
   continua em "Todos" e no chip Bloqueados, para dar para desbloquear. */
const grupo = (g) => (c) => estadoDe(c.status).grupo === g && !contatoBloqueado(c);

/** Bloqueio do contato no app (e, se der, no próprio WhatsApp). */
export async function bloquear(c, sim, onAviso) {
  // Original (bloquearWa): bloquear E desbloquear pedem atendimento:bloquear.
  if (!pode('atendimento:bloquear')) { onAviso(semPermissao('atendimento:bloquear')); return; }
  const r = await bloquearNumero(c, sim, blockContact);
  if (r.erro) { onAviso(r.erro); return; }
  const quem = quemNoChamado(c);
  onAviso(!sim ? `${quem} desbloqueado.` : r.ok ? `${quem} bloqueado no app e no WhatsApp.` : `${quem} bloqueado no app (o WhatsApp não aceitou: ${r.motivo}).`);
}

function montarCfg(abrir) {
  return {
    colecao: 'chamados',
    depende: ['clientes', 'colaboradores', 'settings', 'falas', 'tarefas', 'cadastros', 'usuarios', 'papeis'],
    nomePlural: 'chamados',
    // Visibilidade do original: a fila é de todos; o resto, de quem atende
    // (ou de quem tem atendimento:ver_todos).
    // + departamento travado para quem não é ADMIN/GESTOR (original: deptFilter).
    base: (c) => podeVerChamado(c, pode('atendimento:ver_todos')) && podeVerDepartamento(c, departamentoTravado()),
    objetivo: (t) => `${t.filter((c) => sla(c).estourou).length} com prazo de resposta estourado · ${t.filter((c) => !fechado(c)).length} abertos`,
    placeholder: 'Buscar por código, assunto, cliente ou mensagem',
    busca: (c) => `${c.codigo} ${c.assunto} ${quemNoChamado(c)} ${c.telefone || ''} ${c.email || ''} ${c.contato || ''} ${(c.tags || []).join(' ')} ${c.categoria || ''} ${c.departamento || ''} ${c.sistema || ''} ${estadoDe(c.status).nome} ${store.list('falas').filter((f) => f.chamado_id === c.id).map((f) => f.texto || '').join(' ')}`,
    abas: [
      { id: 'abertos', label: 'Abertos', Icon: Inbox, filtro: grupo('abertos') },
      { id: 'pendentes', label: 'Pendentes', Icon: Hourglass, filtro: grupo('pendentes') },
      { id: 'fechados', label: 'Fechados', Icon: Archive, filtro: grupo('fechados') },
      { id: 'todos', label: 'Todos', Icon: MessagesSquare, filtro: () => true },
    ],
    chips: [
      { id: 'meus', label: 'Só os meus', filtro: (c) => c.responsavel_id === CURRENT_USER.colaborador_id },
      { id: 'semresposta', label: 'Sem resposta', filtro: (c) => !fechado(c) && semResposta(c) },
      { id: 'estourados', label: 'Prazo estourado', filtro: (c) => sla(c).estourou },
      { id: 'dev', label: 'Com o dev', filtro: (c) => !!c.tarefa_id && !fechado(c) },
      { id: 'ra', label: 'Reclame Aqui', filtro: (c) => c.categoria === 'Reclame Aqui' || (c.tags || []).includes('Reclame Aqui') },
      { id: 'bloqueados', label: 'Bloqueados', filtro: contatoBloqueado },
    ],
    ordenar: (a, b) => Number(sla(b).estourou) - Number(sla(a).estourou) || ['alta', 'media', 'baixa'].indexOf(a.prioridade) - ['alta', 'media', 'baixa'].indexOf(b.prioridade),
    metricas: (t) => [
      { label: 'Abertos', value: t.filter(grupo('abertos')).length, hint: 'em atendimento', tone: 'blue' },
      { label: 'Pendentes', value: t.filter(grupo('pendentes')).length, hint: 'na fila ou esperando alguém', tone: 'orange' },
      { label: 'Concluídos no mês', value: t.filter(fechadoNoMes).length, hint: 'finalizados neste mês', tone: 'green' },
      { label: 'Prazo estourado', value: t.filter((c) => sla(c).estourou).length, hint: 'abertos além do prazo', tone: t.some((c) => sla(c).estourou) ? 'coral' : 'green' },
    ],
    linha: (c) => {
      const s = sla(c);
      const e = estadoDe(c.status);
      return {
        lead: { iniciais: iniciaisDe(quemNoChamado(c)) },
        titulo: c.assunto,
        sub: `${c.codigo} · ${quemNoChamado(c)} · ${c.canal} · há ${fmtHoras(s.horas)}`,
        tags: [
          s.estourou ? { texto: 'Prazo estourado', tone: 'coral', dot: true } : { texto: e.nome, tone: e.tone },
          ...(c.tags || []).slice(0, 2).map((t) => ({ texto: t, tone: 'gray' })),
        ],
      };
    },
    detalhe: (c, { onIr }) => {
      const s = sla(c);
      const tarefa = c.tarefa_id ? store.get('tarefas', c.tarefa_id) : null;
      const coluna = tarefa ? store.get('colunas', tarefa.coluna_id)?.nome : null;
      return [
        c.cliente_id
          ? ['Cliente', <button type="button" className="nc-link" onClick={() => onIr(`clientes/${c.cliente_id}`)}>{nomeCliente(c.cliente_id)}</button>]
          : ['Contato', `${quemNoChamado(c)} · sem cliente vinculado (Editar)`],
        c.cliente_id && c.contato && ['Fala com', c.contato],
        c.telefone && ['WhatsApp', numeroBloqueado(c.telefone) ? `${c.telefone} · bloqueado` : c.telefone],
        c.email && ['E-mail', c.email],
        ['Código', c.codigo], ['Canal', c.canal], ['Situação', estadoDe(c.status).nome], ['Urgência', PRIO[c.prioridade]?.[0] || 'Média'],
        c.sistema && ['Sistema', c.sistema],
        ['Categoria', c.categoria || 'sem categoria'],
        c.departamento && ['Departamento', c.departamento],
        (c.tags || []).length > 0 && ['Etiquetas', c.tags.join(', ')],
        ['Responsável', nomeColaborador(c.responsavel_id)],
        ['Aberto', `${c.aberto} · há ${fmtHoras(s.horas)}`],
        c.atualizado && ['Atualizado', c.atualizado],
        ['Prazo de resposta', s.estourou ? `estourou (limite de ${s.limite} h)` : `${s.limite} h`],
        ['Mensagens', store.list('falas').filter((f) => f.chamado_id === c.id).length],
        tarefa && ['Tarefa no dev', <button type="button" className="nc-link" onClick={() => onIr(`tarefas/${tarefa.id}`)}>{`${tarefa.codigo}${coluna ? ` · ${coluna}` : ''}`}</button>],
        c.descricao && ['Descrição', c.descricao],
        c.registro && ['Registro do atendimento', c.registro],
        c.fechado_em && ['Finalizado em', c.fechado_em],
      ];
    },
    acoes: (c, { onAviso, onIr }) => [
      { label: 'Abrir conversa', Icon: MessagesSquare, onClick: () => onIr(`${c.canal === 'WhatsApp' ? 'whatsapp' : 'atendimento'}/${c.id}`) },
      naFila(c) && { label: 'Espiar', Icon: Eye, quiet: true, onClick: () => abrirEspiada(c, () => abrir({ tipo: 'espiar', id: c.id })) },
      (naFila(c) || c.responsavel_id !== CURRENT_USER.colaborador_id) && !fechado(c) && {
        label: naFila(c) ? 'Iniciar atendimento' : 'Assumir', Icon: UserCheck, onClick: () => { assumir(c); onAviso(`Atendimento de ${c.codigo} iniciado — você é o responsável.`); },
      },
      c.status === 'pronto' && {
        label: 'Avisar o cliente', Icon: Send,
        onClick: () => { avisarCliente(c).catch((err) => onAviso(`Não saiu: ${err.message}`)); onAviso('Cliente avisado. Agora é esperar a confirmação dele.'); },
      },
      !fechado(c) && c.status !== 'cliente' && c.status !== 'pronto' && {
        label: 'Encaminhar', Icon: Hourglass, quiet: true, onClick: () => { esperarCliente(c); onAviso('Esperando o retorno do cliente.'); },
      },
      c.tarefa_id && store.get('tarefas', c.tarefa_id)
        ? { label: 'Ver a tarefa', Icon: KanbanSquare, quiet: true, onClick: () => onIr(`tarefas/${c.tarefa_id}`) }
        : !fechado(c) && { label: 'Enviar para o dev', Icon: Code2, onClick: () => abrir({ tipo: 'triagem', id: c.id }) },
      !fechado(c) && { label: 'Gerenciar', Icon: Settings2, quiet: true, onClick: () => abrir({ tipo: 'gerir', id: c.id }) },
      !fechado(c)
        ? { label: 'Finalizar', Icon: CircleCheck, onClick: () => abrir({ tipo: 'finalizar', id: c.id }) }
        : { label: 'Reabrir', Icon: RotateCcw, quiet: true, onClick: () => { reabrir(c); onAviso('Reaberto.'); } },
      { label: 'Histórico do cliente', Icon: History, quiet: true, onClick: () => abrir({ tipo: '360', id: c.id }) },
      c.canal === 'WhatsApp' && c.telefone && (numeroBloqueado(c.telefone)
        ? { label: 'Desbloquear contato', Icon: Ban, quiet: true, onClick: () => bloquear(c, false, onAviso) }
        : { label: 'Bloquear contato', Icon: Ban, quiet: true, onClick: () => (pode('atendimento:bloquear') ? abrir({ tipo: 'bloquear', id: c.id }) : onAviso(semPermissao('atendimento:bloquear'))) }),
      { label: 'Relatório de prazos…', Icon: FileSpreadsheet, quiet: true, onClick: () => onIr('relatorios/sla') },
    ],
    campos: [
      { k: 'assunto', l: 'Qual é o assunto?', t: 'texto', obrigatorio: true },
      { k: 'descricao', l: 'O que o cliente pediu?', t: 'longo' },
      { k: 'cliente_id', l: 'Qual cliente?', t: 'select', novo: 'clientes', opcoes: (f) => (f.cliente_id && !opClientes().some((o) => o.value === f.cliente_id) ? [...opClientes('Sem cliente vinculado'), { value: f.cliente_id, label: nomeCliente(f.cliente_id) }] : opClientes('Sem cliente vinculado')) },
      { k: 'contato', l: 'Com quem falamos?', t: 'texto', meia: true },
      { k: 'canal', l: 'Por onde?', t: 'cadastro', tipo: 'canal', padrao: padraoChamado('canal'), meia: true },
      { k: 'telefone', l: 'WhatsApp do contato', t: 'telefone', meia: true },
      { k: 'email', l: 'E-mail do contato', t: 'email', meia: true },
      { k: 'sistema', l: 'Qual sistema?', t: 'cadastro', tipo: 'sistema', padrao: padraoChamado('sistema'), meia: true },
      { k: 'categoria', l: 'Qual categoria?', t: 'cadastro', tipo: 'categoria_chamado', padrao: padraoChamado('categoria_chamado'), meia: true },
      { k: 'prioridade', l: 'Qual a urgência?', t: 'segmentado', opcoes: Object.entries(PRIO).map(([value, [label]]) => ({ value, label })) },
      { k: 'responsavel_id', l: 'Quem atende?', t: 'select', opcoes: () => opColaboradores('Sem responsável'), meia: true },
      { k: 'departamento', l: 'Qual departamento?', t: 'cadastro', tipo: 'departamento', padrao: padraoChamado('departamento'), meia: true },
      { k: 'status', l: 'Em que situação?', t: 'select', opcoes: opEstados },
      { k: 'tags', l: 'Quais etiquetas?', t: 'checks', opcoes: (f) => [...new Set([...opLista('tag').map((o) => o.value), ...(f.tags || [])])] },
    ],
    form: {
      tituloEditar: (f) => `Editar ${f.codigo}`, descricao: 'A conversa não muda — só os dados do chamado.',
      preparar: (d, o) => ({
        ...d,
        cliente_id: d.cliente_id || null,
        responsavel_id: d.responsavel_id || null,
        atualizado: `${hojeBR()} ${horaAgora()}`,
        ...(d.status === 'resolvido' && o?.status !== 'resolvido' ? { fechado_em: hojeBR() } : {}),
        ...(d.status !== 'resolvido' && o?.status === 'resolvido' ? { fechado_em: null } : {}),
      }),
      // Trocar o responsável é transferir: deixa nota interna, como no original.
      aoEditar: (salvo, original) => {
        if (salvo.responsavel_id && salvo.responsavel_id !== original?.responsavel_id) {
          store.insert('falas', {
            chamado_id: salvo.id, de: 'nota', autor: CURRENT_USER.colaborador_id, hora: horaAgora(), em: Date.now(),
            texto: `Chamado transferido para ${nomeColaborador(salvo.responsavel_id)}${salvo.departamento ? ` (${salvo.departamento})` : ''}.`,
          });
        }
      },
    },
    // Excluir não existe no TicketsView (só no SupportView antigo): o histórico do atendimento fica.
    apagar: false,
    // SupportView: EXPORTAR (CSV) a lista como está na tela.
    exportar: {
      arquivo: 'chamados',
      colunas: [
        { rotulo: 'Código', valor: (c) => c.codigo },
        { rotulo: 'Assunto', valor: (c) => c.assunto },
        { rotulo: 'Cliente', valor: (c) => quemNoChamado(c) },
        { rotulo: 'Canal', valor: (c) => c.canal },
        { rotulo: 'Urgência', valor: (c) => PRIO[c.prioridade]?.[0] || 'Média' },
        { rotulo: 'Situação', valor: (c) => estadoDe(c.status).nome },
        { rotulo: 'Departamento', valor: (c) => c.departamento || '' },
        { rotulo: 'Categoria', valor: (c) => c.categoria || '' },
        { rotulo: 'Responsável', valor: (c) => nomeColaborador(c.responsavel_id) },
        { rotulo: 'Aberto', valor: (c) => c.aberto },
        { rotulo: 'Atualizado', valor: (c) => c.atualizado || '' },
      ],
    },
    dock: {
      contexto: (v, sel) => (sel ? { title: `${sel.codigo} — ${estadoDe(sel.status).nome}`, subtitle: quemNoChamado(sel) } : { title: `${v.length} chamados na lista`, subtitle: 'todos os canais' }),
      acao: { Icon: MessageSquarePlus, title: 'Novo atendimento', subtitle: 'Abre a conversa', onClick: ({ onIr }) => onIr('atendimento/novo') },
    },
  };
}

export default function Chamados(props) {
  const tarefas = useCollection('tarefas');
  const chamados = useCollection('chamados');
  const [modal, setModal] = useState(null);
  const cfg = useMemo(() => montarCfg(setModal), []);

  // Quadro → chamado: a tarefa andou, o chamado acompanha.
  useEffect(() => { sincronizarComTarefas(); }, [tarefas]);
  // Robô, respostas automáticas e agendados (idempotente).
  useEffect(() => { iniciarAutomacoes(); }, []);

  const alvo = modal ? chamados.find((c) => c.id === modal.id) : null;
  const fechar = () => setModal(null);
  return (
    <>
      <TelaRegistros cfg={cfg} {...props} />
      {alvo && modal.tipo === 'triagem' && <ModalTriagem chamado={alvo} onClose={fechar} onAviso={props.onAviso} />}
      {alvo && modal.tipo === 'finalizar' && <ModalFinalizar chamado={alvo} onClose={fechar} onAviso={props.onAviso} />}
      {alvo && modal.tipo === 'gerir' && <ModalGerir chamado={alvo} onClose={fechar} onAviso={props.onAviso} />}
      {alvo && modal.tipo === 'espiar' && <ModalEspiar chamado={alvo} onClose={fechar} onAviso={props.onAviso} />}
      {alvo && modal.tipo === '360' && <ModalContato360 chamado={alvo} onClose={fechar} onIr={props.onIr} />}
      {alvo && modal.tipo === 'bloquear' && <ModalBloquear chamado={alvo} onClose={fechar} onConfirmar={() => bloquear(alvo, true, props.onAviso)} />}
    </>
  );
}

export { ESTADOS };
