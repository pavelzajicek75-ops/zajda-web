// PUT /api/timeline/update
import { requireAdmin, json } from '../_auth-utils.js';
import { cleanMusic } from '../_music.js';

export async function onRequestPut(context) {
  const { request, env } = context;
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  const body = await request.json();
  if (!body.id) return Response.json({ error: 'Chybí id' }, { status: 400 });
  const existing = await env.ARTICLES.get(`timeline:${body.id}`, { type: 'json' });
  if (!existing) return Response.json({ error: 'Nenalezeno' }, { status: 404 });
  const updated = { ...existing, ...body, id: existing.id, updated: Date.now() };
  if ('music' in body) updated.music = cleanMusic(body.music);
  await env.ARTICLES.put(`timeline:${body.id}`, JSON.stringify(updated));
  return Response.json(updated);
}
