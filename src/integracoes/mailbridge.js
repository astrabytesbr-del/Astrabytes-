/* =========================================================
   EMAIL-BRIDGE — cliente REST
   =========================================================
   Portado de RAINBYTE/src/api/mailbridge.js. O bridge
   (email-bridge/, porta 8025) fala IMAP/SMTP; a senha da caixa
   fica só no .env dele. O app consome REST + SSE.
   ========================================================= */

import { doPc } from './host.js';
import { cabecalhoSessao, sseComSessao } from './sessaoPonte.js';
const URL = doPc(import.meta.env.VITE_MAILBRIDGE_URL || '');
const TOKEN = import.meta.env.VITE_MAILBRIDGE_TOKEN || '';

export const mailReady = Boolean(URL);

async function req(path, opts = {}) {
  const r = await fetch(URL + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(TOKEN ? { 'x-bridge-token': TOKEN } : {}), ...(await cabecalhoSessao()), ...(opts.headers || {}) },
  });
  if (!r.ok) {
    let msg = `HTTP ${r.status}`;
    try { msg = (await r.json()).error || msg; } catch { /* corpo vazio */ }
    throw new Error(msg);
  }
  return r.json();
}

/* off · offline · open · imap-down (+ a conta, quando aberto) */
export async function mailState() {
  if (!mailReady) return { estado: 'off' };
  try {
    const j = await req('/health');
    return { estado: j?.imap ? 'open' : 'imap-down', conta: j?.user || '' };
  } catch { return { estado: 'offline' }; }
}

/* Pasta: INBOX (cache IDLE), "sent", "spam" ou um path do servidor. */
export async function fetchEmails(box = 'INBOX', days = 0) {
  if (!mailReady) return [];
  const p = [];
  if (box && box !== 'INBOX') p.push(`box=${encodeURIComponent(box)}`);
  if (days) p.push(`days=${days}`);
  const j = await req(`/messages${p.length ? `?${p.join('&')}` : ''}`);
  return Array.isArray(j?.messages) ? j.messages : [];
}

export async function listBoxes() {
  if (!mailReady) return [];
  try { const j = await req('/boxes'); return Array.isArray(j?.boxes) ? j.boxes : []; } catch { return []; }
}

/* SMTP mantendo o fio (In-Reply-To / References). */
export function sendEmail({ to, subject, text, inReplyTo, references, attachments, cc, bcc, html, auto }) {
  if (!mailReady) return Promise.reject(new Error('email-bridge não configurado (.env.local)'));
  return req('/send', { method: 'POST', body: JSON.stringify({ to, subject, text, inReplyTo, references, attachments, cc, bcc, html, auto }) });
}

export function flagEmail({ uid, box = 'INBOX', seen, flagged }) {
  if (!mailReady) return Promise.reject(new Error('email-bridge não configurado'));
  return req('/flag', { method: 'POST', body: JSON.stringify({ uid, box, seen, flagged }) });
}

/* to = archive · spam · trash · inbox */
export function moveEmail({ uid, box = 'INBOX', to }) {
  if (!mailReady) return Promise.reject(new Error('email-bridge não configurado'));
  return req('/move', { method: 'POST', body: JSON.stringify({ uid, box, to }) });
}

export async function downloadAttachment({ uid, box = 'INBOX', index = 0, filename = 'anexo' }) {
  if (!mailReady) throw new Error('email-bridge não configurado');
  const r = await fetch(`${URL}/attachment?box=${encodeURIComponent(box)}&uid=${encodeURIComponent(uid)}&index=${index}`, {
    headers: { ...(TOKEN ? { 'x-bridge-token': TOKEN } : {}), ...(await cabecalhoSessao()) },
  });
  if (!r.ok) throw new Error(`anexo → HTTP ${r.status}`);
  const href = window.URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => window.URL.revokeObjectURL(href), 5000);
}

export async function searchEmails({ q, scope = 'todas', box = 'INBOX' }) {
  if (!mailReady || !q) return [];
  try {
    const j = await req(`/search?q=${encodeURIComponent(q)}&scope=${scope}&box=${encodeURIComponent(box)}`);
    return Array.isArray(j?.messages) ? j.messages : [];
  } catch { return []; }
}

/* Push em tempo real (SSE). Devolve a função que cancela. */
export function subscribeEmails(onEvent) {
  if (!mailReady || typeof EventSource === 'undefined') return () => {};
  return sseComSessao(
    (sessao) => `${URL}/events?token=${encodeURIComponent(TOKEN)}${sessao ? `&sessao=${encodeURIComponent(sessao)}` : ''}`,
    (e) => { try { onEvent(JSON.parse(e.data)); } catch { onEvent({}); } },
  );
}
