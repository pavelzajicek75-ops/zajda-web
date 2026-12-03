/* =========================================================
   photo-batch.js — DÁVKOVÉ ÚPRAVY FOTEK
   =========================================================
   V editoru fotky tlačítko „📋 Použít na další fotky“: úpravy z právě otevřené fotky (světlo, barva, efekty)
   se aplikují na vybrané fotky z galerie, nebo se pro každou spočítá „Auto“ zvlášť.
   Při „Přepsat originály“ + zmenšení na 2000 px se uvolní místo v úložišti (originály z foťáku mívají 5–15 MB, výsledek ~0,5–1 MB).
   Ořez a otočení se NEPŘENÁŠEJÍ (každá fotka je jinak natočená). Používá vnitřní funkce editoru (ED, renderEditorCanvas),
   načíst AŽ PO dashboard-editor.js. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var running = false;

  function fmtMB(b) { return (b / 1048576).toFixed(1).replace('.', ',') + ' MB'; }
  function toast(m, t) { try { showToast(m, t || 'info'); } catch (e) { alert(m); } }

  function css() {
    if ($('pbCss')) return;
    var s = document.createElement('style'); s.id = 'pbCss';
    s.textContent =
      '#pbModal{position:fixed;inset:0;z-index:100000;background:rgba(5,8,18,.82);display:flex;align-items:center;justify-content:center;padding:12px}' +
      '#pbModal .pb-box{background:var(--surface,#131a2c);color:var(--text,#fff);border:1px solid var(--border-soft,#2a3350);border-radius:16px;width:min(720px,100%);max-height:94vh;max-height:94dvh;display:flex;flex-direction:column;overflow:hidden}' +
      '#pbModal .pb-head{padding:14px 16px;border-bottom:1px solid var(--border-soft,#2a3350);font-weight:700;display:flex;justify-content:space-between;align-items:center;gap:8px}' +
      '#pbModal .pb-body{padding:12px 16px;overflow:auto;flex:1 1 auto}' +
      '#pbModal .pb-opts{display:grid;grid-template-columns:1fr;gap:8px;margin-bottom:10px}' +
      '#pbModal label.pb-l{font-size:12.5px;color:var(--text-muted,#92a0bc);display:block;margin-bottom:3px}' +
      '#pbModal select{width:100%;padding:10px;border-radius:10px;background:var(--surface-2,#1a2338);color:inherit;border:1px solid var(--border-soft,#2a3350);font:inherit}' +
      '#pbModal .pb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:6px}' +
      '#pbModal .pb-t{position:relative;aspect-ratio:1;border-radius:8px;overflow:hidden;border:2px solid transparent;cursor:pointer;background:#0b0f1c}' +
      '#pbModal .pb-t img{width:100%;height:100%;object-fit:cover;display:block}' +
      '#pbModal .pb-t.on{border-color:#ff7a45}' +
      '#pbModal .pb-t.on::after{content:"✓";position:absolute;right:4px;top:4px;background:#ff7a45;color:#0b0b1a;width:20px;height:20px;border-radius:50%;font:700 13px/20px system-ui;text-align:center}' +
      '#pbModal .pb-t small{position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.6);font-size:10px;text-align:center;padding:1px}' +
      '#pbModal .pb-foot{padding:12px 16px;border-top:1px solid var(--border-soft,#2a3350);display:flex;gap:8px;flex-wrap:wrap;align-items:center}' +
      '#pbModal .pb-bar{height:8px;background:var(--surface-2,#1a2338);border-radius:6px;overflow:hidden;margin-top:8px;display:none}' +
      '#pbModal .pb-bar i{display:block;height:100%;width:0;background:#ff7a45;transition:width .2s}' +
      '#pbModal .pb-info{font-size:13px;color:var(--text-muted,#92a0bc);margin:6px 0}' +
      '#pbModal .pb-warn{font-size:12.5px;color:#fbbf24;margin:6px 0;display:none}';
    document.head.appendChild(s);
  }

  function presetOptions() {
    try {
      var mine = [], own = [];
      Object.keys(FILTER_PRESETS).forEach(function (k) { if (k === 'none') return; var o = '<option value="preset:' + k + '">' + (PRESET_LABELS[k] || k) + '</option>'; (k.indexOf('u_') === 0 ? mine : own).push(o); });
      return (mine.length ? '<optgroup label="⭐ Moje předvolby">' + mine.join('') + '</optgroup>' : '') + '<optgroup label="Styly">' + own.join('') + '</optgroup>';
    } catch (e) { return ''; }
  }
  function cloneFilters() { return JSON.parse(JSON.stringify(ED.filters)); }

  function open() {
    if (!ED || !ED.img || !ED.photo) { toast('Nejdřív otevři fotku v editoru.', 'info'); return; }
    if (running) return;
    css();
    var snapshot = cloneFilters();
    var current = ED.photo;
    var photos = (window.G && G.photos || []).filter(function (p) { return p.key !== current.key; });
    if (!photos.length) { toast('V galerii nejsou další fotky.', 'info'); return; }
    var sel = new Set();
    var m = document.createElement('div'); m.id = 'pbModal';
    m.innerHTML =
      '<div class="pb-box"><div class="pb-head"><span>📋 Použít na další fotky</span><button class="btn btn-sm" id="pbX">✕</button></div>' +
      '<div class="pb-body">' +
      '<div class="pb-opts">' +
      '<div><label class="pb-l">Co použít</label><select id="pbMode"><option value="same">Stejné úpravy jako na otevřené fotce</option><option value="auto">Auto – pro každou fotku zvlášť vypočítat</option>' + presetOptions() + '</select></div>' +
      '<div><label class="pb-l">Velikost výsledku</label><select id="pbSize"><option value="2000">2000 px (doporučeno – šetří místo)</option><option value="fullhd">Full HD (1920 × 1080)</option><option value="max">Původní rozlišení</option></select></div>' +
      '<div><label class="pb-l">Jak uložit</label><select id="pbSave"><option value="replace">♻️ Přepsat originály (původní se drží 3 dny)</option><option value="new">💾 Uložit jako nové kopie (originály zůstanou)</option></select></div>' +
      '</div>' +
      '<div class="pb-info" id="pbInfo"></div><div class="pb-warn" id="pbWarn"></div>' +
      '<div class="pb-row" style="display:flex;gap:6px;margin:6px 0"><button class="btn btn-sm" id="pbAll">Vybrat vše</button><button class="btn btn-sm" id="pbNone">Zrušit výběr</button></div>' +
      '<div class="pb-grid" id="pbGrid"></div></div>' +
      '<div class="pb-foot"><div style="flex:1 1 100%"><div class="pb-bar" id="pbBar"><i></i></div><div class="pb-info" id="pbStat"></div></div>' +
      '<button class="btn btn-blue" id="pbGo">▶ Spustit</button><button class="btn" id="pbCancel">Zavřít</button></div></div>';
    document.body.appendChild(m);
    var grid = $('pbGrid');
    photos.forEach(function (p) {
      var t = document.createElement('div'); t.className = 'pb-t'; t.dataset.key = p.key;
      var src = typeof deriveThumbUrl === 'function' ? deriveThumbUrl(p.url) : p.url;
      t.innerHTML = '<img loading="lazy" alt="" src="' + src + '" onerror="this.onerror=null;this.src=\'' + p.url + '\'">' + (p.size ? '<small>' + fmtMB(p.size) + '</small>' : '');
      t.onclick = function () { if (running) return; if (sel.has(p.key)) { sel.delete(p.key); t.classList.remove('on'); } else { sel.add(p.key); t.classList.add('on'); } refresh(); };
      grid.appendChild(t);
    });
    function chosen() { return photos.filter(function (p) { return sel.has(p.key); }); }
    function refresh() {
      var c = chosen(), tot = c.reduce(function (s, p) { return s + (p.size || 0); }, 0);
      $('pbInfo').textContent = c.length ? 'Vybráno ' + c.length + ' fotek (' + fmtMB(tot) + ').' : 'Klepni na fotky, na které se úpravy použijí. Otevřená fotka se do dávky nepočítá – ulož ji zvlášť.';
      var w = $('pbWarn');
      if ($('pbSave').value === 'replace' && c.length) { w.style.display = 'block'; w.textContent = 'ℹ️ Originály se nahradí upravenou verzí. Původní zůstanou zálohované 3 dny (v galerii ↩️ Vrátit původní), pak se smažou a místo se uvolní.'; } else w.style.display = 'none';
    }
    $('pbSave').onchange = refresh;
    $('pbAll').onclick = function () { photos.forEach(function (p) { sel.add(p.key); }); [].forEach.call(grid.children, function (t) { t.classList.add('on'); }); refresh(); };
    $('pbNone').onclick = function () { sel.clear(); [].forEach.call(grid.children, function (t) { t.classList.remove('on'); }); refresh(); };
    function close() { if (running) { if (!confirm('Dávka právě běží. Opravdu přerušit?')) return; running.cancel = true; } m.remove(); }
    $('pbX').onclick = $('pbCancel').onclick = close;
    $('pbGo').onclick = function () {
      var c = chosen(); if (!c.length) { toast('Vyber aspoň jednu fotku.', 'info'); return; }
      if ($('pbSave').value === 'replace' && !confirm('Přepsat ' + c.length + ' originálů upravenými fotkami? Původní zůstanou zálohované 3 dny.')) return;
      var md = $('pbMode').value, fl = snapshot;
      if (md.indexOf('preset:') === 0) { fl = JSON.parse(JSON.stringify(Object.assign({}, FILTER_PRESETS.none, FILTER_PRESETS[md.slice(7)]))); md = 'same'; }
      run(c, { mode: md, size: $('pbSize').value, save: $('pbSave').value, filters: fl }, m);
    };
    refresh();
  }

  function loadImg(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); }).then(function (b) {
      return new Promise(function (res, rej) { var u = URL.createObjectURL(b), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); res(im); }; im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('Fotku nejde načíst')); }; im.src = u; });
    });
  }
  function jpeg(canvas, q) { return new Promise(function (r) { canvas.toBlob(r, 'image/jpeg', q); }); }

  async function run(list, opt, modal) {
    var job = { cancel: false }; running = job;
    var bk = { photo: ED.photo, img: ED.img, rotate: ED.rotate, straighten: ED.straighten, crop: ED.crop, cropRect: ED.cropRect, exp: ED.export, filters: ED.filters, stats: ED.stats, sup: ED._suppressSnapshot };
    $('pbGo').disabled = true; $('pbBar').style.display = 'block';
    var bar = $('pbBar').firstChild, stat = $('pbStat'), done = 0, fail = 0, before = 0, after = 0, realToast = window.showToast;
    window.showToast = function () {};       // auto-funkce editoru hlásí každá zvlášť — v dávce nechceme
    try {
      for (var i = 0; i < list.length && !job.cancel; i++) {
        var p = list[i];
        stat.textContent = 'Zpracovávám ' + (i + 1) + ' z ' + list.length + '…';
        try {
          var img = await loadImg(p.url);
          ED.img = img; ED.photo = p; ED.rotate = 0; ED.straighten = 0; ED.crop = 'free'; ED.cropRect = null; ED.export = opt.size; ED.stats = null; ED._suppressSnapshot = true;
          ED.filters = JSON.parse(JSON.stringify(opt.filters));
          if (opt.mode === 'auto') {
            ED.filters = { exposure: 0, contrast: 0, saturation: 0, vibrance: 0, shadows: 0, highlights: 0, blackPoint: 0, whitePoint: 255, temp: 0, vignette: 0, sharpen: 0, denoise: 0 };
            [autoExposure, autoContrast, autoWhiteBalance, autoShadows, autoHighlights, autoColor, autoDenoise, autoSharpen].forEach(function (fn) { try { fn(); } catch (e) {} });
            ED.rotate = 0; ED.straighten = 0;
          }
          var out = await renderEditorCanvas(); if (!out) throw new Error('Nejde vykreslit');
          var q = Math.max(0.88, Math.min(0.97, (typeof getUploadSettings === 'function' ? getUploadSettings().quality : 0.9) || 0.9));
          var blob = await jpeg(out, q); if (!blob) throw new Error('JPEG');
          var ts = Math.min(1, 320 / Math.max(out.width, out.height)), tc = document.createElement('canvas');
          tc.width = Math.max(1, Math.round(out.width * ts)); tc.height = Math.max(1, Math.round(out.height * ts));
          tc.getContext('2d').drawImage(out, 0, 0, tc.width, tc.height);
          var tb = await jpeg(tc, 0.72);
          var fd = new FormData();
          fd.append('file', blob, (p.name || 'edited').replace(/\.[^.]+$/, '') + '.jpg'); fd.append('galleryId', 'main'); fd.append('oldKey', p.key); fd.append('mode', opt.save);
          if (tb) fd.append('thumb', tb, 'thumb.jpg');
          var ok = false, last = '';
          for (var a = 1; a <= 3 && !ok; a++) {
            try { var r = await fetch('/api/photos/update', { method: 'POST', body: fd }); if (r.ok) ok = true; else { last = 'Server ' + r.status; if (r.status >= 400 && r.status < 500 && r.status !== 429) break; } }
            catch (e) { last = e.message; }
            if (!ok) await new Promise(function (s) { setTimeout(s, 800 * a); });
          }
          if (!ok) throw new Error(last || 'Uložení selhalo');
          before += p.size || 0; after += blob.size; done++;
        } catch (e) { fail++; console.warn('Dávka: fotka přeskočena', p.key, e); }
        bar.style.width = Math.round((i + 1) / list.length * 100) + '%';
      }
    } finally {
      window.showToast = realToast;
      ED.photo = bk.photo; ED.img = bk.img; ED.rotate = bk.rotate; ED.straighten = bk.straighten; ED.crop = bk.crop; ED.cropRect = bk.cropRect; ED.export = bk.exp; ED.filters = bk.filters; ED.stats = bk.stats; ED._suppressSnapshot = bk.sup;
      try { syncFilterSlidersFromState(); updateSharpenFilter(ED.filters.sharpen); applyFilters(); } catch (e) {}
      running = false; $('pbGo').disabled = false;
    }
    var msg = '✅ Hotovo: ' + done + ' fotek' + (fail ? ', ' + fail + ' se nepodařilo' : '') + (job.cancel ? ' (přerušeno)' : '') + '.';
    if (opt.save === 'replace' && done && before) msg += ' Velikost: ' + fmtMB(before) + ' → ' + fmtMB(after) + ' (ušetřeno ' + fmtMB(Math.max(0, before - after)) + ').';
    stat.textContent = msg; toast(msg, fail ? 'error' : 'success');
    if (opt.save === 'replace') {   // stejná adresa → prohlížeč by držel starou verzi; vynutit nové stažení (plná i náhled)
      stat.textContent = msg + ' Obnovuju náhledy…';
      await Promise.all(list.flatMap(function (p) { var t = typeof deriveThumbUrl === 'function' ? deriveThumbUrl(p.url) : p.url; return [p.url, t].map(function (u) { return fetch(u, { cache: 'reload' }).then(function (r) { return r.blob(); }).catch(function () {}); }); }));
      stat.textContent = msg;
    }
    try { await loadGallery(); if (typeof renderGallery === 'function') renderGallery(); } catch (e) {}
  }

  function addButtons() {
    var f = document.querySelector('#editorModal .editor-footer');
    if (f && !$('pbOpenF')) {
      var b = document.createElement('button'); b.className = 'btn'; b.id = 'pbOpenF'; b.textContent = '📋 Použít na další fotky'; b.title = 'Použít tyhle úpravy na víc fotek najednou'; b.onclick = open;
      f.insertBefore(b, f.querySelector('.btn-red') || null);
    }
    var ex = document.querySelector('#editorModal #ex-max');
    var row = ex && ex.parentNode && ex.parentNode.parentNode;
    if (row && !$('pbOpenE')) {
      var b2 = document.createElement('button'); b2.className = 'btn btn-sm'; b2.id = 'pbOpenE'; b2.style.cssText = 'margin-top:8px;width:100%'; b2.textContent = '📋 Použít na další fotky…'; b2.onclick = open;
      row.appendChild(b2);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addButtons); else addButtons();
  window.PhotoBatch = { open: open };
})();
