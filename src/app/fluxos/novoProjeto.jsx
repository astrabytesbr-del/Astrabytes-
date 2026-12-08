import React from 'react';
import { FolderPlus, FilePlus2, LayoutTemplate, Rocket } from 'lucide-react';
import { NcSelect } from '../../neo';
import { NcEscolhaCard, NcEscolhaCards } from '../../neo/NcFlow.jsx';
import { NcTexto, NcTextoLongo, NcData, NcSegmentado } from '../../neo/NcFields.jsx';
import { store, registrar, nomeCliente, nomeColaborador, CURRENT_USER } from '../../dados/store.js';
import { hojeBR, dataRelativa } from '../../dados/datas.js';
import { opClientes, opColaboradores } from '../opcoes.js';
import { euPosso } from '../../telas/sistema/Usuarios.jsx';
import { garantirModelos, criarProjeto, linhas, ESTADOS_PROJETO } from '../../telas/projetos/comum.js';
import { criarTarefa } from '../../telas/tarefas/regras.js';
import { PRIORIDADES, NOMES_PRIORIDADE } from '../ModalTarefa.jsx';
import { erroData, antesDe } from './comum.js';
import { qtd } from '../../dados/texto.js';

/* =========================================================
   NOVO PROJETO GUIADO — do ponto de partida às tarefas
   =========================================================
   Por que é fluxo (Fonte 26 §11): decisões dependentes (o modelo
   escolhido preenche nome e etapas), grupos relacionados (o
   projeto, o dono e o prazo, as tarefas) e um resultado com
   vários registros (projeto + uma tarefa por etapa). O modal
   rápido de Projetos continua para "só o projeto".
   ========================================================= */

const modelos = () => { garantirModelos(); return store.list('modelos_projeto'); };
const ESTADOS = () => ['planejado', 'andamento'].map((k) => ({ value: k, label: ESTADOS_PROJETO[k][0] }));

