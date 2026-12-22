/* Odkaz /admin/index.html#edit=ID otevře článek v editoru (používá stránka „Cestopis dne“). */
(function () {
  var m = /[#&]edit=([^&]+)/.exec(location.hash || ''); if (!m) return;
  var id = decodeURIComponent(m[1]);
  function go(n) {
    var tb = document.querySelector('[data-tool="articles"]');
    if (typeof window.editArticle === 'function' && (tb || n >= 20)) {
      try { if (tb) tb.click(); } catch (e) {}
      setTimeout(function () { try { window.editArticle(id); } catch (e) {} }, 300);
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    } else if (n < 40) setTimeout(function () { go(n + 1); }, 250);
  }
  window.addEventListener('load', function () { go(0); });
})();
