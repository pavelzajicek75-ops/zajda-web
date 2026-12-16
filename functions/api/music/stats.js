// GET /api/music/stats (správce) — počty přehrání písniček, od nejhranějších.
import { requireAdmin, json } from '../_auth-utils.js';
import { KEY } from './play.js';
export async function onRequestGet({ request, env }) {
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  const o = (await env.ARTICLES.get(KEY, { type: 'json' })) || {};
  const items = Object.keys(o).map(id => ({ id, n: o[id].n || 0, last: o[id].last || 0, t: o[id].t || '' })).sort((a, b) => b.n - a.n);
  return Response.json({ items }, { headers: { 'Cache-Control': 'no-store' } });
}
