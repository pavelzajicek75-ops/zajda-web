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
    var m = modal('🎵 Hudba z cesty', '<p style="font-size:12.5px;color:var(--text-muted,#92a0bc);margin:0 0 8px">Jeden řádek = jedna písnička (max 8): <b>Píseň – interpret</b> a volitelně <b>| https://odkaz</b> na YouTube/Spotify. Ukáže se na stránce výletu.</p>' +
      '<textarea id="xmText" rows="8" style="width:100%;padding:10px;border-radius:10px;background:var(--surface-2,#1a2338);color:inherit;border:1px solid var(--border-soft,#2a3350);font:inherit" placeholder="Znělka Večerníčku – Neznámý | https://…">' + esc(lines) + '</textarea>' +
      '<div style="display:flex;gap:8px;margin-top:10px;justify-content:flex-end"><button class="btn" id="xmNo">Zrušit</button><button class="btn btn-blue" id="xmOk">💾 Uložit</button></div>');
    $('xmNo').onclick = function () { m.remove(); };
    $('xmOk').onclick = async function () {
      var music = $('xmText').value.split('\n').map(function (l) { l = l.trim(); if (!l) return null; var i = l.indexOf('|'); var t = (i < 0 ? l : l.slice(0, i)).trim(), u = i < 0 ? '' : l.slice(i + 1).trim(); return { t: t, u: u }; }).filter(Boolean).slice(0, 8);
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
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
