const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff'
};

const KV_SNAPSHOT_KEY = 'latest_snapshot_v1';
const FORBIDDEN_RE =
  /(sk-ant-|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,}|tskey-[A-Za-z0-9_-]{10,}|KRW-\d+|₩\d+|\b(academy|education-dc-gang-a|student|dailyrecord|counseling|alimtalk)\b|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/i;

function withSecurityHeaders(res, extraHeaders) {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers
  });
}

function jsonResponse(obj, status, extraHeaders) {
  const body = JSON.stringify(obj);
  return withSecurityHeaders(
    new Response(body, {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store'
      }
    }),
    extraHeaders
  );
}

function hexToBytes(hex) {
  if (typeof hex !== 'string' || hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.slice(i, i + 2), 16);
  }
  return bytes;
}

async function verifyHmacSha256(secret, message, sigHex) {
  const sigBytes = hexToBytes(sigHex);
  if (!secret || !sigBytes || sigBytes.byteLength !== 32) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );
  // Constant-time verification handled by Web Crypto subtle.verify
  return crypto.subtle.verify('HMAC', key, sigBytes, enc.encode(message));
}

async function readBoundedText(request, maxBytes) {
  const clHeader = request.headers.get('content-length');
  if (clHeader !== null) {
    const cl = Number(clHeader);
    if (!Number.isFinite(cl) || cl < 0 || cl > maxBytes) {
      return { ok: false, status: 413, error: 'payload_too_large' };
    }
  }
  if (!request.body) {
    return { ok: false, status: 400, error: 'empty_body' };
  }
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return { ok: false, status: 413, error: 'payload_too_large' };
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(merged), bytes: total };
}

function validateSnapshotPayload(rawText) {
  if (FORBIDDEN_RE.test(rawText)) {
    return { ok: false, reason: 'forbidden_pattern' };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (_err) {
    return { ok: false, reason: 'invalid_json' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'invalid_root' };
  }
  if (parsed.schema_version_format !== 'lifecycle-arch-snapshot/v1') {
    return { ok: false, reason: 'invalid_schema_version' };
  }
  if (!parsed.dashboard_target || parsed.dashboard_target.read_only !== true) {
    return { ok: false, reason: 'not_read_only' };
  }
  if (typeof parsed.snapshot_rev !== 'number' || !Number.isInteger(parsed.snapshot_rev)) {
    return { ok: false, reason: 'invalid_snapshot_rev' };
  }
  return { ok: true, parsed };
}

async function handleIngest(request, env, nowSec) {
  const maxBytes = Number(env.MAX_INGEST_BYTES || 262144);
  const maxSkew = Number(env.MAX_CLOCK_SKEW_SECONDS || 60);

  if (!env.INGEST_HMAC_SECRET) {
    return jsonResponse({ error: 'ingest_not_configured' }, 503);
  }
  if (
    env.REQUIRE_CF_ACCESS_HEADER === 'true' &&
    !request.headers.get('Cf-Access-Jwt-Assertion') &&
    !request.headers.get('CF-Access-Client-Id')
  ) {
    return jsonResponse({ error: 'service_auth_required' }, 403);
  }

  const tsHeader = request.headers.get('X-Dashboard-Timestamp') || '';
  const sigHeader = request.headers.get('X-Dashboard-HMAC-SHA256') || '';
  if (!/^[0-9]{10,12}$/.test(tsHeader)) {
    return jsonResponse({ error: 'invalid_timestamp' }, 401);
  }
  const ts = Number(tsHeader);
  if (Math.abs(nowSec - ts) > maxSkew) {
    return jsonResponse({ error: 'timestamp_out_of_window' }, 401);
  }

  const bodyRes = await readBoundedText(request, maxBytes);
  if (!bodyRes.ok) {
    return jsonResponse({ error: bodyRes.error }, bodyRes.status);
  }

  const signedMessage = `${tsHeader}.${bodyRes.text}`;
  const validSig = await verifyHmacSha256(env.INGEST_HMAC_SECRET, signedMessage, sigHeader);
  if (!validSig) {
    return jsonResponse({ error: 'invalid_signature' }, 401);
  }

  const check = validateSnapshotPayload(bodyRes.text);
  if (!check.ok) {
    console.log(JSON.stringify({ event: 'ingest_rejected', reason: check.reason }));
    return jsonResponse({ error: check.reason }, 422);
  }

  await env.SNAPSHOT_KV.put(KV_SNAPSHOT_KEY, bodyRes.text);
  console.log(
    JSON.stringify({
      event: 'ingest_accepted',
      snapshot_rev: check.parsed.snapshot_rev,
      bytes: bodyRes.bytes
    })
  );
  return jsonResponse({ ok: true, snapshot_rev: check.parsed.snapshot_rev }, 200);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const nowSec = Math.floor(Date.now() / 1000);

    if (url.pathname === '/_internal/ingest') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
      }
      return handleIngest(request, env, nowSec);
    }

    if (url.pathname === '/api/v1/snapshot') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD' });
      }
      const raw = await env.SNAPSHOT_KV.get(KV_SNAPSHOT_KEY);
      if (!raw) {
        return jsonResponse({ error: 'snapshot_unavailable' }, 503);
      }
      return withSecurityHeaders(
        new Response(request.method === 'HEAD' ? null : raw, {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'private, no-store'
          }
        })
      );
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD' });
    }

    if (!env.ASSETS || typeof env.ASSETS.fetch !== 'function') {
      return jsonResponse({ error: 'assets_unavailable' }, 503);
    }
    const assetRes = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetRes);
  }
};
