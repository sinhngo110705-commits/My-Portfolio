/**
 * Zero-dependency Web Audio API engine for Zonlas Studio.
 * Handles built-in BGM synthesis, custom audio file playback,
 * instant SFX synthesis, mic RMS metering, and -18 dB auto-ducking.
 */

export const DUCK_RATIO = 0.12589; // -18 dB (10 ** (-18 / 20))
const DUCK_DOWN_SEC = 0.15;
const DUCK_UP_SEC = 0.25;
const MIC_RMS_THRESHOLD = 0.06;
const METER_INTERVAL_MS = 80;

const TRACK_CONFIGS = {
  opening: {
    intervalMs: 1400,
    // Cmaj9 -> Fmaj7 -> Am7 -> G6
    chords: [
      [261.63, 329.63, 392.0, 493.88, 587.33],
      [174.61, 220.0, 261.63, 329.63, 440.0],
      [220.0, 261.63, 329.63, 392.0, 523.25],
      [196.0, 246.94, 293.66, 329.63, 392.0]
    ]
  },
  lounge: {
    intervalMs: 1800,
    // Smooth Rhodes-style Dm9 -> G13 -> Cmaj9 -> Am9
    chords: [
      [146.83, 174.61, 220.0, 261.63, 329.63],
      [196.0, 174.61, 246.94, 329.63, 440.0],
      [130.81, 164.81, 246.94, 293.66, 392.0],
      [110.0, 196.0, 261.63, 329.63, 493.88]
    ]
  },
  outro: {
    intervalMs: 1600,
    // Warm triumphant Fmaj7 -> G6 -> Am7 -> Cmaj9
    chords: [
      [174.61, 220.0, 261.63, 329.63, 523.25],
      [196.0, 246.94, 293.66, 329.63, 587.33],
      [220.0, 261.63, 329.63, 392.0, 659.25],
      [130.81, 196.0, 329.63, 493.88, 783.99]
    ]
  }
};

function clamp(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, num));
}

