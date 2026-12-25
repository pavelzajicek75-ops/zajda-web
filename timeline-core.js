/* =========================================================
   timeline-core.js
   =========================================================
   Jediný zdroj pravdy pro vykreslení a sdílení časové osy — použije
   ho jak /about/ (kde se timeline zobrazuje vložená pod hlavním
   textem), tak /timeline/ (samostatná, fokusovaná stránka určená
   především ke sdílení jednotlivých milníků).

   DŮLEŽITÉ: odkazy na sdílení VŽDY míří na /timeline/#milestone-<id>,
   bez ohledu na to, odkud se render() volá — i když si čtenář otevře
   milník vložený v /about/, sdílený odkaz vede na fokusovanou stránku
   jen s časovou osou, ne na celou stránku "O Zajdovi" s životopisem,
   podsekcemi a aktualitami navíc.

   Vyžaduje už načtené: shared.js (escapeHtml) a na stránce musí
   existovat funkce window.openLightbox(src) pro otevření fotky.

   Použití:
     await TimelineCore.render({
       trackId: 'timelineTrack',     // povinné — id kontejneru pro karty
       sectionId: 'timelineSection'  // volitelné — element se odkryje (display:block), když jsou data
     });
   ========================================================= */
(function () {
  var SHARE_BASE_PATH = '/timeline/';

  function formatDateCz(d) {
    if (!d) return '';
    try { return new Date(d).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' }); }
    catch (e) { return ''; }
  }

  /* === SDÍLENÍ MILNÍKU ===
     navigator.share() je nativní systémová nabídka (na mobilu typicky
     zahrnuje Messenger, WhatsApp, SMS, e-mail... podle toho, co má
     čtenář nainstalované) — bez nutnosti řešit Messengeru vlastní
     webový dialog (ten vyžaduje Facebook App ID, které nemáme).
     WhatsApp odkaz vedle toho zůstává jako explicitní fallback i na
     desktopu, kde navigator.share obvykle není. */
  window.shareMilestone = function (text, url, btn) {
    if (!navigator.share) { return window.copyMilestoneLink(btn || document.createElement('button'), url); }
    navigator.share({ title: text, text: text, url: url }).catch(function (e) {
      if (e && e.name === 'AbortError') return;           // uživatel zavřel nabídku — nic se neděje
      window.copyMilestoneLink(btn || document.createElement('button'), url);
    });
  };

  window.copyMilestoneLink = function (btn, url) {
    var done = function () {
      var original = btn.textContent;
      btn.textContent = '✅ Zkopírováno';
      btn.classList.add('copied');
      setTimeout(function () { btn.textContent = original; btn.classList.remove('copied'); }, 2000);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(function () { prompt('Zkopíruj odkaz ručně:', url); });
    } else {
      prompt('Zkopíruj odkaz ručně:', url);
    }
  };

  /* === 🎵 PÍSNIČKA K MILNÍKU ===
     Jedna písnička hraje v jednu chvíli. „Jen zvuk“ = skrytý přehrávač YouTube, „s videem“ = přehrávač přímo v kartě.
     Spolehlivost: vše v try/catch, bez písničky se nic nezobrazí. */
  var tlStyle = document.createElement('style');
  tlStyle.textContent = '.tl-music{margin:.8rem 0 .2rem}.tl-music-btn{display:flex;align-items:center;gap:.7rem;width:100%;text-align:left;cursor:pointer;font:inherit;color:inherit;padding:.5rem .75rem;border-radius:12px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15)}' +
    '.tl-music-btn small{display:block;opacity:.7;font-size:.72rem}.tl-music-btn strong{font-weight:600;font-size:.88rem}.tl-music-ic{font-size:1.1rem;flex:none;width:1.4rem;text-align:center}' +
    '.tl-music-note{font-size:.8rem;opacity:.75;margin:.35rem .2rem 0;font-style:italic}.tl-music-video iframe{display:block;width:100%;aspect-ratio:16/9;border:0;border-radius:10px;margin-top:.6rem}';
  document.head.appendChild(tlStyle);
  var tlPlaying = null; // { box, frame, playing }
  function tlPost(fr, f) { try { if (fr && fr.contentWindow) fr.contentWindow.postMessage(JSON.stringify({ event: 'command', func: f, args: [] }), '*'); } catch (e) {} }
  function tlStop(cur) {
    if (!cur) return;
    try { if (cur.frame && cur.frame.parentNode) cur.frame.parentNode.removeChild(cur.frame); } catch (e) {}
    var ic = cur.box.querySelector('.tl-music-ic'); if (ic) ic.textContent = '▶';
    cur.box.removeAttribute('data-on');
  }
  function bindMusic(track) {
    if (track._musicBound) return; track._musicBound = true;
    track.addEventListener('click', function (e) {
      try {
        var btn = e.target.closest && e.target.closest('.tl-music-btn'); if (!btn) return;
        var box = btn.closest('.tl-music'); var ic = box.querySelector('.tl-music-ic');
        if (tlPlaying && tlPlaying.box === box) {                      // stejná karta: pauza / pokračování
          tlPlaying.playing = !tlPlaying.playing; tlPost(tlPlaying.frame, tlPlaying.playing ? 'playVideo' : 'pauseVideo');
          ic.textContent = tlPlaying.playing ? '⏸' : '▶'; return;
        }
        if (tlPlaying) { tlStop(tlPlaying); tlPlaying = null; }        // jiná karta: původní skončí
        var id = box.getAttribute('data-mid'), video = box.getAttribute('data-mode') === 'video';
        var fr = document.createElement('iframe'); fr.title = box.getAttribute('data-mt') || 'Písnička'; fr.allow = 'autoplay; encrypted-media; picture-in-picture'; fr.referrerPolicy = 'strict-origin-when-cross-origin';
        if (video) { fr.allowFullscreen = true; box.querySelector('.tl-music-video').appendChild(fr); }
        else { fr.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;border:0;left:0;top:0'; document.body.appendChild(fr); }
        fr.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&playsinline=1&enablejsapi=1&rel=0';
        tlPlaying = { box: box, frame: fr, playing: true }; ic.textContent = '⏸'; box.setAttribute('data-on', '1');
        try { navigator.sendBeacon('/api/music/play', new Blob([JSON.stringify({ id: id, title: box.getAttribute('data-mt') || '' })], { type: 'application/json' })); } catch (e2) {}
      } catch (err) { /* tiše */ }
    });
  }

  async function render(opts) {
    var options = opts || {};
    var track = document.getElementById(options.trackId);
    if (!track) return;

    try {
      var r = await fetch('/api/timeline/list');
      if (!r.ok) return;
      var data = await r.json();
      var milestones = Array.isArray(data) ? data : [];
      if (!milestones.length) return;

      // API vrací od nejstaršího po nejnovější (na tom pořadí závisí i
      // jiné části webu, např. poznámka o čerstvém milníku na
      // homepage) — tady, jen pro ZOBRAZENÍ, se pořadí otočí: nejnovější
      // milník nahoře.
      var milestonesDisplay = milestones.slice().reverse();

      if (options.sectionId) {
        var sectionEl = document.getElementById(options.sectionId);
        if (sectionEl) sectionEl.style.display = 'block';
      }

      track.innerHTML = milestonesDisplay.map(function (m) {
        var dateStr = formatDateCz(m.date);
        var photos = (m.photos && m.photos.length) ? m.photos : (m.photoUrl ? [m.photoUrl] : []);
        var photoHtml = '';
        if (photos.length === 1) {
          photoHtml = '<img src="' + escapeHtml(photos[0]) + '" alt="" loading="eager" decoding="async">';
        } else if (photos.length > 1) {
          photoHtml = '<div class="timeline-photo-grid" style="--tl-photo-count:' + photos.length + '">' +
            photos.map(function (u) { return '<img src="' + escapeHtml(u) + '" alt="" loading="eager" decoding="async">'; }).join('') +
            '</div>';
        }
        var textHtml = m.text ? '<p>' + escapeHtml(m.text).replace(/\n/g, '<br>') + '</p>' : '';
        var mTitle = m.title || '';
        // ★ NOVÉ: nepovinné propojení s článkem — jednoduchý odkaz pod
        // textem milníku. Nepotřebuje znát název článku (žádný další
        // fetch navíc) — text odkazu je obecný a stačí.
        var linkedHtml = m.linkedArticleId
          ? '<a class="timeline-linked-article" href="/article?id=' + encodeURIComponent(m.linkedArticleId) + '">O týhle cestě víc píšu tady →</a>'
          : '';
        var musicHtml = '';
        if (m.music && /^[\w-]{11}$/.test(m.music.id || '')) {
          musicHtml = '<div class="tl-music" data-mid="' + escapeHtml(m.music.id) + '" data-mode="' + (m.music.mode === 'audio' ? 'audio' : 'video') + '" data-mt="' + escapeHtml(m.music.title || '') + '">' +
            '<button type="button" class="tl-music-btn"><span class="tl-music-ic">▶</span><span><small>' + (m.music.mode === 'audio' ? '🎵 Poslechnout' : '🎬 Přehrát') + '</small><strong>' + escapeHtml(m.music.title || 'Píseň z YouTube') + '</strong></span></button>' +
            (m.music.note ? '<div class="tl-music-note">♪ ' + escapeHtml(m.music.note) + '</div>' : '') + '<div class="tl-music-video"></div></div>';
        }
        var shareUrl = window.location.origin + SHARE_BASE_PATH + '?m=' + encodeURIComponent(m.id) + '#milestone-' + encodeURIComponent(m.id);
        var shareText = mTitle + ' — Moje diagnóza, můj vesmír';
        var shareAttrs = ' data-share-text="' + escapeHtml(shareText) + '" data-share-url="' + escapeHtml(shareUrl) + '"';
        var shareHtml = '<div class="timeline-share">' +
          (navigator.share
            ? '<button type="button" class="milestone-share-native"' + shareAttrs + '>📤 Sdílet</button>'
            : '<a class="wa" href="https://wa.me/?text=' + encodeURIComponent(shareText + ' ' + shareUrl) + '" target="_blank" rel="noopener">WhatsApp</a>') +
          '<button type="button" class="milestone-copy"' + shareAttrs + '>🔗 Kopírovat odkaz</button>' +
          '</div>';
        return '<div class="timeline-item" id="milestone-' + escapeHtml(String(m.id)) + '"><div class="timeline-dot"></div><div class="timeline-card">' +
          (dateStr ? '<span class="timeline-date">' + escapeHtml(dateStr) + '</span>' : '') +
          '<h3>' + escapeHtml(mTitle) + '</h3>' +
          photoHtml + textHtml + musicHtml + linkedHtml + shareHtml +
          '</div></div>';
      }).join('');

      // "📤 Sdílet" (nativní systémová nabídka) se zobrazí, jen kde ho
      // prohlížeč umí — jinak by na desktopu trčelo tlačítko, co nic
      // neudělá. WhatsApp a kopírování zůstávají vždy.
      if (!track._shareBound) {
        track._shareBound = true;
        track.addEventListener('click', function (e) {
          var b = e.target.closest && e.target.closest('.milestone-share-native, .milestone-copy');
          if (!b) return;
          var t = b.getAttribute('data-share-text'), u = b.getAttribute('data-share-url');
          if (b.classList.contains('milestone-copy')) window.copyMilestoneLink(b, u); else window.shareMilestone(t, u, b);
        });
      }

      bindMusic(track);

      track.querySelectorAll('img').forEach(function (img) {
        img.addEventListener('click', function () {
          if (typeof window.openLightbox === 'function') window.openLightbox(this.src, this);
        });
      });

      // Postupné odhalení karet při scrollování — v duchu "hvězd", co
      // se objevují na obloze jedna po druhé, ne celá timeline naráz.
      if ('IntersectionObserver' in window) {
        var obs = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) { entry.target.classList.add('in-view'); obs.unobserve(entry.target); }
          });
        }, { threshold: 0.15 });
        track.querySelectorAll('.timeline-item').forEach(function (el) { obs.observe(el); });
      } else {
        track.querySelectorAll('.timeline-item').forEach(function (el) { el.classList.add('in-view'); });
      }

      // Pokud stránku někdo otevřel přes sdílený odkaz na konkrétní
      // milník (#milestone-xyz), doscrollovat k němu — jinak by
      // sdílený odkaz jen otevřel stránku nahoře a čtenář by musel
      // hledat sám.
      if (window.location.hash && window.location.hash.indexOf('#milestone-') === 0) {
        var target = document.getElementById(window.location.hash.slice(1));
        if (target) {
          target.classList.add('in-view'); // rovnou viditelné, ať se nečeká na scroll animaci
          setTimeout(function () { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 100);
        }
      }
    } catch (e) {
      console.error('Timeline:', e);
    }
  }

  window.TimelineCore = { render: render };
})();
