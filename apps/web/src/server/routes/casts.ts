const CASTS_URL = process.env['MONOLOGUE_CASTS_URL'] ?? 'http://127.0.0.1:4242';

export async function proxyCasts(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const upstream = new URL(
    url.pathname.replace('/api/casts', '/casts') + url.search,
    CASTS_URL
  );

  const headers = new Headers(req.headers);
  headers.delete('authorization');

  const upstreamReq = new Request(upstream, {
    method: req.method,
    headers,
    body: req.body,
    duplex: 'half'
  } as RequestInit);

  const res = await fetch(upstreamReq);
  return new Response(res.body, {
    status: res.status,
    headers: res.headers
  });
}
