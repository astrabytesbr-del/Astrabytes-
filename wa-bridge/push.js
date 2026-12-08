// ════════════════════════════════════════════════════════════════
//  Central de push do AstraBytes (dentro da wa-bridge)
//
//  O app do celular (Capacitor) registra o aparelho aqui: token,
//  plataforma, quem é a pessoa e o que ela quer receber. A ponte manda
//  a notificação quando:
//    • chega WhatsApp (a ponte recebe por webhook, 24 h);
//    • chega e-mail no suporte (escuta o email-bridge, se configurado);
//    • o app pede (POST /push/enviar): chat do time, chamado passado
//      para alguém, @menção, tarefa recebida…
//
//  Android → Firebase Cloud Messaging (API HTTP v1, conta de serviço).
//  iPhone  → APNs direto (chave .p8), com o token que o iOS entrega.
//
//  Quem está com o app ABERTO na tela não recebe push (já vê o aviso
//  dentro do app): o app manda "presença" a cada 45 s enquanto está
//  em primeiro plano.
//
//  Sem dependências: crypto (JWT RS256/ES256), http2 (APNs) e fetch.
// ════════════════════════════════════════════════════════════════
import fs from 'node:fs';
import crypto from 'node:crypto';
import http2 from 'node:http2';

const CATEGORIAS = ['whatsapp', 'email', 'conversas', 'chat', 'tarefas', 'sistema'];
const GENERICO = {
  whatsapp: 'Nova mensagem no WhatsApp', email: 'Novo e-mail no suporte', conversas: 'Movimento nas conversas',
  chat: 'Nova mensagem no chat do time', tarefas: 'Novidade nas suas tarefas', sistema: 'Novo aviso no AstraBytes',
};
const JUNTAR_MS = 2500;      // rajada (cliente mandando 5 mensagens): vira 1 push
const PRESENCA_MS = 90000;   // app em primeiro plano: renova a cada 45 s

const b64url = (b) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

