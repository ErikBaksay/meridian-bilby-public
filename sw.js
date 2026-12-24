// Keeps a copy of the game so it opens without a connection. Published next to the game; js/app.js switches it on there.
// Every visit asks the site for something newer first. Only a complete download replaces the copy, so there is always a game that works.
'use strict';
const GAME = new URL('./', self.registration.scope).href, BOX = 'bilby-game', WAIT = 4000;
const saved = async () => (await caches.open(BOX)).match(GAME);

// Fetches the game if it changed. The tag of the copy goes along, so an unchanged game costs one small answer.
let busy = null;
const renew = (cache) => busy || (busy = download(cache).finally(() => { busy = null; }));
async function download(cache = 'no-store') {
  const old = await saved(), tag = old && old.headers.get('etag'), r = await fetch(GAME, tag ? { cache: 'no-store', headers: { 'If-None-Match': tag } } : { cache });
  if (r.status === 304) return; if (!r.ok || r.redirected) throw new Error('status ' + r.status);
  const page = await r.blob(); if (!/<\/html>\s*$/.test(await page.slice(-40).text())) throw new Error('incomplete');
  await (await caches.open(BOX)).put(GAME, new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: r.headers.get('etag') || '' } }));
}

// Opening the game waits a few seconds at most; a slow download carries on and is ready next time. The update button waits until it is done.
async function answer(q, fresh) {
  const done = fresh.catch(() => {}); if (q.mode === 'navigate' && await saved()) await Promise.race([done, new Promise((r) => setTimeout(r, WAIT))]); else await done;
  return (await saved()) || fetch(q);
}

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(renew('default').catch(() => {})); }); // the page was just loaded, so this normally comes from the browser's own cache
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), at = u.origin + u.pathname; if (e.request.method !== 'GET' || (at !== GAME && at !== GAME + 'index.html')) return; // version.json and everything else always come from the site
  const fresh = renew(); e.waitUntil(fresh.catch(() => {})); e.respondWith(answer(e.request, fresh));
});
