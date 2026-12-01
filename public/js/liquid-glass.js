/**
 * FilmLab Atelier — True Optical Liquid Glass Engine (v4.4)
 * 1. Procedural Fresnel convex-lens SVG displacement maps with RGB chromatic dispersion
 * 2. Kinetic Liquid Glass range slider capsules ("sliding is glass")
 * 3. Elastic sliding & draggable Liquid Glass segmented indicators
 * 4. Split-curtain glass lens velocity deformation & specular pointer tracking
 */
(function (global) {
  'use strict';

  const FilmLab = (global.FilmLab = global.FilmLab || {});

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const SEG_SELECTORS = [
    '.mode-switch-wrap',
    '.view-seg',
    '.scene-pills',
    '.mini-seg',
    '.console-tabs',
    '.category-bar',
    '.export-seg'
  ];

  const SPECULAR_SELECTORS = '.topbar, .btn, .film-slide, .ai-director-row, .zen-floating-bar, .modal-sheet';

  let initialized = false;
  let sliderWraps = [];
  let segStateMap = new WeakMap();
  let segContainers = [];
  let splitDecayRaf = null;
  let splitVel = 0;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // ---------------------------------------------------------------------------
  // 1. Procedural Fresnel Optical Displacement Maps & SVG Refraction Filters
  // ---------------------------------------------------------------------------
  function buildLensDisplacementDataUrl(size) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const half = (size - 1) * 0.5;

    for (let y = 0; y < size; y++) {
      const ny = (y - half) / half;
      for (let x = 0; x < size; x++) {
        const nx = (x - half) / half;
        // Superellipse n=2.4 for Apple squircle/circular convex glass lens
        const r = Math.pow(Math.pow(Math.abs(nx), 2.4) + Math.pow(Math.abs(ny), 2.4), 1 / 2.4);
        let mag = 0;

        if (r > 0.001 && r < 1.0) {
          // Crystal-clear optical center with gentle magnification + crisp outer Fresnel rim bevel
          const centerDome = -0.06 * r * (1 - smoothstep(0.55, 0.85, r));
          const bezelRim = Math.pow(smoothstep(0.58, 0.94, r), 1.45) * (1 - smoothstep(0.95, 1.0, r));
          mag = centerDome + bezelRim * 0.88;
        }

        const len = Math.hypot(nx, ny) || 1;
        const ux = nx / len;
        const uy = ny / len;

        const rCh = clamp(Math.round(128 + ux * mag * 124), 0, 255);
        const gCh = clamp(Math.round(128 + uy * mag * 124), 0, 255);
        const idx = (y * size + x) * 4;
        data[idx] = rCh;
        data[idx + 1] = gCh;
        data[idx + 2] = 128;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL('image/png');
  }

  function buildCapsuleDisplacementDataUrl(width, height, rimFraction, edgeSoftness) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(width, height);
    const data = img.data;

    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const radius = halfH - 1.5;
    const boxHalfW = halfW - radius - 1.5;
    const rimPx = Math.max(6, height * rimFraction);

    for (let y = 0; y < height; y++) {
      const py = y + 0.5 - halfH;
      for (let x = 0; x < width; x++) {
        const px = x + 0.5 - halfW;
        const qx = Math.max(Math.abs(px) - boxHalfW, 0);
        const qy = Math.abs(py);
        const outerDist = Math.hypot(qx, qy);
        // Negative inside capsule, 0 at perimeter
        const sdf = outerDist - radius;

        let dispX = 0;
        let dispY = 0;

        if (sdf < 0) {
          const depth = -sdf;
          // Curved Fresnel refraction along rounded perimeter + ultra-subtle optical bulge inside
          const rimProfile = 1 - smoothstep(0, rimPx, depth);
          const outerRoll = smoothstep(0, edgeSoftness, depth);
          const strength = rimProfile * rimProfile * outerRoll * 0.94;

          let nx = 0;
          let ny = 0;
          if (outerDist > 0.001) {
            nx = (qx > 0 ? Math.sign(px) * (qx / outerDist) : 0);
            ny = (qy > 0 ? Math.sign(py) * (qy / outerDist) : 0);
          } else {
            ny = Math.sign(py);
          }

          // Subtle convex interior lift on vertical axis so underlying text & tracks appear bowed
          const interiorBowY = (py / halfH) * 0.12 * (1 - rimProfile);
          dispX = nx * strength;
          dispY = ny * strength + interiorBowY;
        }

        const idx = (y * width + x) * 4;
        data[idx] = clamp(Math.round(128 + dispX * 124), 0, 255);
        data[idx + 1] = clamp(Math.round(128 + dispY * 124), 0, 255);
        data[idx + 2] = 128;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL('image/png');
  }

  function createSvgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => el.setAttribute(k, String(attrs[k])));
    }
    return el;
  }

  function buildChromaticFilter(id, mapUrl, scaleR, scaleG, scaleB) {
    const filter = createSvgEl('filter', {
      id,
      x: '0%',
      y: '0%',
      width: '100%',
      height: '100%',
      filterUnits: 'objectBoundingBox',
      'color-interpolation-filters': 'sRGB'
    });

    const feImage = createSvgEl('feImage', {
      href: mapUrl,
      x: '0%',
      y: '0%',
      width: '100%',
      height: '100%',
      preserveAspectRatio: 'none',
      result: 'dispMap'
    });
    filter.appendChild(feImage);

    const channels = [
      {
        scale: scaleR,
        matrix: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0',
        resDisp: 'dispR',
        resIso: 'isoR'
      },
      {
        scale: scaleG,
        matrix: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0',
        resDisp: 'dispG',
        resIso: 'isoG'
      },
      {
        scale: scaleB,
        matrix: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0',
        resDisp: 'dispB',
        resIso: 'isoB'
      }
    ];

    channels.forEach((ch) => {
      filter.appendChild(createSvgEl('feDisplacementMap', {
        in: 'SourceGraphic',
        in2: 'dispMap',
        scale: ch.scale,
        xChannelSelector: 'R',
        yChannelSelector: 'G',
        result: ch.resDisp
      }));
      filter.appendChild(createSvgEl('feColorMatrix', {
        in: ch.resDisp,
        type: 'matrix',
        values: ch.matrix,
        result: ch.resIso
      }));
    });

    filter.appendChild(createSvgEl('feBlend', {
      in: 'isoR',
      in2: 'isoG',
      mode: 'screen',
      result: 'rg'
    }));
    filter.appendChild(createSvgEl('feBlend', {
      in: 'rg',
      in2: 'isoB',
      mode: 'screen'
    }));

    return filter;
  }

  function buildBarFilter(id, mapUrl, scale) {
    const filter = createSvgEl('filter', {
      id,
      x: '0%',
      y: '0%',
      width: '100%',
      height: '100%',
      filterUnits: 'objectBoundingBox',
      'color-interpolation-filters': 'sRGB'
    });
    filter.appendChild(createSvgEl('feImage', {
      href: mapUrl,
      x: '0%',
      y: '0%',
      width: '100%',
      height: '100%',
      preserveAspectRatio: 'none',
      result: 'dispMap'
    }));
    filter.appendChild(createSvgEl('feDisplacementMap', {
      in: 'SourceGraphic',
      in2: 'dispMap',
      scale,
      xChannelSelector: 'R',
      yChannelSelector: 'G'
    }));
    return filter;
  }

  function injectSvgOptics() {
    if (document.getElementById('lg-optics-defs')) return;

    const lensMap = buildLensDisplacementDataUrl(160);
    const pillMap = buildCapsuleDisplacementDataUrl(240, 120, 0.25, 2.5);
    const barMap = buildCapsuleDisplacementDataUrl(256, 96, 0.18, 2.0);

    const svg = createSvgEl('svg', {
      id: 'lg-optics-defs',
      'aria-hidden': 'true'
    });
    // Must stay rendered (not display:none) so Chromium evaluates SVG backdrop filters
    svg.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;opacity:0;pointer-events:none;overflow:hidden;';

    const defs = createSvgEl('defs');
    defs.appendChild(buildChromaticFilter('lg-refract-lens', lensMap, 11, 9.5, 8));
    defs.appendChild(buildChromaticFilter('lg-refract-pill', pillMap, 12, 10, 8));
    defs.appendChild(buildBarFilter('lg-refract-bar', barMap, 6));
    svg.appendChild(defs);
    document.body.appendChild(svg);

    const supportsChromiumSvgBackdrop =
      typeof window.chrome !== 'undefined' &&
      /Chrome\//.test(navigator.userAgent || '') &&
      global.CSS &&
      global.CSS.supports('backdrop-filter', 'blur(2px)');

    if (supportsChromiumSvgBackdrop) {
      document.documentElement.classList.add('has-lg-svg-refract');
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Kinetic Liquid Glass Range Sliders ("sliding is glass")
  // ---------------------------------------------------------------------------
  function getSliderLabelValue(inputEl) {
    const scope = inputEl.closest('.control-item, .creative-card, .export-field');
    const valNode = scope ? scope.querySelector('.control-value') : null;
    if (valNode && !valNode.querySelector('input')) {
      return valNode.textContent.trim();
    }
    return inputEl.value;
  }

  function updateSliderThumb(inputEl) {
    if (!inputEl) return;
    const wrap = inputEl.closest('.lg-slider-wrap');
    if (!wrap) return;
    const min = parseFloat(inputEl.min || '0');
    const max = parseFloat(inputEl.max || '100');
    const val = parseFloat(inputEl.value || '0');
    const ratio = max === min ? 0 : clamp((val - min) / (max - min), 0, 1);
    wrap.style.setProperty('--lg-t', ratio.toFixed(4));
    wrap.classList.toggle('is-disabled', Boolean(inputEl.disabled));

    const bubble = wrap.querySelector('.lg-slider-bubble');
    if (bubble) {
      bubble.textContent = getSliderLabelValue(inputEl);
    }
  }

  function enhanceSlider(inputEl) {
    if (!inputEl || inputEl.closest('.lg-slider-wrap')) return;

    const wrap = document.createElement('div');
    wrap.className = 'lg-slider-wrap';
    if (inputEl.classList.contains('range-bi')) wrap.classList.add('is-bi');
    if (inputEl.disabled) wrap.classList.add('is-disabled');

    const parent = inputEl.parentNode;
    parent.insertBefore(wrap, inputEl);
    wrap.appendChild(inputEl);

    const thumb = document.createElement('div');
    thumb.className = 'lg-slider-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    thumb.innerHTML = '<span class="lg-thumb-specular"></span><span class="lg-thumb-caustic"></span>';
    wrap.appendChild(thumb);

    const bubble = document.createElement('div');
    bubble.className = 'lg-slider-bubble';
    bubble.setAttribute('aria-hidden', 'true');
    wrap.appendChild(bubble);

    let isSliding = false;
    let lastClientX = 0;
    let velX = 0;
    let decayRaf = null;

    const applyKineticVars = (vx) => {
      const absV = Math.abs(vx);
      const sx = 1 + Math.min(0.22, absV * 0.012);
      const sy = 1 - Math.min(0.11, absV * 0.006);
      const glint = clamp(50 + vx * 2.1, 18, 82);
      wrap.style.setProperty('--lg-stretch-x', sx.toFixed(3));
      wrap.style.setProperty('--lg-stretch-y', sy.toFixed(3));
      wrap.style.setProperty('--lg-glint-x', `${glint.toFixed(1)}%`);
    };

    const stepDecay = () => {
      velX *= 0.80;
      if (Math.abs(velX) < 0.12) {
        velX = 0;
        applyKineticVars(0);
        decayRaf = null;
        return;
      }
      applyKineticVars(velX);
      decayRaf = requestAnimationFrame(stepDecay);
    };

    const kickVelocity = (vx) => {
      velX = clamp(vx, -24, 24);
      applyKineticVars(velX);
      if (!decayRaf) decayRaf = requestAnimationFrame(stepDecay);
    };

    const startSliding = (clientX) => {
      if (inputEl.disabled) return;
      isSliding = true;
      lastClientX = clientX;
      wrap.classList.add('is-sliding');
      updateSliderThumb(inputEl);
    };

    const stopSliding = () => {
      if (!isSliding) return;
      isSliding = false;
      wrap.classList.remove('is-sliding');
      kickVelocity(0);
    };

    inputEl.addEventListener('pointerdown', (e) => {
      startSliding(e.clientX);
    });
    inputEl.addEventListener('mousedown', (e) => {
      if (!isSliding) startSliding(e.clientX);
    });
    inputEl.addEventListener('touchstart', (e) => {
      const t = e.touches && e.touches[0];
      if (t) startSliding(t.clientX);
    }, { passive: true });

    window.addEventListener('pointermove', (e) => {
      if (!isSliding) return;
      const dx = e.clientX - lastClientX;
      lastClientX = e.clientX;
      kickVelocity(dx);
    }, { passive: true });

    window.addEventListener('pointerup', stopSliding);
    window.addEventListener('pointercancel', stopSliding);
    inputEl.addEventListener('blur', stopSliding);

    inputEl.addEventListener('input', () => {
      updateSliderThumb(inputEl);
      if (!isSliding) kickVelocity(4);
    });
    inputEl.addEventListener('change', () => updateSliderThumb(inputEl));

    sliderWraps.push({ inputEl, wrap });
    updateSliderThumb(inputEl);
  }

  function syncAllSliders() {
    sliderWraps.forEach(({ inputEl }) => updateSliderThumb(inputEl));
  }

  // ---------------------------------------------------------------------------
  // 3. Elastic Sliding Liquid Glass Segmented Indicators
  // ---------------------------------------------------------------------------
  function ensureSegThumb(container) {
    let thumb = container.querySelector(':scope > .lg-seg-thumb');
    if (!thumb) {
      thumb = document.createElement('span');
      thumb.className = 'lg-seg-thumb';
      thumb.setAttribute('aria-hidden', 'true');
      thumb.innerHTML = '<span class="lg-seg-caustic"></span>';
      container.insertBefore(thumb, container.firstChild);
    }
    const data = segStateMap.get(container);
    if (data && data.thumb !== thumb) {
      data.thumb = thumb;
    }
    return thumb;
  }

  function positionSegThumb(container, skipGlide) {
    const data = segStateMap.get(container);
    if (!data) return;
    const thumb = ensureSegThumb(container);
    const activeBtn = container.querySelector('.is-active');

    if (!activeBtn || activeBtn.offsetWidth === 0 || activeBtn.offsetHeight === 0) {
      thumb.style.opacity = '0';
      return;
    }

    const left = activeBtn.offsetLeft;
    const top = activeBtn.offsetTop;
    const width = activeBtn.offsetWidth;
    const height = activeBtn.offsetHeight;

    const changed = data.lastLeft !== left || data.lastWidth !== width;
    data.lastLeft = left;
    data.lastTop = top;
    data.lastWidth = width;
    data.lastHeight = height;

    thumb.style.opacity = '1';
    thumb.style.width = `${width}px`;
    thumb.style.height = `${height}px`;
    thumb.style.transform = `translate3d(${left}px, ${top}px, 0)`;

    if (!skipGlide && changed && data.hasPositionedOnce && !container.classList.contains('is-dragging-seg')) {
      container.classList.add('is-gliding');
      clearTimeout(data.glideTimer);
      data.glideTimer = setTimeout(() => {
        container.classList.remove('is-gliding');
      }, 340);
    }
    data.hasPositionedOnce = true;
  }

  function enhanceSegmentedContainer(container) {
    if (!container || segStateMap.has(container)) return;

    container.classList.add('lg-seg-container');
    const thumb = document.createElement('span');
    thumb.className = 'lg-seg-thumb';
    thumb.setAttribute('aria-hidden', 'true');
    thumb.innerHTML = '<span class="lg-seg-caustic"></span>';
    if (!container.querySelector(':scope > .lg-seg-thumb')) {
      container.insertBefore(thumb, container.firstChild);
    }

    const state = {
      thumb: container.querySelector(':scope > .lg-seg-thumb') || thumb,
      lastLeft: -1,
      lastTop: -1,
      lastWidth: -1,
      lastHeight: -1,
      hasPositionedOnce: false,
      glideTimer: null,
      suppressClickUntil: 0
    };
    segStateMap.set(container, state);
    segContainers.push(container);

    // Observe active class changes or dynamic button rebuilds
    const mo = new MutationObserver(() => {
      ensureSegThumb(container);
      requestAnimationFrame(() => positionSegThumb(container, false));
    });
    mo.observe(container, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class']
    });

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => positionSegThumb(container, true));
      ro.observe(container);
    }

    // Direct press-and-drag-across gesture ("sliding is glass")
    let pointerActive = false;
    let isDraggingSeg = false;
    let startX = 0;
    let dragStartThumbX = 0;
    let dragThumbW = 0;
    let dragThumbH = 0;
    let dragThumbY = 0;
    let startTargetBtn = null;

    const findButtonAtX = (clientX) => {
      const btns = Array.from(container.querySelectorAll('button:not([hidden])'));
      let best = null;
      let bestDist = Infinity;
      btns.forEach((btn) => {
        const rect = btn.getBoundingClientRect();
        if (rect.width <= 0) return;
        const center = rect.left + rect.width * 0.5;
        const dist = Math.abs(clientX - center);
        if (clientX >= rect.left && clientX <= rect.right) {
          best = btn;
          bestDist = -1;
        } else if (dist < bestDist) {
          bestDist = dist;
          best = btn;
        }
      });
      return best;
    };

    container.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const activeBtn = container.querySelector('.is-active');
      if (!activeBtn || activeBtn.offsetWidth <= 0) return;
      pointerActive = true;
      isDraggingSeg = false;
      startX = e.clientX;
      startTargetBtn = e.target.closest('button');
      dragStartThumbX = activeBtn.offsetLeft;
      dragThumbY = activeBtn.offsetTop;
      dragThumbW = activeBtn.offsetWidth;
      dragThumbH = activeBtn.offsetHeight;
    });

    window.addEventListener('pointermove', (e) => {
      if (!pointerActive) return;
      const dx = e.clientX - startX;
      if (!isDraggingSeg && Math.abs(dx) > 6) {
        isDraggingSeg = true;
        container.classList.add('is-dragging-seg');
      }
      if (!isDraggingSeg) return;

      const pad = 3;
      const maxLeft = Math.max(pad, container.clientWidth - dragThumbW - pad);
      // Track directly toward hovered pointer relative to container
      const cRect = container.getBoundingClientRect();
      const pointerRelX = e.clientX - cRect.left - dragThumbW * 0.5;
      const clampedX = clamp(pointerRelX, pad, maxLeft);

      const hoverBtn = findButtonAtX(e.clientX);
      const liveW = hoverBtn ? (dragThumbW * 0.35 + hoverBtn.offsetWidth * 0.65) : dragThumbW;
      const clampedWithLiveW = clamp(e.clientX - cRect.left - liveW * 0.5, pad, Math.max(pad, container.clientWidth - liveW - pad));

      const liveThumb = ensureSegThumb(container);
      liveThumb.style.opacity = '1';
      liveThumb.style.width = `${Math.round(liveW)}px`;
      liveThumb.style.height = `${dragThumbH}px`;
      liveThumb.style.transform = `translate3d(${clampedWithLiveW.toFixed(1)}px, ${dragThumbY}px, 0) scale(1.06)`;
    }, { passive: true });

    const finishDrag = (e) => {
      if (!pointerActive) return;
      pointerActive = false;
      if (!isDraggingSeg) return;

      isDraggingSeg = false;
      container.classList.remove('is-dragging-seg');
      const targetBtn = findButtonAtX(e.clientX);
      if (targetBtn && !targetBtn.classList.contains('is-active')) {
        state.suppressClickUntil = performance.now() + 80;
        targetBtn.click();
      } else {
        positionSegThumb(container, false);
      }
    };

    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    container.addEventListener('click', (e) => {
      if (performance.now() < state.suppressClickUntil && e.isTrusted) {
        e.stopPropagation();
        e.preventDefault();
      }
    }, true);

    requestAnimationFrame(() => positionSegThumb(container, true));
  }

  function syncAllSegmented() {
    segContainers.forEach((c) => positionSegThumb(c, false));
  }

  // ---------------------------------------------------------------------------
  // 4. Split-Curtain Glass Lens Velocity & Live Specular Rim Tracking
  // ---------------------------------------------------------------------------
  function applySplitGlassVars(vx) {
    const divider = document.getElementById('split-divider');
    if (!divider) return;
    const absV = Math.abs(vx);
    const sx = 1 + Math.min(0.24, absV * 0.012);
    const sy = 1 - Math.min(0.10, absV * 0.005);
    const glint = clamp(50 + vx * 2.2, 16, 84);
    divider.style.setProperty('--lg-split-sx', sx.toFixed(3));
    divider.style.setProperty('--lg-split-sy', sy.toFixed(3));
    divider.style.setProperty('--lg-split-glint', `${glint.toFixed(1)}%`);
  }

  function stepSplitDecay() {
    splitVel *= 0.80;
    if (Math.abs(splitVel) < 0.12) {
      splitVel = 0;
      applySplitGlassVars(0);
      splitDecayRaf = null;
      return;
    }
    applySplitGlassVars(splitVel);
    splitDecayRaf = requestAnimationFrame(stepSplitDecay);
  }

  function onSplitVelocity(dx) {
    splitVel = clamp(dx || 0, -28, 28);
    applySplitGlassVars(splitVel);
    if (splitVel !== 0 && !splitDecayRaf) {
      splitDecayRaf = requestAnimationFrame(stepSplitDecay);
    }
  }

  function bindSpecularTracking() {
    let pendingEvent = null;
    let rafId = null;

    const flush = () => {
      rafId = null;
      const e = pendingEvent;
      if (!e || !e.target || !e.target.closest) return;
      const surface = e.target.closest(SPECULAR_SELECTORS);
      if (!surface) return;
      const rect = surface.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const mx = clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100);
      const my = clamp(((e.clientY - rect.top) / rect.height) * 100, 0, 100);
      surface.style.setProperty('--lg-mx', `${mx.toFixed(1)}%`);
      surface.style.setProperty('--lg-my', `${my.toFixed(1)}%`);
    };

    document.addEventListener('pointermove', (e) => {
      pendingEvent = e;
      if (!rafId) rafId = requestAnimationFrame(flush);
    }, { passive: true });
  }

  // ---------------------------------------------------------------------------
  // Public Init & API
  // ---------------------------------------------------------------------------
  function init() {
    if (initialized) {
      syncAllSliders();
      syncAllSegmented();
      return;
    }
    initialized = true;

    injectSvgOptics();

    document.querySelectorAll('input[type="range"]').forEach(enhanceSlider);
    SEG_SELECTORS.forEach((sel) => {
      document.querySelectorAll(sel).forEach(enhanceSegmentedContainer);
    });

    bindSpecularTracking();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        syncAllSegmented();
        syncAllSliders();
      });
    }
  }

  FilmLab.LiquidGlass = {
    init,
    updateSliderThumb,
    syncAllSliders,
    syncAllSegmented,
    onSplitVelocity
  };
})(window);
