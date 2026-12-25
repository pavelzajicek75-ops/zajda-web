/* =========================================================
   shared.js — společné pro index.html, article.html, about.html
   =========================================================
   Sem patří JEN kód, který byl doslova identický (copy-paste) na všech
   3 stránkách: generování hvězdného pozadí, systém plovoucích citátů
   se souhvězdím mezi nimi, a dvě drobné utility funkce. Přesně tenhle
   druh duplicity dřív způsobil bug, kdy se oprava odkazů propsala jen
   do dvou stránek ze tří — proto je to teď na jednom místě.

   Stránka, která chce citáty, jen zavolá startQuotes() — pokud na ní
   není <svg id="constellationLayer">, kód se sám bezpečně nic nedělá
   (viz updateConstellation), takže je klidně includovat všude.
   ========================================================= */

function escapeHtml(t) {
  if (t == null) return '';
  return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  try {
    var d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('cs', { year: 'numeric', month: 'numeric', day: 'numeric' });
  } catch (e) { return ''; }
}

/* === SKUTEČNÉ NÁHLEDY MÍSTO PLNÝCH FOTEK V MALÝCH DLAŽDICÍCH ===
   Stejný princip jako v adminu (viz dashboard-core.js) — malé náhledy
   (souvisejicí články...) stahují místo plné fotky malou verzi
   uloženou v R2 pod stejným klíčem s prefixem "thumbs/". Fotky nahrané
   před touhle úpravou náhled mít nebudou — onerror v thumbImgAttrs se
   pak tiše přepne zpátky na plnou fotku. */
function deriveThumbUrl(url) {
  if (!url) return url;
  var m = String(url).match(/^(.*[?&]key=)([^&]+)(.*)$/);
  if (!m) return url;
  var decodedKey = decodeURIComponent(m[2]);
  if (decodedKey.indexOf('thumbs/') === 0) return url;
  return m[1] + encodeURIComponent('thumbs/' + decodedKey) + m[3];
}

function thumbImgAttrs(url) {
  var thumb = deriveThumbUrl(url);
  if (!url || thumb === url) return 'src="' + (url || '') + '"';
  return 'src="' + thumb + '" onerror="this.onerror=null;this.src=\'' + url + '\'"';
}

/* === SCROLL-REVEAL ANIMACE ===
   Prvky s třídou "reveal-on-scroll" se při prvním objevení ve viewportu
   jemně "vsunou" (fade + posun nahoru) místo aby byly vidět hned od
   začátku. Jde o JEDNORÁZOVÝ efekt na prvek (jakmile se odhalí, přestane
   se sledovat — neschovává se zpátky při odscrollování pryč, to by na
   dlouhé stránce spíš otravovalo než pomáhalo).
   Respektuje prefers-reduced-motion — v tom případě se rovnou všechno
   ukáže bez animace, žádný IntersectionObserver se ani nezakládá. */
