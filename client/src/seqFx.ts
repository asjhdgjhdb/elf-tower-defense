// Sequence-frame VFX player (2026-12-14, user-supplied ZIPs): eight
// cards play their own 16-frame artwork instead of a single painting
// warped by code. The 4x4 atlas trial (2026-12-14) was REVERTED
// 2026-12-15 at the user's request — the packed atlases lagged on
// phone — so playback is back to the individual frame files
// (seqFrames.ts), one HTMLImageElement per frame. What the atlas
// round added for first-cast correctness STAYS: the deck's frames
// preload + decode during deck prep (App.tsx) and Battle.tsx holds
// a real fight until they are ready, so a first cast never plays a
// half-loaded effect or the old painting. Training preloads the
// deck's cards immediately and staggers the rest, so entering
// training does not decode-storm the phone; grabbing any card
// jumps its frames to the front of the queue. While frames are
// still arriving, drawSeq plays the nearest decoded frame of the
// same sequence — never the old painting. One frame = one visual
// subject; staging lives in geminiFx.ts. Nothing here shrinks or
// sharpens the art — the canvas resamples the native frame straight
// to its locked staging size at device resolution.
//
// ImageBitmap trial (2026-12-15, user approved trying it and
// accepting the consequences): ONLY 时间停滞 (time-stasis, the
// heaviest sequence: 16 frames x 1280x720, ~11 MB on the wire,
// ~59 MB decoded) converts its preloaded frames to ImageBitmap
// during preload and drops the HTMLImageElement references, so a
// first cast draws ready bitmaps instead of paying any lazy
// decode/upload on the cast frame. Leaving battle/training or
// removing the card from the deck close()s the bitmaps and drops
// the load, so the ~59 MB is actually returned; the next entry
// re-preloads through the existing loading gate. Every other
// sequence card keeps the plain HTMLImageElement path untouched,
// and if createImageBitmap is unavailable or fails, time-stasis
// falls back to that same path — the visuals never change either
// way, only where the decoded pixels live.

import { SEQ_FRAME_URLS } from "./seqFrames";
import { FX_SCALE } from "./engine";
import { cancelQueuedImage, forgetImage, loadImage, LOAD_PRIORITY } from "./imgQueue";

export type SeqCard =
  | "moonlight-vines"
  | "time-stasis"
  | "world-tree-roots"
  | "lunar-eclipse"
  | "banish-gate"
  | "meteor-fall"
  | "holy-judgment"
  | "eternity-arrow";

/** Skill-card id -> sequence art. 恶魔齿轮 (2) and 圣光锁链 (3)
 *  were rolled back to their pre-sequence split-layer art at the
 *  user's request (2026-12-15: 回退到之前 / 也回退） — both are
 *  deliberately absent here, so their 16 frames are never fetched
 *  and the painting pieces in geminiFx.ts are the effect from the
 *  first cast. */
export const SEQ_BY_SKILL: Record<number, SeqCard> = {
  1: "moonlight-vines",
  9: "time-stasis",
  10: "world-tree-roots",
  11: "lunar-eclipse",
  12: "banish-gate",
  13: "meteor-fall",
  14: "holy-judgment",
  16: "eternity-arrow",
};

/** Every sequence card (training preloads the whole set). */
export const ALL_SEQ_CARDS: SeqCard[] = [
  "moonlight-vines",
  "time-stasis",
  "world-tree-roots",
  "lunar-eclipse",
  "banish-gate",
  "meteor-fall",
  "holy-judgment",
  "eternity-arrow",
];

/** The one card in the ImageBitmap trial (see header). */
export const BITMAP_TRIAL_CARD: SeqCard = "time-stasis";

type FrameSource = HTMLImageElement | ImageBitmap;

interface SeqLoad {
  els: (HTMLImageElement | undefined)[];
  /** trial card only: converted frames (els[i] is dropped once set) */
  bitmaps: (ImageBitmap | null)[];
  /** frames whose fetch/decode has settled (loaded or failed) */
  settled: Set<number>;
  promise: Promise<boolean>;
  listeners: Set<() => void>;
  startedAt: number;
  /** cumulative createImageBitmap time across frames (trial) */
  convertMs: number;
  /** trial: first main-pass draw cost per frame index (first cast) */
  firstDrawMs: Map<number, number>;
}

