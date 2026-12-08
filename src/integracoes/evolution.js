/* =========================================================
   EVOLUTION API (WhatsApp) — cliente do navegador
   =========================================================
   Dois modos:

   PONTE (recomendado) — VITE_WABRIDGE_URL + VITE_WABRIDGE_TOKEN.
     O app fala com o wa-bridge (wa-bridge/server.js), que guarda
     a apikey, recebe tudo por webhook (nada se perde com o app
     fechado), sabe dos ticks (entregue/lida), tem a fila anti-ban
     com "digitando…" e o plantão.

   DIRETO (legado, só localhost) — VITE_EVOLUTION_URL/APIKEY/INSTANCE.
     O app fala direto com a Evolution e lê por polling. A apikey
     (chave MESTRA) fica no navegador. Sem ticks, sem plantão.
   ========================================================= */

import { doPc } from './host.js';
import { cabecalhoSessao, sseComSessao } from './sessaoPonte.js';
const URL = doPc(import.meta.env.VITE_EVOLUTION_URL || '');
const APIKEY = import.meta.env.VITE_EVOLUTION_APIKEY || '';
const INSTANCE = import.meta.env.VITE_EVOLUTION_INSTANCE || '';
const PONTE = doPc(import.meta.env.VITE_WABRIDGE_URL || '').replace(/\/$/, '');
const PONTE_TOKEN = import.meta.env.VITE_WABRIDGE_TOKEN || '';

export const modoPonte = Boolean(PONTE);
export const evolutionReady = modoPonte || Boolean(URL && APIKEY && INSTANCE);
export const evolutionInstancia = INSTANCE || (modoPonte ? 'da ponte' : '');

