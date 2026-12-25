const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff'
};

const PRIMARY_HOST = 'kcpalantir.tech';
const MOBILE_HOST = 'm.kcpalantir.tech';
const KV_SNAPSHOT_KEY = 'latest_snapshot_v1';
const JWKS_TTL_MS = 5 * 60 * 1000;
const JWKS_FORCE_REFRESH_COOLDOWN_MS = 15 * 1000;
let jwksCache = { url: '', fetchedAt: 0, keys: [] };

// A snapshot_rev further ahead than this is refused: it would keep the silent host alert closed.
const MAX_SNAPSHOT_AHEAD_S = 5 * 60;

const ALERT_STATE_KEY = 'alert_state_v1';
// The host pushes a snapshot every 5 minutes and the cron trigger looks every minute, so the owner is
// told of a silent host within 10 minutes of its last snapshot.
const HEARTBEAT_MAX_AGE_S = 9 * 60;
// Codes that come and go within an hour count as one incident; an open code repeats once a day.
// A silent host (no_heartbeat) has no reopen wait: each opening already takes nine minutes of
// silence.
const ALERT_REOPEN_S = 60 * 60;
const ALERT_REPEAT_S = 24 * 60 * 60;
const ALERT_CLASSES = {
  host: '서버 응답 없음',
  delivery: '배포 멈춤',
  backup: '외부 백업 실패',
  disk: '디스크 부족'
};
const ALERT_WORD_RE = /^[A-Za-z0-9._:-]{1,64}$/;

const FORBIDDEN_RE =
  /(sk-ant-|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,}|tskey-[A-Za-z0-9_-]{10,}|KRW-\d+|₩\d+|\b(academy|education-dc-gang-a|student|dailyrecord|counseling|alimtalk)\b|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/i;

// Narrow classifier for Cloudflare KV 429 / rate-limit errors (KM-4).
// Generic storage errors fall through to 503 kv_write_failed.
const KV_RATE_LIMIT_RE =
  /(?:\b429\b|too many requests|rate[-_\s]?limit(?:ed)?\s+exceeded|daily\s+(?:kv\s+)?write\s+limit|write\s+quota\s+exceeded)/i;

