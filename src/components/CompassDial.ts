import { MOUNTAINS, TRIGRAMS, normalizeDeg, shortestAngleDelta } from "../data/zhouyi";

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {}
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function buildGearPath(outerR: number, innerR: number, teeth: number): string {
  let d = "";
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.32;
    const a3 = a0 + step * 0.68;
    const a4 = a0 + step * 0.78;
    const pts: [number, number][] = [
      [Math.cos(a0) * innerR, Math.sin(a0) * innerR],
      [Math.cos(a1) * innerR, Math.sin(a1) * innerR],
      [Math.cos(a2) * outerR, Math.sin(a2) * outerR],
      [Math.cos(a3) * outerR, Math.sin(a3) * outerR],
      [Math.cos(a4) * innerR, Math.sin(a4) * innerR]
    ];
    d += `${i === 0 ? "M" : "L"} ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)} `;
    for (let j = 1; j < pts.length; j++) {
      d += `L ${pts[j][0].toFixed(2)} ${pts[j][1].toFixed(2)} `;
    }
  }
  return `${d}Z`;
}

export interface CompassDialOptions {
  svg: SVGSVGElement;
  stageEl: HTMLElement;
  body3dEl: HTMLElement;
  specularEl: HTMLElement;
  onHeadingChange: (heading: number) => void;
  onTiltChange: (tiltX: number, tiltY: number) => void;
  isSensorLocked: () => boolean;
  isPaused?: () => boolean;
}

/**
 * Renders the antique aged-brass mechanical Zhouyi Bagua compass with:
 * - Authentic Later Heaven Bagua, 24 Mountains, Five Elements & 360° Vernier scale
 * - Counter-rotating exposed brass micro-gears
 * - Spring-damped magnetic needle with shortest-arc zero-crossing handling
 * - Smoothly damped 3D physical tilt synchronized directly with the spirit level
 */
export class CompassDial {
  private svg: SVGSVGElement;
  private stageEl: HTMLElement;
  private body3dEl: HTMLElement;
  private specularEl: HTMLElement;
  private opts: CompassDialOptions;

  private rotatingDial!: SVGGElement;
  private auspiciousGroup!: SVGGElement;
  private auspiciousWedge!: SVGPathElement;
  private auspiciousBeacon!: SVGCircleElement;
  private needleGroup!: SVGGElement;
  private gearTL!: SVGGElement;
  private gearTR!: SVGGElement;
  private gearBL!: SVGGElement;
  private gearBR!: SVGGElement;

  private targetHeading = 180;
  private visualHeading = 180;
  private needleHeading = 180;
  private needleVelocity = 0;

  // Spirit-level coupled 3D tilt physics (target vs smoothly damped visual values)
  private targetTiltX = 0;
  private targetTiltY = 0;
  private visualTiltX = 0;
  private visualTiltY = 0;

  private prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  private rafId = 0;

  constructor(opts: CompassDialOptions) {
    this.svg = opts.svg;
    this.stageEl = opts.stageEl;
    this.body3dEl = opts.body3dEl;
    this.specularEl = opts.specularEl;
    this.opts = opts;

    this.buildSvg();
    this.bindInteractions();
    this.startLoop();
  }

  public setHeading(deg: number): void {
    this.targetHeading = normalizeDeg(deg);
  }

  public getHeading(): number {
    return this.targetHeading;
  }

  /**
   * Positions the subtle auspicious palace highlight & rim beacon on the rotating dial.
   * Pass null to hide the resonance guidance marker.
   */
  public setAuspiciousTarget(deg: number | null): void {
    if (!this.auspiciousGroup) return;
    if (deg === null) {
      this.auspiciousGroup.setAttribute("opacity", "0");
      this.setResonance(0, false);
      return;
    }
    this.auspiciousGroup.setAttribute("transform", `rotate(${normalizeDeg(deg)} 210 210)`);
    this.auspiciousGroup.setAttribute("opacity", "1");
  }

