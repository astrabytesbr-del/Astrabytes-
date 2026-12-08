import React, { useMemo, useRef, useState } from 'react';
import {
  Wallet, Plus, TrendingUp, TrendingDown, Pencil, Trash2, CalendarRange, CalendarDays, Undo2,
  Landmark, FileUp, Download, CheckCheck, Repeat, ArrowLeftRight, Eraser,
} from 'lucide-react';
import {
  NcStage, NcScreenTitle, NcPanel, NcTabs, NcSearch, NcChip, NcSpacer, NcButton,
  NcMetrics, NcMetric, NcList, NcRow, NcTag, NcEmpty, NcDock, NcModal, NcSelect, NcKv, NcSection, brlCurto, brl,
} from '../neo';
import { NcTexto, NcTextoLongo, NcDinheiro, NcData, NcSegmentado } from '../neo/NcFields.jsx';
import { NcMore } from '../neo/NcMore.jsx';
import { lerDecimal, formatarDecimal } from '../neo/mascaras.js';
import { useCollection, useDependencias, store, nomeCliente, lancamentoVencido, doMes } from '../dados/store.js';
import { hojeBR, quando, nomeDoMes, chaveBR, diasAte } from '../dados/datas.js';
import { opClientes } from '../app/opcoes.js';
import BotaoFluxo, { SugestaoFluxo } from '../app/fluxos/BotaoFluxo.jsx';
import { baixarCsv } from '../app/exportar.js';
import {
  opCategorias, opContas, opFormas, opFornecedores, contaPadrao, formaPadrao, pode, PERM, SEM_PERMISSAO,
  ativos, totais, efetivo, saldoEmCaixa, baixar, reabrir, estornar, lancarComParcelas, doOrcaone,
  lerOfx, analisarOfx, aplicarOfx, ehTransferencia, transferir, saldoPorConta, valorPagoDepoisDaEdicao,
  zerarFinanceiro,
} from './financeiro/regras.js';
import { qtd } from '../dados/texto.js';

/* Uma tela, três recortes — #/lancamentos, #/receber, #/pagar.
   É a mesma lista com o filtro de partida diferente: quem abre
   "A receber" quer saber quem deve, não ler o extrato.

   Paridade com o RainByte (FinLancamentosPanel, FinTitulosPanel,
   ContaModal, BaixaModal, FinConciliacaoPanel, OfxImportModal):
   o lançamento é o título; a baixa leva juros, desconto, conta e
   forma; lançamento realizado não se apaga — estorna; e a aba
   Conciliação bate os lançamentos com o extrato OFX do banco.
   No RainByte o lançamento avulso nascia "A Receber"/"A Pagar"
   (createLancamento do App), mas esse status não mexia em saldo
   nenhum — era só rótulo. Aqui a pergunta "Já recebeu/pagou?" é
   explícita: em Lançamentos ela começa em "sim" (o caso comum é
   registrar o que já aconteceu); em A receber e A pagar, em
   "não". A transferência entre contas (TransferModal) mexe no
   saldo das contas e fica fora de entradas e saídas.
   O ZERAR do FinanceView mora no "mais ações" de Lançamentos. */

const RECORTES = {
  lancamentos: { titulo: 'Lançamentos', objetivo: `${nomeDoMes()} — tudo que entrou e saiu.`, tipo: '', abertos: false },
  receber: { titulo: 'A receber', objetivo: 'Quem ainda vai pagar, do vencido para o mais distante.', tipo: 'receita', abertos: true },
  pagar: { titulo: 'A pagar', objetivo: 'O que vence, para não pagar juros.', tipo: 'despesa', abertos: true },
};

const ABAS = [
  { id: 'mes', label: 'Este mês', Icon: CalendarDays },
  { id: 'tudo', label: 'Todos os meses', Icon: CalendarRange },
];
const ABA_CONCILIACAO = { id: 'conciliacao', label: 'Conciliação', Icon: CheckCheck };

const situacao = (l) => {
  if (l.estornado) return { texto: 'Estornado', tone: 'gray' };
  if (ehTransferencia(l)) return { texto: 'Transferido', tone: 'blue' };
  if (l.pago) return { texto: l.tipo === 'receita' ? 'Recebido' : 'Pago', tone: 'green' };
  return lancamentoVencido(l) ? { texto: 'Vencido', tone: 'coral' } : { texto: 'Em aberto', tone: 'orange' };
};

