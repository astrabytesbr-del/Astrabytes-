import { store, nomeColaborador, nomeCliente } from '../../dados/store.js';
import { estadoDe, comDev, PRIO, TIPOS_DEV } from '../suporte/chamado.js';
import { horarioAtendimento, foraDoHorario } from '../suporte/expediente.js';
import { OPT_OUT_PADRAO } from '../suporte/automacoes.js';
import {
  L, lerDataRelatorio, duracaoLegivel, dataHora, soData, iso, idPorNome, pct, media, contarPor, barras, barrasDasLinhas,
} from './relatoriosBase.js';
import { qtd } from '../../dados/texto.js';

/* =========================================================
   RELATÓRIOS DO ATENDIMENTO — mensagens, prazos e robô
   =========================================================
   Lê `chamados`, `falas` (de: deles · nossa · nota · bot;
   envio: enviando · enviada · falhou · local · celular),
   a Auditoria (reabriu, triagem, bloqueou) e as listas de
   bloqueio de Configurações → Suporte.

   Prazo de resposta (SLA): o mesmo de chamado.js — horas
   corridas desde a abertura, limite por urgência (Configurações
   → Suporte: slaAlta · slaMedia · slaBaixa; padrão 2 · 8 · 24 h).
   "Chegou fora do expediente" usa a regra de expediente.js
   (escala das pessoas ou o horário fixo).
   ========================================================= */

const SETOR = 'Atendimento';

export const DE_QUEM = { deles: 'Cliente', nossa: 'Atendente', nota: 'Nota interna', bot: 'Robô (automática)' };
const ENVIO = { enviada: 'Enviada', falhou: 'Falhou', enviando: 'Enviando', local: 'Só no app (canal desligado)', celular: 'Enviada pelo celular' };
const envioDe = (f) => (f.envio ? `${ENVIO[f.envio] || f.envio}${f.envio === 'falhou' && f.erro ? ` (${f.erro})` : ''}` : f.de === 'deles' ? 'Recebida' : f.de === 'nota' ? '—' : 'Registrada');

const clienteDe = (c) => (!c ? '' : c.cliente_id ? nomeCliente(c.cliente_id) : (c.contato || c.email || c.telefone || 'Contato sem nome'));
const prioridade = (p) => PRIO[p]?.[0] || 'Média';

/** Quando a fala aconteceu: `em` (ms) ou, nas antigas, a hora no dia da abertura. */
function quandoDaFala(f, c) {
  if (Number(f.em) > 1e11) return new Date(Number(f.em));
  const dia = String(c?.aberto || '').split(' ')[0];
  return lerDataRelatorio(dia && f.hora ? `${dia} ${f.hora}` : dia);
}

/** Falas com o chamado ao lado (código, cliente, canal, quando). */
function falasRicas() {
  const chs = new Map(L('chamados').map((c) => [c.id, c]));
  return L('falas').map((f) => {
    const c = chs.get(f.chamado_id) || null;
    const q = quandoDaFala(f, c);
    return { ...f, _quando: q ? q.toISOString() : '', _ms: q ? q.getTime() : 0, codigo: c?.codigo || '—', cliente: clienteDe(c), canal: c?.canal || '—', responsavel_id: c?.responsavel_id || '' };
  }).sort((a, b) => b._ms - a._ms);
}

/** Limite de resposta em horas (o mesmo de chamado.js → sla()). */
function limiteSla(p) {
  const s = store.settings().suporte || {};
  return Number({ alta: s.slaAlta, media: s.slaMedia, baixa: s.slaBaixa }[p]) || { alta: 2, media: 8, baixa: 24 }[p] || 8;
}

