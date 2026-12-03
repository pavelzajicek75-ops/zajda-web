/* photo-backup-admin.js — „↩️ Vrátit původní“: záloha originálu před přepsáním se drží 3 dny (server: functions/api/photos/backup.js).
   Načíst PO dashboard-core.js a dashboard-editor.js. Zasahuje jen obalením loadGallery/renderGallery/openEditor. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var backups = {};          // key → {at, expiresAt, size}
  function fmtDay(iso) { var d = new Date(iso); return d.getDate() + '. ' + (d.getMonth() + 1) + '.'; }
  function toast(m, t) { try { showToast(m, t || 'info'); } catch (e) { alert(m); } }

  async function refresh() {
    try {
      var r = await fetch('/api/photos/backup');
      if (!r.ok) return;
      var a = await r.json(); backups = {};
      (Array.isArray(a) ? a : []).forEach(function (b) { backups[b.key] = b; });
    } catch (e) {}
  }
  function byId(id) { return (window.G && G.photos || []).find(function (p) { return p.id === id; }); }

  async function restore(id) {
    var p = byId(id), b = p && backups[p.key];
    if (!b) { toast('Pro tuhle fotku už záloha není.', 'info'); return; }
    var ok = typeof showConfirm === 'function'
      ? await showConfirm('Vrátit původní fotku? Upravená verze se nahradí originálem (záloha z ' + fmtDay(b.at) + ').', { confirmText: 'Vrátit původní' })
      : confirm('Vrátit původní fotku?');
    if (!ok) return;
    try {
      var r = await fetch('/api/photos/backup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'restore', key: p.key }) });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(j.error || ('Server ' + r.status));
      var tu = typeof deriveThumbUrl === 'function' ? deriveThumbUrl(p.url) : p.url;
      await Promise.all([p.url, tu].map(function (u) { return fetch(u, { cache: 'reload' }).then(function (x) { return x.blob(); }).catch(function () {}); }));
      await loadGallery(); try { loadStats(); } catch (e) {} renderGallery();
      toast('↩️ Původní fotka vrácena', 'success');
    } catch (e) { toast('Vrácení se nepodařilo: ' + e.message, 'error'); }
  }
  window.restorePhotoBackup = restore;

  function decorate() {
    document.querySelectorAll('.gallery-item[data-id]').forEach(function (it) {
      var p = byId(it.dataset.id), b = p && backups[p.key];
      if (!b || it.querySelector('.bk-btn')) return;
      var a = it.querySelector('.item-actions'); if (!a) return;
      var btn = document.createElement('button'); btn.className = 'btn btn-sm bk-btn'; btn.textContent = '↩️';
      btn.title = 'Vrátit původní (záloha do ' + fmtDay(b.expiresAt) + ')';
      btn.onclick = function (e) { e.stopPropagation(); restore(it.dataset.id); };
      a.appendChild(btn);
    });
  }
  function editorBtn() {
    var f = document.querySelector('#editorModal .editor-footer'); if (!f) return;
    var old = $('bkEditBtn'); if (old) old.remove();
    var p = (typeof ED !== 'undefined') && ED.photo, b = p && backups[p.key]; if (!b) return;
    var btn = document.createElement('button'); btn.className = 'btn'; btn.id = 'bkEditBtn';
    btn.textContent = '↩️ Vrátit původní'; btn.title = 'Záloha originálu platí do ' + fmtDay(b.expiresAt);
    btn.onclick = function () { var id = ED.photo.id; closeEditor(); restore(id); };
    f.insertBefore(btn, f.firstChild);
  }

  var _lg = window.loadGallery, _rg = window.renderGallery, _oe = window.openEditor;
  if (typeof _lg === 'function') window.loadGallery = async function () { var r = await _lg.apply(this, arguments); await refresh(); return r; };
  if (typeof _rg === 'function') window.renderGallery = function () { var r = _rg.apply(this, arguments); try { decorate(); } catch (e) {} return r; };
  if (typeof _oe === 'function') window.openEditor = async function () { var r = await _oe.apply(this, arguments); try { editorBtn(); } catch (e) {} return r; };
  refresh().then(function () { try { if (typeof renderGallery === 'function' && window.G && G.photos && G.photos.length) renderGallery(); } catch (e) {} });
})();
