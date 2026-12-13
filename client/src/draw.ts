// Canvas rendering for the battle: painted gothic background, the
// moonlight elf mage (A 月光精灵法师） standing ON the cobblestone
// road beside the tall moonstone tower at the left edge — the same
// road surface the monsters walk, exactly as in the user's
// reference image — and every monster drawn from the actual
// model-sheet artwork the user selected (see ./sprites.ts) — no
// hand-drawn approximations. The elf is a strict side profile and
// attacks by blending to a registered casting frame in which only
// her staff arm moves — her body never leans or shifts.

import { H, ROAD_Y, TOWER_X, W, type BattleState, type DemonGear, type Effect, type Monster } from "./engine";
import {
BAT_DOWN_URL,
ELF_SIDE_CAST_URL,
ELF_SIDE_URL,
SPRITE_URLS,
TERRACE_URL,
THROWER_THROW_URL,
TOWER_TALL_URL,
TOWER_TERRACE_URL,
WALK_FRAME_B,
} from "./sprites";
import { FX_URLS } from "./fxSprites";

const imgCache = new Map<string, HTMLImageElement>();

function spriteImage(url: string): HTMLImageElement {
  let img = imgCache.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    imgCache.set(url, img);
  }
  return img;
}

function imgReady(img: HTMLImageElement): boolean {
  return img.complete && img.naturalWidth > 0;
}

// Warm the cache for every battle sprite as soon as this module loads
// (the app bundle pulls it in with the first screen), so the elf, the
// tower and the monsters never pop in mid-battle while their PNGs are
// still downloading or decoding.
for (const url of [
  TERRACE_URL,
  TOWER_TERRACE_URL,
  TOWER_TALL_URL,
  ELF_SIDE_URL,
  ELF_SIDE_CAST_URL,
  BAT_DOWN_URL,
  THROWER_THROW_URL,
  ...Object.values(SPRITE_URLS),
  ...Object.values(WALK_FRAME_B),
  ...Object.values(FX_URLS),
]) {
  spriteImage(url);
}

// ---------- card VFX sprites (see ./fxSprites.ts) ----------
// Every card's release visual is now the artwork the user picked from
// the effect-option sheets, played as an animated sprite: pop-in
// scale, an attack/decay alpha envelope, rotation / drift / trails and
// particle accents — no more line-and-circle stand-ins.

// Alpha envelope over an effect's life k∈[0,1]: fast attack, long
// luminous body, soft decay.
function fxEnv(k: number): number {
  return Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, k))), 0.62);
}

// Draws a named FX sprite centred at (cx, cy). Returns false when the
// image has not decoded yet (callers fall back to the legacy drawing).
function fxSprite(
  g: CanvasRenderingContext2D,
  name: string,
  cx: number,
  cy: number,
  w: number,
  h: number,
  alpha: number,
  rot = 0,
  comp?: GlobalCompositeOperation,
): boolean {
  const url = FX_URLS[name];
  if (!url) return false;
  const img = spriteImage(url);
  if (!imgReady(img)) return false;
  g.save();
  g.globalAlpha = Math.min(1, Math.max(0, alpha));
  if (comp) g.globalCompositeOperation = comp;
  g.translate(cx, cy);
  if (rot) g.rotate(rot);
  g.drawImage(img, -w / 2, -h / 2, w, h);
  g.restore();
  return true;
}

// Same, but anchored by the sprite's bottom edge (ground plants:
// cages, vines, roots, drips).
function fxSpriteB(
  g: CanvasRenderingContext2D,
  name: string,
  cx: number,
  bottomY: number,
  w: number,
  h: number,
  alpha: number,
  rot = 0,
): boolean {
  return fxSprite(g, name, cx, bottomY - h / 2, w, h, alpha, rot);
}

// A soft radial glow disc in a card's element colour, used under the
// sprite as light spill on the road.
function fxGlow(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  const grad = g.createRadialGradient(x, y, 1, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, color.length === 7 && color.startsWith("#") ? color + "00" : color);
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

// ---------- dynamic layers over the selected artwork ----------
// The card artwork itself never changes (it is the exact art the user
// picked); what makes it DYNAMIC is layered motion around and inside
// it: growth reveals clipped from the ground, continuous rotation,
// looping particle streams, blinking, tightening pulses. Every helper
// below is phase-driven by `now` and seeded deterministically, so a
// particle field keeps the same layout frame to frame and only its
// phase advances — motion, never jitter.

// Stable pseudo-random in [0, 1) from an integer-ish seed.
function fxHash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// ---------- four-beat timing toolkit (2026-12-13 rework) ----------
// Every card effect is staged in four beats — 起势 (gather), 过程
// (travel / formation), 命中 (impact), 消散 (dissipation) — and each
// beat gets its OWN layer below, so no effect is ever one picture
// riding a scale/alpha envelope: the gather pulls real particles
// inward along spirals, the impact throws ballistic shards that arc
// and fall, and the dissipation is those same particles dying on
// their own trajectories instead of the whole sprite fading out.

// Local progress of k inside the beat window [a, b], clamped 0..1.
function seg(k: number, a: number, b: number): number {
  return Math.min(1, Math.max(0, (k - a) / (b - a)));
}

// 起势： motes spiral INWARD toward (x, y) as p runs 0→1 — they start
// wide and slow, whip faster as they converge, and wink out as they
// are swallowed by the forming effect. Deterministic per seed.
function fxGather(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  p: number,
  seed: number,
  count = 16,
  squash = 0.5,
) {
  if (p <= 0 || p >= 1) return;
  g.save();
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const sd = seed + i * 7.31;
    // each mote has its own phase offset so the stream is continuous
    const lp = (p * 1.25 + fxHash(sd + 4) * 0.35) % 1;
    const ang = fxHash(sd) * Math.PI * 2 + lp * (2.2 + fxHash(sd + 1) * 1.6) * (fxHash(sd + 5) > 0.5 ? 1 : -1);
    const rad = r * (1.3 - lp * 1.18);
    const px = x + Math.cos(ang) * rad;
    const py = y + Math.sin(ang) * rad * squash;
    const a = Math.sin(lp * Math.PI) * (0.35 + 0.65 * p);
    g.globalAlpha = a * 0.9;
    g.beginPath();
    g.arc(px, py, (2.6 - lp * 1.5) * (0.7 + fxHash(sd + 2) * 0.6), 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// 命中： ballistic shards burst out of (x, y) at p=0 — each shard
// flies on its own velocity, gravity bends it down, it spins, and it
// dies at p=1. Nothing here fades as a whole picture: every shard is
// a trajectory. `up` biases the fan skyward (explosions), 0 = radial.
function fxShards(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  p: number,
  seed: number,
  color: string,
  count = 14,
  power = 120,
  up = 0.55,
  size = 3.4,
) {
  if (p <= 0 || p >= 1) return;
  const T = 0.62; // shard flight time in the same units as p's span
  const t = p * T;
  g.save();
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const sd = seed + i * 9.17;
    const ang = fxHash(sd) * Math.PI * 2 - up * Math.PI * (0.4 + fxHash(sd + 1) * 0.6);
    const spd = power * (0.35 + fxHash(sd + 2) * 0.85);
    const sx = x + Math.cos(ang) * spd * t;
    const sy = y + Math.sin(ang) * spd * t + 300 * t * t;
    const rot = ang + t * (6 + fxHash(sd + 3) * 9) * (fxHash(sd + 4) > 0.5 ? 1 : -1);
    const sz = size * (0.6 + fxHash(sd + 5) * 0.8) * (1 - p * 0.45);
    g.globalAlpha = (1 - p * p) * 0.95;
    g.save();
    g.translate(sx, sy);
    g.rotate(rot);
    g.beginPath();
    g.moveTo(-sz, 0);
    g.lineTo(0, -sz * 0.42);
    g.lineTo(sz, 0);
    g.lineTo(0, sz * 0.42);
    g.closePath();
    g.fill();
    g.restore();
  }
  g.restore();
}

// 消散： the effect's remains — slow motes that drift up and outward
// on individual sine sways, thinning as p runs 0→1. Used INSTEAD of a
// whole-sprite fade for the last beat of an effect.
function fxAsh(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  p: number,
  seed: number,
  count = 12,
  rise = 46,
) {
  if (p <= 0 || p >= 1) return;
  g.save();
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const sd = seed + i * 6.53;
    const lp = (p + fxHash(sd + 3) * 0.4) % 1;
    const px = x + (fxHash(sd) - 0.5) * r * 1.8 + Math.sin(lp * 5 + sd) * 8 * lp;
    const py = y - lp * rise * (0.6 + fxHash(sd + 1) * 0.7);
    g.globalAlpha = (1 - lp) * 0.65 * Math.min(1, p * 5);
    g.beginPath();
    g.arc(px, py, 1.1 + fxHash(sd + 2) * 1.8 + lp * 1.2, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// 命中 ground ring: an ellipse shockwave born at the impact beat —
// races outward fast, thins as it goes.
function fxImpactRing(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  p: number,
  r: number,
  color: string,
  width = 3,
) {
  if (p <= 0 || p >= 1) return;
  const e = 1 - (1 - p) * (1 - p);
  g.save();
  g.globalAlpha = (1 - p) * 0.85;
  g.strokeStyle = color;
  g.lineWidth = Math.max(0.6, width * (1 - p * 0.7));
  g.beginPath();
  g.ellipse(x, y, r * e, r * e * 0.32, 0, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

// Bottom-anchored sprite revealed from the ground up: only the lower
// `grow` fraction of the artwork is unclipped, so vines / roots / ice
// visibly GROW out of the road instead of fading in whole. `squeeze`
// narrows the drawing around its centre (a cage tightening its grip).
function fxGrowB(
  g: CanvasRenderingContext2D,
  name: string,
  cx: number,
  bottomY: number,
  w: number,
  h: number,
  alpha: number,
  grow: number,
  squeeze = 1,
  flipY = false,
): boolean {
  const url = FX_URLS[name];
  if (!url) return false;
  const img = spriteImage(url);
  if (!imgReady(img)) return false;
  const gr = Math.min(1, Math.max(0.03, grow));
  g.save();
  g.globalAlpha = Math.min(1, Math.max(0, alpha));
  g.beginPath();
  g.rect(cx - w / 2 - 6, bottomY - h * gr, w + 12, h * gr + 3);
  g.clip();
  g.translate(cx, bottomY - h / 2);
  g.scale(squeeze, flipY ? -1 : 1);
  g.drawImage(img, -w / 2, -h / 2, w, h);
  g.restore();
  return true;
}

// Looping flame tongues: small copies of the selected explosion
// artwork that stretch upward, flicker and die above (x, y), each on
// its own phase — a burn reads as living, rising fire for its whole
// life instead of one frozen blast picture.
function fxFlames(g: CanvasRenderingContext2D, x: number, y: number, r: number, now: number, alpha: number, count = 8) {
  if (!fxReady("explosion")) return;
  for (let i = 0; i < count; i++) {
    const seed = x * 0.37 + i * 13.7;
    const ph = (now / (640 + fxHash(seed) * 380) + fxHash(seed + 5)) % 1;
    const tx = x + (fxHash(seed + 1) - 0.5) * r * 1.45;
    const wdt = r * (0.36 + fxHash(seed + 2) * 0.2) * (1 - ph * 0.4);
    const flick = 0.6 + 0.4 * Math.abs(Math.sin(now / 55 + i * 2.4));
    fxSprite(g, "explosion", tx, y - 4 - ph * r * 0.8, wdt, wdt * (1.1 + ph * 0.85), alpha * (1 - ph) * flick, Math.sin(now / 140 + i) * 0.07, "lighter");
  }
}

// Embers / sparks rising and guttering out above (x, y), looping.
function fxEmbers(g: CanvasRenderingContext2D, x: number, y: number, r: number, now: number, alpha: number, color = "#fdba74", count = 14) {
  g.save();
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const seed = x * 0.53 + i * 7.9;
    const ph = (now / (950 + fxHash(seed) * 750) + fxHash(seed + 3)) % 1;
    const ex = x + (fxHash(seed + 1) - 0.5) * r * 1.7 + Math.sin(now / 320 + i * 1.7) * 7 * ph;
    const ey = y + 2 - ph * r * 1.2;
    g.globalAlpha = alpha * (1 - ph) * (0.55 + 0.45 * Math.sin(now / 90 + i * 3.1));
    g.beginPath();
    g.arc(ex, ey, 1.3 + fxHash(seed + 2) * 1.6, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// Slow dust motes drifting down through a field, twinkling as they go
// (eclipse star dust, portal fallout).
function fxMotes(g: CanvasRenderingContext2D, x: number, y: number, r: number, now: number, alpha: number, color: string, count = 15) {
  g.save();
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const seed = x * 0.41 + i * 11.3;
    const ph = (now / (2800 + fxHash(seed) * 2000) + fxHash(seed + 4)) % 1;
    const mx = x + (fxHash(seed + 1) - 0.5) * r * 1.9 + Math.sin(now / 950 + i * 2.2) * 9;
    const my = y - r * 0.9 + ph * r * 1.8;
    g.globalAlpha = alpha * Math.sin(ph * Math.PI) * (0.5 + 0.5 * Math.abs(Math.sin(now / 260 + i * 1.9)));
    g.beginPath();
    g.arc(mx, my, 1.2 + fxHash(seed + 2) * 1.7, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// 奥术箭雨： a continuous volley shot by the ELF herself — every
// arrow leaves her staff's moon orb on the far LEFT (the same point
// all her shots leave from) and arcs across the field into its own
// landing point inside the aimed zone, for the zone's whole life.
// Staggered phases, varied speeds and lengths; each arrow rides a
// true projectile parabola (uniform horizontal travel, gravity
// bulge toward the sky, lift growing with the shot's distance), its
// head tracking the tangent until it strikes the road.
function fxArrowRain(g: CanvasRenderingContext2D, x: number, y: number, r: number, now: number, alpha: number) {
  const orbX = TOWER_X + 30;
  const orbY = 248;
  // the orb smoulders violet while she keeps loosing the volley
  fxGlow(g, orbX, orbY, 36, "#a78bfa", alpha * (0.32 + 0.13 * Math.sin(now / 170)));
  g.save();
  g.strokeStyle = "rgba(221,214,254,0.9)";
  g.fillStyle = "rgba(196,181,253,0.95)";
  for (let i = 0; i < 30; i++) {
    const seed = x * 0.29 + i * 9.17;
    const ph = (now / 1000) * (0.62 + fxHash(seed) * 0.6) + fxHash(seed + 2);
    const f = ph - Math.floor(ph);
    const lx = x + (fxHash(seed + 1) - 0.5) * r * 1.7;
    const ly = y + (fxHash(seed + 4) - 0.5) * 8;
    // launched from the orb with a few px of hand spread; the lob's
    // lift scales with how far this arrow has to carry
    const sx = orbX + (fxHash(seed + 5) - 0.5) * 10;
    const sy = orbY + (fxHash(seed + 6) - 0.5) * 10;
    const dist = Math.hypot(lx - sx, ly - sy);
    const lift = Math.min(85, Math.max(30, dist * 0.13));
    const pos = projArc(sx, sy, lx, ly, f, lift);
    const len = 17 + fxHash(seed + 3) * 11;
    const dx = Math.cos(pos.ang);
    const dy = Math.sin(pos.ang);
    g.globalAlpha = alpha * Math.min(1, f * 7) * (f > 0.92 ? Math.max(0, (1 - f) * 12) : 1);
    g.lineWidth = 1.9;
    g.beginPath();
    g.moveTo(pos.x - dx * len, pos.y - dy * len);
    g.lineTo(pos.x, pos.y);
    g.stroke();
    // arrowhead wings swept back along the tangent
    g.beginPath();
    g.moveTo(pos.x, pos.y);
    g.lineTo(pos.x - dx * 6 - dy * 3.4, pos.y - dy * 6 + dx * 3.4);
    g.lineTo(pos.x - dx * 3.4, pos.y - dy * 3.4);
    g.lineTo(pos.x - dx * 6 + dy * 3.4, pos.y - dy * 6 - dx * 3.4);
    g.closePath();
    g.fill();
    // a small starburst the moment the arrow strikes the road
    if (f > 0.9) fxGlow(g, lx, ly - 2, 20, "#c4b5fd", alpha * (f - 0.9) * 5);
  }
  g.restore();
}

// Smoothstep on [0, 1]: the ease-in-out curve every pose crossfade and
// blend in this file follows, so motion starts and settles gently
// instead of snapping between keyframes.
function smooth01(v: number): number {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
}

// ---- trajectory discipline (redesigned) ----
// Every flying effect rides ONE physical model: a real projectile
// parabola. Horizontal travel is uniform; vertical travel is the
// straight chord between launch and landing PLUS the gravity bulge
// −4·lift·p(1−p), which always bows the path toward the sky relative
// to the chord (that is what gravity does to any thrown or falling
// body: it leaves along its launch tangent, crests, and comes down
// ever steeper, landing exactly on the target with its nose on the
// tangent). `lift` is the bulge height at mid-flight: big for slow
// lobbed throws, small for fast flat shots. The old model (vertical
// progress following a·p + (1−a)·p² from a far up-right entry point)
// made fallers slide in on a long weird diagonal and dive at the
// last moment; entry points now sit close above their targets and
// the tangent is honest everywhere along the path.
// Returns position + tangent angle (canvas coords, +y down) at p.
function projArc(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  p: number,
  lift: number,
): { x: number; y: number; ang: number } {
  const t = Math.min(1, Math.max(0, p));
  const x = sx + (tx - sx) * t;
  const y = sy + (ty - sy) * t - 4 * lift * t * (1 - t);
  const dydt = (ty - sy) - 4 * lift * (1 - 2 * t);
  return { x, y, ang: Math.atan2(dydt, (tx - sx) || 0.001) };
}

// Mid-flight bulge for a projectile THROWN from the elf's staff (fire
// balls, the lightning arrow): scales with the throw distance — a
// short toss arcs low, a long throw arcs high — clamped so neither
// extreme looks wrong (the old fixed ~105px bulge made point-blank
// throws loop absurdly high and long throws fly flat).
function lobLift(sx: number, sy: number, tx: number, ty: number): number {
  const dist = Math.hypot(tx - sx, ty - sy);
  return Math.min(96, Math.max(30, dist * 0.16));
}
export interface DrawAssets {
  bg: HTMLImageElement | null;
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

function fxReady(name: string): boolean {
  const url = FX_URLS[name];
  return !!url && imgReady(spriteImage(url));
}

// The fire-dome impact shared by 爆裂火球 / 小火球 / 陨星坠落， staged
// in four beats on its own life fraction kk (reworked 2026-12-13 —
// no longer one dome picture riding a scale/fade envelope):
//   kk < 0.25  起势 — heat motes spiral INTO the strike point and a
//              ground ring contracts as the blast gathers;
//   0.25–0.5   命中 — a white-hot flash core spikes, ballistic fire
//              shards burst out on gravity arcs, two ground
//              shockwaves race outward;
//   0.45–0.85  过程 — the fire dome rolls with leaping flame tongues
//              and a fountain of embers (the selected artwork is the
//              dome's body, the motion is the layers around it);
//   0.7–1      消散 — the dome gutters out while smoke-ash motes rise
//              and thin on their own drifts.
function fxExplosionAt(g: CanvasRenderingContext2D, x: number, y: number, sc: number, kk: number, now: number): boolean {
  if (!fxReady("explosion")) return false;
  if (kk < 0.25) {
    // 起势： heat gathers into the strike point
    const wk = kk / 0.25;
    fxGather(g, x, y - 6, 88 * sc, "#fdba74", wk, x * 0.53, 16, 0.42);
    fxGlow(g, x, y, 90 * sc * wk, "#f97316", 0.3 * wk);
    g.save();
    g.globalAlpha = 0.3 + wk * 0.55;
    g.strokeStyle = "#f97316";
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(x, y + 14, (76 - wk * 30) * sc, (76 - wk * 30) * sc * 0.34, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    return true;
  }
  const p = (kk - 0.25) / 0.75;
  // 命中 flash core: a hard white-orange spike in the first instants
  if (p < 0.22) {
    const fp = p / 0.22;
    const fg = g.createRadialGradient(x, y - 10 * sc, 1, x, y - 10 * sc, 120 * sc);
    fg.addColorStop(0, `rgba(255,255,255,${0.95 * (1 - fp)})`);
    fg.addColorStop(0.35, `rgba(254,215,170,${0.8 * (1 - fp)})`);
    fg.addColorStop(1, "rgba(249,115,22,0)");
    g.save();
    g.fillStyle = fg;
    g.beginPath();
    g.arc(x, y - 10 * sc, 120 * sc, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  // 命中 shards: molten fragments on real gravity arcs
  fxShards(g, x, y - 4, seg(p, 0, 0.55), x * 0.71, "#fdba74", 16, 150 * sc, 0.6, 3.6);
  fxShards(g, x, y - 4, seg(p, 0.04, 0.6), x * 0.71 + 31, "#fff7ed", 8, 105 * sc, 0.7, 2.4);
  fxGlow(g, x, y + 2, 200 * sc, "#f97316", 0.52 * fxEnv(p));
  // the dome itself ROLLS (audit fix, 2026-12-13): the explosion
  // artwork is drawn in five horizontal bands, each band shearing
  // sideways on its own phase and swelling at its own rate, so the
  // fireball churns like a rolling fire cloud — the whole picture
  // is never scaled/faded as one piece. Expansion is a physical
  // ease-out (violent birth, settling body), and the dome's alpha
  // stays near-full through the body beat; dying is left to the
  // flames guttering and the ash below.
  {
    const exp = 1 - Math.pow(1 - Math.min(1, p * 1.9), 3); // ease-out cubic
    const size = 312 * sc * (0.5 + 0.62 * exp);
    const domeA = Math.min(1, p * 6) * (p > 0.8 ? Math.max(0, 1 - (p - 0.8) / 0.2) : 1);
    const url = FX_URLS["explosion"];
    const img = url ? spriteImage(url) : null;
    if (img && imgReady(img) && domeA > 0.01) {
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const dh = size * 0.77;
      const BANDS = 5;
      for (let b = 0; b < BANDS; b++) {
        const sy0 = (ih / BANDS) * b;
        // lower bands churn widest; the crown stays coherent
        const churn = Math.sin(now / (130 + b * 37) + b * 1.9 + x * 0.1) * size * 0.028 * (1 - b / BANDS) * (0.4 + exp);
        const swell = 1 + Math.sin(now / 170 + b * 2.4) * 0.03 * (1 - p * 0.5);
        g.save();
        g.globalAlpha = domeA * 0.98;
        g.drawImage(img, 0, sy0, iw, ih / BANDS, x - (size * swell) / 2 + churn, y - 44 * sc - dh / 2 + (dh / BANDS) * b, size * swell, dh / BANDS + 1.5);
        g.restore();
      }
    }
  }
  // 过程： living fire over the blast — flame tongues keep leaping
  // and embers fountain for the whole body of the impact
  if (p < 0.92) {
    fxFlames(g, x, y + 4, 92 * sc, now, 0.8 * (1 - p * 0.55), 7);
    fxEmbers(g, x, y, 108 * sc, now, 0.95 * (1 - p * 0.4), "#fdba74", 15);
  }
  // 命中 shockwaves: two ground rings racing outward, second delayed
  fxImpactRing(g, x, y + 14, seg(p, 0, 0.5), 272 * sc, "rgba(251,146,60,0.9)", 3.2);
  fxImpactRing(g, x, y + 14, seg(p, 0.14, 0.64), 272 * sc, "rgba(254,215,170,0.7)", 2.6);
  // embers streaking up and raining back on ballistic arcs
  g.save();
  g.fillStyle = "#fdba74";
  for (let i = 0; i < 17; i++) {
    const a = -0.25 - (i / 16) * Math.PI * 0.5 + Math.sin(i * 7.3) * 0.14;
    const dist = p * (86 + (i % 4) * 30) * sc;
    const ex = x + Math.cos(a + Math.PI) * dist * (i % 2 ? 1 : -1) * 0.4 + Math.sin(i * 3.1) * dist * 0.55;
    const ey = y + 4 - Math.abs(Math.sin(a)) * dist - p * 26 + p * p * 52;
    g.globalAlpha = (1 - p) * 0.9;
    g.beginPath();
    g.arc(ex, ey, 2.1 - (i % 3) * 0.5, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  // 消散： smoke-ash rises and thins — the dome dies by its remains
  // leaving, not by the picture fading
  fxAsh(g, x, y - 8, 95 * sc, "#fca5a5", seg(p, 0.55, 1), x * 0.43, 13, 60);
  fxAsh(g, x, y - 4, 70 * sc, "#78716c", seg(p, 0.65, 1), x * 0.43 + 17, 9, 84);
  return true;
}

// A lightning-bolt sprite stretched between two points (紫电链）:
// additive, flickering, with a star burst where it lands. `sprite`
// picks the bolt artwork: "bolt" is the violet branching chain of
// 雷电连锁； "bolt-blue" is the lean blue-white bolt of 闪电箭.
function fxBolt(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, alpha: number, now: number, burst = true, sprite = "bolt", k?: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy) || 1;
  const ang = Math.atan2(dy, dx);
  const flick = 0.72 + 0.28 * Math.sin(now / 34 + x1 * 0.7 + y1);
  if (k === undefined) {
    // legacy callers (the arclight's flight trail): the plain
    // stretched channel, unchanged
    fxSprite(g, sprite, (x1 + x2) / 2, (y1 + y2) / 2, dist * 1.14, Math.min(152, Math.max(38, dist * 0.52)), alpha * flick, ang, "lighter");
    if (burst) fxSprite(g, "star-burst", x2, y2, 58, 39, alpha * 0.7 * flick, now / 700, "lighter");
    return;
  }
  // 雷电连锁's strike, staged (reworked 2026-12-13): the channel
  // does not appear whole — a leader bolt IGNITES along it from the
  // source (k < 0.28), the full channel flashes at peak (0.28–0.6),
  // then it dies back from the source while sparks shed off the
  // strike point and fall under gravity (0.6–1). The bolt artwork
  // is drawn ONCE, whole — a moving clip window reveals only the
  // lit stretch, so the chain's shape stays continuous.
  {
    const len = dist * 1.14;
    const reach = seg(k, 0, 0.28); // leader head, 0→1 along channel
    const dieBack = seg(k, 0.6, 1); // extinction front from source
    const cx0 = -len / 2 + dieBack * len * 0.92;
    const cx1 = -len / 2 + Math.max(reach, dieBack) * len;
    if (cx1 > cx0 + 2) {
      const url = FX_URLS[sprite];
      const img = url ? spriteImage(url) : null;
      if (img && imgReady(img)) {
        const bh = Math.min(152, Math.max(38, dist * 0.52));
        g.save();
        g.globalAlpha = Math.min(1, Math.max(0, alpha * flick));
        g.globalCompositeOperation = "lighter";
        g.translate((x1 + x2) / 2, (y1 + y2) / 2);
        g.rotate(ang);
        g.beginPath();
        g.rect(cx0, -90, cx1 - cx0, 180);
        g.clip();
        g.drawImage(img, -len / 2, -bh / 2, len, bh);
        g.restore();
      }
    }
    // the leader head itself: a bright knot racing ahead of the lit
    // stretch while the channel is still igniting
    if (k < 0.3) {
      const hx = x1 + dx * reach;
      const hy = y1 + dy * reach;
      fxGlow(g, hx, hy, 26, "#c4b5fd", 0.7 * alpha);
      fxSprite(g, "star-burst", hx, hy, 34, 23, alpha * 0.8, now / 300, "lighter");
    }
  }
  // the strike point: star flash while the channel is live, then
  // falling sparks as it dies （消散 on trajectories, not a fade)
  if (burst) {
    if (k < 0.62) fxSprite(g, "star-burst", x2, y2, 58, 39, alpha * 0.7 * flick * seg(k, 0.1, 0.3), now / 700, "lighter");
    if (k > 0.35) {
      const sp = seg(k, 0.35, 1);
      g.save();
      g.fillStyle = "#ddd6fe";
      for (let i = 0; i < 9; i++) {
        const sd = x2 * 0.53 + y2 + i * 8.3;
        const vx = (fxHash(sd) - 0.5) * 60;
        const t = sp * 0.5;
        const px = x2 + vx * t;
        const py = y2 + (fxHash(sd + 1) - 0.5) * 20 * t + 190 * t * t;
        g.globalAlpha = (1 - sp) * 0.85 * (0.5 + 0.5 * Math.abs(Math.sin(now / 50 + i * 2.6)));
        g.beginPath();
        g.arc(px, py, 1.3 + fxHash(sd + 2) * 1.4, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
  }
}

// 圣光锁链： SIX golden chains fly in from DIFFERENT directions —
// upper-left, straight above (two steep lines), upper-right and both
// flanks — and converge on the SAME target, wrapping its body. Each
// chain shoots in link by link with a slight stagger, lands on its
// own wrap point around the target's torso, then keeps straining
// (bow trembling) for the rest of the cast. Shared by the sprite
// treatment (over the ground seal) and the procedural fallback.
const HOLY_CHAIN_ANCHORS: Array<[number, number]> = [
  [-168, -108],
  [-62, -182],
  [64, -182],
  [170, -104],
  [-192, 12],
  [192, 12],
];

function drawHolyChains(g: CanvasRenderingContext2D, tx: number, ty: number, k: number, now: number, alpha: number) {
  if (alpha <= 0.01) return;
  g.save();
  g.globalAlpha = alpha;
  for (let c = 0; c < HOLY_CHAIN_ANCHORS.length; c++) {
    const [ox = 0, oy = 0] = HOLY_CHAIN_ANCHORS[c] ?? [];
    const ax = tx + ox;
    const ay = ty + oy;
    // the wrap point sits on the body, offset toward this chain's
    // own approach side, so the six ends spread around the torso
    // instead of stacking on one pixel
    const len = Math.hypot(ox, oy) || 1;
    const wx = tx + (ox / len) * 11;
    const wy = ty + (oy / len) * 11;
    // staggered shoot-in: chain c starts a beat after chain c-1
    const reach = smooth01(Math.min(1, Math.max(0, k * 2.9 - c * 0.09)));
    if (reach <= 0) continue;
    // quadratic bow: perpendicular sway, trembling once landed
    const mx = (ax + wx) / 2;
    const my = (ay + wy) / 2;
    const px = -oy / len;
    const py = ox / len;
    const bowBase = (c % 2 === 0 ? -1 : 1) * (10 + (c % 3) * 4);
    const tremble = reach >= 1 ? Math.sin(now / 160 + c * 1.7) * 2.2 : 0;
    const bow = bowBase + tremble;
    const cpx = mx + px * bow;
    const cpy = my + py * bow;
    // a gold spark where the chain enters the frame
    if (reach < 1) fxGlow(g, ax, ay, 26, "#fbbf24", 0.5 * reach * alpha);
    const links = Math.max(3, Math.floor(len / 12));
    for (let i = 0; i <= links; i++) {
      const f = (i / links) * reach;
      const qx = (1 - f) * (1 - f) * ax + 2 * (1 - f) * f * cpx + f * f * wx;
      const qy = (1 - f) * (1 - f) * ay + 2 * (1 - f) * f * cpy + f * f * wy;
      const tang = Math.atan2(
        2 * (1 - f) * (cpy - ay) + 2 * f * (wy - cpy),
        2 * (1 - f) * (cpx - ax) + 2 * f * (wx - cpx),
      );
      g.save();
      g.translate(qx, qy);
      g.rotate(tang + (i % 2 === 0 ? 0 : Math.PI / 2));
      g.strokeStyle = "rgba(180,83,9,0.9)";
      g.lineWidth = 3.1;
      g.beginPath();
      g.ellipse(0, 0, 5.4, 3.2, 0, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = "#fcd34d";
      g.lineWidth = 1.9;
      g.beginPath();
      g.ellipse(0, 0, 5.4, 3.2, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    }
    // the flying head link glows while the chain is still shooting in
    if (reach < 1) fxGlow(g, wx + (ax - wx) * (1 - reach), wy + (ay - wy) * (1 - reach), 20, "#fde68a", 0.65 * alpha);
  }
  // the binding knot at the target's core, pulsing as the chains strain
  fxGlow(g, tx, ty, 44, "#fbbf24", (0.4 + 0.14 * Math.sin(now / 190)) * alpha);
  g.restore();
}

// Draws a sprite in vertical slices, each slice riding a swim
// wave (u: 0 at the image's left edge, 1 at its right). This is
// what makes the ancient dragon's body SWIM: the wave travels
// along the body (the caller shapes its amplitude per u) instead
// of the whole picture bobbing up and down as one stiff board.
// Slices overlap by a hair so no seams open at the wave's slope.
function drawSwimSprite(
  g: CanvasRenderingContext2D,
  name: string,
  cx: number,
  cy: number,
  w: number,
  h: number,
  alpha: number,
  swim: (u: number) => number,
) {
  const url = FX_URLS[name];
  if (!url) return;
  const img = spriteImage(url);
  if (!imgReady(img)) return;
  const SLICES = 16;
  const sw = img.naturalWidth;
  const sh = img.naturalHeight;
  g.save();
  g.globalAlpha = Math.min(1, Math.max(0, alpha));
  for (let i = 0; i < SLICES; i++) {
    const u0 = i / SLICES;
    const uc = (i + 0.5) / SLICES;
    g.drawImage(img, u0 * sw, 0, sw / SLICES, sh, cx - w / 2 + u0 * w, cy - h / 2 + swim(uc), w / SLICES + 1.2, h);
  }
  g.restore();
}

// 精灵贯穿箭's launch array: a blue-white rune circle that blooms
// open at the LEFT of the screen, beside the elf's staff orb, and
// the three piercing arrows shoot OUT of it down the road (their
// launch points sit inside the array's disc). Two rings counter-
// rotate, rune ticks ride the rim, satellite sigils orbit, and
// sparks stream right out of the core while the arrows launch.
function drawPierceCircle(g: CanvasRenderingContext2D, cx: number, cy: number, k: number, now: number) {
  const bloom = smooth01(Math.min(1, k * 3.2));
  if (bloom <= 0.01) return;
  const alpha = Math.min(1, k * 6) * (k > 0.68 ? Math.max(0, 1 - (k - 0.68) / 0.32) : 1);
  const R = 62 * (0.55 + 0.45 * bloom);
  fxGlow(g, cx, cy, R * 1.9, "#7dd3fc", 0.4 * alpha);
  g.save();
  g.globalAlpha = alpha;
  g.translate(cx, cy);
  // outer ring + rim ring
  g.strokeStyle = "#bfdbfe";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = "rgba(147,197,253,0.8)";
  g.lineWidth = 1.4;
  g.beginPath();
  g.arc(0, 0, R * 0.86, 0, Math.PI * 2);
  g.stroke();
  // rune ticks riding the rim, turning with the array
  g.fillStyle = "#dbeafe";
  for (let i = 0; i < 12; i++) {
    const a = now / 2400 + (i * Math.PI) / 6;
    g.save();
    g.rotate(a);
    g.translate(R * 0.93, 0);
    g.rotate(Math.PI / 4);
    g.fillRect(-2.6, -2.6, 5.2, 5.2);
    g.restore();
  }
  // dashed inner ring counter-rotating against the rim
  g.strokeStyle = "rgba(147,197,253,0.9)";
  g.lineWidth = 2;
  g.setLineDash([10, 7]);
  g.lineDashOffset = now / 18;
  g.beginPath();
  g.arc(0, 0, R * 0.62, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  // satellite sigils orbiting between the rings
  g.strokeStyle = "#93c5fd";
  g.fillStyle = "#eff6ff";
  g.lineWidth = 1.6;
  for (let i = 0; i < 5; i++) {
    const a = -now / 1700 + (i * Math.PI * 2) / 5;
    const sx = Math.cos(a) * R * 0.74;
    const sy = Math.sin(a) * R * 0.74;
    g.beginPath();
    g.arc(sx, sy, 4.6, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(sx, sy, 1.5, 0, Math.PI * 2);
    g.fill();
  }
  // the bright core the arrows pour out of
  const core = g.createRadialGradient(0, 0, 0.5, 0, 0, R * 0.3);
  core.addColorStop(0, "rgba(255,255,255,0.95)");
  core.addColorStop(0.5, "rgba(191,219,254,0.55)");
  core.addColorStop(1, "rgba(147,197,253,0)");
  g.fillStyle = core;
  g.beginPath();
  g.arc(0, 0, R * 0.3, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // sparks streaming right out of the core while the arrows launch
  if (k < 0.55) {
    g.save();
    g.fillStyle = "#eff6ff";
    for (let i = 0; i < 6; i++) {
      const ph = ((now / 420) + i / 6) % 1;
      const sx = cx + 8 + ph * 120;
      const sy = cy + Math.sin(i * 2.4) * 16 * (1 - ph) + ph * 10;
      g.globalAlpha = alpha * (1 - ph) * (1 - k / 0.55) * 0.85;
      g.beginPath();
      g.arc(sx, sy, 2.2 - ph * 1.1, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}

// Sprite treatment for one-shot effects. Returns true when the kind
// was fully drawn here (the caller then skips the legacy branch);
// false falls back to the old procedural drawing while images load.
function drawSpriteEffect(g: CanvasRenderingContext2D, e: Effect, k: number, now: number): boolean {
  const rankSc = 1 + 0.13 * ((e.x2 || 1) - 1);
  switch (e.kind) {
    case "explosion":
      return fxExplosionAt(g, e.x, e.y, rankSc, k, now);
    case "meteor": {
      if (!fxReady("meteor-ball")) return false;
      if (k < 0.52) {
        // the burning meteor rides a true projectile PARABOLA into
        // the aimed ground ring — from the ELF's direction: it
        // enters from OFF-SCREEN at the upper left (her side of the
        // sky) and streaks diagonally across the heavens toward the
        // target, the path bowing skyward off the chord so the
        // entry runs shallow and gravity steepens it into a near-
        // vertical slam exactly on the ring. The rock's molten head
        // leads along the path tangent (the artwork's head sits
        // ~2.2 rad into its frame) and the ghost images + debris
        // stream along the same arc.
        const p = k / 0.52;
        const sx = -110;
        const sy = e.y - 460;
        const lift = Math.min(70, Math.max(25, Math.hypot(e.x - sx, e.y - sy) * 0.06));
        for (const [back, al, sz] of [
          [0.16, 0.16, 102],
          [0.08, 0.3, 128],
          [0, 0.97, 168],
        ] as Array<[number, number, number]>) {
          const q = Math.max(0, p - back);
          const pos = projArc(sx, sy, e.x, e.y - 8, q, lift);
          fxSprite(g, "meteor-ball", pos.x, pos.y, sz * rankSc, sz * rankSc, al * Math.min(1, k * 6), pos.ang - 2.2 + (back === 0 ? Math.sin(now / 300) * 0.05 : 0));
        }
        // burning debris streaming off the rock's tail along the
        // same parabola, guttering as it lags behind the dive
        g.save();
        g.fillStyle = "#fb923c";
        for (let i = 0; i < 15; i++) {
          const seed = e.x * 0.61 + i * 6.3;
          const lag = 0.05 + fxHash(seed) * 0.3;
          const q = Math.max(0, p - lag);
          const pos = projArc(sx, sy, e.x, e.y - 8, q, lift);
          const tx = pos.x + (fxHash(seed + 1) - 0.5) * 34;
          const ty = pos.y + (fxHash(seed + 2) - 0.5) * 30;
          g.globalAlpha = 0.75 * Math.min(1, k * 6) * (0.5 + 0.5 * Math.abs(Math.sin(now / 70 + i * 2.7)));
          g.beginPath();
          g.arc(tx, ty, 1.6 + fxHash(seed + 3) * 2.4, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
        return true;
      }
      // the landing blast plays the shared four-beat explosion
      // (flash core → shards → dome → ash) across a readable
      // window, then it is GONE (user rule, 2026-12-12): after the
      // meteor lands, the ground shows ONLY the lava pool the burn
      // zone draws — no lingering dome of fire standing on the road
      if (k < 0.84) return fxExplosionAt(g, e.x, e.y, rankSc * 1.62, 0.25 + ((k - 0.52) / 0.32) * 0.75, now);
      return true;
    }
    case "judgment": {
      if (!fxReady("judgment-sword")) return false;
      // the cross-sword drops VERTICALLY out of the sky directly
      // above the field's centre (user's latest 圣光审判 prompt:
      // locked-off side view, the massive radiant greatsword drops
      // straight down — no diagonal entry, no parabola): it starts
      // high over the plant point and accelerates earthward,
      // perfectly upright the whole way, and plants itself in the
      // middle of the ground — and that planting is what unleashes
      // the full-screen judgment (the engine times the damage to
      // this exact landing frame, k ≈ 0.385).
      const drop = Math.min(1, k * 2.6);
      const fall = drop * drop * (0.55 + 0.45 * drop); // gravity ease-in
      const cy = e.y - 505 + 352 * fall;
      const alpha = Math.min(1, k * 5) * (k > 0.74 ? Math.max(0, 1 - (k - 0.74) * 3.8) : 1);
      // BEFORE the planting there are NO effects at all (user rule,
      // 2026-12-12): no light pillar around the fall, no halo over
      // the strike point, no full-screen light — just the colossal
      // sword of light itself plunging out of the sky. Every effect
      // (the glow, the full-field ring, the ground flare, the rays)
      // is born at the landing frame, in the k > 0.385 block below.
      if (k > 0.385) fxGlow(g, e.x, e.y - 150, 315, "#fbbf24", 0.52 * alpha);
      fxSprite(g, "judgment-sword", e.x, cy, 308, 418, alpha, 0);
      if (k > 0.385) {
        // impact: the planting blasts a ring of holy light across
        // the WHOLE field (the ellipse sweeps past both screen
        // edges) with a ground flare running the full width, and
        // gold rays wheel slowly over the planted sword
        const lp = (k - 0.385) / 0.42;
        if (lp < 1) {
          fxSprite(g, "star-burst", e.x, e.y - 8, 135 + lp * 205, (135 + lp * 205) * 0.66, (1 - lp) * 0.95, 0, "lighter");
          g.save();
          g.globalAlpha = (1 - lp) * 0.7;
          g.strokeStyle = "#fde68a";
          g.lineWidth = 2.4;
          g.beginPath();
          g.ellipse(e.x, e.y + 12, lp * W * 0.62, lp * W * 0.19, 0, 0, Math.PI * 2);
          g.stroke();
          g.strokeStyle = "rgba(255,255,255,0.85)";
          g.lineWidth = 1.6;
          g.beginPath();
          g.ellipse(e.x, e.y + 12, lp * W * 0.44, lp * W * 0.13, 0, 0, Math.PI * 2);
          g.stroke();
          // the flare: a band of holy light racing along the
          // ground from edge to edge
          const flare = g.createLinearGradient(0, e.y - 4, 0, e.y + 30);
          flare.addColorStop(0, "rgba(254,243,199,0)");
          flare.addColorStop(0.45, `rgba(254,243,199,${0.34 * (1 - lp)})`);
          flare.addColorStop(1, "rgba(254,243,199,0)");
          g.fillStyle = flare;
          g.globalAlpha = 1;
          g.fillRect(0, e.y - 4, W, 34);
          g.restore();
        }
        // the exact-impact flash: one screen-wide golden wash
        // that spikes at the landing frame and is gone in a beat —
        // the shockwave's leading edge, not a lingering glow
        if (k < 0.55) {
          g.save();
          g.globalAlpha = (1 - (k - 0.385) / 0.165) * 0.20 * alpha;
          g.fillStyle = "#fde68a";
          g.fillRect(0, 0, W, H);
          g.restore();
        }
        // holy cracks FLAT on the floor (user prompt): jagged
        // golden fissures tear outward along the road surface from
        // the plant point in the first instants after impact,
        // flicker with the heat, and cool as the effect spends
        {
          const crackP = Math.min(1, (k - 0.385) / 0.16);
          const crackA = alpha * (0.35 + 0.65 * crackP) * (k > 0.8 ? Math.max(0, 1 - (k - 0.8) / 0.2) : 1);
          if (crackA > 0.02) {
            g.save();
            g.lineCap = "round";
            for (const side of [-1, 1]) {
              for (let c = 0; c < 4; c++) {
                const seed = e.x * 0.37 + side * 13.7 + c * 29.3;
                const len = (120 + fxHash(seed) * 300) * crackP;
                const segs = 5;
                for (const [style, wdt] of [
                  ["rgba(217,119,6,0.35)", 4.6],
                  ["rgba(253,224,71,0.95)", 2.1],
                ] as Array<[string, number]>) {
                  g.strokeStyle = style;
                  g.lineWidth = wdt;
                  g.globalAlpha = crackA * (0.75 + 0.25 * Math.sin(now / 90 + c * 2.4));
                  g.beginPath();
                  let px = e.x;
                  let py = e.y + 13 + c * 3.5;
                  g.moveTo(px, py);
                  for (let sg = 1; sg <= segs; sg++) {
                    px += side * (len / segs) * (0.7 + fxHash(seed + sg * 3.1) * 0.6);
                    py += (fxHash(seed + sg * 7.7) - 0.5) * 7;
                    g.lineTo(px, py);
                  }
                  g.stroke();
                }
                // one short branch splitting off the main fissure
                g.strokeStyle = "rgba(253,224,71,0.8)";
                g.lineWidth = 1.5;
                g.globalAlpha = crackA * 0.8;
                g.beginPath();
                const bx = e.x + side * len * (0.35 + fxHash(seed + 5) * 0.3);
                g.moveTo(bx, e.y + 13 + c * 3.5);
                g.lineTo(bx + side * 26 * crackP, e.y + 13 + c * 3.5 + (fxHash(seed + 9) > 0.5 ? 9 : -6));
                g.stroke();
              }
            }
            g.restore();
          }
        }
        // light pillars RISE from the floor (user prompt): five
        // columns of holy light erupt along the road around the
        // plant point, staggered by distance, climbing and then
        // burning down with the effect
        for (let p = 0; p < 5; p++) {
          const off = (p - 2) * W * 0.155;
          const pp = Math.min(1, Math.max(0, (k - 0.385 - Math.abs(p - 2) * 0.028) / 0.3));
          if (pp <= 0) continue;
          const ph = (150 + 130 * (1 - Math.abs(p - 2) / 2.4)) * (0.25 + 0.75 * smooth01(pp));
          const pw = (p === 2 ? 30 : 17) * (0.5 + 0.5 * pp);
          const pa = alpha * 0.5 * pp * (k > 0.72 ? Math.max(0, 1 - (k - 0.72) / 0.28) : 1);
          if (pa <= 0.01) continue;
          const pg = g.createLinearGradient(0, e.y + 14 - ph, 0, e.y + 14);
          pg.addColorStop(0, "rgba(254,240,138,0)");
          pg.addColorStop(0.55, `rgba(253,224,71,${0.35 * pa})`);
          pg.addColorStop(1, `rgba(255,255,255,${0.85 * pa})`);
          g.fillStyle = pg;
          g.fillRect(e.x + off - pw / 2, e.y + 14 - ph, pw, ph);
        }
        const rayA = alpha * 0.5;
        g.save();
        g.translate(e.x, e.y - 10);
        g.rotate(now / 2600);
        g.fillStyle = "rgba(253,224,71,0.55)";
        for (let i = 0; i < 6; i++) {
          g.rotate(Math.PI / 3);
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(178 + 30 * Math.sin(now / 300 + i), -8);
          g.lineTo(178 + 30 * Math.sin(now / 300 + i), 8);
          g.closePath();
          g.globalAlpha = rayA * (0.55 + 0.45 * Math.sin(now / 240 + i * 1.1));
          g.fill();
        }
        g.restore();
        fxEmbers(g, e.x, e.y, 135, now, 0.85 * alpha, "#fde68a", 12);
      }
      // 消散 (k > 0.72): the planted sword does not just fade — gold
      // ash streams UP its blade and light dust rains off the rays
      // as the judgment burns out, thinning beat by beat
      if (k > 0.72) {
        const dp = seg(k, 0.72, 1);
        fxAsh(g, e.x, e.y - 30, 60, "#fde68a", dp, e.x * 0.39, 14, 150);
        fxAsh(g, e.x, e.y + 6, 200, "#fef3c7", dp, e.x * 0.39 + 29, 9, -22);
      }
      return true;
    }
    case "timecircle": {
      if (!fxReady("timeclock")) return false;
      // 时间停滞， staged in four beats (reworked 2026-12-13 — the
      // clock no longer just fades in and turns):
      //   k < 0.14    起势 — gold dust spirals INTO the array centre
      //               and a dashed rune ring contracts around it;
      //   0.12–0.3    成形 — the clock SLAMS to full size with an
      //               overshoot settle and an impact ring races out
      //               across the whole field (the stop-wave);
      //   0.3–0.8     停滞 — the hands race, DECELERATE and freeze
      //               mid-dial (driven by the effect's own elapsed
      //               time, easing to a dead stop — time itself
      //               running out), the face turning ever slower;
      //   0.8–1       消散 — cracks tear across the dial, gold shards
      //               peel off and fall, the face breaks into three
      //               slices that drift apart as they fade.
      const cxp = e.x;
      const cyp = e.y + 46;
      const elapsed = k * e.dur; // seconds since the cast began
      if (k < 0.14) {
        const gp = k / 0.14;
        fxGather(g, cxp, cyp, 240, "#fcd34d", gp, e.x * 0.29, 22, 0.62);
        g.save();
        g.globalAlpha = 0.75 * gp;
        g.strokeStyle = "#fcd34d";
        g.lineWidth = 2;
        g.setLineDash([10, 14]);
        g.lineDashOffset = now / 9;
        g.beginPath();
        g.ellipse(cxp, cyp, 320 * (1.25 - gp * 0.35), 320 * (1.25 - gp * 0.35) * 0.45, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
        fxGlow(g, cxp, cyp, 120 * gp, "#f59e0b", 0.4 * gp);
        return true;
      }
      // 成形 overshoot: 0.55 → 1.07 → 1.0 across the slam window
      const slam = seg(k, 0.12, 0.32);
      const sizeMul = slam >= 1 ? 1 : 0.55 + 0.52 * (1 - Math.pow(1 - slam, 3)) - 0.07 * Math.sin(slam * Math.PI) * (1 - slam);
      const size = 548 * sizeMul;
      const fade = k > 0.8 ? Math.max(0, 1 - (k - 0.8) / 0.2) : 1;
      fxGlow(g, cxp, cyp, 335, "#f59e0b", 0.38 * fade * Math.min(1, slam * 2));
      fxImpactRing(g, cxp, ROAD_Y + 14, seg(k, 0.26, 0.62), W * 0.52, "rgba(252,211,77,0.8)", 2.4);
      // the stop-wave's flat ellipse, born at the slam (not at k=0)
      if (k > 0.26) {
        const wp = seg(k, 0.26, 0.7);
        g.save();
        g.globalAlpha = (1 - wp) * 0.5 * fade;
        g.strokeStyle = "#fcd34d";
        g.lineWidth = 2.2;
        g.beginPath();
        g.ellipse(cxp, ROAD_Y + 14, wp * W * 0.52, wp * W * 0.52 * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      g.save();
      g.globalAlpha = 0.75 * fade * Math.min(1, slam * 2);
      g.strokeStyle = "#fcd34d";
      g.lineWidth = 2;
      g.setLineDash([10, 14]);
      g.lineDashOffset = now / 9;
      g.beginPath();
      g.ellipse(cxp, cyp, size * 0.56, size * 0.45, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
      // the face: turns fast after the slam, easing to a stop; in
      // the dissipation beat it breaks into three drifting slices
      const faceTurn = 2.6 * (elapsed - 0.14 * e.dur) - 1.1 * Math.pow(Math.max(0, elapsed - 0.14 * e.dur), 2) / Math.max(0.4, e.dur);
      if (k <= 0.8) {
        fxSprite(g, "timeclock", cxp, cyp, size, size * 0.97, 0.96 * fade * Math.min(1, slam * 2.5), faceTurn * 0.12);
      } else {
        const dp = (k - 0.8) / 0.2;
        const url = FX_URLS["timeclock"];
        const img = url ? spriteImage(url) : null;
        if (img && imgReady(img)) {
          const iw = img.naturalWidth;
          const ih = img.naturalHeight;
          for (let sIdx = 0; sIdx < 3; sIdx++) {
            const sy0 = (ih / 3) * sIdx;
            const drift = (sIdx - 1) * dp * 16;
            g.save();
            g.globalAlpha = 0.96 * (1 - dp);
            g.translate(cxp + drift * 0.6, cyp + drift);
            g.rotate(faceTurn * 0.12 + (sIdx - 1) * dp * 0.05);
            g.drawImage(img, 0, sy0, iw, ih / 3, -size / 2, -size * 0.485 + (size * 0.97 / 3) * sIdx, size, (size * 0.97) / 3);
            g.restore();
          }
        }
        // cracks tearing across the dial as it breaks
        g.save();
        g.strokeStyle = "rgba(254,243,199,0.85)";
        g.lineWidth = 1.6;
        g.globalAlpha = dp;
        for (let c = 0; c < 3; c++) {
          const sd = e.x * 0.31 + c * 17.3;
          const a0 = fxHash(sd) * Math.PI * 2;
          g.beginPath();
          let px = cxp;
          let py = cyp;
          g.moveTo(px, py);
          for (let sgIdx = 1; sgIdx <= 4; sgIdx++) {
            px += Math.cos(a0 + (fxHash(sd + sgIdx) - 0.5) * 0.9) * size * 0.11 * dp + Math.cos(a0) * size * 0.05;
            py += Math.sin(a0 + (fxHash(sd + sgIdx + 9) - 0.5) * 0.9) * size * 0.09 * dp + Math.sin(a0) * size * 0.04;
            g.lineTo(px, py);
          }
          g.stroke();
        }
        g.restore();
        fxShards(g, cxp, cyp, dp, e.x * 0.47, "#fcd34d", 10, 60, 0.15, 2.6);
      }
      // the hands: race on the effect's own clock, ease to a stop
      const handT = Math.max(0, elapsed - 0.12 * e.dur);
      const sweep = 7.5 * (1 - Math.pow(1 - Math.min(1, handT / (e.dur * 0.66)), 2.2));
      g.save();
      g.translate(cxp, cyp - 6);
      g.globalAlpha = 0.9 * fade * Math.min(1, slam * 2);
      g.strokeStyle = "#fef3c7";
      g.lineCap = "round";
      g.lineWidth = 3;
      g.save();
      g.rotate(-sweep);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -size * 0.21);
      g.stroke();
      g.restore();
      g.save();
      g.rotate(-sweep * 0.32);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -size * 0.15);
      g.stroke();
      g.restore();
      g.restore();
      return true;
    }
    case "holychain": {
      if (!fxReady("holychain")) return false;
      // The selected artwork stays as the ground SEAL under the
      // target's feet: it bursts out OVERSIZED, then visibly CINCHES
      // tight and keeps straining (a slow squeeze pulse runs for the
      // whole cast). The actual binding is drawn over it below:
      // chains flying in from different directions onto the target.
      // 起势 (k < 0.16): gold motes converge on the TARGET's body and
      // a thin ring contracts at its feet — the binding is foretold
      // before the first chain lands.
      if (k < 0.16) {
        const gp = k / 0.16;
        fxGather(g, e.x2, e.y2, 64, "#fde68a", gp, e.x2 * 0.43, 13, 0.85);
        g.save();
        g.globalAlpha = 0.6 * gp;
        g.strokeStyle = "#fbbf24";
        g.lineWidth = 1.8;
        g.beginPath();
        g.ellipse(e.x, e.y + 8, 120 * (1.2 - gp * 0.35), 120 * (1.2 - gp * 0.35) * 0.36, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      // the seal's own growth starts a beat AFTER the gather, so
      // the foretelling reads first, then the seal bursts out
      const grow = smooth01(seg(k, 0.05, 0.5));
      const overshoot = 1.1 - 0.1 * grow;
      const strain = 1 - 0.045 * (0.5 + 0.5 * Math.sin(now / 210));
      const s = (0.62 + 0.38 * grow) * overshoot * strain;
      const alpha = Math.min(1, k * 4.5) * (1 - Math.max(0, (k - 0.7) / 0.3) * 0.85);
      // the seal LIES ON THE GROUND at the target's ground point
      // (e.y): in the artwork the ground ellipse sits at ~87% of
      // the frame height, so the frame is anchored by that ellipse
      // — seal flat on the road, the artwork's chains rising out of
      // it — instead of the whole picture floating centred on the
      // target's body
      const size = 295 * s;
      const sealY = e.y + 8;
      fxGlow(g, e.x, sealY, 165, "#fbbf24", 0.44 * alpha * (0.8 + 0.2 * Math.sin(now / 210)));
      fxSprite(g, "holychain", e.x, sealY - size * 0.37, size, size, alpha, Math.sin(now / 340) * 0.03);
      // gold runes streaming around the seal's rim, flowing
      // continuously along its ground ellipse
      g.save();
      g.fillStyle = "#fde68a";
      for (let i = 0; i < 9; i++) {
        const a = now / 480 + (i * Math.PI * 2) / 9;
        const rx = Math.cos(a) * 108 * s;
        const ry = Math.sin(a) * 108 * s * 0.36;
        g.globalAlpha = alpha * (0.45 + 0.4 * Math.abs(Math.sin(now / 170 + i * 1.3)));
        g.save();
        g.translate(e.x + rx, sealY + ry);
        g.rotate(a + Math.PI / 2);
        g.fillRect(-1.4, -4.2, 2.8, 8.4);
        g.restore();
      }
      g.restore();
      // six chains converge on the SAME target from different
      // directions and lock its body fast (anchors: e.x2/e.y2)
      drawHolyChains(g, e.x2, e.y2, k, now, alpha);
      // 消散 (k > 0.78): gold ash lifts off the seal as the binding
      // burns out — the seal dies by its remains leaving
      fxAsh(g, e.x, sealY - 6, 90, "#fde68a", seg(k, 0.78, 1), e.x * 0.51, 10, 44);
      return true;
    }
    case "piercecircle": {
      // the launch array at the left of the screen (see the helper)
      drawPierceCircle(g, e.x, e.y, k, now);
      return true;
    }
    case "pierce": {
      if (!fxReady("pierce-arrow")) return false;
      // 精灵贯穿箭 — THREE SLIM starlight arrows in parallel (the
      // engine spawns one effect per arrow on its own row). Each is
      // deliberately LIGHT: a thin cyan-blue crystal arrow, a short
      // tight wake of small four-point stars, modest glow — nothing
      // like the single massive moon arrow of 终焉之箭. Flight is a
      // shallow projectile arc off the staff orb: it leaves angled
      // slightly up, crests early and settles down the far end of
      // its row, nose on the tangent the whole way.
      const travel = Math.min(1, k * 2.3);
      const head = projArc(e.x, e.y, e.x2, e.y2, travel, 30);
      const alpha = k < 0.55 ? 1 : 1 - (k - 0.55) * 2.2;
      // launch beat (k < 0.1): a hard star flash at the array's
      // mouth the instant the arrows leave it — the shot is an
      // event, not an appearance
      if (k < 0.1) {
        const lp = k / 0.1;
        fxGlow(g, e.x, e.y, 44 * (1 - lp * 0.4), "#7dd3fc", 0.8 * (1 - lp));
        fxSprite(g, "star-burst", e.x + 14, e.y, 54 * (0.6 + lp * 0.7), 36 * (0.6 + lp * 0.7), 0.9 * (1 - lp), now / 260, "lighter");
      }
      // SHARP, not soft (user: the arrows read too blurry): the
      // glow hugging the head is pulled in tight and faint, and the
      // additive ghosts are thinned right down — the smear is gone
      fxGlow(g, head.x, head.y, 32, "#7dd3fc", 0.3 * alpha);
      // two faint ghosts close behind the head — speed, not bulk
      for (const [gb, ga] of [
        [0.07, 0.13],
        [0.035, 0.22],
      ] as Array<[number, number]>) {
        const gp = projArc(e.x, e.y, e.x2, e.y2, Math.max(0, travel - gb), 30);
        fxSprite(g, "pierce-arrow", gp.x - Math.cos(gp.ang) * 68, gp.y - Math.sin(gp.ang) * 68, 330, 172, alpha * ga, gp.ang, "lighter");
      }
      fxSprite(g, "pierce-arrow", head.x - Math.cos(head.ang) * 68, head.y - Math.sin(head.ang) * 68, 330, 172, alpha * 0.98, head.ang);
      // a crisp VECTOR SPINE laid over the soft artwork in the
      // sprite's own frame (the artwork's shaft runs at local
      // y≈+3, tail ≈ −148, tip ≈ +120): a hard-edged bright shaft,
      // a faceted arrowhead and fletching fins, so the flying arrow
      // has a sharp readable silhouette instead of a glowing smudge
      g.save();
      g.translate(head.x - Math.cos(head.ang) * 68, head.y - Math.sin(head.ang) * 68);
      g.rotate(head.ang);
      g.globalAlpha = alpha * 0.92;
      g.lineCap = "round";
      g.strokeStyle = "rgba(56,189,248,0.8)";
      g.lineWidth = 5.5;
      g.beginPath();
      g.moveTo(-146, 3);
      g.lineTo(90, 3);
      g.stroke();
      g.strokeStyle = "rgba(255,255,255,0.98)";
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(-146, 3);
      g.lineTo(90, 3);
      g.stroke();
      // faceted head: bright leading face, ice-blue trailing face
      g.fillStyle = "rgba(224,242,254,0.95)";
      g.beginPath();
      g.moveTo(126, 3);
      g.lineTo(88, -11);
      g.lineTo(97, 3);
      g.closePath();
      g.fill();
      g.fillStyle = "rgba(147,197,253,0.95)";
      g.beginPath();
      g.moveTo(126, 3);
      g.lineTo(97, 3);
      g.lineTo(88, 17);
      g.closePath();
      g.fill();
      // fletching fins at the tail
      g.fillStyle = "rgba(125,211,252,0.9)";
      g.beginPath();
      g.moveTo(-128, 1);
      g.lineTo(-150, -11);
      g.lineTo(-142, 2);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(-128, 5);
      g.lineTo(-150, 17);
      g.lineTo(-142, 4);
      g.closePath();
      g.fill();
      g.restore();
      // a short comet of SMALL stars strung tight along the arc
      for (let i = 0; i < 4; i++) {
        const gp = projArc(e.x, e.y, e.x2, e.y2, Math.max(0, travel - 0.05 - i * 0.055), 30);
        fxSprite(g, "star-burst", gp.x, gp.y - 6 + Math.sin(now / 130 + i * 2.2) * 4, 26 - i * 4, 18 - i * 3, alpha * (0.75 - i * 0.15), now / 300 + i * 1.9, "lighter");
      }
      return true;
    }
    case "doomarrow": {
      if (!fxReady("doom-arrow")) return false;
      // 终焉之箭 — ONE colossal MOONLIGHT arrow, the opposite of the
      // pierce arrows in every way: a single huge silver-white shaft
      // (drawn ~1.45x its old size), a WIDE luminous ribbon trailing
      // the whole arc, crescent moons glinting in its wake, a heavy
      // slow flight and a glow that spills across the road. It rides
      // the same shallow projectile arc as any arrow shot — but at
      // legendary scale.
      // 起势 (k < 0.07): moonlight visibly CONVERGES on the staff orb
      // and the great arrow condenses out of it — it is gathered,
      // not spawned.
      if (k < 0.07) {
        const gp = k / 0.07;
        fxGather(g, e.x, e.y, 66, "#bfdbfe", gp, e.x * 0.37, 16, 0.8);
        fxGlow(g, e.x, e.y, 26 + 66 * gp, "#bfdbfe", 0.7 * gp);
        return true;
      }
      const p = seg(k, 0.07, 0.9);
      const head = projArc(e.x, e.y, e.x2, e.y2, p, 36);
      const alpha = 0.97 * (k > 0.8 ? Math.max(0, 1 - (k - 0.8) * 5) : 1);
      // the ribbon: the flown arc re-stroked as a broad moonlight
      // band — outer halo pass, then a bright core pass
      if (p > 0.02) {
        for (const [wdt, style] of [
          [26, "rgba(147,197,253,0.30)"],
          [9, "rgba(219,234,254,0.55)"],
          [3, "rgba(255,255,255,0.8)"],
        ] as Array<[number, string]>) {
          g.save();
          g.strokeStyle = style;
          g.lineWidth = wdt;
          g.lineCap = "round";
          g.globalAlpha = alpha;
          g.beginPath();
          const steps = 16;
          for (let i = 0; i <= steps; i++) {
            const pt = projArc(e.x, e.y, e.x2, e.y2, (p * i) / steps, 36);
            if (i === 0) g.moveTo(pt.x, pt.y);
            else g.lineTo(pt.x, pt.y);
          }
          g.stroke();
          g.restore();
        }
      }
      fxGlow(g, head.x, head.y, 150, "#bfdbfe", 0.6 * alpha);
      // crescents + big stars drifting in the wake
      for (let i = 0; i < 5; i++) {
        const gp = projArc(e.x, e.y, e.x2, e.y2, Math.max(0, p - 0.06 - i * 0.09), 36);
        if (i % 2 === 0) {
          g.save();
          g.globalAlpha = alpha * (0.75 - i * 0.11);
          g.fillStyle = "rgba(239,246,255,0.95)";
          drawCrescent(g, gp.x, gp.y - 14 - i * 3, 8 - i, now / 900 + i);
          g.restore();
        } else {
          fxSprite(g, "star-burst", gp.x, gp.y - 10, 44 - i * 5, 30 - i * 3, alpha * (0.7 - i * 0.1), now / 260 + i, "lighter");
        }
      }
      // ghost afterimages of the great arrow itself
      for (const [gb, ga] of [
        [0.08, 0.26],
        [0.04, 0.42],
      ] as Array<[number, number]>) {
        const gp = projArc(e.x, e.y, e.x2, e.y2, Math.max(0, p - gb), 36);
        fxSprite(g, "doom-arrow", gp.x - Math.cos(gp.ang) * 90, gp.y - Math.sin(gp.ang) * 90, 428, 760, alpha * ga, gp.ang - 2.04, "lighter");
      }
      // the sprite's arrow points down-left (head at its bottom-left,
      // ~2.04 rad); rotate that onto the flight direction
      fxSprite(g, "doom-arrow", head.x - Math.cos(head.ang) * 90, head.y - Math.sin(head.ang) * 90, 428, 760, alpha, head.ang - 2.04);
      return true;
    }
    case "doomburst": {
      if (!fxReady("star-burst")) return false;
      // 终焉之箭's hit burst, staged in four beats (reworked
      // 2026-12-13 — it used to be ONE star picture scaling up and
      // fading, the plainest envelope in the game):
      //   k < 0.22   起势 — moonlight motes spiral into the strike
      //              point as the great arrow's force gathers;
      //   0.22–0.45  命中 — a white-blue flash core spikes and star
      //              shards burst out on gravity arcs, ring racing;
      //   0.4–0.8    余光 — the star-burst artwork lingers small and
      //              turning as residual radiance while crescents
      //              glint off the shards' paths;
      //   0.75–1     消散 — pale ash motes drift up and thin out.
      const seed = e.x * 0.67 + e.y;
      if (k < 0.22) {
        fxGather(g, e.x, e.y - 8, 74 * rankSc, "#bfdbfe", k / 0.22, seed, 15, 0.75);
        fxGlow(g, e.x, e.y - 6, 60 * rankSc * (k / 0.22), "#93c5fd", 0.4 * (k / 0.22));
        return true;
      }
      if (k < 0.45) {
        const fp = seg(k, 0.22, 0.45);
        const fg = g.createRadialGradient(e.x, e.y - 8, 1, e.x, e.y - 8, 92 * rankSc);
        fg.addColorStop(0, `rgba(255,255,255,${0.95 * (1 - fp)})`);
        fg.addColorStop(0.4, `rgba(191,219,254,${0.75 * (1 - fp)})`);
        fg.addColorStop(1, "rgba(147,197,253,0)");
        g.save();
        g.fillStyle = fg;
        g.beginPath();
        g.arc(e.x, e.y - 8, 92 * rankSc, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      fxShards(g, e.x, e.y - 6, seg(k, 0.22, 0.8), seed + 7, "#dbeafe", 15, 130 * rankSc, 0.5, 3.2);
      fxShards(g, e.x, e.y - 6, seg(k, 0.26, 0.84), seed + 23, "#93c5fd", 9, 92 * rankSc, 0.62, 2.3);
      fxImpactRing(g, e.x, e.y + 8, seg(k, 0.24, 0.62), 120 * rankSc, "rgba(191,219,254,0.9)", 2.6);
      if (k > 0.38) {
        const rp = seg(k, 0.38, 1);
        fxGlow(g, e.x, e.y - 6, 68 * rankSc, "#93c5fd", 0.5 * (1 - rp));
        fxSprite(g, "star-burst", e.x, e.y - 8, (120 + 40 * rp) * rankSc, (120 + 40 * rp) * rankSc * 0.67, (1 - rp) * 0.85, now / 500, "lighter");
        // crescents glinting in the residue
        g.save();
        g.fillStyle = "rgba(239,246,255,0.9)";
        for (let i = 0; i < 3; i++) {
          const sd = seed + i * 13.7;
          g.globalAlpha = (1 - rp) * (0.4 + 0.4 * Math.abs(Math.sin(now / 210 + i * 2.1)));
          drawCrescent(g, e.x + (fxHash(sd) - 0.5) * 90 * rankSc, e.y - 16 - fxHash(sd + 1) * 26, 5 - i, now / 800 + i);
        }
        g.restore();
      }
      fxAsh(g, e.x, e.y - 8, 60 * rankSc, "#bfdbfe", seg(k, 0.7, 1), seed + 41, 11, 40);
      return true;
    }
    case "fireball": {
      if (!fxReady("fireball-ball")) return false;
      // 爆裂火球， one continuous timeline (merged 2026-12-13):
      //   k < 0.09   起势 — fire motes spiral into the staff orb and
      //              the ball condenses there, swelling to full size;
      //   0.09–0.42  过程 — the ball sails its true projectile
      //              parabola, rolling, shedding an ember stream;
      //   k = 0.42   命中 — the blast ignites ON the landing frame
      //              (fxExplosionAt runs its own four beats from
      //              there; nothing explodes before the ball lands).
      const blastSc = 1.5 * (1 + 0.13 * ((e.mag ?? 1) - 1));
      if (k >= 0.42) {
        return fxExplosionAt(g, e.x2, e.y2, blastSc, 0.25 + seg(k, 0.42, 1) * 0.75, now);
      }
      const lift = lobLift(e.x, e.y, e.x2, e.y2);
      if (k < 0.09) {
        const gp = k / 0.09;
        fxGather(g, e.x, e.y, 54, "#fdba74", gp, e.x2 * 0.53, 14, 0.8);
        fxGlow(g, e.x, e.y, 30 + 40 * gp, "#f97316", 0.65 * gp);
        const bs = 93 * (0.25 + 0.75 * smooth01(gp));
        fxSprite(g, "fireball-ball", e.x, e.y, bs, bs * 0.78, 0.97 * Math.min(1, gp * 2), now / 130);
        return true;
      }
      const p = seg(k, 0.09, 0.42);
      for (const [back, al, sz] of [
        [0.15, 0.16, 57],
        [0.07, 0.32, 73],
        [0, 0.97, 93],
      ] as Array<[number, number, number]>) {
        const q = Math.max(0, p - back);
        const pos = projArc(e.x, e.y, e.x2, e.y2, q, lift);
        if (back === 0) fxGlow(g, pos.x, pos.y, 62, "#f97316", 0.55);
        // the ball ROLLS through the air: continuous spin, and its
        // flame skin breathes with a fast flicker
        fxSprite(g, "fireball-ball", pos.x, pos.y, sz * (1 + 0.05 * Math.sin(now / 60 + q * 9)), sz * 0.78 * (1 + 0.05 * Math.cos(now / 55 + q * 7)), al, now / 130 + q * 2);
      }
      // ember stream shedding off the same parabolic flight path
      if (p > 0.04) {
        g.save();
        g.fillStyle = "#fdba74";
        for (let i = 0; i < 11; i++) {
          const seed = e.x * 0.71 + i * 5.1;
          const q = Math.max(0, p - 0.05 - fxHash(seed) * 0.3);
          const pos = projArc(e.x, e.y, e.x2, e.y2, q, lift);
          const fx = pos.x + (fxHash(seed + 1) - 0.5) * 16;
          const fy = pos.y + (fxHash(seed + 2) - 0.5) * 14 + (p - q) * 26;
          g.globalAlpha = 0.7 * (0.5 + 0.5 * Math.abs(Math.sin(now / 65 + i * 2.9)));
          g.beginPath();
          g.arc(fx, fy, 1.4 + fxHash(seed + 3) * 1.7, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
      }
      return true;
    }
    case "arcfire": {
      if (!fxReady("fireball-small")) return false;
      // 小火球， one continuous timeline (merged 2026-12-13):
      //   k < 0.07   起势 — a small flame condenses at the staff orb;
      //   0.07–0.47  过程 — the compact ball lobs over on its
      //              parabola, embers streaming off the path;
      //   k = 0.47   命中 — the small blast ignites on the landing
      //              frame (fxExplosionAt, star-scaled via mag).
      const blastSc = 0.95 * (1 + 0.13 * ((e.mag ?? 1) - 1));
      if (k >= 0.47) {
        return fxExplosionAt(g, e.x2, e.y2, blastSc, 0.25 + seg(k, 0.47, 1) * 0.75, now);
      }
      const lift = lobLift(e.x, e.y, e.x2, e.y2);
      if (k < 0.07) {
        const gp = k / 0.07;
        fxGather(g, e.x, e.y, 40, "#fdba74", gp, e.x2 * 0.61, 10, 0.8);
        const bs = 81 * (0.3 + 0.7 * smooth01(gp));
        fxSprite(g, "fireball-small", e.x, e.y, bs, bs * 0.78, 0.97 * Math.min(1, gp * 2), now / 130);
        return true;
      }
      const p = seg(k, 0.07, 0.47);
      for (const [back, al, sz] of [
        [0.13, 0.18, 49],
        [0.06, 0.34, 63],
        [0, 0.97, 81],
      ] as Array<[number, number, number]>) {
        const q = Math.max(0, p - back);
        const pos = projArc(e.x, e.y, e.x2, e.y2, q, lift);
        if (back === 0) fxGlow(g, pos.x, pos.y, 52, "#f97316", 0.5);
        fxSprite(g, "fireball-small", pos.x, pos.y, sz * (1 + 0.05 * Math.sin(now / 60 + q * 9)), sz * 0.78, al, now / 130 + q * 2);
      }
      if (p > 0.04) {
        g.save();
        g.fillStyle = "#fdba74";
        for (let i = 0; i < 10; i++) {
          const seed = e.x * 0.71 + i * 5.7;
          const q = Math.max(0, p - 0.05 - fxHash(seed) * 0.3);
          const pos = projArc(e.x, e.y, e.x2, e.y2, q, lift);
          const fx = pos.x + (fxHash(seed + 1) - 0.5) * 14;
          const fy = pos.y + (fxHash(seed + 2) - 0.5) * 12 + (p - q) * 30;
          g.globalAlpha = 0.65 * (0.5 + 0.5 * Math.abs(Math.sin(now / 65 + i * 3.3)));
          g.beginPath();
          g.arc(fx, fy, 1.3 + fxHash(seed + 3) * 1.5, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
      }
      return true;
    }
    case "arclight": {
      if (!fxReady("bolt-blue")) return false;
      // 闪电箭， staged (reworked 2026-12-13):
      //   k < 0.12   起势 — charge crackles INTO the staff orb, the
      //              bolt condenses there before it is loosed;
      //   0.12–0.8   过程 — the bolt-arrow rides its parabola, a live
      //              channel trailing back to the orb, sparks
      //              crawling the arc behind the head;
      //   0.8–1      命中/消散 — on arrival the head bursts into
      //              electric shards on gravity arcs while the
      //              trailing channel dies back and goes dark.
      if (k < 0.12) {
        const gp = k / 0.12;
        fxGather(g, e.x, e.y, 46, "#c4b5fd", gp, e.x2 * 0.47, 11, 0.85);
        fxGlow(g, e.x, e.y, 20 + 30 * gp, "#a78bfa", 0.65 * gp);
        fxSprite(g, "star-burst", e.x, e.y, 30 + 24 * gp, 22 + 16 * gp, 0.8 * gp, now / 300, "lighter");
        return true;
      }
      const lift = lobLift(e.x, e.y, e.x2, e.y2);
      if (k < 0.8) {
        const p = seg(k, 0.12, 0.8);
        const head = projArc(e.x, e.y, e.x2, e.y2, p, lift);
        fxBolt(g, e.x, e.y, head.x, head.y, 0.92, now, false, "bolt-blue");
        // sparks crawling along the parabola behind the head,
        // snapping on and off at mains frequency
        for (let i = 1; i <= 3; i++) {
          const q = Math.max(0, p - i * 0.13);
          if (q <= 0) continue;
          const sp = projArc(e.x, e.y, e.x2, e.y2, q, lift);
          fxSprite(g, "star-burst", sp.x, sp.y, 34 - i * 5, 23 - i * 3, 0.65 * (0.4 + 0.6 * Math.abs(Math.sin(now / 47 + i * 2.2))), now / 300 + i, "lighter");
        }
        fxGlow(g, head.x, head.y, 47, "#a78bfa", 0.6);
        fxSprite(g, "star-burst", head.x, head.y, 53, 36, 0.85, now / 400, "lighter");
        return true;
      }
      // 命中： the head arrives and bursts; the channel dies back
      const ip = seg(k, 0.8, 1);
      fxBolt(g, e.x, e.y, e.x2, e.y2, 0.92 * (1 - ip), now, false, "bolt-blue", ip);
      fxGlow(g, e.x2, e.y2, 52, "#a78bfa", 0.65 * (1 - ip * 0.6));
      fxSprite(g, "star-burst", e.x2, e.y2, 62 + ip * 30, 42 + ip * 20, 0.9 * (1 - ip * 0.7), now / 400, "lighter");
      fxShards(g, e.x2, e.y2, ip, e.x2 * 0.53 + e.y2, "#ddd6fe", 11, 95, 0.4, 2.6);
      return true;
    }
    case "lightning": {
      if (!fxReady("bolt")) return false;
      fxBolt(g, e.x, e.y, e.x2, e.y2, (1 - k * 0.55) * 0.95, now, true, "bolt", k);
      // a thinner branch bolt forks off the main channel once the
      // leader has passed its root, jittering to its own rhythm so
      // the strike dances instead of hanging
      const mx = e.x + (e.x2 - e.x) * 0.55;
      const my = e.y + (e.y2 - e.y) * 0.55;
      const jx = Math.sin(now / 41 + e.x) * 14;
      const jy = Math.cos(now / 53 + e.y) * 8;
      if (k > 0.2) fxBolt(g, mx, my, mx + (e.x2 - e.x) * 0.22 + jx, my + 26 + jy, (1 - k * 0.55) * 0.5, now + 300, false, "bolt", seg(k, 0.2, 1));
      return true;
    }
    case "icefall": {
      if (!fxReady("ice-crystal")) return false;
      const sc = 1 + 0.15 * ((e.mag ?? e.x2 ?? 1) - 1);
      // 冰锥术， one continuous timeline (merged 2026-12-13):
      //   k < 0.1    起势 — frost motes gather over the strike ring
      //              and the ring brightens as the cone forms above;
      //   0.1–0.55   过程 — the cone dives its parabola, point on the
      //              tangent, speed streaks tearing behind it;
      //   k = 0.55   命中 — ice shards burst on gravity arcs and a
      //              frost ring races across the ground;
      //   0.55–1     余势/消散 — a crystal erupts out of the crater
      //              (growth reveal), holds, then melts away into
      //              drifting frost ash instead of fading whole.
      if (k < 0.1) {
        const gp = k / 0.1;
        fxGather(g, e.x, e.y - 30, 60 * sc, "#bae6fd", gp, e.x * 0.83, 12, 0.7);
        g.save();
        g.globalAlpha = 0.25 + 0.5 * gp;
        g.strokeStyle = "#a78bfa";
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(e.x, e.y + 10, 52 * sc, 16 * sc, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
        return true;
      }
      if (k < 0.55) {
        const fk = seg(k, 0.1, 0.55);
        const pos = projArc(e.x + 55 * sc, e.y - 300, e.x, e.y, fk, 26);
        const cy = pos.y;
        g.save();
        g.globalAlpha = 0.55;
        g.strokeStyle = "#a78bfa";
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(e.x, e.y + 10, 52 * sc, 16 * sc, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
        // speed streaks tearing along the fall line behind the spike
        const dx = Math.cos(pos.ang);
        const dy = Math.sin(pos.ang);
        g.save();
        g.strokeStyle = "rgba(199,210,254,0.6)";
        g.lineWidth = 1.6;
        for (let i = -1; i <= 1; i++) {
          const bx = pos.x - dy * i * 15 * sc - dx * 62 * sc;
          const by = cy - 32 + dx * i * 15 * sc - dy * 62 * sc;
          const sl = (26 + ((now / 7 + i * 13) % 22)) * sc;
          g.globalAlpha = 0.35 + 0.3 * Math.abs(Math.sin(now / 80 + i));
          g.beginPath();
          g.moveTo(bx, by);
          g.lineTo(bx - dx * sl, by - dy * sl);
          g.stroke();
        }
        g.restore();
        fxGlow(g, pos.x, cy - 20, 80 * sc, "#818cf8", 0.48);
        // the spike's point swings onto the fall line as it dives
        const tilt = Math.max(-0.6, Math.min(0.6, pos.ang - Math.PI / 2)) + Math.sin(now / 120) * 0.02;
        fxSprite(g, "ice-crystal", pos.x, cy - 32, 122 * sc, 143 * sc, Math.min(1, 0.45 + fk * 0.6), tilt);
        return true;
      }
      // 命中 + eruption on the landing frame
      const ip = seg(k, 0.55, 1);
      fxShards(g, e.x, e.y + 4, seg(k, 0.55, 0.85), e.x * 0.83, "#e0f2fe", 13, 120 * sc, 0.65, 3.6);
      fxImpactRing(g, e.x, e.y + 12, seg(k, 0.55, 0.8), 96 * sc, "rgba(165,243,252,0.9)", 2.6);
      const grow = smooth01(seg(k, 0.55, 0.78));
      const melt = seg(k, 0.86, 1);
      fxGlow(g, e.x, e.y + 12, 70 * sc, "#c4b5fd", 0.46 * (1 - ip * 0.5));
      if (!fxGrowB(g, "ice-crystal", e.x, e.y + 16, 86 * sc, 100 * sc, 1 - melt, grow, 1, true)) {
        fxSprite(g, "ice-crystal", e.x, e.y + 16 - 50 * sc * grow, 86 * sc, 100 * sc, 1 - melt, Math.PI + Math.sin(now / 150) * 0.05);
      }
      fxEmbers(g, e.x, e.y + 8, 44 * sc, now, 0.6 * (1 - ip * 0.5) * (1 - melt), "#bae6fd", 9);
      // 消散： the crystal melts into frost ash drifting off
      fxAsh(g, e.x, e.y - 6, 52 * sc, "#e0f2fe", melt, e.x * 0.91, 10, 34);
      return true;
    }
    case "shatter": {
      if (!fxReady("ice-crystal")) return false;
      const sc = 1 + 0.16 * ((e.x2 || 1) - 1);
      const grow = Math.min(1, k * 2.4);
      fxGlow(g, e.x, e.y + 12, 70 * sc, "#c4b5fd", 0.46 * (1 - k * 0.5));
      // the crystal ERUPTS out of the ground: clipped growth reveal
      // instead of a whole picture scaling up
      if (!fxGrowB(g, "ice-crystal", e.x, e.y + 16, 86 * sc, 100 * sc, 1 - Math.max(0, k - 0.55) * 2, grow, 1, true)) {
        fxSprite(g, "ice-crystal", e.x, e.y + 16 - 50 * sc * grow, 86 * sc, 100 * sc, 1 - Math.max(0, k - 0.55) * 2, Math.PI + Math.sin(now / 150) * 0.05);
      }
      fxEmbers(g, e.x, e.y + 8, 44 * sc, now, 0.6 * (1 - k * 0.5), "#bae6fd", 9);
      return true;
    }
    case "frostburst": {
      if (!fxReady("ice-crystal")) return false;
      const sc = 1 + 0.12 * ((e.x2 || 1) - 1);
      // staged (reworked 2026-12-13): the freeze-hit opens with a
      // BURST of ice shards on gravity arcs (命中）, the crystal
      // then erupts out of the burst point (growth reveal), and at
      // the end it melts into frost ash instead of fading whole
      fxShards(g, e.x, e.y + 6, seg(k, 0, 0.5), e.x * 0.79, "#e0f2fe", 10, 92 * sc, 0.7, 3);
      fxImpactRing(g, e.x, e.y + 12, seg(k, 0, 0.45), 74 * sc, "rgba(165,243,252,0.85)", 2.2);
      const grow = smooth01(seg(k, 0.06, 0.5));
      const melt = seg(k, 0.8, 1);
      fxGlow(g, e.x, e.y + 10, 82 * sc, "#7dd3fc", 0.5 * (1 - k));
      if (!fxGrowB(g, "ice-crystal", e.x, e.y + 12, 78 * sc, 91 * sc, (1 - k * k) * (1 - melt * 0.5), grow, 1, true)) {
        fxSprite(g, "ice-crystal", e.x, e.y + 12 - 39 * sc * grow, 78 * sc, 91 * sc, (1 - k * k) * (1 - melt * 0.5), Math.PI);
      }
      fxAsh(g, e.x, e.y - 2, 46 * sc, "#e0f2fe", melt, e.x * 0.87, 8, 26);
      return true;
    }
    case "vineburst": {
      if (!fxReady("vinebind")) return false;
      const sc = 1 + 0.12 * ((e.x2 || 1) - 1);
      const h = 208 * sc;
      // 藤蔓 burst, staged (reworked 2026-12-13):
      //   k < 0.16   起势 — the soil TREMBLES: dirt and leaf flecks
      //              burst out of the strike ring, green motes
      //              gather at the base, the ground ring contracts;
      //   0.1–0.5    过程 — the vines erupt upward (ground-up growth
      //              reveal, unchanged artwork) and writhe;
      //   0.45–0.62  命中 — the tangle SNAPS tight: one hard squeeze
      //              pulse and a spray of torn leaves;
      //   0.78–1     消散 — leaves detach and drift off on the wind,
      //              the tangle slackens as it dies.
      if (k < 0.16) {
        const gp = k / 0.16;
        fxShards(g, e.x, e.y + 14, gp, e.x * 0.59, "#84cc16", 8, 62 * sc, 0.75, 2.6);
        fxShards(g, e.x, e.y + 14, gp, e.x * 0.59 + 19, "#a16207", 6, 48 * sc, 0.8, 2.2);
        fxGather(g, e.x, e.y + 10, 56 * sc, "#86efac", gp, e.x * 0.63, 10, 0.4);
      }
      const grow = smooth01(seg(k, 0.08, 0.5));
      const snap = k > 0.45 && k < 0.62 ? Math.sin(seg(k, 0.45, 0.62) * Math.PI) * 0.09 : 0;
      const slack = seg(k, 0.78, 1) * 0.05;
      const squeeze = 1 - 0.05 * (0.5 + 0.5 * Math.sin(now / 260)) - snap + slack;
      fxGlow(g, e.x, e.y + 12, 92 * sc, "#22c55e", 0.38 * (1 - k));
      if (!fxGrowB(g, "vinebind", e.x, e.y + 18, h * 0.555, h, 1 - k * k, grow, squeeze)) {
        fxSpriteB(g, "vinebind", e.x, e.y + 18, h * 0.555 * grow, h * grow, 1 - k * k, Math.sin(now / 300) * 0.02);
      }
      if (k > 0.45 && k < 0.75) {
        fxShards(g, e.x, e.y - 30 * sc, seg(k, 0.45, 0.75), e.x * 0.67, "#4ade80", 7, 55 * sc, 0.3, 2.8);
      }
      fxAsh(g, e.x, e.y - 20 * sc, 60 * sc, "#86efac", seg(k, 0.78, 1), e.x * 0.71, 9, 26);
      return true;
    }
    case "windwave": {
      if (!fxReady("windwall")) return false;
      const sc = e.x2 >= 2 ? 1.45 : 1;
      const frontX = e.x - 24 + k * 255 * sc;
      const alpha = (1 - k * 0.45) * Math.min(1, k * 5 + 0.25);
      // the wall STANDS on the road: anchored by its base at the
      // ground point, not centred — its foot can no longer sink
      // below the road surface
      const wallH = 265 * sc;
      const baseY = e.y + 16;
      fxSprite(g, "windwall", frontX - 26, baseY - wallH / 2, 445 * sc, wallH, alpha);
      // wind streaming THROUGH the wall: fast streaks and carried
      // dust racing ahead of the front for its whole travel
      g.save();
      g.strokeStyle = "rgba(224,242,254,0.75)";
      for (let i = 0; i < 12; i++) {
        const seed = e.x * 0.97 + i * 6.9;
        const ph = (now / (300 + fxHash(seed) * 160) + fxHash(seed + 2)) % 1;
        const sx = frontX - 130 * sc + ph * 260 * sc;
        const sy = baseY - wallH + 18 + fxHash(seed + 1) * (wallH - 36) + Math.sin(now / 120 + i * 2.1) * 5;
        g.globalAlpha = alpha * Math.sin(ph * Math.PI) * 0.8;
        g.lineWidth = 1.4 + fxHash(seed + 3) * 1.2;
        g.beginPath();
        g.moveTo(sx - 20 - fxHash(seed + 3) * 22, sy);
        g.lineTo(sx, sy);
        g.stroke();
      }
      g.restore();
      // debris CARRIED by the gust (reworked 2026-12-13): leaves and
      // grit are scooped at the wall's foot, hurled forward on real
      // ballistic arcs — up, over, and down ahead of the front —
      // each tumbling on its own cycle, so the wind visibly MOVES
      // matter instead of only streaking past it
      g.save();
      for (let i = 0; i < 10; i++) {
        const seed = e.x * 1.13 + i * 8.7;
        const ph = (now / (560 + fxHash(seed) * 300) + fxHash(seed + 2)) % 1;
        const dx = frontX - 20 + ph * 190 * sc;
        const dy = baseY - 6 - Math.sin(ph * Math.PI) * (44 + fxHash(seed + 1) * 66) * sc + ph * ph * 30;
        g.globalAlpha = alpha * Math.sin(ph * Math.PI) * 0.9;
        g.fillStyle = i % 3 === 0 ? "#5eead4" : i % 3 === 1 ? "#a7f3d0" : "#d6d3d1";
        g.save();
        g.translate(dx, dy);
        g.rotate(ph * (7 + fxHash(seed + 3) * 6) + i);
        g.fillRect(-3.2, -1.4, 6.4, 2.8);
        g.restore();
      }
      g.restore();
      // 消散 (k > 0.8): the wall's leading edge frays into shards
      // that tumble ahead and die as the gust spends itself
      fxShards(g, frontX + 30 * sc, baseY - wallH * 0.4, seg(k, 0.8, 1), e.x * 1.31, "#99f6e4", 8, 70 * sc, 0.25, 2.6);
      return true;
    }
    case "stormwind": {
      if (!fxReady("windwall")) return false;
      const frontX = -210 + k * 1440;
      const cy = (26 + e.y + 18) / 2;
      fxSprite(g, "windwall", frontX - 30, cy, 930, 545, (1 - k) * 0.95);
      // the great wind ROARS across the whole field: layered streaks
      // at three depths all streaming the same way
      g.save();
      g.strokeStyle = "rgba(224,242,254,0.8)";
      for (let i = 0; i < 24; i++) {
        const seed = i * 8.3 + 3;
        const ph = (now / (240 + fxHash(seed) * 200) + fxHash(seed + 2)) % 1;
        const sx = -40 + ph * (W + 120);
        const sy = 60 + fxHash(seed + 1) * (H - 130) + Math.sin(now / 140 + i * 1.7) * 6;
        g.globalAlpha = (1 - k) * Math.sin(ph * Math.PI) * 0.75;
        g.lineWidth = 1.3 + fxHash(seed + 3) * 1.6;
        g.beginPath();
        g.moveTo(sx - 26 - fxHash(seed + 3) * 30, sy);
        g.lineTo(sx, sy);
        g.stroke();
      }
      g.restore();
      // debris field (reworked 2026-12-13): the gale carries real
      // matter across the whole screen — leaves and grit tumbling
      // on ballistic arcs at three depths, denser near the front
      g.save();
      for (let i = 0; i < 16; i++) {
        const seed = i * 11.9 + 7;
        const ph = (now / (620 + fxHash(seed) * 380) + fxHash(seed + 2)) % 1;
        const dx = -30 + ph * (W + 90);
        const dy = 70 + fxHash(seed + 1) * (H - 170) - Math.sin(ph * Math.PI) * 26 + ph * ph * 36;
        g.globalAlpha = (1 - k) * Math.sin(ph * Math.PI) * 0.85;
        g.fillStyle = i % 3 === 0 ? "#5eead4" : i % 3 === 1 ? "#a7f3d0" : "#e7e5e4";
        g.save();
        g.translate(dx, dy);
        g.rotate(ph * (8 + fxHash(seed + 3) * 7) + i * 1.3);
        const sz = 2.4 + fxHash(seed + 4) * 2.6;
        g.fillRect(-sz, -sz * 0.42, sz * 2, sz * 0.84);
        g.restore();
      }
      g.restore();
      return true;
    }
    case "dragonfire": {
      if (!fxReady("dragon-breath")) return false;
      const len = e.x2 - e.x;
      const alpha = (0.84 + 0.16 * Math.sin(now / 47)) * (1 - k * 0.55) * Math.min(1, k * 5);
      // 古龙吐息： a dragon REACHES IN from off-screen left — only
      // its head and a stretch of neck cross the screen edge. It
      // lunges in over the first third of the cast, holds breathing
      // fire, then withdraws back out as the cast ends. The head is
      // the SAME selected artwork's own dragon (cropped from the
      // breath sheet as the "dragon-head" sprite; its maw sits at
      // ~68% of the crop's width / ~52% of its height (measured on
      // the handbook-round sheet), and the breath sheet is aligned
      // so its cone pours out of that maw: the sheet's own maw lies
      // at ~30% of its width, so the sheet centre goes 0.2 sheet-
      // widths right of the head's maw.
      const enter = smooth01(Math.min(1, k * 3.4));
      const out = k > 0.78 ? (k - 0.78) / 0.22 : 0;
      const slide = (1 - enter) * -200 - out * out * 160;
      const headH = 330;
      const headW = headH * 0.98;
      const hx = 66 + slide;
      // the dragon SWIMS while it breathes (user ask, 2026-12-12):
      // a slow wave TRAVELS along its body — the phase runs from
      // the head (u ≈ 0.68) back down the neck (u → 0), and the
      // amplitude grows toward the neck, so the body undulates
      // like a swimming serpent instead of bobbing as one board.
      // The head rides the wave's front, and the maw — and with it
      // the whole breath cone — tracks the head's slice of the
      // wave, so jaw and fire never part company.
      const swim = (u: number) =>
        Math.sin(now / 340 - u * 2.7) * 8 * Math.pow(1 - u, 1.3) + Math.sin(now / 190 + 1.3) * 2.2;
      const hy = e.y2 - 150 + swim(0.85);
      const mawX = hx + (0.68 - 0.5) * headW;
      const mawY = hy + (0.52 - 0.5) * headH;
      const surge = 1 + Math.sin(now / 130) * 0.03 + Math.sin(now / 57) * 0.015;
      // the cone's root hangs on the maw and tilts with the head's
      // nod (the wave's slope at the head), so the fire sways as
      // one body with the dragon
      const coneTilt = 0.028 * Math.sin(now / 340 - 1.8);
      // FAN FLAME, SPLIT LAYER (user spec, 2026-12-13): the breath
      // is no longer the still breath SHEET pasted in front of the
      // maw. The seamless flame band UV-scrolls along +X inside a
      // fan clip (fast main river + slower offset haze twin + a
      // fastest white-hot core pass — see drawFlameBand), so the
      // fire visibly ROLLS out of the mouth for the whole cast.
      // The old sheet draws remain only as the loading fallback.
      // Ignition / burnout staging (2026-12-13): the band does not
      // start at full length — it IGNITES at the maw and the flame
      // front races out to full reach over the first fifth of the
      // cast; at the end the front dies back toward the maw as the
      // dragon's breath runs out, instead of the whole fan fading.
      const coneH = 330 * surge;
      const ignite = smooth01(seg(k, 0.03, 0.22));
      const burnout = k > 0.8 ? 1 - seg(k, 0.8, 1) * 0.88 : 1;
      const bandLen = Math.max(30, (e.x2 - mawX) * 1.02 * ignite * burnout);
      if (k < 0.1) {
        // the maw CHARGES before the first flame: fire gathers in
        // the dragon's throat, embers sucking inward toward it
        fxGather(g, mawX + 14, mawY + 6, 52, "#fdba74", seg(k, 0, 0.1), e.x * 0.31, 10, 0.7);
        fxGlow(g, mawX + 8, mawY + 6, 24 + 44 * seg(k, 0, 0.1), "#f97316", 0.75 * seg(k, 0, 0.1) * alpha);
      }
      const bandReady = fxReady("flame-band");
      const bandOk = bandReady && ignite > 0.02 ? drawFlameBand(g, mawX, mawY + 8, bandLen, coneH, alpha, now, 0.02 + coneTilt) : false;
      // the sheet fallback runs ONLY while the band sprite loads —
      // during the ignition / burnout beats bandOk is false on
      // purpose and the maw charge is the whole visual
      if (!bandOk && !bandReady) {
        const w = len * 1.0;
        const sheetCx = mawX + 0.2 * w * surge;
        fxSprite(g, "dragon-breath", sheetCx, mawY + 12, w * surge, 398 * surge, alpha, 0.05 + coneTilt);
        fxSprite(g, "dragon-breath", sheetCx + w * 0.03, mawY + 20 + Math.sin(now / 170 + 2) * 2, w * 0.82 * (1 + Math.sin(now / 97 + 1) * 0.05), 312, alpha * 0.52, 0.03 + coneTilt, "lighter");
        fxSprite(g, "dragon-breath", sheetCx - w * 0.03, mawY + 5 + Math.sin(now / 240 + 4) * 2, w * 0.6 * (1 + Math.sin(now / 83 + 3) * 0.06), 252, alpha * 0.48, 0.07 + coneTilt, "lighter");
      }
      // the dragon itself, over the sheet: head + neck at the edge,
      // the rest of it still outside the screen — drawn in slices
      // riding the swim wave, neck swinging widest, head steady
      fxGlow(g, mawX, mawY, 60, "#fbbf24", 0.5 * alpha);
      drawSwimSprite(g, "dragon-head", hx, hy, headW, headH, alpha * Math.min(1, k * 5), swim);
      // the lower jaw WORKS on the breath (user spec: a jaw that
      // opens and closes, not one frozen gape): the head art's jaw
      // region (front-lower crop) is redrawn a few px lower on its
      // own slow cycle, riding the same swim slice as the head, so
      // the mouth visibly labours while the band pours out of it
      {
        const headUrl = FX_URLS["dragon-head"];
        const headImg = headUrl ? spriteImage(headUrl) : null;
        if (headImg && imgReady(headImg)) {
          const jawOpen =
            (0.5 + 0.5 * Math.sin(now / 260)) * 5.5 * Math.min(1, k * 4) * (k > 0.8 ? Math.max(0, 1 - (k - 0.8) / 0.2) : 1);
          if (jawOpen > 0.4) {
            const iw = headImg.naturalWidth;
            const ih = headImg.naturalHeight;
            g.save();
            g.globalAlpha = Math.min(1, alpha * Math.min(1, k * 5));
            g.drawImage(
              headImg,
              iw * 0.55,
              ih * 0.56,
              iw * 0.43,
              ih * 0.3,
              hx - headW / 2 + headW * 0.55,
              hy - headH / 2 + headH * 0.56 + swim(0.75) + jawOpen,
              headW * 0.43,
              headH * 0.3,
            );
            g.restore();
          }
        }
      }
      // flame stream: bright motes racing down the cone, spawning
      // at the dragon's maw and guttering at the fan's edge
      g.save();
      g.fillStyle = "rgba(254,215,170,0.9)";
      for (let i = 0; i < 20; i++) {
        const seed = e.x * 0.31 + i * 7.7;
        const f = ((now / (520 + fxHash(seed) * 260) + fxHash(seed + 2)) % 1) as number;
        g.globalAlpha = alpha * (1 - f) * 0.9;
        g.beginPath();
        g.arc(mawX + (e.x2 - mawX) * f, mawY + 152 - Math.sin(f * 5 + i * 9.1) * (10 + f * 22) - f * 10, (1.9 - f * 0.8) * (1 + fxHash(seed) * 0.7), 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      // BIG embers sprayed live from the maw (user spec): chunky
      // sparks and cinders born at the mouth and hurled right down
      // the cone, spreading as the fan widens, guttering at the far
      // edge — the particle layer that keeps the scrolling band
      // from ever reading as a moving picture
      g.save();
      for (let i = 0; i < 14; i++) {
        const seed = e.x * 0.43 + i * 11.7;
        const f = (now / (430 + fxHash(seed) * 240) + fxHash(seed + 2)) % 1;
        const spread = (fxHash(seed + 1) - 0.5) * (14 + f * coneH * 0.44);
        const ex = mawX + (e.x2 - mawX) * f;
        const ey = mawY + 8 + spread + Math.sin(f * 6 + i * 7.3) * 4;
        g.globalAlpha = alpha * (1 - f) * (0.6 + 0.4 * Math.abs(Math.sin(now / 60 + i * 2.9)));
        g.fillStyle = i % 3 === 0 ? "#fff7ed" : i % 3 === 1 ? "#fdba74" : "#fb923c";
        g.beginPath();
        g.arc(ex, ey, (3.4 - f * 1.6) * (0.7 + fxHash(seed + 3) * 0.7), 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      return true;
    }
    default:
      return false;
  }
}

export function drawScene(g: CanvasRenderingContext2D, s: BattleState, assets: DrawAssets, now: number) {
  // screen shake from heavy impacts (explosion / meteor / judgment…);
  // Battle.tsx resets the canvas transform every frame, so this
  // offset never accumulates
  if (s.shake > 0.25) {
    g.translate((Math.random() - 0.5) * s.shake * 2, (Math.random() - 0.5) * s.shake * 1.4);
  }
  // Background painting (falls back to a gradient night sky).
  if (assets.bg && assets.bg.complete && assets.bg.naturalWidth > 0) {
    // Cover-fit the painting (it is wider than the world): crop the
    // source symmetrically instead of stretching it out of shape.
    const bg = assets.bg;
    const scale = Math.max(W / bg.naturalWidth, H / bg.naturalHeight);
    const sw = W / scale;
    const sh = H / scale;
    g.drawImage(bg, (bg.naturalWidth - sw) / 2, (bg.naturalHeight - sh) / 2, sw, sh, 0, 0, W, H);
    // Moonlight grade over the CURRENT backdrop (battle-bg-v4,
    // generated 2026-12-13 from the user's verbatim prompt: an EMPTY
    // hand-painted gothic stage — deep-indigo night sky, a cold
    // silver full moon in the UPPER RIGHT, shadowy distant gothic
    // church ruins at the left, weathered tombstones, bare twisted
    // trees at the right, soft ground mist, and a straight dark
    // cobblestone road across the lower part; NO characters, NO
    // foreground castle tower — the tower and hero are separate
    // sprites drawn on top at the left).
    // The grade only seats the painting into the scene: a light
    // indigo desaturating wash, a falloff that deepens toward the
    // lane so units and VFX carry the light, and the moon halo on
    // the painting's actual moon (upper right, ~x 752 / y 92 in
    // world space; the painting is exactly 2:1 so it fills the
    // world with no crop). The ruins, graveyard and fog stay
    // READABLE — the mid band is darkened far less than the old
    // grade, which had crushed its backdrop into the same blue
    // murk the user could not tell apart.
    g.fillStyle = "rgba(15,23,48,0.12)";
    g.fillRect(0, 0, W, H);
    const grade = g.createLinearGradient(0, 0, 0, H);
    grade.addColorStop(0, "rgba(148,178,226,0.03)");
    grade.addColorStop(0.34, "rgba(9,14,34,0.20)");
    grade.addColorStop((ROAD_Y - 70) / H, "rgba(6,9,24,0.40)");
    grade.addColorStop((ROAD_Y + 30) / H, "rgba(4,6,18,0.56)");
    grade.addColorStop(1, "rgba(3,4,14,0.68)");
    g.fillStyle = grade;
    g.fillRect(0, 0, W, H);
    // Moon halo around the painted moon (upper right of the new
    // backdrop art), the scene's single background light source.
    const moonGlow = g.createRadialGradient(752, 92, 8, 752, 92, 290);
    moonGlow.addColorStop(0, "rgba(219,234,254,0.20)");
    moonGlow.addColorStop(0.35, "rgba(147,197,253,0.08)");
    moonGlow.addColorStop(1, "rgba(147,197,253,0)");
    g.fillStyle = moonGlow;
    g.fillRect(0, 0, W, H);
    // Low mist band hugging the lane: a horizontal blue-grey haze
    // that melts the backdrop's fog banks into the road and
    // separates the depth planes (ruins behind, mist, then the lane).
    const mist = g.createLinearGradient(0, ROAD_Y - 120, 0, ROAD_Y + 10);
    mist.addColorStop(0, "rgba(148,178,226,0)");
    mist.addColorStop(0.75, "rgba(148,178,226,0.07)");
    mist.addColorStop(1, "rgba(148,178,226,0)");
    g.fillStyle = mist;
    g.fillRect(0, ROAD_Y - 120, W, 130);
  } else {
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#121834");
    grad.addColorStop(0.6, "#1d2046");
    grad.addColorStop(1, "#0b0e22");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#f5eeda";
    g.beginPath();
    g.arc(752, 92, 42, 0, Math.PI * 2);
    g.fill();
  }

  // Road — optimized again (user: 「将路面再次优化」, strictly the
  // reference image's road): a straight cobblestone pavement seen
  // in shallow perspective across the whole width, with a darker
  // stone-block front face under it. The previous version was one
  // flat gradient bar with two faint seam lines — it read as a
  // painted strip, not laid stone. This version draws the road the
  // way the reference paints it:
  // - pavement in THREE staggered slab rows (rows grow slightly
  //   taller toward the viewer, selling the shallow perspective),
  //   every slab individually shaded from a stable hash — no two
  //   neighbouring stones share the same tone, worn faces, chipped
  //   corners, hairline cracks and mossy seams included;
  // - a cool moonlight wash that pools toward the moon side
  //   (upper right) and thins into tower shadow at the far left,
  //   with two faint wet-sheen ellipses where the moon catches
  //   worn-smooth stone;
  // - the front face as TWO rows of large dark blocks, bevel-lit
  //   on their top edge only, with creeping root hairs along its
  //   bottom rim, exactly the reference's low retaining wall;
  // - the standing line stays at deckTop (ROAD_Y + 6): geometry,
  //   foot lines and ground-casting are unchanged.
  const deckTop = ROAD_Y + 6;
  const deckH = 80;
  const paveH = 36; // pavement (top surface) height; rest is front face
  // Base undercoat so no gap ever shows between slabs.
  const deckBase = g.createLinearGradient(0, deckTop, 0, deckTop + deckH);
  deckBase.addColorStop(0, "#4b5a78");
  deckBase.addColorStop(paveH / deckH, "#3a4763");
  deckBase.addColorStop(1, "#1c2639");
  g.fillStyle = deckBase;
  g.fillRect(0, deckTop, W, deckH);
  // ---- pavement slabs: three staggered rows, perspective heights
  const paveRows: Array<{ y: number; h: number; w: number; off: number }> = [
    { y: 0, h: 11, w: 52, off: 0 },
    { y: 11, h: 12, w: 58, off: 29 },
    { y: 23, h: 13, w: 64, off: 11 },
  ];
  for (let r = 0; r < paveRows.length; r++) {
    const row = paveRows[r]!;
    for (let x = -row.w; x < W + row.w; x += row.w) {
      const sx = x + row.off;
      const seed = (sx + 40) * 0.37 + r * 91.7;
      const v = fxHash(seed); // per-slab tone 0..1
      const v2 = fxHash(seed + 17.3);
      // Stone tone: desaturated blue-grey, deeper in the lower rows,
      // nudged warmer where the stone is worn pale.
      const lBase = 34 - r * 5 + v * 13;
      const hueShift = v2 > 0.78 ? 6 : 0;
      g.fillStyle = `hsl(${222 + hueShift - v * 8}, ${26 - v * 7}%, ${lBase}%)`;
      // 1.5px seam gap on every side: the dark undercoat shows
      // through as the mortar joint.
      g.fillRect(sx + 0.75, deckTop + row.y + 0.75, row.w - 1.5, row.h - 1.5);
      // Bevel: moonlight catches the slab's top edge, its foot sits
      // in its own shadow — this pair is what makes a flat rect
      // read as a raised stone.
      g.fillStyle = `rgba(226,240,255,${0.1 + v * 0.1})`;
      g.fillRect(sx + 1.5, deckTop + row.y + 1, row.w - 3, 1);
      g.fillStyle = "rgba(5,9,20,0.28)";
      g.fillRect(sx + 1.5, deckTop + row.y + row.h - 2, row.w - 3, 1);
      // Worn face speckle: two faint pits per slab, stable per slab.
      g.fillStyle = "rgba(10,16,32,0.16)";
      g.fillRect(sx + 4 + v * (row.w - 14), deckTop + row.y + 3 + v2 * (row.h - 6), 2.2, 1.2);
      if (v2 > 0.45) g.fillRect(sx + 8 + v2 * (row.w - 18), deckTop + row.y + 2 + v * (row.h - 5), 1.6, 1);
      // Hairline crack on a minority of slabs: a short jagged dark
      // line that stops at the slab's own edges.
      if (v > 0.84) {
        g.save();
        g.strokeStyle = "rgba(8,12,26,0.42)";
        g.lineWidth = 0.8;
        g.beginPath();
        const cx0 = sx + 6 + v2 * (row.w - 16);
        const cy0 = deckTop + row.y + 1.5;
        g.moveTo(cx0, cy0);
        g.lineTo(cx0 + 3 - v * 2, cy0 + row.h * 0.38);
        g.lineTo(cx0 + 1 + v2 * 3, cy0 + row.h - 2);
        g.stroke();
        g.restore();
      }
      // Moss in the seam: a soft dark-teal smudge at some joints.
      if (v2 > 0.86) {
        g.fillStyle = "rgba(38,68,58,0.35)";
        g.beginPath();
        g.ellipse(sx + row.w - 3, deckTop + row.y + row.h - 1.5, 4.5, 1.6, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  // Moonlight wash over the pavement: bright pool toward the moon
  // side, tower shadow swallowing the far-left stones, and two
  // wet-sheen spots where worn stone mirrors the moon.
  const moonWash = g.createLinearGradient(0, 0, W, 0);
  moonWash.addColorStop(0, "rgba(4,7,18,0.34)");
  moonWash.addColorStop(0.22, "rgba(4,7,18,0.08)");
  moonWash.addColorStop(0.62, "rgba(186,214,248,0.07)");
  moonWash.addColorStop(0.85, "rgba(205,228,255,0.13)");
  moonWash.addColorStop(1, "rgba(160,190,235,0.05)");
  g.fillStyle = moonWash;
  g.fillRect(0, deckTop, W, paveH);
  for (const [px, pw] of [
    [618, 150],
    [838, 104],
  ] as Array<[number, number]>) {
    const sheen = g.createRadialGradient(px, deckTop + 17, 2, px, deckTop + 17, pw);
    sheen.addColorStop(0, "rgba(219,236,255,0.13)");
    sheen.addColorStop(1, "rgba(219,236,255,0)");
    g.save();
    g.translate(px, deckTop + 17);
    g.scale(1, 0.22);
    g.translate(-px, -(deckTop + 17));
    g.fillStyle = sheen;
    g.fillRect(px - pw, deckTop + 17 - pw, pw * 2, pw * 2);
    g.restore();
  }
  // The pavement's front lip: one hard moonlit line, then the
  // shadow it throws onto the front face just below.
  g.fillStyle = "rgba(238,247,255,0.42)";
  g.fillRect(0, deckTop + paveH - 1, W, 1.6);
  const lipShadow = g.createLinearGradient(0, deckTop + paveH, 0, deckTop + paveH + 9);
  lipShadow.addColorStop(0, "rgba(3,5,14,0.5)");
  lipShadow.addColorStop(1, "rgba(3,5,14,0)");
  g.fillStyle = lipShadow;
  g.fillRect(0, deckTop + paveH, W, 9);
  // ---- front face: two rows of large dark blocks, staggered,
  // bevel-lit on the top edge only, seams near-black.
  const faceRows: Array<{ y: number; h: number; w: number; off: number }> = [
    { y: paveH, h: 22, w: 74, off: 0 },
    { y: paveH + 22, h: deckH - paveH - 22, w: 74, off: 37 },
  ];
  for (let r = 0; r < faceRows.length; r++) {
    const row = faceRows[r]!;
    for (let x = -row.w; x < W + row.w; x += row.w) {
      const sx = x + row.off;
      const seed = (sx + 90) * 0.53 + r * 57.1;
      const v = fxHash(seed);
      g.fillStyle = `hsl(222, ${22 - v * 6}%, ${15.5 - r * 2.5 + v * 5}%)`;
      g.fillRect(sx + 1, deckTop + row.y + 1, row.w - 2, row.h - 2);
      g.fillStyle = `rgba(210,228,250,${0.06 + v * 0.05})`;
      g.fillRect(sx + 2, deckTop + row.y + 1.5, row.w - 4, 1);
      g.fillStyle = "rgba(6,10,22,0.18)";
      g.fillRect(sx + 3 + v * (row.w - 12), deckTop + row.y + row.h * 0.55, 3 + v * 5, 1.2);
    }
  }
  // Creeping roots along the front face's bottom rim (the
  // reference's wall foot): thin dark tendrils hanging a few px,
  // denser toward the graveyard side.
  g.save();
  g.strokeStyle = "rgba(10,12,20,0.55)";
  g.lineWidth = 1.1;
  for (let i = 0; i < 26; i++) {
    const seed = i * 31.7 + 4.2;
    const rx = fxHash(seed) * W;
    const len = 3 + fxHash(seed + 2) * 7;
    g.globalAlpha = 0.35 + fxHash(seed + 5) * 0.4;
    g.beginPath();
    g.moveTo(rx, deckTop + deckH - 1);
    g.quadraticCurveTo(rx + (fxHash(seed + 3) - 0.5) * 5, deckTop + deckH + len * 0.6, rx + (fxHash(seed + 7) - 0.5) * 7, deckTop + deckH + len);
    g.stroke();
  }
  g.restore();
  // Moonlit rim on the top edge (the standing line itself).
  g.fillStyle = "rgba(235,245,255,0.30)";
  g.fillRect(0, deckTop, W, 2);
  // Contact-shadow strip: the first stretch of deck under the
  // standing line falls into soft shade, grounding every unit.
  const contact = g.createLinearGradient(0, deckTop, 0, deckTop + 26);
  contact.addColorStop(0, "rgba(8,13,30,0.30)");
  contact.addColorStop(1, "rgba(8,13,30,0)");
  g.fillStyle = contact;
  g.fillRect(0, deckTop, W, 26);
  // Under the road: moonlit mist deepening downward.
  const below = g.createLinearGradient(0, deckTop + deckH, 0, H);
  below.addColorStop(0, "rgba(23,32,64,0.5)");
  below.addColorStop(1, "rgba(3,4,16,0.92)");
  g.fillStyle = below;
  g.fillRect(0, deckTop + deckH, W, H - deckTop - deckH);
  // Corner vignette over the whole backdrop (units and effects are
  // drawn after this, so only the scenery darkens at the edges).
  const vig = g.createRadialGradient(W / 2, H * 0.44, H * 0.42, W / 2, H * 0.5, H * 0.98);
  vig.addColorStop(0, "rgba(2,4,12,0)");
  vig.addColorStop(1, "rgba(2,4,12,0.44)");
  g.fillStyle = vig;
  g.fillRect(0, 0, W, H);

  // Zones (under monsters)
  for (const z of s.zones) drawZone(g, z.kind, z.x, z.y, z.r, z.t / z.dur, now);

  drawTower(g, s, now);

  // A card is armed: a pulsing targeting halo around the elf mage
  if (s.castingSkill !== null || s.castingNormalUid !== null) {
    const pulse = 1 + Math.sin(now / 180) * 0.1;
    g.strokeStyle = s.castingSkill !== null ? "rgba(191,219,254,0.95)" : "rgba(165,243,252,0.9)";
    g.lineWidth = 2;
    g.setLineDash([7, 6]);
    g.beginPath();
    g.arc(TOWER_X + 10, ELF_FEET_Y - 62, 46 * pulse, now / 500, now / 500 + Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
  }

  // Monsters sorted so flyers draw above ground units slightly;
  // banished monsters are off-field and not drawn at all.
  const sorted = [...s.monsters].filter((m) => m.banishedT <= 0).sort((a, b) => a.y - b.y);
  for (const m of sorted) drawMonster(g, m, now);

  // Projectiles
  for (const p of s.projectiles) {
    if (p.hostile) {
      g.fillStyle = p.kind === "fire" ? "#f97316" : p.kind === "blood" ? "#dc2626" : "#e7e5e4";
      g.beginPath();
      g.arc(p.x, p.y, p.kind === "fire" ? 7 : 4, 0, Math.PI * 2);
      g.fill();
    } else {
      // Moon orb (chosen auto-attack style): a blue-white glowing sphere
      // with a soft moon halo and three small crescents orbiting it.
      const pulse = 1 + Math.sin(now / 90 + p.x * 0.05) * 0.08;
      const halo = g.createRadialGradient(p.x, p.y, 1, p.x, p.y, 15 * pulse);
      halo.addColorStop(0, "rgba(191,227,255,0.55)");
      halo.addColorStop(0.55, "rgba(125,211,252,0.22)");
      halo.addColorStop(1, "rgba(125,211,252,0)");
      g.fillStyle = halo;
      g.beginPath();
      g.arc(p.x, p.y, 15 * pulse, 0, Math.PI * 2);
      g.fill();
      const core = g.createRadialGradient(p.x - 2, p.y - 2, 0.5, p.x, p.y, 6.5);
      core.addColorStop(0, "#ffffff");
      core.addColorStop(0.55, "#dff3ff");
      core.addColorStop(1, "#60a5fa");
      g.fillStyle = core;
      g.beginPath();
      g.arc(p.x, p.y, 6.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "rgba(224,242,254,0.95)";
      for (let i = 0; i < 3; i++) {
        const a = now / 240 + (i * Math.PI * 2) / 3;
        drawCrescent(g, p.x + Math.cos(a) * 11, p.y + Math.sin(a) * 11, 2.7, a + Math.PI / 2);
      }
    }
  }

  // Demon gears （恶魔齿轮）: the demon head and its chained gears are
  // drawn from live engine state (their cycle lasts seconds, far
  // longer than a one-shot effect).
  drawDemonGears(g, s, now);

  // Effects
  for (const e of s.effects) {
    const k = 1 - e.t / e.dur;
    // sprite-based card VFX first; unhandled kinds (and sprites still
    // loading) fall through to the legacy procedural branches below
    if (drawSpriteEffect(g, e, k, now)) continue;
    if (e.kind === "beam") {
      g.strokeStyle = e.color;
      g.globalAlpha = 1 - k;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(e.x, e.y);
      g.lineTo(e.x2, e.y2);
      g.stroke();
      g.globalAlpha = 1;
    } else if (e.kind === "dragonfire") {
      // 古龙吐息： a spectral dragon reaches in from off-screen
      // left — head and a stretch of neck only — and breathes
      // TEAL-GREEN fire across the row: layered wavy flame tongues
      // in cyan-green pouring out of its maw.
      const enter = smooth01(Math.min(1, k * 3.4));
      const out = k > 0.78 ? (k - 0.78) / 0.22 : 0;
      const slide = (1 - enter) * -200 - out * out * 160;
      const hx = 26 + slide;
      // the head rides a slow travelling wave (two summed sines),
      // so it glides rather than ticking up and down
      const hy = e.y + 58 + Math.sin(now / 300) * 4 + Math.sin(now / 173 + 1.2) * 1.8;
      const sx0 = hx + 80; // the maw, where the breath pours out
      const sy0 = hy + 8;
      const len = e.x2 - sx0;
      const flick = Math.sin(now / 45 + e.x) * 3;
      g.globalAlpha = (1 - k * 0.7) * Math.min(1, k * 5 + 0.15);
      // ---- the dragon: an undulating neck trailing off-screen, a
      // pale spectral skull in profile, jaw working on the breath --
      g.save();
      g.translate(hx, hy);
      // the head nods gently on the wave's slope
      g.rotate(0.045 * Math.sin(now / 340 + 0.6));
      // the neck: a tapering spectral ribbon SWIMMING off-screen —
      // its centreline is a travelling sine (phase runs head →
      // tail, amplitude growing down the neck), drawn in two
      // passes for a ghostly body, with dorsal fins riding the
      // wave along its top edge
      const neckY = (f: number) => Math.sin(now / 300 - f * 3.4 + 0.4) * (4 + f * 13);
      for (const [colA, shrink] of [
        ["rgba(249,115,22,0.16)", 1],
        ["rgba(253,186,116,0.30)", 0.62],
      ] as Array<[string, number]>) {
        g.fillStyle = colA;
        g.beginPath();
        const N = 12;
        for (let i = 0; i <= N; i++) {
          const f = i / N;
          const th = (30 - f * 21) * shrink;
          if (i === 0) g.moveTo(-24 - f * 185, neckY(f) - th / 2);
          else g.lineTo(-24 - f * 185, neckY(f) - th / 2);
        }
        for (let i = N; i >= 0; i--) {
          const f = i / N;
          const th = (30 - f * 21) * shrink;
          g.lineTo(-24 - f * 185, neckY(f) + th / 2);
        }
        g.closePath();
        g.fill();
      }
      g.fillStyle = "rgba(253,186,116,0.5)";
      for (let i = 0; i < 4; i++) {
        const f = 0.18 + i * 0.2;
        const nx = -24 - f * 185;
        const th = 30 - f * 21;
        g.beginPath();
        g.moveTo(nx - 7, neckY(f) - th / 2 + 2);
        g.lineTo(nx + 1, neckY(f) - th / 2 - 9 - i);
        g.lineTo(nx + 8, neckY(f) - th / 2 + 2);
        g.closePath();
        g.fill();
      }
      // horns sweeping back off the cranium
      g.strokeStyle = "rgba(255,237,213,0.75)";
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(-16, -26);
      g.quadraticCurveTo(-52, -44, -88, -40);
      g.stroke();
      g.lineWidth = 3.6;
      g.beginPath();
      g.moveTo(-4, -30);
      g.quadraticCurveTo(-30, -52, -62, -54);
      g.stroke();
      // skull: cranium + snout, in translucent spectral mint
      g.fillStyle = "rgba(255,237,213,0.30)";
      g.strokeStyle = "rgba(253,186,116,0.8)";
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(-58, -14);
      g.quadraticCurveTo(-30, -38, 12, -34);
      g.quadraticCurveTo(48, -30, 76, -8);
      g.lineTo(84, 0);
      g.lineTo(62, 6);
      g.quadraticCurveTo(20, 12, -28, 8);
      g.quadraticCurveTo(-52, 4, -58, -14);
      g.closePath();
      g.fill();
      g.stroke();
      // open lower jaw, working slowly on the breath — it drops
      // and lifts on its own cycle instead of hanging frozen
      const jaw = Math.sin(now / 260) * 1.8;
      g.beginPath();
      g.moveTo(66, 12 + jaw);
      g.lineTo(16, 20 + jaw);
      g.lineTo(-30, 14 + jaw * 0.6);
      g.lineTo(8, 26 + jaw);
      g.lineTo(58, 22 + jaw);
      g.closePath();
      g.fill();
      g.stroke();
      // teeth along the upper jaw
      g.fillStyle = "rgba(255,247,237,0.95)";
      for (let tIdx = 0; tIdx < 4; tIdx++) {
        const tx = 58 - tIdx * 13;
        g.beginPath();
        g.moveTo(tx, 5);
        g.lineTo(tx + 4.4, 5.6);
        g.lineTo(tx + 1.6, 12);
        g.closePath();
        g.fill();
      }
      // the burning eye
      fxGlow(g, 8, -14, 17, "#fdba74", 0.8 * g.globalAlpha);
      g.fillStyle = "#fff7ed";
      g.beginPath();
      g.arc(8, -14, 3.1, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#450a0a";
      g.beginPath();
      g.arc(8.8, -14, 1.4, 0, Math.PI * 2);
      g.fill();
      g.restore();
      // maw glow where the fire pours out
      fxGlow(g, sx0, sy0, 44, "#fdba74", 0.5 * (1 - k * 0.7));
      const layers: Array<[string, number, number]> = [
        ["rgba(69,10,10,0.5)", 30, 0.92],
        ["rgba(249,115,22,0.65)", 20, 1],
        ["rgba(255,237,213,0.85)", 10, 0.86],
      ];
      g.globalAlpha = 1 - k * 0.7;
      for (const [fill, halfW, reach] of layers) {
        const tipX = sx0 + len * reach;
        const wob = halfW * (1 - k * 0.3);
        g.fillStyle = fill;
        g.beginPath();
        g.moveTo(sx0, sy0 - wob * 0.5);
        g.quadraticCurveTo(sx0 + len * 0.4, sy0 - wob + flick, tipX, e.y2 + flick * 0.5);
        g.quadraticCurveTo(sx0 + len * 0.4, sy0 + wob + flick, sx0, sy0 + wob * 0.5);
        g.closePath();
        g.fill();
      }
      // flame licks tearing off the cone's upper edge + drifting
      // embers, so the breath reads as living dragon fire (the 古龙
      // 吐息 card face's crimson-gold flame wave), not a smooth cone
      g.fillStyle = "rgba(253,186,116,0.8)";
      for (let i = 0; i < 8; i++) {
        const f = i / 7;
        const lx = sx0 + len * (0.12 + f * 0.8);
        const ly = e.y2 - 16 + Math.sin(now / 60 + i * 2.6) * 5 - f * 6;
        const hgt = 10 + Math.sin(now / 50 + i * 3.4) * 4 + (i % 3) * 4;
        g.beginPath();
        g.moveTo(lx - 5, ly + 6);
        g.quadraticCurveTo(lx - 1, ly - hgt * 0.5, lx + 4 + Math.sin(i * 5.1) * 2, ly - hgt);
        g.quadraticCurveTo(lx + 3, ly, lx + 5, ly + 6);
        g.closePath();
        g.fill();
      }
      g.fillStyle = "rgba(255,237,213,0.9)";
      for (let i = 0; i < 7; i++) {
        const f = ((now / 900 + i * 0.37) % 1) as number;
        const ex = sx0 + len * f;
        const ey = e.y2 - 6 - Math.sin(f * 5 + i * 9.1) * 14 - f * 10;
        g.beginPath();
        g.arc(ex, ey, 1.9 - f * 0.8, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    } else if (e.kind === "lightning") {
      // Jagged lightning: a seeded zigzag polyline (violet glow, element
      // colour, white core) whose seed rolls every 50ms so the bolt
      // crackles for its whole life, plus a strike sparkle at the end.
      const segs = 7;
      const dx = e.x2 - e.x;
      const dy = e.y2 - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const roll = Math.floor(now / 50);
      const pts: Array<[number, number]> = [];
      for (let i = 0; i <= segs; i++) {
        const f = i / segs;
        const off =
          i === 0 || i === segs
            ? 0
            : Math.sin(e.x * 1.7 + i * 12.9898 + roll * 3.7) * 0.5 * Math.min(16, dist * 0.09) * (1 - Math.abs(f - 0.5));
        pts.push([e.x + dx * f + nx * off, e.y + dy * f + ny * off]);
      }
      const passes: Array<[number, string]> = [
        [5.5, "rgba(139,92,246,0.4)"],
        [2.6, e.color],
        [1.2, "rgba(255,255,255,0.95)"],
      ];
      g.globalAlpha = 1 - k;
      for (const [wdt, style] of passes) {
        g.strokeStyle = style;
        g.lineWidth = wdt;
        g.beginPath();
        pts.forEach(([px, py], i) => (i === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
        g.stroke();
      }
      // forking side-branches off the mid joints (the card faces' bolts
      // split as they travel) and a glowing charge orb at the strike end
      g.strokeStyle = "rgba(196,181,253,0.75)";
      g.lineWidth = 1.4;
      for (let i = 2; i < segs - 1; i += 2) {
        const p0 = pts[i];
        if (!p0) continue;
        const dir = Math.sin(e.x * 3.1 + i * 7.7 + roll) > 0 ? 1 : -1;
        const bx = p0[0] + nx * dir * 16 + dx * 0.05;
        const by = p0[1] + ny * dir * 16 + dy * 0.05;
        g.beginPath();
        g.moveTo(p0[0], p0[1]);
        g.lineTo((p0[0] + bx) / 2 + nx * dir * 5, (p0[1] + by) / 2 + ny * dir * 5);
        g.lineTo(bx, by);
        g.stroke();
      }
      const orbR = 5.5 * (1 - k) + 1.5;
      const og = g.createRadialGradient(e.x2, e.y2, 0.5, e.x2, e.y2, orbR * 2.2);
      og.addColorStop(0, "rgba(255,255,255,0.95)");
      og.addColorStop(0.5, "rgba(196,181,253,0.6)");
      og.addColorStop(1, "rgba(139,92,246,0)");
      g.fillStyle = og;
      g.beginPath();
      g.arc(e.x2, e.y2, orbR * 2.2, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    } else if (e.kind === "piercecircle") {
      drawPierceCircle(g, e.x, e.y, k, now);
    } else if (e.kind === "pierce") {
      // 精灵贯穿箭， procedural twin of the sprite treatment: a SLIM
      // blue-white starlight arrow (faceted ice-blue head, moonlit
      // shaft) — one of THREE parallel arrows the cast sends down
      // neighbouring rows — with small swirling light rings and
      // four-point star sparkles in its wake. It rides the same
      // shallow projectile arc as the sprite version: up off the
      // orb, cresting early, settling down the far end of its row.
      const travel = Math.min(1, k * 2.3);
      const head = projArc(e.x, e.y, e.x2, e.y2, travel, 30);
      const hx = head.x;
      const hy = head.y;
      const ang = head.ang;
      g.globalAlpha = k < 0.55 ? 1 : 1 - (k - 0.55) * 2.2;
      for (let i = 0; i < 4; i++) {
        const f = i / 4;
        const wx = hx - Math.cos(ang) * (30 + f * 90);
        const wy = hy - Math.sin(ang) * (30 + f * 90) + Math.sin(now / 130 + i * 2.2) * 5;
        g.strokeStyle = "rgba(147,197,253,0.55)";
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(wx, wy, 7 - f * 2.5, now / 200 + i, now / 200 + i + Math.PI * 1.4);
        g.stroke();
        // a four-point star sparkle twinkling in the wake
        g.save();
        g.translate(wx + 8, wy - 7 - f * 6);
        g.rotate(now / 300 + i * 1.9);
        g.fillStyle = "rgba(219,234,254,0.9)";
        g.beginPath();
        for (let sp = 0; sp < 8; sp++) {
          const sa = (sp * Math.PI) / 4;
          const sr = sp % 2 === 0 ? 5 : 1.8;
          const spx = Math.cos(sa) * sr;
          const spy = Math.sin(sa) * sr;
          if (sp === 0) g.moveTo(spx, spy);
          else g.lineTo(spx, spy);
        }
        g.closePath();
        g.fill();
        g.restore();
      }
      g.save();
      g.translate(hx, hy);
      g.rotate(ang);
      g.scale(0.72, 0.72);
      g.fillStyle = "rgba(59,130,246,0.85)";
      g.fillRect(-64, -3, 46, 6);
      g.fillStyle = "rgba(239,246,255,0.95)";
      g.fillRect(-64, -1.2, 46, 2.4);
      g.fillStyle = "#93c5fd";
      g.beginPath();
      g.moveTo(16, 0);
      g.lineTo(-18, -11);
      g.lineTo(-10, 0);
      g.lineTo(-18, 11);
      g.closePath();
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.95)";
      g.beginPath();
      g.moveTo(16, 0);
      g.lineTo(-18, -11);
      g.lineTo(-10, 0);
      g.closePath();
      g.fill();
      g.fillStyle = "rgba(96,165,250,0.9)";
      g.beginPath();
      g.moveTo(-58, -3);
      g.lineTo(-72, -12);
      g.lineTo(-66, -2);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(-58, 3);
      g.lineTo(-72, 12);
      g.lineTo(-66, 2);
      g.closePath();
      g.fill();
      g.restore();
      // a thin light trail that follows the flown ARC (not a straight
      // chalk line at row height)
      g.strokeStyle = "rgba(191,219,254,0.5)";
      g.lineWidth = 2.2;
      g.beginPath();
      for (let i = 0; i <= 10; i++) {
        const pt = projArc(e.x, e.y, e.x2, e.y2, (travel * i) / 10, 30);
        if (i === 0) g.moveTo(pt.x, pt.y);
        else g.lineTo(pt.x, pt.y);
      }
      g.stroke();
      g.globalAlpha = 1;
    } else if (e.kind === "holychain") {
      // 圣光锁链： six golden chains fly in from DIFFERENT directions
      // (upper-left, straight above, upper-right, both flanks) and
      // converge on the SAME target, locking its body fast; golden
      // RUNES burn in the air around the binding and rays of holy
      // light fall on the spot. Anchors: e.x/e.y = the target's
      // ground point, e.x2/e.y2 = the target itself.
      const tx = e.x2;
      const ty = e.y2;
      g.globalAlpha = 1 - k * 0.5;
      const rayGrad = g.createLinearGradient(tx, ty - 90, tx, ty + 10);
      rayGrad.addColorStop(0, "rgba(254,240,138,0)");
      rayGrad.addColorStop(1, "rgba(254,240,138,0.30)");
      g.fillStyle = rayGrad;
      g.beginPath();
      g.moveTo(tx - 26, ty - 90);
      g.lineTo(tx + 10, ty - 90);
      g.lineTo(tx + 24, ty + 12);
      g.lineTo(tx - 12, ty + 12);
      g.closePath();
      g.fill();
      drawHolyChains(g, tx, ty, k, now, 1 - k * 0.5);
      // golden runes burning in a slow orbit around the bound target:
      // diamond glyphs, crosses and dot triads in hot gold
      for (let i = 0; i < 6; i++) {
        const a = now / 1600 + (i * Math.PI) / 3;
        const rx = tx + Math.cos(a) * 30;
        const ry = ty + Math.sin(a) * 24;
        g.save();
        g.translate(rx, ry);
        g.rotate(a + Math.PI / 4);
        g.strokeStyle = "rgba(254,240,138,0.95)";
        g.lineWidth = 1.6;
        if (i % 3 === 0) {
          g.strokeRect(-3.4, -3.4, 6.8, 6.8);
        } else if (i % 3 === 1) {
          g.beginPath();
          g.moveTo(0, -4.6);
          g.lineTo(0, 4.6);
          g.moveTo(-3.2, -1.2);
          g.lineTo(3.2, -1.2);
          g.stroke();
        } else {
          g.fillStyle = "rgba(254,240,138,0.95)";
          for (let d = -1; d <= 1; d++) {
            g.beginPath();
            g.arc(d * 3.4, 0, 1.3, 0, Math.PI * 2);
            g.fill();
          }
        }
        g.restore();
      }
      // the binding rings holding it fast
      g.strokeStyle = "#fef3c7";
      g.lineWidth = 2.6;
      g.beginPath();
      g.arc(tx, ty, 16 + Math.sin(now / 130) * 1.5, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = "rgba(251,191,36,0.75)";
      g.beginPath();
      g.arc(tx, ty, 22 + Math.sin(now / 130 + 1) * 1.5, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = "#fffbeb";
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.4;
        const cx2 = tx + Math.cos(a) * 19;
        const cy2 = ty + Math.sin(a) * 19;
        g.beginPath();
        g.moveTo(cx2, cy2 - 4);
        g.lineTo(cx2 + 1.4, cy2 - 1.4);
        g.lineTo(cx2 + 4, cy2);
        g.lineTo(cx2 + 1.4, cy2 + 1.4);
        g.lineTo(cx2, cy2 + 4);
        g.lineTo(cx2 - 1.4, cy2 + 1.4);
        g.lineTo(cx2 - 4, cy2);
        g.lineTo(cx2 - 1.4, cy2 - 1.4);
        g.closePath();
        g.fill();
      }
      g.globalAlpha = 1;
    } else if (e.kind === "burst") {
      // Small coloured flash for monster deaths and weapon splashes
      // (not a card effect): a quick dome and a few sparks.
      const R = 14 + k * 52;
      g.globalAlpha = 1 - k;
      const dome = g.createRadialGradient(e.x, e.y, 1, e.x, e.y, R);
      dome.addColorStop(0, "rgba(255,255,255,0.9)");
      dome.addColorStop(0.35, e.color);
      dome.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = dome;
      g.beginPath();
      g.arc(e.x, e.y, R, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = e.color;
      g.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + e.x * 0.01;
        const r0 = 10 + k * 30;
        const r1 = r0 + 8 + k * 26;
        g.beginPath();
        g.moveTo(e.x + Math.cos(a) * r0, e.y + Math.sin(a) * r0);
        g.lineTo(e.x + Math.cos(a) * r1, e.y + Math.sin(a) * r1);
        g.stroke();
      }
      g.globalAlpha = 1;
    } else if (e.kind === "arcfire") {
      // 小火球 B: the fireball is THROWN — it sails a true projectile
      // parabola (arc height scaled to the throw distance) from the
      // staff to the drop point, with a short flame tail, instead of
      // streaking straight.
      const p = Math.min(1, k * 1.1);
      const lift = lobLift(e.x, e.y, e.x2, e.y2);
      const head = projArc(e.x, e.y, e.x2, e.y2, p, lift);
      const fx = head.x;
      const fy = head.y;
      const R = 9 + Math.sin(now / 60) * 1.2;
      g.globalAlpha = 0.95;
      for (let i = 0; i < 5; i++) {
        const bp = Math.max(0, p - i * 0.05);
        const bp2 = projArc(e.x, e.y, e.x2, e.y2, bp, lift);
        const bx = bp2.x;
        const by = bp2.y;
        g.fillStyle = `rgba(251,146,60,${0.35 - i * 0.06})`;
        g.beginPath();
        g.arc(bx, by, R * (0.7 - i * 0.09), 0, Math.PI * 2);
        g.fill();
      }
      const orb = g.createRadialGradient(fx - 2, fy - 2, 1, fx, fy, R * 1.8);
      orb.addColorStop(0, "rgba(255,255,255,0.98)");
      orb.addColorStop(0.4, "rgba(254,215,170,0.95)");
      orb.addColorStop(0.75, "rgba(249,115,22,0.9)");
      orb.addColorStop(1, "rgba(220,38,38,0)");
      g.fillStyle = orb;
      g.beginPath();
      g.arc(fx, fy, R * 1.8, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    } else if (e.kind === "arclight") {
      // 闪电箭 B: a crackling PURPLE lightning arrow flies the same
      // distance-scaled projectile parabola to the first monster;
      // the chain bolts between monsters are separate "lightning"
      // effects.
      const p = Math.min(1, k * 1.15);
      const lift = lobLift(e.x, e.y, e.x2, e.y2);
      const head = projArc(e.x, e.y, e.x2, e.y2, p, lift);
      const fx = head.x;
      const fy = head.y;
      g.globalAlpha = 0.95;
      for (let i = 0; i < 5; i++) {
        const bp = Math.max(0, p - i * 0.045);
        const bp2 = projArc(e.x, e.y, e.x2, e.y2, bp, lift);
        g.fillStyle = `rgba(167,139,250,${0.4 - i * 0.07})`;
        g.beginPath();
        g.arc(bp2.x, bp2.y, 5.5 - i * 0.8, 0, Math.PI * 2);
        g.fill();
      }
      const og = g.createRadialGradient(fx, fy, 0.5, fx, fy, 13);
      og.addColorStop(0, "rgba(255,255,255,0.98)");
      og.addColorStop(0.5, "rgba(196,181,253,0.8)");
      og.addColorStop(1, "rgba(139,92,246,0)");
      g.fillStyle = og;
      g.beginPath();
      g.arc(fx, fy, 13, 0, Math.PI * 2);
      g.fill();
      // the arrowhead, pointing along the parabola's tangent
      const ang = head.ang;
      g.save();
      g.translate(fx, fy);
      g.rotate(ang);
      g.fillStyle = "#ede9fe";
      g.beginPath();
      g.moveTo(10, 0);
      g.lineTo(-4, -4.5);
      g.lineTo(-1.5, 0);
      g.lineTo(-4, 4.5);
      g.closePath();
      g.fill();
      g.restore();
      g.globalAlpha = 1;
    } else if (e.kind === "icefall") {
      // 冰锥术 C, as its selected form shows it: a PURPLE-BLUE ice cone
      // falls out of the moonlight — indigo crystal body, a crescent
      // glint at its crown and star sparkles trailing it; a frost ring
      // on the ground marks the freeze radius while it falls. e.x2
      // carries the card's star scale.
      const sc = 1 + 0.15 * ((e.x2 || 1) - 1);
      // same parabola as the sprite treatment: in from close above
      // the ring, steepening under gravity into it
      const pos = projArc(e.x + 55 * sc, e.y - 300, e.x, e.y, k, 26);
      const cy = pos.y;
      g.globalAlpha = 0.5 + k * 0.4;
      g.strokeStyle = "#a78bfa";
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(e.x, e.y + 10, 34 * sc, 10 * sc, 0, 0, Math.PI * 2);
      g.stroke();
      // speed streaks along the fall line behind the cone
      const dx = Math.cos(pos.ang);
      const dy = Math.sin(pos.ang);
      g.strokeStyle = "rgba(196,181,253,0.65)";
      g.lineWidth = 1.6;
      for (let i = -1; i <= 1; i++) {
        const bx = pos.x - dy * i * 9 * sc - dx * 40 * sc;
        const by = cy + dx * i * 9 * sc - dy * 40 * sc;
        g.beginPath();
        g.moveTo(bx, by);
        g.lineTo(bx - dx * 18 * sc, by - dy * 18 * sc);
        g.stroke();
      }
      // the cone itself: a faceted indigo ice spike whose point
      // tracks the fall tangent (drawn in its own tilted frame)
      g.save();
      g.translate(pos.x, cy);
      g.rotate(Math.max(-0.6, Math.min(0.6, pos.ang - Math.PI / 2)));
      g.fillStyle = "rgba(129,140,248,0.92)";
      g.beginPath();
      g.moveTo(0, 16 * sc);
      g.lineTo(-10 * sc, -18 * sc);
      g.lineTo(10 * sc, -18 * sc);
      g.closePath();
      g.fill();
      g.fillStyle = "rgba(238,242,255,0.95)";
      g.beginPath();
      g.moveTo(0, 16 * sc);
      g.lineTo(-10 * sc, -18 * sc);
      g.lineTo(1.5 * sc, -18 * sc);
      g.closePath();
      g.fill();
      g.strokeStyle = "rgba(167,139,250,0.8)";
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(-10 * sc, -18 * sc);
      g.lineTo(10 * sc, -18 * sc);
      g.stroke();
      // the moonlight: a crescent glint at the cone's crown + sparkles
      g.fillStyle = "rgba(221,214,254,0.95)";
      drawCrescent(g, 8 * sc, -24 * sc, 3.6 * sc, 0.6);
      for (let i = 0; i < 3; i++) {
        const sx = Math.sin(i * 12.9898 + e.x) * 16 * sc;
        const sy = -30 * sc - i * 9 * sc;
        g.beginPath();
        g.arc(sx, sy, 1.4, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      g.globalAlpha = 1;
    } else if (e.kind === "windwave") {
      // 疾风波 A (second batch, user-picked): a giant WALL of wind
      // sweeps rightward from the drop point, crescent wind blades
      // spinning inside it, shoving monsters back; taller and wider
      // at 2★.
      const sc = e.x2 >= 2 ? 1.45 : 1;
      const wallH = 155 * sc;
      const frontX = e.x - 24 + k * 255 * sc;
      const backX = frontX - 66 * sc;
      g.globalAlpha = 1 - k * 0.5;
      // layered translucent wind sheets making up the wall's body
      for (let i = 0; i < 4; i++) {
        const fx = backX + ((frontX - backX) * i) / 3;
        const grad = g.createLinearGradient(fx, e.y - wallH, fx, e.y + 16);
        grad.addColorStop(0, "rgba(224,242,254,0)");
        grad.addColorStop(0.5, i % 2 ? "rgba(153,246,228,0.20)" : "rgba(191,219,254,0.28)");
        grad.addColorStop(1, "rgba(94,234,212,0.05)");
        g.fillStyle = grad;
        g.beginPath();
        for (let sIdx = 0; sIdx <= 6; sIdx++) {
          const fy = e.y + 16 - ((wallH + 16) * sIdx) / 6;
          const wx = fx - 7 + Math.sin(fy * 0.05 + now / 110 + i * 1.7) * 4;
          if (sIdx === 0) g.moveTo(wx, fy);
          else g.lineTo(wx, fy);
        }
        for (let sIdx = 6; sIdx >= 0; sIdx--) {
          const fy = e.y + 16 - ((wallH + 16) * sIdx) / 6;
          g.lineTo(fx + 7 + Math.sin(fy * 0.05 + now / 110 + i * 1.7 + 1) * 4, fy);
        }
        g.closePath();
        g.fill();
      }
      // the wall's bright leading edge
      g.strokeStyle = "rgba(240,249,255,0.85)";
      g.lineWidth = 2.4;
      g.beginPath();
      for (let sIdx = 0; sIdx <= 6; sIdx++) {
        const fy = e.y + 16 - ((wallH + 16) * sIdx) / 6;
        const wx = frontX + Math.sin(fy * 0.045 + now / 90) * 5;
        if (sIdx === 0) g.moveTo(wx, fy);
        else g.lineTo(wx, fy);
      }
      g.stroke();
      // crescent wind blades spinning inside the wall
      const blades = e.x2 >= 2 ? 5 : 3;
      for (let i = 0; i < blades; i++) {
        const bx = backX + (frontX - backX) * ((i * 0.37 + k * 0.7) % 1);
        const by = e.y - 16 - ((i * 53) % Math.max(40, wallH - 26));
        const br = (10 + (i % 3) * 4) * sc;
        g.save();
        g.translate(bx, by);
        g.rotate(now / 130 + i * 2.1);
        g.strokeStyle = "rgba(204,251,241,0.95)";
        g.lineWidth = 3;
        g.beginPath();
        g.arc(0, 0, br, 0.3, Math.PI * 1.5);
        g.stroke();
        g.strokeStyle = "rgba(125,211,252,0.8)";
        g.lineWidth = 2;
        g.beginPath();
        g.arc(0, 0, br * 0.6, Math.PI * 0.9, Math.PI * 2.2);
        g.stroke();
        g.restore();
      }
      // streaks + debris trailing behind the wall
      g.strokeStyle = "rgba(153,246,228,0.75)";
      g.lineWidth = 1.8;
      for (let i = 0; i < 5; i++) {
        const sx = backX - 8 - ((i * 29 + k * 60) % 70);
        const sy = e.y - 30 + i * 13 + Math.sin(now / 70 + i * 2.4) * 3;
        g.beginPath();
        g.moveTo(sx - 24, sy);
        g.lineTo(sx + 6, sy);
        g.stroke();
      }
      g.fillStyle = "rgba(204,251,241,0.8)";
      for (let i = 0; i < 5; i++) {
        const dx2 = backX + ((i * 47 + k * 130) % Math.max(30, frontX - backX));
        const dy2 = e.y - 8 - ((i * 31) % Math.max(30, wallH - 20)) + Math.sin(now / 80 + i * 3) * 3;
        g.beginPath();
        g.arc(dx2, dy2, 1.8, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    } else if (e.kind === "stormwind") {
      // 疾风波 3★: the same wind WALL at full-screen scale — a towering
      // front of wind races across the whole field pushing everything
      // back, crescent blades spinning inside it, with big
      // swirl arcs and huge crescent blades rolling through it.
      const frontX = -210 + k * 1440;
      const wallTop = 26;
      const wallBot = e.y + 18;
      g.globalAlpha = (1 - k) * 0.95;
      // the wall body: layered sheets behind the leading edge
      for (let i = 0; i < 5; i++) {
        const fx = frontX - i * 34;
        const grad = g.createLinearGradient(fx, wallTop, fx, wallBot);
        grad.addColorStop(0, "rgba(224,242,254,0)");
        grad.addColorStop(0.5, i % 2 ? "rgba(153,246,228,0.16)" : "rgba(191,219,254,0.22)");
        grad.addColorStop(1, "rgba(94,234,212,0.04)");
        g.fillStyle = grad;
        g.beginPath();
        for (let sIdx = 0; sIdx <= 8; sIdx++) {
          const fy = wallBot - ((wallBot - wallTop) * sIdx) / 8;
          const wx = fx - 9 + Math.sin(fy * 0.04 + now / 100 + i * 1.9) * 6;
          if (sIdx === 0) g.moveTo(wx, fy);
          else g.lineTo(wx, fy);
        }
        for (let sIdx = 8; sIdx >= 0; sIdx--) {
          const fy = wallBot - ((wallBot - wallTop) * sIdx) / 8;
          g.lineTo(fx + 9 + Math.sin(fy * 0.04 + now / 100 + i * 1.9 + 1) * 6, fy);
        }
        g.closePath();
        g.fill();
      }
      // bright leading edge
      g.strokeStyle = "rgba(240,249,255,0.9)";
      g.lineWidth = 3;
      g.beginPath();
      for (let sIdx = 0; sIdx <= 8; sIdx++) {
        const fy = wallBot - ((wallBot - wallTop) * sIdx) / 8;
        const wx = frontX + Math.sin(fy * 0.04 + now / 80) * 7;
        if (sIdx === 0) g.moveTo(wx, fy);
        else g.lineTo(wx, fy);
      }
      g.stroke();
      // giant crescent wind blades spinning inside the wall
      for (let i = 0; i < 5; i++) {
        const bx = frontX - 30 - ((i * 67 + k * 190) % 210);
        const by = 70 + ((i * 61) % 230);
        const br = 17 + (i % 3) * 7;
        g.save();
        g.translate(bx, by);
        g.rotate(now / 120 + i * 1.8);
        g.strokeStyle = "rgba(204,251,241,0.95)";
        g.lineWidth = 3.6;
        g.beginPath();
        g.arc(0, 0, br, 0.3, Math.PI * 1.5);
        g.stroke();
        g.strokeStyle = "rgba(125,211,252,0.8)";
        g.lineWidth = 2.2;
        g.beginPath();
        g.arc(0, 0, br * 0.6, Math.PI * 0.9, Math.PI * 2.2);
        g.stroke();
        g.restore();
      }
      // horizontal streaks racing across the whole field
      for (let i = 0; i < 16; i++) {
        const sy = 60 + ((i * 53) % 300) + Math.sin(now / 80 + i * 1.7) * 5;
        const off = (now * 1.4 + i * 173) % 1160;
        const len = 60 + (i % 4) * 26;
        g.strokeStyle = i % 3 === 0 ? "rgba(204,251,241,0.9)" : "rgba(94,234,212,0.65)";
        g.lineWidth = i % 3 === 0 ? 2.6 : 1.7;
        g.beginPath();
        g.moveTo(off - 160, sy);
        g.lineTo(off - 160 + len, sy);
        g.stroke();
      }
      for (let i = 0; i < 4; i++) {
        const cx = 180 + i * 240 + Math.sin(now / 200 + i) * 16;
        g.strokeStyle = "rgba(153,246,228,0.55)";
        g.lineWidth = 3;
        g.beginPath();
        g.arc(cx, e.y - 60, 30 + i * 6, now / 160 + i * 1.4, now / 160 + i * 1.4 + Math.PI * 1.35);
        g.stroke();
      }
      g.globalAlpha = 1;
    } else if (e.kind === "fireball") {
      // The fireball itself, streaking from the staff (e.x, e.y) to the
      // drop point (e.x2, e.y2): a swirling orange fire orb with a
      // comet tail of flame tongues and embers, exactly the projectile
      // the 爆裂火球 / 小火球 card faces show in flight.
      const p = Math.min(1, k * 1.15);
      const head = projArc(e.x, e.y, e.x2, e.y2, p, lobLift(e.x, e.y, e.x2, e.y2));
      const fx = head.x;
      const fy = head.y;
      const R = 11 + Math.sin(now / 60) * 1.5;
      g.globalAlpha = 0.95;
      // tail: three flame tongues trailing back along the flight path
      const back = Math.atan2(e.y - e.y2, e.x - e.x2);
      for (let i = 0; i < 3; i++) {
        const len = R * (2.6 - i * 0.6) * (0.8 + 0.2 * Math.sin(now / 50 + i * 2));
        const wob = Math.sin(now / 55 + i * 2.1) * 4;
        g.fillStyle = i === 0 ? "rgba(249,115,22,0.55)" : i === 1 ? "rgba(251,146,60,0.5)" : "rgba(253,186,116,0.45)";
        g.beginPath();
        g.moveTo(fx + Math.cos(back + 0.35) * R * 0.6, fy + Math.sin(back + 0.35) * R * 0.6 + wob * 0.3);
        g.lineTo(fx + Math.cos(back) * len, fy + Math.sin(back) * len + wob);
        g.lineTo(fx + Math.cos(back - 0.35) * R * 0.6, fy + Math.sin(back - 0.35) * R * 0.6 - wob * 0.3);
        g.closePath();
        g.fill();
      }
      const orb = g.createRadialGradient(fx - 2, fy - 2, 1, fx, fy, R * 1.7);
      orb.addColorStop(0, "rgba(255,255,255,0.98)");
      orb.addColorStop(0.35, "rgba(254,215,170,0.95)");
      orb.addColorStop(0.7, "rgba(249,115,22,0.9)");
      orb.addColorStop(1, "rgba(220,38,38,0)");
      g.fillStyle = orb;
      g.beginPath();
      g.arc(fx, fy, R * 1.7, 0, Math.PI * 2);
      g.fill();
      // swirl arcs rolling around the orb (the card's fire vortex)
      g.strokeStyle = "rgba(255,237,213,0.85)";
      g.lineWidth = 1.8;
      for (let i = 0; i < 2; i++) {
        const a0 = now / 90 + i * Math.PI;
        g.beginPath();
        g.arc(fx, fy, R * (0.75 + i * 0.3), a0, a0 + Math.PI * 1.1);
        g.stroke();
      }
      g.globalAlpha = 1;
    } else if (e.kind === "explosion") {
      // 爆裂火球 / 小火球 impact, as the card faces show it: first the
      // ground heats and cracks while the fireball arrives, then a
      // swirling fire dome erupts — bright core, rolling flame vortex
      // arcs, flame tongues around the rim, flying debris and embers
      // streaking up. e.x2 carries rank (skill) / star (normal) scale.
      const sc = 1 + 0.13 * ((e.x2 || 1) - 1);
      if (k < 0.32) {
        // arrival warning: a tightening ring of heat cracks on the ground
        const wk = k / 0.32;
        g.globalAlpha = 0.35 + wk * 0.5;
        g.strokeStyle = "#f97316";
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(e.x, e.y + 14, (46 - wk * 16) * sc, (46 - wk * 16) * sc * 0.34, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = "rgba(254,215,170,0.8)";
        g.lineWidth = 1.4;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + e.x * 0.02;
          g.beginPath();
          g.moveTo(e.x + Math.cos(a) * 8 * sc, e.y + 14 + Math.sin(a) * 3 * sc);
          g.lineTo(e.x + Math.cos(a) * (20 + wk * 14) * sc, e.y + 14 + Math.sin(a) * (7 + wk * 5) * sc);
          g.stroke();
        }
        g.globalAlpha = 1;
      } else {
        const bk = (k - 0.32) / 0.68;
        const R = (16 + bk * 58) * sc;
        g.globalAlpha = 1 - bk * bk;
        const dome = g.createRadialGradient(e.x, e.y, 1, e.x, e.y, R);
        dome.addColorStop(0, "rgba(255,255,255,0.95)");
        dome.addColorStop(0.3, "rgba(254,215,170,0.9)");
        dome.addColorStop(0.62, e.color);
        dome.addColorStop(1, "rgba(154,27,27,0)");
        g.fillStyle = dome;
        g.beginPath();
        g.arc(e.x, e.y, R, 0, Math.PI * 2);
        g.fill();
        // A-form signature: a hard orange-red SHOCKWAVE ring blasts
        // outward along the ground (and a thinner ring through the
        // air) ahead of the fire itself
        g.strokeStyle = `rgba(255,237,213,${0.95 * (1 - bk)})`;
        g.lineWidth = 3.6 - bk * 1.8;
        g.beginPath();
        g.ellipse(e.x, e.y + 13, (20 + bk * 128) * sc, (20 + bk * 128) * sc * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = `rgba(251,146,60,${0.8 * (1 - bk)})`;
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(e.x, e.y + 13, (12 + bk * 96) * sc, (12 + bk * 96) * sc * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = `rgba(254,215,170,${0.55 * (1 - bk)})`;
        g.lineWidth = 1.6;
        g.beginPath();
        g.arc(e.x, e.y, (18 + bk * 104) * sc, 0, Math.PI * 2);
        g.stroke();
        // rolling vortex: two flame arcs chasing around the dome
        for (let i = 0; i < 2; i++) {
          const a0 = now / 110 + i * Math.PI + e.x * 0.01;
          g.strokeStyle = i === 0 ? "rgba(255,237,213,0.9)" : "rgba(253,186,116,0.75)";
          g.lineWidth = 3 - i;
          g.beginPath();
          g.arc(e.x, e.y, R * (0.55 + i * 0.22), a0, a0 + Math.PI * 1.15);
          g.stroke();
        }
        // flame tongues licking up around the rim
        g.fillStyle = "rgba(251,146,60,0.85)";
        for (let i = 0; i < 7; i++) {
          const fx2 = e.x - R * 0.85 + (i * R * 1.7) / 6;
          const hgt = (12 + Math.sin(now / 70 + i * 2.3) * 5 + (i % 3) * 6) * sc * (1 - bk * 0.4);
          g.beginPath();
          g.moveTo(fx2 - 5 * sc, e.y + 12);
          g.quadraticCurveTo(fx2 - 2, e.y + 12 - hgt * 0.6, fx2 + Math.sin(i * 4.1) * 3, e.y + 12 - hgt);
          g.quadraticCurveTo(fx2 + 2, e.y + 12 - hgt * 0.6, fx2 + 5 * sc, e.y + 12);
          g.closePath();
          g.fill();
        }
        // debris rocks and embers
        g.fillStyle = "rgba(69,26,3,0.9)";
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + e.x * 0.013;
          const rr2 = (12 + bk * 46) * sc * (0.7 + 0.3 * Math.sin(i * 7.7));
          g.beginPath();
          g.arc(e.x + Math.cos(a) * rr2, e.y + Math.sin(a) * rr2 * 0.7 - bk * 14, 2.4 - bk, 0, Math.PI * 2);
          g.fill();
        }
        g.strokeStyle = "rgba(254,215,170,0.9)";
        g.lineWidth = 1.6;
        for (let i = 0; i < 4; i++) {
          const sx = e.x + Math.sin(i * 9.7 + e.x) * R * 0.5;
          g.beginPath();
          g.moveTo(sx, e.y - R * 0.2);
          g.lineTo(sx + Math.sin(i * 5.1) * 4, e.y - R * 0.2 - (8 + bk * 26) * sc);
          g.stroke();
        }
        g.globalAlpha = 1;
      }
    } else if (e.kind === "vineburst") {
      // 藤蔓爆发 (skill 月光藤蔓 / normal 藤蔓束缚 cast moment): thick
      // vines with leaves erupt out of the ground and whip outward —
      // the opening beat of the card faces' vine tangle. e.x2 = scale.
      const sc = 1 + 0.12 * ((e.x2 || 1) - 1);
      const grow = Math.min(1, k * 1.6);
      g.globalAlpha = 1 - k * k;
      for (let i = 0; i < 6; i++) {
        const f = i / 5;
        const vx = e.x + (f - 0.5) * 110 * sc;
        const hgt = (34 + (i % 3) * 16) * sc * grow;
        const sway = Math.sin(now / 160 + i * 1.7) * 4 * grow;
        g.strokeStyle = i % 2 ? "#22c55e" : "#15803d";
        g.lineWidth = 4.5 - (i % 3) * 0.8;
        g.beginPath();
        g.moveTo(vx, e.y + 16);
        g.quadraticCurveTo(vx + sway - 8, e.y + 16 - hgt * 0.55, vx + sway * 1.6 + (f - 0.5) * 14, e.y + 16 - hgt);
        g.stroke();
        // a leaf pair at the tip
        g.save();
        g.translate(vx + sway * 1.6 + (f - 0.5) * 14, e.y + 16 - hgt);
        g.rotate(-0.7 + Math.sin(now / 160 + i) * 0.2);
        g.fillStyle = "rgba(134,239,172,0.95)";
        g.beginPath();
        g.ellipse(0, 0, 7 * sc, 3 * sc, 0, 0, Math.PI * 2);
        g.fill();
        g.rotate(1.3);
        g.beginPath();
        g.ellipse(0, 0, 5.5 * sc, 2.4 * sc, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      // moon crescents glinting in the tangle (月光藤蔓's moonlight)
      g.fillStyle = "rgba(220,252,231,0.9)";
      drawCrescent(g, e.x - 18 * sc, e.y - 22 * sc * grow, 4, 0.5);
      drawCrescent(g, e.x + 24 * sc, e.y - 30 * sc * grow, 3.2, 0.9);
      g.globalAlpha = 1;
    } else if (e.kind === "frostburst") {
      // 寒霜爆发 (demon-gear landing burst): a crown of ice crystals
      // erupts from a snowflake seal — faceted shards fanning up,
      // frost mist at the base, snow sparkles.
      const sc = 1 + 0.12 * ((e.x2 || 1) - 1);
      const grow = Math.min(1, k * 2);
      g.globalAlpha = 1 - k * k;
      // frost mist base
      const mist = g.createRadialGradient(e.x, e.y + 12, 2, e.x, e.y + 12, 52 * sc);
      mist.addColorStop(0, "rgba(224,242,254,0.5)");
      mist.addColorStop(1, "rgba(224,242,254,0)");
      g.fillStyle = mist;
      g.beginPath();
      g.ellipse(e.x, e.y + 12, 52 * sc, 16 * sc, 0, 0, Math.PI * 2);
      g.fill();
      // crystal crown: shards of graded heights, light/dark facets
      for (let i = 0; i < 7; i++) {
        const f = (i - 3) / 3; // -1..1
        const bx = e.x + f * 40 * sc;
        const hgt = (46 - Math.abs(f) * 22 + (i % 2) * 7) * sc * grow;
        const wdt = (9 - Math.abs(f) * 2.5) * sc;
        g.fillStyle = "rgba(125,211,252,0.9)";
        g.beginPath();
        g.moveTo(bx - wdt, e.y + 14);
        g.lineTo(bx + f * 6, e.y + 14 - hgt);
        g.lineTo(bx + wdt, e.y + 14);
        g.closePath();
        g.fill();
        g.fillStyle = "rgba(240,249,255,0.95)";
        g.beginPath();
        g.moveTo(bx - wdt * 0.4, e.y + 14);
        g.lineTo(bx + f * 6, e.y + 14 - hgt);
        g.lineTo(bx + wdt * 0.55, e.y + 14);
        g.closePath();
        g.fill();
      }
      // snowflake seal flashing at the base
      g.strokeStyle = "rgba(255,255,255,0.9)";
      g.lineWidth = 1.6;
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3 + 0.4;
        g.beginPath();
        g.moveTo(e.x - Math.cos(a) * 17 * sc, e.y + 13 - Math.sin(a) * 5 * sc);
        g.lineTo(e.x + Math.cos(a) * 17 * sc, e.y + 13 + Math.sin(a) * 5 * sc);
        g.stroke();
      }
      g.globalAlpha = 1;
    } else if (e.kind === "mooncircle") {
      // Vertical moonlight rune array blooming at the staff orb on each
      // auto-attack shot: elliptical array, rune ticks, an inner
      // triangle, crescents and a glowing moon core — all blue-white.
      const R = 15 + k * 9;
      g.globalAlpha = (1 - k) * 0.95;
      g.strokeStyle = "#bfe3ff";
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(e.x, e.y, R * 0.46, R, 0, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 1.1;
      g.beginPath();
      g.ellipse(e.x, e.y, R * 0.36, R * 0.8, 0, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 1.4;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + now / 1400;
        const c = Math.cos(a);
        const sn = Math.sin(a);
        g.beginPath();
        g.moveTo(e.x + c * R * 0.42, e.y + sn * R * 0.92);
        g.lineTo(e.x + c * R * 0.48, e.y + sn * R * 1.05);
        g.stroke();
      }
      g.lineWidth = 1;
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 3 + now / 2000;
        const px = e.x + Math.cos(a) * R * 0.3;
        const py = e.y + Math.sin(a) * R * 0.62;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.stroke();
      g.fillStyle = "#e0f2fe";
      drawCrescent(g, e.x, e.y - R * 0.88, 3, 0.5);
      drawCrescent(g, e.x, e.y + R * 0.88, 3, Math.PI + 0.5);
      const coreR = 7 + Math.sin(Math.min(1, k) * Math.PI) * 2.5;
      const cg = g.createRadialGradient(e.x, e.y, 0.5, e.x, e.y, coreR * 1.9);
      cg.addColorStop(0, "rgba(255,255,255,0.95)");
      cg.addColorStop(0.5, "rgba(191,227,255,0.55)");
      cg.addColorStop(1, "rgba(125,211,252,0)");
      g.fillStyle = cg;
      g.beginPath();
      g.arc(e.x, e.y, coreR * 1.9, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    } else if (e.kind === "star") {
      // Four-point star sparkle shed by the moon orb's vortex trail.
      const r = 1.6 + (1 - k) * 4.2;
      const rot = e.x * 0.02 + now / 280;
      g.globalAlpha = 1 - k;
      g.fillStyle = e.color;
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = rot + (i * Math.PI) / 4;
        const rr = i % 2 === 0 ? r : r * 0.34;
        const px = e.x + Math.cos(a) * rr;
        const py = e.y + Math.sin(a) * rr;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.9)";
      g.beginPath();
      g.arc(e.x, e.y, r * 0.22, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    } else if (e.kind === "moonburst") {
      // Moon-orb impact (auto-attack only): blue-white starburst —
      // halo ring, crystalline shards radiating out, bright core flash.
      const sc = 1 + 0.14 * ((e.x2 || 1) - 1);
      g.globalAlpha = 1 - k;
      g.strokeStyle = e.color;
      g.lineWidth = 3 * (1 - k) + 0.6;
      g.beginPath();
      g.arc(e.x, e.y, (7 + k * 48) * sc, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = "#f0f9ff";
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + e.x * 0.013;
        const len = (12 + k * 40) * sc * (0.65 + 0.35 * Math.sin(i * 7.3));
        const wdt = 3.4 * (1 - k * 0.45);
        const r0 = (3 + k * 16) * sc;
        const cx = Math.cos(a);
        const sy = Math.sin(a);
        g.beginPath();
        g.moveTo(e.x + cx * r0 - sy * wdt, e.y + sy * r0 + cx * wdt);
        g.lineTo(e.x + cx * (r0 + len), e.y + sy * (r0 + len));
        g.lineTo(e.x + cx * r0 + sy * wdt, e.y + sy * r0 - cx * wdt);
        g.closePath();
        g.fill();
      }
      g.fillStyle = "rgba(255,255,255,0.92)";
      g.beginPath();
      g.arc(e.x, e.y, (1 - k) * 9 + 1.5, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    } else if (e.kind === "shatter") {
      // 冰锥术 C, as its selected form shows it: a cluster of
      // PURPLE-BLUE moonlit ice crystals — one tall central cone with
      // faceted indigo sides, smaller shards at its feet, a crescent
      // glint over the crown — spears up through the target, then
      // splinters into flying ice chips. e.x2 = the card's star level.
      const sc = 1 + 0.16 * ((e.x2 || 1) - 1);
      const grow = Math.min(1, k * 2.4);
      const baseY = e.y + 16;
      g.globalAlpha = 1 - Math.max(0, k - 0.55) * 2;
      // frost mist at the base
      const mist = g.createRadialGradient(e.x, baseY, 2, e.x, baseY, 40 * sc);
      mist.addColorStop(0, "rgba(221,214,254,0.55)");
      mist.addColorStop(1, "rgba(221,214,254,0)");
      g.fillStyle = mist;
      g.beginPath();
      g.ellipse(e.x, baseY, 40 * sc, 11 * sc, 0, 0, Math.PI * 2);
      g.fill();
      // crystal cluster: [x-offset, height, width] per shard
      const shards: Array<[number, number, number]> = [
        [0, 58, 15],
        [-17, 34, 10],
        [16, 38, 11],
        [-30, 20, 7],
        [29, 22, 8],
      ];
      for (const [off, hgt0, wdt0] of shards) {
        const hgt = hgt0 * sc * grow;
        const wdt = wdt0 * sc;
        const bx = e.x + off * sc;
        g.fillStyle = "rgba(99,102,241,0.85)";
        g.beginPath();
        g.moveTo(bx - wdt, baseY);
        g.lineTo(bx + off * 0.12, baseY - hgt);
        g.lineTo(bx + wdt, baseY);
        g.closePath();
        g.fill();
        g.fillStyle = "rgba(238,242,255,0.95)";
        g.beginPath();
        g.moveTo(bx - wdt * 0.35, baseY);
        g.lineTo(bx + off * 0.12, baseY - hgt);
        g.lineTo(bx + wdt * 0.5, baseY);
        g.closePath();
        g.fill();
      }
      // moonlight crescent glinting over the crown crystal
      g.fillStyle = "rgba(221,214,254,0.95)";
      drawCrescent(g, e.x + 10 * sc, baseY - 62 * sc * grow, 4.2 * sc, 0.6);
      // splinters flying once the crystals are fully grown
      if (k > 0.45) {
        const fk = (k - 0.45) / 0.55;
        g.fillStyle = "rgba(196,181,253,0.95)";
        for (let i = 0; i < 7; i++) {
          const a = -Math.PI * 0.85 + (i / 6) * Math.PI * 0.7 + e.x * 0.01;
          const rr2 = fk * 44 * sc * (0.6 + 0.4 * Math.sin(i * 6.3));
          const px = e.x + Math.cos(a) * rr2;
          const py = baseY - 26 * sc + Math.sin(a) * rr2 * 0.6 + fk * fk * 16;
          g.save();
          g.translate(px, py);
          g.rotate(a + fk * 3 + i);
          g.fillRect(-3.4, -1.1, 6.8, 2.2);
          g.restore();
        }
      }
      g.globalAlpha = 1;
    } else if (e.kind === "doomarrow") {
      // 终焉之箭， procedural twin of the sprite treatment: ONE GIANT
      // blue-white MOONLIGHT arrow streaking from the staff down the
      // whole road — a moon-silver shaft, a great crescent riding at
      // its head, and a WIDE swirling ribbon of starlight winding
      // behind it. Deliberately far bigger and heavier than the slim
      // pierce arrows. It rides the same shallow projectile arc.
      const p = Math.min(1, k * 1.12);
      const head = projArc(e.x, e.y, e.x2, e.y2, p, 36);
      const ax = head.x;
      const ay = head.y;
      const ang = head.ang;
      g.globalAlpha = 0.95;
      // moonlight trail: a broad fading ribbon following the flown
      // arc, with four-point stars twinkling along it
      for (const [wdt, style] of [
        [15, "rgba(147,197,253,0.35)"],
        [5, "rgba(219,234,254,0.65)"],
      ] as Array<[number, string]>) {
        g.strokeStyle = style;
        g.lineWidth = wdt;
        g.lineCap = "round";
        g.beginPath();
        for (let i = 0; i <= 12; i++) {
          const pt = projArc(e.x, e.y, e.x2, e.y2, (p * i) / 12, 36);
          const wob = Math.sin((i / 12) * 9 + now / 70) * 7 * (i / 12);
          if (i === 0) g.moveTo(pt.x, pt.y + wob);
          else g.lineTo(pt.x, pt.y + wob);
        }
        g.stroke();
      }
      g.fillStyle = "rgba(239,246,255,0.95)";
      for (let i = 0; i < 4; i++) {
        const f = 0.2 + i * 0.22;
        const pt = projArc(e.x, e.y, e.x2, e.y2, p * f, 36);
        const sx = pt.x;
        const sy = pt.y + Math.sin(f * 9 + now / 70) * 7 * f - 8;
        const r = 3.6 - i * 0.5;
        g.beginPath();
        for (let sp = 0; sp < 8; sp++) {
          const sa = (sp * Math.PI) / 4 + now / 300;
          const sr = sp % 2 === 0 ? r : r * 0.34;
          const spx = sx + Math.cos(sa) * sr;
          const spy = sy + Math.sin(sa) * sr;
          if (sp === 0) g.moveTo(spx, spy);
          else g.lineTo(spx, spy);
        }
        g.closePath();
        g.fill();
      }
      // the giant arrow, drawn 1.75x the old doom arrow's size
      g.save();
      g.translate(ax, ay);
      g.rotate(ang);
      g.scale(1.75, 1.75);
      g.fillStyle = "#1d4ed8";
      g.fillRect(-32, -2.8, 28, 5.6);
      g.fillStyle = "rgba(239,246,255,0.95)";
      g.fillRect(-32, -1, 28, 2);
      g.fillStyle = "#93c5fd";
      g.beginPath();
      g.moveTo(17, 0);
      g.lineTo(-5, -9.5);
      g.lineTo(-1.5, 0);
      g.lineTo(-5, 9.5);
      g.closePath();
      g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.moveTo(17, 0);
      g.lineTo(-5, -9.5);
      g.lineTo(-1.5, 0);
      g.closePath();
      g.fill();
      // barbs + fletching
      g.fillStyle = "#60a5fa";
      g.beginPath();
      g.moveTo(-26, -2.8);
      g.lineTo(-37, -11);
      g.lineTo(-32, -1);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(-26, 2.8);
      g.lineTo(-37, 11);
      g.lineTo(-32, 1);
      g.closePath();
      g.fill();
      // the crescent moon riding at the arrowhead
      g.fillStyle = "rgba(239,246,255,0.95)";
      drawCrescent(g, 12, -13, 5.2, 0.5);
      g.restore();
      g.globalAlpha = 1;
    } else if (e.kind === "doomburst") {
      // 终焉之箭 C impact: the moonlight arrow strikes and a fan of
      // blue-white moon-shards bursts UPWARD out of the ground in a
      // radiating spray, crescents glinting among them. The burst
      // waits for the arrow's flight (first 30% of the effect), then
      // fans out (rank scales it via e.x2).
      const sc = 1 + 0.15 * ((e.x2 || 1) - 1);
      if (k > 0.3) {
        const bk = (k - 0.3) / 0.7;
        g.globalAlpha = 1 - bk * bk;
        // shadow flash + moonlight core at the strike point
        g.fillStyle = "rgba(10,25,60,0.55)";
        g.beginPath();
        g.ellipse(e.x, e.y + 12, (16 + bk * 10) * sc, 6 * sc, 0, 0, Math.PI * 2);
        g.fill();
        const core = g.createRadialGradient(e.x, e.y, 1, e.x, e.y, 20 * sc);
        core.addColorStop(0, "rgba(255,255,255,0.95)");
        core.addColorStop(0.55, "rgba(147,197,253,0.55)");
        core.addColorStop(1, "rgba(37,99,235,0)");
        g.fillStyle = core;
        g.beginPath();
        g.arc(e.x, e.y, 20 * sc, 0, Math.PI * 2);
        g.fill();
        // the fan: moon-shards radiating upward-outward, longest at centre
        for (let i = 0; i < 11; i++) {
          const f = i / 10; // 0..1 across the fan
          const a = Math.PI + f * Math.PI; // pointing up, fanning left..right (canvas y-down: PI..2PI is up)
          const len = (18 + bk * 52) * sc * (0.55 + 0.45 * Math.sin(f * Math.PI)) * (0.8 + 0.2 * Math.sin(i * 5.3));
          const cx = Math.cos(a);
          const sy = Math.sin(a);
          const x0 = e.x + cx * 5 * sc;
          const y0 = e.y + 8 + sy * 2;
          const x1 = e.x + cx * len;
          const y1 = e.y + 8 + sy * len;
          g.strokeStyle = "#60a5fa";
          g.lineWidth = 2.6;
          g.beginPath();
          g.moveTo(x0, y0);
          g.lineTo(x1, y1);
          g.stroke();
          g.fillStyle = "#dbeafe";
          g.beginPath();
          g.moveTo(x1 + cx * 8 * sc, y1 + sy * 8 * sc);
          g.lineTo(x1 - sy * 3.6, y1 + cx * 3.6);
          g.lineTo(x1 + sy * 3.6, y1 - cx * 3.6);
          g.closePath();
          g.fill();
        }
        // crescents glinting in the spray
        g.fillStyle = "rgba(239,246,255,0.9)";
        drawCrescent(g, e.x - 14 * sc, e.y - 20 * sc * bk - 4, 4 * sc, 0.5);
        drawCrescent(g, e.x + 16 * sc, e.y - 26 * sc * bk - 2, 3.2 * sc, 0.9);
        g.globalAlpha = 1;
      }
    } else if (e.kind === "meteor") {
      // 陨星坠落： a cracked burning rock streaks in from OFF-SCREEN
      // at the upper left — the elf's side of the sky — with a long
      // flame tail, falling toward the target while a target ring
      // burns on the ground; on impact a fire dome and a ring of
      // debris erupt (the burn zone then takes over). e.x2 = rank
      // scale.
      const sc = 1 + 0.12 * ((e.x2 || 1) - 1);
      if (k < 0.55) {
        const p = k / 0.55;
        // the same PARABOLA as the sprite treatment: in from
        // off-screen upper-left, gravity steepening the dive into
        // the ring
        const msx = -110;
        const msy = e.y - 460;
        const pos = projArc(msx, msy, e.x, e.y, p, Math.min(70, Math.max(25, Math.hypot(e.x - msx, e.y - msy) * 0.06)));
        const mx = pos.x;
        const my = pos.y;
        // target ring tightening on the ground
        g.globalAlpha = 0.4 + p * 0.55;
        g.strokeStyle = "#f97316";
        g.lineWidth = 2.4;
        g.beginPath();
        g.ellipse(e.x, e.y + 14, (58 - p * 20) * sc, (58 - p * 20) * sc * 0.34, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = "rgba(254,215,170,0.85)";
        g.lineWidth = 1.4;
        g.beginPath();
        g.ellipse(e.x, e.y + 14, (58 - p * 20) * sc * 0.62, (58 - p * 20) * sc * 0.21, 0, 0, Math.PI * 2);
        g.stroke();
        // flame tail: three tongues streaming back along the
        // parabola's tangent, opposite the direction of travel
        const tdx = Math.cos(pos.ang);
        const tdy = Math.sin(pos.ang);
        for (let i = 0; i < 3; i++) {
          const len = (64 - i * 14) * (0.85 + 0.15 * Math.sin(now / 45 + i * 2));
          const off = (i - 1) * 7;
          g.fillStyle = i === 0 ? "rgba(220,38,38,0.5)" : i === 1 ? "rgba(249,115,22,0.6)" : "rgba(253,186,116,0.65)";
          g.beginPath();
          g.moveTo(mx - tdy * (8 + off) - tdx * 6, my + tdx * (8 + off) - tdy * 6);
          g.lineTo(mx - tdx * len - tdy * off * 0.4, my - tdy * len + tdx * off * 0.4);
          g.lineTo(mx + tdy * (8 - off) - tdx * 6, my - tdx * (8 - off) - tdy * 6);
          g.closePath();
          g.fill();
        }
        // the rock: dark cracked ball with glowing fissures
        const rock = g.createRadialGradient(mx - 5, my - 5, 2, mx, my, 19 * sc);
        rock.addColorStop(0, "#fdba74");
        rock.addColorStop(0.45, "#9a3412");
        rock.addColorStop(1, "#431407");
        g.fillStyle = rock;
        g.beginPath();
        g.arc(mx, my, 17 * sc, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "rgba(255,237,213,0.9)";
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(mx - 10 * sc, my - 4 * sc);
        g.lineTo(mx - 2 * sc, my + 1 * sc);
        g.lineTo(mx - 6 * sc, my + 8 * sc);
        g.moveTo(mx - 2 * sc, my + 1 * sc);
        g.lineTo(mx + 7 * sc, my - 3 * sc);
        g.stroke();
        g.globalAlpha = 1;
      } else {
        // one fast blast beat, spent by bk = 1 (k ≈ 0.75): after
        // the landing the ground shows only the burn zone's lava
        const bk = Math.min(1, (k - 0.55) / 0.2);
        const R = (18 + bk * 66) * sc;
        g.globalAlpha = 1 - bk * bk;
        const dome = g.createRadialGradient(e.x, e.y, 1, e.x, e.y, R);
        dome.addColorStop(0, "rgba(255,255,255,0.95)");
        dome.addColorStop(0.35, "rgba(254,215,170,0.9)");
        dome.addColorStop(0.65, "#f97316");
        dome.addColorStop(1, "rgba(154,27,27,0)");
        g.fillStyle = dome;
        g.beginPath();
        g.arc(e.x, e.y, R, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "rgba(254,215,170,0.9)";
        g.lineWidth = 2.4;
        g.beginPath();
        g.ellipse(e.x, e.y + 14, R * 1.05, R * 0.36, 0, 0, Math.PI * 2);
        g.stroke();
        // A-form signature: the burning meteor's SHOCKWAVE — a hard
        // ring blasting outward along the ground from the crater
        g.strokeStyle = `rgba(255,237,213,${0.95 * (1 - bk)})`;
        g.lineWidth = 4 - bk * 2;
        g.beginPath();
        g.ellipse(e.x, e.y + 14, (24 + bk * 168) * sc, (24 + bk * 168) * sc * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = `rgba(249,115,22,${0.75 * (1 - bk)})`;
        g.lineWidth = 2.2;
        g.beginPath();
        g.ellipse(e.x, e.y + 14, (14 + bk * 128) * sc, (14 + bk * 128) * sc * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = "rgba(69,26,3,0.9)";
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + e.x * 0.011;
          const rr2 = (14 + bk * 54) * sc * (0.7 + 0.3 * Math.sin(i * 6.7));
          g.beginPath();
          g.arc(e.x + Math.cos(a) * rr2, e.y + Math.sin(a) * rr2 * 0.65 - bk * 18, 2.6 - bk, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
      }
    } else if (e.kind === "hellgate") {
      // 放逐之门： the HELL GATE and its chains (see drawHellGate)
      drawHellGate(g, s, e, k, now);
    } else if (e.kind === "timecircle") {
      // 时间停滞 A, as its selected form shows it: a great GOLDEN
      // clock magic array — gear teeth around the rim, Roman numerals,
      // ornate hands creeping almost to a stop — over a glowing rune
      // circle on the ground, with frozen shards drifting down (rank
      // scales it via e.x2).
      const R = 74 * (1 + 0.1 * ((e.x2 || 1) - 1));
      g.globalAlpha = (1 - k) * 0.95;
      // gear teeth
      g.fillStyle = "rgba(217,164,32,0.9)";
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 + now / 6000;
        g.save();
        g.translate(e.x + Math.cos(a) * R * 1.03, e.y + Math.sin(a) * R * 1.03);
        g.rotate(a + Math.PI / 2);
        g.fillRect(-2.4, -3.4, 4.8, 6.8);
        g.restore();
      }
      g.strokeStyle = "#fbbf24";
      g.lineWidth = 3;
      g.beginPath();
      g.arc(e.x, e.y, R, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(e.x, e.y, R * 0.86, 0, Math.PI * 2);
      g.stroke();
      // Roman numerals at the twelve hours
      const numerals = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
      g.fillStyle = "#fde68a";
      g.font = `bold ${Math.round(R * 0.16)}px Georgia, serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      for (let i = 0; i < 12; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 6;
        g.fillText(numerals[i] ?? "", e.x + Math.cos(a) * R * 0.68, e.y + Math.sin(a) * R * 0.68);
      }
      g.textBaseline = "alphabetic";
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const long = i % 3 === 0;
        g.lineWidth = long ? 2.4 : 1.2;
        g.beginPath();
        g.moveTo(e.x + Math.cos(a) * R * 0.8, e.y + Math.sin(a) * R * 0.8);
        g.lineTo(e.x + Math.cos(a) * R * 0.86, e.y + Math.sin(a) * R * 0.86);
        g.stroke();
      }
      const hA = -Math.PI / 2 + now / 9000;
      const mA = -Math.PI / 2 + now / 1500;
      g.strokeStyle = "#fff7ed";
      g.lineWidth = 3.6;
      g.beginPath();
      g.moveTo(e.x, e.y);
      g.lineTo(e.x + Math.cos(hA) * R * 0.42, e.y + Math.sin(hA) * R * 0.42);
      g.stroke();
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(e.x, e.y);
      g.lineTo(e.x + Math.cos(mA) * R * 0.62, e.y + Math.sin(mA) * R * 0.62);
      g.stroke();
      g.fillStyle = "#fde68a";
      g.beginPath();
      g.arc(e.x, e.y, 3.4, 0, Math.PI * 2);
      g.fill();
      // ground rune circle beneath the clock
      g.strokeStyle = "rgba(251,191,36,0.65)";
      g.lineWidth = 1.8;
      g.beginPath();
      g.ellipse(e.x, e.y + R * 1.28, R * 0.95, R * 0.26, 0, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([6, 7]);
      g.beginPath();
      g.ellipse(e.x, e.y + R * 1.28, R * 0.78, R * 0.2, 0, now / 1400, now / 1400 + Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      // frozen shards drifting slowly down around the clock
      g.fillStyle = "rgba(253,230,138,0.8)";
      for (let i = 0; i < 6; i++) {
        const sx = e.x + Math.sin(i * 12.9898) * R * 1.15;
        const sy = e.y - R * 0.9 + ((now / 90 + i * 31) % (R * 1.7));
        g.save();
        g.translate(sx, sy);
        g.rotate(i * 1.3 + now / 2400);
        g.beginPath();
        g.moveTo(0, -5);
        g.lineTo(3, 3);
        g.lineTo(-3, 3);
        g.closePath();
        g.fill();
        g.restore();
      }
      g.globalAlpha = 1;
    } else if (e.kind === "judgment") {
      // 圣光审判 B, as its selected form shows it: a colossal golden
      // CROSS-SWORD plunges out of the sky and plants itself in the
      // road at the field's centre — a column of holy light around the
      // falling blade, then an impact shock ring, fanned rays and
      // white feathers drifting down (e.y is the ground line, rank
      // scales it via e.x2).
      const sc = 1 + 0.12 * ((e.x2 || 1) - 1);
      const cx = e.x;
      const groundY = e.y + 12;
      const drop = Math.min(1, k * 2.6);
      // the sword drops VERTICALLY from the sky directly above
      // the strike point (same timing as the sprite path: no
      // diagonal entry), accelerating as it plants itself. The
      // fall rate matches the sprite path exactly (k × 2.6, plant
      // at k = 0.385) so the engine's damage frame and this
      // fallback's planting frame are the same frame — at 2.4 the
      // drawn sword landed ~0.06 s AFTER the damage fired.
      const spos = projArc(cx, -170, cx, groundY, drop * drop * (0.55 + 0.45 * drop), 0);
      const tipY = spos.y;
      const impacted = drop >= 1;
      const ik = impacted ? Math.min(1, (k - 1 / 2.6) * 2.2) : 0;
      g.globalAlpha = 1 - Math.max(0, k - 0.72) * 3;
      // NO effects before the planting (user rule, 2026-12-12):
      // while the sword falls there is only the sword — the rune
      // platform and the column of light appear AT the landing,
      // together with the impact ring below
      if (impacted) {
        // rune platform under the impact point, kindled by the blow
        g.save();
        g.globalAlpha *= Math.min(1, ik * 3 + 0.25);
        g.strokeStyle = "rgba(253,230,138,0.9)";
        g.lineWidth = 2.2;
        for (const rr2 of [46, 34]) {
          g.beginPath();
          g.ellipse(cx, groundY, rr2 * sc, rr2 * sc * 0.3, 0, 0, Math.PI * 2);
          g.stroke();
        }
        g.fillStyle = "rgba(254,249,195,0.9)";
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.4;
          g.beginPath();
          g.arc(cx + Math.cos(a) * 40 * sc, groundY + Math.sin(a) * 12 * sc, 1.7, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
        // the column of light settles over the planted sword and
        // burns down as the impact spends itself
        const beamW = 30 * sc;
        const beam = g.createLinearGradient(cx, 0, cx, groundY);
        beam.addColorStop(0, "rgba(254,240,138,0)");
        beam.addColorStop(0.4, `rgba(254,240,138,${0.4 * (1 - ik * 0.75)})`);
        beam.addColorStop(1, `rgba(255,255,255,${0.85 * (1 - ik * 0.75)})`);
        g.fillStyle = beam;
        g.fillRect(cx - beamW / 2, 0, beamW, groundY);
      }
      // ---- the cross-sword, drawn in its own frame: tip at the
      // origin, blade running up the local -y; the frame starts on
      // the parabola's tangent and STRAIGHTENS to perfectly upright
      // through the second half of the fall, so the blade plants
      // VERTICAL in the middle of the ground ----
      const bladeLen = 168 * sc;
      const guardY = -bladeLen;
      g.save();
      g.translate(spos.x, tipY);
      g.rotate((spos.ang - Math.PI / 2) * (1 - smooth01(Math.max(0, (drop - 0.5) / 0.5))));
      // blade: tapered, white-hot core with golden edges
      const bladeGrad = g.createLinearGradient(-7 * sc, 0, 7 * sc, 0);
      bladeGrad.addColorStop(0, "#b45309");
      bladeGrad.addColorStop(0.5, "#fff7ed");
      bladeGrad.addColorStop(1, "#b45309");
      g.fillStyle = bladeGrad;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-6.5 * sc, -bladeLen * 0.22);
      g.lineTo(-5 * sc, guardY);
      g.lineTo(5 * sc, guardY);
      g.lineTo(6.5 * sc, -bladeLen * 0.22);
      g.closePath();
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.95)";
      g.fillRect(-1.1 * sc, guardY, 2.2 * sc, bladeLen * 0.94);
      // crossguard: an ornate horizontal bar with curled, flared ends
      const gw = 46 * sc;
      const guardGrad = g.createLinearGradient(-gw, 0, gw, 0);
      guardGrad.addColorStop(0, "#92400e");
      guardGrad.addColorStop(0.5, "#fde68a");
      guardGrad.addColorStop(1, "#92400e");
      g.fillStyle = guardGrad;
      g.beginPath();
      g.moveTo(-gw, guardY - 3 * sc);
      g.quadraticCurveTo(-gw - 6 * sc, guardY - 9 * sc, -gw + 3 * sc, guardY - 12 * sc);
      g.lineTo(-8 * sc, guardY - 6 * sc);
      g.lineTo(8 * sc, guardY - 6 * sc);
      g.lineTo(gw - 3 * sc, guardY - 12 * sc);
      g.quadraticCurveTo(gw + 6 * sc, guardY - 9 * sc, gw, guardY - 3 * sc);
      g.quadraticCurveTo(0, guardY + 3.5 * sc, -gw, guardY - 3 * sc);
      g.closePath();
      g.fill();
      // grip + pommel gem above the guard
      g.fillStyle = "#78350f";
      g.fillRect(-3.4 * sc, guardY - 22 * sc, 6.8 * sc, 11 * sc);
      g.fillStyle = "#f59e0b";
      g.beginPath();
      g.arc(0, guardY - 26 * sc, 5 * sc, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#fff7ed";
      g.beginPath();
      g.arc(0, guardY - 26 * sc, 2 * sc, 0, Math.PI * 2);
      g.fill();
      g.restore();
      // ---- impact: a shock ring blasting across the WHOLE field,
      // fanned rays, debris, feathers ----
      if (impacted) {
        g.strokeStyle = `rgba(254,240,138,${0.9 * (1 - ik)})`;
        g.lineWidth = 3.4 - ik * 1.6;
        g.beginPath();
        g.ellipse(cx, groundY, (26 + ik * W * 0.58) * sc, (26 + ik * W * 0.58) * sc * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - ik)})`;
        g.lineWidth = 1.8;
        g.beginPath();
        g.ellipse(cx, groundY, (14 + ik * W * 0.4) * sc, (14 + ik * W * 0.4) * sc * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = "rgba(254,240,138,0.8)";
        g.lineWidth = 2.2;
        for (let r2 = 0; r2 < 7; r2++) {
          const a = -Math.PI * 0.92 + (r2 / 6) * Math.PI * 0.84;
          const len = (44 + ik * 66) * sc * (0.7 + 0.3 * Math.sin(r2 * 4.7));
          g.beginPath();
          g.moveTo(cx + Math.cos(a) * 10, groundY + Math.sin(a) * 4);
          g.lineTo(cx + Math.cos(a) * len, groundY + Math.sin(a) * len * 0.8);
          g.stroke();
        }
        g.fillStyle = "rgba(120,53,15,0.9)";
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + cx * 0.01;
          const rr2 = (16 + ik * 74) * sc * (0.7 + 0.3 * Math.sin(i * 6.9));
          g.beginPath();
          g.arc(cx + Math.cos(a) * rr2, groundY - 4 + Math.sin(a) * rr2 * 0.24 - ik * 10, 2.4 - ik, 0, Math.PI * 2);
          g.fill();
        }
      }
      // white feathers drifting down around the sword
      for (let i = 0; i < 5; i++) {
        const fx = cx + Math.sin(i * 12.9898 + 1) * 150 * sc;
        const fy = 24 + ((now / 16 + i * 53) % 210);
        g.save();
        g.translate(fx + Math.sin(now / 600 + i * 2) * 7, fy);
        g.rotate(0.7 + Math.sin(now / 500 + i) * 0.35);
        g.fillStyle = "rgba(255,251,235,0.9)";
        g.beginPath();
        g.ellipse(0, 0, 9, 3.1, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "rgba(217,164,32,0.7)";
        g.lineWidth = 0.9;
        g.beginPath();
        g.moveTo(-9, 0);
        g.lineTo(9, 0);
        g.stroke();
        g.restore();
      }
      g.globalAlpha = 1;
    } else if (e.kind === "wave") {
      // 击退波, as its card face shows it: a curling WATER crest — a
      // spiral-curl breaker sweeping right with foam droplets flying
      // off it and ripple rings spreading on the ground (star scales
      // it via e.x2).
      const sc = 1 + 0.18 * ((e.x2 || 1) - 1);
      const sweep = k * 120 * sc;
      const cx = e.x + 26 * sc + sweep;
      const cy = e.y - 6;
      g.globalAlpha = 1 - k * 0.7;
      // ground ripples left behind the crest
      g.strokeStyle = "rgba(125,211,252,0.6)";
      g.lineWidth = 1.8;
      for (let i = 0; i < 3; i++) {
        const rr = (16 + k * 46 - i * 10) * sc;
        if (rr <= 4) continue;
        g.beginPath();
        g.ellipse(e.x + 10 + i * 16, e.y + 14, rr, rr * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
      }
      // the breaker body: a filled wave wall with a spiral curl on top
      const wallGrad = g.createLinearGradient(cx, cy - 44 * sc, cx, cy + 16);
      wallGrad.addColorStop(0, "rgba(186,230,253,0.95)");
      wallGrad.addColorStop(0.5, "rgba(56,189,248,0.85)");
      wallGrad.addColorStop(1, "rgba(3,105,161,0.75)");
      g.fillStyle = wallGrad;
      g.beginPath();
      g.moveTo(e.x - 6, cy + 16);
      g.quadraticCurveTo(cx - 26 * sc, cy + 12, cx - 20 * sc, cy - 16 * sc);
      g.quadraticCurveTo(cx - 14 * sc, cy - 40 * sc, cx + 8 * sc, cy - 42 * sc);
      g.quadraticCurveTo(cx + 24 * sc, cy - 40 * sc, cx + 20 * sc, cy - 18 * sc);
      g.quadraticCurveTo(cx + 16 * sc, cy + 4, cx + 26 * sc, cy + 16);
      g.closePath();
      g.fill();
      // the curl: a spiral at the crest's lip
      g.strokeStyle = "rgba(240,249,255,0.95)";
      g.lineWidth = 2.6;
      g.beginPath();
      for (let i = 0; i <= 14; i++) {
        const f = i / 14;
        const a = f * Math.PI * 3.6 + now / 200;
        const rr = (13 - f * 9) * sc;
        const px = cx + 6 * sc + Math.cos(a) * rr;
        const py = cy - 34 * sc + Math.sin(a) * rr * 0.8;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();
      // foam droplets flying right off the crest
      g.fillStyle = "rgba(224,242,254,0.95)";
      for (let i = 0; i < 6; i++) {
        const f = (i / 5 + k * 0.7) % 1;
        const px = cx + 14 * sc + f * 52 * sc;
        const py = cy - 30 * sc + Math.sin(i * 7.3) * 12 - f * 8 + f * f * 22;
        g.beginPath();
        g.arc(px, py, 2.4 - f * 1.2, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    } else if (e.kind === "heal") {
      // 修复术, as its card face shows it: a glowing green CROSS with
      // two leaves at its base, rising over the road on a soft
      // light column, plus-sign sparkles floating up around it (star
      // scales it via e.x2). e.x/e.y anchor at the cast point.
      const sc = 1 + 0.15 * ((e.x2 || 1) - 1);
      const rise = Math.sin(Math.min(1, k * 1.4) * Math.PI * 0.5);
      const cx = e.x;
      const cy = e.y - 120 * rise * sc - 30;
      g.globalAlpha = 1 - k * k;
      // soft light column
      const col = g.createLinearGradient(cx, cy - 10, cx, e.y + 6);
      col.addColorStop(0, "rgba(74,222,128,0)");
      col.addColorStop(1, "rgba(74,222,128,0.30)");
      g.fillStyle = col;
      g.fillRect(cx - 20 * sc, cy - 6, 40 * sc, e.y + 6 - cy);
      // light pool at the base
      g.strokeStyle = "rgba(134,239,172,0.8)";
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(cx, e.y + 4, 30 * sc * rise + 6, 8 * sc, 0, 0, Math.PI * 2);
      g.stroke();
      // the cross
      const cr = 15 * sc;
      g.fillStyle = "#22c55e";
      g.fillRect(cx - cr * 0.28, cy - cr, cr * 0.56, cr * 2);
      g.fillRect(cx - cr * 0.85, cy - cr * 0.42, cr * 1.7, cr * 0.56);
      g.fillStyle = "rgba(220,252,231,0.95)";
      g.fillRect(cx - cr * 0.12, cy - cr * 0.88, cr * 0.24, cr * 1.76);
      g.fillRect(cx - cr * 0.7, cy - cr * 0.3, cr * 1.4, cr * 0.24);
      // two leaves curling at the cross's foot
      g.fillStyle = "#16a34a";
      for (const side of [-1, 1]) {
        g.save();
        g.translate(cx + side * cr * 0.5, cy + cr * 0.95);
        g.rotate(side * -0.7);
        g.beginPath();
        g.ellipse(side * cr * 0.34, 0, cr * 0.42, cr * 0.17, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      // plus sparkles rising around the cross
      for (let i = 0; i < 8; i++) {
        const sx = e.x + Math.sin(i * 12.9898) * 44 * sc;
        const sy = e.y - ((k * 90 + i * 13) % 95) * sc;
        const r = (3.4 - (i % 3) * 0.7) * sc;
        g.fillStyle = i % 3 === 0 ? "#ecfdf5" : "#4ade80";
        g.beginPath();
        g.moveTo(sx, sy - r * 1.7);
        g.lineTo(sx + r * 0.45, sy - r * 0.45);
        g.lineTo(sx + r * 1.7, sy);
        g.lineTo(sx + r * 0.45, sy + r * 0.45);
        g.lineTo(sx, sy + r * 1.7);
        g.lineTo(sx - r * 0.45, sy + r * 0.45);
        g.lineTo(sx - r * 1.7, sy);
        g.lineTo(sx - r * 0.45, sy - r * 0.45);
        g.closePath();
        g.fill();
      }
      g.globalAlpha = 1;
    } else if (e.kind === "volley") {
      // 箭矢齐射, as its card face shows it: a dense diagonal RAIN of
      // arrows slanting down across the whole row in two waves, each
      // arrow a shaft with a pale head and speed lines behind it.
      g.globalAlpha = 1 - k * 0.6;
      const span = e.x2 - e.x;
      for (let waveI = 0; waveI < 2; waveI++) {
        const wp = Math.min(1, Math.max(0, k * 1.6 - waveI * 0.35));
        if (wp <= 0) continue;
        for (let i = 0; i < 11; i++) {
          const f = i / 10;
          const ax = e.x + span * f + waveI * 26;
          const ay = e.y - 74 + wp * 62 + ((i * 29 + waveI * 13) % 26);
          g.strokeStyle = "rgba(253,230,138,0.9)";
          g.lineWidth = 2.1;
          g.beginPath();
          g.moveTo(ax - 15, ay - 9);
          g.lineTo(ax + 7, ay + 4);
          g.stroke();
          g.strokeStyle = "rgba(254,243,199,0.45)";
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(ax - 26, ay - 15);
          g.lineTo(ax - 17, ay - 10);
          g.stroke();
          g.fillStyle = "#fef3c7";
          g.beginPath();
          g.moveTo(ax + 13, ay + 7);
          g.lineTo(ax + 4, ay + 2);
          g.lineTo(ax + 6, ay + 9);
          g.closePath();
          g.fill();
        }
      }
      g.globalAlpha = 1;
    }
  }

  // Floating texts
  g.font = "bold 15px system-ui, sans-serif";
  g.textAlign = "center";
  for (const f of s.floats) {
    g.globalAlpha = Math.min(1, f.t * 2);
    g.fillStyle = f.color;
    g.fillText(f.text, f.x, f.y);
  }
  g.globalAlpha = 1;

  // ---- Grandeur ambience: fullscreen light & pressure ----
  // Big casts do not stay inside their sprite: their element's light
  // floods the whole frame, impacts flash the full screen for a beat,
  // and while a legendary field holds, the frame's edges darken so
  // the battlefield feels pressed in on. Pure atmosphere — colours
  // and envelopes follow each card's own element, nothing new is
  // drawn that could read as pasted art.
  {
    let pressure = 0;
    if (s.timeStop > 0 || s.worldRoot > 0) pressure = Math.max(pressure, 0.55);
    for (const z of s.zones) if (z.kind === "eclipse") pressure = Math.max(pressure, 0.5);
    g.save();
    g.globalCompositeOperation = "lighter";
    for (const e of s.effects) {
      const k = 1 - e.t / e.dur;
      const env = fxEnv(k);
      let rgb: string | null = null;
      let cx = e.x;
      let cy = e.y - 50;
      let strength = 0;
      let radius = 760;
      switch (e.kind) {
        case "explosion": rgb = "249,115,22"; strength = 0.13 * env; break;
        case "meteor": rgb = "249,115,22"; strength = (k < 0.52 ? 0.07 : 0.2) * env; break;
        case "judgment": rgb = "251,191,36"; strength = k >= 0.385 ? 0.16 * env : 0; cy = e.y - 130; break;
        case "timecircle": rgb = "245,158,11"; strength = 0.13 * env; cy = e.y; pressure = Math.max(pressure, 0.45 * env); break;
        case "hellgate": rgb = "239,68,68"; strength = 0.15 * env; cy = e.y - 90; pressure = Math.max(pressure, 0.35 * env); break;
        case "doomarrow": rgb = "147,197,253"; strength = 0.09 * env; cx = W / 2; break;
        case "piercecircle": rgb = "147,197,253"; strength = 0.08 * env; break;
        case "dragonfire": rgb = "251,146,60"; strength = 0.08 * env; cx = W / 2; cy = ROAD_Y - 70; break;
        case "stormwind": rgb = "153,246,228"; strength = 0.07 * env; cx = W / 2; cy = ROAD_Y - 60; break;
        case "holychain": rgb = "251,191,36"; strength = 0.07 * env; break;
        default: break;
      }
      if (rgb && strength > 0.004) {
        const grad = g.createRadialGradient(cx, cy, 10, cx, cy, radius);
        grad.addColorStop(0, `rgba(${rgb},${strength})`);
        grad.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = grad;
        g.fillRect(0, 0, W, H);
      }
      // impact flashes: one hard beat of full-frame light the moment
      // the meteor / the judgment sword actually lands
      let flash = 0;
      let flashRgb = "255,220,160";
      if (e.kind === "meteor" && k >= 0.52 && k < 0.68) flash = (1 - (k - 0.52) / 0.16) * 0.22;
      // the judgment flash starts EXACTLY at the planting frame
      // (k = 0.385, where the sword's fall completes and the engine
      // fires the damage) — it used to start at k = 0.36, flashing
      // ~0.05 s before the blade touched the ground (timing audit,
      // 2026-12-13: "没插地先闪")
      if (e.kind === "judgment" && k >= 0.385 && k < 0.52) {
        flash = (1 - (k - 0.385) / 0.135) * 0.17;
        flashRgb = "255,244,200";
      }
      if (flash > 0.004) {
        g.fillStyle = `rgba(${flashRgb},${flash})`;
        g.fillRect(0, 0, W, H);
      }
    }
    g.restore();
    if (pressure > 0.02) {
      const vg = g.createRadialGradient(W / 2, H * 0.46, H * 0.42, W / 2, H * 0.46, H * 1.05);
      vg.addColorStop(0, "rgba(3,4,14,0)");
      vg.addColorStop(1, `rgba(3,4,14,${0.4 * Math.min(1, pressure)})`);
      g.fillStyle = vg;
      g.fillRect(0, 0, W, H);
    }
  }

  // Time-stop / world-root tint — staged on the stop's own age
  // (2026-12-13: the backdrop clock no longer pops in whole and
  // turns at one speed forever): it FORMS over the first fifth of
  // the stop (scaling down into place, tint deepening), its hand
  // races then decelerates to the same frozen sweep as the cast
  // effect, and in the last fifth the whole field THAWS — the
  // clock lifts, shrinks and the tint drains before time resumes.
  if (s.timeStop > 0) {
    const tsMax = Math.max(0.01, s.timeStopMax || s.timeStop);
    const tsAge = 1 - s.timeStop / tsMax; // 0 at the cast → 1 at expiry
    const form = smooth01(Math.min(1, tsAge / 0.2));
    const thaw = tsAge > 0.8 ? (tsAge - 0.8) / 0.2 : 0;
    const tintA = 0.1 * form * (1 - thaw * 0.8);
    g.fillStyle = `rgba(251,191,36,${tintA})`;
    g.fillRect(0, 0, W, H);
    if (fxReady("timeclock")) {
      const bkScale = (0.82 + 0.18 * form) * (1 - thaw * 0.14);
      const bkAlpha = 0.88 * form * (1 - thaw * 0.75);
      fxSprite(g, "timeclock", W / 2, 192 - thaw * 22, 452 * bkScale, 362 * bkScale, bkAlpha, (now / 6000) * (1 - tsAge * 0.75));
      // the hand sweeps on the stop's own elapsed clock, easing to
      // a dead stop mid-dial, then twitches back as the thaw comes
      const elapsed = tsAge * tsMax;
      const sweep = 7.5 * (1 - Math.pow(1 - Math.min(1, elapsed / (tsMax * 0.66)), 2.2)) - thaw * 0.7;
      g.save();
      g.translate(W / 2, 186 - thaw * 22);
      g.rotate(-sweep);
      g.globalAlpha = 0.85 * form * (1 - thaw * 0.6);
      g.strokeStyle = "#fef3c7";
      g.lineWidth = 3.4;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -86 * bkScale);
      g.stroke();
      g.restore();
    }
  }
  // 世界树根须： roots burst out of the ground at EACH bound
  // monster's own feet and wrap it where it stands — empty road
  // stays bare. Clusters grow, writhe and tighten per monster on
  // the engine's rootBindT clock (see drawMonsterRoots).
  for (const m of s.monsters) {
    if (m.dead || m.banishedT > 0 || m.rootBindT <= 0) continue;
    drawMonsterRoots(g, m, now);
  }
}

// ---- Split-layer kits （放逐之门三层拆分 + 古龙吐息滚动龙炎，
// user spec 2026-12-13) ----
// The banish gate and the dragon breath are no longer single frozen
// pictures: each is a stack of SEPARATE sprites the program animates
// independently — a spinning vortex behind a crack-open frame, chain
// segments tiled along a live path behind a flying hook claw, and a
// flame band UV-scrolled inside a fan-shaped clip. The helpers below
// are those layer players; drawHellGate and the dragonfire branch
// compose them.

// BOTTOM LAYER of the gate: the abyss vortex alone (portal-vortex),
// clipped to the doorway ellipse, spinning COUNTERclockwise for the
// gate's whole life with a breathing pulse scale. The spin is the
// motion the old one-piece gate picture could never have.
function drawPortalVortex(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  alpha: number,
  now: number,
) {
  const url = FX_URLS["portal-vortex"];
  if (!url) return;
  const img = spriteImage(url);
  if (!imgReady(img)) return;
  const pulse = 1 + Math.sin(now / 310) * 0.045 + Math.sin(now / 173) * 0.018;
  g.save();
  g.globalAlpha = Math.min(1, Math.max(0, alpha));
  g.beginPath();
  g.ellipse(cx, cy, w * 0.52, h * 0.52, 0, 0, Math.PI * 2);
  g.clip();
  g.translate(cx, cy);
  g.rotate(-now / 1500); // counterclockwise, continuous
  g.scale(pulse, pulse);
  g.drawImage(img, (-w * 1.24) / 2, (-h * 1.24) / 2, w * 1.24, h * 1.24);
  g.restore();
  // the lightless heart: a soft black core stays centred while the
  // arms wheel around it, so the spin reads as suction, not a pinwheel
  const core = g.createRadialGradient(cx, cy, 1, cx, cy, w * 0.3);
  core.addColorStop(0, "rgba(0,0,0,0.85)");
  core.addColorStop(0.7, "rgba(10,0,18,0.35)");
  core.addColorStop(1, "rgba(10,0,18,0)");
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = core;
  g.beginPath();
  g.ellipse(cx, cy, w * 0.3, h * 0.3, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

// Portal particle weather (the flow layer over the gate stack):
// dark-red embers spiral OUT of the doorway while violet arcs crawl
// around its rim and loose sparks get sucked back IN — the spray
// covers every layer edge, so frame / vortex / road never meet at a
// visible seam. Seeded per gate position, phase-driven by `now`.
function drawPortalParticles(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  alpha: number,
  now: number,
  openP: number,
) {
  if (openP <= 0.03 || alpha <= 0.02) return;
  const rx = w * 0.5;
  const ry = h * 0.5;
  // violet arcs crawling around the rim (two rings, opposite senses)
  g.save();
  g.lineCap = "round";
  for (const [rr2, lw, spd, dir] of [
    [1.0, 2.2, 2400, -1],
    [0.82, 1.5, 1700, 1],
  ] as Array<[number, number, number, number]>) {
    for (let a = 0; a < 3; a++) {
      const base = dir * (now / spd) + (a * Math.PI * 2) / 3 + rr2 * 2.1;
      g.strokeStyle = "rgba(192,132,252,0.85)";
      g.lineWidth = lw;
      g.globalAlpha = alpha * openP * (0.35 + 0.3 * Math.sin(now / 210 + a * 2.2));
      g.beginPath();
      g.ellipse(cx, cy, rx * rr2, ry * rr2, 0, base, base + 0.55 + 0.3 * Math.sin(now / 300 + a));
      g.stroke();
    }
  }
  g.restore();
  // embers: half spiral outward off the rim, half stream inward and
  // vanish into the heart — the gate breathes both ways at once
  g.save();
  for (let i = 0; i < 18; i++) {
    const seed = cx * 0.47 + i * 9.31;
    const inward = i % 2 === 0;
    const ph = (now / (850 + fxHash(seed) * 650) + fxHash(seed + 2)) % 1;
    const ang = fxHash(seed + 1) * Math.PI * 2 + (inward ? now / 2600 : -now / 2100);
    const rr3 = inward ? 1.15 - ph * 0.95 : 0.25 + ph * 1.05;
    const px = cx + Math.cos(ang) * rx * rr3;
    const py = cy + Math.sin(ang) * ry * rr3;
    g.globalAlpha = alpha * openP * Math.sin(ph * Math.PI) * 0.9;
    g.fillStyle = i % 3 === 0 ? "#c084fc" : i % 3 === 1 ? "#f87171" : "#fb923c";
    g.beginPath();
    g.arc(px, py, (inward ? 1.5 : 2.1) + fxHash(seed + 3) * 1.6, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// TOP LAYER of the gate: one tileable chain segment (chain-link, a
// 3-link iron run) stamped along the haul curve by arc length, and
// the barbed hook claw (chain-claw) riding the curve's head. The
// caller eases the head point toward the monster (shoot-out), holds
// it on the torso (the claw turns to bite), then the whole run —
// monster included, by the engine — is hauled back to the gate.
function drawTiledChainRun(
  g: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  mx: number,
  my: number,
  hx: number,
  hy: number,
  clawAng: number,
  segH: number,
  alpha: number,
) {
  const SEG_ASPECT = 340 / 86; // chain-link.png native w/h
  const segW = segH * SEG_ASPECT;
  // sample the quadratic and walk it by arc length
  const pts: Array<{ x: number; y: number; ang: number; s: number }> = [];
  let prevX = ox;
  let prevY = oy;
  let total = 0;
  for (let i = 1; i <= 24; i++) {
    const f = i / 24;
    const x = (1 - f) * (1 - f) * ox + 2 * (1 - f) * f * mx + f * f * hx;
    const y = (1 - f) * (1 - f) * oy + 2 * (1 - f) * f * my + f * f * hy;
    total += Math.hypot(x - prevX, y - prevY);
    const dx = 2 * (1 - f) * (mx - ox) + 2 * f * (hx - mx);
    const dy = 2 * (1 - f) * (my - oy) + 2 * f * (hy - my);
    pts.push({ x, y, ang: Math.atan2(dy, dx), s: total });
    prevX = x;
    prevY = y;
  }
  const step = segW * 0.88; // slight overlap so links interlock
  const n = Math.max(1, Math.min(16, Math.floor(total / step)));
  for (let i = 0; i < n; i++) {
    const sMid = (i + 0.5) * step;
    // locate the sample at arc length sMid by interpolation
    let lo = pts[0]!;
    let hi = pts[pts.length - 1]!;
    for (let j = 0; j < pts.length; j++) {
      if (pts[j]!.s >= sMid) {
        hi = pts[j]!;
        lo = j > 0 ? pts[j - 1]! : pts[j]!;
        break;
      }
    }
    const span = hi.s - lo.s || 1;
    const t = Math.min(1, Math.max(0, (sMid - lo.s) / span));
    fxSprite(g, "chain-link", lo.x + (hi.x - lo.x) * t, lo.y + (hi.y - lo.y) * t, segW, segH, alpha, hi.ang);
  }
  // the hook claw at the head: its base (left edge of the art) sits
  // on the chain's last link, talons fanning toward clawAng
  const clawW = segH * 2.35;
  const clawH = clawW * (260 / 340); // chain-claw.png native h/w
  const ccx = hx + Math.cos(clawAng) * clawW * 0.4;
  const ccy = hy + Math.sin(clawAng) * clawW * 0.4;
  fxSprite(g, "chain-claw", ccx, ccy, clawW, clawH, alpha, clawAng);
}

// The dragon's fan flame as a SCROLLING TEXTURE, not a still sheet:
// the seamless flame band (flame-band, wrap-blended so it tiles)
// streams along +X inside a fan clip at high speed, its blurred
// haze twin (flame-haze) streams slower and offset above it as heat
// shimmer, and a third tight pass of the band runs fastest down the
// core. UV scroll = the draw offset advances with `now`; the clip
// gives the band its fan silhouette (narrow at the maw, wide at the
// far edge) and a destination-out gradient melts the far tip.
function drawFlameBand(
  g: CanvasRenderingContext2D,
  mawX: number,
  mawY: number,
  len: number,
  coneH: number,
  alpha: number,
  now: number,
  tilt: number,
): boolean {
  const bandUrl = FX_URLS["flame-band"];
  if (!bandUrl) return false;
  const band = spriteImage(bandUrl);
  if (!imgReady(band)) return false;
  const hazeUrl = FX_URLS["flame-haze"];
  const haze = hazeUrl ? spriteImage(hazeUrl) : null;
  const TILE_ASPECT = 3; // flame-band.png is 900x300
  const tileW = coneH * TILE_ASPECT;
  g.save();
  g.globalAlpha = Math.min(1, Math.max(0, alpha));
  g.translate(mawX, mawY);
  g.rotate(tilt);
  // fan clip: a cone from the maw, flaring with distance
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(len, -coneH * 0.52);
  g.lineTo(len, coneH * 0.52);
  g.closePath();
  g.clip();
  const drawTiles = (img: HTMLImageElement, off: number, hh: number, a: number, comp?: GlobalCompositeOperation) => {
    g.save();
    g.globalAlpha = Math.min(1, Math.max(0, alpha * a));
    if (comp) g.globalCompositeOperation = comp;
    const start = -((off % tileW) + tileW) % tileW;
    for (let x = start - tileW; x < len + tileW; x += tileW) {
      g.drawImage(img, x, -hh / 2, tileW, hh);
    }
    g.restore();
  };
  // heat haze first (behind, slower, offset, taller and dimmer)
  if (haze && imgReady(haze)) drawTiles(haze, now * 0.16 + tileW * 0.37, coneH * 1.3, 0.5);
  // the main flame river (fast)
  drawTiles(band, now * 0.52, coneH * 1.06, 0.96);
  // the white-hot core stream (fastest, tightest, additive)
  drawTiles(band, now * 0.78 + tileW * 0.55, coneH * 0.58, 0.6, "lighter");
  // melt the far tip so the fan ends in licking tongues, not a cut
  const fade = g.createLinearGradient(len * 0.55, 0, len, 0);
  fade.addColorStop(0, "rgba(0,0,0,0)");
  fade.addColorStop(1, "rgba(0,0,0,0.6)");
  g.globalCompositeOperation = "destination-out";
  g.fillStyle = fade;
  g.fillRect(len * 0.5, -coneH * 0.6, len * 0.5, coneH * 1.2);
  g.restore();
  return true;
}

// ---- Hell-chain drawing kit （放逐之门锁链重做， user: 粗重暗铁
// 绯红缠绕） ----
// The old chains were thin grey ellipse outlines (5.2 x 3.1 px,
// 1.7 px stroke) that read as string. A hell chain is HEAVY: each
// link below is a fat dark-iron ring — a soft crimson under-glow,
// a near-black iron body nearly as thick as the link is wide, a
// paler bevel line inside the ring, a hot crimson rim light along
// its lower edge (hell-light from the gate) and a cold specular
// glint on top. Links alternate a quarter turn along the curve,
// like real chain, and are spaced by their own length so the run
// reads link-by-link instead of as a dotted line.
function drawHellLink(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  ang: number,
  size: number,
  hot: number,
  alphaMul: number,
) {
  const rx = size;
  const ry = size * 0.58;
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.globalAlpha = g.globalAlpha * alphaMul;
  // crimson under-glow bleeding around the iron
  g.strokeStyle = `rgba(220,38,38,${0.15 + 0.25 * hot})`;
  g.lineWidth = size * 1.0;
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  g.stroke();
  // the dark-iron body
  g.strokeStyle = "#16121f";
  g.lineWidth = size * 0.62;
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  g.stroke();
  // paler bevel just inside the ring, so the iron has a machined edge
  g.strokeStyle = "rgba(122,110,150,0.5)";
  g.lineWidth = size * 0.2;
  g.beginPath();
  g.ellipse(0, 0, rx * 0.76, ry * 0.7, 0, 0, Math.PI * 2);
  g.stroke();
  // crimson rim light along the lower edge, hottest at the belly
  g.strokeStyle = `rgba(239,68,68,${0.32 + 0.34 * hot})`;
  g.lineWidth = size * 0.36;
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, Math.PI * 0.1, Math.PI * 0.9);
  g.stroke();
  g.strokeStyle = `rgba(254,202,202,${0.45 + 0.45 * hot})`;
  g.lineWidth = size * 0.16;
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, Math.PI * 0.3, Math.PI * 0.7);
  g.stroke();
  // cold specular glint on the top edge (moonlight on iron)
  g.strokeStyle = "rgba(226,232,255,0.45)";
  g.lineWidth = size * 0.14;
  g.beginPath();
  g.ellipse(0, 0, rx, ry, 0, Math.PI * 1.18, Math.PI * 1.66);
  g.stroke();
  g.restore();
}

// One wrap ring of hell chain around a monster's torso: a tilted
// ellipse of chunky links. The far side of the ring (upper arc)
// is drawn smaller and dimmer — it passes BEHIND the body — while
// the near arc crosses the belly at full weight, so the ring
// reads as genuinely wound around the torso, not pasted on it.
function drawHellWrap(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  tilt: number,
  size: number,
  hot: number,
  alphaMul: number,
) {
  const steps = Math.max(12, Math.floor((Math.PI * (rx + ry)) / (size * 1.5)));
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const lx = Math.cos(t) * rx;
    const ly = Math.sin(t) * ry;
    const x = cx + lx * cosT - ly * sinT;
    const y = cy + lx * sinT + ly * cosT;
    const dx = -Math.sin(t) * rx;
    const dy = Math.cos(t) * ry;
    const tang = Math.atan2(dx * sinT + dy * cosT, dx * cosT - dy * sinT);
    const back = Math.sin(t) < 0;
    drawHellLink(g, x, y, tang + (i % 2 === 0 ? 0 : Math.PI / 2), size * (back ? 0.8 : 1), hot, alphaMul * (back ? 0.45 : 1));
  }
}

// The hook claw at a haul chain's end: three barbed talons fanning
// out of the last link and digging INTO the torso (toward `ang`),
// dark iron with a crimson edge — the bite that holds the wrap.
function drawHellClaw(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  ang: number,
  size: number,
  hot: number,
) {
  for (const off of [-0.55, 0, 0.55]) {
    const a = ang + off;
    const len = size * (off === 0 ? 2.4 : 1.85);
    const tipX = x + Math.cos(a) * len;
    const tipY = y + Math.sin(a) * len;
    const midX = x + Math.cos(a - 0.55) * len * 0.6;
    const midY = y + Math.sin(a - 0.55) * len * 0.6;
    g.save();
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(midX, midY, tipX, tipY);
    g.strokeStyle = "#16121f";
    g.lineWidth = size * 0.52;
    g.stroke();
    g.strokeStyle = `rgba(248,113,113,${0.5 + 0.35 * hot})`;
    g.lineWidth = size * 0.18;
    g.stroke();
    // the barb: a small spike jutting back off the talon's tip
    g.beginPath();
    g.moveTo(tipX, tipY);
    g.lineTo(tipX - Math.cos(a - 0.7) * size * 0.85, tipY - Math.sin(a - 0.7) * size * 0.85);
    g.strokeStyle = "#16121f";
    g.lineWidth = size * 0.3;
    g.stroke();
    g.restore();
  }
}

// 放逐之门 (user redesign, 2026-12-12): a HELL GATE — a black gothic
// gate of basalt and iron tears open standing ON THE ROAD beside
// the locked target, hellfire burning in its doorway, and three
// iron chains lash out of its mouth, wrap the monster and haul it
// inside (the engine drags the monster's real position; the chains
// here follow it live). When the banish ends, the gate reopens at
// the same spot and spits the monster back out.
// Anchors: e.x/e.y = the gate's ground point; e.x2 = the target
// monster's uid for a cast, or -1 for the return flare (no chains);
// e.y2 = rank.
function drawHellGate(g: CanvasRenderingContext2D, s: BattleState, e: Effect, k: number, now: number) {
  const isReturn = e.x2 < 0;
  const sc = 1 + 0.1 * ((e.y2 || 1) - 1);
  const gx = e.x;
  const baseY = e.y + 16;
  const gw = 200 * sc;
  const gh = 312 * sc;
  // life: the gate rises out of the road, its doors swing open,
  // the haul happens, the doors slam and the gate sinks away
  const rise = smooth01(Math.min(1, k * 3.2));
  const fade = k > 0.8 ? Math.max(0, 1 - (k - 0.8) / 0.2) : 1;
  const alpha = Math.min(1, k * 6) * fade;
  if (alpha <= 0.01) return;
  const openP = isReturn
    ? smooth01(Math.min(1, k * 3)) * (k > 0.55 ? Math.max(0, 1 - (k - 0.55) / 0.3) : 1)
    : smooth01(Math.min(1, Math.max(0, (k - 0.05) / 0.2))) * (k > 0.58 ? Math.max(0, 1 - (k - 0.58) / 0.22) : 1);
  const by = baseY + (1 - rise) * 30 + (k > 0.8 ? ((k - 0.8) / 0.2) * 16 : 0);
  const topY = by - gh;
  const ft = 27 * sc; // frame thickness
  const dx0 = gx - gw / 2 + ft;
  const dx1 = gx + gw / 2 - ft;
  const springY = topY + 76 * sc; // where the arch starts to curve

  // ---- ground: hell-light pooled on the road and glowing cracks
  // radiating from the gate's foot ----
  fxGlow(g, gx, baseY - 4, 165 * sc, "#ef4444", 0.4 * alpha * (0.45 + 0.55 * openP));
  g.save();
  for (let i = 0; i < 5; i++) {
    const seed = gx * 0.29 + i * 11.1;
    const dir = i % 2 === 0 ? 1 : -1;
    const len = (44 + fxHash(seed) * 52) * sc;
    g.globalAlpha = alpha * (0.4 + 0.4 * Math.abs(Math.sin(now / 260 + i * 2.1)));
    g.strokeStyle = "rgba(249,115,22,0.75)";
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(gx + dir * 8, baseY + 4);
    g.lineTo(gx + dir * len * 0.5, baseY + 8 + fxHash(seed + 1) * 5);
    g.lineTo(gx + dir * len, baseY + 5 + fxHash(seed + 2) * 7);
    g.stroke();
  }
  g.restore();
  // 起势 (k < 0.12): before the gate tears in, hell-light gathers —
  // ember motes stream INTO the gate's foot and a pressure ring
  // spreads across the road as the ground strains to open
  if (k < 0.12 && !isReturn) {
    const gp = k / 0.12;
    fxGather(g, gx, baseY - 10, 130 * sc, "#fca5a5", gp, gx * 0.31, 15, 0.35);
    fxImpactRing(g, gx, baseY + 6, gp, 150 * sc, "rgba(239,68,68,0.65)", 2.2);
    fxGlow(g, gx, baseY - 6, 90 * sc * gp, "#ef4444", 0.5 * gp * alpha);
  }

  // ---- the gate body: the generated obsidian hell-gate artwork
  // (VFX-PROMPTS-FULL #12) carries the stone frame, the demon-face
  // keystone, the burning doorway and the chains coiled at its base;
  // the LIVE haul chains further down stay procedural because they
  // must follow the monster. The fully procedural gate below is the
  // fallback for while the artwork is still loading. ----
  const useSprite = fxReady("portal-rift");
  // ---- the gate body, SPLIT INTO LAYERS (user spec, 2026-12-13):
  // the one-piece gate picture is gone. Bottom: the vortex alone,
  // spinning counterclockwise + pulse-scaling behind everything.
  // Middle: the empty gothic frame alone, cracking open with a
  // horizontal ScaleX (0 -> 1) as the gate tears in and shrinking
  // shut as it leaves. Top: the particle weather (below) and the
  // tiled chain runs (further down). The old one-piece sprite and
  // the fully procedural gate remain only as loading fallbacks. ----
  const layered = fxReady("portal-frame") && fxReady("portal-vortex");
  if (layered) {
    const fh = gh * 1.04;
    const fw = fh * (307 / 620); // portal-frame.png native aspect
    const cyGate = by - fh / 2 + 4;
    const crackIn = smooth01(Math.min(1, Math.max(0, (k - 0.02) / 0.2)));
    const crackOut = k > 0.6 ? Math.max(0, 1 - (k - 0.6) / 0.22) : 1;
    const crackP = isReturn ? openP : crackIn * crackOut;
    // bottom layer: the vortex, revealed as the frame cracks open
    drawPortalVortex(g, gx, cyGate, fw * 0.44, fh * 0.74, alpha * Math.min(1, crackP * 1.6), now);
    // middle layer: the frame itself, ScaleX crack-open
    const frameUrl = FX_URLS["portal-frame"];
    const frameImg = frameUrl ? spriteImage(frameUrl) : null;
    if (frameImg && imgReady(frameImg)) {
      g.save();
      g.globalAlpha = alpha;
      g.translate(gx, cyGate);
      g.scale(0.05 + 0.95 * crackP, 0.92 + 0.08 * rise);
      g.drawImage(frameImg, -fw / 2, -fh / 2, fw, fh);
      g.restore();
    }
    // flow layer: embers + violet arcs sprayed over the seams
    drawPortalParticles(g, gx, cyGate, fw * 1.06, fh * 0.98, alpha, now, Math.max(openP, crackP * 0.85));
    if (openP > 0.05) {
      fxFlames(g, gx, by - 2, 74 * sc, now, 0.7 * alpha * openP, 7);
      fxEmbers(g, gx, by - gh * 0.3, 66 * sc, now, 0.75 * alpha * openP, "#fca5a5", 10);
    }
  } else if (useSprite) {
    const sw = gw * 1.14 * (0.9 + 0.1 * rise);
    const sh = sw * (560 / 360);
    fxSprite(g, "portal-rift", gx, by - sh / 2 + 4, sw, sh, alpha * (0.6 + 0.4 * openP), 0);
    if (openP > 0.05) {
      fxFlames(g, gx, by - 2, 74 * sc, now, 0.7 * alpha * openP, 7);
      fxEmbers(g, gx, by - gh * 0.3, 66 * sc, now, 0.75 * alpha * openP, "#fca5a5", 10);
    }
  }

  // ---- the doorway interior: hellfire, clipped to the arch ----
  if (!layered && !useSprite) {
  const doorPath = () => {
    g.beginPath();
    g.moveTo(dx0, by);
    g.lineTo(dx0, springY);
    g.quadraticCurveTo(dx0, topY + 26 * sc, gx, topY + 6 * sc);
    g.quadraticCurveTo(dx1, topY + 26 * sc, dx1, springY);
    g.lineTo(dx1, by);
    g.closePath();
  };
  g.save();
  g.globalAlpha = alpha;
  doorPath();
  const hell = g.createLinearGradient(0, topY, 0, by);
  hell.addColorStop(0, "#170404");
  hell.addColorStop(0.45, "#450a0a");
  hell.addColorStop(0.78, "#991b1b");
  hell.addColorStop(1, "#f97316");
  g.fillStyle = hell;
  g.fill();
  g.clip();
  // the fire's bright heart at the doorway's base, flaring as the
  // doors swing open
  const heart = g.createRadialGradient(gx, by - 8, 2, gx, by - 8, 120 * sc);
  heart.addColorStop(0, `rgba(254,243,199,${0.85 * openP})`);
  heart.addColorStop(0.4, `rgba(251,146,60,${0.55 * openP})`);
  heart.addColorStop(1, "rgba(251,146,60,0)");
  g.fillStyle = heart;
  g.fillRect(gx - 130 * sc, by - 190 * sc, 260 * sc, 200 * sc);
  g.restore();
  // living flames and embers inside the doorway, under the doors
  if (openP > 0.05) {
    fxFlames(g, gx, by - 2, 74 * sc, now, 0.85 * alpha * openP, 8);
    fxEmbers(g, gx, by - gh * 0.3, 66 * sc, now, 0.75 * alpha * openP, "#fca5a5", 10);
  }

  // ---- the doors: two iron slabs hinged on the pillars, swung by
  // openP (faked perspective: the free edge pulls toward the hinge
  // and darkens as the slab turns away) ----
  const slabW = (gw / 2 - ft) * (1 - openP * 0.86);
  const slabTop = springY + 14 * sc + openP * 8 * sc;
  for (const side of [-1, 1]) {
    const hx = side < 0 ? dx0 : dx1;
    const fx2 = hx + side * slabW;
    const grad = g.createLinearGradient(hx, 0, fx2, 0);
    grad.addColorStop(0, "#17131f");
    grad.addColorStop(1, openP > 0.4 ? "#0b0910" : "#241d31");
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(hx, by);
    g.lineTo(hx, slabTop);
    g.lineTo(fx2, slabTop + 16 * sc);
    g.lineTo(fx2, by);
    g.closePath();
    g.fill();
    // iron bands and studs on the slab
    g.strokeStyle = "rgba(120,113,140,0.5)";
    g.lineWidth = 1.4;
    for (const fy of [0.3, 0.62]) {
      g.beginPath();
      g.moveTo(hx, by - (by - slabTop) * fy);
      g.lineTo(fx2, by - (by - slabTop) * fy + 16 * sc * (1 - fy));
      g.stroke();
    }
    g.fillStyle = "rgba(190,180,210,0.55)";
    for (let i2 = 0; i2 < 3; i2++) {
      g.beginPath();
      g.arc(hx + side * slabW * (0.25 + i2 * 0.25), by - (by - slabTop) * 0.45, 1.8, 0, Math.PI * 2);
      g.fill();
    }
    // hell-light leaking along the free edge while the door hangs open
    if (openP > 0.1) {
      g.strokeStyle = `rgba(251,146,60,${0.75 * openP})`;
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(fx2, slabTop + 16 * sc);
      g.lineTo(fx2, by);
      g.stroke();
    }
    g.restore();
  }

  // ---- the frame: basalt arch and pillars over the doorway ----
  g.save();
  g.globalAlpha = alpha;
  g.beginPath();
  g.moveTo(gx - gw / 2, by);
  g.lineTo(gx - gw / 2, springY - 6 * sc);
  g.quadraticCurveTo(gx - gw / 2, topY - 14 * sc, gx, topY - 20 * sc);
  g.quadraticCurveTo(gx + gw / 2, topY - 14 * sc, gx + gw / 2, springY - 6 * sc);
  g.lineTo(gx + gw / 2, by);
  g.lineTo(dx1, by);
  g.lineTo(dx1, springY);
  g.quadraticCurveTo(dx1, topY + 26 * sc, gx, topY + 6 * sc);
  g.quadraticCurveTo(dx0, topY + 26 * sc, dx0, springY);
  g.lineTo(dx0, by);
  g.closePath();
  const stone = g.createLinearGradient(0, topY - 20 * sc, 0, by);
  stone.addColorStop(0, "#2b2438");
  stone.addColorStop(0.6, "#1b1626");
  stone.addColorStop(1, "#100d18");
  g.fillStyle = stone;
  g.fill();
  // spikes along the arch's crown
  g.fillStyle = "#0d0a14";
  for (let i = 0; i < 7; i++) {
    const f = i / 6;
    const sx = gx + (f - 0.5) * gw * 0.92;
    const sy = topY - 16 * sc + Math.abs(f - 0.5) * 52 * sc;
    const sh = (15 - Math.abs(f - 0.5) * 12) * sc;
    g.beginPath();
    g.moveTo(sx - 6 * sc, sy + 6 * sc);
    g.lineTo(sx, sy - sh);
    g.lineTo(sx + 6 * sc, sy + 6 * sc);
    g.closePath();
    g.fill();
  }
  // lava cracks in the stonework
  g.strokeStyle = "rgba(239,68,68,0.65)";
  g.lineWidth = 1.5;
  for (const side of [-1, 1]) {
    const px = gx + side * (gw / 2 - ft / 2);
    g.beginPath();
    g.moveTo(px, by - gh * 0.24);
    g.lineTo(px + side * 4, by - gh * 0.4);
    g.lineTo(px - side * 3, by - gh * 0.55);
    g.stroke();
  }
  // the keystone: a horned demon face with burning eyes
  const kx = gx;
  const ky = topY + 40 * sc;
  g.fillStyle = "#0d0a14";
  g.beginPath();
  g.arc(kx, ky, 16 * sc, 0, Math.PI * 2);
  g.fill();
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(kx + side * 10 * sc, ky - 10 * sc);
    g.quadraticCurveTo(kx + side * 24 * sc, ky - 22 * sc, kx + side * 26 * sc, ky - 6 * sc);
    g.quadraticCurveTo(kx + side * 16 * sc, ky - 8 * sc, kx + side * 11 * sc, ky - 2 * sc);
    g.closePath();
    g.fill();
  }
  const eyeGlow = 0.6 + 0.4 * Math.sin(now / 170);
  g.fillStyle = `rgba(248,113,113,${eyeGlow})`;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.ellipse(kx + side * 6.5 * sc, ky - 1 * sc, 2.6 * sc, 1.6 * sc, side * 0.35, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "rgba(248,113,113,0.8)";
  g.beginPath();
  g.moveTo(kx - 4 * sc, ky + 8 * sc);
  g.lineTo(kx + 4 * sc, ky + 8 * sc);
  g.lineTo(kx, ky + 12 * sc);
  g.closePath();
  g.fill();
  g.restore();
  }

  // ---- the chains: three HEAVY hell chains out of the gate
  // mouth — fat dark-iron links rimmed in crimson, flying to the
  // monster, closing into TWO full wrap rings around its torso
  // and biting in with hook claws, then hauling it into the gate
  // over the engine's 0.9 s pull. They exist only while the cast
  // plays out: once the monster is swallowed (banishedT > 0) and
  // on the return flare (the branch below) NO chains are drawn. ----
  if (!isReturn) {
    const target = s.monsters.find((m) => m.uid === e.x2);
    if (target && !target.dead && target.banishedT <= 0) {
      const mouthY = by - gh * 0.5;
      const tx = target.x;
      const torsoY = target.y - target.r * 0.5;
      const dist = Math.hypot(tx - gx, torsoY - mouthY);
      if (dist > 20) {
        const reach = smooth01(Math.min(1, k / 0.15));
        const dragging = target.banishPullT > 0;
        // crimson heat: banked while the chains fly, flaring and
        // pulsing once they strain against the monster's weight
        const hot = dragging ? 0.7 + 0.3 * Math.sin(now / 120) : 0.3;
        const linkSize = Math.max(6.5, Math.min(10.5, target.r * 0.3)) * sc;
        const gateSide = gx >= tx ? 1 : -1;
        const origins: Array<[number, number]> = [
          [gx - gw * 0.15, mouthY + 14 * sc],
          [gx, mouthY - 10 * sc],
          [gx + gw * 0.15, mouthY + 14 * sc],
        ];
        // two wrap rings around the torso (upper and lower), and
        // the three haul anchors on their gate-facing rim
        const ringA = { cy: torsoY - target.r * 0.3, rx: target.r * 0.8, ry: target.r * 0.35, tilt: 0.14 * gateSide };
        const ringB = { cy: torsoY + target.r * 0.3, rx: target.r * 0.86, ry: target.r * 0.37, tilt: -0.1 * gateSide };
        const anchors: Array<[number, number]> = [
          [tx + gateSide * ringA.rx * 0.94, ringA.cy - ringA.ry * 0.2],
          [tx + gateSide * ringB.rx * 0.52, ringB.cy - ringB.ry * 1.02],
          [tx + gateSide * ringB.rx * 0.94, ringB.cy + ringB.ry * 0.2],
        ];
        g.save();
        g.globalAlpha = alpha;
        // the wrap rings wind shut around the torso as the chains
        // land, then keep squeezing in a slow strain pulse
        const wrapIn = smooth01(Math.min(1, Math.max(0, (reach - 0.45) / 0.55)));
        if (wrapIn > 0.02) {
          const squeeze = 1 - 0.04 * (0.5 + 0.5 * Math.sin(now / 170));
          drawHellWrap(g, tx, ringA.cy, ringA.rx * squeeze, ringA.ry, ringA.tilt, linkSize * 0.95, hot, wrapIn);
          drawHellWrap(g, tx, ringB.cy, ringB.rx * squeeze, ringB.ry, ringB.tilt, linkSize * 0.95, hot, wrapIn);
        }
        for (let c = 0; c < 3; c++) {
          const [ox = 0, oy = 0] = origins[c] ?? [];
          const [ax = 0, ay = 0] = anchors[c] ?? [];
          const ex = ox + (ax - ox) * reach;
          const ey = oy + (ay - oy) * reach;
          // slack chains sag; chains under haul strain taut and
          // tremble against the monster's weight
          const mx = (ox + ex) / 2;
          const my = (oy + ey) / 2 + (dragging ? Math.sin(now / 130 + c * 2.1) * 2.2 : 15 * (1 - reach) + 5);
          // mass underlay: a crimson under-glow and a thick dark
          // core under the links, so the run has weight even
          // between links
          g.lineCap = "round";
          g.beginPath();
          g.moveTo(ox, oy);
          g.quadraticCurveTo(mx, my, ex, ey);
          g.strokeStyle = `rgba(185,28,28,${dragging ? 0.13 : 0.07})`;
          g.lineWidth = linkSize * 1.9;
          g.stroke();
          g.beginPath();
          g.moveTo(ox, oy);
          g.quadraticCurveTo(mx, my, ex, ey);
          g.strokeStyle = "rgba(10,8,16,0.55)";
          g.lineWidth = linkSize * 1.2;
          g.stroke();
          if (fxReady("chain-link") && fxReady("chain-claw")) {
            // SPLIT TOP LAYER (user spec): the tileable chain
            // segment stamps along the curve by arc length and the
            // barbed hook claw rides its head — flying along the
            // tangent while the chain shoots out (the head point
            // itself is the time-interpolated `reach` easing
            // above), then turning to bite into the torso once it
            // lands. The haul back needs no new math here: the
            // engine drags the monster, the anchors follow it, and
            // the tiled run re-lays itself along the shrinking
            // curve every frame.
            const headTang = Math.atan2(ey - my, ex - mx);
            const clawAng = reach > 0.9 ? Math.atan2(torsoY - ay, tx - ax) : headTang;
            drawTiledChainRun(g, ox, oy, mx, my, ex, ey, clawAng, linkSize * 2.4, alpha);
          } else {
            const links = Math.max(3, Math.floor(Math.hypot(ex - ox, ey - oy) / (linkSize * 1.45)));
            for (let i = 0; i <= links; i++) {
              const f = i / links;
              const qx = (1 - f) * (1 - f) * ox + 2 * (1 - f) * f * mx + f * f * ex;
              const qy = (1 - f) * (1 - f) * oy + 2 * (1 - f) * f * my + f * f * ey;
              const tang = Math.atan2(2 * (1 - f) * (my - oy) + 2 * f * (ey - my), 2 * (1 - f) * (mx - ox) + 2 * f * (ex - mx));
              drawHellLink(g, qx, qy, tang + (i % 2 === 0 ? 0 : Math.PI / 2), linkSize, hot, 1);
            }
            // the hook claw bites into the torso once the chain lands
            if (reach > 0.9) {
              const bite = Math.atan2(torsoY - ay, tx - ax);
              drawHellClaw(g, ex, ey, bite, linkSize, hot);
            }
          }
        }
        // hell-heat pooled where the wraps bite the torso
        if (reach >= 1) fxGlow(g, tx, torsoY, target.r * 1.6, "#ef4444", (0.4 + 0.15 * Math.sin(now / 150)) * alpha);
        g.restore();
      }
    }
  } else if (k < 0.45) {
    // the return: a burst of hell-light and embers as the gate
    // spits the monster back onto the road
    const bk = k / 0.45;
    fxGlow(g, gx, by - gh * 0.4, 190 * sc, "#f97316", 0.55 * (1 - bk) * alpha);
    g.save();
    g.globalAlpha = (1 - bk) * 0.8 * alpha;
    g.strokeStyle = "#fdba74";
    g.lineWidth = 2.4;
    g.beginPath();
    g.ellipse(gx, baseY + 6, (20 + bk * 120) * sc, (20 + bk * 120) * sc * 0.3, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    fxEmbers(g, gx, by - 30, 90 * sc, now, 0.8 * (1 - bk) * alpha, "#fdba74", 12);
  }
}

// 世界树根须 at ONE monster: thick brown roots burst out of the
// ground at the monster's own feet, coil up its body and bind it
// fast. The cluster grows in on the engine's rootBindT clock,
// keeps writhing and tightening while held, and retracts when the
// hold ends. The selected roots artwork forms the root mass at
// the base (reaching up from the road for fliers); the wrapping
// strands are drawn around the body either way.
function drawMonsterRoots(g: CanvasRenderingContext2D, m: Monster, now: number) {
  const grow = smooth01(Math.min(1, m.rootBindT / 0.45));
  if (grow <= 0.01) return;
  const squeeze = 1 - 0.04 * (0.5 + 0.5 * Math.sin(now / 230 + m.uid * 1.3));
  const groundY = m.fly ? ROAD_Y + 16 : m.y + m.r * 0.85;
  // 破土 beat: while the cluster is still bursting in (grow < 0.5),
  // dirt shards fly off the break point and a dust ring spreads —
  // the roots punch OUT of the road, they do not fade in. (On the
  // retract pass the same range reads as the soil crumbling back.)
  if (grow > 0.03 && grow < 0.5) {
    const bp = grow / 0.5;
    fxShards(g, m.x, groundY + 4, bp, m.uid * 3.7, "#a16207", 8, m.r * 2.2, 0.8, 2.6);
    fxShards(g, m.x, groundY + 4, bp, m.uid * 3.7 + 13, "#65a30d", 5, m.r * 1.6, 0.85, 2);
    fxImpactRing(g, m.x, groundY + 6, bp, m.r * 2.6, "rgba(190,160,110,0.6)", 2);
  }
  const baseW = m.r * 5.6 * (0.3 + 0.7 * grow) * squeeze;
  if (fxReady("roots")) {
    const spriteH = Math.max(baseW * 0.72, (groundY - (m.y - m.r * 0.3)) * (0.3 + 0.7 * grow));
    fxSpriteB(g, "roots", m.x, groundY + 8, baseW, spriteH, 0.95 * grow, Math.sin(now / 1500 + m.uid) * 0.01);
  }
  g.save();
  g.globalAlpha = Math.min(1, grow * 1.7);
  // torn dirt clods where the roots break the surface
  g.fillStyle = "rgba(59,40,20,0.9)";
  for (let d = 0; d < 4; d++) {
    const dx = m.x + (fxHash(m.uid * 3.1 + d * 7.7) - 0.5) * m.r * 2.1;
    g.beginPath();
    g.arc(dx, groundY + 5 - (d % 2) * 3, 2.8 - (d % 3) * 0.6, 0, Math.PI * 2);
    g.fill();
  }
  // three strands coiling from the base up around the body; each is
  // drawn along its quadratic up to the growth fraction, so the
  // tips visibly climb as the binding takes hold
  for (let i = 0; i < 3; i++) {
    const side = i === 1 ? 1 : -1;
    const bx = m.x + side * m.r * (0.9 - i * 0.2);
    const tipX = m.x - side * m.r * (0.42 - i * 0.07);
    const tipY = m.y - m.r * (0.05 + i * 0.16);
    const cpx = m.x + side * m.r * 1.3;
    const cpy = (groundY + tipY) / 2 + Math.sin(now / 640 + m.uid + i * 2.1) * 2.5;
    for (const [style, wdt] of [
      ["rgba(43,28,14,0.95)", m.r * 0.34],
      ["rgba(146,104,52,0.85)", m.r * 0.15],
    ] as Array<[string, number]>) {
      g.strokeStyle = style;
      g.lineWidth = Math.max(1.2, wdt);
      g.beginPath();
      const segs = 8;
      for (let sIdx = 0; sIdx <= segs; sIdx++) {
        const f = (sIdx / segs) * grow;
        const px = (1 - f) * (1 - f) * bx + 2 * (1 - f) * f * cpx + f * f * tipX;
        const py = (1 - f) * (1 - f) * (groundY + 3) + 2 * (1 - f) * f * cpy + f * f * tipY;
        if (sIdx === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();
    }
    // a leaf sprouting at each strand's tip once it has climbed
    if (grow > 0.75) {
      g.save();
      g.translate(tipX, tipY - 3);
      g.rotate(Math.sin(now / 500 + m.uid + i) * 0.2 - 0.4 * side);
      g.fillStyle = "rgba(120,150,70,0.8)";
      g.beginPath();
      g.ellipse(0, 0, 5.4, 2.3, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }
  // life-light pulsing up the first strand
  const ph = ((now / 620 + m.uid * 0.37) % 1) * grow;
  const lx = (1 - ph) * (1 - ph) * (m.x - m.r * 0.9) + 2 * (1 - ph) * ph * (m.x - m.r * 1.3) + ph * ph * (m.x + m.r * 0.42);
  const ly = (1 - ph) * (1 - ph) * (groundY + 3) + 2 * (1 - ph) * ph * ((groundY + m.y) / 2) + ph * ph * (m.y - m.r * 0.05);
  g.fillStyle = "rgba(187,247,208,0.9)";
  g.beginPath();
  g.arc(lx, ly, 2.2, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

// ---------- 恶魔齿轮 (skill 2): demon head + chained ice gears ----------
// Drawn from live engine state. The demon head is a PERSISTENT entity
// (engine s.demons): once a cast materialises it above the drop point
// it hangs there for the rest of the battle. Gears are spat out, rest
// on the ground and are reeled back into its mouth — and while the
// card sits in its CD the head simply keeps hovering in place, mouth
// shut, spitting nothing. When the CD instance fires again, the same
// head spits the next round of gears.
function drawDemonGears(g: CanvasRenderingContext2D, s: BattleState, now: number) {
  if (!s.gears.length && !s.demons.length) return;
  const gearsByDemon = new Map<number, DemonGear[]>();
  for (const gear of s.gears) {
    const arr = gearsByDemon.get(gear.group) ?? [];
    arr.push(gear);
    gearsByDemon.set(gear.group, arr);
  }
  const drawn = new Set<number>();
  for (const demon of s.demons) {
    drawn.add(demon.uid);
    const gears = gearsByDemon.get(demon.uid) ?? [];
    for (const gear of gears) drawOneGear(g, gear, demon.x, demon.mouthY, now);
    // is any gear mid-spit right now? the head reacts to it below
    const spitting = gears.some((gr) => gr.phase === "drop");
    // materialise-in: violet mist SPIRALS INTO the head's shape
    // over its first half second (a gather, not a fade); after that
    // it NEVER fades again — CD only idles it in place
    const age = s.elapsed - demon.born;
    const appear = age >= 0.5 ? 1 : Math.max(0, age / 0.5);
    if (age < 0.5) {
      fxGather(g, demon.x, demon.mouthY - 40, 120, "#c4b5fd", age / 0.5, demon.x * 0.47, 18, 0.85);
      fxImpactRing(g, demon.x, demon.mouthY + 30, age / 0.5, 130, "rgba(167,139,250,0.55)", 2);
    }
    drawDemonHead(g, demon.x, demon.mouthY, now, appear, spitting, gears.length === 0);
  }
  // gears whose demon record is gone (defensive; the engine keeps
  // the two in step) still render, anchored on their own group data
  for (const [group, gears] of gearsByDemon) {
    if (drawn.has(group)) continue;
    const first = gears[0];
    if (!first) continue;
    const spitting = gears.some((gr) => gr.phase === "drop");
    for (const gear of gears) drawOneGear(g, gear, first.groupX, first.mouthY, now);
    drawDemonHead(g, first.groupX, first.mouthY, now, 1, spitting, false);
  }
}

function drawDemonHead(g: CanvasRenderingContext2D, hx: number, mouthY: number, now: number, alpha: number, spitting = false, idle = false) {
  if (alpha <= 0.01) return;
  // Idle = the card is in CD: the head hangs in place, a touch
  // smaller and dimmer, mouth-glow banked — present, just resting.
  const headAlpha = alpha * (idle ? 0.92 : 1);
  const cy = mouthY - 48 + Math.sin(now / 700) * 2; // the head hovers, breathing slightly
  g.save();
  g.globalAlpha = headAlpha;
  // violet aura
  const aura = g.createRadialGradient(hx, cy, 6, hx, cy, 150);
  aura.addColorStop(0, "rgba(124,58,237,0.34)");
  aura.addColorStop(0.6, "rgba(76,29,149,0.16)");
  aura.addColorStop(1, "rgba(76,29,149,0)");
  g.fillStyle = aura;
  g.beginPath();
  g.arc(hx, cy, 150, 0, Math.PI * 2);
  g.fill();
  // the selected demon-head artwork itself (spectral icy-blue head,
  // frost glow in its open maw); its mouth lands on mouthY where the
  // gear chains pour out. Procedural head below is the loading fallback.
  // While a gear is being spat the head rears and swells, jaw working:
  // the artwork stretches a breath taller and the maw's ice glow
  // flares with each spit.
  const rear = spitting ? 1 + 0.05 * Math.abs(Math.sin(now / 120)) : 1;
  const restScale = idle ? 0.94 : 1;
  if (fxSprite(g, "demon-head", hx, mouthY - 38 + Math.sin(now / 700) * 2, 206 * rear * restScale, 167 * rear * restScale, headAlpha)) {
    if (spitting) {
      const mawPulse = 0.55 + 0.4 * Math.abs(Math.sin(now / 120));
      fxGlow(g, hx, mouthY - 2, 50, "#38bdf8", mawPulse * alpha);
    }
    g.restore();
    return;
  }
  // horns: two great curved horns sweeping up-out
  for (const side of [-1, 1]) {
    g.fillStyle = "#22103f";
    g.beginPath();
    g.moveTo(hx + side * 24, cy - 34);
    g.quadraticCurveTo(hx + side * 52, cy - 52, hx + side * 62, cy - 84);
    g.quadraticCurveTo(hx + side * 44, cy - 58, hx + side * 40, cy - 22);
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(196,181,253,0.45)";
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(hx + side * 30, cy - 38);
    g.quadraticCurveTo(hx + side * 50, cy - 54, hx + side * 58, cy - 76);
    g.stroke();
  }
  // pointed ears
  for (const side of [-1, 1]) {
    g.fillStyle = "#2a1650";
    g.beginPath();
    g.moveTo(hx + side * 42, cy - 8);
    g.lineTo(hx + side * 66, cy + 4);
    g.lineTo(hx + side * 42, cy + 16);
    g.closePath();
    g.fill();
  }
  // head body: purple-black, jagged hair spikes along the top
  const headGrad = g.createLinearGradient(hx, cy - 52, hx, cy + 52);
  headGrad.addColorStop(0, "#4c1d95");
  headGrad.addColorStop(0.55, "#2a1650");
  headGrad.addColorStop(1, "#120826");
  g.fillStyle = headGrad;
  g.beginPath();
  g.ellipse(hx, cy, 46, 52, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#3b1470";
  for (let i = 0; i < 5; i++) {
    const sx = hx - 30 + i * 15;
    g.beginPath();
    g.moveTo(sx - 6, cy - 44 + Math.abs(i - 2) * 3);
    g.lineTo(sx, cy - 62 - (i % 2) * 5);
    g.lineTo(sx + 6, cy - 44 + Math.abs(i - 2) * 3);
    g.closePath();
    g.fill();
  }
  // face glow
  const face = g.createRadialGradient(hx, cy + 2, 4, hx, cy + 2, 44);
  face.addColorStop(0, "rgba(167,139,250,0.30)");
  face.addColorStop(1, "rgba(167,139,250,0)");
  g.fillStyle = face;
  g.beginPath();
  g.ellipse(hx, cy + 2, 40, 44, 0, 0, Math.PI * 2);
  g.fill();
  // glowing violet eyes under angry brows
  for (const side of [-1, 1]) {
    const ex = hx + side * 17;
    const ey = cy - 4;
    const eg = g.createRadialGradient(ex, ey, 0.5, ex, ey, 10);
    eg.addColorStop(0, "rgba(255,255,255,0.95)");
    eg.addColorStop(0.4, "rgba(216,180,254,0.85)");
    eg.addColorStop(1, "rgba(124,58,237,0)");
    g.fillStyle = eg;
    g.beginPath();
    g.arc(ex, ey, 10, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#2e1065";
    g.beginPath();
    g.arc(ex, ey, 2.4, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#0d0518";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(ex - side * 11, ey - 11);
    g.lineTo(ex + side * 9, ey - 6);
    g.stroke();
  }
  // open mouth at the head's base: dark maw, fangs, and the ice-blue
  // glow the chains pour out of
  const my = mouthY - 2;
  g.fillStyle = "#08020f";
  g.beginPath();
  g.ellipse(hx, my, 19, 11, 0, 0, Math.PI * 2);
  g.fill();
  const maw = g.createRadialGradient(hx, my, 1, hx, my, 17);
  maw.addColorStop(0, `rgba(186,230,253,${idle ? 0.3 : 0.95})`);
  maw.addColorStop(0.55, `rgba(56,189,248,${idle ? 0.18 : 0.55})`);
  maw.addColorStop(1, "rgba(56,189,248,0)");
  g.fillStyle = maw;
  g.beginPath();
  g.ellipse(hx, my, 16, 8.5, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#f5f3ff";
  for (let i = 0; i < 4; i++) {
    const fx = hx - 13.5 + i * 9;
    g.beginPath();
    g.moveTo(fx, my - 8);
    g.lineTo(fx + 3.4, my - 8);
    g.lineTo(fx + 1.7, my - 1.5);
    g.closePath();
    g.fill();
  }
  for (let i = 0; i < 3; i++) {
    const fx = hx - 9 + i * 9;
    g.beginPath();
    g.moveTo(fx, my + 8.5);
    g.lineTo(fx + 3, my + 8.5);
    g.lineTo(fx + 1.5, my + 3.5);
    g.closePath();
    g.fill();
  }
  g.restore();
}

function drawOneGear(g: CanvasRenderingContext2D, gear: DemonGear, headX: number, mouthY: number, now: number) {
  const R = gear.contactR * 0.57;
  const gx = gear.x;
  const gy = gear.y;
  // --- the glowing ice chain from the demon's mouth to the gear ---
  const tx = gx;
  const ty = gy - R * 0.72;
  const dist = Math.hypot(tx - headX, ty - mouthY);
  if (dist > 12) {
    const ang = Math.atan2(ty - mouthY, tx - headX);
    const links = Math.max(2, Math.floor(dist / 9));
    // while the gear falls or is reeled back, the links themselves
    // TRAVEL along the chain (flowing phase); at rest they settle
    const flow = gear.phase === "stay" ? 0 : (now / 110) % 1;
    for (const [style, wdt] of [
      ["rgba(125,211,252,0.35)", 3.6],
      ["#bae6fd", 1.9],
    ] as Array<[string, number]>) {
      g.strokeStyle = style;
      g.lineWidth = wdt;
      for (let i = 0; i <= links; i++) {
        const f = Math.min(1, (i + flow) / links);
        g.save();
        g.translate(headX + (tx - headX) * f, mouthY + (ty - mouthY) * f);
        g.rotate(ang + (i % 2 === 0 ? 0 : Math.PI / 2));
        g.beginPath();
        g.ellipse(0, 0, 4.8, 2.8, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
    }
  }
  // --- landing impact (first 0.3 s of the stay phase): the gear
  // SLAMS in — frost shards burst on gravity arcs, a cold ring races
  // across the ground and a flash of rime spikes out of the crater.
  // The frost field below then grows out of this impact, it does
  // not simply fade in (reworked 2026-12-13).
  if (gear.phase === "stay" && gear.t < 0.3) {
    const ip = gear.t / 0.3;
    fxShards(g, gx, gear.groundY + 8, ip, gear.restX * 0.53, "#e0f2fe", 13, gear.contactR * 1.15, 0.7, 3.2);
    fxShards(g, gx, gear.groundY + 8, ip, gear.restX * 0.53 + 27, "#7dd3fc", 8, gear.contactR * 0.8, 0.8, 2.3);
    fxImpactRing(g, gx, gear.groundY + 12, ip, gear.contactR * 1.5, "rgba(186,230,253,0.9)", 2.8);
    fxGlow(g, gx, gear.groundY, gear.contactR * 1.3, "#7dd3fc", 0.55 * (1 - ip));
  }
  // --- frost field while the gear rests on the ground ---
  if (gear.phase === "stay") {
    const mist = g.createRadialGradient(gx, gear.groundY + 12, 2, gx, gear.groundY + 12, gear.contactR * 1.05);
    mist.addColorStop(0, "rgba(224,242,254,0.4)");
    mist.addColorStop(1, "rgba(224,242,254,0)");
    g.fillStyle = mist;
    g.beginPath();
    g.ellipse(gx, gear.groundY + 12, gear.contactR * 1.05, gear.contactR * 0.34, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(186,230,253,0.75)";
    g.lineWidth = 1.8;
    g.beginPath();
    g.ellipse(gx, gear.groundY + 12, gear.contactR * 0.85, gear.contactR * 0.27, 0, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "rgba(165,243,252,0.9)";
    for (let i = 0; i < 4; i++) {
      const fx = gx - gear.contactR * 0.7 + (i * gear.contactR * 1.4) / 3;
      const hgt = 9 + (i % 3) * 5;
      g.beginPath();
      g.moveTo(fx - 3.6, gear.groundY + 14);
      g.lineTo(fx, gear.groundY + 14 - hgt);
      g.lineTo(fx + 3.6, gear.groundY + 14);
      g.closePath();
      g.fill();
    }
    // frost motes shedding off the resting gear, drifting down and
    // outward through its cold field
    g.fillStyle = "#e0f2fe";
    for (let i = 0; i < 8; i++) {
      const seed = gear.x * 0.47 + i * 8.9;
      const ph = (now / (1300 + fxHash(seed) * 800) + fxHash(seed + 2)) % 1;
      const mx = gx + (fxHash(seed + 1) - 0.5) * gear.contactR * 1.5 + Math.sin(now / 400 + i * 2.3) * 4;
      const my = gy - R * 0.4 + ph * (gear.groundY - gy + R * 0.4 + 8);
      g.globalAlpha = 0.65 * Math.sin(ph * Math.PI);
      g.beginPath();
      g.arc(mx, my, 1.2 + fxHash(seed + 3) * 1.3, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  // --- motion streaks while falling / rising ---
  if (gear.phase !== "stay") {
    g.strokeStyle = "rgba(186,230,253,0.55)";
    g.lineWidth = 1.6;
    const dir = gear.phase === "drop" ? -1 : 1;
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(gx + i * R * 0.55, gy + dir * (R + 4));
      g.lineTo(gx + i * R * 0.55, gy + dir * (R + 22));
      g.stroke();
    }
  }
  // --- the gear itself ---
  const glow = g.createRadialGradient(gx, gy, 1, gx, gy, R * 1.9);
  glow.addColorStop(0, "rgba(186,230,253,0.5)");
  glow.addColorStop(1, "rgba(125,211,252,0)");
  g.fillStyle = glow;
  g.beginPath();
  g.arc(gx, gy, R * 1.9, 0, Math.PI * 2);
  g.fill();
  const spinSpeed = gear.phase === "stay" ? 2600 : gear.phase === "rise" ? -320 : 340;
  const ang = gear.spin + now / spinSpeed;
  g.save();
  g.translate(gx, gy);
  g.rotate(ang);
  // the selected ice-chain gear artwork, spinning as one piece; the
  // procedural gear below only shows while the sprite is loading
  const gearSpriteDrawn = fxSprite(g, "demon-gear", 0, 0, R * 2.55, R * 2.55, 0.98);
  if (!gearSpriteDrawn) {
  // teeth
  for (let i = 0; i < 8; i++) {
    g.save();
    g.rotate((i * Math.PI) / 4);
    const tooth = g.createLinearGradient(0, -R - 7, 0, -R + 4);
    tooth.addColorStop(0, "#e0f2fe");
    tooth.addColorStop(1, "#0284c7");
    g.fillStyle = tooth;
    g.beginPath();
    g.roundRect(-4.6, -R - 6.5, 9.2, 12, 2);
    g.fill();
    g.restore();
  }
  // rim + hub
  const rim = g.createRadialGradient(-R * 0.3, -R * 0.3, 1, 0, 0, R);
  rim.addColorStop(0, "#f0f9ff");
  rim.addColorStop(0.55, "#7dd3fc");
  rim.addColorStop(1, "#0369a1");
  g.fillStyle = rim;
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "rgba(240,249,255,0.9)";
  g.lineWidth = 1.4;
  g.stroke();
  g.strokeStyle = "#075985";
  g.lineWidth = 3.6;
  g.beginPath();
  g.arc(0, 0, R * 0.64, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "#0c4a6e";
  g.beginPath();
  g.arc(0, 0, R * 0.3, 0, Math.PI * 2);
  g.fill();
  // snowflake core
  g.strokeStyle = "#e0f2fe";
  g.lineWidth = 1.8;
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3;
    g.beginPath();
    g.moveTo(-Math.cos(a) * R * 0.21, -Math.sin(a) * R * 0.21);
    g.lineTo(Math.cos(a) * R * 0.21, Math.sin(a) * R * 0.21);
    g.stroke();
  }
  }
  g.restore();
  // icicles hanging off the resting gear
  if (gear.phase === "stay") {
    g.fillStyle = "rgba(224,242,254,0.95)";
    for (let i = -1; i <= 1; i++) {
      const ix = gx + i * R * 0.55;
      g.beginPath();
      g.moveTo(ix - 2.6, gy + R * 0.82);
      g.lineTo(ix + 2.6, gy + R * 0.82);
      g.lineTo(ix, gy + R * 0.82 + 9 + (i === 0 ? 3 : 0));
      g.closePath();
      g.fill();
    }
  }
}

// Small crescent moon, drawn as a disc with an offset disc cut out
// (even-odd fill), rotated to taste.
function drawCrescent(g: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.arc(r * 0.5, -r * 0.25, r * 0.8, 0, Math.PI * 2);
  g.fill("evenodd");
  g.restore();
}

// 陨星坠落's burn zone is LAVA, not fire (user rule, 2026-12-12):
// after the meteor lands, the ground shows ONLY a molten pool — a
// dark cracked crust around a glowing magma core that breathes,
// bright cracks crawling over the crust, and bubbles swelling and
// popping on the surface. Everything stays FLAT on the road: no
// flame tongues, no ember fountain, no wall of fire. (The zone's
// damage is the engine's business and is unchanged.)
function drawLavaPool(g: CanvasRenderingContext2D, x: number, y: number, r: number, now: number, alpha: number) {
  if (alpha <= 0.01) return;
  const cy = y + 16;
  const pulse = 1 + Math.sin(now / 300) * 0.03 + Math.sin(now / 97) * 0.012;
  // heat light pooled on the road around the crust
  fxGlow(g, x, cy - 2, r * 1.35, "#ea580c", 0.3 * alpha * pulse);
  g.save();
  g.globalAlpha = alpha;
  // the pool body: the handbook's meteor-lava artwork as a whole-frame
  // overlay (handbook section 4.1), lying flat on the road; the
  // procedural crust + core below are the loading fallback, and the
  // cracks / bubbles further down animate on top of either.
  const lavaDrawn = fxSprite(g, "lava-pool", x, cy, r * 2.15 * pulse, r * 0.8 * pulse, alpha, 0, "lighter");
  if (!lavaDrawn) {
    // the scorched crust: two rough dark ellipses, slightly offset,
    // so the rim reads as broken rock rather than a clean disc
    g.fillStyle = "#180a06";
    g.beginPath();
    g.ellipse(x, cy, r * 1.04, r * 0.37, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#241009";
    g.beginPath();
    g.ellipse(x - r * 0.08, cy - 1, r * 0.94, r * 0.33, 0.06, 0, Math.PI * 2);
    g.fill();
    // the magma core: white-hot heart cooling out to deep red at
    // the crust line, breathing on a slow cycle
    g.save();
    g.translate(x, cy);
    g.scale(1, 0.36);
    const core = g.createRadialGradient(0, 0, 1, 0, 0, r * 0.82 * pulse);
    core.addColorStop(0, "#fef3c7");
    core.addColorStop(0.3, "#fbbf24");
    core.addColorStop(0.62, "#f97316");
    core.addColorStop(0.88, "#dc2626");
    core.addColorStop(1, "rgba(153,27,27,0)");
    g.fillStyle = core;
    g.beginPath();
    g.arc(0, 0, r * 0.82 * pulse, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  // glowing cracks crawling across the crust: jagged two-segment
  // lines radiating from the core, flickering on their own phases
  for (let i = 0; i < 7; i++) {
    const seed = x * 0.31 + i * 9.7;
    const a = (i / 7) * Math.PI * 2 + fxHash(seed) * 0.7;
    const flick = 0.55 + 0.45 * Math.abs(Math.sin(now / 210 + i * 1.9));
    const x1 = x + Math.cos(a) * r * 0.3;
    const y1 = cy + Math.sin(a) * r * 0.11;
    const xm = x + Math.cos(a + 0.35) * r * (0.55 + fxHash(seed + 1) * 0.18);
    const ym = cy + Math.sin(a + 0.35) * r * (0.2 + fxHash(seed + 1) * 0.07);
    const x2 = x + Math.cos(a) * r * (0.86 + fxHash(seed + 2) * 0.16);
    const y2 = cy + Math.sin(a) * r * (0.31 + fxHash(seed + 2) * 0.05);
    g.strokeStyle = `rgba(249,115,22,${0.75 * flick})`;
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(xm, ym);
    g.lineTo(x2, y2);
    g.stroke();
    g.strokeStyle = `rgba(255,228,181,${0.85 * flick})`;
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(xm, ym);
    g.lineTo(x2, y2);
    g.stroke();
  }
  // bubbles swelling and popping ON the surface — squashed flat,
  // never rising off the pool
  for (let i = 0; i < 6; i++) {
    const seed = x * 0.47 + i * 15.3;
    const ph = (now / (1500 + fxHash(seed) * 900) + fxHash(seed + 4)) % 1;
    const bx = x + (fxHash(seed + 1) - 0.5) * r * 1.15;
    const by = cy + (fxHash(seed + 2) - 0.5) * r * 0.34;
    const br = (1.2 + ph * 3.6) * (0.7 + fxHash(seed + 3) * 0.5);
    if (ph < 0.82) {
      g.fillStyle = `rgba(251,191,36,${0.5 * Math.sin((ph / 0.82) * Math.PI)})`;
      g.beginPath();
      g.ellipse(bx, by, br, br * 0.5, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "rgba(255,247,237,0.85)";
      g.beginPath();
      g.ellipse(bx - br * 0.25, by - br * 0.16, br * 0.32, br * 0.18, 0, 0, Math.PI * 2);
      g.fill();
    } else {
      // the pop: a thin ring collapsing on the surface
      const pp = (ph - 0.82) / 0.18;
      g.strokeStyle = `rgba(253,186,116,${0.7 * (1 - pp)})`;
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(bx, by, br * (0.6 + pp * 0.9), br * (0.6 + pp * 0.9) * 0.5, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
  g.restore();
}

function drawZone(g: CanvasRenderingContext2D, kind: string, x: number, y: number, r: number, frac: number, now: number) {
  const colors: Record<string, string> = {
    vine: "rgba(34,140,60,0.4)",
    vinecage: "rgba(34,140,60,0.4)",
    trap: "rgba(125,211,252,0.30)",
    mist: "rgba(167,139,250,0.46)",
    arrowrain: "rgba(139,92,246,0.22)",
    eclipse: "rgba(109,64,196,0.42)",
    burn: "rgba(234,88,12,0.24)",
    poison: "rgba(101,163,13,0.38)",
  };
  g.fillStyle = colors[kind] ?? "rgba(255,255,255,0.2)";
  g.beginPath();
  g.ellipse(x, y + 16, r, r * 0.36, 0, 0, Math.PI * 2);
  g.fill();
  // ---- sprite zones: the selected card artwork itself standing on
  // the road (fade in on cast, fade out as the zone expires). Kinds
  // whose sprite has not decoded yet fall through to the procedural
  // drawing below.
  const zA = Math.min(1, (1 - frac) * 6 + 0.12) * Math.min(1, frac * 3.5 + 0.08);
  // zone age 0→1 over its life (frac counts down from 1): the first
  // stretch of every plant zone is its GROWTH out of the ground
  const zAge = 1 - frac;
  const zGrow = smooth01(Math.min(1, zAge / 0.16));
  if (kind === "vinecage" && fxReady("vinecage")) {
    // the cage GROWS bar by bar out of the soil, then keeps CINCHING:
    // a slow squeeze pulse runs the whole hold, vines straining in
    const squeeze = (1 - 0.05 * (0.5 + 0.5 * Math.sin(now / 230))) * (1 + Math.sin(now / 900) * 0.006);
    if (!fxGrowB(g, "vinecage", x, y + 30, r * 2.62, r * 3.32, zA * 0.97, zGrow, squeeze)) {
      fxSpriteB(g, "vinecage", x, y + 30, r * 2.62, r * 3.32, zA * 0.97, Math.sin(now / 900) * 0.008);
    }
    fxMotes(g, x, y - 30, r * 0.9, now, 0.55 * zA, "#bbf7d0", 10);
    // birth beat (first ~0.7 s of the zone): the soil BURSTS as the
    // bars punch out — dirt shards and a ground ring, not a fade-in
    if (zAge < 0.14) {
      fxShards(g, x, y + 24, zAge / 0.14, x * 0.59, "#a16207", 10, r * 0.8, 0.8, 2.6);
      fxShards(g, x, y + 24, zAge / 0.14, x * 0.59 + 23, "#84cc16", 7, r * 0.6, 0.85, 2.2);
      fxImpactRing(g, x, y + 26, zAge / 0.14, r * 1.05, "rgba(134,239,172,0.7)", 2.4);
    }
    // death beat: the cage WITHERS — leaves brown off and fall
    // (negative rise = downward drift) as the hold expires
    if (frac < 0.16) {
      fxAsh(g, x, y - 10, r * 0.9, "#a3a380", (0.16 - frac) / 0.16, x * 0.66, 10, -34);
    }
    return;
  }
  if (kind === "vine" && fxReady("vinebind")) {
    const squeeze = 1 - 0.04 * (0.5 + 0.5 * Math.sin(now / 260));
    if (!fxGrowB(g, "vinebind", x, y + 28, r * 1.78, r * 3.2, zA * 0.97, zGrow, squeeze)) {
      fxSpriteB(g, "vinebind", x, y + 28, r * 1.78, r * 3.2, zA * 0.97, Math.sin(now / 800) * 0.01);
    }
    if (zAge < 0.14) {
      fxShards(g, x, y + 22, zAge / 0.14, x * 0.61, "#a16207", 7, r * 0.7, 0.8, 2.3);
      fxImpactRing(g, x, y + 24, zAge / 0.14, r, "rgba(134,239,172,0.65)", 2.2);
    }
    if (frac < 0.16) {
      fxAsh(g, x, y - 6, r * 0.85, "#a3a380", (0.16 - frac) / 0.16, x * 0.68, 8, -30);
    }
    return;
  }
  if (kind === "mist" && fxReady("fog-eyes")) {
    // fog ROLLS, thick and heavy: six banks drift back and forth at
    // different depths and speeds, swelling as they travel, over a
    // deep violet core and a low bank hugging the ground — the zone
    // reads as dense weather a monster can vanish into.
    // Birth beat: the banks SPIRAL IN from a wide ring and condense
    // (first ~14% of the zone's life); death beat: they drift
    // outward and stretch thin as the zone expires (last ~16%).
    const mistBirth = smooth01(Math.min(1, zAge / 0.14));
    const mistDeath = frac < 0.16 ? (0.16 - frac) / 0.16 : 0;
    const bankSpread = (0.35 + 0.65 * mistBirth) * (1 + mistDeath * 0.45);
    const bankThin = 1 - mistDeath * 0.35;
    for (let i = 0; i < 6; i++) {
      const bx = x + Math.sin(now / (2600 - i * 320) + i * 1.9) * r * (0.3 + i * 0.07) * bankSpread + Math.sin(now / 900 + i * 2.2) * r * 0.14 * (1 - mistBirth);
      const by = y + 8 + Math.cos(now / (1900 + i * 260) + i) * 5;
      const fog = g.createRadialGradient(bx, by, 2, bx, by, r * (0.66 + 0.06 * Math.sin(now / 1500 + i * 2.3)) * bankThin);
      fog.addColorStop(0, "rgba(167,139,250,0.52)");
      fog.addColorStop(1, "rgba(167,139,250,0)");
      g.fillStyle = fog;
      g.beginPath();
      g.arc(bx, by, r * 0.72, 0, Math.PI * 2);
      g.fill();
    }
    // the deep core: darker, denser violet pooled in the middle
    const core = g.createRadialGradient(x, y + 2, 2, x, y + 2, r * 0.85);
    core.addColorStop(0, `rgba(109,64,196,${0.42 * zA})`);
    core.addColorStop(1, "rgba(109,64,196,0)");
    g.fillStyle = core;
    g.beginPath();
    g.ellipse(x, y + 2, r * 0.85, r * 0.5, 0, 0, Math.PI * 2);
    g.fill();
    // the low heavy bank: a thick layer crawling along the ground
    const low = g.createRadialGradient(x, y + 18, 2, x, y + 18, r * 1.05);
    low.addColorStop(0, `rgba(196,181,253,${0.4 * zA})`);
    low.addColorStop(1, "rgba(196,181,253,0)");
    g.fillStyle = low;
    g.beginPath();
    g.ellipse(x + Math.sin(now / 2900) * r * 0.12, y + 18, r * 1.05, r * 0.34, 0, 0, Math.PI * 2);
    g.fill();
    // a second pass of the artwork drifting against the first, so
    // the mist reads as layered weather, not one picture
    fxSprite(g, "fog-eyes", x - Math.sin(now / 3400) * r * 0.22, y - 2 + Math.cos(now / 2600) * 3, r * 3.6, r * 1.8, zA * 0.58);
    // the ghost eyes BLINK: the artwork's height collapses to a slit
    // for a beat every few seconds (abs(sin)^24 is ~1 almost always,
    // with a sharp dip at each cycle's turn)
    const open = Math.pow(Math.abs(Math.sin(now / 1750)), 24);
    const eyeH = r * 1.78 * (0.18 + 0.82 * open);
    fxSprite(g, "fog-eyes", x + Math.sin(now / 2400) * r * 0.1, y - 6 + Math.cos(now / 3100) * 4, r * 3.5, eyeH, zA * 0.95);
    // birth beat: violet motes stream inward as the fog condenses
    if (zAge < 0.14) fxGather(g, x, y - 4, r * 1.25, "#c4b5fd", zAge / 0.14, x * 0.53, 14, 0.42);
    return;
  }
  if (kind === "arrowrain") {
    // 奥术箭雨： the volley is shot by the ELF from the far LEFT —
    // every arrow leaves her staff orb and arcs into this zone (see
    // fxArrowRain). The prompt-regenerated backdrop artwork streams
    // its painted volley from the LEFT edge down-right — the same
    // direction as the real shots — so it is back as a faint
    // additive layer BEHIND the flying arrows (the old sky-rain art,
    // whose arrows poured out of the sky, stays retired). A violet
    // light pool and sifting star dust keep the impact area
    // luminous under the incoming fire.
    fxGlow(g, x, y - 18, r * 1.55, "#8b5cf6", 0.3 * zA * (0.85 + 0.15 * Math.sin(now / 160)));
    if (fxReady("arrowrain")) {
      fxSprite(g, "arrowrain", x - r * 0.3, y - r * 0.5, r * 3.6, r * 2.3, zA * 0.38, 0, "lighter");
    }
    // birth beat: the target circle IGNITES — a violet ring races
    // out and star motes gather before the first arrows arrive
    if (zAge < 0.12) {
      fxImpactRing(g, x, y + 16, zAge / 0.12, r * 1.1, "rgba(196,181,253,0.85)", 2.6);
      fxGather(g, x, y + 4, r * 1.15, "#ddd6fe", zAge / 0.12, x * 0.49, 12, 0.4);
    }
    fxArrowRain(g, x, y + 14, r, now, zA);
    fxMotes(g, x, y - 20, r * 0.95, now, 0.5 * zA, "#ddd6fe", 10);
    g.save();
    g.strokeStyle = "rgba(196,181,253,0.55)";
    g.lineWidth = 1.6;
    g.setLineDash([6, 7]);
    g.lineDashOffset = -now / 14;
    g.beginPath();
    g.ellipse(x, y + 16, r * 0.96, r * 0.34, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    return;
  }
  if (kind === "eclipse" && fxReady("eclipse-moon")) {
    // the corona BREATHES: halo radius and rim brightness pulse on a
    // slow cycle while star dust streams down through the zone.
    // Birth beat: the black moon DESCENDS into place over the first
    // ~16% of the zone's life, corona flaring as it locks in — it
    // arrives, it does not fade in.
    const moonDrop = (1 - smooth01(Math.min(1, zAge / 0.16))) * -58;
    const pulse = 1 + Math.sin(now / 720) * 0.13 + Math.sin(now / 233) * 0.04;
    fxGlow(g, x, y - 100 + moonDrop, r * 1.5 * pulse, "#7c3aed", 0.36 * zA * (0.8 + 0.2 * Math.sin(now / 720)));
    fxSprite(g, "eclipse-circle", x, y + 16, r * 2.9, r * 0.82, zA * 0.9);
    // the black moon itself: the artwork only kept its bright rim
    // (a black disc keys out), so the disc is laid in solid — an
    // eclipsed moon hanging over the zone, rimmed in violet corona
    g.save();
    g.globalAlpha = zA;
    const mg = g.createRadialGradient(x, y - 96 + moonDrop, r * 0.1, x, y - 96 + moonDrop, r * 0.68 * pulse);
    mg.addColorStop(0, "rgba(24,12,44,0.98)");
    mg.addColorStop(0.82, "rgba(18,9,36,0.97)");
    mg.addColorStop(0.94, "rgba(88,48,160,0.55)");
    mg.addColorStop(1, "rgba(124,58,237,0)");
    g.fillStyle = mg;
    g.beginPath();
    g.arc(x, y - 96 + moonDrop, r * 0.68 * pulse, 0, Math.PI * 2);
    g.fill();
    g.restore();
    fxSprite(g, "eclipse-moon", x, y - 100 + moonDrop, r * 2.05 * pulse, r * 0.72 * pulse, zA * 0.97);
    if (zAge < 0.16) {
      // star dust streams INTO the descending moon as it forms
      fxGather(g, x, y - 96 + moonDrop, r * 1.1, "#ddd6fe", zAge / 0.16, x * 0.57, 13, 0.8);
      fxGlow(g, x, y + 14, r * 1.2, "#7c3aed", 0.3 * (zAge / 0.16));
    }
    // star dust sifting down through the moon's shadow, and a slow
    // wheel of motes orbiting the black moon itself
    fxMotes(g, x, y - 30, r * 1.15, now, 0.7 * zA, "#ddd6fe", 14);
    g.save();
    g.fillStyle = "#c4b5fd";
    for (let i = 0; i < 8; i++) {
      const a = now / 2100 + (i * Math.PI * 2) / 8;
      g.globalAlpha = zA * (0.4 + 0.35 * Math.abs(Math.sin(now / 300 + i * 1.4)));
      g.beginPath();
      g.arc(x + Math.cos(a) * r * 0.8, y - 96 + moonDrop + Math.sin(a) * r * 0.38, 1.9, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    return;
  }
  if (kind === "poison" && fxReady("poison-drips")) {
    // the regenerated artwork is a low, wide bubbling pool hugging
    // the ground (not the old tall drip column), so the draw box is
    // wide and flat, still bottom-anchored on the road.
    // Birth beat: the pool SPREADS outward from the splash point
    // over the first ~14% of its life; death beat: it shrinks back
    // and dries as the zone expires.
    const poolSpread = (0.35 + 0.65 * smooth01(Math.min(1, zAge / 0.14))) * (frac < 0.16 ? 0.75 + 0.25 * (frac / 0.16) : 1);
    fxSpriteB(g, "poison-drips", x, y + 24, r * 2.9 * poolSpread, r * 1.5 * (0.6 + 0.4 * poolSpread), zA * 0.94, Math.sin(now / 1100) * 0.01);
    if (zAge < 0.14) {
      // the initial splash: venom droplets thrown out on arcs
      fxShards(g, x, y + 10, zAge / 0.14, x * 0.71, "#bef264", 9, r * 0.75, 0.7, 2.4);
    }
    // venom keeps DRIPPING into the pool and the pool BUBBLES:
    // droplets fall on staggered cycles, splash rings spread where
    // they land, and bubbles swell and pop on the surface
    g.save();
    for (let i = 0; i < 10; i++) {
      const seed = x * 0.67 + i * 9.3;
      const ph = (now / (760 + fxHash(seed) * 420) + fxHash(seed + 2)) % 1;
      const dx = x + (fxHash(seed + 1) - 0.5) * r * 1.5;
      const dy = y - r * 0.72 + ph * ph * r * 0.86;
      g.fillStyle = "rgba(190,242,100,0.9)";
      g.globalAlpha = zA * (ph < 0.85 ? 0.85 : 0.85 * (1 - (ph - 0.85) / 0.15));
      g.beginPath();
      g.ellipse(dx, dy, 2, 2 + ph * 2.6, 0, 0, Math.PI * 2);
      g.fill();
      if (ph > 0.85) {
        const sp = (ph - 0.85) / 0.15;
        g.strokeStyle = "rgba(217,249,157,0.8)";
        g.globalAlpha = zA * (1 - sp) * 0.7;
        g.lineWidth = 1.2;
        g.beginPath();
        g.ellipse(dx, y + 16, sp * 10, sp * 3.4, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    for (let i = 0; i < 8; i++) {
      const seed = x * 0.59 + i * 12.1;
      const ph = (now / (1100 + fxHash(seed) * 600) + fxHash(seed + 3)) % 1;
      const bx = x + (fxHash(seed + 1) - 0.5) * r * 1.6;
      g.strokeStyle = "rgba(217,249,157,0.75)";
      g.globalAlpha = zA * Math.sin(ph * Math.PI) * 0.8;
      g.lineWidth = 1.1;
      g.beginPath();
      g.arc(bx, y + 14 - ph * 5, 1.2 + Math.sin(ph * Math.PI) * 3.2, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
    return;
  }
  if (kind === "burn") {
    // after the meteor lands the ground shows ONLY lava (user
    // rule): a molten pool lying flat on the road — no explosion
    // artwork, no flame tongues, no rising embers.
    // Birth beat: the pool SPREADS from the impact point over the
    // first ~12% of its life instead of appearing at full size.
    const lavaSpread = 0.3 + 0.7 * smooth01(Math.min(1, zAge / 0.12));
    drawLavaPool(g, x, y, r * lavaSpread, now, zA);
    return;
  }
  if (kind === "vine" || kind === "vinecage") {
    // 月光藤蔓 / 藤蔓束缚, as the card faces show them: THICK vines
    // with leaf pairs writhe out of a root mat, moon crescents glint
    // in the tangle, and root arcs stitch the ground at the rim.
    g.strokeStyle = "rgba(21,101,52,0.8)";
    g.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.5;
      g.beginPath();
      g.ellipse(x, y + 18, r * (0.55 + (i % 2) * 0.2), r * 0.2, 0, a, a + Math.PI * 0.9);
      g.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const vx = x - r * 0.85 + (i * r * 1.7) / 5 + Math.sin(now / 300 + i) * 3;
      const hgt = 24 + (i % 3) * 10;
      g.strokeStyle = i % 2 ? "#22c55e" : "#15803d";
      g.lineWidth = 4.2 - (i % 3) * 0.7;
      g.beginPath();
      g.moveTo(vx, y + 26);
      g.quadraticCurveTo(vx + 9, y + 4, vx - 5, y + 22 - hgt);
      g.stroke();
      // leaf pair at each tip
      g.save();
      g.translate(vx - 5, y + 22 - hgt);
      g.rotate(-0.6 + Math.sin(now / 300 + i) * 0.15);
      g.fillStyle = "rgba(134,239,172,0.9)";
      g.beginPath();
      g.ellipse(0, 0, 6.4, 2.9, 0, 0, Math.PI * 2);
      g.fill();
      g.rotate(1.25);
      g.beginPath();
      g.ellipse(0, 0, 5, 2.3, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    g.fillStyle = "rgba(220,252,231,0.85)";
    drawCrescent(g, x - r * 0.4, y - 16, 3.8, 0.5);
    drawCrescent(g, x + r * 0.45, y - 24, 3, 0.9);
    // 月光藤蔓 B — the 藤蔓牢笼 (skill card only; the normal 藤蔓束缚
    // zone stays a plain tangle): thick vine BARS rise around the
    // zone's rim and bend inward to a top knot, with two vine hoops
    // laced around them, so the zone reads as a living cage holding
    // everything inside.
    if (kind === "vinecage") {
    const cageH = r * 0.62;
    g.strokeStyle = "rgba(20,83,45,0.9)";
    for (let i = 0; i < 6; i++) {
      const f = i / 5;
      const bx = x - r * 0.82 + f * r * 1.64;
      const topX = x + (bx - x) * 0.35;
      g.lineWidth = 5 - Math.abs(f - 0.5) * 2;
      g.beginPath();
      g.moveTo(bx, y + 26);
      g.quadraticCurveTo(bx + Math.sin(now / 400 + i * 1.8) * 2.5, y - cageH * 0.4, topX, y - cageH);
      g.stroke();
      g.strokeStyle = "rgba(74,222,128,0.5)";
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(bx - 1.5, y + 26);
      g.quadraticCurveTo(bx - 1.5 + Math.sin(now / 400 + i * 1.8) * 2.5, y - cageH * 0.4, topX - 1, y - cageH);
      g.stroke();
      g.strokeStyle = "rgba(20,83,45,0.9)";
    }
    // the two hoops laced around the bars
    for (const [hf, wf] of [
      [0.45, 0.78],
      [0.8, 0.52],
    ] as Array<[number, number]>) {
      g.strokeStyle = "rgba(22,101,52,0.85)";
      g.lineWidth = 3.4;
      g.beginPath();
      g.ellipse(x, y + 24 - cageH * hf, r * wf, r * wf * 0.24, 0, 0, Math.PI * 2);
      g.stroke();
    }
    // the top knot where the bars meet, with a leaf tuft
    g.fillStyle = "#14532d";
    g.beginPath();
    g.arc(x, y - cageH, 5.5, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.translate(x, y - cageH - 4);
    g.rotate(Math.sin(now / 350) * 0.15 - 0.5);
    g.fillStyle = "rgba(134,239,172,0.9)";
    g.beginPath();
    g.ellipse(0, 0, 7, 3, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    }
  }
  if (kind === "mist") {
    // 迷雾领域 B, as its selected form shows it: thick PURPLE fog
    // banks drift through the zone — and inside the fog, ghostly
    // EYES open and blink, with faint spectre wisps floating
    // between them. Six deep banks plus a pooled violet core keep
    // the fog dense and heavy.
    for (let i = 0; i < 6; i++) {
      const bx = x + Math.sin(now / 2400 + i * 1.9) * r * 0.4;
      const by = y + 10 + Math.cos(now / 3100 + i * 2.6) * 6;
      const fog = g.createRadialGradient(bx, by, 2, bx, by, r * 0.68);
      fog.addColorStop(0, "rgba(196,181,253,0.5)");
      fog.addColorStop(1, "rgba(196,181,253,0)");
      g.fillStyle = fog;
      g.beginPath();
      g.ellipse(bx, by, r * 0.68, r * 0.3, 0, 0, Math.PI * 2);
      g.fill();
    }
    const core = g.createRadialGradient(x, y + 4, 2, x, y + 4, r * 0.85);
    core.addColorStop(0, "rgba(139,92,246,0.4)");
    core.addColorStop(1, "rgba(139,92,246,0)");
    g.fillStyle = core;
    g.beginPath();
    g.ellipse(x, y + 4, r * 0.85, r * 0.48, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(221,214,254,0.5)";
    g.lineWidth = 2.4;
    for (let i = 0; i < 2; i++) {
      const a0 = now / 1900 + (i * Math.PI * 2) / 3;
      const rr = 0.45 + i * 0.25;
      g.beginPath();
      g.ellipse(x, y + 14, r * rr, r * 0.36 * rr, 0, a0, a0 + Math.PI * 1.2);
      g.stroke();
    }
    // spectre wisps: translucent ghost silhouettes drifting slowly
    for (let i = 0; i < 3; i++) {
      const wx = x + Math.sin(now / 3600 + i * 2.8) * r * 0.5;
      const wy = y - 12 - i * 13 + Math.sin(now / 1400 + i * 3.1) * 3;
      g.fillStyle = "rgba(237,233,254,0.26)";
      g.beginPath();
      g.arc(wx, wy, 8, Math.PI, 0);
      g.lineTo(wx + 8, wy + 10);
      for (let wv = 0; wv < 4; wv++) {
        g.quadraticCurveTo(wx + 6 - wv * 4, wy + 13 + (wv % 2) * 2.5, wx + 4 - wv * 4, wy + 10);
      }
      g.lineTo(wx - 8, wy + 10);
      g.closePath();
      g.fill();
    }
    // the ghost eyes: pairs of pale glowing eyes that open, stare and
    // blink shut inside the fog
    for (let i = 0; i < 4; i++) {
      const ex = x + Math.sin(i * 12.9898 + 5) * r * 0.62;
      const ey = y - 4 - (i % 3) * 11 + Math.sin(now / 2000 + i * 1.7) * 2;
      const blink = Math.sin(now / 1500 + i * 2.35) > -0.88 ? 1 : 0.12;
      for (const side of [-1, 1]) {
        const eyeX = ex + side * 6.5;
        const eg = g.createRadialGradient(eyeX, ey, 0.4, eyeX, ey, 6);
        eg.addColorStop(0, "rgba(255,255,255,0.95)");
        eg.addColorStop(0.5, "rgba(216,180,254,0.75)");
        eg.addColorStop(1, "rgba(139,92,246,0)");
        g.fillStyle = eg;
        g.beginPath();
        g.ellipse(eyeX, ey, 4.6, 3.4 * blink, 0, 0, Math.PI * 2);
        g.fill();
        if (blink > 0.5) {
          g.fillStyle = "rgba(46,16,101,0.9)";
          g.beginPath();
          g.arc(eyeX, ey, 1.4, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    // the dark heart of the fog
    g.fillStyle = "rgba(76,29,149,0.35)";
    g.beginPath();
    g.ellipse(x, y + 14, r * 0.16, r * 0.06, 0, 0, Math.PI * 2);
    g.fill();
  }
  if (kind === "trap") {
    // Legacy frost-trap plate (no zone of this kind is created since
    // 寒霜陷阱 became 恶魔齿轮）: a hexagonal ice plate with
    // a snowflake seal carved in it, ringed by a crown of ice
    // crystals waiting to snap shut.
    // hexagonal plate (squashed by the ground perspective)
    g.strokeStyle = "rgba(224,242,254,0.9)";
    g.lineWidth = 2.2;
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const px = x + Math.cos(a) * r * 0.78;
      const py = y + 16 + Math.sin(a) * r * 0.28;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.stroke();
    g.strokeStyle = "rgba(125,211,252,0.55)";
    g.lineWidth = 1.2;
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const px = x + Math.cos(a) * r * 0.6;
      const py = y + 16 + Math.sin(a) * r * 0.21;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.stroke();
    // crystal crown around the rim
    g.fillStyle = "rgba(186,230,253,0.9)";
    for (let i = 0; i < 8; i++) {
      const fx = x - r * 0.85 + (i * r * 1.7) / 7;
      const hgt = 13 + (i % 3) * 8;
      g.beginPath();
      g.moveTo(fx - 5, y + 24);
      g.lineTo(fx, y + 24 - hgt);
      g.lineTo(fx + 5, y + 24);
      g.closePath();
      g.fill();
      g.fillStyle = "rgba(240,249,255,0.9)";
      g.beginPath();
      g.moveTo(fx - 1.6, y + 24);
      g.lineTo(fx, y + 24 - hgt);
      g.lineTo(fx + 1.6, y + 24);
      g.closePath();
      g.fill();
      g.fillStyle = "rgba(186,230,253,0.9)";
    }
    // snowflake seal: six branches with side barbs, slowly turning
    g.strokeStyle = "rgba(255,255,255,0.85)";
    g.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + now / 2400;
      const ex = x + Math.cos(a) * r * 0.42;
      const ey2 = y + 16 + Math.sin(a) * r * 0.15;
      g.beginPath();
      g.moveTo(x, y + 16);
      g.lineTo(ex, ey2);
      g.stroke();
      for (const sgn of [-1, 1]) {
        const ba = a + sgn * 0.6;
        g.beginPath();
        g.moveTo(x + Math.cos(a) * r * 0.26, y + 16 + Math.sin(a) * r * 0.09);
        g.lineTo(x + Math.cos(a) * r * 0.26 + Math.cos(ba) * r * 0.1, y + 16 + Math.sin(a) * r * 0.09 + Math.sin(ba) * r * 0.05);
        g.stroke();
      }
    }
  }
  if (kind === "eclipse") {
    // 月蚀领域 B, as its selected form shows it: a PURPLE-BLACK moon
    // with a violet corona hangs over a ground magic circle (ring +
    // inscribed star), dark tendrils creep at the rim, and STARDUST
    // drifts and twinkles through the whole domain.
    g.strokeStyle = "rgba(196,181,253,0.8)";
    g.setLineDash([8, 7]);
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(x, y + 16, r * 0.92, r * 0.33, 0, now / 900, now / 900 + Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    // inscribed star polygon in the ground circle
    g.strokeStyle = "rgba(167,139,250,0.6)";
    g.lineWidth = 1.4;
    g.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
      const px = x + Math.cos(a) * r * 0.66;
      const py = y + 16 + Math.sin(a) * r * 0.23;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();
    // dark tendrils at the rim
    g.strokeStyle = "rgba(88,28,135,0.7)";
    g.lineWidth = 2.4;
    for (let i = 0; i < 5; i++) {
      const vx = x - r + (i * r * 2) / 4 + Math.sin(now / 300 + i) * 3;
      g.beginPath();
      g.moveTo(vx, y + 26);
      g.quadraticCurveTo(vx + 8, y + 2, vx - 4, y - 14 - (i % 3) * 6);
      g.stroke();
    }
    const ey = y - r * 0.52;
    const er = r * 0.3;
    const corona = g.createRadialGradient(x, ey, er * 0.7, x, ey, er * 1.8);
    corona.addColorStop(0, "rgba(139,92,246,0.5)");
    corona.addColorStop(1, "rgba(139,92,246,0)");
    g.fillStyle = corona;
    g.beginPath();
    g.arc(x, ey, er * 1.8, 0, Math.PI * 2);
    g.fill();
    // corona rays flickering around the disc
    g.strokeStyle = "rgba(196,181,253,0.65)";
    g.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + now / 1800;
      const r0 = er * 1.12;
      const r1 = er * (1.3 + 0.14 * Math.sin(now / 240 + i * 2.4));
      g.beginPath();
      g.moveTo(x + Math.cos(a) * r0, ey + Math.sin(a) * r0);
      g.lineTo(x + Math.cos(a) * r1, ey + Math.sin(a) * r1);
      g.stroke();
    }
    g.fillStyle = "#0b0618";
    g.beginPath();
    g.arc(x, ey, er, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(237,233,254,0.95)";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, ey, er, -2.4, -0.7);
    g.stroke();
    // star sparkles around the moon
    g.fillStyle = "rgba(237,233,254,0.9)";
    for (let i = 0; i < 4; i++) {
      const sx = x + Math.sin(i * 12.9898 + 2) * er * 1.9;
      const sy = ey + Math.cos(i * 7.7) * er * 1.2;
      g.beginPath();
      g.arc(sx, sy, 1.4, 0, Math.PI * 2);
      g.fill();
    }
    // B-form stardust: fine violet-white dust drifting down through
    // the domain, a few grains flaring into four-point stars
    for (let i = 0; i < 16; i++) {
      const sx = x + Math.sin(i * 12.9898 + 7) * r * 0.92;
      const sy = y - r * 0.7 + ((now / (26 + (i % 4) * 7) + i * 23) % (r * 0.95));
      const tw = 0.5 + 0.5 * Math.sin(now / 300 + i * 2.2);
      g.fillStyle = `rgba(221,214,254,${0.35 + tw * 0.5})`;
      if (i % 5 === 0) {
        const sr = 2.6 + tw * 1.4;
        g.beginPath();
        for (let sp = 0; sp < 8; sp++) {
          const sa = (sp * Math.PI) / 4 + now / 500;
          const srr = sp % 2 === 0 ? sr : sr * 0.34;
          const spx = sx + Math.cos(sa) * srr;
          const spy = sy + Math.sin(sa) * srr;
          if (sp === 0) g.moveTo(spx, spy);
          else g.lineTo(spx, spy);
        }
        g.closePath();
        g.fill();
      } else {
        g.beginPath();
        g.arc(sx, sy, 1 + (i % 3) * 0.4, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  if (kind === "poison") {
    // 毒雾 C, as its selected form shows it: a YELLOW-GREEN poison
    // cloud with a faint skull looming in it, bubbles rising — and
    // thick poison LIQUID dripping off the cloud into a bubbling
    // puddle on the ground.
    for (let i = 0; i < 4; i++) {
      const bx = x + Math.sin(now / 2600 + i * 2.1) * r * 0.35;
      const by = y + 2 + Math.cos(now / 3300 + i * 1.7) * 4;
      const cloud = g.createRadialGradient(bx, by, 2, bx, by, r * 0.5);
      cloud.addColorStop(0, i % 2 ? "rgba(250,204,21,0.26)" : "rgba(163,230,53,0.34)");
      cloud.addColorStop(1, "rgba(132,204,22,0)");
      g.fillStyle = cloud;
      g.beginPath();
      g.ellipse(bx, by, r * 0.5, r * 0.3, 0, 0, Math.PI * 2);
      g.fill();
    }
    // the puddle of poison liquid spreading on the ground
    g.fillStyle = "rgba(132,204,22,0.32)";
    g.beginPath();
    g.ellipse(x, y + 20, r * 0.72, r * 0.17, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(217,249,157,0.5)";
    g.beginPath();
    g.ellipse(x - r * 0.2, y + 18, r * 0.3, r * 0.06, 0, 0, Math.PI * 2);
    g.fill();
    // drips: thick droplets stretch off the cloud's underside, fall,
    // and splash into the puddle
    for (let i = 0; i < 4; i++) {
      const dx2 = x + Math.sin(i * 12.9898 + 3) * r * 0.5;
      const cycle = ((now / 900 + i * 0.37) % 1) as number;
      const dy2 = y + 8 + cycle * 13;
      const stretch = cycle < 0.4 ? 2 + cycle * 9 : 5 - (cycle - 0.4) * 4;
      g.fillStyle = "rgba(190,242,100,0.85)";
      g.beginPath();
      g.ellipse(dx2, dy2, 2.1, Math.max(1.6, stretch), 0, 0, Math.PI * 2);
      g.fill();
      if (cycle > 0.85) {
        g.strokeStyle = "rgba(217,249,157,0.7)";
        g.lineWidth = 1.1;
        g.beginPath();
        g.ellipse(dx2, y + 20, 3 + (cycle - 0.85) * 26, (3 + (cycle - 0.85) * 26) * 0.35, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    // the skull: two dark eye sockets and a nose in the central cloud
    const skullY = y - 6 + Math.sin(now / 1800) * 1.5;
    g.fillStyle = "rgba(38,66,10,0.5)";
    g.beginPath();
    g.arc(x - 8, skullY, 4.4, 0, Math.PI * 2);
    g.arc(x + 8, skullY, 4.4, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(x, skullY + 4);
    g.lineTo(x - 2.6, skullY + 9);
    g.lineTo(x + 2.6, skullY + 9);
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(38,66,10,0.45)";
    g.lineWidth = 1.4;
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(x + i * 4, skullY + 12);
      g.lineTo(x + i * 4, skullY + 16);
      g.stroke();
    }
    // bubbles rising through the poison fog
    for (let i = 0; i < 5; i++) {
      const bx = x + Math.sin(i * 12.9898) * r * 0.6;
      const by = y + 22 - ((now / 26 + i * 17) % 32);
      g.fillStyle = "rgba(163,230,53,0.3)";
      g.strokeStyle = "rgba(190,242,100,0.8)";
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(bx, by, 2.5 + (i % 3), 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
  }
  // (kind "burn" never reaches here — it returns at the lava pool
  // branch above, sprite or no sprite.)
  void frac;
}

// Draws one monster's selected-model sprite for UI portraits (the codex
// 立绘）. The caller positions the context so the monster's centre is at
// (0, 0) and scales it; `r` is the display radius. The sprite is fitted
// inside a box around the centre, keeping its aspect ratio.
export function drawMonsterPortrait(g: CanvasRenderingContext2D, type: string, r: number) {
  const url = SPRITE_URLS[type];
  if (!url) return;
  const img = spriteImage(url);
  if (!imgReady(img)) return;
  const scale = Math.min((r * 2.4) / img.naturalHeight, (r * 2.7) / img.naturalWidth);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  g.drawImage(img, -w / 2, -h / 2, w, h);
}

// ---------- Elf casting blend (masked, ghost-free) ----------
//
// The elf's idle and casting frames are two independent paintings of
// the same mage: measured per-pixel, they differ across the WHOLE
// canvas (hair, cloak folds, face shading), not just in the staff arm.
// Blending them whole — even registered — therefore shows two bodies
// at once during the swing: a ghost. The blend below is confined to a
// mask that covers only the staff arm's sweep (built once from the
// frames' own difference, restricted to the staff side of the sprite,
// dilated and feathered). The blended sprite is composed offscreen:
// the casting frame (pre-scaled by the swing mix) is laid down, the
// idle frame is erased through mask × mix and composited over it — so
// outside the mask the result is always the single idle frame, and
// inside it the two arm poses crossfade while the body never doubles.

let elfMaskCanvas: HTMLCanvasElement | null = null;
let elfMaskFailed = false;
let elfBlendA: HTMLCanvasElement | null = null;
let elfBlendB: HTMLCanvasElement | null = null;

function getElfMask(idle: HTMLImageElement, cast: HTMLImageElement): HTMLCanvasElement | null {
  if (elfMaskCanvas) return elfMaskCanvas;
  if (elfMaskFailed) return null;
  const w = idle.naturalWidth;
  const h = idle.naturalHeight;
  if (!w || cast.naturalWidth !== w || cast.naturalHeight !== h) {
    elfMaskFailed = true;
    return null;
  }
  try {
    const read = (img: HTMLImageElement) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const cx = c.getContext("2d");
      if (!cx) return null;
      cx.drawImage(img, 0, 0);
      return cx.getImageData(0, 0, w, h).data;
    };
    const a = read(idle);
    const b = read(cast);
    if (!a || !b) {
      elfMaskFailed = true;
      return null;
    }
    const seedC = document.createElement("canvas");
    seedC.width = w;
    seedC.height = h;
    const sx = seedC.getContext("2d");
    if (!sx) {
      elfMaskFailed = true;
      return null;
    }
    const seedImg = sx.createImageData(w, h);
    // Only the staff side of the sprite can enter the mask, and only
    // below the head line: her face, hair, torso and legs stay outside
    // it whatever the frames do. (Side profile: the raised arm sweeps
    // the region right of x=44% and below y=18%.)
    const roiX = Math.floor(w * 0.44);
    const roiY = Math.floor(h * 0.18);
    for (let yy = roiY; yy < h; yy++) {
      for (let xx = roiX; xx < w; xx++) {
        const i = (yy * w + xx) * 4;
        const d = Math.max(
          Math.abs((a[i] ?? 0) - (b[i] ?? 0)),
          Math.abs((a[i + 1] ?? 0) - (b[i + 1] ?? 0)),
          Math.abs((a[i + 2] ?? 0) - (b[i + 2] ?? 0)),
          Math.abs((a[i + 3] ?? 0) - (b[i + 3] ?? 0)),
        );
        if (d > 60) {
          seedImg.data[i] = 255;
          seedImg.data[i + 1] = 255;
          seedImg.data[i + 2] = 255;
          seedImg.data[i + 3] = 255;
        }
      }
    }
    sx.putImageData(seedImg, 0, 0);
    // Two blur passes (ping-pong) grow the seed over the whole arm /
    // staff and feather its edge; stacking the result on itself then
    // solidifies the core so the swing's peak is fully the cast pose.
    const c1 = document.createElement("canvas");
    c1.width = w;
    c1.height = h;
    const c2 = document.createElement("canvas");
    c2.width = w;
    c2.height = h;
    const x1 = c1.getContext("2d");
    const x2 = c2.getContext("2d");
    if (!x1 || !x2) {
      elfMaskFailed = true;
      return null;
    }
    x1.filter = "blur(7px)";
    x1.drawImage(seedC, 0, 0);
    x2.filter = "blur(7px)";
    x2.drawImage(c1, 0, 0);
    x2.filter = "none";
    x2.globalAlpha = 0.8;
    x2.drawImage(c1, 0, 0);
    elfMaskCanvas = c2;
    return c2;
  } catch {
    elfMaskFailed = true;
    return null;
  }
}

function getElfBlendCanvas(slot: "a" | "b", w: number, h: number): HTMLCanvasElement {
  let c = slot === "a" ? elfBlendA : elfBlendB;
  if (!c) {
    c = document.createElement("canvas");
    if (slot === "a") elfBlendA = c;
    else elfBlendB = c;
  }
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

// The left tower + the elf's standing ground (user correction,
// 2026-12-13: NO self-invented differences from the reference image
// — the earlier elevated terrace, its code-drawn pier base and the
// whole raised-deck layout are GONE). Exactly as the user described
// the reference tower and confirmed ("按你描述的做"):
// - the tower hugs the far-left edge with only PART of its body on
//   screen — the left third is cut off by the screen edge;
// - grey stone-brick body, battlements across the top with a small
//   pointed spire turret in the middle, a silver crescent crest on
//   the body above an arched door, pale-blue wall torches on both
//   sides of the door;
// - the doorway is BIG (user, 2026-12-13 late: the old door was too
//   small — the elf and her future pet must be able to WALK OUT of
//   it). The artwork itself carries only an enlarged EMPTY pointed
//   arch (dark interior, no door leaf baked in); the door leaves
//   are drawn in code below (drawTowerDoor) so they can swing open
//   and closed, ready for the walk-out entrance;
// - its foot sits flat ON the cobblestone road — no pier, no
//   steps, no raised platform;
// - the elf stands ON THE SAME ROAD as the monsters, on their own
//   foot line, just right of the tower;
// - the pet moon-rune circle lies flat on the road BESIDE her
//   (between the tower foot and her boots) — not in front of her,
//   not on any deck.
// The tower artwork (TOWER_TALL_URL) was generated to that exact
// description on pitch black and border flood-fill keyed to
// transparency: in game it is a transparent sprite over the stage
// background. Display height ≈ 325 (base 347 → spire tip ≈ y 22);
// TOWER_X0 pushes the left ~27% of the body off-screen — enough
// that the tower reads as cut by the screen edge, while the door's
// left torch (artwork frac ≈ 0.346 → screen x ≈ 11) stays visible.
// The enlarged empty doorway was cut into that artwork in post
// (arch opening 168–384 × 745–1294 of the 564×1299 sprite, stone
// arch frame redrawn around it, torches shifted outward to flank
// the wider arch) — everything else is the approved tower, pixel
// for pixel.
const TOWER_W = 141;
const TOWER_X0 = -38;

// ---- The big door: leaves drawn in code over the empty arch ----
// Opening on screen ≈ 54 wide × 137 tall — taller than the 124px
// elf, wide enough for her and a pet to walk out side by side
// later. The leaves are hinged at the two jambs and swing INWARD
// (perspective squeeze + darkening as they turn into the shadowed
// interior). One full open/close cycle plays at battle start,
// driven by battle-elapsed time so pause / speed apply: shut until
// 0.6s, swinging open to 2.0s, held open to 3.4s, closed by 4.8s.
// The future walk-out entrance only needs to drive the same
// open amount (or hold it at 1 while someone crosses).
const DOOR_FX_L = 168 / 564;
const DOOR_FX_R = 384 / 564;
const DOOR_FY_APEX = 745 / 1299;
const DOOR_FY_SPRING = 1005 / 1299;
const DOOR_FY_BOT = 1294 / 1299;

function doorOpenAmount(elapsed: number): number {
  if (elapsed < 0.6) return 0;
  if (elapsed < 2.0) return smooth01((elapsed - 0.6) / 1.4);
  if (elapsed < 3.4) return 1;
  if (elapsed < 4.8) return 1 - smooth01((elapsed - 3.4) / 1.4);
  return 0;
}

// One door leaf in local space: hinge at (0, 0), leaf extends to
// (lw, dh). Rebuilt to the highest spec (2026-12-13, user: "门做得
// 很烂"): real plank construction — each board carries its own tone,
// wavy grain lines that wander and thin, a knot with growth rings on
// one board, bevel light on the hinge edge and wear darkening at the
// foot; THREE forged-iron bands with a metal gradient, domed rivets
// (shadow + crown highlight) and hinge straps running from the jamb;
// a ring handle on a diamond escutcheon plate, the ring hanging with
// a pendulum sway while the leaf moves. The caller clips to the arch
// and applies the swing transform; `shade` darkens the leaf as it
// turns into the interior, `seed` varies the grain per leaf and
// `sway` swings the handle ring.
function drawDoorLeaf(g: CanvasRenderingContext2D, lw: number, dh: number, shade: number, seed: number, sway: number) {
  // ---- timber body: vertical aged-oak gradient + foot wear ----
  const wood = g.createLinearGradient(0, 0, 0, dh);
  wood.addColorStop(0, "#86613c");
  wood.addColorStop(0.45, "#715231");
  wood.addColorStop(0.8, "#5d4227");
  wood.addColorStop(1, "#4a331e");
  g.fillStyle = wood;
  g.fillRect(0, 0, lw, dh);
  // Planks: three boards, each with its own tone shift so the leaf
  // reads as joined timber, not one flat slab.
  const pw = lw / 3;
  for (let i = 0; i < 3; i++) {
    const tone = fxHash(seed * 7.3 + i * 3.1);
    g.fillStyle = tone > 0.55 ? "rgba(255,214,150,0.07)" : "rgba(10,4,0,0.10)";
    g.fillRect(i * pw, 0, pw, dh);
    // bevel: a hair of light on the board's left edge, shadow right
    g.fillStyle = "rgba(255,232,190,0.10)";
    g.fillRect(i * pw, 0, 1, dh);
    g.fillStyle = "rgba(20,10,2,0.20)";
    g.fillRect((i + 1) * pw - 1, 0, 1, dh);
    // the seam itself: a dark scored line down the join
    g.strokeStyle = "rgba(26,15,5,0.65)";
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(i * pw + 0.4, 0);
    g.lineTo(i * pw + 0.4, dh);
    g.stroke();
    // grain: four wavy lines per board, wandering on seeded phases,
    // alternating dark score and pale fibre so the wood has depth
    for (let gl = 0; gl < 4; gl++) {
      const gs = seed * 13.7 + i * 9.3 + gl * 4.7;
      const gx = i * pw + pw * (0.18 + fxHash(gs) * 0.64);
      const wob = 1.1 + fxHash(gs + 1) * 1.6;
      const pale = gl % 2 === 1;
      g.strokeStyle = pale ? "rgba(255,220,170,0.10)" : "rgba(38,22,8,0.30)";
      g.lineWidth = pale ? 0.8 : 1;
      g.beginPath();
      g.moveTo(gx, -2);
      g.bezierCurveTo(
        gx + Math.sin(gs) * wob, dh * 0.3,
        gx - Math.cos(gs * 1.3) * wob, dh * 0.62,
        gx + Math.sin(gs * 0.7) * wob * 0.7, dh + 2,
      );
      g.stroke();
    }
    // one knot per leaf, on the middle board: concentric growth
    // rings around a dark heart, grain lines bending around it is
    // faked by a soft radial shade
    if (i === 1) {
      const kx = i * pw + pw * (0.35 + fxHash(seed * 3.9) * 0.3);
      const ky = dh * (0.3 + fxHash(seed * 5.1) * 0.35);
      const kr = 3.4 + fxHash(seed * 6.7) * 1.6;
      for (let ring = 3; ring >= 1; ring--) {
        g.strokeStyle = `rgba(30,17,5,${0.16 + (3 - ring) * 0.08})`;
        g.lineWidth = 1;
        g.beginPath();
        g.ellipse(kx, ky, kr * ring * 0.62, kr * ring, 0.12, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = "rgba(24,12,3,0.75)";
      g.beginPath();
      g.ellipse(kx, ky, kr * 0.4, kr * 0.62, 0.12, 0, Math.PI * 2);
      g.fill();
    }
  }
  // foot wear: the bottom of the door is kicked, damp and dark
  const wear = g.createLinearGradient(0, dh * 0.86, 0, dh);
  wear.addColorStop(0, "rgba(8,4,0,0)");
  wear.addColorStop(1, "rgba(8,4,0,0.38)");
  g.fillStyle = wear;
  g.fillRect(0, dh * 0.86, lw, dh * 0.14);
  // top bevel catching the torch light
  g.fillStyle = "rgba(255,236,200,0.13)";
  g.fillRect(0, 0, lw, 1.6);

  // ---- forged ironwork: three bands + hinge straps + rivets ----
  const bandH = Math.max(5.5, dh * 0.052);
  for (const bf of [0.16, 0.5, 0.84]) {
    const by = dh * bf - bandH / 2;
    const iron = g.createLinearGradient(0, by, 0, by + bandH);
    iron.addColorStop(0, "#3a4048");
    iron.addColorStop(0.28, "#23272e");
    iron.addColorStop(0.75, "#14171c");
    iron.addColorStop(1, "#05070a");
    g.fillStyle = iron;
    g.fillRect(0, by, lw, bandH);
    // a cold moonlight edge along the band's top rim
    g.fillStyle = "rgba(190,215,240,0.28)";
    g.fillRect(0, by, lw, 0.9);
    // hinge strap: the band thickens toward the hinge edge (x = 0)
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.fillRect(0, by - 1, lw * 0.16, bandH + 2);
    g.fillStyle = "rgba(190,215,240,0.16)";
    g.fillRect(0, by - 1, lw * 0.16, 0.9);
    // domed rivets: dark socket, iron dome, one crown highlight
    for (const rx of [0.14, 0.38, 0.62, 0.86]) {
      const cxr = lw * rx;
      const cyr = by + bandH / 2;
      const rr2 = Math.max(1.5, bandH * 0.26);
      g.fillStyle = "#05070a";
      g.beginPath();
      g.arc(cxr, cyr + 0.5, rr2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#2e333b";
      g.beginPath();
      g.arc(cxr, cyr, rr2 * 0.82, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "rgba(215,232,248,0.75)";
      g.beginPath();
      g.arc(cxr - rr2 * 0.3, cyr - rr2 * 0.32, rr2 * 0.3, 0, Math.PI * 2);
      g.fill();
    }
  }
  // ---- ring handle on a diamond escutcheon, near the meeting
  // stile (the leaf's free edge is at x = lw in local space) ----
  const hx = lw - 7;
  const hy = dh * 0.47;
  g.save();
  g.translate(hx, hy - 6);
  g.rotate(Math.PI / 4);
  const plate = g.createLinearGradient(-3.4, -3.4, 3.4, 3.4);
  plate.addColorStop(0, "#33383f");
  plate.addColorStop(1, "#101216");
  g.fillStyle = plate;
  g.fillRect(-3.4, -3.4, 6.8, 6.8);
  g.strokeStyle = "rgba(190,215,240,0.3)";
  g.lineWidth = 0.7;
  g.strokeRect(-3.4, -3.4, 6.8, 6.8);
  g.restore();
  // the ring hangs from the plate boss and sways as the leaf moves
  g.fillStyle = "#05070a";
  g.beginPath();
  g.arc(hx, hy - 6, 1.9, 0, Math.PI * 2);
  g.fill();
  g.save();
  g.translate(hx, hy - 6);
  g.rotate(sway);
  g.strokeStyle = "#0b0d11";
  g.lineWidth = 2.3;
  g.beginPath();
  g.arc(0, 4.6, 4.3, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = "rgba(196,220,244,0.55)";
  g.lineWidth = 0.9;
  g.beginPath();
  g.arc(0, 4.6, 4.3, Math.PI * 1.15, Math.PI * 1.55);
  g.stroke();
  g.restore();
  // Swing shade: the leaf darkens as it turns into the interior,
  // deepest at the free edge (a horizontal falloff, not a flat wash)
  if (shade > 0) {
    const sh = g.createLinearGradient(0, 0, lw, 0);
    sh.addColorStop(0, `rgba(2,4,10,${shade * 0.35})`);
    sh.addColorStop(1, `rgba(2,4,10,${shade})`);
    g.fillStyle = sh;
    g.fillRect(0, 0, lw, dh);
  }
}

function drawTowerDoor(g: CanvasRenderingContext2D, s: BattleState, top: number, th: number, now: number) {
  const x0 = TOWER_X0 + DOOR_FX_L * TOWER_W;
  const x1 = TOWER_X0 + DOOR_FX_R * TOWER_W;
  const cx = (x0 + x1) / 2;
  const topY = top + DOOR_FY_APEX * th;
  const springY = top + DOOR_FY_SPRING * th;
  const botY = top + DOOR_FY_BOT * th;
  const dh = botY - topY;
  const lw = (x1 - x0) / 2;
  // The walk-out hook: a pinned doorOverride (future elf/pet
  // entrance) wins over the battle-start open/close cycle.
  const open = s.doorOverride ?? doorOpenAmount(s.elapsed);
  // Leaf stagger: a real double door never moves as one slab — the
  // left leaf breaks away first, the right follows a beat behind,
  // and they settle back together at both ends of the travel.
  const openL = Math.min(1, open * 1.12);
  const openR = Math.max(0, Math.min(1, (open - 0.09) / 0.91));
  const archPath = () => {
    g.beginPath();
    g.moveTo(x0, springY);
    g.quadraticCurveTo(x0, topY + (springY - topY) * 0.18, cx, topY);
    g.quadraticCurveTo(x1, topY + (springY - topY) * 0.18, x1, springY);
    g.lineTo(x1, botY);
    g.lineTo(x0, botY);
    g.closePath();
  };
  g.save();
  archPath();
  g.clip();
  // Interior depth: a near-black hall that falls away in three
  // planes — back wall, side shade, and the floor the light pools
  // on — so the doorway has somewhere INSIDE it to walk out of.
  const inner = g.createLinearGradient(0, topY, 0, botY);
  inner.addColorStop(0, "#02040a");
  inner.addColorStop(0.55, "#050912");
  inner.addColorStop(0.82, "#081120");
  inner.addColorStop(1, "#0c1728");
  g.fillStyle = inner;
  g.fillRect(x0 - 2, topY - 2, x1 - x0 + 4, dh + 4);
  // side walls of the passage, converging shade at both jambs
  for (const side of [-1, 1]) {
    const wall = g.createLinearGradient(side < 0 ? x0 : x1, 0, side < 0 ? x0 + lw * 0.85 : x1 - lw * 0.85, 0);
    wall.addColorStop(0, "rgba(0,0,0,0.55)");
    wall.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = wall;
    g.fillRect(side < 0 ? x0 - 2 : x1 - lw * 0.85, topY, lw * 0.85 + 2, dh);
  }
  // The moonbeam: while the doors stand open, a shaft of cold
  // light leans in from the arch's crown and widens down to the
  // threshold floor, with dust motes drifting slowly inside it.
  if (open > 0.03) {
    const beamA = 0.16 * open;
    const beam = g.createLinearGradient(0, topY, 0, botY);
    beam.addColorStop(0, `rgba(165,205,255,${beamA})`);
    beam.addColorStop(1, `rgba(165,205,255,${beamA * 0.25})`);
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(cx - lw * 0.34, topY + 2);
    g.lineTo(cx + lw * 0.34, topY + 2);
    g.lineTo(cx + lw * 0.95, botY);
    g.lineTo(cx - lw * 0.95, botY);
    g.closePath();
    g.fill();
    // dust motes in the shaft: slow individual drifts, seeded so
    // the field is stable and only the phase advances
    g.fillStyle = "#dbeafe";
    for (let i = 0; i < 7; i++) {
      const sd = i * 8.13 + 3.7;
      const ph = (now / (5200 + fxHash(sd) * 2600) + fxHash(sd + 2)) % 1;
      const mx = cx + (fxHash(sd + 1) - 0.5) * lw * (0.5 + ph * 0.8);
      const my = topY + 8 + ph * (dh - 16);
      g.globalAlpha = beamA * 2.6 * Math.sin(ph * Math.PI) * (0.5 + 0.5 * Math.abs(Math.sin(now / 700 + i * 2.3)));
      g.beginPath();
      g.arc(mx, my, 0.9 + fxHash(sd + 3) * 0.9, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  const pool = g.createRadialGradient(cx, botY, 2, cx, botY, lw * 1.7);
  pool.addColorStop(0, `rgba(110,165,230,${0.1 + 0.13 * open})`);
  pool.addColorStop(1, "rgba(110,165,230,0)");
  g.fillStyle = pool;
  g.fillRect(x0 - 2, topY - 2, x1 - x0 + 4, dh + 4);
  // The leaves, swinging inward around their jamb hinges: the
  // perspective squeeze follows cos of each leaf's OWN staggered
  // open amount, and each leaf throws a soft shadow wedge onto the
  // interior floor/wall behind it as it turns.
  const swingL = Math.max(0.12, Math.cos(openL * 1.24));
  const swingR = Math.max(0.12, Math.cos(openR * 1.24));
  const swayBase = Math.sin(now / 320) * 0.1;
  const swayAmp = 0.35 + 2.2 * Math.max(openL * (1 - openL), openR * (1 - openR));
  g.save();
  g.translate(x0, topY);
  g.scale(swingL, 1);
  drawDoorLeaf(g, lw, dh, openL * 0.55, 1, swayBase * swayAmp);
  g.restore();
  g.save();
  g.translate(x1, topY);
  g.scale(-swingR, 1);
  drawDoorLeaf(g, lw, dh, openR * 0.55, 2, -swayBase * swayAmp);
  g.restore();
  // the opening between the parted leaves: a dark vertical throat
  // whose width is exactly the gap the two swings leave
  const gapL = x0 + lw * swingL;
  const gapR = x1 - lw * swingR;
  if (gapR > gapL + 1) {
    const throat = g.createLinearGradient(gapL, 0, gapR, 0);
    throat.addColorStop(0, "rgba(0,0,0,0.5)");
    throat.addColorStop(0.5, "rgba(0,0,0,0.08)");
    throat.addColorStop(1, "rgba(0,0,0,0.5)");
    g.fillStyle = throat;
    g.fillRect(gapL, topY + 3, gapR - gapL, dh - 3);
  }
  // Centre seam, fading as the leaves part.
  g.fillStyle = `rgba(0,0,0,${0.55 * (1 - open) + 0.1})`;
  g.fillRect(cx - 0.8, topY + 4, 1.6, dh - 4);
  // Inner edge shadow so the leaves sit IN the opening, plus a
  // contact shadow pooling at the threshold under the leaves.
  archPath();
  g.strokeStyle = "rgba(0,0,0,0.45)";
  g.lineWidth = 3;
  g.stroke();
  const sill = g.createLinearGradient(0, botY - 7, 0, botY + 1);
  sill.addColorStop(0, "rgba(0,0,0,0)");
  sill.addColorStop(1, "rgba(0,0,0,0.5)");
  g.fillStyle = sill;
  g.fillRect(x0, botY - 7, x1 - x0, 8);
  if (s.towerFlash > 0) {
    g.fillStyle = "rgba(248,113,113,0.25)";
    g.fillRect(x0 - 2, topY - 2, x1 - x0 + 4, dh + 4);
  }
  g.restore();
  // The threshold stone: a worn slab bridging door and road, its
  // top edge catching moonlight — the step the elf and her pet
  // will cross on the walk-out.
  g.save();
  g.fillStyle = "#232c3e";
  g.fillRect(x0 - 3, botY - 1, x1 - x0 + 6, 4);
  g.fillStyle = "rgba(170,205,245,0.35)";
  g.fillRect(x0 - 3, botY - 1, x1 - x0 + 6, 1.1);
  g.fillStyle = "rgba(0,0,0,0.35)";
  g.fillRect(x0 - 3, botY + 2.4, x1 - x0 + 6, 1.4);
  g.restore();
  // Moonlight spilling out of the open door onto the road stones:
  // a wide faint wash with a brighter core near the threshold.
  if (open > 0.02) {
    for (const [rad, a] of [
      [1.9, 0.08],
      [1.25, 0.12],
    ] as Array<[number, number]>) {
      g.save();
      const spill = g.createRadialGradient(cx, botY + 3, 2, cx, botY + 3, lw * rad);
      spill.addColorStop(0, `rgba(140,190,255,${a * open})`);
      spill.addColorStop(1, "rgba(140,190,255,0)");
      g.translate(cx, botY + 3);
      g.scale(1, 0.22);
      g.translate(-cx, -(botY + 3));
      g.fillStyle = spill;
      g.fillRect(cx - lw * (rad + 0.2), botY + 3 - lw * (rad + 0.2), lw * (rad + 0.2) * 2, lw * (rad + 0.2) * 2);
      g.restore();
    }
  }
}
// Foot lines on the road: the deck's top rim is ROAD_Y + 6 and the
// ground monsters' sprite feet land at ROAD_Y + 2..10, so the tower
// base and the elf's boots share the monsters' standing line.
const TOWER_BASE_Y = ROAD_Y + 12;
const ELF_H = 124;
const ELF_FEET_Y = 343;
// Pet moon-rune circle centre on the road, beside the elf.
const PET_RUNE_X = 130;
const PET_RUNE_Y = 350;
// Boots centre / foot line inside the registered side-view elf frames.
const ELF_FEET_FRAC_X = 0.33;
const ELF_FEET_FRAC_Y = 0.996;

// The pet slot: a glowing moon-rune circle inlaid FLAT in the road
// stones beside the elf — two rune rings in ground perspective with
// slowly turning rune ticks and a paw print at the centre (the
// reserved pet mark). It pulses gently so it reads as inlaid light,
// not a sticker.
function drawPetRune(g: CanvasRenderingContext2D, now: number) {
  const cx = PET_RUNE_X;
  const cy = PET_RUNE_Y;
  const rx = 27;
  const pulse = 0.82 + Math.sin(now / 620) * 0.18;
  // Soft light pooled on the stones around the circle.
  g.save();
  g.translate(cx, cy);
  g.scale(1, 0.3);
  g.translate(-cx, -cy);
  const glow = g.createRadialGradient(cx, cy, 2, cx, cy, rx * 1.5);
  glow.addColorStop(0, `rgba(125,211,252,${0.2 * pulse})`);
  glow.addColorStop(1, "rgba(125,211,252,0)");
  g.fillStyle = glow;
  g.fillRect(cx - rx * 1.6, cy - rx * 1.6, rx * 3.2, rx * 3.2);
  g.restore();
  // The rings + ticks, squashed into ground perspective.
  g.save();
  g.translate(cx, cy);
  g.scale(1, 0.3);
  g.strokeStyle = `rgba(147,224,255,${0.85 * pulse})`;
  g.shadowColor = "rgba(125,211,252,0.9)";
  g.shadowBlur = 7;
  g.lineWidth = 2.2;
  g.beginPath();
  g.arc(0, 0, rx, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 1.3;
  g.beginPath();
  g.arc(0, 0, rx * 0.72, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 1.6;
  const off = now / 9000;
  for (let i = 0; i < 12; i++) {
    const a = off + (i * Math.PI) / 6;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    g.beginPath();
    g.moveTo(c * rx * 0.78, sn * rx * 0.78);
    g.lineTo(c * rx * 0.94, sn * rx * 0.94);
    g.stroke();
  }
  g.restore();
  // Paw print at the centre, drawn unsquashed so it reads clearly:
  // one pad, four toes.
  g.save();
  g.fillStyle = `rgba(191,239,255,${0.9 * pulse})`;
  g.shadowColor = "rgba(125,211,252,0.95)";
  g.shadowBlur = 6;
  g.beginPath();
  g.ellipse(cx, cy + 2.5, 4.6, 3.4, 0, 0, Math.PI * 2);
  g.fill();
  for (const [tx, ty] of [
    [-6.4, -2.2],
    [-2.2, -4.2],
    [2.2, -4.2],
    [6.4, -2.2],
  ] as const) {
    g.beginPath();
    g.ellipse(cx + tx, cy + ty, 1.9, 2.5, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

function drawTower(g: CanvasRenderingContext2D, s: BattleState, now: number) {
  const x = TOWER_X;
  // Contact shadow pooled on the road under the tower's foot, so the
  // base sits IN the road's light with its stones flat on the deck.
  g.save();
  g.translate(52, TOWER_BASE_Y + 3);
  g.scale(1, 0.1);
  g.translate(-52, -(TOWER_BASE_Y + 3));
  const tShadow = g.createRadialGradient(52, TOWER_BASE_Y + 3, 6, 52, TOWER_BASE_Y + 3, 95);
  tShadow.addColorStop(0, "rgba(2,6,18,0.55)");
  tShadow.addColorStop(1, "rgba(2,6,18,0)");
  g.fillStyle = tShadow;
  g.fillRect(-45, TOWER_BASE_Y - 92, 195, 190);
  g.restore();
  // The complete tall tower, base flat on the road surface.
  const tower = spriteImage(TOWER_TALL_URL);
  if (imgReady(tower)) {
    const th = TOWER_W * (tower.naturalHeight / tower.naturalWidth);
    const top = TOWER_BASE_Y - th;
    g.drawImage(tower, TOWER_X0, top, TOWER_W, th);
    if (s.towerFlash > 0) {
      g.save();
      g.globalAlpha = 0.55;
      g.filter = "brightness(1.8) saturate(2.4) hue-rotate(-50deg)";
      g.drawImage(tower, TOWER_X0, top, TOWER_W, th);
      g.restore();
    }
    // The big door's leaves are code-drawn over the artwork's
    // empty arch (never baked into the sprite) so they can swing.
    drawTowerDoor(g, s, top, th, now);
  }
  // Pet moon-rune circle on the road beside the elf, then her own
  // contact shadow on the stones she stands on.
  drawPetRune(g, now);
  g.save();
  g.fillStyle = "rgba(3,6,16,0.34)";
  g.beginPath();
  g.ellipse(x + 8, ELF_FEET_Y + 3, 32, 5.5, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // Side profile, feet planted on the road stones: she never leans,
  // bobs or shifts. An attack (the engine restarts elfAttackT on the
  // exact frame a shot leaves) swings only her staff arm, through the
  // masked blend built above: the swing mix eases in over the first
  // 0.09s, holds briefly, then eases back out by 0.3s — and at every
  // instant there is exactly ONE body on screen, the idle frame, with
  // the raised-arm pose blended in only inside the arm mask. If the
  // mask cannot be built, the whole frame swaps at the swing's
  // midpoint instead: still never two bodies at once.
  const idle = spriteImage(ELF_SIDE_URL);
  const cast = spriteImage(ELF_SIDE_CAST_URL);
  if (imgReady(idle)) {
    const w = ELF_H * (idle.naturalWidth / idle.naturalHeight);
    const dx = x - ELF_FEET_FRAC_X * w;
    const dy = ELF_FEET_Y - ELF_FEET_FRAC_Y * ELF_H;
    const t = s.elfAttackT;
    let mix = 0;
    if (t < 0.3) {
      mix = t < 0.09 ? smooth01(t / 0.09) : t < 0.18 ? 1 : 1 - smooth01((t - 0.18) / 0.12);
    }
    if (mix <= 0 || !imgReady(cast)) {
      g.drawImage(idle, dx, dy, w, ELF_H);
    } else {
      const mask = getElfMask(idle, cast);
      const ax = mask ? getElfBlendCanvas("a", idle.naturalWidth, idle.naturalHeight).getContext("2d") : null;
      const bx = mask ? getElfBlendCanvas("b", idle.naturalWidth, idle.naturalHeight).getContext("2d") : null;
      if (mask && ax && bx) {
        const W0 = idle.naturalWidth;
        const H0 = idle.naturalHeight;
        // Casting frame, pre-scaled by the swing mix.
        bx.clearRect(0, 0, W0, H0);
        bx.globalCompositeOperation = "source-over";
        bx.globalAlpha = mix;
        bx.drawImage(cast, 0, 0);
        bx.globalAlpha = 1;
        // Idle frame erased through mask × mix, laid over the casting
        // frame: inside the mask the two arm poses crossfade, outside
        // it the idle frame is untouched.
        ax.clearRect(0, 0, W0, H0);
        ax.globalCompositeOperation = "source-over";
        ax.globalAlpha = 1;
        ax.drawImage(idle, 0, 0);
        ax.globalCompositeOperation = "destination-out";
        ax.globalAlpha = mix;
        ax.drawImage(mask, 0, 0);
        ax.globalCompositeOperation = "destination-over";
        ax.globalAlpha = 1;
        ax.drawImage(getElfBlendCanvas("b", W0, H0), 0, 0);
        ax.globalCompositeOperation = "source-over";
        g.drawImage(getElfBlendCanvas("a", W0, H0), dx, dy, w, ELF_H);
      } else {
        g.drawImage(mix >= 0.5 ? cast : idle, dx, dy, w, ELF_H);
      }
    }
  }

  // Tower HP lives only in the top-left shield plaque of the HUD
  // (reference-image layout) — nothing at the tower base draws a
  // second HP readout here.
}

// Display height of each monster sprite, as a multiple of its hit radius
// (the sprites are tall character art, so they stand well above the
// radius the old vector figures used). The three 小怪 (bat / thrower /
// spider) are drawn noticeably smaller than the rest; 普通 / 精英 / Boss
// keep their size.
const SPRITE_H: Record<string, number> = {
  bat: 3.0,
  spider: 2.6,
  thrower: 2.95,
  skeleton: 3.5,
  zombie: 3.5,
  archer: 3.5,
  cultist: 3.5,
  gargoyle: 3.4,
  werewolf: 3.2,
  vampire: 3.5,
  necromancer: 3.5,
  knight: 3.5,
  banshee: 3.5,
  boss: 3.3,
};

function drawMonster(g: CanvasRenderingContext2D, m: Monster, now: number) {
  const frozen = m.freeze > 0 || m.stun > 0;
  // --- Pose frame for this instant, drawn as ONE sprite, never a
  // blend: each pose frame is an independent painting of the monster
  // (measured: they differ across the whole canvas, not just in the
  // moving limb), so crossfading two frames would show a double body
  // — a ghost. Instead the swaps are timed to the extremes of the
  // stride / flap cycle, where the pose changes anyway, and the
  // smoothness comes from the body's continuous sinusoidal motion
  // below, the distance-driven walkPhase and the engine's fixed
  // substeps. The bat alternates its wings-up / wings-down artwork on
  // a fast flap clock, each frame anchored on its own body centre so
  // the body stays put while the wings sweep; the spider, skeleton
  // and zombie alternate two stride frames in step with walkPhase;
  // the thrower shows its throw-release frame for the whole attack
  // window the engine opens when the bone leaves its hand.
  let url = SPRITE_URLS[m.type];
  let anchor: { ax: number; ay: number } | null = null;
  if (m.type === "bat") {
    if (Math.sin(now / 85 + m.walkPhase * 2.2) < 0) {
      url = BAT_DOWN_URL;
      anchor = { ax: 0.32, ay: 0.31 };
    } else {
      anchor = { ax: 0.34, ay: 0.71 };
    }
  } else if (m.type === "thrower" && m.attackT > 0.02) {
    url = THROWER_THROW_URL;
  } else if (!frozen && WALK_FRAME_B[m.type]) {
    const stride =
      m.type === "spider"
        ? Math.floor((m.walkPhase * 1.7) / Math.PI) % 2
        : Math.floor(m.walkPhase / Math.PI) % 2;
    if (stride === 1) url = WALK_FRAME_B[m.type];
  }
  const img = url ? spriteImage(url) : null;
  const hasSprite = !!img && imgReady(img);
  let dispW = m.r * 2;
  let dispH = m.r * 2;
  if (hasSprite) {
    dispH = m.r * (SPRITE_H[m.type] ?? 3.4);
    dispW = dispH * (img.naturalWidth / img.naturalHeight);
  }
  // Sprite's top edge relative to the monster's anchor point: ground
  // units stand with the sprite's bottom just below the ground point,
  // flyers are centre-anchored — except the bat, whose draw offset
  // follows its per-frame body anchor.
  let topOff = m.fly ? -dispH / 2 : m.r + 12 - dispH;
  let leftOff = -dispW / 2;
  if (anchor) {
    leftOff = -anchor.ax * dispW;
    topOff = -anchor.ay * dispH;
  }

  // Contact shadow (battle-page polish): a soft dark ellipse pooled
  // at the feet — on the deck for ground units, on the road under
  // flyers — so every monster is visibly grounded and lifts off the
  // deepened backdrop instead of hovering on it.
  {
    const shY = m.fly ? ROAD_Y + 16 : m.y + m.r + 11;
    const shW = dispW * (m.fly ? 0.30 : 0.38);
    const shA = m.fly ? 0.20 : 0.34;
    const shGrad = g.createRadialGradient(m.x, shY, 1, m.x, shY, shW);
    shGrad.addColorStop(0, `rgba(3,6,16,${shA})`);
    shGrad.addColorStop(1, "rgba(3,6,16,0)");
    g.fillStyle = shGrad;
    g.beginPath();
    g.ellipse(m.x, shY, shW, shW * 0.26, 0, 0, Math.PI * 2);
    g.fill();
  }

  g.save();
  // --- Body motion layered under the pose frames, shaped per body
  // type: a two-beat step bob + sway for walkers, a gallop bounce for
  // the white wolf, a heavy side-to-side lumber for the zombie, slow
  // heavy steps for the armoured brutes, and a glide pulse for the
  // banshee. walkPhase advances with distance travelled (engine), so
  // each stride matches the monster's own speed. Frozen / rooted
  // monsters hang still.
  const ph = m.walkPhase;
  let bobY = 0;
  let sway = 0;
  let stretchX = 1;
  let flyBob = 0;
  let flap = 1;
  if (m.fly) {
    if (m.type === "bat") {
      // The flap lives in the two wing frames now; the body only rides
      // a gentle counter-bob, heaviest just after each downstroke.
      flyBob = Math.sin(now / 85 + ph * 2.2 - 0.9) * 2.2;
    } else {
      flyBob = Math.sin(now / 430 + ph) * 6;
      flap = 1 + Math.sin(now / 300 + ph) * 0.03;
      sway = Math.sin(now / 620 + ph) * 0.045;
    }
  } else if (!frozen) {
    if (m.type === "spider") {
      // Stride frames carry the leg work; the body just skims low.
      bobY = -Math.abs(Math.sin(ph * 1.7)) * 0.8;
      sway = Math.sin(ph * 1.7) * 0.02;
    } else if (m.type === "zombie") {
      bobY = -Math.abs(Math.sin(ph)) * 2;
      sway = Math.sin(ph) * 0.07;
    } else if (m.type === "werewolf") {
      bobY = -Math.abs(Math.sin(ph)) * 4.5;
      sway = Math.sin(ph) * 0.03;
      stretchX = 1 + Math.sin(ph) * 0.05;
    } else if (m.type === "gargoyle" || m.type === "knight" || m.type === "boss") {
      bobY = -Math.abs(Math.sin(ph)) * 1.4;
      sway = Math.sin(ph) * 0.016;
    } else {
      bobY = -Math.abs(Math.sin(ph)) * 2.6;
      sway = Math.sin(ph) * 0.028 - 0.018; // slight forward lean into the walk
    }
  }
  // --- Attack pose, driven by the engine's attackT so it lands on the
  // same frame as the hit / projectile: melee lunges at the tower, the
  // archer draws back then snaps forward as the shot leaves, casters
  // rear up and swell as the spell goes out. (The thrower's attack is
  // its throw-release frame above, not a body transform.)
  let atkDx = 0;
  let atkDy = 0;
  let atkRot = 0;
  let atkScale = 1;
  if (m.attackT > 0 && m.attackDur > 0) {
    const p = 1 - m.attackT / m.attackDur;
    const pulse = Math.sin(p * Math.PI);
    if (m.kind === "近战" || m.type === "boss") {
      atkDx = -pulse * (m.type === "boss" ? 13 : 17);
      atkRot = -pulse * 0.11;
    } else if (m.type === "thrower") {
      // The throw-release frame carries the motion; the body only
      // leans a touch into the follow-through.
      atkDx = -pulse * 3;
    } else if (m.type === "archer") {
      if (p < 0.4) {
        const k = p / 0.4;
        atkRot = 0.15 * k;
        atkDx = 3.5 * k;
      } else {
        const k = (p - 0.4) / 0.6;
        atkRot = 0.15 - 0.27 * k;
        atkDx = 3.5 - 8 * k;
      }
    } else {
      atkScale = 1 + pulse * 0.07;
      atkDy = -pulse * 3.5;
      atkRot = -pulse * 0.05;
    }
  } else if (
    m.kind === "近战" &&
    m.tier !== "Boss" &&
    !frozen &&
    m.x <= m.stopX + 3 &&
    m.attackCool < 0.5
  ) {
    // Melee wind-up: a melee monster dies on its one tower hit, so the
    // lunge is played in the last half-second of its attack cooldown —
    // ground monsters crouch and coil, the bat tips into a dive — and
    // the bite then reads as a pounce, not a teleport.
    const wp = 1 - m.attackCool / 0.5;
    if (m.fly) {
      atkDx = -wp * wp * 15;
      atkDy = wp * wp * 12;
      atkRot = -wp * wp * 0.16;
    } else {
      atkDx = -wp * wp * 11;
      atkRot = -wp * wp * 0.1;
      atkDy = wp * wp * 2;
    }
  }
  g.translate(m.x + atkDx, m.y + flyBob + bobY + atkDy);
  g.rotate(sway + atkRot);
  g.scale(stretchX * atkScale, flap * atkScale);
  if (hasSprite) {
    if (m.hitFlash > 0) g.filter = "brightness(2.4) saturate(0.35)";
    g.drawImage(img, leftOff, topOff, dispW, dispH);
    if (m.hitFlash > 0) g.filter = "none";
  } else {
    g.fillStyle = m.color;
    g.beginPath();
    g.arc(0, 0, m.r, 0, Math.PI * 2);
    g.fill();
  }
  if (frozen) {
    g.fillStyle = "rgba(165,243,252,0.45)";
    rr(g, leftOff - 3, topOff - 3, dispW + 6, dispH + 6, 8);
    g.fill();
  }
  if (m.burnTime > 0) {
    g.fillStyle = "rgba(249,115,22,0.75)";
    g.beginPath();
    g.arc(-dispW * 0.25, topOff + 6 + Math.sin(now / 90) * 2, 5, 0, Math.PI * 2);
    g.arc(dispW * 0.2, topOff + 10, 4, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();

  // HP / shield bars, above the sprite's head
  const bw = Math.max(36, m.r * 2);
  const bx = m.x - bw / 2;
  const by = m.y + topOff - 12;
  if (m.maxShield > 0) {
    g.fillStyle = "rgba(0,0,0,0.55)";
    g.fillRect(bx, by - 7, bw, 5);
    g.fillStyle = "#93c5fd";
    g.fillRect(bx, by - 7, bw * Math.max(0, m.shield / m.maxShield), 5);
  }
  g.fillStyle = "rgba(0,0,0,0.55)";
  g.fillRect(bx, by, bw, 6);
  g.fillStyle = m.tier === "Boss" ? "#ef4444" : "#f87171";
  g.fillRect(bx, by, bw * Math.max(0, m.hp / m.maxHp), 6);
  if (m.tier === "精英" || m.tier === "Boss") {
    g.fillStyle = "#fff";
    g.font = "11px system-ui, sans-serif";
    g.textAlign = "center";
    g.fillText(m.name, m.x, by - 12);
  }
  // Buff badges above the HP bar (late-game monster buffs): +% HP in
  // red, control resistance in violet, full immunity as its own tag,
  // and an active shred shown so players can see their control cards
  // biting into the resistance.
  const badges: { text: string; color: string }[] = [];
  if (m.buffHpPct >= 10) badges.push({ text: `♥+${m.buffHpPct}%`, color: "#fda4af" });
  if (m.ctrlImmune) badges.push({ text: "控制免疫", color: "#c4b5fd" });
  else if (m.ctrlResist > 0) badges.push({ text: `抗控${m.ctrlResist}%`, color: "#c4b5fd" });
  if (m.resistShred > 0 && !m.ctrlImmune) badges.push({ text: `削抗-${m.resistShred}%`, color: "#67e8f9" });
  if (m.aaResist >= 20) badges.push({ text: `平A减伤${m.aaResist}%`, color: "#fcd34d" });
  if (m.poisonStacks > 0) badges.push({ text: `毒×${m.poisonStacks}`, color: "#bef264" });
  if (m.vulnT > 0 && m.vulnPct > 0) badges.push({ text: `易伤+${Math.round(m.vulnPct * 100)}%`, color: "#fcd34d" });
  if (badges.length) {
    g.font = "bold 9px system-ui, sans-serif";
    g.textAlign = "center";
    const totalW = badges.reduce((sum, b) => sum + g.measureText(b.text).width + 10, -4);
    let cx = m.x - totalW / 2;
    const badgeY = by - (m.maxShield > 0 ? 22 : 15);
    for (const b of badges) {
      const w = g.measureText(b.text).width + 6;
      g.fillStyle = "rgba(5,6,18,0.72)";
      g.beginPath();
      g.roundRect(cx, badgeY - 8, w, 11, 3);
      g.fill();
      g.fillStyle = b.color;
      g.fillText(b.text, cx + w / 2, badgeY + 1);
      cx += w + 4;
    }
  }
  // Hard-control countdown above the head: the player can see exactly
  // how long the chain still holds this monster.
  const ctrlLeft = Math.max(m.freeze, m.root, m.stun);
  if (ctrlLeft > 0) {
    g.font = "bold 10px system-ui, sans-serif";
    g.textAlign = "center";
    g.fillStyle = "rgba(5,6,18,0.72)";
    const label = `⛓ 受控 ${ctrlLeft.toFixed(1)}s`;
    const w = g.measureText(label).width + 8;
    const cy = by - (m.maxShield > 0 ? 38 : 31) - (badges.length ? 13 : 0);
    g.beginPath();
    g.roundRect(m.x - w / 2, cy - 9, w, 13, 4);
    g.fill();
    g.fillStyle = "#a5f3fc";
    g.fillText(label, m.x, cy + 2);
  }
}
