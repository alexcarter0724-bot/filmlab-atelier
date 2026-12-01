/**
 * FilmLab AI - Interactive 4-Channel Monotone Cubic Spline Curve Editor
 * Supports Master RGB, Red, Green, and Blue channels with smooth 256-entry LUT output.
 * Zero external dependencies.
 */
(function (global) {
  'use strict';

  const FilmLab = (global.FilmLab = global.FilmLab || {});

  const CHANNELS = ['master', 'r', 'g', 'b'];
  const CHANNEL_COLORS_LIGHT = {
    master: '#18191C',
    r: '#D93848',
    g: '#1A8F60',
    b: '#2468D8'
  };
  const CHANNEL_COLORS_DARK = {
    master: '#F2F2EF',
    r: '#EF5B67',
    g: '#3CCB8C',
    b: '#5A98F5'
  };

  const CURVE_PRESETS = {
    linear: [
      { x: 0, y: 0 },
      { x: 1, y: 1 }
    ],
    'film-s': [
      { x: 0, y: 0.03 },
      { x: 0.25, y: 0.20 },
      { x: 0.75, y: 0.80 },
      { x: 1, y: 0.97 }
    ],
    matte: [
      { x: 0, y: 0.09 },
      { x: 0.22, y: 0.21 },
      { x: 0.72, y: 0.75 },
      { x: 1, y: 0.96 }
    ],
    'soft-hi': [
      { x: 0, y: 0.02 },
      { x: 0.32, y: 0.34 },
      { x: 0.74, y: 0.77 },
      { x: 1, y: 0.92 }
    ],
    punch: [
      { x: 0, y: 0 },
      { x: 0.22, y: 0.14 },
      { x: 0.78, y: 0.86 },
      { x: 1, y: 1 }
    ]
  };

  function createDefaultPoints() {
    return {
      master: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
      r: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
      g: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
      b: [{ x: 0, y: 0 }, { x: 1, y: 1 }]
    };
  }

  /**
   * Compute Fritsch-Carlson monotone cubic Hermite spline LUT (256 entries in [0..1])
   */
  function buildSplineLut256(points) {
    const lut = new Float32Array(256);
    if (!points || points.length < 2) {
      for (let i = 0; i < 256; i++) lut[i] = i / 255;
      return lut;
    }

    const pts = points.slice().sort((a, b) => a.x - b.x);
    const n = pts.length;

    // Fast linear identity check
    if (n === 2 && pts[0].x === 0 && pts[0].y === 0 && pts[1].x === 1 && pts[1].y === 1) {
      for (let i = 0; i < 256; i++) lut[i] = i / 255;
      return lut;
    }

    const dx = new Float32Array(n - 1);
    const dy = new Float32Array(n - 1);
    const m = new Float32Array(n);

    for (let i = 0; i < n - 1; i++) {
      dx[i] = Math.max(1e-5, pts[i + 1].x - pts[i].x);
      dy[i] = pts[i + 1].y - pts[i].y;
    }

    const d = new Float32Array(n - 1);
    for (let i = 0; i < n - 1; i++) d[i] = dy[i] / dx[i];

    m[0] = d[0];
    m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) {
        m[i] = 0;
      } else {
        m[i] = (d[i - 1] + d[i]) * 0.5;
      }
    }

    // Fritsch-Carlson monotonicity clamp
    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(d[i]) < 1e-6) {
        m[i] = 0;
        m[i + 1] = 0;
      } else {
        const a = m[i] / d[i];
        const b = m[i + 1] / d[i];
        const s = a * a + b * b;
        if (s > 9) {
          const tau = 3 / Math.sqrt(s);
          m[i] = tau * a * d[i];
          m[i + 1] = tau * b * d[i];
        }
      }
    }

    let seg = 0;
    for (let i = 0; i < 256; i++) {
      const x = i / 255;
      if (x <= pts[0].x) {
        lut[i] = Math.max(0, Math.min(1, pts[0].y));
        continue;
      }
      if (x >= pts[n - 1].x) {
        lut[i] = Math.max(0, Math.min(1, pts[n - 1].y));
        continue;
      }
      while (seg < n - 2 && x > pts[seg + 1].x) seg++;
      const h = dx[seg];
      const t = (x - pts[seg].x) / h;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      const y = h00 * pts[seg].y + h10 * h * m[seg] + h01 * pts[seg + 1].y + h11 * h * m[seg + 1];
      lut[i] = Math.max(0, Math.min(1, y));
    }
    return lut;
  }

  function isIdentityPoints(pts) {
    return pts.length === 2 && pts[0].x === 0 && pts[0].y === 0 && pts[1].x === 1 && pts[1].y === 1;
  }

  class CurveEditor {
    constructor(canvas, options) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.onChange = (options && options.onChange) || function () {};
      this.onCommit = (options && options.onCommit) || function () {};

      this.activeChannel = 'master';
      this.points = createDefaultPoints();
      this.luts = {
        master: buildSplineLut256(this.points.master),
        r: buildSplineLut256(this.points.r),
        g: buildSplineLut256(this.points.g),
        b: buildSplineLut256(this.points.b)
      };

      this.bgHistogram = null;
      this.engineTonePts = null; // Optional overlaid film curve telemetry
      this.theme = null;
      this.dragIndex = -1;
      this.hoverIndex = -1;

      this._bindEvents();
    }

    setTheme(theme) {
      this.theme = theme === 'dark' ? 'dark' : 'light';
      this.render();
    }

    _isDark() {
      if (this.theme) return this.theme === 'dark';
      return typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark';
    }

    getModifiedChannels() {
      const out = {};
      CHANNELS.forEach((c) => {
        out[c] = !isIdentityPoints(this.points[c]);
      });
      return out;
    }

    setChannel(ch) {
      if (!CHANNELS.includes(ch)) return;
      this.activeChannel = ch;
      this.dragIndex = -1;
      this.hoverIndex = -1;
      this.render();
    }

    setHistogram(hist) {
      this.bgHistogram = hist;
      this.render();
    }

    setEngineTonePts(pts) {
      this.engineTonePts = pts;
      this.render();
    }

    setPoints(pointsObj) {
      this.points = pointsObj ? JSON.parse(JSON.stringify(pointsObj)) : createDefaultPoints();
      this._rebuildAllLuts();
      this.render();
    }

    resetChannel(ch) {
      const target = ch || this.activeChannel;
      this.points[target] = [{ x: 0, y: 0 }, { x: 1, y: 1 }];
      this.luts[target] = buildSplineLut256(this.points[target]);
      this.render();
      this.onChange(this.getCurveData());
      this.onCommit();
    }

    applyPreset(presetId, ch) {
      const template = CURVE_PRESETS[presetId];
      if (!template) return false;
      const target = ch || this.activeChannel;
      this.points[target] = template.map((pt) => ({ x: pt.x, y: pt.y }));
      this.luts[target] = buildSplineLut256(this.points[target]);
      this.dragIndex = -1;
      this.hoverIndex = -1;
      this.render();
      this.onChange(this.getCurveData());
      this.onCommit();
      return true;
    }

    resetAll() {
      this.points = createDefaultPoints();
      this._rebuildAllLuts();
      this.render();
      this.onChange(this.getCurveData());
      this.onCommit();
    }

    hasActiveEdits() {
      return CHANNELS.some((c) => !isIdentityPoints(this.points[c]));
    }

    getCurveData() {
      return {
        points: JSON.parse(JSON.stringify(this.points)),
        luts: this.luts,
        isIdentity: !this.hasActiveEdits()
      };
    }

    _rebuildAllLuts() {
      CHANNELS.forEach((c) => {
        this.luts[c] = buildSplineLut256(this.points[c]);
      });
    }

    _getMetrics() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = this.canvas.clientWidth || 268;
      const cssH = this.canvas.clientHeight || 114;
      const w = Math.round(cssW * dpr);
      const h = Math.round(cssH * dpr);
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      const pad = 8 * dpr;
      return { dpr, w, h, pad, pw: w - pad * 2, ph: h - pad * 2 };
    }

    _clientToNorm(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      const padCss = 8;
      const pw = Math.max(10, rect.width - padCss * 2);
      const ph = Math.max(10, rect.height - padCss * 2);
      const x = Math.max(0, Math.min(1, (clientX - rect.left - padCss) / pw));
      const y = Math.max(0, Math.min(1, 1 - (clientY - rect.top - padCss) / ph));
      return { x, y, pw, ph };
    }

    _bindEvents() {
      this.canvas.addEventListener('pointerdown', (e) => {
        const { x, y, pw } = this._clientToNorm(e.clientX, e.clientY);
        const pts = this.points[this.activeChannel];
        const hitDist = 11 / pw;

        let nearest = -1;
        let minD = Infinity;
        for (let i = 0; i < pts.length; i++) {
          const d = Math.hypot(pts[i].x - x, pts[i].y - y);
          if (d < hitDist && d < minD) {
            minD = d;
            nearest = i;
          }
        }

        if (nearest >= 0) {
          this.dragIndex = nearest;
        } else if (pts.length < 9) {
          // Insert new spline control point
          const newPt = { x: Math.max(0.03, Math.min(0.97, x)), y };
          pts.push(newPt);
          pts.sort((a, b) => a.x - b.x);
          this.dragIndex = pts.indexOf(newPt);
          this.luts[this.activeChannel] = buildSplineLut256(pts);
          this.onChange(this.getCurveData());
        }

        if (this.dragIndex >= 0) {
          this.canvas.setPointerCapture(e.pointerId);
          this.render();
        }
      });

      this.canvas.addEventListener('pointermove', (e) => {
        const { x, y, pw } = this._clientToNorm(e.clientX, e.clientY);
        const pts = this.points[this.activeChannel];

        if (this.dragIndex >= 0) {
          const i = this.dragIndex;
          const minX = i === 0 ? 0 : pts[i - 1].x + 0.025;
          const maxX = i === pts.length - 1 ? 1 : pts[i + 1].x - 0.025;
          if (i === 0 || i === pts.length - 1) {
            // Allow lifting black point / lowering white point vertically, or gentle horizontal tug
            pts[i].x = i === 0 ? Math.min(0.25, Math.max(0, x)) : Math.max(0.75, Math.min(1, x));
          } else {
            pts[i].x = Math.max(minX, Math.min(maxX, x));
          }
          pts[i].y = y;
          this.luts[this.activeChannel] = buildSplineLut256(pts);
          this.render();
          this.onChange(this.getCurveData());
          return;
        }

        // Hover feedback
        const hitDist = 11 / pw;
        let hIdx = -1;
        for (let i = 0; i < pts.length; i++) {
          if (Math.hypot(pts[i].x - x, pts[i].y - y) < hitDist) {
            hIdx = i;
            break;
          }
        }
        if (hIdx !== this.hoverIndex) {
          this.hoverIndex = hIdx;
          this.canvas.style.cursor = hIdx >= 0 ? 'grab' : 'crosshair';
          this.render();
        }
      });

      const stopDrag = (e) => {
        if (this.dragIndex < 0) return;
        this.dragIndex = -1;
        if (this.canvas.hasPointerCapture(e.pointerId)) {
          this.canvas.releasePointerCapture(e.pointerId);
        }
        this.render();
        this.onCommit();
      };
      this.canvas.addEventListener('pointerup', stopDrag);
      this.canvas.addEventListener('pointercancel', stopDrag);

      this.canvas.addEventListener('dblclick', (e) => {
        const { x, y, pw } = this._clientToNorm(e.clientX, e.clientY);
        const pts = this.points[this.activeChannel];
        const hitDist = 12 / pw;
        for (let i = 1; i < pts.length - 1; i++) {
          if (Math.hypot(pts[i].x - x, pts[i].y - y) < hitDist) {
            pts.splice(i, 1);
            this.luts[this.activeChannel] = buildSplineLut256(pts);
            this.render();
            this.onChange(this.getCurveData());
            this.onCommit();
            return;
          }
        }
        // Double-click empty space resets current channel
        this.resetChannel(this.activeChannel);
      });
    }

    render() {
      const { dpr, w, h, pad, pw, ph } = this._getMetrics();
      const ctx = this.ctx;
      const isDark = this._isDark();
      const palette = isDark ? CHANNEL_COLORS_DARK : CHANNEL_COLORS_LIGHT;
      ctx.clearRect(0, 0, w, h);

      // 1. Subtle 4x4 optical grid
      ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(24, 25, 28, 0.07)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 3; i++) {
        const gx = Math.round(pad + (pw * i) / 4) + 0.5;
        const gy = Math.round(pad + (ph * i) / 4) + 0.5;
        ctx.beginPath(); ctx.moveTo(gx, pad); ctx.lineTo(gx, pad + ph); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(pad, gy); ctx.lineTo(pad + pw, gy); ctx.stroke();
      }

      // 2. Subtle luma histogram backdrop
      if (this.bgHistogram) {
        const { r, g, b } = this.bgHistogram;
        let maxV = 1;
        for (let i = 4; i <= 250; i++) {
          const lum = 0.2126 * r[i] + 0.7152 * g[i] + 0.0722 * b[i];
          if (lum > maxV) maxV = lum;
        }
        ctx.beginPath();
        ctx.moveTo(pad, pad + ph);
        for (let i = 0; i < 256; i += 2) {
          const lum = 0.2126 * r[i] + 0.7152 * g[i] + 0.0722 * b[i];
          const x = pad + (i / 255) * pw;
          const y = pad + ph - Math.min(1, lum / (maxV * 1.15)) * ph * 0.75;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(pad + pw, pad + ph);
        ctx.closePath();
        ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(24, 25, 28, 0.06)';
        ctx.fill();
      }

      // 3. Identity diagonal line
      ctx.save();
      ctx.setLineDash([3 * dpr, 3 * dpr]);
      ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(24, 25, 28, 0.18)';
      ctx.lineWidth = 1 * dpr;
      ctx.beginPath();
      ctx.moveTo(pad, pad + ph);
      ctx.lineTo(pad + pw, pad);
      ctx.stroke();
      ctx.restore();

      // 4. Optional Film Engine effective response curve (subtle dashed amber line)
      if (this.engineTonePts && this.engineTonePts.length > 2) {
        ctx.save();
        ctx.setLineDash([2 * dpr, 2.5 * dpr]);
        ctx.strokeStyle = isDark ? 'rgba(212, 154, 78, 0.72)' : 'rgba(184, 122, 30, 0.58)';
        ctx.lineWidth = 1.3 * dpr;
        ctx.beginPath();
        const N = this.engineTonePts.length;
        for (let i = 0; i < N; i++) {
          const x = pad + (i / (N - 1)) * pw;
          const y = pad + (1 - this.engineTonePts[i]) * ph;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 5. Inactive edited channels (ghosted so multi-channel edits are visible)
      CHANNELS.forEach((ch) => {
        if (ch === this.activeChannel) return;
        if (isIdentityPoints(this.points[ch])) return;
        const lut = this.luts[ch];
        ctx.beginPath();
        for (let i = 0; i < 256; i += 2) {
          const x = pad + (i / 255) * pw;
          const y = pad + (1 - lut[i]) * ph;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = palette[ch];
        ctx.globalAlpha = isDark ? 0.42 : 0.32;
        ctx.lineWidth = 1.4 * dpr;
        ctx.stroke();
        ctx.globalAlpha = 1;
      });

      // 6. Active spline curve
      const activeLut = this.luts[this.activeChannel];
      const activeColor = palette[this.activeChannel];

      ctx.beginPath();
      for (let i = 0; i < 256; i += 2) {
        const x = pad + (i / 255) * pw;
        const y = pad + (1 - activeLut[i]) * ph;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.lineTo(pad + pw, pad + (1 - activeLut[255]) * ph);
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = 2.0 * dpr;
      ctx.lineCap = 'round';
      ctx.stroke();

      // 7. Control Anchor Nodes
      const pts = this.points[this.activeChannel];
      for (let i = 0; i < pts.length; i++) {
        const px = pad + pts[i].x * pw;
        const py = pad + (1 - pts[i].y) * ph;
        const isActive = i === this.dragIndex || i === this.hoverIndex;
        const r = (isActive ? 4.4 : 3.4) * dpr;

        ctx.fillStyle = isActive ? activeColor : (isDark ? '#131519' : '#FFFFFF');
        ctx.strokeStyle = activeColor;
        ctx.lineWidth = 1.7 * dpr;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 8. Live (IN -> OUT) Coordinate Telemetry HUD when dragging or hovering a node
      const activeIdx = this.dragIndex >= 0 ? this.dragIndex : this.hoverIndex;
      if (activeIdx >= 0 && pts[activeIdx]) {
        const pt = pts[activeIdx];
        const inVal = Math.round(pt.x * 255);
        const outVal = Math.round(pt.y * 255);
        const text = `IN ${inVal} → OUT ${outVal}`;
        ctx.save();
        ctx.font = `600 ${Math.round(9.5 * dpr)}px "SF Mono", Menlo, monospace`;
        const tw = ctx.measureText(text).width;
        const boxW = tw + 12 * dpr;
        const boxH = 18 * dpr;
        const bx = pad + 4 * dpr;
        const by = pad + 4 * dpr;
        ctx.fillStyle = isDark ? 'rgba(19, 21, 25, 0.90)' : 'rgba(250, 249, 245, 0.94)';
        ctx.strokeStyle = isDark ? 'rgba(212, 154, 78, 0.5)' : 'rgba(184, 122, 34, 0.45)';
        ctx.lineWidth = 1 * dpr;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(bx, by, boxW, boxH, 4 * dpr);
        } else {
          ctx.rect(bx, by, boxW, boxH);
        }
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = isDark ? '#F2F2EF' : '#18191C';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, bx + 6 * dpr, by + boxH * 0.52);
        ctx.restore();
      }
    }
  }

  FilmLab.CurveEditor = {
    CurveEditor,
    CURVE_PRESETS,
    createDefaultPoints,
    buildSplineLut256
  };
})(window);
