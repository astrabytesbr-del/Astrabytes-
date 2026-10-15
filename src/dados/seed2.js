/* =========================================================
   SEMENTE — DEMAIS COLEÇÕES DO RAINBYTE
   =========================================================
   Uma coleção por aba dos hubs do RainByte retrô (App.jsx →
   HUBS), com os mesmos conceitos e vínculos por id:

   comercial  leads · contratos
   financeiro faturas · assinaturas · despesas · orcamentos
   equipe     ausencias · reembolsos · onboardings · umaum ·
              feedbacks · kudos · checkins · escala (no colaborador)
   reuniões   decisoes
   projetos   sprints · releases · roadmap · horas · apps ·
              repos · pulls · pipelines · deploys
   conhec.    documentos · comunicados
   suporte    emails
   sistema    metas · cadastros · usuarios · papeis · modulos ·
              ajuda · auditoria (começa com histórico curto)
   ========================================================= */

import { dataRelativa as d } from './datas.js';

/** Turno padrão: seg–sex 08:00–17:00. */
const turno = (ini = '08:00', fim = '17:00', plantao = false, dias = [1, 2, 3, 4, 5]) => ({ ini, fim, plantao, dias });

export const ESCALA_SEMENTE = {
  c1: turno('08:00', '18:00'),
  c2: turno('08:00', '17:00'),
  c3: turno('09:00', '18:00'),
  c4: turno('09:00', '18:00'),
  c5: turno('08:30', '17:30'),
  c6: turno('08:00', '17:00'),
  c7: turno('07:00', '16:00', true, [1, 2, 3, 4, 5, 6]),
  c8: turno('10:00', '19:00', true),
};

/* Campos extras das tarefas (sprint, pontos, release, datas de fluxo). */
export const TAREFAS_EXTRA = {
  t1: { sprint_id: 'sp2', pontos: 5, release_id: 'rl2', tags: ['Melhoria'], criada_em: d(-6) },
  t2: { sprint_id: 'sp2', pontos: 8, release_id: 'rl2', tags: ['Relatório'], criada_em: d(-9) },
  t3: { sprint_id: null, pontos: 3, release_id: null, tags: ['Integração'], criada_em: d(-3) },
  t4: { sprint_id: 'sp2', pontos: 3, release_id: 'rl2', tags: ['Fiscal', 'Bug'], criada_em: d(-2) },
  t5: { sprint_id: 'sp2', pontos: 5, release_id: 'rl2', tags: ['Financeiro'], criada_em: d(-7) },
  t6: { sprint_id: 'sp2', pontos: 5, release_id: 'rl2', tags: ['Fiscal', 'Bug'], criada_em: d(-12), iniciada_em: d(-8) },
  t7: { sprint_id: 'sp2', pontos: 3, release_id: 'rl2', tags: ['Estoque'], criada_em: d(-10), iniciada_em: d(-4) },
  t8: { sprint_id: 'sp2', pontos: 5, release_id: 'rl2', tags: ['Sistema'], criada_em: d(-11), iniciada_em: d(-5) },
  t9: { sprint_id: null, pontos: 3, release_id: null, tags: ['PDV'], criada_em: d(-9), iniciada_em: d(-6) },
  t10: { sprint_id: 'sp2', pontos: 3, release_id: 'rl2', tags: ['Fiscal', 'Teste'], criada_em: d(-14), iniciada_em: d(-9) },
  t11: { sprint_id: null, pontos: 2, release_id: null, tags: ['Fiscal'], criada_em: d(-13), iniciada_em: d(-7) },
  t12: { sprint_id: null, pontos: 3, release_id: null, tags: ['Aprovação'], criada_em: d(-15), iniciada_em: d(-10) },
  t13: { sprint_id: null, pontos: 2, release_id: null, tags: ['Requisito'], criada_em: d(-12), iniciada_em: d(-8) },
  t14: { sprint_id: 'sp2', pontos: 3, release_id: 'rl2', tags: ['Melhoria'], criada_em: d(-16), iniciada_em: d(-10), concluida_em: d(-5) },
  t15: { sprint_id: 'sp1', pontos: 5, release_id: 'rl1', tags: ['PDV', 'Bug'], criada_em: d(-22), iniciada_em: d(-15), concluida_em: d(-6) },
  t16: { sprint_id: 'sp1', pontos: 3, release_id: 'rl1', tags: ['Estoque'], criada_em: d(-20), iniciada_em: d(-14), concluida_em: d(-8) },
  t17: { sprint_id: null, pontos: 5, release_id: null, tags: ['Migração'], criada_em: d(-80), iniciada_em: d(-70), concluida_em: d(-45) },
  t18: { sprint_id: null, pontos: 3, release_id: null, tags: ['Migração'], criada_em: d(-75), iniciada_em: d(-60), concluida_em: d(-42) },
};

