// ════════════════════════════════════════════════════════════════
//  RainByte email-bridge — IMAP (entrada) + SMTP (saída) via REST.
//  O navegador não fala IMAP/SMTP; este mini-backend faz a ponte:
//    GET  /health           → estado da conexão
//    GET  /boxes            → pastas da caixa (INBOX, Spam, Sent...)
//    GET  /messages?box=    → e-mails da pasta (INBOX = cache IDLE)
//    POST /send             → responde por SMTP mantendo o thread,
//                             salva cópia em Enviados e marca \Answered
//  100% open source: ImapFlow + Nodemailer + mailparser (MIT).
//  Credenciais SÓ aqui (.env) — nunca no front.
// ════════════════════════════════════════════════════════════════
import "dotenv/config";
import express from "express";
import cors from "cors";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import MailComposer from "nodemailer/lib/mail-composer/index.js";
import nodemailer from "nodemailer";

const {
  IMAP_HOST, IMAP_PORT = 993, IMAP_SECURE = "true",
  SMTP_HOST, SMTP_PORT = 465, SMTP_SECURE = "true",
  MAIL_USER, MAIL_PASS, FROM_NAME = "Suporte",
  BRIDGE_PORT = 8025, BRIDGE_TOKEN = "", SYNC_DAYS = 7,
} = process.env;

if (!IMAP_HOST || !MAIL_USER || !MAIL_PASS) {
  console.error("Configure IMAP_HOST / MAIL_USER / MAIL_PASS no .env (veja .env.example)");
  process.exit(1);
}

const imapConf = () => ({
  host: IMAP_HOST, port: Number(IMAP_PORT), secure: IMAP_SECURE !== "false",
  auth: { user: MAIL_USER, pass: MAIL_PASS }, logger: false,
});

// Converte HTML em texto legível (fallback quando o e-mail não tem parte texto).
function htmlToText(html) {
  return String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr|table)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

