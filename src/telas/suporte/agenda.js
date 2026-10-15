import { store } from '../../dados/store.js';
import { hojeBR, horaAgora } from '../../dados/datas.js';
import { mailReady, enviarEmail, moverEmail } from '../../integracoes/sincronia.js';
import { sendEmail } from '../../integracoes/mailbridge.js';
import { souLider } from './lider.js';

/* =========================================================
   AGENDA DA CAIXA — e-mails agendados e adiados (soneca)
   =========================================================
   Original: email_scheduled + email_snooze, verificados a cada
   30 s. Aqui o laço roda enquanto a Caixa de e-mail está aberta
   e, com o PATCH em main.jsx, no app inteiro. Um ciclo por vez:
   o mesmo agendado nunca sai duas vezes.
   ========================================================= */

const TICK_MS = 30000;

/** Envio com Cc/Cco. Sem cópia, é o enviarEmail da sincronia; com cópia,
    vai direto ao bridge e guarda o mesmo registro em Enviados (até a
    sincronia aceitar cc/bcc — PATCH no relatório). */
export async function enviarComCopia({ para, cc, bcc, assunto, texto, anexos = [], emResposta = null, chamadoId = null }) {
  if (!cc && !bcc) return enviarEmail({ para, assunto, texto, anexos, emResposta, chamadoId });
  const base = { pasta: 'enviados', de: 'você', de_nome: 'Você', para, cc, bcc, assunto, corpo: texto, data: hojeBR(), hora: horaAgora(), em: Date.now(), lido: true, respondido: false, chamado_id: chamadoId };
  if (!mailReady) return store.insert('emails', base);
  const refs = emResposta ? [...(emResposta.referencias || []), emResposta.msg_id].filter(Boolean) : undefined;
  const r = await sendEmail({ to: para, cc: cc || undefined, bcc: bcc || undefined, subject: assunto, text: texto, inReplyTo: emResposta?.msg_id || undefined, references: refs, attachments: anexos.length ? anexos : undefined });
  if (emResposta?.id) store.update('emails', emResposta.id, { respondido: true, lido: true });
  return store.insert('emails', { ...base, origem: 'imap', msg_id: r?.messageId || undefined });
}

let emCurso = false;

/** Um ciclo: manda os agendados vencidos e devolve os adiados à entrada. */
export async function processarAgenda(onAviso) {
  if (emCurso || !souLider()) return;   // uma aba só: o agendado nunca sai em dobro
  emCurso = true;
  try {
    const agora = Date.now();
    for (const e of store.list('emails').filter((x) => x.pasta === 'agendados' && x.agendado_para <= agora && !x.agendado_falhou)) {
      try {
        await enviarComCopia({ para: e.para, cc: e.cc, bcc: e.bcc, assunto: e.assunto, texto: e.corpo, anexos: e.anexos_envio || [] });
        store.remove('emails', e.id);
        onAviso?.(`E-mail agendado enviado para ${e.para}.`);
      } catch (err) {
        store.update('emails', e.id, { agendado_falhou: true, erro: err.message });
        store.notificar({ titulo: `O e-mail agendado para ${e.para} não saiu`, detalhe: err.message, categoria: 'Suporte', prioridade: 'atencao', rota: `emails/${e.id}` });
      }
    }
    for (const e of store.list('emails').filter((x) => x.adiado_ate && x.adiado_ate <= agora)) {
      try {
        if (e.pasta !== 'entrada') await moverEmail(e, 'inbox');
        store.update('emails', e.id, { adiado_ate: null, lido: false });
        store.notificar({ titulo: `E-mail adiado voltou: ${e.assunto || e.de}`, detalhe: e.de_nome || e.de, categoria: 'Suporte', rota: `emails/${e.id}` });
      } catch { /* tenta de novo no próximo ciclo */ }
    }
  } finally {
    emCurso = false;
  }
}

let iniciada = false;
/** Laço global (PATCH: chamar em main.jsx junto de iniciarSincronia). */
export function iniciarAgendaEmail() {
  if (iniciada) return;
  iniciada = true;
  processarAgenda();
  setInterval(() => processarAgenda(), TICK_MS);
}
