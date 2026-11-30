// POST /api/stats/collect — veřejné, anonymní: jedno hlášení za zobrazení stránky (posílá public/rum.js).
//   { page:'home'|'article'|'other', dev:'m'|'d', a:'<id článku>', depth:0-100, v:{LCP:ms, CLS:x, INP:ms} }
// GET — jen admin: souhrn pro panel „Rychlost a čtení“.
// Vše je v JEDNOM klíči KV (meta:rum) → zápis stojí jednu operaci. Ochrany: max DAILY zápisů denně celkem,
// limit v paměti na IP, žádná osobní data (jen čísla).
import { requireAdmin } from '../_auth-utils.js';
import { hit } from '../_ratelimit.js';

const KEY = 'meta:rum';
const DAILY = 120;
const LIM = { LCP: [2500, 4000], CLS: [0.1, 0.25], INP: [200, 500] };
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const num = (v, max) => { v = Number(v); return Number.isFinite(v) && v >= 0 ? Math.min(v, max) : null; };

export async function onRequestGet({ request, env }) {
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  return json((await env.ARTICLES.get(KEY, { type: 'json' })) || {});
}

export async function onRequestPost({ request, env }) {
  if (hit('rum', request, 6)) return json({ ok: true });   // tiše zahodit
  let b; try { b = await request.json(); } catch { return json({ error: 'bad' }, 400); }
  const page = ['home', 'article'].includes(b.page) ? b.page : 'other';
  const dev = b.dev === 'm' ? 'm' : 'd';
  const month = new Date().toISOString().slice(0, 7), day = new Date().toISOString().slice(0, 10);
  let d = (await env.ARTICLES.get(KEY, { type: 'json' })) || {};
  if (d.day !== day) { d.day = day; d.writes = 0; }
  if ((d.writes || 0) >= DAILY) return json({ ok: true, capped: true });
  d.writes = (d.writes || 0) + 1;
  if (d.month !== month) { d.month = month; d.vitals = {}; d.reads = {}; }
  d.vitals = d.vitals || {}; d.reads = d.reads || {};
  const v = b.v || {}, slot = d.vitals[page + '|' + dev] = d.vitals[page + '|' + dev] || { views: 0 };
  slot.views++;
  for (const name of Object.keys(LIM)) {
    const x = num(v[name], name === 'CLS' ? 10 : 60000); if (x === null) continue;
    const m = slot[name] = slot[name] || { g: 0, n: 0, p: 0, s: 0 };
    if (x <= LIM[name][0]) m.g++; else if (x <= LIM[name][1]) m.n++; else m.p++;
    m.s += x;
  }
  const a = String(b.a || '').replace(/[^\w-]/g, '').slice(0, 60), depth = num(b.depth, 100);
  if (page === 'article' && a && depth !== null) {
    const r = d.reads[a] = d.reads[a] || { v: 0, d50: 0, d90: 0 };
    r.v++; if (depth >= 50) r.d50++; if (depth >= 90) r.d90++;
    const ids = Object.keys(d.reads); if (ids.length > 300) { ids.sort((x, y) => d.reads[x].v - d.reads[y].v); delete d.reads[ids[0]]; }
  }
  await env.ARTICLES.put(KEY, JSON.stringify(d));
  return json({ ok: true });
}
