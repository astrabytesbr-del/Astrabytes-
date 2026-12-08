import React from 'react';
import { TrendingDown, Check, X, Plus } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { lerDecimal } from '../../neo/mascaras.js';
import { brlCurto, brl } from '../../neo';
import { store, nomeColaborador, iniciais, CURRENT_USER } from '../../dados/store.js';
import { opColaboradores } from '../../app/opcoes.js';
import { comNovo } from '../../neo/cadastroRapido.js';
import { hojeBR, dataRelativa, cmpData, noMesAtual } from '../../dados/datas.js';
import { opCategorias, contaPadrao, pode, PERM, SEM_PERMISSAO } from './regras.js';
import { qtd } from '../../dados/texto.js';

/* Despesas: gasto operacional com aprovação. Até o limite de
   Configurações → Financeiro, nasce aprovada; acima, espera.
   Aprovada vira conta a pagar no caixa (automação do RainByte:
   expenses.setStatus → payables.create) e quem pediu é avisado.
   Aprovar e recusar pedem permissão de aprovar (despesa:aprovar);
   quem decidiu fica registrado como aprovador. */

export const ESTADOS_DESPESA = { pendente: ['Esperando aprovação', 'orange'], aprovada: ['Aprovada', 'green'], reprovada: ['Não aprovada', 'coral'] };

const limite = () => Number(store.settings().financeiro?.despLimite) || 1000;

/* Categorias de gasto que o RainByte já usava, somadas às do cadastro. */
const CATEGORIAS_GASTO = ['Software', 'Equipamento', 'Viagem', 'Escritório', 'Treinamento'];
const opCategoriasGasto = (atual) => comNovo([...CATEGORIAS_GASTO.map((n) => ({ value: n, label: n })), ...opCategorias('despesa', atual)]
  .filter((o, i, a) => a.findIndex((x) => x.value === o.value) === i), 'cadastro:categoria_financeira');

function virarContaAPagar(d, aprovador = 'aprovação automática') {
  if (d.lancamento_id) return;
  const l = store.insert('lancamentos', {
    descricao: d.descricao || `Despesa: ${d.categoria}`, tipo: 'despesa', valor: d.valor, data: dataRelativa(7), pago: false,
    cliente_id: null, fornecedor: nomeColaborador(d.solicitante_id), categoria: d.categoria, conta: contaPadrao(), despesa_id: d.id,
  });
  store.update('despesas', d.id, { status: 'aprovada', lancamento_id: l.id, aprovador });
}

function decidir(d, aprovar, onAviso) {
  if (!pode(PERM.aprovar)) { onAviso(SEM_PERMISSAO); return; }
  if (aprovar) {
    virarContaAPagar(d, CURRENT_USER.nome);
    store.notificar({ titulo: 'Sua despesa foi aprovada', detalhe: `${d.descricao} — ${brlCurto(d.valor)}`, categoria: 'Financeiro', rota: `despesas/${d.id}` });
    onAviso('Aprovada. Virou conta a pagar.');
  } else {
    store.update('despesas', d.id, { status: 'reprovada', aprovador: CURRENT_USER.nome });
    onAviso('Despesa recusada.');
  }
}

