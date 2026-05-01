# SPEC-13: Keyboard Shortcuts + Synthwave Styling

## Context

Monologue is keyboard-first. This spec adds the remaining keyboard shortcuts that don't live
inside individual components (`Cmd+Enter` and `Esc` are already handled by `Compose` and edit
views), centralises all color and typography values into CSS custom properties, and applies the
synthwave / terminal-noir aesthetic throughout the UI.

## Prerequisites

- SPEC-10 complete (`Compose` component exists with `Cmd+Enter`/`Esc`)
- SPEC-11 complete (`CastCard`, `SingleCast` exist)
- SPEC-12 complete (`SearchBar` handles `/` shortcut)

## Deliverables

| File | Purpose |
|------|---------|
| `apps/web/src/client/hooks/useKeyboard.ts` | `P` shortcut for pin on focused cast |
| `apps/web/src/client/styles/tokens.css` | All CSS custom property design tokens |
| `apps/web/src/client/styles/global.css` | Reset, typography, layout, and component styles |
| `apps/web/src/client/main.tsx` | Updated: import `tokens.css` and `global.css` |

## Content Specification

### Keyboard shortcut inventory

| Key | Where handled | Action |
|-----|--------------|--------|
| `Cmd+Enter` | `Compose.tsx` | Submit compose |
| `Cmd+Enter` | `SingleCast.tsx` edit | Save edit |
| `Esc` | `Compose.tsx` | Clear compose textarea |
| `Esc` | `SingleCast.tsx` edit | Cancel edit |
| `/` | `SearchBar.tsx` | Focus search input |
| `P` | `useKeyboard.ts` | Toggle pin on `data-focused` cast card |

### `apps/web/src/client/hooks/useKeyboard.ts`

The `P` shortcut pins/unpins the cast card that currently has keyboard focus. Cast cards
receive a `tabIndex={0}` and a `data-cast-id` attribute. The hook listens globally for `P`
and identifies the focused card.

```typescript
import { useEffect } from 'react';
import { pinCast } from '../api/casts';
import { useQueryClient } from '@tanstack/react-query';

export function useGlobalKeyboard() {
  const queryClient = useQueryClient();

  useEffect(() => {
    async function handler(e: KeyboardEvent) {
      const active = document.activeElement;
      if (!active) return;

      // Skip if typing in a text field
      if (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT') return;

      if (e.key === 'p' || e.key === 'P') {
        const castId = (active as HTMLElement).dataset['castId'];
        if (!castId) return;
        e.preventDefault();
        try {
          await pinCast(castId);
          queryClient.invalidateQueries({ queryKey: ['casts'] });
        } catch {
          // noop — optimistic update handled by CastCard
        }
      }
    }

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [queryClient]);
}
```

Update `CastCard.tsx` to add `tabIndex={0}` and `data-cast-id={cast.id}` to the `<article>`:

```typescript
<article
  className="cast-card"
  data-pinned={optimisticPinned}
  data-cast-id={cast.id}
  tabIndex={0}
>
```

Mount `useGlobalKeyboard()` in `apps/web/src/client/main.tsx` or a top-level layout component.

### `apps/web/src/client/styles/tokens.css`

```css
:root {
  /* Background layers */
  --bg-base:       #0d0d0f;
  --bg-surface:    #13131a;
  --bg-elevated:   #1a1a24;
  --bg-overlay:    #22222e;

  /* Accent — electric violet (primary) */
  --accent-primary:       #b14aed;
  --accent-primary-dim:   #7a33a8;
  --accent-primary-glow:  rgba(177, 74, 237, 0.25);

  /* Accent — cyan (secondary / interactive) */
  --accent-secondary:     #00ffe7;
  --accent-secondary-dim: #00b8a9;

  /* Text */
  --text-primary:   #e8e8f0;
  --text-secondary: #8888aa;
  --text-muted:     #555577;
  --text-danger:    #ff4466;

  /* Border */
  --border-subtle:  #2a2a3a;
  --border-focus:   #b14aed;

  /* Typography */
  --font-mono: 'JetBrains Mono', 'Fira Code', 'Cascadia Code', ui-monospace, monospace;
  --font-sans: 'Inter', system-ui, -apple-system, sans-serif;

  --text-xs:   0.75rem;
  --text-sm:   0.875rem;
  --text-base: 1rem;
  --text-lg:   1.125rem;
  --text-xl:   1.25rem;

  /* Spacing */
  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 0.75rem;
  --space-4: 1rem;
  --space-6: 1.5rem;
  --space-8: 2rem;

  /* Radius */
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 12px;

  /* Transitions */
  --transition-fast: 120ms ease;
  --transition-base: 200ms ease;
}
```

### `apps/web/src/client/styles/global.css`