const loads = new Map<SeqCard, SeqLoad>();

function frameReady(el: HTMLImageElement | undefined): boolean {
  return !!el && el.complete && el.naturalWidth > 0;
}

/** Drawable source for one frame: the bitmap when converted, else
 *  the decoded element. Null while still loading / after release. */
function frameSource(load: SeqLoad, i: number): FrameSource | null {
  const bitmap = load.bitmaps[i];
  if (bitmap) return bitmap;
  const el = load.els[i];
  return frameReady(el) ? el! : null;
}

function sourceSize(src: FrameSource): { w: number; h: number } {
  return "naturalWidth" in src
    ? { w: src.naturalWidth, h: src.naturalHeight }
    : { w: src.width, h: src.height };
}

// Trial instrumentation: preload/convert cost, release counts and
// first-cast per-frame draw cost, readable from the console via
// window.__seqBitmapTrial() so the trial can be judged on numbers
// from the actual device, not on feel.
const trialStats = {
  preloads: 0,
  releases: 0,
  bitmapsClosed: 0,
  lastPreloadMs: 0,
  lastConvertMs: 0,
};

export function seqBitmapTrialStats(): {
  card: SeqCard;
  loaded: boolean;
  bitmaps: number;
  elements: number;
  preloads: number;
  releases: number;
  bitmapsClosed: number;
  lastPreloadMs: number;
  lastConvertMs: number;
  firstDrawCount: number;
  firstDrawAvgMs: number;
  firstDrawMaxMs: number;
} {
  const load = loads.get(BITMAP_TRIAL_CARD);
  const draws = load ? [...load.firstDrawMs.values()] : [];
  return {
    card: BITMAP_TRIAL_CARD,
    loaded: !!load,
    bitmaps: load ? load.bitmaps.filter(Boolean).length : 0,
    elements: load ? load.els.filter((el) => frameReady(el)).length : 0,
    preloads: trialStats.preloads,
    releases: trialStats.releases,
    bitmapsClosed: trialStats.bitmapsClosed,
    lastPreloadMs: Math.round(trialStats.lastPreloadMs * 10) / 10,
    lastConvertMs: Math.round(trialStats.lastConvertMs * 10) / 10,
    firstDrawCount: draws.length,
    firstDrawAvgMs: draws.length
      ? Math.round((draws.reduce((a, b) => a + b, 0) / draws.length) * 100) / 100
      : 0,
    firstDrawMaxMs: draws.length ? Math.round(Math.max(...draws) * 100) / 100 : 0,
  };
}

if (typeof window !== "undefined") {
  (window as unknown as { __seqBitmapTrial?: typeof seqBitmapTrialStats }).__seqBitmapTrial =
    seqBitmapTrialStats;
}

/**
 * Fetch + decode one card's 16 frames (idempotent, jumps any
 * staggered training schedule). Resolves true once every frame is
 * decoded and drawable, false if any fetch failed (the painting
 * fallback then covers the card).
 */
