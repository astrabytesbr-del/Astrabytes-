import React from 'react';
import { Check, X, Plus } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { store, nomeColaborador, iniciais } from '../../dados/store.js';
import { opColaboradores } from '../../app/opcoes.js';
import { hojeBR, quando, cmpData } from '../../dados/datas.js';

/* Decisões (DecisoesView do RainByte): o registro do que foi
   decidido, em qual reunião e quem acompanha. Nasce "em análise"
   (como no original); aprovar ou rejeitar muda só a situação —
   o histórico fica. */

export const ESTADOS_DECISAO = { 'em-analise': ['Em análise', 'orange'], aprovada: ['Aprovada', 'green'], descartada: ['Rejeitada', 'coral'] };
const nomeReuniao = (id) => store.get('reunioes', id)?.assunto || 'fora de reunião';
const estado = (d) => ESTADOS_DECISAO[d.status] || ESTADOS_DECISAO['em-analise'];

const cfg = {
  colecao: 'decisoes',
  depende: ['reunioes', 'colaboradores'],
  nomePlural: 'decisões',
  objetivo: (t) => `${t.length} registradas · ${t.filter((d) => d.status === 'aprovada').length} em vigor · ${t.filter((d) => d.status === 'em-analise').length} em análise`,
  busca: (d) => `${d.titulo} ${d.descricao} ${nomeReuniao(d.reuniao_id)} ${nomeColaborador(d.responsavel_id)}`,
  chips: Object.entries(ESTADOS_DECISAO).map(([id, [label]]) => ({ id, label, filtro: (d) => d.status === id })),
  ordenar: cmpData('data'),
  metricas: (t) => [
    { label: 'Decisões', value: t.length, hint: 'registradas', tone: 'blue' },
    { label: 'Aprovadas', value: t.filter((d) => d.status === 'aprovada').length, hint: 'em vigor', tone: 'green' },
    { label: 'Em análise', value: t.filter((d) => d.status === 'em-analise').length, hint: 'esperando decisão', tone: 'orange' },
  ],
  linha: (d) => ({
    lead: { iniciais: iniciais(d.responsavel_id) },
    titulo: d.titulo,
    sub: `${nomeReuniao(d.reuniao_id)} · ${nomeColaborador(d.responsavel_id)} · ${quando(d.data)}`,
    tags: [{ texto: estado(d)[0], tone: estado(d)[1] }],
  }),
  detalhe: (d, { onIr }) => [
    ['O que foi decidido', d.descricao || '—'],
    ['Reunião', d.reuniao_id ? <button type="button" className="nc-link" onClick={() => onIr(`agenda/${d.reuniao_id}`)}>{nomeReuniao(d.reuniao_id)}</button> : 'fora de reunião'],
    ['Responsável', d.responsavel_id ? nomeColaborador(d.responsavel_id) : 'ninguém definido'], ['Data', `${d.data} · ${quando(d.data)}`], ['Situação', estado(d)[0]],
  ],
  acoes: (d, { onAviso }) => (d.status === 'em-analise' ? [
    { label: 'Aprovar', Icon: Check, onClick: () => { store.update('decisoes', d.id, { status: 'aprovada' }); onAviso('Decisão aprovada.'); } },
    { label: 'Rejeitar', Icon: X, quiet: true, onClick: () => { store.update('decisoes', d.id, { status: 'descartada' }); onAviso('Decisão rejeitada.'); } },
  ] : []),
  apagar: { rotulo: 'Excluir', confirmar: 'Sim, excluir', aviso: 'Decisão excluída.' },
  campos: [
    { k: 'titulo', l: 'O que foi decidido?', t: 'texto', obrigatorio: true, foco: true, erro: 'Escreva a decisão.', placeholder: 'Ex.: Adotar Supabase como backend' },
    { k: 'descricao', l: 'Por quê, e o que muda?', t: 'longo' },
    { k: 'reuniao_id', l: 'Em qual reunião?', t: 'select', meia: true, opcoes: () => [{ value: '', label: 'Fora de reunião' }, ...store.list('reunioes').map((r) => ({ value: r.id, label: `${r.assunto} (${r.data})` }))] },
    { k: 'responsavel_id', l: 'Quem acompanha?', t: 'select', opcoes: () => opColaboradores('Ninguém por enquanto'), meia: true },
    { k: 'status', l: 'Situação', t: 'segmentado', opcoes: Object.entries(ESTADOS_DECISAO).map(([value, [label]]) => ({ value, label })) },
  ],
  form: {
    titulo: 'Registrar decisão', descricao: 'Uma frase clara no título; o contexto vai embaixo.', acao: 'Registrar',
    tituloEditar: (f) => `Editar “${f.titulo}”`,
    padrao: () => ({ reuniao_id: '', responsavel_id: '', status: 'em-analise', data: hojeBR() }),
    preparar: (d) => ({ ...d, reuniao_id: d.reuniao_id || null, responsavel_id: d.responsavel_id || null }),
    avisoCriado: () => 'Decisão registrada.',
  },
  // Exportação da lista, como o CrudListView do original (exige o patch `exportar` na TelaRegistros).
  exportar: {
    arquivo: 'decisoes.csv',
    colunas: [
      { rotulo: 'Decisão', valor: 'titulo' }, { rotulo: 'Reunião', valor: (d) => (d.reuniao_id ? nomeReuniao(d.reuniao_id) : '') },
      { rotulo: 'Responsável', valor: (d) => (d.responsavel_id ? nomeColaborador(d.responsavel_id) : '') },
      { rotulo: 'Data', valor: 'data' }, { rotulo: 'Situação', valor: (d) => estado(d)[0] },
    ],
  },
  dock: {
    contexto: (v, sel) => (sel ? { title: sel.titulo, subtitle: estado(sel)[0] } : { title: `${v.length} decisões`, subtitle: 'da mais nova para a mais antiga' }),
    acao: { Icon: Plus, title: 'Registrar decisão', subtitle: 'O quê, por quê e quem acompanha' },
  },
};

export default function Decisoes(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}
