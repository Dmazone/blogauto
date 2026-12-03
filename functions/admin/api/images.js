async function checkAuth(request, env) {
  const token = request.headers.get('x-auth-token');
  if (!token) return false;
  const session = await env.bimil_cms.prepare(
    'SELECT token FROM sessions WHERE token = ?'
  ).bind(token).first();
  return !!session;
}

// POST: 이미지 업로드
export async function onRequestPost(context) {
  const { request, env } = context;
  if (!await checkAuth(request, env)) {
    return Response.json({ error: '인증 필요' }, { status: 401 });
  }
  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const slug = formData.get('slug');
    if (!file || !slug) return Response.json({ error: 'file, slug 필요' }, { status: 400 });

    const bytes = await file.arrayBuffer();
    const kvKey = `img_${slug}_${Date.now()}`;
    const contentType = file.type || 'image/webp';

    await env.bimil_images.put(kvKey, bytes, { metadata: { contentType } });
    await env.bimil_cms.prepare(
      'INSERT OR REPLACE INTO image_overrides (slug, kv_key, content_type, uploaded_at) VALUES (?, ?, ?, ?)'
    ).bind(slug, kvKey, contentType, Date.now()).run();

    return Response.json({ ok: true, kvKey });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}

// GET: /admin/api/images?slug=xxx → 이미지 URL 반환
export async function onRequestGet(context) {
  const { request, env } = context;
  if (!await checkAuth(request, env)) {
    return Response.json({ error: '인증 필요' }, { status: 401 });
  }
  const url = new URL(request.url);
  const slug = url.searchParams.get('slug');
  if (!slug) {
    const rows = await env.bimil_cms.prepare(
      'SELECT slug, kv_key, uploaded_at FROM image_overrides ORDER BY uploaded_at DESC'
    ).all();
    return Response.json(rows.results);
  }
  const row = await env.bimil_cms.prepare(
    'SELECT kv_key, content_type FROM image_overrides WHERE slug = ?'
  ).bind(slug).first();
  if (!row) return Response.json({ error: 'not found' }, { status: 404 });
  return Response.json({ url: `/admin/img/${row.kv_key}`, contentType: row.content_type });
}
