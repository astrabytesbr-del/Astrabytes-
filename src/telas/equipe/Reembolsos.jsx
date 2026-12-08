import React from 'react';
import { HandCoins, Check, X, Banknote, Plus } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { brlCurto } from '../../neo';
import { store, nomeColaborador, iniciais, CURRENT_USER } from '../../dados/store.js';
import { opColaboradores, opCadastro } from '../../app/opcoes.js';
import { hojeBR, dataRelativa, cmpData, noMesAtual } from '../../dados/datas.js';
import { pode, semPermissao, avisar } from './regras.js';
import { contaPadrao } from '../financeiro/regras.js';
import { qtd } from '../../dados/texto.js';

/* Reembolsos (SolicitacoesView › Reembolsos do RainByte):
   pedido → aprovação (reembolso:aprovar) → vira conta a pagar no
   Financeiro (uma só vez, ligada pela origem) → pago.

   • Obrigatórios, como no original: quem pagou e o valor.
   • Categorias vêm de Configurações → Cadastros ("Categoria de
     reembolso"); sem cadastro, a lista do RainByte.
   • O limite por pedido vem de Configurações → Pessoas. */

export const ESTADOS_REEMBOLSO = {
  pendente: ['Esperando aprovação', 'orange'],
  aprovado: ['Aprovado, a pagar', 'blue'],
  pago: ['Pago', 'green'],
  reprovado: ['Não aprovado', 'coral'],
};

const CATEGORIAS_PADRAO = ['Internet', 'Equipamento', 'Viagem', 'Software', 'Outros'];
function categorias(atual) {
  const cad = opCadastro('categoria_reembolso').map((o) => o.value);
  const base = cad.length ? cad : CATEGORIAS_PADRAO;
  return atual && !base.includes(atual) ? [atual, ...base] : base;
}

const limite = () => Number(store.settings().pessoas?.remLimite) || 500;
const titulo = (r) => r.descricao || r.categoria || 'Reembolso';

function aprovar(r, onAviso) {
  if (!pode('reembolso:aprovar')) { onAviso(semPermissao('reembolso:aprovar')); return; }
  // Só cria a conta a pagar uma vez (o original checava payable_id).
  const ja = r.lancamento_id && store.get('lancamentos', r.lancamento_id);
  const l = ja || store.insert('lancamentos', {
    descricao: `Reembolso — ${nomeColaborador(r.colaborador_id)}: ${titulo(r)}${r.categoria && r.categoria !== titulo(r) ? ` (${r.categoria})` : ''}`, tipo: 'despesa', valor: r.valor,
    // Como o payables.create do original: o colaborador é o "fornecedor" da conta; a categoria do
    // reembolso vai na descrição (a do lançamento é a categoria financeira "Pessoal").
    data: dataRelativa(5), pago: false, cliente_id: null, fornecedor: nomeColaborador(r.colaborador_id),
    categoria: 'Pessoal', conta: contaPadrao(), origem: 'reembolso', origem_id: r.id,
  });
  store.update('reembolsos', r.id, { status: 'aprovado', lancamento_id: l.id, decidido_por: CURRENT_USER.nome });
  avisar('aprovacao', { titulo: `Reembolso de ${nomeColaborador(r.colaborador_id).split(' ')[0]} aprovado`, detalhe: `${titulo(r)} — ${brlCurto(r.valor)}`, categoria: 'Financeiro', rota: `reembolsos/${r.id}` });
  onAviso('Aprovado. Virou conta a pagar no Financeiro.');
}

function recusar(r, onAviso) {
  if (!pode('reembolso:aprovar')) { onAviso(semPermissao('reembolso:aprovar')); return; }
  store.update('reembolsos', r.id, { status: 'reprovado', decidido_por: CURRENT_USER.nome });
  onAviso('Pedido recusado.');
}