function initScrollReveal(selector) {
  var els = document.querySelectorAll(selector || '.reveal-on-scroll');
  if (!els.length) return;
  if (__reduceMotion || !('IntersectionObserver' in window)) {
    els.forEach(function (el) { el.classList.add('revealed'); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('revealed');
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
  els.forEach(function (el) { io.observe(el); });
}

/* Vygeneruje `count` blikajících hvězd do #stars. Volat po DOMContentLoaded
   (nebo kdykoliv po vykreslení <div id="stars">). */
function initStarfield(count) {
  var starsBox = document.getElementById('stars');
  if (!starsBox) return;
  var frag = document.createDocumentFragment();
  for (var i = 0; i < count; i++) {
    var s = document.createElement('div');
    s.className = 'star';
    s.style.left = Math.random() * 100 + '%';
    s.style.top = Math.random() * 100 + '%';
    s.style.setProperty('--dur', (3 + Math.random() * 4) + 's');
    s.style.setProperty('--del', (Math.random() * 5) + 's');
    frag.appendChild(s);
  }
  starsBox.appendChild(frag);
  try { initShootingStar(); } catch (e) { /* ozdoba — nikdy nesmí rozbít stránku */ }
}

/* === PADAJÍCÍ HVĚZDA ===
   Jednou za 1–3 minuty přeletí přes pozadí jedna hvězda (první nejdřív po ~25 s).
   Nic nezachytává (pointer-events:none), nehraje se při „omezit pohyb“, na skryté kartě ani ve čtecím režimu. */
function initShootingStar() {
  if (window._shootStar) return; window._shootStar = true;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!Element.prototype.animate) return;
  function fire() {
    try {
      if (!document.hidden && !document.body.classList.contains('reading-mode')) {
        var w = window.innerWidth, h = window.innerHeight;
        var el = document.createElement('div');
        var x = Math.random() * w * 0.6 + w * 0.2, y = Math.random() * h * 0.35 + 20, len = 110 + Math.random() * 60;
        el.style.cssText = 'position:fixed;z-index:0;pointer-events:none;left:' + x + 'px;top:' + y + 'px;width:' + len + 'px;height:2px;border-radius:2px;background:linear-gradient(90deg,rgba(255,255,255,0),#fff);filter:drop-shadow(0 0 5px #fff);opacity:0;transform-origin:100% 50%;transform:rotate(28deg)';
        document.body.appendChild(el);
        var dx = 260 + Math.random() * 140, dy = dx * 0.53;
        var a = el.animate([
          { opacity: 0, transform: 'translate(0,0) rotate(28deg)' },
          { opacity: 1, offset: 0.15 },
          { opacity: 0, transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(28deg)' }
        ], { duration: 1100, easing: 'ease-in' });
        a.onfinish = a.oncancel = function () { if (el.parentNode) el.parentNode.removeChild(el); };
      }
    } catch (e) {}
    setTimeout(fire, 60000 + Math.random() * 120000);
  }
  setTimeout(fire, 25000);
}

/* === KURZOROVÁ PARALAXA HVĚZD ===
   Jemný posun celé vrstvy hvězd podle polohy myši — dává pozadí trochu
   hloubky, jako by hvězdy byly dál než zbytek stránky. Na dotykových
   zařízeních nemá myš smysl (a mobil/tablet o tuhle drobnost nepřijde,
   je to čistě kosmetické), takže se zapíná jen když prohlížeč hlásí
   jemný ukazatel (fine pointer = myš). Respektuje "omezit pohyb" v OS. */
function initStarfieldParallax() {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (window.matchMedia && !window.matchMedia('(any-pointer: fine)').matches) return;
  var starsBox = document.getElementById('stars');
  if (!starsBox) return;
  var targetX = 0, targetY = 0, curX = 0, curY = 0;
  var ticking = false;

  document.addEventListener('mousemove', function (e) {
    var relX = (e.clientX / window.innerWidth) - 0.5;
    var relY = (e.clientY / window.innerHeight) - 0.5;
    targetX = relX * -14; // px, opačný směr než kurzor = dojem hloubky
    targetY = relY * -14;
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(tick);
    }
  }, { passive: true });

  function tick() {
    // Plynulé dohánění cíle (lerp) místo trhavého skoku na každý pohyb myši.
    curX += (targetX - curX) * 0.06;
    curY += (targetY - curY) * 0.06;
    starsBox.style.transform = 'translate(' + curX.toFixed(1) + 'px, ' + curY.toFixed(1) + 'px)';
    if (Math.abs(targetX - curX) > 0.05 || Math.abs(targetY - curY) > 0.05) {
      requestAnimationFrame(tick);
    } else {
      ticking = false;
    }
  }
}

/* === SYSTÉM PLOVOUCÍCH CITÁTŮ + SOUHVĚZDÍ === */
var __reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var __activeQuotes = []; // { el }
var __constellationRunning = false;
var __DECODE_CHARS = '#*+·˚✦✧⋆°ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzáčďéěíňóřšťúůýž';

async function loadQuotes() {
  try { var r = await fetch('/api/quotes/list'); if (!r.ok) return []; return await r.json(); }
  catch (e) { return []; }
}

function decodeText(el, finalText, duration) {
  if (__reduceMotion || !finalText) { el.textContent = finalText || ''; return; }
  var len = finalText.length;
  var start = null;
  var runId = el.__decId = (el.__decId || 0) + 1;   // nový běh zruší předchozí (jinak se prolínají a text bliká/zasekne)
  function frame(ts) {
    if (el.__decId !== runId) return;
    if (!start) start = ts;
    var progress = Math.min(1, (ts - start) / duration);
    var revealCount = Math.floor(progress * len);
    var out = '';
    for (var i = 0; i < len; i++) {
      var ch = finalText[i];
      if (i < revealCount || ch === ' ') out += ch;
      else out += __DECODE_CHARS[Math.floor(Math.random() * __DECODE_CHARS.length)];
    }
    el.textContent = out;
    if (progress < 1) requestAnimationFrame(frame);
    else el.textContent = finalText;
  }
  requestAnimationFrame(frame);
}

function updateConstellation() {
  var constellationSvg = document.getElementById('constellationLayer');
  if (!constellationSvg) return;
  var w = window.innerWidth, h = window.innerHeight;
  constellationSvg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  var centers = __activeQuotes.map(function (entry) {
    var r = entry.el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, hover: entry.el.classList.contains('hover-active') };
  });
  var svgns = 'http://www.w3.org/2000/svg';
  var frag = document.createDocumentFragment();
  var maxDist = 380;
  for (var i = 0; i < centers.length; i++) {
    for (var j = i + 1; j < centers.length; j++) {
      var a = centers[i], b = centers[j];
      var dx = a.x - b.x, dy = a.y - b.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < maxDist) {
        var line = document.createElementNS(svgns, 'line');
        line.setAttribute('x1', a.x); line.setAttribute('y1', a.y);
        line.setAttribute('x2', b.x); line.setAttribute('y2', b.y);
        var highlight = a.hover || b.hover;
        var baseOpacity = (1 - dist / maxDist) * 0.3;
        line.setAttribute('class', 'constellation-line' + (highlight ? ' active' : ''));
        line.setAttribute('stroke-opacity', String(highlight ? Math.min(0.9, baseOpacity + 0.5) : baseOpacity));
        frag.appendChild(line);
      }
    }
  }
  constellationSvg.innerHTML = '';
  constellationSvg.appendChild(frag);
  if (__activeQuotes.length > 0) requestAnimationFrame(updateConstellation);
  else __constellationRunning = false;
}

