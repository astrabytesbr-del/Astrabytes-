import { useSyncExternalStore } from 'react';
import { store, CURRENT_USER } from '../dados/store.js';
import { hojeBR, horaAgora } from '../dados/datas.js';
import {
  evolutionReady, connectionState, findMessages, sendText, sendMedia, sendQueueSize, waCandidates, toWaNumber,
  textoDaMensagem, midiaDaMensagem, modoPonte, buscarEventos, assinarEventos, estadoDaPonte, configurarPlantao, marcarLidas,
  editarMensagem, fetchMediaBase64, chamarPonte,
} from './evolution.js';
import { iniciarOrcaone, orcaoneReady } from './orcaone.js';
import './orcaoneNegocio.js';
import { numeroBloqueado, remetenteBloqueado, horarioAtendimento } from '../telas/suporte/expediente.js';
import { colaboradoresCom } from '../telas/equipe/regras.js';   // registra receita, NPS, LGPD e saúde na rotina de 5 min
import { mailReady, mailState, fetchEmails, sendEmail, flagEmail, moveEmail, subscribeEmails } from './mailbridge.js';

/* =========================================================
   SINCRONIA — WhatsApp (Evolution) e e-mail (email-bridge)
   =========================================================
   Roda uma vez, na moldura. Traz o que chega para o store
   (chamados, falas, emails) e oferece o envio de verdade às
   telas. Sem .env, nada roda e as telas ficam no modo local.

   WhatsApp: polling a cada 4 s (só a aba líder, para duas abas
   não criarem o mesmo chamado). Mensagem de número conhecido
   entra no chamado aberto; número novo abre chamado.
   E-mail: SSE do bridge + varredura de segurança a cada 60 s.
   Resposta a um e-mail que virou chamado entra no chamado.
   ========================================================= */

export { evolutionReady, mailReady, modoPonte };

/* ---------- estado observável das conexões ---------- */
let estado = { wa: evolutionReady ? 'verificando' : 'off', mail: mailReady ? 'verificando' : 'off', conta: '', fila: 0, mailSync: null, waSync: null, ponte: null };
const ouvintes = new Set();
function mudar(parcial) {
  const novo = { ...estado, ...parcial };
  if (Object.keys(novo).every((k) => novo[k] === estado[k])) return;
  estado = novo;
  ouvintes.forEach((fn) => fn());
}
const assinar = (fn) => { ouvintes.add(fn); return () => ouvintes.delete(fn); };
export const useConexoes = () => useSyncExternalStore(assinar, () => estado);
export const conexoes = () => estado;

export const ROTULO_WA = {
  semponte: ['Ponte do WhatsApp fora do ar', 'coral'],
  off: ['Não configurado', 'gray'], verificando: ['Verificando…', 'gray'], offline: ['Evolution fora do ar', 'coral'],
  noinstance: ['Instância não criada', 'orange'], badkey: ['Chave recusada', 'coral'], open: ['Conectado', 'green'],
  connecting: ['Aguardando o QR', 'orange'], close: ['Desconectado', 'orange'], unknown: ['Estado desconhecido', 'gray'],
};
export const ROTULO_MAIL = {
  off: ['Não configurado', 'gray'], verificando: ['Verificando…', 'gray'], offline: ['Bridge fora do ar', 'coral'],
  'imap-down': ['Caixa sem conexão', 'orange'], open: ['Sincronizando', 'green'],
};

/* ---------- utilidades ---------- */
const dataBR = (d) => d.toLocaleDateString('pt-BR');
const horaBR = (d) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const digitos = (s) => String(s || '').replace(/\D/g, '');

function codigoChamado() {
  const [dia, mes] = hojeBR().split('/');
  const n = store.list('chamados').filter((c) => String(c.aberto).startsWith(hojeBR())).length + 1;
  return `#${dia}${mes}-${String(n).padStart(2, '0')}`;
}

/* Assinatura do WhatsApp ("*Thalles Soares:*" na 1ª linha): o cliente
   precisa dela para saber quem respondeu, mas no app ela vira o nome
   discreto acima da bolha — o texto aparece limpo. */
const RE_ASSINATURA = /^\*([^*\n]{1,60}):\*[ \t]*\n?/;
export function separarAssinatura(texto) {
  const t = String(texto || '');
  const m = RE_ASSINATURA.exec(t);
  return m ? { quem: m[1].trim(), corpo: t.slice(m[0].length) } : { quem: '', corpo: t };
}
export const semAssinatura = (texto) => separarAssinatura(texto).corpo;

/** Quem está do outro lado do chamado (cliente, contato ou número). */
export function quemNoChamado(c) {
  if (!c) return '';
  if (c.cliente_id) return store.get('clientes', c.cliente_id)?.nome || 'Cliente removido';
  return c.contato || c.email || c.telefone || 'Contato sem nome';
}

/** Para onde mandar no WhatsApp: telefone, ou o JID "@lid" do contato. */
export const destinoWhatsapp = (c) => telefoneDoChamado(c) || c?.wa_lid || '';

export function telefoneDoChamado(c) {
  return c?.telefone || (c?.cliente_id && store.get('clientes', c.cliente_id)?.telefone) || '';
}

const clientePorTelefone = (num) => store.list('clientes').find((c) => c.telefone && waCandidates(c.telefone).includes(`${num}@s.whatsapp.net`));
const clientePorEmail = (email) => store.list('clientes').find((c) => c.email && c.email.toLowerCase() === String(email).toLowerCase());

/* Liderança entre abas: quem renova o aluguel faz o polling. */
const ABA = Math.random().toString(36).slice(2);
function souLider() {
  try {
    const agora = Date.now();
    const l = JSON.parse(localStorage.getItem('rbneo_lider_wa') || 'null');
    if (!l || l.ate < agora || l.aba === ABA) {
      localStorage.setItem('rbneo_lider_wa', JSON.stringify({ aba: ABA, ate: agora + 12000 }));
      return true;
    }
    return false;
  } catch { return true; }
}
/* Fechou a aba: devolve a liderança na hora (outra aba aberta assume
   sem esperar o aluguel vencer). */
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    try { const l = JSON.parse(localStorage.getItem('rbneo_lider_wa') || 'null'); if (l?.aba === ABA) localStorage.removeItem('rbneo_lider_wa'); } catch { /* nada */ }
  });
}

