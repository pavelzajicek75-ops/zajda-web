// POST /api/admin/check-links (správce) {urls:[…max 12]} → {results:[{url,state:'ok'|'broken'|'unknown',code,note}]}
// YouTube se ověřuje přes oEmbed (smazané/soukromé video = 404/401), ostatní HEAD → GET. Jen http(s), ne místní adresy.
import { requireAdmin, json } from '../_auth-utils.js';

const BAD_HOST = /^(localhost|.*\.local|.*\.internal|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/i;

async function tf(url, opt) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 7000);
  try { return await fetch(url, { ...opt, signal: c.signal, redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ZajdaLinkCheck/1.0)' } }); }
  finally { clearTimeout(t); }
}

async function check(u) {
  let p; try { p = new URL(u); } catch (e) { return { url: u, state: 'broken', note: 'Neplatný odkaz' }; }
  if (!/^https?:$/.test(p.protocol) || BAD_HOST.test(p.hostname)) return { url: u, state: 'unknown', note: 'Přeskočeno' };
  const yt = /(?:youtube\.com|youtube-nocookie\.com|youtu\.be)$/i.test(p.hostname.replace(/^www\./, ''));
  try {
    if (yt) {
      let id = p.hostname.includes('youtu.be') ? p.pathname.slice(1) : (p.searchParams.get('v') || (p.pathname.match(/\/(?:embed|shorts)\/([\w-]{11})/) || [])[1] || '');
      id = id.slice(0, 11);
      if (/^[\w-]{11}$/.test(id)) {
        const r = await tf('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
        if (r.ok) return { url: u, state: 'ok', code: 200 };
        return { url: u, state: 'broken', code: r.status, note: r.status === 401 || r.status === 403 ? 'Video je soukromé / nejde vložit' : 'Video už neexistuje' };
      }
    }
    let r = await tf(u, { method: 'HEAD' });
    if (r.status === 405 || r.status === 403 || r.status === 400 || r.status === 501) r = await tf(u, { method: 'GET' });
    if (r.ok) return { url: u, state: 'ok', code: r.status };
    if (r.status === 404 || r.status === 410) return { url: u, state: 'broken', code: r.status, note: 'Stránka nenalezena' };
    if (r.status >= 500) return { url: u, state: 'broken', code: r.status, note: 'Chyba serveru' };
    return { url: u, state: 'unknown', code: r.status, note: 'Server odpovídá ' + r.status + ' (možná blokuje roboty)' };
  } catch (e) {
    return { url: u, state: 'broken', note: e && e.name === 'AbortError' ? 'Nereaguje (čas vypršel)' : 'Web nedostupný' };
  }
}

export async function onRequestPost({ request, env }) {
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  const b = await request.json().catch(() => ({}));
  const urls = [...new Set((Array.isArray(b.urls) ? b.urls : []).map(x => String(x).slice(0, 600)))].slice(0, 12);
  const results = await Promise.all(urls.map(check));
  return json({ results });
}