  /**
   * Updates the visual resonance glow as the user nears (0..1) or locks onto the auspicious palace.
   */
  public setResonance(proximity: number, locked: boolean): void {
    const p = Math.max(0, Math.min(1, proximity));
    if (this.auspiciousWedge) {
      const wedgeOpacity = locked ? 0.34 : p > 0 ? 0.06 + p * 0.22 : 0.03;
      this.auspiciousWedge.setAttribute("fill-opacity", wedgeOpacity.toFixed(3));
    }
    if (this.auspiciousBeacon) {
      const beaconOpacity = locked ? 1 : 0.42 + p * 0.55;
      this.auspiciousBeacon.setAttribute("opacity", beaconOpacity.toFixed(3));
      this.auspiciousBeacon.setAttribute("r", locked ? "4.2" : (3.0 + p * 0.9).toFixed(2));
    }
    this.body3dEl.style.setProperty("--resonance", p.toFixed(3));
    this.stageEl.classList.toggle("is-resonance-locked", locked);
    this.stageEl.classList.toggle("is-resonance-near", p >= 0.45 && !locked);
  }

  /**
   * Drives the subtle 3D physical tilt of the compass directly from the phone's spirit level
   * (or desktop simulator / subtle hover). Values are damped smoothly in the animation loop.
   */
  public setTilt(tiltX: number, tiltY: number): void {
    this.targetTiltX = Math.max(-28, Math.min(28, tiltX));
    this.targetTiltY = Math.max(-28, Math.min(28, tiltY));
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
  }

