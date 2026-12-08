import { nomeColaborador, nomeCliente, nomeProjeto, concluida } from '../../dados/store.js';
import { lerBR } from '../../dados/datas.js';
import { relatoriosOrcaone } from './relatoriosOrcaone.js';
import { L, dinheiro, barras, barrasDasLinhas, contarPor } from './relatoriosBase.js';
import { relatoriosAtendimento } from './relatoriosAtendimento.js';
import { relatoriosAcessos } from './relatoriosAcessos.js';
import { relatoriosEquipe } from './relatoriosEquipe.js';
import { qtd } from '../../dados/texto.js';

// As telas importam os helpers daqui (contrato antigo); a casa deles é relatoriosBase.js.
export {
  lerDataRelatorio, PERIODOS, intervaloDoPeriodo, dentroDoPeriodo, duracaoLegivel, dataHora, diaArquivo,
} from './relatoriosBase.js';

/* =========================================================
   CENTRAL DE RELATÓRIOS — o catálogo do RainByte (CATALOG do
   ReportsView), lendo as coleções do store.

   Cada relatório declara:
     setor · nome · desc · arquivo
     data(r)    → texto de data do registro (filtro de período)
     pessoa(r)  → id do colaborador, ou lista de ids (filtro de área e pessoa)
     linhas(ctx)   → registros prontos para a tabela, OU
     base() + agregar(lista, ctx) → soma depois de filtrar (ranking)
       ctx = { extra, ini, fim } (o filtro próprio e o período escolhidos)
     colunas    → [{ rotulo, valor }] (mesmo formato do baixarCsv)
   Opcionais:
     resumo(linhas)  → até 4 números (prévia e PDF)
     grafico(linhas) → { titulo, rotulos, valores } (barras no PDF e na prévia)
     extra           → { label, opcoes(), obrigatorio? } filtro próprio
     pode()          → false esconde o relatório (permissão)
     pessoaObrigatoria → a prévia só abre com uma pessoa escolhida
     periodoPadrao · aviso · notaPdf

   Os relatórios novos moram ao lado, por assunto:
     relatoriosAtendimento.js · relatoriosAcessos.js · relatoriosEquipe.js
   ========================================================= */

const resolvido = (c) => c.status === 'resolvido';

function porAtendente(lista) {
  const m = {};
  lista.forEach((c) => {
    const k = c.responsavel_id || '';
    const o = m[k] || (m[k] = { atendente: k ? nomeColaborador(k) : 'Sem responsável', total: 0, whatsapp: 0, email: 0, outros: 0, resolvidos: 0, abertos: 0 });
    o.total += 1;
    if (c.canal === 'WhatsApp') o.whatsapp += 1; else if (c.canal === 'E-mail') o.email += 1; else o.outros += 1;
    if (resolvido(c)) o.resolvidos += 1; else o.abertos += 1;
  });
  return Object.values(m).sort((a, b) => b.total - a.total);
}

/** O catálogo inteiro, montado na hora com os dados atuais. */
export function catalogoRelatorios() {
  return [
    ...relatoriosInternos(),
    ...relatoriosAtendimento(),
    ...relatoriosAcessos(),
    ...relatoriosEquipe(),
    // Ao vivo do OrcaOne (carregar → Promise): suporte, acessos, auditoria e negócio.
    ...relatoriosOrcaone(),
  ];
}

