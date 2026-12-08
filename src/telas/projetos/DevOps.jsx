import React, { useMemo, useState } from 'react';
import { GitBranch, GitPullRequest, Workflow, CloudUpload, GitMerge, RotateCcw, ExternalLink, Unlink, CloudOff, Link2, SquareCheckBig } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { store, nomeColaborador, iniciais, CURRENT_USER, nomeProjeto } from '../../dados/store.js';
import { ModalDeployTarefa } from '../tarefas/ModalDeploy.jsx';
import { precisaPerguntarDeploy, dispensarDeploy } from '../tarefas/regras.js';
import { opColaboradores } from '../../app/opcoes.js';
import { hojeBR, diasAte } from '../../dados/datas.js';
import { pegar } from './comum.js';
import { qtd } from '../../dados/texto.js';

/* Código e CI/CD: repositórios, pull requests, execuções de
   pipeline e deploys. É SIMULADO — a integração real com o
   GitHub precisa de token no servidor (Edge Function), e a
   própria tela diz isso no objetivo. Pull request liga a uma
   tarefa do quadro. */

const nomeRepo = (id) => store.get('repos', id)?.nome || '—';
const opRepos = () => store.list('repos').map((r) => ({ value: r.id, label: r.nome }));
const opTarefas = () => [{ value: '', label: 'Sem tarefa' }, ...store.list('tarefas').map((t) => ({ value: t.id, label: `${t.codigo} — ${t.titulo}` }))];
const AVISO = 'Simulado até a integração com o GitHub rodar no servidor.';

const PR = { aberto: ['Aberto', 'blue'], revisao: ['Em revisão', 'orange'], mergeado: ['Mergeado', 'green'], fechado: ['Fechado', 'gray'], rascunho: ['Rascunho', 'gray'] };
const CI = { sucesso: ['Passou', 'green'], falhou: ['Falhou', 'coral'], rodando: ['Rodando', 'blue'], cancelado: ['Cancelado', 'gray'] };
const DEPLOY = { ativo: ['No ar', 'green'], falhou: ['Falhou', 'coral'], pendente: ['Pendente', 'orange'], inativo: ['Fora do ar', 'gray'] };
const codigoTarefa = (id) => store.get('tarefas', id)?.codigo || '—';
const tarefaPorExtenso = (id) => { const t = store.get('tarefas', id); return t ? `${t.codigo} — ${t.titulo}` : '—'; };
const ETIQUETAS = { k: 'tags', l: 'Etiquetas', t: 'texto', placeholder: 'hotfix, fiscal', ajuda: 'Separe por vírgula.' };
const recente = (dias) => (d) => { const n = diasAte(d.quando); return n != null && n >= -dias; };

/* Os quatro números do RainByte, iguais em todas as abas. */
const metricas = () => {
  const pls = store.list('pipelines');
  return [
    { label: 'Repositórios', value: store.list('repos').length, hint: 'cadastrados', tone: 'blue' },
    { label: 'Pull requests abertos', value: store.list('pulls').filter((p) => !['mergeado', 'fechado'].includes(p.status)).length, hint: 'esperando', tone: 'orange' },
    { label: 'Execuções que passaram', value: `${pls.filter((x) => x.status === 'sucesso').length} de ${pls.length}`, hint: 'builds verdes', tone: 'green' },
    { label: 'Deploys', value: store.list('deploys').length, hint: 'nos ambientes', tone: 'purple' },
  ];
};

