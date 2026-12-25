// POST /api/trip/build (správce) — z dnešní sběrné schránky sestaví cestopis (koncept, nikdy rovnou veřejný).
// { sub, date, sectionId, style: 'vypraveni'|'foto'|'denik', title, rebuild? } → { ok, articleId }
// Používá stávající articles/create a articles/update, takže historie verzí, mapa a cache fungují jako u každého článku.
import { requireAdmin, json } from '../_auth-utils.js';
import { onRequestPost as createArticle } from '../articles/create.js';
import { onRequestPut as updateArticle } from '../articles/update.js';

const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const para = t => '<p>' + esc(t).replace(/\n/g, '<br>') + '</p>';
const img = u => '<p><img src="' + esc(u) + '" alt=""></p>';
const km = (a, b) => { const R = 6371, r = x => x * Math.PI / 180, dl = r(b.lat - a.lat), dg = r(b.lng - a.lng);
  const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dg / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
function sub(request, method, body) { const h = new Headers(request.headers); h.set('Content-Type', 'application/json'); return new Request(request.url, { method, headers: h, body: JSON.stringify(body) }); }

export function compose(items, style, dateStr) {
  const places = []; items.forEach(i => { if (i.place && places[places.length - 1] !== i.place) places.push(i.place); });
  const pos = items.filter(i => i.lat != null && i.lng != null);
  let dist = 0; for (let n = 1; n < pos.length; n++) dist += km(pos[n - 1], pos[n]);
  const wx = (items.find(i => i.wx) || {}).wx || '';
  const bits = [dateStr, places.length > 1 ? places.join(' → ') : places[0] || '', dist >= 1 ? '≈ ' + Math.round(dist) + ' km' : '', wx].filter(Boolean);
  let html = bits.length ? '<p><em>' + esc(bits.join(' · ')) + '</em></p>' : '';
  let last = '';
  if (style === 'denik') {
    html += '<div class="day-log">' + items.map(i => '<div class="dl-entry"><div class="dl-time">' + esc(i.time) + '</div><div class="dl-body">' +
      ((i.place || i.wx) ? '<div class="dl-place">' + (i.place ? '📍 ' + esc(i.place) : '') + (i.wx ? ' <span class="dl-wx">' + esc(i.wx) + '</span>' : '') + '</div>' : '') +
      (i.note ? para(i.note) : '') + i.photos.map(img).join('') + '</div></div>').join('') + '</div>';
  } else {
    items.forEach(i => {
      if (i.place && i.place !== last) { html += '<h2>' + esc(i.place) + '</h2>'; last = i.place; }
      if (style === 'foto') { html += i.photos.map(img).join('') + (i.note ? '<p><em>' + esc(i.note).replace(/\n/g, '<br>') + '</em></p>' : ''); }
      else { if (i.note) html += para(i.note); html += i.photos.map(img).join(''); }
    });
  }
  return html;
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  const b = await request.json().catch(() => ({}));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) return json({ error: 'Chybí datum' }, 400);
  const subId = String(b.sub || '').slice(0, 80), key = 'inbox:' + (subId || '-') + ':' + b.date;
  const box = (await env.ARTICLES.get(key, { type: 'json' })) || { items: [] };
  const items = box.items.filter(i => !i.x);
  if (!items.length) return json({ error: 'Ve schránce nic není' }, 400);
  const style = ['vypraveni', 'foto', 'denik'].includes(b.style) ? b.style : 'vypraveni';
  const dd = b.date.split('-'), dateStr = (+dd[2]) + '. ' + (+dd[1]) + '. ' + dd[0];
  const content = compose(items, style, dateStr);
  const pos = items.filter(i => i.lat != null && i.lng != null);
  const stops = []; pos.forEach(i => { const s = { place: i.place || '', note: String(i.note || '').slice(0, 100), lat: i.lat, lng: i.lng }, p = stops[stops.length - 1];
    if (!p || p.place !== s.place || Math.abs(p.lat - s.lat) > 0.002 || Math.abs(p.lng - s.lng) > 0.002) stops.push(s); });
  const cover = (items.find(i => i.photos.length) || { photos: [''] }).photos[0];
  const fields = { content, stops: stops.slice(0, 40), coverUrl: cover, date: b.date, place: (items.find(i => i.place) || {}).place || '',
    lat: pos.length ? pos[0].lat : null, lng: pos.length ? pos[0].lng : null };

  if (b.rebuild && box.articleId && await env.ARTICLES.get('article:' + box.articleId)) {
    const r = await updateArticle({ request: sub(request, 'PUT', { id: box.articleId, ...fields }), env });
    if (!r.ok) { const e = await r.json().catch(() => ({})); return json({ error: e.error || 'Uložení selhalo' }, r.status); }
    return json({ ok: true, articleId: box.articleId, rebuilt: true });
  }
  const title = String(b.title || '').trim() || ('Výlet ' + dateStr);
  const res = await createArticle({ request: sub(request, 'POST', { title, published: false, sectionId: b.sectionId || '', subsectionId: subId, ...fields }), env });
  const art = await res.json().catch(() => ({}));
  if (!res.ok || !art.id) return json({ error: art.error || 'Vytvoření článku selhalo' }, res.status || 500);
  box.articleId = art.id; await env.ARTICLES.put(key, JSON.stringify(box));
  return json({ ok: true, articleId: art.id });
}
