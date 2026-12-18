// Gemini original-art VFX (2026-12-14, user directive): the 22 effect
// paintings Gemini produced (~/workspace/games/elf-tower-defense/
// gemini-fx/特效图/*.jpg, 1344x756, black backing) are used DIRECTLY —
// no redrawn stand-ins, no code-drawn shapes. Each painting was keyed
// off its black backing (luminance key + border flood-fill so dark
// enclosed subjects stay solid, truncated edges feathered) and split
// into two soft-masked layers (assets/gemini/<key>-a.webp / -b.webp;
// see meta.json there for source file + split spec per card). This
// module only CALLS those layers: staging, motion, blending
// (screen for glow, normal for dark subjects), ground contact and
// particle stitching so the painting melts into the battlefield.
// The ZIP contained only the 22 effect paintings — no battle
// background, tower terrace or UI slices — so those stay as they were.

import {
DOOM_CHARGE_T,
DOOM_TIP_END_X,
DOOM_TIP_START_OFF,
DOOM_TRAVEL_T,
FX_SCALE,
METEOR_FALLS,
METEOR_FIRST_LAND_T,
METEOR_IMPACT_XS,
GROUND_Y,
ROAD_Y, type BattleState,
type Effect,
type Monster
} from "./engine";
import { FX_URLS } from "./fxSprites";
import { drawTrueMeteorFall } from "./flameFx";
import {
SEQ_BY_SKILL,
drawSeq,
drawSeqSpinDisc,
seqFrameIntroLoop,
seqFramePingPong,
seqFrameProgress,
seqReady,
} from "./seqFx";
import { cachedImage, loadImage, LOAD_PRIORITY } from "./imgQueue";
import { DRAGON_PART_URLS } from "./dragonRig";

// Sequence-frame round (2026-12-14, user-supplied ZIPs): eight cards
// play their own 16-frame artwork (seqFx.ts / seqFrames.ts) as ONE
// visual subject — no painting layers, motes or glow stacked on top.
// Staging sizes/anchors below are locked per card (measured off the
// frames); the old painting code remains only as a loading fallback
// until that card's frames have decoded. Damage/control beats are
// unchanged: every frame clock is mapped onto the engine's existing
// arrival times (chain flight, sword planting, flame front, ...).

import timeA from "./assets/gemini/time-a.webp";
import timeB from "./assets/gemini/time-b.webp";
import rootsA from "./assets/gemini/roots-a.webp";
import rootsB from "./assets/gemini/roots-b.webp";
import eclipseA from "./assets/gemini/eclipse-a.webp";
import eclipseB from "./assets/gemini/eclipse-b.webp";
import portalA from "./assets/gemini/portal-a.webp";
import portalB from "./assets/gemini/portal-b.webp";
import lavaA from "./assets/gemini/lava-a.webp";
import lavaB from "./assets/gemini/lava-b.webp";
import judgmentA from "./assets/gemini/judgment-a.webp";
import judgmentB from "./assets/gemini/judgment-b.webp";
import doomA from "./assets/gemini/doom-a.webp";
import doomB from "./assets/gemini/doom-b.webp";
import vinecageA from "./assets/gemini/vinecage-a.webp";
import vinecageB from "./assets/gemini/vinecage-b.webp";
import demonA from "./assets/gemini/demon-a.webp";
import demonB from "./assets/gemini/demon-b.webp";
import demonHead from "./assets/gemini/demon-head.webp";
import demonGear from "./assets/gemini/demon-gear.webp";
import demonChain from "./assets/gemini/demon-chain.webp";
import mistA from "./assets/gemini/mist-a.webp";
import mistB from "./assets/gemini/mist-b.webp";
import fireballA from "./assets/gemini/fireball-a.webp";
import fireballB from "./assets/gemini/fireball-b.webp";
import chainboltA from "./assets/gemini/chainbolt-a.webp";
import chainboltB from "./assets/gemini/chainbolt-b.webp";
import iceA from "./assets/gemini/ice-a.webp";
import iceB from "./assets/gemini/ice-b.webp";
import vineA from "./assets/gemini/vine-a.webp";
import vineB from "./assets/gemini/vine-b.webp";

interface GemArt {
  a: string;
  b: string;
  /** width / height of the keyed layers (both share one crop box) */
  aspect: number;
  /** blend per layer: screen melts glow into the night; normal keeps
   *  dark subjects (bark, scales, the black moon) solid */
  compA: GlobalCompositeOperation;
  compB: GlobalCompositeOperation;
}

const ART: Record<string, GemArt> = {
  time: { a: timeA, b: timeB, aspect: 1.778, compA: "screen", compB: "screen" },
  roots: { a: rootsA, b: rootsB, aspect: 1.92, compA: "source-over", compB: "source-over" },
  eclipse: { a: eclipseA, b: eclipseB, aspect: 1.778, compA: "source-over", compB: "screen" },
  portal: { a: portalA, b: portalB, aspect: 1.542, compA: "source-over", compB: "source-over" },
  lava: { a: lavaA, b: lavaB, aspect: 2.652, compA: "screen", compB: "source-over" },
  judgment: { a: judgmentA, b: judgmentB, aspect: 1.778, compA: "screen", compB: "screen" },
  doom: { a: doomA, b: doomB, aspect: 1.844, compA: "screen", compB: "screen" },
  vinecage: { a: vinecageA, b: vinecageB, aspect: 1.602, compA: "source-over", compB: "source-over" },
  demon: { a: demonA, b: demonB, aspect: 1.387, compA: "source-over", compB: "source-over" },
  mist: { a: mistA, b: mistB, aspect: 2.646, compA: "screen", compB: "source-over" },
  fireball: { a: fireballA, b: fireballB, aspect: 1.768, compA: "screen", compB: "screen" },
  chainbolt: { a: chainboltA, b: chainboltB, aspect: 1.809, compA: "screen", compB: "screen" },
  ice: { a: iceA, b: iceB, aspect: 0.85, compA: "screen", compB: "screen" },
  vine: { a: vineA, b: vineB, aspect: 0.896, compA: "source-over", compB: "source-over" },
};

// Draw paths share the global load queue's cache (imgQueue.ts): an
// image preloaded through the queue is the same element drawn here,
// and a never-preloaded one starts immediately at draw time.
function img(url: string): HTMLImageElement {
  return cachedImage(url);
}
// Memory guard (2026-12-14, user: 手机端只加载当前出战卡组): the
// paintings are NOT all fetched at module load. Only the deck's
// non-sequence cards (plus normal-card art) preload, starting at
// deck prep (App.tsx); training background-preloads the full set on
// entry. img() still lazy-creates on first draw as a safety net.
const GEMINI_BY_SKILL: Record<number, string> = {
  1: "vinecage", 2: "demon", 4: "mist", // 3 圣光锁链： no painting — ground chains in draw.ts
  6: "chainbolt", // 5 爆裂火球： no painting — true flame tongues in draw.ts; 7 奥术箭雨 / 8 精灵贯穿箭： per-arrow versions in draw.ts
  9: "time", 10: "roots", 11: "eclipse", 12: "portal",
  13: "lava", 14: "judgment", 16: "doom",
};
// 普通卡六张自 2026-12-17 起全部走 normalFx.ts 纯代码单主体绘制
// （用户：单主体真动态不贴图），不再预载 smallfire/ice/vine/poison/
// wind 绘画与 bolt-blue/star-burst 精灵——首放也不用等图。

function artUrls(key: string): string[] {
  const art = ART[key];
  if (!art) return [];
  const urls = [art.a, art.b];
  if (key === "demon") urls.push(demonHead, demonGear, demonChain);
  return urls;
}

function preloadArt(key: string): void {
  for (const url of artUrls(key)) void loadImage(url, LOAD_PRIORITY.deckArt);
}

/** Preload the painting fallback for one skill card. */
export function preloadGeminiSkill(skillId: number): void {
  // 古龙吐息's dragon is the C-model cut-part skeletal rig
  // (dragonRig.ts); warm its six part sprites + the flame painting
  // so the first cast never shows a missing dragon.
  // 奥术箭雨 has no sequence frames and must never play the old
  // painting backdrop (user 2026-12-14/15): its effect is the
  // per-arrow volley in draw.ts, so warm the single-arrow art.
  // 圣光锁链 (user 2026-12-15) is chains extending out of the
  // GROUND to lock the monster — never the painting's X of chains
  // converging from the sky corners — so warm the ground-seal
  // artwork + the chain-link tile draw.ts extends along each path.
  const special =
    skillId === 15
      ? ["dragon-flame"]
      : skillId === 7
        ? ["arcane-arrow", "star-burst"]
        : skillId === 8
          ? ["pierce-arrow", "star-burst"]
          : skillId === 3
              ? ["holychain", "chain-link"]
              : skillId === 14
                ? ["judgment-sword-clean"]
                : null;
  if (special) {
    for (const key of special) {
      const url = FX_URLS[key];
      if (url) void loadImage(url, LOAD_PRIORITY.deckArt);
    }
    if (skillId === 15) {
      for (const url of DRAGON_PART_URLS) void loadImage(url, LOAD_PRIORITY.deckArt);
    }
    return;
  }
  const key = GEMINI_BY_SKILL[skillId];
  if (key) preloadArt(key);
}

/**
 * Preload painting art for a deck + the normal-card art. Sequence
 * cards are skipped: their sequence frames (seqFx.ts) are the effect, and the
 * painting is only an error fallback that lazy-loads if ever drawn.
 */
export function preloadGeminiForSkills(skillIds: number[]): void {
  for (const id of skillIds) {
    // 圣光审判 (14) is a sequence card, but its FALL is the clean
    // sword sprite (the sequence only plays from the planting
    // frame), so that one sprite preloads with the deck too.
    if (!SEQ_BY_SKILL[id] || id === 14) preloadGeminiSkill(id);
  }
}

/**
 * Resolve once every painting the deck actually needs (non-sequence
 * skill cards, the dragon flame painting, normal-card art) has
 * decoded or failed. Battle.tsx gates the fight on this together
 * with ensureSeqLoaded, so no first cast waits on the network.
 */
export async function ensureGeminiLoaded(
  skillIds: number[],
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const urls = new Set<string>();
  for (const id of skillIds) {
    if (id === 14) {
      const url = FX_URLS["judgment-sword-clean"];
      if (url) urls.add(url);
      continue;
    }
    if (SEQ_BY_SKILL[id]) continue;
    if (id === 15 || id === 7 || id === 8 || id === 13 || id === 3) {
      const keys =
        id === 15
          ? ["dragon-flame"]
          : id === 7
            ? ["arcane-arrow", "star-burst"]
            : id === 8
              ? ["pierce-arrow", "star-burst"]
              : ["holychain", "chain-link"];
      for (const key of keys) {
        const url = FX_URLS[key];
        if (url) urls.add(url);
      }
      if (id === 15) for (const url of DRAGON_PART_URLS) urls.add(url);
      continue;
    }
    const key = GEMINI_BY_SKILL[id];
    if (key) for (const url of artUrls(key)) urls.add(url);
  }
  let done = 0;
  onProgress?.(0, urls.size);
  await Promise.all(
    [...urls].map(async (url) => {
      // A failed painting falls back to code-drawn effects; it
      // must never block the fight from starting (loadImage
      // resolves either way).
      await loadImage(url, LOAD_PRIORITY.deckArt);
      done += 1;
      onProgress?.(done, urls.size);
    }),
  );
}

