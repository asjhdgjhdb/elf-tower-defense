// normalFx.ts — 普通卡六张特效 · B 卡通夸张风（2026-12-17，用户选定：
// 粗轮廓、大色块、夸张形变，六张逐张重做）。
//
// 视觉语言（与高级/传说卡的写实贴图风明确分开，普通卡一眼可辨）：
//   · 粗轮廓 — 每个主体一圈深紫黑粗描边（ink），线宽随主体大小走，
//     手机上轮廓一眼读得出，不靠辉光撑场面。
//   · 大色块 — 平涂纯色 + 两到三档赛璐璐色阶（暗部块/主体块/高光
//     块），没有径向渐变、没有 lighter 柔光叠层。
//   · 夸张形变 — 蓄势先压扁、出手拉长、命中拍扁再弹性回弹
//     （backOut 过冲 + 果冻 wobble），爆炸用漫画星芒爆裂形，
//     速度线、残影、碎屑全是粗线条大块面。
//   · 单主体 — 每张卡仍只有一个视觉主体，形变/位移/生长/消散就是
//     动画；粒子只做主体脱落的大块碎屑（星形余烬、三角冰屑、
//     水滴毒珠），不凑数。
//   · 时序不动 — 小火球落地 0.85s、冰锥落地 0.96s、闪电箭到达
//     0.77s、连锁每跳生长、疾风锋面公式、龙卷 x 入场/出场、区域
//     armT 与消散 frac 全部与 engine.ts 现有口径一致，伤害仍在主体
//     到达的那一帧结算；星级形态按用户定版（小火球三连、冰锥全屏、
//     毒刺满地、闪电雷暴、毒雾全屏、疾风三阵龙卷）。
//   · 落地规则 — 主体落地/接触怪物前地面不出现任何标记；接触层是
//     一块带粗描边的扁椭圆色块，命中帧才出现，把主体焊在路面上。

import { FX_SCALE, ROAD_Y, W, type BattleState, type Effect } from "./engine";

// ---------- 卡通工具箱 ----------

const INK = "#1c1030"; // 粗描边：深紫黑
const OW = 4.6 * FX_SCALE; // 主描边宽
const OW_S = 3.1 * FX_SCALE; // 小件描边宽

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const easeOut = (v: number) => 1 - Math.pow(1 - clamp01(v), 3);
/** 过冲回弹：冲过 1 再落回，卡通 pop 的灵魂。 */
const backOut = (v: number, s = 2.2) => {
  const t = clamp01(v) - 1;
  return 1 + t * t * ((s + 1) * t + s);
};
/** 果冻抖：命中后衰减的正弦形变，amp 为幅度。 */
const jelly = (t: number, amp = 0.16, freq = 26) =>
  t <= 0 ? 0 : Math.sin(t * freq) * amp * Math.exp(-t * 6.5);
function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** 投射抛物线（与 engine 结算轨迹同式）。 */
function projArc(
  x0: number, y0: number, x1: number, y1: number, p: number, lift: number,
): { x: number; y: number; ang: number } {
  const q = clamp01(p);
  const x = x0 + (x1 - x0) * q;
  const y = y0 + (y1 - y0) * q - 4 * lift * q * (1 - q);
  const dx = x1 - x0;
  const dy = y1 - y0 - 4 * lift * (1 - 2 * q);
  return { x, y, ang: Math.atan2(dy, dx) };
}
function lobLift(x0: number, y0: number, x1: number, y1: number): number {
  const d = Math.hypot(x1 - x0, y1 - y0);
  return Math.min(96, Math.max(30, d * 0.16));
}

/** 平涂 + 粗描边：先描边后填色，描边一半压在色块内，轮廓最干净。 */
function paint(
  g: CanvasRenderingContext2D, path: Path2D, fill: string,
  ow: number = OW, alpha = 1,
) {
  if (alpha <= 0.01) return;
  // Manual state restore instead of save()/restore() — see
  // cartoon.ts paint (2026-12-18 卡顿优化）.
  const prevAlpha = g.globalAlpha;
  const prevJoin = g.lineJoin;
  const prevCap = g.lineCap;
  const prevStroke = g.strokeStyle;
  const prevWidth = g.lineWidth;
  const prevFill = g.fillStyle;
  g.globalAlpha = alpha;
  g.lineJoin = "round";
  g.lineCap = "round";
  g.strokeStyle = INK;
  if (ow > 0) g.lineWidth = ow;
  g.stroke(path);
  g.fillStyle = fill;
  g.fill(path);
  g.globalAlpha = prevAlpha;
  g.lineJoin = prevJoin;
  g.lineCap = prevCap;
  g.strokeStyle = prevStroke;
  g.lineWidth = prevWidth;
  g.fillStyle = prevFill;
}

/** 果冻团块轮廓：半径被谐波调制的闭合曲线，火球/雾团/云团共用。 */
function blobPath(
  cx: number, cy: number, r: number, seed: number, now: number,
  wobble = 0.09, squashX = 1, squashY = 1, rot = 0,
): Path2D {
  const pts: Array<[number, number]> = [];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr =
      r *
      (1 +
        wobble * Math.sin(a * 3 + seed + now / 210) +
        wobble * 0.6 * Math.sin(a * 5 - seed * 1.7 + now / 150));
    pts.push([
      cx + Math.cos(a + rot) * rr * squashX,
      cy + Math.sin(a + rot) * rr * squashY,
    ]);
  }
  const path = new Path2D();
  const mid = (i: number): [number, number] => {
    const a = pts[i % n] ?? [cx, cy];
    const b = pts[(i + 1) % n] ?? [cx, cy];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  const m0 = mid(n - 1);
  path.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i] ?? [cx, cy];
    const m = mid(i);
    path.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  path.closePath();
  return path;
}

/** 漫画星芒爆裂形：长短尖交替，爆炸/命中闪光的主体。 */
function burstPath(
  cx: number, cy: number, rOut: number, rIn: number, spikes: number,
  rot: number, seed: number, squashY = 1,
): Path2D {
  const path = new Path2D();
  const total = spikes * 2;
  for (let i = 0; i < total; i++) {
    const a = rot + (i / total) * Math.PI * 2;
    const outer = i % 2 === 0;
    const rr = outer
      ? rOut * (0.82 + hash(seed + i * 3.7) * 0.36)
      : rIn * (0.9 + hash(seed + i * 5.1) * 0.2);
    const px = cx + Math.cos(a) * rr;
    const py = cy + Math.sin(a) * rr * squashY;
    if (i === 0) path.moveTo(px, py);
    else path.lineTo(px, py);
  }
  path.closePath();
  return path;
}

/** 水滴形（尖朝上）：毒珠、融水、火舌。 */
function dropPath(cx: number, cy: number, w: number, h: number, rot = 0): Path2D {
  const path = new Path2D();
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const pt = (x: number, y: number): [number, number] => [
    cx + x * cos - y * sin,
    cy + x * sin + y * cos,
  ];
  const tip = pt(0, -h);
  const r1 = pt(w, h * 0.25);
  const bot = pt(0, h * 0.72);
  const l1 = pt(-w, h * 0.25);
  path.moveTo(tip[0], tip[1]);
  path.quadraticCurveTo(r1[0], r1[1], bot[0], bot[1]);
  path.quadraticCurveTo(l1[0], l1[1], tip[0], tip[1]);
  path.closePath();
  return path;
}

/** 四角星闪光（蓄势汇聚、余烬）。 */
function star4Path(cx: number, cy: number, r: number, rot: number): Path2D {
  const path = new Path2D();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i / 8) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.34;
    const px = cx + Math.cos(a) * rr;
    const py = cy + Math.sin(a) * rr;
    if (i === 0) path.moveTo(px, py);
    else path.lineTo(px, py);
  }
  path.closePath();
  return path;
}

/**
 * 地面接触块：命中帧才出现。扁椭圆色块 + 粗描边 + 内圈暗核，
 * 卡通式的"啪"一下贴在路面上。rx 为世界单位半宽。
 */
function groundSeat(
  g: CanvasRenderingContext2D, x: number, baseY: number, rx: number,
  fill: string, alpha: number, pop = 1,
) {
  if (alpha <= 0.01 || rx < 4) return;
  const r = rx * Math.max(0.05, pop);
  g.save();
  g.globalAlpha = alpha;
  // 投影暗块（先压一层墨色，主体才站得住）
  const ry = Math.min(r * 0.19, 40 * FX_SCALE);
  g.fillStyle = "rgba(10,6,24,0.42)";
  g.beginPath();
  g.ellipse(x, baseY + ry * 0.24, r * 1.02, ry * 1.05, 0, 0, Math.PI * 2);
  g.fill();
  const pool = new Path2D();
  pool.ellipse(x, baseY, r, ry, 0, 0, Math.PI * 2);
  paint(g, pool, fill, OW_S, alpha);
  g.restore();
}

