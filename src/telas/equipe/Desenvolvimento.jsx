import React from 'react';
import { CalendarClock, Star, CircleCheck } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { store, nomeColaborador, iniciais, CURRENT_USER } from '../../dados/store.js';
import { opColaboradores } from '../../app/opcoes.js';
import { quando, dataRelativa, hojeBR, cmpData, diasAte } from '../../dados/datas.js';
import { qtd } from '../../dados/texto.js';

/* 1:1 e feedback (DesenvolvimentoView do RainByte): as conversas
   individuais (agenda + notas) e os ciclos de feedback com nota de
   1 a 5. Duas seções da mesma tela, como as sub-abas do original.
   Obrigatórios como no original: na 1:1, com quem; no feedback,
   para quem e a mensagem. */

/** Ciclos trimestrais: o ano passado, este e o próximo (o original listava os quatro do ano). */
function ciclos(atual) {
  const ano = new Date().getFullYear();
  const lista = [ano - 1, ano, ano + 1].flatMap((a) => [1, 2, 3, 4].map((t) => `T${t} ${a}`));
  return atual && !lista.includes(atual) ? [atual, ...lista] : lista;
}
const cicloAtual = () => `T${Math.floor(new Date().getMonth() / 3) + 1} ${new Date().getFullYear()}`;

const umaum = {
  colecao: 'umaum',
  depende: ['colaboradores'],
  nomePlural: 'conversas',
  objetivo: (t) => {
    const prox = t.filter((x) => x.status === 'agendada').sort(cmpData('data', false))[0];
    return prox ? `Próxima: ${nomeColaborador(prox.colaborador_id)}, ${quando(prox.data)}` : 'Nenhuma conversa marcada';
  },
  busca: (x) => `${nomeColaborador(x.colaborador_id)} ${nomeColaborador(x.gestor_id)} ${x.notas}`,
  chips: [{ id: 'agendadas', label: 'Agendadas', filtro: (x) => x.status === 'agendada' }],
  ordenar: cmpData('data'),
  metricas: (t) => [
    { label: 'Conversas 1:1', value: t.length, hint: 'registradas', tone: 'blue' },
    { label: 'Agendadas', value: t.filter((x) => x.status === 'agendada').length, hint: `${t.filter((x) => x.status === 'agendada' && diasAte(x.data) < 0).length} ${qtd(t.filter((x) => x.status === 'agendada' && diasAte(x.data) < 0).length, 'atrasada', 'atrasadas')}`, tone: 'purple' },
    { label: 'Feedbacks', value: store.list('feedbacks').length, hint: 'no histórico', tone: 'green' },
  ],
  linha: (x) => ({
    lead: { iniciais: iniciais(x.colaborador_id) },
    titulo: `${nomeColaborador(x.gestor_id)} e ${nomeColaborador(x.colaborador_id)}`,
    sub: `${x.data} · ${quando(x.data)}`,
    tags: [x.status === 'feita' ? { texto: 'Aconteceu', tone: 'green' } : { texto: diasAte(x.data) < 0 ? 'Atrasada' : 'Agendada', tone: diasAte(x.data) < 0 ? 'coral' : 'purple', dot: true }],
  }),
  detalhe: (x) => [['Gestor', x.gestor_id ? nomeColaborador(x.gestor_id) : '—'], ['Pessoa', nomeColaborador(x.colaborador_id)], ['Data', `${x.data} · ${quando(x.data)}`], ['Notas', x.notas || 'sem notas ainda']],
  acoes: (x, { onAviso }) => [x.status === 'agendada' && { label: 'Marcar como feita', Icon: CircleCheck, onClick: () => { store.update('umaum', x.id, { status: 'feita' }); onAviso('Conversa registrada. Edite para guardar as notas.'); } }],
  campos: [
    { k: 'gestor_id', l: 'Quem conduz?', t: 'select', opcoes: () => opColaboradores('Ninguém definido'), meia: true },
    { k: 'colaborador_id', l: 'Com quem?', t: 'select', opcoes: () => opColaboradores('Escolha a pessoa'), meia: true, obrigatorio: true, erro: 'Escolha com quem é a conversa.' },
    { k: 'data', l: 'Quando?', t: 'data' },
    { k: 'notas', l: 'O que foi conversado?', t: 'longo', placeholder: 'Tópicos, combinados, plano de desenvolvimento…', ajuda: 'Só quem participa e o RH veem estas notas.' },
  ],
  // Exportação da lista, como o CrudListView do original (exige o patch `exportar` na TelaRegistros).
  exportar: {
    arquivo: 'conversas-1a1.csv',
    colunas: [
      { rotulo: 'Gestor', valor: (x) => (x.gestor_id ? nomeColaborador(x.gestor_id) : '') }, { rotulo: 'Pessoa', valor: (x) => nomeColaborador(x.colaborador_id) },
      { rotulo: 'Data', valor: 'data' }, { rotulo: 'Situação', valor: (x) => (x.status === 'feita' ? 'Aconteceu' : 'Agendada') }, { rotulo: 'Notas', valor: 'notas' },
    ],
  },
  form: {
    titulo: 'Marcar conversa 1:1', acao: 'Marcar', dock: 'Marcar 1:1', dockSub: 'Gestor, pessoa e data',
    tituloEditar: () => 'Editar conversa 1:1',
    padrao: () => ({ gestor_id: CURRENT_USER.colaborador_id, colaborador_id: '', data: dataRelativa(7), status: 'agendada', notas: '' }),
    validar: (f) => ({ colaborador_id: f.colaborador_id && f.colaborador_id === f.gestor_id ? 'A conversa é com outra pessoa.' : null }),
    avisoCriado: () => 'Conversa marcada.',
  },
};

