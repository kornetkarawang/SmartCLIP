import type { SubtitleStyle } from '../types/studio';
import type { ActiveSubtitleState } from './subtitleEngine';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function drawSubtitleOnCanvas(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  state: ActiveSubtitleState,
  style: SubtitleStyle
) {
  if (!state.chunk || state.chunk.words.length === 0) return;

  const { chunk, activeWordIndex, wordProgress } = state;
  const scaleFactor = canvasWidth / 540; // Normalize against 540px reference width
  const fontSize = Math.round(style.fontSize * scaleFactor);
  const lineFont =
    style.template === 'hormozi-bold' || style.template === 'pop-word'
      ? `800 ${fontSize}px 'Outfit', sans-serif`
      : style.template === 'minimal-editorial'
      ? `600 ${fontSize}px 'DM Sans', sans-serif`
      : `700 ${fontSize}px 'Outfit', sans-serif`;

  ctx.save();
  ctx.font = lineFont;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const wordsToRender =
    style.template === 'typewriter-bounce'
      ? chunk.words.slice(0, Math.max(1, activeWordIndex + 1))
      : chunk.words;

  const displayTexts = wordsToRender.map((w) =>
    style.uppercase ? w.word.toUpperCase() : w.word
  );

  const spaceWidth = fontSize * 0.28;
  const padX = fontSize * 0.28;
  const padY = fontSize * 0.16;

  // Wrap into up to 2 lines if total width exceeds 84% of canvasWidth
  const maxRowWidth = canvasWidth * 0.84;
  const rows: Array<Array<{ text: string; origIdx: number; width: number }>> = [];
  let currentRow: Array<{ text: string; origIdx: number; width: number }> = [];
  let currentRowW = 0;

  displayTexts.forEach((text, idx) => {
    const w = ctx.measureText(text).width;
    const needed = currentRow.length === 0 ? w : w + spaceWidth;
    if (currentRow.length > 0 && currentRowW + needed > maxRowWidth) {
      rows.push(currentRow);
      currentRow = [{ text, origIdx: idx, width: w }];
      currentRowW = w;
    } else {
      currentRow.push({ text, origIdx: idx, width: w });
      currentRowW += needed;
    }
  });
  if (currentRow.length > 0) rows.push(currentRow);

  const lineHeight = fontSize * 1.32;
  const totalHeight = rows.length * lineHeight;
  const centerY = (style.yPosition / 100) * canvasHeight;
  const startY = centerY - totalHeight / 2 + lineHeight / 2;

  // Optional whole-block container background for boxed-dual or minimal backing
  if (
    (style.template === 'boxed-dual' || style.template === 'word-highlight' || style.template === 'typewriter-bounce') &&
    style.bgColor !== 'rgba(0, 0, 0, 0)'
  ) {
    const maxW = Math.max(
      ...rows.map((r) => r.reduce((acc, item, i) => acc + item.width + (i > 0 ? spaceWidth : 0), 0))
    );
    ctx.fillStyle = style.bgColor;
    drawRoundedRect(
      ctx,
      canvasWidth / 2 - maxW / 2 - padX * 1.4,
      startY - lineHeight / 2 - padY * 0.6,
      maxW + padX * 2.8,
      totalHeight + padY * 1.2,
      12 * scaleFactor
    );
    ctx.fill();
  }

  rows.forEach((row, rowIndex) => {
    const rowWidth = row.reduce(
      (acc, item, i) => acc + item.width + (i > 0 ? spaceWidth : 0),
      0
    );
    let cursorX = canvasWidth / 2 - rowWidth / 2;
    const rowY = startY + rowIndex * lineHeight;

    row.forEach((item) => {
      const isActive = item.origIdx === activeWordIndex;
      const isPast = item.origIdx < activeWordIndex;

      ctx.save();

      // Pop-up bounce scale for active word
      if (isActive && (style.template === 'pop-word' || style.template === 'hormozi-bold')) {
        const bounce =
          wordProgress < 0.25
            ? 0.85 + (wordProgress / 0.25) * 0.3
            : 1.15 - Math.min(1, (wordProgress - 0.25) / 0.35) * 0.12;
        const cx = cursorX + item.width / 2;
        ctx.translate(cx, rowY);
        ctx.scale(bounce, bounce);
        ctx.translate(-cx, -rowY);
      }

      // Active capsule highlight for word-highlight & boxed-dual
      if (isActive && (style.template === 'word-highlight' || style.template === 'boxed-dual')) {
        ctx.fillStyle = style.accentColor;
        drawRoundedRect(
          ctx,
          cursorX - padX * 0.55,
          rowY - fontSize * 0.56,
          item.width + padX * 1.1,
          fontSize * 1.12,
          8 * scaleFactor
        );
        ctx.fill();
      }

      // Shadow / Glow
      if (style.template === 'neon-pulse' && isActive) {
        ctx.shadowColor = style.accentColor;
        ctx.shadowBlur = 18 * scaleFactor;
      } else {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = 6 * scaleFactor;
        ctx.shadowOffsetY = 2 * scaleFactor;
      }

      // Stroke outline for high legibility over bright video
      if (style.strokeWidth > 0) {
        ctx.lineWidth = style.strokeWidth * scaleFactor * 2;
        ctx.strokeStyle = 'rgba(10, 14, 20, 0.92)';
        ctx.lineJoin = 'round';
        ctx.strokeText(item.text, cursorX, rowY);
      }

      // Fill text per template
      if (style.template === 'karaoke-sweep') {
        ctx.fillStyle = isPast ? style.accentColor : style.primaryColor;
        ctx.fillText(item.text, cursorX, rowY);

        if (isActive) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(
            cursorX,
            rowY - fontSize,
            item.width * wordProgress,
            fontSize * 2
          );
          ctx.clip();
          ctx.fillStyle = style.accentColor;
          ctx.fillText(item.text, cursorX, rowY);
          ctx.restore();
        }
      } else if (style.template === 'minimal-editorial') {
        ctx.globalAlpha = isActive ? 1 : isPast ? 0.88 : 0.62;
        ctx.fillStyle = isActive ? '#FFFFFF' : style.primaryColor;
        ctx.fillText(item.text, cursorX, rowY);
      } else if (style.template === 'word-highlight' || style.template === 'boxed-dual') {
        ctx.fillStyle = isActive ? '#0B0F14' : style.primaryColor;
        if (isActive) {
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
        }
        ctx.fillText(item.text, cursorX, rowY);
      } else {
        ctx.fillStyle = isActive ? style.accentColor : style.primaryColor;
        ctx.fillText(item.text, cursorX, rowY);
      }

      ctx.restore();
      cursorX += item.width + spaceWidth;
    });
  });

  ctx.restore();
}
