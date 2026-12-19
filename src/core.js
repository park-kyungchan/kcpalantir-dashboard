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

  // Hydrated registries injected by build-dashboard.py (or loaded from KC.data)
  const GLOSSARY = KC.data.GLOSSARY || {};
  const NODES = KC.data.NODES || [];
  const EDGES = KC.data.EDGES || [];
  const SCENARIOS = KC.data.SCENARIOS || {};
  const NODE_MAP = Object.fromEntries(NODES.map((n) => [n.id, n]));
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
  KC.TOUR_ORDER = TOUR_ORDER;
  KC.TERM_TO_NODES = TERM_TO_NODES;

  const STORAGE_LEARNED = 'kc01_learned_terms_v2';
  const STORAGE_THEME = 'kc01_theme_v2';
  const REDUCED_MOTION = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

  const state = {
    theme: (() => {
      try { return localStorage.getItem(STORAGE_THEME) === 'light' ? 'light' : 'dark'; } catch (_) { return 'dark'; }
    })(),
    learnedTerms: loadLearnedSet(),
    mode: 'LIVE', // 'LIVE' or 'S1'..'S6'
    scenarioStep: 0,
    playing: true,
    stepTimer: 0,
    showAllLabels: false,

    // Spacious default framing: spread = 60%
    spread: 0.60,
    targetSpread: 0.60,

    // 3D Camera (radians & world units)
    yaw: -0.44,
    targetYaw: -0.44,
    pitch: 0.42,
    targetPitch: 0.42,
    zoom: 0.94,
    targetZoom: 0.94,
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

    // Animation pulses & projected cache
    time: 0,
    pulses: [],
    projected: new Map(), // id -> { sx, sy, depth, scale, hitRadius }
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
