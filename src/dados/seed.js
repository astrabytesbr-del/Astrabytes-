/* =========================================================
   SEMENTE — NÃO É FONTE DE VERDADE
   =========================================================

   `seed.js` é semente, `store.js` é a única fonte de verdade em
   tempo de execução. Nenhuma tela lê esta semente diretamente.

   As datas são relativas a HOJE, para que o app abra sempre
   com um dia plausível: tarefas vencendo, reuniões à tarde,
   cobranças no mês corrente.

   Conteúdo adaptado de RAINBYTE/src/api/seed.js — mesmos
   clientes, mesma equipe, mesmos produtos (RainERP, RainPDV).
   ========================================================= */

import { dataRelativa } from './datas.js';
import { criarSementeExtra, TAREFAS_EXTRA, ESCALA_SEMENTE } from './seed2.js';
import { PADROES_CONFIG } from './configSchema.js';

export const ORG = {
  nome: 'RainByte',
  produto: 'Command Center',
};

export const CURRENT_USER = {
  nome: 'Thalles Soares',
  papel: 'Administrador',
  colaborador_id: 'c1',
};

const d = dataRelativa;

/* Meses fechados: entradas e saídas já quitadas, uma linha por
   categoria. Valores variam um pouco para a curva não ser reta. */
function historico() {
  const hoje = new Date();
  const linhas = [];
  const base = [
    ['Mensalidades do mês', 'receita', 'Mensalidade', [17800, 18400, 19100, 19600, 20300]],
    ['Serviços e implantações', 'receita', 'Serviço', [9200, 6800, 12500, 8900, 14100]],
    ['Folha de pagamento', 'despesa', 'Pessoal', [13600, 13600, 13900, 14200, 14200]],
    ['Aluguel do escritório', 'despesa', 'Escritório', [3200, 3200, 3200, 3200, 3200]],
    ['Servidores, internet e licenças', 'despesa', 'Infraestrutura', [2050, 2080, 2120, 2100, 2160]],
    ['Contabilidade e marketing', 'despesa', 'Serviço', [2400, 1900, 2600, 2300, 2580]],
  ];
  for (let m = 5; m >= 1; m -= 1) {
    const ref = new Date(hoje.getFullYear(), hoje.getMonth() - m, 10);
    const dataBR = `10/${String(ref.getMonth() + 1).padStart(2, '0')}/${ref.getFullYear()}`;
    const mesNome = ref.toLocaleDateString('pt-BR', { month: 'long' });
    base.forEach(([desc, tipo, categoria, valores], i) => {
      linhas.push({
        id: `h${m}-${i}`, descricao: `${desc} — ${mesNome}`, tipo, valor: valores[5 - m],
        data: dataBR, pago: true, cliente_id: null, categoria, conta: 'Banco do Brasil',
      });
    });
  }
  return linhas;
}