function __ensureConstellationLoop() {
  if (!__constellationRunning && !__reduceMotion) {
    __constellationRunning = true;
    requestAnimationFrame(updateConstellation);
  }
}

function spawnQuote(q) {
  var el = document.createElement('div');
  el.className = 'quote-star';
  var sz = 15 + Math.floor(Math.random() * 10);

  var sx = Math.random() * (window.innerWidth - 100);
  var sy = Math.random() * (window.innerHeight - 80);
  el.style.left = sx + 'px';
  el.style.top = sy + 'px';
  var ex = (Math.random() - 0.5) * 400;
  var ey = (Math.random() - 0.5) * 400;
  el.style.setProperty('--sx', '0px');
  el.style.setProperty('--sy', '0px');
  el.style.setProperty('--ex', ex + 'px');
  el.style.setProperty('--ey', ey + 'px');
  el.style.animationDuration = (14 + Math.random() * 10) + 's';
  var tailAngle = (Math.atan2(ey, ex) * 180 / Math.PI) + 180;
  el.style.setProperty('--tail-angle', tailAngle + 'deg');

  // Každý citát je „hvězda“ s vlastní barvou (většinou lila mlhovina, občas růžová, ledově modrá nebo zlatá)
  var palette = [
    ['#f2b8ff', 'rgba(226,120,255,0.55)'], ['#f2b8ff', 'rgba(226,120,255,0.55)'], ['#f2b8ff', 'rgba(226,120,255,0.55)'],
    ['#ffb3d9', 'rgba(255,110,190,0.5)'], ['#a9d0ff', 'rgba(110,170,255,0.5)'], ['#ffe2a0', 'rgba(255,190,90,0.5)']
  ];
  var pc = palette[Math.floor(Math.random() * palette.length)];
  el.style.setProperty('--qc', pc[0]);
  el.style.setProperty('--qglow', pc[1]);
  el.style.setProperty('--qd', (Math.random() * -4).toFixed(2) + 's');
  el.style.setProperty('--qt', (2.6 + Math.random() * 2.4).toFixed(2) + 's');
  el.innerHTML =
    '<span class="comet-tail"></span>' +
    '<span class="qs-star" aria-hidden="true"></span>' +
    '<div class="quote-inner" style="font-size:' + sz + 'px"><span class="quote-grip" title="Přetáhni za bod — citát se zastaví a dá se přečíst celý" aria-hidden="true"></span><span class="quote-text"></span>' +
    '<span class="quote-author"></span></div>';

  document.body.appendChild(el);

  var entry = { el: el };
  __activeQuotes.push(entry);
  __ensureConstellationLoop();

  el.addEventListener('mouseenter', function () { el.classList.add('hover-active'); });
  el.addEventListener('mouseleave', function () { el.classList.remove('hover-active'); });

  // Klik/tap navíc — na dotykových zařízeních (mobil, tablet) se
  // mouseenter/mouseleave nikdy nespustí, takže citáty šlo dřív odhalit
  // jen myší. Klik teď přepíná stejnou třídu, co dělá hover; tap na
  // jiný citát ten předchozí "zavře", ať se jich nekupí odhalených víc.
  el.addEventListener('click', function (e) {
    e.stopPropagation();
    var wasActive = el.classList.contains('hover-active');
    document.querySelectorAll('.quote-star.hover-active').forEach(function (other) {
      if (other !== el) __releaseQuote(other);
    });
    clearTimeout(el.__rel);
    if (wasActive) { __releaseQuote(el); return; }
    el.classList.remove('seen');
    el.classList.add('hover-active');
    el.__rel = setTimeout(function () { __releaseQuote(el); }, 4000);   // po chvíli plynule odpluje dál
  });

  /* === POSUN CITÁTU ZA SVÍTÍCÍ BOD ===
     Podržením bodu se citát zastaví a jde přetáhnout tak, aby byl celý na obrazovce. Po puštění zůstane
     ještě ~5 s rozsvícený (čas na dočtení), pak se ztlumí a plyne dál. Vše v try/catch — ozdoba nic nerozbije. */
  try {
    var grip = el.querySelector('.quote-inner');   // uchopitelný je bod, a když je citát rozsvícený, i celý text
    var dot = el.querySelector('.quote-grip');
    if (grip && dot && window.PointerEvent) {
      var dragging = false, gx = 0, gy = 0, bl = 0, bt = 0;
      var swallowClick = false;
      grip.addEventListener('click', function (e) { if (swallowClick || e.target === dot) { swallowClick = false; e.stopPropagation(); e.preventDefault(); } });
      grip.addEventListener('dragstart', function (e) { e.preventDefault(); });
      grip.addEventListener('pointerdown', function (e) {
        if (e.button) return;
        if (e.target !== dot && !el.classList.contains('hover-active') && !dragging) return;   // nerozsvícený text propouští kliky pod sebe
        e.preventDefault(); e.stopPropagation(); swallowClick = true;
        document.body.classList.add('quote-dragging');
        var sel = window.getSelection && window.getSelection(); if (sel && sel.removeAllRanges) sel.removeAllRanges();
        dragging = true; try { grip.setPointerCapture(e.pointerId); } catch (e2) {}
        gx = e.clientX; gy = e.clientY; bl = parseFloat(el.style.left) || 0; bt = parseFloat(el.style.top) || 0;
        clearTimeout(el.__rel); clearTimeout(el.__hold);
        el._holdUntil = Infinity;
        el.classList.remove('seen'); el.classList.add('hover-active', 'dragging');
      });
      grip.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        el.style.left = (bl + e.clientX - gx) + 'px';
        el.style.top = (bt + e.clientY - gy) + 'px';
        // drž citát celý na obrazovce
        var r = el.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight, fx = 0, fy = 0;
        var mx = 8 + r.width * 0.16, my = 8 + r.height * 0.16;      // rozsvícený citát je ~1,3× větší, nechej mu místo
        if (r.left < mx) fx = mx - r.left; else if (r.right > W - mx) fx = (W - mx) - r.right;
        if (r.top < my) fy = my - r.top; else if (r.bottom > H - my) fy = (H - my) - r.bottom;
        if (fx) { el.style.left = ((parseFloat(el.style.left) || 0) + fx) + 'px'; bl += fx; }
        if (fy) { el.style.top = ((parseFloat(el.style.top) || 0) + fy) + 'px'; bt += fy; }
      });
      var endDrag = function () {
        if (!dragging) return; dragging = false;
        document.body.classList.remove('quote-dragging');
        setTimeout(function () { swallowClick = false; }, 50);
        el._holdUntil = Date.now() + 5000;                       // ~5 s na dočtení
        el.__hold = setTimeout(function () { el._holdUntil = 0; el.classList.remove('dragging'); __releaseQuote(el); }, 5000);
      };
      grip.addEventListener('pointerup', endDrag);
      grip.addEventListener('pointercancel', endDrag);
    }
  } catch (eg) { /* tiše */ }

  var textEl = el.querySelector('.quote-text');
  textEl.__full = q.text || '';
  var authorEl = el.querySelector('.quote-author');
  var revealDelay = __reduceMotion ? 0 : 400 + Math.random() * 500;
  setTimeout(function () {
    el.classList.add('revealed');
    decodeText(textEl, q.text || '', __reduceMotion ? 0 : 650);
    setTimeout(function () {
      authorEl.textContent = q.author || '';
      authorEl.classList.add('shown');
    }, __reduceMotion ? 0 : 700);
  }, revealDelay);

  // Citát zmizí až když doplave svou dráhu do konce (zastavení při rozsvícení ho tedy nezkrátí).
  function done() {
    if (!el.parentNode) return;
    el.remove();
    var idx = __activeQuotes.indexOf(entry);
    if (idx > -1) __activeQuotes.splice(idx, 1);
  }
  el.addEventListener('animationend', function (e) { if (e.animationName === 'drift') done(); });
  setTimeout(done, 180000);   // pojistka (např. omezený pohyb nebo skrytá záložka)
}

