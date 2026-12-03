// Záloha originálu fotky při „Přepsat originál“ — drží se 3 dny, pak se smaže (lazy úklid při výpisu záloh).
// Ukládá se vedle zrcadla do QUOTES_R2 (když není, do PHOTOS_R2 pod předponou photo-backup/, kterou výpis galerie nevidí).
export const BACKUP_DAYS = 3;
const P = 'photo-backup/';
export function backupBucket(env) { return env.QUOTES_R2 || env.PHOTOS_R2; }

export async function backupBeforeReplace(env, key) {
  const b = backupBucket(env), now = new Date().toISOString();
  const existing = await b.get(P + key);
  if (existing) {
    // První originál se nepřepisuje (kdyby se upravovalo opakovaně, vrátíš se k původní fotce). Jen se prodlouží platnost.
    await b.put(P + key, await existing.arrayBuffer(), { httpMetadata: existing.httpMetadata, customMetadata: { at: now } });
    return true;
  }
  const cur = await env.PHOTOS_R2.get(key);
  if (!cur) return false;     // nová fotka bez originálu, není co zálohovat
  await b.put(P + key, await cur.arrayBuffer(), { httpMetadata: cur.httpMetadata, customMetadata: { at: now } });
  const th = await env.PHOTOS_R2.get('thumbs/' + key);
  if (th) await b.put(P + 'thumbs/' + key, await th.arrayBuffer(), { httpMetadata: th.httpMetadata, customMetadata: { at: now } });
  return true;
}

export async function listBackups(env) {
  const b = backupBucket(env), out = [], expired = [], limit = Date.now() - BACKUP_DAYS * 86400000;
  let cursor;
  do {
    const r = await b.list({ prefix: P, cursor, include: ['customMetadata'] });
    for (const o of r.objects || []) {
      const at = Date.parse(o.customMetadata?.at || '') || new Date(o.uploaded).getTime();
      if (at < limit) { expired.push(o.key); continue; }
      if (o.key.startsWith(P + 'thumbs/')) continue;
      out.push({ key: o.key.slice(P.length), size: o.size, at: new Date(at).toISOString(), expiresAt: new Date(at + BACKUP_DAYS * 86400000).toISOString() });
    }
    cursor = r.truncated ? r.cursor : null;
  } while (cursor);
  if (expired.length) { for (let i = 0; i < expired.length; i += 100) await b.delete(expired.slice(i, i + 100)); }
  return out;
}
