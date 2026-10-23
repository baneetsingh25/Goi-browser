/**
 * @file main.js
 * Entry point and main loop coordinator for Getting Over It with Bennett Foddy — v1.7 WebGL Edition.
 * Coordinates:
 *   - Centered Viewport Shell (#game-viewport-shell) & Fullscreen (Alt + Enter)
 *   - Stage 0: Pre-Launch Mode Selector (Solo vs Practice)
 *   - Stage 1: Authentic Getting Over It v1.7 Main Menu (level0: 3D Rock Cliff + Extracted 3D Yosemite Hammer)
 *   - Stage 2: Main Mountain Ascent (level1: 302 Box2D Colliders, 686K-Tri Mountain, Auto-Save, Subtitles)
 *   - Stage 3: Credits Crawl (Credits.cs)
 */

import * as THREE from 'three';
import { PhysicsWorld, PHYSICS_CONSTANTS } from './physics/PhysicsWorld.js';
import { HammerController } from './controls/HammerController.js';
import { CameraController } from './camera/CameraController.js';
import { PlayerEntity } from './entities/PlayerEntity.js';
import { LevelRenderer } from './world/LevelRenderer.js';
import { SoundManager } from './audio/SoundManager.js';
import { UIManager } from './ui/UIManager.js';
import { ZONES, FALL_QUOTES } from './world/LevelData.js';

class GameApplication {
  constructor() {
    this.viewportShell = document.getElementById('game-viewport-shell');
    this.canvas = document.getElementById('game-canvas');
    this.isRunning = false;
    this.isPaused = false;
    this.currentStage = 'menu';
    this.gameMode = 'practice';
    this.elapsedSeconds = 0;
    this.totalTime = 0;
    this.saveTimer = 0;
    this.fps = 60;
    this.levelData = null;
    this.menuMouseNDC = { x: 0, y: 0 };

    this.sound = new SoundManager();

    this.ui = new UIManager({
      onStartGame: (mode, resumeSaved) => this.startGame(mode, resumeSaved),
      onEnterMenuStage: (stage) => this.enterMenuStage(stage),
      onTogglePause: (force) => this.togglePause(force),
      onRestart: () => this.restartGame(),
      onWarpCheckpoint: (x, y, zoneIndex) => this.warpToCheckpoint(x, y, zoneIndex),
      onToggleMute: () => this.sound.toggleMute(),
      onToggleDebug: () => this.playerEntity?.toggleDebugOverlay(),
      onSettingsChange: (settings) => this.applySettings(settings)
    });

    this._pendingStart = null;
    this._initScene();
    this._bindResizeAndMouse();

    // Start in the Getting Over It v1.7 Main Menu (level0) and begin 60 FPS loop immediately
    this.enterMenuStage('menu');
    this._lastFrameTime = performance.now();
    requestAnimationFrame((t) => this._loop(t));

    this._initSystems();
  }

  _getViewportSize() {
    if (this.viewportShell) {
      return {
        width: Math.max(320, this.viewportShell.clientWidth),
        height: Math.max(240, this.viewportShell.clientHeight)
      };
    }
    return { width: window.innerWidth, height: window.innerHeight };
  }

  _initScene() {
    this.ui.setLoadingProgress(10, 'Initializing WebGL 2.0 renderer & shadow maps...');

    const { width, height } = this._getViewportSize();

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.currentSkyColor = new THREE.Color(0x6a797c);
    this.targetSkyColor = new THREE.Color(0x6a797c);
    this.scene.background = this.currentSkyColor;
    this.scene.fog = new THREE.FogExp2(0x6a797c, 0.0034);

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.4, 260);

    // Hemisphere sky/ground ambient light matching Getting Over It level1 overcast slate atmosphere
    this.hemiLight = new THREE.HemisphereLight(0xd6e4e8, 0x2b3336, 1.05);
    this.scene.add(this.hemiLight);

