import {
  Sunrise, LayoutDashboard, KanbanSquare, FolderKanban, CalendarDays, Handshake, LifeBuoy, Wallet,
  UsersRound, BookOpen, ChartLine, Target, Bell, UserRound, CircleHelp, Settings,
  Map as MapIcon, ListOrdered, Repeat, Timer, Activity, Rocket, Link2, GanttChartSquare, Clock4, GitBranch, AppWindow,
  Gavel, Users, FileSignature, Filter, MessagesSquare, Inbox, MessageCircle, Mail,
  Landmark, ArrowDownLeft, ArrowUpRight, TrendingUp, Receipt, RefreshCw, TrendingDown, Calculator, ChartPie,
  Radio, Plane, HandCoins, MessageSquareHeart, Award, CalendarCheck, DoorOpen,
  FileText, Megaphone,
  SlidersHorizontal, ShieldCheck, BellRing, Workflow, PiggyBank, Contact, BadgeDollarSign, Headset, Send,
  Plug, DatabaseBackup, Palette, Tags, KeyRound, ScrollText, Blocks,
  Waves, HeartPulse, Smile, ShieldCheck as Escudo, Wallet as Carteira, MessageSquareText,
  UsersRound as Assinantes, Sprout, MailCheck, LockKeyhole, ToggleRight,
  UserPlus, BadgeDollarSign as Cobranca, UserRoundPlus, UserRoundMinus, FolderPlus,
} from 'lucide-react';

/* =========================================================
   MAPA DO COMMAND CENTER
   =========================================================

   Espelha `MENU_GROUPS` e `HUBS` de RAINBYTE/src/App.jsx.

   No RainByte retrô, cada HUB era um item da barra lateral com
   as telas-irmãs em ABAS. No Neo Classic o mesmo hub vira uma
   CASA DO DOMÍNIO — a mesma grade da home, com um card por aba
   (Fonte 02, "Casa do Domínio"; registro: acima de 8 seções a
   aba deixa de ser navegação).

     INÍCIO  →  #/casa/projetos  →  #/sprints
     INÍCIO  →  #/tarefas                     (standalone)

   Regras registradas aqui:
   - `tone` é a cor da ÁREA: dentro de uma casa todo card tem a
     cor do domínio — o usuário reconhece onde está pela cor;
   - 12 slots por página, no máximo 10 canais; sobra fica vazio;
   - telas sem card (perfil) são alcançadas pelo cabeçalho.
   ========================================================= */

/* ---------- Casas do domínio (os hubs do RainByte) ---------- */

