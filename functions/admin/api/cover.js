async function checkAuth(request, env) {
  const token = request.headers.get('x-auth-token');
  if (!token) return false;
  const s = await env.bimil_cms.prepare('SELECT token FROM sessions WHERE token = ?').bind(token).first();
  return !!s;
}

// GET: 커버 override 목록 (또는 특정 slug)
export async function onRequestGet(context) {
  const { request, env } = context;
  if (!await checkAuth(request, env)) return Response.json({ error: '인증 필요' }, { status: 401 });
  const url = new URL(request.url);
  const slug = url.searchParams.get('slug');
  if (slug) {
    const row = await env.bimil_cms.prepare('SELECT image_url FROM cover_overrides WHERE slug = ?').bind(slug).first();
    return Response.json({ image_url: row ? row.image_url : null });
  }
  const all = await env.bimil_cms.prepare('SELECT slug, image_url, updated_at FROM cover_overrides ORDER BY updated_at DESC').all();
  return Response.json(all.results);
}

// POST: 커버 이미지 URL 저장
export async function onRequestPost(context) {
  const { request, env } = context;
  if (!await checkAuth(request, env)) return Response.json({ error: '인증 필요' }, { status: 401 });
  const { slug, image_url } = await request.json();
  if (!slug || !image_url) return Response.json({ error: 'slug, image_url 필요' }, { status: 400 });
  await env.bimil_cms.prepare('INSERT OR REPLACE INTO cover_overrides (slug, image_url, updated_at) VALUES (?, ?, ?)').bind(slug, image_url, Date.now()).run();
  return Response.json({ ok: true });
}

// DELETE: 커버 override 삭제
export async function onRequestDelete(context) {
  const { request, env } = context;
  if (!await checkAuth(request, env)) return Response.json({ error: '인증 필요' }, { status: 401 });
  const { slug } = await request.json();
  await env.bimil_cms.prepare('DELETE FROM cover_overrides WHERE slug = ?').bind(slug).run();
  return Response.json({ ok: true });
}
