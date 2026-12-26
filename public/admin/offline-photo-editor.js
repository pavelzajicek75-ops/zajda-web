/* offline-photo-editor.js — EDITOR FOTEK PRO OFFLINE APLIKACI.
   Řádky 1–1499 jsou DOSLOVNÁ KOPIE editoru fotek z dashboard-editor.js (filtry, tón, stíny/světla, živost, teplota, doostření, odšumění,
   vinětace, narovnání horizontu, ořez, styly, automatické funkce, export). Díky tomu je výsledek stejný jako v administraci.
   Když se online editor změní, zkopíruj znovu:  sed -n 1,1499p dashboard-editor.js  (a pak ponech adaptér na konci souboru). */
/* =========================================================
   DASHBOARD EDITOR — ČÁST 1/5
   ========================================================= */

/* === UTILITY === */
function $(id) { return document.getElementById(id); }

function escapeHtml(t) {
  if (!t) return '';
  return String(t)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

window.G = window.G || { photos: [] };

/* === SVG FILTRY === */
(function initEditorFilters() {
  if (document.getElementById('editor-filters-svg')) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'editor-filters-svg';
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.style.cssText = 'position:absolute;pointer-events:none;';
  svg.innerHTML = `
    <defs>
      <filter id="ed-sharpen" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
        <feConvolveMatrix order="3" kernelMatrix="0 -1 0 -1 5 -1 0 -1 0" preserveAlpha="true"/>
      </filter>
      <filter id="ed-sharpen-strong" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
        <feConvolveMatrix order="3" kernelMatrix="0 -1.5 0 -1.5 7 -1.5 0 -1.5 0" preserveAlpha="true"/>
      </filter>
      <filter id="ed-sharpen-dynamic" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
        <feConvolveMatrix id="ed-sharpen-dynamic-matrix" order="3" kernelMatrix="0 0 0 0 1 0 0 0 0" preserveAlpha="true"/>
      </filter>
      <filter id="ed-temp-dynamic" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
        <feColorMatrix id="ed-temp-matrix" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"/>
      </filter>
      <filter id="ed-tone-dynamic" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
        <feComponentTransfer>
          <feFuncR id="ed-tone-r" type="table" tableValues="0 1"/>
          <feFuncG id="ed-tone-g" type="table" tableValues="0 1"/>
          <feFuncB id="ed-tone-b" type="table" tableValues="0 1"/>
        </feComponentTransfer>
      </filter>
    </defs>
  `;
  document.body.appendChild(svg);
})();

/* Přepočítá jemnost doostření plynule (k = 0 .. 1.5) místo dřívějšího
   dvoustupňového přepínání normal/strong. Používá se pro živý náhled i export. */
function sharpenKernelForStrength(strength) {
  const k = Math.max(0, Math.min(100, strength)) / 100 * 1.5;
  return { k, kernel: [0, -k, 0, -k, 1 + 4 * k, -k, 0, -k, 0] };
}

function updateSharpenFilter(strength) {
  const matrix = document.getElementById('ed-sharpen-dynamic-matrix');
  if (!matrix) return;
  const { kernel } = sharpenKernelForStrength(strength);
  matrix.setAttribute('kernelMatrix', kernel.map(v => v.toFixed(3)).join(' '));
}

/* === TEPLOTA (skutečné vyvážení bílé) ===
   Dřív se „teplota“ dělala přes sepii a hue-rotate, což barevný nádech skoro
   neposunulo (a u automatického vyvážení bílé ho někdy i zhoršilo). Teď se
   násobí červený a modrý kanál: kladná hodnota = teplejší, záporná = chladnější. */
function tempGains(t) { return { r: 1 + t / 150, b: 1 - t / 150 }; }
function updateTempFilter(t) {
  const m = document.getElementById('ed-temp-matrix');
  if (!m) return;
  const g = tempGains(t);
  m.setAttribute('values', `${g.r.toFixed(4)} 0 0 0 0  0 1 0 0 0  0 0 ${g.b.toFixed(4)} 0 0  0 0 0 1 0`);
}
function applyTemperature(ctx, w, h, t) {
  if (!t) return;
  const g = tempGains(t);
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = Math.min(255, d[i] * g.r);
    d[i + 2] = Math.min(255, d[i + 2] * g.b);
  }
  ctx.putImageData(img, 0, 0);
}

/* === STÍNY / SVĚTLA (tónová křivka) ===
   Vlastní jednoduchá tónová křivka: stíny zvedají/snižují tmavé partie,
   světla zvedají/snižují světlé partie, střední tóny se skoro nemění. */
function toneCurveValue(x, shadows, highlights, blackPoint, whitePoint) {
  const bp = (blackPoint || 0) / 255;
  const wp = (whitePoint == null ? 255 : whitePoint) / 255;
  let lx = wp > bp ? (x - bp) / (wp - bp) : x;
  lx = Math.max(0, Math.min(1, lx));
  const s = shadows / 100, h = highlights / 100;
  const shadowWeight = Math.pow(1 - lx, 2);
  const highlightWeight = Math.pow(lx, 2);
  const y = lx + s * 0.5 * shadowWeight + h * 0.5 * highlightWeight;
  return Math.max(0, Math.min(1, y));
}

function buildToneTableSVG(shadows, highlights, blackPoint, whitePoint, steps) {
  const vals = [];
  for (let i = 0; i <= steps; i++) {
    vals.push(toneCurveValue(i / steps, shadows, highlights, blackPoint, whitePoint).toFixed(4));
  }
  return vals.join(' ');
}

function buildToneLUT256(shadows, highlights, blackPoint, whitePoint) {
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    lut[i] = Math.round(toneCurveValue(i / 255, shadows, highlights, blackPoint, whitePoint) * 255);
  }
  return lut;
}

function toneIsActive(shadows, highlights, blackPoint, whitePoint) {
  return !!shadows || !!highlights || !!blackPoint || (whitePoint != null && whitePoint < 255);
}

function updateToneFilter(shadows, highlights, blackPoint, whitePoint) {
  if (!toneIsActive(shadows, highlights, blackPoint, whitePoint)) return;
  const table = buildToneTableSVG(shadows, highlights, blackPoint, whitePoint, 32);
  ['ed-tone-r', 'ed-tone-g', 'ed-tone-b'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.setAttribute('tableValues', table);
  });
}

/* Stíny / světla „jako ve Photoshopu“ (Shadows/Highlights): úprava se řídí MÍSTNÍM jasem (rozmazaná maska),
   ne jasem jednoho pixelu. Tmavé oblasti se projasní a světlé zklidní, ale detail uvnitř oblasti zůstane
   (nevzniká šedý závoj a černá zůstává černá, protože se jen násobí). */
function localLuminanceMask(d, w, h) {
  const f = Math.max(1, Math.round(Math.max(w, h) / 320));
  const mw = Math.ceil(w / f), mh = Math.ceil(h / f);
  let a = new Float32Array(mw * mh), t = new Float32Array(mw * mh);
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const sx = Math.min(w - 1, x * f), sy = Math.min(h - 1, y * f), i = (sy * w + sx) * 4;
    a[y * mw + x] = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
  }
  const r = Math.max(2, Math.round(Math.max(mw, mh) * 0.04));
  const box = (src, dst, horiz) => {
    const len = horiz ? mw : mh, lines = horiz ? mh : mw;
    for (let l = 0; l < lines; l++) {
      const idx = k => horiz ? l * mw + k : k * mw + l;
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += src[idx(Math.min(len - 1, Math.max(0, k)))];
      for (let k = 0; k < len; k++) {
        dst[idx(k)] = sum / (2 * r + 1);
        sum += src[idx(Math.min(len - 1, k + r + 1))] - src[idx(Math.max(0, k - r))];
      }
    }
  };
  for (let pass = 0; pass < 2; pass++) { box(a, t, true); box(t, a, false); }
  return { m: a, mw, mh, f };
}
function applyShadowsHighlights(ctx, w, h, shadows, highlights) {
  if (!shadows && !highlights) return;
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  const { m, mw, mh, f } = localLuminanceMask(d, w, h);
  const sh = shadows / 100, hi = highlights / 100;
  for (let y = 0; y < h; y++) {
    const fy = Math.min(mh - 1, y / f), y0 = Math.floor(fy), y1 = Math.min(mh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(mw - 1, x / f), x0 = Math.floor(fx), x1 = Math.min(mw - 1, x0 + 1), tx = fx - x0;
      const mv = (m[y0 * mw + x0] * (1 - tx) + m[y0 * mw + x1] * tx) * (1 - ty) + (m[y1 * mw + x0] * (1 - tx) + m[y1 * mw + x1] * tx) * ty;
      const dark = (1 - mv) * (1 - mv), light = mv * mv;
      const g = 1 + (sh > 0 ? sh * 1.4 : sh * 0.8) * dark;
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let v = d[i + c] * g;
        if (hi < 0) v *= 1 + hi * 0.6 * light;
        else if (hi > 0) v = 255 - (255 - v) * (1 - hi * 0.5 * light);
        d[i + c] = v > 255 ? 255 : v < 0 ? 0 : v;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

/* Pixelová aplikace tónu: úrovně (černý a bílý bod) tabulkou, stíny a světla místní maskou (viz výše). */
function applyToneLUT(ctx, w, h, shadows, highlights, blackPoint, whitePoint) {
  if (!toneIsActive(shadows, highlights, blackPoint, whitePoint)) return;
  if (blackPoint || (whitePoint != null && whitePoint < 255)) {
    const lut = buildToneLUT256(0, 0, blackPoint, whitePoint);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = lut[d[i]];
      d[i + 1] = lut[d[i + 1]];
      d[i + 2] = lut[d[i + 2]];
    }
    ctx.putImageData(imgData, 0, 0);
  }
  applyShadowsHighlights(ctx, w, h, shadows, highlights);
}

/* === NAROVNÁNÍ HORIZONTU ===
   Jemná rotace (±45°) nezávislá na tlačítkách ⟲⟳90° — obojí se sčítá
   do výsledného úhlu. Volitelná vodicí mřížka pro zarovnání. */
function setStraighten(val) {
  ED.straighten = parseFloat(val);
  const el = $('fval-straighten');
  if (el) el.textContent = ED.straighten + '°';
  updatePreviewTransform();
  if (ED.crop !== 'free') fitCropToImage();
}

/* Po narovnání se v rozích objeví prázdná místa. Největší obdélník stejného poměru stran, který se do
   narovnané fotky ještě vejde bez prázdných rohů (to je ořez, který by udělal i Photoshop). */
function quarterDims() {
  const q = (Math.round(ED.rotate / 90) % 2) !== 0;
  return { W: q ? ED.img.naturalHeight : ED.img.naturalWidth, H: q ? ED.img.naturalWidth : ED.img.naturalHeight };
}
function inscribedScale() {
  if (!ED.img || !ED.straighten) return 1;
  const a = Math.abs(ED.straighten) * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a);
  const { W, H } = quarterDims();
  return Math.max(0.1, Math.min(1, W / (W * c + H * sn), H / (W * sn + H * c)));
}
function updateStraightenGuide() {
  const pv = $('editPreview'); if (!pv || !ED.img) return;
  let g = $('straightGuide');
  if (!ED.straighten) { if (g) g.style.display = 'none'; return; }
  if (!g) {
    g = document.createElement('div'); g.id = 'straightGuide';
    g.style.cssText = 'position:absolute;pointer-events:none;border:2px dashed #ff7a1a;box-shadow:0 0 0 9999px rgba(6,9,20,.62);z-index:3;box-sizing:border-box';
    const tag = document.createElement('span');
    tag.textContent = 'Výsledný ořez po narovnání';
    tag.style.cssText = 'position:absolute;left:6px;top:4px;font:600 11px sans-serif;color:#ffb27a;text-shadow:0 1px 2px #000';
    g.appendChild(tag); pv.appendChild(g);
  }
  const { W, H } = quarterDims(), s = inscribedScale();
  const gw = W * ED.scale * s, gh = H * ED.scale * s;
  g.style.display = 'block';
  g.style.width = gw + 'px'; g.style.height = gh + 'px';
  g.style.left = (pv.clientWidth / 2 + ED.panX - gw / 2) + 'px';
  g.style.top = (pv.clientHeight / 2 + ED.panY - gh / 2) + 'px';
}

function toggleStraightenGrid(show) {
  const preview = $('editPreview');
  if (!preview) return;
  let grid = preview.querySelector('.straighten-grid');
  if (show) {
    if (!grid) {
      grid = document.createElement('div');
      grid.className = 'straighten-grid';
      preview.appendChild(grid);
    }
    grid.style.display = 'block';
  } else if (grid) {
    grid.style.display = 'none';
  }
}

/* === ŽIVOST (vibrance) ===
   Chytřejší sytost: méně syté pixely zesílí víc, už syté (a pleťové tóny)
   šetří — na rozdíl od obyčejné sytosti, která táhne všechno stejně. */
function applyVibrance(ctx, w, h, amount) {
  if (!amount) return;
  const amt = amount / 100;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const max = Math.max(r, g, b);
    const avg = (r + g + b) / 3;
    const sat = (max - avg) / 255;
    const factor = amt * (1 - sat) * 1.6;
    d[i] = Math.max(0, Math.min(255, r + (r - avg) * factor));
    d[i + 1] = Math.max(0, Math.min(255, g + (g - avg) * factor));
    d[i + 2] = Math.max(0, Math.min(255, b + (b - avg) * factor));
  }
  ctx.putImageData(imgData, 0, 0);
}