/* Citáty plují přes celou obrazovku NAD obsahem (aby se neschovávaly za panely), ale myš i prst
   jimi „propadnou“ — pod citátem jde normálně kliknout na článek. Rozsvítí se, když na ně myš najede
   (a po chvíli zase odjedou dál), na dotykových zařízeních po klepnutí. */
/* Citát, který už byl rozsvícený, se po „odjetí“ nesbalí skokem — zůstane rozbalený, jen ztlumený, a plynule doplave pryč. */
function __releaseQuote(el) {
  if (el._holdUntil && Date.now() < el._holdUntil) return;   // právě přesunutý citát se drží rozsvícený
  if (el.classList.contains('hover-active')) { el.classList.remove('hover-active'); el.classList.add('seen'); }
}

function __setupQuoteHover() {
  if (!(window.matchMedia && window.matchMedia('(hover: hover)').matches)) return; // dotyk: klepnutí viz spawnQuote
  document.body.classList.add('quotes-passthrough');
  var px = -1, py = -1, ticking = false;
  function check() {
    ticking = false;
    var now = Date.now();
    __activeQuotes.forEach(function (entry) {
      var r = entry.el.getBoundingClientRect(), pad = 10;
      var inside = px >= r.left - pad && px <= r.right + pad && py >= r.top - pad && py <= r.bottom + pad;
      if (!inside) { entry.since = 0; entry.cool = false; __releaseQuote(entry.el); return; }
      if (!entry.since) entry.since = now;
      // po ~3 s se citát přestane držet pod myší a plyne dál (aby nezakrýval odkaz pod sebou)
      if (now - entry.since > 3000) { entry.cool = true; __releaseQuote(entry.el); return; }
      if (!entry.cool) entry.el.classList.add('hover-active');
    });
    if (__activeQuotes.some(function (e) { return e.since; })) setTimeout(function () { if (!ticking) { ticking = true; requestAnimationFrame(check); } }, 250);
  }
  document.addEventListener('mousemove', function (e) {
    px = e.clientX; py = e.clientY;
    if (!ticking) { ticking = true; requestAnimationFrame(check); }
  }, { passive: true });
  document.addEventListener('mouseleave', function () { px = py = -1; if (!ticking) { ticking = true; requestAnimationFrame(check); } });
}