function relatoriosInternos() {
  const tarefas = L('tarefas');
  const colunas = L('colunas');
  const chamados = L('chamados');
  const lanc = L('lancamentos');

  return comExtras([
    /* ---------------- Financeiro ---------------- */
    { chave: 'lancamentos', setor: 'Financeiro', nome: 'Lançamentos (entradas e saídas)', desc: 'Extrato do caixa', arquivo: 'lancamentos',
      data: (r) => r.data, linhas: () => lanc,
      colunas: [{ rotulo: 'Data', valor: 'data' }, { rotulo: 'Descrição', valor: 'descricao' }, { rotulo: 'Tipo', valor: (l) => (l.tipo === 'transferencia' ? 'Transferência' : l.tipo === 'receita' ? 'Entrada' : 'Saída') },
        { rotulo: 'Categoria', valor: 'categoria' }, { rotulo: 'Valor', valor: (l) => dinheiro(l.valor) }, { rotulo: 'Situação', valor: (l) => (l.pago ? 'Pago' : 'Em aberto') }] },
    { chave: 'faturas', setor: 'Financeiro', nome: 'Faturamento (notas e boletos)', desc: 'Faturas emitidas', arquivo: 'faturamento',
      data: (r) => r.emissao, linhas: () => L('faturas'),
      colunas: [{ rotulo: 'Número', valor: 'codigo' }, { rotulo: 'Cliente', valor: (f) => nomeCliente(f.cliente_id) }, { rotulo: 'Tipo', valor: 'tipo' },
        { rotulo: 'Valor', valor: (f) => dinheiro(f.valor) }, { rotulo: 'Emissão', valor: 'emissao' }, { rotulo: 'Vencimento', valor: 'vencimento' }, { rotulo: 'Situação', valor: 'status' }] },
    { chave: 'assinaturas', setor: 'Financeiro', nome: 'Assinaturas e receita recorrente', desc: 'Quanto entra todo mês', arquivo: 'assinaturas',
      data: (r) => r.inicio, linhas: () => L('assinaturas'),
      colunas: [{ rotulo: 'Cliente', valor: (s) => nomeCliente(s.cliente_id) }, { rotulo: 'Plano', valor: 'plano' }, { rotulo: 'Valor por mês', valor: (s) => dinheiro(s.valor) },
        { rotulo: 'Início', valor: 'inicio' }, { rotulo: 'Situação', valor: 'status' }] },
    { chave: 'despesas', setor: 'Financeiro', nome: 'Despesas', desc: 'Despesas internas e aprovações', arquivo: 'despesas',
      data: (r) => r.data, pessoa: (r) => r.solicitante_id, linhas: () => L('despesas'),
      colunas: [{ rotulo: 'Solicitante', valor: (d) => nomeColaborador(d.solicitante_id) }, { rotulo: 'Descrição', valor: 'descricao' }, { rotulo: 'Categoria', valor: 'categoria' },
        { rotulo: 'Valor', valor: (d) => dinheiro(d.valor) }, { rotulo: 'Data', valor: 'data' }, { rotulo: 'Situação', valor: 'status' }] },
    { chave: 'pagar', setor: 'Financeiro', nome: 'Contas a pagar', desc: 'Saídas ainda não pagas', arquivo: 'contas-pagar',
      data: (r) => r.data, linhas: () => lanc.filter((l) => l.tipo === 'despesa' && !l.pago && !l.estornado),
      colunas: [{ rotulo: 'Descrição', valor: 'descricao' }, { rotulo: 'Categoria', valor: 'categoria' }, { rotulo: 'Valor', valor: (l) => dinheiro(l.valor) }, { rotulo: 'Vencimento', valor: 'data' }, { rotulo: 'Conta', valor: 'conta' }] },
    { chave: 'receber', setor: 'Financeiro', nome: 'Contas a receber', desc: 'Entradas ainda não recebidas', arquivo: 'contas-receber',
      data: (r) => r.data, linhas: () => lanc.filter((l) => l.tipo === 'receita' && !l.pago && !l.estornado),
      colunas: [{ rotulo: 'Cliente', valor: (l) => (l.cliente_id ? nomeCliente(l.cliente_id) : '') }, { rotulo: 'Descrição', valor: 'descricao' }, { rotulo: 'Valor', valor: (l) => dinheiro(l.valor) }, { rotulo: 'Vencimento', valor: 'data' }] },

    /* ---------------- Comercial ---------------- */
    { chave: 'clientes', setor: 'Comercial', nome: 'Clientes', desc: 'Carteira de clientes', arquivo: 'clientes',
      linhas: () => L('clientes'),
      colunas: [{ rotulo: 'Nome', valor: 'nome' }, { rotulo: 'Contato', valor: 'contato' }, { rotulo: 'E-mail', valor: 'email' }, { rotulo: 'Sistema', valor: 'sistema' }, { rotulo: 'Situação', valor: 'status' }] },
    { chave: 'contratos', setor: 'Comercial', nome: 'Contratos', desc: 'Contratos e vigências', arquivo: 'contratos',
      data: (r) => r.inicio, pessoa: (r) => r.responsavel_id, linhas: () => L('contratos'),
      colunas: [{ rotulo: 'Contrato', valor: 'codigo' }, { rotulo: 'Cliente', valor: (c) => nomeCliente(c.cliente_id) }, { rotulo: 'Início', valor: 'inicio' }, { rotulo: 'Fim', valor: 'fim' },
        { rotulo: 'Valor por mês', valor: (c) => dinheiro(c.valor_mensal) }, { rotulo: 'Situação', valor: 'status' }] },
    { chave: 'pipeline', setor: 'Comercial', nome: 'Pipeline de vendas', desc: 'Oportunidades por etapa', arquivo: 'pipeline',
      pessoa: (r) => r.responsavel_id, linhas: () => L('leads'),
      colunas: [{ rotulo: 'Empresa', valor: 'empresa' }, { rotulo: 'Contato', valor: 'contato' }, { rotulo: 'Etapa', valor: 'etapa' }, { rotulo: 'Valor', valor: (l) => dinheiro(l.valor) }, { rotulo: 'Responsável', valor: (l) => nomeColaborador(l.responsavel_id) }] },

    /* ---------------- Projetos e engenharia ---------------- */
    { chave: 'projetos', setor: 'Projetos e engenharia', nome: 'Projetos', desc: 'Portfólio de projetos', arquivo: 'projetos',
      pessoa: (r) => r.responsavel_id, linhas: () => L('projetos'),
      colunas: [{ rotulo: 'Código', valor: 'codigo' }, { rotulo: 'Nome', valor: 'nome' }, { rotulo: 'Situação', valor: 'status' }, { rotulo: 'Prazo', valor: 'prazo' },
        { rotulo: 'Progresso', valor: (p) => { const ts = tarefas.filter((t) => t.projeto_id === p.id); return `${ts.length ? Math.round((ts.filter(concluida).length / ts.length) * 100) : 0}%`; } }] },
    { chave: 'sprints', setor: 'Projetos e engenharia', nome: 'Sprints', desc: 'Sprints e situação', arquivo: 'sprints',
      data: (r) => r.inicio, linhas: () => L('sprints'),
      colunas: [{ rotulo: 'Sprint', valor: 'nome' }, { rotulo: 'Projeto', valor: (s) => nomeProjeto(s.projeto_id) }, { rotulo: 'Situação', valor: 'status' }, { rotulo: 'Início', valor: 'inicio' }, { rotulo: 'Fim', valor: 'fim' }] },
    { chave: 'wip', setor: 'Projetos e engenharia', nome: 'Tarefas por etapa do quadro', desc: 'Quanto há em cada coluna', arquivo: 'wip',
      linhas: () => colunas.map((c) => ({ id: c.id, etapa: c.nome, total: tarefas.filter((t) => t.coluna_id === c.id).length })),
      colunas: [{ rotulo: 'Etapa', valor: 'etapa' }, { rotulo: 'Tarefas', valor: 'total' }] },
    { chave: 'deploys', setor: 'Projetos e engenharia', nome: 'Deploys', desc: 'Histórico por ambiente, versão e responsável', arquivo: 'deploys',
      data: (r) => r.quando, pessoa: (r) => r.por_id, linhas: () => L('deploys'),
      colunas: [{ rotulo: 'Ambiente', valor: 'ambiente' }, { rotulo: 'Versão', valor: 'versao' }, { rotulo: 'Repositório', valor: (d) => L('repos').find((x) => x.id === d.repo_id)?.nome || '' },
        { rotulo: 'Responsável', valor: (d) => nomeColaborador(d.por_id) }, { rotulo: 'Situação', valor: 'status' }, { rotulo: 'Data', valor: 'quando' }] },
    { chave: 'pipelines', setor: 'Projetos e engenharia', nome: 'Execuções de CI/CD', desc: 'Pipelines por repositório e situação', arquivo: 'pipelines',
      linhas: () => L('pipelines'),
      colunas: [{ rotulo: 'Execução', valor: 'codigo' }, { rotulo: 'Repositório', valor: (p) => L('repos').find((x) => x.id === p.repo_id)?.nome || '' }, { rotulo: 'Branch', valor: 'branch' },
        { rotulo: 'Situação', valor: 'status' }, { rotulo: 'Duração', valor: 'duracao' }, { rotulo: 'Quando', valor: 'quando' }] },
    { chave: 'resp-devops', setor: 'Projetos e engenharia', nome: 'Responsáveis por deploy', desc: 'Quem responde por cada deploy (ranking)', arquivo: 'responsaveis-devops',
      data: (r) => r.quando, pessoa: (r) => r.por_id, base: () => L('deploys'),
      agregar: (ds) => Object.values(ds.reduce((m, d) => {
        const o = m[d.por_id] || (m[d.por_id] = { responsavel: nomeColaborador(d.por_id), deploys: 0, sucesso: 0, falha: 0 });
        o.deploys += 1;
        if (/ativo|sucesso|ok/i.test(d.status || '')) o.sucesso += 1; else if (/falh|erro/i.test(d.status || '')) o.falha += 1;
        return m;
      }, {})).sort((a, b) => b.deploys - a.deploys),
      colunas: [{ rotulo: 'Responsável', valor: 'responsavel' }, { rotulo: 'Deploys', valor: 'deploys' }, { rotulo: 'Sucesso', valor: 'sucesso' }, { rotulo: 'Falha', valor: 'falha' }] },

    /* ---------------- Atendimento ---------------- */
    { chave: 'chamados', setor: 'Atendimento', nome: 'Atendimentos', desc: 'Todos os chamados', arquivo: 'atendimentos',
      data: (r) => r.aberto, pessoa: (r) => r.responsavel_id, linhas: () => chamados,
      colunas: [{ rotulo: 'Código', valor: 'codigo' }, { rotulo: 'Cliente', valor: (c) => nomeCliente(c.cliente_id) }, { rotulo: 'Assunto', valor: 'assunto' },
        { rotulo: 'Canal', valor: 'canal' }, { rotulo: 'Situação', valor: 'status' }, { rotulo: 'Prioridade', valor: 'prioridade' }, { rotulo: 'Aberto em', valor: 'aberto' }] },
    { chave: 'por-atendente', setor: 'Atendimento', nome: 'Atendimentos por atendente', desc: 'Quem atendeu mais (ranking)', arquivo: 'atendimentos-por-atendente',
      data: (r) => r.aberto, pessoa: (r) => r.responsavel_id, base: () => chamados, agregar: porAtendente,
      colunas: [{ rotulo: 'Atendente', valor: 'atendente' }, { rotulo: 'Total', valor: 'total' }, { rotulo: 'Resolvidos', valor: 'resolvidos' }, { rotulo: 'Em aberto', valor: 'abertos' }] },
    { chave: 'por-canal', setor: 'Atendimento', nome: 'Atendimentos por atendente e canal', desc: 'Volume em WhatsApp e e-mail (ranking)', arquivo: 'atendimentos-por-canal',
      data: (r) => r.aberto, pessoa: (r) => r.responsavel_id, base: () => chamados, agregar: porAtendente,
      colunas: [{ rotulo: 'Atendente', valor: 'atendente' }, { rotulo: 'WhatsApp', valor: 'whatsapp' }, { rotulo: 'E-mail', valor: 'email' }, { rotulo: 'Outros', valor: 'outros' },
        { rotulo: 'Total', valor: 'total' }, { rotulo: 'Resolvidos', valor: 'resolvidos' }] },
    { chave: 'por-cliente', setor: 'Atendimento', nome: 'Atendimentos por cliente', desc: 'Quem atendeu cada cliente', arquivo: 'atendimentos-por-cliente',
      data: (r) => r.aberto, pessoa: (r) => r.responsavel_id, base: () => chamados,
      agregar: (cs) => Object.values(cs.reduce((m, c) => {
        const o = m[c.cliente_id] || (m[c.cliente_id] = { cliente: nomeCliente(c.cliente_id), total: 0, quem: new Set() });
        o.total += 1;
        if (c.responsavel_id) o.quem.add(nomeColaborador(c.responsavel_id));
        return m;
      }, {})).map((o) => ({ cliente: o.cliente, total: o.total, atendentes: [...o.quem].join(', ') })).sort((a, b) => b.total - a.total),
      colunas: [{ rotulo: 'Cliente', valor: 'cliente' }, { rotulo: 'Total', valor: 'total' }, { rotulo: 'Atendentes', valor: 'atendentes' }] },
    { chave: 'respostas-email', setor: 'Atendimento', nome: 'Respostas de e-mail por atendente', desc: 'Quem mais responde e-mails (ranking)', arquivo: 'respostas-email-atendente',
      data: (r) => r.aberto, pessoa: (r) => r.responsavel_id, base: () => chamados.filter((c) => c.canal === 'E-mail'),
      agregar: (cs) => {
        const falas = L('falas');
        return Object.values(cs.reduce((m, c) => {
          const k = c.responsavel_id || '';
          const o = m[k] || (m[k] = { atendente: k ? nomeColaborador(k) : 'Sem responsável', respostas: 0, chamados: 0, resolvidos: 0 });
          o.chamados += 1;
          o.respostas += falas.filter((f) => f.chamado_id === c.id && f.de === 'nossa' && !f.interna).length;
          if (resolvido(c)) o.resolvidos += 1;
          return m;
        }, {})).sort((a, b) => b.respostas - a.respostas);
      },
      colunas: [{ rotulo: 'Atendente', valor: 'atendente' }, { rotulo: 'Respostas enviadas', valor: 'respostas' }, { rotulo: 'Atendimentos por e-mail', valor: 'chamados' }, { rotulo: 'Resolvidos', valor: 'resolvidos' }] },
    { chave: 'emails', setor: 'Atendimento', nome: 'E-mails recebidos', desc: 'Caixa de entrada do suporte', arquivo: 'emails',
      data: (r) => r.data, linhas: () => L('emails').filter((e) => e.pasta === 'entrada'),
      colunas: [{ rotulo: 'De', valor: (e) => e.de_nome || e.de }, { rotulo: 'Assunto', valor: 'assunto' }, { rotulo: 'Data', valor: (e) => `${e.data} ${e.hora || ''}`.trim() },
        { rotulo: 'Respondido', valor: (e) => (e.respondido ? 'sim' : 'não') }, { rotulo: 'Virou atendimento', valor: (e) => (e.chamado_id ? 'sim' : 'não') }] },

    /* ---------------- Pessoas ---------------- */
    { chave: 'equipe', setor: 'Pessoas', nome: 'Equipe', desc: 'Colaboradores', arquivo: 'equipe',
      pessoa: (r) => r.id, linhas: () => L('colaboradores'),
      colunas: [{ rotulo: 'Nome', valor: 'nome' }, { rotulo: 'Cargo', valor: 'cargo' }, { rotulo: 'Área', valor: 'dept' }, { rotulo: 'E-mail', valor: 'email' }, { rotulo: 'Ativo', valor: (c) => (c.ativo ? 'sim' : 'não') }] },
    { chave: 'horas', setor: 'Pessoas', nome: 'Horas trabalhadas', desc: 'Apontamentos de horas', arquivo: 'horas',
      data: (r) => r.data, pessoa: (r) => r.colaborador_id, linhas: () => L('horas'),
      colunas: [{ rotulo: 'Data', valor: 'data' }, { rotulo: 'Colaborador', valor: (h) => nomeColaborador(h.colaborador_id) }, { rotulo: 'Projeto', valor: (h) => nomeProjeto(h.projeto_id) },
        { rotulo: 'Tarefa', valor: (h) => tarefas.find((t) => t.id === h.tarefa_id)?.codigo || '' }, { rotulo: 'Horas', valor: (h) => `${String(h.horas).replace('.', ',')} h` }, { rotulo: 'O quê', valor: 'descricao' }] },
    { chave: 'ausencias', setor: 'Pessoas', nome: 'Ausências e férias', desc: 'Pedidos de ausência', arquivo: 'ausencias',
      data: (r) => r.inicio, pessoa: (r) => r.colaborador_id, linhas: () => L('ausencias'),
      colunas: [{ rotulo: 'Colaborador', valor: (a) => nomeColaborador(a.colaborador_id) }, { rotulo: 'Tipo', valor: 'tipo' }, { rotulo: 'Período', valor: (a) => `${a.inicio}${a.fim && a.fim !== a.inicio ? ` a ${a.fim}` : ''}` },
        { rotulo: 'Dias', valor: (a) => { const i = lerBR(a.inicio); const f = lerBR(a.fim || a.inicio); return i && f ? Math.round((f - i) / 864e5) + 1 : ''; } }, { rotulo: 'Situação', valor: 'status' }] },
    { chave: 'reembolsos', setor: 'Pessoas', nome: 'Reembolsos', desc: 'Pedidos de reembolso', arquivo: 'reembolsos',
      data: (r) => r.data, pessoa: (r) => r.colaborador_id, linhas: () => L('reembolsos'),
      colunas: [{ rotulo: 'Colaborador', valor: (r) => nomeColaborador(r.colaborador_id) }, { rotulo: 'Categoria', valor: 'categoria' }, { rotulo: 'Descrição', valor: 'descricao' },
        { rotulo: 'Valor', valor: (r) => dinheiro(r.valor) }, { rotulo: 'Data', valor: 'data' }, { rotulo: 'Situação', valor: 'status' }] },

  ]);
}