/** Fora do expediente naquele instante (escala ou horário fixo). */
function chegouFora(d) {
  if (!d) return '';
  const h = horarioAtendimento();
  if (h.horarioOn) return foraDoHorario(d) ? 'sim' : 'não';
  const min = (x) => { const m = /^(\d{1,2}):(\d{2})/.exec(x || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; };
  const m = d.getHours() * 60 + d.getMinutes();
  return !h.dias.includes(d.getDay()) || m < min(h.inicio) || m >= min(h.fim) ? 'sim' : 'não';
}

/** Linha de prazos de um chamado: primeira resposta e resolução. */
function prazosDo(c, falasDoChamado) {
  const ordem = [...falasDoChamado].sort((a, b) => a._ms - b._ms);
  const t0 = lerDataRelatorio(c.aberto) || (ordem.find((f) => f.de === 'deles')?._ms ? new Date(ordem.find((f) => f.de === 'deles')._ms) : null);
  const primeira = t0 ? ordem.find((f) => f.de === 'nossa' && f._ms >= t0.getTime()) : null;
  const msPrimeira = primeira ? primeira._ms - t0.getTime() : null;
  const limite = limiteSla(c.prioridade);
  let fim = null;
  if (c.status === 'resolvido') {
    const at = c.atualizado && c.fechado_em && String(c.atualizado).startsWith(c.fechado_em) ? c.atualizado : (c.fechado_em || c.atualizado);
    fim = lerDataRelatorio(at);
  }
  const msResolver = t0 && fim && fim >= t0 ? fim - t0 : null;
  let noPrazo;
  if (msPrimeira != null) noPrazo = msPrimeira <= limite * 36e5 ? 'sim' : 'não';
  else if (c.status === 'resolvido' || comDev(c)) noPrazo = '—';
  else noPrazo = t0 && Date.now() - t0.getTime() > limite * 36e5 ? 'não (sem resposta)' : 'aguardando';
  return { ...c, _t0: t0, msPrimeira, msResolver, limite, noPrazo, fora: chegouFora(t0) };
}

export function relatoriosAtendimento() {
  const chamados = L('chamados');

  return [
    { chave: 'conversas', setor: SETOR, nome: 'Todas as mensagens dos atendimentos', desc: 'Cada mensagem: canal, de quem, atendente e se foi enviada', arquivo: 'mensagens-atendimento',
      data: (r) => r._quando, pessoa: (r) => r.autor || r.responsavel_id, linhas: () => falasRicas(),
      colunas: [{ rotulo: 'Quando', valor: (f) => dataHora(f._quando) }, { rotulo: 'Atendimento', valor: 'codigo' }, { rotulo: 'Cliente', valor: 'cliente' },
        { rotulo: 'Canal', valor: 'canal' }, { rotulo: 'De quem', valor: (f) => DE_QUEM[f.de] || f.de }, { rotulo: 'Atendente', valor: (f) => (f.autor ? nomeColaborador(f.autor) : '') },
        { rotulo: 'Envio', valor: envioDe }, { rotulo: 'Mensagem', valor: (f) => f.texto || (f.anexos?.length ? `[${f.anexos.length} ${qtd(f.anexos.length, 'anexo', 'anexos')}]` : '') }],
      resumo: (ls) => [
        { rotulo: 'Mensagens', valor: ls.length, dica: `${new Set(ls.map((f) => f.chamado_id)).size} ${qtd(new Set(ls.map((f) => f.chamado_id)).size, 'atendimento', 'atendimentos')}` },
        { rotulo: 'Do cliente', valor: ls.filter((f) => f.de === 'deles').length, dica: 'recebidas' },
        { rotulo: 'Nossas', valor: ls.filter((f) => f.de === 'nossa').length, dica: `${ls.filter((f) => f.de === 'bot').length} do robô · ${ls.filter((f) => f.de === 'nota').length} notas` },
        { rotulo: 'Falharam', valor: ls.filter((f) => f.envio === 'falhou').length, dica: 'não chegaram ao cliente' },
      ],
      grafico: (ls) => barras('Mensagens por canal', contarPor(ls, (f) => f.canal)) },

    { chave: 'mensagens-por-dia', setor: SETOR, nome: 'Quantas mensagens por dia e canal', desc: 'Volume diário de mensagens, por canal', arquivo: 'mensagens-por-dia',
      data: (r) => r._quando, pessoa: (r) => r.autor || r.responsavel_id, base: () => falasRicas().filter((f) => f._ms),
      agregar: (fs) => {
        const m = new Map();
        fs.forEach((f) => {
          const d = new Date(f._ms);
          const k = soData(d);
          const o = m.get(k) || { dia: k, _ord: new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), whatsapp: 0, email: 0, outros: 0, total: 0, cliente: 0, nossas: 0 };
          if (f.canal === 'WhatsApp') o.whatsapp += 1; else if (f.canal === 'E-mail') o.email += 1; else o.outros += 1;
          o.total += 1;
          if (f.de === 'deles') o.cliente += 1; else if (f.de === 'nossa' || f.de === 'bot') o.nossas += 1;
          m.set(k, o);
        });
        return [...m.values()].sort((a, b) => b._ord - a._ord);
      },
      colunas: [{ rotulo: 'Dia', valor: 'dia' }, { rotulo: 'WhatsApp', valor: 'whatsapp' }, { rotulo: 'E-mail', valor: 'email' }, { rotulo: 'Outros canais', valor: 'outros' },
        { rotulo: 'Total', valor: 'total' }, { rotulo: 'Do cliente', valor: 'cliente' }, { rotulo: 'Enviadas por nós', valor: 'nossas' }],
      resumo: (ls) => {
        const total = ls.reduce((s, d) => s + d.total, 0);
        const pico = [...ls].sort((a, b) => b.total - a.total)[0];
        return [
          { rotulo: 'Mensagens', valor: total, dica: `em ${ls.length} ${qtd(ls.length, 'dia', 'dias')}` },
          { rotulo: 'Média por dia', valor: Math.round(total / Math.max(ls.length, 1)), dica: 'nos dias com conversa' },
          { rotulo: 'Dia mais cheio', valor: pico?.dia || '—', dica: pico ? `${pico.total} mensagens` : '' },
          { rotulo: 'Pelo WhatsApp', valor: pct(ls.reduce((s, d) => s + d.whatsapp, 0), total), dica: 'do total' },
        ];
      },
      grafico: (ls) => barras('Mensagens por dia', [...ls].sort((a, b) => a._ord - b._ord).slice(-14).map((d) => ({ rotulo: d.dia.slice(0, 5), valor: d.total })), 14) },

    { chave: 'sla', setor: SETOR, nome: 'Primeira resposta e tempo até resolver', desc: 'Prazo de resposta (SLA) de cada atendimento', arquivo: 'prazos-atendimento',
      data: (r) => r.aberto, pessoa: (r) => r.responsavel_id,
      linhas: () => {
        const fs = falasRicas();
        return chamados.map((c) => prazosDo(c, fs.filter((f) => f.chamado_id === c.id)));
      },
      colunas: [{ rotulo: 'Atendimento', valor: 'codigo' }, { rotulo: 'Cliente', valor: clienteDe }, { rotulo: 'Urgência', valor: (c) => prioridade(c.prioridade) },
        { rotulo: 'Atendente', valor: (c) => (c.responsavel_id ? nomeColaborador(c.responsavel_id) : 'Sem responsável') }, { rotulo: 'Aberto em', valor: (c) => dataHora(c._t0) },
        { rotulo: 'Fora do expediente', valor: 'fora' }, { rotulo: 'Primeira resposta', valor: (c) => duracaoLegivel(c.msPrimeira) },
        { rotulo: 'Prazo', valor: (c) => `${c.limite} h` }, { rotulo: 'No prazo', valor: 'noPrazo' },
        { rotulo: 'Até resolver', valor: (c) => duracaoLegivel(c.msResolver) }, { rotulo: 'Situação', valor: (c) => estadoDe(c.status).nome }],
      resumo: (ls) => {
        const comResp = ls.filter((c) => c.msPrimeira != null);
        const avaliados = ls.filter((c) => c.noPrazo === 'sim' || String(c.noPrazo).startsWith('não'));
        return [
          { rotulo: 'Primeira resposta', valor: duracaoLegivel(media(comResp.map((c) => c.msPrimeira))), dica: `média de ${comResp.length} ${qtd(comResp.length, 'atendimento', 'atendimentos')}` },
          { rotulo: 'Dentro do prazo', valor: pct(avaliados.filter((c) => c.noPrazo === 'sim').length, avaliados.length), dica: 'da primeira resposta' },
          { rotulo: 'Até resolver', valor: duracaoLegivel(media(ls.filter((c) => c.msResolver != null).map((c) => c.msResolver))), dica: 'média dos resolvidos' },
          { rotulo: 'Sem resposta', valor: ls.filter((c) => String(c.noPrazo).includes('sem resposta') || c.noPrazo === 'aguardando').length, dica: 'ainda esperando a gente' },
        ];
      },
      grafico: (ls) => {
        const m = {};
        ls.filter((c) => c.msPrimeira != null).forEach((c) => { const k = c.responsavel_id ? nomeColaborador(c.responsavel_id) : 'Sem responsável'; (m[k] = m[k] || []).push(c.msPrimeira / 60000); });
        return barras('Primeira resposta média por atendente (minutos)', Object.entries(m).map(([rotulo, v]) => ({ rotulo, valor: Math.round(media(v)) })).sort((a, b) => b.valor - a.valor));
      } },

    { chave: 'reabertos', setor: SETOR, nome: 'Atendimentos reabertos', desc: 'Quem reabriu, quando e o porquê', arquivo: 'atendimentos-reabertos',
      data: (r) => r.em, pessoa: (r) => idPorNome(r.quem),
      linhas: () => L('auditoria').filter((e) => e.acao === 'reabriu' && (e.colecao === 'chamados' || !e.colecao)).map((e) => {
        const c = chamados.find((x) => x.codigo && String(e.texto || '').includes(x.codigo)) || {};
        return { ...e, codigo: c.codigo || '—', cliente: clienteDe(c), assunto: c.assunto || '', agora: c.status ? estadoDe(c.status).nome : '' };
      }),
      colunas: [{ rotulo: 'Quando', valor: (e) => dataHora(e.em) }, { rotulo: 'Quem reabriu', valor: 'quem' }, { rotulo: 'Atendimento', valor: 'codigo' },
        { rotulo: 'Cliente', valor: 'cliente' }, { rotulo: 'Assunto', valor: 'assunto' }, { rotulo: 'Situação agora', valor: 'agora' }, { rotulo: 'O que aconteceu', valor: 'texto' }],
      resumo: (ls) => {
        const porCh = contarPor(ls, (e) => e.codigo);
        return [
          { rotulo: 'Reaberturas', valor: ls.length, dica: 'no período' },
          { rotulo: 'Atendimentos', valor: porCh.length, dica: 'diferentes' },
          { rotulo: 'Mais de uma vez', valor: porCh.filter((x) => x.valor > 1).length, dica: 'voltaram de novo' },
        ];
      } },

    { chave: 'notas-internas', setor: SETOR, nome: 'Notas internas dos atendimentos', desc: 'O que a equipe anotou (o cliente não vê)', arquivo: 'notas-internas',
      data: (r) => r._quando, pessoa: (r) => r.autor || r.responsavel_id, linhas: () => falasRicas().filter((f) => f.de === 'nota'),
      colunas: [{ rotulo: 'Quando', valor: (f) => dataHora(f._quando) }, { rotulo: 'Atendimento', valor: 'codigo' }, { rotulo: 'Cliente', valor: 'cliente' },
        { rotulo: 'Quem escreveu', valor: (f) => (f.autor ? nomeColaborador(f.autor) : 'Sistema') }, { rotulo: 'Nota', valor: 'texto' }],
      resumo: (ls) => [
        { rotulo: 'Notas', valor: ls.length, dica: `${new Set(ls.map((f) => f.chamado_id)).size} ${qtd(new Set(ls.map((f) => f.chamado_id)).size, 'atendimento', 'atendimentos')}` },
        { rotulo: 'Transferências', valor: ls.filter((f) => /transferido/i.test(f.texto || '')).length, dica: 'passou para outra pessoa' },
      ],
      grafico: (ls) => barras('Notas por pessoa', contarPor(ls, (f) => (f.autor ? nomeColaborador(f.autor) : 'Sistema'))) },

    { chave: 'respostas-automaticas', setor: SETOR, nome: 'Respostas automáticas (robô e fora do horário)', desc: 'O que o sistema respondeu sozinho', arquivo: 'respostas-automaticas',
      data: (r) => r._quando, pessoa: (r) => r.responsavel_id,
      linhas: () => {
        const h = horarioAtendimento();
        const optOut = (store.settings().suporte || {}).optOutMsg || OPT_OUT_PADRAO;
        const inicioAuto = String(h.autoResposta || '').slice(0, 40);
        return falasRicas().filter((f) => f.de === 'bot').map((f) => {
          const t = String(f.texto || '');
          const tipo = t.startsWith(optOut.slice(0, 40)) ? 'Confirmação de opt-out'
            : (inicioAuto && t.includes(inicioAuto)) || /registrado na fila e será respondido/.test(t) ? 'Fora do expediente' : 'Triagem do robô';
          return { ...f, tipo };
        });
      },
      colunas: [{ rotulo: 'Quando', valor: (f) => dataHora(f._quando) }, { rotulo: 'Atendimento', valor: 'codigo' }, { rotulo: 'Cliente', valor: 'cliente' },
        { rotulo: 'Canal', valor: 'canal' }, { rotulo: 'Tipo', valor: 'tipo' }, { rotulo: 'Envio', valor: envioDe }, { rotulo: 'Mensagem', valor: 'texto' }],
      resumo: (ls) => [
        { rotulo: 'Automáticas', valor: ls.length, dica: `${new Set(ls.map((f) => f.chamado_id)).size} ${qtd(new Set(ls.map((f) => f.chamado_id)).size, 'atendimento', 'atendimentos')}` },
        { rotulo: 'Fora do expediente', valor: ls.filter((f) => f.tipo === 'Fora do expediente').length, dica: 'avisos de horário' },
        { rotulo: 'Triagem do robô', valor: ls.filter((f) => f.tipo === 'Triagem do robô').length, dica: 'perguntas do menu' },
        { rotulo: 'Falharam', valor: ls.filter((f) => f.envio === 'falhou').length, dica: 'não chegaram' },
      ],
      grafico: (ls) => barras('Respostas automáticas por tipo', contarPor(ls, (f) => f.tipo)) },

    { chave: 'bloqueados', setor: SETOR, nome: 'Contatos bloqueados', desc: 'Números e e-mails que não chegam mais na fila', arquivo: 'contatos-bloqueados',
      data: (r) => r.quando, pessoa: (r) => idPorNome(r.quem),
      linhas: () => {
        const s = store.settings().suporte || {};
        const log = L('auditoria').filter((e) => e.categoria === 'seguranca' && e.acao === 'bloqueou');
        const quem = (alvos) => log.find((e) => alvos.filter(Boolean).some((a) => String(e.texto || '').includes(a)))?.quem || '';
        const dig = (x) => String(x || '').replace(/\D/g, '');
        return [
          ...(s.bloqueadosWa || []).map((b) => ({ id: `wa${b.numero}`, canal: 'WhatsApp', contato: b.numero, nome: b.nome || '', quando: b.quando, quem: quem([b.nome, b.numero]),
            atendimentos: chamados.filter((c) => c.canal === 'WhatsApp' && dig(c.telefone).slice(-8) === dig(b.numero).slice(-8)).length })),
          ...(s.bloqueadosEmail || []).map((b) => ({ id: `em${b.email}`, canal: 'E-mail', contato: b.email, nome: '', quando: b.quando, quem: quem([b.email]),
            atendimentos: chamados.filter((c) => String(c.email || '').toLowerCase() === b.email).length })),
        ];
      },
      colunas: [{ rotulo: 'Canal', valor: 'canal' }, { rotulo: 'Contato', valor: 'contato' }, { rotulo: 'Nome', valor: 'nome' }, { rotulo: 'Bloqueado em', valor: (b) => dataHora(b.quando) },
        { rotulo: 'Quem bloqueou', valor: 'quem' }, { rotulo: 'Atendimentos desse contato', valor: 'atendimentos' }],
      resumo: (ls) => [
        { rotulo: 'Bloqueados', valor: ls.length, dica: 'no período' },
        { rotulo: 'WhatsApp', valor: ls.filter((b) => b.canal === 'WhatsApp').length, dica: 'números' },
        { rotulo: 'E-mail', valor: ls.filter((b) => b.canal === 'E-mail').length, dica: 'remetentes' },
      ] },

    { chave: 'triagem-dev', setor: SETOR, nome: 'Chamados enviados ao desenvolvimento', desc: 'Da triagem à tarefa no quadro, e em que pé está', arquivo: 'chamados-para-desenvolvimento',
      data: (r) => r.enviado, pessoa: (r) => r.responsavel_id,
      linhas: () => {
        const log = L('auditoria').filter((e) => e.acao === 'triagem');
        return chamados.filter((c) => c.tarefa_id).map((c) => {
          const t = store.get('tarefas', c.tarefa_id);
          const ev = log.find((e) => c.codigo && String(e.texto || '').includes(c.codigo));
          return { ...c, tarefa: t, enviado: ev?.em || iso(t?.criada_em) || iso(c.aberto) };
        });
      },
      colunas: [{ rotulo: 'Atendimento', valor: 'codigo' }, { rotulo: 'Cliente', valor: clienteDe }, { rotulo: 'Tipo', valor: (c) => TIPOS_DEV.find((x) => x.value === c.tipo)?.label || '' },
        { rotulo: 'Tarefa', valor: (c) => c.tarefa?.codigo || '(apagada)' }, { rotulo: 'Etapa no quadro', valor: (c) => (c.tarefa ? store.get('colunas', c.tarefa.coluna_id)?.nome || c.tarefa.coluna_id : '') },
        { rotulo: 'Situação do atendimento', valor: (c) => estadoDe(c.status).nome }, { rotulo: 'Enviado em', valor: (c) => dataHora(c.enviado) },
        { rotulo: 'Concluída no dev', valor: (c) => c.tarefa?.concluida_em || '' }, { rotulo: 'Atendente', valor: (c) => nomeColaborador(c.responsavel_id) }],
      resumo: (ls) => [
        { rotulo: 'Enviados', valor: ls.length, dica: 'viraram tarefa' },
        { rotulo: 'No desenvolvimento', valor: ls.filter(comDev).length, dica: 'ainda com o dev' },
        { rotulo: 'Prontos para avisar', valor: ls.filter((c) => c.status === 'pronto').length, dica: 'falta falar com o cliente' },
        { rotulo: 'Resolvidos', valor: ls.filter((c) => c.status === 'resolvido').length, dica: 'fechados' },
      ],
      grafico: (ls) => barras('Enviados por tipo', contarPor(ls, (c) => TIPOS_DEV.find((x) => x.value === c.tipo)?.label || 'Sem tipo')) },

    { chave: 'por-categoria', setor: SETOR, nome: 'Atendimentos por categoria, sistema e urgência', desc: 'Onde estão os problemas (agrupado)', arquivo: 'atendimentos-agrupados',
      data: (r) => r.aberto, pessoa: (r) => r.responsavel_id, base: () => chamados,
      extra: { label: 'Agrupar por?', opcoes: () => GRUPOS.map((g) => ({ value: g.id, label: g.nome })) },
      agregar: (cs, { extra } = {}) => GRUPOS.filter((g) => !extra || g.id === extra).flatMap((g) => contarPor(cs, g.valor).map(({ rotulo }) => {
        const doGrupo = cs.filter((c) => (g.valor(c) || '—') === rotulo);
        const resolvidos = doGrupo.filter((c) => c.status === 'resolvido').length;
        return { grupo: g.nome, valor: rotulo, total: doGrupo.length, abertos: doGrupo.length - resolvidos, resolvidos, parte: pct(doGrupo.length, cs.length) };
      })),
      colunas: [{ rotulo: 'Agrupado por', valor: 'grupo' }, { rotulo: 'Qual', valor: 'valor' }, { rotulo: 'Total', valor: 'total' }, { rotulo: 'Em aberto', valor: 'abertos' },
        { rotulo: 'Resolvidos', valor: 'resolvidos' }, { rotulo: 'Do total', valor: 'parte' }],
      resumo: (ls) => {
        const g = ls[0]?.grupo;
        const doPrimeiro = ls.filter((r) => r.grupo === g);
        const total = doPrimeiro.reduce((s, r) => s + r.total, 0);
        return [
          { rotulo: 'Atendimentos', valor: total, dica: 'no período' },
          { rotulo: `Mais comum (${String(g || '').toLowerCase()})`, valor: doPrimeiro[0]?.valor || '—', dica: doPrimeiro[0] ? `${doPrimeiro[0].total} ${qtd(doPrimeiro[0].total, 'atendimento', 'atendimentos')}` : '' },
          { rotulo: 'Em aberto', valor: doPrimeiro.reduce((s, r) => s + r.abertos, 0), dica: 'ainda não resolvidos' },
        ];
      },
      grafico: (ls) => { const g = ls[0]?.grupo; return barrasDasLinhas(`Atendimentos por ${String(g || '').toLowerCase()}`, 'valor', 'total')(ls.filter((r) => r.grupo === g)); } },
  ];
}

const GRUPOS = [
  { id: 'categoria', nome: 'Categoria', valor: (c) => c.categoria || 'Sem categoria' },
  { id: 'sistema', nome: 'Sistema', valor: (c) => c.sistema || 'Sem sistema' },
  { id: 'prioridade', nome: 'Urgência', valor: (c) => prioridade(c.prioridade) },
  { id: 'departamento', nome: 'Departamento', valor: (c) => c.departamento || 'Sem departamento' },
  { id: 'canal', nome: 'Canal', valor: (c) => c.canal || 'Sem canal' },
  { id: 'situacao', nome: 'Situação', valor: (c) => estadoDe(c.status).nome },
];
