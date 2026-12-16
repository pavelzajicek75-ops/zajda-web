/* 🎵 Písnička dne — na úvodní stránce jedna písnička z článků (každý den jiná, pro všechny stejná).
   Klepnutím zahraje jen zvuk z YouTube; druhým klepnutím se zastaví. Bez písniček se karta neukáže. */
(function () {
  var host = document.getElementById('songDay'); if (!host) return;
  var frame = null, playing = false, song = null;
  function post(f) { if (frame && frame.contentWindow) frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func: f, args: [] }), '*'); }
  fetch('/api/articles/list').then(function (r) { return r.ok ? r.json() : []; }).then(function (arr) {
    if (!Array.isArray(arr)) return;
    var seen = {}, songs = [];
    arr.filter(function (a) { return a && a.published !== false && !a.unlisted && a.music && /^[\w-]{11}$/.test(a.music.id || ''); })
      .sort(function (a, b) { return (a.created || 0) - (b.created || 0); })
      .forEach(function (a) { if (!seen[a.music.id]) { seen[a.music.id] = 1; songs.push({ id: a.music.id, t: a.music.title || 'Píseň z článku', aid: a.id, at: a.title || '' }); } });
    if (!songs.length) return;
    var d = new Date(), day = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    song = songs[day % songs.length];
    host.textContent = '';
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'song-day-btn';
    var ic = document.createElement('span'); ic.textContent = '▶';
    var tx = document.createElement('span'); tx.innerHTML = '<small>🎵 Písnička dne</small>';
    var nm = document.createElement('strong'); nm.textContent = song.t; tx.appendChild(nm);
    btn.appendChild(ic); btn.appendChild(tx); host.appendChild(btn);
    var link = document.createElement('a'); link.href = '/article?id=' + encodeURIComponent(song.aid); link.className = 'song-day-from'; link.textContent = 'z článku: ' + song.at; host.appendChild(link);
    host.hidden = false;
    btn.onclick = function () {
      if (!frame) {
        frame = document.createElement('iframe'); frame.title = 'Písnička dne'; frame.allow = 'autoplay; encrypted-media'; frame.referrerPolicy = 'strict-origin-when-cross-origin';
        frame.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;border:0;left:0;top:0';
        frame.src = 'https://www.youtube-nocookie.com/embed/' + song.id + '?autoplay=1&playsinline=1&enablejsapi=1&rel=0';
        document.body.appendChild(frame); playing = true; ic.textContent = '⏸';
        try { navigator.sendBeacon('/api/music/play', new Blob([JSON.stringify({ id: song.id, title: song.t })], { type: 'application/json' })); } catch (e) {}
      } else { post(playing ? 'pauseVideo' : 'playVideo'); playing = !playing; ic.textContent = playing ? '⏸' : '▶'; }
    };
  }).catch(function () {});
})();
