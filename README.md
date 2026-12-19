# `kcpalantir-dashboard`

Zero-token, read-only, zero-PII spatial monitoring dashboard for `kcpalantir.tech`.

## Architecture

- **Dedicated repo (Carbon `MF-05`):** Zero coupling to `lifecycle-platform` `ap-deliver` / `build.lock`.
- **Declarative registries (`content/`):**
  - `content/nodes.json` — 16 architectural nodes, coordinates, prose, CLI copy snippets, `terms[]`, `tour_order`, `{{path|fmt|fallback}}` bindings, declarative `statusRules`
  - `content/edges.json` — 26 typed `{from, to, proto, kind}` edges
  - `content/glossary.json` — 43 literal Korean technical terms + host examples + `related[]`
  - `content/scenarios.json` — `S1`–`S6` interactive step flows
  - `content/banned-metaphors.json` — Hangul word-boundary metaphor lint (`SF-05`)
  - `content/snapshot.fallback.json` — sanitized offline fallback snapshot
- **Zero-import IIFE engine (`src/`):** Registers on `window.KC` (`MF-07`), safe template/status evaluator (zero `eval`/`new Function`), `redirect: 'manual'` Cloudflare Access expiry detection (`SF-01`), Opus S3 counter-metric-paired KPIs only.
- **Pinned schema (`schemas/lifecycle-arch-snapshot-v1.schema.json`):** `additionalProperties: false` at every level; shared bit-for-bit with `lifecycle-platform`.
- **Cloudflare Worker (`worker/`):** Strict CSP/HSTS/noindex headers, `GET /api/v1/snapshot` (`private, no-store`), `POST /_internal/ingest` protected by Cloudflare Access Service Auth + timestamp skew (`<=60s`) + Web Crypto constant-time HMAC-SHA256 (`SF-01`/`SF-06`).

## Build & Verify (Zero npm / Zero CDN)

```bash
python3 scripts/build-dashboard.py
for f in src/*.js dist/web/app.js worker/src/index.js; do node --check "$f"; done
node worker/test_worker.mjs
```

Emits two outputs from one source:
- `dist/web/` (`index.html`, `app.js`, `styles.css`, `snapshot.fallback.json`)
- `dist/kc-01-orbital-diorama-globe.html` (single self-contained offline HTML)

## Phase 1b Handoff (Owner 1-Time Setup)

1. Create Cloudflare Access app on `kcpalantir.tech/*` (owner Passkey/OTP Allow, default Deny) and a Service Auth policy scoped to `kcpalantir.tech/_internal/ingest`.
2. Provision Workers KV namespace and replace `REPLACE_IN_PHASE_1B_KV_NAMESPACE_ID` in `worker/wrangler.jsonc`.
3. Set `INGEST_HMAC_SECRET` via `wrangler secret put INGEST_HMAC_SECRET`, deploy Worker, and store matching creds in `/etc/agent-platform/kcpalantir-push.env` (`0600 root:root`).