function ready(url: string): boolean {
  const el = img(url);
  return el.complete && el.naturalWidth > 0;
}
export function geminiReady(key: string): boolean {
  const art = ART[key];
  // Either layer landing is enough to take over from the code-drawn
  // fallback (layer() skips whichever is still decoding); requiring
  // both made every first cast in training play the old effect.
  return !!art && (ready(art.a) || ready(art.b));
}

// ---------- small staging helpers ----------

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const easeOut = (v: number) => 1 - Math.pow(1 - clamp01(v), 3);
const easeIn = (v: number) => Math.pow(clamp01(v), 2.2);
function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Elastic entrance impact (user spec 2026-12-14): scale punches
 * 0.7 -> ~1.06 -> 1.0 inside the first 0.15 s (back-ease overshoot),
 * so 放逐之门 / 圣光审判 / 圣光锁链 land with a physical snap
 * instead of fading in like a pasted picture. The matching screen
 * shake already rides the engine (hellgate 6.5 / holychain 3.5 at
 * cast, judgment 10 on the planting frame).
 */
function elasticIn(t: number, dur = 0.15): number {
  if (t >= dur) return 1;
  const p = clamp01(t / dur);
  const c = 2.4;
  const back = 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2);
  return 0.7 + 0.3 * back;
}

/** Breathing outer ring for the rotating arrays （时间停滞/月蚀）:
 *  a dashed rune circle turning slowly against the dial, alpha and
 *  radius pulsing — code motion over the sequence art, additive. */
