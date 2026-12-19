(function (window) {
  'use strict';
  const KC = window.KC;
  const { REDUCED_MOTION, TERM_TO_NODES } = KC;

  function makeShapes(ctx, state, project3D, getLayoutScales) {
    function drawOrbitalRing(layerObj, palette, isDimmed) {
      const { radialScale, layerGap } = getLayoutScales();
      const r = layerObj.ringRadius * radialScale;
      const z = layerObj.level * layerGap;
      const steps = 72;
      const col = palette[layerObj.accent] || palette.l3;

      ctx.save();
      ctx.globalAlpha = isDimmed ? 0.18 : 1.0;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const p = project3D(Math.cos(a) * r, Math.sin(a) * r, z);
        if (i === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      }
      ctx.closePath();
      ctx.fillStyle = layerObj.id === 'l3' ? palette.ringFillFocus : palette.ringFill;
      ctx.fill();
      ctx.strokeStyle = layerObj.id === 'l3' ? col : palette.ringStroke;
      ctx.lineWidth = layerObj.id === 'l3' ? 1.45 : 1.05;
      ctx.globalAlpha = isDimmed ? 0.16 : (layerObj.id === 'l3' ? 0.52 : 0.9);
      ctx.setLineDash(layerObj.id === 'l3' ? [7, 5] : [4, 6]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Precision degree ticks on ring perimeter
      ctx.globalAlpha = isDimmed ? 0.14 : 0.85;
      for (let t = 0; t < 12; t++) {
        const a = (t / 12) * Math.PI * 2;
        const p1 = project3D(Math.cos(a) * (r - 7), Math.sin(a) * (r - 7), z);
        const p2 = project3D(Math.cos(a) * (r + 7), Math.sin(a) * (r + 7), z);
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.strokeStyle = palette.gridTick;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Crisp Swiss architectural elevation label on left perimeter (hidden when reader narrows compact viewplains)
      const narrowReader = state.readerOpen && (window.innerWidth <= 1440);
      if (!narrowReader) {
        const labelWorldX = -(layerObj.ringRadius * radialScale + 36);
        const rp = project3D(-(r), 0, z);
        const lp = project3D(Math.min(labelWorldX, -430 * radialScale), 0, z);
        ctx.globalAlpha = isDimmed ? 0.16 : 0.78;
        ctx.beginPath();
        ctx.moveTo(rp.sx - 6, rp.sy);
        ctx.lineTo(lp.sx + 8, lp.sy);
        ctx.strokeStyle = layerObj.id === 'l3' ? col : palette.ringStroke;
        ctx.lineWidth = 0.85;
        ctx.setLineDash([2, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '600 9.5px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = layerObj.id === 'l3' ? col : palette.layerText;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(layerObj.ringLabel, lp.sx + 2, lp.sy);
      }
      ctx.restore();
    }

    function drawVerticalSpines(palette) {
      const { layerGap } = getLayoutScales();
      const top = project3D(0, 0, layerGap * 1.5 + 48);
      const bot = project3D(0, 0, -layerGap * 1.5 - 48);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(top.sx, top.sy);
      ctx.lineTo(bot.sx, bot.sy);
      ctx.strokeStyle = palette.gridTick;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 6]);
      ctx.stroke();
      ctx.restore();
    }

    function drawRoundedRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    // Distinct precision 3D-projected vector silhouettes for each subsystem
    function drawNodeGeometry(node, p, color, alpha, isFocused, isHovered, palette, forceLabel) {
      const r = Math.max(14, 21 * p.scale);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.sx, p.sy);

      // Subtle ground glow halo
      if (isFocused || isHovered) {
        const grad = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 2.1);
        grad.addColorStop(0, color + '44');
        grad.addColorStop(1, color + '00');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Animated precision focus reticle on hover or selection
      if (isHovered || isFocused) {
        const rot = REDUCED_MOTION ? 0 : state.time * (isHovered ? 0.9 : 0.35);
        const rr = r * 1.46;
        ctx.save();
        ctx.rotate(rot);
        ctx.strokeStyle = color;
        ctx.lineWidth = isHovered ? 1.8 : 1.3;
        for (let i = 0; i < 4; i++) {
          const a0 = i * (Math.PI / 2) + 0.18;
          const a1 = a0 + 0.42;
          ctx.beginPath();
          ctx.arc(0, 0, rr, a0, a1);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.fillStyle = palette.nodeFill;
      ctx.strokeStyle = color;
      ctx.lineWidth = isFocused || isHovered ? 2.1 : 1.45;

      const g = node.geom;
      if (g === 'lattice') {
        // Dual interconnected semantic diamond lattice + inner rotating node ring
        const s = r * 1.12;
        ctx.beginPath();
        ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(0, s); ctx.lineTo(-s, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = color;
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r * 0.56, Math.sin(a) * r * 0.56, Math.max(2, r * 0.12), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (g === 'prismgrid') {
        // 3-column SQL metric bar prism matrix
        const w = r * 1.9;
        const h = r * 1.5;
        drawRoundedRect(-w / 2, -h / 2, w, h, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = color;
        const hs = [0.46, 0.86, 0.64];
        hs.forEach((frac, idx) => {
          const bw = w * 0.18;
          const bh = h * 0.62 * frac;
          const bx = -w * 0.34 + idx * w * 0.25;
          ctx.fillRect(bx, h * 0.30 - bh, bw, bh);
        });
      } else if (g === 'timeline') {
        // Stepped temporal Action Log track with event ticks
        const w = r * 2.05;
        const h = r * 1.2;
        drawRoundedRect(-w / 2, -h / 2, w, h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-w * 0.36, 0);
        ctx.lineTo(w * 0.36, 0);
        ctx.stroke();
        ctx.fillStyle = color;
        [-0.3, -0.05, 0.16, 0.34].forEach((tx, idx) => {
          const ty = idx % 2 === 0 ? -h * 0.2 : h * 0.2;
          ctx.beginPath();
          ctx.moveTo(w * tx, 0);
          ctx.lineTo(w * tx, ty);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(w * tx, ty, Math.max(2, r * 0.11), 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (g === 'codex') {
        // Layered pinned reference document plates
        for (let i = 1; i >= -1; i--) {
          const yOff = i * r * 0.34;
          const xOff = i * r * 0.12;
          drawRoundedRect(xOff - r * 0.82, yOff - r * 0.38, r * 1.64, r * 0.72, 3);
          ctx.fill();
          ctx.stroke();
        }
      } else if (g === 'vault') {
        // Octagonal sealed 30 TiB cold archive canister
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          const x = Math.cos(a) * r * 1.08;
          const y = Math.sin(a) * r * 1.08;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.fillRect(-r * 0.22, -r * 0.08, r * 0.44, r * 0.16);
      } else if (g === 'pgcluster') {
        // 6-Cylinder Relational Table Cluster (iconic PG17 core)
        const cr = r * 1.18;
        ctx.beginPath();
        ctx.ellipse(0, cr * 0.42, cr, cr * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.rect(-cr, -cr * 0.36, cr * 2, cr * 0.78);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-cr, -cr * 0.36); ctx.lineTo(-cr, cr * 0.42);
        ctx.moveTo(cr, -cr * 0.36); ctx.lineTo(cr, cr * 0.42);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, -cr * 0.36, cr, cr * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * cr * 0.52, -cr * 0.36 + Math.sin(a) * cr * 0.18, Math.max(1.8, r * 0.09), 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
        }
      } else if (g === 'prism') {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
          const x = Math.cos(a) * r * 1.12;
          const y = Math.sin(a) * r * 1.05;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
        ctx.stroke();
      } else if (g === 'console' || g === 'frame') {
        const w = r * 1.95;
        const h = r * 1.32;
        drawRoundedRect(-w / 2, -h / 2, w, h, 5);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-w / 2 + 4, -h / 2 + h * 0.32);
        ctx.lineTo(w / 2 - 4, -h / 2 + h * 0.32);
        ctx.stroke();
        if (g === 'frame') {
          ctx.beginPath();
          ctx.moveTo(-w * 0.15, -h / 2 + h * 0.32);
          ctx.lineTo(-w * 0.15, h / 2 - 4);
          ctx.stroke();
        }
      } else if (g === 'dial') {
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.04, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const bars = [0.88, 0.27, 0.45];
        bars.forEach((v, idx) => {
          const bx = -r * 0.52 + idx * r * 0.42;
          const bh = r * 0.85 * v;
          ctx.fillStyle = color;
          ctx.fillRect(bx, r * 0.42 - bh, r * 0.22, bh);
        });
      } else if (g === 'hub') {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
          const x1 = Math.cos(a) * r * 0.55;
          const y1 = Math.sin(a) * r * 0.55;
          const x2 = Math.cos(a) * r * 1.12;
          const y2 = Math.sin(a) * r * 1.12;
          ctx.beginPath();
          ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(x2, y2, r * 0.18, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (g === 'rack') {
        const w = r * 1.65;
        const h = r * 1.75;
        drawRoundedRect(-w / 2, -h / 2, w, h, 4);
        ctx.fill();
        ctx.stroke();
        for (let row = 0; row < 3; row++) {
          const ry = -h * 0.28 + row * (h * 0.28);
          ctx.beginPath();
          ctx.moveTo(-w * 0.34, ry); ctx.lineTo(w * 0.34, ry);
          ctx.stroke();
        }
      } else if (g === 'workstation') {
        const s = r * 1.7;
        drawRoundedRect(-s / 2, -s / 2, s, s, 5);
        ctx.fill();
        ctx.stroke();
        const cell = s * 0.22;
        ctx.fillStyle = color;
        for (let ix = -1; ix <= 1; ix++) {
          for (let iy = -1; iy <= 1; iy++) {
            ctx.fillRect(ix * cell * 1.25 - cell * 0.35, iy * cell * 1.25 - cell * 0.35, cell * 0.7, cell * 0.7);
          }
        }
      } else if (g === 'socket') {
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      } else if (g === 'gate') {
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.15);
        ctx.lineTo(r * 1.08, 0);
        ctx.lineTo(0, r * 1.15);
        ctx.lineTo(-r * 1.08, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r * 0.45, 0); ctx.lineTo(r * 0.45, 0);
        ctx.moveTo(0, -r * 0.45); ctx.lineTo(0, r * 0.45);
        ctx.stroke();
      } else if (g === 'bus') {
        const w = r * 2.05;
        const h = r * 1.15;
        drawRoundedRect(-w / 2, -h / 2, w, h, h * 0.45);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = color;
        for (let i = -3; i <= 3; i++) {
          ctx.beginPath();
          ctx.arc(i * (w * 0.115), 0, Math.max(1.5, r * 0.08), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (g === 'scanner') {
        for (let i = 1; i >= -1; i--) {
          const yOff = i * r * 0.42;
          ctx.beginPath();
          ctx.moveTo(0, yOff - r * 0.42);
          ctx.lineTo(r * 1.0, yOff);
          ctx.lineTo(0, yOff + r * 0.42);
          ctx.lineTo(-r * 1.0, yOff);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else if (g === 'diode') {
        ctx.beginPath();
        ctx.moveTo(-r * 0.95, -r * 0.85);
        ctx.lineTo(r * 0.85, 0);
        ctx.lineTo(-r * 0.95, r * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(r * 0.98, -r * 0.85);
        ctx.lineTo(r * 0.98, r * 0.85);
        ctx.lineWidth = 2.6;
        ctx.stroke();
      } else if (g === 'lockplate') {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          const x = Math.cos(a) * r * 1.08;
          const y = Math.sin(a) * r * 1.08;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.strokeRect(-r * 0.36, -r * 0.15, r * 0.72, r * 0.56);
        ctx.beginPath();
        ctx.arc(0, -r * 0.15, r * 0.24, Math.PI, 0);
        ctx.stroke();
      } else if (g === 'standby') {
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.22, r * 0.56, r * 0.24, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, r * 0.25, r * 0.56, r * 0.24, 0, 0, Math.PI);
        ctx.stroke();
      } else {
        for (let s = -1; s <= 1; s += 2) {
          const ox = s * r * 0.48;
          ctx.beginPath();
          ctx.ellipse(ox, r * 0.36, r * 0.44, r * 0.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillRect(ox - r * 0.44, -r * 0.36, r * 0.88, r * 0.72);
          ctx.beginPath();
          ctx.moveTo(ox - r * 0.44, -r * 0.36); ctx.lineTo(ox - r * 0.44, r * 0.36);
          ctx.moveTo(ox + r * 0.44, -r * 0.36); ctx.lineTo(ox + r * 0.44, r * 0.36);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(ox, -r * 0.36, r * 0.44, r * 0.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Subtle Status Beacon (shape + color redundancy: ✔ ▶ ✖ ◐)
      const st = KC.bindings.evalStatus(node, KC.snap, state.sim);
      const stCol = st.kind === 'err' ? palette.err : st.kind === 'warn' ? palette.warn : st.kind === 'active' ? palette.l4 : palette.ok;
      const bx = r * 0.90;
      const by = -r * 0.84;
      const br = Math.max(7.2, r * 0.35);
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = palette.nodeFill;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = stCol;
      ctx.stroke();
      ctx.fillStyle = stCol;
      ctx.font = `700 ${Math.round(br * 1.15)}px "JetBrains Mono", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.symbol, bx, by + 0.5);

      // Concise dynamic label pill (always shown on hover/focus/term/showAllLabels/focused-layer)
      const termNodes = state.highlightedTerm ? (TERM_TO_NODES[state.highlightedTerm] || []) : [];
      const showNamePill = state.showAllLabels || isFocused || forceLabel || termNodes.includes(node.id);
      if (showNamePill && !isHovered) {
        const txt = KC.bindings.renderTemplate(node.shortTitle, KC.snap);
        ctx.font = '600 10.5px "JetBrains Mono", ui-monospace, monospace';
        const tw = ctx.measureText(txt).width;
        const pw = tw + 12;
        const ph = 18;
        const py = r + 8;
        drawRoundedRect(-pw / 2, py, pw, ph, 5);
        ctx.fillStyle = palette.labelBg;
        ctx.fill();
        ctx.strokeStyle = isFocused || termNodes.includes(node.id) ? color : palette.labelBorder;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = palette.labelText;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, 0, py + ph / 2 + 0.5);
      }

      ctx.restore();
    }

    return { drawOrbitalRing, drawVerticalSpines, drawRoundedRect, drawNodeGeometry };
  }

  KC.makeShapes = makeShapes;
})(window);
