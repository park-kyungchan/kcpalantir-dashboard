import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import worker from './src/index.js';

const SECRET = 'test-256bit-secret-value-for-local-unit-test-only';
const SNAP = fs.readFileSync(new URL('../content/snapshot.fallback.json', import.meta.url), 'utf8');
const TEAM_DOMAIN = 'https://example-team.cloudflareaccess.com';
const OWNER_AUD = 'owner-aud-123';
const MOBILE_AUD = 'mobile-aud-789';
const INGEST_AUD = 'ingest-aud-456';

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const PUB_JWK = { ...publicKey.export({ format: 'jwk' }), kid: 'test-kid-1', alg: 'RS256', use: 'sig' };

const b64u = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
function signJwt(payload, priv = privateKey, kid = 'test-kid-1') {
  const head = b64u({ alg: 'RS256', typ: 'JWT', kid });
  const body = b64u(payload);
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), priv).toString('base64url');
  return `${head}.${body}.${sig}`;
}

function makeEnv(overrides = {}) {
  const kv = new Map();
  // Like KV: a second write of one key within a second is refused. A test may set clock.ms.
  const clock = { ms: null };
  const written = new Map();
  const assetCalls = [];
  const env = {
    INGEST_HMAC_SECRET: SECRET,
    REQUIRE_CF_ACCESS_HEADER: 'true',
    CF_ACCESS_TEAM_DOMAIN: TEAM_DOMAIN,
    CF_ACCESS_OWNER_AUD: OWNER_AUD,
    CF_ACCESS_MOBILE_AUTH_MODE: 'shared',
    CF_ACCESS_INGEST_AUD: INGEST_AUD,
    MAX_INGEST_BYTES: '262144',
    MAX_CLOCK_SKEW_SECONDS: '60',
    __TEST_JWKS: [PUB_JWK],
    SNAPSHOT_KV: {
      get: async (k) => kv.get(k) ?? null,
      put: async (k, v) => {
        const ms = clock.ms ?? Date.now();
        if (written.has(k) && ms - written.get(k) < 1000) throw new Error('KV PUT failed: 429 Too Many Requests');
        written.set(k, ms);
        kv.set(k, v);
      }
    },
    ASSETS: {
      fetch: async (req) => {
        const u = new URL(req.url);
        assetCalls.push({ pathname: u.pathname, search: u.search, method: req.method });
        if (u.pathname === '/manifest.webmanifest') {
          return new Response(req.method === 'HEAD' ? null : '{"name":"kcpalantir.tech"}', {
            status: 200,
            headers: { 'Content-Type': 'application/octet-stream' }
          });
        }
        if (u.pathname === '/') {
          return new Response(req.method === 'HEAD' ? null : '<!doctype html><html>ok</html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' }
          });
        }
        return new Response('not found', { status: 404 });
      }
    },
    ...overrides
  };
  return { env, kv, clock, assetCalls };
}

function signHmac(ts, body) {
  return crypto.createHmac('sha256', SECRET).update(`${ts}.${body}`).digest('hex');
}