/* ---------- ponte ---------- */
async function ponte(metodo, rota, corpo, extra = {}) {
  const r = await fetch(`${PONTE}${rota}`, {
    method: metodo,
    headers: { 'x-bridge-token': PONTE_TOKEN, ...(await cabecalhoSessao()), ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
    ...extra,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.erro || `Ponte do WhatsApp recusou (${r.status})`);
  return j;
}
/** Chamada genérica à ponte (push, preferências…). Sem ponte: erro. */
export const chamarPonte = (metodo, rota, corpo) => (modoPonte ? ponte(metodo, rota, corpo) : Promise.reject(new Error('Sem a ponte do WhatsApp (VITE_WABRIDGE_URL).')));
let naPonte = 0;   // envios esperando a ponte responder
const pelaPonte = (fn) => { naPonte += 1; return fn().finally(() => { naPonte -= 1; }); };

/** Eventos guardados pela ponte depois do cursor (mensagens, ticks, conexão). */
export const buscarEventos = (desde, aPartirDe) => ponte('GET', `/mensagens?desde=${Number(desde) || 0}${aPartirDe ? `&aPartirDe=${Math.floor(aPartirDe)}` : ''}`);
/** "Tem coisa nova" em tempo real. Devolve a função que desliga. */
export function assinarEventos(aoNovo) {
  if (!modoPonte || typeof EventSource === 'undefined') return () => {};
  return sseComSessao(
    (sessao) => `${PONTE}/eventos?token=${encodeURIComponent(PONTE_TOKEN)}${sessao ? `&sessao=${encodeURIComponent(sessao)}` : ''}`,
    (e) => { try { aoNovo(JSON.parse(e.data)); } catch { /* ignora */ } },
  );
}
/** Estado completo da ponte (conexão, fila, webhook, versão, plantão). */
export async function estadoDaPonte() {
  try { return await ponte('GET', '/estado'); } catch { return { estado: 'semponte' }; }
}
/** Plantão: a ponte responde sozinha quando ninguém está com o app aberto. */
export const configurarPlantao = (plantao) => (modoPonte ? ponte('POST', '/config', { plantao }).catch(() => null) : Promise.resolve(null));

/** Avisa o WhatsApp que a equipe leu (tique azul para o cliente). */
export async function marcarLidas(itens) {
  const lista = (itens || []).filter((x) => x?.id && x?.remoteJid);
  if (!lista.length || !evolutionReady) return false;
  try {
    if (modoPonte) { await ponte('POST', '/ler', { itens: lista }); return true; }
    const r = await post('/chat/markMessageAsRead', { readMessages: lista.map((x) => ({ remoteJid: x.remoteJid, fromMe: false, id: x.id })) });
    return r.ok;
  } catch { return false; }
}

const cab = (json = true) => ({ apikey: APIKEY, ...(json ? { 'Content-Type': 'application/json' } : {}) });
const post = (rota, corpo, extra = {}) => fetch(`${URL}${rota}/${INSTANCE}`, { method: 'POST', headers: cab(), body: JSON.stringify(corpo), ...extra });

/* Número em dígitos com DDI. "+" ou "00" = internacional (respeita
   o DDI); até 11 dígitos sem DDI = Brasil (prefixa 55). */
export function toWaNumber(phone) {
  const raw = String(phone || '').trim();
  let n = raw.replace(/\D/g, '');
  if (!n) return '';
  if (raw.startsWith('+')) return n;
  if (raw.startsWith('00')) return n.slice(2);
  if (n.length <= 11) n = `55${n}`;
  return n;
}

/* JIDs candidatos: cobre o 9º dígito do Brasil (com e sem). */
export function waCandidates(phone) {
  const n = toWaNumber(phone);
  const set = new Set();
  if (n) set.add(n);
  if (n.startsWith('55') && n.length === 13) set.add(n.slice(0, 4) + n.slice(5));
  if (n.startsWith('55') && n.length === 12) set.add(`${n.slice(0, 4)}9${n.slice(4)}`);
  return [...set].map((x) => `${x}@s.whatsapp.net`);
}

/* Número canônico no WhatsApp (resolve o 9º dígito). Sem isso o
   envio pode ir para um JID que aceita (1 tique) e nunca entrega. */
const canon = new Map();
export async function resolveWaNumber(phone) {
  if (modoPonte) return String(phone).includes('@') ? String(phone) : toWaNumber(phone);   // a ponte resolve
  // JID completo (ex.: contato "@lid", sem número visível) vai como está.
  if (String(phone).includes('@')) return String(phone);
  const key = toWaNumber(phone);
  if (!evolutionReady) return key;
  if (canon.has(key)) return canon.get(key);
  const cands = waCandidates(phone).map((j) => j.replace('@s.whatsapp.net', ''));
  try {
    const r = await post('/chat/whatsappNumbers', { numbers: cands });
    if (r.ok) {
      const list = await r.json();
      const arr = Array.isArray(list) ? list : (list?.numbers || []);
      const hit = arr.find((x) => x && (x.exists || x.isInWhatsapp || x.jid));
      const num = String(hit?.jid || hit?.number || '').replace(/@.*/, '').replace(/\D/g, '');
      if (num) { canon.set(key, num); return num; }
    }
  } catch { /* usa como digitado */ }
  return key;
}

async function enviarAgora(phone, text, citar = null) {
  if (!evolutionReady) throw new Error('Evolution não configurada (.env.local)');
  const number = await resolveWaNumber(phone);
  const quoted = citar?.id ? { key: { id: citar.id, remoteJid: citar.remoteJid, fromMe: !!citar.fromMe }, message: { conversation: String(citar.texto || '') } } : undefined;
  const r = await post('/message/sendText', { number, text, ...(quoted ? { quoted } : {}) });
  if (!r.ok) throw new Error(`Falha ao enviar (${r.status})`);
  return r.json().catch(() => ({}));
}

/* ── Fila de envio anti-ban ──────────────────────────────────
   Espaçamento de 1,5–3 s e teto de 20 por minuto: rajada é o
   padrão que o WhatsApp usa para banir número em Baileys. */
const GAP_MIN = 1500;
const GAP_MAX = 3000;
const TETO_MIN = 20;
const fila = [];
const enviados = [];
let ocupado = false;
let ultimo = 0;

function drenar() {
  if (ocupado || !fila.length) return;
  ocupado = true;
  const agora = Date.now();
  while (enviados.length && agora - enviados[0] > 60000) enviados.shift();
  let espera = Math.max(0, ultimo + GAP_MIN + Math.random() * (GAP_MAX - GAP_MIN) - agora);
  if (enviados.length >= TETO_MIN) espera = Math.max(espera, enviados[0] + 61000 - agora);
  setTimeout(async () => {
    const job = fila.shift();
    try {
      const r = await job.fn();
      ultimo = Date.now();
      enviados.push(ultimo);
      job.res(r);
    } catch (e) { job.rej(e); }
    ocupado = false;
    drenar();
  }, espera);
}
const enfileirar = (fn) => new Promise((res, rej) => { fila.push({ fn, res, rej }); drenar(); });

/* `citar` (opcional) = { id, remoteJid, fromMe, texto }: sai como resposta. */
/* `idem` (opcional): chave do envio. A ponte devolve o resultado do
   primeiro envio com a mesma chave em vez de mandar de novo — o
   "reenviar" depois de um tempo esgotado não duplica a mensagem. */
export const sendText = (phone, text, citar = null, idem = '') => (modoPonte
  ? pelaPonte(() => ponte('POST', '/enviar/texto', { para: phone, texto: text, ...(citar ? { citar } : {}), ...(idem ? { idem } : {}) }))
  : enfileirar(() => enviarAgora(phone, text, citar)));

/** Edita uma mensagem nossa (o WhatsApp só aceita nos primeiros 15 min). */
export async function editarMensagem(phone, { id, remoteJid }, texto) {
  if (!evolutionReady) throw new Error('WhatsApp não configurado');
  if (modoPonte) return ponte('POST', '/editar', { para: phone, id, remoteJid, texto });
  const number = await resolveWaNumber(phone);
  const r = await post('/chat/updateMessage', { number, key: { id, remoteJid: remoteJid || `${number}@s.whatsapp.net`, fromMe: true }, text: texto });
  if (!r.ok) throw new Error(`O WhatsApp não aceitou a edição (${r.status})`);
  return r.json().catch(() => ({}));
}
export const sendQueueSize = () => (modoPonte ? naPonte : fila.length + (ocupado ? 1 : 0));

/* ── Foto de perfil ──────────────────────────────────────────
   Pedida em rajada, a consulta derruba a Evolution (timeout 408
   não tratado lá dentro). Por isso: UMA por vez, espaçadas, com
   timeout próprio e cache — inclusive do "não tem foto". O cache
   vai para o localStorage (a URL do WhatsApp vale por dias). */
const CHAVE_FOTOS = 'rbneo_fotos_wa2';   // v2: o cache antigo guardou falhas como "sem foto"
const VALIDADE_FOTO = 12 * 3600e3;
const VALIDADE_SEM_FOTO = 3 * 3600e3;
let fotos = {};
try { fotos = JSON.parse(localStorage.getItem(CHAVE_FOTOS) || '{}'); } catch { fotos = {}; }
const filaFoto = [];
const esperando = new Map();
let buscandoFoto = false;
const fotoValida = (f) => f && Date.now() - f.em < (f.url ? VALIDADE_FOTO : VALIDADE_SEM_FOTO);

async function processarFotos() {
  if (buscandoFoto) return;
  buscandoFoto = true;
  while (filaFoto.length) {
    const alvo = filaFoto.shift();
    let url = '';
    let falhou = false;
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 8000);
      if (modoPonte) {
        const j = await ponte('POST', '/foto', { numero: alvo }, { signal: ctrl.signal });
        clearTimeout(t);
        url = j?.url || '';
        falhou = !!j?.erro;
      } else {
        const r = await post('/chat/fetchProfilePictureUrl', { number: alvo }, { signal: ctrl.signal });
        clearTimeout(t);
        if (r.ok) { const j = await r.json(); url = j?.profilePictureUrl || j?.profilePicUrl || j?.url || ''; } else falhou = true;
      }
    } catch { url = ''; falhou = true; }
    // Falha não é "sem foto": não guarda, tenta de novo na próxima vez.
    if (!falhou) {
      fotos[alvo] = { url, em: Date.now() };
      try { localStorage.setItem(CHAVE_FOTOS, JSON.stringify(fotos)); } catch { /* segue em memória */ }
    }
    (esperando.get(alvo) || []).forEach((fn) => fn(url));
    esperando.delete(alvo);
    // Direto: espaçado (rajada derruba a Evolution). Na ponte quem espaça é ela.
    await new Promise((ok) => setTimeout(ok, modoPonte ? 120 : 700));
  }
  buscandoFoto = false;
}