```css
@import './tokens.css';

*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

html, body, #root {
  height: 100%;
}

body {
  background-color: var(--bg-base);
  color: var(--text-primary);
  font-family: var(--font-sans);
  font-size: var(--text-base);
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
}

/* ── Login ──────────────────────────────────────────────── */
.login-page {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100%;
  padding: var(--space-8);
}

.login-page h1 {
  font-family: var(--font-mono);
  font-size: var(--text-xl);
  color: var(--accent-primary);
  letter-spacing: 0.15em;
  margin-bottom: var(--space-6);
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  width: 100%;
  max-width: 320px;
}

.login-form input {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  font-size: var(--text-sm);
  padding: var(--space-3) var(--space-4);
  outline: none;
  transition: border-color var(--transition-fast);
}

.login-form input:focus {
  border-color: var(--border-focus);
  box-shadow: 0 0 0 3px var(--accent-primary-glow);
}

.login-error {
  color: var(--text-danger);
  font-size: var(--text-sm);
}

/* ── Buttons ────────────────────────────────────────────── */
button {
  cursor: pointer;
  font-family: inherit;
  font-size: var(--text-sm);
  border: none;
  border-radius: var(--radius-sm);
  transition: opacity var(--transition-fast);
}

button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* ── Stream page ────────────────────────────────────────── */
.page-stream {
  max-width: 640px;
  margin: 0 auto;
  padding: var(--space-4);
}

.page-stream__header {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding-bottom: var(--space-4);
  border-bottom: 1px solid var(--border-subtle);
  margin-bottom: var(--space-4);
}

.page-stream__wordmark {
  font-family: var(--font-mono);
  color: var(--accent-primary);
  font-size: var(--text-lg);
  font-weight: 700;
  letter-spacing: 0.1em;
  white-space: nowrap;
}

/* ── Compose ────────────────────────────────────────────── */
.compose {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  padding: var(--space-4);
  margin-bottom: var(--space-6);
}

.compose__textarea {
  width: 100%;
  background: transparent;
  border: none;
  color: var(--text-primary);
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  resize: none;
  outline: none;
  line-height: 1.7;
}

.compose__footer {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: var(--space-3);
  margin-top: var(--space-3);
}

.compose__counter {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--text-muted);
}

.compose__counter--over {
  color: var(--text-danger);
}

.compose__submit {
  background: var(--accent-primary);
  color: #fff;
  font-weight: 600;
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-sm);
}

.compose__submit:hover:not(:disabled) {
  opacity: 0.85;
}

/* ── Cast card ──────────────────────────────────────────── */
.cast-card {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: var(--space-4);
  margin-bottom: var(--space-3);
  transition: border-color var(--transition-fast);
  outline: none;
}

.cast-card:focus-visible {
  border-color: var(--border-focus);
  box-shadow: 0 0 0 3px var(--accent-primary-glow);
}

.cast-card[data-pinned="true"] {
  border-color: var(--accent-primary-dim);
}

.cast-card__body-link {
  color: var(--text-primary);
  text-decoration: none;
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  line-height: 1.7;
  display: block;
  white-space: pre-wrap;
  word-break: break-word;
}

.cast-card__footer {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-top: var(--space-3);
  flex-wrap: wrap;
}

.cast-card__timestamp {
  font-size: var(--text-xs);
  color: var(--text-muted);
  font-family: var(--font-mono);
}

.cast-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
}

.cast-card__tag {
  background: var(--bg-elevated);
  color: var(--accent-secondary);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  padding: 2px var(--space-2);
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
}

.cast-card__tag:hover {
  border-color: var(--accent-secondary-dim);
}

.cast-card__actions {
  display: flex;
  gap: var(--space-2);
  margin-left: auto;
  opacity: 0;
  transition: opacity var(--transition-fast);
}

.cast-card:hover .cast-card__actions,
.cast-card:focus-within .cast-card__actions {
  opacity: 1;
}

.cast-card__action {
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--text-sm);
  padding: var(--space-1);
  border-radius: var(--radius-sm);
}

.cast-card__action:hover {
  color: var(--text-primary);
  background: var(--bg-elevated);
}

.cast-card__action--danger:hover {
  color: var(--text-danger);
}

/* ── Search bar ─────────────────────────────────────────── */
.search-bar {
  position: relative;
  flex: 1;
}

.search-bar__input {
  width: 100%;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  font-size: var(--text-sm);
  font-family: var(--font-mono);
  padding: var(--space-2) var(--space-3);
  outline: none;
  transition: border-color var(--transition-fast);
}

.search-bar__input:focus {
  border-color: var(--border-focus);
  box-shadow: 0 0 0 3px var(--accent-primary-glow);
}

.search-bar__clear {
  position: absolute;
  right: var(--space-2);
  top: 50%;
  transform: translateY(-50%);
  background: transparent;
  color: var(--text-muted);
  font-size: var(--text-xs);
  padding: var(--space-1);
}
```

### Updated `apps/web/src/client/main.tsx` — import styles

```typescript
import './styles/tokens.css';
import './styles/global.css';
```

## Acceptance Criteria

- [ ] `Cmd+Enter` in compose submits the cast — no mouse required
- [ ] `Esc` in compose clears the textarea
- [ ] Pressing `/` (when not in a text input) focuses the search bar
- [ ] Pressing `P` while a cast card is keyboard-focused toggles its pin state
- [ ] All color values in component CSS use `var(--…)` tokens — no hardcoded hex values outside `tokens.css`
- [ ] `grep -r '#[0-9a-fA-F]\{3,6\}' apps/web/src/client --include='*.tsx' --include='*.ts'` returns 0 matches
- [ ] Background color of the page is `#0d0d0f` (`--bg-base`)
- [ ] Compose submit button color is `#b14aed` (`--accent-primary`)
- [ ] `bun run --cwd apps/web typecheck` exits 0

## Dependencies

- SPEC-10 (`Compose` with `Cmd+Enter`/`Esc`)
- SPEC-11 (`CastCard` with `tabIndex` and `data-cast-id`)
- SPEC-12 (`SearchBar` with `/` focus handler)

## Verification

```bash
# Confirm no hardcoded hex colors in component files
grep -r '#[0-9a-fA-F]\{3,6\}' apps/web/src/client \
  --include='*.tsx' --include='*.ts' \
  --exclude-dir=styles

# Type check
bun run --cwd apps/web typecheck

# Visual check with all services running:
# - Page background is near-black (#0d0d0f)
# - Compose submit is violet (#b14aed)
# - Tags appear in cyan (#00ffe7)
# - Cast cards have visible glow on focus (Vim-style navigation: Tab to focus)
# - Press P while card is focused → pin toggles
```
