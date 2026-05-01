# SPEC-09: Login Page

## Context

The first page a user sees is `/login`. It must handle the full credential flow: submit username
and password, receive a JWT from the BFF, store it in `localStorage`, then redirect to `/`. If
a JWT already exists and is valid, the page should redirect to `/` immediately. If any other
protected page is accessed without a token, React Router redirects to `/login`.

## Prerequisites

- SPEC-04 complete (React Router 7 shell, `pages/Login.tsx` stub exists)
- SPEC-06 complete (`POST /api/auth/login` operational via BFF)

## Deliverables

| File | Purpose |
|------|---------|
| `apps/web/src/client/api/auth.ts` | Typed fetch wrappers for auth endpoints |
| `apps/web/src/client/hooks/useAuth.ts` | Token storage, auth state, login/logout actions |
| `apps/web/src/client/pages/Login.tsx` | Login form, validation, redirect on success |
| `apps/web/src/client/router.tsx` | Updated: guard redirect for protected routes |

## Content Specification

### `apps/web/src/client/api/auth.ts`

```typescript
import { z } from 'zod';

const LoginResponseSchema = z.object({ token: z.string() });

export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export async function login(username: string, password: string): Promise<LoginResponse> {
  const res = await fetch('/api/auth/login', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ username, password })
  });

  if (!res.ok) {
    throw new Error('Invalid credentials');
  }

  return LoginResponseSchema.parse(await res.json());
}

export async function logout(token: string): Promise<void> {
  await fetch('/api/auth/logout', {
    method:  'POST',
    headers: { 'Authorization': `Bearer ${token}` }
  });
}
```

### `apps/web/src/client/hooks/useAuth.ts`

```typescript
const TOKEN_KEY = 'monologue_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function storeToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export function isTokenExpired(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split('.')[1] ?? ''));
    return (payload.exp as number) * 1000 < Date.now();
  } catch {
    return true;
  }
}

export function useAuth() {
  const token = getStoredToken();
  const isAuthenticated = token !== null && !isTokenExpired(token);
  return { token, isAuthenticated };
}
```

### `apps/web/src/client/pages/Login.tsx`

```typescript
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { login } from '../api/auth';
import { storeToken, useAuth } from '../hooks/useAuth';

export function Login() {
  const navigate         = useNavigate();
  const { isAuthenticated } = useAuth();
  const [error, setError]  = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (isAuthenticated) {
    navigate('/', { replace: true });
    return null;
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form     = e.currentTarget;
    const username = (form.elements.namedItem('username') as HTMLInputElement).value;
    const password = (form.elements.namedItem('password') as HTMLInputElement).value;

    setLoading(true);
    setError(null);

    try {
      const { token } = await login(username, password);
      storeToken(token);
      navigate('/', { replace: true });
    } catch {
      setError('Invalid username or password.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <h1>Monologue</h1>
      <form onSubmit={handleSubmit} className="login-form">
        <label htmlFor="username">Username</label>
        <input id="username" name="username" type="text" autoComplete="username" required />

        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required />

        {error && <p className="login-error" role="alert">{error}</p>}

        <button type="submit" disabled={loading}>
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
```

### Updated `apps/web/src/client/router.tsx` — auth guard

```typescript
import { createBrowserRouter, redirect } from 'react-router';
import { getStoredToken, isTokenExpired } from './hooks/useAuth';

function requireToken() {
  const token = getStoredToken();
  if (!token || isTokenExpired(token)) {
    return redirect('/login');
  }
  return null;
}

export const router = createBrowserRouter([
  {
    path: '/login',
    lazy: () => import('./pages/Login').then(m => ({ Component: m.Login }))
  },
  {
    path: '/',
    loader: requireToken,
    lazy: () => import('./pages/Stream').then(m => ({ Component: m.Stream }))
  },
  {
    path: '/cast/:id',
    loader: requireToken,
    lazy: () => import('./pages/SingleCast').then(m => ({ Component: m.SingleCast }))
  }
]);
```

## Acceptance Criteria

- [ ] Navigating to `http://localhost:5173` without a token in `localStorage` redirects to `/login`
- [ ] Navigating to `http://localhost:5173/login` with a valid token redirects to `/`
- [ ] Submitting valid credentials stores a JWT in `localStorage` under key `monologue_token`
- [ ] After successful login, the page navigates to `/`
- [ ] Submitting invalid credentials shows `"Invalid username or password."` error message
- [ ] The submit button is disabled while the login request is in flight
- [ ] `bun run --cwd apps/web typecheck` exits 0
- [ ] No `any` types in `api/auth.ts`, `hooks/useAuth.ts`, or `pages/Login.tsx`

## Dependencies

- SPEC-04 (React Router 7 shell, `pages/Login.tsx` stub)
- SPEC-06 (`POST /api/auth/login` returns JWT on valid credentials)

## Verification

```bash
# Type check
bun run --cwd apps/web typecheck

# Start all services
cargo run --manifest-path apps/auth/Cargo.toml &
cargo run --manifest-path apps/casts/Cargo.toml &
bun --cwd apps/web run dev &
sleep 3

# Open browser at http://localhost:5173 — should redirect to /login
# Submit valid credentials — should redirect to /
# Submit invalid credentials — should show error message

# Manual localStorage check via browser console:
# localStorage.getItem('monologue_token')  → should be a JWT string after login
```