/* === STAV EDITORU === */
let ED = {
  photo: null,
  img: null,
  scale: 1,
  rotate: 0,
  straighten: 0,
  panX: 0,
  panY: 0,
  crop: 'free',
  export: 'max',
  blobUrl: null,
  toneBaseUrl: null,
  filters: { exposure: 0, contrast: 0, saturation: 0, vibrance: 0, shadows: 0, highlights: 0, blackPoint: 0, whitePoint: 255, temp: 0, vignette: 0, sharpen: 0, denoise: 0 },
  cropRect: null,
  isDraggingImage: false,
  isDraggingCrop: false,
  isResizingCrop: false,
  resizeDir: '',
  lastX: 0,
  lastY: 0,
  stats: null,
  activePreset: '',
  presetIntensity: 100,
  filterHistory: [],
  _suppressSnapshot: false
};

/* === GALERIE === */
async function loadGallery() {
  try {
    const r = await fetch('/api/photos/list?galleryId=main');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    G.photos = Array.isArray(data) ? data : (data.photos || []);
  } catch (e) {
    console.error('Chyba galerie:', e);
    G.photos = [];
  }
}
/* =========================================================
   DASHBOARD EDITOR — ČÁST 2/5
   ========================================================= */

/* === EDITOR: otevření/zavření === */
async function openEditor(id) {
  const p = G.photos.find(x => x.id === id);
  if (!p) return;
  ED.photo = p;
  ED.scale = 1; ED.rotate = 0; ED.straighten = 0; ED.panX = 0; ED.panY = 0;
  ED.crop = 'free'; ED.export = 'max'; ED.cropRect = null;
  ED.filters = { exposure: 0, contrast: 0, saturation: 0, vibrance: 0, shadows: 0, highlights: 0, blackPoint: 0, whitePoint: 255, temp: 0, vignette: 0, sharpen: 0, denoise: 0 };
  ED.stats = null;
  ED.presetIntensity = 100;
  ED.filterHistory = [];
  ED.redoStack = [];
  const intensitySlider = $('presetIntensitySlider');
  if (intensitySlider) intensitySlider.value = 100;
  const intensityLabel = $('presetIntensityVal');
  if (intensityLabel) intensityLabel.textContent = '100%';
  if (ED.blobUrl) { URL.revokeObjectURL(ED.blobUrl); ED.blobUrl = null; }
  if (ED.toneBaseUrl) { URL.revokeObjectURL(ED.toneBaseUrl); ED.toneBaseUrl = null; }
  const straightSlider = $('fslider-straighten');
  if (straightSlider) straightSlider.value = 0;
  const straightLabel = $('fval-straighten');
  if (straightLabel) straightLabel.textContent = '0°';
  const gridToggle = $('gridToggle');
  if (gridToggle) gridToggle.checked = false;
  toggleStraightenGrid(false);
  updateFilterLabels();
  updateSharpenFilter(0);
  ED.activePreset = '';
  syncFilterSlidersFromState();
  setCrop('free');
  setExport('max');
  try {
    const r = await fetch(p.url);
    if (!r.ok) throw new Error('fetch failed');
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    ED.blobUrl = url;
    const img = new Image();
    img.onload = () => {
      ED.img = img;
      $('editorModal')?.classList.remove('hidden');
      const el = $('editImg');
      if (el) el.src = url;
      fitImageToPreview();
      let vig = document.querySelector('.vignette-overlay');
      if (!vig) {
        vig = document.createElement('div');
        vig.className = 'vignette-overlay';
        vig.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;z-index:4;';
        $('editPreview').appendChild(vig);
      }
      vig.style.opacity = 0;
      renderPresetSwatches();
    };
    img.onerror = () => {
      showToast('Obrázek se nepodařilo načíst.', 'error');
      URL.revokeObjectURL(url); ED.blobUrl = null;
    };
    img.src = url;
  } catch {
    showToast('Obrázek se nepodařilo načíst.', 'error');
  }
}

function fitImageToPreview() {
  if (!ED.img) return;
  const preview = $('editPreview');
  if (!preview) return;
  const pW = preview.clientWidth, pH = preview.clientHeight;
  const fit = Math.min(pW / ED.img.naturalWidth, pH / ED.img.naturalHeight, 1);
  ED.scale = fit; ED.panX = 0; ED.panY = 0;
  const zs = $('zoomSlider');
  if (zs) { zs.min = Math.min(fit, 0.1).toFixed(2); zs.max = 4; zs.value = fit.toFixed(2); }
  updatePreviewTransform();
}

function closeEditor() {
  $('editorModal')?.classList.add('hidden');
  if (ED.blobUrl) { URL.revokeObjectURL(ED.blobUrl); ED.blobUrl = null; }
  if (ED.toneBaseUrl) { URL.revokeObjectURL(ED.toneBaseUrl); ED.toneBaseUrl = null; }
  ED.img = null; ED.photo = null; ED.cropRect = null;
  const vig = document.querySelector('.vignette-overlay');
  if (vig) vig.style.opacity = 0;
}

/* === EDITOR: zoom/rotace === */
function editorSetZoom(v) { ED.scale = parseFloat(v); updatePreviewTransform(); }

/* Velikost náhledu na obrazovce se teď VŽDY počítá z rozměrů originální
   (plné) fotky (ED.img.naturalWidth/Height) × ED.scale, nastavena natvrdo
   jako width/height v px. Dřív se spoléhalo na to, že <img> má "přirozenou"
   velikost currently-loaded src a transform:scale() ji jen zvětší/zmenší —
   jenže živý náhled tónové křivky (viz regenerateToneMappedImage) kvůli
   výkonu nahrazuje src menším (max 1600px) obrázkem. Přirozená velikost se
   tak změnila, ale scale ne → fotka se najednou zobrazila menší, než měla
   (a ořezový rámeček pak odpovídal jiné oblasti, než bylo vidět). Explicitní
   px rozměry z ORIGINÁLU tohle úplně odstraní bez ohledu na to, jaký
   (případně zmenšený) obrázek je zrovna v src. */
function updatePreviewTransform() {
  const img = $('editImg');
  if (!img || !ED.img) return;
  img.style.width = (ED.img.naturalWidth * ED.scale) + 'px';
  img.style.height = (ED.img.naturalHeight * ED.scale) + 'px';
  img.style.transform = `translate(${ED.panX}px, ${ED.panY}px) rotate(${ED.rotate + ED.straighten}deg)`;
  updateStraightenGuide();
  updateVignetteRect();
  applyFilters();
}

/* Otočení fotky: fotku znovu vměstná do náhledu (otočená na výšku se jinak vylévá ven)
   a ořezový rámeček se přizpůsobí otočené fotce — dřív zůstal původní a ořez po otočení nešel použít. */
function rotatedBox(scale) {
  const a = (ED.rotate + ED.straighten) * Math.PI / 180, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
  const w = ED.img.naturalWidth, h = ED.img.naturalHeight;
  return { w: (w * c + h * sn) * scale, h: (w * sn + h * c) * scale };
}
function fitRotated() {
  if (!ED.img) return;
  const pv = $('editPreview'); if (!pv) return;
  const b = rotatedBox(1);
  const fit = Math.min(pv.clientWidth / b.w, pv.clientHeight / b.h, 1);
  ED.scale = fit; ED.panX = 0; ED.panY = 0;
  const zs = $('zoomSlider');
  if (zs) { zs.min = Math.min(fit, 0.1).toFixed(2); zs.max = 4; zs.value = fit.toFixed(2); }
  updatePreviewTransform();
}
function fitCropToImage() {
  if (!ED.img || ED.crop === 'free') return;
  const pv = $('editPreview'); if (!pv) return;
  const W = pv.clientWidth, H = pv.clientHeight;
  let b = rotatedBox(ED.scale);
  if (ED.straighten) { const q = quarterDims(), is = inscribedScale(); b = { w: q.W * ED.scale * is, h: q.H * ED.scale * is }; }
  const cx = W / 2 + ED.panX, cy = H / 2 + ED.panY;
  const x0 = Math.max(0, cx - b.w / 2), y0 = Math.max(0, cy - b.h / 2);
  const x1 = Math.min(W, cx + b.w / 2), y1 = Math.min(H, cy + b.h / 2);
  let w = Math.max(20, x1 - x0), h = Math.max(20, y1 - y0);
  const ratio = ED.crop === '1:1' ? 1 : ED.crop === '4:3' ? 4 / 3 : ED.crop === '3:4' ? 3 / 4 : ED.crop === '16:9' ? 16 / 9 : 0;
  if (ratio) { if (w / h > ratio) w = h * ratio; else h = w / ratio; }
  ED.cropRect = { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h };
  renderCropRect();
}
/* Vinětace se kreslí jen přes samotnou fotku (výsledný rám po otočení a narovnání), ne přes celý šachovnicový náhled. */
function updateVignetteRect() {
  const vig = document.querySelector('.vignette-overlay'), pv = $('editPreview');
  if (!vig || !pv || !ED.img) return;
  const { W, H } = quarterDims(), s = inscribedScale();
  const w = W * ED.scale * s, h = H * ED.scale * s;
  vig.style.width = w + 'px'; vig.style.height = h + 'px';
  vig.style.left = (pv.clientWidth / 2 + ED.panX - w / 2) + 'px';
  vig.style.top = (pv.clientHeight / 2 + ED.panY - h / 2) + 'px';
}

