import { store, registrar, CURRENT_USER } from './store.js';

/* =========================================================
   SESSÕES — quem entrou, quando saiu, quanto ficou
   =========================================================
   Uma sessão por aba aberta do AstraBytes (o "sessions" do
   RainByte). Grava na coleção `sessoes`:

     { id, quem, colaborador_id, inicio, ultimo_sinal, fim,
       status: 'ativa' | 'encerrada',
       motivo_fim: 'saiu' | 'fechou' | 'sem sinal',
       duracao_ms, ocioso_ms, telas, dispositivo, navegador, sistema }

   E deixa na Auditoria (categoria 'auth'): entrou · saiu ·
   ficou parado · voltou. A navegação (abriu / saiu da tela, com
   o tempo em cada uma) é gravada pela moldura (main.jsx).

   • Sinal de vida a cada minuto (ultimo_sinal, duracao_ms).
   • Parado = 5 min sem mexer em teclado, mouse ou toque.
   • Aba fechada: fecha a sessão no `pagehide`. Se o navegador
     morrer sem avisar, a próxima abertura fecha as sessões
     "ativas" sem sinal há mais de 3 min, com o último sinal
     como fim (motivo "sem sinal").
   ========================================================= */

const SINAL_MS = 60000;
const PARADO_MS = 5 * 60000;
const SEM_SINAL_MS = 3 * 60000;
const CHAVE_ABA = 'rbneo_sessao_aba';

let atual = null;          // id da sessão desta aba
let ultimoMovimento = Date.now();
let paradoDesde = null;    // quando ficou parado (ms) — null = ativo
let ocioso = 0;
let telas = 0;
let timer = null;

function aparelho() {
  const ua = navigator.userAgent || '';
  const toque = navigator.maxTouchPoints > 0;
  const dispositivo = /iPad|Tablet/i.test(ua) || (toque && /Macintosh/.test(ua)) ? 'Tablet'
    : /Mobi|Android|iPhone/i.test(ua) ? 'Celular' : 'Computador';
  const navegador = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome'
    : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  const sistema = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iOS/.test(ua) ? 'iOS'
    : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  const app = window.matchMedia?.('(display-mode: standalone)').matches ? ' (app instalado)' : '';
  return { dispositivo: dispositivo + app, navegador, sistema };
}

const agoraIso = () => new Date().toISOString();

function oziosoAte(agora = Date.now()) {
  return ocioso + (paradoDesde ? agora - paradoDesde : 0);
}

function sinal() {
  if (!atual) return;
  const s = store.get('sessoes', atual);
  if (!s) return;
  const agora = Date.now();
  // Ficou parado? (sem mexer há PARADO_MS)
  if (!paradoDesde && agora - ultimoMovimento >= PARADO_MS) {
    paradoDesde = ultimoMovimento + PARADO_MS;
    registrar({ categoria: 'auth', acao: 'parado', sessao: atual, texto: 'ficou parado (sem mexer no sistema)' });
  }
  store.update('sessoes', atual, {
    ultimo_sinal: agoraIso(),
    duracao_ms: agora - new Date(s.inicio).getTime(),
    ocioso_ms: oziosoAte(agora),
    telas,
  });
}

function mexeu() {
  const agora = Date.now();
  if (paradoDesde) {
    const parado = agora - paradoDesde;
    ocioso += parado;
    paradoDesde = null;
    const min = Math.round(parado / 60000);
    registrar({ categoria: 'auth', acao: 'voltou', sessao: atual, duracao_ms: parado, texto: `voltou depois de ${min} min parado` });
  }
  ultimoMovimento = agora;
}