export function preloadSeq(
  card: SeqCard,
  priority: number = LOAD_PRIORITY.deckSeq,
  orderBase = 0,
): Promise<boolean> {
  const existing = loads.get(card);
  if (existing) {
    // Promote any frames still waiting in the queue (e.g. a training
    // card grabbed while its roster warm-up was trickling in).
    (SEQ_FRAME_URLS[card] ?? []).forEach((url, i) => {
      void loadImage(url, priority, i * 16 + orderBase);
    });
    return existing.promise;
  }
  const urls = SEQ_FRAME_URLS[card] ?? [];
  const load: SeqLoad = {
    els: [],
    bitmaps: urls.map(() => null),
    settled: new Set(),
    // replaced below before anything can await it
    promise: Promise.resolve(false),
    listeners: new Set(),
    startedAt: performance.now(),
    convertMs: 0,
    firstDrawMs: new Map(),
  };
  loads.set(card, load);
  const isTrial = card === BITMAP_TRIAL_CARD;
  if (isTrial) trialStats.preloads += 1;
  load.promise = (async () => {
    await Promise.all(
      urls.map(async (url, i) => {
        // Through the global queue (imgQueue.ts): capped parallel
        // fetches, deck frames interleaved by frame index so every
        // card's early frames land before any card's late frames,
        // and battle-core art (priority 0) always jumps ahead.
        const el = await loadImage(url, priority, i * 16 + orderBase);
        load.els[i] = el;
        // Trial card: convert to ImageBitmap NOW, during preload,
        // so the loading gate only opens once every frame is a
        // ready bitmap and the first cast pays no conversion. The
        // element reference is dropped so the decoded pixels live
        // in exactly one place (the bitmap releaseSeq can close).
        // Any failure keeps the decoded element — same art, old
        // path. A release mid-conversion closes the late bitmap
        // instead of resurrecting a load nobody owns.
        if (isTrial && frameReady(el) && typeof createImageBitmap === "function") {
          const t0 = performance.now();
          try {
            const bitmap = await createImageBitmap(el);
            load.convertMs += performance.now() - t0;
            if (loads.get(card) === load) {
              load.bitmaps[i] = bitmap;
              load.els[i] = undefined;
              el.removeAttribute("src");
            } else {
              bitmap.close();
              trialStats.bitmapsClosed += 1;
            }
          } catch {
            load.convertMs += performance.now() - t0;
          }
        }
        load.settled.add(i);
        for (const fn of load.listeners) fn();
      }),
    );
    const ok = urls.length > 0 && urls.every((_, i) => frameSource(load, i) !== null);
    if (isTrial && loads.get(card) === load) {
      trialStats.lastPreloadMs = performance.now() - load.startedAt;
      trialStats.lastConvertMs = load.convertMs;
      console.info(
        `[seq-bitmap-trial] time-stasis preload ${trialStats.lastPreloadMs.toFixed(1)}ms ` +
          `(createImageBitmap ${load.convertMs.toFixed(1)}ms, ` +
          `${load.bitmaps.filter(Boolean).length}/16 bitmaps, ok=${ok})`,
      );
    }
    return ok;
  })();
  return load.promise;
}

/**
 * Release one card's frames: cancel any staggered schedule, close
 * converted bitmaps, drop element references and baked masks, and
 * forget the load so the next preload starts clean. Trial wiring
 * calls this for time-stasis on leaving battle/training and when
 * the card leaves the deck — the ~59 MB of decoded frames is
 * returned instead of being cached for the whole session. Other
 * cards are never released by current callers; the function itself
 * is generic so the trial can be widened or reverted by changing
 * call sites only.
 */
export function releaseSeq(card: SeqCard): void {
  const load = loads.get(card);
  // Cancel frames still waiting in the load queue and forget settled
  // ones, so released art neither fetches later nor keeps its decoded
  // pixels alive in the queue cache.
  for (const url of SEQ_FRAME_URLS[card] ?? []) {
    cancelQueuedImage(url);
    forgetImage(url);
  }
  if (!load) return;
  loads.delete(card);
  let closed = 0;
  for (const bitmap of load.bitmaps) {
    if (bitmap) {
      bitmap.close();
      closed += 1;
    }
  }
  for (const el of load.els) el?.removeAttribute("src");
  for (const key of [...maskedCache.keys()]) {
    if (key.startsWith(`${card}:`)) maskedCache.delete(key);
  }
  if (card === BITMAP_TRIAL_CARD) {
    trialStats.releases += 1;
    trialStats.bitmapsClosed += closed;
    console.info(`[seq-bitmap-trial] time-stasis released (${closed} bitmaps closed)`);
  }
}

/** Preload the frames for every sequence card in a deck. */
export function preloadSeqForSkills(skillIds: number[]): void {
  let slot = 0;
  for (const id of skillIds) {
    const card = SEQ_BY_SKILL[id];
    if (card) void preloadSeq(card, LOAD_PRIORITY.deckSeq, slot++);
  }
}

/** Release every loaded sequence card that is not in the deck, so
 *  swapping decks / leaving training returns the decoded frames of
 *  cards that cannot be cast instead of accumulating the roster. */