/* ✦ Citát dne: klidná stálá karta (#quoteOfDay) — pro každý den jeden citát (stejný pro všechny návštěvníky),
   tlačítko „další" listuje dál. Plovoucí citáty zůstávají jako atmosféra. */
function renderQuoteOfDay(quotes) {
  var box = document.getElementById('quoteOfDay');
  if (!box || !quotes || !quotes.length) return;
  // Do karty jen rozumně krátké citáty — jeden dlouhý text dřív nafoukl celou kartu.
  var QMAX = 260;
  var short = quotes.filter(function (q) { return q && q.text && String(q.text).length <= QMAX; });
  if (!short.length) return;
  var list = short.slice().sort(function (a, b) { return ((a.created || 0) - (b.created || 0)) || String(a.text).localeCompare(String(b.text)); });
  var d = new Date();
  var dayNum = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  var idx = dayNum % list.length, step = 0;
  box.textContent = '';
  var lab = document.createElement('div'); lab.className = 'qotd-label'; lab.textContent = '✦ Citát dne';
  var txt = document.createElement('blockquote'); txt.className = 'qotd-text';
  var au = document.createElement('div'); au.className = 'qotd-author';
  var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'qotd-next'; btn.textContent = 'další ↻';
  btn.setAttribute('aria-label', 'Zobrazit další citát');
  box.appendChild(lab); box.appendChild(txt); box.appendChild(au);
  if (list.length > 1) box.appendChild(btn);
  // Výšku karty drží neviditelný „sizer" s celým citátem, vyluštěný text leží přes něj (absolutně) —
  // měnící se znaky tak nikdy nepřelamují řádky ani neposouvají zbytek stránky (dřív to škubalo sekcemi).
  // Sizery nesou nejdelší citáty, takže karta má pořád výšku toho nejvyššího — ani přepnutí na „další" nic neposune.
  var live = document.createElement('span'); live.className = 'qotd-live';
  list.slice().sort(function (a, b) { return String(b.text).length - String(a.text).length; }).slice(0, 12).forEach(function (q) {
    var z = document.createElement('span'); z.className = 'qotd-sizer'; z.textContent = '„' + q.text + '"'; txt.appendChild(z);
  });
  txt.appendChild(live);
  var showId = 0;
  function show(first) {
    var myShow = ++showId;
    var q = list[(idx + step) % list.length];
    var full = '„' + q.text + '"';
    var dur = Math.min(4200, 1400 + full.length * 32);
    au.style.opacity = 0;
    au.textContent = q.author ? '— ' + q.author : '';
    live.textContent = '';
    var go = function () {
      if (myShow !== showId) return;   // mezitím se kliklo na „další“ — tenhle běh už neplatí
      box.classList.remove('qotd-swap');
      decodeText(live, full, dur);
      setTimeout(function () { if (myShow === showId) au.style.opacity = 1; }, __reduceMotion ? 0 : dur + 150);
    };
    if (first) { box.classList.add('qotd-wait'); setTimeout(function () { box.classList.remove('qotd-wait'); go(); }, __reduceMotion ? 0 : 1300); }
    else { box.classList.add('qotd-swap'); setTimeout(go, __reduceMotion ? 0 : 450); }
  }
  btn.addEventListener('click', function () { step++; show(false); });
  show(true);
  box.hidden = false;
}

