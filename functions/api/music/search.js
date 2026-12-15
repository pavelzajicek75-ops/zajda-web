// Vyhledávání písní pro článek přes YouTube Data API (zdarma, ~100 hledání/den).
// Potřebuje proměnnou prostředí YOUTUBE_API_KEY; bez ní vrací 501 a admin nabídne ruční vložení odkazu.
import { requireAdmin, json } from '../_auth-utils.js';

const ENT = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>' };
const dec = s => String(s || '').replace(/&(amp|quot|#39|lt|gt);/g, m => ENT[m]);

export async function onRequestGet({ request, env }) {
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  if (!env.YOUTUBE_API_KEY) return json({ error: 'no key' }, 501);
  const q = (new URL(request.url).searchParams.get('q') || '').trim().slice(0, 100);
  if (q.length < 2) return json({ items: [] });
  const u = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&videoCategoryId=10&maxResults=8&q=' + encodeURIComponent(q) + '&key=' + encodeURIComponent(env.YOUTUBE_API_KEY);
  let r;
  try { r = await fetch(u); } catch (e) { return json({ error: 'fetch failed' }, 502); }
  if (!r.ok) return json({ error: 'youtube ' + r.status }, 502);
  const d = await r.json();
  const items = (d.items || []).filter(i => i.id && i.id.videoId).map(i => ({
    id: i.id.videoId,
    title: dec(i.snippet && i.snippet.title),
    channel: dec(i.snippet && i.snippet.channelTitle),
    thumb: (i.snippet && i.snippet.thumbnails && (i.snippet.thumbnails.default || {}).url) || ''
  }));
  return Response.json({ items }, { headers: { 'Cache-Control': 'no-store' } });
}
