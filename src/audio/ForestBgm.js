/**
 * Organic 4-track procedural Forest Ambient BGM.
 * Each track renders into an independent AudioBuffer with a DIFFERENT coprime loop length:
 *   1. Wind through forest leaves   (13.1s loop)
 *   2. Distant waterfall & stream   (19.7s loop)
 *   3. Subtle forest bird chirps    (23.3s loop)
 *   4. Soft forest canopy undertone (31.1s loop)
 * Because their loop lengths are coprime, the combined soundscape evolves continuously
 * without obvious repetition throughout the entire game.
 */
export class ForestBgm {
  constructor(audioCtx, masterGain) {
    this.ctx = audioCtx;
    this.masterGain = masterGain;
    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = 0.0;
    this.bgmGain.connect(this.masterGain);

    this.sources = [];
    this.started = false;
  }

  start() {
    if (this.started) return;
    this.started = true;

    const sr = this.ctx.sampleRate;
    const tracks = [
      { buffer: this._createWindTrack(sr, 13.1), gain: 0.22 },
      { buffer: this._createWaterfallTrack(sr, 19.7), gain: 0.16 },
      { buffer: this._createBirdTrack(sr, 23.3), gain: 0.18 },
      { buffer: this._createCanopyTrack(sr, 31.1), gain: 0.12 },
    ];

    for (const t of tracks) {
      const src = this.ctx.createBufferSource();
      src.buffer = t.buffer;
      src.loop = true;

      const g = this.ctx.createGain();
      g.gain.value = t.gain;

      src.connect(g);
      g.connect(this.bgmGain);
      src.start();
      this.sources.push(src);
    }

    // Gentle fade-in over 2.5 seconds
    const now = this.ctx.currentTime;
    this.bgmGain.gain.setValueAtTime(0.001, now);
    this.bgmGain.gain.linearRampToValueAtTime(0.85, now + 2.5);
  }

  // Smoothly crossfade the last 0.4s with the first 0.4s so every loop is click-free
  _seamlessLoop(data, sr) {
    const fadeLen = Math.min(Math.floor(sr * 0.4), Math.floor(data.length / 4));
    for (let i = 0; i < fadeLen; i++) {
      const t = i / fadeLen;
      const tailIdx = data.length - fadeLen + i;
      data[i] = data[i] * t + data[tailIdx] * (1 - t);
    }
  }

  /** Track 1 (13.1s): Wind gently blowing through forest leaves */
  _createWindTrack(sr, durationSec) {
    const len = Math.floor(sr * durationSec);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      // Soft pink-ish filter
      b0 = 0.996 * b0 + white * 0.045;
      b1 = 0.96 * b1 + white * 0.08;
      b2 = 0.85 * b2 + white * 0.04;
      const t = i / sr;
      // Organic gusts (2 slow overlapping swells)
      const gust =
        0.52 +
        0.3 * Math.sin((t / durationSec) * Math.PI * 2 * 2) +
        0.18 * Math.sin((t / durationSec) * Math.PI * 2 * 3 + 1.1);
      data[i] = (b0 + b1 * 0.45 + b2 * 0.15) * gust * 0.7;
    }
    this._seamlessLoop(data, sr);
    return buf;
  }

  /** Track 2 (19.7s): Distant waterfall & stream splashes */
  _createWaterfallTrack(sr, durationSec) {
    const len = Math.floor(sr * durationSec);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    let lp = 0;
    let hp = 0;
    let prev = 0;

    // Pre-schedule a few gentle water splashes
    const splashes = [2.4, 7.1, 11.8, 15.9, 18.2];

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const white = Math.random() * 2 - 1;
      // Bandpass water rush (300Hz..2200Hz feel)
      lp = lp + 0.14 * (white - lp);
      hp = 0.92 * (hp + lp - prev);
      prev = lp;

      let splashEnv = 0.55 + 0.15 * Math.sin((t / durationSec) * Math.PI * 2 * 3);
      for (const st of splashes) {
        const dt = t - st;
        if (dt > 0 && dt < 0.9) {
          splashEnv += 0.45 * Math.sin((dt / 0.9) * Math.PI) * Math.exp(-dt * 2.2);
        }
      }
      data[i] = hp * splashEnv * 0.85;
    }
    this._seamlessLoop(data, sr);
    return buf;
  }

  /** Track 3 (23.3s): Subtle occasional forest bird chirps */
  _createBirdTrack(sr, durationSec) {
    const len = Math.floor(sr * durationSec);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    const calls = [
      { time: 2.1, fStart: 2700, fEnd: 3450, dur: 0.14, repeats: 2, gap: 0.19 },
      { time: 8.6, fStart: 3200, fEnd: 2450, dur: 0.18, repeats: 1, gap: 0.2 },
      { time: 14.3, fStart: 2500, fEnd: 3100, dur: 0.12, repeats: 3, gap: 0.16 },
      { time: 19.8, fStart: 2900, fEnd: 3650, dur: 0.15, repeats: 2, gap: 0.22 },
    ];

    for (const call of calls) {
      for (let r = 0; r < call.repeats; r++) {
        const startSample = Math.floor((call.time + r * call.gap) * sr);
        const noteLen = Math.floor(call.dur * sr);
        let phase = 0;
        for (let j = 0; j < noteLen; j++) {
          const idx = startSample + j;
          if (idx >= len) break;
          const u = j / noteLen;
          // Smooth bell envelope
          const env = Math.sin(u * Math.PI) * Math.pow(1 - u, 0.35);
          const freq = call.fStart + (call.fEnd - call.fStart) * Math.sin(u * Math.PI * 0.75);
          phase += (2 * Math.PI * freq) / sr;
          data[idx] += Math.sin(phase) * env * 0.24;
        }
      }
    }
    this._seamlessLoop(data, sr);
    return buf;
  }

  /** Track 4 (31.1s): Soft forest canopy warm harmonic undertone */
  _createCanopyTrack(sr, durationSec) {
    const len = Math.floor(sr * durationSec);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    // Gentle pentatonic forest drone (D3, A3, E4) very softly breathing
    const freqs = [146.83, 220.0, 329.63];
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      let sample = 0;
      freqs.forEach((f, idx) => {
        const swell = 0.5 + 0.5 * Math.sin((t / durationSec) * Math.PI * 2 * (idx + 1) + idx * 1.4);
        sample += Math.sin(2 * Math.PI * f * t) * swell * (idx === 0 ? 0.45 : 0.25);
      });
      data[i] = sample * 0.22;
    }
    this._seamlessLoop(data, sr);
    return buf;
  }
}