async function startQuotes() {
  var quotes = await loadQuotes();
  if (!Array.isArray(quotes)) return;
  quotes = quotes.filter(function (q) { return q && q.text && String(q.text).length <= 600; });
  if (!quotes.length) return;
  try { renderQuoteOfDay(quotes); } catch (e) {}
  var floating = quotes.filter(function (q) { return String(q.text).length <= 220; });
  if (floating.length) quotes = floating;
  __setupQuoteHover();
  var MAX = 4;                       // najednou nejvýš 4 citáty
  var queue = [];
  function refill() {                // zamíchaná fronta → žádný citát se neopakuje, dokud nepřijdou na řadu všechny
    queue = quotes.slice();
    for (var i = queue.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = queue[i]; queue[i] = queue[j]; queue[j] = t; }
  }
  function visibleTexts() {
    return Array.prototype.map.call(document.querySelectorAll('.quote-star .quote-text'), function (n) { return n.__full || ''; });
  }
  function prune() {                 // pojistka: citát, který přežil svou dráhu (zaseklá animace, skrytá záložka), se odstraní
    var now = Date.now();
    for (var k = __activeQuotes.length - 1; k >= 0; k--) {
      var en = __activeQuotes[k];
      if (!en.el.parentNode) { __activeQuotes.splice(k, 1); continue; }
      if (!en.t0) en.t0 = now;
      if (now - en.t0 > 50000 && !en.el.classList.contains('hover-active')) { en.el.remove(); __activeQuotes.splice(k, 1); }
    }
    document.querySelectorAll('.quote-star').forEach(function (n) {   // osiřelé prvky mimo evidenci
      if (!__activeQuotes.some(function (e) { return e.el === n; })) n.remove();
    });
  }
  function next() {
    if (document.hidden) return;     // ve skryté záložce se nic nespouští (animace stojí, citáty by se hromadily)
    prune();
    if (document.querySelectorAll('.quote-star').length >= MAX) return;
    if (!queue.length) refill();
    var shown = visibleTexts(), pick = -1;
    for (var i = 0; i < queue.length; i++) { if (shown.indexOf(queue[i].text) === -1) { pick = i; break; } }
    if (pick === -1) return;         // všechny dostupné už právě plují
    spawnQuote(queue.splice(pick, 1)[0]);
  }
  for (var i = 0; i < Math.min(MAX, quotes.length); i++) next();
  setInterval(next, 4000);
}