function parseAudList(raw) {
  if (Array.isArray(raw)) {
    return [...new Set(raw.map((s) => String(s || '').trim()).filter(Boolean))];
  }
  return [...new Set(
    String(raw || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  )];
}

function resolveOwnerAuthConfig(env, hostname) {
  const host = String(hostname || '').toLowerCase();
  if (host === PRIMARY_HOST) {
    const auds = parseAudList([
      ...parseAudList(env.CF_ACCESS_OWNER_AUD),
      ...parseAudList(env.CF_ACCESS_OWNER_AUDS)
    ]);
    if (auds.length === 0) {
      return { ok: false, error: 'access_not_configured' };
    }
    return { ok: true, mode: 'primary', auds };
  }
  if (host === MOBILE_HOST) {
    const rawMode = String(env.CF_ACCESS_MOBILE_AUTH_MODE || '').trim().toLowerCase();
    const mobileAuds = parseAudList(env.CF_ACCESS_MOBILE_OWNER_AUD);
    if (rawMode === 'dedicated') {
      if (mobileAuds.length === 0) {
        return { ok: false, error: 'mobile_access_not_configured' };
      }
      return { ok: true, mode: 'dedicated', auds: mobileAuds };
    }
    if (rawMode === 'shared') {
      const ownerAuds = parseAudList([
        ...parseAudList(env.CF_ACCESS_OWNER_AUD),
        ...parseAudList(env.CF_ACCESS_OWNER_AUDS)
      ]);
      if (ownerAuds.length === 0) {
        return { ok: false, error: 'access_not_configured' };
      }
      return { ok: true, mode: 'shared', auds: ownerAuds };
    }
    // KF-1: require explicit 'shared' or 'dedicated' mode on m.kcpalantir.tech (never infer)
    if (rawMode === '') {
      return { ok: false, error: 'mobile_auth_mode_required' };
    }
    return { ok: false, error: 'invalid_mobile_auth_mode' };
  }
  return { ok: false, error: 'host_not_allowed' };
}

function base64UrlToBytes(b64u) {
  if (typeof b64u !== 'string' || !/^[A-Za-z0-9_-]+$/.test(b64u)) return null;
  const pad = '='.repeat((4 - (b64u.length % 4)) % 4);
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/') + pad;
  try {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function decodeJwtJson(segment) {
  const bytes = base64UrlToBytes(segment);
  if (!bytes) return null;
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

async function fetchJwksKeys(teamDomain, forceRefresh, env) {
  if (env && Array.isArray(env.__TEST_JWKS)) {
    return env.__TEST_JWKS;
  }
  const url = `${teamDomain.replace(/\/+$/, '')}/cdn-cgi/access/certs`;
  const nowMs = Date.now();
  const fresh = jwksCache.url === url && jwksCache.keys.length > 0 && nowMs - jwksCache.fetchedAt < JWKS_TTL_MS;
  if (fresh && (!forceRefresh || nowMs - jwksCache.fetchedAt < JWKS_FORCE_REFRESH_COOLDOWN_MS)) {
    return jwksCache.keys;
  }
  const res = await fetch(url, { cf: { cacheTtl: 300 } });
  if (!res.ok) return jwksCache.url === url ? jwksCache.keys : [];
  const data = await res.json();
  const keys = Array.isArray(data && data.keys) ? data.keys : [];
  jwksCache = { url, fetchedAt: nowMs, keys };
  return keys;
}

// Fail-closed RS256 JWKS verification (KM-1): never bypasses when config is missing.
async function verifyAccessJwt(request, env, allowedAudsInput, nowSec) {
  const teamDomain = String(env.CF_ACCESS_TEAM_DOMAIN || '').trim().replace(/\/+$/, '');
  const allowedAuds = parseAudList(allowedAudsInput);
  if (!teamDomain || allowedAuds.length === 0) {
    return { ok: false, error: 'access_not_configured' };
  }
  const token = (request.headers.get('Cf-Access-Jwt-Assertion') || '').trim();
  if (!token) {
    return { ok: false, error: 'access_jwt_required' };
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, error: 'invalid_access_jwt' };
  }
  const [hSeg, pSeg, sSeg] = parts;
  const header = decodeJwtJson(hSeg);
  const payload = decodeJwtJson(pSeg);
  const sigBytes = base64UrlToBytes(sSeg);
  if (!header || !payload || !sigBytes || header.alg !== 'RS256' || typeof header.kid !== 'string') {
    return { ok: false, error: 'invalid_access_jwt' };
  }

  const iss = typeof payload.iss === 'string' ? payload.iss.replace(/\/+$/, '') : '';
  if (iss !== teamDomain) {
    return { ok: false, error: 'invalid_access_issuer' };
  }
  const audList = Array.isArray(payload.aud) ? payload.aud : typeof payload.aud === 'string' ? [payload.aud] : [];
  if (!audList.some((a) => typeof a === 'string' && allowedAuds.includes(a))) {
    return { ok: false, error: 'invalid_access_aud' };
  }
  if (typeof payload.exp !== 'number' || payload.exp < nowSec - 30) {
    return { ok: false, error: 'access_jwt_expired' };
  }
  if (typeof payload.nbf === 'number' && payload.nbf > nowSec + 30) {
    return { ok: false, error: 'access_jwt_not_yet_valid' };
  }

  let keys = await fetchJwksKeys(teamDomain, false, env);
  let jwk = keys.find((k) => k && k.kid === header.kid && k.kty === 'RSA');
  if (!jwk) {
    keys = await fetchJwksKeys(teamDomain, true, env);
    jwk = keys.find((k) => k && k.kid === header.kid && k.kty === 'RSA');
  }
  if (!jwk) {
    return { ok: false, error: 'unknown_access_kid' };
  }

  let cryptoKey;
  try {
    cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
  } catch {
    return { ok: false, error: 'invalid_access_jwk' };
  }
  const signedData = new TextEncoder().encode(`${hSeg}.${pSeg}`);
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, sigBytes, signedData);
  if (!valid) {
    return { ok: false, error: 'invalid_access_signature' };
  }
  return { ok: true, mode: 'jwks_verified', sub: payload.sub || payload.common_name || '' };
}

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

function validateSnapshotPayload(rawText, nowSec) {
  if (FORBIDDEN_RE.test(rawText)) {
    return { ok: false, reason: 'forbidden_pattern' };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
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
  if (typeof parsed.snapshot_rev !== 'number' || !Number.isInteger(parsed.snapshot_rev) || parsed.snapshot_rev < 0) {
    return { ok: false, reason: 'invalid_snapshot_rev' };
  }
  if (parsed.snapshot_rev - nowSec > MAX_SNAPSHOT_AHEAD_S) {
    return { ok: false, reason: 'snapshot_rev_in_future' };
  }
  return { ok: true, parsed };
}

function isKvRateLimitError(err) {
  if (err && (err.status === 429 || err.statusCode === 429 || err.code === 429)) {
    return true;
  }
  const msg = String(err && err.message ? err.message : err || '');
  return KV_RATE_LIMIT_RE.test(msg);
}

async function handleIngest(request, env, hostname, nowSec) {
  const maxBytes = Number(env.MAX_INGEST_BYTES || 262144);
  const maxSkew = Number(env.MAX_CLOCK_SKEW_SECONDS || 60);

  if (hostname !== PRIMARY_HOST) {
    return jsonResponse({ error: 'ingest_host_not_allowed' }, 403);
  }
  if (!env.INGEST_HMAC_SECRET) {
    return jsonResponse({ error: 'ingest_not_configured' }, 503);
  }

  // Always fail closed with RS256 JWKS verification against CF_ACCESS_INGEST_AUD (KM-1)
  const jwtCheck = await verifyAccessJwt(request, env, env.CF_ACCESS_INGEST_AUD, nowSec);
  if (!jwtCheck.ok) {
    return jsonResponse({ error: jwtCheck.error }, 403);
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

  const check = validateSnapshotPayload(bodyRes.text, nowSec);
  if (!check.ok) {
    console.log(JSON.stringify({ event: 'ingest_rejected', reason: check.reason }));
    return jsonResponse({ error: check.reason }, 422);
  }

  try {
    await env.SNAPSHOT_KV.put(KV_SNAPSHOT_KEY, bodyRes.text);
  } catch (err) {
    const rateLimited = isKvRateLimitError(err);
    console.log(
      JSON.stringify({
        event: rateLimited ? 'ingest_kv_quota_exceeded' : 'ingest_kv_write_failed',
        snapshot_rev: check.parsed.snapshot_rev,
        status: rateLimited ? 429 : 503
      })
    );
    if (rateLimited) {
      // Retry-After is advisory backoff; it does not guarantee daily KV quota reset.
      return jsonResponse({ error: 'kv_write_quota_exceeded' }, 429, { 'Retry-After': '3600' });
    }
    return jsonResponse({ error: 'kv_write_failed' }, 503);
  }

  console.log(
    JSON.stringify({
      event: 'ingest_accepted',
      snapshot_rev: check.parsed.snapshot_rev,
      bytes: bodyRes.bytes
    })
  );
  return jsonResponse({ ok: true, snapshot_rev: check.parsed.snapshot_rev }, 200);
}

function alertWord(value) {
  return typeof value === 'string' && ALERT_WORD_RE.test(value) ? value : '-';
}

function kstTime(sec) {
  const d = new Date((sec + 9 * 3600) * 1000);
  if (!Number.isInteger(sec) || Number.isNaN(d.getTime())) return '-';
  return `${d.toISOString().slice(0, 16).replace('T', ' ')} KST`;
}

// Normalizes saved alert state for one class from either the per-incident-and-code format
// ({ open, opened_at, after, unit, code, codes }) or the legacy per-class format
// ({ open, opened_at, after, unit, code }).
function readClassState(raw) {
  const cls = { open: false, opened_at: 0, after: 0, unit: '-', code: '-', codes: new Map() };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return cls;
  const hasCodes = raw.codes && typeof raw.codes === 'object' && !Array.isArray(raw.codes);
  const source = hasCodes
    ? Object.entries(raw.codes)
    : typeof raw.open === 'boolean'
      ? [[alertWord(raw.code), raw]]
      : [];
  for (const [rawCode, entry] of source) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const code = alertWord(entry.code ?? rawCode);
    const openedAt = Number.isFinite(entry.opened_at) ? entry.opened_at : 0;
    const sentAt = Number.isFinite(entry.sent_at) ? entry.sent_at : openedAt;
    cls.codes.set(code, {
      open: entry.open === true,
      opened_at: openedAt,
      sent_at: sentAt,
      repeats: Number.isInteger(entry.repeats) && entry.repeats >= 0 ? entry.repeats : 0,
      unit: alertWord(entry.unit),
      code
    });
  }
  if (typeof raw.open === 'boolean') {
    cls.open = raw.open;
    cls.opened_at = Number.isFinite(raw.opened_at) ? raw.opened_at : 0;
    cls.after = Number.isFinite(raw.after) ? raw.after : 0;
    cls.unit = alertWord(raw.unit);
    cls.code = alertWord(raw.code);
  } else {
    const firstOpen = [...cls.codes.values()].find((e) => e.open);
    if (firstOpen) {
      cls.open = true;
      cls.opened_at = firstOpen.opened_at;
      cls.unit = firstOpen.unit;
      cls.code = firstOpen.code;
    }
  }
  return cls;
}

function writeClassState(cls) {
  const codes = Object.create(null);
  for (const [code, entry] of cls.codes) {
    codes[code] = entry;
  }
  return {
    open: cls.open,
    opened_at: cls.opened_at,
    after: cls.after,
    unit: cls.unit,
    code: cls.code,
    codes
  };
}

// Per class the map of active alerts keyed by code (empty when clear). A class that is left out
// cannot be judged from this snapshot, and keeps what the owner was last told. A snapshot without the
// member alerts comes from a feed that does not report them yet; null says that the watch did not pass.
function judgeAlerts(snapshot, nowSec) {
  if (!(nowSec - snapshot.snapshot_rev <= HEARTBEAT_MAX_AGE_S)) {
    return { host: new Map([['no_heartbeat', { unit: 'server', code: 'no_heartbeat' }]]) };
  }
  if (snapshot.alerts === undefined) return { host: new Map() };
  if (!Array.isArray(snapshot.alerts)) {
    return { host: new Map([['no_watch_pass', { unit: 'ap-watch.service', code: 'no_watch_pass' }]]) };
  }
  const judged = { host: new Map(), delivery: new Map(), backup: new Map(), disk: new Map() };
  for (const a of snapshot.alerts) {
    if (a && a.class !== 'host' && Object.hasOwn(judged, a.class)) {
      const code = alertWord(a.code);
      if (!judged[a.class].has(code)) {
        judged[a.class].set(code, { unit: alertWord(a.unit), code });
      }
    }
  }
  return judged;
}

// One LINE push message. The retry key is drawn from the event, so an event that is sent again
// (a lost answer, a state read from an old KV copy) reaches the phone once: LINE answers 409.
async function sendLine(env, text, event) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(event)));
  hash[6] = (hash[6] & 0x0f) | 0x40;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
  try {
    const res = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
        'X-Line-Retry-Key': hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
      },
      body: JSON.stringify({ to: env.LINE_TARGET_ID, messages: [{ type: 'text', text }] }),
      signal: AbortSignal.timeout(10000)
    });
    // Nothing in the answer is read; an unread body would hold the connection open.
    await res.body?.cancel().catch(() => {});
    return res.ok || res.status === 409 ? 'sent' : `http_${res.status}`;
  } catch {
    return 'unreachable';
  }
}

