import { SCENARIOS, SCENARIO_MAP, type ScenarioId } from "../data/zhouyi";

export interface VernierDialOptions {
  trackEl: HTMLElement;
  hintEl: HTMLElement;
  initialScenario: ScenarioId;
  onChange: (scenario: ScenarioId, isFinal: boolean) => void;
  onTick: () => void;
  onMicroTick?: () => void;
}

/**
 * Tactile horizontal vernier dial picker (横向刻度拨盘) with:
 * - Native Scroll Snap Events (scrollsnapchanging + scrollsnapchange) + rAF fallback
 * - Real-time center-distance perspective scale & opacity
 * - Fine ruler micro-ticks while scrubbing + weighted damped detent on each slot
 * - Mouse drag-to-scrub, horizontal wheel scrolling, tap-to-center & roving tabindex
 */
export class VernierDial {
  private trackEl: HTMLElement;
  private hintEl: HTMLElement;
  private items: HTMLButtonElement[] = [];
  private opts: VernierDialOptions;
  private lastIndex = 0;
  private lastMicroBucket = -1;
  private isReady = false;
  private prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  constructor(opts: VernierDialOptions) {
    this.trackEl = opts.trackEl;
    this.hintEl = opts.hintEl;
    this.opts = opts;

    this.renderItems(opts.initialScenario);
    this.bindEvents();

    const initialIdx = Math.max(0, SCENARIOS.findIndex((s) => s.id === opts.initialScenario));
    this.lastIndex = initialIdx;
    requestAnimationFrame(() => {
      this.scrollToIndex(initialIdx, false);
      this.applyActive(initialIdx, false);
      setTimeout(() => {
        this.isReady = true;
      }, 180);
    });
    window.addEventListener("resize", () => this.scrollToIndex(this.lastIndex, false));
  }

  public selectScenario(id: ScenarioId, smooth = true): void {
    const idx = SCENARIOS.findIndex((s) => s.id === id);
    if (idx === -1) return;
    this.scrollToIndex(idx, smooth);
    this.applyActive(idx, true);
  }

