import React from 'react';
import { Clock4, Receipt, Plus } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { brlCurto, NcSection, NcKv } from '../../neo';
import { store, nomeColaborador, nomeProjeto, iniciais, nomeCliente, CURRENT_USER } from '../../dados/store.js';
import { opColaboradores, opProjetos } from '../../app/opcoes.js';
import { hojeBR, noMesAtual, dataRelativa, cmpData } from '../../dados/datas.js';
import { qtd } from '../../dados/texto.js';

/* Horas faturáveis: o time tracking que vira fatura. O valor
   da hora vem de Configurações → Financeiro. Faturar junta as
   horas abertas do projeto numa fatura do cliente dele. */

const taxa = () => Number(store.settings().financeiro?.horaRate) || 120;
const fmtH = (h) => `${String(Math.round(h * 10) / 10).replace('.', ',')} h`;
const opTarefas = () => [{ value: '', label: 'Sem tarefa' }, ...store.list('tarefas').map((t) => ({ value: t.id, label: `${t.codigo} — ${t.titulo}` }))];
const nomeProj = (id) => (id ? nomeProjeto(id) : 'Interno');

/** Horas de um projeto (billing.byProject do RainByte). */
function totaisDoProjeto(projetoId) {
  const hs = store.list('horas').filter((h) => (h.projeto_id || null) === (projetoId || null));
  const soma = (xs) => xs.reduce((s, h) => s + (Number(h.horas) || 0), 0);
  const aFaturar = soma(hs.filter((h) => h.faturavel && !h.faturada));
  return { total: soma(hs), aFaturar, faturadas: soma(hs.filter((h) => h.faturada)), internas: soma(hs.filter((h) => !h.faturavel)) };
}

/** Horas → fatura (billing.faturar do RainByte): junta as horas
    faturáveis em aberto do projeto numa fatura do cliente dele,
    como rascunho. A conta a receber nasce quando o Financeiro
    emite a fatura — não aqui, para não cobrar duas vezes. */
function faturarProjeto(projeto) {
  const abertas = store.list('horas').filter((x) => x.projeto_id === projeto.id && x.faturavel && !x.faturada);
  const total = abertas.reduce((s, x) => s + (Number(x.horas) || 0), 0);
  if (!total || !projeto.cliente_id) return null;
  const vencDias = Number(store.settings().financeiro?.vencDias) || 15;
  const fatura = store.insert('faturas', {
    codigo: store.proximoCodigo('faturas', 'NFS'), cliente_id: projeto.cliente_id, emissao: hojeBR(),
    vencimento: dataRelativa(vencDias), valor: total * taxa(), status: 'rascunho',
    tipo: store.settings().financeiro?.notaTipo || 'NFS-e', itens: `${fmtH(total)} — ${projeto.nome}`,
  });
  abertas.forEach((x) => store.update('horas', x.id, { faturada: true, fatura_id: fatura.id }));
  return fatura;
}

