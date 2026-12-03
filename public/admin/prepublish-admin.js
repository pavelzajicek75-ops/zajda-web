/* ✅ Kontrola před zveřejněním: při ukládání zveřejněného článku se zeptá, když chybí
   titulní fotka, štítek nebo perex. (Popisky fotek se nehlídají — web je doplní sám.) Koncepty a naplánované se nekontrolují. */
(function () {
  'use strict';
  function missing(p) {
    var out = [];
    if (!p || p.published !== true) return out;
    if (!p.coverUrl) out.push('titulní fotka');
    if (!(p.tags && p.tags.length)) out.push('štítek (tag)');
    if (!(p.excerpt || '').trim()) out.push('perex (krátký popis pro sdílení)');
    /* Díl výletu bez polohy se na mapě výletu neukáže. */
    var hasPt = Number.isFinite(Number(p.lat)) && p.lat !== null && p.lat !== '' && Number.isFinite(Number(p.lng)) && p.lng !== null && p.lng !== '';
    var nStops = Array.isArray(p.stops) ? p.stops.length : 0;
    if (p.subsectionId && !hasPt && nStops < 2) out.push('poloha / zastávky na mapě (je to díl výletu)');
    /* Typografické drobnosti v textu (dvě mezery, uvozovky, chybějící mezera…) — oprava jedním klikem pod editorem. */
    var nTypo = (window.TextCheck && p.content) ? window.TextCheck.countHtml(p.content) : 0;
    if (nTypo) out.push('v textu je ' + nTypo + ' drobností (mezery, uvozovky, čárky…) — pod editorem „✨ Opravit vše“');
    return out;
  }
  // Vrací true = pokračuj v ukládání.
  window.confirmPrePublish = async function (payload) {
    var m = missing(payload);
    if (!m.length || typeof showConfirm !== 'function') return true;
    return showConfirm('Před zveřejněním chybí: ' + m.join(', ') + '. Uložit i tak?', { confirmText: 'Uložit i tak', cancelText: 'Doplnit' });
  };
  window.PrePublish = { missing: missing };
})();
