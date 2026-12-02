const ADMIN_USER = 'admin';

function randomToken() {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function getAdminPass(env) {
  // Priority: D1 stored > env var > hardcoded fallback
  try {
    await env.bimil_cms.prepare(
      'CREATE TABLE IF NOT EXISTS admin_config (key TEXT PRIMARY KEY, value TEXT NOT NULL)'
    ).run();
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
    const { username, password } = await request.json();
    const adminPass = await getAdminPass(env);
    if (username !== ADMIN_USER || password !== adminPass) {
      return Response.json({ error: '아이디 또는 비밀번호가 틀립니다' }, { status: 401 });
    }
    const token = randomToken();
    await env.bimil_cms.prepare(
      'INSERT INTO sessions (token, created_at) VALUES (?, ?)'
    ).bind(token, Date.now()).run();
    return Response.json({ token });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