/** Fecha sessões desta pessoa que ficaram "ativas" sem sinal (navegador morto). */
function fecharOrfas() {
  const limite = Date.now() - SEM_SINAL_MS;
  store.list('sessoes')
    .filter((s) => s.status === 'ativa' && s.id !== atual && s.colaborador_id === CURRENT_USER.colaborador_id)
    .filter((s) => new Date(s.ultimo_sinal || s.inicio).getTime() < limite)
    .forEach((s) => {
      const fim = s.ultimo_sinal || s.inicio;
      store.update('sessoes', s.id, { status: 'encerrada', motivo_fim: 'sem sinal', fim, duracao_ms: new Date(fim).getTime() - new Date(s.inicio).getTime() });
    });
}

/** Começa (ou retoma, ao recarregar a mesma aba) a sessão. Chamar uma vez, depois da entrada. */
export function iniciarSessao() {
  if (atual || typeof window === 'undefined') return atual;
  let doAba = null;
  try { doAba = sessionStorage.getItem(CHAVE_ABA); } catch { /* sem sessionStorage */ }
  const existente = doAba && store.get('sessoes', doAba);
  // Recarregar a página fecha no pagehide e reabre aqui: continua a mesma sessão.
  const recarregou = existente && existente.motivo_fim === 'fechou' && Date.now() - new Date(existente.fim).getTime() < 20000;
  if (existente && (existente.status === 'ativa' || recarregou)) {
    if (recarregou) store.update('sessoes', existente.id, { status: 'ativa', fim: null, motivo_fim: null });
    atual = existente.id;          // recarregou a página: mesma sessão
    ocioso = Number(existente.ocioso_ms) || 0;
    telas = Number(existente.telas) || 0;
  } else {
    const s = store.insert('sessoes', {
      quem: CURRENT_USER.nome, colaborador_id: CURRENT_USER.colaborador_id,
      inicio: agoraIso(), ultimo_sinal: agoraIso(), fim: null, status: 'ativa',
      duracao_ms: 0, ocioso_ms: 0, telas: 0, ...aparelho(),
    });
    atual = s.id;
    try { sessionStorage.setItem(CHAVE_ABA, atual); } catch { /* segue */ }
    const a = aparelho();
    registrar({ categoria: 'auth', acao: 'entrou', sessao: atual, texto: `entrou no sistema (${a.dispositivo}, ${a.navegador}${a.sistema ? ` no ${a.sistema}` : ''})` });
  }
  fecharOrfas();
  ['pointerdown', 'keydown', 'wheel', 'touchstart', 'mousemove'].forEach((ev) => window.addEventListener(ev, mexeu, { passive: true }));
  window.addEventListener('pagehide', () => encerrarSessao('fechou'));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { mexeu(); sinal(); } });
  timer = setInterval(sinal, SINAL_MS);
  return atual;
}

/** Fecha a sessão desta aba. motivo: 'saiu' (botão Sair) ou 'fechou' (aba fechada). */
export function encerrarSessao(motivo = 'saiu') {
  if (!atual) return;
  const s = store.get('sessoes', atual);
  const id = atual;
  if (s && s.status === 'ativa') {
    const agora = Date.now();
    store.update('sessoes', id, {
      status: 'encerrada', motivo_fim: motivo, fim: agoraIso(), ultimo_sinal: agoraIso(),
      duracao_ms: agora - new Date(s.inicio).getTime(), ocioso_ms: oziosoAte(agora), telas,
    });
    if (motivo === 'saiu') registrar({ categoria: 'auth', acao: 'saiu', sessao: id, texto: 'saiu do sistema' });
    // Só no "Sair" grava na hora. Ao fechar a aba NÃO: a gravação
    // síncrona escreveria o estado inteiro desta aba por cima do que
    // outra aba acabou de salvar. Se o fechamento não chegar a gravar,
    // a próxima abertura fecha a sessão pelo último sinal ("sem sinal").
    if (motivo === 'saiu') store.gravarAgora();
  }
  if (motivo === 'saiu') {
    try { sessionStorage.removeItem(CHAVE_ABA); } catch { /* segue */ }
    clearInterval(timer);
    atual = null;
  }
}

/** A moldura avisa cada tela aberta (conta telas por sessão). */
export function contarTela() { telas += 1; }
export const sessaoAtual = () => atual;