export function criarSemente() {
  const base = {
    colaboradores: [
      { id: 'c1', nome: 'Thalles Soares', iniciais: 'TS', cargo: 'Diretor', dept: 'Diretoria', nivel: 'Sênior', email: 'thalles@rainbyte.com.br', telefone: '35999990001', ativo: true, online: true },
      { id: 'c2', nome: 'Carlos Andrade', iniciais: 'CA', cargo: 'Tech Lead', dept: 'Desenvolvimento', nivel: 'Sênior', email: 'carlos@rainbyte.com.br', telefone: '11991111111', ativo: true, online: true },
      { id: 'c3', nome: 'Maria Santos', iniciais: 'MS', cargo: 'Desenvolvedora Full Stack', dept: 'Desenvolvimento', nivel: 'Pleno', email: 'maria@rainbyte.com.br', telefone: '11992222222', ativo: true, online: true },
      { id: 'c4', nome: 'João Oliveira', iniciais: 'JO', cargo: 'Desenvolvedor Backend', dept: 'Desenvolvimento', nivel: 'Sênior', email: 'joao@rainbyte.com.br', telefone: '11993333333', ativo: true, online: false },
      { id: 'c5', nome: 'Ana Lima', iniciais: 'AL', cargo: 'UX Designer', dept: 'Design', nivel: 'Pleno', email: 'ana@rainbyte.com.br', telefone: '11996666666', ativo: true, online: false },
      { id: 'c6', nome: 'Paulo Costa', iniciais: 'PC', cargo: 'Qualidade', dept: 'Qualidade', nivel: 'Júnior', email: 'paulo@rainbyte.com.br', telefone: '11995555555', ativo: true, online: true },
      { id: 'c7', nome: 'Lucas Ferreira', iniciais: 'LF', cargo: 'Suporte N2', dept: 'Suporte', nivel: 'Pleno', email: 'lucas@rainbyte.com.br', telefone: '11997777777', ativo: true, online: true },
      { id: 'c8', nome: 'Amanda Ribeiro', iniciais: 'AR', cargo: 'Sucesso do cliente', dept: 'Suporte', nivel: 'Sênior', email: 'amanda@rainbyte.com.br', telefone: '11998888888', ativo: true, online: false },
    ],

    clientes: [
      { id: 'cl1', nome: 'Alpha Solutions', documento: '12345678000190', contato: 'Carlos Alberto', email: 'carlos@alphasolutions.com.br', telefone: '11999991111', cidade: 'São Paulo', sistema: 'RainERP', status: 'ativo', contrato_fim: d(110) },
      { id: 'cl2', nome: 'Beta Technologies', documento: '23456789000101', contato: 'Juliana Mendes', email: 'juliana@betatech.com.br', telefone: '11988882222', cidade: 'São Paulo', sistema: 'RainERP', status: 'ativo', contrato_fim: d(190) },
      { id: 'cl3', nome: 'Gamma Corp', documento: '34567890000112', contato: 'Ricardo Oliveira', email: 'ricardo@gammacorp.com.br', telefone: '21977773333', cidade: 'Rio de Janeiro', sistema: 'RainERP', status: 'ativo', contrato_fim: d(21) },
      { id: 'cl4', nome: 'Delta Sistemas', documento: '45678901000123', contato: 'Fernanda Costa', email: 'fernanda@deltasistemas.com.br', telefone: '11966664444', cidade: 'Campinas', sistema: 'RainPDV', status: 'ativo', contrato_fim: d(75) },
      { id: 'cl5', nome: 'Padaria Aurora', documento: '56789012000134', contato: 'Ana Aurora', email: 'contato@padariaaurora.com.br', telefone: '35955555555', cidade: 'Pouso Alegre', sistema: 'RainPDV', status: 'ativo', contrato_fim: d(240) },
      { id: 'cl6', nome: 'Zeta Indústria', documento: '67890123000145', contato: 'Patrícia Lima', email: 'patricia@zetaindustria.com.br', telefone: '19944446666', cidade: 'Campinas', sistema: 'RainERP', status: 'ativo', contrato_fim: d(45) },
      { id: 'cl7', nome: 'Eta Serviços', documento: '78901234000156', contato: 'Rafael Moreira', email: 'rafael@etaservicos.com.br', telefone: '41933337777', cidade: 'Curitiba', sistema: 'RainERP', status: 'prospect', contrato_fim: null },
      { id: 'cl8', nome: 'Mercado Sapucaí', documento: '89012345000167', contato: 'Beatriz Nunes', email: 'beatriz@mercadosapucai.com.br', telefone: '35922228888', cidade: 'Santa Rita do Sapucaí', sistema: 'RainPDV', status: 'ativo', contrato_fim: d(12) },
      { id: 'cl9', nome: 'Iota Comércio', documento: '90123456000178', contato: 'Eduardo Santos', email: 'eduardo@iotacomercio.com.br', telefone: '51911119999', cidade: 'Porto Alegre', sistema: 'RainPDV', status: 'inativo', contrato_fim: null },
    ],

    /* O quadro do RainByte: as mesmas cinco colunas. `final`
       marca a coluna de entrega — é dela que o progresso deriva. */
    colunas: [
      { id: 'todo', nome: 'A fazer' },
      { id: 'andamento', nome: 'Em andamento' },
      { id: 'teste', nome: 'Em teste' },
      { id: 'aguardando', nome: 'Aguardando cliente' },
      { id: 'feito', nome: 'Concluído', final: true },
    ],

    projetos: [
      { id: 'pj1', codigo: 'PRJ-0012', nome: 'RainERP 5.0', descricao: 'Nova versão do ERP com módulos fiscal, financeiro e estoque reescritos.', cliente_id: null, responsavel_id: 'c2', prioridade: 'alta', inicio: d(-60), prazo: d(45), status: 'andamento' },
      { id: 'pj2', codigo: 'PRJ-0011', nome: 'Integração ACBr', descricao: 'Novas integrações fiscais com os componentes ACBr.', cliente_id: null, responsavel_id: 'c4', prioridade: 'media', inicio: d(-30), prazo: d(20), status: 'andamento' },
      { id: 'pj3', codigo: 'PRJ-0010', nome: 'RainPDV no Mercado Sapucaí', descricao: 'Implantação do PDV em 6 caixas, com TEF e balança.', cliente_id: 'cl8', responsavel_id: 'c3', prioridade: 'alta', inicio: d(-20), prazo: d(-2), status: 'andamento' },
      { id: 'pj4', codigo: 'PRJ-0009', nome: 'Portal do Cliente', descricao: 'Área do cliente com faturas, chamados e relatórios.', cliente_id: 'cl2', responsavel_id: 'c5', prioridade: 'media', inicio: d(-15), prazo: d(70), status: 'andamento' },
      { id: 'pj5', codigo: 'PRJ-0007', nome: 'Migração de dados — Gamma', descricao: 'Migração do sistema legado para o RainERP.', cliente_id: 'cl3', responsavel_id: 'c4', prioridade: 'baixa', inicio: d(-90), prazo: d(-40), status: 'concluido' },
    ],

    tarefas: [
      { id: 't1', codigo: 'RB-1060', titulo: 'Filtros avançados no quadro', projeto_id: 'pj1', responsavel_id: 'c3', prioridade: 'alta', prazo: d(3), coluna_id: 'todo' },
      { id: 't2', codigo: 'RB-1059', titulo: 'Relatórios gerenciais do ERP', projeto_id: 'pj1', responsavel_id: 'c3', prioridade: 'media', prazo: d(9), coluna_id: 'todo' },
      { id: 't3', codigo: 'RB-1058', titulo: 'Integração com os Correios', projeto_id: 'pj2', responsavel_id: 'c4', prioridade: 'baixa', prazo: d(14), coluna_id: 'todo' },
      { id: 't4', codigo: 'RB-1057', titulo: 'Ajuste no cálculo de CSLL', projeto_id: 'pj1', responsavel_id: 'c1', prioridade: 'alta', prazo: d(0), coluna_id: 'todo' },
      { id: 't5', codigo: 'RB-1056', titulo: 'Tela de conciliação bancária', projeto_id: 'pj1', responsavel_id: 'c1', prioridade: 'media', prazo: d(6), coluna_id: 'todo' },
      { id: 't6', codigo: 'RB-1047', titulo: 'Corrigir ICMS ST em MG', projeto_id: 'pj2', responsavel_id: 'c4', prioridade: 'alta', prazo: d(-2), coluna_id: 'andamento' },
      { id: 't7', codigo: 'RB-1050', titulo: 'Cadastro de produtos mais rápido', projeto_id: 'pj1', responsavel_id: 'c3', prioridade: 'media', prazo: d(4), coluna_id: 'andamento' },
      { id: 't8', codigo: 'RB-1055', titulo: 'Backup incremental', projeto_id: 'pj1', responsavel_id: 'c2', prioridade: 'media', prazo: d(2), coluna_id: 'andamento' },
      { id: 't9', codigo: 'RB-1061', titulo: 'Configurar TEF nos 6 caixas', projeto_id: 'pj3', responsavel_id: 'c1', prioridade: 'alta', prazo: d(-1), coluna_id: 'andamento' },
      { id: 't10', codigo: 'RB-1041', titulo: 'Validar XML de entrada', projeto_id: 'pj2', responsavel_id: 'c6', prioridade: 'media', prazo: d(1), coluna_id: 'teste' },
      { id: 't11', codigo: 'RB-1053', titulo: 'DANFE personalizado', projeto_id: 'pj3', responsavel_id: 'c6', prioridade: 'media', prazo: d(2), coluna_id: 'teste' },
      { id: 't12', codigo: 'RB-1051', titulo: 'Aprovar layout do portal', projeto_id: 'pj4', responsavel_id: 'c5', prioridade: 'media', prazo: d(5), coluna_id: 'aguardando' },
      { id: 't13', codigo: 'RB-1054', titulo: 'Campos personalizados da balança', projeto_id: 'pj3', responsavel_id: 'c3', prioridade: 'baixa', prazo: d(7), coluna_id: 'aguardando' },
      { id: 't14', codigo: 'RB-1038', titulo: 'Pesquisa de clientes mais rápida', projeto_id: 'pj1', responsavel_id: 'c3', prioridade: 'media', prazo: d(-5), coluna_id: 'feito' },
      { id: 't15', codigo: 'RB-1040', titulo: 'Arredondamento no PDV', projeto_id: 'pj3', responsavel_id: 'c2', prioridade: 'alta', prazo: d(-6), coluna_id: 'feito' },
      { id: 't16', codigo: 'RB-1039', titulo: 'Filtros no estoque', projeto_id: 'pj1', responsavel_id: 'c4', prioridade: 'baixa', prazo: d(-8), coluna_id: 'feito' },
      { id: 't17', codigo: 'RB-1030', titulo: 'Importar cadastros do legado', projeto_id: 'pj5', responsavel_id: 'c4', prioridade: 'media', prazo: d(-45), coluna_id: 'feito' },
      { id: 't18', codigo: 'RB-1031', titulo: 'Conferir saldos migrados', projeto_id: 'pj5', responsavel_id: 'c6', prioridade: 'alta', prazo: d(-42), coluna_id: 'feito' },
    ],

    reunioes: [
      { id: 'r1', assunto: 'Daily do desenvolvimento', data: d(0), hora: '09:00', duracao: 30, local: 'Google Meet', organizador_id: 'c2', participantes: ['c1', 'c2', 'c3', 'c4', 'c6'], pauta: ['O que avançou ontem', 'Bloqueios', 'Prioridades do dia'], status: 'concluida', cliente_id: null },
      { id: 'r2', assunto: 'Implantação Mercado Sapucaí', data: d(0), hora: '15:30', duracao: 60, local: 'No cliente', organizador_id: 'c1', participantes: ['c1', 'c3'], pauta: ['Status dos 6 caixas', 'TEF e balança', 'Data de virada'], status: 'agendada', cliente_id: 'cl8' },
      { id: 'r3', assunto: 'Revisão do Portal do Cliente', data: d(1), hora: '10:00', duracao: 90, local: 'Sala de reuniões', organizador_id: 'c5', participantes: ['c1', 'c5', 'c2'], pauta: ['Protótipo', 'Ajustes de layout', 'Próximos passos'], status: 'agendada', cliente_id: 'cl2' },
      { id: 'r4', assunto: 'Planejamento do trimestre', data: d(3), hora: '09:00', duracao: 120, local: 'Sala de reuniões', organizador_id: 'c1', participantes: ['c1', 'c2', 'c5', 'c8'], pauta: ['Resultados do trimestre', 'Metas do próximo', 'Contratações'], status: 'agendada', cliente_id: null },
      { id: 'r5', assunto: 'Retrospectiva da sprint', data: d(-2), hora: '16:00', duracao: 60, local: 'Google Meet', organizador_id: 'c5', participantes: ['c2', 'c3', 'c4', 'c5', 'c6'], pauta: ['O que foi bem', 'O que melhorar'], status: 'concluida', cliente_id: null },
      { id: 'r6', assunto: 'Apresentação para Eta Serviços', data: d(-4), hora: '14:00', duracao: 60, local: 'Google Meet', organizador_id: 'c8', participantes: ['c1', 'c8'], pauta: ['Demonstração do RainERP', 'Proposta comercial'], status: 'cancelada', cliente_id: 'cl7' },
    ],

    chamados: [
      { id: 'ch1', codigo: '#1007-01', cliente_id: 'cl5', assunto: 'Impressora fiscal parou de responder', prioridade: 'alta', status: 'aguardando', canal: 'WhatsApp', aberto: `${d(0)} 08:12`, nao_lidas: 2, responsavel_id: 'c7', tarefa_id: null },
      { id: 'ch2', codigo: '#1007-02', cliente_id: 'cl2', assunto: 'Erro ao gerar relatório financeiro', prioridade: 'alta', status: 'andamento', canal: 'E-mail', aberto: `${d(0)} 07:40`, nao_lidas: 0, responsavel_id: 'c7', tarefa_id: null },
      { id: 'ch3', codigo: '#1006-04', cliente_id: 'cl1', assunto: 'Segunda via do boleto de setembro', prioridade: 'baixa', status: 'andamento', canal: 'Portal', aberto: `${d(-1)} 16:40`, nao_lidas: 0, responsavel_id: 'c8', tarefa_id: null },
      { id: 'ch4', codigo: '#1006-02', cliente_id: 'cl4', assunto: 'Usuários sem acesso depois da atualização', prioridade: 'alta', status: 'aguardando', canal: 'WhatsApp', aberto: `${d(-1)} 10:05`, nao_lidas: 1, responsavel_id: 'c7', tarefa_id: null },
      { id: 'ch5', codigo: '#1005-03', cliente_id: 'cl3', assunto: 'Como criar permissões personalizadas?', prioridade: 'baixa', status: 'resolvido', canal: 'E-mail', aberto: `${d(-2)} 11:45`, nao_lidas: 0, responsavel_id: 'c8', tarefa_id: null },
    ],

    falas: [
      { id: 'f1', chamado_id: 'ch1', de: 'deles', texto: 'Bom dia! A impressora fiscal parou depois da atualização de ontem. Aparece "sem comunicação".', hora: '08:12', em: 1 },
      { id: 'f2', chamado_id: 'ch1', de: 'nossa', texto: 'Bom dia, Ana. Vamos resolver. O cabo USB está no mesmo lugar de sempre?', hora: '08:20', em: 2 },
      { id: 'f3', chamado_id: 'ch1', de: 'deles', texto: 'Está sim. E a luz verde acende normal.', hora: '08:26', em: 3 },
      { id: 'f4', chamado_id: 'ch1', de: 'deles', texto: 'Conseguem acessar remoto?', hora: '08:27', em: 4 },
      { id: 'f5', chamado_id: 'ch2', de: 'deles', texto: 'O relatório de fluxo de caixa dá erro quando escolho o trimestre.', hora: '07:40', em: 5 },
      { id: 'f6', chamado_id: 'ch2', de: 'nossa', texto: 'Recebido, Juliana. Reproduzimos aqui e já estamos corrigindo.', hora: '08:02', em: 6 },
      { id: 'f7', chamado_id: 'ch3', de: 'deles', texto: 'Onde acho a segunda via do boleto de setembro?', hora: '16:40', em: 7 },
      { id: 'f8', chamado_id: 'ch3', de: 'nossa', texto: 'Mandei por e-mail agora. Também fica no Portal, em Faturas.', hora: '16:51', em: 8 },
      { id: 'f9', chamado_id: 'ch4', de: 'deles', texto: 'Depois da atualização, três usuários não conseguem entrar.', hora: '10:05', em: 9 },
      { id: 'f10', chamado_id: 'ch5', de: 'deles', texto: 'Como dou acesso só ao financeiro para um usuário?', hora: '11:45', em: 10 },
      { id: 'f11', chamado_id: 'ch5', de: 'nossa', texto: 'Em Configurações → Usuários → Perfil, escolha "Financeiro". Te mandei o passo a passo.', hora: '12:10', em: 11 },
    ],

    lancamentos: [
      { id: 'l1', descricao: 'Mensalidade RainERP — Alpha Solutions', tipo: 'receita', valor: 1890, data: d(-6), pago: true, cliente_id: 'cl1', categoria: 'Mensalidade', conta: 'Banco do Brasil' },
      { id: 'l2', descricao: 'Mensalidade RainERP — Beta Technologies', tipo: 'receita', valor: 2490, data: d(-4), pago: true, cliente_id: 'cl2', categoria: 'Mensalidade', conta: 'Banco do Brasil' },
      { id: 'l3', descricao: 'Implantação RainPDV — Mercado Sapucaí', tipo: 'receita', valor: 7500, data: d(5), pago: false, cliente_id: 'cl8', categoria: 'Serviço', conta: 'Itaú' },
      { id: 'l4', descricao: 'Mensalidade RainPDV — Padaria Aurora', tipo: 'receita', valor: 390, data: d(3), pago: false, cliente_id: 'cl5', categoria: 'Mensalidade', conta: 'Banco do Brasil' },
      { id: 'l5', descricao: 'Consultoria de migração — Gamma Corp', tipo: 'receita', valor: 4850, data: d(-2), pago: false, cliente_id: 'cl3', categoria: 'Serviço', conta: 'Itaú' },
      { id: 'l6', descricao: 'Mensalidade RainERP — Zeta Indústria', tipo: 'receita', valor: 2190, data: d(10), pago: false, cliente_id: 'cl6', categoria: 'Mensalidade', conta: 'Banco do Brasil' },
      { id: 'l7', descricao: 'Mensalidade RainPDV — Delta Sistemas', tipo: 'receita', valor: 690, data: d(8), pago: false, cliente_id: 'cl4', categoria: 'Mensalidade', conta: 'Banco do Brasil' },
      { id: 'l8', descricao: 'Folha de pagamento', tipo: 'despesa', valor: 14200, data: d(-2), pago: true, cliente_id: null, categoria: 'Pessoal', conta: 'Banco do Brasil' },
      { id: 'l9', descricao: 'Aluguel do escritório', tipo: 'despesa', valor: 3200, data: d(4), pago: false, cliente_id: null, categoria: 'Escritório', conta: 'Bradesco' },
      { id: 'l10', descricao: 'Servidores e domínios', tipo: 'despesa', valor: 1850, data: d(-5), pago: true, cliente_id: null, categoria: 'Infraestrutura', conta: 'Itaú' },
      { id: 'l11', descricao: 'Internet empresarial', tipo: 'despesa', valor: 249.9, data: d(6), pago: false, cliente_id: null, categoria: 'Infraestrutura', conta: 'Itaú' },
      { id: 'l12', descricao: 'Contabilidade', tipo: 'despesa', valor: 980, data: d(9), pago: false, cliente_id: null, categoria: 'Serviço', conta: 'Bradesco' },
      { id: 'l13', descricao: 'Licenças RainERP — Zeta Indústria', tipo: 'receita', valor: 6400, data: d(-8), pago: true, cliente_id: 'cl6', categoria: 'Licença', conta: 'Itaú' },
      { id: 'l14', descricao: 'Projeto do Portal — 2ª parcela', tipo: 'receita', valor: 9000, data: d(12), pago: false, cliente_id: 'cl2', categoria: 'Serviço', conta: 'Itaú' },
      ...historico(),
    ],

    /* Histórico dos cinco meses anteriores — fechados e pagos —
       para a análise ter uma curva de verdade. */
    artigos: [
      { id: 'kb1', codigo: 'KB-001', titulo: 'Como fazer um backup completo do RainERP', categoria: 'Tecnologia', tipo: 'Procedimento', autor_id: 'c2', data: d(-20), visualizacoes: 128, fixado: true, conteudo: '1. Feche o RainERP em todas as estações.\n2. No servidor, abra o RainByte Backup.\n3. Escolha "Backup completo" e o destino (HD externo ou nuvem).\n4. Aguarde a conferência automática — ela avisa se algum arquivo falhou.\n5. Guarde o comprovante gerado junto com o backup.' },
      { id: 'kb2', codigo: 'KB-002', titulo: 'Padrão de atendimento ao cliente', categoria: 'Suporte', tipo: 'Política', autor_id: 'c8', data: d(-18), visualizacoes: 215, fixado: true, conteudo: 'Primeira resposta em até 15 minutos no horário comercial.\nChamado com prioridade alta é escalado ao N2 em 1 hora.\nNunca encerre sem confirmar com o cliente que resolveu.\nTom: próximo, claro e sem termos técnicos sem explicação.' },
      { id: 'kb3', codigo: 'KB-003', titulo: 'Aprovação de despesas', categoria: 'Processos', tipo: 'Procedimento', autor_id: 'c1', data: d(-15), visualizacoes: 86, fixado: false, conteudo: 'Até R$ 500: aprovação do gestor da área.\nDe R$ 500 a R$ 5.000: aprovação da diretoria.\nAcima de R$ 5.000: duas aprovações e três orçamentos.' },
      { id: 'kb4', codigo: 'KB-004', titulo: 'Configurar e-mail no RainERP', categoria: 'Produtos', tipo: 'Tutorial', autor_id: 'c3', data: d(-12), visualizacoes: 64, fixado: false, conteudo: 'Em Configurações → Comunicação, informe servidor, porta 587 e o usuário.\nMarque "usar TLS".\nClique em "Enviar e-mail de teste" antes de salvar.' },
      { id: 'kb5', codigo: 'KB-005', titulo: 'Rejeições mais comuns da NF-e', categoria: 'Fiscal', tipo: 'Dúvidas frequentes', autor_id: 'c4', data: d(-9), visualizacoes: 312, fixado: true, conteudo: '210 — inscrição estadual do destinatário inválida: confira o cadastro do cliente.\n539 — duplicidade: a nota já foi autorizada com outra chave.\n225 — falha no schema: atualize o RainERP para a versão mais recente.' },
      { id: 'kb6', codigo: 'KB-006', titulo: 'Instalar o RainPDV em um caixa novo', categoria: 'Produtos', tipo: 'Tutorial', autor_id: 'c7', data: d(-4), visualizacoes: 41, fixado: false, conteudo: 'Instale o RainPDV pelo instalador da versão atual.\nAponte o servidor no primeiro acesso.\nConfigure impressora, gaveta, TEF e balança em Periféricos.\nFaça uma venda de teste e cancele em seguida.' },
    ],

    notificacoes: [
      { id: 'n1', rota: 'tarefas/t4', titulo: 'Carlos comentou na sua tarefa', detalhe: '“Ajuste no cálculo de CSLL” — ele anexou a planilha de referência.', categoria: 'Sua tarefa', prioridade: 'normal', quando: 'há 20 minutos', lido: false },
      { id: 'n2', rota: 'contratos', titulo: 'Contrato do Mercado Sapucaí vence em 12 dias', detalhe: 'Vale renovar antes do fim da implantação.', categoria: 'Clientes', prioridade: 'atencao', quando: 'há 2 horas', lido: false },
      { id: 'n3', rota: 'receber/l5', titulo: 'Gamma Corp está com cobrança atrasada', detalhe: 'Consultoria de migração — R$ 4.850.', categoria: 'Financeiro', prioridade: 'atencao', quando: 'hoje cedo', lido: false },
      { id: 'n4', rota: 'tarefas/t14', titulo: 'Maria concluiu “Pesquisa de clientes mais rápida”', detalhe: 'A tarefa foi para Concluído.', categoria: 'Sua equipe', prioridade: 'normal', quando: 'ontem', lido: true },
      { id: 'n5', titulo: 'Backup concluído', detalhe: 'Todos os dados foram copiados sem falhas.', categoria: 'Sistema', prioridade: 'normal', quando: 'ontem', lido: true },
    ],
  };

  /* Vínculos que o RainByte guarda nas tarefas (sprint, pontos,
     release, datas do fluxo) e a escala de cada pessoa. */
  base.tarefas = base.tarefas.map((t) => ({ tags: [], ...t, ...(TAREFAS_EXTRA[t.id] || {}) }));
  base.colaboradores = base.colaboradores.map((c) => ({ ...c, escala: ESCALA_SEMENTE[c.id] || null }));
  base.notificacoes = base.notificacoes.map((n) => ({ rota: null, ...n }));
  base.chat_msgs = semearChat();
  base.chat_visto = [];
  return { ...base, ...criarSementeExtra() };
}

