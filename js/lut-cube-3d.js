/**
 * FilmLab AI - Interactive 3D LUT Color-Space Cube Visualizer
 * Zero-dependency 60fps Canvas 2D perspective renderer showing the real-time
 * transformed RGB color lattice (6x6x6 = 216 nodes + reference identity cube wireframe).
 * Supports pointer drag rotation and gentle idle orbit.
 */
(function (global) {
  'use strict';

  const FilmLab = (global.FilmLab = global.FilmLab || {});

  class LutCube3D {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.yaw = 0.68;
      this.pitch = -0.44;
      this.isDragging = false;
      this.lastX = 0;
      this.lastY = 0;
      this.autoSpin = true;
      this.active = false;
      this.rafId = null;

      this.gridN = 6; // 6^3 = 216 glowing transformed RGB nodes
      this.points = []; // { x, y, z, r, g, b, ir, ig, ib }
      this._initIdentityPoints();
      this._bindPointer();
    }

    _initIdentityPoints() {
      const N = this.gridN;
      this.points = [];
      for (let bi = 0; bi < N; bi++) {
        for (let gi = 0; gi < N; gi++) {
          for (let ri = 0; ri < N; ri++) {
            const ir = ri / (N - 1);
            const ig = gi / (N - 1);
            const ib = bi / (N - 1);
            this.points.push({
              ir, ig, ib,
              x: ir - 0.5, y: ig - 0.5, z: ib - 0.5,
              r: Math.round(ir * 255),
              g: Math.round(ig * 255),
              b: Math.round(ib * 255)
            });
          }
        }
      }
    }

    _bindPointer() {
      this.canvas.addEventListener('pointerdown', (e) => {
        this.isDragging = true;
        this.autoSpin = false;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.canvas.setPointerCapture(e.pointerId);
      });
      this.canvas.addEventListener('pointermove', (e) => {
        if (!this.isDragging) return;
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.yaw += dx * 0.012;
        this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch + dy * 0.012));
        this.render();
      });
      const stopDrag = (e) => {
        if (!this.isDragging) return;
        this.isDragging = false;
        if (this.canvas.hasPointerCapture(e.pointerId)) {
          this.canvas.releasePointerCapture(e.pointerId);
        }
      };
      this.canvas.addEventListener('pointerup', stopDrag);
      this.canvas.addEventListener('pointercancel', stopDrag);
      this.canvas.addEventListener('dblclick', () => {
        this.yaw = 0.68;
        this.pitch = -0.44;
        this.autoSpin = true;
      });
    }

    updateFromEngine(ColorEngine, srcStats, refStats, params) {
      if (!srcStats || !refStats) return;
      const tmp = new Float32Array(3);
      for (let i = 0; i < this.points.length; i++) {
        const pt = this.points[i];
        ColorEngine.transformPixel(pt.ir, pt.ig, pt.ib, srcStats, refStats, params, tmp);
        pt.x = tmp[0] - 0.5;
        pt.y = tmp[1] - 0.5;
        pt.z = tmp[2] - 0.5;
        pt.r = Math.round(tmp[0] * 255);
        pt.g = Math.round(tmp[1] * 255);
        pt.b = Math.round(tmp[2] * 255);
      }
      if (this.active) this.render();
    }

    setActive(flag) {
      this.active = flag;
      if (flag) {
        this._startLoop();
      } else if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    _startLoop() {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      const tick = () => {
        if (!this.active) return;
        if (this.autoSpin && !this.isDragging) {
          this.yaw += 0.0055;
        }
        this.render();
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    _project(x, y, z, w, h, scale) {
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);

      // Rotate around Y (yaw)
      const x1 = x * cy - z * sy;
      const z1 = x * sy + z * cy;
      // Rotate around X (pitch)
      const y2 = y * cp - z1 * sp;
      const z2 = y * sp + z1 * cp;

      const persp = 2.4 / (2.4 - z2);
      return {
        sx: w * 0.5 + x1 * scale * persp,
        sy: h * 0.5 - y2 * scale * persp,
        depth: z2,
        persp
      };
    }

    render() {
      const canvas = this.canvas;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || 260;
      const cssH = canvas.clientHeight || 124;
      const w = Math.round(cssW * dpr);
      const h = Math.round(cssH * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      const ctx = this.ctx;
      ctx.clearRect(0, 0, w, h);

      const scale = Math.min(w, h) * 0.56;

      // 1. Reference Identity Cube Wireframe (shows original RGB bounds vs warped LUT!)
      const corners = [
        [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5],
        [-0.5, -0.5,  0.5], [0.5, -0.5,  0.5], [0.5, 0.5,  0.5], [-0.5, 0.5,  0.5]
      ].map(([cx, cy, cz]) => this._project(cx, cy, cz, w, h, scale));

      const edges = [
        [0, 1], [1, 2], [2, 3], [3, 0],
        [4, 5], [5, 6], [6, 7], [7, 4],
        [0, 4], [1, 5], [2, 6], [3, 7]
      ];

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1 * dpr;
      ctx.beginPath();
      for (let i = 0; i < edges.length; i++) {
        const a = corners[edges[i][0]], b = corners[edges[i][1]];
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
      }
      ctx.stroke();

      // RGB Origin Axes (R=Red, G=Green, B=Blue)
      const axisPairs = [
        { to: 1, color: 'rgba(244, 100, 112, 0.85)', label: 'R' },
        { to: 3, color: 'rgba(74, 222, 154, 0.85)', label: 'G' },
        { to: 4, color: 'rgba(96, 165, 250, 0.85)', label: 'B' }
      ];
      ctx.font = `700 ${Math.round(9 * dpr)}px "SF Mono", monospace`;
      axisPairs.forEach((ax) => {
        const o = corners[0], t = corners[ax.to];
        ctx.strokeStyle = ax.color;
        ctx.lineWidth = 1.4 * dpr;
        ctx.beginPath();
        ctx.moveTo(o.sx, o.sy);
        ctx.lineTo(t.sx, t.sy);
        ctx.stroke();
        ctx.fillStyle = ax.color;
        ctx.fillText(ax.label, t.sx + 3 * dpr, t.sy + 3 * dpr);
      });

      // 2. Depth-sorted warped 3D LUT nodes
      const projected = new Array(this.points.length);
      for (let i = 0; i < this.points.length; i++) {
        const pt = this.points[i];
        const p = this._project(pt.x, pt.y, pt.z, w, h, scale);
        projected[i] = { sx: p.sx, sy: p.sy, depth: p.depth, persp: p.persp, r: pt.r, g: pt.g, b: pt.b };
      }
      projected.sort((a, b) => a.depth - b.depth);

      for (let i = 0; i < projected.length; i++) {
        const p = projected[i];
        const rad = Math.max(1.4, (2.15 + (p.depth + 0.6) * 1.15) * dpr);
        ctx.fillStyle = `rgb(${p.r},${p.g},${p.b})`;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 0.5 * dpr;
        ctx.stroke();
      }
    }
  }

  FilmLab.LutCube3D = LutCube3D;
})(window);
