// POST /api/letters/save (správce) {id?, title, text, unlockAt:'YYYY-MM-DD'} — nový / upravený dopis.
import { requireAdmin, json } from '../_auth-utils.js';
import { KEY } from './list.js';

export async function onRequestPost({ request, env }) {
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  let b; try { b = await request.json(); } catch { return json({ error: 'Neplatný požadavek' }, 400); }
  const text = String(b.text || '').replace(/\r\n/g, '\n').trim().slice(0, 8000);
  const title = String(b.title || '').replace(/[<>]/g, '').trim().slice(0, 80);
  const unlockAt = String(b.unlockAt || '');
  if (text.length < 3) return json({ error: 'Napiš text dopisu.' }, 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(unlockAt) || isNaN(Date.parse(unlockAt + 'T00:00:00Z'))) return json({ error: 'Neplatné datum odemčení.' }, 400);
  const cur = (await env.ARTICLES.get(KEY, { type: 'json' })) || [];
  const list = Array.isArray(cur) ? cur : [];
  const i = b.id ? list.findIndex(l => l.id === b.id) : -1;
  if (i >= 0) { list[i] = { ...list[i], title, text, unlockAt }; }
  else {
    if (list.length >= 50) return json({ error: 'Maximum je 50 dopisů.' }, 400);
    list.push({ id: crypto.randomUUID(), title, text, unlockAt, written: new Date().toISOString().slice(0, 10) });
  }
  await env.ARTICLES.put(KEY, JSON.stringify(list));
  return Response.json({ ok: true, list });
}