function rotateEditor(deg) {
  ED.rotate = ((ED.rotate + deg) % 360 + 360) % 360;
  fitRotated();
  fitCropToImage();
}

/* === PŘED/PO NÁHLED ===
   Podržením tlačítka se na chvíli ukáže needitovaná fotka (bez CSS
   filtrů, tónové křivky i vinětace) — jako v Lightroomu/Photoshopu.
   Netýká se ořezu/rotace (to jsou už "trvalé" změny geometrie, ne
   filtr), jen barevných/světelných úprav a stylů. */
let beforeAfterState = null;
function showBeforePreview(show) {
  const img = $('editImg');
  const vig = document.querySelector('.vignette-overlay');
  if (!img) return;
  if (show) {
    if (beforeAfterState) return; // už drženo
    beforeAfterState = { filter: img.style.filter, src: img.src, vigOpacity: vig ? vig.style.opacity : null };
    img.style.filter = 'none';
    if (ED.blobUrl) img.src = ED.blobUrl;
    if (vig) vig.style.opacity = 0;
  } else {
    if (!beforeAfterState) return;
    img.style.filter = beforeAfterState.filter;
    img.src = beforeAfterState.src;
    if (vig && beforeAfterState.vigOpacity != null) vig.style.opacity = beforeAfterState.vigOpacity;
    beforeAfterState = null;
  }
}

/* === EDITOR: filtry === */
function applyFilters() {
  const img = $('editImg');
  if (!img || !ED.img) return;
  const f = ED.filters;
  let s = `brightness(${100 + f.exposure}%) contrast(${100 + f.contrast}%) saturate(${100 + f.saturation}%)`;
  if (f.temp) { updateTempFilter(f.temp); s += ' url(#ed-temp-dynamic)'; }
  if (f.denoise > 0) s += ` blur(${(f.denoise * 0.05 * (Math.max(ED.img.naturalWidth, ED.img.naturalHeight) * ED.scale / 900)).toFixed(3)}px)`;   // poměrově k velikosti fotky, ať odpovídá uložení
  if (f.sharpen > 0) {
    updateSharpenFilter(f.sharpen);
    s += ' url(#ed-sharpen-dynamic)';
  }
  /* Vynucené překreslení — bez tohohle prohlížeč občas ignoruje změny uvnitř
     dynamických SVG filtrů (doostření), protože samotný text vlastnosti
     filter zůstává stejný (mění se jen atributy uvnitř <svg>). */
  img.style.filter = 'none';
  void img.offsetHeight;
  img.style.filter = s;
  const vig = document.querySelector('.vignette-overlay');
  if (vig && f.vignette > 0) {
    vig.style.background = `radial-gradient(circle at center, transparent 30%, rgba(0,0,0,${f.vignette / 100}) 90%)`;
    vig.style.opacity = 1;
  } else if (vig) { vig.style.opacity = 0; }
}

/* === PŘESNÝ NÁHLED STÍNŮ/SVĚTEL/LEVELS ===
   Tón (stíny, světla, černý/bílý bod) se v SVG filtru chovalo nespolehlivě
   napříč prohlížeči (i po opravě barevného prostoru). Místo toho se teď
   náhled dopočítá STEJNOU pixelovou funkcí jako finální export
   (applyToneLUT), aby náhled = realita na 100 %. Debounce 120ms kvůli
   plynulému tažení posuvníku. */
let toneRegenTimer = null;
let toneRegenToken = 0;
function scheduleToneRegeneration() {
  clearTimeout(toneRegenTimer);
  toneRegenTimer = setTimeout(regenerateToneMappedImage, 120);
}

async function regenerateToneMappedImage() {
  if (!ED.img) return;
  const el = $('editImg');
  if (!el) return;
  const f = ED.filters;

  if (!toneIsActive(f.shadows, f.highlights, f.blackPoint, f.whitePoint) && !f.vibrance) {
    if (ED.toneBaseUrl) { URL.revokeObjectURL(ED.toneBaseUrl); ED.toneBaseUrl = null; }
    if (ED.blobUrl && el.src !== ED.blobUrl) el.src = ED.blobUrl;
    return;
  }

  /* Token proti "race condition" — pokud uživatel rychle táhne slider,
     může se stát, že starší (pomalejší) výpočet dokončí PO novějším a
     přepíše náhled zastaralým výsledkem. Použije se jen výsledek
     poslední spuštěné regenerace. */
  const myToken = ++toneRegenToken;

  const maxSide = 1600; // strop pro plynulý živý náhled, export používá plné rozlišení
  let w = ED.img.naturalWidth, h = ED.img.naturalHeight;
  if (Math.max(w, h) > maxSide) {
    const scale = maxSide / Math.max(w, h);
    w = Math.round(w * scale); h = Math.round(h * scale);
  }
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(ED.img, 0, 0, w, h);
  applyToneLUT(ctx, w, h, f.shadows, f.highlights, f.blackPoint, f.whitePoint);
  if (f.vibrance) applyVibrance(ctx, w, h, f.vibrance);   // živost se počítá pixelově jako při uložení (chrání už sytou pleť a barvy)

  const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.92));
  if (!blob || myToken !== toneRegenToken) return; // zastaralý výsledek, zahodit
  const url = URL.createObjectURL(blob);
  if (ED.toneBaseUrl) URL.revokeObjectURL(ED.toneBaseUrl);
  ED.toneBaseUrl = url;
  el.src = url;
  // Velikost na obrazovce zůstává svázaná s ED.img (originálem), takže
  // zmenšený náhled se nezobrazí menší — viz updatePreviewTransform().
}

function updateFilterLabels() {
  const f = ED.filters;
  const ids = { exposure:'fval-exposure', contrast:'fval-contrast', saturation:'fval-saturation', vibrance:'fval-vibrance', shadows:'fval-shadows', highlights:'fval-highlights', blackPoint:'fval-blackPoint', whitePoint:'fval-whitePoint', temp:'fval-temp', vignette:'fval-vignette', sharpen:'fval-sharpen', denoise:'fval-denoise' };
  for (const [k, id] of Object.entries(ids)) { const el = $(id); if (el) el.textContent = f[k]; }
}

/* Nastaví polohy všech posuvníků podle aktuálního ED.filters (např. po výběru předvolby) */
function syncFilterSlidersFromState() {
  const f = ED.filters;
  const ids = ['exposure', 'contrast', 'saturation', 'vibrance', 'shadows', 'highlights', 'blackPoint', 'whitePoint', 'temp', 'vignette', 'sharpen', 'denoise'];
  ids.forEach(k => { const el = $('fslider-' + k); if (el) el.value = f[k]; });
  updateFilterLabels();
}

function setFilter(key, val) {
  if (!ED._suppressSnapshot) snapshotFilters();
  ED.filters[key] = parseInt(val);
  const el = $('fval-' + key);
  if (el) el.textContent = val;
  if (key === 'sharpen') updateSharpenFilter(ED.filters.sharpen);
  if (key === 'shadows' || key === 'highlights' || key === 'blackPoint' || key === 'whitePoint' || key === 'vibrance') {
    scheduleToneRegeneration();
  }
  ED.activePreset = '';
  document.querySelectorAll('.preset-swatch.active').forEach(b => b.classList.remove('active'));
  applyFilters();
}

/* === HISTORIE ÚPRAV (Zpět) ===
   Posuvníky (expozice, kontrast, stíny...) a předvolby/auto-tlačítka
   dřív neměly žádné "zpět" — jen textový WYSIWYG editor článku. Tohle
   ukládá otisk ED.filters PŘED každou změnou (max 25 kroků), takže
   "↶ Zpět (styl)" vrátí poslední úpravu. Neřeší ořez/rotaci (to jsou
   geometrické, ne filtrové změny) — na ty pořád slouží vlastní
   ⟲⟳90° tlačítka a posuvník narovnání. */
function snapshotFilters() {
  ED.filterHistory = ED.filterHistory || [];
  ED.filterHistory.push(JSON.stringify({ filters: ED.filters, preset: ED.activePreset }));
  if (ED.filterHistory.length > 25) ED.filterHistory.shift();
  ED.redoStack = [];   // nová úprava ruší „Znovu“
}

function _restoreFilterState(prev) {
  ED.filters = prev.filters;
  ED.activePreset = prev.preset || '';
  syncFilterSlidersFromState();
  updateSharpenFilter(ED.filters.sharpen);
  scheduleToneRegeneration();
  applyFilters();
  document.querySelectorAll('.preset-swatch').forEach(b => b.classList.toggle('active', b.dataset.preset === ED.activePreset));
}
function undoFilterChange() {
  if (!ED.filterHistory || !ED.filterHistory.length) { showToast('Není co vrátit zpět.', 'info'); return; }
  ED.redoStack = ED.redoStack || [];
  ED.redoStack.push(JSON.stringify({ filters: ED.filters, preset: ED.activePreset }));
  _restoreFilterState(JSON.parse(ED.filterHistory.pop()));
}
function redoFilterChange() {
  if (!ED.redoStack || !ED.redoStack.length) { showToast('Není co vrátit znovu.', 'info'); return; }
  ED.filterHistory.push(JSON.stringify({ filters: ED.filters, preset: ED.activePreset }));
  _restoreFilterState(JSON.parse(ED.redoStack.pop()));
}

/* Předchozí / další fotka v galerii bez návratu do galerie (hlavně na telefonu). */
function editorStep(dir) {
  if (!ED.photo || !G.photos) return;
  const i = G.photos.findIndex(x => x.id === ED.photo.id), n = G.photos[i + dir];
  if (!n) return;
  const dirty = (ED.filterHistory && ED.filterHistory.length) || ED.rotate || ED.straighten;
  if (dirty && !confirm('Zahodit neuložené úpravy této fotky?')) return;
  openEditor(n.id);
}

