// „Písničky, které mě vystihují“ na stránce O Zajdovi — až 5 písniček, ke každé jedna věta.
// GET veřejně; POST (správce) uloží celý seznam. Uloženo v jednom klíči KV meta:about-songs.
import { requireAdmin, json } from '../_auth-utils.js';
const KEY = 'meta:about-songs';
const clean = (s, n) => String(s || '').replace(/[<>]/g, '').trim().slice(0, n);

export async function onRequestGet({ env }) {
  const items = (await env.ARTICLES.get(KEY, { type: 'json' })) || [];
  return Response.json({ items: Array.isArray(items) ? items : [] }, { headers: { 'Cache-Control': 'public, max-age=300' } });
}

export async function onRequestPost({ request, env }) {
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  let b; try { b = await request.json(); } catch { return json({ error: 'Neplatný požadavek' }, 400); }
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 5)
    .filter(x => x && /^[\w-]{11}$/.test(String(x.id || '')))
    .map(x => ({ id: String(x.id), t: clean(x.t, 120), note: clean(x.note, 240) }));
  await env.ARTICLES.put(KEY, JSON.stringify(items));
  return Response.json({ ok: true, items });
}
