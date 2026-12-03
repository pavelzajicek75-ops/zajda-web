// Vlastní předvolby úprav fotek („⭐ Chorvatsko léto“…) — sdílené mezi telefonem a počítačem.
//   GET                                   → [{id,name,filters}]
//   POST {action:'save', name, filters}   → uloží novou (max 30)
//   POST {action:'delete', id}
// Jeden KV klíč meta:photo-presets (zápisy jsou vzácné: jen při ukládání/mazání předvolby).
import { requireAdmin, json } from '../_auth-utils.js';

const KEY = 'meta:photo-presets';
const NUM = ['exposure', 'contrast', 'saturation', 'vibrance', 'shadows', 'highlights', 'blackPoint', 'whitePoint', 'temp', 'vignette', 'sharpen', 'denoise'];

function cleanFilters(f) {
  const out = {};
  for (const k of NUM) { const v = Number(f && f[k]); out[k] = Number.isFinite(v) ? Math.max(-255, Math.min(255, Math.round(v))) : (k === 'whitePoint' ? 255 : 0); }
  return out;
}

export async function onRequestGet({ request, env }) {
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  const list = (await env.ARTICLES.get(KEY, 'json')) || [];
  return Response.json(list, { headers: { 'Cache-Control': 'no-store' } });
}

export async function onRequestPost({ request, env }) {
  if (!(await requireAdmin(request, env))) return json({ error: 'Unauthorized' }, 401);
  try {
    const b = await request.json();
    let list = (await env.ARTICLES.get(KEY, 'json')) || [];
    if (b.action === 'delete') {
      list = list.filter(p => p.id !== b.id);
    } else if (b.action === 'save') {
      const name = String(b.name || '').trim().slice(0, 40);
      if (!name) return json({ error: 'Chybí název předvolby' }, 400);
      if (list.length >= 30) return json({ error: 'Maximum je 30 vlastních předvoleb — nějakou smaž.' }, 400);
      list.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, filters: cleanFilters(b.filters) });
    } else return json({ error: 'Neznámá akce' }, 400);
    await env.ARTICLES.put(KEY, JSON.stringify(list));
    return Response.json({ ok: true, list });
  } catch (e) { return json({ error: e.message }, 500); }
}