/** 冲击环：粗描边椭圆环扩散，线宽随扩散变细但始终是粗线条。 */
function impactRing(
  g: CanvasRenderingContext2D, x: number, baseY: number, p: number,
  maxRx: number, color: string, alpha: number,
) {
  if (p <= 0 || p >= 1 || alpha <= 0.01) return;
  const rx = maxRx * easeOut(p);
  g.save();
  g.globalAlpha = alpha * (1 - p * 0.85);
  g.lineCap = "round";
  for (const [wdt, style] of [
    [(7.5 * (1 - p) + 2.6) * FX_SCALE, INK],
    [(4.6 * (1 - p) + 1.4) * FX_SCALE, color],
  ] as Array<[number, string]>) {
    g.strokeStyle = style;
    g.lineWidth = wdt;
    g.beginPath();
    g.ellipse(x, baseY, rx, rx * 0.2, 0, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();
}

/** 大块碎屑：三角片/星形/水滴带描边飞溅，重力弧线。 */
function chunkyShards(
  g: CanvasRenderingContext2D, x: number, y: number, p: number, seed: number,
  colors: string[], count: number, reach: number, size: number,
  shape: "tri" | "star" | "drop" = "tri",
) {
  if (p <= 0 || p >= 1) return;
  for (let i = 0; i < count; i++) {
    const sd = seed + i * 13.73;
    const ang = -Math.PI * (0.06 + hash(sd) * 0.88);
    const spd = reach * (0.5 + hash(sd + 1) * 0.8);
    const px = x + Math.cos(ang) * spd * p;
    const py = y + Math.sin(ang) * spd * p + reach * 0.95 * p * p;
    const sz = size * FX_SCALE * (0.7 + hash(sd + 2) * 0.7) * (1 - p * 0.35);
    const rot = sd + p * (5 + hash(sd + 3) * 6);
    const fill = colors[i % colors.length] ?? "#ffffff";
    const alpha = Math.min(1, (1 - p) * 1.6);
    if (shape === "star") {
      paint(g, star4Path(px, py, sz * 1.5, rot), fill, OW_S * 0.8, alpha);
    } else if (shape === "drop") {
      paint(g, dropPath(px, py, sz * 0.72, sz * 1.25, rot), fill, OW_S * 0.8, alpha);
    } else {
      const tri = new Path2D();
      tri.moveTo(px + Math.cos(rot) * sz * 1.4, py + Math.sin(rot) * sz * 1.4);
      tri.lineTo(px + Math.cos(rot + 2.4) * sz, py + Math.sin(rot + 2.4) * sz);
      tri.lineTo(px + Math.cos(rot + 4.2) * sz * 0.8, py + Math.sin(rot + 4.2) * sz * 0.8);
      tri.closePath();
      paint(g, tri, fill, OW_S * 0.8, alpha);
    }
  }
}

/** 蓄势闪光星：大颗四角星螺旋吸入主体，边转边缩。 */
function gatherStars(
  g: CanvasRenderingContext2D, x: number, y: number, radius: number, p: number,
  seed: number, colors: string[], count: number, now: number,
) {
  if (p <= 0 || p >= 1) return;
  for (let i = 0; i < count; i++) {
    const sd = seed + i * 11.17;
    const ph = (now / 560 + hash(sd)) % 1;
    const ang = hash(sd + 1) * Math.PI * 2 + ph * 3.1;
    const rr = radius * (1 - ph * 0.88) * (0.75 + hash(sd + 2) * 0.45);
    const px = x + Math.cos(ang) * rr;
    const py = y + Math.sin(ang) * rr * 0.8;
    const sz = (8 + hash(sd + 3) * 7) * FX_SCALE * Math.sin(ph * Math.PI);
    if (sz < 1.5) continue;
    paint(
      g, star4Path(px, py, sz, now / 160 + sd),
      colors[i % colors.length] ?? "#ffffff", OW_S * 0.75,
      Math.min(1, p * 3),
    );
  }
}

/** 速度线：主体身后粗 tapered 线条，漫画式拖尾。 */
function speedLines(
  g: CanvasRenderingContext2D, x: number, y: number, ang: number,
  len: number, spread: number, color: string, alpha: number, seed: number, now: number,
) {
  if (alpha <= 0.01) return;
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  const nx = -dy;
  const ny = dx;
  g.save();
  g.globalAlpha = alpha;
  g.lineCap = "round";
  for (let i = -2; i <= 2; i++) {
    const sd = seed + i * 7.9;
    const off = i * spread * 0.52 + (hash(sd) - 0.5) * spread * 0.3;
    const flick = 0.65 + 0.35 * Math.sin(now / 55 + sd * 3);
    const l = len * (0.55 + hash(sd + 1) * 0.6) * flick;
    const sx = x + nx * off - dx * spread * 0.35;
    const sy = y + ny * off - dy * spread * 0.35;
    for (const [wdt, style] of [
      [7.6 * FX_SCALE, INK],
      [4.6 * FX_SCALE, color],
    ] as Array<[number, string]>) {
      g.strokeStyle = style;
      g.lineWidth = wdt;
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx - dx * l, sy - dy * l);
      g.stroke();
    }
  }
  g.restore();
}

/** 烟尘团：扁圆色块带描边，升起胀大（爆炸/落地后的卡通烟）。 */
function smokePuffs(
  g: CanvasRenderingContext2D, x: number, y: number, p: number, seed: number,
  count: number, spread: number, fill: string,
) {
  if (p <= 0 || p >= 1) return;
  for (let i = 0; i < count; i++) {
    const sd = seed + i * 9.31;
    const ph = clamp01(p * 1.25 - hash(sd) * 0.25);
    if (ph <= 0) continue;
    const px = x + (hash(sd + 1) - 0.5) * spread * 2 + ph * (hash(sd + 2) - 0.5) * 60;
    const py = y - ph * (46 + hash(sd + 3) * 44) * FX_SCALE;
    const r = (9 + ph * 17) * FX_SCALE * (0.75 + hash(sd + 4) * 0.5);
    const alpha = Math.sin(Math.min(1, ph * 1.15) * Math.PI) * 0.92;
    paint(g, blobPath(px, py, r, sd, ph * 900, 0.14, 1.18, 0.82), fill, OW_S, alpha);
  }
}

// ---------- 1. 小火球 ----------
// 单主体：一颗卡通火焰球——橙色团块身体 + 黄色内芯 + 背后三条
// 摆动的火舌，粗描边大色块。
//   起势 0–0.20s   闪光星吸入法杖宝珠，火球 pop 过冲长出、果冻抖
//   过程 0.20–0.85 沿抛物线真位移，球体沿速度夸张拉长（1.38 倍），
//                  火舌向后甩、速度线拖尾
//   命中 0.85s     落地帧结算；球体拍扁成三层漫画星芒爆裂
//                  （红/橙/黄），过冲胀大再果冻回弹，星形余烬飞溅
//   消散 1.25–1.8  星芒收缩，烟尘团升起散开
// 星级：1 小球小爆 / 2 球与爆裂明显变大 / 3 落地留燃烧地面
// （firepatch 区域）/ 4 三发依次（引擎错时），爆裂带金环。
function drawCartoonFireball(
  g: CanvasRenderingContext2D, x: number, y: number, r: number,
  ang: number, stretch: number, now: number, seed: number, alpha: number,
) {
  if (alpha <= 0.01 || r < 3) return;
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.scale(stretch, 1 / Math.sqrt(stretch));
  // 火舌：身后三条水滴形火苗，摆动幅度夸张
  for (let i = -1; i <= 1; i++) {
    const sway = Math.sin(now / 68 + seed + i * 2.1) * r * 0.42;
    const len = r * (2.05 - Math.abs(i) * 0.42) * (1 + 0.2 * Math.sin(now / 52 + i * 3.4));
    paint(
      g,
      dropPath(-r * 0.62, i * r * 0.58 + sway * 0.45, r * 0.64, len, -Math.PI / 2 + i * 0.46 + sway / r * 0.34),
      i === 0 ? "#e63b2e" : "#ff5a1f", OW_S, alpha,
    );
  }
  // 身体团块 + 内芯 + 高光块（赛璐璐三档）
  paint(g, blobPath(0, 0, r, seed, now, 0.1), "#ff6b1a", OW, alpha);
  paint(
    g, blobPath(r * 0.16, r * 0.1, r * 0.62, seed + 40, now, 0.12),
    "#ffb020", OW_S, alpha,
  );
  paint(
    g, blobPath(r * 0.34, r * 0.16, r * 0.24, seed + 80, now, 0.1),
    "#fff3b0", OW_S * 0.8, alpha,
  );
  g.restore();
}

function drawSmallFireball(g: CanvasRenderingContext2D, e: Effect, k: number, now: number) {
  const star = Math.min(4, Math.max(1, e.mag ?? 1));
  const t = k * e.dur;
  const ballR = ([21, 27, 29, 28][star - 1] ?? 21) * FX_SCALE;
  const blastR = ([72, 122, 128, 128][star - 1] ?? 72) * FX_SCALE;
  const seed = e.x2 * 0.61 + star * 37.7;
  const lift = lobLift(e.x, e.y, e.x2, e.y2 - 14);

  if (t < 0.2) {
    const gp = t / 0.2;
    gatherStars(g, e.x, e.y, 56 * FX_SCALE, gp, seed, ["#ffb020", "#ff6b1a", "#fff3b0"], 9, now);
    const head0 = projArc(e.x, e.y, e.x2, e.y2 - 14, 0.04, lift);
    // pop 过冲 + 果冻抖：先冲过头再缩回
    const pop = backOut(gp, 2.6) * (1 + jelly(gp * 0.2, 0.1, 40));
    drawCartoonFireball(g, e.x, e.y, ballR * Math.max(0.05, pop), head0.ang, 0.92, now, seed, Math.min(1, gp * 2.6));
    return;
  }
  if (t < 0.85) {
    const p = seg(t, 0.2, 0.85);
    const head = projArc(e.x, e.y, e.x2, e.y2 - 14, p, lift);
    // 出手瞬间再拉长、临落地压扁蓄势
    const stretch = 1.24 + 0.2 * Math.max(0, 1 - p / 0.16) - 0.26 * smooth(seg(p, 0.86, 1));
    speedLines(g, head.x, head.y, head.ang, ballR * 2.1, ballR * 1.15, "#ffd9a0", 0.85, seed, now);
    drawCartoonFireball(g, head.x, head.y, ballR, head.ang, stretch, now, seed, 1);
    return;
  }
  // 命中 + 消散：三层星芒爆裂
  const bt = t - 0.85;
  const baseY = e.y2 + 24;
  const env = 1 - seg(bt, 0.6, 0.95);
  groundSeat(g, e.x2, baseY, blastR * 0.64, "#7c2d12", env * 0.9, backOut(seg(bt, 0, 0.18), 1.8));
  const popP = seg(bt, 0, 0.14);
  const burstScale =
    backOut(popP, 2.4) * (1 - seg(bt, 0.42, 0.8) * 0.85) * (1 + jelly(bt, 0.07, 30));
  if (burstScale > 0.04) {
    const cy = e.y2 - blastR * 0.16;
    const rot = seed + bt * 1.5;
    paint(g, burstPath(e.x2, cy, blastR * burstScale, blastR * 0.52 * burstScale, 11, rot, seed, 0.82), "#e63b2e", OW, env);
    paint(g, burstPath(e.x2, cy, blastR * 0.74 * burstScale, blastR * 0.4 * burstScale, 9, -rot * 0.7, seed + 9, 0.85), "#ff7a1a", OW_S, env);
    paint(g, burstPath(e.x2, cy, blastR * 0.46 * burstScale, blastR * 0.26 * burstScale, 8, rot * 1.3, seed + 18, 0.88), "#ffc21f", OW_S, env);
    paint(g, blobPath(e.x2, cy, blastR * 0.2 * burstScale, seed + 27, now, 0.08), "#fff7d6", OW_S * 0.8, env);
  }
  chunkyShards(g, e.x2, e.y2 - 6, seg(bt, 0, 0.6), seed + 7, ["#ffb020", "#ff6b1a", "#fff3b0"], 12, blastR * 1.5, 5.2, "star");
  impactRing(g, e.x2, baseY, seg(bt, 0, 0.5), blastR * 1.55, "#ff7a1a", 0.95);
  if (star === 4) {
    impactRing(g, e.x2, baseY, seg(bt, 0.1, 0.62), blastR * 1.55, "#ffc21f", 0.9);
  }
  smokePuffs(g, e.x2, e.y2 - blastR * 0.3, seg(bt, 0.3, 0.95), seed + 13, 6, blastR * 0.62, "#8b7fa8");
}

// ---------- 2. 冰锥术 ----------
// 单主体：一根粗壮的卡通冰锥——平涂棱面（浅青/白/天蓝/深蓝四档
// 色块）、夸张三峰冠、粗描边。
//   起势 0–0.30s   高空闪光星汇聚，冰锥 pop 过冲凝聚长出、左右晃
//   过程 0.30–0.96 重力加速坠落，锥身纵向夸张拉长（1.24 倍），
//                  粗速度线撕在身后
//   命中 0.96s     尖端扎进路面帧结算冻结；锥体拍扁（0.66 倍高）
//                  再弹性回弹，地面粗裂纹放射，三角冰屑大块飞溅，
//                  基底小冰刺逐个 pop 扎出
//   消散 1.3–1.75  锥身果冻抖着缩短变细，大颗水滴滴落
// 星级：1 一根 / 2 两根 / 3 三根且锥体更大 / 4 七根横扫全场
// （根数与落点由引擎决定，每根走同一四段）。
function iceSpikePath(len: number, wid: number): Path2D {
  const hw = wid / 2;
  const crown = len * 0.13;
  const path = new Path2D();
  path.moveTo(0, 0);
  path.lineTo(-hw * 0.86, -len * 0.5);
  path.lineTo(-hw, -len + crown);
  path.lineTo(-hw * 0.48, -len - crown * 0.35);
  path.lineTo(-hw * 0.1, -len + crown * 0.5);
  path.lineTo(hw * 0.34, -len - crown * 0.6);
  path.lineTo(hw * 0.66, -len + crown * 0.62);
  path.lineTo(hw, -len + crown * 1.2);
  path.lineTo(hw * 0.82, -len * 0.46);
  path.closePath();
  return path;
}

function drawIceSpike(
  g: CanvasRenderingContext2D,
  tipX: number, tipY: number, len: number, wid: number,
  tilt: number, alpha: number, squashY: number,
) {
  if (alpha <= 0.01 || len < 6) return;
  g.save();
  g.translate(tipX, tipY);
  g.rotate(tilt);
  g.scale(1 / Math.sqrt(Math.max(0.3, squashY)), squashY);
  const hw = wid / 2;
  const body = iceSpikePath(len, wid);
  // 主体平涂 + 粗描边
  paint(g, body, "#7dd3fc", OW, alpha);
  // 棱面色块：裁进锥体内的三档平涂
  g.save();
  g.globalAlpha = alpha;
  g.clip(body);
  g.fillStyle = "#e0f2fe"; // 左月光面
  g.fillRect(-hw, -len * 1.2, hw * 0.92, len * 1.2);
  g.fillStyle = "#ffffff"; // 中央高光脊块
  g.beginPath();
  g.moveTo(-hw * 0.08, -len * 1.05);
  g.lineTo(hw * 0.3, -len * 1.05);
  g.lineTo(hw * 0.06, 0);
  g.lineTo(-hw * 0.2, 0);
  g.closePath();
  g.fill();
  g.fillStyle = "#2563eb"; // 右背光面
  g.beginPath();
  g.moveTo(hw * 0.42, -len * 1.1);
  g.lineTo(hw, -len * 1.1);
  g.lineTo(hw, 0);
  g.lineTo(hw * 0.18, 0);
  g.closePath();
  g.fill();
  // 斜向反光块（漫画式两道白杠）
  g.fillStyle = "rgba(255,255,255,0.85)";
  for (const [fy, fh] of [[0.72, 0.09], [0.48, 0.06]] as Array<[number, number]>) {
    g.beginPath();
    g.moveTo(-hw * 0.85, -len * fy);
    g.lineTo(-hw * 0.05, -len * (fy + fh));
    g.lineTo(-hw * 0.05, -len * (fy + fh * 0.4));
    g.lineTo(-hw * 0.85, -len * (fy - fh * 0.6));
    g.closePath();
    g.fill();
  }
  g.restore();
  // 描边补一遍，棱面块不吃掉轮廓
  g.save();
  g.globalAlpha = alpha;
  g.strokeStyle = INK;
  g.lineWidth = OW;
  g.lineJoin = "round";
  g.stroke(body);
  g.restore();
  g.restore();
}

function drawIcefall(g: CanvasRenderingContext2D, e: Effect, k: number, now: number) {
  const star = Math.min(4, Math.max(1, e.mag ?? e.x2 ?? 1));
  const t = k * e.dur;
  const seed = e.x * 0.83 + star * 19.3;
  const lenFull = ([152, 170, 200, 184][star - 1] ?? 152) * FX_SCALE;
  const widFull = ([66, 74, 88, 80][star - 1] ?? 66) * FX_SCALE;
  const baseY = e.y + 26;

  if (t < 0.96) {
    const formP = seg(t, 0, 0.3);
    const fallP = seg(t, 0.12, 0.96);
    const fallE = fallP * fallP; // 重力加速
    const tipY = baseY - (1 - fallE) * 300;
    const tipX = e.x + (1 - fallE) * 46;
    const pop = backOut(formP, 2.4);
    const len = lenFull * Math.max(0.08, pop);
    const wid = widFull * (0.55 + 0.45 * smooth(formP));
    if (t < 0.34) {
      gatherStars(g, tipX, tipY - len * 0.55, 62 * FX_SCALE, seg(t, 0, 0.34), seed, ["#a5f3fc", "#ffffff", "#7dd3fc"], 10, now);
    }
    if (fallP > 0.08) {
      speedLines(g, tipX, tipY - len * 0.55, Math.PI / 2, len * 0.62, wid * 0.85, "#e0f2fe", 0.55 + fallP * 0.4, seed, now);
    }
    const tilt = (1 - fallE) * 0.17 + Math.sin(now / 120 + seed) * 0.03 * (1 - fallE);
    const stretchY = 1 + fallE * 0.24 - smooth(seg(fallP, 0.9, 1)) * 0.12;
    drawIceSpike(g, tipX, tipY, len, wid, tilt, Math.min(1, t / 0.1), stretchY);
    return;
  }
  // 命中 + 消散
  const bt = t - 0.96;
  const meltP = seg(bt, 0.36, 0.79);
  const env = 1 - seg(bt, 0.62, 0.79);
  groundSeat(
    g, e.x, baseY, (star >= 3 ? 112 : 92) * FX_SCALE, "#bae6fd", env,
    backOut(seg(bt, 0, 0.2), 1.8),
  );
  // 地面粗裂纹：墨线打底 + 白线叠上，漫画式放射
  const crackGrow = backOut(seg(bt, 0, 0.24), 1.6);
  if (crackGrow > 0.02) {
    g.save();
    g.globalAlpha = env;
    g.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const sd = seed + 40 + i * 6.7;
      const dir = i % 2 === 0 ? 1 : -1;
      const reach = (44 + hash(sd) * 54) * FX_SCALE * crackGrow * (star >= 3 ? 1.3 : 1);
      const yOff = (hash(sd + 1) - 0.42) * 26 * FX_SCALE;
      for (const [wdt, style] of [
        [6.4 * FX_SCALE, INK],
        [3.4 * FX_SCALE, "#f0f9ff"],
      ] as Array<[number, string]>) {
        g.strokeStyle = style;
        g.lineWidth = wdt;
        g.beginPath();
        g.moveTo(e.x, baseY - 2);
        g.lineTo(e.x + dir * reach * 0.52, baseY + yOff * 0.5 - 4);
        g.lineTo(e.x + dir * reach, baseY + yOff);
        g.stroke();
      }
    }
    g.restore();
  }
  // 基底小冰刺：逐个 pop 过冲扎出
  for (let i = 0; i < 8; i++) {
    const sd = seed + i * 9.41;
    const mx = e.x + (hash(sd) - 0.5) * widFull * 3.3;
    const popP = backOut(seg(bt, 0.02 + i * 0.022, 0.24 + i * 0.022), 2.6);
    const mh = (22 + hash(sd + 1) * 34) * FX_SCALE * Math.max(0, popP) * (1 - meltP * 0.75);
    const mw = (13 + hash(sd + 2) * 10) * FX_SCALE;
    if (mh < 4) continue;
    const mini = new Path2D();
    mini.moveTo(mx - mw, baseY + 3);
    mini.lineTo(mx + (hash(sd + 3) - 0.5) * 8, baseY - mh);
    mini.lineTo(mx + mw, baseY + 3);
    mini.closePath();
    paint(g, mini, i % 2 === 0 ? "#bae6fd" : "#7dd3fc", OW_S, env);
  }
  chunkyShards(g, e.x, baseY - 6, seg(bt, 0, 0.45), seed + 3, ["#e0f2fe", "#7dd3fc", "#ffffff"], 13, 132 * FX_SCALE, 6.4, "tri");
  impactRing(g, e.x, baseY, seg(bt, 0, 0.42), (star >= 3 ? 142 : 114) * FX_SCALE, "#7dd3fc", 0.95);
  // 主锥：命中拍扁 → 弹性回弹 → 融化缩短果冻抖
  const squash = 0.66 + 0.42 * backOut(seg(bt, 0, 0.38), 2.8);
  const len = lenFull * 1.06 * (1 - meltP * 0.84);
  const wid = widFull * 0.96 * (1 - meltP * 0.4);
  const wob = Math.sin(now / 90 + seed) * 0.012 * (1 + meltP * 2.2);
  drawIceSpike(g, e.x, baseY + lenFull * 0.05, len, wid, wob, env, squash * (1 + jelly(bt, 0.05, 34)));
  // 融化大水滴
  if (meltP > 0.04 && meltP < 0.96) {
    for (let i = 0; i < 4; i++) {
      const sd = seed + 80 + i * 8.3;
      const ph = (now / (560 + hash(sd) * 280) + hash(sd + 1)) % 1;
      const dx = e.x + (hash(sd + 2) - 0.5) * wid * 0.85;
      const dy = baseY - len * (0.4 + hash(sd + 3) * 0.45) + ph * ph * len * 0.55;
      paint(
        g, dropPath(dx, dy, (3.4 + ph * 2) * FX_SCALE, (5.5 + ph * 3.5) * FX_SCALE, Math.PI),
        "#a5f3fc", OW_S * 0.8, env * (1 - ph * 0.5),
      );
    }
  }
}