  private buildSvg(): void {
    this.svg.innerHTML = "";

    const defs = svgEl("defs");
    defs.innerHTML = `
      <radialGradient id="brassOuterBezel" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#f0d99a" />
        <stop offset="42%" stop-color="#b48d46" />
        <stop offset="80%" stop-color="#694d1f" />
        <stop offset="100%" stop-color="#35250c" />
      </radialGradient>
      <radialGradient id="brassDialFace" cx="38%" cy="32%" r="68%">
        <stop offset="0%" stop-color="#e5ca84" />
        <stop offset="40%" stop-color="#bd964c" />
        <stop offset="78%" stop-color="#87662d" />
        <stop offset="100%" stop-color="#583f18" />
      </radialGradient>
      <radialGradient id="patinaRing" cx="50%" cy="50%" r="52%">
        <stop offset="68%" stop-color="#3a2c16" />
        <stop offset="86%" stop-color="#2c2212" />
        <stop offset="100%" stop-color="#1b140a" />
      </radialGradient>
      <radialGradient id="tianchiPool" cx="36%" cy="32%" r="64%">
        <stop offset="0%" stop-color="#ebd59b" />
        <stop offset="52%" stop-color="#b08a46" />
        <stop offset="86%" stop-color="#684d20" />
        <stop offset="100%" stop-color="#33230c" />
      </radialGradient>
      <radialGradient id="glassDome" cx="30%" cy="26%" r="65%">
        <stop offset="0%" stop-color="rgba(255,254,248,0.52)" />
        <stop offset="32%" stop-color="rgba(255,247,224,0.14)" />
        <stop offset="75%" stop-color="rgba(0,0,0,0.04)" />
        <stop offset="100%" stop-color="rgba(0,0,0,0.3)" />
      </radialGradient>
      <linearGradient id="gearBrass" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ebd088" />
        <stop offset="50%" stop-color="#9e7735" />
        <stop offset="100%" stop-color="#533b16" />
      </linearGradient>
      <linearGradient id="needleNorth" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#d84235" />
        <stop offset="50%" stop-color="#a8241b" />
        <stop offset="100%" stop-color="#69120c" />
      </linearGradient>
      <linearGradient id="needleSouth" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#f5dfaa" />
        <stop offset="50%" stop-color="#b89048" />
        <stop offset="100%" stop-color="#6e501f" />
      </linearGradient>
      <radialGradient id="auspiciousGlow" cx="50%" cy="15%" r="85%">
        <stop offset="0%" stop-color="#e55a44" stop-opacity="0.95" />
        <stop offset="48%" stop-color="#f5c96b" stop-opacity="0.65" />
        <stop offset="100%" stop-color="#f5c96b" stop-opacity="0.08" />
      </radialGradient>
      <filter id="recessShadow" x="-15%" y="-15%" width="130%" height="130%">
        <feDropShadow dx="0" dy="2" stdDeviation="2.2" flood-color="#1a1207" flood-opacity="0.52" />
      </filter>
    `;
    this.svg.appendChild(defs);

    // 1. Exposed brass mechanical gears
    this.gearTL = this.createGear(88, 88, 24, 19, 14, 6);
    this.gearTR = this.createGear(334, 94, 28, 22, 16, 7);
    this.gearBL = this.createGear(86, 330, 26, 20, 15, 6);
    this.gearBR = this.createGear(330, 332, 20, 15, 12, 5);

    // 2. Outer stepped brass bezel with 8 tiny screws
    const bezel = svgEl("g");
    bezel.appendChild(svgEl("circle", { cx: 210, cy: 210, r: 192, fill: "url(#brassOuterBezel)", stroke: "#3d2c12", "stroke-width": 1.5 }));
    bezel.appendChild(svgEl("circle", { cx: 210, cy: 210, r: 190, fill: "none", stroke: "rgba(255,244,210,0.45)", "stroke-width": 1 }));
    bezel.appendChild(svgEl("circle", { cx: 210, cy: 210, r: 183, fill: "#21180d", stroke: "#d5b368", "stroke-width": 1.2, "stroke-opacity": 0.72 }));
    for (let i = 0; i < 8; i++) {
      const rad = ((i * 45 + 22.5) - 90) * (Math.PI / 180);
      const x = 210 + Math.cos(rad) * 188;
      const y = 210 + Math.sin(rad) * 188;
      bezel.appendChild(svgEl("circle", { cx: x, cy: y, r: 2.9, fill: "url(#gearBrass)", stroke: "#2d1f0b", "stroke-width": 0.8 }));
      bezel.appendChild(svgEl("line", { x1: x - 1.6, y1: y - 1.1, x2: x + 1.6, y2: y + 1.1, stroke: "#2d1f0b", "stroke-width": 0.8 }));
    }
    this.svg.appendChild(bezel);

    // 3. Rotating Inner Dial (traditional engraved compass font — distinct from UI Noto Serif SC)
    const dial = svgEl("g", { transform: "rotate(-180 210 210)" });
    this.rotatingDial = dial;

    dial.appendChild(svgEl("circle", { cx: 210, cy: 210, r: 179, fill: "url(#brassDialFace)", stroke: "#473314", "stroke-width": 1.5 }));
    dial.appendChild(svgEl("circle", { cx: 210, cy: 210, r: 158, fill: "none", stroke: "#422f12", "stroke-width": 1.3 }));

    // Subtle Auspicious Palace Resonance Sector + Rim Beacon (rotated to targetDeg)
    const a1 = (-22.5 - 90) * (Math.PI / 180);
    const a2 = (22.5 - 90) * (Math.PI / 180);
    const rIn = 64;
    const rOut = 178;
    const wedgePath = [
      `M ${(210 + Math.cos(a1) * rIn).toFixed(2)} ${(210 + Math.sin(a1) * rIn).toFixed(2)}`,
      `L ${(210 + Math.cos(a1) * rOut).toFixed(2)} ${(210 + Math.sin(a1) * rOut).toFixed(2)}`,
      `A ${rOut} ${rOut} 0 0 1 ${(210 + Math.cos(a2) * rOut).toFixed(2)} ${(210 + Math.sin(a2) * rOut).toFixed(2)}`,
      `L ${(210 + Math.cos(a2) * rIn).toFixed(2)} ${(210 + Math.sin(a2) * rIn).toFixed(2)}`,
      `A ${rIn} ${rIn} 0 0 0 ${(210 + Math.cos(a1) * rIn).toFixed(2)} ${(210 + Math.sin(a1) * rIn).toFixed(2)}`,
      "Z"
    ].join(" ");
    this.auspiciousGroup = svgEl("g", { opacity: 0, "pointer-events": "none" });
    this.auspiciousWedge = svgEl("path", {
      d: wedgePath,
      fill: "url(#auspiciousGlow)",
      "fill-opacity": 0.03
    });
    this.auspiciousBeacon = svgEl("circle", {
      cx: 210,
      cy: 34.5,
      r: 3.1,
      fill: "#d64536",
      stroke: "#fff0c4",
      "stroke-width": 1.1,
      opacity: 0.45
    });
    this.auspiciousGroup.appendChild(this.auspiciousWedge);
    this.auspiciousGroup.appendChild(this.auspiciousBeacon);
    dial.appendChild(this.auspiciousGroup);

    // Ring 1: 360° Vernier ticks
    for (let d = 0; d < 360; d += 2) {
      const isMajor = d % 10 === 0;
      const isMid = d % 5 === 0;
      const rOuter = 177.5;
      const rInner = isMajor ? 169.5 : isMid ? 172 : 174;
      const rad = (d - 90) * (Math.PI / 180);
      dial.appendChild(svgEl("line", {
        x1: 210 + Math.cos(rad) * rInner,
        y1: 210 + Math.sin(rad) * rInner,
        x2: 210 + Math.cos(rad) * rOuter,
        y2: 210 + Math.sin(rad) * rOuter,
        stroke: isMajor ? "#241809" : "#4a3416",
        "stroke-width": isMajor ? 1.3 : 0.7
      }));

      if (d % 15 === 0) {
        const tx = 210 + Math.cos(rad) * 162.5;
        const ty = 210 + Math.sin(rad) * 162.5;
        const t = svgEl("text", {
          x: tx,
          y: ty,
          "text-anchor": "middle",
          "dominant-baseline": "central",
          fill: "#2a1c0a",
          "font-size": 8.2,
          "font-family": "ui-monospace, SFMono-Regular, Menlo, monospace",
          "font-weight": 700,
          transform: `rotate(${d} ${tx} ${ty})`
        });
        t.textContent = String(d);
        dial.appendChild(t);
      }
    }

    // Ring 2: 24 Mountains (二十四山)
    dial.appendChild(svgEl("circle", { cx: 210, cy: 210, r: 122, fill: "none", stroke: "#402d11", "stroke-width": 1.4 }));
    MOUNTAINS.forEach((m) => {
      const divRad = (m.deg - 7.5 - 90) * (Math.PI / 180);
      const isGuaBorder = (m.deg - 7.5 + 360) % 45 === 22.5;
      dial.appendChild(svgEl("line", {
        x1: 210 + Math.cos(divRad) * 122,
        y1: 210 + Math.sin(divRad) * 122,
        x2: 210 + Math.cos(divRad) * 158,
        y2: 210 + Math.sin(divRad) * 158,
        stroke: isGuaBorder ? "#261909" : "#513918",
        "stroke-width": isGuaBorder ? 1.45 : 0.8
      }));

      const rad = (m.deg - 90) * (Math.PI / 180);
      const tx = 210 + Math.cos(rad) * 140;
      const ty = 210 + Math.sin(rad) * 140;
      const isCardinal = m.deg % 90 === 0;
      const txt = svgEl("text", {
        x: tx,
        y: ty,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        fill: isCardinal ? "#7b1913" : "#1f1508",
        "font-size": 15,
        "font-weight": 700,
        "font-family": '"STKaiti", "Kaiti SC", "KaiTi", "FangSong", "STSong", serif',
        transform: `rotate(${m.deg} ${tx} ${ty})`
      });
      txt.textContent = m.name;
      dial.appendChild(txt);
    });

    // Ring 3 & 4: Later Heaven Bagua + Five Elements
    dial.appendChild(svgEl("circle", { cx: 210, cy: 210, r: 121, fill: "url(#patinaRing)", "fill-opacity": 0.18 }));
    dial.appendChild(svgEl("circle", { cx: 210, cy: 210, r: 82, fill: "none", stroke: "#3f2c11", "stroke-width": 1.7 }));
    dial.appendChild(svgEl("circle", { cx: 210, cy: 210, r: 64, fill: "#302312", stroke: "#d2ae61", "stroke-width": 1.5 }));

    const elementColors: Record<string, string> = {
      水: "#5695c7",
      木: "#65aa70",
      火: "#d14939",
      土: "#cfa14b",
      金: "#ece6d6"
    };

    TRIGRAMS.forEach((g) => {
      const divRad = (g.center - 22.5 - 90) * (Math.PI / 180);
      dial.appendChild(svgEl("line", {
        x1: 210 + Math.cos(divRad) * 64,
        y1: 210 + Math.sin(divRad) * 64,
        x2: 210 + Math.cos(divRad) * 122,
        y2: 210 + Math.sin(divRad) * 122,
        stroke: "#2d1f0c",
        "stroke-width": 1.3
      }));

      const symGroup = svgEl("g", { transform: `translate(210, 210) rotate(${g.center}) translate(0, -108)` });
      g.lines.forEach((isYang, idx) => {
        const yOffset = (1 - idx) * 4.2;
        if (isYang) {
          symGroup.appendChild(svgEl("rect", { x: -11, y: yOffset - 1.2, width: 22, height: 2.3, rx: 0.7, fill: "#231708" }));
        } else {
          symGroup.appendChild(svgEl("rect", { x: -11, y: yOffset - 1.2, width: 9.2, height: 2.3, rx: 0.7, fill: "#231708" }));
          symGroup.appendChild(svgEl("rect", { x: 1.8, y: yOffset - 1.2, width: 9.2, height: 2.3, rx: 0.7, fill: "#231708" }));
        }
      });
      dial.appendChild(symGroup);

      const rad = (g.center - 90) * (Math.PI / 180);
      const tx = 210 + Math.cos(rad) * 91;
      const ty = 210 + Math.sin(rad) * 91;
      const txt = svgEl("text", {
        x: tx,
        y: ty,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        fill: g.id === 2 || g.id === 5 ? "#7d1c15" : "#221608",
        "font-size": 13.5,
        "font-weight": 700,
        "font-family": '"STKaiti", "Kaiti SC", "KaiTi", "FangSong", "STSong", serif',
        transform: `rotate(${g.center} ${tx} ${ty})`
      });
      txt.textContent = g.name;
      dial.appendChild(txt);

      const ex = 210 + Math.cos(rad) * 73;
      const ey = 210 + Math.sin(rad) * 73;
      const eTxt = svgEl("text", {
        x: ex,
        y: ey,
        "text-anchor": "middle",
        "dominant-baseline": "central",
        fill: elementColors[g.element],
        "font-size": 10,
        "font-weight": 700,
        "font-family": '"STKaiti", "Kaiti SC", "KaiTi", "STSong", serif',
        transform: `rotate(${g.center} ${ex} ${ey})`
      });
      eTxt.textContent = g.element;
      dial.appendChild(eTxt);
    });

    // Recessed Tianchi Magnetic Pool
    dial.appendChild(svgEl("circle", { cx: 210, cy: 210, r: 59, fill: "url(#tianchiPool)", stroke: "#3c2b12", "stroke-width": 2 }));
    dial.appendChild(svgEl("circle", { cx: 210, cy: 210, r: 52, fill: "none", stroke: "#85221a", "stroke-width": 0.9, "stroke-opacity": 0.62 }));
    dial.appendChild(svgEl("line", { x1: 210, y1: 164, x2: 210, y2: 256, stroke: "#93261d", "stroke-width": 1.1, "stroke-opacity": 0.68 }));
    dial.appendChild(svgEl("circle", { cx: 206, cy: 171, r: 2.2, fill: "none", stroke: "#93261d", "stroke-width": 1 }));
    dial.appendChild(svgEl("circle", { cx: 214, cy: 171, r: 2.2, fill: "none", stroke: "#93261d", "stroke-width": 1 }));

    const northLabel = svgEl("text", { x: 210, y: 162, "text-anchor": "middle", fill: "#751d16", "font-size": 9, "font-weight": 700, "font-family": '"STKaiti", "Kaiti SC", serif' });
    northLabel.textContent = "北";
    const southLabel = svgEl("text", { x: 210, y: 264, "text-anchor": "middle", fill: "#4f3614", "font-size": 9, "font-weight": 700, "font-family": '"STKaiti", "Kaiti SC", serif' });
    southLabel.textContent = "南";
    dial.appendChild(northLabel);
    dial.appendChild(southLabel);

    this.svg.appendChild(dial);

    // 4. Floating Magnetic Needle
    const needle = svgEl("g", { transform: "rotate(-180 210 210)", filter: "url(#recessShadow)" });
    needle.appendChild(svgEl("polygon", { points: "210,160 216,210 210,205 204,210", fill: "url(#needleNorth)", stroke: "#4f0d09", "stroke-width": 0.6 }));
    needle.appendChild(svgEl("polygon", { points: "210,260 215,210 210,215 205,210", fill: "url(#needleSouth)", stroke: "#4a3312", "stroke-width": 0.6 }));
    needle.appendChild(svgEl("circle", { cx: 210, cy: 210, r: 7.5, fill: "url(#gearBrass)", stroke: "#2b1e0b", "stroke-width": 1.2 }));
    needle.appendChild(svgEl("circle", { cx: 210, cy: 210, r: 2.8, fill: "#f9e6b2" }));
    this.needleGroup = needle;
    this.svg.appendChild(needle);

    // 5. Curved Glass Dome
    this.svg.appendChild(svgEl("circle", { cx: 210, cy: 210, r: 59, fill: "url(#glassDome)", "pointer-events": "none" }));
    this.svg.appendChild(svgEl("ellipse", { cx: 192, cy: 186, rx: 22, ry: 11, transform: "rotate(-28 192 186)", fill: "rgba(255,252,240,0.28)", "pointer-events": "none" }));

    // 6. Fixed Tianxin Shidao (天心十道) Crosshair & Top Index Pointer
    const crosshair = svgEl("g", { "pointer-events": "none" });
    crosshair.appendChild(svgEl("line", { x1: 210, y1: 26, x2: 210, y2: 394, stroke: "#b53226", "stroke-width": 1.15, "stroke-opacity": 0.72 }));
    crosshair.appendChild(svgEl("line", { x1: 26, y1: 210, x2: 394, y2: 210, stroke: "#b53226", "stroke-width": 0.95, "stroke-opacity": 0.42 }));
    crosshair.appendChild(svgEl("polygon", { points: "210,36 202,16 218,16", fill: "#b53226", stroke: "#f5dfa4", "stroke-width": 1.2, filter: "url(#recessShadow)" }));
    crosshair.appendChild(svgEl("path", { d: "M 193 48 A 164 164 0 0 1 227 48", fill: "none", stroke: "#fff0c4", "stroke-width": 2, "stroke-linecap": "round", "stroke-opacity": 0.88 }));
    this.svg.appendChild(crosshair);
  }

