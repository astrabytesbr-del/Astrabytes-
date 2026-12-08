import { store } from '../../dados/store.js';
import { nomeDaRota } from '../../app/catalogo.js';
import { euPosso } from '../sistema/Usuarios.jsx';
import {
  L, duracaoLegivel, dataHora, idPorNome, pct, media, contarPor, barras, lerDataRelatorio,
} from './relatoriosBase.js';
import { qtd } from '../../dados/texto.js';

/* =========================================================
   RELATÓRIOS DE ACESSOS E AUDITORIA — controle total
   =========================================================
   Fontes:
     sessoes   { quem, colaborador_id, inicio, ultimo_sinal, fim,
                 status, motivo_fim, duracao_ms, ocioso_ms, telas,
                 dispositivo, navegador, sistema }   (dados/sessao.js)
     auditoria { em, quem, categoria, acao, texto, colecao?, campos?,
                 sessao?, tela?, duracao_ms?, meta? }
       auth: entrou · saiu · parado · voltou
       nav:  abriu · saiu (tela, duracao_ms = tempo na tela)
       dados: criou · editou · apagou … (colecao, campos)
       exportacao · sistema · seguranca · leitura · integracao …

   Só quem administra (gerenciar usuários ou cuidar do log) vê
   este setor: é o registro do que cada pessoa fez.
   ========================================================= */

const SETOR = 'Acessos e auditoria';
export const possoVerAcessos = () => euPosso('usuario:gerenciar') || euPosso('dados:limpar_log');

export const CATEGORIA = {
  auth: 'Acesso', nav: 'Navegação', leitura: 'Leitura', dados: 'Mudança de dados', aprovacao: 'Aprovação',
  exportacao: 'Exportação', comunicacao: 'Comunicação', seguranca: 'Segurança', integracao: 'Integração', sistema: 'Sistema',
};
// Aberta de verdade: sem fim e com sinal de vida nos últimos 3 min (senão o navegador morreu).
const aberta = (s) => s.status === 'ativa' && !s.fim && Date.now() - new Date(s.ultimo_sinal || s.inicio).getTime() < 3 * 60000;
const MOTIVO = { saiu: 'Saiu pelo botão Sair', fechou: 'Fechou a aba ou o navegador', 'sem sinal': 'Parou de responder (sem sinal)' };
const motivoDe = (s) => (aberta(s) ? 'Ainda conectado (agora)' : s.status === 'ativa' && !s.fim ? MOTIVO['sem sinal'] : MOTIVO[s.motivo_fim] || 'Encerrada');
const ACAO_DADOS = { criou: 'Criou', editou: 'Editou', apagou: 'Apagou' };
const LEITURA = { ler: 'Leu um aviso', ler_todas: 'Marcou todos os avisos como lidos', espiou: 'Espiou um atendimento', ler_ajuda: 'Leu a ajuda', descartar: 'Descartou um aviso', limpar_lidas: 'Limpou os avisos lidos' };

const ONDE = {
  tarefas: 'Tarefas', projetos: 'Projetos', clientes: 'Clientes', chamados: 'Atendimentos', reunioes: 'Reuniões', lancamentos: 'Lançamentos',
  colaboradores: 'Pessoas', artigos: 'Base de conhecimento', leads: 'Oportunidades', contratos: 'Contratos', faturas: 'Faturas', assinaturas: 'Assinaturas',
  despesas: 'Despesas', ausencias: 'Ausências', reembolsos: 'Reembolsos', metas: 'Metas', sprints: 'Sprints', horas: 'Horas', deploys: 'Deploys',
  documentos: 'Documentos', comunicados: 'Comunicados', emails: 'E-mails', ligacoes: 'Chamadas de vídeo', cadastros: 'Cadastros', usuarios: 'Usuários',
  papeis: 'Papéis e permissões', modulos: 'Módulos', colunas: 'Etapas do quadro', decisoes: 'Decisões', auditoria: 'Auditoria',
};
export const ondeDe = (c) => (c ? ONDE[c] || c.charAt(0).toUpperCase() + c.slice(1) : '');
const telaDe = (t) => (t ? nomeDaRota(t) : '');
const durSessao = (s) => (aberta(s) && s.inicio ? Date.now() - new Date(s.inicio).getTime()
  : s.duracao_ms != null ? s.duracao_ms : (s.inicio ? Date.now() - new Date(s.inicio).getTime() : null));
const ms = (v) => lerDataRelatorio(v)?.getTime() || 0;

/** Sessões de cada pessoa, numeradas da mais antiga para a mais nova. */
function sessoesNumeradas() {
  const porPessoa = {};
  return [...L('sessoes')].sort((a, b) => ms(a.inicio) - ms(b.inicio)).map((s) => {
    const k = s.quem || '—';
    porPessoa[k] = (porPessoa[k] || 0) + 1;
    return { ...s, _n: porPessoa[k] };   // cópia: nunca mexer no registro do store
  });
}

