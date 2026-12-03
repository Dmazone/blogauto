async function checkAuth(request, env) {
  const token = request.headers.get('x-auth-token');
  if (!token) return false;
  const s = await env.bimil_cms.prepare('SELECT token FROM sessions WHERE token = ?').bind(token).first();
  return !!s;
}

// GET: 삭제/숨김 목록
export async function onRequestGet(context) {
  const { request, env } = context;
  if (!await checkAuth(request, env)) return Response.json({ error: '인증 필요' }, { status: 401 });
  const [deleted, hidden] = await Promise.all([
    env.bimil_cms.prepare('SELECT slug FROM deleted_posts').all(),
    env.bimil_cms.prepare('SELECT slug FROM hidden_posts').all(),
  ]);
  return Response.json({
    deleted: deleted.results.map(r => r.slug),
    hidden: hidden.results.map(r => r.slug),
  });
}

// DELETE: 글 완전 삭제
export async function onRequestDelete(context) {
  const { request, env } = context;
  if (!await checkAuth(request, env)) return Response.json({ error: '인증 필요' }, { status: 401 });
  const { slug, full_path } = await request.json();
  await env.bimil_cms.prepare('INSERT OR REPLACE INTO deleted_posts (slug, full_path, deleted_at) VALUES (?, ?, ?)').bind(slug, full_path || slug, Date.now()).run();
  return Response.json({ ok: true });
}

// PATCH: 숨기기/게시 토글 또는 삭제 취소
export async function onRequestPatch(context) {
  const { request, env } = context;
  if (!await checkAuth(request, env)) return Response.json({ error: '인증 필요' }, { status: 401 });
  const { slug, action } = await request.json();
  if (action === 'hide') {
    await env.bimil_cms.prepare('INSERT OR REPLACE INTO hidden_posts (slug, hidden_at) VALUES (?, ?)').bind(slug, Date.now()).run();
    return Response.json({ ok: true, status: 'hidden' });
  }
  if (action === 'show') {
    await env.bimil_cms.prepare('DELETE FROM hidden_posts WHERE slug = ?').bind(slug).run();
    return Response.json({ ok: true, status: 'live' });
  }
  if (action === 'restore') {
    await env.bimil_cms.prepare('DELETE FROM deleted_posts WHERE slug = ?').bind(slug).run();
    return Response.json({ ok: true });
  }
  return Response.json({ error: '알 수 없는 action' }, { status: 400 });
}