const feedback = {
  colecao: 'feedbacks',
  depende: ['colaboradores'],
  nomePlural: 'feedbacks',
  objetivo: (t) => {
    const media = t.length ? (t.reduce((s, f) => s + Number(f.nota), 0) / t.length).toFixed(1).replace('.', ',') : '—';
    return `Nota média do ciclo: ${media} de 5`;
  },
  busca: (f) => `${nomeColaborador(f.para_id)} ${nomeColaborador(f.de_id)} ${f.texto} ${f.ciclo}`,
  chips: [{ id: 'ciclo', label: 'Ciclo atual', filtro: (f) => f.ciclo === cicloAtual() }],
  ordenar: cmpData('data'),
  metricas: (t) => [
    { label: 'Feedbacks', value: t.length, hint: 'no histórico', tone: 'green' },
    { label: 'Neste ciclo', value: t.filter((f) => f.ciclo === cicloAtual()).length, hint: cicloAtual(), tone: 'blue' },
    { label: 'Conversas 1:1', value: store.list('umaum').length, hint: 'registradas', tone: 'purple' },
  ],
  linha: (f) => ({
    lead: { iniciais: iniciais(f.para_id) },
    titulo: `Para ${nomeColaborador(f.para_id)}`,
    sub: `de ${nomeColaborador(f.de_id)} · ${f.ciclo} · ${f.texto}`,
    tags: [{ texto: `Nota ${f.nota} de 5`, tone: f.nota >= 4 ? 'green' : f.nota >= 3 ? 'orange' : 'coral' }],
  }),
  detalhe: (f) => [['Para', nomeColaborador(f.para_id)], ['De', nomeColaborador(f.de_id)], ['Ciclo', f.ciclo], ['Nota', `${f.nota} de 5`], ['Feedback', f.texto], ['Data', f.data]],
  campos: [
    { k: 'de_id', l: 'De quem?', t: 'select', opcoes: () => opColaboradores(), meia: true },
    { k: 'para_id', l: 'Para quem?', t: 'select', opcoes: () => opColaboradores('Escolha a pessoa'), meia: true, obrigatorio: true, erro: 'Escolha para quem é.' },
    { k: 'ciclo', l: 'Qual ciclo?', t: 'select', opcoes: (f) => ciclos(f.ciclo) },
    { k: 'nota', l: 'Que nota você dá?', t: 'segmentado', opcoes: [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) })), ajuda: '1 precisa melhorar muito · 5 acima do esperado' },
    { k: 'texto', l: 'O que você quer dizer?', t: 'longo', obrigatorio: true, ajuda: 'Comece pelo que foi bem; depois, um ponto concreto para melhorar.' },
  ],
  // Exportação da lista, como o CrudListView do original (exige o patch `exportar` na TelaRegistros).
  exportar: {
    arquivo: 'feedbacks.csv',
    colunas: [
      { rotulo: 'De', valor: (f) => nomeColaborador(f.de_id) }, { rotulo: 'Para', valor: (f) => nomeColaborador(f.para_id) },
      { rotulo: 'Ciclo', valor: 'ciclo' }, { rotulo: 'Nota', valor: 'nota' }, { rotulo: 'Mensagem', valor: 'texto' },
    ],
  },
  form: {
    titulo: 'Dar feedback', acao: 'Enviar', dock: 'Dar feedback', dockSub: 'Nota e uma mensagem',
    tituloEditar: () => 'Editar feedback',
    padrao: () => ({ de_id: CURRENT_USER.colaborador_id, para_id: '', ciclo: cicloAtual(), nota: 5, data: hojeBR() }),
    preparar: (d) => ({ ...d, nota: Number(d.nota) }),
    aoCriar: (f) => store.notificar({ titulo: 'Você recebeu um feedback', detalhe: `de ${nomeColaborador(f.de_id)}`, categoria: 'Sua equipe', rota: 'desenvolvimento' }),
    avisoCriado: () => 'Feedback enviado.',
  },
};

const cfg = {
  secoes: [
    { id: 'umaum', label: 'Conversas 1:1', Icon: CalendarClock, cfg: umaum },
    { id: 'feedback', label: 'Feedback', Icon: Star, cfg: feedback },
  ],
};

export default function Desenvolvimento(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}