/* Números e gráfico dos relatórios mais usados do catálogo antigo. */
const soma = (ls, f) => ls.reduce((s, x) => s + (Number(f(x)) || 0), 0);
const EXTRAS = {
  lancamentos: {
    resumo: (ls) => [
      { rotulo: 'Entradas', valor: dinheiro(soma(ls.filter((l) => l.tipo === 'receita' && !l.estornado), (l) => l.valor)), dica: 'previstas' },
      { rotulo: 'Saídas', valor: dinheiro(soma(ls.filter((l) => l.tipo === 'despesa' && !l.estornado), (l) => l.valor)), dica: 'previstas' },
      { rotulo: 'Em aberto', valor: ls.filter((l) => !l.pago && l.tipo !== 'transferencia').length, dica: 'a pagar ou receber' },
    ],
    grafico: (ls) => barras('Saídas por categoria (R$)', [...ls.filter((l) => l.tipo === 'despesa' && !l.estornado).reduce((m, l) => m.set(l.categoria || 'Outros', (m.get(l.categoria || 'Outros') || 0) + l.valor), new Map())].map(([rotulo, valor]) => ({ rotulo, valor: Math.round(valor) })).sort((a, b) => b.valor - a.valor)),
  },
  chamados: {
    resumo: (ls) => [
      { rotulo: 'Atendimentos', valor: ls.length, dica: 'no período' },
      { rotulo: 'Resolvidos', valor: ls.filter(resolvido).length, dica: `${Math.round((ls.filter(resolvido).length / Math.max(ls.length, 1)) * 100)}%` },
      { rotulo: 'Em aberto', valor: ls.filter((c) => !resolvido(c)).length, dica: 'ainda na fila' },
      { rotulo: 'Urgentes', valor: ls.filter((c) => c.prioridade === 'alta').length, dica: 'prioridade alta' },
    ],
    grafico: (ls) => barras('Atendimentos por canal', contarPor(ls, (c) => c.canal)),
  },
  'por-atendente': { grafico: barrasDasLinhas('Atendimentos por atendente', 'atendente', 'total') },
  'por-canal': { grafico: barrasDasLinhas('Atendimentos por atendente', 'atendente', 'total') },
  'por-cliente': { grafico: barrasDasLinhas('Atendimentos por cliente', 'cliente', 'total') },
  'resp-devops': { grafico: barrasDasLinhas('Deploys por responsável', 'responsavel', 'deploys') },
  wip: { grafico: barrasDasLinhas('Tarefas por etapa', 'etapa', 'total') },
  horas: {
    resumo: (ls) => [{ rotulo: 'Horas', valor: `${soma(ls, (h) => h.horas).toLocaleString('pt-BR')} h`, dica: `${ls.length} ${qtd(ls.length, 'apontamento', 'apontamentos')}` }],
    grafico: (ls) => barras('Horas por pessoa', [...ls.reduce((m, h) => m.set(nomeColaborador(h.colaborador_id), (m.get(nomeColaborador(h.colaborador_id)) || 0) + Number(h.horas || 0)), new Map())].map(([rotulo, valor]) => ({ rotulo, valor })).sort((a, b) => b.valor - a.valor)),
  },
};
const comExtras = (lista) => lista.map((r) => ({ ...r, ...(EXTRAS[r.chave] || {}) }));

/** Quantos registros o relatório tem antes de qualquer filtro. */
export const tamanhoDoRelatorio = (r) => (r.carregar ? null : (r.base ? r.base() : r.linhas()).length);
