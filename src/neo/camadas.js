/* =========================================================
   CAMADAS (modal sobre modal) — quem responde ao Esc e ao Tab
   =========================================================
   Com um modal aberto por cima de outro (ex.: "+ Cadastrar
   cliente" de dentro de "Novo atendimento"), só a camada de CIMA
   responde ao Esc e prende o Tab. Antes, cada modal ouvia a
   janela sozinho e o de baixo — registrado primeiro — fechava
   junto. Um ouvinte só, uma pilha só.
   ========================================================= */

const pilha = [];   // [{ id, aoEsc, aoTab }]
let ligado = false;

function ouvir(e) {
  const topo = pilha[pilha.length - 1];
  if (!topo) return;
  if (e.key === 'Escape' && topo.aoEsc) { e.stopPropagation(); e.preventDefault(); topo.aoEsc(e); }
  else if (e.key === 'Tab' && topo.aoTab) topo.aoTab(e);
}

/** Põe uma camada no topo. Retorna a função que a tira. */
export function empilharCamada({ aoEsc, aoTab }) {
  if (!ligado && typeof window !== 'undefined') { window.addEventListener('keydown', ouvir, true); ligado = true; }
  const item = { id: Symbol('camada'), aoEsc, aoTab };
  pilha.push(item);
  return () => { const i = pilha.indexOf(item); if (i >= 0) pilha.splice(i, 1); };
}

export const camadasAbertas = () => pilha.length;