/* === PŘEDVOLBY (jako styly ve Photoshopu) === */
const FILTER_PRESETS = {
  none:         { exposure: 0,   contrast: 0,   saturation: 0,   vibrance: 0,   shadows: 0,   highlights: 0,   blackPoint: 0,  whitePoint: 255, temp: 0,   vignette: 0,  sharpen: 0,  denoise: 0 },
  bw:           { exposure: 0,   contrast: 15,  saturation: -100, vibrance: 0,  shadows: 5,   highlights: -10, blackPoint: 5,  whitePoint: 250, temp: 0,   vignette: 15, sharpen: 15, denoise: 0 },
  highKeyBW:    { exposure: 15,  contrast: -5,  saturation: -100, vibrance: 0,  shadows: 25,  highlights: 5,   blackPoint: 0,  whitePoint: 255, temp: 0,   vignette: 0,  sharpen: 10, denoise: 0 },
  vintage:      { exposure: -5,  contrast: -10, saturation: -25, vibrance: -10, shadows: 10,  highlights: -15, blackPoint: 15, whitePoint: 235, temp: 25,  vignette: 35, sharpen: 0,  denoise: 5 },
  fadedFilm:    { exposure: 3,   contrast: -25, saturation: -15, vibrance: -5,  shadows: 30,  highlights: -20, blackPoint: 25, whitePoint: 230, temp: 12,  vignette: 10, sharpen: 0,  denoise: 8 },
  crossProcess: { exposure: 2,   contrast: 30,  saturation: 20,  vibrance: 15,  shadows: -15, highlights: 10,  blackPoint: 15, whitePoint: 245, temp: -8,  vignette: 20, sharpen: 10, denoise: 0 },
  warm:         { exposure: 5,   contrast: 5,   saturation: 5,   vibrance: 15,  shadows: 5,   highlights: 0,   blackPoint: 0,  whitePoint: 255, temp: 30,  vignette: 0,  sharpen: 0,  denoise: 0 },
  goldenHour:   { exposure: 8,   contrast: 8,   saturation: 10,  vibrance: 25,  shadows: 10,  highlights: -12, blackPoint: 5,  whitePoint: 248, temp: 35,  vignette: 15, sharpen: 5,  denoise: 0 },
  autumnGlow:   { exposure: 3,   contrast: 12,  saturation: 18,  vibrance: 20,  shadows: 0,   highlights: -8,  blackPoint: 8,  whitePoint: 248, temp: 22,  vignette: 12, sharpen: 5,  denoise: 0 },
  cold:         { exposure: 0,   contrast: 8,   saturation: -5,  vibrance: 5,   shadows: 0,   highlights: 0,   blackPoint: 0,  whitePoint: 255, temp: -30, vignette: 0,  sharpen: 0,  denoise: 0 },
  arcticBlue:   { exposure: 5,   contrast: 5,   saturation: -10, vibrance: 10,  shadows: 15,  highlights: 5,   blackPoint: 0,  whitePoint: 255, temp: -35, vignette: 0,  sharpen: 5,  denoise: 0 },
  blueHour:     { exposure: -5,  contrast: 15,  saturation: 5,   vibrance: 15,  shadows: -10, highlights: 0,   blackPoint: 5,  whitePoint: 250, temp: -25, vignette: 25, sharpen: 5,  denoise: 0 },
  highContrast: { exposure: 0,   contrast: 35,  saturation: 10,  vibrance: 10,  shadows: -20, highlights: 20,  blackPoint: 12, whitePoint: 245, temp: 0,   vignette: 15, sharpen: 25, denoise: 0 },
  vivid:        { exposure: 5,   contrast: 12,  saturation: 15,  vibrance: 40,  shadows: 5,   highlights: -5,  blackPoint: 0,  whitePoint: 255, temp: 5,   vignette: 0,  sharpen: 15, denoise: 0 },
  neonNight:    { exposure: -5,  contrast: 30,  saturation: 25,  vibrance: 35,  shadows: -25, highlights: 10,  blackPoint: 15, whitePoint: 245, temp: -15, vignette: 20, sharpen: 15, denoise: 0 },
  filmNoir:     { exposure: -10, contrast: 25,  saturation: -60, vibrance: 0,   shadows: -15, highlights: 15,  blackPoint: 20, whitePoint: 240, temp: -10, vignette: 45, sharpen: 10, denoise: 0 },
  pastel:       { exposure: 8,   contrast: -15, saturation: -20, vibrance: 25,  shadows: 20,  highlights: -10, blackPoint: 15, whitePoint: 245, temp: 10,  vignette: 0,  sharpen: 0,  denoise: 5 },
  softPortrait: { exposure: 8,   contrast: -8,  saturation: -5,  vibrance: 15,  shadows: 20,  highlights: -15, blackPoint: 5,  whitePoint: 248, temp: 12,  vignette: 8,  sharpen: 0,  denoise: 8 },
  drama:        { exposure: -8,  contrast: 40,  saturation: -10, vibrance: 20,  shadows: -30, highlights: 25,  blackPoint: 10, whitePoint: 248, temp: 0,   vignette: 30, sharpen: 20, denoise: 0 },
  sepia:        { exposure: 0,   contrast: 8,   saturation: -80, vibrance: 0,   shadows: 12,  highlights: -8,  blackPoint: 10, whitePoint: 235, temp: 45,  vignette: 25, sharpen: 0,  denoise: 3 },
  clean:        { exposure: 10,  contrast: 8,   saturation: 5,   vibrance: 10,  shadows: 15,  highlights: -15, blackPoint: 0,  whitePoint: 255, temp: -5,  vignette: 0,  sharpen: 10, denoise: 0 },
  matte:        { exposure: 5,   contrast: -20, saturation: -10, vibrance: 5,   shadows: 25,  highlights: -30, blackPoint: 30, whitePoint: 225, temp: 8,   vignette: 0,  sharpen: 0,  denoise: 0 },
  sunset:       { exposure: 3,   contrast: 10,  saturation: 15,  vibrance: 30,  shadows: -5,  highlights: -10, blackPoint: 5,  whitePoint: 250, temp: 40,  vignette: 20, sharpen: 5,  denoise: 0 },
  night:        { exposure: -15, contrast: 20,  saturation: -15, vibrance: 10,  shadows: 30,  highlights: -20, blackPoint: 0,  whitePoint: 240, temp: -20, vignette: 40, sharpen: 15, denoise: 20 }
};

/* === AUTO VYLEPŠENÍ (skutečná analýza obrázku, ne pevný "kosmetický" filtr) ===
   Starý přepínač "✨ AI vylepšení" jen natvrdo přidal fixní zesílení jasu/
   kontrastu/sytosti bez ohledu na to, jak fotka vlastně vypadá — proto na
   spoustě fotek nefungoval (přepálil je, nebo se nic nezměnilo). Tohle
   místo toho fotku skutečně změří (histogram jasu a průměr barevných
   kanálů) a spočítá, co konkrétně potřebuje — přesně jako "Auto Tone /
   Auto Contrast / Auto Color" ve Photoshopu. */
function analyzeImageStats(img) {
  const maxSide = 300; // stačí zmenšenina, jde jen o statistiku
  let w = img.naturalWidth, h = img.naturalHeight;
  if (Math.max(w, h) > maxSide) {
    const s = maxSide / Math.max(w, h);
    w = Math.max(1, Math.round(w * s));
    h = Math.max(1, Math.round(h * s));
  }
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  let rSum = 0, gSum = 0, bSum = 0, lumMin = 255, lumMax = 0, dark = 0, bright = 0, satSum = 0;
  const hist = new Uint32Array(256);
  const n = w * h;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    rSum += r; gSum += g; bSum += b;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (lum < lumMin) lumMin = lum;
    if (lum > lumMax) lumMax = lum;
    hist[Math.min(255, Math.round(lum))]++;
    if (lum < 60) dark++;
    if (lum > 225) bright++;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    satSum += mx ? (mx - mn) / mx : 0;
  }
  /* Percentily místo absolutního minima/maxima – jeden horký pixel nebo tmavý bod jinak zruší celé auto-úrovně
     (Photoshop při Auto Levels taky ořezává 0,5 % na obou koncích). */
  const pct = p => { let acc = 0; const t = n * p; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= t) return i; } return 255; };
  return { rAvg: rSum / n, gAvg: gSum / n, bAvg: bSum / n, lumMin, lumMax, lumLo: pct(0.005), lumHi: pct(0.995), lumMed: pct(0.5), darkShare: dark / n, brightShare: bright / n, satAvg: satSum / n };
}

/* Statistiky se počítají jen jednou na fotku (a znovu po ořezu), ne při
   každém kliknutí na auto-tlačítko. */
function getImageStats() {
  if (!ED.img) return null;
  if (!ED.stats) ED.stats = analyzeImageStats(ED.img);
  return ED.stats;
}

/* Auto kontrast — natáhne histogram jasu tak, aby nejtmavší místo bylo
   téměř černé a nejsvětlejší téměř bílé (klasický "auto levels"). */
function autoContrast() {
  const s = getImageStats();
  if (!s) return;
  if (!ED._suppressSnapshot) snapshotFilters();
  ED.filters.blackPoint = Math.max(0, Math.min(60, Math.round(s.lumLo)));
  ED.filters.whitePoint = Math.min(255, Math.max(195, Math.round(s.lumHi)));
  syncFilterSlidersFromState();
  scheduleToneRegeneration();
  applyFilters();
  showToast('Auto kontrast použit', 'success');
}

/* Auto expozice — posune průměrný jas fotky směrem ke střední šedé. */
function autoExposure() {
  const s = getImageStats();
  if (!s) return;
  if (!ED._suppressSnapshot) snapshotFilters();
  const midLum = s.lumMed;   // medián je odolnější než průměr (světlá obloha nezkreslí odhad)
  ED.filters.exposure = Math.max(-60, Math.min(60, Math.round((118 - midLum) * 0.5)));
  syncFilterSlidersFromState();
  applyFilters();
  showToast('Auto expozice použita', 'success');
}

/* Auto bílá — gray-world vyvážení: pokud fotka táhne do modra/žluta,
   jemně to narovná přes teplotu. */
function autoWhiteBalance() {
  const s = getImageStats();
  if (!s) return;
  if (!ED._suppressSnapshot) snapshotFilters();
  /* Gray-world: červený a modrý kanál se dorovnají na stejný průměr. */
  const x = (s.bAvg - s.rAvg) / Math.max(1, s.bAvg + s.rAvg);
  ED.filters.temp = Math.max(-45, Math.min(45, Math.round(x * 150)));
  syncFilterSlidersFromState();
  applyFilters();
  showToast('Auto bílá použita', 'success');
}

/* === AUTO DOOSTŘENÍ / ODŠUMĚNÍ (reálná analýza, ne pevná hodnota) ===
   Míra rozmazání se počítá přes varianci Laplaciánu (klasická metrika
   "jak ostrá je fotka" — ostré hrany dávají vysokou varianci, rozmazané
   plochy nízkou). Míra šumu se odhaduje přes Immerkærovu metodu (rychlý
   odhad směrodatné odchylky šumu z vysokofrekvenčního obsahu). Obojí se
   počítá na zmenšenině, stačí to na spolehlivý odhad a je to rychlé. */
