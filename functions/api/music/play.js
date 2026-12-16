// POST /api/music/play {id, title?} — veřejné, anonymní počítadlo „přehráno“ pro písničku (YouTube ID).
// Do KV zapisuje jen počet + poslední čas; žádné IP ani osobní údaje. Chráněno limitem v paměti.
import { hit } from '../_ratelimit.js';
export const KEY = 'meta:music-stats';

export async function onRequestPost({ request, env }) {
  let b; try { b = await request.json(); } catch { return new Response(null, { status: 204 }); }
  const id = String(b.id || '');
  if (!/^[\w-]{11}$/.test(id)) return new Response(null, { status: 204 });
  if (hit('mplay', request, 30)) return new Response(null, { status: 204 });
  if (hit('mplay:' + id, request, 1, 10 * 60 * 1000)) return new Response(null, { status: 204 });
  const cur = (await env.ARTICLES.get(KEY, { type: 'json' })) || {};
  const o = cur && typeof cur === 'object' ? cur : {};
  const keys = Object.keys(o);
  if (!o[id] && keys.length >= 300) return new Response(null, { status: 204 });
  const title = String(b.title || '').replace(/[<>]/g, '').trim().slice(0, 120);
  o[id] = { n: ((o[id] && o[id].n) || 0) + 1, last: Date.now(), t: title || (o[id] && o[id].t) || '' };
  await env.ARTICLES.put(KEY, JSON.stringify(o));
  return new Response(null, { status: 204 });
}
