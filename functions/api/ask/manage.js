// POST /api/ask/manage (správce) {action:'answer', id, answer, publish} | {action:'delete', id}
import { requireAdmin, json } from '../_auth-utils.js';
import { KEY } from './create.js';
export async function onRequestPost({ request, env }) {
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  const b = await request.json().catch(() => ({}));
  const cur = (await env.ARTICLES.get(KEY, { type: 'json' })) || [];
  let list = Array.isArray(cur) ? cur : [];
  if (b.action === 'delete') list = list.filter(x => x.id !== b.id);
  else if (b.action === 'answer') {
    const x = list.find(y => y.id === b.id); if (!x) return json({ error: 'Nenalezeno' }, 404);
    x.a = String(b.answer || '').replace(/[<>]/g, '').trim().slice(0, 3000);
    x.published = !!b.publish && !!x.a;
    if (x.a && !x.answered) x.answered = Date.now();
  } else return json({ error: 'Neznámá akce' }, 400);
  await env.ARTICLES.put(KEY, JSON.stringify(list));
  return Response.json({ ok: true, list });
}
