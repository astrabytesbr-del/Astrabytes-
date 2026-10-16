/* Service worker do RainByte Neo — o "app instalado".
   - Casca (index.html): rede primeiro; sem rede, a última cópia.
   - Arquivos com hash (assets/): cache primeiro — nunca mudam.
   - Qualquer outra origem (Supabase, Evolution, email-bridge,
     Jitsi, fontes): passa direto, nunca é guardada aqui. Dado
     de negócio não mora no cache do navegador. */
const VERSAO = 'rbneo-v3'; // v3: não guarda HTML no lugar de JS (tela branca depois de deploy)

const ehTipo = (r, tipo) => (r.headers.get('content-type') || '').includes(tipo);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest'])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((r) => {
        // Só guarda a casca de verdade (não a tela de login do Cloudflare Access nem erro).
        if (r.ok && !r.redirected && ehTipo(r, 'text/html')) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put('./index.html', copia)); }
        return r;
      })
        .catch(() => caches.match('./index.html')),
    );
    return;
  }
  if (url.pathname.includes('/assets/') || url.pathname.includes('/icones/')) {
    e.respondWith(
      caches.match(req).then((achou) => (achou && !ehTipo(achou, 'text/html') ? achou : fetch(req).then((r) => {
        // Arquivo com hash que não existe mais volta como página HTML: nunca guardar isso no lugar do JS/CSS/ícone.
        if (r.ok && !ehTipo(r, 'text/html')) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); }
        return r;
      }))),
    );
  }
});
