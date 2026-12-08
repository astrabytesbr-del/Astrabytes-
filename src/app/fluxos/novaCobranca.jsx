import React from 'react';
import { Receipt, Repeat, Layers, BadgeDollarSign } from 'lucide-react';
import { NcSelect, NcTag } from '../../neo';
import { NcEscolhaCard, NcEscolhaCards } from '../../neo/NcFlow.jsx';
import { NcTexto, NcData, NcDinheiro, NcStepper, NcSwitch, NcTextoLongo } from '../../neo/NcFields.jsx';
import { store, registrar, nomeCliente } from '../../dados/store.js';
import { hojeBR, dataRelativa, diasAte } from '../../dados/datas.js';
import { opClientes } from '../opcoes.js';
import {
  pode, PERM, SEM_PERMISSAO, contaPadrao, formaPadrao, opCategorias, opContas, opFormas, lancarComParcelas, somarMeses, ativos,
} from '../../telas/financeiro/regras.js';
import { valorDe, reais, dividir, erroData } from './comum.js';
import { qtd } from '../../dados/texto.js';

/* =========================================================
   NOVA COBRANÇA GUIADA — avulsa, parcelada ou assinatura
   =========================================================
   Por que é fluxo (Fonte 26 §11): consequência financeira e
   caminhos diferentes. Avulsa e parcelada viram títulos em
   A receber (parcelada = N títulos mensais do mesmo grupo, que
   somam exatamente o total); assinatura entra na receita
   recorrente e gera fatura todo mês pelo "Gerar faturas".

   A etapa do cliente mostra o que ele já deve: cobrar quem tem
   título vencido merece um segundo de atenção (aviso, não trava).
   ========================================================= */

const TIPOS = [
  { id: 'avulsa', titulo: 'Cobrança avulsa', descricao: 'Uma vez só, com vencimento próprio.', Icon: Receipt, tone: 'blue' },
  { id: 'parcelada', titulo: 'Parcelada', descricao: 'Um total dividido em parcelas mensais.', Icon: Layers, tone: 'gold' },
  { id: 'assinatura', titulo: 'Assinatura mensal', descricao: 'Repete todo mês até alguém cancelar.', Icon: Repeat, tone: 'purple' },
];
const nomeTipo = (t) => TIPOS.find((x) => x.id === t)?.titulo || '—';

function situacaoDoCliente(id) {
  const meus = ativos(store.list('lancamentos')).filter((l) => l.cliente_id === id && l.tipo === 'receita' && !l.pago);
  const vencidos = meus.filter((l) => diasAte(l.data) < 0);
  return {
    aberto: meus.reduce((s, l) => s + (Number(l.valor) || 0), 0),
    vencidos: vencidos.length,
    valorVencido: vencidos.reduce((s, l) => s + (Number(l.valor) || 0), 0),
  };
}

