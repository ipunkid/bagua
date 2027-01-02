import { SCENARIO_MAP, toChineseNum, type ReadingResult } from "../data/zhouyi";

const FONT_SERIF = '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", serif';

interface VerticalColumnSpec {
  kind: "text" | "divider";
  text?: string;
  font?: string;
  color?: string;
  lineHeight?: number;
  colStep?: number;
  badge?: {
    char: string;
    color: string;
    fill: string;
    shape: "circle" | "square";
  };
  gapAfter?: number;
}

/**
 * Counts how many vertical columns a string will occupy given startY, maxY, and lineHeight.
 */
function measureColumnCount(text: string, startY: number, maxY: number, lineHeight: number): number {
  const chars = [...text];
  if (chars.length === 0) return 1;
  let cols = 1;
  let y = startY;
  for (let i = 0; i < chars.length; i++) {
    if (y > maxY) {
      cols += 1;
      y = startY;
    }
    y += lineHeight;
  }
  return cols;
}

/**
 * Draws a vertical string top-to-bottom on a Canvas 2D context, automatically wrapping
 * into additional columns right-to-left when hitting maxY. Returns the next X column position.
 */
function drawVerticalText(
  ctx: CanvasRenderingContext2D,
  text: string,
  startX: number,
  startY: number,
  maxY: number,
  lineHeight: number,
  colStep: number,
  wrapStartY = startY
): number {
  let x = startX;
  let y = startY;
  const chars = [...text];

  for (const ch of chars) {
    if (y > maxY) {
      x -= colStep;
      y = wrapStartY;
    }
    const isPunc = ch === "，" || ch === "。" || ch === "、" || ch === "；" || ch === "·" || ch === "：";
    if (isPunc) {
      ctx.save();
      ctx.translate(x + (ch === "·" ? 0 : 6), y - (ch === "·" ? 2 : 6));
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    } else {
      ctx.fillText(ch, x, y);
    }
    y += lineHeight;
  }
  return x - colStep;
}

function drawBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  char: string,
  color: string,
  fill: string,
  shape: "circle" | "square"
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = fill;
  ctx.lineWidth = 1.8;

  if (shape === "circle") {
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    const s = 30;
    const r = 6;
    const left = x - s / 2;
    const top = y - s / 2;
    ctx.beginPath();
    ctx.moveTo(left + r, top);
    ctx.lineTo(left + s - r, top);
    ctx.quadraticCurveTo(left + s, top, left + s, top + r);
    ctx.lineTo(left + s, top + s - r);
    ctx.quadraticCurveTo(left + s, top + s, left + s - r, top + s);
    ctx.lineTo(left + r, top + s);
    ctx.quadraticCurveTo(left, top + s, left, top + s - r);
    ctx.lineTo(left, top + r);
    ctx.quadraticCurveTo(left, top, left + r, top);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = color;
  ctx.font = `700 18px ${FONT_SERIF}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(char, x, y + 1);
  ctx.restore();
}

/**
 * Generates a high-resolution (2x Retina) museum-grade vertical rice-paper fortune slip PNG
 * using Noto Serif SC typography with two-pass horizontal auto-centering.
 */
export async function exportPaperSlipPoster(reading: ReadingResult): Promise<void> {
  if (document.fonts && document.fonts.status !== "loaded" && document.fonts.ready) {
    await document.fonts.ready;
  }

  const width = 900;
  const height = 1480;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const scen = SCENARIO_MAP[reading.scenario];
  const numCn = toChineseNum(reading.hex.num);

  // 1. Gallery warm-white outer background
  ctx.fillStyle = "#f4f1ea";
  ctx.fillRect(0, 0, width, height);

  // 2. Rice-paper slip card with soft studio shadow
  const cardX = 76;
  const cardY = 76;
  const cardW = width - 152;
  const cardH = height - 152;

  ctx.save();
  ctx.shadowColor = "rgba(32, 26, 18, 0.14)";
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = "#fdfcf9";
  ctx.fillRect(cardX, cardY, cardW, cardH);
  ctx.restore();

  // Double hairline antique gold frame
  ctx.strokeStyle = "rgba(154, 120, 56, 0.44)";
  ctx.lineWidth = 2;
  ctx.strokeRect(cardX, cardY, cardW, cardH);

  ctx.strokeStyle = "rgba(154, 120, 56, 0.24)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cardX + 16, cardY + 16, cardW - 32, cardH - 32);

  // 3. Top Header: 6-Yao Gold Symbol (left) + Bearing Meta (center-left) + Vermilion Seal (right)
  const yaoW = 86;
  const yaoH = 8.5;
  const yaoGap = 9;
  const yaoStartX = cardX + 52;
  const yaoStartY = cardY + 58;

  reading.sixLinesTopDown.forEach((isYang, idx) => {
    const y = yaoStartY + idx * (yaoH + yaoGap);
    const grad = ctx.createLinearGradient(yaoStartX, y, yaoStartX + yaoW, y);
    grad.addColorStop(0, "#9b7834");
    grad.addColorStop(0.5, "#c5a153");
    grad.addColorStop(1, "#9b7834");
    ctx.fillStyle = grad;
    if (isYang) {
      ctx.fillRect(yaoStartX, y, yaoW, yaoH);
    } else {
      const partW = (yaoW - 14) / 2;
      ctx.fillRect(yaoStartX, y, partW, yaoH);
      ctx.fillRect(yaoStartX + partW + 14, y, partW, yaoH);
    }
  });

  // Bearing & structure metadata beside the 6-yao symbol
  const metaX = yaoStartX + yaoW + 28;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#4b473f";
  ctx.font = `600 22px ${FONT_SERIF}`;
  const bearingText = `${reading.deg}° · ${reading.upper.dir} · ${reading.upper.name}宫 · ${reading.mtn.name}山`;
  ctx.fillText(bearingText, metaX, yaoStartY + 26);

  if (reading.resonance.isAuspicious) {
    const bearingW = ctx.measureText(bearingText).width;
    const tagX = metaX + bearingW + 14;
    const tagY = yaoStartY + 12;
    ctx.save();
    ctx.fillStyle = "rgba(181, 50, 38, 0.08)";
    ctx.strokeStyle = "rgba(181, 50, 38, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.fillRect(tagX, tagY, 54, 28);
    ctx.strokeRect(tagX, tagY, 54, 28);
    ctx.fillStyle = "#b53226";
    ctx.font = `600 16px ${FONT_SERIF}`;
    ctx.textAlign = "center";
    ctx.fillText("得位", tagX + 27, tagY + 15);
    ctx.restore();
  }

  ctx.fillStyle = "#8a8376";
  ctx.font = `400 19px ${FONT_SERIF}`;
  ctx.fillText(
    `${reading.upper.name}上${reading.lower.name}下 · 五行${reading.wuxing} · ${reading.hex.trait}`,
    metaX,
    yaoStartY + 64
  );

  // Vermilion square seal stamp (top right inside frame)
  const sealSize = 68;
  const sealX = cardX + cardW - 50 - sealSize;
  const sealY = cardY + 60;
  ctx.strokeStyle = "#b53226";
  ctx.lineWidth = 2.4;
  ctx.strokeRect(sealX, sealY, sealSize, sealSize);
  ctx.fillStyle = "rgba(181, 50, 38, 0.04)";
  ctx.fillRect(sealX, sealY, sealSize, sealSize);

  ctx.fillStyle = "#b53226";
  ctx.font = `700 22px ${FONT_SERIF}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(scen.seal[0], sealX + sealSize * 0.72, sealY + sealSize * 0.28);
  ctx.fillText(scen.seal[1], sealX + sealSize * 0.72, sealY + sealSize * 0.72);
  ctx.fillText(scen.seal[2], sealX + sealSize * 0.28, sealY + sealSize * 0.28);
  ctx.fillText(scen.seal[3], sealX + sealSize * 0.28, sealY + sealSize * 0.72);

  // Subtle horizontal divider below header
  const dividerY = yaoStartY + 6 * (yaoH + yaoGap) + 34;
  ctx.strokeStyle = "rgba(29, 28, 26, 0.1)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 44, dividerY);
  ctx.lineTo(cardX + cardW - 44, dividerY);
  ctx.stroke();

  // 4. Two-Pass Auto-Centered Vertical Right-to-Left Composition
  const bodyStartY = dividerY + 64;
  const elementBarY = cardY + cardH - 122;
  const bodyMaxY = elementBarY - 62;

  const advice = scen.lead(reading.upper, reading.lower, reading.hex);
  const yiFormatted = reading.hex.yi.replace(/、/g, " · ");
  const jiFormatted = reading.hex.ji.replace(/、/g, " · ");

  const blocks: VerticalColumnSpec[] = [
    {
      kind: "text",
      text: `第${numCn}卦 · ${reading.hex.name}`,
      font: `700 40px ${FONT_SERIF}`,
      color: "#1d1c1a",
      lineHeight: 50,
      colStep: 62,
      gapAfter: 10
    },
    { kind: "divider", gapAfter: 24 },
    {
      kind: "text",
      text: reading.hex.classic,
      font: `500 26px ${FONT_SERIF}`,
      color: "#24221f",
      lineHeight: 37,
      colStep: 50,
      badge: { char: "象", color: "#9a7838", fill: "rgba(154, 120, 56, 0.08)", shape: "square" },
      gapAfter: 6
    },
    {
      kind: "text",
      text: reading.hex.modern,
      font: `400 22px ${FONT_SERIF}`,
      color: "#4c6b64",
      lineHeight: 32,
      colStep: 44,
      badge: { char: "释", color: "#4c6b64", fill: "rgba(76, 107, 100, 0.08)", shape: "square" },
      gapAfter: 14
    },
    { kind: "divider", gapAfter: 24 },
    {
      kind: "text",
      text: advice,
      font: `400 24px ${FONT_SERIF}`,
      color: "#322f2a",
      lineHeight: 35,
      colStep: 48,
      gapAfter: 14
    },
    { kind: "divider", gapAfter: 24 },
    {
      kind: "text",
      text: yiFormatted,
      font: `400 24px ${FONT_SERIF}`,
      color: "#282622",
      lineHeight: 35,
      colStep: 48,
      badge: { char: "宜", color: "#b53226", fill: "rgba(181, 50, 38, 0.06)", shape: "circle" },
      gapAfter: 12
    },
    {
      kind: "text",
      text: jiFormatted,
      font: `400 24px ${FONT_SERIF}`,
      color: "#5c574e",
      lineHeight: 35,
      colStep: 48,
      badge: { char: "忌", color: "#5e5a52", fill: "rgba(29, 28, 26, 0.04)", shape: "circle" },
      gapAfter: 0
    }
  ];

  // Pass 1: Measure exact horizontal span of all columns & dividers
  const measureTotalWidth = (scale: number): number => {
    let w = 0;
    for (const blk of blocks) {
      if (blk.kind === "divider") {
        w += (blk.gapAfter ?? 24) * scale;
      } else {
        const textStartY = blk.badge ? bodyStartY + 46 : bodyStartY;
        const count = measureColumnCount(blk.text ?? "", textStartY, bodyMaxY, blk.lineHeight ?? 34);
        w += count * ((blk.colStep ?? 48) * scale) + (blk.gapAfter ?? 0) * scale;
      }
    }
    return w;
  };

  const maxAllowedW = cardW - 116;
  const rawTotalW = measureTotalWidth(1);
  // Fit gently inside card while expanding slightly if sparse so left/right stay balanced
  const layoutScale =
    rawTotalW > maxAllowedW
      ? maxAllowedW / rawTotalW
      : rawTotalW < 520
        ? Math.min(1.18, 560 / Math.max(1, rawTotalW))
        : 1;
  const finalTotalW = measureTotalWidth(layoutScale);

  // Pass 2: Render right-to-left, perfectly centered horizontally inside the gold frame
  const cardCenterX = cardX + cardW / 2;
  const firstStep = (blocks[0].colStep ?? 62) * layoutScale;
  let colX = cardCenterX + finalTotalW / 2 - firstStep * 0.42;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (const blk of blocks) {
    if (blk.kind === "divider") {
      const divGap = (blk.gapAfter ?? 24) * layoutScale;
      const lineX = colX + divGap * 0.42;
      ctx.save();
      ctx.strokeStyle = "rgba(29, 28, 26, 0.085)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(lineX, bodyStartY - 14);
      ctx.lineTo(lineX, bodyMaxY + 14);
      ctx.stroke();
      ctx.restore();
      colX -= divGap;
      continue;
    }

    const step = (blk.colStep ?? 48) * layoutScale;
    const textStartY = blk.badge ? bodyStartY + 46 : bodyStartY;
    if (blk.badge) {
      drawBadge(ctx, colX, bodyStartY + 2, blk.badge.char, blk.badge.color, blk.badge.fill, blk.badge.shape);
    }

    ctx.fillStyle = blk.color ?? "#24221f";
    ctx.font = blk.font ?? `400 24px ${FONT_SERIF}`;
    colX = drawVerticalText(
      ctx,
      blk.text ?? "",
      colX,
      textStartY,
      bodyMaxY,
      blk.lineHeight ?? 34,
      step,
      bodyStartY
    );
    colX -= (blk.gapAfter ?? 0) * layoutScale;
  }

  // 5. Horizontal Five-Element Tip Bar above Footer
  ctx.save();
  ctx.strokeStyle = "rgba(154, 120, 56, 0.25)";
  ctx.setLineDash([5, 5]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cardX + 44, elementBarY - 26);
  ctx.lineTo(cardX + cardW - 44, elementBarY - 26);
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#9a7838";
  ctx.font = `600 20px ${FONT_SERIF}`;
  const elPrefix = "五行呼应 · ";
  const elTip = reading.upper.colorTip;
  const prefixW = ctx.measureText(elPrefix).width;
  ctx.font = `400 20px ${FONT_SERIF}`;
  const tipW = ctx.measureText(elTip).width;
  const lineStartX = cardCenterX - (prefixW + tipW) / 2;

  ctx.textAlign = "left";
  ctx.fillStyle = "#9a7838";
  ctx.font = `600 20px ${FONT_SERIF}`;
  ctx.fillText(elPrefix, lineStartX, elementBarY + 2);
  ctx.fillStyle = "#5a554c";
  ctx.font = `400 20px ${FONT_SERIF}`;
  ctx.fillText(elTip, lineStartX + prefixW, elementBarY + 2);

  // 6. Slip Footer
  const footerY = cardY + cardH - 52;
  ctx.strokeStyle = "rgba(29, 28, 26, 0.08)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cardX + 44, footerY - 26);
  ctx.lineTo(cardX + cardW - 44, footerY - 26);
  ctx.stroke();

  ctx.fillStyle = "#8f8a80";
  ctx.font = `400 19px ${FONT_SERIF}`;
  ctx.textAlign = "left";
  ctx.fillText(`${reading.deg}° · ${reading.shichen.name}定盘`, cardX + 48, footerY);
  ctx.textAlign = "right";
  ctx.fillText("周易 · 机械八卦罗盘", cardX + cardW - 48, footerY);

  const fileName = `周易签文_${reading.hex.name}_${reading.mtn.name}山.png`;
  const dataUrl = canvas.toDataURL("image/png");

  // Synchronously convert dataURL -> PNG File so navigator.share stays inside iOS user gesture
  const byteString = atob(dataUrl.split(",")[1]);
  const bytes = new Uint8Array(byteString.length);
  for (let i = 0; i < byteString.length; i++) {
    bytes[i] = byteString.charCodeAt(i);
  }
  const imageFile = new File([bytes], fileName, { type: "image/png" });

  const isTouchMobile =
    (window.matchMedia?.("(pointer: coarse)").matches ?? false) ||
    /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  // 1. Primary path (iOS Safari / PWA / Android): native Share Sheet -> "存储图像 / Save Image" directly to Photos
  if (typeof navigator.share === "function") {
    const canShareFiles =
      typeof navigator.canShare === "function" ? navigator.canShare({ files: [imageFile] }) : isTouchMobile;
    if (canShareFiles) {
      try {
        await navigator.share({
          files: [imageFile],
          title: `周易签文 · ${reading.hex.name}`
        });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        // Fall through to mobile long-press image preview or desktop download
      }
    }
  }

  // 2. Mobile fallback (e.g., in-app WebView without Web Share): native <img> preview for long-press "存储到照片"
  if (isTouchMobile) {
    showMobileImageSavePreview(dataUrl, `周易签文 · ${reading.hex.name}`);
    return;
  }

  // 3. Desktop fallback: direct PNG download
  const link = document.createElement("a");
  link.download = fileName;
  link.href = dataUrl;
  link.click();
}

function showMobileImageSavePreview(dataUrl: string, altText: string): void {
  let dlg = document.getElementById("posterPreviewDialog") as HTMLDialogElement | null;
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "posterPreviewDialog";
    dlg.className = "poster-preview-dialog";
    dlg.innerHTML = `
      <div class="poster-preview-inner">
        <p class="poster-preview-tip">长按下方签图，选择「存储到照片」即可保存至相册</p>
        <img class="poster-preview-img" alt="" />
        <button type="button" class="slip-close-btn poster-preview-close">关闭预览</button>
      </div>
    `;
    dlg.querySelector(".poster-preview-close")!.addEventListener("click", () => dlg?.close());
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) dlg?.close();
    });
    document.body.appendChild(dlg);
  }
  const img = dlg.querySelector<HTMLImageElement>(".poster-preview-img")!;
  img.src = dataUrl;
  img.alt = altText;
  if (!dlg.open) {
    dlg.showModal();
  }
}