export const fluxoNovoProjeto = {
  id: 'novo-projeto',
  versao: 1,
  titulo: 'Novo projeto guiado',
  subtitulo: 'De um modelo ou do zero: o projeto, quem cuida, o prazo e as tarefas.',
  Icon: FolderPlus,
  tone: 'green',

  bloqueio: () => (euPosso('projeto:criar') ? null
    : 'Seu papel não permite criar projetos (falta a permissão “projeto:criar”). Peça a um administrador em Usuários e permissões.'),

  inicial: (param) => ({
    origem: '', nome: '', cliente_id: param && store.get('clientes', param) ? param : '', descricao: '',
    responsavel_id: CURRENT_USER.colaborador_id, prioridade: 'media', status: 'planejado',
    inicio: hojeBR(), prazo: dataRelativa(30),
    tarefas: '', resp_tarefas: '',
  }),

  descrever: (d) => d.nome || 'projeto sem nome ainda',

  etapas: () => [
    {
      id: 'origem',
      nome: 'Ponto de partida',
      pergunta: 'Começa de um modelo ou do zero?',
      ajuda: 'O modelo traz o nome e as etapas de trabalho; dá para mudar tudo depois.',
      validar: (x) => ({ origem: !x.origem ? 'Escolha um modelo ou “Do zero”.' : null }),
      resumo: (x) => [['Ponto de partida', x.origem === 'zero' ? 'Do zero' : `Modelo “${store.get('modelos_projeto', x.origem)?.nome || '—'}”`]],
      render: ({ dados, definir }) => (
        <NcEscolhaCards>
          <NcEscolhaCard
            Icon={FilePlus2} tone="gray" titulo="Do zero" descricao="Projeto em branco; as tarefas você escreve."
            selecionado={dados.origem === 'zero'} onClick={() => definir({ origem: 'zero' })}
          />
          {modelos().slice(0, 5).map((m) => (
            <NcEscolhaCard
              key={m.id} Icon={LayoutTemplate} tone="green" titulo={m.nome}
              descricao={`${linhas(m.tarefas).length} etapas: ${linhas(m.tarefas).slice(0, 3).join(', ')}${linhas(m.tarefas).length > 3 ? '…' : ''}`}
              selecionado={dados.origem === m.id}
              // Trocar o modelo troca nome e tarefas só se ainda forem as do modelo anterior.
              onClick={() => definir((x) => {
                const anterior = store.get('modelos_projeto', x.origem);
                const nomeDoModelo = !x.nome || x.nome === anterior?.nome;
                const tarefasDoModelo = !x.tarefas || x.tarefas === linhas(anterior?.tarefas).join('\n');
                return { origem: m.id, ...(nomeDoModelo ? { nome: m.nome } : {}), ...(tarefasDoModelo ? { tarefas: linhas(m.tarefas).join('\n') } : {}) };
              })}
            />
          ))}
        </NcEscolhaCards>
      ),
    },
    {
      id: 'projeto',
      nome: 'Projeto',
      pergunta: 'Que projeto é este, e para quem?',
      validar: (x) => ({ nome: !x.nome.trim() ? 'Dê um nome ao projeto.' : null }),
      resumo: (x) => [['Nome', x.nome], ['Cliente', x.cliente_id ? nomeCliente(x.cliente_id) : 'Interno'], ['Descrição', x.descricao || '—']],
      render: ({ dados, muda, erro }) => (
        <>
          <div className="nc-form-row">
            <NcTexto label="Qual é o nome?" value={dados.nome} onChange={muda('nome')} erro={erro('nome')} />
            <NcSelect label="Para qual cliente?" value={dados.cliente_id} onChange={muda('cliente_id')} options={opClientes('Projeto interno (sem cliente)')} />
          </div>
          <NcTextoLongo label="Qual é o objetivo?" value={dados.descricao} onChange={muda('descricao')} placeholder="O que fica pronto quando o projeto acabar" opcional />
        </>
      ),
    },
    {
      id: 'prazo',
      nome: 'Dono e prazo',
      pergunta: 'Quem cuida, com que urgência e até quando?',
      validar: (x) => ({
        inicio: erroData(x.inicio, 'o início'),
        prazo: erroData(x.prazo, 'o prazo') || (antesDe(x.prazo, x.inicio) ? 'O prazo precisa ser depois do início.' : null),
      }),
      resumo: (x) => [['Responsável', nomeColaborador(x.responsavel_id)], ['Prioridade', NOMES_PRIORIDADE[x.prioridade]], ['Situação', ESTADOS_PROJETO[x.status][0]], ['Período', `${x.inicio} a ${x.prazo}`]],
      render: ({ dados, muda, erro }) => (
        <>
          <div className="nc-form-row">
            <NcSelect label="Quem é o responsável?" value={dados.responsavel_id} onChange={muda('responsavel_id')} options={opColaboradores()} />
            <NcSegmentado label="Qual a prioridade?" value={dados.prioridade} onChange={muda('prioridade')} options={PRIORIDADES} />
          </div>
          <div className="nc-form-row">
            <NcData label="Começa em" value={dados.inicio} onChange={muda('inicio')} erro={erro('inicio')} />
            <NcData label="Prazo" value={dados.prazo} onChange={muda('prazo')} erro={erro('prazo')} />
          </div>
          <NcSegmentado label="Já começou?" value={dados.status} onChange={muda('status')} options={ESTADOS()} />
        </>
      ),
    },
    {
      id: 'tarefas',
      nome: 'Tarefas',
      pergunta: 'Quais são as etapas de trabalho?',
      ajuda: 'Uma por linha. Cada linha vira uma tarefa em “A fazer”, com o prazo do projeto. Pode deixar vazio.',
      resumo: (x) => [['Tarefas', linhas(x.tarefas).length ? `${linhas(x.tarefas).length}: ${linhas(x.tarefas).slice(0, 4).join(', ')}${linhas(x.tarefas).length > 4 ? '…' : ''}` : 'Nenhuma agora'], linhas(x.tarefas).length > 0 && ['Com quem', x.resp_tarefas ? nomeColaborador(x.resp_tarefas) : 'Sem responsável']],
      render: ({ dados, muda }) => (
        <>
          <NcTextoLongo label="Etapas (uma por linha)" value={dados.tarefas} onChange={muda('tarefas')} placeholder={'Levantamento\nConfiguração\nTreinamento'} opcional />
          <NcSelect label="Quem pega as tarefas?" value={dados.resp_tarefas} onChange={muda('resp_tarefas')} options={opColaboradores('Ninguém ainda (sem responsável)')} />
          <p className="nc-note">{linhas(dados.tarefas).length} {qtd(linhas(dados.tarefas).length, 'tarefa será criada.', 'tarefas serão criadas.')}</p>
        </>
      ),
    },
  ],

  avisos: (d) => [
    store.list('projetos').some((p) => String(p.nome).trim().toLowerCase() === d.nome.trim().toLowerCase()) && `Já existe um projeto chamado “${d.nome.trim()}”.`,
  ].filter(Boolean),

  acao: { rotulo: 'Criar projeto', sub: 'Projeto e tarefas de uma vez', Icon: Rocket },

  executar: (d) => {
    const p = criarProjeto({
      nome: d.nome.trim(), cliente_id: d.cliente_id || null, descricao: d.descricao.trim(),
      responsavel_id: d.responsavel_id, prioridade: d.prioridade, status: d.status, inicio: d.inicio, prazo: d.prazo,
    });
    const tarefas = linhas(d.tarefas).map((titulo) => criarTarefa({
      titulo, projeto_id: p.id, responsavel_id: d.resp_tarefas || null, prioridade: d.prioridade, prazo: p.prazo,
      coluna_id: 'todo', sprint_id: null, release_id: null, pontos: null, tags: [],
    }));
    registrar({ categoria: 'dados', acao: 'fluxo', colecao: 'projetos', texto: `criou o projeto ${p.codigo} “${p.nome}” pelo fluxo guiado (${tarefas.length} ${qtd(tarefas.length, 'tarefa', 'tarefas')})` });
    return { projeto: p, tarefas };
  },

  resultado: (r, d) => ({
    titulo: `Projeto ${r.projeto.codigo} criado`,
    subtitulo: `${r.projeto.nome} · até ${r.projeto.prazo}`,
    comprovante: [
      ['Projeto', `${r.projeto.codigo} · ${r.projeto.nome}`],
      ['Cliente', d.cliente_id ? nomeCliente(d.cliente_id) : 'Interno'],
      ['Responsável', nomeColaborador(r.projeto.responsavel_id)],
      ['Prazo', r.projeto.prazo],
      ['Tarefas', r.tarefas.length ? `${r.tarefas.length} em “A fazer”` : 'Nenhuma'],
    ],
    links: [
      { titulo: 'Abrir o projeto', sub: 'Projetos', rota: `projetos/${r.projeto.id}` },
      r.tarefas.length > 0 && { titulo: 'Ver no quadro', sub: 'Tarefas', rota: 'tarefas' },
    ].filter(Boolean),
  }),
};
