import { useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { Keyboard } from '@capacitor/keyboard';
import { store, CURRENT_USER } from '../dados/store.js';
import { chamarPonte, modoPonte, waCandidates } from './evolution.js';
import { puxarDaPonte } from './sincronia.js';
import { aparelhoId } from './pushEnviar.js';

/* =========================================================
   APP DO CELULAR (Capacitor) — Android e iPhone
   =========================================================
   O mesmo React roda dentro do app nativo. Aqui fica só o que o
   app tem e o navegador não:

     • push: pede permissão, registra o aparelho na ponte (token do
       FCM no Android, do APNs no iPhone) e, ao tocar na notificação,
       abre a conversa/tela certa;
     • presença: enquanto o app está na tela, a ponte não manda push
       para este aparelho (o aviso já aparece dentro do app);
     • botão "voltar" do Android: fecha a camada de cima (modal,
       ficha) e, na Início, minimiza o app;
     • barra de status, teclado e tela de abertura.

   No navegador nada disso roda (noApp = false).
   ========================================================= */

export const noApp = Capacitor.isNativePlatform();
export const plataforma = Capacitor.getPlatform();   // 'android' | 'ios' | 'web'

const CHAVE_PREFS = 'rbneo_push_prefs';
const CHAVE_PEDIU = 'rbneo_push_pediu';
export const CATEGORIAS_PUSH = [
  { id: 'whatsapp', nome: 'WhatsApp', ajuda: 'Mensagem nova de cliente no WhatsApp.' },
  { id: 'email', nome: 'E-mail do suporte', ajuda: 'E-mail novo na caixa do suporte.' },
  { id: 'conversas', nome: 'Conversas e chamados', ajuda: 'Atendimento passado para você e @menções nas conversas.' },
  { id: 'chat', nome: 'Chat do time', ajuda: 'Mensagem direta e @menção no chat interno.' },
  { id: 'tarefas', nome: 'Tarefas e projetos', ajuda: 'Card ou tarefa que chegou para você.' },
  { id: 'sistema', nome: 'Avisos do sistema', ajuda: 'Integrações, prazos e avisos gerais.' },
];

/* ---------- estado observável (tela de Configurações) ---------- */
let estado = { permissao: noApp ? 'verificando' : 'web', token: '', registrado: false, erro: '' };
const ouvintes = new Set();
const mudar = (p) => { estado = { ...estado, ...p }; ouvintes.forEach((f) => f()); };
export const useCelular = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f); }, () => estado);

export function preferenciasPush() {
  const base = { categorias: Object.fromEntries(CATEGORIAS_PUSH.map((c) => [c.id, true])), mostrarTexto: true };
  try { const s = JSON.parse(localStorage.getItem(CHAVE_PREFS) || 'null'); return s ? { ...base, ...s, categorias: { ...base.categorias, ...(s.categorias || {}) } } : base; } catch { return base; }
}
export async function salvarPreferenciasPush(p) {
  const nova = { ...preferenciasPush(), ...p };
  try { localStorage.setItem(CHAVE_PREFS, JSON.stringify(nova)); } catch { /* segue */ }
  if (estado.registrado) await chamarPonte('POST', '/push/preferencias', { aparelho_id: aparelhoId(), categorias: nova.categorias, mostrarTexto: nova.mostrarTexto }).catch(() => null);
  return nova;
}

/* ---------- registro na ponte ---------- */
const nomeDoAparelho = () => `${CURRENT_USER.nome || 'Alguém'} · ${plataforma === 'ios' ? 'iPhone' : 'Android'}`;
async function registrar(token) {
  if (!modoPonte) { mudar({ token, registrado: false, erro: 'O app não tem a ponte do WhatsApp configurada (VITE_WABRIDGE_URL).' }); return; }
  const p = preferenciasPush();
  try {
    await chamarPonte('POST', '/push/registrar', {
      aparelho_id: aparelhoId(), token, plataforma, colaborador_id: CURRENT_USER.colaborador_id || '', nome: nomeDoAparelho(),
      categorias: p.categorias, mostrarTexto: p.mostrarTexto,
    });
    mudar({ token, registrado: true, erro: '' });
  } catch (e) { mudar({ token, registrado: false, erro: `A ponte não respondeu: ${e.message}` }); }
}

/* ---------- presença: app na tela = sem push ---------- */
let pulso = null;
function presenca(ativo) {
  clearInterval(pulso);
  const mandar = () => estado.registrado && chamarPonte('POST', '/push/presenca', { aparelho_id: aparelhoId(), ativo }).catch(() => null);
  mandar();
  if (ativo) pulso = setInterval(mandar, 45000);
}

