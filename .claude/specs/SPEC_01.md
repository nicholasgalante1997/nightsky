# SPEC-01: Monorepo Scaffold

## Context

Monologue is a three-service application (auth, casts, web) that must be orchestrated as a single
development unit. This spec creates the repository root: Turborepo task graph, tool pinning via
mise, root workspace manifest, and a combined `.env.example` that documents every environment
variable across all services.

## Prerequisites

None — this is the root of the dependency graph.

## Deliverables

| File | Purpose |
|------|---------|
| `turbo.json` | Task pipeline: `dev`, `build`, `check`, `typecheck` |
| `mise.toml` | Pin Bun and Rust toolchain versions |
| `package.json` | Root workspace manifest (Bun workspaces) |
| `.env.example` | Combined env documentation for all three services |

## Content Specification

### `turbo.json`

```json
{
  "$schema": "https://turborepo.com/schema.json",
  "tasks": {
    "dev": {
      "persistent": true,
      "cache": false
    },
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**", "target/release/**"]
    },
    "check": {
      "dependsOn": ["^check"]
    },
    "typecheck": {
      "dependsOn": ["^typecheck"]
    }
  }
}
```

### `mise.toml`

```toml
[tools]
rust = "1.87"
bun = "1.3"

[env]
CARGO_TERM_COLOR = "always"
```

### `package.json`

```json
{
  "name": "monologue",
  "private": true,
  "workspaces": ["apps/*"],
  "scripts": {
    "dev": "turbo dev",
    "build": "turbo build",
    "check": "turbo check",
    "typecheck": "turbo typecheck"
  },
  "devDependencies": {
    "turbo": "^2"
  }
}
```

### `.env.example`

```env
# ── Auth Service (:4241) ────────────────────────────────────────
MONOLOGUE_USERNAME=nick
MONOLOGUE_PASSWORD_HASH=$2b$12$...        # bcrypt hash of your password
MONOLOGUE_JWT_SECRET=<random-64-char-hex> # shared with BFF for signature verification
MONOLOGUE_JWT_TTL_DAYS=30
MONOLOGUE_AUTH_DB_PATH=./auth.db
MONOLOGUE_AUTH_PORT=4241

# ── Casts Service (:4242) ───────────────────────────────────────
MONOLOGUE_CASTS_DB_PATH=./casts.db
MONOLOGUE_CASTS_PORT=4242

# ── Web / BFF (:4243) ───────────────────────────────────────────
MONOLOGUE_JWT_SECRET=<same-as-above>      # used by BFF to verify JWT signatures
MONOLOGUE_AUTH_URL=http://127.0.0.1:4241
MONOLOGUE_CASTS_URL=http://127.0.0.1:4242
MONOLOGUE_WEB_PORT=4243
MONOLOGUE_STATIC_DIR=./dist              # Vite build output; only used in production
```

> Each `apps/{service}/.env.example` mirrors the subset of variables for that service.
> The root `.env.example` is for documentation; each service reads its own `.env` file.

### Directory structure after SPEC-01

```txt
monologue/
├── apps/             # created but empty — populated by SPEC-02 through SPEC-04
├── turbo.json
├── package.json
├── mise.toml
└── .env.example
```

## Acceptance Criteria

- [ ] `turbo.json` exists at repo root with `dev`, `build`, `check`, `typecheck` tasks defined
- [ ] `mise.toml` pins `rust = "1.87"` and `bun = "1.3"`
- [ ] `package.json` at root declares `"workspaces": ["apps/*"]`
- [ ] `.env.example` documents all variables for all three services with inline comments
- [ ] `bun install` at repo root exits 0
- [ ] `apps/` directory exists

## Dependencies

None.

## Verification

```bash
# Install deps
bun install

# Confirm workspace resolution
bun pm ls

# Confirm mise tool versions
mise install && mise current

# Confirm turbo is callable
bunx turbo --version
```
