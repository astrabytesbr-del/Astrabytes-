import React from 'react';
import { Receipt, Send, Banknote, Ban, Plus } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { brlCurto, brl } from '../../neo';
import { store, nomeCliente, iniciaisDe } from '../../dados/store.js';
import { opClientes } from '../../app/opcoes.js';
import { hojeBR, dataRelativa, quando, diasAte, cmpData, noMesAtual } from '../../dados/datas.js';
import { lerDecimal } from '../../neo/mascaras.js';
import { pode, PERM, SEM_PERMISSAO, baixar, contaPadrao } from './regras.js';
import { qtd } from '../../dados/texto.js';

/* Faturamento: rascunho → emitida → paga (ou cancelada).
   Fatura não se apaga — cancela, e o histórico fica. Pagar
   gera a entrada no caixa (lançamento recebido) na hora. A
   emissão fiscal de verdade roda no servidor (certificado A1).
   Se a fatura já tem um título em A receber (veio de uma
   assinatura), pagar quita esse título — nada entra duas vezes.
   Emitir e registrar pagamento pedem permissão de lançar
   (o "fatura:emitir" do RainByte).
   Emitir já põe o título em A receber (como o gerarFaturas do
   original faz com fatura + conta a receber): a cobrança entra
   no fluxo de caixa no vencimento, sem esperar o pagamento. */

export const ESTADOS_FATURA = {
  rascunho: ['Rascunho', 'gray'],
  emitida: ['Emitida', 'blue'],
  paga: ['Paga', 'green'],
  cancelada: ['Cancelada', 'gray'],
};

const vencida = (f) => f.status === 'emitida' && diasAte(f.vencimento) < 0;

/** Título em A receber da fatura emitida — um só por fatura. */
function lancarTitulo(f) {
  const existente = f.lancamento_id && store.get('lancamentos', f.lancamento_id);
  if (existente && !existente.estornado) return existente;
  const l = store.insert('lancamentos', {
    descricao: `${f.itens} — ${nomeCliente(f.cliente_id)} (${f.codigo})`, tipo: 'receita', valor: f.valor, data: f.vencimento || hojeBR(),
    pago: false, cliente_id: f.cliente_id, categoria: 'Serviço', conta: contaPadrao(), fatura_id: f.id,
  });
  store.update('faturas', f.id, { lancamento_id: l.id });
  return l;
}

function registrarPagamento(f, onAviso) {
  if (!pode(PERM.lancar)) { onAviso(SEM_PERMISSAO); return; }
  const titulo = f.lancamento_id && store.get('lancamentos', f.lancamento_id);
  if (titulo && !titulo.estornado) {
    if (!titulo.pago) baixar(titulo, { data: hojeBR() });
    store.update('faturas', f.id, { status: 'paga', pago_em: hojeBR() });
    onAviso('Pago. O título em A receber foi quitado.');
    return;
  }
  store.update('faturas', f.id, { status: 'paga', pago_em: hojeBR() });
  const l = store.insert('lancamentos', {
    descricao: `${f.itens} — ${nomeCliente(f.cliente_id)} (${f.codigo})`, tipo: 'receita', valor: f.valor, data: hojeBR(),
    pago: true, pago_em: hojeBR(), cliente_id: f.cliente_id, categoria: 'Serviço', conta: contaPadrao(), fatura_id: f.id,
  });
  store.update('faturas', f.id, { lancamento_id: l.id });
  onAviso('Pago. A entrada já está no caixa.');
}