const registros = {
  colecao: 'horas',
  depende: ['tarefas', 'colaboradores', 'projetos', 'settings', 'faturas'],
  nomePlural: 'registros',
  objetivo: () => `Hora faturável a ${brlCurto(taxa())} — ajuste em Configurações → Financeiro.`,
  busca: (h) => `${h.descricao || ''} ${nomeColaborador(h.colaborador_id)} ${nomeProj(h.projeto_id)} ${store.get('tarefas', h.tarefa_id)?.codigo || ''}`,
  abas: [
    { id: 'abertas', label: 'A faturar', Icon: Clock4, filtro: (h) => h.faturavel && !h.faturada },
    { id: 'todas', label: 'Todas', Icon: Clock4, filtro: () => true },
  ],
  chips: [{ id: 'minhas', label: 'Só as minhas', filtro: (h) => h.colaborador_id === CURRENT_USER.colaborador_id }],
  ordenar: cmpData('data'),
  metricas: (todos) => {
    const mes = todos.filter((h) => noMesAtual(h.data));
    const aFaturar = todos.filter((h) => h.faturavel && !h.faturada);
    const hAberto = aFaturar.reduce((s, h) => s + (Number(h.horas) || 0), 0);
    return [
      { label: 'Horas no mês', value: fmtH(mes.reduce((s, h) => s + (Number(h.horas) || 0), 0)), hint: 'de todo o time', tone: 'blue' },
      { label: 'A faturar', value: fmtH(hAberto), hint: brlCurto(hAberto * taxa()), tone: 'gold' },
      { label: 'Já faturadas', value: fmtH(todos.filter((h) => h.faturada).reduce((s, h) => s + (Number(h.horas) || 0), 0)), hint: 'viraram fatura', tone: 'green' },
      { label: 'Internas', value: fmtH(mes.filter((h) => !h.faturavel).reduce((s, h) => s + (Number(h.horas) || 0), 0)), hint: 'não cobradas no mês', tone: 'gray' },
    ];
  },
  linha: (h) => ({
    lead: { iniciais: iniciais(h.colaborador_id) },
    titulo: h.descricao || store.get('tarefas', h.tarefa_id)?.titulo || 'Horas registradas',
    sub: `${nomeColaborador(h.colaborador_id)} · ${nomeProj(h.projeto_id)} · ${h.data}`,
    tags: [h.faturada ? { texto: 'Faturada', tone: 'green' } : h.faturavel ? { texto: 'A faturar', tone: 'gold', dot: true } : { texto: 'Interna', tone: 'gray' }],
    valor: { texto: fmtH(Number(h.horas) || 0) },
  }),
  detalhe: (h) => [
    ['Quem', nomeColaborador(h.colaborador_id)],
    ['Projeto', nomeProj(h.projeto_id)],
    ['Cliente', nomeCliente(store.get('projetos', h.projeto_id)?.cliente_id)],
    ['Tarefa', h.tarefa_id ? `${store.get('tarefas', h.tarefa_id)?.codigo || '—'} — ${store.get('tarefas', h.tarefa_id)?.titulo || ''}` : '—'],
    h.fatura_id && ['Fatura', store.get('faturas', h.fatura_id)?.codigo || '—'],
    ['Data', h.data],
    ['Tempo', `${fmtH(h.horas)}${h.faturavel ? ` · ${brlCurto(h.horas * taxa())}` : ' · interna'}`],
  ],
  extra: (h) => {
    const t = totaisDoProjeto(h.projeto_id);
    return (
      <NcSection title={`${nomeProj(h.projeto_id)} — todas as horas`}>
        <NcKv label="Apontadas">{fmtH(t.total)}</NcKv>
        <NcKv label="A faturar">{fmtH(t.aFaturar)} · {brlCurto(t.aFaturar * taxa())}</NcKv>
        <NcKv label="Já faturadas">{fmtH(t.faturadas)}</NcKv>
        <NcKv label="Internas">{fmtH(t.internas)}</NcKv>
      </NcSection>
    );
  },
  acoes: (h, { onAviso, onIr }) => {
    const projeto = store.get('projetos', h.projeto_id);
    if (!h.faturavel || h.faturada || !projeto?.cliente_id) return [];
    return [{
      label: `Faturar horas de ${nomeCliente(projeto.cliente_id)}`, Icon: Receipt,
      onClick: () => {
        const fatura = faturarProjeto(projeto);
        if (!fatura) return;
        onAviso(`Fatura ${fatura.codigo} criada como rascunho.`);
        onIr(`faturamento/${fatura.id}`);
      },
    }];
  },
  podeEditar: (h) => !h.faturada,
  podeApagar: (h) => !h.faturada,
  campos: [
    { k: 'colaborador_id', l: 'Quem fez?', t: 'select', opcoes: () => opColaboradores('Escolha alguém'), obrigatorio: true, erro: 'Escolha quem fez.', meia: true },
    { k: 'projeto_id', l: 'Em qual projeto?', t: 'select', opcoes: () => opProjetos('Interno'), meia: true },
    { k: 'tarefa_id', l: 'Qual tarefa?', t: 'select', opcoes: (f) => opTarefas().filter((o) => !o.value || !f.projeto_id || store.get('tarefas', o.value)?.projeto_id === f.projeto_id) },
    { k: 'data', l: 'Quando?', t: 'data', meia: true },
    { k: 'horas', l: 'Quantas horas?', t: 'numero', obrigatorio: true, meia: true, sufixo: 'h' },
    { k: 'descricao', l: 'O que foi feito?', t: 'texto' },
    { k: 'faturavel', l: 'Cobrar do cliente', t: 'switch', ajuda: 'Desligado: hora interna, não vira fatura.' },
  ],
  form: {
    titulo: 'Registrar horas',
    descricao: 'Uma linha por atividade. Meia hora é 0,5.',
    acao: 'Registrar',
    dock: 'Registrar horas', dockSub: 'Quem, onde e quanto',
    padrao: () => ({ colaborador_id: CURRENT_USER.colaborador_id, projeto_id: '', data: hojeBR(), faturavel: true, faturada: false, tarefa_id: '', descricao: '' }),
    preparar: (d) => ({ ...d, projeto_id: d.projeto_id || store.get('tarefas', d.tarefa_id)?.projeto_id || null, tarefa_id: d.tarefa_id || null }),
    validar: (f) => ({ horas: f.horas !== '' && !(Number(String(f.horas).replace(',', '.')) > 0) ? 'Use um número maior que zero.' : null }),
    avisoCriado: (h) => `${fmtH(h.horas)} registradas.`,
  },
  dock: {
    contexto: (vis) => ({ title: `${fmtH(vis.reduce((s, h) => s + (Number(h.horas) || 0), 0))} na lista`, subtitle: `${vis.length} registros` }),
    acao: { Icon: Plus, title: 'Registrar horas', subtitle: 'Quem, onde e quanto' },
  },
};