// ── Normalização ───────────────────────────────────────────────
function toMsg(parsed, extra = {}) {
  const refs = Array.isArray(parsed.references) ? parsed.references
    : parsed.references ? [parsed.references] : [];
  let html = String(parsed.html || "");
  if (html && /src=["']cid:/i.test(html)) {
    (parsed.attachments || []).forEach((a) => {
      const cid = String(a.cid || a.contentId || "").replace(/[<>]/g, "");
      if (!cid || !a.content) return;
      const uri = "data:" + (a.contentType || "image/png") + ";base64," + a.content.toString("base64");
      html = html.split("cid:" + cid).join(uri);
    });
  }
  return {
    id: parsed.messageId || "",
    uid: extra.uid || 0,
    box: extra.box || "INBOX",
    from: parsed.from?.value?.[0]?.address?.toLowerCase() || "",
    fromName: parsed.from?.value?.[0]?.name || "",
    to: parsed.to?.value?.map((v) => v.address).join(", ") || "",
    subject: parsed.subject || "",
    date: parsed.date ? parsed.date.toISOString() : new Date().toISOString(),
    text: String(parsed.text || "").trim() || htmlToText(html),
    html,
    inReplyTo: parsed.inReplyTo || "",
    references: refs,
    attachments: (parsed.attachments || [])
      .map((a, i) => ({ i, keep: a.contentDisposition === "attachment" || (!!a.filename && !a.cid && !a.contentId), filename: a.filename || ("anexo-" + (i + 1)), contentType: a.contentType || "application/octet-stream", size: a.size || 0 }))
      .filter((a) => a.keep)
      .map((a) => ({ index: a.i, filename: a.filename, contentType: a.contentType, size: a.size })),
    seen: Boolean(extra.seen),
    answered: Boolean(extra.answered),
    flagged: Boolean(extra.flagged),
  };
}

// ── Cache da INBOX (conexão persistente + IDLE) ────────────────
const inbox = new Map(); // messageId -> msg
let imapOk = false;
let idleClient = null;   // conexão viva (também usada p/ marcar \Answered)

async function loadInbox(client, days) {
  const since = new Date(Date.now() - Number(days) * 864e5);
  const uids = await client.search({ since }, { uid: true });
  if (!uids || uids.length === 0) return;
  for await (const m of client.fetch(uids.slice(-250), { source: true, flags: true }, { uid: true })) {
    try {
      const parsed = await simpleParser(m.source);
      const flags = m.flags || new Set();
      const msg = toMsg(parsed, { uid: m.uid, box: "INBOX", seen: flags.has("\\Seen"), answered: flags.has("\\Answered"), flagged: flags.has("\\Flagged") });
      if (msg.id) {
        const old = inbox.get(msg.id);
        if (!old) { console.log("[imap] novo e-mail:", msg.from, "—", msg.subject); sseBroadcast({ type: "new-email", from: msg.from, subject: msg.subject }); }
        inbox.set(msg.id, msg); // atualiza flags também
      }
    } catch (e) { console.warn("[imap] parse falhou:", e.message); }
  }
}

async function runImap() {
  for (;;) {
    const client = new ImapFlow(imapConf());
    try {
      await client.connect();
      const lock = await client.getMailboxLock("INBOX");
      try {
        await loadInbox(client, SYNC_DAYS);
        imapOk = true; idleClient = client;
        console.log(`[imap] conectado como ${MAIL_USER} — ${inbox.size} e-mail(s) em cache`);
        client.on("exists", () => { loadInbox(client, 2).catch(() => {}); });
        await new Promise((res) => { client.on("close", res); client.on("error", res); });
      } finally { lock.release(); }
    } catch (e) {
      console.error("[imap] erro:", e.message);
    }
    imapOk = false; idleClient = null;
    try { await client.logout(); } catch { /* já caiu */ }
    console.log("[imap] reconectando em 10s...");
    await new Promise((r) => setTimeout(r, 10000));
  }
}

// ── Pastas + leitura sob demanda (Spam/Sent/etc, cache 30s) ────
let _boxes = null;
async function listBoxes() {
  if (_boxes) return _boxes;
  const client = new ImapFlow(imapConf());
  await client.connect();
  try {
    const list = await client.list();
    _boxes = list.map((b) => ({ path: b.path, name: b.name, specialUse: b.specialUse || "" }));
    return _boxes;
  } finally { try { await client.logout(); } catch {} }
}

async function findSpecial(use, fallbackRe) {
  const boxes = await listBoxes().catch(() => []);
  return boxes.find((b) => b.specialUse === use)?.path
    || boxes.find((b) => fallbackRe.test(b.path))?.path || "";
}

const _boxCache = new Map(); // path -> { at, list }
async function fetchBoxMessages(path, days = Number(SYNC_DAYS), limit = 100) {
  const isDefault = days === Number(SYNC_DAYS) && limit === 100;
  const hit = isDefault ? _boxCache.get(path) : null;
  if (hit && Date.now() - hit.at < 30000) return hit.list;
  const client = new ImapFlow(imapConf());
  await client.connect();
  const out = [];
  try {
    const lock = await client.getMailboxLock(path);
    try {
      const since = new Date(Date.now() - days * 864e5);
      const uids = await client.search({ since }, { uid: true });
      if (uids && uids.length) {
        for await (const m of client.fetch(uids.slice(-limit), { source: true, flags: true }, { uid: true })) {
          try {
            const parsed = await simpleParser(m.source);
            const flags = m.flags || new Set();
            out.push(toMsg(parsed, { uid: m.uid, box: path, seen: flags.has("\\Seen"), answered: flags.has("\\Answered"), flagged: flags.has("\\Flagged") }));
          } catch { /* pula ilegível */ }
        }
      }
    } finally { lock.release(); }
  } finally { try { await client.logout(); } catch {} }
  out.sort((a, b) => (a.date < b.date ? 1 : -1));
  if (isDefault) _boxCache.set(path, { at: Date.now(), list: out });
  return out;
}

// ── SMTP (envio) ───────────────────────────────────────────────
const transporter = nodemailer.createTransport({
  host: SMTP_HOST || IMAP_HOST, port: Number(SMTP_PORT),
  secure: SMTP_SECURE !== "false",
  auth: { user: MAIL_USER, pass: MAIL_PASS },
});

// ── API REST ───────────────────────────────────────────────────
const app = express();
app.use(cors());
app.use(express.json({ limit: "25mb" }));

// Push em tempo real (SSE): clientes conectados recebem "novo e-mail".
const sseClients = new Set();
function sseBroadcast(obj) {
  const data = "data: " + JSON.stringify(obj) + "\n\n";
  for (const r of sseClients) { try { r.write(data); } catch { /* noop */ } }
}

app.use((req, res, next) => {
  if (req.path === "/events") {
    if (BRIDGE_TOKEN && req.query.token !== BRIDGE_TOKEN) return res.status(401).json({ error: "token inválido" });
    return next();
  }
  if (BRIDGE_TOKEN && req.headers["x-bridge-token"] !== BRIDGE_TOKEN) {
    return res.status(401).json({ error: "token inválido (x-bridge-token)" });
  }
  next();
});

// Stream de eventos (novo e-mail) — o front escuta via EventSource.
app.get("/events", (req, res) => {
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" });
  if (res.flushHeaders) res.flushHeaders();
  res.write("retry: 5000\n\n");
  sseClients.add(res);
  const ping = setInterval(() => { try { res.write(": ping\n\n"); } catch { /* noop */ } }, 25000);
  res.on("close", () => { clearInterval(ping); sseClients.delete(res); });
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, imap: imapOk, user: MAIL_USER, count: inbox.size });
});

