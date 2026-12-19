import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import worker from './src/index.js';

const SECRET = 'test-256bit-secret-value-for-local-unit-test-only';
const SNAP = fs.readFileSync(new URL('../content/snapshot.fallback.json', import.meta.url), 'utf8');

function makeEnv() {
  const kv = new Map();
  return {
    INGEST_HMAC_SECRET: SECRET,
    REQUIRE_CF_ACCESS_HEADER: 'true',
    MAX_INGEST_BYTES: '262144',
    MAX_CLOCK_SKEW_SECONDS: '60',
    SNAPSHOT_KV: {
      get: async (k) => kv.get(k) ?? null,
      put: async (k, v) => { kv.set(k, v); }
    },
    ASSETS: {
      fetch: async () => new Response('<html>ok</html>', { status: 200, headers: { 'Content-Type': 'text/html' } })
    }
  };
}

function sign(ts, body) {
  return crypto.createHmac('sha256', SECRET).update(`${ts}.${body}`).digest('hex');
}

async function run() {
  const env = makeEnv();
  const now = Math.floor(Date.now() / 1000);

  // 1. Static asset returns strict security headers
  const rHome = await worker.fetch(new Request('https://kcpalantir.tech/'), env);
  assert.equal(rHome.status, 200);
  assert.equal(rHome.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive');
  assert.equal(rHome.headers.get('Referrer-Policy'), 'no-referrer');
  assert.match(rHome.headers.get('Content-Security-Policy') || '', /default-src 'self'/);

  // 2. Empty KV -> 503 with no-store
  const rEmpty = await worker.fetch(new Request('https://kcpalantir.tech/api/v1/snapshot'), env);
  assert.equal(rEmpty.status, 503);
  assert.equal(rEmpty.headers.get('Cache-Control'), 'private, no-store');

  // 3. Ingest without Service Auth header -> 403
  const ts = String(now);
  const rNoAuth = await worker.fetch(
    new Request('https://kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: { 'X-Dashboard-Timestamp': ts, 'X-Dashboard-HMAC-SHA256': sign(ts, SNAP) },
      body: SNAP
    }),
    env
  );
  assert.equal(rNoAuth.status, 403);

  // 4. Stale timestamp (>60s) -> 401
  const oldTs = String(now - 120);
  const rStale = await worker.fetch(
    new Request('https://kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: {
        'CF-Access-Client-Id': 'svc-id',
        'X-Dashboard-Timestamp': oldTs,
        'X-Dashboard-HMAC-SHA256': sign(oldTs, SNAP)
      },
      body: SNAP
    }),
    env
  );
  assert.equal(rStale.status, 401);

  // 5. Bad HMAC -> 401
  const rBadSig = await worker.fetch(
    new Request('https://kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: {
        'CF-Access-Client-Id': 'svc-id',
        'X-Dashboard-Timestamp': ts,
        'X-Dashboard-HMAC-SHA256': '00'.repeat(32)
      },
      body: SNAP
    }),
    env
  );
  assert.equal(rBadSig.status, 401);

  // 6. PII / KRW / secret / Academy pattern -> 422 fail closed
  const badPayload = SNAP.replace('kcpalantir.tech', 'KRW-100000');
  const rBadPayload = await worker.fetch(
    new Request('https://kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: {
        'CF-Access-Client-Id': 'svc-id',
        'X-Dashboard-Timestamp': ts,
        'X-Dashboard-HMAC-SHA256': sign(ts, badPayload)
      },
      body: badPayload
    }),
    env
  );
  assert.equal(rBadPayload.status, 422);

  // 7. Oversized body (>256 KiB) -> 413
  const big = 'x'.repeat(262145);
  const rBig = await worker.fetch(
    new Request('https://kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: {
        'CF-Access-Client-Id': 'svc-id',
        'X-Dashboard-Timestamp': ts,
        'X-Dashboard-HMAC-SHA256': sign(ts, big)
      },
      body: big
    }),
    env
  );
  assert.equal(rBig.status, 413);

  // 8. Valid ingest -> 200, then GET /api/v1/snapshot -> 200
  const rOk = await worker.fetch(
    new Request('https://kcpalantir.tech/_internal/ingest', {
      method: 'POST',
      headers: {
        'CF-Access-Client-Id': 'svc-id',
        'X-Dashboard-Timestamp': ts,
        'X-Dashboard-HMAC-SHA256': sign(ts, SNAP)
      },
      body: SNAP
    }),
    env
  );
  assert.equal(rOk.status, 200);

  const rSnap = await worker.fetch(new Request('https://kcpalantir.tech/api/v1/snapshot'), env);
  assert.equal(rSnap.status, 200);
  assert.equal(rSnap.headers.get('Cache-Control'), 'private, no-store');
  const got = await rSnap.json();
  assert.equal(got.schema_version_format, 'lifecycle-arch-snapshot/v1');

  // 9. Browser writeback forbidden on /api/v1/snapshot -> 405
  const rPost = await worker.fetch(
    new Request('https://kcpalantir.tech/api/v1/snapshot', { method: 'POST', body: '{}' }),
    env
  );
  assert.equal(rPost.status, 405);

  // 10. Cryptographic RS256 Cloudflare Access JWT verification (defense-in-depth)
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pubJwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-kid-1', alg: 'RS256', use: 'sig' };
  const team = 'https://example-team.cloudflareaccess.com';
  const ownerAud = 'owner-aud-123';
  const ingestAud = 'ingest-aud-456';
  const b64u = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const signJwt = (payload, priv = privateKey, kid = 'test-kid-1') => {
    const head = b64u({ alg: 'RS256', typ: 'JWT', kid });
    const body = b64u(payload);
    const sig = crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), priv).toString('base64url');
    return `${head}.${body}.${sig}`;
  };
  const jwksEnv = {
    ...env,
    CF_ACCESS_TEAM_DOMAIN: team,
    CF_ACCESS_OWNER_AUD: ownerAud,
    CF_ACCESS_INGEST_AUD: ingestAud,
    __TEST_JWKS: [pubJwk]
  };

  // Missing JWT -> 403 on /, /api/v1/snapshot, and /_internal/ingest
  assert.equal((await worker.fetch(new Request('https://kcpalantir.tech/'), jwksEnv)).status, 403);
  assert.equal((await worker.fetch(new Request('https://kcpalantir.tech/api/v1/snapshot'), jwksEnv)).status, 403);

  // Wrong AUD (service token JWT trying to read owner snapshot!) -> 403
  const ingestJwt = signJwt({ iss: team, aud: [ingestAud], exp: now + 300, nbf: now - 5, sub: '' });
  assert.equal(
    (
      await worker.fetch(
        new Request('https://kcpalantir.tech/api/v1/snapshot', {
          headers: { 'Cf-Access-Jwt-Assertion': ingestJwt }
        }),
        jwksEnv
      )
    ).status,
    403
  );

  // Valid owner JWT -> 200 on / and /api/v1/snapshot
  const ownerJwt = signJwt({ iss: team, aud: [ownerAud], exp: now + 300, nbf: now - 5, sub: 'owner' });
  assert.equal(
    (
      await worker.fetch(
        new Request('https://kcpalantir.tech/api/v1/snapshot', {
          headers: { 'Cf-Access-Jwt-Assertion': ownerJwt }
        }),
        jwksEnv
      )
    ).status,
    200
  );

  // Valid ingest JWT + valid HMAC -> 200 on /_internal/ingest; expired JWT -> 403
  assert.equal(
    (
      await worker.fetch(
        new Request('https://kcpalantir.tech/_internal/ingest', {
          method: 'POST',
          headers: {
            'Cf-Access-Jwt-Assertion': ingestJwt,
            'X-Dashboard-Timestamp': ts,
            'X-Dashboard-HMAC-SHA256': sign(ts, SNAP)
          },
          body: SNAP
        }),
        jwksEnv
      )
    ).status,
    200
  );
  const expiredJwt = signJwt({ iss: team, aud: [ingestAud], exp: now - 120, nbf: now - 300 });
  assert.equal(
    (
      await worker.fetch(
        new Request('https://kcpalantir.tech/_internal/ingest', {
          method: 'POST',
          headers: {
            'Cf-Access-Jwt-Assertion': expiredJwt,
            'X-Dashboard-Timestamp': ts,
            'X-Dashboard-HMAC-SHA256': sign(ts, SNAP)
          },
          body: SNAP
        }),
        jwksEnv
      )
    ).status,
    403
  );

  console.log('WORKER_UNIT_TESTS_OK: 10/10 passed');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