const repositorios = {
  colecao: 'repos',
  depende: ['pulls', 'pipelines', 'deploys'],
  metricas,
  nomePlural: 'repositórios',
  objetivo: () => AVISO,
  busca: (r) => `${r.nome} ${r.linguagem || ''} ${r.url || ''}`,
  linha: (r) => ({
    lead: { Icon: GitBranch, tone: 'green' },
    titulo: r.nome,
    sub: [r.provedor, r.linguagem, r.branch].filter(Boolean).join(' · '),
    tags: [{ texto: `atualizado ${r.atualizado || '—'}`, tone: 'gray' }],
  }),
  detalhe: (r) => [
    ['Endereço', r.url], ['Provedor', r.provedor], ['Linguagem', r.linguagem], ['Branch principal', r.branch],
    ['Pull requests abertos', store.list('pulls').filter((p) => p.repo_id === r.id && ['aberto', 'revisao'].includes(p.status)).length],
  ],
  campos: [
    { k: 'nome', l: 'Nome do repositório', t: 'texto', obrigatorio: true, foco: true, meia: true },
    { k: 'provedor', l: 'Onde está?', t: 'select', opcoes: ['GitHub', 'GitLab', 'Bitbucket'], meia: true },
    { k: 'url', l: 'Endereço', t: 'texto', placeholder: 'github.com/empresa/projeto' },
    { k: 'linguagem', l: 'Linguagem', t: 'texto', meia: true },
    { k: 'branch', l: 'Branch principal', t: 'texto', meia: true },
  ],
  form: { titulo: 'Qual repositório?', acao: 'Registrar', dock: 'Novo repositório', dockSub: 'Nome e endereço', padrao: () => ({ provedor: 'GitHub', branch: 'main', atualizado: 'agora' }) },
};

const pulls = {
  colecao: 'pulls',
  depende: ['tarefas', 'colaboradores', 'repos', 'pipelines', 'deploys'],
  metricas,
  nomePlural: 'pull requests',
  objetivo: () => AVISO,
  busca: (p) => `${p.codigo} ${p.titulo} ${p.branch} ${p.tags || ''} ${codigoTarefa(p.tarefa_id)}`,
  chips: [{ id: 'abertos', label: 'Esperando revisão', filtro: (p) => ['aberto', 'revisao'].includes(p.status) }],
  linha: (p) => ({
    lead: { iniciais: iniciais(p.autor_id) },
    titulo: p.titulo,
    sub: `${p.codigo} · ${nomeRepo(p.repo_id)} · ${p.branch}`,
    tags: [{ texto: pegar(PR, p.status)[0], tone: pegar(PR, p.status)[1], dot: p.status === 'revisao' }],
  }),
  detalhe: (p) => [
    ['Autor', nomeColaborador(p.autor_id)], ['Repositório', nomeRepo(p.repo_id)], ['Branch', p.branch],
    ['Tarefa', p.tarefa_id ? tarefaPorExtenso(p.tarefa_id) : 'nenhuma ligada'], ['Atualizado', p.atualizado],
    p.tags && ['Etiquetas', p.tags],
    p.descricao && ['Notas', p.descricao],
  ],
  acoes: (p, { onAviso, onIr }) => [
    ['aberto', 'revisao'].includes(p.status) && { label: 'Mergear', Icon: GitMerge, onClick: () => { store.update('pulls', p.id, { status: 'mergeado', atualizado: 'agora' }); onAviso(`${p.codigo} mergeado.`); } },
    p.status === 'fechado' && { label: 'Reabrir', Icon: RotateCcw, onClick: () => store.update('pulls', p.id, { status: 'aberto' }) },
    p.tarefa_id && { label: 'Ver tarefa', Icon: GitPullRequest, quiet: true, onClick: () => onIr(`tarefas/${p.tarefa_id}`) },
  ],
  campos: [
    { k: 'titulo', l: 'O que muda?', t: 'texto', obrigatorio: true, foco: true },
    { k: 'repo_id', l: 'Repositório', t: 'select', opcoes: opRepos, meia: true },
    { k: 'branch', l: 'Branch', t: 'texto', meia: true },
    { k: 'autor_id', l: 'Quem abriu?', t: 'select', opcoes: () => opColaboradores(), meia: true },
    { k: 'status', l: 'Situação', t: 'select', opcoes: Object.entries(PR).map(([value, [label]]) => ({ value, label })), meia: true },
    { k: 'tarefa_id', l: 'Ligado a qual tarefa?', t: 'select', opcoes: opTarefas },
    ETIQUETAS,
    { k: 'descricao', l: 'Notas', t: 'longo', ajuda: 'Contexto, o que mudou, observações.' },
  ],
  form: {
    titulo: 'Novo pull request', acao: 'Registrar', dock: 'Novo pull request', dockSub: 'Ligue a uma tarefa',
    padrao: () => ({ status: 'aberto', repo_id: store.list('repos')[0]?.id, autor_id: CURRENT_USER.colaborador_id, tarefa_id: '', atualizado: 'agora' }),
    preparar: (d, o) => ({ ...d, tarefa_id: d.tarefa_id || null, ...(o ? {} : { codigo: store.proximoCodigo('pulls', 'PR', 3) }) }),
  },
};

