# SPEC-11: Cast Card + Single Cast View

## Context

Every cast in the feed is rendered by `CastCard`. The card displays the body, relative timestamp,
tag pills, and hover-revealed controls (edit, delete, pin). The `/cast/:id` route renders a full-
page view of a single cast with inline editing — clicking edit swaps the body for a textarea,
pre-filled with the current content, and saving calls `PATCH /api/casts/:id`.

## Prerequisites

- SPEC-08 complete (`PATCH`, `DELETE`, `POST /:id/pin` operational via BFF)
- SPEC-10 complete (`api/casts.ts` exports `updateCast`, `deleteCast`, `pinCast`)

## Deliverables

| File | Purpose |
|------|---------|
| `apps/web/src/client/components/CastCard/CastCard.tsx` | Cast card with body, timestamp, tag pills, action controls |
| `apps/web/src/client/components/CastCard/index.ts` | Barrel export |
| `apps/web/src/client/pages/SingleCast.tsx` | `/cast/:id` page, single cast fetch, inline edit |

## Content Specification

### Relative timestamp helper

```typescript
export function relativeTime(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime();
  const s    = Math.floor(diff / 1000);
  if (s < 60)  return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60)  return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24)  return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}
```

Place this in `apps/web/src/client/utils/time.ts`.

### `apps/web/src/client/components/CastCard/CastCard.tsx`

```typescript
import { useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { type Cast, deleteCast, pinCast } from '../../api/casts';
import { relativeTime } from '../../utils/time';

interface Props {
  cast:        Cast;
  onTagClick?: (tag: string) => void;
}

export function CastCard({ cast, onTagClick }: Props) {
  const [optimisticPinned, setOptimisticPinned] = useState(cast.pinned);
  const queryClient = useQueryClient();

  async function handleDelete() {
    await deleteCast(cast.id);
    queryClient.invalidateQueries({ queryKey: ['casts'] });
  }

  async function handlePin() {
    setOptimisticPinned(p => !p);
    try {
      await pinCast(cast.id);
      queryClient.invalidateQueries({ queryKey: ['casts'] });
    } catch {
      setOptimisticPinned(cast.pinned);
    }
  }

  return (
    <article className="cast-card" data-pinned={optimisticPinned}>
      <div className="cast-card__body">
        <Link to={`/cast/${cast.id}`} className="cast-card__body-link">
          {cast.body}
        </Link>
      </div>

      <footer className="cast-card__footer">
        <span className="cast-card__timestamp" title={cast.created_at}>
          {relativeTime(cast.created_at)}
          {cast.edited_at && ' (edited)'}
        </span>

        <div className="cast-card__tags">
          {cast.tags.map(tag => (
            <button
              key={tag}
              className="cast-card__tag"
              onClick={() => onTagClick?.(tag)}
            >
              #{tag}
            </button>
          ))}
        </div>

        <div className="cast-card__actions">
          <Link to={`/cast/${cast.id}`} className="cast-card__action" title="Edit">
            ✎
          </Link>
          <button className="cast-card__action" onClick={handlePin} title="Pin">
            {optimisticPinned ? '★' : '☆'}
          </button>
          <button className="cast-card__action cast-card__action--danger" onClick={handleDelete} title="Delete">
            ✕
          </button>
        </div>
      </footer>
    </article>
  );
}
```

### `apps/web/src/client/components/CastCard/index.ts`

```typescript
export { CastCard } from './CastCard';
```

### `apps/web/src/client/pages/SingleCast.tsx`

