/* photo-presets-admin.js — VLASTNÍ PŘEDVOLBY úprav fotek (⭐). Uloží se aktuální nastavení světla/barev/efektů pod názvem,
   objeví se mezi stylami v editoru i v nabídce dávkových úprav. Server: functions/api/photos/presets.js.
   Načíst PO dashboard-editor.js (používá FILTER_PRESETS, PRESET_LABELS, renderPresetSwatches). */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var user = [];
  function toast(m, t) { try { showToast(m, t || 'info'); } catch (e) { alert(m); } }
  function key(p) { return 'u_' + p.id; }

  function install() {
    Object.keys(FILTER_PRESETS).forEach(function (k) { if (k.indexOf('u_') === 0) { delete FILTER_PRESETS[k]; delete PRESET_LABELS[k]; } });
    user.forEach(function (p) {
      FILTER_PRESETS[key(p)] = Object.assign({}, FILTER_PRESETS.none, p.filters);
      PRESET_LABELS[key(p)] = '⭐ ' + p.name;
    });
    try { renderPresetSwatches(); } catch (e) {}
    ui();
  }
  async function load() {
    try { var r = await fetch('/api/photos/presets'); if (r.ok) { var a = await r.json(); user = Array.isArray(a) ? a : []; } } catch (e) {}
    install();
  }
  async function post(body) {
    var r = await fetch('/api/photos/presets', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || ('Server ' + r.status));
    return j;
  }
  window.saveUserPreset = async function () {
    if (!ED.img) return;
    var name = prompt('Název vlastní předvolby (uloží se aktuální světlo, barvy a efekty):', '');
    if (!name || !name.trim()) return;
    try { var j = await post({ action: 'save', name: name.trim(), filters: ED.filters }); user = j.list || user; install(); toast('⭐ Předvolba „' + name.trim() + '“ uložena. Najdeš ji mezi styly a v dávkových úpravách.', 'success'); }
    catch (e) { toast('Uložení se nepodařilo: ' + e.message, 'error'); }
  };
  window.deleteUserPreset = async function () {
    var k = ED.activePreset || '', p = user.filter(function (x) { return key(x) === k; })[0];
    if (!p) { toast('Nejdřív vyber svou ⭐ předvolbu.', 'info'); return; }
    if (!confirm('Smazat vlastní předvolbu „' + p.name + '“?')) return;
    try { var j = await post({ action: 'delete', id: p.id }); user = j.list || []; ED.activePreset = ''; install(); toast('Předvolba smazána.', 'info'); }
    catch (e) { toast('Smazání se nepodařilo: ' + e.message, 'error'); }
  };
  function ui() {
    var box = $('presetSwatches'); if (!box || $('userPresetRow')) return;
    var row = document.createElement('div'); row.className = 'tool-row'; row.id = 'userPresetRow';
    row.innerHTML = '<button class="btn btn-sm" onclick="saveUserPreset()" title="Uloží aktuální světlo, barvy a efekty jako vlastní styl">⭐ Uložit jako předvolbu</button><button class="btn btn-sm" onclick="deleteUserPreset()" title="Smaže vybranou vlastní ⭐ předvolbu">🗑️ Smazat vlastní</button>';
    box.parentNode.insertBefore(row, box.nextSibling);
  }
  var _oe = window.openEditor;
  if (typeof _oe === 'function') window.openEditor = async function () { var r = await _oe.apply(this, arguments); ui(); return r; };
  load();
  window.UserPresets = { reload: load };
})();