export function releaseSeqNotInDeck(skillIds: number[]): void {
  const keep = new Set(skillIds.map((id) => SEQ_BY_SKILL[id]).filter(Boolean));
  for (const card of ALL_SEQ_CARDS) {
    if (!keep.has(card)) releaseSeq(card);
  }
}

/**
 * Training-camp preload: the deck's sequence cards immediately,
 * every other card staggered 350 ms apart so sixteen-frame
 * decodes never storm the phone at entry. Grabbing a card
 * (preloadSeq via Battle's drag start) cancels its stagger slot
 * and loads it now.
 */
export function preloadAllSeq(deckSkillIds: number[] = []): void {
  const deck = new Set<SeqCard>();
  for (const id of deckSkillIds) {
    const card = SEQ_BY_SKILL[id];
    if (card) deck.add(card);
  }
  let slot = 0;
  for (const card of ALL_SEQ_CARDS) {
    // Deck cards at deck priority; the rest of the roster trickles
    // in at background priority through the queue — grabbing a card
    // (preloadSeq via Battle's drag start) promotes its frames.
    void preloadSeq(
      card,
      deck.has(card) ? LOAD_PRIORITY.deckSeq : LOAD_PRIORITY.background,
      slot++,
    );
  }
}

/**
 * Resolve once every sequence frame in the deck has decoded (or
 * failed — a failed card falls back to its painting, never blocks
 * the fight). onProgress(doneFrames, totalFrames) fires as each
 * frame lands, so the loading gate shows real per-frame progress.
 */
export async function ensureSeqLoaded(
  skillIds: number[],
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const cards = [...new Set(skillIds.map((id) => SEQ_BY_SKILL[id]).filter((c): c is SeqCard => !!c))];
  const total = cards.length * 16;
  const report = () => {
    let done = 0;
    for (const card of cards) done += loads.get(card)?.settled.size ?? 0;
    onProgress?.(done, total);
  };
  report();
  await Promise.all(
    cards.map(async (card) => {
      const promise = preloadSeq(card);
      const load = loads.get(card);
      load?.listeners.add(report);
      try {
        await promise;
      } finally {
        load?.listeners.delete(report);
        report();
      }
    }),
  );
}

/**
 * True once at least one frame of the card can draw. Calling this
 * for a card that is not loading yet starts its load immediately
 * (a cast in progress outranks the training stagger queue).
 */
export function seqReady(card: SeqCard): boolean {
  if (!loads.has(card)) void preloadSeq(card);
  const load = loads.get(card);
  return !!load && load.bitmaps.some((_, i) => frameSource(load, i) !== null);
}

/** The requested frame if decoded, else the nearest decoded frame
 *  of the same sequence (边下边播： the sequence art shows from the
 *  first decoded frame, the old painting never does). */
function frameEl(card: SeqCard, frame: number): { src: FrameSource; index: number } | null {
  const load = loads.get(card);
  if (!load) return null;
  const want = Math.max(0, Math.min(15, Math.floor(frame)));
  for (let d = 0; d < 16; d++) {
    for (const i of d === 0 ? [want] : [want - d, want + d]) {
      if (i < 0 || i > 15) continue;
      const src = frameSource(load, i);
      if (src) return { src, index: i };
    }
  }
  return null;
}

// ---------- frame clocks ----------

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Frame 0-15 across an effect's progress k (0-1). */
export function seqFrameProgress(k: number): number {
  return Math.min(15, Math.floor(clamp01(k) * 16));
}

/** Play 0-15 over introDur, then ping-pong loopFrom..15 (no pop). */
export function seqFrameIntroLoop(age: number, introDur: number, loopFrom = 12): number {
  if (age < introDur) return Math.min(15, Math.floor((age / introDur) * 16));
  const frameDur = introDur / 16;
  const span = 15 - loopFrom;
  if (span <= 0) return 15;
  const step = Math.floor((age - introDur) / frameDur) % (span * 2);
  return step <= span ? loopFrom + step : 15 - (step - span);
}

