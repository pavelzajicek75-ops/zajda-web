// POST /api/trip/append (správce) — „Deník dne“: přidá záznam (čas, místo, počasí, text, fotky) do článku dne.
// Pro daný výlet a datum je jeden článek. Chybí-li, vytvoří se (koncept, nebo rovnou zveřejněný); jinak se do něj záznam připíše.
// Nic nového se nevymýšlí: používá stávající articles/create a articles/update, takže vše ostatní (historie verzí, mapa, cache) funguje jako dřív.
// Každý záznam s polohou se přidá i do `stops` článku → mapa z denních zastávek nakreslí trasu dne.
import { requireAdmin, json } from '../_auth-utils.js';
import { onRequestPost as createArticle } from '../articles/create.js';
import { onRequestPut as updateArticle } from '../articles/update.js';

const MARK = '<!--daylog-end-->';
const esc = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const WX = c => c === 0 ? '☀️' : c <= 2 ? '🌤️' : c === 3 ? '☁️' : c <= 48 ? '🌫️' : c <= 57 ? '🌦️' : c <= 67 ? '🌧️' : c <= 77 ? '❄️' : c <= 82 ? '🌦️' : c <= 86 ? '🌨️' : '⛈️';

async function weather(lat, lng) {
  try {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 3000);
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code&timezone=auto`, { signal: c.signal });
    clearTimeout(t);
    const j = await r.json();
    const cur = j && j.current;
    if (cur && Number.isFinite(cur.temperature_2m)) return `${WX(cur.weather_code)} ${Math.round(cur.temperature_2m)} °C`;
  } catch (e) { /* počasí je bonus */ }
  return '';
}

function entryHtml(b, wx) {
  const photos = (Array.isArray(b.photos) ? b.photos : []).filter(u => /^(https?:)?\/\//.test(u) || String(u).startsWith('/')).slice(0, 12);
  const head = (b.place ? '📍 ' + esc(b.place) : '') + (wx ? ' <span class="dl-wx">' + esc(wx) + '</span>' : '');
  return '<div class="dl-entry"><div class="dl-time">' + esc(b.time || '') + '</div><div class="dl-body">' +
    (head ? '<div class="dl-place">' + head + '</div>' : '') +
    (b.note ? '<p>' + esc(b.note).replace(/\n/g, '<br>') + '</p>' : '') +
    photos.map(u => '<p><img src="' + esc(u) + '" alt=""></p>').join('') + '</div></div>';
}

function sub(request, method, body) {
  const h = new Headers(request.headers); h.set('Content-Type', 'application/json');
  return new Request(request.url, { method, headers: h, body: JSON.stringify(body) });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  const b = await request.json().catch(() => ({}));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : new Date().toISOString().slice(0, 10);
  const subId = String(b.subsectionId || '').slice(0, 80);
  const key = 'daylog:' + (subId || '-') + ':' + date;
  const lat = Number(b.lat), lng = Number(b.lng), hasPos = b.lat != null && b.lng != null && Number.isFinite(lat) && Number.isFinite(lng);
  const wx = hasPos ? await weather(lat, lng) : '';
  if (b.publishOnly) {
    const pid = await env.ARTICLES.get(key);
    if (!pid) return json({ error: 'Dnešní článek zatím neexistuje' }, 404);
    const r = await updateArticle({ request: sub(request, 'PUT', { id: pid, published: true }), env });
    if (!r.ok) { const e = await r.json().catch(() => ({})); return json({ error: e.error || 'Zveřejnění selhalo' }, r.status); }
    return json({ ok: true, published: true, articleId: pid });
  }
  const entry = entryHtml(b, wx);
  if (!b.note && !(b.photos && b.photos.length) && !b.place) return json({ error: 'Prázdný záznam' }, 400);
  const stop = hasPos ? { place: String(b.place || '').slice(0, 80), note: String(b.note || '').slice(0, 100), lat, lng } : null;

  let id = await env.ARTICLES.get(key);
  let article = id ? await env.ARTICLES.get('article:' + id, { type: 'json' }) : null;

  if (!article) {
    const dd = date.split('-');
    const content = '<p></p><div class="day-log">' + entry + MARK + '</div>';
    const res = await createArticle({ request: sub(request, 'POST', {
      title: String(b.title || '').trim() || 'Výlet ' + (+dd[2]) + '. ' + (+dd[1]) + '. ' + dd[0],
      content, published: !!b.publish, sectionId: b.sectionId || '', subsectionId: subId, date,
      place: b.place || '', lat: hasPos ? lat : null, lng: hasPos ? lng : null, stops: stop ? [stop] : []
    }), env });
    const created = await res.json().catch(() => ({}));
    if (!res.ok || !created.id) return json({ error: created.error || 'Vytvoření článku selhalo' }, res.status || 500);
    await env.ARTICLES.put(key, created.id);
    return json({ ok: true, created: true, articleId: created.id, entries: 1 });
  }

  const html = String(article.content || '');
  const content = html.includes(MARK) ? html.replace(MARK, entry + MARK)
    : html + '<div class="day-log">' + entry + MARK + '</div>';
  const stops = (Array.isArray(article.stops) ? article.stops.slice() : []);
  // zastávky jen když má článek už pozici (jinak by první bod chyběl a trasa by se začínala od druhého)
  if (stop) { if (!stops.length && Number.isFinite(article.lat) && Number.isFinite(article.lng)) stops.push({ place: article.place || '', note: '', lat: article.lat, lng: article.lng }); stops.push(stop); }
  const res = await updateArticle({ request: sub(request, 'PUT', { id: article.id, content, stops: stops.slice(-40), ...(b.publish ? { published: true } : {}) }), env });
  if (!res.ok) { const e = await res.json().catch(() => ({})); return json({ error: e.error || 'Uložení selhalo' }, res.status); }
  const n = (content.match(/class="dl-entry"/g) || []).length;
  return json({ ok: true, created: false, articleId: article.id, entries: n });
}
