/* Anonymní měření: rychlost načtení (LCP), poskakování (CLS), odezva (INP) a jak daleko se článek čte.
   Jedno hlášení při opuštění stránky, jen číslo — žádné cookies ani osobní údaje. Vzorek 1 z 3 návštěv. */
(function () {
  'use strict';
  try { if (Math.random() > 0.34 || navigator.doNotTrack === '1') return; } catch (e) { return; }
  var v = {}, sent = false, maxDepth = 0;
  try {
    new PerformanceObserver(function (l) { var e = l.getEntries(); if (e.length) v.LCP = e[e.length - 1].startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    var cls = 0; new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { if (!e.hadRecentInput) cls += e.value; }); v.CLS = cls; }).observe({ type: 'layout-shift', buffered: true });
    var inp = 0; new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { if (e.interactionId && e.duration > inp) { inp = e.duration; v.INP = inp; } }); }).observe({ type: 'event', durationThreshold: 40, buffered: true });
  } catch (e) {}
  function depth() { var h = document.documentElement.scrollHeight - window.innerHeight; return h > 0 ? Math.min(100, Math.round(((window.scrollY || 0) / h) * 100)) : 100; }
  window.addEventListener('scroll', function () { var d = depth(); if (d > maxDepth) maxDepth = d; }, { passive: true });
  function send() {
    if (sent) return; sent = true;
    var path = location.pathname, page = (path === '/' || path === '/index.html') ? 'home' : /^\/article/.test(path) ? 'article' : 'other';
    var id = (/[?&]id=([^&]+)/.exec(location.search) || [])[1] || '';
    var body = JSON.stringify({ page: page, dev: window.matchMedia && matchMedia('(max-width:900px)').matches ? 'm' : 'd', a: decodeURIComponent(id), depth: Math.max(maxDepth, depth()), v: v });
    try { if (!navigator.sendBeacon('/api/stats/collect', new Blob([body], { type: 'application/json' }))) throw 0; } catch (e) { try { fetch('/api/stats/collect', { method: 'POST', body: body, keepalive: true, headers: { 'Content-Type': 'application/json' } }); } catch (x) {} }
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') send(); });
  window.addEventListener('pagehide', send);
})();
