import React from 'react';
import { RefreshCw, Plus, Ban, PauseCircle, PlayCircle } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { brlCurto, brl } from '../../neo';
import { store, nomeCliente, nomeColaborador, iniciaisDe, CURRENT_USER } from '../../dados/store.js';
import { opClientes, opColaboradores } from '../../app/opcoes.js';
import { lerBR, paraBR, diasAte, quando, hojeBR, dataRelativa, cmpData } from '../../dados/datas.js';

/* Contratos: vigência e valor. "Vencendo" usa o prazo de
   Configurações → Comercial. Renovar empurra o fim em 12 meses
   e atualiza o fim de contrato do cliente — uma fonte só. */

const alerta = () => Number(store.settings().comercial?.ctrAlerta) || 30;

/* Situações do original: Ativo · Suspenso · Encerrado (aqui "vigente"). */
const ativo = (c) => !['encerrado', 'suspenso'].includes(c.status);

export function estadoContrato(c) {
  if (c.status === 'encerrado') return ['Encerrado', 'gray'];
  if (c.status === 'suspenso') return ['Suspenso', 'gray'];
  const n = diasAte(c.fim);
  if (n < 0) return ['Vencido', 'coral'];
  if (n <= alerta()) return [`Vence ${quando(c.fim)}`, 'orange'];
  return ['Vigente', 'green'];
}

function sincronizarCliente(c) {
  if (c.cliente_id && ativo(c)) store.update('clientes', c.cliente_id, { contrato_fim: c.fim });
}

