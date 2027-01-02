import "./styles/main.css";
import {
  SCENARIO_MAP,
  computeReading,
  normalizeDeg,
  toChineseNum,
  type DerivationMode,
  type ReadingResult,
  type ScenarioId
} from "./data/zhouyi";
import { MechanicalAudio } from "./utils/audio";
import { CompassSensorManager } from "./utils/sensors";
import { CompassDial } from "./components/CompassDial";
import { VernierDial } from "./components/VernierDial";
import { exportPaperSlipPoster } from "./utils/poster";

interface SavedReadingItem {
  id: string;
  time: string;
  deg: number;
  dir: string;
  scenario: ScenarioId;
  scenarioLabel: string;
  hexTitle: string;
  trait: string;
  headingVal: number;
}

const HISTORY_STORAGE_KEY = "zhouyi_compass_history_v1";
const SENSOR_PREF_STORAGE_KEY = "zhouyi_sensor_permission_v1";
const SOUND_PREF_STORAGE_KEY = "zhouyi_sound_enabled_v1";

type SensorPref = "granted" | "paused" | null;

function loadSensorPref(): SensorPref {
  try {
    const val = localStorage.getItem(SENSOR_PREF_STORAGE_KEY);
    if (val === "granted" || val === "paused") return val;
    return null;
  } catch {
    return null;
  }
}

function saveSensorPref(pref: SensorPref): void {
  try {
    if (pref === null) {
      localStorage.removeItem(SENSOR_PREF_STORAGE_KEY);
    } else {
      localStorage.setItem(SENSOR_PREF_STORAGE_KEY, pref);
    }
  } catch {
    // Ignore storage errors
  }
}

function loadSoundPref(): boolean {
  try {
    const val = localStorage.getItem(SOUND_PREF_STORAGE_KEY);
    if (val === "0" || val === "false") return false;
    return true;
  } catch {
    return true;
  }
}

function saveSoundPref(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_PREF_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Ignore storage errors
  }
}

const RESONANCE_PREF_STORAGE_KEY = "zhouyi_resonance_guide_v1";

function loadResonancePref(): boolean {
  try {
    const val = localStorage.getItem(RESONANCE_PREF_STORAGE_KEY);
    if (val === "0" || val === "false") return false;
    return true;
  } catch {
    return true;
  }
}

function saveResonancePref(enabled: boolean): void {
  try {
    localStorage.setItem(RESONANCE_PREF_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Ignore storage errors
  }
}

function loadHistory(): SavedReadingItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: SavedReadingItem[]): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {
    // Ignore storage quota errors
  }
}

function renderYaoStack(container: HTMLElement, linesTopDown: number[]): void {
  container.innerHTML = "";
  linesTopDown.forEach((isYang) => {
    const row = document.createElement("span");
    if (isYang) {
      row.className = "yao-solid";
    } else {
      row.className = "yao-broken";
      row.innerHTML = "<span></span><span></span>";
    }
    container.appendChild(row);
  });
}

