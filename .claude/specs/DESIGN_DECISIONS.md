# Design Decisions

## Decision 1: JWT Validation Boundary

### Context

In a microservice architecture, JWT validation can live at different layers. The casts service
needs to be protected from unauthenticated callers. Two viable approaches exist.

### Options

| Criteria | Option A: Per-service validation | Option B: BFF validates, services trust |
|----------|----------------------------------|----------------------------------------|
| Security isolation | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| Latency | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ |
| Simplicity | ⭐⭐ | ⭐⭐⭐⭐⭐ |
| Single secret surface | ⭐⭐ | ⭐⭐⭐⭐⭐ |
| Casts service complexity | ⭐⭐ | ⭐⭐⭐⭐⭐ |

**Option A: Per-service validation**
- Pros: Each service is independently secure; compromised BFF cannot masquerade as user
- Cons: `MONOLOGUE_JWT_SECRET` must be present in every service's env; auth middleware duplicated
  across Rust crates; adds latency to every request

**Option B: BFF validates, services trust (network-level)**
- Pros: Auth logic in one place (the BFF); casts service is simpler; `JWT_SECRET` never leaves
  auth + BFF; services bind to `127.0.0.1` so only the BFF can reach them
- Cons: BFF is a single point of trust — if it's compromised, all downstream services are exposed

### Decision

**Chosen: Option B — BFF validates, services trust**

Rationale: Monologue is single-user, self-hosted, and all services run on the same host. The
`127.0.0.1`-only binding provides network-level isolation equivalent to an internal VPC. The
codebase complexity reduction (no auth middleware in the casts service) is significant for a
small project. If services ever move to separate hosts, per-service validation should be added.

### Implementation Rule

The casts service (`apps/casts/`) has no JWT validation middleware. It accepts all inbound
connections. Both Rust services bind exclusively to `127.0.0.1`. Only the BFF (`apps/web/`)
contains JWT verification logic.

---

## Decision 2: Session Revocation Strategy (Whitelist vs Blocklist)

### Context

Real server-side logout (SPEC-05) requires tracking which tokens are no longer valid.
Two common patterns exist: a **whitelist** (store active sessions; logout deletes the row)
and a **blocklist** (store revoked JTIs; logout inserts a row).

### Options

| Criteria | Option A: Session whitelist | Option B: JWT blocklist |
|----------|-----------------------------|-------------------------|
| Storage growth | ⭐⭐⭐⭐⭐ (bounded by TTL) | ⭐⭐⭐ (grows until pruned) |
| Lookup semantics | ⭐⭐⭐⭐⭐ (row exists = active) | ⭐⭐⭐ (row exists = revoked) |
| Cleanup complexity | ⭐⭐⭐⭐ (prune expired on login) | ⭐⭐⭐ (requires scheduled prune) |
| Race condition risk | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| Single-user fit | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ |

**Option A: Whitelist (chosen)**
- Login: `INSERT INTO sessions (jti, expires_at)`
- Logout: `DELETE FROM sessions WHERE jti = ?`
- Validation: `SELECT jti FROM sessions WHERE jti = ? AND expires_at > now()`
- Cleanup: `DELETE FROM sessions WHERE expires_at < now()` (on each login)

**Option B: Blocklist**
- Login: issues JWT, nothing stored
- Logout: `INSERT INTO revoked_tokens (jti, revoked_at)`
- Validation: `SELECT jti FROM revoked_tokens WHERE jti = ?` (absence = valid)
- Cleanup: scheduled cron or TTL-based deletion

### Decision

**Chosen: Option A — Session whitelist**

Rationale: The whitelist is a natural fit for a single-user app. Storage is bounded: at most
one active session exists at a time (single user). The lookup semantics (`row exists = valid`)
are intuitive and remove the need for a background cleanup job. Expired sessions are cleaned up
eagerly on each login call.

### Implementation Rule

`apps/auth/migrations/0001_init.sql` creates a `sessions` table with `jti` and `expires_at`.
Logout is a `DELETE`. The introspection endpoint (`GET /sessions/:jti`) uses
`expires_at > datetime('now')` so an expired-but-not-deleted session is correctly rejected.

---

## Decision 3: Database Topology

