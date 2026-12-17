// GET /api/music/title?id=<YouTube ID> (správce) — název písničky a kanál z YouTube oEmbed (bez klíče).
import { requireAdmin, json } from '../_auth-utils.js';

export async function onRequestGet({ request, env }) {
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^[\w-]{11}$/.test(id)) return json({ error: 'Neplatné ID' }, 400);
  let r;
  try { r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id)); }
  catch (e) { return json({ error: 'YouTube nedostupné' }, 502); }
  if (!r.ok) return json({ error: r.status === 401 || r.status === 403 ? 'Video nelze vložit na jiné weby' : 'Video nenalezeno' }, 404);
  const d = await r.json().catch(() => ({}));
  const clean = s => String(s || '').replace(/[<>]/g, '').trim().slice(0, 120);
  return Response.json({ title: clean(d.title), channel: clean(d.author_name) }, { headers: { 'Cache-Control': 'no-store' } });
}
