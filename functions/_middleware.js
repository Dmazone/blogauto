export async function onRequest(context) {
  const { request, env, next } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  if (path.startsWith('/admin')) return next();

  try {
    const slug = path.replace(/\/$/, '').split('/').pop();
    if (slug && slug.length > 3) {
      const [deleted, hidden] = await Promise.all([
        env.bimil_cms.prepare('SELECT slug FROM deleted_posts WHERE slug = ?').bind(slug).first(),
        env.bimil_cms.prepare('SELECT slug FROM hidden_posts WHERE slug = ?').bind(slug).first(),
      ]);
      if (deleted || hidden) return new Response('Not Found', { status: 404 });

      const [contentOverride, coverOverride] = await Promise.all([
        env.bimil_cms.prepare('SELECT html_content, title FROM content_overrides WHERE slug = ?').bind(slug).first(),
        env.bimil_cms.prepare('SELECT image_url FROM cover_overrides WHERE slug = ?').bind(slug).first(),
      ]);

      if (contentOverride || coverOverride) {
        const original = await next();
        let html = await original.text();

        // 본문 교체
        if (contentOverride) {
          html = html.replace(
            /(<div class="post-content[^"]*">)([\s\S]*?)(<\/div>\s*(?=<footer|<div class="post-footer))/,
            '$1' + contentOverride.html_content + '$3'
          );
        }

        // 커버 이미지 교체 (og:image 메타태그 + 본문 상단 cover img)
        if (coverOverride) {
          const imgUrl = coverOverride.image_url;
          // og:image
          html = html.replace(
            /(<meta\s+(?:property="og:image"|name="twitter:image")[^>]*content=")[^"]*(")/g,
            '$1' + imgUrl + '$2'
          );
          html = html.replace(
            /(<meta\s+content=")[^"]*("\s+(?:property="og:image"|name="twitter:image")[^>]*>)/g,
            '$1' + imgUrl + '$2'
          );
          // 본문 상단 cover <img> (PaperMod: <div class="post-header"> 안의 첫 img)
          html = html.replace(
            /(<div[^>]*class="[^"]*cover[^"]*"[^>]*>[\s\S]*?<img[^>]*src=")[^"]*(")/,
            '$1' + imgUrl + '$2'
          );
          // <img> srcset도 제거 (다른 해상도 썸네일 충돌 방지)
          html = html.replace(
            /(<div[^>]*class="[^"]*cover[^"]*"[^>]*>[\s\S]*?<img[^>]*)\s+srcset="[^"]*"/,
            '$1'
          );
        }

        return new Response(html, {
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        });
      }
    }
  } catch {}

  return next();
}
