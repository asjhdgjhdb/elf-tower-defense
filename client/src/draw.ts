// Canvas rendering for the battle: painted gothic background, the
// moonlight elf mage (A 月光精灵法师） standing ON the cobblestone
// road beside the tall moonstone tower at the left edge — the same
// road surface the monsters walk, exactly as in the user's
// reference image — and every monster drawn from the actual
// model-sheet artwork the user selected (see ./sprites.ts) — no
// hand-drawn approximations. The elf is a strict side profile and
// attacks by blending to a registered casting frame in which only
// her staff arm moves — her body never leans or shifts.

import {
ARROWRAIN_DUR,
FX_SCALE,
BATTLE_VIEW_H,
BATTLE_VIEW_W,
BATTLE_VIEW_X,
BATTLE_VIEW_Y,
DRAGON_CIRCLE_PERIOD,
DRAGON_CIRCLE_RX,
DRAGON_CIRCLE_RY,
DRAGON_CIRCLE_X,
DRAGON_CIRCLE_Y,
DRAGON_DUR,
DRAGON_ENTRANCE_T,
DRAGON_HEAD_X,
DRAGON_HEAD_Y,
DRAGON_IGNITE_T,
DRAGON_PUSH_T,
DRAGON_SWOOP_T,
DRAGON_SWEEP_A0,
DRAGON_SWEEP_A1,
DRAGON_SWEEP_T,
dragonFlameLength,
ARROWRAIN_FIRST_LAUNCH_T,
ARROWRAIN_FLIGHT_T,
ARROWRAIN_INTERVAL_T,
PIERCE_DRAW_T,
PIERCE_NOCK_FWD,
PIERCE_PULL,
PIERCE_STAGGER_T,
PIERCE_TRAVEL_T,
pierceLaunchT,
DOOM_CHARGE_T,
DOOM_DUR,
DOOM_TRAVEL_T,
FIREBALL_FLY_T,
FIREBALL_LAUNCH_T,
METEOR_FALLS,
METEOR_IMPACT_XS,
ROAD_Y,
TOWER_X,
PET_X,
PET_Y,
entrancePose,
W,
type BattleState,
type DemonGear,
type Effect,
type Monster,
} from "./engine";
import {
ELF_SIDE_CAST_URL,
ELF_SIDE_URL,
TOWER_TALL_URL,
} from "./sprites";
import { FX_URLS } from "./fxSprites";
import { drawDragonRig } from "./dragonRig";
import { cachedImage } from "./imgQueue";
import {
drawGeminiEffect,
drawGeminiZone,
} from "./geminiFx";
import { drawFlowingWaveSprite, drawLegendaryDimming, drawStretchedChain } from "./fxFlow";
import {
drawFlameEruption,
drawFlameJet,
drawFlamePlume,
drawTrueFlameBall,
drawTrueFlameBlast,
drawTrueFlameWake,
drawTrueMeteorFall,
} from "./flameFx";
import { drawNormalEffect, drawNormalTornadoes, drawNormalZone } from "./normalFx";
import { SKILL_ART } from "./cardArt";
import {
drawCartoonBackground,
drawCartoonDemon,
drawCartoonDragon,
drawCartoonEffect,
drawCartoonElf,
drawCartoonMonster,
drawCartoonMonsterPortrait,
drawCartoonPet,
drawCartoonProjectile,
drawCartoonRoots,
drawCartoonTower,
drawTowerDoorwayOverlay,
drawCartoonVineFront,
drawCartoonZone,
} from "./cartoon";
// 改风格前旧绘制（路面/藤笼前层/根须/恶魔齿轮贴图版）保留作回退，
// 当前由 cartoon.ts 接管，不再调用。
void drawVineCageFront;
void rr;
void flameProfile;
void drawMonsterRoots;
void drawDemonGears;


// All battle imagery shares the global load queue cache
// (imgQueue.ts). Nothing loads at module import any more: the old
// warm-everything-on-load loop fetched ~9 MB of monster/tower
// sprites (including two terrace paintings nothing draws) on the
// LOGIN screen, competing with the hero art — a main reason entry
// kept getting slower and pieces went missing (2026-12-15).
function spriteImage(url: string): HTMLImageElement {
  return cachedImage(url);
}

function imgReady(img: HTMLImageElement): boolean {
  return img.complete && img.naturalWidth > 0;
}

/**
 * Load the always-on battle sprites at core priority: tower, the
 * elf pair, and ONLY the monster types this fight actually spawns
 * (plus their walk/flap/throw frames). Battle.tsx calls this on
 * entry and gates the fight on it together with the deck effects,
 * so the field is complete when the fight starts without dragging
 * the whole monster roster into every level.
 */
export function warmBattleSprites(monsterTypes: string[]): Promise<void> {
  // B 卡通夸张风（2026-12-17）：高塔/主角/怪物全部代码绘制，
  // 没有贴图需要预载，开战即完整。
  void monsterTypes;
  return Promise.resolve();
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
  // FX_SCALE (engine.ts): card-effect subjects grow about their
  // anchor to keep their tuned on-screen size at the widened
  // camera. Span-derived widths (fxBolt) divide it back out.
  w = w * FX_SCALE;
  h = h * FX_SCALE;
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
  return fxSprite(g, name, cx, bottomY - (h * FX_SCALE) / 2, w, h, alpha, rot);
}

// A soft radial glow disc in a card's element colour, used under the
// sprite as light spill on the road.
function fxGlow(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number, squash = 1) {
  r = r * FX_SCALE;
  g.save();
  g.translate(x, y);
  g.scale(1, squash);
  const grad = g.createRadialGradient(0, 0, 1, 0, 0, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, color.length === 7 && color.startsWith("#") ? color + "00" : color);
  g.globalAlpha = alpha;
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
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
  r = r * FX_SCALE;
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
    g.arc(px, py, (2.6 - lp * 1.5) * FX_SCALE * (0.7 + fxHash(sd + 2) * 0.6), 0, Math.PI * 2);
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
  power = power * FX_SCALE;
  size = size * FX_SCALE;
  const T = 0.62; // shard flight time in the same units as p's span
  const t = p * T;
  g.save();
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const sd = seed + i * 9.17;
    const ang = fxHash(sd) * Math.PI * 2 - up * Math.PI * (0.4 + fxHash(sd + 1) * 0.6);
    const spd = power * (0.35 + fxHash(sd + 2) * 0.85);
    const sx = x + Math.cos(ang) * spd * t;
    const sy = y + Math.sin(ang) * spd * t + 300 * FX_SCALE * t * t;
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
  r = r * FX_SCALE;
  rise = rise * FX_SCALE;
  g.save();
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const sd = seed + i * 6.53;
    const lp = (p + fxHash(sd + 3) * 0.4) % 1;
    const px = x + (fxHash(sd) - 0.5) * r * 1.8 + Math.sin(lp * 5 + sd) * 8 * FX_SCALE * lp;
    const py = y - lp * rise * (0.6 + fxHash(sd + 1) * 0.7);
    g.globalAlpha = (1 - lp) * 0.65 * Math.min(1, p * 5);
    g.beginPath();
    g.arc(px, py, (1.1 + fxHash(sd + 2) * 1.8 + lp * 1.2) * FX_SCALE, 0, Math.PI * 2);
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
  r = r * FX_SCALE;
  width = width * FX_SCALE;
  const e = 1 - (1 - p) * (1 - p);
  g.save();
  g.globalAlpha = (1 - p) * 0.85;
  g.strokeStyle = color;
  g.lineWidth = Math.max(0.6, width * (1 - p * 0.7));
  g.beginPath();
  g.ellipse(x, y, r * e, r * e * 0.18, 0, 0, Math.PI * 2);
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
  w = w * FX_SCALE;
  h = h * FX_SCALE;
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

// 月光藤蔓 foreground cage (user 2026-12-14): the vines must COVER
// the monster they wrap, with the monster still visible through the
// gaps between strands — never a solid block hiding it. The raw
// vinecage artwork cannot do that on its own: measured on the PNG,
// its centre is ~100% opaque (the pale glow fills every gap), so
// drawing it over a monster would erase the monster. This builds a
// luminance-keyed copy once: only the brightest vine strands
// survive. The key threshold eases toward the top of the cage
// (140 at the crown → 170 at the base, ramp to 225): the upper
// vines are thinner and dimmer in the artwork, and at a flat
// 170→230 key a flyer caught up there had only ~17% of its pixels
// under a front strand — the cage read as behind it, not around
// it. Measured with the gradient key (+ the mirrored upper pass in
// drawVineCageFront when a flyer is inside), a banshee/bat in the
// cage has roughly a third of its pixels under a strand and the
// rest clear through the gaps; a ground skeleton at cage centre
// stays majority-visible the same way. The glow between strands
// keys out to transparent, and the bright
// burst in the lower third is faded down so it cannot plaster over
// the monster's feet. The keyed copy is drawn OVER the monsters (see
// drawVineCageFront); the full artwork stays behind them, dimmed,
// as the cage's back wall.
let vineCageFrontCache: HTMLCanvasElement | null = null;
function vineCageFrontSprite(): HTMLCanvasElement | null {
  if (vineCageFrontCache) return vineCageFrontCache;
  const url = FX_URLS["vinecage"];
  if (!url) return null;
  const img = spriteImage(url);
  if (!imgReady(img)) return null;
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const cg = c.getContext("2d");
  if (!cg) return null;
  cg.drawImage(img, 0, 0);
  const data = cg.getImageData(0, 0, c.width, c.height);
  const px = data.data;
  for (let y = 0; y < c.height; y++) {
    // fade the ground burst (lower 30%, where the monster stands)
    // down to 25% so the front layer never forms a solid slab over
    // the monster's legs
    const baseFade = y > c.height * 0.7 ? 1 - 0.75 * ((y / c.height - 0.7) / 0.3) : 1;
    // key threshold: 140 at the crown easing to 170 at the base, so
    // the thinner upper vines survive to wrap flyers (see above)
    const keyLo = 140 + 30 * (y / c.height);
    for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4;
      const lum = 0.2126 * (px[i] ?? 0) + 0.7152 * (px[i + 1] ?? 0) + 0.0722 * (px[i + 2] ?? 0);
      const key = Math.min(1, Math.max(0, (lum - keyLo) / (225 - keyLo)));
      px[i + 3] = (px[i + 3] ?? 0) * Math.pow(key, 1.3) * baseFade;
    }
  }
  cg.putImageData(data, 0, 0);
  vineCageFrontCache = c;
  return c;
}

// 世界树根须 keyed root artwork (user 2026-12-14: 特效重叠，删重叠
// 层，只留逐怪根须捆绑一层）. The binding is ONE layer per monster —
// the roots artwork itself, nothing drawn over or under it: the
// code-drawn coiling strands / leaves / dirt clods / life-light dot
// that used to ride on top of the sprite (the same 贴图+代码双层 the
// user had removed from 月光藤蔓/圣光锁链/奥术箭雨） are gone. The raw
// artwork cannot be that single layer as-is: measured on the PNG its
// centre is ~88% opaque (green-gold glow fills every gap between
// roots), so drawn over a monster it would bury it. This builds a
// keyed copy once: warm bark and the gold runes on the roots keep
// their alpha, dark bark keeps its alpha, and the saturated
// green/gold GLOW between the strands is faded out — the roots cross
// in front of the body and the monster shows through the gaps.
// (Offline check at game geometry: centre mean alpha ~0.55, about
// half the centre pixels under a strand, the rest clear.)
let rootsKeyedCache: HTMLCanvasElement | null = null;
function rootsKeyedSprite(): HTMLCanvasElement | null {
  if (rootsKeyedCache) return rootsKeyedCache;
  const url = FX_URLS["roots"];
  if (!url) return null;
  const img = spriteImage(url);
  if (!imgReady(img)) return null;
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const cg = c.getContext("2d");
  if (!cg) return null;
  cg.drawImage(img, 0, 0);
  const data = cg.getImageData(0, 0, c.width, c.height);
  const px = data.data;
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i] ?? 0;
    const gCh = px[i + 1] ?? 0;
    const b = px[i + 2] ?? 0;
    const lum = 0.2126 * r + 0.7152 * gCh + 0.0722 * b;
    const mx = Math.max(r, gCh, b);
    const sat = (mx - Math.min(r, gCh, b)) / Math.max(1, mx);
    // what a root pixel looks like: warm (brown bark, r well above b),
    // dark (shadowed bark), or a bright gold rune carved in the bark
    const warm = clamp01((r - b + 25) / 80);
    const dark = clamp01((100 - lum) / 80);
    const rune = clamp01((r - 150) / 80) * clamp01((gCh - 110) / 80) * clamp01((150 - b) / 80);
    // what the glow fill looks like: bright + saturated, or green-dominant
    const glow = clamp01((lum - 90) / 110) * clamp01((sat - 0.25) / 0.45);
    const green = clamp01((gCh - Math.max(r, b) - 5) / 55);
    const keep =
      Math.max(warm, dark, rune) * (1 - 0.75 * glow * (1 - rune)) * (1 - 0.8 * green * (1 - rune)) + 0.04;
    px[i + 3] = (px[i + 3] ?? 0) * clamp01(keep);
  }
  cg.putImageData(data, 0, 0);
  rootsKeyedCache = c;
  return c;
}

// Looping flame tongues over (x, y) — TRUE particle fire
// (2026-12-14, user: 所有火焰不许贴图切片冒充）: each tongue is
// dozens of particles born at the base, rising on buoyancy,
// curling as they climb and cooling out at the tip (flameFx
// drawFlamePlume). Used for burning ground, the hell gate's base
// fire and every other standing burn.
function fxFlames(g: CanvasRenderingContext2D, x: number, y: number, r: number, now: number, alpha: number, count = 8) {
  drawFlamePlume(g, x, y, {
    width: r * 1.55,
    height: r * 1.05,
    time: now / 1000,
    seed: x * 0.37 + y * 0.11,
    alpha,
    count: Math.max(30, count * 13),
  });
}

