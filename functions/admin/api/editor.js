async function checkAuth(request, env) {
  const token = request.headers.get('x-auth-token');
  if (!token) return false;
  const s = await env.bimil_cms.prepare('SELECT token FROM sessions WHERE token = ?').bind(token).first();
  return !!s;
}

function extractPostContent(html) {
  // <div class="post-content 로 정확히 탐색 (style 블록의 .post-content 오탐 방지)
  const startMarker = '<div class="post-content';
  const startIdx = html.indexOf(startMarker);
  if (startIdx === -1) return '';

  // > 위치 (태그 끝)
  const tagEnd = html.indexOf('>', startIdx);
  if (tagEnd === -1) return '';

  const contentStart = tagEnd + 1;

  // 중첩 div 카운트로 닫히는 div 찾기
  let depth = 1;
  let i = contentStart;
  while (i < html.length && depth > 0) {
    if (html[i] === '<') {
      if (html.slice(i, i + 4) === '</di' && html.slice(i, i + 6) === '</div>') {
        depth--;
        if (depth === 0) break;
        i += 6;
      } else if (html.slice(i, i + 4) === '<div') {
        depth++;
        i += 4;
      } else {
        i++;
      }
    } else {
      i++;
    }
  }

  return html.slice(contentStart, i).trim();
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!await checkAuth(request, env)) return Response.json({ error: '인증 필요' }, { status: 401 });
  const url = new URL(request.url);
  const slug = url.searchParams.get('slug');
  const postUrl = url.searchParams.get('url');
  if (!slug) return Response.json({ error: 'slug 필요' }, { status: 400 });

  const override = await env.bimil_cms.prepare('SELECT html_content, title FROM content_overrides WHERE slug = ?').bind(slug).first();
  if (override) return Response.json({ html: override.html_content, title: override.title, source: 'override' });

  if (postUrl) {
    try {
      const res = await fetch('https://bimil.site' + postUrl);
      const html = await res.text();
      const content = extractPostContent(html);
      return Response.json({ html: content || '<p>본문을 찾을 수 없습니다.</p>', source: 'original' });
    } catch(e) {
      return Response.json({ html: '<p>오류: ' + e.message + '</p>', source: 'error' });
    }
  }
  return Response.json({ html: '', source: 'empty' });
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!await checkAuth(request, env)) return Response.json({ error: '인증 필요' }, { status: 401 });
  const { slug, html, title } = await request.json();
  if (!slug || !html) return Response.json({ error: 'slug, html 필요' }, { status: 400 });
  await env.bimil_cms.prepare('INSERT OR REPLACE INTO content_overrides (slug, title, html_content, updated_at) VALUES (?, ?, ?, ?)').bind(slug, title || null, html, Date.now()).run();
  return Response.json({ ok: true });
}

export async function onRequestDelete(context) {
  const { request, env } = context;
  if (!await checkAuth(request, env)) return Response.json({ error: '인증 필요' }, { status: 401 });
  const { slug } = await request.json();
  await env.bimil_cms.prepare('DELETE FROM content_overrides WHERE slug = ?').bind(slug).run();
  return Response.json({ ok: true });
}
