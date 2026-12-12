(function (App) {
  'use strict';

  var BASE_BGM_GAIN = 0.42;
  var DUCK_RATIO = 0.12589; // -18 dB (10^(-18/20))
  var DUCK_RAMP_SEC = 0.15; // 150ms (< 200ms contract)

  var ctx = null;
  var masterGain = null;
  var bgmGain = null;
  var bgmAnalyser = null;

  var activeTrack = null; // 'opening' | 'lounge' | 'applause' | null
  var loopTimer = null;
  var applauseTimer = null;
  var stepIndex = 0;

  var autoDucking = true;
  var simulatedSpeaking = false;
  var realMicActive = false;
  var realCamActive = false;
  var stageMuted = false;

  var micStream = null;
  var micAnalyser = null;
  var micSource = null;
  var camStream = null;

  var meterListeners = [];
  var meterTimer = null;
  var smoothedVoice = 0;
  var smoothedBgm = 0;
  var simulatedDuckFactor = 1.0; // 1.0 (0 dB) -> 0.12589 (-18 dB)
  var lastDuckState = false;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(function () {});
      }
      return ctx;
    }
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = stageMuted ? 0 : 0.85;
      masterGain.connect(ctx.destination);

      bgmGain = ctx.createGain();
      bgmGain.gain.value = BASE_BGM_GAIN;

      bgmAnalyser = ctx.createAnalyser();
      bgmAnalyser.fftSize = 128;

      bgmGain.connect(bgmAnalyser);
      bgmAnalyser.connect(masterGain);
      return ctx;
    } catch (e) {
      return null;
    }
  }

  function isSpeakingActive() {
    return Boolean(simulatedSpeaking || (realMicActive && smoothedVoice > 0.18));
  }

  function applyDuckingRamp() {
    var shouldDuck = Boolean(autoDucking && isSpeakingActive());
    lastDuckState = shouldDuck;
    var targetRatio = shouldDuck ? DUCK_RATIO : 1.0;

    if (ctx && bgmGain) {
      try {
        var now = ctx.currentTime;
        var targetGain = BASE_BGM_GAIN * targetRatio;
        bgmGain.gain.cancelScheduledValues(now);
        bgmGain.gain.setValueAtTime(bgmGain.gain.value, now);
        bgmGain.gain.linearRampToValueAtTime(targetGain, now + (shouldDuck ? DUCK_RAMP_SEC : 0.25));
      } catch (e) {
        // Fallback if audio param ramp fails
      }
    }
  }

  function playNote(freq, duration, type, volume, delaySec) {
    var audio = ensureContext();
    if (!audio || !bgmGain) return;
    try {
      var startAt = audio.currentTime + (delaySec || 0);
      var osc = audio.createOscillator();
      var noteGain = audio.createGain();

      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, startAt);

      noteGain.gain.setValueAtTime(0.0001, startAt);
      noteGain.gain.linearRampToValueAtTime(volume || 0.18, startAt + 0.04);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

      osc.connect(noteGain);
      noteGain.connect(bgmGain);

      osc.onended = function () {
        try { osc.disconnect(); } catch (e) {}
        try { noteGain.disconnect(); } catch (e) {}
      };

      osc.start(startAt);
      osc.stop(startAt + duration + 0.04);
    } catch (e) {
      // Ignore oscillator scheduling issues
    }
  }

  function triggerOpeningStep() {
    // Uplifting B2B corporate progression (Cmaj9 -> Fmaj7 -> Am7 -> G6)
    var chords = [
      [261.63, 329.63, 392.00, 493.88, 587.33],
      [174.61, 220.00, 261.63, 329.63, 440.00],
      [220.00, 261.63, 329.63, 392.00, 523.25],
      [196.00, 246.94, 293.66, 392.00, 493.88]
    ];
    var chord = chords[stepIndex % chords.length];
    stepIndex += 1;
    // Warm pad base
    playNote(chord[0] * 0.5, 1.5, 'sine', 0.14, 0);
    // Crisp corporate arpeggio
    for (var i = 0; i < chord.length; i++) {
      playNote(chord[i], 0.55, 'triangle', 0.09, i * 0.18);
    }
  }

  function triggerLoungeStep() {
    // Smooth Rhodes-like networking pad
    var chords = [
      [220.00, 261.63, 329.63, 392.00],
      [196.00, 246.94, 293.66, 349.23],
      [174.61, 220.00, 261.63, 329.63],
      [164.81, 196.00, 246.94, 293.66]
    ];
    var chord = chords[stepIndex % chords.length];
    stepIndex += 1;
    for (var i = 0; i < chord.length; i++) {
      playNote(chord[i], 1.7, 'sine', 0.08, i * 0.06);
    }
  }

  function triggerApplauseBurst() {
    var audio = ensureContext();
    if (!audio || !bgmGain) return;
    try {
      var duration = 2.6;
      var sampleCount = Math.floor(audio.sampleRate * duration);
      var buffer = audio.createBuffer(1, sampleCount, audio.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < sampleCount; i++) {
        // Textured applause envelope
        var env = Math.sin((i / sampleCount) * Math.PI);
        var clapBurst = (i % 1900 < 450) ? 1.0 : 0.45;
        data[i] = (Math.random() * 2 - 1) * env * clapBurst;
      }
      var src = audio.createBufferSource();
      src.buffer = buffer;

      var filter = audio.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1350;
      filter.Q.value = 0.7;

      var burstGain = audio.createGain();
      burstGain.gain.value = 0.35;

      src.connect(filter);
      filter.connect(burstGain);
      burstGain.connect(bgmGain);

      src.onended = function () {
        try { src.disconnect(); } catch (e) {}
        try { filter.disconnect(); } catch (e) {}
        try { burstGain.disconnect(); } catch (e) {}
      };

      src.start();
    } catch (e) {
      // Ignore buffer error
    }
  }

  function clearTimers() {
    if (loopTimer) {
      clearInterval(loopTimer);
      loopTimer = null;
    }
    if (applauseTimer) {
      clearTimeout(applauseTimer);
      applauseTimer = null;
    }
  }

  function playBgm(trackId) {
    clearTimers();
    if (!trackId) {
      activeTrack = null;
      emitMeters();
      return null;
    }

    ensureContext();
    activeTrack = trackId;
    stepIndex = 0;
    applyDuckingRamp();

    if (trackId === 'opening') {
      triggerOpeningStep();
      loopTimer = setInterval(triggerOpeningStep, 1400);
    } else if (trackId === 'lounge') {
      triggerLoungeStep();
      loopTimer = setInterval(triggerLoungeStep, 1800);
    } else if (trackId === 'applause') {
      triggerApplauseBurst();
      applauseTimer = setTimeout(function () {
        if (activeTrack === 'applause') {
          activeTrack = null;
          emitMeters();
        }
      }, 2700);
    }

    emitMeters();
    return activeTrack;
  }

  function stopBgm() {
    clearTimers();
    activeTrack = null;
    emitMeters();
  }

  function setAutoDucking(enabled) {
    autoDucking = Boolean(enabled);
    applyDuckingRamp();
    emitMeters();
    return autoDucking;
  }

  function setSimulatedSpeaking(enabled) {
    simulatedSpeaking = Boolean(enabled);
    applyDuckingRamp();
    emitMeters();
    return simulatedSpeaking;
  }

  function setStageMuted(muted) {
    stageMuted = Boolean(muted);
    if (ctx && masterGain) {
      try {
        masterGain.gain.setTargetAtTime(stageMuted ? 0 : 0.85, ctx.currentTime, 0.04);
      } catch (e) {
        masterGain.gain.value = stageMuted ? 0 : 0.85;
      }
    }
    emitMeters();
    return stageMuted;
  }

  function toggleRealMic() {
    if (realMicActive) {
      realMicActive = false;
      if (micSource) {
        try { micSource.disconnect(); } catch (e) {}
        micSource = null;
      }
      micAnalyser = null;
      if (micStream) {
        micStream.getTracks().forEach(function (t) { t.stop(); });
        micStream = null;
      }
      applyDuckingRamp();
      emitMeters();
      return Promise.resolve({ ok: true, active: false });
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      if (App.Utils && App.Utils.showToast) {
        App.Utils.showToast('Trình duyệt không hỗ trợ Mic thật trên giao thức hiện tại. Hãy dùng nút "Giả lập Diễn giả nói".', 'warning');
      }
      return Promise.resolve({ ok: false, active: false, reason: 'mediaDevices_unavailable' });
    }

    return navigator.mediaDevices.getUserMedia({ audio: true, video: false })
      .then(function (stream) {
        micStream = stream;
        realMicActive = true;
        var audio = ensureContext();
        if (audio) {
          try {
            micSource = audio.createMediaStreamSource(stream);
            micAnalyser = audio.createAnalyser();
            micAnalyser.fftSize = 128;
            micSource.connect(micAnalyser);
          } catch (e) {
            micAnalyser = null;
          }
        }
        applyDuckingRamp();
        emitMeters();
        return { ok: true, active: true };
      })
      .catch(function (err) {
        realMicActive = false;
        applyDuckingRamp();
        emitMeters();
        if (App.Utils && App.Utils.showToast) {
          App.Utils.showToast('Không thể truy cập Microphone (' + (err && err.name ? err.name : 'Blocked') + '). Đã giữ chế độ mô phỏng an toàn.', 'warning');
        }
        return { ok: false, active: false, reason: (err && err.message) || 'permission_denied' };
      });
  }

  function toggleRealCam() {
    if (realCamActive) {
      realCamActive = false;
      if (camStream) {
        camStream.getTracks().forEach(function (t) { t.stop(); });
        camStream = null;
      }
      emitMeters();
      return Promise.resolve({ ok: true, active: false, stream: null });
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      if (App.Utils && App.Utils.showToast) {
        App.Utils.showToast('Trình duyệt không hỗ trợ Camera trực tiếp ở chế độ hiện tại. Hiển thị khung đại diện Studio.', 'warning');
      }
      return Promise.resolve({ ok: false, active: false, stream: null, reason: 'mediaDevices_unavailable' });
    }

    return navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      .then(function (stream) {
        camStream = stream;
        realCamActive = true;
        emitMeters();
        return { ok: true, active: true, stream: stream };
      })
      .catch(function (err) {
        realCamActive = false;
        camStream = null;
        emitMeters();
        if (App.Utils && App.Utils.showToast) {
          App.Utils.showToast('Không thể mở Camera (' + (err && err.name ? err.name : 'Blocked') + '). Dùng avatar Studio mặc định.', 'warning');
        }
        return { ok: false, active: false, stream: null, reason: (err && err.message) || 'permission_denied' };
      });
  }

  function getVideoStream() {
    return camStream;
  }

  function readAnalyserPeak(analyser) {
    if (!analyser) return 0;
    try {
      var data = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(data);
      var sum = 0;
      for (var i = 0; i < data.length; i++) {
        sum += data[i];
      }
      return Math.min(1, (sum / (data.length * 140)));
    } catch (e) {
      return 0;
    }
  }

  function getSnapshot() {
    var rawVoice = 0;
    if (simulatedSpeaking) {
      var t = Date.now() * 0.008;
      rawVoice = 0.56 + Math.abs(Math.sin(t) * 0.25) + Math.abs(Math.cos(t * 1.7) * 0.14);
    } else if (realMicActive) {
      rawVoice = readAnalyserPeak(micAnalyser);
    }
    smoothedVoice += (rawVoice - smoothedVoice) * 0.45;

    var shouldDuck = Boolean(autoDucking && isSpeakingActive());
    if (shouldDuck !== lastDuckState) {
      applyDuckingRamp();
    }
    // Smooth ducking factor over ~150ms (65ms ticks)
    var targetDuck = shouldDuck ? DUCK_RATIO : 1.0;
    simulatedDuckFactor += (targetDuck - simulatedDuckFactor) * 0.65;

    var rawBgm = 0;
    if (activeTrack && !stageMuted) {
      var realBgmPeak = readAnalyserPeak(bgmAnalyser);
      var basePulse = activeTrack === 'applause' ? 0.85 : (0.58 + 0.14 * Math.sin(Date.now() * 0.004));
      rawBgm = Math.max(realBgmPeak, basePulse) * simulatedDuckFactor;
    }
    smoothedBgm += (rawBgm - smoothedBgm) * 0.45;

    var gainDb = shouldDuck ? -18 : 0;

    return {
      voiceLevel: Math.round(Math.min(1, smoothedVoice) * 100),
      bgmLevel: Math.round(Math.min(1, smoothedBgm) * 100),
      bgmGainDb: gainDb,
      isDucked: Boolean(shouldDuck && activeTrack),
      bgmTrack: activeTrack,
      autoDucking: autoDucking,
      simulatedSpeaking: simulatedSpeaking,
      realMicActive: realMicActive,
      realCamActive: realCamActive,
      stageMuted: stageMuted,
      camReady: Boolean(camStream)
    };
  }

  function emitMeters() {
    if (!meterListeners.length) return;
    var snap = getSnapshot();
    for (var i = 0; i < meterListeners.length; i++) {
      try {
        meterListeners[i](snap);
      } catch (e) {
        // Ignore subscriber error
      }
    }
  }

  function ensureMeterLoop() {
    if (meterTimer) return;
    meterTimer = setInterval(function () {
      if (!meterListeners.length) {
        clearInterval(meterTimer);
        meterTimer = null;
        return;
      }
      emitMeters();
    }, 65);
  }

  function subscribeMeters(cb) {
    if (typeof cb !== 'function') return function () {};
    meterListeners.push(cb);
    ensureMeterLoop();
    cb(getSnapshot());
    return function unsubscribe() {
      meterListeners = meterListeners.filter(function (fn) { return fn !== cb; });
    };
  }

  function cleanupMedia() {
    clearTimers();
    if (meterTimer) {
      clearInterval(meterTimer);
      meterTimer = null;
    }
    meterListeners = [];
    if (micSource) {
      try { micSource.disconnect(); } catch (e) {}
      micSource = null;
    }
    micAnalyser = null;
    if (micStream) {
      micStream.getTracks().forEach(function (t) { t.stop(); });
      micStream = null;
    }
    if (camStream) {
      camStream.getTracks().forEach(function (t) { t.stop(); });
      camStream = null;
    }
    realMicActive = false;
    realCamActive = false;
  }

  window.addEventListener('pagehide', cleanupMedia);

  App.AudioMedia = {
    playBgm: playBgm,
    stopBgm: stopBgm,
    setAutoDucking: setAutoDucking,
    setSimulatedSpeaking: setSimulatedSpeaking,
    toggleRealMic: toggleRealMic,
    toggleRealCam: toggleRealCam,
    getVideoStream: getVideoStream,
    setStageMuted: setStageMuted,
    subscribeMeters: subscribeMeters,
    getSnapshot: getSnapshot,
    cleanupMedia: cleanupMedia
  };
})(window.ZonlasApp = window.ZonlasApp || {});