  private createGear(cx: number, cy: number, outerR: number, innerR: number, teeth: number, holeR: number): SVGGElement {
    const outer = svgEl("g", { transform: `translate(${cx}, ${cy})` });
    const inner = svgEl("g");
    inner.appendChild(svgEl("path", { d: buildGearPath(outerR, innerR, teeth), fill: "url(#gearBrass)", stroke: "#36250d", "stroke-width": 1.1 }));
    inner.appendChild(svgEl("circle", { cx: 0, cy: 0, r: innerR - 4, fill: "none", stroke: "#453012", "stroke-width": 1.1 }));
    for (let i = 0; i < 4; i++) {
      const ang = i * 90 * (Math.PI / 180);
      inner.appendChild(svgEl("line", {
        x1: Math.cos(ang) * holeR,
        y1: Math.sin(ang) * holeR,
        x2: Math.cos(ang) * (innerR - 4),
        y2: Math.sin(ang) * (innerR - 4),
        stroke: "#4c3515",
        "stroke-width": 3
      }));
    }
    inner.appendChild(svgEl("circle", { cx: 0, cy: 0, r: holeR, fill: "#f5f2ec", stroke: "#b79248", "stroke-width": 1.2 }));
    outer.appendChild(inner);
    this.svg.appendChild(outer);
    return inner;
  }

