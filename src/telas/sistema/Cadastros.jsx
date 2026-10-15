import React from 'react';
import {
  Tags, Building, BadgeCheck, LifeBuoy, PiggyBank, Landmark, CreditCard, AppWindow, Radio, Tag,
  MessageSquareText, Layers, Truck, Megaphone, KeyRound, BookOpen, Newspaper, Folder, FileSignature,
  HandCoins, Mail, DoorOpen, DoorClosed,
} from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { store, useCollection } from '../../dados/store.js';
import { brl } from '../../neo';
import { cfgPapeis, euPosso } from './Usuarios.jsx';

/* Cadastros: as listas mestras que alimentam os seletores
   (o ManagedSelect / CAD_TIPOS do RainByte). Uma lista por tipo,
   todas com o mesmo jeito de criar, renomear e apagar. Apagar não
   mexe em registros antigos — eles guardam o nome.

   Campos a mais, como no original:
     categoria_financeira → é receita ou despesa (ftipo)
     conta                → saldo inicial (saldo)
     tag                  → cor da etiqueta (cor, um tom do Neo)
   e, do Neo:
     pasta_documento      → dentro de qual pasta (pai) — a "pasta
                            pai" do NewFolderModal
     modelo_email         → nome + texto do modelo (o EmailTemplates)

   Registros antigos são aceitos como vierem: ftipo "Receita" ou
   'receita', cor de etiqueta "var(--red)" ou 'coral'.

   "Perfis de acesso" (o tipo `perfil` do original) não é uma lista
   de nomes solta: é a mesma lista de papéis de Usuários e
   permissões, para o perfil escolhido valer de verdade.

   Tipos com `padrao`: enquanto a lista estiver vazia, as telas usam
   essas opções; o primeiro item cadastrado passa a mandar. */

