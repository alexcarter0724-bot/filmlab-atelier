/**
 * FilmLab Atelier 3.0 — AI One-Sentence Vision-Aware Colorist Client
 * Supports:
 * 1. Built-in Cloud AI (default, zero-config via Netlify AI Gateway at /api/ai-grade)
 * 2. Custom Google Gemini API Key (direct browser call stored only in localStorage)
 * 3. Custom OpenAI / DeepSeek / OpenAI-compatible Endpoint (Base URL + Key + Model in localStorage)
 */
(function (global) {
  'use strict';

  const FilmLab = (global.FilmLab = global.FilmLab || {});

  const STORAGE_KEY = 'filmlab_atelier_ai_config_v1';

  const DEFAULT_CONFIG = {
    provider: 'cloud', // 'cloud' | 'gemini' | 'openai'
    apiKey: '',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gemini-2.5-flash',
    sendVision: true
  };

  const VALID_PRESETS = new Set([
    'wong-kar-wai',
    'fuji-classic-neg',
    'cinestill-800t',
    'japanese-airy',
    'polaroid-sx70',
    'hasselblad-natural',
    'fuji-classic-chrome',
    'french-cream',
    'ricoh-positive',
    'fuji-eterna',
    'morandi-sage',
    'leica-monochrom'
  ]);

  const HUE_KEYS = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue'];
  const CURVE_CHANNELS = ['master', 'r', 'g', 'b'];

  const QUICK_PROMPTS = [
    {
      label: '雨夜王家卫',
      prompt: '雨夜王家卫电影感，暗部带祖母绿青调，高光微暖琥珀，保留通透肤色'
    },
    {
      label: '日系清透夏日',
      prompt: '滨田英明式日系空气感，高明度柔和反差，微抬黑场，肤色干净通透'
    },
    {
      label: '东京霓虹 800T',
      prompt: 'CineStill 800T 东京夜色，冷蓝阴影搭配暖红高光微晕，略带银盐颗粒'
    },
    {
      label: '法式奶油油画',
      prompt: '法式杂志珍珠奶油感，香槟暖高光配鼠尾草绿暗调，柔和优雅油画质感'
    },
    {
      label: '高级银盐黑白',
      prompt: '徕卡高反差银盐黑白人像，沉稳暗部与微亮肤色灰阶，轻微镜头暗角'
    },
    {
      label: '复古拍立得',
      prompt: '老式拍立得日光记忆，松石绿暗部配奶黄高光，轻微柔光与漏光怀旧感'
    }
  ];

  const SYSTEM_INSTRUCTION = [
    '你是 FilmLab Atelier 3.0 的首席胶片色彩科学家与电影调色导演。',
    '根据用户一句话调色需求与当前画面，输出纯 JSON（不要 Markdown 代码块）匹配的初始调色配方。',
    '可用 presetId（必须严格12选1）：wong-kar-wai, fuji-classic-neg, cinestill-800t, japanese-airy, polaroid-sx70, hasselblad-natural, fuji-classic-chrome, french-cream, ricoh-positive, fuji-eterna, morandi-sage, leica-monochrom。',
    'JSON 字段：',
    '- title: 4到12汉字诗意配方名',
    '- rationale: 1到2句简洁中文调色思路说明',
    '- presetId: 主胶片基底ID',
    '- blendPresetId: 混调第二基底ID',
    '- blendMix: 0..0.65',
    '- mode: "v2"',
    '- strength: 0.45..1.0, exposure: -1.2..1.2, contrastAdjust: -32..32, saturationAdjust: -42..42, tempShift: -26..26, tintShift: -22..22',
    '- skinProtect: 0..1, shadowLift: 0..26, highlightRolloff: 0..1, chromeDepth: 0..0.9, chromeBlue: 0..0.9',
    '- splitShadowA: -14..14, splitShadowB: -14..14, splitHighA: -14..14, splitHighB: -14..14',
    '- bloom: 0..0.65, vignette: 0..0.55, grain: 0..0.5, lightLeak: 0..0.45, chromaAb: 0..0.35, anamorphic: boolean, dateStamp: boolean',
    '- zoneLocks: { shadows, midtones, highlights, contrast }',
    '- hsl: { red, orange, yellow, green, cyan, blue } 每项 { h: -25..25, s: -45..45, l: -35..35 }',
    '- curvePoints: { master, r, g, b } 每项 2到5个 {"x":0..1,"y":0..1} 对象，x 严格递增，首点 x=0 末点 x=1。'
  ].join('\n');

  function loadConfig() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, DEFAULT_CONFIG);
      const parsed = JSON.parse(raw);
      return {
        provider: ['cloud', 'gemini', 'openai'].includes(parsed.provider) ? parsed.provider : 'cloud',
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
        baseUrl: typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim() ? parsed.baseUrl.trim() : DEFAULT_CONFIG.baseUrl,
        model: typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model.trim() : DEFAULT_CONFIG.model,
        sendVision: parsed.sendVision !== false
      };
    } catch {
      return Object.assign({}, DEFAULT_CONFIG);
    }
  }

  function saveConfig(cfg) {
    const next = {
      provider: ['cloud', 'gemini', 'openai'].includes(cfg.provider) ? cfg.provider : 'cloud',
      apiKey: typeof cfg.apiKey === 'string' ? cfg.apiKey.trim() : '',
      baseUrl: typeof cfg.baseUrl === 'string' && cfg.baseUrl.trim() ? cfg.baseUrl.trim() : DEFAULT_CONFIG.baseUrl,
      model: typeof cfg.model === 'string' && cfg.model.trim() ? cfg.model.trim() : DEFAULT_CONFIG.model,
      sendVision: cfg.sendVision !== false
    };
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      }
    } catch {
      // Ignore storage quota errors
    }
    return next;
  }

  function resetConfig() {
    try {
      if (global.localStorage) global.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
    return Object.assign({}, DEFAULT_CONFIG);
  }

  function clamp(val, min, max, fallback) {
    const n = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function sanitizeCurveChannel(raw) {
    const identity = [{ x: 0, y: 0 }, { x: 1, y: 1 }];
    if (!Array.isArray(raw) || raw.length < 2) return identity;

    const parsed = [];
    for (const pt of raw.slice(0, 5)) {
      let px, py;
      if (Array.isArray(pt) && pt.length >= 2) {
        px = pt[0];
        py = pt[1];
      } else if (pt && typeof pt === 'object') {
        px = pt.x;
        py = pt.y;
      }
      const x = Number(px);
      const y = Number(py);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        parsed.push({
          x: Math.max(0, Math.min(1, x)),
          y: Math.max(0, Math.min(1, y))
        });
      }
    }
    if (parsed.length < 2) return identity;
    parsed.sort((a, b) => a.x - b.x);

    parsed[0] = { x: 0, y: Math.max(0, Math.min(0.18, parsed[0].y)) };
    const lastIdx = parsed.length - 1;
    parsed[lastIdx] = { x: 1, y: Math.max(0.82, Math.min(1, parsed[lastIdx].y)) };

    const clean = [parsed[0]];
    for (let i = 1; i < lastIdx; i++) {
      const prev = clean[clean.length - 1];
      const cur = parsed[i];
      if (cur.x >= prev.x + 0.04 && cur.x <= 0.96) {
        clean.push({
          x: Math.round(cur.x * 1000) / 1000,
          y: Math.round(cur.y * 1000) / 1000
        });
      }
    }
    clean.push({
      x: 1,
      y: Math.round(parsed[lastIdx].y * 1000) / 1000
    });
    return clean.length >= 2 ? clean : identity;
  }

  function sanitizeRecipe(raw) {
    const obj = raw && typeof raw === 'object' ? raw : {};
    const presetId = typeof obj.presetId === 'string' && VALID_PRESETS.has(obj.presetId)
      ? obj.presetId
      : 'fuji-classic-neg';
    const blendPresetId = typeof obj.blendPresetId === 'string' && VALID_PRESETS.has(obj.blendPresetId)
      ? obj.blendPresetId
      : 'cinestill-800t';

    const title = typeof obj.title === 'string' && obj.title.trim()
      ? obj.title.trim().slice(0, 24)
      : 'AI 胶片初版调色';

    const rationale = typeof obj.rationale === 'string' && obj.rationale.trim()
      ? obj.rationale.trim().slice(0, 180)
      : '已结合画面明暗分布与你的描述，匹配基底胶片与光影色调曲线。';

    const rawLocks = obj.zoneLocks && typeof obj.zoneLocks === 'object' ? obj.zoneLocks : {};
    const zoneLocks = {
      shadows: rawLocks.shadows !== false,
      midtones: rawLocks.midtones !== false,
      highlights: rawLocks.highlights !== false,
      contrast: rawLocks.contrast !== false
    };

    const rawHsl = obj.hsl && typeof obj.hsl === 'object' ? obj.hsl : {};
    const hsl = {};
    for (const k of HUE_KEYS) {
      const ch = rawHsl[k] && typeof rawHsl[k] === 'object' ? rawHsl[k] : {};
      hsl[k] = {
        h: Math.round(clamp(ch.h, -25, 25, 0)),
        s: Math.round(clamp(ch.s, -45, 45, 0)),
        l: Math.round(clamp(ch.l, -35, 35, 0))
      };
    }

    const rawCurves = obj.curvePoints && typeof obj.curvePoints === 'object' ? obj.curvePoints : {};
    const curvePoints = {};
    for (const ch of CURVE_CHANNELS) {
      curvePoints[ch] = sanitizeCurveChannel(rawCurves[ch]);
    }

    return {
      title,
      rationale,
      presetId,
      blendPresetId,
      blendMix: Math.round(clamp(obj.blendMix, 0, 0.65, 0) * 100) / 100,
      mode: obj.mode === 'v1' ? 'v1' : 'v2',
      strength: Math.round(clamp(obj.strength, 0.45, 1.0, 0.85) * 100) / 100,
      exposure: Math.round(clamp(obj.exposure, -1.2, 1.2, 0) * 20) / 20,
      contrastAdjust: Math.round(clamp(obj.contrastAdjust, -32, 32, 0)),
      saturationAdjust: Math.round(clamp(obj.saturationAdjust, -42, 42, 0)),
      tempShift: Math.round(clamp(obj.tempShift, -26, 26, 0)),
      tintShift: Math.round(clamp(obj.tintShift, -22, 22, 0)),
      skinProtect: Math.round(clamp(obj.skinProtect, 0, 1, 0.78) * 100) / 100,
      shadowLift: Math.round(clamp(obj.shadowLift, 0, 26, 10)),
      highlightRolloff: Math.round(clamp(obj.highlightRolloff, 0, 1, 0.55) * 100) / 100,
      chromeDepth: Math.round(clamp(obj.chromeDepth, 0, 0.9, 0) * 100) / 100,
      chromeBlue: Math.round(clamp(obj.chromeBlue, 0, 0.9, 0) * 100) / 100,
      splitShadowA: Math.round(clamp(obj.splitShadowA, -14, 14, 0) * 10) / 10,
      splitShadowB: Math.round(clamp(obj.splitShadowB, -14, 14, 0) * 10) / 10,
      splitHighA: Math.round(clamp(obj.splitHighA, -14, 14, 0) * 10) / 10,
      splitHighB: Math.round(clamp(obj.splitHighB, -14, 14, 0) * 10) / 10,
      bloom: Math.round(clamp(obj.bloom, 0, 0.65, 0.12) * 100) / 100,
      vignette: Math.round(clamp(obj.vignette, 0, 0.55, 0.18) * 100) / 100,
      grain: Math.round(clamp(obj.grain, 0, 0.5, 0.14) * 100) / 100,
      lightLeak: Math.round(clamp(obj.lightLeak, 0, 0.45, 0) * 100) / 100,
      chromaAb: Math.round(clamp(obj.chromaAb, 0, 0.35, 0) * 100) / 100,
      anamorphic: Boolean(obj.anamorphic),
      dateStamp: Boolean(obj.dateStamp),
      zoneLocks,
      hsl,
      curvePoints
    };
  }

  function capturePhotoBase64(srcCanvas, maxDim) {
    if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) return '';
    const limit = maxDim || 384;
    const scale = Math.min(1, limit / Math.max(srcCanvas.width, srcCanvas.height));
    const w = Math.max(1, Math.round(srcCanvas.width * scale));
    const h = Math.max(1, Math.round(srcCanvas.height * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(srcCanvas, 0, 0, w, h);
    const dataUrl = c.toDataURL('image/jpeg', 0.72);
    return dataUrl.replace(/^data:image\/jpeg;base64,/, '');
  }

  function parseJsonFromText(text) {
    const cleaned = String(text || '')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    return JSON.parse(cleaned);
  }

  function buildUserText(prompt, currentPresetId, variation) {
    return [
      `用户调色需求：「${prompt}」`,
      `当前参考基底：${currentPresetId || 'fuji-classic-neg'}`,
      variation
        ? '请给出与常见方案有显著区分的一版全新艺术诠释（切换不同基底或冷暖反差方向）。'
        : '请结合画面内容一步到位生成高级耐看的胶片初版调色参数。'
    ].join('\n');
  }

  const REMOTE_CLOUD_API = 'https://filmlab-atelier.netlify.app/api/ai-grade';

  function getCloudEndpoint() {
    const host = global.location && global.location.hostname;
    if (host === 'filmlab-atelier.netlify.app' || host === 'localhost' || host === '127.0.0.1') {
      return '/api/ai-grade';
    }
    return REMOTE_CLOUD_API;
  }

  async function callCloudGateway(opts) {
    const payload = JSON.stringify({
      prompt: opts.prompt,
      imageBase64: opts.imageBase64,
      currentPresetId: opts.currentPresetId,
      variation: Boolean(opts.variation)
    });

    const primaryUrl = getCloudEndpoint();
    let res = await fetch(primaryUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload
    });

    if (res.status === 404 && primaryUrl === '/api/ai-grade') {
      res = await fetch(REMOTE_CLOUD_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload
      });
    }

    if (res.status === 429) {
      throw new Error('请求过于频繁，请稍候几秒再试，或在「API 设置」中使用个人 Key。');
    }
    if (res.status === 404) {
      throw new Error('当前环境未启用云端 /api/ai-grade，请点击「API 设置」配置个人 API Key。');
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data || !data.recipe) {
      throw new Error((data && data.error) || `云端 AI 响应异常 (${res.status})`);
    }
    return {
      recipe: sanitizeRecipe(data.recipe),
      model: data.model || 'cloud-gateway',
      provider: 'cloud'
    };
  }

  async function callDirectGemini(cfg, opts) {
    if (!cfg.apiKey) {
      throw new Error('请先在「API 设置」中填写 Google Gemini API Key。');
    }
    const model = (cfg.model || 'gemini-2.5-flash').replace(/^models\//, '');
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const userText = buildUserText(opts.prompt, opts.currentPresetId, opts.variation);
    const parts = [];
    if (cfg.sendVision && opts.imageBase64) {
      parts.push({ inline_data: { mime_type: 'image/jpeg', data: opts.imageBase64 } });
    }
    parts.push({ text: userText });

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: opts.variation ? 0.85 : 0.45
        }
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = (data && data.error && data.error.message) || `Gemini API 错误 (${res.status})`;
      throw new Error(msg);
    }

    const text =
      data &&
      data.candidates &&
      data.candidates[0] &&
      data.candidates[0].content &&
      Array.isArray(data.candidates[0].content.parts)
        ? data.candidates[0].content.parts.map((p) => p.text || '').join('\n')
        : '';

    if (!text.trim()) throw new Error('Gemini 未返回有效调色数据');
    return {
      recipe: sanitizeRecipe(parseJsonFromText(text)),
      model,
      provider: 'gemini'
    };
  }

  async function callOpenAICompatible(cfg, opts) {
    if (!cfg.apiKey || !cfg.baseUrl) {
      throw new Error('请先在「API 设置」中填写兼容接口 Base URL 与 API Key。');
    }
    const endpoint = cfg.baseUrl.replace(/\/+$/, '') + '/chat/completions';
    const model = cfg.model || 'gpt-4o-mini';
    const userText = buildUserText(opts.prompt, opts.currentPresetId, opts.variation);

    const doFetch = async (withImage) => {
      const userContent =
        withImage && opts.imageBase64
          ? [
              { type: 'text', text: userText },
              {
                type: 'image_url',
                image_url: { url: `data:image/jpeg;base64,${opts.imageBase64}`, detail: 'low' }
              }
            ]
          : userText;

      return fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`
        },
        body: JSON.stringify({
          model,
          temperature: opts.variation ? 0.85 : 0.45,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_INSTRUCTION },
            { role: 'user', content: userContent }
          ]
        })
      });
    };

    let res = await doFetch(Boolean(cfg.sendVision && opts.imageBase64));
    let data = await res.json().catch(() => ({}));

    // Auto-fallback to text-only if the endpoint/model doesn't support vision (e.g., deepseek-chat)
    if (!res.ok && (res.status === 400 || res.status === 422) && cfg.sendVision && opts.imageBase64) {
      const errMsg = JSON.stringify(data || '');
      if (/image|vision|multimodal|content|type/i.test(errMsg)) {
        res = await doFetch(false);
        data = await res.json().catch(() => ({}));
      }
    }

    if (!res.ok) {
      const msg = (data && data.error && data.error.message) || `接口错误 (${res.status})`;
      throw new Error(msg);
    }

    const content =
      data &&
      data.choices &&
      data.choices[0] &&
      data.choices[0].message &&
      data.choices[0].message.content;

    if (!content) throw new Error('模型未返回有效调色 JSON');
    return {
      recipe: sanitizeRecipe(parseJsonFromText(content)),
      model,
      provider: 'openai'
    };
  }

  async function requestGrade({ prompt, srcCanvas, currentPresetId, variation }) {
    const cleanPrompt = String(prompt || '').trim().slice(0, 300);
    if (!cleanPrompt) {
      throw new Error('请先输入一句话描述你想要的画面氛围');
    }

    const cfg = loadConfig();
    const imageBase64 = capturePhotoBase64(srcCanvas, 384);
    const opts = {
      prompt: cleanPrompt,
      imageBase64,
      currentPresetId,
      variation: Boolean(variation)
    };

    if (cfg.provider === 'gemini') return callDirectGemini(cfg, opts);
    if (cfg.provider === 'openai') return callOpenAICompatible(cfg, opts);
    return callCloudGateway(opts);
  }

  FilmLab.AIColorist = {
    DEFAULT_CONFIG,
    QUICK_PROMPTS,
    loadConfig,
    saveConfig,
    resetConfig,
    capturePhotoBase64,
    sanitizeRecipe,
    requestGrade
  };
})(window);
