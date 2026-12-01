import type { Config, Context } from '@netlify/functions';
import { GoogleGenAI } from '@google/genai';

export const config: Config = {
  path: '/api/ai-grade',
  method: ['POST', 'OPTIONS'],
  rateLimit: {
    action: 'rate_limit',
    aggregateBy: 'ip',
    windowSize: 60,
    windowLimit: 12,
  },
};

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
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
  'leica-monochrom',
]);

const HUE_KEYS = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue'] as const;
const CURVE_CHANNELS = ['master', 'r', 'g', 'b'] as const;

const SYSTEM_INSTRUCTION = `你是 FilmLab Atelier 3.0 的首席胶片色彩科学家与电影调色导演。
用户会给你一句话（中文或英文），描述他们希望在这张照片上实现的调色风格、情绪与光影质感，并附带当前原片的缩略图（如提供）。
请你像专业摄影师一样观察画面（曝光明暗、肤色、高光光源、暗部色彩倾向、植被/天空/霓虹灯元素），结合用户的一句话要求，输出一套严格符合 FilmLab 色彩引擎格式的纯 JSON 初始调色配方。

【12 款可选胶片基底 presetId（必须严格从以下 12 个 ID 中选择其一）】
1. "wong-kar-wai" — 王家卫青橙港风：深邃祖母绿青暗部 + 暖琥珀高光，适合夜景/港风/复古情绪
2. "fuji-classic-neg" — 富士 Classic Neg (NC)：经典负片，奶油微暖高光 + 冷青绿暗部，红棕故事感
3. "cinestill-800t" — CineStill 800T 夜色：除碳电影钨丝灯卷，冷蓝暗部 + 霓虹红琥珀晕染
4. "japanese-airy" — 日系空气清透：滨田英明风格，高明度低反差，通透青蓝空气感
5. "polaroid-sx70" — 宝丽来 SX-70 拍立得：复古松石绿暗部 + 奶黄日光高光，温柔记忆感
6. "hasselblad-natural" — 哈苏自然大师色：中画幅立体微反差、自然高级肤色与通透层次
7. "fuji-classic-chrome" — 富士 Classic Chrome：克制低饱和纪实青灰，新闻杂志街拍
8. "french-cream" — 法式珍珠奶油：珍珠象牙高光 + 柔粉香槟中间调，通透干净人像
9. "ricoh-positive" — 理光 GR 正片：硬朗高反差深蓝街头扫街正片
10. "fuji-eterna" — 富士 Eterna 电影柔调：院线宽容度，柔和低对比灰绿暗部，适合叙事氛围
11. "morandi-sage" — 莫兰迪胶片绿：文艺片鼠尾草灰绿，亚麻米白高光，静谧油画感
12. "leica-monochrom" — 徕卡银盐黑白：高反差银盐灰阶（仅当用户需要黑白/单色时使用）

【必须返回的纯 JSON 结构（不要 Markdown 代码块，不要任何多余解释文字）】
{
  "title": "4到12个汉字的诗意配方名称，如：雨夜翠影港风",
  "rationale": "1到2句简洁中文，说明针对当前照片光线与色彩所做的关键胶片调色决策",
  "presetId": "12个presetId之一",
  "blendPresetId": "用于双胶片混调的第二款presetId（12个之一）",
  "blendMix": 0.0到0.65之间小数（不需要混调时设为0）,
  "mode": "v2",
  "strength": 0.45到1.0之间小数,
  "exposure": -1.2到1.2之间小数（曝光补偿EV）,
  "contrastAdjust": -32到32之间整数,
  "saturationAdjust": -42到42之间整数,
  "tempShift": -26到26之间整数（负冷蓝/正暖黄）,
  "tintShift": -22到22之间整数（负偏绿/正偏品红）,
  "skinProtect": 0.0到1.0之间小数（人像建议0.75-0.92，纯风光或强烈青橙风格可适当降低）,
  "shadowLift": 0到26之间整数（胶片黑场抬升，营造空气感或复古哑光黑）,
  "highlightRolloff": 0.0到1.0之间小数（高光胶片感柔和滚降）,
  "chromeDepth": 0.0到0.9之间小数（富士色彩浓郁度）,
  "chromeBlue": 0.0到0.9之间小数（天空/冷调铬蓝压深）,
  "splitShadowA": -14到14之间小数（LAB a轴：负=青绿暗部，正=品红暗部）,
  "splitShadowB": -14到14之间小数（LAB b轴：负=冷蓝暗部，正=暖黄暗部）,
  "splitHighA": -14到14之间小数（高光红绿倾向）,
  "splitHighB": -14到14之间小数（高光黄蓝倾向，正=奶油暖高光）,
  "bloom": 0.0到0.65之间小数（黑柔高光漫射光晕）,
  "vignette": 0.0到0.55之间小数（镜头暗角）,
  "grain": 0.0到0.5之间小数（银盐颗粒）,
  "lightLeak": 0.0到0.45之间小数（35mm漏光，仅复古/情绪需求时开启）,
  "chromaAb": 0.0到0.35之间小数（老镜头边缘色散）,
  "anamorphic": false或true（仅明确需要电影宽银幕黑边时为true）,
  "dateStamp": false或true（仅复古拍立得/怀旧胶片需求时为true）,
  "zoneLocks": { "shadows": true, "midtones": true, "highlights": true, "contrast": true },
  "hsl": {
    "red": { "h": -25..25, "s": -45..45, "l": -35..35 },
    "orange": { "h": -25..25, "s": -45..45, "l": -35..35 },
    "yellow": { "h": -25..25, "s": -45..45, "l": -35..35 },
    "green": { "h": -25..25, "s": -45..45, "l": -35..35 },
    "cyan": { "h": -25..25, "s": -45..45, "l": -35..35 },
    "blue": { "h": -25..25, "s": -45..45, "l": -35..35 }
  },
  "curvePoints": {
    "master": [{"x": 0, "y": 0}, {"x": 0.25, "y": 0.23}, {"x": 0.75, "y": 0.77}, {"x": 1, "y": 1}],
    "r": [{"x": 0, "y": 0}, {"x": 1, "y": 1}],
    "g": [{"x": 0, "y": 0}, {"x": 1, "y": 1}],
    "b": [{"x": 0, "y": 0}, {"x": 1, "y": 1}]
  }
}

注意：curvePoints 的每个通道必须是 2 到 5 个 {"x": ..., "y": ...} 对象构成的数组，x 严格递增，起点 x=0 (y在0~0.18)，终点 x=1 (y在0.82~1)。请确保画面自然耐看、富有高级胶片摄影审美，避免过度失真。`;

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeCurveChannel(raw: unknown): Array<{ x: number; y: number }> {
  const identity = [
    { x: 0, y: 0 },
    { x: 1, y: 1 },
  ];
  if (!Array.isArray(raw) || raw.length < 2) return identity;

  const parsed: Array<{ x: number; y: number }> = [];
  for (const pt of raw.slice(0, 5)) {
    let px: unknown;
    let py: unknown;
    if (Array.isArray(pt) && pt.length >= 2) {
      px = pt[0];
      py = pt[1];
    } else if (pt && typeof pt === 'object') {
      px = (pt as Record<string, unknown>).x;
      py = (pt as Record<string, unknown>).y;
    }
    const x = Number(px);
    const y = Number(py);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      parsed.push({
        x: Math.max(0, Math.min(1, x)),
        y: Math.max(0, Math.min(1, y)),
      });
    }
  }

  if (parsed.length < 2) return identity;
  parsed.sort((a, b) => a.x - b.x);

  // Force start at x=0 and end at x=1 with bounded endpoints
  parsed[0] = { x: 0, y: Math.max(0, Math.min(0.18, parsed[0].y)) };
  const lastIdx = parsed.length - 1;
  parsed[lastIdx] = { x: 1, y: Math.max(0.82, Math.min(1, parsed[lastIdx].y)) };

  // Deduplicate / enforce strict monotonic x with >= 0.04 gap
  const clean: Array<{ x: number; y: number }> = [parsed[0]];
  for (let i = 1; i < lastIdx; i++) {
    const prev = clean[clean.length - 1];
    const cur = parsed[i];
    if (cur.x >= prev.x + 0.04 && cur.x <= 0.96) {
      clean.push({
        x: Math.round(cur.x * 1000) / 1000,
        y: Math.round(cur.y * 1000) / 1000,
      });
    }
  }
  clean.push({
    x: 1,
    y: Math.round(parsed[lastIdx].y * 1000) / 1000,
  });

  return clean.length >= 2 ? clean : identity;
}