app.get("/boxes", async (_req, res) => {
  try { res.json({ boxes: await listBoxes() }); }
  catch (e) { res.status(502).json({ error: e.message }); }
});

// E-mails de uma pasta. Sem ?box (ou box=INBOX) → cache IDLE da INBOX.
// ?box=spam|sent → resolve a pasta especial do provedor automaticamente.
app.get("/messages", async (req, res) => {
  const box = String(req.query.box || "INBOX");
  const days = req.query.days ? Number(req.query.days) : 0;
  try {
    if (box === "INBOX" && !days) {
      const list = [...inbox.values()]
        .filter((m) => m.from && m.from !== MAIL_USER.toLowerCase())
        .sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 100);
      return res.json({ messages: list });
    }
    let path = box === "INBOX" ? "INBOX" : box;
    if (box.toLowerCase() === "spam") path = await findSpecial("\\Junk", /spam|junk|lixo/i);
    if (box.toLowerCase() === "sent") path = await findSpecial("\\Sent", /sent|enviad/i);
    if (!path) return res.json({ messages: [], warn: `pasta "${box}" não encontrada` });
    const lim = days ? Math.min(400, Math.max(100, days * 8)) : 100;
    res.json({ messages: await fetchBoxMessages(path, days || Number(SYNC_DAYS), lim) });
  } catch (e) { res.status(502).json({ error: e.message }); }
});

// Resolve um alias de caixa (inbox/spam/sent/archive/trash) para o path do provedor.
async function resolveBoxPath(box) {
  const b = String(box || "INBOX").toLowerCase();
  if (b === "inbox" || !box) return "INBOX";
  if (/spam|junk|lixo/.test(b)) return await findSpecial("\\Junk", /spam|junk|lixo/i);
  if (/sent|enviad/.test(b)) return await findSpecial("\\Sent", /sent|enviad/i);
  if (/archive|arquiv/.test(b)) return await findSpecial("\\Archive", /archive|arquiv/i);
  if (/trash|lixeira|deleted/.test(b)) return await findSpecial("\\Trash", /trash|deleted|lixeira/i);
  return box; // já é um path do servidor
}

