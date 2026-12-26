/* =========================================================
   sw.js — Service Worker pro "Moje diagnóza, můj vesmír"
   =========================================================
   K čemu je:
   1) Umožňuje nabídku "Přidat na plochu" — bez service workeru ji
      Android/Chrome obvykle vůbec nenabídne, i když manifest a ikony
      jsou v pořádku.
   2) Zrychluje opakované návštěvy (statické soubory a fotky se
      neshánějí ze sítě pokaždé znovu).
   3) Dává webu základní offline odolnost — NE plné offline fungování
      celého webu. Obsah (články, galerie) se mění, takže se u něj vždy
      nejdřív zkouší síť; cache je jen záložní plán, když síť není.

   Strategie podle typu requestu:
   - /admin/*  → service worker se do těchto requestů VŮBEC nezapojuje
                 (jde rovnou na síť). Editace obsahu se nemá spoléhat na
                 cache ani se tím nijak komplikovat.
   - /api/*    → network-first: vždy se nejdřív zkusí čerstvá data ze
                 sítě; teprve když request selže (offline), vrátí se
                 poslední zachycená odpověď (pokud nějaká existuje).
   - HTML stránky (navigace) → network-first s fallbackem na cache, aby
                 šla aspoň dohledat naposledy navštívená stránka offline.
   - statické soubory (CSS/JS/ikony) → cache-first — jsou verzované přes
                 "?v=" v URL (viz <script src="...js?v=20260910">), takže
                 je bezpečné je držet v cache dlouho: když se soubor
                 změní, změní se i jeho URL a stáhne se znovu sám.
   - fotky (vlastní i z CDN) → stale-while-revalidate: hned se vrátí to,
                 co je v cache (rychlé), a na pozadí se cache tiše
                 aktualizuje pro příště.

   Při každé výraznější změně webu zvyš SW_VERSION o kousek níž — vynutí
   to smazání staré cache a čerstvé stažení všeho. */

const SW_VERSION = 'v155';
const SHELL_CACHE = 'zajda-shell-' + SW_VERSION;
const RUNTIME_CACHE = 'zajda-runtime-' + SW_VERSION;
// Články uložené čtenářem „na offline“ (offline-save.js). Jméno je bez verze,
// takže se při zvýšení SW_VERSION nesmaže.
const OFFLINE_CACHE = 'zajda-offline';
// Schránka pro „Sdílet do Zajdova blogu“ z mobilu (Web Share Target) — vyřizuje admin/share-admin.js.
const SHARE_CACHE = 'zajda-share-inbox';

// POZOR: shared.css/js, fonts.css, travel-map-core.js a timeline-core.js
// se v HTML načítají s "?v=YYYYMMDD" (cache-busting). Když se některý z
// těchto souborů příště změní, zvyš datum v HTML tagách (a klidně i tady
// dole) — jinak zůstanou tyhle přesné URL v cache navždy (cache-first).
const ASSET_VERSION = '20261035';

// Cloudflare Pages přesměrovává /x.html -> /x. Přesměrovanou odpověď prohlížeč nepustí jako odpověď na navigaci
// („redirected response was used for a request whose redirect mode is not follow“), proto ji přebalíme na čistou.
async function cleanResp(r) {
  if (!r || !r.redirected) return r;
  const body = await r.blob();
  return new Response(body, { status: r.status === 0 ? 200 : r.status, statusText: r.statusText, headers: r.headers });
}
const OFFLINE_EDITOR_SHARED = ['/admin/style.css', '/admin/photo-retouch-admin.js', '/admin/mobile-photo-editor.js'];
const SHELL_URLS = [
  // Aplikace „Tvořit offline“ — musí být v cache vždy (otevírá se v cizině bez dat), proto se stahuje už při instalaci SW.
  '/admin/offline.html', '/admin/offline.webmanifest', '/admin/offline-editor.html', '/admin/offline-photo-editor.js', '/icon-offline-192.png', '/icon-offline-512.png',
  '/vendor/leaflet/leaflet.js', '/vendor/leaflet/leaflet.css',
  '/',
  '/manifest.json',
  '/fonts.css?v=' + ASSET_VERSION,
  '/shared.css?v=20261226',
  '/shared.js?v=20261223',
  '/travel-map-core.js?v=' + ASSET_VERSION,
  '/timeline-core.js?v=' + ASSET_VERSION,
  '/icon-192.png',
  '/icon-512.png',
  '/favicon-32.png',
  '/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(function (cache) {
        // Jeden dočasně nedostupný soubor ať nezhatí instalaci celého SW.
        // Soubory editoru fotek sdílené s administrací se pro offline editor ukládají pod zvláštním klíčem (?offline-editor),
        // aby cache-first pro offline aplikaci nezablokoval aktualizace v samotné administraci.
        OFFLINE_EDITOR_SHARED.forEach(function (u) {
          fetch(u, { cache: 'reload' }).then(function (r) { if (r && r.ok) cache.put(u + '?offline-editor', r); }).catch(function () {});
        });
        return Promise.all(
          SHELL_URLS.map(function (url) {
            return fetch(url, { cache: 'reload' }).then(function (r) { if (!r || !r.ok) throw new Error('HTTP ' + (r && r.status)); return cleanResp(r); }).then(function (r) { return cache.put(url, r); }).catch(function (e) {
              console.warn('SW: nepodařilo se předehřát', url, e);
            });
          })
        );
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(
          keys
            .filter(function (k) { return k !== SHELL_CACHE && k !== RUNTIME_CACHE && k !== OFFLINE_CACHE && k !== SHARE_CACHE; })
            .map(function (k) { return caches.delete(k); })
        );
      })
      .then(function () { return self.clients.claim(); })
  );
});

