/**
 * Synthesizes tactile antique brass mechanical escapement ticks and soft paper slip unfurl cues
 * via Web Audio API, requiring zero external audio assets.
 */
export class MechanicalAudio {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public tick(strong = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(strong ? 1580 : 1220, now);
      osc.frequency.exponentialRampToValueAtTime(strong ? 360 : 300, now + 0.022);

      gain.gain.setValueAtTime(strong ? 0.13 : 0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (strong ? 0.044 : 0.022));

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (strong ? 0.048 : 0.026));

      const hasActivated = !navigator.userActivation || navigator.userActivation.hasBeenActive;
      if (hasActivated && navigator.vibrate) {
        navigator.vibrate(strong ? 15 : 6);
      }
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  public paperUnfurl(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      // Brief soft filtered noise burst evoking crisp cotton paper unfolding
      const duration = 0.14;
      const sampleRate = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, Math.floor(sampleRate * duration), sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const env = Math.sin((i / data.length) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env * 0.25;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1900, ctx.currentTime);
      filter.Q.setValueAtTime(1.1, ctx.currentTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();
    } catch {
      // Ignore audio errors
    }
  }
}
