/**
 * Procedural Web Audio Synthesizer inspired by Edolus.com's atmospheric audio HUD.
 * Zero external MP3 dependencies — pure warm harmonic synthesis + X-ray scanner modulation.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private xrayGain: GainNode | null = null;
  private xrayFilter: BiquadFilterNode | null = null;
  private enabled = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(): boolean {
    if (!this.ctx) {
      this.init();
    }
    if (!this.ctx || !this.masterGain) return false;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    this.enabled = !this.enabled;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.enabled ? 0.14 : 0.0, now, 0.35);

    if (this.enabled) {
      this.playHoverTick(740);
    }

    return this.enabled;
  }

  private init() {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Warm deep obsidian ambient chord (A1 + E2 + B2 subtle pad)
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 240;
    padFilter.Q.value = 1.2;
    padFilter.connect(master);

    const freqs = [55, 82.41, 110, 164.81];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      osc.detune.value = (i - 1.5) * 4;
      oscGain.gain.value = i === 0 ? 0.35 : 0.12;
      osc.connect(oscGain);
      oscGain.connect(padFilter);
      osc.start();
    });

    // Slow breathing LFO on pad filter cutoff
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.11;
    lfoGain.gain.value = 85;
    lfo.connect(lfoGain);
    lfoGain.connect(padFilter.frequency);
    lfo.start();

    // Subtle futuristic X-ray scanner shimmer when inspecting internals
    const xrayFilter = ctx.createBiquadFilter();
    xrayFilter.type = 'bandpass';
    xrayFilter.frequency.value = 520;
    xrayFilter.Q.value = 5.0;

    const xrayGain = ctx.createGain();
    xrayGain.gain.value = 0;

    const xrayOsc = ctx.createOscillator();
    xrayOsc.type = 'sawtooth';
    xrayOsc.frequency.value = 110;
    xrayOsc.connect(xrayFilter);
    xrayFilter.connect(xrayGain);
    xrayGain.connect(master);
    xrayOsc.start();

    this.xrayFilter = xrayFilter;
    this.xrayGain = xrayGain;
  }

  public setXRayResonance(intensity: number, normX = 0.5) {
    if (!this.enabled || !this.ctx || !this.xrayGain || !this.xrayFilter) return;
    const clamped = Math.max(0, Math.min(1, intensity));
    const now = this.ctx.currentTime;
    this.xrayGain.gain.setTargetAtTime(clamped * 0.055, now, 0.08);
    this.xrayFilter.frequency.setTargetAtTime(380 + normX * 420, now, 0.08);
  }

  public playHoverTick(freq = 620) {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + 0.045);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }
}

export const soundEngine = new SoundEngine();