function sanitizeRecipe(raw: unknown) {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const presetId =
    typeof obj.presetId === 'string' && VALID_PRESETS.has(obj.presetId)
      ? obj.presetId
      : 'fuji-classic-neg';
  const blendPresetId =
    typeof obj.blendPresetId === 'string' && VALID_PRESETS.has(obj.blendPresetId)
      ? obj.blendPresetId
      : 'cinestill-800t';

  const rawTitle = typeof obj.title === 'string' ? obj.title.trim() : '';
  const title = rawTitle ? rawTitle.slice(0, 24) : 'AI 胶片初版调色';

  const rawRationale = typeof obj.rationale === 'string' ? obj.rationale.trim() : '';
  const rationale = rawRationale
    ? rawRationale.slice(0, 180)
    : '已根据画面光线与文字描述自动匹配胶片基底、曝光影调与色彩分离。';

  const rawLocks =
    obj.zoneLocks && typeof obj.zoneLocks === 'object'
      ? (obj.zoneLocks as Record<string, unknown>)
      : {};
  const zoneLocks = {
    shadows: rawLocks.shadows !== false,
    midtones: rawLocks.midtones !== false,
    highlights: rawLocks.highlights !== false,
    contrast: rawLocks.contrast !== false,
  };

  const rawHsl =
    obj.hsl && typeof obj.hsl === 'object' ? (obj.hsl as Record<string, unknown>) : {};
  const hsl: Record<string, { h: number; s: number; l: number }> = {};
  for (const k of HUE_KEYS) {
    const ch =
      rawHsl[k] && typeof rawHsl[k] === 'object'
        ? (rawHsl[k] as Record<string, unknown>)
        : {};
    hsl[k] = {
      h: Math.round(clamp(ch.h, -25, 25, 0)),
      s: Math.round(clamp(ch.s, -45, 45, 0)),
      l: Math.round(clamp(ch.l, -35, 35, 0)),
    };
  }

  const rawCurves =
    obj.curvePoints && typeof obj.curvePoints === 'object'
      ? (obj.curvePoints as Record<string, unknown>)
      : {};
  const curvePoints: Record<string, Array<{ x: number; y: number }>> = {};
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
    curvePoints,
  };
}

