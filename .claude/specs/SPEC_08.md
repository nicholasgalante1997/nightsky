# SPEC-08: BFF Casts Proxy Routes

## Context

With the casts service fully operational (SPEC-07) and the BFF auth middleware in place (SPEC-06),
this spec adds the final server-side layer: the `/api/casts/*` proxy routes in the BFF. The BFF
validates the JWT, then forwards the request verbatim to the casts service, relaying the response
back to the browser. The browser never contacts `:4242` directly.

## Prerequisites

- SPEC-06 complete (BFF auth middleware, `/api/auth/*` routes, protected-route skeleton)
- SPEC-07 complete (casts service exposes all CRUD endpoints on `:4242`)

## Deliverables

| File | Purpose |
|------|---------|
| `apps/web/src/server/routes/casts.ts` | Proxy handlers for all `/api/casts/*` routes |
| `apps/web/src/server/index.ts` | Updated: route table wired to casts proxy |

## Content Specification

### `apps/web/src/server/routes/casts.ts`

```typescript
const CASTS_URL = process.env['MONOLOGUE_CASTS_URL'] ?? 'http://127.0.0.1:4242';

export async function proxyCasts(req: Request): Promise<Response> {
  const url     = new URL(req.url);
  const upstream = new URL(url.pathname.replace('/api/casts', '/casts') + url.search, CASTS_URL);

  const headers = new Headers(req.headers);
  headers.delete('authorization');

  const upstreamReq = new Request(upstream, {
    method:  req.method,
    headers,
    body:    req.body,
    duplex:  'half'
  } as RequestInit);

  const res = await fetch(upstreamReq);
  return new Response(res.body, {
    status:  res.status,
    headers: res.headers
  });
}
```

> `Authorization` is stripped before forwarding — the casts service is a trusted internal client
> and has no auth layer. Stripping prevents leaking the user's JWT to a downstream service.

### Updated `apps/web/src/server/index.ts` — casts route section

Replace the `501 not implemented` stub for `/api/casts/*` with:

```typescript
import { proxyCasts } from './routes/casts';

// Inside the fetch handler, after auth routes and before static serving:

if (pathname.startsWith('/api/casts')) {
  const authed = await requireAuth(req);
  if (authed instanceof Response) return authed;
  return proxyCasts(req);
}
```

### Full updated route table (for reference)

```txt
POST /api/auth/login      → unprotected → handleLogin()
POST /api/auth/logout     → requireAuth → handleLogout()
*    /api/casts/**        → requireAuth → proxyCasts()
GET  /health              → { status: 'ok' }
*    /*                   → static file or index.html (prod) / dev message (dev)
```

### Route-to-upstream mapping

| BFF Route | Method | Upstream |
|-----------|--------|----------|
| `/api/casts` | GET | `GET :4242/casts` |
| `/api/casts` | POST | `POST :4242/casts` |
| `/api/casts/:id` | GET | `GET :4242/casts/:id` |
| `/api/casts/:id` | PATCH | `PATCH :4242/casts/:id` |
| `/api/casts/:id` | DELETE | `DELETE :4242/casts/:id` |
| `/api/casts/:id/pin` | POST | `POST :4242/casts/:id/pin` |

Query strings (e.g. `?q=`, `?tag=`, `?cursor=`, `?limit=`) are forwarded verbatim via
`url.search` in the upstream URL construction.

## Acceptance Criteria

- [ ] `GET http://localhost:4243/api/casts` without token → 401
- [ ] `GET http://localhost:4243/api/casts` with valid token → 200 `{"casts":[…],"next_cursor":…}`
- [ ] `POST http://localhost:4243/api/casts` with valid token and `{"body":"test #bff"}` → 201 with cast object
- [ ] `GET http://localhost:4243/api/casts?q=test` with valid token → returns matching cast
- [ ] `GET http://localhost:4243/api/casts?tag=bff` with valid token → returns matching cast
- [ ] `DELETE http://localhost:4243/api/casts/:id` with valid token → 204; cast excluded from subsequent list
- [ ] `POST http://localhost:4243/api/casts/:id/pin` with valid token → 200 with `"pinned":true`
- [ ] `Authorization` header is NOT forwarded to the casts service (verify via casts service access log)
- [ ] `bun run --cwd apps/web typecheck` exits 0

## Dependencies

- SPEC-06 (BFF auth middleware operational)
- SPEC-07 (casts service fully implemented)

## Verification

```bash
# Start all three services
cargo run --manifest-path apps/auth/Cargo.toml &
cargo run --manifest-path apps/casts/Cargo.toml &
bun --cwd apps/web run server:dev &
sleep 3

# Login to get token
TOKEN=$(curl -s -X POST http://localhost:4243/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"nick","password":"your-password"}' | jq -r .token)

# Create cast via BFF
ID=$(curl -s -X POST http://localhost:4243/api/casts \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"body":"test cast #bff"}' | jq -r .id)

# List casts
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:4243/api/casts | jq .

# Search
curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:4243/api/casts?q=test" | jq .

# Delete
curl -s -X DELETE -H "Authorization: Bearer $TOKEN" "http://localhost:4243/api/casts/$ID"

# Confirm gone
curl -o /dev/null -w "%{http_code}\n" \
  -H "Authorization: Bearer $TOKEN" \
  "http://localhost:4243/api/casts/$ID"
# expect 404

kill %1 %2 %3
```
