import { requireAdmin, json } from '../_auth-utils.js';
import { KEY } from './list.js';
export async function onRequestPost({ request, env }) {
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  const { id } = await request.json().catch(() => ({}));
  const cur = (await env.ARTICLES.get(KEY, { type: 'json' })) || [];
  const list = (Array.isArray(cur) ? cur : []).filter(l => l.id !== id);
  await env.ARTICLES.put(KEY, JSON.stringify(list));
  return Response.json({ ok: true, list });
}
