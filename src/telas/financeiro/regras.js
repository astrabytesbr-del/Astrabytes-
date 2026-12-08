import { store, registrar, CURRENT_USER } from '../../dados/store.js';
import { opCadastro } from '../../app/opcoes.js';
import { comNovo } from '../../neo/cadastroRapido.js';
import { hojeBR, lerBR, paraBR } from '../../dados/datas.js';
import { qtd } from '../../dados/texto.js';

/* =========================================================
   REGRAS DO FINANCEIRO — o "services.js" do hub, em um lugar
   =========================================================

   O RainByte tinha três coleções para o mesmo dinheiro
   (lancamentos, payables, receivables) e um "razão único" que
   postava lançamento na baixa do título. Aqui o lançamento JÁ É
   o título: `pago:false` é conta a pagar/receber em aberto, a
   baixa só o quita. As regras do original vivem nestas funções:

     baixar        BaixaModal + payables/receivables.setStatus
                   (juros, desconto, valor pago, conta, forma)
     estornar      deleteLancamento: NÃO apaga, marca estornado
     parcelas      ContaModal: recorrência mensal com N parcelas
     conciliação   FinConciliacaoPanel + OfxImportModal (OFX)
     pode          iCan(...) — gating das ações sensíveis
     transferir    TransferModal: tira de uma conta e põe na outra
                   (tipo 'transferencia' — não é receita nem despesa,
                   então nenhuma soma de resultado a enxerga)

   Lançamento estornado fica no histórico e sai de toda soma.
   Lançamento do OrcaOne (oo_mes) é espelho do Stripe: não se
   edita nem se estorna aqui — a sincronia reescreveria. */

/* Listas padrão do RainByte, usadas só enquanto o cadastro
   (Configurações → Cadastros) estiver vazio. */
const PADRAO = {
  receita: ['Mensalidade', 'Serviço', 'Licença', 'Outras receitas'],
  despesa: ['Pessoal', 'Escritório', 'Infraestrutura', 'Serviço', 'Marketing', 'Impostos', 'Outras despesas'],
  conta: ['Banco do Brasil', 'Itaú', 'Bradesco', 'Caixa'],
  forma: ['Pix', 'Boleto', 'Cartão de crédito', 'Cartão de débito', 'Transferência', 'Dinheiro', 'Débito automático'],
  fornecedor: ['Imobiliária Centro', 'CloudProvider', 'Telecom', 'Contabilidade Silva', 'Equipe (folha)', 'Energia elétrica', 'Software e licenças'],
};

const comAtual = (lista, atual) => (atual && !lista.some((o) => o.value === atual) ? [...lista, { value: atual, label: atual }] : lista);
/* Marca a lista com o cadastro de onde vem: o NcSelect mostra o "+"
   (docs/regra-cadastro-rapido.md). O valor é o NOME, como no cadastro. */
const marcada = (lista, tipo) => comNovo(lista, `cadastro:${tipo}`);
const doPadrao = (nomes) => nomes.map((n) => ({ value: n, label: n }));

/** Categorias de um tipo. Com `ftipo` no cadastro (como o cat_fin
    do RainByte), filtra; sem ele, mostra a lista inteira. */
export function opCategorias(tipo, atual) {
  const itens = store.list('cadastros').filter((c) => c.tipo === 'categoria_financeira');
  const lista = itens.length
    ? itens.filter((c) => !c.ftipo || c.ftipo === tipo).map((c) => ({ value: c.nome, label: c.nome }))
    : doPadrao(PADRAO[tipo] || []);
  return marcada(comAtual(lista, atual), 'categoria_financeira');
}

export function opContas(atual) {
  const lista = opCadastro('conta');
  return marcada(comAtual(lista.length ? [...lista] : doPadrao(PADRAO.conta), atual), 'conta');
}

export function opFormas(atual) {
  const lista = opCadastro('forma_pagamento');
  return marcada(comAtual(lista.length ? [...lista] : doPadrao(PADRAO.forma), atual), 'forma_pagamento');
}

export function opFornecedores(atual) {
  const lista = opCadastro('fornecedor');
  return marcada(comAtual([{ value: '', label: 'Sem fornecedor' }, ...(lista.length ? lista : doPadrao(PADRAO.fornecedor))], atual), 'fornecedor');
}

/** Conta padrão: a de Configurações → Financeiro, senão a primeira. */
export function contaPadrao() {
  return store.settings().financeiro?.contaPadrao || opContas()[0]?.value || '';
}

