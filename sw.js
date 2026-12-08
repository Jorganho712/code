// Guarda o app no computador para abrir mesmo sem internet ou sem o servidor ligado.
const VERSAO = 'cyborthon-v7';
const APP = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon-16.png', 'icons/icon-32.png', 'icons/icon-192.png',
  'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/logo-cyborg.jpg',
  'js/main.js', 'js/util.js', 'js/db.js', 'js/arquivos.js', 'js/compilador.js', 'js/hub.js', 'js/hub-pybricks.js',
  'js/hub-spike.js', 'js/terminal.js', 'js/editor.js', 'js/extensoes.js', 'js/paineis.js', 'js/monaco-worker.js',
  'js/vscode-compat.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => Promise.all(APP.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Busca de fora em modo CORS para a cópia servir para qualquer pedido depois.
async function buscarDeFora(url) {
  const r = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (r.ok) (await caches.open(VERSAO)).put(url, r.clone());
  return r;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (url.pathname.endsWith('/api/ping')) return;
    // Do app: tenta o servidor primeiro (pega atualizações); sem servidor, usa a cópia.
    // 'no-cache' confere se mudou no servidor, em vez de usar a cópia de até 10 min do navegador.
    const buscar = req.mode === 'navigate' ? fetch(req) : fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
    e.respondWith(buscar.then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(url.origin + url.pathname, copia)); }
      return r;
    }).catch(async () => {
      const c = await caches.match(req, { ignoreSearch: true });
      if (c) return c;
      if (req.mode === 'navigate') return caches.match('index.html');
      if (url.pathname.endsWith('/api/extensoes')) return new Response('[]', { headers: { 'Content-Type': 'application/json' } });
      return Response.error();
    }));
    return;
  }
  if (url.protocol !== 'https:') return;
  // Bibliotecas e letras: usa a cópia guardada; se não tiver, baixa e guarda.
  e.respondWith(caches.match(req.url).then((c) => c || buscarDeFora(req.url).catch(() => fetch(req))));
});

self.addEventListener('message', (e) => {
  if (e.data?.tipo !== 'guardar') return;
  e.waitUntil((async () => {
    const cache = await caches.open(VERSAO);
    for (const u of e.data.urls || []) {
      if (!u.startsWith('https://') || (await cache.match(u))) continue;
      await buscarDeFora(u).catch(() => {});
    }
  })());
});