// ---------- 3. 闪电箭 ----------
// 单主体：一支卡通闪电箭——锯齿闪电形箭杆（平涂黄/紫/金）+
// 大三角箭头 + 锯齿箭羽，粗描边，整支箭就是一块活闪电。
//   起势 0–0.22s   粗环法阵展开（三角刻度旋转），闪光星吸入，
//                  电箭凝聚并夸张后拉蓄势、压扁
//   过程 0.22–0.77 真位移沿抛物线射向首怪，箭身拉长、残影两道、
//                  速度线拖尾
//   命中 0.77s     箭头扎入帧结算并起连锁；星芒爆裂 + 粗锯齿电弧
// 连锁每一跳是单主体粗电弧带：墨描边打底的锯齿色带，先导头
// 生长到下一只怪（到达帧结算），全亮抖动，再自尾向头熄灭。
// 4 星雷暴：单主体卡通雷暴云团（平涂紫云 + 粗描边）滚压全场，
// 云下粗闪电形逐只落下（通道同画法）。
// 星级：1 连锁 3 / 2 连锁 5 / 3 连锁 5+麻痹（转紫）/ 4 全屏雷暴
// （金紫）。根数/麻痹由引擎结算，视觉只跟星走。

interface BoltPalette { body: string; core: string; burst: string }
function boltPalette(star: number): BoltPalette {
  if (star >= 4) return { body: "#ffc21f", core: "#fff7d6", burst: "#a78bfa" };
  if (star === 3) return { body: "#a78bfa", core: "#ffffff", burst: "#c4b5fd" };
  return { body: "#ffd21f", core: "#ffffff", burst: "#7dd3fc" };
}