export const TIPOS_CADASTRO = [
  // Os 12 do CAD_TIPOS do original. `padrao` = os itens da semente
  // do original (api/seed.js), com acento: valem enquanto a lista
  // estiver vazia, para nenhum seletor nascer sem opção.
  { id: 'departamento', label: 'Departamentos', um: 'departamento', Icon: Building,
    padrao: ['Desenvolvimento', 'Suporte', 'Comercial', 'Financeiro', 'Design', 'Projetos', 'Administrativo', 'Infraestrutura', 'Diretoria'] },
  { id: 'cargo', label: 'Cargos', um: 'cargo', Icon: BadgeCheck,
    padrao: ['Tech Lead', 'Full Stack Dev', 'Backend Dev', 'Frontend Dev', 'QA Engineer', 'UX Designer', 'Suporte N2', 'CS Specialist', 'Analista de Sistemas', 'DevOps', 'Product Owner', 'Analista Financeiro'] },
  { id: 'nivel', label: 'Níveis', um: 'nível', Icon: Layers, padrao: ['Júnior', 'Pleno', 'Sênior'] },
  { id: 'perfil', label: 'Perfis de acesso', um: 'perfil', Icon: KeyRound, papeis: true },
  { id: 'categoria_chamado', label: 'Categorias de chamado', um: 'categoria', Icon: LifeBuoy,
    padrao: ['Suporte', 'Fiscal', 'Estoque', 'PDV', 'TEF', 'Financeiro', 'Relatório', 'Infraestrutura', 'Cadastro', 'Contábil'] },
  { id: 'categoria_financeira', label: 'Categorias financeiras', um: 'categoria', Icon: PiggyBank, ftipo: true },
  { id: 'conta', label: 'Contas bancárias', um: 'conta', Icon: Landmark, saldo: true,
    padrao: ['Banco do Brasil', 'Itaú', 'Bradesco', 'Caixa'] },
  { id: 'forma_pagamento', label: 'Formas de pagamento', um: 'forma de pagamento', Icon: CreditCard,
    padrao: ['Pix', 'Boleto', 'Cartão de crédito', 'Cartão de débito', 'Transferência', 'Dinheiro', 'Débito automático'] },
  { id: 'fornecedor', label: 'Fornecedores', um: 'fornecedor', Icon: Truck,
    padrao: ['Imobiliária Centro', 'CloudProvider', 'Telecom', 'Contabilidade Silva', 'Equipe (folha)', 'Energia elétrica', 'Software e licenças'] },
  { id: 'sistema', label: 'Sistemas e produtos', um: 'sistema', Icon: AppWindow,
    padrao: ['RainERP', 'RainPDV', 'RainByte Fiscal', 'RainByte Bridge'] },
  { id: 'canal', label: 'Canais de atendimento', um: 'canal', Icon: Radio, padrao: ['WhatsApp', 'E-mail', 'Portal'] },
  { id: 'tag', label: 'Etiquetas', um: 'etiqueta', Icon: Tag, cor: true },
  // Do Neo (não existem no CAD_TIPOS do original, mas têm tela que os usa):
  { id: 'resposta_pronta', label: 'Respostas prontas', um: 'resposta', Icon: MessageSquareText, longo: true },
  { id: 'origem_lead', label: 'Origens de oportunidade', um: 'origem', Icon: Megaphone,
    padrao: ['Site', 'Indicação', 'WhatsApp', 'Feira', 'Outro'] },
  { id: 'categoria_artigo', label: 'Categorias de artigo', um: 'categoria', Icon: BookOpen,
    padrao: ['Suporte', 'Fiscal', 'Produtos', 'Processos', 'Tecnologia', 'Financeiro', 'Geral'] },
  { id: 'categoria_comunicado', label: 'Assuntos de comunicado', um: 'assunto', Icon: Newspaper,
    padrao: ['Geral', 'Pessoas', 'Tecnologia', 'Comercial'] },
  { id: 'pasta_documento', label: 'Pastas de documentos', um: 'pasta', Icon: Folder, pai: true,
    padrao: ['Contratos', 'Financeiro', 'Projetos', 'Fiscal', 'Recursos Humanos', 'Comercial', 'Suporte', 'Outros'] },
  { id: 'tipo_contrato', label: 'Tipos de contrato', um: 'tipo', Icon: FileSignature,
    padrao: ['Licença + suporte', 'Licença', 'Implantação', 'Consultoria', 'Parceria'] },
  { id: 'categoria_reembolso', label: 'Categorias de reembolso', um: 'categoria', Icon: HandCoins,
    padrao: ['Internet', 'Equipamento', 'Viagem', 'Software', 'Outros'] },
  // Passos do checklist de entrada e de saída (telas/equipe/Onboarding.jsx).
  { id: 'passo_entrada', label: 'Passos de entrada', um: 'passo', Icon: DoorOpen,
    padrao: ['Enviar notebook', 'Criar acessos (e-mail, git)', 'Apresentar o time', 'Definir padrinho', 'Treinamento de produto', 'Primeira tarefa'] },
  { id: 'passo_saida', label: 'Passos de saída', um: 'passo', Icon: DoorClosed,
    padrao: ['Revogar acessos', 'Recolher equipamento', 'Conversa de desligamento', 'Transferir responsabilidades'] },
  // Modelo de e-mail: nome (o que aparece no seletor) + texto (o corpo).
  { id: 'modelo_email', label: 'Modelos de e-mail', um: 'modelo', Icon: Mail, corpo: true },
];

/** Opções padrão de um tipo (as que valem enquanto a lista está vazia). */
export const padraoDe = (tipo) => TIPOS_CADASTRO.find((t) => t.id === tipo)?.padrao || [];

/** Nomes de um tipo: os cadastrados, ou o padrão se não houver nenhum. */
export function nomesDoCadastro(tipo) {
  const nomes = store.list('cadastros').filter((c) => c.tipo === tipo).map((c) => c.nome);
  return nomes.length ? nomes : padraoDe(tipo);
}

/** Antes do primeiro cadastro rápido numa lista vazia, grava as
    opções padrão — senão elas sumiriam dos seletores. */
export function materializarPadrao(tipo, lista = padraoDe(tipo)) {
  if (store.list('cadastros').some((c) => c.tipo === tipo)) return;
  lista.forEach((nome) => store.insert('cadastros', { tipo, nome, ...padraoDoTipo(tipo) }));
}

