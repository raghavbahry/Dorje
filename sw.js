// keeps every file of Dorje on the device so it opens and runs with no signal
const CACHE = 'dorje-6fa040c183';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('dorje-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => { const q = e.request; if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return; e.respondWith(caches.open(CACHE).then(c => c.match(q, { ignoreSearch: true })).then(h => h || fetch(q))); });
// if another app on this address clears the store, fill it again the next time Dorje opens with signal
self.addEventListener('message', e => { if (e.data === 'check') e.waitUntil(caches.open(CACHE).then(c => c.keys().then(k => k.length < FILES.length ? c.addAll(FILES) : null)).catch(() => {})); });
