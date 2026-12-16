/* 🕰️ „Dnes před rokem“ — karta na úvodní stránce: co jsem psal přesně ve stejný den dřív.
   Nejdřív stejný den v dřívějších letech; když tam nic není, stejný den v dřívějších měsících (nejbližší).
   Ukáže se jen, když něco takového existuje. Součástí je „Den N od diagnózy“ (1. 6. 2026). */
(function () {
  var START = Date.UTC(2026, 5, 1);
  function dayOf(a) { var d = new Date(a.date || a.created); return isNaN(d.getTime()) ? null : d; }
  function diagDay(d) { return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - START) / 86400000); }
  fetch('/api/articles/list').then(function (r) { return r.ok ? r.json() : []; }).then(function (arr) {
    if (!Array.isArray(arr)) return;
    var now = new Date(), c = document.getElementById('memoryCard'); if (!c) return;
    var list = arr.filter(function (a) { return a && a.published !== false && !a.unlisted && a.id; });
    var best = null, label = '';
    var years = list.filter(function (a) { var d = dayOf(a); return d && d.getDate() === now.getDate() && d.getMonth() === now.getMonth() && d.getFullYear() < now.getFullYear(); });
    if (years.length) {
      years.sort(function (a, b) { return dayOf(b) - dayOf(a); }); best = years[0];
      var y = now.getFullYear() - dayOf(best).getFullYear();
      label = y === 1 ? '🕰️ Dnes před rokem' : '🕰️ Dnes před ' + y + ' lety';
    } else {
      var months = list.map(function (a) { var d = dayOf(a); if (!d || d >= new Date(now.getFullYear(), now.getMonth(), now.getDate())) return null; var m = (now.getFullYear() - d.getFullYear()) * 12 + now.getMonth() - d.getMonth(); return (m >= 1 && d.getDate() === now.getDate()) ? { a: a, m: m } : null; }).filter(Boolean);
      if (!months.length) return;
      months.sort(function (x, y) { return x.m - y.m; }); best = months[0].a; var m0 = months[0].m;
      label = '🕰️ Dnes před ' + m0 + (m0 === 1 ? ' měsícem' : (m0 < 5 ? ' měsíci' : ' měsíci'));
    }
    var d = dayOf(best), dd = diagDay(d);
    c.textContent = '';
    var sm = document.createElement('small'); sm.textContent = label + (dd >= 0 ? ' · Den ' + dd + ' od diagnózy' : '');
    var st = document.createElement('strong'); st.textContent = best.title || 'Článek';
    c.appendChild(sm); c.appendChild(st);
    c.href = '/article?id=' + encodeURIComponent(best.id); c.hidden = false;
  }).catch(function () {});
})();