const cfg = {
  colecao: 'faturas',
  depende: ['clientes', 'lancamentos', 'settings'],
  nomePlural: 'faturas',
  objetivo: (t) => `${brlCurto(t.filter((f) => f.status === 'emitida').reduce((s, f) => s + f.valor, 0))} emitidos esperando pagamento`,
  busca: (f) => `${f.codigo} ${nomeCliente(f.cliente_id)} ${f.itens}`,
  abas: [
    { id: 'abertas', label: 'Em aberto', Icon: Receipt, filtro: (f) => ['rascunho', 'emitida'].includes(f.status) },
    { id: 'todas', label: 'Todas', Icon: Receipt, filtro: () => true },
  ],
  chips: [{ id: 'vencidas', label: 'Vencidas', filtro: vencida }],
  ordenar: cmpData('vencimento', false),
  metricas: (t) => [
    { label: 'A receber', value: brlCurto(t.filter((f) => f.status === 'emitida').reduce((s, f) => s + f.valor, 0)), hint: `${t.filter((f) => f.status === 'emitida').length} ${qtd(t.filter((f) => f.status === 'emitida').length, 'emitida', 'emitidas')}`, tone: 'blue' },
    { label: 'Vencidas', value: t.filter(vencida).length, hint: brlCurto(t.filter(vencida).reduce((s, f) => s + f.valor, 0)), tone: t.some(vencida) ? 'coral' : 'green' },
    { label: 'Pago no mês', value: brlCurto(t.filter((f) => f.status === 'paga' && noMesAtual(f.pago_em || f.vencimento)).reduce((s, f) => s + f.valor, 0)), hint: 'já no caixa', tone: 'green' },
    { label: 'Rascunhos', value: t.filter((f) => f.status === 'rascunho').length, hint: 'falta emitir', tone: 'gray' },
  ],
  linha: (f) => ({
    lead: { iniciais: iniciaisDe(nomeCliente(f.cliente_id)) },
    titulo: nomeCliente(f.cliente_id),
    sub: `${f.codigo} · ${f.tipo} · vence ${f.vencimento}`,
    tags: [vencida(f) ? { texto: 'Vencida', tone: 'coral', dot: true } : { texto: ESTADOS_FATURA[f.status][0], tone: ESTADOS_FATURA[f.status][1] }],
    valor: { texto: brlCurto(f.valor), classe: f.status === 'cancelada' ? '' : 'receita' },
  }),
  detalhe: (f, { onIr }) => [
    ['Cliente', <button type="button" className="nc-link" onClick={() => onIr(`clientes/${f.cliente_id}`)}>{nomeCliente(f.cliente_id)}</button>],
    ['Número', f.codigo], ['Documento', f.tipo], ['O que foi cobrado', f.itens], ['Valor', brlCurto(f.valor)],
    ['Emissão', f.emissao], ['Vencimento', `${f.vencimento} · ${quando(f.vencimento)}`],
    ['Situação', vencida(f) ? 'Emitida e vencida' : ESTADOS_FATURA[f.status][0]],
    f.pago_em && ['Pago em', f.pago_em],
    f.lancamento_id && ['No caixa', <button type="button" className="nc-link" onClick={() => onIr(`lancamentos/${f.lancamento_id}`)}>ver o lançamento</button>],
  ],
  acoes: (f, { onAviso }) => [
    f.status === 'rascunho' && {
      label: 'Emitir', Icon: Send,
      onClick: () => {
        if (!pode(PERM.lancar)) { onAviso(SEM_PERMISSAO); return; }
        const emitida = store.update('faturas', f.id, { status: 'emitida', emissao: hojeBR() });
        lancarTitulo(emitida);
        onAviso(`${f.codigo} emitida e lançada em A receber. A nota fiscal sai pelo servidor.`);
      },
    },
    f.status === 'emitida' && {
      label: 'Registrar pagamento', Icon: Banknote,
      onClick: () => registrarPagamento(f, onAviso),
    },
    ['rascunho', 'emitida'].includes(f.status) && {
      label: 'Cancelar', Icon: Ban, quiet: true,
      onClick: () => {
        store.update('faturas', f.id, { status: 'cancelada' });
        // O título em aberto que nasceu com ela deixa de ser cobrado.
        const t = f.lancamento_id && store.get('lancamentos', f.lancamento_id);
        if (t && !t.pago && !t.estornado) store.remove('lancamentos', t.id);
        onAviso(`${f.codigo} cancelada. O histórico fica.`);
      },
    },
  ],
  podeEditar: (f) => f.status === 'rascunho',
  // Rascunho e cancelada podem sair da lista; paga, não (tem dinheiro no caixa).
  podeApagar: (f) => ['rascunho', 'cancelada'].includes(f.status),
  apagar: { descricao: () => 'Sai da lista de faturas. Isso não volta atrás.' },
  campos: [
    { k: 'cliente_id', l: 'Para qual cliente?', t: 'select', opcoes: () => opClientes(), obrigatorio: true },
    { k: 'codigo', l: 'Qual o número?', t: 'texto', meia: true, ajuda: 'Sugerimos o próximo. Troque se a nota já tiver número.' },
    { k: 'tipo', l: 'Documento', t: 'select', opcoes: ['NFS-e', 'NF-e', 'Boleto', 'Recibo'], meia: true },
    { k: 'itens', l: 'O que está sendo cobrado?', t: 'texto', placeholder: 'Ex.: Mensalidade RainERP — outubro' },
    { k: 'valor', l: 'Valor', t: 'dinheiro', obrigatorio: true, meia: true },
    { k: 'vencimento', l: 'Vencimento', t: 'data', meia: true },
  ],
  form: {
    titulo: 'Nova fatura', descricao: 'Entra como rascunho. Você confere e emite.', acao: 'Criar rascunho',
    dock: 'Nova fatura', dockSub: 'Cliente, valor e vencimento',
    padrao: () => ({
      cliente_id: store.list('clientes')[0]?.id, emissao: hojeBR(), status: 'rascunho', codigo: store.proximoCodigo('faturas', 'NFS'),
      vencimento: dataRelativa(Number(store.settings().financeiro?.vencDias) || 15),
      tipo: store.settings().financeiro?.notaTipo || 'NFS-e',
    }),
    validar: (f) => ({
      valor: f.valor !== '' && !(lerDecimal(f.valor) > 0) ? 'Informe um valor maior que zero.' : null,
      codigo: f.codigo && store.list('faturas').some((x) => x.id !== f.id && x.codigo === f.codigo.trim()) ? 'Já existe uma fatura com esse número.' : null,
    }),
    preparar: (d, o) => ({ ...d, itens: d.itens || 'Fatura avulsa', codigo: d.codigo || o?.codigo || store.proximoCodigo('faturas', 'NFS') }),
    avisoCriado: (f) => `${f.codigo} criada como rascunho.`,
  },
  // Exportar (ExportModal do FaturamentoView) — a TelaRegistros mostra o botão de CSV.
  exportar: {
    arquivo: 'faturas',
    colunas: [
      { rotulo: 'Número', valor: 'codigo' }, { rotulo: 'Cliente', valor: (f) => nomeCliente(f.cliente_id) }, { rotulo: 'Documento', valor: 'tipo' },
      { rotulo: 'Valor', valor: (f) => brl(f.valor) }, { rotulo: 'Emissão', valor: 'emissao' }, { rotulo: 'Vencimento', valor: 'vencimento' },
      { rotulo: 'Situação', valor: (f) => (vencida(f) ? 'Vencida' : ESTADOS_FATURA[f.status][0]) },
    ],
  },
  dock: {
    contexto: (v, sel) => (sel ? { title: `${sel.codigo} — ${brlCurto(sel.valor)}`, subtitle: `${nomeCliente(sel.cliente_id)} · ${ESTADOS_FATURA[sel.status][0]}` } : { title: `${v.length} faturas`, subtitle: 'na lista' }),
    acao: { Icon: Plus, title: 'Nova fatura', subtitle: 'Cliente, valor e vencimento' },
  },
};

export default function Faturamento(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}
