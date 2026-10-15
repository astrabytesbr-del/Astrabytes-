import { useEffect, useMemo, useRef } from 'react';
import { store, useCollection, CURRENT_USER, nomeColaborador, concluida } from './store.js';
import { horaAgora } from './datas.js';
import { Capacitor } from '@capacitor/core';
import { avisarNoCelular } from '../integracoes/pushEnviar.js';

/* =========================================================
   CHAT DO TIME — comunicação interna
   =========================================================
   Portado do TeamChat do RainByte (coleção `chat_msgs`), agora
   com canais de projeto além de geral, departamentos e diretas.

     geral                 todo mundo
     dep:<Departamento>    quem tem esse departamento no cadastro
     prj:<id do projeto>   responsável + quem tem tarefa no projeto
     dm:<a>|<b>            conversa direta (ids em ordem)

   Os canais não são cadastrados: nascem do cadastro de pessoas,
   departamentos e projetos ativos — mudou lá, muda aqui.

   Lido/não lido é por pessoa (coleção `chat_visto`, um registro
   por colaborador com o instante em que viu cada canal), então
   acompanha a pessoa entre o computador e o celular.

   No modo local tudo fica neste navegador; com o Supabase
   ligado as mensagens chegam às outras sessões pelo Realtime.
   ========================================================= */

export const GERAL = 'geral';
export const dmId = (a, b) => `dm:${[a, b].sort().join('|')}`;
export const ehDm = (canal) => String(canal).startsWith('dm:');
export const outroDoDm = (canal, eu = CURRENT_USER.colaborador_id) => String(canal).slice(3).split('|').find((id) => id !== eu) || eu;
export const rotaDoCanal = (canal) => `chat/${encodeURIComponent(canal)}`;

const primeiro = (nome) => String(nome || '').split(' ')[0];
const sem = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** A mensagem cita alguém pelo primeiro nome (@Maria)? */
export function mencionaA(texto, colabId) {
  const nome = primeiro(nomeColaborador(colabId));
  if (!nome) return false;
  return new RegExp(`(^|\\s)@${sem(nome)}\\b`).test(sem(texto));
}

/** Todos os canais que existem agora, com membros. */
export function montarCanais({ colaboradores, projetos, tarefas, cadastros, msgs, eu = CURRENT_USER.colaborador_id }) {
  const ativos = colaboradores.filter((c) => c.ativo !== false);
  const canais = [{ id: GERAL, tipo: 'geral', nome: 'Geral', descricao: 'Avisos e conversa de todo mundo', membros: ativos.map((c) => c.id) }];

  const comMsg = new Set(msgs.map((m) => m.canal));
  const deps = new Set([
    ...cadastros.filter((c) => c.tipo === 'departamento').map((c) => c.nome),
    ...ativos.map((c) => c.dept).filter(Boolean),
  ]);
  [...deps].sort((a, b) => a.localeCompare(b)).forEach((dep) => {
    const membros = ativos.filter((c) => c.dept === dep).map((c) => c.id);
    const id = `dep:${dep}`;
    if (!membros.length && !comMsg.has(id)) return;
    canais.push({ id, tipo: 'dep', nome: dep, descricao: `Departamento · ${membros.length} pessoa${membros.length === 1 ? '' : 's'}`, membros });
  });

  projetos
    .filter((p) => p.status !== 'concluido' && p.status !== 'cancelado')
    .forEach((p) => {
      const daEquipe = tarefas.filter((t) => t.projeto_id === p.id && !concluida(t)).map((t) => t.responsavel_id);
      const membros = [...new Set([p.responsavel_id, ...daEquipe].filter(Boolean))];
      canais.push({ id: `prj:${p.id}`, tipo: 'prj', nome: p.nome, descricao: `Projeto ${p.codigo || ''} · ${membros.length} pessoa${membros.length === 1 ? '' : 's'}`.replace('  ', ' '), membros, projeto_id: p.id });
    });

  ativos.filter((c) => c.id !== eu).forEach((c) => {
    canais.push({ id: dmId(eu, c.id), tipo: 'dm', nome: c.nome, descricao: [c.cargo, c.dept].filter(Boolean).join(' · '), membros: [eu, c.id], colab: c });
  });
  return canais;
}

/** Instante (ms) em que você viu cada canal pela última vez. */
export function useVisto(eu = CURRENT_USER.colaborador_id) {
  const vistos = useCollection('chat_visto');
  return vistos.find((v) => v.id === eu)?.canais || {};
}

export function marcarVisto(canal, eu = CURRENT_USER.colaborador_id) {
  const reg = store.get('chat_visto', eu);
  const canais = { ...(reg?.canais || {}), [canal]: Date.now() };
  if (reg) store.update('chat_visto', eu, { canais });
  else store.insert('chat_visto', { id: eu, canais });
}

