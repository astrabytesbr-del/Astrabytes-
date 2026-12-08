import React, { useEffect, useMemo, useState } from 'react';
import {
  ChartLine, Download, KanbanSquare, MessagesSquare, Wallet, FolderKanban, UsersRound, Handshake, LayoutList, FileSpreadsheet,
  ArrowLeft, ShieldCheck, MessageSquareText, CalendarDays, Waves, LifeBuoy, Sprout, MailCheck, LockKeyhole, HeartPulse, Activity,
  ListChecks,
} from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcTabs, NcMetrics, NcMetric, NcSection, NcSpacer, NcSearch, NcSelect,
  NcDock, NcBarras, NcRosca, NcBullet, NcLinha, TOM_GRAFICO, brlCurto, NcList, NcRow, NcKv, NcTabela, NcEmpty,
  NcButton, MenuCard, NcCasasPainel,
} from '../neo';
import {
  useCollection, useDependencias, ehAtrasada, concluida, progressoDe, progressoProjeto, situacaoProjeto,
  nomeCliente, nomeColaborador, nomeProjeto, saldoDe, doMes, lancamentoVencido,
} from '../dados/store.js';
import { lerBR, horaAgora, diasAte } from '../dados/datas.js';
import { ausenteHoje } from './equipe/Ausencias.jsx';
import { situacaoAgora } from './equipe/Presenca.jsx';
import { ETAPAS } from './comercial/Pipeline.jsx';
import { baixarCsv } from '../app/exportar.js';
import { registrar } from '../dados/store.js';
import { euPosso } from './sistema/Usuarios.jsx';
import GerarRelatorio from './conhecimento/GerarRelatorio.jsx';
import { catalogoRelatorios, tamanhoDoRelatorio, PERIODOS, intervaloDoPeriodo, dentroDoPeriodo } from './conhecimento/relatoriosCentral.js';
import { qtd } from '../dados/texto.js';

/* Relatórios: a Central (o catálogo de relatórios para gerar,
   filtrar por período e pessoa, e baixar em planilha ou PDF) e
   uma aba por pergunta de gestão. Quatro números no topo de cada
   uma, e só os gráficos que respondem algo. */

const ABAS = [
  { id: 'central', label: 'Central', Icon: LayoutList },
  { id: 'entregas', label: 'Entregas', Icon: KanbanSquare },
  { id: 'projetos', label: 'Projetos', Icon: FolderKanban },
  { id: 'atendimento', label: 'Atendimento', Icon: MessagesSquare },
  { id: 'financeiro', label: 'Financeiro', Icon: Wallet },
  { id: 'pessoas', label: 'Pessoas', Icon: UsersRound },
  { id: 'comercial', label: 'Comercial', Icon: Handshake },
];

/* RBAC dos relatórios (iCan do original):
   - baixar exige relatorio:exportar;
   - a aba Atendimento exige relatorio:atendimento (ou quem já
     atende/vê todos os atendimentos). */
export const possoExportar = () => euPosso('relatorio:exportar');
export const possoVerAtendimento = () => euPosso('relatorio:atendimento') || euPosso('chamado:atender') || euPosso('atendimento:ver_todos');
export const SEM_EXPORTAR = 'Seu papel não exporta relatórios. Peça a permissão "Exportar relatórios" a um administrador.';

const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Quantos registros, sem deixar um relatório com defeito derrubar o catálogo. */
const tamanhoSeguro = (r) => { try { return tamanhoDoRelatorio(r); } catch { return '?'; } };

/* Casas da Central: um card por setor (ícone + nome curto, a cor da
   área — Relatórios — em todos, como numa casa do domínio). Os do
   OrcaOne ficam atrás de um card só, com as casas dele dentro. */
