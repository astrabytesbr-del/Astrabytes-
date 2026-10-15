import React, { useState } from 'react';
import { Eraser } from 'lucide-react';
import { NcModal, NcSelect, NcButton } from '../neo';
import { NcCampo } from '../neo/NcFields.jsx';
import { NcTexto, NcTextoLongo, NcData, NcSegmentado, NcSwitch, NcNumero } from '../neo/NcFields.jsx';
import { useCollection, store } from '../dados/store.js';
import { dataRelativa } from '../dados/datas.js';
import { opCadastro, opClientes, opReleases } from './opcoes.js';
import Responsaveis from '../telas/tarefas/Responsaveis.jsx';
import { responsaveisDe, criarTarefa, editarTarefa, wipCheio, colunaFinalId, pedeDeploy } from '../telas/tarefas/regras.js';

/* Criar e editar tarefa — o mesmo diálogo no quadro, no projeto,
   no Meu Dia e na conversão de um chamado. Mesmos campos do
   NewTaskModal do RainByte: dados gerais (nome, projeto,
   descrição, cliente, responsáveis, prioridade), detalhes (etapa,
   categoria, prazo, etiquetas) e o bloco de engenharia (sprint,
   pontos, release), recolhido. */

export const PRIORIDADES = [
  { value: 'alta', label: 'Alta' },
  { value: 'media', label: 'Média' },
  { value: 'baixa', label: 'Baixa' },
];

export const TONS_PRIORIDADE = { alta: 'coral', media: 'orange', baixa: 'gray' };
export const NOMES_PRIORIDADE = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };

/* Categorias do original (CATS) — valem até existir o cadastro `tag`. */
const CATEGORIAS_PADRAO = ['Fiscal', 'Bug', 'Melhoria', 'Suporte', 'Relatório'];
const opCategorias = () => {
  const cad = opCadastro('tag').map((o) => o.value);
  return cad.length ? cad : CATEGORIAS_PADRAO;
};

/* Prazo padrão: Configurações → Operação → "Prazo padrão de tarefa". */
const prazoPadrao = () => dataRelativa(Number(store.settings().operacao?.slaTarefa) || 5);

function formInicial(tarefa, inicial) {
  const base = { titulo: '', descricao: '', projeto_id: '', cliente_id: '', prioridade: 'media', prazo: prazoPadrao(), coluna_id: 'todo', sprint_id: '', pontos: '', release_id: '', ...inicial, ...(tarefa || {}) };
  const tags = base.tags || [];
  const cats = opCategorias();
  const categoria = tags.find((t) => cats.includes(t)) || '';
  return {
    ...base,
    responsaveis: responsaveisDe(base),
    categoria,
    etiquetas: tags.filter((t) => t !== categoria).join(', '),
    pontos: base.pontos ? String(base.pontos) : '',
  };
}

