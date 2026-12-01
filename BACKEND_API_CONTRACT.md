# FilmLab Atelier — 前后端接口契约与 GPT 后端交接清单

> 本文档面向接手后端开发与优化的 **GPT 工程助手**。
> **当前边界状态**：本次前端优化仅修改了 `public/` 目录下的静态资源，**未改动**任何后端文件（`netlify/functions/ai-grade.mts`、`netlify.toml`、`package.json`），且前端保持与现有云端接口 100% 协议兼容。

---

## 1. 现有端点与调用链路（Frontend Reference）

前端调用模块位于 `public/js/ai-colorist.js`（`FilmLab.AIColorist`），支持 3 种模式，默认模式为 `cloud`：

1. **云端网关模式（默认，`provider === "cloud"`）**
   - 同源主机（`filmlab-atelier.netlify.app`、`localhost`、`127.0.0.1`）请求：`POST /api/ai-grade`
   - 跨站托管（如 GitHub Pages）或本地纯静态 `404` 降级请求：`POST https://filmlab-atelier.netlify.app/api/ai-grade`
2. **自定义 Gemini BYOK（`provider === "gemini"`）**：浏览器直连 Google Generative Language API
3. **自定义 OpenAI / DeepSeek 兼容接口（`provider === "openai"`）**：浏览器直连用户指定的 `<baseUrl>/chat/completions`

对应 Netlify Function 入口为：`netlify/functions/ai-grade.mts`（配置路由 `path: "/api/ai-grade"`，`method: ["POST", "OPTIONS"]`，当前 `rateLimit`: IP 维度 60s 内 12 次）。

---

## 2. `POST /api/ai-grade` 接口契约