/** Canais + mensagens + não lidas (só conta onde você é membro). */
export function useChatDoTime() {
  const msgs = useCollection('chat_msgs');
  const colaboradores = useCollection('colaboradores');
  const projetos = useCollection('projetos');
  const tarefas = useCollection('tarefas');
  const cadastros = useCollection('cadastros');
  const visto = useVisto();
  const eu = CURRENT_USER.colaborador_id;

  return useMemo(() => {
    const canais = montarCanais({ colaboradores, projetos, tarefas, cadastros, msgs, eu });
    const porCanal = {};
    msgs.forEach((m) => {
      const r = porCanal[m.canal] || (porCanal[m.canal] = { ultima: null, total: 0, naoLidas: 0, mencoes: 0, texto: '' });
      r.total += 1;
      r.texto += ` ${m.texto || ''}`;
      if (!r.ultima || (m.em || 0) >= (r.ultima.em || 0)) r.ultima = m;
      if (m.autor !== eu && (m.em || 0) > (visto[m.canal] || 0)) {
        r.naoLidas += 1;
        if (mencionaA(m.texto, eu)) r.mencoes += 1;
      }
    });
    const meus = canais.filter((c) => c.membros.includes(eu));
    const naoLidas = meus.reduce((s, c) => s + (porCanal[c.id]?.naoLidas || 0), 0);
    return { canais, porCanal, msgs, visto, naoLidas, eu };
  }, [msgs, colaboradores, projetos, tarefas, cadastros, visto, eu]);
}

/** Total de não lidas para o cabeçalho e a barra do celular. */
export function useNaoLidasDoTime() {
  return useChatDoTime().naoLidas;
}

export function enviarNoTime(canal, texto, extra = {}) {
  const msg = store.insert('chat_msgs', {
    canal, autor: CURRENT_USER.colaborador_id, texto, em: Date.now(), hora: horaAgora(), ...extra,
  });
  marcarVisto(canal);
  // Celular de quem recebe: direta (a outra pessoa) e @menções.
  const eu = CURRENT_USER.colaborador_id;
  const para = new Set();
  if (ehDm(canal)) para.add(outroDoDm(canal, eu));
  store.list('colaboradores').filter((c) => c.id !== eu && mencionaA(texto, c.id)).forEach((c) => para.add(c.id));
  if (para.size) {
    const quem = primeiro(CURRENT_USER.nome);
    avisarNoCelular({ para: [...para], categoria: 'chat', titulo: ehDm(canal) ? quem : `${quem} mencionou você no chat`, corpo: texto, rota: rotaDoCanal(canal), tag: `chat:${canal}` });
  }
  return msg;
}

/* Aviso de mensagem nova dirigida a você (direta ou @menção),
   como no RainByte: um toast no app e, com a aba em segundo
   plano e permissão dada, a notificação do sistema. Não avisa
   o histórico que já existia ao abrir o app. */
export function useAvisosDoChat(onAviso, onIr) {
  const msgs = useCollection('chat_msgs');
  const visto = useRef(null);
  const eu = CURRENT_USER.colaborador_id;

  useEffect(() => {
    const maior = msgs.reduce((x, m) => Math.max(x, m.em || 0), 0);
    if (visto.current === null) { visto.current = maior; return; }
    const novas = msgs.filter((m) => (m.em || 0) > visto.current && m.autor !== eu);
    visto.current = Math.max(visto.current, maior);
    novas.forEach((m) => {
      const direta = ehDm(m.canal) && m.canal.slice(3).split('|').includes(eu);
      const citou = mencionaA(m.texto, eu);
      if (!direta && !citou) return;
      const abertaAgora = decodeURIComponent(window.location.hash) === `#/chat/${m.canal}` && document.hasFocus();
      if (abertaAgora) return;
      const quem = primeiro(nomeColaborador(m.autor));
      const titulo = direta ? `${quem} te mandou uma mensagem` : `${quem} mencionou você`;
      onAviso(`${titulo}: ${String(m.texto || '').slice(0, 80)}`);
      try {
        // No app do celular quem avisa com o app fechado é o push (a ponte).
        if (!Capacitor.isNativePlatform() && document.hidden && 'Notification' in window && Notification.permission === 'granted') {
          const n = new Notification(titulo, { body: String(m.texto || '').slice(0, 140), tag: `rbneo-chat-${m.canal}` });
          n.onclick = () => { window.focus(); onIr(rotaDoCanal(m.canal)); n.close(); };
        }
      } catch { /* navegador sem notificação */ }
    });
  }, [msgs, eu, onAviso, onIr]);
}
