import React from 'react';
import { Pause, Play, Ban, Receipt } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { brlCurto, brl } from '../../neo';
import { store, nomeCliente, iniciaisDe } from '../../dados/store.js';
import { opClientes } from '../../app/opcoes.js';
import { lerBR, paraBR, diasAte, quando, hojeBR, dataRelativa } from '../../dados/datas.js';
import { pode, PERM, SEM_PERMISSAO, contaPadrao } from './regras.js';
import { qtd } from '../../dados/texto.js';

/* Assinaturas: a receita recorrente (MRR). "Gerar faturas"
   cria, de uma vez, as faturas das assinaturas que cobram nos
   próximos 7 dias e empurra a próxima cobrança um mês. Cada
   fatura nasce ligada ao seu título em A receber (como o
   gerarFaturas do RainByte: fatura + conta a receber) — pagar
   um quita o outro. Cancelar pede permissão de aprovar
   (o "fatura:cancelar" do original). */

export const ESTADOS_ASSINATURA = { ativa: ['Ativa', 'green'], suspensa: ['Suspensa', 'orange'], cancelada: ['Cancelada', 'gray'] };

const mrr = (t) => t.filter((a) => a.status === 'ativa').reduce((s, a) => s + a.valor, 0);
const proximoMes = (br) => { const d = lerBR(br) || new Date(); return paraBR(new Date(d.getFullYear(), d.getMonth() + 1, d.getDate())); };

function gerarFaturas({ onAviso }) {
  if (!pode(PERM.lancar)) { onAviso(SEM_PERMISSAO); return; }
  const devidas = store.list('assinaturas').filter((a) => a.status === 'ativa' && a.proxima && diasAte(a.proxima) <= 7);
  if (!devidas.length) { onAviso('Nenhuma assinatura cobra nos próximos 7 dias.'); return; }
  devidas.forEach((a) => {
    const f = store.insert('faturas', {
      codigo: store.proximoCodigo('faturas', 'NFS'), cliente_id: a.cliente_id, emissao: hojeBR(), vencimento: a.proxima,
      valor: a.valor, status: 'emitida', tipo: store.settings().financeiro?.notaTipo || 'NFS-e', itens: `${a.plano} — mensalidade`, assinatura_id: a.id,
    });
    const l = store.insert('lancamentos', {
      descricao: `Mensalidade ${a.plano} — ${nomeCliente(a.cliente_id)}`, tipo: 'receita', valor: a.valor, data: a.proxima, pago: false,
      cliente_id: a.cliente_id, categoria: 'Mensalidade', conta: contaPadrao(), fatura_id: f.id, assinatura_id: a.id,
    });
    store.update('faturas', f.id, { lancamento_id: l.id });
    store.update('assinaturas', a.id, { proxima: proximoMes(a.proxima) });
  });
  onAviso(`${devidas.length} ${qtd(devidas.length, 'fatura emitida', 'faturas emitidas')} e lançada(s) em A receber.`);
}

