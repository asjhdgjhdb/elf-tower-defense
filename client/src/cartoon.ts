// cartoon.ts — B 卡通夸张风全游戏绘制层（2026-12-17，用户定版：
// 整游戏换风格，粗轮廓、大色块；战斗背景、高塔与门、主角、全部
// 怪物、古龙、16 张高级/传说特效全部同风，玩法数值与时序一字不动）。
//
// 视觉语言与 normalFx.ts 的普通卡完全一致：深紫黑粗描边（ink）、
// 平涂纯色 + 两三档赛璐璐色阶、夸张形变（压扁/拉长/果冻回弹）、
// 漫画星芒爆裂、粗速度线。没有径向渐变柔光、没有贴图精灵。
// 所有时序常量直接读 engine.ts（火球法阵 0.52s 发射、1.12s 落地；
// 审判 0.71s 插地；终焉蓄势 0.34s 后箭尖真实位移；陨星五颗各自
// landT；锁链 0.62s 锁住；时停 0.67s 冻结），画面与结算同帧。

import {
ARROWRAIN_FIRST_LAUNCH_T,
ARROWRAIN_FLIGHT_T,
ARROWRAIN_INTERVAL_T,
DOOM_CHARGE_T,
DOOM_TIP_END_X,
DOOM_TIP_START_OFF,
DOOM_TRAVEL_T,
FIREBALL_FLY_T,
FIREBALL_LAUNCH_T,
HOLYCHAIN_BIND_T,
METEOR_FALLS,
METEOR_IMPACT_XS,
PIERCE_DRAW_T,
PIERCE_NOCK_FWD,
PIERCE_PULL,
PIERCE_STAGGER_T,
PIERCE_TRAVEL_T,
ROAD_Y,
TIMESTOP_FORM_T,
TOWER_X,
W,
entrancePose,
dragonFlameLength,
type BattleState,
type Effect,
type Monster,
} from "./engine";

// ---------- 卡通工具箱 ----------

export const INK = "#241133";
const OW = 5; // 主描边
const OW_S = 3.4; // 小件描边

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const easeOut = (v: number) => 1 - Math.pow(1 - clamp01(v), 3);
const backOut = (v: number, s = 2.2) => {
  const t = clamp01(v) - 1;
  return 1 + t * t * ((s + 1) * t + s);
};
const jelly = (t: number, amp = 0.16, freq = 26) =>
  t <= 0 ? 0 : Math.sin(t * freq) * amp * Math.exp(-t * 6.5);
function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

type G = CanvasRenderingContext2D;

