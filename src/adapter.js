(function (window) {
  'use strict';

  var KC = window.KC || (window.KC = {});
  var rawJsonEl = document.getElementById('lifecycle-arch-data');
  var initialSnap = {};
  try {
    initialSnap = JSON.parse(rawJsonEl ? rawJsonEl.textContent : '{}');
  } catch (_err) {
    initialSnap = {};
  }
  KC.snap = initialSnap;

  var REQUIRED_TOP_KEYS = [
    'schema_version_format',
    'snapshot_rev',
    'generated_at',
    'freshness_sla_seconds',
    'dashboard_target',
    'binaries',
    'host_health',
    'ontology_schema',
    'data_architecture',
    'live_metrics',
    'orchestrator',
    'lead_caps',
    'session_liveness',
    'counter_kpis',
    'telemetry_blind_spots'
  ];

  function parseGeneratedMs(snap) {
    if (!snap || typeof snap.generated_at !== 'string' || !snap.generated_at) return 0;
    var ms = Date.parse(snap.generated_at);
    return isFinite(ms) ? ms : 0;
  }

  function computeSlaMs(snap) {
    var s = snap && typeof snap.freshness_sla_seconds === 'number' && isFinite(snap.freshness_sla_seconds)
      ? snap.freshness_sla_seconds
      : 60;
    return Math.max(1, s) * 1000;
  }

  function parseRev(snap) {
    return snap && typeof snap.snapshot_rev === 'number' && isFinite(snap.snapshot_rev)
      ? snap.snapshot_rev
      : -1;
  }

  var adapterState = {
    mode: 'offline',
    generatedMs: parseGeneratedMs(initialSnap),
    lastUpdatedMs: parseGeneratedMs(initialSnap),
    lastSnapshotRev: parseRev(initialSnap),
    fetchSeq: 0,
    latestAppliedSeq: 0,
    stale: false,
    fetchError: false,
    lastErrorMsg: '',
    authExpired: false,
    sse: null,
    pollTimer: null,
    staleTimer: null,
    listeners: new Set()
  };

  function isLiveHost() {
    if (window.KC_FORCE_LIVE === true) return true;
    if (window.location.protocol !== 'https:') return false;
    var h = window.location.hostname.toLowerCase();
    return h === 'kcpalantir.tech' || h === 'www.kcpalantir.tech' || h === 'm.kcpalantir.tech';
  }

  function notify() {
    adapterState.listeners.forEach(function (fn) {
      try {
        fn(KC.snap, adapterState);
      } catch (err) {
        if (window.console && typeof window.console.error === 'function') {
          window.console.error('adapter listener error:', err);
        }
      }
    });
  }

  function clearStaleTimer() {
    if (adapterState.staleTimer) {
      window.clearTimeout(adapterState.staleTimer);
      adapterState.staleTimer = null;
    }
  }

  function checkFreshness(snap) {
    var prev = adapterState.stale;
    var genMs = parseGeneratedMs(snap);
    adapterState.generatedMs = genMs;
    if (!genMs) {
      adapterState.stale = true;
      return adapterState.stale !== prev;
    }
    var ageMs = Date.now() - genMs;
    adapterState.stale = ageMs > computeSlaMs(snap);
    return adapterState.stale !== prev;
  }

  function scheduleStaleCheck(snap) {
    clearStaleTimer();
    var genMs = parseGeneratedMs(snap);
    if (!genMs || adapterState.stale || adapterState.authExpired) return;
    var remaining = computeSlaMs(snap) - (Date.now() - genMs) + 50;
    if (remaining > 0 && remaining <= 86400000) {
      adapterState.staleTimer = window.setTimeout(function () {
        adapterState.staleTimer = null;
        if (checkFreshness(KC.snap)) notify();
      }, remaining);
    }
  }

  function isValidSnapshot(nextData) {
    if (!nextData || typeof nextData !== 'object' || Array.isArray(nextData)) return false;
    if (nextData.schema_version_format !== 'lifecycle-arch-snapshot/v1') return false;
    for (var i = 0; i < REQUIRED_TOP_KEYS.length; i += 1) {
      if (!Object.prototype.hasOwnProperty.call(nextData, REQUIRED_TOP_KEYS[i]) || nextData[REQUIRED_TOP_KEYS[i]] === null) {
        return false;
      }
    }
    if (typeof nextData.snapshot_rev !== 'number' || !isFinite(nextData.snapshot_rev)) return false;
    if (typeof nextData.generated_at !== 'string' || !parseGeneratedMs(nextData)) return false;
    if (typeof nextData.freshness_sla_seconds !== 'number' || !isFinite(nextData.freshness_sla_seconds) || nextData.freshness_sla_seconds <= 0) return false;
    if (typeof nextData.ontology_schema !== 'object' || typeof nextData.ontology_schema.live_version !== 'number' || !isFinite(nextData.ontology_schema.live_version)) return false;
    return true;
  }

  function applyFreshSnapshot(nextData, reqSeq) {
    if (adapterState.authExpired) return false;
    if (typeof reqSeq === 'number' && reqSeq < adapterState.latestAppliedSeq) {
      return false;
    }
    if (!isValidSnapshot(nextData)) {
      markFetchError('invalid snapshot schema', reqSeq);
      return false;
    }
    var nextRev = parseRev(nextData);
    if (nextRev >= 0 && adapterState.lastSnapshotRev >= 0 && nextRev < adapterState.lastSnapshotRev) {
      return false;
    }
    KC.snap = nextData;
    adapterState.lastUpdatedMs = Date.now();
    adapterState.lastSnapshotRev = Math.max(adapterState.lastSnapshotRev, nextRev);
    if (typeof reqSeq === 'number') {
      adapterState.latestAppliedSeq = Math.max(adapterState.latestAppliedSeq, reqSeq);
    }
    adapterState.fetchError = false;
    adapterState.lastErrorMsg = '';
    // SF-08: evaluate freshness from real snapshot generated_at + exact SLA and schedule expiry flip
    checkFreshness(nextData);
    scheduleStaleCheck(nextData);
    notify();
    return true;
  }

  function markAuthExpired() {
    adapterState.authExpired = true;
    adapterState.stale = true;
    adapterState.fetchError = false;
    disconnectLiveAdapter();
    notify();
  }

  function markFetchError(msg, reqSeq) {
    if (adapterState.authExpired) return;
    if (typeof reqSeq === 'number' && reqSeq < adapterState.latestAppliedSeq) return;
    adapterState.fetchError = true;
    adapterState.stale = true;
    adapterState.lastErrorMsg = String(msg || 'snapshot fetch failed');
    clearStaleTimer();
    notify();
  }

  function fetchLiveSnapshot() {
    if (document.hidden || adapterState.authExpired) return Promise.resolve(false);
    var reqSeq = ++adapterState.fetchSeq;
    return window.fetch('/api/v1/snapshot', {
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'manual'
    }).then(function (res) {
      if (adapterState.authExpired) return { __abort: true };
      if (reqSeq < adapterState.latestAppliedSeq) return { __abort: true };
      // Carbon SF-01: expired Cloudflare Access cookie returns opaque 302 redirect or 401/403
      if (res.type === 'opaqueredirect' || res.status === 401 || res.status === 403) {
        markAuthExpired();
        return { __abort: true };
      }
      if (!res.ok) {
        markFetchError('HTTP ' + res.status, reqSeq);
        return { __abort: true };
      }
      return res.json();
    }).then(function (data) {
      if (adapterState.authExpired) return false;
      if (data && data.__abort) return false;
      if (data === null || data === undefined) {
        markFetchError('empty snapshot response', reqSeq);
        return false;
      }
      return applyFreshSnapshot(data, reqSeq);
    }).catch(function (err) {
      if (adapterState.authExpired) return false;
      markFetchError(err && err.message ? err.message : 'network error', reqSeq);
      return false;
    });
  }

  function connectLiveAdapter() {
    if (!isLiveHost() || adapterState.mode === 'live' || document.hidden || adapterState.authExpired) return;
    adapterState.mode = 'live';

    fetchLiveSnapshot();
    adapterState.pollTimer = window.setInterval(function () {
      if (document.hidden) return;
      if (checkFreshness(KC.snap)) notify();
      fetchLiveSnapshot();
    }, 30000);

    // Phase-2 EventSource hook (disabled gracefully when server returns 404/no stream)
    if (typeof window.EventSource === 'function' && window.KC_ENABLE_SSE === true) {
      try {
        var es = new window.EventSource('/api/v1/stream', { withCredentials: true });
        adapterState.sse = es;
        es.addEventListener('snapshot_rev', function () {
          fetchLiveSnapshot();
        });
        es.addEventListener('heartbeat', function () {
          if (checkFreshness(KC.snap)) notify();
        });
        es.addEventListener('error', function () {
          es.close();
          adapterState.sse = null;
        });
      } catch (_err) {
        adapterState.sse = null;
      }
    }
  }

  function disconnectLiveAdapter() {
    clearStaleTimer();
    if (adapterState.pollTimer) {
      window.clearInterval(adapterState.pollTimer);
      adapterState.pollTimer = null;
    }
    if (adapterState.sse) {
      adapterState.sse.close();
      adapterState.sse = null;
    }
    adapterState.mode = 'offline';
  }

  window.KC_DASHBOARD_ADAPTER = {
    getSnapshot: function () { return KC.snap; },
    getState: function () { return adapterState; },
    onUpdate: function (fn) {
      adapterState.listeners.add(fn);
      return function () { adapterState.listeners.delete(fn); };
    },
    connect: connectLiveAdapter,
    disconnect: disconnectLiveAdapter,
    fetchNow: fetchLiveSnapshot,
    applySnapshot: applyFreshSnapshot,
    checkFreshness: function () { var c = checkFreshness(KC.snap); if (c) notify(); return c; },
    markAuthExpired: markAuthExpired,
    markFetchError: markFetchError,
    isLiveHost: isLiveHost
  };
})(window);
