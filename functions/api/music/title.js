// GET /api/music/title?id=<YouTube ID> — název a interpret písničky z YouTube oEmbed (bez klíče).
// Veřejné (jen přeposílá veřejná data o videu), cachuje se na den; limit v paměti proti zneužití.
import { hit } from '../_ratelimit.js';

export async function onRequestGet({ request }) {
  const id = new URL(request.url).searchParams.get('id') || '';
  const J = (o, s = 200, cache = 'no-store') => Response.json(o, { status: s, headers: { 'Cache-Control': cache } });
  if (!/^[\w-]{11}$/.test(id)) return J({ error: 'Neplatné ID' }, 400);
  if (hit('mtitle', request, 40)) return J({ error: 'Moc požadavků' }, 429);
  let r;
  try { r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id)); }
  catch (e) { return J({ error: 'YouTube nedostupné' }, 502); }
  if (!r.ok) return J({ error: r.status === 401 || r.status === 403 ? 'Video nelze vložit na jiné weby' : 'Video nenalezeno' }, 404);
  const d = await r.json().catch(() => ({}));
  const clean = s => String(s || '').replace(/[<>]/g, '').trim().slice(0, 120);
  const title = clean(d.title);
  const channel = clean(d.author_name).replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim();
  // „Název — interpret“; když už je interpret v názvu (U2 – One), nepřidává se podruhé
  const label = title && channel && !title.toLowerCase().includes(channel.toLowerCase()) ? title + ' — ' + channel : title;
  return J({ title, channel, label }, 200, 'public, max-age=86400');
}