/** 锯齿电弧折线点：seed 每 50ms 滚动，电弧因此活跳。 */
function boltPoints(
  x0: number, y0: number, x1: number, y1: number,
  segs: number, amp: number, seed: number, now: number,
): Array<[number, number]> {
  const roll = Math.floor(now / 50);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = -dy / dist;
  const ny = dx / dist;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const taper = Math.sin(f * Math.PI);
    const off =
      i === 0 || i === segs
        ? 0
        : (hash(seed + i * 12.99 + roll * 7.13) - 0.5) * 2 * amp * taper;
    pts.push([x0 + dx * f + nx * off, y0 + dy * f + ny * off]);
  }
  return pts;
}

/** 粗电弧带：墨描边 + 平涂色带 + 白芯，三层粗线条。 */
function strokeBoltBand(
  g: CanvasRenderingContext2D, pts: Array<[number, number]>,
  pal: BoltPalette, alpha: number, widthMul = 1,
) {
  if (alpha <= 0.01 || pts.length < 2) return;
  g.save();
  g.globalAlpha = alpha;
  g.lineCap = "round";
  g.lineJoin = "round";
  const passes: Array<[number, string]> = [
    [13.5 * widthMul * FX_SCALE, INK],
    [8.6 * widthMul * FX_SCALE, pal.body],
    [3.4 * widthMul * FX_SCALE, pal.core],
  ];
  for (const [wdt, style] of passes) {
    g.strokeStyle = style;
    g.lineWidth = wdt;
    g.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
    g.stroke();
  }
  g.restore();
}

/** 闪电箭主体：箭头在 (tipX,tipY)，沿 ang 指向。 */
function drawBoltArrow(
  g: CanvasRenderingContext2D, tipX: number, tipY: number, ang: number,
  len: number, star: number, alpha: number, now: number, seed: number,
  stretch = 1, silhouette = false,
) {
  const pal = boltPalette(star);
  g.save();
  g.translate(tipX, tipY);
  g.rotate(ang);
  g.scale(stretch, 1 / Math.sqrt(Math.max(0.4, stretch)));
  const w = len * 0.3;
  // 箭杆：经典锯齿闪电形（平涂色块）
  const jitter = (hash(seed + Math.floor(now / 50) * 3.1) - 0.5) * len * 0.05;
  const shaft = new Path2D();
  shaft.moveTo(-len, -w * 0.32);
  shaft.lineTo(-len * 0.58, -w * 0.32 + jitter);
  shaft.lineTo(-len * 0.72, w * 0.52);
  shaft.lineTo(-len * 0.3, w * 0.1);
  shaft.lineTo(-len * 0.42, w * 0.78);
  shaft.lineTo(-len * 0.04, -w * 0.14);
  shaft.lineTo(-len * 0.34, -w * 0.62);
  shaft.lineTo(-len * 0.52, -w * 0.08);
  shaft.closePath();
  // 箭羽：尾部两片锯齿翼
  for (const side of [-1, 1]) {
    const fin = new Path2D();
    fin.moveTo(-len * 0.86, side * w * 0.18);
    fin.lineTo(-len * 1.16, side * w * 0.95);
    fin.lineTo(-len * 1.02, side * w * 0.3);
    fin.lineTo(-len * 1.14, side * w * 0.42);
    fin.lineTo(-len * 0.94, side * w * 0.02);
    fin.closePath();
    paint(g, fin, pal.burst, OW_S, alpha);
  }
  paint(g, shaft, pal.body, OW, alpha);
  if (!silhouette) {
    // 白芯锯齿线
    g.save();
    g.globalAlpha = alpha;
    g.strokeStyle = pal.core;
    g.lineWidth = 3.6 * FX_SCALE;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(-len * 0.92, -w * 0.08);
    g.lineTo(-len * 0.6, w * 0.16 + jitter);
    g.lineTo(-len * 0.46, -w * 0.2);
    g.lineTo(-len * 0.14, -w * 0.06);
    g.stroke();
    g.restore();
  }
  // 箭头：大三角
  const head = new Path2D();
  head.moveTo(len * 0.16, 0);
  head.lineTo(-len * 0.2, -w * 0.72);
  head.lineTo(-len * 0.1, 0);
  head.lineTo(-len * 0.2, w * 0.72);
  head.closePath();
  paint(g, head, pal.core, OW, alpha);
  g.restore();
}

/** 小电法阵：粗双环 + 旋转三角刻度，起势展开、射出熄灭。 */
function drawBoltArray(
  g: CanvasRenderingContext2D, x: number, y: number, r: number,
  formP: number, alpha: number, star: number, now: number,
) {
  if (alpha <= 0.01) return;
  const pal = boltPalette(star);
  const rr = r * Math.max(0.1, backOut(formP, 2));
  g.save();
  g.translate(x, y);
  g.globalAlpha = alpha;
  g.lineCap = "round";
  for (const [rad, wdt, style] of [
    [rr, 9 * FX_SCALE, INK],
    [rr, 5.4 * FX_SCALE, pal.body],
    [rr * 0.68, 6.4 * FX_SCALE, INK],
    [rr * 0.68, 3.6 * FX_SCALE, pal.burst],
  ] as Array<[number, number, string]>) {
    g.strokeStyle = style;
    g.lineWidth = wdt;
    g.beginPath();
    g.arc(0, 0, rad, 0, Math.PI * 2);
    g.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + now / 420;
    const tri = new Path2D();
    const bx = Math.cos(a) * rr * 0.84;
    const by = Math.sin(a) * rr * 0.84;
    tri.moveTo(bx + Math.cos(a) * rr * 0.2, by + Math.sin(a) * rr * 0.2);
    tri.lineTo(bx + Math.cos(a + 2.5) * rr * 0.15, by + Math.sin(a + 2.5) * rr * 0.15);
    tri.lineTo(bx + Math.cos(a - 2.5) * rr * 0.15, by + Math.sin(a - 2.5) * rr * 0.15);
    tri.closePath();
    paint(g, tri, pal.core, OW_S * 0.8, alpha);
  }
  g.restore();
}