async function run() {
  const now = Math.floor(Date.now() / 1000);
  const ts = String(now);
  const ownerJwt = signJwt({ iss: TEAM_DOMAIN, aud: [OWNER_AUD], exp: now + 300, nbf: now - 5, sub: 'owner' });
  const mobileJwt = signJwt({ iss: TEAM_DOMAIN, aud: [MOBILE_AUD], exp: now + 300, nbf: now - 5, sub: 'owner-mobile' });
  const ingestJwt = signJwt({ iss: TEAM_DOMAIN, aud: [INGEST_AUD], exp: now + 300, nbf: now - 5, sub: 'ingest-svc' });
  const expiredOwnerJwt = signJwt({ iss: TEAM_DOMAIN, aud: [OWNER_AUD], exp: now - 120, nbf: now - 300, sub: 'owner' });
  const expiredIngestJwt = signJwt({ iss: TEAM_DOMAIN, aud: [INGEST_AUD], exp: now - 120, nbf: now - 300 });
  let passed = 0;
  const check = (name, fn) => Promise.resolve().then(fn).then(() => { passed += 1; return name; });

  const { env, assetCalls } = makeEnv();

  // 1. KM-1: Fail-closed when Access config is missing (no header_only fallback)
  await check('km1-missing-config', async () => {
    const noTeam = makeEnv({ CF_ACCESS_TEAM_DOMAIN: '' }).env;
    const noAud = makeEnv({ CF_ACCESS_OWNER_AUD: '' }).env;
    for (const p of ['/', '/m', '/m/', '/manifest.webmanifest', '/api/v1/snapshot']) {
      assert.equal((await worker.fetch(new Request(`https://kcpalantir.tech${p}`, { headers: { 'Cf-Access-Jwt-Assertion': ownerJwt } }), noTeam)).status, 403);
      assert.equal((await worker.fetch(new Request(`https://kcpalantir.tech${p}`, { headers: { 'Cf-Access-Jwt-Assertion': ownerJwt } }), noAud)).status, 403);
    }
    const noIngestAud = makeEnv({ CF_ACCESS_INGEST_AUD: '' }).env;
    assert.equal((await worker.fetch(new Request('https://kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: { 'CF-Access-Client-Id': 'svc-id', 'X-Dashboard-Timestamp': ts, 'X-Dashboard-HMAC-SHA256': signHmac(ts, SNAP) },
      body: SNAP
    }), noIngestAud)).status, 403);
  });

  // 2. KM-1: Missing, wrong-AUD, and expired JWT (including clock-skew boundary) all rejected 403
  await check('km1-jwt-rejections', async () => {
    for (const p of ['/', '/m', '/m/', '/manifest.webmanifest', '/api/v1/snapshot']) {
      assert.equal((await worker.fetch(new Request(`https://kcpalantir.tech${p}`), env)).status, 403);
      assert.equal((await worker.fetch(new Request(`https://kcpalantir.tech${p}`, { headers: { 'Cf-Access-Jwt-Assertion': ingestJwt } }), env)).status, 403);
      assert.equal((await worker.fetch(new Request(`https://kcpalantir.tech${p}`, { headers: { 'Cf-Access-Jwt-Assertion': expiredOwnerJwt } }), env)).status, 403);
    }
    const skewRejectJwt = signJwt({ iss: TEAM_DOMAIN, aud: [OWNER_AUD], exp: now - 31, nbf: now - 300, sub: 'owner' });
    const skewAcceptJwt = signJwt({ iss: TEAM_DOMAIN, aud: [OWNER_AUD], exp: now - 10, nbf: now - 300, sub: 'owner' });
    assert.equal((await worker.fetch(new Request('https://kcpalantir.tech/', { headers: { 'Cf-Access-Jwt-Assertion': skewRejectJwt } }), env)).status, 403);
    assert.equal((await worker.fetch(new Request('https://kcpalantir.tech/', { headers: { 'Cf-Access-Jwt-Assertion': skewAcceptJwt } }), env)).status, 200);
  });

  // 3. Static asset returns strict security headers including X-Frame-Options: DENY (KM-11)
  await check('security-headers', async () => {
    const rHome = await worker.fetch(new Request('https://kcpalantir.tech/', { headers: { 'Cf-Access-Jwt-Assertion': ownerJwt } }), env);
    assert.equal(rHome.status, 200);
    assert.equal(rHome.headers.get('X-Frame-Options'), 'DENY');
    assert.equal(rHome.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive');
    assert.equal(rHome.headers.get('Referrer-Policy'), 'no-referrer');
    assert.equal(rHome.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.match(rHome.headers.get('Content-Security-Policy') || '', /default-src 'self'/);
  });

  // 4. KM-3: /m and /m/ internally rewrite to canonical root `/` without redirect, preserving query & GET/HEAD
  await check('km3-mobile-rewrite', async () => {
    assetCalls.length = 0;
    const rM = await worker.fetch(new Request('https://kcpalantir.tech/m?tab=decks&node=pg17-corpus-work', {
      headers: { 'Cf-Access-Jwt-Assertion': ownerJwt }
    }), env);
    assert.equal(rM.status, 200);
    assert.equal(rM.headers.get('Location'), null);
    assert.match(rM.headers.get('Content-Type') || '', /text\/html/);
    assert.equal(rM.headers.get('X-Frame-Options'), 'DENY');
    assert.deepEqual(assetCalls[0], { pathname: '/', search: '?tab=decks&node=pg17-corpus-work', method: 'GET' });

    const rMSlash = await worker.fetch(new Request('https://kcpalantir.tech/m/?mode=S7', {
      method: 'HEAD',
      headers: { 'Cf-Access-Jwt-Assertion': ownerJwt }
    }), env);
    assert.equal(rMSlash.status, 200);
    assert.equal(rMSlash.headers.get('Location'), null);
    assert.deepEqual(assetCalls[1], { pathname: '/', search: '?mode=S7', method: 'HEAD' });
    assert.equal((await rMSlash.text()), '');
  });

  // 5. Manifest route behind Access JWT + correct MIME
  await check('manifest-route', async () => {
    const rMan = await worker.fetch(new Request('https://kcpalantir.tech/manifest.webmanifest', {
      headers: { 'Cf-Access-Jwt-Assertion': ownerJwt }
    }), env);
    assert.equal(rMan.status, 200);
    assert.equal(rMan.headers.get('Content-Type'), 'application/manifest+json; charset=utf-8');
    assert.equal(rMan.headers.get('Cache-Control'), 'private, max-age=300');
    assert.equal(rMan.headers.get('X-Frame-Options'), 'DENY');
  });

  // 6. KM-2: Host-scoped AUD (shared, dedicated, missing dedicated AUD, invalid mode, unknown host, ingest host lock)
  await check('km2-host-aud', async () => {
    // Shared mode allows ownerJwt on m.kcpalantir.tech
    const sharedEnv = makeEnv({ CF_ACCESS_MOBILE_AUTH_MODE: 'shared' }).env;
    assert.equal((await worker.fetch(new Request('https://m.kcpalantir.tech/', { headers: { 'Cf-Access-Jwt-Assertion': ownerJwt } }), sharedEnv)).status, 200);
    assert.equal((await worker.fetch(new Request('https://m.kcpalantir.tech/', { headers: { 'Cf-Access-Jwt-Assertion': mobileJwt } }), sharedEnv)).status, 403);

    // Dedicated mode strictly binds to CF_ACCESS_MOBILE_OWNER_AUD
    const dedEnv = makeEnv({ CF_ACCESS_MOBILE_AUTH_MODE: 'dedicated', CF_ACCESS_MOBILE_OWNER_AUD: MOBILE_AUD }).env;
    assert.equal((await worker.fetch(new Request('https://m.kcpalantir.tech/', { headers: { 'Cf-Access-Jwt-Assertion': mobileJwt } }), dedEnv)).status, 200);
    assert.equal((await worker.fetch(new Request('https://m.kcpalantir.tech/', { headers: { 'Cf-Access-Jwt-Assertion': ownerJwt } }), dedEnv)).status, 403);

    // Dedicated mode with empty mobile AUD fails closed 403 (never falls back to shared)
    const badDedEnv = makeEnv({ CF_ACCESS_MOBILE_AUTH_MODE: 'dedicated', CF_ACCESS_MOBILE_OWNER_AUD: '' }).env;
    assert.equal((await worker.fetch(new Request('https://m.kcpalantir.tech/', { headers: { 'Cf-Access-Jwt-Assertion': ownerJwt } }), badDedEnv)).status, 403);

    // Invalid mode or unset mode (KF-1) fails closed 403 (never infers shared/dedicated)
    const badModeEnv = makeEnv({ CF_ACCESS_MOBILE_AUTH_MODE: 'bypass' }).env;
    assert.equal((await worker.fetch(new Request('https://m.kcpalantir.tech/', { headers: { 'Cf-Access-Jwt-Assertion': ownerJwt } }), badModeEnv)).status, 403);
    const unsetModeEnv = makeEnv({ CF_ACCESS_MOBILE_AUTH_MODE: '', CF_ACCESS_MOBILE_OWNER_AUD: MOBILE_AUD }).env;
    const rUnset = await worker.fetch(new Request('https://m.kcpalantir.tech/', { headers: { 'Cf-Access-Jwt-Assertion': mobileJwt } }), unsetModeEnv);
    assert.equal(rUnset.status, 403);
    assert.equal((await rUnset.json()).error, 'mobile_auth_mode_required');

    // Unknown host rejected 403
    assert.equal((await worker.fetch(new Request('https://evil.example.com/', { headers: { 'Cf-Access-Jwt-Assertion': ownerJwt } }), env)).status, 403);

    // /_internal/ingest rejected on m.kcpalantir.tech
    const rMobIngest = await worker.fetch(new Request('https://m.kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: { 'Cf-Access-Jwt-Assertion': ingestJwt, 'X-Dashboard-Timestamp': ts, 'X-Dashboard-HMAC-SHA256': signHmac(ts, SNAP) },
      body: SNAP
    }), env);
    assert.equal(rMobIngest.status, 403);
    assert.equal((await rMobIngest.json()).error, 'ingest_host_not_allowed');
  });

  // 7. Empty KV -> 503 with no-store
  await check('empty-kv-503', async () => {
    const rEmpty = await worker.fetch(new Request('https://kcpalantir.tech/api/v1/snapshot', {
      headers: { 'Cf-Access-Jwt-Assertion': ownerJwt }
    }), env);
    assert.equal(rEmpty.status, 503);
    assert.equal(rEmpty.headers.get('Cache-Control'), 'private, no-store');
  });

  // 8. Ingest auth/timestamp/HMAC/payload/size guards
  await check('ingest-guards', async () => {
    // Missing JWT
    assert.equal((await worker.fetch(new Request('https://kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: { 'X-Dashboard-Timestamp': ts, 'X-Dashboard-HMAC-SHA256': signHmac(ts, SNAP) },
      body: SNAP
    }), env)).status, 403);

    // Expired JWT
    assert.equal((await worker.fetch(new Request('https://kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: { 'Cf-Access-Jwt-Assertion': expiredIngestJwt, 'X-Dashboard-Timestamp': ts, 'X-Dashboard-HMAC-SHA256': signHmac(ts, SNAP) },
      body: SNAP
    }), env)).status, 403);

    // Stale timestamp (>60s)
    const oldTs = String(now - 120);
    assert.equal((await worker.fetch(new Request('https://kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: { 'Cf-Access-Jwt-Assertion': ingestJwt, 'X-Dashboard-Timestamp': oldTs, 'X-Dashboard-HMAC-SHA256': signHmac(oldTs, SNAP) },
      body: SNAP
    }), env)).status, 401);

    // Bad HMAC
    assert.equal((await worker.fetch(new Request('https://kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: { 'Cf-Access-Jwt-Assertion': ingestJwt, 'X-Dashboard-Timestamp': ts, 'X-Dashboard-HMAC-SHA256': '00'.repeat(32) },
      body: SNAP
    }), env)).status, 401);

    // Forbidden pattern -> 422
    const badPayload = SNAP.replace('kcpalantir.tech', 'KRW-100000');
    assert.equal((await worker.fetch(new Request('https://kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: { 'Cf-Access-Jwt-Assertion': ingestJwt, 'X-Dashboard-Timestamp': ts, 'X-Dashboard-HMAC-SHA256': signHmac(ts, badPayload) },
      body: badPayload
    }), env)).status, 422);

    // Oversized body (>256 KiB) -> 413
    const big = 'x'.repeat(262145);
    assert.equal((await worker.fetch(new Request('https://kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: { 'Cf-Access-Jwt-Assertion': ingestJwt, 'X-Dashboard-Timestamp': ts, 'X-Dashboard-HMAC-SHA256': signHmac(ts, big) },
      body: big
    }), env)).status, 413);
  });

  // 9. Valid ingest -> 200, then GET /api/v1/snapshot -> 200; POST -> 405
  await check('ingest-and-snapshot-ok', async () => {
    const rOk = await worker.fetch(new Request('https://kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: { 'Cf-Access-Jwt-Assertion': ingestJwt, 'X-Dashboard-Timestamp': ts, 'X-Dashboard-HMAC-SHA256': signHmac(ts, SNAP) },
      body: SNAP
    }), env);
    assert.equal(rOk.status, 200);

    const rSnap = await worker.fetch(new Request('https://kcpalantir.tech/api/v1/snapshot', {
      headers: { 'Cf-Access-Jwt-Assertion': ownerJwt }
    }), env);
    assert.equal(rSnap.status, 200);
    assert.equal(rSnap.headers.get('Cache-Control'), 'private, no-store');
    assert.equal((await rSnap.json()).schema_version_format, 'lifecycle-arch-snapshot/v1');

    const rPost = await worker.fetch(new Request('https://kcpalantir.tech/api/v1/snapshot', {
      method: 'POST',
      headers: { 'Cf-Access-Jwt-Assertion': ownerJwt },
      body: '{}'
    }), env);
    assert.equal(rPost.status, 405);
  });

  // 10. KM-4: Narrow KV 429 vs 503 classification & sanitized logs/responses
  await check('km4-kv-errors', async () => {
    const logs = [];
    const origLog = console.log;
    console.log = (msg) => logs.push(String(msg));
    try {
      // Explicit 429 / KV rate limit -> 429 kv_write_quota_exceeded
      const env429 = makeEnv({
        SNAPSHOT_KV: {
          get: async () => null,
          put: async () => {
            const err = new Error('KV PUT failed: 429 Too Many Requests secret-token-value');
            err.status = 429;
            throw err;
          }
        }
      }).env;
      const r429 = await worker.fetch(new Request('https://kcpalantir.tech/_internal/ingest', {
        method: 'POST',
        headers: { 'Cf-Access-Jwt-Assertion': ingestJwt, 'X-Dashboard-Timestamp': ts, 'X-Dashboard-HMAC-SHA256': signHmac(ts, SNAP) },
        body: SNAP
      }), env429);
      assert.equal(r429.status, 429);
      assert.equal(r429.headers.get('Retry-After'), '3600');
      const body429 = await r429.text();
      assert.equal(JSON.parse(body429).error, 'kv_write_quota_exceeded');
      assert.equal(body429.includes('secret-token-value'), false);

      // Message-only KV rate limit (no .status property) -> 429 kv_write_quota_exceeded
      const env429Msg = makeEnv({
        SNAPSHOT_KV: {
          get: async () => null,
          put: async () => {
            throw new Error('KV PUT failed: 429 Too Many Requests');
          }
        }
      }).env;
      const r429Msg = await worker.fetch(new Request('https://kcpalantir.tech/_internal/ingest', {
        method: 'POST',
        headers: { 'Cf-Access-Jwt-Assertion': ingestJwt, 'X-Dashboard-Timestamp': ts, 'X-Dashboard-HMAC-SHA256': signHmac(ts, SNAP) },
        body: SNAP
      }), env429Msg);
      assert.equal(r429Msg.status, 429);
      assert.equal((await r429Msg.json()).error, 'kv_write_quota_exceeded');

      // Generic storage error containing word "limit" (NOT a KV 429) -> 503 kv_write_failed
      const env503 = makeEnv({
        SNAPSHOT_KV: {
          get: async () => null,
          put: async () => {
            throw new Error('storage backend limit error leaking secret-payload-xyz');
          }
        }
      }).env;
      const r503 = await worker.fetch(new Request('https://kcpalantir.tech/_internal/ingest', {
        method: 'POST',
        headers: { 'Cf-Access-Jwt-Assertion': ingestJwt, 'X-Dashboard-Timestamp': ts, 'X-Dashboard-HMAC-SHA256': signHmac(ts, SNAP) },
        body: SNAP
      }), env503);
      assert.equal(r503.status, 503);
      const body503 = await r503.text();
      assert.equal(JSON.parse(body503).error, 'kv_write_failed');
      assert.equal(body503.includes('secret-payload-xyz'), false);

      const joinedLogs = logs.join('\n');
      assert.equal(joinedLogs.includes('secret-token-value'), false);
      assert.equal(joinedLogs.includes('secret-payload-xyz'), false);
      assert.equal(joinedLogs.includes(SECRET), false);
    } finally {
      console.log = origLog;
    }
  });

  // 11-15. Alerts by LINE: the cron trigger against a fake LINE; no test reaches the network.
  const T0 = 1797676800; // 2026-12-19 19:40 KST
  const LINE = { LINE_CHANNEL_ACCESS_TOKEN: 'fake-line-token', LINE_TARGET_ID: 'fake-line-target' };
  const alertBench = (secrets = LINE) => {
    const { env: benchEnv, kv, clock } = makeEnv(secrets);
    const accepted = new Set();
    const bench = { env: benchEnv, kv, calls: [], logs: [], answer: 200, unread: [] };
    bench.push = (minute, alerts = []) =>
      kv.set('latest_snapshot_v1', JSON.stringify({ snapshot_rev: T0 + minute * 60, alerts }));
    bench.tick = async (minute) => {
      const before = bench.calls.length;
      const [origFetch, origLog] = [globalThis.fetch, console.log];
      globalThis.fetch = async (url, init) => {
        const key = init.headers['X-Line-Retry-Key'];
        const call = { url, key, auth: init.headers.Authorization, status: null, ...JSON.parse(init.body) };
        bench.calls.push(call);
        const answer = typeof bench.answer === 'function' ? bench.answer(call) : bench.answer;
        if (answer === 'down') {
          call.status = 'down';
          throw new Error('network down');
        }
        const status = answer === 200 && accepted.has(key) ? 409 : answer;
        call.status = status;
        if (status === 200) accepted.add(key);
        const res = new Response('{}', { status });
        bench.unread.push(res);
        return res;
      };
      console.log = (m) => bench.logs.push(String(m));
      clock.ms = (T0 + minute * 60) * 1000;
      try {
        await worker.scheduled({ scheduledTime: (T0 + minute * 60) * 1000 }, benchEnv);
      } finally {
        [globalThis.fetch, console.log] = [origFetch, origLog];
      }
      return bench.calls.slice(before).filter((c) => c.status === 200).map((c) => c.messages[0].text);
    };
    return bench;
  };
  const DISK = { class: 'disk', unit: 'filesystem', code: 'floor' };
  const DELIVERY = { class: 'delivery', unit: 'ap-deliver.service', code: 'disk_low' };

  await check('alert-silent-host-told-once-and-once-on-return', async () => {
    const b = alertBench();
    b.push(0);
    assert.deepEqual(await b.tick(1), []);
    assert.deepEqual(await b.tick(9), []);
    assert.deepEqual(await b.tick(10), ['[장애] 서버 응답 없음 · server · no_heartbeat · 2026-12-19 19:40 KST']);
    assert.deepEqual(await b.tick(11), []);
    assert.deepEqual(await b.tick(200), []);
    b.push(201);
    assert.deepEqual(await b.tick(202), ['[복구] 서버 응답 없음 · server · no_heartbeat · 2026-12-19 23:01 KST']);
    assert.deepEqual(await b.tick(203), []);
    // A host that dies again soon after is told again at once, as a new event.
    assert.equal((await b.tick(211)).length, 1);
    b.push(212);
    assert.equal((await b.tick(213)).length, 1);
    assert.equal((await b.tick(222)).length, 1);
    assert.equal(new Set(b.calls.map((c) => c.key)).size, 5);
    assert.equal(b.calls[0].url, 'https://api.line.me/v2/bot/message/push');
    assert.equal(b.calls[0].to, 'fake-line-target');
    assert.equal(b.calls[0].auth, 'Bearer fake-line-token');
    // A KV without any snapshot is silence too, and so is a snapshot without a pass of the watch.
    assert.deepEqual(await alertBench().tick(0), ['[장애] 서버 응답 없음 · server · no_heartbeat · -']);
    const blind = alertBench();
    blind.push(0, null);
    assert.deepEqual(await blind.tick(1), ['[장애] 서버 응답 없음 · ap-watch.service · no_watch_pass · 2026-12-19 19:40 KST']);
    // A watch that comes and goes is told once an hour; a host that falls silent in that hour, at once.
    blind.push(5, []);
    assert.equal((await blind.tick(5)).length, 1);
    blind.push(10, null);
    assert.deepEqual(await blind.tick(10), []);
    assert.match((await blind.tick(20)).join('|'), /^\[장애\] [^|]*no_heartbeat[^|]*$/);
    blind.push(21, []);
    assert.equal((await blind.tick(21)).length, 1);
    blind.push(85, null);
    assert.equal((await blind.tick(85)).length, 1);
    // A feed from before the alerts (no member at all) raises nothing and still ends a silence.
    const old = alertBench();
    const oldPush = (minute) => old.kv.set('latest_snapshot_v1', JSON.stringify({ snapshot_rev: T0 + minute * 60 }));
    oldPush(0);
    assert.deepEqual(await old.tick(1), []);
    assert.equal((await old.tick(10)).length, 1);
    oldPush(11);
    assert.match((await old.tick(11)).join('|'), /^\[복구\] [^|]*$/);
  });

  await check('alert-classes-open-close-and-one-opening-an-hour', async () => {
    const b = alertBench();
    b.push(0, [DELIVERY, { ...DELIVERY, code: 'other' }, DISK]);
    assert.deepEqual(await b.tick(0), [
      '[장애] 배포 멈춤 · ap-deliver.service · disk_low · 2026-12-19 19:40 KST',
      '[장애] 배포 멈춤 · ap-deliver.service · other · 2026-12-19 19:40 KST',
      '[장애] 디스크 부족 · filesystem · floor · 2026-12-19 19:40 KST'
    ]);
    b.push(5, [DELIVERY, { ...DELIVERY, code: 'other' }]);
    assert.deepEqual(await b.tick(5), ['[복구] 디스크 부족 · filesystem · floor · 2026-12-19 19:45 KST']);
    b.push(10, [DELIVERY, { ...DELIVERY, code: 'other' }, DISK]);
    assert.deepEqual(await b.tick(10), []);
    b.push(55, [DELIVERY, { ...DELIVERY, code: 'other' }, DISK]);
    assert.deepEqual(await b.tick(59), []);
    assert.deepEqual(await b.tick(60), ['[장애] 디스크 부족 · filesystem · floor · 2026-12-19 20:35 KST']);
    b.push(24 * 60, [DELIVERY, { ...DELIVERY, code: 'other' }, DISK]);
    assert.deepEqual(await b.tick(24 * 60), [
      '[지속] 배포 멈춤 · ap-deliver.service · disk_low · 2026-12-20 19:40 KST',
      '[지속] 배포 멈춤 · ap-deliver.service · other · 2026-12-20 19:40 KST'
    ]);
  });

  await check('alert-second-code-in-open-class-and-single-recovery', async () => {
    const b = alertBench();
    const OTHER = { ...DELIVERY, code: 'other' };
    b.push(0, [DELIVERY]);
    assert.deepEqual(await b.tick(0), [
      '[장애] 배포 멈춤 · ap-deliver.service · disk_low · 2026-12-19 19:40 KST'
    ]);
    // A second, different code in the open class sends its own message.
    b.push(5, [DELIVERY, OTHER]);
    assert.deepEqual(await b.tick(5), [
      '[장애] 배포 멈춤 · ap-deliver.service · other · 2026-12-19 19:45 KST'
    ]);
    // Clearing only the first code sends no recovery while the second stays open.
    b.push(10, [OTHER]);
    assert.deepEqual(await b.tick(10), []);
    // Returning within an hour does not resend, and keeps the class open so clearing OTHER does not falsely recover.
    b.push(15, [DELIVERY, OTHER]);
    assert.deepEqual(await b.tick(15), []);
    b.push(20, [DELIVERY]);
    assert.deepEqual(await b.tick(20), []);
    // Ending the last open code sends one recovery message.
    b.push(25, []);
    assert.deepEqual(await b.tick(25), [
      '[복구] 배포 멈춤 · ap-deliver.service · disk_low · 2026-12-19 20:05 KST'
    ]);
    // Two codes closing on the same tick send one recovery message.
    b.push(25 * 60, [DELIVERY, OTHER]);
    assert.equal((await b.tick(25 * 60)).length, 2);
    b.push(25 * 60 + 5, []);
    const rec = await b.tick(25 * 60 + 5);
    assert.equal(rec.length, 1);
    assert.match(rec[0], /^\[복구\] 배포 멈춤 · /);
    // Duplicate code entries in one snapshot only send once.
    const dup = alertBench();
    dup.push(0, [DELIVERY, { ...DELIVERY, unit: 'second.service' }]);
    assert.deepEqual(await dup.tick(0), [
      '[장애] 배포 멈춤 · ap-deliver.service · disk_low · 2026-12-19 19:40 KST'
    ]);
    // Prototype-sensitive code names are handled safely without error.
    const proto = alertBench();
    proto.push(0, [{ class: 'delivery', unit: 'u', code: '__proto__' }, { class: 'delivery', unit: 'u', code: 'constructor' }]);
    assert.equal((await proto.tick(0)).length, 2);
    proto.push(5, []);
    assert.equal((await proto.tick(5)).length, 1);
  });

  await check('alert-daily-repeat-and-no-flood', async () => {
    const b = alertBench();
    b.push(0, [DELIVERY]);
    assert.deepEqual(await b.tick(0), [
      '[장애] 배포 멈춤 · ap-deliver.service · disk_low · 2026-12-19 19:40 KST'
    ]);
    const openKey = b.calls[0].key;
    b.push(24 * 60 - 1, [DELIVERY]);
    assert.deepEqual(await b.tick(24 * 60 - 1), []);
    // Failed repeat retries with the same retry key until accepted.
    b.push(24 * 60, [DELIVERY]);
    const beforeRepeat = b.kv.get('alert_state_v1');
    b.answer = 500;
    assert.deepEqual(await b.tick(24 * 60), []);
    assert.equal(b.calls.length, 2);
    const repeatKey = b.calls[1].key;
    assert.notEqual(repeatKey, openKey);
    b.answer = 200;
    const msgs = await b.tick(24 * 60 + 1);
    assert.deepEqual(msgs, ['[지속] 배포 멈춤 · ap-deliver.service · disk_low · 2026-12-20 19:40 KST']);
    assert.equal(b.calls[2].key, repeatKey);
    // Stale KV copy replays the repeat with the same retry key; LINE answers 409 and delivers nothing.
    b.kv.set('alert_state_v1', beforeRepeat);
    assert.deepEqual(await b.tick(24 * 60 + 2), []);
    assert.equal(b.calls[3].key, repeatKey);
    assert.equal(b.calls[3].status, 409);
    // Next day sends a second repeat with a new retry key.
    b.push(48 * 60 + 2, [DELIVERY]);
    assert.deepEqual(await b.tick(48 * 60 + 2), [
      '[지속] 배포 멈춤 · ap-deliver.service · disk_low · 2026-12-21 19:42 KST'
    ]);
    assert.notEqual(b.calls[4].key, repeatKey);

    // Flapping code within an hour sends no extra alert; returning after the hour reopens.
    const flap = alertBench();
    flap.push(0, [DISK]);
    assert.equal((await flap.tick(0)).length, 1);
    flap.push(5, []);
    assert.equal((await flap.tick(5)).length, 1);
    for (const m of [10, 20, 30, 40, 50]) {
      flap.push(m, [DISK]);
      assert.deepEqual(await flap.tick(m), []);
      flap.push(m + 5, []);
      assert.deepEqual(await flap.tick(m + 5), []);
    }
    flap.push(60, [DISK]);
    assert.equal((await flap.tick(60)).length, 1);

    // A host that stays silent continuously also repeats once a day.
    const dead = alertBench();
    dead.push(0);
    assert.equal((await dead.tick(10)).length, 1);
    assert.deepEqual(await dead.tick(10 + 24 * 60 - 1), []);
    assert.match((await dead.tick(10 + 24 * 60)).join('|'), /^\[지속\] 서버 응답 없음 · server · no_heartbeat · /);
  });

  await check('alert-legacy-class-state-migrated-without-burst', async () => {
    const b = alertBench();
    b.kv.set('alert_state_v1', JSON.stringify({
      delivery: { open: true, opened_at: T0, after: 0, unit: 'ap-deliver.service', code: 'disk_low' },
      disk: { open: false, opened_at: T0, after: 0, unit: 'filesystem', code: 'floor' },
      backup: 'not-an-object',
      host: null
    }));
    // Already open/recently-closed codes stay silent after deploy (no burst).
    b.push(5, [DELIVERY, DISK]);
    assert.deepEqual(await b.tick(5), []);
    // A new code in the legacy-open class still sends its own message.
    b.push(10, [DELIVERY, { ...DELIVERY, code: 'other' }]);
    assert.deepEqual(await b.tick(10), [
      '[장애] 배포 멈춤 · ap-deliver.service · other · 2026-12-19 19:50 KST'
    ]);
    // Clearing all codes in the class sends one recovery message.
    b.push(15, []);
    assert.deepEqual(await b.tick(15), [
      '[복구] 배포 멈춤 · ap-deliver.service · disk_low · 2026-12-19 19:55 KST'
    ]);
    // A legacy open code older than a day sends one daily repeat, not an error.
    const old = alertBench();
    old.kv.set('alert_state_v1', JSON.stringify({
      delivery: { open: true, opened_at: T0 - 25 * 3600, after: 0, unit: 'ap-deliver.service', code: 'disk_low' }
    }));
    old.push(0, [DELIVERY]);
    assert.deepEqual(await old.tick(0), [
      '[지속] 배포 멈춤 · ap-deliver.service · disk_low · 2026-12-19 19:40 KST'
    ]);
  });

  await check('alert-silence-closes-no-other-class', async () => {
    const b = alertBench();
    b.push(0, [DELIVERY]);
    assert.equal((await b.tick(0)).length, 1);
    assert.match((await b.tick(10)).join('|'), /^\[장애\] 서버 응답 없음 [^|]*$/);
    b.push(20, null);
    assert.deepEqual(await b.tick(20), [
      '[장애] 서버 응답 없음 · ap-watch.service · no_watch_pass · 2026-12-19 20:00 KST'
    ]);
    b.push(25, []);
    assert.deepEqual((await b.tick(25)).map((t) => t.slice(0, 4)), ['[복구]', '[복구]']);
  });

  await check('alert-not-sent-is-tried-again-with-the-same-key', async () => {
    const b = alertBench();
    b.push(0, [DISK]);
    for (const [minute, answer] of [[0, 500], [1, 'down'], [2, 429], [3, 409], [4, 200]]) {
      b.answer = answer;
      await b.tick(minute);
    }
    // 409: LINE had accepted an earlier one, so the owner was told and minute 4 sends nothing.
    assert.equal(b.calls.length, 4);
    assert.equal(new Set(b.calls.map((c) => c.key)).size, 1);
    assert.match(b.calls[0].key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    b.push(5, []);
    b.answer = 200;
    await b.tick(5);
    assert.notEqual(b.calls[4].key, b.calls[0].key);
    assert.equal(b.logs.join('').includes('fake-line'), false);
    assert.equal(b.unread.every((res) => res.bodyUsed), true);
    // Without either secret KV is not touched, nothing is sent and nothing is logged.
    for (const secrets of [{}, { LINE_CHANNEL_ACCESS_TOKEN: 'fake-line-token' }, { LINE_TARGET_ID: 'fake-line-target' }]) {
      const bare = alertBench(secrets);
      bare.env.SNAPSHOT_KV = { get: async () => assert.fail('KV read'), put: async () => assert.fail('KV write') };
      assert.deepEqual(await bare.tick(0), []);
      assert.deepEqual(bare.logs, []);
    }
    // An old KV copy sends an opening again; the closing message keeps one key from either copy.
    const stale = alertBench();
    stale.push(0, [DISK]);
    await stale.tick(0);
    const fresh = stale.kv.get('alert_state_v1');
    stale.kv.delete('alert_state_v1');
    await stale.tick(1);
    stale.push(2, []);
    await stale.tick(2);
    stale.kv.set('alert_state_v1', fresh);
    await stale.tick(3);
    const keys = stale.calls.map((c) => c.key);
    assert.deepEqual([keys.length, keys[1], keys[3]], [4, keys[0], keys[2]]);
    assert.deepEqual(stale.calls.map((c) => c.status), [200, 409, 200, 409]);
  });

  await check('alert-reopen-after-hour-and-after-repeat', async () => {
    const A = { class: 'delivery', unit: 'ap-deliver.service', code: 'a' };
    // Sequence 1a: recovered code returning after the 1-hour reopen wait is told right away.
    const b = alertBench();
    b.push(0, [A]);
    assert.deepEqual(await b.tick(0), ['[장애] 배포 멈춤 · ap-deliver.service · a · 2026-12-19 19:40 KST']);
    b.push(5, []);
    assert.deepEqual(await b.tick(5), ['[복구] 배포 멈춤 · ap-deliver.service · a · 2026-12-19 19:45 KST']);
    b.push(120, [A]);
    assert.deepEqual(await b.tick(120), ['[장애] 배포 멈춤 · ap-deliver.service · a · 2026-12-19 21:40 KST']);

    // Sequence 1b: code that returns within the hour and stays open is told when the hour ends.
    const stay = alertBench();
    stay.push(0, [A]);
    assert.equal((await stay.tick(0)).length, 1);
    stay.push(5, []);
    assert.equal((await stay.tick(5)).length, 1);
    stay.push(15, [A]);
    assert.deepEqual(await stay.tick(15), []);
    stay.push(59, [A]);
    assert.deepEqual(await stay.tick(59), []);
    stay.push(60, [A]);
    assert.deepEqual(await stay.tick(60), ['[장애] 배포 멈춤 · ap-deliver.service · a · 2026-12-19 20:40 KST']);

    // Sequence 1c: after a daily repeat and recovery, returning after an hour is told right away.
    const rep = alertBench();
    rep.push(0, [A]);
    assert.equal((await rep.tick(0)).length, 1);
    rep.push(1440, [A]);
    assert.deepEqual(await rep.tick(1440), ['[지속] 배포 멈춤 · ap-deliver.service · a · 2026-12-20 19:40 KST']);
    rep.push(1445, []);
    assert.deepEqual(await rep.tick(1445), ['[복구] 배포 멈춤 · ap-deliver.service · a · 2026-12-20 19:45 KST']);
    rep.push(1600, [A]);
    assert.deepEqual(await rep.tick(1600), ['[장애] 배포 멈춤 · ap-deliver.service · a · 2026-12-20 22:20 KST']);
  });

  await check('alert-recovery-not-lost-to-409-on-reused-code', async () => {
    const A = { class: 'delivery', unit: 'ap-deliver.service', code: 'a' };
    const B = { class: 'delivery', unit: 'ap-deliver.service', code: 'b' };
    // Sequence 2a: delivery class with code a returning inside the hour during incident b.
    const b = alertBench();
    b.push(0, [A]);
    assert.deepEqual(await b.tick(0), ['[장애] 배포 멈춤 · ap-deliver.service · a · 2026-12-19 19:40 KST']);
    b.push(5, []);
    assert.deepEqual(await b.tick(5), ['[복구] 배포 멈춤 · ap-deliver.service · a · 2026-12-19 19:45 KST']);
    b.push(10, [B]);
    assert.deepEqual(await b.tick(10), ['[장애] 배포 멈춤 · ap-deliver.service · b · 2026-12-19 19:50 KST']);
    b.push(15, [A, B]);
    assert.deepEqual(await b.tick(15), []);
    b.push(20, []);
    const rec = await b.tick(20);
    assert.equal(rec.length, 1);
    assert.match(rec[0], /^\[복구\] 배포 멈춤 · /);
    assert.equal(b.calls.at(-1).status, 200);
    b.push(21, []);
    assert.deepEqual(await b.tick(21), []);

    // Sequence 2b: host class with no_watch_pass returning inside the hour during no_heartbeat.
    const h = alertBench();
    h.push(0, null);
    assert.deepEqual(await h.tick(0), ['[장애] 서버 응답 없음 · ap-watch.service · no_watch_pass · 2026-12-19 19:40 KST']);
    h.push(5, []);
    assert.deepEqual(await h.tick(5), ['[복구] 서버 응답 없음 · ap-watch.service · no_watch_pass · 2026-12-19 19:45 KST']);
    assert.deepEqual(await h.tick(15), ['[장애] 서버 응답 없음 · server · no_heartbeat · 2026-12-19 19:45 KST']);
    h.push(20, null);
    assert.deepEqual(await h.tick(20), []);
    h.push(25, []);
    const hRec = await h.tick(25);
    assert.equal(hRec.length, 1);
    assert.match(hRec[0], /^\[복구\] 서버 응답 없음 · /);
    assert.equal(h.calls.at(-1).status, 200);
  });

  await check('alert-no-false-recovery-when-new-code-send-fails', async () => {
    const A = { class: 'delivery', unit: 'ap-deliver.service', code: 'a' };
    const B = { class: 'delivery', unit: 'ap-deliver.service', code: 'b' };
    // Sequence 3: a replaced by b while sending b fails once must not send a false recovery.
    const b = alertBench();
    b.push(0, [A]);
    assert.deepEqual(await b.tick(0), ['[장애] 배포 멈춤 · ap-deliver.service · a · 2026-12-19 19:40 KST']);
    b.push(5, [B]);
    b.answer = (call) => (call.messages[0].text.startsWith('[장애]') ? 500 : 200);
    assert.deepEqual(await b.tick(5), []);
    assert.equal(b.calls.length, 2);
    assert.equal(b.calls[1].status, 500);
    b.answer = 200;
    b.push(6, [B]);
    assert.deepEqual(await b.tick(6), ['[장애] 배포 멈춤 · ap-deliver.service · b · 2026-12-19 19:46 KST']);
    b.push(10, []);
    const rec = await b.tick(10);
    assert.equal(rec.length, 1);
    assert.match(rec[0], /^\[복구\] 배포 멈춤 · /);
  });

  await check('alert-text-holds-only-safe-words', async () => {
    const b = alertBench();
    b.push(0, [
      null,
      { class: 'constructor', unit: 'x', code: 'x' },
      { class: 'host', unit: 'x', code: 'x' },
      { class: 'backup', unit: 'a name with spaces', code: 'alice@example.com' }
    ]);
    assert.deepEqual(await b.tick(0), ['[장애] 외부 백업 실패 · - · - · 2026-12-19 19:40 KST']);
  });

  await check('ingest-refuses-future-snapshot-rev', async () => {
    const post = async (rev) => {
      const bench = makeEnv();
      const body = JSON.stringify({ ...JSON.parse(SNAP), snapshot_rev: rev });
      const res = await worker.fetch(new Request('https://kcpalantir.tech/_internal/ingest', {
        method: 'POST',
        headers: { 'Cf-Access-Jwt-Assertion': ingestJwt, 'X-Dashboard-Timestamp': ts, 'X-Dashboard-HMAC-SHA256': signHmac(ts, body) },
        body
      }), bench.env);
      return [res.status, (await res.json()).error, bench.kv.has('latest_snapshot_v1')];
    };
    const realNow = Date.now;
    Date.now = () => now * 1000;
    try {
      assert.deepEqual(await post(now + 300), [200, undefined, true]);
      assert.deepEqual(await post(now + 301), [422, 'snapshot_rev_in_future', false]);
      assert.deepEqual(await post(0), [200, undefined, true]);
      assert.deepEqual(await post(-1), [422, 'invalid_snapshot_rev', false]);
      assert.deepEqual(await post(-9000000000000), [422, 'invalid_snapshot_rev', false]);
    } finally {
      Date.now = realNow;
    }
  });

  // A date that cannot be written must not stop the host-down message (a snapshot saved before the check).
  await check('alert-is-sent-when-snapshot-rev-is-no-date', async () => {
    const b = alertBench();
    b.kv.set('latest_snapshot_v1', JSON.stringify({ snapshot_rev: -9000000000000 }));
    assert.deepEqual(await b.tick(0), ['[장애] 서버 응답 없음 · server · no_heartbeat · -']);
  });

  // The deploy job holds secrets: its tools come from the lockfile and its actions from fixed commits.
  await check('deploy-workflow-pins-its-tools', async () => {
    const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
    const workflow = read('.github/workflows/deploy.yml');
    for (const line of workflow.split('\n').filter((l) => /\buses:/.test(l))) {
      assert.match(line, /uses: [\w./-]+@[0-9a-f]{40} # v\d/);
    }
    assert.doesNotMatch(workflow, /\bnpx\b|\bnpm (install|i)\b/);
    for (const line of workflow.split('\n').filter((l) => /\bnpm ci\b/.test(l))) {
      assert.match(line, /npm ci --ignore-scripts$/);
    }
    assert.equal(workflow.match(/npm ci --ignore-scripts/g)?.length, 2);
    const lock = JSON.parse(read('package-lock.json')).packages;
    for (const [name, entry] of Object.entries(lock).filter(([n]) => n)) {
      assert.match(entry.integrity ?? '', /^sha512-/, name);
      assert.match(entry.resolved ?? '', /^https:\/\/registry\.npmjs\.org\//, name);
    }
    for (const tool of ['eslint', 'wrangler']) {
      assert.match(lock[`node_modules/${tool}`].integrity, /^sha512-/);
      assert.equal(lock[`node_modules/${tool}`].version, lock[''].devDependencies[tool]);
    }
  });

  const EXPECTED_TESTS = 24;
  assert.equal(passed, EXPECTED_TESTS, `expected ${EXPECTED_TESTS} tests, ran ${passed}`);
  console.log(`WORKER_UNIT_TESTS_OK: ${passed}/${EXPECTED_TESTS} passed`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
