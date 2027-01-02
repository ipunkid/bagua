/**
 * Sample-based tactile UI foley engine powered by real studio-recorded CC0 audio samples
 * (Kenney Interface & RPG Audio via soundcn), decoded into Web Audio API AudioBuffers:
 * - Pre-fetches raw MP3 ArrayBuffers on page load so decoding takes <5ms on first gesture.
 * - Unlocks AudioContext on first touch/click with a 1-sample silent buffer + iOS 17+
 *   navigator.audioSession.type = "playback" so sound stays audible even when silent mode is on.
 * - Shapes playbackRate and warm low-pass filtering for silky, oil-damped rotary & vernier feel.
 */

type SoundKey = "soft" | "tick1" | "tick2" | "latch" | "paper";

const SOUND_URLS: Record<SoundKey, string> = {
  soft: "./sounds/click-soft.mp3",
  tick1: "./sounds/tick-001.mp3",
  tick2: "./sounds/tick-002.mp3",
  latch: "./sounds/metal-latch.mp3",
  paper: "./sounds/book-flip-1.mp3"
};

export class MechanicalAudio {
  private ctx: AudioContext | null = null;
  private rawCache = new Map<SoundKey, ArrayBuffer>();
  private bufferCache = new Map<SoundKey, AudioBuffer>();
  private decoding = new Set<SoundKey>();
  private unlocked = false;
  private lastMicroTime = 0;
  private lastDetentTime = 0;
  private lastResonancePulseTime = 0;
  public enabled = true;