function breathRing(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  now: number,
  alpha: number,
  squash = 1,
) {
  if (alpha <= 0.01) return;
  r = r * FX_SCALE;
  const pulse = 0.5 + 0.5 * Math.sin(now / 460);
  g.save();
  g.globalCompositeOperation = "lighter";
  g.translate(x, y);
  g.scale(1, squash);
  for (const [rr, width, dash, speed, a] of [
    [r * (1 + 0.02 * pulse), 2.2 * FX_SCALE, [14 * FX_SCALE, 10 * FX_SCALE], now / 2600, 0.5],
    [r * 0.88, 1.4 * FX_SCALE, [4 * FX_SCALE, 9 * FX_SCALE], -now / 1900, 0.35],
  ] as const) {
    g.globalAlpha = clamp01(alpha) * a * (0.45 + 0.55 * pulse);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.setLineDash([...dash]);
    g.lineDashOffset = speed * 40;
    g.beginPath();
    g.arc(0, 0, rr, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();
}

/** Ice shards flung tangentially off a spinning gear disc. */
function iceShards(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  now: number,
  seed: number,
  alpha: number,
) {
  if (alpha <= 0.01) return;
  g.save();
  g.globalCompositeOperation = "lighter";
  g.fillStyle = "#bae6fd";
  for (let i = 0; i < 9; i++) {
    const sd = seed + i * 17.3;
    const p = (now / (620 + hash(sd) * 520) + hash(sd + 1)) % 1;
    const ang = hash(sd + 2) * Math.PI * 2 + p * 2.4;
    const rr = r * (0.55 + 0.75 * p);
    const px = x + Math.cos(ang) * rr;
    const py = y + Math.sin(ang) * rr * 0.82 - p * 16;
    const sz = 1.6 + hash(sd + 3) * 3.2;
    g.globalAlpha = clamp01(alpha) * Math.sin(p * Math.PI) * 0.9;
    g.save();
    g.translate(px, py);
    g.rotate(ang + p * 5);
    g.beginPath();
    g.moveTo(sz * 1.8, 0);
    g.lineTo(0, sz * 0.55);
    g.lineTo(-sz * 1.8, 0);
    g.lineTo(0, -sz * 0.55);
    g.closePath();
    g.fill();
    g.restore();
  }
  g.restore();
}

interface LayerOpts {
  alpha?: number;
  rot?: number;
  flipX?: boolean;
  /** extra scale factors on top of the w/aspect box */
  sx?: number;
  sy?: number;
  /** anchor point inside the layer (fractions) placed at (cx, cy) */
  fx?: number;
  fy?: number;
  comp?: GlobalCompositeOperation;
  /** source sub-rect in fractions [x0, y0, x1, y1] */
  src?: [number, number, number, number];
  /** vertical-slice sine warp amplitude (px) — flowing deformation of
   *  the painting itself, never a sideways scroll */
  warp?: number;
  warpPhase?: number;
  /** staged size verbatim, no FX_SCALE view compensation */
  raw?: boolean;
}

/** Draw one keyed layer of a Gemini painting. w is the full layer
 *  width; height follows the painting's aspect (times sy). */
function layer(
  g: CanvasRenderingContext2D,
  key: string,
  part: "a" | "b",
  cx: number,
  cy: number,
  w: number,
  o: LayerOpts = {},
): boolean {
  const art = ART[key];
  if (!art) return false;
  const el = img(part === "a" ? art.a : art.b);
  if (!el.complete || el.naturalWidth === 0) return false;
  // FX_SCALE (engine.ts): the painting grows about its anchor so
  // it keeps its tuned on-screen size at the widened camera.
  // Callers whose w is a SPAN between two points (lightning,
  // arcfire trail) pass w / FX_SCALE so the span itself is fixed.
  if (!o.raw) w = w * FX_SCALE;
  const h = (w / art.aspect) * (o.sy ?? 1);
  const dw = w * (o.sx ?? 1);
  const fx = o.fx ?? 0.5;
  const fy = o.fy ?? 0.5;
  g.save();
  g.globalAlpha = clamp01(o.alpha ?? 1);
  g.globalCompositeOperation = o.comp ?? (part === "a" ? art.compA : art.compB);
  g.translate(cx, cy);
  if (o.rot) g.rotate(o.rot);
  if (o.flipX) g.scale(-1, 1);
  const dx = -fx * dw;
  const dy = -fy * h;
  if (o.src) {
    const [x0, y0, x1, y1] = o.src;
    g.drawImage(
      el,
      x0 * el.naturalWidth,
      y0 * el.naturalHeight,
      (x1 - x0) * el.naturalWidth,
      (y1 - y0) * el.naturalHeight,
      dx + x0 * dw,
      dy + y0 * h,
      (x1 - x0) * dw,
      (y1 - y0) * h,
    );
  } else if (o.warp) {
    const slices = 26;
    const sw = dw / slices;
    const ssw = el.naturalWidth / slices;
    for (let i = 0; i < slices; i++) {
      const f = i / slices;
      const warpAmp = o.warp * (o.raw ? 1 : FX_SCALE);
      const off =
        Math.sin((o.warpPhase ?? 0) + f * 5.2) * warpAmp * Math.sin(Math.PI * f) +
        Math.sin((o.warpPhase ?? 0) * 1.7 + f * 11) * warpAmp * 0.35 * Math.sin(Math.PI * f);
      g.drawImage(el, i * ssw, 0, ssw + 1, el.naturalHeight, dx + i * sw, dy + off, sw + 1, h);
    }
  } else {
    g.drawImage(el, dx, dy, dw, h);
  }
  g.restore();
  return true;
}

/** A standalone cropped piece (demon head / gear / chain). */
function piece(
  g: CanvasRenderingContext2D,
  url: string,
  cx: number,
  cy: number,
  w: number,
  o: LayerOpts = {},
): boolean {
  const el = img(url);
  if (!el.complete || el.naturalWidth === 0) return false;
  if (!o.raw) w = w * FX_SCALE;
  const h = (w * el.naturalHeight) / el.naturalWidth;
  g.save();
  g.globalAlpha = clamp01(o.alpha ?? 1);
  g.globalCompositeOperation = o.comp ?? "source-over";
  g.translate(cx, cy);
  if (o.rot) g.rotate(o.rot);
  if (o.flipX) g.scale(-1, 1);
  g.drawImage(el, -(o.fx ?? 0.5) * w * (o.sx ?? 1), -(o.fy ?? 0.5) * h * (o.sy ?? 1), w * (o.sx ?? 1), h * (o.sy ?? 1));
  g.restore();
  return true;
}

/** Light spill / contact grounding under a painting. The pool is
 *  squashed to the pavement's own perspective (the deck is ~54 px
 *  deep against effect widths of 200-500 px, so a ground ellipse
 *  reads ~0.18 tall/wide) — the old 0.32 pool was rounder than the
 *  road plane and read as a glowing disc hovering over the stones
 *  (user 2026-12-15: 特效浮在路面）. Air glows pass a rounder squash. */
function groundGlow(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  color: string,
  alpha: number,
  squash = 0.18,
) {
  if (alpha <= 0.01) return;
  rx = rx * FX_SCALE;
  g.save();
  g.translate(x, y);
  g.scale(1, squash);
  const grad = g.createRadialGradient(0, 0, 1, 0, 0, rx);
  grad.addColorStop(0, color);
  // fuller mid-falloff: a straight 1->0 ramp left the pool's outer
  // half too faint to read as light on stone (2026-12-16: 落地后
  // 和地面割裂感很强） — the spill now holds, then melts at the rim
  grad.addColorStop(0.52, color + "73");
  grad.addColorStop(0.82, color + "2e");
  grad.addColorStop(1, color + "00");
  g.globalAlpha = clamp01(alpha);
  g.globalCompositeOperation = "screen";
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, rx, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** Round light spill around a flying body (meteor rock sheath). */
function radialGlow(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  if (alpha <= 0.01) return;
  r = r * FX_SCALE;
  g.save();
  const grad = g.createRadialGradient(x, y, 1, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, color + "00");
  g.globalAlpha = clamp01(alpha);
  g.globalCompositeOperation = "screen";
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function contactShadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, alpha: number) {
  if (alpha <= 0.01) return;
  rx = rx * FX_SCALE;
  g.save();
  g.translate(x, y);
  g.scale(1, 0.17);
  const grad = g.createRadialGradient(0, 0, 1, 0, 0, rx);
  grad.addColorStop(0, `rgba(3,5,14,${clamp01(alpha)})`);
  grad.addColorStop(0.42, `rgba(3,5,14,${clamp01(alpha) * 0.82})`);
  grad.addColorStop(0.74, `rgba(3,5,14,${clamp01(alpha) * 0.42})`);
  grad.addColorStop(1, "rgba(3,5,14,0)");
  g.fillStyle = grad;
  g.beginPath();
  g.arc(0, 0, rx, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/**
 * Ground seat (user 2026-12-15: 很多特效浮在路面，让它们落地）:
 * the shared contact treatment every ground-anchored effect gets,
 * drawn BEFORE its subject so the subject rises out of it:
 * 1. a dark contact core hugging the base line (the occlusion a
 *    real object casts where it meets stone — without it a bright
 *    painting on bright slabs has no weight);
 * 2. the element's light pool, flattened to pavement perspective
 *    and offset a few px toward the viewer, so light spills over
 *    the front stones instead of ringing the subject evenly;
 * 3. a lit front rim where the pool's edge catches the slab bevels;
 * 4. low dust/grit puffs drifting along the base line, stitching
 *    the subject's bottom edge into the road surface.
 * baseY is the subject's own base line; rx its ground footprint.
 * Only ever called once the effect has landed / formed on the road
 * （全卡规则：落地或接触才释放特效）.
 */
function groundSeat(
  g: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  rx: number,
  color: string,
  alpha: number,
  now: number,
  seed: number,
) {
  if (alpha <= 0.01) return;
  const a = clamp01(alpha);
  rx = rx * FX_SCALE;
  // Strengthened 2026-12-16 (user: 落地特效落地后和地面割裂感很强）:
  // every layer below was present but too faint/flat to read on the
  // phone — dust at alpha 0.1 and a 0.52 contact core under a
  // bright painting simply vanished, so the subject still read as
  // pasted over the stones.
  // 2. light pool first (under the contact core; the helpers apply
  // FX_SCALE themselves, hence the division back): a wide faint
  // spill reaching the front stones, then the main pool
  groundGlow(g, x, baseY + 5, (rx * 1.62) / FX_SCALE, color, 0.3 * a);
  groundGlow(g, x, baseY + 3, (rx * 1.3) / FX_SCALE, color, 0.62 * a);
  // ambient occlusion behind the base: the stones right behind the
  // subject sit in its shadow, so the back edge is planted too
  contactShadow(g, x, baseY - 3, (rx * 1.12) / FX_SCALE, 0.34 * a);
  // 1. contact core: darkest right at the base, feathering out
  contactShadow(g, x, baseY + 2, (rx * 1.0) / FX_SCALE, 0.68 * a);
  // 3. rim light along the pool's near edge, and a fainter back
  // rim where the spill catches the slabs behind the subject
  g.save();
  g.globalCompositeOperation = "screen";
  g.strokeStyle = color;
  g.globalAlpha = 0.5 * a;
  g.lineWidth = 2.2 * FX_SCALE;
  g.beginPath();
  g.ellipse(x, baseY + 3, rx * 1.08, rx * 1.08 * 0.17, 0, Math.PI * 0.1, Math.PI * 0.9);
  g.stroke();
  g.globalAlpha = 0.22 * a;
  g.lineWidth = 1.5 * FX_SCALE;
  g.beginPath();
  g.ellipse(x, baseY + 3, rx * 1.08, rx * 1.08 * 0.17, 0, Math.PI * 1.12, Math.PI * 1.88);
  g.stroke();
  g.restore();
  // 4. dust puffs + grit along the base line
  g.save();
  for (let i = 0; i < 11; i++) {
    const sd = seed + i * 9.31;
    const p = (now / (2600 + hash(sd) * 2200) + hash(sd + 1)) % 1;
    const px = x + (hash(sd + 2) - 0.5) * 2 * rx * 0.95 + Math.sin(now / 900 + sd) * 5 * FX_SCALE;
    const py = baseY + 2 - p * 9 * FX_SCALE + hash(sd + 3) * 4;
    const sz = (6 + hash(sd + 4) * 11) * FX_SCALE * (0.7 + p * 0.7);
    g.fillStyle = `rgba(154,166,200,${0.22 * a * Math.sin(p * Math.PI)})`;
    g.beginPath();
    g.ellipse(px, py, sz, sz * 0.36, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = `rgba(214,226,248,${0.5 * a})`;
  for (let i = 0; i < 14; i++) {
    const sd = seed + 40 + i * 6.17;
    const px = x + (hash(sd) - 0.5) * 2 * rx * 0.98;
    const py = baseY + hash(sd + 1) * 7 - 1;
    g.fillRect(px, py, 1.8 * FX_SCALE, 1.2 * FX_SCALE);
  }
  g.restore();
}

/**
 * Base shade: drawn AFTER an upright ground subject (vine, ice,
 * sword, gate, roots…), a soft night-blue gradient over its lowest
 * ~18 px melts the painting's bottom edge into the road's shadow
 * instead of ending in a hard cut line above the stones. Width is
 * the subject's ground footprint; the shade is ellipse-clipped so
 * it never shows as a rectangle.
 */
function baseShade(g: CanvasRenderingContext2D, x: number, baseY: number, w: number, alpha: number) {
  if (alpha <= 0.01) return;
  w = w * FX_SCALE;
  g.save();
  g.beginPath();
  g.ellipse(x, baseY - 4, w / 2, 20 * FX_SCALE, 0, 0, Math.PI * 2);
  g.clip();
  // deeper + taller than the first pass (2026-12-16 ground-fusion
  // rework): the bottom ~30 px now melt into the road shadow
  // instead of ending in a readable cut line
  const grad = g.createLinearGradient(0, baseY - 30 * FX_SCALE, 0, baseY + 3);
  grad.addColorStop(0, "rgba(7,11,26,0)");
  grad.addColorStop(0.55, `rgba(7,11,26,${0.18 * clamp01(alpha)})`);
  grad.addColorStop(0.82, `rgba(6,9,22,${0.34 * clamp01(alpha)})`);
  grad.addColorStop(1, `rgba(5,8,20,${0.58 * clamp01(alpha)})`);
  g.fillStyle = grad;
  g.fillRect(x - w / 2, baseY - 30 * FX_SCALE, w, 30 * FX_SCALE + 4);
  g.restore();
}

/**
 * Ground lip: the AFTER-subject half of the ground seat (user
 * 2026-12-16: 落地后和地面割裂）. groundSeat + baseShade work
 * behind/under the painting; what still gave the paste-up away
 * was the subject's front bottom edge meeting bare stone with
 * nothing in front of it. The lip lays that missing foreground:
 * 1. dust puffs drifting IN FRONT of the base edge, overlapping
 *    the painting's lowest pixels;
 * 2. a lit contact line where the pool light catches the stone
 *    right at the subject's foot;
 * 3. grit settled against the base.
 * w is the subject's ground footprint width (pre-FX_SCALE units,
 * like baseShade). Call after the subject, same baseY as its seat.
 */
function groundLip(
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
  const a = clamp01(alpha);
  const rx = (w / 2) * FX_SCALE;
  g.save();
  // 1. front dust overlapping the bottom edge
  for (let i = 0; i < 9; i++) {
    const sd = seed + 120 + i * 7.93;
    const p = (now / (2100 + hash(sd) * 1800) + hash(sd + 1)) % 1;
    const px = x + (hash(sd + 2) - 0.5) * 2 * rx * 0.94 + Math.sin(now / 800 + sd) * 6 * FX_SCALE;
    const py = baseY + 3 - p * 8 * FX_SCALE + hash(sd + 3) * 3;
    const sz = (7 + hash(sd + 4) * 12) * FX_SCALE * (0.75 + p * 0.65);
    g.fillStyle = `rgba(158,170,204,${0.2 * a * Math.sin(p * Math.PI)})`;
    g.beginPath();
    g.ellipse(px, py, sz, sz * 0.34, 0, 0, Math.PI * 2);
    g.fill();
  }
  // 2. lit contact line at the foot
  g.globalCompositeOperation = "screen";
  g.strokeStyle = color;
  g.globalAlpha = 0.42 * a;
  g.lineWidth = 2 * FX_SCALE;
  g.beginPath();
  g.ellipse(x, baseY + 2, rx * 0.92, rx * 0.92 * 0.15, 0, Math.PI * 0.14, Math.PI * 0.86);
  g.stroke();
  g.globalCompositeOperation = "source-over";
  // 3. grit against the base
  g.fillStyle = `rgba(216,228,250,${0.45 * a})`;
  for (let i = 0; i < 12; i++) {
    const sd = seed + 200 + i * 5.41;
    const px = x + (hash(sd) - 0.5) * 2 * rx * 0.96;
    const py = baseY + 1 + hash(sd + 1) * 5;
    g.fillRect(px, py, 1.7 * FX_SCALE, 1.1 * FX_SCALE);
  }
  g.restore();
}

/** Deterministic rising motes/embers stitching a painting into the
 *  air around it (fusion only — the subject is the painting). */
function motes(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  now: number,
  seed: number,
  count: number,
  alpha: number,
  rise = 70,
) {
  if (alpha <= 0.01) return;
  r = r * FX_SCALE;
  rise = rise * FX_SCALE;
  g.save();
  g.globalCompositeOperation = "screen";
  g.fillStyle = color;
  for (let i = 0; i < count; i++) {
    const sd = seed + i * 13.7;
    const p = (now / (1400 + hash(sd) * 1600) + hash(sd + 1)) % 1;
    const px = x + (hash(sd + 2) - 0.5) * 2 * r + Math.sin(now / 500 + sd) * 6 * FX_SCALE;
    const py = y - p * rise;
    g.globalAlpha = clamp01(alpha) * Math.sin(p * Math.PI) * 0.85;
    g.beginPath();
    g.arc(px, py, (1.1 + hash(sd + 3) * 1.9) * FX_SCALE, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/** Reveal-clip helper: only the part of the painting left of x shows
 *  (a front racing across the field, synced with engine damage). */
function clipLeft(g: CanvasRenderingContext2D, x: number) {
  g.beginPath();
  g.rect(-80, -120, x + 80, 700);
  g.clip();
}

// ---------- zones (under monsters) ----------

export function drawGeminiZone(
  g: CanvasRenderingContext2D,
  kind: string,
  x: number,
  y: number,
  r: number,
  frac: number,
  now: number,
  ageSec: number,
  star = 1,
): boolean {
  void star;
  const env = Math.min(1, ageSec / 0.35 + 0.05) * Math.min(1, frac * 4 + 0.04);
  switch (kind) {
    case "vinecage": {
      // Per-monster cages draw over the bodies in
      // drawGeminiVineFront (user 2026-12-15: 按每个怪物大小逐怪
      // 缩放藤笼）; under the monsters only the moonlight root pool
      // marks the zone, so an empty patch of road still reads as
      // trapped ground without one giant cage over everything.
      if (!seqReady("moonlight-vines") && !geminiReady("vinecage")) return false;
      groundSeat(g, x, y + 28, r * 1.08, "#3d7ea6", env, now, x * 0.31);
      g.save();
      g.strokeStyle = `rgba(125,211,252,${0.35 * env})`;
      g.lineWidth = 1.6 * FX_SCALE;
      g.beginPath();
      g.ellipse(x, y + 28, r * 1.02 * FX_SCALE, r * 0.16 * FX_SCALE, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();
      groundLip(g, x, y + 28, r * 2.0, "#7dd3fc", env, now, x * 0.31);
      motes(g, x, y - 6, r * 0.9, "#bae6fd", now, x * 0.31, 9, 0.5 * env, 90);
      return true;
    }
    case "vine": {
      if (!geminiReady("vine")) return false;
      const grow = smooth(seg(ageSec, 0, 0.6));
      const w = r * 2.35;
      groundSeat(g, x, y + 30, r * 1.0, "#2f7a3d", env, now, x * 0.43);
      const squeeze = 1 - 0.03 * (0.5 + 0.5 * Math.sin(now / 300 + x));
      layer(g, "vine", "b", x, y + 30, w, { alpha: env, fy: 0.99, sx: squeeze, sy: Math.max(0.05, grow) });
      layer(g, "vine", "a", x, y + 30, w, {
        alpha: env,
        fy: 0.99,
        sx: squeeze,
        sy: Math.max(0.05, grow),
        rot: Math.sin(now / 700 + x * 0.1) * 0.02,
      });
      baseShade(g, x, y + 30, r * 1.9, env);
      groundLip(g, x, y + 30, r * 1.9, "#86efac", env, now, x * 0.43);
      motes(g, x, y - 10, r * 0.8, "#86efac", now, x * 0.43, 8, 0.45 * env, 80);
      return true;
    }
    case "mist": {
      if (!geminiReady("mist")) return false;
      const w = r * 4.6;
      const drift = Math.sin(now / 1600 + x * 0.05) * 16 * FX_SCALE;
      groundSeat(g, x, y + 34, r * 1.45, "#5b4a8a", env, now, x * 0.19);
      layer(g, "mist", "b", x - drift, y + 36, w, { alpha: 0.92 * env, fy: 0.97, warp: 3, warpPhase: now / 900 });
      layer(g, "mist", "a", x + drift, y + 36, w, { alpha: 0.85 * env, fy: 0.97, warp: 5, warpPhase: now / 700 + 2 });
      baseShade(g, x, y + 34, r * 2.2, env * 0.7);
      groundLip(g, x, y + 34, r * 2.2, "#c4b5fd", env, now, x * 0.19);
      motes(g, x, y + 6, r * 1.6, "#c4b5fd", now, x * 0.19, 10, 0.4 * env, 60);
      return true;
    }
    // 奥术箭雨 has no case here on purpose: no sequence frames were
    // supplied for it and the old painting backdrop must not play
    // (user 2026-12-14/15) — returning false hands the zone to
    // draw.ts, whose per-arrow volley is the current version.
    case "eclipse": {
      if (seqReady("lunar-eclipse")) {
        // Locked staging: frame width r*3.55 (497 at rank 1, as the
        // painting), bottom on the road at y+34; the black moon sits
        // at frame (0.50, 0.185) and the tendrils reach the road.
        // Frames 0-15 unfold over 2.2 s (zone arms at 0.9 s, mid-
        // unfold), then ping-pong 12-15 for the rest of the zone.
        const w = r * 3.55;
        const frame = seqFrameIntroLoop(ageSec, 2.2);
        const breathe = 1 + 0.018 * Math.sin(now / 520 + x);
        groundSeat(g, x, y + 34, r * 1.3, "#6d3fc0", env, now, x * 0.29);
        drawSeq(g, "lunar-eclipse", frame, x, y + 34, w, {
          alpha: env,
          fy: 0.99,
          sx: breathe,
          sy: breathe,
        });
        // Code motion (user 2026-12-14): the corona disc around the
        // black moon (frame 0.50, 0.257) turns slowly and continuously
        // over the sequence frames, an additive lighter pass makes
        // the violet glow breathe, and a dashed outer ring pulses —
        // the tendrils stay rooted on the road.
        const moonY = y + 34 - (0.99 - 0.257) * ((w * FX_SCALE * 9) / 16) * breathe;
        drawSeqSpinDisc(g, "lunar-eclipse", frame, x, y + 34, w, {
          alpha: env,
          fy: 0.99,
          sx: breathe,
          sy: breathe,
          discFx: 0.5,
          discFy: 0.257,
          discR: 0.135,
          rot: ageSec * 0.45,
          pulse: 1 + 0.03 * Math.sin(now / 460 + x),
        });
        drawSeq(g, "lunar-eclipse", frame, x, y + 34, w, {
          alpha: env * (0.1 + 0.08 * (0.5 + 0.5 * Math.sin(now / 460 + x))),
          fy: 0.99,
          sx: breathe,
          sy: breathe,
          comp: "lighter",
        });
        breathRing(g, x, moonY, w * 0.17, "#c084fc", now, env * 0.8);
        baseShade(g, x, y + 34, r * 2.1, env * 0.85);
        groundLip(g, x, y + 34, r * 2.1, "#c084fc", env, now, x * 0.29);
        return true;
      }
      if (!geminiReady("eclipse")) return false;
      const grow = smooth(seg(ageSec, 0, 0.95));
      const w = r * 3.55;
      groundSeat(g, x, y + 34, r * 1.3, "#6d3fc0", env, now, x * 0.29);
      const drop = (1 - grow) * -46;
      layer(g, "eclipse", "b", x + Math.sin(now / 1300 + x) * 8 * FX_SCALE, y + 34 + drop * 0.4, w, {
        alpha: 0.95 * env,
        fy: 0.99,
        warp: 4,
        warpPhase: now / 1000,
      });
      // the black moon itself: solid, corona pulsing
      const pulse = 1 + 0.03 * Math.sin(now / 420 + x);
      layer(g, "eclipse", "a", x, y + 34 + drop, w, { alpha: env, fy: 0.99, sx: pulse, sy: pulse });
      baseShade(g, x, y + 34, r * 2.1, env * 0.85);
      groundLip(g, x, y + 34, r * 2.1, "#c084fc", env, now, x * 0.29);
      motes(g, x, y - 30, r * 1.4, "#c084fc", now, x * 0.29, 12, 0.55 * env, 110);
      return true;
    }
    case "burn": {
      if (seqReady("meteor-fall")) {
        // The meteor effect itself plays frames 0-15 over its first
        // 1.96 s after impact (see drawGeminiEffect); the residual
        // pool takes over only as that ends, ping-ponging the late
        // bubbling frames — never two lava subjects at once.
        if (ageSec < 1.96) return true;
        const fadeIn = seg(ageSec, 1.96, 2.35);
        groundSeat(g, x, y + 28, r * 1.2, "#b45309", env * fadeIn, now, x * 0.71);
        drawSeq(g, "meteor-fall", seqFramePingPong(ageSec, 7, 10, 15), x, y + 30, r * 3.3, {
          alpha: env * fadeIn,
          fy: 0.62,
          sy: 0.5,
        });
        groundLip(g, x, y + 30, r * 2.3, "#fb923c", env * fadeIn, now, x * 0.71);
        return true;
      }
      if (!geminiReady("lava")) return false;
      const w = r * 2.7;
      const flick = 0.8 + 0.2 * Math.sin(now / 130 + x * 1.7) * Math.sin(now / 47 + x);
      groundSeat(g, x, y + 26, r * 1.1, "#b45309", env * flick, now, x * 0.71);
      layer(g, "lava", "b", x, y + 26, w, { alpha: 0.95 * env, fy: 0.92, sy: 0.58 });
      layer(g, "lava", "a", x, y + 26, w, { alpha: env * flick, fy: 0.92, sy: 0.58 });
      groundLip(g, x, y + 26, r * 2.1, "#fb923c", env, now, x * 0.71);
      motes(g, x, y + 12, r * 1.1, "#fb923c", now, x * 0.71, 10, 0.6 * env, 75);
      return true;
    }
    default:
      return false;
  }
}

/** 月光藤蔓： one vine cage PER MONSTER, scaled to that monster's
 *  body (user 2026-12-15: 按每个怪物大小逐怪缩放藤笼覆盖，大小怪
 *  不同，缝隙透怪） — a spider gets a low wide cage, the boss a
 *  huge one, and the monster stays visible through the gaps
 *  between strands. The cage dome in the frame spans x 0.19-0.81,
 *  top fy ~0.10 to base fy 0.97; the frame is squeezed/stretched
 *  (sx) so the dome fits the body box (sprite height factor and
 *  aspect measured off the monster art, mirroring draw.ts) with a
 *  small margin. Growth rides each monster's own vineBindT clock
 *  (engine), so a monster walking into the zone grows its own cage
 *  and one leaving sinks it back. Drawn over the bodies, under the
 *  HP bars (draw.ts pass order). */
const VINE_BODY: Record<string, { h: number; aspect: number }> = {
  bat: { h: 3.0, aspect: 0.97 },
  spider: { h: 2.6, aspect: 1.41 },
  thrower: { h: 2.95, aspect: 0.89 },
  skeleton: { h: 3.5, aspect: 0.72 },
  zombie: { h: 3.5, aspect: 0.54 },
  archer: { h: 3.5, aspect: 0.7 },
  cultist: { h: 3.5, aspect: 0.58 },
  gargoyle: { h: 3.4, aspect: 0.68 },
  werewolf: { h: 3.2, aspect: 0.94 },
  vampire: { h: 3.5, aspect: 0.81 },
  necromancer: { h: 3.5, aspect: 0.87 },
  knight: { h: 3.5, aspect: 0.82 },
  banshee: { h: 3.5, aspect: 0.73 },
  boss: { h: 3.3, aspect: 1.04 },
};

export function drawGeminiVineFront(g: CanvasRenderingContext2D, s: BattleState, now: number): boolean {
  const useSeq = seqReady("moonlight-vines");
  if (!useSeq && !geminiReady("vinecage")) return false;
  const zones = s.zones.filter((z) => z.kind === "vinecage");
  for (const m of s.monsters) {
    if (m.dead || m.banishedT > 0 || m.vineBindT <= 0.02) continue;
    // the zone this monster stands in (same cage-column test as the
    // engine); a monster that just left keeps a sinking cage
    const zone = zones.find(
      (z) => Math.abs(m.x - z.x) <= z.r + m.r * 0.4 && m.y <= z.y + m.r && m.y >= z.y + 30 - z.r * 3.32,
    );
    const age = zone ? zone.dur - zone.t : 2.2;
    const env = zone
      ? Math.min(1, age / 0.35 + 0.05) * Math.min(1, (zone.t / zone.dur) * 4 + 0.04)
      : Math.min(1, m.vineBindT / 0.35);
    const grow = smooth(seg(m.vineBindT, 0, 0.7));
    if (grow <= 0.01) continue;
    const body = VINE_BODY[m.type] ?? { h: 3.4, aspect: 0.75 };
    const bodyH = m.r * body.h;
    const bodyW = bodyH * body.aspect;
    const domeW = bodyW * 1.32 + 10;
    const domeH = bodyH * 1.1 + 6;
    const baseY = m.fly ? m.y + bodyH / 2 + 4 : m.y + m.r + 15;
    const squeeze = 1 - 0.025 * (0.5 + 0.5 * Math.sin(now / 280 + m.uid * 1.3));
    // cage feet planted: contact core under the dome's base ring
    // (ground monsters only — a flyer's cage hangs with its body)
    if (!m.fly) groundSeat(g, m.x, baseY, domeW * 0.44, "#3d7ea6", env * grow, now, m.uid * 3.1);
    if (useSeq) {
      // frame width from the dome height (dome = 0.87 of frame
      // height), sx squeezes the dome to the body width
      const w = domeH / (0.87 * (9 / 16));
      const sx = (domeW / (0.62 * w)) * squeeze;
      const dw = w * sx;
      const dh = (w * 9) / 16;
      g.save();
      g.beginPath();
      g.rect(m.x - (dw * FX_SCALE) / 2 - 6, baseY - dh * FX_SCALE * Math.max(0.04, grow), dw * FX_SCALE + 12, dh * FX_SCALE * grow + 4);
      g.clip();
      drawSeq(g, "moonlight-vines", seqFrameIntroLoop(age + (m.uid % 5) * 0.11, 2.2), m.x, baseY, w, {
        alpha: 0.9 * env,
        fy: 0.97,
        sx,
        flipX: m.uid % 2 === 0,
      });
      g.restore();
    } else {
      // painting fallback, same per-monster fit
      const w = domeW / 0.86;
      const sy = (domeH * 1.05) / (w / 1.602);
      g.save();
      g.beginPath();
      g.rect(m.x - (w * FX_SCALE) / 2 - 6, baseY - domeH * FX_SCALE * Math.max(0.04, grow), w * FX_SCALE + 12, domeH * FX_SCALE * grow + 4);
      g.clip();
      layer(g, "vinecage", "a", m.x, baseY, w, { alpha: 0.85 * env, fy: 0.99, sx: squeeze, sy });
      layer(g, "vinecage", "b", m.x, baseY, w, { alpha: 0.6 * env, fy: 0.99, sx: squeeze, sy });
      g.restore();
    }
    if (!m.fly) baseShade(g, m.x, baseY, domeW * 0.92, env * grow * 0.8);
  }
  return true;
}

/** 世界树根须： the roots painting bound around each monster. */
export function drawGeminiRoots(g: CanvasRenderingContext2D, m: Monster, now: number): boolean {
  if (seqReady("world-tree-roots")) {
    // Locked staging: frame width m.r*7.5 (subject band wraps
    // the body), sy 1.2, anchored by its base
    // (fy 0.97) at the monster's feet, revealed bottom-up over the
    // 0.45 s rootBindT grow (binding starts when it completes).
    // Frames ping-pong 0-15 at 8 fps, phase-shifted per monster so
    // a full field does not pulse in lockstep; flyers stretch
    // vertically so the roots still reach their lane.
    const grow = smooth(seg(m.rootBindT, 0, 0.45));
    if (grow <= 0.01) return true;
    const bottomY = m.fly ? ROAD_Y + 20 : m.y + m.r + 16;
    const w = m.r * 7.5;
    const h = (w * 9) / 16;
    const sy = m.fly ? Math.max(1.2, (bottomY - (m.y - m.r * 1.4)) / h) : 1.2;
    groundSeat(g, m.x, bottomY, m.r * 2.1, "#2f7a3d", grow, now, m.uid * 7.3);
    g.save();
    g.beginPath();
    g.rect(m.x - (w * FX_SCALE) / 2 - 8, bottomY - h * FX_SCALE * sy * grow, w * FX_SCALE + 16, h * FX_SCALE * sy * grow + 4);
    g.clip();
    drawSeq(g, "world-tree-roots", seqFramePingPong(now / 1000 + m.uid * 0.37, 8), m.x, bottomY, w, {
      alpha: 0.9 * grow,
      fy: 0.97,
      sy,
      flipX: m.uid % 2 === 0,
    });
    g.restore();
    baseShade(g, m.x, bottomY, m.r * 3.8, grow * 0.9);
    return true;
  }
  if (!geminiReady("roots")) return false;
  const grow = smooth(seg(m.rootBindT, 0, 0.45));
  if (grow <= 0.01) return true;
  const bottomY = m.fly ? ROAD_Y + 20 : m.y + m.r + 16;
  const w = m.r * 4.9;
  const h = w / 1.92;
  const sy = m.fly ? Math.max(1, (bottomY - (m.y - m.r * 1.4)) / h) : 1.25;
  const squeeze = (m.uid % 2 === 0 ? 1 : -1) * (1 - 0.035 * (0.5 + 0.5 * Math.sin(now / 280 + m.uid * 1.3)));
  groundSeat(g, m.x, bottomY, m.r * 1.9, "#2f7a3d", grow, now, m.uid * 7.3);
  g.save();
  g.beginPath();
  g.rect(m.x - (w * FX_SCALE) / 2 - 8, bottomY - h * FX_SCALE * sy * grow, w * FX_SCALE + 16, h * FX_SCALE * sy * grow + 4);
  g.clip();
  layer(g, "roots", "b", m.x, bottomY, w, { alpha: 0.97 * grow, fy: 0.985, sx: squeeze, sy });
  layer(g, "roots", "a", m.x, bottomY, w, {
    alpha: 0.97 * grow,
    fy: 0.985,
    sx: squeeze,
    sy,
    rot: Math.sin(now / 650 + m.uid) * 0.018,
  });
  g.restore();
  motes(g, m.x, bottomY - 14, m.r * 1.5, "#86efac", now, m.uid * 7.3, 7, 0.5 * grow, 80);
  return true;
}

/** 恶魔齿轮 — rolled back to the pre-sequence version at the
 *  user's request (2026-12-15: 继续回退，回退到之前）: the demon
 *  head, gear discs and chain tiles cut from the one Gemini
 *  painting, staged off live engine state. Gear count is the
 *  engine's rank ladder (1/1/2/2/3) by construction — one disc
 *  per DemonGear, spat from the persistent head's mouth, resting
 *  on the ice strip of layer B, then reeled back on its chain;
 *  the head stays hanging through CD and spits the next round.
 *  The 16-frame sequence (and its per-rank masking) no longer
 *  plays or loads for this card. */
export function drawGeminiDemon(g: CanvasRenderingContext2D, s: BattleState, now: number): boolean {
  if (!ready(demonHead) || !ready(demonGear)) return false;
  if (!s.gears.length && !s.demons.length) return true;
  // ice strip under each demon (bottom band of the painting)
  for (const demon of s.demons) {
    const age = s.elapsed - demon.born;
    // 全卡规则 (2026-12-15): the ice strip is a LANDING effect —
    // it forms only once the first gear has actually slammed down
    // (drop is 0.55 s), not while the head is still appearing and
    // the gear is in the air. After that first landing it stays
    // with the persistent head through CD, as before.
    const landed = smooth(seg(age, 0.55, 0.8));
    groundSeat(g, demon.x, demon.groundY + 28, 148, "#3d7ea6", landed, now, demon.x * 0.37);
    layer(g, "demon", "b", demon.x, demon.groundY + 28, 382, {
      alpha: 0.8 * landed,
      fy: 0.99,
      src: [0, 0.8, 1, 1],
    });
    groundLip(g, demon.x, demon.groundY + 28, 296, "#7dd3fc", landed, now, demon.x * 0.37);
  }
  // chains + gears
  for (const gear of s.gears) {
    const mx = gear.groupX;
    const my = gear.mouthY;
    const dist = Math.hypot(gear.x - mx, gear.y - my);
    if (dist > 26 && ready(demonChain)) {
      const ang = Math.atan2(gear.y - my, gear.x - mx);
      piece(g, demonChain, (mx + gear.x) / 2, (my + gear.y) / 2, 44, {
        alpha: 0.95,
        rot: ang + Math.PI / 2,
        // piece() grows the link width by FX_SCALE; sy divides it
        // back out so the chain still spans mouth -> gear exactly
        sy: dist / (52 * FX_SCALE),
      });
    }
    // ground glow only while the gear rests on the road — never
    // under a gear still falling or being reeled back up
    if (gear.phase === "stay") {
      groundSeat(g, gear.x, gear.groundY + 22, gear.contactR * 0.8, "#3d7ea6", 0.9, now, gear.restX * 0.37);
    }
    // gear disc enlarged (user 2026-12-17: 齿轮有点小…齿轮加大）
    // 92 -> 128; contact/freeze radius in the engine is unchanged
    // spin 已由引擎逐帧累加，直接用，不再叠 elapsed 时间项
    piece(g, demonGear, gear.x, gear.y, 128, { alpha: 1, rot: gear.spin });
    if (gear.phase === "stay") {
      groundLip(g, gear.x, gear.groundY + 22, gear.contactR * 1.7, "#7dd3fc", 0.9, now, gear.restX * 0.37);
      motes(g, gear.x, gear.y + 16, gear.contactR * 0.8, "#bae6fd", now, gear.restX * 0.37, 7, 0.55, 55);
    }
  }
  // heads (persistent; idle in CD just hovers, mouth shut)
  for (const demon of s.demons) {
    const age = s.elapsed - demon.born;
    const appear = smooth(seg(age, 0, 0.5));
    const spitting = s.gears.some((gr) => gr.group === demon.uid && gr.phase === "drop");
    const idle = !s.gears.some((gr) => gr.group === demon.uid);
    const bob = Math.sin(now / 700 + demon.uid) * 3;
    const swell = spitting ? 1 + 0.06 * Math.abs(Math.sin(now / 110)) : 1;
    groundGlow(g, demon.x, demon.mouthY - 51 + bob, 118, "#5b4a8a", 0.4 * appear, 0.55);
    piece(g, demonHead, demon.x, demon.mouthY - 49 + bob, 205 * swell * (0.7 + 0.3 * appear), {
      alpha: appear * (idle ? 0.94 : 1),
      rot: Math.sin(now / 900 + demon.uid) * 0.03,
    });
    motes(g, demon.x, demon.mouthY - 22, 80, "#c4b5fd", now, demon.uid * 11.1, 7, 0.45 * appear, 70);
  }
  return true;
}

// ---------- one-shot effects ----------

export function drawGeminiEffect(
  g: CanvasRenderingContext2D,
  s: BattleState,
  e: Effect,
  k: number,
  now: number,
): boolean {
  const t = k * e.dur;
  const rank = e.mag ?? e.x2 ?? 1;
  const rankSc = 1 + 0.11 * (Math.max(1, rank) - 1);
  const fadeOut = 1 - seg(k, 0.82, 1);
  switch (e.kind) {
    case "timecircle": {
      if (seqReady("time-stasis")) {
        // Locked staging: frame width 520*rankSc centred at (e.x,
        // e.y) — the clock subject fills the frame, so its rim
        // reaches the road. Slam scale settles by TIMESTOP_FORM_T
        // (0.67 s), the frame the field actually freezes; frames
        // 0-15 play across the 2.1 s effect, no added rotation
        // (the art's gears already turn).
        const slam = 1.28 - 0.28 * easeOut(seg(t, 0, 0.67));
        const alpha = Math.min(1, t / 0.18) * (1 - seg(t, 1.68, 2.1));
        const frame = seqFrameProgress(k);
        const w = 520 * rankSc;
        groundSeat(g, e.x, ROAD_Y + 32, 235 * rankSc, "#b45309", alpha, now, 41.7);
        drawSeq(g, "time-stasis", frame, e.x, e.y, w, {
          alpha,
          sx: slam,
          sy: slam,
        });
        // Code motion (user 2026-12-14): the clock dial itself turns
        // slowly and continuously (disc copy rotated about the dial
        // centre) while the outer array breathes — additive lighter
        // glow pass + dashed rings turning against the dial.
        drawSeqSpinDisc(g, "time-stasis", frame, e.x, e.y, w, {
          alpha,
          sx: slam,
          sy: slam,
          discFx: 0.5,
          discFy: 0.5,
          discR: 0.245,
          rot: t * 0.32,
          pulse: 1 + 0.015 * Math.sin(now / 500),
        });
        drawSeq(g, "time-stasis", frame, e.x, e.y, w, {
          alpha: alpha * (0.12 + 0.09 * (0.5 + 0.5 * Math.sin(now / 460))),
          sx: slam,
          sy: slam,
          comp: "lighter",
        });
        breathRing(g, e.x, e.y, w * 0.31 * slam, "#fcd34d", now, alpha);
        groundLip(g, e.x, ROAD_Y + 32, 430 * rankSc, "#fcd34d", alpha, now, 41.7);
        return true;
      }
      if (!geminiReady("time")) return false;
      const slam = 1.28 - 0.28 * easeOut(seg(t, 0, 0.67));
      const w = 452 * rankSc * slam;
      const alpha = Math.min(1, t / 0.18) * (1 - seg(t, 1.68, 2.1));
      groundSeat(g, e.x, ROAD_Y + 32, 235 * rankSc, "#b45309", alpha, now, 41.7);
      layer(g, "time", "b", e.x, e.y, w, { alpha: alpha * 0.96, rot: -now / 5200 });
      layer(g, "time", "a", e.x, e.y, w, { alpha, rot: now / 3400 });
      groundLip(g, e.x, ROAD_Y + 32, 430 * rankSc, "#fcd34d", alpha, now, 41.7);
      motes(g, e.x, e.y + 90 * FX_SCALE, 210, "#fcd34d", now, 41.7, 14, 0.55 * alpha, 130);
      return true;
    }
    case "judgment": {
      // 全卡规则 (user 2026-12-15): 所有卡牌落地或接触怪物才释放
      // 特效 — 圣光审判下落时只有巨剑本身。The old fall played
      // sequence frame 0, which is just a glowing sword TIP with a
      // halo baked in: an effect blob falling, no sword. Now the
      // whole clean sword (cut from frame 02, blast/wisps/halo
      // masked off, judgment-sword-clean) drops out of the sky at
      // the exact size/position frame 02 plants it — tip reaches
      // the plant point at t=0.71, the same frame the engine fires
      // the full-screen damage — and only then do frames 1-15
      // (planted sword + ground blast) play. No glow, no trail, no
      // ground light exists before the tip touches.
      const w = 680 * rankSc;
      const bottom = ROAD_Y + 36;
      const alpha = 1 - seg(t, 1.45, 1.85);
      if (t < 0.71) {
        const swordUrl = FX_URLS["judgment-sword-clean"];
        if (!swordUrl || !ready(swordUrl)) return false;
        // frame-02 geometry at staging scale: sword 149x324, tip
        // plants at bottom-50; it falls 345 px under gravity ease
        const drop = easeIn(seg(t, 0, 0.71));
        const tipY = bottom - 50 * rankSc - (1 - drop) * 345;
        piece(g, swordUrl, e.x, tipY, 149 * rankSc, { alpha: 1, fx: 0.5, fy: 0.98 });
        return true;
      }
      if (seqReady("holy-judgment")) {
        const frame = 1 + Math.min(14, Math.floor(((t - 0.71) / 1.14) * 15));
        // elastic impact on the planting frame: 0.7 -> 1.06 -> 1.0
        // in 0.15 s (engine shake 10 lands on the same frame)
        const impact = elasticIn(t - 0.71);
        groundSeat(g, e.x, bottom, 245 * rankSc, "#b45309", alpha, now, 97.3);
        drawSeq(g, "holy-judgment", frame, e.x, bottom, w, {
          alpha,
          fy: 0.99,
          sx: impact,
          sy: impact,
        });
        drawSeq(g, "holy-judgment", frame, e.x, bottom, w, {
          alpha: alpha * 0.35 * (1 - seg(t - 0.71, 0, 0.3)),
          fy: 0.99,
          sx: impact,
          sy: impact,
          comp: "lighter",
        });
        baseShade(g, e.x, bottom, 320 * rankSc, alpha * 0.75);
        groundLip(g, e.x, bottom, 380 * rankSc, "#fde68a", alpha, now, 97.3);
        return true;
      }
      if (!geminiReady("judgment")) return false;
      const planted = seg(t, 0.71, 0.8);
      groundSeat(g, e.x, bottom, 245 * rankSc * planted, "#b45309", alpha * planted, now, 97.3);
      if (planted > 0) {
        const expand = 0.72 + 0.38 * easeOut(seg(t, 0.71, 1.25));
        layer(g, "judgment", "b", e.x, bottom, 580 * rankSc, {
          alpha: alpha * planted,
          fy: 0.985,
          sx: expand,
          warp: 3.5,
          warpPhase: now / 420,
        });
      }
      layer(g, "judgment", "a", e.x, bottom, 580 * rankSc, {
        alpha,
        fy: 0.985,
      });
      if (planted > 0) groundLip(g, e.x, bottom, 380 * rankSc, "#fde68a", alpha * planted, now, 97.3);
      if (planted > 0) motes(g, e.x, bottom - 16, 260, "#fde68a", now, 97.3, 16, 0.7 * alpha, 120);
      return true;
    }
    case "meteor": {
      const bottom = ROAD_Y + 30;
      // Fall + landing, staggered per rock (user 2026-12-15:
      // 坠落的过程中不是贴图吗？改掉让它流动起来 + 它是全图范围
      // 伤害，不能只有一个陨星 + 所有陨星不要同一速度同一高度
      // 的坠落，要有落差和时间差，但是时间差不要太大): FIVE
      // meteors rain over the whole road, each one true flowing
      // flame (flameFx drawTrueMeteorFall — boiling molten head,
      // bow-shock cap, long tongue tail stretching/necking/
      // tearing, fragments and embers streaming back). No
      // painting translates, no ghost copies. Every rock reads
      // its own METEOR_FALLS entry — its own entry delay, start
      // height (topY, -72..64), entry run (back), gravity curve
      // (ease) and head size — so at any instant the five hang
      // at clearly different heights moving at different speeds,
      // and they land one by one 0.06 s apart (0.82–1.06 s,
      // scrambled order, tight spread) at METEOR_IMPACT_XS, each
      // landing frame being that point's damage + lava-pool
      // frame in the engine. 全卡规则： nothing gathers on the
      // ground under a rock before ITS landing — no pre-glow, no
      // contact shadow; each point's ground answers only on its
      // own impact frame, while the rocks still falling stay in
      // the sky above the pools already formed.
      const anyLanded = t >= METEOR_FIRST_LAND_T;
      // Landing art not decoded yet: hand the whole effect to
      // the draw.ts fallback (same stagger, talisman landing).
      if (anyLanded && !geminiReady("lava") && !seqReady("meteor-fall")) return false;
      if (anyLanded) {
        // Landing (user 2026-12-15: 落地后特效不用改): the same
        // landed lava-field as before at every impact point,
        // each started on its own landing frame (bt is per-rock
        // age) at reduced width so the five fields merge into
        // one lava-covered road instead of one pool.
        METEOR_IMPACT_XS.forEach((ix, i) => {
          const fall = METEOR_FALLS[i];
          if (!fall || t < fall.landT) return;
          const bt = t - fall.landT;
          if (seqReady("meteor-fall")) {
            // Sequence art is the landed lava field only, so it
            // starts exactly at this rock's impact frame —
            // frames 0-15 over 1.96 s, pool subject (fy 0.62) on
            // the road, sy 0.5 so each pool lies in road
            // perspective.
            const alpha = 1 - seg(bt, 1.5, 1.96);
            groundSeat(g, ix, bottom - 2, 102 * rankSc, "#b45309", alpha, now, ix * 0.67);
            drawSeq(g, "meteor-fall", Math.min(15, Math.floor((bt / 1.96) * 16)), ix, bottom, 248 * rankSc, {
              alpha,
              fy: 0.62,
              sy: 0.5,
            });
            groundLip(g, ix, bottom, 200 * rankSc, "#fb923c", alpha, now, ix * 0.67);
            return;
          }
          const expand = 0.66 + 0.44 * easeOut(seg(bt, 0, 0.55));
          const alpha = 1 - seg(bt, 1.5, 1.96);
          const flick = 0.82 + 0.18 * Math.sin(now / 120) * Math.sin(now / 43);
          groundSeat(g, ix, bottom - 2, 118 * expand, "#b45309", alpha * flick, now, ix * 0.67);
          layer(g, "lava", "b", ix, bottom, 330 * rankSc, { alpha, fy: 0.92, sx: expand, sy: 0.72 });
          layer(g, "lava", "a", ix, bottom, 330 * rankSc, {
            alpha: alpha * flick,
            fy: 0.92,
            sx: expand,
            sy: 0.72,
            warp: 2.5,
            warpPhase: now / 500 + ix * 0.01,
          });
          groundLip(g, ix, bottom, 220 * expand, "#fb923c", alpha, now, ix * 0.67);
          motes(g, ix, bottom - 18, 145 * expand, "#fb923c", now, ix * 0.67, 12, 0.75 * alpha, 130);
        });
      }
      // Rocks still falling draw over the pools already formed.
      METEOR_IMPACT_XS.forEach((ix, i) => {
        const fall = METEOR_FALLS[i];
        if (!fall || t < fall.delay || t >= fall.landT) return;
        const u = seg(t, fall.delay, fall.landT);
        const p = Math.pow(u, fall.ease);
        const rx = ix - fall.back * (1 - p);
        const ry = fall.topY + (bottom - 42 - fall.topY) * p;
        const ang = Math.atan2(bottom - 42 - fall.topY, fall.back);
        const r = 41 * rankSc * (0.86 + 0.3 * p) * fall.size;
        const local = t - fall.delay;
        radialGlow(g, rx, ry, r * 2.1, "#ea580c", (0.16 + 0.16 * p) * Math.min(1, local / 0.12));
        drawTrueMeteorFall(g, rx, ry, r, {
          time: now / 1000,
          seed: ix * 0.83 + i * 137.5,
          alpha: Math.min(1, local / 0.1 + 0.2),
          angle: ang,
          speed: u,
          density: 0.55,
        });
      });
      return true;
    }
    case "fireball":
      // 爆裂火球 (user 2026-12-15: 释放时是个贴图飞来飞去 /
      // 火焰流动感): the painting layer translating across the
      // screen WAS the sticker the user saw. Flight and landing
      // are true flame tongues in draw.ts now (flameFx
      // drawTrueFlameBall / drawTrueFlameBlast) — never play
      // the fireball painting for this card again.
      return false;
    case "explosion": {
      if (!geminiReady("fireball")) return false;
      const expand = 0.7 + 0.5 * easeOut(k);
      groundSeat(g, e.x, e.y + 24, 128 * expand, "#b45309", fadeOut, now, e.x * 0.53);
      layer(g, "fireball", "b", e.x, e.y + 26, 320 * rankSc, {
        alpha: fadeOut,
        fx: 0.545,
        fy: 0.94,
        sx: expand,
      });
      groundLip(g, e.x, e.y + 26, 230 * expand, "#fb923c", fadeOut, now, e.x * 0.53);
      return true;
    }
    case "dragonfire":
      // 古龙吐息's resident dragon lives in draw.ts
      // (drawAncientDragon: flame first, solid segmented dragon
      // over the root) — no sequence frames for this card.
      return false;
    case "doomarrow": {
      // 终焉之箭 vs 精灵贯穿箭 (user 2026-12-15: 两者造型颜色大小
      // 明显不同）: pierce is THREE SLIM cyan arrows out of a small
      // array; doom is ONE GIANT deep-indigo arrow (twin rings in
      // its own art) out of a huge array under a fullscreen dim
      // (draw.ts ambience).
      // Reworked 2026-12-17 (user: 开始释放时屏幕白光优化掉/减弱，
      // 射出动作要有移动过程 — 法阵后拉、射出位移、拖尾、命中）:
      // the charge is a visible DRAW-BACK — array and arrow pull
      // left together, easing in deeper as tension builds — then the
      // launch kicks the array back with an indigo shock ring, the
      // arrow stretches out of the array and truly displaces down
      // the road (tip travel stays linear so doomDelayForX damage
      // still lands on the frame the head reaches each monster),
      // trailing ghosts sampled at its true past positions plus
      // speed streaks; per-monster doomburst is the hit beat. The
      // cast-start white wash is gone: no white array core, no
      // additive ghost stacking, dimmer indigo glow (ambience in
      // draw.ts cut to match), arrow fades in instead of popping.
      // Shrunk the same day (user: 还是没有飞行的动作，是因为箭的
      // 建模太大导致和怪物之间的距离太短了吗 — exactly that): the
      // frame was staged 760 wide = 1118 world units after FX_SCALE
      // (76% of the view width, 86% of its height), so the body
      // already spanned the road at launch and the flight read as
      // swelling in place. The subject is now staged at 350
      // (~515 world units, 35% of the view width — still far
      // bulkier than a pierce arrow) and DOOM_TRAVEL_T lengthened
      // in engine.ts, so the tip crosses 1200+ units, more than
      // twice the arrow's own length, with the tail visibly
      // clearing the array and each dummy in turn. Ghosts cut
      // 4 -> 2 and streaks rescaled to the smaller shaft so the
      // trail no longer smears into a second full-size arrow.
      const t = k * e.dur;
      const charging = t < DOOM_CHARGE_T;
      const cp = Math.min(1, t / DOOM_CHARGE_T);
      const p = charging ? 0 : Math.min(1, (t - DOOM_CHARGE_T) / DOOM_TRAVEL_T);
      // 后拉: 84 world units of draw-back, ease-in so the last
      // stretch of the pull reads as stored tension
      const pull = charging ? 84 * cp * cp : 84;
      const launch = charging ? 0 : seg(t, DOOM_CHARGE_T, DOOM_CHARGE_T + 0.22);
      const tipStartX = e.x + DOOM_TIP_START_OFF;
      const tipX = charging
        ? tipStartX + 84 - pull
        : tipStartX + (DOOM_TIP_END_X - tipStartX) * p;
      const alpha = Math.min(1, t / 0.16) * (1 - seg(t, DOOM_CHARGE_T + DOOM_TRAVEL_T, e.dur));
      // the giant launch array at the staff: blooms and pulls back
      // with the arrow through the charge, kicks left at the launch,
      // holds while the arrow flies, dissolves after exit
      const bloom = easeOut(cp);
      const arrAlpha = alpha * (charging ? 1 : Math.max(0, 1 - p * 1.6));
      const arrX = e.x + 30 - pull * 0.42 - (charging ? 0 : 30 * Math.sin(Math.min(1, launch) * Math.PI));
      if (arrAlpha > 0.02) {
        const R = 86 * FX_SCALE * (0.5 + 0.5 * bloom) * rankSc * (charging ? 1 - 0.08 * cp * cp : 1);
        radialGlow(g, arrX, 264, (R * 2.1) / FX_SCALE, "#4338ca", 0.3 * arrAlpha);
        g.save();
        g.globalAlpha = arrAlpha;
        g.translate(arrX, 264);
        g.strokeStyle = "#c7d2fe";
        g.lineWidth = 3.2 * FX_SCALE;
        g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = "rgba(129,140,248,0.7)";
        g.lineWidth = 2 * FX_SCALE;
        g.beginPath(); g.arc(0, 0, R * 0.85, 0, Math.PI * 2); g.stroke();
        g.fillStyle = "#c7d2fe";
        for (let i = 0; i < 16; i++) {
          const a = now / 3200 + cp * 0.9 + (i * Math.PI) / 8;
          g.save(); g.rotate(a); g.translate(R * 0.925, 0); g.rotate(Math.PI / 4);
          g.fillRect(-3.4 * FX_SCALE, -3.4 * FX_SCALE, 6.8 * FX_SCALE, 6.8 * FX_SCALE); g.restore();
        }
        g.strokeStyle = "rgba(165,180,252,0.75)";
        g.lineWidth = 2.6 * FX_SCALE;
        g.setLineDash([14 * FX_SCALE, 9 * FX_SCALE]);
        g.lineDashOffset = now / 14;
        g.beginPath(); g.arc(0, 0, R * 0.64, 0, Math.PI * 2); g.stroke();
        g.setLineDash([]);
        // indigo core, no white-hot centre (2026-12-17)
        const core = g.createRadialGradient(0, 0, 0.5, 0, 0, R * 0.26);
        core.addColorStop(0, "rgba(199,210,254,0.5)");
        core.addColorStop(0.55, "rgba(129,140,248,0.3)");
        core.addColorStop(1, "rgba(99,102,241,0)");
        g.fillStyle = core;
        g.beginPath(); g.arc(0, 0, R * 0.26, 0, Math.PI * 2); g.fill();
        // launch shock ring: indigo, expands and thins as the
        // arrow leaves — the visible recoil beat, not a flash
        if (!charging && launch < 1) {
          g.globalAlpha = arrAlpha * (1 - launch) * 0.55;
          g.strokeStyle = "#818cf8";
          g.lineWidth = (3 * (1 - launch) + 0.6) * FX_SCALE;
          g.beginPath(); g.arc(0, 0, R * (1 + 1.7 * easeOut(launch)), 0, Math.PI * 2); g.stroke();
        }
        g.restore();
        if (charging) {
          // motes spiral INTO the array as the giant arrow gathers
          g.save();
          g.fillStyle = "#c7d2fe";
          for (let i = 0; i < 12; i++) {
            const ph = ((now / 460) + i / 12) % 1;
            const a = i * 2.4 + now / 1100;
            const rr = R * (1.9 - 1.5 * ph);
            g.globalAlpha = arrAlpha * ph * 0.55;
            g.beginPath();
            g.arc(arrX + Math.cos(a) * rr, 264 + Math.sin(a) * rr * 0.82, (3 - ph * 1.5) * FX_SCALE, 0, Math.PI * 2);
            g.fill();
          }
          g.restore();
        }
      }
      if (seqReady("eternity-arrow")) {
        const TIP_FX = [0.23, 0.36, 0.5, 0.68, 0.8, 0.9, 0.96, 0.99, 0.99, 0.99, 0.99, 1, 1, 1, 1, 1];
        // frames 0-3 condense during the draw-back, 4-15 fly
        const frame = charging
          ? Math.min(3, Math.floor(cp * 4))
          : Math.min(15, 4 + Math.floor(p * 12));
        const weave = charging ? 0 : Math.sin(p * Math.PI * 3) * 5;
        const pitch = charging ? 0 : Math.cos(p * Math.PI * 3) * 0.035;
        if (!charging) {
          // 拖尾: two ghosts at the tip's TRUE past positions along
          // the flight (displacement trail, not fixed offsets),
          // drawn source-over at low alpha so they never stack to
          // white — two, not four: at the old size four ghosts
          // overlapped the body into one screen-wide smear
          for (let ghost = 2; ghost >= 1; ghost--) {
            const gp = Math.max(0, p - ghost * 0.04);
            const gf = Math.min(15, 4 + Math.floor(gp * 12));
            drawSeq(g, "eternity-arrow", gf, tipStartX + (DOOM_TIP_END_X - tipStartX) * gp, 264 + Math.sin(gp * Math.PI * 3) * 5, 350 * rankSc, {
              alpha: alpha * (0.2 - ghost * 0.06),
              fx: TIP_FX[gf] ?? 0.99,
              fy: 0.49,
              rot: pitch,
            });
          }
          // speed streaks streaming past the shaft, scaled to the
          // smaller arrow (world units, behind the tip)
          g.save();
          g.lineCap = "round";
          const streakY = [-64, -42, -22, -6, 12, 30, 48, 66];
          for (let i = 0; i < streakY.length; i++) {
            const sy = 264 + weave + (streakY[i] ?? 0);
            const sx = tipX - (110 + i * 34);
            const len = 70 + (i % 3) * 36;
            g.strokeStyle = `rgba(165,180,252,${0.17 * alpha * (1 - i / streakY.length)})`;
            g.lineWidth = 2 * FX_SCALE;
            g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + len, sy); g.stroke();
          }
          g.restore();
        }
        // condense grows through the pull; at launch the arrow
        // stretches long and thin, settling to full form in flight
        const stretch = charging ? 0.84 + 0.16 * cp : 1 + 0.13 * (1 - launch);
        drawSeq(g, "eternity-arrow", frame, tipX, 264 + weave, 350 * rankSc, {
          alpha: alpha * (charging ? 0.22 + 0.58 * cp : 0.8 + 0.2 * launch),
          fx: TIP_FX[frame] ?? 0.99,
          fy: 0.49,
          rot: pitch,
          sx: stretch,
          sy: charging ? 0.92 + 0.08 * cp : 1 - 0.05 * (1 - launch),
        });
        if (!charging) motes(g, tipX - 170, 278 + weave, 130, "#a5b4fc", now, 71.3, 12, 0.45 * alpha, 45);
        return true;
      }
      if (!geminiReady("doom")) return false;
      // no ground glow rides under the flying arrow （全卡规则）:
      // the road only answers where the head actually strikes
      const layerAlpha = alpha * (charging ? 0.3 + 0.5 * cp : 1);
      layer(g, "doom", "a", tipX, 264, 350 * rankSc, { alpha: layerAlpha, fx: 0.965, fy: 0.47, sy: 0.82 });
      layer(g, "doom", "b", tipX, 264, 350 * rankSc, { alpha: layerAlpha, fx: 0.965, fy: 0.47, sy: 0.82 });
      if (!charging) motes(g, tipX - 110, 280, 110, "#a5b4fc", now, tipX * 0.07, 9, 0.45 * alpha, 55);
      return true;
    }
    case "doomburst": {
      if (seqReady("eternity-arrow")) {
        // Hit pop at the struck monster: late ring frame, expanding.
        drawSeq(g, "eternity-arrow", 14, e.x, e.y, 190 * rankSc, {
          alpha: fadeOut,
          fx: 0.85,
          fy: 0.49,
          sx: 0.8 + 0.45 * easeOut(k),
          sy: 0.8 + 0.45 * easeOut(k),
        });
        return true;
      }
      if (!geminiReady("doom")) return false;
      layer(g, "doom", "b", e.x, e.y, 150 * rankSc, { alpha: fadeOut, fx: 0.82, fy: 0.47, sx: 0.8 + 0.45 * easeOut(k) });
      groundSeat(g, e.x, ROAD_Y + 26, 92, "#3d7ea6", fadeOut, now, e.x * 0.41);
      groundLip(g, e.x, ROAD_Y + 26, 170, "#93c5fd", fadeOut, now, e.x * 0.41);
      return true;
    }
    // 精灵贯穿箭 has no case here on purpose: the painting version
    // stretched one image across the road （伸缩） and suppressed the
    // real arrows — returning false hands piercecircle/pierce to
    // draw.ts: formation charges, then three fixed-size arrows
    // truly travel the row with trails (user 2026-12-15).
    // 圣光锁链 has no case here on purpose: the painting's chains
    // converge in an X from the sky corners, but the effect is
    // several chains extending out of the GROUND to lock the
    // monster (user 2026-12-15) — returning false hands it to
    // draw.ts drawHolyBinding: the ground seal forms first, then
    // five gold chains shoot out of ground anchors, wrap the
    // target and strain until they burn out.
    case "holychain":
      return false;
    case "hellgate": {
      if (seqReady("banish-gate")) {
        // Locked staging: frame width 340*sc (art chains ~220 long,
        // matching the 105 gate-to-target gap), gate centre (frame
        // 0.21, 0.50) anchored at (gx, GROUND_Y-70*sc) standing on
        // the road. The art's chains reach right; the gate normally
        // rises BEHIND the target (right of it), so flip toward the
        // monster and feather-reveal the chains exactly to its body
        // across the 0.28 s chain flight — claw lands when the
        // engine grabs (banishChainT), haul frames follow the drag
        // in, late frames retract as it swallows. Return gate plays
        // the retracting tail frames with chains toward the road.
        const isReturn = e.x2 < 0;
        const sc = 1 + 0.1 * ((e.y2 || 1) - 1);
        const gx = e.x;
        const cy = GROUND_Y - 70 * sc * FX_SCALE;
        const alpha = Math.min(1, k / 0.08) * (1 - seg(k, 0.8, 1));
        const target = isReturn ? undefined : s.monsters.find((m) => m.uid === e.x2);
        const flipX = !target || target.x < gx;
        const dir: 1 | -1 = flipX ? -1 : 1;
        let revealX = gx + dir * 460 * sc;
        if (target && target.banishedT <= 0) {
          const reach = easeOut(seg(t, 0, 0.28));
          const startX = gx + dir * 40;
          revealX = startX + (target.x + dir * 30 - startX) * reach;
        }
        // Frame clock: chains fully extend by frame 8 in the art,
        // so frames 0-7 play across the 0.28 s chain flight (claw
        // lands on the grab frame), 8-15 across the haul/swallow.
        const frame = isReturn
          ? 8 + Math.min(7, Math.floor(k * 8))
          : t < 0.28
            ? Math.min(7, Math.floor((t / 0.28) * 8))
            : 8 + Math.min(7, Math.floor(((t - 0.28) / 1.47) * 8));
        // elastic entrance impact 0.7 -> 1.06 -> 1.0 in 0.15 s
        // about the gate centre (engine shake 6.5 at cast), plus a
        // breathing pulse while it hauls
        const impact = elasticIn(t) * (1 + 0.02 * Math.sin(now / 300 + gx));
        groundSeat(g, gx, GROUND_Y + 30, 118 * sc, "#8f2f1d", alpha, now, gx * 0.23);
        drawSeq(g, "banish-gate", frame, gx, cy, 340 * sc, {
          alpha,
          fx: flipX ? 1 - 0.21 : 0.21,
          fy: 0.5,
          flipX,
          sx: impact,
          sy: impact,
          // Feather melts only the chain tips; keepX guards the
          // gate body (its monster-side rim sits ~62*sc from the
          // gate centre in the art) so the ramp can never fade
          // half the gate again (2026-12-16 user report).
          reveal: { x: revealX, dir, feather: 40, keepX: gx + dir * 62 * sc },
        });
        baseShade(g, gx, GROUND_Y + 30, 185 * sc, alpha * 0.85);
        groundLip(g, gx, GROUND_Y + 30, 200 * sc, "#f87171", alpha, now, gx * 0.23);
        motes(g, gx, cy + 40 * FX_SCALE, 90 * sc, "#f87171", now, gx * 0.23, 10, 0.6 * alpha, 100);
        return true;
      }
      if (!geminiReady("portal")) return false;
      const isReturn = e.x2 < 0;
      const sc = 1 + 0.1 * ((e.y2 || 1) - 1);
      const gx = e.x;
      const cy = GROUND_Y - 108 * sc * FX_SCALE;
      const rise = smooth(seg(k, 0, 0.3));
      const alpha = Math.min(1, k / 0.08) * (1 - seg(k, 0.8, 1));
      const w = 360 * sc;
      groundSeat(g, gx, GROUND_Y + 30, 118 * sc, "#8f2f1d", alpha, now, gx * 0.23);
      // chains (layer B) flip toward the locked monster and stretch
      // to it on the engine's chain-flight beat (0.28 s)
      const target = isReturn ? undefined : s.monsters.find((m) => m.uid === e.x2);
      if (target && target.banishedT <= 0) {
        const dist = Math.abs(target.x - gx);
        const reach = easeOut(seg(t, 0, 0.28)) * (1 - seg(k, 0.72, 0.9));
        const stretch = Math.min(1.9, Math.max(0.55, (dist + 70) / 175)) * reach;
        if (stretch > 0.03) {
          layer(g, "portal", "b", gx, cy + 6, w, {
            alpha: alpha * Math.min(1, reach * 1.6),
            fx: 0.285,
            fy: 0.47,
            flipX: target.x < gx,
            // layer() grows w by FX_SCALE; sx divides it back out
            // so the chain still reaches the monster exactly
            sx: stretch / FX_SCALE,
            warp: 3,
            warpPhase: now / 300,
          });
        }
      } else if (isReturn) {
        layer(g, "portal", "b", gx, cy + 6, w, {
          alpha: alpha * 0.7 * (1 - seg(k, 0.4, 0.8)),
          fx: 0.285,
          fy: 0.47,
          flipX: true,
          sx: 0.8,
        });
      }
      // gate + vortex crack open horizontally, pulse while hauling
      const crack = (0.25 + 0.75 * easeOut(seg(k, 0.02, 0.24))) * (1 - 0.55 * seg(k, 0.78, 1));
      const pulse = 1 + 0.025 * Math.sin(now / 240 + gx);
      layer(g, "portal", "a", gx, cy + (1 - rise) * 26, w, {
        alpha,
        fx: 0.285,
        fy: 0.47,
        sx: crack * pulse,
        sy: (0.8 + 0.2 * rise) * pulse,
      });
      baseShade(g, gx, GROUND_Y + 30, 185 * sc, alpha * 0.85);
      groundLip(g, gx, GROUND_Y + 30, 200 * sc, "#f87171", alpha, now, gx * 0.23);
      motes(g, gx, GROUND_Y - 30, 110 * sc, "#f87171", now, gx * 0.23, 12, 0.65 * alpha, 110);
      return true;
    }
    case "lightning": {
      // 普通卡闪电箭的连锁/落雷带 mag，走 normalFx 代码电弧；
      // 这里只剩技能雷电连锁的绘画通道。
      if (e.mag !== undefined) return false;
      if (!geminiReady("chainbolt")) return false;
      const dx = e.x2 - e.x;
      const dy = e.y2 - e.y;
      const dist = Math.max(90, Math.hypot(dx, dy));
      const w = dist * 1.22;
      const flick = 0.72 + 0.28 * hash(Math.floor(now / 42) + e.x);
      const alpha = Math.min(1, k / 0.1) * (1 - seg(k, 0.62, 1)) * flick;
      g.save();
      g.translate((e.x + e.x2) / 2, (e.y + e.y2) / 2);
      g.rotate(Math.atan2(dy, dx));
      g.beginPath();
      g.rect(-w / 2 - 6, (-w * FX_SCALE) / 2, w * seg(k, 0, 0.28) + 12, w * FX_SCALE);
      g.clip();
      // w is the bolt's SPAN between the two monsters: divide the
      // FX_SCALE back out of the length, keep it in the thickness
      layer(g, "chainbolt", "b", 0, 0, w / FX_SCALE, { alpha: alpha * 0.92, fy: 0.47, sy: 0.9 * FX_SCALE });
      layer(g, "chainbolt", "a", 0, 0, w / FX_SCALE, { alpha, fy: 0.47, sy: 0.9 * FX_SCALE });
      g.restore();
      groundSeat(g, e.x2, ROAD_Y + 26, 78, "#6d5bd0", alpha * seg(k, 0.28, 0.42), now, e.x2 * 0.47);
      groundLip(g, e.x2, ROAD_Y + 26, 150, "#a78bfa", alpha * seg(k, 0.28, 0.42), now, e.x2 * 0.47);
      return true;
    }
    // 闪电箭 has no case here on purpose: the painting reveal
    // stretched one image across the flight and suppressed the
    // real arrow — returning false hands arclight to draw.ts:
    // array charges, arrow shoots out, travels, trails, hits
    // (user 2026-12-15: 所有箭类卡统一法阵蓄势射出）.
    case "frostburst": {
      // Gear landing burst (pre-sequence behaviour, restored with
      // the demon rollback): ice layer B blooms where the gear
      // slammed down, on the same frame its damage settles.
      if (!geminiReady("ice")) return false;
      groundSeat(g, e.x, ROAD_Y + 30, 84, "#2a7ea6", fadeOut, now, e.x * 0.37);
      layer(g, "ice", "b", e.x, ROAD_Y + 30, 215, { alpha: fadeOut, fy: 0.97, sx: 0.75 + 0.5 * easeOut(k) });
      baseShade(g, e.x, ROAD_Y + 30, 140, fadeOut * 0.8);
      groundLip(g, e.x, ROAD_Y + 30, 160, "#bae6fd", fadeOut, now, e.x * 0.37);
      return true;
    }
    case "vineburst":
      // 藤蔓束缚 grows from its zone painting; no second layer on top
      return geminiReady("vine");
    default:
      return false;
  }
}

// 改风格前贴图特效辅助保留作回退（当前由 cartoon.ts 接管）。
void iceShards;
void clipLeft;
