#!/usr/bin/env bash
# Monologue smoke test — service layer (curl-based)
# Usage: ./smoke-test.sh <your-password>
#
# Requires: curl, jq
# Services must already be running (see smoke-test.md for startup commands).

set -euo pipefail

PASSWORD="${1:-}"
USERNAME="${MONOLOGUE_USERNAME:-nick}"

# ── Colours ───────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
RESET='\033[0m'

PASS=0
FAIL=0

pass() { echo -e "  ${GREEN}✓${RESET} $1"; ((PASS++)); }
fail() { echo -e "  ${RED}✗${RESET} $1"; ((FAIL++)); }
section() { echo -e "\n${CYAN}${BOLD}── $1${RESET}"; }

assert_eq() {
  local label="$1" got="$2" want="$3"
  if [[ "$got" == "$want" ]]; then
    pass "$label (got: $got)"
  else
    fail "$label (want: $want, got: $got)"
  fi
}

assert_not_empty() {
  local label="$1" val="$2"
  if [[ -n "$val" && "$val" != "null" ]]; then
    pass "$label"
  else
    fail "$label (got empty/null)"
  fi
}

# ── Preflight ─────────────────────────────────────────────
if [[ -z "$PASSWORD" ]]; then
  echo -e "${RED}Usage: $0 <password>${RESET}"
  echo "  Password is required to obtain a JWT for cast tests."
  exit 1
fi

for cmd in curl jq; do
  if ! command -v "$cmd" &>/dev/null; then
    echo -e "${RED}Missing dependency: $cmd${RESET}"
    exit 1
  fi
done

# ── 1. Health checks ──────────────────────────────────────
section "1. Health checks"

for port in 4241 4242 4243; do
  status=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:${port}/health")
  assert_eq "Port ${port} /health" "$status" "200"
done

# ── 2. Auth flow ──────────────────────────────────────────
section "2. Auth flow"

bad_status=$(curl -s -o /dev/null -w "%{http_code}" -X POST http://127.0.0.1:4243/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"wrong","password":"wrong"}')
assert_eq "Bad credentials → 401" "$bad_status" "401"

TOKEN=$(curl -s -X POST http://127.0.0.1:4243/api/auth/login \
  -H 'Content-Type: application/json' \
  -d "{\"username\":\"${USERNAME}\",\"password\":\"${PASSWORD}\"}" | jq -r '.token // empty')
assert_not_empty "Good credentials → JWT" "$TOKEN"

if [[ -z "$TOKEN" || "$TOKEN" == "null" ]]; then
  echo -e "\n${RED}Cannot continue: login failed. Check USERNAME and PASSWORD.${RESET}"
  exit 1
fi

# ── 3. Unauthenticated request ────────────────────────────
section "3. Auth guard on /api/casts"

unauthed=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:4243/api/casts)
assert_eq "No token → 401" "$unauthed" "401"

# ── 4. Cast CRUD ──────────────────────────────────────────
section "4. Cast CRUD"

CREATE_RESP=$(curl -s -X POST http://127.0.0.1:4243/api/casts \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"body":"smoke test cast #rust #bun"}')
CAST_ID=$(echo "$CREATE_RESP" | jq -r '.id // empty')
assert_not_empty "POST /api/casts → cast ID" "$CAST_ID"

create_status=$(echo "$CREATE_RESP" | jq -r '.body // empty')
assert_not_empty "Created cast has body" "$create_status"

tags_len=$(echo "$CREATE_RESP" | jq '.tags | length')
assert_eq "Tags parsed correctly (2 tags)" "$tags_len" "2"

list_resp=$(curl -s -H "Authorization: Bearer $TOKEN" http://127.0.0.1:4243/api/casts)
list_len=$(echo "$list_resp" | jq '.casts | length')
[[ "$list_len" -ge 1 ]] \
  && pass "GET /api/casts → non-empty list ($list_len casts)" \
  || fail "GET /api/casts → expected ≥1 cast, got $list_len"

get_status=$(curl -s -o /dev/null -w "%{http_code}" \
  -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:4243/api/casts/$CAST_ID")
assert_eq "GET /api/casts/:id → 200" "$get_status" "200"

fts_len=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:4243/api/casts?q=smoke" | jq '.casts | length')
[[ "$fts_len" -ge 1 ]] \
  && pass "FTS search ?q=smoke → ≥1 result" \
  || fail "FTS search ?q=smoke → expected ≥1, got $fts_len"

tag_len=$(curl -s -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:4243/api/casts?tag=bun" | jq '.casts | length')
[[ "$tag_len" -ge 1 ]] \
  && pass "Tag filter ?tag=bun → ≥1 result" \
  || fail "Tag filter ?tag=bun → expected ≥1, got $tag_len"

pin1=$(curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:4243/api/casts/$CAST_ID/pin" | jq -r '.pinned')
assert_eq "First pin toggle → true" "$pin1" "true"

pin2=$(curl -s -X POST -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:4243/api/casts/$CAST_ID/pin" | jq -r '.pinned')
assert_eq "Second pin toggle → false" "$pin2" "false"

update_resp=$(curl -s -X PATCH \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"body":"edited cast #void"}' \
  "http://127.0.0.1:4243/api/casts/$CAST_ID")
updated_body=$(echo "$update_resp" | jq -r '.body // empty')
edited_at=$(echo "$update_resp" | jq -r '.edited_at // empty')
updated_tags=$(echo "$update_resp" | jq -r '.tags[0] // empty')
assert_eq "PATCH body updated" "$updated_body" "edited cast #void"
assert_not_empty "PATCH sets edited_at" "$edited_at"
assert_eq "PATCH re-parses tags" "$updated_tags" "void"

delete_status=$(curl -s -o /dev/null -w "%{http_code}" \
  -X DELETE -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:4243/api/casts/$CAST_ID")
assert_eq "DELETE → 204" "$delete_status" "204"

gone_status=$(curl -s -o /dev/null -w "%{http_code}" \
  -H "Authorization: Bearer $TOKEN" \
  "http://127.0.0.1:4243/api/casts/$CAST_ID")
assert_eq "GET after DELETE → 404" "$gone_status" "404"

# ── 5. Session revocation ─────────────────────────────────
section "5. Session revocation"

logout_status=$(curl -s -o /dev/null -w "%{http_code}" \
  -X POST -H "Authorization: Bearer $TOKEN" \
  http://127.0.0.1:4243/api/auth/logout)
assert_eq "POST /api/auth/logout → 204" "$logout_status" "204"

revoked_status=$(curl -s -o /dev/null -w "%{http_code}" \
  -H "Authorization: Bearer $TOKEN" \
  http://127.0.0.1:4243/api/casts)
assert_eq "Revoked token → 401" "$revoked_status" "401"

# ── Summary ───────────────────────────────────────────────
echo -e "\n${BOLD}────────────────────────────────${RESET}"
TOTAL=$((PASS + FAIL))
if [[ "$FAIL" -eq 0 ]]; then
  echo -e "${GREEN}${BOLD}All ${TOTAL} checks passed.${RESET}"
else
  echo -e "${RED}${BOLD}${FAIL} of ${TOTAL} checks failed.${RESET}"
fi

echo -e "\n${YELLOW}Browser tests (steps 5–9) require manual validation.${RESET}"
echo -e "See ${BOLD}smoke-test.md${RESET} for the full checklist.\n"

[[ "$FAIL" -eq 0 ]]