/* =========================================================
   WHATSAPP — entrada
   ========================================================= */
const BOOT = Math.floor(Date.now() / 1000) - 3600; // não ressuscita conversa antiga

/* `janela`: no polling direto, nada mais velho que o boot do app (não
   ressuscita conversa antiga). Na ponte quem filtra é o cursor: o que
   chegou com o app fechado entra, por mais que tenha demorado. */
function ingerirWhatsapp(lista, { janela = true } = {}) {
  const vistos = new Set(store.list('falas').filter((f) => f.wa_id).map((f) => f.wa_id));
  lista.forEach((x) => {
    const key = x?.key;
    if (!key?.id || vistos.has(key.id)) return;
    const jidCru = String(key.remoteJid || '');
    if (jidCru.endsWith('@g.us') || jidCru.includes('broadcast') || jidCru.endsWith('@newsletter')) return;
    const ts = Number(x.messageTimestamp) || 0;
    if (janela && ts && ts < BOOT) return;

    // WhatsApp novo manda "@lid" no lugar do número: tenta o número real
    // (a ponte guarda o par LID ↔ número e devolve em senderPn).
    let jid = jidCru;
    if (!jid.endsWith('@s.whatsapp.net')) {
      const pn = [key.senderPn, key.remoteJidAlt, key.participantPn, key.participantAlt, key.previousRemoteJid, key.participant].map((v) => String(v || '')).find((v) => v.endsWith('@s.whatsapp.net'));
      if (pn) jid = pn;
    }
    const lid = !jid.endsWith('@s.whatsapp.net');
    const num = jid.replace(/@.*/, '');

    // Edição e "apagar para todos" chegam como protocolMessage apontando
    // para a mensagem original: atualizam a bolha, não criam outra.
    const corpo = x.message?.ephemeralMessage?.message || x.message || {};
    const proto = corpo.protocolMessage || corpo.editedMessage?.message?.protocolMessage;
    if (proto?.key?.id) {
      vistos.add(key.id);
      const alvo = store.list('falas').find((f) => f.wa_id === proto.key.id);
      if (!alvo) return;
      const novo = textoDaMensagem({ message: proto.editedMessage || {} });
      if (novo) store.update('falas', alvo.id, { texto: novo, editada: true });
      else if (proto.type === 0 || proto.type === 'REVOKE') store.update('falas', alvo.id, { apagada: true, texto: 'Mensagem apagada pelo contato' });
      return;
    }
    const texto = textoDaMensagem(x);
    const midia = midiaDaMensagem(x);
    if (!texto && !midia) return;
    // Resposta a uma mensagem (citação): guarda qual e o trecho.
    const ctx = ['extendedTextMessage', 'imageMessage', 'videoMessage', 'documentMessage', 'audioMessage', 'stickerMessage'].map((t) => corpo[t]?.contextInfo).find((c) => c?.stanzaId) || x.contextInfo;
    const citacao = ctx?.stanzaId ? { wa_id: ctx.stanzaId, texto: textoDaMensagem({ message: ctx.quotedMessage || {} }) || (midiaDaMensagem({ message: ctx.quotedMessage || {} }) ? `[${midiaDaMensagem({ message: ctx.quotedMessage }).tipo}]` : '') } : null;
    // Contato bloqueado (Chamados → Bloquear): não vira chamado nem notifica, como no original.
    if (!key.fromMe && !lid && numeroBloqueado(num)) { vistos.add(key.id); return; }
    vistos.add(key.id);

    const quando = ts ? new Date(ts * 1000) : new Date();
    const abertos = store.list('chamados').filter((c) => c.canal === 'WhatsApp' && c.status !== 'resolvido');
    // Sem casar por nome do contato: dois "João" virariam a mesma conversa.
    let ch = abertos.find((c) => (telefoneDoChamado(c) && waCandidates(telefoneDoChamado(c)).includes(jid))
      || (c.wa_lid && c.wa_lid === jidCru));

    // Mensagem nossa, mandada pelo celular: entra só se o chamado existe
    // e não for o eco de um envio feito por aqui.
    if (key.fromMe) {
      if (!ch) return;
      // Resposta do plantão (a ponte respondeu com o app fechado).
      if (x.__auto) {
        store.insert('falas', { chamado_id: ch.id, de: 'bot', texto, hora: horaBR(quando), em: quando.getTime(), wa_id: key.id, envio: 'enviada', origem: 'plantao', wa_status: statusGuardado(key.id) || 'servidor' });
        store.update('chamados', ch.id, { triagem: { ...(ch.triagem || {}), done: true, plantao: true } });
        return;
      }
      const eco = store.list('falas').find((f) => f.chamado_id === ch.id && ['nossa', 'bot'].includes(f.de) && !f.wa_id && f.texto === texto);
      if (eco) { store.update('falas', eco.id, { wa_id: key.id, ...(statusGuardado(key.id) ? { wa_status: statusGuardado(key.id) } : {}) }); return; }
      store.insert('falas', { chamado_id: ch.id, de: 'nossa', texto: texto || `[${midia.tipo}]`, hora: horaBR(quando), em: quando.getTime(), wa_id: key.id, envio: 'celular', wa_status: statusGuardado(key.id) || undefined });
      return;
    }

    if (!ch) {
      const cli = lid ? null : clientePorTelefone(num);
      ch = store.insert('chamados', {
        codigo: codigoChamado(), cliente_id: cli?.id || null, contato: x.pushName || '', telefone: lid ? '' : num,
        ...(lid ? { wa_lid: jidCru } : {}),
        assunto: 'Novo contato pelo WhatsApp', prioridade: 'media', canal: 'WhatsApp', status: 'aguardando',
        aberto: `${hojeBR()} ${horaAgora()}`, nao_lidas: 0, responsavel_id: null, tarefa_id: null,
      });
    }
    store.insert('falas', {
      chamado_id: ch.id, de: 'deles', texto: texto || '', hora: horaBR(quando), em: quando.getTime(), wa_id: key.id, wa_jid: jidCru,
      ...(citacao ? { citacao } : {}),
      ...(midia ? { midia: { ...midia, key: { id: key.id, remoteJid: jidCru, fromMe: false } } } : {}),
    });
    const atual = store.get('chamados', ch.id);
    store.update('chamados', ch.id, { status: 'aguardando', nao_lidas: (atual?.nao_lidas || 0) + 1 });
    store.notificar({
      titulo: `WhatsApp de ${quemNoChamado(atual)}`, detalhe: (texto || `[${midia?.tipo}]`).slice(0, 140),
      categoria: 'Suporte', prioridade: 'alta', rota: `whatsapp/${ch.id}`,
    });
  });
}

