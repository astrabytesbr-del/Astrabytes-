/* Aba que executa as automações do suporte (robô, respostas
   automáticas, e-mails agendados) — a aba-líder do RainByte.
   Com o app aberto em várias abas, só uma responde: sem
   mensagem em dobro nem risco de banimento no WhatsApp.

   Usa o Web Locks do navegador: a primeira aba segura a trava
   enquanto estiver aberta; fechou, a próxima da fila assume.
   Navegador sem Web Locks: a aba responde sozinha. */
const TRAVA = 'rbneo-automacoes-suporte';
let lider = false;
let pedida = false;

function pedir() {
  if (pedida) return;
  pedida = true;
  const locks = typeof navigator !== 'undefined' ? navigator.locks : null;
  if (!locks?.request) { lider = true; return; }
  locks.request(TRAVA, () => { lider = true; return new Promise(() => {}); }).catch(() => { lider = true; });
}

/** Esta aba é a que responde? (a primeira chamada já entra na fila da trava) */
export function souLider() {
  pedir();
  return lider;
}