function computeBlurAndNoiseScores(img) {
  const maxSide = 260;
  let w = img.naturalWidth, h = img.naturalHeight;
  if (Math.max(w, h) > maxSide) {
    const s = maxSide / Math.max(w, h);
    w = Math.max(3, Math.round(w * s));
    h = Math.max(3, Math.round(h * s));
  }
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const gray = new Float64Array(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  const at = (x, y) => gray[y * w + x];

  let lapSum = 0, lapSumSq = 0, lapCount = 0, noiseAbsSum = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const lap = at(x - 1, y) + at(x + 1, y) + at(x, y - 1) + at(x, y + 1) - 4 * at(x, y);
      lapSum += lap; lapSumSq += lap * lap; lapCount++;

      const n = at(x - 1, y - 1) - 2 * at(x, y - 1) + at(x + 1, y - 1)
              - 2 * at(x - 1, y) + 4 * at(x, y) - 2 * at(x + 1, y)
              + at(x - 1, y + 1) - 2 * at(x, y + 1) + at(x + 1, y + 1);
      noiseAbsSum += Math.abs(n);
    }
  }
  const lapMean = lapSum / lapCount;
  const sharpnessVariance = lapSumSq / lapCount - lapMean * lapMean;
  const noiseSigma = Math.sqrt(Math.PI / 2) * noiseAbsSum / (6 * Math.max(1, (w - 2) * (h - 2)));
  return { sharpnessVariance, noiseSigma };
}

function autoSharpen() {
  if (!ED.img) return;
  if (!ED._suppressSnapshot) snapshotFilters();
  const { sharpnessVariance } = computeBlurAndNoiseScores(ED.img);
  // Nízká variance Laplaciánu = rozmazaná fotka → potřebuje víc doostřit.
  let amount;
  if (sharpnessVariance < 20) amount = 75;
  else if (sharpnessVariance < 60) amount = 55;
  else if (sharpnessVariance < 150) amount = 35;
  else if (sharpnessVariance < 400) amount = 22;
  else amount = 14;
  ED.filters.sharpen = amount;
  syncFilterSlidersFromState();
  updateSharpenFilter(amount);
  applyFilters();
  showToast('Auto doostření nastaveno (' + amount + ')', 'success');
}

function applyBasicFilters(ctx, w, h, exposure, contrast, saturation) {
  const b = (100 + exposure) / 100, k = (100 + contrast) / 100, sa = (100 + saturation) / 100;
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v;
  for (let i = 0; i < d.length; i += 4) {
    let r = clamp(d[i] * b), g = clamp(d[i + 1] * b), bl = clamp(d[i + 2] * b);
    r = clamp((r - 127.5) * k + 127.5); g = clamp((g - 127.5) * k + 127.5); bl = clamp((bl - 127.5) * k + 127.5);
    const l = 0.213 * r + 0.715 * g + 0.072 * bl;
    d[i] = clamp(l + (r - l) * sa); d[i + 1] = clamp(l + (g - l) * sa); d[i + 2] = clamp(l + (bl - l) * sa);
  }
  ctx.putImageData(img, 0, 0);
}

/* === DALŠÍ AUTOMATICKÉ ÚPRAVY (stíny, světla, barvy, šum, šero) ===
   Všechny se počítají z měření fotky (podíl tmavých a přepálených míst,
   průměrná sytost, odhad šumu) a nastavují jen existující posuvníky, takže
   je jde kdykoli doladit ručně nebo vrátit tlačítkem „Zpět (styl)“. */
function _autoApply(msg, fn) {
  if (!ED.img) return;
  const s = getImageStats(); if (!s) return;
  if (!ED._suppressSnapshot) snapshotFilters();
  fn(s);
  syncFilterSlidersFromState();
  updateSharpenFilter(ED.filters.sharpen);
  scheduleToneRegeneration();
  applyFilters();
  if (!ED._suppressSnapshot) showToast(msg(), 'success');
}
const _clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* Šum se měří na výřezu v plném rozlišení (po zmenšení fotky by se šum zprůměroval a zmizel). */
function noiseSigmaCrop(img) {
  const S = 256;
  const w = Math.min(S, img.naturalWidth), h = Math.min(S, img.naturalHeight);
  if (w < 8 || h < 8) return 0;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, (img.naturalWidth - w) / 2, (img.naturalHeight - h) / 2, w, h, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const L = new Float32Array(w * h);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) L[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  let sum = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const v = L[i - w - 1] - 2 * L[i - w] + L[i - w + 1] - 2 * L[i - 1] + 4 * L[i] - 2 * L[i + 1] + L[i + w - 1] - 2 * L[i + w] + L[i + w + 1];
    sum += Math.abs(v);
  }
  return Math.sqrt(Math.PI / 2) * sum / (6 * (w - 2) * (h - 2));
}

function autoShadows() {
  let v = 0;
  _autoApply(() => v ? 'Stíny projasněny (' + v + ')' : 'Stíny jsou v pořádku – nic se neměnilo', s => {
    v = _clamp(Math.round((s.darkShare - 0.18) * 160), 0, 45);
    v = Math.round(v * (1 - _clamp(ED.filters.exposure, 0, 40) / 80));   // už projasněná fotka (expozice) nepotřebuje stíny naplno
    ED.filters.shadows = v;
  });
}
function autoHighlights() {
  let v = 0;
  _autoApply(() => v ? 'Přepálená světla zklidněna (' + v + ')' : 'Světla jsou v pořádku – nic se neměnilo', s => {
    v = _clamp(Math.round((s.brightShare - 0.04) * 300), 0, 70);
    ED.filters.highlights = -v;
  });
}
function autoColor() {
  let v = 0;
  _autoApply(() => v > 0 ? 'Barvy oživeny (' + v + ')' : v < 0 ? 'Barvy zklidněny (' + v + ')' : 'Barvy jsou v pořádku – nic se neměnilo', s => {
    v = _clamp(Math.round((0.32 - s.satAvg) * 220), -20, 45);
    ED.filters.vibrance = v;
    ED.filters.saturation = s.satAvg < 0.15 ? 8 : 0;
  });
}
function autoDenoise() {
  let v = 0;
  _autoApply(() => v ? 'Šum potlačen (' + v + ')' : 'Šum je nízký – nic se neměnilo', () => {
    const sigma = noiseSigmaCrop(ED.img);
    v = _clamp(Math.round((sigma - 2) * 4), 0, 30);
    ED.filters.denoise = v;
  });
}
function autoLowLight() {
  _autoApply(() => 'Fotka ze šera upravena', s => {
    const avg = (s.rAvg + s.gAvg + s.bAvg) / 3;
    const sigma = noiseSigmaCrop(ED.img);
    ED.filters.exposure = _clamp(Math.round((115 - avg) * 0.6), 0, 45);
    ED.filters.shadows = 40;
    ED.filters.highlights = -15;
    ED.filters.vibrance = 15;
    ED.filters.denoise = _clamp(Math.round((sigma - 2) * 7), 8, 35);
  });
}
function autoResetAll() {
  if (!ED.img) return;
  snapshotFilters();
  ED.filters = Object.assign({}, FILTER_PRESETS.none);
  ED.activePreset = '';
  syncFilterSlidersFromState();
  updateSharpenFilter(ED.filters.sharpen);
  scheduleToneRegeneration();
  applyFilters();
  showToast('Úpravy vynulovány (jde vrátit tlačítkem Zpět)', 'info');
}

/* === AUTO NAROVNÁNÍ HORIZONTU ===
   Přes Sobelův gradient najde ve fotce nejvýraznější téměř vodorovné linie
   (horizont, hrany budov, čáry na zemi...) a spočítá, o kolik stupňů jsou
   nakloněné — pak fotku narovná o opačný úhel. Funguje dobře na fotkách
   s jasnou vodorovnou linií; pokud žádnou výraznou nenajde, radši nic
   nezmění a řekne to, než aby otočila fotku nasilu špatně. */
function computeAutoStraightenAngle(img) {
  const maxSide = 260;
  let w = img.naturalWidth, h = img.naturalHeight;
  if (Math.max(w, h) > maxSide) {
    const s = maxSide / Math.max(w, h);
    w = Math.max(3, Math.round(w * s));
    h = Math.max(3, Math.round(h * s));
  }
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const gray = new Float64Array(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  const at = (x, y) => gray[y * w + x];

  const bins = {};
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const gx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const gy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      const mag = Math.sqrt(gx * gx + gy * gy);
      if (mag < 25) continue; // slabé hrany (šum) ignorovat
      const gradAngle = Math.atan2(gy, gx) * 180 / Math.PI;
      let lineAngle = gradAngle - 90; // směr čáry je kolmý na gradient
      while (lineAngle > 90) lineAngle -= 180;
      while (lineAngle < -90) lineAngle += 180;
      if (Math.abs(lineAngle) > 25) continue; // zajímají nás jen téměř vodorovné linie
      const bin = Math.round(lineAngle * 2) / 2; // kroky po 0,5°
      bins[bin] = (bins[bin] || 0) + mag;
    }
  }

  let bestAngle = 0, bestWeight = 0;
  for (const key in bins) {
    if (bins[key] > bestWeight) { bestWeight = bins[key]; bestAngle = parseFloat(key); }
  }
  if (bestWeight < 220) return null; // nedostatek důkazů — radši nic nedělat
  computeAutoStraightenAngle.weight = bestWeight;   // síla důkazů → „jistota“ návrhu
  return -bestAngle;
}

function autoStraighten() {
  if (!ED.img) return;
  const angle = computeAutoStraightenAngle(ED.img);
  if (angle == null) {
    showToast('Nenašel jsem dost výraznou vodorovnou linii k narovnání — zkus ruční posuvník.', 'info');
    return;
  }
  const val = Math.max(-45, Math.min(45, Math.round(angle * 10) / 10));
  const wgt = computeAutoStraightenAngle.weight || 0;
  const conf = wgt < 600 ? 'nízká' : wgt < 1500 ? 'střední' : 'vysoká';
  if (Math.abs(val) < 0.3) { showToast('Horizont už je rovný (' + val + '°) — nic se neměnilo.', 'info'); return; }
  /* Horizont se NIKDY nemění potichu: při nízké jistotě nebo velkém úhlu (záměrně šikmý záběr, svah, schody) se zeptá. */
  if ((conf === 'nízká' || Math.abs(val) > 8) &&
      !confirm('Navrhuji narovnat horizont o ' + val + '° (jistota: ' + conf + ').' + (Math.abs(val) > 8 ? '\nJe to velký úhel — záběr může být záměrně šikmý.' : '') + '\nPoužít?')) return;
  ED._straightenBefore = ED.straighten;
  ED.straighten = val;
  const slider = $('fslider-straighten');
  if (slider) slider.value = ED.straighten;
  const label = $('fval-straighten');
  if (label) label.textContent = ED.straighten + '°';
  updatePreviewTransform();
  if (ED.crop !== 'free') fitCropToImage();
  showToast('Horizont narovnán o ' + ED.straighten + '° (jistota: ' + conf + ') — „↶ Horizont zpět“ to vrátí. Přerušovaný rámeček ukazuje ořez bez prázdných rohů.', 'success');
}
function undoStraighten() {
  if (!ED.img) return;
  if (ED._straightenBefore == null) { showToast('Horizont se zatím automaticky neměnil.', 'info'); return; }
  ED.straighten = ED._straightenBefore; ED._straightenBefore = null;
  const slider = $('fslider-straighten'); if (slider) slider.value = ED.straighten;
  const label = $('fval-straighten'); if (label) label.textContent = ED.straighten + '°';
  updatePreviewTransform();
  if (ED.crop !== 'free') fitCropToImage();
  showToast('Horizont vrácen na ' + ED.straighten + '°', 'info');
}

