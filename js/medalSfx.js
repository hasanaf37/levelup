// ============================================================================
// LevelUP - Procedural Web Audio API SFX (Suara Hewan Medali 3D + System Chime)
// 100% offline (0 file audio eksternal), aman di Android WebView & browser.
// Suara hewan HANYA berbunyi ketika medali sudah diputar genap 360° (2π rad).
// ============================================================================

let audioCtx = null;
let masterGain = null;
let masterComp = null;
let noiseBuffer = null;
let distortionCurve = null;

function ensureAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;

  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
      masterComp = audioCtx.createDynamicsCompressor();
      masterComp.threshold.value = -14;
      masterComp.knee.value = 18;
      masterComp.ratio.value = 6;
      masterComp.attack.value = 0.004;
      masterComp.release.value = 0.16;

      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.65;

      masterComp.connect(masterGain);
      masterGain.connect(audioCtx.destination);
    } catch {
      return null;
    }
  }
  return audioCtx;
}

function getNoiseBuffer(ctx) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const len = Math.floor(ctx.sampleRate * 1.4);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) {
    ch[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return buf;
}

function getDistortionCurve(amount = 48) {
  if (distortionCurve) return distortionCurve;
  const samples = 256;
  const curve = new Float32Array(samples);
  const k = amount;
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  distortionCurve = curve;
  return curve;
}

/** Membuka/resume AudioContext saat interaksi sentuh pertama pengguna */
export function unlockMedalAudio() {
  try {
    const ctx = ensureAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  } catch {
    // Abaikan jika browser memblokir autoplay audio
  }
}

/**
 * Helper vokal hewan: oscillator termodulasi (vibrato/rasp) -> optional waveshaper -> formant bandpass
 */
function playVocalFormant(ctx, {
  type = 'sawtooth',
  startTime = ctx.currentTime,
  duration = 0.5,
  pitchPoints = [[0, 220], [1, 160]],
  modFreq = 0,
  modDepth = 0,
  formants = [600],
  q = 3.0,
  gain = 0.25,
  distort = false,
}) {
  const osc = ctx.createOscillator();
  osc.type = type;

  // Pitch contour
  osc.frequency.setValueAtTime(Math.max(20, pitchPoints[0][1]), startTime);
  for (let i = 1; i < pitchPoints.length; i += 1) {
    const [ratio, freq] = pitchPoints[i];
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, freq),
      startTime + duration * Math.max(0.01, ratio)
    );
  }

  let lfo = null;
  if (modFreq > 0 && modDepth > 0) {
    lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = modFreq;
    lfoGain.gain.value = modDepth;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
  }

  let sourceNode = osc;
  if (distort) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = getDistortionCurve(52);
    osc.connect(shaper);
    sourceNode = shaper;
  }

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gain, startTime + Math.min(0.045, duration * 0.16));
  env.gain.setValueAtTime(gain * 0.9, startTime + duration * 0.55);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  formants.forEach((fFreq, idx) => {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(fFreq, startTime);
    bp.Q.value = q;
    const fGain = ctx.createGain();
    fGain.gain.value = idx === 0 ? 1.0 : 0.58;
    sourceNode.connect(bp);
    bp.connect(fGain);
    fGain.connect(env);
  });

  env.connect(masterComp);
  osc.start(startTime);
  if (lfo) lfo.start(startTime);
  osc.stop(startTime + duration + 0.05);
  if (lfo) lfo.stop(startTime + duration + 0.05);
}

function playBreathNoise(ctx, {
  filterType = 'bandpass',
  freqStart = 1200,
  freqEnd = freqStart,
  q = 2.0,
  startTime = ctx.currentTime,
  duration = 0.25,
  gain = 0.15,
}) {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
  if (freqEnd !== freqStart) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
  }

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gain, startTime + Math.min(0.03, duration * 0.18));
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  src.connect(filter);
  filter.connect(env);
  env.connect(masterComp);
  src.start(startTime, Math.random() * 0.35, duration + 0.05);
}

function playTone(ctx, {
  type = 'sine',
  freqStart = 440,
  freqEnd = freqStart,
  startTime = ctx.currentTime,
  duration = 0.2,
  gain = 0.18,
  distort = false,
}) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
  }
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gain, startTime + Math.min(0.02, duration * 0.2));
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  if (distort) {
    const shaper = ctx.createWaveShaper();
    shaper.curve = getDistortionCurve(55);
    osc.connect(shaper);
    shaper.connect(env);
  } else {
    osc.connect(env);
  }
  env.connect(masterComp);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.04);
}

