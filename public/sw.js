// Menyimpan tampilan aplikasi agar tetap terbuka saat internet putus. Data API tidak pernah disimpan di sini.
const NAMA = 'aj-1';
const GAMBAR = ['/logo.png', '/mark.png', '/wordmark.png', '/icon-192.png', '/manifest.webmanifest'];
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(NAMA);
    await c.addAll(GAMBAR);
    const r = await fetch('/', { cache: 'no-store' });
    const html = await r.clone().text();
    await c.put('/', r);
    // Simpan juga berkas yang dipakai halaman ini, supaya kunjungan pertama pun langsung siap offline.
    await Promise.all([...new Set(html.match(/\/_next\/static\/[^"'\\ )]+/g) ?? [])].map((u) => c.add(u).catch(() => {})));
  })());
  self.skipWaiting();
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== NAMA) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') {
    if (u.pathname !== '/') return;
    e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const s = r.clone(); caches.open(NAMA).then((c) => c.put('/', s)); } return r; }).catch(() => caches.match('/')));
  } else if (u.pathname.startsWith('/_next/static/') || GAMBAR.includes(u.pathname)) {
    e.respondWith(caches.match(e.request).then((c) => c ?? fetch(e.request).then((r) => { if (r.ok) { const s = r.clone(); caches.open(NAMA).then((k) => k.put(e.request, s)); } return r; })));
  }
});
