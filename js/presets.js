/**
 * FilmLab AI - Curated 12 Cinema & Analog Film Recipes + Real Photography Loader
 * Uses authentic, high-resolution photographs loaded from FilmLab.PhotoAssets.
 */
(function (global) {
  'use strict';

  const FilmLab = (global.FilmLab = global.FilmLab || {});

  const PRESET_CATEGORIES = [
    { id: 'all', label: '全部' },
    { id: 'cinema', label: '电影感' },
    { id: 'japanese', label: '日系氛围' },
    { id: 'street', label: '街头纪实' },
    { id: 'mono', label: '黑白银盐' }
  ];

  const DEMO_SCENES = [
    { id: 'sequoia',    label: 'Sequoia 红杉', fullName: 'macOS Sequoia 红杉晨曦壁纸' },
    { id: 'sonoma',     label: 'Sonoma 山谷',  fullName: 'macOS Sonoma 葡萄园山谷壁纸' },
    { id: 'goldengate', label: '金门日落',      fullName: 'macOS 金门大桥海岸日落壁纸' },
    { id: 'dubai',      label: '迪拜暮光',      fullName: 'macOS 迪拜天际线暮光壁纸' }
  ];

  const FILM_PRESETS = [
    {
      id: 'wong-kar-wai',
      category: 'cinema',
      name: '王家卫青橙港风',
      subtitle: 'Wong Kar-wai Teal & Amber',
      tag: '90s 港片霓虹',
      swatchGradient: 'linear-gradient(180deg, #F5C66E 0%, #2D8A82 55%, #09262A 100%)',
      description: '深邃祖母绿青暗部与暖琥珀高光碰撞，复刻 90 年代港片胶片夜色氛围。',
      lutTitle: 'FilmLab_WongKarWai_TealAmber',
      profile: {
        contrast: 0.30,
        satScale: 1.08,
        shadowTint: [-5.2, -3.2],
        highlightTint: [2.2, 5.5]
      }
    },
    {
      id: 'fuji-classic-neg',
      category: 'japanese',
      name: '富士 Classic Neg (NC)',
      subtitle: 'Fujifilm Classic Negative',
      tag: '经典负片',
      swatchGradient: 'linear-gradient(180deg, #F0DEC4 0%, #C76850 52%, #17343A 100%)',
      description: '人气第一的富士 NC 经典负片：高光微暖奶油黄，暗部沉淀冷青绿，红棕色极具胶片故事感。',
      lutTitle: 'FilmLab_Fuji_ClassicNeg_NC',
      profile: {
        contrast: 0.34,
        satScale: 1.05,
        lumaShift: 1.4,
        shadowTint: [-4.4, -2.5],
        highlightTint: [1.8, 4.2]
      }
    },
    {
      id: 'cinestill-800t',
      category: 'cinema',
      name: 'CineStill 800T 夜色',
      subtitle: 'CineStill 800T Tungsten',
      tag: '钨丝灯红晕',
      swatchGradient: 'linear-gradient(180deg, #FF9970 0%, #3E84B8 52%, #0A1B33 100%)',
      description: '除碳电影灯光卷代表作：清冷电光蓝暗部交织高光红琥珀晕染（Halation），自带都市电影夜色。',
      lutTitle: 'FilmLab_CineStill_800T',
      profile: {
        contrast: 0.28,
        satScale: 1.12,
        lumaShift: -2.0,
        shadowTint: [-2.2, -9.2],
        highlightTint: [5.6, 4.4],
        halation: 0.68
      }
    },
    {
      id: 'japanese-airy',
      category: 'japanese',
      name: '日系空气清透',
      subtitle: 'Japanese Airy Cyan & Light',
      tag: '滨田英明风',
      swatchGradient: 'linear-gradient(180deg, #F5FAFC 0%, #A9D4E0 55%, #55798C 100%)',
      description: '高明度、轻反差、透亮青蓝空气水汽感，柔化暗部死黑，让人像与海风自带治愈呼吸感。',
      lutTitle: 'FilmLab_Japanese_AiryLight',
      profile: {
        contrast: -0.22,
        satScale: 0.90,
        lumaShift: 7.2,
        shadowTint: [-2.8, -5.8],
        highlightTint: [-1.0, 1.4]
      }
    },
    {
      id: 'polaroid-sx70',
      category: 'japanese',
      name: '宝丽来 SX-70 拍立得',
      subtitle: 'Polaroid SX-70 Instant',
      tag: '复古拍立得',
      swatchGradient: 'linear-gradient(180deg, #F7ECD2 0%, #6DA39D 54%, #263E3D 100%)',
      description: '浓郁复古一次性成像质感：微抬松石绿暗部与奶黄日光高光，自带胶片相纸的温柔记忆感。',
      lutTitle: 'FilmLab_Polaroid_SX70',
      profile: {
        contrast: 0.08,
        satScale: 0.94,
        lumaShift: 3.2,
        shadowTint: [-5.5, -2.0],
        highlightTint: [1.5, 5.8]
      }
    },
    {
      id: 'hasselblad-natural',
      category: 'street',
      name: '哈苏自然大师色',
      subtitle: 'Hasselblad HNCS Medium',
      tag: '中画幅质感',
      swatchGradient: 'linear-gradient(180deg, #F3F2EE 0%, #5F8A7B 54%, #1A2422 100%)',
      description: '致敬哈苏中画幅 HNCS 自然色彩科学：立体微反差、丝滑明暗过渡与真实高级的植被天空层次。',
      lutTitle: 'FilmLab_Hasselblad_HNCS',
      profile: {
        contrast: 0.22,
        satScale: 0.98,
        lumaShift: 0.6,
        shadowTint: [-1.4, -1.6],
        highlightTint: [0.4, 1.6]
      }
    },
    {
      id: 'fuji-classic-chrome',
      category: 'street',
      name: '富士 Classic Chrome',
      subtitle: 'Fujifilm Classic Chrome',
      tag: '纪实杂志青灰',
      swatchGradient: 'linear-gradient(180deg, #E2E3D7 0%, #6A8990 55%, #1A2528 100%)',
      description: '克制低饱和的纪实影调，青蓝天空与冷灰暗部交织，高光偏象牙白，经典新闻杂志质感。',
      lutTitle: 'FilmLab_Fuji_ClassicChrome',
      profile: {
        contrast: 0.24,
        satScale: 0.84,
        shadowTint: [-2.2, -2.5],
        highlightTint: [-0.5, 1.8]
      }
    },
    {
      id: 'french-cream',
      category: 'japanese',
      name: '法式珍珠奶油',
      subtitle: 'Parisian Ivory & Champagne',
      tag: '通透奶油人像',
      swatchGradient: 'linear-gradient(180deg, #FDF7EE 0%, #E7C9BD 55%, #5C5254 100%)',
      description: '轻盈干净的巴黎胶片美学：珍珠象牙高光、柔粉香槟中间调与低饱和灰褐暗部，通透不发黄。',
      lutTitle: 'FilmLab_Parisian_PearlCream',
      profile: {
        contrast: -0.06,
        satScale: 0.88,
        lumaShift: 4.5,
        shadowTint: [1.5, -1.2],
        highlightTint: [1.2, 2.8]
      }
    },
    {
      id: 'ricoh-positive',
      category: 'street',
      name: '理光 GR 正片',
      subtitle: 'Ricoh GR Positive Film',
      tag: '硬朗街头扫街',
      swatchGradient: 'linear-gradient(180deg, #F0E6D8 0%, #3E6CA6 52%, #131822 100%)',
      description: '理光 GR 扫街灵魂配方：扎实明暗对比与饱满深蓝正片发色，自带 90 年代东京画报张力。',
      lutTitle: 'FilmLab_Ricoh_PositiveFilm',
      profile: {
        contrast: 0.42,
        satScale: 1.15,
        lumaShift: -1.5,
        shadowTint: [-1.0, -4.5],
        highlightTint: [1.0, 2.2]
      }
    },
    {
      id: 'fuji-eterna',
      category: 'cinema',
      name: '富士 Eterna 电影柔调',
      subtitle: 'Fujifilm Eterna Cinema',
      tag: '院线宽容度',
      swatchGradient: 'linear-gradient(180deg, #E3E5DF 0%, #6B8280 55%, #232D30 100%)',
      description: '院线级电影负片宽容度：柔和压制高光反差、温润灰绿暗部与克制饱和度，适合叙事氛围。',
      lutTitle: 'FilmLab_Fuji_EternaCinema',
      profile: {
        contrast: -0.18,
        satScale: 0.78,
        lumaShift: 1.2,
        shadowTint: [-2.4, -1.8],
        highlightTint: [-0.8, 1.4]
      }
    },
    {
      id: 'morandi-sage',
      category: 'cinema',
      name: '莫兰迪胶片绿',
      subtitle: 'Morandi Sage Arthouse',
      tag: '文艺油画绿调',
      swatchGradient: 'linear-gradient(180deg, #EBE7DA 0%, #839784 55%, #24332C 100%)',
      description: '欧洲文艺片同款莫兰迪鼠尾草绿：低饱和灰绿植被与亚麻米白高光融合，静谧油画质感。',
      lutTitle: 'FilmLab_Morandi_SageGreen',
      profile: {
        contrast: 0.08,
        satScale: 0.85,
        lumaShift: 1.5,
        shadowTint: [-4.8, 1.8],
        highlightTint: [-1.2, 3.2]
      }
    },
    {
      id: 'leica-monochrom',
      category: 'mono',
      name: '徕卡银盐黑白',
      subtitle: 'Leica Monochrom · HP5+',
      tag: '高反差黑白',
      swatchGradient: 'linear-gradient(180deg, #F2F3F5 0%, #838891 52%, #15171B 100%)',
      description: '致敬徕卡 Monochrom 与伊尔福 HP5+：微红滤镜通路提亮人像肤色、压深天空，丰润银盐灰阶。',
      lutTitle: 'FilmLab_Leica_Monochrom_HP5',
      profile: {
        contrast: 0.40,
        lumaShift: 1.0,
        monochrome: {
          r: 0.42,
          g: 0.46,
          b: 0.12,
          tintA: 0.0,
          tintB: -1.1
        }
      }
    }
  ];

  const sampleCanvasCache = new Map();
  const refCanvasCache = new Map();

  function loadImageToCanvas(src, fallbackUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 1280;
        canvas.height = img.naturalHeight || 854;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        resolve(canvas);
      };
      img.onerror = () => {
        if (fallbackUrl && src !== fallbackUrl) {
          loadImageToCanvas(fallbackUrl, null).then(resolve, reject);
        } else {
          reject(new Error('Failed to load real photograph asset'));
        }
      };
      img.src = src;
    });
  }

  async function loadDemoSampleCanvas(sceneId) {
    const scene = DEMO_SCENES.find((s) => s.id === sceneId) || DEMO_SCENES[0];
    if (sampleCanvasCache.has(scene.id)) {
      return { canvas: sampleCanvasCache.get(scene.id), scene };
    }
    const embedded = FilmLab.PhotoAssets && FilmLab.PhotoAssets.samples && FilmLab.PhotoAssets.samples[scene.id];
    const fallbackPath = `assets/samples/${scene.id}.jpg`;
    const canvas = await loadImageToCanvas(embedded || fallbackPath, fallbackPath);
    sampleCanvasCache.set(scene.id, canvas);
    return { canvas, scene };
  }

  async function loadPresetReferenceCanvas(presetId) {
    const preset = FILM_PRESETS.find((p) => p.id === presetId) || FILM_PRESETS[0];
    if (refCanvasCache.has(preset.id)) {
      return { canvas: refCanvasCache.get(preset.id), preset };
    }
    const embedded = FilmLab.PhotoAssets && FilmLab.PhotoAssets.refs && FilmLab.PhotoAssets.refs[preset.id];
    const fallbackPath = `assets/refs/${preset.id}.jpg`;
    const canvas = await loadImageToCanvas(embedded || fallbackPath, fallbackPath);
    refCanvasCache.set(preset.id, canvas);
    return { canvas, preset };
  }

  function getPresetReferenceDataUri(presetId) {
    return (FilmLab.PhotoAssets && FilmLab.PhotoAssets.refs && FilmLab.PhotoAssets.refs[presetId])
      || `assets/refs/${presetId}.jpg`;
  }

  FilmLab.Presets = {
    categories: PRESET_CATEGORIES,
    list: FILM_PRESETS,
    demoScenes: DEMO_SCENES,
    loadDemoSampleCanvas,
    loadPresetReferenceCanvas,
    getPresetReferenceDataUri
  };
})(window);