/** Ping-pong between two frames at a steady rate (persistent zones). */
export function seqFramePingPong(age: number, fps: number, from = 0, to = 15): number {
  const span = to - from;
  if (span <= 0) return to;
  const step = Math.floor(age * fps) % (span * 2);
  return step <= span ? from + step : to - (step - span);
}

// ---------- drawing ----------

export interface SeqDrawOpts {
  alpha?: number;
  flipX?: boolean;
  /** rotation (rad) about the anchor point (cx, cy) */
  rot?: number;
  /** composite op — 'lighter' for additive glow passes / trails.
   *  The frames ship keyed alpha (black backing removed offline),
   *  so source-over keeps dark subjects solid; lighter is layered
   *  on top only where the art is meant to glow. */
  comp?: GlobalCompositeOperation;
  /** extra scale on the locked staging box */
  sx?: number;
  sy?: number;
  /** anchor point inside the frame (fractions) placed at (cx, cy) */
  fx?: number;
  fy?: number;
  /**
   * Feathered reveal front in world x: the frame is visible on the
   * `dir` side of x and melts out across `feather` px before it
   * (dragon flame front, banish chains reaching the monster).
   * dir=1 keeps x <= front, dir=-1 keeps x >= front.
   * `keepX` guards the subject body behind the front: everything on
   * the far side of keepX (away from dir) stays fully opaque, and
   * the feather ramp is compressed into the gap between front and
   * keepX — the melt may only eat the travelling part (the chains),
   * never the body it travels from. Without the guard a feather
   * wider than the front-to-body gap faded half the banish gate
   * out (user 2026-12-16: 放逐之门为什么有一半是看不到的 — feather
   * 90 x FX_SCALE = 132 world px against a 105 px gate-to-monster
   * gap, so the gate's monster-side half sat inside the gradient).
   * Once the front reaches keepX the mask lifts entirely.
   */
  reveal?: { x: number; dir: 1 | -1; feather: number; keepX?: number };
  /** draw at the staged size verbatim, without the FX_SCALE
   *  view compensation (engine.ts) — body-fit subjects only */
  raw?: boolean;
}

// One reused offscreen for reveal-masked / spin-disc draws, sized
// in DEVICE pixels so the frame is resampled exactly once, straight
// to final resolution (a logical-size offscreen would be upscaled a
// second time by the canvas transform and read soft — the dragon
// blur).
let maskCanvas: HTMLCanvasElement | null = null;
function maskCtx(w: number, h: number): CanvasRenderingContext2D | null {
  if (!maskCanvas) maskCanvas = document.createElement("canvas");
  if (maskCanvas.width !== w || maskCanvas.height !== h) {
    maskCanvas.width = w;
    maskCanvas.height = h;
  }
  const ctx = maskCanvas.getContext("2d");
  if (ctx) ctx.clearRect(0, 0, w, h);
  return ctx;
}

type DrawSource = FrameSource | HTMLCanvasElement;

function drawBox(
  g: CanvasRenderingContext2D,
  src: DrawSource,
  cx: number,
  cy: number,
  dw: number,
  dh: number,
  o: SeqDrawOpts,
): void {
  const left = cx - (o.fx ?? 0.5) * dw;
  const top = cy - (o.fy ?? 0.5) * dh;
  g.save();
  g.globalAlpha = clamp01(o.alpha ?? 1);
  if (o.comp) g.globalCompositeOperation = o.comp;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  if (o.rot) {
    // rotate about the anchor point the caller placed at (cx, cy)
    g.translate(cx, cy);
    g.rotate(o.rot);
    if (o.flipX) g.scale(-1, 1);
    g.drawImage(src, -(o.fx ?? 0.5) * dw, -(o.fy ?? 0.5) * dh, dw, dh);
  } else if (o.flipX) {
    g.translate(left + dw, top);
    g.scale(-1, 1);
    g.drawImage(src, 0, 0, dw, dh);
  } else {
    g.drawImage(src, left, top, dw, dh);
  }
  g.restore();
}

/**
 * Draw one sequence frame. w is the frame's locked staging width;
 * height follows the native 16:9 frame (times sy). Returns false
 * while no frame has decoded yet (caller falls back).
 */