export const formaPadrao = () => opFormas()[0]?.value || 'Pix';

/* ---------- permissões (iCan do RainByte) ---------- */

export const PERM = {
  lancar: 'financeiro:lancar',      // lançar, dar baixa, emitir e baixar fatura
  aprovar: 'financeiro:aprovar',    // aprovar despesa, estornar, cancelar assinatura
};

export function pode(codigo) {
  // Mesmo critério de Usuários e permissões (userCan do original):
  // papel '*' libera tudo; bloqueio individual vence; concessão individual soma.
  const lista = store.list('usuarios');
  const u = lista.find((x) => x.colaborador_id && x.colaborador_id === CURRENT_USER.colaborador_id)
    || lista.find((x) => x.nome === CURRENT_USER.nome);
  const papel = u ? store.get('papeis', u.papel_id)
    : store.list('papeis').find((p) => p.nome === CURRENT_USER.papel || p.codigo === CURRENT_USER.papel);
  if (!papel) return true;
  const ps = papel.permissoes || [];
  if (ps.includes('*')) return true;
  if ((u?.permissoes_bloq || []).includes(codigo)) return false;
  if ((u?.permissoes_extra || []).includes(codigo)) return true;
  return ps.includes(codigo);
}

export const SEM_PERMISSAO = 'Seu papel não permite isso. Peça a quem administra o sistema.';

/* ---------- somas ---------- */

export const ativos = (lista) => lista.filter((l) => !l.estornado);
export const doOrcaone = (l) => Boolean(l.oo_mes);
export const ehTransferencia = (l) => l.tipo === 'transferencia';

/* Contas do cadastro. O saldo inicial mora em `saldo` (campo do
   CadastroModal do RainByte); `saldo_inicial` é aceito por segurança. */
const contasDoCadastro = () => store.list('cadastros').filter((c) => c.tipo === 'conta');
const saldoInicialDe = (c) => Number(c?.saldo_inicial ?? c?.saldo) || 0;

/** O que de fato entrou ou saiu: na baixa, juros e desconto contam. */
export function efetivo(l) {
  return l.pago && l.valor_pago != null ? l.valor_pago : l.valor;
}

export function totais(lista) {
  const a = ativos(lista);
  const receita = a.filter((l) => l.tipo === 'receita').reduce((s, l) => s + efetivo(l), 0);
  const despesa = a.filter((l) => l.tipo === 'despesa').reduce((s, l) => s + efetivo(l), 0);
  return { receita, despesa, saldo: receita - despesa };
}

/** Quanto um lançamento pago mexe numa conta (ou no caixa todo,
    sem `conta`). Transferência tira da origem e põe no destino —
    no caixa todo, soma zero. */
export function movimento(l, conta) {
  if (!l.pago || l.estornado) return 0;
  const v = efetivo(l);
  if (ehTransferencia(l)) {
    if (conta == null) return 0;
    return (l.conta_destino === conta ? v : 0) - (l.conta === conta ? v : 0);
  }
  if (conta != null && l.conta !== conta) return 0;
  return l.tipo === 'receita' ? v : -v;
}

/** Saldo em caixa (o "Saldo disponível" do RainByte): saldo inicial
    das contas cadastradas mais tudo que já foi pago e recebido. */
export function saldoEmCaixa(lancamentos) {
  const inicial = contasDoCadastro().reduce((s, c) => s + saldoInicialDe(c), 0);
  return inicial + lancamentos.reduce((s, l) => s + movimento(l), 0);
}

/** Saldo de cada conta bancária: saldo inicial do cadastro mais o
    que foi pago e recebido nela. O RainByte guardava o saldo no
    cadastro e o ajustava a cada baixa; aqui ele é derivado. */
export function saldoPorConta(lancamentos) {
  const cad = contasDoCadastro();
  const pagos = ativos(lancamentos).filter((l) => l.pago);
  const usadas = pagos.flatMap((l) => [l.conta, ehTransferencia(l) ? l.conta_destino : null]).filter(Boolean);
  const nomes = [...new Set([...(cad.length ? cad.map((c) => c.nome) : PADRAO.conta), ...usadas])];
  return nomes.map((nome) => {
    const movs = pagos.filter((l) => l.conta === nome || (ehTransferencia(l) && l.conta_destino === nome));
    const inicial = saldoInicialDe(cad.find((c) => c.nome === nome));
    return { nome, saldo: inicial + movs.reduce((s, l) => s + movimento(l, nome), 0), movimentos: movs.length, cadastrada: cad.some((c) => c.nome === nome) };
  });
}

