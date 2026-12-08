// ════════════════════════════════════════════════════════════════
//  AstraBytes wa-bridge — a ponte entre o app e a Evolution API.
//
//  Por que existe:
//    1. A apikey da Evolution é a chave MESTRA (cria/apaga instância,
//       troca webhook). Ela fica só aqui; o navegador fala com a ponte
//       com um token que só sabe enviar/ler conversas.
//    2. Mensagem que chega com o app FECHADO não se perde: a Evolution
//       manda tudo por webhook para cá, a ponte guarda (data/estado.json)
//       e o app busca o que perdeu pelo cursor quando abre.
//    3. Ticks de verdade: o webhook MESSAGES_UPDATE diz quando a
//       mensagem foi entregue (2 tiques) e lida (azul).
//    4. Fila anti-ban com "digitando…" e plantão (uma resposta
//       automática quando ninguém está com o app aberto).
//
//  Sem dependências: só Node 20 (http + fetch).
//
//    GET  /estado                 conexão, fila, quem está online, versão
//    GET  /eventos?token=         SSE: "tem coisa nova" (seq)
//    GET  /mensagens?desde=&aPartirDe=   eventos depois do cursor
//    POST /enviar/texto           { para, texto }        → { id }
//    POST /enviar/midia           { para, mediatype, mimetype, fileName, caption, base64 }
//    POST /ler                    { itens: [{ remoteJid, id }] }
//    POST /foto                   { numero }             → { url }
//    POST /midia                  { key }                → { base64, mimetype }
//    POST /conectar  /desconectar /bloquear { numero, bloquear }
//    POST /config                 { plantao: { ativo, texto, horas, silenciar[] } }
//    POST /webhook/<WEBHOOK_SECRET>   (só a Evolution chama)
// ════════════════════════════════════════════════════════════════
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { criarPush } from './push.js';