  constructor() {
    this.configureAudioSession();
    this.prefetchAll();
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled && this.ctx && this.ctx.state === "running") {
      void this.ctx.suspend().catch(() => {});
    }
  }

  private prefetchAll(): void {
    (Object.keys(SOUND_URLS) as SoundKey[]).forEach((key) => {
      fetch(SOUND_URLS[key])
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((buf) => {
          if (!buf) return;
          this.rawCache.set(key, buf);
          if (this.ctx) {
            void this.decodeKey(key);
          }
        })
        .catch(() => {
          // Ignore network errors when offline
        });
    });
  }

  private async decodeKey(key: SoundKey): Promise<AudioBuffer | null> {
    if (this.bufferCache.has(key)) return this.bufferCache.get(key)!;
    if (!this.ctx || this.decoding.has(key)) return null;

    let raw = this.rawCache.get(key);
    if (!raw) {
      try {
        const res = await fetch(SOUND_URLS[key]);
        if (!res.ok) return null;
        raw = await res.arrayBuffer();
        this.rawCache.set(key, raw);
      } catch {
        return null;
      }
    }

    this.decoding.add(key);
    try {
      // Slice a copy because decodeAudioData detaches the ArrayBuffer in some browsers
      const decoded = await this.ctx.decodeAudioData(raw.slice(0));
      this.bufferCache.set(key, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      this.decoding.delete(key);
    }
  }

  private decodeAllCached(): void {
    (Object.keys(SOUND_URLS) as SoundKey[]).forEach((key) => {
      if (!this.bufferCache.has(key)) {
        void this.decodeKey(key);
      }
    });
  }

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
      // On iOS Safari / PWA, "ambient" and "transient" are muted whenever the
      // hardware Ring/Silent switch is on. "playback" is required for Web Audio
      // to stay reliably audible in silent mode.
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
        this.configureAudioSession();
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      this.decodeAllCached();
      return this.ctx;
    } catch {
      return null;
    }
  }

  public unlock(): void {
    if (!this.enabled) return;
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

  private vibrate(pattern: number | number[]): void {
    try {
      const hasActivated = !navigator.userActivation || navigator.userActivation.hasBeenActive;
      if (hasActivated && navigator.vibrate) {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore vibration errors
    }
  }

  /**
   * Ultra-delicate warm brass harmonic overtone (used only for auspicious resonance
   * alongside real recorded latch/tick samples so iOS users feel proximity tactility).
   */
  private playBrassResonanceTone(freq: number, gainPeak: number, durationSec: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== "running") return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();
      const overtoneGain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      overtone.type = "triangle";
      overtone.frequency.setValueAtTime(freq * 2.0, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      overtoneGain.gain.setValueAtTime(gainPeak * 0.16, now);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec * 0.55);

      osc.connect(gain);
      overtone.connect(overtoneGain);
      overtoneGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + durationSec + 0.02);
      overtone.stop(now + durationSec + 0.02);
    } catch {
      // Ignore oscillator errors
    }
  }

  private playSample(
    key: SoundKey,
    opts: { gain: number; rate: number; lowpassHz?: number; delaySec?: number }
  ): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const trigger = (buffer: AudioBuffer): void => {
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.playbackRate.value = opts.rate;

        const gainNode = ctx.createGain();
        gainNode.gain.value = opts.gain;

        if (opts.lowpassHz) {
          const filter = ctx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.value = opts.lowpassHz;
          src.connect(filter);
          filter.connect(gainNode);
        } else {
          src.connect(gainNode);
        }

        gainNode.connect(ctx.destination);
        src.start(ctx.currentTime + (opts.delaySec ?? 0));
      } catch {
        // Ignore playback errors
      }
    };

    const startPlayback = (): void => {
      const cached = this.bufferCache.get(key);
      if (cached) {
        trigger(cached);
      } else {
        void this.decodeKey(key).then((buf) => {
          if (buf) trigger(buf);
        });
      }
    };

    if (ctx.state === "suspended") {
      ctx.resume().then(startPlayback).catch(() => {});
    } else {
      startPlayback();
    }
  }

  /**
   * Subtle damped rotary micro-tick every 5° while rotating the brass compass.
   * Warms slightly as the dial approaches the scenario's auspicious palace.
   */
  public compassMicroTick(proximity = 0): void {
    const now = performance.now();
    if (now - this.lastMicroTime < 30) return;
    this.lastMicroTime = now;

    const p = Math.max(0, Math.min(1, proximity));
    this.playSample("soft", {
      gain: 0.24 + p * 0.08,
      rate: 0.86 - p * 0.06 + Math.random() * 0.03,
      lowpassHz: 2400 - p * 450
    });
  }

  /**
   * Weighted damped dial detent when crossing a 15° mountain (or deeper on 45° Bagua palaces).
   */
  public compassDetent(isMajorGua = false, proximity = 0): void {
    const now = performance.now();
    if (now - this.lastDetentTime < 38) return;
    this.lastDetentTime = now;

    const p = Math.max(0, Math.min(1, proximity));
    this.playSample("tick1", {
      gain: (isMajorGua ? 0.68 : 0.5) + p * 0.08,
      rate: (isMajorGua ? 0.82 : 0.94) - p * 0.05,
      lowpassHz: (isMajorGua ? 2800 : 3400) - p * 400
    });
    this.vibrate(isMajorGua ? 12 : 6);
  }

  /**
   * Progressive tactile + acoustic proximity pulse when approaching the auspicious target.
   * - Android: real progressive motor pulses (shorter interval + stronger ms as proximity rises).
   * - iOS & all platforms: warm, whisper-quiet brass harmonic shimmer synced to proximity.
   */
  public resonancePulse(tier: "outer" | "near", proximity: number): void {
    const p = Math.max(0, Math.min(1, proximity));
    const minIntervalMs = tier === "near" ? 210 + (1 - p) * 140 : 420 + (1 - p) * 160;
    const now = performance.now();
    if (now - this.lastResonancePulseTime < minIntervalMs) return;
    this.lastResonancePulseTime = now;

    const vibMs = tier === "near" ? Math.round(10 + p * 6) : Math.round(5 + p * 4);
    this.vibrate(vibMs);

    const freq = tier === "near" ? 440 + p * 88 : 392 + p * 40;
    const gain = tier === "near" ? 0.024 + p * 0.022 : 0.014 + p * 0.012;
    this.playBrassResonanceTone(freq, gain, tier === "near" ? 0.24 : 0.16);
  }

  /**
   * Crisp magnetic lock-in cue triggered once when aligning dead-on (±5°) with the auspicious palace.
   */
  public resonanceLock(): void {
    this.lastResonancePulseTime = performance.now();
    this.vibrate([18, 42, 26]);
    this.playSample("latch", {
      gain: 0.34,
      rate: 1.06,
      lowpassHz: 3200
    });
    this.playBrassResonanceTone(528, 0.052, 0.62);
  }

  /**
   * Feather-light ruler tick when scrubbing across the horizontal vernier scale or tilt sliders.
   */
  public vernierMicroTick(): void {
    const now = performance.now();
    if (now - this.lastMicroTime < 30) return;
    this.lastMicroTime = now;

    this.playSample("soft", {
      gain: 0.22,
      rate: 1.02 + Math.random() * 0.04,
      lowpassHz: 3200
    });
  }

  /**
   * Crisp UI wheel-picker detent when snapping onto a theme on the horizontal vernier dial.
   */
  public vernierDetent(): void {
    const now = performance.now();
    if (now - this.lastDetentTime < 34) return;
    this.lastDetentTime = now;

    this.playSample("tick2", {
      gain: 0.56,
      rate: 0.95,
      lowpassHz: 3800
    });
    this.vibrate(8);
  }

  /**
   * Authentic physical metal latch click when locking 「定盘取签」.
   */
  public lockClick(): void {
    this.playSample("latch", {
      gain: 0.45,
      rate: 0.94,
      lowpassHz: 3800
    });
    this.vibrate(14);
  }

  /**
   * Clean tactile click helper for secondary controls.
   */
  public tick(strong = false): void {
    if (strong) {
      this.lockClick();
    } else {
      this.vernierDetent();
    }
  }

  /**
   * Real recorded paper unfurling sound synced to the top-to-bottom vertical scroll animation.
   */
  public paperUnfurl(): void {
    this.playSample("paper", {
      gain: 0.54,
      rate: 0.78,
      lowpassHz: 4200,
      delaySec: 0.08
    });
  }

  /**
   * Delicate ascending pentatonic tone + soft mechanical tap as each of the 6 yao lines
   * is drawn bottom-to-top (初爻 → 上爻) during the divination ritual.
   */
  public yaoStroke(stepIdx: number, isYang: boolean): void {
    const scale = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
    const freq = scale[Math.max(0, Math.min(scale.length - 1, stepIdx))];
    this.playSample("soft", {
      gain: isYang ? 0.16 : 0.12,
      rate: isYang ? 0.96 : 0.86,
      lowpassHz: 2400
    });
    this.playBrassResonanceTone(freq, isYang ? 0.032 : 0.024, 0.34);
    this.vibrate(5);
  }

  /**
   * Serene harmonic resolution when all 6 yao lines form the complete hexagram.
   */
  public divinationComplete(): void {
    this.playBrassResonanceTone(392.0, 0.028, 0.68);
    this.playBrassResonanceTone(587.33, 0.036, 0.78);
    this.vibrate(12);
  }
}
