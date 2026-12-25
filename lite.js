import { jsonCached, requireAdmin } from '../_auth-utils.js';
import { applySchedule, isListed } from './_publish.js';
import { edgeCached } from '../_edge-cache.js';
import { listIndexed } from '../_kv-index.js';

// GET /api/articles/lite — stručný výpis článků pro offline aplikaci „Tvořit offline“.
// Stejná pravidla viditelnosti jako /api/articles/list, ale BEZ textu článků
// (jen id, název, datum, místo, štítky, názvy zastávek) — stahování přes mobilní data
// tak místo megabajtů zabere desítky kilobajtů.
async function handleGet(context) {
  const { env, request } = context;
  const isAdmin = !!(await requireAdmin(request, env));
  const list = await listIndexed(env.ARTICLES, env.ARTICLES, 'article:');
  let articles = [];
  for (const key of list.keys) {
    const data = await env.ARTICLES.get(key.name, { type: 'json' });
    if (data) {
      if (!data.id) data.id = key.name.replace('article:', '');
      articles.push(applySchedule(data));
    }
  }
  if (!isAdmin) articles = articles.filter(isListed);
  articles.sort((a, b) => (b.created || 0) - (a.created || 0));
  const out = articles.slice(0, 400).map(a => ({
    id: a.id,
    title: a.title || '',
    date: a.date || '',
    place: a.place || '',
    tags: Array.isArray(a.tags) ? a.tags : [],
    published: a.published !== false,
    stops: Array.isArray(a.stops) ? a.stops.map(s => ({ place: (s && s.place) || '' })).filter(s => s.place) : []
  }));
  return jsonCached(out, request, 30);
}

export async function onRequestGet(context) {
  return edgeCached(context, 300, () => handleGet(context));
}
