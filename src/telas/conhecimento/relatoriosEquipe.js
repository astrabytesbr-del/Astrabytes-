import { store, nomeColaborador, nomeCliente, nomeProjeto, concluida, ehAtrasada } from '../../dados/store.js';
import { lerBR, diasAte } from '../../dados/datas.js';
import { ehDm, mencionaA } from '../../dados/chat.js';
import { possoVerAcessos } from './relatoriosAcessos.js';
import {
  L, duracaoLegivel, dataHora, pct, media, contarPor, barras, lerDataRelatorio, dentroDoPeriodo,
} from './relatoriosBase.js';
import { qtd } from '../../dados/texto.js';

/* =========================================================
   RELATÓRIOS DO TIME — chat, comunicados, avisos, reuniões,
   chamadas de vídeo, tarefas e metas
   =========================================================
   Chat do time (`chat_msgs`, regras em dados/chat.js): canais
   geral · dep:<área> · prj:<projeto> · dm:<a>|<b>. Por
   privacidade, as conversas diretas só aparecem em CONTAGEM —
   nenhum relatório leva o texto de uma direta.
   ========================================================= */

const CHAT = 'Chat e comunicados';
const REUNIOES = 'Reuniões e chamadas';
const TAREFAS = 'Tarefas e metas';

const temMencao = (t) => /(^|\s)@[\p{L}\w]/u.test(String(t || ''));
const msIso = (ms) => (Number(ms) > 1e11 ? new Date(Number(ms)).toISOString() : '');
const membrosDm = (canal) => String(canal).slice(3).split('|');

function nomeDoCanal(canal) {
  if (canal === 'geral') return 'Geral';
  if (ehDm(canal)) return 'Conversas diretas';
  if (String(canal).startsWith('dep:')) return `${canal.slice(4)} (área)`;
  if (String(canal).startsWith('prj:')) return `${nomeProjeto(canal.slice(4))} (projeto)`;
  return canal;
}
const tipoDoCanal = (canal) => (canal === 'geral' ? 'Todo mundo' : ehDm(canal) ? 'Direta (privada)' : String(canal).startsWith('dep:') ? 'Área' : 'Projeto');

const SITUACAO_REUNIAO = { agendada: 'Agendada', andamento: 'Em andamento', concluida: 'Realizada', cancelada: 'Cancelada' };
const situacaoLigacao = (l) => (l.status === 'tocando' && Date.now() - (lerDataRelatorio(l.quando)?.getTime() || 0) > 60000 ? 'Perdida'
  : { tocando: 'Tocando', atendida: 'Atendida', recusada: 'Recusada', perdida: 'Perdida' }[l.status] || l.status || '—');
const dias = (a, b) => { const x = lerBR(a); const y = lerBR(b); return x && y ? Math.max(0, Math.round((y - x) / 864e5)) : null; };
const progressoKr = (k) => (Number(k.alvo) ? Math.min(100, Math.round((Number(k.atual) / Number(k.alvo)) * 100)) : 0);