/* =========================================================
   WHATSAPP — ticks (só no modo ponte: a Evolution avisa por webhook)
   =========================================================
   servidor = 1 tique (chegou no WhatsApp) · entregue = 2 tiques
   (chegou no celular) · lida = azul · erro = o WhatsApp recusou.
   O tique pode chegar antes de a fala saber o id do envio: fica
   guardado e entra quando o id aparece. */
const NIVEL_ACK = { erro: 0, servidor: 1, entregue: 2, lida: 3, tocada: 4 };
const acksSemFala = new Map();
export const statusGuardado = (id) => (id ? acksSemFala.get(id) : undefined);
function aplicarAck(id, status) {
  if (!id || !NIVEL_ACK[status] && status !== 'erro') return;
  const f = store.list('falas').find((x) => x.wa_id === id);
  if (!f) {
    acksSemFala.set(id, status);
    if (acksSemFala.size > 2000) acksSemFala.delete(acksSemFala.keys().next().value);
    return;
  }
  if (f.wa_status && status !== 'erro' && NIVEL_ACK[f.wa_status] >= NIVEL_ACK[status]) return;
  store.update('falas', f.id, { wa_status: status, ...(status === 'erro' ? { envio: 'falhou', erro: 'O WhatsApp recusou a mensagem.' } : {}) });
}
/** Campos de uma fala que acabou de sair (id do envio + tique que já chegou). */
export const saiuComId = (r) => {
  const id = r?.key?.id || r?.id || null;
  return { envio: 'enviada', wa_id: id, ...(modoPonte && id ? { wa_status: statusGuardado(id) || 'servidor' } : {}) };
};

/* Mensagem parada em 1 tique: avisa UMA vez por conversa. Celular do
   cliente desligado é normal; número errado/trocado também dá nisso. */
const RETIDA_MS = 10 * 60000;
export const falaRetida = (f) => f?.wa_status === 'servidor' && Number(f.em) > 0 && Date.now() - Number(f.em) > RETIDA_MS;
function avisarRetidas() {
  const agora = Date.now();
  const paradas = store.list('falas').filter((f) => ['nossa', 'bot'].includes(f.de) && falaRetida(f) && !f.alerta_retida && agora - f.em < 864e5);
  const porChamado = new Map();
  paradas.forEach((f) => { store.update('falas', f.id, { alerta_retida: true }); porChamado.set(f.chamado_id, (porChamado.get(f.chamado_id) || 0) + 1); });
  porChamado.forEach((n, chamadoId) => {
    const ch = store.get('chamados', chamadoId);
    if (!ch) return;
    store.notificar({
      titulo: `WhatsApp para ${quemNoChamado(ch)} ainda não foi entregue`,
      detalhe: `${n} mensagem(ns) com 1 tique há mais de 10 min. O celular do cliente pode estar desligado ou sem internet — se continuar, confira o número.`,
      categoria: 'Suporte', prioridade: 'atencao', rota: `whatsapp/${ch.id}`,
    });
  });
}

/** Atendente abriu a conversa: tique azul para o cliente no que ele mandou. */
export function marcarConversaLida(chamado) {
  if (!chamado || chamado.canal !== 'WhatsApp' || !evolutionReady) return;
  const pendentes = store.list('falas').filter((f) => f.chamado_id === chamado.id && f.de === 'deles' && f.wa_id && f.wa_jid && !f.lida_wa);
  if (!pendentes.length) return;
  pendentes.forEach((f) => store.update('falas', f.id, { lida_wa: true }));
  marcarLidas(pendentes.map((f) => ({ remoteJid: f.wa_jid, id: f.wa_id })));
}

/* =========================================================
   WHATSAPP — saída
   ========================================================= */

/** O que o WhatsApp precisa para citar uma fala (responder a ela). */
function paraCitar(fala, chamado) {
  if (!fala?.wa_id) return null;
  const jid = fala.wa_jid || (telefoneDoChamado(chamado) ? `${toWaNumber(telefoneDoChamado(chamado))}@s.whatsapp.net` : chamado?.wa_lid || '');
  return { id: fala.wa_id, remoteJid: jid, fromMe: fala.de !== 'deles', texto: fala.texto || '' };
}

/** Envia texto num chamado de WhatsApp. A fala aparece na hora
    ("enviando") e muda para enviada/falhou quando a fila responde.
    `citar` (opcional) = a fala que está sendo respondida. `extra` vai
    para a fala (ex.: { encaminhada: true }). */