/** URL da foto de perfil ("" = não tem ou é privada). Aceita número ou JID.
    `prioridade`: fura a fila (a conversa aberta não espera a lista inteira). */
export function fetchProfilePic(numeroOuJid, { prioridade = false } = {}) {
  if (!evolutionReady || !numeroOuJid) return Promise.resolve('');
  const alvo = String(numeroOuJid).includes('@') ? String(numeroOuJid) : toWaNumber(numeroOuJid);
  if (!alvo) return Promise.resolve('');
  if (fotoValida(fotos[alvo])) return Promise.resolve(fotos[alvo].url);
  return new Promise((resolve) => {
    if (!esperando.has(alvo)) { esperando.set(alvo, []); if (prioridade) filaFoto.unshift(alvo); else filaFoto.push(alvo); } else if (prioridade && filaFoto.includes(alvo)) { filaFoto.splice(filaFoto.indexOf(alvo), 1); filaFoto.unshift(alvo); }
    esperando.get(alvo).push(resolve);
    processarFotos();
  });
}
/** Leitura síncrona do cache (para o primeiro desenho, sem piscar). */
export const fotoEmCache = (numeroOuJid) => {
  const alvo = String(numeroOuJid || '').includes('@') ? String(numeroOuJid) : toWaNumber(numeroOuJid);
  return fotos[alvo]?.url || '';
};