function isAdminRequest(url) { return url.pathname.startsWith('/admin/'); }
function isApiRequest(url) { return url.pathname.startsWith('/api/'); }
function isImageRequest(request, url) {
  return request.destination === 'image' || /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(url.pathname);
}
function isStaticAsset(request, url) {
  return ['style', 'script', 'font'].indexOf(request.destination) !== -1
    || /\.(css|js|woff2?|ttf)$/i.test(url.pathname);
}

self.addEventListener('fetch', function (event) {
  const request = event.request;
  // Sdílení z mobilu (POST z manifest.json → share_target): soubory a text uložíme
  // do schránky a přesměrujeme do administrace, kde z nich uděláš koncept.
  if (request.method === 'POST' && new URL(request.url).pathname === '/share-target') {
    event.respondWith(handleShareTarget(request, '/admin/?shared=1'));
    return;
  }
  // Totéž pro aplikaci „Rychlý zápis“ (admin/zapis.webmanifest): fotky z galerie rovnou do zápisu.
  if (request.method === 'POST' && new URL(request.url).pathname === '/admin/zapis-share') {
    event.respondWith(handleShareTarget(request, '/admin/rychly-zapis.html?shared=1'));
    return;
  }
  // Ukládání/mazání (POST/PUT/DELETE) necachovat, nechat vždy projít na síť.
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Cizí domény (CDN fotek na jiném originu, Leaflet z jsdelivr...) —
  // service worker se plete jen fotkám (viz níže), zbytek necháme na
  // síti/vlastní cache prohlížeče.
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !isImageRequest(request, url)) return;

  // Tvořit offline: cache napřed (žádné stahování 140 kB při každém otevření přes mobilní data).
  // Novou verzi si aplikace stáhne sama jen na Wi‑Fi nebo na klepnutí na „Aktualizovat“ (adresa s ?fresh=1).
  if (sameOrigin && (url.pathname === '/admin/offline.html' || url.pathname === '/admin/offline' || url.pathname === '/admin/offline-editor.html' || url.pathname === '/admin/offline-editor' || url.pathname === '/admin/offline.webmanifest' || url.pathname === '/admin/offline-photo-editor.js')) {
    event.respondWith((async function () {
      const cache = await caches.open(SHELL_CACHE);
      const path = url.pathname === '/admin/offline' ? '/admin/offline.html' : url.pathname === '/admin/offline-editor' ? '/admin/offline-editor.html' : url.pathname;
      const key = url.origin + path;
      if (url.searchParams.has('fresh')) {
        const fresh = await cleanResp(await fetch(key, { cache: 'reload' }));
        if (isCacheable(fresh)) await cache.put(key, fresh.clone());
        return fresh;
      }
      const hit = await cache.match(key);
      if (hit) return cleanResp(hit);
      const net = await cleanResp(await fetch(key)); if (isCacheable(net)) cache.put(key, net.clone());
      return net;
    })());
    return;
  }
  // Sdílené soubory (styly, rozmazání oblasti, mobilní ovládání editoru) — jen pro iframe offline editoru
  if (sameOrigin && OFFLINE_EDITOR_SHARED.indexOf(url.pathname) >= 0 && /\/admin\/offline-editor\.html/.test(event.request.referrer || '')) {
    event.respondWith((async function () {
      const cache = await caches.open(SHELL_CACHE), key = url.origin + url.pathname + '?offline-editor';
      const hit = await cache.match(key); if (hit) return hit;
      const net = await cleanResp(await fetch(event.request)); if (isCacheable(net)) cache.put(key, net.clone());
      return net;
    })());
    return;
  }
  // Rychlý zápis se musí otevřít i bez signálu (v terénu): síť napřed, záloha z cache.
  if (sameOrigin && (url.pathname === '/admin/rychly-zapis.html' || url.pathname === '/admin/cestopis.html' || url.pathname === '/admin/sber.html' || url.pathname === '/admin/offline.html' || url.pathname === '/admin/offline.webmanifest' || url.pathname === '/admin/sber.webmanifest' || url.pathname === '/admin/zapis.webmanifest')) {
    event.respondWith(networkFirst(request, SHELL_CACHE));
    return;
  }

  if (sameOrigin && isAdminRequest(url)) return; // admin necachovat vůbec

  if (sameOrigin && isApiRequest(url)) {
    event.respondWith(networkFirst(request, RUNTIME_CACHE));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, SHELL_CACHE));
    return;
  }

  if (isImageRequest(request, url)) {
    event.respondWith(staleWhileRevalidate(request, RUNTIME_CACHE));
    return;
  }

  if (sameOrigin && isStaticAsset(request, url)) {
    event.respondWith(cacheFirst(request, SHELL_CACHE));
    return;
  }
});