/** Valores iniciais dos campos a mais de um tipo (cadastro rápido). */
export function padraoDoTipo(tipo) {
  const t = TIPOS_CADASTRO.find((x) => x.id === tipo) || {};
  return { ...(t.ftipo ? { ftipo: '' } : {}), ...(t.saldo ? { saldo: 0 } : {}), ...(t.cor ? { cor: 'blue' } : {}) };
}

/** Cores de etiqueta: as do original (CORES do CadastroModal) nos tons do Neo. */
export const CORES_ETIQUETA = [
  { value: 'green', label: 'Verde' }, { value: 'blue', label: 'Azul' }, { value: 'purple', label: 'Roxo' },
  { value: 'coral', label: 'Vermelho' }, { value: 'gold', label: 'Amarelo' }, { value: 'teal', label: 'Ciano' },
  { value: 'orange', label: 'Laranja' }, { value: 'gray', label: 'Cinza' },
];
/* Etiquetas antigas (semente do original) guardam a cor como
   variável CSS do tema retrô; aqui elas viram o tom do Neo. */
const COR_ANTIGA = { 'var(--red)': 'coral', 'var(--green)': 'green', 'var(--blue)': 'blue', 'var(--purple)': 'purple', 'var(--yellow)': 'gold', cyan: 'teal' };
/** Tom da etiqueta, tolerante ao formato antigo. */
export const corDaEtiqueta = (c) => COR_ANTIGA[c?.cor] || c?.cor || 'blue';
const nomeCor = (v) => CORES_ETIQUETA.find((c) => c.value === (COR_ANTIGA[v] || v))?.label || 'Azul';

/* Mesmo vocabulário do lançamento (tipo 'receita' | 'despesa');
   vazio = serve para os dois (ex.: "Serviço"). */
const TIPOS_FIN = [{ value: 'receita', label: 'Receita' }, { value: 'despesa', label: 'Despesa' }, { value: '', label: 'As duas' }];
/** "Receita"/"Despesa" (original) ou 'receita'/'despesa' (Neo) → minúsculo. */
const ftipoDe = (c) => String(c?.ftipo || '').toLowerCase();
const rotuloFin = (v) => { const f = String(v || '').toLowerCase(); return f === 'receita' ? 'Receita' : f === 'despesa' ? 'Despesa' : 'Receita e despesa'; };

/** Caminho da pasta: "Financeiro / Contas a pagar". */
function caminhoDaPasta(c) {
  const partes = [c.nome];
  let atual = c;
  const vistos = new Set([c.id]);
  while (atual?.pai) {
    const pai = store.list('cadastros').find((x) => x.tipo === 'pasta_documento' && x.nome === atual.pai);
    if (!pai || vistos.has(pai.id)) { if (!pai) partes.unshift(atual.pai); break; }
    vistos.add(pai.id);
    partes.unshift(pai.nome);
    atual = pai;
  }
  return partes.join(' / ');
}

export function camposDo(t) {
  const c = [{ k: 'nome', l: t.longo ? 'Qual é a resposta?' : t.corpo ? 'Nome do modelo' : 'Qual é o nome?', t: t.longo ? 'longo' : 'texto', obrigatorio: true, foco: true }];
  if (t.corpo) c.push({ k: 'texto', l: 'Texto do modelo', t: 'longo', obrigatorio: true, ajuda: 'Pode usar {cliente} e {nome}.' });
  if (t.ftipo) c.push({ k: 'ftipo', l: 'É receita ou despesa?', t: 'segmentado', opcoes: TIPOS_FIN, ajuda: 'Filtra a lista de categorias no lançamento.' });
  if (t.saldo) c.push({ k: 'saldo', l: 'Qual é o saldo inicial?', t: 'dinheiro', ajuda: 'As baixas de contas a pagar e a receber mexem neste saldo.' });
  if (t.cor) c.push({ k: 'cor', l: 'Qual cor?', t: 'select', opcoes: CORES_ETIQUETA });
  if (t.pai) {
    c.push({
      k: 'pai', l: 'Dentro de qual pasta?', t: 'select',
      opcoes: (f) => [{ value: '', label: 'Na raiz' }, ...store.list('cadastros')
        .filter((x) => x.tipo === t.id && x.id !== f.id && x.nome !== f.nome).map((x) => ({ value: x.nome, label: caminhoDaPasta(x) }))],
    });
  }
  c.push({ k: 'descricao', l: 'Observação', t: 'texto' });
  return c;
}