const execucoes = {
  colecao: 'pipelines',
  depende: ['repos', 'pulls', 'deploys', 'colaboradores'],
  metricas,
  nomePlural: 'execuções',
  objetivo: (t) => `${t.filter((x) => x.status === 'falhou').length} ${qtd(t.filter((x) => x.status === 'falhou').length, 'falha recente', 'falhas recentes')} · ${AVISO}`,
  busca: (x) => `${x.codigo} ${x.apelido || ''} ${x.branch} ${nomeRepo(x.repo_id)} ${x.tags || ''}`,
  chips: [{ id: 'falhas', label: 'Só falhas', filtro: (x) => x.status === 'falhou' }],
  linha: (x) => ({
    lead: { Icon: Workflow, tone: pegar(CI, x.status)[1] },
    titulo: x.apelido || `${nomeRepo(x.repo_id)} · ${x.branch}`,
    sub: [x.codigo, x.duracao, x.quando].filter(Boolean).join(' · '),
    tags: [{ texto: pegar(CI, x.status)[0], tone: pegar(CI, x.status)[1], dot: x.status !== 'sucesso' }],
  }),
  detalhe: (x) => [
    ['Repositório', nomeRepo(x.repo_id)], ['Branch', x.branch], ['Resultado', pegar(CI, x.status)[0]],
    x.etapa && ['Parou em', x.etapa], ['Duração', x.duracao], ['Quando', x.quando],
    x.autor_id && ['Responsável', nomeColaborador(x.autor_id)],
    x.tags && ['Etiquetas', x.tags],
    x.descricao && ['Notas', x.descricao],
  ],
  // Anotar (DevOpsAnnotateModal): apelido, responsável, etiquetas e
  // notas — ficam no registro e não somem quando a execução muda.
  campos: [
    { k: 'apelido', l: 'Como chamar esta execução?', t: 'texto', placeholder: 'Ex.: Build da NF-e', ajuda: 'Opcional. Troca o nome mostrado na lista.' },
    { k: 'autor_id', l: 'Quem é o responsável?', t: 'select', opcoes: () => opColaboradores('Ninguém') },
    ETIQUETAS,
    { k: 'descricao', l: 'Notas', t: 'longo', ajuda: 'Contexto, causa da falha, observações.' },
  ],
  form: { tituloEditar: () => 'Anotar execução' },
  acoes: (x, { onAviso }) => [
    x.status === 'falhou' && {
      label: 'Rodar de novo', Icon: RotateCcw,
      onClick: () => {
        store.insert('pipelines', { codigo: store.proximoCodigo('pipelines', '#', 3).replace('#-', '#'), repo_id: x.repo_id, branch: x.branch, status: 'rodando', duracao: '—', quando: 'agora' });
        onAviso('Nova execução na fila.');
      },
    },
  ],
  apagar: false,
  dock: { contexto: (v) => ({ title: `${v.length} execuções`, subtitle: AVISO }), acao: { Icon: Workflow, title: 'Simulado', subtitle: 'Execuções vêm do GitHub', onClick: ({ onAviso }) => onAviso('Execuções chegam pela integração com o GitHub (servidor).') } },
};

