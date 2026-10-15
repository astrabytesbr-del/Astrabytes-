/* Registro de telas: id da rota → componente. Uma linha por aba
   dos hubs do RainByte; a hierarquia mora em catalogo.js. */

import MeuDia from '../telas/MeuDia.jsx';
import ReceitaOrcaone from '../telas/orcaone/Receita.jsx';
import SaudeOrcaone from '../telas/orcaone/Saude.jsx';
import NpsOrcaone from '../telas/orcaone/Nps.jsx';
import LgpdOrcaone from '../telas/orcaone/Lgpd.jsx';
import AvisosAppOrcaone from '../telas/orcaone/AvisosApp.jsx';
import AssinantesOO from '../telas/orcaone/Assinantes.jsx';
import CrescimentoOO from '../telas/orcaone/Crescimento.jsx';
import EmailsOO from '../telas/orcaone/Emails.jsx';
import SegurancaOO from '../telas/orcaone/Seguranca.jsx';
import RecursosOO from '../telas/orcaone/Recursos.jsx';
import Tarefas from '../telas/Tarefas.jsx';
import Projetos from '../telas/Projetos.jsx';
import Reunioes from '../telas/Reunioes.jsx';
import Clientes from '../telas/Clientes.jsx';
import Atendimento from '../telas/Atendimento.jsx';
import ChatTime from '../telas/ChatTime.jsx';
import Lancamentos from '../telas/Lancamentos.jsx';
import Analise from '../telas/Analise.jsx';
import Equipe from '../telas/Equipe.jsx';
import Conhecimento from '../telas/Conhecimento.jsx';
import Relatorios from '../telas/Relatorios.jsx';
import Avisos from '../telas/Avisos.jsx';
import React from 'react';
import Configuracoes from '../telas/Configuracoes.jsx';

import Roadmap from '../telas/projetos/Roadmap.jsx';
import Backlog from '../telas/projetos/Backlog.jsx';
import Sprints from '../telas/projetos/Sprints.jsx';
import SprintAtual from '../telas/projetos/SprintAtual.jsx';
import FluxoEntrega from '../telas/projetos/FluxoEntrega.jsx';
import Releases from '../telas/projetos/Releases.jsx';
import Rastreabilidade from '../telas/projetos/Rastreabilidade.jsx';
import Cronograma from '../telas/projetos/Cronograma.jsx';
import Horas from '../telas/projetos/Horas.jsx';
import DevOps from '../telas/projetos/DevOps.jsx';
import Produtos from '../telas/projetos/Produtos.jsx';

import Ausencias from '../telas/equipe/Ausencias.jsx';
import Reembolsos from '../telas/equipe/Reembolsos.jsx';
import Desenvolvimento from '../telas/equipe/Desenvolvimento.jsx';
import Reconhecimento from '../telas/equipe/Reconhecimento.jsx';
import Checkins from '../telas/equipe/Checkins.jsx';
import Onboarding from '../telas/equipe/Onboarding.jsx';
import Presenca from '../telas/equipe/Presenca.jsx';
import Pipeline from '../telas/comercial/Pipeline.jsx';
import Contratos from '../telas/comercial/Contratos.jsx';
import Chamados from '../telas/suporte/Chamados.jsx';
import Whatsapp from '../telas/suporte/Whatsapp.jsx';
import Emails from '../telas/suporte/Emails.jsx';
import VisaoFinanceira from '../telas/financeiro/VisaoFinanceira.jsx';
import FluxoCaixa from '../telas/financeiro/FluxoCaixa.jsx';
import Faturamento from '../telas/financeiro/Faturamento.jsx';
import Assinaturas from '../telas/financeiro/Assinaturas.jsx';
import Despesas from '../telas/financeiro/Despesas.jsx';
import Orcamento from '../telas/financeiro/Orcamento.jsx';
import Documentos from '../telas/conhecimento/Documentos.jsx';
import Comunicacao from '../telas/conhecimento/Comunicacao.jsx';
import Decisoes from '../telas/reunioes/Decisoes.jsx';
import Painel from '../telas/sistema/Painel.jsx';
import Metas from '../telas/sistema/Metas.jsx';
import Ajuda from '../telas/sistema/Ajuda.jsx';
import Cadastros from '../telas/sistema/Cadastros.jsx';
import Usuarios from '../telas/sistema/Usuarios.jsx';
import Auditoria from '../telas/sistema/Auditoria.jsx';
import Modulos from '../telas/sistema/Modulos.jsx';
import { telaDaSecao } from '../telas/sistema/ConfigSecao.jsx';
import TelaFluxo from './fluxos/TelaFluxo.jsx';