    // Primary directional light casting crisp rock & cauldron shadows without blowing out skin/wood highlights
    this.sunLight = new THREE.DirectionalLight(0xffffff, 1.95);
    this.sunLight.position.set(-12, 24, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 75;
    const d = 16;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Subtle atmospheric slate-blue rim light
    this.rimLight = new THREE.DirectionalLight(0x9cb0bc, 0.45);
    this.rimLight.position.set(10, 8, 12);
    this.scene.add(this.rimLight);

    // Instantiate core 3D controllers synchronously so clicking New Game/Continue works at any time
    this.levelRenderer = new LevelRenderer(this.scene);
    this.playerEntity = new PlayerEntity(this.scene);
    this.cameraController = new CameraController(this.camera, this.canvas);
    this.hammerController = new HammerController(this.canvas, this.camera);
  }

  async _initSystems() {
    this.ui.setLoadingProgress(20, 'Loading extracted level1 2D colliders & 23 DebugSpawners...');

    try {
      const res = await fetch('/extracted/level_data.json');
      if (res.ok) {
        this.levelData = await res.json();
      }
    } catch (e) {
      console.warn('Could not load /extracted/level_data.json, falling back:', e);
    }

    this.physics = new PhysicsWorld(this.levelData, {
      onHammerImpact: ({ point, normal, material, intensity }) => {
        this.sound.playHammerImpact(material, intensity);
        this.playerEntity.spawnImpactParticles(point, normal, material, intensity);
      },
      onPotLand: ({ point, material, intensity }) => {
        this.sound.playPotLand(material, intensity);
        this.playerEntity.spawnImpactParticles(point, { x: 0, y: 1 }, material, intensity * 0.7);
        if (intensity > 0.45) {
          this.cameraController.triggerImpactShake(intensity * 0.32);
        }
      },
      onScrape: ({ material, intensity }) => {
        this.sound.playScrapeGrain(material, intensity);
      },
      onZoneChange: ({ zoneIndex, zone, spawner, isNewUnlock }) => {
        const z = zone || spawner || {};
        const fallbackZone = ZONES[zoneIndex] || {};
        const amb = z.ambientColor || fallbackZone.ambientColor;
        if (amb) {
          this.targetSkyColor.setHex(amb);
        }
        this.levelRenderer.setUnlockedZone(this.physics.state.unlockedZoneIndex);
        if (isNewUnlock && this.isRunning) {
          this.sound.playZoneChime();
          const quote = z.quote || fallbackZone.quote;
          const name = z.label || z.name || fallbackZone.name || '';
          if (quote) {
            this.ui.showQuoteToast(quote, name);
          }
          if (zoneIndex === 7) {
            this.sound.playVoiceover('anorange', true);
          } else if (zoneIndex === 3) {
            this.sound.playVoiceover('anywaywhenyoustartsexyhiking', true);
          }
        }
      },
      onBigFall: ({ dropHeight }) => {
        if (!this.isRunning) return;
        const now = performance.now();
        if (this._lastFallToastTime && now - this._lastFallToastTime < 6000) return;
        this._lastFallToastTime = now;
        this.sound.playFallSigh();
        const quote = FALL_QUOTES[Math.floor(Math.random() * FALL_QUOTES.length)];
        this.ui.showQuoteToast(quote, `Fell ${dropHeight.toFixed(1)}m`);
      },
      onSummitReached: () => {
        if (!this.isRunning) return;
        this.sound.playSummitFanfare();
        localStorage.removeItem('goi_save_state');
        this.ui.showQuoteToast(
          '“Thank you for coming with me on this climb.” — Bennett Foddy',
          'RADIO TOWER SUMMIT REACHED (358.0m)'
        );
        setTimeout(() => {
          this.ui.showVictoryModal({
            elapsedSeconds: this.elapsedSeconds,
            hammerStrokes: this.physics.state.hammerStrokes,
            fallsCount: this.physics.state.fallsCount
          });
        }, 2800);
      }
    });

    // Build instant 3D collider terrain proxy so the mountain is visible even while the 34.68MB mesh streams
    this.levelRenderer.buildInstantColliderProxy(this.levelData);

    if (this.levelData?.spawners) {
      this.ui.setSpawners(this.levelData.spawners);
    }

    // If the user clicked Continue / New Game before level_data.json finished, start immediately
    if (this._pendingStart) {
      const { mode, resumeSaved } = this._pendingStart;
      this._pendingStart = null;
      this.startGame(mode, resumeSaved);
    }

    this.ui.setLoadingProgress(32, 'Loading extracted Cauldron, Diogenes & Yosemite Hammer 3D meshes...');
    await this.playerEntity.loadExtractedPlayer(this.levelData);
    this.playerEntity.setVisible(this.currentStage === 'game');

    // Attach the exact extracted Yosemite Hammer Head & Handle to the Main Menu (level0) scene!
    if (
      this.playerEntity.rawMeshes?.hammer_head &&
      this.playerEntity.rawMeshes?.hammer_handle
    ) {
      this.levelRenderer.setMenuHammerMeshes(
        this.playerEntity.rawMeshes.hammer_head,
        this.playerEntity.rawMeshes.hammer_handle,
        this.playerEntity.headMat,
        this.playerEntity.handleMat
      );
    }

    await this.levelRenderer.loadExtractedMountain(
      this.levelData?.spawners || [],
      (frac, msg) => {
        this.ui.setLoadingProgress(40 + frac * 45, msg);
      }
    );
    this.levelRenderer.setStageMode(this.currentStage);
    if (this.currentStage === 'game') {
      this.levelRenderer.setSpawnerBeaconsVisible(this.gameMode === 'practice');
    }

    this.ui.setLoadingProgress(90, 'Decoding 45 authentic Getting Over It WAV audio clips...');
    await this.sound.loadExtractedAudio();

    this.ui.setLoadingProgress(100, 'Ready — Getting Over It v1.7 loaded.');
  }

