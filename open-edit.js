/* Odkazy do administrace z aplikace „Tvořit offline“:
   /admin/index.html#edit=ID  otevře článek v editoru, #tool=timeline | galleries otevře danou záložku. */
(function () {
  var h = location.hash || '', m = /[#&]edit=([^&]+)/.exec(h), t = /[#&]tool=([a-z]+)/.exec(h);
  if (!m && !t) return;
  var id = m ? decodeURIComponent(m[1]) : '', tool = t ? t[1] : 'articles';
  function go(n) {
    var tb = document.querySelector('[data-tool="' + tool + '"]');
    if (tb && (!id || typeof window.editArticle === 'function')) {
      try { tb.click(); } catch (e) {}
      if (id) setTimeout(function () { try { window.editArticle(id); } catch (e) {} }, 300);
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    } else if (id && typeof window.editArticle === 'function' && n >= 20) {
      try { window.editArticle(id); } catch (e) {} try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    } else if (n < 40) setTimeout(function () { go(n + 1); }, 250);
  }
  window.addEventListener('load', function () { go(0); });
})();