const PONTE_VERSAO = '1.7';   // aparece em /estado e no app (Integrações): confirma que o container foi reconstruído
const env = process.env;
const EVO = String(env.EVOLUTION_URL || 'http://evolution:8080').replace(/\/$/, '');
const APIKEY = env.EVOLUTION_APIKEY || '';
const INST = env.EVOLUTION_INSTANCE || 'rainbyte';
const PORTA = Number(env.BRIDGE_PORT || 8090);
const TOKEN = env.BRIDGE_TOKEN || '';
const SEGREDO = env.WEBHOOK_SECRET || '';
const URL_PUBLICA = String(env.PUBLIC_WEBHOOK_URL || `http://wa-bridge:${PORTA}`).replace(/\/$/, '');
const ORIGENS = String(env.APP_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const PASTA = env.DATA_DIR || path.resolve('data');
const DIAS = Number(env.HISTORICO_DIAS || 30);
const MAX_EVENTOS = Number(env.MAX_EVENTOS || 20000);
const VARREDURA_MS = Number(env.VARREDURA_MS || 120000);
const GAP_MIN = Number(env.GAP_MIN_MS ?? 1000);
const GAP_MAX = Number(env.GAP_MAX_MS ?? 2000);
const TETO_MIN = Number(env.TETO_POR_MINUTO || 20);
const DIGITANDO = env.DIGITANDO !== 'false';
const ONLINE_GRACA_MS = Number(env.ONLINE_GRACA_MS || 60000);
// Sessão do AstraBytes (Supabase). Com EXIGIR_SESSAO=true o token fixo não
// basta: o token está no JavaScript do site, a sessão de quem entrou não.
const SUPA = String(env.SUPABASE_URL || '').replace(/\/$/, '');
const SUPA_ANON = env.SUPABASE_ANON_KEY || '';
const EXIGIR_SESSAO = env.EXIGIR_SESSAO === 'true';
// Alerta no celular quando o WhatsApp fica fora mais que isso.
const ALERTA_QUEDA_MS = Number(env.ALERTA_QUEDA_MS || 5 * 60000);

if (!APIKEY) { console.error('[wa-bridge] Configure EVOLUTION_APIKEY no .env (veja .env.example)'); process.exit(1); }
if (!TOKEN || !SEGREDO) console.warn('[wa-bridge] ⚠ BRIDGE_TOKEN ou WEBHOOK_SECRET vazio — use só em teste.');

const log = (...a) => console.log(new Date().toISOString(), '[wa-bridge]', ...a);
const resumo = (j) => String(j?.bruto ?? JSON.stringify(j ?? '')).replace(/\s+/g, ' ').slice(0, 200);

/* ───────────────────────── estado persistente ───────────────────────── */
const ARQ = path.join(PASTA, 'estado.json');
let E = { seq: 0, eventos: [], lid: {}, acks: {}, plantao: { ativo: false, texto: '', horas: 12, silenciar: [] }, respondidos: {}, ultimoTs: 0 };
try {
  fs.mkdirSync(PASTA, { recursive: true });
  if (fs.existsSync(ARQ)) E = { ...E, ...JSON.parse(fs.readFileSync(ARQ, 'utf8')) };
} catch (e) { log('não li o estado salvo, começando do zero:', e.message); }
const vistos = new Set(E.eventos.filter((x) => x.t === 'msg').map((x) => x.id));
let push = null;   // central de push (criada depois de salvar/log existirem)

let gravando = null;
function salvar() {
  clearTimeout(gravando);
  gravando = setTimeout(() => {
    try {
      const corte = Date.now() - DIAS * 864e5;
      E.eventos = E.eventos.filter((x) => (x.em || 0) >= corte).slice(-MAX_EVENTOS);
      // acks e "já respondido pelo plantão" cresciam para sempre.
      const ids = new Set(E.eventos.map((x) => x.id).filter(Boolean));
      for (const id of Object.keys(E.acks)) if (!ids.has(id)) delete E.acks[id];
      const semana = Date.now() - 7 * 864e5;
      for (const [n, em] of Object.entries(E.respondidos)) if (em < semana) delete E.respondidos[n];
      if (vistos.size > MAX_EVENTOS * 2) { vistos.clear(); E.eventos.forEach((x) => { if (x.t === 'msg') vistos.add(x.id); }); }
      const tmp = `${ARQ}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(E));
      fs.renameSync(tmp, ARQ);
    } catch (e) { log('falha ao gravar o estado:', e.message); }
  }, 800);
}

/* ───────────────────────── avisos para o app (SSE) ───────────────────────── */
const clientes = new Set();
let ultimoCliente = 0;
const appOnline = () => clientes.size > 0 || Date.now() - ultimoCliente < ONLINE_GRACA_MS;
function avisar() { clientes.forEach((r) => r.write(`data: ${JSON.stringify({ tipo: 'novo', seq: E.seq })}\n\n`)); }
function registrar(ev) { E.seq += 1; E.eventos.push({ seq: E.seq, em: Date.now(), ...ev }); salvar(); avisar(); return E.seq; }

/* ───────────────────────── Evolution ───────────────────────── */
async function evo(metodo, rota, corpo, { timeout = 20000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch(`${EVO}${rota}`, {
      method: metodo, signal: ctrl.signal,
      headers: { apikey: APIKEY, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const txt = await r.text();
    let json = null; try { json = txt ? JSON.parse(txt) : null; } catch { json = { bruto: txt }; }
    return { ok: r.ok, status: r.status, json };
  } catch (e) {
    // Rede: a mensagem crua ("fetch failed", "aborted") não diz nada a quem atende.
    log(`Evolution ${metodo} ${rota}: ${e.message}`);
    throw new Error(e.name === 'AbortError' ? 'A Evolution demorou demais para responder. Tente de novo em instantes.' : 'A Evolution (WhatsApp) não está respondendo no servidor. Verifique a VPS.');
  } finally { clearTimeout(t); }
}

/* ───────────────────────── números, LID ───────────────────────── */
const soDigitos = (s) => String(s || '').replace(/\D/g, '');
function paraNumero(fone) {
  const raw = String(fone || '').trim();
  let n = soDigitos(raw);
  if (!n) return '';
  if (raw.startsWith('+')) return n;
  if (raw.startsWith('00')) return n.slice(2);
  if (n.length <= 11) n = `55${n}`;
  return n;
}
function candidatos(fone) {
  const n = paraNumero(fone);
  const s = new Set(n ? [n] : []);
  if (n.startsWith('55') && n.length === 13) s.add(n.slice(0, 4) + n.slice(5));
  if (n.startsWith('55') && n.length === 12) s.add(`${n.slice(0, 4)}9${n.slice(4)}`);
  return [...s];
}
const canonico = new Map();
/** Destino real: resolve o 9º dígito; "@lid" vira o número quando a ponte já viu o par. */
async function destino(para) {
  const p = String(para || '');
  if (p.endsWith('@lid')) return E.lid[p] ? E.lid[p].replace(/@.*/, '') : p;
  if (p.endsWith('@s.whatsapp.net')) return p.replace(/@.*/, '');
  const chave = paraNumero(p);
  if (canonico.has(chave)) return canonico.get(chave);
  try {
    const r = await evo('POST', `/chat/whatsappNumbers/${INST}`, { numbers: candidatos(p) }, { timeout: 8000 });
    const lista = Array.isArray(r.json) ? r.json : (r.json?.numbers || []);
    const hit = lista.find((x) => x && (x.exists || x.isInWhatsapp));
    const num = soDigitos(String(hit?.jid || hit?.number || '').replace(/@.*/, ''));
    if (num) { canonico.set(chave, num); return num; }
  } catch { /* segue como digitado */ }
  return chave;
}
/** Guarda o par LID ↔ número sempre que a mensagem traz os dois. */
function aprenderLid(key = {}) {
  const jids = [key.remoteJid, key.remoteJidAlt, key.senderPn, key.participant, key.participantAlt, key.participantPn, key.senderLid].filter(Boolean).map(String);
  const lid = jids.find((j) => j.endsWith('@lid'));
  const pn = jids.find((j) => j.endsWith('@s.whatsapp.net'));
  if (lid && pn && E.lid[lid] !== pn) { E.lid[lid] = pn; salvar(); }
  return lid ? (pn || E.lid[lid] || '') : (pn || '');
}

/* ───────────────────────── entrada ───────────────────────── */
const NIVEL = { erro: 0, servidor: 1, entregue: 2, lida: 3, tocada: 4 };
function statusDe(s) {
  const v = typeof s === 'string' ? s.toUpperCase() : s;
  if (v === 'ERROR' || v === 0) return 'erro';
  if (v === 'SERVER_ACK' || v === 2) return 'servidor';
  if (v === 'DELIVERY_ACK' || v === 3) return 'entregue';
  if (v === 'READ' || v === 4) return 'lida';
  if (v === 'PLAYED' || v === 5) return 'tocada';
  return '';
}
function marcarAck(id, status) {
  if (!id || !status) return;
  const atual = E.acks[id];
  if (atual && status !== 'erro' && NIVEL[atual] >= NIVEL[status]) return;   // só avança
  E.acks[id] = status;
  registrar({ t: 'ack', id, status });
}

const ehGrupoOuLista = (jid) => /@g\.us$|@broadcast$|@newsletter$|^status@/.test(String(jid || ''));
function textoDe(raw) {
  const m = raw?.message || {};
  const i = m.ephemeralMessage?.message || m;
  return i.conversation ?? i.extendedTextMessage?.text ?? i.imageMessage?.caption ?? i.videoMessage?.caption ?? i.documentMessage?.caption ?? '';
}

let ultimoPlantao = { texto: '', em: 0 };
function ingerir(raw, { auto = false, origem = 'webhook' } = {}) {
  const key = raw?.key;
  // O eco (SEND_MESSAGE) da resposta do plantão pode chegar antes do envio voltar.
  if (key?.fromMe && ultimoPlantao.texto && textoDe(raw) === ultimoPlantao.texto && Date.now() - ultimoPlantao.em < 120000) { auto = true; origem = 'plantao'; }
  if (!key?.id || vistos.has(key.id)) {
    if (key?.id && raw.MessageUpdate?.length) raw.MessageUpdate.forEach((u) => marcarAck(key.id, statusDe(u.status)));
    return false;
  }
  if (ehGrupoOuLista(key.remoteJid)) return false;
  vistos.add(key.id);
  const pn = aprenderLid(key);
  const ts = Number(raw.messageTimestamp) || Math.floor(Date.now() / 1000);
  E.ultimoTs = Math.max(E.ultimoTs || 0, ts);
  // Só o que o app usa (nada de buffers de mídia gigantes).
  const leve = { key: { ...key, ...(pn && !String(key.remoteJid).endsWith('@s.whatsapp.net') ? { senderPn: pn } : {}) }, pushName: raw.pushName || '', message: enxugar(raw.message), messageTimestamp: ts };
  registrar({ t: 'msg', id: key.id, raw: leve, ...(auto ? { auto: true } : {}), origem: origem === 'plantao' ? 'plantao' : origem });
  if (raw.MessageUpdate?.length) raw.MessageUpdate.forEach((u) => marcarAck(key.id, statusDe(u.status)));
  const semConteudo = leve.message?.protocolMessage || leve.message?.reactionMessage || leve.message?.editedMessage;
  if (!key.fromMe && origem === 'webhook' && !semConteudo) plantao(leve, pn).catch((e) => log('plantão falhou:', e.message));
  // Push no celular: só mensagem nova de verdade (histórico/varredura não toca).
  if (push && !key.fromMe && origem === 'webhook' && !semConteudo && Date.now() - ts * 1000 < 10 * 60000) push.whatsapp(leve, pn);
  return true;
}
/** Tira thumbnails/base64 (o app pede a mídia sob demanda). */
function enxugar(m) {
  if (!m || typeof m !== 'object') return m;
  const copia = JSON.parse(JSON.stringify(m, (k, v) => (['jpegThumbnail', 'thumbnail', 'base64', 'mediaKey', 'fileEncSha256', 'fileSha256', 'messageContextInfo'].includes(k) ? undefined : v)));
  return copia;
}

const lista = (d) => (Array.isArray(d) ? d : d?.messages ? d.messages : d ? [d] : []);
function webhook(corpo) {
  const ev = String(corpo?.event || '').toLowerCase().replace(/_/g, '.');
  const d = corpo?.data;
  if (ev === 'messages.upsert' || ev === 'send.message') lista(d).forEach((m) => ingerir(m));
  else if (ev === 'messages.update') {
    lista(d).forEach((u) => marcarAck(u.keyId || u.key?.id || u.id, statusDe(u.status ?? u.update?.status)));
  } else if (ev === 'connection.update') {
    const st = d?.state || d?.connection;
    if (st) {
      registrar({ t: 'conexao', estado: st });
      if (st === 'open') configurarWebhook().catch(() => {});
    }
  }
}

/* Varredura de segurança: se algum webhook se perdeu (ponte reiniciando,
   rede), busca as últimas mensagens e completa o que faltar. */
async function varrer() {
  try {
    const r = await evo('POST', `/chat/findMessages/${INST}`, { where: {}, limit: 200, page: 1 }, { timeout: 15000 });
    if (!r.ok) return;
    const j = r.json;
    const msgs = Array.isArray(j) ? j : (j?.messages?.records || j?.records || j?.messages || []);
    const corte = Math.floor(Date.now() / 1000) - (E.seq ? 2 * 86400 : 3600);   // 1ª vez: só a última hora
    msgs.filter((m) => (Number(m.messageTimestamp) || 0) >= corte)
      .sort((a, b) => (Number(a.messageTimestamp) || 0) - (Number(b.messageTimestamp) || 0))
      .forEach((m) => ingerir(m, { origem: 'varredura' }));
  } catch (e) { log('varredura falhou:', e.message); }
}

/* ───────────────────────── plantão ───────────────────────── */
const PARECE_ROBO = /(assistente virtual|atendimento autom[aá]tico|mensagem autom[aá]tica|resposta autom[aá]tica|digite (o )?(n[uú]mero|1)|selecione uma op[cç][aã]o|n[aã]o responda|this is an automated|auto-?reply)/i;
const plantaoNaHora = [];
async function plantao(raw, pn) {
  const p = E.plantao || {};
  if (!p.ativo || appOnline()) return;
  const jid = String(raw.key.remoteJid || '');
  const numero = (pn || jid).replace(/@.*/, '');
  const quando = Number(raw.messageTimestamp) * 1000;
  if (Date.now() - quando > 10 * 60000) return;                    // histórico não dispara
  if ((p.silenciar || []).some((s) => candidatos(s).includes(numero))) return;   // opt-out / bloqueado
  if (PARECE_ROBO.test(textoDe(raw))) return;                         // não conversa com robô
  const ult = E.respondidos[numero] || 0;
  if (Date.now() - ult < (Number(p.horas) || 12) * 3600e3) return;    // uma vez por janela
  const agora = Date.now();
  while (plantaoNaHora.length && agora - plantaoNaHora[0] > 3600e3) plantaoNaHora.shift();
  if (plantaoNaHora.length >= 30) return;                             // teto geral por hora
  plantaoNaHora.push(agora);
  E.respondidos[numero] = agora;
  salvar();
  const texto = p.texto || 'Olá! Recebemos sua mensagem. Nossa equipe não está online agora, mas vamos responder assim que possível.';
  ultimoPlantao = { texto, em: Date.now() };
  const r = await enviarTexto(pn ? numero : jid, texto);
  log(`plantão respondeu ${numero}`);
  // O webhook SEND_MESSAGE também traz essa mensagem; marcada aqui como automática.
  const id = r?.key?.id;
  if (id && !vistos.has(id)) {
    vistos.add(id);
    registrar({ t: 'msg', id, auto: true, origem: 'plantao', raw: { key: { id, remoteJid: jid, fromMe: true, ...(pn ? { senderPn: pn } : {}) }, message: { conversation: texto }, messageTimestamp: Math.floor(Date.now() / 1000) } });
  } else if (id) {
    const ev = E.eventos.find((x) => x.t === 'msg' && x.id === id);
    if (ev) { ev.auto = true; ev.origem = 'plantao'; salvar(); }
  }
}

/* ───────────────────────── saída: fila anti-ban ───────────────────────── */
const fila = [];
const feitos = [];
let ocupado = false;
let ultimo = 0;
function drenar() {
  if (ocupado || !fila.length) return;
  ocupado = true;
  const agora = Date.now();
  while (feitos.length && agora - feitos[0] > 60000) feitos.shift();
  let espera = Math.max(0, ultimo + GAP_MIN + Math.random() * (GAP_MAX - GAP_MIN) - agora);
  if (feitos.length >= TETO_MIN) espera = Math.max(espera, feitos[0] + 61000 - agora);
  setTimeout(async () => {
    const job = fila.shift();
    try { job.ok(await job.fn()); } catch (e) { job.erro(e); }
    ultimo = Date.now();
    feitos.push(ultimo);
    ocupado = false;
    drenar();
  }, espera);
}
const enfileirar = (fn) => new Promise((ok, erro) => { fila.push({ fn, ok, erro }); drenar(); });

/* "Digitando…" proporcional ao texto (a Evolution mostra a presença
   durante o delay). Gente digita; rajada sem presença é cara de robô. */
const tempoDigitando = (t) => (DIGITANDO ? Math.min(3500, Math.max(900, 400 + String(t || '').length * 25)) : 0);

/* Mensagem original para citar. O WhatsApp só liga a resposta à
   mensagem quando a chave bate EXATAMENTE (remoteJid, participant, LID…):
   por isso pega o registro que a própria Evolution guardou; se não
   achar, o que a ponte recebeu; por último, o que o app mandou. */
async function mensagemParaCitar(citar) {
  try {
    const r = await evo('POST', `/chat/findMessages/${INST}`, { where: { key: { id: citar.id } }, limit: 1, page: 1 }, { timeout: 8000 });
    const j = r.json;
    const lista = Array.isArray(j) ? j : (j?.messages?.records || j?.records || j?.messages || []);
    const rec = lista.find((m) => m?.key?.id === citar.id);
    if (rec?.message) return { quoted: { key: rec.key, message: rec.message }, fonte: 'evolution' };
  } catch { /* segue */ }
  const ev = E.eventos.find((x) => x.t === 'msg' && x.id === citar.id);
  if (ev?.raw?.message) {
    const { senderPn, ...key } = ev.raw.key;   // senderPn é anotação da ponte, não da chave
    return { quoted: { key, message: ev.raw.message }, fonte: 'ponte' };
  }
  return { quoted: { key: { id: citar.id, remoteJid: citar.remoteJid, fromMe: !!citar.fromMe }, message: { conversation: String(citar.texto || '') } }, fonte: 'app' };
}

/* `citar` = { id, remoteJid, fromMe, texto }: sai como resposta a essa mensagem. */
async function enviarTexto(para, texto, citar = null) {
  const cit = citar?.id ? await mensagemParaCitar(citar) : null;
  if (cit) log(`resposta citando ${citar.id} (chave da ${cit.fonte})`);
  return enfileirar(async () => {
    const number = await destino(para);
    const quoted = cit?.quoted;
    const r = await evo('POST', `/message/sendText/${INST}`, { number, text: texto, delay: tempoDigitando(texto), linkPreview: true, ...(quoted ? { quoted } : {}) }, { timeout: 30000 });
    if (!r.ok) { log(`envio recusado ${r.status}: ${resumo(r.json)}`); throw new Error(erroDoEnvio(r.status, r.json)); }
    const id = r.json?.key?.id;
    if (id) marcarAck(id, statusDe(r.json?.status) || 'servidor');
    return r.json;
  });
}

/* ───────────────────────── foto (uma por vez, com cache) ───────────────────────── */
const fotos = new Map();
let filaFoto = Promise.resolve();
/* Devolve { url, erro }. Falha (Evolution fora, timeout) NÃO vira "sem
   foto" no cache — senão uma queda deixava todo mundo sem foto por horas. */
function foto(numero) {
  const chave = String(numero).includes('@') ? String(numero) : paraNumero(numero);
  const c = fotos.get(chave);
  if (c && Date.now() - c.em < (c.url ? 12 : 3) * 3600e3) return Promise.resolve({ url: c.url, erro: false });
  const tarefa = filaFoto.then(async () => {
    // "@lid" pede a foto pelo número real quando a ponte já conhece o par.
    const alvo = chave.endsWith('@lid') ? (E.lid[chave] || chave) : chave.includes('@') ? chave : await destino(chave);
    try {
      const r = await evo('POST', `/chat/fetchProfilePictureUrl/${INST}`, { number: alvo }, { timeout: 8000 });
      if (!r.ok) return { url: '', erro: true };
      const url = r.json?.profilePictureUrl || r.json?.profilePicUrl || r.json?.url || '';
      fotos.set(chave, { url, em: Date.now() });
      return { url, erro: false };
    } catch { return { url: '', erro: true }; } finally { await new Promise((ok) => setTimeout(ok, 400)); }
  });
  filaFoto = tarefa.catch(() => {});
  return tarefa;
}

/* ───────────────────────── webhook na instância ───────────────────────── */
const EVENTOS_WEBHOOK = ['MESSAGES_UPSERT', 'MESSAGES_UPDATE', 'SEND_MESSAGE', 'CONNECTION_UPDATE'];
let webhookOk = false;
async function configurarWebhook() {
  const url = `${URL_PUBLICA}/webhook/${SEGREDO}`;
  let r = await evo('POST', `/webhook/set/${INST}`, { webhook: { enabled: true, url, byEvents: false, base64: false, events: EVENTOS_WEBHOOK } });
  if (!r.ok && r.status === 400) r = await evo('POST', `/webhook/set/${INST}`, { enabled: true, url, webhookByEvents: false, webhookBase64: false, events: EVENTOS_WEBHOOK });
  webhookOk = r.ok;
  if (r.ok) log('webhook da instância apontado para a ponte');
  else log(`não consegui configurar o webhook (${r.status}: ${resumo(r.json)}) — tento de novo em 30 s`);
  return r.ok;
}

let versaoEvo = '';
async function estadoConexao() {
  try {
    const r = await evo('GET', `/instance/connectionState/${INST}`, null, { timeout: 6000 });
    if (r.status === 404) return 'noinstance';
    if (r.status === 401 || r.status === 403) return 'badkey';
    if (!r.ok) { log(`estado da instância: ${r.status} ${resumo(r.json)}`); return 'offline'; }
    return r.json?.instance?.state || r.json?.state || 'unknown';
  } catch { return 'offline'; }
}

/* ───────────────────────── sessão ───────────────────────── */
const sessoes = new Map();   // jwt → { ok, ate }
async function sessaoValida(jwt) {
  if (!jwt || !SUPA || !SUPA_ANON) return false;
  const c = sessoes.get(jwt);
  if (c && c.ate > Date.now()) return c.ok;
  let ok = false;
  try {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 6000);
    const r = await fetch(`${SUPA}/auth/v1/user`, { headers: { apikey: SUPA_ANON, Authorization: `Bearer ${jwt}` }, signal: ctrl.signal });
    clearTimeout(t); ok = r.ok;
  } catch { ok = false; }
  sessoes.set(jwt, { ok, ate: Date.now() + (ok ? 5 * 60000 : 30000) });
  if (sessoes.size > 500) for (const [k, v] of sessoes) if (v.ate < Date.now()) sessoes.delete(k);
  return ok;
}

/* ───────────────────────── saúde e alerta de queda ─────────────────────────
   /saude era "ok" mesmo com o WhatsApp desconectado — foi assim que os
   canais ficaram parados por semanas sem ninguém saber. Agora a saúde diz
   o estado real (para monitor externo) e a ponte avisa no celular quando
   o WhatsApp fica fora mais de ALERTA_QUEDA_MS, e de novo quando volta. */
let saude = { estado: 'unknown', em: 0 };
let caiuEm = 0;
let alertou = false;
async function vigiar() {
  const st = await estadoConexao();
  saude = { estado: st, em: Date.now() };
  if (st === 'open') {
    if (alertou && push) push.enviar({ categoria: 'sistema', titulo: 'WhatsApp de volta', corpo: 'A conexão do WhatsApp voltou. As mensagens voltam a entrar.', tag: 'wa-queda', rota: 'cfg-integracoes' }).catch(() => {});
    caiuEm = 0; alertou = false;
    return;
  }
  if (!caiuEm) caiuEm = Date.now();
  if (!alertou && Date.now() - caiuEm >= ALERTA_QUEDA_MS && push) {
    alertou = true;
    const motivo = { close: 'desconectou (precisa ler o QR de novo)', connecting: 'está esperando a leitura do QR', offline: 'não responde (Evolution fora do ar)', noinstance: 'não tem instância criada', badkey: 'recusou a chave da ponte' }[st] || `está em "${st}"`;
    log(`ALERTA: WhatsApp ${motivo} há ${Math.round((Date.now() - caiuEm) / 60000)} min`);
    push.enviar({ categoria: 'sistema', titulo: 'WhatsApp fora do ar', corpo: `O WhatsApp ${motivo}. Mensagens novas não estão chegando. Abra Configurações → Integrações.`, tag: 'wa-queda', rota: 'cfg-integracoes' }).catch(() => {});
  }
}

/* Envio com a mesma chave (`idem`) devolve o resultado do primeiro, em
   vez de mandar de novo: o "reenviar" depois de um tempo esgotado não
   duplica a mensagem no WhatsApp do cliente. */
const idem = new Map();   // chave → { promessa, ate }
function umaVez(chave, fn) {
  if (!chave) return fn();
  const k = String(chave).slice(0, 120);
  const agora = Date.now();
  for (const [c, v] of idem) if (v.ate < agora) idem.delete(c);
  const hit = idem.get(k);
  if (hit) return hit.promessa;
  const promessa = fn().catch((e) => { idem.delete(k); throw e; });   // falhou: pode tentar de novo
  idem.set(k, { promessa, ate: agora + 30 * 60000 });
  return promessa;
}

/* Mensagem de erro para o atendente (o detalhe técnico fica no log). */
function erroDoEnvio(status, json) {
  if (json?.response?.message?.[0]?.exists === false) return 'Esse número não tem WhatsApp.';
  if (saude.estado && saude.estado !== 'open' && saude.estado !== 'unknown') return 'O WhatsApp está desconectado. Leia o QR em Configurações → Integrações e tente de novo.';
  if (status === 401 || status === 403) return 'A Evolution recusou a chave da ponte. Confira EVOLUTION_APIKEY no servidor.';
  if (status === 404) return 'A instância do WhatsApp não existe na Evolution. Conecte de novo em Integrações.';
  if (status >= 500) return 'A Evolution teve um erro interno. Tente de novo em instantes.';
  return `O WhatsApp recusou o envio (${status}).`;
}

/* ───────────────────────── HTTP ───────────────────────── */
function corsDe(req) {
  const o = req.headers.origin;
  if (!o) return {};
  // localhost do PC e o app do celular (Capacitor: https://localhost no Android, capacitor://localhost no iPhone).
  const local = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(o) || /^(capacitor|ionic):\/\/localhost$/.test(o);
  // local é sempre aceito (dev e celular); APP_ORIGINS soma o painel publicado.
  if (local || ORIGENS.includes('*') || ORIGENS.includes(o)) {
    return { 'Access-Control-Allow-Origin': o, Vary: 'Origin', 'Access-Control-Allow-Headers': 'content-type, x-bridge-token, authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
  }
  return null;
}
function lerCorpo(req, limite = 30 * 1024 * 1024) {
  return new Promise((ok, erro) => {
    let t = 0; const partes = [];
    req.on('data', (c) => { t += c.length; if (t > limite) { erro(new Error('corpo grande demais')); req.destroy(); } else partes.push(c); });
    req.on('end', () => { try { ok(partes.length ? JSON.parse(Buffer.concat(partes).toString('utf8')) : {}); } catch { ok({}); } });
    req.on('error', erro);
  });
}

const servidor = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const cors = corsDe(req);
  const j = (o, s = 200) => { res.writeHead(s, { 'Content-Type': 'application/json', ...(cors || {}) }); res.end(JSON.stringify(o)); };
  try {
    // Webhook: só a Evolution (segredo no caminho). Sem CORS, sem token.
    if (req.method === 'POST' && u.pathname.startsWith('/webhook/')) {
      if (SEGREDO && u.pathname !== `/webhook/${SEGREDO}`) return j({ erro: 'segredo' }, 403);
      webhook(await lerCorpo(req));
      return j({ ok: true });
    }
    if (cors === null) return j({ erro: 'origem não autorizada' }, 403);
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    if (u.pathname === '/saude') {
      if (Date.now() - saude.em > 30000) await vigiar().catch(() => {});
      const ok = saude.estado === 'open';
      return j({ ok, whatsapp: saude.estado, webhook: webhookOk, ponte: PONTE_VERSAO }, ok ? 200 : 503);
    }

    const tok = req.headers['x-bridge-token'] || u.searchParams.get('token') || '';
    if (TOKEN && tok !== TOKEN) return j({ erro: 'token' }, 401);
    if (EXIGIR_SESSAO) {
      const jwt = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '') || u.searchParams.get('sessao') || '';
      if (!(await sessaoValida(jwt))) return j({ erro: 'Sessão do AstraBytes ausente ou vencida. Entre de novo no app.' }, 401);
    }

    if (req.method === 'GET' && u.pathname === '/eventos') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', ...cors });
      res.write(`retry: 3000\ndata: ${JSON.stringify({ tipo: 'oi', seq: E.seq })}\n\n`);
      clientes.add(res);
      const vivo = setInterval(() => res.write(': vivo\n\n'), 25000);
      req.on('close', () => { clearInterval(vivo); clientes.delete(res); ultimoCliente = Date.now(); });
      return undefined;
    }
    if (req.method === 'GET' && u.pathname === '/estado') {
      return j({ estado: await estadoConexao(), fila: fila.length + (ocupado ? 1 : 0), online: clientes.size, webhook: webhookOk, versao: versaoEvo, ponte: PONTE_VERSAO, seq: E.seq, plantao: E.plantao, push: push?.estado() });
    }
    if (req.method === 'GET' && u.pathname === '/mensagens') {
      let desde = Number(u.searchParams.get('desde') || 0);
      // Cursor do app à frente da ponte = a ponte perdeu o estado: recomeça.
      const reiniciou = desde > E.seq;
      if (reiniciou) desde = 0;
      const aPartirDe = Number(u.searchParams.get('aPartirDe') || 0) * 1000;
      const cru = E.eventos.filter((x) => x.seq > desde).slice(0, 500);
      const lote = cru.filter((x) => !aPartirDe || x.t !== 'msg' || ((Number(x.raw?.messageTimestamp) * 1000) || x.em) >= aPartirDe);
      return j({ eventos: lote, ultimo: cru.length ? cru[cru.length - 1].seq : Math.max(desde, E.seq), seq: E.seq, mais: cru.length === 500, reiniciou });
    }
    if (req.method !== 'POST') return j({ erro: 'rota' }, 404);
    const b = await lerCorpo(req);

    if (u.pathname === '/enviar/texto') {
      if (!b.para || !String(b.texto || '').trim()) return j({ erro: 'para e texto' }, 400);
      const r = await umaVez(b.idem && `t:${b.idem}`, () => enviarTexto(b.para, String(b.texto), b.citar || null));
      return j({ id: r?.key?.id || null, key: r?.key || null });
    }
    if (u.pathname === '/enviar/midia') {
      const r = await umaVez(b.idem && `m:${b.idem}`, () => enfileirar(async () => {
        const number = await destino(b.para);
        const x = await evo('POST', `/message/sendMedia/${INST}`, { number, mediatype: b.mediatype, mimetype: b.mimetype, fileName: b.fileName, caption: b.caption || '', media: b.base64 }, { timeout: 60000 });
        if (!x.ok) { log(`arquivo recusado ${x.status}: ${resumo(x.json)}`); throw new Error(x.status === 413 ? 'O arquivo é grande demais para o WhatsApp.' : erroDoEnvio(x.status, x.json)); }
        if (x.json?.key?.id) marcarAck(x.json.key.id, 'servidor');
        return x.json;
      }));
      return j({ id: r?.key?.id || null, key: r?.key || null });
    }
    if (u.pathname.startsWith('/push/')) {
      const tratou = await push.rota(u.pathname, b, (o, s) => { j(o, s); return true; });
      if (tratou) return undefined;
    }
    if (u.pathname === '/editar') {
      // O WhatsApp só deixa editar a própria mensagem nos primeiros 15 min.
      if (!b.id || !String(b.texto || '').trim()) return j({ erro: 'id e texto' }, 400);
      const number = await destino(b.para);
      const r = await evo('POST', `/chat/updateMessage/${INST}`, { number, key: { id: b.id, remoteJid: b.remoteJid || `${number}@s.whatsapp.net`, fromMe: true }, text: String(b.texto) });
      if (!r.ok) return j({ erro: `O WhatsApp não aceitou a edição (${r.status}: ${resumo(r.json)})` }, 502);
      return j({ ok: true });
    }
    if (u.pathname === '/ler') {
      const itens = (b.itens || []).filter((x) => x?.id && x?.remoteJid).map((x) => ({ remoteJid: x.remoteJid, fromMe: false, id: x.id }));
      if (!itens.length) return j({ ok: true, lidas: 0 });
      const r = await evo('POST', `/chat/markMessageAsRead/${INST}`, { readMessages: itens });
      return j({ ok: r.ok, lidas: itens.length });
    }
    if (u.pathname === '/foto') return j(await foto(b.numero));
    if (u.pathname === '/midia') {
      const r = await evo('POST', `/chat/getBase64FromMediaMessage/${INST}`, { message: { key: b.key }, convertToMp4: false }, { timeout: 60000 });
      if (!r.ok) return j({ erro: `Falha ao baixar mídia (${r.status})` }, 502);
      return j({ base64: r.json?.base64 || '', mimetype: r.json?.mimetype || r.json?.mimeType || '' });
    }
    if (u.pathname === '/conectar') {
      let r = await evo('GET', `/instance/connect/${INST}`);
      if (r.status === 404) {
        await evo('POST', '/instance/create', { instanceName: INST, integration: 'WHATSAPP-BAILEYS', qrcode: true });
        r = await evo('GET', `/instance/connect/${INST}`);
      }
      if (!r.ok) return j({ erro: `Falha ao iniciar conexão (${r.status})` }, 502);
      configurarWebhook().catch(() => {});
      return j({ base64: r.json?.base64 || r.json?.qrcode?.base64 || '', code: r.json?.pairingCode || r.json?.code || r.json?.qrcode?.code || '' });
    }
    if (u.pathname === '/desconectar') { const r = await evo('DELETE', `/instance/logout/${INST}`); return j({ ok: r.ok }); }
    if (u.pathname === '/bloquear') {
      const r = await evo('POST', `/chat/updateBlockStatus/${INST}`, { number: await destino(b.numero), status: b.bloquear === false ? 'unblock' : 'block' });
      return j({ ok: r.ok, motivo: r.ok ? '' : `HTTP ${r.status}` });
    }
    if (u.pathname === '/config') {
      if (b.plantao && typeof b.plantao === 'object') {
        const p = b.plantao;
        E.plantao = {
          ativo: !!p.ativo, texto: String(p.texto || '').slice(0, 1000), horas: Math.min(72, Math.max(1, Number(p.horas) || 12)),
          silenciar: (Array.isArray(p.silenciar) ? p.silenciar : []).map(String).slice(0, 5000),
        };
        salvar();
      }
      return j({ ok: true, plantao: E.plantao });
    }
    return j({ erro: 'rota' }, 404);
  } catch (e) {
    log('erro:', e.message);
    return j({ erro: e.message }, 500);
  }
});

push = criarPush({ E, salvar, log });

servidor.listen(PORTA, async () => {
  log(`v${PONTE_VERSAO} no ar na porta ${PORTA} · Evolution ${EVO} · instância ${INST}`);
  try {
    const r = await evo('GET', '/', null, { timeout: 5000 });
    versaoEvo = r.json?.version || '';
    log(versaoEvo ? `Evolution ${versaoEvo}` : `Evolution respondeu ${r.status} sem versão: ${resumo(r.json)}`);
  } catch (e) { log(`Evolution ainda fora do ar (${e.message})`); }
  const tentar = async () => { if (!(await configurarWebhook().catch(() => false))) setTimeout(tentar, 30000); };
  tentar();
  varrer();
  setInterval(varrer, VARREDURA_MS);
  vigiar().catch(() => {});
  setInterval(() => vigiar().catch(() => {}), 60000);
  if (EXIGIR_SESSAO && (!SUPA || !SUPA_ANON)) log('⚠ EXIGIR_SESSAO=true sem SUPABASE_URL/SUPABASE_ANON_KEY: ninguém vai conseguir entrar.');
});

const sair = () => { try { fs.writeFileSync(ARQ, JSON.stringify(E)); } catch { /* nada */ } process.exit(0); };
process.on('SIGTERM', sair);
process.on('SIGINT', sair);
