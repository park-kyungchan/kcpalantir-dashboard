(function (window) {
  'use strict';
  const KC = window.KC;
  const { state, LAYERS, NODES, NODE_MAP, EDGES, SCENARIOS, TERM_TO_NODES, REDUCED_MOTION, getLayerForNode, resolveNodeId } = KC;

  const canvas = document.getElementById('orbital-canvas');
  const ctx = canvas.getContext('2d');
  let viewW = window.innerWidth;
  let viewH = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let lastCanvasRect = { left: 0, top: 0, width: viewW, height: viewH };

  function measureCanvasContainer() {
    if (state.viewMode === 'mobile') {
      const mobileMain = document.getElementById('mobile-orbit-stage');
      if (mobileMain) {
        const r = mobileMain.getBoundingClientRect();
        if (r.width >= 40 && r.height >= 40) {
          return { left: r.left, top: r.top, width: Math.round(r.width), height: Math.round(r.height) };
        }
      }
    }
    return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  }

  function resizeCanvas() {
    const rect = measureCanvasContainer();
    lastCanvasRect = rect;
    viewW = rect.width;
    viewH = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(viewW * dpr));
    canvas.height = Math.max(1, Math.round(viewH * dpr));
    canvas.style.width = viewW + 'px';
    canvas.style.height = viewH + 'px';
    if (state.viewMode === 'mobile') {
      canvas.style.left = Math.round(rect.left) + 'px';
      canvas.style.top = Math.round(rect.top) + 'px';
      canvas.style.right = 'auto';
      canvas.style.bottom = 'auto';
    } else {
      canvas.style.left = '0px';
      canvas.style.top = '0px';
      canvas.style.right = '';
      canvas.style.bottom = '';
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function getCanvasRect() {
    const r = canvas.getBoundingClientRect();
    if (r.width >= 1 && r.height >= 1) {
      lastCanvasRect = { left: r.left, top: r.top, width: r.width, height: r.height };
    }
    return lastCanvasRect;
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
  // KF-3: observe mobile Orbit stage rect changes so backing buffer stays synced when rail/peek resizes
  if (typeof ResizeObserver === 'function') {
    const mobileStageEl = document.getElementById('mobile-orbit-stage');
    if (mobileStageEl) {
      const stageObs = new ResizeObserver(() => {
        if (state.viewMode === 'mobile' && state.mobileTab === 'orbit') {
          resizeCanvas();
        }
      });
      stageObs.observe(mobileStageEl);
    }
  }

  // Single layout scale formula shared by node projection and orbital rings
  function getLayoutScales() {
    return {
      radialScale: 0.70 + state.spread * 0.50, // at spread=0.60 -> 1.00
      layerGap: 114 + state.spread * 85        // at spread=0.60 -> 165.0
    };
  }

  function getNodeWorldPos(node) {
    const { radialScale, layerGap } = getLayoutScales();
    return {
      x: node.x * radialScale,
      y: node.y * radialScale,
      z: node.layer * layerGap
    };
  }

  function project3D(wx, wy, wz) {
    const cx = wx - state.focusX;
    const cy = wy - state.focusY;
    const cz = wz - state.focusZ;

    const cosY = Math.cos(state.yaw);
    const sinY = Math.sin(state.yaw);
    const x1 = cx * cosY - cy * sinY;
    const y1 = cx * sinY + cy * cosY;

    const cosP = Math.cos(state.pitch);
    const sinP = Math.sin(state.pitch);
    const y2 = y1 * cosP - cz * sinP;
    const z2 = y1 * sinP + cz * cosP;

    const camDist = 1180;
    const persp = camDist / Math.max(240, camDist + y2);
    const isMob = state.viewMode === 'mobile';
    // KF-3: fit both width and height on mobile landscape so nodes never clip vertically
    const baseScale = isMob
      ? (viewW > viewH ? Math.min(Math.max(viewW, 300) / 1020, Math.max(viewH, 160) / 680) : Math.max(viewW, 300) / 1020)
      : Math.min(viewW, viewH) / 900;
    const scale = persp * state.zoom * baseScale;

    const shift = isMob ? 0 : state.stageShiftRatio;
    const centerX = viewW * (0.5 - shift) + state.panX;
    const centerY = viewH * (isMob ? 0.50 : 0.475) + state.panY;

    return {
      sx: centerX + x1 * scale,
      sy: centerY - z2 * scale,
      depth: y2,
      scale: scale
    };
  }

  function themeColors() {
    if (state.theme === 'light') {
      return {
        l4: '#1d4ed8',
        l3: '#7e22ce',
        l2: '#0f766e',
        l1: '#b45309',
        ok: '#15803d',
        warn: '#b45309',
        err: '#be123c',
        violet: '#6d28d9',
        ringStroke: 'rgba(22, 33, 48, 0.16)',
        ringFill: 'rgba(22, 33, 48, 0.025)',
        ringFillFocus: 'rgba(126, 34, 206, 0.045)',
        gridTick: 'rgba(22, 33, 48, 0.14)',
        edgeBase: 'rgba(22, 33, 48, 0.18)',
        edgeHighlight: 'rgba(29, 78, 216, 0.80)',
        edgeOntology: 'rgba(126, 34, 206, 0.72)',
        nodeFill: 'rgba(255, 254, 250, 0.95)',
        nodeShadow: 'rgba(22, 33, 48, 0.16)',
        labelBg: 'rgba(255, 254, 250, 0.94)',
        labelText: '#14202e',
        labelBorder: 'rgba(22, 33, 48, 0.22)',
        layerText: 'rgba(22, 33, 48, 0.52)',
        protoBg: 'rgba(255, 254, 250, 0.95)',
        protoText: '#0f5f7a'
      };
    }
    return {
      l4: '#60a5fa',
      l3: '#c084fc',
      l2: '#34d399',
      l1: '#f59e0b',
      ok: '#34d399',
      warn: '#f59e0b',
      err: '#fb7185',
      violet: '#c084fc',
      ringStroke: 'rgba(148, 184, 224, 0.18)',
      ringFill: 'rgba(148, 184, 224, 0.02)',
      ringFillFocus: 'rgba(192, 132, 252, 0.055)',
      gridTick: 'rgba(148, 184, 224, 0.12)',
      edgeBase: 'rgba(148, 184, 224, 0.20)',
      edgeHighlight: 'rgba(96, 165, 250, 0.86)',
      edgeOntology: 'rgba(192, 132, 252, 0.78)',
      nodeFill: 'rgba(10, 17, 32, 0.93)',
      nodeShadow: 'rgba(0, 0, 0, 0.48)',
      labelBg: 'rgba(9, 16, 29, 0.90)',
      labelText: '#eef4fc',
      labelBorder: 'rgba(148, 184, 224, 0.30)',
      layerText: 'rgba(166, 188, 214, 0.58)',
      protoBg: 'rgba(9, 16, 29, 0.94)',
      protoText: '#93c5fd'
    };
  }

  function getConnectedSet(nodeId) {
    const canon = resolveNodeId(nodeId);
    const set = new Set();
    if (!canon) return set;
    set.add(canon);
    EDGES.forEach((e) => {
      if (e.from === canon) set.add(e.to);
      if (e.to === canon) set.add(e.from);
    });
    return set;
  }

  function getActiveScenarioStep() {
    if (state.mode === 'LIVE' || !SCENARIOS[state.mode]) return null;
    const sc = SCENARIOS[state.mode];
    return sc.steps[state.scenarioStep % sc.steps.length];
  }

  const { drawOrbitalRing, drawVerticalSpines, drawRoundedRect, drawNodeGeometry } = KC.makeShapes(ctx, state, project3D, getLayoutScales);

  function drawScene() {
    const palette = themeColors();
    ctx.clearRect(0, 0, viewW, viewH);

    let renderedNodes = 0;
    let renderedEdges = 0;

    // Subtle spatial coordinate backdrop across all 4 decks from LAYERS registry
    drawVerticalSpines(palette);
    const hasLayerFilter = state.activeLayer !== 'ALL';
    LAYERS.forEach((layerObj) => {
      drawOrbitalRing(layerObj, palette, hasLayerFilter && state.activeLayer !== layerObj.id);
    });

    // Project all 21 nodes
    state.projected.clear();
    const isMob = state.viewMode === 'mobile';
    const minHit = isMob ? 32 : 30;
    state.hitRadiusPx = minHit;
    const renderItems = NODES.map((node) => {
      const w = getNodeWorldPos(node);
      const p = project3D(w.x, w.y, w.z);
      const hitRadius = Math.max(minHit, (isMob ? 26 : 24) * p.scale);
      const item = { node, world: w, p, hitRadius };
      state.projected.set(node.id, { sx: p.sx, sy: p.sy, depth: p.depth, scale: p.scale, hitRadius });
      return item;
    });

    // Determine focus & highlight sets
    const activeFocusId = resolveNodeId(state.hoveredNodeId || state.selectedNodeId);
    const connectedSet = activeFocusId ? getConnectedSet(activeFocusId) : null;
    const scStep = getActiveScenarioStep();
    const termNodes = state.highlightedTerm ? new Set(TERM_TO_NODES[state.highlightedTerm] || []) : null;

    // Draw 3D Curved Bezier Edges (all 40 verified edges)
    const protoLabelsToDraw = [];
    EDGES.forEach((edge, idx) => {
      const pA = state.projected.get(edge.from);
      const pB = state.projected.get(edge.to);
      if (!pA || !pB) return;

      const nA = NODE_MAP[edge.from];
      const nB = NODE_MAP[edge.to];
      const wA = getNodeWorldPos(nA);
      const wB = getNodeWorldPos(nB);

      const midW = {
        x: (wA.x + wB.x) * 0.5 * 0.88,
        y: (wA.y + wB.y) * 0.5 * 0.88,
        z: (wA.z + wB.z) * 0.5 + (nA.layer === nB.layer ? 26 : 10)
      };
      const pM = project3D(midW.x, midW.y, midW.z);

      const isHoverEdge = state.hoveredNodeId && (edge.from === state.hoveredNodeId || edge.to === state.hoveredNodeId);
      const isSelectEdge = state.selectedNodeId && (edge.from === state.selectedNodeId || edge.to === state.selectedNodeId);
      const isScenarioEdge = scStep && scStep.edges.some(([a, b]) => resolveNodeId(a) === edge.from && resolveNodeId(b) === edge.to);

      // What-if simulation edge highlights (canonical IDs per MF-08)
      const isRollbackEdge = state.sim.rollbackDrill && edge.kind === 'rollback';
      const isPcOfflineEdge = state.sim.pcOffline && (edge.to === 'local-pc-workers' || edge.from === 'local-pc-workers');
      const isG1AttackEdge = state.sim.g1Attack && edge.to === 'work-criteria';

      const layerA = getLayerForNode(nA).id;
      const layerB = getLayerForNode(nB).id;
      const incidentToActiveLayer = hasLayerFilter && (layerA === state.activeLayer || layerB === state.activeLayer);

      let strokeColor = edge.kind === 'ontology' ? palette.edgeOntology : palette.edgeBase;
      let lineW = edge.kind === 'ontology' ? 1.25 : 1.05;
      let dashed = edge.kind === 'rollback' || edge.kind === 'archive';
      let alpha = edge.kind === 'ontology' ? 0.58 : 0.72;

      if (isPcOfflineEdge) {
        strokeColor = palette.err;
        lineW = 2.1;
        dashed = true;
        alpha = 1;
      } else if (isRollbackEdge) {
        strokeColor = palette.warn;
        lineW = 2.6;
        dashed = false;
        alpha = 1;
      } else if (isG1AttackEdge) {
        strokeColor = palette.err;
        lineW = 2.4;
        alpha = 1;
      } else if (isScenarioEdge) {
        strokeColor = scStep.color;
        lineW = 2.5;
        alpha = 1;
      } else if (isHoverEdge || isSelectEdge) {
        strokeColor = edge.kind === 'ontology' ? palette.l3 : edge.kind === 'diode' ? palette.l4 : edge.kind === 'security' ? palette.l2 : edge.kind === 'guard' ? palette.warn : edge.kind === 'archive' ? palette.l1 : palette.edgeHighlight;
        lineW = isHoverEdge ? 2.3 : 1.9;
        alpha = 1;
      } else if (activeFocusId || termNodes || scStep) {
        alpha = 0.12;
      } else if (hasLayerFilter) {
        alpha = incidentToActiveLayer ? 0.85 : 0.08;
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(pA.sx, pA.sy);
      ctx.quadraticCurveTo(pM.sx, pM.sy, pB.sx, pB.sy);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineW;
      if (dashed) ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Directional flow pulse along highlighted or ambient edges
      const shouldPulse = !REDUCED_MOTION && (isHoverEdge || isSelectEdge || isScenarioEdge || isRollbackEdge || isG1AttackEdge || (!activeFocusId && !scStep && idx % 3 === 0));
      if (shouldPulse && !isPcOfflineEdge && alpha > 0.15) {
        let t = ((state.time * (isScenarioEdge || isHoverEdge ? 0.55 : 0.22)) + idx * 0.19) % 1;
        if ((isScenarioEdge && scStep.bounce) || isG1AttackEdge) {
          t = t < 0.65 ? (t / 0.65) * 0.85 : 0.85 - ((t - 0.65) / 0.35) * 0.65;
        }
        const inv = 1 - t;
        const px = inv * inv * pA.sx + 2 * inv * t * pM.sx + t * t * pB.sx;
        const py = inv * inv * pA.sy + 2 * inv * t * pM.sy + t * t * pB.sy;
        ctx.beginPath();
        ctx.arc(px, py, isHoverEdge || isScenarioEdge || isG1AttackEdge ? 3.8 : 2.2, 0, Math.PI * 2);
        ctx.fillStyle = isScenarioEdge ? scStep.color : (isG1AttackEdge ? palette.err : (isRollbackEdge ? palette.warn : (edge.kind === 'ontology' ? palette.l3 : palette.l4)));
        ctx.fill();
      }
      ctx.restore();
      renderedEdges += 1;

      if (isHoverEdge || (isScenarioEdge && scStep.edges.length <= 3)) {
        const mx = 0.25 * pA.sx + 0.5 * pM.sx + 0.25 * pB.sx;
        const my = 0.25 * pA.sy + 0.5 * pM.sy + 0.25 * pB.sy;
        protoLabelsToDraw.push({ x: mx, y: my, text: edge.proto, color: strokeColor });
      }
    });

    // Sort nodes back-to-front by depth (painter's algorithm)
    renderItems.sort((a, b) => b.p.depth - a.p.depth);

    renderItems.forEach(({ node, p }) => {
      const layerObj = getLayerForNode(node);
      const color = palette[node.accent] || palette[layerObj.accent] || palette.l3;
      const isHovered = state.hoveredNodeId === node.id;
      const isSelected = state.selectedNodeId === node.id;
      const isInTerm = termNodes ? termNodes.has(node.id) : false;
      const isInScenario = scStep ? scStep.nodes.map(resolveNodeId).includes(node.id) : false;
      const inActiveLayer = !hasLayerFilter || layerObj.id === state.activeLayer;

      let alpha = 1.0;
      if (termNodes) {
        alpha = isInTerm || isHovered || isSelected ? 1.0 : 0.18;
      } else if (scStep && !state.hoveredNodeId && !state.selectedNodeId) {
        alpha = isInScenario ? 1.0 : 0.20;
      } else if (connectedSet) {
        alpha = connectedSet.has(node.id) ? 1.0 : 0.18;
      } else if (hasLayerFilter) {
        alpha = inActiveLayer ? 1.0 : 0.16;
      }

      const forceLabel = hasLayerFilter && inActiveLayer;
      drawNodeGeometry(node, p, isInTerm ? palette.violet : color, alpha, isSelected || isInScenario || isInTerm, isHovered, palette, forceLabel);
      renderedNodes += 1;
    });

    // Render crisp inline protocol tags on top of edges
    if (protoLabelsToDraw.length > 0) {
      ctx.save();
      ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      protoLabelsToDraw.forEach((lbl) => {
        const w = ctx.measureText(lbl.text).width + 12;
        const h = 18;
        drawRoundedRect(lbl.x - w / 2, lbl.y - h / 2, w, h, 5);
        ctx.fillStyle = palette.protoBg;
        ctx.fill();
        ctx.strokeStyle = lbl.color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = palette.protoText;
        ctx.fillText(lbl.text, lbl.x, lbl.y + 0.5);
      });
      ctx.restore();
    }

    state.renderedNodeCount = renderedNodes;
    state.renderedEdgeCount = renderedEdges;
  }

  /* =========================================================================
   * MAGNETIC HOVER HIT-TESTING & COLLISION-SAFE NAMEPLATE
   * ========================================================================= */
  const hoverPlateEl = document.getElementById('hover-plate');

  function pickFrontMostNode(mx, my, opts) {
    const isTouchPick = Boolean((opts && opts.isTouch) || state.viewMode === 'mobile');
    const minRadius = isTouchPick ? Math.max(32, Number((opts && opts.minHitRadius) || 32)) : 0;
    let best = null;
    let bestScore = Infinity;
    let bestDepth = Infinity;
    const hasFilter = state.activeLayer !== 'ALL';
    for (const node of NODES) {
      const p = state.projected.get(node.id);
      if (!p) continue;
      const dx = mx - p.sx;
      const dy = my - p.sy;
      const dist = Math.hypot(dx, dy);
      const effRadius = isTouchPick ? Math.max(p.hitRadius, minRadius) : p.hitRadius;
      if (dist <= effRadius) {
        // Focused layer always gets priority over dimmed layers (MF-12)
        const layerPenalty = hasFilter && getLayerForNode(node).id !== state.activeLayer ? 10000 : 0;
        if (isTouchPick) {
          // Mobile/touch tie-break: (1) focused layer, (2) closest distance, (3) frontmost depth
          const score = layerPenalty + dist;
          if (score < bestScore - 0.5 || (Math.abs(score - bestScore) <= 0.5 && p.depth < bestDepth)) {
            bestScore = score;
            bestDepth = p.depth;
            best = node;
          }
        } else {
          // Desktop precision scoring preserved verbatim
          const score = layerPenalty + p.depth;
          if (score < bestScore) {
            bestScore = score;
            best = node;
          }
        }
      }
    }
    return best;
  }

  function updateHoverNameplate() {
    if (!state.hoveredNodeId || state.dragging) {
      hoverPlateEl.classList.remove('is-visible');
      hoverPlateEl.setAttribute('aria-hidden', 'true');
      return;
    }
    const node = NODE_MAP[resolveNodeId(state.hoveredNodeId)];
    const p = state.projected.get(node ? node.id : state.hoveredNodeId);
    if (!node || !p) {
      hoverPlateEl.classList.remove('is-visible');
      hoverPlateEl.setAttribute('aria-hidden', 'true');
      return;
    }

    const layerObj = getLayerForNode(node);
    const layerEl = document.getElementById('hp-layer');
    layerEl.textContent = layerObj.shortLabel;
    layerEl.className = 'hp-layer ' + layerObj.accent;

    const st = KC.bindings.evalStatus(node, KC.snap, state.sim);
    const stEl = document.getElementById('hp-status');
    stEl.textContent = `${st.symbol} ${st.label}`;
    stEl.className = 'hp-status ' + (st.kind === 'err' ? 'err' : st.kind === 'warn' ? 'warn' : '');

    document.getElementById('hp-name').textContent = KC.bindings.renderTemplate(node.name, KC.snap);
    document.getElementById('hp-role').textContent = KC.bindings.renderTemplate(node.role, KC.snap);
    document.getElementById('hp-metric-val').textContent = KC.bindings.renderTemplate(node.liveMetric, KC.snap);

    const aState = window.KC_DASHBOARD_ADAPTER.getState();
    const tagEl = document.getElementById('hp-metric-tag');
    if (tagEl) {
      tagEl.textContent = aState.mode === 'live' ? 'LIVE/CFG' : 'OFFLINE';
    }

    // Clamp cleanly inside viewport bounds AND never overlap open Reading Stage
    const pw = 324;
    const ph = 192;
    const pad = 16;
    const maxRight = state.readerOpen && viewW > 960
      ? Math.max(pw + pad * 2, viewW - document.getElementById('reading-stage').offsetWidth - 28)
      : viewW - pad;

    let left = p.sx + 28;
    if (left + pw > maxRight) left = p.sx - pw - 28;
    left = Math.max(pad, Math.min(maxRight - pw, left));

    let top = p.sy - ph * 0.45;
    top = Math.max(106, Math.min(viewH - ph - 102, top));

    hoverPlateEl.style.left = Math.round(left) + 'px';
    hoverPlateEl.style.top = Math.round(top) + 'px';
    hoverPlateEl.classList.add('is-visible');
    hoverPlateEl.setAttribute('aria-hidden', 'false');
  }

  KC.engine3d = {
    canvas,
    resizeCanvas,
    getCanvasRect,
    getLayoutScales,
    getNodeWorldPos,
    project3D,
    themeColors,
    getConnectedSet,
    getActiveScenarioStep,
    drawScene,
    pickFrontMostNode,
    updateHoverNameplate,
    getViewW: () => viewW,
    getViewH: () => viewH
  };
})(window);