function drawArclight(g: CanvasRenderingContext2D, e: Effect, k: number, now: number) {
  const star = Math.min(4, Math.max(1, e.mag ?? 1));
  const t = k * e.dur;
  const seed = e.x2 * 0.47 + star * 23.9;
  const arrowLen = (84 + star * 14) * FX_SCALE;
  const lift = lobLift(e.x, e.y, e.x2, e.y2);

  if (t < 0.22) {
    const gp = t / 0.22;
    drawBoltArray(g, e.x + 14, e.y, 38 * FX_SCALE, gp, Math.min(1, gp * 2.5), star, now);
    gatherStars(g, e.x + 14, e.y, 58 * FX_SCALE, gp, seed, [boltPalette(star).body, "#ffffff"], 8, now);
    // 电箭在阵中凝聚：夸张后拉 + 压扁蓄势，临射前抖
    const aim = Math.atan2(e.y2 - e.y, e.x2 - e.x);
    const pull = 30 * gp * gp + Math.sin(now / 40) * 2.4 * gp;
    const tipX = e.x + 14 + Math.cos(aim) * (arrowLen * 0.44 - pull);
    const tipY = e.y + Math.sin(aim) * (arrowLen * 0.44 - pull);
    drawBoltArrow(
      g, tipX, tipY, aim, arrowLen * Math.max(0.1, backOut(gp, 2.2)),
      star, Math.min(1, gp * 2.2), now, seed, 1 - gp * 0.18,
    );
    return;
  }
  if (t < 0.77) {
    const p = seg(t, 0.22, 0.77);
    drawBoltArray(g, e.x + 14, e.y, 38 * FX_SCALE, 1, Math.max(0, 1 - (t - 0.22) / 0.18), star, now);
    const head = projArc(e.x, e.y, e.x2, e.y2, p, lift);
    // 残影：真实过去位置上的平涂剪影
    for (let i = 1; i <= 2; i++) {
      const q = p - i * 0.055;
      if (q <= 0) continue;
      const wp = projArc(e.x, e.y, e.x2, e.y2, q, lift);
      drawBoltArrow(g, wp.x, wp.y, wp.ang, arrowLen, star, 0.34 - i * 0.12, now, seed + i, 1.3, true);
    }
    speedLines(g, head.x, head.y, head.ang, arrowLen * 0.85, arrowLen * 0.3, "#fff7d6", 0.8, seed, now);
    drawBoltArrow(g, head.x, head.y, head.ang, arrowLen, star, 1, now, seed, 1.34);
    return;
  }
  // 命中 + 消散：星芒爆裂 + 粗电弧放射
  const ip = seg(t, 0.77, 0.9);
  const pal = boltPalette(star);
  const burstR = 84 * FX_SCALE * backOut(seg(ip, 0, 0.4), 2.4) * (1 - ip * 0.5);
  if (burstR > 4) {
    paint(g, burstPath(e.x2, e.y2, burstR, burstR * 0.56, 8, seed + ip * 2.2, seed), pal.body, OW, 1 - ip * 0.7);
    paint(g, burstPath(e.x2, e.y2, burstR * 0.6, burstR * 0.32, 8, -seed - ip * 3, seed + 5), pal.core, OW_S, 1 - ip * 0.6);
  }
  for (let i = 0; i < 6; i++) {
    const sd = seed + i * 9.7;
    const ang = (i / 6) * Math.PI * 2 + hash(sd) * 0.7;
    const reach = (44 + hash(sd + 1) * 48) * FX_SCALE * backOut(seg(ip, 0, 0.5), 1.8) * (1 - ip * 0.3);
    strokeBoltBand(
      g,
      boltPoints(e.x2, e.y2, e.x2 + Math.cos(ang) * reach, e.y2 + Math.sin(ang) * reach * 0.82, 3, reach * 0.24, sd, now),
      pal, (1 - ip) * 0.95, 0.72,
    );
  }
  chunkyShards(g, e.x2, e.y2, ip, seed + 3, [pal.body, "#ffffff"], 8, 84 * FX_SCALE, 5, "star");
}

/** 连锁/落雷通道（普通卡专用，mag=星级；技能雷电连锁不走这里）。 */
function drawNormalLightning(g: CanvasRenderingContext2D, e: Effect, k: number, now: number) {
  const star = Math.min(4, Math.max(1, e.mag ?? 1));
  const pal = boltPalette(star);
  const seed = e.x * 0.71 + e.y2 * 1.37;
  const dist = Math.hypot(e.x2 - e.x, e.y2 - e.y);
  const segs = Math.max(5, Math.min(11, Math.round(dist / 34)));
  const amp = Math.min(30, dist * 0.15) * FX_SCALE;
  const growP = seg(k, 0, 0.28);
  const dieP = seg(k, 0.55, 1);
  const flick = 0.82 + 0.18 * hash(Math.floor(now / 50) + seed);
  const alpha = flick * (1 - dieP * 0.85);
  const pts = boltPoints(e.x, e.y, e.x2, e.y2, segs, amp, seed, now);
  const headIdx = Math.max(1, Math.floor(growP * segs));
  const tailIdx = Math.floor(dieP * segs * 0.85);
  const live = pts.slice(Math.min(tailIdx, headIdx - 1), headIdx + 1);
  if (live.length >= 2) strokeBoltBand(g, live, pal, alpha, 1.25);
  // 先导头：星芒电核
  if (growP < 1) {
    const head = live[live.length - 1];
    if (head) {
      paint(g, star4Path(head[0], head[1], 21 * FX_SCALE, now / 90 + seed), pal.body, OW_S, 0.95);
    }
  }
  // 分叉小弧
  if (growP > 0.45 && dieP < 0.7) {
    const mid = pts[Math.floor(segs * 0.55)];
    if (mid) {
      const dir = hash(seed + Math.floor(now / 200)) > 0.5 ? 1 : -1;
      strokeBoltBand(
        g,
        boltPoints(mid[0], mid[1], mid[0] + dir * dist * 0.17, mid[1] + dist * 0.21, 3, amp * 0.7, seed + 91, now),
        pal, alpha * 0.6, 0.55,
      );
    }
  }
  // 到达爆点
  if (k >= 0.28) {
    const bp = seg(k, 0.28, 0.62);
    const br = 46 * FX_SCALE * backOut(seg(bp, 0, 0.6), 2.4) * (1 - bp * 0.5);
    if (br > 4) {
      paint(g, burstPath(e.x2, e.y2, br, br * 0.46, 8, seed + bp * 2.6, seed + 7), pal.burst, OW_S, 1 - bp * 0.75);
    }
    chunkyShards(g, e.x2, e.y2, bp, seed + 7, [pal.body, "#ffffff"], 7, 70 * FX_SCALE, 4.6, "star");
  }
}

/** 云团轮廓：顶部一串圆丘、底部波浪边，单主体平涂。 */
function cloudPath(
  cx: number, cy: number, halfW: number, hgt: number,
  seed: number, now: number, flatBottom = 0.32,
): Path2D {
  const path = new Path2D();
  const bumps = Math.max(5, Math.round(halfW / (36 * FX_SCALE)));
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= bumps; i++) {
    const f = i / bumps;
    const bx = cx - halfW + f * halfW * 2;
    const bumpH = Math.sin(f * Math.PI) * 0.55 + 0.45;
    const by =
      cy - hgt * bumpH * (0.68 + hash(seed + i * 3.3) * 0.58) +
      Math.sin(now / 700 + i * 1.9 + seed) * hgt * 0.045;
    pts.push([bx, by]);
  }
  const first = pts[0] ?? [cx - halfW, cy];
  path.moveTo(first[0], cy + hgt * flatBottom);
  path.quadraticCurveTo(first[0] - hgt * 0.24, cy - hgt * 0.1, first[0], first[1]);
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1] ?? first;
    const cur = pts[i] ?? first;
    const mx = (prev[0] + cur[0]) / 2;
    const my = Math.min(prev[1], cur[1]) - hgt * 0.34;
    path.quadraticCurveTo(mx, my, cur[0], cur[1]);
  }
  const last = pts[pts.length - 1] ?? first;
  path.quadraticCurveTo(last[0] + hgt * 0.24, cy - hgt * 0.1, last[0], cy + hgt * flatBottom);
  // 底部波浪边回起点
  const waves = bumps;
  for (let i = 1; i <= waves; i++) {
    const f = i / waves;
    const bx = cx + halfW - f * halfW * 2;
    const by = cy + hgt * flatBottom + Math.sin(f * Math.PI * waves + seed) * hgt * 0.12;
    path.lineTo(bx, by);
  }
  path.closePath();
  return path;
}

/** 4 星雷暴云：单主体卡通云团滚压全场，云腹闪粗闪电形。 */
function drawStormCloud(g: CanvasRenderingContext2D, e: Effect, k: number, now: number) {
  const t = k * e.dur;
  const formP = smooth(seg(t, 0, 0.45));
  const dieP = seg(t, 1.95, 2.4);
  const env = formP * (1 - dieP);
  if (env <= 0.01) return;
  const drift = -170 * (1 - formP) + dieP * 210;
  const cy = 74 - (1 - formP) * 60 + Math.sin(now / 900) * 5;
  const halfW = W * 0.56;
  const hgt = 90 * FX_SCALE;
  // 后层暗云（错位垫底，仍是同一团云的色阶）
  paint(g, cloudPath(W / 2 + drift - 26, cy - 20, halfW * 0.96, hgt * 0.92, 31.7, now), "#43356e", OW, env);
  // 主云团
  const body = cloudPath(W / 2 + drift, cy, halfW, hgt, 71.9, now);
  paint(g, body, "#5b4a8a", OW, env);
  // 底部暗部块 + 顶部高光丘（赛璐璐）
  g.save();
  g.globalAlpha = env;
  g.clip(body);
  g.fillStyle = "#4a3a75";
  g.fillRect(W / 2 + drift - halfW - 40, cy + hgt * 0.08, halfW * 2 + 80, hgt * 0.5);
  g.fillStyle = "#6a589c";
  for (let i = 0; i < 6; i++) {
    const hx = W / 2 + drift - halfW * 0.78 + i * halfW * 0.31;
    g.beginPath();
    g.ellipse(hx, cy - hgt * 0.52, 38 * FX_SCALE, 13 * FX_SCALE, -0.24, 0, Math.PI * 2);
    g.fill();
  }
  // 云内漩涡弧（粗线条翻滚感）
  g.strokeStyle = "#43356e";
  g.lineWidth = 5 * FX_SCALE;
  g.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const sx = W / 2 + drift - halfW * 0.66 + i * halfW * 0.33;
    const sy = cy - hgt * 0.12 + (i % 2) * hgt * 0.2;
    const a0 = now / 650 + i * 2.2;
    g.beginPath();
    g.arc(sx, sy, (17 + (i % 3) * 6) * FX_SCALE, a0, a0 + 3.6);
    g.stroke();
  }
  g.restore();
  // 云下粗闪电形闪烁（落雷预兆，落雷本体走通道）
  if (t > 0.45 && dieP < 0.4) {
    for (let i = 0; i < 4; i++) {
      const flash = Math.pow(Math.max(0, Math.sin(now / 170 + i * 2.9)), 5);
      if (flash < 0.18) continue;
      const bx = W * (0.16 + i * 0.23) + drift * 0.6 + Math.sin(now / 300 + i * 4) * 24;
      const by = cy + hgt * 0.34;
      const s = (30 + flash * 22) * FX_SCALE;
      const bolt = new Path2D();
      bolt.moveTo(bx + s * 0.22, by);
      bolt.lineTo(bx - s * 0.34, by + s * 1.05);
      bolt.lineTo(bx - s * 0.02, by + s * 1.05);
      bolt.lineTo(bx - s * 0.3, by + s * 1.85);
      bolt.lineTo(bx + s * 0.5, by + s * 0.82);
      bolt.lineTo(bx + s * 0.14, by + s * 0.82);
      bolt.closePath();
      paint(g, bolt, "#ffc21f", OW_S, env * flash);
    }
  }
}