// Marca/desmarca como lido (\Seen). body: { uid, box, seen }
app.post("/flag", async (req, res) => {
  const { uid, box = "INBOX", seen, flagged } = req.body || {};
  if (!uid) return res.status(400).json({ error: "uid obrigatório" });
  try {
    const path = await resolveBoxPath(box);
    const c2 = new ImapFlow(imapConf());
    await c2.connect();
    try {
      const lock = await c2.getMailboxLock(path);
      try {
        if (seen !== undefined) { if (seen) await c2.messageFlagsAdd({ uid: String(uid) }, ["\\Seen"], { uid: true }); else await c2.messageFlagsRemove({ uid: String(uid) }, ["\\Seen"], { uid: true }); }
        if (flagged !== undefined) { if (flagged) await c2.messageFlagsAdd({ uid: String(uid) }, ["\\Flagged"], { uid: true }); else await c2.messageFlagsRemove({ uid: String(uid) }, ["\\Flagged"], { uid: true }); }
      } finally { lock.release(); }
    } finally { try { await c2.logout(); } catch {} }
    if (path === "INBOX") for (const m of inbox.values()) if (String(m.uid) === String(uid)) { if (seen !== undefined) m.seen = !!seen; if (flagged !== undefined) m.flagged = !!flagged; }
    _boxCache.delete(path);
    console.log(`[flag] uid=${uid} box=${path} seen=${!!seen}`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Move um e-mail para outra pasta. body: { uid, box, to } (to = archive|spam|trash|inbox)
app.post("/move", async (req, res) => {
  const { uid, box = "INBOX", to } = req.body || {};
  if (!uid || !to) return res.status(400).json({ error: "uid e to obrigatórios" });
  try {
    const src = await resolveBoxPath(box);
    const dst = await resolveBoxPath(to);
    if (!dst) return res.status(400).json({ error: `pasta destino "${to}" não encontrada no servidor` });
    if (src === dst) return res.json({ ok: true, to: dst, note: "origem = destino" });
    let newUid = null;
    const c2 = new ImapFlow(imapConf());
    await c2.connect();
    try {
      const lock = await c2.getMailboxLock(src);
      try { const mv = await c2.messageMove({ uid: String(uid) }, dst, { uid: true }); try { newUid = mv && mv.uidMap ? mv.uidMap.get(Number(uid)) : null; } catch { /* noop */ } }
      finally { lock.release(); }
    } finally { try { await c2.logout(); } catch {} }
    if (src === "INBOX") for (const [k, m] of inbox) if (String(m.uid) === String(uid)) inbox.delete(k);
    _boxCache.delete(src); _boxCache.delete(dst);
    console.log(`[move] uid=${uid} ${src} -> ${dst} (novo uid ${newUid})`);
    res.json({ ok: true, to: dst, newUid });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Busca o source cru de UMA mensagem (por uid+box) para extrair anexos sob demanda.
async function fetchSource(box, uid) {
  const path = await resolveBoxPath(box);
  const c2 = new ImapFlow(imapConf());
  await c2.connect();
  try {
    const lock = await c2.getMailboxLock(path);
    try {
      const msg = await c2.fetchOne(String(uid), { source: true }, { uid: true });
      return msg && msg.source ? msg.source : null;
    } finally { lock.release(); }
  } finally { try { await c2.logout(); } catch {} }
}

// Baixa um anexo sob demanda. GET /attachment?box=&uid=&index=
app.get("/attachment", async (req, res) => {
  const box = String(req.query.box || "INBOX");
  const uid = req.query.uid;
  const index = Number(req.query.index || 0);
  if (!uid) return res.status(400).json({ error: "uid obrigatório" });
  try {
    const source = await fetchSource(box, uid);
    if (!source) return res.status(404).json({ error: "mensagem não encontrada" });
    const parsed = await simpleParser(source);
    const att = (parsed.attachments || [])[index];
    if (!att) return res.status(404).json({ error: "anexo não encontrado" });
    res.setHeader("Content-Type", att.contentType || "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="${String(att.filename || "anexo").replace(/"/g, "")}"`);
    console.log(`[attachment] uid=${uid} box=${box} index=${index} (${att.filename})`);
    return res.send(att.content);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Busca NO SERVIDOR (corpo + cabeçalhos). scope: "atual" (uma pasta) | "todas".
app.get("/search", async (req, res) => {
  const q = String(req.query.q || "").trim();
  const scope = String(req.query.scope || "atual");
  const box = String(req.query.box || "INBOX");
  if (!q) return res.json({ messages: [] });
  try {
    const paths = scope === "todas" ? (await listBoxes()).map((b) => b.path) : [await resolveBoxPath(box) || "INBOX"];
    const out = [];
    for (const path of paths) {
      if (!path) continue;
      const c2 = new ImapFlow(imapConf());
      await c2.connect();
      try {
        const lock = await c2.getMailboxLock(path);
        try {
          const uids = await c2.search({ text: q }, { uid: true }).catch(() => []);
          for await (const m of c2.fetch((uids || []).slice(-30), { source: true, flags: true }, { uid: true })) {
            try { const parsed = await simpleParser(m.source); const fl = m.flags || new Set(); out.push(toMsg(parsed, { uid: m.uid, box: path, seen: fl.has("\\Seen"), answered: fl.has("\\Answered"), flagged: fl.has("\\Flagged") })); } catch { /* pula */ }
          }
        } finally { lock.release(); }
      } finally { try { await c2.logout(); } catch {} }
      if (out.length > 80) break;
    }
    out.sort((a, b) => (a.date < b.date ? 1 : -1));
    res.json({ messages: out.slice(0, 80) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Cria uma pasta customizada. POST /folder { name }
app.post("/folder", async (req, res) => {
  const name = String((req.body && req.body.name) || "").trim();
  if (!name) return res.status(400).json({ error: "name obrigatório" });
  try {
    const c2 = new ImapFlow(imapConf());
    await c2.connect();
    try { await c2.mailboxCreate(name); } finally { try { await c2.logout(); } catch {} }
    _boxes = null;
    console.log(`[folder] criada: ${name}`);
    res.json({ ok: true, name });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Envia resposta (thread), salva cópia em ENVIADOS e marca \Answered.
app.post("/send", async (req, res) => {
  const { to, subject, text, inReplyTo, references, attachments, cc, bcc, forwardFrom, html, bannerUrl, auto } = req.body || {};
  console.log(`[send] para=${to} assunto="${(subject||"").slice(0,40)}" corpo=${(text||"").length} chars anexos=${Array.isArray(attachments) ? attachments.length : 0}`);
  if (Array.isArray(attachments)) attachments.forEach((a) => console.log(`[send]   anexo "${a.filename}" ${(a.contentType||"?")} base64=${(a.contentBase64||a.content||"").length} chars`));
  if (!to || !text) return res.status(400).json({ error: "campos: to, text (subject/inReplyTo/references opcionais)" });
  try {
    const mail = {
      from: `"${FROM_NAME}" <${MAIL_USER}>`,
      to, cc: cc || undefined, bcc: bcc || undefined, subject: subject || "Atendimento", text, html: html || undefined,
      inReplyTo: inReplyTo || undefined,
      references: Array.isArray(references) && references.length ? references.join(" ") : undefined,
      attachments: Array.isArray(attachments) && attachments.length
        ? attachments.map((a) => ({ filename: a.filename || "anexo", content: a.contentBase64 || a.content || "", encoding: "base64", contentType: a.contentType || undefined }))
        : [],
    };
    // Banner da empresa: entra como imagem EMBUTIDA (cid), nao como arquivo.
    // O nodemailer baixa a URL sozinho via "path" — o front nunca manda base64.
    if (bannerUrl && String(html || "").includes("cid:rbbanner")) {
      // Nome COM extensao + tipo: sem isso alguns clientes (Outlook) tratam a
      // imagem embutida como arquivo generico e a listam junto dos anexos.
      const ext = (String(bannerUrl).split("?")[0].split(".").pop() || "png").toLowerCase().slice(0, 4);
      const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "gif" ? "image/gif" : ext === "webp" ? "image/webp" : "image/png";
      mail.attachments.push({
        path: bannerUrl, cid: "rbbanner",
        filename: "banner." + (ext === "jpeg" ? "jpg" : ext),
        contentType: mime, contentDisposition: "inline",
      });
      console.log("[send] banner embutido:", String(bannerUrl).slice(0, 80));
    }
    // Encaminhar com os anexos originais (busca o e-mail de origem e re-anexa)
    if (forwardFrom && forwardFrom.uid) {
      try {
        const src = await fetchSource(forwardFrom.box || "INBOX", forwardFrom.uid);
        if (src) {
          const orig = await simpleParser(src);
          (orig.attachments || []).forEach((a) => { if (a.content) mail.attachments.push({ filename: a.filename || "anexo", content: a.content, contentType: a.contentType }); });
        }
      } catch (e) { console.warn("[send] forwardFrom falhou:", e.message); }
    }
    if (!mail.attachments.length) delete mail.attachments;
    // Message-ID definido por nos: a copia em Enviados fica com o MESMO id,
    // o que permite ao app casar/deduplicar a mensagem depois.
    mail.messageId = `<${Date.now()}.${Math.random().toString(36).slice(2)}@${String(MAIL_USER).split("@")[1] || "localhost"}>`;
    const info = await transporter.sendMail(mail);

    // Cópia em Enviados (APPEND) — melhor esforço, não bloqueia a resposta.
    (async () => {
      try {
        const sentPath = await findSpecial("\\Sent", /sent|enviad/i);
        if (!sentPath) return;
        // Monta o MIME COMPLETO (anexos + html) para a copia ficar fiel ao enviado.
        const raw = await new Promise((ok, err) => {
          new MailComposer({ ...mail, date: new Date() }).compile().build((e, msg) => (e ? err(e) : ok(msg)));
        });
        const c2 = new ImapFlow(imapConf());
        await c2.connect();
        try { await c2.append(sentPath, raw, ["\\Seen"]); }
        finally { try { await c2.logout(); } catch {} }
        _boxCache.delete(sentPath);
      } catch (e) { console.warn("[imap] append Sent falhou:", e.message); }
    })();

    // Marca o thread inteiro como LIDO (\Seen) + RESPONDIDO (\Answered) no INBOX.
    // Responder pela tela de Chamados passa a refletir na Caixa de E-mail.
    const alvos = new Set([inReplyTo, ...(Array.isArray(references) ? references : [])].filter(Boolean));
    if (alvos.size && idleClient) {
      let marcados = 0;
      for (const rid of alvos) {
        const orig = inbox.get(rid);
        if (!orig?.uid) continue;
        marcados++;
        // Resposta AUTOMATICA nao marca como lida: ninguem leu de fato, e o
        // e-mail precisa continuar na fila de "nao lidos" para o turno seguinte.
        const flags = auto ? ["\\Answered"] : ["\\Answered", "\\Seen"];
        idleClient.messageFlagsAdd({ uid: String(orig.uid) }, flags, { uid: true })
          .then(() => { orig.answered = true; if (!auto) orig.seen = true; })
          .catch(() => {});
      }
      console.log(`[send] thread marcado (${auto ? "respondido — automatico, segue NAO LIDO" : "lido+respondido"}): ${marcados} mensagem(ns)`);
    }

    res.json({ ok: true, messageId: info.messageId });
  } catch (e) {
    console.error("[smtp] falha:", e.message);
    res.status(502).json({ error: e.message });
  }
});

app.listen(Number(BRIDGE_PORT), () => {
  console.log("[bridge] VERSAO 9 — banner com nome/tipo corretos (menos chance de virar anexo)");
  console.log(`email-bridge na porta ${BRIDGE_PORT} (token ${BRIDGE_TOKEN ? "ATIVO" : "DESLIGADO — só dev!"})`);
});
runImap();
