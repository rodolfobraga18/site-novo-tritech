/**
 * Procedural Web Audio Spatial Synthesizer inspired by Edolus.com's atmospheric audio HUD.
 * Calibrated for clear audibility on both laptop speakers and headphones, with:
 * - Instant futuristic activation chime on toggle
 * - Warm lush midrange space-ambient chord pad with slow LFO filter sweep
 * - Gentle generative crystalline studio chimes
 * - Audible resonant X-Ray scanner sweep when inspecting 3D product internals
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private xrayGain: GainNode | null = null;
  private xrayFilter: BiquadFilterNode | null = null;
  private chimeTimer: number | null = null;
  private enabled = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(): boolean {
    if (!this.ctx) {
      this.init();
    }
    if (!this.ctx || !this.masterGain || !this.sfxGain) return false;

    this.enabled = !this.enabled;
    const ctx = this.ctx;
    const masterGain = this.masterGain;
    const sfxGain = this.sfxGain;

    const applyState = () => {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(this.enabled ? 0.36 : 0.0, now, 0.18);

      sfxGain.gain.cancelScheduledValues(now);
      sfxGain.gain.setTargetAtTime(this.enabled ? 0.42 : 0.0, now, 0.03);

      if (this.enabled) {
        this.playActivationChime();
        this.startAmbientChimes();
      } else {
        this.stopAmbientChimes();
        if (this.xrayGain) {
          this.xrayGain.gain.setTargetAtTime(0, now, 0.08);
        }
      }
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(applyState).catch(() => {});
    } else {
      applyState();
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

    // Dynamics compressor prevents clipping while keeping audio warm and clearly audible
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.connect(ctx.destination);

    // Master gain for continuous ambient pad & X-Ray hum
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(compressor);
    this.masterGain = master;

    // Dedicated SFX bus so activation/hover chimes are crisp immediately
    const sfx = ctx.createGain();
    sfx.gain.value = 0;
    sfx.connect(compressor);
    this.sfxGain = sfx;

    // Warm audible futuristic ambient pad (A2 + E3 + A3 + B3 + E4 across audible midrange)
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 820;
    padFilter.Q.value = 1.4;
    padFilter.connect(master);

    const padVoices: { freq: number; type: OscillatorType; gain: number; detune: number }[] = [
      { freq: 110.0, type: 'triangle', gain: 0.24, detune: -4 }, // A2
      { freq: 164.81, type: 'sine', gain: 0.18, detune: 3 }, // E3
      { freq: 220.0, type: 'triangle', gain: 0.14, detune: -6 }, // A3
      { freq: 246.94, type: 'sine', gain: 0.1, detune: 5 }, // B3 (sus2 shimmer)
      { freq: 329.63, type: 'sine', gain: 0.09, detune: -3 }, // E4
    ];

    padVoices.forEach((v) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = v.type;
      osc.frequency.value = v.freq;
      osc.detune.value = v.detune;
      g.gain.value = v.gain;
      osc.connect(g);
      g.connect(padFilter);
      osc.start();
    });

    // Slow breathing LFO sweeping pad brightness smoothly
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 340;
    lfo.connect(lfoGain);
    lfoGain.connect(padFilter.frequency);
    lfo.start();

    // Futuristic X-Ray Scanner harmonic hum (clearly audible when inspecting 3D internals)
    const xrayFilter = ctx.createBiquadFilter();
    xrayFilter.type = 'bandpass';
    xrayFilter.frequency.value = 780;
    xrayFilter.Q.value = 4.2;

    const xrayGain = ctx.createGain();
    xrayGain.gain.value = 0;

    const xrayOsc1 = ctx.createOscillator();
    xrayOsc1.type = 'sawtooth';
    xrayOsc1.frequency.value = 220;
    xrayOsc1.connect(xrayFilter);
    xrayOsc1.start();

    const xrayOsc2 = ctx.createOscillator();
    xrayOsc2.type = 'triangle';
    xrayOsc2.frequency.value = 440;
    xrayOsc2.detune.value = 7;
    xrayOsc2.connect(xrayFilter);
    xrayOsc2.start();

    xrayFilter.connect(xrayGain);
    xrayGain.connect(master);

    this.xrayFilter = xrayFilter;
    this.xrayGain = xrayGain;
  }

  private playActivationChime() {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = [440, 659.25, 880]; // Clean futuristic A5 power triad sweep

    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.065;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  private startAmbientChimes() {
    this.stopAmbientChimes();
    const scale = [554.37, 659.25, 880.0, 987.77, 1108.73]; // C#5, E5, A5, B5, C#6
    this.chimeTimer = window.setInterval(() => {
      if (!this.enabled || !this.ctx || !this.masterGain || document.hidden) return;
      const now = this.ctx.currentTime;
      const freq = scale[Math.floor(Math.random() * scale.length)];

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.085, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.9);
    }, 3400);
  }

  private stopAmbientChimes() {
    if (this.chimeTimer !== null) {
      window.clearInterval(this.chimeTimer);
      this.chimeTimer = null;
    }
  }

  public setXRayResonance(intensity: number, normX = 0.5) {
    if (!this.enabled || !this.ctx || !this.xrayGain || !this.xrayFilter) return;
    const clamped = Math.max(0, Math.min(1, intensity));
    const now = this.ctx.currentTime;
    this.xrayGain.gain.setTargetAtTime(clamped * 0.22, now, 0.06);
    this.xrayFilter.frequency.setTargetAtTime(520 + normX * 860, now, 0.06);
  }

  public playHoverTick(freq = 680) {
    if (!this.enabled || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.28, now + 0.055);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }
}

export const soundEngine = new SoundEngine();
