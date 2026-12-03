/* =========================================================
   text-check.js — KONTROLA TEXTU v editoru článků a „O mně“
   =========================================================
   1) Zapne kontrolu pravopisu prohlížeče (červená vlnovka u neznámých slov; lang="cs").
      Vlastní slovník = „Přidat do slovníku“ v nabídce pravého tlačítka — ukládá ho prohlížeč (v Chrome se synchronizuje s účtem).
   2) Vlastní kontrola TYPOGRAFIE a překlepů, které slovník nepozná (oranžová vlnovka přes CSS Custom Highlight API,
      text se při kontrole nemění): dvě mezery, mezera před čárkou/tečkou, chybějící mezera za čárkou/tečkou,
      rovné/anglické uvozovky → české „ “, tři tečky → …, spojovník místo pomlčky, 10-12 → 10–12, zdvojené slovo („se se“).
   3) Pod editorem lišta „🔎 Kontrola textu“ s tlačítkem „Opravit vše“; klepnutí na podtržené místo nabídne opravu jen jedné věci.
      Opravy jdou přes execCommand, takže je jde vrátit Ctrl+Z / tlačítkem ↶.
   Slovník s celou češtinou (Hunspell) jsem záměrně NEdával: v prohlížeči zabírá ~0,5 GB paměti a načítá se ~8 s. */