export function drawSeq(
  g: CanvasRenderingContext2D,
  card: SeqCard,
  frame: number,
  cx: number,
  cy: number,
  w: number,
  o: SeqDrawOpts = {},
): boolean {
  if (!seqReady(card)) return false;
  const found = frameEl(card, frame);
  if (!found) return false;
  const el = found.src;
  // FX_SCALE: the frame subject grows about its anchor so it keeps
  // its tuned on-screen size at the widened camera (engine.ts)
  const sw = o.raw ? w : w * FX_SCALE;
  const dw = sw * (o.sx ?? 1);
  const dh = ((sw * 9) / 16) * (o.sy ?? 1);
  const alpha = clamp01(o.alpha ?? 1);
  if (alpha <= 0.003) return true;

  if (!o.reveal) {
    // Trial instrumentation: time the first main-pass draw of each
    // time-stasis frame (the first cast walks all 16), so the
    // ImageBitmap trial reports a per-frame first-cast cost from
    // the real device via __seqBitmapTrial(). Later draws of the
    // same frame are not timed.
    const trialLoad =
      card === BITMAP_TRIAL_CARD && !o.comp ? loads.get(card) : undefined;
    if (trialLoad && !trialLoad.firstDrawMs.has(found.index)) {
      const t0 = performance.now();
      drawBox(g, el, cx, cy, dw, dh, o);
      trialLoad.firstDrawMs.set(found.index, performance.now() - t0);
      if (trialLoad.firstDrawMs.size === 16) {
        const s = seqBitmapTrialStats();
        console.info(
          `[seq-bitmap-trial] time-stasis first-cast main draw avg ${s.firstDrawAvgMs}ms ` +
            `max ${s.firstDrawMaxMs}ms over 16 frames`,
        );
      }
    } else {
      drawBox(g, el, cx, cy, dw, dh, o);
    }
    return true;
  }

  // Reveal-masked: render the frame on a device-resolution
  // offscreen, melt the front with a gradient, blit back 1:1.
  const left = cx - (o.fx ?? 0.5) * dw;
  const top = cy - (o.fy ?? 0.5) * dh;
  const scale = Math.min(3, Math.max(1, g.getTransform().a || 1));
  const offW = Math.max(2, Math.round(dw * scale));
  const offH = Math.max(2, Math.round(dh * scale));
  const off = maskCtx(offW, offH);
  if (!off || !maskCanvas) return false;
  off.globalAlpha = 1;
  off.globalCompositeOperation = "source-over";
  off.imageSmoothingEnabled = true;
  off.imageSmoothingQuality = "high";
  if (o.flipX) {
    off.save();
    off.translate(offW, 0);
    off.scale(-1, 1);
    off.drawImage(el, 0, 0, offW, offH);
    off.restore();
  } else {
    off.drawImage(el, 0, 0, offW, offH);
  }
  const { x: frontX, dir, feather, keepX } = o.reveal;
  // Front has reached the guarded body: nothing left to melt, the
  // whole frame shows (banish haul end — monster at the gate mouth,
  // the art's own late frames retract the chains).
  const maskLifted =
    keepX !== undefined && (dir === 1 ? frontX <= keepX : frontX >= keepX);
  if (!maskLifted) {
    const frontLocal = (frontX - left) * scale;
    const featherWorld = Math.max(8 / scale, feather * (o.raw ? 1 : FX_SCALE));
    // Ramp end on the body side: the feather's natural end, pulled
    // in to keepX when the guard sits closer than the feather.
    const rampEndWorld =
      dir === 1
        ? Math.max(frontX - featherWorld, keepX ?? -Infinity)
        : Math.min(frontX + featherWorld, keepX ?? Infinity);
    const rampEndLocal = (rampEndWorld - left) * scale;
    const grad = off.createLinearGradient(rampEndLocal, 0, frontLocal, 0);
    grad.addColorStop(0, "rgba(0,0,0,1)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    off.globalCompositeOperation = "destination-in";
    off.fillStyle = grad;
    off.fillRect(0, 0, offW, offH);
  }
  g.save();
  g.globalAlpha = alpha;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(maskCanvas, left, top, offW / scale, offH / scale);
  g.restore();
  return true;
}

// ---------- masked frames （恶魔齿轮按阶位藏齿轮） ----------

/** A region erased from a frame, in frame fractions. `disc` hides
 *  a gear; `chain` hides the chain corridor running to it (mouth
 *  to gear) so no empty chain dangles where a gear was removed. */
export type SeqHideShape =
  | { kind: "disc"; fx: number; fy: number; r: number }
  | { kind: "chain"; pts: Array<[number, number]>; width: number }
  | { kind: "rect"; x0: number; x1: number; y0: number; y1: number; feather: number };

/** Soft ice-mist patch painted back over an erased disc's lower
 *  half, so hiding a gear that sits in the ice base does not leave
 *  a notch cut out of the ice. */
export interface SeqMistFill {
  fx: number;
  fy: number;
  r: number;
  alpha: number;
}

// Masked frames are baked once at native resolution and cached:
// erasing per rendered frame would cost an extra full-frame
// offscreen pass every tick, which is exactly the phone lag the
// atlas revert is removing. One cache entry per (card, frame,
// maskKey) actually drawn.
const maskedCache = new Map<string, HTMLCanvasElement>();

function maskedFrame(
  card: SeqCard,
  frame: number,
  maskKey: string,
  hide: SeqHideShape[],
  fills: SeqMistFill[],
): HTMLCanvasElement | null {
  const found = frameEl(card, frame);
  if (!found) return null;
  const key = `${card}:${found.index}:${maskKey}`;
  const cached = maskedCache.get(key);
  if (cached) return cached;
  const el = found.src;
  const { w: W, h: H } = sourceSize(el);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(el, 0, 0);
  ctx.globalCompositeOperation = "destination-out";
  for (const shape of hide) {
    if (shape.kind === "disc") {
      const x = shape.fx * W;
      const y = shape.fy * H;
      const r = shape.r * W;
      const grad = ctx.createRadialGradient(x, y, r * 0.72, x, y, r);
      grad.addColorStop(0, "rgba(0,0,0,1)");
      grad.addColorStop(0.82, "rgba(0,0,0,1)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape.kind === "chain") {
      // feathered corridor along the chain's actual (arced) path:
      // a shadow-blurred stroke erases the chain core fully and
      // melts its edges into the night
      ctx.save();
      ctx.strokeStyle = "rgba(0,0,0,1)";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.shadowColor = "rgba(0,0,0,1)";
      ctx.shadowBlur = shape.width * W * 0.5;
      ctx.lineWidth = shape.width * W;
      ctx.beginPath();
      shape.pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px * W, py * H);
        else ctx.lineTo(px * W, py * H);
      });
      ctx.stroke();
      ctx.stroke();
      ctx.restore();
    } else {
      // feathered band crop: everything outside the kept vertical
      // band below the head is erased, edges melting via shadow
      // blur so the ice base does not end in a straight cut
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,1)";
      ctx.shadowColor = "rgba(0,0,0,1)";
      ctx.shadowBlur = shape.feather * W;
      const rx = shape.x0 * W;
      const ry = shape.y0 * H;
      const rw = (shape.x1 - shape.x0) * W;
      const rh = (shape.y1 - shape.y0) * H;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.fillRect(rx, ry, rw, rh);
      ctx.restore();
    }
  }
  ctx.globalCompositeOperation = "source-over";
  for (const fill of fills) {
    if (fill.alpha <= 0.003) continue;
    const x = fill.fx * W;
    const y = fill.fy * H;
    const r = fill.r * W;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.62);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    grad.addColorStop(0, `rgba(186,230,253,${fill.alpha})`);
    grad.addColorStop(0.55, `rgba(125,211,252,${fill.alpha * 0.55})`);
    grad.addColorStop(1, "rgba(125,211,252,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  maskedCache.set(key, canvas);
  return canvas;
}