/* ---------- tocar na notificação: abre o lugar certo ---------- */
function chamadoDoWhatsapp(jid, numero) {
  const alvo = String(jid || '');
  const n = String(numero || alvo).replace(/@.*/, '');
  return store.list('chamados').filter((c) => c.canal === 'WhatsApp').sort((a, b) => Number(a.status === 'resolvido') - Number(b.status === 'resolvido'))
    .find((c) => (c.wa_lid && c.wa_lid === alvo) || (c.telefone && n && waCandidates(c.telefone).includes(`${n}@s.whatsapp.net`)));
}
async function abrir(dados, onIr) {
  const d = dados || {};
  if (d.categoria === 'whatsapp' || d.wa_jid) {
    let ch = chamadoDoWhatsapp(d.wa_jid, d.numero);
    if (!ch) { await puxarDaPonte().catch(() => null); ch = chamadoDoWhatsapp(d.wa_jid, d.numero); }
    onIr(ch ? `whatsapp/${ch.id}` : 'whatsapp');
    return;
  }
  if (d.rota) onIr(String(d.rota).replace(/^#?\/?/, ''));
}

/** Pede a permissão (Android 13+ e iPhone perguntam uma vez) e registra. */
export async function pedirPermissaoPush() {
  if (!noApp) return 'web';
  let p = await PushNotifications.checkPermissions();
  if (p.receive === 'prompt' || p.receive === 'prompt-with-rationale') p = await PushNotifications.requestPermissions();
  try { localStorage.setItem(CHAVE_PEDIU, '1'); } catch { /* segue */ }
  mudar({ permissao: p.receive });
  if (p.receive === 'granted') await PushNotifications.register();
  return p.receive;
}

export const testarPush = () => chamarPonte('POST', '/push/teste', { aparelho_id: aparelhoId() });
export const aparelhosDaPonte = () => chamarPonte('POST', '/push/aparelhos', {});

/** Liga o app nativo (chamado uma vez, na moldura). */
let iniciado = false;
export async function iniciarCelular({ onIr, onAviso }) {
  if (!noApp || iniciado) return;
  iniciado = true;
  document.documentElement.classList.add('no-app', `no-app-${plataforma}`);

  try { await StatusBar.setStyle({ style: Style.Light }); } catch { /* sem barra (iPad em tela cheia) */ }
  try { if (plataforma === 'android') await StatusBar.setBackgroundColor({ color: '#eef7ff' }); } catch { /* segue */ }
  try { await Keyboard.setAccessoryBarVisible({ isVisible: false }); } catch { /* só iPhone */ }
  SplashScreen.hide().catch(() => {});

  // Voltar do Android: a camada de cima (modal/ficha) usa o histórico; na Início, minimiza.
  App.addListener('backButton', () => {
    const h = window.location.hash || '#/inicio';
    if (h === '#/inicio' || h === '#/' || h === '#') App.minimizeApp().catch(() => App.exitApp());
    else window.history.back();
  });
  App.addListener('appStateChange', ({ isActive }) => {
    presenca(isActive);
    if (isActive) puxarDaPonte().catch(() => null);   // voltou: traz o que chegou
  });

  // Canais do Android (som/importância). O id "mensagens" é o que a ponte usa.
  if (plataforma === 'android') {
    await PushNotifications.createChannel({ id: 'mensagens', name: 'Mensagens e conversas', description: 'WhatsApp, e-mail, chat do time e atendimentos', importance: 5, visibility: 1, vibration: true }).catch(() => {});
    await PushNotifications.createChannel({ id: 'avisos', name: 'Avisos do sistema', importance: 3, visibility: 1 }).catch(() => {});
  }

  PushNotifications.addListener('registration', (t) => registrar(t.value));
  PushNotifications.addListener('registrationError', (e) => mudar({ erro: `O celular não liberou o push: ${e.error || e}` }));
  // Com o app aberto o sistema não mostra o banner: vira aviso dentro do app.
  PushNotifications.addListener('pushNotificationReceived', (n) => {
    const d = n.data || {};
    onAviso({ texto: `${n.title || 'AstraBytes'}${n.body ? `: ${String(n.body).slice(0, 80)}` : ''}`, acao: { rotulo: 'Abrir', onClick: () => abrir(d, onIr) } });
  });
  PushNotifications.addListener('pushNotificationActionPerformed', (a) => abrir(a.notification?.data || {}, onIr));

  const p = await PushNotifications.checkPermissions().catch(() => ({ receive: 'denied' }));
  mudar({ permissao: p.receive });
  if (p.receive === 'granted') PushNotifications.register().catch(() => {});
  else {
    // Primeira vez: pergunta sozinho depois de abrir (uma vez só; depois, pela tela de Configurações).
    let jaPediu = false;
    try { jaPediu = localStorage.getItem(CHAVE_PEDIU) === '1'; } catch { /* segue */ }
    if (!jaPediu && p.receive !== 'denied') setTimeout(() => pedirPermissaoPush().catch(() => {}), 2500);
  }
  presenca(true);

  // Trocou de pessoa (login) neste aparelho: a ponte passa a avisar a pessoa certa.
  let quem = CURRENT_USER.colaborador_id;
  setInterval(() => {
    if (CURRENT_USER.colaborador_id !== quem && estado.registrado && estado.token) { quem = CURRENT_USER.colaborador_id; registrar(estado.token); }
  }, 30000);
}