/* Linha do tempo: um registro por acontecimento, agrupado por
   sessão (entrou → telas com tempo em cada uma → ações → parado/
   voltou → saiu). A abertura de tela leva o tempo que a pessoa
   ficou nela (o evento "saiu da tela" correspondente). */
function linhaDoTempo() {
  const sess = sessoesNumeradas();
  const porId = new Map(sess.map((s) => [s.id, s]));
  const rotSessao = (s) => (s ? `Sessão ${s._n} (${dataHora(s.inicio).slice(0, 5)} ${dataHora(s.inicio).slice(-5)})` : 'Sem sessão registrada');
  const daSessao = (e) => {
    if (e.sessao && porId.has(e.sessao)) return porId.get(e.sessao);
    const t = ms(e.em);
    return sess.find((s) => s.quem === e.quem && t >= ms(s.inicio) && t <= (ms(s.fim || s.ultimo_sinal) || Date.now())) || null;
  };
  const linhas = [];
  const add = (s, quem, em, oque, extra = {}) => linhas.push({
    id: `${linhas.length}`, quem, colaborador_id: s?.colaborador_id || idPorNome(quem), sessao: rotSessao(s),
    _ordS: s ? ms(s.inicio) : ms(em), em, oque, tela: '', tempo: null, detalhe: '', ...extra,
  });

  sess.forEach((s) => {
    add(s, s.quem, s.inicio, 'Entrou no sistema', { detalhe: [s.dispositivo, s.navegador, s.sistema].filter(Boolean).join(' · '), _p: 0 });
    add(s, s.quem, aberta(s) ? new Date().toISOString() : s.fim || s.ultimo_sinal || s.inicio, motivoDe(s), {
      tempo: durSessao(s), _p: 2,
      detalhe: `ficou ${duracaoLegivel(durSessao(s))} · ${duracaoLegivel(Number(s.ocioso_ms) || 0)} parado · ${Number(s.telas) || 0} ${qtd(Number(s.telas) || 0, 'tela', 'telas')}`,
    });
  });

  const eventos = L('auditoria').filter((e) => e.em && e.quem).sort((a, b) => ms(a.em) - ms(b.em));
  // Pareia "abriu a tela" com o "saiu" seguinte da mesma pessoa e tela (O(n)).
  const usados = new Set();
  const tempoDaAbertura = new Map();
  const pendente = new Map();
  eventos.forEach((e) => {
    if (e.categoria !== 'nav') return;
    const k = `${e.quem}|${e.tela}`;
    if (e.acao === 'abriu') pendente.set(k, e.id);
    else if (e.acao === 'saiu' && pendente.has(k)) { tempoDaAbertura.set(pendente.get(k), e.duracao_ms); usados.add(e.id); pendente.delete(k); }
  });
  eventos.forEach((e) => {
    const s = daSessao(e);
    if (e.categoria === 'auth' && ['entrou', 'saiu'].includes(e.acao) && s) return;   // a sessão já conta
    if (e.categoria === 'nav' && e.acao === 'saiu' && usados.has(e.id)) return;
    let oque = CATEGORIA[e.categoria] || e.categoria || 'Ação';
    const extra = { detalhe: e.texto || '', _p: 1 };
    if (e.categoria === 'auth') oque = { entrou: 'Entrou no sistema', saiu: 'Saiu do sistema', parado: 'Ficou parado', voltou: 'Voltou' }[e.acao] || oque;
    if (e.acao === 'voltou') extra.tempo = e.duracao_ms;
    if (e.categoria === 'nav') {
      extra.tela = telaDe(e.tela);
      if (e.acao === 'abriu') {
        oque = 'Abriu a tela';
        if (tempoDaAbertura.has(e.id)) extra.tempo = tempoDaAbertura.get(e.id);
        extra.detalhe = '';
      } else { oque = 'Saiu da tela'; extra.tempo = e.duracao_ms; }
    }
    if (e.categoria === 'dados') {
      oque = `${ACAO_DADOS[e.acao] || 'Mudou'} ${ondeDe(e.colecao).toLowerCase()}`.trim();
      if (e.campos?.length) extra.detalhe = `${e.texto} (campos: ${e.campos.join(', ')})`;
    }
    if (e.categoria === 'leitura') oque = LEITURA[e.acao] || 'Leitura';
    if (e.tela && !extra.tela) extra.tela = telaDe(e.tela);
    add(s, e.quem, e.em, oque, extra);
  });

  return linhas.sort((a, b) => a.quem.localeCompare(b.quem) || a._ordS - b._ordS || ms(a.em) - ms(b.em) || a._p - b._p);
}