export default function ModalTarefa({ tarefa, inicial = {}, onClose, onSalvo }) {
  const projetos = useCollection('projetos');
  const colunas = useCollection('colunas');
  const sprints = useCollection('sprints');
  const tarefas = useCollection('tarefas');
  const novo = !tarefa;

  const [form, setForm] = useState(() => formInicial(tarefa, inicial));
  const [avancado, setAvancado] = useState(() => Boolean(form.sprint_id || form.release_id || form.pontos));
  const [tentou, setTentou] = useState(false);
  const muda = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  /* WIP: mudar de etapa pela edição respeita o limite, como o
     arrasto. Na criação o original só avisa — aqui também. */
  const etapa = colunas.find((c) => c.id === form.coluna_id);
  const mudaEtapa = novo || form.coluna_id !== tarefa.coluna_id;
  const etapaCheia = mudaEtapa && etapa && wipCheio(etapa, tarefas);
  const erros = {
    titulo: !form.titulo.trim() ? 'Dê um nome curto para a tarefa.' : null,
    responsaveis: !form.responsaveis.length ? 'Escolha ao menos uma pessoa.' : null,
    coluna_id: etapaCheia && !novo ? `"${etapa.nome}" está no limite (${etapa.wip}). Conclua uma tarefa de lá antes.` : null,
  };
  const erro = (k) => (tentou ? erros[k] : null);

  function limpar() {
    setForm(formInicial(null, inicial));
    setTentou(false);
  }

  function salvar() {
    setTentou(true);
    if (Object.values(erros).some(Boolean)) return;
    const etiquetas = form.etiquetas.split(',').map((t) => t.trim()).filter(Boolean);
    const tags = [...new Set([form.categoria, ...etiquetas].filter(Boolean))];
    const [principal, ...outros] = form.responsaveis;
    const dados = {
      titulo: form.titulo.trim(),
      descricao: form.descricao.trim(),
      projeto_id: form.projeto_id || null,
      cliente_id: form.cliente_id || null,
      responsavel_id: principal || null,
      responsaveis: outros,
      prioridade: form.prioridade,
      prazo: form.prazo || '',
      coluna_id: form.coluna_id,
      tags: tags.length ? tags : ['Melhoria'],
      sprint_id: form.sprint_id || null,
      pontos: Number(form.pontos) || 0,
      release_id: form.release_id || null,
    };
    if (form.chamado_id) dados.chamado_id = form.chamado_id;
    const salvo = novo ? criarTarefa(dados) : editarTarefa(tarefa, dados);
    const final = colunaFinalId(colunas);
    const entregou = salvo.coluna_id === final && (novo || tarefa.coluna_id !== final);
    onSalvo?.(salvo, novo, entregou && !novo && pedeDeploy(salvo));
  }

  return (
    <NcModal
      title={novo ? 'O que precisa ser feito?' : `Editar ${tarefa.codigo}`}
      description={novo ? 'Nome e quem faz são obrigatórios. O resto ajuda o time a se organizar.' : 'As mudanças aparecem no quadro na hora.'}
      fecharLabel="Cancelar"
      acaoLabel={novo ? 'Criar tarefa' : 'Salvar alterações'}
      acao={salvar}
      onClose={onClose}
    >
      <NcTexto label="Como se chama?" value={form.titulo} onChange={muda('titulo')} erro={erro('titulo')} placeholder="Ex.: corrigir o arredondamento no PDV" autoFocus />
      <NcTextoLongo label="O que precisa ser feito?" opcional value={form.descricao} onChange={muda('descricao')} placeholder="Contexto, passos, critério de pronto…" />
      <div className="nc-form-row">
        <NcSelect
          label="De qual projeto?"
          value={form.projeto_id || ''}
          onChange={muda('projeto_id')}
          options={[{ value: '', label: 'Sem projeto' }, ...projetos.filter((p) => !['concluido', 'arquivado'].includes(p.status) || p.id === form.projeto_id).map((p) => ({ value: p.id, label: p.nome }))]}
          novo="projetos"
        />
        <NcSelect label="Para qual cliente?" value={form.cliente_id || ''} onChange={muda('cliente_id')} options={opClientes('Interno (RainByte)')} />
      </div>
      <Responsaveis ids={form.responsaveis} onChange={muda('responsaveis')} erro={erro('responsaveis')} />
      <NcSegmentado label="Qual a prioridade?" value={form.prioridade} onChange={muda('prioridade')} options={PRIORIDADES} />
      <div className="nc-form-row">
        <NcSelect
          label={novo ? 'Em que etapa começa?' : 'Em que etapa está?'}
          value={form.coluna_id}
          onChange={muda('coluna_id')}
          options={colunas.map((c) => ({ value: c.id, label: c.nome }))}
        />
        <NcData label="Para quando?" value={form.prazo} onChange={muda('prazo')} opcional />
      </div>
      {(erro('coluna_id') || (etapaCheia && novo)) && (
        <NcCampo
          erro={erro('coluna_id')}
          aviso={!erro('coluna_id') ? `"${etapa.nome}" já está no limite (${etapa.wip}). A tarefa entra mesmo assim, mas o time vai sentir.` : null}
        />
      )}
      <div className="nc-form-row">
        <NcSelect label="Qual a categoria?" value={form.categoria} onChange={muda('categoria')} options={[{ value: '', label: 'Sem categoria' }, ...opCategorias().map((c) => ({ value: c, label: c }))]} novo="cadastro:tag" />
        <NcTexto label="Outras etiquetas" opcional value={form.etiquetas} onChange={muda('etiquetas')} placeholder="fiscal, nf-e" ajuda="Separe com vírgula." />
      </div>
      <NcSwitch label="Campos de engenharia" descricao="Sprint, pontos e release." checked={avancado} onChange={setAvancado} />
      {avancado && (
        <>
          <div className="nc-form-row">
            <NcSelect label="Em qual sprint?" value={form.sprint_id || ''} onChange={muda('sprint_id')} options={[{ value: '', label: 'Sem sprint' }, ...sprints.map((s) => ({ value: s.id, label: s.nome }))]} />
            <NcNumero label="Quantos pontos?" value={form.pontos} onChange={muda('pontos')} opcional ajuda="Story points: o tamanho relativo do trabalho." />
          </div>
          <NcSelect label="Em qual release?" value={form.release_id || ''} onChange={muda('release_id')} options={opReleases('Sem release')} />
        </>
      )}
      <NcButton size="sm" variant="quiet" Icon={Eraser} onClick={limpar}>Limpar o formulário</NcButton>
    </NcModal>
  );
}