/* Estado da instância:
   off · offline · noinstance · badkey · open · connecting · close */
export async function connectionState() {
  if (!evolutionReady) return 'off';
  if (modoPonte) return (await estadoDaPonte()).estado || 'unknown';
  try {
    const r = await fetch(`${URL}/instance/connectionState/${INSTANCE}`, { headers: cab(false) });
    if (r.status === 404) return 'noinstance';
    if (r.status === 401 || r.status === 403) return 'badkey';
    if (!r.ok) return 'offline';
    const j = await r.json();
    return j?.instance?.state || j?.state || 'unknown';
  } catch { return 'offline'; }
}

/* Cria a instância (quando a Evolution está no ar mas ela não existe). */
export async function createInstance() {
  if (!evolutionReady) throw new Error('Evolution não configurada (.env.local)');
  if (modoPonte) return connectInstance();
  const r = await fetch(`${URL}/instance/create`, {
    method: 'POST', headers: cab(),
    body: JSON.stringify({ instanceName: INSTANCE, integration: 'WHATSAPP-BAILEYS', qrcode: true }),
  });
  if (!r.ok) throw new Error(`Falha ao criar a instância (${r.status})`);
  return r.json().catch(() => ({}));
}

/* Inicia a conexão: devolve o QR (base64) e o código de pareamento. */
export async function connectInstance() {
  if (!evolutionReady) throw new Error('Evolution não configurada (.env.local)');
  if (modoPonte) return ponte('POST', '/conectar', {});
  let r = await fetch(`${URL}/instance/connect/${INSTANCE}`, { headers: cab(false) });
  if (r.status === 404) { await createInstance(); r = await fetch(`${URL}/instance/connect/${INSTANCE}`, { headers: cab(false) }); }
  if (!r.ok) throw new Error(`Falha ao iniciar conexão (${r.status})`);
  const j = await r.json().catch(() => ({}));
  return { base64: j?.base64 || j?.qrcode?.base64 || '', code: j?.pairingCode || j?.code || j?.qrcode?.code || '' };
}

export async function logoutInstance() {
  if (!evolutionReady) return false;
  if (modoPonte) return ponte('POST', '/desconectar', {}).then((j) => !!j.ok).catch(() => false);
  try {
    const r = await fetch(`${URL}/instance/logout/${INSTANCE}`, { method: 'DELETE', headers: cab(false) });
    return r.ok;
  } catch { return false; }
}

/* Mensagens recentes (entrada por polling no modo local). Com a
   Evolution fora, recua até 60 s entre tentativas. */