const cfg = {
  colecao: 'despesas',
  depende: ['colaboradores', 'settings', 'lancamentos'],
  nomePlural: 'despesas',
  objetivo: () => `Até ${brlCurto(limite())} a despesa já nasce aprovada.`,
  busca: (d) => `${d.descricao} ${d.categoria} ${nomeColaborador(d.solicitante_id)}`,
  abas: [
    { id: 'aprovar', label: 'Para aprovar', Icon: TrendingDown, filtro: (d) => d.status === 'pendente' },
    { id: 'todas', label: 'Todas', Icon: TrendingDown, filtro: () => true },
  ],
  ordenar: cmpData('data'),
  metricas: (t) => [
    { label: 'Para aprovar', value: brlCurto(t.filter((d) => d.status === 'pendente').reduce((s, d) => s + d.valor, 0)), hint: `${t.filter((d) => d.status === 'pendente').length} ${qtd(t.filter((d) => d.status === 'pendente').length, 'pedido', 'pedidos')}`, tone: 'orange' },
    { label: 'Aprovadas no mês', value: brlCurto(t.filter((d) => d.status === 'aprovada' && noMesAtual(d.data)).reduce((s, d) => s + d.valor, 0)), hint: 'viraram conta a pagar', tone: 'green' },
    { label: 'Não aprovadas', value: t.filter((d) => d.status === 'reprovada').length, hint: 'no histórico', tone: 'gray' },
    { label: 'Limite automático', value: brlCurto(limite()), hint: 'Configurações → Financeiro', tone: 'blue' },
  ],
  linha: (d) => ({
    lead: { iniciais: iniciais(d.solicitante_id) },
    titulo: d.descricao,
    sub: `${d.categoria} · ${nomeColaborador(d.solicitante_id)} · ${d.data}`,
    tags: [{ texto: ESTADOS_DESPESA[d.status][0], tone: ESTADOS_DESPESA[d.status][1], dot: d.status === 'pendente' }],
    valor: { texto: brlCurto(d.valor), classe: 'despesa' },
  }),
  detalhe: (d) => [
    ['Descrição', d.descricao], ['Categoria', d.categoria], ['Valor', brlCurto(d.valor)], ['Quem pediu', nomeColaborador(d.solicitante_id)],
    ['Data', d.data], ['Situação', ESTADOS_DESPESA[d.status][0]], d.aprovador && ['Quem decidiu', d.aprovador], d.motivo && ['Motivo', d.motivo],
    d.lancamento_id && ['No caixa', store.get('lancamentos', d.lancamento_id)?.pago ? 'paga' : 'conta a pagar criada'],
  ],
  acoes: (d, { onAviso }) => (d.status === 'pendente' ? [
    { label: 'Aprovar', Icon: Check, onClick: () => decidir(d, true, onAviso) },
    { label: 'Recusar', Icon: X, quiet: true, onClick: () => decidir(d, false, onAviso) },
  ] : []),
  podeEditar: (d) => d.status === 'pendente',
  apagar: {
    descricao: (d) => (d.lancamento_id && !store.get('lancamentos', d.lancamento_id)?.pago
      ? 'A despesa sai da lista e a conta a pagar que ela gerou também. Isso não volta atrás.'
      : 'A despesa sai da lista. O que já foi pago continua no caixa. Isso não volta atrás.'),
    executar: (d) => {
      const l = d.lancamento_id && store.get('lancamentos', d.lancamento_id);
      if (l && !l.pago && !l.estornado) store.remove('lancamentos', l.id);
      store.remove('despesas', d.id);
    },
    aviso: 'Despesa apagada.',
  },
  campos: [
    // O NovaDespesaModal do RainByte não tinha descrição (só solicitante, categoria e valor):
    // aqui ela é opcional e, vazia, vira "Despesa: <categoria>".
    { k: 'descricao', l: 'Com o que é o gasto?', t: 'texto', foco: true, placeholder: 'Opcional — ex.: licença do editor de vídeo' },
    { k: 'categoria', l: 'Categoria', t: 'select', opcoes: (f) => opCategoriasGasto(f.categoria), meia: true },
    { k: 'valor', l: 'Quanto?', t: 'dinheiro', obrigatorio: true, meia: true },
    { k: 'solicitante_id', l: 'Quem pede?', t: 'select', opcoes: () => opColaboradores(), meia: true, obrigatorio: true },
    { k: 'data', l: 'Quando?', t: 'data', meia: true },
  ],
  form: {
    titulo: 'Nova despesa', acao: 'Solicitar',
    get descricao() { return `Acima de ${brlCurto(limite())}, ela espera aprovação; até esse valor, já vira conta a pagar.`; },
    validar: (f) => ({ valor: f.valor !== '' && !(lerDecimal(f.valor) > 0) ? 'Informe um valor maior que zero.' : null }),
    padrao: () => ({ categoria: 'Software', solicitante_id: CURRENT_USER.colaborador_id, data: hojeBR(), status: 'pendente' }),
    preparar: (d) => ({ ...d, descricao: (d.descricao || '').trim() || `Despesa: ${d.categoria || 'sem categoria'}` }),
    aoCriar: (d) => {
      if (d.valor <= limite()) virarContaAPagar(d);
      else store.notificar({ titulo: `Despesa de ${brlCurto(d.valor)} para aprovar`, detalhe: d.descricao, categoria: 'Aprovações', prioridade: 'atencao', rota: `despesas/${d.id}` });
    },
    avisoCriado: (d) => (d.valor <= limite() ? 'Registrada e aprovada automaticamente.' : 'Registrada. Esperando aprovação.'),
  },
  exportar: {
    arquivo: 'despesas',
    colunas: [
      { rotulo: 'Quem pediu', valor: (d) => nomeColaborador(d.solicitante_id) }, { rotulo: 'Descrição', valor: 'descricao' }, { rotulo: 'Categoria', valor: 'categoria' },
      { rotulo: 'Valor', valor: (d) => brl(d.valor) }, { rotulo: 'Data', valor: 'data' }, { rotulo: 'Situação', valor: (d) => ESTADOS_DESPESA[d.status][0] },
      { rotulo: 'Quem decidiu', valor: (d) => d.aprovador || '' },
    ],
  },
  dock: {
    contexto: (v) => ({ title: `${v.length} despesas`, subtitle: `${brlCurto(v.reduce((s, d) => s + d.valor, 0))} na lista` }),
    acao: { Icon: Plus, title: 'Nova despesa', subtitle: 'Gasto, categoria e valor' },
  },
};

export default function Despesas(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}
