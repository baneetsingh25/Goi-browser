/**
 * @file SoundManager.js
 * Hybrid Authentic + Procedural Audio Engine for Getting Over It — Browser Edition.
 * Loads and plays the exact extracted WAV sound effects from GettingOverIt_Data/sharedassets1.assets
 * (stone hits, wood hits, metal clangs, solid metal anvil hits, plastic/cardboard/fabric hits,
 * snow impacts, scrapes, whooshes, pot rattles, splashes, and voiceover clips), with procedural
 * Web Audio synthesis fallback.
 */

import { assetUrl } from '../utils/assetUrl.js';

export class SoundManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.windGain = null;
    this.windFilter = null;

    this.muted = false;
    this.volume = 0.8;
    this._initialized = false;
    this._lastScrapeTime = 0;
    this._lastWhooshTime = 0;

    // Decoded AudioBuffers keyed by clip name
    this.buffers = new Map();
    this.manifest = {};
    this.manifestLoaded = false;
  }

  async loadExtractedAudio() {
    try {
      const res = await fetch(assetUrl('extracted/audio_manifest.json'));
      if (!res.ok) return;
      this.manifest = await res.json();
      this.manifestLoaded = true;
    } catch (e) {
      console.warn('Could not load audio_manifest.json, using procedural fallback:', e);
    }
  }

  init() {
    if (this._initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;
    this.masterGain.connect(this.ctx.destination);

    this._initAmbientWind();
    this._initialized = true;

    // Preload decoded AudioBuffers in background
    this._preloadBuffers();
  }

  async _preloadBuffers() {
    if (!this.ctx || !this.manifestLoaded) return;
    const entries = Object.entries(this.manifest);
    await Promise.allSettled(
      entries.map(async ([name, url]) => {
        if (this.buffers.has(name)) return;
        const r = await fetch(assetUrl(url));
        if (!r.ok) return;
        const arr = await r.arrayBuffer();
        const audioBuf = await this.ctx.decodeAudioData(arr);
        this.buffers.set(name, audioBuf);
      })
    );
  }

  _playClip(clipNames, gainValue = 0.6, playbackRate = 1.0) {
    if (this.muted || !this.ctx) return false;
    const candidates = Array.isArray(clipNames) ? clipNames : [clipNames];
    const available = candidates.filter((c) => this.buffers.has(c));
    if (available.length === 0) return false;

    const chosen = available[Math.floor(Math.random() * available.length)];
    const buf = this.buffers.get(chosen);
    if (!buf) return false;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = playbackRate;

    const g = this.ctx.createGain();
    g.gain.value = Math.min(1.0, Math.max(0.02, gainValue));

    src.connect(g);
    g.connect(this.masterGain);
    src.start(0);
    return true;
  }

  _initAmbientWind() {
    if (!this.ctx) return;

    const sampleRate = this.ctx.sampleRate;
    const bufferSize = sampleRate * 3;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noiseSource = this.ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 260;
    this.windFilter.Q.value = 3.2;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.015;

    noiseSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    noiseSource.start();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.03
      );
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, Number(val) ?? 0.8));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  playWhoosh(intensity = 0.5) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastWhooshTime < 0.22) return;
    this._lastWhooshTime = now;
    this._playClip(['Whoosh1', 'Whoosh2'], Math.min(0.45, intensity * 0.4), 0.95 + Math.random() * 0.12);
  }

  /**
   * Plays authentic extracted hammer impact sound based on GroundCol.SoundMaterial.
   */
  playHammerImpact(material = 'rock', intensity = 0.5) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const isHard = intensity > 0.52;
    const pitch = 0.93 + Math.random() * 0.14;
    const vol = Math.min(0.85, Math.max(0.12, intensity * 0.85));

    let clips = [];
    switch (material) {
      case 'wood':
        clips = isHard
          ? ['hardhit_woodb_1', 'hardhit_woodb_2']
          : ['hit_woodb_1', 'hit_woodb_2', 'hit_woodb_3'];
        break;
      case 'metal':
        clips = isHard
          ? ['hardhit_metal_1', 'hardhit_metal_2']
          : ['hit_metal_1', 'hit_metal_2', 'hit_metal_3'];
        break;
      case 'solidmetal':
        clips = ['hardhits_solidmetal_1', 'hardhits_solidmetal_2', 'hardhit_metal_1'];
        break;
      case 'plastic':
        clips = isHard ? ['hardhit_plastic_1'] : ['hit_plastic_1', 'hit_plastic_2'];
        break;
      case 'cardboard':
        clips = isHard ? ['hardhit_cardboardb_1'] : ['hit_cardboardb_1', 'hit_cardboardb_2'];
        break;
      case 'furniture':
        clips = isHard ? ['hardhit_fabricb_1'] : ['hit_fabricb_1', 'hit_fabricb_2'];
        break;
      case 'snow':
      case 'ice':
        clips = ['Snow_Impact_Fienup_001_FREE SFX 3', 'Snow_Impact_Fienup_003_FREE SFX 3'];
        break;
      case 'rock':
      default:
        clips = isHard
          ? ['hardhit_stoneb_1', 'hardhit_stoneb_2', 'hardhit_stoneb_3']
          : ['hit_stoneb_1', 'hit_stoneb_2', 'hit_stoneb_3'];
        break;
    }

    if (this._playClip(clips, vol, pitch)) {
      return;
    }

    // Fallback procedural sound if buffer hasn't finished decoding yet
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(100, now + 0.09);
    g.gain.setValueAtTime(vol * 0.4, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  /**
   * Plays authentic cast-iron cauldron rattle / landing sound.
   */
  playPotLand(material = 'rock', intensity = 0.5) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const vol = Math.min(0.9, Math.max(0.15, intensity * 0.85));
    const pitch = 0.92 + Math.random() * 0.14;
    if (this._playClip(['potrattle1', 'potrattle2'], vol, pitch)) {
      // Also layer a subtle surface hit
      this.playHammerImpact(material, intensity * 0.55);
      return;
    }
  }

  /**
   * Plays authentic surface scrape sound when dragging the hammer.
   */
  playScrapeGrain(material = 'rock', intensity = 0.3) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastScrapeTime < 0.18) return;
    this._lastScrapeTime = now;

    let clips = ['scrape_stoneb_1', 'scrape_stoneb_2'];
    if (material === 'wood') clips = ['scrape_woodb_1'];
    else if (material === 'metal' || material === 'solidmetal') clips = ['scrape_metal_1'];
    else if (material === 'snow' || material === 'ice') clips = ['scrape_snow_1'];

    this._playClip(clips, Math.min(0.35, intensity * 0.32), 0.92 + Math.random() * 0.16);
  }

  playVoiceover(clipName, onceOnly = false) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const candidates = Array.isArray(clipName) ? clipName : [clipName];
    const available = candidates.filter((c) => this.buffers.has(c));
    if (available.length === 0) return;

    const chosen = available[0];
    if (onceOnly && this.playedVoiceovers && this.playedVoiceovers.has(chosen)) {
      return;
    }

    // Immediately stop any existing voiceover so voice clips never overlap
    if (this._currentVoSource) {
      try {
        this._currentVoSource.stop();
        this._currentVoSource.disconnect();
      } catch (e) {}
      this._currentVoSource = null;
    }

    const buf = this.buffers.get(chosen);
    if (!buf) return;

    if (!this.playedVoiceovers) this.playedVoiceovers = new Set();
    this.playedVoiceovers.add(chosen);

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = 0.82;
    src.connect(g);
    g.connect(this.masterGain);

    src.onended = () => {
      if (this._currentVoSource === src) {
        this._currentVoSource = null;
      }
    };

    this._currentVoSource = src;
    src.start(0);
  }

  playZoneChime() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      g.gain.setValueAtTime(0.12, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.55);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.6);
    });
  }

  playFallSigh() {
    if (this.muted || !this.ctx) return;
    // Avoid overlapping with active voiceover monologue
    if (this._currentVoSource) return;
    const now = this.ctx.currentTime;
    if (this._lastFallSighTime && now - this._lastFallSighTime < 5.0) return;
    this._lastFallSighTime = now;
    if (this._playClip(['Big_Splash_Audio', 'Small_Splash_Audio'], 0.45, 1.0)) return;
  }

  playSummitFanfare() {
    if (this.muted) return;
    this.init();
    this._playClip(['alrightthanksforcomingwithme'], 0.85, 1.0);
    this.playZoneChime();
  }

  updateAmbientWind(altitude = 0, verticalVel = 0) {
    if (!this.ctx || !this.windGain || !this.windFilter || this.muted) return;
    const altFactor = Math.min(1.0, Math.max(0, altitude / 360.0));
    const fallRush = verticalVel < -6.0 ? Math.min(1.0, Math.abs(verticalVel) / 25.0) : 0;

    const targetFreq = 220 + altFactor * 480 + fallRush * 650;
    const targetGain = 0.012 + altFactor * 0.045 + fallRush * 0.1;

    this.windFilter.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.1);
    this.windGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.1);
  }
}