const deploys = {
  colecao: 'deploys',
  depende: ['repos', 'colaboradores', 'tarefas', 'pulls', 'pipelines'],
  metricas,
  chips: [
    { id: 'd7', label: 'Últimos 7 dias', filtro: recente(7) },
    { id: 'd30', label: 'Últimos 30 dias', filtro: recente(30) },
    { id: 'd90', label: 'Últimos 90 dias', filtro: recente(90) },
    { id: 'ok', label: 'Só os que deram certo', filtro: (d) => (d.status || 'ativo') === 'ativo' },
    { id: 'falhas', label: 'Só falhas', filtro: (d) => d.status === 'falhou' },
  ],
  placeholder: 'Buscar por versão, repositório ou responsável',
  nomePlural: 'deploys',
  objetivo: () => AVISO,
  busca: (d) => `${d.apelido || ''} ${d.versao} ${d.ambiente} ${nomeRepo(d.repo_id)} ${nomeColaborador(d.por_id)} ${d.tags || ''} ${codigoTarefa(d.tarefa_id)}`,
  linha: (d) => ({
    lead: { Icon: CloudUpload, tone: d.ambiente === 'Produção' ? 'green' : 'blue' },
    titulo: d.apelido || `${d.versao} em ${d.ambiente}`,
    sub: `${nomeRepo(d.repo_id)} · por ${nomeColaborador(d.por_id)} · ${d.quando}`,
    tags: [
      { texto: d.ambiente, tone: d.ambiente === 'Produção' ? 'green' : 'blue' },
      { texto: (DEPLOY[d.status] || DEPLOY.ativo)[0], tone: (DEPLOY[d.status] || DEPLOY.ativo)[1], dot: d.status === 'falhou' },
    ],
  }),
  detalhe: (d) => [
    ['Versão', d.versao], ['Ambiente', d.ambiente], ['Situação', (DEPLOY[d.status] || DEPLOY.ativo)[0]],
    ['Repositório', nomeRepo(d.repo_id)], ['Quem publicou', nomeColaborador(d.por_id)], ['Quando', d.quando],
    ['Tarefa', d.tarefa_id ? tarefaPorExtenso(d.tarefa_id) : 'nenhuma ligada — escolha em Editar'],
    d.url && ['Endereço publicado', d.url],
    d.tags && ['Etiquetas', d.tags], d.descricao && ['Notas', d.descricao],
  ],
  acoes: (d, { onIr, onAviso }) => [
    d.url && {
      label: 'Abrir o ambiente', Icon: ExternalLink, quiet: true,
      onClick: () => window.open(/^https?:\/\//.test(d.url) ? d.url : `https://${d.url}`, '_blank', 'noopener,noreferrer'),
    },
    d.tarefa_id && { label: 'Ver tarefa', Icon: GitPullRequest, quiet: true, onClick: () => onIr(`tarefas/${d.tarefa_id}`) },
    d.tarefa_id && {
      label: 'Desligar da tarefa', Icon: Unlink, quiet: true,
      onClick: () => { store.update('deploys', d.id, { tarefa_id: null }); onAviso('Vínculo com a tarefa removido.'); },
    },
  ],
  campos: [
    { k: 'versao', l: 'Versão', t: 'texto', obrigatorio: true, foco: true, meia: true },
    { k: 'ambiente', l: 'Ambiente', t: 'select', opcoes: (f) => [...new Set(['Desenvolvimento', 'Homologação', 'Produção', f.ambiente].filter(Boolean))], meia: true },
    { k: 'repo_id', l: 'Repositório', t: 'select', opcoes: opRepos, meia: true },
    { k: 'status', l: 'Situação', t: 'select', opcoes: Object.entries(DEPLOY).map(([value, [label]]) => ({ value, label })), meia: true },
    { k: 'por_id', l: 'Quem é o responsável?', t: 'select', opcoes: () => opColaboradores(), meia: true },
    { k: 'tarefa_id', l: 'Ligado a qual tarefa?', t: 'select', opcoes: opTarefas, meia: true },
    { k: 'apelido', l: 'Como chamar este deploy?', t: 'texto', placeholder: 'Ex.: Hotfix da NF-e', ajuda: 'Opcional. Troca o nome mostrado na lista.' },
    { k: 'url', l: 'Onde ficou publicado?', t: 'texto', placeholder: 'app.dominio.com' },
    ETIQUETAS,
    { k: 'descricao', l: 'Notas', t: 'longo', ajuda: 'O que mudou, observações do deploy.' },
  ],
  form: {
    titulo: 'Registrar deploy', acao: 'Registrar', dock: 'Registrar deploy', dockSub: 'Versão e ambiente',
    padrao: () => ({ ambiente: 'Homologação', repo_id: store.list('repos')[0]?.id, por_id: CURRENT_USER.colaborador_id, quando: hojeBR(), status: 'ativo', tarefa_id: '' }),
    preparar: (d) => ({ ...d, tarefa_id: d.tarefa_id || null }),
  },
};

/* Tarefas concluídas sem deploy (o DeployPromptModal do RainByte,
   que pergunta ao concluir): aqui ficam as que ainda não foram
   respondidas. Ligar a um deploy ou dizer que não precisa. */
const semDeploy = (abrirLigar) => ({
  colecao: 'tarefas',
  depende: ['deploys', 'colaboradores', 'projetos', 'repos'],
  metricas,
  nomePlural: 'tarefas',
  base: precisaPerguntarDeploy,
  objetivo: (t) => `${t.filter(precisaPerguntarDeploy).length} ${qtd(t.filter(precisaPerguntarDeploy).length, 'tarefa pronta', 'tarefas prontas')} sem deploy ligado. Ligue ao deploy que entregou ou marque que não precisa.`,
  busca: (t) => `${t.codigo} ${t.titulo} ${nomeProjeto(t.projeto_id)}`,
  linha: (t) => ({
    lead: { iniciais: iniciais(t.responsavel_id) },
    titulo: t.titulo,
    sub: `${t.codigo} · ${nomeProjeto(t.projeto_id)}${t.concluida_em ? ` · pronta em ${t.concluida_em}` : ''}`,
    tags: [{ texto: 'Sem deploy', tone: 'orange', dot: true }],
  }),
  detalhe: (t) => [
    ['Código', t.codigo], ['Projeto', nomeProjeto(t.projeto_id)], ['Responsável', nomeColaborador(t.responsavel_id)],
    ['Concluída em', t.concluida_em || '—'],
  ],
  acoes: (t, { onAviso, onIr }) => [
    { label: 'Ligar a um deploy', Icon: Link2, onClick: () => abrirLigar(t) },
    { label: 'Não precisa de deploy', Icon: CloudOff, quiet: true, onClick: () => { dispensarDeploy(t); onAviso(`${t.codigo} não precisa de deploy.`); } },
    { label: 'Ver tarefa', Icon: SquareCheckBig, quiet: true, onClick: () => onIr(`tarefas/${t.id}`) },
  ],
  apagar: false,
  dock: {
    contexto: (v) => ({ title: `${v.length} sem deploy`, subtitle: 'tarefas prontas esperando resposta' }),
    acao: { Icon: CloudUpload, title: 'Ver deploys', subtitle: 'Volte à aba Deploys', onClick: ({ onAviso }) => onAviso('Use a aba Deploys para registrar um deploy novo.') },
  },
  vazio: { Icon: CloudUpload, titulo: 'Tudo respondido', texto: 'Toda tarefa pronta tem deploy ligado ou foi marcada como sem deploy.' },
});

export default function DevOps(props) {
  const [ligar, setLigar] = useState(null);
  const cfg = useMemo(() => ({
    secoes: [
      { id: 'repos', label: 'Repositórios', Icon: GitBranch, cfg: repositorios },
      { id: 'pulls', label: 'Pull requests', Icon: GitPullRequest, cfg: pulls },
      { id: 'ci', label: 'Execuções', Icon: Workflow, cfg: execucoes },
      { id: 'deploys', label: 'Deploys', Icon: CloudUpload, cfg: deploys },
      { id: 'sem-deploy', label: 'Sem deploy', Icon: CloudOff, cfg: semDeploy(setLigar) },
    ],
  }), []);
  return (
    <>
      <TelaRegistros cfg={cfg} {...props} />
      {ligar && <ModalDeployTarefa tarefa={ligar} onAviso={props.onAviso} onClose={() => setLigar(null)} />}
    </>
  );
}