export const DOMINIOS = {
  projetos: {
    label: 'Projetos', Icon: FolderKanban, tone: 'green',
    pergunta: 'Do planejamento à entrega — o que você quer ver?',
    paginas: [
      [
        { id: 'projetos', label: 'Projetos', Icon: FolderKanban },
        { id: 'roadmap', label: 'Roadmap', Icon: MapIcon },
        { id: 'backlog', label: 'Backlog', Icon: ListOrdered },
        { id: 'sprints', label: 'Sprints', Icon: Repeat },
        { id: 'sprint-atual', label: 'Sprint atual', Icon: Timer },
        { id: 'fluxo-entrega', label: 'Fluxo de entrega', Icon: Activity },
        { id: 'releases', label: 'Releases', Icon: Rocket },
        { id: 'rastreabilidade', label: 'Rastreabilidade', Icon: Link2 },
      ],
      [
        { id: 'cronograma', label: 'Cronograma', Icon: GanttChartSquare },
        { id: 'horas', label: 'Horas faturáveis', Icon: Clock4 },
        { id: 'devops', label: 'Código e CI/CD', Icon: GitBranch },
        { id: 'produtos', label: 'Produtos e apps', Icon: AppWindow },
      ],
    ],
  },
  reunioes: {
    label: 'Reuniões', Icon: CalendarDays, tone: 'purple',
    pergunta: 'Agenda e o que foi decidido nela.',
    paginas: [[
      { id: 'agenda', label: 'Agenda', Icon: CalendarDays },
      { id: 'decisoes', label: 'Decisões', Icon: Gavel },
    ]],
  },
  comercial: {
    label: 'Comercial', Icon: Handshake, tone: 'green',
    pergunta: 'Vendas, carteira e contratos.',
    paginas: [[
      { id: 'pipeline', label: 'Pipeline', Icon: Filter },
      { id: 'clientes', label: 'Clientes', Icon: Users },
      { id: 'contratos', label: 'Contratos', Icon: FileSignature },
    ]],
  },
  suporte: {
    label: 'Suporte', Icon: LifeBuoy, tone: 'teal',
    pergunta: 'Atendimento por todos os canais.',
    paginas: [[
      { id: 'atendimento', label: 'Conversas', Icon: MessagesSquare },
      { id: 'chamados', label: 'Chamados', Icon: Inbox },
      { id: 'whatsapp', label: 'WhatsApp', Icon: MessageCircle },
      { id: 'emails', label: 'Caixa de e-mail', Icon: Mail },
    ]],
  },
  financeiro: {
    label: 'Financeiro', Icon: Wallet, tone: 'gold',
    pergunta: 'Caixa, cobranças e resultado.',
    paginas: [[
      { id: 'visao-financeira', label: 'Visão geral', Icon: Landmark },
      { id: 'lancamentos', label: 'Lançamentos', Icon: Wallet },
      { id: 'receber', label: 'A receber', Icon: ArrowDownLeft },
      { id: 'pagar', label: 'A pagar', Icon: ArrowUpRight },
      { id: 'fluxo-caixa', label: 'Fluxo de caixa', Icon: TrendingUp },
      { id: 'faturamento', label: 'Faturamento', Icon: Receipt },
      { id: 'assinaturas', label: 'Assinaturas', Icon: RefreshCw },
      { id: 'despesas', label: 'Despesas', Icon: TrendingDown },
      { id: 'orcamento', label: 'Orçamento e DRE', Icon: Calculator },
      { id: 'analise', label: 'Análise do mês', Icon: ChartPie },
    ]],
  },
  equipe: {
    label: 'Equipe', Icon: UsersRound, tone: 'skyblue',
    pergunta: 'Pessoas, jornada e desenvolvimento.',
    paginas: [[
      { id: 'pessoas', label: 'Pessoas', Icon: UsersRound },
      { id: 'presenca', label: 'Presença e jornada', Icon: Radio },
      { id: 'ausencias', label: 'Ausências e férias', Icon: Plane },
      { id: 'reembolsos', label: 'Reembolsos', Icon: HandCoins },
      { id: 'desenvolvimento', label: '1:1 e feedback', Icon: MessageSquareHeart },
      { id: 'reconhecimento', label: 'Reconhecimento', Icon: Award },
      { id: 'checkins', label: 'Check-ins', Icon: CalendarCheck },
      { id: 'onboarding', label: 'Entrada e saída', Icon: DoorOpen },
    ]],
  },
  conhecimento: {
    label: 'Conhecimento', Icon: BookOpen, tone: 'purple',
    pergunta: 'O que o time sabe e precisa saber.',
    paginas: [[
      { id: 'base', label: 'Base de conhecimento', Icon: BookOpen },
      { id: 'documentos', label: 'Documentos', Icon: FileText },
      { id: 'comunicacao', label: 'Comunicados', Icon: Megaphone },
    ]],
  },
  /* O outro app da casa: o OrcaOne visto pelo dono. Os chamados
     dele entram em Suporte → Conversas; aqui fica o negócio. */
  orcaone: {
    label: 'OrcaOne', Icon: Waves, tone: 'purple',
    pergunta: 'Tudo do OrcaOne: assinantes, dinheiro, crescimento, saúde e segurança.',
    paginas: [[
      { id: 'orcaone-assinantes', label: 'Assinantes', Icon: Assinantes },
      { id: 'orcaone-receita', label: 'Receita e pagamentos', Icon: Carteira },
      { id: 'orcaone-crescimento', label: 'Crescimento', Icon: Sprout },
      { id: 'orcaone-saude', label: 'Saúde do sistema', Icon: HeartPulse },
      { id: 'orcaone-nps', label: 'Satisfação (NPS)', Icon: Smile },
      { id: 'orcaone-lgpd', label: 'Pedidos LGPD', Icon: Escudo },
      { id: 'orcaone-avisos', label: 'Avisos no app', Icon: Megaphone },
      { id: 'orcaone-emails', label: 'E-mails', Icon: MailCheck },
      { id: 'orcaone-seguranca', label: 'Admins e auditoria', Icon: LockKeyhole },
      { id: 'orcaone-recursos', label: 'Recursos e beta', Icon: ToggleRight },
    ]],
  },
  configuracoes: {
    label: 'Configurações', Icon: Settings, tone: 'gray',
    pergunta: 'Parâmetros, políticas, cadastros e acessos.',
    paginas: [
      [
        { id: 'cfg-geral', label: 'Geral', Icon: SlidersHorizontal },
        { id: 'cfg-seguranca', label: 'Conta e segurança', Icon: ShieldCheck },
        { id: 'cfg-notificacoes', label: 'Notificações', Icon: BellRing },
        { id: 'cfg-operacao', label: 'Operação', Icon: Workflow },
        { id: 'cfg-financeiro', label: 'Financeiro', Icon: PiggyBank },
        { id: 'cfg-pessoas', label: 'Pessoas', Icon: Contact },
        { id: 'cfg-comercial', label: 'Comercial', Icon: BadgeDollarSign },
        { id: 'cfg-suporte', label: 'Suporte', Icon: Headset },
        { id: 'cfg-comunicacao', label: 'Comunicação', Icon: Send },
        { id: 'cfg-integracoes', label: 'Integrações', Icon: Plug },
      ],
      [
        { id: 'cfg-dados', label: 'Dados e backup', Icon: DatabaseBackup },
        { id: 'aparencia', label: 'Aparência', Icon: Palette },
        { id: 'cadastros', label: 'Cadastros', Icon: Tags },
        { id: 'usuarios', label: 'Usuários e permissões', Icon: KeyRound },
        { id: 'auditoria', label: 'Auditoria', Icon: ScrollText },
        { id: 'modulos', label: 'Apps e módulos', Icon: Blocks },
      ],
    ],
  },
};