const cfg = {
  colecao: 'assinaturas',
  depende: ['clientes', 'faturas'],
  nomePlural: 'assinaturas',
  objetivo: (t) => `Receita recorrente de ${brlCurto(mrr(t))} por mês · ${brlCurto(mrr(t) * 12)} por ano`,
  busca: (a) => `${a.plano} ${nomeCliente(a.cliente_id)}`,
  chips: [
    { id: 'ativas', label: 'Ativas', filtro: (a) => a.status === 'ativa' },
    { id: 'semana', label: 'Cobram em 7 dias', filtro: (a) => a.status === 'ativa' && diasAte(a.proxima) <= 7 },
  ],
  ordenar: (a, b) => (diasAte(a.proxima) ?? 999) - (diasAte(b.proxima) ?? 999),
  metricas: (t) => {
    const ativas = t.filter((a) => a.status === 'ativa');
    const canceladas = t.filter((a) => a.status === 'cancelada').length;
    return [
      { label: 'Receita recorrente', value: brlCurto(mrr(t)), hint: 'por mês', tone: 'gold' },
      { label: 'Ticket médio', value: brlCurto(ativas.length ? mrr(t) / ativas.length : 0), hint: `${ativas.length} assinaturas ativas`, tone: 'blue' },
      { label: 'Cancelamento', value: `${t.length ? Math.round((canceladas / t.length) * 100) : 0}%`, hint: `${canceladas} ${qtd(canceladas, 'cancelada', 'canceladas')}`, tone: canceladas ? 'orange' : 'green' },
      { label: 'Cobram em 7 dias', value: ativas.filter((a) => diasAte(a.proxima) <= 7).length, hint: 'prontas para faturar', tone: 'teal' },
    ];
  },
  linha: (a) => ({
    lead: { iniciais: iniciaisDe(nomeCliente(a.cliente_id)) },
    titulo: nomeCliente(a.cliente_id),
    sub: `${a.plano}${a.status === 'ativa' ? ` · próxima cobrança ${quando(a.proxima)}` : ''}`,
    tags: [{ texto: ESTADOS_ASSINATURA[a.status][0], tone: ESTADOS_ASSINATURA[a.status][1] }],
    valor: { texto: `${brlCurto(a.valor)}/mês`, classe: a.status === 'ativa' ? 'receita' : '' },
  }),
  detalhe: (a) => [
    ['Cliente', nomeCliente(a.cliente_id)], ['Plano', a.plano], ['Valor', `${brlCurto(a.valor)} por mês`],
    ['Desde', a.inicio], a.cancelada_em && ['Cancelada em', a.cancelada_em], ['Próxima cobrança', a.proxima ? `${a.proxima} · ${quando(a.proxima)}` : '—'],
    ['Situação', ESTADOS_ASSINATURA[a.status][0]],
    ['Faturas geradas', store.list('faturas').filter((f) => f.assinatura_id === a.id).length],
  ],
  acoes: (a, { onAviso }) => [
    a.status === 'ativa' && { label: 'Suspender', Icon: Pause, quiet: true, onClick: () => { store.update('assinaturas', a.id, { status: 'suspensa' }); onAviso('Suspensa. Não gera fatura até reativar.'); } },
    a.status === 'suspensa' && { label: 'Reativar', Icon: Play, onClick: () => { store.update('assinaturas', a.id, { status: 'ativa', proxima: a.proxima || dataRelativa(30) }); onAviso('Reativada.'); } },
    a.status !== 'cancelada' && {
      label: 'Cancelar', Icon: Ban, quiet: true,
      onClick: () => {
        if (!pode(PERM.aprovar)) { onAviso(SEM_PERMISSAO); return; }
        store.update('assinaturas', a.id, { status: 'cancelada', proxima: null, cancelada_em: hojeBR() });
        onAviso('Assinatura cancelada. A receita recorrente para de ser gerada.');
      },
    },
  ],
  apagar: { descricao: () => 'Sai da receita recorrente. As faturas já geradas continuam no Faturamento. Isso não volta atrás.' },
  campos: [
    { k: 'cliente_id', l: 'Qual cliente?', t: 'select', opcoes: () => opClientes(), obrigatorio: true },
    { k: 'plano', l: 'Qual plano?', t: 'texto', placeholder: 'Ex.: RainERP Profissional' },
    { k: 'valor', l: 'Valor por mês', t: 'dinheiro', obrigatorio: true, meia: true },
    { k: 'proxima', l: 'Primeira cobrança', t: 'data', meia: true },
  ],
  form: {
    titulo: 'Nova assinatura', descricao: 'Ela entra na receita recorrente e gera fatura todo mês.', acao: 'Ativar assinatura',
    padrao: () => ({ cliente_id: store.list('clientes')[0]?.id, plano: '', inicio: hojeBR(), proxima: dataRelativa(30), status: 'ativa' }),
    preparar: (d) => ({ ...d, plano: d.plano || 'Plano mensal' }),
    avisoCriado: () => 'Assinatura ativa.',
  },
  exportar: {
    arquivo: 'assinaturas',
    colunas: [
      { rotulo: 'Cliente', valor: (a) => nomeCliente(a.cliente_id) }, { rotulo: 'Plano', valor: 'plano' }, { rotulo: 'Valor por mês', valor: (a) => brl(a.valor) },
      { rotulo: 'Desde', valor: 'inicio' }, { rotulo: 'Próxima cobrança', valor: (a) => a.proxima || '' }, { rotulo: 'Situação', valor: (a) => ESTADOS_ASSINATURA[a.status][0] },
    ],
  },
  dock: {
    contexto: (v) => ({ title: `Receita recorrente — ${brlCurto(mrr(store.list('assinaturas')))}`, subtitle: `${v.length} na lista` }),
    acao: { Icon: Receipt, title: 'Gerar faturas', subtitle: 'Das que cobram em 7 dias', onClick: gerarFaturas },
  },
};

export default function Assinaturas(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}

