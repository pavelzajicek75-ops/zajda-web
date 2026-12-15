// GET /api/letters/list — „Dopisy budoucímu já“.
// Veřejně: otevřené dopisy (už odemčené) s textem; zamčené jen jako zapečetěná obálka (datum odemčení, BEZ titulku a textu).
// ?admin=1 (správce): všechno včetně zamčeného textu. Uloženo v JEDNOM klíči KV meta:letters.
import { requireAdmin, json } from '../_auth-utils.js';
export const KEY = 'meta:letters';
export const unlockMs = d => Date.parse(String(d || '') + 'T00:00:00Z');

export async function onRequestGet({ request, env }) {
  const all = (await env.ARTICLES.get(KEY, { type: 'json' })) || [];
  const list = Array.isArray(all) ? all : [];
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (new URL(request.url).searchParams.get('admin') === '1') {
    if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
    return new Response(JSON.stringify(list), { headers });
  }
  const now = Date.now();
  const out = list.map(l => unlockMs(l.unlockAt) <= now
    ? { id: l.id, open: true, title: l.title, text: l.text, written: l.written, unlockAt: l.unlockAt }
    : { id: l.id, open: false, written: l.written, unlockAt: l.unlockAt })
    .sort((a, b) => String(a.unlockAt).localeCompare(String(b.unlockAt)));
  return new Response(JSON.stringify(out), { headers });
}
