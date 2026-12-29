// Service worker of the web version: the app's own files are cached at install, the content pack comes from the
// "Download for offline use" cache first. The PC version does not use it.
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];
const SHELL = `lola-shell-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    await cache.addAll(FILES.map((u) => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('lola-shell-') && name !== SHELL) await caches.delete(name);
    await self.clients.claim();
  })());
});

// The daily reminder of an installed app whose window is closed. The page plans it (src/reminder.ts) and shows it itself while it is open.
self.addEventListener('periodicsync', (e) => {
  if (e.tag !== 'reminder') return;
  e.waitUntil((async () => {
    const cache = await caches.open('lola-reminder'), kept = await cache.match('/reminder.json');
    if (!kept || (await self.clients.matchAll({ type: 'window' })).length) return;
    const plan = await kept.json(), now = Date.now(), due = plan.filter((x) => x.at <= now).pop();
    if (!due) return;
    await cache.put('/reminder.json', Response.json(plan.filter((x) => x.at > now)));
    if (now - due.at < 12 * 3_600_000) await self.registration.showNotification(due.title, { body: due.text, tag: 'reminder', icon: '/icon-192.png' });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => { const [open] = await self.clients.matchAll({ type: 'window' }); await (open ? open.focus() : self.clients.openWindow('/')); })());
});

/** <audio> and <video> ask for parts of a file; a cached answer is the whole file. */
async function part(response, range) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!m) return response;
  const body = await response.blob(), size = body.size;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  const headers = new Headers(response.headers);
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  headers.set('Accept-Ranges', 'bytes');
  return new Response(body.slice(start, end + 1), { status: 206, headers });
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || e.request.headers.has('X-Lola-Download')) return;
  if (url.pathname.startsWith('/content/')) {
    e.respondWith((async () => {
      if (url.pathname === '/content/version.json') {
        // the newest version when there is a network, else the one that the page kept last (platform/src/content.ts)
        try {
          return await fetch(e.request);
        } catch (error) {
          const kept = await caches.match('/content/version.json', { cacheName: 'lola-version' });
          if (kept) return kept;
          throw error;
        }
      }
      const hit = await caches.match(url.href, { cacheName: `lola-content-${url.searchParams.get('v')}` });
      if (!hit) return fetch(e.request);
      const range = e.request.headers.get('Range');
      return range ? part(hit, range) : hit;
    })());
    return;
  }
  e.respondWith((async () => {
    const hit = await caches.match(e.request.mode === 'navigate' ? '/' : url.pathname, { cacheName: SHELL });
    if (!hit) return fetch(e.request);
    const range = e.request.headers.get('Range');
    return range ? part(hit, range) : hit;
  })());
});
