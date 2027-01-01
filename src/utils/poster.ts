import { SCENARIO_MAP, toChineseNum, type ReadingResult } from "../data/zhouyi";

const FONT_SERIF = '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", serif';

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
  colStep: number
): number {
  let x = startX;
  let y = startY;
  const chars = [...text];

  for (const ch of chars) {
    if (y > maxY) {
      x -= colStep;
      y = startY;
    }
    // Rotate horizontal punctuation gracefully for vertical reading
    const isPunc = ch === "，" || ch === "。" || ch === "、" || ch === "；" || ch === "·";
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

/**
 * Generates a high-resolution (2x Retina) museum-grade vertical rice-paper fortune slip PNG
 * using Noto Serif SC typography and triggers a clean download.
 */
export async function exportPaperSlipPoster(reading: ReadingResult): Promise<void> {
  if (document.fonts && document.fonts.ready) {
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
  const cardX = 84;
  const cardY = 84;
  const cardW = width - 168;
  const cardH = height - 168;

  ctx.save();
  ctx.shadowColor = "rgba(32, 26, 18, 0.14)";
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = "#fdfcf9";
  ctx.fillRect(cardX, cardY, cardW, cardH);
  ctx.restore();

  // Double hairline antique gold frame
  ctx.strokeStyle = "rgba(154, 120, 56, 0.42)";
  ctx.lineWidth = 2;
  ctx.strokeRect(cardX, cardY, cardW, cardH);

  ctx.strokeStyle = "rgba(154, 120, 56, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cardX + 16, cardY + 16, cardW - 32, cardH - 32);

  // 3. Top Header: 6-Yao Gold Symbol (center) + Vermilion Square Seal (top right)
  const yaoW = 136;
  const yaoH = 12;
  const yaoGap = 13;
  const yaoStartX = (width - yaoW) / 2;
  const yaoStartY = cardY + 72;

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
      const partW = (yaoW - 18) / 2;
      ctx.fillRect(yaoStartX, y, partW, yaoH);
      ctx.fillRect(yaoStartX + partW + 18, y, partW, yaoH);
    }
  });

  // Vermilion square seal stamp (top right inside frame)
  const sealSize = 68;
  const sealX = cardX + cardW - 46 - sealSize;
  const sealY = cardY + 62;
  ctx.strokeStyle = "#b53226";
  ctx.lineWidth = 2.5;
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
  const dividerY = yaoStartY + 6 * (yaoH + yaoGap) + 38;
  ctx.strokeStyle = "rgba(29, 28, 26, 0.1)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cardX + 44, dividerY);
  ctx.lineTo(cardX + cardW - 44, dividerY);
  ctx.stroke();

  // 4. Vertical Right-to-Left Columns in Noto Serif SC
  const bodyStartY = dividerY + 62;
  const bodyMaxY = cardY + cardH - 120;
  let colX = cardX + cardW - 86;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Col 1: Hexagram Title
  ctx.fillStyle = "#1d1c1a";
  ctx.font = `700 40px ${FONT_SERIF}`;
  colX = drawVerticalText(ctx, `第${numCn}卦 · ${reading.hex.name}`, colX, bodyStartY, bodyMaxY, 50, 62);

  // Subtle column divider
  ctx.strokeStyle = "rgba(29, 28, 26, 0.08)";
  ctx.beginPath();
  ctx.moveTo(colX + 28, bodyStartY - 16);
  ctx.lineTo(colX + 28, bodyMaxY + 20);
  ctx.stroke();

  // Col 2: Bearing & Structure
  ctx.fillStyle = "#6c675e";
  ctx.font = `500 24px ${FONT_SERIF}`;
  const locLine = `${reading.upper.dir}${reading.upper.name}宫${reading.mtn.name}山 · ${reading.upper.name}上${reading.lower.name}下 · ${reading.wuxing}`;
  colX = drawVerticalText(ctx, locLine, colX - 4, bodyStartY, bodyMaxY, 33, 52);

  // Col 3: Classical Quote + Vernacular Note in distinct celadon-slate ink
  ctx.fillStyle = "#262420";
  ctx.font = `500 27px ${FONT_SERIF}`;
  colX = drawVerticalText(ctx, reading.hex.classic, colX - 10, bodyStartY, bodyMaxY, 38, 48);

  ctx.fillStyle = "#4c6b64";
  ctx.font = `400 21px ${FONT_SERIF}`;
  colX = drawVerticalText(ctx, `白话：${reading.hex.modern}`, colX + 4, bodyStartY, bodyMaxY, 30, 42);

  // Col 4: Scenario Advice
  ctx.fillStyle = "#3f3c36";
  ctx.font = `400 23px ${FONT_SERIF}`;
  const advice = scen.lead(reading.upper, reading.lower, reading.hex);
  colX = drawVerticalText(ctx, advice, colX - 8, bodyStartY, bodyMaxY, 33, 46);

  // Col 5: Auspicious (宜)
  const drawCircleBadge = (x: number, y: number, ch: string, color: string): void => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = `700 20px ${FONT_SERIF}`;
    ctx.fillText(ch, x, y + 1);
    ctx.restore();
  };

  if (colX > cardX + 120) {
    drawCircleBadge(colX - 6, bodyStartY, "宜", "#b53226");
    ctx.fillStyle = "#282622";
    ctx.font = `400 23px ${FONT_SERIF}`;
    colX = drawVerticalText(ctx, reading.hex.yi, colX - 6, bodyStartY + 46, bodyMaxY, 33, 48);
  }

  // Col 6: Avoid (忌)
  if (colX > cardX + 80) {
    drawCircleBadge(colX - 4, bodyStartY, "忌", "#5e5a52");
    ctx.fillStyle = "#5c574e";
    ctx.font = `400 23px ${FONT_SERIF}`;
    drawVerticalText(ctx, reading.hex.ji, colX - 4, bodyStartY + 46, bodyMaxY, 33, 48);
  }

  // 5. Slip Footer
  const footerY = cardY + cardH - 54;
  ctx.strokeStyle = "rgba(29, 28, 26, 0.08)";
  ctx.beginPath();
  ctx.moveTo(cardX + 44, footerY - 26);
  ctx.lineTo(cardX + cardW - 44, footerY - 26);
  ctx.stroke();

  ctx.fillStyle = "#8f8a80";
  ctx.font = `400 20px ${FONT_SERIF}`;
  ctx.textAlign = "left";
  ctx.fillText(`${reading.deg}° · ${reading.shichen.name}定盘`, cardX + 48, footerY);
  ctx.textAlign = "right";
  ctx.fillText("周易 · 机械八卦罗盘", cardX + cardW - 48, footerY);

  // Trigger download
  const link = document.createElement("a");
  link.download = `周易签文_${reading.hex.name}_${reading.mtn.name}山.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