// Brings what the owner was told in line with the last snapshot, tracked by class and code.
// A new code in an open class sends its own message; an open code repeats once a day; ending the
// last open code of a class sends one recovery message. A message that is not sent leaves the state
// as it was, so the next minute tries it again. The state is written once for all classes, because
// KV takes one write per second to a key. Without both secrets nothing is read or sent.
async function tellAlerts(env, nowSec) {
  if (!env.LINE_CHANNEL_ACCESS_TOKEN || !env.LINE_TARGET_ID) return;
  const raw = await env.SNAPSHOT_KV.get(KV_SNAPSHOT_KEY);
  const snapshot = raw ? JSON.parse(raw) : {};
  const rawState = JSON.parse((await env.SNAPSHOT_KV.get(ALERT_STATE_KEY)) || '{}');
  const told = rawState && typeof rawState === 'object' && !Array.isArray(rawState) ? rawState : {};
  let changed = false;
  for (const [name, active] of Object.entries(judgeAlerts(snapshot, nowSec))) {
    const cls = readClassState(Object.hasOwn(told, name) ? told[name] : null);
    let classChanged = false;

    for (const [code, alert] of active) {
      const last = cls.codes.get(code) || {
        open: false,
        opened_at: 0,
        sent_at: 0,
        repeats: 0,
        unit: alert.unit,
        code
      };
      if (last.open) {
        if (nowSec - last.sent_at < ALERT_REPEAT_S) continue;
        const repeats = last.repeats + 1;
        const next = { ...last, sent_at: nowSec, repeats, unit: alert.unit };
        const text = `[지속] ${ALERT_CLASSES[name]} · ${next.unit} · ${next.code} · ${kstTime(snapshot.snapshot_rev)}`;
        const result = await sendLine(env, text, `${name}:${code}:repeat:${last.opened_at}:${repeats}`);
        console.log(JSON.stringify({ event: 'alert', class: name, code, kind: 'repeat', open: true, result }));
        if (result !== 'sent') continue;
        cls.codes.set(code, next);
        classChanged = true;
        continue;
      }
      const wait = code === 'no_heartbeat' ? 0 : ALERT_REOPEN_S;
      if (last.sent_at > 0 && nowSec - last.sent_at < wait) continue;
      // Each retry key is drawn from the previous opening (opened_at for the code, after for the
      // class incident), so a replay from an old KV copy reuses the same key.
      const next = { open: true, opened_at: nowSec, sent_at: nowSec, repeats: 0, ...alert };
      const text = `[장애] ${ALERT_CLASSES[name]} · ${next.unit} · ${next.code} · ${kstTime(snapshot.snapshot_rev)}`;
      const result = await sendLine(env, text, `${name}:${code}:open:${last.opened_at}`);
      console.log(JSON.stringify({ event: 'alert', class: name, code, kind: 'open', open: true, result }));
      if (result !== 'sent') continue;
      cls.codes.set(code, next);
      if (!cls.open) {
        cls.after = cls.opened_at;
        cls.opened_at = nowSec;
        cls.open = true;
        cls.unit = alert.unit;
        cls.code = code;
      }
      classChanged = true;
    }

    if (active.size > 0) {
      for (const [code, entry] of cls.codes) {
        if (entry.open && !active.has(code)) {
          cls.codes.set(code, { ...entry, open: false });
          classChanged = true;
        }
      }
    } else if (cls.open) {
      const text = `[복구] ${ALERT_CLASSES[name]} · ${cls.unit} · ${cls.code} · ${kstTime(snapshot.snapshot_rev)}`;
      const result = await sendLine(env, text, `${name}:close:${cls.after}`);
      console.log(JSON.stringify({ event: 'alert', class: name, code: cls.code, kind: 'close', open: false, result }));
      if (result === 'sent') {
        cls.open = false;
        for (const [code, entry] of cls.codes) {
          if (entry.open) cls.codes.set(code, { ...entry, open: false });
        }
        classChanged = true;
      }
    }

    if (classChanged) {
      told[name] = writeClassState(cls);
      changed = true;
    }
  }
  if (changed) await env.SNAPSHOT_KV.put(ALERT_STATE_KEY, JSON.stringify(told));
}