export class StudioAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.bgmAnalyser = null;
    this.micAnalyser = null;
    this.micSource = null;
    this.micStream = null;

    this.track = null;
    this.customName = null;
    this.customSource = null;
    this._loopTimer = null;
    this._stepIndex = 0;
    this._activeNodes = new Set();

    this.autoDucking = true;
    this.simulatedSpeaking = false;
    this.isDucked = false;
    this.bgmVolume = 70;
    this.sfxVolume = 80;
    this.muted = false;

    this.voiceLevel = 0;
    this.bgmLevel = 0;
    this._phaseTick = 0;

    this._bgmData = null;
    this._micData = null;
    this._meterTimer = null;
    this._listeners = new Set();
    this._destroyed = false;
  }

  /**
   * Lazily initializes the AudioContext and core routing graph on first call.
   * Returns null if Web Audio API is unavailable or the engine was destroyed.
   */
  _ensureContext() {
    if (this._destroyed) return null;
    if (!this.ctx) {
      const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      const bgmGain = ctx.createGain();
      const sfxGain = ctx.createGain();
      const bgmAnalyser = ctx.createAnalyser();
      const micAnalyser = ctx.createAnalyser();

      bgmAnalyser.fftSize = 128;
      bgmAnalyser.smoothingTimeConstant = 0.72;
      micAnalyser.fftSize = 128;
      micAnalyser.smoothingTimeConstant = 0.65;

      masterGain.gain.value = this.muted ? 0 : 1;
      bgmGain.gain.value = this._targetBgmGain(this.isDucked);
      sfxGain.gain.value = this.muted ? 0 : this.sfxVolume / 100;

      // Graph:
      // bgmGain -> bgmAnalyser -> masterGain -> destination
      // sfxGain -> masterGain -> destination
      bgmGain.connect(bgmAnalyser);
      bgmAnalyser.connect(masterGain);
      sfxGain.connect(masterGain);
      masterGain.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.bgmGain = bgmGain;
      this.sfxGain = sfxGain;
      this.bgmAnalyser = bgmAnalyser;
      this.micAnalyser = micAnalyser;
      this._bgmData = new Uint8Array(bgmAnalyser.fftSize);
      this._micData = new Uint8Array(micAnalyser.fftSize);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        if (!this._destroyed && this.track && TRACK_CONFIGS[this.track] && this.ctx?.state === 'running') {
          this._playTrackStep(this.track);
        }
      }).catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Resumes AudioContext on explicit user gesture if suspended.
   */
  async unlock() {
    const ctx = this._ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try {
        await Promise.race([
          ctx.resume(),
          new Promise(resolve => setTimeout(resolve, 350))
        ]);
      } catch {
        return false;
      }
    }
    if (this.track && TRACK_CONFIGS[this.track] && this.ctx?.state === 'running') {
      this._playTrackStep(this.track);
    }
    return ctx.state === 'running';
  }

  _targetBgmGain(ducked) {
    if (this.muted) return 0;
    const base = this.bgmVolume / 100;
    return ducked ? base * DUCK_RATIO : base;
  }

  _applyDuckingRamp(shouldDuck, forceRamp = false) {
    const prevDucked = this.isDucked;
    this.isDucked = Boolean(shouldDuck);

    if (!this.ctx || !this.bgmGain) return;
    if (!forceRamp && prevDucked === this.isDucked) return;

    const now = this.ctx.currentTime;
    const gainParam = this.bgmGain.gain;
    const target = this._targetBgmGain(this.isDucked);
    const rampSec = this.isDucked ? DUCK_DOWN_SEC : DUCK_UP_SEC;

    if (typeof gainParam.cancelScheduledValues === 'function') {
      gainParam.cancelScheduledValues(now);
    }
    gainParam.setValueAtTime(gainParam.value, now);
    gainParam.linearRampToValueAtTime(target, now + rampSec);
  }

  /**
   * Attaches a MediaStream microphone input for real-time RMS metering and auto-ducking.
   * Never connects micSource to masterGain to prevent local mic echo.
   */
  attachMicStream(stream) {
    this.detachMicStream();
    if (!stream || typeof stream.getAudioTracks !== 'function') return false;
    if (stream.getAudioTracks().length === 0) return false;

    const ctx = this._ensureContext();
    if (!ctx || !this.micAnalyser) return false;

    try {
      const source = ctx.createMediaStreamSource(stream);
      source.connect(this.micAnalyser);
      this.micSource = source;
      this.micStream = stream;
      this._ensureMeterLoop();
      return true;
    } catch {
      return false;
    }
  }

  detachMicStream() {
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {
        // Ignore already-disconnected source
      }
    }
    this.micSource = null;
    this.micStream = null;
    this._sampleMeters();
    this._maybeStopMeterLoop();
  }

  /**
   * Starts a built-in synthesized BGM loop ('opening' | 'lounge' | 'outro'),
   * or stops playback when called with null.
   */
  playTrack(trackId) {
    if (!trackId) {
      this.stopTrack();
      return;
    }

    const config = TRACK_CONFIGS[trackId];
    if (!config) {
      this.stopTrack();
      return;
    }

    const ctx = this._ensureContext();

    // Avoid restarting loop on idempotent state syncs when already running
    if (this.track === trackId && !this.customSource && this._loopTimer) {
      return;
    }

    this._stopPlaybackNodes();
    this.track = trackId;
    this.customName = null;
    this._stepIndex = 0;

    if (ctx && ctx.state === 'running') {
      this._playTrackStep(trackId);
    }

    this._loopTimer = setInterval(() => {
      if (this._destroyed || this.track !== trackId) return;
      if (this.ctx && this.ctx.state === 'running') {
        this._playTrackStep(trackId);
      }
    }, config.intervalMs);

    this._ensureMeterLoop();
    this._emitMeters();
  }

  stopTrack() {
    this._stopPlaybackNodes();
    this.track = null;
    this.customName = null;
    this._stepIndex = 0;
    this._sampleMeters();
    this._maybeStopMeterLoop();
  }

  _stopPlaybackNodes() {
    if (this._loopTimer) {
      clearInterval(this._loopTimer);
      this._loopTimer = null;
    }
    if (this.customSource) {
      try {
        this.customSource.stop();
      } catch {
        // Ignore if already stopped
      }
      try {
        this.customSource.disconnect();
      } catch {
        // Ignore
      }
      this.customSource = null;
    }
    for (const node of this._activeNodes) {
      try {
        if (typeof node.stop === 'function') node.stop();
      } catch {
        // Ignore
      }
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }
    this._activeNodes.clear();
  }

  _trackNode(node) {
    this._activeNodes.add(node);
    node.onended = () => {
      this._activeNodes.delete(node);
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    };
  }

  _scheduleTone({
    freq,
    type = 'sine',
    startTime,
    duration,
    peakGain = 0.08,
    attack = 0.03,
    filterFreq = 2200,
    destination
  }) {
    const ctx = this.ctx;
    const targetDest = destination || this.bgmGain;
    if (!ctx || !targetDest) return;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(0.7, startTime);

    const endTime = startTime + duration;
    const attackEnd = Math.min(startTime + attack, endTime - 0.01);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, attackEnd);
    env.gain.exponentialRampToValueAtTime(0.0001, endTime);

    osc.connect(filter);
    filter.connect(env);
    env.connect(targetDest);

    this._trackNode(osc);
    osc.start(startTime);
    osc.stop(endTime + 0.02);
  }

  _playTrackStep(trackId) {
    const config = TRACK_CONFIGS[trackId];
    if (!config || !this.ctx || !this.bgmGain) return;

    const chord = config.chords[this._stepIndex % config.chords.length];
    this._stepIndex = (this._stepIndex + 1) % config.chords.length;
    const t0 = this.ctx.currentTime + 0.02;

    if (trackId === 'opening') {
      // Uplifting corporate chord bed + gentle arpeggio
      chord.slice(0, 3).forEach((freq) => {
        this._scheduleTone({
          freq,
          type: 'triangle',
          startTime: t0,
          duration: 1.32,
          peakGain: 0.045,
          attack: 0.08,
          filterFreq: 1400
        });
      });
      chord.forEach((freq, idx) => {
        this._scheduleTone({
          freq: freq * (idx >= 3 ? 1 : 2),
          type: 'sine',
          startTime: t0 + idx * 0.22,
          duration: 0.55,
          peakGain: 0.065,
          attack: 0.015,
          filterFreq: 2600
        });
      });
      return;
    }

    if (trackId === 'lounge') {
      // Smooth networking Rhodes-style pad
      chord.forEach((freq, idx) => {
        this._scheduleTone({
          freq,
          type: 'sine',
          startTime: t0 + idx * 0.045,
          duration: 1.7,
          peakGain: idx === 0 ? 0.075 : 0.048,
          attack: 0.02,
          filterFreq: 1600
        });
        // Subtle electric-piano bell overtone on attack
        this._scheduleTone({
          freq: freq * 2,
          type: 'sine',
          startTime: t0 + idx * 0.045,
          duration: 0.35,
          peakGain: 0.018,
          attack: 0.005,
          filterFreq: 2800
        });
      });
      return;
    }

    if (trackId === 'outro') {
      // Warm triumphant closing progression
      chord.forEach((freq, idx) => {
        this._scheduleTone({
          freq,
          type: idx < 2 ? 'triangle' : 'sine',
          startTime: t0 + idx * 0.06,
          duration: 1.5,
          peakGain: idx === 0 ? 0.07 : 0.05,
          attack: 0.1,
          filterFreq: 1900
        });
      });
    }
  }

  /**
   * Loads and loops a user-selected audio file (MP3/WAV/OGG/etc.) through bgmGain.
   */
  async loadCustomTrack(file) {
    if (!file || typeof file.arrayBuffer !== 'function') {
      return { ok: false, error: 'Tệp âm thanh không hợp lệ.' };
    }

    const ctx = this._ensureContext();
    if (!ctx || !this.bgmGain) {
      return { ok: false, error: 'Trình duyệt không hỗ trợ Web Audio API.' };
    }

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const arrayBuffer = await file.arrayBuffer();
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);

      this._stopPlaybackNodes();

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.loop = true;
      source.connect(this.bgmGain);
      source.start(0);

      this.customSource = source;
      this.customName = file.name || 'Nhạc tùy chỉnh';
      this.track = 'custom';

      this._ensureMeterLoop();
      this._emitMeters();
      return { ok: true, name: this.customName };
    } catch (err) {
      return {
        ok: false,
        error: err?.message || 'Không thể giải mã tệp âm thanh.'
      };
    }
  }

  /**
   * Plays an instant synthesized sound effect routed through sfxGain.
   */
  playSfx(name) {
    const ctx = this._ensureContext();
    if (!ctx || !this.sfxGain) return;

    const t0 = ctx.currentTime + 0.01;

    if (name === 'applause') {
      this._playApplause(t0);
      return;
    }

    if (name === 'chime') {
      // Crisp two-tone transition bell: C6 -> G6
      const notes = [
        { freq: 1046.5, offset: 0, dur: 0.75 },
        { freq: 1567.98, offset: 0.14, dur: 0.9 }
      ];
      for (const n of notes) {
        this._scheduleTone({
          freq: n.freq,
          type: 'sine',
          startTime: t0 + n.offset,
          duration: n.dur,
          peakGain: 0.24,
          attack: 0.005,
          filterFreq: 4800,
          destination: this.sfxGain
        });
        this._scheduleTone({
          freq: n.freq * 2,
          type: 'sine',
          startTime: t0 + n.offset,
          duration: n.dur * 0.45,
          peakGain: 0.06,
          attack: 0.004,
          filterFreq: 5500,
          destination: this.sfxGain
        });
      }
      return;
    }

    if (name === 'fanfare') {
      // Bright celebration triad: C5 -> E5 -> G5 -> C6
      const notes = [
        { freq: 523.25, offset: 0, dur: 0.35, gain: 0.18 },
        { freq: 659.25, offset: 0.11, dur: 0.35, gain: 0.18 },
        { freq: 783.99, offset: 0.22, dur: 0.4, gain: 0.2 },
        { freq: 1046.5, offset: 0.34, dur: 0.95, gain: 0.26 }
      ];
      for (const n of notes) {
        this._scheduleTone({
          freq: n.freq,
          type: 'triangle',
          startTime: t0 + n.offset,
          duration: n.dur,
          peakGain: n.gain,
          attack: 0.012,
          filterFreq: 3800,
          destination: this.sfxGain
        });
        this._scheduleTone({
          freq: n.freq * 1.5,
          type: 'sine',
          startTime: t0 + n.offset,
          duration: n.dur * 0.65,
          peakGain: n.gain * 0.35,
          attack: 0.01,
          filterFreq: 4600,
          destination: this.sfxGain
        });
      }
    }
  }

  _playApplause(t0) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxGain) return;

    const durationSec = 2.4;
    const sampleCount = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = buffer.getChannelData(0);

    // Modulate white noise with overlapping clap bursts so it sounds organic
    for (let i = 0; i < sampleCount; i++) {
      const t = i / ctx.sampleRate;
      const flutter =
        0.55 +
        0.25 * Math.sin(2 * Math.PI * 11 * t) +
        0.2 * Math.sin(2 * Math.PI * 17.3 * t + 1.1);
      channel[i] = (Math.random() * 2 - 1) * flutter;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const bodyBandpass = ctx.createBiquadFilter();
    bodyBandpass.type = 'bandpass';
    bodyBandpass.frequency.setValueAtTime(1250, t0);
    bodyBandpass.Q.setValueAtTime(0.65, t0);

    const crispBandpass = ctx.createBiquadFilter();
    crispBandpass.type = 'bandpass';
    crispBandpass.frequency.setValueAtTime(2500, t0);
    crispBandpass.Q.setValueAtTime(0.9, t0);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.45, t0 + 0.18);
    env.gain.setValueAtTime(0.42, t0 + 1.45);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + durationSec);

    source.connect(bodyBandpass);
    source.connect(crispBandpass);
    bodyBandpass.connect(env);
    crispBandpass.connect(env);
    env.connect(this.sfxGain);

    this._trackNode(source);
    source.start(t0);
    source.stop(t0 + durationSec + 0.02);
  }

  setAutoDucking(enabled) {
    this.autoDucking = Boolean(enabled);
    this._sampleMeters();
  }

  setSimulatedSpeaking(enabled) {
    this.simulatedSpeaking = Boolean(enabled);
    this._sampleMeters();
  }

  setVolumes({ bgmVolume, sfxVolume, muted } = {}) {
    if (bgmVolume !== undefined) {
      this.bgmVolume = clamp(bgmVolume, 0, 100);
    }
    if (sfxVolume !== undefined) {
      this.sfxVolume = clamp(sfxVolume, 0, 100);
    }
    if (muted !== undefined) {
      this.muted = Boolean(muted);
    }

    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.02);
      }
      if (this.sfxGain) {
        this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume / 100, now, 0.02);
      }
      this._applyDuckingRamp(this.isDucked, true);
    }

    this._sampleMeters();
  }

  _computeRms(analyser, buffer) {
    if (!analyser || !buffer || !this.ctx || this.ctx.state !== 'running') {
      return 0;
    }
    analyser.getByteTimeDomainData(buffer);
    let sumSq = 0;
    for (let i = 0; i < buffer.length; i++) {
      const sample = (buffer[i] - 128) / 128;
      sumSq += sample * sample;
    }
    return Math.sqrt(sumSq / buffer.length);
  }

  _sampleMeters() {
    this._phaseTick += 1;
    const micRms = this.micSource ? this._computeRms(this.micAnalyser, this._micData) : 0;
    const shouldDuck = this.autoDucking && (this.simulatedSpeaking || micRms > MIC_RMS_THRESHOLD);

    this._applyDuckingRamp(shouldDuck);

    if (this.simulatedSpeaking) {
      const wave = 0.55 + 0.3 * Math.sin(this._phaseTick * 0.65) + 0.15 * Math.cos(this._phaseTick * 1.3);
      this.voiceLevel = Math.round(clamp(38 + wave * 50, 0, 100));
    } else if (this.micSource && this.ctx?.state === 'running') {
      this.voiceLevel = Math.round(clamp(micRms * 320, 0, 100));
    } else {
      this.voiceLevel = 0;
    }

    const hasActiveTrack = Boolean(this.track || this.customName);
    if (this.muted) {
      this.bgmLevel = 0;
    } else if (hasActiveTrack) {
      const realBgmRms = this._computeRms(this.bgmAnalyser, this._bgmData);
      const isRunning = this.ctx?.state === 'running';
      if (isRunning && realBgmRms > 0.002) {
        this.bgmLevel = Math.round(clamp(realBgmRms * 360, 0, 100));
      } else {
        // Animated fallback when AudioContext is suspended (pre-gesture) or between soft decay tails
        const gainFactor = this._targetBgmGain(this.isDucked);
        const pulse = 0.52 + 0.28 * Math.sin(this._phaseTick * 0.45) + 0.2 * Math.cos(this._phaseTick * 0.9);
        this.bgmLevel = Math.round(clamp(pulse * 85 * gainFactor, 0, 100));
      }
    } else {
      this.bgmLevel = 0;
    }

    this._emitMeters();
  }

  getMeterSnapshot() {
    return {
      voiceLevel: this.voiceLevel,
      bgmLevel: this.bgmLevel,
      isDucked: this.isDucked,
      track: this.track,
      customName: this.customName,
      simulatedSpeaking: this.simulatedSpeaking,
      autoDucking: this.autoDucking
    };
  }

  _emitMeters() {
    if (this._listeners.size === 0) return;
    const snapshot = this.getMeterSnapshot();
    for (const cb of this._listeners) {
      try {
        cb(snapshot);
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  _ensureMeterLoop() {
    if (this._destroyed || this._meterTimer) return;
    if (this._listeners.size === 0 && !this.micSource && !this.track && !this.customName) return;

    this._meterTimer = setInterval(() => {
      this._sampleMeters();
    }, METER_INTERVAL_MS);
  }

  _maybeStopMeterLoop() {
    if (!this._meterTimer) return;
    if (this._listeners.size === 0 && !this.micSource && !this.track && !this.customName) {
      clearInterval(this._meterTimer);
      this._meterTimer = null;
    }
  }

  subscribeMeters(cb) {
    if (typeof cb !== 'function') return () => {};
    this._listeners.add(cb);
    this._ensureMeterLoop();
    cb(this.getMeterSnapshot());
    return () => {
      this._listeners.delete(cb);
      this._maybeStopMeterLoop();
    };
  }

  destroy() {
    this._destroyed = true;
    if (this._meterTimer) {
      clearInterval(this._meterTimer);
      this._meterTimer = null;
    }
    this._listeners.clear();
    this._stopPlaybackNodes();
    this.detachMicStream();

    for (const node of [this.bgmGain, this.sfxGain, this.bgmAnalyser, this.micAnalyser, this.masterGain]) {
      if (!node) continue;
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }

    if (this.ctx && this.ctx.state !== 'closed') {
      this.ctx.close().catch(() => {});
    }

    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.bgmAnalyser = null;
    this.micAnalyser = null;
    this._bgmData = null;
    this._micData = null;
  }
}