function synthesizeBeastSound(ctx, rankCode) {
  const r = String(rankCode || 'F').toUpperCase();
  const t = ctx.currentTime;

  if (r === '?') {
    // Unknown: dengung misteri gelap pelan
    playTone(ctx, { type: 'triangle', freqStart: 165, freqEnd: 112, startTime: t, duration: 0.38, gain: 0.2 });
    playBreathNoise(ctx, { filterType: 'lowpass', freqStart: 380, freqEnd: 140, q: 1.4, startTime: t, duration: 0.36, gain: 0.11 });
    return;
  }

  if (r === 'F') {
    // Anak Macan (Tiger Cub): geraman/dengus muda bernada lebih tinggi & lincah
    playVocalFormant(ctx, {
      type: 'sawtooth',
      startTime: t,
      duration: 0.34,
      pitchPoints: [[0, 270], [0.35, 355], [1, 185]],
      modFreq: 28,
      modDepth: 16,
      formants: [820, 1750],
      q: 3.2,
      gain: 0.24,
      distort: false,
    });
    playBreathNoise(ctx, {
      filterType: 'bandpass',
      freqStart: 1950,
      freqEnd: 980,
      q: 2.2,
      startTime: t,
      duration: 0.24,
      gain: 0.14,
    });
    return;
  }

  if (r === 'E') {
    // Serigala Hutan (Forest Wolf): lolongan liar "Awoooo"
    playVocalFormant(ctx, {
      type: 'sawtooth',
      startTime: t,
      duration: 0.92,
      pitchPoints: [[0, 215], [0.22, 520], [0.68, 455], [1, 290]],
      modFreq: 5.5,
      modDepth: 11,
      formants: [780, 1450],
      q: 4.5,
      gain: 0.3,
      distort: false,
    });
    playBreathNoise(ctx, {
      filterType: 'bandpass',
      freqStart: 1100,
      freqEnd: 650,
      q: 2.8,
      startTime: t + 0.04,
      duration: 0.78,
      gain: 0.09,
    });
    return;
  }

  if (r === 'D') {
    // Beruang Buas (Grizzly Bear): auman berat & serak
    playTone(ctx, { type: 'sine', freqStart: 96, freqEnd: 54, startTime: t, duration: 0.68, gain: 0.32 });
    playVocalFormant(ctx, {
      type: 'sawtooth',
      startTime: t,
      duration: 0.72,
      pitchPoints: [[0, 92], [0.3, 138], [0.7, 108], [1, 68]],
      modFreq: 26,
      modDepth: 22,
      formants: [360, 780],
      q: 2.4,
      gain: 0.34,
      distort: true,
    });
    playBreathNoise(ctx, {
      filterType: 'bandpass',
      freqStart: 620,
      freqEnd: 310,
      q: 1.5,
      startTime: t + 0.02,
      duration: 0.64,
      gain: 0.22,
    });
    return;
  }

  if (r === 'C') {
    // Macan Kumbang (Black Panther): desisan tajam + geraman predator dingin
    playBreathNoise(ctx, {
      filterType: 'bandpass',
      freqStart: 3100,
      freqEnd: 1250,
      q: 3.6,
      startTime: t,
      duration: 0.36,
      gain: 0.28,
    });
    playVocalFormant(ctx, {
      type: 'sawtooth',
      startTime: t + 0.04,
      duration: 0.56,
      pitchPoints: [[0, 185], [0.28, 298], [0.72, 210], [1, 110]],
      modFreq: 34,
      modDepth: 24,
      formants: [680, 1620],
      q: 3.0,
      gain: 0.3,
      distort: true,
    });
    return;
  }

  if (r === 'B') {
    // Harimau Loreng (Apex Tiger): auman harimau dewasa menggelegar + trill vokal
    playTone(ctx, { type: 'sine', freqStart: 88, freqEnd: 46, startTime: t, duration: 0.78, gain: 0.36 });
    playVocalFormant(ctx, {
      type: 'sawtooth',
      startTime: t,
      duration: 0.82,
      pitchPoints: [[0, 112], [0.25, 192], [0.65, 145], [1, 78]],
      modFreq: 32,
      modDepth: 28,
      formants: [500, 1200],
      q: 2.3,
      gain: 0.38,
      distort: true,
    });
    playBreathNoise(ctx, {
      filterType: 'bandpass',
      freqStart: 960,
      freqEnd: 420,
      q: 1.6,
      startTime: t,
      duration: 0.7,
      gain: 0.26,
    });
    return;
  }

  if (r === 'A') {
    // Singa Panglima (War Lion Emperor): auman utama panjang + 2 dengusan "huh-huh"
    playTone(ctx, { type: 'sine', freqStart: 96, freqEnd: 44, startTime: t, duration: 0.72, gain: 0.36 });
    playVocalFormant(ctx, {
      type: 'sawtooth',
      startTime: t,
      duration: 0.76,
      pitchPoints: [[0, 128], [0.28, 208], [0.7, 152], [1, 88]],
      modFreq: 25,
      modDepth: 20,
      formants: [440, 1050],
      q: 2.1,
      gain: 0.4,
      distort: true,
    });
    playBreathNoise(ctx, {
      filterType: 'bandpass',
      freqStart: 840,
      freqEnd: 380,
      q: 1.4,
      startTime: t,
      duration: 0.65,
      gain: 0.24,
    });
    // 2 dengusan khas singa (huh-huh)
    [0.78, 0.99].forEach((offset, idx) => {
      playVocalFormant(ctx, {
        type: 'sawtooth',
        startTime: t + offset,
        duration: 0.16,
        pitchPoints: [[0, 118 - idx * 8], [1, 74]],
        modFreq: 20,
        modDepth: 12,
        formants: [380, 860],
        q: 2.0,
        gain: 0.28,
        distort: true,
      });
      playBreathNoise(ctx, {
        filterType: 'lowpass',
        freqStart: 680,
        freqEnd: 260,
        q: 1.3,
        startTime: t + offset,
        duration: 0.15,
        gain: 0.2,
      });
    });
    return;
  }

  // Rank S (Legenda — Naga Purba): raungan naga leviathan + jeritan metalik + sambaran petir
  playTone(ctx, { type: 'sine', freqStart: 64, freqEnd: 28, startTime: t, duration: 1.05, gain: 0.42 });
  playVocalFormant(ctx, {
    type: 'sawtooth',
    startTime: t,
    duration: 1.02,
    pitchPoints: [[0, 66], [0.24, 142], [0.68, 92], [1, 36]],
    modFreq: 22,
    modDepth: 26,
    formants: [310, 720, 1480],
    q: 2.0,
    gain: 0.42,
    distort: true,
  });
  // Jeritan metalik naga di layer atas
  playVocalFormant(ctx, {
    type: 'sawtooth',
    startTime: t + 0.05,
    duration: 0.72,
    pitchPoints: [[0, 590], [0.4, 460], [1, 270]],
    modFreq: 18,
    modDepth: 24,
    formants: [1600, 2600],
    q: 3.5,
    gain: 0.2,
    distort: true,
  });
  // 3 sambaran petir listrik
  [0.02, 0.22, 0.46].forEach((offset, idx) => {
    playBreathNoise(ctx, {
      filterType: 'highpass',
      freqStart: 2200 + idx * 450,
      freqEnd: 950,
      q: 1.7,
      startTime: t + offset,
      duration: 0.14,
      gain: 0.3 - idx * 0.04,
    });
    playTone(ctx, {
      type: 'sawtooth',
      freqStart: 2900 + idx * 300,
      freqEnd: 520,
      startTime: t + offset,
      duration: 0.11,
      gain: 0.1,
    });
  });
}

