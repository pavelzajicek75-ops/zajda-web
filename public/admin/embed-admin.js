/* 🎧 Vložení zvuku / videa do článku: odkaz na YouTube (bez sledování, youtube-nocookie),
   nebo přímý odkaz na zvukový/video soubor (mp3, m4a, ogg, wav, mp4, webm) přes https. */
(function () {
  'use strict';
  function esc(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function youtubeId(u) {
    var m = String(u).match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})(?:[?&#].*)?$/i);
    return m ? m[1] : null;
  }
  function mediaKind(u) {
    var p; try { p = new URL(u).pathname; } catch (e) { return null; }
    if (/\.(mp3|m4a|ogg|oga|wav|aac)$/i.test(p)) return 'audio';
    if (/\.(mp4|webm|mov|m4v)$/i.test(p)) return 'video';
    return null;
  }
  // Vrací HTML k vložení, nebo null, když odkaz není podporovaný.
  function buildEmbed(url, mode) {
    url = String(url || '').trim();
    if (!/^https:\/\//i.test(url)) return null;
    var id = youtubeId(url);
    if (id && mode === 'audio') {
      return '<div class="yt-audio" contenteditable="false" data-yt="' + id + '" style="display:flex;align-items:center;gap:12px;margin:1rem 0;padding:12px 14px;border-radius:12px;background:rgba(127,127,127,.15);cursor:pointer">' +
        '<span class="yt-audio-btn" style="flex:none;width:42px;height:42px;border-radius:50%;background:#c9a3ff;color:#111;display:grid;place-items:center">▶</span>' +
        '<span>🔊 Poslechnout (zvuk z YouTube)</span></div><p><br></p>';
    }
    if (id) {
      return '<div class="embed-wrap" contenteditable="false" style="position:relative;padding-top:56.25%;margin:1rem 0;border-radius:8px;overflow:hidden;background:#000">' +
        '<iframe src="https://www.youtube-nocookie.com/embed/' + id + '" title="Video z YouTube" loading="lazy" allowfullscreen ' +
        'referrerpolicy="strict-origin-when-cross-origin" style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe></div><p><br></p>';
    }
    var k = mediaKind(url);
    if (k === 'audio') return '<p><audio controls preload="none" src="' + esc(url) + '" style="width:100%">Prohlížeč nepodporuje přehrávání zvuku.</audio></p>';
    if (k === 'video') return '<p><video controls playsinline preload="metadata" src="' + esc(url) + '" style="max-width:100%;border-radius:8px">Prohlížeč nepodporuje přehrávání videa.</video></p>';
    return null;
  }
  window.EmbedMedia = { buildEmbed: buildEmbed, youtubeId: youtubeId };

  var css = document.createElement('style');
  css.textContent = '#artEditor .embed-wrap iframe{pointer-events:none}#embRm{position:fixed;z-index:9999;display:none;border:0;border-radius:8px;padding:6px 10px;background:#c0392b;color:#fff;font:600 13px sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.4)}';
  document.head.appendChild(css);
  var rm = document.createElement('button'); rm.id = 'embRm'; rm.type = 'button'; rm.textContent = '🗑 Odstranit z článku';
  document.body.appendChild(rm);
  var target = null, hideT = null;
  var SEL = '.embed-wrap, .yt-audio, audio, video';
  function showFor(el) {
    clearTimeout(hideT); target = el;
    var r = el.getBoundingClientRect(); rm.style.display = 'block';
    rm.style.left = Math.max(4, r.left + 8) + 'px'; rm.style.top = Math.max(4, r.top + 8) + 'px';
  }
  function hideSoon() { clearTimeout(hideT); hideT = setTimeout(function () { rm.style.display = 'none'; }, 400); }
  document.addEventListener('mouseover', function (e) {
    var ed = document.getElementById('artEditor'); if (!ed || !e.target.closest) return;
    var el = e.target.closest(SEL);
    if (el && ed.contains(el)) showFor(el); else if (!e.target.closest('#embRm')) hideSoon();
  });
  document.addEventListener('click', function (e) {
    var ed = document.getElementById('artEditor'); if (!ed || !e.target.closest) return;
    var el = e.target.closest(SEL);
    if (el && ed.contains(el)) showFor(el);   // dotyk na mobilu: klepnutí ukáže tlačítko
  });
  rm.addEventListener('mouseenter', function () { clearTimeout(hideT); });
  rm.addEventListener('click', function () {
    if (!target) return;
    var n = target.nextElementSibling;
    if (n && n.tagName === 'P' && n.innerHTML === '<br>') n.remove();
    var p = target.parentElement; target.remove();
    if (p && p.tagName === 'P' && !p.textContent.trim() && !p.querySelector('img,iframe,audio,video')) p.remove();
    rm.style.display = 'none'; target = null;
    var ed = document.getElementById('artEditor'); if (ed) ed.dispatchEvent(new Event('input', { bubbles: true }));
    if (typeof showToast === 'function') showToast('Odstraněno z článku — nezapomeň uložit.', 'success');
  });

  window.insertMedia = function () {
    var ed = document.getElementById('artEditor'); if (!ed) return;
    var sel = window.getSelection(), range = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
    var ov = document.createElement('div');
    ov.style.cssText = 'position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.6);display:grid;place-items:center;padding:16px';
    ov.innerHTML = '<div style="background:var(--surface,#fff);color:var(--text,#111);border-radius:14px;padding:18px;max-width:440px;width:100%;box-sizing:border-box">' +
      '<h3 style="margin:0 0 10px">🎧 Vložit zvuk / video</h3>' +
      '<input id="emU" class="form-input" style="width:100%;box-sizing:border-box" placeholder="Odkaz z YouTube nebo přímý https odkaz na mp3/mp4">' +
      '<div style="margin:10px 0;display:flex;gap:16px;flex-wrap:wrap"><label><input type="radio" name="emM" value="video" checked> 🎬 video (s obrazem)</label><label><input type="radio" name="emM" value="audio"> 🔊 jen zvuk (YouTube)</label></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn btn-secondary" id="emC">Zrušit</button><button type="button" class="btn btn-primary" id="emOk">Vložit</button></div></div>';
    document.body.appendChild(ov);
    var u = ov.querySelector('#emU'); u.focus();
    function close() { ov.remove(); ed.focus(); if (range) { var s2 = window.getSelection(); s2.removeAllRanges(); s2.addRange(range); } }
    ov.querySelector('#emC').onclick = close;
    ov.querySelector('#emOk').onclick = function () {
      var url = u.value.trim(); var mode = ov.querySelector('input[name=emM]:checked').value;
      var html = buildEmbed(url, mode);
      if (!html) { if (typeof showToast === 'function') showToast('Tenhle odkaz neumím vložit. Použij YouTube nebo přímý odkaz na mp3/mp4 přes https.', 'error'); return; }
      close();
      var before = ed.innerHTML.length;
      document.execCommand('insertHTML', false, html);
      if (ed.innerHTML.length === before) ed.insertAdjacentHTML('beforeend', html);
    };
  };
})();
