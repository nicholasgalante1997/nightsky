# SPEC-10: Stream View + Compose Box

## Context

The root route `/` is the primary surface of Monologue. It has two responsibilities: a compose
box pinned at the top for writing new casts, and an infinite-scroll feed of all casts newest-first.
The compose box submits on `Cmd+Enter` and clears on `Esc`. The feed uses TanStack Query's
`useInfiniteQuery` with cursor-based pagination, updating immediately on a new cast via query
invalidation.

## Prerequisites

- SPEC-08 complete (`/api/casts/*` proxy routes operational)
- SPEC-09 complete (auth guard in router, token available in `localStorage`)

## Deliverables

| File | Purpose |
|------|---------|
| `apps/web/src/client/api/casts.ts` | Typed fetch wrappers for cast endpoints |
| `apps/web/src/client/hooks/useCasts.ts` | `useInfiniteQuery` feed + `useCreateCast` mutation |
| `apps/web/src/client/components/Compose/Compose.tsx` | Textarea, char counter, submit logic |
| `apps/web/src/client/components/Compose/index.ts` | Barrel export |
| `apps/web/src/client/components/Stream/Stream.tsx` | Feed list, infinite scroll trigger |
| `apps/web/src/client/components/Stream/index.ts` | Barrel export |
| `apps/web/src/client/pages/Stream.tsx` | Assembles compose + feed, header |

## Content Specification

### `apps/web/src/client/api/casts.ts`

```typescript
import { z } from 'zod';
import { getStoredToken } from '../hooks/useAuth';

const CastSchema = z.object({
  id:         z.string(),
  body:       z.string(),
  chars:      z.number(),
  tags:       z.array(z.string()),
  created_at: z.string(),
  edited_at:  z.string().nullable(),
  pinned:     z.boolean()
});

const CastsPageSchema = z.object({
  casts:       z.array(CastSchema),
  next_cursor: z.string().nullable()
});

export type Cast     = z.infer<typeof CastSchema>;
export type CastsPage = z.infer<typeof CastsPageSchema>;

function authHeaders(): HeadersInit {
  const token = getStoredToken();
  return {
    'Content-Type':  'application/json',
    'Authorization': `Bearer ${token ?? ''}`
  };
}

export async function fetchCasts(params: {
  cursor?: string;
  limit?:  number;
  q?:      string;
  tag?:    string;
  pinned?: boolean;
}): Promise<CastsPage> {
  const url = new URL('/api/casts', window.location.origin);
  if (params.cursor) url.searchParams.set('cursor', params.cursor);
  if (params.limit)  url.searchParams.set('limit', String(params.limit));
  if (params.q)      url.searchParams.set('q', params.q);
  if (params.tag)    url.searchParams.set('tag', params.tag);
  if (params.pinned !== undefined) url.searchParams.set('pinned', String(params.pinned));

  const res = await fetch(url, { headers: authHeaders() });
  if (!res.ok) throw new Error(`fetchCasts failed: ${res.status}`);
  return CastsPageSchema.parse(await res.json());
}

export async function createCast(body: string): Promise<Cast> {
  const res = await fetch('/api/casts', {
    method:  'POST',
    headers: authHeaders(),
    body:    JSON.stringify({ body })
  });
  if (!res.ok) throw new Error(`createCast failed: ${res.status}`);
  return CastSchema.parse(await res.json());
}

export async function deleteCast(id: string): Promise<void> {
  const res = await fetch(`/api/casts/${id}`, {
    method:  'DELETE',
    headers: authHeaders()
  });
  if (!res.ok && res.status !== 404) throw new Error(`deleteCast failed: ${res.status}`);
}

export async function pinCast(id: string): Promise<Cast> {
  const res = await fetch(`/api/casts/${id}/pin`, {
    method:  'POST',
    headers: authHeaders()
  });
  if (!res.ok) throw new Error(`pinCast failed: ${res.status}`);
  return CastSchema.parse(await res.json());
}

export async function updateCast(id: string, body: string): Promise<Cast> {
  const res = await fetch(`/api/casts/${id}`, {
    method:  'PATCH',
    headers: authHeaders(),
    body:    JSON.stringify({ body })
  });
  if (!res.ok) throw new Error(`updateCast failed: ${res.status}`);
  return CastSchema.parse(await res.json());
}
```

### `apps/web/src/client/hooks/useCasts.ts`

```typescript
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchCasts, createCast, type CastsPage } from '../api/casts';

const CASTS_KEY = (params: { q?: string; tag?: string }) =>
  ['casts', params] as const;

export function useCastFeed(params: { q?: string; tag?: string } = {}) {
  return useInfiniteQuery({
    queryKey:        CASTS_KEY(params),
    queryFn:         ({ pageParam }) =>
                       fetchCasts({ ...params, cursor: pageParam as string | undefined }),
    getNextPageParam: (last: CastsPage) => last.next_cursor ?? undefined,
    initialPageParam: undefined as string | undefined
  });
}

export function useCreateCast() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createCast,
    onSuccess:  () => {
      queryClient.invalidateQueries({ queryKey: ['casts'] });
    }
  });
}
```