/** Memutar suara hewan sesuai medali — HANYA dipanggil saat putaran genap 360° */
export function playMedalBeast360Sfx(rankCode = 'F') {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    synthesizeBeastSound(ctx, rankCode);
  } catch {
    // Abaikan error audio agar interaksi 3D tidak pernah terganggu
  }
}

/** Chime holografik biru khas sistem Solo Leveling saat Selamat Datang */
export function playSystemWelcomeSfx() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const t = ctx.currentTime;
    // Soft futuristic chime chord (A4 -> E5 -> A5)
    playTone(ctx, { type: 'sine', freqStart: 440, freqEnd: 440, startTime: t, duration: 0.48, gain: 0.16 });
    playTone(ctx, { type: 'triangle', freqStart: 659.25, freqEnd: 659.25, startTime: t + 0.09, duration: 0.56, gain: 0.14 });
    playTone(ctx, { type: 'sine', freqStart: 880, freqEnd: 880, startTime: t + 0.19, duration: 0.72, gain: 0.13 });
    playBreathNoise(ctx, {
      filterType: 'bandpass',
      freqStart: 900,
      freqEnd: 2600,
      q: 3.0,
      startTime: t,
      duration: 0.42,
      gain: 0.07,
    });
  } catch {
    // Abaikan error audio
  }
}

/** Peringatan crimson double-pulse khas sistem Solo Leveling saat Validasi Gagal / Access Denied */
export function playSystemDeniedSfx() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const t = ctx.currentTime;
    // Pulse 1
    playTone(ctx, { type: 'sawtooth', freqStart: 210, freqEnd: 155, startTime: t, duration: 0.13, gain: 0.15 });
    playTone(ctx, { type: 'sine', freqStart: 95, freqEnd: 95, startTime: t, duration: 0.14, gain: 0.16 });
    // Pulse 2
    playTone(ctx, { type: 'sawtooth', freqStart: 165, freqEnd: 110, startTime: t + 0.15, duration: 0.22, gain: 0.17 });
    playTone(ctx, { type: 'sine', freqStart: 75, freqEnd: 75, startTime: t + 0.15, duration: 0.24, gain: 0.18 });
  } catch {
    // Abaikan error audio
  }
}

/** Alias kompatibilitas (tetap mengarah ke suara hewan 360°) */
export function playMedalSpinSfx(rankCode = 'F') {
  playMedalBeast360Sfx(rankCode);
}
export function playMedalSelectSfx() {
  // Dinonaktifkan agar suara medali HANYA berbunyi ketika diputar 360°
}
