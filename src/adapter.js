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

  var adapterState = {
    mode: 'offline',
    lastUpdatedMs: Date.parse(initialSnap.generated_at || '') || Date.now(),
    stale: false,
    authExpired: false,
    sse: null,
    pollTimer: null,
    listeners: new Set()
  };

  function isLiveHost() {
    if (window.location.protocol !== 'https:') return false;
    var h = window.location.hostname;
    return h === 'kcpalantir.tech' || h === 'www.kcpalantir.tech';
  }

  function notify() {
    adapterState.listeners.forEach(function (fn) {
      try { fn(KC.snap, adapterState); } catch (_err) { /* ignore */ }
    });
  }

  function applyFreshSnapshot(nextData) {
    if (!nextData || nextData.schema_version_format !== 'lifecycle-arch-snapshot/v1') return false;
    KC.snap = nextData;
    adapterState.lastUpdatedMs = Date.now();
    adapterState.stale = false;
    adapterState.authExpired = false;
    notify();
    return true;
  }

  function markAuthExpired() {
    adapterState.authExpired = true;
    adapterState.stale = true;
    disconnectLiveAdapter();
    notify();
  }

  function fetchLiveSnapshot() {
    if (document.hidden || adapterState.authExpired) return;
    window.fetch('/api/v1/snapshot', {
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'manual'
    }).then(function (res) {
      // Carbon SF-01: expired Cloudflare Access cookie returns opaque 302 redirect or 401/403
      if (res.type === 'opaqueredirect' || res.status === 401 || res.status === 403) {
        markAuthExpired();
        return null;
      }
      if (!res.ok) {
        adapterState.stale = true;
        notify();
        return null;
      }
      return res.json();
    }).then(function (data) {
      if (data) applyFreshSnapshot(data);
    }).catch(function () {
      adapterState.stale = true;
      notify();
    });
  }

  function connectLiveAdapter() {
    if (!isLiveHost() || adapterState.mode === 'live' || document.hidden || adapterState.authExpired) return;
    adapterState.mode = 'live';

    fetchLiveSnapshot();
    adapterState.pollTimer = window.setInterval(function () {
      if (document.hidden) return;
      if (Date.now() - adapterState.lastUpdatedMs > 90000) {
        adapterState.stale = true;
        notify();
      }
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
          adapterState.lastUpdatedMs = Date.now();
          adapterState.stale = false;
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
    applySnapshot: applyFreshSnapshot,
    markAuthExpired: markAuthExpired,
    isLiveHost: isLiveHost
  };
})(window);