/** Entradas e saídas (sessões) + parado/voltou (auth). */
function entradasESaidas() {
  const sess = L('sessoes');
  const linhas = [];
  sess.forEach((s) => {
    linhas.push({ id: `e${s.id}`, quem: s.quem, colaborador_id: s.colaborador_id, em: s.inicio, oque: 'Entrou', como: [s.dispositivo, s.navegador, s.sistema].filter(Boolean).join(' · '), tempo: null });
    if (s.fim) linhas.push({ id: `s${s.id}`, quem: s.quem, colaborador_id: s.colaborador_id, em: s.fim, oque: s.motivo_fim === 'saiu' ? 'Saiu' : s.motivo_fim === 'sem sinal' ? 'Caiu (sem sinal)' : 'Fechou a aba', como: motivoDe(s), tempo: durSessao(s) });
  });
  const ids = new Set(sess.map((s) => s.id));
  L('auditoria').filter((e) => e.categoria === 'auth').forEach((e) => {
    if (['entrou', 'saiu'].includes(e.acao) && e.sessao && ids.has(e.sessao)) return;
    const oque = { entrou: 'Entrou', saiu: 'Saiu', parado: 'Ficou parado', voltou: 'Voltou' }[e.acao] || e.acao;
    linhas.push({ id: e.id, quem: e.quem, colaborador_id: idPorNome(e.quem), em: e.em, oque, como: e.texto || '', tempo: e.acao === 'voltou' ? e.duracao_ms : null });
  });
  return linhas.sort((a, b) => ms(b.em) - ms(a.em));
}

