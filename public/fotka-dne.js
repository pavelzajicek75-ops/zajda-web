/* fotka-dne.js — malá karta „📷 Fotka dne“ na úvodní stránce. Jednou za den jiná fotka z článků.
   Celé v ochraně proti chybám: když cokoli selže, karta se prostě nezobrazí a stránka zůstane jak je. */
(function () {
  'use strict';
  try {
    function run() {
      var anchor = document.getElementById('storyHero') || document.querySelector('.top-grid');
      if (!anchor || document.getElementById('fotkaDne')) return;
      fetch('/api/articles/list').then(function (r) { return r.ok ? r.json() : []; }).then(function (arr) {
        try {
          if (!Array.isArray(arr)) return;
          var pics = [];
          arr.forEach(function (a) {
            if (!a || !a.id || !a.content || a.published === false) return;
            var re = /<img[^>]+src\s*=\s*["']([^"']+)["']/gi, m;
            while ((m = re.exec(String(a.content)))) {
              var u = m[1]; if (/^data:/i.test(u) || /emoji|icon|logo/i.test(u)) continue;
              pics.push({ u: u, id: a.id, t: a.title || '' });
            }
          });
          if (!pics.length) return;
          var d = new Date(), day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
          var p = pics[(day * 7919) % pics.length];
          var box = document.createElement('div'); box.id = 'fotkaDne';
          box.style.cssText = 'position:relative;z-index:2;display:flex;align-items:center;gap:12px;margin:12px auto;width:calc(100% - 40px);max-width:420px;padding:8px;border-radius:14px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);font-size:13px';
          var img = document.createElement('img'); img.alt = 'Fotka dne'; img.loading = 'lazy';
          img.style.cssText = 'width:72px;height:72px;object-fit:cover;border-radius:10px;flex:none;cursor:zoom-in;background:#1a2338';
          img.onerror = function () { box.remove(); };
          img.src = p.u;
          img.onclick = function () { if (window.PhotoViewer) window.PhotoViewer.open([p.u], 0); else window.open(p.u, '_blank'); };
          var txt = document.createElement('div'); txt.style.cssText = 'min-width:0;line-height:1.35';
          var h = document.createElement('div'); h.textContent = '📷 Fotka dne'; h.style.opacity = '.75';
          var a = document.createElement('a'); a.href = '/article?id=' + encodeURIComponent(p.id); a.textContent = p.t ? 'z článku „' + p.t + '“ →' : 'otevřít článek →';
          a.style.cssText = 'color:inherit;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
          txt.appendChild(h); txt.appendChild(a); box.appendChild(img); box.appendChild(txt);
          anchor.insertAdjacentElement('afterend', box);
        } catch (e) { /* tiše */ }
      }).catch(function () { /* tiše */ });
    }
    if (document.readyState === 'complete') setTimeout(run, 300); else window.addEventListener('load', function () { setTimeout(run, 300); });
  } catch (e) { /* tiše */ }
})();
