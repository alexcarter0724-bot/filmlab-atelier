# FilmLab Atelier 3.0

**FilmLab Atelier 3.0** 是一款以 **White Liquid Glass 2.0（白色液态玻璃）** 为交互美学的 Web 端胶片色彩逆向提取与光学调色工坊，支持：

- **AI 一句话识图调初版**：输入一句话风格描述，AI 自动结合当前原片光线与色彩生成完整胶片基底、四通道样条曲线、HSL、分离色调与光学暗房参数。
  - **免配置云端 AI（默认）**：由 Netlify Functions (`/api/ai-grade`) + Netlify AI Gateway 驱动，已开启跨域 CORS 支持，部署在 GitHub Pages 上也可直接使用。
  - **自定义 API Key（BYOK）**：支持填入个人 Google Gemini API 或 OpenAI / DeepSeek / 兼容接口（Base URL + Key + Model），仅保存在本地浏览器 `localStorage`。
- **12 款实拍参考胶片基底 & 实时底片坞**：支持王家卫青橙港风、富士 Classic Neg / Classic Chrome / Eterna、CineStill 800T、日系空气清透、宝丽来 SX-70、哈苏自然大师色、法式珍珠奶油、理光 GR 正片、莫兰迪胶片绿、徕卡银盐黑白。
- **专业光学示波器与四宫格比稿**：RGB 直方图 / 3D LUT 色彩星云、三区间比例色卡、YCbCr 肤色保护、6 色相 HSL、双胶片混调、标准 `17³ / 33³` `.cube` 3D LUT 导出及 5 款装裱海报高清导出。

## 在线预览

- **Netlify 主站（含云端 AI Serverless Function）**：https://filmlab-atelier.netlify.app

## GitHub Pages 自动部署

本仓库已内置 [deploy-pages.yml](.github/workflows/deploy-pages.yml)：

1. 推送代码到 GitHub 仓库的 `main` 分支。
2. 在 GitHub 仓库进入 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。
3. Action 会自动将 `public/` 目录发布为静态网站；页面内的云端 AI 调色会自动跨域调用 `https://filmlab-atelier.netlify.app/api/ai-grade`，或点击页面中的 **`API`** 按钮使用个人 Key。
