/**
 * FilmLab Atelier 3.0 — Main Interactive Studio Controller
 * Connects:
 * - Bottom Real-Time Live Filmstrip Dock (12 live-rendered miniature film slides)
 * - Interactive 4-Channel Monotone Cubic Spline Curve Editor (RGB/R/G/B)
 * - Fujifilm Color Chrome & 6-Hue Selective HSL Matrix
 * - Selective Reference Zone Locks (Shadows / Midtones / Highlights / Contrast)
 * - 4-View Stage (Curtain Compare / Side-by-Side / Quad A-B-C-D Snapshot PK / Single)
 * - Viewfinder Rule-of-Thirds HUD, Clipping Zebra Warning, Optical Eyedropper Loupe
 * - 3D LUT Color-Space Cube Visualizer, Dual-Film Morph Blender, 2D Split-Tone Wheels
 * - 5-Style Frame Designer including Editorial Film Color Genome Poster
 */
(function (global) {
  'use strict';

  const { ColorEngine, Presets, LutCube3D, CurveEditor, AIColorist } = global.FilmLab;

  const MAX_PREVIEW_DIM = 860;
  const CUSTOM_STORAGE_KEY = 'filmlab_atelier_custom_recipes_v3';
  const THEME_STORAGE_KEY = 'filmlab_atelier_theme_v1';
  const SESSION_STORAGE_KEY = 'filmlab_atelier_session_v4';
  const CONSOLE_H_STORAGE_KEY = 'filmlab_atelier_console_h_v1';
  const HUE_COLORS = {
    red: '#DF3B48',
    orange: '#E58238',
    yellow: '#D8B432',
    green: '#38A169',
    cyan: '#2CA6B8',
    blue: '#356CE0'
  };

  const HUE_LABELS = {
    red: '正红 Red',
    orange: '橙红 / 肤色 Orange',
    yellow: '明黄 Yellow',
    green: '翠绿 Green',
    cyan: '青碧 Cyan',
    blue: '深蓝 Blue'
  };

  function createDefaultHsl() {
    return {
      red: { h: 0, s: 0, l: 0 },
      orange: { h: 0, s: 0, l: 0 },
      yellow: { h: 0, s: 0, l: 0 },
      green: { h: 0, s: 0, l: 0 },
      cyan: { h: 0, s: 0, l: 0 },
      blue: { h: 0, s: 0, l: 0 }
    };
  }

  function createDefaultParams() {
    return {
      mode: 'v2',
      strength: 0.85,
      exposure: 0,
      contrastAdjust: 0,
      saturationAdjust: 0,
      tempShift: 0,
      tintShift: 0,
      skinProtect: 0.78,
      shadowLift: 10,
      highlightRolloff: 0.55,
      bloom: 0.12,
      vignette: 0.18,
      grain: 0.14,
      chromeDepth: 0,
      chromeBlue: 0,
      hsl: createDefaultHsl(),
      zoneLocks: { shadows: true, midtones: true, highlights: true, contrast: true },
      curvePoints: CurveEditor.createDefaultPoints(),
      blendPresetId: 'cinestill-800t',
      blendMix: 0,
      splitShadowA: 0,
      splitShadowB: 0,
      splitHighA: 0,
      splitHighB: 0,
      lightLeak: 0,
      chromaAb: 0,
      anamorphic: false,
      dateStamp: false
    };
  }

  const state = {
    params: createDefaultParams(),
    activeCategory: 'all',
    activePresetId: 'fuji-classic-neg',
    activeSceneId: 'sequoia',
    activeConsoleTab: 'tone', // 'tone' | 'hsl' | 'creative'
    activeHue: 'red',
    scopeSource: 'ref',       // 'ref' | 'out' | '3d'
    lutGridSize: 17,

    refSourceName: '富士 Classic Neg (NC)',
    refSubtitle: 'Fujifilm Classic Negative',
    refDescription: '',
    refLutTitle: 'FilmLab_Fuji_ClassicNeg_NC',
    refStats: null,
    refPresetProfile: null,

    blendRefStats: null,
    blendPresetProfile: null,
    blendPresetName: 'CineStill 800T 夜色',

    srcFullCanvas: null,
    srcPreviewCanvas: null,
    srcPreviewImageData: null,
    dstPreviewImageData: null,
    filmstripSrcData: null, // 150x100 micro buffer for fast live filmstrip dock
    srcStats: null,
    srcSourceName: 'macOS Sequoia 红杉晨曦壁纸',

    viewMode: 'compare', // 'compare' | 'side' | 'quad' | 'single'
    splitPercent: 50,
    zoomLevel: 1,
    panX: 0,
    panY: 0,
    isPanning: false,
    zenMode: false,
    theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
    isProbing: false,
    showGrid: false,
    showZebra: false,
    isDraggingSplit: false,
    renderScheduled: false,

    exportCfg: {
      format: 'png',
      quality: 0.92,
      maxEdge: 0,
      layout: 'graded'
    },

    frameStyle: 'recipe-poster',
    frameShowSwatches: true,

    quadSnapshots: [], // up to 4 slots: { label, presetId, params, refStats, refPresetProfile, refSourceName, refSubtitle }
    quadNextSlot: 0,

    history: [],
    historyIndex: -1,
    customRecipes: [],
    presetStatsCache: new Map(),
    lutCube3D: null,
    curveEditor: null,
    curveData: null,

    aiLookTitle: null,
    aiBusy: false,
    lastAiPrompt: ''
  };

  const dom = {};

  function cacheDom() {
    dom.auraOrb1 = document.getElementById('aura-orb-1');
    dom.auraOrb2 = document.getElementById('aura-orb-2');
    dom.auraOrb3 = document.getElementById('aura-orb-3');

    dom.btnModeV1 = document.getElementById('btn-mode-v1');
    dom.btnModeV2 = document.getElementById('btn-mode-v2');
    dom.viewSegBtns = document.querySelectorAll('.view-seg-btn');

    dom.btnOpenGallery = document.getElementById('btn-open-gallery');
    dom.btnCloseGallery = document.getElementById('btn-close-gallery');
    dom.galleryModal = document.getElementById('gallery-modal');
    dom.galleryGrid = document.getElementById('gallery-grid');

    dom.btnOpenFrameModal = document.getElementById('btn-open-frame-modal');
    dom.btnCloseFrameModal = document.getElementById('btn-close-frame-modal');
    dom.frameModal = document.getElementById('frame-modal');
    dom.canvasFramePreview = document.getElementById('canvas-frame-preview');
    dom.frameStyleBtns = document.querySelectorAll('.frame-style-btn');
    dom.chkFrameSwatches = document.getElementById('chk-frame-swatches');
    dom.btnDownloadFramed = document.getElementById('btn-download-framed');

    dom.btnExportPng = document.getElementById('btn-export-png');
    dom.btnExportCube = document.getElementById('btn-export-cube');
    dom.btnRandomPreset = document.getElementById('btn-random-preset');
    dom.btnSaveRecipe = document.getElementById('btn-save-recipe');
    dom.btnCopyRecipe = document.getElementById('btn-copy-recipe');
    dom.btnReset = document.getElementById('btn-reset');
    dom.btnPinSnapshot = document.getElementById('btn-pin-snapshot');

    dom.presetCountPill = document.getElementById('preset-count-pill');
    dom.categoryBar = document.getElementById('category-bar');
    dom.filmstripTrackWrap = document.getElementById('filmstrip-track-wrap');
    dom.btnFilmstripPrev = document.getElementById('btn-filmstrip-prev');
    dom.btnFilmstripNext = document.getElementById('btn-filmstrip-next');
    dom.presetList = document.getElementById('preset-list');
    dom.deckResizer = document.getElementById('deck-resizer');
    dom.scenePills = document.getElementById('scene-pills');
    dom.lockChips = document.querySelectorAll('.lock-chip');

    dom.dropzoneRef = document.getElementById('dropzone-ref');
    dom.inputRef = document.getElementById('input-ref');
    dom.thumbRef = document.getElementById('thumb-ref');
    dom.badgeRefSource = document.getElementById('badge-ref-source');
    dom.labelRefName = document.getElementById('label-ref-name');

    dom.dropzoneSrc = document.getElementById('dropzone-src');
    dom.inputSrc = document.getElementById('input-src');
    dom.thumbSrc = document.getElementById('thumb-src');
    dom.badgeSrcSource = document.getElementById('badge-src-source');
    dom.labelSrcName = document.getElementById('label-src-name');

    dom.btnScopeRef = document.getElementById('btn-scope-ref');
    dom.btnScopeOut = document.getElementById('btn-scope-out');
    dom.btnScopeVec = document.getElementById('btn-scope-vec');
    dom.btnScope3D = document.getElementById('btn-scope-3d');
    dom.scopeHistogramBox = document.getElementById('scope-histogram-box');
    dom.scopeVectorBox = document.getElementById('scope-vector-box');
    dom.canvasVectorscope = document.getElementById('canvas-vectorscope');
    dom.vecSatVal = document.getElementById('vec-sat-val');
    dom.vecSkinVal = document.getElementById('vec-skin-val');
    dom.vecClipVal = document.getElementById('vec-clip-val');
    dom.scope3dBox = document.getElementById('scope-3d-box');
    dom.canvasLut3D = document.getElementById('canvas-lut-3d');
    dom.scopeTitleLabel = document.getElementById('scope-title-label');
    dom.canvasHistogram = document.getElementById('canvas-histogram');
    dom.sampleCountLabel = document.getElementById('sample-count-label');

    dom.propShadows = document.getElementById('prop-shadows');
    dom.propMidtones = document.getElementById('prop-midtones');
    dom.propHighlights = document.getElementById('prop-highlights');
    dom.chipShadows = document.getElementById('chip-shadows');
    dom.hexShadows = document.getElementById('hex-shadows');
    dom.chipMidtones = document.getElementById('chip-midtones');
    dom.hexMidtones = document.getElementById('hex-midtones');
    dom.chipHighlights = document.getElementById('chip-highlights');
    dom.hexHighlights = document.getElementById('hex-highlights');

    dom.labL = document.getElementById('lab-l');
    dom.labA = document.getElementById('lab-a');
    dom.labB = document.getElementById('lab-b');

    dom.viewportStage = document.getElementById('viewport-stage');
    dom.compareFrame = document.getElementById('compare-frame');
    dom.sideBySideFrame = document.getElementById('side-by-side-frame');
    dom.quadPkFrame = document.getElementById('quad-pk-frame');
    dom.quadGrid = document.getElementById('quad-grid');
    dom.viewfinderOverlay = document.getElementById('viewfinder-overlay');

    dom.canvasOriginal = document.getElementById('canvas-original');
    dom.canvasGraded = document.getElementById('canvas-graded');
    dom.canvasSideOrig = document.getElementById('canvas-side-orig');
    dom.canvasSideGraded = document.getElementById('canvas-side-graded');
    dom.badgeOriginal = document.getElementById('badge-original');
    dom.badgeGraded = document.getElementById('badge-graded');
    dom.badgeSideGraded = document.getElementById('badge-side-graded');
    dom.splitDivider = document.getElementById('split-divider');
    dom.splitPctPill = document.getElementById('split-pct-pill');

    dom.pixelLoupe = document.getElementById('pixel-loupe');
    dom.loupeMagnifier = document.getElementById('loupe-magnifier');
    dom.loupeInDot = document.getElementById('loupe-in-dot');
    dom.loupeOutDot = document.getElementById('loupe-out-dot');
    dom.loupeHexPair = document.getElementById('loupe-hex-pair');
    dom.loupeLabVal = document.getElementById('loupe-lab-val');
    dom.loupeSkinVal = document.getElementById('loupe-skin-val');

    dom.btnProbeToggle = document.getElementById('btn-probe-toggle');
    dom.btnGridToggle = document.getElementById('btn-grid-toggle');
    dom.btnZebraToggle = document.getElementById('btn-zebra-toggle');
    dom.btnHoldPeek = document.getElementById('btn-hold-peek');
    dom.btnUndo = document.getElementById('btn-undo');
    dom.btnRedo = document.getElementById('btn-redo');
    dom.btnZoomOut = document.getElementById('btn-zoom-out');
    dom.btnZoomReset = document.getElementById('btn-zoom-reset');
    dom.btnZoomIn = document.getElementById('btn-zoom-in');
    dom.btnZenMode = document.getElementById('btn-zen-mode');
    dom.btnZenPeek = document.getElementById('btn-zen-peek');
    dom.btnZenZoom = document.getElementById('btn-zen-zoom');
    dom.btnZenExit = document.getElementById('btn-zen-exit');
    dom.appShell = document.querySelector('.app-shell');
    dom.btnShortcutsHelp = document.getElementById('btn-shortcuts-help');
    dom.shortcutsModal = document.getElementById('shortcuts-modal');
    dom.btnCloseShortcuts = document.getElementById('btn-close-shortcuts');
    dom.stageDropOverlay = document.getElementById('stage-drop-overlay');

    dom.exportModal = document.getElementById('export-modal');
    dom.btnCloseExport = document.getElementById('btn-close-export');
    dom.btnCancelExport = document.getElementById('btn-cancel-export');
    dom.btnConfirmExport = document.getElementById('btn-confirm-export');
    dom.exportFormatBtns = document.querySelectorAll('#export-format-seg .export-seg-btn');
    dom.exportQualityRow = document.getElementById('export-quality-row');
    dom.sliderExportQuality = document.getElementById('slider-export-quality');
    dom.valExportQuality = document.getElementById('val-export-quality');
    dom.exportSizeBtns = document.querySelectorAll('#export-size-seg .export-seg-btn');
    dom.exportLayoutBtns = document.querySelectorAll('#export-layout-seg .export-seg-btn');
    dom.exportDimPreview = document.getElementById('export-dim-preview');
    dom.exportRecipeSummary = document.getElementById('export-recipe-summary');

    dom.recipeModal = document.getElementById('recipe-modal');
    dom.btnCloseRecipe = document.getElementById('btn-close-recipe');
    dom.inputShareUrl = document.getElementById('input-share-url');
    dom.btnCopyShareUrl = document.getElementById('btn-copy-share-url');
    dom.btnCopyTextCard = document.getElementById('btn-copy-text-card');
    dom.btnExportRecipeJson = document.getElementById('btn-export-recipe-json');
    dom.btnImportRecipeFile = document.getElementById('btn-import-recipe-file');
    dom.inputRecipeFile = document.getElementById('input-recipe-file');
    dom.inputImportRecipe = document.getElementById('input-import-recipe');
    dom.btnImportRecipeApply = document.getElementById('btn-import-recipe-apply');

    dom.btnThemeToggle = document.getElementById('btn-theme-toggle');
    dom.themeToggleLabel = document.getElementById('theme-toggle-label');
    dom.themeIconMoon = dom.btnThemeToggle ? dom.btnThemeToggle.querySelector('.theme-icon-moon') : null;
    dom.themeIconSun = dom.btnThemeToggle ? dom.btnThemeToggle.querySelector('.theme-icon-sun') : null;

    dom.statusPreset = document.getElementById('status-preset');
    dom.statusResolution = document.getElementById('status-resolution');
    dom.statusPerf = document.getElementById('status-perf');

    dom.engineModePill = document.getElementById('engine-mode-pill');
    dom.canvasToneCurve = document.getElementById('canvas-tone-curve');
    dom.chPills = document.querySelectorAll('.ch-pill');
    dom.curvePresetBtns = document.querySelectorAll('.curve-preset-btn');
    dom.btnResetCurve = document.getElementById('btn-reset-curve');

    dom.tabTone = document.getElementById('tab-tone');
    dom.tabHsl = document.getElementById('tab-hsl');
    dom.tabCreative = document.getElementById('tab-creative');
    dom.dotTabHsl = document.getElementById('dot-tab-hsl');
    dom.dotTabCreative = document.getElementById('dot-tab-creative');
    dom.panelTabTone = document.getElementById('panel-tab-tone');
    dom.panelTabHsl = document.getElementById('panel-tab-hsl');
    dom.panelTabCreative = document.getElementById('panel-tab-creative');

    dom.sliderStrength = document.getElementById('slider-strength');
    dom.valStrength = document.getElementById('val-strength');
    dom.sliderExposure = document.getElementById('slider-exposure');
    dom.valExposure = document.getElementById('val-exposure');
    dom.sliderContrast = document.getElementById('slider-contrast');
    dom.valContrast = document.getElementById('val-contrast');
    dom.sliderSaturation = document.getElementById('slider-saturation');
    dom.valSaturation = document.getElementById('val-saturation');
    dom.sliderTemp = document.getElementById('slider-temp');
    dom.valTemp = document.getElementById('val-temp');
    dom.sliderTint = document.getElementById('slider-tint');
    dom.valTint = document.getElementById('val-tint');
    dom.sliderSkin = document.getElementById('slider-skin');
    dom.valSkin = document.getElementById('val-skin');

    dom.sliderChromeDepth = document.getElementById('slider-chrome-depth');
    dom.valChromeDepth = document.getElementById('val-chrome-depth');
    dom.sliderChromeBlue = document.getElementById('slider-chrome-blue');
    dom.valChromeBlue = document.getElementById('val-chrome-blue');
    dom.hueDots = document.querySelectorAll('.hue-dot');
    dom.hslActiveLabel = document.getElementById('hsl-active-label');
    dom.sliderHslH = document.getElementById('slider-hsl-h');
    dom.valHslH = document.getElementById('val-hsl-h');
    dom.sliderHslS = document.getElementById('slider-hsl-s');
    dom.valHslS = document.getElementById('val-hsl-s');
    dom.sliderHslL = document.getElementById('slider-hsl-l');
    dom.valHslL = document.getElementById('val-hsl-l');
    dom.btnResetHsl = document.getElementById('btn-reset-hsl');

    dom.selectBlendPreset = document.getElementById('select-blend-preset');
    dom.sliderBlendMix = document.getElementById('slider-blend-mix');
    dom.valBlendMix = document.getElementById('val-blend-mix');
    dom.wheelShadows = document.getElementById('wheel-shadows');
    dom.vecShadows = document.getElementById('vec-shadows');
    dom.puckShadows = document.getElementById('puck-shadows');
    dom.valWheelShadows = document.getElementById('val-wheel-shadows');
    dom.wheelHighlights = document.getElementById('wheel-highlights');
    dom.vecHighlights = document.getElementById('vec-highlights');
    dom.puckHighlights = document.getElementById('puck-highlights');
    dom.valWheelHighlights = document.getElementById('val-wheel-highlights');
    dom.btnResetWheels = document.getElementById('btn-reset-wheels');
    dom.btnAutoBalance = document.getElementById('btn-auto-balance');
    dom.sliderLift = document.getElementById('slider-lift');
    dom.valLift = document.getElementById('val-lift');
    dom.sliderRolloff = document.getElementById('slider-rolloff');
    dom.valRolloff = document.getElementById('val-rolloff');
    dom.sliderBloom = document.getElementById('slider-bloom');
    dom.valBloom = document.getElementById('val-bloom');
    dom.sliderGrain = document.getElementById('slider-grain');
    dom.valGrain = document.getElementById('val-grain');
    dom.sliderVignette = document.getElementById('slider-vignette');
    dom.valVignette = document.getElementById('val-vignette');
    dom.sliderLightLeak = document.getElementById('slider-lightleak');
    dom.valLightLeak = document.getElementById('val-lightleak');
    dom.sliderChroma = document.getElementById('slider-chroma');
    dom.valChroma = document.getElementById('val-chroma');
    dom.btnToggleAnamorphic = document.getElementById('btn-toggle-anamorphic');
    dom.btnToggleDatestamp = document.getElementById('btn-toggle-datestamp');

    dom.btnLut17 = document.getElementById('btn-lut-17');
    dom.btnLut33 = document.getElementById('btn-lut-33');
    dom.v2Controls = document.querySelectorAll('.control-item.v2-only');
    dom.toast = document.getElementById('toast');

    dom.btnFocusAi = document.getElementById('btn-focus-ai');
    dom.aiDirectorBar = document.getElementById('ai-director-bar');
    dom.inputAiPrompt = document.getElementById('input-ai-prompt');
    dom.btnAiIdeas = document.getElementById('btn-ai-ideas');
    dom.aiIdeasPopover = document.getElementById('ai-ideas-popover');
    dom.aiIdeasList = document.getElementById('ai-ideas-list');
    dom.btnAiSettings = document.getElementById('btn-ai-settings');
    dom.aiProviderDot = document.getElementById('ai-provider-dot');
    dom.aiProviderBadge = document.getElementById('ai-provider-badge');
    dom.btnAiClear = document.getElementById('btn-ai-clear');
    dom.btnAiGrade = document.getElementById('btn-ai-grade');
    dom.aiGradeBtnLabel = document.getElementById('ai-grade-btn-label');
    dom.aiRationaleBar = document.getElementById('ai-rationale-bar');
    dom.aiRationaleTitle = document.getElementById('ai-rationale-title');
    dom.aiRationaleText = document.getElementById('ai-rationale-text');
    dom.btnAiRetry = document.getElementById('btn-ai-retry');
    dom.btnAiUndo = document.getElementById('btn-ai-undo');
    dom.btnAiDismiss = document.getElementById('btn-ai-dismiss');

    dom.aiSettingsModal = document.getElementById('ai-settings-modal');
    dom.btnCloseAiSettings = document.getElementById('btn-close-ai-settings');
    dom.aiProviderRadios = document.querySelectorAll('input[name="ai-provider"]');
    dom.aiCustomFields = document.getElementById('ai-custom-fields');
    dom.aiFieldBaseurl = document.getElementById('ai-field-baseurl');
    dom.inputAiBaseurl = document.getElementById('input-ai-baseurl');
    dom.inputAiApikey = document.getElementById('input-ai-apikey');
    dom.inputAiModel = document.getElementById('input-ai-model');
    dom.chkAiVision = document.getElementById('chk-ai-vision');
    dom.btnAiResetCfg = document.getElementById('btn-ai-reset-cfg');
    dom.btnAiSaveCfg = document.getElementById('btn-ai-save-cfg');
  }

  // ---------------------------------------------------------------------------
  // Toast & History
  // ---------------------------------------------------------------------------
  let toastTimer = null;
  function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.remove('is-visible'), 2400);
  }

  let sessionSaveTimer = null;
  function scheduleSessionSave() {
    clearTimeout(sessionSaveTimer);
    sessionSaveTimer = setTimeout(() => {
      try {
        const payload = {
          v: 1,
          presetId: state.activePresetId && Presets.list.some((p) => p.id === state.activePresetId)
            ? state.activePresetId
            : 'fuji-classic-neg',
          title: state.aiLookTitle || null,
          params: state.params
        };
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
      } catch (e) {}
    }, 260);
  }

  function clearSavedSession() {
    clearTimeout(sessionSaveTimer);
    try { localStorage.removeItem(SESSION_STORAGE_KEY); } catch (e) {}
  }

  function pushHistory() {
    const snap = JSON.stringify({
      presetId: state.activePresetId || null,
      aiLookTitle: state.aiLookTitle || null,
      params: state.params
    });
    if (state.history[state.historyIndex] === snap) return;
    state.history = state.history.slice(0, state.historyIndex + 1);
    state.history.push(snap);
    if (state.history.length > 40) state.history.shift();
    state.historyIndex = state.history.length - 1;
    updateUndoRedoButtons();
    scheduleSessionSave();
  }

  function updateUndoRedoButtons() {
    dom.btnUndo.disabled = state.historyIndex <= 0;
    dom.btnRedo.disabled = state.historyIndex >= state.history.length - 1;
  }

  async function restoreHistorySnap(snapJson, toastMsg) {
    const entry = JSON.parse(snapJson);
    const restoredParams = entry && entry.params ? entry.params : entry;
    const targetPresetId = entry && entry.presetId ? entry.presetId : null;
    state.aiLookTitle = entry && entry.aiLookTitle ? entry.aiLookTitle : null;
    state.params = Object.assign(createDefaultParams(), restoredParams);

    if (state.curveEditor) {
      state.curveEditor.setPoints(state.params.curvePoints);
      state.curveData = state.curveEditor.getCurveData();
    }

    if (targetPresetId && targetPresetId !== state.activePresetId && Presets.list.some((p) => p.id === targetPresetId)) {
      await applyBuiltInPreset(targetPresetId, { preserveAiTitle: true, skipHistory: true });
    }
    await updateBlendStats(state.params.blendPresetId);
    syncControlsUI();
    scheduleRender();
    updateUndoRedoButtons();
    scheduleSessionSave();
    showToast(toastMsg);
  }

  function undoHistory() {
    if (state.historyIndex <= 0) return;
    state.historyIndex--;
    restoreHistorySnap(state.history[state.historyIndex], '已撤销上一步调色');
  }

  function redoHistory() {
    if (state.historyIndex >= state.history.length - 1) return;
    state.historyIndex++;
    restoreHistorySnap(state.history[state.historyIndex], '已重做参数调整');
  }

  // ---------------------------------------------------------------------------
  // Custom Saved Recipes
  // ---------------------------------------------------------------------------
  function loadCustomRecipes() {
    try {
      const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
      if (raw) state.customRecipes = JSON.parse(raw) || [];
    } catch (e) {
      state.customRecipes = [];
    }
  }

  function persistCustomRecipes() {
    try { localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(state.customRecipes)); } catch (e) {}
  }

  function saveCurrentAsRecipe() {
    const baseName = getDisplayRecipeName();
    const count = state.customRecipes.length + 1;
    const recipe = {
      id: 'custom-' + Date.now(),
      name: `${baseName} · 自调 #${count}`,
      tag: '我的收藏',
      basePresetId: state.activePresetId && !String(state.activePresetId).startsWith('custom-')
        ? state.activePresetId : 'fuji-classic-neg',
      swatchGradient: `linear-gradient(180deg, ${dom.hexHighlights.textContent} 0%, ${dom.hexMidtones.textContent} 55%, ${dom.hexShadows.textContent} 100%)`,
      params: JSON.parse(JSON.stringify(state.params))
    };
    state.customRecipes.unshift(recipe);
    persistCustomRecipes();
    state.activeCategory = 'saved';
    renderCategoryBar();
    renderFilmstripDock();
    showToast(`已收藏配方：${recipe.name}`);
  }

  function deleteCustomRecipe(id) {
    state.customRecipes = state.customRecipes.filter((r) => r.id !== id);
    persistCustomRecipes();
    renderCategoryBar();
    renderFilmstripDock();
    showToast('已删除该收藏配方');
  }

  function getDisplayRecipeName() {
    if (state.aiLookTitle) {
      return `AI · ${state.aiLookTitle}`;
    }
    if (state.params.blendMix > 0.01 && state.blendPresetName) {
      const pctA = Math.round((1 - state.params.blendMix) * 100);
      const pctB = Math.round(state.params.blendMix * 100);
      return `${state.refSourceName} ${pctA}% + ${state.blendPresetName} ${pctB}%`;
    }
    return state.refSourceName;
  }

  // ---------------------------------------------------------------------------
  // Bottom Live Filmstrip Dock (12 Real-Time Rendered Film Miniatures)
  // ---------------------------------------------------------------------------
  function renderCategoryBar() {
    const cats = Presets.categories.concat([{ id: 'saved', label: `我的 (${state.customRecipes.length})` }]);
    dom.categoryBar.innerHTML = '';
    cats.forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cat-pill' + (state.activeCategory === cat.id ? ' is-active' : '');
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        state.activeCategory = cat.id;
        renderCategoryBar();
        renderFilmstripDock();
      });
      dom.categoryBar.appendChild(btn);
    });
    if (FilmLab.LiquidGlass) FilmLab.LiquidGlass.syncAllSegmented();
  }

  async function ensurePresetStats(presetId) {
    if (state.presetStatsCache.has(presetId)) return state.presetStatsCache.get(presetId);
    const { canvas } = await Presets.loadPresetReferenceCanvas(presetId);
    const data = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
    const stats = ColorEngine.analyzeImageData(data);
    state.presetStatsCache.set(presetId, stats);
    return stats;
  }

  let filmstripRenderSeq = 0;

  async function renderFilmstripDock() {
    const seq = ++filmstripRenderSeq;
    dom.presetList.innerHTML = '';

    if (state.activeCategory === 'saved') {
      dom.presetCountPill.textContent = `${state.customRecipes.length} 款`;
      if (state.customRecipes.length === 0) {
        dom.presetList.innerHTML = '<div style="padding:14px;color:var(--ink-muted);font-size:11.5px;">暂无收藏配方，调色后点击右栏「收藏配方」即可保存到此处</div>';
        return;
      }
      state.customRecipes.forEach((rec) => {
        const slide = document.createElement('div');
        slide.className = 'film-slide' + (state.activePresetId === rec.id ? ' is-active' : '');
        slide.setAttribute('role', 'button');
        slide.tabIndex = 0;
        const thumbSrc = Presets.getPresetReferenceDataUri(rec.basePresetId);
        slide.innerHTML = `
          <div class="film-slide-frame">
            <img src="${thumbSrc}" alt="${rec.name}" />
            <span class="film-slide-strip" style="background:${rec.swatchGradient}"></span>
          </div>
          <div class="film-slide-name">${rec.name}</div>
          <div class="film-slide-tag">${rec.tag}</div>
          <button type="button" class="film-slide-del" title="删除">×</button>
        `;
        slide.addEventListener('click', (e) => {
          if (e.target.closest('.film-slide-del')) {
            e.stopPropagation();
            deleteCustomRecipe(rec.id);
            return;
          }
          applySavedRecipe(rec);
        });
        dom.presetList.appendChild(slide);
      });
      return;
    }

    const filtered = state.activeCategory === 'all'
      ? Presets.list
      : Presets.list.filter((p) => p.category === state.activeCategory);

    dom.presetCountPill.textContent = `${filtered.length} 款`;

    // Create slide cards immediately, then live-render current source photo with each film look
    const jobs = [];
    filtered.forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'film-slide' + (state.activePresetId === preset.id ? ' is-active' : '');
      btn.dataset.presetId = preset.id;
      const thumbSrc = Presets.getPresetReferenceDataUri(preset.id);
      btn.innerHTML = `
        <div class="film-slide-frame">
          <canvas width="150" height="100"></canvas>
          <span class="film-slide-strip" style="background:${preset.swatchGradient}"></span>
        </div>
        <div class="film-slide-name">${preset.name}</div>
        <div class="film-slide-tag">${preset.tag}</div>
      `;
      btn.addEventListener('click', () => applyBuiltInPreset(preset.id));
      dom.presetList.appendChild(btn);

      jobs.push({ preset, canvas: btn.querySelector('canvas'), fallbackImg: thumbSrc });
    });

    if (!state.filmstripSrcData || !state.srcStats) return;

    const fw = state.filmstripSrcData.width;
    const fh = state.filmstripSrcData.height;

    for (const job of jobs) {
      if (seq !== filmstripRenderSeq) return;
      job.canvas.width = fw;
      job.canvas.height = fh;
      const rStats = await ensurePresetStats(job.preset.id);
      if (seq !== filmstripRenderSeq) return;
      const dst = job.canvas.getContext('2d').createImageData(fw, fh);
      ColorEngine.renderPreview(state.filmstripSrcData, dst, state.srcStats, rStats, {
        mode: state.params.mode,
        strength: 0.85,
        skinProtect: 0.78,
        shadowLift: 10,
        highlightRolloff: 0.55,
        grain: 0,
        vignette: 0,
        bloom: 0,
        presetProfile: job.preset.profile
      });
      job.canvas.getContext('2d').putImageData(dst, 0, 0);
    }
    syncFilmstripScrollUI();
  }

  function syncFilmstripScrollUI() {
    if (!dom.presetList || !dom.filmstripTrackWrap) return;
    const maxScroll = dom.presetList.scrollWidth - dom.presetList.clientWidth;
    const hasLeft = dom.presetList.scrollLeft > 6;
    const hasRight = maxScroll - dom.presetList.scrollLeft > 6;
    dom.filmstripTrackWrap.classList.toggle('has-scroll-left', hasLeft);
    dom.filmstripTrackWrap.classList.toggle('has-scroll-right', hasRight);
    if (dom.btnFilmstripPrev) dom.btnFilmstripPrev.hidden = !hasLeft;
    if (dom.btnFilmstripNext) dom.btnFilmstripNext.hidden = !hasRight;
  }

  function updatePresetActiveUI() {
    dom.presetList.querySelectorAll('.film-slide').forEach((el) => {
      if (el.dataset.presetId) {
        const isAct = el.dataset.presetId === state.activePresetId;
        el.classList.toggle('is-active', isAct);
        if (isAct && el.offsetParent) {
          el.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
        }
      }
    });
  }

  function populateBlendSelector() {
    dom.selectBlendPreset.innerHTML = '';
    Presets.list.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `混调配方 B：${p.name}`;
      if (p.id === state.params.blendPresetId) opt.selected = true;
      dom.selectBlendPreset.appendChild(opt);
    });
  }

  async function updateBlendStats(presetId) {
    const preset = Presets.list.find((p) => p.id === presetId) || Presets.list[2];
    state.blendPresetName = preset.name;
    state.blendPresetProfile = preset.profile;
    state.blendRefStats = await ensurePresetStats(preset.id);
    dom.statusPreset.textContent = getDisplayRecipeName();
  }

  function renderScenePills() {
    dom.scenePills.innerHTML = '';
    Presets.demoScenes.forEach((scene) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'scene-pill' + (state.activeSceneId === scene.id ? ' is-active' : '');
      btn.textContent = scene.label;
      btn.addEventListener('click', () => loadDemoScene(scene.id));
      dom.scenePills.appendChild(btn);
    });
    if (FilmLab.LiquidGlass) FilmLab.LiquidGlass.syncAllSegmented();
  }

  async function loadDemoScene(sceneId) {
    try {
      const { canvas, scene } = await Presets.loadDemoSampleCanvas(sceneId);
      state.activeSceneId = scene.id;
      renderScenePills();
      setSourceCanvas(canvas, scene.fullName, true);
    } catch (err) {
      showToast('加载示例实拍照片失败');
    }
  }

  function drawThumbnail(targetCanvas, sourceCanvasOrImg) {
    const ctx = targetCanvas.getContext('2d');
    const tw = targetCanvas.width, th = targetCanvas.height;
    const sw = sourceCanvasOrImg.width || sourceCanvasOrImg.naturalWidth;
    const sh = sourceCanvasOrImg.height || sourceCanvasOrImg.naturalHeight;
    ctx.clearRect(0, 0, tw, th);
    const scale = Math.max(tw / sw, th / sh);
    const dw = sw * scale, dh = sh * scale;
    ctx.drawImage(sourceCanvasOrImg, (tw - dw) * 0.5, (th - dh) * 0.5, dw, dh);
  }

  // ---------------------------------------------------------------------------
  // Reference Analysis, Proportional Swatches & Dynamic Photo Aura
  // ---------------------------------------------------------------------------
  function analyzeAndSetReference(canvas, meta) {
    const imgData = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);
    const stats = ColorEngine.analyzeImageData(imgData);
    if (meta.presetId) state.presetStatsCache.set(meta.presetId, stats);

    state.refStats = stats;
    state.activePresetId = meta.presetId || null;
    state.refSourceName = meta.name;
    state.refSubtitle = meta.subtitle || 'Custom Reference Grade';
    state.refDescription = meta.description || '';
    state.refLutTitle = meta.lutTitle;
    state.refPresetProfile = meta.profile || null;

    drawThumbnail(dom.thumbRef, canvas);
    dom.badgeRefSource.textContent = meta.presetId ? '实拍参考' : '自定义剧照';
    dom.labelRefName.textContent = meta.name;
    dom.statusPreset.textContent = getDisplayRecipeName();

    updatePresetActiveUI();
    renderSwatchesAndLab(stats);
    if (state.scopeSource === 'ref') renderHistogram(stats.histogram);
    if (state.curveEditor && state.scopeSource === 'ref') state.curveEditor.setHistogram(stats.histogram);
    scheduleRender();
  }

  async function applyBuiltInPreset(presetId, options) {
    try {
      const preserveAi = options && options.preserveAiTitle;
      const skipHistory = options && options.skipHistory;
      if (!preserveAi) state.aiLookTitle = null;
      const { canvas, preset } = await Presets.loadPresetReferenceCanvas(presetId);
      analyzeAndSetReference(canvas, {
        presetId: preset.id,
        name: preset.name,
        subtitle: preset.subtitle,
        description: preset.description,
        lutTitle: preset.lutTitle,
        profile: preset.profile
      });
      if (!skipHistory) pushHistory();
    } catch (err) {
      showToast('载入胶片参考图失败');
    }
  }

  async function applySavedRecipe(rec) {
    state.aiLookTitle = null;
    const { canvas, preset } = await Presets.loadPresetReferenceCanvas(rec.basePresetId);
    state.params = Object.assign(createDefaultParams(), JSON.parse(JSON.stringify(rec.params)));
    if (state.curveEditor) {
      state.curveEditor.setPoints(state.params.curvePoints);
      state.curveData = state.curveEditor.getCurveData();
    }
    await updateBlendStats(state.params.blendPresetId);
    syncControlsUI();
    analyzeAndSetReference(canvas, {
      presetId: rec.id,
      name: rec.name,
      subtitle: preset.subtitle,
      lutTitle: preset.lutTitle + '_Custom',
      profile: preset.profile
    });
    pushHistory();
    renderFilmstripDock();
    showToast(`已应用收藏配方：${rec.name}`);
  }

  function renderSwatchesAndLab(stats) {
    const { shadows, midtones, highlights } = stats.zones;
    dom.chipShadows.style.backgroundColor = shadows.hex;
    dom.hexShadows.textContent = shadows.hex;
    dom.chipMidtones.style.backgroundColor = midtones.hex;
    dom.hexMidtones.textContent = midtones.hex;
    dom.chipHighlights.style.backgroundColor = highlights.hex;
    dom.hexHighlights.textContent = highlights.hex;

    // Proportional luminance distribution bar
    const sPct = Math.max(8, Math.round((shadows.ratio || 0.33) * 100));
    const mPct = Math.max(8, Math.round((midtones.ratio || 0.34) * 100));
    const hPct = Math.max(8, 100 - sPct - mPct);
    dom.propShadows.style.width = `${sPct}%`;
    dom.propShadows.style.backgroundColor = shadows.hex;
    dom.propMidtones.style.width = `${mPct}%`;
    dom.propMidtones.style.backgroundColor = midtones.hex;
    dom.propHighlights.style.width = `${hPct}%`;
    dom.propHighlights.style.backgroundColor = highlights.hex;

    // Update subtle ambient Liquid Glass refraction orbs from the active film palette
    document.documentElement.style.setProperty('--aura-1', `rgba(${highlights.r}, ${highlights.g}, ${highlights.b}, 0.42)`);
    document.documentElement.style.setProperty('--aura-2', `rgba(${midtones.r}, ${midtones.g}, ${midtones.b}, 0.34)`);
    document.documentElement.style.setProperty('--aura-3', `rgba(${shadows.r}, ${shadows.g}, ${shadows.b}, 0.16)`);

    const { meanL, meanA, meanB, stdL, stdA, stdB } = stats.lab;
    const fmt = (n) => (n >= 0 ? '+' : '') + n.toFixed(1);
    dom.labL.textContent = `${meanL.toFixed(0)} / ${stdL.toFixed(0)}`;
    dom.labA.textContent = `${fmt(meanA)} / ${stdA.toFixed(0)}`;
    dom.labB.textContent = `${fmt(meanB)} / ${stdB.toFixed(0)}`;
    dom.sampleCountLabel.textContent = `${(stats.sampleCount / 1000).toFixed(1)}k px`;
  }

  function renderHistogram(hist) {
    const canvas = dom.canvasHistogram;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 240, cssH = canvas.clientHeight || 68;
    const w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1;
    [1 / 3, 2 / 3].forEach((pos) => {
      const gx = Math.round(w * pos) + 0.5;
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    });

    const smooth = (arr) => {
      const out = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        out[i] = ((i > 0 ? arr[i - 1] : arr[i]) + arr[i] * 2 + (i < 255 ? arr[i + 1] : arr[i])) * 0.25;
      }
      return out;
    };
    const sr = smooth(hist.r), sg = smooth(hist.g), sb = smooth(hist.b);

    let maxVal = 1;
    for (let i = 3; i <= 252; i++) {
      if (sr[i] > maxVal) maxVal = sr[i];
      if (sg[i] > maxVal) maxVal = sg[i];
      if (sb[i] > maxVal) maxVal = sb[i];
    }
    if (maxVal <= 1) for (let i = 0; i < 256; i++) maxVal = Math.max(maxVal, sr[i], sg[i], sb[i]);

    const drawChannel = (data, fillColor, strokeColor) => {
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < 256; i++) {
        ctx.lineTo((i / 255) * w, h - Math.min(1, data[i] / (maxVal * 1.08)) * (h - 4 * dpr));
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = fillColor;
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * w, y = h - Math.min(1, data[i] / (maxVal * 1.08)) * (h - 4 * dpr);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.25 * dpr;
      ctx.stroke();
    };

    drawChannel(sr, 'rgba(226, 91, 91, 0.24)', 'rgba(244, 100, 112, 0.92)');
    drawChannel(sg, 'rgba(78, 196, 139, 0.22)', 'rgba(74, 222, 154, 0.90)');
    drawChannel(sb, 'rgba(84, 146, 235, 0.24)', 'rgba(96, 165, 250, 0.92)');
  }

  function renderVectorscope(imageData) {
    const canvas = dom.canvasVectorscope;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth || 150, cssH = canvas.clientHeight || 82;
    const w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5, cy = h * 0.5;
    const radius = Math.min(w, h) * 0.44;

    // 1. Circular graticule & 75% ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.75, 0, Math.PI * 2);
    ctx.moveTo(cx - radius, cy); ctx.lineTo(cx + radius, cy);
    ctx.moveTo(cx, cy - radius); ctx.lineTo(cx, cy + radius);
    ctx.stroke();

    // 2. Skin-Tone I-Line (~123 deg in Cb/Cr plane)
    const iRad = (123 * Math.PI) / 180;
    ctx.save();
    ctx.setLineDash([2.5 * dpr, 2.5 * dpr]);
    ctx.strokeStyle = 'rgba(212, 154, 78, 0.68)';
    ctx.lineWidth = 1.1 * dpr;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(iRad) * radius, cy - Math.sin(iRad) * radius);
    ctx.stroke();
    ctx.restore();

    // 3. Rec.709 75% Color Target Boxes (R, Mg, B, Cy, G, Yl)
    const targets = [
      { label: 'R',  r: 0.75, g: 0,    b: 0,    c: '#F46470' },
      { label: 'Mg', r: 0.75, g: 0,    b: 0.75, c: '#E07BE0' },
      { label: 'B',  r: 0,    g: 0,    b: 0.75, c: '#60A5FA' },
      { label: 'Cy', r: 0,    g: 0.75, b: 0.75, c: '#38BDF8' },
      { label: 'G',  r: 0,    g: 0.75, b: 0,    c: '#4ADE9A' },
      { label: 'Yl', r: 0.75, g: 0.75, b: 0,    c: '#FACC15' }
    ];
    ctx.font = `600 ${Math.round(7.2 * dpr)}px "SF Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const boxHalf = 2.4 * dpr;
    const scaleR = radius * 1.75;
    targets.forEach((t) => {
      const cb = -0.168736 * t.r - 0.331264 * t.g + 0.5 * t.b;
      const cr = 0.5 * t.r - 0.418688 * t.g - 0.081312 * t.b;
      const tx = cx + cb * scaleR;
      const ty = cy - cr * scaleR;
      ctx.strokeStyle = t.c;
      ctx.lineWidth = 1 * dpr;
      ctx.strokeRect(tx - boxHalf, ty - boxHalf, boxHalf * 2, boxHalf * 2);
      ctx.fillStyle = t.c;
      ctx.fillText(t.label, tx + (cb >= 0 ? 7.2 : -7.2) * dpr, ty);
    });

    // 4. Sampled Cb/Cr Chroma Cloud & Live Vector Telemetry
    if (!imageData || !imageData.data) return;
    const d = imageData.data;
    const total = imageData.width * imageData.height;
    const step = Math.max(1, Math.floor(total / 2400));
    const dotSz = Math.max(1.2, 1.3 * dpr);
    let sampleCnt = 0, satSum = 0, skinCnt = 0, clipCnt = 0;

    for (let i = 0; i < total; i += step) {
      const p = i * 4;
      const r = d[p], g = d[p + 1], b = d[p + 2];
      const rn = r / 255, gn = g / 255, bn = b / 255;
      const cb = -0.168736 * rn - 0.331264 * gn + 0.5 * bn;
      const cr = 0.5 * rn - 0.418688 * gn - 0.081312 * bn;
      const px = cx + cb * scaleR;
      const py = cy - cr * scaleR;
      ctx.fillStyle = `rgba(${r},${g},${b},0.7)`;
      ctx.fillRect(px, py, dotSz, dotSz);

      const chroma = Math.hypot(cb, cr);
      satSum += chroma;
      if (chroma > 0.36) clipCnt++;
      if (ColorEngine.computeSkinMask(rn, gn, bn) > 0.35) skinCnt++;
      sampleCnt++;
    }

    if (sampleCnt > 0) {
      const avgSat = Math.min(100, Math.round((satSum / sampleCnt) * 260));
      const skinPct = Math.round((skinCnt / sampleCnt) * 100);
      const clipPct = ((clipCnt / sampleCnt) * 100).toFixed(1);
      if (dom.vecSatVal) dom.vecSatVal.textContent = `${avgSat}%`;
      if (dom.vecSkinVal) dom.vecSkinVal.textContent = `${skinPct}%`;
      if (dom.vecClipVal) dom.vecClipVal.textContent = `${clipPct}%`;
    }
  }

  // ---------------------------------------------------------------------------
  // Source Test Photo Loading
  // ---------------------------------------------------------------------------
  function setSourceCanvas(fullCanvas, labelName, isBuiltIn) {
    state.srcFullCanvas = fullCanvas;
    state.srcSourceName = labelName;

    const fw = fullCanvas.width, fh = fullCanvas.height;
    const scale = Math.min(1, MAX_PREVIEW_DIM / Math.max(fw, fh));
    const pw = Math.max(1, Math.round(fw * scale));
    const ph = Math.max(1, Math.round(fh * scale));

    const previewCanvas = document.createElement('canvas');
    previewCanvas.width = pw; previewCanvas.height = ph;
    const pCtx = previewCanvas.getContext('2d', { willReadFrequently: true });
    pCtx.imageSmoothingEnabled = true; pCtx.imageSmoothingQuality = 'high';
    pCtx.drawImage(fullCanvas, 0, 0, pw, ph);

    state.srcPreviewCanvas = previewCanvas;
    state.srcPreviewImageData = pCtx.getImageData(0, 0, pw, ph);
    state.dstPreviewImageData = pCtx.createImageData(pw, ph);
    state.srcStats = ColorEngine.analyzeImageData(state.srcPreviewImageData);

    // Create 150x100 micro buffer for instant live Filmstrip Dock rendering
    const fwStrip = 150, fhStrip = Math.max(80, Math.round((fh / fw) * fwStrip));
    const stripC = document.createElement('canvas');
    stripC.width = fwStrip; stripC.height = fhStrip;
    const sCtx = stripC.getContext('2d', { willReadFrequently: true });
    sCtx.drawImage(previewCanvas, 0, 0, fwStrip, fhStrip);
    state.filmstripSrcData = sCtx.getImageData(0, 0, fwStrip, fhStrip);

    [dom.canvasOriginal, dom.canvasGraded, dom.canvasSideOrig, dom.canvasSideGraded].forEach((c) => {
      c.width = pw; c.height = ph;
    });
    dom.canvasOriginal.getContext('2d').putImageData(state.srcPreviewImageData, 0, 0);
    dom.canvasSideOrig.getContext('2d').putImageData(state.srcPreviewImageData, 0, 0);

    drawThumbnail(dom.thumbSrc, previewCanvas);
    dom.badgeSrcSource.textContent = isBuiltIn ? '实拍原片' : '已上传';
    dom.labelSrcName.textContent = labelName;
    dom.statusResolution.textContent = `${fw} × ${fh}`;

    fitCompareFrame();
    renderFilmstripDock();
    scheduleRender();
    if (state.viewMode === 'quad') renderQuadSnapshots();
  }

  function fitCompareFrame() {
    if (!state.srcPreviewCanvas) return;
    const stageRect = dom.viewportStage.getBoundingClientRect();
    const availW = Math.max(220, stageRect.width - 36);
    const availH = Math.max(180, stageRect.height - 28);
    const ratio = state.srcPreviewCanvas.width / state.srcPreviewCanvas.height;
    let displayW = availW, displayH = displayW / ratio;
    if (displayH > availH) { displayH = availH; displayW = displayH * ratio; }
    dom.compareFrame.style.width = `${Math.floor(displayW)}px`;
    dom.compareFrame.style.height = `${Math.floor(displayH)}px`;
  }

  function loadFileToCanvas(file, maxDim, callback) {
    if (!file || !file.type.startsWith('image/')) {
      showToast('请上传有效的图片文件（JPG / PNG / WebP）');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => showToast('读取图片失败，请重试');
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => showToast('无法解码该图片格式');
      img.onload = () => {
        let tw = img.naturalWidth, th = img.naturalHeight;
        if (maxDim && Math.max(tw, th) > maxDim) {
          const s = maxDim / Math.max(tw, th);
          tw = Math.max(1, Math.round(tw * s)); th = Math.max(1, Math.round(th * s));
        }
        const canvas = document.createElement('canvas');
        canvas.width = tw; canvas.height = th;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, tw, th);
        callback(canvas, file.name);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function bindDropzone(dropzoneEl, inputEl, onFile) {
    dropzoneEl.addEventListener('click', () => inputEl.click());
    dropzoneEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputEl.click(); }
    });
    inputEl.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) onFile(file);
      inputEl.value = '';
    });
    ['dragenter', 'dragover'].forEach((evt) => {
      dropzoneEl.addEventListener(evt, (e) => { e.preventDefault(); e.stopPropagation(); dropzoneEl.classList.add('is-dragover'); });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      dropzoneEl.addEventListener(evt, (e) => { e.preventDefault(); e.stopPropagation(); dropzoneEl.classList.remove('is-dragover'); });
    });
    dropzoneEl.addEventListener('drop', (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) onFile(file);
    });
  }

  // ---------------------------------------------------------------------------
  // Real-Time Coalesced Rendering Loop
  // ---------------------------------------------------------------------------
  function hasAnyHslEdits(hsl) {
    if (!hsl) return false;
    return Object.keys(hsl).some((k) => hsl[k].h !== 0 || hsl[k].s !== 0 || hsl[k].l !== 0);
  }

  function getActiveEngineParams(includeZebra) {
    const curveInfo = state.curveData || (state.curveEditor ? state.curveEditor.getCurveData() : null);
    return Object.assign({}, state.params, {
      presetProfile: state.refPresetProfile,
      blendRefStats: state.params.blendMix > 0.005 ? state.blendRefStats : null,
      blendPresetProfile: state.params.blendMix > 0.005 ? state.blendPresetProfile : null,
      hasHslEdits: hasAnyHslEdits(state.params.hsl),
      curveLUTs: curveInfo ? curveInfo.luts : null,
      curveIdentity: curveInfo ? curveInfo.isIdentity : true,
      zebra: includeZebra ? state.showZebra : false
    });
  }

  function scheduleRender() {
    if (state.renderScheduled) return;
    state.renderScheduled = true;
    requestAnimationFrame(() => {
      state.renderScheduled = false;
      performPreviewRender();
    });
  }

  function performPreviewRender() {
    if (!state.srcPreviewImageData || !state.srcStats || !state.refStats) return;

    const t0 = performance.now();
    const engParams = getActiveEngineParams(true);
    ColorEngine.renderPreview(
      state.srcPreviewImageData,
      state.dstPreviewImageData,
      state.srcStats,
      state.refStats,
      engParams
    );

    const gCtx = dom.canvasGraded.getContext('2d');
    gCtx.putImageData(state.dstPreviewImageData, 0, 0);
    ColorEngine.drawCinemaOverlays(gCtx, dom.canvasGraded.width, dom.canvasGraded.height, engParams);

    if (state.viewMode === 'side') {
      const sCtx = dom.canvasSideGraded.getContext('2d');
      sCtx.putImageData(state.dstPreviewImageData, 0, 0);
      ColorEngine.drawCinemaOverlays(sCtx, dom.canvasSideGraded.width, dom.canvasSideGraded.height, engParams);
    }

    const outHist = ColorEngine.computeFastHistogram(state.dstPreviewImageData);
    if (state.scopeSource === 'out') renderHistogram(outHist);
    if (state.scopeSource === 'vec') renderVectorscope(state.dstPreviewImageData);
    if (state.lutCube3D && state.scopeSource === '3d') {
      state.lutCube3D.updateFromEngine(ColorEngine, state.srcStats, state.refStats, engParams);
    }
    if (state.curveEditor) {
      if (state.scopeSource === 'out') state.curveEditor.setHistogram(outHist);
      state.curveEditor.setEngineTonePts(ColorEngine.evaluateToneCurve(state.srcStats, state.refStats, engParams));
    }

    dom.statusPerf.textContent = `${(performance.now() - t0).toFixed(1)} ms`;
  }

  // ---------------------------------------------------------------------------
  // Quad A/B/C/D Snapshot PK Matrix (4th View Mode)
  // ---------------------------------------------------------------------------
  async function initDefaultQuadSnapshots() {
    if (state.quadSnapshots.length === 4) return;
    const seeds = ['fuji-classic-neg', 'wong-kar-wai', 'japanese-airy', 'leica-monochrom'];
    const labels = ['方案 A', '方案 B', '方案 C', '方案 D'];
    state.quadSnapshots = [];
    for (let i = 0; i < 4; i++) {
      const preset = Presets.list.find((p) => p.id === seeds[i]) || Presets.list[i];
      const rStats = await ensurePresetStats(preset.id);
      const p = createDefaultParams();
      state.quadSnapshots.push({
        slotLabel: labels[i],
        presetId: preset.id,
        name: preset.name,
        subtitle: preset.subtitle,
        params: p,
        refStats: rStats,
        refPresetProfile: preset.profile
      });
    }
  }

  function pinCurrentToQuadSlot(slotIdx) {
    const labels = ['方案 A', '方案 B', '方案 C', '方案 D'];
    const idx = Number.isInteger(slotIdx) ? slotIdx : state.quadNextSlot;
    state.quadSnapshots[idx] = {
      slotLabel: labels[idx],
      presetId: state.activePresetId,
      name: getDisplayRecipeName(),
      subtitle: state.refSubtitle,
      params: JSON.parse(JSON.stringify(state.params)),
      refStats: state.refStats,
      refPresetProfile: state.refPresetProfile
    };
    state.quadNextSlot = (idx + 1) % 4;
    showToast(`已将当前调色存入比稿 ${labels[idx]}`);
    if (state.viewMode === 'quad') renderQuadSnapshots();
  }

  async function renderQuadSnapshots() {
    if (!state.srcPreviewCanvas || !state.srcStats) return;
    await initDefaultQuadSnapshots();

    dom.quadGrid.innerHTML = '';
    const sw = 380;
    const sh = Math.max(150, Math.round((state.srcPreviewCanvas.height / state.srcPreviewCanvas.width) * sw));
    const smallC = document.createElement('canvas');
    smallC.width = sw; smallC.height = sh;
    smallC.getContext('2d').drawImage(state.srcPreviewCanvas, 0, 0, sw, sh);
    const smallSrcData = smallC.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh);

    state.quadSnapshots.forEach((snap, idx) => {
      const card = document.createElement('div');
      card.className = 'quad-card';
      card.innerHTML = `
        <canvas width="${sw}" height="${sh}"></canvas>
        <span class="quad-tag">${snap.slotLabel} · ${snap.name}</span>
        <button type="button" class="quad-pin-btn" title="用当前调色覆盖此槽位">覆盖此处</button>
      `;

      const c = card.querySelector('canvas');
      const dst = c.getContext('2d').createImageData(sw, sh);
      const curveLuts = {
        master: CurveEditor.buildSplineLut256(snap.params.curvePoints.master),
        r: CurveEditor.buildSplineLut256(snap.params.curvePoints.r),
        g: CurveEditor.buildSplineLut256(snap.params.curvePoints.g),
        b: CurveEditor.buildSplineLut256(snap.params.curvePoints.b)
      };
      const engP = Object.assign({}, snap.params, {
        presetProfile: snap.refPresetProfile,
        hasHslEdits: hasAnyHslEdits(snap.params.hsl),
        curveLUTs: curveLuts,
        curveIdentity: false
      });
      ColorEngine.renderPreview(smallSrcData, dst, state.srcStats, snap.refStats, engP);
      c.getContext('2d').putImageData(dst, 0, 0);

      card.addEventListener('click', (e) => {
        if (e.target.closest('.quad-pin-btn')) {
          e.stopPropagation();
          pinCurrentToQuadSlot(idx);
          return;
        }
        // Apply this snapshot back to main workspace
        state.aiLookTitle = null;
        state.params = JSON.parse(JSON.stringify(snap.params));
        state.refStats = snap.refStats;
        state.refPresetProfile = snap.refPresetProfile;
        state.activePresetId = snap.presetId;
        state.refSourceName = snap.name;
        state.refSubtitle = snap.subtitle;
        if (state.curveEditor) {
          state.curveEditor.setPoints(state.params.curvePoints);
          state.curveData = state.curveEditor.getCurveData();
        }
        syncControlsUI();
        updatePresetActiveUI();
        renderSwatchesAndLab(snap.refStats);
        setViewMode('compare');
        scheduleRender();
        showToast(`已切回 ${snap.slotLabel}：${snap.name}`);
      });

      dom.quadGrid.appendChild(card);
    });
  }

  // ---------------------------------------------------------------------------
  // 2D Split-Toning Wheels & Optical Eyedropper Loupe
  // ---------------------------------------------------------------------------
  function bindColorWheel(wheelEl, puckEl, keyA, keyB) {
    const MAX_LAB = 18;
    const updateFromPointer = (clientX, clientY) => {
      const rect = wheelEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5, cy = rect.top + rect.height * 0.5;
      const r = rect.width * 0.5 - 5;
      let dx = (clientX - cx) / r, dy = (clientY - cy) / r;
      const dist = Math.hypot(dx, dy);
      if (dist > 1) { dx /= dist; dy /= dist; }
      state.params[keyA] = Math.round(-dy * MAX_LAB * 10) / 10;
      state.params[keyB] = Math.round(dx * MAX_LAB * 10) / 10;
      syncWheelPucks();
      scheduleRender();
    };
    let dragging = false;
    wheelEl.addEventListener('pointerdown', (e) => { dragging = true; wheelEl.setPointerCapture(e.pointerId); updateFromPointer(e.clientX, e.clientY); });
    wheelEl.addEventListener('pointermove', (e) => { if (dragging) updateFromPointer(e.clientX, e.clientY); });
    const end = (e) => {
      if (!dragging) return;
      dragging = false;
      if (wheelEl.hasPointerCapture(e.pointerId)) wheelEl.releasePointerCapture(e.pointerId);
      pushHistory();
    };
    wheelEl.addEventListener('pointerup', end);
    wheelEl.addEventListener('pointercancel', end);
    wheelEl.addEventListener('dblclick', () => {
      state.params[keyA] = 0; state.params[keyB] = 0;
      syncWheelPucks(); pushHistory(); scheduleRender(); showToast('已归零分离色调色盘');
    });
  }

  function syncWheelPucks() {
    const MAX_LAB = 18;
    const setPuck = (puckEl, vecEl, aVal, bVal) => {
      const nx = Math.max(-1, Math.min(1, (bVal || 0) / MAX_LAB));
      const ny = Math.max(-1, Math.min(1, -(aVal || 0) / MAX_LAB));
      const px = 50 + nx * 42;
      const py = 50 + ny * 42;
      puckEl.style.left = `${px}%`;
      puckEl.style.top = `${py}%`;
      if (vecEl) {
        vecEl.setAttribute('x2', px.toFixed(1));
        vecEl.setAttribute('y2', py.toFixed(1));
      }
    };
    setPuck(dom.puckShadows, dom.vecShadows, state.params.splitShadowA, state.params.splitShadowB);
    setPuck(dom.puckHighlights, dom.vecHighlights, state.params.splitHighA, state.params.splitHighB);
    if (dom.valWheelShadows) {
      dom.valWheelShadows.textContent = `a ${(state.params.splitShadowA || 0).toFixed(1)} · b ${(state.params.splitShadowB || 0).toFixed(1)}`;
    }
    if (dom.valWheelHighlights) {
      dom.valWheelHighlights.textContent = `a ${(state.params.splitHighA || 0).toFixed(1)} · b ${(state.params.splitHighB || 0).toFixed(1)}`;
    }
  }

  function setProbeMode(enabled) {
    state.isProbing = enabled;
    dom.btnProbeToggle.classList.toggle('is-active', enabled);
    dom.compareFrame.classList.toggle('is-probing', enabled);
    if (!enabled) dom.pixelLoupe.hidden = true;
    showToast(enabled ? '光学取色探针已开启：悬停画面查看实时色彩与肤色权重' : '已关闭取色探针');
  }

  function handleCanvasProbe(e) {
    if (!state.isProbing || !state.srcPreviewImageData || !state.srcStats || !state.refStats) {
      dom.pixelLoupe.hidden = true;
      return;
    }
    const rect = dom.compareFrame.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width, ry = (e.clientY - rect.top) / rect.height;
    if (rx < 0 || rx > 1 || ry < 0 || ry > 1) { dom.pixelLoupe.hidden = true; return; }

    const imgW = state.srcPreviewImageData.width, imgH = state.srcPreviewImageData.height;
    const px = Math.min(imgW - 1, Math.max(0, Math.floor(rx * imgW)));
    const py = Math.min(imgH - 1, Math.max(0, Math.floor(ry * imgH)));
    const idx = (py * imgW + px) * 4, d = state.srcPreviewImageData.data;

    const info = ColorEngine.probePixel(d[idx], d[idx + 1], d[idx + 2], state.srcStats, state.refStats, getActiveEngineParams(false));
    dom.loupeInDot.style.backgroundColor = info.inHex;
    dom.loupeOutDot.style.backgroundColor = info.outHex;
    dom.loupeHexPair.textContent = `${info.inHex} → ${info.outHex}`;
    dom.loupeLabVal.textContent = `L ${info.outLab[0].toFixed(0)} a ${info.outLab[1].toFixed(0)} b ${info.outLab[2].toFixed(0)}`;
    dom.loupeSkinVal.textContent = `肤色权重 ${Math.round(info.skinWeight * 100)}%`;

    // Render 5x5 Optical Pixel Magnifier
    if (dom.loupeMagnifier) {
      const mCtx = dom.loupeMagnifier.getContext('2d');
      const sampleData = state.dstPreviewImageData || state.srcPreviewImageData;
      const sd = sampleData.data;
      const cell = 11;
      mCtx.clearRect(0, 0, 55, 55);
      for (let dy = -2; dy <= 2; dy++) {
        const sy = Math.min(imgH - 1, Math.max(0, py + dy));
        for (let dx = -2; dx <= 2; dx++) {
          const sx = Math.min(imgW - 1, Math.max(0, px + dx));
          const sp = (sy * imgW + sx) * 4;
          mCtx.fillStyle = `rgb(${sd[sp]},${sd[sp + 1]},${sd[sp + 2]})`;
          mCtx.fillRect((dx + 2) * cell, (dy + 2) * cell, cell, cell);
        }
      }
      mCtx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      mCtx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        mCtx.beginPath(); mCtx.moveTo(i * cell + 0.5, 0); mCtx.lineTo(i * cell + 0.5, 55); mCtx.stroke();
        mCtx.beginPath(); mCtx.moveTo(0, i * cell + 0.5); mCtx.lineTo(55, i * cell + 0.5); mCtx.stroke();
      }
      mCtx.strokeStyle = '#D49A4E';
      mCtx.lineWidth = 1.5;
      mCtx.strokeRect(2 * cell + 0.5, 2 * cell + 0.5, cell - 1, cell - 1);
    }

    const stageRect = dom.viewportStage.getBoundingClientRect();
    let lx = e.clientX - stageRect.left + 16, ly = e.clientY - stageRect.top - 74;
    if (lx + 272 > stageRect.width) lx = e.clientX - stageRect.left - 280;
    if (ly < 8) ly = e.clientY - stageRect.top + 18;
    dom.pixelLoupe.style.left = `${lx}px`;
    dom.pixelLoupe.style.top = `${ly}px`;
    dom.pixelLoupe.hidden = false;
  }

  // ---------------------------------------------------------------------------
  // Gallery & 5-Style Frame Designer Modals
  // ---------------------------------------------------------------------------
  async function openGalleryModal() {
    if (!state.srcPreviewCanvas || !state.srcStats) return;
    dom.galleryModal.hidden = false;
    dom.galleryGrid.innerHTML = '';

    const sw = 280, sh = Math.max(120, Math.round((state.srcPreviewCanvas.height / state.srcPreviewCanvas.width) * sw));
    const smallC = document.createElement('canvas');
    smallC.width = sw; smallC.height = sh;
    smallC.getContext('2d').drawImage(state.srcPreviewCanvas, 0, 0, sw, sh);
    const smallSrcData = smallC.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh);

    for (const preset of Presets.list) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'gallery-tile' + (state.activePresetId === preset.id ? ' is-active' : '');
      tile.innerHTML = `
        <div class="gallery-canvas-wrap"><canvas width="${sw}" height="${sh}"></canvas></div>
        <div class="gallery-tile-title">${preset.name}</div>
        <div class="gallery-tile-sub">${preset.tag} · ${preset.subtitle}</div>
      `;
      tile.addEventListener('click', () => {
        applyBuiltInPreset(preset.id);
        closeGalleryModal();
        showToast(`已应用滤镜：${preset.name}`);
      });
      dom.galleryGrid.appendChild(tile);

      const tileCanvas = tile.querySelector('canvas');
      const rStats = await ensurePresetStats(preset.id);
      const dstData = tileCanvas.getContext('2d').createImageData(sw, sh);
      const tileParams = Object.assign({}, getActiveEngineParams(false), { presetProfile: preset.profile, blendRefStats: null, blendMix: 0 });
      ColorEngine.renderPreview(smallSrcData, dstData, state.srcStats, rStats, tileParams);
      tileCanvas.getContext('2d').putImageData(dstData, 0, 0);
    }
  }

  function closeGalleryModal() { dom.galleryModal.hidden = true; }

  function renderFramePreviewModal() {
    if (!dom.canvasGraded.width) return;
    const engParams = getActiveEngineParams(false);
    const framed = ColorEngine.renderFramedPrintCanvas(dom.canvasGraded, {
      frameStyle: state.frameStyle,
      showSwatches: state.frameShowSwatches,
      presetName: getDisplayRecipeName(),
      subtitle: state.refSubtitle,
      mode: state.params.mode,
      strength: state.params.strength,
      lutSize: state.lutGridSize,
      origCanvas: dom.canvasOriginal,
      tonePts: ColorEngine.evaluateToneCurve(state.srcStats, state.refStats, engParams),
      swatches: [dom.hexShadows.textContent, dom.hexMidtones.textContent, dom.hexHighlights.textContent]
    });
    dom.canvasFramePreview.width = framed.width;
    dom.canvasFramePreview.height = framed.height;
    dom.canvasFramePreview.getContext('2d').drawImage(framed, 0, 0);
  }

  function openFrameModal() { dom.frameModal.hidden = false; renderFramePreviewModal(); }
  function closeFrameModal() { dom.frameModal.hidden = true; }

  // ---------------------------------------------------------------------------
  // Vernier Controls Sync & Console Tabs
  // ---------------------------------------------------------------------------
  function updateSliderTrack(inputEl) {
    const min = parseFloat(inputEl.min), max = parseFloat(inputEl.max), val = parseFloat(inputEl.value);
    const pct = ((val - min) / (max - min)) * 100;
    if (inputEl.classList.contains('range-bi')) {
      const zeroPct = ((0 - min) / (max - min)) * 100;
      inputEl.style.setProperty('--fill-start', `${Math.min(zeroPct, pct)}%`);
      inputEl.style.setProperty('--fill-end', `${Math.max(zeroPct, pct)}%`);
    } else {
      inputEl.style.setProperty('--pct', `${pct}%`);
    }
    if (FilmLab.LiquidGlass) FilmLab.LiquidGlass.updateSliderThumb(inputEl);
  }

  const DEFAULT_PARAMS_REF = createDefaultParams();

  function setItemModified(inputEl, isModified) {
    const item = inputEl ? inputEl.closest('.control-item') : null;
    if (item) item.classList.toggle('is-modified', Boolean(isModified));
  }

  function syncControlsUI() {
    const p = state.params;
    const d = DEFAULT_PARAMS_REF;
    const isV2 = p.mode === 'v2';

    dom.btnModeV1.classList.toggle('is-active', !isV2);
    dom.btnModeV1.setAttribute('aria-checked', String(!isV2));
    dom.btnModeV2.classList.toggle('is-active', isV2);
    dom.btnModeV2.setAttribute('aria-checked', String(isV2));

    const badgeTxt = isV2 ? '成片 · V2' : '成片 · V1';
    dom.badgeGraded.textContent = badgeTxt;
    dom.badgeSideGraded.textContent = badgeTxt;
    dom.badgeGraded.classList.toggle('is-v1', !isV2);
    dom.badgeSideGraded.classList.toggle('is-v1', !isV2);

    dom.engineModePill.textContent = isV2 ? 'V2' : 'V1';
    dom.engineModePill.classList.toggle('is-v2', isV2);
    dom.engineModePill.classList.toggle('is-v1', !isV2);

    const fmtSigned = (v) => (v > 0 ? '+' + v : String(v));

    dom.sliderStrength.value = Math.round(p.strength * 100);
    dom.valStrength.textContent = `${Math.round(p.strength * 100)}%`;
    updateSliderTrack(dom.sliderStrength);
    setItemModified(dom.sliderStrength, Math.abs(p.strength - d.strength) > 0.005);

    dom.sliderExposure.value = Math.round(p.exposure * 100);
    dom.valExposure.textContent = (p.exposure > 0 ? '+' : '') + p.exposure.toFixed(2);
    updateSliderTrack(dom.sliderExposure);
    setItemModified(dom.sliderExposure, Math.abs(p.exposure) > 0.005);

    dom.sliderContrast.value = Math.round(p.contrastAdjust);
    dom.valContrast.textContent = fmtSigned(Math.round(p.contrastAdjust));
    updateSliderTrack(dom.sliderContrast);
    setItemModified(dom.sliderContrast, Math.round(p.contrastAdjust) !== 0);

    dom.sliderSaturation.value = Math.round(p.saturationAdjust);
    dom.valSaturation.textContent = fmtSigned(Math.round(p.saturationAdjust));
    updateSliderTrack(dom.sliderSaturation);
    setItemModified(dom.sliderSaturation, Math.round(p.saturationAdjust) !== 0);

    dom.sliderTemp.value = Math.round(p.tempShift);
    dom.valTemp.textContent = fmtSigned(Math.round(p.tempShift));
    setItemModified(dom.sliderTemp, Math.round(p.tempShift) !== 0);

    dom.sliderTint.value = Math.round(p.tintShift);
    dom.valTint.textContent = fmtSigned(Math.round(p.tintShift));
    setItemModified(dom.sliderTint, Math.round(p.tintShift) !== 0);

    dom.sliderSkin.value = Math.round(p.skinProtect * 100);
    dom.valSkin.textContent = `${Math.round(p.skinProtect * 100)}%`;
    dom.sliderSkin.disabled = !isV2;
    updateSliderTrack(dom.sliderSkin);
    setItemModified(dom.sliderSkin, Math.abs(p.skinProtect - d.skinProtect) > 0.005);

    // HSL & Color Chrome
    dom.sliderChromeDepth.value = Math.round((p.chromeDepth || 0) * 100);
    dom.valChromeDepth.textContent = `${Math.round((p.chromeDepth || 0) * 100)}%`;
    updateSliderTrack(dom.sliderChromeDepth);
    setItemModified(dom.sliderChromeDepth, (p.chromeDepth || 0) > 0.005);

    dom.sliderChromeBlue.value = Math.round((p.chromeBlue || 0) * 100);
    dom.valChromeBlue.textContent = `${Math.round((p.chromeBlue || 0) * 100)}%`;
    updateSliderTrack(dom.sliderChromeBlue);
    setItemModified(dom.sliderChromeBlue, (p.chromeBlue || 0) > 0.005);

    const hObj = p.hsl[state.activeHue] || { h: 0, s: 0, l: 0 };
    dom.hslActiveLabel.textContent = `当前通道：${HUE_LABELS[state.activeHue]}`;
    if (dom.panelTabHsl) {
      dom.panelTabHsl.style.setProperty('--active-hue-color', HUE_COLORS[state.activeHue] || '#DF3B48');
    }
    dom.hueDots.forEach((dot) => {
      const k = dot.dataset.hue;
      const ch = p.hsl[k];
      const edited = Boolean(ch && (ch.h !== 0 || ch.s !== 0 || ch.l !== 0));
      dot.classList.toggle('is-active', k === state.activeHue);
      dot.classList.toggle('has-edits', edited);
    });
    dom.sliderHslH.value = hObj.h; dom.valHslH.textContent = `${fmtSigned(hObj.h)}°`; updateSliderTrack(dom.sliderHslH);
    dom.sliderHslS.value = hObj.s; dom.valHslS.textContent = fmtSigned(hObj.s); updateSliderTrack(dom.sliderHslS);
    dom.sliderHslL.value = hObj.l; dom.valHslL.textContent = fmtSigned(hObj.l); updateSliderTrack(dom.sliderHslL);
    setItemModified(dom.sliderHslH, hObj.h !== 0);
    setItemModified(dom.sliderHslS, hObj.s !== 0);
    setItemModified(dom.sliderHslL, hObj.l !== 0);

    // Darkroom & Creative
    dom.sliderLift.value = Math.round(p.shadowLift);
    dom.valLift.textContent = `${Math.round(p.shadowLift)}`;
    dom.sliderLift.disabled = !isV2;
    updateSliderTrack(dom.sliderLift);
    setItemModified(dom.sliderLift, Math.round(p.shadowLift) !== d.shadowLift);

    dom.sliderRolloff.value = Math.round(p.highlightRolloff * 100);
    dom.valRolloff.textContent = `${Math.round(p.highlightRolloff * 100)}%`;
    dom.sliderRolloff.disabled = !isV2;
    updateSliderTrack(dom.sliderRolloff);
    setItemModified(dom.sliderRolloff, Math.abs(p.highlightRolloff - d.highlightRolloff) > 0.005);

    dom.sliderBloom.value = Math.round(p.bloom * 100);
    dom.valBloom.textContent = `${Math.round(p.bloom * 100)}%`;
    updateSliderTrack(dom.sliderBloom);
    setItemModified(dom.sliderBloom, Math.abs(p.bloom - d.bloom) > 0.005);

    dom.sliderVignette.value = Math.round(p.vignette * 100);
    dom.valVignette.textContent = `${Math.round(p.vignette * 100)}%`;
    updateSliderTrack(dom.sliderVignette);
    setItemModified(dom.sliderVignette, Math.abs(p.vignette - d.vignette) > 0.005);

    dom.sliderGrain.value = Math.round(p.grain * 100);
    dom.valGrain.textContent = `${Math.round(p.grain * 100)}%`;
    updateSliderTrack(dom.sliderGrain);
    setItemModified(dom.sliderGrain, Math.abs(p.grain - d.grain) > 0.005);

    dom.selectBlendPreset.value = p.blendPresetId;
    dom.sliderBlendMix.value = Math.round((p.blendMix || 0) * 100);
    dom.valBlendMix.textContent = `${Math.round((p.blendMix || 0) * 100)}%`;
    updateSliderTrack(dom.sliderBlendMix);

    dom.sliderLightLeak.value = Math.round((p.lightLeak || 0) * 100);
    dom.valLightLeak.textContent = `${Math.round((p.lightLeak || 0) * 100)}%`;
    updateSliderTrack(dom.sliderLightLeak);
    setItemModified(dom.sliderLightLeak, (p.lightLeak || 0) > 0.005);

    dom.sliderChroma.value = Math.round((p.chromaAb || 0) * 100);
    dom.valChroma.textContent = `${Math.round((p.chromaAb || 0) * 100)}%`;
    updateSliderTrack(dom.sliderChroma);
    setItemModified(dom.sliderChroma, (p.chromaAb || 0) > 0.005);

    dom.btnToggleAnamorphic.classList.toggle('is-active', Boolean(p.anamorphic));
    dom.btnToggleDatestamp.classList.toggle('is-active', Boolean(p.dateStamp));

    dom.lockChips.forEach((chip) => {
      const k = chip.dataset.lock;
      const active = p.zoneLocks[k] !== false;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });

    syncWheelPucks();
    dom.statusPreset.textContent = getDisplayRecipeName();
    dom.v2Controls.forEach((el) => el.classList.toggle('is-disabled', !isV2));

    if (dom.dotTabHsl) {
      const hslDirty = (p.chromeDepth || 0) > 0.005 || (p.chromeBlue || 0) > 0.005 || hasAnyHslEdits(p.hsl);
      dom.dotTabHsl.hidden = !hslDirty;
    }
    if (dom.dotTabCreative) {
      const creativeDirty =
        (p.blendMix || 0) > 0.005 ||
        Math.abs(p.splitShadowA || 0) + Math.abs(p.splitShadowB || 0) + Math.abs(p.splitHighA || 0) + Math.abs(p.splitHighB || 0) > 0.01 ||
        Math.abs(p.bloom - 0.12) > 0.005 ||
        Math.abs(p.vignette - 0.18) > 0.005 ||
        Math.abs(p.grain - 0.14) > 0.005 ||
        Math.round(p.shadowLift) !== 10 ||
        Math.abs(p.highlightRolloff - 0.55) > 0.005 ||
        (p.lightLeak || 0) > 0.005 ||
        (p.chromaAb || 0) > 0.005 ||
        Boolean(p.anamorphic) ||
        Boolean(p.dateStamp);
      dom.dotTabCreative.hidden = !creativeDirty;
    }
    syncCurveModifiedDots();
  }

  function syncCurveModifiedDots() {
    if (!state.curveEditor || !dom.chPills) return;
    const mods = state.curveEditor.getModifiedChannels();
    dom.chPills.forEach((pill) => {
      pill.classList.toggle('has-edits', Boolean(mods[pill.dataset.ch]));
    });
  }

  function setMode(mode) {
    if (state.params.mode === mode) return;
    state.params.mode = mode;
    pushHistory();
    syncControlsUI();
    scheduleRender();
  }

  function setConsoleTab(tab) {
    state.activeConsoleTab = tab;
    [
      { id: 'tone', btn: dom.tabTone, panel: dom.panelTabTone },
      { id: 'hsl', btn: dom.tabHsl, panel: dom.panelTabHsl },
      { id: 'creative', btn: dom.tabCreative, panel: dom.panelTabCreative }
    ].forEach((item) => {
      const active = item.id === tab;
      item.btn.classList.toggle('is-active', active);
      item.btn.setAttribute('aria-selected', String(active));
      item.panel.hidden = !active;
    });
    if (FilmLab.LiquidGlass) {
      FilmLab.LiquidGlass.syncAllSliders();
      FilmLab.LiquidGlass.syncAllSegmented();
    }
  }

  function attachInlineEdit(valEl, inputEl, onCommitValue, isFloatEV) {
    if (!valEl || !inputEl) return;
    valEl.title = '点击直接输入精确数值';
    valEl.addEventListener('click', () => {
      if (inputEl.disabled || valEl.querySelector('input')) return;
      const minRaw = parseFloat(inputEl.min), maxRaw = parseFloat(inputEl.max);
      const minDisp = isFloatEV ? minRaw / 100 : minRaw;
      const maxDisp = isFloatEV ? maxRaw / 100 : maxRaw;
      const curDisp = isFloatEV ? (parseFloat(inputEl.value) / 100).toFixed(2) : String(Math.round(parseFloat(inputEl.value)));

      const editor = document.createElement('input');
      editor.type = 'number';
      editor.className = 'inline-val-input';
      editor.min = String(minDisp);
      editor.max = String(maxDisp);
      editor.step = isFloatEV ? '0.05' : '1';
      editor.value = curDisp;

      valEl.textContent = '';
      valEl.appendChild(editor);
      editor.focus();
      editor.select();

      let finished = false;
      const commit = (apply) => {
        if (finished) return;
        finished = true;
        if (apply) {
          const parsed = parseFloat(editor.value);
          if (Number.isFinite(parsed)) {
            const clampedDisp = Math.max(minDisp, Math.min(maxDisp, parsed));
            const rawVal = isFloatEV ? Math.round(clampedDisp * 100) : Math.round(clampedDisp);
            inputEl.value = String(rawVal);
            onCommitValue(rawVal);
            return;
          }
        }
        syncControlsUI();
      };

      editor.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); commit(true); }
        else if (e.key === 'Escape') { e.preventDefault(); commit(false); }
      });
      editor.addEventListener('blur', () => commit(true));
    });
  }

  function bindSliders() {
    const attach = (inputEl, valEl, key, toStateVal, defaultVal) => {
      const resetSingle = () => {
        if (inputEl.disabled) return;
        state.params[key] = defaultVal;
        pushHistory();
        syncControlsUI();
        scheduleRender();
        showToast('已重置该项参数');
      };
      inputEl.addEventListener('input', () => {
        state.params[key] = toStateVal(parseFloat(inputEl.value));
        syncControlsUI();
        scheduleRender();
      });
      inputEl.addEventListener('change', () => pushHistory());
      inputEl.addEventListener('dblclick', resetSingle);
      attachInlineEdit(valEl, inputEl, (rawVal) => {
        state.params[key] = toStateVal(rawVal);
        pushHistory();
        syncControlsUI();
        scheduleRender();
      }, key === 'exposure');
      const item = inputEl.closest('.control-item');
      const labelEl = item ? item.querySelector('.control-label') : null;
      if (labelEl) {
        labelEl.style.cursor = 'pointer';
        labelEl.title = '双击恢复默认值';
        labelEl.addEventListener('dblclick', resetSingle);
      }
    };

    const defaults = createDefaultParams();
    attach(dom.sliderStrength, dom.valStrength, 'strength', (v) => v / 100, defaults.strength);
    attach(dom.sliderExposure, dom.valExposure, 'exposure', (v) => v / 100, defaults.exposure);
    attach(dom.sliderContrast, dom.valContrast, 'contrastAdjust', (v) => v, defaults.contrastAdjust);
    attach(dom.sliderSaturation, dom.valSaturation, 'saturationAdjust', (v) => v, defaults.saturationAdjust);
    attach(dom.sliderTemp, dom.valTemp, 'tempShift', (v) => v, defaults.tempShift);
    attach(dom.sliderTint, dom.valTint, 'tintShift', (v) => v, defaults.tintShift);
    attach(dom.sliderSkin, dom.valSkin, 'skinProtect', (v) => v / 100, defaults.skinProtect);
    attach(dom.sliderChromeDepth, dom.valChromeDepth, 'chromeDepth', (v) => v / 100, defaults.chromeDepth);
    attach(dom.sliderChromeBlue, dom.valChromeBlue, 'chromeBlue', (v) => v / 100, defaults.chromeBlue);
    attach(dom.sliderLift, dom.valLift, 'shadowLift', (v) => v, defaults.shadowLift);
    attach(dom.sliderRolloff, dom.valRolloff, 'highlightRolloff', (v) => v / 100, defaults.highlightRolloff);
    attach(dom.sliderBloom, dom.valBloom, 'bloom', (v) => v / 100, defaults.bloom);
    attach(dom.sliderVignette, dom.valVignette, 'vignette', (v) => v / 100, defaults.vignette);
    attach(dom.sliderGrain, dom.valGrain, 'grain', (v) => v / 100, defaults.grain);
    attach(dom.sliderBlendMix, dom.valBlendMix, 'blendMix', (v) => v / 100, defaults.blendMix);
    attach(dom.sliderLightLeak, dom.valLightLeak, 'lightLeak', (v) => v / 100, defaults.lightLeak);
    attach(dom.sliderChroma, dom.valChroma, 'chromaAb', (v) => v / 100, defaults.chromaAb);

    // 6-Hue HSL Sub-Sliders
    const bindHslSub = (el, valEl, prop) => {
      const resetSub = () => {
        state.params.hsl[state.activeHue][prop] = 0;
        pushHistory();
        syncControlsUI();
        scheduleRender();
      };
      el.addEventListener('input', () => {
        state.params.hsl[state.activeHue][prop] = parseInt(el.value, 10);
        syncControlsUI();
        scheduleRender();
      });
      el.addEventListener('change', () => pushHistory());
      el.addEventListener('dblclick', resetSub);
      attachInlineEdit(valEl, el, (rawVal) => {
        state.params.hsl[state.activeHue][prop] = rawVal;
        pushHistory();
        syncControlsUI();
        scheduleRender();
      }, false);
      const item = el.closest('.control-item');
      const labelEl = item ? item.querySelector('.control-label') : null;
      if (labelEl) {
        labelEl.style.cursor = 'pointer';
        labelEl.title = '双击归零';
        labelEl.addEventListener('dblclick', resetSub);
      }
    };
    bindHslSub(dom.sliderHslH, dom.valHslH, 'h');
    bindHslSub(dom.sliderHslS, dom.valHslS, 's');
    bindHslSub(dom.sliderHslL, dom.valHslL, 'l');
  }

  // ---------------------------------------------------------------------------
  // Theme Switcher, Zoom/Pan & 4-View Stage Modes
  // ---------------------------------------------------------------------------
  function applyTheme(theme, silent) {
    const next = theme === 'dark' ? 'dark' : 'light';
    state.theme = next;
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem(THEME_STORAGE_KEY, next); } catch (e) {}

    if (dom.themeToggleLabel) {
      dom.themeToggleLabel.textContent = next === 'dark' ? '灯箱' : '暗房';
    }
    if (dom.themeIconMoon) dom.themeIconMoon.hidden = next === 'dark';
    if (dom.themeIconSun) dom.themeIconSun.hidden = next !== 'dark';
    if (state.curveEditor) state.curveEditor.setTheme(next);
    if (state.scopeSource === 'ref' && state.refStats) renderHistogram(state.refStats.histogram);
    else if (state.scopeSource === 'out' && state.dstPreviewImageData) renderHistogram(ColorEngine.computeFastHistogram(state.dstPreviewImageData));
    if (!silent) showToast(next === 'dark' ? '已切换至专业暗房黑主题' : '已切换至暖棉纸灯箱主题');
  }

  function openShortcutsModal() {
    if (dom.shortcutsModal) dom.shortcutsModal.hidden = false;
  }

  function closeShortcutsModal() {
    if (dom.shortcutsModal) dom.shortcutsModal.hidden = true;
  }

  function setZenMode(enabled) {
    state.zenMode = Boolean(enabled);
    if (dom.appShell) dom.appShell.classList.toggle('is-zen', state.zenMode);
    if (dom.btnZenMode) dom.btnZenMode.classList.toggle('is-active', state.zenMode);
    fitCompareFrame();
    showToast(state.zenMode ? '已进入专注审片模式（按 F 或 Esc 退出）' : '已退出专注审片模式');
  }

  function applyPanAndZoomStyles() {
    dom.compareFrame.style.setProperty('--zoom', String(state.zoomLevel));
    dom.compareFrame.style.setProperty('--pan-x', `${Math.round(state.panX)}px`);
    dom.compareFrame.style.setProperty('--pan-y', `${Math.round(state.panY)}px`);
    const pannable = state.zoomLevel > 1.01 && (state.viewMode === 'single' || state.viewMode === 'compare');
    dom.compareFrame.classList.toggle('is-pannable', pannable && state.viewMode === 'single' && !state.isProbing);
    if (dom.btnZoomReset) dom.btnZoomReset.textContent = `${Math.round(state.zoomLevel * 100)}%`;
  }

  function setZoom(z) {
    state.zoomLevel = Math.max(0.75, Math.min(2.5, Math.round(z * 100) / 100));
    if (state.zoomLevel <= 1.01) {
      state.panX = 0;
      state.panY = 0;
    }
    applyPanAndZoomStyles();
  }

  function setViewMode(mode) {
    state.viewMode = mode;
    dom.viewSegBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.view === mode));

    const isSide = mode === 'side';
    const isQuad = mode === 'quad';
    const isSingle = mode === 'single';

    dom.compareFrame.hidden = isSide || isQuad;
    dom.sideBySideFrame.hidden = !isSide;
    dom.quadPkFrame.hidden = !isQuad;
    dom.compareFrame.classList.toggle('is-single', isSingle);
    applyPanAndZoomStyles();

    if (isQuad) {
      renderQuadSnapshots();
    } else if (isSide) {
      scheduleRender();
    } else if (isSingle) {
      dom.badgeGraded.style.opacity = '1';
      fitCompareFrame();
    } else {
      setSplitPercent(state.splitPercent);
      fitCompareFrame();
    }
  }

  function setSplitPercent(pct) {
    const clamped = Math.max(0, Math.min(100, pct));
    state.splitPercent = clamped;
    dom.compareFrame.style.setProperty('--split', `${clamped.toFixed(2)}%`);
    dom.splitDivider.setAttribute('aria-valuenow', String(Math.round(clamped)));
    if (dom.splitPctPill) dom.splitPctPill.textContent = `${Math.round(clamped)}%`;
    dom.badgeOriginal.style.opacity = clamped < 13 ? '0' : '1';
    dom.badgeGraded.style.opacity = clamped > 87 ? '0' : '1';
  }

  function bindCurtainInteraction() {
    const updateFromClientX = (clientX) => {
      const rect = dom.compareFrame.getBoundingClientRect();
      if (rect.width <= 0) return;
      setSplitPercent(((clientX - rect.left) / rect.width) * 100);
    };

    let panStartX = 0, panStartY = 0, panBaseX = 0, panBaseY = 0;
    let splitLastX = 0;

    dom.compareFrame.addEventListener('pointerdown', (e) => {
      if (state.isProbing) return;
      const canPan = state.zoomLevel > 1.01 && (state.viewMode === 'single' || (state.viewMode === 'compare' && (e.altKey || e.button === 1)));
      if (canPan) {
        e.preventDefault();
        state.isPanning = true;
        panStartX = e.clientX;
        panStartY = e.clientY;
        panBaseX = state.panX;
        panBaseY = state.panY;
        dom.compareFrame.classList.add('is-panning');
        dom.compareFrame.setPointerCapture(e.pointerId);
        return;
      }
      if (state.viewMode !== 'compare') return;
      state.isDraggingSplit = true;
      splitLastX = e.clientX;
      dom.compareFrame.classList.add('is-dragging');
      dom.compareFrame.setPointerCapture(e.pointerId);
      updateFromClientX(e.clientX);
    });

    dom.compareFrame.addEventListener('pointermove', (e) => {
      if (state.isPanning) {
        const maxPan = 320 * state.zoomLevel;
        state.panX = Math.max(-maxPan, Math.min(maxPan, panBaseX + (e.clientX - panStartX)));
        state.panY = Math.max(-maxPan, Math.min(maxPan, panBaseY + (e.clientY - panStartY)));
        applyPanAndZoomStyles();
        return;
      }
      if (state.isProbing) { handleCanvasProbe(e); return; }
      if (!state.isDraggingSplit) return;
      const dx = e.clientX - splitLastX;
      splitLastX = e.clientX;
      if (FilmLab.LiquidGlass) FilmLab.LiquidGlass.onSplitVelocity(dx);
      updateFromClientX(e.clientX);
    });

    dom.compareFrame.addEventListener('pointerleave', () => { dom.pixelLoupe.hidden = true; });

    const endDrag = (e) => {
      if (state.isPanning) {
        state.isPanning = false;
        dom.compareFrame.classList.remove('is-panning');
        if (dom.compareFrame.hasPointerCapture(e.pointerId)) dom.compareFrame.releasePointerCapture(e.pointerId);
      }
      if (!state.isDraggingSplit) return;
      state.isDraggingSplit = false;
      if (FilmLab.LiquidGlass) FilmLab.LiquidGlass.onSplitVelocity(0);
      dom.compareFrame.classList.remove('is-dragging');
      if (dom.compareFrame.hasPointerCapture(e.pointerId)) dom.compareFrame.releasePointerCapture(e.pointerId);
    };
    dom.compareFrame.addEventListener('pointerup', endDrag);
    dom.compareFrame.addEventListener('pointercancel', endDrag);

    dom.viewportStage.addEventListener('wheel', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      setZoom(state.zoomLevel + delta);
    }, { passive: false });

    dom.splitDivider.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); setSplitPercent(state.splitPercent - 2.5); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); setSplitPercent(state.splitPercent + 2.5); }
    });
    dom.splitDivider.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      setSplitPercent(50);
      showToast('对比分割线已归中 50%');
    });

    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement && document.activeElement.tagName;
      const isEditable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === 'Escape') {
        const hadModal =
          !dom.galleryModal.hidden ||
          !dom.frameModal.hidden ||
          (dom.exportModal && !dom.exportModal.hidden) ||
          (dom.recipeModal && !dom.recipeModal.hidden) ||
          (dom.aiSettingsModal && !dom.aiSettingsModal.hidden) ||
          (dom.shortcutsModal && !dom.shortcutsModal.hidden) ||
          (dom.aiIdeasPopover && !dom.aiIdeasPopover.hidden);
        if (!dom.galleryModal.hidden) closeGalleryModal();
        if (!dom.frameModal.hidden) closeFrameModal();
        if (dom.exportModal && !dom.exportModal.hidden) closeExportModal();
        if (dom.recipeModal && !dom.recipeModal.hidden) closeRecipeModal();
        if (dom.aiSettingsModal && !dom.aiSettingsModal.hidden) closeAiSettingsModal();
        if (dom.shortcutsModal && !dom.shortcutsModal.hidden) closeShortcutsModal();
        if (dom.aiIdeasPopover && !dom.aiIdeasPopover.hidden) toggleIdeasPopover(false);
        if (!hadModal && state.zenMode) setZenMode(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !isEditable) {
        e.preventDefault();
        if (e.shiftKey) redoHistory(); else undoHistory();
        return;
      }
      if (isEditable || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        if (dom.shortcutsModal && dom.shortcutsModal.hidden) openShortcutsModal();
        else closeShortcutsModal();
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        setZenMode(!state.zenMode);
        return;
      }
      if (e.key === 'd' || e.key === 'D') {
        applyTheme(state.theme === 'dark' ? 'light' : 'dark');
        return;
      }
      if (e.key === 'g' || e.key === 'G') {
        if (dom.galleryModal.hidden) openGalleryModal(); else closeGalleryModal();
        return;
      }
      if (e.key === '1') { setViewMode('compare'); return; }
      if (e.key === '2') { setViewMode('side'); return; }
      if (e.key === '3') { setViewMode('quad'); return; }
      if (e.key === '4') { setViewMode('single'); return; }
      if (e.key === '=' || e.key === '+') { e.preventDefault(); setZoom(state.zoomLevel + 0.25); return; }
      if (e.key === '-' || e.key === '_') { e.preventDefault(); setZoom(state.zoomLevel - 0.25); return; }
      if (e.key === '0') { e.preventDefault(); setZoom(1); return; }

      if (e.code === 'Space' && !e.repeat && tag !== 'BUTTON' && dom.galleryModal.hidden && dom.frameModal.hidden && (!dom.aiSettingsModal || dom.aiSettingsModal.hidden) && (!dom.shortcutsModal || dom.shortcutsModal.hidden)) {
        e.preventDefault();
        dom.compareFrame.classList.add('is-peeking');
        dom.badgeGraded.textContent = '速览原片';
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space' && dom.compareFrame.classList.contains('is-peeking')) {
        dom.compareFrame.classList.remove('is-peeking');
        dom.badgeGraded.textContent = state.params.mode === 'v2' ? '成片 · V2' : '成片 · V1';
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Exports
  // ---------------------------------------------------------------------------
  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function exportCubeLUT() {
    if (!state.srcStats || !state.refStats) return;
    const size = state.lutGridSize;
    const title = `${state.refLutTitle}_${state.params.mode.toUpperCase()}`;
    const cubeText = ColorEngine.generateCubeLUT(state.srcStats, state.refStats, getActiveEngineParams(false), title, size);
    const filename = `${title}_${size}x${size}x${size}.cube`;
    triggerBlobDownload(new Blob([cubeText], { type: 'text/plain;charset=utf-8' }), filename);
    showToast(`已导出 ${size}³ 3D LUT：${filename}`);
  }

  function renderFullResGradedCanvas(maxEdge) {
    const fullCanvas = state.srcFullCanvas;
    let w = fullCanvas.width, h = fullCanvas.height;
    let sourceCanvas = fullCanvas;
    if (maxEdge && maxEdge > 0 && Math.max(w, h) > maxEdge) {
      const s = maxEdge / Math.max(w, h);
      w = Math.max(1, Math.round(w * s));
      h = Math.max(1, Math.round(h * s));
      const scaled = document.createElement('canvas');
      scaled.width = w; scaled.height = h;
      const sCtx = scaled.getContext('2d', { willReadFrequently: true });
      sCtx.imageSmoothingEnabled = true;
      sCtx.imageSmoothingQuality = 'high';
      sCtx.drawImage(fullCanvas, 0, 0, w, h);
      sourceCanvas = scaled;
    }
    const outCanvas = document.createElement('canvas');
    outCanvas.width = w; outCanvas.height = h;
    const outCtx = outCanvas.getContext('2d', { willReadFrequently: true });
    const srcData = sourceCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h);
    const dstData = outCtx.createImageData(w, h);
    const engParams = getActiveEngineParams(false);
    ColorEngine.renderFullResolution(srcData, dstData, state.srcStats, state.refStats, engParams);
    outCtx.putImageData(dstData, 0, 0);
    ColorEngine.drawCinemaOverlays(outCtx, w, h, engParams);
    return { outCanvas, origCanvas: sourceCanvas };
  }

  function exportFullResPNG(withGalleryFrame) {
    if (!state.srcFullCanvas || !state.srcStats || !state.refStats) return;
    showToast(withGalleryFrame ? '正在渲染全分辨率胶片海报…' : '正在渲染全分辨率高清成片…');

    setTimeout(() => {
      let { outCanvas: finalCanvas } = renderFullResGradedCanvas(0);
      let filename = `${state.refLutTitle}_${state.params.mode.toUpperCase()}_${finalCanvas.width}x${finalCanvas.height}.png`;

      if (withGalleryFrame) {
        const engParams = getActiveEngineParams(false);
        finalCanvas = ColorEngine.renderFramedPrintCanvas(finalCanvas, {
          frameStyle: state.frameStyle,
          showSwatches: state.frameShowSwatches,
          presetName: getDisplayRecipeName(),
          subtitle: state.refSubtitle,
          mode: state.params.mode,
          strength: state.params.strength,
          lutSize: state.lutGridSize,
          origCanvas: state.srcFullCanvas,
          tonePts: ColorEngine.evaluateToneCurve(state.srcStats, state.refStats, engParams),
          swatches: [dom.hexShadows.textContent, dom.hexMidtones.textContent, dom.hexHighlights.textContent]
        });
        filename = `${state.refLutTitle}_${state.frameStyle}_Print.png`;
      }

      finalCanvas.toBlob((blob) => {
        if (blob) {
          triggerBlobDownload(blob, filename);
          showToast(withGalleryFrame
            ? `已导出高清装裱：${finalCanvas.width} × ${finalCanvas.height}`
            : `已导出高清成片：${finalCanvas.width} × ${finalCanvas.height} PNG`);
        }
      }, 'image/png');
    }, 30);
  }

  function updateExportPreviewDims() {
    if (!state.srcFullCanvas || !dom.exportDimPreview) return;
    let w = state.srcFullCanvas.width;
    let h = state.srcFullCanvas.height;
    const maxEdge = state.exportCfg.maxEdge;
    if (maxEdge > 0 && Math.max(w, h) > maxEdge) {
      const s = maxEdge / Math.max(w, h);
      w = Math.max(1, Math.round(w * s));
      h = Math.max(1, Math.round(h * s));
    }
    if (state.exportCfg.layout === 'compare') {
      const gap = Math.max(14, Math.round(w * 0.018));
      const padX = Math.max(24, Math.round(w * 0.032));
      const padTop = Math.max(46, Math.round(h * 0.075));
      const padBot = Math.max(36, Math.round(h * 0.055));
      dom.exportDimPreview.textContent = `${w * 2 + gap + padX * 2} × ${h + padTop + padBot}`;
    } else {
      dom.exportDimPreview.textContent = `${w} × ${h}`;
    }
    if (dom.exportRecipeSummary) {
      dom.exportRecipeSummary.textContent = `${getDisplayRecipeName()} · 33³ LUT`;
    }
  }

  function openExportModal() {
    if (!state.srcFullCanvas) return;
    if (dom.exportQualityRow) dom.exportQualityRow.hidden = state.exportCfg.format === 'png';
    updateExportPreviewDims();
    if (dom.exportModal) dom.exportModal.hidden = false;
    if (FilmLab.LiquidGlass) {
      FilmLab.LiquidGlass.syncAllSliders();
      FilmLab.LiquidGlass.syncAllSegmented();
    }
  }

  function closeExportModal() {
    if (dom.exportModal) dom.exportModal.hidden = true;
  }

  function runExportFromModal() {
    if (!state.srcFullCanvas || !state.srcStats || !state.refStats) return;
    const { format, quality, maxEdge, layout } = state.exportCfg;
    const ext = format === 'jpeg' ? 'jpg' : format;
    const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
    closeExportModal();
    showToast('正在用 33³ 3D LUT 加速渲染成片…');

    setTimeout(() => {
      const t0 = performance.now();
      const { outCanvas, origCanvas } = renderFullResGradedCanvas(maxEdge);
      const finalCanvas = layout === 'compare'
        ? ColorEngine.renderSplitCompareExportCanvas(origCanvas, outCanvas, {
            presetName: getDisplayRecipeName(),
            mode: state.params.mode,
            strength: state.params.strength
          })
        : outCanvas;
      const suffix = layout === 'compare' ? 'Compare' : state.params.mode.toUpperCase();
      const filename = `${state.refLutTitle}_${suffix}_${finalCanvas.width}x${finalCanvas.height}.${ext}`;
      const renderMs = (performance.now() - t0).toFixed(0);

      finalCanvas.toBlob((blob) => {
        if (blob) {
          triggerBlobDownload(blob, filename);
          showToast(`已导出 ${ext.toUpperCase()}（${finalCanvas.width}×${finalCanvas.height} · ${renderMs}ms）`);
        }
      }, mime, format === 'png' ? undefined : quality);
    }, 30);
  }

  // ---------------------------------------------------------------------------
  // Portable Recipe Share URL (#r=...) & JSON Import/Export
  // ---------------------------------------------------------------------------
  function buildPortableRecipePayload() {
    const validPresetId = state.activePresetId && Presets.list.some((p) => p.id === state.activePresetId)
      ? state.activePresetId
      : 'fuji-classic-neg';
    const payload = {
      v: 1,
      presetId: validPresetId,
      params: state.params
    };
    if (state.aiLookTitle) payload.title = state.aiLookTitle;
    return payload;
  }

  function encodeRecipeSharePayload(payload) {
    const json = JSON.stringify(payload || buildPortableRecipePayload());
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeRecipeSharePayload(inputStr) {
    const raw = String(inputStr || '').trim();
    if (!raw) return null;
    if (raw.startsWith('{')) {
      return JSON.parse(raw);
    }
    let token = raw;
    const hashMatch = raw.match(/#r=([A-Za-z0-9\-_]+)/);
    if (hashMatch) token = hashMatch[1];
    else if (token.startsWith('r=')) token = token.slice(2);
    const b64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '==='.slice((b64.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function sanitizePortableParams(raw) {
    const base = createDefaultParams();
    if (!raw || typeof raw !== 'object') return base;
    const clampN = (val, min, max, fb) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fb;
    };
    const next = Object.assign({}, base, {
      mode: raw.mode === 'v1' ? 'v1' : 'v2',
      strength: clampN(raw.strength, 0, 1, base.strength),
      exposure: clampN(raw.exposure, -1.5, 1.5, base.exposure),
      contrastAdjust: Math.round(clampN(raw.contrastAdjust, -40, 40, base.contrastAdjust)),
      saturationAdjust: Math.round(clampN(raw.saturationAdjust, -50, 50, base.saturationAdjust)),
      tempShift: Math.round(clampN(raw.tempShift, -30, 30, base.tempShift)),
      tintShift: Math.round(clampN(raw.tintShift, -30, 30, base.tintShift)),
      skinProtect: clampN(raw.skinProtect, 0, 1, base.skinProtect),
      shadowLift: Math.round(clampN(raw.shadowLift, 0, 30, base.shadowLift)),
      highlightRolloff: clampN(raw.highlightRolloff, 0, 1, base.highlightRolloff),
      chromeDepth: clampN(raw.chromeDepth, 0, 1, base.chromeDepth),
      chromeBlue: clampN(raw.chromeBlue, 0, 1, base.chromeBlue),
      splitShadowA: clampN(raw.splitShadowA, -18, 18, base.splitShadowA),
      splitShadowB: clampN(raw.splitShadowB, -18, 18, base.splitShadowB),
      splitHighA: clampN(raw.splitHighA, -18, 18, base.splitHighA),
      splitHighB: clampN(raw.splitHighB, -18, 18, base.splitHighB),
      bloom: clampN(raw.bloom, 0, 1, base.bloom),
      vignette: clampN(raw.vignette, 0, 1, base.vignette),
      grain: clampN(raw.grain, 0, 1, base.grain),
      lightLeak: clampN(raw.lightLeak, 0, 1, base.lightLeak),
      chromaAb: clampN(raw.chromaAb, 0, 1, base.chromaAb),
      blendMix: clampN(raw.blendMix, 0, 1, base.blendMix),
      blendPresetId: typeof raw.blendPresetId === 'string' && Presets.list.some((p) => p.id === raw.blendPresetId)
        ? raw.blendPresetId : base.blendPresetId,
      anamorphic: Boolean(raw.anamorphic),
      dateStamp: Boolean(raw.dateStamp)
    });

    if (raw.zoneLocks && typeof raw.zoneLocks === 'object') {
      next.zoneLocks = {
        shadows: raw.zoneLocks.shadows !== false,
        midtones: raw.zoneLocks.midtones !== false,
        highlights: raw.zoneLocks.highlights !== false,
        contrast: raw.zoneLocks.contrast !== false
      };
    }

    if (raw.hsl && typeof raw.hsl === 'object') {
      ['red', 'orange', 'yellow', 'green', 'cyan', 'blue'].forEach((k) => {
        const c = raw.hsl[k];
        if (c && typeof c === 'object') {
          next.hsl[k] = {
            h: Math.round(clampN(c.h, -30, 30, 0)),
            s: Math.round(clampN(c.s, -60, 60, 0)),
            l: Math.round(clampN(c.l, -50, 50, 0))
          };
        }
      });
    }

    if (raw.curvePoints && typeof raw.curvePoints === 'object') {
      ['master', 'r', 'g', 'b'].forEach((ch) => {
        const arr = raw.curvePoints[ch];
        if (Array.isArray(arr) && arr.length >= 2) {
          const clean = arr.slice(0, 9)
            .map((pt) => ({ x: clampN(pt.x, 0, 1, 0), y: clampN(pt.y, 0, 1, 0) }))
            .sort((a, b) => a.x - b.x);
          if (clean.length >= 2) next.curvePoints[ch] = clean;
        }
      });
    }
    return next;
  }

  async function applyPortablePayload(payload, options) {
    if (!payload || typeof payload !== 'object' || !payload.params) {
      throw new Error('配方数据结构无效');
    }
    const presetId = typeof payload.presetId === 'string' && Presets.list.some((p) => p.id === payload.presetId)
      ? payload.presetId
      : 'fuji-classic-neg';
    await applyBuiltInPreset(presetId, { preserveAiTitle: true, skipHistory: true });
    state.params = sanitizePortableParams(payload.params);
    state.aiLookTitle = typeof payload.title === 'string' && payload.title.trim() ? payload.title.trim().slice(0, 24) : null;
    if (state.curveEditor) {
      state.curveEditor.setPoints(state.params.curvePoints);
      state.curveData = state.curveEditor.getCurveData();
    }
    await updateBlendStats(state.params.blendPresetId);
    syncControlsUI();
    if (!(options && options.skipHistory)) pushHistory();
    scheduleRender();
  }

  function buildTextRecipeCard() {
    const p = state.params;
    return [
      `FilmLab Atelier 配方 · ${getDisplayRecipeName()}`,
      `模式: ${p.mode.toUpperCase()} | 强度: ${Math.round(p.strength * 100)}% | EV: ${p.exposure.toFixed(2)} | 反差: ${p.contrastAdjust} | 饱和度: ${p.saturationAdjust}`,
      `色温 ${p.tempShift} / 色调 ${p.tintShift} | 色彩铬 ${Math.round(p.chromeDepth * 100)}% / 铬蓝 ${Math.round(p.chromeBlue * 100)}%`,
      `三区间色卡: ${dom.hexShadows.textContent} · ${dom.hexMidtones.textContent} · ${dom.hexHighlights.textContent}`
    ].join('\n');
  }

  function openRecipeModal() {
    if (dom.inputShareUrl) {
      const encoded = encodeRecipeSharePayload(buildPortableRecipePayload());
      const baseUrl = window.location.href.split('#')[0];
      dom.inputShareUrl.value = `${baseUrl}#r=${encoded}`;
    }
    if (dom.recipeModal) dom.recipeModal.hidden = false;
  }

  function closeRecipeModal() {
    if (dom.recipeModal) dom.recipeModal.hidden = true;
  }

  function bindSwatchCopy() {
    [
      { el: document.getElementById('swatch-shadows'), hexEl: dom.hexShadows, name: '阴影主色' },
      { el: document.getElementById('swatch-midtones'), hexEl: dom.hexMidtones, name: '中间调主色' },
      { el: document.getElementById('swatch-highlights'), hexEl: dom.hexHighlights, name: '高光主色' }
    ].forEach(({ el, hexEl, name }) => {
      el.addEventListener('click', () => {
        const hex = hexEl.textContent;
        el.classList.add('is-copied');
        setTimeout(() => el.classList.remove('is-copied'), 700);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(hex).then(() => showToast(`已复制${name} ${hex}`), () => showToast(`${name}：${hex}`));
        } else showToast(`${name}：${hex}`);
      });
    });
  }

  // ---------------------------------------------------------------------------
  // AI One-Sentence Colorist Director & API Settings
  // ---------------------------------------------------------------------------
  function syncProviderIndicator() {
    const cfg = AIColorist.loadConfig();
    const isCustom = cfg.provider !== 'cloud';
    dom.aiProviderDot.classList.toggle('is-custom', isCustom);
    dom.btnAiSettings.title = isCustom
      ? `当前使用自定义 API（${cfg.provider === 'gemini' ? 'Gemini' : 'OpenAI 兼容'}）`
      : '当前使用内置云端 AI（点击可切换自定义 API Key）';
    if (dom.aiProviderBadge) {
      dom.aiProviderBadge.textContent =
        cfg.provider === 'gemini' ? 'Gemini BYOK' : cfg.provider === 'openai' ? 'OpenAI 兼容' : '云端网关';
    }
  }

  function toggleIdeasPopover(forceState) {
    const nextOpen = typeof forceState === 'boolean' ? forceState : dom.aiIdeasPopover.hidden;
    dom.aiIdeasPopover.hidden = !nextOpen;
    dom.btnAiIdeas.setAttribute('aria-expanded', String(nextOpen));
  }

  function renderAiIdeasList() {
    dom.aiIdeasList.innerHTML = '';
    AIColorist.QUICK_PROMPTS.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ai-idea-chip';
      btn.textContent = item.label;
      btn.title = item.prompt;
      btn.addEventListener('click', () => {
        dom.inputAiPrompt.value = item.prompt;
        if (dom.btnAiClear) dom.btnAiClear.hidden = false;
        toggleIdeasPopover(false);
        dom.inputAiPrompt.focus();
      });
      dom.aiIdeasList.appendChild(btn);
    });
  }

  function syncAiSettingsUI(selectedProvider) {
    const isCloud = selectedProvider === 'cloud';
    const isOpenAI = selectedProvider === 'openai';
    dom.aiCustomFields.hidden = isCloud;
    dom.aiFieldBaseurl.hidden = !isOpenAI;
    dom.inputAiModel.placeholder = isOpenAI ? 'gpt-4o-mini / deepseek-chat' : 'gemini-2.5-flash';
  }

  function openAiSettingsModal() {
    const cfg = AIColorist.loadConfig();
    dom.aiProviderRadios.forEach((r) => {
      r.checked = r.value === cfg.provider;
    });
    dom.inputAiBaseurl.value = cfg.baseUrl || 'https://api.openai.com/v1';
    dom.inputAiApikey.value = cfg.apiKey || '';
    dom.inputAiModel.value = cfg.model || (cfg.provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash');
    dom.chkAiVision.checked = cfg.sendVision !== false;
    syncAiSettingsUI(cfg.provider);
    dom.aiSettingsModal.hidden = false;
  }

  function closeAiSettingsModal() {
    dom.aiSettingsModal.hidden = true;
  }

  async function applyAiRecipe(recipe) {
    const clean = AIColorist.sanitizeRecipe(recipe);
    await applyBuiltInPreset(clean.presetId, { preserveAiTitle: true, skipHistory: true });

    state.params = Object.assign(createDefaultParams(), {
      mode: clean.mode,
      strength: clean.strength,
      exposure: clean.exposure,
      contrastAdjust: clean.contrastAdjust,
      saturationAdjust: clean.saturationAdjust,
      tempShift: clean.tempShift,
      tintShift: clean.tintShift,
      skinProtect: clean.skinProtect,
      shadowLift: clean.shadowLift,
      highlightRolloff: clean.highlightRolloff,
      chromeDepth: clean.chromeDepth,
      chromeBlue: clean.chromeBlue,
      splitShadowA: clean.splitShadowA,
      splitShadowB: clean.splitShadowB,
      splitHighA: clean.splitHighA,
      splitHighB: clean.splitHighB,
      bloom: clean.bloom,
      vignette: clean.vignette,
      grain: clean.grain,
      lightLeak: clean.lightLeak,
      chromaAb: clean.chromaAb,
      anamorphic: clean.anamorphic,
      dateStamp: clean.dateStamp,
      zoneLocks: clean.zoneLocks,
      hsl: clean.hsl,
      blendPresetId: clean.blendPresetId,
      blendMix: clean.blendMix,
      curvePoints: clean.curvePoints
    });

    if (state.curveEditor) {
      state.curveEditor.setPoints(state.params.curvePoints);
      state.curveData = state.curveEditor.getCurveData();
    }

    await updateBlendStats(state.params.blendPresetId);
    state.aiLookTitle = clean.title;

    syncControlsUI();
    pushHistory();
    scheduleRender();

    dom.aiRationaleTitle.textContent = clean.title;
    dom.aiRationaleText.textContent = clean.rationale;
    dom.aiRationaleBar.hidden = false;
    fitCompareFrame();
    showToast(`AI 初版调色完成：${clean.title}`);
  }

  async function runAiGrade(variation) {
    if (state.aiBusy) return;
    const prompt = (dom.inputAiPrompt.value || '').trim() || (variation ? state.lastAiPrompt : '');
    if (!prompt) {
      dom.inputAiPrompt.focus();
      showToast('请先输入一句话描述你想要的画面氛围');
      return;
    }

    state.lastAiPrompt = prompt;
    state.aiBusy = true;
    dom.btnAiGrade.disabled = true;
    dom.btnAiGrade.classList.add('is-loading');
    dom.aiGradeBtnLabel.textContent = '调色中…';
    if (dom.btnAiRetry) dom.btnAiRetry.disabled = true;
    toggleIdeasPopover(false);

    try {
      const res = await AIColorist.requestGrade({
        prompt,
        srcCanvas: state.srcPreviewCanvas,
        currentPresetId: state.activePresetId,
        variation: Boolean(variation)
      });
      await applyAiRecipe(res.recipe);
    } catch (err) {
      const msg = err && err.message ? err.message : 'AI 调色生成失败，请稍后重试';
      showToast(msg);
      if (/API Key|网关|未启用|404|503/i.test(msg)) {
        setTimeout(() => openAiSettingsModal(), 450);
      }
    } finally {
      state.aiBusy = false;
      dom.btnAiGrade.disabled = false;
      dom.btnAiGrade.classList.remove('is-loading');
      dom.aiGradeBtnLabel.textContent = 'AI 调初版';
      if (dom.btnAiRetry) dom.btnAiRetry.disabled = false;
    }
  }

  function bindAiDirector() {
    renderAiIdeasList();
    syncProviderIndicator();

    if (dom.btnFocusAi && dom.aiDirectorBar) {
      dom.btnFocusAi.addEventListener('click', () => {
        dom.aiDirectorBar.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        dom.aiDirectorBar.classList.remove('is-highlighted');
        void dom.aiDirectorBar.offsetWidth;
        dom.aiDirectorBar.classList.add('is-highlighted');
        dom.inputAiPrompt.focus();
        setTimeout(() => dom.aiDirectorBar.classList.remove('is-highlighted'), 650);
      });
    }

    dom.btnAiGrade.addEventListener('click', () => runAiGrade(false));
    dom.inputAiPrompt.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        runAiGrade(false);
      }
    });
    if (dom.btnAiClear) {
      const syncClearBtn = () => { dom.btnAiClear.hidden = !dom.inputAiPrompt.value.trim(); };
      dom.inputAiPrompt.addEventListener('input', syncClearBtn);
      dom.btnAiClear.addEventListener('click', () => {
        dom.inputAiPrompt.value = '';
        syncClearBtn();
        dom.inputAiPrompt.focus();
      });
    }

    dom.btnAiIdeas.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleIdeasPopover();
    });
    document.addEventListener('click', (e) => {
      if (!dom.aiIdeasPopover.hidden && !e.target.closest('.ai-ideas-wrap')) {
        toggleIdeasPopover(false);
      }
    });

    dom.btnAiRetry.addEventListener('click', () => runAiGrade(true));
    dom.btnAiUndo.addEventListener('click', () => {
      undoHistory();
      dom.aiRationaleBar.hidden = true;
      fitCompareFrame();
    });
    dom.btnAiDismiss.addEventListener('click', () => {
      dom.aiRationaleBar.hidden = true;
      fitCompareFrame();
    });

    dom.btnAiSettings.addEventListener('click', openAiSettingsModal);
    dom.btnCloseAiSettings.addEventListener('click', closeAiSettingsModal);
    dom.aiSettingsModal.addEventListener('click', (e) => {
      if (e.target === dom.aiSettingsModal) closeAiSettingsModal();
    });

    dom.aiProviderRadios.forEach((radio) => {
      radio.addEventListener('change', () => {
        if (!radio.checked) return;
        syncAiSettingsUI(radio.value);
        if (radio.value === 'gemini' && (!dom.inputAiModel.value || /gpt|deepseek/i.test(dom.inputAiModel.value))) {
          dom.inputAiModel.value = 'gemini-2.5-flash';
        } else if (radio.value === 'openai' && (!dom.inputAiModel.value || /gemini/i.test(dom.inputAiModel.value))) {
          dom.inputAiModel.value = 'gpt-4o-mini';
        }
      });
    });

    dom.btnAiResetCfg.addEventListener('click', () => {
      AIColorist.resetConfig();
      syncProviderIndicator();
      openAiSettingsModal();
      showToast('已恢复默认内置云端 AI');
    });

    dom.btnAiSaveCfg.addEventListener('click', () => {
      const checked = Array.from(dom.aiProviderRadios).find((r) => r.checked);
      const provider = checked ? checked.value : 'cloud';
      const apiKey = dom.inputAiApikey.value.trim();
      const baseUrl = dom.inputAiBaseurl.value.trim() || 'https://api.openai.com/v1';
      const model = dom.inputAiModel.value.trim() || (provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash');

      if (provider !== 'cloud' && !apiKey) {
        dom.inputAiApikey.focus();
        showToast('请填写 API Key 或切换回内置云端 AI');
        return;
      }

      AIColorist.saveConfig({
        provider,
        apiKey,
        baseUrl,
        model,
        sendVision: dom.chkAiVision.checked
      });
      syncProviderIndicator();
      closeAiSettingsModal();
      showToast(provider === 'cloud' ? '已切换为内置云端 AI' : '已保存自定义 API 配置');
    });
  }

  // ---------------------------------------------------------------------------
  // Bootstrapping
  // ---------------------------------------------------------------------------
  async function init() {
    cacheDom();
    loadCustomRecipes();
    renderCategoryBar();
    populateBlendSelector();
    renderScenePills();

    state.lutCube3D = new LutCube3D(dom.canvasLut3D);
    state.curveEditor = new CurveEditor.CurveEditor(dom.canvasToneCurve, {
      onChange: (curveData) => {
        state.curveData = curveData;
        state.params.curvePoints = curveData.points;
        syncCurveModifiedDots();
        scheduleRender();
      },
      onCommit: () => pushHistory()
    });
    state.curveData = state.curveEditor.getCurveData();
    applyTheme(state.theme, true);

    if (dom.btnThemeToggle) {
      dom.btnThemeToggle.addEventListener('click', () => {
        applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      });
    }
    if (dom.btnShortcutsHelp) dom.btnShortcutsHelp.addEventListener('click', openShortcutsModal);
    if (dom.btnCloseShortcuts) dom.btnCloseShortcuts.addEventListener('click', closeShortcutsModal);
    if (dom.shortcutsModal) {
      dom.shortcutsModal.addEventListener('click', (e) => {
        if (e.target === dom.shortcutsModal) closeShortcutsModal();
      });
    }

    // Horizontal wheel scrolling & arrow navigation for Filmstrip Dock
    dom.presetList.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        dom.presetList.scrollLeft += e.deltaY;
      }
    }, { passive: false });
    dom.presetList.addEventListener('scroll', syncFilmstripScrollUI);
    if (dom.btnFilmstripPrev) {
      dom.btnFilmstripPrev.addEventListener('click', () => {
        dom.presetList.scrollBy({ left: -260, behavior: 'smooth' });
      });
    }
    if (dom.btnFilmstripNext) {
      dom.btnFilmstripNext.addEventListener('click', () => {
        dom.presetList.scrollBy({ left: 260, behavior: 'smooth' });
      });
    }

    // Draggable Console Height Resizer
    const applyConsoleHeight = (h) => {
      const maxH = Math.max(240, Math.min(380, window.innerHeight - 360));
      const clamped = Math.max(230, Math.min(maxH, Math.round(h)));
      document.documentElement.style.setProperty('--console-height', `${clamped}px`);
      return clamped;
    };
    try {
      const savedH = parseInt(localStorage.getItem(CONSOLE_H_STORAGE_KEY), 10);
      if (Number.isFinite(savedH) && savedH >= 230) applyConsoleHeight(savedH);
    } catch (e) {}
    if (dom.deckResizer) {
      let resizing = false, startY = 0, startH = 262;
      const redrawAfterResize = () => {
        fitCompareFrame();
        syncFilmstripScrollUI();
        if (state.scopeSource === 'ref' && state.refStats) renderHistogram(state.refStats.histogram);
        else if (state.scopeSource === 'out' && state.dstPreviewImageData) renderHistogram(ColorEngine.computeFastHistogram(state.dstPreviewImageData));
        else if (state.scopeSource === 'vec' && state.dstPreviewImageData) renderVectorscope(state.dstPreviewImageData);
        else if (state.scopeSource === '3d' && state.lutCube3D) state.lutCube3D.render();
        if (state.curveEditor) state.curveEditor.render();
      };
      dom.deckResizer.addEventListener('pointerdown', (e) => {
        resizing = true;
        startY = e.clientY;
        const deckEl = document.querySelector('.console-deck');
        startH = deckEl ? deckEl.getBoundingClientRect().height : 262;
        dom.deckResizer.classList.add('is-dragging');
        dom.deckResizer.setPointerCapture(e.pointerId);
      });
      dom.deckResizer.addEventListener('pointermove', (e) => {
        if (!resizing) return;
        applyConsoleHeight(startH + (startY - e.clientY));
        redrawAfterResize();
      });
      const stopResize = (e) => {
        if (!resizing) return;
        resizing = false;
        dom.deckResizer.classList.remove('is-dragging');
        if (dom.deckResizer.hasPointerCapture(e.pointerId)) dom.deckResizer.releasePointerCapture(e.pointerId);
        const curH = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--console-height'), 10);
        if (Number.isFinite(curH)) {
          try { localStorage.setItem(CONSOLE_H_STORAGE_KEY, String(curH)); } catch (err) {}
        }
        redrawAfterResize();
      };
      dom.deckResizer.addEventListener('pointerup', stopResize);
      dom.deckResizer.addEventListener('pointercancel', stopResize);
      dom.deckResizer.addEventListener('dblclick', () => {
        applyConsoleHeight(262);
        try { localStorage.removeItem(CONSOLE_H_STORAGE_KEY); } catch (err) {}
        redrawAfterResize();
        showToast('控制台高度已恢复默认');
      });
    }

    // Curve channel pills, presets & reset
    dom.chPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        dom.chPills.forEach((p) => p.classList.remove('is-active'));
        pill.classList.add('is-active');
        state.curveEditor.setChannel(pill.dataset.ch);
      });
    });
    if (dom.curvePresetBtns) {
      dom.curvePresetBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          if (state.curveEditor.applyPreset(btn.dataset.curvePreset)) {
            syncCurveModifiedDots();
            showToast(`已套用曲线预设：${btn.textContent}`);
          }
        });
      });
    }
    dom.btnResetCurve.addEventListener('click', () => {
      state.curveEditor.resetChannel();
      showToast('已复位当前通道曲线');
    });

    // Mode & 4-View Switch
    dom.btnModeV1.addEventListener('click', () => setMode('v1'));
    dom.btnModeV2.addEventListener('click', () => setMode('v2'));
    dom.viewSegBtns.forEach((btn) => btn.addEventListener('click', () => setViewMode(btn.dataset.view)));

    // Selective Zone Locks
    dom.lockChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const k = chip.dataset.lock;
        state.params.zoneLocks[k] = !(state.params.zoneLocks[k] !== false);
        pushHistory();
        syncControlsUI();
        scheduleRender();
      });
    });

    // Modals
    dom.btnOpenGallery.addEventListener('click', openGalleryModal);
    dom.btnCloseGallery.addEventListener('click', closeGalleryModal);
    dom.galleryModal.addEventListener('click', (e) => { if (e.target === dom.galleryModal) closeGalleryModal(); });

    dom.btnOpenFrameModal.addEventListener('click', openFrameModal);
    dom.btnCloseFrameModal.addEventListener('click', closeFrameModal);
    dom.frameModal.addEventListener('click', (e) => { if (e.target === dom.frameModal) closeFrameModal(); });
    dom.frameStyleBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.frameStyle = btn.dataset.frame;
        dom.frameStyleBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        renderFramePreviewModal();
      });
    });
    dom.chkFrameSwatches.addEventListener('change', () => {
      state.frameShowSwatches = dom.chkFrameSwatches.checked;
      renderFramePreviewModal();
    });
    dom.btnDownloadFramed.addEventListener('click', () => exportFullResPNG(true));

    // Direct Exports, Export Studio, Recipe Share & Pin Snapshot
    dom.btnExportCube.addEventListener('click', exportCubeLUT);
    dom.btnExportPng.addEventListener('click', openExportModal);
    dom.btnPinSnapshot.addEventListener('click', () => pinCurrentToQuadSlot());

    if (dom.btnCloseExport) dom.btnCloseExport.addEventListener('click', closeExportModal);
    if (dom.btnCancelExport) dom.btnCancelExport.addEventListener('click', closeExportModal);
    if (dom.exportModal) dom.exportModal.addEventListener('click', (e) => { if (e.target === dom.exportModal) closeExportModal(); });
    if (dom.btnConfirmExport) dom.btnConfirmExport.addEventListener('click', runExportFromModal);

    dom.exportFormatBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.exportCfg.format = btn.dataset.format;
        dom.exportFormatBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        if (dom.exportQualityRow) dom.exportQualityRow.hidden = state.exportCfg.format === 'png';
      });
    });
    if (dom.sliderExportQuality) {
      dom.sliderExportQuality.addEventListener('input', () => {
        const q = parseInt(dom.sliderExportQuality.value, 10);
        state.exportCfg.quality = q / 100;
        if (dom.valExportQuality) dom.valExportQuality.textContent = `${q}%`;
        updateSliderTrack(dom.sliderExportQuality);
      });
      updateSliderTrack(dom.sliderExportQuality);
    }
    dom.exportSizeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.exportCfg.maxEdge = parseInt(btn.dataset.maxedge, 10) || 0;
        dom.exportSizeBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        updateExportPreviewDims();
      });
    });
    dom.exportLayoutBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.exportCfg.layout = btn.dataset.layout;
        dom.exportLayoutBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
        updateExportPreviewDims();
      });
    });

    // Random Inspiration
    dom.btnRandomPreset.addEventListener('click', () => {
      const others = Presets.list.filter((p) => p.id !== state.activePresetId);
      const pick = others[Math.floor(Math.random() * others.length)] || Presets.list[0];
      state.activeCategory = 'all';
      renderCategoryBar();
      renderFilmstripDock();
      applyBuiltInPreset(pick.id);
      showToast(`随机灵感：${pick.name}`);
    });

    // Save Recipe, Share/Import Modal, Undo/Redo, Reset
    dom.btnSaveRecipe.addEventListener('click', saveCurrentAsRecipe);
    dom.btnCopyRecipe.addEventListener('click', openRecipeModal);
    if (dom.btnCloseRecipe) dom.btnCloseRecipe.addEventListener('click', closeRecipeModal);
    if (dom.recipeModal) dom.recipeModal.addEventListener('click', (e) => { if (e.target === dom.recipeModal) closeRecipeModal(); });
    if (dom.btnCopyShareUrl) {
      dom.btnCopyShareUrl.addEventListener('click', () => {
        const url = dom.inputShareUrl ? dom.inputShareUrl.value : '';
        if (url && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(() => showToast('已复制便携配方分享链接'), () => showToast('链接已生成，请手动复制'));
        } else showToast('请从上方输入框复制分享链接');
      });
    }
    if (dom.btnCopyTextCard) {
      dom.btnCopyTextCard.addEventListener('click', () => {
        const card = buildTextRecipeCard();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(card).then(() => showToast('已复制文本参数卡'), () => showToast('参数卡已就绪'));
        } else showToast('参数卡已就绪');
      });
    }
    if (dom.btnExportRecipeJson) {
      dom.btnExportRecipeJson.addEventListener('click', () => {
        const payload = buildPortableRecipePayload();
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
        triggerBlobDownload(blob, `${state.refLutTitle || 'FilmLab_Recipe'}.json`);
        showToast('已导出 JSON 配方文件');
      });
    }
    if (dom.btnImportRecipeFile && dom.inputRecipeFile) {
      dom.btnImportRecipeFile.addEventListener('click', () => dom.inputRecipeFile.click());
      dom.inputRecipeFile.addEventListener('change', (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = async (ev) => {
          try {
            const payload = decodeRecipeSharePayload(ev.target.result);
            await applyPortablePayload(payload);
            closeRecipeModal();
            showToast(`已导入配方：${getDisplayRecipeName()}`);
          } catch (err) {
            showToast('JSON 配方文件格式无效');
          }
        };
        reader.readAsText(f);
        dom.inputRecipeFile.value = '';
      });
    }
    if (dom.btnImportRecipeApply) {
      dom.btnImportRecipeApply.addEventListener('click', async () => {
        try {
          const payload = decodeRecipeSharePayload(dom.inputImportRecipe ? dom.inputImportRecipe.value : '');
          await applyPortablePayload(payload);
          if (dom.inputImportRecipe) dom.inputImportRecipe.value = '';
          closeRecipeModal();
          showToast(`已成功套用导入配方：${getDisplayRecipeName()}`);
        } catch (err) {
          showToast('无法识别配方 JSON 或 #r= 分享链接');
        }
      });
    }

    dom.btnUndo.addEventListener('click', undoHistory);
    dom.btnRedo.addEventListener('click', redoHistory);

    // Stage Viewfinder HUD Controls
    dom.btnProbeToggle.addEventListener('click', () => setProbeMode(!state.isProbing));
    dom.btnGridToggle.addEventListener('click', () => {
      state.showGrid = !state.showGrid;
      dom.btnGridToggle.classList.toggle('is-active', state.showGrid);
      dom.viewfinderOverlay.hidden = !state.showGrid;
    });
    dom.btnZebraToggle.addEventListener('click', () => {
      state.showZebra = !state.showZebra;
      dom.btnZebraToggle.classList.toggle('is-active', state.showZebra);
      scheduleRender();
      showToast(state.showZebra ? '斑马纹已开启：红=高光过曝，蓝=暗部死黑' : '已关闭斑马纹');
    });

    dom.btnZoomIn.addEventListener('click', () => setZoom(state.zoomLevel + 0.25));
    dom.btnZoomOut.addEventListener('click', () => setZoom(state.zoomLevel - 0.25));
    dom.btnZoomReset.addEventListener('click', () => setZoom(1));
    if (dom.btnZenMode) dom.btnZenMode.addEventListener('click', () => setZenMode(!state.zenMode));

    if (dom.btnAutoBalance) {
      dom.btnAutoBalance.addEventListener('click', () => {
        if (!state.srcPreviewImageData) return;
        const bal = ColorEngine.computeAutoBalance(state.srcPreviewImageData);
        state.params.exposure = bal.exposure;
        state.params.contrastAdjust = bal.contrastAdjust;
        state.params.tempShift = bal.tempShift;
        state.params.tintShift = bal.tintShift;
        pushHistory();
        syncControlsUI();
        scheduleRender();
        showToast(`自动校准：EV ${bal.exposure >= 0 ? '+' : ''}${bal.exposure.toFixed(2)} · 色温 ${bal.tempShift >= 0 ? '+' : ''}${bal.tempShift}`);
      });
    }

    const startPeek = () => { dom.btnHoldPeek.classList.add('is-active'); dom.compareFrame.classList.add('is-peeking'); dom.badgeGraded.textContent = '速览原片'; };
    const endPeek = () => { dom.btnHoldPeek.classList.remove('is-active'); dom.compareFrame.classList.remove('is-peeking'); dom.badgeGraded.textContent = state.params.mode === 'v2' ? '成片 · V2' : '成片 · V1'; };
    dom.btnHoldPeek.addEventListener('pointerdown', startPeek);
    dom.btnHoldPeek.addEventListener('pointerup', endPeek);
    dom.btnHoldPeek.addEventListener('pointerleave', endPeek);
    dom.btnHoldPeek.addEventListener('pointercancel', endPeek);

    if (dom.btnZenPeek) {
      dom.btnZenPeek.addEventListener('pointerdown', startPeek);
      dom.btnZenPeek.addEventListener('pointerup', endPeek);
      dom.btnZenPeek.addEventListener('pointerleave', endPeek);
      dom.btnZenPeek.addEventListener('pointercancel', endPeek);
    }
    if (dom.btnZenZoom) dom.btnZenZoom.addEventListener('click', () => setZoom(1));
    if (dom.btnZenExit) dom.btnZenExit.addEventListener('click', () => setZenMode(false));

    dom.btnReset.addEventListener('click', () => {
      const currentMode = state.params.mode;
      state.aiLookTitle = null;
      state.params = createDefaultParams();
      state.params.mode = currentMode;
      state.curveEditor.resetAll();
      state.curveData = state.curveEditor.getCurveData();
      if (dom.aiRationaleBar) {
        dom.aiRationaleBar.hidden = true;
        fitCompareFrame();
      }
      setZoom(1);
      clearSavedSession();
      pushHistory();
      syncControlsUI();
      scheduleRender();
      showToast('已重置全部调色与曲线参数');
    });

    // Console Tabs & 6-Hue Dots
    dom.tabTone.addEventListener('click', () => setConsoleTab('tone'));
    dom.tabHsl.addEventListener('click', () => setConsoleTab('hsl'));
    dom.tabCreative.addEventListener('click', () => setConsoleTab('creative'));

    dom.hueDots.forEach((dot) => {
      dot.addEventListener('click', () => {
        state.activeHue = dot.dataset.hue;
        syncControlsUI();
      });
    });
    dom.btnResetHsl.addEventListener('click', () => {
      state.params.hsl = createDefaultHsl();
      pushHistory();
      syncControlsUI();
      scheduleRender();
      showToast('已归零六色相 HSL');
    });

    // Creative Lab: Dual-Blend, Color Wheels & Cinema Toggles
    dom.selectBlendPreset.addEventListener('change', async () => {
      state.params.blendPresetId = dom.selectBlendPreset.value;
      if (state.params.blendMix === 0) state.params.blendMix = 0.35;
      await updateBlendStats(state.params.blendPresetId);
      pushHistory();
      syncControlsUI();
      scheduleRender();
      showToast(`混调配方 B 已切换：${state.blendPresetName}`);
    });

    bindColorWheel(dom.wheelShadows, dom.puckShadows, 'splitShadowA', 'splitShadowB');
    bindColorWheel(dom.wheelHighlights, dom.puckHighlights, 'splitHighA', 'splitHighB');
    if (dom.btnResetWheels) {
      dom.btnResetWheels.addEventListener('click', () => {
        state.params.splitShadowA = 0; state.params.splitShadowB = 0;
        state.params.splitHighA = 0; state.params.splitHighB = 0;
        syncWheelPucks();
        pushHistory();
        syncControlsUI();
        scheduleRender();
        showToast('已归零分离色调双色轮');
      });
    }

    dom.btnToggleAnamorphic.addEventListener('click', () => {
      state.params.anamorphic = !state.params.anamorphic;
      pushHistory(); syncControlsUI(); scheduleRender();
    });
    dom.btnToggleDatestamp.addEventListener('click', () => {
      state.params.dateStamp = !state.params.dateStamp;
      pushHistory(); syncControlsUI(); scheduleRender();
    });

    // Optical Scopes Toggle
    const setScopeSource = (src) => {
      state.scopeSource = src;
      dom.btnScopeRef.classList.toggle('is-active', src === 'ref');
      dom.btnScopeOut.classList.toggle('is-active', src === 'out');
      if (dom.btnScopeVec) dom.btnScopeVec.classList.toggle('is-active', src === 'vec');
      dom.btnScope3D.classList.toggle('is-active', src === '3d');

      const is3D = src === '3d';
      const isVec = src === 'vec';
      dom.scopeHistogramBox.hidden = is3D || isVec;
      if (dom.scopeVectorBox) dom.scopeVectorBox.hidden = !isVec;
      dom.scope3dBox.hidden = !is3D;
      state.lutCube3D.setActive(is3D);

      if (src === 'ref' && state.refStats) {
        dom.scopeTitleLabel.textContent = '参考图 RGB 直方图';
        renderHistogram(state.refStats.histogram);
        state.curveEditor.setHistogram(state.refStats.histogram);
      } else if (src === 'out' && state.dstPreviewImageData) {
        dom.scopeTitleLabel.textContent = '成片实时 RGB 直方图';
        const outH = ColorEngine.computeFastHistogram(state.dstPreviewImageData);
        renderHistogram(outH);
        state.curveEditor.setHistogram(outH);
      } else if (isVec && state.dstPreviewImageData) {
        renderVectorscope(state.dstPreviewImageData);
      } else if (is3D && state.srcStats && state.refStats) {
        state.lutCube3D.updateFromEngine(ColorEngine, state.srcStats, state.refStats, getActiveEngineParams(false));
      }
    };
    dom.btnScopeRef.addEventListener('click', () => setScopeSource('ref'));
    dom.btnScopeOut.addEventListener('click', () => setScopeSource('out'));
    if (dom.btnScopeVec) dom.btnScopeVec.addEventListener('click', () => setScopeSource('vec'));
    dom.btnScope3D.addEventListener('click', () => setScopeSource('3d'));

    const setLutSize = (sz) => {
      state.lutGridSize = sz;
      dom.btnLut17.classList.toggle('is-active', sz === 17);
      dom.btnLut33.classList.toggle('is-active', sz === 33);
    };
    dom.btnLut17.addEventListener('click', () => setLutSize(17));
    dom.btnLut33.addEventListener('click', () => setLutSize(33));

    bindDropzone(dom.dropzoneRef, dom.inputRef, (file) => {
      loadFileToCanvas(file, 480, (canvas, filename) => {
        const cleanName = filename.replace(/\.[^/.]+$/, '');
        analyzeAndSetReference(canvas, {
          presetId: null, name: cleanName, subtitle: 'Custom Uploaded Still',
          lutTitle: 'FilmLab_Custom_' + cleanName.replace(/[^A-Za-z0-9]/g, '').slice(0, 18), profile: null
        });
        showToast(`已逆向提取参考图色调：${cleanName}`);
      });
    });

    bindDropzone(dom.dropzoneSrc, dom.inputSrc, (file) => {
      loadFileToCanvas(file, 4096, (canvas, filename) => {
        const cleanName = filename.replace(/\.[^/.]+$/, '');
        state.activeSceneId = null;
        renderScenePills();
        setSourceCanvas(canvas, cleanName, false);
        showToast(`已载入测试原片：${cleanName}`);
      });
    });

    // Global drag-and-drop onto Viewport Stage to replace test source photo
    let stageDragDepth = 0;
    const isFileDrag = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    dom.viewportStage.addEventListener('dragenter', (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      stageDragDepth++;
      if (dom.stageDropOverlay) dom.stageDropOverlay.hidden = false;
    });
    dom.viewportStage.addEventListener('dragover', (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
    });
    dom.viewportStage.addEventListener('dragleave', (e) => {
      if (!isFileDrag(e)) return;
      stageDragDepth = Math.max(0, stageDragDepth - 1);
      if (stageDragDepth === 0 && dom.stageDropOverlay) dom.stageDropOverlay.hidden = true;
    });
    dom.viewportStage.addEventListener('drop', (e) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      stageDragDepth = 0;
      if (dom.stageDropOverlay) dom.stageDropOverlay.hidden = true;
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;
      loadFileToCanvas(file, 4096, (canvas, filename) => {
        const cleanName = filename.replace(/\.[^/.]+$/, '');
        state.activeSceneId = null;
        renderScenePills();
        setSourceCanvas(canvas, cleanName, false);
        showToast(`已载入测试原片：${cleanName}`);
      });
    });

    bindSliders();
    bindCurtainInteraction();
    bindSwatchCopy();
    bindAiDirector();

    if (FilmLab.LiquidGlass) FilmLab.LiquidGlass.init();

    let resizeRaf = null;
    window.addEventListener('resize', () => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        fitCompareFrame();
        syncFilmstripScrollUI();
        if (state.scopeSource === 'ref' && state.refStats) renderHistogram(state.refStats.histogram);
        else if (state.scopeSource === 'out' && state.dstPreviewImageData) renderHistogram(ColorEngine.computeFastHistogram(state.dstPreviewImageData));
        else if (state.scopeSource === 'vec' && state.dstPreviewImageData) renderVectorscope(state.dstPreviewImageData);
        else if (state.scopeSource === '3d' && state.lutCube3D) state.lutCube3D.render();
        state.curveEditor.render();
      });
    });

    syncControlsUI();
    await loadDemoScene('sequoia');
    await updateBlendStats(state.params.blendPresetId);
    await applyBuiltInPreset('fuji-classic-neg', { skipHistory: true });

    let restoredFromHash = false;
    if (window.location.hash && window.location.hash.includes('#r=')) {
      try {
        const payload = decodeRecipeSharePayload(window.location.hash);
        await applyPortablePayload(payload, { skipHistory: true });
        restoredFromHash = true;
        showToast(`已载入分享配方：${getDisplayRecipeName()}`);
      } catch (e) {}
    }

    if (!restoredFromHash) {
      try {
        const savedRaw = localStorage.getItem(SESSION_STORAGE_KEY);
        if (savedRaw) {
          const savedPayload = JSON.parse(savedRaw);
          await applyPortablePayload(savedPayload, { skipHistory: true });
        }
      } catch (e) {}
    }

    window.addEventListener('hashchange', async () => {
      if (window.location.hash && window.location.hash.includes('#r=')) {
        try {
          const payload = decodeRecipeSharePayload(window.location.hash);
          await applyPortablePayload(payload);
          showToast(`已载入分享配方：${getDisplayRecipeName()}`);
        } catch (e) {}
      }
    });

    setSplitPercent(50);
    pushHistory();
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
