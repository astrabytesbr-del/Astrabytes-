import React from 'react';
import { Plane, Check, X, Plus } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { store, nomeColaborador, iniciais, CURRENT_USER } from '../../dados/store.js';
import { opColaboradores } from '../../app/opcoes.js';
import { lerBR, diasAte, quando, dataRelativa, cmpData } from '../../dados/datas.js';
import { pode, semPermissao, avisar } from './regras.js';
import { qtd } from '../../dados/texto.js';

/* Ausências e férias (SolicitacoesView › Ausências do RainByte):
   pedido → aprovação do gestor (ausencia:aprovar) → a pessoa sai
   da escala nos dias aprovados (Presença lê daqui).

   • Tipos do original: Férias, Atestado, Folga, Licença.
   • "Até" é opcional: sem ele, a ausência é de um dia só.
   • Configurações → Pessoas manda no resto: dias de férias por
     ano (saldo), antecedência mínima das férias e se o pedido
     precisa de aprovação (desligado, entra aprovado). */

export const TIPOS_AUSENCIA = ['Férias', 'Atestado', 'Folga', 'Licença'];

export const ESTADOS_AUSENCIA = {
  pendente: ['Esperando aprovação', 'orange'],
  aprovada: ['Aprovada', 'green'],
  reprovada: ['Não aprovada', 'coral'],
  cancelada: ['Cancelada', 'gray'],
};

const fimDe = (a) => a.fim || a.inicio;
export const diasDe = (a) => Math.max(1, Math.round((lerBR(fimDe(a)) - lerBR(a.inicio)) / 86400000) + 1);

/** A pessoa está fora hoje? (ausência aprovada cobrindo hoje) */
export function ausenteHoje(colabId, ausencias = store.list('ausencias')) {
  return ausencias.find((a) => a.colaborador_id === colabId && a.status === 'aprovada'
    && diasAte(a.inicio) <= 0 && diasAte(fimDe(a)) >= 0) || null;
}

const politica = () => store.settings().pessoas || {};

function saldoFerias(colabId) {
  const direito = Number(politica().feriasAno) || 30;
  const usados = store.list('ausencias').filter((a) => a.colaborador_id === colabId && a.tipo === 'Férias' && a.status === 'aprovada')
    .reduce((s, a) => s + diasDe(a), 0);
  return direito - usados;
}

/** Dias de férias já comprometidos (aprovados + esperando), sem contar o próprio pedido. */
function feriasComprometidas(colabId, ignorarId) {
  return store.list('ausencias').filter((a) => a.id !== ignorarId && a.colaborador_id === colabId && a.tipo === 'Férias' && ['aprovada', 'pendente'].includes(a.status))
    .reduce((s, a) => s + diasDe(a), 0);
}

/** Outro pedido ativo (aprovado ou esperando) da mesma pessoa que cruza o período. */
function conflito(f) {
  const ini = lerBR(f.inicio); const fim = lerBR(f.fim || f.inicio);
  if (!ini || !fim) return null;
  return store.list('ausencias').find((a) => a.id !== f.id && a.colaborador_id === f.colaborador_id && ['aprovada', 'pendente'].includes(a.status)
    && lerBR(a.inicio) <= fim && lerBR(fimDe(a)) >= ini) || null;
}

function decidir(a, status, onAviso) {
  if (!pode('ausencia:aprovar')) { onAviso(semPermissao('ausencia:aprovar')); return; }
  store.update('ausencias', a.id, { status, decidido_por: CURRENT_USER.nome });
  avisar('aprovacao', {
    titulo: `Pedido de ${a.tipo.toLowerCase()} de ${nomeColaborador(a.colaborador_id).split(' ')[0]} foi ${status === 'aprovada' ? 'aprovado' : 'recusado'}`,
    detalhe: `${a.inicio}${a.fim && a.fim !== a.inicio ? ` a ${a.fim}` : ''}`, categoria: 'Sua equipe', rota: `ausencias/${a.id}`,
  });
  onAviso(status === 'aprovada' ? 'Aprovado. A escala já considera a ausência.' : 'Pedido recusado.');
}