(function () {
  'use strict';
  var EDITORS = ['artEditor', 'aboutEditor'];
  var SKIP = /^(A|CODE|PRE|SCRIPT|STYLE|FIGCAPTION|BUTTON)$/;
  var DUP_OK = { ha: 1, he: 1, hi: 1, ho: 1, no: 1, bla: 1, bum: 1, brm: 1, brr: 1, tik: 1, tak: 1, jo: 1, ne: 1, hop: 1, haf: 1, mňau: 1, kvak: 1 };
  var NAMES = { dsp: 'dvě mezery', spp: 'mezera před interpunkcí', spa: 'chybí mezera', ell: 'tři tečky', dash: 'pomlčka', rng: 'rozsah', quo: 'uvozovky', dup: 'zdvojené slovo' };

  var RULES = [
    { id: 'dsp', re: / {2,}/g, msg: 'Dvě mezery za sebou', fix: function () { return ' '; } },
    { id: 'spp', re: / +(?=(?:[,;!?)\]]|\.(?!\.\.)|:(?!\))))/g, msg: 'Mezera před čárkou/tečkou/závorkou', fix: function () { return ''; } },
    { id: 'spa', re: /[,;](?=[A-Za-zÀ-ž])/g, msg: 'Chybí mezera za čárkou', fix: function (m) { return m + ' '; } },
    { id: 'spa', re: /[a-zà-ž]\.(?=[A-ZÀ-Ž])/g, msg: 'Chybí mezera za tečkou', fix: function (m) { return m + ' '; } },
    { id: 'ell', re: /(?<!\.)\.{3}(?!\.)/g, msg: 'Tři tečky → jeden znak „…“', fix: function () { return '…'; } },
    { id: 'dash', re: /(?<= )-(?= )/g, msg: 'Mezi mezerami má být pomlčka „–“, ne spojovník', fix: function () { return '–'; } },
    { id: 'rng', re: /(?<![\d-])(\d{1,4})-(\d{1,4})(?![\d-])/g, msg: 'Rozsah čísel se píše s pomlčkou „–“', fix: function (m, a, b) { return a + '–' + b; } },
    { id: 'dup', re: /(?<![\p{L}\d])(\p{L}{2,})(\s+)\1(?![\p{L}\d])/giu, msg: 'Zdvojené slovo', skip: function (m, a) { return DUP_OK[a.toLowerCase()]; }, fix: function (m, a) { return a; } }
  ];

  function css() {
    if (document.getElementById('tcCss')) return;
    var s = document.createElement('style'); s.id = 'tcCss';
    s.textContent = '::highlight(tc-warn){text-decoration:underline wavy #f59e0b;text-decoration-thickness:2px;text-underline-offset:3px}' +
      '.tc-bar{font-size:12.5px;color:var(--text-muted,#92a0bc);margin:.3rem 0 0 2px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.tc-bar b{color:#f59e0b}.tc-bar button{padding:3px 10px;font-size:12px}' +
      '.tc-pop{position:absolute;z-index:9999;background:var(--surface,#131a2c);color:var(--text,#fff);border:1px solid #f59e0b;border-radius:10px;padding:8px 10px;font-size:12.5px;box-shadow:0 6px 24px rgba(0,0,0,.4);display:flex;gap:8px;align-items:center;max-width:90vw}';
    document.head.appendChild(s);
  }

  function textNodes(root) {
    var out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) { for (var p = n.parentNode; p && p !== root; p = p.parentNode) if (p.nodeType === 1 && SKIP.test(p.tagName)) return NodeFilter.FILTER_REJECT; return NodeFilter.FILTER_ACCEPT; }
    });
    while (w.nextNode()) out.push(w.currentNode);
    return out;
  }

  /* Vrátí [{node,start,end,repl,rule,msg}] v pořadí dokumentu. */
  function scan(root, ignored) {
    var nodes = textNodes(root), issues = [];
    nodes.forEach(function (n, idx) {
      var t = n.nodeValue; if (!t || !t.trim()) return;
      RULES.forEach(function (r) {
        r.re.lastIndex = 0; var m;
        while ((m = r.re.exec(t))) {
          if (!m[0]) { r.re.lastIndex++; continue; }
          if (r.skip && r.skip.apply(null, m)) continue;
          var rep = r.fix.apply(null, m), key = r.id + ':' + t.slice(Math.max(0, m.index - 12), m.index + m[0].length + 12);
          if (ignored && ignored[key]) continue;
          issues.push({ node: n, start: m.index, end: m.index + m[0].length, repl: rep, rule: r.id, msg: r.msg, key: key, i: idx });
        }
      });
      for (var k = 0; k < t.length; k++) {      // uvozovky: úvodní „ / závěrečná “
        var ch = t[k]; if (ch !== '"' && ch !== '“' && ch !== '”' && ch !== '«' && ch !== '»') continue;
        var prev = k ? t[k - 1] : (idx ? (nodes[idx - 1].nodeValue || '').slice(-1) : '');
        var open = !prev || /[\s(\[{–—-]/.test(prev), want = open ? '„' : '“';
        if (ch === want) continue;
        var key2 = 'quo:' + t.slice(Math.max(0, k - 12), k + 13);
        if (ignored && ignored[key2]) continue;
        issues.push({ node: n, start: k, end: k + 1, repl: want, rule: 'quo', msg: 'České uvozovky: ' + (open ? 'začátek „' : 'konec “'), key: key2, i: idx });
      }
    });
    issues.sort(function (a, b) { return a.i - b.i || a.start - b.start; });
    return issues;
  }

  function applyOne(is) {
    var r = document.createRange();
    try { r.setStart(is.node, is.start); r.setEnd(is.node, is.end); } catch (e) { return false; }
    var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    var ok = false;
    try { ok = is.repl === '' ? document.execCommand('delete') : document.execCommand('insertText', false, is.repl); } catch (e) {}
    if (!ok) { is.node.nodeValue = is.node.nodeValue.slice(0, is.start) + is.repl + is.node.nodeValue.slice(is.end); }
    return true;
  }

  function init(ed) {
    if (!ed || ed._tc) return; ed._tc = true;
    css();
    ed.setAttribute('spellcheck', 'true'); ed.setAttribute('lang', 'cs'); ed.setAttribute('autocorrect', 'on');
    var bar = document.createElement('div'); bar.className = 'tc-bar'; bar.id = 'tcBar-' + ed.id;
    var after = ed.id === 'artEditor' ? document.getElementById('articleWordCount') : null;
    (after || ed).parentNode.insertBefore(bar, after ? after.nextSibling : ed.nextSibling);
    var name = 'tc-warn-' + ed.id, ignored = {}, timer = 0, issues = [], pop = null;
    var hl = window.CSS && CSS.highlights && window.Highlight;

    function paint() {
      if (hl) { try { var h = new Highlight(); issues.forEach(function (is) { try { var r = new Range(); r.setStart(is.node, is.start); r.setEnd(is.node, is.end); h.add(r); } catch (e) {} }); CSS.highlights.set(name, h); } catch (e) {} }
    }
    function counts() { var c = {}; issues.forEach(function (i) { c[i.rule] = (c[i.rule] || 0) + 1; }); return Object.keys(c).map(function (k) { return c[k] + '× ' + NAMES[k]; }).join(', '); }
    function render() {
      bar.innerHTML = '';
      var sp = document.createElement('span');
      if (!issues.length) { sp.textContent = '🔎 Kontrola textu: ✓ bez drobností (pravopis hlídá i prohlížeč červenou vlnovkou)'; bar.appendChild(sp); return; }
      sp.innerHTML = '🔎 Kontrola textu: <b>' + issues.length + ' drobností</b> (' + counts() + ')'; bar.appendChild(sp);
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm'; b.textContent = '✨ Opravit vše';
      b.onmousedown = function (e) { e.preventDefault(); }; b.onclick = fixAll; bar.appendChild(b);
      var b2 = document.createElement('button'); b2.type = 'button'; b2.className = 'btn btn-sm'; b2.textContent = '➡ První';
      b2.onmousedown = function (e) { e.preventDefault(); }; b2.onclick = function () { var is = issues[0]; if (!is) return; var el = is.node.parentElement; if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); showPop(is); }; bar.appendChild(b2);
    }
    function run() { issues = scan(ed, ignored); paint(); render(); }
    function schedule() { clearTimeout(timer); timer = setTimeout(run, 600); }
    function fixAll() {
      ed.focus(); hidePop();
      var list = issues.slice().reverse();      // od konce, aby se posouvaly jen už opravené pozice
      list.forEach(applyOne);
      run();
    }
    function hidePop() { if (pop) { pop.remove(); pop = null; } }
    function showPop(is) {
      hidePop();
      var r = document.createRange(); try { r.setStart(is.node, is.start); r.setEnd(is.node, is.end); } catch (e) { return; }
      var rc = r.getBoundingClientRect(); if (!rc || (!rc.width && !rc.height)) return;
      pop = document.createElement('div'); pop.className = 'tc-pop';
      pop.style.left = Math.max(8, Math.min(innerWidth - 260, rc.left + scrollX)) + 'px'; pop.style.top = (rc.bottom + scrollY + 6) + 'px';
      var t = document.createElement('span'); t.textContent = is.msg; pop.appendChild(t);
      var f = document.createElement('button'); f.type = 'button'; f.className = 'btn btn-sm btn-blue'; f.textContent = 'Opravit';
      f.onmousedown = function (e) { e.preventDefault(); }; f.onclick = function () { ed.focus(); applyOne(is); hidePop(); run(); }; pop.appendChild(f);
      var g = document.createElement('button'); g.type = 'button'; g.className = 'btn btn-sm'; g.textContent = 'Nechat';
      g.onmousedown = function (e) { e.preventDefault(); }; g.onclick = function () { ignored[is.key] = 1; hidePop(); run(); }; pop.appendChild(g);
      document.body.appendChild(pop);
    }
    function onCaret() {
      var s = getSelection(); if (!s.rangeCount || !s.isCollapsed || !ed.contains(s.anchorNode)) { hidePop(); return; }
      var n = s.anchorNode, o = s.anchorOffset;
      for (var i = 0; i < issues.length; i++) { var is = issues[i]; if (is.node === n && o >= is.start && o <= is.end) { showPop(is); return; } }
      hidePop();
    }
    ed.addEventListener('input', schedule);
    ed.addEventListener('click', function () { setTimeout(onCaret, 0); });
    ed.addEventListener('blur', function () { setTimeout(function () { if (!pop || !pop.matches(':hover')) hidePop(); }, 200); });
    new MutationObserver(schedule).observe(ed, { childList: true, characterData: true, subtree: true });
    run();
    ed._tcRun = run;
  }

  /* Pro kontrolu před zveřejněním: spočítá drobnosti v HTML bez editoru. */
  function countHtml(html) {
    try { var d = document.createElement('div'); d.innerHTML = html || ''; return scan(d, null).length; } catch (e) { return 0; }
  }

  function boot() { EDITORS.forEach(function (id) { init(document.getElementById(id)); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  // editory se mohou v administraci objevit až po otevření záložky
  var mo = new MutationObserver(function () { EDITORS.forEach(function (id) { var e = document.getElementById(id); if (e && !e._tc) init(e); }); });
  mo.observe(document.body, { childList: true, subtree: true });
  window.TextCheck = { scan: scan, countHtml: countHtml, init: init };
})();