export function criarSementeExtra() {
  return {
    /* ---------------- Comercial ---------------- */
    leads: [
      { id: 'ld1', empresa: 'Nova Era Varejo', contato: 'Marcelo Dias', etapa: 'qualificado', valor: 18000, responsavel_id: 'c8', origem: 'Indicação', atualizado: d(-2) },
      { id: 'ld2', empresa: 'TechFlow Soluções', contato: 'Renata Lopes', etapa: 'proposta', valor: 45000, responsavel_id: 'c1', origem: 'Site', atualizado: d(-1) },
      { id: 'ld3', empresa: 'Supermercados Bom Dia', contato: 'Carlos Nunes', etapa: 'negociacao', valor: 62000, responsavel_id: 'c1', origem: 'Feira', atualizado: d(0) },
      { id: 'ld4', empresa: 'Clínica Vida', contato: 'Dra. Helena', etapa: 'novo', valor: 9000, responsavel_id: 'c8', origem: 'WhatsApp', atualizado: d(-3) },
      { id: 'ld5', empresa: 'Auto Center Sul', contato: 'Roberto Alves', etapa: 'ganho', valor: 28000, responsavel_id: 'c8', origem: 'Indicação', atualizado: d(-10) },
      { id: 'ld6', empresa: 'Farmácia Central', contato: 'Lúcia Prado', etapa: 'novo', valor: 12000, responsavel_id: 'c1', origem: 'Site', atualizado: d(-1) },
      { id: 'ld7', empresa: 'Distribuidora Serra', contato: 'Otávio Reis', etapa: 'perdido', valor: 34000, responsavel_id: 'c1', origem: 'Feira', atualizado: d(-20), motivo: 'Preço acima do orçamento' },
    ],

    contratos: [
      { id: 'ct1', codigo: 'CTR-0001', cliente_id: 'cl1', tipo: 'Licença + suporte', inicio: d(-255), fim: d(110), valor_mensal: 1890, status: 'vigente', responsavel_id: 'c1' },
      { id: 'ct2', codigo: 'CTR-0002', cliente_id: 'cl3', tipo: 'Licença + suporte', inicio: d(-344), fim: d(21), valor_mensal: 1490, status: 'vigente', responsavel_id: 'c1' },
      { id: 'ct3', codigo: 'CTR-0003', cliente_id: 'cl2', tipo: 'Licença + suporte', inicio: d(-175), fim: d(190), valor_mensal: 2490, status: 'vigente', responsavel_id: 'c8' },
      { id: 'ct4', codigo: 'CTR-0004', cliente_id: 'cl8', tipo: 'Implantação', inicio: d(-20), fim: d(12), valor_mensal: 0, valor_total: 7500, status: 'vigente', responsavel_id: 'c1' },
      { id: 'ct5', codigo: 'CTR-0005', cliente_id: 'cl9', tipo: 'Licença', inicio: d(-500), fim: d(-135), valor_mensal: 390, status: 'encerrado', responsavel_id: 'c8' },
    ],

    /* ---------------- Financeiro ---------------- */
    faturas: [
      { id: 'fa1', codigo: 'NFS-1042', cliente_id: 'cl1', emissao: d(-6), vencimento: d(-6), valor: 1890, status: 'paga', tipo: 'NFS-e', itens: 'Mensalidade RainERP' },
      { id: 'fa2', codigo: 'NFS-1043', cliente_id: 'cl2', emissao: d(-5), vencimento: d(-4), valor: 2490, status: 'paga', tipo: 'NFS-e', itens: 'Mensalidade RainERP' },
      { id: 'fa3', codigo: 'NFS-1044', cliente_id: 'cl3', emissao: d(-17), vencimento: d(-2), valor: 4850, status: 'emitida', tipo: 'NFS-e', itens: 'Consultoria de migração' },
      { id: 'fa4', codigo: 'NFS-1045', cliente_id: 'cl8', emissao: d(-1), vencimento: d(5), valor: 7500, status: 'emitida', tipo: 'NFS-e', itens: 'Implantação RainPDV — 6 caixas' },
      { id: 'fa5', codigo: 'NFS-1046', cliente_id: 'cl5', emissao: d(0), vencimento: d(3), valor: 390, status: 'rascunho', tipo: 'Boleto', itens: 'Mensalidade RainPDV' },
    ],

    assinaturas: [
      { id: 'as1', cliente_id: 'cl1', plano: 'RainERP Profissional', valor: 1890, inicio: d(-255), proxima: d(24), status: 'ativa' },
      { id: 'as2', cliente_id: 'cl2', plano: 'RainERP Empresarial', valor: 2490, inicio: d(-175), proxima: d(26), status: 'ativa' },
      { id: 'as3', cliente_id: 'cl3', plano: 'RainERP Profissional', valor: 1490, inicio: d(-344), proxima: d(18), status: 'ativa' },
      { id: 'as4', cliente_id: 'cl4', plano: 'RainPDV 3 caixas', valor: 690, inicio: d(-120), proxima: d(8), status: 'ativa' },
      { id: 'as5', cliente_id: 'cl5', plano: 'RainPDV 1 caixa', valor: 390, inicio: d(-60), proxima: d(3), status: 'ativa' },
      { id: 'as6', cliente_id: 'cl6', plano: 'RainERP Profissional', valor: 2190, inicio: d(-90), proxima: d(10), status: 'ativa' },
      { id: 'as7', cliente_id: 'cl9', plano: 'RainPDV 1 caixa', valor: 390, inicio: d(-500), proxima: null, status: 'cancelada' },
    ],

    despesas: [
      { id: 'dp1', descricao: 'Licenças do Figma (anual)', categoria: 'Software', valor: 2400, data: d(-3), status: 'pendente', solicitante_id: 'c5' },
      { id: 'dp2', descricao: 'Viagem para implantação em Santa Rita', categoria: 'Viagem', valor: 380, data: d(-1), status: 'aprovada', solicitante_id: 'c1' },
      { id: 'dp3', descricao: 'Monitor extra para o suporte', categoria: 'Equipamento', valor: 1150, data: d(-5), status: 'pendente', solicitante_id: 'c7' },
      { id: 'dp4', descricao: 'Coffee break do planejamento', categoria: 'Escritório', valor: 160, data: d(-8), status: 'aprovada', solicitante_id: 'c1' },
      { id: 'dp5', descricao: 'Curso de testes automatizados', categoria: 'Treinamento', valor: 890, data: d(-12), status: 'reprovada', solicitante_id: 'c6', motivo: 'Fica para o próximo trimestre' },
    ],

    orcamentos: [
      { id: 'or1', categoria: 'Pessoal', tipo: 'despesa', previsto: 15000 },
      { id: 'or2', categoria: 'Escritório', tipo: 'despesa', previsto: 3500 },
      { id: 'or3', categoria: 'Infraestrutura', tipo: 'despesa', previsto: 1900 },
      { id: 'or4', categoria: 'Serviço', tipo: 'despesa', previsto: 1500 },
      { id: 'or5', categoria: 'Marketing', tipo: 'despesa', previsto: 1200 },
      { id: 'or6', categoria: 'Mensalidade', tipo: 'receita', previsto: 22000 },
      { id: 'or7', categoria: 'Serviço', tipo: 'receita', previsto: 15000 },
      { id: 'or8', categoria: 'Licença', tipo: 'receita', previsto: 5000 },
    ],

    /* ---------------- Equipe ---------------- */
    ausencias: [
      { id: 'au1', colaborador_id: 'c8', tipo: 'Férias', inicio: d(20), fim: d(34), status: 'aprovada', motivo: 'Férias programadas' },
      { id: 'au2', colaborador_id: 'c6', tipo: 'Atestado', inicio: d(-1), fim: d(0), status: 'aprovada', motivo: 'Consulta médica' },
      { id: 'au3', colaborador_id: 'c4', tipo: 'Folga', inicio: d(3), fim: d(3), status: 'pendente', motivo: 'Banco de horas' },
      { id: 'au4', colaborador_id: 'c5', tipo: 'Férias', inicio: d(45), fim: d(59), status: 'pendente', motivo: 'Viagem em família' },
    ],

    reembolsos: [
      { id: 'rb1', colaborador_id: 'c2', descricao: 'Internet do home office', categoria: 'Internet', valor: 120, data: d(-4), status: 'pendente' },
      { id: 'rb2', colaborador_id: 'c3', descricao: 'Cadeira ergonômica', categoria: 'Equipamento', valor: 450, data: d(-9), status: 'aprovado' },
      { id: 'rb3', colaborador_id: 'c5', descricao: 'Uber para visita ao cliente', categoria: 'Viagem', valor: 86.5, data: d(-2), status: 'pendente' },
      { id: 'rb4', colaborador_id: 'c7', descricao: 'Plano de internet duplicado', categoria: 'Internet', valor: 99.9, data: d(-15), status: 'reprovado', motivo: 'Já reembolsado no mês' },
      { id: 'rb5', colaborador_id: 'c4', descricao: 'Almoço com cliente Gamma', categoria: 'Alimentação', valor: 142, data: d(-20), status: 'pago' },
    ],

    onboardings: [
      {
        id: 'ob1', pessoa: 'Bruno Almeida', tipo: 'entrada', inicio: d(-3), responsavel_id: 'c2', cargo: 'Desenvolvedor Júnior',
        checklist: [
          { item: 'Enviar notebook', ok: true }, { item: 'Criar e-mail e acessos', ok: true },
          { item: 'Apresentar o time', ok: false }, { item: 'Definir padrinho', ok: false }, { item: 'Treinamento do RainERP', ok: false },
        ],
      },
      {
        id: 'ob2', pessoa: 'Rafael Souza', tipo: 'saida', inicio: d(-1), responsavel_id: 'c1', cargo: 'Suporte N1',
        checklist: [
          { item: 'Revogar acessos', ok: true }, { item: 'Recolher equipamento', ok: false }, { item: 'Conversa de desligamento', ok: false },
        ],
      },
    ],

    umaum: [
      { id: 'um1', gestor_id: 'c2', colaborador_id: 'c3', data: d(-15), status: 'feita', notas: 'Boa evolução no ERP. Quer assumir liderança técnica do módulo fiscal.' },
      { id: 'um2', gestor_id: 'c2', colaborador_id: 'c4', data: d(1), status: 'agendada', notas: '' },
      { id: 'um3', gestor_id: 'c1', colaborador_id: 'c7', data: d(4), status: 'agendada', notas: '' },
    ],

    feedbacks: [
      { id: 'fb1', de_id: 'c2', para_id: 'c3', ciclo: 'T3 2026', nota: 5, texto: 'Entrega excelente e ótima colaboração com o suporte.', data: d(-15) },
      { id: 'fb2', de_id: 'c1', para_id: 'c5', ciclo: 'T3 2026', nota: 4, texto: 'Design muito bom; vale combinar prazos antes.', data: d(-18) },
    ],

    kudos: [
      { id: 'kd1', de_id: 'c7', para_id: 'c8', mensagem: 'Salvou o atendimento da Delta no fim de semana!', data: d(-1) },
      { id: 'kd2', de_id: 'c4', para_id: 'c2', mensagem: 'Mentoria incrível no review de código.', data: d(-2) },
      { id: 'kd3', de_id: 'c5', para_id: 'c6', mensagem: 'Pegou um bug crítico antes do deploy.', data: d(-4) },
    ],

    checkins: [
      { id: 'ck1', colaborador_id: 'c2', data: d(0), humor: 'bem', fiz: 'Revisei o backup incremental', vou_fazer: 'Fechar o PR do backup', bloqueio: '' },
      { id: 'ck2', colaborador_id: 'c3', data: d(0), humor: 'ok', fiz: 'Cadastro de produtos 80%', vou_fazer: 'Terminar validações', bloqueio: 'Aguardando layout final' },
      { id: 'ck3', colaborador_id: 'c5', data: d(-1), humor: 'bem', fiz: 'Protótipo do portal', vou_fazer: 'Ajustar feedbacks', bloqueio: '' },
    ],

    /* ---------------- Reuniões ---------------- */
    decisoes: [
      { id: 'dc1', titulo: 'Adotar Supabase como backend', reuniao_id: 'r4', responsavel_id: 'c1', data: d(-30), status: 'aprovada', descricao: 'Auth + Postgres + RLS para o Command Center.' },
      { id: 'dc2', titulo: 'Congelar escopo do RainERP 5.0', reuniao_id: 'r1', responsavel_id: 'c2', data: d(-5), status: 'aprovada', descricao: 'Só entram itens fiscais e de produtividade.' },
      { id: 'dc3', titulo: 'Terceirizar o design do Portal', reuniao_id: 'r3', responsavel_id: 'c5', data: d(-3), status: 'em-analise', descricao: 'Avaliar dois fornecedores até o fim do mês.' },
    ],

    /* ---------------- Metas e OKRs ---------------- */
    metas: [
      {
        id: 'mt1', objetivo: 'Responder clientes mais rápido', ciclo: 'T4 2026', responsavel_id: 'c7', area: 'Suporte',
        krs: [{ texto: 'Primeira resposta em até 15 min', atual: 70, alvo: 100 }, { texto: 'Satisfação acima de 90%', atual: 82, alvo: 90 }, { texto: 'Nenhum chamado estourando o prazo', atual: 60, alvo: 100 }],
      },
      {
        id: 'mt2', objetivo: 'Lançar o Portal do Cliente', ciclo: 'T4 2026', responsavel_id: 'c5', area: 'Produto',
        krs: [{ texto: 'Versão de teste no ar', atual: 50, alvo: 100 }, { texto: '10 clientes piloto usando', atual: 2, alvo: 10 }],
      },
      {
        id: 'mt3', objetivo: 'Crescer a receita recorrente', ciclo: 'T4 2026', responsavel_id: 'c1', area: 'Comercial',
        krs: [{ texto: 'Receita recorrente de R$ 12 mil', atual: 9540, alvo: 12000 }, { texto: '5 clientes novos', atual: 1, alvo: 5 }],
      },
    ],

    /* ---------------- Projetos: cadência e entrega ---------------- */
    sprints: [
      { id: 'sp1', nome: 'Sprint 13 — Estabilidade', projeto_id: 'pj1', inicio: d(-24), fim: d(-11), status: 'concluida', objetivo: 'Correções críticas do PDV e do estoque' },
      { id: 'sp2', nome: 'Sprint 14 — Produtividade', projeto_id: 'pj1', inicio: d(-10), fim: d(3), status: 'andamento', objetivo: 'Fechar os itens fiscais e de produtividade do 5.0', release_id: 'rl2' },
      { id: 'sp3', nome: 'Sprint 15 — Integrações', projeto_id: 'pj2', inicio: d(4), fim: d(17), status: 'planejada', objetivo: 'Correios e API pública', release_id: 'rl3' },
    ],

    releases: [
      { id: 'rl1', versao: 'v4.9.2', nome: 'Estabilidade do PDV', status: 'lancada', data: d(-9), ambiente: 'Produção', notas: 'Correções de arredondamento e filtros do estoque.' },
      { id: 'rl2', versao: 'v5.0.0', nome: 'RainERP 5.0', status: 'desenvolvimento', data: d(30), ambiente: 'Homologação', notas: 'Módulo fiscal reescrito e conciliação bancária.' },
      { id: 'rl3', versao: 'v5.1.0', nome: 'Integrações', status: 'planejada', data: d(75), ambiente: '—', notas: 'Correios, API pública e WhatsApp.' },
    ],

    roadmap: [
      { id: 'rm1', tipo: 'recurso', titulo: 'Painel personalizável', release_id: 'rl2', impacto: 'alto', esforco: 'medio', moscow: 'must', status: 'em-andamento', sev: 'alta' },
      { id: 'rm2', tipo: 'recurso', titulo: 'Conciliação bancária', release_id: 'rl2', impacto: 'alto', esforco: 'alto', moscow: 'must', status: 'em-andamento', sev: 'media' },
      { id: 'rm3', tipo: 'recurso', titulo: 'Integração com WhatsApp', release_id: 'rl3', impacto: 'alto', esforco: 'medio', moscow: 'should', status: 'planejado', sev: 'alta' },
      { id: 'rm4', tipo: 'recurso', titulo: 'API pública', release_id: 'rl3', impacto: 'medio', esforco: 'alto', moscow: 'should', status: 'planejado', sev: 'media' },
      { id: 'rm5', tipo: 'recurso', titulo: 'App para o cliente', release_id: null, impacto: 'medio', esforco: 'alto', moscow: 'could', status: 'ideia', sev: 'media' },
      { id: 'rm6', tipo: 'bug', titulo: 'Erro ao emitir NF-e com ST', release_id: 'rl2', impacto: 'alto', esforco: 'baixo', moscow: 'must', status: 'em-andamento', sev: 'critica' },
      { id: 'rm7', tipo: 'bug', titulo: 'Estoque negativo na transferência', release_id: 'rl1', impacto: 'alto', esforco: 'baixo', moscow: 'must', status: 'entregue', sev: 'critica' },
      { id: 'rm8', tipo: 'modulo', titulo: 'Módulo de produção', release_id: null, impacto: 'alto', esforco: 'alto', moscow: 'could', status: 'ideia', sev: 'alta' },
      { id: 'rm9', tipo: 'modulo', titulo: 'Inteligência de negócio (BI)', release_id: null, impacto: 'medio', esforco: 'alto', moscow: 'wont', status: 'ideia', sev: 'media' },
    ],

    backlog: [
      { id: 'bk1', codigo: 'BKL-0001', titulo: 'Exportar relatórios em PDF', tipo: 'feature', descricao: 'Pedido recorrente dos clientes do ERP.', impacto: 4, esforco: 2, moscow: 'must', status: 'novo', cliente_id: 'cl2', origem_tipo: null, origem_id: null, criado_em: d(-6) },
      { id: 'bk2', codigo: 'BKL-0002', titulo: 'Atalhos de teclado no PDV', tipo: 'melhoria', descricao: '', impacto: 3, esforco: 1, moscow: 'should', status: 'priorizado', cliente_id: 'cl8', origem_tipo: null, origem_id: null, criado_em: d(-4) },
      { id: 'bk3', codigo: 'BKL-0003', titulo: 'Trocar biblioteca de PDF antiga', tipo: 'debt', descricao: '', impacto: 2, esforco: 3, moscow: 'could', status: 'novo', cliente_id: null, origem_tipo: null, origem_id: null, criado_em: d(-2) },
    ],
    modelos_projeto: [
      { id: 'mp1', nome: 'Implantação de ERP', tarefas: 'Levantamento de requisitos\nConfiguração inicial\nMigração de dados\nTreinamento\nGo-live' },
      { id: 'mp2', nome: 'Desenvolvimento de app', tarefas: 'Protótipo\nBackend\nFrontend\nTestes\nPublicação' },
      { id: 'mp3', nome: 'Projeto de integração', tarefas: 'Mapear APIs\nImplementar conector\nHomologação\nDeploy' },
      { id: 'mp4', nome: 'Portal / site', tarefas: 'UX/UI\nMaquetação\nImplementação\nConteúdo\nLançamento' },
    ],

    horas: [
      { id: 'hr1', colaborador_id: 'c4', projeto_id: 'pj2', tarefa_id: 't6', data: d(-1), horas: 3.5, descricao: 'ICMS ST em MG', faturavel: true, faturada: false },
      { id: 'hr2', colaborador_id: 'c3', projeto_id: 'pj1', tarefa_id: 't7', data: d(-1), horas: 2, descricao: 'Tela de produtos', faturavel: false, faturada: false },
      { id: 'hr3', colaborador_id: 'c1', projeto_id: 'pj3', tarefa_id: 't9', data: d(-2), horas: 6, descricao: 'TEF nos caixas', faturavel: true, faturada: false },
      { id: 'hr4', colaborador_id: 'c5', projeto_id: 'pj4', tarefa_id: 't12', data: d(-3), horas: 5, descricao: 'Layout do portal', faturavel: true, faturada: false },
      { id: 'hr5', colaborador_id: 'c4', projeto_id: 'pj5', tarefa_id: 't17', data: d(-45), horas: 18, descricao: 'Migração do legado', faturavel: true, faturada: true },
    ],

    apps: [
      {
        id: 'ap1', nome: 'OrcaOne', tipo: 'SaaS web', status: 'producao', projeto_id: null,
        stack: 'React · Vite · TypeScript · Supabase · Stripe · Sentry', repo: 'orcaonebr-hub/orcaone', ci: 'GitHub Actions',
        descricao: 'Orçamentos e precificação para prestadores de serviço.',
        saas: { mrr: 8740, ativos: 412, assinantes: 147, churn: 3.2, serie: [5210, 5980, 6540, 7110, 7820, 8740] },
      },
      { id: 'ap2', nome: 'RainERP', tipo: 'Desktop', status: 'producao', projeto_id: 'pj1', stack: 'Delphi · Firebird · ACBr', repo: 'rainbyte/erp', ci: 'GitHub Actions', descricao: 'ERP com fiscal, financeiro e estoque.' },
      { id: 'ap3', nome: 'RainPDV', tipo: 'Desktop', status: 'producao', projeto_id: 'pj3', stack: 'Delphi · SQLite · TEF', repo: 'rainbyte/pdv', ci: 'GitHub Actions', descricao: 'Frente de caixa com TEF e balança.' },
    ],

    repos: [
      { id: 'rp1', nome: 'orcaone', provedor: 'GitHub', linguagem: 'TypeScript', branch: 'main', url: 'github.com/orcaonebr-hub/orcaone', atualizado: 'hoje 13:40' },
      { id: 'rp2', nome: 'rainbyte-erp', provedor: 'GitHub', linguagem: 'Delphi', branch: 'main', url: 'github.com/rainbyte/erp', atualizado: 'hoje 09:12' },
      { id: 'rp3', nome: 'command-center', provedor: 'GitHub', linguagem: 'React', branch: 'main', url: 'github.com/rainbyte/command-center', atualizado: 'hoje 11:40' },
    ],
    pulls: [
      { id: 'pr1', codigo: 'PR-142', titulo: 'Manifestação de NF-e', repo_id: 'rp2', autor_id: 'c4', status: 'revisao', branch: 'feature/nfe', tarefa_id: 't6', atualizado: 'hoje 10:20' },
      { id: 'pr2', codigo: 'PR-141', titulo: 'Arredondamento no PDV', repo_id: 'rp2', autor_id: 'c2', status: 'mergeado', branch: 'fix/pdv-round', tarefa_id: 't15', atualizado: 'há 6 dias' },
      { id: 'pr3', codigo: 'PR-088', titulo: 'Atualizar dependências', repo_id: 'rp3', autor_id: 'c3', status: 'aberto', branch: 'chore/deps', tarefa_id: null, atualizado: 'hoje 08:05' },
    ],
    pipelines: [
      { id: 'pl1', codigo: '#981', repo_id: 'rp2', branch: 'main', status: 'sucesso', duracao: '4 min 12 s', quando: 'hoje 09:15' },
      { id: 'pl2', codigo: '#980', repo_id: 'rp3', branch: 'feature/nfe', status: 'falhou', etapa: 'testes', duracao: '2 min 48 s', quando: 'hoje 08:50' },
      { id: 'pl3', codigo: '#979', repo_id: 'rp1', branch: 'main', status: 'rodando', duracao: '1 min', quando: 'agora' },
    ],
    deploys: [
      { id: 'dy1', ambiente: 'Produção', versao: 'v4.9.2', repo_id: 'rp2', por_id: 'c2', quando: d(-9), status: 'ativo' },
      { id: 'dy2', ambiente: 'Homologação', versao: 'v5.0.0-rc1', repo_id: 'rp2', por_id: 'c4', quando: d(-1), status: 'ativo' },
      { id: 'dy3', ambiente: 'Produção', versao: 'v2.14.0', repo_id: 'rp1', por_id: 'c1', quando: d(-2), status: 'ativo' },
    ],

    /* ---------------- Conhecimento ---------------- */
    documentos: [
      { id: 'do1', nome: 'Contrato padrão de licença.pdf', tipo: 'PDF', tamanho: 284, autor_id: 'c1', data: d(-30), compartilhado: true, pasta: 'Jurídico' },
      { id: 'do2', nome: 'Manual de implantação RainPDV.pdf', tipo: 'PDF', tamanho: 1840, autor_id: 'c7', data: d(-12), compartilhado: true, pasta: 'Suporte' },
      { id: 'do3', nome: 'Planilha de custos do trimestre.xlsx', tipo: 'Planilha', tamanho: 96, autor_id: 'c1', data: d(-4), compartilhado: false, pasta: 'Financeiro' },
      { id: 'do4', nome: 'Protótipo do portal.fig', tipo: 'Design', tamanho: 5120, autor_id: 'c5', data: d(-2), compartilhado: true, pasta: 'Produto' },
    ],

    comunicados: [
      { id: 'cm1', titulo: 'Novo modelo híbrido', corpo: 'A partir do mês que vem, dois dias presenciais por semana, à escolha de cada área.', categoria: 'Pessoas', autor_id: 'c1', data: d(-6), fixado: true, lido_por: ['c2', 'c3'] },
      { id: 'cm2', titulo: 'Deploy do RainERP 5.0 em homologação', corpo: 'A versão de teste entra sexta às 20h. Código congelado na quinta.', categoria: 'Tecnologia', autor_id: 'c2', data: d(-2), fixado: false, lido_por: ['c1'] },
      { id: 'cm3', titulo: 'Confraternização do mês', corpo: 'Sexta às 18h, no escritório. Quem estiver remoto, o link vai na agenda.', categoria: 'Geral', autor_id: 'c8', data: d(-1), fixado: false, lido_por: [] },
    ],

    /* ---------------- Suporte: caixa de e-mail ---------------- */
    ligacoes: [],

    emails: [
      { id: 'em1', pasta: 'entrada', de: 'juliana@betatech.com.br', de_nome: 'Juliana Mendes', assunto: 'Erro no relatório de fluxo de caixa', corpo: 'Olá, ao escolher o trimestre o relatório mostra uma mensagem de erro. Podem verificar?\n\nJuliana', data: d(0), hora: '07:40', lido: true, respondido: true, chamado_id: 'ch2' },
      { id: 'em2', pasta: 'entrada', de: 'carlos@alphasolutions.com.br', de_nome: 'Carlos Alberto', assunto: 'Segunda via do boleto', corpo: 'Bom dia! Podem me enviar a segunda via do boleto de setembro?\n\nObrigado.', data: d(-1), hora: '16:40', lido: true, respondido: true, chamado_id: 'ch3' },
      { id: 'em3', pasta: 'entrada', de: 'patricia@zetaindustria.com.br', de_nome: 'Patrícia Lima', assunto: 'Treinamento de novos usuários', corpo: 'Teremos três pessoas novas no financeiro. Vocês fazem um treinamento remoto?', data: d(0), hora: '09:22', lido: false, respondido: false, chamado_id: null },
      { id: 'em4', pasta: 'entrada', de: 'ricardo@gammacorp.com.br', de_nome: 'Ricardo Oliveira', assunto: 'Renovação do contrato', corpo: 'Nosso contrato vence em breve. Gostaria de conversar sobre a renovação com o novo plano.', data: d(0), hora: '10:05', lido: false, respondido: false, chamado_id: null },
      { id: 'em5', pasta: 'spam', de: 'ofertas@promo-xyz.com', de_nome: 'Promo XYZ', assunto: 'Você ganhou um prêmio!!!', corpo: 'Clique aqui para resgatar.', data: d(-1), hora: '03:12', lido: false, respondido: false, chamado_id: null },
      { id: 'em6', pasta: 'enviados', de: 'suporte@rainbyte.com.br', de_nome: 'Você', para: 'carlos@alphasolutions.com.br', assunto: 'Re: Segunda via do boleto', corpo: 'Carlos, segue a segunda via em anexo. Também está no Portal, em Faturas.', data: d(-1), hora: '16:51', lido: true, respondido: false, chamado_id: 'ch3' },
    ],

    /* ---------------- Sistema ---------------- */
    cadastros: [
      ...['Diretoria', 'Desenvolvimento', 'Design', 'Qualidade', 'Suporte', 'Comercial', 'Financeiro', 'Projetos', 'Administrativo', 'Infraestrutura'].map((nome, i) => ({ id: `cd-dep${i}`, tipo: 'departamento', nome })),
      ...['Diretor', 'Tech Lead', 'Desenvolvedor', 'UX Designer', 'Qualidade', 'Suporte N2', 'Sucesso do cliente',
        'Suporte N1', 'Desenvolvedora Full Stack', 'Desenvolvedor Júnior', 'Desenvolvedor Backend',
        'Full Stack Dev', 'Backend Dev', 'Frontend Dev', 'QA Engineer', 'CS Specialist', 'Analista de Sistemas', 'DevOps', 'Product Owner', 'Analista Financeiro',
      ].map((nome, i) => ({ id: `cd-car${i}`, tipo: 'cargo', nome })),
      ...['Júnior', 'Pleno', 'Sênior'].map((nome, i) => ({ id: `cd-niv${i}`, tipo: 'nivel', nome })),
      ...['{saudacao}, {cliente}! Como posso ajudar?', 'Um momento, já verifico para você.', 'Poderia me mandar mais detalhes, por favor?', 'Posso ajudar em algo mais?', 'Obrigado pelo contato! Vou encerrar este atendimento.'].map((nome, i) => ({ id: `cd-rp${i}`, tipo: 'resposta_pronta', nome })),
      ...['Fiscal', 'PDV', 'TEF', 'Estoque', 'Financeiro', 'Relatório', 'Infraestrutura', 'Cadastro', 'Suporte', 'Contábil'].map((nome, i) => ({ id: `cd-cat${i}`, tipo: 'categoria_chamado', nome })),
      ...[
        ['Mensalidade', 'receita'], ['Serviço', ''], ['Licença', 'receita'], ['Pessoal', 'despesa'], ['Escritório', 'despesa'],
        ['Infraestrutura', 'despesa'], ['Marketing', 'despesa'], ['Impostos', 'despesa'],
        ['Receitas de serviços', 'receita'], ['Vendas de produtos', 'receita'], ['Despesas operacionais', 'despesa'], ['Despesas fixas', 'despesa'],
      ].map(([nome, ftipo], i) => ({ id: `cd-fin${i}`, tipo: 'categoria_financeira', nome, ftipo })),
      ...['Banco do Brasil', 'Itaú', 'Bradesco', 'Caixa'].map((nome, i) => ({ id: `cd-cta${i}`, tipo: 'conta', nome, saldo: 0 })),
      ...['Pix', 'Boleto', 'Cartão de crédito', 'Transferência', 'Cartão de débito', 'Dinheiro', 'Débito automático'].map((nome, i) => ({ id: `cd-pag${i}`, tipo: 'forma_pagamento', nome })),
      ...['Imobiliária Centro', 'CloudProvider', 'Telecom', 'Contabilidade Silva', 'Equipe (folha)', 'Energia elétrica', 'Software e licenças'].map((nome, i) => ({ id: `cd-for${i}`, tipo: 'fornecedor', nome })),
      ...['RainERP', 'RainPDV', 'RainByte Bridge', 'OrcaOne', 'RainByte Fiscal'].map((nome, i) => ({ id: `cd-sis${i}`, tipo: 'sistema', nome })),
      ...['WhatsApp', 'E-mail', 'Portal', 'Telefone'].map((nome, i) => ({ id: `cd-can${i}`, tipo: 'canal', nome })),
      ...[
        ['Bug', 'coral'], ['Melhoria', 'green'], ['Fiscal', 'purple'], ['Teste', 'blue'], ['Integração', 'blue'], ['Relatório', 'teal'],
        ['Estoque', 'gold'], ['Financeiro', 'green'], ['PDV', 'orange'], ['Migração', 'gray'], ['Aprovação', 'gold'],
      ].map(([nome, cor], i) => ({ id: `cd-tag${i}`, tipo: 'tag', nome, cor })),
      ...['Site', 'Indicação', 'WhatsApp', 'Feira', 'Outro'].map((nome, i) => ({ id: `cd-ori${i}`, tipo: 'origem_lead', nome })),
    ],

    papeis: [
      { id: 'pa1', nome: 'Administrador', codigo: 'ADMIN', descricao: 'Acesso total', permissoes: ['*'] },
      { id: 'pa2', nome: 'Gestor', codigo: 'GESTOR', descricao: 'Projetos, equipe e roadmap', permissoes: ['projeto:criar', 'projeto:editar', 'tarefa:mover', 'tarefa:atribuir', 'reuniao:criar', 'relatorio:exportar', 'ausencia:aprovar', 'reembolso:aprovar', 'whatsapp:conectar', 'whatsapp:desconectar', 'atendimento:ver_todos', 'cadastro:criar', 'cliente:criar', 'colaborador:criar'] },
      { id: 'pa3', nome: 'Colaborador', codigo: 'COLABORADOR', descricao: 'Atua nas próprias tarefas', permissoes: ['tarefa:mover', 'reuniao:criar'] },
      { id: 'pa4', nome: 'Suporte', codigo: 'SUPORTE', descricao: 'Atendimento e conhecimento', permissoes: ['chamado:atender', 'chamado:fechar', 'reuniao:criar', 'whatsapp:conectar', 'atendimento:enviar', 'cliente:criar'] },
      { id: 'pa5', nome: 'Financeiro', codigo: 'FINANCEIRO', descricao: 'Módulo financeiro', permissoes: ['financeiro:lancar', 'financeiro:aprovar', 'relatorio:exportar', 'cadastro:criar', 'cliente:criar'] },
      { id: 'pa6', nome: 'Visualizador', codigo: 'VISUALIZADOR', descricao: 'Só consulta, não altera nada', permissoes: [] },
    ],

    usuarios: [
      { id: 'us1', nome: 'Thalles Soares', email: 'thalles@rainbyte.com.br', papel_id: 'pa1', colaborador_id: 'c1', ativo: true, ultimo_acesso: 'agora' },
      { id: 'us2', nome: 'Carlos Andrade', email: 'carlos@rainbyte.com.br', papel_id: 'pa2', colaborador_id: 'c2', ativo: true, ultimo_acesso: 'hoje 08:32' },
      { id: 'us3', nome: 'Maria Santos', email: 'maria@rainbyte.com.br', papel_id: 'pa3', colaborador_id: 'c3', ativo: true, ultimo_acesso: 'hoje 09:01' },
      { id: 'us4', nome: 'Lucas Ferreira', email: 'lucas@rainbyte.com.br', papel_id: 'pa4', colaborador_id: 'c7', ativo: true, ultimo_acesso: 'hoje 07:58' },
      { id: 'us5', nome: 'Amanda Ribeiro', email: 'amanda@rainbyte.com.br', papel_id: 'pa4', colaborador_id: 'c8', ativo: true, ultimo_acesso: 'ontem' },
    ],

    modulos: [
      { id: 'mo1', nome: 'Command Center', descricao: 'Este aplicativo', ativo: true, fixo: true },
      { id: 'mo2', nome: 'RainERP', descricao: 'ERP fiscal, financeiro e estoque', ativo: true },
      { id: 'mo3', nome: 'RainPDV', descricao: 'Frente de caixa', ativo: true },
      { id: 'mo4', nome: 'RainByte Bridge', descricao: 'Integrações e APIs', ativo: false },
      { id: 'mo5', nome: 'RainByte Backup', descricao: 'Cópia de segurança na nuvem', ativo: true },
      { id: 'mo6', nome: 'BI', descricao: 'Painéis de negócio', ativo: false },
    ],

    ajuda: [
      { id: 'aj1', area: 'Começando', pergunta: 'Como eu me localizo?', resposta: 'O Início mostra os canais. Cada canal abre uma tela ou uma casa (um grupo de telas do mesmo assunto). O botão da esquerda do rodapé sempre volta um nível.' },
      { id: 'aj2', area: 'Começando', pergunta: 'Quais atalhos de teclado existem?', resposta: 'Tab percorre os controles, Enter abre, Esc volta um nível e as setas trocam a página de canais no Início.' },
      { id: 'aj3', area: 'Tarefas', pergunta: 'Como movo uma tarefa?', resposta: 'Arraste o card para outra coluna, ou abra o card e escolha a etapa. O progresso do projeto se recalcula sozinho.' },
      { id: 'aj4', area: 'Tarefas', pergunta: 'Por que não consigo digitar o progresso do projeto?', resposta: 'Porque ele é calculado pelas tarefas concluídas no quadro. Assim o número nunca fica desatualizado.' },
      { id: 'aj5', area: 'Atendimento', pergunta: 'Como transformo um chamado em tarefa?', resposta: 'Abra a conversa e use "Virar tarefa". A tarefa entra em A fazer, ligada ao chamado.' },
      { id: 'aj6', area: 'Financeiro', pergunta: 'Como funciona a aprovação de despesas?', resposta: 'Despesa nova entra como pendente. Quem aprova vê o botão Aprovar. Aprovada, ela vira uma conta a pagar automaticamente.' },
      { id: 'aj7', area: 'Financeiro', pergunta: 'O que acontece quando uma fatura é paga?', resposta: 'Ela vira uma entrada no caixa (lançamento recebido) na hora.' },
      { id: 'aj8', area: 'Comercial', pergunta: 'O que acontece quando ganho uma oportunidade?', resposta: 'A empresa entra sozinha no cadastro de clientes, como ativa.' },
      { id: 'aj9', area: 'Dados', pergunta: 'Onde meus dados ficam?', resposta: 'Com conta, no Supabase da RainByte, sincronizados entre todos. Sem conta, só neste navegador. Veja em Configurações → Dados e backup.' },
    ],

    auditoria: [
      { id: 'lg1', em: new Date(Date.now() - 36e5).toISOString(), quem: 'Carlos Andrade', categoria: 'dados', acao: 'editou', colecao: 'tarefas', texto: 'moveu a tarefa RB-1055 para Em andamento' },
      { id: 'lg2', em: new Date(Date.now() - 72e5).toISOString(), quem: 'Lucas Ferreira', categoria: 'dados', acao: 'editou', colecao: 'chamados', texto: 'respondeu o atendimento #1007-01' },
      { id: 'lg3', em: new Date(Date.now() - 864e5).toISOString(), quem: 'Thalles Soares', categoria: 'auth', acao: 'entrou', texto: 'entrou no sistema' },
    ],
  };
}

/* Valores padrão das seções de configuração (CFG_SCHEMA do RainByte). */
export { PADROES_CONFIG } from './configSchema.js';