/* === NÁVRH OŘEZU (zvlášť; jen navrhne rámeček, nic neořízne, dokud ho neuložíš / nedáš „Použít ořez“) ===
   Najde „nejzajímavější“ místo fotky: hrany/detail + sytost barev (z náhledu 64 px), s drobnou předností středu,
   vezme nejsilnějších 15 % bodů a ořezový rámeček (4:3 na šířku, 3:4 na výšku, 1:1 u čtverců) vycentruje na jejich těžiště. */
function autoCropSuggest() {
  if (!ED.img) return;
  if (ED.rotate || ED.straighten) { showToast('Návrh ořezu počítám z nenatočené fotky — nejdřív vrať narovnání/otočení (nebo ho zafixuj tlačítkem „Použít ořez“).', 'info'); return; }
  const nw = ED.img.naturalWidth, nh = ED.img.naturalHeight, S = 64, k = S / Math.max(nw, nh);
  const w = Math.max(8, Math.round(nw * k)), h = Math.max(8, Math.round(nh * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(ED.img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data, L = new Float32Array(w * h), sat = new Float32Array(w * h);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    L[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
    sat[j] = mx ? (mx - mn) / mx : 0;
  }
  const sal = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, g = Math.abs(L[i + 1] - L[i - 1]) + Math.abs(L[i + w] - L[i - w]);
    const dist = Math.hypot((x / w - 0.5) * 2, (y / h - 0.5) * 2) / 1.414;
    sal[i] = (g + 60 * sat[i]) * (1 - 0.3 * dist);
  }
  const sorted = Array.from(sal).sort((a, b) => a - b), thr = sorted[Math.floor(sorted.length * 0.85)];
  let sx = 0, sy = 0, sw = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = sal[y * w + x]; if (v >= thr && v > 0) { sx += x * v; sy += y * v; sw += v; } }
  if (!sw) { showToast('Nenašel jsem v fotce nic výrazného — zvol ořez ručně.', 'info'); return; }
  const cx = sx / sw / w, cy = sy / sw / h;
  const asp = nw / nh, mode = asp > 1.15 ? '4:3' : asp < 0.87 ? '3:4' : '1:1', ratio = mode === '1:1' ? 1 : mode === '4:3' ? 4 / 3 : 3 / 4;
  setCrop(mode);
  const pv = $('editPreview'), pW = pv.clientWidth, pH = pv.clientHeight, sc = ED.scale;
  const dw = nw * sc, dh = nh * sc, left = pW / 2 + ED.panX - dw / 2, top = pH / 2 + ED.panY - dh / 2;
  const rw = Math.min(dw, dh * ratio) * 0.88, rh = rw / ratio;
  const rx = _clamp(left + cx * dw - rw / 2, Math.max(0, left), Math.min(pW, left + dw) - rw), ry = _clamp(top + cy * dh - rh / 2, Math.max(0, top), Math.min(pH, top + dh) - rh);
  ED.cropRect = { x: rx, y: ry, w: rw, h: rh };
  renderCropRect();
  showToast('Navrhuji ořez ' + mode + ' na nejzajímavější část. Rámeček můžeš posunout; ořízne se při uložení (nebo „✂️ Použít ořez“). „Volný“ ho zruší.', 'success');
}

/* === AUTO VŠECHNO NAJEDNOU ===
   Jedno tlačítko, co spustí všechny čtyři automatické korekce v rozumném
   pořadí (nejdřív narovnání a expozice, pak kontrast a bílá, nakonec
   doostření podle výsledné ostrosti). Pohodlné pro rychlé "hodit fotku
   do prezentovatelného stavu" bez ručního doťukávání posuvníků. */
function _autoGroup(label, fns) {
  if (!ED.img) return;
  snapshotFilters();                         // celý celek = JEDEN krok „Zpět“
  ED._suppressSnapshot = true;
  const realToast = window.showToast; window.showToast = () => {};
  try { fns.forEach(fn => { try { fn(); } catch (e) { console.warn(e); } }); } finally { window.showToast = realToast; ED._suppressSnapshot = false; }
  showToast(label + ' — hotovo. „↶ Zpět“ vrátí celý celek najednou, posuvníky jdou doladit ručně.', 'success');
}
/* Automatické úpravy jsou rozdělené podle logických celků. Horizont a ořez jsou ZVLÁŠŤ (autoStraighten / autoCropSuggest) —
   jsou nejpravděpodobnější, že se spletou, a mění tvar fotky, proto se neprovádějí v žádném „vše najednou“. */
function autoLight()  { _autoGroup('💡 Světlo (expozice, kontrast, stíny, světla)', [autoExposure, autoContrast, autoShadows, autoHighlights]); }
function autoColors() { _autoGroup('🎨 Barvy (vyvážení bílé, sytost)', [autoWhiteBalance, autoColor]); }
function autoDetail() { _autoGroup('🔍 Detail (šum, doostření)', [autoDenoise, autoSharpen]); }
function autoEnhanceAll() {
  _autoGroup('✨ Světlo + barvy + detail (horizont a ořez zůstávají na tobě)', [autoExposure, autoContrast, autoWhiteBalance, autoShadows, autoHighlights, autoColor, autoDenoise, autoSharpen]);
}

/* === SÍLA PŘEDVOLBY (jako "Amount" u Lightroom presetů) ===
   Místo binárního zapnuto/vypnuto jde intenzita stylu doladit 0–150 %.
   Většina hodnot v předvolbě je "delta" od neutrálu (0), ty se prostě
   násobí. blackPoint/whitePoint ale mají neutrál 0 / 255, ne 0 — takže
   se škáluje jejich VZDÁLENOST od neutrálu, ne hodnota samotná. */
function scalePreset(preset, intensity) {
  const k = intensity / 100;
  const scaled = {};
  for (const key of ['exposure', 'contrast', 'saturation', 'vibrance', 'shadows', 'highlights', 'temp', 'vignette', 'sharpen', 'denoise']) {
    scaled[key] = Math.round((preset[key] || 0) * k);
  }
  scaled.blackPoint = Math.max(0, Math.round((preset.blackPoint || 0) * k));
  scaled.whitePoint = Math.min(255, Math.round(255 - (255 - (preset.whitePoint ?? 255)) * k));
  scaled.vignette = Math.max(0, scaled.vignette);
  scaled.sharpen = Math.max(0, scaled.sharpen);
  scaled.denoise = Math.max(0, scaled.denoise);
  return scaled;
}

function setPresetIntensity(val) {
  ED.presetIntensity = parseInt(val);
  const label = $('presetIntensityVal');
  if (label) label.textContent = val + '%';
  if (ED.activePreset && FILTER_PRESETS[ED.activePreset]) {
    ED.filters = scalePreset(FILTER_PRESETS[ED.activePreset], ED.presetIntensity);
    syncFilterSlidersFromState();
    updateSharpenFilter(ED.filters.sharpen);
    scheduleToneRegeneration();
    applyFilters();
  }
}

function applyPreset(name) {
  const preset = FILTER_PRESETS[name];
  if (!preset) return;
  if (!ED._suppressSnapshot) snapshotFilters();
  ED.activePreset = name;
  ED.filters = scalePreset(preset, ED.presetIntensity);
  syncFilterSlidersFromState();
  updateSharpenFilter(ED.filters.sharpen);
  scheduleToneRegeneration();
  applyFilters();
  document.querySelectorAll('.preset-swatch').forEach(b => b.classList.toggle('active', b.dataset.preset === name));
}

const PRESET_LABELS = {
  none: '↺ Bez efektu', bw: 'Černobílá', highKeyBW: 'Světlá ČB', vintage: 'Vintage', fadedFilm: 'Vybledlý film',
  crossProcess: 'Cross process', warm: 'Teplý tón', goldenHour: 'Zlatá hodinka', autumnGlow: 'Podzimní záře',
  cold: 'Studený tón', arcticBlue: 'Arktická modrá', blueHour: 'Modrá hodinka',
  highContrast: 'Vysoký kontrast', vivid: 'Živé barvy', neonNight: 'Neonová noc', filmNoir: 'Film Noir', pastel: 'Pastelové',
  softPortrait: 'Jemný portrét', drama: 'Dramatický', sepia: 'Sépie', clean: 'Čistý/Jasný', matte: 'Matný',
  sunset: 'Západ slunce', night: 'Noční'
};

/* Přibližný CSS filtr pro RYCHLÝ náhled stylu na malé miniatuře (jen
   exposure/contrast/saturation/temp — stíny/světla/vinětace apod. se do
   rychlého CSS filtru nedají přenést přesně, na miniatuře ale stačí na
   rozpoznání stylu). Přesný výsledek se použije až po kliknutí. */
function presetPreviewFilterString(preset) {
  let s = `brightness(${100 + preset.exposure}%) contrast(${100 + preset.contrast}%) saturate(${100 + preset.saturation}%)`;
  if (preset.temp > 0) s += ` sepia(${preset.temp * 0.5}%)`;
  else s += ` hue-rotate(${preset.temp * 0.3}deg)`;
  return s;
}

/* Vykreslí mřížku náhledů stylů — miniatury AKTUÁLNÍ fotky s filtrem
   přímo v panelu (jako swatch v Photoshopu), místo textového rozbalovacího
   seznamu. Díky tomu je hned vidět, jak bude fotka vypadat, a na mobilu to
   nezakrývá náhled fotky přes celou obrazovku (je to obyčejný obsah
   sbalitelného panelu, ne nativní <select> overlay). */
function renderPresetSwatches() {
  const box = $('presetSwatches');
  if (!box || !ED.img) return;
  const thumbSrc = ED.toneBaseUrl || ED.blobUrl || '';
  const activeName = ED.activePreset || '';
  box.innerHTML = Object.keys(FILTER_PRESETS).map(key => {
    const preset = FILTER_PRESETS[key];
    const label = PRESET_LABELS[key] || key;
    const filterCss = presetPreviewFilterString(preset);
    const active = key === activeName ? ' active' : '';
    return `
      <button type="button" class="preset-swatch${active}" onclick="applyPreset('${key}')" data-preset="${key}" title="${escapeHtml(label)}">
        <span class="preset-swatch-thumb" style="background-image:url('${thumbSrc}');filter:${filterCss}"></span>
        <span class="preset-swatch-label">${escapeHtml(label)}</span>
      </button>`;
  }).join('');
}

/* === EDITOR: crop systém === */
function setCrop(mode) {
  ED.crop = mode;
  document.querySelectorAll('.editor-sidebar .crop-mode-row .btn').forEach(b => b.classList.remove('btn-blue'));
  const labels = { free:'Volný', '1:1':'1:1', '4:3':'4:3', '3:4':'3:4', '16:9':'16:9' };
  const btn = Array.from(document.querySelectorAll('.editor-sidebar .crop-mode-row .btn')).find(b => b.textContent.trim() === labels[mode]);
  if (btn) btn.classList.add('btn-blue');
  const layer = $('cropLayer'), preview = $('editPreview');
  if (!preview) return;
  if (mode === 'free') { if (layer) layer.style.display = 'none'; ED.cropRect = null; return; }
  if (layer) layer.style.display = 'block';
  const W = preview.clientWidth, H = preview.clientHeight;
  let w, h;
  if (mode === '1:1') w = h = Math.min(W, H) * 0.5;
  else if (mode === '4:3') { w = Math.min(W, H) * 0.55; h = w * 0.75; }
  else if (mode === '3:4') { h = Math.min(W, H) * 0.55; w = h * 0.75; }
  else if (mode === '16:9') { w = Math.min(W, H) * 0.6; h = w / 1.777; }
  else { w = W * 0.6; h = H * 0.6; }
  w = Math.min(w, W - 20); h = Math.min(h, H - 20);
  ED.cropRect = { x: (W - w) / 2, y: (H - h) / 2, w, h };
  renderCropRect();
  if (ED.straighten) fitCropToImage();
}

function renderCropRect() {
  if (!ED.cropRect) return;
  const r = ED.cropRect, W = $('editPreview').clientWidth, H = $('editPreview').clientHeight;
  const rect = $('cropRect');
  if (rect) { rect.style.left = r.x + 'px'; rect.style.top = r.y + 'px'; rect.style.width = r.w + 'px'; rect.style.height = r.h + 'px'; }
  const mt = $('maskTop'); if (mt) mt.style.cssText = `left:0;top:0;width:${W}px;height:${r.y}px`;
  const mb = $('maskBottom'); if (mb) mb.style.cssText = `left:0;top:${r.y + r.h}px;width:${W}px;height:${H - r.y - r.h}px`;
  const ml = $('maskLeft'); if (ml) ml.style.cssText = `left:0;top:${r.y}px;width:${r.x}px;height:${r.h}px`;
  const mr = $('maskRight'); if (mr) mr.style.cssText = `left:${r.x + r.w}px;top:${r.y}px;width:${W - r.x - r.w}px;height:${r.h}px`;
}

(function initCropSystem() {
  const preview = $('editPreview');
  if (!preview || preview.dataset.cropReady) return;
  preview.dataset.cropReady = '1';
  const onDown = (e) => {
    if (!ED.img || ED.crop === 'free') return;
    const t = e.touches ? e.touches[0] : e, target = e.target;
    if (target.closest('.crop-handle')) { e.preventDefault(); e.stopPropagation(); ED.isResizingCrop = true; ED.resizeDir = target.closest('.crop-handle').dataset.dir; ED.lastX = t.clientX; ED.lastY = t.clientY; return; }
    if (target.closest('#cropRect')) { e.preventDefault(); e.stopPropagation(); ED.isDraggingCrop = true; ED.lastX = t.clientX; ED.lastY = t.clientY; return; }
    if (target.closest('#editImg') || target === preview) { ED.isDraggingImage = true; ED.lastX = t.clientX; ED.lastY = t.clientY; }
  };
  const onMove = (e) => {
    const t = e.touches ? e.touches[0] : e;
    const dx = t.clientX - ED.lastX, dy = t.clientY - ED.lastY;
    ED.lastX = t.clientX; ED.lastY = t.clientY;
    if (ED.isResizingCrop && ED.cropRect) {
      e.preventDefault();
      let { x, y, w, h } = ED.cropRect;
      const ratio = ED.crop === '1:1' ? 1 : ED.crop === '4:3' ? 4 / 3 : ED.crop === '3:4' ? 3 / 4 : ED.crop === '16:9' ? 16 / 9 : 0;
      const min = 50;
      if (ED.resizeDir.includes('e')) w = Math.max(min, w + dx);
      if (ED.resizeDir.includes('s')) h = Math.max(min, h + dy);
      if (ED.resizeDir.includes('w')) { const nw = Math.max(min, w - dx); x += w - nw; w = nw; }
      if (ED.resizeDir.includes('n')) { const nh = Math.max(min, h - dy); y += h - nh; h = nh; }
      if (ratio > 0) {
        if (ED.resizeDir.includes('e') || ED.resizeDir.includes('w')) h = w / ratio;
        else if (ED.resizeDir.includes('s') || ED.resizeDir.includes('n')) w = h * ratio;
        if (ED.resizeDir.includes('n')) y = ED.cropRect.y + ED.cropRect.h - h;
        if (ED.resizeDir.includes('w')) x = ED.cropRect.x + ED.cropRect.w - w;
      }
      const pW = preview.clientWidth, pH = preview.clientHeight;
      x = Math.max(0, x); y = Math.max(0, y);
      if (x + w > pW) { x = Math.max(0, pW - w); w = Math.min(w, pW); }
      if (y + h > pH) { y = Math.max(0, pH - h); h = Math.min(h, pH); }
      ED.cropRect = { x, y, w, h };
      renderCropRect();
    } else if (ED.isDraggingCrop && ED.cropRect) {
      e.preventDefault();
      let { x, y, w, h } = ED.cropRect;
      x += dx; y += dy;
      const pW = preview.clientWidth, pH = preview.clientHeight;
      x = Math.max(0, Math.min(x, pW - w)); y = Math.max(0, Math.min(y, pH - h));
      ED.cropRect = { ...ED.cropRect, x, y };
      renderCropRect();
    } else if (ED.isDraggingImage) {
      ED.panX += dx; ED.panY += dy;
      updatePreviewTransform();
    }
  };
  const onUp = () => { ED.isDraggingImage = false; ED.isDraggingCrop = false; ED.isResizingCrop = false; ED.resizeDir = ''; };
  preview.addEventListener('mousedown', onDown);
  preview.addEventListener('touchstart', onDown, { passive: false });
  window.addEventListener('mousemove', onMove);
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('mouseup', onUp);
  window.addEventListener('touchend', onUp);
})();

function applyCrop() {
  if (!ED.img || ED.crop === 'free' || !ED.cropRect) return Promise.resolve(false);
  const preview = $('editPreview'), pW = preview.clientWidth, pH = preview.clientHeight;
  const r = ED.cropRect, sc = ED.scale;
  const outW = Math.round(r.w / sc), outH = Math.round(r.h / sc);
  if (outW < 2 || outH < 2) { showToast('Ořez je příliš malý.', 'info'); return Promise.resolve(false); }
  return new Promise(resolveCrop => {
  /* Ořez se kreslí přesně tak, jak je fotka vidět v náhledu (včetně otočení a narovnání). */
  const canvas = document.createElement('canvas');
  canvas.width = outW; canvas.height = outH;
  const ctx = canvas.getContext('2d');
  ctx.translate((pW / 2 + ED.panX - r.x) / sc, (pH / 2 + ED.panY - r.y) / sc);
  ctx.rotate((ED.rotate + ED.straighten) * Math.PI / 180);
  ctx.drawImage(ED.img, -ED.img.naturalWidth / 2, -ED.img.naturalHeight / 2);
  canvas.toBlob(blob => {
    const url = URL.createObjectURL(blob);
    if (ED.blobUrl) URL.revokeObjectURL(ED.blobUrl);
    ED.blobUrl = url;
    const newImg = new Image();
    newImg.onload = () => {
      ED.img = newImg; ED.crop = 'free'; ED.panX = 0; ED.panY = 0; ED.rotate = 0; ED.straighten = 0; ED.scale = 1;
      { const ss = $('fslider-straighten'); if (ss) ss.value = 0; const sl = $('fval-straighten'); if (sl) sl.textContent = '0°'; }
      ED.stats = null;
      ED.filterHistory = [];
      const zs = $('zoomSlider'); if (zs) zs.value = 1;
      const el = $('editImg'); if (el) el.src = url;
      fitImageToPreview();
      if ($('cropLayer')) $('cropLayer').style.display = 'none';
      ED.cropRect = null;
      scheduleToneRegeneration();
      renderPresetSwatches();
      resolveCrop(true);
    };
    newImg.onerror = () => resolveCrop(false);
    newImg.src = url;
  }, 'image/png');
  });
}
/* =========================================================
   DASHBOARD EDITOR — ČÁST 3/5
   ========================================================= */

/* === EXPORT === */
function setExport(size) {
  ED.export = size;
  ['max', '2000', 'fullhd'].forEach(s => {
    const b = $('ex-' + s);
    if (b) b.classList.toggle('btn-blue', s === size);
  });
}

function getExportDim(w, h) {
  if (ED.export === 'max') return { w, h };
  if (ED.export === '2000') {
    const s = Math.min(1, 2000 / Math.max(w, h));
    return { w: Math.round(w * s), h: Math.round(h * s) };
  }
  if (ED.export === 'fullhd') {
    const s = Math.min(1, 1920 / w, 1080 / h);
    return { w: Math.round(w * s), h: Math.round(h * s) };
  }
  return { w, h };
}

function getSafeCanvasDim(w, h) {
  const max = /iPhone|iPad|iPod|Android/.test(navigator.userAgent) ? 2048 : 4096;
  if (w <= max && h <= max) return { w, h };
  const ratio = Math.min(max / w, max / h);
  return { w: Math.round(w * ratio), h: Math.round(h * ratio) };
}

/* === UPLOAD (PNG + retry) === */
/* Doostření při uložení: unsharp mask s poloměrem úměrným velikosti fotky (jako v náhledu, kde je jádro 3×3 na zobrazené fotce). */
function _boxBlurF(src, w, h, r) {
  const tmp = new Float32Array(w * h), dst = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let sum = 0; const o = y * w;
    for (let k = -r; k <= r; k++) sum += src[o + Math.min(w - 1, Math.max(0, k))];
    for (let x = 0; x < w; x++) { tmp[o + x] = sum / n; sum += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += tmp[Math.min(h - 1, Math.max(0, k)) * w + x];
    for (let y = 0; y < h; y++) { dst[y * w + x] = sum / n; sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
  }
  return dst;
}
function applySharpen(ctx, w, h, strength) {
  const imgData = ctx.getImageData(0, 0, w, h), d = imgData.data;
  const amt = 4 * sharpenKernelForStrength(strength).k;          // 3×3 Laplace jádro = 4 × (pixel − průměr čtyř sousedů)
  const r = Math.max(1, Math.round(Math.max(w, h) / 900));
  const ch = new Float32Array(w * h);
  for (let c = 0; c < 3; c++) {
    for (let i = 0, j = c; i < ch.length; i++, j += 4) ch[i] = d[j];
    const bl = _boxBlurF(ch, w, h, r);
    for (let i = 0, j = c; i < ch.length; i++, j += 4) {
      const v = d[j] + amt * (d[j] - bl[i]);
      d[j] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

async function uploadWithRetry(fd, maxRetries) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const r = await fetch('/api/photos/update', { method: 'POST', body: fd });
      if (r.ok) return true;
      if (r.status >= 400 && r.status < 500 && r.status !== 429) throw new Error('Chyba ' + r.status);
      throw new Error('Server ' + r.status);
    } catch (e) {
      if (attempt === maxRetries) throw e;
      await new Promise(res => setTimeout(res, 1000 * attempt));
    }
  }
  return false;
}

/* Vykreslí fotku se všemi úpravami v plném rozlišení (stejný postup pro uložení i pro náhled v plném rozlišení). */
async function renderEditorCanvas() {
  if (!ED.img) return null;
  const img = ED.img;
  /* Při otočení o 90°/270° se rozměry prohazují, jinak by se fotka na výšku vtěsnala do šířky a zmenšila. */
  const quarter = (Math.round(ED.rotate / 90) % 2) !== 0;
  const srcW = quarter ? img.naturalHeight : img.naturalWidth, srcH = quarter ? img.naturalWidth : img.naturalHeight;
  let dim = getExportDim(srcW, srcH);
  dim = getSafeCanvasDim(dim.w, dim.h);
  /* Narovnaná fotka se uloží oříznutá bez prázdných rohů (stejně jako ve Photoshopu). */
  const fullDim = dim, cs = inscribedScale();
  if (cs < 1) dim = { w: Math.max(1, Math.round(fullDim.w * cs)), h: Math.max(1, Math.round(fullDim.h * cs)) };
  const out = document.createElement('canvas');
  out.width = dim.w;
  out.height = dim.h;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  const f = ED.filters;
  let filterStr = `brightness(${100 + f.exposure}%) contrast(${100 + f.contrast}%) saturate(${100 + f.saturation}%)`;
  if (f.denoise > 0) filterStr += ` blur(${(f.denoise * 0.05 * (Math.max(dim.w, dim.h) / 900)).toFixed(3)}px)`;   // stejně poměrově jako v náhledu
  /* Pořadí je stejné jako v náhledu: nejdřív tón (úrovně, stíny, světla), potom jas/kontrast/sytost, teplota, živost, doostření. */
  ctx.save();
  ctx.translate(dim.w / 2, dim.h / 2);
  ctx.rotate((ED.rotate + ED.straighten) * Math.PI / 180);
  const drawScale = Math.min(fullDim.w / srcW, fullDim.h / srcH);
  ctx.drawImage(img, -img.naturalWidth * drawScale / 2, -img.naturalHeight * drawScale / 2, img.naturalWidth * drawScale, img.naturalHeight * drawScale);
  ctx.restore();
  if (toneIsActive(f.shadows, f.highlights, f.blackPoint, f.whitePoint)) {
    applyToneLUT(ctx, dim.w, dim.h, f.shadows, f.highlights, f.blackPoint, f.whitePoint);
  }
  if (f.vibrance) applyVibrance(ctx, dim.w, dim.h, f.vibrance);
  if (f.exposure || f.contrast || f.saturation || f.denoise > 0) {
    if (typeof ctx.filter === 'string') {
      const tmp = document.createElement('canvas'); tmp.width = dim.w; tmp.height = dim.h;
      tmp.getContext('2d').drawImage(out, 0, 0);
      ctx.clearRect(0, 0, dim.w, dim.h);
      ctx.filter = filterStr;
      ctx.drawImage(tmp, 0, 0);
      ctx.filter = 'none';
    } else {
      /* Safari (iPad) neumí ctx.filter – jas, kontrast a sytost se spočítají ručně, ať se úpravy při uložení neztratí. */
      applyBasicFilters(ctx, dim.w, dim.h, f.exposure, f.contrast, f.saturation);
    }
  }
  if (f.temp) applyTemperature(ctx, dim.w, dim.h, f.temp);
  if (f.sharpen > 0) {
    applySharpen(ctx, dim.w, dim.h, f.sharpen);
  }
  if (f.vignette > 0) {
    /* Stejná geometrie jako v náhledu (CSS: kruh od středu, 30 % → 90 % vzdálenosti k rohu). */
    const R = Math.hypot(dim.w, dim.h) / 2;
    const grad = ctx.createRadialGradient(dim.w / 2, dim.h / 2, R * 0.3, dim.w / 2, dim.h / 2, R * 0.9);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${f.vignette / 100})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, dim.w, dim.h);
  }
  return out;
}

