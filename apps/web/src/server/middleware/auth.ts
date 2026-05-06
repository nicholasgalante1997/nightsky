import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env['MONOLOGUE_JWT_SECRET'] ?? '';
const AUTH_URL = process.env['MONOLOGUE_AUTH_URL'] ?? 'http://127.0.0.1:4241';

export type AuthedRequest = Request & { jti: string; sub: string };

export async function requireAuth(req: Request): Promise<AuthedRequest | Response> {
  const header = req.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) {
    return unauthorized('missing token');
  }

  const token = header.slice(7);

  let payload: { jti: unknown; sub: unknown };
  try {
    payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }) as {
      jti: unknown;
      sub: unknown;
    };
  } catch {
    return unauthorized('invalid token');
  }

  if (typeof payload.jti !== 'string' || typeof payload.sub !== 'string') {
    return unauthorized('malformed claims');
  }

  const sessionRes = await fetch(`${AUTH_URL}/sessions/${payload.jti}`);
  if (!sessionRes.ok) {
    return unauthorized('session revoked');
  }

  const authed = req as AuthedRequest;
  authed.jti = payload.jti;
  authed.sub = payload.sub;
  return authed;
}

function unauthorized(reason: string): Response {
  return Response.json({ error: reason }, { status: 401 });
}
