(function (window) {
  'use strict';

  var KC = window.KC;
  var state = KC.state;
  var LAYERS = KC.LAYERS;
  var NODES = KC.NODES;
  var NODE_MAP = KC.NODE_MAP;
  var EDGES = KC.EDGES;
  var SCENARIOS = KC.SCENARIOS;
  var GLOSSARY = KC.GLOSSARY;
  var escHtml = KC.escHtml;
  var fmtNum = KC.fmtNum;
  var resolveNodeId = KC.resolveNodeId;
  var getLayerForNode = KC.getLayerForNode;

  var VALID_TABS = ['orbit', 'decks', 'ontology', 'flows', 'glossary'];
  var VALID_VIEWS = ['mobile', 'desktop'];
  var VALID_MODES = ['LIVE'].concat(Object.keys(SCENARIOS));
  var VALID_LAYERS = ['ALL', 'l4', 'l3', 'l2', 'l1'];
  var VALID_DETENTS = ['peek', 'half', 'full'];

  var restoringFromHistory = false;
  var initialDeepLinkedNode = null;
  var sheetDrag = null;
  var deckFilterScroll = 'ALL';

  function el(id) {
    return document.getElementById(id);
  }

  function isLiveSnapshot() {
    var aState = window.KC_DASHBOARD_ADAPTER.getState();
    return aState && aState.mode === 'live' && !aState.authExpired && !aState.fetchError;
  }

  function getProvenanceLabel(val, isLiveMetric) {
    if (val === null || val === undefined || val === '') return '미측정';
    if (isLiveMetric) return isLiveSnapshot() ? 'PG' : '기준';
    return '기준';
  }

  function buildUrlFromState() {
    var params = new URLSearchParams();
    if (VALID_VIEWS.indexOf(state.viewMode) >= 0) {
      params.set('view', state.viewMode);
    }
    if (state.viewMode === 'mobile' && state.mobileTab && state.mobileTab !== 'orbit') {
      params.set('tab', state.mobileTab);
    }
    if (state.mode && state.mode !== 'LIVE' && VALID_MODES.indexOf(state.mode) >= 0) {
      params.set('mode', state.mode);
      if (state.scenarioStep > 0) {
        params.set('step', String(state.scenarioStep));
      }
    }
    if (state.activeLayer && state.activeLayer !== 'ALL' && VALID_LAYERS.indexOf(state.activeLayer) >= 0) {
      params.set('layer', state.activeLayer);
    }
    if (state.readerOpen && state.selectedNodeId) {
      params.set('node', resolveNodeId(state.selectedNodeId));
    }
    var qs = params.toString();
    var pName = window.location.pathname || '/';
    return pName + (qs ? '?' + qs : '') + (window.location.hash || '');
  }

  function syncHistory(pushEntry) {
    if (restoringFromHistory) return;
    if (!window.history || typeof window.history.replaceState !== 'function') return;
    var nextUrl = buildUrlFromState();
    var curUrl = (window.location.pathname || '/') + (window.location.search || '') + (window.location.hash || '');
    if (nextUrl === curUrl) return;
    var histState = {
      viewMode: state.viewMode,
      mobileTab: state.mobileTab,
      mode: state.mode,
      scenarioStep: state.scenarioStep,
      activeLayer: state.activeLayer,
      nodeId: state.readerOpen && state.selectedNodeId ? resolveNodeId(state.selectedNodeId) : null
    };
    try {
      if (pushEntry && typeof window.history.pushState === 'function') {
        window.history.pushState(histState, '', nextUrl);
      } else {
        window.history.replaceState(histState, '', nextUrl);
      }
    } catch (_) {}
  }

  function applyUrlParams(rawSearch, fromPopState) {
    var params;
    try {
      params = new URLSearchParams(rawSearch || '');
    } catch (_) {
      return;
    }

    var qView = params.get('view');
    if (VALID_VIEWS.indexOf(qView) >= 0) {
      state.viewMode = qView;
      KC.safeSessionSet(KC.STORAGE_VIEW_MODE, qView);
    } else if (fromPopState) {
      state.viewMode = KC.resolveInitialViewMode();
    }

    var qTab = params.get('tab');
    state.mobileTab = VALID_TABS.indexOf(qTab) >= 0 ? qTab : 'orbit';

    var qMode = params.get('mode');
    var nextMode = VALID_MODES.indexOf(qMode) >= 0 ? qMode : 'LIVE';
    var qStep = parseInt(params.get('step') || '0', 10);
    if (nextMode !== 'LIVE' && SCENARIOS[nextMode]) {
      var stepLen = SCENARIOS[nextMode].steps.length;
      state.mode = nextMode;
      state.scenarioStep = Number.isFinite(qStep) && qStep >= 0 ? (qStep % stepLen) : 0;
    } else {
      state.mode = 'LIVE';
      state.scenarioStep = 0;
    }

    var qLayer = params.get('layer');
    state.activeLayer = VALID_LAYERS.indexOf(qLayer) >= 0 ? qLayer : 'ALL';

    var qNodeRaw = params.get('node');
    var resolvedNode = qNodeRaw ? resolveNodeId(qNodeRaw) : null;
    if (resolvedNode && !NODE_MAP[resolvedNode]) {
      resolvedNode = null;
    }
    if (!fromPopState && resolvedNode) {
      initialDeepLinkedNode = resolvedNode;
    }

    applyViewModeDom();
    if (KC.simulator) {
      KC.simulator.setMode(state.mode, { silentMobile: true, skipHistory: true });
      if (state.mode !== 'LIVE' && SCENARIOS[state.mode]) {
        state.scenarioStep = Number.isFinite(qStep) && qStep >= 0
          ? (qStep % SCENARIOS[state.mode].steps.length)
          : 0;
        KC.simulator.updateScenarioBar();
      }
      KC.simulator.setActiveLayer(state.activeLayer, { silentMobile: true, skipHistory: true });
    }
    syncTabPanels();
    if (resolvedNode) {
      KC.reader.openNodeReader(resolvedNode, state.readerTab || 1, { skipHistory: true, detent: 'half' });
    } else if (state.readerOpen) {
      KC.reader.closeNodeReader({ skipHistory: true });
    }
    renderAllMobile();
  }

  function applyViewModeDom() {
    var isMob = state.viewMode === 'mobile';
    document.documentElement.dataset.view = state.viewMode;

    var shell = el('mobile-shell');
    if (shell) {
      shell.inert = !isMob;
      shell.setAttribute('aria-hidden', String(!isMob));
    }

    var readerEl = el('reading-stage');
    if (readerEl) {
      if (!isMob) {
        readerEl.removeAttribute('data-detent');
        readerEl.style.transform = '';
      } else if (state.readerOpen) {
        var det = VALID_DETENTS.indexOf(state.sheetDetent) >= 0 ? state.sheetDetent : 'half';
        setSheetDetent(det);
      } else {
        setSheetDetent('closed');
      }
      readerEl.inert = !state.readerOpen;
    }

    var deskToggle = el('btn-switch-mobile');
    if (deskToggle) {
      deskToggle.setAttribute('aria-pressed', String(isMob));
    }
    var mobToggle = el('m-btn-desktop');
    if (mobToggle) {
      mobToggle.setAttribute('aria-pressed', String(!isMob));
    }

    if (KC.engine3d && typeof KC.engine3d.resizeCanvas === 'function') {
      KC.engine3d.resizeCanvas();
    }
    if (KC.appHooks && typeof KC.appHooks.onViewOrTabChange === 'function') {
      KC.appHooks.onViewOrTabChange();
    }
  }

  function switchViewMode(nextMode, opts) {
    if (VALID_VIEWS.indexOf(nextMode) < 0) return;
    state.viewMode = nextMode;
    KC.safeSessionSet(KC.STORAGE_VIEW_MODE, nextMode);
    if (nextMode === 'mobile') {
      state.targetStageShiftRatio = 0;
      state.targetZoom = KC.defaultZoomForWidth(window.innerWidth);
    } else if (state.readerOpen) {
      var viewW = window.innerWidth;
      if (viewW > 960) {
        state.targetStageShiftRatio = state.readerWide ? 0.29 : 0.24;
        state.targetZoom = viewW <= 1440 ? (state.readerWide ? 0.54 : 0.62) : (state.readerWide ? 0.72 : 0.80);
      }
    } else {
      state.targetZoom = KC.defaultZoomForWidth(window.innerWidth);
    }
    applyViewModeDom();
    if (nextMode === 'mobile') {
      syncTabPanels();
      renderAllMobile();
    } else {
      // KF-2: always restore Canvas visibility & pointer-events when leaving ANY mobile tab
      syncTabPanels();
    }
    if (state.readerOpen && KC.reader) {
      KC.reader.renderReadingStage({ preserveState: true });
    }
    if (!opts || !opts.skipHistory) {
      syncHistory(false);
    }
    if (KC.appHooks && typeof KC.appHooks.updateDebugHandle === 'function') {
      KC.appHooks.updateDebugHandle();
    }
  }

  function syncTabPanels() {
    var isMob = state.viewMode === 'mobile';
    var tabs = document.querySelectorAll('#mobile-tabbar [data-mtab]');
    tabs.forEach(function (btn) {
      var active = btn.dataset.mtab === state.mobileTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    VALID_TABS.forEach(function (tabName) {
      var panel = el('mpanel-' + tabName);
      if (!panel) return;
      var active = isMob && state.mobileTab === tabName;
      panel.classList.toggle('is-active', active);
      panel.setAttribute('aria-hidden', String(!active));
      panel.inert = !active;
    });

    var orbitCanvas = el('orbital-canvas');
    if (orbitCanvas && isMob) {
      var showCanvas = state.mobileTab === 'orbit';
      orbitCanvas.style.visibility = showCanvas ? 'visible' : 'hidden';
      orbitCanvas.style.pointerEvents = showCanvas ? 'auto' : 'none';
      if (showCanvas && KC.engine3d) {
        KC.engine3d.resizeCanvas();
      }
    } else if (orbitCanvas) {
      orbitCanvas.style.visibility = 'visible';
      orbitCanvas.style.pointerEvents = 'auto';
    }

    if (KC.appHooks && typeof KC.appHooks.onViewOrTabChange === 'function') {
      KC.appHooks.onViewOrTabChange();
    }
  }

  function switchMobileTab(tabName, opts) {
    if (VALID_TABS.indexOf(tabName) < 0) return;
    state.mobileTab = tabName;
    syncTabPanels();
    if (tabName === 'decks') renderDecks();
    else if (tabName === 'ontology') renderOntology();
    else if (tabName === 'flows') renderFlows();
    else if (tabName === 'glossary') renderGlossary();
    else if (tabName === 'orbit') renderOrbitChrome();

    if (!opts || !opts.skipHistory) {
      syncHistory(true);
    }
    if (KC.appHooks && typeof KC.appHooks.updateDebugHandle === 'function') {
      KC.appHooks.updateDebugHandle();
    }
  }

  function setSheetDetent(detent) {
    var readerEl = el('reading-stage');
    if (!readerEl) return;
    var next = detent === 'closed' || VALID_DETENTS.indexOf(detent) >= 0 ? detent : 'half';
    state.sheetDetent = next;
    readerEl.dataset.detent = next;
    readerEl.style.transform = '';
    var cycleBtn = el('btn-sheet-detent');
    if (cycleBtn) {
      var lbl = next === 'peek' ? '절반' : next === 'half' ? '전체' : '축소';
      cycleBtn.textContent = lbl;
      cycleBtn.setAttribute('aria-label', '시트 높이 전환: ' + lbl);
    }
  }

  function cycleSheetDetent() {
    if (state.sheetDetent === 'peek') setSheetDetent('half');
    else if (state.sheetDetent === 'half') setSheetDetent('full');
    else setSheetDetent('peek');
    if (KC.appHooks && typeof KC.appHooks.updateDebugHandle === 'function') {
      KC.appHooks.updateDebugHandle();
    }
  }

  function onReaderOpen(canonId, opts) {
    if (state.viewMode === 'mobile') {
      var det = opts && VALID_DETENTS.indexOf(opts.detent) >= 0 ? opts.detent : 'half';
      setSheetDetent(det);
      renderOrbitChrome();
    }
    if (!opts || !opts.skipHistory) {
      syncHistory(true);
    }
    if (KC.appHooks && typeof KC.appHooks.updateDebugHandle === 'function') {
      KC.appHooks.updateDebugHandle();
    }
    void canonId;
  }

  function onReaderClose(opts) {
    if (state.viewMode === 'mobile') {
      setSheetDetent('closed');
      renderOrbitChrome();
    }
    if (!opts || !opts.skipHistory) {
      if (initialDeepLinkedNode) {
        initialDeepLinkedNode = null;
        syncHistory(false);
      } else {
        syncHistory(false);
      }
    }
    if (KC.appHooks && typeof KC.appHooks.updateDebugHandle === 'function') {
      KC.appHooks.updateDebugHandle();
    }
  }

  function renderTopBar() {
    var snap = KC.snap || {};
    var aState = window.KC_DASHBOARD_ADAPTER.getState();
    var os = snap.ontology_schema || {};
    var hh = snap.host_health || {};
    var ver = os.live_version != null ? os.live_version : '-';

    var badgeEl = el('m-live-badge');
    var labelEl = el('m-live-label');
    if (badgeEl && labelEl) {
      badgeEl.classList.remove('is-live', 'is-stale', 'is-offline', 'is-auth', 'is-err');
      if (aState.authExpired) {
        badgeEl.classList.add('is-auth');
        labelEl.textContent = 'AUTH';
      } else if (aState.fetchError) {
        badgeEl.classList.add('is-err');
        labelEl.textContent = 'ERR';
      } else if (aState.stale && aState.mode === 'live') {
        badgeEl.classList.add('is-stale');
        labelEl.textContent = 'STALE';
      } else if (aState.mode === 'live') {
        badgeEl.classList.add('is-live');
        labelEl.textContent = 'LIVE';
      } else {
        badgeEl.classList.add('is-offline');
        labelEl.textContent = 'OFFLINE';
      }
    }

    var pillEl = el('m-telemetry-pill');
    if (pillEl) {
      var pcPart = hh.pc_cpus != null ? (hh.pc_cpus + 't') : '-';
      var poolPart = hh.top_pool_provider ? String(hh.top_pool_provider) : '-';
      pillEl.textContent = 'w@' + ver + ' · ' + pcPart + ' · ' + poolPart;
    }
  }

  function renderOrbitChrome() {
    var rail = el('m-orbit-layer-rail');
    if (rail) {
      var btns = [{ id: 'ALL', label: 'ALL (' + NODES.length + ')' }].concat(
        LAYERS.map(function (l) { return { id: l.id, label: l.code }; })
      );
      rail.innerHTML = btns.map(function (b) {
        var active = state.activeLayer === b.id;
        return '<button type="button" class="m-chip m-layer-chip ' + (b.id !== 'ALL' ? 'lf-' + b.id : '') + (active ? ' is-active' : '') + '" data-m-layer="' + escHtml(b.id) + '" aria-pressed="' + String(active) + '">' + escHtml(b.label) + '</button>';
      }).join('');
    }

    var peekEl = el('m-orbit-peek');
    if (!peekEl) return;
    var activeId = state.selectedNodeId;
    if (!activeId && state.mode !== 'LIVE' && SCENARIOS[state.mode]) {
      var scStep = SCENARIOS[state.mode].steps[state.scenarioStep % SCENARIOS[state.mode].steps.length];
      // KF-7: prefer authoritative steps[].nodes array over single node field
      var firstNode = scStep && Array.isArray(scStep.nodes) && scStep.nodes.length > 0 ? scStep.nodes[0] : (scStep && scStep.node);
      if (firstNode) activeId = resolveNodeId(firstNode);
    }
    var node = activeId ? NODE_MAP[activeId] : null;
    if (!node) {
      peekEl.classList.add('is-empty');
      peekEl.innerHTML = '<div class="m-peek-hint">노드를 탭해 상세 보기 · 두 손가락 확대·축소</div>';
      return;
    }
    peekEl.classList.remove('is-empty');
    var layerObj = getLayerForNode(node);
    var title = KC.bindings.renderTemplate(node.shortTitle || node.name, KC.snap);
    var metric = KC.bindings.renderTemplate(node.liveMetric, KC.snap);
    var prov = classifyNodeMetricProvenance(node, metric, isLiveSnapshot());
    peekEl.innerHTML = '' +
      '<div class="m-peek-info">' +
        '<div class="m-peek-meta">' +
          '<span class="m-layer-badge ' + escHtml(layerObj.accent) + '">' + escHtml(layerObj.code) + '</span>' +
          '<span class="m-prov-tag ' + (prov.isPg ? 'pg' : '') + '">' + escHtml(prov.label) + '</span>' +
        '</div>' +
        '<div class="m-peek-title">' + escHtml(title) + '</div>' +
        '<div class="m-peek-metric">' + escHtml(metric) + '</div>' +
      '</div>' +
      '<button type="button" class="m-btn-primary m-peek-open" data-m-open-node="' + escHtml(node.id) + '">상세 열기</button>';
  }

  var LIVE_METRIC_PATHS = [
    'live_metrics.',
    'counter_kpis.',
    'session_liveness.',
    'orchestrator.',
    'data_architecture.core_tables.',
    'data_architecture.work_schema_size_mb',
    'host_health.active_holds',
    'host_health.open_findings',
    'host_health.services_unhealthy',
    'host_health.write_set_overlaps',
    'host_health.vps_load',
    'host_health.pc_online',
    'host_health.pc_load_1m',
    'host_health.intents_total',
    'host_health.top_pool_',
    'host_health.services.'
  ];

  function classifyNodeMetricProvenance(node, renderedMetric, liveNow) {
    if (!renderedMetric || renderedMetric.indexOf('미측정') >= 0) {
      return { label: '미측정', isPg: false };
    }
    if (!liveNow) {
      return { label: '기준', isPg: false };
    }
    var tpl = (node && typeof node.liveMetric === 'string') ? node.liveMetric : '';
    var re = /\{\{([a-zA-Z0-9_.\-]+)/g;
    var match;
    var hasLivePath = false;
    var hasNonLivePath = false;
    while ((match = re.exec(tpl)) !== null) {
      var p = match[1];
      var isLiveField = LIVE_METRIC_PATHS.some(function (rule) {
        return rule.charAt(rule.length - 1) === '.' || rule.charAt(rule.length - 1) === '_'
          ? p.indexOf(rule) === 0
          : p === rule;
      });
      if (isLiveField) hasLivePath = true;
      else hasNonLivePath = true;
    }
    if (hasLivePath && !hasNonLivePath) return { label: 'PG', isPg: true };
    if (hasLivePath && hasNonLivePath) return { label: 'PG·설정', isPg: true };
    return { label: '설정', isPg: false };
  }

  function renderDecks() {
    var root = el('m-decks-content');
    var nav = el('m-decks-jumpbar');
    if (!root || !nav) return;

    var grouped = {};
    LAYERS.forEach(function (l) { grouped[l.id] = []; });
    NODES.forEach(function (n) {
      var lo = getLayerForNode(n);
      grouped[lo.id].push(n);
    });

    nav.innerHTML = LAYERS.map(function (l) {
      var active = deckFilterScroll === l.id;
      return '<button type="button" class="m-deck-jump ' + escHtml(l.accent) + (active ? ' is-active' : '') + '" data-m-deck-jump="' + escHtml(l.id) + '">' + escHtml(l.code) + ' (' + grouped[l.id].length + ')</button>';
    }).join('');

    var snap = KC.snap || {};
    var liveNow = isLiveSnapshot();

    root.innerHTML = LAYERS.map(function (lo) {
      var list = grouped[lo.id] || [];
      return '<section class="m-deck-section" id="m-deck-' + escHtml(lo.id) + '" aria-label="' + escHtml(lo.shortLabel) + '">' +
        '<header class="m-deck-head">' +
          '<span class="m-layer-badge ' + escHtml(lo.accent) + '">' + escHtml(lo.code) + '</span>' +
          '<h2 class="m-deck-title">' + escHtml(lo.shortLabel) + '</h2>' +
          '<span class="m-deck-count">' + list.length + '</span>' +
        '</header>' +
        '<div class="m-card-stack">' +
        list.map(function (node) {
          var st = KC.bindings.evalStatus(node, snap, state.sim);
          var title = KC.bindings.renderTemplate(node.name, snap);
          var role = KC.bindings.renderTemplate(node.role, snap);
          var metric = KC.bindings.renderTemplate(node.liveMetric, snap);
          // KF-6: per-field provenance derived from actual binding token paths
          var prov = classifyNodeMetricProvenance(node, metric, liveNow);
          var summary = (node.plain && node.plain.what) ? node.plain.what : '';
          var upEdges = EDGES.filter(function (e) { return e.to === node.id; });
          var downEdges = EDGES.filter(function (e) { return e.from === node.id; });
          var chips = []
            .concat(upEdges.slice(0, 2).map(function (e) {
              var n = NODE_MAP[e.from];
              return '<button type="button" class="edge-jump-chip is-up" data-m-jump-card="' + escHtml(e.from) + '">← ' + escHtml(KC.bindings.renderTemplate(n ? n.shortTitle : e.from, snap)) + '</button>';
            }))
            .concat(downEdges.slice(0, 2).map(function (e) {
              var n = NODE_MAP[e.to];
              return '<button type="button" class="edge-jump-chip is-down" data-m-jump-card="' + escHtml(e.to) + '">→ ' + escHtml(KC.bindings.renderTemplate(n ? n.shortTitle : e.to, snap)) + '</button>';
            }));
          return '<article class="m-node-card ' + escHtml(lo.accent) + '" id="m-node-card-' + escHtml(node.id) + '">' +
            '<div class="m-nc-top">' +
              '<span class="m-nc-role">' + escHtml(role) + '</span>' +
              '<span class="m-status-pill ' + escHtml(st.kind) + '">' + escHtml(st.symbol + ' ' + st.label) + '</span>' +
            '</div>' +
            '<h3 class="m-nc-title">' + escHtml(title) + '</h3>' +
            '<p class="m-nc-summary">' + escHtml(summary) + '</p>' +
            '<div class="m-nc-metric-row">' +
              '<span class="m-prov-tag ' + (prov.isPg ? 'pg' : '') + '">' + escHtml(prov.label) + '</span>' +
              '<span class="m-nc-metric">' + escHtml(metric) + '</span>' +
            '</div>' +
            (chips.length ? '<div class="m-edge-chip-row">' + chips.join('') + '</div>' : '') +
            '<button type="button" class="m-card-cta" data-m-open-node="' + escHtml(node.id) + '">상세 원리 · 용어 열기</button>' +
          '</article>';
        }).join('') +
        '</div>' +
      '</section>';
    }).join('');
  }

  function renderOntology() {
    var root = el('m-ontology-content');
    if (!root) return;
    var snap = KC.snap || {};
    var os = snap.ontology_schema || {};
    var hh = snap.host_health || {};
    var lm = snap.live_metrics || {};
    var ck = snap.counter_kpis || {};
    var a1h = lm.action_log_1h || {};
    var owing = ck.units_owing_use || {};
    var ver = os.live_version != null ? os.live_version : '미측정';
    var actionTotal = os.action_type_count;
    var actionCrit = os.actions_with_criteria;
    var fmtPct = KC.maturity && KC.maturity.fmtPct ? KC.maturity.fmtPct : function (v) { return typeof v === 'number' ? v + '%' : '미측정'; };
    var critPct = (typeof actionTotal === 'number' && actionTotal > 0 && typeof actionCrit === 'number')
      ? fmtPct((actionCrit / actionTotal) * 100)
      : '미측정';
    var liveProv = isLiveSnapshot() ? 'PG' : '기준';

    var schemaCards = [
      { k: 'Objects', v: os.object_type_count, p: getProvenanceLabel(os.object_type_count, false) },
      { k: 'Links', v: os.link_type_count, p: getProvenanceLabel(os.link_type_count, false) },
      { k: 'Actions', v: actionTotal, p: getProvenanceLabel(actionTotal, false) },
      { k: 'Criteria', v: (actionCrit != null ? (actionCrit + ' (' + critPct + ')') : null), p: getProvenanceLabel(actionCrit, false) },
      { k: 'Functions', v: os.function_count, p: getProvenanceLabel(os.function_count, false) },
      { k: 'Views', v: os.view_count, p: getProvenanceLabel(os.view_count, false) },
      { k: 'Grants', v: os.grant_count, p: getProvenanceLabel(os.grant_count, false) }
    ];

    var healthItems = [
      { k: 'Active Holds', v: hh.active_holds, warn: (hh.active_holds || 0) > 0 },
      { k: 'Open Findings', v: hh.open_findings, warn: (hh.open_findings || 0) > 0 },
      { k: 'Services Unhealthy', v: hh.services_unhealthy, warn: (hh.services_unhealthy || 0) > 0 },
      { k: 'Overlaps', v: hh.write_set_overlaps, warn: (hh.write_set_overlaps || 0) > 0 },
      { k: 'Owing Use', v: owing.canonical_count, warn: (owing.canonical_count || 0) > 0 },
      { k: '1h Refused', v: a1h.refused, warn: (a1h.refused || 0) > 0 }
    ];

    var kpiCards = KC.maturity && typeof KC.maturity.getMaturityCards === 'function'
      ? KC.maturity.getMaturityCards(snap)
      : [];

    var l3Nodes = NODES.filter(function (n) { return getLayerForNode(n).id === 'l3'; });

    root.innerHTML = '' +
      '<section class="m-section">' +
        '<div class="m-section-kicker">SCHEMA · work@' + escHtml(String(ver)) + ' <span class="m-prov-tag ' + (isLiveSnapshot() ? 'pg' : '') + '">' + escHtml(liveProv) + '</span></div>' +
        '<h2 class="m-section-title">Ontology 스키마 현황</h2>' +
        '<div class="m-stat-grid">' +
          schemaCards.map(function (c) {
            var valStr = c.v === null || c.v === undefined || c.v === '' ? '미측정' : (typeof c.v === 'number' ? fmtNum(c.v) : String(c.v));
            return '<div class="m-stat-card">' +
              '<div class="m-stat-k">' + escHtml(c.k) + ' <span class="m-prov-tag">' + escHtml(c.p) + '</span></div>' +
              '<div class="m-stat-v">' + escHtml(valStr) + '</div>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</section>' +

      '<section class="m-section">' +
        '<div class="m-section-kicker">OPERATIONAL HEALTH · <span class="m-prov-tag ' + (isLiveSnapshot() ? 'pg' : '') + '">' + escHtml(liveProv) + '</span></div>' +
        '<h2 class="m-section-title">운영 상태 요약</h2>' +
        '<div class="m-health-strip">' +
          healthItems.map(function (h) {
            var valStr = h.v === null || h.v === undefined ? '미측정' : fmtNum(h.v);
            return '<div class="m-health-item' + (h.warn && h.v != null ? ' is-warn' : '') + '">' +
              '<span class="m-hi-k">' + escHtml(h.k) + '</span>' +
              '<strong class="m-hi-v">' + escHtml(valStr) + '</strong>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</section>' +

      '<section class="m-section">' +
        '<div class="m-section-kicker">OPUS S3 · COUNTER-METRIC KPIs</div>' +
        '<h2 class="m-section-title">대응 지표 기반 KPI</h2>' +
        '<div class="m-kpi-stack">' +
          kpiCards.map(function (kc) {
            return '<div class="m-kpi-card' + (kc.highlight ? ' is-hl' : '') + '">' +
              '<div class="m-kc-head"><span>' + escHtml(kc.label) + '</span><span class="m-prov-tag ' + (kc.provenance === 'PG' && isLiveSnapshot() ? 'pg' : '') + '">' + escHtml(kc.provenance === '미측정' ? '미측정' : (isLiveSnapshot() ? 'PG' : '기준')) + '</span></div>' +
              '<div class="m-kc-val">' + escHtml(kc.value) + '</div>' +
              '<div class="m-kc-sub">' + escHtml(kc.sub) + '</div>' +
            '</div>';
          }).join('') +
        '</div>' +
      '</section>' +

      '<section class="m-section">' +
        '<div class="m-section-kicker">L3 ONTOLOGY NODES (' + l3Nodes.length + ')</div>' +
        '<h2 class="m-section-title">핵심 L3 노드 바로 열기</h2>' +
        '<div class="m-jump-list">' +
          l3Nodes.map(function (n) {
            return '<button type="button" class="m-jump-row" data-m-open-node="' + escHtml(n.id) + '">' +
              '<span class="m-layer-badge l3">L3</span>' +
              '<span class="m-jr-text">' + escHtml(KC.bindings.renderTemplate(n.name, snap)) + '</span>' +
              '<span class="m-jr-arrow">→</span>' +
            '</button>';
          }).join('') +
        '</div>' +
      '</section>';
  }

  function renderFlows() {
    var root = el('m-flows-content');
    if (!root) return;
    var snap = KC.snap || {};
    var scKeys = Object.keys(SCENARIOS);
    var railHtml = ['LIVE'].concat(scKeys).map(function (m) {
      var active = state.mode === m;
      return '<button type="button" class="m-chip m-mode-chip' + (active ? (m === 'LIVE' ? ' is-live-active' : ' is-sc-active') : '') + '" data-m-mode="' + escHtml(m) + '" aria-pressed="' + String(active) + '">' + escHtml(m) + '</button>';
    }).join('');

    var stepCardHtml;
    if (state.mode === 'LIVE' || !SCENARIOS[state.mode]) {
      stepCardHtml = '' +
        '<div class="m-flow-card">' +
          '<div class="m-flow-badge">LIVE MODE</div>' +
          '<h3 class="m-flow-title">실시간 아키텍처 상태 보기</h3>' +
          '<p class="m-flow-desc">상단에서 S1–S7 시나리오를 선택하면 단계별 실제 경로와 관련 노드를 순서대로 확인할 수 있습니다.</p>' +
          '<button type="button" class="m-btn-primary m-full-btn" data-m-goto-orbit="1">3D Orbit에서 보기</button>' +
        '</div>';
    } else {
      var sc = SCENARIOS[state.mode];
      var stepIdx = state.scenarioStep % sc.steps.length;
      var step = sc.steps[stepIdx];
      var nodeChips = (step.nodes || []).map(function (nid) {
        var rId = resolveNodeId(nid);
        var n = NODE_MAP[rId];
        return '<button type="button" class="edge-jump-chip" data-m-open-node="' + escHtml(rId) + '">' + escHtml(KC.bindings.renderTemplate(n ? n.shortTitle : rId, snap)) + '</button>';
      }).join('');
      var edgeSummary = (step.edges || []).map(function (pair) {
        var a = NODE_MAP[resolveNodeId(pair[0])];
        var b = NODE_MAP[resolveNodeId(pair[1])];
        var aLabel = a ? KC.bindings.renderTemplate(a.shortTitle, snap) : pair[0];
        var bLabel = b ? KC.bindings.renderTemplate(b.shortTitle, snap) : pair[1];
        return '<li class="m-edge-li"><span>' + escHtml(aLabel) + '</span> <span class="m-edge-arrow">→</span> <span>' + escHtml(bLabel) + '</span></li>';
      }).join('');
      stepCardHtml = '' +
        '<div class="m-flow-card">' +
          '<div class="m-flow-top">' +
            '<span class="m-flow-badge">' + escHtml(sc.code) + ' · Step ' + (stepIdx + 1) + '/' + sc.steps.length + '</span>' +
            '<span class="m-flow-playstate">' + (state.playing ? '자동 재생 중' : '일시정지') + '</span>' +
          '</div>' +
          '<div class="m-flow-sc-title">' + escHtml(sc.title) + '</div>' +
          '<h3 class="m-flow-title">' + escHtml(step.title) + '</h3>' +
          '<p class="m-flow-desc">' + escHtml(step.desc) + '</p>' +
          '<div class="m-flow-controls">' +
            '<button type="button" class="m-ctrl-btn" data-m-step="-1" aria-label="이전 단계">◀ 이전</button>' +
            '<button type="button" class="m-ctrl-btn is-primary" data-m-toggle-play="1" aria-label="재생 또는 일시정지">' + (state.playing ? '❚❚ 일시정지' : '▶ 재생') + '</button>' +
            '<button type="button" class="m-ctrl-btn" data-m-step="1" aria-label="다음 단계">다음 ▶</button>' +
          '</div>' +
          (nodeChips ? '<div class="m-sub-label">관련 노드 (' + (step.nodes || []).length + ')</div><div class="m-edge-chip-row">' + nodeChips + '</div>' : '') +
          (edgeSummary ? '<div class="m-sub-label">연결 경로 (' + (step.edges || []).length + ')</div><ul class="m-edge-list">' + edgeSummary + '</ul>' : '') +
          '<button type="button" class="m-btn-primary m-full-btn" data-m-goto-orbit="1">3D Orbit에서 보기</button>' +
        '</div>';
    }

    var simCards = [
      { key: 'pcOffline', title: 'PC Offline (pc_unreachable)', desc: 'Local PC 단절 시 GitHub CI 우회 경로 표시', on: state.sim.pcOffline, cls: 'is-err' },
      { key: 'g1Attack', title: 'G1 Refusal (submission_criteria)', desc: '자체 리뷰·고아 리뷰 거부 동작 표시', on: state.sim.g1Attack, cls: 'is-err' },
      { key: 'rollbackDrill', title: 'PG17 전환 롤백 시뮬레이션 (이력)', desc: '2026-12-19 전환 당시 SQLite 복원 경로 (현재 제거 · PG17 백업 사용)', on: state.sim.rollbackDrill, cls: 'is-warn' }
    ];

    root.innerHTML = '' +
      '<section class="m-section">' +
        '<div class="m-section-kicker">SCENARIOS · S1–S7</div>' +
        '<div class="m-chip-rail" role="group" aria-label="시나리오 선택">' + railHtml + '</div>' +
        stepCardHtml +
      '</section>' +
      '<section class="m-section">' +
        '<div class="m-section-kicker">READ-ONLY FAILURE SIMULATORS</div>' +
        '<h2 class="m-section-title">장애 시뮬레이션 토글</h2>' +
        '<div class="m-sim-stack">' +
          simCards.map(function (s) {
            return '<button type="button" class="m-sim-card ' + (s.on ? ('is-on ' + s.cls) : '') + '" data-m-sim="' + escHtml(s.key) + '" aria-pressed="' + String(s.on) + '">' +
              '<span class="m-sim-copy">' +
                '<span class="m-sim-title">' + escHtml(s.title) + '</span>' +
                '<span class="m-sim-desc">' + escHtml(s.desc) + '</span>' +
              '</span>' +
              '<span class="m-sim-pill">' + (s.on ? 'ON' : 'OFF') + '</span>' +
            '</button>';
          }).join('') +
        '</div>' +
      '</section>';
  }

  function renderGlossary() {
    var catsEl = el('m-glossary-cats');
    var listEl = el('m-glossary-list');
    var countEl = el('m-glossary-count');
    var inputEl = el('mobile-glossary-search');
    if (!catsEl || !listEl) return;

    var total = Object.keys(GLOSSARY).length;
    if (countEl) {
      countEl.textContent = '이해함 ' + state.learnedTerms.size + '/' + total;
    }
    if (inputEl && inputEl.value !== state.mobileGlossaryQuery) {
      inputEl.value = state.mobileGlossaryQuery;
    }

    var cats = KC.atlas && Array.isArray(KC.atlas.CATEGORIES) ? KC.atlas.CATEGORIES : ['ALL'];
    catsEl.innerHTML = cats.map(function (c) {
      var active = state.mobileGlossaryCat === c;
      return '<button type="button" class="cat-pill m-cat-pill' + (active ? ' is-active' : '') + '" data-m-cat="' + escHtml(c) + '" aria-pressed="' + String(active) + '">' + (c === 'ALL' ? '전체' : escHtml(c)) + '</button>';
    }).join('');

    var matched = KC.atlas && typeof KC.atlas.filterTerms === 'function'
      ? KC.atlas.filterTerms(state.mobileGlossaryCat, state.mobileGlossaryQuery)
      : Object.keys(GLOSSARY);

    if (!matched.length) {
      listEl.innerHTML = '<div class="m-empty-box">일치하는 용어가 없습니다. 검색어 또는 분류 필터를 초기화하세요.</div>';
      return;
    }

    listEl.innerHTML = matched.map(function (term) {
      return KC.reader.renderTermCardHtml(term);
    }).join('');
  }

  function renderAllMobile() {
    renderTopBar();
    if (state.viewMode !== 'mobile') return;
    renderOrbitChrome();
    if (state.mobileTab === 'decks') renderDecks();
    else if (state.mobileTab === 'ontology') renderOntology();
    else if (state.mobileTab === 'flows') renderFlows();
    else if (state.mobileTab === 'glossary') renderGlossary();
  }

  function openGlossaryTab(prefill) {
    if (typeof prefill === 'string') {
      state.mobileGlossaryQuery = prefill;
      if (prefill) state.mobileGlossaryCat = 'ALL';
    }
    switchMobileTab('glossary');
    renderGlossary();
    window.setTimeout(function () {
      var input = el('mobile-glossary-search');
      if (input) input.focus();
    }, 60);
  }

  function onSnapshot() {
    renderTopBar();
    if (state.viewMode !== 'mobile') return;
    renderOrbitChrome();
    if (state.mobileTab === 'decks') renderDecks();
    else if (state.mobileTab === 'ontology') renderOntology();
    else if (state.mobileTab === 'flows') renderFlows();
    else if (state.mobileTab === 'glossary') renderGlossary();
  }

  function onStateChange(opts) {
    renderAllMobile();
    if (!opts || opts.syncUrl !== false) {
      syncHistory(Boolean(opts && opts.pushUrl));
    }
    if (KC.appHooks && typeof KC.appHooks.updateDebugHandle === 'function') {
      KC.appHooks.updateDebugHandle();
    }
  }

  function bindEvents() {
    var deskBtn = el('btn-switch-mobile');
    if (deskBtn) {
      deskBtn.addEventListener('click', function () {
        switchViewMode('mobile');
      });
    }

    var mobDeskBtn = el('m-btn-desktop');
    if (mobDeskBtn) {
      mobDeskBtn.addEventListener('click', function () {
        switchViewMode('desktop');
      });
    }

    var mobSearchBtn = el('m-btn-search');
    if (mobSearchBtn) {
      mobSearchBtn.addEventListener('click', function () {
        openGlossaryTab(state.mobileGlossaryQuery || '');
      });
    }

    var mobPillBtn = el('m-telemetry-pill');
    if (mobPillBtn) {
      mobPillBtn.addEventListener('click', function () {
        switchMobileTab('ontology');
      });
    }

    var tabbar = el('mobile-tabbar');
    if (tabbar) {
      tabbar.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-mtab]');
        if (!btn) return;
        switchMobileTab(btn.dataset.mtab);
      });
    }

    var mobileShell = el('mobile-shell');
    if (mobileShell) {
      mobileShell.addEventListener('click', function (e) {
        var layerBtn = e.target.closest('[data-m-layer]');
        if (layerBtn) {
          KC.simulator.setActiveLayer(layerBtn.dataset.mLayer);
          renderOrbitChrome();
          return;
        }
        var deckJump = e.target.closest('[data-m-deck-jump]');
        if (deckJump) {
          deckFilterScroll = deckJump.dataset.mDeckJump;
          var sec = el('m-deck-' + deckFilterScroll);
          renderDecks();
          if (sec) {
            var target = el('m-deck-' + deckFilterScroll);
            if (target && typeof target.scrollIntoView === 'function') {
              target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }
          return;
        }
        var cardJump = e.target.closest('[data-m-jump-card]');
        if (cardJump) {
          var cid = resolveNodeId(cardJump.dataset.mJumpCard);
          var card = el('m-node-card-' + cid);
          if (card && typeof card.scrollIntoView === 'function') {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            card.classList.add('is-flash');
            window.setTimeout(function () { card.classList.remove('is-flash'); }, 900);
          } else {
            KC.reader.openNodeReader(cid, 1);
          }
          return;
        }
        var openNodeBtn = e.target.closest('[data-m-open-node]');
        if (openNodeBtn) {
          KC.reader.openNodeReader(resolveNodeId(openNodeBtn.dataset.mOpenNode), 1, { detent: 'half' });
          return;
        }
        var modeBtn = e.target.closest('[data-m-mode]');
        if (modeBtn) {
          KC.simulator.setMode(modeBtn.dataset.mMode);
          renderFlows();
          return;
        }
        var stepBtn = e.target.closest('[data-m-step]');
        if (stepBtn) {
          // KF-5: manual scenario step updates URL ?step= so reload/Back/Forward restore it
          KC.simulator.stepScenario(Number(stepBtn.dataset.mStep), { pushUrl: true });
          renderFlows();
          return;
        }
        if (e.target.closest('[data-m-toggle-play]')) {
          state.playing = !state.playing;
          KC.simulator.updateScenarioBar();
          renderFlows();
          if (KC.appHooks && typeof KC.appHooks.updateDebugHandle === 'function') {
            KC.appHooks.updateDebugHandle();
          }
          return;
        }
        if (e.target.closest('[data-m-goto-orbit]')) {
          switchMobileTab('orbit');
          return;
        }
        var simBtn = e.target.closest('[data-m-sim]');
        if (simBtn) {
          var k = simBtn.dataset.mSim;
          if (Object.prototype.hasOwnProperty.call(state.sim, k)) {
            state.sim[k] = !state.sim[k];
            KC.simulator.updateSimUi();
            renderFlows();
            if (KC.appHooks && typeof KC.appHooks.updateDebugHandle === 'function') {
              KC.appHooks.updateDebugHandle();
            }
          }
          return;
        }
        var catBtn = e.target.closest('[data-m-cat]');
        if (catBtn) {
          state.mobileGlossaryCat = catBtn.dataset.mCat;
          renderGlossary();
          return;
        }
        var learnBtn = e.target.closest('[data-toggle-learn]');
        if (learnBtn) {
          KC.reader.toggleTermLearned(learnBtn.dataset.toggleLearn);
          return;
        }
        var jumpNodeBtn = e.target.closest('[data-jump-node]');
        if (jumpNodeBtn) {
          var nid = resolveNodeId(jumpNodeBtn.dataset.jumpNode);
          var hl = jumpNodeBtn.dataset.hlTerm;
          if (hl) KC.reader.setHighlightedTerm(hl);
          KC.reader.openNodeReader(nid, 1, { detent: 'half' });
          return;
        }
        var relBtn = e.target.closest('[data-atlas-focus]');
        if (relBtn) {
          state.mobileGlossaryCat = 'ALL';
          state.mobileGlossaryQuery = relBtn.dataset.atlasFocus;
          renderGlossary();
        }
      });
    }

    var searchInput = el('mobile-glossary-search');
    if (searchInput) {
      searchInput.addEventListener('input', function (e) {
        state.mobileGlossaryQuery = e.target.value;
        renderGlossary();
      });
    }

    // 3-detent Bottom-Sheet drag handle & tap cycle
    var handle = el('rs-sheet-handle');
    var readerEl = el('reading-stage');
    if (handle && readerEl) {
      handle.addEventListener('pointerdown', function (e) {
        if (state.viewMode !== 'mobile' || !state.readerOpen) return;
        if (e.target.closest('#btn-sheet-detent')) return;
        sheetDrag = {
          pointerId: e.pointerId,
          startY: e.clientY,
          lastY: e.clientY,
          moved: false
        };
        try { handle.setPointerCapture(e.pointerId); } catch (_) {}
      });
      handle.addEventListener('pointermove', function (e) {
        if (!sheetDrag || e.pointerId !== sheetDrag.pointerId) return;
        var dy = e.clientY - sheetDrag.startY;
        sheetDrag.lastY = e.clientY;
        if (Math.abs(dy) > 8) sheetDrag.moved = true;
      });
      var finishSheetDrag = function (e) {
        if (!sheetDrag || (e && e.pointerId !== sheetDrag.pointerId)) return;
        var dy = (e ? e.clientY : sheetDrag.lastY) - sheetDrag.startY;
        var wasMoved = sheetDrag.moved;
        sheetDrag = null;
        if (!wasMoved) {
          cycleSheetDetent();
          return;
        }
        if (dy > 110) {
          if (state.sheetDetent === 'full') setSheetDetent('half');
          else if (state.sheetDetent === 'half') setSheetDetent('peek');
          else KC.reader.closeNodeReader();
        } else if (dy < -70) {
          if (state.sheetDetent === 'peek') setSheetDetent('half');
          else setSheetDetent('full');
        }
        if (KC.appHooks && typeof KC.appHooks.updateDebugHandle === 'function') {
          KC.appHooks.updateDebugHandle();
        }
      };
      handle.addEventListener('pointerup', finishSheetDrag);
      handle.addEventListener('pointercancel', function () { sheetDrag = null; });
    }

    var cycleBtn = el('btn-sheet-detent');
    if (cycleBtn) {
      cycleBtn.addEventListener('click', function () {
        cycleSheetDetent();
      });
    }

    window.addEventListener('popstate', function () {
      restoringFromHistory = true;
      try {
        applyUrlParams(window.location.search || '', true);
      } finally {
        restoringFromHistory = false;
      }
      if (KC.appHooks && typeof KC.appHooks.updateDebugHandle === 'function') {
        KC.appHooks.updateDebugHandle();
      }
    });
  }

  function init() {
    bindEvents();
    applyUrlParams(window.location.search || '', false);
  }

  KC.mobile = {
    init: init,
    VALID_TABS: VALID_TABS,
    switchViewMode: switchViewMode,
    switchMobileTab: switchMobileTab,
    openGlossaryTab: openGlossaryTab,
    setSheetDetent: setSheetDetent,
    cycleSheetDetent: cycleSheetDetent,
    onReaderOpen: onReaderOpen,
    onReaderClose: onReaderClose,
    onSnapshot: onSnapshot,
    onStateChange: onStateChange,
    onMasteryChange: function () { if (state.viewMode === 'mobile' && state.mobileTab === 'glossary') renderGlossary(); },
    renderTopBar: renderTopBar,
    renderOrbitChrome: renderOrbitChrome,
    renderDecks: renderDecks,
    renderOntology: renderOntology,
    renderFlows: renderFlows,
    renderGlossary: renderGlossary,
    renderAllMobile: renderAllMobile,
    syncHistory: syncHistory
  };
})(window);