```typescript
import { useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { getStoredToken } from '../hooks/useAuth';
import { type Cast, updateCast, deleteCast } from '../api/casts';
import { relativeTime } from '../utils/time';

const CastSchema = z.object({
  id:         z.string(),
  body:       z.string(),
  chars:      z.number(),
  tags:       z.array(z.string()),
  created_at: z.string(),
  edited_at:  z.string().nullable(),
  pinned:     z.boolean()
});

async function fetchCast(id: string): Promise<Cast> {
  const token = getStoredToken();
  const res   = await fetch(`/api/casts/${id}`, {
    headers: { 'Authorization': `Bearer ${token ?? ''}` }
  });
  if (!res.ok) throw new Error(`fetchCast failed: ${res.status}`);
  return CastSchema.parse(await res.json());
}

export function SingleCast() {
  const { id }           = useParams<{ id: string }>();
  const navigate         = useNavigate();
  const queryClient      = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [editBody, setEditBody] = useState('');

  const { data: cast, isPending, isError } = useQuery({
    queryKey: ['cast', id],
    queryFn:  () => fetchCast(id!)
  });

  if (isPending) return <p className="page-single__status">Loading…</p>;
  if (isError || !cast) return <p className="page-single__status">Cast not found.</p>;

  function startEdit() {
    setEditBody(cast!.body);
    setEditing(true);
  }

  async function saveEdit() {
    if (!id) return;
    await updateCast(id, editBody);
    queryClient.invalidateQueries({ queryKey: ['cast', id] });
    queryClient.invalidateQueries({ queryKey: ['casts'] });
    setEditing(false);
  }

  async function handleDelete() {
    if (!id) return;
    await deleteCast(id);
    queryClient.invalidateQueries({ queryKey: ['casts'] });
    navigate('/');
  }

  return (
    <div className="page-single">
      <nav className="page-single__nav">
        <button onClick={() => navigate(-1)} className="page-single__back">← Back</button>
      </nav>

      <article className="page-single__cast">
        {editing ? (
          <div className="page-single__edit">
            <textarea
              className="page-single__textarea"
              value={editBody}
              onChange={e => setEditBody(e.target.value)}
              rows={5}
              autoFocus
              onKeyDown={e => {
                if (e.key === 'Escape') setEditing(false);
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') saveEdit();
              }}
            />
            <div className="page-single__edit-actions">
              <button onClick={saveEdit}>Save</button>
              <button onClick={() => setEditing(false)}>Cancel</button>
            </div>
          </div>
        ) : (
          <p className="page-single__body">{cast.body}</p>
        )}

        <footer className="page-single__footer">
          <span className="page-single__timestamp">{relativeTime(cast.created_at)}</span>
          <div className="page-single__tags">
            {cast.tags.map(tag => (
              <span key={tag} className="cast-card__tag">#{tag}</span>
            ))}
          </div>
          <div className="page-single__actions">
            {!editing && <button onClick={startEdit}>Edit</button>}
            <button onClick={handleDelete}>Delete</button>
          </div>
        </footer>
      </article>
    </div>
  );
}
```

## Acceptance Criteria

- [ ] Each cast in the stream feed renders with: body text, relative timestamp, tag pills, edit/delete/pin controls
- [ ] Clicking a cast body or edit icon navigates to `/cast/:id`
- [ ] Pin button toggles optimistically (UI updates before server confirms)
- [ ] Delete button removes the cast and re-fetches the feed
- [ ] `/cast/:id` renders the full cast body, timestamp, and tags
- [ ] Clicking "Edit" on the single cast view reveals a textarea pre-filled with the current body
- [ ] `Cmd+Enter` in the edit textarea saves the edit; `Esc` cancels
- [ ] After saving, the updated body and `(edited)` indicator are rendered
- [ ] Deleting from the single cast view navigates back to `/`
- [ ] `bun run --cwd apps/web typecheck` exits 0

## Dependencies

- SPEC-08 (`updateCast`, `deleteCast`, `pinCast` endpoints available)
- SPEC-10 (`api/casts.ts` with `updateCast`, `deleteCast`, `pinCast` exports)

## Verification

```bash
bun run --cwd apps/web typecheck

# With all services running:
# 1. Create a cast via compose
# 2. Verify CastCard shows body, timestamp, tag pills
# 3. Click pin star → optimistic update, then server confirm
# 4. Click body → navigate to /cast/:id
# 5. Click Edit → textarea appears with body pre-filled
# 6. Modify text → Cmd+Enter → body updates, "(edited)" appears
# 7. Click Delete → navigates to /
```
