// 많이 누른 링크 8곳의 주소만 돌려준다. 3번 넘게 눌린 것만.
export async function onRequestGet({ env }) {
  let r = [];
  if (env.CLICKS) try { r = (await env.CLICKS.prepare('SELECT url FROM clicks WHERE n >= 3 ORDER BY n DESC, url LIMIT 8').all()).results.map(x => x.url); } catch (e) {}
  return Response.json(r, { headers: { 'cache-control': 'public, max-age=600' } });
}
