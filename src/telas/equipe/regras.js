import { store, CURRENT_USER } from '../../dados/store.js';

/* =========================================================
   REGRAS DO DOMÍNIO PESSOAS (Equipe + Reuniões)
   =========================================================
   Portado do RainByte:
   • iCan(perm)  → pode(perm): papel do usuário logado, com '*'
     valendo tudo. Sem usuário vinculado, segue o comportamento
     do original (papel padrão ADMIN).
   • notifications.push(tipo) → avisar(evento, …): respeita
     Configurações → Notificações (canal "sino" e o interruptor
     do tipo de evento), como o original fazia.
   Se o coordenador levar `pode`/`avisar` para o store, basta
   trocar o import — a assinatura é a mesma.
   ========================================================= */

/** O usuário logado pode fazer isto? ('ausencia:aprovar', 'colaborador:desligar'…) */
/** Quais pessoas (colaborador_id) têm uma permissão — mesmo critério de pode(). */
export function colaboradoresCom(perm) {
  const usuarios = store.list('usuarios');
  return store.list('colaboradores').filter((c) => c.ativo !== false).filter((c) => {
    const u = usuarios.find((x) => x.colaborador_id === c.id);
    if (!u) return false;
    const papel = store.get('papeis', u.papel_id);
    const ps = papel?.permissoes || [];
    if ((u.permissoes_bloq || []).includes(perm)) return false;
    return ps.includes('*') || ps.includes(perm) || (u.permissoes_extra || []).includes(perm);
  }).map((c) => c.id);
}

export function pode(perm) {
  // Mesmo critério de Usuários e permissões (userCan do original):
  // papel '*' libera tudo; bloqueio individual vence; concessão individual soma.
  const lista = store.list('usuarios');
  const u = lista.find((x) => x.colaborador_id && x.colaborador_id === CURRENT_USER.colaborador_id)
    || lista.find((x) => x.nome === CURRENT_USER.nome);
  const papel = u ? store.get('papeis', u.papel_id)
    : store.list('papeis').find((p) => p.nome === CURRENT_USER.papel || p.codigo === CURRENT_USER.papel);
  if (!papel) return true;
  const ps = papel.permissoes || [];
  if (ps.includes('*')) return true;
  if ((u?.permissoes_bloq || []).includes(perm)) return false;
  if ((u?.permissoes_extra || []).includes(perm)) return true;
  return ps.includes(perm);
}

/** Mensagem padrão quando falta permissão (o original avisava o código da permissão). */
export const semPermissao = (perm) => `Seu papel não permite isto (${perm}). Peça a um administrador.`;

const EVENTO = { reuniao: 'evtReuniao', aprovacao: 'evtAprov', tarefa: 'evtTarefa' };

/** Notificação no sino, se Configurações → Notificações permitir. */
export function avisar(evento, aviso) {
  const cfg = store.settings().notificacoes || {};
  if (cfg.canalApp === false) return null;
  const chave = EVENTO[evento];
  if (chave && cfg[chave] === false) return null;
  return store.notificar(aviso);
}

/* ---------- horários ---------- */

/** "08:30" → 510; inválido → null. */
export function minutos(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 510 → "08:30" (dá a volta no dia). */
export function hhmm(min) {
  const v = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
}

/** 90 → "1h30". */
export function rotuloDuracao(min) {
  const v = Math.max(0, Math.round(Number(min) || 0));
  return `${Math.floor(v / 60)}h${String(v % 60).padStart(2, '0')}`;
}

/** Fim de uma reunião: o campo `fim`, ou início + duração (dados antigos). */
export const fimDe = (r) => r.fim || hhmm((minutos(r.hora) ?? 0) + (Number(r.duracao) || 60));
