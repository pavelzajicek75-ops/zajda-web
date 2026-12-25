// 🎵 Písnička k milníku na timeline — stejný postup jako u článků: hledání (YouTube) nebo vložení odkazu, název se dotáhne sám.
// Stav drží window.TlMusic ({get,set}); timeline-admin.js ho čte při ukládání milníku.
(function () {
  var cur = null;
  var $ = function (i) { return document.getElementById(i); };
  function ytId(s) {
    var m = String(s || '').match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([\w-]{11})/);
    return m ? m[1] : (/^[\w-]{11}$/.test(String(s || '').trim()) ? String(s).trim() : '');
  }
  function esc(t) { return String(t || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mount() {
    var host = $('tlMusicBox'); if (!host) return false;
    if ($('tmQ')) return true;
    host.innerHTML =
      '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
      '<input id="tmQ" class="form-input" style="flex:1;min-width:180px" placeholder="🎵 Písnička k milníku — napiš interpreta/písničku nebo vlož odkaz z YouTube">' +
      '<button type="button" class="btn btn-secondary" id="tmGo">Najít</button></div>' +
      '<div id="tmSel" style="margin-top:6px"></div><div id="tmRes" style="margin-top:6px"></div>';
    $('tmGo').onclick = go;
    $('tmQ').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    paint();
    return true;
  }
  function paint() {
    var sel = $('tmSel'); if (!sel) return;
    sel.innerHTML = cur ? '<div style="padding:8px 10px;border-radius:10px;background:var(--surface-2)">🎶 <b>' + esc(cur.title || cur.id) + '</b>' +
      '<div style="margin:6px 0;display:flex;gap:14px;flex-wrap:wrap"><label><input type="radio" name="tmMode" value="video"' + (cur.mode !== 'audio' ? ' checked' : '') + '> 🎬 s videem</label>' +
      '<label><input type="radio" name="tmMode" value="audio"' + (cur.mode === 'audio' ? ' checked' : '') + '> 🔊 jen zvuk</label></div>' +
      '<input id="tmNote" class="form-input" style="width:100%;margin:2px 0 8px" maxlength="200" placeholder="♪ Proč tahle písnička? (nepovinné)" value="' + esc(cur.note || '') + '">' +
      '<button type="button" class="btn btn-secondary" id="tmDel">🗑 Odebrat písničku z milníku</button></div>' : '';
    var nt = $('tmNote'); if (nt) nt.oninput = function () { cur.note = nt.value; };
    var d = $('tmDel'); if (d) d.onclick = function () { cur = null; paint(); $('tmRes').textContent = 'Písnička odebrána — ulož milník.'; };
    Array.prototype.forEach.call(document.querySelectorAll('input[name=tmMode]'), function (r) { r.onchange = function () { cur.mode = r.value; }; });
  }
  async function fetchTitle(id) {
    try { var r = await fetch('/api/music/title?id=' + encodeURIComponent(id)); var j = await r.json().catch(function () { return {}; }); return r.ok ? j : { error: j.error || ('HTTP ' + r.status) }; }
    catch (e) { return { error: 'bez připojení' }; }
  }
  async function autoTitle(id) {
    var j = await fetchTitle(id);
    if (!cur || cur.id !== id) return;
    if (j.title) { cur.title = j.label || j.title; $('tmRes').textContent = '✔ Písnička vybrána — nezapomeň milník uložit.'; }
    else { if (cur.title === '⏳ Načítám název…') cur.title = ''; $('tmRes').textContent = '⚠️ Název se nepodařilo načíst' + (j.error ? ' (' + j.error + ')' : '') + ' — přehrávání to nevadí.'; }
    paint();
  }
  function pick(id, title) { cur = { id: id, title: title || '', mode: 'audio', note: '' }; $('tmRes').innerHTML = ''; $('tmQ').value = ''; paint(); }
  async function go() {
    var q = $('tmQ').value.trim(); if (!q) return;
    var id = ytId(q);
    if (id) { pick(id, '⏳ Načítám název…'); autoTitle(id); return; }
    $('tmRes').textContent = 'Hledám…';
    try {
      var r = await fetch('/api/music/search?q=' + encodeURIComponent(q));
      if (r.status === 501) {
        window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(q), '_blank', 'noopener');
        $('tmRes').textContent = 'Vyhledávání v aplikaci není zapnuté — otevřel jsem YouTube: najdi písničku, zkopíruj odkaz a vlož ho sem.';
        return;
      }
      if (!r.ok) throw new Error(r.status);
      var d = await r.json();
      if (!d.items.length) { $('tmRes').textContent = 'Nic nenalezeno.'; return; }
      $('tmRes').innerHTML = d.items.map(function (i, n) {
        return '<div data-n="' + n + '" style="display:flex;gap:8px;align-items:center;padding:4px;cursor:pointer;border-radius:8px"><img src="' + esc(i.thumb) + '" width="60" height="45" style="border-radius:6px;object-fit:cover" alt=""><span><b>' + esc(i.title) + '</b><br><small>' + esc(i.channel) + '</small></span></div>';
      }).join('');
      Array.prototype.forEach.call($('tmRes').children, function (el) { el.onclick = function () { var i = d.items[+el.getAttribute('data-n')]; pick(i.id, i.title); }; });
    } catch (e) { $('tmRes').textContent = 'Hledání se nepovedlo (' + e.message + ').'; }
  }
  window.TlMusic = {
    get: function () { return cur; },
    set: function (m) {
      cur = (m && m.id) ? { id: m.id, title: m.title || '', mode: m.mode === 'audio' ? 'audio' : 'video', note: m.note || '' } : null;
      if (mount()) { paint(); if ($('tmRes')) $('tmRes').innerHTML = ''; }
    }
  };
  var n = 0; (function w() { if (!mount() && n++ < 60) setTimeout(w, 500); })();
})();