### 2.1 CORS 预检（`OPTIONS`）
返回 `204 No Content`，至少包含以下响应头：
- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: POST, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type`

### 2.2 请求体（`application/json`）

```json
{
  "prompt": "雨夜王家卫电影感，暗部带祖母绿青调，高光微暖琥珀，保留通透肤色",
  "imageBase64": "<可选，纯 Base64 字符串或 data:image/*;base64,... 前缀，长边<=384px JPEG>",
  "currentPresetId": "fuji-classic-neg",
  "variation": false
}
```

| 字段 | 类型 | 必填 | 约束与说明 |
| :--- | :--- | :--- | :--- |
| `prompt` | `string` | 是 | 去空白后非空，前端与服务端均截断至最多 `300` 字符 |
| `imageBase64` | `string` | 否 | 前端通过 `capturePhotoBase64(srcCanvas, 384)` 导出 JPEG（quality `0.72`），去掉 `data:image/...;base64,` 前缀后需符合 Base64 校验且长度 `< 550000` |
| `currentPresetId` | `string` | 否 | 必须在 12 个合法胶片 ID 集合内，否则回落到 `"fuji-classic-neg"` |
| `variation` | `boolean` | 否 | `true` 时表示用户点击「再换一版」，期望更高探索温度与差异化诠释 |

### 2.3 成功响应（`200 OK`, `application/json`）

```json
{
  "ok": true,
  "model": "gpt-4.1-mini",
  "recipe": { ... }
}
```

> 前端严格读取 `data.recipe`（见 `public/js/ai-colorist.js` 第 340 行 `if (!res.ok || !data || !data.recipe)`）与可选字段 `data.model`。

### 2.4 `recipe` 完整字段 Schema 与前端清洗规则

后端应返回完整合法的 `recipe` 对象（前端 `AIColorist.sanitizeRecipe` 与 `app.js` `applyAiRecipe` 会对其做二次范围夹紧与兜底）：

| 字段 | 类型 | 范围 / 枚举 | 默认 / 兜底 | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| `title` | `string` | 非空，最多 24 字符 | `"AI 胶片初版调色"` | 4–12 汉字诗意配方名 |
| `rationale` | `string` | 非空，最多 180 字符 | 自动说明 | 1–2 句中文调色决策理由，展示在 `.ai-rationale-bar` |
| `presetId` | `string` | 12 选 1（见下表） | `"fuji-classic-neg"` | 主胶片基底 ID |
| `blendPresetId` | `string` | 12 选 1（见下表） | `"cinestill-800t"` | 双胶片混调第二基底 ID |
| `blendMix` | `number` | `0.0 .. 0.65` | `0` | 混调比例（不混调时为 `0`） |
| `mode` | `string` | `"v1"` \| `"v2"` | `"v2"` | 调色引擎版本（推荐 `"v2"`） |
| `strength` | `number` | `0.45 .. 1.0` | `0.85` | 滤镜强度 |
| `exposure` | `number` | `-1.2 .. 1.2`（步长 `0.05`） | `0` | 曝光补偿 EV |
| `contrastAdjust` | `integer` | `-32 .. 32` | `0` | 反差微调 |
| `saturationAdjust` | `integer` | `-42 .. 42` | `0` | 全局饱和度 |
| `tempShift` | `integer` | `-26 .. 26` | `0` | 色温偏移（负冷蓝 / 正暖黄） |
| `tintShift` | `integer` | `-22 .. 22` | `0` | 绿品偏移 Tint（负偏绿 / 正品红） |
| `skinProtect` | `number` | `0.0 .. 1.0` | `0.78` | YCbCr 肤色保护权重 |
| `shadowLift` | `integer` | `0 .. 26` | `10` | 胶片黑场抬升 |
| `highlightRolloff` | `number` | `0.0 .. 1.0` | `0.55` | 高光柔和滚降 |
| `chromeDepth` | `number` | `0.0 .. 0.9` | `0` | 富士色彩浓郁 Chrome |
| `chromeBlue` | `number` | `0.0 .. 0.9` | `0` | 天空铬蓝 |
| `splitShadowA` | `number` | `-14.0 .. 14.0` | `0` | 分离色调阴影 Lab `a*` |
| `splitShadowB` | `number` | `-14.0 .. 14.0` | `0` | 分离色调阴影 Lab `b*` |
| `splitHighA` | `number` | `-14.0 .. 14.0` | `0` | 分离色调高光 Lab `a*` |
| `splitHighB` | `number` | `-14.0 .. 14.0` | `0` | 分离色调高光 Lab `b*` |
| `bloom` | `number` | `0.0 .. 0.65` | `0.12` | 黑柔高光光晕 |
| `vignette` | `number` | `0.0 .. 0.55` | `0.18` | 镜头暗角 |
| `grain` | `number` | `0.0 .. 0.5` | `0.14` | 银盐颗粒 |
| `lightLeak` | `number` | `0.0 .. 0.45` | `0` | 35mm 漏光 |
| `chromaAb` | `number` | `0.0 .. 0.35` | `0` | 老镜头边缘色散 |
| `anamorphic` | `boolean` | `true` \| `false` | `false` | 2.39:1 宽银幕黑边 |
| `dateStamp` | `boolean` | `true` \| `false` | `false` | 胶片日期印记 |
| `zoneLocks` | `object` | `{ shadows, midtones, highlights, contrast }` 各 `boolean` | 全 `true` | 参考图选择性迁移通道锁 |
| `hsl` | `object` | `red`, `orange`, `yellow`, `green`, `cyan`, `blue` 各含 `{ h: -25..25, s: -45..45, l: -35..35 }` | 全 `0` | 六色相精修矩阵 |
| `curvePoints` | `object` | `master`, `r`, `g`, `b` 各为 2–5 个 `{ x, y }` 点 | `[{x:0,y:0},{x:1,y:1}]` | `x` 严格递增且间隔 `>= 0.04`，起点 `x=0 (y<=0.18)`，终点 `x=1 (y>=0.82)` |

#### 12 个合法 `presetId` 枚举
- `wong-kar-wai`（王家卫青橙港风）
- `fuji-classic-neg`（富士 Classic Neg NC）
- `cinestill-800t`（CineStill 800T 夜色）
- `japanese-airy`（日系空气清透）
- `polaroid-sx70`（宝丽来 SX-70 拍立得）
- `hasselblad-natural`（哈苏自然大师色）
- `fuji-classic-chrome`（富士 Classic Chrome）
- `french-cream`（法式珍珠奶油）
- `ricoh-positive`（理光 GR 正片）
- `fuji-eterna`（富士 Eterna 电影柔调）
- `morandi-sage`（莫兰迪胶片绿）
- `leica-monochrom`（徕卡银盐黑白）

### 2.5 错误响应与前端联动

返回 `{ "error": "<中文可读提示>" }`：
- `400`：请求体无效或 `prompt` 为空 -> 前端 Toast 展示 `data.error`
- `405`：非 `POST`/`OPTIONS`
- `429`：触发限流 -> 前端展示「请求过于频繁，请稍候几秒再试…」
- `404` / `503`：云端网关未配置 Key/未启用 -> 前端提示后会在 `450ms` 后自动打开「API 设置」弹窗引导用户填写个人 Key
- `500`：上游模型调用失败 -> 前端展示 `data.error`

---

## 3. 交给 GPT 的后端优化任务清单（Backlog）

1. **迁移 / 扩展 OpenAI GPT 视觉模型网关（`netlify/functions/ai-grade.mts` & `package.json`）**
   - 接入 OpenAI 官方 SDK（或 REST `responses` / `chat.completions`）作为默认/主通道，支持 `OPENAI_API_KEY`（可选 `OPENAI_BASE_URL`、`OPENAI_MODEL` 如 `gpt-4.1-mini` / `gpt-4o-mini`），并保留 Gemini 环境变量作为自动降级备份。
   - 使用 **Structured Outputs (`strict: true` JSON Schema)** 强制约束 30+ 参数、`presetId` 枚举与 `curvePoints` 结构，替代纯提示词 JSON 约束，彻底消除偶发截断或非 JSON 回复。
2. **输入校验与安全加固**
   - 在解码或转发 `imageBase64` 前校验魔数头部（JPEG `0xFF 0xD8` / PNG / WebP），拒绝非法载荷。
   - 为上游模型请求添加超时控制（`AbortController`）与结构化日志（记录耗时、模型名、是否带图、错误类型，脱敏 `prompt` 与 Key）。
3. **可选能力扩展（需同步前端时再协商）**
   - **配方云端分享短链**：`POST /api/recipes` & `GET /api/recipes/:id`（如借助 Netlify Blobs），支持生成可分享的胶片配方 URL。
   - **批量 / 多方案一次生成**：增加可选参数 `count` 一次返回 A/B/C/D 4 套配方，直连前端四宫格比稿台。
   - **单元测试**：补充针对 `sanitizeRecipe`、`sanitizeCurveChannel` 与边界输入（`400`/`429`/`503`/超时）的自动化测试。

---

## 4. 前端便携配方 JSON 与 `#r=` 分享协议（v4.2）

