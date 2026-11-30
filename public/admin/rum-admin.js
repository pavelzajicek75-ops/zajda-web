/* 📈 Rychlost a čtení: anonymní měření z rum.js — jak rychle se stránky načítají na mobilu/počítači
   a které články se čtou až do konce. Data jsou za aktuální měsíc (vzorek ~1/3 návštěv). */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  var NAMES = { LCP: 'Načtení (LCP)', CLS: 'Poskakování (CLS)', INP: 'Odezva (INP)' }, PAGES = { home: 'Úvodní', article: 'Článek', other: 'Ostatní' };
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }
  function fmtV(name, x) { return name === 'CLS' ? x.toFixed(2) : Math.round(x) + ' ms'; }
  async function load() {
    var box = $('rumBody'); if (!box) return;
    box.textContent = 'Načítám…';
    try {
      var r = await fetch('/api/stats/collect', { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status);
      var d = await r.json(), vit = d.vitals || {}, reads = d.reads || {}, html = '';
      var keys = Object.keys(vit);
      if (!keys.length) { box.innerHTML = '<span style="color:var(--text-muted);font-size:13px">Zatím žádná data. Měření se sbírá z návštěv (vzorek 1 ze 3) a hlásí se při opuštění stránky.</span>'; return; }
      html += '<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">Měsíc ' + esc(d.month || '') + ' · zelená = dobré (LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms)</div>';
      html += '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><tr style="text-align:left;color:var(--text-muted)"><th>Stránka</th><th>Zařízení</th><th>Návštěv</th><th>LCP</th><th>CLS</th><th>INP</th></tr>';
      keys.sort().forEach(function (k) {
        var p = k.split('|'), s = vit[k];
        html += '<tr style="border-top:1px solid #263252"><td>' + esc(PAGES[p[0]] || p[0]) + '</td><td>' + (p[1] === 'm' ? '📱 mobil' : '🖥️ počítač') + '</td><td>' + s.views + '</td>';
        ['LCP', 'CLS', 'INP'].forEach(function (n) {
          var m = s[n]; if (!m) { html += '<td>–</td>'; return; }
          var tot = m.g + m.n + m.p, good = pct(m.g, tot), col = good >= 75 ? '#86efac' : good >= 50 ? '#fbbf24' : '#f87171';
          html += '<td style="color:' + col + '">' + good + ' % dobrých<br><small style="color:var(--text-muted)">Ø ' + fmtV(n, m.s / tot) + '</small></td>';
        });
        html += '</tr>';
      });
      html += '</table></div>';
      var ids = Object.keys(reads).sort(function (a, b) { return reads[b].v - reads[a].v; }).slice(0, 15);
      if (ids.length) {
        var arts = window._articlesCache; if (!Array.isArray(arts)) { try { var ar = await fetch('/api/articles/list'); arts = ar.ok ? await ar.json() : []; } catch (e) { arts = []; } }
        var title = {}; (Array.isArray(arts) ? arts : []).forEach(function (a) { title[String(a.id)] = a.title; });
        html += '<h4 style="margin:14px 0 6px">📖 Jak se čtou články</h4><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><tr style="text-align:left;color:var(--text-muted)"><th>Článek</th><th>Čtení</th><th>Aspoň do půlky</th><th>Dočetli (90 %+)</th></tr>';
        ids.forEach(function (id) { var s = reads[id]; html += '<tr style="border-top:1px solid #263252"><td>' + esc(title[id] || id) + '</td><td>' + s.v + '</td><td>' + pct(s.d50, s.v) + ' %</td><td><b>' + pct(s.d90, s.v) + ' %</b></td></tr>'; });
        html += '</table></div>';
      }
      box.innerHTML = html;
    } catch (e) { box.textContent = '⚠️ ' + e.message; }
  }
  function mount() {
    var host = $('admin'); if (!host || $('rumBox')) return;
    var box = document.createElement('div'); box.id = 'rumBox'; box.style.cssText = 'margin:0 0 2rem';
    box.innerHTML = '<h3 style="margin-bottom:.5rem">📈 Rychlost a čtení</h3><div id="rumBody"></div><button class="btn btn-sm" id="rumReload" style="margin-top:.5rem">🔄 Znovu načíst</button>';
    host.appendChild(box); $('rumReload').onclick = load; load();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
