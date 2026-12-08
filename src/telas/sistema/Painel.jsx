import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard, TriangleAlert, FileSignature, Receipt, Hourglass, MessagesSquare, Gavel, ChartLine,
  SquareCheckBig, CalendarClock,
} from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcMetrics, NcMetric, NcSection, NcList, NcRow, NcTag, NcEmpty, NcDock, NcSelect,
  NcBarras, NcLinha, TOM_GRAFICO, brlCurto,
} from '../../neo';
import {
  useCollection, useResumo, concluida, ehAtrasada, contratoVencendo, lancamentoVencido,
  nomeCliente,
} from '../../dados/store.js';
import { lerBR, quando, diasAte } from '../../dados/datas.js';
import { meuPapel, meuDepartamento, arquivada, nomesResponsaveis } from '../tarefas/regras.js';
import { situacao } from '../projetos/comum.js';
import { qtd } from '../../dados/texto.js';

/* Painel (o Dashboard do RainByte): a empresa inteira numa
   tela. Quatro números, uma fila do que pede decisão e dois
   gráficos. Cada alerta leva para a tela que resolve.

   Por papel, como no original (PERSONA_CATS / deptContextCats):
   Administrador e Gestor veem tudo; os demais veem o que o
   departamento deles usa. Só o Administrador pode olhar o painel
   "como" outro papel. Aprovações só para Administrador e Gestor. */

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const CATS_DO_PAPEL = {
  ADMIN: ['*'],
  GESTOR: ['work', 'meeting', 'team', 'reports', 'clients'],
  COLABORADOR: ['work', 'meeting', 'docs'],
  SUPORTE: ['support', 'clients', 'docs'],
  FINANCEIRO: ['finance', 'reports', 'clients'],
};
const PAPEIS = [
  { value: '', label: 'O meu papel' },
  { value: 'GESTOR', label: 'Gestor' },
  { value: 'COLABORADOR', label: 'Colaborador' },
  { value: 'SUPORTE', label: 'Suporte' },
  { value: 'FINANCEIRO', label: 'Financeiro' },
];

function catsDoDepartamento(dept) {
  const d = String(dept || '').toLowerCase();
  if (!d) return ['*'];
  if (/(desenv|dev|engenh|produto|projet|program|software|design|qa|test)/.test(d)) return ['work', 'meeting'];
  if (/(suporte|atendi|help|infra|cloud|sre)/.test(d)) return ['support', 'clients', 'meeting'];
  if (/(comerc|vend|market|sales|crm)/.test(d)) return ['clients', 'meeting'];
  if (/(financ|contab|fiscal|cobran)/.test(d)) return ['finance', 'meeting'];
  return ['*'];
}

