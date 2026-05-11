# monologue-auth

Actix-web authentication service for the Monologues platform. Issues and validates JWTs for a single superuser — there is no user database or registration flow.

## Design

This service authenticates one hardcoded superuser. Credentials are stored entirely in environment variables:

- `MONOLOGUE_USERNAME` — the username you log in with
- `MONOLOGUE_PASSWORD_HASH` — a bcrypt hash of your password (not the password itself)

At login time the plaintext password arrives in the request body. `bcrypt::verify(plaintext, stored_hash)` confirms they match without the plaintext ever being stored anywhere on disk.

## Setup

### 1. Generate a password hash

Run the included helper binary once to produce the hash for your `.env`:

```sh
mise run gen-hash
# Password: <type your password>
# $2b$12$...  ← copy this value
```

The binary reads from stdin, hashes with bcrypt at the default cost factor (12), and prints the result. Run it once; discard it after populating `.env`.

### 2. Populate .env

Copy `.env.example` to `.env` and fill in all values:

```sh
cp .env.example .env
```

| Variable | Required | Default | Description |
|---|---|---|---|
| `MONOLOGUE_USERNAME` | yes | — | Login username |
| `MONOLOGUE_PASSWORD_HASH` | yes | — | bcrypt hash from `gen-hash` |
| `MONOLOGUE_JWT_SECRET` | yes | — | Secret used to sign JWTs (min 32 chars recommended) |
| `MONOLOGUE_AUTH_PORT` | no | `4241` | Port to listen on |
| `MONOLOGUE_AUTH_DB_PATH` | no | `./auth.db` | Path to the SQLite session database |
| `MONOLOGUE_JWT_TTL_DAYS` | no | `30` | JWT expiry in days |

### 3. Run

```sh
mise run dev      # cargo watch, reloads on save
mise run build    # release binary to target/release/
```

## API

All endpoints are on the configured port (default `4241`).

### `GET /health`

Returns `200` when the service is up.

```json
{ "status": "ok" }
```

### `POST /login`

Validates credentials and returns a signed JWT. Also inserts a session record and prunes expired sessions.

**Request**
```json
{ "username": "string", "password": "string" }
```

**Response `200`**
```json
{ "token": "<jwt>" }
```

**Response `401`** — username or password wrong (same response for both; no enumeration).

### `POST /logout`

Deletes a session by its JWT ID (`jti` claim), invalidating the token server-side.

**Request**
```json
{ "jti": "string" }
```

**Response `204`** — session deleted.

**Response `404`** — session not found or already expired.

### `GET /sessions/{jti}`

Checks whether a session is still active. Used by downstream services to validate tokens without re-parsing the JWT signature.

**Response `200`**
```json
{ "active": true }
```

**Response `404`** — session not found or expired.

## Token format

JWTs use HS256 signed with `MONOLOGUE_JWT_SECRET`. Claims:

| Claim | Type | Description |
|---|---|---|
| `sub` | string | Username |
| `jti` | string | Unique session ID (nanoid) |
| `iat` | unix timestamp | Issued at |
| `exp` | unix timestamp | Expires at (`iat + TTL_DAYS`) |

## Why bcrypt hash in .env and not a plaintext password

Storing the hash means a leaked `.env` file does not expose your password — an attacker would need to crack the bcrypt hash (cost 12, ~300ms per attempt) before they could log in. The plaintext password only exists in memory for the duration of a single `bcrypt::verify` call and is never written to disk.