export default {
  async scheduled(controller, env) {
    await tellAlerts(env, Math.floor(controller.scheduledTime / 1000));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    const hostname = url.hostname.toLowerCase();
    const nowSec = Math.floor(Date.now() / 1000);

    if (url.pathname === '/_internal/ingest') {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
      }
      return handleIngest(request, env, hostname, nowSec);
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD' });
    }

    // Fail-closed host & AUD resolution across ALL protected read paths (KM-1, KM-2)
    const authCfg = resolveOwnerAuthConfig(env, hostname);
    if (!authCfg.ok) {
      return jsonResponse({ error: authCfg.error }, 403);
    }
    const jwtCheck = await verifyAccessJwt(request, env, authCfg.auds, nowSec);
    if (!jwtCheck.ok) {
      return jsonResponse({ error: jwtCheck.error }, 403);
    }

    if (url.pathname === '/api/v1/snapshot') {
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

    if (!env.ASSETS || typeof env.ASSETS.fetch !== 'function') {
      return jsonResponse({ error: 'assets_unavailable' }, 503);
    }

    // KM-3: rewrite /m and /m/ internally to canonical root `/` (NOT `/index.html`,
    // which triggers auto-trailing-slash 308 redirect), preserving query & GET/HEAD.
    let assetRequest = request;
    if (url.pathname === '/m' || url.pathname === '/m/') {
      const canonicalUrl = new URL('/', url.origin);
      canonicalUrl.search = url.search;
      assetRequest = new Request(canonicalUrl.toString(), {
        method: request.method,
        headers: request.headers
      });
    }

    const assetRes = await env.ASSETS.fetch(assetRequest);
    if (url.pathname === '/manifest.webmanifest' && assetRes.ok) {
      return withSecurityHeaders(assetRes, {
        'Content-Type': 'application/manifest+json; charset=utf-8',
        'Cache-Control': 'private, max-age=300'
      });
    }
    return withSecurityHeaders(assetRes);
  }
};
