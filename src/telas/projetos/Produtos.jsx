import React from 'react';
import { AppWindow, FolderKanban } from 'lucide-react';
import TelaRegistros from '../../app/TelaRegistros.jsx';
import { NcSection, NcKv, NcLinha, TOM_GRAFICO, brlCurto, brl } from '../../neo';
import { store, nomeProjeto, CURRENT_USER } from '../../dados/store.js';
import { hojeBR, dataRelativa } from '../../dados/datas.js';
import { criarProjeto } from './comum.js';
import { opProjetos } from '../../app/opcoes.js';

/* Produtos e apps: o registro dos sistemas que a RainByte
   mantém (OrcaOne, RainERP, RainPDV…). "Conectar" cria junto o
   projeto (se ainda não existe um com o mesmo nome) e registra o
   repositório em Código e CI/CD (se ainda não estiver lá) — as
   duas caixas do NovoAppModal do RainByte. As métricas SaaS são
   simuladas até a API do produto existir. */

const ESTADOS = {
  desenvolvimento: ['Em desenvolvimento', 'blue'],
  beta: ['Beta', 'orange'],
  producao: ['Em produção', 'green'],
  pausado: ['Pausado', 'gray'],
  descontinuado: ['Descontinuado', 'gray'],
};
const TIPOS = ['SaaS web', 'App mobile', 'API / backend', 'Site', 'Interno', 'Desktop'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const pct = (n) => `${String(n ?? 0).replace('.', ',')}%`;
const estado = (a) => ESTADOS[a.status] || ['—', 'gray'];

const cfg = {
  colecao: 'apps',
  depende: ['projetos', 'repos'],
  nomePlural: 'produtos',
  objetivo: (t) => `${t.filter((a) => a.saas).length} SaaS com métricas · a integração técnica (uso, Git, cobrança) chega com o servidor`,
  busca: (a) => `${a.nome} ${a.stack || ''} ${a.descricao || ''}`,
  metricas: (todos) => [
    { label: 'Produtos', value: todos.length, hint: 'apps mantidos', tone: 'blue' },
    { label: 'Em produção', value: todos.filter((a) => a.status === 'producao').length, hint: 'no ar', tone: 'green' },
    { label: 'Repositórios', value: store.list('repos').length, hint: 'em Código e CI/CD', tone: 'purple' },
  ],
  linha: (a) => ({
    lead: { Icon: AppWindow, tone: estado(a)[1] },
    titulo: a.nome,
    sub: [a.tipo, a.stack].filter(Boolean).join(' · '),
    tags: [{ texto: estado(a)[0], tone: estado(a)[1] }],
  }),
  detalhe: (a) => [
    ['O que é', a.descricao], ['Tipo', a.tipo], ['Tecnologia', a.stack],
    ['Repositório', a.repo ? `${a.provedor || 'GitHub'} · ${a.repo}` : null], ['CI/CD', a.ci],
    ['Cobrança', a.billing], ['Monitor de erros', a.erros], ['Endereço', a.url],
    ['Projeto', a.projeto_id ? nomeProjeto(a.projeto_id) : 'sem projeto ligado'],
  ],
  extra: (a) => {
    if (!a.saas) return null;
    const m = a.saas;
    const hoje = new Date();
    const serie = (m.serie || []).map((v, i) => ({ rotulo: MESES[(hoje.getMonth() - (m.serie.length - 1 - i) + 12) % 12], mrr: v }));
    return (
      <NcSection title="Métricas SaaS (simuladas até o servidor ler Stripe e Supabase)">
        <NcKv label="Receita recorrente">{brlCurto(m.mrr)} por mês · {brlCurto(m.arr ?? m.mrr * 12)} por ano</NcKv>
        <NcKv label="Assinantes">{m.assinantes ?? 0}{m.trial != null ? ` · ${m.trial} em teste grátis` : ''}</NcKv>
        <NcKv label="Usuários ativos">{m.ativos ?? 0}</NcKv>
        <NcKv label="Cancelamento">{pct(m.churn)} ao mês{m.retencao != null ? ` · retenção de ${pct(m.retencao)}` : ''}</NcKv>
        {(m.novos != null || m.cancelados != null) && <NcKv label="No mês">{m.novos ?? 0} novos · {m.cancelados ?? 0} cancelados</NcKv>}
        <NcKv label="Ticket médio">{brl(m.ticket ?? (m.assinantes ? m.mrr / m.assinantes : 0))} por assinante</NcKv>
        {serie.length > 0 && <NcLinha dados={serie} series={[{ id: 'mrr', label: 'Receita recorrente', cor: TOM_GRAFICO.gold }]} titulo={`Receita recorrente do ${a.nome}`} />}
      </NcSection>
    );
  },
  acoes: (a, { onIr }) => [a.projeto_id && { label: 'Abrir projeto', Icon: FolderKanban, quiet: true, onClick: () => onIr(`projetos/${a.projeto_id}`) }],
  campos: [
    { k: 'nome', l: 'Nome do produto', t: 'texto', obrigatorio: true, foco: true, meia: true, placeholder: 'OrcaOne' },
    { k: 'tipo', l: 'Que tipo?', t: 'select', opcoes: (f) => [...new Set([...TIPOS, f.tipo].filter(Boolean))], meia: true },
    { k: 'descricao', l: 'O que ele faz?', t: 'longo' },
    { k: 'stack', l: 'Tecnologia', t: 'texto', placeholder: 'React · Vite · Supabase · Stripe' },
    { k: 'status', l: 'Em que pé está?', t: 'select', opcoes: Object.entries(ESTADOS).filter(([v]) => v !== 'descontinuado').map(([value, [label]]) => ({ value, label })), meia: true },
    { k: 'billing', l: 'Como cobra?', t: 'texto', placeholder: 'Stripe, RevenueCat ou nenhum', meia: true },
    { k: 'provedor', l: 'Onde está o código?', t: 'select', opcoes: ['GitHub', 'GitLab', 'Bitbucket'], meia: true },
    { k: 'repo', l: 'Repositório', t: 'texto', placeholder: 'empresa/projeto', meia: true },
    { k: 'ci', l: 'CI/CD', t: 'texto', placeholder: 'GitHub Actions', meia: true },
    { k: 'erros', l: 'Monitor de erros', t: 'texto', placeholder: 'Sentry', meia: true },
    { k: 'url', l: 'Endereço', t: 'texto', placeholder: 'github.com/empresa/projeto ou app.dominio.com' },
    { k: 'criarProjeto', l: 'Criar um projeto ligado (tarefas no quadro)', t: 'switch', quando: (f) => !f.id },
    // Sem criar um novo, dá para ligar a um projeto que já existe.
    { k: 'projeto_id', l: 'Ligado a qual projeto?', t: 'select', opcoes: () => opProjetos('Nenhum'), quando: (f) => Boolean(f.id) || !f.criarProjeto },
    { k: 'criarRepo', l: 'Registrar o repositório em Código e CI/CD', t: 'switch', quando: (f) => !f.id },
  ],
  form: {
    titulo: 'Qual produto você quer conectar?',
    acao: 'Conectar',
    dock: 'Conectar produto', dockSub: 'Cria projeto e repositório',
    padrao: () => ({ tipo: 'SaaS web', provedor: 'GitHub', status: 'desenvolvimento', criarProjeto: true, criarRepo: true, projeto_id: '' }),
    preparar: (d, original) => {
      const { criarProjeto: cp, criarRepo: cr, ...resto } = d;
      resto.projeto_id = resto.projeto_id || null;
      return original ? resto : { ...resto, _criar: { projeto: cp, repo: cr } };
    },
    aoCriar: (app) => {
      const extra = {};
      const pedido = app._criar || {};
      if (pedido.projeto) {
        const ja = store.list('projetos').find((p) => String(p.nome).toLowerCase() === app.nome.toLowerCase());
        const p = ja || criarProjeto({
          nome: app.nome, descricao: app.descricao || `Produto ${app.nome}`, responsavel_id: CURRENT_USER.colaborador_id,
          inicio: hojeBR(), prazo: dataRelativa(90),
        });
        extra.projeto_id = p.id;
      }
      if (pedido.repo && app.repo) {
        const nome = app.repo.split('/').pop();
        if (!store.list('repos').some((r) => r.nome === nome)) {
          store.insert('repos', {
            nome, provedor: app.provedor || 'GitHub', linguagem: (app.stack || '').split('·')[0].trim(), branch: 'main',
            url: app.url || `github.com/${app.repo}`, atualizado: 'agora', app_id: app.id,
          });
        }
      }
      store.update('apps', app.id, { ...extra, _criar: undefined });
    },
    avisoCriado: (a) => `${a.nome} conectado.`,
  },
  apagar: { rotulo: 'Remover', descricao: () => 'O projeto e o repositório ligados não são apagados.', aviso: 'Produto removido.' },
  dock: { contexto: (v, sel) => (sel ? { title: sel.nome, subtitle: estado(sel)[0] } : { title: `${v.length} produtos`, subtitle: 'sistemas mantidos pela RainByte' }) },
};

export default function Produtos(props) {
  return <TelaRegistros cfg={cfg} {...props} />;
}