// ---------- 4. 疾风波 / 龙卷 ----------
// 1-3 星单主体：一阵卡通旋风——粗线条螺旋卷头（墨描边+白/青双层
// 螺旋）真位移向右滚动，身后三条平涂风带飘带，地面尘团、落叶
// 大块面绕飞。
//   起势 k<0.16    卷头 pop 过冲旋起，落叶离地
//   过程           锋面公式与引擎击退结算同步，卷头高速旋转
//   消散 k>0.76    卷头胀大展开、风带断开，落叶飘落
// 4 星单主体：一道卡通龙卷——分层平涂椭圆风带（青/白交替、粗
// 描边）收束到地面尖点，螺旋粗弧绕体攀升，碎屑大块绕飞，尖点
// 尘团翻滚；三阵依次由引擎排队。触地成形 → 横扫 → 出场消散。
function drawWindGust(g: CanvasRenderingContext2D, e: Effect, k: number, now: number) {
  const star = Math.min(3, Math.max(1, e.x2 || 1));
  const sc = star >= 3 ? 1.9 : star === 2 ? 1.45 : 1;
  const frontX = e.x - 24 + 255 * sc * k;
  const formP = seg(k, 0, 0.16);
  const dieP = seg(k, 0.76, 1);
  const alpha = Math.min(1, formP * 2.2) * (1 - dieP * 0.92);
  if (alpha <= 0.01) return;
  const R =
    58 * sc * FX_SCALE *
    Math.max(0.08, backOut(formP, 2)) *
    (1 + dieP * 0.5);
  const cx = frontX - R * 0.52;
  const cy = ROAD_Y + 22 - R * 0.92;
  const seed = e.x * 0.97;

  groundSeat(g, frontX - R * 0.4, ROAD_Y + 26, R * 1.02, "#99f6e4", alpha * 0.5);
  // 地面尘团：扁圆色块被锋面掀起
  for (let i = 0; i < 5; i++) {
    const sd = seed + i * 8.9;
    const ph = (now / (380 + hash(sd) * 200) + hash(sd + 1)) % 1;
    const px = frontX - R * 1.9 + ph * R * 2.3;
    const py = ROAD_Y + 16 + hash(sd + 2) * 12 - Math.sin(ph * Math.PI) * 13;
    const r = (6 + ph * 8) * FX_SCALE * Math.min(1.4, sc);
    paint(
      g, blobPath(px, py, r, sd, now, 0.15, 1.25, 0.72), "#d6d3d1", OW_S,
      alpha * Math.sin(ph * Math.PI) * 0.6,
    );
  }

  // 身后风带飘带：平涂 tapered 色带 + 粗描边，波形推进
  for (let band = 0; band < 3; band++) {
    const yBase = cy - R * (0.58 - band * 0.54);
    const len = R * (2.7 - band * 0.5) * smooth(formP);
    const thick = R * (0.17 - band * 0.03);
    const top: Array<[number, number]> = [];
    const bot: Array<[number, number]> = [];
    const steps = 16;
    for (let sIdx = 0; sIdx <= steps; sIdx++) {
      const f = sIdx / steps;
      const px = cx - f * len;
      const py =
        yBase +
        Math.sin(f * 6.4 - now / 110 + band * 2.1) * R * 0.17 * f +
        f * f * R * 0.36;
      const th = thick * (1 - f * 0.82);
      top.push([px, py - th]);
      bot.push([px, py + th]);
    }
    const ribbon = new Path2D();
    top.forEach(([px, py], i) => (i === 0 ? ribbon.moveTo(px, py) : ribbon.lineTo(px, py)));
    for (let i = bot.length - 1; i >= 0; i--) {
      const p = bot[i];
      if (p) ribbon.lineTo(p[0], p[1]);
    }
    ribbon.closePath();
    paint(g, ribbon, band === 1 ? "#f0fdfa" : "#99f6e4", OW_S, alpha * (0.95 - band * 0.14));
  }

  // 螺旋卷头：墨底粗螺旋 + 白/青双色螺旋叠上，高速旋转
  const spin = now / 78 + seed;
  const spiral = (turns: number, rMax: number, phase: number): Path2D => {
    const path = new Path2D();
    const steps = 42;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const a = phase + f * turns * Math.PI * 2;
      const rr = rMax * (0.12 + f * 0.88);
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr * 0.92;
      if (i === 0) path.moveTo(px, py);
      else path.lineTo(px, py);
    }
    return path;
  };
  g.save();
  g.globalAlpha = alpha;
  g.lineCap = "round";
  for (const [wdt, style, phase] of [
    [17 * FX_SCALE * Math.min(1.5, sc), INK, spin],
    [11 * FX_SCALE * Math.min(1.5, sc), "#f0fdfa", spin],
    [6.4 * FX_SCALE * Math.min(1.5, sc), "#2dd4bf", spin + 0.55],
  ] as Array<[number, string, number]>) {
    g.strokeStyle = style;
    g.lineWidth = wdt;
    g.stroke(spiral(1.65, R, phase));
  }
  g.restore();
  // 卷心
  paint(g, blobPath(cx, cy, R * 0.14, seed, now, 0.1), "#ccfbf1", OW_S, alpha);

  // 落叶：大块叶片绕卷头飞，消散飘落
  for (let i = 0; i < 10; i++) {
    const sd = seed + i * 7.31;
    const orbit = now / (270 + hash(sd) * 150) + hash(sd + 1) * Math.PI * 2;
    const orad = R * (0.6 + hash(sd + 2) * 0.9);
    let lx = cx + Math.cos(orbit) * orad - dieP * 34;
    let ly = cy + Math.sin(orbit) * orad * 0.92 + dieP * dieP * R * 1.15;
    if (formP < 1) ly += (1 - formP) * R * 0.85;
    const sz = (9 + hash(sd + 3) * 7) * FX_SCALE;
    const leaf = dropPath(lx, ly, sz * 0.55, sz, orbit * 2 + i);
    paint(g, leaf, i % 3 === 0 ? "#2dd4bf" : i % 3 === 1 ? "#86efac" : "#fde68a", OW_S * 0.8, alpha);
  }
}

export function drawNormalTornadoes(g: CanvasRenderingContext2D, s: BattleState, now: number) {
  for (const tor of s.tornadoes) {
    if (tor.delay > 0) continue;
    const baseY = ROAD_Y + 24;
    const formP = smooth(seg(tor.x, -90, 70));
    const dieP = seg(tor.x, W + 30, W + 170);
    const alpha = formP * (1 - dieP);
    if (alpha <= 0.01) continue;
    const topY = ROAD_Y - 246 * (0.45 + 0.55 * formP) + dieP * 64;
    const sway = Math.sin(now / 240 + tor.spin) * 13 * formP;
    const seed = tor.spin * 37.3;

    groundSeat(g, tor.x, baseY + 2, 104 * FX_SCALE, "#99f6e4", alpha);
    // 尖点尘团翻滚
    for (let i = 0; i < 6; i++) {
      const sd = seed + i * 6.3;
      const ph = (now / (460 + hash(sd) * 240) + hash(sd + 1)) % 1;
      const ang = ph * Math.PI * 2 + tor.spin;
      const rx = (30 + ph * 82) * FX_SCALE;
      const px = tor.x + Math.cos(ang) * rx;
      const py = baseY + 2 + Math.sin(ang) * rx * 0.2 - ph * 10;
      const r = (8 + ph * 13) * FX_SCALE;
      paint(
        g, blobPath(px, py, r, sd, now, 0.15, 1.25, 0.72), "#e7e5e4", OW_S,
        alpha * (1 - ph) * 0.95,
      );
    }

    // 漏斗主体：分层平涂椭圆带，青/白交替，冠宽尖收，层心摆动
    const layers = 8;
    for (let i = 0; i < layers; i++) {
      const f = i / (layers - 1); // 0 尖点 → 1 冠部
      const cy = baseY + (topY - baseY) * f;
      const cx =
        tor.x + sway * f * f +
        Math.sin(now / 190 + i * 1.35 + tor.spin) * (3 + f * 9);
      const rx =
        (15 + Math.pow(f, 1.4) * 88) * FX_SCALE *
        (0.5 + 0.5 * formP) * (1 + dieP * 0.4) *
        (1 + Math.sin(now / 160 + i * 2.1) * 0.045);
      const band = new Path2D();
      band.ellipse(cx, cy, rx, rx * 0.38, Math.sin(now / 300 + i) * 0.06, 0, Math.PI * 2);
      paint(g, band, i % 2 === 0 || i === layers - 1 ? "#14b8a6" : "#ccfbf1", OW_S, alpha);
    }
    // 螺旋粗弧绕体攀升（旋转读法）
    g.save();
    g.globalAlpha = alpha;
    g.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      const f = ((now / 620 + i / 7 + tor.spin * 0.13) % 1 + 1) % 1;
      const cy = baseY + (topY - baseY) * f;
      const cx = tor.x + sway * f * f;
      const rx = (15 + Math.pow(f, 1.4) * 88) * FX_SCALE * (0.5 + 0.5 * formP);
      const a0 = tor.spin * 3 + i * 2.4 + now / 105;
      for (const [wdt, style] of [
        [(6.8 + f * 3.4) * FX_SCALE, INK],
        [(4 + f * 2.2) * FX_SCALE, "#ffffff"],
      ] as Array<[number, string]>) {
        g.strokeStyle = style;
        g.lineWidth = wdt;
        g.beginPath();
        g.ellipse(cx, cy, rx, rx * 0.3, 0, a0, a0 + 1.7 + f * 0.8);
        g.stroke();
      }
    }
    g.restore();
    // 冠部云团
    paint(
      g, cloudPath(tor.x + sway, topY + 16, 78 * FX_SCALE, 40 * FX_SCALE, seed, now, 0.2),
      "#5eead4", OW, alpha,
    );
    // 碎屑大块绕飞
    for (let i = 0; i < 13; i++) {
      const sd = seed + i * 7.31;
      const f = 0.1 + hash(sd) * 0.85;
      const cy = baseY + (topY - baseY) * f + Math.sin(now / 140 + i * 2.2) * 7;
      const rx = (20 + Math.pow(f, 1.4) * 96) * FX_SCALE;
      const a = now / (190 - f * 80) + i * 2.7;
      const dx = tor.x + sway * f * f + Math.cos(a) * rx;
      const dy = cy + Math.sin(a) * rx * 0.3;
      const sz = (5.5 + hash(sd + 1) * 5.5) * FX_SCALE;
      paint(
        g, dropPath(dx, dy, sz * 0.55, sz, a * 2 + i),
        i % 3 === 0 ? "#2dd4bf" : i % 3 === 1 ? "#86efac" : "#fde68a",
        OW_S * 0.8, alpha * (0.55 + 0.45 * Math.abs(Math.sin(a))),
      );
    }
  }
}