const cfg = {
  colecao: 'contratos',
  depende: ['clientes', 'colaboradores', 'settings'],
  nomePlural: 'contratos',
  objetivo: (t) => {
    const vig = t.filter((c) => ativo(c) && diasAte(c.fim) >= 0);
    return `${vig.length} vigentes · ${brlCurto(vig.reduce((s, c) => s + (c.valor_mensal || 0), 0))} por mês`;
  },
  busca: (c) => `${c.codigo} ${nomeCliente(c.cliente_id)} ${c.tipo}`,
  chips: [
    { id: 'vencendo', label: 'Vencendo', filtro: (c) => ativo(c) && diasAte(c.fim) >= 0 && diasAte(c.fim) <= alerta() },
    { id: 'vigentes', label: 'Vigentes', filtro: (c) => ativo(c) && diasAte(c.fim) >= 0 },
    { id: 'suspensos', label: 'Suspensos', filtro: (c) => c.status === 'suspenso' },
    { id: 'encerrados', label: 'Encerrados', filtro: (c) => c.status === 'encerrado' },
  ],
  ordenar: cmpData('fim', false),
  metricas: (t) => {
    const vig = t.filter((c) => ativo(c) && diasAte(c.fim) >= 0);
    return [
      { label: 'Vigentes', value: vig.length, hint: 'em dia', tone: 'green' },
      { label: 'Vencendo', value: vig.filter((c) => diasAte(c.fim) <= alerta()).length, hint: `nos próximos ${alerta()} dias`, tone: 'orange' },
      { label: 'Receita mensal', value: brlCurto(vig.reduce((s, c) => s + (c.valor_mensal || 0), 0)), hint: 'contratada', tone: 'gold' },
      { label: 'Vencidos', value: t.filter((c) => ativo(c) && diasAte(c.fim) < 0).length, hint: 'renovar ou encerrar', tone: 'coral' },
    ];
  },
  linha: (c) => {
    const [txt, tone] = estadoContrato(c);
    return {
      lead: { iniciais: iniciaisDe(nomeCliente(c.cliente_id)) },
      titulo: nomeCliente(c.cliente_id),
      sub: `${c.codigo} · ${c.tipo} · até ${c.fim}`,
      tags: [{ texto: txt, tone, dot: tone === 'orange' || tone === 'coral' }],
      valor: { texto: c.valor_mensal ? `${brlCurto(c.valor_mensal)}/mês` : brlCurto(c.valor_total || 0) },
    };
  },
  detalhe: (c, { onIr }) => [
    ['Cliente', <button type="button" className="nc-link" onClick={() => onIr(`clientes/${c.cliente_id}`)}>{nomeCliente(c.cliente_id)}</button>],
    ['Número', c.codigo], ['Tipo', c.tipo], ['Vigência', `${c.inicio} a ${c.fim}`], ['Situação', estadoContrato(c)[0]],
    ['Valor', c.valor_mensal ? `${brlCurto(c.valor_mensal)} por mês` : `${brlCurto(c.valor_total || 0)} no total`],
    ['Responsável', nomeColaborador(c.responsavel_id)],
  ],
  acoes: (c, { onAviso }) => [
    // Registro antigo pode vir com status vazio ou 'ativo' — vale como vigente.
    ativo(c) && {
      label: 'Suspender', Icon: PauseCircle, quiet: true,
      onClick: () => { store.update('contratos', c.id, { status: 'suspenso' }); onAviso('Contrato suspenso. Ele sai da receita contratada até voltar.'); },
    },
    c.status === 'suspenso' && {
      label: 'Reativar', Icon: PlayCircle,
      onClick: () => { const salvo = store.update('contratos', c.id, { status: 'vigente' }); sincronizarCliente(salvo); onAviso('Contrato reativado.'); },
    },
    c.status !== 'encerrado' && {
      label: 'Encerrar', Icon: Ban, quiet: true,
      onClick: () => { store.update('contratos', c.id, { status: 'encerrado' }); onAviso('Contrato encerrado. Continua no histórico.'); },
    },
    ativo(c) && {
      label: 'Renovar por 12 meses', Icon: RefreshCw,
      onClick: () => {
        const base = diasAte(c.fim) < 0 ? new Date() : lerBR(c.fim);
        const fim = paraBR(new Date(base.getFullYear() + 1, base.getMonth(), base.getDate()));
        const salvo = store.update('contratos', c.id, { fim });
        sincronizarCliente(salvo);
        onAviso(`Renovado até ${fim}.`);
      },
    },
  ],
  campos: [
    { k: 'cliente_id', l: 'Qual cliente?', t: 'select', novo: 'clientes', opcoes: (f) => (f.cliente_id && !opClientes().some((o) => o.value === f.cliente_id) ? [...opClientes('Escolha o cliente'), { value: f.cliente_id, label: nomeCliente(f.cliente_id) }] : opClientes('Escolha o cliente')), obrigatorio: true, erro: 'Escolha o cliente do contrato.' },
    { k: 'tipo', l: 'Que tipo?', t: 'cadastro', tipo: 'tipo_contrato', meia: true },
    { k: 'responsavel_id', l: 'Quem cuida?', t: 'select', opcoes: () => opColaboradores(), meia: true },
    { k: 'inicio', l: 'Começa em', t: 'data', meia: true },
    { k: 'fim', l: 'Termina em', t: 'data', meia: true },
    { k: 'valor_mensal', l: 'Valor por mês', t: 'dinheiro', ajuda: 'Zero se for um valor fechado.', meia: true },
    { k: 'valor_total', l: 'Valor fechado', t: 'dinheiro', ajuda: 'Para implantação ou consultoria.', meia: true },
    { k: 'status', l: 'Em que situação?', t: 'segmentado', opcoes: [{ value: 'vigente', label: 'Vigente' }, { value: 'suspenso', label: 'Suspenso' }, { value: 'encerrado', label: 'Encerrado' }] },
  ],
  form: {
    titulo: 'Novo contrato', descricao: 'O fim do contrato também aparece na ficha do cliente.', acao: 'Registrar contrato',
    dock: 'Novo contrato', dockSub: 'Cliente, vigência e valor',
    padrao: () => ({ cliente_id: '', tipo: 'Licença + suporte', responsavel_id: CURRENT_USER.colaborador_id, inicio: hojeBR(), fim: dataRelativa(365), status: 'vigente' }),
    validar: (f) => ({ fim: lerBR(f.fim) && lerBR(f.inicio) && lerBR(f.fim) < lerBR(f.inicio) ? 'O fim precisa ser depois do começo.' : null }),
    preparar: (d, o) => ({ ...d, ...(o ? {} : { codigo: store.proximoCodigo('contratos', 'CTR') }) }),
    aoCriar: (c) => sincronizarCliente(c),
    aoEditar: (c) => sincronizarCliente(c),
    avisoCriado: (c) => `${c.codigo} registrado.`,
  },
  // Excluir de verdade (ContratosView). Para tirar da receita sem perder o histórico, use Encerrar.
  apagar: { rotulo: 'Excluir', titulo: (c) => `Excluir o contrato ${c.codigo} de ${nomeCliente(c.cliente_id)}?`, descricao: () => 'Ele some do histórico. Se o cliente só parou, prefira Encerrar. Isso não volta atrás.', confirmar: 'Sim, excluir', manter: 'Não, manter', aviso: 'Contrato excluído.' },
  exportar: {
    arquivo: 'contratos',
    colunas: [
      { rotulo: 'Número', valor: 'codigo' }, { rotulo: 'Cliente', valor: (c) => nomeCliente(c.cliente_id) }, { rotulo: 'Tipo', valor: 'tipo' },
      { rotulo: 'Início', valor: 'inicio' }, { rotulo: 'Fim', valor: 'fim' },
      { rotulo: 'Valor por mês', valor: (c) => (c.valor_mensal ? brl(c.valor_mensal) : '') }, { rotulo: 'Valor fechado', valor: (c) => (c.valor_total ? brl(c.valor_total) : '') },
      { rotulo: 'Situação', valor: (c) => estadoContrato(c)[0] },
    ],
  },
  dock: {
    contexto: (v, sel) => (sel ? { title: nomeCliente(sel.cliente_id), subtitle: `${sel.codigo} · ${estadoContrato(sel)[0]}` } : { title: `${v.length} contratos`, subtitle: 'vigência e valor' }),
    acao: { Icon: Plus, title: 'Novo contrato', subtitle: 'Cliente, vigência e valor' },
  },
};

export default function Contratos(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}