/** 平涂 + 粗描边。 */
function paint(g: G, path: Path2D, fill: string, ow: number = OW, alpha = 1) {
  if (alpha <= 0.01) return;
  // Manual state restore instead of save()/restore() (2026-12-18
  // 卡顿优化）: paint runs hundreds of times per frame and the
  // full state-stack copy adds up on phones. Every property paint
  // touches is put back, including lineWidth — ow=0 deliberately
  // strokes at the caller's inherited width (canvas ignores a
  // lineWidth of 0), exactly as the save/restore version did.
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
function circ(cx: number, cy: number, r: number): Path2D {
  const p = new Path2D();
  p.arc(cx, cy, Math.max(0.1, r), 0, Math.PI * 2);
  return p;
}
function ell(cx: number, cy: number, rx: number, ry: number, rot = 0): Path2D {
  const p = new Path2D();
  p.ellipse(cx, cy, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
  return p;
}
function rr(x: number, y: number, w: number, h: number, r: number): Path2D {
  const p = new Path2D();
  p.roundRect(x, y, w, h, r);
  return p;
}
function poly(pts: Array<[number, number]>): Path2D {
  const p = new Path2D();
  pts.forEach(([x, y], i) => (i === 0 ? p.moveTo(x, y) : p.lineTo(x, y)));
  p.closePath();
  return p;
}
/** 果冻团块。 */
function blob(
  cx: number, cy: number, r: number, seed: number, now: number,
  wobble = 0.09, sx = 1, sy = 1, rot = 0,
): Path2D {
  const pts: Array<[number, number]> = [];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rad =
      r *
      (1 +
        wobble * Math.sin(a * 3 + seed + now / 210) +
        wobble * 0.6 * Math.sin(a * 5 - seed * 1.7 + now / 150));
    pts.push([cx + Math.cos(a + rot) * rad * sx, cy + Math.sin(a + rot) * rad * sy]);
  }
  const p = new Path2D();
  const mid = (i: number): [number, number] => {
    const a = pts[i % n] ?? [cx, cy];
    const b = pts[(i + 1) % n] ?? [cx, cy];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  const m0 = mid(n - 1);
  p.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const pt = pts[i] ?? [cx, cy];
    const m = mid(i);
    p.quadraticCurveTo(pt[0], pt[1], m[0], m[1]);
  }
  p.closePath();
  return p;
}
/** 漫画星芒爆裂形。 */
function burstPath(cx: number, cy: number, r: number, spikes: number, rot: number, inner = 0.55): Path2D {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < spikes * 2; i++) {
    const a = rot + (i / (spikes * 2)) * Math.PI * 2;
    const rad = i % 2 === 0 ? r : r * inner;
    pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  return poly(pts);
}
function star4(cx: number, cy: number, r: number, rot = 0): Path2D {
  return burstPath(cx, cy, r, 4, rot, 0.32);
}
/** 粗线条（带 ink 描边感的双层线）。 */
function thickLine(
  g: G, pts: Array<[number, number]>, color: string, w: number, alpha = 1,
) {
  if (alpha <= 0.01 || pts.length < 2) return;
  const prevAlpha = g.globalAlpha;
  const prevJoin = g.lineJoin;
  const prevCap = g.lineCap;
  const prevStroke = g.strokeStyle;
  const prevWidth = g.lineWidth;
  g.globalAlpha = alpha;
  g.lineJoin = "round";
  g.lineCap = "round";
  for (const [lw, style] of [[w + OW_S, INK], [w, color]] as Array<[number, string]>) {
    g.strokeStyle = style;
    g.lineWidth = lw;
    g.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
    g.stroke();
  }
  g.globalAlpha = prevAlpha;
  g.lineJoin = prevJoin;
  g.lineCap = prevCap;
  g.strokeStyle = prevStroke;
  g.lineWidth = prevWidth;
}
function projArc(x0: number, y0: number, x1: number, y1: number, p: number, lift: number) {
  const q = clamp01(p);
  return {
    x: x0 + (x1 - x0) * q,
    y: y0 + (y1 - y0) * q - 4 * lift * q * (1 - q),
    ang: Math.atan2(y1 - y0 - 4 * lift * (1 - 2 * q), x1 - x0),
  };
}
const lobLift = (x0: number, y0: number, x1: number, y1: number) =>
  Math.min(120, Math.max(36, Math.hypot(x1 - x0, y1 - y0) * 0.18));

/** 落地接触色块：扁椭圆带粗描边，把主体焊在路面上。 */
function groundPad(g: G, x: number, y: number, r: number, color: string, alpha = 1) {
  paint(g, ell(x, y, r, r * 0.3), color, OW_S, alpha);
}

/** 大块碎屑：星形/三角/圆点，带描边。 */
function debris(
  g: G, cx: number, cy: number, r: number, t: number, seed: number,
  colors: string[], count = 10, spread = 1,
) {
  for (let i = 0; i < count; i++) {
    const a = hash(seed + i * 3.1) * Math.PI * 2;
    const d = r * spread * (0.35 + hash(seed + i * 7.7) * 0.85) * easeOut(t);
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d * 0.72 + t * t * 26;
    const s = (5 + hash(seed + i * 5.3) * 8) * (1 - t * 0.55);
    if (s <= 1) continue;
    const color = colors[i % colors.length] ?? "#ffd23f";
    const alpha = 1 - t * t;
    if (i % 3 === 0) paint(g, star4(x, y, s, a + t * 4), color, OW_S * 0.7, alpha);
    else if (i % 3 === 1)
      paint(g, poly([[x, y - s], [x + s * 0.8, y + s * 0.7], [x - s * 0.8, y + s * 0.7]]), color, OW_S * 0.7, alpha);
    else paint(g, circ(x, y, s * 0.55), color, OW_S * 0.7, alpha);
  }
}


// ---------- 静态层缓存（2026-12-18 卡顿优化）----------
// 背景与高塔绝大部分是静止的平涂大块，原先每帧重画（背景约
// 900 次、高塔约 600 次画布调用），手机上光栅化跟不上就微微
// 卡顿。静止部分按当前渲染倍率渲染到离屏画布一次，之后每帧
// 1:1 贴回；星星眨眼、云漂移、旗帜、火把、爪印圈仍逐帧画，
// 画面与逐帧全画一致。缓存四周留 LAYER_PAD 余量，震屏平移
// 时不露边；渲染倍率变化（缩放/动态分辨率）时自动重建。
const LAYER_PAD = 28;

interface LayerCache {
  canvas: HTMLCanvasElement;
  scale: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

function blitLayer(
  g: G,
  cache: LayerCache | null,
  x: number,
  y: number,
  w: number,
  h: number,
  render: (cg: G) => void,
): LayerCache | null {
  const scale = g.getTransform().a;
  if (!(scale > 0) || typeof document === "undefined") {
    render(g);
    return cache;
  }
  let c = cache;
  if (
    !c ||
    Math.abs(c.scale - scale) > 0.001 ||
    c.x !== x ||
    c.y !== y ||
    c.w !== w ||
    c.h !== h
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const cg = canvas.getContext("2d");
    if (!cg) {
      render(g);
      return cache;
    }
    cg.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
    render(cg);
    c = { canvas, scale, x, y, w, h };
  }
  const alpha = g.globalAlpha;
  g.globalAlpha = 1;
  g.drawImage(c.canvas, x, y, w, h);
  g.globalAlpha = alpha;
  return c;
}

// ---------- 战斗背景 ----------

/**
 * 卡通夜空舞台：平涂色带天空、大月亮带笑脸、粗描边云团、远山与
 * 城堡剪影、墓碑枯树、笔直大石板路。几何与旧版一致：路面顶边
 * ROAD_Y+6，怪物脚线不变。
 */
let skyLayer: LayerCache | null = null;
let groundLayer: LayerCache | null = null;

export function drawCartoonBackground(
  g: G, vx: number, vy: number, vw: number, vh: number, now: number,
) {
  // 天空+月亮、远山到路面都是静止的，走静态层缓存；中间的
  // 星星眨眼与云漂移逐帧画，叠放顺序与逐帧全画时一致。
  skyLayer = blitLayer(
    g, skyLayer,
    vx - LAYER_PAD, vy - LAYER_PAD, vw + LAYER_PAD * 2, ROAD_Y - vy + LAYER_PAD,
    (cg) => drawSkyStatic(cg, vx, vy, vw, vh),
  );
  drawSkyLive(g, vx, vy, vw, vh, now);
  groundLayer = blitLayer(
    g, groundLayer,
    vx - LAYER_PAD, 130, vw + LAYER_PAD * 2, vy + vh + LAYER_PAD - 130,
    (cg) => drawGroundStatic(cg, vx, vy, vw, vh),
  );
}

/** 静止层一：天空三档平涂色带 + 大月亮。 */
function drawSkyStatic(g: G, vx: number, vy: number, vw: number, vh: number) {
  // 天空三档平涂色带
  const bands: Array<[number, string]> = [
    [0, "#2c2470"],
    [0.42, "#3b2d8f"],
    [0.72, "#4a3aa8"],
    [1, "#553f9e"],
  ];
  g.fillStyle = bands[0]![1];
  g.fillRect(vx - LAYER_PAD, vy - LAYER_PAD, vw + LAYER_PAD * 2, LAYER_PAD + 1);
  for (let i = 0; i < bands.length - 1; i++) {
    const [f0, c] = bands[i]!;
    const f1 = bands[i + 1]![0];
    g.fillStyle = c;
    g.fillRect(vx - LAYER_PAD, vy + f0 * vh, vw + LAYER_PAD * 2, (f1 - f0) * vh + 1);
  }
  // 大月亮（右上）：粗描边圆盘 + 陨石坑 + 眯眼笑
  const moonX = vx + vw * 0.8;
  const moonY = vy + vh * 0.2;
  const moonR = vh * 0.115;
  paint(g, circ(moonX, moonY, moonR * 1.22), "#ffe9a8", 0, 0.28);
  paint(g, circ(moonX, moonY, moonR), "#ffe9a8", OW);
  paint(g, circ(moonX - moonR * 0.38, moonY + moonR * 0.3, moonR * 0.17), "#f5cf7a", OW_S);
  paint(g, circ(moonX + moonR * 0.42, moonY - moonR * 0.42, moonR * 0.13), "#f5cf7a", OW_S);
  g.save();
  g.strokeStyle = INK;
  g.lineWidth = OW_S;
  g.lineCap = "round";
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(moonX + s * moonR * 0.34, moonY - moonR * 0.08, moonR * 0.16, Math.PI * 1.1, Math.PI * 1.9);
    g.stroke();
  }
  g.beginPath();
  g.arc(moonX, moonY + moonR * 0.18, moonR * 0.3, Math.PI * 0.15, Math.PI * 0.85);
  g.stroke();
  g.restore();
}

/** 逐帧层：星星慢慢眨、云团缓慢漂。 */
function drawSkyLive(g: G, vx: number, vy: number, vw: number, vh: number, now: number) {
  // 星星：四角星大块面，慢慢眨
  for (let i = 0; i < 46; i++) {
    const x = vx + hash(i * 3.7) * vw;
    const y = vy + hash(i * 9.1) * vh * 0.52;
    const tw = 0.55 + 0.45 * Math.sin(now / 700 + i * 1.7);
    const r = (3.5 + hash(i * 5.3) * 5) * tw;
    paint(g, star4(x, y, r, i), i % 4 === 0 ? "#ffd23f" : "#fff3c4", 2, 0.95);
  }
  // 云团：粗描边扁团，缓慢漂
  const cloud = (cx: number, cy: number, s: number, color: string) => {
    const p = new Path2D();
    p.ellipse(cx, cy, 62 * s, 20 * s, 0, 0, Math.PI * 2);
    p.ellipse(cx - 38 * s, cy + 5 * s, 38 * s, 15 * s, 0, 0, Math.PI * 2);
    p.ellipse(cx + 40 * s, cy + 4 * s, 42 * s, 16 * s, 0, 0, Math.PI * 2);
    p.ellipse(cx + 2 * s, cy - 13 * s, 36 * s, 17 * s, 0, 0, Math.PI * 2);
    paint(g, p, color, OW_S);
  };
  const drift = (now / 240) % (vw + 320);
  cloud(vx - 160 + drift, vy + vh * 0.16, 1.05, "#6a5acd");
  cloud(vx - 160 + ((drift + vw * 0.55) % (vw + 320)), vy + vh * 0.3, 0.8, "#5b4bb3");
  cloud(vx + vw * 0.34 + Math.sin(now / 2600) * 14, vy + vh * 0.1, 0.66, "#7a68d8");
}

/** 静止层二：远山、城堡、枯树墓碑、草地与大石板路。 */
function drawGroundStatic(g: G, vx: number, vy: number, vw: number, vh: number) {
  const bottom = vy + vh;
  // 远山两层大色块
  const hill = (baseY: number, amp: number, color: string, seed: number) => {
    const p = new Path2D();
    p.moveTo(vx - LAYER_PAD - 10, bottom + LAYER_PAD);
    p.lineTo(vx - LAYER_PAD - 10, baseY);
    p.lineTo(vx - 10, baseY);
    const steps = 7;
    for (let i = 1; i <= steps; i++) {
      const x = vx + (i / steps) * (vw + 20) - 10;
      const y = baseY - Math.abs(Math.sin(seed + i * 1.35)) * amp;
      const px = vx + ((i - 0.5) / steps) * (vw + 20) - 10;
      p.quadraticCurveTo(px, y - amp * 0.55, x, baseY - Math.abs(Math.sin(seed + (i + 0.5) * 1.35)) * amp * 0.4);
    }
    p.lineTo(vx + vw + LAYER_PAD + 10, baseY - Math.abs(Math.sin(seed + (steps + 0.5) * 1.35)) * amp * 0.4);
    p.lineTo(vx + vw + LAYER_PAD + 10, bottom + LAYER_PAD);
    p.closePath();
    paint(g, p, color, OW);
  };
  hill(ROAD_Y - 46, 120, "#3f3690", 1.2);
  // 远景城堡剪影（右侧山头）：粗描边塔楼 + 黄窗
  {
    const cx = vx + vw * 0.9;
    const cy = ROAD_Y - 118;
    paint(g, rr(cx - 34, cy, 68, 86, 6), "#4a3aa8", OW_S);
    paint(g, poly([[cx - 42, cy + 4], [cx, cy - 52], [cx + 42, cy + 4]]), "#ff5d8f", OW_S);
    paint(g, rr(cx - 62, cy + 26, 30, 60, 5), "#4a3aa8", OW_S);
    paint(g, poly([[cx - 68, cy + 30], [cx - 47, cy - 8], [cx - 26, cy + 30]]), "#ff5d8f", OW_S);
    paint(g, rr(cx + 32, cy + 26, 30, 60, 5), "#4a3aa8", OW_S);
    paint(g, poly([[cx + 26, cy + 30], [cx + 47, cy - 8], [cx + 68, cy + 30]]), "#ff5d8f", OW_S);
    for (const [wx, wy] of [[-16, 22], [10, 22], [-3, 48], [-52, 48], [42, 48]] as Array<[number, number]>)
      paint(g, rr(cx + wx, cy + wy, 11, 15, 5), "#ffd23f", OW_S * 0.7);
    thickLine(g, [[cx, cy - 52], [cx, cy - 74]], INK, 3);
    paint(g, poly([[cx, cy - 74], [cx + 24, cy - 66], [cx, cy - 58]]), "#ffd23f", OW_S * 0.7);
  }
  hill(ROAD_Y - 8, 64, "#2e7d6b", 4.1);
  // 枯树与墓碑（路面后景）：粗枝干 + 圆头墓碑
  const tree = (x: number, s: number) => {
    thickLine(g, [[x, ROAD_Y + 2], [x - 4 * s, ROAD_Y - 62 * s]], "#5b3a8c", 11 * s);
    thickLine(g, [[x - 4 * s, ROAD_Y - 52 * s], [x - 34 * s, ROAD_Y - 84 * s]], "#5b3a8c", 6 * s);
    thickLine(g, [[x - 4 * s, ROAD_Y - 58 * s], [x + 28 * s, ROAD_Y - 92 * s]], "#5b3a8c", 6 * s);
    thickLine(g, [[x - 20 * s, ROAD_Y - 72 * s], [x - 30 * s, ROAD_Y - 98 * s]], "#5b3a8c", 4 * s);
    thickLine(g, [[x + 14 * s, ROAD_Y - 78 * s], [x + 34 * s, ROAD_Y - 104 * s]], "#5b3a8c", 4 * s);
    paint(g, circ(x - 32 * s, ROAD_Y - 100 * s, 5 * s), "#8a7bd8", OW_S * 0.6);
    paint(g, circ(x + 36 * s, ROAD_Y - 106 * s, 5 * s), "#8a7bd8", OW_S * 0.6);
  };
  tree(vx + vw * 0.62, 1);
  tree(vx + vw * 0.97, 1.25);
  const tomb = (x: number, s: number, tilt: number) => {
    g.save();
    g.translate(x, ROAD_Y + 4);
    g.rotate(tilt);
    paint(g, rr(-17 * s, -46 * s, 34 * s, 48 * s, 15 * s), "#b8aee0", OW_S);
    thickLine(g, [[0, -36 * s], [0, -18 * s]], "#6a5acd", 4 * s);
    thickLine(g, [[-7 * s, -30 * s], [7 * s, -30 * s]], "#6a5acd", 4 * s);
    g.restore();
  };
  tomb(vx + vw * 0.52, 0.9, -0.06);
  tomb(vx + vw * 0.72, 1.1, 0.05);
  tomb(vx + vw * 0.86, 0.8, 0.1);
  // 草地带：路面后一排草丛大块
  g.fillStyle = "#37b24d";
  g.fillRect(vx - LAYER_PAD, ROAD_Y - 6, vw + LAYER_PAD * 2, 14);
  g.strokeStyle = INK;
  g.lineWidth = OW_S;
  g.beginPath();
  g.moveTo(vx - LAYER_PAD, ROAD_Y - 6);
  g.lineTo(vx + vw + LAYER_PAD, ROAD_Y - 6);
  g.stroke();
  for (let i = 0; i < 26; i++) {
    const x = vx + hash(i * 7.3) * vw;
    const s = 0.7 + hash(i * 3.9) * 0.7;
    paint(
      g,
      poly([[x - 9 * s, ROAD_Y + 2], [x - 3 * s, ROAD_Y - 16 * s], [x + 1 * s, ROAD_Y - 4 * s], [x + 5 * s, ROAD_Y - 19 * s], [x + 10 * s, ROAD_Y + 2]]),
      i % 2 ? "#2f9e44" : "#40c057",
      OW_S * 0.7,
    );
  }
  // 大石板路：三排错缝大块，粗描边，顶边亮线
  const deckTop = ROAD_Y + 6;
  const rows: Array<{ y: number; h: number; w: number; off: number }> = [
    { y: 0, h: 17, w: 118, off: 0 },
    { y: 17, h: 25, w: 152, off: 64 },
    { y: 42, h: 38, w: 196, off: 20 },
  ];
  g.fillStyle = "#5b4bb3";
  g.fillRect(vx - LAYER_PAD, deckTop, vw + LAYER_PAD * 2, bottom + LAYER_PAD - deckTop);
  rows.forEach((row, ri) => {
    let x = vx - row.w + row.off;
    let idx = 0;
    while (x < vx + vw + LAYER_PAD + row.w) {
      const v = hash(ri * 131 + idx * 17.3);
      const color = v < 0.33 ? "#8f7bd8" : v < 0.66 ? "#7a63c7" : "#9d8ae0";
      paint(g, rr(x + 3, deckTop + row.y + 3, row.w - 6, row.h - 5, 9), color, OW_S);
      if (v > 0.72)
        paint(g, ell(x + row.w * 0.32, deckTop + row.y + row.h * 0.42, row.w * 0.16, row.h * 0.2), "#b3a4ea", 0, 0.8);
      x += row.w;
      idx++;
    }
  });
  // 路面前脸：深紫大块 + 粗横线
  const faceY = deckTop + 80;
  if (faceY < bottom) {
    g.fillStyle = "#3f3690";
    g.fillRect(vx - LAYER_PAD, faceY, vw + LAYER_PAD * 2, bottom + LAYER_PAD - faceY);
    thickLine(g, [[vx - LAYER_PAD, faceY], [vx + vw + LAYER_PAD, faceY]], "#553f9e", 4);
    for (let x = vx - 110; x < vx + vw + LAYER_PAD; x += 150)
      thickLine(g, [[x, faceY + 8], [x, bottom + LAYER_PAD - 6]], "#2c2470", 5);
  }
}

// ---------- 高塔与门 ----------

function doorOpenAmount(elapsed: number): number {
  // Walk-out entrance timeline (engine entrancePose): the door
  // opens, the elf + pet walk out, the door closes behind them.
  return entrancePose(elapsed).doorOpen;
}

/**
 * 卡通高塔：贴左缘、塔基落路面（与旧几何一致：门洞 x -196..-118、
 * 门顶 y186、塔基 y347），粗描边石砖大块、粉色锥顶、月亮徽记、
 * 双开木门带开合动画（开局打开再合上，doorOverride 优先）、
 * 两侧火把、宠物爪印圈。受击时整塔红闪抖动。
 */

/** 拱形门洞路径：门洞 x -196..-118、门顶 y186、塔基 y347。 */
function towerDoorArch(): Path2D {
  const baseY = ROAD_Y + 12;
  const doorL = -196;
  const doorR = -118;
  const doorTop = 186;
  const arch = new Path2D();
  arch.moveTo(doorL, baseY);
  arch.lineTo(doorL, doorTop + 44);
  arch.quadraticCurveTo(doorL, doorTop, (doorL + doorR) / 2, doorTop);
  arch.quadraticCurveTo(doorR, doorTop, doorR, doorTop + 44);
  arch.lineTo(doorR, baseY);
  arch.closePath();
  return arch;
}

/**
 * 大门本体：不透明深色门洞 + 只落在门框边缘/门槛地面的暖光 +
 * 双开木门（open 0..1，两扇错峰开合）+ 门框石块。overlayOnly
 * 时只重画门扇与门框——出场动画里主角/宠物画在塔与门扇之间，
 * 靠这一层把他们压回门内（门关时完全遮住、开门时只露门缝后
 * 的轮廓、走出后门扇在身后合上）。门洞绝不能铺一整面半透明
 * 黄色：那会让主角像隔着黄玻璃被看见（2026-12-22 真机反馈）。
 */
function drawTowerDoor(g: G, open: number, overlayOnly = false) {
  const baseY = ROAD_Y + 12;
  const doorL = -196;
  const doorR = -118;
  const doorTop = 186;
  const arch = towerDoorArch();
  if (!overlayOnly) paint(g, arch, "#1d0f33", OW + 1);
  g.save();
  g.clip(arch);
  if (!overlayOnly) {
    // 室内纵深：左右内壁都是不透明暗色块，后墙保持深紫黑，
    // 主角站在门内时背景是实打实的暗部，不是透光的黄面。
    paint(
      g,
      poly([[doorL, baseY], [doorL, doorTop + 42], [doorL + 14, doorTop + 58], [doorL + 14, baseY]]),
      "#2d1847",
      0,
    );
    paint(
      g,
      poly([[doorR, baseY], [doorR, doorTop + 42], [doorR - 14, doorTop + 58], [doorR - 14, baseY]]),
      "#140826",
      0,
    );
    if (open > 0.02) {
      // 暖光只许落在两处：门槛地面一小片光池、门洞内缘一圈
      // 细 rim。两者都画在主角/宠物之前（他们随后以不透明
      // 身体盖住光池），出场遮罩再把门内部分整体压暗，
      // 所以暖色永远不会以半透明面罩在人物身上。
      paint(g, ell(-157, baseY - 4, 26 + open * 10, 8), "#8a5a1d", 0, 0.5 * open);
      paint(g, ell(-157, baseY - 4, 17 + open * 7, 5), "#c98a2d", 0, 0.45 * open);
      g.save();
      g.strokeStyle = `rgba(201,138,45,${0.55 * open})`;
      g.lineWidth = 7;
      g.lineJoin = "round";
      g.stroke(arch);
      g.restore();
    }
  }
  const leaf = (hingeX: number, dir: 1 | -1, amt: number) => {
    const w = 39 * (1 - amt * 0.82);
    const x0 = dir === 1 ? hingeX : hingeX - w;
    const p = new Path2D();
    p.moveTo(x0, baseY);
    p.lineTo(x0, doorTop + 40);
    p.quadraticCurveTo(x0 + (dir === 1 ? w : 0), doorTop + 2, x0 + w, doorTop + 26);
    p.lineTo(x0 + w, baseY);
    p.closePath();
    paint(g, p, "#b5651d", OW_S);
    // 木板粗线 + 铁带 + 门环
    g.save();
    g.clip(p);
    g.strokeStyle = INK;
    g.lineWidth = OW_S * 0.8;
    for (let i = 1; i < 3; i++) {
      g.beginPath();
      g.moveTo(x0 + (w / 3) * i, doorTop);
      g.lineTo(x0 + (w / 3) * i, baseY);
      g.stroke();
    }
    g.restore();
    for (const by of [doorTop + 58, doorTop + 108]) {
      paint(g, rr(x0 + 2, by, Math.max(4, w - 4), 11, 4), "#495057", OW_S * 0.7);
      paint(g, circ(x0 + 8, by + 5.5, 2.6), "#ffd23f", 1.6);
      paint(g, circ(x0 + w - 8, by + 5.5, 2.6), "#ffd23f", 1.6);
    }
    const ringX = dir === 1 ? x0 + w - 9 : x0 + 9;
    g.save();
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(ringX, doorTop + 88, 7, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = "#ffd23f";
    g.lineWidth = 2.2;
    g.beginPath();
    g.arc(ringX, doorTop + 88, 7, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  };
  leaf(doorL, 1, Math.min(1, open * 1.12));
  leaf(doorR, -1, Math.max(0, Math.min(1, (open - 0.09) / 0.91)));
  g.restore();
  paint(g, arch, "rgba(0,0,0,0)", OW + 1);
  // 门框石块
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * (0.08 + i * 0.21);
    const x = -157 + Math.cos(a) * -46;
    const y = doorTop + 40 - Math.sin(a) * 46;
    paint(g, circ(x, y, 9), "#8f7bd8", OW_S);
  }
}

/**
 * 出场遮罩层（draw.ts 在主角/宠物之后调用，仅出场期间）：先给
 * 门洞内部压一层足够深的暗色——还在门内的人只剩暗色轮廓、
 * 已迈出门框的部分立刻恢复正常颜色（遮罩严格裁在拱形门洞
 * 内，空间上分界，不靠时间淡出）——再把门扇与门框重画在他
 * 们前面。门全关时这一层把主角完全藏回门内，开门后她从门
 * 缝后迈步走出。宠物同层处理。
 */
export function drawTowerDoorwayOverlay(g: G, s: BattleState) {
  const pose = entrancePose(s.elapsed);
  if (!pose.active) return;
  if (pose.doorwayShade > 0.01) {
    g.save();
    g.globalAlpha = pose.doorwayShade;
    g.fillStyle = "#10051f";
    g.fill(towerDoorArch());
    g.restore();
  }
  drawTowerDoor(g, s.doorOverride ?? pose.doorOpen, true);
}

let towerLayer: LayerCache | null = null;

export function drawCartoonTower(g: G, s: BattleState, now: number) {
  // 静止的塔身走静态层缓存，旗帜/火把/爪印圈逐帧画；受击红闪
  // 与开门动画期间（开局几秒）整塔逐帧画，画面不变。
  const open = s.doorOverride ?? doorOpenAmount(s.elapsed);
  if (s.towerFlash > 0 || open > 0.02) {
    drawCartoonTowerLive(g, s, now);
    return;
  }
  towerLayer = blitLayer(g, towerLayer, -300, -64, 264, 452, (cg) => drawTowerStatic(cg));
  drawTowerAnimated(g, now);
}

/** 静止层：塔身、城垛、锥顶、徽记、藤蔓、关着的大门。 */
function drawTowerStatic(g: G) {
  const baseY = ROAD_Y + 12;
  // 接触影
  paint(g, ell(-188, baseY + 4, 104, 13), "#241133", 0, 0.35);
  // 塔身：微收分梯形大块
  const body = poly([[-272, baseY], [-258, 92], [-118, 92], [-104, baseY]]);
  paint(g, body, "#c9bdf2", OW + 1);
  // 右侧暗面色阶
  paint(g, poly([[-150, 92], [-118, 92], [-104, baseY], [-138, baseY]]), "#a794e0", 0, 0.85);
  // 石砖大块：粗横线 + 错缝竖线（裁在塔身内）
  g.save();
  g.clip(body);
  g.strokeStyle = INK;
  g.lineWidth = OW_S;
  g.lineCap = "round";
  for (let y = 128; y < baseY; y += 36) {
    g.beginPath();
    g.moveTo(-276, y);
    g.lineTo(-100, y);
    g.stroke();
  }
  for (let r = 0; r < 7; r++) {
    const y0 = 92 + r * 36;
    for (let x = -258 + (r % 2) * 34; x < -112; x += 68) {
      g.beginPath();
      g.moveTo(x, y0 + 3);
      g.lineTo(x - 2, y0 + 33);
      g.stroke();
    }
  }
  // 几块砖换色
  paint(g, rr(-248, 164, 62, 32, 8), "#b3a4ea", 0, 0.9);
  paint(g, rr(-180, 236, 62, 32, 8), "#b3a4ea", 0, 0.9);
  paint(g, rr(-252, 272, 62, 32, 8), "#d8cff7", 0, 0.9);
  g.restore();
  paint(g, body, "rgba(0,0,0,0)", OW + 1);
  // 城垛
  for (let i = 0; i < 5; i++) {
    const x = -262 + i * 34;
    paint(g, rr(x, 62, 26, 36, 6), "#c9bdf2", OW);
  }
  paint(g, rr(-268, 88, 160, 16, 7), "#8f7bd8", OW);
  // 中央锥顶 + 旗
  paint(g, poly([[-228, 66], [-188, -16], [-148, 66]]), "#ff5d8f", OW);
  paint(g, poly([[-188, -16], [-148, 66], [-172, 66]]), "#e0447c", 0, 0.9);
  thickLine(g, [[-188, -16], [-188, -40]], INK, 3.4);
  // 月亮徽记 + 小窗
  paint(g, circ(-188, 138, 17), "#ffd23f", OW);
  paint(g, circ(-180, 132, 14), "#c9bdf2", 0);
  paint(g, rr(-238, 118, 22, 30, 10), "#ffe9a8", OW_S);
  paint(g, rr(-140, 118, 22, 30, 10), "#ffe9a8", OW_S);
  thickLine(g, [[-227, 120], [-227, 146]], INK, 2.6);
  thickLine(g, [[-129, 120], [-129, 146]], INK, 2.6);
  // 藤蔓大叶
  thickLine(g, [[-262, baseY], [-252, 280], [-260, 220]], "#2f9e44", 6);
  for (const [lx, ly, a] of [[-254, 292, -0.7], [-248, 252, 0.6], [-258, 214, -0.5]] as Array<[number, number, number]>)
    paint(g, ell(lx, ly, 13, 8, a), "#40c057", OW_S);
  // ---- 大门：拱形门洞 + 双开木门（静止层固定关门） ----
  drawTowerDoor(g, 0);
}

/** 逐帧层：旗帜飘动、两侧火把、宠物爪印圈呼吸。 */
function drawTowerAnimated(g: G, now: number) {
  const wave = Math.sin(now / 300) * 3;
  paint(g, poly([[-188, -40], [-158, -33 + wave], [-188, -25]]), "#ffd23f", OW_S);
  // 两侧火把：粗火焰团
  for (const tx of [-216, -98]) {
    thickLine(g, [[tx, 252], [tx, 228]], "#8a5a2b", 7);
    const fl = 1 + Math.sin(now / 110 + tx) * 0.14;
    paint(g, blob(tx, 214, 15 * fl, tx, now, 0.16, 0.78, 1.25), "#ff922b", OW_S);
    paint(g, blob(tx, 218, 8.5 * fl, tx + 3, now, 0.14, 0.75, 1.2), "#ffd23f", OW_S * 0.7);
  }
  // 宠物爪印圈（主角左侧路面）
  const pulse = 0.82 + Math.sin(now / 620) * 0.18;
  paint(g, ell(-98, 350, 27, 8.5), "#4dabf7", OW_S, 0.3 + pulse * 0.25);
  g.save();
  g.strokeStyle = "#a5d8ff";
  g.lineWidth = 3;
  g.setLineDash([7, 6]);
  g.beginPath();
  g.ellipse(-98, 350, 27, 8.5, 0, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  g.restore();
  paint(g, ell(-98, 351, 5, 3.6), "#e7f5ff", OW_S * 0.6, pulse);
  for (const [tx, ty] of [[-7, -2.4], [-2.4, -4.4], [2.4, -4.4], [7, -2.4]] as Array<[number, number]>)
    paint(g, ell(-98 + tx, 350 + ty, 2.1, 2.7), "#e7f5ff", OW_S * 0.5, pulse);
}

function drawCartoonTowerLive(g: G, s: BattleState, now: number) {
  const baseY = ROAD_Y + 12;
  const flash = s.towerFlash > 0;
  const shakeX = flash ? Math.sin(now / 24) * 2.4 : 0;
  g.save();
  g.translate(shakeX, 0);
  // 接触影
  paint(g, ell(-188, baseY + 4, 104, 13), "#241133", 0, 0.35);
  // 塔身：微收分梯形大块
  const body = poly([[-272, baseY], [-258, 92], [-118, 92], [-104, baseY]]);
  paint(g, body, flash ? "#ff8fa3" : "#c9bdf2", OW + 1);
  // 右侧暗面色阶
  paint(g, poly([[-150, 92], [-118, 92], [-104, baseY], [-138, baseY]]), flash ? "#ff6b8a" : "#a794e0", 0, 0.85);
  // 石砖大块：粗横线 + 错缝竖线（裁在塔身内）
  g.save();
  g.clip(body);
  g.strokeStyle = INK;
  g.lineWidth = OW_S;
  g.lineCap = "round";
  for (let y = 128; y < baseY; y += 36) {
    g.beginPath();
    g.moveTo(-276, y);
    g.lineTo(-100, y);
    g.stroke();
  }
  for (let r = 0; r < 7; r++) {
    const y0 = 92 + r * 36;
    for (let x = -258 + (r % 2) * 34; x < -112; x += 68) {
      g.beginPath();
      g.moveTo(x, y0 + 3);
      g.lineTo(x - 2, y0 + 33);
      g.stroke();
    }
  }
  // 几块砖换色
  paint(g, rr(-248, 164, 62, 32, 8), "#b3a4ea", 0, 0.9);
  paint(g, rr(-180, 236, 62, 32, 8), "#b3a4ea", 0, 0.9);
  paint(g, rr(-252, 272, 62, 32, 8), "#d8cff7", 0, 0.9);
  g.restore();
  paint(g, body, "rgba(0,0,0,0)", OW + 1);
  // 城垛
  for (let i = 0; i < 5; i++) {
    const x = -262 + i * 34;
    paint(g, rr(x, 62, 26, 36, 6), flash ? "#ff8fa3" : "#c9bdf2", OW);
  }
  paint(g, rr(-268, 88, 160, 16, 7), "#8f7bd8", OW);
  // 中央锥顶 + 旗
  paint(g, poly([[-228, 66], [-188, -16], [-148, 66]]), "#ff5d8f", OW);
  paint(g, poly([[-188, -16], [-148, 66], [-172, 66]]), "#e0447c", 0, 0.9);
  thickLine(g, [[-188, -16], [-188, -40]], INK, 3.4);
  const wave = Math.sin(now / 300) * 3;
  paint(g, poly([[-188, -40], [-158, -33 + wave], [-188, -25]]), "#ffd23f", OW_S);
  // 月亮徽记 + 小窗
  paint(g, circ(-188, 138, 17), "#ffd23f", OW);
  paint(g, circ(-180, 132, 14), flash ? "#ff8fa3" : "#c9bdf2", 0);
  paint(g, rr(-238, 118, 22, 30, 10), "#ffe9a8", OW_S);
  paint(g, rr(-140, 118, 22, 30, 10), "#ffe9a8", OW_S);
  thickLine(g, [[-227, 120], [-227, 146]], INK, 2.6);
  thickLine(g, [[-129, 120], [-129, 146]], INK, 2.6);
  // 藤蔓大叶
  thickLine(g, [[-262, baseY], [-252, 280], [-260, 220]], "#2f9e44", 6);
  for (const [lx, ly, a] of [[-254, 292, -0.7], [-248, 252, 0.6], [-258, 214, -0.5]] as Array<[number, number, number]>)
    paint(g, ell(lx, ly, 13, 8, a), "#40c057", OW_S);
  // ---- 大门：拱形门洞 + 双开木门（出场开合） ----
  drawTowerDoor(g, s.doorOverride ?? doorOpenAmount(s.elapsed));
  // 两侧火把：粗火焰团
  for (const tx of [-216, -98]) {
    thickLine(g, [[tx, 252], [tx, 228]], "#8a5a2b", 7);
    const fl = 1 + Math.sin(now / 110 + tx) * 0.14;
    paint(g, blob(tx, 214, 15 * fl, tx, now, 0.16, 0.78, 1.25), "#ff922b", OW_S);
    paint(g, blob(tx, 218, 8.5 * fl, tx + 3, now, 0.14, 0.75, 1.2), "#ffd23f", OW_S * 0.7);
  }
  g.restore();
  // 宠物爪印圈（主角左侧路面）
  const pulse = 0.82 + Math.sin(now / 620) * 0.18;
  paint(g, ell(-98, 350, 27, 8.5), "#4dabf7", OW_S, 0.3 + pulse * 0.25);
  g.save();
  g.strokeStyle = "#a5d8ff";
  g.lineWidth = 3;
  g.setLineDash([7, 6]);
  g.beginPath();
  g.ellipse(-98, 350, 27, 8.5, 0, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  g.restore();
  paint(g, ell(-98, 351, 5, 3.6), "#e7f5ff", OW_S * 0.6, pulse);
  for (const [tx, ty] of [[-7, -2.4], [-2.4, -4.4], [2.4, -4.4], [7, -2.4]] as Array<[number, number]>)
    paint(g, ell(-98 + tx, 350 + ty, 2.1, 2.7), "#e7f5ff", OW_S * 0.5, pulse);
}


// ---------- 出战宠物（2026-12-18 宠物系统） ----------
// The equipped pet stands/hovers on the paw-rune circle beside the
// elf (engine PET_X/PET_Y). Same造型 as the panel portraits
// (cartoonArt PetPortrait), drawn in local -50..50 coords and scaled
// by quality （永恒 biggest). Realm shows as a coloured aura ring +
// orbiting star pips （恶魔 grey .. 魔神 red, one pip per realm step
// above 恶魔）; casting pops the pet with a jelly squash (castT).
const PET_REALM_AURA = ["#adb5bd", "#51cf66", "#4dabf7", "#9775fa", "#ff922b", "#fa5252"];
export interface PetWalkPose {
  phase: number;
  amp: number;
  /** Realm aura strength 0..1 (fades in as the pet reaches its circle). */
  aura: number;
}

export function drawCartoonPet(
  g: G,
  speciesId: number,
  realm: number,
  x: number,
  feetY: number,
  now: number,
  castT: number,
  walk?: PetWalkPose,
) {
  const r = Math.max(0, Math.min(5, Math.floor(realm) || 0));
  const scale = speciesId >= 5 ? 0.78 : speciesId >= 3 ? 0.68 : 0.58;
  const flying = speciesId === 1 || speciesId === 4 || speciesId === 5 || speciesId === 6;
  // 出场跟随（2026-12-22）：地面宠小步蹦跳、飞行宠压低身子扑翼
  // 跟上，身体随步伐倾斜，影子随蹦跳缩放；amp=0 时为原待机。
  const wAmp = walk?.amp ?? 0;
  const wPh = walk?.phase ?? 0;
  const hop = flying ? Math.sin(wPh) * 3.5 * wAmp : -Math.abs(Math.sin(wPh)) * 7.5 * wAmp;
  const bob = (flying
    ? Math.sin(now / 380 + speciesId) * 4 - 16 + 7 * wAmp
    : Math.abs(Math.sin(now / 460 + speciesId)) * -2.5 * (1 - wAmp)) + hop;
  const auraK = walk?.aura ?? 1;
  const castPop = castT > 0 ? 1 + Math.sin((0.7 - castT) / 0.7 * Math.PI) * 0.16 : 1;
  // Realm aura: flat ring on the road + orbiting pips.
  const aura = PET_REALM_AURA[r] ?? "#adb5bd";
  paint(g, ell(x, feetY + 1, 30 * scale + 8, 9 * scale + 2.5), aura, OW_S, 0.32 * auraK);
  g.save();
  g.globalAlpha = auraK;
  g.strokeStyle = aura;
  g.lineWidth = 2.6;
  g.setLineDash([6, 5]);
  g.lineDashOffset = -now / 90;
  g.beginPath();
  g.ellipse(x, feetY + 1, 30 * scale + 8, 9 * scale + 2.5, 0, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  g.restore();
  for (let i = 0; i < r; i++) {
    const a = now / 1400 + (i / Math.max(1, r)) * Math.PI * 2;
    paint(g, star4(x + Math.cos(a) * (34 * scale + 6), feetY - 26 * scale + Math.sin(a) * 12, 5.5, a), aura, OW_S * 0.6, 0.95 * auraK);
  }
  paint(g, ell(x, feetY + 3, (24 + hop * 0.7) * scale, 6 * scale), "#241133", 0, 0.3 + hop * 0.012);

  g.save();
  g.translate(x, feetY + bob);
  g.rotate(Math.sin(wPh) * 0.06 * wAmp + (flying ? 0.14 * wAmp : 0.05 * wAmp));
  g.scale(scale * castPop, scale / Math.sqrt(castPop));
  const flap = Math.sin(now / (130 - 45 * wAmp) + speciesId * 2) * (0.35 + 0.3 * wAmp);
  const eyes = (x1: number, x2: number, y: number, er = 4.6) => {
    paint(g, ell(x1, y, er, er * 1.35), INK, 0);
    paint(g, ell(x2, y, er, er * 1.35), INK, 0);
    paint(g, circ(x1 + 1.6, y - 2.4, 1.7), "#ffffff", 0);
    paint(g, circ(x2 + 1.6, y - 2.4, 1.7), "#ffffff", 0);
  };
  switch (speciesId) {
    case 1: { // 小蝙蝠
      const w = flap * 14;
      paint(g, poly([[-16, -56], [-44, -72 - w], [-36, -52], [-46, -42 - w * 0.5], [-32, -40], [-18, -34]]), "#7048e8", OW);
      paint(g, poly([[16, -56], [44, -72 - w], [36, -52], [46, -42 - w * 0.5], [32, -40], [18, -34]]), "#7048e8", OW);
      paint(g, poly([[-14, -72], [-20, -94], [-2, -80]]), "#9775fa", OW);
      paint(g, poly([[14, -72], [20, -94], [2, -80]]), "#9775fa", OW);
      paint(g, ell(0, -46, 24, 27), "#9775fa", OW);
      paint(g, ell(0, -36, 13, 15), "#d0bfff", 0);
      eyes(-9, 9, -52);
      paint(g, ell(-16, -42, 5.4, 3.6), "#ffa8c5", 0);
      paint(g, ell(16, -42, 5.4, 3.6), "#ffa8c5", 0);
      paint(g, poly([[-8, -40], [8, -40], [5, -40], [3.5, -33], [0, -38.5], [-3.5, -33], [-5, -40]]), "#ffffff", OW_S);
      break;
    }
    case 2: { // 史莱姆（果冻压扁）
      const sq = 1 + Math.sin(now / 300) * 0.07;
      g.scale(sq, 1 / sq);
      paint(g, circ(0, -78, 8), "#b2f2bb", OW);
      paint(g, circ(-3, -81, 2.6), "#ffffff", 0);
      const dome = new Path2D();
      dome.moveTo(-36, -8);
      dome.quadraticCurveTo(-40, -58, 0, -66);
      dome.quadraticCurveTo(40, -58, 36, -8);
      dome.quadraticCurveTo(18, -16, 0, -8);
      dome.quadraticCurveTo(-18, -16, -36, -8);
      dome.closePath();
      paint(g, dome, "#51cf66", OW);
      paint(g, ell(-16, -46, 10, 15, -0.3), "#b2f2bb", 0, 0.85);
      eyes(-11, 11, -34, 5);
      paint(g, ell(-22, -24, 6, 4), "#ffa8a8", 0);
      paint(g, ell(22, -24, 6, 4), "#ffa8a8", 0);
      thickLine(g, [[-7, -24], [0, -19], [7, -24]], INK, 3.4);
      break;
    }
    case 3: { // 独角兽
      paint(g, poly([[-22, -66], [-38, -40], [-30, -4], [-20, -20], [-16, -8], [-14, -58]]), "#f783ac", OW);
      paint(g, poly([[22, -66], [38, -40], [30, -4], [20, -20], [16, -8], [14, -58]]), "#f783ac", OW);
      paint(g, poly([[0, -98], [8, -66], [-8, -66]]), "#ffd23f", OW);
      thickLine(g, [[-5, -84], [5, -87]], INK, 3);
      thickLine(g, [[-6, -75], [6, -78]], INK, 3);
      paint(g, ell(0, -42, 26, 30), "#fff5f7", OW);
      paint(g, poly([[-22, -58], [-14, -78], [0, -74], [14, -78], [22, -58], [10, -66], [0, -60], [-10, -66]]), "#ffa8c5", OW);
      eyes(-10, 10, -46);
      paint(g, ell(0, -24, 13, 9), "#ffd6e0", OW_S);
      paint(g, circ(-5, -24, 2.2), INK, 0);
      paint(g, circ(5, -24, 2.2), INK, 0);
      paint(g, ell(-19, -34, 5.4, 3.6), "#ffa8c5", 0);
      paint(g, ell(19, -34, 5.4, 3.6), "#ffa8c5", 0);
      break;
    }
    case 4: { // 精灵龙
      const w = flap * 12;
      paint(g, poly([[-20, -54], [-44, -68 - w], [-36, -48], [-44, -38], [-28, -36]]), "#99f6e4", OW);
      paint(g, poly([[20, -54], [44, -68 - w], [36, -48], [44, -38], [28, -36]]), "#99f6e4", OW);
      paint(g, poly([[-14, -74], [-20, -92], [-4, -82]]), "#ffd23f", OW);
      paint(g, poly([[14, -74], [20, -92], [4, -82]]), "#ffd23f", OW);
      paint(g, ell(0, -44, 25, 28), "#63e6be", OW);
      paint(g, ell(0, -32, 13, 15), "#e6fcf5", OW_S);
      thickLine(g, [[-10, -38], [10, -38]], "#96f2d7", 3.2);
      thickLine(g, [[-9, -30], [9, -30]], "#96f2d7", 3.2);
      paint(g, poly([[-12, -68], [0, -78], [12, -68], [5, -71], [0, -66], [-5, -71]]), "#12b886", OW_S);
      eyes(-9, 9, -52);
      paint(g, ell(0, -42, 7, 4.6), "#e6fcf5", 0);
      paint(g, circ(-3, -42, 1.8), INK, 0);
      paint(g, circ(3, -42, 1.8), INK, 0);
      paint(g, ell(-17, -42, 5, 3.4), "#ffa8a8", 0);
      paint(g, ell(17, -42, 5, 3.4), "#ffa8a8", 0);
      break;
    }
    case 5: { // 古龙（黑曜石 + 熔裂）
      paint(g, poly([[-16, -72], [-38, -94], [-8, -84]]), "#e9ecef", OW);
      paint(g, poly([[16, -72], [38, -94], [8, -84]]), "#e9ecef", OW);
      const head = new Path2D();
      head.moveTo(-24, -58);
      head.quadraticCurveTo(-24, -84, 0, -86);
      head.quadraticCurveTo(24, -84, 24, -58);
      head.lineTo(28, -28);
      head.quadraticCurveTo(14, -12, 0, -12);
      head.quadraticCurveTo(-14, -12, -28, -28);
      head.closePath();
      paint(g, head, "#343a40", OW);
      thickLine(g, [[-16, -68], [-8, -56], [-14, -46]], "#ff922b", 3.6);
      thickLine(g, [[14, -70], [8, -58], [16, -48]], "#ff922b", 3.6);
      thickLine(g, [[-20, -54], [-4, -58]], INK, 5.4);
      thickLine(g, [[20, -54], [4, -58]], INK, 5.4);
      paint(g, ell(-11, -48, 5, 6.4), "#fa5252", OW_S);
      paint(g, ell(11, -48, 5, 6.4), "#fa5252", OW_S);
      paint(g, circ(-11, -48, 2), "#ffe066", 0);
      paint(g, circ(11, -48, 2), "#ffe066", 0);
      paint(g, poly([[-16, -28], [16, -28], [12, -28], [10, -20], [5, -26], [0, -19], [-5, -26], [-10, -20], [-12, -28]]), "#f1f3f5", OW_S);
      paint(g, circ(-7, -34, 2.4), "#ff922b", 0);
      paint(g, circ(7, -34, 2.4), "#ff922b", 0);
      break;
    }
    case 6: { // 凤凰
      const w = flap * 10;
      paint(g, poly([[-20, -40], [-42, -30 - w], [-36, -8], [-24, -18], [-16, -6], [-14, -34]]), "#e8590c", OW);
      paint(g, poly([[20, -40], [42, -30 - w], [36, -8], [24, -18], [16, -6], [14, -34]]), "#e8590c", OW);
      paint(g, poly([[0, -96], [8, -80], [2, -70], [16, -84], [14, -66], [24, -72], [18, -56], [-18, -56], [-24, -72], [-14, -66], [-16, -84], [-2, -70], [-8, -80]]), "#ff922b", OW);
      paint(g, ell(0, -40, 24, 26), "#fa5252", OW);
      paint(g, ell(0, -30, 12, 14), "#ffd43b", 0);
      paint(g, poly([[-22, -46], [-38, -38 - w * 0.6], [-30, -22], [-18, -30]]), "#e03131", OW);
      paint(g, poly([[22, -46], [38, -38 - w * 0.6], [30, -22], [18, -30]]), "#e03131", OW);
      eyes(-9, 9, -48);
      paint(g, poly([[-7, -40], [7, -40], [0, -30]]), "#ffd23f", OW_S);
      paint(g, ell(-17, -38, 5, 3.4), "#ffa94d", 0);
      paint(g, ell(17, -38, 5, 3.4), "#ffa94d", 0);
      break;
    }
    case 7: { // 麒麟
      paint(g, poly([[-16, -72], [-30, -88], [-38, -82], [-26, -76], [-28, -64], [-18, -60]]), "#ffd43b", OW);
      paint(g, poly([[16, -72], [30, -88], [38, -82], [26, -76], [28, -64], [18, -60]]), "#ffd43b", OW);
      paint(g, poly([[-26, -50], [-38, -34], [-28, -10], [-20, -26], [-16, -12], [-14, -48]]), "#2f9e44", OW);
      paint(g, poly([[26, -50], [38, -34], [28, -10], [20, -26], [16, -12], [14, -48]]), "#2f9e44", OW);
      paint(g, ell(0, -44, 26, 29), "#ffe066", OW);
      paint(g, poly([[-20, -60], [-12, -78], [0, -72], [12, -78], [20, -60], [10, -67], [0, -61], [-10, -67]]), "#40c057", OW);
      paint(g, circ(0, -72, 6), "#fa5252", OW_S);
      eyes(-10, 10, -48);
      paint(g, ell(0, -28, 13, 10), "#fff3bf", OW_S);
      paint(g, circ(-5, -30, 2.2), INK, 0);
      paint(g, circ(5, -30, 2.2), INK, 0);
      thickLine(g, [[-12, -20], [-14, -8]], "#f1f3f5", 4);
      thickLine(g, [[0, -18], [0, -6]], "#f1f3f5", 4);
      thickLine(g, [[12, -20], [14, -8]], "#f1f3f5", 4);
      paint(g, ell(-19, -36, 5, 3.4), "#ffa94d", 0);
      paint(g, ell(19, -36, 5, 3.4), "#ffa94d", 0);
      break;
    }
    default:
      paint(g, circ(0, -44, 26), "#9775fa", OW);
  }
  g.restore();
}

// ---------- 主角 ----------

/**
 * 卡通精灵法师：大头小身、粗描边、金色大波浪发、尖耳朵、青绿斗篷、
 * 白裙、法杖大蓝宝珠（宝珠落在 elfPos = 脚位 +30,-95，弹道从杖尖
 * 发出不变）。平 A/放卡时只有持杖手臂与法杖挥动，身体站定。
 * origin 为脚底中心，h 为身高。
 *
 * walk（出场迈步，2026-12-22）：phase 为步伐相位、amp 0..1 为步幅
 * 包络、settle 为到位停步的下沉脉冲。双腿交替迈步（前摆抬脚、
 * 落地蹬直、膝盖前顶）、身体随步伐上下起伏并微微前倾、裙摆与
 * 斗篷向后拖摆、垂发滞后摆动、左臂与对侧腿反相摆、持杖手随
 * 身体起伏且法杖随步伐倾斜点地、脚下影子随起伏缩放——是真迈步，
 * 不是整图平移。amp=0 时与原待机姿态逐像素一致。
 */
export interface ElfWalkPose {
  phase: number;
  amp: number;
  settle: number;
}

export function drawCartoonElf(
  g: G, x: number, feetY: number, h: number, attackT: number, now: number,
  walk?: ElfWalkPose,
) {
  const u = h / 124;
  const amp = walk?.amp ?? 0;
  const ph = walk?.phase ?? 0;
  const settle = walk?.settle ?? 0;
  // 步伐派生量：左右脚反相，前摆时抬脚（cos>0 的半周期），
  // 身体在双脚交替的 passing 位最高、步幅最大时最低。
  const stepL = Math.sin(ph);
  const stepR = Math.sin(ph + Math.PI);
  const liftL = Math.max(0, Math.cos(ph)) * 8.5 * amp;
  const liftR = Math.max(0, Math.cos(ph + Math.PI)) * 8.5 * amp;
  const bob = -2.7 * amp * (1 - Math.abs(Math.sin(ph))) + settle * 2.4;
  const leanX = 3.6 * amp - settle * 1.2; // 行进前倾，到位收回
  const breathe = Math.sin(now / 640) * 1.1 * u * (1 - amp) + bob;
  let mix = 0;
  if (attackT < 0.3)
    mix = attackT < 0.09 ? smooth(attackT / 0.09) : attackT < 0.18 ? 1 : 1 - smooth((attackT - 0.18) / 0.12);
  g.save();
  g.translate(x, feetY);
  g.scale(u, u);
  // 脚下影子跟随身体：起伏高时影子收小变淡，落步时摊开
  paint(g, ell(6 + leanX * 0.4, 3, 30 + bob * 1.1, 7), "#241133", 0, 0.32 + bob * 0.012);
  // 斗篷（身后大色块：待机随呼吸微摆，行进时向后拖摆）
  const sway = Math.sin(now / 900) * 3 * (1 - amp) - 9 * amp + Math.sin(ph - 0.7) * 3.2 * amp;
  paint(
    g,
    poly([[-6 + leanX, -84 + breathe], [-34 + sway, -30], [-30 + sway, -2], [-8, -6], [2 + leanX * 0.5, -40]]),
    "#0ca678",
    OW,
  );
  paint(g, poly([[-6 + leanX, -84 + breathe], [-20 + sway * 0.6, -34], [-8, -6], [2 + leanX * 0.5, -40]]), "#12b886", 0, 0.9);
  // 腿与鞋：髋—膝—脚三点，前摆抬脚、膝盖前顶，落地蹬直
  const leg = (hipX: number, footBaseX: number, step: number, lift: number) => {
    const footX = footBaseX + step * 12.5 * amp;
    const footY = -3 - lift;
    const kneeX = (hipX + footX) / 2 + 3.5 * amp + lift * 0.35;
    const kneeY = -19 - lift * 0.45 + bob * 0.3;
    thickLine(g, [[hipX + leanX * 0.4, -34 + bob * 0.5], [kneeX, kneeY], [footX, footY - 2]], "#ffd8a8", 8);
    // 鞋尖朝行进方向，抬脚时鞋跟先离地（鞋身微倾）
    paint(g, ell(footX + 2, footY, 9, 5, -lift * 0.022), "#845ef7", OW_S);
  };
  leg(-4, -5, stepL, liftL);
  leg(8, 11, stepR, liftR);
  // 裙子大色块：裙摆向后拖、随步伐左右摆，摆幅滞后于腿
  const hemSway = -4.5 * amp + Math.sin(ph - 0.5) * 3.4 * amp;
  const hemLift = Math.abs(Math.sin(ph)) * 1.6 * amp;
  paint(
    g,
    poly([
      [-13 + leanX, -78 + breathe], [15 + leanX, -78 + breathe],
      [24 + hemSway, -30 - hemLift], [10 + hemSway, -24 - hemLift * 0.6],
      [0 + hemSway, -31], [-12 + hemSway, -24], [-22 + hemSway, -30 - hemLift * 0.5],
    ]),
    "#f1f3f5",
    OW,
  );
  paint(
    g,
    poly([[2 + leanX, -78 + breathe], [15 + leanX, -78 + breathe], [24 + hemSway, -30 - hemLift], [10 + hemSway, -24 - hemLift * 0.6], [2 + hemSway, -30]]),
    "#dee2e6",
    0,
    0.9,
  );
  // 腰带 + 月亮扣
  paint(g, rr(-14 + leanX, -82 + breathe, 30, 10, 5), "#4dabf7", OW_S);
  paint(g, circ(1 + leanX, -77 + breathe, 6), "#ffd23f", OW_S);
  paint(g, circ(4 + leanX, -79 + breathe, 5), "#4dabf7", 0);
  // 左臂：待机垂下，行进时与左腿反相摆动
  const armSwingX = stepR * 7.5 * amp;
  const armLift = Math.max(0, Math.cos(ph + Math.PI)) * 3 * amp;
  thickLine(g, [[-11 + leanX, -76 + breathe], [-20 + armSwingX, -52 - armLift]], "#ffd8a8", 8);
  paint(g, circ(-20 + armSwingX, -50 - armLift, 5.5), "#ffd8a8", OW_S);
  // 持杖右臂 + 法杖：mix 驱动挥杖，宝珠静止位 (30,-95)；
  // 行进时手随身体起伏、法杖随步伐倾斜，杖尾交替点地
  const swing = mix * 0.55;
  const handX = 16 + leanX + mix * 7;
  const handY = -70 + breathe - mix * 12;
  thickLine(g, [[12 + leanX, -76 + breathe], [handX, handY]], "#ffd8a8", 8);
  g.save();
  g.translate(handX, handY);
  g.rotate(-swing * 0.7 + Math.sin(now / 800) * 0.02 * (1 - amp) + Math.sin(ph) * 0.075 * amp - settle * 0.05);
  // 杖身：从手下探到地面、向上到宝珠
  thickLine(g, [[-3, 58], [14, -25]], "#8a5a2b", 6.5);
  paint(g, circ(14, -25, 5), "#ffd23f", OW_S);
  // 宝珠：大蓝球 + 高光 + 星芒（施法时胀大）
  const orbR = 13 + mix * 4 + Math.sin(now / 300) * 0.8;
  paint(g, star4(14, -38, orbR * 1.55, now / 900), "#a5d8ff", OW_S, 0.55 + mix * 0.4);
  paint(g, circ(14, -38, orbR), "#4dabf7", OW);
  paint(g, circ(9, -43, orbR * 0.38), "#d0ebff", OW_S * 0.6);
  paint(g, circ(18, -32, orbR * 0.2), "#1971c2", 0, 0.85);
  g.restore();
  paint(g, circ(handX, handY, 5.5), "#ffd8a8", OW_S);
  // 头：大脸 + 尖耳 + 金发大团（行进时随身体前倾、垂发滞后摆）
  const headX = leanX * 1.15;
  const headY = -102 + breathe;
  const hairSway = -3.2 * amp + Math.sin(ph - 0.9) * 2.6 * amp;
  paint(g, poly([[-16 + headX, headY - 4], [-34 + headX + hairSway * 0.5, headY - 14], [-18 + headX, headY + 8]]), "#ffd8a8", OW_S);
  paint(g, poly([[16 + headX, headY - 4], [32 + headX, headY - 16], [18 + headX, headY + 8]]), "#ffd8a8", OW_S);
  paint(g, circ(headX, headY, 21), "#ffe3c2", OW);
  // 头发：头顶大团 + 两侧垂发
  paint(g, blob(headX, headY - 13, 21, 3.3, now, 0.06, 1.08, 0.78), "#ffd23f", OW);
  paint(g, blob(-17 + headX + hairSway, headY + 8, 11, 5.1, now, 0.08, 0.72, 1.5), "#fab005", OW_S);
  paint(g, blob(17 + headX + hairSway * 0.7, headY + 6, 10, 7.7, now, 0.08, 0.7, 1.4), "#fab005", OW_S);
  paint(g, blob(-6 + headX, headY - 17, 12, 9.2, now, 0.05, 1.1, 0.62), "#ffe066", 0, 0.95);
  // 月亮额饰
  paint(g, circ(headX, headY - 14, 6), "#e7f5ff", OW_S);
  paint(g, circ(2.6 + headX, headY - 15.5, 5), "#ffd23f", 0);
  // 脸：大眼睛（朝右看怪）、腮红、小嘴
  for (const ex of [3, 14]) {
    paint(g, ell(ex + headX, headY + 2, 3.6, 5), "#241133", 0);
    paint(g, circ(ex + 1.2 + headX, headY, 1.5), "#ffffff", 0);
  }
  paint(g, ell(16 + headX, headY + 9, 5, 3.2), "#ffa8a8", 0, 0.9);
  g.save();
  g.strokeStyle = INK;
  g.lineWidth = 2.6;
  g.lineCap = "round";
  g.beginPath();
  g.arc(10 + headX, headY + 9, 4.5, Math.PI * 0.1, Math.PI * 0.75);
  g.stroke();
  g.restore();
  g.restore();
}

// ---------- 怪物 ----------

export interface CartoonMonsterOpts {
  walkPhase: number;
  attackPulse: number; // 0..1 攻击脉冲
  frozen: boolean;
  hitFlash: boolean;
  fly: boolean;
  now: number;
}

/**
 * 卡通怪物：origin 为怪物锚点 (m.x, m.y)，地面怪脚落在 +r+12、
 * 飞行怪以锚点为中心，与旧精灵占位一致（血条位置不动）。
 * 全部朝左（向高塔进攻），大头小身、粗描边、大色块，步伐/扇翅/
 * 攻击动作由 walkPhase 与 attackPulse 驱动。
 */
export function drawCartoonMonster(
  g: G, type: string, r: number, opts: CartoonMonsterOpts,
) {
  const H = r * 3.4;
  const u = H / 100;
  const feet = opts.fly ? H / 2 : r + 12;
  const ph = opts.walkPhase;
  const step = opts.frozen ? 0 : Math.sin(ph);
  const step2 = opts.frozen ? 0 : Math.sin(ph + Math.PI);
  const bob = opts.fly
    ? Math.sin(opts.now / 340 + ph) * 3
    : -Math.abs(Math.sin(ph)) * 2.4;
  const atk = opts.attackPulse;
  g.save();
  // 世界 Boss 站桩：攻击时本体一寸不移（只有法球/手臂动作），
  // 也不套行走起伏——王座锚定感来自静止。
  if (type === "worldboss") g.translate(0, 0);
  else g.translate(atk * -7 * u, (bob + atk * -2) * u);
  g.scale(u, u);
  // 脚底原点：y=0 为脚线，向上为负
  g.translate(0, feet / u);
  const flash = opts.hitFlash;
  const C = (c: string) => (flash ? "#ffffff" : c);

  const skull = (cx: number, cy: number, rad: number, eye: string, jawOpen = 0) => {
    paint(g, circ(cx, cy, rad), C("#f1f3f5"), OW_S);
    paint(g, rr(cx - rad * 0.55, cy + rad * 0.55 + jawOpen, rad * 1.1, rad * 0.5, rad * 0.22), C("#e9ecef"), OW_S);
    for (const s of [-1, 1]) {
      paint(g, ell(cx + s * rad * 0.38, cy + rad * 0.05, rad * 0.26, rad * 0.32), "#241133", 0);
      paint(g, circ(cx + s * rad * 0.38, cy + rad * 0.05, rad * 0.13), eye, 0);
    }
    paint(g, poly([[cx, cy + rad * 0.32], [cx - rad * 0.14, cy + rad * 0.55], [cx + rad * 0.14, cy + rad * 0.55]]), "#241133", 0);
    g.save();
    g.strokeStyle = INK;
    g.lineWidth = 2.2;
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(cx + i * rad * 0.3, cy + rad * (0.62 + jawOpen / rad));
      g.lineTo(cx + i * rad * 0.3, cy + rad * (0.95 + jawOpen / rad));
      g.stroke();
    }
    g.restore();
  };
  const legs = (color: string, spread = 9, len = 26, shoe = "#343a40") => {
    thickLine(g, [[-3, -len], [-3 + step * spread, -2]], color, 8);
    thickLine(g, [[5, -len], [5 + step2 * spread, -2]], color, 8);
    paint(g, ell(-5 + step * spread, -2, 8, 4.4), C(shoe), OW_S * 0.8);
    paint(g, ell(3 + step2 * spread, -2, 8, 4.4), C(shoe), OW_S * 0.8);
  };
  const robe = (color: string, dark: string, topY = -72, hemY = -4, wTop = 15, wHem = 26) => {
    const sway = step * 3;
    paint(
      g,
      poly([[-wTop, topY], [wTop, topY], [wHem + sway, hemY], [wHem * 0.4, hemY - 6], [0, hemY], [-wHem * 0.45, hemY - 6], [-wHem + sway, hemY]]),
      C(color),
      OW,
    );
    paint(g, poly([[2, topY], [wTop, topY], [wHem + sway, hemY], [wHem * 0.4, hemY - 6], [2, hemY - 2]]), C(dark), 0, 0.85);
  };
  const armL = (color: string, swingAmt = 8, len = 26) => {
    thickLine(g, [[-12, -66], [-20 + step2 * swingAmt - atk * 12, -66 + len]], color, 8);
    paint(g, circ(-20 + step2 * swingAmt - atk * 12, -64 + len, 5.5), C(color), OW_S * 0.8);
  };
  const armR = (color: string, swingAmt = 8, len = 26) => {
    thickLine(g, [[12, -66], [20 + step * swingAmt, -66 + len]], color, 8);
    paint(g, circ(20 + step * swingAmt, -64 + len, 5.5), C(color), OW_S * 0.8);
  };

  switch (type) {
    case "bat": {
      const flap = opts.frozen ? 0.2 : Math.sin(opts.now / 85 + ph * 2.2);
      const wy = -58 + flap * -16;
      for (const s of [-1, 1]) {
        paint(
          g,
          poly([[s * 8, -62], [s * 44, wy - 14], [s * 38, wy + 8], [s * 26, wy + 2], [s * 20, wy + 16], [s * 8, -44]]),
          C("#7048e8"),
          OW_S,
        );
        paint(g, poly([[s * 10, -58], [s * 34, wy - 6], [s * 24, wy + 6], [s * 10, -46]]), C("#9775fa"), 0, 0.9);
      }
      paint(g, blob(0, -56, 19, 2.2, opts.now, 0.05, 1, 1.08), C("#5f3dc4"), OW);
      paint(g, ell(0, -46, 11, 12), C("#b197fc"), OW_S);
      paint(g, poly([[-13, -70], [-17, -88], [-4, -76]]), C("#5f3dc4"), OW_S);
      paint(g, poly([[13, -70], [17, -88], [4, -76]]), C("#5f3dc4"), OW_S);
      paint(g, poly([[-12, -73], [-14, -83], [-6, -75]]), C("#ffa8a8"), 0);
      paint(g, poly([[12, -73], [14, -83], [6, -75]]), C("#ffa8a8"), 0);
      for (const s of [-1, 1]) {
        paint(g, ell(s * 7 - 2, -60, 4.6, 6), "#ffffff", OW_S * 0.7);
        paint(g, circ(s * 7 - 3.4, -60, 2.6), "#e03131", 0);
      }
      paint(g, poly([[-7, -48], [-4, -48], [-5.5, -41]]), "#ffffff", OW_S * 0.6);
      paint(g, poly([[2, -48], [5, -48], [3.5, -41]]), "#ffffff", OW_S * 0.6);
      // 尖刺项圈
      paint(g, rr(-13, -40, 26, 7, 3.5), C("#343a40"), OW_S * 0.8);
      for (let i = -1; i <= 1; i++)
        paint(g, poly([[i * 9 - 3.4, -33], [i * 9 + 3.4, -33], [i * 9, -26]]), C("#ced4da"), OW_S * 0.6);
      break;
    }
    case "spider": {
      const scuttle = opts.frozen ? 0 : Math.sin(ph * 1.7);
      for (let i = 0; i < 4; i++) {
        const lift = Math.abs(Math.sin(ph * 1.7 + i * 1.6)) * 6;
        thickLine(g, [[-8 + i * 6, -30], [-30 - i * 3, -34 - lift], [-38 - i * 4, -3]], C("#343a40"), 6);
        thickLine(g, [[8 - i * 2, -30], [30 + i * 4, -36 - (6 - lift)], [40 + i * 4, -3]], C("#343a40"), 6);
      }
      paint(g, blob(8, -34, 24, 4.4, opts.now, 0.04, 1.12, 0.92), C("#495057"), OW);
      // 背甲骷髅纹
      paint(g, circ(10, -42, 10), C("#f1f3f5"), OW_S * 0.8);
      paint(g, circ(6, -44, 2.8), "#241133", 0);
      paint(g, circ(14, -44, 2.8), "#241133", 0);
      paint(g, rr(4, -36, 12, 5, 2), C("#e9ecef"), OW_S * 0.6);
      paint(g, circ(-18, -30, 14), C("#343a40"), OW);
      for (const [ex, ey, er] of [[-24, -34, 3.4], [-16, -36, 2.6], [-22, -27, 2.4], [-14, -28, 2]] as Array<[number, number, number]>) {
        paint(g, circ(ex, ey, er), "#4dabf7", OW_S * 0.5);
        paint(g, circ(ex - 0.8, ey - 0.8, er * 0.4), "#ffffff", 0);
      }
      paint(g, poly([[-28, -20], [-24, -20], [-27, -11]]), "#ffffff", OW_S * 0.6);
      paint(g, poly([[-18, -19], [-14, -19], [-17, -10]]), "#ffffff", OW_S * 0.6);
      void scuttle;
      break;
    }
    case "thrower": {
      // 背骨头布袋
      paint(g, blob(20, -52, 17, 6.1, opts.now, 0.07, 0.9, 1.1), C("#a98467"), OW_S);
      thickLine(g, [[16, -66], [10, -82]], "#f1f3f5", 6);
      paint(g, circ(9, -84, 5), C("#f1f3f5"), OW_S * 0.7);
      thickLine(g, [[24, -68], [30, -84]], "#f1f3f5", 6);
      paint(g, circ(31, -86, 5), C("#f1f3f5"), OW_S * 0.7);
      legs("#dee2e6", 8, 24, "#6c757d");
      paint(g, poly([[-14, -68], [14, -68], [19, -26], [6, -21], [-4, -27], [-16, -22]]), C("#94a187"), OW);
      armR("#f1f3f5", 7, 24);
      // 投掷臂：攻击脉冲时前挥
      const throwA = atk;
      const hx = -20 - throwA * 16;
      const hy = -52 - throwA * 22 + (1 - throwA) * step2 * 4;
      thickLine(g, [[-12, -64], [hx, hy]], "#f1f3f5", 8);
      paint(g, circ(hx, hy, 5.5), C("#f1f3f5"), OW_S * 0.8);
      if (throwA < 0.55) {
        thickLine(g, [[hx - 4, hy - 6], [hx + 6, hy + 4]], "#ffffff", 6);
        paint(g, circ(hx - 6, hy - 8, 4.6), C("#ffffff"), OW_S * 0.6);
        paint(g, circ(hx + 8, hy + 6, 4.6), C("#ffffff"), OW_S * 0.6);
      }
      skull(-2, -84, 17, "#69db7c", atk * 3);
      // 破铁盔
      paint(g, poly([[-20, -92], [-16, -108], [2, -112], [15, -104], [16, -92], [6, -97], [-2, -91], [-11, -98]]), C("#868e96"), OW_S);
      paint(g, rr(-21, -94, 38, 6, 3), C("#6c757d"), OW_S * 0.8);
      break;
    }
    case "skeleton": {
      legs("#e9ecef", 9, 27, "#8a5a2b");
      // 青铜胸甲
      paint(g, poly([[-16, -74], [16, -74], [13, -34], [-13, -34]]), C("#d9a441"), OW);
      paint(g, poly([[2, -74], [16, -74], [13, -34], [2, -34]]), C("#b0793c"), 0, 0.9);
      paint(g, circ(0, -56, 7), C("#4dabf7"), OW_S);
      paint(g, circ(-2, -59, 2.6), "#d0ebff", 0);
      // 肩甲
      paint(g, circ(-17, -72, 10), C("#d9a441"), OW_S);
      paint(g, circ(17, -72, 10), C("#d9a441"), OW_S);
      // 圆盾（左手）
      paint(g, circ(-27, -48 + step2 * 3, 17), C("#b0793c"), OW);
      paint(g, circ(-27, -48 + step2 * 3, 11), C("#d9a441"), OW_S);
      paint(g, circ(-27, -48 + step2 * 3, 5), C("#4dabf7"), OW_S * 0.8);
      // 弯刀（右手，攻击时劈下）
      const swordA = -0.5 + atk * 1.5;
      g.save();
      g.translate(22 + step * 4, -52);
      g.rotate(swordA);
      thickLine(g, [[0, 0], [4, -12]], "#8a5a2b", 6);
      paint(g, poly([[2, -12], [16, -34], [8, -38], [-3, -16]]), C("#e9ecef"), OW_S);
      g.restore();
      armR("#f1f3f5", 6, 20);
      skull(0, -90, 16, "#4dabf7", atk * 3);
      // 角盔
      paint(g, poly([[-16, -98], [-13, -112], [13, -112], [16, -98], [0, -104]]), C("#d9a441"), OW_S);
      paint(g, poly([[-15, -104], [-26, -116], [-12, -112]]), C("#f1f3f5"), OW_S * 0.8);
      paint(g, poly([[15, -104], [26, -116], [12, -112]]), C("#f1f3f5"), OW_S * 0.8);
      break;
    }
    case "zombie": {
      const swayZ = step * 4;
      // 背墓碑
      g.save();
      g.translate(16, -58);
      g.rotate(0.1 + swayZ * 0.01);
      paint(g, rr(-19, -52, 38, 62, 16), C("#adb5bd"), OW);
      thickLine(g, [[0, -40], [0, -16]], "#6c757d", 6);
      thickLine(g, [[-9, -32], [9, -32]], "#6c757d", 6);
      paint(g, circ(-11, -44, 4), C("#69db7c"), OW_S * 0.6);
      g.restore();
      legs("#5c7c4c", 7, 24, "#343a40");
      paint(g, poly([[-17, -72], [15, -72], [19, -28], [6, -22], [-6, -29], [-18, -23]]), C("#7a5c3e"), OW);
      paint(g, rr(-17, -72, 32, 12, 5), C("#5f4630"), OW_S * 0.8);
      // 双臂前伸抓
      thickLine(g, [[-13, -64], [-32, -56 + step * 5 - atk * 8]], "#8fbf6f", 9);
      paint(g, circ(-33, -56 + step * 5 - atk * 8, 6.5), C("#8fbf6f"), OW_S * 0.8);
      thickLine(g, [[12, -64], [-24, -44 + step2 * 5 - atk * 8]], "#7fb35e", 9);
      paint(g, circ(-25, -44 + step2 * 5 - atk * 8, 6.5), C("#7fb35e"), OW_S * 0.8);
      // 头：绿脸黑发
      paint(g, circ(-4 + swayZ * 0.4, -88, 17), C("#8fbf6f"), OW);
      paint(g, blob(-3 + swayZ * 0.4, -100, 16, 8.8, opts.now, 0.1, 1.05, 0.66), C("#212529"), OW_S);
      for (const s of [-1, 1]) {
        paint(g, ell(-4 + s * 7, -88, 4, 5.4), "#ffffff", OW_S * 0.6);
        paint(g, circ(-6 + s * 7, -88, 2.2), "#212529", 0);
      }
      paint(g, ell(-9, -76, 6, 4 + atk * 3), "#5c3a21", OW_S * 0.8);
      paint(g, poly([[-13, -79], [-10, -79], [-11.5, -73]]), "#ffffff", OW_S * 0.5);
      break;
    }
    case "archer": {
      robe("#343a40", "#212529", -70, -4, 15, 24);
      paint(g, rr(-15, -52, 30, 8, 4), C("#8a5a2b"), OW_S * 0.8);
      paint(g, circ(11, -34, 6), C("#f1f3f5"), OW_S * 0.7); // 腰间小骷髅
      paint(g, circ(9, -35, 1.8), "#241133", 0);
      paint(g, circ(13, -35, 1.8), "#241133", 0);
      // 弓（左手前举，攻击时拉满）
      const bowX = -30 - atk * 4;
      g.save();
      g.strokeStyle = INK;
      g.lineWidth = 7;
      g.lineCap = "round";
      g.beginPath();
      g.arc(bowX + 16, -58, 30, Math.PI * 0.62, Math.PI * 1.38);
      g.stroke();
      g.strokeStyle = C("#a98467");
      g.lineWidth = 4;
      g.beginPath();
      g.arc(bowX + 16, -58, 30, Math.PI * 0.62, Math.PI * 1.38);
      g.stroke();
      const topX = bowX + 16 + Math.cos(Math.PI * 0.62) * 30;
      const topY = -58 + Math.sin(Math.PI * 0.62) * 30;
      const botY = -58 + Math.sin(Math.PI * 1.38) * 30;
      const pull = atk * 14;
      thickLine(g, [[topX, topY], [topX + 6 + pull, -58], [topX, botY]], "#e9ecef", 2.2);
      if (atk > 0.08 && atk < 0.92)
        thickLine(g, [[topX + 4 + pull, -58], [bowX - 12, -58]], "#ffd8a8", 3.4);
      g.restore();
      thickLine(g, [[-11, -64], [bowX + 4, -58]], "#f1f3f5", 8);
      thickLine(g, [[11, -64], [2 + atk * 12, -56]], "#f1f3f5", 8);
      skull(0, -86, 15, "#e03131");
      // 兜帽
      paint(g, poly([[-17, -78], [-19, -102], [0, -112], [18, -100], [16, -76], [9, -88], [-9, -88]]), C("#343a40"), OW_S);
      break;
    }
    case "cultist": {
      robe("#7048e8", "#5f3dc4", -72, -4, 16, 27);
      // 银符文前襟
      thickLine(g, [[0, -70], [0, -18]], "#e7f5ff", 4);
      for (let i = 0; i < 3; i++) paint(g, star4(0, -58 + i * 16, 5, i), "#ffd23f", OW_S * 0.5);
      // 双手捧紫色漩涡球
      const orbY = -56 - atk * 8;
      thickLine(g, [[-13, -64], [-16, orbY + 6]], "#5f3dc4", 9);
      thickLine(g, [[13, -64], [14, orbY + 6]], "#5f3dc4", 9);
      paint(g, circ(-1, orbY, 13 + atk * 4), C("#9775fa"), OW_S);
      g.save();
      g.strokeStyle = "#e5dbff";
      g.lineWidth = 3.4;
      g.lineCap = "round";
      for (let i = 0; i < 2; i++) {
        g.beginPath();
        g.arc(-1, orbY, 8 - i * 3.4, opts.now / 260 + i * 2.4, opts.now / 260 + i * 2.4 + Math.PI * 1.3);
        g.stroke();
      }
      g.restore();
      // 蒙面兜帽：阴影脸 + 发光眼
      paint(g, blob(0, -88, 19, 3.9, opts.now, 0.05, 0.95, 1.12), C("#5f3dc4"), OW);
      paint(g, ell(-1, -86, 12.5, 14), "#241133", OW_S * 0.8);
      for (const s of [-1, 1]) paint(g, ell(-2 + s * 6, -88, 3, 4.4), "#da77f2", 0);
      paint(g, poly([[0, -112], [10, -96], [-10, -96]]), C("#7048e8"), OW_S);
      break;
    }
    case "gargoyle": {
      // 翼
      const flap = opts.frozen ? 0 : Math.sin(opts.now / 420 + ph) * 7;
      for (const s of [-1, 1]) {
        paint(
          g,
          poly([[s * 12, -74], [s * 52, -104 - flap], [s * 46, -72], [s * 34, -82], [s * 28, -58], [s * 12, -52]]),
          C("#343a40"),
          OW_S,
        );
      }
      legs("#495057", 8, 26, "#212529");
      paint(g, blob(0, -56, 25, 5.5, opts.now, 0.04, 1.05, 1.12), C("#495057"), OW);
      paint(g, ell(-2, -46, 15, 17), C("#868e96"), OW_S);
      // 紫水晶簇
      for (const [cx, cy, s] of [[-14, -84, 1], [14, -86, 0.85], [0, -66, 0.7]] as Array<[number, number, number]>)
        paint(g, poly([[cx - 7 * s, cy + 8 * s], [cx, cy - 16 * s], [cx + 7 * s, cy + 8 * s]]), C("#b197fc"), OW_S);
      armL("#495057", 6, 30);
      armR("#495057", 6, 30);
      paint(g, blob(0, -92, 18, 7.1, opts.now, 0.05, 1.05, 0.95), C("#495057"), OW);
      paint(g, poly([[-14, -104], [-24, -122], [-6, -110]]), C("#ced4da"), OW_S);
      paint(g, poly([[14, -104], [24, -122], [6, -110]]), C("#ced4da"), OW_S);
      for (const s of [-1, 1]) {
        paint(g, ell(s * 7 - 2, -94, 4.4, 5.6), "#ffffff", OW_S * 0.7);
        paint(g, circ(s * 7 - 3.4, -94, 2.6), "#9775fa", 0);
        g.save();
        g.strokeStyle = INK;
        g.lineWidth = 3.4;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(s * 12 - 2, -104);
        g.lineTo(s * 3 - 2, -99);
        g.stroke();
        g.restore();
      }
      paint(g, ell(-3, -80, 9, 5.6 + atk * 3), "#5c3a21", OW_S * 0.8);
      paint(g, poly([[-10, -84], [-6, -84], [-8, -76]]), "#ffffff", OW_S * 0.6);
      paint(g, poly([[2, -84], [6, -84], [4, -76]]), "#ffffff", OW_S * 0.6);
      break;
    }
    case "werewolf": {
      // 四足白狼王（朝左）
      const gallop = opts.frozen ? 0 : Math.sin(ph * 1.4);
      thickLine(g, [[26, -52], [48, -66 + gallop * 6]], "#e9ecef", 13); // 尾
      paint(g, blob(50, -68 + gallop * 6, 11, 2.8, opts.now, 0.1, 1.2, 0.8), C("#f8f9fa"), OW_S);
      for (const [lx, phOff] of [[-20, 0], [-12, Math.PI], [18, Math.PI], [26, 0]] as Array<[number, number]>)
        thickLine(g, [[lx, -34], [lx + Math.sin(ph * 1.4 + phOff) * 13, -3]], "#dee2e6", 9);
      paint(g, blob(2, -50, 30, 4.9, opts.now, 0.04, 1.3, 0.82), C("#f1f3f5"), OW);
      paint(g, ell(4, -40, 24, 13), C("#ffffff"), 0, 0.9);
      // 银肩甲
      paint(g, blob(-16, -62, 15, 6.6, opts.now, 0.06, 1.1, 0.8), C("#ced4da"), OW_S);
      paint(g, circ(-16, -64, 5), C("#4dabf7"), OW_S * 0.8);
      // 头
      const headX = -38 - atk * 8;
      const headY = -62 + gallop * 3;
      paint(g, blob(headX, headY, 17, 3.3, opts.now, 0.05, 1.1, 0.95), C("#f8f9fa"), OW);
      paint(g, poly([[headX - 8, headY - 12], [headX - 12, headY - 30], [headX + 2, headY - 16]]), C("#e9ecef"), OW_S);
      paint(g, poly([[headX + 8, headY - 13], [headX + 8, headY - 31], [headX + 16, headY - 14]]), C("#e9ecef"), OW_S);
      paint(g, ell(headX - 16, headY + 5, 13, 9), C("#ffffff"), OW_S);
      paint(g, circ(headX - 27, headY + 2, 5), "#343a40", OW_S * 0.7);
      paint(g, ell(headX - 14, headY + 12 + atk * 4, 10, 4.6 + atk * 3), "#c92a2a", OW_S * 0.8);
      paint(g, poly([[headX - 22, headY + 9], [headX - 18, headY + 9], [headX - 20, headY + 17]]), "#ffffff", OW_S * 0.6);
      paint(g, ell(headX - 4, headY - 5, 4.4, 5.6), "#ffffff", OW_S * 0.7);
      paint(g, circ(headX - 6, headY - 5, 2.6), "#1971c2", 0);
      // 银额冠
      paint(g, poly([[headX - 10, headY - 15], [headX - 4, headY - 26], [headX + 2, headY - 16], [headX + 8, headY - 25], [headX + 12, headY - 14]]), C("#ced4da"), OW_S);
      // 寒气雪花
      for (let i = 0; i < 3; i++) {
        const sx = -30 + i * 26 + Math.sin(opts.now / 500 + i * 2) * 4;
        paint(g, star4(sx, -88 + Math.cos(opts.now / 620 + i) * 5, 6, opts.now / 700 + i), "#a5d8ff", OW_S * 0.5, 0.9);
      }
      break;
    }
    case "vampire": {
      // 蝠翼
      const flap = opts.frozen ? 0 : Math.sin(opts.now / 380 + ph) * 8;
      for (const s of [-1, 1])
        paint(
          g,
          poly([[s * 10, -72], [s * 50, -102 - flap], [s * 44, -66], [s * 32, -78], [s * 26, -50], [s * 10, -48]]),
          C("#862e9c"),
          OW_S,
        );
      robe("#c92a2a", "#a61e4d", -70, -4, 15, 27);
      paint(g, poly([[-15, -70], [0, -52], [15, -70], [10, -80], [-10, -80]]), C("#ffd8a8"), OW_S);
      paint(g, circ(0, -58, 6), C("#e03131"), OW_S);
      // 血魔法球
      const orbX = -26 - atk * 8;
      const orbY = -62 - atk * 10;
      thickLine(g, [[-12, -66], [orbX + 6, orbY + 6]], "#ffd8a8", 8);
      armR("#ffd8a8", 6, 24);
      paint(g, circ(orbX, orbY, 11 + atk * 4), C("#fa5252"), OW_S);
      paint(g, circ(orbX - 3.4, orbY - 3.4, 3.6), "#ffc9c9", 0);
      // 头：红长发 + 金冠
      paint(g, blob(4, -78, 20, 5.9, opts.now, 0.07, 0.85, 1.45), C("#e03131"), OW_S);
      paint(g, circ(-1, -90, 16), C("#ffe3c2"), OW);
      paint(g, blob(-1, -101, 16, 8.1, opts.now, 0.06, 1.05, 0.66), C("#fa5252"), OW_S);
      paint(g, poly([[-14, -106], [-10, -124], [-3, -110], [3, -126], [9, -110], [14, -122], [15, -104]]), C("#ffd23f"), OW_S);
      paint(g, circ(3, -112, 4), C("#e03131"), OW_S * 0.7);
      for (const s of [-1, 1]) {
        paint(g, ell(-1 + s * 6.4, -90, 3.4, 5), "#241133", 0);
        paint(g, circ(-2.4 + s * 6.4, -92, 1.4), "#ffffff", 0);
      }
      paint(g, ell(-8, -81, 4.6, 3), "#ffa8a8", 0, 0.9);
      paint(g, poly([[-6, -80], [-3, -80], [-4.5, -73]]), "#ffffff", OW_S * 0.5);
      break;
    }
    case "necromancer": {
      // 幽魂袍（半透明感靠浅色大块）
      robe("#99e9f2", "#66d9e8", -70, -6, 16, 28);
      paint(g, ell(0, -12, 24, 8), C("#c5f6fa"), OW_S, 0.9);
      // 灵魂锁链环绕
      g.save();
      g.strokeStyle = INK;
      g.lineWidth = 6;
      g.beginPath();
      g.ellipse(0, -52, 30, 20, Math.sin(opts.now / 700) * 0.16, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = "#868e96";
      g.lineWidth = 3.4;
      g.setLineDash([8, 6]);
      g.lineDashOffset = -opts.now / 40;
      g.beginPath();
      g.ellipse(0, -52, 30, 20, Math.sin(opts.now / 700) * 0.16, 0, Math.PI * 2);
      g.stroke();
      g.restore();
      // 召唤法杖
      const staffA = atk * 0.5;
      g.save();
      g.translate(-22 - atk * 6, -58 - atk * 8);
      g.rotate(-0.24 - staffA);
      thickLine(g, [[0, 34], [0, -34]], "#5f3dc4", 6.5);
      paint(g, circ(0, -42, 9), C("#f1f3f5"), OW_S);
      paint(g, circ(-3.4, -43, 2.4), "#22b8cf", 0);
      paint(g, circ(3.4, -43, 2.4), "#22b8cf", 0);
      g.restore();
      thickLine(g, [[-12, -64], [-22 - atk * 6, -58 - atk * 8]], "#99e9f2", 9);
      armR("#99e9f2", 6, 24);
      // 无面幽光头
      paint(g, blob(0, -90, 18, 6.3, opts.now, 0.05, 0.95, 1.1), C("#c5f6fa"), OW);
      paint(g, ell(-1, -88, 11.5, 13), "#e3fafc", OW_S * 0.7);
      for (const s of [-1, 1]) paint(g, ell(-1 + s * 5.4, -90, 2.8, 4.6), "#1098ad", 0);
      paint(g, ell(-1, -78, 3.6, 5 + atk * 3), "#1098ad", OW_S * 0.6);
      paint(g, poly([[0, -114], [9, -98], [-9, -98]]), C("#66d9e8"), OW_S);
      break;
    }
    case "knight": {
      legs("#343a40", 8, 27, "#212529");
      // 黑红重甲
      paint(g, poly([[-19, -76], [19, -76], [15, -32], [-15, -32]]), C("#343a40"), OW);
      paint(g, poly([[3, -76], [19, -76], [15, -32], [3, -32]]), C("#212529"), 0, 0.9);
      paint(g, circ(0, -58, 10), C("#e03131"), OW_S);
      paint(g, circ(4.4, -61, 8.4), C("#343a40"), 0);
      paint(g, rr(-19, -42, 38, 9, 4), C("#862e2e"), OW_S * 0.8);
      // 尖刺肩甲
      for (const s of [-1, 1]) {
        paint(g, circ(s * 20, -74, 12), C("#495057"), OW_S);
        paint(g, poly([[s * 16, -84], [s * 26, -102], [s * 28, -80]]), C("#ced4da"), OW_S * 0.8);
      }
      // 红色巨剑（左手，攻击劈下）
      const swordA = -0.7 + atk * 1.9;
      g.save();
      g.translate(-26 - atk * 6, -54);
      g.rotate(swordA);
      thickLine(g, [[0, 8], [0, -8]], "#8a5a2b", 7);
      paint(g, rr(-11, -13, 22, 7, 3), C("#ffd23f"), OW_S * 0.8);
      paint(g, poly([[-6, -13], [6, -13], [4, -62], [0, -74], [-4, -62]]), C("#fa5252"), OW_S);
      thickLine(g, [[0, -16], [0, -64]], "#ffc9c9", 3);
      g.restore();
      armL("#495057", 5, 20);
      armR("#495057", 5, 24);
      // 头盔：金眼 + 红缨
      paint(g, blob(0, -92, 17, 4.2, opts.now, 0.04, 1, 1.08), C("#343a40"), OW);
      paint(g, blob(6, -108, 13, 7.4, opts.now, 0.12, 1.25, 0.62), C("#e03131"), OW_S);
      paint(g, rr(-14, -96, 28, 9, 4.5), "#212529", OW_S * 0.8);
      for (const s of [-1, 1]) paint(g, ell(s * 6.4 - 1, -91.5, 3.2, 2.6), "#ffd23f", 0);
      for (let i = -2; i <= 2; i++) thickLine(g, [[i * 5, -82], [i * 5, -74]], "#868e96", 3);
      break;
    }
    case "banshee": {
      // 飘浮幽魂裙摆
      const wave = Math.sin(opts.now / 360 + ph) * 4;
      paint(
        g,
        poly([[-15, -72], [15, -72], [24, -18 + wave], [12, -26 + wave], [2, -14 - wave], [-9, -25 - wave], [-22, -16 + wave]]),
        C("#c5f6fa"),
        OW,
      );
      paint(g, poly([[3, -72], [15, -72], [24, -18 + wave], [12, -26 + wave], [3, -20]]), C("#99e9f2"), 0, 0.85);
      // 灵魂锁链
      g.save();
      g.strokeStyle = INK;
      g.lineWidth = 5.6;
      g.beginPath();
      g.ellipse(0, -46, 27, 15, 0.2, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = "#868e96";
      g.lineWidth = 3;
      g.setLineDash([7, 5]);
      g.lineDashOffset = opts.now / 46;
      g.beginPath();
      g.ellipse(0, -46, 27, 15, 0.2, 0, Math.PI * 2);
      g.stroke();
      g.restore();
      // 双臂张开尖啸
      thickLine(g, [[-12, -66], [-30, -78 - atk * 10]], "#c5f6fa", 9);
      paint(g, circ(-31, -79 - atk * 10, 6), C("#e3fafc"), OW_S * 0.8);
      thickLine(g, [[12, -66], [29, -76 - atk * 8]], "#c5f6fa", 9);
      paint(g, circ(30, -77 - atk * 8, 6), C("#e3fafc"), OW_S * 0.8);
      if (atk > 0.15) {
        for (let i = 0; i < 3; i++) {
          g.save();
          g.strokeStyle = "#66d9e8";
          g.lineWidth = 4;
          g.lineCap = "round";
          g.globalAlpha = atk * (1 - i * 0.26);
          g.beginPath();
          g.arc(-16, -88, 18 + i * 13 + atk * 8, Math.PI * 0.72, Math.PI * 1.28);
          g.stroke();
          g.restore();
        }
      }
      // 白长发 + 脸
      paint(g, blob(3, -80, 20, 9.1, opts.now, 0.08, 0.88, 1.5), C("#f8f9fa"), OW_S);
      paint(g, circ(-1, -92, 15.5), C("#e3fafc"), OW);
      paint(g, blob(-1, -102, 15, 6.8, opts.now, 0.06, 1.05, 0.64), C("#ffffff"), OW_S);
      for (const s of [-1, 1]) {
        paint(g, ell(-1 + s * 6, -92, 3.4, 5.4), "#241133", 0);
        paint(g, circ(-2.2 + s * 6, -94, 1.4), "#ffffff", 0);
      }
      paint(g, ell(-2, -79, 5, 6.5 + atk * 4), "#5c3a21", OW_S * 0.8);
      break;
    }
    case "boss": {
      // 血月骨龙（朝左）：骨架身 + 翼膜 + 金角 + 红心
      const flap = opts.frozen ? 0 : Math.sin(opts.now / 460 + ph) * 9;
      paint(
        g,
        poly([[6, -78], [58, -128 - flap], [66, -76], [44, -88], [38, -54], [10, -52]]),
        C("#a61e4d"),
        OW,
      );
      thickLine(g, [[8, -76], [56, -124 - flap]], "#5c1a24", 7);
      thickLine(g, [[8, -72], [44, -86]], "#5c1a24", 6);
      // 尾骨
      thickLine(g, [[34, -48], [72, -34 + Math.sin(opts.now / 520) * 6]], "#e9ecef", 11);
      paint(g, poly([[72, -44], [92, -30], [70, -22]]), C("#f1f3f5"), OW_S);
      // 腿爪
      for (const [lx, phOff] of [[-16, 0], [24, Math.PI]] as Array<[number, number]>) {
        thickLine(g, [[lx, -36], [lx + Math.sin(ph + phOff) * 10, -4]], "#dee2e6", 11);
        for (let cIdx = -1; cIdx <= 1; cIdx++)
          paint(g, poly([[lx + Math.sin(ph + phOff) * 10 + cIdx * 7 - 3, -6], [lx + Math.sin(ph + phOff) * 10 + cIdx * 7 + 3, -6], [lx + Math.sin(ph + phOff) * 10 + cIdx * 7 - 5, 2]]), C("#ffffff"), OW_S * 0.6);
      }
      // 肋骨躯干
      paint(g, blob(4, -58, 34, 3.6, opts.now, 0.03, 1.28, 0.94), C("#5c1a24"), OW);
      for (let i = 0; i < 4; i++) {
        g.save();
        g.strokeStyle = INK;
        g.lineWidth = 8;
        g.lineCap = "round";
        g.beginPath();
        g.arc(-8 + i * 13, -58, 24 - Math.abs(i - 1.5) * 3, Math.PI * 0.18, Math.PI * 0.86);
        g.stroke();
        g.strokeStyle = C("#f1f3f5");
        g.lineWidth = 4.6;
        g.beginPath();
        g.arc(-8 + i * 13, -58, 24 - Math.abs(i - 1.5) * 3, Math.PI * 0.18, Math.PI * 0.86);
        g.stroke();
        g.restore();
      }
      // 血红心脏（弱点）跳动
      const beat = 1 + Math.sin(opts.now / 240) * 0.12;
      g.save();
      g.translate(-4, -56);
      g.scale(beat, beat);
      paint(g, blob(0, 0, 13, 1.4, opts.now, 0.05, 1, 1.1), C("#fa5252"), OW_S);
      paint(g, circ(-4, -5, 4), "#ffc9c9", 0);
      g.restore();
      // 脖颈 + 头
      thickLine(g, [[-24, -72], [-46, -92]], "#e9ecef", 15);
      const headX = -58 - atk * 7;
      const headY = -98;
      paint(g, blob(headX, headY, 20, 5.2, opts.now, 0.04, 1.18, 0.92), C("#f1f3f5"), OW);
      paint(g, ell(headX - 18, headY + 6, 15, 10), C("#ffffff"), OW_S);
      paint(g, ell(headX - 15, headY + 15 + atk * 6, 13, 6 + atk * 4), C("#e9ecef"), OW_S);
      paint(g, ell(headX - 16, headY + 11 + atk * 3, 11, 4.6 + atk * 3.4), "#c92a2a", OW_S * 0.7);
      for (let i = 0; i < 4; i++)
        paint(g, poly([[headX - 26 + i * 7, headY + 9], [headX - 22 + i * 7, headY + 9], [headX - 24 + i * 7, headY + 18]]), "#ffffff", OW_S * 0.6);
      paint(g, circ(headX - 30, headY + 1, 4.4), "#343a40", OW_S * 0.7);
      paint(g, ell(headX - 4, headY - 6, 6, 7.4), "#241133", OW_S * 0.7);
      paint(g, circ(headX - 5, headY - 6, 3.2), "#fa5252", 0);
      // 金色龙角
      paint(g, poly([[headX + 6, headY - 14], [headX + 26, headY - 36], [headX + 18, headY - 8]]), C("#ffd23f"), OW_S);
      paint(g, poly([[headX - 6, headY - 16], [headX + 6, headY - 38], [headX + 6, headY - 12]]), C("#fab005"), OW_S);
      // 背刺
      for (let i = 0; i < 4; i++)
        paint(g, poly([[-16 + i * 17, -86], [-9 + i * 17, -106], [-1 + i * 17, -84]]), C("#ffd23f"), OW_S * 0.8);
      break;
    }
    case "worldboss": {
      // 星渊魔君（世界挑战独立 Boss，朝左）：端坐在星骸王座上——
      // 黑紫魔铠 + 星冕 + 巨翼 + 胸口星核，左手托星核法球远程轰塔。
      // 全程站桩：没有行走腿部动作，王座两侧锁链锚定地面；
      // 呼吸感只来自翼尖轻摆、星核脉动与环绕星屑。
      const breathe = opts.frozen ? 0 : Math.sin(opts.now / 900);
      const wingLift = breathe * 3;
      // 巨翼（王座两侧展开，翼膜星紫）
      for (const sd of [-1, 1]) {
        paint(
          g,
          poly([
            [sd * 26, -82], [sd * 80, -112 - wingLift], [sd * 74, -76],
            [sd * 58, -84], [sd * 54, -58], [sd * 38, -66], [sd * 28, -50],
          ]),
          C("#4c1d95"),
          OW,
        );
        paint(
          g,
          poly([[sd * 30, -78], [sd * 66, -100 - wingLift], [sd * 60, -72], [sd * 42, -62]]),
          C("#7c3aed"),
          0,
          0.85,
        );
        thickLine(g, [[sd * 28, -80], [sd * 76, -108 - wingLift]], "#2e1065", 6);
        // 翼尖星芒
        paint(g, star4(sd * 78, -110 - wingLift, 7, opts.now / 700 + sd), "#e9d5ff", OW_S * 0.6);
      }
      // 星骸王座靠背（黑曜石高背 + 紫晶镶边 + 顶部星核徽记）
      paint(g, poly([[-44, -108], [44, -108], [52, -6], [-52, -6]]), C("#2a1650"), OW);
      paint(g, poly([[-36, -100], [36, -100], [42, -14], [-42, -14]]), C("#3b1d6e"), OW_S);
      paint(g, star4(0, -98, 10, opts.now / 1200), "#ffd23f", OW_S * 0.8);
      for (const sd of [-1, 1]) {
        paint(g, circ(sd * 38, -92, 4.5), C("#a855f7"), OW_S * 0.7);
        paint(g, circ(sd * 44, -40, 4), C("#a855f7"), OW_S * 0.7);
      }
      // 锚定锁链：王座基座 -> 两侧地面桩（站桩视觉锚点）
      for (const sd of [-1, 1]) {
        thickLine(g, [[sd * 46, -18], [sd * 72, -4]], "#868e96", 5);
        paint(g, poly([[sd * 66, -14], [sd * 80, -14], [sd * 73, 0]]), C("#495057"), OW_S);
        paint(g, circ(sd * 58, -11, 3.4), C("#ced4da"), OW_S * 0.6);
      }
      // 座面与踏脚台
      paint(g, rr(-48, -26, 96, 16, 6), C("#241133"), OW);
      paint(g, rr(-40, -12, 80, 10, 5), C("#3b1d6e"), OW_S);
      // 魔铠长袍下摆（坐姿，无行走腿）
      paint(
        g,
        poly([[-24, -58], [24, -58], [38, -16], [14, -20], [0, -15], [-14, -20], [-38, -16]]),
        C("#312e81"),
        OW,
      );
      paint(g, poly([[4, -58], [24, -58], [38, -16], [14, -20], [4, -17]]), C("#1e1b4b"), 0, 0.9);
      // 战靴踏在踏脚台上
      for (const sd of [-1, 1]) {
        paint(g, ell(sd * 17, -13, 10, 5), C("#17112e"), OW_S);
        paint(g, poly([[sd * 17 - 4, -18], [sd * 17 + 4, -18], [sd * 17, -24]]), C("#ffd23f"), OW_S * 0.7);
      }
      // 躯干魔铠
      paint(g, blob(0, -66, 27, 6.6, opts.now, 0.02, 1.05, 1.08), C("#4c1d95"), OW);
      paint(g, poly([[-20, -84], [20, -84], [14, -52], [-14, -52]]), C("#5b21b6"), OW_S);
      // 肩甲（带星刺）
      for (const sd of [-1, 1]) {
        paint(g, blob(sd * 27, -82, 13, sd * 2.4, opts.now, 0.03, 1.1, 0.9), C("#6d28d9"), OW);
        paint(g, poly([[sd * 27 - 4, -92], [sd * 27 + 4, -92], [sd * 27, -104]]), C("#ffd23f"), OW_S * 0.8);
      }
      // 胸口星核（脉动；攻击时胀大）
      const coreR = 9 + breathe * 0.8 + atk * 3.2;
      paint(g, circ(0, -68, coreR + 4.5), "#a855f7", 0, 0.45);
      paint(g, star4(0, -68, coreR, opts.now / 900), "#f3e8ff", OW_S);
      paint(g, circ(0, -68, coreR * 0.42), "#ffffff", 0);
      // 右臂扶王座扶手
      thickLine(g, [[24, -76], [40, -52]], "#4c1d95", 10);
      paint(g, circ(41, -48, 7), C("#d8b4fe"), OW_S);
      paint(g, rr(34, -44, 18, 8, 4), C("#241133"), OW_S);
      // 左臂抬起托星核法球（朝高塔方向；攻击脉冲时法球胀大前推，
      // 本体与王座不动）
      const orbX = -46 - atk * 7;
      const orbY = -84 - atk * 4 + breathe * 1.6;
      thickLine(g, [[-24, -76], [-38, -72], [orbX + 6, orbY + 8]], "#4c1d95", 10);
      paint(g, circ(orbX + 7, orbY + 9, 6.5), C("#d8b4fe"), OW_S);
      const orbR = 11 + atk * 5 + Math.sin(opts.now / 300) * 0.8;
      paint(g, circ(orbX, orbY, orbR + 6), "#c084fc", 0, 0.4);
      paint(g, blob(orbX, orbY, orbR, 3.3, opts.now, 0.12), C("#9333ea"), OW);
      paint(g, star4(orbX, orbY, orbR * 0.72, -opts.now / 600), "#f5d0fe", OW_S * 0.7);
      paint(g, circ(orbX - orbR * 0.32, orbY - orbR * 0.34, orbR * 0.24), "#ffffff", 0);
      // 头：苍白魔君面 + 星冕双角 + 朝左的紫焰眼
      paint(g, blob(-2, -96, 16, 7.7, opts.now, 0.02, 0.95, 1.05), C("#e9d5ff"), OW);
      // 星冕
      paint(g, poly([[-16, -106], [-20, -120], [-8, -110], [-2, -124], [4, -110], [14, -120], [12, -106]]), C("#ffd23f"), OW_S);
      paint(g, star4(-2, -112, 5.5, opts.now / 1000), "#fff3bf", OW_S * 0.6);
      // 弯角
      for (const sd of [-1, 1]) {
        paint(
          g,
          poly([[sd * 13 - 2, -104], [sd * 26 - 2, -116], [sd * 18 - 2, -98]]),
          C("#312e81"),
          OW_S,
        );
      }
      // 紫焰眼（朝左盯高塔）+ 冷笑
      for (const ex of [-11, 3]) {
        paint(g, ell(ex, -96, 3.6, 4.6), "#241133", 0);
        paint(g, circ(ex - 1, -96, 2), "#c084fc", 0);
        paint(g, circ(ex - 1.6, -97.4, 0.9), "#ffffff", 0);
      }
      thickLine(g, [[-15, -104], [-6, -101]], "#4c1d95", 3.4);
      thickLine(g, [[-1, -101], [8, -104]], "#4c1d95", 3.4);
      g.save();
      g.strokeStyle = "#4c1d95";
      g.lineWidth = 2.6;
      g.lineCap = "round";
      g.beginPath();
      g.arc(-6, -86, 6, Math.PI * 0.15, Math.PI * 0.75);
      g.stroke();
      g.restore();
      paint(g, poly([[-11, -84], [-7, -84], [-9, -78]]), "#ffffff", OW_S * 0.6);
      // 环绕星屑（缓慢公转，不位移本体）
      for (let i = 0; i < 5; i++) {
        const a = opts.now / 1600 + (i * Math.PI * 2) / 5;
        const sx = Math.cos(a) * 62;
        const sy = -70 + Math.sin(a) * 34;
        paint(g, star4(sx, sy, 4.6, a), "#e9d5ff", OW_S * 0.5, 0.9);
      }
      break;
    }
    default: {
      paint(g, blob(0, -52, 26, 1.1, opts.now, 0.08, 1, 1.1), C("#9775fa"), OW);
      for (const s of [-1, 1]) {
        paint(g, ell(s * 9 - 2, -58, 5, 7), "#ffffff", OW_S * 0.7);
        paint(g, circ(s * 9 - 4, -58, 2.8), "#241133", 0);
      }
      break;
    }
  }
  if (opts.frozen) {
    if (type === "worldboss") paint(g, rr(-56, -128, 112, 130, 18), "#a5d8ff", OW_S, 0.42);
    else paint(g, rr(-34, -118, 68, 120, 16), "#a5d8ff", OW_S, 0.42);
    paint(g, star4(-14, -88, 11, 0.4), "#e7f5ff", OW_S * 0.7, 0.9);
    paint(g, star4(16, -40, 9, 1.1), "#e7f5ff", OW_S * 0.7, 0.9);
  }
  g.restore();
}

/** 图鉴立绘：同一套卡通怪物，居中绘制。 */
export function drawCartoonMonsterPortrait(g: G, type: string, size: number, now: number) {
  const fly = type === "bat" || type === "banshee";
  g.save();
  g.translate(size / 2, size * 0.56);
  const r = size / 4.4;
  drawCartoonMonster(g, type, r, {
    walkPhase: 0.6,
    attackPulse: 0,
    frozen: false,
    hitFlash: false,
    fly,
    now,
  });
  g.restore();
}

// ---------- 古龙（常驻左上盘旋 + 吐息） ----------

export interface CartoonDragonPose {
  headX: number;
  headY: number;
  headAng: number;
  jaw: number;
  blend: number;
  charge: number;
  flameAlpha: number;
  flameAngle: number;
  flameFront: number;
  mawX: number;
  mawY: number;
  flap: number;
}

/**
 * 卡通古龙：黑曜石熔岩身（深紫黑大块 + 绯红裂纹）、大翅膀扇动、
 * 分段游动的脖颈与尾巴（行波）、下颌开合；吐息是三层平涂火焰锥
 * （外橙/中黄/白热核）+ 大块火星，锥口对齐 maw、轴向/长度/前锋
 * 与 engine 结算完全一致（dragonFlameLength + flameFront）。
 */
export function drawCartoonDragon(g: G, pose: CartoonDragonPose, now: number, elapsed: number) {
  const t = elapsed;
  // ---- 火焰锥（先画，龙头盖住锥口） ----
  if (pose.flameAlpha > 0.01) {
    const angle = pose.flameAngle;
    const length = dragonFlameLength(angle) * (0.1 + 0.9 * pose.flameFront);
    const env = pose.flameAlpha;
    g.save();
    g.translate(pose.mawX, pose.mawY);
    g.rotate(angle);
    const layers: Array<[number, string]> = [
      [1, "#e8590c"],
      [0.72, "#ff922b"],
      [0.46, "#ffd23f"],
      [0.24, "#fff3bf"],
    ];
    for (const [frac, color] of layers) {
      const wHalf = 84 * frac;
      const p = new Path2D();
      p.moveTo(0, 0);
      const segs = 9;
      for (let i = 1; i <= segs; i++) {
        const f = i / segs;
        const wob = Math.sin(t * 16 + i * 1.9 + frac * 7) * 13 * frac * f;
        p.lineTo(length * f, -wHalf * Math.sin(Math.min(1, f * 1.6) * Math.PI * 0.62) + wob);
      }
      for (let i = segs; i >= 1; i--) {
        const f = i / segs;
        const wob = Math.cos(t * 15 + i * 2.3 + frac * 5) * 13 * frac * f;
        p.lineTo(length * f, wHalf * Math.sin(Math.min(1, f * 1.6) * Math.PI * 0.62) + wob);
      }
      p.closePath();
      paint(g, p, color, OW_S, env);
    }
    // 大块火星沿锥喷出
    for (let i = 0; i < 22; i++) {
      const f = (t / (0.55 + hash(i * 3.3) * 0.4) + hash(i * 7.1)) % 1;
      const spread = (hash(i * 5.7) - 0.5) * 2;
      const x = length * f;
      const y = spread * (10 + f * 66) + Math.sin(t * 12 + i) * 5;
      const s = (4 + hash(i * 9.3) * 6) * (1 - f * 0.5);
      paint(g, star4(x, y, s, t * 3 + i), i % 3 === 0 ? "#ffd23f" : "#ff922b", OW_S * 0.5, env * (1 - f * 0.7));
    }
    g.restore();
    // 落地火花团
    const tan = Math.tan(angle);
    if (tan > 0.16) {
      const gx = pose.mawX + (ROAD_Y + 16 - pose.mawY) / tan;
      if (gx > pose.mawX + 30 && gx < W + 60) {
        groundPad(g, Math.min(gx, W - 10), ROAD_Y + 22, 74, "#e8590c", env * 0.85);
        paint(g, blob(Math.min(gx, W - 16), ROAD_Y + 8, 30, 4.4, now, 0.16, 1.3, 0.72), "#ff922b", OW_S, env);
        paint(g, blob(Math.min(gx, W - 16), ROAD_Y + 10, 17, 7.7, now, 0.14, 1.25, 0.7), "#ffd23f", OW_S * 0.7, env);
      }
    }
  }
  // 蓄势：火星吸向嘴
  if (pose.charge > 0.02 && pose.flameAlpha <= 0.02) {
    for (let i = 0; i < 10; i++) {
      const f = (t / 0.7 + hash(i * 4.1)) % 1;
      const a = hash(i * 8.3) * Math.PI * 2;
      const d = (1 - f) * 52;
      paint(
        g,
        star4(pose.mawX + 12 + Math.cos(a) * d, pose.mawY + Math.sin(a) * d * 0.7, 4 + f * 5, a),
        "#ff922b",
        OW_S * 0.5,
        pose.charge * (0.35 + f * 0.65),
      );
    }
    paint(g, circ(pose.mawX + 6, pose.mawY, 7 + pose.charge * 9), "#ffd23f", OW_S, 0.9);
  }
  // ---- 龙身：尾巴/脖颈行波分段，翅膀扇动 ----
  const hx = pose.headX;
  const hy = pose.headY;
  const wave = (i: number) => Math.sin(t * 3.1 - i * 0.85) * (4 + i * 2.6);
  // 远翼
  const flapA = Math.sin(t * 5.2) * 0.5 + pose.flap * 0.4;
  g.save();
  g.translate(hx - 52, hy + 6);
  g.rotate(-0.5 - flapA * 0.55);
  paint(g, poly([[0, 0], [-86, -52], [-70, -6], [-46, -18], [-34, 12], [0, 14]]), "#5f3dc4", OW_S);
  g.restore();
  // 尾巴（向左后弯曲游动）
  const tailPts: Array<[number, number]> = [];
  for (let i = 0; i <= 6; i++) {
    const f = i / 6;
    tailPts.push([hx - 66 - f * 118, hy + 26 + Math.sin(f * 2.6) * 30 + wave(i + 3)]);
  }
  for (let i = tailPts.length - 1; i >= 1; i--) {
    const [x, y] = tailPts[i]!;
    paint(g, circ(x, y, 15 - i * 1.7), "#343a40", OW_S);
  }
  const tailTip = tailPts[tailPts.length - 1]!;
  paint(g, poly([[tailTip[0] + 4, tailTip[1] - 12], [tailTip[0] - 26, tailTip[1]], [tailTip[0] + 4, tailTip[1] + 12]]), "#e8590c", OW_S);
  // 躯干大块 + 熔岩裂纹 + 肚皮
  paint(g, blob(hx - 52, hy + 16, 42, 2.6, now, 0.04, 1.3, 0.92), "#343a40", OW);
  paint(g, ell(hx - 46, hy + 34, 34, 18), "#868e96", OW_S);
  for (let i = 0; i < 4; i++)
    thickLine(
      g,
      [
        [hx - 82 + i * 20, hy - 6 + (i % 2) * 10],
        [hx - 74 + i * 20, hy + 8],
        [hx - 80 + i * 20, hy + 20],
      ],
      "#ff6b35",
      4,
    );
  // 背刺
  for (let i = 0; i < 4; i++)
    paint(g, poly([[hx - 88 + i * 24, hy - 16], [hx - 78 + i * 24, hy - 40], [hx - 66 + i * 24, hy - 14]]), "#e8590c", OW_S);
  // 近翼（大，扇动）
  g.save();
  g.translate(hx - 40, hy - 2);
  g.rotate(-0.34 - flapA * 0.7);
  paint(g, poly([[0, 0], [-108, -72], [-92, -10], [-58, -26], [-42, 16], [0, 18]]), "#7048e8", OW);
  paint(g, poly([[-6, -2], [-84, -54], [-72, -14], [-40, -20], [-28, 8]]), "#9775fa", 0, 0.9);
  thickLine(g, [[0, 0], [-104, -68]], "#343a40", 8);
  g.restore();
  // 小爪
  thickLine(g, [[hx - 24, hy + 44], [hx - 14, hy + 66 + Math.sin(t * 3.4) * 4]], "#343a40", 11);
  for (let i = -1; i <= 1; i++)
    paint(g, poly([[hx - 18 + i * 7, hy + 66], [hx - 12 + i * 7, hy + 66], [hx - 16 + i * 7, hy + 76]]), "#f1f3f5", OW_S * 0.6);
  // 脖颈分段游动到头
  for (let i = 3; i >= 0; i--) {
    const f = i / 3;
    const nx = lerp(hx - 30, hx - 4, f);
    const ny = lerp(hy + 8, hy, f) + wave(i) * 0.5;
    paint(g, circ(nx, ny, 21 - f * 3), "#343a40", OW_S);
  }
  thickLine(g, [[hx - 26, hy + 14], [hx - 6, hy + 10]], "#ff6b35", 4);
  // 头：大块 + 角 + 耳鳍 + 眼 + 下颌开合
  g.save();
  g.translate(hx, hy);
  g.rotate(pose.headAng * 0.55);
  paint(g, poly([[-8, -22], [-34, -48], [-26, -12]]), "#ffd23f", OW_S);
  paint(g, poly([[8, -24], [-6, -54], [16, -18]]), "#fab005", OW_S);
  paint(g, poly([[-20, -8], [-44, -2], [-22, 12]]), "#e8590c", OW_S);
  paint(g, blob(2, 0, 27, 4.8, now, 0.04, 1.18, 0.94), "#343a40", OW);
  paint(g, ell(24, 6, 19, 13), "#495057", OW_S);
  paint(g, circ(38, 1, 5.4), "#212529", OW_S * 0.7);
  if (pose.charge > 0.1 || pose.flameAlpha > 0.05)
    paint(g, blob(38, -4, 8, 9.9, now, 0.18, 0.8, 1.2), "#ff922b", OW_S * 0.7, 0.95);
  // 下颌
  const jawOpen = pose.jaw * 13 + pose.flameAlpha * 9 + pose.charge * 5;
  paint(g, ell(20, 17 + jawOpen, 18, 8.5), "#343a40", OW_S);
  paint(g, ell(22, 13 + jawOpen * 0.55, 15, 5.5 + jawOpen * 0.3), "#c92a2a", OW_S * 0.7);
  for (let i = 0; i < 4; i++)
    paint(g, poly([[12 + i * 9, 13], [17 + i * 9, 13], [14.5 + i * 9, 23]]), "#ffffff", OW_S * 0.6);
  // 眼：凶眉 + 红眼
  paint(g, ell(6, -8, 7, 8.4), "#ffffff", OW_S * 0.8);
  paint(g, circ(8.4, -8, 4), "#e03131", 0);
  paint(g, circ(9.6, -10, 1.6), "#ffffff", 0);
  thickLine(g, [[-4, -19], [15, -13]], INK, 5);
  // 熔岩裂纹
  thickLine(g, [[-14, 8], [-6, 16], [-12, 24]], "#ff6b35", 3.6);
  g.restore();
}

// ---------- 恶魔齿轮 ----------

/**
 * 卡通恶魔头 + 冰蓝齿轮：恶魔头常驻释放位上方（吐齿轮时张口、
 * 待命时收小），齿轮带粗描边齿、锁链节流动，砸落/停留/拉回
 * 全部读 engine 的 DemonGear 状态，接触冻结时序不变。
 */
export function drawCartoonDemon(g: G, s: BattleState, now: number) {
  for (const demon of s.demons) {
    const gears = s.gears.filter((gr) => gr.group === demon.uid);
    const spitting = gears.some((gr) => gr.phase === "drop" && gr.t < 0.3);
    const idle = gears.length === 0;
    const hx = demon.x;
    const hy = demon.mouthY - 34;
    const pop = backOut(seg(s.elapsed - demon.born, 0, 0.4));
    const sc = (idle ? 0.86 : 1) * Math.max(0.2, pop);
    const bobY = Math.sin(now / 620 + demon.uid) * 4;
    g.save();
    g.translate(hx, hy + bobY);
    g.scale(sc, sc);
    // 角
    paint(g, poly([[-30, -26], [-52, -58], [-16, -40]]), "#ffd23f", OW_S);
    paint(g, poly([[30, -26], [52, -58], [16, -40]]), "#ffd23f", OW_S);
    // 头大块（紫黑）
    paint(g, blob(0, 0, 42, demon.uid * 1.7, now, 0.05, 1.08, 0.96), "#5f3dc4", OW);
    paint(g, ell(0, 16, 28, 20), "#7048e8", 0, 0.85);
    // 耳朵
    paint(g, poly([[-38, -8], [-60, -16], [-40, 12]]), "#5f3dc4", OW_S);
    paint(g, poly([[38, -8], [60, -16], [40, 12]]), "#5f3dc4", OW_S);
    // 眼：冰蓝发光
    for (const sd of [-1, 1]) {
      paint(g, ell(sd * 16, -12, 9, 11), "#ffffff", OW_S * 0.8);
      paint(g, circ(sd * 16, -11, 5.4), "#22b8cf", 0);
      paint(g, circ(sd * 14.4, -14, 2), "#ffffff", 0);
      thickLine(g, [[sd * 26, -28], [sd * 7, -21]], INK, 6);
    }
    // 嘴：吐齿轮时大张 + 冰光
    const mouthOpen = spitting ? 17 : idle ? 5 : 10;
    paint(g, ell(0, 20, 21, mouthOpen), "#2c1a4d", OW_S);
    if (spitting || !idle) paint(g, ell(0, 22, 13, mouthOpen * 0.6), "#a5d8ff", OW_S * 0.6, 0.95);
    for (const fx of [-14, 14])
      paint(g, poly([[fx - 4.4, 12], [fx + 4.4, 12], [fx, 25]]), "#ffffff", OW_S * 0.7);
    for (const fx of [-7, 7])
      paint(g, poly([[fx - 3.6, 20 + mouthOpen], [fx + 3.6, 20 + mouthOpen], [fx, 20 + mouthOpen - 10]]), "#ffffff", OW_S * 0.6);
    // 鼻环
    g.save();
    g.strokeStyle = "#ffd23f";
    g.lineWidth = 4.4;
    g.beginPath();
    g.arc(0, 6, 7, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    g.restore();
    // 齿轮 + 锁链
    for (const gear of gears) {
      // 锁链节：从嘴到齿轮，粗链节流动
      const mx = hx;
      const my = demon.mouthY + bobY + 8;
      const dx = gear.x - mx;
      const dy = gear.y - my;
      const dist = Math.hypot(dx, dy);
      const links = Math.max(2, Math.floor(dist / 17));
      for (let i = 1; i < links; i++) {
        const f = i / links;
        const sag = Math.sin(f * Math.PI) * Math.min(26, dist * 0.12);
        const lx = mx + dx * f;
        const ly = my + dy * f + sag;
        g.save();
        g.translate(lx, ly);
        g.rotate(Math.atan2(dy, dx) + (i % 2 ? Math.PI / 2 : 0));
        g.strokeStyle = INK;
        g.lineWidth = 6.4;
        g.beginPath();
        g.ellipse(0, 0, 8.4, 5.2, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = "#a5d8ff";
        g.lineWidth = 3.2;
        g.beginPath();
        g.ellipse(0, 0, 8.4, 5.2, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      // 齿轮本体：粗齿 + 冰蓝盘 + 中心骷髅
      const gr = 34;
      g.save();
      g.translate(gear.x, gear.y);
      g.rotate(gear.spin);
      const teeth = 9;
      const pts: Array<[number, number]> = [];
      for (let i = 0; i < teeth * 4; i++) {
        const a = (i / (teeth * 4)) * Math.PI * 2;
        const rad = i % 4 === 1 || i % 4 === 2 ? gr : gr * 0.8;
        pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
      }
      paint(g, poly(pts), "#74c0fc", OW);
      paint(g, circ(0, 0, gr * 0.62), "#a5d8ff", OW_S);
      // 三根辐条 + 一颗金色标记铆钉：齿形九重对称、盘面同心圆，
      // 没有这两样就算在转也看不出来；有了它们自转一眼可读。
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        thickLine(
          g,
          [
            [Math.cos(a) * gr * 0.3, Math.sin(a) * gr * 0.3],
            [Math.cos(a) * gr * 0.58, Math.sin(a) * gr * 0.58],
          ],
          "#1971c2",
          6,
        );
      }
      paint(g, circ(gr * 0.23, gr * 0.4, 4.6), "#ffd23f", OW_S * 0.7);
      paint(g, circ(0, 0, gr * 0.34), "#e7f5ff", OW_S);
      paint(g, circ(-5, -2, 3.4), "#1971c2", 0);
      paint(g, circ(5, -2, 3.4), "#1971c2", 0);
      g.restore();
      if (gear.phase === "stay") {
        groundPad(g, gear.x, gear.groundY + 8, 46, "#a5d8ff", 0.75);
        paint(g, star4(gear.x - 30, gear.groundY - 4, 10, now / 500), "#e7f5ff", OW_S * 0.6, 0.95);
        paint(g, star4(gear.x + 32, gear.groundY - 8, 8, -now / 620), "#e7f5ff", OW_S * 0.6, 0.95);
      }
    }
  }
}

// ---------- 区域特效（技能卡） ----------

/** 藤蔓牢笼前层：粗藤条栏盖在怪身上，缝隙透怪。 */
export function drawCartoonVineFront(g: G, s: BattleState, now: number) {
  for (const z of s.zones) {
    if (z.kind !== "vinecage") continue;
    const age = z.dur - z.t;
    const grow = backOut(seg(age, 0, 0.45));
    const fade = clamp01(z.t / 0.5);
    const r = z.r * grow;
    const topY = z.y - r * 1.5;
    g.save();
    g.globalAlpha = fade;
    for (let i = -3; i <= 3; i++) {
      const fx = z.x + (i / 3) * r * 0.92;
      const lean = Math.sin(now / 700 + i * 1.8) * 5;
      const hgt = r * 1.5 * (1 - Math.abs(i) * 0.09);
      thickLine(
        g,
        [
          [fx, z.y + 8],
          [fx + lean, z.y - hgt * 0.55],
          [fx - lean * 0.6, z.y - hgt],
        ],
        i % 2 ? "#2f9e44" : "#37b24d",
        10,
      );
      paint(g, ell(fx - lean * 0.6, z.y - hgt, 12, 7.4, i * 0.5), "#69db7c", OW_S);
      paint(g, ell(fx + lean + 9, z.y - hgt * 0.55, 10, 6.4, -i * 0.4), "#40c057", OW_S);
    }
    // 横藤两道
    for (const fy of [0.42, 0.78]) {
      const y = z.y - r * 1.5 * fy;
      thickLine(g, [[z.x - r, y + 8], [z.x, y - 7], [z.x + r, y + 8]], "#2b8a3e", 8);
    }
    void topY;
    g.restore();
  }
}

/** 世界树根须：逐怪捆绑，粗根盘身 + 叶尖。 */
export function drawCartoonRoots(g: G, m: Monster, now: number) {
  const grow = backOut(clamp01(m.rootBindT / 0.45));
  const baseY = m.fly ? ROAD_Y + 8 : m.y + m.r + 10;
  const topY = m.y - m.r * 0.9;
  groundPad(g, m.x, baseY, m.r * 1.5 * grow, "#8a5a2b", 0.9);
  for (let i = -1; i <= 1; i++) {
    const sx = m.x + i * m.r * 0.95;
    const sway = Math.sin(now / 560 + i * 2.1 + m.uid) * 4;
    thickLine(
      g,
      [
        [sx, baseY],
        [m.x + i * m.r * 0.55 + sway, (baseY + topY) / 2],
        [m.x - i * m.r * 0.3, topY + (baseY - topY) * (1 - grow)],
      ],
      i === 0 ? "#a98467" : "#8a5a2b",
      11,
    );
    paint(g, ell(m.x - i * m.r * 0.3, topY + (baseY - topY) * (1 - grow), 11, 7, i * 0.6), "#69db7c", OW_S);
  }
  // 横根一道勒紧
  const ly = lerp(baseY, m.y, grow * 0.8);
  thickLine(g, [[m.x - m.r * 1.25, ly + 6], [m.x, ly - 5], [m.x + m.r * 1.25, ly + 6]], "#795548", 9);
}

/**
 * 技能卡区域：藤蔓牢笼底座 / 迷雾 / 奥术箭雨 / 月蚀 / 陨星岩浆。
 * frac = 剩余比例，ageSec = 已存活秒数（与 drawZone 同口径）。
 */
export function drawCartoonZone(
  g: G, kind: string, x: number, y: number, r: number,
  frac: number, now: number, ageSec: number,
): boolean {
  const fade = clamp01(frac / 0.14);
  switch (kind) {
    case "vinecage": {
      const grow = backOut(seg(ageSec, 0, 0.45));
      groundPad(g, x, y + 8, r * grow, "#2b8a3e", 0.9 * fade);
      groundPad(g, x, y + 6, r * 0.72 * grow, "#37b24d", 0.9 * fade);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.4;
        const lx = x + Math.cos(a) * r * 0.82 * grow;
        const ly = y + 4 + Math.sin(a) * r * 0.24;
        paint(g, ell(lx, ly - 8 * grow, 13, 8, a), "#69db7c", OW_S, fade);
      }
      return true;
    }
    case "mist": {
      const grow = easeOut(seg(ageSec, 0, 0.6));
      g.save();
      g.globalAlpha = fade;
      groundPad(g, x, y + 10, r * 1.04 * grow, "#5f3dc4", 0.55);
      for (let i = 0; i < 6; i++) {
        const f = i / 5;
        const cx = x + (f - 0.5) * r * 1.5 + Math.sin(now / 900 + i * 2.2) * 12;
        const cy = y - 26 - Math.abs(f - 0.5) * -34 - (i % 3) * 17 + Math.cos(now / 760 + i) * 5;
        const rad = r * (0.34 + (i % 3) * 0.07) * grow;
        paint(g, blob(cx, cy, rad, i * 3.7, now, 0.13, 1.25, 0.78), i % 2 ? "#9775fa" : "#b197fc", OW_S, 0.88);
      }
      paint(g, blob(x, y - 8, r * 0.52 * grow, 8.8, now, 0.12, 1.5, 0.55), "#7048e8", OW_S, 0.8);
      // 幽魂眼睛眨眼
      const blink = Math.sin(now / 640) > 0.86 ? 0.15 : 1;
      for (const [ex, ey] of [[-0.42, -52], [0.3, -78], [0.58, -34]] as Array<[number, number]>) {
        for (const sd of [-1, 1])
          paint(g, ell(x + ex * r + sd * 9, y + ey, 5.4, 7 * blink), "#ffe066", OW_S * 0.7, 0.97);
      }
      g.restore();
      return true;
    }
    case "arrowrain": {
      // 地面法阵大色块 + 逐支箭从主角方向抛物线飞入（时序读 engine）
      const fadeIn = seg(ageSec, 0, 0.35);
      groundPad(g, x, y + 8, r, "#5f3dc4", 0.75 * fade * fadeIn);
      groundPad(g, x, y + 6, r * 0.7, "#9775fa", 0.8 * fade * fadeIn);
      paint(g, star4(x, y + 4, r * 0.34, now / 1400), "#e5dbff", OW_S, 0.9 * fade);
      const fromX = TOWER_X + 30;
      const fromY = 248;
      for (let i = 0; i < 30; i++) {
        const launch = ARROWRAIN_FIRST_LAUNCH_T + i * ARROWRAIN_INTERVAL_T;
        const lt = ageSec - launch;
        if (lt < 0 || lt > ARROWRAIN_FLIGHT_T + 0.34) continue;
        const tx = x + (hash(i * 7.9) - 0.5) * r * 1.55;
        const ty = y + 4 + (hash(i * 3.1) - 0.5) * 22;
        if (lt <= ARROWRAIN_FLIGHT_T) {
          const p = lt / ARROWRAIN_FLIGHT_T;
          const pos = projArc(fromX, fromY, tx, ty, p, lobLift(fromX, fromY, tx, ty) * 0.8);
          drawCartoonArrow(g, pos.x, pos.y, pos.ang, 0.62, "#9775fa", "#e5dbff");
          // 速度线
          thickLine(
            g,
            [
              [pos.x - Math.cos(pos.ang) * 44, pos.y - Math.sin(pos.ang) * 44],
              [pos.x - Math.cos(pos.ang) * 20, pos.y - Math.sin(pos.ang) * 20],
            ],
            "#d0bfff",
            4,
            0.85,
          );
        } else {
          const bt = (lt - ARROWRAIN_FLIGHT_T) / 0.34;
          paint(g, burstPath(tx, ty - 6, 17 * backOut(bt), 8, i, 0.5), "#b197fc", OW_S, (1 - bt) * fade);
          paint(g, star4(tx, ty - 16 * bt, 9, i + bt * 3), "#ffe066", OW_S * 0.6, (1 - bt) * fade);
        }
      }
      return true;
    }
    case "eclipse": {
      const grow = backOut(seg(ageSec, 0, 0.7));
      groundPad(g, x, y + 10, r * grow, "#3b2d8f", 0.92 * fade);
      groundPad(g, x, y + 8, r * 0.74 * grow, "#5f3dc4", 0.92 * fade);
      for (let i = 0; i < 8; i++) {
        const a = now / 1600 + (i / 8) * Math.PI * 2;
        paint(g, star4(x + Math.cos(a) * r * 0.86 * grow, y + 6 + Math.sin(a) * r * 0.26, 8, a), "#e5dbff", OW_S * 0.6, fade);
      }
      // 黑月盘 + 紫冕环，悬在领域上方脉动
      const moonY = y - r * 1.28 + Math.sin(now / 820) * 5;
      const moonR = r * 0.46 * grow;
      paint(g, burstPath(x, moonY, moonR * 1.34, 12, now / 2400, 0.78), "#9775fa", OW_S, fade);
      paint(g, circ(x, moonY, moonR), "#241133", OW, fade);
      paint(g, circ(x - moonR * 0.3, moonY - moonR * 0.24, moonR * 0.2), "#3b2d8f", 0, fade);
      for (let i = 0; i < 7; i++) {
        const f = (now / 2400 + hash(i * 6.1)) % 1;
        paint(
          g,
          star4(x + (hash(i * 3.3) - 0.5) * r * 1.5, moonY + f * (y - moonY), 5.4, i + f * 4),
          "#d0bfff",
          OW_S * 0.5,
          fade * Math.sin(f * Math.PI),
        );
      }
      return true;
    }
    case "burn": {
      // 陨星岩浆池：平涂熔岩 + 冒泡 + 火舌
      const grow = backOut(seg(ageSec, 0, 0.4));
      groundPad(g, x, y + 8, r * grow, "#a61e4d", 0.95 * fade);
      groundPad(g, x, y + 6, r * 0.78 * grow, "#e8590c", 0.97 * fade);
      groundPad(g, x, y + 5, r * 0.5 * grow, "#ff922b", 0.97 * fade);
      for (let i = 0; i < 6; i++) {
        const bx = x + (hash(i * 8.7 + x) - 0.5) * r * 1.2;
        const bub = 0.5 + 0.5 * Math.sin(now / 340 + i * 2.4);
        paint(g, circ(bx, y + 2, (4 + bub * 6) * grow), "#ffd23f", OW_S * 0.6, fade);
      }
      for (let i = 0; i < 4; i++) {
        const fx = x + (i - 1.5) * r * 0.36;
        const fh = (22 + Math.sin(now / 180 + i * 2.1) * 8) * grow;
        paint(g, blob(fx, y - fh * 0.4, fh * 0.52, i * 4.3, now, 0.18, 0.72, 1.3), "#ff922b", OW_S, fade);
        paint(g, blob(fx, y - fh * 0.34, fh * 0.3, i * 6.1, now, 0.16, 0.7, 1.25), "#ffd23f", OW_S * 0.7, fade);
      }
      return true;
    }
    default:
      return false;
  }
}

/** 卡通箭：粗杆 + 大箭头 + 羽毛尾。origin 为箭尖。 */
export function drawCartoonArrow(
  g: G, tipX: number, tipY: number, ang: number, scale: number,
  shaft: string, head: string, alpha = 1,
) {
  g.save();
  g.translate(tipX, tipY);
  g.rotate(ang);
  g.scale(scale, scale);
  g.globalAlpha = alpha;
  thickLine(g, [[-64, 0], [-6, 0]], shaft, 7);
  paint(g, poly([[16, 0], [-14, -13], [-6, 0], [-14, 13]]), head, OW_S);
  paint(g, poly([[-56, -3], [-76, -16], [-68, -2]]), shaft, OW_S * 0.8);
  paint(g, poly([[-56, 3], [-76, 16], [-68, 2]]), shaft, OW_S * 0.8);
  g.restore();
}

// ---------- 技能特效（16 张高级/传说 + 通用小特效） ----------

/** 法阵：粗描边双环 + 符文刻度 + 星芒，箭类/火球蓄势共用。 */
function drawCartoonArray(
  g: G, cx: number, cy: number, r: number, t: number, now: number,
  ring: string, core: string, alpha = 1,
) {
  const pop = backOut(seg(t, 0, 0.3));
  const R = r * pop;
  g.save();
  g.globalAlpha = alpha;
  g.translate(cx, cy);
  g.strokeStyle = INK;
  g.lineWidth = OW + 2;
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = ring;
  g.lineWidth = OW - 1;
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.stroke();
  g.save();
  g.rotate(now / 900);
  g.strokeStyle = INK;
  g.lineWidth = OW_S + 1.6;
  g.setLineDash([13, 10]);
  g.beginPath();
  g.arc(0, 0, R * 0.78, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = core;
  g.lineWidth = OW_S - 0.6;
  g.beginPath();
  g.arc(0, 0, R * 0.78, 0, Math.PI * 2);
  g.stroke();
  g.restore();
  g.save();
  g.rotate(-now / 1300);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    paint(g, star4(Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6, R * 0.13, a), core, OW_S * 0.6);
  }
  g.restore();
  paint(g, circ(0, 0, R * 0.3), core, OW_S);
  paint(g, star4(0, 0, R * 0.2, now / 700), "#ffffff", OW_S * 0.6);
  g.restore();
}

/** 漫画爆炸：星芒爆裂 + 果冻火团 + 碎屑 + 地面色块。 */
function drawCartoonBlast(
  g: G, x: number, y: number, r: number, bt: number, now: number, seed: number,
  colors: [string, string, string] = ["#e8590c", "#ff922b", "#ffd23f"],
) {
  const pop = backOut(seg(bt, 0, 0.32));
  const fade = 1 - seg(bt, 0.55, 1);
  groundPad(g, x, y + r * 0.34, r * 0.95 * pop, colors[0], 0.9 * fade);
  paint(g, burstPath(x, y, r * 1.28 * pop, 11, seed + bt * 0.7, 0.58), colors[0], OW, fade);
  paint(g, burstPath(x, y, r * 0.94 * pop, 9, seed + 0.4 - bt * 0.5, 0.6), colors[1], OW_S, fade);
  const sq = 1 + jelly(bt - 0.3, 0.2, 22);
  paint(g, blob(x, y, r * 0.58 * pop, seed, now, 0.14, sq, 2 - sq > 0 ? 1 / sq : 1), colors[2], OW_S, fade);
  paint(g, circ(x - r * 0.14, y - r * 0.16, r * 0.2 * pop), "#fff3bf", OW_S * 0.7, fade);
  debris(g, x, y, r * 1.15, seg(bt, 0.05, 0.95), seed, [colors[1], colors[2], "#ffffff"], 11);
}

/**
 * 技能卡一次性特效。返回 true 表示已接管（不再走贴图层）。
 * k = 生命周期比例；内部换算秒数对齐 engine 结算帧。
 */
export function drawCartoonEffect(g: G, s: BattleState, e: Effect, k: number, now: number): boolean {
  const age = k * e.dur;
  switch (e.kind) {
    case "dragonfire":
      return true; // 古龙本体绘制火焰锥
    case "burst": {
      paint(g, burstPath(e.x, e.y, (16 + k * 40) * backOut(seg(k, 0, 0.4)), 9, e.x * 0.01, 0.55), e.color, OW_S, 1 - k);
      paint(g, circ(e.x, e.y, 9 * (1 - k) + 3), "#ffffff", OW_S * 0.7, 1 - k);
      return true;
    }
    case "moonburst": {
      paint(g, burstPath(e.x, e.y, 26 * backOut(seg(k, 0, 0.45)), 8, k * 1.4, 0.42), "#74c0fc", OW_S, 1 - k);
      paint(g, circ(e.x, e.y, 10 * (1 - k * 0.5)), "#e7f5ff", OW_S * 0.8, 1 - k * 0.7);
      paint(g, circ(e.x + 4.4, e.y - 3.4, 8 * (1 - k * 0.5)), "#74c0fc", 0, (1 - k) * 0.9);
      return true;
    }
    case "star": {
      paint(g, star4(e.x, e.y, 9 * backOut(seg(k, 0, 0.4)), k * 3), "#a5d8ff", OW_S * 0.6, 1 - k);
      return true;
    }
    // ---- 打击感分档 feedback layer (2026-12-20) ----
    // Deliberately thin: a ground shockwave ring, a hit spark, a
    // charge ring. They confirm the card's own single visual
    // subject, never become a second subject over it.
    case "impactring": {
      // e.x2 = target radius. Flattened ellipse hugging the road,
      // expanding fast then easing out, white core ring inside.
      const R = (e.x2 || 120) * easeOut(seg(k, 0, 0.72));
      const alpha = 1 - seg(k, 0.35, 1);
      const prevAlpha = g.globalAlpha;
      const prevStroke = g.strokeStyle;
      const prevWidth = g.lineWidth;
      g.globalAlpha = alpha * 0.85;
      g.strokeStyle = e.color;
      g.lineWidth = 7 * (1 - k) + 2;
      g.beginPath();
      g.ellipse(e.x, e.y, Math.max(2, R), Math.max(1.5, R * 0.3), 0, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = alpha * 0.9;
      g.strokeStyle = "#ffffff";
      g.lineWidth = 3 * (1 - k) + 1;
      g.beginPath();
      g.ellipse(e.x, e.y, Math.max(2, R * 0.78), Math.max(1.5, R * 0.78 * 0.3), 0, 0, Math.PI * 2);
      g.stroke();
      // Dust ticks kicked up along the ring's front edge.
      g.globalAlpha = alpha * 0.7;
      g.fillStyle = e.color;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI - Math.PI * 0.08 + hash(e.x + i) * 0.2;
        const dx = Math.cos(a) * R * 0.96;
        const dy = -Math.abs(Math.sin(a)) * R * 0.3 - k * 14 * hash(e.y + i * 3);
        g.beginPath();
        g.arc(e.x + dx, e.y + dy, 2.6 * (1 - k) + 1, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = prevAlpha;
      g.strokeStyle = prevStroke;
      g.lineWidth = prevWidth;
      return true;
    }
    case "hitspark": {
      // Small contact spark: star core + short radiating ticks.
      // mag 2 = crit / dragon-flame contact (bigger, hotter).
      const big = (e.mag ?? 1) >= 2;
      const R = (big ? 30 : 19) * backOut(seg(k, 0, 0.35));
      paint(g, star4(e.x, e.y, R, k * 2.4 + e.x * 0.01), e.color, OW_S * 0.55, 1 - k);
      paint(g, circ(e.x, e.y, (big ? 7 : 4.5) * (1 - k * 0.5)), "#ffffff", 0, 1 - k);
      const ticks = big ? 7 : 5;
      for (let i = 0; i < ticks; i++) {
        const a = (i / ticks) * Math.PI * 2 + hash(e.x * 0.7 + i) * 0.7;
        const r0 = R * 0.55 + k * (big ? 30 : 20);
        const r1 = r0 + (big ? 13 : 9) * (1 - k);
        thickLine(
          g,
          [
            [e.x + Math.cos(a) * r0, e.y + Math.sin(a) * r0 * 0.8],
            [e.x + Math.cos(a) * r1, e.y + Math.sin(a) * r1 * 0.8],
          ],
          e.color,
          big ? 4 : 3,
          (1 - k) * 0.9,
        );
      }
      return true;
    }
    case "chargering": {
      // Cast wind-up at the staff orb: ticks and motes converge
      // inward, ring contracts and brightens. mag 2 = legendary.
      const legendary = (e.mag ?? 1) >= 2;
      const R0 = legendary ? 64 : 44;
      const R = R0 * (1.25 - 0.55 * easeOut(k));
      const alpha = Math.sin(Math.min(1, k) * Math.PI);
      const prevAlpha = g.globalAlpha;
      const prevStroke = g.strokeStyle;
      const prevWidth = g.lineWidth;
      g.globalAlpha = alpha * 0.9;
      g.strokeStyle = e.color;
      g.lineWidth = legendary ? 5 : 3.5;
      g.beginPath();
      g.arc(e.x, e.y, R, now / 240, now / 240 + Math.PI * 1.55);
      g.stroke();
      g.strokeStyle = "#ffffff";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(e.x, e.y, R * 0.8, -now / 300, -now / 300 + Math.PI * 1.2);
      g.stroke();
      g.fillStyle = e.color;
      const motes = legendary ? 10 : 7;
      for (let i = 0; i < motes; i++) {
        const a = (i / motes) * Math.PI * 2 + now / 420 + i;
        const rr2 = R * (1.5 - 0.75 * easeOut(k)) * (0.85 + hash(i * 7.3) * 0.3);
        g.globalAlpha = alpha * (0.45 + 0.55 * k);
        g.beginPath();
        g.arc(e.x + Math.cos(a) * rr2, e.y + Math.sin(a) * rr2, legendary ? 3.4 : 2.6, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = prevAlpha;
      g.strokeStyle = prevStroke;
      g.lineWidth = prevWidth;
      return true;
    }
    case "beam": {
      thickLine(g, [[e.x, e.y], [e.x2, e.y2]], e.color, 6, 1 - k);
      paint(g, star4(e.x2, e.y2, 13 * (1 - k * 0.5), now / 300), "#ffffff", OW_S * 0.7, 1 - k);
      return true;
    }
    case "frostburst": {
      const pop = backOut(seg(k, 0, 0.4));
      groundPad(g, e.x, e.y + 8, 52 * pop, "#74c0fc", 0.85 * (1 - k * 0.6));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const sx = e.x + Math.cos(a) * 30 * pop;
        paint(
          g,
          poly([[sx - 9, e.y + 6], [sx, e.y - (34 + (i % 3) * 13) * pop], [sx + 9, e.y + 6]]),
          i % 2 ? "#a5d8ff" : "#d0ebff",
          OW_S,
          1 - k * 0.75,
        );
      }
      paint(g, star4(e.x, e.y - 30 * pop, 15 * pop, now / 600), "#e7f5ff", OW_S * 0.8, 1 - k);
      return true;
    }
    case "fireball": {
      // 爆裂火球：法阵蓄势（0-0.52s）→ 抛物线飞（-1.12s 落地）→ 爆炸
      const rk = e.mag ?? 1;
      const arrayX = e.x + 6;
      const arrayY = e.y - 66;
      if (age < FIREBALL_LAUNCH_T + 0.16) {
        const fade = 1 - seg(age, FIREBALL_LAUNCH_T, FIREBALL_LAUNCH_T + 0.16);
        drawCartoonArray(g, arrayX, arrayY, 52 + rk * 4, age, now, "#e8590c", "#ffd23f", fade);
      }
      if (age < FIREBALL_LAUNCH_T) {
        const condense = backOut(seg(age, 0.22, FIREBALL_LAUNCH_T));
        const squash = 1 + Math.sin(now / 90) * 0.06;
        paint(g, blob(arrayX, arrayY, 25 * condense, 3.3, now, 0.13, squash, 1 / squash), "#ff922b", OW);
        paint(g, blob(arrayX, arrayY, 15 * condense, 6.1, now, 0.12), "#ffd23f", OW_S);
        paint(g, circ(arrayX - 6, arrayY - 7, 6 * condense), "#fff3bf", OW_S * 0.6);
      } else if (age < FIREBALL_FLY_T) {
        const p = (age - FIREBALL_LAUNCH_T) / (FIREBALL_FLY_T - FIREBALL_LAUNCH_T);
        const pos = projArc(arrayX, arrayY, e.x2, e.y2, p, lobLift(arrayX, arrayY, e.x2, e.y2));
        // 残影火团
        for (let i = 1; i <= 3; i++) {
          const tp = projArc(arrayX, arrayY, e.x2, e.y2, Math.max(0, p - i * 0.045), lobLift(arrayX, arrayY, e.x2, e.y2));
          paint(g, blob(tp.x, tp.y, 24 - i * 5, i * 2.2, now, 0.15), "#ff922b", OW_S, 0.5 - i * 0.13);
        }
        const stretch = 1.18;
        g.save();
        g.translate(pos.x, pos.y);
        g.rotate(pos.ang);
        paint(g, blob(0, 0, 27, 3.3, now, 0.14, stretch, 1 / stretch), "#e8590c", OW);
        paint(g, blob(3, 0, 18, 6.1, now, 0.13, stretch, 1 / stretch), "#ff922b", OW_S);
        paint(g, blob(7, -2, 10, 8.4, now, 0.1), "#ffd23f", OW_S * 0.8);
        paint(g, circ(11, -6, 4.6), "#fff3bf", 0);
        g.restore();
        thickLine(
          g,
          [
            [pos.x - Math.cos(pos.ang) * 76, pos.y - Math.sin(pos.ang) * 76 - 12],
            [pos.x - Math.cos(pos.ang) * 40, pos.y - Math.sin(pos.ang) * 40 - 6],
          ],
          "#ffd8a8",
          5,
          0.9,
        );
      } else {
        const bt = seg(age, FIREBALL_FLY_T, e.dur);
        drawCartoonBlast(g, e.x2, e.y2 - 16, (64 + rk * 7) * 1.18, bt, now, 5.5);
      }
      return true;
    }
    case "lightning": {
      if (e.mag !== undefined) return false; // 普通卡闪电箭走 normalFx
      // 雷电连锁：粗锯齿电链生长命中（0.22s 到达）+ 星芒电爆
      const grow = easeOut(seg(age, 0, 0.22));
      const fade = 1 - seg(age, 0.55, e.dur);
      const segs = 7;
      const roll = Math.floor(now / 70);
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= segs; i++) {
        const f = (i / segs) * grow;
        const off =
          i === 0 || i === segs
            ? 0
            : Math.sin(e.x * 1.7 + i * 12.9898 + roll * 3.7) * 17 * (1 - Math.abs(f - 0.5));
        const dx = e.x2 - e.x;
        const dy = e.y2 - e.y;
        const dist = Math.hypot(dx, dy) || 1;
        pts.push([e.x + dx * f + (-dy / dist) * off, e.y + dy * f + (dx / dist) * off]);
      }
      thickLine(g, pts, "#9775fa", 9, fade);
      thickLine(g, pts, "#e5dbff", 3.6, fade);
      if (grow >= 1) {
        paint(g, burstPath(e.x2, e.y2, 30 * backOut(seg(age, 0.22, 0.42)), 9, roll, 0.5), "#b197fc", OW_S, fade);
        paint(g, circ(e.x2, e.y2, 11), "#ffffff", OW_S * 0.8, fade);
        paint(g, star4(e.x2, e.y2 - 26, 11, now / 240), "#ffe066", OW_S * 0.7, fade);
      }
      return true;
    }
    case "holychain": {
      // 圣光锁链：地面法阵成形 → 五条金链从地面伸出锁住（0.62s）
      const tx = e.x2;
      const ty = e.y2;
      const form = backOut(seg(age, 0, 0.34));
      const fade = 1 - seg(age, e.dur - 0.3, e.dur);
      g.save();
      g.globalAlpha = fade;
      groundPad(g, e.x, e.y + 8, 58 * form, "#f59f00", 0.9);
      groundPad(g, e.x, e.y + 6, 40 * form, "#ffd23f", 0.95);
      paint(g, star4(e.x, e.y + 4, 19 * form, now / 1200), "#fff3bf", OW_S);
      const bind = easeOut(seg(age, 0.2, HOLYCHAIN_BIND_T));
      const anchors: Array<[number, number]> = [
        [e.x - 52, e.y + 4],
        [e.x + 52, e.y + 4],
        [e.x - 30, e.y - 6],
        [e.x + 30, e.y - 6],
        [e.x, e.y + 12],
      ];
      const wraps: Array<[number, number]> = [
        [tx - 16, ty - 18],
        [tx + 16, ty - 18],
        [tx - 20, ty + 8],
        [tx + 20, ty + 8],
        [tx, ty - 34],
      ];
      anchors.forEach(([ax, ay], i) => {
        const stagger = seg(bind, i * 0.07, 0.72 + i * 0.07);
        const [wx, wy] = wraps[i]!;
        const hx = lerp(ax, wx, stagger);
        const hy = lerp(ay, wy, stagger) - Math.sin(stagger * Math.PI) * 16;
        const midX = (ax + hx) / 2 + (i - 2) * 7;
        const midY = (ay + hy) / 2 + 12;
        thickLine(g, [[ax, ay], [midX, midY], [hx, hy]], "#fab005", 7);
        // 链节
        for (let li = 1; li < 5; li++) {
          const f = li / 5;
          const lx = lerp(lerp(ax, midX, f), lerp(midX, hx, f), f);
          const ly = lerp(lerp(ay, midY, f), lerp(midY, hy, f), f);
          paint(g, circ(lx, ly, 5), "#ffd23f", OW_S * 0.7);
        }
        if (stagger >= 1) paint(g, circ(wx, wy, 8), "#ffe066", OW_S);
      });
      if (bind >= 1) {
        // 勒紧横链 + 符文星环绕
        thickLine(g, [[tx - 26, ty - 6], [tx, ty + 4], [tx + 26, ty - 6]], "#fab005", 8);
        for (let i = 0; i < 6; i++) {
          const a = now / 900 + (i / 6) * Math.PI * 2;
          paint(g, star4(tx + Math.cos(a) * 42, ty - 12 + Math.sin(a) * 30, 8, a), "#ffd23f", OW_S * 0.6);
        }
      }
      g.restore();
      return true;
    }
    case "piercecircle": {
      const fade = 1 - seg(age, 0.95, e.dur);
      drawCartoonArray(g, e.x, e.y, 56, age, now, "#4dabf7", "#a5d8ff", fade);
      return true;
    }
    case "pierce": {
      // 精灵贯穿箭：法阵内凝聚前移 → 后拉蓄势 → 射出贯穿
      const arrow = e.mag ?? 0;
      const launchT = PIERCE_DRAW_T + arrow * PIERCE_STAGGER_T;
      const restX = e.x;
      const restY = e.y;
      if (age < launchT) {
        const drawP = seg(age, arrow * PIERCE_STAGGER_T, launchT);
        const tipX = restX + PIERCE_NOCK_FWD + 56 - smooth(drawP) * PIERCE_PULL + Math.sin(now / 60) * drawP * 1.6;
        drawCartoonArrow(g, tipX, restY, 0, 0.9, "#4dabf7", "#d0ebff", seg(age, arrow * PIERCE_STAGGER_T, arrow * PIERCE_STAGGER_T + 0.12));
        // 蓄势速度线向后
        if (drawP > 0.4)
          for (let i = -1; i <= 1; i++)
            thickLine(g, [[tipX - 84, restY + i * 13], [tipX - 58, restY + i * 13]], "#a5d8ff", 4, drawP * 0.9);
      } else {
        const p = seg(age, launchT, launchT + PIERCE_TRAVEL_T);
        const launchX = restX + PIERCE_NOCK_FWD - PIERCE_PULL + 56;
        const tipX = lerp(launchX, W + 130, p);
        const tipY = lerp(restY, e.y2, p) - Math.sin(p * Math.PI) * 12;
        for (let i = 1; i <= 3; i++)
          paint(g, star4(tipX - 66 - i * 30, tipY + Math.sin(now / 160 + i * 2) * 6, 10 - i * 2, now / 300 + i), "#a5d8ff", OW_S * 0.6, 0.85 - i * 0.2);
        drawCartoonArrow(g, tipX, tipY, 0.02, 0.95, "#4dabf7", "#e7f5ff");
      }
      return true;
    }
    case "doomarrow": {
      // 终焉之箭：巨型法阵蓄势 0.34s → 巨箭真实位移贯穿全屏
      const arrayX = e.x + 44;
      const arrayY = e.y;
      if (age < DOOM_CHARGE_T + 0.22) {
        const fade = 1 - seg(age, DOOM_CHARGE_T, DOOM_CHARGE_T + 0.22);
        // 无全屏压暗（2026-12-18 用户：释放开始屏幕暗一下，去掉）：
        // 蓄势只画法阵本身，画面亮度不变。
        drawCartoonArray(g, arrayX, arrayY, 88, age, now, "#845ef7", "#d0bfff", fade);
      }
      if (age < DOOM_CHARGE_T) {
        const condense = backOut(seg(age, 0.06, DOOM_CHARGE_T));
        const pull = smooth(seg(age, 0.16, DOOM_CHARGE_T)) * 34;
        const tipX = e.x + DOOM_TIP_START_OFF - pull;
        g.save();
        g.globalAlpha = condense;
        drawCartoonArrow(g, tipX, e.y, 0, 1.9 * condense, "#5f3dc4", "#e5dbff");
        paint(g, circ(tipX - 96 * condense, e.y, 15 * condense), "#9775fa", OW_S);
        paint(g, star4(tipX - 96 * condense, e.y, 22 * condense, now / 500), "#d0bfff", OW_S * 0.7, 0.9);
        g.restore();
      } else {
        const p = seg(age, DOOM_CHARGE_T, DOOM_CHARGE_T + DOOM_TRAVEL_T);
        const tipX = lerp(e.x + DOOM_TIP_START_OFF, DOOM_TIP_END_X, p);
        const tipY = lerp(e.y, e.y2, p) - Math.sin(p * Math.PI) * 16;
        // 月光带拖尾
        thickLine(g, [[tipX - 300, tipY + 14], [tipX - 90, tipY + 4]], "#9775fa", 17, 0.55);
        thickLine(g, [[tipX - 260, tipY - 12], [tipX - 84, tipY - 3]], "#d0bfff", 10, 0.7);
        for (let i = 0; i < 5; i++)
          paint(g, star4(tipX - 110 - i * 52, tipY + Math.sin(now / 180 + i * 1.9) * 15, 13 - i * 1.6, now / 340 + i), "#e5dbff", OW_S * 0.7, 0.95 - i * 0.15);
        drawCartoonArrow(g, tipX, tipY, 0.015, 1.9, "#5f3dc4", "#f3f0ff");
        paint(g, circ(tipX - 178, tipY, 17), "#9775fa", OW_S);
        paint(g, star4(tipX - 178, tipY, 25, now / 420), "#d0bfff", OW_S * 0.8, 0.95);
      }
      return true;
    }
    case "doomburst": {
      const pop = backOut(seg(k, 0, 0.35));
      paint(g, burstPath(e.x, e.y, 44 * pop, 10, k * 2.2, 0.5), "#9775fa", OW, 1 - k);
      paint(g, burstPath(e.x, e.y, 28 * pop, 8, -k * 1.6, 0.55), "#d0bfff", OW_S, 1 - k);
      paint(g, circ(e.x, e.y, 12 * pop), "#ffffff", OW_S * 0.8, 1 - k);
      debris(g, e.x, e.y, 52, seg(k, 0.05, 1), 7.7, ["#b197fc", "#e5dbff", "#ffe066"], 9);
      return true;
    }
    case "timecircle": {
      // 时间停滞：金色大时钟法阵砸落（0.67s 冻结）+ 停滞波
      const slam = backOut(seg(age, 0.18, TIMESTOP_FORM_T));
      const fade = 1 - seg(age, e.dur - 0.45, e.dur);
      const cx = e.x;
      const cy = e.y - (1 - slam) * 130;
      const R = 150 * (0.55 + slam * 0.45);
      g.save();
      g.globalAlpha = fade;
      // 停滞波环扩散
      const waveP = seg(age, TIMESTOP_FORM_T - 0.12, TIMESTOP_FORM_T + 0.55);
      if (waveP > 0 && waveP < 1) {
        g.save();
        g.strokeStyle = INK;
        g.lineWidth = 11;
        g.globalAlpha = fade * (1 - waveP) * 0.85;
        g.beginPath();
        g.ellipse(cx, ROAD_Y + 8, 120 + waveP * 620, 26 + waveP * 90, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = "#ffd23f";
        g.lineWidth = 6;
        g.beginPath();
        g.ellipse(cx, ROAD_Y + 8, 120 + waveP * 620, 26 + waveP * 90, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      paint(g, circ(cx, cy, R), "#fff3bf", OW + 1);
      paint(g, circ(cx, cy, R * 0.84), "#ffe8a3", OW_S);
      // 刻度
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const big = i % 3 === 0;
        thickLine(
          g,
          [
            [cx + Math.cos(a) * R * (big ? 0.66 : 0.73), cy + Math.sin(a) * R * (big ? 0.66 : 0.73)],
            [cx + Math.cos(a) * R * 0.8, cy + Math.sin(a) * R * 0.8],
          ],
          "#e8590c",
          big ? 8 : 5,
        );
      }
      // 齿轮外环
      g.save();
      g.translate(cx, cy);
      g.rotate(now / 5200);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        paint(g, rr(Math.cos(a) * R - 11, Math.sin(a) * R - 11, 22, 22, 6), "#fab005", OW_S);
      }
      g.restore();
      // 指针：砸落后近停、缓慢爬
      const stopped = seg(age, TIMESTOP_FORM_T, TIMESTOP_FORM_T + 0.2);
      const minuteA = -Math.PI / 2 + (1 - stopped) * age * 7 + stopped * (0.5 + age * 0.06);
      const hourA = -Math.PI / 2 + 2.1 + (1 - stopped) * age * 1.4;
      thickLine(g, [[cx, cy], [cx + Math.cos(hourA) * R * 0.44, cy + Math.sin(hourA) * R * 0.44]], INK, 11);
      thickLine(g, [[cx, cy], [cx + Math.cos(minuteA) * R * 0.66, cy + Math.sin(minuteA) * R * 0.66]], "#e8590c", 8);
      paint(g, circ(cx, cy, 14), "#ffd23f", OW_S);
      paint(g, star4(cx, cy, 10, now / 800), "#ffffff", OW_S * 0.6);
      g.restore();
      return true;
    }
    case "hellgate": {
      // 放逐之门：卡通地狱门立在目标旁地面，锁链钩爪拖怪入门
      const gateX = e.x;
      const groundY = e.y;
      const targetUid = e.x2;
      const target = s.monsters.find((m) => m.uid === targetUid);
      const openP = backOut(seg(age, 0, 0.42));
      const closeP = 1 - seg(age, e.dur - 0.34, e.dur);
      const wHalf = 52 * openP * Math.max(0.25, closeP);
      const gateH = 168 * openP;
      const fade = clamp01(closeP + 0.2);
      g.save();
      g.globalAlpha = fade;
      groundPad(g, gateX, groundY + 10, 74 * openP, "#862e2e", 0.92);
      // 门框双柱 + 拱顶恶魔脸
      paint(g, rr(gateX - wHalf - 17, groundY - gateH + 34, 30, gateH - 26, 10), "#343a40", OW);
      paint(g, rr(gateX + wHalf - 13, groundY - gateH + 34, 30, gateH - 26, 10), "#343a40", OW);
      for (const sd of [-1, 1])
        for (let i = 0; i < 3; i++)
          thickLine(g, [[gateX + sd * wHalf - 12, groundY - gateH + 76 + i * 42], [gateX + sd * wHalf + 12, groundY - gateH + 70 + i * 42]], "#ff6b35", 4);
      paint(g, blob(gateX, groundY - gateH + 26, 40 * openP, 6.6, now, 0.05, 1.35, 0.8), "#343a40", OW);
      paint(g, poly([[gateX - 34, groundY - gateH + 8], [gateX - 52, groundY - gateH - 24], [gateX - 14, groundY - gateH - 2]]), "#ffd23f", OW_S);
      paint(g, poly([[gateX + 34, groundY - gateH + 8], [gateX + 52, groundY - gateH - 24], [gateX + 14, groundY - gateH - 2]]), "#ffd23f", OW_S);
      for (const sd of [-1, 1]) paint(g, ell(gateX + sd * 17, groundY - gateH + 22, 6.4, 8), "#fa5252", OW_S * 0.7);
      paint(g, ell(gateX, groundY - gateH + 40, 13, 7), "#862e2e", OW_S * 0.8);
      // 门内漩涡
      const vortex = new Path2D();
      vortex.moveTo(gateX - wHalf, groundY + 6);
      vortex.lineTo(gateX - wHalf, groundY - gateH + 52);
      vortex.quadraticCurveTo(gateX, groundY - gateH + 8, gateX + wHalf, groundY - gateH + 52);
      vortex.lineTo(gateX + wHalf, groundY + 6);
      vortex.closePath();
      paint(g, vortex, "#2c1a4d", OW);
      g.save();
      g.clip(vortex);
      for (let i = 0; i < 3; i++) {
        g.save();
        g.translate(gateX, groundY - gateH * 0.44);
        g.rotate(-now / 620 + i * 2.1);
        g.strokeStyle = i % 2 ? "#9775fa" : "#fa5252";
        g.lineWidth = 10 - i * 2.4;
        g.lineCap = "round";
        g.beginPath();
        g.arc(0, 0, 16 + i * 15, 0, Math.PI * 1.35);
        g.stroke();
        g.restore();
      }
      paint(g, blob(gateX, groundY - 18, 30, 9.4, now, 0.16, 1.3, 0.66), "#e8590c", OW_S, 0.95);
      paint(g, blob(gateX, groundY - 14, 18, 4.1, now, 0.15, 1.25, 0.62), "#ffd23f", OW_S * 0.8, 0.95);
      g.restore();
      // 锁链钩爪飞向目标并拖拽
      if (target && !target.dead) {
        const chainP = easeOut(seg(age, 0.3, 0.78));
        for (let cIdx = -1; cIdx <= 1; cIdx++) {
          const sx = gateX + cIdx * 14;
          const sy = groundY - gateH * 0.46 + cIdx * 9;
          const txp = target.x + cIdx * 9;
          const typ = target.y - 8 + cIdx * 13;
          const hx = lerp(sx, txp, chainP);
          const hy = lerp(sy, typ, chainP) - Math.sin(chainP * Math.PI) * 22;
          const midX = (sx + hx) / 2;
          const midY = (sy + hy) / 2 + 18 + Math.sin(now / 90 + cIdx * 2) * 3;
          thickLine(g, [[sx, sy], [midX, midY], [hx, hy]], "#868e96", 6.4);
          for (let li = 1; li < 6; li++) {
            const f = li / 6;
            const lx = lerp(lerp(sx, midX, f), lerp(midX, hx, f), f);
            const ly = lerp(lerp(sy, midY, f), lerp(midY, hy, f), f);
            paint(g, circ(lx, ly, 4.6), "#ced4da", OW_S * 0.6);
          }
          // 钩爪
          g.save();
          g.translate(hx, hy);
          g.rotate(Math.atan2(typ - sy, txp - sx));
          for (let claw = -1; claw <= 1; claw++)
            paint(g, poly([[0, claw * 5], [19, claw * 11], [7, claw * 3]]), "#e9ecef", OW_S * 0.8);
          paint(g, circ(0, 0, 6.4), "#495057", OW_S * 0.8);
          g.restore();
        }
      }
      // 火星喷出
      debris(g, gateX, groundY - 26, 58, (now / 1400) % 1, 3.9, ["#ff922b", "#ffd23f", "#fa5252"], 8, 0.8);
      g.restore();
      return true;
    }
    case "meteor": {
      // 陨星坠落：五颗各自轨迹/落点（METEOR_FALLS），落地才爆
      METEOR_FALLS.forEach((fall, i) => {
        const ix = METEOR_IMPACT_XS[i] ?? e.x;
        const landY = ROAD_Y + 8;
        const local = age - fall.delay;
        if (local < 0) return;
        const fallDur = fall.landT - fall.delay;
        if (local < fallDur) {
          const p = Math.pow(clamp01(local / fallDur), fall.ease * 0.62);
          const sx = ix - fall.back;
          const sy = fall.topY;
          const x = lerp(sx, ix, p);
          const y = lerp(sy, landY - 14, p);
          const ang = Math.atan2(landY - sy, fall.back);
          // 火焰尾
          for (let ti = 1; ti <= 3; ti++) {
            const txp = x - Math.cos(ang) * ti * 34;
            const typ = y - Math.sin(ang) * ti * 34;
            paint(g, blob(txp, typ, (25 - ti * 5) * fall.size, i * 3 + ti, now, 0.16), ti === 1 ? "#ff922b" : "#e8590c", OW_S, 0.75 - ti * 0.17);
          }
          // 岩体大块（翻滚）
          g.save();
          g.translate(x, y);
          g.rotate(now / 260 + i * 1.7);
          paint(g, blob(0, 0, 27 * fall.size, i * 5.1, now, 0.17), "#862e2e", OW);
          paint(g, blob(-4, -4, 17 * fall.size, i * 7.3, now, 0.15), "#c92a2a", OW_S);
          paint(g, circ(-9, -8, 6), "#ff922b", OW_S * 0.7);
          paint(g, circ(8, 6, 5), "#ffd23f", OW_S * 0.6);
          thickLine(g, [[-14, 8], [-2, 2], [6, 12]], "#ffd23f", 4);
          g.restore();
        } else {
          const bt = seg(local, fallDur, fallDur + 1.15);
          if (bt < 1) drawCartoonBlast(g, ix, landY - 18, 62 * fall.size, bt, now, i * 4.7);
        }
      });
      return true;
    }
    case "judgment": {
      // 圣光审判：巨剑坠落（下落只有剑）→ 0.71s 插地 → 全屏审判
      const plantT = 0.71;
      const cx = e.x;
      const groundY = ROAD_Y + 10;
      const swordH = 300;
      let tipY: number;
      if (age < plantT) {
        const p = Math.pow(seg(age, 0.08, plantT), 1.9);
        tipY = lerp(-swordH * 0.4, groundY, p);
      } else {
        tipY = groundY + jelly(age - plantT, 5, 30);
      }
      const fade = 1 - seg(age, e.dur - 0.4, e.dur);
      g.save();
      g.globalAlpha = fade;
      if (age >= plantT) {
        const bt = seg(age, plantT, plantT + 0.85);
        // 全屏圣光焰带 + 冲击环 + 光柱
        groundPad(g, cx, groundY + 6, 560 * backOut(seg(bt, 0, 0.4)), "#f59f00", 0.55 * (1 - bt * 0.6));
        groundPad(g, cx, groundY + 4, 430 * backOut(seg(bt, 0, 0.45)), "#ffd23f", 0.7 * (1 - bt * 0.55));
        paint(g, poly([[cx - 56, groundY], [cx - 30, -150], [cx + 30, -150], [cx + 56, groundY]]), "#fff3bf", 0, 0.5 * (1 - bt));
        drawCartoonBlast(g, cx, groundY - 22, 96, bt, now, 8.8, ["#f59f00", "#ffd23f", "#fff3bf"]);
        for (let i = 0; i < 7; i++) {
          const fx = cx + (i - 3) * 128 + Math.sin(now / 300 + i) * 6;
          const fh = (54 + (i % 3) * 22) * (1 - bt * 0.5);
          paint(g, blob(fx, groundY - fh * 0.36, fh * 0.5, i * 3.9, now, 0.16, 0.7, 1.3), "#ffd23f", OW_S, 0.92 * (1 - bt * 0.7));
        }
        // 白羽毛大块飘落
        for (let i = 0; i < 8; i++) {
          const f = seg(bt, hash(i * 3.7) * 0.4, 1);
          const fx = cx + (hash(i * 7.9) - 0.5) * 560 + Math.sin(now / 500 + i * 2) * 14;
          const fy = lerp(40, groundY - 12, f);
          paint(g, ell(fx, fy, 13, 6.4, Math.sin(now / 420 + i) * 0.8), "#ffffff", OW_S * 0.7, (1 - f * 0.6) * fade);
        }
      }
      // 巨剑本体
      const topY = tipY - swordH;
      paint(g, poly([[cx - 17, topY + 62], [cx + 17, topY + 62], [cx + 11, tipY - 44], [cx, tipY], [cx - 11, tipY - 44]]), "#e7f5ff", OW);
      paint(g, poly([[cx, topY + 62], [cx + 17, topY + 62], [cx + 11, tipY - 44], [cx, tipY]]), "#a5d8ff", 0, 0.9);
      thickLine(g, [[cx, topY + 70], [cx, tipY - 40]], "#74c0fc", 5);
      paint(g, rr(cx - 52, topY + 44, 104, 20, 9), "#ffd23f", OW);
      paint(g, circ(cx - 52, topY + 54, 11), "#fab005", OW_S);
      paint(g, circ(cx + 52, topY + 54, 11), "#fab005", OW_S);
      thickLine(g, [[cx, topY + 44], [cx, topY + 8]], "#8a5a2b", 15);
      paint(g, circ(cx, topY + 2, 14), "#ffd23f", OW_S);
      paint(g, star4(cx, topY + 2, 10, now / 700), "#ffffff", OW_S * 0.6);
      g.restore();
      return true;
    }
    case "doomburst": {
      // 终焉之箭命中爆点（2026-12-18 卡顿优化）：原先落到旧贴图
      // 层，会在战斗中触发整套序列帧下载解码，且与全游戏 B 风
      // 不一致；改卡通月光爆裂，与箭体同色系。
      const sc = 1 + 0.15 * ((e.x2 || 1) - 1);
      drawCartoonBlast(g, e.x, e.y, 58 * sc, k, now, 7.7, ["#3b5bdb", "#74c0fc", "#d0ebff"]);
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.55;
        const d = (26 + k * 62) * sc;
        paint(
          g,
          star4(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, (11 - k * 5) * sc, now / 260 + i),
          "#e7f5ff",
          OW_S * 0.7,
          1 - k,
        );
      }
      return true;
    }
    default:
      return false;
  }
}

/** 平 A 弹道：卡通月光球（粗描边蓝球 + 星芒环绕）。 */
export function drawCartoonProjectile(
  g: G, x: number, y: number, hostile: boolean, kind: string, now: number,
) {
  if (hostile) {
    if (kind === "fire") {
      paint(g, blob(x, y, 10, x * 0.1, now, 0.16), "#ff922b", OW_S);
      paint(g, blob(x, y, 5.6, x * 0.2, now, 0.14), "#ffd23f", OW_S * 0.7);
    } else if (kind === "starburst") {
      // 星渊魔君的星核弹：紫焰星核 + 拖尾星芒
      paint(g, circ(x + 12, y, 9), "#c084fc", 0, 0.4);
      paint(g, blob(x, y, 11, x * 0.12, now, 0.14), "#9333ea", OW_S);
      paint(g, star4(x, y, 8, -now / 240), "#f5d0fe", OW_S * 0.7);
      paint(g, circ(x - 3, y - 3, 3), "#ffffff", 0);
      paint(g, star4(x + 20, y + Math.sin(now / 120) * 3, 5, now / 300), "#e9d5ff", OW_S * 0.5, 0.9);
    } else if (kind === "blood") {
      paint(g, blob(x, y, 8, x * 0.1, now, 0.1, 0.85, 1.15), "#fa5252", OW_S);
      paint(g, circ(x - 2.4, y - 2.4, 2.6), "#ffc9c9", 0);
    } else {
      thickLine(g, [[x - 7, y - 5], [x + 7, y + 5]], "#ffffff", 6);
      paint(g, circ(x - 9, y - 7, 4.6), "#f1f3f5", OW_S * 0.7);
      paint(g, circ(x + 9, y + 7, 4.6), "#f1f3f5", OW_S * 0.7);
    }
    return;
  }
  for (let i = 0; i < 3; i++) {
    const a = now / 240 + (i * Math.PI * 2) / 3;
    paint(g, star4(x + Math.cos(a) * 14, y + Math.sin(a) * 14, 6, a), "#a5d8ff", OW_S * 0.6);
  }
  paint(g, circ(x, y, 10), "#4dabf7", OW_S);
  paint(g, circ(x - 3.4, y - 3.4, 4.2), "#d0ebff", OW_S * 0.6);
  paint(g, circ(x + 3.6, y + 2.6, 4.6), "#e7f5ff", 0);
  paint(g, circ(x + 5.6, y + 1.2, 4), "#4dabf7", 0);
}