### `apps/web/src/client/components/Compose/Compose.tsx`

```typescript
import { useRef, useState } from 'react';
import { useCreateCast } from '../../hooks/useCasts';

const MAX_CHARS = 500;

export function Compose() {
  const [body, setBody]       = useState('');
  const { mutate, isPending } = useCreateCast();
  const textareaRef           = useRef<HTMLTextAreaElement>(null);

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
    if (e.key === 'Escape') {
      setBody('');
    }
  }

  function submit() {
    const trimmed = body.trim();
    if (!trimmed || trimmed.length > MAX_CHARS || isPending) return;
    mutate(trimmed, { onSuccess: () => setBody('') });
  }

  const remaining = MAX_CHARS - body.length;
  const overLimit = remaining < 0;

  return (
    <div className="compose">
      <textarea
        ref={textareaRef}
        className="compose__textarea"
        placeholder="What's on your mind?"
        value={body}
        onChange={e => setBody(e.target.value)}
        onKeyDown={handleKeyDown}
        rows={3}
        aria-label="New cast"
      />
      <div className="compose__footer">
        <span className={`compose__counter ${overLimit ? 'compose__counter--over' : ''}`}>
          {remaining}
        </span>
        <button
          className="compose__submit"
          onClick={submit}
          disabled={isPending || !body.trim() || overLimit}
        >
          {isPending ? 'Posting…' : 'Cast'}
        </button>
      </div>
    </div>
  );
}
```

### `apps/web/src/client/components/Compose/index.ts`

```typescript
export { Compose } from './Compose';
```

### `apps/web/src/client/components/Stream/Stream.tsx`

```typescript
import { useEffect, useRef } from 'react';
import { useCastFeed } from '../../hooks/useCasts';
import { CastCard } from '../CastCard';

interface Props {
  q?:   string;
  tag?: string;
}

export function Stream({ q, tag }: Props) {
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isPending,
    isError
  } = useCastFeed({ q, tag });

  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(entries => {
      if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
        fetchNextPage();
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  if (isPending) return <p className="stream__status">Loading…</p>;
  if (isError)   return <p className="stream__status">Failed to load casts.</p>;

  const casts = data.pages.flatMap(p => p.casts);

  return (
    <div className="stream">
      {casts.length === 0 && <p className="stream__empty">No casts yet.</p>}
      {casts.map(cast => (
        <CastCard key={cast.id} cast={cast} />
      ))}
      <div ref={sentinelRef} className="stream__sentinel" aria-hidden="true" />
      {isFetchingNextPage && <p className="stream__status">Loading more…</p>}
    </div>
  );
}
```

### `apps/web/src/client/components/Stream/index.ts`

```typescript
export { Stream } from './Stream';
```

### `apps/web/src/client/pages/Stream.tsx`

```typescript
import { useState } from 'react';
import { Compose } from '../components/Compose';
import { Stream as StreamFeed } from '../components/Stream';
import { SearchBar } from '../components/SearchBar';

export function Stream() {
  const [q,   setQ]   = useState('');
  const [tag, setTag] = useState('');

  return (
    <div className="page-stream">
      <header className="page-stream__header">
        <span className="page-stream__wordmark">Monologue</span>
        <SearchBar value={q} onChange={setQ} />
      </header>
      <Compose />
      <StreamFeed q={q || undefined} tag={tag || undefined} />
    </div>
  );
}
```

> `SearchBar` and `CastCard` are stubs here — implemented in SPEC-11 and SPEC-12.

## Acceptance Criteria

- [ ] `/` route renders a compose textarea and a feed list
- [ ] Typing in the compose box and pressing `Cmd+Enter` posts a cast; it appears at the top of the feed without a page refresh
- [ ] Pressing `Esc` in the compose box clears the textarea
- [ ] The character counter shows remaining characters; it turns visually distinct (e.g. red) when over 500
- [ ] The submit button is disabled when the textarea is empty, over 500 chars, or a post is in flight
- [ ] The feed loads the first 30 casts on mount
- [ ] Scrolling to the bottom of the feed loads the next page (if `next_cursor` is set)
- [ ] `bun run --cwd apps/web typecheck` exits 0
- [ ] No `any` types in `api/casts.ts` or `hooks/useCasts.ts`

## Dependencies

- SPEC-08 (`/api/casts/*` fully operational)
- SPEC-09 (auth guard, `getStoredToken` available)

## Verification

```bash
bun run --cwd apps/web typecheck

# Start all services and open http://localhost:5173
# 1. Compose area visible at top
# 2. Type text and press Cmd+Enter — new cast appears in feed
# 3. Press Esc — textarea clears
# 4. Type 501 chars — counter turns red, button disabled
# 5. Scroll to bottom of a feed with >30 casts — next page loads
```