const cfg = {
  colecao: 'reembolsos',
  depende: ['colaboradores', 'settings', 'lancamentos', 'cadastros', 'usuarios', 'papeis'],
  nomePlural: 'pedidos',
  objetivo: (t) => `${brlCurto(t.filter((r) => r.status === 'aprovado').reduce((s, r) => s + r.valor, 0))} aprovados esperando pagamento · limite de ${brlCurto(limite())} por pedido`,
  busca: (r) => `${r.descricao} ${r.categoria} ${nomeColaborador(r.colaborador_id)}`,
  abas: [
    { id: 'abertos', label: 'Em aberto', Icon: HandCoins, filtro: (r) => ['pendente', 'aprovado'].includes(r.status) },
    { id: 'todos', label: 'Todos', Icon: HandCoins, filtro: () => true },
  ],
  chips: [{ id: 'meus', label: 'Só os meus', filtro: (r) => r.colaborador_id === CURRENT_USER.colaborador_id }],
  ordenar: cmpData('data'),
  metricas: (t) => [
    { label: 'Para aprovar', value: brlCurto(t.filter((r) => r.status === 'pendente').reduce((s, r) => s + r.valor, 0)), hint: `${t.filter((r) => r.status === 'pendente').length} ${qtd(t.filter((r) => r.status === 'pendente').length, 'pedido', 'pedidos')}`, tone: 'orange' },
    { label: 'A pagar', value: brlCurto(t.filter((r) => r.status === 'aprovado').reduce((s, r) => s + r.valor, 0)), hint: 'já aprovados', tone: 'blue' },
    { label: 'Pagos no mês', value: brlCurto(t.filter((r) => r.status === 'pago' && noMesAtual(r.pago_em || r.data)).reduce((s, r) => s + r.valor, 0)), hint: 'reembolsados', tone: 'green' },
    { label: 'Não aprovados', value: t.filter((r) => r.status === 'reprovado').length, hint: 'no histórico', tone: 'gray' },
  ],
  linha: (r) => ({
    lead: { iniciais: iniciais(r.colaborador_id) },
    titulo: titulo(r),
    sub: `${nomeColaborador(r.colaborador_id)} · ${r.categoria} · ${r.data}`,
    tags: [{ texto: ESTADOS_REEMBOLSO[r.status][0], tone: ESTADOS_REEMBOLSO[r.status][1], dot: r.status === 'pendente' }],
    valor: { texto: brlCurto(r.valor), classe: 'despesa' },
  }),
  detalhe: (r) => [
    ['Quem pediu', nomeColaborador(r.colaborador_id)], ['Categoria', r.categoria], ['Valor', brlCurto(r.valor)], ['Data do gasto', r.data],
    ['Situação', ESTADOS_REEMBOLSO[r.status][0]], r.decidido_por && ['Decidido por', r.decidido_por], r.motivo && ['Motivo', r.motivo],
    r.lancamento_id && ['No financeiro', store.get('lancamentos', r.lancamento_id)?.pago ? 'pago' : 'conta a pagar criada'],
  ],
  acoes: (r, { onAviso }) => {
    if (r.status === 'pendente') {
      return [
        { label: 'Aprovar', Icon: Check, onClick: () => aprovar(r, onAviso) },
        { label: 'Recusar', Icon: X, quiet: true, onClick: () => recusar(r, onAviso) },
      ];
    }
    if (r.status === 'aprovado') {
      return [{
        label: 'Marcar como pago', Icon: Banknote,
        onClick: () => {
          if (r.lancamento_id) store.update('lancamentos', r.lancamento_id, { pago: true });
          store.update('reembolsos', r.id, { status: 'pago', pago_em: hojeBR() });
          onAviso('Reembolso pago.');
        },
      }];
    }
    return [];
  },
  podeEditar: (r) => r.status === 'pendente',
  // Original: decidido pode ser excluído; pendente vira "Recusar". Aprovado com conta criada fica, para não sobrar conta órfã.
  podeApagar: (r) => r.status === 'pendente' || r.status === 'reprovado',
  apagar: { rotulo: 'Excluir', confirmar: 'Sim, excluir', aviso: 'Pedido excluído.' },
  campos: (f) => [
    { k: 'colaborador_id', l: 'Quem pagou?', t: 'select', opcoes: () => opColaboradores(), meia: true },
    { k: 'categoria', l: 'Categoria', t: 'cadastro', tipo: 'categoria_reembolso', meia: true },
    { k: 'valor', l: 'Quanto foi?', t: 'dinheiro', obrigatorio: true, erro: 'Diga o valor.', meia: true },
    { k: 'data', l: 'Quando?', t: 'data', meia: true },
    { k: 'descricao', l: 'Com o que foi o gasto?', t: 'texto', placeholder: 'Ex.: Internet do home office — maio' },
  ],
  form: {
    titulo: 'Pedir reembolso', descricao: 'Guarde o comprovante: o financeiro pode pedir.', acao: 'Enviar pedido',
    tituloEditar: () => 'Editar pedido',
    padrao: () => ({ colaborador_id: CURRENT_USER.colaborador_id, categoria: categorias()[0], data: hojeBR(), status: 'pendente' }),
    validar: (f) => {
      const v = Number(String(f.valor).replace(/\./g, '').replace(',', '.'));
      return { valor: v <= 0 && f.valor !== '' ? 'O valor precisa ser maior que zero.' : v > limite() ? `Acima do limite de ${brlCurto(limite())} por pedido.` : null };
    },
    aoCriar: (r) => avisar('aprovacao', { titulo: `${nomeColaborador(r.colaborador_id)} pediu reembolso`, detalhe: `${titulo(r)} — ${brlCurto(r.valor)}`, categoria: 'Aprovações', prioridade: 'atencao', rota: `reembolsos/${r.id}` }),
    avisoCriado: () => 'Pedido enviado para aprovação.',
  },
  // Exportação da lista, como o CrudListView do original (exige o patch `exportar` na TelaRegistros).
  exportar: {
    arquivo: 'reembolsos.csv',
    colunas: [
      { rotulo: 'Pessoa', valor: (r) => nomeColaborador(r.colaborador_id) }, { rotulo: 'Categoria', valor: 'categoria' },
      { rotulo: 'Descrição', valor: 'descricao' }, { rotulo: 'Valor', valor: (r) => brlCurto(r.valor) },
      { rotulo: 'Data', valor: 'data' }, { rotulo: 'Situação', valor: (r) => ESTADOS_REEMBOLSO[r.status]?.[0] || r.status },
    ],
  },
  dock: {
    contexto: (v, sel) => (sel ? { title: `${brlCurto(sel.valor)} — ${nomeColaborador(sel.colaborador_id)}`, subtitle: ESTADOS_REEMBOLSO[sel.status][0] } : { title: `${v.length} pedidos`, subtitle: 'na lista' }),
    acao: { Icon: Plus, title: 'Pedir reembolso', subtitle: 'Gasto, valor e data' },
  },
};

export default function Reembolsos(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}