export function enviarWhatsapp(chamado, texto, citar = null, extra = {}) {
  const tel = destinoWhatsapp(chamado);
  const citacao = citar ? { fala_id: citar.id, wa_id: citar.wa_id || null, texto: citar.texto || (citar.midia ? `[${citar.midia.tipo}]` : '') } : null;
  const fala = store.insert('falas', { chamado_id: chamado.id, de: 'nossa', autor: CURRENT_USER.colaborador_id, texto, hora: horaAgora(), em: Date.now(), envio: evolutionReady ? 'enviando' : 'local', ...(citacao ? { citacao } : {}), ...extra });
  if (!evolutionReady) return Promise.resolve(fala);
  if (!tel) { store.update('falas', fala.id, { envio: 'falhou', erro: 'sem telefone' }); return Promise.reject(new Error('Esse chamado não tem telefone. Vincule um cliente com telefone.')); }
  mudar({ fila: sendQueueSize() + 1 });
  return sendText(tel, texto, paraCitar(citar, chamado), fala.id)
    .then((r) => { store.update('falas', fala.id, saiuComId(r)); return fala; })
    .catch((e) => { store.update('falas', fala.id, { envio: 'falhou', erro: e.message }); throw e; })
    .finally(() => mudar({ fila: sendQueueSize() }));
}

/* O WhatsApp só aceita editar a própria mensagem nos primeiros 15 min. */
export const PRAZO_EDICAO_MS = 15 * 60000;
export const podeEditarWhatsapp = (f) => ['nossa', 'bot'].includes(f?.de) && !!f.wa_id && !f.anexos?.length && !!f.texto && f.envio !== 'falhou'
  && Date.now() - Number(f.saiu_em || f.em) < PRAZO_EDICAO_MS;

/** Edita uma mensagem nossa no WhatsApp e na bolha. */
export async function editarWhatsapp(fala, novoTexto) {
  const ch = store.get('chamados', fala.chamado_id);
  if (!podeEditarWhatsapp(fala)) throw new Error('O WhatsApp só deixa editar nos primeiros 15 minutos.');
  // Edita só o corpo: a assinatura que já saiu continua na mensagem.
  const { quem } = separarAssinatura(fala.texto);
  const completo = quem ? `*${quem}:*\n${novoTexto}` : novoTexto;
  await editarMensagem(destinoWhatsapp(ch), { id: fala.wa_id }, completo);
  store.update('falas', fala.id, { texto: completo, editada: true, texto_original: fala.texto_original || fala.texto });
}

/** Encaminha uma fala (texto ou mídia recebida) para outra conversa de WhatsApp. */
export async function encaminharWhatsapp(fala, destino) {
  if (fala.midia?.key) {
    const tel = destinoWhatsapp(destino);
    if (!tel) throw new Error('Essa conversa não tem telefone.');
    const { base64, mimetype } = await fetchMediaBase64(fala.midia.key);
    const mime = mimetype || fala.midia.mime || 'application/octet-stream';
    const mediatype = mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : 'document';
    const nova = store.insert('falas', { chamado_id: destino.id, de: 'nossa', autor: CURRENT_USER.colaborador_id, texto: fala.texto || '', anexos: [{ index: 0, nome: fala.midia.nome || `${fala.midia.tipo}`, tipo: mime, local: true }], hora: horaAgora(), em: Date.now(), envio: 'enviando', encaminhada: true });
    try {
      const r = await sendMedia(tel, { mediatype, mimetype: mime, fileName: fala.midia.nome || `arquivo.${mime.split('/')[1] || 'bin'}`, caption: fala.texto || '', base64, idem: nova.id });
      store.update('falas', nova.id, saiuComId(r));
    } catch (e) { store.update('falas', nova.id, { envio: 'falhou', erro: e.message }); throw e; }
    return nova;
  }
  if (!fala.texto) throw new Error('Essa mensagem não tem texto para encaminhar.');
  return enviarWhatsapp(destino, semAssinatura(fala.texto), null, { encaminhada: true });
}

/** Reenvia uma fala que falhou. */
export function reenviarWhatsapp(fala) {
  const ch = store.get('chamados', fala.chamado_id);
  store.update('falas', fala.id, { envio: 'enviando', erro: null });
  return sendText(destinoWhatsapp(ch), fala.texto, null, fala.id)
    .then((r) => store.update('falas', fala.id, saiuComId(r)))
    .catch((e) => { store.update('falas', fala.id, { envio: 'falhou', erro: e.message }); throw e; });
}

const lerBase64 = (arquivo) => new Promise((ok, erro) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] || '');
  r.onerror = erro;
  r.readAsDataURL(arquivo);
});

/** Envia um arquivo pelo WhatsApp (imagem, vídeo ou documento). */
export async function enviarArquivoWhatsapp(chamado, arquivo) {
  const tel = destinoWhatsapp(chamado);
  if (!tel) throw new Error('Esse chamado não tem telefone.');
  const mime = arquivo.type || 'application/octet-stream';
  const mediatype = mime.startsWith('image/') ? 'image' : mime.startsWith('video/') ? 'video' : 'document';
  const fala = store.insert('falas', { chamado_id: chamado.id, de: 'nossa', autor: CURRENT_USER.colaborador_id, texto: '', anexos: [{ index: 0, nome: arquivo.name, tipo: arquivo.type, tamanho: arquivo.size, local: true }], hora: horaAgora(), em: Date.now(), envio: 'enviando' });
  try {
    const r = await sendMedia(tel, { mediatype, mimetype: mime, fileName: arquivo.name, base64: await lerBase64(arquivo), idem: fala.id });
    store.update('falas', fala.id, saiuComId(r));
  } catch (e) {
    store.update('falas', fala.id, { envio: 'falhou', erro: e.message });
    throw e;
  }
}

/* =========================================================
   E-MAIL — entrada: todo e-mail vira conversa
   =========================================================
   Como no RainByte: e-mail que chega entra no fio do chamado
   (References/In-Reply-To, ou mesmo remetente + mesmo assunto
   com o chamado aberto) ou abre um chamado novo no canal
   E-mail. O que saiu (pelo app ou pelo webmail) vira a bolha
   do nosso lado. A citação ("Em ... escreveu:") é cortada e
   fica guardada para "ver mensagem original". */
