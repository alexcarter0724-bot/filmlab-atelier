/**
 * FilmLab AI - Pro Color Science, Fujifilm Color Chrome, 6-Hue HSL & 3D LUT Engine
 * Pure offline JavaScript, zero external dependencies.
 */
(function (global) {
  'use strict';

  const FilmLab = (global.FilmLab = global.FilmLab || {});

  // ---------------------------------------------------------------------------
  // sRGB <-> Linear & CIE L*a*b* Conversion
  // ---------------------------------------------------------------------------
  const SRGB_TO_LIN_256 = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const v = i / 255;
    SRGB_TO_LIN_256[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function srgbToLinear(v) {
    if (v <= 0.04045) return v / 12.92;
    return Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function linearToSrgb(v) {
    if (v <= 0) return 0;
    if (v >= 1) return 1;
    return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  }

  const XN = 0.95047, YN = 1.00000, ZN = 1.08883;
  const LAB_EPSILON = 0.008856451679035631;
  const LAB_KAPPA_INV = 7.787037037037037;
  const LAB_OFFSET = 16 / 116;

  function labF(t) {
    return t > LAB_EPSILON ? Math.cbrt(t) : LAB_KAPPA_INV * t + LAB_OFFSET;
  }

  function labFInv(t) {
    const t3 = t * t * t;
    return t3 > LAB_EPSILON ? t3 : (t - LAB_OFFSET) / LAB_KAPPA_INV;
  }

  function rgbToLab(r, g, b, out) {
    const lr = srgbToLinear(r);
    const lg = srgbToLinear(g);
    const lb = srgbToLinear(b);

    const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / XN;
    const y = (0.2126729 * lr + 0.7151522 * lg + 0.0721750 * lb) / YN;
    const z = (0.0193339 * lr + 0.1191920 * lg + 0.9503041 * lb) / ZN;

    const fx = labF(x), fy = labF(y), fz = labF(z);
    out[0] = 116 * fy - 16;
    out[1] = 500 * (fx - fy);
    out[2] = 200 * (fy - fz);
    return out;
  }

  function rgbByteToLab(rByte, gByte, bByte, out) {
    const lr = SRGB_TO_LIN_256[rByte];
    const lg = SRGB_TO_LIN_256[gByte];
    const lb = SRGB_TO_LIN_256[bByte];

    const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / XN;
    const y = (0.2126729 * lr + 0.7151522 * lg + 0.0721750 * lb) / YN;
    const z = (0.0193339 * lr + 0.1191920 * lg + 0.9503041 * lb) / ZN;

    const fx = labF(x), fy = labF(y), fz = labF(z);
    out[0] = 116 * fy - 16;
    out[1] = 500 * (fx - fy);
    out[2] = 200 * (fy - fz);
    return out;
  }

  function labToRgb(L, a, b, out) {
    const fy = (L + 16) / 116;
    const fx = a / 500 + fy;
    const fz = fy - b / 200;

    const x = XN * labFInv(fx);
    const y = YN * labFInv(fy);
    const z = ZN * labFInv(fz);

    const lr =  3.2404542 * x - 1.5371385 * y - 0.4985314 * z;
    const lg = -0.9692660 * x + 1.8760108 * y + 0.0415560 * z;
    const lb =  0.0556434 * x - 0.2040259 * y + 1.0572252 * z;

    out[0] = linearToSrgb(lr);
    out[1] = linearToSrgb(lg);
    out[2] = linearToSrgb(lb);
    return out;
  }

  function clamp01(v) {
    if (v <= 0 || !Number.isFinite(v)) return 0;
    if (v >= 1) return 1;
    return v;
  }

  function clampRange(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  }

  function rgbToHex(r, g, b) {
    const toHex = (n) => Math.round(clampRange(n, 0, 255)).toString(16).padStart(2, '0').toUpperCase();
    return '#' + toHex(r) + toHex(g) + toHex(b);
  }

  function sampleLut256(lut, v) {
    const f = clamp01(v) * 255;
    const i0 = f | 0;
    const i1 = i0 < 255 ? i0 + 1 : 255;
    const t = f - i0;
    return lut[i0] + (lut[i1] - lut[i0]) * t;
  }

  // ---------------------------------------------------------------------------
  // RGB <-> HSL for Smooth 6-Hue Selective Color Grading
  // ---------------------------------------------------------------------------
  function rgbToHsl(r, g, b, out) {
    const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const min = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const l = (max + min) * 0.5;
    if (max === min) {
      out[0] = 0; out[1] = 0; out[2] = l;
      return out;
    }
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    out[0] = h * 60; // [0..360)
    out[1] = s;
    out[2] = l;
    return out;
  }

  function hue2rgb(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 0.5) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }

  function hslToRgb(hDeg, s, l, out) {
    const h = (((hDeg % 360) + 360) % 360) / 360;
    if (s <= 0.0001) {
      out[0] = l; out[1] = l; out[2] = l;
      return out;
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    out[0] = hue2rgb(p, q, h + 1 / 3);
    out[1] = hue2rgb(p, q, h);
    out[2] = hue2rgb(p, q, h - 1 / 3);
    return out;
  }

  // 6 Selective Hue Centers (degrees): Red, Orange/Skin, Yellow, Green, Cyan, Blue
  const HUE_CENTERS = [
    { key: 'red',    deg: 0,   width: 34 },
    { key: 'orange', deg: 28,  width: 28 },
    { key: 'yellow', deg: 58,  width: 32 },
    { key: 'green',  deg: 128, width: 46 },
    { key: 'cyan',   deg: 185, width: 38 },
    { key: 'blue',   deg: 232, width: 48 }
  ];

  // ---------------------------------------------------------------------------
  // Image Analysis: Histogram + 3-Zone Dominant Colors + 5-Step Palette + LAB Stats
  // ---------------------------------------------------------------------------
  function analyzeImageData(imageData) {
    const data = imageData.data;
    const totalPixels = imageData.width * imageData.height;
    const stride = totalPixels > 160000 ? Math.ceil(totalPixels / 160000) : 1;

    const histR = new Uint32Array(256);
    const histG = new Uint32Array(256);
    const histB = new Uint32Array(256);

    let count = 0;
    let sumL = 0, sumA = 0, sumB = 0;
    let sumL2 = 0, sumA2 = 0, sumB2 = 0;

    const BINS = 6;
    const BIN_COUNT = BINS * BINS * BINS;
    const zoneBins = [new Float32Array(BIN_COUNT), new Float32Array(BIN_COUNT), new Float32Array(BIN_COUNT)];
    const zoneSumR = [new Float32Array(BIN_COUNT), new Float32Array(BIN_COUNT), new Float32Array(BIN_COUNT)];
    const zoneSumG = [new Float32Array(BIN_COUNT), new Float32Array(BIN_COUNT), new Float32Array(BIN_COUNT)];
    const zoneSumB = [new Float32Array(BIN_COUNT), new Float32Array(BIN_COUNT), new Float32Array(BIN_COUNT)];
    const zoneBinCount = [new Uint32Array(BIN_COUNT), new Uint32Array(BIN_COUNT), new Uint32Array(BIN_COUNT)];

    const zoneLabA = [0, 0, 0], zoneLabB = [0, 0, 0], zoneLabL = [0, 0, 0], zoneCount = [0, 0, 0];
    const labTmp = new Float32Array(3);

    for (let p = 0; p < totalPixels; p += stride) {
      const idx = p * 4;
      if (data[idx + 3] < 128) continue;

      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      histR[r]++; histG[g]++; histB[b]++;

      rgbByteToLab(r, g, b, labTmp);
      const L = labTmp[0], A = labTmp[1], B = labTmp[2];

      sumL += L; sumA += A; sumB += B;
      sumL2 += L * L; sumA2 += A * A; sumB2 += B * B;
      count++;

      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const zone = luma <= 85 ? 0 : luma <= 170 ? 1 : 2;
      zoneLabL[zone] += L; zoneLabA[zone] += A; zoneLabB[zone] += B; zoneCount[zone]++;

      const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
      const chromaWeight = 1.0 + ((maxC - minC) / 255) * 1.35;

      const br = Math.min(BINS - 1, (r * BINS) >> 8);
      const bg = Math.min(BINS - 1, (g * BINS) >> 8);
      const bb = Math.min(BINS - 1, (b * BINS) >> 8);
      const binIdx = br * BINS * BINS + bg * BINS + bb;

      zoneBins[zone][binIdx] += chromaWeight;
      zoneSumR[zone][binIdx] += r;
      zoneSumG[zone][binIdx] += g;
      zoneSumB[zone][binIdx] += b;
      zoneBinCount[zone][binIdx]++;
    }

    if (count === 0) count = 1;

    const meanL = sumL / count, meanA = sumA / count, meanB = sumB / count;
    const stdL = Math.sqrt(Math.max(1e-4, sumL2 / count - meanL * meanL));
    const stdA = Math.sqrt(Math.max(1e-4, sumA2 / count - meanA * meanA));
    const stdB = Math.sqrt(Math.max(1e-4, sumB2 / count - meanB * meanB));

    const defaultFallbacks = [
      { r: 28, g: 34, b: 40 },
      { r: 120, g: 118, b: 112 },
      { r: 228, g: 220, b: 205 }
    ];

    const swatches = [0, 1, 2].map((z) => {
      let bestBin = -1, bestScore = -1;
      const bins = zoneBins[z];
      for (let i = 0; i < BIN_COUNT; i++) {
        if (bins[i] > bestScore && zoneBinCount[z][i] > 0) {
          bestScore = bins[i];
          bestBin = i;
        }
      }
      let r, g, b;
      if (bestBin >= 0) {
        const c = zoneBinCount[z][bestBin];
        r = zoneSumR[z][bestBin] / c;
        g = zoneSumG[z][bestBin] / c;
        b = zoneSumB[z][bestBin] / c;
      } else {
        r = defaultFallbacks[z].r; g = defaultFallbacks[z].g; b = defaultFallbacks[z].b;
      }
      const zc = zoneCount[z] || 1;
      return {
        r: Math.round(r), g: Math.round(g), b: Math.round(b),
        hex: rgbToHex(r, g, b),
        meanL: zoneCount[z] ? zoneLabL[z] / zc : meanL,
        meanA: zoneCount[z] ? zoneLabA[z] / zc : meanA,
        meanB: zoneCount[z] ? zoneLabB[z] / zc : meanB,
        ratio: zoneCount[z] / count
      };
    });

    return {
      histogram: { r: histR, g: histG, b: histB },
      lab: { meanL, meanA, meanB, stdL, stdA, stdB },
      zones: { shadows: swatches[0], midtones: swatches[1], highlights: swatches[2] },
      sampleCount: count
    };
  }

  function computeFastHistogram(imageData) {
    const data = imageData.data;
    const totalPixels = imageData.width * imageData.height;
    const stride = totalPixels > 90000 ? Math.ceil(totalPixels / 90000) : 1;
    const histR = new Uint32Array(256), histG = new Uint32Array(256), histB = new Uint32Array(256);
    for (let p = 0; p < totalPixels; p += stride) {
      const idx = p * 4;
      histR[data[idx]]++; histG[data[idx + 1]]++; histB[data[idx + 2]]++;
    }
    return { r: histR, g: histG, b: histB };
  }

  // ---------------------------------------------------------------------------
  // Skin-Tone Detection (YCbCr + Luminance + Saturation Smooth Mask)
  // ---------------------------------------------------------------------------
  function computeSkinMask(r, g, b) {
    const y  =  0.299 * r + 0.587 * g + 0.114 * b;
    const cb = -0.168736 * r - 0.331264 * g + 0.5 * b + 0.5;
    const cr =  0.5 * r - 0.418688 * g - 0.081312 * b + 0.5;

    const dCb = (cb - 0.420) / 0.072;
    const dCr = (cr - 0.595) / 0.068;
    const chromaProb = Math.exp(-0.5 * (dCb * dCb + dCr * dCr));

    const rgWarmth = smoothstep(-0.02, 0.06, r - g) * smoothstep(0.01, 0.10, r - b);
    const lumaWindow = smoothstep(0.10, 0.24, y) * (1.0 - smoothstep(0.86, 0.97, y));

    const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const sat = maxC > 1e-4 ? (maxC - minC) / maxC : 0;
    const satWindow = smoothstep(0.08, 0.22, sat) * (1.0 - smoothstep(0.75, 0.92, sat));

    return clamp01(chromaProb * (0.35 + 0.65 * rgWarmth) * lumaWindow * satWindow);
  }

  // ---------------------------------------------------------------------------
  // Core Single-Reference Grading Transform
  // ---------------------------------------------------------------------------
  const _inLab = new Float32Array(3);
  const _rgbOut = new Float32Array(3);
  const _hslTmp = new Float32Array(3);
  const _outA = new Float32Array(3);
  const _outB = new Float32Array(3);

  function transformPixelSingle(r, g, b, srcStats, refStats, params, profile, out) {
    const strength = clamp01(params.strength);
    const exposureEV = Number.isFinite(params.exposure) ? clampRange(params.exposure, -1.5, 1.5) : 0;
    const contrastAdj = Number.isFinite(params.contrastAdjust) ? clampRange(params.contrastAdjust, -40, 40) / 100 : 0;
    const satAdj = Number.isFinite(params.saturationAdjust) ? clampRange(params.saturationAdjust, -50, 50) / 100 : 0;
    const tempShift = Number.isFinite(params.tempShift) ? clampRange(params.tempShift, -30, 30) : 0;
    const tintShift = Number.isFinite(params.tintShift) ? clampRange(params.tintShift, -30, 30) : 0;

    // Zone Locks from Reference Still (Selective Transfer)
    const locks = params.zoneLocks || { shadows: true, midtones: true, highlights: true, contrast: true };
    const lockSh = locks.shadows !== false ? 1 : 0;
    const lockMid = locks.midtones !== false ? 1 : 0;
    const lockHi = locks.highlights !== false ? 1 : 0;
    const lockCon = locks.contrast !== false ? 1 : 0;

    // Fujifilm Color Chrome & Chrome Blue
    const chromeDepth = clamp01(params.chromeDepth || 0);
    const chromeBlue = clamp01(params.chromeBlue || 0);

    // Split-Toning Color Wheels
    const splitShA = Number.isFinite(params.splitShadowA) ? params.splitShadowA : 0;
    const splitShB = Number.isFinite(params.splitShadowB) ? params.splitShadowB : 0;
    const splitHiA = Number.isFinite(params.splitHighA) ? params.splitHighA : 0;
    const splitHiB = Number.isFinite(params.splitHighB) ? params.splitHighB : 0;

    let inR = r, inG = g, inB = b;
    if (Math.abs(exposureEV) > 0.005) {
      const evGain = Math.pow(2, exposureEV * 0.78);
      inR = linearToSrgb(clamp01(srgbToLinear(r) * evGain));
      inG = linearToSrgb(clamp01(srgbToLinear(g) * evGain));
      inB = linearToSrgb(clamp01(srgbToLinear(b) * evGain));
    }

    const isV2 = params.mode === 'v2';

    rgbToLab(inR, inG, inB, _inLab);
    const sL = _inLab[0], sA = _inLab[1], sB = _inLab[2];
    const sLab = srcStats.lab;
    const rLab = refStats.lab;

    const normL = clamp01(sL / 100);
    const shadowW = Math.pow(1.0 - normL, 1.85);
    const highW   = Math.pow(normL, 1.85);
    const midW    = Math.max(0, 1.0 - shadowW - highW);

    let gL, gA, gB;
    const isMono = Boolean(profile && profile.monochrome);

    if (isMono) {
      const m = profile.monochrome;
      const linR = srgbToLinear(inR), linG = srgbToLinear(inG), linB = srgbToLinear(inB);
      const rawL = linearToSrgb(clamp01(linR * m.r + linG * m.g + linB * m.b)) * 100;

      const rawScaleL = rLab.stdL / Math.max(sLab.stdL, 4.0);
      const scaleL = lockCon ? (isV2 ? clampRange(rawScaleL, 0.85, 1.38) : clampRange(rawScaleL, 0.55, 1.95)) : 1.0;
      gL = (rawL - sLab.meanL) * scaleL + (lockCon ? rLab.meanL : sLab.meanL);

      if (profile.lumaShift) gL += profile.lumaShift * (isV2 ? 1.0 : 0.6);

      const totalContrast = (profile.contrast || 0) + contrastAdj * 1.15;
      if (Math.abs(totalContrast) > 0.001) {
        const c = (gL - 50) / 50;
        gL += c * (1 - c * c) * totalContrast * (isV2 ? 10.5 : 14.5);
      }

      const midBell = Math.sin(clamp01(gL / 100) * Math.PI);
      gA = ((m.tintA || 0) + tintShift * 0.18) * midBell + splitShA * shadowW * 0.65 + splitHiA * highW * 0.65;
      gB = ((m.tintB || 0) + tempShift * 0.24) * midBell + splitShB * shadowW * 0.65 + splitHiB * highW * 0.65;

      if (isV2 && params.skinProtect > 0.001) {
        const skinMask = computeSkinMask(inR, inG, inB);
        if (skinMask > 0.001) gL += skinMask * clamp01(params.skinProtect) * 5.2;
      }
    } else {
      const rawScaleL = rLab.stdL / Math.max(sLab.stdL, 3.0);
      const rawScaleA = rLab.stdA / Math.max(sLab.stdA, 2.5);
      const rawScaleB = rLab.stdB / Math.max(sLab.stdB, 2.5);

      const scaleL = lockCon ? (isV2 ? clampRange(rawScaleL, 0.76, 1.28) : clampRange(rawScaleL, 0.45, 2.15)) : 1.0;
      const scaleA = isV2 ? clampRange(rawScaleA, 0.58, 1.44) : clampRange(rawScaleA, 0.35, 2.45);
      const scaleB = isV2 ? clampRange(rawScaleB, 0.58, 1.44) : clampRange(rawScaleB, 0.35, 2.45);

      const targetMeanL = lockCon ? (isV2 ? (sLab.meanL * 0.38 + rLab.meanL * 0.62) : rLab.meanL) : sLab.meanL;
      const midTransferScale = lockMid ? 1.0 : 0.0;
      const targetMeanA = sLab.meanA + (rLab.meanA - sLab.meanA) * (isV2 ? 0.78 : 1.0) * midTransferScale;
      const targetMeanB = sLab.meanB + (rLab.meanB - sLab.meanB) * (isV2 ? 0.78 : 1.0) * midTransferScale;

      gL = (sL - sLab.meanL) * scaleL + targetMeanL;
      gA = (sA - sLab.meanA) * (1 + (scaleA - 1) * midTransferScale) + targetMeanA;
      gB = (sB - sLab.meanB) * (1 + (scaleB - 1) * midTransferScale) + targetMeanB;

      // Selective Shadow / Highlight Reference Pull
      const refShDeltaA = refStats.zones.shadows.meanA - rLab.meanA;
      const refShDeltaB = refStats.zones.shadows.meanB - rLab.meanB;
      const refHiDeltaA = refStats.zones.highlights.meanA - rLab.meanA;
      const refHiDeltaB = refStats.zones.highlights.meanB - rLab.meanB;

      const splitGain = isV2 ? 0.48 : 0.78;
      gA += (refShDeltaA * shadowW * lockSh + refHiDeltaA * highW * lockHi) * splitGain;
      gB += (refShDeltaB * shadowW * lockSh + refHiDeltaB * highW * lockHi) * splitGain;

      if (profile) {
        if (profile.lumaShift && lockCon) {
          const midBell = Math.sin(clamp01(gL / 100) * Math.PI);
          gL += profile.lumaShift * (0.45 + 0.55 * midBell) * (isV2 ? 1.0 : 0.75);
        }
        if (profile.shadowTint && lockSh) {
          const stGain = isV2 ? 1.0 : 1.25;
          gA += profile.shadowTint[0] * shadowW * stGain;
          gB += profile.shadowTint[1] * shadowW * stGain;
        }
        if (profile.highlightTint && lockHi) {
          const htGain = isV2 ? 1.0 : 1.25;
          gA += profile.highlightTint[0] * highW * htGain;
          gB += profile.highlightTint[1] * highW * htGain;
        }
      }

      // User interactive 2D Split-Toning Color Wheels
      if (Math.abs(splitShA) + Math.abs(splitShB) + Math.abs(splitHiA) + Math.abs(splitHiB) > 0.01) {
        gA += splitShA * shadowW + splitHiA * highW;
        gB += splitShB * shadowW + splitHiB * highW;
      }

      const baseContrast = lockCon && profile && profile.contrast ? profile.contrast : 0;
      const totalContrast = baseContrast + contrastAdj * 1.15;
      if (Math.abs(totalContrast) > 0.001) {
        const c = (gL - 50) / 50;
        gL += c * (1 - c * c) * totalContrast * (isV2 ? 8.2 : 11.5);
      }

      const baseSat = (lockMid && profile && profile.satScale)
        ? (isV2 ? profile.satScale : 1 + (profile.satScale - 1) * 1.25)
        : 1;
      const totalSat = Math.max(0, baseSat * (1 + satAdj));
      if (Math.abs(totalSat - 1) > 0.001) {
        gA *= totalSat;
        gB *= totalSat;
      }

      // Fujifilm Color Chrome Effect: deepens dense saturated colors for rich film density
      if (chromeDepth > 0.01) {
        const chroma = Math.hypot(gA, gB);
        const denseW = smoothstep(22, 68, chroma);
        gL -= denseW * chromeDepth * 8.5;
        gA *= 1.0 - denseW * chromeDepth * 0.08;
        gB *= 1.0 - denseW * chromeDepth * 0.08;
      }

      // Fujifilm Color Chrome Blue: deepens skies & oceans without turning cyan
      if (chromeBlue > 0.01 && gB < -8) {
        const blueW = smoothstep(-8, -42, gB) * (1.0 - smoothstep(10, 35, Math.abs(gA)));
        gL -= blueW * chromeBlue * 9.0;
        gB -= blueW * chromeBlue * 5.5;
      }

      if (tempShift !== 0) { gB += tempShift * 0.62; gA += tempShift * 0.08; }
      if (tintShift !== 0) { gA += tintShift * 0.58; }

      // V2 Skin-Tone Protection
      if (isV2 && params.skinProtect > 0.001) {
        const skinMask = computeSkinMask(inR, inG, inB);
        if (skinMask > 0.001) {
          const protectFactor = skinMask * clamp01(params.skinProtect);
          const chromaKeep = protectFactor * 0.84;
          const lumaKeep = protectFactor * 0.44;
          gA = gA * (1 - chromaKeep) + sA * chromaKeep;
          gB = gB * (1 - chromaKeep) + sB * chromaKeep;
          gL = gL * (1 - lumaKeep) + sL * lumaKeep;
        }
      }
    }

    gL = clampRange(gL, 0, 100);
    labToRgb(gL, gA, gB, _rgbOut);

    let outR = _rgbOut[0], outG = _rgbOut[1], outB = _rgbOut[2];

    // 6-Hue Selective HSL Matrix (Red, Orange, Yellow, Green, Cyan, Blue)
    const hslMap = params.hsl;
    if (!isMono && hslMap && params.hasHslEdits) {
      rgbToHsl(outR, outG, outB, _hslTmp);
      const h = _hslTmp[0], s = _hslTmp[1], l = _hslTmp[2];
      if (s > 0.03) {
        let dH = 0, dS = 0, dL = 0;
        for (let i = 0; i < HUE_CENTERS.length; i++) {
          const hc = HUE_CENTERS[i];
          const adj = hslMap[hc.key];
          if (!adj || (adj.h === 0 && adj.s === 0 && adj.l === 0)) continue;
          let diff = Math.abs(h - hc.deg);
          if (diff > 180) diff = 360 - diff;
          if (diff < hc.width) {
            const w = 0.5 + 0.5 * Math.cos((diff / hc.width) * Math.PI);
            dH += adj.h * w;
            dS += (adj.s / 100) * w;
            dL += (adj.l / 100) * w;
          }
        }
        if (dH !== 0 || dS !== 0 || dL !== 0) {
          const satGate = smoothstep(0.03, 0.16, s);
          const nh = h + dH * satGate;
          const ns = clamp01(s * (1 + dS * 0.65 * satGate));
          const nl = clamp01(l + dL * 0.22 * satGate * (1 - Math.abs(l - 0.5)));
          hslToRgb(nh, ns, nl, _rgbOut);
          outR = _rgbOut[0]; outG = _rgbOut[1]; outB = _rgbOut[2];
        }
      }
    }

    // CineStill 800T Tungsten Halation
    if (profile && profile.halation > 0) {
      const lumPre = 0.2126 * outR + 0.7152 * outG + 0.0722 * outB;
      if (lumPre > 0.68) {
        const halo = smoothstep(0.68, 0.96, lumPre) * profile.halation * (isV2 ? 1.0 : 1.2);
        outR = clamp01(outR + halo * 0.14);
        outG = clamp01(outG + halo * 0.025);
        outB = clamp01(outB - halo * 0.05);
      }
    }

    // V2 Shadow Lift
    if (isV2 && params.shadowLift > 0.01) {
      const lift = clampRange(params.shadowLift, 0, 30) / 255.0;
      outR = outR + lift * Math.pow(1.0 - outR, 2.35);
      outG = outG + lift * Math.pow(1.0 - outG, 2.35);
      outB = outB + lift * Math.pow(1.0 - outB, 2.35);
    }

    // V2 Highlight Roll-off
    if (isV2 && params.highlightRolloff > 0.001) {
      const roll = clamp01(params.highlightRolloff);
      const knee = 0.66;
      const rollChannel = (c) => {
        if (c <= knee) return c;
        const d = (c - knee) / (1.0 - knee);
        const compressed = knee + (1.0 - knee) * (d / (1.0 + 0.55 * roll * d));
        return c * (1.0 - roll) + compressed * roll;
      };
      outR = rollChannel(outR); outG = rollChannel(outG); outB = rollChannel(outB);

      const lum = 0.2126 * outR + 0.7152 * outG + 0.0722 * outB;
      if (lum > 0.72) {
        const desat = smoothstep(0.72, 0.98, lum) * 0.36 * roll;
        outR = outR * (1 - desat) + lum * desat;
        outG = outG * (1 - desat) + lum * desat;
        outB = outB * (1 - desat) + lum * desat;
      }
    }

    // Interactive 4-Channel Spline Curves (Master RGB + R/G/B)
    const curves = params.curveLUTs;
    if (curves && !params.curveIdentity) {
      outR = sampleLut256(curves.r, sampleLut256(curves.master, outR));
      outG = sampleLut256(curves.g, sampleLut256(curves.master, outG));
      outB = sampleLut256(curves.b, sampleLut256(curves.master, outB));
    }

    // Blend with exposure-adjusted Original according to Filter Strength
    if (isMono) {
      const monoMix = clamp01(strength * 1.35);
      const origL = 0.2126 * inR + 0.7152 * inG + 0.0722 * inB;
      const baseR = inR * (1.0 - monoMix) + origL * monoMix;
      const baseG = inG * (1.0 - monoMix) + origL * monoMix;
      const baseB = inB * (1.0 - monoMix) + origL * monoMix;
      out[0] = clamp01(baseR * (1.0 - strength) + outR * strength);
      out[1] = clamp01(baseG * (1.0 - strength) + outG * strength);
      out[2] = clamp01(baseB * (1.0 - strength) + outB * strength);
    } else {
      out[0] = clamp01(inR * (1.0 - strength) + outR * strength);
      out[1] = clamp01(inG * (1.0 - strength) + outG * strength);
      out[2] = clamp01(inB * (1.0 - strength) + outB * strength);
    }
    return out;
  }

  function transformPixel(r, g, b, srcStats, refStats, params, out) {
    const mix = params.blendRefStats ? clamp01(params.blendMix || 0) : 0;
    if (mix <= 0.001) {
      return transformPixelSingle(r, g, b, srcStats, refStats, params, params.presetProfile || null, out);
    }
    if (mix >= 0.999) {
      return transformPixelSingle(r, g, b, srcStats, params.blendRefStats, params, params.blendPresetProfile || null, out);
    }
    transformPixelSingle(r, g, b, srcStats, refStats, params, params.presetProfile || null, _outA);
    transformPixelSingle(r, g, b, srcStats, params.blendRefStats, params, params.blendPresetProfile || null, _outB);
    out[0] = clamp01(_outA[0] * (1 - mix) + _outB[0] * mix);
    out[1] = clamp01(_outA[1] * (1 - mix) + _outB[1] * mix);
    out[2] = clamp01(_outA[2] * (1 - mix) + _outB[2] * mix);
    return out;
  }

  function probePixel(rByte, gByte, bByte, srcStats, refStats, params) {
    const r = rByte / 255, g = gByte / 255, b = bByte / 255;
    const out = new Float32Array(3);
    const lab = new Float32Array(3);
    transformPixel(r, g, b, srcStats, refStats, params, out);
    const or = Math.round(out[0] * 255), og = Math.round(out[1] * 255), ob = Math.round(out[2] * 255);
    rgbByteToLab(or, og, ob, lab);
    return {
      inHex: rgbToHex(rByte, gByte, bByte),
      outHex: rgbToHex(or, og, ob),
      outRGB: [or, og, ob],
      outLab: [lab[0], lab[1], lab[2]],
      skinWeight: computeSkinMask(r, g, b)
    };
  }

  function evaluateToneCurve(srcStats, refStats, params) {
    const N = 65;
    const pts = new Float32Array(N);
    const tmp = new Float32Array(3);
    for (let i = 0; i < N; i++) {
      const v = i / (N - 1);
      transformPixel(v, v, v, srcStats, refStats, params, tmp);
      pts[i] = 0.2126 * tmp[0] + 0.7152 * tmp[1] + 0.0722 * tmp[2];
    }
    return pts;
  }

  // ---------------------------------------------------------------------------
  // Optical Post-Processing & Clipping Zebra Overlay
  // ---------------------------------------------------------------------------
  let _bloomBufLen = 0;
  let _bloomBufR = null, _bloomBufG = null, _bloomBufB = null;
  let _bloomTmpR = null, _bloomTmpG = null, _bloomTmpB = null;

  function ensureBloomBuffers(n) {
    if (n > _bloomBufLen) {
      _bloomBufLen = n;
      _bloomBufR = new Float32Array(n);
      _bloomBufG = new Float32Array(n);
      _bloomBufB = new Float32Array(n);
      _bloomTmpR = new Float32Array(n);
      _bloomTmpG = new Float32Array(n);
      _bloomTmpB = new Float32Array(n);
    }
    _bloomBufR.fill(0, 0, n);
    _bloomBufG.fill(0, 0, n);
    _bloomBufB.fill(0, 0, n);
  }

  function applyHighlightBloom(imageData, amount, warmHalation) {
    if (amount <= 0.005) return;
    const w = imageData.width, h = imageData.height, data = imageData.data;
    const sw = Math.max(16, (w / 4) | 0), sh = Math.max(16, (h / 4) | 0);
    const nPix = sw * sh;
    ensureBloomBuffers(nPix);
    const bufR = _bloomBufR, bufG = _bloomBufG, bufB = _bloomBufB;
    const tmpR = _bloomTmpR, tmpG = _bloomTmpG, tmpB = _bloomTmpB;

    const threshold = 168;
    const invRange = 1 / (255 - threshold);
    for (let y = 0; y < sh; y++) {
      const sy = Math.min(h - 1, y * 4);
      const rowOff = y * sw;
      for (let x = 0; x < sw; x++) {
        const sx = Math.min(w - 1, x * 4);
        const p = (sy * w + sx) * 4;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        if (lum > threshold) {
          const k = (lum - threshold) * invRange;
          const kk = k * k;
          const idx = rowOff + x;
          bufR[idx] = r * kk; bufG[idx] = g * kk; bufB[idx] = b * kk;
        }
      }
    }

    // O(W*H) sliding-window separable box blur (2 passes)
    const radius = Math.max(2, Math.round(Math.min(sw, sh) * 0.032));
    const initEndX = Math.min(sw - 1, radius);
    const initEndY = Math.min(sh - 1, radius);

    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < sh; y++) {
        const row = y * sw;
        let sr = 0, sg = 0, sb = 0;
        let cnt = initEndX + 1;
        for (let xi = 0; xi <= initEndX; xi++) {
          const j = row + xi;
          sr += bufR[j]; sg += bufG[j]; sb += bufB[j];
        }
        for (let x = 0; x < sw; x++) {
          const inv = 1 / cnt;
          tmpR[row + x] = sr * inv;
          tmpG[row + x] = sg * inv;
          tmpB[row + x] = sb * inv;
          const addX = x + 1 + radius;
          if (addX < sw) {
            const jAdd = row + addX;
            sr += bufR[jAdd]; sg += bufG[jAdd]; sb += bufB[jAdd];
            cnt++;
          }
          const remX = x - radius;
          if (remX >= 0) {
            const jRem = row + remX;
            sr -= bufR[jRem]; sg -= bufG[jRem]; sb -= bufB[jRem];
            cnt--;
          }
        }
      }

      for (let x = 0; x < sw; x++) {
        let sr = 0, sg = 0, sb = 0;
        let cnt = initEndY + 1;
        for (let yi = 0; yi <= initEndY; yi++) {
          const j = yi * sw + x;
          sr += tmpR[j]; sg += tmpG[j]; sb += tmpB[j];
        }
        for (let y = 0; y < sh; y++) {
          const inv = 1 / cnt;
          const dstIdx = y * sw + x;
          bufR[dstIdx] = sr * inv;
          bufG[dstIdx] = sg * inv;
          bufB[dstIdx] = sb * inv;
          const addY = y + 1 + radius;
          if (addY < sh) {
            const jAdd = addY * sw + x;
            sr += tmpR[jAdd]; sg += tmpG[jAdd]; sb += tmpB[jAdd];
            cnt++;
          }
          const remY = y - radius;
          if (remY >= 0) {
            const jRem = remY * sw + x;
            sr -= tmpR[jRem]; sg -= tmpG[jRem]; sb -= tmpB[jRem];
            cnt--;
          }
        }
      }
    }

    const gain = amount * 0.72;
    const rBoost = warmHalation ? 1.28 : 1.04;
    const gBoost = warmHalation ? 0.88 : 1.00;
    const bBoost = warmHalation ? 0.74 : 0.98;

    for (let y = 0; y < h; y++) {
      const fy = (y / h) * (sh - 1), y0 = fy | 0, y1 = Math.min(sh - 1, y0 + 1), dy = fy - y0;
      for (let x = 0; x < w; x++) {
        const fx = (x / w) * (sw - 1), x0 = fx | 0, x1 = Math.min(sw - 1, x0 + 1), dx = fx - x0;
        const i00 = y0 * sw + x0, i10 = y0 * sw + x1, i01 = y1 * sw + x0, i11 = y1 * sw + x1;
        const br = ((bufR[i00] + (bufR[i10] - bufR[i00]) * dx) * (1 - dy) + (bufR[i01] + (bufR[i11] - bufR[i01]) * dx) * dy) * gain * rBoost;
        const bg = ((bufG[i00] + (bufG[i10] - bufG[i00]) * dx) * (1 - dy) + (bufG[i01] + (bufG[i11] - bufG[i01]) * dx) * dy) * gain * gBoost;
        const bb = ((bufB[i00] + (bufB[i10] - bufB[i00]) * dx) * (1 - dy) + (bufB[i01] + (bufB[i11] - bufB[i01]) * dx) * dy) * gain * bBoost;
        if (br + bg + bb > 0.5) {
          const p = (y * w + x) * 4;
          const or = data[p], og = data[p + 1], ob = data[p + 2];
          const nr = or + br * (1 - or / 280);
          const ng = og + bg * (1 - og / 280);
          const nb = ob + bb * (1 - ob / 280);
          data[p]     = nr > 255 ? 255 : (nr + 0.5) | 0;
          data[p + 1] = ng > 255 ? 255 : (ng + 0.5) | 0;
          data[p + 2] = nb > 255 ? 255 : (nb + 0.5) | 0;
        }
      }
    }
  }

  function applyChromaticAberration(imageData, amount) {
    if (amount <= 0.01) return;
    const w = imageData.width, h = imageData.height, data = imageData.data;
    const copy = new Uint8ClampedArray(data);
    const maxShift = Math.max(1.2, Math.min(w, h) * 0.0075 * amount);
    const cx = w * 0.5, cy = h * 0.5, invRx = 1 / cx, invRy = 1 / cy;

    for (let y = 0; y < h; y++) {
      const dy = (y - cy) * invRy;
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) * invRx;
        const dist2 = dx * dx + dy * dy;
        if (dist2 < 0.08) continue;
        const shift = maxShift * (dist2 - 0.08);
        const rx = Math.max(0, Math.min(w - 1, Math.round(x + dx * shift)));
        const ry = Math.max(0, Math.min(h - 1, Math.round(y + dy * shift * 0.6)));
        const bx = Math.max(0, Math.min(w - 1, Math.round(x - dx * shift)));
        const by = Math.max(0, Math.min(h - 1, Math.round(y - dy * shift * 0.6)));
        const p = (y * w + x) * 4;
        data[p] = copy[(ry * w + rx) * 4];
        data[p + 2] = copy[(by * w + bx) * 4 + 2];
      }
    }
  }

  function applyAnalogLightLeak(imageData, amount) {
    if (amount <= 0.01) return;
    const w = imageData.width, h = imageData.height, data = imageData.data;
    const invW = 1 / w, invH = 1 / h;

    for (let y = 0; y < h; y++) {
      const ny = y * invH;
      for (let x = 0; x < w; x++) {
        const nx = x * invW;
        const d1 = Math.hypot((nx - 0.02) * 2.1, (ny - 0.42) * 0.88);
        const leak1 = Math.max(0, 1 - d1 * 1.45);
        const l1 = leak1 * leak1 * amount;

        const d2 = Math.hypot((nx - 0.96) * 2.4, (ny - 0.14) * 1.3);
        const leak2 = Math.max(0, 1 - d2 * 1.65);
        const l2 = leak2 * leak2 * amount * 0.72;

        if (l1 + l2 > 0.002) {
          const addR = l1 * 238 + l2 * 255, addG = l1 * 96 + l2 * 142, addB = l1 * 38 + l2 * 64;
          const p = (y * w + x) * 4;
          const r = data[p], g = data[p + 1], b = data[p + 2];
          const nr = r + addR * (1 - r / 265), ng = g + addG * (1 - g / 265), nb = b + addB * (1 - b / 265);
          data[p] = nr > 255 ? 255 : (nr + 0.5) | 0;
          data[p + 1] = ng > 255 ? 255 : (ng + 0.5) | 0;
          data[p + 2] = nb > 255 ? 255 : (nb + 0.5) | 0;
        }
      }
    }
  }

  function applyClippingZebra(imageData) {
    const w = imageData.width, h = imageData.height, d = imageData.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (((x + y) & 7) > 3) continue;
        const p = (y * w + x) * 4;
        const r = d[p], g = d[p + 1], b = d[p + 2];
        if (r >= 250 && g >= 250 && b >= 250) {
          // Highlight clipping warning: crisp crimson stripes
          d[p] = 225; d[p + 1] = 35; d[p + 2] = 55;
        } else if (r <= 5 && g <= 5 && b <= 5) {
          // Black crush warning: crisp cobalt stripes
          d[p] = 38; d[p + 1] = 110; d[p + 2] = 242;
        }
      }
    }
  }

  function drawCinemaOverlays(ctx, w, h, params) {
    if (params.anamorphic) {
      const targetH = w / 2.39;
      if (targetH < h) {
        const barH = Math.round((h - targetH) * 0.5);
        ctx.fillStyle = '#090B0E';
        ctx.fillRect(0, 0, w, barH);
        ctx.fillRect(0, h - barH, w, barH);
      }
    }
    if (params.dateStamp) {
      const now = new Date();
      const dateStr = `'${String(now.getFullYear()).slice(-2)} ${String(now.getMonth() + 1).padStart(2, '0')} ${String(now.getDate()).padStart(2, '0')}`;
      const fontSize = Math.max(13, Math.round(w * 0.024));
      const padX = Math.round(w * 0.042);
      const barOffset = params.anamorphic ? Math.max(0, Math.round((h - w / 2.39) * 0.5)) : 0;
      const padY = barOffset + Math.round(h * 0.048);

      ctx.save();
      ctx.font = `700 ${fontSize}px "SF Mono", "Courier New", monospace`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.shadowColor = 'rgba(255, 72, 18, 0.85)';
      ctx.shadowBlur = Math.max(5, Math.round(fontSize * 0.45));
      ctx.fillStyle = 'rgba(255, 136, 46, 0.92)';
      ctx.fillText(dateStr, w - padX, h - padY);
      ctx.shadowBlur = 2;
      ctx.fillStyle = 'rgba(255, 206, 128, 0.88)';
      ctx.fillText(dateStr, w - padX, h - padY);
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Fast Preview Acceleration via Cached Internal 17x17x17 3D LUT + Optics
  // ---------------------------------------------------------------------------
  const PREVIEW_LUT_SIZE = 17;
  const previewLutData = new Float32Array(PREVIEW_LUT_SIZE * PREVIEW_LUT_SIZE * PREVIEW_LUT_SIZE * 3);
  const GRAIN_WEIGHT_LUT_256 = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    GRAIN_WEIGHT_LUT_256[i] = 0.28 + 0.72 * Math.sin(Math.min(1, (i / 255) * 1.08) * Math.PI);
  }

  const _objIdMap = new WeakMap();
  let _nextObjId = 1;
  function getObjId(obj) {
    if (!obj || typeof obj !== 'object') return 0;
    let id = _objIdMap.get(obj);
    if (!id) {
      id = _nextObjId++;
      _objIdMap.set(obj, id);
    }
    return id;
  }

  function hashLut256(lut) {
    let h = 2166136261;
    for (let i = 0; i < 256; i += 2) {
      h ^= (lut[i] * 10000) | 0;
      h = Math.imul(h, 16777619);
    }
    h ^= (lut[255] * 10000) | 0;
    return h >>> 0;
  }

  function computeLutSignature(srcStats, refStats, params) {
    const locks = params.zoneLocks || {};
    let hslSig = '';
    if (params.hasHslEdits && params.hsl) {
      const h = params.hsl;
      hslSig = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue']
        .map((k) => (h[k] ? `${h[k].h},${h[k].s},${h[k].l}` : '0'))
        .join(';');
    }
    let curveSig = 'id';
    if (params.curveLUTs && !params.curveIdentity) {
      const c = params.curveLUTs;
      curveSig = `${hashLut256(c.master)}-${hashLut256(c.r)}-${hashLut256(c.g)}-${hashLut256(c.b)}`;
    }
    return [
      getObjId(srcStats),
      getObjId(refStats),
      getObjId(params.presetProfile),
      getObjId(params.blendRefStats),
      getObjId(params.blendPresetProfile),
      params.mode,
      params.strength,
      params.exposure,
      params.contrastAdjust,
      params.saturationAdjust,
      params.tempShift,
      params.tintShift,
      params.skinProtect,
      params.shadowLift,
      params.highlightRolloff,
      params.chromeDepth || 0,
      params.chromeBlue || 0,
      params.splitShadowA || 0,
      params.splitShadowB || 0,
      params.splitHighA || 0,
      params.splitHighB || 0,
      params.blendMix || 0,
      locks.shadows !== false ? 1 : 0,
      locks.midtones !== false ? 1 : 0,
      locks.highlights !== false ? 1 : 0,
      locks.contrast !== false ? 1 : 0,
      hslSig,
      curveSig
    ].join('|');
  }

  let _cachedLutSig = '';

  function buildPreviewLut(srcStats, refStats, params) {
    const sig = computeLutSignature(srcStats, refStats, params);
    if (sig === _cachedLutSig) return previewLutData;

    const N = PREVIEW_LUT_SIZE;
    const inv = 1.0 / (N - 1);
    const tmp = new Float32Array(3);
    let ptr = 0;

    for (let bi = 0; bi < N; bi++) {
      const b = bi * inv;
      for (let gi = 0; gi < N; gi++) {
        const g = gi * inv;
        for (let ri = 0; ri < N; ri++) {
          const r = ri * inv;
          transformPixel(r, g, b, srcStats, refStats, params, tmp);
          previewLutData[ptr++] = tmp[0] * 255;
          previewLutData[ptr++] = tmp[1] * 255;
          previewLutData[ptr++] = tmp[2] * 255;
        }
      }
    }
    _cachedLutSig = sig;
    return previewLutData;
  }

  function pixelGrainNoise(x, y) {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    n = n ^ (n >>> 16);
    return ((n & 0xffff) / 65535 + ((n >>> 16) & 0xffff) / 65535 - 1.0);
  }

  function renderPreview(srcImageData, dstImageData, srcStats, refStats, params) {
    const lut = buildPreviewLut(srcStats, refStats, params);
    const N = PREVIEW_LUT_SIZE, maxIdx = N - 1, scale = maxIdx / 255.0;
    const strideG = N * 3, strideB = N * N * 3;
    const src = srcImageData.data, dst = dstImageData.data;
    const w = srcImageData.width, h = srcImageData.height;

    const grainAmount = clamp01(params.grain || 0);
    const grainStrength = grainAmount * 34.0;
    const vigAmount = clamp01(params.vignette || 0);
    const bloomAmount = clamp01(params.bloom || 0);
    const profile = params.presetProfile || null;
    const isMono = Boolean(profile && profile.monochrome && (!params.blendRefStats || (params.blendMix || 0) < 0.05));
    const hasVig = vigAmount > 0.005;
    const hasGrain = grainStrength > 0.05;
    const invHalfW = 2.0 / w, invHalfH = 2.0 / h;

    let idx = 0;
    if (!hasVig && !hasGrain) {
      for (let i = 0, len = w * h; i < len; i++) {
        const rf = src[idx] * scale, gf = src[idx + 1] * scale, bf = src[idx + 2] * scale;
        const r0 = rf | 0, g0 = gf | 0, b0 = bf | 0;
        const r1 = r0 < maxIdx ? r0 + 1 : maxIdx;
        const g1 = g0 < maxIdx ? g0 + 1 : maxIdx;
        const b1 = b0 < maxIdx ? b0 + 1 : maxIdx;
        const dr = rf - r0, dg = gf - g0, db = bf - b0;

        const base000 = b0 * strideB + g0 * strideG + r0 * 3;
        const base100 = b0 * strideB + g0 * strideG + r1 * 3;
        const base010 = b0 * strideB + g1 * strideG + r0 * 3;
        const base110 = b0 * strideB + g1 * strideG + r1 * 3;
        const base001 = b1 * strideB + g0 * strideG + r0 * 3;
        const base101 = b1 * strideB + g0 * strideG + r1 * 3;
        const base011 = b1 * strideB + g1 * strideG + r0 * 3;
        const base111 = b1 * strideB + g1 * strideG + r1 * 3;

        const c00r = lut[base000]     + (lut[base100]     - lut[base000])     * dr;
        const c10r = lut[base010]     + (lut[base110]     - lut[base010])     * dr;
        const c01r = lut[base001]     + (lut[base101]     - lut[base001])     * dr;
        const c11r = lut[base011]     + (lut[base111]     - lut[base011])     * dr;
        const outR = (c00r + (c10r - c00r) * dg) * (1 - db) + (c01r + (c11r - c01r) * dg) * db;

        const c00g = lut[base000 + 1] + (lut[base100 + 1] - lut[base000 + 1]) * dr;
        const c10g = lut[base010 + 1] + (lut[base110 + 1] - lut[base010 + 1]) * dr;
        const c01g = lut[base001 + 1] + (lut[base101 + 1] - lut[base001 + 1]) * dr;
        const c11g = lut[base011 + 1] + (lut[base111 + 1] - lut[base011 + 1]) * dr;
        const outG = (c00g + (c10g - c00g) * dg) * (1 - db) + (c01g + (c11g - c01g) * dg) * db;

        const c00b = lut[base000 + 2] + (lut[base100 + 2] - lut[base000 + 2]) * dr;
        const c10b = lut[base010 + 2] + (lut[base110 + 2] - lut[base010 + 2]) * dr;
        const c01b = lut[base001 + 2] + (lut[base101 + 2] - lut[base001 + 2]) * dr;
        const c11b = lut[base011 + 2] + (lut[base111 + 2] - lut[base011 + 2]) * dr;
        const outB = (c00b + (c10b - c00b) * dg) * (1 - db) + (c01b + (c11b - c01b) * dg) * db;

        dst[idx]     = outR < 0 ? 0 : outR > 255 ? 255 : (outR + 0.5) | 0;
        dst[idx + 1] = outG < 0 ? 0 : outG > 255 ? 255 : (outG + 0.5) | 0;
        dst[idx + 2] = outB < 0 ? 0 : outB > 255 ? 255 : (outB + 0.5) | 0;
        dst[idx + 3] = src[idx + 3];
        idx += 4;
      }
    } else {
      for (let y = 0; y < h; y++) {
        const ny = y * invHalfH - 1.0, ny2 = ny * ny;
        for (let x = 0; x < w; x++) {
          const rf = src[idx] * scale, gf = src[idx + 1] * scale, bf = src[idx + 2] * scale;
          const r0 = rf | 0, g0 = gf | 0, b0 = bf | 0;
          const r1 = r0 < maxIdx ? r0 + 1 : maxIdx;
          const g1 = g0 < maxIdx ? g0 + 1 : maxIdx;
          const b1 = b0 < maxIdx ? b0 + 1 : maxIdx;
          const dr = rf - r0, dg = gf - g0, db = bf - b0;

          const base000 = b0 * strideB + g0 * strideG + r0 * 3;
          const base100 = b0 * strideB + g0 * strideG + r1 * 3;
          const base010 = b0 * strideB + g1 * strideG + r0 * 3;
          const base110 = b0 * strideB + g1 * strideG + r1 * 3;
          const base001 = b1 * strideB + g0 * strideG + r0 * 3;
          const base101 = b1 * strideB + g0 * strideG + r1 * 3;
          const base011 = b1 * strideB + g1 * strideG + r0 * 3;
          const base111 = b1 * strideB + g1 * strideG + r1 * 3;

          const c00r = lut[base000]     + (lut[base100]     - lut[base000])     * dr;
          const c10r = lut[base010]     + (lut[base110]     - lut[base010])     * dr;
          const c01r = lut[base001]     + (lut[base101]     - lut[base001])     * dr;
          const c11r = lut[base011]     + (lut[base111]     - lut[base011])     * dr;
          let outR = (c00r + (c10r - c00r) * dg) * (1 - db) + (c01r + (c11r - c01r) * dg) * db;

          const c00g = lut[base000 + 1] + (lut[base100 + 1] - lut[base000 + 1]) * dr;
          const c10g = lut[base010 + 1] + (lut[base110 + 1] - lut[base010 + 1]) * dr;
          const c01g = lut[base001 + 1] + (lut[base101 + 1] - lut[base001 + 1]) * dr;
          const c11g = lut[base011 + 1] + (lut[base111 + 1] - lut[base011 + 1]) * dr;
          let outG = (c00g + (c10g - c00g) * dg) * (1 - db) + (c01g + (c11g - c01g) * dg) * db;

          const c00b = lut[base000 + 2] + (lut[base100 + 2] - lut[base000 + 2]) * dr;
          const c10b = lut[base010 + 2] + (lut[base110 + 2] - lut[base010 + 2]) * dr;
          const c01b = lut[base001 + 2] + (lut[base101 + 2] - lut[base001 + 2]) * dr;
          const c11b = lut[base011 + 2] + (lut[base111 + 2] - lut[base011 + 2]) * dr;
          let outB = (c00b + (c10b - c00b) * dg) * (1 - db) + (c01b + (c11b - c01b) * dg) * db;

          if (hasVig) {
            const nx = x * invHalfW - 1.0;
            const dist2 = nx * nx * 0.85 + ny2 * 0.85;
            const vig = 1.0 - vigAmount * 0.54 * Math.max(0, dist2 - 0.22);
            const vClamped = vig < 0.25 ? 0.25 : vig;
            outR *= vClamped; outG *= vClamped; outB *= vClamped;
          }

          if (hasGrain) {
            const lumRaw = (0.2126 * outR + 0.7152 * outG + 0.0722 * outB) | 0;
            const lumIdx = lumRaw < 0 ? 0 : lumRaw > 255 ? 255 : lumRaw;
            const weight = GRAIN_WEIGHT_LUT_256[lumIdx];
            const gVal = pixelGrainNoise(x, y) * grainStrength * weight;
            if (isMono) { outR += gVal; outG += gVal; outB += gVal; }
            else { outR += gVal; outG += gVal * 0.96; outB += gVal * 1.04; }
          }

          dst[idx]     = outR < 0 ? 0 : outR > 255 ? 255 : (outR + 0.5) | 0;
          dst[idx + 1] = outG < 0 ? 0 : outG > 255 ? 255 : (outG + 0.5) | 0;
          dst[idx + 2] = outB < 0 ? 0 : outB > 255 ? 255 : (outB + 0.5) | 0;
          dst[idx + 3] = src[idx + 3];
          idx += 4;
        }
      }
    }

    if (params.chromaAb > 0.01) applyChromaticAberration(dstImageData, clamp01(params.chromaAb));
    if (params.lightLeak > 0.01) applyAnalogLightLeak(dstImageData, clamp01(params.lightLeak));
    const effectiveBloom = Math.min(1, bloomAmount + ((profile && profile.halation) ? profile.halation * 0.22 : 0));
    if (effectiveBloom > 0.01) applyHighlightBloom(dstImageData, effectiveBloom, Boolean(profile && profile.halation > 0.3));
    if (params.zebra) applyClippingZebra(dstImageData);
  }

  const EXPORT_LUT_SIZE = 33;
  const exportLutData33 = new Float32Array(EXPORT_LUT_SIZE * EXPORT_LUT_SIZE * EXPORT_LUT_SIZE * 3);
  let _cachedExportLutSig = '';

  function buildExportLut33(srcStats, refStats, params) {
    const sig = computeLutSignature(srcStats, refStats, params);
    if (sig === _cachedExportLutSig) return exportLutData33;

    const N = EXPORT_LUT_SIZE;
    const inv = 1.0 / (N - 1);
    const tmp = new Float32Array(3);
    let ptr = 0;

    for (let bi = 0; bi < N; bi++) {
      const b = bi * inv;
      for (let gi = 0; gi < N; gi++) {
        const g = gi * inv;
        for (let ri = 0; ri < N; ri++) {
          const r = ri * inv;
          transformPixel(r, g, b, srcStats, refStats, params, tmp);
          exportLutData33[ptr++] = tmp[0] * 255;
          exportLutData33[ptr++] = tmp[1] * 255;
          exportLutData33[ptr++] = tmp[2] * 255;
        }
      }
    }
    _cachedExportLutSig = sig;
    return exportLutData33;
  }

  function renderFullResolution(srcImageData, dstImageData, srcStats, refStats, params) {
    const lut = buildExportLut33(srcStats, refStats, params);
    const N = EXPORT_LUT_SIZE, maxIdx = N - 1, scale = maxIdx / 255.0;
    const strideG = N * 3, strideB = N * N * 3;
    const src = srcImageData.data, dst = dstImageData.data;
    const w = srcImageData.width, h = srcImageData.height;
    const grainAmount = clamp01(params.grain || 0), grainStrength = grainAmount * 34.0;
    const vigAmount = clamp01(params.vignette || 0), bloomAmount = clamp01(params.bloom || 0);
    const profile = params.presetProfile || null;
    const isMono = Boolean(profile && profile.monochrome && (!params.blendRefStats || (params.blendMix || 0) < 0.05));
    const hasVig = vigAmount > 0.005;
    const hasGrain = grainStrength > 0.05;
    const grainScale = Math.max(1, Math.round(Math.max(w, h) / 1100));
    const invHalfW = 2.0 / w, invHalfH = 2.0 / h;

    let idx = 0;
    for (let y = 0; y < h; y++) {
      const gy = (y / grainScale) | 0, ny = y * invHalfH - 1.0, ny2 = ny * ny;
      for (let x = 0; x < w; x++) {
        const rf = src[idx] * scale, gf = src[idx + 1] * scale, bf = src[idx + 2] * scale;
        const r0 = rf | 0, g0 = gf | 0, b0 = bf | 0;
        const r1 = r0 < maxIdx ? r0 + 1 : maxIdx;
        const g1 = g0 < maxIdx ? g0 + 1 : maxIdx;
        const b1 = b0 < maxIdx ? b0 + 1 : maxIdx;
        const dr = rf - r0, dg = gf - g0, db = bf - b0;

        const base000 = b0 * strideB + g0 * strideG + r0 * 3;
        const base100 = b0 * strideB + g0 * strideG + r1 * 3;
        const base010 = b0 * strideB + g1 * strideG + r0 * 3;
        const base110 = b0 * strideB + g1 * strideG + r1 * 3;
        const base001 = b1 * strideB + g0 * strideG + r0 * 3;
        const base101 = b1 * strideB + g0 * strideG + r1 * 3;
        const base011 = b1 * strideB + g1 * strideG + r0 * 3;
        const base111 = b1 * strideB + g1 * strideG + r1 * 3;

        const c00r = lut[base000]     + (lut[base100]     - lut[base000])     * dr;
        const c10r = lut[base010]     + (lut[base110]     - lut[base010])     * dr;
        const c01r = lut[base001]     + (lut[base101]     - lut[base001])     * dr;
        const c11r = lut[base011]     + (lut[base111]     - lut[base011])     * dr;
        let outR = (c00r + (c10r - c00r) * dg) * (1 - db) + (c01r + (c11r - c01r) * dg) * db;

        const c00g = lut[base000 + 1] + (lut[base100 + 1] - lut[base000 + 1]) * dr;
        const c10g = lut[base010 + 1] + (lut[base110 + 1] - lut[base010 + 1]) * dr;
        const c01g = lut[base001 + 1] + (lut[base101 + 1] - lut[base001 + 1]) * dr;
        const c11g = lut[base011 + 1] + (lut[base111 + 1] - lut[base011 + 1]) * dr;
        let outG = (c00g + (c10g - c00g) * dg) * (1 - db) + (c01g + (c11g - c01g) * dg) * db;

        const c00b = lut[base000 + 2] + (lut[base100 + 2] - lut[base000 + 2]) * dr;
        const c10b = lut[base010 + 2] + (lut[base110 + 2] - lut[base010 + 2]) * dr;
        const c01b = lut[base001 + 2] + (lut[base101 + 2] - lut[base001 + 2]) * dr;
        const c11b = lut[base011 + 2] + (lut[base111 + 2] - lut[base011 + 2]) * dr;
        let outB = (c00b + (c10b - c00b) * dg) * (1 - db) + (c01b + (c11b - c01b) * dg) * db;

        if (hasVig) {
          const nx = x * invHalfW - 1.0;
          const dist2 = nx * nx * 0.85 + ny2 * 0.85;
          const vig = 1.0 - vigAmount * 0.54 * Math.max(0, dist2 - 0.22);
          const vClamped = vig < 0.25 ? 0.25 : vig;
          outR *= vClamped; outG *= vClamped; outB *= vClamped;
        }

        if (hasGrain) {
          const lumRaw = (0.2126 * outR + 0.7152 * outG + 0.0722 * outB) | 0;
          const lumIdx = lumRaw < 0 ? 0 : lumRaw > 255 ? 255 : lumRaw;
          const weight = GRAIN_WEIGHT_LUT_256[lumIdx];
          const gVal = pixelGrainNoise((x / grainScale) | 0, gy) * grainStrength * weight;
          if (isMono) { outR += gVal; outG += gVal; outB += gVal; }
          else { outR += gVal; outG += gVal * 0.96; outB += gVal * 1.04; }
        }

        dst[idx] = outR < 0 ? 0 : outR > 255 ? 255 : (outR + 0.5) | 0;
        dst[idx + 1] = outG < 0 ? 0 : outG > 255 ? 255 : (outG + 0.5) | 0;
        dst[idx + 2] = outB < 0 ? 0 : outB > 255 ? 255 : (outB + 0.5) | 0;
        dst[idx + 3] = src[idx + 3];
        idx += 4;
      }
    }

    if (params.chromaAb > 0.01) applyChromaticAberration(dstImageData, clamp01(params.chromaAb));
    if (params.lightLeak > 0.01) applyAnalogLightLeak(dstImageData, clamp01(params.lightLeak));
    const effectiveBloom = Math.min(1, bloomAmount + ((profile && profile.halation) ? profile.halation * 0.22 : 0));
    if (effectiveBloom > 0.01) applyHighlightBloom(dstImageData, effectiveBloom, Boolean(profile && profile.halation > 0.3));
  }

  function computeAutoBalance(srcImageData) {
    if (!srcImageData || !srcImageData.data) {
      return { exposure: 0, contrastAdjust: 0, tempShift: 0, tintShift: 0 };
    }
    const data = srcImageData.data;
    const total = srcImageData.width * srcImageData.height;
    const step = Math.max(1, Math.floor(total / 6000));
    const lumHist = new Uint32Array(256);
    let sampled = 0;
    let sumR = 0, sumG = 0, sumB = 0, neutralCnt = 0;

    for (let i = 0; i < total; i += step) {
      const p = i * 4;
      const r = data[p], g = data[p + 1], b = data[p + 2];
      const lum = Math.min(255, Math.max(0, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)));
      lumHist[lum]++;
      sampled++;

      if (lum >= 45 && lum <= 210) {
        const mx = Math.max(r, g, b);
        const mn = Math.min(r, g, b);
        if (mx > 15 && (mx - mn) / mx < 0.38) {
          sumR += r; sumG += g; sumB += b;
          neutralCnt++;
        }
      }
    }

    const findPct = (pct) => {
      const target = sampled * pct;
      let acc = 0;
      for (let i = 0; i < 256; i++) {
        acc += lumHist[i];
        if (acc >= target) return i / 255;
      }
      return pct;
    };

    const p2 = findPct(0.02);
    const p50 = findPct(0.50);
    const p98 = findPct(0.98);

    const rawEv = (0.45 - p50) * 1.4;
    const exposure = Math.round(clampRange(rawEv, -0.85, 0.85) * 20) / 20;

    const span = p98 - p2;
    let contrastAdjust = 0;
    if (span < 0.64) contrastAdjust = Math.round(clampRange((0.68 - span) * 42, 0, 18));
    else if (span > 0.90) contrastAdjust = Math.round(clampRange((0.88 - span) * 40, -14, 0));

    let tempShift = 0, tintShift = 0;
    if (neutralCnt > 24) {
      const avgR = sumR / neutralCnt;
      const avgG = sumG / neutralCnt;
      const avgB = sumB / neutralCnt;
      tempShift = Math.round(clampRange((avgB - avgR) * 0.16, -16, 16));
      tintShift = Math.round(clampRange((avgG - (avgR + avgB) * 0.5) * 0.20, -12, 12));
    }

    return { exposure, contrastAdjust, tempShift, tintShift };
  }

  function renderSplitCompareExportCanvas(origCanvas, gradedCanvas, meta) {
    const pw = gradedCanvas.width;
    const ph = gradedCanvas.height;
    const gap = Math.max(14, Math.round(pw * 0.018));
    const padX = Math.max(24, Math.round(pw * 0.032));
    const padTop = Math.max(46, Math.round(ph * 0.075));
    const padBot = Math.max(36, Math.round(ph * 0.055));

    const out = document.createElement('canvas');
    out.width = pw * 2 + gap + padX * 2;
    out.height = ph + padTop + padBot;
    const ctx = out.getContext('2d');

    ctx.fillStyle = '#131519';
    ctx.fillRect(0, 0, out.width, out.height);

    ctx.drawImage(origCanvas, padX, padTop, pw, ph);
    ctx.drawImage(gradedCanvas, padX + pw + gap, padTop, pw, ph);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = Math.max(1, Math.round(pw * 0.0012));
    ctx.strokeRect(padX, padTop, pw, ph);
    ctx.strokeRect(padX + pw + gap, padTop, pw, ph);

    const headerFs = Math.max(13, Math.round(padTop * 0.38));
    ctx.font = `600 ${headerFs}px -apple-system, "PingFang SC", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#9A9FA9';
    ctx.textAlign = 'left';
    ctx.fillText('BEFORE · 原片', padX, padTop * 0.52);

    ctx.fillStyle = '#D49A4E';
    ctx.fillText(`AFTER · ${(meta && meta.presetName) || 'FilmLab Grade'}`, padX + pw + gap, padTop * 0.52);

    const footFs = Math.max(11, Math.round(padBot * 0.34));
    ctx.font = `500 ${footFs}px "SF Mono", Menlo, monospace`;
    ctx.fillStyle = '#6C717C';
    ctx.textAlign = 'right';
    ctx.fillText(
      `FilmLab Atelier  ·  ${((meta && meta.mode) || 'v2').toUpperCase()}  ·  Strength ${Math.round(((meta && meta.strength) || 0.85) * 100)}%`,
      out.width - padX,
      padTop + ph + padBot * 0.54
    );
    return out;
  }

  // ---------------------------------------------------------------------------
  // 5-Style Archival & Editorial Poster Frame Designer Renderer
  // Styles: 'recipe-poster' | 'gallery' | 'film35' | 'polaroid' | 'liquid'
  // ---------------------------------------------------------------------------
  function renderFramedPrintCanvas(gradedCanvas, meta) {
    const style = meta.frameStyle || 'recipe-poster';
    const pw = gradedCanvas.width;
    const ph = gradedCanvas.height;
    const showSwatches = meta.showSwatches !== false;
    const title = meta.presetName || 'FilmLab AI';
    const subtitle = `${meta.subtitle || 'Film Grade'}  ·  ${(meta.mode || 'v2').toUpperCase()}  ·  ${Math.round((meta.strength || 0.85) * 100)}%`;

    if (style === 'recipe-poster') {
      // Editorial Film Color Genome Poster (Photo + Original inset + Swatches + Tone Curve + Recipe Receipt)
      const padX = Math.round(pw * 0.075);
      const padTop = Math.round(pw * 0.105);
      const padBottom = Math.round(pw * 0.27);
      const out = document.createElement('canvas');
      out.width = pw + padX * 2;
      out.height = ph + padTop + padBottom;
      const ctx = out.getContext('2d');

      // Warm museum cotton stock
      ctx.fillStyle = '#F7F6F2';
      ctx.fillRect(0, 0, out.width, out.height);

      // Top editorial masthead rule
      const headY = Math.round(padTop * 0.52);
      ctx.fillStyle = '#14171F';
      ctx.font = `700 ${Math.max(12, Math.round(pw * 0.016))}px "SF Mono", Menlo, monospace`;
      ctx.fillText('FILMLAB ATELIER  ·  COLOR GENOME SPECIMEN', padX, headY);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#B87A1E';
      ctx.fillText(`LUT ${meta.lutSize || 17}³  ·  ${(meta.mode || 'v2').toUpperCase()}`, out.width - padX, headY);
      ctx.textAlign = 'left';

      ctx.strokeStyle = 'rgba(20, 23, 31, 0.14)';
      ctx.lineWidth = Math.max(1, Math.round(pw / 900));
      ctx.beginPath();
      ctx.moveTo(padX, Math.round(padTop * 0.72));
      ctx.lineTo(out.width - padX, Math.round(padTop * 0.72));
      ctx.stroke();

      // Main graded photograph
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
      ctx.shadowBlur = Math.round(pw * 0.025);
      ctx.shadowOffsetY = Math.round(pw * 0.008);
      ctx.drawImage(gradedCanvas, padX, padTop);
      ctx.restore();
      ctx.strokeStyle = 'rgba(20, 23, 31, 0.08)';
      ctx.strokeRect(padX, padTop, pw, ph);

      // Original reference inset (bottom-right of photo if provided)
      if (meta.origCanvas) {
        const iw = Math.round(pw * 0.18);
        const ih = Math.round(iw * (meta.origCanvas.height / meta.origCanvas.width));
        const ix = padX + pw - iw - Math.round(pw * 0.024);
        const iy = padTop + ph - ih - Math.round(pw * 0.024);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(ix - 3, iy - 3, iw + 6, ih + 6);
        ctx.drawImage(meta.origCanvas, ix, iy, iw, ih);
        ctx.fillStyle = 'rgba(20, 23, 31, 0.72)';
        const tagH = Math.max(14, Math.round(ih * 0.2));
        ctx.fillRect(ix, iy + ih - tagH, iw, tagH);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `600 ${Math.max(8, Math.round(tagH * 0.56))}px "SF Mono", monospace`;
        ctx.fillText('ORIGINAL', ix + 5, iy + ih - Math.round(tagH * 0.28));
      }

      // Bottom Genome Spec Sheet
      const footTop = padTop + ph + Math.round(padBottom * 0.18);
      ctx.fillStyle = '#14171F';
      ctx.font = `600 ${Math.max(20, Math.round(pw * 0.028))}px "PingFang SC", Georgia, serif`;
      ctx.fillText(title, padX, footTop + Math.round(pw * 0.024));

      ctx.fillStyle = '#5E6878';
      ctx.font = `500 ${Math.max(11, Math.round(pw * 0.0125))}px "SF Mono", Menlo, monospace`;
      ctx.fillText(subtitle, padX, footTop + Math.round(pw * 0.052));

      // Swatches row
      if (showSwatches && meta.swatches && meta.swatches.length === 3) {
        const swW = Math.round(pw * 0.12);
        const swH = Math.round(pw * 0.032);
        const swY = footTop + Math.round(pw * 0.078);
        meta.swatches.forEach((hex, i) => {
          const sx = padX + i * (swW + Math.round(pw * 0.016));
          ctx.fillStyle = hex;
          ctx.beginPath();
          ctx.roundRect(sx, swY, swW, swH, 4);
          ctx.fill();
          ctx.strokeStyle = 'rgba(20, 23, 31, 0.12)';
          ctx.stroke();
          ctx.fillStyle = '#4B5565';
          ctx.font = `600 ${Math.max(10, Math.round(pw * 0.011))}px "SF Mono", monospace`;
          ctx.fillText(hex, sx, swY + swH + Math.round(pw * 0.018));
        });
      }

      // Mini Tone Curve Specimen box on bottom-right
      const boxW = Math.round(pw * 0.19);
      const boxH = Math.round(pw * 0.115);
      const boxX = out.width - padX - boxW;
      const boxY = footTop;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = 'rgba(20, 23, 31, 0.14)';
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(20, 23, 31, 0.15)';
      ctx.beginPath();
      ctx.moveTo(boxX + 8, boxY + boxH - 8);
      ctx.lineTo(boxX + boxW - 8, boxY + 8);
      ctx.stroke();

      if (meta.tonePts && meta.tonePts.length > 2) {
        ctx.strokeStyle = '#B87A1E';
        ctx.lineWidth = Math.max(1.5, Math.round(pw / 450));
        ctx.beginPath();
        const N = meta.tonePts.length;
        for (let i = 0; i < N; i++) {
          const x = boxX + 8 + (i / (N - 1)) * (boxW - 16);
          const y = boxY + boxH - 8 - meta.tonePts[i] * (boxH - 16);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.fillStyle = '#7B8494';
      ctx.font = `600 ${Math.max(9, Math.round(pw * 0.0095))}px "SF Mono", monospace`;
      ctx.fillText('TONE RESPONSE CURVE', boxX, boxY + boxH + Math.round(pw * 0.018));

      return out;
    }

    if (style === 'film35') {
      const borderY = Math.round(ph * 0.145), borderX = Math.round(pw * 0.055);
      const out = document.createElement('canvas');
      out.width = pw + borderX * 2; out.height = ph + borderY * 2;
      const ctx = out.getContext('2d');
      ctx.fillStyle = '#121316'; ctx.fillRect(0, 0, out.width, out.height);

      const holeW = Math.round(pw * 0.038), holeH = Math.round(borderY * 0.44);
      const holeGap = Math.round(pw * 0.072), holeR = Math.max(3, Math.round(holeW * 0.22));
      ctx.fillStyle = '#F0F3F8';
      for (let hx = Math.round(borderX * 0.6); hx < out.width - holeW; hx += holeW + holeGap) {
        ctx.beginPath(); ctx.roundRect(hx, Math.round(borderY * 0.20), holeW, holeH, holeR); ctx.fill();
        ctx.beginPath(); ctx.roundRect(hx, out.height - Math.round(borderY * 0.20) - holeH, holeW, holeH, holeR); ctx.fill();
      }

      ctx.drawImage(gradedCanvas, borderX, borderY);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)'; ctx.lineWidth = 1; ctx.strokeRect(borderX, borderY, pw, ph);

      const codeSize = Math.max(11, Math.round(borderY * 0.17));
      ctx.fillStyle = '#E8A849';
      ctx.font = `700 ${codeSize}px "SF Mono", Menlo, monospace`;
      ctx.fillText(`FILMLAB 400   ▸   ${title.toUpperCase()}`, borderX, borderY - Math.round(borderY * 0.11));
      ctx.textAlign = 'right';
      ctx.fillText(`24A   •   ${(meta.mode || 'v2').toUpperCase()}`, out.width - borderX, borderY - Math.round(borderY * 0.11));
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(232, 168, 73, 0.85)';
      ctx.fillText(subtitle, borderX, out.height - Math.round(borderY * 0.72));

      if (showSwatches && meta.swatches && meta.swatches.length === 3) {
        const cs = Math.max(12, Math.round(borderY * 0.20));
        meta.swatches.forEach((hex, i) => {
          ctx.fillStyle = hex;
          ctx.beginPath(); ctx.roundRect(out.width - borderX - (3 - i) * (cs + 6), out.height - Math.round(borderY * 0.88), cs, cs, 3); ctx.fill();
        });
      }
      return out;
    }

    if (style === 'polaroid') {
      const padSide = Math.round(pw * 0.068), padTop = Math.round(pw * 0.072), padBottom = Math.round(pw * 0.24);
      const out = document.createElement('canvas');
      out.width = pw + padSide * 2; out.height = ph + padTop + padBottom;
      const ctx = out.getContext('2d');
      const paper = ctx.createLinearGradient(0, 0, out.width, out.height);
      paper.addColorStop(0, '#FCFBF8'); paper.addColorStop(1, '#F2EFE8');
      ctx.fillStyle = paper; ctx.fillRect(0, 0, out.width, out.height);

      ctx.drawImage(gradedCanvas, padSide, padTop);
      ctx.strokeStyle = 'rgba(20, 25, 35, 0.10)'; ctx.lineWidth = Math.max(1, Math.round(pw / 700)); ctx.strokeRect(padSide, padTop, pw, ph);

      const capY = padTop + ph + Math.round(padBottom * 0.48);
      ctx.fillStyle = '#1E2430';
      ctx.font = `600 ${Math.max(20, Math.round(pw * 0.030))}px "PingFang SC", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.fillText(title, out.width * 0.5, capY);
      ctx.fillStyle = '#7A8392';
      ctx.font = `500 ${Math.max(12, Math.round(pw * 0.014))}px "SF Mono", Menlo, monospace`;
      ctx.fillText(subtitle, out.width * 0.5, capY + Math.round(pw * 0.036));

      if (showSwatches && meta.swatches && meta.swatches.length === 3) {
        const cs = Math.max(14, Math.round(pw * 0.018)), gap = Math.round(cs * 0.5);
        const sx = out.width * 0.5 - (cs * 3 + gap * 2) * 0.5, sy = capY + Math.round(pw * 0.055);
        meta.swatches.forEach((hex, i) => {
          ctx.fillStyle = hex;
          ctx.beginPath(); ctx.arc(sx + cs * 0.5 + i * (cs + gap), sy + cs * 0.5, cs * 0.45, 0, Math.PI * 2); ctx.fill();
        });
      }
      ctx.textAlign = 'left';
      return out;
    }

    if (style === 'liquid') {
      const padX = Math.round(pw * 0.09), padTop = Math.round(pw * 0.09), padBottom = Math.round(pw * 0.165);
      const out = document.createElement('canvas');
      out.width = pw + padX * 2; out.height = ph + padTop + padBottom;
      const ctx = out.getContext('2d');

      ctx.save();
      ctx.filter = `blur(${Math.max(24, Math.round(pw * 0.045))}px) saturate(145%)`;
      ctx.drawImage(gradedCanvas, -padX, -padTop, out.width + padX * 2, out.height + padTop * 2);
      ctx.restore();
      ctx.fillStyle = 'rgba(248, 251, 255, 0.72)'; ctx.fillRect(0, 0, out.width, out.height);

      const cardX = Math.round(padX * 0.55), cardY = Math.round(padTop * 0.55);
      const cardW = out.width - cardX * 2, cardH = out.height - cardY * 2, cardR = Math.round(pw * 0.028);

      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.14)'; ctx.shadowBlur = Math.round(pw * 0.04); ctx.shadowOffsetY = Math.round(pw * 0.012);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.80)';
      ctx.beginPath(); ctx.roundRect(cardX, cardY, cardW, cardH, cardR); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)'; ctx.lineWidth = Math.max(1.5, Math.round(pw / 600));
      ctx.beginPath(); ctx.roundRect(cardX, cardY, cardW, cardH, cardR); ctx.stroke();

      const imgR = Math.round(pw * 0.018);
      ctx.save(); ctx.beginPath(); ctx.roundRect(padX, padTop, pw, ph, imgR); ctx.clip(); ctx.drawImage(gradedCanvas, padX, padTop); ctx.restore();

      const baseY = padTop + ph + Math.round((cardY + cardH - (padTop + ph)) * 0.52);
      const titleSize = Math.max(18, Math.round(pw * 0.023)), subSize = Math.max(11, Math.round(pw * 0.0125));
      ctx.fillStyle = '#141923'; ctx.font = `600 ${titleSize}px "PingFang SC", -apple-system, sans-serif`; ctx.fillText(title, padX, baseY);
      ctx.fillStyle = '#525E72'; ctx.font = `500 ${subSize}px "SF Mono", Menlo, monospace`; ctx.fillText(subtitle, padX, baseY + Math.round(titleSize * 1.15));

      if (showSwatches && meta.swatches && meta.swatches.length === 3) {
        const cs = Math.max(16, Math.round(pw * 0.021)), gap = Math.round(cs * 0.35);
        meta.swatches.forEach((hex, i) => {
          ctx.fillStyle = hex;
          ctx.beginPath(); ctx.roundRect(out.width - padX - (3 - i) * cs - (2 - i) * gap, baseY - Math.round(cs * 0.72), cs, cs, Math.round(cs * 0.3)); ctx.fill();
        });
      }
      return out;
    }

    // Gallery Museum Print
    const padX = Math.round(pw * 0.065), padTop = Math.round(pw * 0.065), padBottom = Math.round(pw * 0.145);
    const out = document.createElement('canvas');
    out.width = pw + padX * 2; out.height = ph + padTop + padBottom;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#FAFAF8'; ctx.fillRect(0, 0, out.width, out.height);

    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.10)'; ctx.shadowBlur = Math.round(pw * 0.018); ctx.shadowOffsetY = Math.round(pw * 0.006);
    ctx.drawImage(gradedCanvas, padX, padTop);
    ctx.restore();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)'; ctx.lineWidth = Math.max(1, Math.round(pw / 900)); ctx.strokeRect(padX, padTop, pw, ph);

    const baseY = padTop + ph + Math.round(padBottom * 0.44);
    const titleSize = Math.max(18, Math.round(pw * 0.024)), subSize = Math.max(12, Math.round(pw * 0.0135));
    ctx.fillStyle = '#141923'; ctx.font = `600 ${titleSize}px "PingFang SC", -apple-system, sans-serif`; ctx.fillText(title, padX, baseY);
    ctx.fillStyle = '#6B768A'; ctx.font = `500 ${subSize}px "SF Mono", Menlo, monospace`; ctx.fillText(subtitle, padX, baseY + Math.round(titleSize * 1.15));

    if (showSwatches && meta.swatches && meta.swatches.length === 3) {
      const chipSize = Math.max(18, Math.round(pw * 0.022)), gap = Math.round(chipSize * 0.36);
      const startX = out.width - padX - (chipSize * 3 + gap * 2), chipY = baseY - Math.round(chipSize * 0.72);
      meta.swatches.forEach((hex, i) => {
        ctx.fillStyle = hex;
        ctx.beginPath(); ctx.roundRect(startX + i * (chipSize + gap), chipY, chipSize, chipSize, Math.round(chipSize * 0.25)); ctx.fill();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)'; ctx.lineWidth = 1; ctx.stroke();
      });
      ctx.fillStyle = '#8B95A7';
      ctx.font = `500 ${Math.max(11, Math.round(subSize * 0.9))}px "SF Mono", Menlo, monospace`;
      ctx.textAlign = 'right';
      ctx.fillText('FILMLAB AI · ARCHIVAL PRINT', out.width - padX, baseY + Math.round(titleSize * 1.15));
      ctx.textAlign = 'left';
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // Standard 17x17x17 or 33x33x33 .cube 3D LUT Generator
  // ---------------------------------------------------------------------------
  function formatLutFloat(v) {
    const clamped = clamp01(v);
    const safe = clamped < 0.0000005 ? 0 : clamped;
    return safe.toFixed(6);
  }

  function generateCubeLUT(srcStats, refStats, params, title, gridSize) {
    const size = gridSize === 33 ? 33 : 17;
    const safeTitle = (title || 'FilmLab_AI_Grade').replace(/[^A-Za-z0-9_\- ]/g, '').trim() || 'FilmLab_AI_Grade';
    const lines = [
      '# Created by FilmLab AI Atelier - Optical Film Color Studio',
      `# Mode: ${params.mode.toUpperCase()} | Strength: ${Math.round(params.strength * 100)}% | Grid: ${size}x${size}x${size}`,
      `TITLE "${safeTitle}"`,
      `LUT_3D_SIZE ${size}`,
      'DOMAIN_MIN 0.000000 0.000000 0.000000',
      'DOMAIN_MAX 1.000000 1.000000 1.000000',
      ''
    ];

    const lutParams = Object.assign({}, params, { grain: 0, vignette: 0, bloom: 0, lightLeak: 0, chromaAb: 0, zebra: false });
    const tmp = new Float32Array(3);
    const inv = 1.0 / (size - 1);

    for (let bi = 0; bi < size; bi++) {
      const b = bi * inv;
      for (let gi = 0; gi < size; gi++) {
        const g = gi * inv;
        for (let ri = 0; ri < size; ri++) {
          const r = ri * inv;
          transformPixel(r, g, b, srcStats, refStats, lutParams, tmp);
          lines.push(`${formatLutFloat(tmp[0])} ${formatLutFloat(tmp[1])} ${formatLutFloat(tmp[2])}`);
        }
      }
    }
    return lines.join('\n') + '\n';
  }

  FilmLab.ColorEngine = {
    rgbToLab,
    labToRgb,
    rgbToHex,
    analyzeImageData,
    computeFastHistogram,
    computeSkinMask,
    computeAutoBalance,
    transformPixel,
    probePixel,
    evaluateToneCurve,
    drawCinemaOverlays,
    renderPreview,
    renderFullResolution,
    renderFramedPrintCanvas,
    renderSplitCompareExportCanvas,
    generateCubeLUT
  };
})(window);
