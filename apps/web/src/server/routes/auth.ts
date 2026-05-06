const AUTH_URL = process.env['MONOLOGUE_AUTH_URL'] ?? 'http://127.0.0.1:4241';

export async function handleLogin(req: Request): Promise<Response> {
  const upstream = await fetch(`${AUTH_URL}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: req.body
  });
  const data = await upstream.json();
  return Response.json(data, { status: upstream.status });
}

export async function handleLogout(req: Request, jti: string): Promise<Response> {
  const upstream = await fetch(`${AUTH_URL}/logout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jti })
  });
  if (upstream.status === 204) {
    return new Response(null, { status: 204 });
  }
  const data = await upstream.json();
  return Response.json(data, { status: upstream.status });
}
