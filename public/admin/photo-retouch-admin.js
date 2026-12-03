/* photo-retouch-admin.js — „🫥 Rozmazat oblast“: štětcem přejedeš SPZ, obličej cizího člověka, cedulku s adresou…
   Rozmazání nebo mozaika se spočítá z fotky v plném rozlišení (zmenšit→zvětšit, funguje i v Safari bez ctx.filter) a nahradí obraz
   v editoru. Jde vrátit „↶ Zpět rozmazání“, dokud editor nezavřeš. Načíst PO dashboard-editor.js. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  function toast(m, t) { try { showToast(m, t || 'info'); } catch (e) { alert(m); } }
  var undo = [];   // [{img, url}] předchozí obrazy

  function css() {
    if ($('rtCss')) return; var s = document.createElement('style'); s.id = 'rtCss';
    s.textContent = '#rtModal{position:fixed;inset:0;z-index:100001;background:rgba(5,8,18,.96);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:10px;touch-action:none}' +
      '#rtModal canvas{max-width:100%;border-radius:8px;touch-action:none;cursor:crosshair;box-shadow:0 0 0 1px #2a3350}' +
      '#rtModal .rt-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:center;color:var(--text,#fff);font-size:13px}' +
      '#rtModal select,#rtModal input[type=range]{accent-color:#ff7a45}#rtModal select{padding:8px;border-radius:8px;background:#1a2338;color:#fff;border:1px solid #2a3350}';
    document.head.appendChild(s);
  }

  function open() {
    if (!ED || !ED.img) { toast('Nejdřív otevři fotku v editoru.', 'info'); return; }
    css();
    var img = ED.img, nw = img.naturalWidth, nh = img.naturalHeight;
    var maxW = Math.min(innerWidth - 20, 1400), maxH = innerHeight - 140, k = Math.min(maxW / nw, maxH / nh, 1);
    var dw = Math.max(50, Math.round(nw * k)), dh = Math.max(50, Math.round(nh * k));
    var m = document.createElement('div'); m.id = 'rtModal';
    m.innerHTML = '<div class="rt-bar"><span>🫥 Přejeď prstem / myší přes to, co se má skrýt</span></div><canvas id="rtC" width="' + dw + '" height="' + dh + '"></canvas>' +
      '<div class="rt-bar"><label>Štětec <input type="range" id="rtSize" min="2" max="20" value="7"></label>' +
      '<select id="rtMode"><option value="blur">Rozmazání</option><option value="pix">Mozaika</option></select>' +
      '<button class="btn btn-sm" id="rtUndo">↶ Krok zpět</button><button class="btn btn-sm" id="rtClear">Vymazat</button>' +
      '<button class="btn btn-blue" id="rtOk">✔ Použít</button><button class="btn" id="rtNo">Zrušit</button></div>';
    document.body.appendChild(m);
    var c = $('rtC'), ctx = c.getContext('2d'), strokes = [], cur = null;
    var small = null, smallKey = '';
    function effect(mode, w, h) {     // vrátí canvas w×h s efektem pro celou fotku
      var f = mode === 'pix' ? Math.max(10, Math.round(nw / 45)) : Math.max(8, Math.round(nw / 70));
      var sw = Math.max(2, Math.round(nw / f)), sh = Math.max(2, Math.round(nh / f));
      var s = document.createElement('canvas'); s.width = sw; s.height = sh;
      var sc = s.getContext('2d'); sc.imageSmoothingQuality = 'high'; sc.drawImage(img, 0, 0, sw, sh);
      if (mode === 'blur') { var s2 = document.createElement('canvas'); s2.width = Math.max(2, Math.round(sw / 2)); s2.height = Math.max(2, Math.round(sh / 2)); var c2 = s2.getContext('2d'); c2.imageSmoothingQuality = 'high'; c2.drawImage(s, 0, 0, s2.width, s2.height); c2.drawImage(s, 0, 0, s2.width, s2.height); s = s2; }
      var o = document.createElement('canvas'); o.width = w; o.height = h; var oc = o.getContext('2d');
      oc.imageSmoothingEnabled = mode !== 'pix'; oc.imageSmoothingQuality = 'high'; oc.drawImage(s, 0, 0, w, h); return o;
    }
    function paint(target, w, h) {   // vykreslí fotku + efekt jen v místech tahů
      var t = target.getContext('2d'); t.clearRect(0, 0, w, h); t.drawImage(img, 0, 0, w, h);
      var all = cur ? strokes.concat([cur]) : strokes;
      ['blur', 'pix'].forEach(function (mode) {
        var ss = all.filter(function (s) { return s.mode === mode; }); if (!ss.length) return;
        t.save(); t.beginPath();
        ss.forEach(function (s) { s.pts.forEach(function (p) { t.moveTo(p[0] * w + s.r * w, p[1] * h); t.arc(p[0] * w, p[1] * h, s.r * w, 0, 6.2832); }); });
        t.clip(); t.drawImage(effect(mode, w, h), 0, 0, w, h); t.restore();
      });
    }
    function redraw() { paint(c, dw, dh); }
    function pos(e) { var r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; }
    c.addEventListener('pointerdown', function (e) { c.setPointerCapture(e.pointerId); cur = { mode: $('rtMode').value, r: +$('rtSize').value / 200, pts: [pos(e)] }; redraw(); e.preventDefault(); });
    c.addEventListener('pointermove', function (e) {
      if (!cur) return; var p = pos(e), l = cur.pts[cur.pts.length - 1], dx = p[0] - l[0], dy = (p[1] - l[1]) * nh / nw, d = Math.hypot(dx, dy), step = cur.r / 2.5;
      var n = Math.max(1, Math.ceil(d / step));
      for (var i = 1; i <= n; i++) cur.pts.push([l[0] + (p[0] - l[0]) * i / n, l[1] + (p[1] - l[1]) * i / n]);
      redraw(); e.preventDefault();
    });
    function end() { if (cur) { strokes.push(cur); cur = null; redraw(); } }
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    $('rtUndo').onclick = function () { strokes.pop(); redraw(); };
    $('rtClear').onclick = function () { strokes = []; redraw(); };
    $('rtNo').onclick = function () { m.remove(); };
    $('rtOk').onclick = function () {
      if (!strokes.length) { m.remove(); return; }
      var full = document.createElement('canvas'); full.width = nw; full.height = nh;
      try { paint(full, nw, nh); } catch (e) { toast('Fotka je pro rozmazání příliš velká pro tenhle prohlížeč.', 'error'); return; }
      full.toBlob(function (blob) {
        if (!blob) { toast('Rozmazání se nepodařilo.', 'error'); return; }
        var url = URL.createObjectURL(blob), ni = new Image();
        ni.onload = function () {
          undo.push({ img: ED.img, url: ED.blobUrl });
          ED.img = ni; ED.blobUrl = url; ED.stats = null;
          var el = $('editImg'); if (el) el.src = url;
          try { scheduleToneRegeneration(); renderPresetSwatches(); } catch (e) {}
          m.remove(); toast('🫥 Rozmazáno (' + strokes.length + ' tahů). „↶ Zpět rozmazání“ to vrátí.', 'success');
        };
        ni.onerror = function () { toast('Rozmazání se nepodařilo načíst.', 'error'); };
        ni.src = url;
      }, 'image/jpeg', 0.95);
    };
    redraw();
  }
  window.openRetouch = open;
  window.undoRetouch = function () {
    var u = undo.pop(); if (!u) { toast('Není co vrátit.', 'info'); return; }
    ED.img = u.img; ED.blobUrl = u.url; ED.stats = null;
    var el = $('editImg'); if (el) el.src = u.url;
    try { scheduleToneRegeneration(); renderPresetSwatches(); } catch (e) {}
    toast('Rozmazání vráceno.', 'info');
  };
  function addButtons() {
    var panels = document.querySelectorAll('#editorModal details.editor-panel');
    for (var i = 0; i < panels.length; i++) {
      var sm = panels[i].querySelector('summary');
      if (sm && /Ořez/.test(sm.textContent) && !$('rtOpenBtn')) {
        var row = document.createElement('div'); row.className = 'tool-row';
        row.innerHTML = '<button class="btn btn-sm" id="rtOpenBtn" onclick="openRetouch()" title="Štětcem rozmaže SPZ, obličej cizího člověka, cedulku…">🫥 Rozmazat oblast</button><button class="btn btn-sm" onclick="undoRetouch()">↶ Zpět rozmazání</button>';
        panels[i].querySelector('.editor-panel-body').appendChild(row);
      }
    }
  }
  var _oe = window.openEditor;
  if (typeof _oe === 'function') window.openEditor = async function () { undo = []; var r = await _oe.apply(this, arguments); addButtons(); return r; };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButtons); else addButtons();
})();
