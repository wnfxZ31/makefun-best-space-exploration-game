// Procedural WebAudio only: an engine hum you can hear the burn in, and short
// synthesized cues for scanning, salvage, charts, winning and running dry.

export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.humGain = null;
    this.humFilter = null;
    this.muted = false;
    this.ready = false;
  }

  /** Browsers only allow audio after a gesture; every call is safe before that. */
  unlock() {
    if (this.ready) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);

      // Engine hum: two detuned saws through a lowpass, gain driven by thrust.
      this.humFilter = this.ctx.createBiquadFilter();
      this.humFilter.type = 'lowpass';
      this.humFilter.frequency.value = 320;
      this.humGain = this.ctx.createGain();
      this.humGain.gain.value = 0;
      this.humFilter.connect(this.humGain);
      this.humGain.connect(this.master);
      for (const [freq, detune, level] of [[52, -7, 0.5], [78, 9, 0.32], [104, 4, 0.18]]) {
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        osc.detune.value = detune;
        const g = this.ctx.createGain();
        g.gain.value = level;
        osc.connect(g);
        g.connect(this.humFilter);
        osc.start();
      }
      this.ready = true;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch {
      this.ready = false;
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.linearRampToValueAtTime(muted ? 0 : 0.55, now + 0.12);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /** level 0..1 follows the engine; the pitch rises with it. */
  engine(level) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this.humGain.gain.setTargetAtTime(level * 0.13, now, 0.08);
    this.humFilter.frequency.setTargetAtTime(240 + level * 520, now, 0.1);
  }

  tone(freq, dur, opts = {}) {
    if (!this.ready) return;
    const { type = 'sine', gain = 0.2, slide = 0, delay = 0 } = opts;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  scanStart() {
    this.tone(420, 0.28, { type: 'triangle', gain: 0.12, slide: 380 });
  }

  scanPing() {
    this.tone(880, 0.5, { type: 'sine', gain: 0.1, slide: 120 });
    this.tone(1320, 0.4, { type: 'sine', gain: 0.05, delay: 0.08 });
  }

  pickup() {
    this.tone(523.25, 0.16, { type: 'triangle', gain: 0.14 });
    this.tone(783.99, 0.22, { type: 'triangle', gain: 0.12, delay: 0.07 });
  }

  chart() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, 0.35, { type: 'sine', gain: 0.13, delay: i * 0.09 });
    });
  }

  denied() {
    this.tone(150, 0.18, { type: 'square', gain: 0.07, slide: -40 });
  }

  win() {
    const seq = [392, 523.25, 659.25, 783.99, 1046.5, 1318.5];
    seq.forEach((f, i) => this.tone(f, 0.8, { type: 'triangle', gain: 0.12, delay: i * 0.14 }));
    this.tone(196, 1.8, { type: 'sine', gain: 0.1, delay: 0.2 });
  }

  lose() {
    [330, 277, 220, 165].forEach((f, i) => this.tone(f, 0.9, { type: 'sine', gain: 0.12, delay: i * 0.22 }));
  }
}