const OO = 'OrcaOne · ';
const CASA_ORCAONE = '__orcaone';
const CASAS = {
  Financeiro: { nome: 'Financeiro', Icon: Wallet },
  Comercial: { nome: 'Comercial', Icon: Handshake },
  'Projetos e engenharia': { nome: 'Projetos', Icon: FolderKanban },
  'Tarefas e metas': { nome: 'Tarefas e metas', Icon: ListChecks },
  Atendimento: { nome: 'Atendimento', Icon: LifeBuoy },
  Pessoas: { nome: 'Pessoas', Icon: UsersRound },
  'Reuniões e chamadas': { nome: 'Reuniões', Icon: CalendarDays },
  'Chat e comunicados': { nome: 'Comunicação', Icon: MessageSquareText },
  'Acessos e auditoria': { nome: 'Acessos e auditoria', Icon: ShieldCheck },
  [`${OO}Assinantes e contas`]: { nome: 'Assinantes', Icon: UsersRound },
  [`${OO}Uso e atividade`]: { nome: 'Uso e atividade', Icon: Activity },
  [`${OO}Dinheiro`]: { nome: 'Dinheiro', Icon: Wallet },
  [`${OO}Suporte`]: { nome: 'Suporte', Icon: LifeBuoy },
  [`${OO}Auditoria e segurança`]: { nome: 'Auditoria e segurança', Icon: LockKeyhole },
  [`${OO}Comunicação`]: { nome: 'Comunicação', Icon: MailCheck },
  [`${OO}Sistema`]: { nome: 'Sistema', Icon: HeartPulse },
};
const casaDe = (setor) => CASAS[setor] || { nome: setor.replace(OO, ''), Icon: FileSpreadsheet };
const ehOrcaone = (setor) => String(setor).startsWith(OO);

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export default function Relatorios({ nav, onVoltar, onAviso, onIr, canal, param }) {
  const tarefas = useCollection('tarefas');
  const colunas = useCollection('colunas');
  const colaboradores = useCollection('colaboradores');
  const projetos = useCollection('projetos');
  const chamados = useCollection('chamados');
  const lancamentos = useCollection('lancamentos');
  const ausencias = useCollection('ausencias');
  const reembolsos = useCollection('reembolsos');
  const leads = useCollection('leads');
  const checkins = useCollection('checkins');
  const sprints = useCollection('sprints');
  const deploys = useCollection('deploys');
  const pipelines = useCollection('pipelines');
  const clientes = useCollection('clientes');
  const contratos = useCollection('contratos');
  // A Central lê estas coleções na hora de montar cada relatório.
  useDependencias([
    'faturas', 'assinaturas', 'despesas', 'falas', 'emails', 'horas', 'auditoria', 'repos', 'sessoes', 'chat_msgs',
    'reunioes', 'ligacoes', 'decisoes', 'metas', 'notificacoes', 'comunicados', 'settings', 'usuarios', 'papeis',
  ]);
  /* Rota direta: #/relatorios/<chave> abre o relatório; #/relatorios/<chave>+<pessoa>
     já escolhe a pessoa; #/relatorios/setor:<nome> mostra só aquele setor. */
  const rotaSetor = param && param.startsWith('setor:') ? param.slice(6) : '';
  const [rotaChave, rotaPessoa = ''] = param && !rotaSetor ? param.split('+') : [];
  const [aba, setAba] = useState('central');
  const [setor, setSetor] = useState(rotaSetor);
  const [geradoAs] = useState(horaAgora);
  const [busca, setBusca] = useState('');
  const [gerar, setGerar] = useState(() => (rotaChave ? catalogoRelatorios().find((r) => r.chave === rotaChave && (!r.pode || r.pode())) || null : null));
  const [ultimo, setUltimo] = useState(null);
  const [periodoAt, setPeriodoAt] = useState('Tudo');

  const verAtendimento = possoVerAtendimento();
  const abas = ABAS.filter((a) => a.id !== 'atendimento' || verAtendimento);
  const catalogo = catalogoRelatorios()
    .filter((r) => r.setor !== 'Atendimento' || verAtendimento)
    .filter((r) => !r.pode || r.pode());
  const todosSetores = [...new Set(catalogo.map((r) => r.setor))];
  const termo = semAcento(busca.trim());
  // Buscar procura em TODOS os setores (a casa aberta não esconde nada).
  const achados = catalogo
    .filter((r) => termo || !setor || setor === CASA_ORCAONE || r.setor === setor)
    .filter((r) => !termo || semAcento(`${r.nome} ${r.desc} ${r.setor}`).includes(termo));
  /* O que a Central mostra: as casas (sem setor e sem busca), as
     casas do OrcaOne, ou a lista de um setor / da busca. */
  const verCasas = !termo && (!setor || setor === CASA_ORCAONE);
  const casasVisiveis = setor === CASA_ORCAONE
    ? todosSetores.filter(ehOrcaone)
    : [...todosSetores.filter((x) => !ehOrcaone(x)), ...(todosSetores.some(ehOrcaone) ? [CASA_ORCAONE] : [])];
  const voltarSetor = () => setSetor(ehOrcaone(setor) ? CASA_ORCAONE : '');
  const rotuloSetor = setor === CASA_ORCAONE ? 'OrcaOne' : setor ? casaDe(setor).nome : '';
  const setores = [...new Set(achados.map((r) => r.setor))];
  const abrirRelatorio = (r) => { setUltimo(r.chave); setGerar(r); };
  const fecharRelatorio = () => { setGerar(null); if (rotaChave) onIr('relatorios'); };
  useEffect(() => {
    if (rotaChave && !gerar) onAviso(`Relatório "${rotaChave}" não encontrado (ou seu papel não vê). Escolha na lista.`);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Engenharia (aba Entregas): pontos, ritmo das sprints e deploys.
  const pontosTotal = tarefas.reduce((s, t) => s + (Number(t.pontos) || 0), 0);
  const sprintsFeitas = sprints.filter((s) => s.status === 'concluida');
  const velocidade = sprintsFeitas.length
    ? Math.round(sprintsFeitas.reduce((soma, s) => soma + tarefas.filter((t) => t.sprint_id === s.id && concluida(t)).reduce((x, t) => x + (Number(t.pontos) || 0), 0), 0) / sprintsFeitas.length)
    : 0;
  const deploysOk = deploys.filter((d) => /ativo|sucesso|ok/i.test(d.status || '')).length;
  const taxaDeploy = deploys.length ? Math.round((deploysOk / deploys.length) * 100) : 0;
  const ciOk = pipelines.filter((p) => /sucesso/i.test(p.status || '')).length;

  // Atendimento respeita o período escolhido na própria aba.
  const chamadosPer = chamados.filter((c) => dentroDoPeriodo(c.aberto, intervaloDoPeriodo(periodoAt)));
  const desempenho = Object.values(chamadosPer.reduce((m, c) => {
    const k = c.responsavel_id || '-';
    const o = m[k] || (m[k] = { id: k, nome: c.responsavel_id ? nomeColaborador(c.responsavel_id) : 'Sem responsável', total: 0, wa: 0, email: 0, abertos: 0, resolvidos: 0 });
    o.total += 1;
    if (c.canal === 'WhatsApp') o.wa += 1;
    if (c.canal === 'E-mail') o.email += 1;
    if (c.status === 'resolvido') o.resolvidos += 1; else o.abertos += 1;
    return m;
  }, {})).sort((a, b) => b.total - a.total);

  const prog = progressoDe(tarefas);
  const abertas = tarefas.filter((t) => !concluida(t));
  const porColuna = colunas.map((c) => ({ rotulo: c.nome, valor: tarefas.filter((t) => t.coluna_id === c.id).length }));
  const porPessoa = colaboradores
    .filter((c) => c.ativo)
    .map((c) => ({ rotulo: c.nome.split(' ')[0], valor: abertas.filter((t) => t.responsavel_id === c.id).length }))
    .filter((d) => d.valor > 0)
    .sort((a, b) => b.valor - a.valor);

  const ativos = projetos.filter((p) => p.status === 'andamento');
  const chAbertos = chamadosPer.filter((c) => c.status !== 'resolvido');
  const porCanal = ['WhatsApp', 'E-mail', 'Portal', 'Telefone']
    .map((c) => ({ rotulo: c, valor: chamadosPer.filter((x) => x.canal === c).length }))
    .filter((d) => d.valor > 0);
  const porCliente = Object.entries(chamadosPer.reduce((m, c) => ({ ...m, [c.cliente_id]: (m[c.cliente_id] || 0) + 1 }), {}))
    .map(([id, valor]) => ({ rotulo: nomeCliente(id), valor }))
    .sort((a, b) => b.valor - a.valor)
    .slice(0, 5);

  const mes = doMes(lancamentos);
  const fin = saldoDe(mes);
  const evolucao = useMemo(() => {
    const hoje = new Date();
    return Array.from({ length: 6 }, (_, i) => {
      const ref = new Date(hoje.getFullYear(), hoje.getMonth() - (5 - i), 1);
      const s = saldoDe(lancamentos.filter((l) => { const d = lerBR(l.data); return d && d.getMonth() === ref.getMonth() && d.getFullYear() === ref.getFullYear(); }));
      return { rotulo: MESES[ref.getMonth()], resultado: Math.max(0, Math.round(s.receita - s.despesa)), entrou: Math.round(s.receita), saiu: Math.round(s.despesa) };
    });
  }, [lancamentos]);

  const despesaPorCategoria = Object.entries(lancamentos.filter((l) => l.tipo === 'despesa' && !l.estornado)
    .reduce((m, l) => ({ ...m, [l.categoria || 'Outros']: (m[l.categoria || 'Outros'] || 0) + l.valor }), {}))
    .map(([rotulo, valor]) => ({ rotulo, valor: Math.round(valor) }))
    .sort((a, b) => b.valor - a.valor);
  const projetosPorSituacao = Object.entries(projetos.reduce((m, p) => {
    const r = p.status === 'andamento' ? situacaoProjeto(p).rotulo : p.status === 'concluido' ? 'Concluído' : (p.status || 'Sem situação');
    return { ...m, [r]: (m[r] || 0) + 1 };
  }, {})).map(([rotulo, valor]) => ({ rotulo, valor }));

  function exportar() {
    const dia = new Date().toISOString().slice(0, 10);
    if (aba === 'central') {
      const r = catalogo.find((x) => x.chave === ultimo) || achados[0] || catalogo[0];
      if (r) abrirRelatorio(r);
      return;
    }
    if (!possoExportar()) { onAviso(SEM_EXPORTAR); return; }
    if (aba === 'entregas') {
      baixarCsv(`tarefas-${dia}.csv`, [
        { rotulo: 'Código', valor: 'codigo' }, { rotulo: 'Tarefa', valor: 'titulo' },
        { rotulo: 'Projeto', valor: (t) => nomeProjeto(t.projeto_id) },
        { rotulo: 'Responsável', valor: (t) => nomeColaborador(t.responsavel_id) },
        { rotulo: 'Etapa', valor: (t) => colunas.find((c) => c.id === t.coluna_id)?.nome },
        { rotulo: 'Prazo', valor: 'prazo' }, { rotulo: 'Atrasada', valor: (t) => (ehAtrasada(t) ? 'sim' : 'não') },
      ], tarefas);
    } else if (aba === 'projetos') {
      baixarCsv(`projetos-${dia}.csv`, [
        { rotulo: 'Código', valor: 'codigo' }, { rotulo: 'Projeto', valor: 'nome' },
        { rotulo: 'Cliente', valor: (p) => nomeCliente(p.cliente_id) },
        { rotulo: 'Progresso (%)', valor: (p) => progressoProjeto(p.id, tarefas).pct },
        { rotulo: 'Situação', valor: (p) => situacaoProjeto(p).rotulo }, { rotulo: 'Prazo', valor: 'prazo' },
      ], projetos);
    } else if (aba === 'atendimento') {
      baixarCsv(`atendimentos-${dia}.csv`, [
        { rotulo: 'Código', valor: 'codigo' }, { rotulo: 'Cliente', valor: (c) => nomeCliente(c.cliente_id) },
        { rotulo: 'Assunto', valor: 'assunto' }, { rotulo: 'Canal', valor: 'canal' },
        { rotulo: 'Situação', valor: 'status' }, { rotulo: 'Aberto em', valor: 'aberto' },
      ], chamadosPer);
    } else if (aba === 'pessoas') {
      baixarCsv(`pessoas-${dia}.csv`, [
        { rotulo: 'Nome', valor: 'nome' }, { rotulo: 'Cargo', valor: 'cargo' }, { rotulo: 'Área', valor: 'dept' },
        { rotulo: 'Agora', valor: (c) => situacaoAgora(c, ausencias).rotulo },
        { rotulo: 'Tarefas abertas', valor: (c) => abertas.filter((t) => t.responsavel_id === c.id).length },
      ], colaboradores.filter((c) => c.ativo));
    } else if (aba === 'comercial') {
      baixarCsv(`pipeline-${dia}.csv`, [
        { rotulo: 'Empresa', valor: 'empresa' }, { rotulo: 'Contato', valor: 'contato' },
        { rotulo: 'Etapa', valor: (l) => ETAPAS.find((e) => e.id === l.etapa)?.nome },
        { rotulo: 'Valor', valor: (l) => l.valor.toLocaleString('pt-BR') }, { rotulo: 'Responsável', valor: (l) => nomeColaborador(l.responsavel_id) },
      ], leads);
    } else {
      baixarCsv(`lancamentos-${dia}.csv`, [
        { rotulo: 'Vencimento', valor: 'data' }, { rotulo: 'Descrição', valor: 'descricao' },
        { rotulo: 'Tipo', valor: (l) => (l.tipo === 'transferencia' ? 'Transferência' : l.tipo === 'receita' ? 'Entrou' : 'Saiu') },
        { rotulo: 'Valor', valor: (l) => l.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) },
        { rotulo: 'Categoria', valor: 'categoria' }, { rotulo: 'Pago', valor: (l) => (l.pago ? 'sim' : 'não') },
      ], lancamentos);
    }
    registrar({ categoria: 'exportacao', acao: 'exportou', texto: `exportou o relatório de ${ABAS.find((a) => a.id === aba)?.label.toLowerCase()}` });
    onAviso('Relatório baixado. Abre direto no Excel.');
  }

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone={canal.tone} title="Relatórios" subtitle="Como a operação está indo — com os dados de agora." />

        <NcPanel
          toolbar={
            <>
              <NcTabs tabs={abas} active={aba} onChange={setAba} label="Assunto do relatório" />
              {aba === 'central' && setor && !termo && (
                <NcButton size="sm" variant="quiet" Icon={ArrowLeft} onClick={voltarSetor}>
                  {ehOrcaone(setor) ? 'Casas do OrcaOne' : 'Todos os setores'}
                </NcButton>
              )}
              {aba === 'central' && <NcSearch value={busca} onChange={setBusca} placeholder="Buscar em todos os relatórios" label="Buscar relatórios" />}
              {aba === 'atendimento' && <NcSelect compacto label="De qual período?" value={periodoAt} onChange={setPeriodoAt} options={PERIODOS.filter((x) => x !== 'Personalizado')} />}
              <NcSpacer />
            </>
          }
        >
          {aba === 'central' && verCasas && (
            <NcCasasPainel rotulo={setor === CASA_ORCAONE ? 'Relatórios do OrcaOne por assunto' : 'Relatórios por setor'}>
              {casasVisiveis.map((x, i) => {
                const c = x === CASA_ORCAONE ? { nome: 'OrcaOne', Icon: Waves } : casaDe(x);
                return <MenuCard key={x} label={c.nome} Icon={c.Icon} tone={canal.tone} delay={i * 30} onClick={() => setSetor(x)} />;
              })}
            </NcCasasPainel>
          )}

          {aba === 'central' && !verCasas && (
            achados.length === 0 ? (
              <NcEmpty Icon={FileSpreadsheet} title="Nenhum relatório com esse nome">{setor ? 'Tente outra palavra ou todos os setores.' : 'Tente outra palavra.'}</NcEmpty>
            ) : setores.map((st) => (
              <NcSection key={st} title={termo ? st : `${ehOrcaone(st) ? 'OrcaOne · ' : ''}${casaDe(st).nome} — ${achados.filter((r) => r.setor === st).length} relatório(s)`}>
                <NcList>
                  {achados.filter((r) => r.setor === st).map((r) => (
                    <NcRow key={r.chave} selected={ultimo === r.chave} onClick={() => abrirRelatorio(r)}>
                      <span className="nc-row-lead"><FileSpreadsheet strokeWidth={1.8} aria-hidden="true" className="nc-icon lime" /></span>
                      <span className="nc-row-main">
                        <strong>{r.nome}</strong>
                        <small>{r.desc} · {r.carregar ? 'ao vivo' : `${tamanhoSeguro(r)} ${qtd(tamanhoSeguro(r), 'registro', 'registros')}`}{r.data || r.carregar ? ' · filtra por período' : ''}{r.pessoa ? ' · por pessoa' : ''}{r.extra ? ` · ${r.extra.label.replace(/\?$/, '').toLowerCase()}` : ''}</small>
                      </span>
                    </NcRow>
                  ))}
                </NcList>
              </NcSection>
            ))
          )}

          {aba === 'entregas' && (
            <>
              <NcMetrics>
                <NcMetric label="Concluído" value={`${prog.pct}%`} hint={`${prog.feitas} de ${prog.total} tarefas`} tone="green" />
                <NcMetric label="Abertas" value={abertas.length} hint="ainda no quadro" tone="blue" />
                <NcMetric label="Atrasadas" value={abertas.filter(ehAtrasada).length} hint="prazo já passou" tone={abertas.some(ehAtrasada) ? 'coral' : 'green'} />
                <NcMetric label="Aguardando cliente" value={tarefas.filter((t) => t.coluna_id === 'aguardando').length} hint="travadas do lado de lá" tone="orange" />
              </NcMetrics>
              <div className="nc-graficos">
                <NcSection title="Onde as tarefas estão"><NcBarras dados={porColuna} titulo="Tarefas por etapa" /></NcSection>
                <NcSection title="Quem está carregando mais"><NcBarras dados={porPessoa} horizontal titulo="Tarefas abertas por pessoa" tone={1} /></NcSection>
              </div>
              <NcSection title="Engenharia">
                <NcKv label="Pontos no quadro">{pontosTotal} pontos em {tarefas.length} tarefas</NcKv>
                <NcKv label="Ritmo médio das sprints">{velocidade} pontos por sprint ({sprintsFeitas.length} {qtd(sprintsFeitas.length, 'concluída', 'concluídas')})</NcKv>
                <NcKv label="Deploys">{deploys.length} no histórico · {taxaDeploy}% no ar sem problema</NcKv>
                <NcKv label="Execuções de CI/CD">{pipelines.length} no histórico · {ciOk} com sucesso</NcKv>
              </NcSection>
            </>
          )}

          {aba === 'projetos' && (
            <>
              <NcMetrics>
                <NcMetric label="Em andamento" value={ativos.length} hint="projetos ativos" tone="green" />
                <NcMetric label="Atrasados" value={ativos.filter((p) => situacaoProjeto(p).rotulo === 'Atrasado').length} hint="passaram do prazo" tone="coral" />
                <NcMetric label="Na reta final" value={ativos.filter((p) => situacaoProjeto(p).rotulo === 'Reta final').length} hint="vencem em 7 dias" tone="orange" />
                <NcMetric label="Concluídos" value={projetos.filter((p) => p.status === 'concluido').length} hint="entregues" tone="blue" />
              </NcMetrics>
              <NcSection title="Projetos por situação"><NcRosca dados={projetosPorSituacao} titulo="Projetos por situação" /></NcSection>
              <NcSection title="Progresso de cada projeto">
                {ativos.map((p) => {
                  const pg = progressoProjeto(p.id, tarefas);
                  return <NcBullet key={p.id} rotulo={`${p.nome} · ${situacaoProjeto(p).rotulo}`} valor={pg.feitas} meta={Math.max(pg.total, 1)} formatar={(v) => `${v} tarefas`} />;
                })}
              </NcSection>
            </>
          )}

          {aba === 'atendimento' && verAtendimento && (
            <>
              <NcMetrics>
                <NcMetric label="Abertos" value={chAbertos.length} hint="na fila agora" tone="teal" />
                <NcMetric label="Esperando resposta" value={chamadosPer.filter((c) => c.status === 'aguardando').length} hint="o cliente está esperando" tone="coral" />
                <NcMetric label="Resolvidos" value={chamadosPer.filter((c) => c.status === 'resolvido').length} hint={periodoAt === 'Tudo' ? 'no histórico' : periodoAt.toLowerCase()} tone="green" />
                <NcMetric label="Sem responsável" value={chAbertos.filter((c) => !c.responsavel_id).length} hint="abertos sem dono" tone={chAbertos.some((c) => !c.responsavel_id) ? 'coral' : 'green'} />
              </NcMetrics>
              <div className="nc-graficos">
                <NcSection title="Por onde os clientes chegam"><NcRosca dados={porCanal} titulo="Atendimentos por canal" /></NcSection>
                <NcSection title="Quem mais chama"><NcBarras dados={porCliente} horizontal titulo="Atendimentos por cliente" tone={4} /></NcSection>
              </div>
              <NcSection title="Desempenho por atendente">
                <NcTabela
                  colunas={[
                    { id: 'nome', label: 'Atendente', ordenavel: false },
                    { id: 'total', label: 'Total', tipo: 'numero', ordenavel: false },
                    { id: 'wa', label: 'WhatsApp', tipo: 'numero', ordenavel: false },
                    { id: 'email', label: 'E-mail', tipo: 'numero', ordenavel: false },
                    { id: 'abertos', label: 'Abertos', tipo: 'numero', ordenavel: false },
                    { id: 'resolvidos', label: 'Resolvidos', tipo: 'numero', ordenavel: false },
                    { id: 'pct', label: 'Resolvidos (%)', tipo: 'numero', ordenavel: false, formatar: (r) => `${r.total ? Math.round((r.resolvidos / r.total) * 100) : 0}%` },
                  ]}
                  linhas={desempenho}
                  vazio={<NcEmpty Icon={MessagesSquare} title="Nenhum atendimento neste período" />}
                />
              </NcSection>
            </>
          )}

          {aba === 'financeiro' && (
            <>
              <NcMetrics>
                <NcMetric label="Entrou no mês" value={brlCurto(fin.receita)} hint="previsto" tone="green" />
                <NcMetric label="Saiu no mês" value={brlCurto(fin.despesa)} hint="previsto" tone="coral" />
                <NcMetric label="Resultado" value={brlCurto(fin.saldo)} hint="entrou menos saiu" tone="gold" />
                <NcMetric label="Vencidos" value={lancamentos.filter(lancamentoVencido).length} hint="cobrar ou pagar" tone={lancamentos.some(lancamentoVencido) ? 'coral' : 'green'} />
              </NcMetrics>
              <NcSection title="Receita e resultado — últimos 6 meses">
                <NcLinha
                  dados={evolucao}
                  series={[
                    { id: 'entrou', label: 'Entrou', cor: TOM_GRAFICO.green },
                    { id: 'saiu', label: 'Saiu', cor: TOM_GRAFICO.coral },
                    { id: 'resultado', label: 'Resultado (quando positivo)', cor: TOM_GRAFICO.gold },
                  ]}
                  titulo="Receita e resultado nos últimos seis meses"
                />
              </NcSection>
              <NcSection title="Para onde o dinheiro vai"><NcRosca dados={despesaPorCategoria} titulo="Saídas por categoria" /></NcSection>
            </>
          )}

          {aba === 'pessoas' && (
            <>
              <NcMetrics>
                <NcMetric label="Pessoas ativas" value={colaboradores.filter((c) => c.ativo).length} hint="na equipe" tone="skyblue" />
                <NcMetric label="Fora hoje" value={colaboradores.filter((c) => ausenteHoje(c.id, ausencias)).length} hint="férias, folga ou atestado" tone="gray" />
                <NcMetric label="Pedidos pendentes" value={ausencias.filter((a) => a.status === 'pendente').length + reembolsos.filter((r) => r.status === 'pendente').length} hint="ausências e reembolsos" tone="orange" />
                <NcMetric label="Check-ins hoje" value={checkins.filter((c) => diasAte(c.data) === 0).length} hint={`${checkins.filter((c) => diasAte(c.data) === 0 && c.bloqueio).length} com bloqueio`} tone="green" />
              </NcMetrics>
              <div className="nc-graficos">
                <NcSection title="Pessoas por área">
                  <NcBarras horizontal titulo="Pessoas por área" tone={4} dados={[...new Set(colaboradores.filter((c) => c.ativo).map((c) => c.dept))].map((d) => ({ rotulo: d, valor: colaboradores.filter((c) => c.ativo && c.dept === d).length }))} />
                </NcSection>
                <NcSection title="Situação agora">
                  <NcRosca titulo="Situação da equipe agora" dados={Object.entries(colaboradores.filter((c) => c.ativo).reduce((m, c) => { const r = situacaoAgora(c, ausencias).rotulo; return { ...m, [r]: (m[r] || 0) + 1 }; }, {})).map(([rotulo, valor]) => ({ rotulo, valor }))} />
                </NcSection>
              </div>
            </>
          )}

          {aba === 'comercial' && (
            <>
              <NcMetrics>
                <NcMetric label="Em negociação" value={brlCurto(leads.filter((l) => !['ganho', 'perdido'].includes(l.etapa)).reduce((s, l) => s + l.valor, 0))} hint={`${leads.filter((l) => !['ganho', 'perdido'].includes(l.etapa)).length} oportunidades`} tone="gold" />
                <NcMetric label="Ganhas" value={brlCurto(leads.filter((l) => l.etapa === 'ganho').reduce((s, l) => s + l.valor, 0))} hint={`${leads.filter((l) => l.etapa === 'ganho').length} vendas`} tone="green" />
                <NcMetric label="Perdidas" value={leads.filter((l) => l.etapa === 'perdido').length} hint="com motivo registrado" tone="coral" />
                <NcMetric label="Conversão" value={`${leads.filter((l) => ['ganho', 'perdido'].includes(l.etapa)).length ? Math.round((leads.filter((l) => l.etapa === 'ganho').length / leads.filter((l) => ['ganho', 'perdido'].includes(l.etapa)).length) * 100) : 0}%`} hint="das fechadas" tone="blue" />
              </NcMetrics>
              <NcSection title="Carteira de clientes">
                <NcKv label="Clientes">{clientes.length} no cadastro · {clientes.filter((c) => c.status === 'ativo').length} ativos</NcKv>
                <NcKv label="Outros">{clientes.filter((c) => c.status !== 'ativo').map((c) => c.status).filter((v, i, a) => a.indexOf(v) === i).map((st) => `${clientes.filter((c) => c.status === st).length} ${st}`).join(' · ') || 'nenhum'}</NcKv>
                <NcKv label="Contratos vigentes">{contratos.filter((c) => c.status === 'vigente').length} de {contratos.length}</NcKv>
              </NcSection>
              <NcSection title="Valor por etapa do funil (R$ mil)">
                <NcBarras titulo="Valor por etapa" tone={3} dados={ETAPAS.filter((e) => e.id !== 'perdido').map((e) => ({ rotulo: e.nome, valor: Math.round(leads.filter((l) => l.etapa === e.id).reduce((s, l) => s + l.valor, 0) / 1000) }))} />
              </NcSection>
            </>
          )}
        </NcPanel>
      </NcStage>

      <NcDock
        nav={nav}
        context={aba === 'central'
          ? (verCasas
            ? { Icon: ChartLine, title: `${catalogo.length} relatórios prontos`, subtitle: setor === CASA_ORCAONE ? `${casasVisiveis.length} assuntos do OrcaOne · escolha um` : `${casasVisiveis.length} setores · escolha um para ver os relatórios` }
            : { Icon: ChartLine, title: termo ? `${achados.length} ${qtd(achados.length, 'encontrado', 'encontrados')}` : `${rotuloSetor} — ${achados.length} relatório(s)`, subtitle: termo ? 'em todos os setores' : 'escolha um para filtrar por período e baixar' })
          : { Icon: ChartLine, title: 'Dados atualizados', subtitle: `gerado às ${geradoAs} · ${ABAS.find((a) => a.id === aba).label}` }}
        action={aba === 'central'
          ? { Icon: FileSpreadsheet, title: 'Gerar relatório', subtitle: (catalogo.find((r) => r.chave === ultimo) || achados[0] || catalogo[0])?.nome || 'nenhum relatório', onClick: exportar }
          : { Icon: Download, title: 'Exportar relatório', subtitle: 'Planilha CSV desta aba', onClick: exportar }}
      />

      {gerar && <GerarRelatorio relatorio={gerar} onClose={fecharRelatorio} onAviso={onAviso} pessoaInicial={gerar.chave === rotaChave ? rotaPessoa : ''} />}
    </>
  );
}
