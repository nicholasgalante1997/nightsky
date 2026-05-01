# SPEC-06: BFF Auth Middleware + Auth Proxy Routes

## Context

The BFF (`:4243`) is the only surface the browser contacts. This spec wires up two things: the
auth middleware that validates every protected request (JWT signature check + live session check
against the auth service), and the `/api/auth/*` proxy routes that delegate login and logout
to the auth service. After this spec, the BFF can accept or reject requests with confidence, and
the frontend has a stable `/api/auth` surface.

## Prerequisites

- SPEC-04 complete (BFF `Bun.serve()` skeleton running)
- SPEC-05 complete (auth service exposes `/login`, `/logout`, `/sessions/:jti`)

## Deliverables

| File | Purpose |
|------|---------|
| `apps/web/src/server/middleware/auth.ts` | JWT verification + session introspection |
| `apps/web/src/server/routes/auth.ts` | `/api/auth/login`, `/api/auth/logout` handlers |
| `apps/web/src/server/index.ts` | Updated: route table, middleware wiring |

## Content Specification

### `apps/web/src/server/middleware/auth.ts`

```typescript
import { jwtVerify } from 'jose';

const JWT_SECRET = new TextEncoder().encode(
  process.env['MONOLOGUE_JWT_SECRET'] ?? ''
);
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
    const result = await jwtVerify(token, JWT_SECRET, { algorithms: ['HS256'] });
    payload = result.payload as { jti: unknown; sub: unknown };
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
```

> Uses the `jose` library for JWT verification (`bun add jose`).

### `apps/web/src/server/routes/auth.ts`

```typescript
const AUTH_URL = process.env['MONOLOGUE_AUTH_URL'] ?? 'http://127.0.0.1:4241';

export async function handleLogin(req: Request): Promise<Response> {
  const upstream = await fetch(`${AUTH_URL}/login`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    req.body
  });
  const data = await upstream.json();
  return Response.json(data, { status: upstream.status });
}

export async function handleLogout(req: Request, jti: string): Promise<Response> {
  const upstream = await fetch(`${AUTH_URL}/logout`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ jti })
  });
  if (upstream.status === 204) {
    return new Response(null, { status: 204 });
  }
  const data = await upstream.json();
  return Response.json(data, { status: upstream.status });
}
```

### Updated `apps/web/src/server/index.ts`

```typescript
import { join } from 'path';
import { requireAuth } from './middleware/auth';
import { handleLogin, handleLogout } from './routes/auth';

const PORT       = Number(process.env['MONOLOGUE_WEB_PORT'] ?? 4243);
const STATIC_DIR = process.env['MONOLOGUE_STATIC_DIR'] ?? join(import.meta.dir, '../../dist');
const IS_PROD    = process.env['NODE_ENV'] === 'production';

Bun.serve({
  port:     PORT,
  hostname: '127.0.0.1',

  async fetch(req) {
    const url = new URL(req.url);
    const { pathname } = url;

    // ── Health ──────────────────────────────────────────────────────────
    if (pathname === '/health') {
      return Response.json({ status: 'ok' });
    }

    // ── Auth routes ─────────────────────────────────────────────────────
    if (pathname === '/api/auth/login' && req.method === 'POST') {
      return handleLogin(req);
    }

    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      const authed = await requireAuth(req);
      if (authed instanceof Response) return authed;
      return handleLogout(req, authed.jti);
    }

    // ── Protected API routes (stubs — SPEC-08 fills these) ──────────────
    if (pathname.startsWith('/api/')) {
      const authed = await requireAuth(req);
      if (authed instanceof Response) return authed;
      return Response.json({ error: 'not implemented' }, { status: 501 });
    }

    // ── Static asset serving (production) ───────────────────────────────
    if (IS_PROD) {
      const filePath = join(STATIC_DIR, pathname === '/' ? 'index.html' : pathname);
      const file = Bun.file(filePath);
      if (await file.exists()) return new Response(file);
      return new Response(Bun.file(join(STATIC_DIR, 'index.html')));
    }

    return new Response('dev mode — use Vite on :5173', { status: 200 });
  }
});

console.log(`BFF listening on http://127.0.0.1:${PORT}`);
```

### Add `jose` dependency

```bash
bun add --cwd apps/web jose
```

## Acceptance Criteria

- [ ] `curl http://localhost:4243/api/casts` (no token) → 401 `{"error":"missing token"}`
- [ ] `curl -H "Authorization: Bearer badtoken" http://localhost:4243/api/casts` → 401 `{"error":"invalid token"}`
- [ ] `POST http://localhost:4243/api/auth/login` with valid credentials returns `{"token":"<jwt>"}` and 200
- [ ] `POST http://localhost:4243/api/auth/login` with bad credentials returns 401 (proxied from auth service)
- [ ] `POST http://localhost:4243/api/auth/logout` with a valid Bearer token returns 204 and the session is deleted in the auth service
- [ ] `POST http://localhost:4243/api/auth/logout` without a token returns 401 (BFF rejects before forwarding)
- [ ] A request with a valid token that has been logged out returns 401 `{"error":"session revoked"}`
- [ ] `bun run --cwd apps/web typecheck` exits 0

## Dependencies

- SPEC-04 (BFF skeleton)
- SPEC-05 (auth service `/login`, `/logout`, `/sessions/:jti` endpoints operational)

## Verification

```bash
# Start auth service + BFF
cargo run --manifest-path apps/auth/Cargo.toml &
bun --cwd apps/web run server:dev &
sleep 2

# No token → 401
curl -o /dev/null -w "%{http_code}\n" http://localhost:4243/api/casts
# expect 401

# Login via BFF
TOKEN=$(curl -s -X POST http://localhost:4243/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"nick","password":"your-password"}' | jq -r .token)

# Authenticated request → 501 (not 401) — auth passed, route not yet implemented
curl -o /dev/null -w "%{http_code}\n" \
  -H "Authorization: Bearer $TOKEN" \
  http://localhost:4243/api/casts
# expect 501

# Logout via BFF
curl -f -X POST http://localhost:4243/api/auth/logout \
  -H "Authorization: Bearer $TOKEN"

# Token now revoked → 401
curl -o /dev/null -w "%{http_code}\n" \
  -H "Authorization: Bearer $TOKEN" \
  http://localhost:4243/api/casts
# expect 401

kill %1 %2
```
