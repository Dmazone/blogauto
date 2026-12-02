async function checkAuth(request, env) {
  const token = request.headers.get('x-auth-token');
  if (!token) return false;
  const s = await env.bimil_cms.prepare('SELECT token FROM sessions WHERE token = ?').bind(token).first();
  return !!s;
}

async function getAdminPass(env) {
  try {
    const row = await env.bimil_cms.prepare(
      'SELECT value FROM admin_config WHERE key = ?'
    ).bind('password').first();
    if (row) return row.value;
  } catch {}
  return env.ADMIN_PASSWORD || 'admin';
}

export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    if (!await checkAuth(request, env)) {
      return Response.json({ error: '인증이 필요합니다' }, { status: 401 });
    }
    const { currentPassword, newPassword } = await request.json();
    if (!currentPassword || !newPassword) {
      return Response.json({ error: '현재/새 비밀번호를 입력하세요' }, { status: 400 });
    }
    if (newPassword.length < 4) {
      return Response.json({ error: '새 비밀번호는 4자 이상이어야 합니다' }, { status: 400 });
    }
    const storedPass = await getAdminPass(env);
    if (currentPassword !== storedPass) {
      return Response.json({ error: '현재 비밀번호가 틀립니다' }, { status: 401 });
    }
    await env.bimil_cms.prepare(
      'INSERT OR REPLACE INTO admin_config (key, value) VALUES (?, ?)'
    ).bind('password', newPassword).run();
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
