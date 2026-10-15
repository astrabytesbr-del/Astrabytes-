/* O .env.local aponta para 127.0.0.1 (o próprio PC). Aberto pelo
   celular na mesma rede (http://192.168.x.x:5175), "127.0.0.1"
   seria o celular — então troca pelo endereço de onde o app veio.
   Nada muda quando o app é aberto no próprio PC. */
const LOCAL = new Set(['127.0.0.1', 'localhost', '0.0.0.0']);

export function doPc(url) {
  if (!url || typeof window === 'undefined') return url;
  try {
    const u = new URL(url);
    const aqui = window.location.hostname;
    if (LOCAL.has(u.hostname) && aqui && !LOCAL.has(aqui)) {
      u.hostname = aqui;
      return u.toString().replace(/\/$/, '');
    }
  } catch { /* URL inválida: usa como veio */ }
  return url;
}
