// fxFlow.ts — user-supplied flowing-effect drawing kit (provided
// verbatim by the user, 2026-12-13): sliced wave scrolling for
// mist sprites, arc-length stretched chains with a hook
// claw, and the legendary full-stage dimming. Wired into draw.ts:
// 放逐之门 (drawHellGate haul chains)
// and 迷雾领域 (drawZone mist + the drawScene ambience pass).

import { FX_SCALE } from "./engine";

export interface FlowWaveOptions {
  /** 动画总经过时间（秒） */
  time: number;
  /** X轴滚动速度（像素/秒，正数向右流） */
  scrollSpeed?: number;
  /** 波浪切片数量（建议 18~28，越多越丝滑） */
  slices?: number;
  /** 垂直波浪振幅（像素） */
  amplitude?: number;
  /** 波浪频率 */
  frequency?: number;
  /** 波形变化速度 */
  waveSpeed?: number;
  /** 透明度 0~1 */
  alpha?: number;
  /** 是否使用 additive 发光叠加 */
  additive?: boolean;
}

/**
 * 核心1：让火焰带、龙炎、迷雾在 Canvas 2D 里像液体一样翻滚流动
 */
export function drawFlowingWaveSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  opts: FlowWaveOptions
): void {
  if (!img.complete || img.naturalWidth === 0 || dw <= 0 || dh <= 0) return;

  const {
    time,
    scrollSpeed = 160,
    slices = 22,
    amplitude = 6,
    frequency = 0.45,
    waveSpeed = 7,
    alpha = 1,
    additive = true,
  } = opts;

  ctx.save();
  ctx.globalAlpha = alpha;
  if (additive) ctx.globalCompositeOperation = 'lighter';

  // 限制绘制区域，防止边缘溢出
  ctx.beginPath();
  ctx.rect(dx, dy - amplitude * 1.5, dw, dh + amplitude * 3);
  ctx.clip();

  const sliceW = dw / slices;
  const srcSliceW = img.naturalWidth / slices;
  // 计算无缝循环滚动偏移（0 ~ img.naturalWidth）
  const rawOffset = (time * scrollSpeed) % img.naturalWidth;
  const scrollPx = rawOffset < 0 ? rawOffset + img.naturalWidth : rawOffset;

  for (let i = 0; i < slices; i++) {
    const waveY = Math.sin(time * waveSpeed + i * frequency) * amplitude;
    const targetX = dx + i * sliceW;
    const targetY = dy + waveY;

    // 计算当前切片在原图中的 X 坐标（支持跨边界无缝衔接）
    let sx = (i * srcSliceW - (scrollPx * (img.naturalWidth / dw))) % img.naturalWidth;
    if (sx < 0) sx += img.naturalWidth;

    if (sx + srcSliceW <= img.naturalWidth) {
      ctx.drawImage(
        img,
        sx, 0, srcSliceW, img.naturalHeight,
        targetX, targetY, sliceW + 0.8, dh
      );
    } else {
      // 跨图尾图首衔接绘制，消除接缝
      const part1W = img.naturalWidth - sx;
      const part2W = srcSliceW - part1W;
      const ratio1 = part1W / srcSliceW;
      ctx.drawImage(
        img,
        sx, 0, part1W, img.naturalHeight,
        targetX, targetY, sliceW * ratio1 + 0.8, dh
      );
      ctx.drawImage(
        img,
        0, 0, part2W, img.naturalHeight,
        targetX + sliceW * ratio1, targetY, sliceW * (1 - ratio1) + 0.8, dh
      );
    }
  }

  ctx.restore();
}

/**
 * 核心2：动态拉伸锁链（放逐之门 / 恶魔齿轮 / 圣光锁链）
 * 根据起点到终点的距离实时平铺 chain-link，并在末端挂上 chain-claw
 */
export function drawStretchedChain(
  ctx: CanvasRenderingContext2D,
  linkImg: HTMLImageElement,
  clawImg: HTMLImageElement | null,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  chainHeight: number,
  time: number,
  wobble = 4
): void {
  if (!linkImg.complete || linkImg.naturalWidth === 0) return;
  // link thickness follows the widened view (FX_SCALE, engine.ts);
  // the span between the two endpoints never changes
  chainHeight = chainHeight * FX_SCALE;
  wobble = wobble * FX_SCALE;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return;

  const angle = Math.atan2(dy, dx);
  const tileW = (linkImg.naturalWidth / linkImg.naturalHeight) * chainHeight;

  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(angle);
  ctx.globalCompositeOperation = 'lighter';

  // 锁链轻微甩动波纹
  const segments = Math.max(1, Math.ceil(dist / tileW));
  for (let i = 0; i < segments; i++) {
    const segX = i * tileW;
    const drawW = Math.min(tileW, dist - segX);
    if (drawW <= 0) break;
    const progress = segX / dist;
    // 两端固定，中间受甩动产生正弦弧度
    const offsetY = Math.sin(progress * Math.PI) * Math.sin(time * 14 + progress * 6) * wobble;

    ctx.drawImage(
      linkImg,
      0, 0, linkImg.naturalWidth * (drawW / tileW), linkImg.naturalHeight,
      segX, -chainHeight / 2 + offsetY, drawW + 0.5, chainHeight
    );
  }

  // 末端钩爪
  if (clawImg && clawImg.complete && clawImg.naturalWidth > 0) {
    const clawH = chainHeight * 1.65;
    const clawW = (clawImg.naturalWidth / clawImg.naturalHeight) * clawH;
    ctx.drawImage(clawImg, dist - clawW * 0.35, -clawH / 2, clawW, clawH);
  }

  ctx.restore();
}

/**
 * 核心3：传说卡全屏压暗舞台（复刻《遗弃之地》大招压迫感）
 */
export function drawLegendaryDimming(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  intensity = 0.35,
  x = 0,
  y = 0
): void {
  if (intensity <= 0) return;
  ctx.save();
  ctx.fillStyle = `rgba(4, 6, 18, ${Math.min(0.65, intensity)})`;
  ctx.fillRect(x, y, width, height);
  ctx.restore();
}