// Fotky z cizí domény (R2/CDN) bez CORS hlaviček dorazí jako "opaque"
// odpověď — status 0, response.ok je false, přesto se dají v pořádku
// uložit do cache a znovu vrátit. Proto se kontroluje i fresh.type.
function isCacheable(response) {
  return !!response && (response.ok || response.type === 'opaque');
}

async function handleShareTarget(request, redirectTo) {
  try {
    const fd = await request.formData();
    const cache = await caches.open(SHARE_CACHE);
    const old = await cache.keys();
    await Promise.all(old.map(function (k) { return cache.delete(k); }));
    const str = function (v) { return typeof v === 'string' ? v.slice(0, 5000) : ''; };
    const files = fd.getAll('media').filter(function (f) { return f && typeof f !== 'string'; }).slice(0, 12);
    const meta = { title: str(fd.get('title')), text: str(fd.get('text')), url: str(fd.get('url')), files: [], at: Date.now() };
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const key = '/__share/file/' + i;
      await cache.put(key, new Response(f, { headers: { 'Content-Type': f.type || 'image/jpeg' } }));
      meta.files.push({ key: key, name: f.name || ('foto-' + i + '.jpg'), type: f.type || 'image/jpeg' });
    }
    await cache.put('/__share/meta', new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }));
  } catch (e) { /* i když se něco nepovede, otevři admin */ }
  return Response.redirect(new URL(redirectTo || '/admin/?shared=1', self.location.origin).href, 303);
}

// Záloha pro případ, že není síť: uložené články „na offline“.
async function offlineMatch(request) {
  try { return await caches.match(request, { cacheName: OFFLINE_CACHE }); } catch (e) { return undefined; }
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const fresh = await fetch(request);
    if (isCacheable(fresh)) cache.put(request, fresh.clone());
    return fresh;
  } catch (e) {
    const cached = (await cache.match(request)) || (await offlineMatch(request));
    if (cached) return cached;
    throw e;
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const fresh = await fetch(request);
  if (isCacheable(fresh)) cache.put(request, fresh.clone());
  return fresh;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const fetchPromise = fetch(request)
    .then(function (fresh) {
      if (isCacheable(fresh)) cache.put(request, fresh.clone());
      return fresh;
    })
    .catch(function () { return cached || offlineMatch(request); });
  return cached || fetchPromise;
}


/* === OZNÁMENÍ O NOVÉM ČLÁNKU (Web Push) ===
   Server posílá jen „klepnutí“ bez obsahu; titulek a odkaz si stáhneme z /api/push/latest.
   Prohlížeč vyžaduje, aby se po každém push zobrazilo oznámení — proto záložní text. */
function isAdminDevice() {
  return caches.open('zajda-flags').then(function (c) { return c.match('/__admin-device'); }).then(function (r) { return !!r; }).catch(function () { return false; });
}
self.addEventListener('push', function (event) {
  event.waitUntil(
    Promise.all([
      fetch('/api/push/latest', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }),
      isAdminDevice()
    ]).then(function (res) {
      var d = res[0] || {}, adm = res[1];
      if (adm && d.admin && d.admin.at && d.admin.at >= (d.at || 0)) {
        return self.registration.showNotification(d.admin.text || 'Něco nového v adminu', {
          body: 'Otevři administraci', icon: '/icon-192.png', tag: 'zajda-admin', data: { url: '/admin/' }
        });
      }
      return self.registration.showNotification(d.title || 'Nový článek na blogu', {
        body: d.title ? 'Zajda napsal nový článek' : 'Podívej se, co je nového',
        icon: '/icon-192.png',
        tag: 'zajda-new-article',
        data: { url: d.url || '/' }
      });
    })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (const c of list) { if (c.url === target && 'focus' in c) return c.focus(); }
      return self.clients.openWindow(target);
    })
  );
});