/* ---------- Home: standalones + casas, em duas páginas ---------- */

const casa = (id) => ({ id: `casa/${id}`, label: DOMINIOS[id].label, Icon: DOMINIOS[id].Icon, tone: DOMINIOS[id].tone, casa: id });

export const PAGINAS_HOME = [
  [
    { id: 'meu-dia', label: 'Meu Dia', Icon: Sunrise, tone: 'blue' },
    { id: 'painel', label: 'Painel', Icon: LayoutDashboard, tone: 'blue' },
    { id: 'tarefas', label: 'Tarefas', Icon: KanbanSquare, tone: 'green' },
    casa('projetos'),
    casa('reunioes'),
    casa('comercial'),
    casa('suporte'),
    casa('financeiro'),
    casa('equipe'),
    casa('conhecimento'),
  ],
  [
    { id: 'chat', label: 'Chat do time', Icon: MessageSquareText, tone: 'teal' },
    { id: 'relatorios', label: 'Relatórios', Icon: ChartLine, tone: 'lime' },
    { id: 'metas', label: 'Metas e OKRs', Icon: Target, tone: 'orange' },
    { id: 'avisos', label: 'Avisos', Icon: Bell, tone: 'orange' },
    { id: 'ajuda', label: 'Guia e ajuda', Icon: CircleHelp, tone: 'blue' },
    casa('orcaone'),
    casa('configuracoes'),
  ],
];

/* Telas que não têm card: alcançadas pelo cabeçalho. */
const SEM_CARD = {
  perfil: { label: 'Meu perfil', Icon: UserRound, tone: 'skyblue' },
};

/* Fluxos guiados: telas sem card, abertas a partir de uma tela
   (o pai), que é para onde o Voltar leva. Nome e cor seguem a
   área de quem abre. */
export const FLUXOS_GUIADOS = {
  'fluxo-cliente': { label: 'Novo cliente guiado', Icon: UserPlus, tone: 'green', pai: 'clientes' },
  'fluxo-cobranca': { label: 'Nova cobrança guiada', Icon: Cobranca, tone: 'gold', pai: 'receber' },
  'fluxo-admissao': { label: 'Admissão guiada', Icon: UserRoundPlus, tone: 'skyblue', pai: 'pessoas' },
  'fluxo-desligamento': { label: 'Desligamento guiado', Icon: UserRoundMinus, tone: 'skyblue', pai: 'pessoas' },
  'fluxo-projeto': { label: 'Novo projeto guiado', Icon: FolderPlus, tone: 'green', pai: 'projetos' },
};

/* ---------- Índices derivados ---------- */

const TELAS_DE_DOMINIO = {};
Object.entries(DOMINIOS).forEach(([dom, d]) => {
  d.paginas.flat().forEach((s) => {
    TELAS_DE_DOMINIO[s.id] = { ...s, tone: d.tone, pai: `casa/${dom}`, dominio: dom };
  });
});

const STANDALONES = Object.fromEntries(PAGINAS_HOME.flat().filter((c) => !c.casa).map((c) => [c.id, c]));

/** Canal (tela) pelo id: { id, label, Icon, tone, pai? }. */
export function canal(id) {
  if (TELAS_DE_DOMINIO[id]) return { ...TELAS_DE_DOMINIO[id] };
  if (STANDALONES[id]) return { ...STANDALONES[id] };
  if (SEM_CARD[id]) return { id, ...SEM_CARD[id] };
  if (FLUXOS_GUIADOS[id]) return { id, ...FLUXOS_GUIADOS[id] };
  return null;
}

/** De onde esta tela veio — decide se o dock mostra Menu ou Voltar. */
export function paiDe(id) {
  return TELAS_DE_DOMINIO[id]?.pai || FLUXOS_GUIADOS[id]?.pai || null;
}

/** Nome humano de qualquer rota (auditoria, título da aba). */
export function nomeDaRota(id) {
  if (id?.startsWith('casa/')) return DOMINIOS[id.slice(5)]?.label || id;
  return canal(id)?.label || id;
}

export const TODAS_AS_TELAS = [
  ...Object.keys(STANDALONES), ...Object.keys(TELAS_DE_DOMINIO), ...Object.keys(SEM_CARD), ...Object.keys(FLUXOS_GUIADOS),
];
