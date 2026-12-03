// 사이트맵에서 hidden/deleted 글 제거
export async function onRequestGet(context) {
  const { env, next } = context;

  const original = await next();
  const xml = await original.text();

  try {
    const [deletedRes, hiddenRes] = await Promise.all([
      env.bimil_cms.prepare('SELECT slug FROM deleted_posts').all(),
      env.bimil_cms.prepare('SELECT slug FROM hidden_posts').all(),
    ]);

    const blocked = new Set([
      ...deletedRes.results.map(r => r.slug),
      ...hiddenRes.results.map(r => r.slug),
    ]);

    if (blocked.size === 0) {
      return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
    }

    // <url>...</url> 블록 중 blocked slug가 포함된 것 제거
    const filtered = xml.replace(/<url>[\s\S]*?<\/url>/g, (block) => {
      for (const slug of blocked) {
        if (block.includes('/' + slug + '/')) return '';
      }
      return block;
    });

    return new Response(filtered, {
      headers: { 'Content-Type': 'application/xml; charset=utf-8' }
    });
  } catch {
    return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
  }
}