export function relatoriosAcessos() {
  const pode = possoVerAcessos;
  const auditoria = L('auditoria');
  return [
    { chave: 'linha-do-tempo', setor: SETOR, pode, nome: 'O que uma pessoa fez, do entrar ao sair', desc: 'Linha do tempo por sessão: telas, tempo em cada uma, ações, pausas', arquivo: 'linha-do-tempo',
      periodoPadrao: 'Hoje', pessoaObrigatoria: true,
      data: (r) => r.em, pessoa: (r) => r.colaborador_id, linhas: linhaDoTempo,
      colunas: [{ rotulo: 'Sessão', valor: 'sessao' }, { rotulo: 'Quando', valor: (r) => dataHora(r.em) }, { rotulo: 'O que aconteceu', valor: 'oque' },
        { rotulo: 'Tela', valor: 'tela' }, { rotulo: 'Quanto tempo', valor: (r) => (r.tempo != null ? duracaoLegivel(r.tempo) : '') }, { rotulo: 'Detalhe', valor: 'detalhe' }],
      resumo: (ls) => [
        { rotulo: 'Sessões', valor: new Set(ls.filter((r) => r.sessao.startsWith('Sessão')).map((r) => r.sessao)).size, dica: 'entradas no sistema' },
        { rotulo: 'Tempo conectado', valor: duracaoLegivel(ls.filter((r) => r._p === 2).reduce((s, r) => s + (Number(r.tempo) || 0), 0)), dica: 'somando as sessões' },
        { rotulo: 'Telas abertas', valor: ls.filter((r) => r.oque === 'Abriu a tela').length, dica: `${new Set(ls.filter((r) => r.tela).map((r) => r.tela)).size} diferentes` },
        { rotulo: 'Ações', valor: ls.filter((r) => /^(Criou|Editou|Apagou|Mudou)/.test(r.oque)).length, dica: 'mudanças de dados' },
      ],
      grafico: (ls) => {
        const m = {};
        ls.filter((r) => r.oque === 'Abriu a tela' && r.tempo).forEach((r) => { m[r.tela] = (m[r.tela] || 0) + r.tempo / 60000; });
        return barras('Minutos em cada tela', Object.entries(m).map(([rotulo, valor]) => ({ rotulo, valor: Math.round(valor * 10) / 10 })).sort((a, b) => b.valor - a.valor));
      } },

    { chave: 'entradas-saidas', setor: SETOR, pode, nome: 'Entradas e saídas do sistema', desc: 'Quem entrou, quando saiu, como saiu e as pausas', arquivo: 'entradas-e-saidas',
      data: (r) => r.em, pessoa: (r) => r.colaborador_id, linhas: entradasESaidas,
      colunas: [{ rotulo: 'Quando', valor: (r) => dataHora(r.em) }, { rotulo: 'Quem', valor: 'quem' }, { rotulo: 'O quê', valor: 'oque' },
        { rotulo: 'Como', valor: 'como' }, { rotulo: 'Tempo', valor: (r) => (r.tempo != null ? duracaoLegivel(r.tempo) : '') }],
      resumo: (ls) => [
        { rotulo: 'Entradas', valor: ls.filter((r) => r.oque === 'Entrou').length, dica: `${new Set(ls.map((r) => r.quem)).size} ${qtd(new Set(ls.map((r) => r.quem)).size, 'pessoa', 'pessoas')}` },
        { rotulo: 'Saíram pelo botão', valor: ls.filter((r) => r.oque === 'Saiu').length, dica: 'saída certinha' },
        { rotulo: 'Fecharam ou caíram', valor: ls.filter((r) => ['Fechou a aba', 'Caiu (sem sinal)'].includes(r.oque)).length, dica: 'sem clicar em Sair' },
        { rotulo: 'Pausas', valor: ls.filter((r) => r.oque === 'Ficou parado').length, dica: '5 min ou mais sem mexer' },
      ],
      grafico: (ls) => barras('Entradas por pessoa', contarPor(ls.filter((r) => r.oque === 'Entrou'), (r) => r.quem)) },

    { chave: 'sessoes', setor: SETOR, pode, nome: 'Sessões (cada entrada, com duração e aparelho)', desc: 'Início, fim, tempo parado, telas, aparelho e como terminou', arquivo: 'sessoes',
      data: (r) => r.inicio, pessoa: (r) => r.colaborador_id || idPorNome(r.quem), linhas: () => L('sessoes'),
      colunas: [{ rotulo: 'Usuário', valor: 'quem' }, { rotulo: 'Início', valor: (s) => dataHora(s.inicio) },
        { rotulo: 'Fim', valor: (s) => (s.fim ? dataHora(s.fim) : aberta(s) ? '— (aberta)' : `${dataHora(s.ultimo_sinal)} (último sinal)`) },
        { rotulo: 'Duração', valor: (s) => `${duracaoLegivel(durSessao(s))}${s.fim ? '' : ' (em curso)'}` },
        { rotulo: 'Tempo parado', valor: (s) => duracaoLegivel(Number(s.ocioso_ms) || 0) }, { rotulo: 'Telas', valor: (s) => Number(s.telas) || 0 },
        { rotulo: 'Aparelho', valor: (s) => s.dispositivo || '' }, { rotulo: 'Navegador', valor: (s) => s.navegador || '' }, { rotulo: 'Sistema', valor: (s) => s.sistema || '' },
        { rotulo: 'Como terminou', valor: motivoDe }],
      resumo: (ls) => [
        { rotulo: 'Sessões', valor: ls.length, dica: `${ls.filter(aberta).length} ${qtd(ls.filter(aberta).length, 'aberta', 'abertas')} agora` },
        { rotulo: 'Duração média', valor: duracaoLegivel(media(ls.map(durSessao).filter((x) => x != null))), dica: 'por sessão' },
        { rotulo: 'Tempo parado', valor: pct(ls.reduce((s, x) => s + (Number(x.ocioso_ms) || 0), 0), ls.reduce((s, x) => s + (durSessao(x) || 0), 0)), dica: 'do tempo conectado' },
        { rotulo: 'Caíram sem sair', valor: ls.filter((s) => s.motivo_fim === 'sem sinal').length, dica: 'navegador morreu' },
      ] },

    { chave: 'acessos', setor: SETOR, pode, nome: 'Acessos por usuário', desc: 'Sessões, tempo conectado e ativo, telas, primeiro e último acesso', arquivo: 'acessos-por-usuario',
      data: (r) => r.inicio, pessoa: (r) => r.colaborador_id || idPorNome(r.quem), base: () => L('sessoes'),
      agregar: (ss) => Object.values(ss.reduce((m, s) => {
        const u = s.quem || '—';
        const o = m[u] || (m[u] = { usuario: u, sessoes: 0, ms: 0, ocioso: 0, telas: 0, abertas: 0, semSinal: 0, aparelhos: new Set(), min: null, max: null });
        o.sessoes += 1;
        o.ms += durSessao(s) || 0;
        o.ocioso += Number(s.ocioso_ms) || 0;
        o.telas += Number(s.telas) || 0;
        if (aberta(s)) o.abertas += 1;
        if (s.motivo_fim === 'sem sinal') o.semSinal += 1;
        o.aparelhos.add([s.dispositivo, s.navegador].filter(Boolean).join(' · ') || '—');
        const ini = ms(s.inicio);
        const fim = ms(s.fim || s.ultimo_sinal || s.inicio);
        if (o.min == null || ini < o.min) o.min = ini;
        if (o.max == null || fim > o.max) o.max = fim;
        return m;
      }, {})).map((o) => ({
        usuario: o.usuario, sessoes: o.sessoes, total: duracaoLegivel(o.ms), _ms: o.ms, ativo: duracaoLegivel(Math.max(0, o.ms - o.ocioso)), ocioso: duracaoLegivel(o.ocioso),
        telas: o.telas, aparelhos: [...o.aparelhos].join(', '), semSinal: o.semSinal,
        primeiro: o.min ? dataHora(o.min) : '', ultimo: o.max ? dataHora(o.max) : '', abertas: o.abertas,
      })).sort((a, b) => b.sessoes - a.sessoes),
      colunas: [{ rotulo: 'Usuário', valor: 'usuario' }, { rotulo: 'Sessões', valor: 'sessoes' }, { rotulo: 'Tempo conectado', valor: 'total' },
        { rotulo: 'Tempo ativo', valor: 'ativo' }, { rotulo: 'Tempo parado', valor: 'ocioso' }, { rotulo: 'Telas abertas', valor: 'telas' },
        { rotulo: 'Aparelhos', valor: 'aparelhos' }, { rotulo: 'Primeiro acesso', valor: 'primeiro' }, { rotulo: 'Último acesso', valor: 'ultimo' }, { rotulo: 'Abertas agora', valor: 'abertas' }],
      resumo: (ls) => [
        { rotulo: 'Pessoas', valor: ls.length, dica: 'que entraram' },
        { rotulo: 'Sessões', valor: ls.reduce((s, x) => s + x.sessoes, 0), dica: 'no período' },
        { rotulo: 'Tempo conectado', valor: duracaoLegivel(ls.reduce((s, x) => s + x._ms, 0)), dica: 'somando todo mundo' },
        { rotulo: 'On-line agora', valor: ls.reduce((s, x) => s + x.abertas, 0), dica: 'sessões abertas' },
      ],
      grafico: (ls) => barras('Horas conectadas por pessoa', ls.map((x) => ({ rotulo: x.usuario, valor: Math.round((x._ms / 36e5) * 10) / 10 })).sort((a, b) => b.valor - a.valor)) },

    { chave: 'telas-uso', setor: SETOR, pode, nome: 'Telas mais usadas e tempo em cada uma', desc: 'Quantas vezes cada tela foi aberta e quanto tempo ficaram nela', arquivo: 'telas-mais-usadas',
      data: (r) => r.em, pessoa: (r) => idPorNome(r.quem), base: () => auditoria.filter((e) => e.categoria === 'nav' && e.tela),
      agregar: (es) => Object.values(es.reduce((m, e) => {
        const o = m[e.tela] || (m[e.tela] = { tela: telaDe(e.tela), aberturas: 0, pessoas: new Set(), ms: 0, visitas: 0, ultima: 0 });
        if (e.acao === 'abriu') { o.aberturas += 1; o.pessoas.add(e.quem); o.ultima = Math.max(o.ultima, ms(e.em)); }
        if (e.acao === 'saiu' && e.duracao_ms) { o.ms += Number(e.duracao_ms) || 0; o.visitas += 1; }
        return m;
      }, {})).map((o) => ({ tela: o.tela, aberturas: o.aberturas, pessoas: o.pessoas.size, total: duracaoLegivel(o.ms), _ms: o.ms, medio: o.visitas ? duracaoLegivel(o.ms / o.visitas) : '—', ultima: o.ultima ? dataHora(o.ultima) : '' }))
        .sort((a, b) => b.aberturas - a.aberturas || b._ms - a._ms),
      colunas: [{ rotulo: 'Tela', valor: 'tela' }, { rotulo: 'Aberturas', valor: 'aberturas' }, { rotulo: 'Pessoas', valor: 'pessoas' },
        { rotulo: 'Tempo total', valor: 'total' }, { rotulo: 'Tempo médio por visita', valor: 'medio' }, { rotulo: 'Última vez', valor: 'ultima' }],
      resumo: (ls) => [
        { rotulo: 'Telas usadas', valor: ls.length, dica: 'diferentes' },
        { rotulo: 'Aberturas', valor: ls.reduce((s, x) => s + x.aberturas, 0), dica: 'no período' },
        { rotulo: 'Tempo nas telas', valor: duracaoLegivel(ls.reduce((s, x) => s + x._ms, 0)), dica: 'somando todas' },
        { rotulo: 'Mais usada', valor: ls[0]?.tela || '—', dica: ls[0] ? `${ls[0].aberturas} ${qtd(ls[0].aberturas, 'abertura', 'aberturas')}` : '' },
      ],
      grafico: (ls) => barras('Aberturas por tela', ls.map((x) => ({ rotulo: x.tela, valor: x.aberturas }))) },

    { chave: 'dispositivos', setor: SETOR, pode, nome: 'Aparelhos e navegadores usados', desc: 'De onde as pessoas entram: computador, celular, navegador e sistema', arquivo: 'aparelhos-e-navegadores',
      data: (r) => r.inicio, pessoa: (r) => r.colaborador_id || idPorNome(r.quem), base: () => L('sessoes'),
      agregar: (ss) => Object.values(ss.reduce((m, s) => {
        const k = `${s.dispositivo || '—'}|${s.navegador || '—'}|${s.sistema || '—'}`;
        const o = m[k] || (m[k] = { dispositivo: s.dispositivo || '—', navegador: s.navegador || '—', sistema: s.sistema || '—', sessoes: 0, pessoas: new Set(), ms: 0, ultima: 0 });
        o.sessoes += 1; o.pessoas.add(s.quem); o.ms += durSessao(s) || 0; o.ultima = Math.max(o.ultima, ms(s.inicio));
        return m;
      }, {})).map((o) => ({ ...o, pessoas: [...o.pessoas].join(', '), _np: o.pessoas.size, tempo: duracaoLegivel(o.ms), ultima: o.ultima ? dataHora(o.ultima) : '' }))
        .sort((a, b) => b.sessoes - a.sessoes),
      colunas: [{ rotulo: 'Aparelho', valor: 'dispositivo' }, { rotulo: 'Navegador', valor: 'navegador' }, { rotulo: 'Sistema', valor: 'sistema' },
        { rotulo: 'Sessões', valor: 'sessoes' }, { rotulo: 'Tempo', valor: 'tempo' }, { rotulo: 'Quem usa', valor: 'pessoas' }, { rotulo: 'Última vez', valor: 'ultima' }],
      resumo: (ls) => {
        const tot = ls.reduce((s, x) => s + x.sessoes, 0);
        const cel = ls.filter((x) => /Celular|Tablet/.test(x.dispositivo)).reduce((s, x) => s + x.sessoes, 0);
        const nav = contarPor(ls.flatMap((x) => Array(x.sessoes).fill(x.navegador)), (x) => x);
        return [
          { rotulo: 'Combinações', valor: ls.length, dica: 'aparelho + navegador' },
          { rotulo: 'No celular ou tablet', valor: pct(cel, tot), dica: 'das sessões' },
          { rotulo: 'Navegador mais usado', valor: nav[0]?.rotulo || '—', dica: nav[0] ? `${nav[0].valor} ${qtd(nav[0].valor, 'sessão', 'sessões')}` : '' },
        ];
      },
      grafico: (ls) => barras('Sessões por aparelho e navegador', ls.map((x) => ({ rotulo: `${x.dispositivo} · ${x.navegador}`, valor: x.sessoes }))) },

    { chave: 'alteracoes', setor: SETOR, pode, nome: 'Alterações de dados (criou, editou, apagou)', desc: 'Cada mudança, com quem fez, onde e quais campos', arquivo: 'alteracoes-de-dados',
      data: (r) => r.em, pessoa: (r) => idPorNome(r.quem),
      extra: { label: 'Em qual parte?', opcoes: () => contarPor(L('auditoria').filter((e) => e.categoria === 'dados' && e.colecao), (e) => e.colecao).map((x) => ({ value: x.rotulo, label: `${ondeDe(x.rotulo)} (${x.valor})` })) },
      linhas: ({ extra } = {}) => auditoria.filter((e) => (e.categoria === 'dados' || e.categoria === 'aprovacao') && (!extra || e.colecao === extra)),
      colunas: [{ rotulo: 'Quando', valor: (e) => dataHora(e.em) }, { rotulo: 'Quem', valor: 'quem' }, { rotulo: 'Ação', valor: (e) => ACAO_DADOS[e.acao] || e.acao },
        { rotulo: 'Onde', valor: (e) => ondeDe(e.colecao) }, { rotulo: 'O quê', valor: 'texto' }, { rotulo: 'Campos alterados', valor: (e) => (e.campos || []).join(', ') }],
      resumo: (ls) => [
        { rotulo: 'Criações', valor: ls.filter((e) => e.acao === 'criou').length, dica: 'registros novos' },
        { rotulo: 'Edições', valor: ls.filter((e) => e.acao === 'editou').length, dica: 'campos mudados' },
        { rotulo: 'Remoções', valor: ls.filter((e) => e.acao === 'apagou').length, dica: 'registros apagados' },
        { rotulo: 'Pessoas', valor: new Set(ls.map((e) => e.quem)).size, dica: 'que mexeram' },
      ],
      grafico: (ls) => barras('Alterações por parte do sistema', contarPor(ls, (e) => ondeDe(e.colecao) || 'Outros')) },

    { chave: 'alteracoes-resumo', setor: SETOR, pode, nome: 'Alterações por pessoa e por parte do sistema', desc: 'Quem mexeu em quê (ranking)', arquivo: 'alteracoes-por-pessoa',
      data: (r) => r.em, pessoa: (r) => idPorNome(r.quem), base: () => auditoria.filter((e) => e.categoria === 'dados'),
      agregar: (es) => Object.values(es.reduce((m, e) => {
        const k = `${e.quem}|${e.colecao || ''}`;
        const o = m[k] || (m[k] = { pessoa: e.quem, onde: ondeDe(e.colecao) || 'Outros', criou: 0, editou: 0, apagou: 0, outras: 0, total: 0 });
        if (['criou', 'editou', 'apagou'].includes(e.acao)) o[e.acao] += 1; else o.outras += 1;
        o.total += 1;
        return m;
      }, {})).sort((a, b) => a.pessoa.localeCompare(b.pessoa) || b.total - a.total),
      colunas: [{ rotulo: 'Pessoa', valor: 'pessoa' }, { rotulo: 'Onde', valor: 'onde' }, { rotulo: 'Criou', valor: 'criou' }, { rotulo: 'Editou', valor: 'editou' },
        { rotulo: 'Apagou', valor: 'apagou' }, { rotulo: 'Outras ações', valor: 'outras' }, { rotulo: 'Total', valor: 'total' }],
      resumo: (ls) => {
        const porP = Object.entries(ls.reduce((m, r) => ({ ...m, [r.pessoa]: (m[r.pessoa] || 0) + r.total }), {})).sort((a, b) => b[1] - a[1]);
        return [
          { rotulo: 'Alterações', valor: ls.reduce((s, r) => s + r.total, 0), dica: 'no período' },
          { rotulo: 'Quem mais mexeu', valor: porP[0]?.[0] || '—', dica: porP[0] ? `${porP[0][1]} ${qtd(porP[0][1], 'alteração', 'alterações')}` : '' },
          { rotulo: 'Remoções', valor: ls.reduce((s, r) => s + r.apagou, 0), dica: 'registros apagados' },
        ];
      },
      grafico: (ls) => barras('Alterações por pessoa', Object.entries(ls.reduce((m, r) => ({ ...m, [r.pessoa]: (m[r.pessoa] || 0) + r.total }), {})).map(([rotulo, valor]) => ({ rotulo, valor })).sort((a, b) => b.valor - a.valor)) },

    { chave: 'exportacoes', setor: SETOR, pode, nome: 'Exportações e downloads', desc: 'Quem baixou planilhas, PDFs e cópias de segurança', arquivo: 'exportacoes',
      data: (r) => r.em, pessoa: (r) => idPorNome(r.quem), linhas: () => auditoria.filter((e) => e.categoria === 'exportacao'),
      colunas: [{ rotulo: 'Quando', valor: (e) => dataHora(e.em) }, { rotulo: 'Quem', valor: 'quem' }, { rotulo: 'O quê', valor: 'texto' },
        { rotulo: 'Formato', valor: (e) => e.meta?.formato || (e.acao === 'backup' ? 'Cópia de segurança' : e.acao === 'imprimiu' ? 'Impressão' : 'Planilha') },
        { rotulo: 'Filtros usados', valor: (e) => e.meta?.filtros || '' }],
      resumo: (ls) => [
        { rotulo: 'Downloads', valor: ls.length, dica: `${new Set(ls.map((e) => e.quem)).size} ${qtd(new Set(ls.map((e) => e.quem)).size, 'pessoa', 'pessoas')}` },
        { rotulo: 'PDF', valor: ls.filter((e) => e.meta?.formato === 'PDF' || e.acao === 'imprimiu').length, dica: 'relatórios e impressões' },
        { rotulo: 'Planilhas', valor: ls.filter((e) => e.meta?.formato === 'CSV' || (!e.meta?.formato && e.acao === 'exportou')).length, dica: 'CSV' },
        { rotulo: 'Cópias de tudo', valor: ls.filter((e) => e.acao === 'backup').length, dica: 'cópia de segurança' },
      ],
      grafico: (ls) => barras('Downloads por pessoa', contarPor(ls, (e) => e.quem)) },

    { chave: 'config-permissoes', setor: SETOR, pode, nome: 'Mudanças de configuração, permissões e papéis', desc: 'Quem mexeu nas configurações, usuários, papéis e segurança', arquivo: 'configuracoes-e-permissoes',
      data: (r) => r.em, pessoa: (r) => idPorNome(r.quem),
      linhas: () => auditoria.filter((e) => ['sistema', 'seguranca'].includes(e.categoria) || (e.categoria === 'dados' && ['usuarios', 'papeis', 'modulos', 'cadastros'].includes(e.colecao)))
        .map((e) => ({ ...e, tipo: e.categoria === 'seguranca' ? 'Segurança' : ['usuarios', 'papeis'].includes(e.colecao) ? 'Usuários, papéis e permissões'
          : e.colecao === 'modulos' ? 'Módulos' : e.colecao === 'cadastros' ? 'Cadastros' : e.acao === 'configurou' ? 'Configuração' : 'Sistema' })),
      colunas: [{ rotulo: 'Quando', valor: (e) => dataHora(e.em) }, { rotulo: 'Quem', valor: 'quem' }, { rotulo: 'Tipo', valor: 'tipo' },
        { rotulo: 'O quê', valor: 'texto' }, { rotulo: 'Campos alterados', valor: (e) => (e.campos || []).join(', ') }],
      resumo: (ls) => [
        { rotulo: 'Configurações', valor: ls.filter((e) => e.tipo === 'Configuração').length, dica: 'seções alteradas' },
        { rotulo: 'Permissões e papéis', valor: ls.filter((e) => e.tipo === 'Usuários, papéis e permissões').length, dica: 'usuários e papéis' },
        { rotulo: 'Segurança', valor: ls.filter((e) => e.tipo === 'Segurança').length, dica: 'bloqueios, senhas, opt-out' },
        { rotulo: 'Sistema', valor: ls.filter((e) => ['Sistema', 'Módulos', 'Cadastros'].includes(e.tipo)).length, dica: 'restaurações, limpezas, cadastros' },
      ],
      grafico: (ls) => barras('Mudanças por tipo', contarPor(ls, (e) => e.tipo)) },

    { chave: 'leituras', setor: SETOR, pode, nome: 'Leituras (avisos lidos e atendimentos espiados)', desc: 'O que cada pessoa leu sem mudar nada', arquivo: 'leituras',
      data: (r) => r.em, pessoa: (r) => idPorNome(r.quem), linhas: () => auditoria.filter((e) => e.categoria === 'leitura'),
      colunas: [{ rotulo: 'Quando', valor: (e) => dataHora(e.em) }, { rotulo: 'Quem', valor: 'quem' }, { rotulo: 'O quê', valor: (e) => LEITURA[e.acao] || 'Leitura' }, { rotulo: 'Detalhe', valor: 'texto' }],
      resumo: (ls) => [
        { rotulo: 'Leituras', valor: ls.length, dica: `${new Set(ls.map((e) => e.quem)).size} ${qtd(new Set(ls.map((e) => e.quem)).size, 'pessoa', 'pessoas')}` },
        { rotulo: 'Avisos lidos', valor: ls.filter((e) => ['ler', 'ler_todas'].includes(e.acao)).length, dica: 'no sino' },
        { rotulo: 'Atendimentos espiados', valor: ls.filter((e) => e.acao === 'espiou').length, dica: 'sem assumir' },
      ],
      grafico: (ls) => barras('Leituras por pessoa', contarPor(ls, (e) => e.quem)) },

    { chave: 'atividade', setor: SETOR, pode, nome: 'Registro de atividade (tudo)', desc: 'Todo o log: acessos, telas, mudanças, exportações', arquivo: 'registro-atividade',
      data: (r) => r.em, pessoa: (r) => idPorNome(r.quem), linhas: () => auditoria,
      colunas: [{ rotulo: 'Quando', valor: (a) => dataHora(a.em) }, { rotulo: 'Quem', valor: 'quem' }, { rotulo: 'Tipo', valor: (a) => CATEGORIA[a.categoria] || a.categoria || '' },
        { rotulo: 'Ação', valor: 'acao' }, { rotulo: 'O quê', valor: 'texto' }, { rotulo: 'Tela', valor: (a) => telaDe(a.tela) },
        { rotulo: 'Tempo', valor: (a) => (a.duracao_ms ? duracaoLegivel(a.duracao_ms) : '') }, { rotulo: 'Onde', valor: (a) => ondeDe(a.colecao) }],
      resumo: (ls) => [
        { rotulo: 'Eventos', valor: ls.length, dica: `${new Set(ls.map((e) => e.quem)).size} ${qtd(new Set(ls.map((e) => e.quem)).size, 'pessoa', 'pessoas')}` },
        { rotulo: 'Acessos', valor: ls.filter((e) => e.categoria === 'auth').length, dica: 'entradas, saídas, pausas' },
        { rotulo: 'Navegação', valor: ls.filter((e) => e.categoria === 'nav').length, dica: 'telas abertas e fechadas' },
        { rotulo: 'Mudanças', valor: ls.filter((e) => e.categoria === 'dados').length, dica: 'dados alterados' },
      ],
      grafico: (ls) => barras('Eventos por tipo', contarPor(ls, (e) => CATEGORIA[e.categoria] || e.categoria)) },

    { chave: 'online', setor: SETOR, pode, nome: 'Quem está on-line agora', desc: 'Pessoas com sessão aberta neste momento', arquivo: 'usuarios-online',
      pessoa: (r) => r.colaborador_id,
      linhas: () => L('sessoes').filter((s) => s.status === 'ativa' && Date.now() - ms(s.ultimo_sinal || s.inicio) < 3 * 60000),
      colunas: [{ rotulo: 'Nome', valor: 'quem' }, { rotulo: 'Desde', valor: (s) => dataHora(s.inicio) }, { rotulo: 'Último sinal', valor: (s) => dataHora(s.ultimo_sinal) },
        { rotulo: 'Aparelho', valor: (s) => [s.dispositivo, s.navegador].filter(Boolean).join(' · ') }, { rotulo: 'Área', valor: (s) => store.get('colaboradores', s.colaborador_id)?.dept || '' }] },
  ];
}