前端在无后端状态下新增了本地会话自动记忆（`localStorage['filmlab_atelier_session_v4']`）、便携 `.json` 导入导出与 URL Hash (`#r=<base64url>`) 分享链接。若 GPT 后续需要实现 `/api/recipes` 云端短链或配方收藏同步，可直接复用以下标准数据结构：

```json
{
  "v": 1,
  "presetId": "wong-kar-wai",
  "title": "雨夜翠影港风",
  "params": {
    "mode": "v2",
    "strength": 0.85,
    "exposure": 0,
    "contrastAdjust": 0,
    "saturationAdjust": 0,
    "tempShift": 0,
    "tintShift": 0,
    "skinProtect": 0.78,
    "shadowLift": 10,
    "highlightRolloff": 0.55,
    "bloom": 0.12,
    "vignette": 0.18,
    "grain": 0.14,
    "chromeDepth": 0,
    "chromeBlue": 0,
    "hsl": {
      "red": { "h": 0, "s": 0, "l": 0 },
      "orange": { "h": 0, "s": 0, "l": 0 },
      "yellow": { "h": 0, "s": 0, "l": 0 },
      "green": { "h": 0, "s": 0, "l": 0 },
      "cyan": { "h": 0, "s": 0, "l": 0 },
      "blue": { "h": 0, "s": 0, "l": 0 }
    },
    "zoneLocks": { "shadows": true, "midtones": true, "highlights": true, "contrast": true },
    "curvePoints": {
      "master": [{ "x": 0, "y": 0 }, { "x": 1, "y": 1 }],
      "r": [{ "x": 0, "y": 0 }, { "x": 1, "y": 1 }],
      "g": [{ "x": 0, "y": 0 }, { "x": 1, "y": 1 }],
      "b": [{ "x": 0, "y": 0 }, { "x": 1, "y": 1 }]
    },
    "blendPresetId": "cinestill-800t",
    "blendMix": 0,
    "splitShadowA": 0,
    "splitShadowB": 0,
    "splitHighA": 0,
    "splitHighB": 0,
    "lightLeak": 0,
    "chromaAb": 0,
    "anamorphic": false,
    "dateStamp": false
  }
}
```

- **Hash 编码规则**：对上述 JSON 进行 UTF-8 `TextEncoder` 编码后转为 Base64URL（`+` → `-`、`/` → `_`，去除尾部 `=`），拼接至 `#r=<token>`。
- **手动滑块范围（与 AI 推荐范围略有放宽）**：`strength ∈ [0, 1]`、`exposure ∈ [-1.5, 1.5]`、`contrastAdjust ∈ [-40, 40]`、`saturationAdjust ∈ [-50, 50]`、`tempShift/tintShift ∈ [-30, 30]`、`shadowLift ∈ [0, 30]`、`split* ∈ [-18, 18]`、`hsl.h ∈ [-30, 30]`、`hsl.s ∈ [-60, 60]`、`hsl.l ∈ [-50, 50]`、`curvePoints` 每通道 2–9 个控制点。
