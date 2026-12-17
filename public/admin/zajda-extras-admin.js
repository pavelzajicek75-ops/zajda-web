/* zajda-extras-admin.js — „🎵 Hudba z cesty“, „📮 Dopisy budoucímu já“ a „❓ Zeptej se Zajdy“ v administraci.
   – Hudba: tlačítko u podsekce (výletu) → okno s řádky „Píseň – interpret | https://odkaz (nepovinné)“.
   – Dopisy + Otázky: panely dole v záložce ADMIN.
   Servery: functions/api/subsections/update.js (music), letters/*, ask/*. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function toast(m, t) { if (typeof showToast === 'function') showToast(m, t || 'info'); else alert(m); }
  function fmt(d) { try { var x = new Date(typeof d === 'number' ? d : (String(d).length <= 10 ? d + 'T12:00:00' : d)); return x.getDate() + '. ' + (x.getMonth() + 1) + '. ' + x.getFullYear(); } catch (e) { return d; } }
  async function api(url, body) {
    var r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
    return j;
  }
  function modal(title, innerHtml) {
    var m = document.createElement('div');
    m.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(5,8,18,.85);display:flex;align-items:center;justify-content:center;padding:12px';
    m.innerHTML = '<div style="background:var(--surface,#131a2c);color:var(--text,#fff);border:1px solid var(--border-soft,#2a3350);border-radius:16px;width:min(560px,100%);max-height:92vh;overflow:auto;padding:16px"><div style="font-weight:700;margin-bottom:10px">' + title + '</div>' + innerHtml + '</div>';
    m.addEventListener('click', function (e) { if (e.target === m) m.remove(); });
    document.body.appendChild(m); return m;
  }

  /* ---------- 🎵 Hudba z cesty ---------- */
  window.editSubsectionMusic = async function (id) {
    var cur = [];
    try { var a = await api('/api/subsections/list'); cur = ((Array.isArray(a) ? a : []).find(function (x) { return String(x.id) === String(id); }) || {}).music || []; } catch (e) {}
    var lines = cur.map(function (m) { return m.t + (m.u ? ' | ' + m.u : ''); }).join('\n');
    var m = modal('🎵 Hudba z cesty', '<p style="font-size:12.5px;color:var(--text-muted,#92a0bc);margin:0 0 8px">Jeden řádek = jedna písnička (max 8). Stačí <b>vložit odkaz z YouTube</b> — název se dotáhne sám. Případně <b>Vlastní název | https://odkaz</b>. Ukáže se na stránce výletu.</p>' +
      '<textarea id="xmText" rows="8" style="width:100%;padding:10px;border-radius:10px;background:var(--surface-2,#1a2338);color:inherit;border:1px solid var(--border-soft,#2a3350);font:inherit" placeholder="https://youtu.be/…  (název se doplní sám)">' + esc(lines) + '</textarea>' +
      '<div style="display:flex;gap:8px;margin-top:10px;justify-content:flex-end"><button class="btn" id="xmNo">Zrušit</button><button class="btn btn-blue" id="xmOk">💾 Uložit</button></div>');
    $('xmNo').onclick = function () { m.remove(); };
    $('xmOk').onclick = async function () {
      var music = $('xmText').value.split('\n').map(function (l) {
        l = l.trim(); if (!l) return null;
        if (/^https?:\/\//i.test(l)) return { t: '', u: l };            // jen odkaz → název se dotáhne sám
        var i = l.indexOf('|'); var t = (i < 0 ? l : l.slice(0, i)).trim(), u = i < 0 ? '' : l.slice(i + 1).trim(); return { t: t, u: u };
      }).filter(Boolean).slice(0, 8);
      var missing = 0;
      for (var k = 0; k < music.length; k++) {
        var mm = music[k]; if (mm.t) continue;
        var ym = String(mm.u).match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([\w-]{11})/);
        if (ym) { try { var jj = await api('/api/music/title?id=' + ym[1]); mm.t = jj.label || jj.title || ''; } catch (e) {} }
        if (!mm.t) { mm.t = 'Píseň ' + (k + 1); missing++; }
      }
      if (missing) toast('U ' + missing + ' odkazů se název nepodařilo načíst — doplň ho ručně: Název | odkaz', 'info');
      try { await api('/api/subsections/update', { id: id, music: music }); toast('Hudba uložena', 'success'); m.remove(); if (typeof loadSubsections === 'function') loadSubsections(); }
      catch (e) { toast('Uložení se nepodařilo: ' + e.message, 'error'); }
    };
  };

  /* ---------- 📮 Dopisy ---------- */
  var letters = [];
  function inYear() { var d = new Date(); d.setFullYear(d.getFullYear() + 1); return d.toISOString().slice(0, 10); }
  function renderLetters() {
    var box = $('lettersBody'); if (!box) return;
    var now = Date.now(), h = '';
    letters.slice().sort(function (a, b) { return String(a.unlockAt).localeCompare(String(b.unlockAt)); }).forEach(function (l) {
      var open = Date.parse(l.unlockAt + 'T00:00:00Z') <= now;
      h += '<div style="border-top:1px solid #263252;padding:8px 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><div style="flex:1 1 220px"><b>' + (open ? '📬' : '🔒') + ' ' + esc(l.title || 'Dopis') + '</b><br><small style="color:var(--text-muted)">Napsáno ' + esc(fmt(l.written)) + ' · odemkne ' + esc(fmt(l.unlockAt)) + '</small></div>' +
        '<button class="btn btn-sm" data-ed="' + esc(l.id) + '">✎ Upravit</button><button class="btn btn-sm btn-red" data-del="' + esc(l.id) + '">Smazat</button></div>';
    });
    box.innerHTML = h || '<span style="color:var(--text-muted);font-size:13px">Zatím žádný dopis.</span>';
    box.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = async function () { if (!confirm('Smazat dopis? Nejde to vrátit.')) return; try { letters = (await api('/api/letters/delete', { id: b.dataset.del })).list; renderLetters(); } catch (e) { toast(e.message, 'error'); } }; });
    box.querySelectorAll('[data-ed]').forEach(function (b) { b.onclick = function () { var l = letters.filter(function (x) { return x.id === b.dataset.ed; })[0]; if (l) { $('ltId').value = l.id; $('ltTitle').value = l.title || ''; $('ltDate').value = l.unlockAt; $('ltText').value = l.text; $('ltText').focus(); } }; });
  }
  async function loadLetters() { try { letters = await api('/api/letters/list?admin=1'); renderLetters(); } catch (e) { if ($('lettersBody')) $('lettersBody').textContent = '⚠️ ' + e.message; } }

  /* ---------- ❓ Otázky ---------- */
  var asks = [];
  function renderAsks() {
    var box = $('askBody'); if (!box) return;
    var un = asks.filter(function (x) { return !x.published; }).length, hd = $('askBadge'); if (hd) hd.textContent = un ? ' (' + un + ' čeká)' : '';
    box.innerHTML = asks.map(function (x) {
      return '<div style="border-top:1px solid #263252;padding:8px 0"><div><b>❓ ' + esc(x.q) + '</b><br><small style="color:var(--text-muted)">' + (x.name ? esc(x.name) + ' · ' : '') + esc(fmt(x.created)) + (x.published ? ' · ✅ zveřejněno' : (x.a ? ' · 📝 koncept odpovědi' : ' · ⏳ čeká na odpověď')) + '</small></div>' +
        '<textarea data-a="' + esc(x.id) + '" rows="3" style="width:100%;margin-top:6px;padding:8px;border-radius:10px;background:var(--surface-2,#1a2338);color:inherit;border:1px solid var(--border-soft,#2a3350);font:inherit" placeholder="Tvoje odpověď…">' + esc(x.a || '') + '</textarea>' +
        '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button class="btn btn-sm btn-blue" data-pub="' + esc(x.id) + '">🌍 Uložit a zveřejnit</button><button class="btn btn-sm" data-save="' + esc(x.id) + '">💾 Jen uložit (skryté)</button>' + (x.published ? '<button class="btn btn-sm" data-hide="' + esc(x.id) + '">🙈 Skrýt</button>' : '') + '<button class="btn btn-sm btn-red" data-rm="' + esc(x.id) + '">Smazat</button></div></div>';
    }).join('') || '<span style="color:var(--text-muted);font-size:13px">Zatím žádné otázky.</span>';
    function ans(id) { var t = box.querySelector('textarea[data-a="' + id + '"]'); return t ? t.value : ''; }
    async function go(body, okMsg) { try { asks = (await api('/api/ask/manage', body)).list; renderAsks(); toast(okMsg, 'success'); } catch (e) { toast(e.message, 'error'); } }
    box.querySelectorAll('[data-pub]').forEach(function (b) { b.onclick = function () { go({ action: 'answer', id: b.dataset.pub, answer: ans(b.dataset.pub), publish: true }, 'Odpověď zveřejněna'); }; });
    box.querySelectorAll('[data-save]').forEach(function (b) { b.onclick = function () { go({ action: 'answer', id: b.dataset.save, answer: ans(b.dataset.save), publish: false }, 'Uloženo (skryté)'); }; });
    box.querySelectorAll('[data-hide]').forEach(function (b) { b.onclick = function () { go({ action: 'answer', id: b.dataset.hide, answer: ans(b.dataset.hide), publish: false }, 'Skryto'); }; });
    box.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { if (confirm('Smazat otázku i s odpovědí?')) go({ action: 'delete', id: b.dataset.rm }, 'Smazáno'); }; });
  }
  async function loadAsks() { try { asks = await api('/api/ask/list?all=1'); renderAsks(); } catch (e) { if ($('askBody')) $('askBody').textContent = '⚠️ ' + e.message; } }

  function mount() {
    var host = $('admin'); if (!host || $('extrasBox')) return;
    var box = document.createElement('div'); box.id = 'extrasBox'; box.style.cssText = 'margin:0 0 2rem';
    box.innerHTML =
      '<h3 style="margin-bottom:.5rem">📮 Dopisy budoucímu já</h3>' +
      '<p style="font-size:12.5px;color:var(--text-muted);margin:0 0 8px">Napíšeš dopis, zvolíš den odemčení. Do té doby je na webu vidět jen zapečetěná obálka s datem — text ani titulek se zveřejní až v ten den.</p>' +
      '<input type="hidden" id="ltId"><div style="display:grid;gap:6px;max-width:640px">' +
      '<input class="form-input" id="ltTitle" maxlength="80" placeholder="Titulek (ukáže se až po odemčení)">' +
      '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><label style="font-size:13px">Odemknout dne</label><input class="form-input" type="date" id="ltDate" style="width:auto"><button class="btn btn-sm" type="button" id="ltYear">za rok</button><button class="btn btn-sm" type="button" id="lt6m">za půl roku</button></div>' +
      '<textarea class="form-input" id="ltText" rows="6" maxlength="8000" placeholder="Milý Zajdo za rok…"></textarea>' +
      '<div style="display:flex;gap:6px"><button class="btn btn-blue" id="ltSave">💾 Zapečetit dopis</button><button class="btn" id="ltNew" type="button">Nový</button></div></div>' +
      '<div id="lettersBody" style="margin-top:10px;max-width:760px">Načítám…</div>' +
      '<h3 style="margin:1.6rem 0 .5rem">❓ Zeptej se Zajdy<span id="askBadge" style="color:#38bdf8"></span></h3>' +
      '<p style="font-size:12.5px;color:var(--text-muted);margin:0 0 8px">Otázky od čtenářů (formulář je zapnutý spolu s „Napiš mi“ v Nastavení webu). Veřejně se ukáže jen to, co zveřejníš, i s tvou odpovědí.</p>' +
      '<div id="askBody" style="max-width:760px">Načítám…</div>';
    host.appendChild(box);
    $('ltDate').value = inYear();
    $('ltYear').onclick = function () { $('ltDate').value = inYear(); };
    $('lt6m').onclick = function () { var d = new Date(); d.setMonth(d.getMonth() + 6); $('ltDate').value = d.toISOString().slice(0, 10); };
    $('ltNew').onclick = function () { $('ltId').value = ''; $('ltTitle').value = ''; $('ltText').value = ''; $('ltDate').value = inYear(); };
    $('ltSave').onclick = async function () {
      try { letters = (await api('/api/letters/save', { id: $('ltId').value || undefined, title: $('ltTitle').value, text: $('ltText').value, unlockAt: $('ltDate').value })).list; renderLetters(); $('ltNew').click(); toast('📮 Dopis uložen a zapečetěn', 'success'); }
      catch (e) { toast(e.message, 'error'); }
    };
    loadLetters(); loadAsks();
  }

  /* ---------- 📝 Co je rozepsané ---------- */
  window.showDrafts = async function () {
    var m = modal('📝 Co je rozepsané', '<div id="drBody">Načítám…</div>');
    try {
      var arr = await api('/api/articles/list'); arr = Array.isArray(arr) ? arr : [];
      var now = Date.now(), DAY = 86400000;
      var drafts = arr.filter(function (a) { return a.published === false && !a.publishAt; }).sort(function (a, b) { return (b.created || 0) - (a.created || 0); });
      var sched = arr.filter(function (a) { return a.published === false && a.publishAt; }).sort(function (a, b) { return String(a.publishAt).localeCompare(String(b.publishAt)); });
      var last = arr.filter(function (a) { return a.published !== false; }).map(function (a) { return a.created || 0; }).sort(function (a, b) { return b - a; })[0] || 0;
      function row(a, extra) {
        return '<div style="display:flex;gap:8px;align-items:center;border-top:1px solid var(--border-soft,#263252);padding:6px 0;font-size:13.5px"><span style="flex:1"><b>' + esc(a.title || 'Bez názvu') + '</b><br><span style="color:var(--text-muted)">' + extra + '</span></span><button class="btn btn-sm" data-edit="' + esc(a.id) + '">✏️ Upravit</button></div>';
      }
      var h = '';
      if (last) { var d = Math.floor((now - last) / DAY); h += '<p style="font-size:13px;margin:0 0 10px">' + (d >= 14 ? '⏰ Poslední článek vyšel před <b>' + d + ' dny</b>.' : '✅ Poslední článek vyšel před ' + d + ' dny.') + '</p>'; }
      h += '<h4 style="margin:6px 0">📝 Koncepty (' + drafts.length + ')</h4>' + (drafts.map(function (a) { var dd = a.created ? Math.floor((now - a.created) / DAY) : 0; return row(a, 'rozepsáno před ' + dd + ' dny' + (dd >= 30 ? ' ⚠️ leží dlouho' : '')); }).join('') || '<p style="font-size:13px;color:var(--text-muted)">Žádné koncepty.</p>');
      h += '<h4 style="margin:14px 0 6px">🗓️ Naplánované (' + sched.length + ')</h4>' + (sched.map(function (a) { return row(a, 'vyjde ' + esc(String(a.publishAt).replace('T', ' ').slice(0, 16))); }).join('') || '<p style="font-size:13px;color:var(--text-muted)">Nic naplánováno.</p>');
      $('drBody').innerHTML = h;
      $('drBody').querySelectorAll('[data-edit]').forEach(function (b) { b.onclick = function () { m.remove(); if (typeof editArticle === 'function') editArticle(b.getAttribute('data-edit')); }; });
    } catch (e) { $('drBody').textContent = 'Nepodařilo se načíst: ' + e.message; }
  };

  /* ---------- 🎵 Statistiky písniček ---------- */
  window.showMusicStats = async function () {
    var m = modal('🎵 Statistiky písniček', '<div id="msBody">Načítám…</div>');
    try {
      var j = await api('/api/music/stats'), it = j.items || [];
      $('msBody').innerHTML = it.length ? '<p style="font-size:12.5px;color:var(--text-muted);margin:0 0 8px">Kolikrát si čtenáři písničku pustili (jeden člověk max. jednou za 10 minut).</p>' + it.map(function (x, n) {
        return '<div style="display:flex;gap:10px;border-top:1px solid var(--border-soft,#263252);padding:6px 0;font-size:13.5px"><span style="width:22px;color:var(--text-muted)">' + (n + 1) + '.</span><span style="flex:1"><a href="https://www.youtube.com/watch?v=' + esc(x.id) + '" target="_blank" rel="noopener">' + esc(x.t || x.id) + '</a><br><span style="color:var(--text-muted)">naposledy ' + fmt(x.last) + '</span></span><b>' + x.n + '×</b></div>';
      }).join('') : '<p style="font-size:13.5px">Zatím si nikdo žádnou písničku nepustil.</p>';
    } catch (e) { $('msBody').textContent = 'Nepodařilo se načíst: ' + e.message; }
  };


  /* ---------- 🎵 Hudba k článkům (hromadně) ---------- */
  function ytIdOf(u) { var m = String(u || '').match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([\w-]{11})/); return m ? m[1] : (/^[\w-]{11}$/.test(String(u || '').trim()) ? String(u).trim() : ''); }
  async function titleOf(id) { try { var j = await api('/api/music/title?id=' + id); return j.label || j.title || ''; } catch (e) { return ''; } }
  window.showMusicTable = async function () {
    var m = modal('🎵 Hudba k článkům', '<div id="mtBody">Načítám…</div>');
    var arts;
    try { arts = await api('/api/articles/list'); arts = (Array.isArray(arts) ? arts : []).sort(function (a, b) { return (b.created || 0) - (a.created || 0); }); }
    catch (e) { $('mtBody').textContent = 'Nepodařilo se načíst: ' + e.message; return; }
    var inp = 'width:100%;padding:6px 8px;border-radius:8px;background:var(--surface-2,#1a2338);color:inherit;border:1px solid var(--border-soft,#2a3350);font:inherit;font-size:13px';
    $('mtBody').innerHTML = '<p style="font-size:12.5px;color:var(--text-muted);margin:0 0 8px">Vlož odkaz z YouTube ke každému článku, ke kterému chceš hudbu. Název se doplní sám. Prázdné políčko = hudba beze změny; napiš „-“ pro odebrání.</p>' +
      '<div style="max-height:55vh;overflow:auto">' + arts.map(function (a, n) {
        var cur = a.music && a.music.id ? a.music : null;
        return '<div style="display:grid;grid-template-columns:1fr;gap:4px;border-top:1px solid var(--border-soft,#263252);padding:8px 0"><b style="font-size:13.5px">' + esc(a.title || 'Bez názvu') + '</b>' +
          (cur ? '<span style="font-size:12px;color:var(--text-muted)">Teď: 🎶 ' + esc(cur.title || cur.id) + '</span>' : '') +
          '<div style="display:flex;gap:6px"><input data-n="' + n + '" style="' + inp + '" placeholder="https://youtu.be/…">' +
          '<select data-m="' + n + '" style="' + inp + ';width:110px"><option value="audio"' + (!cur || cur.mode === 'audio' ? ' selected' : '') + '>🔊 zvuk</option><option value="video"' + (cur && cur.mode === 'video' ? ' selected' : '') + '>🎬 video</option></select></div></div>';
      }).join('') + '</div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="btn" id="mtNo">Zavřít</button><button class="btn btn-blue" id="mtOk">💾 Uložit změny</button></div>';
    $('mtNo').onclick = function () { m.remove(); };
    $('mtOk').onclick = async function () {
      var ok = 0, fail = 0, btn = $('mtOk'); btn.disabled = true; btn.textContent = 'Ukládám…';
      for (var n = 0; n < arts.length; n++) {
        var v = ($('mtBody').querySelector('[data-n="' + n + '"]').value || '').trim(); if (!v) continue;
        var a = arts[n], music = null;
        if (v !== '-') {
          var id = ytIdOf(v); if (!id) { fail++; continue; }
          music = { id: id, title: await titleOf(id) || (a.music && a.music.id === id ? a.music.title : '') || '', mode: $('mtBody').querySelector('[data-m="' + n + '"]').value, note: a.music && a.music.id === id ? (a.music.note || '') : '' };
        }
        try {
          var r = await fetch('/api/articles/update', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: a.id, music: music }) });
          if (r.ok) ok++; else fail++;
        } catch (e) { fail++; }
      }
      toast(ok + ' článků uloženo' + (fail ? ', ' + fail + ' se nepovedlo' : ''), fail ? 'error' : 'success');
      if (ok && !fail) m.remove(); else { btn.disabled = false; btn.textContent = '💾 Uložit změny'; }
    };
  };

  /* ---------- 🎶 Písničky, které mě vystihují (stránka O Zajdovi) ---------- */
  window.editAboutSongs = async function () {
    var cur = []; try { cur = (await api('/api/about/songs')).items || []; } catch (e) {}
    var inp = 'width:100%;padding:7px 9px;border-radius:8px;background:var(--surface-2,#1a2338);color:inherit;border:1px solid var(--border-soft,#2a3350);font:inherit;font-size:13px';
    var rows = ''; for (var i = 0; i < 5; i++) { var c = cur[i] || {}; rows += '<div style="border-top:1px solid var(--border-soft,#263252);padding:8px 0;display:grid;gap:5px"><input data-u="' + i + '" style="' + inp + '" placeholder="Odkaz z YouTube ' + (i + 1) + '" value="' + (c.id ? 'https://youtu.be/' + esc(c.id) : '') + '"><div style="font-size:12px;color:var(--text-muted)" data-tl="' + i + '">' + esc(c.t || '') + '</div><input data-nt="' + i + '" maxlength="240" style="' + inp + '" placeholder="Jedna věta — proč mě vystihuje" value="' + esc(c.note || '') + '"></div>'; }
    var m = modal('🎶 Písničky, které mě vystihují', '<p style="font-size:12.5px;color:var(--text-muted);margin:0 0 8px">Až 5 písniček, každá s jednou větou. Ukážou se na stránce „O Zajdovi". Název se doplní sám z odkazu.</p>' + rows + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="btn" id="asNo">Zrušit</button><button class="btn btn-blue" id="asOk">💾 Uložit</button></div>');
    $('asNo').onclick = function () { m.remove(); };
    $('asOk').onclick = async function () {
      var items = [], btn = $('asOk'); btn.disabled = true;
      for (var i = 0; i < 5; i++) {
        var u = m.querySelector('[data-u="' + i + '"]').value.trim(); if (!u) continue;
        var id = ytIdOf(u); if (!id) { toast('Řádek ' + (i + 1) + ': není odkaz z YouTube', 'error'); btn.disabled = false; return; }
        var prev = cur.filter(function (x) { return x.id === id; })[0];
        items.push({ id: id, t: (prev && prev.t) || await titleOf(id) || 'Píseň ' + (i + 1), note: m.querySelector('[data-nt="' + i + '"]').value.trim() });
      }
      try { await api('/api/about/songs', { items: items }); toast('Písničky uloženy', 'success'); m.remove(); } catch (e) { toast('Uložení se nepovedlo: ' + e.message, 'error'); btn.disabled = false; }
    };
  };
  /* tlačítka do lišty Články + připomínka stažení zálohy */
  function toolbar() {
    var q = document.querySelector('[data-key="quickEntry"]'); if (!q || $('btnDrafts')) return;
    var b1 = document.createElement('button'); b1.className = 'btn btn-sm'; b1.id = 'btnDrafts'; b1.type = 'button'; b1.textContent = '📝 Rozepsané'; b1.onclick = window.showDrafts;
    var b2 = document.createElement('button'); b2.className = 'btn btn-sm'; b2.id = 'btnMusicStats'; b2.type = 'button'; b2.textContent = '🎵 Statistiky písniček'; b2.onclick = window.showMusicStats;
    var b3 = document.createElement('button'); b3.className = 'btn btn-sm'; b3.id = 'btnMusicTable'; b3.type = 'button'; b3.textContent = '🎵 Hudba k článkům'; b3.onclick = window.showMusicTable;
    var b4 = document.createElement('button'); b4.className = 'btn btn-sm'; b4.id = 'btnAboutSongs'; b4.type = 'button'; b4.textContent = '🎶 Písničky o mně'; b4.onclick = window.editAboutSongs;
    q.insertAdjacentElement('afterend', b4); q.insertAdjacentElement('afterend', b3); q.insertAdjacentElement('afterend', b2); q.insertAdjacentElement('afterend', b1);
  }
  function backupBanner() {
    if ($('backupBanner')) return;
    var last = 0, hide = 0; try { last = Number(localStorage.getItem('lastBackupDownload')) || 0; hide = Number(localStorage.getItem('backupBannerHide')) || 0; } catch (e) {}
    if (Date.now() - hide < 7 * 86400000) return;
    var days = last ? Math.floor((Date.now() - last) / 86400000) : null;
    if (days !== null && days < 30) return;
    var b = document.createElement('div'); b.id = 'backupBanner';
    b.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:14px;z-index:9000;max-width:94vw;padding:10px 14px;border-radius:12px;background:#3b2a12;color:#ffe9c4;border:1px solid #8a5a16;font-size:13.5px;box-shadow:0 4px 18px rgba(0,0,0,.5)';
    b.innerHTML = '💾 ' + (days === null ? 'Zálohu webu sis ještě nestáhl do počítače.' : 'Poslední stažená záloha je stará <b>' + days + ' dní</b>.') + ' <button class="btn btn-sm" id="bbGo">Stáhnout</button> <button class="btn btn-sm" id="bbX">Později</button>';
    document.body.appendChild(b);
    $('bbX').onclick = function () { try { localStorage.setItem('backupBannerHide', String(Date.now())); } catch (e) {} b.remove(); };
    $('bbGo').onclick = function () { b.remove(); if (typeof showTab === 'function') showTab('admin'); var f = document.querySelector('#autoBackupList, #fullBackupBtn, [id*="ackup"]'); if (f && f.scrollIntoView) f.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
  }
  var tries = 0;
  (function wait() { toolbar(); if (!$('btnDrafts') && tries++ < 40) setTimeout(wait, 500); })();
  setTimeout(backupBanner, 4000);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