/* Configurações gerais, aparência, dados e perfil: a mesma tela,
   uma seção por rota. */
const secaoDe = (secao) => function TelaConfig(props) {
  return React.createElement(Configuracoes, { ...props, secao });
};

export const TELAS = {
  'meu-dia': MeuDia,
  tarefas: Tarefas,
  relatorios: Relatorios,
  avisos: Avisos,

  projetos: Projetos,
  roadmap: Roadmap,
  backlog: Backlog,
  sprints: Sprints,
  'sprint-atual': SprintAtual,
  'fluxo-entrega': FluxoEntrega,
  releases: Releases,
  rastreabilidade: Rastreabilidade,
  cronograma: Cronograma,
  horas: Horas,
  devops: DevOps,
  produtos: Produtos,

  agenda: Reunioes,
  clientes: Clientes,
  atendimento: Atendimento,
  lancamentos: Lancamentos,
  receber: Lancamentos,
  pagar: Lancamentos,
  analise: Analise,
  pessoas: Equipe,
  chat: ChatTime,
  base: Conhecimento,
  'cfg-geral': secaoDe('empresa'),
  aparencia: secaoDe('aparencia'),
  'cfg-dados': secaoDe('dados'),
  perfil: secaoDe('voce'),
  'cfg-seguranca': telaDaSecao('seguranca'),
  'cfg-notificacoes': telaDaSecao('notificacoes'),
  'cfg-operacao': telaDaSecao('operacao'),
  'cfg-financeiro': telaDaSecao('financeiro'),
  'cfg-pessoas': telaDaSecao('pessoas'),
  'cfg-comercial': telaDaSecao('comercial'),
  'cfg-suporte': telaDaSecao('suporte'),
  'cfg-comunicacao': telaDaSecao('comunicacao'),
  'cfg-integracoes': telaDaSecao('integracoes'),
  'orcaone-receita': ReceitaOrcaone,
  'orcaone-saude': SaudeOrcaone,
  'orcaone-nps': NpsOrcaone,
  'orcaone-lgpd': LgpdOrcaone,
  'orcaone-avisos': AvisosAppOrcaone,
  'orcaone-assinantes': AssinantesOO,
  'orcaone-crescimento': CrescimentoOO,
  'orcaone-emails': EmailsOO,
  'orcaone-seguranca': SegurancaOO,
  'orcaone-recursos': RecursosOO,
  cadastros: Cadastros,
  usuarios: Usuarios,
  auditoria: Auditoria,
  modulos: Modulos,
  painel: Painel,
  metas: Metas,
  ajuda: Ajuda,

  presenca: Presenca,
  ausencias: Ausencias,
  reembolsos: Reembolsos,
  desenvolvimento: Desenvolvimento,
  reconhecimento: Reconhecimento,
  checkins: Checkins,
  onboarding: Onboarding,
  pipeline: Pipeline,
  contratos: Contratos,
  chamados: Chamados,
  whatsapp: Whatsapp,
  emails: Emails,
  'visao-financeira': VisaoFinanceira,
  'fluxo-caixa': FluxoCaixa,
  faturamento: Faturamento,
  assinaturas: Assinaturas,
  despesas: Despesas,
  orcamento: Orcamento,
  documentos: Documentos,
  comunicacao: Comunicacao,
  decisoes: Decisoes,

  // Fluxos guiados (docs/regra-fluxo-guiado.md)
  'fluxo-cliente': TelaFluxo,
  'fluxo-cobranca': TelaFluxo,
  'fluxo-admissao': TelaFluxo,
  'fluxo-desligamento': TelaFluxo,
  'fluxo-projeto': TelaFluxo,
};
