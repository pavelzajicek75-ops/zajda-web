// POST /api/ask/create — veřejná otázka „Zeptej se Zajdy“. Odpověď se zveřejní až po tvém schválení.
// Jeden klíč KV (meta:ask), max 150 položek; zapnuté jen když je v Nastavení webu zapnuté „Napiš mi“.
import { notifyAdmin } from '../push/_push.js';
import { loadSite, cleanText } from '../site/_shared.js';
import { hit } from '../_ratelimit.js';
export const KEY = 'meta:ask';
const json = (d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } });

export async function onRequestPost({ request, env, waitUntil }) {
  let b; try { b = await request.json(); } catch { return json({ error: 'Neplatný požadavek' }, 400); }
  if (b && b.website) return json({ ok: true });                       // past na roboty
  const site = await loadSite(env);
  if (!site.messagesEnabled) return json({ error: 'Otázky jsou zatím vypnuté.' }, 403);
  const name = cleanText(b && b.name, 40);
  const q = String((b && b.q) || '').replace(/<[^>]*>/g, '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F<>]/g, '').replace(/\r\n/g, '\n').trim().slice(0, 500);
  if (q.length < 5) return json({ error: 'Napiš otázku aspoň pár slovy.' }, 400);
  if ((q.match(/https?:\/\/|www\./gi) || []).length > 1) return json({ error: 'V otázce může být nejvýš jeden odkaz.' }, 400);
  if (hit('ask', request, 3)) return json({ error: 'Moc otázek za krátkou dobu — zkus to za chvíli.' }, 429);
  const cur = (await env.ARTICLES.get(KEY, { type: 'json' })) || [];
  const list = Array.isArray(cur) ? cur : [];
  if (list.length >= 150) return json({ error: 'Schránka je plná, zkus to prosím později.' }, 503);
  list.unshift({ id: crypto.randomUUID(), name, q, a: '', published: false, created: Date.now() });
  await env.ARTICLES.put(KEY, JSON.stringify(list));
  const job = notifyAdmin(env, 'ask', new URL(request.url).origin);
  if (typeof waitUntil === 'function') waitUntil(job); else await job;
  return json({ ok: true });
}