export function relatoriosEquipe() {
  const msgs = L('chat_msgs');
  const tarefas = L('tarefas');
  const reunioes = L('reunioes');
  const ativos = L('colaboradores').filter((c) => c.ativo !== false);

  return [
    /* ---------------- Chat do time ---------------- */
    { chave: 'chat-canais', setor: CHAT, pode: possoVerAcessos, nome: 'Mensagens do chat por canal', desc: 'Volume de cada canal do time (diretas só em número)', arquivo: 'chat-por-canal',
      data: (r) => msIso(r.em), pessoa: (r) => r.autor, base: () => msgs,
      agregar: (ms) => Object.values(ms.reduce((m, x) => {
        const k = ehDm(x.canal) ? 'dm' : x.canal;
        const o = m[k] || (m[k] = { canal: nomeDoCanal(x.canal), tipo: tipoDoCanal(x.canal), mensagens: 0, autores: new Set(), mencoes: 0, ultima: 0 });
        o.mensagens += 1; o.autores.add(x.autor); o.ultima = Math.max(o.ultima, Number(x.em) || 0);
        if (temMencao(x.texto)) o.mencoes += 1;
        return m;
      }, {})).map((o) => ({ ...o, autores: o.autores.size, ultima: o.ultima > 1e11 ? dataHora(o.ultima) : '' })).sort((a, b) => b.mensagens - a.mensagens),
      colunas: [{ rotulo: 'Canal', valor: 'canal' }, { rotulo: 'Tipo', valor: 'tipo' }, { rotulo: 'Mensagens', valor: 'mensagens' },
        { rotulo: 'Pessoas que escreveram', valor: 'autores' }, { rotulo: 'Com menção (@)', valor: 'mencoes' }, { rotulo: 'Última mensagem', valor: 'ultima' }],
      resumo: (ls) => [
        { rotulo: 'Mensagens', valor: ls.reduce((s, x) => s + x.mensagens, 0), dica: `${ls.length} canal(is) com conversa` },
        { rotulo: 'Canal mais ativo', valor: ls[0]?.canal || '—', dica: ls[0] ? `${ls[0].mensagens} mensagens` : '' },
        { rotulo: 'Diretas', valor: ls.find((x) => x.tipo === 'Direta (privada)')?.mensagens || 0, dica: 'só a contagem' },
        { rotulo: 'Com menção', valor: ls.reduce((s, x) => s + x.mencoes, 0), dica: 'chamaram alguém' },
      ],
      grafico: (ls) => barras('Mensagens por canal', ls.map((x) => ({ rotulo: x.canal, valor: x.mensagens }))) },

    { chave: 'chat-pessoas', setor: CHAT, pode: possoVerAcessos, nome: 'Quem mais escreve no chat', desc: 'Mensagens em canais e diretas (em número), menções feitas e recebidas', arquivo: 'chat-por-pessoa',
      data: (r) => msIso(r.em), pessoa: (r) => r.autor, base: () => msgs,
      agregar: (ms) => {
        const m = {};
        const de = (id) => m[id] || (m[id] = { pessoa: nomeColaborador(id), canais: 0, diretas: 0, fez: 0, recebeu: 0, ultima: 0 });
        ms.forEach((x) => {
          const o = de(x.autor);
          if (ehDm(x.canal)) o.diretas += 1; else o.canais += 1;
          if (temMencao(x.texto)) o.fez += 1;
          o.ultima = Math.max(o.ultima, Number(x.em) || 0);
          ativos.forEach((c) => { if (c.id !== x.autor && mencionaA(x.texto, c.id)) de(c.id).recebeu += 1; });
        });
        return Object.values(m).map((o) => ({ ...o, total: o.canais + o.diretas, ultima: o.ultima > 1e11 ? dataHora(o.ultima) : '' })).sort((a, b) => b.total - a.total);
      },
      colunas: [{ rotulo: 'Pessoa', valor: 'pessoa' }, { rotulo: 'Em canais', valor: 'canais' }, { rotulo: 'Em diretas', valor: 'diretas' }, { rotulo: 'Total', valor: 'total' },
        { rotulo: 'Menções feitas', valor: 'fez' }, { rotulo: 'Vezes mencionada', valor: 'recebeu' }, { rotulo: 'Última mensagem', valor: 'ultima' }],
      resumo: (ls) => [
        { rotulo: 'Pessoas', valor: ls.filter((x) => x.total).length, dica: 'escreveram no período' },
        { rotulo: 'Mensagens', valor: ls.reduce((s, x) => s + x.total, 0), dica: `${ls.reduce((s, x) => s + x.diretas, 0)} em diretas` },
        { rotulo: 'Mais ativa', valor: ls[0]?.pessoa || '—', dica: ls[0] ? `${ls[0].total} mensagens` : '' },
      ],
      grafico: (ls) => barras('Mensagens por pessoa', ls.map((x) => ({ rotulo: x.pessoa, valor: x.total }))) },

    { chave: 'chat-mencoes', setor: CHAT, pode: possoVerAcessos, nome: 'Menções no chat (@nome)', desc: 'Quem chamou quem nos canais do time (diretas ficam de fora)', arquivo: 'chat-mencoes',
      data: (r) => msIso(r.em), pessoa: (r) => [r.autor, r.mencionado],
      linhas: () => msgs.filter((x) => !ehDm(x.canal) && temMencao(x.texto))
        .flatMap((x) => ativos.filter((c) => c.id !== x.autor && mencionaA(x.texto, c.id)).map((c) => ({ ...x, id: `${x.id}-${c.id}`, mencionado: c.id })))
        .sort((a, b) => (b.em || 0) - (a.em || 0)),
      colunas: [{ rotulo: 'Quando', valor: (x) => dataHora(x.em) }, { rotulo: 'Canal', valor: (x) => nomeDoCanal(x.canal) }, { rotulo: 'Quem chamou', valor: (x) => nomeColaborador(x.autor) },
        { rotulo: 'Quem foi chamado', valor: (x) => nomeColaborador(x.mencionado) }, { rotulo: 'Mensagem', valor: 'texto' }],
      resumo: (ls) => [
        { rotulo: 'Menções', valor: ls.length, dica: 'nos canais' },
        { rotulo: 'Pessoas chamadas', valor: new Set(ls.map((x) => x.mencionado)).size, dica: 'diferentes' },
      ],
      grafico: (ls) => barras('Quem mais foi chamado', contarPor(ls, (x) => nomeColaborador(x.mencionado))) },

    { chave: 'chat-diretas', setor: CHAT, pode: possoVerAcessos, nome: 'Conversas diretas (só a contagem)', desc: 'Quem conversa com quem — sem o texto, por privacidade', arquivo: 'chat-diretas',
      aviso: 'Por privacidade, o texto das conversas diretas nunca sai em relatório: só quantas mensagens e quando.',
      data: (r) => msIso(r.em), pessoa: (r) => membrosDm(r.canal), base: () => msgs.filter((x) => ehDm(x.canal)),
      agregar: (ms) => Object.values(ms.reduce((m, x) => {
        const [a, b] = membrosDm(x.canal);
        const o = m[x.canal] || (m[x.canal] = { a: nomeColaborador(a), b: nomeColaborador(b), ida: a, total: 0, deA: 0, deB: 0, primeira: Infinity, ultima: 0 });
        o.total += 1;
        if (x.autor === a) o.deA += 1; else o.deB += 1;
        const t = Number(x.em) || 0;
        if (t > 1e11) { o.primeira = Math.min(o.primeira, t); o.ultima = Math.max(o.ultima, t); }
        return m;
      }, {})).map((o) => ({ ...o, primeira: Number.isFinite(o.primeira) ? dataHora(o.primeira) : '', ultima: o.ultima ? dataHora(o.ultima) : '' })).sort((x, y) => y.total - x.total),
      colunas: [{ rotulo: 'Pessoa', valor: 'a' }, { rotulo: 'Com quem', valor: 'b' }, { rotulo: 'Mensagens', valor: 'total' }, { rotulo: 'Enviadas pela pessoa', valor: 'deA' },
        { rotulo: 'Enviadas pelo outro', valor: 'deB' }, { rotulo: 'Primeira', valor: 'primeira' }, { rotulo: 'Última', valor: 'ultima' }],
      resumo: (ls) => [
        { rotulo: 'Conversas', valor: ls.length, dica: 'pares de pessoas' },
        { rotulo: 'Mensagens', valor: ls.reduce((s, x) => s + x.total, 0), dica: 'só a contagem' },
      ],
      grafico: (ls) => barras('Mensagens por conversa', ls.map((x) => ({ rotulo: `${x.a.split(' ')[0]} e ${x.b.split(' ')[0]}`, valor: x.total }))) },

    { chave: 'comunicados', setor: CHAT, nome: 'Comunicados e quem leu', desc: 'Cada comunicado, quem já leu e quem ainda não', arquivo: 'comunicados-leitura',
      data: (r) => r.data, pessoa: (r) => r.autor_id, linhas: () => L('comunicados'),
      colunas: [{ rotulo: 'Data', valor: 'data' }, { rotulo: 'Comunicado', valor: 'titulo' }, { rotulo: 'Categoria', valor: 'categoria' }, { rotulo: 'Autor', valor: (c) => nomeColaborador(c.autor_id) },
        { rotulo: 'Leram', valor: (c) => `${(c.lido_por || []).length} de ${ativos.length}` },
        { rotulo: 'Quem leu', valor: (c) => (c.lido_por || []).map(nomeColaborador).join(', ') },
        { rotulo: 'Ainda não leu', valor: (c) => ativos.filter((p) => !(c.lido_por || []).includes(p.id) && p.id !== c.autor_id).map((p) => p.nome).join(', ') }],
      resumo: (ls) => [
        { rotulo: 'Comunicados', valor: ls.length, dica: `${ls.filter((c) => c.fixado).length} ${qtd(ls.filter((c) => c.fixado).length, 'fixado', 'fixados')}` },
        { rotulo: 'Leitura média', valor: pct(ls.reduce((s, c) => s + (c.lido_por || []).length, 0), ls.length * Math.max(ativos.length, 1)), dica: 'da equipe ativa' },
        { rotulo: 'Ninguém leu', valor: ls.filter((c) => !(c.lido_por || []).length).length, dica: 'comunicados sem leitura' },
      ],
      grafico: (ls) => barras('Pessoas que leram cada comunicado', ls.map((c) => ({ rotulo: c.titulo, valor: (c.lido_por || []).length }))) },

    { chave: 'notificacoes', setor: CHAT, nome: 'Avisos do sino: enviados e lidos', desc: 'Os avisos que o sistema mandou e se já foram lidos', arquivo: 'avisos-do-sino',
      // Avisos novos têm `em` (quando) e `lido_em`; os antigos só o texto "quando".
      data: (n) => n.em || null, periodoPadrao: 'Tudo',
      linhas: () => L('notificacoes'),
      colunas: [{ rotulo: 'Aviso', valor: 'titulo' }, { rotulo: 'Detalhe', valor: 'detalhe' }, { rotulo: 'Categoria', valor: 'categoria' },
        { rotulo: 'Prioridade', valor: (n) => ({ alta: 'Alta', atencao: 'Atenção', normal: 'Normal' }[n.prioridade] || n.prioridade || '') },
        { rotulo: 'Quando', valor: (n) => (n.em ? new Date(n.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : n.quando) },
        { rotulo: 'Lido', valor: (n) => (n.lido ? (n.lido_em ? `sim, ${new Date(n.lido_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : 'sim') : 'não') }],
      resumo: (ls) => [
        { rotulo: 'Avisos', valor: ls.length, dica: 'no sino' },
        { rotulo: 'Lidos', valor: ls.filter((n) => n.lido).length, dica: pct(ls.filter((n) => n.lido).length, ls.length) },
        { rotulo: 'Não lidos', valor: ls.filter((n) => !n.lido).length, dica: 'esperando alguém' },
        { rotulo: 'Pedem atenção', valor: ls.filter((n) => ['alta', 'atencao'].includes(n.prioridade)).length, dica: 'prioridade alta' },
      ],
      grafico: (ls) => barras('Avisos por categoria', contarPor(ls, (n) => n.categoria)) },

    /* ---------------- Reuniões e chamadas ---------------- */
    { chave: 'reunioes', setor: REUNIOES, nome: 'Reuniões realizadas e canceladas', desc: 'Cada reunião: quem organizou, quem foi, quanto durou e no que deu', arquivo: 'reunioes',
      data: (r) => `${r.data} ${r.hora || ''}`.trim(), pessoa: (r) => [r.organizador_id, ...(r.participantes || [])], linhas: () => reunioes,
      colunas: [{ rotulo: 'Data', valor: 'data' }, { rotulo: 'Hora', valor: 'hora' }, { rotulo: 'Assunto', valor: 'assunto' }, { rotulo: 'Organizador', valor: (r) => nomeColaborador(r.organizador_id) },
        { rotulo: 'Participantes', valor: (r) => (r.participantes || []).length }, { rotulo: 'Duração', valor: (r) => duracaoLegivel((Number(r.duracao) || 0) * 60000) },
        { rotulo: 'Onde', valor: 'local' }, { rotulo: 'Cliente', valor: (r) => (r.cliente_id ? nomeCliente(r.cliente_id) : '') },
        { rotulo: 'Situação', valor: (r) => SITUACAO_REUNIAO[r.status] || r.status }, { rotulo: 'Decisões', valor: (r) => L('decisoes').filter((d) => d.reuniao_id === r.id).length }],
      resumo: (ls) => [
        { rotulo: 'Realizadas', valor: ls.filter((r) => r.status === 'concluida').length, dica: 'aconteceram' },
        { rotulo: 'Canceladas', valor: ls.filter((r) => r.status === 'cancelada').length, dica: pct(ls.filter((r) => r.status === 'cancelada').length, ls.length) },
        { rotulo: 'Agendadas', valor: ls.filter((r) => ['agendada', 'andamento'].includes(r.status)).length, dica: 'ainda vão acontecer' },
        { rotulo: 'Tempo em reunião', valor: duracaoLegivel(ls.filter((r) => r.status === 'concluida').reduce((s, r) => s + (Number(r.duracao) || 0) * 60000, 0)), dica: 'das realizadas' },
      ],
      grafico: (ls) => barras('Reuniões por situação', contarPor(ls, (r) => SITUACAO_REUNIAO[r.status] || r.status)) },

    { chave: 'reunioes-pessoa', setor: REUNIOES, nome: 'Tempo de cada pessoa em reunião', desc: 'Reuniões e chamadas de vídeo por pessoa (ranking)', arquivo: 'reunioes-por-pessoa',
      data: (r) => `${r.data} ${r.hora || ''}`.trim(), pessoa: (r) => r.pessoa_id,
      base: () => reunioes.flatMap((r) => [...new Set([r.organizador_id, ...(r.participantes || [])].filter(Boolean))].map((id) => ({ ...r, id: `${r.id}-${id}`, pessoa_id: id }))),
      agregar: (rs, { ini, fim } = {}) => {
        const lig = L('ligacoes').filter((l) => dentroDoPeriodo(l.quando, [ini, fim]));
        return Object.values(rs.reduce((m, r) => {
          const o = m[r.pessoa_id] || (m[r.pessoa_id] = { pessoa: nomeColaborador(r.pessoa_id), id: r.pessoa_id, realizadas: 0, min: 0, canceladas: 0, organizou: 0 });
          if (r.status === 'concluida') { o.realizadas += 1; o.min += Number(r.duracao) || 0; }
          if (r.status === 'cancelada') o.canceladas += 1;
          if (r.organizador_id === r.pessoa_id) o.organizou += 1;
          return m;
        }, {})).map((o) => ({ ...o, tempo: duracaoLegivel(o.min * 60000), atendidas: lig.filter((l) => l.para === o.id && situacaoLigacao(l) === 'Atendida').length, perdidas: lig.filter((l) => l.para === o.id && situacaoLigacao(l) === 'Perdida').length }))
          .sort((a, b) => b.min - a.min);
      },
      colunas: [{ rotulo: 'Pessoa', valor: 'pessoa' }, { rotulo: 'Reuniões realizadas', valor: 'realizadas' }, { rotulo: 'Tempo em reunião', valor: 'tempo' },
        { rotulo: 'Canceladas', valor: 'canceladas' }, { rotulo: 'Organizou', valor: 'organizou' }, { rotulo: 'Chamadas atendidas', valor: 'atendidas' }, { rotulo: 'Chamadas perdidas', valor: 'perdidas' }],
      resumo: (ls) => [
        { rotulo: 'Pessoas', valor: ls.length, dica: 'em alguma reunião' },
        { rotulo: 'Mais tempo em reunião', valor: ls[0]?.pessoa || '—', dica: ls[0]?.tempo || '' },
        { rotulo: 'Chamadas perdidas', valor: ls.reduce((s, x) => s + x.perdidas, 0), dica: 'ninguém atendeu' },
      ],
      grafico: (ls) => barras('Horas em reunião por pessoa', ls.map((x) => ({ rotulo: x.pessoa, valor: Math.round((x.min / 60) * 10) / 10 }))) },

    { chave: 'ligacoes', setor: REUNIOES, nome: 'Chamadas de vídeo: atendidas e perdidas', desc: 'Cada vez que o app tocou para alguém entrar na reunião', arquivo: 'chamadas-de-video',
      data: (r) => r.quando, pessoa: (r) => [r.para, r.de], linhas: () => L('ligacoes'),
      colunas: [{ rotulo: 'Quando', valor: (l) => dataHora(l.quando) }, { rotulo: 'Reunião', valor: 'titulo' }, { rotulo: 'Quem chamou', valor: (l) => nomeColaborador(l.de) },
        { rotulo: 'Quem foi chamado', valor: (l) => nomeColaborador(l.para) }, { rotulo: 'Situação', valor: situacaoLigacao }],
      resumo: (ls) => [
        { rotulo: 'Chamadas', valor: ls.length, dica: 'o app tocou' },
        { rotulo: 'Atendidas', valor: ls.filter((l) => situacaoLigacao(l) === 'Atendida').length, dica: pct(ls.filter((l) => situacaoLigacao(l) === 'Atendida').length, ls.length) },
        { rotulo: 'Perdidas', valor: ls.filter((l) => situacaoLigacao(l) === 'Perdida').length, dica: 'tocou e ninguém atendeu' },
        { rotulo: 'Recusadas', valor: ls.filter((l) => situacaoLigacao(l) === 'Recusada').length, dica: 'a pessoa recusou' },
      ],
      grafico: (ls) => barras('Chamadas por situação', contarPor(ls, situacaoLigacao)) },

    /* ---------------- Tarefas e metas ---------------- */
    { chave: 'tarefas-atrasadas', setor: TAREFAS, nome: 'Tarefas atrasadas', desc: 'O que passou do prazo e está com quem', arquivo: 'tarefas-atrasadas', periodoPadrao: 'Tudo',
      data: (r) => r.prazo, pessoa: (r) => r.responsavel_id, linhas: () => tarefas.filter(ehAtrasada).map((t) => ({ ...t, atraso: -diasAte(t.prazo) })).sort((a, b) => b.atraso - a.atraso),
      colunas: [{ rotulo: 'Código', valor: 'codigo' }, { rotulo: 'Tarefa', valor: 'titulo' }, { rotulo: 'Projeto', valor: (t) => nomeProjeto(t.projeto_id) },
        { rotulo: 'Responsável', valor: (t) => nomeColaborador(t.responsavel_id) }, { rotulo: 'Urgência', valor: (t) => ({ alta: 'Alta', media: 'Média', baixa: 'Baixa' }[t.prioridade] || '') },
        { rotulo: 'Prazo', valor: 'prazo' }, { rotulo: 'Dias de atraso', valor: 'atraso' }, { rotulo: 'Etapa', valor: (t) => store.get('colunas', t.coluna_id)?.nome || t.coluna_id }],
      resumo: (ls) => [
        { rotulo: 'Atrasadas', valor: ls.length, dica: `${new Set(ls.map((t) => t.responsavel_id)).size} ${qtd(new Set(ls.map((t) => t.responsavel_id)).size, 'pessoa', 'pessoas')}` },
        { rotulo: 'Atraso médio', valor: `${Math.round(media(ls.map((t) => t.atraso)) || 0)} dias`, dica: 'desde o prazo' },
        { rotulo: 'Mais atrasada', valor: ls[0] ? `${ls[0].atraso} dias` : '—', dica: ls[0]?.codigo || '' },
        { rotulo: 'Urgentes', valor: ls.filter((t) => t.prioridade === 'alta').length, dica: 'prioridade alta' },
      ],
      grafico: (ls) => barras('Tarefas atrasadas por pessoa', contarPor(ls, (t) => nomeColaborador(t.responsavel_id))) },

    { chave: 'tarefas-concluidas', setor: TAREFAS, nome: 'Tarefas concluídas por pessoa', desc: 'Quem entregou o quê no período, no prazo ou depois (ranking)', arquivo: 'tarefas-concluidas',
      data: (r) => r.concluida_em, pessoa: (r) => r.responsavel_id, base: () => tarefas.filter((t) => concluida(t) && t.concluida_em),
      agregar: (ts) => Object.values(ts.reduce((m, t) => {
        const o = m[t.responsavel_id || ''] || (m[t.responsavel_id || ''] = { pessoa: nomeColaborador(t.responsavel_id), feitas: 0, noPrazo: 0, depois: 0, pontos: 0, leads: [] });
        o.feitas += 1;
        if (t.prazo && lerBR(t.concluida_em) > lerBR(t.prazo)) o.depois += 1; else o.noPrazo += 1;
        o.pontos += Number(t.pontos) || 0;
        const l = dias(t.criada_em, t.concluida_em);
        if (l != null) o.leads.push(l);
        return m;
      }, {})).map((o) => ({ ...o, lead: o.leads.length ? `${Math.round(media(o.leads) * 10) / 10} dias` : '—' })).sort((a, b) => b.feitas - a.feitas),
      colunas: [{ rotulo: 'Pessoa', valor: 'pessoa' }, { rotulo: 'Concluídas', valor: 'feitas' }, { rotulo: 'No prazo', valor: 'noPrazo' }, { rotulo: 'Depois do prazo', valor: 'depois' },
        { rotulo: 'Pontos', valor: 'pontos' }, { rotulo: 'Tempo médio de entrega', valor: 'lead' }],
      resumo: (ls) => {
        const feitas = ls.reduce((s, x) => s + x.feitas, 0);
        return [
          { rotulo: 'Concluídas', valor: feitas, dica: 'no período' },
          { rotulo: 'No prazo', valor: pct(ls.reduce((s, x) => s + x.noPrazo, 0), feitas), dica: 'entregues até o prazo' },
          { rotulo: 'Pontos entregues', valor: ls.reduce((s, x) => s + x.pontos, 0), dica: 'esforço estimado' },
          { rotulo: 'Quem mais entregou', valor: ls[0]?.pessoa || '—', dica: ls[0] ? `${ls[0].feitas} ${qtd(ls[0].feitas, 'tarefa', 'tarefas')}` : '' },
        ];
      },
      grafico: (ls) => barras('Tarefas concluídas por pessoa', ls.map((x) => ({ rotulo: x.pessoa, valor: x.feitas }))) },

    { chave: 'lead-time', setor: TAREFAS, nome: 'Tempo de entrega das tarefas (lead time)', desc: 'Da criação à conclusão, e quanto tempo em execução', arquivo: 'tempo-de-entrega',
      data: (r) => r.concluida_em, pessoa: (r) => r.responsavel_id,
      linhas: () => tarefas.filter((t) => concluida(t) && t.concluida_em).map((t) => ({
        ...t, lead: dias(t.criada_em, t.concluida_em), ciclo: dias(t.iniciada_em, t.concluida_em),
        noPrazo: !t.prazo ? '—' : lerBR(t.concluida_em) <= lerBR(t.prazo) ? 'sim' : 'não',
      })),
      colunas: [{ rotulo: 'Código', valor: 'codigo' }, { rotulo: 'Tarefa', valor: 'titulo' }, { rotulo: 'Responsável', valor: (t) => nomeColaborador(t.responsavel_id) },
        { rotulo: 'Criada em', valor: (t) => t.criada_em || '' }, { rotulo: 'Começou em', valor: (t) => t.iniciada_em || '' }, { rotulo: 'Concluída em', valor: 'concluida_em' },
        { rotulo: 'Lead time (dias)', valor: (t) => t.lead ?? '' }, { rotulo: 'Em execução (dias)', valor: (t) => t.ciclo ?? '' }, { rotulo: 'Prazo', valor: (t) => t.prazo || '' }, { rotulo: 'No prazo', valor: 'noPrazo' }],
      resumo: (ls) => {
        const comPrazo = ls.filter((t) => t.noPrazo !== '—');
        const l = media(ls.map((t) => t.lead).filter((x) => x != null));
        const c = media(ls.map((t) => t.ciclo).filter((x) => x != null));
        return [
          { rotulo: 'Concluídas', valor: ls.length, dica: 'no período' },
          { rotulo: 'Lead time médio', valor: l == null ? '—' : `${Math.round(l * 10) / 10} dias`, dica: 'da criação à entrega' },
          { rotulo: 'Em execução', valor: c == null ? '—' : `${Math.round(c * 10) / 10} dias`, dica: 'do início à entrega' },
          { rotulo: 'No prazo', valor: pct(comPrazo.filter((t) => t.noPrazo === 'sim').length, comPrazo.length), dica: 'das que tinham prazo' },
        ];
      },
      grafico: (ls) => barras('Lead time por tarefa (dias)', ls.filter((t) => t.lead != null).map((t) => ({ rotulo: t.codigo || t.titulo, valor: t.lead })).sort((a, b) => b.valor - a.valor)) },

    { chave: 'metas', setor: TAREFAS, nome: 'Metas e progresso', desc: 'Cada meta e seus resultados-chave, com o quanto já andou', arquivo: 'metas-e-progresso',
      pessoa: (r) => r.responsavel_id,
      extra: { label: 'De qual ciclo?', opcoes: () => [...new Set(L('metas').map((m) => m.ciclo).filter(Boolean))].map((c) => ({ value: c, label: c })) },
      linhas: ({ extra } = {}) => L('metas').filter((m) => !extra || m.ciclo === extra).flatMap((m) => {
        const krs = m.krs?.length ? m.krs : [{ texto: '(sem resultado-chave)', atual: 0, alvo: 0 }];
        const geral = Math.round(media(krs.map(progressoKr)) || 0);
        return krs.map((k, i) => ({ id: `${m.id}-${i}`, meta_id: m.id, objetivo: m.objetivo, ciclo: m.ciclo, area: m.area, responsavel_id: m.responsavel_id, kr: k.texto, atual: k.atual, alvo: k.alvo, prog: progressoKr(k), geral }));
      }),
      colunas: [{ rotulo: 'Meta', valor: 'objetivo' }, { rotulo: 'Ciclo', valor: 'ciclo' }, { rotulo: 'Área', valor: 'area' }, { rotulo: 'Responsável', valor: (r) => nomeColaborador(r.responsavel_id) },
        { rotulo: 'Resultado-chave', valor: 'kr' }, { rotulo: 'Atual', valor: (r) => Number(r.atual).toLocaleString('pt-BR') }, { rotulo: 'Alvo', valor: (r) => Number(r.alvo).toLocaleString('pt-BR') },
        { rotulo: 'Progresso', valor: (r) => `${r.prog}%` }, { rotulo: 'Progresso da meta', valor: (r) => `${r.geral}%` }],
      resumo: (ls) => {
        const metas = Object.values(ls.reduce((m, r) => ({ ...m, [r.meta_id]: r.geral }), {}));
        return [
          { rotulo: 'Metas', valor: metas.length, dica: `${ls.length} ${qtd(ls.length, 'resultado', 'resultados')}-chave` },
          { rotulo: 'Progresso médio', valor: `${Math.round(media(metas) || 0)}%`, dica: 'das metas' },
          { rotulo: 'Resultados batidos', valor: ls.filter((r) => r.prog >= 100).length, dica: 'chegaram ao alvo' },
          { rotulo: 'Em risco', valor: ls.filter((r) => r.prog < 50).length, dica: 'abaixo da metade' },
        ];
      },
      grafico: (ls) => barras('Progresso de cada meta (%)', Object.values(ls.reduce((m, r) => ({ ...m, [r.meta_id]: { rotulo: r.objetivo, valor: r.geral } }), {}))) },
  ];
}