async function saveEditor(mode) {
  if (!ED.img) return;
  /* Ořezový rámeček je nastavený, ale „Použít ořez“ se nekliklo → použij ho teď, ať se ořez při uložení neztratí. */
  if (ED.crop !== 'free' && ED.cropRect) {
    const okCrop = await applyCrop();
    if (!okCrop) { showToast('Ořez se nepodařilo použít — fotka se neuložila.', 'error'); return; }
  }
  const out = await renderEditorCanvas();
  if (!out) return;
  /* Ukládá se JPEG (ne PNG): PNG v plném rozlišení má desítky MB a na řadě telefonů se ve fotogalerii a v článcích nenačte. */
  const q = Math.max(0.88, Math.min(0.97, (typeof getUploadSettings === 'function' ? getUploadSettings().quality : 0.9) || 0.9));
  const blob = await new Promise(r => out.toBlob(r, 'image/jpeg', q));
  if (!blob) { showToast('Fotku se nepodařilo převést na JPEG.', 'error'); return; }

  // Náhled se kreslí ze STEJNÉHO už upraveného plátna (out) — má tedy
  // všechny filtry/ořez už hotové, ne jen zmenšeninu originálu před
  // úpravami. JPEG místo PNG, ať je soubor pro dlaždici co nejmenší.
  let thumbBlob = null;
  try {
    const thumbMax = 320;
    const thumbScale = Math.min(1, thumbMax / Math.max(out.width, out.height));
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = Math.max(1, Math.round(out.width * thumbScale));
    thumbCanvas.height = Math.max(1, Math.round(out.height * thumbScale));
    thumbCanvas.getContext('2d').drawImage(out, 0, 0, thumbCanvas.width, thumbCanvas.height);
    thumbBlob = await new Promise(r => thumbCanvas.toBlob(r, 'image/jpeg', 0.72));
  } catch (thumbErr) {
    console.warn('Náhled se nepodařilo vygenerovat, uloží se jen plná fotka:', thumbErr);
  }

  const fd = new FormData();
  fd.append('file', blob, ((ED.photo.name || 'edited').replace(/\.[^.]+$/, '')) + '.jpg');
  fd.append('galleryId', 'main');
  fd.append('oldKey', ED.photo.key);
  fd.append('mode', mode);
  if (thumbBlob) fd.append('thumb', thumbBlob, 'thumb.jpg');
  const ED_savedPhoto = ED.photo;
  try {
    await uploadWithRetry(fd, 3);
  } catch (e) {
    showToast('Nepodařilo se uložit fotku po 3 pokusech: ' + e.message, 'error');
    return;
  }
  closeEditor();
  /* Adresa přepsané fotky je stejná → prohlížeč by dál ukazoval starou verzi z cache. Vynutíme stažení nové (plná i náhled). */
  if (mode === 'replace' && ED_savedPhoto) {
    const u = ED_savedPhoto.url, tu = typeof deriveThumbUrl === 'function' ? deriveThumbUrl(u) : u;
    await Promise.all([u, tu].filter((x, i, a) => x && a.indexOf(x) === i).map(x => fetch(x, { cache: 'reload' }).then(r => r.blob()).catch(() => {})));
  }
  await loadGallery();
  try { if (typeof loadStats === 'function') loadStats(); } catch (e) {}
  try { if (typeof renderGallery === 'function') renderGallery(); } catch (e) {}
  showToast(mode === 'replace' ? 'Originál přepsán upravenou fotkou — původní je zálohovaný 3 dny (v galerii ↩️)' : 'Fotka uložena jako nová', 'success');
}