/**
 * Draw one sequence frame with regions erased (see SeqHideShape).
 * `maskKey` names the hide/fill set for the bake cache — the same
 * key must always mean the same shapes for a given frame.
 */
export function drawSeqMasked(
  g: CanvasRenderingContext2D,
  card: SeqCard,
  frame: number,
  cx: number,
  cy: number,
  w: number,
  o: SeqDrawOpts,
  maskKey: string,
  hide: SeqHideShape[],
  fills: SeqMistFill[] = [],
): boolean {
  if (!seqReady(card)) return false;
  if (clamp01(o.alpha ?? 1) <= 0.003) return true;
  const canvas = maskedFrame(card, frame, maskKey, hide, fills);
  if (!canvas) return false;
  const sw = o.raw ? w : w * FX_SCALE;
  const dw = sw * (o.sx ?? 1);
  const dh = ((sw * 9) / 16) * (o.sy ?? 1);
  drawBox(g, canvas, cx, cy, dw, dh, o);
  return true;
}

export interface SeqSpinDiscOpts {
  alpha?: number;
  sx?: number;
  sy?: number;
  fx?: number;
  fy?: number;
  /** disc centre inside the frame (fractions) — the gear hub / dial
   *  centre / moon centre measured off the art */
  discFx: number;
  discFy: number;
  /** disc radius as a fraction of the frame width */
  discR: number;
  /** rotation (rad) about the disc centre, driven by elapsed time */
  rot: number;
  /** pulse scale on the disc contents (1 = none) */
  pulse?: number;
  comp?: GlobalCompositeOperation;
  /** staged size verbatim, no FX_SCALE compensation */
  raw?: boolean;
}