export default function Lancamentos({ nav, onAviso, onIr, canal, param }) {
  const lancamentos = useCollection('lancamentos');
  useDependencias(['clientes', 'cadastros', 'papeis', 'settings', 'faturas']);
  const recorte = RECORTES[canal.id] || RECORTES.lancamentos;
  const titulos = Boolean(recorte.tipo);
  const abas = titulos ? ABAS : [...ABAS, ABA_CONCILIACAO];

  const vazio = (tipo = recorte.tipo || 'receita') => ({
    descricao: '', tipo, valor: '', data: hojeBR(), cliente_id: '', fornecedor: '', categoria: opCategorias(tipo)[0]?.value || '',
    conta: contaPadrao(), forma_pagamento: formaPadrao(), obs: '', mensal: false, repeticoes: '12',
    jaPago: !recorte.abertos,
  });
  const transfVazia = () => {
    const contas = opContas().map((o) => o.value);
    const origem = contaPadrao() || contas[0] || '';
    return { origem, destino: contas.find((c) => c !== origem) || '', valor: '', data: hojeBR(), obs: '' };
  };

  const [aba, setAba] = useState(param === 'conciliacao' && !titulos ? 'conciliacao' : (recorte.abertos ? 'tudo' : 'mes'));
  const [termo, setTermo] = useState('');
  const [tipo, setTipo] = useState(recorte.tipo);
  const [soAbertos, setSoAbertos] = useState(recorte.abertos);
  const [soQuitados, setSoQuitados] = useState(false);
  const [zerando, setZerando] = useState(false);
  const [prazo, setPrazo] = useState('');
  const [conta, setConta] = useState('');
  const [transf, setTransf] = useState(null);
  const [tentouTransf, setTentouTransf] = useState(false);
  const [aberto, setAberto] = useState(param && !['novo', 'conciliacao'].includes(param) ? param : null);
  const [editando, setEditando] = useState(param === 'novo' ? 'novo' : null);
  const [form, setForm] = useState(vazio);
  const [tentou, setTentou] = useState(false);
  const [baixa, setBaixa] = useState(null);
  const [estorno, setEstorno] = useState(null);
  const [apagar, setApagar] = useState(null);
  const [extrato, setExtrato] = useState(null);
  const arquivo = useRef(null);

  const conciliando = aba === 'conciliacao';

  const filtrados = useMemo(() => {
    const t = termo.trim().toLowerCase();
    const base = aba === 'mes' ? doMes(lancamentos) : lancamentos;
    return base
      .filter((l) => {
        if (conciliando && l.estornado) return false;
        if (titulos && l.estornado) return false;
        if (tipo && l.tipo !== tipo) return false;
        if (conta && l.conta !== conta && l.conta_destino !== conta) return false;
        if (!conciliando && soAbertos && (l.pago || l.estornado)) return false;
        if (!conciliando && soQuitados && !l.pago) return false;
        if (prazo === 'vencidos' && !lancamentoVencido(l)) return false;
        if (prazo === '30') { const n = diasAte(l.data); if (l.pago || n == null || n < 0 || n > 30) return false; }
        if (t && !`${l.descricao} ${l.categoria} ${l.fornecedor || ''} ${nomeCliente(l.cliente_id)}`.toLowerCase().includes(t)) return false;
        return true;
      })
      .sort((a, b) => (recorte.abertos
        ? chaveBR(a.data).localeCompare(chaveBR(b.data))
        : chaveBR(b.data).localeCompare(chaveBR(a.data))));
  }, [lancamentos, aba, tipo, conta, soAbertos, soQuitados, prazo, termo, recorte.abertos, titulos, conciliando]);

  const validos = ativos(filtrados);
  const { receita, despesa, saldo } = totais(filtrados);
  const emAberto = validos.filter((l) => !l.pago);
  const vencidos = validos.filter(lancamentoVencido);
  const totalAberto = emAberto.reduce((s, l) => s + l.valor, 0);
  const proximos7 = emAberto
    .filter((l) => { const n = diasAte(l.data); return n != null && n >= 0 && n <= 7; })
    .reduce((s, l) => s + l.valor, 0);
  const valorVencido = vencidos.reduce((s, l) => s + l.valor, 0);
  const conciliados = validos.filter((l) => l.conciliado);
  const saldoConciliado = conciliados.reduce((s, l) => s + (ehTransferencia(l) ? 0 : l.tipo === 'receita' ? efetivo(l) : -efetivo(l)), 0);

  /* Quatro números por recorte — os que mudam uma decisão. */
  let metricas;
  if (conciliando) {
    metricas = [
      { label: 'Conciliados', value: conciliados.length, hint: 'batidos com o extrato', tone: 'green' },
      { label: 'A conciliar', value: validos.length - conciliados.length, hint: 'ainda sem conferência', tone: 'orange' },
      { label: 'Saldo conciliado', value: brlCurto(saldoConciliado), hint: 'soma dos batidos', tone: 'blue' },
      { label: 'Em caixa', value: brlCurto(saldoEmCaixa(lancamentos)), hint: 'pago e recebido', tone: 'gold' },
    ];
  } else if (titulos) {
    metricas = [
      { label: recorte.tipo === 'receita' ? 'Falta receber' : 'Falta pagar', value: brlCurto(totalAberto), hint: `${emAberto.length} lançamentos`, tone: 'gold' },
      { label: 'Vencidos', value: vencidos.length, hint: brlCurto(valorVencido), tone: vencidos.length ? 'coral' : 'green' },
      { label: 'Nos próximos 7 dias', value: brlCurto(proximos7), hint: 'vencendo em breve', tone: 'orange' },
      recorte.tipo === 'receita'
        ? { label: 'Clientes devendo', value: new Set(emAberto.map((l) => l.cliente_id).filter(Boolean)).size, hint: 'com algo em aberto', tone: 'teal' }
        : { label: 'Maior conta', value: brlCurto(Math.max(0, ...emAberto.map((l) => l.valor))), hint: 'em aberto', tone: 'coral' },
    ];
  } else {
    metricas = [
      { label: 'Entrou', value: brlCurto(receita), hint: 'no recorte', tone: 'green' },
      { label: 'Saiu', value: brlCurto(despesa), hint: 'no recorte', tone: 'coral' },
      { label: 'Sobrou', value: brlCurto(saldo), hint: 'entrou menos saiu', tone: 'gold' },
      { label: 'Em aberto', value: brlCurto(totalAberto), hint: vencidos.length ? `${vencidos.length} vencido${vencidos.length === 1 ? '' : 's'}` : 'nada vencido', tone: vencidos.length ? 'coral' : 'blue' },
    ];
  }

  const lanc = lancamentos.find((l) => l.id === aberto) || null;
  const muda = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  function abrirNovo() { setForm(vazio()); setTentou(false); setEditando('novo'); }
  function abrirEdicao(l) {
    setForm({ ...vazio(l.tipo), ...l, valor: formatarDecimal(l.valor), cliente_id: l.cliente_id || '', fornecedor: l.fornecedor || '', obs: l.obs || '', jaPago: Boolean(l.pago) });
    setTentou(false);
    setEditando(l.id);
    setAberto(null);
  }

  /* No ContaModal do RainByte a descrição era opcional (só o valor
     era obrigatório); em A receber/A pagar, vazia, ela vira o nome
     de quem paga ou recebe. No lançamento avulso continua pedida. */
  const descricaoPadrao = () => {
    if (!titulos) return '';
    if (form.tipo === 'receita') return form.cliente_id ? `Cobrança — ${nomeCliente(form.cliente_id)}` : 'Cobrança';
    return form.fornecedor ? `Conta a pagar — ${form.fornecedor}` : `Conta a pagar — ${form.categoria || 'sem categoria'}`;
  };
  const erroDescricao = tentou && !form.descricao.trim() && !titulos ? 'Diga do que se trata.' : null;
  const erroValor = tentou && !lerDecimal(form.valor) ? 'Informe um valor maior que zero.' : null;

  function salvar() {
    setTentou(true);
    const valor = lerDecimal(form.valor);
    const descricao = form.descricao.trim() || descricaoPadrao();
    if (!descricao || !valor) { onAviso('Confira os campos marcados.'); return; }
    if (!pode(PERM.lancar)) { onAviso(SEM_PERMISSAO); return; }
    const { mensal, repeticoes, jaPago, ...resto } = form;
    const dados = {
      ...resto, descricao, valor, obs: (form.obs || '').trim(),
      cliente_id: form.tipo === 'receita' ? (form.cliente_id || null) : null,
      fornecedor: form.tipo === 'despesa' ? (form.fornecedor || '') : '',
    };
    if (editando === 'novo') {
      const criados = lancarComParcelas({ ...dados, pago: false }, { mensal, repeticoes });
      // Já aconteceu: quita na data informada (a 1ª parcela, se repetir).
      if (jaPago) baixar(criados[0], { data: dados.data || hojeBR(), conta: dados.conta, forma: dados.forma_pagamento });
      onAviso(criados.length > 1
        ? `${criados.length} parcelas mensais lançadas${jaPago ? ' — a primeira já quitada' : ''}.`
        : (form.tipo === 'receita' ? (jaPago ? 'Entrada registrada no caixa.' : 'Cobrança registrada em aberto.') : (jaPago ? 'Saída registrada no caixa.' : 'Conta a pagar registrada em aberto.')));
    } else {
      const antes = lancamentos.find((x) => x.id === editando);
      const pagoAntes = antes && valorPagoDepoisDaEdicao(antes, valor);
      store.update('lancamentos', editando, pagoAntes != null ? { ...dados, valor_pago: pagoAntes } : dados);
      onAviso('Alterações salvas.');
    }
    setEditando(null);
  }

  function abrirBaixa(l) {
    if (!pode(PERM.lancar)) { onAviso(SEM_PERMISSAO); return; }
    setBaixa({ l, data: hojeBR(), juros: '', desconto: '', conta: l.conta || contaPadrao(), forma: l.forma_pagamento || formaPadrao() });
    setAberto(null);
  }

  const totalBaixa = baixa ? Math.max(0, baixa.l.valor + (lerDecimal(baixa.juros) || 0) - (lerDecimal(baixa.desconto) || 0)) : 0;

  function confirmarBaixa() {
    const v = baixar(baixa.l, { data: baixa.data || hojeBR(), juros: lerDecimal(baixa.juros) || 0, desconto: lerDecimal(baixa.desconto) || 0, conta: baixa.conta, forma: baixa.forma });
    onAviso(baixa.l.tipo === 'receita' ? `Recebido: R$ ${brl(v)}. Entrou no caixa.` : `Pago: R$ ${brl(v)}. Saiu do caixa.`);
    setBaixa(null);
  }

  function pedirEstorno(l) {
    if (!pode(PERM.aprovar)) { onAviso(SEM_PERMISSAO); return; }
    setEstorno(l);
  }

  /* ---------- extrato OFX ---------- */
  function escolherExtrato() {
    if (!pode(PERM.lancar)) { onAviso(SEM_PERMISSAO); return; }
    arquivo.current?.click();
  }
  async function lerExtrato(e) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const transacoes = lerOfx(await f.text());
      if (!transacoes.length) { onAviso('Nenhuma movimentação encontrada nesse arquivo OFX.'); return; }
      setExtrato({ nome: f.name, analise: analisarOfx(transacoes, store.list('lancamentos')), conta: contaPadrao() });
    } catch {
      onAviso('Não consegui ler esse arquivo. Ele é mesmo um extrato .ofx?');
    }
  }
  function aplicarExtrato() {
    const r = aplicarOfx(extrato.analise, extrato.conta);
    onAviso(`Extrato aplicado: ${r.conciliados} ${qtd(r.conciliados, 'conciliado', 'conciliados')}, ${r.criados} ${qtd(r.criados, 'lançamento criado', 'lançamentos criados')}.`);
    setExtrato(null);
    setAba('conciliacao');
  }

  /* ---------- transferência entre contas ---------- */
  function abrirTransferencia() {
    if (!pode(PERM.lancar)) { onAviso(SEM_PERMISSAO); return; }
    setTransf(transfVazia());
    setTentouTransf(false);
  }
  const erroOrigem = tentouTransf && transf && (!transf.origem ? 'De qual conta sai?' : null);
  const erroDestino = tentouTransf && transf && (!transf.destino ? 'Para qual conta vai?' : transf.destino === transf.origem ? 'Escolha uma conta diferente da de origem.' : null);
  const erroValorTransf = tentouTransf && transf && !lerDecimal(transf.valor) ? 'Informe um valor maior que zero.' : null;
  function confirmarTransferencia() {
    setTentouTransf(true);
    const v = lerDecimal(transf.valor);
    if (!transf.origem || !transf.destino || transf.origem === transf.destino || !v) { onAviso('Confira os campos marcados.'); return; }
    transferir({ origem: transf.origem, destino: transf.destino, valor: v, data: transf.data || hojeBR(), obs: transf.obs.trim() });
    onAviso(`Transferidos R$ ${brl(v)} de ${transf.origem} para ${transf.destino}.`);
    setTransf(null);
  }
  const saldoDaConta = (nome) => saldoPorConta(lancamentos).find((c) => c.nome === nome)?.saldo || 0;

  function exportar() {
    baixarCsv(`lancamentos-${hojeBR().replace(/\//g, '-')}.csv`, [
      { rotulo: 'Vencimento', valor: 'data' },
      { rotulo: 'Descrição', valor: 'descricao' },
      { rotulo: 'Categoria', valor: 'categoria' },
      { rotulo: 'Tipo', valor: (l) => (ehTransferencia(l) ? 'Transferência' : l.tipo === 'receita' ? 'Receita' : 'Despesa') },
      { rotulo: 'Cliente ou fornecedor', valor: (l) => (l.cliente_id ? nomeCliente(l.cliente_id) : l.fornecedor || '') },
      { rotulo: 'Conta', valor: (l) => (ehTransferencia(l) ? `${l.conta} → ${l.conta_destino}` : l.conta) },
      { rotulo: 'Valor', valor: (l) => brl(l.valor) },
      { rotulo: 'Valor pago', valor: (l) => (l.pago ? brl(efetivo(l)) : '') },
      { rotulo: 'Pago em', valor: (l) => l.pago_em || '' },
      { rotulo: 'Situação', valor: (l) => situacao(l).texto },
    ], filtrados);
    onAviso(`${filtrados.length} ${qtd(filtrados.length, 'lançamento exportado', 'lançamentos exportados')}.`);
  }

  const maisAcoes = [
    { id: 'csv', nome: 'Exportar a lista (CSV)', Icon: Download, onClick: exportar },
    !titulos && { id: 'transferir', nome: 'Transferir entre contas', Icon: ArrowLeftRight, onClick: abrirTransferencia },
    !titulos && { id: 'ofx', nome: 'Importar extrato do banco (OFX)', Icon: FileUp, onClick: escolherExtrato },
    { id: 'contas', nome: 'Contas bancárias', Icon: Landmark, onClick: () => onIr('cadastros/conta') },
    !titulos && { id: 'zerar', nome: 'Zerar o financeiro', Icon: Eraser, onClick: () => { if (!pode(PERM.aprovar)) { onAviso(SEM_PERMISSAO); return; } setZerando(true); } },
  ].filter(Boolean);

  const lead = (l) => (ehTransferencia(l)
    ? <ArrowLeftRight strokeWidth={1.9} className="nc-icon blue" aria-hidden="true" />
    : l.tipo === 'receita'
    ? <TrendingUp strokeWidth={1.9} className="nc-icon green" aria-hidden="true" />
    : <TrendingDown strokeWidth={1.9} className="nc-icon coral" aria-hidden="true" />);

  const sub = (l) => (ehTransferencia(l) ? [l.data, `${l.conta} → ${l.conta_destino}`].join(' · ') : [
    `vence ${l.data}`, l.categoria,
    l.cliente_id ? nomeCliente(l.cliente_id) : l.fornecedor,
    l.conta,
    l.parcela && `parcela ${l.parcela}`,
  ].filter(Boolean).join(' · '));
  const sinal = (l) => (l.tipo === 'despesa' ? '− ' : '');
  const classeValor = (l) => (l.estornado || ehTransferencia(l) ? '' : l.tipo);

  const dockAcao = conciliando
    ? { Icon: FileUp, title: 'Importar extrato', subtitle: 'Arquivo .ofx do seu banco', onClick: escolherExtrato }
    : {
      Icon: Plus,
      title: recorte.tipo === 'despesa' ? 'Nova conta a pagar' : recorte.tipo === 'receita' ? 'Nova cobrança' : 'Novo lançamento',
      subtitle: recorte.tipo ? 'Valor, vencimento e categoria' : 'Entrou ou saiu',
      onClick: abrirNovo,
    };

  return (
    <>
      <NcStage>
        <NcScreenTitle Icon={canal.Icon} tone="gold" title={recorte.titulo} subtitle={conciliando ? 'O que o banco mostra contra o que foi lançado.' : recorte.objetivo} />

        <NcPanel
          toolbar={
            <>
              <NcTabs tabs={abas} active={aba} onChange={setAba} label="Período" />
              <NcSearch value={termo} onChange={setTermo} placeholder="Buscar por descrição, categoria, cliente ou fornecedor" label="Buscar lançamentos" />
              <div className="nc-chips">
                {!recorte.tipo && (
                  <>
                    <NcChip active={tipo === 'receita'} onClick={() => setTipo(tipo === 'receita' ? '' : 'receita')}>Entrou</NcChip>
                    <NcChip active={tipo === 'despesa'} onClick={() => setTipo(tipo === 'despesa' ? '' : 'despesa')}>Saiu</NcChip>
                  </>
                )}
                {!conciliando && <NcChip active={soAbertos} onClick={() => { setSoAbertos((v) => !v); setSoQuitados(false); }}>Só em aberto</NcChip>}
                {titulos && <NcChip active={soQuitados} onClick={() => { setSoQuitados((v) => !v); setSoAbertos(false); }}>{recorte.tipo === 'receita' ? 'Já recebidos' : 'Já pagos'}</NcChip>}
                {titulos && <NcChip active={prazo === 'vencidos'} onClick={() => setPrazo(prazo === 'vencidos' ? '' : 'vencidos')}>Vencidos</NcChip>}
                {titulos && <NcChip active={prazo === '30'} onClick={() => setPrazo(prazo === '30' ? '' : '30')}>Próximos 30 dias</NcChip>}
              </div>
              <NcSelect compacto label="Qual conta?" value={conta} onChange={setConta} options={[{ value: '', label: 'Todas as contas' }, ...opContas(conta)]} />
              <NcSpacer />
              {recorte.tipo !== 'despesa' && !conciliando && <BotaoFluxo rota="fluxo-cobranca" rotulo="Cobrança guiada" onIr={onIr} />}
              <NcMore rotulo={recorte.titulo.toLowerCase()} acoes={maisAcoes} />
            </>
          }
        >
          <NcMetrics>
            {metricas.map((m) => <NcMetric key={m.label} {...m} />)}
          </NcMetrics>

          {filtrados.length === 0 ? (
            <NcEmpty Icon={Wallet} title={soAbertos && !conciliando ? 'Nada em aberto aqui' : 'Nenhum lançamento com esses filtros'}>
              {soAbertos && !conciliando ? 'Tudo quitado neste recorte. Bom sinal.' : 'Tente outra palavra ou mude o período.'}
            </NcEmpty>
          ) : (
            <NcList>
              {filtrados.map((l) => {
                const s = situacao(l);
                return (
                  <NcRow
                    key={l.id}
                    selected={!conciliando && aberto === l.id}
                    onClick={() => {
                      if (!conciliando) { setAberto(l.id); return; }
                      store.update('lancamentos', l.id, { conciliado: !l.conciliado });
                      onAviso(l.conciliado ? 'Voltou para a conciliar.' : 'Conciliado com o extrato.');
                    }}
                    aria-label={conciliando ? `${l.conciliado ? 'Desmarcar' : 'Marcar'} ${l.descricao} como conciliado` : undefined}
                  >
                    <span className="nc-row-lead">{lead(l)}</span>
                    <span className="nc-row-main">
                      <strong>{l.descricao}</strong>
                      <small>{conciliando ? [l.pago_em || l.data, l.conta].filter(Boolean).join(' · ') : sub(l)}</small>
                    </span>
                    <span className="nc-row-side">
                      {conciliando
                        ? <NcTag tone={l.conciliado ? 'green' : 'orange'} dot={!l.conciliado}>{l.conciliado ? 'Conciliado' : 'A conciliar'}</NcTag>
                        : <NcTag tone={s.tone} dot={s.tone !== 'green' && s.tone !== 'gray'}>{s.texto}</NcTag>}
                      <span className={`nc-row-value ${classeValor(l)}`.trim()}>{sinal(l)}{brlCurto(efetivo(l))}</span>
                    </span>
                  </NcRow>
                );
              })}
            </NcList>
          )}
        </NcPanel>
      </NcStage>

      <input ref={arquivo} type="file" accept=".ofx,.qfx,text/plain" hidden onChange={lerExtrato} aria-hidden="true" tabIndex={-1} />

      <NcDock
        nav={nav}
        context={{
          Icon: conciliando ? CheckCheck : Wallet,
          title: conciliando
            ? `Conciliados — ${conciliados.length} de ${validos.length}`
            : (recorte.tipo ? `${recorte.titulo} — ${brlCurto(totalAberto)}` : `Saldo do recorte — ${brlCurto(saldo)}`),
          subtitle: `${filtrados.length} lançamentos · ${vencidos.length} vencido${vencidos.length === 1 ? '' : 's'}`,
        }}
        action={dockAcao}
      />

      {lanc && !editando && !estorno && !apagar && !baixa && (
        <NcModal
          title={lanc.descricao}
          description={ehTransferencia(lanc)
            ? `Transferência de R$ ${brl(lanc.valor)} · ${quando(lanc.data)}`
            : `${lanc.tipo === 'receita' ? 'Entrada' : 'Saída'} de R$ ${brl(lanc.valor)} · vence ${quando(lanc.data)}`}
          fecharLabel="Fechar"
          acaoLabel={lanc.estornado || doOrcaone(lanc) || ehTransferencia(lanc) ? undefined : (lanc.pago ? 'Voltar para em aberto' : (lanc.tipo === 'receita' ? 'Registrar recebimento' : 'Dar baixa'))}
          acao={lanc.estornado || doOrcaone(lanc) || ehTransferencia(lanc) ? undefined : () => {
            if (lanc.pago) { reabrir(lanc); setAberto(null); onAviso('Voltou para em aberto.'); } else abrirBaixa(lanc);
          }}
          onClose={() => setAberto(null)}
        >
          <NcKv label={ehTransferencia(lanc) ? 'Data' : 'Vencimento'}>{lanc.data}</NcKv>
          <NcKv label="Categoria">{lanc.categoria}</NcKv>
          {ehTransferencia(lanc)
            ? <NcKv label="Saiu de → entrou em">{lanc.conta} → {lanc.conta_destino}</NcKv>
            : <NcKv label="Conta">{lanc.conta || '—'}</NcKv>}
          {lanc.forma_pagamento && <NcKv label="Forma de pagamento">{lanc.forma_pagamento}</NcKv>}
          {lanc.cliente_id && <NcKv label="Cliente"><button type="button" className="nc-link" onClick={() => onIr(`clientes/${lanc.cliente_id}`)}>{nomeCliente(lanc.cliente_id)}</button></NcKv>}
          {lanc.fornecedor && <NcKv label="Fornecedor">{lanc.fornecedor}</NcKv>}
          {lanc.parcela && <NcKv label="Parcela">{lanc.parcela} · repete todo mês</NcKv>}
          <NcKv label="Situação">{situacao(lanc).texto}{lanc.conciliado ? ' · conciliado' : ''}</NcKv>
          {lanc.pago && lanc.pago_em && !ehTransferencia(lanc) && <NcKv label={lanc.tipo === 'receita' ? 'Recebido em' : 'Pago em'}>{lanc.pago_em}</NcKv>}
          {lanc.pago && (lanc.juros || lanc.desconto) ? <NcKv label="Valor pago">R$ {brl(efetivo(lanc))} · juros R$ {brl(lanc.juros || 0)} · desconto R$ {brl(lanc.desconto || 0)}</NcKv> : null}
          {lanc.estornado && <NcKv label="Estornado">{lanc.estornado_em}{lanc.estornado_por ? ` por ${lanc.estornado_por}` : ''} · fica no histórico, fora das somas</NcKv>}
          {doOrcaone(lanc) && <NcKv label="Origem">Receita do OrcaOne, sincronizada do Stripe. Muda lá, não aqui.</NcKv>}
          {lanc.fatura_id && <NcKv label="Fatura"><button type="button" className="nc-link" onClick={() => onIr(`faturamento/${lanc.fatura_id}`)}>{store.get('faturas', lanc.fatura_id)?.codigo || 'ver fatura'}</button></NcKv>}
          {lanc.despesa_id && <NcKv label="Origem"><button type="button" className="nc-link" onClick={() => onIr(`despesas/${lanc.despesa_id}`)}>Despesa aprovada</button></NcKv>}
          {lanc.origem === 'ofx' && <NcKv label="Origem">Criado a partir do extrato do banco</NcKv>}
          {lanc.obs && <NcKv label="Observação">{lanc.obs}</NcKv>}
          {!lanc.estornado && !doOrcaone(lanc) && (
            <div className="nc-chips">
              {!ehTransferencia(lanc) && <NcButton size="sm" Icon={Pencil} onClick={() => abrirEdicao(lanc)}>Editar</NcButton>}
              {lanc.pago
                ? <NcButton size="sm" variant="quiet" Icon={Undo2} onClick={() => pedirEstorno(lanc)}>Estornar</NcButton>
                : <NcButton size="sm" variant="quiet" Icon={Trash2} onClick={() => setApagar(lanc)}>Apagar</NcButton>}
            </div>
          )}
        </NcModal>
      )}

      {editando && (
        <NcModal
          title={editando === 'novo' ? 'O que você quer lançar?' : 'Editar lançamento'}
          description="Diga do que se trata, quanto foi e quando vence."
          fecharLabel="Cancelar"
          acaoLabel={editando === 'novo' ? 'Registrar' : 'Salvar alterações'}
          acao={salvar}
          onClose={() => setEditando(null)}
        >
          {editando === 'novo' && recorte.tipo !== 'despesa' && <SugestaoFluxo rota="fluxo-cobranca" texto="Cobrança parcelada, assinatura ou com fatura?" onIr={onIr} />}
          <NcSegmentado
            label="Entrou ou saiu?"
            value={form.tipo}
            onChange={(v) => setForm((f) => ({ ...f, tipo: v, categoria: opCategorias(v)[0]?.value || '' }))}
            options={[
              { value: 'receita', label: 'Entrou', Icon: TrendingUp },
              { value: 'despesa', label: 'Saiu', Icon: TrendingDown },
            ]}
          />
          <NcTexto label="Do que se trata?" opcional={titulos} value={form.descricao} onChange={muda('descricao')} placeholder={titulos ? (descricaoPadrao() || 'Ex.: aluguel da sala') : 'Ex.: mensalidade RainERP — Alpha Solutions'} autoFocus erro={erroDescricao} />
          <div className="nc-form-row">
            <NcDinheiro label="Quanto?" value={form.valor} onChange={muda('valor')} erro={erroValor} />
            <NcData label={editando === 'novo' && form.jaPago ? 'Quando foi?' : 'Quando vence?'} value={form.data} onChange={muda('data')} />
          </div>
          <div className="nc-form-row">
            <NcSelect label="Qual categoria?" value={form.categoria} onChange={muda('categoria')} options={opCategorias(form.tipo, form.categoria)} />
            <NcSelect label="Em qual conta?" value={form.conta} onChange={muda('conta')} options={opContas(form.conta)} />
          </div>
          <div className="nc-form-row">
            {form.tipo === 'receita' ? (
              <NcSelect label="De qual cliente?" value={form.cliente_id} onChange={muda('cliente_id')} options={opClientes('Sem cliente')} />
            ) : (
              <NcSelect label="Para qual fornecedor?" value={form.fornecedor} onChange={muda('fornecedor')} options={opFornecedores(form.fornecedor)} />
            )}
            <NcSelect label="Como vai ser pago?" value={form.forma_pagamento} onChange={muda('forma_pagamento')} options={opFormas(form.forma_pagamento)} />
          </div>
          {editando === 'novo' && (
            <NcSegmentado
              label={form.tipo === 'receita' ? 'Já recebeu?' : 'Já pagou?'}
              value={form.jaPago ? 'sim' : 'nao'}
              onChange={(v) => setForm((f) => ({ ...f, jaPago: v === 'sim' }))}
              options={[{ value: 'sim', label: form.tipo === 'receita' ? 'Sim, já entrou' : 'Sim, já saiu' }, { value: 'nao', label: 'Ainda não — fica em aberto' }]}
              ajuda={form.jaPago ? 'Entra no caixa na data informada.' : 'Fica em A receber ou A pagar até a baixa.'}
            />
          )}
          {editando === 'novo' && (
            <div className="nc-form-row">
              <NcSegmentado
                label="Repete?"
                value={form.mensal ? 'mensal' : 'nao'}
                onChange={(v) => setForm((f) => ({ ...f, mensal: v === 'mensal' }))}
                options={[{ value: 'nao', label: 'Não se repete' }, { value: 'mensal', label: 'Todo mês', Icon: Repeat }]}
                ajuda="Conta fixa: cria uma parcela por mês."
              />
              {form.mensal && <NcTexto label="Por quantos meses?" value={form.repeticoes} onChange={muda('repeticoes')} inputMode="numeric" sufixo="meses" />}
            </div>
          )}
          <NcTextoLongo label="Alguma observação?" opcional value={form.obs} onChange={muda('obs')} placeholder="Informações para quem for conferir depois" />
        </NcModal>
      )}

      {baixa && (
        <NcModal
          title={baixa.l.tipo === 'receita' ? 'Registrar recebimento' : 'Dar baixa no pagamento'}
          description={`${baixa.l.descricao} · valor original R$ ${brl(baixa.l.valor)}`}
          fecharLabel="Cancelar"
          acaoLabel={baixa.l.tipo === 'receita' ? 'Confirmar recebimento' : 'Confirmar pagamento'}
          acao={confirmarBaixa}
          onClose={() => setBaixa(null)}
        >
          <NcData label={baixa.l.tipo === 'receita' ? 'Quando recebeu?' : 'Quando pagou?'} value={baixa.data} onChange={(v) => setBaixa((b) => ({ ...b, data: v }))} />
          <div className="nc-form-row">
            <NcDinheiro label="Juros ou multa" opcional value={baixa.juros} onChange={(v) => setBaixa((b) => ({ ...b, juros: v }))} />
            <NcDinheiro label="Desconto" opcional value={baixa.desconto} onChange={(v) => setBaixa((b) => ({ ...b, desconto: v }))} />
          </div>
          <div className="nc-form-row">
            <NcSelect label="Em qual conta?" value={baixa.conta} onChange={(v) => setBaixa((b) => ({ ...b, conta: v }))} options={opContas(baixa.conta)} />
            <NcSelect label="Como foi pago?" value={baixa.forma} onChange={(v) => setBaixa((b) => ({ ...b, forma: v }))} options={opFormas(baixa.forma)} />
          </div>
          <NcKv label={baixa.l.tipo === 'receita' ? 'Total a receber' : 'Total a pagar'}>R$ {brl(totalBaixa)}</NcKv>
        </NcModal>
      )}

      {transf && (
        <NcModal
          title="Transferir entre contas"
          description="O dinheiro sai de uma conta e entra na outra. Não conta como entrada nem saída no resultado."
          fecharLabel="Cancelar"
          acaoLabel="Transferir"
          acao={confirmarTransferencia}
          onClose={() => setTransf(null)}
        >
          <div className="nc-form-row">
            <NcSelect label="De qual conta sai?" value={transf.origem} onChange={(v) => setTransf((t) => ({ ...t, origem: v }))} options={opContas(transf.origem)} />
            <NcSelect label="Para qual conta vai?" value={transf.destino} onChange={(v) => setTransf((t) => ({ ...t, destino: v }))} options={[{ value: '', label: 'Escolha a conta' }, ...opContas(transf.destino)]} novo="cadastro:conta" />
          </div>
          {(erroOrigem || erroDestino) && <span className="nc-label">{erroOrigem || erroDestino}</span>}
          <div className="nc-form-row">
            <NcDinheiro label="Quanto?" value={transf.valor} onChange={(v) => setTransf((t) => ({ ...t, valor: v }))} erro={erroValorTransf} />
            <NcData label="Quando?" value={transf.data} onChange={(v) => setTransf((t) => ({ ...t, data: v }))} />
          </div>
          {transf.origem && <NcKv label={`Saldo hoje em ${transf.origem}`}>R$ {brl(saldoDaConta(transf.origem))}</NcKv>}
          <NcTextoLongo label="Alguma observação?" opcional value={transf.obs} onChange={(v) => setTransf((t) => ({ ...t, obs: v }))} placeholder="Ex.: reforço de caixa para a folha" />
        </NcModal>
      )}

      {estorno && (
        <NcModal
          title="Estornar este lançamento?"
          description={`“${estorno.descricao}” não é apagado: fica marcado como estornado, no histórico, e sai do caixa e dos relatórios.`}
          fecharLabel="Não, manter"
          acaoLabel="Sim, estornar"
          acao={() => { estornar(estorno); setEstorno(null); setAberto(null); onAviso('Lançamento estornado. Ele continua no histórico.'); }}
          onClose={() => setEstorno(null)}
        />
      )}

      {apagar && (
        <NcModal
          title="Apagar esta conta em aberto?"
          description={`“${apagar.descricao}” ainda não foi paga nem recebida. Ela sai da lista e da projeção. Isso não volta atrás.`}
          fecharLabel="Não, manter"
          acaoLabel="Sim, apagar"
          acao={() => { store.remove('lancamentos', apagar.id); setApagar(null); setAberto(null); onAviso('Lançamento apagado.'); }}
          onClose={() => setApagar(null)}
        />
      )}

      {zerando && (
        <NcModal
          title="Zerar todo o financeiro?"
          description="Saem lançamentos, faturas, assinaturas, despesas, orçamento e os cadastros de contas bancárias e fornecedores. A receita sincronizada do OrcaOne fica. Isso não volta atrás."
          fecharLabel="Não, manter"
          acaoLabel="Sim, zerar tudo"
          acao={() => { zerarFinanceiro(); setZerando(false); setAberto(null); onAviso('Financeiro zerado. Os dados saíram.'); }}
          onClose={() => setZerando(false)}
        />
      )}

      {extrato && (
        <NcModal
          title="Conferir o extrato"
          description={`${extrato.nome} · ${extrato.analise.length} ${qtd(extrato.analise.length, 'movimentação', 'movimentações')}: ${extrato.analise.filter((a) => a.match).length} batem com lançamentos, ${extrato.analise.filter((a) => !a.match && !a.repetida).length} viram lançamento novo${extrato.analise.some((a) => a.repetida) ? `, ${extrato.analise.filter((a) => a.repetida).length} já importada(s)` : ''}.`}
          fecharLabel="Cancelar"
          acaoLabel={`Aplicar (${extrato.analise.filter((a) => !a.repetida).length})`}
          acao={aplicarExtrato}
          onClose={() => setExtrato(null)}
        >
          <NcSelect label="De qual conta é o extrato?" value={extrato.conta} onChange={(v) => setExtrato((x) => ({ ...x, conta: v }))} options={opContas(extrato.conta)} />
          <NcSection title="Movimentações">
            <NcList>
              {extrato.analise.map((a, i) => (
                <NcRow key={a.t.fitid || i} statica>
                  <span className="nc-row-lead">{lead({ tipo: a.tipo })}</span>
                  <span className="nc-row-main">
                    <strong>{a.t.memo || 'Sem descrição'}</strong>
                    <small>{a.t.data || 'sem data'}{a.match ? ` · bate com “${a.match.descricao}”` : ''}</small>
                  </span>
                  <span className="nc-row-side">
                    <NcTag tone={a.repetida ? 'gray' : a.match ? 'green' : 'orange'}>{a.repetida ? 'Já importada' : a.match ? 'Concilia' : 'Novo lançamento'}</NcTag>
                    <span className={`nc-row-value ${a.tipo}`}>{a.tipo === 'despesa' ? '− ' : ''}{brlCurto(a.alvo)}</span>
                  </span>
                </NcRow>
              ))}
            </NcList>
          </NcSection>
        </NcModal>
      )}
    </>
  );
}

