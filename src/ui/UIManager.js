/**
 * @file UIManager.js
 * Manages the centered viewport UI flow:
 *   Stage 1: Authentic Getting Over It v1.7 Main Menu (level0 Loader: Rock Cliff + Yosemite Hammer with Circular Hole & Bottom Screw + Continue, New Game, Settings, Credits, Quit)
 *   Stage 2: Authentic Getting Over It In-Game HUD & Subtitles (level1: Narrator subtitles, Pause menu, 23 DebugSpawners)
 *   Stage 3: Authentic Getting Over It Credits Crawl (Credits.cs)
 */

import { ZONES } from '../world/LevelData.js';
import { assetUrl } from '../utils/assetUrl.js';

export class UIManager {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.selectedMode = 'practice';
    this.subtitlesEnabled = true;
    this.debugVisible = false;
    this.spawners = ZONES;
    this.currentStage = 'menu'; // 'menu' | 'game' | 'credits'
    this.inSettingsView = false;
    this.hammerSway = 0;

    this.resolutions = [
      '1920x1080 120Hz',
      '1920x1080 60Hz',
      '2560x1440 120Hz',
      '1600x900 60Hz',
      '1280x720 60Hz'
    ];
    this.resolutionIndex = 0;

    this.qualityLevels = ['Fastest', 'Fast', 'Simple', 'Good', 'Beautiful', 'Fantastic'];
    this.qualityIndex = 3; // 'Good'