  private bindInteractions(): void {
    let dragging = false;
    let lastAngle = 0;

    const getPointerAngle = (e: PointerEvent): number => {
      const rect = this.stageEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
    };

    this.stageEl.addEventListener("pointerdown", (e) => {
      if (this.opts.isSensorLocked() || this.opts.isPaused?.()) return;
      dragging = true;
      this.stageEl.setPointerCapture(e.pointerId);
      lastAngle = getPointerAngle(e);
    });

    this.stageEl.addEventListener("pointermove", (e) => {
      if (this.opts.isPaused?.()) {
        dragging = false;
        return;
      }
      if (dragging) {
        const cur = getPointerAngle(e);
        const delta = shortestAngleDelta(lastAngle, cur);
        lastAngle = cur;
        this.targetHeading = normalizeDeg(this.targetHeading - delta);
        this.opts.onHeadingChange(this.targetHeading);
      } else if (!this.opts.isSensorLocked() && e.pointerType === "mouse") {
        // Gentle desktop hover tilt mirroring how a tilted phone behaves
        const rect = this.stageEl.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 20;
        const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 20;
        this.setTilt(nx, ny);
        this.opts.onTiltChange(nx, ny);
      }
    });

    this.stageEl.addEventListener("pointerleave", () => {
      if (!this.opts.isSensorLocked() && !this.opts.isPaused?.() && !dragging) {
        this.setTilt(0, 0);
        this.opts.onTiltChange(0, 0);
      }
    });

    this.stageEl.addEventListener("pointerup", () => { dragging = false; });
    this.stageEl.addEventListener("pointercancel", () => { dragging = false; });

    this.stageEl.addEventListener("keydown", (e) => {
      if (this.opts.isSensorLocked() || this.opts.isPaused?.()) return;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") {
        e.preventDefault();
        this.targetHeading = normalizeDeg(this.targetHeading + (e.shiftKey ? 15 : 3));
        this.opts.onHeadingChange(this.targetHeading);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
        e.preventDefault();
        this.targetHeading = normalizeDeg(this.targetHeading - (e.shiftKey ? 15 : 3));
        this.opts.onHeadingChange(this.targetHeading);
      }
    });
  }

  private startLoop(): void {
    const tick = (): void => {
      if (this.opts.isPaused?.()) {
        this.rafId = requestAnimationFrame(tick);
        return;
      }
      const diff = shortestAngleDelta(this.visualHeading, this.targetHeading);
      if (this.prefersReducedMotion.matches) {
        this.visualHeading += diff;
        this.needleHeading = this.visualHeading;
        this.visualTiltX = this.targetTiltX;
        this.visualTiltY = this.targetTiltY;
      } else {
        this.visualHeading += diff * 0.18;
        const needleDiff = shortestAngleDelta(this.needleHeading, this.visualHeading);
        this.needleVelocity = (this.needleVelocity + needleDiff * 0.14) * 0.78;
        this.needleHeading += this.needleVelocity;

        // Smooth physical damping for spirit-level coupled 3D compass tilt
        this.visualTiltX += (this.targetTiltX - this.visualTiltX) * 0.14;
        this.visualTiltY += (this.targetTiltY - this.visualTiltY) * 0.14;
      }

      // 1. Rotate dial & needle & counter-rotating bezel gears
      this.rotatingDial.setAttribute("transform", `rotate(${(-this.visualHeading).toFixed(2)} 210 210)`);
      this.needleGroup.setAttribute("transform", `rotate(${(-this.needleHeading).toFixed(2)} 210 210)`);

      const gDeg = this.visualHeading * 1.8;
      this.gearTL.setAttribute("transform", `rotate(${gDeg.toFixed(1)})`);
      this.gearTR.setAttribute("transform", `rotate(${(-gDeg * 0.85).toFixed(1)})`);
      this.gearBL.setAttribute("transform", `rotate(${(-gDeg * 0.95).toFixed(1)})`);
      this.gearBR.setAttribute("transform", `rotate(${(gDeg * 1.2).toFixed(1)})`);

      // 2. Apply subtle 3D physical tilt, extruded brass rim shift, cast shadow & specular glare
      // Subtle resting 3D angle (~6deg X) blended smoothly with live spirit-level pitch/roll (capped ±14deg)
      const rx = Math.max(-14, Math.min(16, 6 + this.visualTiltY * 0.42));
      const ry = Math.max(-14, Math.min(14, this.visualTiltX * 0.48));
      const rimX = -ry * 0.45;
      const rimY = 5.5 + rx * 0.35;
      const shadowX = -ry * 1.1;
      const shadowY = 14 + rx * 0.9;

      this.body3dEl.style.setProperty("--tilt-rx", `${rx.toFixed(2)}deg`);
      this.body3dEl.style.setProperty("--tilt-ry", `${ry.toFixed(2)}deg`);
      this.body3dEl.style.setProperty("--rim-x", `${rimX.toFixed(2)}px`);
      this.body3dEl.style.setProperty("--rim-y", `${rimY.toFixed(2)}px`);
      this.body3dEl.style.setProperty("--shadow-x", `${shadowX.toFixed(2)}px`);
      this.body3dEl.style.setProperty("--shadow-y", `${shadowY.toFixed(2)}px`);

      const glareX = 35 + this.visualTiltX * 1.15;
      const glareY = 26 + this.visualTiltY * 1.05;
      this.specularEl.style.setProperty("--glare-x", `${glareX.toFixed(1)}%`);
      this.specularEl.style.setProperty("--glare-y", `${glareY.toFixed(1)}%`);

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }
}