/** Transferência entre contas (TransferModal do RainByte, que lá
    não gravava nada). Fica registrada, paga, fora do resultado. */
export function transferir({ origem, destino, valor, data = hojeBR(), obs = '' }) {
  const v = Number(valor) || 0;
  const l = store.insert('lancamentos', {
    descricao: `Transferência ${origem} → ${destino}`, tipo: 'transferencia', valor: v, valor_pago: v,
    data, pago: true, pago_em: data, conta: origem, conta_destino: destino, categoria: 'Transferência entre contas',
    cliente_id: null, fornecedor: '', obs,
  });
  registrar({ categoria: 'dados', acao: 'transferiu', colecao: 'lancamentos', texto: `transferiu ${v.toFixed(2).replace('.', ',')} de ${origem} para ${destino}` });
  return l;
}

/** Variação contra o mês anterior, como o "+12,5% vs mês anterior". */
export function variacao(atual, anterior) {
  const p = anterior ? ((atual - anterior) / Math.abs(anterior)) * 100 : (atual ? 100 : 0);
  return `${p >= 0 ? '+' : ''}${p.toFixed(1).replace('.', ',')}% contra o mês anterior`;
}

export function doMesRef(lista, ref, campo = 'data') {
  return lista.filter((l) => { const d = lerBR(l[campo]); return d && d.getMonth() === ref.getMonth() && d.getFullYear() === ref.getFullYear(); });
}

/* ---------- datas ---------- */

/** "dd/mm/aaaa" + n meses, segurando o fim do mês (31/01 → 28/02). */
export function somarMeses(br, n) {
  const d = lerBR(br);
  if (!d) return br;
  const ultimo = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return paraBR(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), ultimo)));
}

/* ---------- baixa, reabertura, estorno ---------- */

/** Baixa do título (BaixaModal): total = valor + juros − desconto. */
export function baixar(l, { data = hojeBR(), juros = 0, desconto = 0, conta, forma } = {}) {
  const valorPago = Math.max(0, (Number(l.valor) || 0) + (Number(juros) || 0) - (Number(desconto) || 0));
  store.update('lancamentos', l.id, {
    pago: true, pago_em: data, juros: Number(juros) || 0, desconto: Number(desconto) || 0, valor_pago: valorPago,
    conta: conta || l.conta, forma_pagamento: forma || l.forma_pagamento || null,
  });
  // A fatura ligada a este título acompanha a baixa.
  const f = l.fatura_id && store.get('faturas', l.fatura_id);
  if (f && f.status === 'emitida') store.update('faturas', f.id, { status: 'paga', pago_em: data });
  return valorPago;
}

/** Ao editar um lançamento já quitado, o valor pago acompanha o
    novo valor (mantendo juros e desconto da baixa). */
export function valorPagoDepoisDaEdicao(l, novoValor) {
  if (!l.pago) return null;
  return Math.max(0, (Number(novoValor) || 0) + (Number(l.juros) || 0) - (Number(l.desconto) || 0));
}

export function reabrir(l) {
  store.update('lancamentos', l.id, { pago: false, pago_em: null, juros: null, desconto: null, valor_pago: null, conciliado: false });
  const f = l.fatura_id && store.get('faturas', l.fatura_id);
  if (f && f.status === 'paga') store.update('faturas', f.id, { status: 'emitida', pago_em: null });
}

/** Regra contábil do RainByte: não apaga — estorna e preserva. */
export function estornar(l) {
  store.update('lancamentos', l.id, { estornado: true, estornado_em: hojeBR(), estornado_por: CURRENT_USER.nome, conciliado: false });
}

/** Cria o título, ou as N parcelas mensais (ContaModal). */
export function lancarComParcelas(dados, { mensal = false, repeticoes = 1 } = {}) {
  const n = mensal ? Math.max(1, Math.min(120, Math.round(Number(repeticoes) || 1))) : 1;
  const grupo = n > 1 ? `rec${Date.now().toString(36)}` : null;
  const criados = [];
  for (let i = 0; i < n; i += 1) {
    criados.push(store.insert('lancamentos', {
      ...dados,
      data: dados.data ? somarMeses(dados.data, i) : hojeBR(),
      ...(n > 1 ? { recorrencia: 'mensal', parcela: `${i + 1}/${n}`, grupo } : {}),
    }));
  }
  return criados;
}

/* ---------- zerar o financeiro ---------- */

