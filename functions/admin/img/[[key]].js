// KV에 저장된 이미지 서빙
export async function onRequestGet(context) {
  const { params, env } = context;
  const key = params.key;
  if (!key) return new Response('Not Found', { status: 404 });

  const val = await env.bimil_images.getWithMetadata(key, 'arrayBuffer');
  if (!val.value) return new Response('Not Found', { status: 404 });

  const contentType = val.metadata?.contentType || 'image/webp';
  return new Response(val.value, {
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
