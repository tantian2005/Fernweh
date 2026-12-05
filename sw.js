/* The page: network first (with a short wait), so updates arrive at once and the cache covers slow or no signal.
   Versioned data (?v=N) never changes under the same address: cache first.
   Photos and fine borders live in their own cache that updates never clear. Online map tiles are left alone. */
/* the About page shows this number as 0.N: raise APPV in fernweh.html together with it */
const CACHE = 'fernweh-v43';
const MEDIA = 'fernweh-media';
const SHARE = 'fernweh-share';
const SHELL = ['fernweh.html', 'data/core.js?v=3', 'data/rest.js?v=3', 'data/photos.js?v=8', 'manifest.webmanifest', 'icons/icon-192.png', 'fonts/fraunces-600.woff2?v=1'];
/* photos come from the photo site (same origin on GitHub Pages: /fernweh-photos/png/...) */
const isMedia = url => url.pathname.includes('/png/') || url.pathname.includes('/data/geo/');
/* photos viewed offline are kept up to about 100MB (some 700 pictures); past that the ones stored first go.
   Fine borders are small and stay. Photos of one's own are not here: they live in IndexedDB */
const MEDIA_MAX = 700;
let mediaPuts = 0;
const trimMedia = async () => {
  const c = await caches.open(MEDIA), pics = (await c.keys()).filter(r => new URL(r.url).pathname.includes('/png/'));
  for (let i = 0; i < pics.length - MEDIA_MAX; i++) await c.delete(pics[i]);
};

self.addEventListener('install', e => {
  /* cache: 'reload' so a new release never stores a page the browser kept from before */
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

/* keep photos already viewed: move them out of older page caches before those are dropped */
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const media = await caches.open(MEDIA);
    for (const k of await caches.keys()) {
      if (k === CACHE || k === MEDIA || k === SHARE) continue;
      const old = await caches.open(k);
      for (const req of await old.keys()) {
        if (isMedia(new URL(req.url)) && !(await media.match(req))) {
          const res = await old.match(req);
          if (res) await media.put(req, res);
        }
      }
      await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  /* Android share sheet (share_target in the manifest): keep the files for the page, then open it */
  if (e.request.method === 'POST' && url.origin === location.origin && url.searchParams.get('go') === 'share') {
    e.respondWith((async () => {
      try {
        const fd = await e.request.formData(), c = await caches.open(SHARE);
        let i = 0;
        for (const f of fd.getAll('f')) if (f && typeof f !== 'string') await c.put(new Request(new URL('share/' + Date.now() + '-' + i++, location.href).href), new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name || 'file') } }));
      } catch (_) {}
      return Response.redirect(new URL('fernweh.html?go=share', location.href).href, 303);
    })());
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const store = name => res => {
    if (res.ok) { const copy = res.clone(); caches.open(name).then(c => c.put(e.request, copy)); }
    return res;
  };
  if (isMedia(url)) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(store(MEDIA)).then(res => {
      if (res.ok && ++mediaPuts % 20 === 0) { try { e.waitUntil(trimMedia()); } catch (_) { trimMedia(); } }
      return res;
    })));
    return;
  }
  if (url.searchParams.has('v')) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(store(CACHE))));
    return;
  }
  /* the page opens from the cache at once, with no wait for the network; a fresh copy is fetched alongside for next time.
     A new release comes with a new worker, whose install takes the new page; the page then offers Reload */
  if (e.request.mode === 'navigate') {
    const fresh = fetch(url.href, { cache: 'no-cache' }).then(store(CACHE));
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || caches.match('fernweh.html')).then(hit => {
      if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
      return fresh.catch(() => Response.error());
    }));
    return;
  }
  const net = fetch(e.request).then(store(CACHE));
  const fallback = () => caches.match(e.request)
    .then(hit => hit || (e.request.mode === 'navigate' ? caches.match('fernweh.html') : undefined));
  e.respondWith(new Promise(resolve => {
    let done = false;
    const finish = r => { if (!done && r) { done = true; resolve(r); } };
    /* slow signal: show the cached page after 3s, the network copy still refreshes the cache */
    const t = setTimeout(() => fallback().then(finish), 3000);
    net.then(r => { clearTimeout(t); finish(r); })
      .catch(() => { clearTimeout(t); fallback().then(r => { if (r) finish(r); else if (!done) { done = true; resolve(Response.error()); } }); });
  }));
});