/* === "ULOŽIT NA POZDĚJI" ===
   Čistě klientská záložka (localStorage), bez backendu — funguje na
   tomhle prohlížeči/zařízení. Používá se z article.html (tlačítko
   Uložit) i z index.html (panel s přehledem uloženého). */
function getSavedArticles() {
  try { return JSON.parse(localStorage.getItem('savedArticles') || '[]'); } catch (e) { return []; }
}

function setSavedArticles(list) {
  try { localStorage.setItem('savedArticles', JSON.stringify(list)); } catch (e) { /* plný localStorage — tiše ignorovat */ }
}

function isArticleSaved(id) {
  return getSavedArticles().some(function (s) { return String(s.id) === String(id); });
}

function toggleSaveArticle(article, btn) {
  var list = getSavedArticles();
  var idx = list.findIndex(function (s) { return String(s.id) === String(article.id); });
  if (idx > -1) {
    list.splice(idx, 1);
    if (btn) { btn.textContent = '☆ Uložit na později'; btn.classList.remove('saved'); }
  } else {
    list.unshift({
      id: article.id,
      title: article.title || 'Bez názvu',
      url: '/article?id=' + encodeURIComponent(article.id),
      date: article.date || article.created || ''
    });
    if (list.length > 100) list = list.slice(0, 100); // pojistka proti nekonečnému růstu
    if (btn) { btn.textContent = '★ Uloženo'; btn.classList.add('saved'); }
  }
  setSavedArticles(list);
  return list;
}

function removeSavedArticle(id) {
  var list = getSavedArticles().filter(function (s) { return String(s.id) !== String(id); });
  setSavedArticles(list);
  return list;
}

/* === REGISTRACE SERVICE WORKERU (PWA) ===
   Až po úplném načtení stránky (window.load), ať registrace nesoutěží
   o síť/výkon s vlastním obsahem stránky. Tichý fail v prohlížečích bez
   podpory (nebo přes http:// v běžném vývoji) nikomu nevadí. */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function (e) {
      console.warn('Service worker se nepodařilo zaregistrovat:', e);
    });
  });
}
