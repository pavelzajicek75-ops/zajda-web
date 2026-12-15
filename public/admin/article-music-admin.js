// 🎵 Hudba k článku — hledání písně (YouTube) nebo vložení odkazu. Stav drží window.ArtMusic.
(function () {
  var cur = null;
  var host = document.getElementById('artMusicBox');
  if (!host) return;
  host.innerHTML =
    '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
    '<input id="amQ" class="form-input" style="flex:1;min-width:180px" placeholder="🎵 Hudba k článku — napiš interpreta/písničku (např. u2) nebo vlož odkaz z YouTube">' +
    '<button type="button" class="btn btn-secondary" id="amGo">Najít</button></div>' +
    '<div id="amSel" style="margin-top:6px"></div><div id="amRes" style="margin-top:6px"></div>';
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
      '<button type="button" class="btn btn-secondary" id="amDel">🗑 Odebrat hudbu z článku</button></div>' : '';
    var d = $('amDel'); if (d) d.onclick = function () { cur = null; paint(); $('amRes').textContent = 'Hudba odebrána — ulož článek.'; };
    Array.prototype.forEach.call(document.querySelectorAll('input[name=amMode]'), function (r) { r.onchange = function () { cur.mode = r.value; }; });
  }
  function pick(id, title) { cur = { id: id, title: title || '', mode: 'video' }; $('amRes').innerHTML = ''; $('amQ').value = ''; paint(); }
  async function go() {
    var q = $('amQ').value.trim(); if (!q) return;
    var id = ytId(q);
    if (id) { pick(id, 'Píseň z YouTube'); $('amRes').textContent = '✔ Hudba vybrána — nezapomeň článek uložit.'; return; }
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
  window.ArtMusic = { get: function () { return cur; }, set: function (m) { cur = (m && m.id) ? { id: m.id, title: m.title || '', mode: m.mode === 'audio' ? 'audio' : 'video' } : null; paint(); $('amRes').innerHTML = ''; } };
})();