function cfgDoTipo(t) {
  const doTipo = (lista) => lista.filter((c) => c.tipo === t.id);
  return {
    // Controle de acesso: cadastrar/editar e remover são permissões separadas.
    podeCriar: () => euPosso('cadastro:criar'),
    podeEditar: () => euPosso('cadastro:criar'),
    podeApagar: () => euPosso('cadastro:remover'),
    semPermissao: 'Seu papel não permite cadastrar itens nas listas (cadastro:criar). Peça a um administrador.',
    colecao: 'cadastros',
    depende: ['cadastros'],
    base: (c) => c.tipo === t.id,
    nomePlural: t.label.toLowerCase(),
    objetivo: (todos) => {
      const n = doTipo(todos).length;
      if (!n && t.padrao) return `Lista vazia — as telas usam o padrão: ${t.padrao.join(', ')}. O primeiro item cadastrado passa a valer.`;
      if (t.saldo) return `${n} contas · saldo somado de ${brl(doTipo(todos).reduce((s, c) => s + (Number(c.saldo) || 0), 0))}`;
      return `${n} ${n === 1 ? t.um : t.label.toLowerCase()} · aparecem nos seletores do sistema`;
    },
    vazio: { Icon: t.Icon, titulo: `Nenhum ${t.um} cadastrado`, texto: t.padrao ? `Enquanto isso, valem as opções padrão: ${t.padrao.join(', ')}.` : `Use o botão do rodapé para incluir o primeiro ${t.um}.` },
    busca: (c) => `${c.nome} ${c.ftipo || ''} ${c.pai || ''} ${c.texto || ''} ${c.descricao || ''}`,
    ordenar: t.pai ? (a, b) => caminhoDaPasta(a).localeCompare(caminhoDaPasta(b)) : (a, b) => a.nome.localeCompare(b.nome),
    chips: t.ftipo ? [
      { id: 'receita', label: 'Receitas', filtro: (c) => !ftipoDe(c) || ftipoDe(c) === 'receita' },
      { id: 'despesa', label: 'Despesas', filtro: (c) => !ftipoDe(c) || ftipoDe(c) === 'despesa' },
    ] : undefined,
    linha: (c) => ({
      lead: { Icon: t.Icon, tone: t.cor ? corDaEtiqueta(c) : 'gray' },
      titulo: t.pai ? caminhoDaPasta(c) : c.nome,
      sub: c.descricao || (t.corpo && c.texto ? String(c.texto).replace(/\s+/g, ' ') : t.label),
      tags: [
        t.ftipo && { texto: rotuloFin(c.ftipo), tone: ftipoDe(c) === 'receita' ? 'green' : ftipoDe(c) === 'despesa' ? 'coral' : 'gray' },
        t.cor && { texto: nomeCor(c.cor), tone: corDaEtiqueta(c), dot: true },
      ],
      valor: t.saldo ? { texto: brl(Number(c.saldo) || 0), classe: (Number(c.saldo) || 0) < 0 ? 'despesa' : '' } : undefined,
    }),
    detalhe: (c) => [
      ['Nome', c.nome], ['Lista', t.label],
      t.pai && ['Fica em', c.pai ? caminhoDaPasta(c).split(' / ').slice(0, -1).join(' / ') : 'Na raiz'],
      t.ftipo && ['Vale para', rotuloFin(c.ftipo)],
      t.saldo && ['Saldo', brl(Number(c.saldo) || 0)],
      t.cor && ['Cor', nomeCor(c.cor)],
      t.corpo && ['Texto', c.texto || '—'],
      t.longo && c.texto && ['Texto', c.texto],
      c.descricao && ['Observação', c.descricao],
    ],
    campos: camposDo(t),
    form: {
      titulo: `Novo item em ${t.label}`, acao: 'Incluir',
      tituloEditar: (f) => `Editar ${f.nome || t.um}`,
      padrao: () => ({ tipo: t.id, ...(t.ftipo ? { ftipo: 'despesa' } : {}), ...(t.saldo ? { saldo: 0 } : {}), ...(t.cor ? { cor: 'blue' } : {}), ...(t.pai ? { pai: '' } : {}) }),
      validar: (f) => ({
        nome: f.nome && store.list('cadastros').some((c) => c.tipo === t.id && c.id !== f.id && c.nome.toLowerCase() === f.nome.trim().toLowerCase())
          ? 'Já existe um item com esse nome.' : null,
      }),
      preparar: (d, original) => {
        // Renomear uma pasta leva as subpastas junto.
        if (t.pai && original && original.nome !== d.nome) {
          store.list('cadastros').filter((x) => x.tipo === t.id && x.pai === original.nome).forEach((x) => store.update('cadastros', x.id, { pai: d.nome }));
        }
        // Como o CadastroModal: só o tipo financeiro guarda ftipo e
        // só a conta guarda saldo (numérico, aceita vírgula).
        const pronto = { ...d, tipo: t.id };
        if (t.saldo) pronto.saldo = Number(String(d.saldo ?? 0).replace(',', '.')) || 0;
        if (t.ftipo) pronto.ftipo = ftipoDe(d);
        if (t.cor) pronto.cor = COR_ANTIGA[d.cor] || d.cor || 'blue';
        return pronto;
      },
      avisoCriado: (c) => `${c.nome} incluído.`,
    },
    apagar: {
      descricao: (c) => (t.saldo
        ? 'Some dos seletores. Os lançamentos já registrados nesta conta não são apagados.'
        : t.pai && store.list('cadastros').some((x) => x.tipo === t.id && x.pai === c.nome)
          ? 'Some dos seletores. As subpastas sobem para a raiz; os documentos continuam mostrando o nome.'
          : 'Some dos seletores. Registros antigos continuam mostrando o nome.'),
      executar: (c) => {
        if (t.pai) store.list('cadastros').filter((x) => x.tipo === t.id && x.pai === c.nome).forEach((x) => store.update('cadastros', x.id, { pai: '' }));
        store.remove('cadastros', c.id);
      },
    },
    dock: {
      contexto: (v) => ({ title: `${t.label} — ${v.length}`, subtitle: 'lista mestra' }),
      acao: { Icon: Tags, title: `Novo ${t.um}`, subtitle: `Em ${t.label.toLowerCase()}` },
    },
  };
}

