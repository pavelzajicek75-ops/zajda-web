// /api/trip/inbox (správce) — „Sběrná schránka dne“: přes den se sem sypou záznamy (čas, místo, počasí, text, fotky),
// večer se z nich sestaví cestopis (viz build.js). Klíč v KV: inbox:<výlet|->:<datum>.
//   GET    ?sub=&date=      → { items, articleId }        |  ?sub=&days=1 → { days:[{date,count}] }
//   POST   { sub, date, time, place, note, photos[], lat, lng }  → přidá záznam (počasí doplní server)
//   PUT    { sub, date, id, patch:{time,place,note,photos,x} }   | { sub, date, order:[id…] }
//   DELETE ?sub=&date=&id=
import { requireAdmin, json } from '../_auth-utils.js';

const WX = c => c === 0 ? '☀️' : c <= 2 ? '🌤️' : c === 3 ? '☁️' : c <= 48 ? '🌫️' : c <= 57 ? '🌦️' : c <= 67 ? '🌧️' : c <= 77 ? '❄️' : c <= 82 ? '🌦️' : c <= 86 ? '🌨️' : '⛈️';
const okDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const keyOf = (sub, date) => 'inbox:' + (String(sub || '').slice(0, 80) || '-') + ':' + date;
const okUrl = u => typeof u === 'string' && (/^https?:\/\//.test(u) || u.startsWith('/')) && u.length < 600;
const cut = (t, n) => String(t == null ? '' : t).slice(0, n);

async function weather(lat, lng) {
  try {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 3000);
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code&timezone=auto`, { signal: c.signal });
    clearTimeout(t);
    const cur = (await r.json()).current;
    if (cur && Number.isFinite(cur.temperature_2m)) return `${WX(cur.weather_code)} ${Math.round(cur.temperature_2m)} °C`;
  } catch (e) { /* počasí je bonus */ }
  return '';
}
const load = async (env, k) => (await env.ARTICLES.get(k, { type: 'json' })) || { items: [], articleId: '' };

export async function onRequest(context) {
  const { request, env } = context;
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  const m = request.method, url = new URL(request.url);

  if (m === 'GET') {
    const sub = url.searchParams.get('sub') || '';
    if (url.searchParams.get('days')) {
      const pre = 'inbox:' + (sub.slice(0, 80) || '-') + ':';
      const l = await env.ARTICLES.list({ prefix: pre, limit: 100 });
      const days = [];
      for (const k of l.keys) { const d = k.name.slice(pre.length); const v = await load(env, k.name); days.push({ date: d, count: v.items.length, articleId: v.articleId || '' }); }
      return json({ days: days.sort((a, b) => b.date.localeCompare(a.date)) });
    }
    const date = url.searchParams.get('date');
    if (!okDate(date)) return json({ error: 'Chybí datum' }, 400);
    return json(await load(env, keyOf(sub, date)));
  }

  if (m === 'DELETE') {
    const date = url.searchParams.get('date'); if (!okDate(date)) return json({ error: 'Chybí datum' }, 400);
    const k = keyOf(url.searchParams.get('sub'), date), v = await load(env, k), id = url.searchParams.get('id');
    v.items = v.items.filter(i => i.id !== id);
    await env.ARTICLES.put(k, JSON.stringify(v));
    return json({ ok: true, items: v.items });
  }

  const b = await request.json().catch(() => ({}));
  const date = okDate(b.date) ? b.date : new Date().toISOString().slice(0, 10);
  const k = keyOf(b.sub, date);
  const v = await load(env, k);

  if (m === 'POST') {
    const photos = (Array.isArray(b.photos) ? b.photos : []).filter(okUrl).slice(0, 12);
    const place = cut(b.place, 80).trim(), note = cut(b.note, 4000).trim();
    if (!place && !note && !photos.length) return json({ error: 'Prázdný záznam' }, 400);
    if (v.items.length >= 200) return json({ error: 'Schránka je plná (200 záznamů)' }, 400);
    const lat = Number(b.lat), lng = Number(b.lng), pos = b.lat != null && b.lng != null && Number.isFinite(lat) && Number.isFinite(lng);
    const item = { id: crypto.randomUUID().slice(0, 8), time: /^\d{2}:\d{2}$/.test(b.time || '') ? b.time : '', place, note, photos,
      lat: pos ? lat : null, lng: pos ? lng : null, wx: pos ? await weather(lat, lng) : '', x: false };
    v.items.push(item);
    v.items.sort((a, c) => (a.time || '99').localeCompare(c.time || '99'));   // stabilní: záznamy bez času zůstanou na konci
    await env.ARTICLES.put(k, JSON.stringify(v));
    return json({ ok: true, id: item.id, count: v.items.length });
  }

  if (m === 'PUT') {
    if (Array.isArray(b.order)) {
      const by = Object.fromEntries(v.items.map(i => [i.id, i]));
      const seen = new Set(), out = [];
      b.order.forEach(id => { if (by[id] && !seen.has(id)) { seen.add(id); out.push(by[id]); } });
      v.items.forEach(i => { if (!seen.has(i.id)) out.push(i); });
      v.items = out;
    } else {
      const it = v.items.find(i => i.id === b.id); if (!it) return json({ error: 'Záznam nenalezen' }, 404);
      const p = b.patch || {};
      if ('time' in p) it.time = /^\d{2}:\d{2}$/.test(p.time || '') ? p.time : '';
      if ('place' in p) it.place = cut(p.place, 80).trim();
      if ('note' in p) it.note = cut(p.note, 4000).trim();
      if ('photos' in p) it.photos = (Array.isArray(p.photos) ? p.photos : []).filter(okUrl).slice(0, 12);
      if ('x' in p) it.x = !!p.x;
    }
    await env.ARTICLES.put(k, JSON.stringify(v));
    return json({ ok: true, items: v.items });
  }
  return json({ error: 'Method not allowed' }, 405);
}