  private renderItems(initialId: ScenarioId): void {
    this.trackEl.innerHTML = "";
    this.items = SCENARIOS.map((scen) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "vernier-item";
      btn.dataset.scenario = scen.id;
      if (scen.id === initialId) {
        btn.classList.add("is-active");
        btn.setAttribute("aria-current", "true");
      }
      btn.innerHTML = `
        <span class="vernier-ticks" aria-hidden="true">
          <i></i><i></i><i></i><i class="major"></i><i></i><i></i><i></i>
        </span>
        <span class="vernier-label">${scen.label}</span>
      `;
      this.trackEl.appendChild(btn);
      return btn;
    });
  }

  private findClosestIndex(): number {
    const trackCenter = this.trackEl.scrollLeft + this.trackEl.clientWidth / 2;
    let closest = 0;
    let minDist = Infinity;
    this.items.forEach((item, idx) => {
      const itemCenter = item.offsetLeft + item.offsetWidth / 2;
      const dist = Math.abs(trackCenter - itemCenter);
      if (dist < minDist) {
        minDist = dist;
        closest = idx;
      }
    });
    return closest;
  }

  private paintPerspective(): void {
    const trackCenter = this.trackEl.scrollLeft + this.trackEl.clientWidth / 2;
    const halfW = Math.max(1, this.trackEl.clientWidth / 2);
    const reduced = this.prefersReducedMotion.matches;

    this.items.forEach((item) => {
      const itemCenter = item.offsetLeft + item.offsetWidth / 2;
      const dist = Math.abs(trackCenter - itemCenter);
      const norm = Math.min(1, dist / halfW);
      // Smooth bell-curve focus (1.0 at center, 0.0 beyond ~88px)
      const focus = Math.max(0, 1 - dist / 88);
      const smoothFocus = focus * focus * (3 - 2 * focus);

      const labelScale = reduced ? 1 : 0.92 + smoothFocus * 0.34; // 0.92 -> 1.26
      const opacity = 0.42 + (1 - norm) * 0.58;
      item.style.setProperty("--label-scale", labelScale.toFixed(3));
      item.style.opacity = opacity.toFixed(3);

      // Magnify surrounding tick bars smoothly relative to each tick's exact distance to center
      const ticks = item.querySelectorAll<HTMLElement>(".vernier-ticks i");
      const count = ticks.length;
      if (count > 0) {
        const itemLeft = item.offsetLeft;
        const itemW = item.offsetWidth;
        ticks.forEach((tick, tIdx) => {
          const tickX = itemLeft + ((tIdx + 0.5) / count) * itemW;
          const tickDist = Math.abs(trackCenter - tickX);
          const tFocus = Math.max(0, 1 - tickDist / 64);
          const tSmooth = tFocus * tFocus * (3 - 2 * tFocus);
          const isMajor = tick.classList.contains("major");
          const scaleY = reduced ? 1 : isMajor ? 1 + tSmooth * 0.32 : 1 + tSmooth * 0.52;
          const scaleX = reduced ? 1 : 1 + tSmooth * 0.35;
          tick.style.transform = `scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;
          if (!isMajor) {
            const alpha = 0.18 + tSmooth * 0.36;
            tick.style.backgroundColor = `rgba(29, 28, 26, ${alpha.toFixed(3)})`;
          }
        });
      }
    });
  }

  private checkMicroTick(): void {
    if (!this.isReady || !this.opts.onMicroTick) return;
    // 68px per item with 7 ticks -> ~17px per fine damped step between major detents
    const bucket = Math.round(this.trackEl.scrollLeft / 17);
    if (this.lastMicroBucket !== -1 && bucket !== this.lastMicroBucket) {
      // Skip micro-tick right on major slot centers (where the heavier vernierDetent plays)
      if (Math.abs(bucket % 4) !== 0) {
        this.opts.onMicroTick();
      }
    }
    this.lastMicroBucket = bucket;
  }

  private applyPending(idx: number): void {
    if (idx < 0 || !this.items[idx]) return;
    this.items.forEach((el, i) => el.classList.toggle("is-pending", i === idx));
    if (idx !== this.lastIndex) {
      this.lastIndex = idx;
      const id = this.items[idx].dataset.scenario as ScenarioId;
      this.hintEl.textContent = SCENARIO_MAP[id].hint;
      if (this.isReady) this.opts.onTick();
      this.opts.onChange(id, false);
    }
  }

  private applyActive(idx: number, emit = true): void {
    if (idx < 0 || !this.items[idx]) return;
    this.items.forEach((el, i) => {
      el.classList.remove("is-pending");
      el.classList.toggle("is-active", i === idx);
      if (i === idx) el.setAttribute("aria-current", "true");
      else el.removeAttribute("aria-current");
    });
    const id = this.items[idx].dataset.scenario as ScenarioId;
    const changed = idx !== this.lastIndex;
    this.lastIndex = idx;
    this.hintEl.textContent = SCENARIO_MAP[id].hint;
    this.paintPerspective();
    if (emit && changed && this.isReady) {
      this.opts.onTick();
    }
    if (emit) {
      this.opts.onChange(id, true);
    }
  }

  private scrollToIndex(idx: number, smooth: boolean): void {
    const item = this.items[idx];
    if (!item) return;
    const targetLeft = item.offsetLeft + item.offsetWidth / 2 - this.trackEl.clientWidth / 2;
    this.trackEl.scrollTo({
      left: targetLeft,
      behavior: smooth && !this.prefersReducedMotion.matches ? "smooth" : "auto"
    });
  }

  private bindEvents(): void {
    let draggedDist = 0;

    // Click any visible item to snap it to center
    this.items.forEach((item, idx) => {
      item.addEventListener("click", () => {
        if (draggedDist > 6) return;
        this.scrollToIndex(idx, true);
        this.applyActive(idx, true);
      });
    });

    // Native Scroll Snap Events with mandatory geometric rAF + scrollend fallback
    if ("onscrollsnapchanging" in HTMLElement.prototype) {
      this.trackEl.addEventListener("scrollsnapchanging", (event) => {
        const snapEvent = event as Event & { snapTargetInline?: Element | null };
        const idx = this.items.indexOf(snapEvent.snapTargetInline as HTMLButtonElement);
        if (idx !== -1) this.applyPending(idx);
      });
      this.trackEl.addEventListener("scrollsnapchange", (event) => {
        const snapEvent = event as Event & { snapTargetInline?: Element | null };
        const idx = this.items.indexOf(snapEvent.snapTargetInline as HTMLButtonElement);
        if (idx !== -1) this.applyActive(idx, true);
      });
      let paintRaf: number | null = null;
      this.trackEl.addEventListener(
        "scroll",
        () => {
          if (paintRaf !== null) return;
          paintRaf = requestAnimationFrame(() => {
            paintRaf = null;
            this.paintPerspective();
            this.checkMicroTick();
          });
        },
        { passive: true }
      );
    } else {
      let scrollTimer: ReturnType<typeof setTimeout> | undefined;
      let rafId: number | null = null;
      this.trackEl.addEventListener(
        "scroll",
        () => {
          if (rafId === null) {
            rafId = requestAnimationFrame(() => {
              rafId = null;
              this.paintPerspective();
              this.checkMicroTick();
              this.applyPending(this.findClosestIndex());
            });
          }
          clearTimeout(scrollTimer);
          scrollTimer = setTimeout(() => this.applyActive(this.findClosestIndex(), true), 110);
        },
        { passive: true }
      );
      this.trackEl.addEventListener("scrollend", () => {
        clearTimeout(scrollTimer);
        this.applyActive(this.findClosestIndex(), true);
      });
    }

    // Desktop mouse drag-to-scrub & vertical-to-horizontal wheel scrolling
    let pointerDown = false;
    let startX = 0;
    let startScrollLeft = 0;

    this.trackEl.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse") return;
      pointerDown = true;
      draggedDist = 0;
      startX = e.clientX;
      startScrollLeft = this.trackEl.scrollLeft;
      this.trackEl.classList.add("is-dragging");
    });

    window.addEventListener("pointermove", (e) => {
      if (!pointerDown) return;
      const dx = e.clientX - startX;
      draggedDist = Math.abs(dx);
      this.trackEl.scrollLeft = startScrollLeft - dx;
    });

    window.addEventListener("pointerup", () => {
      if (!pointerDown) return;
      pointerDown = false;
      this.trackEl.classList.remove("is-dragging");
      if (draggedDist > 4) {
        const idx = this.findClosestIndex();
        this.scrollToIndex(idx, true);
        this.applyActive(idx, true);
      }
      setTimeout(() => {
        draggedDist = 0;
      }, 0);
    });

    this.trackEl.addEventListener(
      "wheel",
      (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          this.trackEl.scrollLeft += e.deltaY * 0.7;
        }
      },
      { passive: false }
    );

    // Roving tabindex fallback where native focusgroup is unavailable
    if (!("focusGroup" in HTMLElement.prototype)) {
      this.trackEl.setAttribute("role", "toolbar");
      const syncTabIndex = (): void => {
        let cur = this.items.indexOf(document.activeElement as HTMLButtonElement);
        if (cur < 0) cur = Math.max(0, this.items.findIndex((el) => el.getAttribute("aria-current") === "true"));
        this.items.forEach((el, i) => {
          el.tabIndex = i === cur ? 0 : -1;
        });
      };
      this.trackEl.addEventListener("focusin", syncTabIndex);
      this.trackEl.addEventListener(
        "keydown",
        (e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          const cur = Math.max(0, this.items.indexOf(document.activeElement as HTMLButtonElement));
          const next = (cur + (e.key === "ArrowLeft" ? -1 : 1) + this.items.length) % this.items.length;
          e.preventDefault();
          this.items.forEach((el, i) => {
            el.tabIndex = i === next ? 0 : -1;
          });
          this.items[next].focus({ preventScroll: true });
          this.scrollToIndex(next, true);
          this.applyActive(next, true);
        },
        true
      );
      syncTabIndex();
    }
  }
}
