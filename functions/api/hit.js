// 링크를 누른 횟수만 더한다. IP, 쿠키, 브라우저 종류, 시각은 읽지도 저장하지도 않는다.
import L from '../_links.js';
export async function onRequestPost({ request, env }) {
  const none = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
  if (!env.CLICKS || request.headers.get('origin') !== new URL(request.url).origin) return none();
  const u = (await request.text()).slice(0, 300);
  if (!L.has(u)) return none();
  await env.CLICKS.prepare('INSERT INTO clicks (url, n) VALUES (?1, 1) ON CONFLICT(url) DO UPDATE SET n = n + 1').bind(u).run();
  return none();
}
