/* Serviços nativos — fallback web de cada função do guia-react. */

export async function abrirDocumento(url) {
  window.open(url, '_blank', 'noopener');
}

export async function esconderSplash() {}

export async function definirStatusBar() {}

export async function aoVoltarNativo() {
  return () => {};
}

export async function sairDoApp() {}
