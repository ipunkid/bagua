/**
 * Sample-based tactile UI foley engine powered by real studio-recorded CC0 audio samples
 * (Kenney Interface & RPG Audio via soundcn), decoded into Web Audio API AudioBuffers:
 * - Pre-fetches raw MP3 ArrayBuffers on page load so decoding takes <5ms on first gesture.
 * - Unlocks AudioContext on first touch/click with a 1-sample silent buffer + iOS 17+
 *   navigator.audioSession.type = "ambient" so UI foley does not show the Dynamic Island indicator.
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
      // Use "ambient" (AVAudioSessionCategoryAmbient) for UI foley so iOS Safari
      // mixes quietly with other audio and does NOT trigger the Dynamic Island
      // / Now Playing media indicator at the top of the screen.
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if (nav.audioSession && nav.audioSession.type !== "ambient") {
        nav.audioSession.type = "ambient";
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
   */
  public compassMicroTick(): void {
    const now = performance.now();
    if (now - this.lastMicroTime < 30) return;
    this.lastMicroTime = now;

    this.playSample("soft", {
      gain: 0.24,
      rate: 0.86 + Math.random() * 0.04,
      lowpassHz: 2400
    });
  }

  /**
   * Weighted damped dial detent when crossing a 15° mountain (or deeper on 45° Bagua palaces).
   */
  public compassDetent(isMajorGua = false): void {
    const now = performance.now();
    if (now - this.lastDetentTime < 38) return;
    this.lastDetentTime = now;

    this.playSample("tick1", {
      gain: isMajorGua ? 0.68 : 0.5,
      rate: isMajorGua ? 0.82 : 0.94,
      lowpassHz: isMajorGua ? 2800 : 3400
    });
    this.vibrate(isMajorGua ? 12 : 6);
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
}