/* =========================================================
   ADAPTÉR PRO OFFLINE APLIKACI (vše pod tímto řádkem je nové)
   Komunikace s rodičovskou stránkou přes postMessage:
     rodič → editor: {type:'of-open', blob, name, quality, presets:[{id,name,filters}]}
     editor → rodič: {type:'of-loaded'} (připraven), {type:'of-saved', mode:'new'|'replace', blob}, {type:'of-closed'}
   ========================================================= */
(function () {
  var OFF = { quality: 0.9 };
  window.showToast = function (m) { var t = document.getElementById('ofToast'); if (!t) return; t.textContent = m; t.style.display = 'block'; clearTimeout(t._h); t._h = setTimeout(function () { t.style.display = 'none'; }, 3200); };
  window.getUploadSettings = function () { return { quality: OFF.quality }; };
  var origClose = window.closeEditor;
  window.closeEditor = function () { origClose(); try { parent.postMessage({ type: 'of-closed' }, '*'); } catch (e) {} };
  window.saveEditor = async function (mode) {
    if (!ED.img) return;
    if (ED.crop !== 'free' && ED.cropRect) {
      var okCrop = await applyCrop();
      if (!okCrop) { showToast('Ořez se nepodařilo použít — fotka se neuložila.'); return; }
    }
    var out = await renderEditorCanvas(); if (!out) return;
    var q = Math.max(0.88, Math.min(0.97, OFF.quality || 0.9));
    var blob = await new Promise(function (r) { out.toBlob(r, 'image/jpeg', q); });
    if (!blob) { showToast('Fotku se nepodařilo převést na JPEG.'); return; }
    parent.postMessage({ type: 'of-saved', mode: mode, blob: blob }, '*');
    var m = $('editorModal'); if (m) m.classList.add('hidden');
    origClose();
  };
  window.addEventListener('message', async function (ev) {
    var d = ev.data || {}; if (d.type !== 'of-open' || !d.blob) return;
    OFF.quality = d.quality || 0.9;
    Object.keys(FILTER_PRESETS).forEach(function (k) { if (k.indexOf('u_') === 0) { delete FILTER_PRESETS[k]; delete PRESET_LABELS[k]; } });
    (d.presets || []).forEach(function (p) { if (!p || !p.id) return; FILTER_PRESETS['u_' + p.id] = Object.assign({}, FILTER_PRESETS.none, p.filters); PRESET_LABELS['u_' + p.id] = '⭐ ' + p.name; });
    G.photos = [{ id: 'ofx', url: URL.createObjectURL(d.blob), name: d.name || 'foto', key: 'ofx' }];
    await openEditor('ofx');
  });
  try { parent.postMessage({ type: 'of-loaded' }, '*'); } catch (e) {}
})();