let falhas = 0;
let proxima = 0;
export const evolutionOffline = () => falhas >= 3;
export async function findMessages(remoteJid, limit = 60) {
  if (!evolutionReady) return [];
  if (falhas >= 3 && Date.now() < proxima) return [];
  try {
    const r = await post('/chat/findMessages', { where: remoteJid ? { key: { remoteJid } } : {}, limit, page: 1, offset: Math.max(limit, 50) });
    if (!r.ok) return [];
    const j = await r.json();
    const list = Array.isArray(j) ? j : (j?.messages?.records || j?.records || j?.messages || j?.data || []);
    if (!Array.isArray(list)) return [];
    falhas = 0;
    return list.slice().sort((a, b) => (Number(a?.messageTimestamp) || 0) - (Number(b?.messageTimestamp) || 0));
  } catch {
    falhas += 1;
    proxima = Date.now() + Math.min(60000, 5000 * falhas);
    return [];
  }
}

/* Texto e mídia de uma mensagem da Evolution (formatos v2). */
export function textoDaMensagem(x) {
  const m = x?.message || {};
  const i = m.ephemeralMessage?.message || m;
  return i.conversation ?? i.extendedTextMessage?.text ?? i.imageMessage?.caption ?? i.videoMessage?.caption ?? i.documentMessage?.caption ?? '';
}
export function midiaDaMensagem(x) {
  const m = x?.message || {};
  const i = m.ephemeralMessage?.message || m;
  if (i.imageMessage) return { tipo: 'imagem', mime: i.imageMessage.mimetype || 'image/jpeg' };
  if (i.audioMessage) return { tipo: 'áudio', mime: i.audioMessage.mimetype || 'audio/ogg' };
  if (i.videoMessage) return { tipo: 'vídeo', mime: i.videoMessage.mimetype || 'video/mp4' };
  if (i.documentMessage) return { tipo: 'documento', mime: i.documentMessage.mimetype || '', nome: i.documentMessage.fileName || 'documento' };
  if (i.stickerMessage) return { tipo: 'figurinha', mime: i.stickerMessage.mimetype || 'image/webp' };
  return null;
}

/* Mídia sob demanda (base64) — não incha o store. */
export async function fetchMediaBase64(key) {
  if (!evolutionReady) throw new Error('Evolution não configurada (.env.local)');
  if (modoPonte) return ponte('POST', '/midia', { key });
  const r = await post('/chat/getBase64FromMediaMessage', { message: { key }, convertToMp4: false });
  if (!r.ok) throw new Error(`Falha ao baixar mídia (${r.status})`);
  const j = await r.json();
  return { base64: j?.base64 || '', mimetype: j?.mimetype || j?.mimeType || '' };
}

/* Envia arquivo (imagem, vídeo, documento) pela mesma fila. */
export function sendMedia(phone, { mediatype, mimetype, fileName, caption = '', base64, idem = '' }) {
  if (modoPonte) return pelaPonte(() => ponte('POST', '/enviar/midia', { para: phone, mediatype, mimetype, fileName, caption, base64, ...(idem ? { idem } : {}) }));
  return enfileirar(async () => {
    const number = await resolveWaNumber(phone);
    const r = await post('/message/sendMedia', { number, mediatype, mimetype, fileName, caption, media: base64 });
    if (!r.ok) throw new Error(`Falha ao enviar arquivo (${r.status})`);
    return r.json().catch(() => ({}));
  });
}

export async function blockContact(phone, block = true) {
  if (!evolutionReady) return { ok: false, motivo: 'Evolution não configurada' };
  if (modoPonte) return ponte('POST', '/bloquear', { numero: phone, bloquear: block }).then((j) => ({ ok: !!j.ok, motivo: j.motivo })).catch((e) => ({ ok: false, motivo: e.message }));
  try {
    const number = await resolveWaNumber(phone);
    const r = await post('/chat/updateBlockStatus', { number, status: block ? 'block' : 'unblock' });
    return r.ok ? { ok: true } : { ok: false, motivo: `HTTP ${r.status}` };
  } catch (e) { return { ok: false, motivo: e?.message || String(e) }; }
}