const periodo = (a) => (a.fim && a.fim !== a.inicio ? `${a.inicio} a ${a.fim}` : a.inicio);

const cfg = {
  colecao: 'ausencias',
  depende: ['colaboradores', 'settings', 'usuarios', 'papeis'],
  nomePlural: 'pedidos',
  objetivo: (t) => {
    const fora = store.list('colaboradores').filter((c) => ausenteHoje(c.id, t)).length;
    return `${t.filter((a) => a.status === 'pendente').length} esperando aprovação · ${fora} ${qtd(fora, 'pessoa', 'pessoas')} fora hoje`;
  },
  busca: (a) => `${nomeColaborador(a.colaborador_id)} ${a.tipo} ${a.motivo}`,
  abas: [
    { id: 'pendentes', label: 'Para aprovar', Icon: Plane, filtro: (a) => a.status === 'pendente' },
    { id: 'todas', label: 'Todas', Icon: Plane, filtro: () => true },
  ],
  chips: TIPOS_AUSENCIA.map((t) => ({ id: t, label: t, filtro: (a) => a.tipo === t })),
  ordenar: cmpData('inicio', false),
  metricas: (t) => [
    { label: 'Para aprovar', value: t.filter((a) => a.status === 'pendente').length, hint: 'pedidos abertos', tone: 'orange' },
    { label: 'Fora hoje', value: t.filter((a) => a.status === 'aprovada' && diasAte(a.inicio) <= 0 && diasAte(fimDe(a)) >= 0).length, hint: 'com ausência aprovada', tone: 'coral' },
    { label: 'Férias aprovadas', value: t.filter((a) => a.tipo === 'Férias' && a.status === 'aprovada').length, hint: 'no histórico', tone: 'purple' },
    { label: 'Seu saldo de férias', value: `${saldoFerias(CURRENT_USER.colaborador_id)} dias`, hint: 'neste ano', tone: 'green' },
  ],
  linha: (a) => ({
    lead: { iniciais: iniciais(a.colaborador_id) },
    titulo: `${nomeColaborador(a.colaborador_id)} — ${a.tipo}`,
    sub: `${periodo(a)} · ${diasDe(a)} ${qtd(diasDe(a), 'dia', 'dias')} · começa ${quando(a.inicio)}`,
    tags: [{ texto: ESTADOS_AUSENCIA[a.status][0], tone: ESTADOS_AUSENCIA[a.status][1], dot: a.status === 'pendente' }],
  }),
  detalhe: (a) => [
    ['Quem', nomeColaborador(a.colaborador_id)],
    ['Tipo', a.tipo],
    ['Período', `${periodo(a)} · ${diasDe(a)} ${qtd(diasDe(a), 'dia', 'dias')}`],
    ['Motivo', a.motivo || '—'],
    ['Situação', ESTADOS_AUSENCIA[a.status][0]],
    a.decidido_por && ['Decidido por', a.decidido_por],
    a.tipo === 'Férias' && ['Saldo de férias', `${saldoFerias(a.colaborador_id)} dias restantes no ano`],
  ],
  acoes: (a, { onAviso }) => (a.status === 'pendente' ? [
    { label: 'Aprovar', Icon: Check, onClick: () => decidir(a, 'aprovada', onAviso) },
    { label: 'Recusar', Icon: X, quiet: true, onClick: () => decidir(a, 'reprovada', onAviso) },
  ] : []),
  podeEditar: (a) => a.status === 'pendente',
  campos: [
    { k: 'colaborador_id', l: 'Quem vai se ausentar?', t: 'select', opcoes: () => opColaboradores() },
    { k: 'tipo', l: 'Que tipo?', t: 'segmentado', opcoes: TIPOS_AUSENCIA },
    { k: 'inicio', l: 'A partir de', t: 'data', meia: true, obrigatorio: true, erro: 'Diga quando começa.' },
    { k: 'fim', l: 'Até', t: 'data', meia: true, ajuda: 'Em branco = um dia só.' },
    { k: 'motivo', l: 'Quer explicar?', t: 'texto' },
  ],
  form: {
    titulo: 'Pedir ausência',
    descricao: 'O gestor recebe o pedido e aprova por aqui.',
    acao: 'Enviar pedido',
    tituloEditar: () => 'Editar pedido',
    padrao: () => ({ colaborador_id: CURRENT_USER.colaborador_id, tipo: 'Férias', inicio: dataRelativa(30), fim: dataRelativa(44), status: 'pendente' }),
    validar: (f) => {
      const antec = Number(politica().feriasAntec) || 0;
      const fimAntes = f.inicio && f.fim && lerBR(f.fim) < lerBR(f.inicio);
      const choque = !fimAntes ? conflito(f) : null;
      const direito = Number(politica().feriasAno) || 30;
      const pedidos = f.tipo === 'Férias' && f.inicio && !fimAntes ? diasDe(f) : 0;
      const sobra = direito - feriasComprometidas(f.colaborador_id, f.id);
      return {
        fim: fimAntes ? 'O fim vem antes do começo.'
          : pedidos > sobra ? `Passa do saldo: pediu ${pedidos} ${qtd(pedidos, 'dia', 'dias')}, restam ${Math.max(0, sobra)} no ano (contando pedidos em aberto).` : null,
        inicio: f.tipo === 'Férias' && antec && diasAte(f.inicio) != null && diasAte(f.inicio) < antec
          ? `Férias pedem ${antec} dias de antecedência (Configurações → Pessoas).`
          : choque ? `Já existe ${choque.tipo.toLowerCase()} de ${periodo(choque)} para esta pessoa.` : null,
      };
    },
    preparar: (d) => ({ ...d, fim: d.fim || d.inicio, status: politica().ausAprov === false ? 'aprovada' : (d.status || 'pendente') }),
    aoCriar: (a) => {
      if (a.status !== 'pendente') return;
      avisar('aprovacao', { titulo: `${nomeColaborador(a.colaborador_id)} pediu ${a.tipo.toLowerCase()}`, detalhe: periodo(a), categoria: 'Aprovações', prioridade: 'atencao', rota: `ausencias/${a.id}` });
    },
    avisoCriado: (a) => (a.status === 'aprovada' ? 'Registrado — esta empresa não exige aprovação.' : 'Pedido enviado para aprovação.'),
  },
  apagar: { rotulo: 'Cancelar pedido', titulo: () => 'Cancelar este pedido?', confirmar: 'Sim, cancelar', manter: 'Não, manter o pedido', executar: (a) => store.update('ausencias', a.id, { status: 'cancelada' }), aviso: 'Pedido cancelado.' },
  podeApagar: (a) => a.status === 'pendente' || (a.status === 'aprovada' && diasAte(a.inicio) > 0),
  // Exportação da lista, como o CrudListView do original (exige o patch `exportar` na TelaRegistros).
  exportar: {
    arquivo: 'ausencias.csv',
    colunas: [
      { rotulo: 'Pessoa', valor: (a) => nomeColaborador(a.colaborador_id) }, { rotulo: 'Tipo', valor: 'tipo' },
      { rotulo: 'Período', valor: (a) => periodo(a) }, { rotulo: 'Dias', valor: (a) => diasDe(a) },
      { rotulo: 'Situação', valor: (a) => ESTADOS_AUSENCIA[a.status]?.[0] || a.status }, { rotulo: 'Motivo', valor: 'motivo' },
    ],
  },
  dock: {
    contexto: (v, sel) => (sel
      ? { title: `${nomeColaborador(sel.colaborador_id)} — ${sel.tipo}`, subtitle: periodo(sel) }
      : { title: `${v.length} pedidos`, subtitle: 'férias, folgas, atestados e licenças' }),
    acao: { Icon: Plus, title: 'Pedir ausência', subtitle: 'Férias, folga, atestado ou licença' },
  },
};

export default function Ausencias(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}
