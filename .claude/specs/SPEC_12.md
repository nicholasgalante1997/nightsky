# SPEC-12: Search UI + Tag Pills

## Context

The stream view has a search bar in the header that filters the cast feed via `GET /api/casts?q=`
with a 300ms debounce. Tag pills on `CastCard` (wired in SPEC-11) allow clicking a tag to filter
the feed by that tag via `GET /api/casts?tag=`. Both filters update the feed without a page
navigation. Only one filter (search or tag) is active at a time — setting one clears the other.

## Prerequisites

- SPEC-10 complete (`Stream` page accepts `q` and `tag` props, `useCastFeed` accepts `{ q, tag }`)
- SPEC-11 complete (`CastCard` renders tag pills and calls `onTagClick`)

## Deliverables

| File | Purpose |
|------|---------|
| `apps/web/src/client/components/SearchBar/SearchBar.tsx` | Controlled search input with debounced output |
| `apps/web/src/client/components/SearchBar/index.ts` | Barrel export |
| `apps/web/src/client/pages/Stream.tsx` | Updated: wires `SearchBar` and tag filter state |

## Content Specification

### `apps/web/src/client/components/SearchBar/SearchBar.tsx`

```typescript
import { useEffect, useRef, useState } from 'react';

interface Props {
  value:    string;
  onChange: (value: string) => void;
}

const DEBOUNCE_MS = 300;

export function SearchBar({ value, onChange }: Props) {
  const [draft, setDraft] = useState(value);
  const inputRef           = useRef<HTMLInputElement>(null);

  // Sync external value reset (e.g. tag click clears search)
  useEffect(() => {
    setDraft(value);
  }, [value]);

  // Debounce draft → committed value
  useEffect(() => {
    const id = setTimeout(() => onChange(draft), DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [draft, onChange]);

  // Expose ref for keyboard shortcut focus (SPEC-13)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'TEXTAREA' &&
          document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <div className="search-bar">
      <input
        ref={inputRef}
        type="search"
        className="search-bar__input"
        placeholder="Search casts…"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        aria-label="Search casts"
      />
      {draft && (
        <button
          className="search-bar__clear"
          onClick={() => { setDraft(''); onChange(''); }}
          aria-label="Clear search"
        >
          ✕
        </button>
      )}
    </div>
  );
}
```

### `apps/web/src/client/components/SearchBar/index.ts`

```typescript
export { SearchBar } from './SearchBar';
```

### Updated `apps/web/src/client/pages/Stream.tsx`

Replace the stub implementation from SPEC-10 with the fully-wired version:

```typescript
import { useCallback, useState } from 'react';
import { Compose } from '../components/Compose';
import { Stream as StreamFeed } from '../components/Stream';
import { SearchBar } from '../components/SearchBar';

export function Stream() {
  const [q,   setQ]   = useState('');
  const [tag, setTag] = useState('');

  const handleSearchChange = useCallback((next: string) => {
    setQ(next);
    if (next) setTag('');
  }, []);

  const handleTagClick = useCallback((next: string) => {
    setTag(t => t === next ? '' : next);
    setQ('');
  }, []);

  return (
    <div className="page-stream">
      <header className="page-stream__header">
        <span className="page-stream__wordmark">Monologue</span>
        <SearchBar value={q} onChange={handleSearchChange} />
        {tag && (
          <div className="page-stream__tag-filter">
            Filtering by <strong>#{tag}</strong>
            <button onClick={() => setTag('')} className="page-stream__tag-clear">✕</button>
          </div>
        )}
      </header>
      <Compose />
      <StreamFeed
        q={q || undefined}
        tag={tag || undefined}
      />
    </div>
  );
}
```

> `CastCard` already receives `onTagClick` from the `Stream` feed component — update `Stream.tsx`
> (the feed component, not the page) to thread `onTagClick` down from `useCastFeed`'s parent.

### Wiring `onTagClick` through `Stream` (feed component)

Update `apps/web/src/client/components/Stream/Stream.tsx` to accept and forward the handler:

```typescript
interface Props {
  q?:           string;
  tag?:         string;
  onTagClick?:  (tag: string) => void;
}

export function Stream({ q, tag, onTagClick }: Props) {
  // ... existing query logic ...
  return (
    <div className="stream">
      {casts.map(cast => (
        <CastCard key={cast.id} cast={cast} onTagClick={onTagClick} />
      ))}
      {/* ... sentinel, loading states ... */}
    </div>
  );
}
```

And update `pages/Stream.tsx` to pass `onTagClick={handleTagClick}` to `<StreamFeed>`.

## Acceptance Criteria

- [ ] Typing in the search bar triggers `GET /api/casts?q=<term>` after 300ms debounce — no requests during active typing
- [ ] Clearing the search bar restores the full unfiltered feed
- [ ] Pressing `/` from anywhere on the page (when not in a text field) focuses the search input
- [ ] Clicking a tag pill on a `CastCard` sets the tag filter and clears any active search
- [ ] A "Filtering by #tag" indicator is visible when a tag filter is active; clicking ✕ clears it
- [ ] Setting a search query clears any active tag filter
- [ ] `bun run --cwd apps/web typecheck` exits 0

## Dependencies

- SPEC-10 (`pages/Stream.tsx` with `q`/`tag` state, `useCastFeed` wired)
- SPEC-11 (`CastCard` renders tag pills and calls `onTagClick`)

## Verification

```bash
bun run --cwd apps/web typecheck

# With all services running:
# 1. Create several casts with different bodies and tags (#rust, #bun, etc.)
# 2. Type "rust" in search bar — after 300ms the feed filters to matching casts
# 3. Clear search — full feed returns
# 4. Click a tag pill on a cast — tag filter activates, feed filters, search clears
# 5. Press / (slash key) — search input receives focus
# 6. Click ✕ on the tag filter badge — filter clears, full feed returns
```
