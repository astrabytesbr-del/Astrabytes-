/* =========================================================
   ESQUEMA DAS CONFIGURAÇÕES — CFG_SCHEMA do RainByte
   =========================================================
   Cada seção vira uma tela (#/cfg-<id>) renderizada por um
   componente genérico. Tipos de campo:

     numero · switch · select · texto · longo
     cadastro  → aponta para Cadastros (não recria lista);
                 com `escolher`, guarda UM item da lista (ManagedSelect)
     futuro    → depende de backend; aparece explicado, sem campo
     atalho    → leva a outra tela (rota) que resolve o assunto

   O rótulo é pergunta ou nome curto em linguagem humana; a
   `ajuda` explica o efeito. Nada de segredo aqui: tokens e
   credenciais vivem só no servidor (Fonte 23).
   ========================================================= */

export const SECOES_CONFIG = {
  seguranca: {
    titulo: 'Conta e segurança', objetivo: 'Regras de senha e de sessão para todo mundo.',
    blocos: [
      { titulo: 'Senha', campos: [
        { k: 'senhaMin', l: 'Mínimo de caracteres', t: 'numero', def: 8 },
        { k: 'senhaForte', l: 'Exigir número e símbolo', t: 'switch', def: true },
        { k: 'senhaExp', l: 'Pedir troca a cada (dias)', t: 'numero', def: 90, ajuda: 'Zero desliga a troca obrigatória.' },
      ] },
      { titulo: 'Sessão', campos: [
        { k: 'sessaoMin', l: 'Encerrar sessão parada após (min)', t: 'numero', def: 30 },
        { k: 'inatividade', l: 'Sair por inatividade', t: 'switch', def: true },
        { k: 'f2a', l: 'Verificação em duas etapas', t: 'futuro', ajuda: 'Precisa do servidor (Supabase Auth MFA).' },
        { k: 'ipAllow', l: 'Só deixar entrar de certos endereços (IP)', t: 'futuro', ajuda: 'Precisa do servidor — a regra vale no login, não no navegador.' },
      ] },
      { titulo: 'Papéis', campos: [
        { k: 'papeis', l: 'Quem pode o quê', t: 'atalho', rota: 'usuarios', rotulo: 'Abrir Usuários e permissões' },
      ] },
    ],
  },
  notificacoes: {
    titulo: 'Notificações', objetivo: 'Por onde e quando o sistema avisa as pessoas.',
    blocos: [
      { titulo: 'Canais', campos: [
        { k: 'canalApp', l: 'Avisos no sistema (sino)', t: 'switch', def: true },
        { k: 'canalEmail', l: 'E-mail', t: 'switch', def: true },
        { k: 'canalChat', l: 'WhatsApp ou Slack', t: 'switch', def: false },
      ] },
      { titulo: 'Quando avisar', campos: [
        { k: 'evtTarefa', l: 'Tarefa atribuída ou movida', t: 'switch', def: true, ajuda: 'Quando uma tarefa é passada para você ou muda de etapa.' },
        { k: 'evtChamado', l: 'Chamado novo ou respondido', t: 'switch', def: true, ajuda: 'Atendimentos novos e mensagens de clientes (WhatsApp e e-mail).' },
        { k: 'evtMensagem', l: 'Mensagem no chat do time', t: 'switch', def: true, ajuda: 'Mensagem direta quando você está fora.' },
        { k: 'evtProjeto', l: 'Projeto (responsável ou prazo)', t: 'switch', def: true },
        { k: 'evtReuniao', l: 'Convite e lembrete de reunião', t: 'switch', def: true },
        { k: 'evtFinanceiro', l: 'Vencimentos e faturas', t: 'switch', def: true },
        { k: 'evtContrato', l: 'Contrato perto de vencer', t: 'switch', def: true },
        { k: 'evtComercial', l: 'Venda ganha', t: 'switch', def: true },
        { k: 'evtAprov', l: 'Pedidos de aprovação', t: 'switch', def: true, ajuda: 'Despesas, reembolsos e ausências esperando decisão.' },
        { k: 'evtPrazo', l: 'Prazo chegando', t: 'switch', def: true },
        { k: 'evtSistema', l: 'Alertas do sistema', t: 'switch', def: true, ajuda: 'Backup, integrações e avisos gerais.' },
        { k: 'digest', l: 'Resumo diário por e-mail', t: 'futuro', ajuda: 'Precisa de rotina agendada no servidor.' },
      ] },
      { titulo: 'Celular (app)', componente: 'celular', campos: [] },
    ],
  },
  operacao: {
    titulo: 'Operação', objetivo: 'Quadro, sprints e prazos padrão.',
    blocos: [
      { titulo: 'Quadro e sprints', campos: [
        { k: 'sprintDias', l: 'Duração padrão da sprint (dias)', t: 'numero', def: 14 },
        { k: 'wip', l: 'Limite de tarefas em andamento por pessoa', t: 'numero', def: 6, ajuda: 'Acima disso a pessoa aparece "com a mão cheia" em Equipe.' },
        { k: 'capacidade', l: 'Capacidade padrão (horas por semana)', t: 'numero', def: 40 },
        { k: 'kbAutoArq', l: 'Arquivar concluídas antigas sozinho', t: 'switch', def: true },
        { k: 'kbArqDias', l: 'Arquivar depois de (dias)', t: 'numero', def: 14 },
      ] },
      { titulo: 'Prazos', campos: [
        { k: 'slaTarefa', l: 'Prazo padrão de tarefa (dias)', t: 'numero', def: 5 },
        { k: 'feriados', l: 'Feriados e dias úteis', t: 'futuro', ajuda: 'Lista gerenciada em Cadastros (próxima etapa).' },
      ] },
    ],
  },
  financeiro: {
    titulo: 'Financeiro', objetivo: 'Faturamento, aprovação de despesas e contas padrão.',
    blocos: [
      { titulo: 'Faturamento', campos: [
        { k: 'horaRate', l: 'Valor da hora faturável (R$)', t: 'numero', def: 120, ajuda: 'Usado em Horas faturáveis para virar fatura.' },
        { k: 'vencDias', l: 'Vencimento padrão (dias após emitir)', t: 'numero', def: 15 },
        { k: 'notaTipo', l: 'Documento padrão', t: 'select', opcoes: ['NFS-e', 'NF-e', 'Boleto'], def: 'NFS-e', ajuda: 'Sugerido ao gerar uma fatura.' },
        { k: 'notaSerie', l: 'Série ou número inicial das notas', t: 'texto', def: '1' },
      ] },
      { titulo: 'Despesas', campos: [
        { k: 'despLimite', l: 'Aprovar sozinho até (R$)', t: 'numero', def: 1000, ajuda: 'Despesas até esse valor já nascem aprovadas; acima, alguém aprova.' },
        { k: 'despComprov', l: 'Exigir comprovante', t: 'switch', def: true, ajuda: 'Nota ou recibo anexado para aprovar.' },
        { k: 'catFin', l: 'Categorias financeiras', t: 'cadastro', tipo: 'categoria_financeira' },
      ] },
      { titulo: 'Contas', campos: [
        { k: 'contaPadrao', l: 'Conta padrão de entrada e saída', t: 'cadastro', tipo: 'conta', escolher: true, def: '', ajuda: 'Já vem escolhida em lançamentos, baixas e faturas.' },
      ] },
      { titulo: 'Bancos e fiscal', campos: [
        { k: 'openFinance', l: 'Open Finance e conta de pagamentos', t: 'futuro', ajuda: 'Roda no servidor (Edge Function), nunca no navegador.' },
        { k: 'dfe', l: 'Emissão de NF-e e NFS-e com certificado A1', t: 'futuro', ajuda: 'Roda no servidor — o certificado nunca fica no navegador.' },
      ] },
    ],
  },
  pessoas: {
    titulo: 'Pessoas', objetivo: 'Férias, jornada e reembolsos.',
    blocos: [
      { titulo: 'Ausências e férias', campos: [
        { k: 'feriasAno', l: 'Dias de férias por ano', t: 'numero', def: 30 },
        { k: 'feriasAntec', l: 'Pedir com antecedência de (dias)', t: 'numero', def: 30 },
        { k: 'ausAprov', l: 'Exigir aprovação do gestor', t: 'switch', def: true },
      ] },
      { titulo: 'Jornada', campos: [
        { k: 'jornada', l: 'Horas por dia', t: 'numero', def: 8 },
        { k: 'homeoffice', l: 'Modelo de trabalho', t: 'select', opcoes: ['Remoto', 'Híbrido', 'Presencial'], def: 'Híbrido' },
        { k: 'idleMin', l: 'Parado por quantos minutos vira "ausente"', t: 'numero', def: 5, ajuda: 'Sem mexer no mouse ou teclado por esse tempo, a pessoa aparece como ausente em Presença.' },
      ] },
      { titulo: 'Reembolsos', campos: [
        { k: 'remLimite', l: 'Limite por pedido (R$)', t: 'numero', def: 500 },
        { k: 'remCat', l: 'Categorias de reembolso', t: 'cadastro', tipo: 'categoria_reembolso' },
      ] },
      { titulo: 'Cargos e níveis', campos: [
        { k: 'cargos', l: 'Cargos', t: 'cadastro', tipo: 'cargo' },
        { k: 'niveis', l: 'Níveis', t: 'cadastro', tipo: 'nivel' },
        { k: 'departamentos', l: 'Departamentos', t: 'cadastro', tipo: 'departamento' },
      ] },
    ],
  },
  comercial: {
    titulo: 'Comercial', objetivo: 'Contratos e meta de vendas.',
    blocos: [
      { titulo: 'Contratos e metas', campos: [
        { k: 'ctrAlerta', l: 'Avisar contrato vencendo com (dias)', t: 'numero', def: 30 },
        { k: 'ctrAuto', l: 'Renovação automática', t: 'switch', def: false },
        { k: 'metaVendas', l: 'Meta de vendas do mês (R$)', t: 'numero', def: 50000 },
      ] },
    ],
  },
  suporte: {
    titulo: 'Suporte', objetivo: 'Prazos de resposta, categorias e a triagem automática.',
    blocos: [
      { titulo: 'Prazo de primeira resposta', campos: [
        { k: 'slaAlta', l: 'Urgência alta (horas)', t: 'numero', def: 2 },
        { k: 'slaMedia', l: 'Urgência média (horas)', t: 'numero', def: 8 },
        { k: 'slaBaixa', l: 'Urgência baixa (horas)', t: 'numero', def: 24 },
        { k: 'csat', l: 'Perguntar a satisfação ao encerrar', t: 'switch', def: true },
      ] },
      { titulo: 'Quem vê os atendimentos', campos: [
        { k: 'soOsMeus', l: 'Atendente vê só os próprios atendimentos', t: 'switch', def: false, ajuda: 'Ligado: em Abertos e Encerrados cada atendente vê só o que assumiu. Aguardando continua visível para todos (é a fila). Quem tem a permissão "Ver atendimentos de todos os departamentos" — administrador e gestor — vê tudo.' },
      ] },
      { titulo: 'Categorias e canais', campos: [
        { k: 'catChamado', l: 'Categorias de chamado', t: 'cadastro', tipo: 'categoria_chamado' },
        { k: 'canais', l: 'Canais de atendimento', t: 'cadastro', tipo: 'canal' },
      ] },
      { titulo: 'Triagem no WhatsApp', campos: [
        { k: 'botAtivo', l: 'Fazer a triagem automática', t: 'switch', def: true },
        { k: 'assinarWa', l: 'Assinar as mensagens com o nome de quem responde', t: 'switch', def: true },
        { k: 'optOutConfirm', l: 'Confirmar quando o contato pedir para sair (LGPD)', t: 'switch', def: true },
        { k: 'optOutMsg', l: 'Mensagem de confirmação do opt-out', t: 'longo', def: 'Pronto — você não receberá mais mensagens automáticas nossas. Se precisar de atendimento, é só escrever que um atendente responde.' },
        { k: 'botBemvindo', l: '1. Boas-vindas e setor', t: 'longo', def: 'Olá! Você está falando com a RainByte. Com qual setor quer falar?\n{departamentos}', ajuda: 'Use {departamentos} para listar os setores.' },
        { k: 'botPedirNome', l: '2. Pedir o nome', t: 'longo', def: 'Certo! Qual é o seu nome?' },
        { k: 'botEhCliente', l: '3. Já é cliente? (1 Sim / 2 Não)', t: 'longo', def: 'Obrigado, {nome}! Você já é cliente RainByte?\n1 - Sim\n2 - Não', ajuda: 'Use {nome}. Aceita 1/2 ou "sou cliente"/"não sou cliente".' },
        { k: 'botPedirEmpresa', l: '4. Pedir empresa ou e-mail (se cliente)', t: 'longo', def: 'Qual é a sua empresa ou o e-mail cadastrado?' },
        { k: 'botFinalizado', l: '5. Ao entrar na fila', t: 'longo', def: 'Obrigado, {nome}! Já passamos para o time de {dept}. Responderemos em breve.', ajuda: 'Use {nome} e {dept}.' },
        { k: 'botNaoEntendi', l: 'Resposta que não deu para entender', t: 'longo', def: 'Desculpe, não entendi. Pode responder com o número da opção?', ajuda: 'O robô repete a pergunta; depois de 3 tentativas, segue mesmo assim.' },
      ] },
    ],
  },
  comunicacao: {
    titulo: 'Comunicação', objetivo: 'Quem publica e como os comunicados aparecem.',
    blocos: [
      { titulo: 'Comunicados e conhecimento', campos: [
        { k: 'comGestor', l: 'Só gestores publicam comunicados', t: 'switch', def: false },
        { k: 'comFixar', l: 'Fixar comunicados novos no topo', t: 'switch', def: false },
        { k: 'kbAprov', l: 'Artigo novo passa por revisão', t: 'switch', def: true },
      ] },
    ],
  },
  integracoes: {
    titulo: 'Integrações', objetivo: 'Conexões com e-mail, WhatsApp e ferramentas.',
    blocos: [
      { titulo: 'Conexões ao vivo', componente: 'conexoes', campos: [] },
      { titulo: 'Reuniões em vídeo (Jitsi)', campos: [
        { k: 'jitsiDominio', l: 'Servidor Jitsi', t: 'texto', def: 'meet.jit.si', ajuda: 'meet.jit.si é grátis e sem conta. Embutida no app, a sala pública cai em 5 minutos — use "Abrir em nova aba" ou um servidor próprio.' },
        { k: 'jitsiPrefixo', l: 'Prefixo das salas', t: 'texto', def: 'RainByte' },
        { k: 'jitsiEmbutir', l: 'Abrir a chamada dentro do app', t: 'switch', def: false, ajuda: 'Ligue só com servidor Jitsi próprio (ou JaaS). Desligado, a sala abre numa aba nova.' },
      ] },
      { titulo: 'E-mail (SMTP)', campos: [
        { k: 'smtp', l: 'Servidor de envio', t: 'futuro', ajuda: 'Servidor, porta, usuário e TLS ficam no email-bridge/.env, junto da senha — o navegador nunca vê.' },
      ] },
      { titulo: 'Aplicativos', campos: [
        { k: 'intGithub', l: 'GitHub', t: 'switch', def: true },
        { k: 'intGoogle', l: 'Google Workspace', t: 'switch', def: false },
        { k: 'intSlack', l: 'Slack', t: 'switch', def: false },
        { k: 'intWhats', l: 'WhatsApp Business', t: 'switch', def: true, ajuda: 'A conexão em si fica em Conexões ao vivo, acima.' },
        { k: 'tokens', l: 'Chaves e senhas', t: 'futuro', ajuda: 'A senha do e-mail fica em email-bridge/.env; a apikey da Evolution, no .env.local (só para uso local).' },
      ] },
    ],
  },
  auditoria: {
    titulo: 'Auditoria', objetivo: 'O que fica registrado e por quanto tempo.',
    blocos: [
      { titulo: 'Registro', campos: [
        { k: 'audOn', l: 'Registrar todas as ações', t: 'switch', def: true, ajuda: 'Desligado, só entradas, segurança e exportações continuam no log.' },
        { k: 'audAutoLimpar', l: 'Apagar sozinho o que passou do prazo', t: 'switch', def: true, ajuda: 'Uma vez por dia, libera espaço.' },
      ] },
      { titulo: 'Por quanto tempo guardar', campos: [
        { k: 'audRetNav', l: 'Navegação e leitura (dias)', t: 'numero', def: 15, ajuda: 'São a maior parte do volume e envelhecem rápido.' },
        { k: 'audRet', l: 'O resto (dias)', t: 'numero', def: 180, ajuda: 'Mudanças, aprovações, segurança e entradas.' },
        { k: 'audExport', l: 'Antes de apagar', t: 'atalho', rota: 'auditoria', rotulo: 'Exportar o log (CSV)', ajuda: 'A remoção é definitiva.' },
      ] },
    ],
  },
};

/* Quem pode salvar cada seção (o resto pede config:editar).
   Espelha o RBAC do ARQUITETURA-CONFIG: Segurança é de quem
   gerencia usuários; Financeiro também de quem aprova ou lança. */
export const PERMISSAO_SECAO = {
  seguranca: ['usuario:gerenciar'],
  financeiro: ['config:editar', 'financeiro:aprovar'],
  auditoria: ['dados:limpar_log'],
};

/** Valores padrão de todas as seções, para a semente. */
export const PADROES_CONFIG = Object.fromEntries(
  Object.entries(SECOES_CONFIG).map(([id, s]) => [
    id,
    Object.fromEntries(s.blocos.flatMap((b) => b.campos).filter((c) => c.def !== undefined).map((c) => [c.k, c.def])),
  ]),
);
