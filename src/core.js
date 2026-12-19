(function (window) {
  'use strict';

  var KC = window.KC || (window.KC = {});
  KC.views = KC.views || {};
  KC.data = KC.data || {};

  KC.registerView = function registerView(id, hooks) {
    if (!id || typeof hooks !== 'object' || !hooks) {
      throw new Error('registerView requires (id, hooks)');
    }
    KC.views[id] = hooks;
    return KC.views[id];
  };

  const fmtNum = (n) => (typeof n === 'number' && isFinite(n) ? n.toLocaleString('en-US') : String(n ?? '-'));
  const escHtml = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  KC.fmtNum = fmtNum;
  KC.escHtml = escHtml;

  // Single authoritative 4-deck layer registry (consumed by engine-3d, shapes, reader-ui, simulator, app)
  const LAYERS = [
    {
      id: 'l4',
      level: 1.5,
      code: 'L4',
      ringRadius: 275,
      ringLabel: 'L4 · CONTROL, PORTAL & DELIVERY',
      shortLabel: 'L4 제어 · 포털',
      readerLabel: 'L4 · 제어/포털/배포',
      accent: 'l4',
      presetPitch: 0.40,
      presetZoom: 1.05
    },
    {
      id: 'l3',
      level: 0.5,
      code: 'L3',
      ringRadius: 420,
      ringLabel: 'L3 · ONTOLOGY & DECISION ENGINE',
      shortLabel: 'L3 Ontology 엔진',
      readerLabel: 'L3 · Ontology/의사결정 엔진',
      accent: 'l3',
      presetPitch: 0.44,
      presetZoom: 0.98
    },
    {
      id: 'l2',
      level: -0.5,
      code: 'L2',
      ringRadius: 365,
      ringLabel: 'L2 · COMPUTE, GUARD & DIODE',
      shortLabel: 'L2 실행 · 검증',
      readerLabel: 'L2 · 실행/인증/Data Diode',
      accent: 'l2',
      presetPitch: 0.34,
      presetZoom: 0.98
    },
    {
      id: 'l1',
      level: -1.5,
      code: 'L1',
      ringRadius: 255,
      ringLabel: 'L1 · STORAGE, FREEZE & 30 TiB COLD OFFLOAD',
      shortLabel: 'L1 저장 · 백업',
      readerLabel: 'L1 · 저장/잠금/Cold Offload',
      accent: 'l1',
      presetPitch: 0.44,
      presetZoom: 1.08
    }
  ];
  const LAYER_MAP = {};
  const LAYER_BY_LEVEL = {};
  LAYERS.forEach((l) => {
    LAYER_MAP[l.id] = l;
    LAYER_BY_LEVEL[String(l.level)] = l;
  });
  function getLayerForLevel(level) {
    return LAYER_BY_LEVEL[String(level)] || LAYERS[1];
  }
  function getLayerForNode(node) {
    return getLayerForLevel(node ? node.layer : 0.5);
  }
  KC.LAYERS = LAYERS;
  KC.LAYER_MAP = LAYER_MAP;
  KC.getLayerForLevel = getLayerForLevel;
  KC.getLayerForNode = getLayerForNode;

  // Hydrated registries injected by build-dashboard.py (or loaded from KC.data)
  const GLOSSARY = KC.data.GLOSSARY || {};
  const NODES = KC.data.NODES || [];
  const EDGES = KC.data.EDGES || [];
  const SCENARIOS = KC.data.SCENARIOS || {};
  const NODE_MAP = {};
  const LEGACY_ID_MAP = {};
  NODES.forEach((n) => {
    NODE_MAP[n.id] = n;
    if (Array.isArray(n.legacyIds)) {
      n.legacyIds.forEach((lid) => {
        LEGACY_ID_MAP[lid] = n.id;
        NODE_MAP[lid] = n;
      });
    }
  });
  function resolveNodeId(id) {
    if (!id) return id;
    return LEGACY_ID_MAP[id] || id;
  }

  const TOUR_ORDER = NODES.slice().sort((a, b) => (a.tour_order ?? 99) - (b.tour_order ?? 99)).map((n) => n.id);
  const TERM_TO_NODES = {};
  NODES.forEach((n) => {
    (n.terms || []).forEach((t) => {
      if (!TERM_TO_NODES[t]) TERM_TO_NODES[t] = [];
      if (!TERM_TO_NODES[t].includes(n.id)) TERM_TO_NODES[t].push(n.id);
    });
  });

  KC.GLOSSARY = GLOSSARY;
  KC.NODES = NODES;
  KC.EDGES = EDGES;
  KC.SCENARIOS = SCENARIOS;
  KC.NODE_MAP = NODE_MAP;
  KC.LEGACY_ID_MAP = LEGACY_ID_MAP;
  KC.resolveNodeId = resolveNodeId;
  KC.TOUR_ORDER = TOUR_ORDER;
  KC.TERM_TO_NODES = TERM_TO_NODES;

  const STORAGE_LEARNED = 'kc01_learned_terms_v2';
  const STORAGE_THEME = 'kc01_theme_v2';
  const STORAGE_VIEW_MODE = 'kc_view_mode';
  const REDUCED_MOTION = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function safeSessionGet(key) {
    try {
      return window.sessionStorage ? window.sessionStorage.getItem(key) : null;
    } catch (_) {
      return null;
    }
  }
  function safeSessionSet(key, val) {
    try {
      if (window.sessionStorage) window.sessionStorage.setItem(key, val);
    } catch (_) {}
  }
  function safeSessionRemove(key) {
    try {
      if (window.sessionStorage) window.sessionStorage.removeItem(key);
    } catch (_) {}
  }

  function resolveInitialViewMode() {
    var params;
    try {
      params = new URLSearchParams(window.location.search || '');
    } catch (_) {
      params = null;
    }
    var qView = params ? params.get('view') : null;
    if (qView === 'mobile' || qView === 'desktop') {
      safeSessionSet(STORAGE_VIEW_MODE, qView);
      return qView;
    }
    var pName = (window.location.pathname || '/');
    var hName = (window.location.hostname || '').toLowerCase();
    if (pName === '/m' || pName.indexOf('/m/') === 0 || hName === 'm.kcpalantir.tech') {
      return 'mobile';
    }
    var saved = safeSessionGet(STORAGE_VIEW_MODE);
    if (saved === 'mobile' || saved === 'desktop') {
      return saved;
    }
    if (typeof window.matchMedia === 'function') {
      try {
        if (window.matchMedia('(max-width: 820px), (pointer: coarse)').matches) {
          return 'mobile';
        }
      } catch (_) {}
    }
    return 'desktop';
  }

  const initialViewMode = resolveInitialViewMode();

  function defaultZoomForWidth(w) {
    if (document.documentElement.dataset.view === 'mobile') {
      return (w || window.innerWidth) <= 380 ? 0.80 : 0.86;
    }
    return (w || window.innerWidth) <= 1366 ? 0.80 : 0.94;
  }
  KC.defaultZoomForWidth = defaultZoomForWidth;
  KC.safeSessionGet = safeSessionGet;
  KC.safeSessionSet = safeSessionSet;
  KC.safeSessionRemove = safeSessionRemove;
  KC.STORAGE_VIEW_MODE = STORAGE_VIEW_MODE;
  KC.resolveInitialViewMode = resolveInitialViewMode;

  function loadLearnedSet() {
    try {
      const raw = localStorage.getItem(STORAGE_LEARNED);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr.filter((t) => GLOSSARY[t]) : []);
    } catch (_) {
      return new Set();
    }
  }

  function saveLearnedSet() {
    try {
      localStorage.setItem(STORAGE_LEARNED, JSON.stringify(Array.from(state.learnedTerms)));
    } catch (_) {}
  }

  const initZoom = defaultZoomForWidth(window.innerWidth);
  const state = {
    theme: (() => {
      try { return localStorage.getItem(STORAGE_THEME) === 'light' ? 'light' : 'dark'; } catch (_) { return 'dark'; }
    })(),
    learnedTerms: loadLearnedSet(),
    mode: 'LIVE', // 'LIVE' or 'S1'..'S7'
    activeLayer: 'ALL', // 'ALL' | 'l4' | 'l3' | 'l2' | 'l1'
    scenarioStep: 0,
    playing: true,
    stepTimer: 0,
    showAllLabels: false,

    // Spacious default framing: spread = 60% -> radialScale = 1.0, layerGap = 165
    spread: 0.60,
    targetSpread: 0.60,

    // 3D Camera (radians & world units) — verified 0 hit-circle overlaps at 1280x720 & 1920x1080
    yaw: 0.0,
    targetYaw: 0.0,
    pitch: 0.28,
    targetPitch: 0.28,
    zoom: initZoom,
    targetZoom: initZoom,
    panX: 0,
    targetPanX: 0,
    panY: 0,
    targetPanY: 0,
    focusX: 0,
    targetFocusX: 0,
    focusY: 0,
    targetFocusY: 0,
    focusZ: 0,
    targetFocusZ: 0,

    // Asymmetric spatial stage shift when Reading Stage is open
    stageShiftRatio: 0,
    targetStageShiftRatio: 0,

    // Selection & Hover
    hoveredNodeId: null,
    selectedNodeId: null,
    readerOpen: false,
    readerWide: false,
    readerTab: 1,
    activeInlineTerm: null,
    highlightedTerm: null, // lights up all 3D nodes using this term
    autoOrbit: !REDUCED_MOTION,

    // What-if / Chaos simulations
    sim: {
      pcOffline: false,
      g1Attack: false,
      rollbackDrill: false
    },

    // Concept Atlas filters
    atlasCategory: 'ALL',
    atlasQuery: '',

    // View mode & mobile cockpit state
    viewMode: initialViewMode, // 'desktop' | 'mobile'
    mobileTab: 'orbit', // 'orbit' | 'decks' | 'ontology' | 'flows' | 'glossary'
    sheetDetent: 'closed', // 'closed' | 'peek' | 'half' | 'full'
    hitRadiusPx: initialViewMode === 'mobile' ? 32 : 30,
    lastPointerType: 'mouse',
    mobileGlossaryCat: 'ALL',
    mobileGlossaryQuery: '',

    // Animation pulses, projected cache & runtime counters (Gate 7)
    time: 0,
    pulses: [],
    projected: new Map(), // id -> { sx, sy, depth, scale, hitRadius }
    renderError: null,
    completedFrames: 0,
    renderedNodeCount: 0,
    renderedEdgeCount: 0,
    dragging: false,
    dragShift: false,
    dragStartX: 0,
    dragStartY: 0,
    dragMoved: false,
    pointerX: -999,
    pointerY: -999
  };

  function applyTheme(t) {
    state.theme = t === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', state.theme);
    const lbl = document.getElementById('theme-label');
    if (lbl) lbl.textContent = state.theme === 'dark' ? '제도판' : '관측실';
    try { localStorage.setItem(STORAGE_THEME, state.theme); } catch (_) {}
  }
  document.documentElement.dataset.view = initialViewMode;
  applyTheme(state.theme);

  KC.REDUCED_MOTION = REDUCED_MOTION;
  KC.state = state;
  KC.applyTheme = applyTheme;
  KC.saveLearnedSet = saveLearnedSet;
  KC.loadLearnedSet = loadLearnedSet;

  function copyTextSafe(text, btn) {
    const done = () => {
      if (!btn) return;
      const orig = btn.textContent;
      btn.textContent = '복사됨';
      btn.classList.add('is-copied');
      setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove('is-copied');
      }, 1500);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }
  function fallbackCopy(text, cb) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (_) {}
    document.body.removeChild(ta);
    if (cb) cb();
  }
  KC.copyTextSafe = copyTextSafe;
})(window);