function setupDialogLightDismissFallback(dialogs: HTMLDialogElement[]): void {
  dialogs.forEach((dlg) => {
    dlg.addEventListener("close", () => {
      dlg.returnValue = "";
    });
  });

  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const isOutside = (e: PointerEvent, dialog: HTMLDialogElement): boolean => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    dialogs.forEach((dialog) => {
      let pressedOutside = false;
      dialog.addEventListener("pointerdown", (e) => {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener("pointerup", (e) => {
        if (pressedOutside && isOutside(e, dialog)) dialog.close();
      });
    });
  }
}

function bootstrap(): void {
  // Core state
  let currentHeading = 180;
  let currentScenario: ScenarioId = "oracle";
  let derivationMode: DerivationMode = "time";
  let lastMountainIdx = -1;
  let lastMicroStep = -1;
  let activeSlipReading: ReadingResult | null = null;
  let history: SavedReadingItem[] = loadHistory();

  const audio = new MechanicalAudio();
  audio.bindGlobalUnlock();

  // DOM references
  const readoutDeg = document.getElementById("readoutDeg")!;
  const readoutDir = document.getElementById("readoutDir")!;
  const readoutGua = document.getElementById("readoutGua")!;
  const readoutMtn = document.getElementById("readoutMtn")!;
  const sitFaceText = document.getElementById("sitFaceText")!;

  const spiritDot = document.getElementById("spiritDot")!;
  const levelStatus = document.getElementById("levelStatus")!;
  const tiltReadout = document.getElementById("tiltReadout")!;

  const dialStage = document.getElementById("dialStage")!;
  const compass3dBody = document.getElementById("compass3dBody")!;
  const compassSvg = document.getElementById("compassSvg") as unknown as SVGSVGElement;
  const dialSpecular = document.getElementById("dialSpecular")!;

  const btnSensor = document.getElementById("btnSensor")!;
  const sensorLabel = document.getElementById("sensorLabel")!;
  const sensorNotice = document.getElementById("sensorNotice")!;

  const btnSound = document.getElementById("btnSound")!;
  const iconSoundOn = document.getElementById("iconSoundOn")!;
  const iconSoundOff = document.getElementById("iconSoundOff")!;

  const syncSoundUI = (enabled: boolean): void => {
    btnSound.setAttribute("aria-pressed", String(enabled));
    iconSoundOn.hidden = !enabled;
    iconSoundOff.hidden = enabled;
  };
  const initialSoundEnabled = loadSoundPref();
  audio.setEnabled(initialSoundEnabled);
  syncSoundUI(initialSoundEnabled);

  const btnHistory = document.getElementById("btnHistory")!;
  const historyBadge = document.getElementById("historyBadge")!;
  const historyList = document.getElementById("historyList")!;
  const btnClearHistory = document.getElementById("btnClearHistory")!;

  const readingDialog = document.getElementById("readingDialog") as HTMLDialogElement;
  const historyDialog = document.getElementById("historyDialog") as HTMLDialogElement;
  const settingsDialog = document.getElementById("settingsDialog") as HTMLDialogElement;
  const verticalScrollBox = document.getElementById("verticalScrollBox")!;

  const shichenBadge = document.getElementById("shichenBadge")!;
  const sliderMtnLabel = document.getElementById("sliderMtnLabel")!;
  const tiltXSlider = document.getElementById("tiltXSlider") as HTMLInputElement;
  const tiltYSlider = document.getElementById("tiltYSlider") as HTMLInputElement;
  const tiltXVal = document.getElementById("tiltXVal")!;
  const tiltYVal = document.getElementById("tiltYVal")!;

  setupDialogLightDismissFallback([readingDialog, historyDialog, settingsDialog]);

  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  function showNotice(msg: string, duration = 3600): void {
    sensorNotice.textContent = msg;
    sensorNotice.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
      sensorNotice.hidden = true;
    }, duration);
  }

  /**
   * Synchronizes the top spirit level bubble + status label with the exact same
   * (tiltX, tiltY) vector driving the 3D brass compass tilt.
   */
  function syncSpiritLevelUI(tiltX: number, tiltY: number): void {
    const cx = Math.max(-28, Math.min(28, tiltX));
    const cy = Math.max(-28, Math.min(28, tiltY));

    // Real spirit-level physics: air bubble floats opposite to downward tilt
    const bx = (-cx / 28) * 9;
    const by = (-cy / 28) * 9;
    spiritDot.style.transform = `translate3d(${bx.toFixed(1)}px, ${by.toFixed(1)}px, 0)`;

    const mag = Math.hypot(cx, cy);
    spiritDot.classList.remove("is-tilted", "is-steep");
    if (mag < 5) {
      levelStatus.textContent = "盘面水平";
      levelStatus.style.color = "#467452";
    } else if (mag < 15) {
      levelStatus.textContent = "微微倾斜";
      levelStatus.style.color = "#9a7838";
      spiritDot.classList.add("is-tilted");
    } else {
      levelStatus.textContent = "倾斜较大";
      levelStatus.style.color = "#b53226";
      spiritDot.classList.add("is-steep");
    }

    tiltReadout.textContent = `${Math.round(cx)}° · ${Math.round(cy)}°`;
    tiltXVal.textContent = `${Math.round(cx)}°`;
    tiltYVal.textContent = `${Math.round(cy)}°`;
    tiltXSlider.value = String(Math.round(Math.max(-25, Math.min(25, cx))));
    tiltYSlider.value = String(Math.round(Math.max(-25, Math.min(25, cy))));
  }

  let isDivinating = false;
  const isReadingModalOpen = (): boolean => readingDialog.open || historyDialog.open || isDivinating;
  let resonanceGuideEnabled = loadResonancePref();
  let resonanceLockLatched = false;

  const instrumentStage = document.querySelector<HTMLElement>(".instrument-stage")!;
  const divinationOverlay = document.getElementById("divinationOverlay")!;
  const ritualSubLabel = document.getElementById("ritualSubLabel")!;
  const ritualYaoStack = document.getElementById("ritualYaoStack")!;
  const ritualTitle = document.getElementById("ritualTitle")!;

  const btnResonanceGuide = document.getElementById("btnResonanceGuide")!;
  const resonanceTargetLabel = document.getElementById("resonanceTargetLabel")!;
  const dialogAuspiciousBadge = document.getElementById("dialogAuspiciousBadge")!;
  btnResonanceGuide.setAttribute("aria-checked", String(resonanceGuideEnabled));

  readingDialog.addEventListener("close", () => {
    lastMountainIdx = -1;
    lastMicroStep = -1;
    resonanceLockLatched = false;
  });
  historyDialog.addEventListener("close", () => {
    lastMountainIdx = -1;
    lastMicroStep = -1;
    resonanceLockLatched = false;
  });

  function updateReadout(deg: number, allowResonanceFeedback = true): void {
    const r = computeReading(deg, currentScenario, derivationMode);
    const scen = SCENARIO_MAP[currentScenario];
    const res = r.resonance;

    readoutDeg.textContent = `${r.deg}°`;
    readoutDir.textContent = r.upper.dir;
    readoutGua.textContent = `${r.upper.name}宫`;
    readoutMtn.textContent = `${r.mtn.name}山`;

    resonanceTargetLabel.textContent = `当前利向：${res.target.gua.name}宫${res.target.gua.dir}（${res.target.yaoLabel}）`;

    sitFaceText.classList.remove("is-resonance-near", "is-resonance-locked");
    if (resonanceGuideEnabled && res.tier === "locked") {
      sitFaceText.textContent = `✦ 契合${scen.label}利向 · ${res.target.gua.name}宫${res.target.gua.dir}（${res.target.yaoLabel}）`;
      sitFaceText.classList.add("is-resonance-locked");
    } else if (resonanceGuideEnabled && res.tier === "near") {
      sitFaceText.textContent = `近${scen.label}利向 · ${res.target.gua.name}宫${res.target.gua.dir}（偏 ${Math.round(res.delta)}°）`;
      sitFaceText.classList.add("is-resonance-near");
    } else {
      sitFaceText.textContent = `坐${r.oppGua.name}向${r.upper.name} · 坐${r.oppMtn.name}向${r.mtn.name}`;
    }

    compass.setAuspiciousTarget(resonanceGuideEnabled ? res.target.deg : null);
    compass.setResonance(
      resonanceGuideEnabled ? res.proximity : 0,
      resonanceGuideEnabled && res.tier === "locked"
    );

    dialStage.setAttribute("aria-valuenow", String(r.deg));
    const low = normalizeDeg(r.mtn.deg - 7.5);
    const high = normalizeDeg(r.mtn.deg + 7.5);
    sliderMtnLabel.textContent = `${r.mtn.name}山（${low}°–${high}°）`;
    shichenBadge.textContent = `${r.shichen.name}（${r.shichen.range}时）`;

    const microStep = Math.floor(normalizeDeg(deg) / 5);
    if (!isReadingModalOpen() && lastMountainIdx !== -1 && allowResonanceFeedback) {
      const activeProximity = resonanceGuideEnabled ? res.proximity : 0;
      if (lastMountainIdx !== r.mtn.idx) {
        audio.compassDetent(r.mtn.deg % 45 === 0, activeProximity);
      } else if (lastMicroStep !== -1 && lastMicroStep !== microStep) {
        audio.compassMicroTick(activeProximity);
      }

      if (resonanceGuideEnabled) {
        if (res.tier === "locked") {
          if (!resonanceLockLatched) {
            resonanceLockLatched = true;
            audio.resonanceLock();
          }
        } else {
          if (res.delta > 10) {
            resonanceLockLatched = false;
          }
          if (!resonanceLockLatched && (res.tier === "near" || res.tier === "outer")) {
            audio.resonancePulse(res.tier, res.proximity);
          }
        }
      }
    }
    lastMountainIdx = r.mtn.idx;
    lastMicroStep = microStep;
  }

  // Instantiate mobile sensor manager (Magnetic North + Spirit-Level Tilt)
  const sensors = new CompassSensorManager({
    onReading: ({ heading, tiltX, tiltY, accuracy }) => {
      // Lock compass rotation, 3D tilt, and ticks while the user is reading a paper slip
      if (isReadingModalOpen()) return;

      if (heading !== null) {
        currentHeading = heading;
        compass.setHeading(heading);
        updateReadout(heading);
      }
      // Feed live phone tilt directly to BOTH the 3D brass compass and the spirit level
      compass.setTilt(tiltX, tiltY);
      syncSpiritLevelUI(tiltX, tiltY);

      if (accuracy !== null && (accuracy < 0 || accuracy > 35)) {
        showNotice("检测到周边磁干扰，请远离金属并以 ∞ 字轻晃手机校准。", 4500);
      }
    },
    onStatusChange: (active, msg) => {
      btnSensor.setAttribute("aria-pressed", String(active));
      sensorLabel.textContent = active ? "感应中" : "实景感应";
      if (active) audio.lockClick();
      if (msg) showNotice(msg, 3800);
      if (!active) {
        compass.setTilt(0, 0);
        syncSpiritLevelUI(0, 0);
      }
    }
  });

  // Instantiate 3D Antique Brass Mechanical Compass
  const compass = new CompassDial({
    svg: compassSvg,
    stageEl: dialStage,
    body3dEl: compass3dBody,
    specularEl: dialSpecular,
    isSensorLocked: () => sensors.isActive() || isReadingModalOpen(),
    isPaused: () => isReadingModalOpen(),
    onHeadingChange: (heading) => {
      if (isReadingModalOpen()) return;
      currentHeading = heading;
      updateReadout(heading);
    },
    onTiltChange: (tx, ty) => {
      if (isReadingModalOpen()) return;
      syncSpiritLevelUI(tx, ty);
    }
  });

  // Instantiate Horizontal Mechanical Vernier Dial (8 themes)
  const vernierDial = new VernierDial({
    trackEl: document.getElementById("vernierTrack")!,
    hintEl: document.getElementById("vernierSubHint")!,
    initialScenario: currentScenario,
    onTick: () => audio.vernierDetent(),
    onMicroTick: () => audio.vernierMicroTick(),
    onChange: (scenario) => {
      currentScenario = scenario;
      resonanceLockLatched = false;
      updateReadout(currentHeading, false);
    }
  });

  // Vertical Rice-Paper Slip Modal
  function openPaperSlip(
    recordToHistory = true,
    precomputed?: ReadingResult,
    playLatchSound = true
  ): void {
    const r = precomputed ?? computeReading(currentHeading, currentScenario, derivationMode);
    activeSlipReading = r;
    const scen = SCENARIO_MAP[r.scenario];
    const numCn = toChineseNum(r.hex.num);

    renderYaoStack(document.getElementById("dialogYao")!, r.sixLinesTopDown);
    document.getElementById("dialogBearingPill")!.textContent =
      `${r.deg}° · ${r.upper.dir} · ${r.upper.name}宫 · ${r.mtn.name}山`;
    dialogAuspiciousBadge.hidden = !r.resonance.isAuspicious;
    document.getElementById("dialogStructure")!.textContent =
      `${r.upper.name}上${r.lower.name}下 · 五行${r.wuxing}`;
    document.getElementById("dialogSeal")!.innerHTML = scen.seal.map((ch) => `<span>${ch}</span>`).join("");

    document.getElementById("dialogHexTitle")!.textContent = `第${numCn}卦 · ${r.hex.name}`;
    document.getElementById("dialogTrait")!.textContent = r.hex.trait;
    document.getElementById("dialogClassic")!.textContent = r.hex.classic;
    document.getElementById("dialogClassicModern")!.textContent = r.hex.modern;
    document.getElementById("dialogAdviceHeading")!.textContent = scen.titlePrefix;
    document.getElementById("dialogAdviceBody")!.textContent = scen.lead(r.upper, r.lower, r.hex);
    document.getElementById("dialogYi")!.textContent = r.hex.yi.replace(/、/g, " · ");
    document.getElementById("dialogJi")!.textContent = r.hex.ji.replace(/、/g, " · ");
    document.getElementById("dialogElementTip")!.textContent = r.upper.colorTip;
    document.getElementById("dialogDerivation")!.textContent =
      `${derivationMode === "sit" ? "坐向成卦" : "时空合卦"} · 右起竖读`;
    document.getElementById("dialogTimeMark")!.textContent = `${r.shichen.name}定盘`;

    if (recordToHistory) {
      const timeStr = new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
      history.unshift({
        id: `${Date.now()}`,
        time: timeStr,
        deg: r.deg,
        dir: `${r.upper.dir} · ${r.upper.name}宫 · ${r.mtn.name}山`,
        scenario: r.scenario,
        scenarioLabel: scen.label,
        hexTitle: `第${numCn}卦 · ${r.hex.name}`,
        trait: r.hex.trait,
        headingVal: currentHeading
      });
      history = history.slice(0, 20);
      saveHistory(history);
      renderHistory();
    }

    if (playLatchSound) {
      audio.tick(true);
    }
    audio.paperUnfurl();
    readingDialog.showModal();
    verticalScrollBox.scrollLeft = 0;
  }

  // Scheme A Ritual: Lock dial -> draw 6 yao lines bottom-to-top (初爻→上爻) -> reveal hexagram -> unfurl paper slip
  let ritualTimers: ReturnType<typeof setTimeout>[] = [];
  let ritualPendingReading: ReadingResult | null = null;

  function finishDivinationRitual(): void {
    ritualTimers.forEach((t) => clearTimeout(t));
    ritualTimers = [];
    const locked = ritualPendingReading;
    ritualPendingReading = null;
    divinationOverlay.hidden = true;
    divinationOverlay.classList.remove("is-leaving");
    instrumentStage.classList.remove("is-divining");
    isDivinating = false;
    if (locked) {
      openPaperSlip(true, locked, false);
    }
  }

  divinationOverlay.addEventListener("click", () => {
    if (!isDivinating) return;
    finishDivinationRitual();
  });

  function runDivinationRitual(): void {
    if (isDivinating) return;
    const locked = computeReading(currentHeading, currentScenario, derivationMode);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      openPaperSlip(true, locked, true);
      return;
    }

    isDivinating = true;
    ritualPendingReading = locked;
    audio.lockClick();

    const numCn = toChineseNum(locked.hex.num);
    ritualSubLabel.textContent = `${locked.shichen.name} · ${locked.upper.name}宫${locked.mtn.name}山`;
    ritualTitle.textContent = "定盘起卦";
    ritualTitle.classList.remove("is-formed");

    ritualYaoStack.innerHTML = "";
    const rows: HTMLElement[] = locked.sixLinesTopDown.map((isYang) => {
      const row = document.createElement("div");
      row.className = "ritual-yao-row";
      row.innerHTML = isYang
        ? `<span class="ritual-yao-bar"></span>`
        : `<span class="ritual-yao-bar"></span><span class="ritual-yao-bar"></span>`;
      ritualYaoStack.appendChild(row);
      return row;
    });

    instrumentStage.classList.add("is-divining");
    divinationOverlay.classList.remove("is-leaving");
    divinationOverlay.hidden = false;

    // Draw 6 yao lines bottom-to-top (index 5 = 初爻 ... index 0 = 上爻)
    for (let step = 0; step < 6; step++) {
      const rowIdx = 5 - step;
      const isYang = locked.sixLinesTopDown[rowIdx] === 1;
      const timer = setTimeout(() => {
        rows[rowIdx]?.classList.add("is-drawn");
        audio.yaoStroke(step, isYang);
      }, 280 + step * 130);
      ritualTimers.push(timer);
    }

    // Complete hexagram announcement
    ritualTimers.push(
      setTimeout(() => {
        rows.forEach((row) => row.classList.add("is-complete"));
        ritualTitle.textContent = `第${numCn}卦 · ${locked.hex.name}`;
        ritualTitle.classList.add("is-formed");
        audio.divinationComplete();
      }, 1110)
    );

    // Smooth fade out into top-to-bottom paper scroll unroll
    ritualTimers.push(
      setTimeout(() => {
        divinationOverlay.classList.add("is-leaving");
      }, 1460)
    );

    ritualTimers.push(
      setTimeout(() => {
        finishDivinationRitual();
      }, 1660)
    );
  }

  function renderHistory(): void {
    if (history.length === 0) {
      historyBadge.hidden = true;
      btnClearHistory.hidden = true;
      historyList.innerHTML = `<p class="empty-hint">尚未取签，转动罗盘后点击「定盘取签」即可留存。</p>`;
      return;
    }

    historyBadge.hidden = false;
    historyBadge.textContent = String(history.length);
    btnClearHistory.hidden = false;
    historyList.innerHTML = "";

    history.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "history-item-btn";
      btn.innerHTML = `
        <div>
          <div class="history-item-title">${item.hexTitle} <span class="history-item-trait">· ${item.trait}</span></div>
          <div class="history-item-meta">${item.deg}° · ${item.dir}</div>
        </div>
        <div class="history-item-right">
          <span class="slip-peek-tag">${item.scenarioLabel}</span>
          <div class="history-item-time">${item.time}</div>
        </div>
      `;
      btn.addEventListener("click", () => {
        historyDialog.close();
        currentHeading = item.headingVal;
        compass.setHeading(currentHeading);
        vernierDial.selectScenario(item.scenario, false);
        updateReadout(currentHeading);
        openPaperSlip(false);
      });
      historyList.appendChild(btn);
    });
  }

  const sensorPromptCard = document.getElementById("sensorPromptCard")!;
  const btnPromptEnableSensor = document.getElementById("btnPromptEnableSensor")!;
  const btnPromptDismissSensor = document.getElementById("btnPromptDismissSensor")!;

  async function enableSensorsAndPersist(silent = false, skipPermissionRequest = false): Promise<boolean> {
    const ok = await sensors.start({ silent, skipPermissionRequest });
    if (ok) {
      saveSensorPref("granted");
      sensorPromptCard.hidden = true;
    }
    return ok;
  }

  // Wire controls
  btnSensor.addEventListener("click", () => {
    audio.unlock();
    sensorPromptCard.hidden = true;
    if (sensors.isActive()) {
      sensors.stop();
      saveSensorPref("paused");
    } else {
      void enableSensorsAndPersist(false, false);
    }
  });

  btnPromptEnableSensor.addEventListener("click", () => {
    audio.unlock();
    void enableSensorsAndPersist(false, false);
  });

  btnPromptDismissSensor.addEventListener("click", () => {
    audio.unlock();
    audio.tick(false);
    sensorPromptCard.hidden = true;
  });

  /**
   * Default startup sensor check:
   * 1. Probe passively (~550ms) to see if the device is already streaming orientation data.
   *    - If yes: persist "granted" and auto-start silently (unless user explicitly paused it), never prompting.
   * 2. If not active yet on a mobile sensor-capable device:
   *    - If previously "granted": DO NOT show the reminder again; silently auto-resume on the user's
   *      first touch/click (for iOS cold-start gesture requirement).
   *    - If never granted before (null): display the floating reminder card prompting to enable sensor access.
   */
  async function checkInitialSensorPermission(): Promise<void> {
    const savedPref = loadSensorPref();
    const alreadyStreaming = await sensors.probeActive(550);

    if (alreadyStreaming) {
      if (savedPref !== "paused") {
        await enableSensorsAndPersist(true, true);
      } else {
        // Sensor is permitted by browser, user just paused it previously — do not prompt
        sensorPromptCard.hidden = true;
      }
      return;
    }

    if (!CompassSensorManager.isMobileSensorDevice()) {
      return;
    }

    if (savedPref === "granted") {
      // Previously enabled: never show reminder again.
      sensorPromptCard.hidden = true;
      if (!CompassSensorManager.requiresExplicitPermission()) {
        // Android / non-iOS: start immediately without waiting for a tap
        await enableSensorsAndPersist(true, true);
        return;
      }

      // iOS requires a real click gesture to re-confirm DeviceOrientationEvent permission
      // after a cold start; ignore clicks on #btnSensor itself to avoid racing its handler.
      const autoResume = (ev: Event): void => {
        const target = ev.target as Node | null;
        if (target && btnSensor.contains(target)) {
          window.removeEventListener("click", autoResume, true);
          return;
        }
        window.removeEventListener("click", autoResume, true);
        if (!sensors.isActive() && loadSensorPref() === "granted") {
          void enableSensorsAndPersist(true, false);
        }
      };
      window.addEventListener("click", autoResume, true);
      return;
    }

    if (savedPref === "paused") {
      return;
    }

    // Never enabled yet and sensor is not active -> gently remind the user
    sensorPromptCard.hidden = false;
  }

  btnSound.addEventListener("click", () => {
    const nextEnabled = !audio.enabled;
    audio.setEnabled(nextEnabled);
    saveSoundPref(nextEnabled);
    if (nextEnabled) audio.unlock();
    syncSoundUI(audio.enabled);
    if (audio.enabled) audio.tick(true);
  });

  document.getElementById("btnLockReading")!.addEventListener("click", () => {
    audio.unlock();
    runDivinationRitual();
  });
  document.getElementById("btnSavePoster")!.addEventListener("click", () => {
    if (!activeSlipReading) return;
    audio.tick(false);
    void exportPaperSlipPoster(activeSlipReading);
  });

  btnHistory.addEventListener("click", () => {
    audio.tick(false);
    historyDialog.showModal();
  });

  btnClearHistory.addEventListener("click", () => {
    history = [];
    saveHistory(history);
    renderHistory();
  });

  document.getElementById("btnSettings")!.addEventListener("click", () => {
    audio.tick(false);
    settingsDialog.showModal();
  });

  document.getElementById("btnSpiritLevel")!.addEventListener("click", () => {
    audio.tick(false);
    settingsDialog.showModal();
  });

  // Settings modal interactions
  const modeTimeBtn = document.getElementById("modeTimeBtn")!;
  const modeSitBtn = document.getElementById("modeSitBtn")!;
  const formulaNote = document.getElementById("formulaNote")!;

  function setMode(mode: DerivationMode): void {
    derivationMode = mode;
    modeTimeBtn.classList.toggle("is-selected", mode === "time");
    modeSitBtn.classList.toggle("is-selected", mode === "sit");
    formulaNote.textContent =
      mode === "time"
        ? "上卦取所指方位（向卦），下卦合当前时辰与所选事类起数，动态映射六十四卦。"
        : "上卦取所指方位（向卦），下卦取正后方背靠方位（坐卦），呈现经典八对坐向成卦。";
    audio.tick(false);
    updateReadout(currentHeading);
  }

  modeTimeBtn.addEventListener("click", () => setMode("time"));
  modeSitBtn.addEventListener("click", () => setMode("sit"));

  btnResonanceGuide.addEventListener("click", () => {
    audio.unlock();
    resonanceGuideEnabled = !resonanceGuideEnabled;
    resonanceLockLatched = false;
    saveResonancePref(resonanceGuideEnabled);
    btnResonanceGuide.setAttribute("aria-checked", String(resonanceGuideEnabled));
    audio.tick(false);
    updateReadout(currentHeading, false);
  });

  document.querySelectorAll<HTMLButtonElement>("#quickDirections button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const deg = Number(btn.dataset.deg || "0");
      currentHeading = deg;
      compass.setHeading(deg);
      updateReadout(deg);
      audio.tick(false);
    });
  });

  let lastSliderTiltKey = "0,0";
  const applyManualTilt = (withAudio = false): void => {
    const tx = Number(tiltXSlider.value);
    const ty = Number(tiltYSlider.value);
    compass.setTilt(tx, ty);
    syncSpiritLevelUI(tx, ty);
    if (withAudio) {
      const key = `${Math.round(tx / 2)},${Math.round(ty / 2)}`;
      if (key !== lastSliderTiltKey) {
        lastSliderTiltKey = key;
        if (tx === 0 || ty === 0) {
          audio.vernierDetent();
        } else {
          audio.vernierMicroTick();
        }
      }
    }
  };
  tiltXSlider.addEventListener("input", () => applyManualTilt(true));
  tiltYSlider.addEventListener("input", () => applyManualTilt(true));
  document.getElementById("btnResetTilt")!.addEventListener("click", () => {
    tiltXSlider.value = "0";
    tiltYSlider.value = "0";
    applyManualTilt(false);
    audio.vernierDetent();
  });

  // Initial sync & startup orientation permission check
  renderHistory();
  updateReadout(currentHeading);
  syncSpiritLevelUI(0, 0);
  void checkInitialSensorPermission();
}

bootstrap();