// Embers / sparks rising and guttering out above (x, y), looping.
function fxEmbers(g: CanvasRenderingContext2D, x: number, y: number, r: number, now: number, alpha: number, color = "#e07b2e", count = 14) {
  r = r * FX_SCALE;
  g.save();
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const seed = x * 0.53 + i * 7.9;
    const ph = (now / (950 + fxHash(seed) * 750) + fxHash(seed + 3)) % 1;
    const ex = x + (fxHash(seed + 1) - 0.5) * r * 1.7 + Math.sin(now / 320 + i * 1.7) * 7 * FX_SCALE * ph;
    const ey = y + 2 - ph * r * 1.2;
    g.globalAlpha = alpha * (1 - ph) * (0.55 + 0.45 * Math.sin(now / 90 + i * 3.1));
    g.beginPath();
    g.arc(ex, ey, (1.3 + fxHash(seed + 2) * 1.6) * FX_SCALE, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// Slow dust motes drifting down through a field, twinkling as they go
// (eclipse star dust, portal fallout).
function fxMotes(g: CanvasRenderingContext2D, x: number, y: number, r: number, now: number, alpha: number, color: string, count = 15) {
  r = r * FX_SCALE;
  g.save();
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const seed = x * 0.41 + i * 11.3;
    const ph = (now / (2800 + fxHash(seed) * 2000) + fxHash(seed + 4)) % 1;
    const mx = x + (fxHash(seed + 1) - 0.5) * r * 1.9 + Math.sin(now / 950 + i * 2.2) * 9 * FX_SCALE;
    const my = y - r * 0.9 + ph * r * 1.8;
    g.globalAlpha = alpha * Math.sin(ph * Math.PI) * (0.5 + 0.5 * Math.abs(Math.sin(now / 260 + i * 1.9)));
    g.beginPath();
    g.arc(mx, my, (1.2 + fxHash(seed + 2) * 1.7) * FX_SCALE, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// 奥术箭雨 GROUND only (reworked 2026-12-15 — user: 奥数箭雨只需
// 改地面特效）: the launch array, the per-arrow flight and the
// stuck-arrow dissolve above the road are untouched; what changed
// is everything ON the road. The old ground was one flat violet
// ellipse plus a star-burst sprite at each landing — a sticker.
// Now the target area is a rune array LYING on the road plane
// (squash 0.34, same perspective as every ground ring): it unfolds
// while the orb array charges, its rim runes ride the ellipse, a
// dashed inner ring counter-rotates, energy dashes flow along the
// rim, and seeded arcane cracks light up one by one as arrows
// actually land in it — the ground visibly charges with the
// volley. Each landing (in fxArrowRain below) answers on the
// ground plane too: a squashed flash pool, two expanding ellipse
// ripples, flat crack spokes, kicked-up stone shards, and a
// glowing puncture rune that lingers after the arrow dissolves,
// so the road accumulates the volley's marks instead of resetting
// between arrows.
// Detail pass (2026-12-15 — user: 地面阵法可以再细致一些，仍贴
// 路面，只改地面阵法）: an inscription band of seeded rune glyphs
// orbiting between the inner ring and the rim, 48 radial ticks, 12
// spokes with node dots tying the centre sigil to the dashed ring,
// a faint hexagram through those nodes, a second fine dashed ring
// counter-turning inside, forked branches on lit cracks, and
// seeded stone speckle pressed into the pool — every layer drawn
// in the same squashed road plane, arrows/flight/damage untouched.
function fxArrowRainGround(g: CanvasRenderingContext2D, x: number, y: number, r: number, now: number, alpha: number, ageSec: number) {
  const gy = y + 16; // road-plane centre, matching the landing band
  const squash = 0.34;
  // unfold while the orb charges (0 → first launch), hold through
  // the volley, dissolve as the last arrows land
  const unfold = smooth01(Math.min(1, ageSec / ARROWRAIN_FIRST_LAUNCH_T));
  const dissolve = ageSec > ARROWRAIN_DUR - 0.55 ? Math.max(0, 1 - (ageSec - (ARROWRAIN_DUR - 0.55)) / 0.55) : 1;
  const a = alpha * unfold * dissolve;
  if (a <= 0.01) return;
  const R = r * FX_SCALE * (0.55 + 0.45 * unfold);
  // how many arrows have landed so far drives the ground's charge:
  // pool brightens and more cracks light with every hit
  const landed = Math.max(0, Math.floor((ageSec - ARROWRAIN_FIRST_LAUNCH_T - ARROWRAIN_FLIGHT_T) / ARROWRAIN_INTERVAL_T) + 1);
  const charge = Math.min(1, landed / 14);
  // landing pulse: the whole array flares a touch on each hit
  const sinceLand = ageSec - ARROWRAIN_FIRST_LAUNCH_T - ARROWRAIN_FLIGHT_T;
  const landPulse = sinceLand >= 0 ? Math.max(0, 1 - (sinceLand % ARROWRAIN_INTERVAL_T) / 0.1) : 0;
  const breathe = 0.5 + 0.5 * Math.sin(now / 620);

  g.save();
  g.translate(x, gy);
  g.scale(1, squash);
  // light pool pooled on the stones — radial falloff, no hard edge
  const pool = g.createRadialGradient(0, 0, 1, 0, 0, R * 1.18);
  pool.addColorStop(0, `rgba(167,139,250,${a * (0.16 + 0.14 * charge + 0.1 * landPulse)})`);
  pool.addColorStop(0.62, `rgba(124,58,237,${a * (0.1 + 0.08 * charge)})`);
  pool.addColorStop(1, "rgba(76,29,149,0)");
  g.fillStyle = pool;
  g.beginPath();
  g.arc(0, 0, R * 1.18, 0, Math.PI * 2);
  g.fill();
  // darkened scorch core so the array reads IN the road, not on it
  const core = g.createRadialGradient(0, 0, 1, 0, 0, R * 0.72);
  core.addColorStop(0, `rgba(30,16,58,${a * 0.34})`);
  core.addColorStop(1, "rgba(30,16,58,0)");
  g.fillStyle = core;
  g.beginPath();
  g.arc(0, 0, R * 0.72, 0, Math.PI * 2);
  g.fill();

  // stone speckle pressed into the pool: seeded grit and pale
  // flecks clipped to the array, static against the road (seeded
  // by cast x, never swimming) so the glow reads as light ON
  // rough stone instead of a smooth violet disc
  g.save();
  g.beginPath();
  g.arc(0, 0, R * 0.99, 0, Math.PI * 2);
  g.clip();
  for (let i = 0; i < 80; i++) {
    const sd = x * 0.97 + i * 17.31;
    const ang = fxHash(sd) * Math.PI * 2;
    const rad = Math.sqrt(fxHash(sd + 1)) * R * 0.97;
    const sx = Math.cos(ang) * rad;
    const sy = Math.sin(ang) * rad;
    const pale = fxHash(sd + 2) > 0.72;
    g.fillStyle = pale
      ? `rgba(221,214,254,${a * (0.1 + fxHash(sd + 3) * 0.16)})`
      : `rgba(18,10,38,${a * (0.16 + fxHash(sd + 3) * 0.22)})`;
    const sz = (1 + fxHash(sd + 4) * 2.4) * FX_SCALE;
    g.fillRect(sx - sz / 2, sy - sz / 2, sz, sz * 0.7);
  }
  g.restore();

  // arcane cracks radiating across the stones: seeded jagged
  // polylines, lit in sequence as arrows land, each flickering on
  // its own phase; unlit cracks stay as faint dark seams
  for (let i = 0; i < 10; i++) {
    const sd = x * 0.41 + i * 13.73;
    const lit = i < 2 + charge * 8;
    const ang = fxHash(sd) * Math.PI * 2 + i * 0.63;
    const len = R * (0.42 + fxHash(sd + 1) * 0.5);
    const flick = lit ? 0.55 + 0.45 * Math.sin(now / (190 + fxHash(sd + 2) * 160) + sd) : 0;
    g.strokeStyle = lit ? `rgba(196,181,253,${a * (0.25 + 0.55 * flick) * (0.6 + 0.4 * charge)})` : `rgba(46,26,84,${a * 0.5})`;
    g.lineWidth = (lit ? 2.6 : 2) * FX_SCALE;
    g.beginPath();
    let px = Math.cos(ang) * R * 0.1;
    let py = Math.sin(ang) * R * 0.1;
    g.moveTo(px, py);
    const steps = 4;
    for (let sIdx = 1; sIdx <= steps; sIdx++) {
      const f = sIdx / steps;
      const wob = (fxHash(sd + sIdx * 3.1) - 0.5) * 0.34;
      px = Math.cos(ang + wob) * (R * 0.1 + len * f);
      py = Math.sin(ang + wob) * (R * 0.1 + len * f);
      g.lineTo(px, py);
    }
    g.stroke();
    if (lit) {
      // forked branch off the crack's waist, thinner and dimmer —
      // real fractures split, drawn lines do not
      const forkDir = fxHash(sd + 5) > 0.5 ? 1 : -1;
      const bx = Math.cos(ang) * (R * 0.1 + len * 0.55);
      const by = Math.sin(ang) * (R * 0.1 + len * 0.55);
      g.strokeStyle = `rgba(196,181,253,${a * (0.16 + 0.34 * flick) * (0.6 + 0.4 * charge)})`;
      g.lineWidth = 1.5 * FX_SCALE;
      g.beginPath();
      g.moveTo(bx, by);
      const bang = ang + forkDir * (0.42 + fxHash(sd + 6) * 0.3);
      g.lineTo(
        bx + Math.cos(bang) * len * 0.2,
        by + Math.sin(bang) * len * 0.2,
      );
      g.lineTo(
        bx + Math.cos(bang + forkDir * 0.24) * len * 0.38,
        by + Math.sin(bang + forkDir * 0.24) * len * 0.38,
      );
      g.stroke();
    }
    if (lit && flick > 0.72) {
      // white-hot core line inside the brightest cracks
      g.strokeStyle = `rgba(245,243,255,${a * (flick - 0.72) * 1.6})`;
      g.lineWidth = FX_SCALE;
      g.stroke();
    }
  }

  // outer rim: bright edge + soft outer halo stroke (no hard cut)
  g.strokeStyle = `rgba(139,92,246,${a * 0.22})`;
  g.lineWidth = 9 * FX_SCALE;
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = `rgba(233,213,255,${a * (0.62 + 0.3 * landPulse)})`;
  g.lineWidth = 2.4 * FX_SCALE;
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.stroke();
  // inner ring, thinner and dimmer
  g.strokeStyle = `rgba(192,132,252,${a * 0.55})`;
  g.lineWidth = 1.4 * FX_SCALE;
  g.beginPath();
  g.arc(0, 0, R * 0.84, 0, Math.PI * 2);
  g.stroke();
  // dashed ring counter-rotating against the rim runes
  g.strokeStyle = `rgba(216,180,254,${a * 0.75})`;
  g.lineWidth = 2 * FX_SCALE;
  g.setLineDash([13 * FX_SCALE, 9 * FX_SCALE]);
  g.lineDashOffset = -now / 26;
  g.beginPath();
  g.arc(0, 0, R * 0.64, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  // second fine dashed ring inside, turning against the first —
  // two counter-rotating dash layers read as mechanism, not decor
  g.strokeStyle = `rgba(196,181,253,${a * 0.5})`;
  g.lineWidth = 1.3 * FX_SCALE;
  g.setLineDash([5 * FX_SCALE, 7 * FX_SCALE]);
  g.lineDashOffset = now / 34;
  g.beginPath();
  g.arc(0, 0, R * 0.47, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  // 12 spokes tying the centre sigil to the dashed ring, node dots
  // where they cross each ring; a faint hexagram through alternate
  // outer nodes, turning with the dashed ring's drift
  const spokeRot = -now / 26000;
  g.strokeStyle = `rgba(167,139,250,${a * 0.3})`;
  g.lineWidth = FX_SCALE;
  for (let i = 0; i < 12; i++) {
    const ang = spokeRot + (i * Math.PI) / 6;
    g.beginPath();
    g.moveTo(Math.cos(ang) * R * 0.34, Math.sin(ang) * R * 0.34);
    g.lineTo(Math.cos(ang) * R * 0.64, Math.sin(ang) * R * 0.64);
    g.stroke();
  }
  g.strokeStyle = `rgba(216,180,254,${a * 0.22})`;
  for (const parity of [0, 1]) {
    g.beginPath();
    for (let k = 0; k < 3; k++) {
      const ang = spokeRot + ((parity + k * 2) * Math.PI) / 6 + Math.PI / 6;
      const px2 = Math.cos(ang) * R * 0.64;
      const py2 = Math.sin(ang) * R * 0.64;
      if (k === 0) g.moveTo(px2, py2);
      else g.lineTo(px2, py2);
    }
    g.closePath();
    g.stroke();
  }
  g.fillStyle = `rgba(237,233,254,${a * (0.55 + 0.3 * landPulse)})`;
  for (let i = 0; i < 12; i++) {
    const ang = spokeRot + (i * Math.PI) / 6;
    for (const rr of [0.47, 0.64]) {
      g.beginPath();
      g.arc(Math.cos(ang) * R * rr, Math.sin(ang) * R * rr, (rr === 0.64 ? 2.1 : 1.5) * FX_SCALE, 0, Math.PI * 2);
      g.fill();
    }
  }
  // 48 radial ticks just inside the inner ring, every fourth one
  // longer — the array's degree scale, pressed into the road
  g.strokeStyle = `rgba(216,180,254,${a * 0.42})`;
  g.lineWidth = 1.1 * FX_SCALE;
  for (let i = 0; i < 48; i++) {
    const ang = (i * Math.PI) / 24;
    const r0 = R * (i % 4 === 0 ? 0.775 : 0.8);
    g.beginPath();
    g.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
    g.lineTo(Math.cos(ang) * R * 0.84, Math.sin(ang) * R * 0.84);
    g.stroke();
  }
  // inscription band: 24 seeded rune glyphs (short stroke clusters,
  // no letterforms) riding between inner ring and rim, orbiting
  // slowly against the rim ticks; drawn in the squashed plane so
  // they lie flat on the road like everything else here
  g.strokeStyle = `rgba(237,233,254,${a * (0.5 + 0.25 * charge)})`;
  g.lineWidth = 1.2 * FX_SCALE;
  g.lineCap = "round";
  for (let i = 0; i < 24; i++) {
    const sd = i * 29.17;
    const ang = -now / 14000 + (i * Math.PI) / 12;
    g.save();
    g.translate(Math.cos(ang) * R * 0.915, Math.sin(ang) * R * 0.915);
    g.rotate(ang + Math.PI / 2);
    const gw = 3.2 * FX_SCALE;
    const gh = 5.2 * FX_SCALE;
    // vertical stem, always
    g.beginPath();
    g.moveTo(0, -gh / 2);
    g.lineTo(0, gh / 2);
    g.stroke();
    // seeded branches: top tick, mid tick, foot tick, crossbar
    if (fxHash(sd) > 0.3) {
      g.beginPath();
      g.moveTo(0, -gh / 2);
      g.lineTo(gw * (fxHash(sd + 1) > 0.5 ? 1 : -1), -gh / 2 + 2 * FX_SCALE);
      g.stroke();
    }
    if (fxHash(sd + 2) > 0.45) {
      g.beginPath();
      g.moveTo(-gw / 2, 0);
      g.lineTo(gw / 2, 0);
      g.stroke();
    }
    if (fxHash(sd + 3) > 0.35) {
      g.beginPath();
      g.moveTo(0, gh / 2);
      g.lineTo(gw * (fxHash(sd + 4) > 0.5 ? 1 : -1), gh / 2 - 2 * FX_SCALE);
      g.stroke();
    }
    if (fxHash(sd + 5) > 0.6) {
      g.beginPath();
      g.arc(0, -gh / 2 - 1.6 * FX_SCALE, FX_SCALE, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
  }
  g.lineCap = "butt";
  // energy flowing along the rim: three bright arc segments
  // chasing each other around the ellipse
  g.strokeStyle = `rgba(245,243,255,${a * (0.5 + 0.35 * breathe)})`;
  g.lineWidth = 3 * FX_SCALE;
  g.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    const start = now / 780 + (i * Math.PI * 2) / 3;
    g.beginPath();
    g.arc(0, 0, R * 0.93, start, start + 0.62);
    g.stroke();
  }
  g.lineCap = "butt";
  // rune ticks riding the rim, slowly orbiting in the road plane
  g.fillStyle = `rgba(245,243,255,${a * 0.9})`;
  for (let i = 0; i < 14; i++) {
    const ang = now / 5200 + (i * Math.PI * 2) / 14;
    const tx = Math.cos(ang) * R * 0.93;
    const ty = Math.sin(ang) * R * 0.93;
    const ts = (3.4 + (i % 2) * 1.6) * FX_SCALE;
    g.save();
    g.translate(tx, ty);
    g.rotate(ang + Math.PI / 4);
    g.fillRect(-ts / 2, -ts / 2, ts, ts);
    g.restore();
  }
  // centre sigil: a slow-turning diamond star pressed into the road
  g.strokeStyle = `rgba(221,214,254,${a * (0.45 + 0.3 * charge + 0.25 * landPulse)})`;
  g.lineWidth = 1.8 * FX_SCALE;
  for (const rot of [now / 3400, -now / 3400 + Math.PI / 4]) {
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const ang = rot + (i * Math.PI) / 2;
      const px2 = Math.cos(ang) * R * 0.3;
      const py2 = Math.sin(ang) * R * 0.3;
      if (i === 0) g.moveTo(px2, py2);
      else g.lineTo(px2, py2);
    }
    g.closePath();
    g.stroke();
  }
  // hairline ring around the sigil and a small solid core that
  // brightens as the volley charges the array
  g.strokeStyle = `rgba(221,214,254,${a * 0.4})`;
  g.lineWidth = FX_SCALE;
  g.beginPath();
  g.arc(0, 0, R * 0.36, 0, Math.PI * 2);
  g.stroke();
  const coreR = R * 0.045 * (1 + 0.35 * charge + 0.3 * landPulse);
  g.fillStyle = `rgba(245,243,255,${a * (0.55 + 0.35 * charge)})`;
  g.save();
  g.rotate(now / 3400 + Math.PI / 4);
  g.fillRect(-coreR, -coreR, coreR * 2, coreR * 2);
  g.restore();
  g.restore();

  // violet motes skimming low over the array, drifting inward —
  // the ground exhales while arrows rain into it
  g.save();
  g.fillStyle = "#ddd6fe";
  for (let i = 0; i < 12; i++) {
    const sd = x * 0.53 + i * 7.91;
    const ph = (now / (1500 + fxHash(sd) * 900) + fxHash(sd + 1)) % 1;
    const ang = fxHash(sd + 2) * Math.PI * 2 + ph * 1.4;
    const rad = R * (1.02 - ph * 0.55);
    g.globalAlpha = a * Math.sin(ph * Math.PI) * 0.65;
    g.beginPath();
    g.arc(x + Math.cos(ang) * rad, gy + Math.sin(ang) * rad * squash - ph * 13 * FX_SCALE, (1.2 + fxHash(sd + 3) * 1.5) * FX_SCALE, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// 奥术箭雨 (reworked 2026-12-14 — user: 两层特效优化成一层连贯，
// 删掉贴图那层，只留逐支箭）: ONE coherent volley and nothing else.
// The painted backdrop sprite is gone; every arrow is the
// arcane-arrow artwork itself, loosed one by one from the elf's
// staff orb on the fixed cadence engine.ts deals damage by
// (ARROWRAIN_FIRST_LAUNCH_T + i×INTERVAL, FLIGHT seconds in the
// air), riding its own true projectile parabola into its own
// landing point inside the zone, nose on the tangent. On arrival
// the arrow STICKS in the road at its landing angle, flares once,
// then dissolves into violet sparkles — the same arrow, start to
// finish, so the volley reads as one continuous action and the
// damage frame is exactly the frame an arrow visibly lands.
function fxArrowRain(g: CanvasRenderingContext2D, x: number, y: number, r: number, now: number, alpha: number, ageSec: number) {
  // ground first, so the volley sticks INTO the array, never under it
  fxArrowRainGround(g, x, y, r, now, alpha, ageSec);
  const orbX = TOWER_X + 30;
  const orbY = 248;
  // Unified arrow grammar: a small violet array blooms at the orb
  // and charges until the first launch (ARROWRAIN_FIRST_LAUNCH_T),
  // then holds — pulsing on every loose — while the volley shoots
  // out of it, dissolving once the last arrow is away.
  const chargeP = Math.min(1, ageSec / ARROWRAIN_FIRST_LAUNCH_T);
  const lastLaunch = ARROWRAIN_DUR - ARROWRAIN_FLIGHT_T;
  const arrAlpha =
    alpha *
    Math.min(1, ageSec * 5) *
    (ageSec > lastLaunch ? Math.max(0, 1 - (ageSec - lastLaunch) / 0.5) : 1);
  drawArrowArray(g, orbX, orbY, 46, smooth01(chargeP), arrAlpha, ageSec < ARROWRAIN_FIRST_LAUNCH_T, now, ARCANE_PALETTE);
  // the orb flares on every loose and smoulders between shots
  const sinceLaunch = ageSec - ARROWRAIN_FIRST_LAUNCH_T;
  const loosePulse = sinceLaunch >= 0 ? Math.max(0, 1 - (sinceLaunch % ARROWRAIN_INTERVAL_T) / 0.09) : 0;
  const stillShooting = ageSec < ARROWRAIN_DUR - ARROWRAIN_FLIGHT_T;
  fxGlow(g, orbX, orbY, 30 + loosePulse * 22, "#a78bfa", alpha * (stillShooting ? 0.3 + loosePulse * 0.5 : 0.12));
  if (loosePulse > 0.05 && stillShooting) {
    fxSprite(g, "star-burst", orbX + 10, orbY - 2, 34 + loosePulse * 26, 23 + loosePulse * 17, alpha * loosePulse * 0.85, now / 300, "lighter");
  }
  const arrowW = 114;
  const arrowH = arrowW * 0.206; // arcane-arrow.png is 640×132, tip at ~96% width
  for (let i = 0; ; i++) {
    const launch = ARROWRAIN_FIRST_LAUNCH_T + i * ARROWRAIN_INTERVAL_T;
    if (launch + ARROWRAIN_FLIGHT_T > ARROWRAIN_DUR) break;
    const seed = x * 0.29 + i * 9.17;
    const lx = x + (fxHash(seed + 1) - 0.5) * r * 1.66 * FX_SCALE;
    const ly = y + 14 + (fxHash(seed + 4) - 0.5) * 10;
    const sx = orbX + (fxHash(seed + 5) - 0.5) * 8;
    const sy = orbY + (fxHash(seed + 6) - 0.5) * 8;
    const dist = Math.hypot(lx - sx, ly - sy);
    const lift = Math.min(88, Math.max(32, dist * 0.14));
    const t = ageSec - launch;
    if (t < -0.13) continue;
    if (t < 0) {
      // condensing at the orb just before this arrow is loosed:
      // it swells into being pointing along its launch tangent
      const cp = 1 + t / 0.13;
      const head0 = projArc(sx, sy, lx, ly, 0.02, lift);
      const sc = 0.35 + 0.65 * smooth01(cp);
      fxSprite(
        g,
        "arcane-arrow",
        sx + Math.cos(head0.ang) * arrowW * 0.2 * sc * FX_SCALE,
        sy + Math.sin(head0.ang) * arrowW * 0.2 * sc * FX_SCALE,
        arrowW * sc,
        arrowH * sc,
        alpha * cp * 0.95,
        head0.ang,
        "lighter",
      );
      continue;
    }
    if (t <= ARROWRAIN_FLIGHT_T) {
      const f = t / ARROWRAIN_FLIGHT_T;
      // ground answers before the hit: a small rune ring on the
      // road converges onto this arrow's landing point over its
      // last 0.28 s, so eye and damage arrive at the same spot
      const remain = ARROWRAIN_FLIGHT_T - t;
      if (remain < 0.28) {
        const cp = 1 - remain / 0.28;
        g.save();
        g.strokeStyle = `rgba(221,214,254,${alpha * cp * 0.75})`;
        g.lineWidth = 1.6 * FX_SCALE;
        g.beginPath();
        g.ellipse(lx, ly, (26 - cp * 15) * FX_SCALE, (26 - cp * 15) * FX_SCALE * 0.34, 0, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = `rgba(245,243,255,${alpha * cp * 0.85})`;
        g.beginPath();
        g.ellipse(lx, ly, 2.6 * FX_SCALE, 1.1 * FX_SCALE, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      // two faint ghosts tight behind the head — speed, not bulk
      for (const [back, ga] of [[0.04, 0.16]] as Array<[number, number]>) {
        const gp = projArc(sx, sy, lx, ly, Math.max(0, f - back), lift);
        fxSprite(g, "arcane-arrow", gp.x - Math.cos(gp.ang) * arrowW * 0.46 * FX_SCALE, gp.y - Math.sin(gp.ang) * arrowW * 0.46 * FX_SCALE, arrowW, arrowH, alpha * ga, gp.ang, "lighter");
      }
      const head = projArc(sx, sy, lx, ly, f, lift);
      fxGlow(g, head.x, head.y, 24, "#a78bfa", alpha * 0.4);
      fxSprite(g, "arcane-arrow", head.x - Math.cos(head.ang) * arrowW * 0.46 * FX_SCALE, head.y - Math.sin(head.ang) * arrowW * 0.46 * FX_SCALE, arrowW, arrowH, alpha * 0.98, head.ang);
      continue;
    }
    // landed: stuck in the road at the landing angle, then it
    // dissolves — the damage for this arrow was dealt by the
    // engine on this exact landing frame. The GROUND keeps the
    // mark longer than the arrow: flash pool, twin ripples, flat
    // crack spokes and kicked shards on impact, then a glowing
    // puncture rune lingering ~0.95 s after the shaft is gone.
    const lt = t - ARROWRAIN_FLIGHT_T;
    if (lt > 0.95) continue;
    const land = projArc(sx, sy, lx, ly, 1, lift);
    const fade = 1 - smooth01(Math.max(0, (lt - 0.16) / 0.26));
    const sink = Math.min(1, lt / 0.05) * 3;
    if (lt < 0.3) {
      const fp = lt / 0.3;
      // squashed flash pool pressed into the stones (no sprite)
      g.save();
      g.translate(lx, ly);
      g.scale(1, 0.34);
      const flash = g.createRadialGradient(0, 0, 1, 0, 0, (16 + fp * 34) * FX_SCALE);
      flash.addColorStop(0, `rgba(245,243,255,${alpha * 0.85 * (1 - fp)})`);
      flash.addColorStop(0.45, `rgba(167,139,250,${alpha * 0.55 * (1 - fp)})`);
      flash.addColorStop(1, "rgba(124,58,237,0)");
      g.fillStyle = flash;
      g.beginPath();
      g.arc(0, 0, (16 + fp * 34) * FX_SCALE, 0, Math.PI * 2);
      g.fill();
      g.restore();
      // flat crack spokes shooting out across the road plane
      g.save();
      g.translate(lx, ly);
      g.scale(1, 0.34);
      g.lineCap = "round";
      for (let j = 0; j < 5; j++) {
        const sd = seed + j * 5.37;
        const ang = fxHash(sd) * Math.PI * 2;
        const len = (13 + fxHash(sd + 1) * 17) * FX_SCALE * Math.min(1, lt / 0.09);
        g.strokeStyle = `rgba(216,180,254,${alpha * 0.8 * (1 - fp)})`;
        g.lineWidth = 2 * FX_SCALE;
        g.beginPath();
        g.moveTo(Math.cos(ang) * 3 * FX_SCALE, Math.sin(ang) * 3 * FX_SCALE);
        g.lineTo(Math.cos(ang + (fxHash(sd + 2) - 0.5) * 0.5) * len * 0.55, Math.sin(ang + (fxHash(sd + 2) - 0.5) * 0.5) * len * 0.55);
        g.lineTo(Math.cos(ang + (fxHash(sd + 3) - 0.5) * 0.7) * len, Math.sin(ang + (fxHash(sd + 3) - 0.5) * 0.7) * len);
        g.stroke();
      }
      g.restore();
    }
    // twin ripples racing outward on the ground plane, second
    // ring born a beat after the first
    fxImpactRing(g, lx, ly, lt / 0.42, 44, "rgba(221,214,254,0.85)", 2.6);
    fxImpactRing(g, lx, ly, (lt - 0.09) / 0.42, 34, "rgba(167,139,250,0.7)", 2);
    // stone shards kicked up out of the puncture
    fxShards(g, lx, ly - 2, lt / 0.4, seed + 31, "#c4b5fd", 6, 62, 0.85, 2.4);
    fxShards(g, lx, ly - 1, lt / 0.4, seed + 47, "#8a7f9e", 5, 48, 0.8, 2.8);
    // residual puncture rune: the hole keeps glowing after the
    // arrow dissolves, pulsing once then cooling into the array
    if (lt > 0.1) {
      const rp = Math.min(1, (lt - 0.1) / 0.85);
      const glowA = alpha * (1 - rp) * (0.55 + 0.45 * Math.sin(Math.min(1, rp * 2.2) * Math.PI));
      g.save();
      g.translate(lx, ly);
      g.scale(1, 0.34);
      g.strokeStyle = `rgba(196,181,253,${glowA})`;
      g.lineWidth = 1.8 * FX_SCALE;
      g.beginPath();
      g.arc(0, 0, (7 + rp * 5) * FX_SCALE, 0, Math.PI * 2);
      g.stroke();
      g.rotate(now / 900 + seed);
      g.fillStyle = `rgba(245,243,255,${glowA})`;
      const ds = 4.6 * FX_SCALE;
      g.beginPath();
      g.moveTo(0, -ds);
      g.lineTo(ds * 0.55, 0);
      g.lineTo(0, ds);
      g.lineTo(-ds * 0.55, 0);
      g.closePath();
      g.fill();
      g.restore();
    }
    if (lt <= 0.42) {
      fxSprite(
        g,
        "arcane-arrow",
        lx - Math.cos(land.ang) * arrowW * 0.46 * FX_SCALE,
        ly + sink - Math.sin(land.ang) * arrowW * 0.46 * FX_SCALE,
        arrowW,
        arrowH,
        alpha * fade * 0.95,
        land.ang,
      );
    }
    // dissolving sparkles rising off the stuck shaft
    if (lt > 0.14 && lt < 0.5) {
      g.save();
      g.fillStyle = "#ddd6fe";
      for (let j = 0; j < 4; j++) {
        const sd = seed + j * 3.71;
        const lp = Math.min(1, (lt - 0.14) / 0.28 + fxHash(sd) * 0.2);
        g.globalAlpha = alpha * (1 - lp) * 0.8;
        g.beginPath();
        g.arc(lx - Math.cos(land.ang) * (14 + fxHash(sd + 1) * 40) * FX_SCALE + Math.sin(lp * 6 + sd) * 3, ly - Math.sin(land.ang) * 20 * FX_SCALE - lp * 22 * FX_SCALE, (1.2 + fxHash(sd + 2) * 1.3) * FX_SCALE, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
  }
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
//   0.45–0.85  过程 — a particle eruption: fire cloud, crater
//              fountain, ground tongues, ember fountain;
//   0.7–1      消散 — the dome gutters out while smoke-ash motes rise
//              and thin on their own drifts.
function fxExplosionAt(g: CanvasRenderingContext2D, x: number, y: number, sc: number, kk: number, now: number): boolean {
  // particle fire needs no artwork to decode — always drawn
  if (kk < 0.25) {
    // 起势： heat gathers into the strike point
    const wk = kk / 0.25;
    fxGather(g, x, y - 6, 88 * sc, "#e07b2e", wk, x * 0.53, 12, 0.42);
    fxGlow(g, x, y, 54 * sc * wk, "#8f2f1d", 0.14 * wk);
    g.save();
    g.globalAlpha = 0.3 + wk * 0.55;
    g.strokeStyle = "#9c3a22";
    g.lineWidth = 1.6 * FX_SCALE;
    g.beginPath();
    g.ellipse(x, y + 14, (76 - wk * 30) * sc * FX_SCALE, (76 - wk * 30) * sc * FX_SCALE * 0.34, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    return true;
  }
  const p = (kk - 0.25) / 0.75;
  // 命中 flash core: a hard white-orange spike in the first instants
  if (p < 0.22) {
    const fp = p / 0.22;
    const fg = g.createRadialGradient(x, y - 10 * sc * FX_SCALE, 1, x, y - 10 * sc * FX_SCALE, 78 * sc * FX_SCALE);
    fg.addColorStop(0, `rgba(248,186,96,${0.5 * (1 - fp)})`);
    fg.addColorStop(0.4, `rgba(216,88,34,${0.34 * (1 - fp)})`);
    fg.addColorStop(1, "rgba(86,21,21,0)");
    g.save();
    g.fillStyle = fg;
    g.beginPath();
    g.arc(x, y - 10 * sc * FX_SCALE, 78 * sc * FX_SCALE, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  // 命中 shards: molten fragments on real gravity arcs
  fxShards(g, x, y - 4, seg(p, 0, 0.55), x * 0.71, "#c96a35", 12, 150 * sc, 0.6, 3.2);
  fxShards(g, x, y - 4, seg(p, 0.04, 0.6), x * 0.71 + 31, "#e0a05c", 5, 105 * sc, 0.7, 2.2);
  // the blast body: TRUE particle fire (2026-12-14 — the old
  // band-sliced explosion artwork shearing sideways is gone).
  // Hundreds of particles are thrown up/out on drag+gravity
  // arcs, a fountain column erupts from the crater, tongues race
  // along the road and smoke takes over as it cools — every
  // particle born, rising, rolling and dying on its own curve
  // (flameFx drawFlameEruption, bt = seconds since the hit).
  drawFlameEruption(g, x, y, sc, p * 0.95, x * 0.71);
  if (p < 0.92) {
    fxEmbers(g, x, y, 108 * sc, now, 0.8 * (1 - p * 0.4), "#f09a44", 10);
  }
  // 命中 shockwaves: two ground rings racing outward, second delayed
  fxImpactRing(g, x, y + 14, seg(p, 0, 0.5), 272 * sc, "rgba(196,70,34,0.55)", 2.2);
  fxImpactRing(g, x, y + 14, seg(p, 0.14, 0.64), 272 * sc, "rgba(120,40,28,0.4)", 1.6);
  // embers streaking up and raining back on ballistic arcs
  g.save();
  g.fillStyle = "#e07b2e";
  for (let i = 0; i < 17; i++) {
    const a = -0.25 - (i / 16) * Math.PI * 0.5 + Math.sin(i * 7.3) * 0.14;
    const dist = p * (86 + (i % 4) * 30) * sc * FX_SCALE;
    const ex = x + Math.cos(a + Math.PI) * dist * (i % 2 ? 1 : -1) * 0.4 + Math.sin(i * 3.1) * dist * 0.55;
    const ey = y + 4 - Math.abs(Math.sin(a)) * dist - p * 26 * FX_SCALE + p * p * 52 * FX_SCALE;
    g.globalAlpha = (1 - p) * 0.9;
    g.beginPath();
    g.arc(ex, ey, (2.1 - (i % 3) * 0.5) * FX_SCALE, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  // 消散： smoke-ash rises and thins — the dome dies by its remains
  // leaving, not by the picture fading
  fxAsh(g, x, y - 8, 95 * sc, "#6b6f7d", seg(p, 0.55, 1), x * 0.43, 13, 60);
  fxAsh(g, x, y - 4, 70 * sc, "#4a4d59", seg(p, 0.65, 1), x * 0.43 + 17, 9, 84);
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
    // fxSprite grows both dims by FX_SCALE: divide it out of the
    // span (length between the points), keep it in the thickness
    fxSprite(g, sprite, (x1 + x2) / 2, (y1 + y2) / 2, (dist * 1.14) / FX_SCALE, Math.min(152, Math.max(38, dist * 0.52)), alpha * flick, ang, "lighter");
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
        const bh = Math.min(152, Math.max(38, dist * 0.52)) * FX_SCALE;
        g.save();
        g.globalAlpha = Math.min(1, Math.max(0, alpha * flick));
        g.globalCompositeOperation = "lighter";
        g.translate((x1 + x2) / 2, (y1 + y2) / 2);
        g.rotate(ang);
        g.beginPath();
        g.rect(cx0, -90 * FX_SCALE, cx1 - cx0, 180 * FX_SCALE);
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
        const vx = (fxHash(sd) - 0.5) * 60 * FX_SCALE;
        const t = sp * 0.5;
        const px = x2 + vx * t;
        const py = y2 + (fxHash(sd + 1) - 0.5) * 20 * FX_SCALE * t + 190 * FX_SCALE * t * t;
        g.globalAlpha = (1 - sp) * 0.85 * (0.5 + 0.5 * Math.abs(Math.sin(now / 50 + i * 2.6)));
        g.beginPath();
        g.arc(px, py, (1.3 + fxHash(sd + 2) * 1.4) * FX_SCALE, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    }
  }
}

// 圣光锁链 (user 2026-12-15: 特效是从地面伸出几条锁链锁住怪物单位）:
// the ground formation forms FIRST on the road, then five chains
// extend OUT OF THE GROUND — every chain's root is a lit anchor
// point on the seal, never the sky (the painting's baked-in X of
// chains converging from the top corners is NOT used) — and lock
// the monster unit. Everything visible is artwork: the formation
// is the holychain artwork's ground seal (cropped out of the
// picture, feather-masked so no rectangle edge shows), and every
// chain is the chain-link asset tiled along its path, re-tinted
// bright gold by luminance so the iron links read as holy gold
// while keeping their shading. No ellipse-link code chains.
// Staging (effect 1.55 s, bind at k=0.40 / HOLYCHAIN_BIND_T):
//   k 0–0.22    formation scales/fades in on the road, runes lit
//   k 0.16–0.40 five chains shoot out of ground anchors around the
//               target (staggered), heads glowing, thick links
//               tiling in behind the head as it climbs the body
//   k 0.32–0.40 two wrap chains cross the torso as the main chains
//               land — the monster is covered by links, visible
//               through the gaps between them
//   k > 0.40    locked: chains strain (bow tremble), then burn out
let goldLinkCache: HTMLCanvasElement | null = null;
function goldLinkSprite(): HTMLCanvasElement | null {
  if (goldLinkCache) return goldLinkCache;
  const url = FX_URLS["chain-link"];
  if (!url) return null;
  const img = spriteImage(url);
  if (!imgReady(img)) return null;
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const cg = c.getContext("2d");
  if (!cg) return null;
  cg.drawImage(img, 0, 0);
  const data = cg.getImageData(0, 0, c.width, c.height);
  const px = data.data;
  // luminance -> gold ramp (deep gold / bright gold / pale holy
  // light), alpha kept — lifted well above the old bronze ramp so
  // the links read as glowing holy chains on a phone screen, not
  // dark iron
  const stops: Array<[number, number, number, number]> = [
    [0, 122, 66, 8],
    [0.3, 208, 132, 26],
    [0.62, 255, 206, 82],
    [1, 255, 246, 206],
  ];
  for (let i = 0; i < px.length; i += 4) {
    const lum = Math.min(1, ((0.2126 * (px[i] ?? 0) + 0.7152 * (px[i + 1] ?? 0) + 0.0722 * (px[i + 2] ?? 0)) / 255) * 1.38);
    let a = stops[0]!;
    let b = stops[stops.length - 1]!;
    for (let j = 0; j < stops.length - 1; j++) {
      if (lum >= stops[j]![0] && lum <= stops[j + 1]![0]) {
        a = stops[j]!;
        b = stops[j + 1]!;
        break;
      }
    }
    const f = b[0] > a[0] ? (lum - a[0]) / (b[0] - a[0]) : 0;
    px[i] = a[1] + (b[1] - a[1]) * f;
    px[i + 1] = a[2] + (b[2] - a[2]) * f;
    px[i + 2] = a[3] + (b[3] - a[3]) * f;
  }
  cg.putImageData(data, 0, 0);
  goldLinkCache = c;
  return c;
}

let holySealCache: HTMLCanvasElement | null = null;
function holySealSprite(): HTMLCanvasElement | null {
  if (holySealCache) return holySealCache;
  const url = FX_URLS["holychain"];
  if (!url) return null;
  const img = spriteImage(url);
  if (!imgReady(img)) return null;
  // crop the ground seal out of the artwork (fractions of the
  // 640x640 frame, measured on the PNG: seal band y 512–618)
  const sx = img.naturalWidth * 0.195;
  const sy = img.naturalHeight * 0.8;
  const sw = img.naturalWidth * 0.609;
  const sh = img.naturalHeight * 0.166;
  const c = document.createElement("canvas");
  c.width = Math.round(sw);
  c.height = Math.round(sh);
  const cg = c.getContext("2d");
  if (!cg) return null;
  cg.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  // elliptical feather so the crop never shows a rectangle edge
  const data = cg.getImageData(0, 0, c.width, c.height);
  const px = data.data;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      const dx = (x - c.width / 2) / (c.width / 2);
      const dy = (y - c.height * 0.55) / (c.height * 0.62);
      const mask = Math.min(1, Math.max(0, (1.02 - (dx * dx + dy * dy)) / 0.38));
      const i = (y * c.width + x) * 4;
      px[i + 3] = (px[i + 3] ?? 0) * mask;
    }
  }
  cg.putImageData(data, 0, 0);
  holySealCache = c;
  return c;
}

// One chain: thick gold link tiles laid along a quadratic bow
// from its GROUND anchor (x0, y0) to the wrap point on the body
// (x1, y1), revealed up to `reach` of the path — the head leads
// and climbs, links tile in behind it, each tile following the
// path tangent. A soft holy aura strokes the revealed path under
// the tiles so the chain glows as one subject. Tiles overlap
// slightly so no gaps open on bends.
function drawHolyChainPath(
  g: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  reach: number,
  bow: number,
  alpha: number,
  tileW = 36,
) {
  const link = goldLinkSprite();
  if (!link || reach <= 0 || alpha <= 0.01) return;
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const px = -(y1 - y0) / len;
  const py = (x1 - x0) / len;
  const cx = (x0 + x1) / 2 + px * bow;
  const cy = (y0 + y1) / 2 + py * bow;
  const tileH = (tileW * link.height) / link.width;
  const n = Math.max(2, Math.ceil(len / (tileW * 0.86)));
  const pointAt = (f: number): [number, number] => [
    (1 - f) * (1 - f) * x0 + 2 * (1 - f) * f * cx + f * f * x1,
    (1 - f) * (1 - f) * y0 + 2 * (1 - f) * f * cy + f * f * y1,
  ];
  // holy aura under the links, only as far as the chain has grown
  g.save();
  g.globalCompositeOperation = "lighter";
  g.strokeStyle = "rgba(251,191,36,0.22)";
  g.lineWidth = tileH * 1.5;
  g.lineCap = "round";
  g.globalAlpha = Math.min(1, alpha);
  g.beginPath();
  const auraSteps = Math.max(2, Math.ceil(reach * 14));
  for (let i = 0; i <= auraSteps; i++) {
    const [qx, qy] = pointAt((reach * i) / auraSteps);
    if (i === 0) g.moveTo(qx, qy);
    else g.lineTo(qx, qy);
  }
  g.stroke();
  g.restore();
  g.save();
  g.globalAlpha = Math.min(1, alpha);
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    if (f > reach) break;
    const [qx, qy] = pointAt(f);
    const tang = Math.atan2(2 * (1 - f) * (cy - y0) + 2 * f * (y1 - cy), 2 * (1 - f) * (cx - x0) + 2 * f * (x1 - cx));
    g.save();
    g.translate(qx, qy);
    g.rotate(tang);
    g.drawImage(link, -tileW / 2, -tileH / 2, tileW, tileH);
    g.restore();
  }
  g.restore();
  // the extending head glows until the chain lands on the body
  if (reach < 1) {
    const [hx, hy] = pointAt(reach);
    fxGlow(g, hx, hy, 26, "#fde68a", 0.8 * alpha);
  }
}

// [ground anchor dx, dy, body wrap dx, dy, bow, start k] — five
// chains rooted in the ground around the target: one centre-back
// chain climbing straight to the upper torso, two outer chains
// from the seal's rim to the arms/waist, two inner chains from
// the front ground to the chest. Drawn centre first so the side
// chains layer over it. All roots sit ON the road (dy >= -2
// against sealY = GROUND_Y + 8) — nothing comes from the sky.
const HOLY_CHAIN_PATHS: Array<[number, number, number, number, number, number]> = [
  [0, -2, 0, -40, -7, 0.16],
  [-84, 8, -22, -18, -15, 0.18],
  [84, 8, 22, -18, 15, 0.2],
  [-48, 15, -14, -34, -9, 0.22],
  [48, 15, 14, -34, 9, 0.24],
];

function drawHolyBinding(
  g: CanvasRenderingContext2D,
  groundX: number,
  groundY: number,
  tx: number,
  ty: number,
  k: number,
  now: number,
  sc = 1,
) {
  const sealY = groundY + 8;
  const fade = 1 - seg(k, 0.8, 1) * 0.92;
  // 1) the formation forms first: seal scales up out of the road
  const form = smooth01(seg(k, 0, 0.22));
  const seal = holySealSprite();
  fxGlow(g, groundX, sealY, 138 * sc, "#fbbf24", 0.42 * form * fade * (0.85 + 0.15 * Math.sin(now / 210)), 0.2);
  fxGroundLip(g, groundX, sealY + 6, 190 * sc, "#fcd34d", form * fade, now, groundX * 0.37);
  if (seal && form > 0) {
    const w = 218 * FX_SCALE * sc * (0.55 + 0.45 * form) * (1 - 0.03 * (0.5 + 0.5 * Math.sin(now / 230)) * seg(k, 0.4, 0.6));
    const h = (w * seal.height) / seal.width;
    g.save();
    g.globalAlpha = Math.min(1, 0.82 * form * fade);
    g.drawImage(seal, groundX - w / 2, sealY - h * 0.55, w, h);
    g.restore();
    // rune ticks streaming around the rim once the seal is lit
    g.save();
    g.fillStyle = "#fde68a";
    for (let i = 0; i < 9; i++) {
      const a = now / 480 + (i * Math.PI * 2) / 9;
      g.globalAlpha = form * fade * (0.4 + 0.4 * Math.abs(Math.sin(now / 170 + i * 1.3)));
      g.save();
      g.translate(groundX + Math.cos(a) * w * 0.46, sealY + Math.sin(a) * w * 0.46 * 0.3);
      g.rotate(a + Math.PI / 2);
      g.fillRect(-1.3 * FX_SCALE, -4 * FX_SCALE, 2.6 * FX_SCALE, 8 * FX_SCALE);
      g.restore();
    }
    g.restore();
  }
  // 2) five chains extend OUT OF THE GROUND and lock the target;
  //    every head lands on the body by k=0.40, the bind moment.
  //    Each root flares on the road as its chain erupts, so the
  //    ground origin of every chain is unmistakable.
  for (let i = 0; i < HOLY_CHAIN_PATHS.length; i++) {
    const [ax, ay, wx, wy, bow, startK] = HOLY_CHAIN_PATHS[i]!;
    const anchorX = groundX + ax * sc * FX_SCALE;
    const anchorY = sealY + ay * sc;
    const erupt = seg(k, startK - 0.05, startK + 0.03);
    if (erupt > 0) {
      const flare = erupt * fade * (0.75 + 0.25 * Math.sin(now / 160 + i * 1.9));
      fxGlow(g, anchorX, anchorY, 30 * sc, "#fbbf24", 0.55 * flare);
      fxGlow(g, anchorX, anchorY, 13 * sc, "#fef3c7", 0.7 * flare);
    }
    const reach = smooth01(seg(k, startK, 0.4));
    if (reach <= 0) continue;
    const tremble = reach >= 1 ? Math.sin(now / 170 + i * 1.7) * 1.8 : 0;
    drawHolyChainPath(g, anchorX, anchorY, tx + wx, ty + wy, reach, bow * FX_SCALE + tremble, fade, 33 * sc * FX_SCALE);
  }
  // 3) wrap chains cross the torso as the main chains land, so the
  //    links cover the body with the monster showing through gaps
  const wrap = smooth01(seg(k, 0.32, 0.4));
  if (wrap > 0) {
    const tremble = wrap >= 1 ? Math.sin(now / 150) * 1.4 : 0;
    drawHolyChainPath(g, tx - 20, ty - 24, tx + 20, ty + 14, wrap, 6 * FX_SCALE + tremble, fade, 29 * sc * FX_SCALE);
    drawHolyChainPath(g, tx + 20, ty - 24, tx - 20, ty + 14, wrap, -6 * FX_SCALE - tremble, fade, 29 * sc * FX_SCALE);
    fxGlow(g, tx, ty - 5, 44, "#fbbf24", (0.24 + 0.1 * Math.sin(now / 190)) * wrap * fade);
  }
}

// ---- 古龙吐息 resident ancient dragon (2026-12-15 redesign;
// 2026-12-16 the user chose model C 黑曜石熔岩裂纹绯红火焰 from
// the selection sheet and approved image-part skeletal animation
// over the code-drawn dragon — 不要代码画丑龙冒充）. The dragon
// body is now the C artwork cut into six parts （头颈/躯干/双翼/
// 尾/下颌， see dragonRig.ts) driven by joint rotations + mesh
// deformation; dragonPose below still owns the behaviour timeline.
// Invariants kept from the redesign: ONE dragon summoned by the
// first cast, resident at the top-left for the whole battle, every
// later cast / looping CD queues its breath on that same dragon;
// 灵动、翅膀扇动，不能贴图平移；无龙嘴虚影，龙与火焰透明度对齐、
// 大小适中、龙头完整.
// dragonPose samples a 30-point spine from whichever idle
// behaviour is playing — hover-bobbing （悬停起伏）, rearing up to
// look around and yawn （探头张望）, a slow banking circle （盘旋）,
// and a stretched glide with a flicking tail （舒展甩尾） —
// crossfading point-for-point between behaviours; the rig turns
// that spine + the wing/jaw/frill parameters into part transforms.
// On a breath it swoops to the breath anchor, charges, then rakes
// the flame across the field (engine DRAGON_SWEEP_*; damage timing
// inverts this exact sweep), mouth pinned to the flame origin.
// Flame first ('lighter', painting + true particle jet at the
// same near-full alpha the solid dragon is drawn at, so the two
// read at one solidity), dragon after ('source-over', alpha 1):
// the head and jaw always cover the flame root, so no second
// ghost mouth can poke out past the real one.
interface DragonSeg {
  x: number;
  y: number;
  r: number;
  ang: number;
}
interface DragonPose {
  spine: DragonSeg[];
  headX: number;
  headY: number;
  headAng: number;
  jaw: number;
  blend: number;
  charge: number;
  breathT: number;
  flap: number;
  flapLag: number;
  spread: number;
  frill: number;
  yawn: number;
  snort: number;
  blink: number;
  tailFlare: number;
  mawX: number;
  mawY: number;
  flameAngle: number;
  flameAlpha: number;
  flameFront: number;
}

function dragonAngleLerp(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function dragonLerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// Body radius along the spine (u: 0 head -> 1 tail): slim neck,
// deep chest under the wings, long tapering tail.
function dragonRadius(u: number): number {
  const keys: Array<[number, number]> = [
    [0, 12.5],
    [0.1, 15],
    [0.22, 23],
    [0.38, 24.5],
    [0.55, 19],
    [0.72, 12.5],
    [0.88, 7],
    [1, 3.4],
  ];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i]!;
    const b = keys[i + 1]!;
    if (u <= b[0]) {
      const p = (u - a[0]) / (b[0] - a[0]);
      return dragonLerp(a[1], b[1], 0.5 - 0.5 * Math.cos(p * Math.PI));
    }
  }
  return 3.4;
}

// Sample a Catmull-Rom spline through head->tail key points.
function dragonSpline(
  keys: Array<[number, number]>,
  n: number,
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  const m = keys.length - 1;
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * m;
    const k = Math.min(m - 1, Math.floor(u));
    const f = u - k;
    const p0 = keys[Math.max(0, k - 1)]!;
    const p1 = keys[k]!;
    const p2 = keys[k + 1]!;
    const p3 = keys[Math.min(m, k + 2)]!;
    const cr = (a: number, b: number, c: number, d: number) =>
      0.5 *
      (2 * b +
        (-a + c) * f +
        (2 * a - 5 * b + 4 * c - d) * f * f +
        (-a + 3 * b - 3 * c + d) * f * f * f);
    pts.push({ x: cr(p0[0], p1[0], p2[0], p3[0]), y: cr(p0[1], p1[1], p2[1], p3[1]) });
  }
  return pts;
}

interface DragonIdleParams {
  flapAmp: number;
  wingLift: number;
  spread: number;
  frill: number;
  jaw: number;
  tailFlare: number;
}

function dragonPose(s: BattleState): DragonPose | null {
  const dragon = s.dragon;
  if (!dragon) return null;
  const t = s.elapsed;
  const age = Math.max(0, t - dragon.born);
  const N = 30;
  // Fly-in: the whole dragon sweeps in from the top-left corner,
  // already swimming and beating its wings as it comes.
  const enterP = seg(age, 0, DRAGON_ENTRANCE_T);
  const enter = 1 - Math.pow(1 - enterP, 3);
  // Breath timeline (engine startDragonBreath owns the clock).
  const bt = dragon.breathStart >= 0 ? t - dragon.breathStart : -1;
  const breathing = bt >= 0 && bt <= DRAGON_DUR + 0.4;
  const blend = breathing
    ? smooth01(seg(bt, 0, DRAGON_SWOOP_T)) *
      (1 - smooth01(seg(bt, DRAGON_IGNITE_T + DRAGON_SWEEP_T + 0.18, DRAGON_DUR)))
    : 0;
  const charge = breathing ? seg(bt, 0.22, DRAGON_IGNITE_T) * (1 - seg(bt, DRAGON_IGNITE_T, DRAGON_IGNITE_T + 0.1)) : 0;
  // Flame axis: rear back while charging, ignite steep at the near
  // road, rake up to the far edge on the smooth01 sweep the
  // engine's damage timing inverts.
  let flameAngle = DRAGON_SWEEP_A0;
  if (breathing) {
    if (bt < DRAGON_IGNITE_T) {
      flameAngle = DRAGON_SWEEP_A0 - 0.12 * Math.sin(seg(bt, 0.2, DRAGON_IGNITE_T) * Math.PI);
    } else {
      const p = smooth01(seg(bt, DRAGON_IGNITE_T, DRAGON_IGNITE_T + DRAGON_SWEEP_T));
      flameAngle = DRAGON_SWEEP_A0 + (DRAGON_SWEEP_A1 - DRAGON_SWEEP_A0) * p;
    }
  }
  const flameAlpha = breathing
    ? seg(bt, DRAGON_IGNITE_T, DRAGON_IGNITE_T + 0.06) *
      (1 - seg(bt, DRAGON_IGNITE_T + DRAGON_SWEEP_T + 0.02, DRAGON_IGNITE_T + DRAGON_SWEEP_T + 0.36))
    : 0;
  const flameFront = breathing ? smooth01(seg(bt, DRAGON_IGNITE_T, DRAGON_IGNITE_T + DRAGON_PUSH_T)) : 0;

  // ---- idle behaviours, crossfading point-for-point ----
  // Each behaviour is a spine curve + head angle + wing/frill/jaw
  // parameters; the timeline morphs between consecutive poses over
  // the last 1.5 s of each beat, so the dragon is always doing
  // something and never snaps. Order: 悬停起伏 -> 探头张望 ->
  // 盘旋 -> 舒展甩尾滑翔， then repeat.
  const bob = Math.sin(t * 2.35) * 6.5;
  const sway = Math.sin(t * 0.85) * 4;
  // 1) hover: S-curve coil, bobbing on strong wingbeats
  const hoverPts = dragonSpline(
    [
      [374 + sway, 126 + bob],
      [332 + sway, 112 + bob],
      [284, 120 + bob * 0.7],
      [250, 146 + bob * 0.4],
      [234, 182],
      [248, 214],
      [284, 226],
      [320, 212],
    ],
    N,
  );
  // 2) look around: reared up, head scanning, then a yawn + snort
  const lookAng = 0.12 + 0.52 * Math.sin(t * 0.82) + 0.16 * Math.sin(t * 2.15 + 1.3);
  const lookPts = dragonSpline(
    [
      [358, 116 + bob * 0.6],
      [320, 102 + bob * 0.6],
      [278, 110 + bob * 0.4],
      [246, 134],
      [232, 168],
      [246, 202],
      [282, 214],
      [316, 202],
    ],
    N,
  );
  for (let i = 0; i < N; i++) {
    const w = Math.max(0, 1 - (i / N) * 3.4);
    const p = lookPts[i]!;
    p.x += Math.cos(lookAng) * 13 * w;
    p.y += Math.sin(lookAng) * 13 * w - 4 * w;
  }
  // 3) circle: lagged ellipse, each segment where the head was a
  // beat ago — banking around the top-left corner
  const theta = 0.6 + (t * Math.PI * 2) / DRAGON_CIRCLE_PERIOD;
  const circlePts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < N; i++) {
    const th = theta - i * 0.098;
    circlePts.push({
      x: DRAGON_CIRCLE_X + (DRAGON_CIRCLE_RX + 14) * Math.cos(th),
      y: DRAGON_CIRCLE_Y + (DRAGON_CIRCLE_RY + 5) * Math.sin(th),
    });
  }
  const circleHeadAng = Math.atan2(
    (DRAGON_CIRCLE_RY + 5) * Math.cos(theta),
    -(DRAGON_CIRCLE_RX + 14) * Math.sin(theta),
  );
  // 4) stretch & glide: body drawn out in a long arc, wings held
  // wide, tail flicking with a big travelling wave
  const stretchPts = dragonSpline(
    [
      [400, 134 + bob * 0.35],
      [350, 116 + bob * 0.35],
      [294, 108],
      [240, 116],
      [194, 138],
      [164, 170],
      [152, 204],
      [170, 230],
    ],
    N,
  );
  const idleSets: Array<{
    pts: Array<{ x: number; y: number }>;
    headAng: number;
    waveAmp: number;
    waveSpeed: number;
    params: DragonIdleParams;
    dur: number;
  }> = [
    {
      pts: hoverPts,
      headAng: 0.24 + 0.1 * Math.sin(t * 1.25),
      waveAmp: 6,
      waveSpeed: 3.4,
      params: { flapAmp: 1.12, wingLift: 0.02, spread: 0.96, frill: 0.35, jaw: 0.1, tailFlare: 0.3 },
      dur: 5.2,
    },
    {
      pts: lookPts,
      headAng: lookAng,
      waveAmp: 4.5,
      waveSpeed: 2.8,
      params: { flapAmp: 0.85, wingLift: -0.04, spread: 0.92, frill: 0.8, jaw: 0.12, tailFlare: 0.45 },
      dur: 5.6,
    },
    {
      pts: circlePts,
      headAng: circleHeadAng,
      waveAmp: 5,
      waveSpeed: 3.6,
      params: { flapAmp: 0.8, wingLift: 0.16, spread: 1.0, frill: 0.25, jaw: 0.09, tailFlare: 0.35 },
      dur: 5.6,
    },
    {
      pts: stretchPts,
      headAng: 0.14 + 0.06 * Math.sin(t * 0.9),
      waveAmp: 11,
      waveSpeed: 4.6,
      params: { flapAmp: 0.22, wingLift: 0.58, spread: 1.14, frill: 0.15, jaw: 0.07, tailFlare: 1 },
      dur: 5.0,
    },
  ];
  const cycle = idleSets.reduce((a, b) => a + b.dur, 0);
  let local = age % cycle;
  let curIdx = 0;
  let lookLocal = -1;
  {
    let acc = 0;
    for (let i = 0; i < idleSets.length; i++) {
      const d = idleSets[i]!.dur;
      if (i === 1 && local >= acc && local < acc + d) lookLocal = local - acc;
      if (local < acc + d) {
        curIdx = i;
        local = local - acc;
        break;
      }
      acc += d;
    }
  }
  const cur = idleSets[curIdx]!;
  const nxt = idleSets[(curIdx + 1) % idleSets.length]!;
  const morph = smooth01(seg(local, cur.dur - 1.5, cur.dur));
  // Yawn + snort live inside the look-around beat: jaw gapes with
  // a throat ember, then a smoke snort as it shuts.
  const yawn =
    lookLocal >= 0
      ? smooth01(seg(lookLocal, 2.7, 3.5)) * (1 - smooth01(seg(lookLocal, 4.1, 4.7)))
      : 0;
  const snort = lookLocal >= 0 ? seg(lookLocal, 4.55, 4.75) * (1 - seg(lookLocal, 4.75, 5.5)) : 0;
  const idleParams: DragonIdleParams = {
    flapAmp: dragonLerp(cur.params.flapAmp, nxt.params.flapAmp, morph),
    wingLift: dragonLerp(cur.params.wingLift, nxt.params.wingLift, morph),
    spread: dragonLerp(cur.params.spread, nxt.params.spread, morph),
    frill: dragonLerp(cur.params.frill, nxt.params.frill, morph),
    jaw: dragonLerp(cur.params.jaw, nxt.params.jaw, morph),
    tailFlare: dragonLerp(cur.params.tailFlare, nxt.params.tailFlare, morph),
  };
  const waveAmp = dragonLerp(cur.waveAmp, nxt.waveAmp, morph);
  const waveSpeed = dragonLerp(cur.waveSpeed, nxt.waveSpeed, morph);
  const idleHeadAng = dragonAngleLerp(cur.headAng, nxt.headAng, morph);

  // Spine points: idle morph (with swim wave + entrance offset)
  // blended into the breath coil (bezier behind the head anchor).
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < N; i++) {
    const u = i / (N - 1);
    const a = cur.pts[i]!;
    const b = nxt.pts[i]!;
    let ix = dragonLerp(a.x, b.x, morph);
    let iy = dragonLerp(a.y, b.y, morph);
    // travelling swim wave along the local spine normal
    const aPrev = cur.pts[Math.max(0, i - 1)]!;
    const aNext = cur.pts[Math.min(N - 1, i + 1)]!;
    const txv = aPrev.x - aNext.x;
    const tyv = aPrev.y - aNext.y;
    const tl = Math.hypot(txv, tyv) || 1;
    const wave = Math.sin(t * waveSpeed - u * 9.5) * waveAmp * (0.25 + u * 1.15);
    ix += (-tyv / tl) * wave + (1 - enter) * -470 * (1 - blend);
    iy += (txv / tl) * wave + (1 - enter) * -118 * (1 - blend);
    // breath coil: quadratic bezier head anchor -> high control
    // -> tail tucked low-left, whole dragon inside the frame
    const bx = (1 - u) * (1 - u) * DRAGON_HEAD_X + 2 * (1 - u) * u * 142 + u * u * 104;
    const by = (1 - u) * (1 - u) * DRAGON_HEAD_Y + 2 * (1 - u) * u * 66 + u * u * 200;
    const breathWave = Math.sin(t * 3.6 - u * 9.5) * (1.5 + u * 5);
    const lift = Math.sin(blend * Math.PI) * -13;
    pts.push({
      x: ix + (bx + breathWave * 0.5 - ix) * blend,
      y: iy + (by + breathWave * 0.7 - iy) * blend + lift * (1 - u * 0.5),
    });
  }
  const spine: DragonSeg[] = pts.map((p, i) => {
    const prev = pts[Math.max(0, i - 1)] ?? p;
    const next = pts[Math.min(N - 1, i + 1)] ?? p;
    const u = i / (N - 1);
    return {
      x: p.x,
      y: p.y,
      r: dragonRadius(u) * (1 + 0.03 * Math.sin(t * 2.2 - u * 6)),
      ang: Math.atan2(prev.y - next.y, prev.x - next.x),
    };
  });
  const head = spine[0] ?? { x: DRAGON_CIRCLE_X, y: DRAGON_CIRCLE_Y, r: 13, ang: 0 };
  const headAng = dragonAngleLerp(idleHeadAng, flameAngle, blend);
  const jawIdle = idleParams.jaw + 0.04 * Math.sin(t * 1.7) + yawn * 0.62;
  const jawBreath = breathing
    ? Math.max(seg(bt, 0.25, DRAGON_IGNITE_T) * 0.52, flameAlpha > 0.02 ? 0.62 : 0) *
      (1 - seg(bt, DRAGON_IGNITE_T + DRAGON_SWEEP_T + 0.1, DRAGON_DUR))
    : 0;
  const jaw = jawIdle + (jawBreath - jawIdle) * blend;
  // Wing flap: one continuous phase; behaviours change only the
  // amplitude and the held lift (glide = slow, wide, raised), so
  // the beat never jumps. Deeper while swooping / breathing.
  const flapAmp = dragonLerp(idleParams.flapAmp, 1.18, blend) + (1 - enter) * 0.45;
  const wingLift = dragonLerp(idleParams.wingLift, 0.08, blend);
  const flapPhase = t * ((Math.PI * 2) / 1.02);
  const flap = wingLift + Math.sin(flapPhase) * 0.52 * flapAmp + Math.sin(flapPhase * 2 + 0.7) * 0.11 * flapAmp;
  const flapLag = Math.cos(flapPhase) * flapAmp;
  // Blink every few seconds; eyes squeeze shut through the yawn
  // and narrow to slits while breathing fire.
  const blinkPhase = t % 4.3;
  const blink = Math.max(
    blinkPhase < 0.16 ? Math.sin((blinkPhase / 0.16) * Math.PI) : 0,
    yawn * 0.75,
    blend * 0.45,
  );
  return {
    spine,
    headX: head.x,
    headY: head.y,
    headAng,
    jaw,
    blend,
    charge,
    breathT: bt,
    flap,
    flapLag,
    spread: dragonLerp(idleParams.spread, 1.02, blend),
    frill: dragonLerp(idleParams.frill, 1, blend),
    yawn: yawn * (1 - blend),
    snort: snort * (1 - blend),
    blink,
    tailFlare: dragonLerp(idleParams.tailFlare, 0.65, blend),
    mawX: head.x + Math.cos(headAng) * 43,
    mawY: head.y + Math.sin(headAng) * 43 + 3,
    flameAngle,
    flameAlpha,
    flameFront,
  };
}

export function drawAncientDragon(g: CanvasRenderingContext2D, s: BattleState, now: number) {
  const pose = dragonPose(s);
  if (!pose) return;
  // B 卡通夸张风古龙（cartoon.ts）：pose 时序/火焰轴向与结算不变。
  drawCartoonDragon(g, pose, now, s.elapsed);
  return;
  // 以下为改风格前贴图版古龙，保留作回退（不可达）。
  const pose2 = pose as NonNullable<typeof pose>;
  const t = s.elapsed;
  const dragon = s.dragon;
  // ---- flame first, under the dragon: painting + true particle
  // jet at the dragon's own solidity (alpha ~0.95-1), root buried
  // in the open jaw so the head drawn after covers the seam.
  if (pose2.flameAlpha > 0.01) {
    const angle = pose2.flameAngle;
    const length = dragonFlameLength(angle) * (0.1 + 0.9 * pose2.flameFront);
    const env = pose2.flameAlpha;
    // heat light + splash where the axis meets the road
    const tan = Math.tan(angle);
    if (tan > 0.16) {
      const gx = pose2.mawX + (ROAD_Y + 16 - pose2.mawY) / tan;
      if (gx > pose2.mawX + 30 && gx < W + 60) {
        g.save();
        g.translate(Math.min(gx, W - 10), ROAD_Y + 26);
        g.scale(1, 0.18);
        fxGlow(g, 0, 0, 150, "#7c2a1c", env * 0.16);
        g.restore();
        drawFlamePlume(g, Math.min(gx, W - 16), ROAD_Y + 26, {
          width: 110,
          height: 50 + 10 * Math.sin(now / 240),
          time: t,
          seed: (dragon?.breaths ?? 1) * 7.31,
          alpha: env * 0.85,
          count: 44,
          palette: "crimson",
          lean: 30,
          baseSquash: 0.22,
        });
      }
    }
    const flameUrl: string = FX_URLS["dragon-flame"] ?? "";
    const flame = spriteImage(flameUrl);
    if (imgReady(flame)) {
      // painting staged so its measured root (fx 0.29 / fy 0.454)
      // sits in the jaw and its tip lands on the flame front;
      // squashed to the cone's width so the breath stays moderate
      const wp = length / 0.71;
      const hp = wp * 0.5625 * 0.42 * FX_SCALE;
      g.save();
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = env * 0.95;
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = "high";
      g.translate(pose2.mawX, pose2.mawY);
      g.rotate(angle);
      g.drawImage(flame, -0.29 * wp, -0.454 * hp, wp, hp);
      g.restore();
    }
    drawFlameJet(g, pose2.mawX + Math.cos(angle) * 8, pose2.mawY + Math.sin(angle) * 8, {
      angle,
      length,
      width: 152,
      time: t,
      seed: (dragon?.breaths ?? 1) * 17.3 + 15.7,
      alpha: env,
      front: 1,
      palette: "crimson",
      count: 430,
    });
    // embers hurled along the axis, guttering downstream
    g.save();
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    for (let i = 0; i < 30; i++) {
      const seed = (dragon?.breaths ?? 1) * 31.7 + i * 11.7;
      const f = (t / (1.05 + fxHash(seed) * 0.5) + fxHash(seed + 2)) % 1;
      const spread = (fxHash(seed + 1) - 0.5) * 2;
      const ex = pose2.mawX + Math.cos(angle) * length * f - Math.sin(angle) * spread * (14 + f * 74) * FX_SCALE;
      const ey = pose2.mawY + Math.sin(angle) * length * f + Math.cos(angle) * spread * (14 + f * 74) * FX_SCALE - f * f * 16;
      const a = env * Math.min(1, f * 9) * Math.pow(1 - f, 0.7) * (0.55 + 0.45 * Math.abs(Math.sin(now / 55 + i * 2.9)));
      if (a <= 0.01) continue;
      const size = (1.6 + fxHash(seed + 3) * 2.4) * FX_SCALE * (1 - f * 0.45);
      g.globalAlpha = a;
      g.fillStyle = i % 3 === 0 ? "#fcd34d" : i % 3 === 1 ? "#fb923c" : "#ea580c";
      g.beginPath();
      g.arc(ex, ey, size, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    fxGlow(g, pose2.mawX + Math.cos(angle) * 20, pose2.mawY + Math.sin(angle) * 20, 30, "#cf5a26", 0.24 * env);
  }
  // throat charge: embers suck inward to the maw before ignition
  if (pose2.charge > 0.02 && pose2.flameAlpha <= 0.02) {
    fxGather(g, pose2.mawX + 10, pose2.mawY, 38, "#e07b2e", pose2.charge, 41.3, 12, 0.8);
    fxGlow(g, pose2.mawX + 4, pose2.mawY, 8 + 15 * pose2.charge, "#cf5a26", 0.3 * pose2.charge);
  }
  // idle ember motes drifting around the resident dragon
  if (pose2.blend < 0.6) {
    g.save();
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 12; i++) {
      const seed = i * 13.73 + 5.1;
      const ph = (t / (3.4 + fxHash(seed) * 2.6) + fxHash(seed + 1)) % 1;
      const mx = 300 + (fxHash(seed + 2) - 0.5) * 240 + Math.sin(t * 0.7 + i * 2.3) * 9;
      const my = 158 - ph * 104;
      const a = Math.sin(ph * Math.PI) * 0.3 * (1 - pose2.blend);
      if (a <= 0.01) continue;
      g.globalAlpha = a;
      g.fillStyle = i % 3 === 0 ? "#fcd34d" : "#fb923c";
      g.beginPath();
      g.arc(mx, my, 1.1 + fxHash(seed + 3) * 1.5, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  // ---- the dragon itself: C-model cut-part skeletal rig
  // (dragonRig.ts). If the part art has not landed yet the rig
  // draws nothing — no code-drawn stand-in dragon.
  drawDragonRig(g, {
    t,
    headX: pose2.headX,
    headY: pose2.headY,
    headAng: pose2.headAng,
    jaw: pose2.jaw,
    blend: pose2.blend,
    charge: pose2.charge,
    flameAlpha: pose2.flameAlpha,
    flap: pose2.flap,
    flapLag: pose2.flapLag,
    spread: pose2.spread,
    frill: pose2.frill,
    yawn: pose2.yawn,
    snort: pose2.snort,
    tailFlare: pose2.tailFlare,
    mawX: pose2.mawX,
    mawY: pose2.mawY,
  });
  // firelight washing the jaw and throat while it breathes
  if (pose2.flameAlpha > 0.02) {
    const flick = 0.85 + 0.15 * Math.sin(now / 43) * Math.sin(now / 67 + 1);
    fxGlow(g, pose2.mawX - 14, pose2.mawY + 8, 52, "#cf5a26", 0.16 * pose2.flameAlpha * flick);
  }
}

// 精灵贯穿箭's launch array: a blue-white rune circle that blooms
// open at the LEFT of the screen, beside the elf's staff orb, and
// the three piercing arrows shoot OUT of it down the road (their
// launch points sit inside the array's disc). Two rings counter-
// rotate, rune ticks ride the rim, satellite sigils orbit, and
// sparks stream right out of the core while the arrows launch.
// Unified arrow grammar (user 2026-12-15: 所有箭类卡统一法阵出现
// 蓄势射出位移拖尾命中）: every arrow card blooms a launch array,
// charges inside it, then the arrow(s) truly travel with a trail
// and hit on arrival. The array is one shared instrument; size and
// palette carry the card's identity — 奥术箭雨 small violet,
// 精灵贯穿箭 cyan, 闪电箭 electric violet-yellow, 终焉之箭 huge
// deep-indigo (drawn in geminiFx.ts beside its sequence art).
interface ArrowArrayPalette {
  glow: string;
  rim: string;
  ring: string;
  tick: string;
  dash: string;
  sat: string;
  coreMid: string;
  coreEdge: string;
  spark: string;
}
function drawArrowArray(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  baseR: number,
  bloom: number,
  alpha: number,
  charging: boolean,
  now: number,
  pal: ArrowArrayPalette,
) {
  if (bloom <= 0.01 || alpha <= 0.01) return;
  const R = baseR * FX_SCALE * (0.55 + 0.45 * bloom);
  fxGlow(g, cx, cy, (R * 1.9) / FX_SCALE, pal.glow, (0.25 + 0.45 * bloom) * alpha);
  g.save();
  g.globalAlpha = alpha;
  g.translate(cx, cy);
  g.strokeStyle = pal.rim;
  g.lineWidth = Math.max(2 * FX_SCALE, baseR * FX_SCALE * 0.048);
  g.beginPath();
  g.arc(0, 0, R, 0, Math.PI * 2);
  g.stroke();
  g.strokeStyle = pal.ring;
  g.lineWidth = 1.4 * FX_SCALE;
  g.beginPath();
  g.arc(0, 0, R * 0.86, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = pal.tick;
  for (let i = 0; i < 12; i++) {
    const a = now / 2400 + (i * Math.PI) / 6;
    g.save();
    g.rotate(a);
    g.translate(R * 0.93, 0);
    g.rotate(Math.PI / 4);
    const ts = baseR * FX_SCALE * 0.042;
    g.fillRect(-ts, -ts, ts * 2, ts * 2);
    g.restore();
  }
  g.strokeStyle = pal.dash;
  g.lineWidth = 2 * FX_SCALE;
  g.setLineDash([10 * FX_SCALE, 7 * FX_SCALE]);
  g.lineDashOffset = now / 18;
  g.beginPath();
  g.arc(0, 0, R * 0.62, 0, Math.PI * 2);
  g.stroke();
  g.setLineDash([]);
  g.strokeStyle = pal.sat;
  g.fillStyle = pal.spark;
  g.lineWidth = 1.6 * FX_SCALE;
  for (let i = 0; i < 5; i++) {
    const a = -now / 1700 + (i * Math.PI * 2) / 5;
    const sx = Math.cos(a) * R * 0.74;
    const sy = Math.sin(a) * R * 0.74;
    g.beginPath();
    g.arc(sx, sy, baseR * FX_SCALE * 0.074, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(sx, sy, 1.5 * FX_SCALE, 0, Math.PI * 2);
    g.fill();
  }
  const core = g.createRadialGradient(0, 0, 0.5, 0, 0, R * 0.3);
  core.addColorStop(0, "rgba(255,255,255,0.95)");
  core.addColorStop(0.5, pal.coreMid);
  core.addColorStop(1, pal.coreEdge);
  g.fillStyle = core;
  g.beginPath();
  g.arc(0, 0, R * 0.3, 0, Math.PI * 2);
  g.fill();
  g.restore();
  if (charging) {
    // sparks converge INTO the core while the arrow draws back
    g.save();
    g.fillStyle = pal.spark;
    for (let i = 0; i < 8; i++) {
      const ph = ((now / 380) + i / 8) % 1;
      const a = i * 2.4 + now / 900;
      const rr = R * (1.7 - 1.35 * ph);
      g.globalAlpha = alpha * ph * 0.9;
      g.beginPath();
      g.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8, (2.4 - ph * 1.2) * FX_SCALE, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}

const PIERCE_PALETTE: ArrowArrayPalette = {
  glow: "#22d3ee", rim: "#cffafe", ring: "rgba(103,232,249,0.8)", tick: "#ecfeff",
  dash: "rgba(103,232,249,0.9)", sat: "#67e8f9", coreMid: "rgba(165,243,252,0.55)",
  coreEdge: "rgba(34,211,238,0)", spark: "#ecfeff",
};
const ARCANE_PALETTE: ArrowArrayPalette = {
  glow: "#a855f7", rim: "#e9d5ff", ring: "rgba(192,132,252,0.8)", tick: "#f5f3ff",
  dash: "rgba(192,132,252,0.9)", sat: "#c084fc", coreMid: "rgba(216,180,254,0.55)",
  coreEdge: "rgba(168,85,247,0)", spark: "#f5f3ff",
};
const ARC_PALETTE: ArrowArrayPalette = {
  glow: "#8b5cf6", rim: "#fef9c3", ring: "rgba(196,181,253,0.85)", tick: "#fef08a",
  dash: "rgba(253,224,71,0.9)", sat: "#c4b5fd", coreMid: "rgba(221,214,254,0.55)",
  coreEdge: "rgba(139,92,246,0)", spark: "#fef9c3",
};

// One pierce arrow's staged pose on its own clock (user
// 2026-12-15: 分开射出、间隔不要太大、要有向后拉然后射出的动作）.
// Arrow i (its index rides in e.mag) is nocked at i ×
// PIERCE_STAGGER_T: it condenses FORWARD inside the array, draws
// BACK PIERCE_PULL px over PIERCE_DRAW_T with a smoothstep pull
// that settles into a brief full-draw hold (a faint tension
// tremble at full draw), then releases from the drawn-back point
// and truly travels the road — continuous position, no teleport,
// no stretching. The sprite and procedural branches both read
// this pose, so they can never drift apart.
interface PiercePose {
  visible: boolean;
  flying: boolean;
  head: { x: number; y: number; ang: number };
  alpha: number;
  drawP: number;
  sinceLaunch: number;
  travel: number;
  launchX: number;
  launchY: number;
}
function piercePose(e: Effect, t: number, now: number): PiercePose {
  const idx = Math.min(2, Math.max(0, Math.round(e.mag ?? 0)));
  const startT = idx * PIERCE_STAGGER_T;
  const launchT = pierceLaunchT(idx);
  const base = projArc(e.x, e.y, e.x2, e.y2, 0, 30);
  const drawnOff = PIERCE_NOCK_FWD - PIERCE_PULL;
  const launchX = e.x + drawnOff * Math.cos(base.ang);
  const launchY = e.y + drawnOff * Math.sin(base.ang);
  if (t < startT) {
    return { visible: false, flying: false, head: base, alpha: 0, drawP: 0, sinceLaunch: -1, travel: 0, launchX, launchY };
  }
  if (t < launchT) {
    const p = (t - startT) / PIERCE_DRAW_T;
    // the pull: smoothstep over the first 86% of the draw, then a
    // held full draw — the arrow visibly travels BACK 58 px and
    // strains there for a beat before it is loosed
    const pullP = smooth01(Math.min(1, p / 0.86));
    const holdP = Math.min(1, Math.max(0, (p - 0.86) / 0.14));
    const tremble = Math.sin(now / 26 + idx * 2.3) * 1.2 * holdP;
    const off = PIERCE_NOCK_FWD - PIERCE_PULL * pullP + tremble;
    return {
      visible: true,
      flying: false,
      head: {
        x: e.x + off * Math.cos(base.ang),
        y: e.y + off * Math.sin(base.ang),
        ang: base.ang,
      },
      // condenses solid as it draws, so the pull reads on a real
      // arrow, not a fading ghost
      alpha: 0.2 + 0.8 * smooth01(Math.min(1, p / 0.3)),
      drawP: pullP,
      sinceLaunch: t - launchT,
      travel: 0,
      launchX,
      launchY,
    };
  }
  const sinceLaunch = t - launchT;
  const travel = Math.min(1, sinceLaunch / PIERCE_TRAVEL_T);
  return {
    visible: true,
    flying: true,
    head: projArc(launchX, launchY, e.x2, e.y2, travel, 30),
    alpha: travel < 1 ? 1 : Math.max(0, 1 - (sinceLaunch - PIERCE_TRAVEL_T) / 0.28),
    drawP: 1,
    sinceLaunch,
    travel,
    launchX,
    launchY,
  };
}

function drawPierceCircle(g: CanvasRenderingContext2D, cx: number, cy: number, t: number, now: number) {
  // The cyan array blooms open across the first arrow's draw,
  // sparks converging into the core while any arrow is still
  // drawing back, then holds through the three staggered releases
  // (each one pulses a ring out of the core and streams sparks
  // right along that arrow's row) and dissolves as they fly.
  const bloom = smooth01(Math.min(1, t / PIERCE_DRAW_T));
  const alpha = Math.min(1, t / 0.12) * (t > 0.85 ? Math.max(0, 1 - (t - 0.85) / 0.4) : 1);
  drawArrowArray(g, cx, cy, 62, bloom, alpha, t < pierceLaunchT(2), now, PIERCE_PALETTE);
  for (let a = 0; a < 3; a++) {
    const since = t - pierceLaunchT(a);
    if (since < 0 || since > 0.24) continue;
    const lp = since / 0.24;
    const rowY = cy + (a - 1) * 30;
    // release pulse: a ring expanding out of the core, one per shot
    g.save();
    g.strokeStyle = "#a5f3fc";
    g.lineWidth = (2.5 * (1 - lp) + 0.5) * FX_SCALE;
    g.globalAlpha = alpha * (1 - lp) * 0.55;
    g.beginPath();
    g.arc(cx, cy, (18 + 64 * lp) * FX_SCALE, 0, Math.PI * 2);
    g.stroke();
    // sparks streaming right along the loosed arrow's row
    g.fillStyle = "#ecfeff";
    for (let i = 0; i < 5; i++) {
      const ph = ((now / 380) + i / 5) % 1;
      const sx = cx + (10 + ph * 130) * FX_SCALE;
      const sy = rowY + Math.sin(i * 2.4) * 10 * FX_SCALE * (1 - ph);
      g.globalAlpha = alpha * (1 - ph) * (1 - lp) * 0.9;
      g.beginPath();
      g.arc(sx, sy, (2.2 - ph * 1.1) * FX_SCALE, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}


// ---------- 爆裂火球 rework (2026-12-14, user spec) ----------
// 起手： a fire array forms ROTATING above the elf's head and the
// ball is released OUT OF the array; 落地： shockwave flame front,
// fire pillar, molten debris and burning ground (fxFireballBlast,
// reworked again 2026-12-14 — no stacked round blobs). The array sprite
// is split radially once into an outer ring (the thick rune band)
// and an inner disc (the spell geometry), so the two counter-rotate
// as separate layers instead of one picture spinning rigidly.
let fireArrayCache: { outer: HTMLCanvasElement; inner: HTMLCanvasElement } | null = null;
function fireArrayLayers(): { outer: HTMLCanvasElement; inner: HTMLCanvasElement } | null {
  if (fireArrayCache) return fireArrayCache;
  const url = FX_URLS["fire-array"];
  if (!url) return null;
  const img = spriteImage(url);
  if (!imgReady(img)) return null;
  const make = (keep: (rr: number) => number): HTMLCanvasElement | null => {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const cg = c.getContext("2d");
    if (!cg) return null;
    cg.drawImage(img, 0, 0);
    const data = cg.getImageData(0, 0, c.width, c.height);
    const px = data.data;
    const cx = c.width / 2;
    const cy = c.height / 2;
    const R = c.width / 2;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const rr = Math.hypot(x - cx, y - cy) / R;
        const i = (y * c.width + x) * 4;
        px[i + 3] = (px[i + 3] ?? 0) * keep(rr);
      }
    }
    cg.putImageData(data, 0, 0);
    return c;
  };
  // outer band from rr≈0.60 out; inner geometry inside rr≈0.66;
  // the feathered overlap hides the seam while they counter-rotate
  const outer = make((rr) => Math.min(1, Math.max(0, (rr - 0.585) / 0.055)));
  const inner = make((rr) => Math.min(1, Math.max(0, (0.675 - rr) / 0.055)));
  if (!outer || !inner) return null;
  fireArrayCache = { outer, inner };
  return fireArrayCache;
}

function drawFireArray(g: CanvasRenderingContext2D, cx: number, cy: number, size: number, alpha: number, rot: number) {
  const layers = fireArrayLayers();
  if (!layers || alpha <= 0.01) return;
  fxGlow(g, cx, cy, size * 0.52, "#7c2a1c", 0.15 * alpha);
  g.save();
  g.globalAlpha = Math.min(1, alpha);
  g.globalCompositeOperation = "lighter";
  g.translate(cx, cy);
  g.rotate(rot);
  const dSize = size * FX_SCALE;
  g.drawImage(layers.outer, -dSize / 2, -dSize / 2, dSize, dSize);
  g.rotate(-rot * 2.35); // inner geometry counter-rotates against the band
  g.drawImage(layers.inner, -dSize / 2, -dSize / 2, dSize, dSize);
  g.restore();
  // flame tongues licking off the ring's rim: particles born on
  // the circumference, streaming outward and curling with the
  // rotation, cooling as they detach (2026-12-14 particle fire)
  drawFlamePlume(g, cx, cy - size * 0.3 * FX_SCALE, {
    width: size * 0.86,
    height: size * 0.34,
    time: performance.now() / 1000,
    seed: cx * 0.41,
    alpha: alpha * 0.8,
    count: 64,
    lean: Math.sin(rot * 2) * 6,
    baseSquash: 0.55,
  });
}

// ---- 爆裂火球 / 陨星坠落： user-prompt paintings, split layers ----
// (2026-12-14, user: 只能说你就是描着画了个形状内容一点都不对 —
// 禁止代码描形状） Both cards are the four hand-painted effects
// generated from the user's own English prompts, black backing
// keyed off and each painting split into layers with soft spatial
// masks (registry in fxSprites.ts, raw paintings under
// assets/raw/media-generation-user-*):
//   爆裂火球 painting -> ball (white-gold molten ball + tail),
//     pillar (crimson / gold-orange flame column), ground (gold
//     arcane cracks + shock ring lying on the floor)
//   陨星坠落 painting -> seal (golden talisman seal), rings
//     (concentric gold shock rings), vortex (dark-crimson
//     karmic-fire vortex surging across the floor)
//   落地撞击 painting -> ring (white-gold / crimson shock ring),
//     floor (magma-cracked shattered floor) — shared by both
//     landings at the touchdown instant
//   业火池 painting -> tongues (low flame tongues + embers),
//     surface (karmic-fire pool over scorched cracks) — the
//     meteor's residual burn zone (drawLavaPool below)
//
// 去贴图感 (2026-12-14, user: 这次还行，就是很像贴图）: whole-layer
// translate / scale / rotate / fade read as a sticker sliding over
// the scene, so no layer is ever drawn rigid any more. Every layer
// goes through fxLayer's mesh warp — the painting is cut into a
// grid of cells and each cell is affine-mapped onto displaced
// corners, so the artwork itself flows: flame tops sway and bulges
// travel up the pillar while its base stays planted, ground cracks
// breathe outward unevenly, the vortex shears in a slow swirl, the
// ball's tail undulates behind it. On top of the warp:
//   - edges melt into the night: each layer is pre-graded once
//     (fxLayerCanvas) — dark fringe pixels are pulled toward the
//     scene's deep indigo, the silhouette alpha is blurred inward
//     and the image borders feather out, so no hard cut-out edge
//     or black halo survives against the moonlit backdrop;
//   - brightness breathes: per-layer brightness / saturation
//     oscillation on incommensurate sines, synced with the light
//     spill each blast throws on the road;
//   - the ground answers: fxGroundContact lays a warm light pool
//     and a dark contact shadow under every landing, throws
//     blue-grey dust and ember debris outward along the deck, and
//     live particles (flame plume at the base, rising embers, ash
//     on dissipation) stitch the painting to the scene at its
//     seams instead of leaving it floating over the road.
// Ground layers stay perspective-squashed (sy < 1) so cracks and
// rings lie IN the road deck instead of hanging over its front face.

interface FxFlowOpts {
  t: number; // seconds, drives the warp waves
  ampX?: number; // horizontal sway amplitude, world px
  ampY?: number; // vertical sway amplitude, world px
  speed?: number; // wave speed multiplier
  phase?: number; // per-layer phase seed so layers never sync up
  // Which part of the layer stays planted while the rest flows:
  // "bottom" flame bases, "center" ground spreads (edges breathe),
  // "tail" the fireball's trailing tail, "none" free objects.
  pin?: "bottom" | "center" | "tail" | "none";
  bulge?: number; // travelling width bulge, fraction of layer width
  swirl?: number; // oscillating shear, for the karmic vortex
}

interface FxLayerOpts {
  ax?: number; // anchor x as a fraction of layer width
  ay?: number; // anchor y as a fraction of layer height
  sy?: number; // vertical squash (ground perspective / growth)
  rot?: number;
  comp?: GlobalCompositeOperation;
  flow?: FxFlowOpts; // non-uniform mesh warp; omit only for rigid UI-like pieces
  breathe?: number; // brightness / saturation breathing depth, 0..0.2
  feather?: "soft" | "ground" | "object"; // edge melt profile
}

// Pre-graded layer artwork, built once per (layer, feather profile):
// dark fringe pulled toward the night indigo, silhouette alpha
// blurred inward, image borders feathered. This is what stops the
// keyed painting from reading as a cut-out sticker — its dark
// edges become the scene's own darkness instead of a black rim.
const fxLayerCache = new Map<string, HTMLCanvasElement>();
function fxLayerCanvas(
  name: string,
  img: HTMLImageElement,
  feather: "soft" | "ground" | "object",
): HTMLCanvasElement | HTMLImageElement {
  const key = `${name}|${feather}`;
  const hit = fxLayerCache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const cg = c.getContext("2d");
  if (!cg) return img;
  cg.drawImage(img, 0, 0);
  // border feather fractions per side: flame bases stay planted
  // (small bottom feather), ground spreads melt on every side,
  // the talisman seal keeps most of its hard golden edge.
  const edge =
    feather === "ground"
      ? { l: 0.12, r: 0.12, t: 0.26, b: 0.2 }
      : feather === "object"
        ? { l: 0.035, r: 0.035, t: 0.035, b: 0.035 }
        : { l: 0.08, r: 0.08, t: 0.1, b: 0.02 };
  try {
    const data = cg.getImageData(0, 0, c.width, c.height);
    const px = data.data;
    const smooth = (v: number) => {
      const t = Math.min(1, Math.max(0, v));
      return t * t * (3 - 2 * t);
    };
    for (let y = 0; y < c.height; y++) {
      const v = y / c.height;
      const fy = smooth(v / edge.t) * smooth((1 - v) / edge.b);
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        const a = px[i + 3] ?? 0;
        if (a === 0) continue;
        const u = x / c.width;
        const fx = smooth(u / edge.l) * smooth((1 - u) / edge.r);
        px[i + 3] = a * fx * fy;
        // night grade: the darker and more transparent a pixel,
        // the more it becomes scene indigo instead of paint-black
        const lum = ((px[i] ?? 0) + (px[i + 1] ?? 0) + (px[i + 2] ?? 0)) / 765;
        const mixF = Math.min(
          0.55,
          (feather === "ground" ? 0.4 : 0.3) * Math.pow(1 - lum, 1.5) +
            (1 - a / 255) * 0.35,
        );
        if (mixF > 0.01) {
          px[i] = (px[i] ?? 0) + (18 - (px[i] ?? 0)) * mixF;
          px[i + 1] = (px[i + 1] ?? 0) + (24 - (px[i + 1] ?? 0)) * mixF;
          px[i + 2] = (px[i + 2] ?? 0) + (52 - (px[i + 2] ?? 0)) * mixF;
        }
      }
    }
    cg.putImageData(data, 0, 0);
  } catch {
    // tainted or unreadable pixels: fall through with the raw draw
  }
  // silhouette feather: multiply alpha by a blurred copy of itself
  // so the painted contour dissolves inward over a few px
  const mask = document.createElement("canvas");
  mask.width = c.width;
  mask.height = c.height;
  const mg = mask.getContext("2d");
  if (mg) {
    mg.filter = `blur(${feather === "ground" ? 9 : feather === "object" ? 3 : 7}px)`;
    mg.drawImage(img, 0, 0);
    cg.globalCompositeOperation = "destination-in";
    cg.drawImage(mask, 0, 0);
    cg.globalCompositeOperation = "source-over";
  }
  fxLayerCache.set(key, c);
  return c;
}

// Draws one split layer of a user-prompt painting, anchored at
// (cx, cy) by the layer's own anchor fractions (measured off the
// painting: ball centre, pillar base, ring centre, seal centre…).
// With opts.flow the layer is mesh-warped cell by cell — each cell
// affine-mapped onto wave-displaced corners — so the painting
// deforms non-uniformly and flows instead of sliding rigidly.
function fxLayer(
  g: CanvasRenderingContext2D,
  name: string,
  cx: number,
  cy: number,
  w: number,
  alpha: number,
  opts: FxLayerOpts = {},
) {
  if (alpha <= 0.01 || w < 2) return;
  const url = FX_URLS[name];
  if (!url) return;
  const img = spriteImage(url);
  if (!imgReady(img)) return;
  const src = fxLayerCanvas(name, img, opts.feather ?? "soft");
  w = w * FX_SCALE;
  const h = ((w * img.naturalHeight) / img.naturalWidth) * (opts.sy ?? 1);
  const ax = opts.ax ?? 0.5;
  const ay = opts.ay ?? 0.5;
  g.save();
  g.globalAlpha = Math.min(1, alpha);
  if (opts.comp) g.globalCompositeOperation = opts.comp;
  g.translate(cx, cy);
  if (opts.rot) g.rotate(opts.rot);
  const flow = opts.flow;
  const t = flow?.t ?? performance.now() / 1000;
  if (opts.breathe) {
    const ph = flow?.phase ?? 0;
    const b =
      1 +
      opts.breathe *
        (0.62 * Math.sin(t * 6.1 + ph) + 0.38 * Math.sin(t * 10.7 + ph * 1.9));
    g.filter = `brightness(${b.toFixed(3)}) saturate(${(1 + (b - 1) * 0.7).toFixed(3)})`;
  }
  if (!flow) {
    g.drawImage(src, -ax * w, -ay * h, w, h);
    g.restore();
    return;
  }
  const ampX = (flow.ampX ?? 6) * FX_SCALE;
  const ampY = (flow.ampY ?? 3) * FX_SCALE;
  const speed = flow.speed ?? 6;
  const phase = flow.phase ?? 0;
  const pin = flow.pin ?? "bottom";
  // displacement of the artwork point (u, v) at time t, world px.
  // Two incommensurate travelling waves per axis: the deformation
  // never repeats a visible period and neighbouring heights lag
  // each other, which is what makes it read as flowing matter.
  const disp = (u: number, v: number): { dx: number; dy: number } => {
    const pinW =
      pin === "bottom"
        ? Math.pow(1 - v, 1.35)
        : pin === "tail"
          ? Math.pow(1 - u, 1.2)
          : pin === "center"
            ? Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, u))), 0.7)
            : 1;
    let dx =
      ampX *
      pinW *
      (0.65 * Math.sin(t * speed + phase - v * 5.2 + u * 2.1) +
        0.35 * Math.sin(t * speed * 1.73 + phase * 1.7 + v * 9.1 - u * 3.3));
    let dy =
      ampY *
      pinW *
      (0.6 * Math.sin(t * speed * 0.83 + phase + 2.1 + u * 4.6 - v * 3.4) +
        0.4 * Math.sin(t * speed * 1.41 + phase * 2.3 - u * 7.2 + v * 5.0));
    if (flow.bulge) {
      // width bulges travelling along the layer (up the pillar,
      // outward across the ground) instead of a uniform pulse
      dx +=
        (u - 0.5) *
        w *
        flow.bulge *
        pinW *
        Math.sin(t * speed * 0.9 + phase - v * 6.0 + Math.abs(u - 0.5) * 3.2);
    }
    if (flow.swirl) {
      // oscillating shear: top and bottom counter-slide while the
      // sides counter-lift — a slow rotational churn in place
      const s = Math.sin(t * speed * 0.62 + phase);
      dx += flow.swirl * (v - 0.5) * h * 0.16 * s;
      dy += flow.swirl * (u - 0.5) * w * 0.045 * Math.cos(t * speed * 0.62 + phase);
    }
    return { dx, dy };
  };
  const cols = Math.min(16, Math.max(6, Math.round(w / 36)));
  const rows = Math.min(12, Math.max(4, Math.round(h / 36)));
  const swSrc = img.naturalWidth / cols;
  const shSrc = img.naturalHeight / rows;
  // corner grid, displaced once and shared by neighbouring cells
  const corners: Array<Array<{ x: number; y: number }>> = [];
  for (let r = 0; r <= rows; r++) {
    const row: Array<{ x: number; y: number }> = [];
    for (let cIdx = 0; cIdx <= cols; cIdx++) {
      const u = cIdx / cols;
      const v = r / rows;
      const d = disp(u, v);
      row.push({ x: -ax * w + u * w + d.dx, y: -ay * h + v * h + d.dy });
    }
    corners.push(row);
  }
  for (let r = 0; r < rows; r++) {
    for (let cIdx = 0; cIdx < cols; cIdx++) {
      const p00 = corners[r]?.[cIdx];
      const p10 = corners[r]?.[cIdx + 1];
      const p01 = corners[r + 1]?.[cIdx];
      if (!p00 || !p10 || !p01) continue;
      const sx = cIdx * swSrc;
      const sy = r * shSrc;
      // affine map: source cell coords -> displaced local coords
      const a = (p10.x - p00.x) / swSrc;
      const b = (p10.y - p00.y) / swSrc;
      const c2 = (p01.x - p00.x) / shSrc;
      const d2 = (p01.y - p00.y) / shSrc;
      g.save();
      g.transform(a, b, c2, d2, p00.x - a * sx - c2 * sy, p00.y - b * sx - d2 * sy);
      // 1px source overlap hides cell seams without doubling alpha
      g.drawImage(src, sx, sy, swSrc + 1, shSrc + 1, sx, sy, swSrc + 1, shSrc + 1);
      g.restore();
    }
  }
  g.restore();
}

function fxEaseOut(v: number): number {
  const t = Math.min(1, Math.max(0, v));
  return 1 - Math.pow(1 - t, 3);
}

// Ground contact for a fire landing: the road itself reacts, so
// the painting sits IN the scene instead of on it. A warm light
// pool spreads over the deck (breathing with the blast), a dark
// contact shadow anchors the front base edge, and at touchdown
// blue-grey dust and ember debris blast outward along the ground.
// bt = seconds since touchdown (pass a large value for a standing
// pool: contact + light only, no burst). intensity 0..1.
function fxGroundContact(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  rf: number,
  intensity: number,
  bt: number,
  scale = 1,
  now = 0,
) {
  if (intensity <= 0.01) return;
  const flick = 0.86 + 0.14 * Math.sin(now / 61) + 0.08 * Math.sin(now / 37 + 1.3);
  // warm light pool on the deck, wider than the effect itself
  g.save();
  g.globalCompositeOperation = "lighter";
  g.translate(x, y + 14);
  g.scale(1, 0.18);
  const poolR = 235 * FX_SCALE * rf * scale * (0.72 + 0.28 * fxEaseOut(bt / 0.4));
  const pool = g.createRadialGradient(0, 0, 1, 0, 0, poolR);
  pool.addColorStop(0, `rgba(255,150,64,${0.46 * intensity * flick})`);
  pool.addColorStop(0.55, `rgba(214,84,36,${0.26 * intensity * flick})`);
  pool.addColorStop(1, "rgba(160,44,24,0)");
  g.fillStyle = pool;
  g.beginPath();
  g.arc(0, 0, poolR, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // contact shadow: scorched dark core hugging the front base,
  // offset toward the viewer so the base edge reads as planted
  g.save();
  g.translate(x, y + 17);
  g.scale(1, 0.15);
  const shR = 128 * FX_SCALE * rf * scale;
  const shadow = g.createRadialGradient(0, 0, 1, 0, 0, shR);
  shadow.addColorStop(0, `rgba(4,6,16,${0.58 * intensity})`);
  shadow.addColorStop(0.7, `rgba(4,6,16,${0.32 * intensity})`);
  shadow.addColorStop(1, "rgba(4,6,16,0)");
  g.fillStyle = shadow;
  g.beginPath();
  g.arc(0, 0, shR, 0, Math.PI * 2);
  g.fill();
  g.restore();
  if (bt >= 1.15) return;
  // dust blast: night-blue-grey dust (warm near the core) thrown
  // outward along the deck, swelling and thinning as it travels
  const dustP = bt / 1.15;
  g.save();
  for (let i = 0; i < 34; i++) {
    const sd = x * 0.83 + i * 11.37;
    const dir = fxHash(sd) > 0.5 ? 1 : -1;
    const spd = (90 + fxHash(sd + 1) * 190) * FX_SCALE * rf * scale;
    const travel = spd * (1 - Math.pow(1 - dustP, 2.2)) * 0.62;
    const px = x + dir * (16 * FX_SCALE * rf + travel);
    const py =
      y + 10 - Math.sin(Math.min(1, dustP * 1.15) * Math.PI) * (10 + fxHash(sd + 2) * 22) * FX_SCALE * rf +
      dustP * 8;
    const size = (3 + dustP * 15) * FX_SCALE * (0.6 + fxHash(sd + 3) * 0.8) * rf;
    const warm = Math.max(0, 1 - travel / (170 * FX_SCALE * rf * scale));
    g.fillStyle =
      warm > 0.45
        ? `rgba(216,138,88,${(1 - dustP) * 0.44 * intensity})`
        : `rgba(144,152,186,${(1 - dustP) * 0.38 * intensity})`;
    g.beginPath();
    g.ellipse(px, py, size, size * 0.55, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  // ember debris on ballistic arcs, dying on their own paths
  fxShards(g, x, y + 2, seg(bt, 0, 0.85), x * 0.61 + 5, "#f2a65a", 16, 155 * rf * scale, 0.8, 3.1);
  fxShards(g, x, y + 2, seg(bt, 0.05, 0.95), x * 0.61 + 29, "#c94f26", 10, 105 * rf * scale, 0.65, 2.4);
}

// Ground lip (2026-12-16, user: 落地特效落地后和地面割裂感很强）:
// the after-subject foreground fxGroundContact cannot lay, because
// it draws before the subject. Dust drifting in front of the base
// edge, a lit contact line at the foot and grit settled against
// it — the same treatment geminiFx groundLip gives the painting
// cards, for the procedural landings here （爆裂火球 / 陨星 /
// 业火池 / 圣光锁链法阵）. w is the footprint width in world px.
function fxGroundLip(
  g: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  w: number,
  color: string,
  alpha: number,
  now: number,
  seed: number,
) {
  if (alpha <= 0.01) return;
  const a = Math.min(1, alpha);
  const rx = (w / 2) * FX_SCALE;
  g.save();
  for (let i = 0; i < 10; i++) {
    const sd = seed + 120 + i * 7.93;
    const p = (now / (2100 + fxHash(sd) * 1800) + fxHash(sd + 1)) % 1;
    const px = x + (fxHash(sd + 2) - 0.5) * 2 * rx * 0.94 + Math.sin(now / 800 + sd) * 6 * FX_SCALE;
    const py = baseY + 3 - p * 8 * FX_SCALE + fxHash(sd + 3) * 3;
    const sz = (7 + fxHash(sd + 4) * 12) * FX_SCALE * (0.75 + p * 0.65);
    g.fillStyle = `rgba(158,170,204,${0.2 * a * Math.sin(p * Math.PI)})`;
    g.beginPath();
    g.ellipse(px, py, sz, sz * 0.34, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.globalCompositeOperation = "screen";
  g.strokeStyle = color;
  g.globalAlpha = 0.42 * a;
  g.lineWidth = 2 * FX_SCALE;
  g.beginPath();
  g.ellipse(x, baseY + 2, rx * 0.92, rx * 0.92 * 0.15, 0, Math.PI * 0.14, Math.PI * 0.86);
  g.stroke();
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;
  g.fillStyle = `rgba(216,228,250,${0.45 * a})`;
  for (let i = 0; i < 12; i++) {
    const sd = seed + 200 + i * 5.41;
    const px = x + (fxHash(sd) - 0.5) * 2 * rx * 0.96;
    const py = baseY + 1 + fxHash(sd + 1) * 5;
    g.fillRect(px, py, 1.7 * FX_SCALE, 1.1 * FX_SCALE);
  }
  g.restore();
}

// Live embers rising off a painted flame body — the particle
// stitch between the artwork's top edge and the night air. Each
// ember loops on its own life, swaying as it climbs and cooling
// from gold to crimson; deterministic per seed.
function fxEmberRise(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  now: number,
  alpha: number,
  seed: number,
  count = 20,
) {
  if (alpha <= 0.01) return;
  w = w * FX_SCALE;
  h = h * FX_SCALE;
  const t = now / 1000;
  g.save();
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < count; i++) {
    const sd = seed + i * 7.93;
    const life = 0.9 + fxHash(sd + 1) * 0.9;
    const u = (t / life + fxHash(sd + 2)) % 1;
    const px =
      x + (fxHash(sd) - 0.5) * w * (1 - u * 0.35) +
      Math.sin(u * 6.5 + sd) * (4 + u * 13) * FX_SCALE;
    const py = y - u * h * (0.65 + fxHash(sd + 3) * 0.5);
    const a = alpha * Math.sin(u * Math.PI) * (0.35 + fxHash(sd + 4) * 0.6);
    if (a <= 0.01) continue;
    g.fillStyle = u < 0.4 ? "#ffd98a" : u < 0.75 ? "#f08a3c" : "#c94f26";
    g.globalAlpha = a;
    g.beginPath();
    g.arc(px, py, (2.3 - u * 1.3) * FX_SCALE * (0.7 + fxHash(sd + 5) * 0.7), 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// 落地撞击瞬间 (user prompt 3): the white-gold / crimson shock
// ring races horizontally across the floor while the shattered
// floor's magma cracks flare under it. Both layers warp as they
// expand — the ring's flanks travel at uneven speeds and the
// cracked floor breathes outward — never a rigid picture scaling.
// bt = seconds since touchdown; both fire cards share this beat,
// meteor bigger.
function fxImpactLayers(g: CanvasRenderingContext2D, x: number, y: number, rf: number, bt: number, scale: number, now: number) {
  const t = now / 1000;
  fxLayer(g, "user-impact-floor", x, y + 10, 500 * scale * rf * (0.6 + 0.4 * fxEaseOut(bt / 0.3)),
    0.92 * (1 - seg(bt, 0.35, 0.9)), {
      ax: 0.5, ay: 0.319, sy: 0.42, feather: "ground", breathe: 0.1,
      flow: { t, ampX: 7 * rf, ampY: 2.5, speed: 5.2, phase: x * 0.11, pin: "center", bulge: 0.055 },
    });
  fxLayer(g, "user-impact-ring", x, y + 12, (370 + 310 * fxEaseOut(bt / 0.55)) * scale * rf,
    1 - seg(bt, 0.05, 0.62), {
      ax: 0.5, ay: 0.789, sy: 0.65, feather: "ground", breathe: 0.12,
      flow: { t, ampX: 9 * rf, ampY: 3.5, speed: 7.4, phase: x * 0.11 + 2.4, pin: "center", bulge: 0.07 },
    });
}

// 爆裂火球's landing (reworked 2026-12-15 — user: 释放时是个
// 贴图飞来飞去 / 能做出火焰那种流动感吗): NO painting layers
// any more — not the pillar, not the ground cracks, not the
// impact ring, not the ball. The landing is one eruption of
// true flame tongues (flameFx drawTrueFlameBlast): the molten
// core splashes flat and bursts, tongues erupt from the strike
// ellipse stretching / necking / tearing as they climb, flank
// tongues roll over outward, ground tongues race along the
// road and stand up as they spend out, ballistic embers rain
// back through the column. Only the scene's own reaction stays
// from before: light pool, contact shadow, dust and debris on
// the deck, ash on dissipation.
// bt = seconds since touchdown; the effect clock ends at 1.08.
function fxFireballBlast(g: CanvasRenderingContext2D, x: number, y: number, rf: number, bt: number, now: number) {
  const env = Math.min(1, bt / 0.08) * (1 - seg(bt, 0.6, 1.08));
  fxGroundContact(g, x, y, rf, env, bt, 0.95, now);
  drawTrueFlameBlast(g, x, y, rf, bt, x * 0.71);
  fxGroundLip(g, x, y + 14, 300 * rf, "#fb923c", env, now, x * 0.71);
  // dissipation is ash dying on its own paths, not a picture fade
  fxAsh(g, x, y - 30 * FX_SCALE * rf, 120 * rf, "#e8a05c", seg(bt, 0.55, 1.08), x * 0.71, 16, 70);
}

// 陨星坠落's landing (user prompt 2): the golden talisman seal
// stamps down over the strike point and erupts into the painting's
// dark-crimson karmic-fire vortex, concentric gold rings expanding
// between seal and vortex, the shared impact beat underneath.
// The vortex churns with an oscillating shear while its base
// stays on the deck, the rings breathe unevenly, and the seal
// warps harder as it burns away. As the seal burns out the vortex
// settles into the 业火池 pool (drawLavaPool).
// bt = seconds since impact (clock ends ≈ 1.96).
function fxMeteorBlast(g: CanvasRenderingContext2D, x: number, y: number, rf: number, bt: number, now: number) {
  const t = now / 1000;
  const env = Math.min(1, bt / 0.1) * (1 - seg(bt, 1.35, 1.96));
  fxGroundContact(g, x, y, rf, env, bt, 1.14, now);
  fxGlow(g, x, y + 6, 230 * rf, "#8f2f1d",
    0.15 * env * (0.85 + 0.15 * Math.sin(now / 59 + 0.6) + 0.08 * Math.sin(now / 34)));
  fxImpactLayers(g, x, y, rf, bt, 1.08, now);
  // karmic-fire vortex surging across the floor, then settling —
  // swirl shear churns the painted flames in place
  const grow = fxEaseOut(bt / 0.45);
  const flick = 1 + 0.02 * Math.sin(now / 53 + 0.6) + 0.013 * Math.sin(now / 97);
  fxLayer(g, "user-talisman-vortex", x, y + 18, 515 * rf * (0.62 + 0.38 * grow),
    Math.min(1, bt / 0.1) * (1 - seg(bt, 1.3, 1.96)) *
      (0.95 + 0.05 * Math.sin(now / 71) + 0.03 * Math.sin(now / 33 + 2.1)),
    {
      ax: 0.5,
      ay: 0.883,
      sy: 0.92 * (0.5 + 0.5 * fxEaseOut(bt / 0.4)) * (1 - 0.18 * seg(bt, 1.2, 1.96)) * flick,
      feather: "soft",
      breathe: 0.11,
      flow: {
        t, ampX: 13 * rf * grow, ampY: 6 * rf, speed: 6.4,
        phase: x * 0.15, pin: "bottom", bulge: 0.04, swirl: 1,
      },
    });
  // particle stitch over the vortex base + embers off its crown
  drawFlamePlume(g, x, y + 16, {
    width: 300 * rf,
    height: 92 * rf * grow,
    time: t,
    seed: x * 0.43,
    alpha: 0.36 * env,
    count: 80,
    palette: "crimson",
    baseSquash: 0.16,
  });
  fxGroundLip(g, x, y + 16, 340 * rf, "#fb923c", env, now, x * 0.59);
  fxEmberRise(g, x, y - 46 * FX_SCALE * rf * grow, 330 * rf, 170 * rf, now, env, x * 0.59, 26);
  // concentric gold rings expanding out from under the seal —
  // a normal pass for the linework plus an additive pass so the
  // thin gold lines carry light over the vortex; both warp on
  // the same waves so they stay registered while they breathe
  const ringW = 450 * rf * (0.68 + 0.52 * fxEaseOut(bt / 0.85));
  const ringA = 0.95 * Math.min(1, bt / 0.08) * (1 - seg(bt, 0.9, 1.7));
  const ringFlow: FxFlowOpts = {
    t, ampX: 8 * rf, ampY: 3.5 * rf, speed: 5.6,
    phase: x * 0.15 + 4.2, pin: "center", bulge: 0.05,
  };
  fxLayer(g, "user-talisman-rings", x, y - 62 * FX_SCALE * rf, ringW, ringA,
    { ax: 0.5, ay: 0.5, feather: "soft", breathe: 0.08, flow: ringFlow });
  fxLayer(g, "user-talisman-rings", x, y - 62 * FX_SCALE * rf, ringW, ringA * 0.45,
    { ax: 0.5, ay: 0.5, comp: "lighter", feather: "soft", breathe: 0.08, flow: ringFlow });
  // the talisman seal hovering over it all: stamp-in overshoot,
  // slow rotation and bob while it holds, rising and warping
  // harder as it burns away into rising gold ash
  const stamp = 1.14 - 0.14 * fxEaseOut(bt / 0.18);
  const burn = seg(bt, 1.3, 1.92);
  const sealY = y - 158 * FX_SCALE * rf + Math.sin(now / 430) * 4 * FX_SCALE * rf - 22 * FX_SCALE * seg(bt, 1.25, 1.9);
  fxLayer(g, "user-talisman-seal", x, sealY,
    188 * rf * stamp, 1 - burn,
    {
      ax: 0.498, ay: 0.488, rot: 0.3 * bt, feather: "object", breathe: 0.07,
      flow: {
        t, ampX: (2.5 + 11 * burn) * rf, ampY: (2 + 8 * burn) * rf,
        speed: 5.2 + 4 * burn, phase: x * 0.21, pin: "none", bulge: 0.02 + 0.06 * burn,
      },
    });
  fxGlow(g, x, y - 158 * FX_SCALE * rf, 105 * rf, "#d9a441",
    0.2 * (1 - burn) * Math.min(1, bt / 0.12) * (0.85 + 0.15 * Math.sin(now / 47 + 1.1)));
  if (burn > 0) {
    fxAsh(g, x, sealY, 80 * rf, "#e8c476", burn, x * 0.67, 18, 85);
  }
  fxAsh(g, x, y - 24 * FX_SCALE * rf, 170 * rf, "#d98a4c", seg(bt, 1.3, 1.96), x * 0.73, 18, 76);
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
      // 陨星坠落 fallback (sequence/lava art not decoded yet),
      // staged on ABSOLUTE seconds t from the cast, mirroring
      // geminiFx exactly: five flowing-flame meteors rain over
      // the whole road (user 2026-12-15: 坠落不是贴图、要流动；
      // 全图范围伤害、多个陨星多处岩浆；不要同一速度同一高度，
      // 要有落差和时间差、时间差不要太大), each on its own
      // METEOR_FALLS entry — own entry delay, start height,
      // entry run, gravity curve and size — landing one by one
      // 0.06 s apart (0.82–1.06 s). Each impact point plays the
      // same talisman-seal / vortex landing as before at reduced
      // scale, started on its own rock's landing frame (the
      // engine's per-point damage frame) while later rocks are
      // still falling above it. Nothing exists on the ground
      // under a rock before it lands （全卡规则）.
      const t = k * e.dur;
      METEOR_IMPACT_XS.forEach((ix, i) => {
        const fall = METEOR_FALLS[i];
        if (fall && t >= fall.landT) fxMeteorBlast(g, ix, e.y, rankSc * 0.62, t - fall.landT, now);
      });
      METEOR_IMPACT_XS.forEach((ix, i) => {
        const fall = METEOR_FALLS[i];
        if (!fall || t < fall.delay || t >= fall.landT) return;
        const u = seg(t, fall.delay, fall.landT);
        const p = Math.pow(u, fall.ease);
        const rx = ix - fall.back * (1 - p);
        const ry = fall.topY + (e.y - 12 - fall.topY) * p;
        const local = t - fall.delay;
        drawTrueMeteorFall(g, rx, ry, 41 * rankSc * (0.86 + 0.3 * p) * fall.size, {
          time: now / 1000,
          seed: ix * 0.83 + i * 137.5,
          alpha: Math.min(1, local / 0.1 + 0.2),
          angle: Math.atan2(e.y - 12 - fall.topY, fall.back),
          speed: u,
          density: 0.55,
        });
      });
      return true;
    }

    case "judgment": {
      if (!fxReady("judgment-sword-clean")) return false;
      // the cross-sword drops VERTICALLY out of the sky directly
      // above the field's centre (user's latest 圣光审判 prompt:
      // locked-off side view, the massive radiant greatsword drops
      // straight down — no diagonal entry, no parabola): it starts
      // high over the plant point and accelerates earthward,
      // perfectly upright the whole way, and plants itself in the
      // middle of the ground — and that planting is what unleashes
      // the full-screen judgment (the engine times the damage to
      // this exact landing frame, k ≈ 0.385).
      // the CLEAN sword only (judgment-sword-clean: no swirls,
      // sparks or halo baked in — 全卡规则 2026-12-15), sized to
      // the sequence staging (149x324) with its tip planting at
      // e.y-14 exactly on k=0.385, the damage frame
      const drop = Math.pow(seg(k, 0, 0.385), 2.2); // gravity ease-in
      const swordH = 324 * rankSc;
      const tipY = e.y - 14 - (1 - drop) * 345;
      const cy = tipY - (0.98 - 0.5) * swordH * FX_SCALE;
      const alpha = k > 0.74 ? Math.max(0, 1 - (k - 0.74) * 3.8) : 1;
      // BEFORE the planting there are NO effects at all (user rule,
      // 2026-12-12): no light pillar around the fall, no halo over
      // the strike point, no full-screen light — just the colossal
      // sword of light itself plunging out of the sky. Every effect
      // (the glow, the full-field ring, the ground flare, the rays)
      // is born at the landing frame, in the k > 0.385 block below.
      if (k > 0.385) fxGlow(g, e.x, e.y - 150 * FX_SCALE, 315, "#fbbf24", 0.52 * alpha);
      fxSprite(g, "judgment-sword-clean", e.x, cy, 149 * rankSc, swordH, alpha, 0);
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
          g.lineWidth = 2.4 * FX_SCALE;
          g.beginPath();
          g.ellipse(e.x, e.y + 12, lp * W * 0.62 * FX_SCALE, lp * W * 0.19 * FX_SCALE, 0, 0, Math.PI * 2);
          g.stroke();
          g.strokeStyle = "rgba(255,255,255,0.85)";
          g.lineWidth = 1.6 * FX_SCALE;
          g.beginPath();
          g.ellipse(e.x, e.y + 12, lp * W * 0.44 * FX_SCALE, lp * W * 0.13 * FX_SCALE, 0, 0, Math.PI * 2);
          g.stroke();
          // the flare: a band of holy light racing along the
          // ground from edge to edge
          const flare = g.createLinearGradient(0, e.y - 4, 0, e.y + 30);
          flare.addColorStop(0, "rgba(254,243,199,0)");
          flare.addColorStop(0.45, `rgba(254,243,199,${0.34 * (1 - lp)})`);
          flare.addColorStop(1, "rgba(254,243,199,0)");
          g.fillStyle = flare;
          g.globalAlpha = 1;
          g.fillRect(BATTLE_VIEW_X, e.y - 4, BATTLE_VIEW_W, 34);
          g.restore();
        }
        // the exact-impact flash: one screen-wide golden wash
        // that spikes at the landing frame and is gone in a beat —
        // the shockwave's leading edge, not a lingering glow
        if (k < 0.55) {
          g.save();
          g.globalAlpha = (1 - (k - 0.385) / 0.165) * 0.20 * alpha;
          g.fillStyle = "#fde68a";
          g.fillRect(BATTLE_VIEW_X, BATTLE_VIEW_Y, BATTLE_VIEW_W, BATTLE_VIEW_H);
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
              for (let c = 0; c < 5; c++) {
                const seed = e.x * 0.37 + side * 13.7 + c * 29.3;
                const len = (120 + fxHash(seed) * 300) * FX_SCALE * crackP;
                const segs = 5;
                for (const [style, wdt] of [
                  ["rgba(217,119,6,0.35)", 4.6 * FX_SCALE],
                  ["rgba(253,224,71,0.95)", 2.1 * FX_SCALE],
                ] as Array<[string, number]>) {
                  g.strokeStyle = style;
                  g.lineWidth = wdt;
                  g.globalAlpha = crackA * (0.75 + 0.25 * Math.sin(now / 90 + c * 2.4));
                  g.beginPath();
                  let px = e.x;
                  let py = e.y + 13 + c * 3.5 * FX_SCALE;
                  g.moveTo(px, py);
                  for (let sg = 1; sg <= segs; sg++) {
                    px += side * (len / segs) * (0.7 + fxHash(seed + sg * 3.1) * 0.6);
                    py += (fxHash(seed + sg * 7.7) - 0.5) * 7 * FX_SCALE;
                    g.lineTo(px, py);
                  }
                  g.stroke();
                }
                // one short branch splitting off the main fissure
                g.strokeStyle = "rgba(253,224,71,0.8)";
                g.lineWidth = 1.5 * FX_SCALE;
                g.globalAlpha = crackA * 0.8;
                g.beginPath();
                const bx = e.x + side * len * (0.35 + fxHash(seed + 5) * 0.3);
                g.moveTo(bx, e.y + 13 + c * 3.5 * FX_SCALE);
                g.lineTo(bx + side * 26 * FX_SCALE * crackP, e.y + 13 + c * 3.5 * FX_SCALE + (fxHash(seed + 9) > 0.5 ? 9 : -6) * FX_SCALE);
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
          const ph = (150 + 130 * (1 - Math.abs(p - 2) / 2.4)) * FX_SCALE * (0.25 + 0.75 * smooth01(pp));
          const pw = (p === 2 ? 30 : 17) * FX_SCALE * (0.5 + 0.5 * pp);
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
          g.lineTo((178 + 30 * Math.sin(now / 300 + i)) * FX_SCALE, -8 * FX_SCALE);
          g.lineTo((178 + 30 * Math.sin(now / 300 + i)) * FX_SCALE, 8 * FX_SCALE);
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
        fxAsh(g, e.x, e.y - 30 * FX_SCALE, 60, "#fde68a", dp, e.x * 0.39, 14, 150);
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
        g.lineWidth = 2 * FX_SCALE;
        g.setLineDash([10 * FX_SCALE, 14 * FX_SCALE]);
        g.lineDashOffset = now / 9;
        g.beginPath();
        g.ellipse(cxp, cyp, 320 * FX_SCALE * (1.25 - gp * 0.35), 320 * FX_SCALE * (1.25 - gp * 0.35) * 0.45, 0, 0, Math.PI * 2);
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
        g.lineWidth = 2.2 * FX_SCALE;
        g.beginPath();
        g.ellipse(cxp, ROAD_Y + 14, wp * W * 0.52 * FX_SCALE, wp * W * 0.52 * FX_SCALE * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      g.save();
      g.globalAlpha = 0.75 * fade * Math.min(1, slam * 2);
      g.strokeStyle = "#fcd34d";
      g.lineWidth = 2 * FX_SCALE;
      g.setLineDash([10 * FX_SCALE, 14 * FX_SCALE]);
      g.lineDashOffset = now / 9;
      g.beginPath();
      g.ellipse(cxp, cyp, size * FX_SCALE * 0.56, size * FX_SCALE * 0.45, 0, 0, Math.PI * 2);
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
            const drift = (sIdx - 1) * dp * 16 * FX_SCALE;
            g.save();
            g.globalAlpha = 0.96 * (1 - dp);
            g.translate(cxp + drift * 0.6, cyp + drift);
            g.rotate(faceTurn * 0.12 + (sIdx - 1) * dp * 0.05);
            g.drawImage(img, 0, sy0, iw, ih / 3, (-size * FX_SCALE) / 2, -size * FX_SCALE * 0.485 + ((size * FX_SCALE * 0.97) / 3) * sIdx, size * FX_SCALE, (size * FX_SCALE * 0.97) / 3);
            g.restore();
          }
        }
        // cracks tearing across the dial as it breaks
        g.save();
        g.strokeStyle = "rgba(254,243,199,0.85)";
        g.lineWidth = 1.6 * FX_SCALE;
        g.globalAlpha = dp;
        for (let c = 0; c < 3; c++) {
          const sd = e.x * 0.31 + c * 17.3;
          const a0 = fxHash(sd) * Math.PI * 2;
          g.beginPath();
          let px = cxp;
          let py = cyp;
          g.moveTo(px, py);
          for (let sgIdx = 1; sgIdx <= 4; sgIdx++) {
            px += Math.cos(a0 + (fxHash(sd + sgIdx) - 0.5) * 0.9) * size * FX_SCALE * 0.11 * dp + Math.cos(a0) * size * FX_SCALE * 0.05;
            py += Math.sin(a0 + (fxHash(sd + sgIdx + 9) - 0.5) * 0.9) * size * FX_SCALE * 0.09 * dp + Math.sin(a0) * size * FX_SCALE * 0.04;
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
      g.lineWidth = 3 * FX_SCALE;
      g.save();
      g.rotate(-sweep);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -size * FX_SCALE * 0.21);
      g.stroke();
      g.restore();
      g.save();
      g.rotate(-sweep * 0.32);
      g.lineWidth = 2 * FX_SCALE;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -size * FX_SCALE * 0.15);
      g.stroke();
      g.restore();
      g.restore();
      return true;
    }
    case "holychain": {
      // 圣光锁链 (user 2026-12-15): ground formation forms first,
      // then five gold chains extend out of the GROUND and lock the
      // monster unit (drawHolyBinding). 起势： motes gather at the ground
      // point where the seal is about to form. 消散： gold ash lifts
      // off the seal as the binding burns out.
      if (k < 0.18) {
        fxGather(g, e.x, e.y + 4, 78, "#fde68a", k / 0.18, e.x * 0.43, 13, 0.85);
      }
      drawHolyBinding(g, e.x, e.y, e.x2, e.y2, k, now, 1 + 0.07 * (Math.max(1, e.mag ?? 1) - 1));
      fxAsh(g, e.x, e.y + 2, 90, "#fde68a", seg(k, 0.78, 1), e.x * 0.51, 10, 44);
      return true;
    }
    case "piercecircle": {
      // the launch array at the left of the screen (see the helper)
      drawPierceCircle(g, e.x, e.y, k * e.dur, now);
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
      // Draw, hold, loose — one arrow at a time (user 2026-12-15:
      // 分开射出、间隔不要太大、向后拉然后射出）: piercePose stages
      // this arrow on its own clock — nocked forward in the array,
      // drawn BACK 58 px over 0.3 s, a held full-draw beat, then
      // released 0.09 s after the previous shot and truly
      // travelling the row in PIERCE_TRAVEL_T (the engine's damage
      // delay is the same clock). The sprite is drawn at one fixed
      // size throughout — no stretching, ever.
      const pose = piercePose(e, k * e.dur, now);
      if (!pose.visible) return true;
      const head = pose.head;
      const alpha = pose.alpha;
      // release beat: a hard star flash at the array's mouth the
      // instant THIS arrow is loosed — each shot is its own event
      if (pose.flying && pose.sinceLaunch < 0.12) {
        const lp = pose.sinceLaunch / 0.12;
        fxGlow(g, e.x + 16, e.y, 44 * (1 - lp * 0.4), "#7dd3fc", 0.8 * (1 - lp));
        fxSprite(g, "star-burst", e.x + 30, e.y, 54 * (0.6 + lp * 0.7), 36 * (0.6 + lp * 0.7), 0.9 * (1 - lp), now / 260, "lighter");
      }
      // SHARP, not soft (user: the arrows read too blurry): the
      // glow hugging the head is pulled in tight and faint, and the
      // additive ghosts are thinned right down — the smear is gone.
      // While drawing, the head glow swells with the pull so the
      // full-draw moment reads as stored force about to release.
      if (pose.flying) {
        fxGlow(g, head.x, head.y, 32, "#7dd3fc", 0.3 * alpha);
      } else {
        fxGlow(g, head.x, head.y, 24 + 20 * pose.drawP, "#7dd3fc", (0.16 + 0.34 * pose.drawP) * alpha);
      }
      // two faint ghosts close behind the head — speed, not bulk
      for (const [gb, ga] of (pose.flying
        ? [
            [0.07, 0.13],
            [0.035, 0.22],
          ]
        : []) as Array<[number, number]>) {
        const gp = projArc(pose.launchX, pose.launchY, e.x2, e.y2, Math.max(0, pose.travel - gb), 30);
        fxSprite(g, "pierce-arrow", gp.x - Math.cos(gp.ang) * 64 * FX_SCALE, gp.y - Math.sin(gp.ang) * 64 * FX_SCALE, 310, 132, alpha * ga, gp.ang, "lighter");
      }
      fxSprite(g, "pierce-arrow", head.x - Math.cos(head.ang) * 64 * FX_SCALE, head.y - Math.sin(head.ang) * 64 * FX_SCALE, 310, 132, alpha * 0.98, head.ang);
      // a crisp VECTOR SPINE laid over the soft artwork in the
      // sprite's own frame (the artwork's shaft runs at local
      // y≈+3, tail ≈ −148, tip ≈ +120): a hard-edged bright shaft,
      // a faceted arrowhead and fletching fins, so the flying arrow
      // has a sharp readable silhouette instead of a glowing smudge
      g.save();
      g.translate(head.x - Math.cos(head.ang) * 64 * FX_SCALE, head.y - Math.sin(head.ang) * 64 * FX_SCALE);
      g.rotate(head.ang);
      g.scale(FX_SCALE, FX_SCALE);
      g.globalAlpha = alpha * 0.92;
      g.lineCap = "round";
      g.strokeStyle = "rgba(34,211,238,0.85)";
      g.lineWidth = (5.5) * FX_SCALE;
      g.beginPath();
      g.moveTo(-146, 3);
      g.lineTo(90, 3);
      g.stroke();
      g.strokeStyle = "rgba(255,255,255,0.98)";
      g.lineWidth = (2.2) * FX_SCALE;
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
      for (let i = 0; i < (pose.flying ? 4 : 0); i++) {
        const gp = projArc(pose.launchX, pose.launchY, e.x2, e.y2, Math.max(0, pose.travel - 0.05 - i * 0.055), 30);
        fxSprite(g, "star-burst", gp.x, gp.y - 6 + Math.sin(now / 130 + i * 2.2) * 4, 26 - i * 4, 18 - i * 3, alpha * (0.75 - i * 0.15), now / 300 + i * 1.9, "lighter");
      }
      return true;
    }
    case "doomarrow": {
      if (!fxReady("doom-arrow")) return false;
      // 终焉之箭 — ONE colossal MOONLIGHT arrow, the opposite of the
      // pierce arrows in every way: a single huge silver-white shaft,
      // a WIDE luminous ribbon trailing the whole arc, crescent moons
      // glinting in its wake, a heavy slow flight and a glow that
      // spills across the road. It rides the same shallow projectile
      // arc as any arrow shot — but at legendary scale. Sprite
      // halved 2026-12-17 with the sequence version (user: 箭的建模
      // 太大、没有飞行动画） so the loading fallback flies the same
      // readable size instead of reverting to the screen-wide arrow.
      // 起势 (k < 0.07): moonlight visibly CONVERGES on the staff orb
      // and the great arrow condenses out of it — it is gathered,
      // not spawned.
      const chargeK = DOOM_CHARGE_T / DOOM_DUR;
      if (k < chargeK) {
        const gp = k / chargeK;
        // draw-back （后拉）: the gather point pulls left as tension
        // builds, glow kept indigo-dim (no white wash, 2026-12-17)
        fxGather(g, e.x - 34 * gp * gp, e.y, 90, "#a5b4fc", gp, e.x * 0.37, 18, 0.85);
        fxGlow(g, e.x - 34 * gp * gp, e.y, 30 + 90 * gp, "#818cf8", 0.38 * gp);
        return true;
      }
      const p = seg(k, chargeK, (DOOM_CHARGE_T + DOOM_TRAVEL_T) / DOOM_DUR);
      const head = projArc(e.x, e.y, e.x2, e.y2, p, 36);
      const alpha = 0.97 * (k > 0.87 ? Math.max(0, 1 - (k - 0.87) * 7.7) : 1);
      // the ribbon: the flown arc re-stroked as a broad moonlight
      // band — outer halo pass, then a bright core pass
      if (p > 0.02) {
        for (const [wdt, style] of [
          [26 * FX_SCALE, "rgba(147,197,253,0.30)"],
          [9 * FX_SCALE, "rgba(219,234,254,0.55)"],
          [2.2 * FX_SCALE, "rgba(224,231,255,0.45)"],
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
      fxGlow(g, head.x, head.y, 110, "#a5b4fc", 0.35 * alpha);
      // crescents + big stars drifting in the wake
      for (let i = 0; i < 5; i++) {
        const gp = projArc(e.x, e.y, e.x2, e.y2, Math.max(0, p - 0.06 - i * 0.09), 36);
        if (i % 2 === 0) {
          g.save();
          g.globalAlpha = alpha * (0.75 - i * 0.11);
          g.fillStyle = "rgba(239,246,255,0.95)";
          drawCrescent(g, gp.x, gp.y - (14 + i * 3) * FX_SCALE, (8 - i) * FX_SCALE, now / 900 + i);
          g.restore();
        } else {
          fxSprite(g, "star-burst", gp.x, gp.y - 10, 44 - i * 5, 30 - i * 3, alpha * (0.7 - i * 0.1), now / 260 + i, "lighter");
        }
      }
      // ghost afterimages of the great arrow itself
      for (const [gb, ga] of [
        [0.08, 0.15],
        [0.04, 0.26],
      ] as Array<[number, number]>) {
        const gp = projArc(e.x, e.y, e.x2, e.y2, Math.max(0, p - gb), 36);
        fxSprite(g, "doom-arrow", gp.x - Math.cos(gp.ang) * 42 * FX_SCALE, gp.y - Math.sin(gp.ang) * 42 * FX_SCALE, 200, 355, alpha * ga, gp.ang - 2.04, "lighter");
      }
      // the sprite's arrow points down-left (head at its bottom-left,
      // ~2.04 rad); rotate that onto the flight direction
      fxSprite(g, "doom-arrow", head.x - Math.cos(head.ang) * 42 * FX_SCALE, head.y - Math.sin(head.ang) * 42 * FX_SCALE, 200, 355, alpha, head.ang - 2.04);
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
        const fg = g.createRadialGradient(e.x, e.y - 8, 1, e.x, e.y - 8, 92 * FX_SCALE * rankSc);
        fg.addColorStop(0, `rgba(255,255,255,${0.95 * (1 - fp)})`);
        fg.addColorStop(0.4, `rgba(191,219,254,${0.75 * (1 - fp)})`);
        fg.addColorStop(1, "rgba(147,197,253,0)");
        g.save();
        g.fillStyle = fg;
        g.beginPath();
        g.arc(e.x, e.y - 8, 92 * FX_SCALE * rankSc, 0, Math.PI * 2);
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
          drawCrescent(g, e.x + (fxHash(sd) - 0.5) * 90 * FX_SCALE * rankSc, e.y - (16 + fxHash(sd + 1) * 26) * FX_SCALE, (5 - i) * FX_SCALE, now / 800 + i);
        }
        g.restore();
      }
      fxAsh(g, e.x, e.y - 8, 60 * rankSc, "#bfdbfe", seg(k, 0.7, 1), seed + 41, 11, 40);
      return true;
    }
    case "fireball": {
      // 爆裂火球 (fire array 2026-12-14; TRUE FLAME rework
      // 2026-12-15 — user: 释放时是个贴图飞来飞去 / 火焰流动感):
      // no artwork at any beat. One clock in seconds
      // (t = k×dur, FIREBALL_DUR 2.2 s; e.x/e.y = her staff orb,
      // the array hangs above her head from that anchor):
      //   t 0–0.38    法阵成形 — the fire array unfolds rotating
      //               above her head, outer band and inner
      //               geometry counter-rotating
      //   t 0.25–0.52 凝聚 — a true flame ball condenses in the
      //               array's centre, its tongues swirling
      //               tangentially with the array's rotation
      //   t = 0.52    释放 — the ball launches OUT of the array;
      //               the array recoils, spins down, dissolves
      //   t 0.52–1.12 过程 — the boiling core rides its parabola,
      //               tongues streaming backward, stretching,
      //               necking and tearing off into the wake,
      //               embers shedding behind it
      //   t = 1.12    命中 — touchdown: damage/burn/sound settle
      //               on this frame (engine FIREBALL_FLY_T), and
      //               fxFireballBlast erupts true flame tongues
      //               to the effect's end.
      const rf = 1 + 0.13 * ((e.mag ?? 1) - 1);
      const t = k * e.dur;
      const ax = e.x - 6;
      const ay = e.y - 104; // array centre, above her head (orb y 248 → 144)
      // array rotation: spins up as it forms, fastest at the launch,
      // then winds down while it dissolves
      const rot =
        t < FIREBALL_LAUNCH_T
          ? 3.4 * Math.pow(t, 1.55)
          : 3.4 * Math.pow(FIREBALL_LAUNCH_T, 1.55) + 1.9 * (1 - Math.exp(-(t - FIREBALL_LAUNCH_T) / 0.16));
      if (t < 0.92) {
        const form = smooth01(Math.min(1, t / 0.38));
        const recoil = t > FIREBALL_LAUNCH_T ? seg(t, FIREBALL_LAUNCH_T, 0.92) : 0;
        const size = 158 * rf * (0.32 + 0.68 * form) * (1 + recoil * 0.16);
        const alpha = Math.min(1, t / 0.14) * (1 - smooth01(recoil));
        drawFireArray(g, ax, ay, size, alpha * 0.97, rot);
        if (t < 0.4) fxGather(g, ax, ay, 96 * rf, "#e07b2e", t / 0.4, e.x2 * 0.53, 12, 0.92);
      }
      if (t < FIREBALL_LAUNCH_T) {
        // condensing in the array's centre: the flame ball grows
        // out of the array's hollow, tongues swirling with its
        // rotation and already leaning along the launch tangent;
        // the swirl unwinds as the launch nears
        const cp = seg(t, 0.25, FIREBALL_LAUNCH_T);
        if (cp > 0) {
          const lift0 = lobLift(ax, ay, e.x2, e.y2);
          const head0 = projArc(ax, ay, e.x2, e.y2 - 38, 0.03, lift0);
          drawTrueFlameBall(g, ax, ay, (13 + 19 * smooth01(cp)) * rf, {
            time: now / 1000,
            seed: e.x2 * 0.61,
            alpha: Math.min(1, cp * 2.2),
            angle: head0.ang,
            swirl: 0.85 * (1 - cp * 0.75),
            stretch: 1 + cp * 0.14,
          });
        }
        return true;
      }
      if (t < FIREBALL_FLY_T) {
        const p = seg(t, FIREBALL_LAUNCH_T, FIREBALL_FLY_T);
        const lift = lobLift(ax, ay, e.x2, e.y2);
        // launch flare out of the array's mouth: a burst of
        // tongues tearing off the array rim, not a light spot
        if (p < 0.2) {
          const headL = projArc(ax, ay, e.x2, e.y2 - 38, Math.min(1, p + 0.02), lift);
          drawTrueFlameWake(
            g,
            [{ x: ax, y: ay, age: p * 0.55, ang: headL.ang }],
            30 * rf,
            e.x2 * 0.37,
            0.95 * (1 - p / 0.2),
          );
        }
        // the true flame ball on its parabola; it arrives with
        // its centre just above the strike point so the splash
        // in fxFireballBlast continues the motion. Core stretches
        // along the velocity at launch and again in the dive.
        const head = projArc(ax, ay, e.x2, e.y2 - 38, p, lift);
        const wakePts: Array<{ x: number; y: number; age: number; ang: number }> = [];
        for (let i = 1; i <= 7; i++) {
          const back = i * 0.042;
          const q = Math.max(0, p - back);
          const wp = projArc(ax, ay, e.x2, e.y2 - 38, q, lift);
          wakePts.push({ x: wp.x, y: wp.y, age: back * 1.15, ang: wp.ang });
        }
        drawTrueFlameWake(g, wakePts, 26 * rf, e.x2 * 0.61, 0.9);
        const stretch =
          1.06 +
          0.22 * Math.max(0, 1 - p / 0.16) +
          0.16 * smooth01(seg(p, 0.78, 1));
        drawTrueFlameBall(g, head.x, head.y, 32 * rf, {
          time: now / 1000,
          seed: e.x2 * 0.61,
          alpha: 1,
          angle: head.ang,
          stretch,
        });
        return true;
      }
      // touchdown and after: the true-flame eruption
      fxFireballBlast(g, e.x2, e.y2, rf, t - FIREBALL_FLY_T, now);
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
    case "shatter": {
      if (!fxReady("ice-crystal")) return false;
      const sc = 1 + 0.16 * ((e.x2 || 1) - 1);
      const grow = Math.min(1, k * 2.4);
      fxGlow(g, e.x, e.y + 12, 70 * sc, "#c4b5fd", 0.46 * (1 - k * 0.5));
      // the crystal ERUPTS out of the ground: clipped growth reveal
      // instead of a whole picture scaling up
      if (!fxGrowB(g, "ice-crystal", e.x, e.y + 16, 86 * sc, 100 * sc, 1 - Math.max(0, k - 0.55) * 2, grow, 1, true)) {
        fxSprite(g, "ice-crystal", e.x, e.y + 16 - 50 * FX_SCALE * sc * grow, 86 * sc, 100 * sc, 1 - Math.max(0, k - 0.55) * 2, Math.PI + Math.sin(now / 150) * 0.05);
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
        fxSprite(g, "ice-crystal", e.x, e.y + 12 - 39 * FX_SCALE * sc * grow, 78 * sc, 91 * sc, (1 - k * k) * (1 - melt * 0.5), Math.PI);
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
    case "dragonfire":
      // 古龙吐息： the resident dragon and its breath are drawn by
      // drawAncientDragon after the effects pass (flame first,
      // solid dragon over the root) — the effect itself only
      // carries the ambient light. Always handled here so no
      // legacy dragon ever flashes.
      return true;
    default:
      return false;
  }
}

// ---------- battle scene ----------
// B 卡通夸张风（2026-12-17）：背景/路面由 cartoon.ts 代码绘制
// （平涂夜空、大月亮、云团、远山城堡、墓碑枯树、大石板路），
// 路面几何与旧版一致（standing line deckTop = ROAD_Y + 6）。
export function drawScene(g: CanvasRenderingContext2D, s: BattleState, assets: DrawAssets, now: number) {
  if (s.shake > 0.25) {
    g.translate((Math.random() - 0.5) * s.shake * 2, (Math.random() - 0.5) * s.shake * 1.4);
  }
  void assets;
  drawCartoonBackground(g, BATTLE_VIEW_X, BATTLE_VIEW_Y, BATTLE_VIEW_W, BATTLE_VIEW_H, now);

  // Zones (under monsters)
  for (const z of s.zones) {
    // 普通卡区域（毒刺/毒雾/燃烧地面）走 normalFx 纯代码单主体，
    // 不再用绘画贴图（2026-12-17 用户：单主体真动态不贴图）
    if (drawNormalZone(g, z.kind, z.x, z.y, z.r, z.t / z.dur, now, z.dur - z.t, z.star ?? 1)) continue;
    if (drawCartoonZone(g, z.kind, z.x, z.y, z.r, z.t / z.dur, now, z.dur - z.t)) continue;
    // Gemini original paintings first (geminiFx.ts); legacy zone art
    // only while those layers are still decoding
    if (drawGeminiZone(g, z.kind, z.x, z.y, z.r, z.t / z.dur, now, z.dur - z.t, z.star)) continue;
    drawZone(g, z.kind, z.x, z.y, z.r, z.t / z.dur, now, z.dur - z.t, z.star);
  }

  // 古龙吐息's resident dragon draws later, after the effects
  // pass: it circles in front of the tower spire and its flame
  // rakes over the monsters, head solid over the flame root
  // (see drawAncientDragon). Nothing of the dragon is painted
  // before drawTower, so the tower can never cut it off.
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
  const barTops = sorted.map((m) => drawMonster(g, m, now));

  // 月光藤蔓 front strands (cage artwork only) OVER the bodies
  // (the monster shows through the gaps), then the HP bars / badges
  // on top of everything so they stay readable inside the cage.
  drawCartoonVineFront(g, s, now);
  // 世界树根须： ONE keyed roots layer per bound monster, over its
  // body (gaps show the monster), under the HP bars — drawn here
  // with the other body-covering layers, not at the end of the
  // scene where it used to plaster over damage numbers too. Empty
  // road gets nothing: no monster, no roots.
  for (const m of sorted) {
    if (m.dead || m.rootBindT <= 0) continue;
    drawCartoonRoots(g, m, now);
  }
  sorted.forEach((m, i) => drawMonsterBars(g, m, barTops[i] ?? -m.r * 2, now));

  // Projectiles（卡通月光球 / 敌方火球血球骨头）
  for (const p of s.projectiles) {
    drawCartoonProjectile(g, p.x, p.y, p.hostile, p.kind, now);
  }

  // Demon gears （恶魔齿轮）: the demon head and its chained gears are
  // drawn from live engine state (their cycle lasts seconds, far
  // longer than a one-shot effect).
  drawCartoonDemon(g, s, now);

  // 疾风波 4★ tornadoes travel over the road in front of the
  // monsters they are about to catch (live engine state).
  drawNormalTornadoes(g, s, now);

  // Effects
  for (const e of s.effects) {
    if (e.delay && e.delay > 0) continue; // staggered volley beat not due yet
    const k = 1 - e.t / e.dur;
    // sprite-based card VFX first; unhandled kinds (and sprites still
    // loading) fall through to the legacy procedural branches below
    // Gemini original paintings are every card's visual now; the
    // sprite/procedural branches below are loading fallbacks only
    // 普通卡六张走 normalFx 纯代码单主体四段（2026-12-17 重做），
    // 贴图层对普通卡关闭；技能卡照旧
    if (drawNormalEffect(g, e, k, now)) continue;
    if (drawCartoonEffect(g, s, e, k, now)) continue;
    if (drawGeminiEffect(g, s, e, k, now)) continue;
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
      g.lineWidth = (1.4) * FX_SCALE;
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
      drawPierceCircle(g, e.x, e.y, k * e.dur, now);
    } else if (e.kind === "pierce") {
      // 精灵贯穿箭， procedural twin of the sprite treatment: a SLIM
      // blue-white starlight arrow (faceted ice-blue head, moonlit
      // shaft) — one of THREE parallel arrows the cast sends down
      // neighbouring rows — with small swirling light rings and
      // four-point star sparkles in its wake. Same staged pose as
      // the sprite version (piercePose): nocked forward, drawn
      // BACK, held at full draw, then loosed 0.09 s after the
      // previous arrow down the same shallow projectile arc.
      const pose = piercePose(e, k * e.dur, now);
      if (pose.visible) {
      const head = pose.head;
      const hx = head.x;
      const hy = head.y;
      const ang = head.ang;
      g.globalAlpha = pose.alpha;
      for (let i = 0; i < (pose.flying ? 4 : 0); i++) {
        const f = i / 4;
        const wx = hx - Math.cos(ang) * (30 + f * 90);
        const wy = hy - Math.sin(ang) * (30 + f * 90) + Math.sin(now / 130 + i * 2.2) * 5;
        g.strokeStyle = "rgba(147,197,253,0.55)";
        g.lineWidth = (1.8) * FX_SCALE;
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
      if (pose.flying) {
        g.strokeStyle = "rgba(191,219,254,0.5)";
        g.lineWidth = (2.2) * FX_SCALE;
        g.beginPath();
        for (let i = 0; i <= 10; i++) {
          const pt = projArc(pose.launchX, pose.launchY, e.x2, e.y2, (pose.travel * i) / 10, 30);
          if (i === 0) g.moveTo(pt.x, pt.y);
          else g.lineTo(pt.x, pt.y);
        }
        g.stroke();
      }
      g.globalAlpha = 1;
      }
    } else if (e.kind === "holychain") {
      // 圣光锁链 fallback (same staging as the sprite path): the
      // ground formation forms, then five asset chains extend out
      // of the GROUND and lock the SAME target; golden runes burn
      // in the air around the binding. Nothing falls from the sky.
      // Anchors: e.x/e.y = the target's ground point, e.x2/e.y2 =
      // the target itself.
      const tx = e.x2;
      const ty = e.y2;
      g.globalAlpha = 1 - k * 0.5;
      drawHolyBinding(g, e.x, e.y, tx, ty, k, now, 1 + 0.07 * (Math.max(1, e.mag ?? 1) - 1));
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
        g.lineWidth = (1.6) * FX_SCALE;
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
      g.lineWidth = (1.8) * FX_SCALE;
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
        g.strokeStyle = "#9c3a22";
        g.lineWidth = (2) * FX_SCALE;
        g.beginPath();
        g.ellipse(e.x, e.y + 14, (46 - wk * 16) * sc * FX_SCALE * FX_SCALE, (46 - wk * 16) * sc * FX_SCALE * 0.34, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = "rgba(254,215,170,0.8)";
        g.lineWidth = (1.4) * FX_SCALE;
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
        g.lineWidth = (3.6 - bk * 1.8) * FX_SCALE;
        g.beginPath();
        g.ellipse(e.x, e.y + 13, (20 + bk * 128) * sc * FX_SCALE * FX_SCALE, (20 + bk * 128) * sc * FX_SCALE * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = `rgba(251,146,60,${0.8 * (1 - bk)})`;
        g.lineWidth = (2) * FX_SCALE;
        g.beginPath();
        g.ellipse(e.x, e.y + 13, (12 + bk * 96) * sc * FX_SCALE * FX_SCALE, (12 + bk * 96) * sc * FX_SCALE * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = `rgba(254,215,170,${0.55 * (1 - bk)})`;
        g.lineWidth = (1.6) * FX_SCALE;
        g.beginPath();
        g.arc(e.x, e.y, (18 + bk * 104) * sc * FX_SCALE * FX_SCALE, 0, Math.PI * 2);
        g.stroke();
        // rolling vortex: two flame arcs chasing around the dome
        for (let i = 0; i < 2; i++) {
          const a0 = now / 110 + i * Math.PI + e.x * 0.01;
          g.strokeStyle = i === 0 ? "rgba(255,237,213,0.9)" : "rgba(253,186,116,0.75)";
          g.lineWidth = (3 - i) * FX_SCALE;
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
        g.lineWidth = (1.6) * FX_SCALE;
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
        g.lineWidth = (4.5 - (i % 3) * 0.8) * FX_SCALE;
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
        g.ellipse(0, 0, 7 * sc * FX_SCALE * FX_SCALE, 3 * sc * FX_SCALE * FX_SCALE, 0, 0, Math.PI * 2);
        g.fill();
        g.rotate(1.3);
        g.beginPath();
        g.ellipse(0, 0, 5.5 * sc * FX_SCALE * FX_SCALE, 2.4 * sc * FX_SCALE * FX_SCALE, 0, 0, Math.PI * 2);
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
      g.ellipse(e.x, e.y + 12, 52 * sc * FX_SCALE * FX_SCALE, 16 * sc * FX_SCALE * FX_SCALE, 0, 0, Math.PI * 2);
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
      g.lineWidth = (1.6) * FX_SCALE;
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
      g.ellipse(e.x, baseY, 40 * sc * FX_SCALE * FX_SCALE, 11 * sc * FX_SCALE * FX_SCALE, 0, 0, Math.PI * 2);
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
      const tSec = k * e.dur;
      const p = tSec < DOOM_CHARGE_T ? 0 : Math.min(1, (tSec - DOOM_CHARGE_T) / DOOM_TRAVEL_T);
      const head = projArc(e.x, e.y, e.x2, e.y2, p, 36);
      // draw-back （后拉， 2026-12-17): pulled left through the
      // charge, released into the flight over its first third;
      // fades in while condensing instead of popping full-white
      const doomCp = Math.min(1, tSec / DOOM_CHARGE_T);
      const doomPull = tSec < DOOM_CHARGE_T ? 60 * doomCp * doomCp : 60 * Math.max(0, 1 - p * 3);
      const ax = head.x - doomPull;
      const ay = head.y;
      const ang = head.ang;
      g.globalAlpha = tSec < DOOM_CHARGE_T ? 0.25 + 0.6 * doomCp : 0.95;
      // moonlight trail: a broad fading ribbon following the flown
      // arc, with four-point stars twinkling along it (flight only —
      // during the draw-back there is no trail yet)
      if (p > 0.02) {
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
      }
      // the giant arrow, drawn 1.75x the old doom arrow's size
      g.save();
      g.translate(ax, ay);
      g.rotate(ang);
      g.scale(1.75 * (tSec < DOOM_CHARGE_T ? 0.85 + 0.15 * doomCp : 1), 1.75);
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
        g.ellipse(e.x, e.y + 12, (16 + bk * 10) * sc * FX_SCALE * FX_SCALE, 6 * sc * FX_SCALE * FX_SCALE, 0, 0, Math.PI * 2);
        g.fill();
        const core = g.createRadialGradient(e.x, e.y, 1, e.x, e.y, 20 * sc);
        core.addColorStop(0, "rgba(255,255,255,0.95)");
        core.addColorStop(0.55, "rgba(147,197,253,0.55)");
        core.addColorStop(1, "rgba(37,99,235,0)");
        g.fillStyle = core;
        g.beginPath();
        g.arc(e.x, e.y, 20 * sc * FX_SCALE * FX_SCALE, 0, Math.PI * 2);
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
          g.lineWidth = (2.6) * FX_SCALE;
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
      g.lineWidth = (3) * FX_SCALE;
      g.beginPath();
      g.arc(e.x, e.y, R, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = (1.4) * FX_SCALE;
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
      g.lineWidth = (3.6) * FX_SCALE;
      g.beginPath();
      g.moveTo(e.x, e.y);
      g.lineTo(e.x + Math.cos(hA) * R * 0.42, e.y + Math.sin(hA) * R * 0.42);
      g.stroke();
      g.lineWidth = (2.2) * FX_SCALE;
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
      g.lineWidth = (1.8) * FX_SCALE;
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
        g.lineWidth = (2.2) * FX_SCALE;
        for (const rr2 of [46, 34]) {
          g.beginPath();
          g.ellipse(cx, groundY, rr2 * sc * FX_SCALE * FX_SCALE, rr2 * sc * FX_SCALE * 0.3, 0, 0, Math.PI * 2);
          g.stroke();
        }
        g.fillStyle = "rgba(254,249,195,0.9)";
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.4;
          g.beginPath();
          g.arc(cx + Math.cos(a) * 40 * sc * FX_SCALE * FX_SCALE, groundY + Math.sin(a) * 12 * sc * FX_SCALE * FX_SCALE, 1.7, 0, Math.PI * 2);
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
      g.arc(0, guardY - 26 * sc * FX_SCALE * FX_SCALE, 5 * sc * FX_SCALE * FX_SCALE, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#fff7ed";
      g.beginPath();
      g.arc(0, guardY - 26 * sc * FX_SCALE * FX_SCALE, 2 * sc * FX_SCALE * FX_SCALE, 0, Math.PI * 2);
      g.fill();
      g.restore();
      // ---- impact: a shock ring blasting across the WHOLE field,
      // fanned rays, debris, feathers ----
      if (impacted) {
        g.strokeStyle = `rgba(254,240,138,${0.9 * (1 - ik)})`;
        g.lineWidth = (3.4 - ik * 1.6) * FX_SCALE;
        g.beginPath();
        g.ellipse(cx, groundY, (26 + ik * W * 0.58) * sc * FX_SCALE * FX_SCALE, (26 + ik * W * 0.58) * sc * FX_SCALE * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - ik)})`;
        g.lineWidth = (1.8) * FX_SCALE;
        g.beginPath();
        g.ellipse(cx, groundY, (14 + ik * W * 0.4) * sc * FX_SCALE * FX_SCALE, (14 + ik * W * 0.4) * sc * FX_SCALE * 0.3, 0, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = "rgba(254,240,138,0.8)";
        g.lineWidth = (2.2) * FX_SCALE;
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
        g.lineWidth = (0.9) * FX_SCALE;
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

  // 古龙吐息 resident dragon: circling the top-left corner (or
  // swooping in to breathe) over the field, under the float
  // texts so damage numbers stay readable through the flame.
  drawAncientDragon(g, s, now);

  // Floating texts (damage numbers get thousands separators on
  // the x40 balance scale; short counts/percents stay untouched).
  // 打击感： crit / execute numbers carry a scale — bigger, with a
  // dark outline so they pop off the field.
  g.textAlign = "center";
  for (const f of s.floats) {
    if (f.kind) continue; // reaction plates draw after ambience
    const sc = f.scale ?? 1;
    g.font = `900 ${Math.round(15 * sc)}px system-ui, sans-serif`;
    g.globalAlpha = Math.min(1, f.t * 2);
    const label = f.text.replace(/\d{4,}/g, (m) => Number(m).toLocaleString("en-US"));
    if (sc > 1) {
      g.lineWidth = 4;
      g.strokeStyle = "rgba(36,17,51,0.9)";
      g.strokeText(label, f.x, f.y);
    }
    g.fillStyle = f.color;
    g.fillText(label, f.x, f.y);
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
      if (e.delay && e.delay > 0) continue;
      const k = 1 - e.t / e.dur;
      const env = fxEnv(k);
      let rgb: string | null = null;
      let cx = e.x;
      let cy = e.y - 50;
      let strength = 0;
      let radius = 760 * FX_SCALE;
      switch (e.kind) {
        case "explosion": rgb = "249,115,22"; strength = 0.13 * env; break;
        case "meteor": {
          // Ambient lava light builds rock by rock: dark while
          // all five are still falling, brighter with each
          // staggered landing (METEOR_FALLS), full once the
          // whole road is lava.
          rgb = "249,115,22";
          const landed = METEOR_FALLS.filter((f) => k * e.dur >= f.landT).length;
          strength = 0.055 * (landed / METEOR_FALLS.length) * env;
          break;
        }
        case "judgment": rgb = "251,191,36"; strength = k >= 0.385 ? 0.16 * env : 0; cy = e.y - 130; break;
        case "timecircle": rgb = "245,158,11"; strength = 0.13 * env; cy = e.y; pressure = Math.max(pressure, 0.45 * env); break;
        case "hellgate": rgb = "239,68,68"; strength = 0.15 * env; cy = e.y - 90; pressure = Math.max(pressure, 0.35 * env); break;
        // doomarrow intentionally absent (user 2026-12-18: 释放开始
        // 屏幕一阵光暗一下，去掉）: no fullscreen dim, vignette
        // pressure or glow wash for 终焉之箭 — only the array and
        // the arrow itself are drawn (cartoon.ts), brightness held.
        case "piercecircle": rgb = "34,211,238"; strength = 0.07 * env; break;
        case "dragonfire": rgb = "251,146,60"; strength = 0.08 * env; cx = W / 2; cy = ROAD_Y - 70; break;
        case "windwave": rgb = "153,246,228"; strength = (e.x2 >= 3 ? 0.07 : 0.035) * env; cx = e.x; cy = ROAD_Y - 60; break;
        case "holychain": rgb = "251,191,36"; strength = 0.07 * env; break;
        default: break;
      }
      if (rgb && strength > 0.004) {
        const grad = g.createRadialGradient(cx, cy, 10, cx, cy, radius);
        grad.addColorStop(0, `rgba(${rgb},${strength})`);
        grad.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = grad;
        g.fillRect(BATTLE_VIEW_X, BATTLE_VIEW_Y, BATTLE_VIEW_W, BATTLE_VIEW_H);
      }
      // impact flashes: one hard beat of full-frame light the moment
      // a meteor / the judgment sword actually lands — for the
      // meteor rain, one smaller beat per staggered landing.
      let flash = 0;
      let flashRgb = "255,220,160";
      if (e.kind === "meteor") {
        const age = k * e.dur;
        for (const f of METEOR_FALLS)
          if (age >= f.landT && age < f.landT + 0.14)
            flash = Math.max(flash, (1 - (age - f.landT) / 0.14) * 0.04);
      }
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
        g.fillRect(BATTLE_VIEW_X, BATTLE_VIEW_Y, BATTLE_VIEW_W, BATTLE_VIEW_H);
      }
    }
    g.restore();
    // 迷雾领域 stage dimming (fxFlow drawLegendaryDimming,
    // user-supplied 2026-12-13): while a mist zone holds, the whole
    // stage sinks darker under the fog — the flat legendary dim
    // laid once per frame at the strongest mist zone's own life
    // envelope, so it deepens as the fog condenses and lifts as the
    // fog thins, and never stacks when two zones overlap.
    let mistDim = 0;
    for (const z of s.zones) {
      if (z.kind !== "mist") continue;
      const zFrac = z.t / z.dur;
      const zEnv = Math.min(1, (1 - zFrac) * 6 + 0.12) * Math.min(1, zFrac * 3.5 + 0.08);
      mistDim = Math.max(mistDim, zEnv);
    }
    if (mistDim > 0.02) drawLegendaryDimming(g, BATTLE_VIEW_W, BATTLE_VIEW_H, 0.16 * mistDim, BATTLE_VIEW_X, BATTLE_VIEW_Y);
    if (pressure > 0.02) {
      const vg = g.createRadialGradient(
        BATTLE_VIEW_X + BATTLE_VIEW_W / 2, BATTLE_VIEW_Y + BATTLE_VIEW_H * 0.46, BATTLE_VIEW_H * 0.42,
        BATTLE_VIEW_X + BATTLE_VIEW_W / 2, BATTLE_VIEW_Y + BATTLE_VIEW_H * 0.46, BATTLE_VIEW_H * 1.05,
      );
      vg.addColorStop(0, "rgba(3,4,14,0)");
      vg.addColorStop(1, `rgba(3,4,14,${0.4 * Math.min(1, pressure)})`);
      g.fillStyle = vg;
      g.fillRect(BATTLE_VIEW_X, BATTLE_VIEW_Y, BATTLE_VIEW_W, BATTLE_VIEW_H);
    }
  }

  // 时间停滞只留单主体：cartoon.ts 的金色大时钟（timecircle 特效）。
  // 旧版背景大时钟贴图层（timeclock + 扫针）已删（2026-12-17 用户：
  // 还有一层动画没删掉），这里只保留一层淡金色全场色调表示停滞中，
  // 随停滞形成加深、末段解冻淡出。
  if (s.timeStop > 0) {
    const tsMax = Math.max(0.01, s.timeStopMax || s.timeStop);
    const tsAge = 1 - s.timeStop / tsMax; // 0 at the cast → 1 at expiry
    const form = smooth01(Math.min(1, tsAge / 0.2));
    const thaw = tsAge > 0.8 ? (tsAge - 0.8) / 0.2 : 0;
    const tintA = 0.1 * form * (1 - thaw * 0.8);
    g.fillStyle = `rgba(251,191,36,${tintA})`;
    g.fillRect(BATTLE_VIEW_X, BATTLE_VIEW_Y, BATTLE_VIEW_W, BATTLE_VIEW_H);
  }

  // 元素反应大飘字 (2026-12-21): plated, oversized and drawn after
  // every dimming layer, so triggered reactions read over a screen
  // full of damage numbers. Plates pop in, hold ~1.65 s (vs 0.9 s
  // for damage numbers), carry the actual damage dealt, and stack
  // upward when several reactions fire on one monster at once.
  for (const f of s.floats) {
    if (!f.kind) continue;
    const dur = f.dur ?? 1;
    const age = dur - f.t;
    const fade = Math.min(1, f.t / 0.35);
    const pop =
      f.kind === "reaction"
        ? age < 0.14
          ? 0.72 + (age / 0.14) * 0.4
          : age < 0.26
            ? 1.12 - ((age - 0.14) / 0.12) * 0.12
            : 1
        : age < 0.12
          ? 0.8 + (age / 0.12) * 0.2
          : 1;
    const fontPx = Math.round(15 * (f.scale ?? 1) * pop);
    g.save();
    g.globalAlpha = Math.max(0, Math.min(1, fade));
    g.font = `900 ${fontPx}px system-ui, sans-serif`;
    g.textAlign = "center";
    const label = f.text.replace(/\d{4,}/g, (mm) => Number(mm).toLocaleString("en-US"));
    const w = textWidth(g, label) + (f.kind === "reaction" ? 30 : 20);
    const h = fontPx + (f.kind === "reaction" ? 16 : 11);
    g.shadowColor = f.color;
    g.shadowBlur = f.kind === "reaction" ? 16 : 9;
    g.beginPath();
    g.roundRect(f.x - w / 2, f.y - h / 2, w, h, f.kind === "reaction" ? 11 : 8);
    g.fillStyle = "rgba(24,12,44,0.93)";
    g.fill();
    g.shadowBlur = 0;
    g.lineWidth = f.kind === "reaction" ? 3.5 : 2.5;
    g.strokeStyle = f.color;
    g.stroke();
    g.lineWidth = 4;
    g.strokeStyle = "rgba(24,12,44,0.9)";
    g.strokeText(label, f.x, f.y + fontPx * 0.36);
    g.fillStyle = f.kind === "reaction" ? "#fff8e6" : f.color;
    g.fillText(label, f.x, f.y + fontPx * 0.36);
    g.restore();
  }
  g.globalAlpha = 1;

  // ---- 打击感分档： legendary manual-cast banner ----
  // Card-face close-up + name plate + two light pillars, sliding
  // in over the upper field for ~1.2 s. It is a PLATE, never a
  // fullscreen dim / white flash / vignette — 终焉之箭's banner
  // follows the same rule as its impact. CD-loop auto re-casts
  // never raise it (engine gates on manual casts only), so
  // stacked loops cannot spam the演出 or cover the card bar.
  if (s.legendBanner) {
    const b = s.legendBanner;
    const age = 1 - b.t / b.dur;
    const inP = smooth01(Math.min(1, age / 0.16));
    const outP = b.t < 0.28 ? Math.max(0, b.t / 0.28) : 1;
    const alpha = inP * outP;
    if (alpha > 0.01) {
      const cx = BATTLE_VIEW_X + BATTLE_VIEW_W / 2 + (1 - inP) * -52;
      const cy = 116;
      g.save();
      g.globalAlpha = alpha;
      // Light pillars flanking the plate (local gradients only).
      for (const side of [-1, 1]) {
        const px = cx + side * 252;
        const grad = g.createLinearGradient(px, cy - 150, px, cy + 150);
        grad.addColorStop(0, "rgba(255,255,255,0)");
        grad.addColorStop(0.5, b.color);
        grad.addColorStop(1, "rgba(255,255,255,0)");
        g.globalAlpha = alpha * 0.5;
        g.fillStyle = grad;
        g.fillRect(px - 5, cy - 150, 10, 300);
      }
      g.globalAlpha = alpha;
      // Name plate.
      const plateW = 470;
      const plateH = 104;
      g.beginPath();
      g.roundRect(cx - plateW / 2, cy - plateH / 2, plateW, plateH, 18);
      g.fillStyle = "rgba(36,17,51,0.88)";
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = b.color;
      g.stroke();
      g.beginPath();
      g.roundRect(cx - plateW / 2 + 7, cy - plateH / 2 + 7, plateW - 14, plateH - 14, 13);
      g.lineWidth = 1.6;
      g.strokeStyle = "rgba(255,210,63,0.75)";
      g.stroke();
      // Card-face close-up overlapping the plate's left edge.
      const artUrl = SKILL_ART[b.id];
      if (artUrl) {
        const img = spriteImage(artUrl);
        if (imgReady(img)) {
          const ih = 172;
          const iw = ih * (img.naturalWidth / Math.max(1, img.naturalHeight));
          g.save();
          g.translate(cx - plateW / 2 + 26, cy);
          g.rotate(-0.07 + (1 - inP) * -0.1);
          g.shadowColor = "rgba(0,0,0,0.55)";
          g.shadowBlur = 16;
          g.shadowOffsetY = 6;
          g.drawImage(img, -iw / 2, -ih / 2, iw, ih);
          g.shadowBlur = 0;
          g.shadowOffsetY = 0;
          g.lineWidth = 3.5;
          g.strokeStyle = "#ffd23f";
          g.strokeRect(-iw / 2, -ih / 2, iw, ih);
          g.restore();
        }
      }
      // Tier tag + card name.
      g.textAlign = "center";
      g.font = "900 19px system-ui, sans-serif";
      g.fillStyle = "#ffd23f";
      g.fillText("✦ 传 说 ✦", cx + 52, cy - 16);
      g.font = "900 46px system-ui, sans-serif";
      g.lineWidth = 7;
      g.strokeStyle = "rgba(36,17,51,0.95)";
      g.strokeText(b.name, cx + 52, cy + 34);
      g.fillStyle = "#fff8e6";
      g.fillText(b.name, cx + 52, cy + 34);
      g.restore();
    }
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
    [1.0, 2.2 * FX_SCALE, 2400, -1],
    [0.82, 1.5 * FX_SCALE, 1700, 1],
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
    g.fillStyle = i % 3 === 0 ? "#c084fc" : i % 3 === 1 ? "#f87171" : "#c96a35";
    g.beginPath();
    g.arc(px, py, ((inward ? 1.5 : 2.1) + fxHash(seed + 3) * 1.6) * FX_SCALE, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// The dragon breath's fan profile at distance fraction u: the
// cone flares from a narrow root at the maw, but its top and
// bottom edges BILLOW on travelling waves (amplitude growing
// downstream, top licking higher than the bottom), and the whole
// centreline sways and rises like hot gas. This organic
// silhouette is what the old straight triangle clip lacked —
// straight clip edges were the main reason the flame read stiff.
function flameProfile(u: number, now: number, coneH: number): { cy: number; top: number; bot: number } {
  const billow =
    1 +
    (0.1 * Math.sin(now / 210 - u * 9) + 0.07 * Math.sin(now / 137 - u * 17 + 2)) *
      (0.35 + 0.65 * u);
  const halfH = coneH * 0.5 * (0.22 + 0.78 * Math.pow(u, 0.55)) * billow;
  const cy =
    Math.sin(now / 300 - u * 6.5) * (3 + 13 * u) +
    Math.sin(now / 173 - u * 11 + 1.7) * (1.5 + 5 * u) -
    u * u * 13;
  const top = halfH * (1.07 + 0.09 * Math.sin(now / 260 - u * 7.3));
  const bot = halfH * (0.93 - 0.05 * Math.sin(now / 230 - u * 6.1 + 2));
  return { cy, top, bot };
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
  const sc = (1 + 0.1 * ((e.y2 || 1) - 1)) * FX_SCALE;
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
  fxGlow(g, gx, baseY - 4, (120 * sc) / FX_SCALE, "#8f2f1d", 0.22 * alpha * (0.45 + 0.55 * openP));
  g.save();
  for (let i = 0; i < 5; i++) {
    const seed = gx * 0.29 + i * 11.1;
    const dir = i % 2 === 0 ? 1 : -1;
    const len = (44 + fxHash(seed) * 52) * sc;
    g.globalAlpha = alpha * (0.4 + 0.4 * Math.abs(Math.sin(now / 260 + i * 2.1)));
    g.strokeStyle = "rgba(222,92,36,0.7)";
    g.lineWidth = 1.6 * FX_SCALE;
    g.beginPath();
    g.moveTo(gx + dir * 8 * FX_SCALE, baseY + 4);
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
    fxGather(g, gx, baseY - 10, (130 * sc) / FX_SCALE, "#e07b2e", gp, gx * 0.31, 11, 0.35);
    fxImpactRing(g, gx, baseY + 6, gp, (150 * sc) / FX_SCALE, "rgba(196,70,34,0.5)", 1.8);
    fxGlow(g, gx, baseY - 6, (62 * sc * gp) / FX_SCALE, "#8f2f1d", 0.26 * gp * alpha);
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
      fxFlames(g, gx, by - 2, (74 * sc) / FX_SCALE, now, 0.7 * alpha * openP, 7);
      fxEmbers(g, gx, by - gh * 0.3, (66 * sc) / FX_SCALE, now, 0.65 * alpha * openP, "#f09a44", 8);
    }
  } else if (useSprite) {
    const sw = (gw * 1.14 * (0.9 + 0.1 * rise)) / FX_SCALE;
    const sh = sw * (560 / 360);
    fxSprite(g, "portal-rift", gx, by - (sh * FX_SCALE) / 2 + 4, sw, sh, alpha * (0.6 + 0.4 * openP), 0);
    if (openP > 0.05) {
      fxFlames(g, gx, by - 2, (74 * sc) / FX_SCALE, now, 0.7 * alpha * openP, 7);
      fxEmbers(g, gx, by - gh * 0.3, (66 * sc) / FX_SCALE, now, 0.65 * alpha * openP, "#f09a44", 8);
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
  hell.addColorStop(1, "#9c3a22");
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
    fxFlames(g, gx, by - 2, (74 * sc) / FX_SCALE, now, 0.85 * alpha * openP, 8);
    fxEmbers(g, gx, by - gh * 0.3, (66 * sc) / FX_SCALE, now, 0.65 * alpha * openP, "#f09a44", 8);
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
    g.lineWidth = 1.4 * FX_SCALE;
    for (const fy of [0.3, 0.62]) {
      g.beginPath();
      g.moveTo(hx, by - (by - slabTop) * fy);
      g.lineTo(fx2, by - (by - slabTop) * fy + 16 * sc * (1 - fy));
      g.stroke();
    }
    g.fillStyle = "rgba(190,180,210,0.55)";
    for (let i2 = 0; i2 < 3; i2++) {
      g.beginPath();
      g.arc(hx + side * slabW * (0.25 + i2 * 0.25), by - (by - slabTop) * 0.45, 1.8 * FX_SCALE, 0, Math.PI * 2);
      g.fill();
    }
    // hell-light leaking along the free edge while the door hangs open
    if (openP > 0.1) {
      g.strokeStyle = `rgba(251,146,60,${0.75 * openP})`;
      g.lineWidth = 2.2 * FX_SCALE;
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
  g.lineWidth = 1.5 * FX_SCALE;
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
          const linkUrl = FX_URLS["chain-link"];
          const clawUrl = FX_URLS["chain-claw"];
          const linkImg = linkUrl ? spriteImage(linkUrl) : null;
          const clawImg = clawUrl ? spriteImage(clawUrl) : null;
          if (linkImg && imgReady(linkImg)) {
            // STRETCHED CHAIN (fxFlow, user-supplied 2026-12-13):
            // each haul chain is two drawStretchedChain runs laid
            // over the SAME quadratic the under-glow strokes follow
            // — origin -> curve midpoint (no claw), then midpoint
            // -> head with the barbed hook claw riding the end — so
            // the auto-tiled links hug the sagging / straining arc
            // exactly, and fxFlow's own mid-run wobble trembles on
            // top of the strain shake baked into the control point.
            // The head point is the time-interpolated `reach`
            // easing above while the chain shoots out; the haul
            // back needs no new math here either — the engine
            // drags the monster, the anchors follow it, and the
            // runs re-lay themselves along the shrinking curve
            // every frame.
            const qx = 0.25 * ox + 0.5 * mx + 0.25 * ex;
            const qy = 0.25 * oy + 0.5 * my + 0.25 * ey;
            const chainH = (linkSize * 2.4) / FX_SCALE;
            const wob = dragging ? 2.5 : 5;
            drawStretchedChain(g, linkImg, null, ox, oy, qx, qy, chainH, now / 1000, wob);
            drawStretchedChain(g, linkImg, clawImg && imgReady(clawImg) ? clawImg : null, qx, qy, ex, ey, chainH, now / 1000, wob);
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
    fxGlow(g, gx, by - gh * 0.4, (120 * sc) / FX_SCALE, "#8f2f1d", 0.26 * (1 - bk) * alpha);
    g.save();
    g.globalAlpha = (1 - bk) * 0.8 * alpha;
    g.strokeStyle = "#e07b2e";
    g.lineWidth = 1.8 * FX_SCALE;
    g.beginPath();
    g.ellipse(gx, baseY + 6, (20 + bk * 120) * sc, (20 + bk * 120) * sc * 0.3, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    fxEmbers(g, gx, by - 30 * FX_SCALE, (90 * sc) / FX_SCALE, now, 0.7 * (1 - bk) * alpha, "#f09a44", 9);
  }
}

// 世界树根须 at ONE monster (reworked 2026-12-14 — user: 特效重叠，
// 优化成一层）: exactly ONE layer — the keyed roots artwork
// (rootsKeyedSprite) bursting out of the road at this monster's own
// feet and covering its body, the monster visible through the gaps
// between strands. The old stack (full opaque sprite + three
// code-drawn coiling strands + leaves + dirt clods + a life-light
// dot + 破土 shards/ring, all at r*5.6 wide) is deleted whole; no
// second visual rides on the roots. The cluster is sized to the
// monster (r*4.1 wide, tendrils reaching its chest/head sides), so
// neighbouring empty road stays bare. Growth is the artwork itself
// revealed bottom-up by clip on the engine's rootBindT clock: the
// roots visibly climb the body over WORLDROOT_GROW_T (0.45 s) and
// the binding only starts once they have formed (engine
// worldRootQueue — unchanged); on expiry rootBindT retracts and the
// same clip lowers the roots back into the road. While held, a
// slow squeeze pulse tightens the grip; alternate monsters mirror
// the artwork so a bound row does not read as identical clones.
function drawMonsterRoots(g: CanvasRenderingContext2D, m: Monster, now: number) {
  const grow = smooth01(Math.min(1, m.rootBindT / 0.45));
  if (grow <= 0.01) return;
  const roots = rootsKeyedSprite();
  if (!roots) return; // artwork still decoding: no stand-in layer
  const bottomY = m.fly ? ROAD_Y + 18 : m.y + m.r + 14;
  const w = m.r * 4.1 * FX_SCALE;
  // Ground units: tendrils climb to chest/head height. Flyers: the
  // same artwork stretches from the road up past the airborne body,
  // so the roots visibly reach and hold it instead of pooling below.
  const h = m.fly ? Math.max(m.r * 3.7 * FX_SCALE, bottomY - (m.y - m.r * 1.5)) : m.r * 3.7 * FX_SCALE;
  const squeeze = 1 - 0.035 * (0.5 + 0.5 * Math.sin(now / 260 + m.uid * 1.3));
  const breathe = 1 + 0.012 * Math.sin(now / 700 + m.uid);
  g.save();
  g.globalAlpha = 0.97 * Math.min(1, grow * 1.6);
  // growth reveal: only the lower `grow` fraction is unclipped, so
  // the roots punch up out of the road and climb — never a fade-in
  // of the whole picture, and the retract pass sinks them the same way
  g.beginPath();
  g.rect(m.x - w / 2 - 6, bottomY - h * grow, w + 12, h * grow + 3);
  g.clip();
  g.translate(m.x, bottomY);
  g.scale((m.uid % 2 === 0 ? 1 : -1) * squeeze, breathe);
  g.drawImage(roots, -w / 2, -h, w, h);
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
      fxGather(g, demon.x, demon.mouthY - 40 * FX_SCALE, 120, "#c4b5fd", age / 0.5, demon.x * 0.47, 18, 0.85);
      fxImpactRing(g, demon.x, demon.mouthY + 30 * FX_SCALE, age / 0.5, 130, "rgba(167,139,250,0.55)", 2);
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
  const auraY = mouthY - 48 * FX_SCALE + Math.sin(now / 700) * 2;
  g.save();
  g.globalAlpha = headAlpha;
  // violet aura
  const aura = g.createRadialGradient(hx, auraY, 6, hx, auraY, 150 * FX_SCALE);
  aura.addColorStop(0, "rgba(124,58,237,0.34)");
  aura.addColorStop(0.6, "rgba(76,29,149,0.16)");
  aura.addColorStop(1, "rgba(76,29,149,0)");
  g.fillStyle = aura;
  g.beginPath();
  g.arc(hx, auraY, 150 * FX_SCALE, 0, Math.PI * 2);
  g.fill();
  // the selected demon-head artwork itself (spectral icy-blue head,
  // frost glow in its open maw); its mouth lands on mouthY where the
  // gear chains pour out. Procedural head below is the loading fallback.
  // While a gear is being spat the head rears and swells, jaw working:
  // the artwork stretches a breath taller and the maw's ice glow
  // flares with each spit.
  const rear = spitting ? 1 + 0.05 * Math.abs(Math.sin(now / 120)) : 1;
  const restScale = idle ? 0.94 : 1;
  if (fxSprite(g, "demon-head", hx, mouthY - 42 * FX_SCALE + Math.sin(now / 700) * 2, 228 * rear * restScale, 185 * rear * restScale, headAlpha)) {
    if (spitting) {
      const mawPulse = 0.55 + 0.4 * Math.abs(Math.sin(now / 120));
      fxGlow(g, hx, mouthY - 2, 50, "#38bdf8", mawPulse * alpha);
    }
    g.restore();
    return;
  }
  // procedural fallback grows around the mouth anchor like the sprite
  g.translate(hx, mouthY);
  g.scale(FX_SCALE, FX_SCALE);
  g.translate(-hx, -mouthY);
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
  const R = gear.contactR * 0.79 * FX_SCALE; // enlarged with the gemini gear disc (2026-12-17)
  const gx = gear.x;
  const gy = gear.y;
  // --- the glowing ice chain from the demon's mouth to the gear ---
  const tx = gx;
  const ty = gy - R * 0.72;
  const dist = Math.hypot(tx - headX, ty - mouthY);
  if (dist > 12) {
    const ang = Math.atan2(ty - mouthY, tx - headX);
    const links = Math.max(2, Math.floor(dist / (9 * FX_SCALE)));
    // while the gear falls or is reeled back, the links themselves
    // TRAVEL along the chain (flowing phase); at rest they settle
    const flow = gear.phase === "stay" ? 0 : (now / 110) % 1;
    for (const [style, wdt] of [
      ["rgba(125,211,252,0.35)", 3.6 * FX_SCALE],
      ["#bae6fd", 1.9 * FX_SCALE],
    ] as Array<[string, number]>) {
      g.strokeStyle = style;
      g.lineWidth = wdt;
      for (let i = 0; i <= links; i++) {
        const f = Math.min(1, (i + flow) / links);
        g.save();
        g.translate(headX + (tx - headX) * f, mouthY + (ty - mouthY) * f);
        g.rotate(ang + (i % 2 === 0 ? 0 : Math.PI / 2));
        g.beginPath();
        g.ellipse(0, 0, 4.8 * FX_SCALE, 2.8 * FX_SCALE, 0, 0, Math.PI * 2);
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
    const mist = g.createRadialGradient(gx, gear.groundY + 12, 2, gx, gear.groundY + 12, gear.contactR * 1.05 * FX_SCALE);
    mist.addColorStop(0, "rgba(224,242,254,0.4)");
    mist.addColorStop(1, "rgba(224,242,254,0)");
    g.fillStyle = mist;
    g.beginPath();
    g.ellipse(gx, gear.groundY + 12, gear.contactR * 1.05 * FX_SCALE, gear.contactR * 0.34 * FX_SCALE, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(186,230,253,0.75)";
    g.lineWidth = 1.8 * FX_SCALE;
    g.beginPath();
    g.ellipse(gx, gear.groundY + 12, gear.contactR * 0.85 * FX_SCALE, gear.contactR * 0.27 * FX_SCALE, 0, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "rgba(165,243,252,0.9)";
    for (let i = 0; i < 4; i++) {
      const fx = gx - gear.contactR * 0.7 * FX_SCALE + (i * gear.contactR * 1.4 * FX_SCALE) / 3;
      const hgt = (9 + (i % 3) * 5) * FX_SCALE;
      g.beginPath();
      g.moveTo(fx - 3.6 * FX_SCALE, gear.groundY + 14);
      g.lineTo(fx, gear.groundY + 14 - hgt);
      g.lineTo(fx + 3.6 * FX_SCALE, gear.groundY + 14);
      g.closePath();
      g.fill();
    }
    // frost motes shedding off the resting gear, drifting down and
    // outward through its cold field
    g.fillStyle = "#e0f2fe";
    for (let i = 0; i < 8; i++) {
      const seed = gear.x * 0.47 + i * 8.9;
      const ph = (now / (1300 + fxHash(seed) * 800) + fxHash(seed + 2)) % 1;
      const mx = gx + (fxHash(seed + 1) - 0.5) * gear.contactR * 1.5 * FX_SCALE + Math.sin(now / 400 + i * 2.3) * 4;
      const my = gy - R * 0.4 + ph * (gear.groundY - gy + R * 0.4 + 8);
      g.globalAlpha = 0.65 * Math.sin(ph * Math.PI);
      g.beginPath();
      g.arc(mx, my, (1.2 + fxHash(seed + 3) * 1.3) * FX_SCALE, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  // --- motion streaks while falling / rising ---
  if (gear.phase !== "stay") {
    g.strokeStyle = "rgba(186,230,253,0.55)";
    g.lineWidth = 1.6 * FX_SCALE;
    const dir = gear.phase === "drop" ? -1 : 1;
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(gx + i * R * 0.55, gy + dir * (R + 4));
      g.lineTo(gx + i * R * 0.55, gy + dir * (R + 22 * FX_SCALE));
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
  // spin 已由引擎逐帧累加（含阶段转速），这里直接用，不再叠时间项
  const ang = gear.spin;
  g.save();
  g.translate(gx, gy);
  g.rotate(ang);
  // the selected ice-chain gear artwork, spinning as one piece; the
  // procedural gear below only shows while the sprite is loading
  const gearSpriteDrawn = fxSprite(g, "demon-gear", 0, 0, (R * 2.55) / FX_SCALE, (R * 2.55) / FX_SCALE, 0.98);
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
  g.lineWidth = 1.4 * FX_SCALE;
  g.stroke();
  g.strokeStyle = "#075985";
  g.lineWidth = 3.6 * FX_SCALE;
  g.beginPath();
  g.arc(0, 0, R * 0.64, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "#0c4a6e";
  g.beginPath();
  g.arc(0, 0, R * 0.3, 0, Math.PI * 2);
  g.fill();
  // snowflake core
  g.strokeStyle = "#e0f2fe";
  g.lineWidth = 1.8 * FX_SCALE;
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
      g.moveTo(ix - 2.6 * FX_SCALE, gy + R * 0.82);
      g.lineTo(ix + 2.6 * FX_SCALE, gy + R * 0.82);
      g.lineTo(ix, gy + R * 0.82 + (9 + (i === 0 ? 3 : 0)) * FX_SCALE);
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

// 陨星坠落's residual burn zone (user prompt 4, 2026-12-14):
// the 业火池 painting hugging the road — a wide pool of crimson /
// golden karmic fire rippling over jagged scorched cracks, low
// flame tongues licking its surface and embers drifting up. Two
// split layers of the painting, both mesh-warped so the surface
// ripples unevenly and the tongues sway from planted roots, over
// a standing light pool + contact shadow; a low live plume and
// rising embers stitch the pool's edges into the deck and night.
function drawLavaPool(g: CanvasRenderingContext2D, x: number, y: number, r: number, now: number, alpha: number) {
  if (alpha <= 0.01) return;
  const t = now / 1000;
  const w = r * 2.62;
  const pulse = 1 + Math.sin(now / 300) * 0.02 + Math.sin(now / 97) * 0.008;
  fxGroundContact(g, x, y, 1, alpha * 0.8, 9, r / 132, now);
  fxGlow(g, x, y + 12, r * 1.05, "#8f1d12",
    0.11 * alpha * pulse * (0.85 + 0.15 * Math.sin(now / 67)));
  fxLayer(g, "user-pool-surface", x, y + 14, w * pulse, 0.96 * alpha,
    {
      ax: 0.5, ay: 0.5, sy: 0.62, feather: "ground", breathe: 0.09,
      flow: { t, ampX: 6, ampY: 2.4, speed: 3.9, phase: x * 0.13, pin: "center", bulge: 0.045 },
    });
  fxLayer(g, "user-pool-tongues", x, y + 30, w,
    (0.86 + 0.1 * Math.sin(now / 340) + 0.04 * Math.sin(now / 131)) * alpha,
    {
      ax: 0.5, ay: 0.943,
      sy: 0.98 + 0.07 * Math.sin(now / 260) + 0.03 * Math.sin(now / 113),
      feather: "soft", breathe: 0.12,
      flow: { t, ampX: 9, ampY: 4, speed: 6.1, phase: x * 0.17 + 1.8, pin: "bottom", bulge: 0.04 },
    });
  drawFlamePlume(g, x, y + 18, {
    width: w * 0.74,
    height: 52,
    time: t,
    seed: x * 0.47,
    alpha: 0.34 * alpha,
    count: 62,
    palette: "crimson",
    baseSquash: 0.14,
  });
  fxGroundLip(g, x, y + 26, w * 0.82, "#fb923c", alpha, now, x * 0.47);
  fxEmberRise(g, x, y - 6, w * 0.82, 105, now, alpha * 0.9, x * 0.57, 20);
}

// 月光藤蔓 FRONT layer (user 2026-12-14): drawn after the monster
// bodies, before their HP bars. Asset only — the luminance-keyed
// vinecage artwork (vineCageFrontSprite): the same vines as the back
// wall, but only the strands survive, so they cross IN FRONT of
// every monster in the zone while the monster stays visible through
// the clear gaps. No code-drawn wrap vines: the per-monster diagonal
// blue strands added earlier read as flat blue bars across the body
// (user screenshot 2026-12-14) and were removed; the cage artwork's
// own front strands are the only thing covering the monsters.
function drawVineCageFront(g: CanvasRenderingContext2D, s: BattleState, now: number) {
  for (const z of s.zones) {
    if (z.kind !== "vinecage") continue;
    const frac = z.t / z.dur;
    const zA = Math.min(1, (1 - frac) * 6 + 0.12) * Math.min(1, frac * 3.5 + 0.08);
    const zAge = 1 - frac;
    const zGrow = smooth01(Math.min(1, zAge / 0.16));
    const squeeze = (1 - 0.05 * (0.5 + 0.5 * Math.sin(now / 230))) * (1 + Math.sin(now / 900) * 0.006);
    // keyed strand artwork over the monsters, growing from the
    // ground in step with the back wall
    const front = vineCageFrontSprite();
    if (!front) continue;
    const w = z.r * 2.62 * FX_SCALE;
    const h = z.r * 3.32 * FX_SCALE;
    const bottomY = z.y + 30;
    g.save();
    g.globalAlpha = Math.min(1, zA * 0.8);
    g.beginPath();
    g.rect(z.x - w / 2 - 6, bottomY - h * Math.max(0.03, zGrow), w + 12, h * Math.max(0.03, zGrow) + 3);
    g.clip();
    g.translate(z.x, bottomY - h / 2);
    g.scale(squeeze, 1);
    g.drawImage(front, -w / 2, -h / 2, w, h);
    g.restore();
    // A flyer inside the cage column gets a second, mirrored pass of
    // the same keyed artwork clipped to the cage's upper band: the
    // vines visibly reach up and cross IN FRONT of the airborne
    // body (still the cage asset only, gaps still show the monster),
    // while ground units below the band keep the single pass and
    // are never buried under a double layer. The pass grows with
    // the cage, so strands only cover the flyer once the vines have
    // actually grown up to it (root starts at armT 0.7s, after the
    // growth front has passed the flying lane).
    const flyerInCage = s.monsters.some(
      (m) => m.fly && m.banishedT <= 0 && Math.abs(m.x - z.x) <= z.r + m.r * 0.4 && m.y < z.y - 40,
    );
    if (flyerInCage) {
      const bandBottom = z.y - 70;
      const bandTop = bottomY - h * Math.max(0.03, zGrow);
      if (bandBottom > bandTop) {
        g.save();
        g.globalAlpha = Math.min(1, zA * 0.55);
        g.beginPath();
        g.rect(z.x - w / 2 - 6, bandTop, w + 12, bandBottom - bandTop);
        g.clip();
        g.translate(z.x, bottomY - h / 2);
        g.scale(-squeeze, 1);
        g.drawImage(front, -w / 2, -h / 2, w, h);
        g.restore();
      }
    }
  }
}

function drawZone(g: CanvasRenderingContext2D, kind: string, x: number, y: number, r: number, frac: number, now: number, ageSec = 0, star = 1) {
  void star;
  const colors: Record<string, string> = {
    vine: "rgba(34,140,60,0.4)",
    // 月光藤蔓 is blue-white only (user 2026-12-14): no green ground
    // pool under the cage; the green pool stays with 藤蔓束缚.
    vinecage: "rgba(56,150,220,0.32)",
    trap: "rgba(125,211,252,0.30)",
    mist: "rgba(167,139,250,0.46)",
    arrowrain: "rgba(139,92,246,0.22)",
    eclipse: "rgba(109,64,196,0.42)",
    burn: "rgba(234,88,12,0.24)",
    poison: "rgba(101,163,13,0.38)",
  };
  // arrowrain draws its own ground rune array (fxArrowRainGround);
  // the shared flat ellipse under it is gone (2026-12-15 ground rework)
  if (kind !== "burn" && kind !== "arrowrain" && kind !== "thorn" && kind !== "firepatch") {
    g.fillStyle = colors[kind] ?? "rgba(255,255,255,0.2)";
    g.beginPath();
    g.ellipse(x, y + 16, r * FX_SCALE, r * FX_SCALE * 0.36, 0, 0, Math.PI * 2);
    g.fill();
  }
  // thorn / firepatch / poison （普通卡区域）由 normalFx 在上游绘制，
  // 不会走到这里；保留空分支防旧存档区域种类直达时报错。
  if (kind === "thorn" || kind === "firepatch") return;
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
    // BACK wall of the cage only (user 2026-12-14): this full
    // artwork is drawn under the monsters and dimmed, and the
    // luminance-keyed strand layer is
    // drawn OVER them in drawVineCageFront, so the cage visibly
    // covers/wraps each monster while the monster shows through
    // the gaps between the front strands.
    // the cage GROWS bar by bar out of the soil, then keeps CINCHING:
    // a slow squeeze pulse runs the whole hold, vines straining in
    const squeeze = (1 - 0.05 * (0.5 + 0.5 * Math.sin(now / 230))) * (1 + Math.sin(now / 900) * 0.006);
    if (!fxGrowB(g, "vinecage", x, y + 30, r * 2.62, r * 3.32, zA * 0.5, zGrow, squeeze)) {
      fxSpriteB(g, "vinecage", x, y + 30, r * 2.62, r * 3.32, zA * 0.5, Math.sin(now / 900) * 0.008);
    }
    fxMotes(g, x, y - 30, r * 0.9, now, 0.55 * zA, "#bae6fd", 10);
    // birth beat (first ~0.7 s of the zone): the soil BURSTS as the
    // bars punch out — dirt shards and a ground ring, not a fade-in
    if (zAge < 0.14) {
      fxShards(g, x, y + 24, zAge / 0.14, x * 0.59, "#a16207", 10, r * 0.8, 0.8, 2.6);
      fxShards(g, x, y + 24, zAge / 0.14, x * 0.59 + 23, "#7dd3fc", 7, r * 0.6, 0.85, 2.2);
      fxImpactRing(g, x, y + 26, zAge / 0.14, r * 1.05, "rgba(186,230,253,0.7)", 2.4);
    }
    // death beat: the cage WITHERS — pale shards drift down
    // (negative rise = downward drift) as the hold expires
    if (frac < 0.16) {
      fxAsh(g, x, y - 10, r * 0.9, "#a8bdd4", (0.16 - frac) / 0.16, x * 0.66, 10, -34);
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
      const fog = g.createRadialGradient(bx, by, 2, bx, by, r * FX_SCALE * (0.66 + 0.06 * Math.sin(now / 1500 + i * 2.3)) * bankThin);
      fog.addColorStop(0, "rgba(167,139,250,0.52)");
      fog.addColorStop(1, "rgba(167,139,250,0)");
      g.fillStyle = fog;
      g.beginPath();
      g.arc(bx, by, r * FX_SCALE * 0.72, 0, Math.PI * 2);
      g.fill();
    }
    // the deep core: darker, denser violet pooled in the middle
    const core = g.createRadialGradient(x, y + 2, 2, x, y + 2, r * FX_SCALE * 0.85);
    core.addColorStop(0, `rgba(109,64,196,${0.42 * zA})`);
    core.addColorStop(1, "rgba(109,64,196,0)");
    g.fillStyle = core;
    g.beginPath();
    g.ellipse(x, y + 2, r * FX_SCALE * 0.85, r * FX_SCALE * 0.5, 0, 0, Math.PI * 2);
    g.fill();
    // the low heavy bank: a thick layer crawling along the ground
    const low = g.createRadialGradient(x, y + 18, 2, x, y + 18, r * FX_SCALE * 1.05);
    low.addColorStop(0, `rgba(196,181,253,${0.4 * zA})`);
    low.addColorStop(1, "rgba(196,181,253,0)");
    g.fillStyle = low;
    g.beginPath();
    g.ellipse(x + Math.sin(now / 2900) * r * FX_SCALE * 0.12, y + 18, r * FX_SCALE * 1.05, r * FX_SCALE * 0.34, 0, 0, Math.PI * 2);
    g.fill();
    // a second pass of the artwork drifting against the first, so
    // the mist reads as layered weather, not one picture — and the
    // pass itself now FLOWS (fxFlow drawFlowingWaveSprite,
    // user-supplied 2026-12-13): the fog bank is sliced into thin
    // strips whose source scrolls slowly sideways while each strip
    // rides a gentle sine, so the whole bank rolls and billows
    // instead of sliding as one stiff picture. Plain blending (no
    // additive) keeps it smoky violet, and the slow scroll keeps
    // the painted eyes from ever racing across the zone.
    const fogUrl = FX_URLS["fog-eyes"];
    const fogImg = fogUrl ? spriteImage(fogUrl) : null;
    if (fogImg && imgReady(fogImg)) {
      drawFlowingWaveSprite(
        g,
        fogImg,
        x - Math.sin(now / 3400) * r * 0.22 - r * 1.8,
        y - 2 + Math.cos(now / 2600) * 3 - r * 0.9,
        r * 3.6,
        r * 1.8,
        {
          time: now / 1000,
          scrollSpeed: 30,
          slices: 20,
          amplitude: 4,
          frequency: 0.5,
          waveSpeed: 1.6,
          alpha: zA * 0.58,
          additive: false,
        },
      );
    }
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
    // 奥术箭雨 (2026-12-14 — user: 删掉贴图那层，只留逐支箭；
    // 2026-12-15 — user: 只需改地面特效）: the volley above the
    // road is unchanged — arrows loosed one by one from the elf's
    // orb, arcing into the zone and sticking where they land
    // (fxArrowRain, on the exact schedule the engine deals each
    // arrow's damage). The ground under it is now its own rune
    // array lying on the road plane (fxArrowRainGround) with
    // per-landing ripples, cracks and lingering puncture runes,
    // replacing the shared flat ellipse + star-burst sprite.
    fxArrowRain(g, x, y, r, now, zA, ageSec);
    return;
  }
  if (kind === "eclipse" && fxReady("eclipse-moon")) {
    // the corona BREATHES: halo radius and rim brightness pulse on a
    // slow cycle while star dust streams down through the zone.
    // Birth beat: the black moon DESCENDS into place over the first
    // ~16% of the zone's life, corona flaring as it locks in — it
    // arrives, it does not fade in.
    const moonDrop = (1 - smooth01(Math.min(1, zAge / 0.16))) * -58 * FX_SCALE;
    const pulse = 1 + Math.sin(now / 720) * 0.13 + Math.sin(now / 233) * 0.04;
    fxGlow(g, x, y - 100 * FX_SCALE + moonDrop, r * 1.5 * pulse, "#7c3aed", 0.36 * zA * (0.8 + 0.2 * Math.sin(now / 720)));
    fxSprite(g, "eclipse-circle", x, y + 16, r * 2.9, r * 0.82, zA * 0.9);
    // the black moon itself: the artwork only kept its bright rim
    // (a black disc keys out), so the disc is laid in solid — an
    // eclipsed moon hanging over the zone, rimmed in violet corona
    g.save();
    g.globalAlpha = zA;
    const mg = g.createRadialGradient(x, y - 96 * FX_SCALE + moonDrop, r * 0.1 * FX_SCALE, x, y - 96 * FX_SCALE + moonDrop, r * 0.68 * FX_SCALE * pulse);
    mg.addColorStop(0, "rgba(24,12,44,0.98)");
    mg.addColorStop(0.82, "rgba(18,9,36,0.97)");
    mg.addColorStop(0.94, "rgba(88,48,160,0.55)");
    mg.addColorStop(1, "rgba(124,58,237,0)");
    g.fillStyle = mg;
    g.beginPath();
    g.arc(x, y - 96 * FX_SCALE + moonDrop, r * 0.68 * FX_SCALE * pulse, 0, Math.PI * 2);
    g.fill();
    g.restore();
    fxSprite(g, "eclipse-moon", x, y - 100 * FX_SCALE + moonDrop, r * 2.05 * pulse, r * 0.72 * pulse, zA * 0.97);
    if (zAge < 0.16) {
      // star dust streams INTO the descending moon as it forms
      fxGather(g, x, y - 96 * FX_SCALE + moonDrop, r * 1.1, "#ddd6fe", zAge / 0.16, x * 0.57, 13, 0.8);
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
      g.arc(x + Math.cos(a) * r * 0.8 * FX_SCALE, y - 96 * FX_SCALE + moonDrop + Math.sin(a) * r * 0.38 * FX_SCALE, 1.9 * FX_SCALE, 0, Math.PI * 2);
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
      g.ellipse(dx, dy, 2 * FX_SCALE, (2 + ph * 2.6) * FX_SCALE, 0, 0, Math.PI * 2);
      g.fill();
      if (ph > 0.85) {
        const sp = (ph - 0.85) / 0.15;
        g.strokeStyle = "rgba(217,249,157,0.8)";
        g.globalAlpha = zA * (1 - sp) * 0.7;
        g.lineWidth = 1.2 * FX_SCALE;
        g.beginPath();
        g.ellipse(dx, y + 16, sp * 10 * FX_SCALE, sp * 3.4 * FX_SCALE, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    for (let i = 0; i < 8; i++) {
      const seed = x * 0.59 + i * 12.1;
      const ph = (now / (1100 + fxHash(seed) * 600) + fxHash(seed + 3)) % 1;
      const bx = x + (fxHash(seed + 1) - 0.5) * r * 1.6;
      g.strokeStyle = "rgba(217,249,157,0.75)";
      g.globalAlpha = zA * Math.sin(ph * Math.PI) * 0.8;
      g.lineWidth = 1.1 * FX_SCALE;
      g.beginPath();
      g.arc(bx, y + 14 - ph * 5 * FX_SCALE, (1.2 + Math.sin(ph * Math.PI) * 3.2) * FX_SCALE, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
    return;
  }
  if (kind === "burn") {
    // after the meteor lands the ground shows only the 业火池
    // pool (user prompt 4): the karmic-fire pool painting hugging
    // the road, low tongues and embers over scorched cracks.
    // Birth beat: the pool spreads under the settling vortex and
    // reaches full size as the vortex dies (~0.9 s), so the
    // ground hands over from vortex to pool without a pop.
    const lavaSpread = 0.34 + 0.66 * smooth01(Math.min(1, ageSec / 0.9));
    drawLavaPool(g, x, y, r * lavaSpread, now, zA);
    return;
  }
  if (kind === "vinecage") {
    // Sprite not decoded yet: draw nothing but the ground pool
    // above. 月光藤蔓 is the cage artwork's front/back layers only
    // (user 2026-12-14) — no code-drawn blue vines standing in for
    // it, not even as a loading fallback.
    return;
  }
  if (kind === "vine") {
    // Procedural fallback (sprite not decoded yet), 藤蔓束缚 only.
    const cage = false;
    g.strokeStyle = cage ? "rgba(56,130,200,0.8)" : "rgba(21,101,52,0.8)";
    g.lineWidth = (3) * FX_SCALE;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.5;
      g.beginPath();
      g.ellipse(x, y + 18, r * FX_SCALE * (0.55 + (i % 2) * 0.2), r * FX_SCALE * 0.2, 0, a, a + Math.PI * 0.9);
      g.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const vx = x - r * 0.85 + (i * r * 1.7) / 5 + Math.sin(now / 300 + i) * 3;
      const hgt = 24 + (i % 3) * 10;
      g.strokeStyle = cage ? (i % 2 ? "#7dd3fc" : "#38bdf8") : i % 2 ? "#22c55e" : "#15803d";
      g.lineWidth = (4.2 - (i % 3) * 0.7) * FX_SCALE;
      g.beginPath();
      g.moveTo(vx, y + 26);
      g.quadraticCurveTo(vx + 9, y + 4, vx - 5, y + 22 - hgt);
      g.stroke();
      // leaf pair at each tip
      g.save();
      g.translate(vx - 5, y + 22 - hgt);
      g.rotate(-0.6 + Math.sin(now / 300 + i) * 0.15);
      g.fillStyle = cage ? "rgba(186,230,253,0.9)" : "rgba(134,239,172,0.9)";
      g.beginPath();
      g.ellipse(0, 0, 6.4 * FX_SCALE, 2.9 * FX_SCALE, 0, 0, Math.PI * 2);
      g.fill();
      g.rotate(1.25);
      g.beginPath();
      g.ellipse(0, 0, 5 * FX_SCALE, 2.3 * FX_SCALE, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    g.fillStyle = cage ? "rgba(224,242,254,0.85)" : "rgba(220,252,231,0.85)";
    drawCrescent(g, x - r * 0.4, y - 16, 3.8, 0.5);
    drawCrescent(g, x + r * 0.45, y - 24, 3, 0.9);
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
      const fog = g.createRadialGradient(bx, by, 2, bx, by, r * FX_SCALE * 0.68);
      fog.addColorStop(0, "rgba(196,181,253,0.5)");
      fog.addColorStop(1, "rgba(196,181,253,0)");
      g.fillStyle = fog;
      g.beginPath();
      g.ellipse(bx, by, r * FX_SCALE * 0.68, r * FX_SCALE * 0.3, 0, 0, Math.PI * 2);
      g.fill();
    }
    const core = g.createRadialGradient(x, y + 4, 2, x, y + 4, r * FX_SCALE * 0.85);
    core.addColorStop(0, "rgba(139,92,246,0.4)");
    core.addColorStop(1, "rgba(139,92,246,0)");
    g.fillStyle = core;
    g.beginPath();
    g.ellipse(x, y + 4, r * FX_SCALE * 0.85, r * FX_SCALE * 0.48, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(221,214,254,0.5)";
    g.lineWidth = (2.4) * FX_SCALE;
    for (let i = 0; i < 2; i++) {
      const a0 = now / 1900 + (i * Math.PI * 2) / 3;
      const rr = 0.45 + i * 0.25;
      g.beginPath();
      g.ellipse(x, y + 14, r * FX_SCALE * rr, r * FX_SCALE * 0.36 * rr, 0, a0, a0 + Math.PI * 1.2);
      g.stroke();
    }
    // spectre wisps: translucent ghost silhouettes drifting slowly
    for (let i = 0; i < 3; i++) {
      const wx = x + Math.sin(now / 3600 + i * 2.8) * r * 0.5;
      const wy = y - 12 - i * 13 + Math.sin(now / 1400 + i * 3.1) * 3;
      g.fillStyle = "rgba(237,233,254,0.26)";
      g.beginPath();
      g.arc(wx, wy, 8 * FX_SCALE, Math.PI, 0);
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
        g.ellipse(eyeX, ey, 4.6 * FX_SCALE, 3.4 * FX_SCALE * blink, 0, 0, Math.PI * 2);
        g.fill();
        if (blink > 0.5) {
          g.fillStyle = "rgba(46,16,101,0.9)";
          g.beginPath();
          g.arc(eyeX, ey, 1.4 * FX_SCALE, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    // the dark heart of the fog
    g.fillStyle = "rgba(76,29,149,0.35)";
    g.beginPath();
    g.ellipse(x, y + 14, r * FX_SCALE * 0.16, r * FX_SCALE * 0.06, 0, 0, Math.PI * 2);
    g.fill();
  }
  if (kind === "trap") {
    // Legacy frost-trap plate (no zone of this kind is created since
    // 寒霜陷阱 became 恶魔齿轮）: a hexagonal ice plate with
    // a snowflake seal carved in it, ringed by a crown of ice
    // crystals waiting to snap shut.
    // hexagonal plate (squashed by the ground perspective)
    g.strokeStyle = "rgba(224,242,254,0.9)";
    g.lineWidth = (2.2) * FX_SCALE;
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
    g.lineWidth = (1.2) * FX_SCALE;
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
    g.lineWidth = (1.6) * FX_SCALE;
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
    g.lineWidth = (2) * FX_SCALE;
    g.beginPath();
    g.ellipse(x, y + 16, r * FX_SCALE * 0.92, r * FX_SCALE * 0.33, 0, now / 900, now / 900 + Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    // inscribed star polygon in the ground circle
    g.strokeStyle = "rgba(167,139,250,0.6)";
    g.lineWidth = (1.4) * FX_SCALE;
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
    g.lineWidth = (2.4) * FX_SCALE;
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
    g.lineWidth = (1.6) * FX_SCALE;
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
    g.lineWidth = (2) * FX_SCALE;
    g.beginPath();
    g.arc(x, ey, er, -2.4, -0.7);
    g.stroke();
    // star sparkles around the moon
    g.fillStyle = "rgba(237,233,254,0.9)";
    for (let i = 0; i < 4; i++) {
      const sx = x + Math.sin(i * 12.9898 + 2) * er * 1.9;
      const sy = ey + Math.cos(i * 7.7) * er * 1.2;
      g.beginPath();
      g.arc(sx, sy, 1.4 * FX_SCALE, 0, Math.PI * 2);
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
        g.arc(sx, sy, (1 + (i % 3) * 0.4) * FX_SCALE, 0, Math.PI * 2);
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
      const cloud = g.createRadialGradient(bx, by, 2, bx, by, r * FX_SCALE * 0.5);
      cloud.addColorStop(0, i % 2 ? "rgba(250,204,21,0.26)" : "rgba(163,230,53,0.34)");
      cloud.addColorStop(1, "rgba(132,204,22,0)");
      g.fillStyle = cloud;
      g.beginPath();
      g.ellipse(bx, by, r * FX_SCALE * 0.5, r * FX_SCALE * 0.3, 0, 0, Math.PI * 2);
      g.fill();
    }
    // the puddle of poison liquid spreading on the ground
    g.fillStyle = "rgba(132,204,22,0.32)";
    g.beginPath();
    g.ellipse(x, y + 20, r * FX_SCALE * 0.72, r * FX_SCALE * 0.17, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(217,249,157,0.5)";
    g.beginPath();
    g.ellipse(x - r * FX_SCALE * 0.2, y + 18, r * FX_SCALE * 0.3, r * FX_SCALE * 0.06, 0, 0, Math.PI * 2);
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
      g.ellipse(dx2, dy2, 2.1 * FX_SCALE, Math.max(1.6, stretch) * FX_SCALE, 0, 0, Math.PI * 2);
      g.fill();
      if (cycle > 0.85) {
        g.strokeStyle = "rgba(217,249,157,0.7)";
        g.lineWidth = (1.1) * FX_SCALE;
        g.beginPath();
        g.ellipse(dx2, y + 20, (3 + (cycle - 0.85) * 26) * FX_SCALE, (3 + (cycle - 0.85) * 26) * FX_SCALE * 0.35, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    // the skull: two dark eye sockets and a nose in the central cloud
    const skullY = y - 6 + Math.sin(now / 1800) * 1.5;
    g.fillStyle = "rgba(38,66,10,0.5)";
    g.beginPath();
    g.arc(x - 8 * FX_SCALE, skullY, 4.4 * FX_SCALE, 0, Math.PI * 2);
    g.arc(x + 8 * FX_SCALE, skullY, 4.4 * FX_SCALE, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(x, skullY + 4);
    g.lineTo(x - 2.6, skullY + 9);
    g.lineTo(x + 2.6, skullY + 9);
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(38,66,10,0.45)";
    g.lineWidth = (1.4) * FX_SCALE;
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
      g.lineWidth = (1.2) * FX_SCALE;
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
  // B 卡通夸张风图鉴立绘：与战斗同一套卡通怪物。
  drawCartoonMonsterPortrait(g, type, r * 2.6, performance.now());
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

// The left tower + the elf's standing ground. The tower artwork
// (TOWER_TALL_URL) is the approved tall moonstone tower — grey
// stone brick, battlements with a pointed spire, silver crescent
// crest, pale-blue wall torches — standing at the far-left edge
// with part of its body cut off by the screen, its foot flat ON
// the cobblestone road: no pier, no steps, no raised deck. The
// elf stands on the same road just right of the tower, and the
// pet moon-rune circle lies flat beside her.
//
// The door (user, 2026-12-14, gatehouse rebuilt the same day
// after the first version read as a box stuck onto the tower):
// it must FACE THE BATTLEFIELD so the elf and her pet can walk
// out of it toward the monsters, yet the player must still SEE
// the door — so the gate is a shallow gabled portal grown out
// of the tower's RIGHT flank, not a separate gatehouse block:
// its wall plane turns between the battlefield (right) and the
// player, the gable slopes die into the tower wall, the side
// face turns the corner toward the battlefield, and the brick
// courses run at the tower's own scale from the same base line.
// The doorway is 134 tall (the elf is 124) and 62 wide along
// its plane, wide enough for elf + pet side by side. The
// artwork's old front-facing arch is sealed over with code-drawn
// stonework (drawSealedFrontArch) so no second door reads on the
// tower front; the gatehouse, its stone arch frame and both door
// leaves are drawn in code (drawTowerGate / drawDoorLeaf) — the
// leaves are independent, swing outward toward the battlefield,
// and are driven by battle-elapsed time (one open/close cycle at
// battle start) or pinned by s.doorOverride for the future
// walk-out entrance (engine TOWER_DOOR_MOUTH → TOWER_DOOR_EXIT).
const TOWER_W = 141;
const TOWER_X0 = -38;

// Portal geometry, in world px. The gate wall plane runs along
// GATE_U (right and slightly down as it turns toward the
// battlefield/viewer); verticals stay vertical. Door jambs:
// left (47, 338), right (97, 345); apex (72, 207).
const GATE_U = { x: 0.8, y: 0.11 };
// Screen direction of the door's outward normal (toward the
// battlefield and the viewer): leaves swing along it, light
// spills along it, the threshold extends along it.
const GATE_N = { x: 0.44, y: 0.3 };
const DOOR_L = { x: 47, y: 338 };
const DOOR_W = 62;
const DOOR_H = 134;
const DOOR_SPRING_H = 98;

function doorOpenAmount(elapsed: number): number {
  return entrancePose(elapsed).doorOpen;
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
  wood.addColorStop(0, "#71604c");
  wood.addColorStop(0.45, "#5f4f3d");
  wood.addColorStop(0.8, "#4c3e30");
  wood.addColorStop(1, "#3d3126");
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
  const bandH = Math.max(4.6, dh * 0.04);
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
  // Keyhole under the ring: a small iron escutcheon slot the
  // player can read at a glance.
  g.fillStyle = "#0a0c10";
  g.beginPath();
  g.arc(hx, hy + 7, 1.5, 0, Math.PI * 2);
  g.fill();
  g.fillRect(hx - 0.8, hy + 7, 1.6, 3.6);
  g.fillStyle = "rgba(196,220,244,0.35)";
  g.fillRect(hx - 0.8, hy + 7, 0.6, 3.6);
  // Iron shoe along the foot: the leaf's bottom edge is armoured
  // where boots and paws kick it, with its own rivet row.
  const shoeH = Math.max(4.5, dh * 0.04);
  const shoe = g.createLinearGradient(0, dh - shoeH, 0, dh);
  shoe.addColorStop(0, "#2c3138");
  shoe.addColorStop(1, "#07090c");
  g.fillStyle = shoe;
  g.fillRect(0, dh - shoeH, lw, shoeH);
  g.fillStyle = "rgba(190,215,240,0.22)";
  g.fillRect(0, dh - shoeH, lw, 0.8);
  for (const rx of [0.18, 0.5, 0.82]) {
    g.fillStyle = "#05070a";
    g.beginPath();
    g.arc(lw * rx, dh - shoeH / 2 + 0.4, 1.3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(215,232,248,0.6)";
    g.beginPath();
    g.arc(lw * rx - 0.4, dh - shoeH / 2 - 0.2, 0.55, 0, Math.PI * 2);
    g.fill();
  }
  // Moonlight wash: a cold veil over the timber so the door
  // sits in the same blue night light as the stone around it.
  g.fillStyle = "rgba(110,150,205,0.09)";
  g.fillRect(0, 0, lw, dh);
  // Swing shading: positive shade darkens the leaf as it turns
  // away from the light, deepest at the free edge; negative shade
  // is the opposite — the outward-swinging leaf catches cold
  // moonlight on its face, brightest at the free edge.
  if (shade > 0) {
    const sh = g.createLinearGradient(0, 0, lw, 0);
    sh.addColorStop(0, `rgba(2,4,10,${shade * 0.35})`);
    sh.addColorStop(1, `rgba(2,4,10,${shade})`);
    g.fillStyle = sh;
    g.fillRect(0, 0, lw, dh);
  } else if (shade < 0) {
    const li = g.createLinearGradient(0, 0, lw, 0);
    li.addColorStop(0, `rgba(165,205,255,${-shade * 0.1})`);
    li.addColorStop(1, `rgba(190,222,255,${-shade * 0.34})`);
    g.fillStyle = li;
    g.fillRect(0, 0, lw, dh);
  }
}

// ---- Stonework painter shared by the sealed front arch and the
// gatehouse wall: painted blue-grey bricks to match the tower
// artwork — per-brick tone, bevel light on top, shade below,
// speckle, the odd mossy or warm brick. Draws in the caller's
// current transform over the rect (0, 0, w, h), y downward.
function paintStoneBricks(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  rowH: number,
  brickL: number,
  seed: number,
  bright: number,
) {
  g.fillStyle = "#272e35";
  g.fillRect(0, 0, w, h);
  const rows = Math.ceil(h / rowH);
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const off = (r % 2) * brickL * 0.5 + fxHash(seed + r * 3.7) * 4;
    for (let x = -off; x < w; x += brickL) {
      const t = fxHash(seed * 1.3 + r * 17.1 + x * 0.37);
      const t2 = fxHash(seed * 2.9 + r * 7.3 + x * 0.53);
      // Base blue-grey, shifted per brick: some cooler, some
      // warmer, a few moss-tinted near the foot.
      const moss = y > h * 0.72 && t2 > 0.78;
      const warm = t2 < 0.14;
      const l = (0.82 + t * 0.36) * bright;
      const base: [number, number, number] = moss
        ? [86, 104, 92]
        : warm
          ? [112, 104, 94]
          : [100, 112, 122];
      const top = `rgb(${Math.round(base[0] * l * 1.22)},${Math.round(base[1] * l * 1.22)},${Math.round(base[2] * l * 1.22)})`;
      const mid = `rgb(${Math.round(base[0] * l)},${Math.round(base[1] * l)},${Math.round(base[2] * l)})`;
      const bot = `rgb(${Math.round(base[0] * l * 0.62)},${Math.round(base[1] * l * 0.62)},${Math.round(base[2] * l * 0.66)})`;
      const grad = g.createLinearGradient(0, y, 0, y + rowH);
      grad.addColorStop(0, top);
      grad.addColorStop(0.45, mid);
      grad.addColorStop(1, bot);
      g.fillStyle = grad;
      g.beginPath();
      g.roundRect(x + 1, y + 1, brickL - 2, rowH - 2, 2.2);
      g.fill();
      // bevel: moonlight hairline on the top edge, shade below
      g.fillStyle = "rgba(215,232,248,0.16)";
      g.fillRect(x + 2, y + 1.2, brickL - 4, 1);
      g.fillStyle = "rgba(5,8,14,0.28)";
      g.fillRect(x + 2, y + rowH - 2.2, brickL - 4, 1.1);
      // speckle so the stone is not flat
      for (let sp = 0; sp < 3; sp++) {
        const sx = x + 3 + fxHash(seed + r * 31 + x + sp * 7.7) * (brickL - 6);
        const sy = y + 2.5 + fxHash(seed + r * 13 + x * 1.7 + sp * 3.1) * (rowH - 5);
        g.fillStyle = sp === 0 ? "rgba(220,235,250,0.13)" : "rgba(8,12,18,0.18)";
        g.fillRect(sx, sy, 1.4, 1.1);
      }
    }
  }
}

// The artwork's old front-facing doorway, sealed: stonework in
// the tower's own brick scale over the arch's visible left part
// (the gatehouse covers the rest), feathered at the top so it
// melts into the painted wall, with the small arched window and
// the blue wall torch redrawn over it where the artwork had
// them. Cached on an offscreen canvas; only the torch flame and
// window glow animate per frame.
let sealedArchCanvas: HTMLCanvasElement | null = null;
function drawSealedFrontArch(g: CanvasRenderingContext2D, now: number) {
  if (!sealedArchCanvas) {
    const c = document.createElement("canvas");
    c.width = 84;
    c.height = 324;
    const cg = c.getContext("2d");
    if (cg) {
      cg.scale(2, 2);
      paintStoneBricks(cg, 42, 162, 10, 23, 41, 0.86);
      // ambient occlusion pooling toward the foot and the
      // gatehouse junction on the right
      const ao = cg.createLinearGradient(0, 96, 0, 162);
      ao.addColorStop(0, "rgba(4,8,16,0)");
      ao.addColorStop(1, "rgba(4,8,16,0.42)");
      cg.fillStyle = ao;
      cg.fillRect(0, 96, 42, 66);
      const jn = cg.createLinearGradient(24, 0, 42, 0);
      jn.addColorStop(0, "rgba(4,8,16,0)");
      jn.addColorStop(1, "rgba(4,8,16,0.38)");
      cg.fillStyle = jn;
      cg.fillRect(24, 0, 18, 162);
      // feather the top edge into the painted tower wall (one
      // destination-in pass over the whole patch: transparent at
      // the very top, solid from 26px down)
      cg.globalCompositeOperation = "destination-in";
      const feather = cg.createLinearGradient(0, 0, 0, 162);
      feather.addColorStop(0, "rgba(0,0,0,0)");
      feather.addColorStop(26 / 162, "rgba(0,0,0,1)");
      feather.addColorStop(1, "rgba(0,0,0,1)");
      cg.fillStyle = feather;
      cg.fillRect(0, 0, 42, 162);
      cg.globalCompositeOperation = "source-over";
    }
    sealedArchCanvas = c;
  }
  g.drawImage(sealedArchCanvas, -2, 186, 42, 162);
  // The small arched window, redrawn where the artwork had it.
  g.save();
  const wx = 7;
  const wy = 196;
  const ww = 13;
  const wh = 36;
  g.beginPath();
  g.moveTo(wx - ww / 2, wy + wh);
  g.lineTo(wx - ww / 2, wy + 12);
  g.quadraticCurveTo(wx - ww / 2, wy + 2, wx, wy);
  g.quadraticCurveTo(wx + ww / 2, wy + 2, wx + ww / 2, wy + 12);
  g.lineTo(wx + ww / 2, wy + wh);
  g.closePath();
  const glass = g.createLinearGradient(0, wy, 0, wy + wh);
  glass.addColorStop(0, "#1d2f4a");
  glass.addColorStop(0.6, "#101d30");
  glass.addColorStop(1, "#0a1424");
  g.fillStyle = glass;
  g.fill();
  g.strokeStyle = "#7d8a94";
  g.lineWidth = 2.4;
  g.stroke();
  g.strokeStyle = "rgba(10,16,26,0.85)";
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(wx, wy + 3);
  g.lineTo(wx, wy + wh);
  g.moveTo(wx - ww / 2 + 1, wy + 16);
  g.lineTo(wx + ww / 2 - 1, wy + 16);
  g.moveTo(wx - ww / 2 + 1, wy + 25);
  g.lineTo(wx + ww / 2 - 1, wy + 25);
  g.stroke();
  // cold moonlight sheen + sill
  g.fillStyle = "rgba(165,205,255,0.16)";
  g.beginPath();
  g.moveTo(wx - 4, wy + wh);
  g.lineTo(wx + 1, wy + 6);
  g.lineTo(wx + 4.5, wy + 6);
  g.lineTo(wx - 0.5, wy + wh);
  g.closePath();
  g.fill();
  g.fillStyle = "#5d6871";
  g.fillRect(wx - ww / 2 - 2, wy + wh, ww + 4, 3);
  g.fillStyle = "rgba(215,232,248,0.35)";
  g.fillRect(wx - ww / 2 - 2, wy + wh, ww + 4, 1);
  g.restore();
  drawWallTorch(g, 8, 284, now, 1);
}

// A blue-flame wall torch: iron bracket and cup, a teardrop
// flame flickering on seeded phases, and its cold glow pooling
// on the wall behind. (x, y) is the cup.
function drawWallTorch(g: CanvasRenderingContext2D, x: number, y: number, now: number, seed: number) {
  const flick = 0.86 + Math.sin(now / 130 + seed * 7) * 0.08 + Math.sin(now / 57 + seed * 3) * 0.06;
  g.save();
  const glow = g.createRadialGradient(x, y - 8, 2, x, y - 8, 34);
  glow.addColorStop(0, `rgba(125,190,255,${0.34 * flick})`);
  glow.addColorStop(1, "rgba(125,190,255,0)");
  g.fillStyle = glow;
  g.fillRect(x - 36, y - 44, 72, 72);
  // bracket + cup
  g.strokeStyle = "#14181e";
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(x, y + 16);
  g.lineTo(x, y + 2);
  g.stroke();
  g.fillStyle = "#1d232b";
  g.beginPath();
  g.moveTo(x - 5.5, y - 2);
  g.lineTo(x + 5.5, y - 2);
  g.lineTo(x + 3, y + 4);
  g.lineTo(x - 3, y + 4);
  g.closePath();
  g.fill();
  g.fillStyle = "rgba(196,220,244,0.4)";
  g.fillRect(x - 5.5, y - 2.6, 11, 1);
  // flame: true blue particle fire — particles born in the cup,
  // rising, curling and cooling (2026-12-14; was two teardrop
  // paths leaning with the flicker)
  drawFlamePlume(g, x, y - 2, {
    width: 12,
    height: 19 * flick,
    time: now / 1000,
    seed: seed * 37.7,
    alpha: 0.95,
    count: 46,
    palette: "blue",
    lean: Math.sin(now / 210 + seed * 5) * 2.2,
    baseSquash: 0.3,
  });
  g.restore();
}

// The gabled portal + battlefield-facing door, grown out of the
// tower sprite's right flank (rebuilt 2026-12-14: the first
// gatehouse was a rectangular box with a flat cap slab pasted
// over the tower front and read as stuck on). Now the portal
// front is one house-shaped stone face whose gable slopes die
// into the tower wall, its side face turns the corner toward
// the battlefield, brick courses run at the tower's own scale
// from the tower's base line, and a low plinth + threshold tie
// it to the road. Order: sealed front arch, contact shadow,
// side face, portal front, gable coping, plinth, threshold,
// interior, arch frame, leaves swinging outward, hinges, torch,
// light spill.
function drawTowerGate(g: CanvasRenderingContext2D, s: BattleState, now: number) {
  drawSealedFrontArch(g, now);
  const open = s.doorOverride ?? doorOpenAmount(s.elapsed);
  // Leaf stagger: a real double door never moves as one slab —
  // the left leaf breaks away first, the right follows a beat
  // behind, and they settle back together at both ends.
  const openL = Math.min(1, open * 1.12);
  const openR = Math.max(0, Math.min(1, (open - 0.09) / 0.91));
  const doorR = { x: DOOR_L.x + GATE_U.x * DOOR_W, y: DOOR_L.y + GATE_U.y * DOOR_W };
  const apex = { x: (DOOR_L.x + doorR.x) / 2, y: (DOOR_L.y + doorR.y) / 2 - DOOR_H };
  const springL = { x: DOOR_L.x, y: DOOR_L.y - DOOR_SPRING_H };
  const springR = { x: doorR.x, y: doorR.y - DOOR_SPRING_H };

  // Portal silhouette. Front face (the diagonal plane the door
  // sits in): tapered sides, gable shoulders and apex. The side
  // face is the same silhouette shifted by the depth vector —
  // right and up, turning away toward the battlefield.
  const FL = { x: 32, y: 340 };
  const FR = { x: 110, y: 349 };
  const TR = { x: 108, y: 224 };
  const SR = { x: 102, y: 202 };
  const GA = { x: 72, y: 186 };
  const SL = { x: 38, y: 198 };
  const TL = { x: 36, y: 216 };
  const DEPTH = { x: 17, y: -9 };
  const frontPath = () => {
    g.beginPath();
    g.moveTo(FL.x, FL.y);
    g.lineTo(FR.x, FR.y);
    g.lineTo(TR.x, TR.y);
    g.lineTo(SR.x, SR.y);
    g.lineTo(GA.x, GA.y);
    g.lineTo(SL.x, SL.y);
    g.lineTo(TL.x, TL.y);
    g.closePath();
  };

  // Contact shadow where the portal meets the road, cast toward
  // the battlefield and pooling under the threshold.
  g.save();
  g.translate(80, 353);
  g.scale(1, 0.11);
  g.translate(-80, -353);
  const gShadow = g.createRadialGradient(80, 353, 6, 80, 353, 60);
  gShadow.addColorStop(0, "rgba(2,6,18,0.52)");
  gShadow.addColorStop(1, "rgba(2,6,18,0)");
  g.fillStyle = gShadow;
  g.fillRect(16, 293, 128, 120);
  g.restore();

  // Side face: darker stone turning the corner toward the
  // battlefield. Courses follow the depth direction (rising to
  // the right) at the same row height as the front, so the two
  // faces share one masonry rhythm around the corner.
  g.save();
  g.beginPath();
  g.moveTo(FR.x, FR.y);
  g.lineTo(FR.x + DEPTH.x, FR.y + DEPTH.y);
  g.lineTo(TR.x + DEPTH.x, TR.y + DEPTH.y);
  g.lineTo(SR.x + DEPTH.x, SR.y + DEPTH.y);
  g.lineTo(SR.x, SR.y);
  g.lineTo(TR.x, TR.y);
  g.closePath();
  g.clip();
  const sideGrad = g.createLinearGradient(FR.x, 0, FR.x + DEPTH.x, 0);
  sideGrad.addColorStop(0, "#55626c");
  sideGrad.addColorStop(0.35, "#46525c");
  sideGrad.addColorStop(1, "#333e47");
  g.fillStyle = sideGrad;
  g.fillRect(FR.x - 2, SR.y + DEPTH.y - 4, DEPTH.x + 6, FR.y - SR.y + 16);
  g.strokeStyle = "rgba(8,12,18,0.55)";
  g.lineWidth = 1.1;
  for (let y = FR.y - 10.5; y > SR.y - 12; y -= 10.5) {
    g.beginPath();
    g.moveTo(FR.x - 2, y);
    g.lineTo(FR.x + DEPTH.x + 2, y + DEPTH.y);
    g.stroke();
  }
  // staggered vertical joints on the side courses
  g.strokeStyle = "rgba(8,12,18,0.4)";
  for (let r = 0; r < 14; r++) {
    const y = FR.y - 10.5 * r;
    const jx = FR.x + 4 + (r % 2) * 6;
    g.beginPath();
    g.moveTo(jx, y);
    g.lineTo(jx + DEPTH.x * 0.28, y - 10.5 + DEPTH.y * 0.28);
    g.stroke();
  }
  // moonlight catches the corner arris, the far edge falls dark
  const sideLight = g.createLinearGradient(FR.x, 0, FR.x + DEPTH.x, 0);
  sideLight.addColorStop(0, "rgba(190,222,255,0.20)");
  sideLight.addColorStop(0.3, "rgba(190,222,255,0)");
  sideLight.addColorStop(1, "rgba(2,6,14,0.38)");
  g.fillStyle = sideLight;
  g.fillRect(FR.x - 2, SR.y + DEPTH.y - 4, DEPTH.x + 6, FR.y - SR.y + 16);
  const sideFoot = g.createLinearGradient(0, FR.y - 44, 0, FR.y + 4);
  sideFoot.addColorStop(0, "rgba(3,7,15,0)");
  sideFoot.addColorStop(1, "rgba(3,7,15,0.45)");
  g.fillStyle = sideFoot;
  g.fillRect(FR.x - 2, FR.y - 44, DEPTH.x + 6, 50);
  g.restore();

  // Portal front: bricks painted in the wall plane's own
  // transform (across along GATE_U, up vertical), clipped to
  // the gabled silhouette. Row height and brick length match
  // the tower artwork's masonry and courses start at the base
  // line, so they line up with the tower's own courses at the
  // junction instead of floating at their own rhythm.
  g.save();
  frontPath();
  g.clip();
  g.transform(GATE_U.x, GATE_U.y, 0, -1, FL.x, FL.y);
  paintStoneBricks(g, 102, 164, 10.5, 21, 7, 0.85);
  g.setTransform(1, 0, 0, 1, 0, 0);
  // Light modelling: junction shadow where the portal leaves
  // the tower front, moonlight gathering toward the battlefield
  // corner, occlusion pooling at the foot.
  const jShade = g.createLinearGradient(FL.x, 0, FL.x + 22, 0);
  jShade.addColorStop(0, "rgba(3,7,15,0.46)");
  jShade.addColorStop(1, "rgba(3,7,15,0)");
  g.fillStyle = jShade;
  g.fillRect(FL.x - 2, GA.y - 4, 26, FL.y - GA.y + 16);
  const cornerLight = g.createLinearGradient(FR.x - 36, 0, FR.x, 0);
  cornerLight.addColorStop(0, "rgba(165,205,255,0)");
  cornerLight.addColorStop(1, "rgba(165,205,255,0.15)");
  g.fillStyle = cornerLight;
  g.fillRect(FR.x - 38, GA.y - 4, 40, FR.y - GA.y + 16);
  const footAo = g.createLinearGradient(0, FL.y - 48, 0, FR.y + 4);
  footAo.addColorStop(0, "rgba(3,7,15,0)");
  footAo.addColorStop(1, "rgba(3,7,15,0.42)");
  g.fillStyle = footAo;
  g.fillRect(FL.x - 2, FL.y - 50, FR.x - FL.x + 6, 62);
  g.restore();

  // Quoins climb the battlefield corner; the tower-side junction
  // is left to the shadow gradient and matched brick courses, so
  // no hard seam line runs down the tower front.
  g.save();
  for (let i = 0; i < 11; i++) {
    const cy = 336 - i * 10.5;
    const cx = 104.5 + (336 - cy) * 0.012;
    g.fillStyle = i % 2 ? "#5b6771" : "#6d7a84";
    g.fillRect(cx, cy, 6, 9.4);
    g.fillStyle = "rgba(215,232,248,0.24)";
    g.fillRect(cx, cy, 6, 1.1);
    g.fillStyle = "rgba(5,8,14,0.3)";
    g.fillRect(cx, cy + 8.3, 6, 1.1);
  }
  // lit arris down the battlefield corner
  g.strokeStyle = "rgba(215,235,252,0.42)";
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(TR.x, TR.y);
  g.lineTo(FR.x, FR.y);
  g.stroke();
  g.restore();

  // Gable coping: a stone cap following both slopes, with its
  // depth showing on the battlefield slope — the roof edge that
  // replaces the old flat slab. A small finial stone crowns the
  // apex where the slopes meet the tower.
  g.save();
  g.beginPath();
  g.moveTo(GA.x, GA.y);
  g.lineTo(SR.x, SR.y);
  g.lineTo(SR.x + DEPTH.x * 0.62, SR.y + DEPTH.y * 0.62);
  g.lineTo(GA.x + DEPTH.x * 0.62, GA.y + DEPTH.y * 0.62);
  g.closePath();
  const roofSide = g.createLinearGradient(GA.x, GA.y, SR.x, SR.y);
  roofSide.addColorStop(0, "#7c8a94");
  roofSide.addColorStop(1, "#525f69");
  g.fillStyle = roofSide;
  g.fill();
  g.strokeStyle = "#76838d";
  g.lineWidth = 3.6;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(SL.x - 1, SL.y + 1);
  g.lineTo(GA.x, GA.y);
  g.lineTo(SR.x + 1, SR.y + 1);
  g.stroke();
  g.strokeStyle = "rgba(225,242,255,0.34)";
  g.lineWidth = 1.3;
  g.beginPath();
  g.moveTo(SL.x - 1, SL.y - 1.2);
  g.lineTo(GA.x, GA.y - 2.2);
  g.lineTo(SR.x + 1, SR.y - 1.2);
  g.stroke();
  g.strokeStyle = "rgba(5,8,14,0.4)";
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(SL.x - 1, SL.y + 3.4);
  g.lineTo(GA.x, GA.y + 2.4);
  g.lineTo(SR.x + 1, SR.y + 3.4);
  g.stroke();
  // coping joints across the cap
  g.strokeStyle = "rgba(12,18,26,0.5)";
  g.lineWidth = 1;
  for (const t of [0.25, 0.5, 0.75]) {
    for (const [p0, p1] of [
      [SL, GA],
      [GA, SR],
    ] as const) {
      const px = p0.x + (p1.x - p0.x) * t;
      const py = p0.y + (p1.y - p0.y) * t;
      g.beginPath();
      g.moveTo(px - 1.2, py - 2.4);
      g.lineTo(px + 1.2, py + 2.4);
      g.stroke();
    }
  }
  // finial: a small crescent-crowned stone at the apex
  g.fillStyle = "#77858f";
  g.beginPath();
  g.moveTo(GA.x - 3.4, GA.y - 1);
  g.lineTo(GA.x + 3.4, GA.y - 1);
  g.lineTo(GA.x + 1.8, GA.y - 8);
  g.lineTo(GA.x - 1.8, GA.y - 8);
  g.closePath();
  g.fill();
  g.fillStyle = "rgba(226,242,255,0.8)";
  g.beginPath();
  g.arc(GA.x, GA.y - 10.5, 3, Math.PI * 0.35, Math.PI * 1.65);
  g.arc(GA.x + 1.5, GA.y - 10.5, 2.4, Math.PI * 1.55, Math.PI * 0.45, true);
  g.closePath();
  g.fill();
  g.restore();

  // Plinth: a low, slightly proud stone base running around
  // the portal foot and turning the side corner — the portal
  // stands on it, flat on the road like the tower itself.
  g.save();
  g.beginPath();
  g.moveTo(30, 341);
  g.lineTo(112, 350);
  g.lineTo(110.5, 336);
  g.lineTo(32, 327);
  g.closePath();
  const plinth = g.createLinearGradient(0, 327, 0, 350);
  plinth.addColorStop(0, "#5d6973");
  plinth.addColorStop(1, "#39434c");
  g.fillStyle = plinth;
  g.fill();
  g.beginPath();
  g.moveTo(112, 350);
  g.lineTo(112 + DEPTH.x, 350 + DEPTH.y);
  g.lineTo(110.5 + DEPTH.x, 336 + DEPTH.y);
  g.lineTo(110.5, 336);
  g.closePath();
  g.fillStyle = "#313b44";
  g.fill();
  g.strokeStyle = "rgba(215,235,252,0.35)";
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(32, 327);
  g.lineTo(110.5, 336);
  g.lineTo(110.5 + DEPTH.x, 336 + DEPTH.y);
  g.stroke();
  g.strokeStyle = "rgba(8,12,18,0.5)";
  g.lineWidth = 1;
  for (const f of [0.2, 0.42, 0.64, 0.86]) {
    const px = 30 + (112 - 30) * f;
    const py = 341 + (350 - 341) * f;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px - 1, py - 13);
    g.stroke();
  }
  g.restore();

  // Threshold: a worn stone slab extending from the door mouth
  // toward the battlefield — the step the elf and pet cross,
  // sized to the doorway, not a platform.
  g.save();
  const thA = { x: DOOR_L.x - 3, y: DOOR_L.y + 2 };
  const thB = { x: doorR.x + 3, y: doorR.y + 2 };
  const thC = { x: thB.x + GATE_N.x * 30, y: thB.y + GATE_N.y * 30 };
  const thD = { x: thA.x + GATE_N.x * 30, y: thA.y + GATE_N.y * 30 };
  g.beginPath();
  g.moveTo(thA.x, thA.y);
  g.lineTo(thB.x, thB.y);
  g.lineTo(thC.x, thC.y);
  g.lineTo(thD.x, thD.y);
  g.closePath();
  const thGrad = g.createLinearGradient(thA.x, thA.y, thC.x, thC.y);
  thGrad.addColorStop(0, "#5a656f");
  thGrad.addColorStop(0.55, "#4b555f");
  thGrad.addColorStop(1, "#39424b");
  g.fillStyle = thGrad;
  g.fill();
  g.strokeStyle = "rgba(8,12,18,0.55)";
  g.lineWidth = 1.1;
  for (const f of [0.33, 0.66]) {
    g.beginPath();
    g.moveTo(thA.x + (thB.x - thA.x) * f, thA.y + (thB.y - thA.y) * f);
    g.lineTo(thD.x + (thC.x - thD.x) * f, thD.y + (thC.y - thD.y) * f);
    g.stroke();
  }
  g.beginPath();
  g.moveTo((thA.x + thD.x) / 2, (thA.y + thD.y) / 2);
  g.lineTo((thB.x + thC.x) / 2, (thB.y + thC.y) / 2);
  g.stroke();
  // worn pale path down the middle where feet cross
  const wear = g.createRadialGradient(apex.x, thA.y + 8, 2, apex.x, thA.y + 8, 28);
  wear.addColorStop(0, "rgba(200,220,240,0.14)");
  wear.addColorStop(1, "rgba(200,220,240,0)");
  g.fillStyle = wear;
  g.fillRect(thA.x - 4, thA.y - 4, thC.x - thA.x + 8, 26);
  // front edge band
  g.beginPath();
  g.moveTo(thD.x, thD.y);
  g.lineTo(thC.x, thC.y);
  g.lineTo(thC.x, thC.y + 4);
  g.lineTo(thD.x, thD.y + 4);
  g.closePath();
  g.fillStyle = "#272f37";
  g.fill();
  g.fillStyle = "rgba(200,226,250,0.3)";
  g.fillRect(thD.x, thD.y, thC.x - thD.x, 1);
  g.restore();

  // Arch path in screen space; `expand` grows it outward for
  // the stone frame.
  const archPath = (expand: number) => {
    const lx = DOOR_L.x - GATE_U.x * expand;
    const rx = doorR.x + GATE_U.x * expand;
    g.beginPath();
    g.moveTo(lx, DOOR_L.y - GATE_U.y * expand);
    g.lineTo(lx, springL.y - GATE_U.y * expand);
    g.quadraticCurveTo(lx, apex.y + 20 - expand * 0.4, apex.x, apex.y - expand);
    g.quadraticCurveTo(rx, apex.y + 20 - expand * 0.4, rx, springR.y + GATE_U.y * expand);
    g.lineTo(rx, doorR.y + GATE_U.y * expand);
    g.closePath();
  };

  // Interior: a hall with somewhere inside to walk out of —
  // back wall set into the tower, side walls converging, floor
  // pooling with cold light, a moonbeam with dust while open.
  g.save();
  archPath(0);
  g.clip();
  const inner = g.createLinearGradient(0, apex.y, 0, doorR.y);
  inner.addColorStop(0, "#02040a");
  inner.addColorStop(0.55, "#050912");
  inner.addColorStop(0.85, "#081120");
  inner.addColorStop(1, "#0d1a2c");
  g.fillStyle = inner;
  g.fillRect(DOOR_L.x - 4, apex.y - 4, doorR.x - DOOR_L.x + 8, DOOR_H + 14);
  // back-wall arch, smaller and shifted into the tower
  g.save();
  g.translate(-9, -4);
  g.scale(0.86, 0.92);
  g.translate(-apex.x * (1 / 0.86 - 1) + 8, -apex.y * (1 / 0.92 - 1));
  archPath(0);
  const back = g.createLinearGradient(0, apex.y, 0, doorR.y);
  back.addColorStop(0, "#0a1322");
  back.addColorStop(1, "#122036");
  g.fillStyle = back;
  g.fill();
  g.restore();
  // side walls of the passage
  for (const side of [-1, 1]) {
    const xEdge = side < 0 ? DOOR_L.x : doorR.x;
    const wallGrad = g.createLinearGradient(xEdge, 0, xEdge - side * 16, 0);
    wallGrad.addColorStop(0, "rgba(0,0,0,0.6)");
    wallGrad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = wallGrad;
    g.fillRect(side < 0 ? xEdge - 2 : xEdge - 16, apex.y, 18, DOOR_H + 10);
  }
  if (open > 0.03) {
    const beamA = 0.15 * open;
    const beam = g.createLinearGradient(0, apex.y, 0, doorR.y);
    beam.addColorStop(0, `rgba(165,205,255,${beamA})`);
    beam.addColorStop(1, `rgba(165,205,255,${beamA * 0.25})`);
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(apex.x - 10, apex.y + 4);
    g.lineTo(apex.x + 10, apex.y + 4);
    g.lineTo(doorR.x - 4, doorR.y);
    g.lineTo(DOOR_L.x + 4, DOOR_L.y);
    g.closePath();
    g.fill();
    g.fillStyle = "#dbeafe";
    for (let i = 0; i < 7; i++) {
      const sd = i * 8.13 + 3.7;
      const ph = (now / (5200 + fxHash(sd) * 2600) + fxHash(sd + 2)) % 1;
      const mx = apex.x + (fxHash(sd + 1) - 0.5) * (14 + ph * 30);
      const my = apex.y + 10 + ph * (DOOR_H - 24);
      g.globalAlpha = beamA * 2.6 * Math.sin(ph * Math.PI) * (0.5 + 0.5 * Math.abs(Math.sin(now / 700 + i * 2.3)));
      g.beginPath();
      g.arc(mx, my, 0.9 + fxHash(sd + 3) * 0.9, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  const pool = g.createRadialGradient(apex.x, doorR.y, 2, apex.x, doorR.y, 46);
  pool.addColorStop(0, `rgba(110,165,230,${0.1 + 0.14 * open})`);
  pool.addColorStop(1, "rgba(110,165,230,0)");
  g.fillStyle = pool;
  g.fillRect(DOOR_L.x - 4, apex.y - 4, doorR.x - DOOR_L.x + 8, DOOR_H + 14);
  if (s.towerFlash > 0) {
    g.fillStyle = "rgba(248,113,113,0.22)";
    g.fillRect(DOOR_L.x - 4, apex.y - 4, doorR.x - DOOR_L.x + 8, DOOR_H + 14);
  }
  g.restore();

  // Stone arch frame: a voussoir band around the opening with
  // radial joints, a lighter keystone at the crown, and stacked
  // jamb blocks down both sides.
  g.save();
  archPath(2.8);
  g.strokeStyle = "#6b777f";
  g.lineWidth = 5.6;
  g.stroke();
  archPath(5.8);
  g.strokeStyle = "rgba(220,238,252,0.28)";
  g.lineWidth = 1.3;
  g.stroke();
  archPath(0.2);
  g.strokeStyle = "rgba(3,6,12,0.65)";
  g.lineWidth = 2.2;
  g.stroke();
  // voussoir joints sampled along both arch curves
  g.strokeStyle = "rgba(12,18,26,0.6)";
  g.lineWidth = 1.2;
  const quad = (p0: number, c: number, p1: number, t: number) =>
    (1 - t) * (1 - t) * p0 + 2 * t * (1 - t) * c + t * t * p1;
  for (const side of [-1, 1]) {
    const jx = side < 0 ? DOOR_L.x - GATE_U.x * 2.8 : doorR.x + GATE_U.x * 2.8;
    const jy = side < 0 ? springL.y - GATE_U.y * 2.8 : springR.y + GATE_U.y * 2.8;
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      const px = quad(jx, jx, apex.x, t);
      const py = quad(jy, apex.y + 18.9, apex.y - 2.8, t);
      const dx = px - apex.x;
      const dy = py - (apex.y + 26);
      const dl = Math.hypot(dx, dy) || 1;
      g.beginPath();
      g.moveTo(px - (dx / dl) * 2.7, py - (dy / dl) * 2.7);
      g.lineTo(px + (dx / dl) * 2.7, py + (dy / dl) * 2.7);
      g.stroke();
    }
    // jamb blocks
    const jambTop = side < 0 ? springL.y : springR.y;
    const jambBot = side < 0 ? DOOR_L.y : doorR.y;
    const jambX = side < 0 ? DOOR_L.x - 5.8 : doorR.x + 0.2;
    for (let y = jambTop + 2, i = 0; y < jambBot - 4; y += 12.5, i++) {
      g.fillStyle = i % 2 ? "#5f6b74" : "#707c86";
      g.fillRect(jambX, y, 5.6, 11);
      g.fillStyle = "rgba(220,238,252,0.2)";
      g.fillRect(jambX, y, 5.6, 1.1);
      g.fillStyle = "rgba(5,8,14,0.32)";
      g.fillRect(jambX, y + 9.9, 5.6, 1.1);
    }
  }
  // keystone wedge at the crown
  g.beginPath();
  g.moveTo(apex.x - 4.2, apex.y - 7);
  g.lineTo(apex.x + 4.2, apex.y - 7);
  g.lineTo(apex.x + 2.8, apex.y + 2.6);
  g.lineTo(apex.x - 2.8, apex.y + 2.6);
  g.closePath();
  const keyGrad = g.createLinearGradient(0, apex.y - 9, 0, apex.y + 3);
  keyGrad.addColorStop(0, "#9fb0ba");
  keyGrad.addColorStop(1, "#67737d");
  g.fillStyle = keyGrad;
  g.fill();
  g.strokeStyle = "rgba(12,18,26,0.55)";
  g.lineWidth = 1;
  g.stroke();
  // tiny crescent carved on the keystone
  g.fillStyle = "rgba(226,242,255,0.75)";
  g.beginPath();
  g.arc(apex.x, apex.y - 2.6, 2.6, Math.PI * 0.35, Math.PI * 1.65);
  g.arc(apex.x + 1.3, apex.y - 2.6, 2.1, Math.PI * 1.55, Math.PI * 0.45, true);
  g.closePath();
  g.fill();
  g.restore();

  // The leaves, swinging OUTWARD toward the battlefield around
  // their jamb hinges. Each leaf is painted in its own local
  // space (hinge at x=0, free edge at x=33, arched top following
  // the doorway curve) and projected through the swing: the
  // across vector rotates from the wall plane toward the outward
  // normal, so the leaf foreshortens and its free edge travels
  // toward the viewer as it opens.
  const leafW = DOOR_W / 2;
  const swayBase = Math.sin(now / 320) * 0.1;
  const swayAmp = 0.35 + 2.2 * Math.max(openL * (1 - openL), openR * (1 - openR));
  const drawLeaf = (side: -1 | 1, leafOpen: number, seed: number) => {
    // ~53° at full open: wider and the right leaf (whose across
    // vector already points back along the wall plane) would
    // foreshorten to invisibility against its jamb.
    const theta = leafOpen * 0.92;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    // across vector: closed it runs along the wall plane toward
    // the centre; open it rotates out along the normal
    const vx = -side * GATE_U.x * cos + GATE_N.x * sin;
    const vy = -side * GATE_U.y * cos + GATE_N.y * sin;
    const hingeTop =
      side < 0
        ? { x: DOOR_L.x, y: DOOR_L.y - DOOR_H }
        : { x: doorR.x, y: doorR.y - DOOR_H };
    // soft shadow the swinging leaf throws on threshold/wall
    if (leafOpen > 0.04) {
      const fb = { x: hingeTop.x + vx * leafW, y: hingeTop.y + vy * leafW + DOOR_H };
      const hb = { x: hingeTop.x, y: hingeTop.y + DOOR_H };
      g.save();
      g.fillStyle = `rgba(2,6,14,${0.26 * leafOpen})`;
      g.beginPath();
      g.moveTo(hb.x, hb.y + 2);
      g.lineTo(fb.x, fb.y + 2);
      g.lineTo(fb.x + 10, fb.y + 7);
      g.lineTo(hb.x + 10, hb.y + 7);
      g.closePath();
      g.fill();
      g.restore();
    }
    g.save();
    g.transform(vx, vy, 0, 1, hingeTop.x, hingeTop.y);
    // arched leaf outline: spring height at the hinge rising to
    // the crown at the free (centre) edge
    g.beginPath();
    g.moveTo(0, DOOR_H - DOOR_SPRING_H);
    g.quadraticCurveTo(0, 22, leafW, 0);
    g.lineTo(leafW, DOOR_H);
    g.lineTo(0, DOOR_H);
    g.closePath();
    g.clip();
    drawDoorLeaf(g, leafW, DOOR_H, -leafOpen * 0.85, seed, swayBase * swayAmp * -side);
    g.restore();
    // leaf edge thickness along the free edge while it stands open
    if (leafOpen > 0.03) {
      const ft = { x: hingeTop.x + vx * leafW, y: hingeTop.y + vy * leafW };
      const fb = { x: ft.x, y: ft.y + DOOR_H };
      const ex = GATE_N.x * 4.5 * sin;
      const ey = GATE_N.y * 4.5 * sin;
      g.save();
      g.beginPath();
      g.moveTo(ft.x, ft.y);
      g.lineTo(ft.x + ex, ft.y + ey);
      g.lineTo(fb.x + ex, fb.y + ey);
      g.lineTo(fb.x, fb.y);
      g.closePath();
      const edge = g.createLinearGradient(ft.x, 0, ft.x + ex, 0);
      edge.addColorStop(0, "#3d2c1a");
      edge.addColorStop(1, "#191008");
      g.fillStyle = edge;
      g.fill();
      g.restore();
    }
  };
  drawLeaf(-1, openL, 1);
  drawLeaf(1, openR, 2);
  // Centre seam while the leaves are shut, fading as they part.
  if (open < 0.98) {
    g.save();
    g.strokeStyle = `rgba(0,0,0,${0.55 * (1 - open)})`;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(apex.x, apex.y + 3);
    g.lineTo(apex.x, (DOOR_L.y + doorR.y) / 2);
    g.stroke();
    g.restore();
  }
  // Hinge barrels on both jambs at the iron-band heights.
  g.save();
  for (const side of [-1, 1] as const) {
    const hx = side < 0 ? DOOR_L.x - 1.5 : doorR.x - 1.5;
    const hy0 = (side < 0 ? DOOR_L.y : doorR.y) - DOOR_H;
    for (const bf of [0.16, 0.5, 0.84]) {
      const hy = hy0 + DOOR_H * bf;
      g.fillStyle = "#14181e";
      g.beginPath();
      g.roundRect(hx, hy - 4.5, 3.4, 9, 1.6);
      g.fill();
      g.fillStyle = "rgba(196,220,244,0.45)";
      g.fillRect(hx + 0.6, hy - 4, 1, 8);
    }
  }
  g.restore();

  // Torch on the battlefield-facing return wall, lighting the
  // threshold and the walk-out path.
  drawWallTorch(g, 119, 262, now, 3);

  // Moonlight spilling out of the open door across the threshold
  // toward the battlefield.
  if (open > 0.02) {
    g.save();
    const spill = g.createLinearGradient(apex.x, doorR.y, apex.x + GATE_N.x * 92, doorR.y + GATE_N.y * 92);
    spill.addColorStop(0, `rgba(140,190,255,${0.2 * open})`);
    spill.addColorStop(1, "rgba(140,190,255,0)");
    g.fillStyle = spill;
    g.beginPath();
    g.moveTo(DOOR_L.x + 2, DOOR_L.y + 2);
    g.lineTo(doorR.x - 2, doorR.y + 2);
    g.lineTo(doorR.x + GATE_N.x * 90, doorR.y + GATE_N.y * 90);
    g.lineTo(DOOR_L.x + GATE_N.x * 90, DOOR_L.y + GATE_N.y * 90);
    g.closePath();
    g.fill();
    g.restore();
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
  // B 卡通夸张风高塔 + 门 + 主角（cartoon.ts），站位/脚线不变：
  // 主角脚底 ELF_FEET_Y、宝珠落在 elfPos（TOWER_X+30, 248）。
  drawCartoonTower(g, s, now);
  // 出场走出大门（2026-12-22，engine entrancePose）：开局约 1.5 秒
  // 主角不在战斗位——门先打开、她在门内暗处只露轮廓，随后迈步
  // 走出（双腿交替/身体起伏/衣摆法杖随步伐摆）、到位停步，宠物
  // 跟随走出到爪印圈，门在身后关上。绘制顺序是关键：宠物与主角
  // 画在塔之后、门洞遮罩层（暗色 + 门扇 + 门框）之前，所以门关
  // 时他们被完全藏在门内，开门时只从门缝后露出来，走出门框的
  // 部分立刻变亮。训练营同一时序。出场结束后走原站位绘制。
  const pose = entrancePose(s.elapsed);
  if (pose.active) {
    drawCartoonElf(g, pose.heroX, pose.heroY, ELF_H, s.elfAttackT, now, {
      phase: pose.heroWalkPhase,
      amp: pose.heroWalkAmp,
      settle: pose.heroSettle,
    });
    // Pet after the elf (same layer order as the settled scene) so
    // it reads beside her legs while following her out, instead of
    // vanishing behind her cape for the whole walk.
    if (s.pet) {
      const aura = Math.min(1, Math.max(0, (pose.petX + 130) / 32));
      drawCartoonPet(g, s.pet.speciesId, s.pet.realm, pose.petX, pose.petY, now, s.petCastT, {
        phase: pose.petWalkPhase,
        amp: pose.petWalkAmp,
        aura,
      });
    }
    drawTowerDoorwayOverlay(g, s);
  } else {
    drawCartoonElf(g, TOWER_X, ELF_FEET_Y, ELF_H, s.elfAttackT, now);
    // 出战宠物站在主角旁的爪印圈上（没出战宠物时只留爪印圈）。
    if (s.pet) drawCartoonPet(g, s.pet.speciesId, s.pet.realm, PET_X, PET_Y, now, s.petCastT);
  }
  // 小蝙蝠护盾：塔身一层蓝泡，护盾还在就一直显示。
  if (s.towerShield > 0) {
    g.save();
    g.strokeStyle = "rgba(147,197,253,0.85)";
    g.lineWidth = 3;
    g.setLineDash([9, 7]);
    g.lineDashOffset = -now / 70;
    g.beginPath();
    g.ellipse(-150, 235, 105, 150, 0, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = "rgba(147,197,253,0.10)";
    g.fill();
    g.restore();
  }
  return;
  const x = TOWER_X;
  // Tower group hard against the left edge (user 2026-12-17: 高塔和
  // 主角位置向左移动紧靠左边）: the tower sprite, gatehouse and pet
  // rune were all staged in absolute coordinates around the old elf
  // anchor x=164, so the whole group is drawn under one translation
  // derived from TOWER_X — every code-drawn gate coordinate follows
  // without being rewritten. The elf herself is drawn after the
  // restore, anchored on TOWER_X directly, so she never double-shifts.
  g.save();
  g.translate(TOWER_X - 164, 0);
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
    // The battlefield-facing gatehouse on the tower's right
    // flank (sealed front arch, stone frame, code-drawn leaves
    // that swing outward) — never baked into the sprite.
    drawTowerGate(g, s, now);
  }
  // Pet moon-rune circle on the road beside the elf (still inside
  // the tower-group translation), then her own contact shadow on
  // the stones she stands on, anchored on TOWER_X after the restore.
  drawPetRune(g, now);
  g.restore();
  g.save();
  g.translate(x + 8, ELF_FEET_Y + 3);
  g.scale(1, 0.17);
  const elfShadow = g.createRadialGradient(0, 0, 1, 0, 0, 34);
  elfShadow.addColorStop(0, "rgba(3,6,16,0.46)");
  elfShadow.addColorStop(0.62, "rgba(3,6,16,0.25)");
  elfShadow.addColorStop(1, "rgba(3,6,16,0)");
  g.fillStyle = elfShadow;
  g.beginPath();
  g.arc(0, 0, 34, 0, Math.PI * 2);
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
        const ax2: CanvasRenderingContext2D = ax ?? g;
        const bx2: CanvasRenderingContext2D = bx ?? g;
        const W0 = idle.naturalWidth;
        const H0 = idle.naturalHeight;
        // Casting frame, pre-scaled by the swing mix.
        bx2.clearRect(0, 0, W0, H0);
        bx2.globalCompositeOperation = "source-over";
        bx2.globalAlpha = mix;
        bx2.drawImage(cast, 0, 0);
        bx2.globalAlpha = 1;
        // Idle frame erased through mask × mix, laid over the casting
        // frame: inside the mask the two arm poses crossfade, outside
        // it the idle frame is untouched.
        ax2.clearRect(0, 0, W0, H0);
        ax2.globalCompositeOperation = "source-over";
        ax2.globalAlpha = 1;
        ax2.drawImage(idle, 0, 0);
        ax2.globalCompositeOperation = "destination-out";
        ax2.globalAlpha = mix;
        ax2.drawImage(mask ?? getElfBlendCanvas("a", W0, H0), 0, 0);
        ax2.globalCompositeOperation = "destination-over";
        ax2.globalAlpha = 1;
        ax2.drawImage(getElfBlendCanvas("b", W0, H0), 0, 0);
        ax2.globalCompositeOperation = "source-over";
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
// Body width/height ratio per monster type (the retired sprite
// crops' aspects, kept as numbers): shadow width and burn-flame
// spread still derive from it, but no sprite file is fetched any
// more — the B 卡通夸张风 body is code-drawn (cartoon.ts). The old
// code still called spriteImage() for every monster every frame,
// downloading + decoding 14 sprite files nothing drew (2026-12-18
// 卡顿优化）.
const BODY_ASPECT: Record<string, number> = {
  bat: 543 / 560,
  thrower: 500 / 560,
  skeleton: 403 / 560,
  zombie: 305 / 560,
  archer: 392 / 560,
  gargoyle: 383 / 560,
  werewolf: 527 / 560,
  vampire: 449 / 557,
  necromancer: 489 / 560,
  knight: 420 / 513,
  banshee: 411 / 560,
  boss: 558 / 539,
  spider: 560 / 398,
  cultist: 327 / 560,
};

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

// Draws the monster body only and returns the sprite's top offset;
// HP bars / badges are a separate pass (drawMonsterBars) so the
// 月光藤蔓 front vines can cover the body without covering the bars.
// Pre-rendered contact-shadow sprite: the exact radial gradient
// the per-monster shadow used to build every frame (centre
// rgba(3,6,16,0.44) -> 0.62 stop -> transparent), baked once into
// a 256x64 canvas and scaled to each monster's shadow ellipse.
let shadowCanvas: HTMLCanvasElement | null = null;
function shadowSprite(): HTMLCanvasElement | null {
  if (shadowCanvas) return shadowCanvas;
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const cg = canvas.getContext("2d");
  if (!cg) return null;
  // The old fill was an ellipse (ry = 0.17 rx) clipped from a
  // circular radial gradient, so alpha fell off with
  // sqrt(u^2 + 0.17^2 v^2) in ellipse-normalised coords; bake
  // that exact falloff (0.68 = 0.17 * 256/64) into the sprite.
  cg.translate(128, 32);
  cg.scale(1, 0.68);
  const grad = cg.createRadialGradient(0, 0, 2, 0, 0, 128);
  grad.addColorStop(0, "rgba(3,6,16,0.44)");
  grad.addColorStop(0.62, "rgba(3,6,16,0.242)");
  grad.addColorStop(1, "rgba(3,6,16,0)");
  cg.fillStyle = grad;
  cg.fillRect(-128, -48, 256, 96);
  shadowCanvas = canvas;
  return canvas;
}

// measureText width cache (badge labels repeat every frame for
// every monster; the font is part of the key).
const textWidthCache = new Map<string, number>();
function textWidth(g: CanvasRenderingContext2D, text: string): number {
  const key = `${g.font}|${text}`;
  let w = textWidthCache.get(key);
  if (w === undefined) {
    if (textWidthCache.size > 512) textWidthCache.clear();
    w = g.measureText(text).width;
    textWidthCache.set(key, w);
  }
  return w;
}

function drawMonster(g: CanvasRenderingContext2D, m: Monster, now: number): number {
  const frozen = m.freeze > 0 || m.stun > 0;
  // Body box from the type's display height/aspect (SPRITE_H /
  // BODY_ASPECT above): the code-drawn cartoon body stands in the
  // same box the old sprite did, so foot line, HP-bar height and
  // shadow width are unchanged. The bat's bar anchor still follows
  // its flap phase so the bar rides the wingbeat.
  const dispH = m.r * (SPRITE_H[m.type] ?? 3.4);
  const dispW = dispH * (BODY_ASPECT[m.type] ?? 0.75);
  let topOff = m.fly ? -dispH / 2 : m.r + 12 - dispH;
  if (m.type === "bat") {
    topOff = -(Math.sin(now / 85 + m.walkPhase * 2.2) < 0 ? 0.31 : 0.71) * dispH;
  }

  // Contact shadow: a soft dark ellipse pooled at the feet — on
  // the deck for ground units, on the road under flyers — so every
  // monster is visibly grounded. One pre-rendered gradient sprite
  // scaled per monster (2026-12-18 卡顿优化： was a fresh radial
  // gradient + ellipse fill per monster per frame).
  {
    const shY = m.fly ? ROAD_Y + 16 : m.y + m.r + 11;
    const shW = dispW * (m.fly ? 0.3 : 0.38);
    const shA = m.fly ? 0.2 : 0.44;
    const sprite = shadowSprite();
    if (sprite) {
      const alpha = g.globalAlpha;
      g.globalAlpha = alpha * (shA / 0.44);
      g.drawImage(sprite, m.x - shW, shY - shW * 0.17, shW * 2, shW * 0.34);
      g.globalAlpha = alpha;
    }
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
  // 打击感 flinch: visual knock offset + jitter + squash, driven
  // by the engine's hitKick / hitSquashT. The monster's real x
  // never moves — this is draw-time only.
  const squashP = m.hitSquashT > 0 ? Math.sin((1 - m.hitSquashT / 0.16) * Math.PI) : 0;
  const jitter = squashP > 0 ? Math.sin(now / 11 + m.uid * 2.7) * m.hitKick * 0.32 * squashP : 0;
  g.translate(m.x + atkDx + m.hitKick + jitter, m.y + flyBob + bobY + atkDy);
  g.rotate(sway + atkRot + squashP * 0.045);
  g.scale(stretchX * atkScale * (1 + squashP * 0.07), flap * atkScale * (1 - squashP * 0.1));
  // B 卡通夸张风怪物（cartoon.ts）：占位/脚线/血条位置与旧精灵一致，
  // 步伐扇翅由 walkPhase、攻击动作由 attackT 脉冲驱动。
  drawCartoonMonster(g, m.type, m.r, {
    walkPhase: m.walkPhase,
    attackPulse:
      m.attackT > 0 && m.attackDur > 0
        ? Math.sin((1 - m.attackT / m.attackDur) * Math.PI)
        : 0,
    frozen,
    hitFlash: m.hitFlash > 0,
    fly: m.fly,
    now,
  });
  if (m.burnTime > 0) {
    // 燃烧：卡通火团贴身冒（粗描边大色块）
    for (let i = 0; i < 4; i++) {
      const fx = (i - 1.5) * dispW * 0.22 + Math.sin(now / 160 + i * 2.2 + m.uid) * 3;
      const fy = topOff + dispH * (0.52 - (i % 2) * 0.2);
      const fr = 9 + Math.sin(now / 130 + i * 1.7) * 2.6;
      g.save();
      g.lineJoin = "round";
      g.strokeStyle = "#241133";
      g.lineWidth = 3.2;
      g.fillStyle = i % 2 ? "#ff922b" : "#e8590c";
      g.beginPath();
      g.ellipse(fx, fy, fr * 0.72, fr * 1.25, 0, 0, Math.PI * 2);
      g.stroke();
      g.fill();
      g.fillStyle = "#ffd23f";
      g.beginPath();
      g.ellipse(fx, fy + fr * 0.24, fr * 0.4, fr * 0.72, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  }
  g.restore();
  return topOff;
}

// HP / shield bars, name, buff badges and the hard-control countdown
// above the sprite's head — drawn after the 月光藤蔓 front layer.
function drawMonsterBars(g: CanvasRenderingContext2D, m: Monster, topOff: number, _now: number) {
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
  // Three-layer endgame tags: Boss permanent proportional immunity,
  // 小怪 术法护体 (conventional damage immunized; only the weapon
  // core's 术法灭小 kills them), 精英 精英韧性 (late conventional cut;
  // elites never eat instant-kill).
  if (m.tier === "Boss" && !m.dummy)
    badges.push({ text: `免伤${m.bossWardPct}%`, color: "#fca5a5" });
  if (m.coreWardPct >= 20) badges.push({ text: `术法护体${m.coreWardPct}%`, color: "#f0abfc" });
  if (m.eliteWardPct >= 20) badges.push({ text: `精英韧性${m.eliteWardPct}%`, color: "#fda4af" });
  if (m.ctrlImmune) badges.push({ text: "控制免疫", color: "#c4b5fd" });
  else if (m.ctrlResist > 0) badges.push({ text: `抗控${m.ctrlResist}%`, color: "#c4b5fd" });
  if (m.resistShred > 0 && !m.ctrlImmune) badges.push({ text: `削抗-${m.resistShred}%`, color: "#67e8f9" });
  // The ward badge replaces the 平A减伤 tag on warded 小怪 — the ward
  // already covers 平A and two cut tags would just clutter the row.
  if (m.aaResist >= 20 && m.coreWardPct < 20 && m.eliteWardPct < 20) badges.push({ text: `平A减伤${m.aaResist}%`, color: "#fcd34d" });
  if (m.poisonStacks > 0) badges.push({ text: `毒×${m.poisonStacks}`, color: "#bef264" });
  if (m.vulnT > 0 && m.vulnPct > 0) badges.push({ text: `易伤+${Math.round(m.vulnPct * 100)}%`, color: "#fcd34d" });
  if (badges.length) {
    g.font = "bold 9px system-ui, sans-serif";
    g.textAlign = "center";
    const totalW = badges.reduce((sum, b) => sum + textWidth(g, b.text) + 10, -4);
    let cx = m.x - totalW / 2;
    const badgeY = by - (m.maxShield > 0 ? 22 : 15);
    for (const b of badges) {
      const w = textWidth(g, b.text) + 6;
      g.fillStyle = "rgba(5,6,18,0.72)";
      g.beginPath();
      g.roundRect(cx, badgeY - 8, w, 11, 3);
      g.fill();
      g.fillStyle = b.color;
      g.fillText(b.text, cx + w / 2, badgeY + 1);
      cx += w + 4;
    }
  }
  // 元素反应 (2026-12-21 card-pool auto-judgment): monsters carry
  // no aura plate any more — the setup lives in the HUD 连锁池 chip
  // (Battle.tsx) and triggered reactions print as stacked plates.
  // Hard-control countdown above the head: the player can see exactly
  // how long the chain still holds this monster.
  const ctrlLeft = Math.max(m.freeze, m.root, m.stun);
  if (ctrlLeft > 0) {
    g.font = "bold 10px system-ui, sans-serif";
    g.textAlign = "center";
    g.fillStyle = "rgba(5,6,18,0.72)";
    const label = `⛓ 受控 ${ctrlLeft.toFixed(1)}s`;
    const w = textWidth(g, label) + 8;
    const cy = by - (m.maxShield > 0 ? 38 : 31) - (badges.length ? 13 : 0);
    g.beginPath();
    g.roundRect(m.x - w / 2, cy - 9, w, 13, 4);
    g.fill();
    g.fillStyle = "#a5f3fc";
    g.fillText(label, m.x, cy + 2);
  }
}

void ARC_PALETTE;