    this._cacheElements();
    this._initMenuArtCanvas();
    this._populateCheckpoints();
    this._bindEvents();
  }

  setSpawners(spawners) {
    if (Array.isArray(spawners) && spawners.length > 0) {
      this.spawners = spawners;
      this._populateCheckpoints();
    }
  }

  _cacheElements() {
    this.viewportShell = document.getElementById('game-viewport-shell');
    this.fadeOverlay = document.getElementById('fade-overlay');
    this.gameCanvas = document.getElementById('game-canvas');

    // Stage 1: Authentic Getting Over It Main Menu (level0)
    this.goiMenuScreen = document.getElementById('goi-menu-screen');
    this.menuArtCanvas = document.getElementById('menu-art-canvas');
    this.goiLogoBlock = document.querySelector('.goi-logo-block');
    this.goiMenuNav = document.getElementById('goi-menu-nav');
    this.menuBtnContinue = document.getElementById('menu-btn-continue');
    this.menuBtnNewGame = document.getElementById('menu-btn-newgame');
    this.menuBtnSettings = document.getElementById('menu-btn-settings');
    this.menuBtnCredits = document.getElementById('menu-btn-credits');
    this.menuBtnQuit = document.getElementById('menu-btn-quit');

    // Subtle Loading Bar inside Main Menu
    this.loadingBarFill = document.getElementById('loading-bar-fill');
    this.loadingStatusText = document.getElementById('loading-status-text');
    this.launcherLoadingWrap = document.getElementById('launcher-loading-wrap');

    // Authentic Getting Over It v1.7 Settings Screen
    this.settingsDrawer = document.getElementById('goi-settings-drawer');
    this.btnCloseSettings = document.getElementById('btn-close-settings');
    this.btnApplySettings = document.getElementById('btn-apply-settings');
    this.btnResolution = document.getElementById('btn-resolution');
    this.btnQualityPrev = document.getElementById('btn-quality-prev');
    this.btnQualityNext = document.getElementById('btn-quality-next');
    this.valQuality = document.getElementById('val-quality');

    this.inputFullscreen = document.getElementById('input-fullscreen');
    this.inputVsync = document.getElementById('input-vsync');
    this.inputMotionBlur = document.getElementById('input-motion-blur');
    this.inputShowCursor = document.getElementById('input-show-cursor');
    this.inputPointerLock = document.getElementById('input-pointer-lock');
    this.inputSubtitles = document.getElementById('input-subtitles');

    this.inputSensitivity = document.getElementById('input-sensitivity');
    this.valSensitivity = document.getElementById('val-sensitivity');
    this.inputMusicVolume = document.getElementById('input-music-volume');
    this.inputVoiceVolume = document.getElementById('input-voice-volume');
    this.inputVolume = document.getElementById('input-volume');
    this.valVolume = document.getElementById('val-volume');
    this.inputZoom = document.getElementById('input-zoom');
    this.valZoom = document.getElementById('val-zoom');
    this.inputReachGuide = document.getElementById('input-reach-guide');
    this.inputGoldenPot = document.getElementById('input-golden-pot');
    this.flagButtons = document.querySelectorAll('.goi-flag-btn');

    // Stage 2: In-Game HUD & Subtitles (level1)
    this.hudScreen = document.getElementById('hud-screen');
    this.hudAltitude = document.getElementById('hud-altitude');
    this.hudTimer = document.getElementById('hud-timer');
    this.btnHudCheckpoint = document.getElementById('btn-hud-checkpoint');
    this.btnHudDebug = document.getElementById('btn-hud-debug');
    this.btnHudPause = document.getElementById('btn-hud-pause');
    this.btnHudSound = document.getElementById('btn-hud-sound');

    // Telemetry
    this.telemetryPanel = document.getElementById('telemetry-panel');
    this.telFps = document.getElementById('tel-fps');
    this.telPotPos = document.getElementById('tel-pot-pos');
    this.telPotVel = document.getElementById('tel-pot-vel');
    this.telHammerPos = document.getElementById('tel-hammer-pos');
    this.telContact = document.getElementById('tel-contact');
    this.telForce = document.getElementById('tel-force');

    // Subtitles
    this.quoteToast = document.getElementById('quote-toast');
    this.quoteText = document.getElementById('quote-text');
    this.quoteSub = document.getElementById('quote-sub');

    // Pause Overlay
    this.pauseModal = document.getElementById('pause-modal');
    this.btnResume = document.getElementById('btn-resume');
    this.btnPauseSpawners = document.getElementById('btn-pause-spawners');
    this.btnPauseSettings = document.getElementById('btn-pause-settings');
    this.btnPauseRestart = document.getElementById('btn-pause-restart');
    this.btnPauseCredits = document.getElementById('btn-pause-credits');
    this.btnPauseMainMenu = document.getElementById('btn-pause-mainmenu');

    // Spawners Modal
    this.checkpointModal = document.getElementById('checkpoint-modal');
    this.checkpointList = document.getElementById('checkpoint-list');
    this.btnCloseCheckpoint = document.getElementById('btn-close-checkpoint');

    // Stage 3: Credits Screen
    this.creditsScreen = document.getElementById('credits-screen');
    this.creditsCrawl = document.getElementById('credits-crawl');
    this.btnCreditsBack = document.getElementById('btn-credits-back');
    this.vicTime = document.getElementById('vic-time');
    this.vicStrokes = document.getElementById('vic-strokes');
    this.vicFalls = document.getElementById('vic-falls');

    // Corner Fullscreen Button
    this.btnCornerFullscreen = document.getElementById('btn-corner-fullscreen');
  }

  /**
   * Initializes the high-resolution Main Menu canvas (#menu-art-canvas) that renders
   * the exact Getting Over It v1.7 level0 scene:
   *   - Misty sage-teal cloudy sky on the right
   *   - Photorealistic craggy dark boulder on the left
   *   - Brushed gunmetal Yosemite Hammer in the center with the cut-out circular hole
   *     showing the sky behind it, weathered grey-brown grooved wooden handle, and
   *     the white Phillips-head screw at the bottom edge.
   */
  _initMenuArtCanvas() {
    if (!this.menuArtCanvas) return;
    this._skyCache = document.createElement('canvas');
    this._rockCache = document.createElement('canvas');

    this._rockTexImg = new Image();
    this._rockTexImg.onload = () => {
      if (this._rockCache.width > 0 && this._rockCache.height > 0) {
        this._bakeRockLayer(
          this._rockCache.getContext('2d'),
          this._rockCache.width,
          this._rockCache.height
        );
        this.renderMenuArt(0, 0);
      }
    };
    this._rockTexImg.src = assetUrl('extracted/textures/rock_albedo.png');

    this._rebuildMenuArtCaches();

    window.addEventListener('resize', () => this._rebuildMenuArtCaches());
    document.addEventListener('fullscreenchange', () => this._rebuildMenuArtCaches());
  }

  _rebuildMenuArtCaches() {
    if (!this.menuArtCanvas || !this.viewportShell) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(640, Math.round(this.viewportShell.clientWidth * dpr));
    const h = Math.max(400, Math.round(this.viewportShell.clientHeight * dpr));

    if (this.menuArtCanvas.width === w && this.menuArtCanvas.height === h) return;
    this.menuArtCanvas.width = w;
    this.menuArtCanvas.height = h;
    this._skyCache.width = w;
    this._skyCache.height = h;
    this._rockCache.width = w;
    this._rockCache.height = h;

    this._bakeSkyLayer(this._skyCache.getContext('2d'), w, h);
    this._bakeRockLayer(this._rockCache.getContext('2d'), w, h);
    this.renderMenuArt(0, 0);
  }

  _bakeSkyLayer(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);

    // Base misty sage-teal gradient matching level0 skybox
    const skyGrad = ctx.createLinearGradient(w * 0.45, 0, w, h);
    skyGrad.addColorStop(0.0, '#6e8883');
    skyGrad.addColorStop(0.35, '#86a19c');
    skyGrad.addColorStop(0.68, '#95b0ab');
    skyGrad.addColorStop(1.0, '#6b8580');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Soft layered misty clouds matching the exact cloud banks behind the menu items
    const clouds = [
      { x: 0.78, y: 0.44, rx: 0.24, ry: 0.34, color: 'rgba(202, 222, 218, 0.42)' },
      { x: 0.84, y: 0.32, rx: 0.18, ry: 0.22, color: 'rgba(220, 236, 233, 0.36)' },
      { x: 0.72, y: 0.62, rx: 0.22, ry: 0.26, color: 'rgba(190, 212, 208, 0.34)' },
      { x: 0.62, y: 0.14, rx: 0.18, ry: 0.16, color: 'rgba(92, 117, 112, 0.38)' },
      { x: 0.92, y: 0.84, rx: 0.2, ry: 0.22, color: 'rgba(88, 112, 108, 0.42)' },
      { x: 0.63, y: 0.88, rx: 0.15, ry: 0.18, color: 'rgba(182, 204, 200, 0.28)' },
      { x: 0.56, y: 0.42, rx: 0.14, ry: 0.24, color: 'rgba(104, 128, 124, 0.32)' }
    ];

    for (const c of clouds) {
      const cx = c.x * w;
      const cy = c.y * h;
      const r = Math.max(c.rx * w, c.ry * h);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale((c.rx * w) / r, (c.ry * h) / r);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, c.color);
      g.addColorStop(1, 'rgba(134, 161, 156, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _getRockProfilePoints(w, h) {
    // Exact right-hand silhouette profile of the Getting Over It v1.7 Main Menu boulder
    return [
      [0.463 * w, -0.02 * h],
      [0.461 * w, 0.05 * h],
      [0.456 * w, 0.11 * h],
      [0.461 * w, 0.155 * h],
      [0.458 * w, 0.188 * h],
      [0.482 * w, 0.215 * h],
      [0.504 * w, 0.255 * h],
      [0.514 * w, 0.315 * h],
      [0.512 * w, 0.365 * h],
      [0.501 * w, 0.415 * h],
      [0.503 * w, 0.465 * h],
      [0.494 * w, 0.525 * h],
      [0.484 * w, 0.595 * h],
      [0.481 * w, 0.655 * h],
      [0.489 * w, 0.715 * h],
      [0.485 * w, 0.775 * h],
      [0.496 * w, 0.845 * h],
      [0.505 * w, 0.915 * h],
      [0.502 * w, 0.965 * h],
      [0.509 * w, 1.02 * h]
    ];
  }

  _bakeRockLayer(ctx, w, h) {
    ctx.clearRect(0, 0, w, h);
    const pts = this._getRockProfilePoints(w, h);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, -0.02 * h);
    for (const [px, py] of pts) {
      ctx.lineTo(px, py);
    }
    ctx.lineTo(0, 1.02 * h);
    ctx.closePath();
    ctx.clip();

    // Base dark granite/basalt shading (deep charcoal on left -> lit craggy grey-brown on right)
    const rockGrad = ctx.createLinearGradient(0, 0, 0.52 * w, 0);
    rockGrad.addColorStop(0.0, '#0a0c0d');
    rockGrad.addColorStop(0.22, '#141516');
    rockGrad.addColorStop(0.48, '#282523');
    rockGrad.addColorStop(0.76, '#3e3835');
    rockGrad.addColorStop(0.93, '#4c4440');
    rockGrad.addColorStop(1.0, '#2c2826');
    ctx.fillStyle = rockGrad;
    ctx.fillRect(0, 0, 0.55 * w, h);

    // Composite extracted photographic rock_albedo.png texture over the boulder when loaded
    if (this._rockTexImg && this._rockTexImg.complete && this._rockTexImg.naturalWidth > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = 0.72;
      ctx.drawImage(this._rockTexImg, 0, 0, 0.55 * w, h);
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = 0.38;
      ctx.drawImage(this._rockTexImg, -0.08 * w, -0.08 * h, 0.65 * w, 1.16 * h);
      ctx.restore();
    }

    // Deterministic PRNG for realistic multi-scale rock facets, crags, and fractures
    let seed = 133742;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Large sculpted geological rock bolsters & crevices
    for (let i = 0; i < 180; i++) {
      const rx = (0.08 + Math.pow(rand(), 0.75) * 0.44) * w;
      const ry = rand() * h;
      const rw = (0.025 + rand() * 0.085) * w;
      const rh = (0.02 + rand() * 0.075) * h;
      const angle = (rand() - 0.5) * 0.9;
      const lightFactor = Math.max(0, Math.min(1, (rx / (0.52 * w) - 0.15) * 1.25));

      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(angle);

      // Lit upper-right rock plane
      const shade = Math.round(24 + lightFactor * (34 + rand() * 28));
      const rCol = Math.min(95, Math.round(shade * 1.08));
      const gCol = Math.min(88, Math.round(shade * 0.98));
      const bCol = Math.min(84, Math.round(shade * 0.93));
      ctx.fillStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${0.18 + rand() * 0.26})`;

      ctx.beginPath();
      ctx.moveTo(-rw * 0.5, -rh * 0.2);
      ctx.lineTo(rw * 0.1, -rh * 0.5);
      ctx.lineTo(rw * 0.5, -rh * 0.1);
      ctx.lineTo(rw * 0.3, rh * 0.45);
      ctx.lineTo(-rw * 0.35, rh * 0.35);
      ctx.closePath();
      ctx.fill();

      // Dark crevice line under facet
      ctx.strokeStyle = `rgba(8, 9, 10, ${0.25 + rand() * 0.35})`;
      ctx.lineWidth = (1.0 + rand() * 2.2) * (w / 1000);
      ctx.beginPath();
      ctx.moveTo(-rw * 0.45, rh * 0.25);
      ctx.lineTo(rw * 0.25, rh * 0.4);
      ctx.lineTo(rw * 0.48, -rh * 0.05);
      ctx.stroke();
      ctx.restore();
    }

    // Fine granular rock surface pores & crystalline highlights near the right cliff face
    for (let i = 0; i < 650; i++) {
      const rx = (0.14 + Math.pow(rand(), 0.6) * 0.38) * w;
      const ry = rand() * h;
      const sz = (1.2 + rand() * 3.8) * (w / 1000);
      const isHighlight = rand() > 0.48;
      ctx.fillStyle = isHighlight
        ? `rgba(138, 128, 122, ${0.08 + rand() * 0.16})`
        : `rgba(12, 11, 11, ${0.15 + rand() * 0.25})`;
      ctx.fillRect(rx, ry, sz * (1.2 + rand()), sz);
    }

    // Rim highlight and dark ambient occlusion along the right-hand boulder edge
    ctx.strokeStyle = 'rgba(118, 110, 106, 0.38)';
    ctx.lineWidth = 3.5 * (w / 1000);
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const [px, py] = pts[i];
      if (i === 0) ctx.moveTo(px - 2, py);
      else ctx.lineTo(px - 2, py);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(15, 14, 14, 0.72)';
    ctx.lineWidth = 1.6 * (w / 1000);
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const [px, py] = pts[i];
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Renders the complete Getting Over It v1.7 Main Menu / Settings canvas frame.
   * When in Settings view, the boulder shifts left so its edge is at ~38% of viewport
   * and the Yosemite Hammer is hidden, matching the exact original Settings screen.
   */
  renderMenuArt(mouseNDCX = 0, mouseNDCY = 0) {
    if (!this.menuArtCanvas || !this._skyCache || !this._rockCache) return;
    const ctx = this.menuArtCanvas.getContext('2d');
    const w = this.menuArtCanvas.width;
    const h = this.menuArtCanvas.height;
    if (w === 0 || h === 0) return;

    // Smoothly interpolate subtle hammer sway from cursor position
    const targetSway = mouseNDCX * 0.0085 - mouseNDCY * 0.0035;
    this.hammerSway += (targetSway - this.hammerSway) * 0.12;

    // 1. Draw Misty Sage-Teal Cloudy Sky
    ctx.drawImage(this._skyCache, 0, 0);

    if (this.inSettingsView) {
      // In Settings view: pan the craggy dark boulder left so its right contour sits at ~36–39% of screen
      ctx.drawImage(this._rockCache, -0.118 * w, 0);
    } else {
      // 2. Draw the Yosemite Hammer (Handle + Metal Tang + Forged Steel Head with Cut-Out Hole + Bottom Screw)
      this._drawYosemiteHammer(ctx, w, h, this.hammerSway);

      // 3. Draw the Left Craggy Boulder over the left edge of the hammer face
      ctx.drawImage(this._rockCache, 0, 0);
    }
  }

  _drawYosemiteHammer(ctx, w, h, swayAngle = 0) {
    ctx.save();
    // Pivot near the bottom screw of the wooden handle
    const pivotX = 0.551 * w;
    const pivotY = 0.985 * h;
    ctx.translate(pivotX, pivotY);
    ctx.rotate(swayAngle);
    ctx.translate(-pivotX, -pivotY);

    // =========================================================================
    // A. WEATHERED WOODEN HANDLE (x: 51.5% .. 58.6%, y: 19.2% .. 101%)
    // =========================================================================
    const hx0 = 0.515 * w;
    const hx1 = 0.586 * w;
    const hy0 = 0.192 * h;
    const hy1 = 1.015 * h;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(hx0 + 0.002 * w, hy0);
    ctx.lineTo(hx1 - 0.002 * w, hy0);
    ctx.lineTo(hx1, hy1);
    ctx.lineTo(hx0 - 0.002 * w, hy1);
    ctx.closePath();
    ctx.clip();

    // Base cylindrical weathered hickory wood gradient
    const woodGrad = ctx.createLinearGradient(hx0, 0, hx1, 0);
    woodGrad.addColorStop(0.0, '#3a3430');
    woodGrad.addColorStop(0.18, '#665d57');
    woodGrad.addColorStop(0.42, '#7d736c');
    woodGrad.addColorStop(0.68, '#645b55');
    woodGrad.addColorStop(0.88, '#4a433e');
    woodGrad.addColorStop(1.0, '#272320');
    ctx.fillStyle = woodGrad;
    ctx.fillRect(hx0 - 0.005 * w, hy0, hx1 - hx0 + 0.01 * w, hy1 - hy0);

    // Authentic vertical bark/wood-grain grooves & weathered fissures
    let wSeed = 90210;
    const wRand = () => {
      wSeed = (wSeed * 1664525 + 1013904223) >>> 0;
      return wSeed / 4294967296;
    };

    for (let i = 0; i < 85; i++) {
      const gx = hx0 + wRand() * (hx1 - hx0);
      const gyStart = hy0 + wRand() * (hy1 - hy0) * 0.85;
      const gLen = (0.06 + wRand() * 0.28) * h;
      const isDarkGroove = wRand() > 0.35;

      ctx.strokeStyle = isDarkGroove
        ? `rgba(26, 22, 20, ${0.22 + wRand() * 0.38})`
        : `rgba(156, 146, 138, ${0.14 + wRand() * 0.22})`;
      ctx.lineWidth = (0.8 + wRand() * 2.1) * (w / 1000);
      ctx.beginPath();
      ctx.moveTo(gx, gyStart);
      ctx.bezierCurveTo(
        gx + (wRand() - 0.5) * 0.004 * w,
        gyStart + gLen * 0.33,
        gx + (wRand() - 0.5) * 0.004 * w,
        gyStart + gLen * 0.66,
        gx + (wRand() - 0.5) * 0.003 * w,
        gyStart + gLen
      );
      ctx.stroke();
    }

    // Dark shadow directly underneath the steel hammer collar
    const collarShadow = ctx.createLinearGradient(0, hy0, 0, hy0 + 0.045 * h);
    collarShadow.addColorStop(0, 'rgba(10, 11, 12, 0.78)');
    collarShadow.addColorStop(1, 'rgba(10, 11, 12, 0)');
    ctx.fillStyle = collarShadow;
    ctx.fillRect(hx0 - 0.005 * w, hy0, hx1 - hx0 + 0.01 * w, 0.045 * h);
    ctx.restore();

    // =========================================================================
    // B. METAL SIDE-TANG STRAP ON UPPER-LEFT OF HANDLE (x: 51.1%..52.3%, y: 21%..36%)
    // =========================================================================
    ctx.save();
    ctx.fillStyle = '#25292c';
    ctx.beginPath();
    ctx.moveTo(0.512 * w, 0.212 * h);
    ctx.lineTo(0.523 * w, 0.212 * h);
    ctx.lineTo(0.521 * w, 0.362 * h);
    ctx.lineTo(0.513 * w, 0.355 * h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(150, 160, 166, 0.45)';
    ctx.lineWidth = 1.2 * (w / 1000);
    ctx.stroke();
    ctx.restore();

    // =========================================================================
    // C. WHITE PHILLIPS-HEAD SCREW (⊕) AT BOTTOM OF HANDLE (54.9%, 98.1%)
    // =========================================================================
    const sx = 0.549 * w;
    const sy = 0.981 * h;
    const sr = 0.0092 * w;

    ctx.save();
    // Dark recessed wood rim around screw
    ctx.fillStyle = 'rgba(18, 16, 15, 0.85)';
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 1.22, 0, Math.PI * 2);
    ctx.fill();

    // Metallic white/silver screw head
    const screwGrad = ctx.createRadialGradient(
      sx - sr * 0.25,
      sy - sr * 0.25,
      sr * 0.1,
      sx,
      sy,
      sr
    );
    screwGrad.addColorStop(0.0, '#ffffff');
    screwGrad.addColorStop(0.65, '#e2e8f0');
    screwGrad.addColorStop(1.0, '#94a3b8');
    ctx.fillStyle = screwGrad;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();

    // Phillips cross slot (+)
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.65 * (w / 1000);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx - sr * 0.58, sy - sr * 0.12);
    ctx.lineTo(sx + sr * 0.58, sy + sr * 0.12);
    ctx.moveTo(sx + sr * 0.12, sy - sr * 0.58);
    ctx.lineTo(sx - sr * 0.12, sy + sr * 0.58);
    ctx.stroke();
    ctx.restore();

    // =========================================================================
    // D. FORGED GUNMETAL STEEL HAMMER HEAD WITH CUT-OUT CIRCULAR HOLE
    // =========================================================================
    const holeX = 0.637 * w;
    const holeY = 0.175 * h;
    const holeR = 0.0175 * w;

    const traceHeadOuter = () => {
      ctx.moveTo(0.456 * w, 0.124 * h); // Upper-left flat striking face
      ctx.lineTo(0.476 * w, 0.122 * h); // Top edge of striking head
      ctx.quadraticCurveTo(0.498 * w, 0.122 * h, 0.514 * w, 0.112 * h);
      // Raised top socket collar
      ctx.lineTo(0.516 * w, 0.098 * h);
      ctx.lineTo(0.585 * w, 0.098 * h);
      ctx.lineTo(0.587 * w, 0.111 * h);
      // Upper-right pick spine sloping down to the pick tip
      ctx.quadraticCurveTo(0.635 * w, 0.122 * h, 0.684 * w, 0.228 * h);
      // Sharp pick tip at (68.5%, 23.9%)
      ctx.quadraticCurveTo(0.686 * w, 0.239 * h, 0.677 * w, 0.241 * h);
      // Lower-right pick underside curving back toward the wooden shaft
      ctx.quadraticCurveTo(0.632 * w, 0.215 * h, 0.588 * w, 0.214 * h);
      // Bottom of central steel collar over the wood handle
      ctx.lineTo(0.513 * w, 0.214 * h);
      // Curved lower neck arch going left to the bottom of the striking face
      ctx.quadraticCurveTo(0.495 * w, 0.168 * h, 0.476 * w, 0.184 * h);
      ctx.lineTo(0.456 * w, 0.182 * h); // Bottom-left of flat striking face
      ctx.closePath();
    };

    ctx.save();
    ctx.beginPath();
    traceHeadOuter();
    // Sub-path for the circular hole in the pick (cut out via 'evenodd' winding rule!)
    ctx.moveTo(holeX + holeR, holeY);
    ctx.arc(holeX, holeY, holeR, 0, Math.PI * 2, true);
    ctx.clip('evenodd');

    // Base forged gunmetal steel gradient
    const steelGrad = ctx.createLinearGradient(0.455 * w, 0.095 * h, 0.685 * w, 0.242 * h);
    steelGrad.addColorStop(0.0, '#687075');
    steelGrad.addColorStop(0.18, '#8a9298');
    steelGrad.addColorStop(0.38, '#3b4044');
    steelGrad.addColorStop(0.58, '#555c61');
    steelGrad.addColorStop(0.78, '#737b80');
    steelGrad.addColorStop(1.0, '#2a2e31');
    ctx.fillStyle = steelGrad;
    ctx.fillRect(0.45 * w, 0.09 * h, 0.25 * w, 0.16 * h);

    // Metallic 3D specular highlight on the left striking block & upper pick ridge
    const specLeft = ctx.createRadialGradient(
      0.482 * w,
      0.142 * h,
      0.004 * w,
      0.482 * w,
      0.142 * h,
      0.042 * w
    );
    specLeft.addColorStop(0, 'rgba(226, 232, 240, 0.52)');
    specLeft.addColorStop(1, 'rgba(226, 232, 240, 0)');
    ctx.fillStyle = specLeft;
    ctx.fillRect(0.45 * w, 0.09 * h, 0.25 * w, 0.16 * h);

    const specPick = ctx.createLinearGradient(0.58 * w, 0.115 * h, 0.62 * w, 0.215 * h);
    specPick.addColorStop(0.0, 'rgba(210, 218, 224, 0.45)');
    specPick.addColorStop(0.45, 'rgba(110, 118, 124, 0.12)');
    specPick.addColorStop(1.0, 'rgba(15, 18, 20, 0.65)');
    ctx.fillStyle = specPick;
    ctx.fillRect(0.57 * w, 0.1 * h, 0.12 * w, 0.15 * h);

    // Dark vertical fuller / socket seam on the central collar (x ≈ 52.8%..57.2%)
    const socketDark = ctx.createLinearGradient(0.515 * w, 0, 0.585 * w, 0);
    socketDark.addColorStop(0.0, 'rgba(20, 23, 25, 0.65)');
    socketDark.addColorStop(0.35, 'rgba(42, 47, 51, 0.35)');
    socketDark.addColorStop(0.7, 'rgba(95, 102, 108, 0.25)');
    socketDark.addColorStop(1.0, 'rgba(22, 25, 28, 0.55)');
    ctx.fillStyle = socketDark;
    ctx.fillRect(0.513 * w, 0.098 * h, 0.074 * w, 0.118 * h);

    // Fine brushed steel scratch texture
    for (let i = 0; i < 60; i++) {
      const sx0 = (0.458 + wRand() * 0.215) * w;
      const sy0 = (0.105 + wRand() * 0.125) * h;
      const sLen = (0.012 + wRand() * 0.032) * w;
      ctx.strokeStyle =
        wRand() > 0.5
          ? `rgba(220, 228, 235, ${0.07 + wRand() * 0.12})`
          : `rgba(18, 20, 22, ${0.12 + wRand() * 0.18})`;
      ctx.lineWidth = 0.9 * (w / 1000);
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.lineTo(sx0 + sLen, sy0 + (wRand() - 0.35) * 0.012 * h);
      ctx.stroke();
    }

    ctx.restore();

    // Outer bevel & dark inner rim around the circular through-hole in the pick
    ctx.save();
    ctx.strokeStyle = '#1c2022';
    ctx.lineWidth = 2.6 * (w / 1000);
    ctx.beginPath();
    ctx.arc(holeX, holeY, holeR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(185, 195, 202, 0.48)';
    ctx.lineWidth = 1.2 * (w / 1000);
    ctx.beginPath();
    ctx.arc(holeX, holeY, holeR + 1.4 * (w / 1000), Math.PI * 0.85, Math.PI * 1.85);
    ctx.stroke();

    // Subtle outer outline of the steel hammer head
    ctx.strokeStyle = 'rgba(22, 25, 28, 0.72)';
    ctx.lineWidth = 1.4 * (w / 1000);
    ctx.beginPath();
    traceHeadOuter();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  _populateCheckpoints() {
    if (!this.checkpointList) return;
    this.checkpointList.innerHTML = '';
    this.spawners.forEach((sp, index) => {
      const cx = sp.checkpoint ? sp.checkpoint.x : sp.x;
      const cy = sp.checkpoint ? sp.checkpoint.y : sp.y;
      const title = sp.label || sp.name || `Stage ${index + 1}`;
      const item = document.createElement('button');
      item.className = 'checkpoint-item';
      item.innerHTML = `
        <div>
          <div class="cp-title">${title}</div>
          <div class="cp-coords">World Pos: (${Number(cx).toFixed(1)}m, ${Number(cy).toFixed(1)}m)</div>
        </div>
        <span class="cp-badge">Teleport →</span>
      `;
      item.addEventListener('click', () => {
        this.checkpointModal.classList.add('hidden');
        this.pauseModal.classList.add('hidden');
        this.callbacks.onWarpCheckpoint?.(cx, cy, index);
      });
      this.checkpointList.appendChild(item);
    });
  }

  _fadeTransition(action) {
    if (!this.fadeOverlay) {
      action();
      return;
    }
    this.fadeOverlay.classList.add('active');
    setTimeout(() => {
      action();
      setTimeout(() => {
        this.fadeOverlay.classList.remove('active');
      }, 120);
    }, 420);
  }

  _openSettingsScreen() {
    this.inSettingsView = true;
    this.goiMenuScreen?.classList.remove('hidden');
    this.goiMenuNav?.classList.add('hidden');
    this.goiLogoBlock?.classList.add('hidden');
    this.settingsDrawer?.classList.remove('hidden');
    this.renderMenuArt(0, 0);
  }

  _closeSettingsScreen() {
    this.inSettingsView = false;
    this.settingsDrawer?.classList.add('hidden');
    this.goiLogoBlock?.classList.remove('hidden');
    if (this.currentStage === 'menu') {
      this.goiMenuNav?.classList.remove('hidden');
      this.renderMenuArt(0, 0);
    } else if (this.currentStage === 'game') {
      this.goiMenuScreen?.classList.add('hidden');
      this.pauseModal?.classList.remove('hidden');
    }
  }

  _applyLanguage(lang = 'en') {
    const dict = {
      en: {
        settings: 'Settings',
        res: 'Resolution',
        quality: 'Quality',
        fullscreen: 'Fullscreen',
        vsync: 'Vsync',
        motionblur: 'Motion Blur',
        cursor: 'Show mouse cursor',
        trackpad: 'Use trackpad tuning',
        subtitles: 'Subtitles',
        sensitivity: 'Mouse sensitivity',
        music: 'Music volume',
        voiceover: 'Voiceover volume',
        effects: 'Effects volume',
        back: 'Back',
        apply: 'Apply'
      },
      ru: {
        settings: 'Настройки',
        res: 'Разрешение',
        quality: 'Качество',
        fullscreen: 'Полный экран',
        vsync: 'Верт. синхр.',
        motionblur: 'Размытие движения',
        cursor: 'Показывать курсор',
        trackpad: 'Режим трекпада',
        subtitles: 'Субтитры',
        sensitivity: 'Чувствительность мыши',
        music: 'Громкость музыки',
        voiceover: 'Громкость голоса',
        effects: 'Громкость эффектов',
        back: 'Назад',
        apply: 'Применить'
      },
      ja: {
        settings: '設定',
        res: '解像度',
        quality: '品質',
        fullscreen: 'フルスクリーン',
        vsync: '垂直同期',
        motionblur: 'モーションブラー',
        cursor: 'マウスカーソルを表示',
        trackpad: 'トラックパッド調整',
        subtitles: '字幕',
        sensitivity: 'マウス感度',
        music: '音楽の音量',
        voiceover: '音声の音量',
        effects: '効果音の音量',
        back: '戻る',
        apply: '適用'
      },
      zh: {
        settings: '设置',
        res: '分辨率',
        quality: '画质',
        fullscreen: '全屏',
        vsync: '垂直同步',
        motionblur: '动态模糊',
        cursor: '显示鼠标指针',
        trackpad: '使用触控板调优',
        subtitles: '字幕',
        sensitivity: '鼠标灵敏度',
        music: '音乐音量',
        voiceover: '旁白音量',
        effects: '音效音量',
        back: '返回',
        apply: '应用'
      },
      ko: {
        settings: '설정',
        res: '해상도',
        quality: '품질',
        fullscreen: '전체 화면',
        vsync: '수직 동기화',
        motionblur: '모션 블러',
        cursor: '마우스 커서 표시',
        trackpad: '트랙패드 튜닝 사용',
        subtitles: '자막',
        sensitivity: '마우스 감도',
        music: '음악 볼륨',
        voiceover: '음성 볼륨',
        effects: '효과음 볼륨',
        back: '뒤로',
        apply: '적용'
      }
    };

    const t = dict[lang] || dict.en;
    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el && val) el.textContent = val;
    };
    setTxt('i18n-settings-title', t.settings);
    setTxt('i18n-res', t.res);
    setTxt('i18n-quality', t.quality);
    setTxt('i18n-fullscreen', t.fullscreen);
    setTxt('i18n-vsync', t.vsync);
    setTxt('i18n-motionblur', t.motionblur);
    setTxt('i18n-cursor', t.cursor);
    setTxt('i18n-trackpad', t.trackpad);
    setTxt('i18n-subtitles', t.subtitles);
    setTxt('i18n-sensitivity', t.sensitivity);
    setTxt('i18n-music', t.music);
    setTxt('i18n-voiceover', t.voiceover);
    setTxt('i18n-effects', t.effects);
    if (this.btnCloseSettings) this.btnCloseSettings.textContent = t.back;
    if (this.btnApplySettings) this.btnApplySettings.textContent = t.apply;
  }

  _bindEvents() {
    // Stage 1: Getting Over It Main Menu (level0) buttons
    this.menuBtnContinue?.addEventListener('click', () => {
      const hasSave = Boolean(localStorage.getItem('goi_save_state'));
      this._startAscent(hasSave);
    });

    this.menuBtnNewGame?.addEventListener('click', () => {
      this._startAscent(false);
    });

    this.menuBtnSettings?.addEventListener('click', () => {
      this._openSettingsScreen();
    });

    this.btnCloseSettings?.addEventListener('click', () => {
      this._closeSettingsScreen();
    });

    this.btnApplySettings?.addEventListener('click', () => {
      emitSettings();
      this._closeSettingsScreen();
    });

    // Resolution selector
    this.btnResolution?.addEventListener('click', () => {
      this.resolutionIndex = (this.resolutionIndex + 1) % this.resolutions.length;
      this.btnResolution.textContent = this.resolutions[this.resolutionIndex];
    });

    // Quality selector (◀ Good ▶)
    this.btnQualityPrev?.addEventListener('click', () => {
      this.qualityIndex =
        (this.qualityIndex - 1 + this.qualityLevels.length) % this.qualityLevels.length;
      if (this.valQuality) this.valQuality.textContent = this.qualityLevels[this.qualityIndex];
      emitSettings();
    });

    this.btnQualityNext?.addEventListener('click', () => {
      this.qualityIndex = (this.qualityIndex + 1) % this.qualityLevels.length;
      if (this.valQuality) this.valQuality.textContent = this.qualityLevels[this.qualityIndex];
      emitSettings();
    });

    // Bottom-Left Language Flags
    this.flagButtons?.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.flagButtons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this._applyLanguage(btn.dataset.lang || 'en');
      });
    });

    this.menuBtnCredits?.addEventListener('click', () => {
      this.showCreditsScreen();
    });

    this.menuBtnQuit?.addEventListener('click', () => {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      this._fadeTransition(() => {
        this._closeSettingsScreen();
      });
    });

    // Stage 2: In-game buttons
    this.btnHudPause?.addEventListener('click', () => {
      this.callbacks.onTogglePause?.();
    });

    this.btnHudSound?.addEventListener('click', () => {
      const muted = this.callbacks.onToggleMute?.();
      this.updateSoundButtons(muted);
    });

    this.btnHudDebug?.addEventListener('click', () => {
      this.toggleDebugTelemetry();
    });

    this.btnHudCheckpoint?.addEventListener('click', () => {
      this.checkpointModal.classList.remove('hidden');
    });

    this.btnCloseCheckpoint?.addEventListener('click', () => {
      this.checkpointModal.classList.add('hidden');
    });

    // Pause Modal links
    this.btnResume?.addEventListener('click', () => {
      this.callbacks.onTogglePause?.(false);
    });

    this.btnPauseSpawners?.addEventListener('click', () => {
      this.checkpointModal.classList.remove('hidden');
    });

    this.btnPauseSettings?.addEventListener('click', () => {
      this.pauseModal.classList.add('hidden');
      this._openSettingsScreen();
    });

    this.btnPauseRestart?.addEventListener('click', () => {
      this.pauseModal.classList.add('hidden');
      this.callbacks.onRestart?.();
    });

    this.btnPauseCredits?.addEventListener('click', () => {
      this.pauseModal.classList.add('hidden');
      this.showCreditsScreen();
    });

    this.btnPauseMainMenu?.addEventListener('click', () => {
      this.pauseModal.classList.add('hidden');
      this.enterMainMenu();
    });

    // Stage 3: Credits back button / click anywhere on credits screen
    this.btnCreditsBack?.addEventListener('click', () => {
      this.enterMainMenu();
    });
    this.creditsScreen?.addEventListener('click', () => {
      this.enterMainMenu();
    });

    // Settings Sliders & Checkboxes
    const emitSettings = () => {
      const sensitivity = parseFloat(this.inputSensitivity?.value || '0.96');
      const effectsVol = parseInt(this.inputVolume?.value || '96', 10) / 100;
      const musicVol = parseInt(this.inputMusicVolume?.value || '96', 10) / 100;
      const voiceVol = parseInt(this.inputVoiceVolume?.value || '96', 10) / 100;
      const volume = Math.max(effectsVol, musicVol, voiceVol);
      const zoom = parseFloat(this.inputZoom?.value || '11.2');
      // In original GOI, "Use trackpad tuning" is non-pointer-lock relative mode; unchecked = pointer-lock
      const pointerLock = false;
      const showCursor = this.inputShowCursor ? this.inputShowCursor.checked : true;
      const reachGuide = this.inputReachGuide ? this.inputReachGuide.checked : false;
      const goldenPot = this.inputGoldenPot ? this.inputGoldenPot.checked : false;
      const quality = this.qualityLevels[this.qualityIndex] || 'Good';
      this.subtitlesEnabled = this.inputSubtitles ? this.inputSubtitles.checked : true;

      if (this.gameCanvas) {
        this.gameCanvas.style.cursor = showCursor ? 'crosshair' : 'none';
      }

      if (this.valSensitivity) this.valSensitivity.textContent = sensitivity.toFixed(2);
      if (this.valVolume) this.valVolume.textContent = `${Math.round(volume * 100)}%`;
      if (this.valZoom) this.valZoom.textContent = `${zoom.toFixed(1)}m`;

      this.callbacks.onSettingsChange?.({
        sensitivity,
        volume,
        effectsVol,
        musicVol,
        voiceVol,
        zoom,
        pointerLock,
        showCursor,
        quality,
        reachGuide,
        goldenPot
      });
    };

    [
      this.inputSensitivity,
      this.inputMusicVolume,
      this.inputVoiceVolume,
      this.inputVolume,
      this.inputZoom,
      this.inputFullscreen,
      this.inputVsync,
      this.inputMotionBlur,
      this.inputShowCursor,
      this.inputPointerLock,
      this.inputSubtitles,
      this.inputReachGuide,
      this.inputGoldenPot
    ].forEach((el) => el?.addEventListener('input', emitSettings));

    // Fullscreen toggle button (corner button + Settings Fullscreen toggle)
    this.btnCornerFullscreen?.addEventListener('click', () => {
      this.toggleFullscreen();
    });

    this.inputFullscreen?.addEventListener('change', () => {
      this.toggleFullscreen();
    });

    // Global Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      // Alt + Enter or Cmd + Enter -> Fullscreen
      if (e.key === 'Enter' && (e.altKey || e.metaKey)) {
        e.preventDefault();
        this.toggleFullscreen();
        return;
      }

      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        if (this.currentStage === 'credits') {
          this.enterMainMenu();
          return;
        }
        if (!this.checkpointModal.classList.contains('hidden')) {
          this.checkpointModal.classList.add('hidden');
          return;
        }
        if (!this.settingsDrawer.classList.contains('hidden')) {
          this._closeSettingsScreen();
          return;
        }
        if (this.currentStage === 'game') {
          this.callbacks.onTogglePause?.();
        }
      } else if (e.key.toLowerCase() === 'r' && this.currentStage === 'game') {
        this.callbacks.onRestart?.();
      } else if (e.key.toLowerCase() === 'm') {
        const muted = this.callbacks.onToggleMute?.();
        this.updateSoundButtons(muted);
      } else if (e.key.toLowerCase() === 'b' && this.currentStage === 'game') {
        this.toggleDebugTelemetry();
      } else if (e.key.toLowerCase() === 'c' && this.currentStage === 'game') {
        this.checkpointModal.classList.toggle('hidden');
      }
    });
  }

  toggleFullscreen() {
    if (!document.fullscreenElement) {
      this.viewportShell?.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  enterMainMenu() {
    this._fadeTransition(() => {
      this.currentStage = 'menu';
      this.inSettingsView = false;
      this.hudScreen.classList.add('hidden');
      this.pauseModal.classList.add('hidden');
      this.creditsScreen.classList.add('hidden');
      this.settingsDrawer.classList.add('hidden');
      this.goiLogoBlock?.classList.remove('hidden');
      this.goiMenuNav.classList.remove('hidden');
      this.goiMenuScreen.classList.remove('hidden');
      this.renderMenuArt(0, 0);

      this.callbacks.onEnterMenuStage?.('menu');
    });
  }

  _startAscent(resumeSaved = false) {
    this.currentStage = 'game';
    this.goiMenuScreen?.classList.add('hidden');
    this.creditsScreen?.classList.add('hidden');
    this.pauseModal?.classList.add('hidden');
    this.hudScreen?.classList.remove('hidden');

    if (this.fadeOverlay) {
      this.fadeOverlay.classList.add('active');
      setTimeout(() => {
        this.fadeOverlay.classList.remove('active');
      }, 180);
    }

    this.callbacks.onStartGame?.(this.selectedMode, resumeSaved);
  }

  showCreditsScreen(stats = null) {
    this._fadeTransition(() => {
      this.currentStage = 'credits';
      this.goiMenuScreen.classList.add('hidden');
      this.hudScreen.classList.add('hidden');
      this.pauseModal.classList.add('hidden');
      this.creditsScreen.classList.remove('hidden');

      if (stats) {
        if (this.vicTime) this.vicTime.textContent = this._formatTime(stats.elapsedSeconds);
        if (this.vicStrokes) this.vicStrokes.textContent = String(stats.hammerStrokes);
        if (this.vicFalls) this.vicFalls.textContent = String(stats.fallsCount);
      }

      // Restart credits scroll animation
      if (this.creditsCrawl) {
        this.creditsCrawl.style.animation = 'none';
        void this.creditsCrawl.offsetHeight;
        this.creditsCrawl.style.animation = '';
      }

      this.callbacks.onEnterMenuStage?.('credits');
    });
  }

  setLoadingProgress(percent, statusText) {
    const pct = Math.min(100, Math.max(0, percent));
    const bootFill = document.getElementById('boot-fill');
    const bootStatus = document.getElementById('boot-status');
    const bootPct = document.getElementById('boot-pct');
    const bootLoader = document.getElementById('boot-loader');
    if (bootFill) bootFill.style.width = `${Math.max(3, pct)}%`;
    if (bootStatus && statusText) bootStatus.textContent = statusText;
    if (bootPct) bootPct.textContent = `${Math.round(pct)}%`;
    if (pct >= 100 && bootLoader) {
      setTimeout(() => {
        bootLoader.classList.add('boot-done');
        setTimeout(() => bootLoader.remove(), 700);
      }, 300);
    }

    if (this.loadingBarFill) {
      this.loadingBarFill.style.width = `${pct}%`;
    }
    if (this.loadingStatusText && statusText) {
      this.loadingStatusText.textContent = statusText;
    }
    if (percent >= 100 && this.launcherLoadingWrap) {
      setTimeout(() => {
        if (this.launcherLoadingWrap) {
          this.launcherLoadingWrap.style.opacity = '0';
        }
      }, 700);
    }
  }

  setPauseState(isPaused) {
    if (!this.pauseModal) return;
    this.pauseModal.classList.toggle('hidden', !isPaused);
  }

  updateSoundButtons(muted) {
    if (this.btnHudSound) {
      this.btnHudSound.textContent = muted ? '🔇' : '🔊';
    }
  }

  toggleDebugTelemetry() {
    this.debugVisible = !this.debugVisible;
    this.telemetryPanel?.classList.toggle('hidden', !this.debugVisible);
    this.btnHudDebug?.classList.toggle('active-toggle', this.debugVisible);
    this.callbacks.onToggleDebug?.(this.debugVisible);
  }

  showQuoteToast(quote, subtitle = '') {
    if (!this.subtitlesEnabled || !quote || !this.quoteToast) return;
    const cleanQuote = String(quote).replace(/^[“"']+|[”"']+$/g, '').trim();
    this.quoteText.textContent = cleanQuote;
    if (this.quoteSub) this.quoteSub.textContent = subtitle;
    this.quoteToast.classList.remove('hidden');

    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.quoteToast.classList.add('hidden');
    }, 6200);
  }

  showVictoryModal(stats) {
    this.showCreditsScreen(stats);
  }

  updateHUD(physicsState, elapsedSeconds, fps) {
    const alt = physicsState.altitude;
    if (this.hudAltitude) {
      this.hudAltitude.textContent = `${alt.toFixed(1)}m`;
    }
    if (this.hudTimer) {
      this.hudTimer.textContent = this._formatTime(elapsedSeconds);
    }

    if (this.debugVisible) {
      const mat = String(physicsState.hammerContactMaterial || 'rock').toUpperCase();
      const forceMag = Number(physicsState.reactionForceMagnitude || 0);
      this.telFps.textContent = `${Math.round(fps)} FPS (180Hz Sim)`;
      this.telPotPos.textContent = `(${physicsState.potPos.x.toFixed(2)}, ${physicsState.potPos.y.toFixed(2)}) m`;
      this.telPotVel.textContent = `(${physicsState.potVel.x.toFixed(2)}, ${physicsState.potVel.y.toFixed(2)}) m/s`;
      this.telHammerPos.textContent = `(${physicsState.hammerPos.x.toFixed(2)}, ${physicsState.hammerPos.y.toFixed(2)}) m`;
      this.telContact.textContent = physicsState.isHammerGrounded
        ? `CONTACT (${mat})`
        : 'FREE AIR';
      this.telForce.textContent = `${forceMag.toFixed(0)} N`;
    }
  }

  _formatTime(totalSeconds) {
    const mins = Math.floor(totalSeconds / 60);
    const secs = Math.floor(totalSeconds % 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
}