  _bindResizeAndMouse() {
    const handleResize = () => {
      const { width, height } = this._getViewportSize();
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);
    };

    window.addEventListener('resize', handleResize);
    document.addEventListener('fullscreenchange', handleResize);
    if (typeof ResizeObserver !== 'undefined' && this.viewportShell) {
      this._resizeObserver = new ResizeObserver(handleResize);
      this._resizeObserver.observe(this.viewportShell);
    }

    window.addEventListener('mousemove', (e) => {
      if (!this.viewportShell) return;
      const rect = this.viewportShell.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
      this.menuMouseNDC.x = Math.max(-1, Math.min(1, nx));
      this.menuMouseNDC.y = Math.max(-1, Math.min(1, ny));
    });
  }

  /**
   * Configures the 3D scene & camera for Stage 0 (Launcher), Stage 1 (Main Menu level0), or Stage 3 (Credits).
   */
  enterMenuStage(stage) {
    this.currentStage = stage;
    this.isRunning = false;
    this.isPaused = false;
    if (this.hammerController) {
      this.hammerController.enabled = false;
      this.hammerController.exitPointerLock();
    }

    if (this.levelRenderer) {
      this.levelRenderer.setStageMode(stage);
    }
    if (this.playerEntity) {
      this.playerEntity.setVisible(false);
    }

    // Frame the level0 Main Menu 3D Rock Cliff + Vertical Yosemite Hammer
    this.camera.fov = 45;
    this.camera.position.set(0, 0, 6.0);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();

    this.sunLight.position.set(8, 6, 12);
    this.sunLight.target.position.set(-1, 0, 0);
    this.sunLight.target.updateMatrixWorld();
  }

  /**
   * Transitions from the Getting Over It Main Menu (level0) into the Mountain Ascent (level1).
   */
  startGame(mode = 'practice', resumeSaved = false) {
    this.gameMode = mode;
    this.currentStage = 'game';
    this.sound.init();

    this.levelRenderer?.setStageMode('game');
    this.levelRenderer?.setSpawnerBeaconsVisible(false);
    this.playerEntity?.setVisible(true);

    this.camera.fov = 42;
    this.camera.updateProjectionMatrix();

    // If level_data.json is still finishing its initial fetch (~20ms), queue the start
    if (!this.physics) {
      this._pendingStart = { mode, resumeSaved };
      return;
    }

    this.isRunning = true;
    this.isPaused = false;

    let spawnX = PHYSICS_CONSTANTS.SPAWN_X;
    let spawnY = PHYSICS_CONSTANTS.SPAWN_Y;
    this.elapsedSeconds = 0;

    if (resumeSaved) {
      try {
        const saved = JSON.parse(localStorage.getItem('goi_save_state') || 'null');
        if (
          saved &&
          Number.isFinite(saved.x) &&
          Number.isFinite(saved.y) &&
          saved.x > -100 &&
          saved.x < 150 &&
          saved.y > -15 &&
          saved.y < 400
        ) {
          spawnX = saved.x;
          spawnY = saved.y;
          this.elapsedSeconds = saved.elapsedSeconds || 0;
        }
      } catch (_e) {}
    } else {
      localStorage.removeItem('goi_save_state');
      this.playerEntity.triggerWakeUpEmergence();
    }

    this.physics.resetPlayer(spawnX, spawnY, resumeSaved);
    this.hammerController.reset(0.95, -0.35);
    this.hammerController.enabled = true;
    this.cameraController.snapTo(spawnX, spawnY);
    this.ui.setPauseState(false);

    if (this.hammerController.usePointerLock) {
      this.hammerController.requestPointerLock();
    }

    const firstSpawner = this.physics.spawners[0] || {};
    const firstZone = ZONES[0] || {};
    if (!resumeSaved) {
      this.ui.showQuoteToast(
        firstSpawner.quote || firstZone.quote || 'There is no feeling more intense than starting over.',
        firstSpawner.label || firstSpawner.name || firstZone.name || ''
      );
      this.sound.playVoiceover('thepotandthehammer');
    } else if (resumeSaved) {
      this.ui.showQuoteToast('Picking up right where we left off.', 'Saved Climb Resumed');
    }
  }

  togglePause(forceState) {
    if (!this.isRunning || this.currentStage !== 'game') return;
    this.isPaused = typeof forceState === 'boolean' ? forceState : !this.isPaused;
    this.hammerController.enabled = !this.isPaused;
    if (this.isPaused) {
      this.hammerController.exitPointerLock();
      this._saveProgress();
    }
    this.ui.setPauseState(this.isPaused);
  }

  restartGame() {
    if (!this.physics) return;
    localStorage.removeItem('goi_save_state');
    this.elapsedSeconds = 0;
    this.isPaused = false;
    this.ui.setPauseState(false);
    const spawnX = PHYSICS_CONSTANTS.SPAWN_X;
    const spawnY = PHYSICS_CONSTANTS.SPAWN_Y;
    this.physics.resetPlayer(spawnX, spawnY, false);
    this.playerEntity.triggerWakeUpEmergence();
    this.hammerController.reset(0.95, -0.35);
    this.hammerController.enabled = true;
    this.cameraController.snapTo(spawnX, spawnY);
    this.targetSkyColor.setHex(0x6d7b84);
    this.ui.showQuoteToast(
      'There is no feeling more intense than starting over.',
      'Stage 01: Dead Tree Spawn'
    );
    this.sound.playVoiceover('thepotandthehammer');
  }

  warpToCheckpoint(x, y, zoneIndex = 0) {
    if (!this.physics) return;
    this.isPaused = false;
    this.ui.setPauseState(false);
    this.physics.resetPlayer(x, y, true);
    this.hammerController.reset(0.95, -0.35);
    this.hammerController.enabled = true;
    this.cameraController.snapTo(x, y);
    const sp = this.physics.spawners[zoneIndex] || ZONES[zoneIndex];
    if (sp) {
      if (sp.ambientColor) {
        this.targetSkyColor.setHex(sp.ambientColor);
      }
      this.ui.showQuoteToast(sp.quote || '', `Teleported: ${sp.name}`);
    }
  }

  applySettings(settings) {
    this.hammerController?.setSensitivity(settings.sensitivity);
    this.hammerController?.setPointerLockMode(settings.pointerLock);
    this.sound?.setVolume(settings.volume);
    this.cameraController?.setZoomDistance(settings.zoom);
    this.playerEntity?.setReachGuideVisible(settings.reachGuide);
    if (typeof settings.goldenPot === 'boolean') {
      this.playerEntity?.setGoldenPot(settings.goldenPot);
    }
  }

  _saveProgress() {
    if (!this.physics || this.physics.state.summitReached) return;
    try {
      localStorage.setItem(
        'goi_save_state',
        JSON.stringify({
          x: this.physics.state.potPos.x,
          y: this.physics.state.potPos.y,
          elapsedSeconds: this.elapsedSeconds
        })
      );
    } catch (_e) {}
  }

  _loop(nowMs) {
    requestAnimationFrame((t) => this._loop(t));

    const rawDt = (nowMs - this._lastFrameTime) / 1000;
    this._lastFrameTime = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.totalTime += dt;
    this.fps = this.fps * 0.9 + (1 / Math.max(rawDt, 0.001)) * 0.1;

    // If on Main Menu (level0), animate the Yosemite Hammer beside the rock cliff immediately
    if (this.currentStage === 'menu') {
      this.ui.renderMenuArt(this.menuMouseNDC.x, this.menuMouseNDC.y);
      this.levelRenderer?.updateMenuHammer(this.menuMouseNDC.x, this.menuMouseNDC.y, dt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (!this.physics || !this.playerEntity || !this.levelRenderer) return;

    if (this.isRunning && !this.isPaused && this.currentStage === 'game') {
      if (!this.physics.state.summitReached) {
        this.elapsedSeconds += dt;
      }

      // Auto-save cauldron position every 2 seconds (Saviour.cs behavior)
      this.saveTimer += dt;
      if (this.saveTimer >= 2.0) {
        this.saveTimer = 0;
        this._saveProgress();
      }

      // 1. Update mouse -> desired hammer offset from shoulder
      const targetOffset = this.hammerController.update(this.physics.state.shoulderPos, dt);
      this.physics.setHammerTargetOffset(targetOffset.x, targetOffset.y);

      // 2. Step Planck.js (Box2D) physics simulation
      this.physics.step(dt);

      // 3. Update ambient mountain wind sound
      this.sound.updateAmbientWind(this.physics.state.altitude, this.physics.state.potVel.y);
    }

    // 4. Sync 3D player, cauldron, emerging animation, IK arms, hammer, and particles
    this.playerEntity.update(
      this.physics.state,
      this.hammerController.smoothedOffset,
      dt
    );

    // 5. Update 3D level animations & camera tracking
    this.cameraController.update(this.physics.state, dt);
    this.levelRenderer.update(this.totalTime, dt, this.camera.position);

    // 6. Keep directional shadow frustum centered on player
    const px = this.physics.state.potPos.x;
    const py = this.physics.state.potPos.y;
    this.sunLight.position.set(px - 10, py + 22, 20);
    this.sunLight.target.position.set(px, py + 1.0, 0);
    this.sunLight.target.updateMatrixWorld();

    // 7. Smoothly transition sky and fog colors with altitude zone
    this.currentSkyColor.lerp(this.targetSkyColor, dt * 2.0);
    this.scene.fog.color.copy(this.currentSkyColor);

    // 8. Render 3D scene & update UI HUD
    this.renderer.render(this.scene, this.camera);
    if (this.isRunning) {
      this.ui.updateHUD(this.physics.state, this.elapsedSeconds, this.fps);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.gameApp = new GameApplication();
});
