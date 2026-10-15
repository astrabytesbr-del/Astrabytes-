import React from 'react';
import { CalendarCheck, Smile, Meh, Frown } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { store, nomeColaborador, iniciais, CURRENT_USER } from '../../dados/store.js';
import { opColaboradores } from '../../app/opcoes.js';
import { hojeBR, quando, cmpData, diasAte } from '../../dados/datas.js';

/* Check-ins (CulturaView › Check-ins do RainByte): a daily
   assíncrona — o que fiz, o que vou fazer e o que me trava.
   Bloqueio aparece em destaque: é o que o gestor precisa ver
   primeiro. Como no original, só "quem" é obrigatório e dá para
   registrar o check-in de outra pessoa (ex.: o líder anotando). */

export const HUMOR = {
  bem: ['Bem', Smile, 'green'],
  ok: ['Mais ou menos', Meh, 'orange'],
  mal: ['Não muito bem', Frown, 'coral'],
};

/** "Nenhum" (padrão do original) não é bloqueio. */
const travado = (c) => !!c.bloqueio && !/^nenhum$/i.test(String(c.bloqueio).trim());
const humor = (c) => HUMOR[c.humor] || HUMOR.bem;

const cfg = {
  colecao: 'checkins',
  depende: ['colaboradores'],
  nomePlural: 'check-ins',
  objetivo: (t) => {
    const hoje = t.filter((c) => diasAte(c.data) === 0);
    const ativos = store.list('colaboradores').filter((c) => c.ativo).length;
    return `${hoje.length} de ${ativos} pessoas fizeram check-in hoje · ${hoje.filter(travado).length} com bloqueio`;
  },
  busca: (c) => `${nomeColaborador(c.colaborador_id)} ${c.fiz} ${c.vou_fazer} ${c.bloqueio}`,
  abas: [
    { id: 'hoje', label: 'Hoje', Icon: CalendarCheck, filtro: (c) => diasAte(c.data) === 0 },
    { id: 'todos', label: 'Todos', Icon: CalendarCheck, filtro: () => true },
  ],
  chips: [{ id: 'bloqueados', label: 'Com bloqueio', filtro: travado }],
  ordenar: cmpData('data'),
  metricas: (t) => [
    { label: 'Check-ins hoje', value: t.filter((c) => diasAte(c.data) === 0).length, hint: `${t.length} no histórico`, tone: 'blue' },
    { label: 'Com bloqueio', value: t.filter((c) => diasAte(c.data) === 0 && travado(c)).length, hint: 'precisam de ajuda', tone: 'coral' },
  ],
  linha: (c) => ({
    lead: { iniciais: iniciais(c.colaborador_id) },
    titulo: nomeColaborador(c.colaborador_id),
    sub: `${quando(c.data)} · vai fazer: ${c.vou_fazer || '—'}`,
    tags: [travado(c) ? { texto: 'Bloqueado', tone: 'coral', dot: true } : null, { texto: humor(c)[0], tone: humor(c)[2] }],
  }),
  detalhe: (c) => [
    ['Como está', humor(c)[0]], ['Fez', c.fiz || '—'], ['Vai fazer', c.vou_fazer || '—'],
    ['O que trava', travado(c) ? c.bloqueio : 'nada'], ['Quando', `${c.data} · ${quando(c.data)}`],
  ],
  apagar: { rotulo: 'Excluir', confirmar: 'Sim, excluir', aviso: 'Check-in excluído.' },
  campos: [
    { k: 'colaborador_id', l: 'De quem é o check-in?', t: 'select', opcoes: () => opColaboradores() },
    { k: 'humor', l: 'Como está hoje?', t: 'segmentado', opcoes: Object.entries(HUMOR).map(([value, [label, Icon]]) => ({ value, label, Icon })) },
    { k: 'fiz', l: 'O que foi feito?', t: 'longo' },
    { k: 'vou_fazer', l: 'O que vai fazer?', t: 'longo' },
    { k: 'bloqueio', l: 'Alguma coisa trava?', t: 'texto', placeholder: 'Deixe em branco se nada trava' },
  ],
  form: {
    titulo: 'Check-in do dia', descricao: 'Trinta segundos. O time vê, e quem pode ajudar com o bloqueio fica sabendo.', acao: 'Publicar',
    tituloEditar: () => 'Editar check-in',
    padrao: () => ({ colaborador_id: CURRENT_USER.colaborador_id, humor: 'bem', data: hojeBR(), bloqueio: '' }),
    preparar: (d) => ({ ...d, bloqueio: travado(d) ? d.bloqueio : '' }),
    avisoCriado: (c) => (travado(c) ? 'Publicado. O bloqueio ficou em destaque para o time.' : 'Check-in publicado.'),
  },
  // Exportação da lista, como o CrudListView do original (exige o patch `exportar` na TelaRegistros).
  exportar: {
    arquivo: 'check-ins.csv',
    colunas: [
      { rotulo: 'Pessoa', valor: (c) => nomeColaborador(c.colaborador_id) }, { rotulo: 'Data', valor: 'data' },
      { rotulo: 'Fez', valor: 'fiz' }, { rotulo: 'Vai fazer', valor: 'vou_fazer' },
      { rotulo: 'Bloqueio', valor: (c) => (travado(c) ? c.bloqueio : 'Nenhum') },
    ],
  },
  dock: {
    contexto: (v) => ({ title: `${v.length} check-ins`, subtitle: `${v.filter(travado).length} com bloqueio` }),
    acao: { Icon: CalendarCheck, title: 'Fazer check-in', subtitle: 'O que fez, o que vai fazer' },
  },
};

export default function Checkins(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}