export default function Painel({ nav, onIr, canal }) {
  const r = useResumo();
  const tarefas = useCollection('tarefas');
  const colunas = useCollection('colunas');
  const projetos = useCollection('projetos');
  const clientes = useCollection('clientes');
  const lancamentos = useCollection('lancamentos');
  const chamados = useCollection('chamados');
  const reunioes = useCollection('reunioes');
  const despesas = useCollection('despesas');
  const reembolsos = useCollection('reembolsos');
  const ausencias = useCollection('ausencias');
  const assinaturas = useCollection('assinaturas');
  const auditoria = useCollection('auditoria');

  const papel = meuPapel();
  const [comoPapel, setComoPapel] = useState('');
  const cats = papel === 'ADMIN'
    ? (comoPapel ? CATS_DO_PAPEL[comoPapel] : ['*'])
    : papel === 'GESTOR' ? ['*'] : catsDoDepartamento(meuDepartamento());
  const ve = (cat) => cats.includes('*') || cats.includes(cat);
  // "Contexto do departamento: X" do original — só quando o recorte veio do departamento.
  const ctxDept = papel !== 'ADMIN' && papel !== 'GESTOR' && !cats.includes('*') ? meuDepartamento() : '';
  const aprova = papel === 'ADMIN' ? (!comoPapel || comoPapel === 'GESTOR') : papel === 'GESTOR';

  const mrr = assinaturas.filter((a) => a.status === 'ativa').reduce((s, a) => s + a.valor, 0);
  const atrasados = projetos.filter((p) => situacao(p).atrasado);
  const ativas = tarefas.filter((t) => !arquivada(t));
  const tarefasAtrasadas = ativas.filter(ehAtrasada);
  const tarefasHoje = ativas.filter((t) => !concluida(t) && diasAte(t.prazo) === 0);
  const reunioesHoje = reunioes.filter((m) => diasAte(m.data) === 0 && ['agendada', 'andamento'].includes(m.status));

  const alertas = [
    ...(ve('work') && tarefasAtrasadas.length ? [{ id: 'tatr', Icon: SquareCheckBig, tone: 'coral', titulo: `${tarefasAtrasadas.length} ${qtd(tarefasAtrasadas.length, 'tarefa atrasada', 'tarefas atrasadas')}`, sub: `prazo vencido: ${tarefasAtrasadas.slice(0, 4).map((t) => t.codigo).join(', ')}`, rota: 'tarefas/atrasadas', tag: 'Tarefas' }] : []),
    ...(ve('work') ? atrasados.map((p) => ({ id: `p${p.id}`, Icon: TriangleAlert, tone: 'coral', titulo: `${p.nome} passou do prazo`, sub: `prazo era ${p.prazo}`, rota: `projetos/${p.id}`, tag: 'Projeto' })) : []),
    ...(ve('meeting') && reunioesHoje.length ? [{ id: 'reu', Icon: CalendarClock, tone: 'purple', titulo: `${reunioesHoje.length} ${qtd(reunioesHoje.length, 'reunião', 'reuniões')} hoje`, sub: reunioesHoje.slice(0, 3).map((m) => m.assunto).join(', '), rota: 'agenda', tag: 'Agenda' }] : []),
    ...(ve('clients') ? clientes.filter((c) => contratoVencendo(c)).map((c) => ({ id: `c${c.id}`, Icon: FileSignature, tone: 'orange', titulo: `Contrato de ${c.nome} vence ${quando(c.contrato_fim)}`, sub: 'renovar ou encerrar', rota: 'contratos', tag: 'Contrato' })) : []),
    ...(ve('finance') ? lancamentos.filter(lancamentoVencido).map((l) => ({ id: `l${l.id}`, Icon: Receipt, tone: 'coral', titulo: l.descricao, sub: `${brlCurto(l.valor)} · venceu ${quando(l.data)}`, rota: `${l.tipo === 'receita' ? 'receber' : 'pagar'}/${l.id}`, tag: l.tipo === 'receita' ? 'Cobrar' : 'Pagar' })) : []),
    ...(ve('support') ? chamados.filter((c) => c.status === 'aguardando').map((c) => ({ id: `h${c.id}`, Icon: MessagesSquare, tone: 'orange', titulo: `${nomeCliente(c.cliente_id)} espera resposta`, sub: c.assunto, rota: `atendimento/${c.id}`, tag: 'Atendimento' })) : []),
    ...(aprova ? [...despesas.filter((d) => d.status === 'pendente').map((d) => ({ ...d, rota: `despesas/${d.id}`, t: 'Despesa' })),
      ...reembolsos.filter((d) => d.status === 'pendente').map((d) => ({ ...d, rota: `reembolsos/${d.id}`, t: 'Reembolso' })),
      ...ausencias.filter((d) => d.status === 'pendente').map((d) => ({ ...d, descricao: `${d.tipo} de ${d.inicio} a ${d.fim}`, rota: `ausencias/${d.id}`, t: 'Ausência' }))]
      .map((d) => ({ id: `a${d.id}`, Icon: Gavel, tone: 'blue', titulo: `${d.t} esperando aprovação`, sub: d.descricao, rota: d.rota, tag: 'Aprovar' })) : []),
  ];

  /* Os números que cabem ao papel — no máximo quatro. */
  const metricas = [
    ve('finance') && { id: 'res', label: 'Resultado do mês', value: brlCurto(r.saldo), hint: `receita recorrente de ${brlCurto(mrr)}`, tone: r.saldo >= 0 ? 'gold' : 'coral' },
    ve('work') && { id: 'ent', label: 'Entregas', value: `${r.progresso.pct}%`, hint: `${r.atrasadas} ${qtd(r.atrasadas, 'tarefa atrasada', 'tarefas atrasadas')}`, tone: r.atrasadas ? 'orange' : 'green' },
    ve('work') && { id: 'prj', label: 'Projetos ativos', value: projetos.filter((p) => p.status === 'andamento').length, hint: `${atrasados.length} ${qtd(atrasados.length, 'atrasado', 'atrasados')}`, tone: atrasados.length ? 'coral' : 'green' },
    ve('support') && { id: 'ate', label: 'Atendimento', value: r.chamadosAbertos, hint: `${r.aguardando} esperando resposta`, tone: r.aguardando ? 'orange' : 'teal' },
    ve('meeting') && { id: 'reu', label: 'Reuniões hoje', value: reunioesHoje.length, hint: 'agendadas para hoje', tone: 'purple' },
    ve('clients') && { id: 'cli', label: 'Clientes ativos', value: clientes.filter((c) => c.status === 'ativo').length, hint: 'na base', tone: 'teal' },
  ].filter(Boolean).slice(0, 4);

  /* Tarefas de hoje e atrasadas (painel do original). */
  const paraHoje = [...tarefasAtrasadas.map((t) => ({ t, late: true })), ...tarefasHoje.map((t) => ({ t, late: false }))].slice(0, 6);

  const porEtapa = colunas.map((c) => ({ rotulo: c.nome, valor: ativas.filter((t) => t.coluna_id === c.id).length }));
  const receita6 = useMemo(() => {
    const hoje = new Date();
    return Array.from({ length: 6 }, (_, i) => {
      const ref = new Date(hoje.getFullYear(), hoje.getMonth() - (5 - i), 1);
      const doMes = lancamentos.filter((l) => { const d = lerBR(l.data); return !l.estornado && d && d.getMonth() === ref.getMonth() && d.getFullYear() === ref.getFullYear(); });
      const rec = doMes.filter((l) => l.tipo === 'receita').reduce((s, l) => s + l.valor, 0);
      const des = doMes.filter((l) => l.tipo === 'despesa').reduce((s, l) => s + l.valor, 0);
      return { rotulo: MESES[ref.getMonth()], receita: Math.round(rec), resultado: Math.round(Math.max(0, rec - des)) };
    });
  }, [lancamentos]);

  const atividade = auditoria.filter((a) => a.categoria === 'dados').slice(0, 6);
  const nomePapel = PAPEIS.find((p) => p.value === comoPapel)?.label;

  return (
    <>
      <NcStage>
        <NcScreenTitle
          Icon={canal.Icon}
          tone={canal.tone}
          title="Painel"
          subtitle={`${alertas.length ? `${alertas.length} ${qtd(alertas.length, 'coisa', 'coisas')} pedem decisão agora.` : 'Nada pedindo decisão agora.'}${comoPapel ? ` Vendo como ${nomePapel}.` : ''}${ctxDept ? ` Recorte do departamento ${ctxDept}.` : ''}`}
        />
        <NcPanel
          toolbar={papel === 'ADMIN' ? (
            <NcSelect compacto label="Ver o painel como" value={comoPapel} onChange={setComoPapel} options={PAPEIS} />
          ) : undefined}
        >
          <NcMetrics>
            {metricas.map((m) => <NcMetric key={m.id} label={m.label} value={m.value} hint={m.hint} tone={m.tone} />)}
          </NcMetrics>

          <NcSection title="Pede decisão">
            {alertas.length === 0 ? (
              <NcEmpty Icon={Hourglass} title="Tudo em dia">Nenhum prazo estourado, cobrança vencida ou aprovação pendente.</NcEmpty>
            ) : (
              <NcList>
                {alertas.slice(0, 8).map((a) => (
                  <NcRow key={a.id} onClick={() => onIr(a.rota)}>
                    <span className="nc-row-lead"><a.Icon strokeWidth={1.9} aria-hidden="true" className={`nc-icon ${a.tone}`} /></span>
                    <span className="nc-row-main"><strong>{a.titulo}</strong><small>{a.sub}</small></span>
                    <span className="nc-row-side"><NcTag tone={a.tone} dot>{a.tag}</NcTag></span>
                  </NcRow>
                ))}
              </NcList>
            )}
          </NcSection>

          {ve('work') && (
            <NcSection title="Tarefas de hoje e atrasadas">
              {paraHoje.length === 0 ? (
                <NcEmpty Icon={SquareCheckBig} title="Nada vencendo hoje" />
              ) : (
                <NcList>
                  {paraHoje.map(({ t, late }) => (
                    <NcRow key={t.id} onClick={() => onIr(`tarefas/${t.id}`)} aria-label={`Abrir ${t.codigo} ${t.titulo}`}>
                      <span className="nc-row-main"><strong>{t.titulo}</strong><small>{t.codigo} · {nomesResponsaveis(t)}</small></span>
                      <span className="nc-row-side"><NcTag tone={late ? 'coral' : 'orange'} dot>{late ? `venceu ${quando(t.prazo)}` : 'vence hoje'}</NcTag></span>
                    </NcRow>
                  ))}
                </NcList>
              )}
            </NcSection>
          )}

          {(ve('finance') || ve('work')) && (
            <div className="nc-graficos">
              {ve('finance') && (
                <NcSection title="Receita e resultado — 6 meses">
                  <NcLinha dados={receita6} series={[{ id: 'receita', label: 'Receita', cor: TOM_GRAFICO.green }, { id: 'resultado', label: 'Resultado (quando positivo)', cor: TOM_GRAFICO.gold }]} titulo="Receita e resultado" />
                </NcSection>
              )}
              {ve('work') && (
                <NcSection title="Tarefas por etapa">
                  <NcBarras dados={porEtapa} titulo="Tarefas por etapa do quadro" />
                </NcSection>
              )}
            </div>
          )}

          <NcSection title="Últimas mudanças">
            {atividade.length === 0 ? <NcEmpty title="Nada mudou ainda" /> : (
              <NcList>
                {atividade.map((a) => (
                  <NcRow key={a.id} statica>
                    <span className="nc-row-main"><strong>{a.quem}</strong><small>{a.texto} · {new Date(a.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small></span>
                  </NcRow>
                ))}
              </NcList>
            )}
          </NcSection>
        </NcPanel>
      </NcStage>
      <NcDock
        nav={nav}
        context={{ Icon: LayoutDashboard, title: alertas.length ? `${alertas.length} pedindo decisão` : 'Tudo em dia', subtitle: `${r.abertas} tarefas abertas · ${tarefasAtrasadas.length} atrasadas · ${clientes.filter((c) => c.status === 'ativo').length} clientes ativos` }}
        action={{ Icon: ChartLine, title: 'Relatórios', subtitle: 'O detalhe por área', onClick: () => onIr('relatorios') }}
      />
    </>
  );
}
