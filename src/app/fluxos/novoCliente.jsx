import React from 'react';
import { UserPlus, Ban, Repeat, Receipt, Layers, FolderKanban, CircleSlash, Handshake } from 'lucide-react';
import { NcSelect } from '../../neo';
import { NcEscolhaCard, NcEscolhaCards } from '../../neo/NcFlow.jsx';
import {
  NcTexto, NcTextoLongo, NcEmail, NcTelefone, NcDocumento, NcData, NcDinheiro, NcStepper, NcSegmentado,
} from '../../neo/NcFields.jsx';
import { validarEmail, validarTelefone, validarDocumento, digitos } from '../../neo/mascaras.js';
import { store, registrar, nomeColaborador, CURRENT_USER } from '../../dados/store.js';
import { hojeBR, dataRelativa } from '../../dados/datas.js';
import { opCadastro, opColaboradores } from '../opcoes.js';
import { comNovo } from '../../neo/cadastroRapido.js';
import { euPosso } from '../../telas/sistema/Usuarios.jsx';
import { pode as podeFin, PERM, contaPadrao, lancarComParcelas } from '../../telas/financeiro/regras.js';
import { garantirModelos, criarDoModelo, linhas } from '../../telas/projetos/comum.js';
import { valorDe, reais, dividir, erroData, antesDe } from './comum.js';
import { qtd } from '../../dados/texto.js';

/* =========================================================
   NOVO CLIENTE GUIADO — cliente, contrato, cobrança e implantação
   =========================================================
   Por que é fluxo (Fonte 26 §11): muitos grupos relacionados
   (empresa, contato, contrato, cobrança, projeto), consequência
   financeira (assinatura e parcelas em A receber) e caminhos
   diferentes (em negociação não tem contrato; mensalidade não é
   valor fechado). O modal rápido de Clientes continua para quem
   só quer pôr o nome na lista.

   Tudo nasce ligado: contrato → cliente (fim do contrato na
   ficha), assinatura e títulos → cliente e contrato, projeto →
   cliente. Sem a permissão de lançar no financeiro, contrato e
   projeto entram e as cobranças não — e a revisão avisa antes.
   ========================================================= */

const STATUS = [
  { value: 'ativo', label: 'Cliente ativo' },
  { value: 'prospect', label: 'Em negociação' },
];

const CONTRATOS = [
  { id: 'nenhum', titulo: 'Sem contrato agora', descricao: 'Só o cadastro. O contrato entra depois, em Contratos.', Icon: CircleSlash, tone: 'gray' },
  { id: 'mensal', titulo: 'Mensalidade', descricao: 'Licença e suporte todo mês — vira assinatura e receita recorrente.', Icon: Repeat, tone: 'purple' },
  { id: 'fechado', titulo: 'Valor fechado', descricao: 'Implantação ou consultoria, à vista ou em parcelas.', Icon: Receipt, tone: 'gold' },
  { id: 'ambos', titulo: 'Mensalidade + implantação', descricao: 'O pacote completo: assinatura e as parcelas da implantação.', Icon: Layers, tone: 'green' },
];
const temMensal = (d) => d.contrato === 'mensal' || d.contrato === 'ambos';
const temFechado = (d) => d.contrato === 'fechado' || d.contrato === 'ambos';
const comContrato = (d) => d.status === 'ativo' && d.contrato && d.contrato !== 'nenhum';

const opSistemas = () => {
  const l = opCadastro('sistema').map((o) => o.value);
  return comNovo(l.length ? [...l, 'RainERP + RainPDV'] : ['RainERP', 'RainPDV', 'RainERP + RainPDV'], 'cadastro:sistema');
};
const opTiposContrato = () => {
  const l = opCadastro('tipo_contrato').map((o) => o.value);
  return comNovo((l.length ? l : ['Licença + suporte', 'Implantação', 'Consultoria', 'Desenvolvimento sob medida']).map((v) => ({ value: v, label: v })), 'cadastro:tipo_contrato');
};
const modelos = () => { garantirModelos(); return store.list('modelos_projeto'); };

const mesmoDocumento = (doc) => digitos(doc) && store.list('clientes').find((c) => digitos(c.documento) === digitos(doc));
const mesmoNome = (nome) => nome.trim() && store.list('clientes').find((c) => String(c.nome).trim().toLowerCase() === nome.trim().toLowerCase());

