# SPEC-04: Web / BFF Server Skeleton

## Context

The web server is the single origin the browser ever contacts. It serves the Vite-built React SPA
in production and proxies API calls to the auth and casts services. In development, Vite's dev
server handles HMR while the Bun.serve() process handles the BFF API. This spec wires up the
skeleton: Bun.serve() with a `GET /health` route, a minimal React + React Router 7 shell, and a
Vite config that proxies `/api/*` to the BFF in development.

## Prerequisites

- SPEC-01 complete (monorepo scaffold, `apps/` directory)

## Deliverables

| File | Purpose |
|------|---------|
| `apps/web/package.json` | Workspace manifest; Bun scripts for dev/build/typecheck |
| `apps/web/src/server/index.ts` | `Bun.serve()` entry — `/health` + fallback to Vite/dist |
| `apps/web/src/client/main.tsx` | React 19 entry, `createRoot`, router bootstrap |
| `apps/web/src/client/router.tsx` | React Router 7 route definitions (shell only) |
| `apps/web/index.html` | Vite HTML entry point |
| `apps/web/vite.config.ts` | Vite config: React plugin, `/api/*` dev proxy to BFF |
| `apps/web/tsconfig.json` | Strict TypeScript config |
| `apps/web/.env.example` | Web-specific environment variables |

## Content Specification

### `apps/web/package.json`

```json
{
  "name": "@monologue/web",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev":       "concurrently \"bun run server:dev\" \"vite\"",
    "server:dev": "bun --watch src/server/index.ts",
    "build":     "vite build",
    "typecheck": "tsc --noEmit",
    "preview":   "bun src/server/index.ts"
  },
  "dependencies": {
    "react":              "^19",
    "react-dom":          "^19",
    "react-router":       "^7",
    "@tanstack/react-query": "^5",
    "zod":                "^4"
  },
  "devDependencies": {
    "@types/react":       "^19",
    "@types/react-dom":   "^19",
    "@vitejs/plugin-react": "^4",
    "concurrently":       "^9",
    "typescript":         "^5",
    "vite":               "^6"
  }
}
```

### `apps/web/tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noImplicitAny": true,
    "noImplicitReturns": true,
    "noUncheckedIndexedAccess": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src"]
}
```

### `apps/web/vite.config.ts`

```typescript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4243',
        changeOrigin: true
      }
    }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
});
```

> In dev, the browser talks to Vite (`:5173`). Vite proxies `/api/*` to the BFF (`:4243`).
> In production, `Bun.serve()` on `:4243` serves both the static `dist/` and the API.

### `apps/web/index.html`

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Monologue</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/client/main.tsx"></script>
  </body>
</html>
```

### `apps/web/src/server/index.ts`

```typescript
import { join } from 'path';

const PORT = Number(process.env['MONOLOGUE_WEB_PORT'] ?? 4243);
const STATIC_DIR = process.env['MONOLOGUE_STATIC_DIR'] ?? join(import.meta.dir, '../../dist');
const IS_PROD = process.env['NODE_ENV'] === 'production';

Bun.serve({
  port: PORT,
  hostname: '127.0.0.1',

  async fetch(req) {
    const url = new URL(req.url);

    if (url.pathname === '/health') {
      return Response.json({ status: 'ok' });
    }

    if (url.pathname.startsWith('/api/')) {
      return Response.json({ error: 'not implemented' }, { status: 501 });
    }

    if (IS_PROD) {
      const filePath = join(STATIC_DIR, url.pathname === '/' ? 'index.html' : url.pathname);
      const file = Bun.file(filePath);
      if (await file.exists()) {
        return new Response(file);
      }
      return new Response(Bun.file(join(STATIC_DIR, 'index.html')));
    }

    return new Response('dev mode — use Vite on :5173', { status: 200 });
  }
});

console.log(`BFF listening on http://127.0.0.1:${PORT}`);
```

### `apps/web/src/client/main.tsx`

```typescript
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import { router } from './router';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 }
  }
});

const root = document.getElementById('root');
if (!root) throw new Error('#root element not found');

createRoot(root).render(
  <QueryClientProvider client={queryClient}>
    <RouterProvider router={router} />
  </QueryClientProvider>
);
```

### `apps/web/src/client/router.tsx`

```typescript
import { createBrowserRouter } from 'react-router';

export const router = createBrowserRouter([
  {
    path: '/login',
    lazy: () => import('./pages/Login').then(m => ({ Component: m.Login }))
  },
  {
    path: '/',
    lazy: () => import('./pages/Stream').then(m => ({ Component: m.Stream }))
  },
  {
    path: '/cast/:id',
    lazy: () => import('./pages/SingleCast').then(m => ({ Component: m.SingleCast }))
  }
]);
```

### Stub pages (placeholder until SPEC-09 through SPEC-11)

```typescript
// apps/web/src/client/pages/Login.tsx
export function Login() {
  return <div>Login — SPEC-09</div>;
}

// apps/web/src/client/pages/Stream.tsx
export function Stream() {
  return <div>Stream — SPEC-10</div>;
}

// apps/web/src/client/pages/SingleCast.tsx
export function SingleCast() {
  return <div>SingleCast — SPEC-11</div>;
}
```

### `apps/web/.env.example`

```env
MONOLOGUE_JWT_SECRET=<same-secret-as-auth-service>
MONOLOGUE_AUTH_URL=http://127.0.0.1:4241
MONOLOGUE_CASTS_URL=http://127.0.0.1:4242
MONOLOGUE_WEB_PORT=4243
MONOLOGUE_STATIC_DIR=./dist
NODE_ENV=development
```

## Acceptance Criteria

- [ ] `bun install --cwd apps/web` exits 0
- [ ] `bun run --cwd apps/web server:dev` starts and logs `BFF listening on http://127.0.0.1:4243`
- [ ] `curl -f http://localhost:4243/health` returns `{"status":"ok"}` and HTTP 200
- [ ] `bun run --cwd apps/web build` (Vite) exits 0 and produces `apps/web/dist/index.html`
- [ ] `bun run --cwd apps/web typecheck` exits 0 with no type errors
- [ ] BFF binds to `127.0.0.1:4243`, not `0.0.0.0`
- [ ] `vite` dev server starts on `:5173` and proxies `/api/*` to `:4243`

## Dependencies

- SPEC-01 (monorepo scaffold, root `package.json` workspaces)

## Verification

```bash
cd apps/web

# Install dependencies
bun install

# Type check
bun run typecheck

# Vite build
bun run build
ls dist/index.html

# Start BFF server
bun run server:dev &
sleep 1

# Health check
curl -f http://localhost:4243/health

kill %1
```
