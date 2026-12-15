// GET /api/ask/list — veřejně jen zodpovězené a schválené otázky; ?all=1 (správce) všechno.
import { requireAdmin, json } from '../_auth-utils.js';
import { KEY } from './create.js';
export async function onRequestGet({ request, env }) {
  const cur = (await env.ARTICLES.get(KEY, { type: 'json' })) || [];
  const list = Array.isArray(cur) ? cur : [];
  const h = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (new URL(request.url).searchParams.get('all') === '1') {
    if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
    return new Response(JSON.stringify(list), { headers: h });
  }
  const out = list.filter(x => x.published && x.a).map(x => ({ id: x.id, name: x.name, q: x.q, a: x.a, answered: x.answered || x.created }));
  return new Response(JSON.stringify(out), { headers: { ...h, 'Cache-Control': 'public, max-age=60' } });
}
