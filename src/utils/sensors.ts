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
 * - iOS Safari: calls DeviceOrientationEvent.requestPermission() and reads webkitCompassHeading.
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

  public async toggle(): Promise<void> {
    if (this.active) {
      this.stop();
      return;
    }
    await this.start();
  }

  public async start(): Promise<void> {
    if (!("DeviceOrientationEvent" in window)) {
      this.callbacks.onStatusChange(false, "当前设备不支持方向传感器，可继续直接拖拽罗盘体验。");
      return;
    }

    try {
      const ctor = DeviceOrientationEvent as unknown as DeviceOrientationConstructorWithPermission;
      if (typeof ctor.requestPermission === "function") {
        const permission = await ctor.requestPermission();
        if (permission !== "granted") {
          this.callbacks.onStatusChange(false, "未获得动作与方向权限，请在系统设置中开启或手动拨盘。");
          return;
        }
      }

      this.active = true;
      const eventName = "ondeviceorientationabsolute" in window
        ? "deviceorientationabsolute"
        : "deviceorientation";
      window.addEventListener(eventName, this.boundHandler, true);
      this.callbacks.onStatusChange(true, "已开启实景感应，水平仪正实时联动罗盘 3D 倾角。");
    } catch {
      this.active = false;
      this.callbacks.onStatusChange(false, "实景感应需在移动端 HTTPS 环境下由点击触发，当前可手动拨盘。");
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