export const fluxoNovoCliente = {
  id: 'novo-cliente',
  versao: 1,
  titulo: 'Novo cliente guiado',
  subtitulo: 'Empresa, contato, contrato, cobrança e implantação — tudo ligado de uma vez.',
  Icon: UserPlus,
  tone: 'green',

  bloqueio: () => (euPosso('cliente:criar') ? null
    : 'Seu papel não permite cadastrar clientes (falta a permissão “cliente:criar”). Peça a um administrador em Usuários e permissões.'),

  inicial: () => ({
    nome: '', documento: '', cidade: '', sistema: opSistemas()[0], status: 'ativo',
    contato: '', cargo: '', email: '', telefone: '', obs: '',
    contrato: '', tipo_contrato: 'Licença + suporte', responsavel_id: CURRENT_USER.colaborador_id,
    inicio: hojeBR(), fim: dataRelativa(365),
    valor_mensal: '', primeira_cobranca: dataRelativa(30),
    valor_total: '', parcelas: 1, vencimento_fechado: dataRelativa(15),
    implantacao: '', modelo_id: '', projeto_resp: CURRENT_USER.colaborador_id, projeto_prazo: dataRelativa(60),
  }),

  descrever: (d) => d.nome || 'cliente sem nome ainda',

  etapas: (d) => [
    {
      id: 'empresa',
      nome: 'Empresa',
      pergunta: 'Quem é o novo cliente?',
      ajuda: 'Se ainda está em negociação, o fluxo pula contrato e implantação.',
      validar: (x) => ({
        nome: !x.nome.trim() ? 'Escreva o nome do cliente.' : null,
        documento: validarDocumento(x.documento)
          || (mesmoDocumento(x.documento) ? `Esse CPF/CNPJ já é de ${mesmoDocumento(x.documento).nome}.` : null),
      }),
      resumo: (x) => [['Nome', x.nome], ['CPF/CNPJ', x.documento || '—'], ['Cidade', x.cidade || '—'], ['Sistema', x.sistema], ['Situação', STATUS.find((s) => s.value === x.status)?.label]],
      render: ({ dados, muda, erro }) => (
        <>
          <div className="nc-form-row">
            <NcTexto label="Qual é o nome?" value={dados.nome} onChange={muda('nome')} erro={erro('nome')} aviso={mesmoNome(dados.nome) ? 'Já existe um cliente com esse nome — confira se não é o mesmo.' : null} />
            <NcDocumento value={dados.documento} onChange={muda('documento')} erro={erro('documento')} opcional />
          </div>
          <div className="nc-form-row">
            <NcTexto label="De que cidade?" value={dados.cidade} onChange={muda('cidade')} opcional />
            <NcSelect label="Usa qual sistema?" value={dados.sistema} onChange={muda('sistema')} options={opSistemas()} />
          </div>
          <NcSegmentado label="Em que situação?" value={dados.status} onChange={muda('status')} options={STATUS} />
        </>
      ),
    },
    {
      id: 'contato',
      nome: 'Contato',
      pergunta: 'Com quem falamos lá?',
      ajuda: 'O e-mail é obrigatório: é por ele que o atendimento reconhece o cliente.',
      validar: (x) => ({
        contato: !x.contato.trim() ? 'Diga com quem falamos nesse cliente.' : null,
        email: !x.email.trim() ? 'Escreva o e-mail do contato.' : validarEmail(x.email),
        telefone: validarTelefone(x.telefone),
      }),
      resumo: (x) => [['Contato', `${x.contato}${x.cargo ? ` (${x.cargo})` : ''}`], ['E-mail', x.email], ['Telefone', x.telefone || '—']],
      render: ({ dados, muda, erro }) => (
        <>
          <div className="nc-form-row">
            <NcTexto label="Qual é o nome do contato?" value={dados.contato} onChange={muda('contato')} erro={erro('contato')} placeholder="Ex.: Carlos Alberto" />
            <NcTexto label="Qual é o cargo?" value={dados.cargo} onChange={muda('cargo')} placeholder="Ex.: Diretor de TI" opcional />
          </div>
          <div className="nc-form-row">
            <NcEmail label="Qual é o e-mail?" value={dados.email} onChange={muda('email')} erro={erro('email')} />
            <NcTelefone value={dados.telefone} onChange={muda('telefone')} erro={erro('telefone')} opcional />
          </div>
          <NcTextoLongo label="Notas internas" value={dados.obs} onChange={muda('obs')} placeholder="Como chegou, o que pediu, quem indicou" opcional />
        </>
      ),
    },
    ...(d.status === 'ativo' ? [{
      id: 'contrato',
      nome: 'Contrato',
      pergunta: 'Como ele vai pagar?',
      ajuda: 'Cada escolha muda a próxima etapa. Dá para voltar e trocar sem perder o resto.',
      validar: (x) => ({ contrato: !x.contrato ? 'Escolha uma das formas de contrato.' : null }),
      resumo: (x) => [['Contrato', CONTRATOS.find((c) => c.id === x.contrato)?.titulo]],
      render: ({ dados, set }) => (
        <NcEscolhaCards>
          {CONTRATOS.map((c) => (
            <NcEscolhaCard key={c.id} {...c} selecionado={dados.contrato === c.id} onClick={() => set('contrato', c.id)} />
          ))}
        </NcEscolhaCards>
      ),
    }] : []),
    ...(comContrato(d) ? [{
      id: 'valores',
      nome: 'Valores',
      pergunta: 'Quanto, de quando a quando?',
      validar: (x) => ({
        inicio: erroData(x.inicio, 'quando o contrato começa'),
        fim: erroData(x.fim, 'quando o contrato termina') || (antesDe(x.fim, x.inicio) ? 'O fim precisa ser depois do começo.' : null),
        valor_mensal: temMensal(x) && !valorDe(x.valor_mensal) ? 'Diga o valor da mensalidade.' : null,
        primeira_cobranca: temMensal(x) ? erroData(x.primeira_cobranca, 'a primeira cobrança') : null,
        valor_total: temFechado(x) && !valorDe(x.valor_total) ? 'Diga o valor fechado.' : null,
        vencimento_fechado: temFechado(x) ? erroData(x.vencimento_fechado, 'o primeiro vencimento') : null,
      }),
      resumo: (x) => [
        ['Tipo', x.tipo_contrato], ['Vigência', `${x.inicio} a ${x.fim}`], ['Quem cuida', nomeColaborador(x.responsavel_id)],
        temMensal(x) && ['Mensalidade', `${reais(valorDe(x.valor_mensal))} · 1ª em ${x.primeira_cobranca}`],
        temFechado(x) && ['Valor fechado', `${reais(valorDe(x.valor_total))} em ${x.parcelas}x · 1º venc. ${x.vencimento_fechado}`],
      ],
      render: ({ dados, muda, erro }) => {
        const partes = dividir(valorDe(dados.valor_total), dados.parcelas);
        return (
          <>
            <div className="nc-form-row">
              <NcSelect label="Que tipo de contrato?" value={dados.tipo_contrato} onChange={muda('tipo_contrato')} options={opTiposContrato()} />
              <NcSelect label="Quem cuida do contrato?" value={dados.responsavel_id} onChange={muda('responsavel_id')} options={opColaboradores()} />
            </div>
            <div className="nc-form-row">
              <NcData label="Começa em" value={dados.inicio} onChange={muda('inicio')} erro={erro('inicio')} />
              <NcData label="Termina em" value={dados.fim} onChange={muda('fim')} erro={erro('fim')} />
            </div>
            {temMensal(dados) && (
              <div className="nc-form-row">
                <NcDinheiro label="Valor da mensalidade" value={dados.valor_mensal} onChange={muda('valor_mensal')} erro={erro('valor_mensal')} />
                <NcData label="Primeira cobrança" value={dados.primeira_cobranca} onChange={muda('primeira_cobranca')} erro={erro('primeira_cobranca')} />
              </div>
            )}
            {temFechado(dados) && (
              <>
                <div className="nc-form-row">
                  <NcDinheiro label="Valor fechado (total)" value={dados.valor_total} onChange={muda('valor_total')} erro={erro('valor_total')} />
                  <NcStepper label="Em quantas parcelas?" value={dados.parcelas} onChange={muda('parcelas')} min={1} max={24} sufixo="x" />
                </div>
                <NcData label="Primeiro vencimento" value={dados.vencimento_fechado} onChange={muda('vencimento_fechado')} erro={erro('vencimento_fechado')} />
                {valorDe(dados.valor_total) > 0 && dados.parcelas > 1 && (
                  <p className="nc-note">{dados.parcelas} parcelas mensais de {reais(partes[0])}{partes[0] !== partes[partes.length - 1] ? ` (a última de ${reais(partes[partes.length - 1])})` : ''}.</p>
                )}
              </>
            )}
          </>
        );
      },
    }] : []),
    ...(d.status === 'ativo' ? [{
      id: 'implantacao',
      nome: 'Implantação',
      pergunta: 'Já abre o projeto de implantação?',
      ajuda: 'O projeto nasce de um modelo, com uma tarefa em “A fazer” para cada etapa.',
      validar: (x) => ({
        implantacao: !x.implantacao ? 'Diga se abre o projeto agora ou depois.' : null,
        modelo_id: x.implantacao === 'modelo' && !x.modelo_id ? 'Escolha o modelo do projeto.' : null,
        projeto_prazo: x.implantacao === 'modelo' ? erroData(x.projeto_prazo, 'o prazo do projeto') : null,
      }),
      resumo: (x) => (x.implantacao === 'modelo'
        ? [['Projeto', store.get('modelos_projeto', x.modelo_id)?.nome], ['Responsável', nomeColaborador(x.projeto_resp)], ['Prazo', x.projeto_prazo]]
        : [['Projeto', 'Depois']]),
      render: ({ dados, set, muda, erro }) => {
        const podeProjeto = euPosso('projeto:criar');
        return (
          <>
            <NcEscolhaCards>
              <NcEscolhaCard Icon={Ban} tone="gray" titulo="Depois" descricao="Sem projeto por enquanto." selecionado={dados.implantacao === 'nao'} onClick={() => set('implantacao', 'nao')} />
              <NcEscolhaCard
                Icon={FolderKanban} tone="green" titulo="Abrir agora" descricao="Projeto de implantação a partir de um modelo."
                selecionado={dados.implantacao === 'modelo'} onClick={() => set('implantacao', 'modelo')}
                desabilitado={!podeProjeto} motivo="Seu papel não tem “projeto:criar”."
              />
            </NcEscolhaCards>
            {dados.implantacao === 'modelo' && (
              <>
                <div className="nc-form-row">
                  <NcSelect
                    label="A partir de qual modelo?" value={dados.modelo_id} onChange={muda('modelo_id')}
                    options={[{ value: '', label: 'Escolha o modelo' }, ...modelos().map((m) => ({ value: m.id, label: `${m.nome} (${linhas(m.tarefas).length} etapas)` }))]}
                  />
                  <NcSelect label="Quem toca o projeto?" value={dados.projeto_resp} onChange={muda('projeto_resp')} options={opColaboradores()} />
                </div>
                <NcData label="Prazo do projeto" value={dados.projeto_prazo} onChange={muda('projeto_prazo')} erro={erro('projeto_prazo') || erro('modelo_id')} />
              </>
            )}
          </>
        );
      },
    }] : []),
  ],

  avisos: (d) => [
    mesmoNome(d.nome) && `Já existe um cliente chamado ${mesmoNome(d.nome).nome}. Confira se não é duplicado.`,
    comContrato(d) && (temMensal(d) || temFechado(d)) && !podeFin(PERM.lancar)
      && 'Seu papel não lança no financeiro (financeiro:lancar): o contrato será registrado, mas a assinatura e as parcelas não. Peça a quem cuida do financeiro.',
    d.status === 'prospect' && 'Em negociação: ele entra só no cadastro. Contrato e implantação ficam para quando fechar.',
  ].filter(Boolean),

  acao: { rotulo: 'Cadastrar cliente', sub: 'Cria cliente, contrato, cobranças e projeto', Icon: Handshake },

  executar: (d) => {
    const ativo = d.status === 'ativo';
    const cliente = store.insert('clientes', {
      nome: d.nome.trim(), documento: digitos(d.documento), cidade: d.cidade.trim(), sistema: d.sistema, status: d.status,
      contato: d.contato.trim(), cargo: d.cargo.trim(), email: d.email.trim(), telefone: digitos(d.telefone), obs: d.obs.trim(),
      contrato_fim: comContrato(d) ? d.fim : null,
    });
    const r = { cliente, contrato: null, assinatura: null, parcelas: [], projeto: null };
    if (comContrato(d)) {
      r.contrato = store.insert('contratos', {
        codigo: store.proximoCodigo('contratos', 'CTR'), cliente_id: cliente.id, tipo: d.tipo_contrato,
        responsavel_id: d.responsavel_id, inicio: d.inicio, fim: d.fim, status: 'vigente',
        valor_mensal: temMensal(d) ? valorDe(d.valor_mensal) : 0, valor_total: temFechado(d) ? valorDe(d.valor_total) : 0,
      });
      if (podeFin(PERM.lancar)) {
        if (temMensal(d)) {
          r.assinatura = store.insert('assinaturas', {
            cliente_id: cliente.id, contrato_id: r.contrato.id, plano: `${d.sistema} — ${d.tipo_contrato}`,
            valor: valorDe(d.valor_mensal), inicio: d.inicio, proxima: d.primeira_cobranca, status: 'ativa',
          });
        }
        if (temFechado(d)) {
          const partes = dividir(valorDe(d.valor_total), d.parcelas);
          r.parcelas = lancarComParcelas({
            descricao: `Implantação ${d.sistema} — ${cliente.nome}`, tipo: 'receita', valor: partes[0], data: d.vencimento_fechado,
            pago: false, cliente_id: cliente.id, contrato_id: r.contrato.id, categoria: 'Serviço', conta: contaPadrao(),
          }, { mensal: partes.length > 1, repeticoes: partes.length });
          const ultima = r.parcelas[r.parcelas.length - 1];
          if (ultima && ultima.valor !== partes[partes.length - 1]) store.update('lancamentos', ultima.id, { valor: partes[partes.length - 1] });
        }
      }
    }
    if (ativo && d.implantacao === 'modelo' && euPosso('projeto:criar')) {
      const m = store.get('modelos_projeto', d.modelo_id);
      if (m) {
        r.projeto = criarDoModelo({ nome: m.nome, tarefas: linhas(m.tarefas) }, {
          nome: `${m.nome} — ${cliente.nome}`, cliente_id: cliente.id, responsavel_id: d.projeto_resp,
          prazo: d.projeto_prazo, status: 'planejado', descricao: `Implantação de ${cliente.nome} a partir do modelo "${m.nome}".`,
        });
      }
    }
    registrar({
      categoria: 'dados', acao: 'fluxo', colecao: 'clientes',
      texto: `cadastrou ${cliente.nome} pelo fluxo guiado${r.contrato ? ` (${r.contrato.codigo}` : ''}${r.assinatura ? ', assinatura' : ''}${r.parcelas.length ? `, ${r.parcelas.length} ${qtd(r.parcelas.length, 'parcela', 'parcelas')}` : ''}${r.projeto ? `, projeto ${r.projeto.codigo}` : ''}${r.contrato ? ')' : ''}`,
    });
    return r;
  },

  resultado: (r, d) => ({
    titulo: `${r.cliente.nome} está no cadastro`,
    subtitulo: r.contrato ? `Contrato ${r.contrato.codigo} vigente até ${r.contrato.fim}` : (d.status === 'prospect' ? 'Em negociação' : 'Sem contrato por enquanto'),
    comprovante: [
      ['Cliente', r.cliente.nome],
      ['Contato', `${r.cliente.contato} · ${r.cliente.email}`],
      r.contrato && ['Contrato', `${r.contrato.codigo} · ${r.contrato.tipo}`],
      r.assinatura && ['Assinatura', `${reais(r.assinatura.valor)} por mês · 1ª cobrança ${r.assinatura.proxima}`],
      r.parcelas.length > 0 && ['A receber', `${r.parcelas.length} ${qtd(r.parcelas.length, 'parcela', 'parcelas')} somando ${reais(valorDe(d.valor_total))} · 1º venc. ${d.vencimento_fechado}`],
      r.projeto && ['Projeto', `${r.projeto.codigo} · ${r.projeto.nome}`],
    ],
    links: [
      { titulo: 'Ficha do cliente', sub: 'Comercial → Clientes', rota: `clientes/${r.cliente.id}` },
      r.contrato && { titulo: `Contrato ${r.contrato.codigo}`, sub: 'Comercial → Contratos', rota: `contratos/${r.contrato.id}` },
      r.assinatura && { titulo: 'Assinatura', sub: 'Financeiro → Assinaturas', rota: `assinaturas/${r.assinatura.id}` },
      r.parcelas.length > 0 && { titulo: 'Parcelas da implantação', sub: 'Financeiro → A receber', rota: 'receber' },
      r.projeto && { titulo: `Projeto ${r.projeto.codigo}`, sub: 'Projetos', rota: `projetos/${r.projeto.id}` },
    ].filter(Boolean),
    nota: 'Tudo nasceu ligado ao cliente: a ficha dele já mostra contrato, cobranças e projeto.',
  }),
};