/* Por projeto (a tabela do HorasFaturaveisView): horas × valor da
   hora por projeto, com "Gerar fatura" em cada um. */
const comHoras = (p) => totaisDoProjeto(p.id).total > 0;
const porProjeto = {
  colecao: 'projetos',
  depende: ['horas', 'clientes', 'settings', 'faturas'],
  nomePlural: 'projetos',
  base: comHoras,
  objetivo: () => `Horas apontadas × ${brlCurto(taxa())} por hora. Gerar fatura manda o valor para o Faturamento.`,
  busca: (p) => `${p.codigo || ''} ${p.nome} ${nomeCliente(p.cliente_id)}`,
  chips: [{ id: 'aberto', label: 'Com horas a faturar', filtro: (p) => Boolean(p.cliente_id) && totaisDoProjeto(p.id).aFaturar > 0 }],
  chipInicial: 'aberto',
  ordenar: (a, b) => (Boolean(b.cliente_id) - Boolean(a.cliente_id)) || (totaisDoProjeto(b.id).aFaturar - totaisDoProjeto(a.id).aFaturar),
  metricas: (todos) => {
    const ps = todos.filter(comHoras).map((p) => ({ ...totaisDoProjeto(p.id), cliente: Boolean(p.cliente_id) }));
    const soma = (k) => ps.reduce((s, t) => s + (k === 'aFaturar' && !t.cliente ? 0 : t[k]), 0);
    return [
      { label: 'Horas apontadas', value: fmtH(soma('total')), hint: 'em projetos', tone: 'blue' },
      { label: 'Valor a faturar', value: brlCurto(soma('aFaturar') * taxa()), hint: `${fmtH(soma('aFaturar'))} a ${brlCurto(taxa())}/h`, tone: 'gold' },
      { label: 'Registros', value: store.list('horas').length, hint: 'apontamentos', tone: 'purple' },
    ];
  },
  linha: (p) => {
    const t = totaisDoProjeto(p.id);
    return {
      lead: { Icon: Clock4, tone: t.aFaturar ? 'gold' : 'gray' },
      titulo: p.nome,
      sub: `${nomeCliente(p.cliente_id)} · ${fmtH(t.total)} apontadas`,
      tags: [!p.cliente_id ? { texto: 'Interno, sem fatura', tone: 'gray' }
        : t.aFaturar ? { texto: 'A faturar', tone: 'gold', dot: true } : { texto: 'Em dia', tone: 'green' }],
      valor: { texto: brlCurto((p.cliente_id ? t.aFaturar : 0) * taxa()) },
    };
  },
  detalhe: (p) => {
    const t = totaisDoProjeto(p.id);
    return [
      ['Cliente', nomeCliente(p.cliente_id)],
      ['Apontadas', fmtH(t.total)],
      ['A faturar', `${fmtH(t.aFaturar)} · ${brlCurto(t.aFaturar * taxa())}`],
      ['Já faturadas', fmtH(t.faturadas)],
      ['Internas', fmtH(t.internas)],
      !p.cliente_id && ['Atenção', 'Projeto interno, sem cliente: não gera fatura.'],
    ];
  },
  acoes: (p, { onAviso, onIr }) => [
    p.cliente_id && totaisDoProjeto(p.id).aFaturar > 0 && {
      label: 'Gerar fatura', Icon: Receipt,
      onClick: () => {
        const f = faturarProjeto(p);
        if (!f) return;
        onAviso(`Fatura ${f.codigo} criada como rascunho para ${nomeCliente(p.cliente_id)}.`);
        onIr(`faturamento/${f.id}`);
      },
    },
  ],
  apagar: false,
  dock: {
    contexto: (vis) => {
      const v = vis.filter((p) => p.cliente_id).reduce((s, p) => s + totaisDoProjeto(p.id).aFaturar, 0);
      return { title: `${brlCurto(v * taxa())} a faturar`, subtitle: `${vis.length} ${qtd(vis.length, 'projeto', 'projetos')} na lista` };
    },
    acao: {
      Icon: Receipt, title: 'Faturar tudo', subtitle: 'Uma fatura por projeto',
      onClick: ({ onAviso }) => {
        const fs = store.list('projetos').filter((p) => p.cliente_id && totaisDoProjeto(p.id).aFaturar > 0).map(faturarProjeto).filter(Boolean);
        onAviso(fs.length ? `${fs.length} ${qtd(fs.length, 'fatura criada', 'faturas criadas')} como rascunho no Faturamento.` : 'Nenhuma hora de cliente esperando fatura.');
      },
    },
  },
  vazio: { Icon: Clock4, titulo: 'Nada a faturar', texto: 'Quando houver horas de cliente em aberto, o projeto aparece aqui.' },
};

const cfg = {
  secoes: [
    { id: 'registros', label: 'Registros', Icon: Clock4, cfg: registros },
    { id: 'projetos', label: 'Por projeto', Icon: Receipt, cfg: porProjeto },
  ],
};

export default function Horas(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}
