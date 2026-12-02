export async function onRequestGet(context) {
  const { env, request } = context;
  const { searchParams } = new URL(request.url);
  const key = searchParams.get('key');
  if (!key) return new Response('Chybí key', { status: 400 });
  const object = await env.PHOTOS_R2.get(key);
  if (!object) return new Response('Nenalezeno', { status: 404 });
  const headers = new Headers();
  headers.set('Content-Type', object.httpMetadata?.contentType || 'image/jpeg');
  // Adresa fotky zůstává při „Přepsat originál“ stejná, proto jen hodina (dřív rok — přepsaná fotka se pak nikde neprojevila).
  // ETag zařídí, že po hodině se stáhne jen když se fotka opravdu změnila.
  headers.set('Cache-Control', 'public, max-age=3600');
  if (object.httpEtag) {
    headers.set('ETag', object.httpEtag);
    if (request.headers.get('If-None-Match') === object.httpEtag) return new Response(null, { status: 304, headers });
  }
  return new Response(object.body, { headers });
}
