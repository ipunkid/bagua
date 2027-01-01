import { normalizeDeg } from "../data/zhouyi";

export interface SensorReading {
  heading: number | null;
  /** Roll left/right in degrees (-45..45, right side down > 0) */
  tiltX: number;
  /** Pitch front/back in degrees (-45..45, bottom tilted down toward user > 0) */
  tiltY: number;
  /** Lower is better; > 30 or < 0 means magnetic interference on iOS */
  accuracy: number | null;
}

export interface SensorCallbacks {
  onReading: (reading: SensorReading) => void;
  onStatusChange: (active: boolean, message?: string) => void;
}

interface IOSDeviceOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
}

interface DeviceOrientationConstructorWithPermission {
  requestPermission?: () => Promise<"granted" | "denied">;
}

/**
 * Unified mobile compass + spirit-level orientation sensor manager:
 * - Probes on startup whether orientation events are already actively streaming.
 * - iOS Safari: calls DeviceOrientationEvent.requestPermission() inside user gesture and reads webkitCompassHeading.
 * - Android Chrome: prefers deviceorientationabsolute with screen orientation compensation.
 * - Simultaneously streams compensated (beta, gamma) tilt angles to drive BOTH the spirit bubble
 *   and the subtle 3D physical tilt of the brass compass.
 */
export class CompassSensorManager {
  private active = false;
  private boundHandler: (e: Event) => void;
  private callbacks: SensorCallbacks;

  constructor(callbacks: SensorCallbacks) {
    this.callbacks = callbacks;
    this.boundHandler = (ev) => this.handleOrientation(ev as IOSDeviceOrientationEvent);
  }

  public isActive(): boolean {
    return this.active;
  }

  public static requiresExplicitPermission(): boolean {
    if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) return false;
    const ctor = DeviceOrientationEvent as unknown as DeviceOrientationConstructorWithPermission;
    return typeof ctor.requestPermission === "function";
  }

  public static isMobileSensorDevice(): boolean {
    if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) return false;
    if (CompassSensorManager.requiresExplicitPermission()) return true;
    const coarsePointer = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    const mobileUA = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    return coarsePointer || mobileUA;
  }

  /**
   * Passively checks whether the browser is already delivering real orientation sensor readings
   * (for example, Android Chrome with motion sensors allowed, or iOS Safari where permission
   * is already active in the current session).
   */
  public probeActive(timeoutMs = 550): Promise<boolean> {
    if (typeof window === "undefined" || !("DeviceOrientationEvent" in window)) {
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      let settled = false;
      const eventName =
        "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";

      const cleanup = (): void => {
        window.removeEventListener(eventName, onProbe, true);
        if (eventName !== "deviceorientation") {
          window.removeEventListener("deviceorientation", onProbe, true);
        }
        clearTimeout(timer);
      };

      const onProbe = (raw: Event): void => {
        if (settled) return;
        const e = raw as IOSDeviceOrientationEvent;
        const hasCompass =
          typeof e.webkitCompassHeading === "number" && !Number.isNaN(e.webkitCompassHeading);
        const hasAngles =
          (typeof e.alpha === "number" && e.alpha !== null) ||
          (typeof e.beta === "number" && e.beta !== null) ||
          (typeof e.gamma === "number" && e.gamma !== null);
        if (hasCompass || hasAngles) {
          settled = true;
          cleanup();
          resolve(true);
        }
      };

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(false);
      }, timeoutMs);

      window.addEventListener(eventName, onProbe, true);
      if (eventName !== "deviceorientation") {
        window.addEventListener("deviceorientation", onProbe, true);
      }
    });
  }

  public async toggle(): Promise<boolean> {
    if (this.active) {
      this.stop();
      return false;
    }
    return this.start({ silent: false });
  }

  public async start(options: { silent?: boolean; skipPermissionRequest?: boolean } = {}): Promise<boolean> {
    const { silent = false, skipPermissionRequest = false } = options;

    if (!("DeviceOrientationEvent" in window)) {
      if (!silent) {
        this.callbacks.onStatusChange(false, "当前设备不支持方向传感器，可继续直接拖拽罗盘体验。");
      }
      return false;
    }

    try {
      const ctor = DeviceOrientationEvent as unknown as DeviceOrientationConstructorWithPermission;
      if (!skipPermissionRequest && typeof ctor.requestPermission === "function") {
        const permission = await ctor.requestPermission();
        if (permission !== "granted") {
          if (!silent) {
            this.callbacks.onStatusChange(false, "未获得动作与方向权限，请在系统设置中开启或手动拨盘。");
          }
          return false;
        }
      }

      this.active = true;
      const eventName =
        "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
      window.addEventListener(eventName, this.boundHandler, true);
      this.callbacks.onStatusChange(
        true,
        silent ? undefined : "已开启实景感应，水平仪正实时联动罗盘 3D 倾角。"
      );
      return true;
    } catch {
      this.active = false;
      if (!silent) {
        this.callbacks.onStatusChange(false, "实景感应需在移动端 HTTPS 环境下由点击触发，当前可手动拨盘。");
      }
      return false;
    }
  }

  public stop(): void {
    this.active = false;
    window.removeEventListener("deviceorientationabsolute", this.boundHandler, true);
    window.removeEventListener("deviceorientation", this.boundHandler, true);
    this.callbacks.onStatusChange(false);
  }

  private getScreenAngle(): number {
    if (screen.orientation && typeof screen.orientation.angle === "number") {
      return screen.orientation.angle;
    }
    const legacy = (window as unknown as { orientation?: number }).orientation;
    return typeof legacy === "number" ? legacy : 0;
  }

  private handleOrientation(e: IOSDeviceOrientationEvent): void {
    if (!this.active) return;

    const screenAngle = this.getScreenAngle();

    // 1. Azimuth heading relative to Magnetic North (0..360 clockwise)
    let heading: number | null = null;
    if (typeof e.webkitCompassHeading === "number" && !Number.isNaN(e.webkitCompassHeading)) {
      heading = normalizeDeg(e.webkitCompassHeading);
    } else if (typeof e.alpha === "number" && e.alpha !== null) {
      heading = normalizeDeg(360 - e.alpha + screenAngle);
    }

    // 2. Screen-orientation-compensated (tiltX = roll, tiltY = pitch) for spirit level & 3D tilt
    const rawBeta = typeof e.beta === "number" ? e.beta : 0;
    const rawGamma = typeof e.gamma === "number" ? e.gamma : 0;
    let tiltX = rawGamma;
    let tiltY = rawBeta;
    if (screenAngle === 90) {
      tiltX = -rawBeta;
      tiltY = rawGamma;
    } else if (screenAngle === -90 || screenAngle === 270) {
      tiltX = rawBeta;
      tiltY = -rawGamma;
    } else if (screenAngle === 180) {
      tiltX = -rawGamma;
      tiltY = -rawBeta;
    }

    const accuracy =
      typeof e.webkitCompassAccuracy === "number" && !Number.isNaN(e.webkitCompassAccuracy)
        ? e.webkitCompassAccuracy
        : null;

    this.callbacks.onReading({
      heading,
      tiltX: Math.max(-45, Math.min(45, tiltX)),
      tiltY: Math.max(-45, Math.min(45, tiltY)),
      accuracy
    });
  }
}
