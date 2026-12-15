import { requireAdmin, json } from '../_auth-utils.js';

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  const body = await request.json();
  const key = `subsection:${body.id}`;
  const existing = await env.SUBSECTIONS.get(key);
  if (!existing) return Response.json({ error: 'Nenalezeno' }, { status: 404 });
  const data = JSON.parse(existing);
  if (body.name !== undefined) data.name = body.name;
  if (body.coverUrl !== undefined) data.coverUrl = body.coverUrl;
  if (body.description !== undefined) data.description = String(body.description).slice(0, 600);
  if (body.music !== undefined) {   // „Hudba z cesty“: [{t:'Píseň – interpret', u:'https://…'}] max 8
    data.music = (Array.isArray(body.music) ? body.music : []).slice(0, 8).map(m => ({
      t: String((m && m.t) || '').replace(/[<>]/g, '').trim().slice(0, 100),
      u: /^https:\/\/[^\s"'<>]{3,300}$/.test(String((m && m.u) || '')) ? String(m.u) : ''
    })).filter(m => m.t);
  }
  if (body.order !== undefined) data.order = body.order;
  if (body.sortOrder !== undefined) data.sortOrder = body.sortOrder;
  await env.SUBSECTIONS.put(key, JSON.stringify(data));
  return Response.json(data);
}