const PASTA_DA_CAIXA = { INBOX: 'entrada', sent: 'enviados', spam: 'spam' };
const JANELA_EMAIL_DIAS = 7;           // e-mail mais antigo que isso não abre conversa sozinho
const normId = (x) => String(x || '').replace(/[<>]/g, '').trim().toLowerCase();
const normAssunto = (x) => String(x || '').replace(/^((re|res|enc|fwd?|rv|tr)\s*:\s*)+/i, '').trim().toLowerCase();
const anexosDe = (m, box) => (m.attachments || []).map((a) => ({ index: a.index, nome: a.filename, tipo: a.contentType, tamanho: a.size, uid: m.uid, box: m.box || box }));

/** Remetente automático (não abre conversa): noreply, mailer-daemon… */
export const remetenteAutomatico = (email) => /(no-?reply|nao-?responda|naoresponda|mailer-daemon|postmaster|bounce|notifica[cç][aã]o?es?)@/i.test(String(email || ''));

/** Corta a citação da resposta. Cada cliente de e-mail marca de um
    jeito; corta no marcador que aparecer primeiro. */
export function semCitacao(txt) {
  let s = String(txt || '').replace(/\r\n/g, '\n');
  const MARCAS = [
    /(^|\s)(On|Em)\s[\s\S]{8,400}?(wrote|escreveu)\s*:/i,
    /_{5,}/,
    /(^|\s)(De|From)\s*:\s*[\s\S]{0,300}?(Enviad[ao](\s+em)?|Sent)\s*:/i,
    /(^|\n)\s*-{2,}\s*(Mensagem original|Original Message|Forwarded message)/i,
  ];
  let corte = -1;
  MARCAS.forEach((re) => { const m = s.match(re); if (m && m.index > 0 && (corte < 0 || m.index < corte)) corte = m.index; });
  if (corte > 0) s = s.slice(0, corte);
  s = s.split('\n').filter((l) => !/^\s*>/.test(l)).join('\n');
  return s.replace(/\n{3,}/g, '\n\n').trim() || String(txt || '').trim();
}

function paraRegistro(m, caixa) {
  const d = new Date(m.date || Date.now());
  return {
    msg_id: m.id || `${caixa}:${m.uid}`, origem: 'imap', uid: m.uid, box: m.box || caixa, pasta: PASTA_DA_CAIXA[caixa] || 'arquivo',
    de: m.from || '', de_nome: m.fromName || m.from || '', para: m.to || '', assunto: m.subject || '(sem assunto)',
    corpo: String(m.text || '').slice(0, 20000), data: dataBR(d), hora: horaBR(d), em: d.getTime(),
    lido: caixa === 'INBOX' ? Boolean(m.seen) : true, respondido: Boolean(m.answered),
    in_reply_to: m.inReplyTo || '', referencias: Array.isArray(m.references) ? m.references.slice(-10) : [],
    anexos: anexosDe(m, caixa),
  };
}

/* Fala a partir do e-mail: texto limpo + original guardado. */
function falaDoEmail(e, de) {
  const limpo = semCitacao(e.corpo);
  return {
    de, texto: limpo, ...(limpo !== String(e.corpo || '').trim() ? { texto_completo: e.corpo } : {}),
    hora: e.hora, em: e.em, msg_id: e.msg_id, assunto: e.assunto, ...(e.anexos?.length ? { anexos: e.anexos } : {}),
  };
}

/* Qual chamado de e-mail é o dono deste e-mail? */
function chamadoDoFio(e, contato) {
  const fio = [e.in_reply_to, ...(e.referencias || [])].filter(Boolean).map(normId);
  const falas = store.list('falas');
  if (fio.length) {
    const f = falas.find((x) => x.msg_id && fio.includes(normId(x.msg_id)));
    if (f) return store.get('chamados', f.chamado_id);
    const em = store.list('emails').find((x) => x.chamado_id && fio.includes(normId(x.msg_id)));
    if (em) return store.get('chamados', em.chamado_id);
  }
  const alvo = String(contato || '').toLowerCase();
  return store.list('chamados').find((c) => c.canal === 'E-mail' && c.status !== 'resolvido'
    && alvo && String(c.email || '').toLowerCase().split(/[,\s]+/).some((x) => x && alvo.includes(x))
    && normAssunto(c.assunto) === normAssunto(e.assunto)) || null;
}

function ingerirRecebido(e) {
  if (remetenteBloqueado(e.de)) return null;
  const jaTem = store.list('falas').some((f) => f.msg_id && normId(f.msg_id) === normId(e.msg_id));
  if (jaTem) return null;
  let ch = chamadoDoFio(e, e.de);
  if (!ch) {
    if (remetenteAutomatico(e.de) || Date.now() - e.em > JANELA_EMAIL_DIAS * 864e5) return null;
    const cli = clientePorEmail(e.de);
    const ra = /reclameaqui\.com|hugme|reclame\s*aqui/i.test(`${e.de} ${e.de_nome} ${e.assunto}`);
    ch = store.insert('chamados', {
      codigo: codigoChamado(), cliente_id: cli?.id || null, contato: e.de_nome, email: e.de,
      assunto: e.assunto || '(sem assunto)', prioridade: ra ? 'alta' : 'media', canal: 'E-mail', status: 'aguardando',
      categoria: ra ? 'Reclame Aqui' : '', aberto: `${e.data} ${e.hora}`, nao_lidas: 0, responsavel_id: null, tarefa_id: null,
    });
  }
  store.insert('falas', { chamado_id: ch.id, ...falaDoEmail(e, 'deles') });
  const atual = store.get('chamados', ch.id);
  // Cliente respondeu num chamado resolvido → reabre NA FILA (sem dono, alguém assume).
  store.update('chamados', ch.id, { status: 'aguardando', nao_lidas: (atual?.nao_lidas || 0) + 1, ...(atual?.status === 'resolvido' ? { assumido: false, fechado_em: null } : {}) });
  store.update('emails', e.id, { chamado_id: ch.id });
  return atual;
}

