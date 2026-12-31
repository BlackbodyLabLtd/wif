/**
 * Organic 4-track procedural Forest Ambient BGM.
 * Each track renders into an independent AudioBuffer with a DIFFERENT coprime loop length:
 *   1. Gentle wind through forest leaves (13.1s loop) — lowered to 20% volume
 *   2. Waterfall & lively water splashing (19.7s loop) — continuous cascade + splashes/droplets
 *   3. Subtle forest bird chirps         (23.3s loop)
 *   4. Soft forest canopy undertone      (31.1s loop)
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
      { buffer: this._createWindTrack(sr, 13.1), gain: 0.044 }, // Wind lowered to 20%
      { buffer: this._createWaterfallSplashTrack(sr, 19.7), gain: 0.24 }, // Waterfall + water splashing
      { buffer: this._createBirdTrack(sr, 23.3), gain: 0.18 },
      { buffer: this._createCanopyTrack(sr, 31.1), gain: 0.11 },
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

    // Gentle fade-in over 2.2 seconds
    const now = this.ctx.currentTime;
    this.bgmGain.gain.setValueAtTime(0.001, now);
    this.bgmGain.gain.linearRampToValueAtTime(0.85, now + 2.2);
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

  /** Track 1 (13.1s): Soft wind blowing through forest leaves */
  _createWindTrack(sr, durationSec) {
    const len = Math.floor(sr * durationSec);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.996 * b0 + white * 0.045;
      b1 = 0.96 * b1 + white * 0.08;
      b2 = 0.85 * b2 + white * 0.04;
      const t = i / sr;
      const gust =
        0.52 +
        0.3 * Math.sin((t / durationSec) * Math.PI * 2 * 2) +
        0.18 * Math.sin((t / durationSec) * Math.PI * 2 * 3 + 1.1);
      data[i] = (b0 + b1 * 0.45 + b2 * 0.15) * gust * 0.7;
    }
    this._seamlessLoop(data, sr);
    return buf;
  }

  /** Track 2 (19.7s): Waterfall cascade with rich water splashing & droplet bursts */
  _createWaterfallSplashTrack(sr, durationSec) {
    const len = Math.floor(sr * durationSec);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);

    // Layer A: continuous waterfall rush (warm mid-low rumble + sparkling upper foam)
    let low = 0;
    let mid = 0;
    let prevMid = 0;
    let hi = 0;

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const w1 = Math.random() * 2 - 1;
      const w2 = Math.random() * 2 - 1;

      low = low + 0.035 * (w1 - low);
      mid = mid + 0.18 * (w2 - mid);
      const bandMid = mid - prevMid;
      prevMid = mid;
      hi = hi + 0.42 * (w1 - hi);

      const flowMod =
        0.72 +
        0.16 * Math.sin((t / durationSec) * Math.PI * 2 * 2) +
        0.12 * Math.sin((t / durationSec) * Math.PI * 2 * 5 + 0.7);

      data[i] = (low * 0.45 + bandMid * 1.1 + (w2 - hi) * 0.12) * flowMod;
    }

    // Layer B: organic water splash bursts & bubbling droplets
    const splashes = [
      { t: 1.1, dur: 0.65, amp: 0.32 },
      { t: 3.4, dur: 0.45, amp: 0.24 },
      { t: 5.8, dur: 0.8, amp: 0.38 },
      { t: 8.5, dur: 0.55, amp: 0.28 },
      { t: 11.2, dur: 0.75, amp: 0.35 },
      { t: 14.0, dur: 0.5, amp: 0.26 },
      { t: 16.4, dur: 0.85, amp: 0.36 },
      { t: 18.5, dur: 0.45, amp: 0.22 },
    ];

    for (const sp of splashes) {
      const startIdx = Math.floor(sp.t * sr);
      const spLen = Math.floor(sp.dur * sr);
      let spLp = 0;
      let spPrev = 0;
      for (let j = 0; j < spLen; j++) {
        const idx = startIdx + j;
        if (idx >= len) break;
        const u = j / spLen;
        const env = Math.pow(Math.sin(u * Math.PI), 1.4) * Math.exp(-u * 1.8);
        const w = Math.random() * 2 - 1;
        spLp = spLp + 0.28 * (w - spLp);
        const splashBand = spLp - spPrev;
        spPrev = spLp;
        data[idx] += splashBand * env * sp.amp * 2.2;
      }

      // Add 2–3 tiny bubbly water droplet plops right after each splash
      for (let d = 0; d < 3; d++) {
        const dropStart = startIdx + Math.floor((0.12 + d * 0.14 + Math.random() * 0.08) * sr);
        const dropLen = Math.floor(0.055 * sr);
        const f0 = 650 + Math.random() * 650;
        let phase = 0;
        for (let k = 0; k < dropLen; k++) {
          const idx = dropStart + k;
          if (idx >= len) break;
          const u = k / dropLen;
          const freq = f0 * (1 + u * 0.75); // Rising pitch = classic water droplet plop
          phase += (2 * Math.PI * freq) / sr;
          const env = Math.sin(u * Math.PI) * Math.exp(-u * 3.0);
          data[idx] += Math.sin(phase) * env * 0.09;
        }
      }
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