function parseJsonFromModelText(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

export default async (req: Request, _context: Context) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return Response.json({ error: 'Method not allowed' }, { status: 405, headers: CORS_HEADERS });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== 'object') {
      return Response.json({ error: '请求格式无效' }, { status: 400, headers: CORS_HEADERS });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return Response.json({ error: 'JSON 请求体解析失败' }, { status: 400, headers: CORS_HEADERS });
  }

  const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!rawPrompt) {
    return Response.json({ error: '请先输入一句话描述你想要的画面氛围' }, { status: 400, headers: CORS_HEADERS });
  }
  const prompt = rawPrompt.slice(0, 300);

  const currentPresetId =
    typeof body.currentPresetId === 'string' && VALID_PRESETS.has(body.currentPresetId)
      ? body.currentPresetId
      : 'fuji-classic-neg';
  const variation = Boolean(body.variation);

  let imageBase64 = '';
  if (typeof body.imageBase64 === 'string') {
    const stripped = body.imageBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
    if (stripped.length > 100 && stripped.length < 550000 && /^[A-Za-z0-9+/=]+$/.test(stripped)) {
      imageBase64 = stripped;
    }
  }

  if (!process.env.GEMINI_API_KEY && !process.env.GOOGLE_GEMINI_BASE_URL) {
    return Response.json(
      { error: '云端 AI 网关未激活，请点击「API 设置」填入自己的 Gemini / OpenAI API Key。' },
      { status: 503, headers: CORS_HEADERS }
    );
  }

  const userText = [
    `用户调色需求：「${prompt}」`,
    `当前参考基底：${currentPresetId}`,
    variation
      ? '请给出与常见默认方案明显不同的一版艺术诠释（可以尝试不同的胶片基底、冷暖倾向或反差曲线），带来新鲜惊喜感。'
      : '请结合原片画面光线与构图内容，一步到位调出耐看高级的初版胶片成片参数。',
  ].join('\n');

  const contents = imageBase64
    ? [
        { inlineData: { mimeType: 'image/jpeg', data: imageBase64 } },
        { text: userText },
      ]
    : userText;

  try {
    const ai = new GoogleGenAI({});
    const modelsToTry = ['gemini-3.8-flash', 'gemini-3.5-flash'];
    let lastError: unknown = null;

    for (const model of modelsToTry) {
      try {
        const result = await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            temperature: variation ? 0.85 : 0.45,
          },
        });

        const text = result.text || '';
        if (!text.trim()) {
          throw new Error('模型返回空响应');
        }

        const parsedJson = parseJsonFromModelText(text);
        const recipe = sanitizeRecipe(parsedJson);
        return Response.json({ ok: true, model, recipe }, { headers: CORS_HEADERS });
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isModelIssue = /model|not found|unsupported|404/i.test(msg);
        if (!isModelIssue || model === modelsToTry[modelsToTry.length - 1]) {
          break;
        }
      }
    }

    const msg = lastError instanceof Error ? lastError.message : 'AI 调色生成失败';
    return Response.json(
      { error: `AI 调色暂时不可用：${msg.slice(0, 120)}` },
      { status: 500, headers: CORS_HEADERS }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI 服务异常';
    return Response.json(
      { error: `AI 服务请求失败：${msg.slice(0, 120)}` },
      { status: 500, headers: CORS_HEADERS }
    );
  }
};