/**
 * Code-driven spin for a round subject inside a sequence frame: the
 * same frame is drawn again, rotated about the subject's own centre
 * and feather-masked to a disc, over the unrotated frame. The gear
 * teeth / clock dial / eclipse corona therefore turn continuously
 * (ctx.rotate(elapsed * speed)) while the head, chains, ice and
 * ground contact of the frame stay planted — a whole-frame rotate
 * would swing those around like a sticker. Rendered on a
 * device-resolution offscreen so the art is resampled exactly once.
 */
export function drawSeqSpinDisc(
  g: CanvasRenderingContext2D,
  card: SeqCard,
  frame: number,
  cx: number,
  cy: number,
  w: number,
  o: SeqSpinDiscOpts,
): boolean {
  if (!seqReady(card)) return false;
  const found = frameEl(card, frame);
  if (!found) return false;
  const el = found.src;
  const alpha = clamp01(o.alpha ?? 1);
  if (alpha <= 0.003) return true;
  const sw = o.raw ? w : w * FX_SCALE;
  const dw = sw * (o.sx ?? 1);
  const dh = ((sw * 9) / 16) * (o.sy ?? 1);
  const left = cx - (o.fx ?? 0.5) * dw;
  const top = cy - (o.fy ?? 0.5) * dh;
  const discX = left + o.discFx * dw;
  const discY = top + o.discFy * dh;
  const r = Math.max(4, o.discR * dw);
  const scale = Math.min(3, Math.max(1, g.getTransform().a || 1));
  const size = Math.max(4, Math.round(r * 2 * scale));
  const off = maskCtx(size, size);
  if (!off || !maskCanvas) return false;
  off.globalAlpha = 1;
  off.globalCompositeOperation = "source-over";
  off.imageSmoothingEnabled = true;
  off.imageSmoothingQuality = "high";
  off.save();
  off.translate(size / 2, size / 2);
  off.rotate(o.rot);
  const pulse = o.pulse ?? 1;
  if (pulse !== 1) off.scale(pulse, pulse);
  off.drawImage(el, (left - discX) * scale, (top - discY) * scale, dw * scale, dh * scale);
  off.restore();
  // feathered disc edge: solid to 80% of the radius, melting out
  // before the rim so no circular cut line shows against the frame
  const grad = off.createRadialGradient(size / 2, size / 2, size * 0.4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(0,0,0,1)");
  grad.addColorStop(0.8, "rgba(0,0,0,1)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  off.globalCompositeOperation = "destination-in";
  off.fillStyle = grad;
  off.fillRect(0, 0, size, size);
  g.save();
  g.globalAlpha = alpha;
  if (o.comp) g.globalCompositeOperation = o.comp;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(maskCanvas, discX - r, discY - r, size / scale, size / scale);
  g.restore();
  return true;
}