// ---------- 5. 藤蔓毒刺（区域） ----------
// 单主体：一片卡通毒刺床——粗壮弯曲毒刺（平涂绿身 + 黄绿毒尖块
// + 粗描边）成波次 pop 扎出地面，扎在带描边的深绿毒土色块上。
// 不是缠绕藤蔓（不与世界树根须撞型），是地刺。
//   起势 0–0.45s   毒土色块 pop 铺开，土块大颗顶起（armT 后扎人）
//   成形           毒刺自中心向外成波次过冲扎出，果冻晃
//   持续           刺床起伏呼吸；3 星起大颗毒珠在刺尖凝聚滴落
//   消散           毒刺自外向内缩回土里
// 星级：1 小片 / 2 变宽 / 3 更宽更高+毒珠 / 4 满地毒刺横贯全路。
function drawThornBed(
  g: CanvasRenderingContext2D, x: number, y: number, r: number,
  frac: number, now: number, ageSec: number, star: number,
) {
  const baseY = y + 26;
  const seed = x * 0.37 + star * 13.1;
  const formP = seg(ageSec, 0, 0.45);
  const dieP = frac < 0.16 ? 1 - frac / 0.16 : 0;
  const alpha = Math.min(1, ageSec / 0.18 + 0.2) * (1 - dieP * 0.4);
  if (alpha <= 0.01) return;
  const bedRx = Math.min(r, 640) * 1.04;

  // 毒土色块：深绿扁椭圆 + 内圈亮绿 + 粗裂纹
  groundSeat(g, x, baseY, bedRx, "#14532d", alpha, backOut(formP, 1.6));
  g.save();
  g.globalAlpha = alpha * 0.9;
  g.fillStyle = "#166534";
  g.beginPath();
  g.ellipse(x, baseY - 2, bedRx * 0.86, Math.min(bedRx * 0.86 * 0.17, 34 * FX_SCALE), 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 3.6 * FX_SCALE;
  g.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    const sd = seed + i * 8.7;
    const dir = i % 2 === 0 ? 1 : -1;
    const reach = bedRx * (0.35 + hash(sd) * 0.55) * smooth(formP);
    const yOff = (hash(sd + 1) - 0.35) * bedRx * 0.15;
    g.beginPath();
    g.moveTo(x, baseY - 2);
    g.lineTo(x + dir * reach * 0.55, baseY + yOff * 0.6);
    g.lineTo(x + dir * reach, baseY + yOff);
    g.stroke();
  }
  g.restore();
  // 起势土块
  if (ageSec < 0.55) {
    chunkyShards(g, x, baseY - 4, ageSec / 0.55, seed, ["#a16207", "#65a30d", "#854d0e"], 11, Math.min(r, 190) * FX_SCALE * 0.9, 6, "tri");
  }

  // 毒刺：后排先画（矮、暗），前排后画（高、亮），粗壮大块
  const count = Math.round(Math.min(54, Math.max(9, r / 19)));
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < count; i++) {
      const sd = seed + i * 12.99 + row * 78.23;
      const fx = x - r * 0.96 + ((i + hash(sd)) / count) * r * 1.92;
      const depth = row === 0 ? 0.64 : 1;
      const rowBaseY = baseY - 5 + row * 9 + hash(sd + 1) * 5;
      const distF = Math.abs(fx - x) / Math.max(1, r);
      const grow = backOut(seg(ageSec, distF * 0.3, distF * 0.3 + 0.36), 2.5);
      const sink = 1 - smooth(seg(dieP, distF * 0.55, distF * 0.55 + 0.45));
      const breathe = 1 + Math.sin(now / 560 + i * 1.3 + row * 2) * 0.045;
      const hgt =
        (36 + Math.pow(hash(sd + 2), 1.5) * 86 + star * 9) *
        depth * Math.max(0, grow) * sink * breathe * FX_SCALE * 0.84;
      if (hgt < 5) continue;
      const lean = (hash(sd + 3) - 0.5) * 17 + Math.sin(now / 420 + i * 1.7 + row) * 3.2;
      const wid = (13 + hash(sd + 4) * 8) * depth * FX_SCALE;
      const tipX = fx + lean;
      const tipY = rowBaseY - hgt;
      // 刺身：弯曲锥体平涂
      const body = new Path2D();
      body.moveTo(fx - wid, rowBaseY + 3);
      body.quadraticCurveTo(fx - wid * 0.34, rowBaseY - hgt * 0.6, tipX, tipY);
      body.quadraticCurveTo(fx + wid * 0.44, rowBaseY - hgt * 0.52, fx + wid, rowBaseY + 3);
      body.closePath();
      paint(g, body, row === 0 ? "#15803d" : "#22c55e", OW_S, alpha);
      // 暗部块（右半）+ 脊线高光块
      g.save();
      g.globalAlpha = alpha;
      g.clip(body);
      g.fillStyle = row === 0 ? "#14532d" : "#15803d";
      g.beginPath();
      g.moveTo(fx + wid * 0.08, rowBaseY + 3);
      g.quadraticCurveTo(fx + wid * 0.3, rowBaseY - hgt * 0.55, tipX, tipY);
      g.quadraticCurveTo(fx + wid * 0.44, rowBaseY - hgt * 0.52, fx + wid, rowBaseY + 3);
      g.closePath();
      g.fill();
      g.restore();
      // 毒尖块
      const tipH = hgt * (star >= 3 ? 0.46 : 0.32);
      const tip = new Path2D();
      tip.moveTo(tipX - wid * 0.42, tipY + tipH);
      tip.lineTo(tipX, tipY);
      tip.lineTo(tipX + wid * 0.42, tipY + tipH);
      tip.quadraticCurveTo(tipX, tipY + tipH * 0.72, tipX - wid * 0.42, tipY + tipH);
      tip.closePath();
      paint(g, tip, star >= 3 ? "#d9f99d" : "#bef264", OW_S * 0.85, alpha);
      // 侧倒钩大三角
      if (hash(sd + 5) > 0.4) {
        const dir = hash(sd + 6) > 0.5 ? 1 : -1;
        const by = rowBaseY - hgt * 0.46;
        const bx = fx + lean * 0.46;
        const barb = new Path2D();
        barb.moveTo(bx, by);
        barb.lineTo(bx + dir * wid * 2.1, by - hgt * 0.24);
        barb.lineTo(bx + dir * wid * 0.36, by + 5);
        barb.closePath();
        paint(g, barb, row === 0 ? "#16a34a" : "#4ade80", OW_S * 0.85, alpha);
      }
      // 毒珠：3 星起大颗水滴在刺尖凝聚、拉长、滴落
      if (star >= 3 && row === 1 && i % 3 === 0 && grow > 0.7) {
        const ph = (now / (980 + hash(sd + 7) * 540) + hash(sd + 8)) % 1;
        const drip = ph > 0.78 ? (ph - 0.78) * 170 : 0;
        const bw = (3.2 + ph * 3.4) * FX_SCALE;
        const bh = (5 + ph * 6.5) * FX_SCALE;
        paint(
          g, dropPath(tipX, tipY + bh * 0.4 + drip, bw, bh, Math.PI),
          "#bef264", OW_S * 0.8, alpha * (ph < 0.9 ? 0.98 : 0.98 * (1 - (ph - 0.9) / 0.1)),
        );
        paint(
          g, blobPath(tipX - bw * 0.3, tipY + drip + bh * 0.1, bw * 0.34, sd, now, 0.05),
          "#f7fee7", OW_S * 0.5, alpha * 0.95,
        );
      }
    }
  }
}