export function criarPush({ E, salvar, log, env = process.env }) {
  if (!E.aparelhos) E.aparelhos = {};
  if (!E.emailsAvisados) E.emailsAvisados = [];

  /* ───────────── credenciais ───────────── */
  let fcmConta = null;
  if (env.FCM_CREDENCIAIS) {
    try { fcmConta = JSON.parse(fs.readFileSync(env.FCM_CREDENCIAIS, 'utf8')); } catch (e) { log(`push: não li FCM_CREDENCIAIS (${e.message})`); }
  }
  let apnsChave = null;
  if (env.APNS_CHAVE) {
    try { apnsChave = crypto.createPrivateKey(fs.readFileSync(env.APNS_CHAVE, 'utf8')); } catch (e) { log(`push: não li APNS_CHAVE (${e.message})`); }
  }
  const apnsOk = Boolean(apnsChave && env.APNS_KEY_ID && env.APNS_TEAM_ID && env.APNS_BUNDLE_ID);
  const FCM_BASE = String(env.FCM_BASE || 'https://fcm.googleapis.com').replace(/\/$/, '');
  const APNS_HOSTS = {
    producao: env.APNS_HOST_PRODUCAO || 'https://api.push.apple.com',
    sandbox: env.APNS_HOST_SANDBOX || 'https://api.sandbox.push.apple.com',
  };
  const apnsPrimeiro = env.APNS_AMBIENTE === 'producao' ? 'producao' : 'sandbox';

  /* ───────────── FCM (Android) ───────────── */
  let acessoFcm = { token: '', ate: 0 };
  async function tokenFcm() {
    if (acessoFcm.token && Date.now() < acessoFcm.ate) return acessoFcm.token;
    const agora = Math.floor(Date.now() / 1000);
    const cab = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const corpo = b64url(JSON.stringify({
      iss: fcmConta.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: fcmConta.token_uri || 'https://oauth2.googleapis.com/token', iat: agora, exp: agora + 3600,
    }));
    const assinatura = b64url(crypto.sign('RSA-SHA256', Buffer.from(`${cab}.${corpo}`), fcmConta.private_key));
    const r = await fetch(fcmConta.token_uri || 'https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${cab}.${corpo}.${assinatura}` }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error(`Google recusou a conta de serviço (${r.status})`);
    acessoFcm = { token: j.access_token, ate: Date.now() + (Number(j.expires_in || 3600) - 120) * 1000 };
    return acessoFcm.token;
  }
  async function enviarFcm(ap, n) {
    const dados = Object.fromEntries(Object.entries({ rota: n.rota || '', categoria: n.categoria, tag: n.tag || '', ...(n.dados || {}) }).map(([k, v]) => [k, String(v ?? '')]));
    const corpo = {
      message: {
        token: ap.token,
        notification: { title: n.titulo, body: n.corpo },
        data: dados,
        android: {
          priority: 'HIGH',
          notification: { channel_id: 'mensagens', icon: 'ic_stat_astrabytes', color: '#1F6FD1', sound: 'default', ...(n.tag ? { tag: n.tag } : {}), ...(n.quantas > 1 ? { notification_count: n.quantas } : {}) },
        },
      },
    };
    const r = await fetch(`${FCM_BASE}/v1/projects/${fcmConta.project_id}/messages:send`, {
      method: 'POST', headers: { Authorization: `Bearer ${await tokenFcm()}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
    });
    if (r.ok) return { ok: true };
    const j = await r.json().catch(() => ({}));
    const codigo = j?.error?.details?.find((d) => d.errorCode)?.errorCode || j?.error?.status || '';
    // Token velho (app desinstalado, dados apagados): tira o aparelho.
    const morto = r.status === 404 || codigo === 'UNREGISTERED' || (r.status === 400 && /registration token/i.test(j?.error?.message || ''));
    return { ok: false, morto, motivo: `FCM ${r.status} ${codigo}` };
  }

  /* ───────────── APNs (iPhone) ───────────── */
  let jwtApns = { valor: '', ate: 0 };
  function tokenApns() {
    if (jwtApns.valor && Date.now() < jwtApns.ate) return jwtApns.valor;
    const cab = b64url(JSON.stringify({ alg: 'ES256', kid: env.APNS_KEY_ID }));
    const corpo = b64url(JSON.stringify({ iss: env.APNS_TEAM_ID, iat: Math.floor(Date.now() / 1000) }));
    const assinatura = b64url(crypto.sign('sha256', Buffer.from(`${cab}.${corpo}`), { key: apnsChave, dsaEncoding: 'ieee-p1363' }));
    jwtApns = { valor: `${cab}.${corpo}.${assinatura}`, ate: Date.now() + 40 * 60000 };   // a Apple aceita até 60 min
    return jwtApns.valor;
  }
  const sessoes = {};
  function sessaoApns(amb) {
    const s = sessoes[amb];
    if (s && !s.closed && !s.destroyed) return s;
    const nova = http2.connect(APNS_HOSTS[amb]);
    nova.on('error', () => {});
    nova.on('goaway', () => nova.close());
    sessoes[amb] = nova;
    return nova;
  }
  function pedidoApns(amb, ap, n) {
    return new Promise((ok) => {
      let req;
      try {
        req = sessaoApns(amb).request({
          ':method': 'POST', ':path': `/3/device/${ap.token}`,
          authorization: `bearer ${tokenApns()}`, 'apns-topic': env.APNS_BUNDLE_ID,
          'apns-push-type': 'alert', 'apns-priority': '10',
          ...(n.tag ? { 'apns-collapse-id': String(n.tag).slice(0, 64) } : {}),
        });
      } catch (e) { ok({ status: 0, motivo: e.message }); return; }
      let status = 0; let txt = '';
      req.setEncoding('utf8');
      req.on('response', (h) => { status = h[':status']; });
      req.on('data', (c) => { txt += c; });
      req.on('end', () => { let motivo = ''; try { motivo = JSON.parse(txt || '{}').reason || ''; } catch { /* vazio */ } ok({ status, motivo }); });
      req.on('error', (e) => ok({ status: 0, motivo: e.message }));
      req.setTimeout(10000, () => { req.close(); ok({ status: 0, motivo: 'timeout' }); });
      req.end(JSON.stringify({
        aps: { alert: { title: n.titulo, body: n.corpo }, sound: 'default', ...(n.tag ? { 'thread-id': n.tag } : {}) },
        rota: n.rota || '', categoria: n.categoria, tag: n.tag || '', ...(n.dados || {}),
      }));
    });
  }
  async function enviarApns(ap, n) {
    // Build do Xcode = sandbox; TestFlight/App Store = produção. O aparelho
    // lembra qual funcionou; token do "outro" ambiente volta BadDeviceToken.
    const ordem = ap.apns ? [ap.apns] : [apnsPrimeiro, apnsPrimeiro === 'sandbox' ? 'producao' : 'sandbox'];
    let ultimo = null;
    for (const amb of ordem) {
      const r = await pedidoApns(amb, ap, n);
      if (r.status === 200) { if (ap.apns !== amb) { ap.apns = amb; salvar(); } return { ok: true }; }
      ultimo = r;
      if (!(r.status === 400 && r.motivo === 'BadDeviceToken') || ap.apns) break;
    }
    const morto = ultimo?.status === 410 || ['Unregistered', 'BadDeviceToken', 'DeviceTokenNotForTopic'].includes(ultimo?.motivo);
    return { ok: false, morto, motivo: `APNs ${ultimo?.status} ${ultimo?.motivo}` };
  }

  /* ───────────── envio ───────────── */
  const ativo = (ap) => Number(ap.ativoAte || 0) > Date.now();
  /* Últimos envios (diagnóstico em Configurações → Notificações). */
  const recentes = [];
  const anotar = (ap, n, r) => { recentes.unshift({ em: Date.now(), aparelho: ap.nome || ap.id, categoria: n.categoria, titulo: n.titulo, ok: !!r.ok, motivo: r.ok ? '' : r.motivo || '' }); recentes.length = Math.min(recentes.length, 30); return r; };
  async function enviarAo(ap, n) {
    const usaFcm = ap.plataforma === 'android' || ap.tipoToken === 'fcm';
    if (usaFcm && !fcmConta) return anotar(ap, n, { ok: false, motivo: 'Android sem Firebase (FCM_CREDENCIAIS)' });
    if (!usaFcm && !apnsOk) return anotar(ap, n, { ok: false, motivo: 'iPhone sem chave da Apple (APNS_*)' });
    const msg = ap.mostrarTexto === false ? { ...n, corpo: GENERICO[n.categoria] || GENERICO.sistema } : n;
    try {
      const r = usaFcm ? await enviarFcm(ap, msg) : await enviarApns(ap, msg);
      if (r.morto) { log(`push: aparelho ${ap.nome || ap.id} saiu (token inválido: ${r.motivo})`); delete E.aparelhos[ap.id]; salvar(); }
      else if (!r.ok) log(`push: falhou para ${ap.nome || ap.id} — ${r.motivo}`);
      else { ap.ultimoPush = Date.now(); salvar(); }
      return anotar(ap, n, r);
    } catch (e) { log(`push: erro para ${ap.nome || ap.id} — ${e.message}`); return anotar(ap, n, { ok: false, motivo: e.message }); }
  }

  /** Para quem vai. `para`: 'todos' ou lista de colaborador_id. */
  function destinatarios({ para = 'todos', categoria, exceto, mesmoAtivo = false }) {
    const ids = para === 'todos' ? null : new Set([].concat(para || []).map(String));
    return Object.values(E.aparelhos).filter((ap) => ap.token
      && (!ids || ids.has(String(ap.colaborador_id)))
      && ap.categorias?.[categoria] !== false
      && ap.id !== exceto
      && (mesmoAtivo || !ativo(ap)));
  }

  /* Junta a rajada do mesmo assunto (tag) numa notificação só: "3 mensagens". */
  const pendentes = new Map();
  function enviar(n) {
    const msg = { categoria: CATEGORIAS.includes(n.categoria) ? n.categoria : 'sistema', titulo: String(n.titulo || 'AstraBytes').slice(0, 120), corpo: String(n.corpo || '').slice(0, 240), rota: n.rota || '', tag: n.tag || '', dados: n.dados || {}, para: n.para || 'todos', exceto: n.exceto || '' };
    if (!msg.tag) return Promise.all(destinatarios(msg).map((ap) => enviarAo(ap, msg)));
    const chave = `${msg.tag}|${[].concat(msg.para).join(',')}`;
    const p = pendentes.get(chave);
    if (p) { p.quantas += 1; p.msg = msg; return p.promessa; }
    let resolver;
    const promessa = new Promise((ok) => { resolver = ok; });
    const novo = { quantas: 1, msg, promessa };
    pendentes.set(chave, novo);
    setTimeout(async () => {
      pendentes.delete(chave);
      const m = novo.msg;
      const final = novo.quantas > 1 ? { ...m, quantas: novo.quantas, corpo: `${novo.quantas} mensagens · ${m.corpo}`.slice(0, 240) } : m;
      resolver(await Promise.all(destinatarios(final).map((ap) => enviarAo(ap, final))));
    }, JUNTAR_MS);
    return promessa;
  }

  /* ───────────── gatilhos da própria ponte ───────────── */
  function textoCurto(raw) {
    const m = raw?.message || {};
    const i = m.ephemeralMessage?.message || m;
    const t = i.conversation ?? i.extendedTextMessage?.text ?? i.imageMessage?.caption ?? i.videoMessage?.caption ?? i.documentMessage?.caption ?? '';
    if (t) return t;
    if (i.imageMessage) return '📷 Foto';
    if (i.audioMessage) return '🎤 Áudio';
    if (i.videoMessage) return '🎬 Vídeo';
    if (i.documentMessage) return `📄 ${i.documentMessage.fileName || 'Documento'}`;
    if (i.stickerMessage) return 'Figurinha';
    if (i.locationMessage) return '📍 Localização';
    if (i.contactMessage) return '👤 Contato';
    return '';
  }
  function whatsapp(raw, pn) {
    const jid = String(raw?.key?.remoteJid || '');
    const numero = (pn || jid).replace(/@.*/, '');
    const corpo = textoCurto(raw);
    if (!corpo) return;
    const quem = raw.pushName || (numero.startsWith('55') ? `+${numero}` : numero);
    // Carteira fechada (Configurações → Suporte): conversa com dono avisa só o
    // dono e quem vê tudo (admin/gestor). Na fila (sem dono), avisa todos.
    const cart = E.carteira || {};
    const dono = cart.ativo ? (cart.donos?.[numero] || cart.donos?.[jid]) : '';
    const para = dono ? [...new Set([dono, ...(cart.verTodos || [])])] : 'todos';
    enviar({ categoria: 'whatsapp', titulo: quem, corpo, para, tag: `wa:${numero}`, rota: 'whatsapp', dados: { wa_jid: pn || jid, numero } });
  }

  /* E-mail: escuta o email-bridge (SSE) e avisa o que entrou na caixa. */
  function escutarEmail() {
    const url = String(env.MAILBRIDGE_URL || '').replace(/\/$/, '');
    if (!url) return;
    const tok = env.MAILBRIDGE_TOKEN || '';
    // Segredo da rede interna: o email-bridge com EXIGIR_SESSAO=true deixa a ponte entrar sem sessão de usuário.
    const interno = env.PONTE_INTERNA_TOKEN || '';
    let primeira = !E.emailsAvisados.length;
    async function verCaixa() {
      try {
        const r = await fetch(`${url}/messages?box=INBOX`, { headers: { 'x-bridge-token': tok, ...(interno ? { 'x-ponte-interna': interno } : {}) } });
        if (!r.ok) return;
        const j = await r.json();
        const lista = Array.isArray(j) ? j : (j.messages || []);
        const novos = lista.filter((m) => m.id && !m.seen && !E.emailsAvisados.includes(m.id) && Date.now() - new Date(m.date || 0).getTime() < 30 * 60000);
        if (novos.length) {
          E.emailsAvisados = [...novos.map((m) => m.id), ...E.emailsAvisados].slice(0, 500);
          salvar();
          // Primeira vez: só aprende o que já estava lá (não dispara uma enxurrada).
          if (!primeira) novos.forEach((m) => enviar({ categoria: 'email', titulo: `E-mail de ${m.fromName || m.from}`, corpo: m.subject || '(sem assunto)', tag: `mail:${m.from}`, rota: 'emails', dados: { email: m.from || '' } }));
        }
        primeira = false;
      } catch { /* email-bridge fora: tenta na próxima */ }
    }
    async function ouvir() {
      try {
        const r = await fetch(`${url}/events?token=${encodeURIComponent(tok)}${interno ? `&interna=${encodeURIComponent(interno)}` : ''}`);
        if (!r.ok || !r.body) throw new Error(`SSE ${r.status}`);
        log('push: ouvindo o email-bridge');
        await verCaixa();
        const dec = new TextDecoder();
        let buf = '';
        for await (const pedaco of r.body) {
          buf += dec.decode(pedaco, { stream: true });
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const bloco = buf.slice(0, i); buf = buf.slice(i + 2);
            if (/^data:/m.test(bloco)) setTimeout(verCaixa, 800);
          }
        }
      } catch { /* cai para a nova tentativa */ }
      setTimeout(ouvir, 15000);
    }
    ouvir();
    setInterval(verCaixa, 120000);
  }

  /* ───────────── rotas HTTP (/push/…) ───────────── */
  async function rota(caminho, b, j) {
    if (caminho === '/push/registrar') {
      if (!b.aparelho_id || !b.token || !['android', 'ios'].includes(b.plataforma)) return j({ erro: 'aparelho_id, token e plataforma (android|ios)' }, 400);
      // O mesmo token em outro registro (reinstalou) sai.
      Object.values(E.aparelhos).filter((a) => a.token === b.token && a.id !== b.aparelho_id).forEach((a) => delete E.aparelhos[a.id]);
      const antes = E.aparelhos[b.aparelho_id] || {};
      E.aparelhos[b.aparelho_id] = {
        ...antes, id: String(b.aparelho_id), token: String(b.token), plataforma: b.plataforma, tipoToken: b.tipoToken || (b.plataforma === 'android' ? 'fcm' : 'apns'),
        colaborador_id: b.colaborador_id ? String(b.colaborador_id) : antes.colaborador_id || '', nome: String(b.nome || antes.nome || '').slice(0, 80),
        categorias: { ...Object.fromEntries(CATEGORIAS.map((c) => [c, true])), ...(antes.categorias || {}), ...(b.categorias || {}) },
        mostrarTexto: b.mostrarTexto ?? antes.mostrarTexto ?? true,
        criadoEm: antes.criadoEm || Date.now(), vistoEm: Date.now(), ativoAte: Date.now() + PRESENCA_MS,
      };
      if (antes.token && antes.token !== b.token) delete E.aparelhos[b.aparelho_id].apns;
      salvar();
      return j({ ok: true, aparelho: publico(E.aparelhos[b.aparelho_id]) });
    }
    if (caminho === '/push/preferencias') {
      const ap = E.aparelhos[b.aparelho_id];
      if (!ap) return j({ erro: 'aparelho não registrado' }, 404);
      if (b.categorias) ap.categorias = { ...ap.categorias, ...b.categorias };
      if (b.mostrarTexto !== undefined) ap.mostrarTexto = !!b.mostrarTexto;
      if (b.colaborador_id) ap.colaborador_id = String(b.colaborador_id);
      salvar();
      return j({ ok: true, aparelho: publico(ap) });
    }
    if (caminho === '/push/presenca') {
      const ap = E.aparelhos[b.aparelho_id];
      if (ap) { ap.ativoAte = b.ativo ? Date.now() + PRESENCA_MS : 0; ap.vistoEm = Date.now(); }
      return j({ ok: !!ap });
    }
    if (caminho === '/push/sair') { delete E.aparelhos[b.aparelho_id]; salvar(); return j({ ok: true }); }
    if (caminho === '/push/carteira') {
      E.carteira = { ativo: !!b.ativo, donos: b.donos && typeof b.donos === 'object' ? b.donos : {}, verTodos: [].concat(b.verTodos || []).map(String), em: Date.now() };
      salvar();
      return j({ ok: true, donos: Object.keys(E.carteira.donos).length });
    }
    if (caminho === '/push/aparelhos') return j({ aparelhos: Object.values(E.aparelhos).map(publico), fcm: !!fcmConta, apns: apnsOk, recentes });
    if (caminho === '/push/teste') {
      const ap = E.aparelhos[b.aparelho_id];
      if (!ap) return j({ erro: 'aparelho não registrado' }, 404);
      const r = await enviarAo(ap, { categoria: 'sistema', titulo: 'AstraBytes', corpo: 'Notificações ligadas neste celular. 👍', rota: 'inicio' });
      return j(r.ok ? { ok: true } : { erro: r.motivo }, r.ok ? 200 : 502);
    }
    if (caminho === '/push/enviar') {
      if (!b.titulo) return j({ erro: 'titulo' }, 400);
      const r = await enviar({ ...b, exceto: b.exceto || '' });
      const lista = [].concat(r || []);
      return j({ ok: true, enviados: lista.filter((x) => x?.ok).length, tentativas: lista.length });
    }
    return null;
  }
  const publico = (ap) => ({ id: ap.id, plataforma: ap.plataforma, colaborador_id: ap.colaborador_id, nome: ap.nome, categorias: ap.categorias, mostrarTexto: ap.mostrarTexto, vistoEm: ap.vistoEm, ultimoPush: ap.ultimoPush || null, ativo: ativo(ap) });

  if (!fcmConta) log('push: Android desligado — defina FCM_CREDENCIAIS (conta de serviço do Firebase)');
  if (!apnsOk) log('push: iPhone desligado — defina APNS_CHAVE, APNS_KEY_ID, APNS_TEAM_ID e APNS_BUNDLE_ID');
  escutarEmail();
  return { rota, whatsapp, enviar, estado: () => ({ fcm: !!fcmConta, apns: apnsOk, aparelhos: Object.keys(E.aparelhos).length }) };
}
