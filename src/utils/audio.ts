/**
 * Physical foley synthesizer for an oil-damped antique brass mechanical compass & Leica-style
 * vernier dial using Web Audio API:
 * - Zero electronic "beep/pew" sweeps: every sound is sculpted from short physical impulses,
 *   low-end damped housing thuds (< 16ms so perceived as weight, not musical pitch), and
 *   velvety filtered lubrication friction tails.
 * - Mobile Safari ready: sets navigator.audioSession.type = "playback" (iOS 17+) and unlocks
 *   AudioContext synchronously on the first touch/pointer/click gesture with a 1-sample buffer.
 */
export class MechanicalAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private impulseBuffer: AudioBuffer | null = null;
  private unlocked = false;
  private lastMicroTime = 0;
  private lastDetentTime = 0;
  public enabled = true;

  public bindGlobalUnlock(): void {
    const onGesture = (): void => {
      this.unlock();
      if (this.unlocked) {
        window.removeEventListener("touchstart", onGesture, true);
        window.removeEventListener("touchend", onGesture, true);
        window.removeEventListener("pointerdown", onGesture, true);
        window.removeEventListener("click", onGesture, true);
        window.removeEventListener("keydown", onGesture, true);
      }
    };
    window.addEventListener("touchstart", onGesture, { capture: true, passive: true });
    window.addEventListener("touchend", onGesture, { capture: true, passive: true });
    window.addEventListener("pointerdown", onGesture, { capture: true, passive: true });
    window.addEventListener("click", onGesture, { capture: true, passive: true });
    window.addEventListener("keydown", onGesture, { capture: true, passive: true });
  }

  private configureAudioSession(): void {
    try {
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession && nav.audioSession.type !== "playback") {
        nav.audioSession.type = "playback";
      }
    } catch {
      // Ignore if AudioSession API is unavailable
    }
  }

  private ensureContext(): AudioContext | null {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (!this.noiseBuffer && this.ctx) {
        this.prepareBuffers(this.ctx);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /**
   * Pre-renders deterministic pink-weighted velvet noise & crisp mechanical pawl impulse buffers
   * once per session so rapid rotation ticks have zero GC churn and consistent acoustic texture.
   */
  private prepareBuffers(ctx: AudioContext): void {
    const sr = ctx.sampleRate;

    // 1. 450ms soft pink-tilted noise for oiled mechanical friction & scroll paper unfurl
    const noiseLen = Math.floor(sr * 0.45);
    const nBuf = ctx.createBuffer(1, noiseLen, sr);
    const nData = nBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < noiseLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      nData[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }
    this.noiseBuffer = nBuf;

    // 2. 6ms crisp asymmetric physical impact transient (like a steel pawl seating in brass notch)
    const impLen = Math.max(8, Math.floor(sr * 0.006));
    const iBuf = ctx.createBuffer(1, impLen, sr);
    const iData = iBuf.getChannelData(0);
    for (let i = 0; i < impLen; i++) {
      const t = i / impLen;
      const env = Math.pow(1 - t, 3.2);
      // Fast physical click without harmonic ringing
      const snap = i < 4 ? (1 - i * 0.22) : (Math.random() * 2 - 1) * 0.65;
      iData[i] = snap * env;
    }
    this.impulseBuffer = iBuf;
  }

  public unlock(): void {
    this.configureAudioSession();
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
      if (ctx.state === "running") {
        this.unlocked = true;
      }
    } catch {
      // Ignore unlock errors
    }
  }

  private run(fn: (ctx: AudioContext) => void): void {
    if (!this.enabled) return;
    this.configureAudioSession();
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer || !this.impulseBuffer) return;

    if (ctx.state === "suspended") {
      ctx.resume().then(() => fn(ctx)).catch(() => {});
    } else {
      fn(ctx);
    }
  }

  /**
   * Low-level physical damped mechanical impulse builder:
   * - Pawl click (filtered 6ms impulse)
   * - Damped brass housing weight (ultra-short sub-15ms low-mid thud, zero musical tone)
   * - Oiled grease friction whisper (velvet bandpass noise tail)
   */
  private playDampedMechanism(
    ctx: AudioContext,
    offsetSec: number,
    cfg: {
      clickFreq: number;
      clickQ: number;
      clickGain: number;
      thudStartHz: number;
      thudEndHz: number;
      thudDur: number;
      thudGain: number;
      oilFreq: number;
      oilDur: number;
      oilGain: number;
    }
  ): void {
    const t0 = ctx.currentTime + offsetSec;

    // 1. Pawl / brass notch transient impulse
    const imp = ctx.createBufferSource();
    imp.buffer = this.impulseBuffer;
    const impFilter = ctx.createBiquadFilter();
    impFilter.type = "bandpass";
    impFilter.frequency.setValueAtTime(cfg.clickFreq, t0);
    impFilter.Q.setValueAtTime(cfg.clickQ, t0);

    const impGain = ctx.createGain();
    impGain.gain.setValueAtTime(cfg.clickGain, t0);
    impGain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.007);

    imp.connect(impFilter);
    impFilter.connect(impGain);
    impGain.connect(ctx.destination);
    imp.start(t0);

    // 2. Heavy oil-damped brass/chassis thud (strictly short so ear hears physical mass, not a beep)
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = "sine";
    bodyOsc.frequency.setValueAtTime(cfg.thudStartHz, t0);
    bodyOsc.frequency.exponentialRampToValueAtTime(cfg.thudEndHz, t0 + cfg.thudDur);

    const bodyLp = ctx.createBiquadFilter();
    bodyLp.type = "lowpass";
    bodyLp.frequency.setValueAtTime(cfg.thudStartHz * 1.9, t0);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.001, t0);
    bodyGain.gain.linearRampToValueAtTime(cfg.thudGain, t0 + 0.0015);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, t0 + cfg.thudDur);

    bodyOsc.connect(bodyLp);
    bodyLp.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    bodyOsc.start(t0);
    bodyOsc.stop(t0 + cfg.thudDur + 0.004);

    // 3. Subtle oiled damping whisper tail (the tactile "阻尼感")
    if (cfg.oilGain > 0 && this.noiseBuffer) {
      const oil = ctx.createBufferSource();
      oil.buffer = this.noiseBuffer;
      const startPos = Math.random() * 0.12;
      const oilFilter = ctx.createBiquadFilter();
      oilFilter.type = "bandpass";
      oilFilter.frequency.setValueAtTime(cfg.oilFreq, t0);
      oilFilter.Q.setValueAtTime(1.1, t0);

      const oilGain = ctx.createGain();
      oilGain.gain.setValueAtTime(0.001, t0);
      oilGain.gain.linearRampToValueAtTime(cfg.oilGain, t0 + 0.003);
      oilGain.gain.exponentialRampToValueAtTime(0.0006, t0 + cfg.oilDur);

      oil.connect(oilFilter);
      oilFilter.connect(oilGain);
      oilGain.connect(ctx.destination);
      oil.start(t0, startPos, cfg.oilDur + 0.008);
    }
  }

  private vibrate(ms: number): void {
    try {
      const hasActivated = !navigator.userActivation || navigator.userActivation.hasBeenActive;
      if (hasActivated && navigator.vibrate) {
        navigator.vibrate(ms);
      }
    } catch {
      // Ignore vibration errors
    }
  }

  /**
   * Subtle velvety oiled gear-tooth micro-tick as the brass compass rotates across fine 5° increments.
   */
  public compassMicroTick(): void {
    const now = performance.now();
    if (now - this.lastMicroTime < 26) return;
    this.lastMicroTime = now;

    this.run((ctx) => {
      this.playDampedMechanism(ctx, 0, {
        clickFreq: 1950 + Math.random() * 180,
        clickQ: 1.6,
        clickGain: 0.18,
        thudStartHz: 240,
        thudEndHz: 115,
        thudDur: 0.011,
        thudGain: 0.16,
        oilFreq: 920,
        oilDur: 0.022,
        oilGain: 0.085
      });
    });
  }

  /**
   * Weighted oil-damped brass ball-bearing detent when crossing each of the 24 Mountains (15°),
   * with slightly deeper brass resonance on the 8 primary Bagua palace centers (45°).
   */
  public compassDetent(isMajorGua = false): void {
    const now = performance.now();
    if (now - this.lastDetentTime < 35) return;
    this.lastDetentTime = now;

    this.run((ctx) => {
      this.playDampedMechanism(ctx, 0, {
        clickFreq: isMajorGua ? 2150 : 2550,
        clickQ: 2.0,
        clickGain: isMajorGua ? 0.56 : 0.44,
        thudStartHz: isMajorGua ? 210 : 255,
        thudEndHz: isMajorGua ? 88 : 115,
        thudDur: isMajorGua ? 0.019 : 0.014,
        thudGain: isMajorGua ? 0.46 : 0.34,
        oilFreq: isMajorGua ? 850 : 1050,
        oilDur: isMajorGua ? 0.03 : 0.024,
        oilGain: isMajorGua ? 0.13 : 0.1
      });
      this.vibrate(isMajorGua ? 12 : 7);
    });
  }

  /**
   * Fine ruler hair-tick while scrubbing across the horizontal vernier dial or tilt sliders.
   */
  public vernierMicroTick(): void {
    const now = performance.now();
    if (now - this.lastMicroTime < 28) return;
    this.lastMicroTime = now;

    this.run((ctx) => {
      this.playDampedMechanism(ctx, 0, {
        clickFreq: 2700 + Math.random() * 140,
        clickQ: 2.1,
        clickGain: 0.17,
        thudStartHz: 290,
        thudEndHz: 145,
        thudDur: 0.009,
        thudGain: 0.14,
        oilFreq: 1180,
        oilDur: 0.016,
        oilGain: 0.065
      });
    });
  }

  /**
   * Leica aperture-ring / precision vernier damped detent when snapping onto a theme slot.
   */
  public vernierDetent(): void {
    const now = performance.now();
    if (now - this.lastDetentTime < 30) return;
    this.lastDetentTime = now;

    this.run((ctx) => {
      this.playDampedMechanism(ctx, 0, {
        clickFreq: 2950,
        clickQ: 2.3,
        clickGain: 0.45,
        thudStartHz: 280,
        thudEndHz: 120,
        thudDur: 0.013,
        thudGain: 0.36,
        oilFreq: 1120,
        oilDur: 0.022,
        oilGain: 0.095
      });
      this.vibrate(8);
    });
  }

  /**
   * Two-stage weighted brass clasp lock sound for 「定盘取签」.
   */
  public lockClick(): void {
    this.run((ctx) => {
      // Stage 1: Crisp mechanical release click
      this.playDampedMechanism(ctx, 0, {
        clickFreq: 2800,
        clickQ: 2.2,
        clickGain: 0.42,
        thudStartHz: 300,
        thudEndHz: 140,
        thudDur: 0.01,
        thudGain: 0.25,
        oilFreq: 1200,
        oilDur: 0.015,
        oilGain: 0.06
      });
      // Stage 2 (24ms later): Solid weighted brass latch seating home
      this.playDampedMechanism(ctx, 0.024, {
        clickFreq: 1850,
        clickQ: 1.9,
        clickGain: 0.52,
        thudStartHz: 190,
        thudEndHz: 76,
        thudDur: 0.024,
        thudGain: 0.5,
        oilFreq: 780,
        oilDur: 0.032,
        oilGain: 0.12
      });
      this.vibrate(16);
    });
  }

  /**
   * General tactile click helper for secondary controls.
   */
  public tick(strong = false): void {
    if (strong) {
      this.lockClick();
    } else {
      this.vernierDetent();
    }
  }

  /**
   * Warm dual-band cotton-paper slip unfurl (soft body + delicate paper fiber slide).
   */
  public paperUnfurl(): void {
    this.run((ctx) => {
      if (!this.noiseBuffer) return;
      const t0 = ctx.currentTime + 0.035;
      const duration = 0.36;

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      // Warm paper scroll body band
      const bodyFilter = ctx.createBiquadFilter();
      bodyFilter.type = "bandpass";
      bodyFilter.frequency.setValueAtTime(680, t0);
      bodyFilter.frequency.linearRampToValueAtTime(920, t0 + duration * 0.7);
      bodyFilter.Q.setValueAtTime(0.85, t0);

      // Delicate cotton fiber unroll band
      const airFilter = ctx.createBiquadFilter();
      airFilter.type = "bandpass";
      airFilter.frequency.setValueAtTime(1950, t0);
      airFilter.frequency.linearRampToValueAtTime(2450, t0 + duration * 0.65);
      airFilter.Q.setValueAtTime(1.0, t0);

      const envGain = ctx.createGain();
      envGain.gain.setValueAtTime(0.001, t0);
      envGain.gain.linearRampToValueAtTime(0.28, t0 + 0.09);
      envGain.gain.linearRampToValueAtTime(0.2, t0 + 0.22);
      envGain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

      src.connect(bodyFilter);
      src.connect(airFilter);
      bodyFilter.connect(envGain);
      airFilter.connect(envGain);
      envGain.connect(ctx.destination);
      src.start(t0, 0, duration + 0.03);
    });
  }
}