/* Perfis de acesso: os papéis de verdade, com o vocabulário desta tela. */
const cfgPerfis = {
  ...cfgPapeis,
  nomePlural: 'perfis de acesso',
  objetivo: () => 'Os perfis são os papéis de Usuários e permissões: o que cada um pode fazer e ver.',
  dock: {
    contexto: (v) => ({ title: `Perfis de acesso — ${v.length}`, subtitle: 'os mesmos papéis de Usuários' }),
    acao: { Icon: KeyRound, title: 'Novo perfil', subtitle: 'Começa sem permissões' },
  },
};

export default function Cadastros(props) {
  // Contagem por lista no seletor, como os badges das abas do original.
  const todos = useCollection('cadastros');
  const papeis = useCollection('papeis');
  const conta = (t) => (t.papeis ? papeis.length : todos.filter((c) => c.tipo === t.id).length);
  // #/cadastros/<tipo> abre direto na lista certa (vindo de Configurações).
  const ordem = props.param && TIPOS_CADASTRO.some((t) => t.id === props.param)
    ? [TIPOS_CADASTRO.find((t) => t.id === props.param), ...TIPOS_CADASTRO.filter((t) => t.id !== props.param)]
    : TIPOS_CADASTRO;
  const cfg = {
    secoes: ordem.map((t) => ({ id: t.id, label: `${t.label} (${conta(t)})`, Icon: t.Icon, cfg: t.papeis ? cfgPerfis : cfgDoTipo(t) })),
  };
  return <TelaRegistros cfg={cfg} {...props} param={null} />;
}