/** O ZERAR do FinanceView do RainByte: apaga lançamentos, faturas,
    assinaturas, despesas, orçamento e os cadastros de conta e
    fornecedor. Diferença de propósito: a receita espelhada do
    OrcaOne (oo_mes) fica — a sincronia a traria de volta de
    qualquer jeito, e ela é a fonte de verdade do Stripe. */
export const COLECOES_FINANCEIRO = ['lancamentos', 'faturas', 'assinaturas', 'despesas', 'orcamentos'];

export function zerarFinanceiro() {
  const copia = {};
  COLECOES_FINANCEIRO.forEach((c) => {
    copia[c] = c === 'lancamentos' ? store.list(c).filter(doOrcaone) : [];
  });
  copia.cadastros = store.list('cadastros').filter((c) => c.tipo !== 'conta' && c.tipo !== 'fornecedor');
  store.substituir(copia);
  registrar({ categoria: 'dados', acao: 'zerou', colecao: 'lancamentos', texto: 'zerou o financeiro (lançamentos, faturas, assinaturas, despesas, orçamento, contas e fornecedores)' });
}

/* ---------- conciliação bancária (OFX) ---------- */

/** Lê os blocos <STMTTRN> do extrato (OFX 1.x SGML ou 2.x XML). */
export function lerOfx(texto) {
  const blocos = String(texto || '').split(/<STMTTRN>/i).slice(1);
  return blocos.map((b) => {
    const tag = (t) => { const m = b.match(new RegExp(`<${t}>\\s*([^<\\r\\n]*)`, 'i')); return m ? m[1].trim() : ''; };
    const dt = tag('DTPOSTED').slice(0, 8);
    const data = dt.length === 8 ? paraBR(new Date(Number(dt.slice(0, 4)), Number(dt.slice(4, 6)) - 1, Number(dt.slice(6, 8)))) : '';
    return { fitid: tag('FITID'), data, valor: parseFloat(tag('TRNAMT').replace(',', '.')) || 0, memo: tag('MEMO') || tag('NAME') };
  });
}

/** Casa cada linha do extrato com um lançamento: mesmo sentido,
    mesmo valor (± 1 centavo) e até 5 dias de diferença. */
export function analisarOfx(transacoes, lancamentos) {
  const candidatos = ativos(lancamentos).filter((l) => !l.conciliado);
  const usados = new Set();
  const jaImportados = new Set(lancamentos.filter((l) => l.ofx_id).map((l) => l.ofx_id));
  return transacoes.map((t) => {
    const tipo = t.valor >= 0 ? 'receita' : 'despesa';
    const alvo = Math.abs(t.valor);
    if (t.fitid && jaImportados.has(t.fitid)) return { t, tipo, alvo, repetida: true, match: null };
    const dt = lerBR(t.data);
    const match = candidatos.find((l) => {
      if (usados.has(l.id) || l.tipo !== tipo || Math.abs(efetivo(l) - alvo) > 0.01) return false;
      const dl = lerBR(l.pago_em || l.data);
      return !(dt && dl && Math.abs((dl - dt) / 86400000) > 5);
    }) || null;
    if (match) usados.add(match.id);
    return { t, tipo, alvo, match, repetida: false };
  });
}

export function aplicarOfx(analise, conta) {
  let conciliados = 0;
  let criados = 0;
  analise.forEach((a) => {
    if (a.repetida) return;
    if (a.match) {
      // Apareceu no extrato: está conciliado — e, se estava em aberto, foi pago.
      if (!a.match.pago) baixar(a.match, { data: a.t.data || hojeBR(), conta: a.match.conta || conta });
      store.update('lancamentos', a.match.id, { conciliado: true });
      conciliados += 1;
      return;
    }
    store.insert('lancamentos', {
      descricao: a.t.memo || 'Extrato bancário', tipo: a.tipo, valor: a.alvo, data: a.t.data || hojeBR(),
      pago: true, pago_em: a.t.data || hojeBR(), valor_pago: a.alvo, cliente_id: null,
      categoria: a.tipo === 'receita' ? 'Outras receitas' : 'Outras despesas', conta: conta || '',
      conciliado: true, origem: 'ofx', ofx_id: a.t.fitid || null,
    });
    criados += 1;
  });
  registrar({ categoria: 'dados', acao: 'conciliou', colecao: 'lancamentos', texto: `conciliou um extrato: ${conciliados} ${qtd(conciliados, 'lançamento batido', 'lançamentos batidos')}, ${criados} ${qtd(criados, 'criado', 'criados')}` });
  return { conciliados, criados };
}
