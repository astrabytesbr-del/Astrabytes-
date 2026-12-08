import React from 'react';
import { DoorOpen, LogIn, LogOut } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { NcSection, NcProgress } from '../../neo';
import { NcCheckbox } from '../../neo/NcFields.jsx';
import { store, nomeColaborador, iniciaisDe, CURRENT_USER } from '../../dados/store.js';
import { opColaboradores, opCadastro } from '../../app/opcoes.js';
import { hojeBR, quando, cmpData } from '../../dados/datas.js';
import { qtd } from '../../dados/texto.js';

/* Entrada e saída (OnboardingView do RainByte): uma lista de
   passos que se marca. O progresso é a conta dos passos
   marcados — e quando chega a 100%, o processo fecha sozinho
   (status "concluido", como o toggleItem do original).

   Os passos padrão vêm de Configurações → Cadastros ("Passo de
   entrada" / "Passo de saída"); sem cadastro, os do RainByte. */

const PASSOS_PADRAO = {
  entrada: ['Enviar notebook', 'Criar acessos (e-mail, git)', 'Apresentar o time', 'Definir padrinho', 'Treinamento de produto', 'Primeira tarefa'],
  saida: ['Revogar acessos', 'Recolher equipamento', 'Conversa de desligamento', 'Transferir responsabilidades'],
};
export const passos = (tipo) => {
  const cad = opCadastro(tipo === 'entrada' ? 'passo_entrada' : 'passo_saida').map((o) => o.value);
  return cad.length ? cad : PASSOS_PADRAO[tipo];
};

const pct = (o) => Math.round((o.checklist.filter((c) => c.ok).length / Math.max(1, o.checklist.length)) * 100);

/** Abre (ou reaproveita, se já houver um em andamento) o processo de
    entrada/saída de alguém da equipe. Usado pela ficha da pessoa:
    cadastrar alguém abre as boas-vindas; desligar abre a saída. */
export function abrirProcesso(colab, tipo, inicio) {
  const aberto = store.list('onboardings').find((o) => o.colaborador_id === colab.id && o.tipo === tipo && pct(o) < 100);
  if (aberto) return aberto;
  return store.insert('onboardings', {
    tipo, colaborador_id: colab.id, pessoa: colab.nome, cargo: colab.cargo || '',
    responsavel_id: CURRENT_USER.colaborador_id, inicio: inicio || hojeBR(),
    checklist: passos(tipo).map((item) => ({ item, ok: false })), status: 'andamento',
  });
}

