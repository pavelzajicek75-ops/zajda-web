// Hudba k článku: { id: YouTube ID (11 znaků), title } nebo null.
export function cleanMusic(m) {
  if (!m || typeof m !== 'object') return null;
  const id = String(m.id || '').trim();
  if (!/^[\w-]{11}$/.test(id)) return null;
  return { id, mode: m.mode === 'audio' ? 'audio' : 'video', title: String(m.title || '').replace(/[<>]/g, '').trim().slice(0, 120) };
}