export function criarConfiguracoes() {
  return {
    ...PADROES_CONFIG,
    aparencia: {
      tema: 'system',
      destaque: { kind: 'default' },
      corEmpresa: null,
      layout: 'comfortable',
      movimento: 'completo',
    },
    empresa: {
      nome: 'RainByte Sistemas',
      documento: '12345678000190',
      email: 'contato@rainbyte.com.br',
      telefone: '35999990000',
      cidade: 'Pouso Alegre — MG',
    },
  };
}

/* Chat do time: algumas conversas recentes para a tela não
   nascer vazia. `em` é relativo a agora. */
function semearChat() {
  const agora = Date.now();
  const min = (m) => agora - m * 60000;
  const hora = (ms) => new Date(ms).toTimeString().slice(0, 5);
  const linhas = [
    ['geral', 'c2', 190, 'Bom dia, time! Hoje às 18h sobe a beta do RainERP 5.0 em homologação.'],
    ['geral', 'c7', 186, 'Suporte avisado. Vamos acompanhar os chamados depois do deploy.'],
    ['geral', 'c1', 180, 'Ótimo. Qualquer bloqueio, falem aqui.'],
    ['dep:Desenvolvimento', 'c4', 95, 'O ICMS ST de MG está com a base dupla no retorno da SEFAZ.'],
    ['dep:Desenvolvimento', 'c3', 92, 'Vi o mesmo no ambiente do cliente. Abro o PR com o ajuste até o almoço.'],
    ['dep:Suporte', 'c8', 70, 'Mercado Sapucaí pediu treinamento extra para o caixa 6.'],
    ['prj:pj3', 'c3', 40, 'Caixas 1 a 4 funcionando. TEF do 5 e 6 ainda pendente com a adquirente.'],
    ['prj:pj3', 'c3', 38, '@Thalles consegue falar com o comercial deles sobre a data de virada?'],
    ['dm:c1|c3', 'c3', 25, 'Thalles, consegue revisar o PR do cálculo de CSLL hoje?'],
    ['dm:c1|c2', 'c1', 60, 'Carlos, a pauta da revisão do portal está pronta?'],
    ['dm:c1|c2', 'c2', 15, 'Está sim, deixei nos documentos do projeto.'],
  ];
  return linhas.map(([canal, autor, m, texto], i) => ({ id: `cm${i + 1}`, canal, autor, texto, em: min(m), hora: hora(min(m)) }))
    .sort((a, b) => b.em - a.em);
}
