// GET  /api/photos/backup            → seznam záloh originálů (a úklid prošlých)
// POST /api/photos/backup {action:'restore'|'discard', key}
import { requireAdmin, json } from '../_auth-utils.js';
import { backupBucket, listBackups } from '../_photo-backup.js';

export async function onRequestGet({ request, env }) {
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  try { return Response.json(await listBackups(env), { headers: { 'Cache-Control': 'no-store' } }); }
  catch (e) { return json({ error: e.message }, 500); }
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  try {
    const { action, key } = await request.json();
    if (!key || !/^gallery-[\w-]+\//.test(key)) return json({ error: 'Neplatný klíč' }, 400);
    const b = backupBucket(env), P = 'photo-backup/';
    const bak = await b.get(P + key);
    if (!bak) return json({ error: 'Záloha už neexistuje (platí 3 dny).' }, 404);
    if (action === 'restore') {
      const buf = await bak.arrayBuffer();
      await env.PHOTOS_R2.put(key, buf, { httpMetadata: bak.httpMetadata });
      const th = await b.get(P + 'thumbs/' + key);
      if (th) await env.PHOTOS_R2.put('thumbs/' + key, await th.arrayBuffer(), { httpMetadata: th.httpMetadata });
      if (env.QUOTES_R2) { try { await env.QUOTES_R2.put('photo-mirror/' + key, buf, { httpMetadata: bak.httpMetadata }); } catch (e) {} }
    } else if (action !== 'discard') return json({ error: 'Neznámá akce' }, 400);
    await b.delete([P + key, P + 'thumbs/' + key]);
    return Response.json({ ok: true });
  } catch (e) { return json({ error: e.message }, 500); }
}
