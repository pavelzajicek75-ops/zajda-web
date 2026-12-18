/* linkcheck-templates-admin.js — „🔗 Vnější odkazy a písničky“ (rozbité odkazy a smazané písničky v článcích)
   a „📋 Šablona“ (předvyplní nový článek: nadpisy, štítky, pár vět). Server: functions/api/admin/check-links.js */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function toast(m, t) { if (typeof showToast === 'function') showToast(m, t || 'info'); else alert(m); }
  function modal(title, inner) {
    var m = document.createElement('div');
    m.style.cssText = 'position:fixed;inset:0;z-index:100000;background:rgba(5,8,18,.85);display:flex;align-items:center;justify-content:center;padding:12px';
    m.innerHTML = '<div style="background:var(--surface,#131a2c);color:var(--text,#fff);border:1px solid var(--border-soft,#2a3350);border-radius:16px;width:min(620px,100%);max-height:92vh;overflow:auto;padding:16px"><div style="display:flex;justify-content:space-between;font-weight:700;margin-bottom:10px"><span>' + title + '</span><button class="btn btn-sm" data-x type="button">✖</button></div>' + inner + '</div>';
    m.addEventListener('click', function (e) { if (e.target === m || e.target.hasAttribute('data-x')) m.remove(); });
    document.body.appendChild(m); return m;
  }
  async function jget(url) { var r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }

  /* ---------- 🔗 Vnější odkazy a písničky ---------- */
  function linksOf(a) {
    var set = {}, html = String(a.content || '');
    var re = /(?:href|src)\s*=\s*["']([^"']+)["']/gi, m;
    while ((m = re.exec(html))) { var u = m[1].trim(); if (/^https?:\/\//i.test(u) && !/^https?:\/\/[^/]*(?:r2\.dev|pages\.dev)\b/i.test(u)) set[u] = 'odkaz v textu'; }
    if (a.music && a.music.id) set['https://www.youtube.com/watch?v=' + a.music.id] = 'hudba k článku' + (a.music.title ? ' (' + a.music.title + ')' : '');
    return set;
  }
  window.showLinkCheck = async function () {
    var m = modal('🔗 Vnější odkazy a písničky', '<div id="lcBody" style="font-size:13.5px">Načítám články…</div>');
    var body = m.querySelector('#lcBody');
    try {
      var arr = await jget('/api/articles/list'); arr = Array.isArray(arr) ? arr : [];
      var items = []; // {url, art, why}
      arr.forEach(function (a) { var L = linksOf(a); Object.keys(L).forEach(function (u) { items.push({ url: u, art: a, why: L[u] }); }); });
      var uniq = []; items.forEach(function (i) { if (uniq.indexOf(i.url) < 0) uniq.push(i.url); });
      if (!uniq.length) { body.textContent = 'V článcích nejsou žádné vnější odkazy ani písničky.'; return; }
      var state = {}, done = 0;
      body.innerHTML = '<div id="lcProg" style="margin-bottom:8px">Kontroluji 0 / ' + uniq.length + '…</div><div id="lcList"></div>';
      for (var i = 0; i < uniq.length; i += 12) {
        var chunk = uniq.slice(i, i + 12);
        try {
          var r = await fetch('/api/admin/check-links', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ urls: chunk }) });
          var j = await r.json(); (j.results || []).forEach(function (x) { state[x.url] = x; });
        } catch (e) { chunk.forEach(function (u) { state[u] = { url: u, state: 'unknown', note: 'Kontrola selhala' }; }); }
        done += chunk.length; var p = body.querySelector('#lcProg'); if (p) p.textContent = 'Kontroluji ' + Math.min(done, uniq.length) + ' / ' + uniq.length + '…';
      }
      var bad = items.filter(function (i) { return state[i.url] && state[i.url].state === 'broken'; });
      var unk = items.filter(function (i) { return state[i.url] && state[i.url].state === 'unknown'; });
      function row(i) {
        var s = state[i.url] || {};
        return '<div style="border-top:1px solid var(--border-soft,#263252);padding:7px 0"><b>' + esc(i.art.title || 'Bez názvu') + '</b> <span style="color:var(--text-muted)">· ' + esc(i.why) + '</span><br><a href="' + esc(i.url) + '" target="_blank" rel="noopener" style="word-break:break-all">' + esc(i.url.slice(0, 90)) + '</a><br><span style="color:var(--text-muted)">' + esc(s.note || '') + (s.code ? ' (' + s.code + ')' : '') + '</span> <button class="btn btn-sm" data-edit="' + esc(i.art.id) + '" type="button">✏️ Upravit článek</button></div>';
      }
      body.innerHTML = '<p style="margin:0 0 8px">' + (bad.length ? '❌ <b>' + bad.length + '</b> rozbitých' : '✅ Žádný rozbitý odkaz') + ' · zkontrolováno ' + uniq.length + ' odkazů.</p>' +
        bad.map(row).join('') +
        (unk.length ? '<details style="margin-top:10px"><summary>❔ Nejisté (' + unk.length + ') — server neodpověděl jasně, ověř ručně</summary>' + unk.map(row).join('') + '</details>' : '');
      body.querySelectorAll('[data-edit]').forEach(function (b) { b.onclick = function () { m.remove(); if (typeof editArticle === 'function') editArticle(b.getAttribute('data-edit')); }; });
    } catch (e) { body.textContent = 'Nepodařilo se: ' + e.message; }
  };

  /* ---------- 📋 Šablony článků ---------- */
  var TPL = [
    { n: '🧭 Cesta', tags: 'cesty', html: '<h2>Proč jsem se vydal právě sem</h2><p>Na tuhle cestu jsem se vydal, protože… </p><h2>Cesta tam</h2><p>Vyrazili jsme… </p><h2>Co mě nejvíc zaujalo</h2><p>Nejsilnější okamžik dne byl… </p><h2>Na co bych nezapomněl příště</h2><p>Kdybych tu byl znovu, … </p><h2>Co mi to dalo</h2><p>Domů jsem se vrátil s pocitem… </p>' },
    { n: '📷 Fotoreportáž', tags: 'fotky', html: '<p>Krátký úvod — kde to bylo a kdy… </p><h2>Ráno</h2><p>… </p><h2>Odpoledne</h2><p>… </p><h2>Večer</h2><p>… </p><p><i>Nejoblíbenější záběr dne a proč:</i> … </p>' },
    { n: '💭 Zamyšlení', tags: 'zamyšlení', html: '<p>Dnes mi v hlavě dlouho zůstala jedna myšlenka… </p><h2>Co se stalo</h2><p>… </p><h2>Co si o tom myslím</h2><p>… </p><h2>Co si z toho beru</h2><p>… </p>' }
  ];
  window.pickArticleTemplate = function () {
    var ed = $('artEditor'); if (!ed) return;
    var m = modal('📋 Šablona článku', '<p style="font-size:12.5px;color:var(--text-muted);margin:0 0 8px">Předvyplní nadpisy, štítek a pár rozepsaných vět — stačí je přepsat.</p>' +
      TPL.map(function (t, i) { return '<button class="btn" style="display:block;width:100%;text-align:left;margin:6px 0" data-t="' + i + '" type="button">' + t.n + '</button>'; }).join(''));
    m.querySelectorAll('[data-t]').forEach(function (b) {
      b.onclick = function () {
        var t = TPL[+b.getAttribute('data-t')];
        var has = (ed.textContent || '').trim().length > 0;
        if (has && !confirm('Editor už něco obsahuje. Šablonu přidat na konec?')) return;
        ed.innerHTML = has ? ed.innerHTML + t.html : t.html;
        var tg = $('artTags'); if (tg && !tg.value.trim()) tg.value = t.tags;
        ed.dispatchEvent(new Event('input', { bubbles: true }));
        m.remove(); ed.focus(); toast('Šablona vložena', 'success');
      };
    });
  };

  function mount() {
    var q = document.querySelector('[data-key="quickEntry"]');
    if (q && !$('btnLinkCheck')) {
      var b = document.createElement('button'); b.className = 'btn btn-sm'; b.id = 'btnLinkCheck'; b.type = 'button'; b.textContent = '🔗 Vnější odkazy a písničky'; b.onclick = window.showLinkCheck;
      q.insertAdjacentElement('afterend', b);
    }
    var t = $('artTitle');
    if (t && !$('btnTpl')) {
      var c = document.createElement('button'); c.className = 'btn btn-sm'; c.id = 'btnTpl'; c.type = 'button'; c.textContent = '📋 Šablona'; c.style.margin = '6px 0'; c.onclick = window.pickArticleTemplate;
      t.insertAdjacentElement('afterend', c);
    }
  }
  var n = 0; (function w() { mount(); if ((!$('btnLinkCheck') || !$('btnTpl')) && n++ < 40) setTimeout(w, 500); })();
})();
