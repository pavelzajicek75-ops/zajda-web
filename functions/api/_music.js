// Hudba k článku: { id: YouTube ID (11 znaků), title } nebo null.
export function cleanMusic(m) {
  if (!m || typeof m !== 'object') return null;
  const id = String(m.id || '').trim();
  if (!/^[\w-]{11}$/.test(id)) return null;
  return { id, mode: m.mode === 'audio' ? 'audio' : 'video', title: String(m.title || '').replace(/[<>]/g, '').trim().slice(0, 120), note: String(m.note || '').replace(/[<>]/g, '').trim().slice(0, 200) };
}

// Série článků: { name, part } nebo null.
export function cleanSeries(x) {
  if (!x || typeof x !== 'object') return null;
  const name = String(x.name || '').replace(/[<>]/g, '').trim().slice(0, 80);
  const part = Math.max(1, Math.min(999, parseInt(x.part, 10) || 1));
  return name ? { name, part } : null;
}
