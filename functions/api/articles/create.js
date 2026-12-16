import { requireAdmin, json } from '../_auth-utils.js';
import { cleanMapNotes } from '../_map-notes.js';
import { cleanMusic, cleanSeries } from '../_music.js';
import { normTags } from './_tags.js';
import { purgeEdge } from '../_edge-cache.js';
import { newShareToken } from './_publish.js';
import { invalidateIndex } from '../_kv-index.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  const body = await request.json();
  const id = crypto.randomUUID();

  // ★ ZMĚNA: přidána volitelná pole lat/lng (souřadnice místa) vedle
  // stávajícího textového "place". Obě jsou nepovinná — pokud je
  // frontend/editor nepošle, zůstanou null a článek se na mapě
  // jednoduše neobjeví (mapa bude filtrovat jen články, co lat/lng mají).
  // Explicitní Number(...) + kontrola isFinite, ať se do KV nikdy
  // neuloží nesmyslná hodnota (např. prázdný string nebo text omylem
  // poslaný z formuláře).
  const lat = Number(body.lat);
  const lng = Number(body.lng);

  // ★ ZMĚNA: volitelná "cesta" — víc zastávek v jednom článku (např.
  // "dnes jsme projeli Vídeň → Bratislavu → Budapešť"). Když má článek
  // 2+ platných zastávek, mapa ho kreslí jako úsek/čáru místo jednoho
  // bodu. Každá zastávka se čistí zvlášť, ať jeden špatný záznam
  // nezahodí celé pole.
  const stops = Array.isArray(body.stops)
    ? body.stops
        .map(s => ({
          place: (s && s.place) || '',
          note: String((s && s.note) || '').trim().slice(0, 200),
          lat: Number(s && s.lat),
          lng: Number(s && s.lng)
        }))
        .filter(s => Number.isFinite(s.lat) && Number.isFinite(s.lng))
    : [];

  const article = {
    id,
    title: body.title || '',
    content: body.content || '',
    sectionId: body.sectionId || '',
    subsectionId: body.subsectionId || '',
    date: body.date || '',
    place: body.place || '',
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
    stops: stops.length >= 2 ? stops : [],
    // 📷 zastávka, kam patří fotky z výletu (index v poli stops); jinak se odhadne
    photoStop: (stops.length >= 2 && Number.isInteger(body.photoStop) && body.photoStop >= 0 && body.photoStop < stops.length) ? body.photoStop : null,
    mapNotes: cleanMapNotes(body.mapNotes),
    placeNote: String(body.placeNote || '').trim().slice(0, 200),
    tags: normTags(body.tags),
    excerpt: body.excerpt || '',
    takeaway: String(body.takeaway || '').slice(0, 220),
    music: cleanMusic(body.music),
    series: cleanSeries(body.series),
    coverUrl: body.coverUrl || '',
    slug: body.slug || '',
    // koncept = published:false; s publishAt se po daném čase zveřejní sám
    published: body.published !== false,
    publishAt: body.published === false && body.publishAt ? String(body.publishAt) : '',
    // soukromý článek: mimo veřejný výpis, otevře se jen odkazem s tokenem
    unlisted: body.unlisted === true,
    shareToken: body.unlisted === true ? newShareToken() : '',
    created: Date.now()
  };
  await env.ARTICLES.put(`article:${id}`, JSON.stringify(article));
  await invalidateIndex(env.ARTICLES, 'article:');
  await purgeEdge(request, ['/api/articles/list']);
  return Response.json(article);
}