export const fluxoNovaCobranca = {
  id: 'nova-cobranca',
  versao: 1,
  titulo: 'Nova cobrança guiada',
  subtitulo: 'Avulsa, parcelada ou assinatura — com a conferência antes de lançar.',
  Icon: BadgeDollarSign,
  tone: 'gold',

  bloqueio: () => (pode(PERM.lancar) ? null : `${SEM_PERMISSAO} (falta “financeiro:lancar”).`),

  inicial: (param) => ({
    tipo: '', cliente_id: param && store.get('clientes', param) ? param : '',
    descricao: '', valor: '', vencimento: dataRelativa(7), parcelas: 3,
    categoria: '', conta: contaPadrao(), forma: formaPadrao(), fatura: false, obs: '',
  }),

  descrever: (d) => [nomeTipo(d.tipo), d.cliente_id && nomeCliente(d.cliente_id), d.valor && `R$ ${d.valor}`].filter(Boolean).join(' · ') || 'nada escolhido ainda',

  etapas: (d) => [
    {
      id: 'tipo',
      nome: 'Tipo',
      pergunta: 'Que tipo de cobrança é esta?',
      validar: (x) => ({ tipo: !x.tipo ? 'Escolha o tipo de cobrança.' : null }),
      resumo: (x) => [['Tipo', nomeTipo(x.tipo)]],
      render: ({ dados, definir }) => (
        <NcEscolhaCards>
          {TIPOS.map((t) => (
            <NcEscolhaCard
              key={t.id} {...t} selecionado={dados.tipo === t.id}
              onClick={() => definir((x) => ({ tipo: t.id, categoria: x.categoria || (t.id === 'assinatura' ? 'Mensalidade' : 'Serviço') }))}
            />
          ))}
        </NcEscolhaCards>
      ),
    },
    {
      id: 'cliente',
      nome: 'Cliente',
      pergunta: 'Para quem é a cobrança?',
      validar: (x) => ({ cliente_id: !x.cliente_id ? 'Escolha o cliente.' : null }),
      resumo: (x) => [['Cliente', nomeCliente(x.cliente_id)]],
      render: ({ dados, muda, erro }) => {
        const s = dados.cliente_id ? situacaoDoCliente(dados.cliente_id) : null;
        return (
          <>
            <NcSelect label="Qual cliente?" value={dados.cliente_id} onChange={muda('cliente_id')} options={opClientes('Escolha o cliente')} />
            {erro('cliente_id') && <p className="nc-note">{erro('cliente_id')}</p>}
            {s && (
              <p className="nc-note">
                Hoje ele tem {reais(s.aberto)} em aberto{s.vencidos ? '' : ' e nada vencido'}.{' '}
                {s.vencidos > 0 && <NcTag tone="coral" dot>{s.vencidos} {qtd(s.vencidos, 'título vencido', 'títulos vencidos')} · {reais(s.valorVencido)}</NcTag>}
              </p>
            )}
          </>
        );
      },
    },
    {
      id: 'valor',
      nome: d.tipo === 'parcelada' ? 'Parcelas' : 'Valor',
      pergunta: d.tipo === 'assinatura' ? 'Qual plano, quanto por mês e quando começa?' : d.tipo === 'parcelada' ? 'Qual o total e em quantas vezes?' : 'Do que é, quanto e quando vence?',
      validar: (x) => ({
        descricao: !x.descricao.trim() ? (x.tipo === 'assinatura' ? 'Diga o nome do plano.' : 'Diga do que é a cobrança.') : null,
        valor: !valorDe(x.valor) ? 'Diga o valor.' : null,
        vencimento: erroData(x.vencimento, x.tipo === 'assinatura' ? 'a primeira cobrança' : 'o vencimento'),
      }),
      resumo: (x) => {
        if (x.tipo === 'assinatura') return [['Plano', x.descricao], ['Valor', `${reais(valorDe(x.valor))} por mês`], ['Primeira cobrança', x.vencimento]];
        if (x.tipo === 'parcelada') {
          const p = dividir(valorDe(x.valor), x.parcelas);
          return [['Descrição', x.descricao], ['Total', reais(valorDe(x.valor))], ['Parcelas', `${x.parcelas}x de ${reais(p[0])}`], ['Primeiro vencimento', x.vencimento]];
        }
        return [['Descrição', x.descricao], ['Valor', reais(valorDe(x.valor))], ['Vencimento', x.vencimento]];
      },
      render: ({ dados, muda, erro }) => {
        const p = dados.tipo === 'parcelada' ? dividir(valorDe(dados.valor), dados.parcelas) : [];
        return (
          <>
            <NcTexto
              label={dados.tipo === 'assinatura' ? 'Qual é o plano?' : 'Do que é a cobrança?'}
              value={dados.descricao} onChange={muda('descricao')} erro={erro('descricao')}
              placeholder={dados.tipo === 'assinatura' ? 'Ex.: RainERP Profissional' : 'Ex.: Treinamento da equipe'}
            />
            <div className="nc-form-row">
              <NcDinheiro label={dados.tipo === 'parcelada' ? 'Valor total' : dados.tipo === 'assinatura' ? 'Valor por mês' : 'Qual é o valor?'} value={dados.valor} onChange={muda('valor')} erro={erro('valor')} />
              <NcData label={dados.tipo === 'assinatura' ? 'Primeira cobrança' : dados.tipo === 'parcelada' ? 'Primeiro vencimento' : 'Quando vence?'} value={dados.vencimento} onChange={muda('vencimento')} erro={erro('vencimento')} />
            </div>
            {dados.tipo === 'parcelada' && (
              <>
                <NcStepper label="Em quantas parcelas?" value={dados.parcelas} onChange={muda('parcelas')} min={2} max={24} sufixo="x" />
                {valorDe(dados.valor) > 0 && (
                  <div className="nc-fluxo-previa" aria-label="Prévia das parcelas">
                    {p.map((v, i) => (
                      <span key={i}><strong>{reais(v)}</strong>{i + 1}/{p.length} · {somarMeses(dados.vencimento, i)}</span>
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        );
      },
    },
    ...(d.tipo !== 'assinatura' ? [{
      id: 'recebimento',
      nome: 'Recebimento',
      pergunta: 'Onde e como vai receber?',
      ajuda: 'Isto decide em que conta o dinheiro cai quando der baixa e em que linha do resultado ele entra.',
      validar: (x) => ({
        categoria: !x.categoria ? 'Escolha a categoria.' : null,
        conta: !x.conta ? 'Escolha a conta.' : null,
      }),
      resumo: (x) => [['Categoria', x.categoria], ['Conta', x.conta], ['Forma', x.forma], x.tipo === 'avulsa' && ['Fatura', x.fatura ? 'Emitir junto' : 'Não'], x.obs && ['Observação', x.obs]],
      render: ({ dados, muda }) => (
        <>
          <div className="nc-form-row">
            <NcSelect label="Qual categoria?" value={dados.categoria} onChange={muda('categoria')} options={opCategorias('receita', dados.categoria)} />
            <NcSelect label="Cai em qual conta?" value={dados.conta} onChange={muda('conta')} options={opContas(dados.conta)} />
          </div>
          <NcSelect label="Como o cliente paga?" value={dados.forma} onChange={muda('forma')} options={opFormas(dados.forma)} />
          {dados.tipo === 'avulsa' && (
            <NcSwitch
              label="Emitir a fatura junto"
              descricao={`A ${store.settings().financeiro?.notaTipo || 'NFS-e'} nasce ligada ao título: pagar um quita o outro.`}
              checked={dados.fatura} onChange={muda('fatura')}
            />
          )}
          <NcTextoLongo label="Observação" value={dados.obs} onChange={muda('obs')} opcional />
        </>
      ),
    }] : []),
  ],

  avisos: (d) => {
    const s = d.cliente_id ? situacaoDoCliente(d.cliente_id) : null;
    const cli = d.cliente_id && store.get('clientes', d.cliente_id);
    return [
      s?.vencidos && `${nomeCliente(d.cliente_id)} tem ${s.vencidos} ${qtd(s.vencidos, 'título vencido', 'títulos vencidos')}, somando ${reais(s.valorVencido)}.`,
      cli?.status === 'prospect' && 'Esse cliente ainda está “em negociação”.',
      d.vencimento && diasAte(d.vencimento) < 0 && 'O primeiro vencimento já passou: o título nasce vencido.',
    ].filter(Boolean);
  },

  acao: { rotulo: 'Lançar cobrança', sub: 'Grava em A receber', Icon: BadgeDollarSign },

  executar: (d) => {
    if (!pode(PERM.lancar)) throw new Error(SEM_PERMISSAO);
    const valor = valorDe(d.valor);
    const cliente = nomeCliente(d.cliente_id);
    if (d.tipo === 'assinatura') {
      const a = store.insert('assinaturas', {
        cliente_id: d.cliente_id, plano: d.descricao.trim(), valor, inicio: hojeBR(), proxima: d.vencimento, status: 'ativa',
      });
      registrar({ categoria: 'dados', acao: 'fluxo', colecao: 'assinaturas', texto: `ativou assinatura de ${cliente} (${reais(valor)}/mês) pelo fluxo guiado` });
      return { assinatura: a, titulos: [], fatura: null };
    }
    const partes = d.tipo === 'parcelada' ? dividir(valor, d.parcelas) : [valor];
    const titulos = lancarComParcelas({
      descricao: `${d.descricao.trim()} — ${cliente}`, tipo: 'receita', valor: partes[0], data: d.vencimento, pago: false,
      cliente_id: d.cliente_id, categoria: d.categoria, conta: d.conta, forma_pagamento: d.forma, obs: d.obs.trim(),
    }, { mensal: partes.length > 1, repeticoes: partes.length });
    const ult = titulos[titulos.length - 1];
    if (partes.length > 1 && ult.valor !== partes[partes.length - 1]) {
      store.update('lancamentos', ult.id, { valor: partes[partes.length - 1] });
    }
    let fatura = null;
    if (d.tipo === 'avulsa' && d.fatura) {
      fatura = store.insert('faturas', {
        codigo: store.proximoCodigo('faturas', 'NFS'), cliente_id: d.cliente_id, emissao: hojeBR(), vencimento: d.vencimento,
        valor, status: 'emitida', tipo: store.settings().financeiro?.notaTipo || 'NFS-e', itens: d.descricao.trim(), lancamento_id: titulos[0].id,
      });
      store.update('lancamentos', titulos[0].id, { fatura_id: fatura.id });
    }
    registrar({ categoria: 'dados', acao: 'fluxo', colecao: 'lancamentos', texto: `lançou cobrança ${d.tipo} de ${cliente} (${reais(valor)}${partes.length > 1 ? ` em ${partes.length}x` : ''}) pelo fluxo guiado` });
    return { assinatura: null, titulos, fatura };
  },

  resultado: (r, d) => ({
    titulo: r.assinatura ? 'Assinatura ativa' : r.titulos.length > 1 ? `${r.titulos.length} parcelas lançadas` : 'Cobrança lançada',
    subtitulo: `${nomeCliente(d.cliente_id)} · ${reais(valorDe(d.valor))}${r.assinatura ? ' por mês' : ''}`,
    comprovante: [
      ['Tipo', nomeTipo(d.tipo)],
      ['Cliente', nomeCliente(d.cliente_id)],
      r.assinatura ? ['Plano', r.assinatura.plano] : ['Descrição', d.descricao],
      ['Valor', r.assinatura ? `${reais(r.assinatura.valor)} por mês` : reais(valorDe(d.valor))],
      r.titulos.length > 1 && ['Parcelas', r.titulos.map((t) => t.parcela).join(' · ')],
      [r.assinatura ? 'Primeira cobrança' : 'Vencimento', d.vencimento],
      r.fatura && ['Fatura', `${r.fatura.codigo} emitida`],
    ],
    links: [
      r.assinatura && { titulo: 'Assinatura', sub: 'Financeiro → Assinaturas', rota: `assinaturas/${r.assinatura.id}` },
      r.titulos.length > 0 && { titulo: r.titulos.length > 1 ? 'Parcelas em A receber' : 'Título em A receber', sub: 'Financeiro → A receber', rota: 'receber' },
      r.fatura && { titulo: `Fatura ${r.fatura.codigo}`, sub: 'Financeiro → Faturamento', rota: `faturamento/${r.fatura.id}` },
      { titulo: 'Ficha do cliente', sub: 'Cobranças, atendimentos e projetos', rota: `clientes/${d.cliente_id}` },
    ].filter(Boolean),
    nota: r.assinatura ? 'A fatura de cada mês sai pelo “Gerar faturas” de Assinaturas, sete dias antes da cobrança.' : null,
  }),
};
