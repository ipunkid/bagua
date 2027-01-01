/**
 * Synthesizes tactile antique brass mechanical escapement ticks and soft paper slip unfurl cues
 * via Web Audio API, engineered specifically for reliable playback on iOS Safari & Android Chrome:
 * - Sets navigator.audioSession.type = "playback" (iOS 17+) so subtle UI audio works even when
 *   the hardware silent switch is enabled.
 * - Unlocks AudioContext synchronously on the first touch/pointer/click gesture with a 1-sample
 *   silent buffer so subsequent scroll-snap and orientation events produce sound cleanly.
 */
export class MechanicalAudio {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private lastTickTime = 0;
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
      return this.ctx;
    } catch {
      return null;
    }
  }

  /**
   * Must be invoked inside a user gesture handler to unlock iOS Safari Web Audio.
   */
  public unlock(): void {
    this.configureAudioSession();
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      // Play a 1-sample silent buffer synchronously to permanently unlock iOS WebKit audio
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

  /**
   * Crisp layered mechanical horology escapement click:
   * - High-passed 4ms metallic transient snap
   * - Resonant brass detent body (1550Hz -> 380Hz decay)
   */
  public tick(strong = false): void {
    if (!this.enabled) return;

    const nowMs = performance.now();
    if (!strong && nowMs - this.lastTickTime < 34) return;
    this.lastTickTime = nowMs;

    this.configureAudioSession();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const play = (): void => {
      try {
        const now = ctx.currentTime;

        // Layer 1: Resonant antique brass body click
        const osc = ctx.createOscillator();
        const bodyGain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(strong ? 1680 : 1380, now);
        osc.frequency.exponentialRampToValueAtTime(strong ? 320 : 410, now + (strong ? 0.042 : 0.026));

        const peak = strong ? 0.48 : 0.3;
        bodyGain.gain.setValueAtTime(0.001, now);
        bodyGain.gain.linearRampToValueAtTime(peak, now + 0.002);
        bodyGain.gain.exponentialRampToValueAtTime(0.0008, now + (strong ? 0.052 : 0.03));

        osc.connect(bodyGain);
        bodyGain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + (strong ? 0.056 : 0.034));

        // Layer 2: Crisp 4ms mechanical escapement transient snap
        const snapLen = Math.max(1, Math.floor(ctx.sampleRate * (strong ? 0.008 : 0.005)));
        const snapBuf = ctx.createBuffer(1, snapLen, ctx.sampleRate);
        const snapData = snapBuf.getChannelData(0);
        for (let i = 0; i < snapLen; i++) {
          snapData[i] = (Math.random() * 2 - 1) * (1 - i / snapLen);
        }
        const snapSrc = ctx.createBufferSource();
        snapSrc.buffer = snapBuf;

        const snapFilter = ctx.createBiquadFilter();
        snapFilter.type = "bandpass";
        snapFilter.frequency.setValueAtTime(strong ? 2600 : 3400, now);
        snapFilter.Q.setValueAtTime(1.4, now);

        const snapGain = ctx.createGain();
        snapGain.gain.setValueAtTime(strong ? 0.42 : 0.26, now);
        snapGain.gain.exponentialRampToValueAtTime(0.001, now + (strong ? 0.01 : 0.006));

        snapSrc.connect(snapFilter);
        snapFilter.connect(snapGain);
        snapGain.connect(ctx.destination);
        snapSrc.start(now);

        const hasActivated = !navigator.userActivation || navigator.userActivation.hasBeenActive;
        if (hasActivated && navigator.vibrate) {
          navigator.vibrate(strong ? 16 : 6);
        }
      } catch {
        // Ignore audio errors
      }
    };

    if (ctx.state === "suspended") {
      ctx.resume().then(play).catch(() => {});
    } else {
      play();
    }
  }

  /**
   * Subtle cotton-paper slip unfurl rustle + soft seal stamp resonance.
   */
  public paperUnfurl(): void {
    if (!this.enabled) return;
    this.configureAudioSession();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const play = (): void => {
      try {
        const now = ctx.currentTime;
        const duration = 0.16;
        const len = Math.floor(ctx.sampleRate * duration);
        const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = Math.sin((i / len) * Math.PI);
          data[i] = (Math.random() * 2 - 1) * env;
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;

        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(1850, now);
        filter.Q.setValueAtTime(0.9, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.32, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        source.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        source.start(now);
      } catch {
        // Ignore audio errors
      }
    };

    if (ctx.state === "suspended") {
      ctx.resume().then(play).catch(() => {});
    } else {
      play();
    }
  }
}
