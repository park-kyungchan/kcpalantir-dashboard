# `kcpalantir-dashboard`

Zero-token, read-only, zero-PII 4-deck Ontology architecture observatory for `kcpalantir.tech`.

## Architecture

- **Dedicated repo:** Zero coupling to `lifecycle-platform` `ap-deliver` / `build.lock`.
- **Declarative registries (`content/`):**
  - `content/nodes.json` — **21** architectural nodes across 4 decks (`L4` Control 5, `L3` Ontology 5, `L2` Compute/Guard 6, `L1` Storage/30 TiB Cold Offload 5), coordinates, prose, CLI copy snippets, `terms[]`, `tour_order`, `{{path|fmt|fallback}}` bindings (a value the snapshot does not hold shows as `미측정`, never as its fallback, but for `-`; `ontology_schema.schema_freeze_until` is `null` when not measured and `1970-01-01T00:00:00Z` when there is no freeze), declarative `statusRules`
  - `content/edges.json` — **40** typed `{from, to, proto, kind}` edges (26 baseline + 14 Ontology/Cold Offload)
  - `content/glossary.json` — **52** literal Korean technical terms + host examples + `related[]`
  - `content/scenarios.json` — **`S1`–`S7`** interactive step flows (`S7` = Ontology Decision-to-Action Loop)
  - `content/banned-metaphors.json` — Hangul word-boundary metaphor lint (`SF-05`)
  - `content/snapshot.fallback.json` — sanitized offline fallback snapshot (clearly labeled `OFFLINE FALLBACK`)
- **Zero-import IIFE engine (`src/`):** Registers on `window.KC`, centralized `KC.LAYERS` registry, canonical `work-criteria` ID with `legacyIds: ["work54-criteria"]`, non-object template guard, monotonic snapshot revision & exact SLA freshness adapter, `redirect: 'manual'` Cloudflare Access expiry detection, fail-closed render error banner.
- **Pinned schema (`schemas/lifecycle-arch-snapshot-v1.schema.json`):** `additionalProperties: false` at every level; shared bit-for-bit with `lifecycle-platform`.
- **Cloudflare Worker (`worker/`):** Strict CSP/HSTS/noindex headers, `GET /api/v1/snapshot` (`private, no-store`), `POST /_internal/ingest` protected by Cloudflare Access Service Auth + timestamp skew (`<=60s`) + Web Crypto constant-time HMAC-SHA256.
- **Alerts by LINE (`scheduled` in `worker/src/index.js`):** every minute a cron trigger reads the last snapshot and sends the owner a LINE push message when a class of failure opens and when it closes. `host`: no snapshot for more than 9 minutes (the host pushes one every 5), or a snapshot whose `alerts` is `null` because `ap watch` has no recent pass. A snapshot without the member `alerts` (a feed that does not report them yet) raises nothing but silence. `delivery`, `backup`, `disk`: the open `alerts` of the snapshot (`specs/ap/watch.md` R57 of `lifecycle-platform`). A class that opens again is told again at most once an hour, except a silent host, which is told at once. A class that cannot be judged, because the host is silent, is not reported as closed. A message holds the class, the unit, a code and the time of the snapshot, and nothing else. What was told is kept in KV (`alert_state_v1`), and a message that LINE does not accept is tried again the next minute.

## Build & Verify (Gates 1–7A)

```bash
set -o pipefail
npm ci --ignore-scripts   # locked ESLint (Gate 5b static scope checker) and Wrangler
python3 scripts/build-dashboard.py --verify-gate7 --require-browser --screenshot-dir artifacts/gate7
for f in src/*.js dist/web/app.js worker/src/index.js; do node --check "$f"; done
node worker/test_worker.mjs
```

Emits two outputs from one source (`dist/` is git-ignored; always deploy from a freshly verified `main` build):
- `dist/web/` (`index.html`, `app.js`, `styles.css`, `snapshot.fallback.json`)
- `dist/kc-01-orbital-diorama-globe.html` (single self-contained offline HTML)

## Deploy & Rollback (`worker/wrangler.jsonc`)

### Automated Deployment (Recommended — GitHub Actions)

`.github/workflows/deploy.yml` automatically runs Gates 1–7B and deploys `worker/wrangler.jsonc` (the `wrangler` of `package-lock.json`) on every `push` to `main` (and `workflow_dispatch`), using two GitHub Secrets (zero Cloudflare deploy keys stored on the VPS):

- `CLOUDFLARE_API_TOKEN`: Minimal custom Cloudflare API Token with ONLY:
  - `Account` → `Workers Scripts` → `Edit`
  - `Zone` → `Workers Routes` → `Edit` (scoped strictly to zone `kcpalantir.tech`)
- `CLOUDFLARE_ACCOUNT_ID`: Target Cloudflare account ID.

### Alert secrets (owner, once)

The Worker reads no state and sends nothing until both secrets exist. Run in `worker/` on a workstation signed in to Cloudflare; each command asks for its value:

```bash
npx wrangler secret put LINE_CHANNEL_ACCESS_TOKEN   # the Messaging API channel's access token
npx wrangler secret put LINE_TARGET_ID              # "Your user ID" of the LINE Developers console
```

To stop the messages, delete one of them: `npx wrangler secret delete LINE_TARGET_ID`.

### Manual Fallback & Rollback

Deploy from an authenticated workstation (NOT the logged-out VPS):

```bash
git pull --ff-only origin main
python3 scripts/build-dashboard.py --verify-gate7 --require-browser
cd worker && npx wrangler deploy
```

Rollback to the previous known-good Cloudflare Worker deployment:

```bash
cd worker && npx wrangler deployments list
cd worker && npx wrangler rollback
```
