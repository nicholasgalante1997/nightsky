# Smoke Test — Monologue

Run `./smoke-test.sh <your-password>` for automated service-layer validation.
Steps 5–9 require a browser and are documented below.

---

## Prerequisites

All three services must be running. Open three terminals:

```bash
# Terminal 1
cargo run --manifest-path apps/auth/Cargo.toml

# Terminal 2
cargo run --manifest-path apps/casts/Cargo.toml

# Terminal 3
cd apps/web && bun run dev
```

---

## 1. Health checks

```bash
curl -s http://127.0.0.1:4241/health | jq .
curl -s http://127.0.0.1:4242/health | jq .
curl -s http://127.0.0.1:4243/health | jq .
```

**Expected:** All three return `{"status":"ok"}`.

---

## 2. Auth flow (direct + via BFF)

```bash
# Bad credentials → 401
curl -s -X POST http://127.0.0.1:4243/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"wrong","password":"wrong"}' | jq .

# Good credentials → JWT
TOKEN=$(curl -s -X POST http://127.0.0.1:4243/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"nick","password":"<your-password>"}' | jq -r .token)

echo $TOKEN
```

**Expected:** First call returns an error body with HTTP 401. Second returns a three-segment JWT string.

---

## 3. Cast CRUD via BFF

```bash
# Unauthenticated → 401
curl -o /dev/null -w "%{http_code}\n" http://127.0.0.1:4243/api/casts

# Create
ID=$(curl -s -X POST http://127.0.0.1:4243/api/casts \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"body":"smoke test cast #rust #bun"}' | jq -r .id)
echo "Created: $ID"

# List
curl -s -H "Authorization: Bearer $TOKEN" \
  http://127.0.0.1:4243/api/casts | jq '{count: (.casts | length), next_cursor}'

# Get single
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:4243/api/casts/$ID" | jq '{id, body, tags, pinned}'

# FTS search
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:4243/api/casts?q=smoke" | jq '.casts | length'

# Tag filter
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:4243/api/casts?tag=bun" | jq '.casts | length'

# Pin → true
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:4243/api/casts/$ID/pin" | jq .pinned

# Pin → false
curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:4243/api/casts/$ID/pin" | jq .pinned

# Update
curl -s -X PATCH -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"body":"edited cast #void"}' \
  "http://127.0.0.1:4243/api/casts/$ID" | jq '{body, tags, edited_at}'

# Delete → 204
curl -o /dev/null -w "%{http_code}\n" \
  -X DELETE -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:4243/api/casts/$ID"

# Confirm gone → 404
curl -o /dev/null -w "%{http_code}\n" \
  -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:4243/api/casts/$ID"
```

**Expected (in order):** `401`, valid ID, casts list, `≥1`, `≥1`, `true`, `false`, updated body with `["void"]` tags, `204`, `404`.

---

## 4. Session revocation

```bash
curl -o /dev/null -w "%{http_code}\n" \
  -X POST -H "Authorization: Bearer $TOKEN" \
  http://127.0.0.1:4243/api/auth/logout

# Token is revoked — should now 401
curl -o /dev/null -w "%{http_code}\n" \
  -H "Authorization: Bearer $TOKEN" \
  http://127.0.0.1:4243/api/casts
```

**Expected:** `204`, then `401`.

---

## 5. Browser UI — open `http://localhost:5173`

### 5a. Auth guard
- Open a private window (no `localStorage`)
- Navigate to `/` → redirects to `/login`
- Navigate to `/cast/fake-id` → redirects to `/login`

### 5b. Login page appearance
- Background is jet black (`#000000`)
- "Monologue" wordmark is azure (`#3a86ff`)
- Button hover color shifts to rose (`#ff006e`)

### 5c. Login flow
- Submit wrong credentials → "Invalid username or password." error appears
- Submit button is disabled while the request is in-flight
- Submit correct credentials → redirects to `/`
- In browser console: `localStorage.getItem('monologue_token')` returns a JWT string

### 5d. Redirect when already authed
- With a valid token in `localStorage`, navigate to `/login` → redirects to `/`

---

## 6. Stream page

### 6a. Compose box
- Type a body — character counter decrements from 500
- Type 501+ characters — counter turns red, "Cast" button disables
- Press `Esc` — textarea clears
- Press `Cmd+Enter` (or `Ctrl+Enter`) — cast posts and appears at the top without a page reload

### 6b. Infinite scroll
- With 31+ casts, scroll to the bottom → next page loads automatically

---

## 7. Cast card interactions

- **Hover** — action icons appear (`✎`, `☆`, `✕`)
- **Click `☆`** — optimistically flips to `★`, card border turns violet
- **Tab to focus a card** — azure focus ring appears; press `P` → pin toggles
- **Click a tag pill** (e.g. `#rust`) → "Filtering by #rust" badge appears; feed filters
- **Click `✕` on badge** → full feed returns
- **Click `✕` action** on a card → card disappears from feed

---

## 8. Search bar

- Type a search term — feed updates after ~300ms (confirm no requests fire during active typing via Network tab)
- Press `/` (while not in a text field) — search input gains focus
- Clear search → full feed returns
- With a tag filter active, type a search → tag filter clears

---

## 9. Single cast view (`/cast/:id`)

- Click a cast body → navigates to `/cast/:id`
- Click "Edit" → textarea appears pre-filled
- Press `Esc` → edit cancels, body unchanged
- Modify text + press `Cmd+Enter` → body saves, `(edited)` marker appears
- Click "Delete" → navigates to `/`, cast removed from feed
- Click "← Back" → returns to stream

---

## 10. (Optional) Docker Compose

```bash
docker compose build 2>&1 | tail -5
docker compose up -d
sleep 10
curl -f http://localhost:4243/health
# Ports 4241 and 4242 should NOT be reachable from host:
curl http://localhost:4241/health  # expect connection refused
curl http://localhost:4242/health  # expect connection refused
docker compose down
```