function ingerirEnviado(e) {
  if (store.list('falas').some((f) => f.msg_id && normId(f.msg_id) === normId(e.msg_id))) return;
  const ch = chamadoDoFio(e, e.para);
  if (!ch) return;
  store.update('emails', e.id, { chamado_id: ch.id });
  // Saiu pelo app: a bolha já existe — só ganha o id do servidor.
  const nz = (x) => String(x || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const limpo = nz(semCitacao(e.corpo));
  const local = store.list('falas').find((f) => f.chamado_id === ch.id && f.de === 'nossa' && !f.msg_id && nz(f.texto) && limpo.startsWith(nz(f.texto)));
  if (local) { store.update('falas', local.id, { msg_id: e.msg_id, envio: 'enviada' }); return; }
  store.insert('falas', { chamado_id: ch.id, ...falaDoEmail(e, 'nossa'), envio: 'webmail' });
}

let primeiraVarredura = true;
async function sincronizarCaixa(caixa) {
  const lista = await fetchEmails(caixa);
  const regs = lista.map((m) => paraRegistro(m, caixa));
  store.mesclar('emails', regs, 'msg_id', { limite: 500, texto: caixa === 'INBOX' ? 'recebeu {n} e-mail(s) pelo IMAP' : '' });

  // Sumiu da entrada (arquivado ou movido no webmail) → sai daqui também.
  if (caixa === 'INBOX' && regs.length) {
    const ids = new Set(regs.map((r) => r.msg_id));
    const maisAntigo = Math.min(...regs.map((r) => r.em));
    store.list('emails')
      .filter((e) => e.origem === 'imap' && e.pasta === 'entrada' && e.em >= maisAntigo && !ids.has(e.msg_id))
      .forEach((e) => store.update('emails', e.id, { pasta: 'arquivo' }));
  }

  // Do mais antigo ao mais novo, para o fio nascer na ordem certa.
  const porId = new Map(store.list('emails').map((e) => [e.msg_id, e]));
  const doLote = regs.map((r) => porId.get(r.msg_id)).filter(Boolean).sort((a, b) => a.em - b.em);
  let novos = 0;
  doLote.forEach((e) => {
    if (caixa === 'INBOX') {
      const ch = ingerirRecebido(e);
      if (ch) {
        novos += 1;
        if (!primeiraVarredura) {
          store.notificar({ titulo: `E-mail de ${e.de_nome}`, detalhe: e.assunto, categoria: 'Suporte', prioridade: 'alta', rota: `atendimento/${ch.id}` });
        }
      }
    } else if (caixa === 'sent') ingerirEnviado(e);
  });
  return novos;
}

let emCurso = null;
export function sincronizarEmails({ todas = false } = {}) {
  if (!mailReady || estado.mail !== 'open') return Promise.resolve(0);
  /* Só a aba líder transforma e-mail em conversa: com duas abas abertas,
     as duas criavam a mesma conversa ao mesmo tempo (duplicata). */
  if (!souLider()) return Promise.resolve(0);
  if (emCurso) return emCurso;
  emCurso = (async () => {
    try {
      let n = await sincronizarCaixa('INBOX');
      if (todas) { await sincronizarCaixa('sent'); await sincronizarCaixa('spam'); }
      primeiraVarredura = false;
      mudar({ mailSync: Date.now() });
      return n;
    } finally { emCurso = null; }
  })();
  return emCurso;
}

/* =========================================================
   E-MAIL — saída e ações
   ========================================================= */

/** Envia e-mail (novo ou resposta). Guarda a cópia em Enviados com o
    mesmo Message-ID do servidor, então a varredura não duplica. */
export async function enviarEmail({ para, assunto, texto, emResposta = null, chamadoId = null, anexos = [] }) {
  const base = { pasta: 'enviados', de: estado.conta || 'você', de_nome: 'Você', para, assunto, corpo: texto, data: hojeBR(), hora: horaAgora(), em: Date.now(), lido: true, respondido: false, chamado_id: chamadoId };
  if (!mailReady) return store.insert('emails', base);
  const refs = emResposta ? [...(emResposta.referencias || []), emResposta.msg_id].filter(Boolean) : undefined;
  const r = await sendEmail({
    to: para, subject: assunto, text: texto, inReplyTo: emResposta?.msg_id || undefined, references: refs,
    attachments: anexos.length ? anexos : undefined,
  });
  if (emResposta?.id) store.update('emails', emResposta.id, { respondido: true, lido: true });
  return store.insert('emails', { ...base, origem: 'imap', msg_id: r?.messageId || undefined });
}

/* O e-mail do cliente mais recente no fio (para responder nele). */
function ultimoDoCliente(chamado) {
  const fala = store.list('falas').filter((f) => f.chamado_id === chamado.id && f.de === 'deles' && f.msg_id).sort((a, b) => (b.em || 0) - (a.em || 0))[0];
  if (!fala) return null;
  const email = store.list('emails').find((e) => normId(e.msg_id) === normId(fala.msg_id));
  return email || { msg_id: fala.msg_id, assunto: fala.assunto || chamado.assunto, referencias: [], de: chamado.email };
}

/** Responde um chamado de e-mail no mesmo fio. `anexos` são File. */
export async function responderChamadoPorEmail(chamado, texto, arquivos = []) {
  const doFio = ultimoDoCliente(chamado);
  const para = doFio?.de || chamado.email || (chamado.cliente_id && store.get('clientes', chamado.cliente_id)?.email);
  const fala = store.insert('falas', {
    chamado_id: chamado.id, de: 'nossa', autor: CURRENT_USER.colaborador_id, texto, hora: horaAgora(), em: Date.now(),
    envio: mailReady ? 'enviando' : 'local',
    ...(arquivos.length ? { anexos: arquivos.map((a, i) => ({ index: i, nome: a.name, tipo: a.type, tamanho: a.size, local: true })) } : {}),
  });
  if (!mailReady) return fala;
  if (!para) { store.update('falas', fala.id, { envio: 'falhou', erro: 'sem e-mail de destino' }); throw new Error('Essa conversa não tem e-mail de destino.'); }
  try {
    const base = doFio?.assunto || chamado.assunto;
    const assunto = /^re:/i.test(base) ? base : `Re: ${base}`;
    const anexos = await Promise.all(arquivos.map(async (a) => ({ filename: a.name, contentType: a.type || 'application/octet-stream', contentBase64: await lerBase64(a) })));
    const enviado = await enviarEmail({ para, assunto, texto: texto || '(arquivo em anexo)', emResposta: doFio, chamadoId: chamado.id, anexos });
    store.update('falas', fala.id, { envio: 'enviada', msg_id: enviado?.msg_id || null });
  } catch (e) {
    store.update('falas', fala.id, { envio: 'falhou', erro: e.message });
    throw e;
  }
  return fala;
}

/** Reenvia uma fala de e-mail que falhou (mesma bolha). */
export async function reenviarEmail(fala) {
  const ch = store.get('chamados', fala.chamado_id);
  const doFio = ultimoDoCliente(ch);
  const para = doFio?.de || ch.email || (ch.cliente_id && store.get('clientes', ch.cliente_id)?.email);
  store.update('falas', fala.id, { envio: 'enviando', erro: null });
  try {
    const base = doFio?.assunto || ch.assunto;
    const enviado = await enviarEmail({ para, assunto: /^re:/i.test(base) ? base : `Re: ${base}`, texto: fala.texto, emResposta: doFio, chamadoId: ch.id });
    store.update('falas', fala.id, { envio: 'enviada', msg_id: enviado?.msg_id || null });
  } catch (e) {
    store.update('falas', fala.id, { envio: 'falhou', erro: e.message });
    throw e;
  }
}

/** Marca lido no servidor (o store já mudou). */
export function marcarLido(email, lido = true) {
  store.update('emails', email.id, { lido });
  if (mailReady && email.origem === 'imap' && email.uid) flagEmail({ uid: email.uid, box: email.box, seen: lido }).catch(() => {});
}

/** Move no servidor e reflete no store. destino: archive · spam · inbox · trash */
export async function moverEmail(email, destino) {
  const pasta = { archive: 'arquivo', spam: 'spam', inbox: 'entrada', trash: 'lixeira' }[destino];
  if (mailReady && email.origem === 'imap' && email.uid) {
    const r = await moveEmail({ uid: email.uid, box: email.box, to: destino });
    store.update('emails', email.id, { pasta, uid: r?.newUid || email.uid, box: destino === 'inbox' ? 'INBOX' : destino });
  } else {
    store.update('emails', email.id, { pasta });
  }
}

/** E-mail que ficou de fora (antigo ou automático) vira conversa à mão. */
export function emailViraChamado(email) {
  const cli = clientePorEmail(email.de);
  const ch = store.insert('chamados', {
    codigo: codigoChamado(), cliente_id: cli?.id || null, contato: cli ? '' : email.de_nome, email: email.de,
    assunto: email.assunto, prioridade: 'media', canal: 'E-mail', status: 'aguardando',
    aberto: `${email.data} ${email.hora}`, nao_lidas: 1, responsavel_id: CURRENT_USER.colaborador_id, assumido: true, tarefa_id: null,
  });
  store.insert('falas', { chamado_id: ch.id, ...falaDoEmail({ ...email, em: email.em || Date.now() }, 'deles') });
  store.update('emails', email.id, { chamado_id: ch.id });
  return ch;
}

/* =========================================================
   LAÇO PRINCIPAL
   ========================================================= */
let iniciado = false;
export function iniciarSincronia() {
  if (iniciado) return;
  iniciado = true;
  iniciarOrcaone(souLider);

  if (evolutionReady && modoPonte) iniciarPonte();
  if (evolutionReady && !modoPonte) {
    let volta = 0;
    const tickWa = async () => {
      volta += 1;
      if (volta === 1 || volta % 4 === 0 || estado.wa !== 'open') mudar({ wa: await connectionState() });
      if (estado.wa !== 'open' || document.hidden || !souLider()) return;
      ingerirWhatsapp(await findMessages(null, 60));
      mudar({ waSync: Date.now(), fila: sendQueueSize() });
    };
    tickWa();
    setInterval(tickWa, 4000);
  }

  if (mailReady) {
    let cancelarSse = () => {};
    let espera = null;
    const tickMail = async () => {
      const s = await mailState();
      const antes = estado.mail;
      mudar({ mail: s.estado, conta: s.conta || estado.conta });
      if (s.estado === 'open' && antes !== 'open') {
        await sincronizarEmails({ todas: true });
        cancelarSse();
        cancelarSse = subscribeEmails(() => { clearTimeout(espera); espera = setTimeout(() => sincronizarEmails(), 800); });
      }
      if (s.estado !== 'open') { cancelarSse(); cancelarSse = () => {}; }
    };
    tickMail();
    setInterval(tickMail, 30000);
    setInterval(() => sincronizarEmails(), 60000);
    setInterval(() => sincronizarEmails({ todas: true }), 300000);
  }
}

/* =========================================================
   WHATSAPP PELA PONTE — cursor + SSE
   =========================================================
   A ponte guarda tudo o que chegou (inclusive com o app fechado).
   O app pede "o que veio depois do meu cursor" quando a ponte avisa
   (SSE) e, por garantia, a cada 20 s. Só a aba líder ingere (duas
   abas não criam o mesmo chamado); o cursor fica no navegador. */
const CHAVE_CURSOR = 'rbneo_wa_cursor';
const lerCursor = () => { try { return Number(localStorage.getItem(CHAVE_CURSOR)) || 0; } catch { return 0; } };
/* Primeira vez NESTE navegador (nunca sincronizou): só a última hora. */
const primeiraVez = () => { try { return localStorage.getItem(CHAVE_CURSOR) === null; } catch { return false; } };
const gravarCursor = (n) => { try { localStorage.setItem(CHAVE_CURSOR, String(n)); } catch { /* segue em memória */ } };
let puxando = null;
export function puxarDaPonte() {
  if (!modoPonte || !souLider()) return Promise.resolve(0);
  if (puxando) return puxando;
  puxando = (async () => {
    let novos = 0;
    try {
      for (let volta = 0; volta < 20; volta += 1) {
        const cursor = lerCursor();
        // Primeira vez neste navegador: só a última hora (não ressuscita o passado).
        const lote = await buscarEventos(cursor, primeiraVez() ? Date.now() / 1000 - 3600 : 0);
        const msgs = [];
        (lote.eventos || []).forEach((ev) => {
          if (ev.t === 'msg' && ev.raw) msgs.push(ev.auto ? { ...ev.raw, __auto: true } : ev.raw);
          else if (ev.t === 'conexao' && ev.estado) mudar({ wa: ev.estado });
        });
        if (msgs.length) { const antes = store.list('falas').length; ingerirWhatsapp(msgs, { janela: false }); novos += store.list('falas').length - antes; }
        (lote.eventos || []).filter((ev) => ev.t === 'ack').forEach((ev) => aplicarAck(ev.id, ev.status));
        gravarCursor(lote.ultimo || cursor);
        if (!lote.mais) break;
      }
      mudar({ waSync: Date.now(), fila: sendQueueSize() });
    } catch { /* ponte fora: o estado mostra */ } finally { puxando = null; }
    return novos;
  })();
  return puxando;
}

/** Lista que o plantão não deve responder: bloqueados e quem pediu opt-out. */
function silenciados() {
  const cfgS = store.settings().suporte || {};
  const nums = [
    ...(cfgS.bloqueadosWa || []).map((b) => b.numero),
    ...store.list('clientes').filter((c) => c.opt_out_wa && c.telefone).map((c) => c.telefone),
    ...store.list('chamados').filter((c) => c.opt_out && c.telefone).map((c) => c.telefone),
  ];
  return [...new Set(nums.map(digitos).filter(Boolean))];
}
/** Manda para a ponte a configuração do plantão (Horário de atendimento). */
export function enviarPlantao() {
  if (!modoPonte) return Promise.resolve(null);
  const h = horarioAtendimento();
  return configurarPlantao({ ativo: h.plantaoOn, texto: h.plantaoTexto, horas: h.plantaoHoras, silenciar: silenciados() });
}

/* Carteira para o push: com "só os próprios atendimentos" ligado, a ponte
   avisa WhatsApp de conversa com dono só ao dono (e a quem vê tudo). */
let ultimaCarteira = '';
export function enviarCarteira() {
  if (!modoPonte || !souLider()) return Promise.resolve(null);
  const ativo = (store.settings().suporte || {}).soOsMeus === true;
  const donos = {};
  if (ativo) {
    store.list('chamados').filter((c) => c.canal === 'WhatsApp' && c.status !== 'resolvido' && c.responsavel_id
      && (c.assumido === true || (c.assumido == null && c.responsavel_id))).forEach((c) => {
      const tel = telefoneDoChamado(c);
      if (tel) waCandidates(tel).forEach((j) => { donos[j.replace(/@.*/, '')] = c.responsavel_id; });
      if (c.wa_lid) donos[c.wa_lid] = c.responsavel_id;
    });
  }
  const corpo = { ativo, donos, verTodos: ativo ? colaboradoresCom('atendimento:ver_todos') : [] };
  const assinatura = JSON.stringify(corpo);
  if (assinatura === ultimaCarteira) return Promise.resolve(null);
  ultimaCarteira = assinatura;
  return chamarPonte('POST', '/push/carteira', corpo).catch(() => { ultimaCarteira = ''; return null; });
}

function iniciarPonte() {
  let espera = null;
  const pedir = () => { clearTimeout(espera); espera = setTimeout(() => puxarDaPonte(), 300); };
  const verEstado = async () => {
    const e = await estadoDaPonte();
    mudar({ wa: e.estado || 'unknown', fila: sendQueueSize(), ponte: e.estado === 'semponte' ? null : { online: e.online, webhook: e.webhook, versao: e.versao, ponte: e.ponte || '', plantao: e.plantao } });
  };
  verEstado().then(() => { puxarDaPonte(); enviarPlantao().then(verEstado); enviarCarteira(); });
  // Assumiu, transferiu, encerrou, mudou a configuração: a ponte sabe logo de quem é cada conversa.
  let esperaCarteira = null;
  const carteiraDepois = () => { clearTimeout(esperaCarteira); esperaCarteira = setTimeout(() => enviarCarteira(), 1500); };
  store.subscribe('chamados', carteiraDepois);
  store.subscribe('settings', carteiraDepois);
  assinarEventos((ev) => { if (ev?.tipo === 'novo' || ev?.tipo === 'oi') pedir(); });
  let volta = 0;
  let eraLider = false;
  setInterval(() => {
    volta += 1;
    const lider = souLider();                     // renova a liderança
    if (lider && !eraLider) puxarDaPonte();       // acabou de assumir: busca já
    eraLider = lider;
    if (volta % 3 === 0) verEstado();             // 15 s
    if (volta % 4 === 0) puxarDaPonte();          // 20 s, por garantia
    if (volta % 12 === 0) { avisarRetidas(); enviarPlantao(); enviarCarteira(); }   // 1 min
  }, 5000);
}

/** Re-checa já (botão "Verificar agora"). */
export async function verificarAgora() {
  if (evolutionReady) mudar({ wa: await connectionState() });
  if (modoPonte) await puxarDaPonte();
  if (mailReady) {
    const s = await mailState();
    mudar({ mail: s.estado, conta: s.conta || estado.conta });
    if (s.estado === 'open') await sincronizarEmails({ todas: true });
  }
}

export { toWaNumber, digitos };