// ---------- 6. 毒雾（区域） ----------
// 单主体：一团卡通毒雾——平涂绿云团（暗后层 + 亮前层，粗描边、
// 波浪底边）自落点 pop 漫开、停留翻滚、沉降消散；表面大毒泡
// 肿胀破裂成粗环，大颗毒滴垂落。
// 星级：1 小团 / 2 变宽（叠毒更快，引擎）/ 3 停留更久雾更厚 /
// 4 全屏毒雾（横贯全路、略透保可读，成形帧全体满层）。
function drawPoisonFog(
  g: CanvasRenderingContext2D, x: number, y: number, r: number,
  frac: number, now: number, ageSec: number, star: number,
) {
  const baseY = y + 28;
  const seed = x * 0.61 + star * 17.9;
  const full = star >= 4;
  const spreadP = seg(ageSec, 0, 0.55);
  const dieP = frac < 0.18 ? 1 - frac / 0.18 : 0;
  const alpha = Math.min(1, ageSec / 0.26 + 0.18) * (1 - dieP * 0.75) * (full ? 0.64 : 0.96);
  if (alpha <= 0.01) return;
  const halfW = Math.min(r, 660) * 1.14 * (0.22 + 0.78 * Math.max(0.05, backOut(spreadP, 1.5)));
  const fogH = (star >= 3 ? 76 : 64) * FX_SCALE * (full ? 0.66 : 1) * (0.5 + 0.5 * smooth(spreadP)) * (1 - dieP * 0.45);
  const sinkY = dieP * fogH * 0.34;

  // 毒洼色块
  groundSeat(g, x, baseY, halfW * 0.94, "#3f6212", alpha * (full ? 0.55 : 1), backOut(spreadP, 1.5));
  g.save();
  g.globalAlpha = alpha * 0.85;
  g.fillStyle = "#4d7c0f";
  g.beginPath();
  g.ellipse(x, baseY - 2, halfW * 0.84, Math.min(halfW * 0.84 * 0.16, 32 * FX_SCALE), 0, 0, Math.PI * 2);
  g.fill();
  g.restore();

  // 雾团主体：后层暗云 + 前层亮云（同一团的色阶）
  const cy = baseY - fogH * 0.42 + sinkY;
  paint(g, cloudPath(x - halfW * 0.04, cy - fogH * 0.22, halfW * 0.94, fogH * 0.94, seed + 40, now, 0.3), "#3f6212", OW, alpha);
  const body = cloudPath(x, cy, halfW, fogH, seed, now, 0.34);
  paint(g, body, "#65a30d", OW, alpha);
  // 暗部块 + 高光丘 + 翻滚弧（赛璐璐）
  g.save();
  g.globalAlpha = alpha;
  g.clip(body);
  g.fillStyle = "#4d7c0f";
  g.fillRect(x - halfW - 30, cy + fogH * 0.1, halfW * 2 + 60, fogH * 0.55);
  g.fillStyle = "#84cc16";
  const hills = Math.max(3, Math.round(halfW / (86 * FX_SCALE)));
  for (let i = 0; i < hills; i++) {
    const hx = x - halfW * 0.76 + (i / Math.max(1, hills - 1)) * halfW * 1.52;
    g.beginPath();
    g.ellipse(hx, cy - fogH * 0.54, 34 * FX_SCALE, 12 * FX_SCALE, -0.22, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = "#3f6212";
  g.lineWidth = 4.6 * FX_SCALE;
  g.lineCap = "round";
  for (let i = 0; i < hills; i++) {
    const sx = x - halfW * 0.62 + (i / Math.max(1, hills - 1)) * halfW * 1.24;
    const sy = cy - fogH * 0.08 + (i % 2) * fogH * 0.2;
    const a0 = now / 720 + i * 2.4 + seed;
    g.beginPath();
    g.arc(sx, sy, (14 + (i % 3) * 5) * FX_SCALE, a0, a0 + 3.8);
    g.stroke();
  }
  g.restore();

  // 表面大毒泡：肿胀 → 破裂成粗环
  for (let i = 0; i < (full ? 20 : 14); i++) {
    const sd = seed + 900 + i * 11.31;
    const ph = (now / (1180 + hash(sd) * 780) + hash(sd + 1)) % 1;
    const bx = x + (hash(sd + 2) * 2 - 1) * halfW * 0.86;
    const by = baseY - fogH * (0.3 + hash(sd + 3) * 0.55) + sinkY - ph * 10;
    if (ph < 0.8) {
      const br = (5 + ph * 13) * FX_SCALE;
      const bubble = new Path2D();
      bubble.arc(bx, by, br, 0, Math.PI * 2);
      paint(g, bubble, "#bef264", OW_S, alpha * 0.95);
      paint(
        g, blobPath(bx - br * 0.34, by - br * 0.38, br * 0.3, sd, now, 0.05),
        "#f7fee7", OW_S * 0.5, alpha * 0.95,
      );
    } else {
      const rp = (ph - 0.8) / 0.2;
      const br = 15 * FX_SCALE * (1 + rp * 1.1);
      g.save();
      g.globalAlpha = alpha * (1 - rp);
      g.lineCap = "round";
      for (const [wdt, style] of [
        [6.4 * FX_SCALE, INK],
        [3.8 * FX_SCALE, "#d9f99d"],
      ] as Array<[number, string]>) {
        g.strokeStyle = style;
        g.lineWidth = wdt;
        g.beginPath();
        g.ellipse(bx, by, br, br * 0.46, 0, 0, Math.PI * 2);
        g.stroke();
      }
      g.restore();
    }
  }
  // 毒滴垂落
  for (let i = 0; i < 6; i++) {
    const sd = seed + 1400 + i * 9.7;
    const ph = (now / (900 + hash(sd) * 480) + hash(sd + 1)) % 1;
    const bx = x + (hash(sd + 2) * 2 - 1) * halfW * 0.8;
    const topY = baseY - fogH * (0.36 + hash(sd + 3) * 0.3) + sinkY;
    const dy = topY + ph * ph * (baseY - topY);
    paint(
      g, dropPath(bx, dy, (3.4 + ph * 2) * FX_SCALE, (5.5 + ph * 4) * FX_SCALE, Math.PI),
      "#bef264", OW_S * 0.8, alpha * (ph < 0.9 ? 0.95 : 0.95 * (1 - (ph - 0.9) / 0.1)),
    );
  }
}

// ---------- 小火球 3★+ 燃烧地面（区域） ----------
// 单主体：一片卡通火焰地——焦土色块上成排火舌（水滴形平涂火苗，
// 橙外黄内粗描边）此起彼伏地舔起、压扁、弹起。
//   起势 落地帧点燃，火舌自中心 pop 漫开
//   持续 火舌群波浪式起伏，星形余烬升起
//   消散 火舌变矮缩回，焦土冷却
function drawFirePatchFx(
  g: CanvasRenderingContext2D, x: number, y: number, r: number,
  frac: number, now: number, ageSec: number, star: number,
) {
  const baseY = y + 26;
  const seed = x * 0.61 + star * 7.3;
  const spreadP = seg(ageSec, 0, 0.4);
  const dieP = frac < 0.22 ? 1 - frac / 0.22 : 0;
  const alpha = Math.min(1, ageSec / 0.14 + 0.25) * (1 - dieP * 0.7);
  if (alpha <= 0.01) return;
  const halfW = r * (0.36 + 0.64 * Math.max(0.05, backOut(spreadP, 1.6))) * (1 - dieP * 0.3);

  groundSeat(g, x, baseY, halfW * 1.04, "#431407", alpha);
  // 熔岩粗裂纹
  g.save();
  g.globalAlpha = alpha;
  g.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    const sd = seed + i * 8.7;
    const dir = i % 2 === 0 ? 1 : -1;
    const reach = halfW * (0.4 + hash(sd) * 0.55);
    const yOff = (hash(sd + 1) - 0.35) * halfW * 0.16;
    for (const [wdt, style] of [
      [6.2 * FX_SCALE, INK],
      [3.6 * FX_SCALE, "#ff7a1a"],
    ] as Array<[number, string]>) {
      g.strokeStyle = style;
      g.lineWidth = wdt;
      g.beginPath();
      g.moveTo(x, baseY - 1);
      g.lineTo(x + dir * reach * 0.55, baseY + yOff * 0.6);
      g.lineTo(x + dir * reach, baseY + yOff);
      g.stroke();
    }
  }
  g.restore();

  // 火舌排：后排暗高、前排亮矮，波浪起伏 + 压扁弹起
  const count = Math.max(8, Math.round(halfW / (19 * FX_SCALE)));
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < count; i++) {
      const sd = seed + i * 12.31 + row * 61.7;
      const fx = x - halfW * 0.92 + ((i + hash(sd) * 0.7) / count) * halfW * 1.84;
      const distF = Math.abs(fx - x) / Math.max(1, halfW);
      const grow = backOut(seg(ageSec, distF * 0.24, distF * 0.24 + 0.3), 2.4);
      if (grow <= 0.03) continue;
      const wave = 1 + Math.sin(now / 210 + i * 1.55 + row * 2.6) * 0.24;
      const fh =
        (44 + hash(sd + 1) * 40 + star * 6) * (row === 0 ? 1.08 : 0.82) *
        grow * wave * (1 - dieP * 0.62) * FX_SCALE;
      const fw = (16 + hash(sd + 2) * 8) * FX_SCALE * (2 - wave) * 0.72;
      const sway = Math.sin(now / 260 + i * 2.2 + row) * 0.22;
      const rowBaseY = baseY - 3 + row * 8;
      paint(
        g, dropPath(fx, rowBaseY - fh * 0.42, fw, fh * 0.58, sway),
        row === 0 ? "#e63b2e" : "#ff6b1a", OW_S, alpha,
      );
      paint(
        g, dropPath(fx, rowBaseY - fh * 0.3, fw * 0.56, fh * 0.38, sway * 1.2),
        "#ffc21f", OW_S * 0.8, alpha,
      );
    }
  }
  // 星形余烬升起
  for (let i = 0; i < 9; i++) {
    const sd = seed + 300 + i * 14.7;
    const ph = (now / (1050 + hash(sd) * 620) + hash(sd + 1)) % 1;
    const px = x + (hash(sd + 2) - 0.5) * halfW * 1.7 + Math.sin(ph * 6 + sd) * 9;
    const py = baseY - 12 - ph * (58 + hash(sd + 3) * 40) * FX_SCALE;
    const sz = (5.5 + hash(sd + 4) * 4.5) * FX_SCALE * Math.sin(ph * Math.PI);
    if (sz < 1.5) continue;
    paint(g, star4Path(px, py, sz, now / 200 + sd), i % 2 === 0 ? "#ffb020" : "#ff6b1a", OW_S * 0.7, alpha);
  }
}

// ---------- 调度入口（draw.ts 在 gemini 贴图层之前调用） ----------

/** 普通卡一次性特效。返回 true 表示已绘制（贴图层不再接手）。 */
export function drawNormalEffect(
  g: CanvasRenderingContext2D, e: Effect, k: number, now: number,
): boolean {
  switch (e.kind) {
    case "arcfire":
      drawSmallFireball(g, e, k, now);
      return true;
    case "icefall":
      drawIcefall(g, e, k, now);
      return true;
    case "arclight":
      drawArclight(g, e, k, now);
      return true;
    case "lightning":
      // 只有普通卡的连锁/落雷带 mag（星级）；技能雷电连锁 mag 为空，
      // 继续走它自己的版本，不在本轮范围。
      if (e.mag === undefined) return false;
      drawNormalLightning(g, e, k, now);
      return true;
    case "stormcloud":
      drawStormCloud(g, e, k, now);
      return true;
    case "windwave":
      drawWindGust(g, e, k, now);
      return true;
    default:
      return false;
  }
}

/** 普通卡区域特效（毒刺床/毒雾/燃烧地面）。 */
export function drawNormalZone(
  g: CanvasRenderingContext2D, kind: string, x: number, y: number, r: number,
  frac: number, now: number, ageSec: number, star: number,
): boolean {
  switch (kind) {
    case "thorn":
      drawThornBed(g, x, y, r, frac, now, ageSec, star);
      return true;
    case "poison":
      drawPoisonFog(g, x, y, r, frac, now, ageSec, star);
      return true;
    case "firepatch":
      drawFirePatchFx(g, x, y, r, frac, now, ageSec, star);
      return true;
    default:
      return false;
  }
}