const cfg = {
  colecao: 'onboardings',
  depende: ['colaboradores', 'cadastros'],
  nomePlural: 'processos',
  objetivo: (t) => `${t.filter((o) => pct(o) < 100).length} ${qtd(t.filter((o) => pct(o) < 100).length, 'processo', 'processos')} em andamento`,
  metricas: (t) => [
    { label: 'Em andamento', value: t.filter((o) => pct(o) < 100).length, hint: 'processos abertos', tone: 'blue' },
    { label: 'Chegando', value: t.filter((o) => o.tipo === 'entrada' && pct(o) < 100).length, hint: 'entradas', tone: 'skyblue' },
    { label: 'Saindo', value: t.filter((o) => o.tipo === 'saida' && pct(o) < 100).length, hint: 'saídas', tone: 'gray' },
    { label: 'Total', value: t.length, hint: 'entradas e saídas', tone: 'purple' },
  ],
  busca: (o) => `${o.pessoa} ${o.cargo}`,
  abas: [
    { id: 'abertos', label: 'Em andamento', Icon: DoorOpen, filtro: (o) => pct(o) < 100 },
    { id: 'todos', label: 'Todos', Icon: DoorOpen, filtro: () => true },
  ],
  ordenar: cmpData('inicio'),
  linha: (o) => ({
    lead: { iniciais: iniciaisDe(o.pessoa) },
    titulo: o.pessoa,
    sub: `${o.tipo === 'entrada' ? 'Chegando' : 'Saindo'} · ${o.cargo} · começou ${quando(o.inicio)}`,
    tags: [
      { texto: o.tipo === 'entrada' ? 'Entrada' : 'Saída', tone: o.tipo === 'entrada' ? 'skyblue' : 'gray' },
      { texto: pct(o) === 100 ? 'Concluído' : `${pct(o)}%`, tone: pct(o) === 100 ? 'green' : 'blue' },
    ],
  }),
  detalhe: (o) => [['Pessoa', o.pessoa], ['Cargo', o.cargo], ['Conduz', nomeColaborador(o.responsavel_id)], ['Início', `${o.inicio} · ${quando(o.inicio)}`]],
  extra: (o, { onAviso }) => (
    <NcSection title={`Passos · ${pct(o)}%`}>
      <NcProgress value={pct(o)} tone={pct(o) === 100 ? 'green' : 'blue'} />
      {o.checklist.map((c, i) => (
        <NcCheckbox
          key={c.item}
          label={c.item}
          checked={c.ok}
          onChange={(marcado) => {
            const checklist = o.checklist.map((x, j) => (j === i ? { ...x, ok: marcado } : x));
            store.update('onboardings', o.id, { checklist, status: checklist.every((x) => x.ok) ? 'concluido' : 'andamento' });
            if (checklist.every((x) => x.ok)) onAviso(`${o.tipo === 'entrada' ? 'Boas-vindas concluídas' : 'Saída concluída'} para ${o.pessoa}.`);
          }}
        />
      ))}
    </NcSection>
  ),
  campos: [
    { k: 'tipo', l: 'Está chegando ou saindo?', t: 'segmentado', opcoes: [{ value: 'entrada', label: 'Chegando', Icon: LogIn }, { value: 'saida', label: 'Saindo', Icon: LogOut }] },
    { k: 'colaborador_id', l: 'É alguém da equipe?', t: 'select', opcoes: () => opColaboradores('Não, ainda não está cadastrado'), ajuda: 'Escolhendo, o nome e o cargo vêm da ficha.' },
    { k: 'pessoa', l: 'Quem?', t: 'texto', meia: true, quando: (f) => !f.colaborador_id },
    { k: 'cargo', l: 'Qual cargo?', t: 'texto', meia: true, quando: (f) => !f.colaborador_id },
    { k: 'responsavel_id', l: 'Quem conduz?', t: 'select', opcoes: () => opColaboradores(), meia: true },
    { k: 'inicio', l: 'A partir de', t: 'data', meia: true },
  ],
  form: {
    titulo: 'Novo processo de entrada ou saída',
    descricao: 'Os passos padrão entram sozinhos; você marca conforme acontece.',
    acao: 'Começar',
    dock: 'Novo processo', dockSub: 'Chegada ou saída de alguém',
    tituloEditar: (f) => `Editar processo de ${f.pessoa || 'entrada/saída'}`,
    padrao: () => ({ tipo: 'entrada', colaborador_id: '', responsavel_id: CURRENT_USER.colaborador_id, inicio: hojeBR() }),
    validar: (f) => ({ pessoa: !f.colaborador_id && !String(f.pessoa || '').trim() ? 'Diga quem é, ou escolha da equipe.' : null }),
    preparar: (d, o) => {
      const c = d.colaborador_id ? store.get('colaboradores', d.colaborador_id) : null;
      return {
        ...d,
        colaborador_id: d.colaborador_id || null,
        pessoa: c ? c.nome : d.pessoa,
        cargo: c ? c.cargo : d.cargo,
        checklist: o?.tipo === d.tipo ? o.checklist : passos(d.tipo).map((item) => ({ item, ok: false })),
        status: o?.status || 'andamento',
      };
    },
    avisoCriado: (o) => `Processo de ${o.pessoa} começou.`,
  },
  // Exportação da lista (o CrudListView do original exportava). Vale quando a TelaRegistros ler `exportar`.
  exportar: {
    arquivo: 'entradas-e-saidas.csv',
    colunas: [
      { rotulo: 'Pessoa', valor: 'pessoa' }, { rotulo: 'Tipo', valor: (o) => (o.tipo === 'entrada' ? 'Entrada' : 'Saída') },
      { rotulo: 'Início', valor: 'inicio' }, { rotulo: 'Situação', valor: (o) => (pct(o) === 100 ? 'Concluído' : 'Em andamento') },
      { rotulo: 'Progresso', valor: (o) => `${o.checklist.filter((c) => c.ok).length}/${o.checklist.length}` },
    ],
  },
  apagar: { rotulo: 'Excluir', titulo: (o) => `Excluir o processo de ${o.pessoa}?`, confirmar: 'Sim, excluir', manter: 'Não, manter', aviso: 'Processo excluído.' },
  dock: {
    contexto: (v, sel) => (sel ? { title: `${sel.pessoa} — ${pct(sel)}%`, subtitle: `${sel.checklist.filter((c) => !c.ok).length} ${qtd(sel.checklist.filter((c) => !c.ok).length, 'passo', 'passos')} faltando` } : { title: `${v.length} processos`, subtitle: 'entradas e saídas' }),
    acao: { Icon: DoorOpen, title: 'Novo processo', subtitle: 'Chegada ou saída de alguém' },
  },
};

export default function Onboarding(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}