### Context

Three services need persistent state. Options range from a single shared SQLite file to fully
independent databases per service.

### Options

| Criteria | Option A: Shared SQLite | Option B: Separate SQLite per service |
|----------|------------------------|--------------------------------------|
| Microservice isolation | ⭐ | ⭐⭐⭐⭐⭐ |
| Operational simplicity | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| Schema coupling risk | ⭐ | ⭐⭐⭐⭐⭐ |
| Independent deploy | ⭐⭐ | ⭐⭐⭐⭐⭐ |
| SQLite write contention | ⭐⭐ | ⭐⭐⭐⭐⭐ |

**Option A: Shared SQLite**
- Pros: One file to manage and back up
- Cons: Services are coupled at the storage layer; schema migrations affect all services;
  SQLite's single-writer model means concurrent writes from two processes contend

**Option B: Separate SQLite per service**
- Pros: True microservice isolation; each service owns and evolves its schema independently;
  no write contention between services (each process is the sole writer of its file)
- Cons: Two `.db` files to back up; slightly more Dockervolume configuration

### Decision

**Chosen: Option B — Separate SQLite per service**

Rationale: SQLite is lightweight enough that two files add negligible operational overhead.
The isolation benefit (independent migrations, no cross-service write contention) is material
even at small scale. `auth.db` holds only `sessions`; `casts.db` holds `casts`, `tags`, and
the FTS5 virtual table. Neither service ever reads the other's database.

### Implementation Rule

`apps/auth/` reads `MONOLOGUE_AUTH_DB_PATH` (defaults to `./auth.db`).
`apps/casts/` reads `MONOLOGUE_CASTS_DB_PATH` (defaults to `./casts.db`).
No cross-service DB access ever occurs.

---

## Decision 4: Cargo Workspace vs Independent Crates

### Context

Two Rust services (`auth`, `casts`) live under `apps/`. Cargo supports workspace mode
(shared `Cargo.lock`, shared target dir, unified `cargo build` from root) or fully independent
crates with their own `Cargo.toml`.

### Options

| Criteria | Option A: Cargo workspace | Option B: Independent crates |
|----------|--------------------------|------------------------------|
| Build caching | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ |
| Dependency deduplication | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ |
| Turbo integration complexity | ⭐⭐ | ⭐⭐⭐⭐⭐ |
| Blast radius of dep changes | ⭐⭐ | ⭐⭐⭐⭐⭐ |
| Setup overhead | ⭐⭐⭐ | ⭐⭐⭐⭐⭐ |
| Fit with Turborepo model | ⭐⭐ | ⭐⭐⭐⭐⭐ |

**Option A: Cargo workspace**
- Pros: Shared `Cargo.lock`, shared `target/` dir (faster incremental builds), unified
  `cargo test --workspace`, deduplication of shared crates
- Cons: A breaking change in a shared dependency affects both services simultaneously;
  Turborepo task granularity requires workarounds; workspace root `Cargo.toml` adds
  a file that doesn't map to any Turborepo package

**Option B: Independent crates (chosen)**
- Pros: Each Rust service is a self-contained Turborepo package with its own `package.json`
  shim; no shared `Cargo.lock` to conflict; Turborepo handles caching at the task level;
  adding a third Rust service later requires no workspace restructuring
- Cons: Shared dependencies (e.g., `serde`, `tokio`) are compiled independently per crate
  (mitigated by Turborepo remote caching and the fact there are only two Rust services)

### Decision

**Chosen: Option B — Independent crates**

Rationale: Turborepo is the monorepo orchestrator for this project. It operates on `package.json`
workspaces; a Cargo workspace creates a parallel, partially overlapping dependency graph that
Turborepo cannot reason about. Independent crates integrate cleanly with the Turbo task model
(each `apps/{service}/package.json` shim declares its own `dev`/`build`/`check` scripts).
The compile-time cost is acceptable for two small services.

### Implementation Rule

Each Rust service has its own `Cargo.toml` at `apps/{service}/Cargo.toml`. There is no
`Cargo.toml` at the repository root and no `[workspace]` declaration anywhere. Services are
built independently via `cargo build --manifest-path apps/{service}/Cargo.toml`.
