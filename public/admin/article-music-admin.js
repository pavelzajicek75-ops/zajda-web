// 🎵 Hudba k článku — hledání písně (YouTube) nebo vložení odkazu. Stav drží window.ArtMusic.
(function () {
  var cur = null;
  var host = document.getElementById('artMusicBox');
  if (!host) return;
  host.innerHTML =
    '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
    '<input id="amQ" class="form-input" style="flex:1;min-width:180px" placeholder="🎵 Hudba k článku — napiš interpreta/písničku (např. u2) nebo vlož odkaz z YouTube">' +
    '<button type="button" class="btn btn-secondary" id="amGo">Najít</button></div>' +
    '<div id="amSel" style="margin-top:6px"></div><div id="amRes" style="margin-top:6px"></div>' +
    '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:10px"><input id="asName" class="form-input" style="flex:1;min-width:160px" maxlength="80" placeholder="📚 Série (název, např. Roadtrip po Balkáně) — nech prázdné, pokud článek není součástí série">' +
    '<input id="asPart" type="number" min="1" max="999" class="form-input" style="width:90px" placeholder="Díl č."></div>';
  var $ = function (i) { return document.getElementById(i); };
  function ytId(s) {
    var m = String(s || '').match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([\w-]{11})/);
    return m ? m[1] : (/^[\w-]{11}$/.test(String(s || '').trim()) ? s.trim() : '');
  }
  function esc(t) { return String(t || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function paint() {
    $('amSel').innerHTML = cur ? '<div style="padding:8px 10px;border-radius:10px;background:var(--surface-2)">🎶 <b>' + esc(cur.title || cur.id) + '</b>' +
      '<div style="margin:6px 0;display:flex;gap:14px;flex-wrap:wrap"><label><input type="radio" name="amMode" value="video"' + (cur.mode !== 'audio' ? ' checked' : '') + '> 🎬 s videem</label>' +
      '<label><input type="radio" name="amMode" value="audio"' + (cur.mode === 'audio' ? ' checked' : '') + '> 🔊 jen zvuk</label></div>' +
      '<input id="amNote" class="form-input" style="width:100%;margin:2px 0 8px" maxlength="200" placeholder="♪ Proč tahle písnička? (nepovinné, např. hrála nám v autě cestou do Chorvatska)" value="' + esc(cur.note || '') + '">' +
      '<button type="button" class="btn btn-secondary" id="amDel">🗑 Odebrat hudbu z článku</button></div>' : '';
    var nt = $('amNote'); if (nt) nt.oninput = function () { cur.note = nt.value; };
    var d = $('amDel'); if (d) d.onclick = function () { cur = null; paint(); $('amRes').textContent = 'Hudba odebrána — ulož článek.'; };
    Array.prototype.forEach.call(document.querySelectorAll('input[name=amMode]'), function (r) { r.onchange = function () { cur.mode = r.value; }; });
  }
  async function fetchTitle(id) {
    try { var r = await fetch('/api/music/title?id=' + encodeURIComponent(id)); var j = await r.json().catch(function () { return {}; }); return r.ok ? j : { error: j.error || ('HTTP ' + r.status) }; }
    catch (e) { return { error: 'bez připojení' }; }
  }
  async function autoTitle(id) {
    var j = await fetchTitle(id);
    if (!cur || cur.id !== id) return;
    if (j.title) { cur.title = j.label || j.title; $('amRes').textContent = '✔ Hudba vybrána — nezapomeň článek uložit.'; }
    else { cur.title = cur.title === '⏳ Načítám název…' ? '' : cur.title; $('amRes').textContent = '⚠️ Název se nepodařilo načíst' + (j.error ? ' (' + j.error + ')' : '') + ' — přehrávání to nevadí.'; }
    paint();
  }
  function pick(id, title) { cur = { id: id, title: title || '', mode: 'audio', note: '' }; $('amRes').innerHTML = ''; $('amQ').value = ''; paint(); }
  async function go() {
    var q = $('amQ').value.trim(); if (!q) return;
    var id = ytId(q);
    if (id) { pick(id, '⏳ Načítám název…'); autoTitle(id); return; }
    $('amRes').textContent = 'Hledám…';
    try {
      var r = await fetch('/api/music/search?q=' + encodeURIComponent(q));
      if (r.status === 501) {
        window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(q), '_blank', 'noopener');
        $('amRes').textContent = 'Vyhledávání v aplikaci není zapnuté (chybí YOUTUBE_API_KEY) — otevřel jsem YouTube: najdi písničku, zkopíruj odkaz a vlož ho sem.';
        return;
      }
      if (!r.ok) throw new Error(r.status);
      var d = await r.json();
      if (!d.items.length) { $('amRes').textContent = 'Nic nenalezeno.'; return; }
      $('amRes').innerHTML = d.items.map(function (i, n) {
        return '<div data-n="' + n + '" style="display:flex;gap:8px;align-items:center;padding:4px;cursor:pointer;border-radius:8px"><img src="' + esc(i.thumb) + '" width="60" height="45" style="border-radius:6px;object-fit:cover" alt=""><span><b>' + esc(i.title) + '</b><br><small>' + esc(i.channel) + '</small></span></div>';
      }).join('');
      Array.prototype.forEach.call($('amRes').children, function (el) {
        el.onclick = function () { var i = d.items[+el.getAttribute('data-n')]; pick(i.id, i.title); };
      });
    } catch (e) { $('amRes').textContent = 'Hledání se nepovedlo (' + e.message + ').'; }
  }
  $('amGo').onclick = go;
  $('amQ').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  /* 📋 Vložení odkazu z YouTube do textu článku → rovnou se nastaví jako hudba k článku (když tam ještě žádná není). */
  function bindPaste() {
    var ed = document.getElementById('artEditor'); if (!ed || ed._amPaste) return; ed._amPaste = true;
    ed.addEventListener('paste', function (e) {
      var t = ((e.clipboardData || window.clipboardData).getData('text') || '').trim();
      if (!/^https?:\/\/\S+$/.test(t)) return;
      var id = ytId(t); if (!id || cur) return;
      e.preventDefault(); pick(id, '⏳ Načítám název…'); autoTitle(id);
      if (typeof showToast === 'function') showToast('🎵 Odkaz z YouTube jsem nastavil jako hudbu k článku (políčko 🎵 pod textem).', 'success');
    });
  }
  bindPaste(); var _bp = 0; (function w() { bindPaste(); if (_bp++ < 40) setTimeout(w, 1000); })();
  window.ArtMusic = { getSeries: function () { var n = $('asName').value.trim(); return n ? { name: n, part: parseInt($('asPart').value, 10) || 1 } : null; }, setSeries: function (x) { $('asName').value = x && x.name ? x.name : ''; $('asPart').value = x && x.name ? (x.part || 1) : ''; }, get: function () { return cur; }, set: function (m) { cur = (m && m.id) ? { id: m.id, title: m.title || '', mode: m.mode === 'audio' ? 'audio' : 'video', note: m.note || '' } : null; paint(); $('amRes').innerHTML = ''; if (cur && (!cur.title || cur.title === 'Píseň z YouTube')) { cur.title = '⏳ Načítám název…'; paint(); autoTitle(cur.id); } } };
})();
