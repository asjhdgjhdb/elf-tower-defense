// flameFx.ts — true particle fire (round-particle grade,
// restored 2026-12-14 per user: 18:04 那版圆粒子堆叠的特效还行，
// 只是颜色不行；之后火舌拉长/暗烟/减层的改动反而更差，全部撤销。
// 本版形态回到圆粒子堆叠，颜色只从亮黄白略压饱和与亮度、
// 偏深橙红适配哥特月光夜色，不压淡).
//
// Every flame is hundreds of soft round particles, each born,
// rising / streaming / thrown on its own trajectory, curling,
// cooling along a continuous colour ramp and dying — no sliced
// artwork, no elongated tongues, no smoke layer. Everything is
// a pure function of (seed, time): particle parameters come
// from a seeded hash and age from the clock, so the field is
// stable frame to frame while each particle moves on its own.

import { FX_SCALE } from "./engine";

// Every flame subject is staged at the original 1.0x framing; the
// entry points below multiply their size parameter by FX_SCALE so
// the fire keeps its tuned on-screen size at the widened camera
// (engine.ts). Reach geometry never scales: the dragon jet's
// LENGTH is its damage front and stays, only its width grows.

// ---------- seeded hash / palettes ----------

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export type FlamePalette = "fire" | "crimson" | "blue" | "blast" | "whitegold";

type Rgb = [number, number, number];

// Continuous colour ramps, newborn (t=0) → dying (t=1), as RGB
// stops interpolated per particle — never a discrete step.
// Fire: muted amber heart, dark orange body, deep crimson
// shoulders, near-black wine tips. The brightest value in the
// whole system is the amber core; there is no white and no
// saturated yellow to fight the moonlit indigo scene.
const STOPS: Record<FlamePalette, Array<[number, Rgb]>> = {
  fire: [
    [0, [250, 194, 108]],
    [0.2, [242, 136, 52]],
    [0.42, [220, 80, 30]],
    [0.62, [184, 46, 24]],
    [0.82, [126, 28, 20]],
    [1, [68, 16, 16]],
  ],
  // 古龙吐息： deeper crimson than card fire, same amber heart
  crimson: [
    [0, [246, 176, 92]],
    [0.2, [232, 116, 44]],
    [0.42, [204, 64, 28]],
    [0.62, [162, 38, 22]],
    [0.82, [106, 24, 18]],
    [1, [56, 14, 14]],
  ],
  // landing blasts （爆裂火球 / 陨星坠落， reworked 2026-12-14
  // after the user rejected the pillar/crater version as
  // indistinguishable from before): deeper and more saturated
  // than card fire, so hundreds of additively stacked particles
  // stay orange-red instead of blowing out to pale pink-white
  // smoke — that blowout is what made the old landings read as
  // the same faint blob whatever shape they were given.
  blast: [
    [0, [255, 178, 84]],
    [0.22, [244, 112, 38]],
    [0.45, [214, 66, 24]],
    [0.68, [158, 38, 20]],
    [0.86, [104, 24, 18]],
    [1, [58, 14, 14]],
  ],
  // 爆裂火球 (user prompt 2026-12-14): white-gold molten ball —
  // a near-white gold heart cooling through gold and orange to
  // crimson tips. High contrast on purpose; only this card.
  whitegold: [
    [0, [255, 246, 214]],
    [0.18, [255, 214, 110]],
    [0.4, [250, 160, 44]],
    [0.62, [232, 96, 26]],
    [0.82, [178, 44, 22]],
    [1, [96, 20, 18]],
  ],
  // tower wall torches: cold moon-blue flame, equally desaturated
  blue: [
    [0, [204, 226, 242]],
    [0.22, [146, 194, 226]],
    [0.45, [94, 146, 202]],
    [0.65, [60, 102, 166]],
    [0.85, [38, 62, 116]],
    [1, [22, 34, 68]],
  ],
};

function colorAt(palette: FlamePalette, t: number): Rgb {
  const stops = STOPS[palette];
  const x = Math.min(1, Math.max(0, t));
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i]!;
    if (x <= t1) {
      const [t0, c0] = stops[i - 1]!;
      const f = (x - t0) / Math.max(1e-6, t1 - t0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * f),
        Math.round(c0[1] + (c1[1] - c0[1]) * f),
        Math.round(c0[2] + (c1[2] - c0[2]) * f),
      ];
    }
  }
  return stops[stops.length - 1]![1];
}

function rgba(c: Rgb, a: number): string {
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

// ---------- round particle sprites ----------
// One soft round sprite per (palette, colour step): a radial
// gradient, hotter and denser at the centre, cooling and
// thinning to nothing at the rim. Hundreds of these stacked
// additively are the flame — the 18:04 morphology the user
// approved. Fine colour steps (41) keep the ramp continuous.
const SPR = 96;
const COLOR_STEPS = 40;
const spriteCache = new Map<string, HTMLCanvasElement>();

function particleSprite(palette: FlamePalette, step: number): HTMLCanvasElement {
  const key = `${palette}|${step}`;
  const hit = spriteCache.get(key);
  if (hit) return hit;
  const t = step / COLOR_STEPS;
  const c = document.createElement("canvas");
  c.width = SPR;
  c.height = SPR;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(SPR / 2, SPR / 2, 0, SPR / 2, SPR / 2, SPR / 2);
  grad.addColorStop(0, rgba(colorAt(palette, Math.max(0, t - 0.1)), 0.95));
  grad.addColorStop(0.35, rgba(colorAt(palette, t), 0.78));
  grad.addColorStop(0.68, rgba(colorAt(palette, t + 0.14), 0.34));
  grad.addColorStop(1, rgba(colorAt(palette, t + 0.26), 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, SPR, SPR);
  spriteCache.set(key, c);
  return c;
}

// One round flame particle. `u` is life fraction 0→1 (colour
// cools continuously along the ramp). Angle/stretch/variant
// are accepted for call-site compatibility with the emitter
// trajectories but do not deform the particle — round stays
// round, exactly the approved stacking look.
function puff(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  u: number,
  alpha: number,
  palette: FlamePalette,
  heat = 0,
  _angle = -Math.PI / 2,
  _stretch = 2.5,
  _variantSeed = 0,
) {
  void _angle; void _stretch; void _variantSeed;
  if (alpha <= 0.004 || size <= 0.5) return;
  const t = Math.min(1, Math.max(0, 0.05 + u * 0.85 + heat * 0.07));
  const step = Math.round(t * COLOR_STEPS);
  const img = particleSprite(palette, step);
  const d = size * 1.3;
  g.save();
  g.globalAlpha = Math.min(1, alpha);
  g.drawImage(img, x - d / 2, y - d / 2, d, d);
  g.restore();
}

// Per-cycle re-roll: looping emitters seed part of each
// particle's character by its cycle index, so the same slot
// never repeats the same particle twice in a row.
function cycleHash(sd: number, cycle: number, off: number): number {
  return hash(sd + cycle * 3.71 + off * 19.19);
}

// ---------- looping plume: particles rising off a base ----------
// Fire standing on a surface (burning ground, gate base, monster
// on fire, torch). Particles are born across the base ellipse,
// accelerate upward on buoyancy, lean and curl as they climb —
// sway grows with age, so particle tips whip and detach while
// roots stay planted. Spawn x clusters around wandering
// centres (incommensurate sines, never a visible period), and
// every cycle re-rolls height/curl/size/centre.
export function drawFlamePlume(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  opts: {
    width: number;
    height: number;
    time: number;
    seed: number;
    alpha?: number;
    count?: number;
    palette?: FlamePalette;
    lean?: number;
    baseSquash?: number;
    /** staged size verbatim, no FX_SCALE (body-fit flames) */
    raw?: boolean;
  },
) {
  const fs = opts.raw ? 1 : FX_SCALE;
  const {
    time, seed,
    alpha = 1, palette = "fire", baseSquash = 0.16,
  } = opts;
  const width = opts.width * fs;
  const height = opts.height * fs;
  const lean = (opts.lean ?? 0) * fs;
  const count = opts.count ?? Math.max(30, Math.min(180, Math.round(width * 1.0)));
  if (alpha <= 0.01) return;
  const tongues = 3 + Math.floor(hash(seed + 900) * 3);
  const centres: number[] = [];
  for (let t = 0; t < tongues; t++) {
    centres.push(
      (tongues === 1 ? 0 : (t / (tongues - 1) - 0.5) * 0.78) +
        Math.sin(time * (0.53 + hash(seed + t * 3.1) * 0.61) + t * 2.4 + seed) * 0.1 +
        Math.sin(time * (1.31 + hash(seed + t * 5.7) * 0.83) + t * 4.1) * 0.045,
    );
  }
  const particle = (i: number) => {
    const sd = seed + i * 17.31;
    const life = 0.55 + hash(sd + 1) * 0.75;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const age = u * life;
    const centre = centres[Math.floor(cycleHash(sd, cycle, 3) * tongues)] ?? 0;
    const spread = (hash(sd + 4) + hash(sd + 5) - 1) * 0.34;
    const bx = x + (centre + spread) * width;
    const by = y + (hash(sd + 6) - 0.5) * width * baseSquash;
    const riseMul = 0.5 + cycleHash(sd, cycle, 7) * 0.72;
    const rise = height * riseMul * (1 - Math.pow(1 - u, 1.7));
    const curlFreq = 4.6 + cycleHash(sd, cycle, 8) * 3.8;
    const curlPh = sd + cycle * 2.39;
    const curl =
      Math.sin(age * curlFreq + curlPh) * (2 + u * u * width * 0.16) +
      Math.sin(age * 10.3 + curlPh * 2.3) * u * 3.2;
    const px = bx + curl + lean * u * u;
    const py = by - rise;
    const size =
      Math.max(width * (0.14 + hash(sd + 9) * 0.1), height * 0.12) *
      (0.45 + Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.95) *
      (1 - u * 0.38) *
      (0.85 + cycleHash(sd, cycle, 9) * 0.35);
    const a =
      alpha *
      Math.sin(Math.min(1, u * 1.08) * Math.PI) ** 0.7 *
      (0.5 + hash(sd + 10) * 0.5);
    // tilt follows the curl's own motion (kept for trajectory
    // character; the round particle itself is not deformed)
    const tilt =
      Math.cos(age * curlFreq + curlPh) * (0.1 + u * 0.42) +
      (lean / Math.max(24, height)) * u;
    return { sd, u, px, py, size, a, tilt };
  };
  g.save();
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < count; i++) {
    const p = particle(i);
    puff(
      g, p.px, p.py, p.size, p.u, p.a * 0.34, palette, hash(p.sd + 11),
      -Math.PI / 2 + p.tilt, 1.75 + p.u * 1.65, p.sd,
    );
  }
  // root bed: dense orange particles hugging the base
  // so the fire visibly sits ON the surface, not above it
  const rootCount = Math.round(count * 0.4);
  for (let i = 0; i < rootCount; i++) {
    const sd = seed + 4000 + i * 13.73;
    const life = 0.3 + hash(sd + 1) * 0.35;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const px = x + (cycleHash(sd, cycle, 3) - 0.5) * width * 0.92 + Math.sin(time * 5.3 + sd + cycle) * 2.5;
    const py = y + (hash(sd + 4) - 0.5) * width * baseSquash - u * height * 0.16;
    const size = Math.max(width * (0.12 + hash(sd + 5) * 0.08), height * 0.1) * (0.6 + u * 0.7);
    puff(
      g, px, py, size, u * 0.5, alpha * (1 - u) * 0.34, palette, hash(sd + 6) * 0.5,
      -Math.PI / 2 + Math.sin(time * 6.1 + sd) * 0.16, 1.35 + u * 0.7, sd,
    );
  }
  g.restore();
}

// ---------- flame jet: a directed stream (dragon breath) ----------
// Particles are born at the maw with real velocity along the jet
// axis, decelerate on drag, buoy upward as they slow, and roll
// on curl turbulence whose amplitude grows downstream,
// cooling as they travel. Per-cycle re-rolls keep the stream
// from visibly looping.
export function drawFlameJet(
  g: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  opts: {
    angle: number;
    length: number;
    width: number;
    time: number;
    seed: number;
    alpha?: number;
    front?: number;
    palette?: FlamePalette;
    count?: number;
  },
) {
  const {
    angle, length, time, seed,
    alpha = 1, front = 1, palette = "crimson",
  } = opts;
  // width grows with the view; length is the damage front, fixed
  const width = opts.width * FX_SCALE;
  const count = opts.count ?? 520;
  if (alpha <= 0.01 || front <= 0.01 || length < 8) return;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const pxn = -dy;
  const pyn = dx;
  const particle = (pass: 0 | 1, i: number) => {
    const sd = seed + pass * 7000 + i * 19.19;
    const life = 0.85 + hash(sd + 1) * 0.7;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const uRaw = raw - cycle;
    const u = Math.pow(uRaw, 1.55);
    const age = u * life;
    const drag = 1.55;
    const v0 = (length * drag) / (1 - Math.exp(-drag * life));
    const speedVar = 0.72 + cycleHash(sd, cycle, 3) * 0.5;
    const travel = ((v0 * speedVar) / drag) * (1 - Math.exp(-drag * age));
    const reach = travel / length;
    const spreadMul = pass === 0 ? 1 : 0.42;
    const lat0 = (hash(sd + 4) + hash(sd + 5) - 1) * width * 0.035 * spreadMul;
    const latVel = (cycleHash(sd, cycle, 6) + hash(sd + 7) - 1) * width * 1.15 * spreadMul;
    const lat = lat0 + (latVel * (1 - Math.exp(-age * 1.55))) / 1.55;
    const rollAmp = width * 0.2 * Math.min(1, reach * 1.6) * spreadMul;
    const rollPh = age * (4.6 + hash(sd + 8) * 3.2) + sd + cycle * 2.71;
    const rollLat = Math.sin(rollPh) * rollAmp;
    const rollUp = Math.cos(rollPh * 0.92) * rollAmp * 0.55;
    const buoy = -26 * age * age * (0.5 + hash(sd + 9));
    const x = ox + dx * travel + pxn * (lat + rollLat);
    const y = oy + dy * travel + pyn * (lat + rollLat) + rollUp + buoy;
    const sizeMul = pass === 0 ? 1 : 0.62;
    const size =
      (26 * FX_SCALE + reach * width * 0.19) * sizeMul *
      (0.55 + hash(sd + 10) * 0.6) *
      (0.5 + Math.sin(Math.min(1, u * 1.12) * Math.PI) * 0.8) *
      (1 - reach * 0.18);
    const frontFade = Math.min(1, Math.max(0, (front + 0.06 - reach) / 0.14));
    const a =
      alpha * frontFade *
      Math.min(1, 0.4 + u * 5) *
      Math.pow(1 - u, 0.62) *
      (0.42 + hash(sd + 11) * 0.5) *
      (pass === 0 ? 0.3 : 0.32);
    // stream axis, lifted by buoyancy and rolled by the curl
    const axis = angle - reach * 0.22 + Math.cos(rollPh) * 0.24 * Math.min(1, reach * 1.6);
    return { sd, u, reach, x, y, size, a, axis };
  };
  g.save();
  g.globalCompositeOperation = "lighter";
  for (const pass of [0, 1] as const) {
    const n = pass === 0 ? count : Math.round(count * 0.42);
    for (let i = 0; i < n; i++) {
      const p = particle(pass, i);
      if (p.reach > front + 0.06) continue;
      puff(
        g, p.x, p.y, p.size, Math.min(1, p.reach * 1.02 + p.u * 0.22), p.a,
        palette, hash(p.sd + 12) * 0.6, p.axis, 1.8 + p.reach * 1.1, p.sd,
      );
    }
  }
  g.restore();
}

// ---------- flame ball: a burning projectile head ----------
// Particles stream backward off the skin against the velocity
// and lick upward; the core FLOWS front-to-back through the
// ball (born at the leading face, carried through, exiting as
// the trailing stream). The heart is a tight amber cluster.
export function drawFlameBall(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  opts: {
    time: number;
    seed: number;
    alpha?: number;
    angle?: number;
    palette?: FlamePalette;
    count?: number;
  },
) {
  const { time, seed, alpha = 1, angle = 0, palette = "fire" } = opts;
  const count = opts.count ?? 160;
  if (alpha <= 0.01 || r <= 1) return;
  r = r * FX_SCALE;
  const bx = -Math.cos(angle);
  const by = -Math.sin(angle);
  g.save();
  g.globalCompositeOperation = "lighter";
  // detached particles streaming back and up
  for (let i = 0; i < count; i++) {
    const sd = seed + i * 15.47;
    const life = 0.34 + hash(sd + 1) * 0.42;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const age = u * life;
    const a0 = cycleHash(sd, cycle, 3) * Math.PI * 2;
    const skinR = r * (0.55 + hash(sd + 4) * 0.45);
    const sx = cx + Math.cos(a0) * skinR;
    const sy = cy + Math.sin(a0) * skinR * 0.92;
    const stream = r * (1.5 + cycleHash(sd, cycle, 5) * 1.7);
    const curl = Math.sin(age * (9 + hash(sd + 6) * 6) + sd + cycle * 2.13) * r * 0.34 * u;
    const px = sx + bx * stream * u * u + -by * curl + Math.sin(age * 7 + sd * 2) * r * 0.1 * u;
    const py = sy + by * stream * u * u + bx * curl - age * r * 1.15;
    const size = r * (0.5 + hash(sd + 7) * 0.45) * (0.5 + Math.sin(Math.min(1, u * 1.1) * Math.PI) * 0.9) * (1 - u * 0.3);
    const a = alpha * Math.min(1, u * 6) * Math.pow(1 - u, 0.7) * (0.4 + hash(sd + 8) * 0.55);
    puff(
      g, px, py, size, u, a * 0.34, palette, hash(sd + 9),
      Math.atan2(by - 0.55, bx) + Math.cos(age * 9 + sd) * 0.3 * u,
      1.9 + u * 1.6, sd,
    );
  }
  // flowing core: particles born at the leading face, carried
  // backward through the ball on staggered lanes, cooling as
  // they exit — a through-flow, not an orbit
  const coreN = Math.round(count * 0.55);
  for (let i = 0; i < coreN; i++) {
    const sd = seed + 5000 + i * 11.93;
    const life = 0.3 + hash(sd + 1) * 0.3;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const lane = (cycleHash(sd, cycle, 3) - 0.5) * 1.15;
    const along = (0.62 - u * 1.5) * r; // front → back
    const px = cx - bx * along + -by * lane * r * (0.4 + u * 0.6);
    const py = cy - by * along + bx * lane * r * (0.4 + u * 0.6) - u * r * 0.22;
    const size = r * (0.5 + hash(sd + 5) * 0.42) * (0.55 + Math.sin(Math.min(1, u * 1.12) * Math.PI) * 0.75);
    puff(
      g, px, py, size, 0.06 + u * 0.5, alpha * 0.32, palette, hash(sd + 7) * 0.4,
      Math.atan2(by - 0.4, bx) + lane * 0.35, 1.7 + u * 1.3, sd,
    );
  }
  // amber heart: a few bright particles, breathing — the
  // brightest thing in the flame, warm amber, not yellow-white
  const heart = r * (0.8 + Math.sin(time * 9.3 + seed) * 0.07 + Math.sin(time * 23.7 + seed * 2) * 0.03);
  for (let i = 0; i < 7; i++) {
    const sd = seed + 7000 + i * 9.31;
    const lane = (hash(sd) - 0.5) * 0.8;
    puff(
      g,
      cx + -by * lane * r * 0.5 - bx * r * 0.05,
      cy + bx * lane * r * 0.5 - r * 0.08,
      heart * (0.62 + hash(sd + 1) * 0.3), 0.02, alpha * 0.42, palette, 0,
      Math.atan2(by - 0.5, bx) + lane * 0.5, 1.55, sd,
    );
  }
  g.restore();
}

// Wake shed along a projectile's recent path: each past head
// position spawns particles that keep rising, curling and
// cooling where they were shed.
export function drawFlameWake(
  g: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number; age: number }>,
  r: number,
  seed: number,
  alpha = 1,
  palette: FlamePalette = "fire",
) {
  if (alpha <= 0.01) return;
  r = r * FX_SCALE;
  g.save();
  g.globalCompositeOperation = "lighter";
  points.forEach((p, pi) => {
    const life = 0.42;
    if (p.age > life) return;
    const n = 16;
    for (let i = 0; i < n; i++) {
      const sd = seed + pi * 101.7 + i * 13.31;
      const u = Math.min(1, (p.age + hash(sd + 1) * 0.08) / life);
      const drift = p.age * (26 + hash(sd + 2) * 30);
      const px =
        p.x + (hash(sd + 3) - 0.5) * r * 0.9 +
        Math.sin(p.age * 10 + sd) * r * 0.3 * u;
      const py = p.y + (hash(sd + 4) - 0.5) * r * 0.8 - drift;
      const size = r * (0.85 + hash(sd + 5) * 0.6) * (0.55 + u * 0.75) * (1 - u * 0.25);
      const a = alpha * Math.pow(1 - u, 0.8) * (0.3 + hash(sd + 6) * 0.45);
      puff(
        g, px, py, size, u, a * 0.34, palette, hash(sd + 7),
        -Math.PI / 2 + Math.sin(p.age * 10 + sd) * 0.38 * u, 1.8 + u * 1.6, sd,
      );
    }
  });
  g.restore();
}

// ---------- one-shot eruption: impact blast ----------
// bt = seconds since touchdown. Three particle systems on one
// clock, each born at its own beat:
//   dome    — particles thrown up/out on drag+gravity arcs,
//             curling over as gravity wins, cooling to deep red
//   column  — a fountain of flame particles erupting from the
//             crater while the blast is young
//   ground  — particles racing outward along the road ellipse,
//             then standing and dying
export function drawFlameEruption(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  bt: number,
  seed: number,
  opts: { column?: number; palette?: FlamePalette } = {},
) {
  const palette = opts.palette ?? "fire";
  const columnMul = opts.column ?? 1;
  if (bt < 0 || bt > 1.6) return;
  const s = scale * FX_SCALE;
  g.save();
  g.globalCompositeOperation = "lighter";
  // dome: ballistic particle cloud following the arc
  for (let i = 0; i < 185; i++) {
    const sd = seed + i * 19.73;
    const birth = hash(sd + 1) * 0.09;
    const life = 0.5 + hash(sd + 2) * 0.55;
    const age = bt - birth;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const ang = -Math.PI * (0.06 + hash(sd + 3) * 0.88);
    const spd = (90 + hash(sd + 4) * 230) * s;
    const dragK = (1 - Math.exp(-age * 2.1)) / 2.1;
    const px =
      x + Math.cos(ang) * spd * dragK +
      Math.sin(age * (5 + hash(sd + 5) * 4) + sd) * 13 * s * u;
    const py =
      y - 8 * s + Math.sin(ang) * spd * dragK +
      150 * s * age * age -
      34 * s * age * age;
    const size = (22 + hash(sd + 6) * 28) * s * (0.45 + Math.sin(Math.min(1, u * 1.12) * Math.PI) * 1.0) * (1 - u * 0.3);
    const a = Math.min(1, u * 8) * Math.pow(1 - u, 0.72) * (0.4 + hash(sd + 7) * 0.55);
    // velocity direction bends downward as gravity takes over
    const vx = Math.cos(ang) * spd * Math.exp(-age * 2.1);
    const vy = Math.sin(ang) * spd * Math.exp(-age * 2.1) + 232 * s * age;
    puff(
      g, px, py, size, u, a * 0.2, palette, hash(sd + 8),
      Math.atan2(vy - 30 * s, vx), 1.9 + u * 1.5, sd,
    );
  }
  // column: crater fountain, fed while bt is young
  if (columnMul > 0) {
    const feed = Math.max(0, 1 - bt / 0.78);
    for (let i = 0; i < 310; i++) {
      const sd = seed + 3000 + i * 15.91;
      const birth = hash(sd + 1) * 0.5;
      const life = 0.42 + hash(sd + 2) * 0.4;
      const age = bt - birth;
      if (age < 0 || age > life) continue;
      const u = age / life;
      const bx = x + (hash(sd + 3) + hash(sd + 4) - 1) * 52 * s;
      const riseH = (150 + hash(sd + 5) * 150) * s * columnMul * (0.55 + 0.45 * feed + hash(sd + 6) * 0.3);
      const rise = riseH * (1 - Math.pow(1 - u, 1.8));
      const curlFreq = 6.4 + hash(sd + 7) * 4;
      const curl =
        Math.sin(age * curlFreq + sd) * (3 + u * u * 30) * s +
        (hash(sd + 8) - 0.5) * 66 * s * u * u;
      const px = bx + curl;
      const py = y + 8 * s - rise;
      const size = (18 + hash(sd + 9) * 22) * s * (0.5 + Math.sin(Math.min(1, u * 1.1) * Math.PI) * 0.95) * (1 - u * 0.32);
      const a = Math.min(1, u * 7) * Math.pow(1 - u, 0.66) * (0.42 + hash(sd + 10) * 0.52);
      puff(
        g, px, py, size, u * 0.92, a * 0.26, palette, hash(sd + 11) * 0.7,
        -Math.PI / 2 + Math.cos(age * curlFreq + sd) * (0.12 + u * 0.5) + (hash(sd + 8) - 0.5) * u * 0.9,
        1.8 + u * 1.7, sd,
      );
    }
  }
  // ground ring: particles racing out along the road, leaning
  // outward with their travel, then standing and dying
  for (let i = 0; i < 135; i++) {
    const sd = seed + 6000 + i * 13.57;
    const birth = hash(sd + 1) * 0.1;
    const life = 0.55 + hash(sd + 2) * 0.6;
    const age = bt - birth;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const dir = hash(sd + 3) > 0.5 ? 1 : -1;
    const reach = (46 + hash(sd + 4) * 150) * s;
    const travel = reach * (1 - Math.pow(1 - Math.min(1, age / 0.34), 2.2));
    const px = x + dir * travel + Math.sin(age * 8 + sd) * 5 * s * u;
    const py = y + 12 * s + (hash(sd + 5) - 0.42) * 20 * s - u * 26 * s;
    const size = (16 + hash(sd + 6) * 20) * s * (0.5 + Math.sin(Math.min(1, u * 1.1) * Math.PI) * 0.9) * (1 - u * 0.28);
    const a = Math.min(1, u * 7) * Math.pow(1 - u, 0.8) * (0.36 + hash(sd + 7) * 0.5);
    const leanOut = (1 - u) * 0.75; // racing flat, then standing up
    puff(
      g, px, py, size, u, a * 0.24, palette, hash(sd + 8),
      -Math.PI / 2 + dir * leanOut + Math.sin(age * 8 + sd) * 0.2,
      1.8 + u * 1.4, sd,
    );
  }
  g.restore();
}

// ---------- one-shot explosion mass: 爆裂火球's landing ----------
// Reworked 2026-12-14 (user: 上一版落地和没改一样). The thin
// fire pillar read as a faint pink smoke column: additive round
// particles at low alpha blow out to pale pink-white whatever
// shape they are arranged in. This landing is a SOLID explosion
// instead — one heavy fireball mass that bursts open on the
// stones, swells to ~180px wide, rolls upward with its rim
// curling over, then breaks apart. The body is an irregular
// boiling blob filled source-over in saturated orange-red (so
// the colour can never wash to pink), with blast-palette
// particles churning inside it and rolling around its rim for
// texture. bt = seconds since touchdown.
export function drawExplosionMass(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  opts: { bt: number; seed: number; scale?: number },
) {
  const { bt, seed } = opts;
  const s = opts.scale ?? 1;
  if (bt < 0 || bt > 0.9) return;
  const easeOut = (v: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, v)), 3);
  const grow = easeOut(bt / 0.34);
  const rise = easeOut(bt / 0.62);
  const R = (30 + 64 * grow) * s;
  const cx = x;
  const cy = y - 14 * s - 88 * rise * s;
  const env = Math.min(1, bt / 0.045) * (1 - Math.min(1, Math.max(0, (bt - 0.38) / 0.34)));
  if (env <= 0.01) return;

  // solid body: irregular blob whose rim boils as it rises,
  // hottest at the bottom where it feeds off the strike point,
  // cooling to dark red at the crown
  const blob = (rr: number, ox: number, oy: number, squash: number, wobAmp: number, phase: number) => {
    g.beginPath();
    const verts = 38;
    for (let v = 0; v <= verts; v++) {
      const ang = (v / verts) * Math.PI * 2;
      const wob =
        1 +
        Math.sin(ang * 3 + phase + bt * 7.5) * wobAmp +
        Math.sin(ang * 5 - phase * 1.7 + bt * 11) * wobAmp * 0.6 +
        (hash(seed + v * 3.13 + phase * 10) - 0.5) * wobAmp * 1.1;
      const px = cx + ox + Math.cos(ang) * rr * wob;
      const py = cy + oy + Math.sin(ang) * rr * squash * wob;
      if (v === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
  };
  g.save();
  // three nested bodies, alpha falling outward, so the rim
  // feathers into the night instead of ending in a hard edge
  for (const [rr, aMul, wob] of [
    [1.14, 0.34, 0.17],
    [1.0, 0.62, 0.14],
    [0.86, 0.88, 0.11],
  ] as Array<[number, number, number]>) {
    const bodyGrad = g.createLinearGradient(cx, cy - R * rr, cx, cy + R * rr);
    bodyGrad.addColorStop(0, `rgba(110,26,15,${aMul * env})`);
    bodyGrad.addColorStop(0.42, `rgba(184,50,20,${aMul * env})`);
    bodyGrad.addColorStop(0.74, `rgba(228,96,29,${aMul * env})`);
    bodyGrad.addColorStop(1, `rgba(250,152,58,${aMul * env})`);
    g.fillStyle = bodyGrad;
    blob(R * rr, 0, 0, 0.9, wob, seed * 0.01 + rr * 3.1);
    g.fill();
  }
  // hot core low in the mass — deep amber, never pale yellow
  const coreGrad = g.createLinearGradient(cx, cy - R * 0.42, cx, cy + R * 0.68);
  coreGrad.addColorStop(0, `rgba(236,104,32,${0.72 * env})`);
  coreGrad.addColorStop(0.6, `rgba(252,152,56,${0.78 * env})`);
  coreGrad.addColorStop(1, `rgba(255,178,82,${0.8 * env})`);
  g.fillStyle = coreGrad;
  blob(R * 0.48, 0, R * 0.24, 0.82, 0.16, seed * 0.01 + 2.4);
  g.fill();
  g.restore();

  g.save();
  g.globalCompositeOperation = "lighter";
  // churning interior: particles born through the disc, thrown
  // outward on drag while buoyancy lifts them, cooling toward
  // the rim so the edge stays dark red and defined
  for (let i = 0; i < 240; i++) {
    const sd = seed + i * 17.93;
    const birth = hash(sd + 1) * 0.2;
    const life = 0.4 + hash(sd + 2) * 0.36;
    const age = bt - birth;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const ang = hash(sd + 3) * Math.PI * 2;
    const radial = Math.sqrt(hash(sd + 4));
    const sx = x + Math.cos(ang) * radial * 26 * s;
    const sy = y - 14 * s + Math.sin(ang) * radial * 20 * s;
    const vx = Math.cos(ang) * (36 + 168 * radial) * s;
    const vy = Math.sin(ang) * (30 + 92 * radial) * s - (26 + 66 * (1 - radial)) * s;
    const dragK = (1 - Math.exp(-age * 3.1)) / 3.1;
    const px = sx + vx * dragK + Math.sin(age * (6 + hash(sd + 5) * 4) + sd) * 7 * s * u;
    const py = sy + vy * dragK - 52 * s * age * age;
    const size = (17 + hash(sd + 6) * 24) * s * (0.55 + 0.75 * u);
    const a = env * Math.sin(Math.min(1, u * 1.12) * Math.PI) ** 0.8 * 0.18;
    puff(g, px, py, size, 0.12 + u * 0.62 + radial * 0.3, a, "blast", hash(sd + 7) * 0.5);
  }
  // rim rollers: particles riding the mass's edge, the sides
  // curling downward as the crown rolls over (vortex ring)
  for (let i = 0; i < 96; i++) {
    const sd = seed + 6000 + i * 13.37;
    const a0 = hash(sd + 1) * Math.PI * 2;
    const roll = Math.sign(Math.cos(a0) || 1) * bt * 1.05;
    const ang = a0 + roll;
    const rr = R * (0.9 + hash(sd + 2) * 0.2);
    const px = cx + Math.cos(ang) * rr;
    const py = cy + Math.sin(ang) * rr * 0.9;
    const size = (20 + hash(sd + 3) * 19) * s;
    const a = env * 0.19 * (0.55 + hash(sd + 4) * 0.45);
    puff(g, px, py, size, 0.55 + hash(sd + 5) * 0.35, a, "blast", hash(sd + 6) * 0.4);
  }
  g.restore();
}

// ---------- one-shot ground shock front ----------
// The 爆裂火球 shockwave as fire TRAVELLING along the road:
// particles burst out of the strike point low over the stones,
// race outward on drag (fast head, dying tail), lift a little
// as the front passes and settle back onto the road. No drawn
// ellipse ring — the front is where the dense bright particles
// are, and it thins as it spends itself. bt = seconds since
// touchdown; radius = how far the head reaches.
export function drawFlameShockFront(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  opts: {
    radius: number;
    bt: number;
    seed: number;
    alpha?: number;
    palette?: FlamePalette;
  },
) {
  const { radius, bt, seed } = opts;
  const alpha = opts.alpha ?? 1;
  const palette = opts.palette ?? "blast";
  if (bt < 0 || bt > 0.85 || alpha <= 0.01) return;
  g.save();
  g.globalCompositeOperation = "lighter";
  for (let i = 0; i < 210; i++) {
    const sd = seed + i * 15.23;
    const birth = hash(sd + 1) * 0.09;
    const life = 0.3 + hash(sd + 2) * 0.26;
    const age = bt - birth;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const dir = hash(sd + 3) > 0.5 ? 1 : -1;
    // reach distribution leans outward so the head stays dense
    const reach = radius * (0.14 + Math.pow(hash(sd + 4), 0.85) * 0.86);
    const travel = reach * (1 - Math.pow(1 - Math.min(1, age / 0.32), 2.6));
    // low rolling lift: highest just behind the racing head,
    // settling onto the stones as the particle dies
    const liftH = (9 + hash(sd + 5) * 30) * (1 - (reach / radius) * 0.45);
    const lift = Math.sin(Math.min(1, age / 0.3) * Math.PI) * liftH * (1 - u * 0.45);
    const px = x + dir * (14 + travel) + Math.sin(age * 9 + sd) * 4 * u;
    const py = y + 14 + (hash(sd + 6) - 0.42) * 15 - lift;
    const size = (17 + hash(sd + 7) * 16) * (0.55 + Math.sin(Math.min(1, u * 1.1) * Math.PI) * 0.8) * (1 - u * 0.3);
    const headBoost = reach > radius * 0.78 ? 1.2 : 1;
    const a = alpha * Math.min(1, u * 9) * Math.pow(1 - u, 0.85) * 0.12 * headBoost;
    puff(g, px, py, size, 0.12 + u * 0.8, a, palette, hash(sd + 8) * 0.6);
  }
  g.restore();
}

// ---------- 陨星坠落专用：入场火焰鞘 ----------
// Not the generic flame ball the fireball cards ride. A meteor
// at speed wears a SHEATH: a compressed bow-shock cap of
// white-amber particles piled on its leading face, and streamers
// torn off the skin that race backward along the body, widening
// into a cone and curling as they cool. `speed` (0→1 over the
// fall) stretches the cone and brightens the cap, so the sheath
// visibly tightens and lengthens as gravity takes the rock.
export function drawMeteorSheath(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  opts: {
    time: number;
    seed: number;
    alpha?: number;
    angle: number;
    speed: number;
  },
) {
  const { time, seed, angle, speed } = opts;
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0.01 || r <= 1) return;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const pxn = -dy;
  const pyn = dx;
  g.save();
  g.globalCompositeOperation = "lighter";
  // streamers: born on the skin (biased to the flanks), dragged
  // backward faster than the body, spreading into a widening
  // cone whose length grows with speed
  const coneLen = r * (2.6 + speed * 3.4);
  for (let i = 0; i < 210; i++) {
    const sd = seed + i * 15.47;
    const life = 0.3 + hash(sd + 1) * 0.34;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const age = u * life;
    // birth angle around the body: flanks and back, never the
    // dead-front cap (that is the bow shock's territory)
    const side = cycleHash(sd, cycle, 3) > 0.5 ? 1 : -1;
    const flank = 0.55 + cycleHash(sd, cycle, 4) * 1.5; // rad from nose
    const a0 = angle + side * flank;
    const skinR = r * (0.82 + hash(sd + 5) * 0.3);
    const sx = cx + Math.cos(a0) * skinR;
    const sy = cy + Math.sin(a0) * skinR;
    const back = coneLen * (0.45 + cycleHash(sd, cycle, 6) * 0.75) * Math.pow(u, 1.25);
    const spread = side * r * (0.25 + u * (0.9 + speed * 0.7)) * (0.4 + hash(sd + 7) * 0.8);
    const curl = Math.sin(age * (11 + hash(sd + 8) * 7) + sd + cycle * 2.31) * r * 0.3 * u;
    const px = sx - dx * back + pxn * (spread + curl);
    const py = sy - dy * back + pyn * (spread + curl) - age * r * 0.55;
    const size = r * (0.42 + hash(sd + 9) * 0.4) * (0.5 + Math.sin(Math.min(1, u * 1.12) * Math.PI) * 0.95) * (1 - u * 0.34);
    const a = alpha * Math.min(1, u * 7) * Math.pow(1 - u, 0.68) * (0.42 + hash(sd + 10) * 0.55);
    puff(g, px, py, size, u, a * 0.36, "blast", hash(sd + 11));
  }
  // bow-shock cap: compressed bright particles riding just off
  // the leading face, densest at the nose, jittering on the
  // airflow; brighter and tighter as speed builds
  for (let i = 0; i < 64; i++) {
    const sd = seed + 9000 + i * 11.31;
    const life = 0.16 + hash(sd + 1) * 0.2;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const off = (cycleHash(sd, cycle, 3) + hash(sd + 4) - 1) * 1.12; // rad from nose
    const capR = r * (1.02 + Math.abs(off) * 0.34 + u * 0.5) * (1.12 - speed * 0.14);
    const a0 = angle + off;
    const px = cx + Math.cos(a0) * capR + Math.sin(time * 31 + sd) * 1.6;
    const py = cy + Math.sin(a0) * capR + Math.cos(time * 27 + sd * 1.3) * 1.6;
    const size = r * (0.3 + hash(sd + 5) * 0.26) * (1 - Math.abs(off) * 0.32);
    const a = alpha * (0.34 + speed * 0.3) * (1 - Math.abs(off) * 0.55) * Math.sin(Math.min(1, u * 1.15) * Math.PI);
    puff(g, px, py, size, u * 0.3, a, "blast", hash(sd + 6) * 0.3);
  }
  // nose heart: the hottest point of the whole fall, a tight
  // amber cluster pressed against the leading face
  const heart = r * (0.66 + speed * 0.3 + Math.sin(time * 17.3 + seed) * 0.05);
  for (let i = 0; i < 8; i++) {
    const sd = seed + 12000 + i * 9.17;
    const lane = (hash(sd) - 0.5) * 0.85;
    puff(
      g,
      cx + dx * r * 0.72 + pxn * lane * r * 0.62,
      cy + dy * r * 0.72 + pyn * lane * r * 0.62,
      heart * (0.6 + hash(sd + 1) * 0.34), 0.02, alpha * (0.4 + speed * 0.22), "blast", 0,
    );
  }
  g.restore();
}

// ---------- 陨星坠落专用：长尾迹 ----------
// Flame and embers shed along the rock's recent path. Unlike
// the fireball wake (a short round puff trail), the meteor's
// trail TAPERS: fat and bright at the rock, thinning and
// cooling to deep red far behind, with spark streaks still
// carrying the fall's direction. Points carry their age and
// the tangent angle where they were shed.
export function drawMeteorTrail(
  g: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number; age: number; ang: number }>,
  r: number,
  seed: number,
  alpha = 1,
) {
  if (alpha <= 0.01 || points.length === 0) return;
  const maxAge = Math.max(0.01, points[points.length - 1]!.age);
  g.save();
  g.globalCompositeOperation = "lighter";
  points.forEach((p, pi) => {
    const taper = 1 - (p.age / maxAge) * 0.62;
    const n = Math.max(6, Math.round(22 * taper));
    for (let i = 0; i < n; i++) {
      const sd = seed + pi * 101.7 + i * 13.31;
      const u = Math.min(1, p.age / 0.85 + hash(sd + 1) * 0.1);
      const perp = (hash(sd + 2) + hash(sd + 3) - 1) * r * 0.62 * taper;
      const along = (hash(sd + 8) - 0.5) * r * 1.9; // fill between shed points
      const px =
        p.x + Math.cos(p.ang) * along - Math.sin(p.ang) * perp +
        Math.sin(p.age * 9 + sd) * r * 0.34 * u;
      const py =
        p.y + Math.sin(p.ang) * along + Math.cos(p.ang) * perp -
        p.age * (30 + hash(sd + 4) * 34); // shed flame keeps rising
      const size = r * (1.3 + hash(sd + 5) * 0.8) * (0.45 + taper * 0.75) * (0.6 + u * 0.65) * (1 - u * 0.28);
      const a = alpha * Math.pow(1 - u, 0.85) * (0.3 + hash(sd + 6) * 0.48) * taper;
      puff(g, px, py, size, u, a * 0.26, "blast", hash(sd + 7));
    }
    // spark streaks: molten grains still flying the fall line,
    // drawn as short strokes along the tangent, cooling with age
    for (let i = 0; i < 3; i++) {
      const sd = seed + 5000 + pi * 61.3 + i * 17.9;
      const u = Math.min(1, p.age / 0.7);
      const perp = (hash(sd + 1) - 0.5) * r * 1.5 * taper;
      const sx = p.x - Math.sin(p.ang) * perp;
      const sy = p.y + Math.cos(p.ang) * perp - p.age * 22;
      const len = (10 + hash(sd + 2) * 16) * taper;
      const c = colorAt("blast", 0.15 + u * 0.7);
      g.strokeStyle = rgba(c, alpha * (1 - u) * 0.75);
      g.lineWidth = 1.4 + hash(sd + 3) * 1.2;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(sx, sy);
      g.lineTo(sx - Math.cos(p.ang) * len, sy - Math.sin(p.ang) * len);
      g.stroke();
    }
  });
  g.restore();
}

// ---------- 陨星坠落专用：砸地冲击波 ----------
// The ground shock of a rock hitting stone — NOT the fireball's
// flame front. Two pressure rings race outward squashed to the
// road's perspective: a hard bright leading edge, a dusty band
// behind it, and radial ground streaks tearing out ahead.
// bt = seconds since impact.
export function drawMeteorShockwave(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  opts: { bt: number; seed: number; scale?: number },
) {
  const { bt, seed } = opts;
  const s = opts.scale ?? 1;
  if (bt < 0 || bt > 0.85) return;
  const cy = y + 16;
  const easeOut = (v: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, v)), 2.0);
  const rings: Array<{ delay: number; dur: number; reach: number; strength: number }> = [
    { delay: 0, dur: 0.64, reach: 330, strength: 1 },
    { delay: 0.12, dur: 0.62, reach: 240, strength: 0.62 },
  ];
  // radial ground streaks tearing out under the rings
  g.save();
  g.globalCompositeOperation = "lighter";
  g.lineCap = "round";
  for (let i = 0; i < 30; i++) {
    const sd = seed + i * 13.97;
    const side = hash(sd) > 0.5 ? 1 : -1;
    const len = (90 + Math.pow(hash(sd + 1), 1.3) * 250) * s * easeOut(bt / 0.34);
    const yOff = (hash(sd + 2) - 0.5) * 46 * s;
    const a = 0.34 * Math.max(0, 1 - bt / 0.62) * (0.5 + hash(sd + 3) * 0.5);
    if (a <= 0.01 || len < 6) continue;
    const c = colorAt("blast", 0.25 + bt * 0.8);
    g.strokeStyle = rgba(c, a);
    g.lineWidth = 1.2 + hash(sd + 4) * 2.2;
    g.beginPath();
    g.moveTo(x + side * 18 * s, cy + yOff * 0.3);
    g.lineTo(x + side * len, cy + yOff);
    g.stroke();
  }
  g.restore();
  for (const ring of rings) {
    const lp = (bt - ring.delay) / ring.dur;
    if (lp <= 0 || lp >= 1) continue;
    const R = (26 + ring.reach * easeOut(lp)) * s;
    const fade = Math.pow(1 - lp, 1.35) * ring.strength;
    // dusty pressure band behind the leading edge: stacked
    // squashed ellipse strokes, widest and faintest at the back
    g.save();
    for (const [back, wdt, aMul, col] of [
      [52, 30, 0.09, "122,104,86"],
      [30, 20, 0.14, "140,114,90"],
      [14, 12, 0.2, "164,124,88"],
    ] as Array<[number, number, number, string]>) {
      const rr = Math.max(6, R - back * s * (0.4 + lp));
      g.lineWidth = wdt * s * (0.5 + lp * 0.8);
      const bandSegs = 30;
      for (let i = 0; i < bandSegs; i++) {
        const sd = seed + back * 31 + i * 11.17;
        if (hash(sd) < 0.3) continue;
        g.strokeStyle = `rgba(${col},${aMul * fade * (0.45 + hash(sd + 1) * 0.75)})`;
        g.beginPath();
        g.ellipse(x, cy, rr * (0.99 + hash(sd + 2) * 0.02), rr * 0.3, 0, (i / bandSegs) * Math.PI * 2, ((i + 0.85) / bandSegs) * Math.PI * 2);
        g.stroke();
      }
    }
    // the leading edge itself: a hard bright line of pressure,
    // hottest where it faces the camera (front arc)
    g.globalCompositeOperation = "lighter";
    // broken front: seeded arc segments with gaps and varying
    // heat, so the edge reads as a pressure front tearing over
    // uneven stone, never a drawn ellipse outline
    const segs = 42;
    for (let i = 0; i < segs; i++) {
      const sd = seed + ring.delay * 3000 + i * 7.93;
      if (hash(sd) < 0.34) continue;
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 0.82) / segs) * Math.PI * 2;
      const frontBoost = 0.55 + Math.max(0, Math.sin(a0)) * 0.75;
      const heat = 0.5 + hash(sd + 1) * 0.5;
      g.strokeStyle = `rgba(244,150,70,${0.42 * fade * frontBoost * heat})`;
      g.lineWidth = (2.6 + hash(sd + 2) * 3.4) * s;
      g.beginPath();
      g.ellipse(x, cy, R * (0.985 + hash(sd + 3) * 0.03), R * 0.3 * (0.985 + hash(sd + 3) * 0.03), 0, a0, a1);
      g.stroke();
      if (Math.sin(a0) > 0.25) {
        g.strokeStyle = `rgba(255,206,130,${0.5 * fade * heat})`;
        g.lineWidth = 1.7 * s;
        g.beginPath();
        g.ellipse(x, cy, R, R * 0.3, 0, a0, a1);
        g.stroke();
      }
    }
    g.restore();
    // dust grains riding the front, kicked up as it passes
    g.save();
    for (let i = 0; i < 46; i++) {
      const sd = seed + ring.delay * 1000 + i * 17.53;
      const ang = hash(sd) * Math.PI * 2;
      const rr = R * (0.94 + hash(sd + 1) * 0.1);
      const px = x + Math.cos(ang) * rr;
      const lift = Math.sin(Math.min(1, lp * 1.6) * Math.PI) * (6 + hash(sd + 2) * 20) * s;
      const py = cy + Math.sin(ang) * rr * 0.3 - lift * (0.4 + Math.abs(Math.sin(ang)) * 0.6);
      const pw = (10 + hash(sd + 3) * 19) * s * (0.6 + lp);
      const a = 0.3 * fade * (0.5 + hash(sd + 4) * 0.5);
      if (a <= 0.008) continue;
      const dg = g.createRadialGradient(px, py, 0.5, px, py, pw);
      dg.addColorStop(0, `rgba(158,140,120,${a})`);
      dg.addColorStop(1, "rgba(120,104,90,0)");
      g.fillStyle = dg;
      g.beginPath();
      g.ellipse(px, py, pw, pw * 0.42, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
}

// ---------- 陨星坠落专用：岩浆喷泉 ----------
// Molten rock thrown out of the crater on true gravity
// parabolas, in three bodies on one clock:
//   column  — a solid tapered core of melt standing in the pit
//             while the blast is young, pulsing as it feeds
//   jets    — wide flame streams up the middle, spurt-fed:
//             strong at first, then weakening pulses
//   drops   — big elongated molten droplets in a crown ring,
//             trailed along their arcs, splashing where they
//             land back in the pit
// bt = seconds since impact; the fountain spends itself by
// ~1.45 s and hands the ground to the lava pool.
export function drawLavaFountain(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  opts: { bt: number; seed: number; scale?: number },
) {
  const { bt, seed } = opts;
  const s = opts.scale ?? 1;
  if (bt < 0 || bt > 1.5) return;
  const GRAV = 760 * s;
  const feed = Math.max(0, 1 - Math.max(0, bt - 0.42) / 0.85);
  // solid molten column core: saturated source-over body so the
  // fountain has a spine, not just sparkles; height pulses with
  // the spurts and collapses as the feed dies
  const colEnv = Math.min(1, bt / 0.1) * Math.max(0, 1 - Math.max(0, bt - 0.5) / 0.55);
  if (colEnv > 0.02) {
    const spurt = 0.82 + 0.18 * Math.sin(bt * 21 + seed) + 0.1 * Math.sin(bt * 37);
    const colH = 112 * s * colEnv * spurt * (0.45 + 0.55 * feed + 0.25);
    const baseW = 44 * s * (0.7 + 0.3 * colEnv);
    g.save();
    for (const [wMul, aMul] of [
      [1.25, 0.32],
      [1.0, 0.55],
      [0.72, 0.8],
    ] as Array<[number, number]>) {
      const grad = g.createLinearGradient(x, y + 14 * s, x, y + 14 * s - colH);
      grad.addColorStop(0, `rgba(255,178,82,${aMul * colEnv})`);
      grad.addColorStop(0.35, `rgba(238,112,36,${aMul * colEnv})`);
      grad.addColorStop(0.72, `rgba(196,64,26,${aMul * colEnv})`);
      grad.addColorStop(1, `rgba(128,32,20,${aMul * colEnv * 0.7})`);
      g.fillStyle = grad;
      g.beginPath();
      const w = baseW * wMul;
      g.moveTo(x - w, y + 16 * s);
      // boiling rim: seeded wobble up both sides to a rounded crown
      const steps = 9;
      for (let i = 1; i <= steps; i++) {
        const f = i / steps;
        const wob = Math.sin(f * 11 + bt * 19 + seed + wMul * 4) * 13 * s * f + Math.sin(f * 23 - bt * 27) * 6 * s * f;
        const half = w * (1 - f * 0.74) * (1 + Math.sin(f * Math.PI) * 0.14) * (1 - Math.sin(f * Math.PI * 2 + bt * 9) * 0.14);
        g.lineTo(x - half + wob, y + 16 * s - colH * f);
      }
      for (let i = steps; i >= 1; i--) {
        const f = i / steps;
        const wob = Math.sin(f * 10 - bt * 17 + seed * 1.7 + wMul * 3) * 13 * s * f + Math.sin(f * 21 + bt * 24) * 6 * s * f;
        const half = w * (1 - f * 0.74) * (1 + Math.sin(f * Math.PI) * 0.14) * (1 - Math.sin(f * Math.PI * 2 + bt * 9) * 0.14);
        g.lineTo(x + half + wob, y + 16 * s - colH * f);
      }
      g.closePath();
      g.fill();
    }
    g.restore();
  }
  g.save();
  g.globalCompositeOperation = "lighter";
  // impact ejecta: material thrown out in the first instants,
  // already high by bt 0.06 so the landing frame itself bursts
  for (let i = 0; i < 110; i++) {
    const sd = seed + 9000 + i * 14.53;
    const birth = hash(sd + 1) * 0.035;
    const age = bt - birth;
    const life = 0.42 + hash(sd + 2) * 0.3;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const side = hash(sd + 3) > 0.5 ? 1 : -1;
    const vx = side * (30 + Math.pow(hash(sd + 4), 1.4) * 225) * s;
    const vy = -(520 + hash(sd + 5) * 340) * s;
    const px = x + vx * age;
    const py = y + 8 * s + vy * age + 0.5 * GRAV * age * age;
    if (py > y + 26 * s) continue;
    const size = (15 + hash(sd + 6) * 17) * s * (0.55 + 0.65 * u);
    const a = Math.sin(Math.min(1, u * 1.12) * Math.PI) ** 0.8 * 0.11;
    puff(g, px, py, size, 0.2 + u * 0.62, a, "blast", hash(sd + 7) * 0.5);
  }
  // central jets: spurt-fed flame streams; birth times cluster
  // early and thin out, so the fountain visibly weakens
  for (let i = 0; i < 185; i++) {
    const sd = seed + i * 16.41;
    const birth = Math.pow(hash(sd + 1), 1.7) * 0.95;
    const life = 0.5 + hash(sd + 2) * 0.34;
    const age = bt - birth;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const strength = 1 - birth * 0.55; // later spurts are weaker
    const vx = (hash(sd + 3) + hash(sd + 4) - 1) * 95 * s * strength;
    const vy = -(330 + hash(sd + 5) * 240) * s * strength;
    const px = x + vx * age + Math.sin(age * 8 + sd) * 4 * s;
    const py = y + 10 * s + vy * age + 0.5 * GRAV * age * age;
    if (py > y + 26 * s) continue;
    const size = (19 + hash(sd + 6) * 21) * s * (0.6 + 0.6 * u) * (0.6 + 0.4 * strength);
    const a = Math.sin(Math.min(1, u * 1.1) * Math.PI) ** 0.8 * 0.085;
    puff(g, px, py, size, 0.22 + u * 0.66, a, "blast", hash(sd + 7) * 0.5);
  }
  // crown droplets: elongated molten drops on gravity arcs,
  // stretched along their velocity, trailed, splashing on landing
  for (let i = 0; i < 104; i++) {
    const sd = seed + 5000 + i * 12.97;
    const birth = Math.pow(hash(sd + 1), 2.0) * 0.58;
    const side = hash(sd + 3) > 0.5 ? 1 : -1;
    const vx = side * (30 + Math.pow(hash(sd + 4), 1.3) * 172) * s * (1 - birth * 0.4);
    const vy = -(270 + hash(sd + 5) * 265) * s * (1 - birth * 0.35);
    const age = bt - birth;
    if (age < 0) continue;
    // landing: solve y + 10s + vy*t + ½G t² = y + 18s
    const disc = vy * vy + 2 * GRAV * 8 * s;
    const tLand = (-vy + Math.sqrt(disc)) / GRAV;
    const dropR = (3.4 + hash(sd + 6) * 3.8) * s;
    if (age <= tLand) {
      const u = age / tLand;
      for (let tIdx = 2; tIdx >= 0; tIdx--) {
        const ta = age - tIdx * 0.03;
        if (ta < 0) continue;
        const px = x + vx * ta;
        const py = y + 10 * s + vy * ta + 0.5 * GRAV * ta * ta;
        const velAng = Math.atan2(vy + GRAV * ta, vx);
        const stretch = 1.12 + Math.min(0.8, Math.abs(vy + GRAV * ta) / (420 * s));
        const c = colorAt("blast", 0.2 + u * 0.44);
        const a = (tIdx === 0 ? 0.92 : tIdx === 1 ? 0.4 : 0.18) * Math.min(1, age * 14);
        g.save();
        g.translate(px, py);
        g.rotate(velAng);
        g.fillStyle = rgba(c, a);
        g.beginPath();
        g.ellipse(0, 0, dropR * stretch * (1 - tIdx * 0.24), dropR * 0.78 * (1 - tIdx * 0.24), 0, 0, Math.PI * 2);
        g.fill();
        if (tIdx === 0) {
          // hot heart of the drop
          g.fillStyle = `rgba(255,186,100,${0.5 * Math.min(1, age * 14)})`;
          g.beginPath();
          g.ellipse(dropR * 0.3, 0, dropR * 0.44, dropR * 0.3, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
      }
    } else if (age - tLand < 0.16) {
      // splash where the drop lands back: a flat ring and three
      // mini-drops hopping off the melt surface
      const sp = (age - tLand) / 0.16;
      const lx = x + vx * tLand;
      const ly = y + 18 * s;
      const c = colorAt("blast", 0.45 + sp * 0.3);
      g.strokeStyle = rgba(c, 0.65 * (1 - sp));
      g.lineWidth = 1.8 * s;
      g.beginPath();
      g.ellipse(lx, ly, dropR * (1 + sp * 2.6), dropR * (1 + sp * 2.6) * 0.36, 0, 0, Math.PI * 2);
      g.stroke();
      for (let j = 0; j < 3; j++) {
        const jsd = sd + j * 7.31;
        const jvx = (hash(jsd) - 0.5) * 90 * s;
        const jvy = -(46 + hash(jsd + 1) * 60) * s;
        const ja = (age - tLand) * 1.0;
        const jx = lx + jvx * ja;
        const jy = ly + jvy * ja + 0.5 * GRAV * ja * ja;
        if (jy > ly + 4) continue;
        g.fillStyle = rgba(c, 0.8 * (1 - sp));
        g.beginPath();
        g.arc(jx, jy, dropR * 0.34, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  g.restore();
}

// ---------- 爆裂火球专用：真火焰舌系统 (2026-12-15) ----------
// User: 释放时是个贴图飞来飞去 / 能做出火焰那种流动感吗 —
// 飞行与落地都要真火焰流动：火舌拉长撕裂、湍流翻滚、余烬，
// 不要贴图平移、不要圆光斑棉花感、不要切割左右移；颜色贴合
// 哥特月光：深绯红、暗橙、金芯。
//
// Nothing here is artwork. Every visible flame body is a bundle
// of individual TONGUES: tapered ribbons rooted inside the mass,
// each born, stretching longer and thinner, its spine whipped by
// two travelling turbulence modes, necking down past mid-life
// until the tip TEARS OFF and drifts away cooling as a fragment,
// then dying. The silhouette is never the same twice because no
// two tongues share a phase, curl or lifetime — that is the flow.
// Colour runs gold at the root through dark orange to deep
// crimson and wine at the tip; there is no white and no pale
// yellow to fight the indigo night.

const TRUE_STOPS: Array<[number, Rgb]> = [
  [0, [255, 190, 92]],
  [0.18, [240, 128, 44]],
  [0.38, [210, 76, 24]],
  [0.58, [170, 42, 18]],
  [0.78, [118, 25, 16]],
  [1, [64, 13, 13]],
];

function trueColor(t: number): Rgb {
  const x = Math.min(1, Math.max(0, t));
  for (let i = 1; i < TRUE_STOPS.length; i++) {
    const [t1, c1] = TRUE_STOPS[i]!;
    if (x <= t1) {
      const [t0, c0] = TRUE_STOPS[i - 1]!;
      const f = (x - t0) / Math.max(1e-6, t1 - t0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * f),
        Math.round(c0[1] + (c1[1] - c0[1]) * f),
        Math.round(c0[2] + (c1[2] - c0[2]) * f),
      ];
    }
  }
  return TRUE_STOPS[TRUE_STOPS.length - 1]![1];
}

function smooth01f(v: number): number {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
}

interface Tongue {
  x: number;
  y: number;
  ang: number; // direction the tongue streams
  len: number;
  wid: number;
  curl: number; // signed bend, fraction of length
  phase: number;
  u: number; // life fraction: grows, stretches, necks, tears
  heat: number; // 0 gold core .. 1 deep crimson outer
  alpha: number;
  seed: number;
}

// One tongue: a tapered ribbon along a turbulence-whipped spine.
// Past mid-life the ribbon necks down at a seeded point and the
// tip fragment pulls away along the stream — the tear that makes
// real flame read as flowing matter instead of a waving shape.
// Drawn in nested widths (wide faint crimson sheath → narrow hot
// core → gold filament) so the edge melts without ever becoming
// a soft round blob: every layer keeps the sharp tapered tip.
function drawTongue(g: CanvasRenderingContext2D, tg: Tongue, time: number) {
  if (tg.alpha <= 0.004 || tg.len < 3 || tg.wid < 0.6) return;
  const dx = Math.cos(tg.ang);
  const dy = Math.sin(tg.ang);
  const pxn = -dy;
  const pyn = dx;
  const neckS = 0.52 + hash(tg.seed + 31) * 0.2;
  const tear = smooth01f((tg.u - 0.46) / 0.36);
  const SEGS = 16;
  const pts: Array<{ x: number; y: number; w: number }> = [];
  for (let i = 0; i <= SEGS; i++) {
    const s = i / SEGS;
    // fragment past the neck pulls away as the tear opens
    const gap =
      tear * tg.len * 0.17 * Math.pow(Math.max(0, (s - neckS) / (1 - neckS)), 1.4);
    const along = tg.len * s + gap;
    // spine: steady curl (vortex bend) + two travelling
    // turbulence modes whose amplitude grows toward the tip, so
    // roots stay planted while tips whip and roll
    const bend = tg.curl * tg.len * 0.4 * s * s;
    const turb =
      (Math.sin(s * 4.3 - time * 10.6 + tg.phase) * 0.09 +
        Math.sin(s * 8.9 - time * 17.3 + tg.phase * 1.73) * 0.045) *
      tg.len *
      Math.pow(s, 1.35);
    const off = bend + turb;
    // width: fat through the first third, tapering to a point;
    // pinched almost shut at the neck while tearing
    let prof = Math.pow(Math.sin(Math.PI * (0.1 + 0.9 * s)), 0.72);
    const neckD = (s - neckS) / 0.065;
    prof *= 1 - 0.9 * tear * Math.exp(-neckD * neckD);
    if (s > neckS) prof *= 1 - 0.38 * tear;
    pts.push({
      x: tg.x + dx * along + pxn * off,
      y: tg.y + dy * along + pyn * off,
      w: tg.wid * prof,
    });
  }
  const tip = pts[SEGS]!;
  const layers: Array<[number, number, number]> = [
    // [widthMul, alphaMul, heatShift]
    [1.72, 0.07, 0.22],
    [1.3, 0.14, 0.1],
    [1.0, 0.34, 0],
    [0.58, 0.42, -0.2],
  ];
  for (const [wMul, aMul, heatShift] of layers) {
    const h0 = Math.min(1, Math.max(0, tg.heat * 0.62 + heatShift));
    const grad = g.createLinearGradient(tg.x, tg.y, tip.x, tip.y);
    grad.addColorStop(0, rgba(trueColor(h0), tg.alpha * aMul));
    grad.addColorStop(0.42, rgba(trueColor(h0 + 0.3), tg.alpha * aMul * 0.92));
    grad.addColorStop(0.74, rgba(trueColor(h0 + 0.52), tg.alpha * aMul * 0.62));
    grad.addColorStop(1, rgba(trueColor(1), 0));
    g.fillStyle = grad;
    g.beginPath();
    for (let i = 0; i <= SEGS; i++) {
      const p = pts[i]!;
      const hw = (p.w * wMul) / 2;
      const lx = p.x + pxn * hw;
      const ly = p.y + pyn * hw;
      if (i === 0) g.moveTo(lx, ly);
      else g.lineTo(lx, ly);
    }
    for (let i = SEGS; i >= 0; i--) {
      const p = pts[i]!;
      const hw = (p.w * wMul) / 2;
      g.lineTo(p.x - pxn * hw, p.y - pyn * hw);
    }
    g.closePath();
    g.fill();
  }
  // gold filament riding the spine of hot tongues — the bright
  // thread inside the flame, broken where the neck tears
  if (tg.heat < 0.6) {
    g.lineCap = "round";
    for (let i = 0; i < SEGS; i++) {
      const s = i / SEGS;
      if (tear > 0.25 && Math.abs(s - neckS) < 0.09) continue;
      const p0 = pts[i]!;
      const p1 = pts[i + 1]!;
      g.strokeStyle = rgba(
        trueColor(Math.max(0, tg.heat * 0.4 - 0.08 + s * 0.34)),
        tg.alpha * 0.32 * (1 - s) * (1 - tg.heat),
      );
      g.lineWidth = Math.max(0.7, tg.wid * 0.17 * (1 - s * 0.85));
      g.beginPath();
      g.moveTo(p0.x, p0.y);
      g.lineTo(p1.x, p1.y);
      g.stroke();
    }
  }
}

// An ember: a molten grain drawn as a short streak along its own
// velocity, cooling gold → crimson over its life. Never a dot
// cloud — direction is what sells the motion.
function emberStreak(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  vx: number,
  vy: number,
  u: number,
  alpha: number,
  width: number,
) {
  const spd = Math.hypot(vx, vy);
  if (alpha <= 0.004 || spd < 4) return;
  const len = Math.min(15, 4 + spd * 0.028);
  const ux = vx / spd;
  const uy = vy / spd;
  g.strokeStyle = rgba(trueColor(0.08 + u * 0.72), alpha);
  g.lineWidth = width;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x - ux * len, y - uy * len);
  g.stroke();
  g.fillStyle = rgba(trueColor(Math.max(0, u * 0.5 - 0.04)), Math.min(1, alpha * 1.15));
  g.beginPath();
  g.arc(x, y, width * 0.55, 0, Math.PI * 2);
  g.fill();
}

// ---------- 爆裂火球飞行：真火焰球 ----------
// A molten core that BOILS (its rim is noise, never a circle),
// wrapped in tongues streaming backward against the velocity and
// licking up on buoyancy; the interior flows front-to-back on
// staggered lanes; tips tear off and trail as fragments; embers
// shed backward. `swirl` bends every tongue tangentially while
// the ball condenses inside the fire array; `stretch` elongates
// the core along the velocity at launch and in the dive.
export function drawTrueFlameBall(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  opts: {
    time: number;
    seed: number;
    alpha?: number;
    angle: number;
    swirl?: number;
    stretch?: number;
  },
) {
  const { time, seed, angle } = opts;
  const alpha = opts.alpha ?? 1;
  const swirl = opts.swirl ?? 0;
  const stretch = opts.stretch ?? 1;
  if (alpha <= 0.01 || r <= 1) return;
  r = r * FX_SCALE;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  // tail streams backward and buoyantly up
  let tx = -dx;
  let ty = -dy - 0.42;
  const tl = Math.hypot(tx, ty) || 1;
  tx /= tl;
  ty /= tl;
  const tailAng = Math.atan2(ty, tx);

  const tongues: Tongue[] = [];
  // outer stream: rooted around the back hemisphere (a few lick
  // around the flanks and front), streaming into the tail
  for (let i = 0; i < 118; i++) {
    const sd = seed + i * 15.47;
    const life = 0.3 + hash(sd + 1) * 0.38;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const flank = i % 3 === 0;
    const rootSpread = flank ? 3.5 : 1.85;
    const rootAng =
      tailAng + (cycleHash(sd, cycle, 3) - 0.5) * rootSpread + swirl * 0.7;
    const rootR = r * (0.42 + hash(sd + 4) * 0.34);
    const rx = cx + Math.cos(rootAng) * rootR * stretch;
    const ry = cy + Math.sin(rootAng) * rootR;
    // stream direction blends the root's outward normal into the
    // tail, plus tangential swirl while condensing
    let sxv = Math.cos(rootAng) * 0.55 + tx;
    let syv = Math.sin(rootAng) * 0.55 + ty;
    if (swirl !== 0) {
      sxv += -Math.sin(rootAng) * swirl * 1.15;
      syv += Math.cos(rootAng) * swirl * 1.15;
    }
    const streamAng = Math.atan2(syv, sxv);
    const grow = smooth01f(u / 0.3);
    const len =
      r *
      (flank ? 1.35 + cycleHash(sd, cycle, 5) * 1.35 : 1.9 + cycleHash(sd, cycle, 5) * 2.1) *
      (0.3 + 0.7 * grow) *
      (1 + u * 0.55); // stretches thinner as it ages
    tongues.push({
      x: rx,
      y: ry,
      ang: streamAng,
      len,
      wid: r * (0.44 + hash(sd + 6) * 0.36) * (1 - u * 0.34),
      curl: (cycleHash(sd, cycle, 7) - 0.5) * 1.15 + swirl * 0.55,
      phase: sd + cycle * 2.39,
      u,
      heat: 0.24 + hash(sd + 8) * 0.62,
      alpha: alpha * 0.34 * Math.sin(Math.min(1, u * 1.12) * Math.PI) ** 0.75 * (0.55 + hash(sd + 9) * 0.45),
      seed: sd,
    });
  }
  // interior through-flow: hot lanes born at the leading face,
  // carried backward through the core, exiting into the tail
  for (let i = 0; i < 42; i++) {
    const sd = seed + 5000 + i * 11.93;
    const life = 0.26 + hash(sd + 1) * 0.3;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const lane = (cycleHash(sd, cycle, 3) - 0.5) * 1.25;
    const along = (0.72 - u * 1.55) * r;
    tongues.push({
      x: cx + dx * along * stretch - dy * lane * r * 0.72,
      y: cy + dy * along + dx * lane * r * 0.72,
      ang: tailAng + lane * 0.42 + swirl * 0.5,
      len: r * (0.95 + hash(sd + 5) * 0.75) * (0.45 + 0.55 * smooth01f(u / 0.35)) * (1 + u * 0.4),
      wid: r * (0.38 + hash(sd + 6) * 0.26),
      curl: (cycleHash(sd, cycle, 7) - 0.5) * 0.8,
      phase: sd + cycle * 2.71,
      u,
      heat: 0.04 + hash(sd + 8) * 0.3,
      alpha: alpha * 0.32 * Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.7,
      seed: sd,
    });
  }
  tongues.sort((a, b) => b.heat - a.heat);

  g.save();
  g.globalCompositeOperation = "lighter";
  // cool outer tongues behind the core
  for (const tg of tongues) if (tg.heat >= 0.42) drawTongue(g, tg, time);
  g.restore();

  // molten core: boiling rim, gold heart pressed toward the
  // leading face, crimson shoulder melting into the tongues.
  // Source-over so the mass stays saturated against the night.
  g.save();
  g.translate(cx, cy);
  g.rotate(angle);
  g.scale(stretch, 1);
  const coreGrad = g.createRadialGradient(r * 0.2, -r * 0.08, r * 0.06, 0, 0, r * 0.85);
  coreGrad.addColorStop(0, `rgba(255,196,104,${0.95 * alpha})`);
  coreGrad.addColorStop(0.3, `rgba(242,138,50,${0.94 * alpha})`);
  coreGrad.addColorStop(0.55, `rgba(210,80,26,${0.74 * alpha})`);
  coreGrad.addColorStop(0.78, `rgba(150,40,18,${0.28 * alpha})`);
  coreGrad.addColorStop(1, "rgba(96,22,14,0)");
  g.fillStyle = coreGrad;
  g.beginPath();
  const VERTS = 30;
  for (let v = 0; v <= VERTS; v++) {
    const a = (v / VERTS) * Math.PI * 2;
    const boil =
      1 +
      Math.sin(a * 3 - time * 8.4 + seed) * 0.075 +
      Math.sin(a * 5 + time * 12.7 + seed * 1.7) * 0.05 +
      Math.sin(a * 8 - time * 19.1) * 0.028;
    // tail side of the rim is pulled backward by the stream
    const pull = Math.max(0, -Math.cos(a)) * 0.16;
    const rr = r * 0.79 * boil * (1 + pull);
    const vx = Math.cos(a) * rr;
    const vy = Math.sin(a) * rr * 0.94;
    if (v === 0) g.moveTo(vx, vy);
    else g.lineTo(vx, vy);
  }
  g.closePath();
  g.fill();
  g.restore();

  g.save();
  g.globalCompositeOperation = "lighter";
  for (const tg of tongues) if (tg.heat < 0.42) drawTongue(g, tg, time);
  // embers shed off the skin, streaming back and rising
  for (let i = 0; i < 30; i++) {
    const sd = seed + 9000 + i * 13.31;
    const life = 0.34 + hash(sd + 1) * 0.4;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const age = u * life;
    const a0 = tailAng + (cycleHash(sd, cycle, 3) - 0.5) * 2.4;
    const sx = cx + Math.cos(a0) * r * 0.8;
    const sy = cy + Math.sin(a0) * r * 0.8;
    const vx = tx * r * (2.6 + cycleHash(sd, cycle, 5) * 2.4);
    const vy = ty * r * 2.6 - r * (0.7 + hash(sd + 6) * 0.9);
    const ex = sx + vx * age + Math.sin(age * 11 + sd) * r * 0.16 * u;
    const ey = sy + vy * age - age * age * r * 1.4;
    emberStreak(g, ex, ey, vx, vy - age * r * 2.8, u, alpha * (1 - u) * 0.62, 1.7 + hash(sd + 7) * 1.5);
  }
  g.restore();
}

// Wake shed along the flight path: torn tongue fragments left
// behind at past head positions, still stretching, curling up
// and cooling where they were shed — not a puff trail.
export function drawTrueFlameWake(
  g: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number; age: number; ang: number }>,
  r: number,
  seed: number,
  alpha = 1,
) {
  if (alpha <= 0.01) return;
  const time = performance.now() / 1000;
  r = r * FX_SCALE;
  g.save();
  g.globalCompositeOperation = "lighter";
  points.forEach((p, pi) => {
    const life = 0.52;
    if (p.age > life) return;
    const u = p.age / life;
    const backAng = p.ang + Math.PI;
    for (let i = 0; i < 8; i++) {
      const sd = seed + pi * 101.7 + i * 13.31;
      const rootAng = backAng + (hash(sd + 3) - 0.5) * 2.1;
      // shed fragments rise as they die
      const rise = p.age * (30 + hash(sd + 4) * 42);
      drawTongue(
        g,
        {
          x: p.x + (hash(sd + 5) - 0.5) * r * 0.8,
          y: p.y + (hash(sd + 6) - 0.5) * r * 0.7 - rise,
          ang: rootAng + (hash(sd + 7) - 0.5) * 0.7 - u * 0.35,
          len: r * (1.5 + hash(sd + 8) * 1.3) * (1 - u * 0.42) * (1 + u * 0.5),
          wid: r * (0.4 + hash(sd + 9) * 0.3) * (1 - u * 0.4),
          curl: (hash(sd + 10) - 0.5) * 1.3,
          phase: sd,
          u: 0.25 + u * 0.75,
          heat: 0.3 + u * 0.55 + hash(sd + 11) * 0.2,
          alpha: alpha * 0.42 * Math.pow(1 - u, 0.85) * (0.5 + hash(sd + 12) * 0.5),
          seed: sd,
        },
        time,
      );
    }
    for (let i = 0; i < 2; i++) {
      const sd = seed + 4000 + pi * 61.3 + i * 17.9;
      const vx = Math.cos(backAng) * (36 + hash(sd + 1) * 60);
      const vy = -46 - hash(sd + 2) * 66;
      emberStreak(
        g,
        p.x + (hash(sd + 3) - 0.5) * r + vx * p.age * 0.6,
        p.y + (hash(sd + 4) - 0.5) * r * 0.8 + vy * p.age * 0.6,
        vx,
        vy,
        u,
        alpha * (1 - u) * 0.44,
        1.5 + hash(sd + 5) * 1.3,
      );
    }
  });
  g.restore();
}

// ---------- 爆裂火球落地：真火焰爆发 ----------
// bt = seconds since touchdown (effect clock ends ≈1.08). One
// continuous eruption of tongues on one clock:
//   splash   — the molten core flattens and bursts radially
//   column   — tongues erupt from the strike ellipse, longest
//              and hottest at the centre, each stretching,
//              necking and tearing as it climbs; flank tongues
//              roll over outward (the vortex rim) as they age
//   ground   — tongues race outward along the road, low and
//              flat, then stand up and tear as they spend out
//   residue  — short tongues keep licking off the scorched
//              ellipse while the burn settles
//   embers   — ballistic molten grains streaking up and raining
//              back into the blast
export function drawTrueFlameBlast(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  rf: number,
  bt: number,
  seed: number,
) {
  if (bt < 0 || bt > 1.2) return;
  rf = rf * FX_SCALE;
  const time = performance.now() / 1000;
  const env = Math.min(1, bt / 0.05) * (1 - smooth01f((bt - 0.78) / 0.3));
  if (env <= 0.01) return;
  const tongues: Tongue[] = [];

  // ground racing tongues: rooted near the strike point, tips
  // racing outward along the deck, standing up as they die
  for (let i = 0; i < 76; i++) {
    const sd = seed + 20000 + i * 13.57;
    const birth = hash(sd + 1) * 0.13;
    const life = 0.4 + hash(sd + 2) * 0.34;
    const age = bt - birth;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const dir = hash(sd + 3) > 0.5 ? 1 : -1;
    const reach = (84 + Math.pow(hash(sd + 4), 0.8) * 118) * rf;
    const race = 1 - Math.pow(1 - Math.min(1, age / 0.3), 2.4);
    tongues.push({
      x: x + dir * 8 * rf,
      y: y + 15 * rf + (hash(sd + 5) - 0.42) * 17 * rf,
      ang: (dir > 0 ? -0.1 : Math.PI + 0.1) - dir * u * 0.62,
      len: reach * race * (1 + u * 0.22),
      wid: (18 + hash(sd + 6) * 15) * rf * (1 - u * 0.36),
      curl: dir * (0.12 + hash(sd + 7) * 0.3),
      phase: sd,
      u,
      heat: 0.42 + hash(sd + 8) * 0.5 + u * 0.18,
      alpha: env * 0.2 * Math.sin(Math.min(1, u * 1.1) * Math.PI) ** 0.72 * (0.55 + hash(sd + 9) * 0.45),
      seed: sd,
    });
  }

  // eruption column: the pillar is a crowd of tongues, not a
  // shape — centre tongues tower, flank tongues roll over
  for (let i = 0; i < 150; i++) {
    const sd = seed + i * 15.91;
    const birth = Math.pow(hash(sd + 1), 1.65) * 0.52;
    const life = 0.38 + hash(sd + 2) * 0.36;
    const age = bt - birth;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const rootOff = (hash(sd + 3) + hash(sd + 4) - 1) * 92 * rf;
    const centreF = 1 - Math.min(1, Math.abs(rootOff) / (84 * rf));
    const feed = 1 - birth * 0.78; // later tongues erupt weaker
    const tilt = (rootOff / (104 * rf)) * 0.3 + (hash(sd + 5) - 0.5) * 0.3;
    // flank tongues roll over outward as they age (vortex rim);
    // centre tongues keep whipping straight up
    const roll = Math.sign(tilt) * u * u * (0.25 + (1 - centreF) * 0.85);
    const grow = smooth01f(age / 0.16);
    tongues.push({
      x: x + rootOff,
      y: y + 16 * rf - Math.abs(rootOff) * 0.05,
      ang: -Math.PI / 2 + tilt + roll,
      len:
        (98 + Math.pow(hash(sd + 6), 1.4) * 128) *
        rf *
        feed *
        (0.6 + 0.5 * centreF) *
        (0.22 + 0.78 * grow) *
        (1 + u * 0.3),
      wid: (24 + hash(sd + 7) * 24) * rf * (1 - u * 0.34) * (0.7 + centreF * 0.45),
      curl: (hash(sd + 8) - 0.5) * 1.5 + Math.sign(tilt) * (1 - centreF) * 0.65,
      phase: sd,
      u,
      heat: Math.min(1, 0.5 + hash(sd + 9) * 0.52 - centreF * 0.34 + u * 0.22),
      alpha: env * 0.3 * Math.sin(Math.min(1, u * 1.12) * Math.PI) ** 0.7 * (0.55 + hash(sd + 10) * 0.45),
      seed: sd,
    });
  }

  // residue: short tongues licking off the scorched ellipse
  // while the blast settles into the burn
  for (let i = 0; i < 52; i++) {
    const sd = seed + 30000 + i * 12.97;
    const birth = 0.3 + hash(sd + 1) * 0.52;
    const life = 0.32 + hash(sd + 2) * 0.26;
    const age = bt - birth;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const rootOff = (hash(sd + 3) + hash(sd + 4) - 1) * 98 * rf;
    tongues.push({
      x: x + rootOff,
      y: y + 16 * rf + (hash(sd + 5) - 0.5) * 13 * rf,
      ang: -Math.PI / 2 + (rootOff / (110 * rf)) * 0.4 + (hash(sd + 6) - 0.5) * 0.4,
      len: (42 + hash(sd + 7) * 58) * rf * (1 - bt * 0.42) * (0.3 + 0.7 * smooth01f(age / 0.12)) * (1 + u * 0.4),
      wid: (16 + hash(sd + 8) * 13) * rf * (1 - u * 0.3),
      curl: (hash(sd + 9) - 0.5) * 1.0,
      phase: sd,
      u,
      heat: 0.4 + hash(sd + 10) * 0.5,
      alpha: env * 0.34 * Math.sin(Math.min(1, u * 1.1) * Math.PI) ** 0.75,
      seed: sd,
    });
  }

  tongues.sort((a, b) => b.heat - a.heat);
  g.save();
  g.globalCompositeOperation = "lighter";
  for (const tg of tongues) drawTongue(g, tg, time);

  // splash core: the arriving molten mass flattening into the
  // strike point and bursting — gone in a fifth of a second,
  // its substance handed over to the tongues above
  if (bt < 0.24) {
    const p = bt / 0.24;
    const splashW = (44 + 86 * smooth01f(p)) * rf;
    const splashH = (30 - 16 * p) * rf;
    const grad = g.createRadialGradient(x, y + 2, 2, x, y + 6, splashW);
    grad.addColorStop(0, `rgba(255,198,108,${0.55 * (1 - p * p)})`);
    grad.addColorStop(0.42, `rgba(232,112,40,${0.42 * (1 - p)})`);
    grad.addColorStop(0.78, `rgba(164,44,18,${0.24 * (1 - p)})`);
    grad.addColorStop(1, "rgba(110,26,16,0)");
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(x, y + 4 * rf, splashW, splashH, 0, 0, Math.PI * 2);
    g.fill();
    // radial burst tongues off the splash rim
    for (let i = 0; i < 26; i++) {
      const sd = seed + 40000 + i * 11.31;
      const dir = hash(sd + 1) > 0.5 ? 1 : -1;
      const tilt = 0.25 + hash(sd + 2) * 0.85;
      drawTongue(
        g,
        {
          x: x + dir * (10 + hash(sd + 3) * 26) * rf,
          y: y + 10 * rf,
          ang: -Math.PI / 2 + dir * tilt,
          len: (58 + hash(sd + 4) * 84) * rf * (0.3 + 0.7 * smooth01f(p * 1.6)) * (1 + p * 0.5),
          wid: (17 + hash(sd + 5) * 14) * rf * (1 - p * 0.4),
          curl: dir * (0.2 + hash(sd + 6) * 0.4),
          phase: sd,
          u: 0.15 + p * 0.8,
          heat: 0.14 + hash(sd + 7) * 0.44,
          alpha: (1 - p) * 0.42,
          seed: sd,
        },
        time,
      );
    }
  }

  // ballistic embers: molten grains thrown up and out, raining
  // back through the column, streaking along their arcs
  for (let i = 0; i < 40; i++) {
    const sd = seed + 50000 + i * 13.97;
    const birth = hash(sd + 1) * 0.3;
    const life = 0.55 + hash(sd + 2) * 0.45;
    const age = bt - birth;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const dir = hash(sd + 3) > 0.5 ? 1 : -1;
    const vx = dir * (40 + Math.pow(hash(sd + 4), 1.3) * 240) * rf;
    const vy0 = -(240 + hash(sd + 5) * 270) * rf;
    const GRAV = 880 * rf;
    const ex = x + vx * age;
    const ey = y + 8 * rf + vy0 * age + 0.5 * GRAV * age * age;
    if (ey > y + 30 * rf) continue;
    emberStreak(
      g,
      ex,
      ey,
      vx,
      vy0 + GRAV * age,
      u,
      env * Math.min(1, age * 16) * (1 - u * 0.55) * 0.42,
      (1.5 + hash(sd + 6) * 1.5) * rf,
    );
  }
  g.restore();
}

// ---------- 陨星坠落坠落段：真火焰流动陨星 (2026-12-15) ----------
// User: 坠落的过程中不是贴图吗？改掉让它流动起来. The fall used
// to be the meteor-ball painting translating diagonally with two
// ghost copies of itself — a sticker, however it was dressed.
// Nothing here is artwork: the falling body is the same tongue
// system as 爆裂火球's true flame, staged as a meteor instead of
// a fireball — a much bigger molten head, a tail several times
// the head's radius streaming straight back along the fall line
// (no buoyant lift: at this speed the air owns the flame), a
// bow-shock cap of short tongues licking around the leading
// face, and molten fragments tearing off the flanks. The head's
// crust BOILS (rim noise on three travelling modes, pulled back
// by the stream) and its glowing cracks crawl and pulse, so the
// silhouette and the surface are never the same twice — that is
// the flow. `speed` (0→1 over the fall) stretches the tail,
// tightens the cap and brightens the nose as gravity takes it.
// Landing beats are untouched: this is only the falling body,
// and nothing reaches the ground before it does.
export function drawTrueMeteorFall(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  opts: {
    time: number;
    seed: number;
    alpha?: number;
    angle: number;
    speed: number;
    /** tongue-count scale: the full-map rain flies five heads at
     *  once, so each runs leaner than a solo meteor would */
    density?: number;
  },
) {
  const { time, seed, angle, speed } = opts;
  const density = opts.density ?? 1;
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0.01 || r <= 1) return;
  r = r * FX_SCALE;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const tx = -dx;
  const ty = -dy;
  const tailAng = Math.atan2(ty, tx);
  const pxn = -dy;
  const pyn = dx;

  const tongues: Tongue[] = [];
  // main tail: long tongues rooted on the back hemisphere and
  // flanks, streaming straight back along the fall line. Length
  // grows with speed, so the comet visibly stretches as it
  // accelerates; every tongue stretches, necks and tears on its
  // own clock (drawTongue), so the tail is flowing matter, not
  // a shape being carried.
  for (let i = 0; i < Math.round(132 * density); i++) {
    const sd = seed + i * 15.47;
    const life = 0.26 + hash(sd + 1) * 0.34;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const flank = i % 3 === 0;
    const rootSpread = flank ? 3.3 : 1.7;
    const rootAng = tailAng + (cycleHash(sd, cycle, 3) - 0.5) * rootSpread;
    const rootR = r * (0.4 + hash(sd + 4) * 0.38);
    const rx = cx + Math.cos(rootAng) * rootR;
    const ry = cy + Math.sin(rootAng) * rootR;
    let sxv = Math.cos(rootAng) * 0.42 + tx;
    let syv = Math.sin(rootAng) * 0.42 + ty;
    const streamAng = Math.atan2(syv, sxv);
    const grow = smooth01f(u / 0.26);
    const len =
      r *
      (flank ? 1.9 + cycleHash(sd, cycle, 5) * 1.7 : 3.1 + cycleHash(sd, cycle, 5) * 2.3) *
      (0.42 + 0.58 * speed) *
      (0.3 + 0.7 * grow) *
      (1 + u * 0.6);
    tongues.push({
      x: rx,
      y: ry,
      ang: streamAng,
      len,
      wid: r * (0.4 + hash(sd + 6) * 0.34) * (1 - u * 0.36),
      curl: (cycleHash(sd, cycle, 7) - 0.5) * 0.9,
      phase: sd + cycle * 2.39,
      u,
      heat: 0.26 + hash(sd + 8) * 0.64,
      alpha: alpha * 0.34 * Math.sin(Math.min(1, u * 1.12) * Math.PI) ** 0.75 * (0.55 + hash(sd + 9) * 0.45),
      seed: sd,
    });
  }
  // bow-shock cap: short hot tongues pressed against the leading
  // face, licking sideways and back around the flanks — the air
  // piling up in front of the head. Tighter and brighter as
  // speed builds.
  for (let i = 0; i < Math.round(46 * density); i++) {
    const sd = seed + 20000 + i * 12.31;
    const life = 0.16 + hash(sd + 1) * 0.2;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const side = cycleHash(sd, cycle, 3) > 0.5 ? 1 : -1;
    const off = side * (0.25 + cycleHash(sd, cycle, 4) * 1.05); // rad from nose
    const rootAng = angle + off;
    const rootR = r * (0.78 + hash(sd + 5) * 0.14) * (1.06 - speed * 0.1);
    tongues.push({
      x: cx + Math.cos(rootAng) * rootR,
      y: cy + Math.sin(rootAng) * rootR,
      // stream bends from the outward normal back along the flank
      ang: rootAng + side * (1.15 + speed * 0.45),
      len: r * (0.85 + cycleHash(sd, cycle, 6) * 0.85) * (0.55 + 0.45 * speed) * (0.35 + 0.65 * smooth01f(u / 0.3)),
      wid: r * (0.3 + hash(sd + 7) * 0.22) * (1 - u * 0.3),
      curl: side * (0.35 + hash(sd + 8) * 0.4),
      phase: sd + cycle * 2.71,
      u,
      heat: 0.05 + hash(sd + 9) * 0.34,
      alpha: alpha * (0.3 + speed * 0.18) * Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.7,
      seed: sd,
    });
  }
  // interior through-flow: hot lanes born at the leading face,
  // carried back through the head, exiting into the tail
  for (let i = 0; i < Math.round(48 * density); i++) {
    const sd = seed + 5000 + i * 11.93;
    const life = 0.22 + hash(sd + 1) * 0.26;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const lane = (cycleHash(sd, cycle, 3) - 0.5) * 1.3;
    const along = (0.78 - u * 1.7) * r;
    tongues.push({
      x: cx + dx * along + pxn * lane * r * 0.72,
      y: cy + dy * along + pyn * lane * r * 0.72,
      ang: tailAng + lane * 0.4,
      len: r * (1.15 + hash(sd + 5) * 0.9) * (0.45 + 0.55 * smooth01f(u / 0.35)) * (1 + u * 0.45),
      wid: r * (0.36 + hash(sd + 6) * 0.26),
      curl: (cycleHash(sd, cycle, 7) - 0.5) * 0.75,
      phase: sd + cycle * 2.71,
      u,
      heat: 0.03 + hash(sd + 8) * 0.3,
      alpha: alpha * 0.32 * Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.7,
      seed: sd,
    });
  }
  tongues.sort((a, b) => b.heat - a.heat);

  g.save();
  g.globalCompositeOperation = "lighter";
  for (const tg of tongues) if (tg.heat >= 0.42) drawTongue(g, tg, time);
  g.restore();

  // molten head: dark crust boiling over a gold heart pressed
  // toward the nose. Source-over so the mass stays saturated;
  // the rim is travelling noise (never a circle, never the same
  // outline twice) and the tail side is pulled back by the
  // stream. Glowing cracks crawl across the crust and pulse —
  // the surface itself flows.
  g.save();
  g.translate(cx, cy);
  g.rotate(angle);
  const stretch = 1.08 + speed * 0.22;
  g.scale(stretch, 1);
  const crustGrad = g.createRadialGradient(r * 0.34, -r * 0.1, r * 0.05, 0, 0, r * 0.92);
  crustGrad.addColorStop(0, `rgba(255,204,112,${0.96 * alpha})`);
  crustGrad.addColorStop(0.28, `rgba(244,140,48,${0.95 * alpha})`);
  crustGrad.addColorStop(0.52, `rgba(206,74,24,${0.88 * alpha})`);
  crustGrad.addColorStop(0.76, `rgba(128,34,18,${0.62 * alpha})`);
  crustGrad.addColorStop(1, "rgba(64,16,14,0)");
  g.fillStyle = crustGrad;
  g.beginPath();
  const VERTS = 34;
  for (let v = 0; v <= VERTS; v++) {
    const a = (v / VERTS) * Math.PI * 2;
    const boil =
      1 +
      Math.sin(a * 3 - time * 9.6 + seed) * 0.085 +
      Math.sin(a * 5 + time * 14.3 + seed * 1.7) * 0.055 +
      Math.sin(a * 9 - time * 21.7) * 0.03;
    const pull = Math.max(0, -Math.cos(a)) * (0.22 + speed * 0.16);
    const rr = r * 0.82 * boil * (1 + pull);
    const vx = Math.cos(a) * rr;
    const vy = Math.sin(a) * rr * 0.92;
    if (v === 0) g.moveTo(vx, vy);
    else g.lineTo(vx, vy);
  }
  g.closePath();
  g.fill();
  // crust plates: darker patches riding the surface backward,
  // each on its own slow lane, melting as they reach the tail
  for (let i = 0; i < 9; i++) {
    const sd = seed + 30000 + i * 13.73;
    const life = 0.5 + hash(sd + 1) * 0.5;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const lane = (cycleHash(sd, cycle, 3) - 0.5) * 1.15;
    const px = (0.62 - u * 1.45) * r;
    const py = lane * r * (0.42 + u * 0.34);
    const pr = r * (0.2 + hash(sd + 4) * 0.17) * (1 - u * 0.35);
    const fade = Math.sin(Math.min(1, u * 1.12) * Math.PI) ** 0.8;
    const pg = g.createRadialGradient(px, py, 0.5, px, py, pr);
    pg.addColorStop(0, `rgba(52,18,16,${0.5 * alpha * fade})`);
    pg.addColorStop(0.7, `rgba(84,26,18,${0.34 * alpha * fade})`);
    pg.addColorStop(1, "rgba(84,26,18,0)");
    g.fillStyle = pg;
    g.beginPath();
    g.ellipse(px, py, pr, pr * 0.74, lane * 0.6, 0, Math.PI * 2);
    g.fill();
  }
  // glowing cracks: short gold seams whose joints wobble on the
  // clock and whose brightness pulses — molten light working
  // through the crust, crawling toward the tail
  g.lineCap = "round";
  for (let i = 0; i < 11; i++) {
    const sd = seed + 40000 + i * 17.17;
    const life = 0.42 + hash(sd + 1) * 0.44;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const lane = (cycleHash(sd, cycle, 3) - 0.5) * 1.2;
    const x0 = (0.58 - u * 1.35) * r;
    const y0 = lane * r * (0.4 + u * 0.36);
    const segLen = r * (0.3 + hash(sd + 4) * 0.26);
    const fade = Math.sin(Math.min(1, u * 1.12) * Math.PI) ** 0.75;
    const pulse = 0.72 + 0.28 * Math.sin(time * 13.7 + sd * 3.1);
    g.strokeStyle = rgba(trueColor(0.06 + u * 0.4), alpha * 0.66 * fade * pulse);
    g.lineWidth = 1.6 + hash(sd + 5) * 1.6;
    g.beginPath();
    g.moveTo(x0, y0);
    const joints = 3;
    for (let j = 1; j <= joints; j++) {
      const f = j / joints;
      g.lineTo(
        x0 - segLen * f,
        y0 + Math.sin(time * 9.1 + sd + j * 2.3) * r * 0.07 * f + (hash(sd + 6 + j) - 0.5) * r * 0.16 * f,
      );
    }
    g.stroke();
  }
  g.restore();

  g.save();
  g.globalCompositeOperation = "lighter";
  for (const tg of tongues) if (tg.heat < 0.42) drawTongue(g, tg, time);
  // molten fragments tearing off the flanks: small crust chunks
  // with hot hearts, tumbling backward into the tail on their
  // own arcs, trailing ember streaks
  for (let i = 0; i < Math.round(16 * density); i++) {
    const sd = seed + 50000 + i * 14.53;
    const life = 0.4 + hash(sd + 1) * 0.42;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const age = u * life;
    const side = cycleHash(sd, cycle, 3) > 0.5 ? 1 : -1;
    const a0 = tailAng + side * (0.5 + cycleHash(sd, cycle, 4) * 1.1);
    const sx = cx + Math.cos(a0) * r * 0.85;
    const sy = cy + Math.sin(a0) * r * 0.85;
    const vx = tx * r * (3.4 + cycleHash(sd, cycle, 5) * 2.6) + pxn * side * r * 0.9;
    const vy = ty * r * (3.4 + cycleHash(sd, cycle, 5) * 2.6) + pyn * side * r * 0.9 - r * 0.5;
    const ex = sx + vx * age + Math.sin(age * 10 + sd) * r * 0.14 * u;
    const ey = sy + vy * age - age * age * r * 1.1;
    const fade = Math.sin(Math.min(1, u * 1.12) * Math.PI) ** 0.8;
    emberStreak(g, ex, ey, vx, vy - age * r * 2.2, u, alpha * fade * 0.6, 1.8 + hash(sd + 6) * 1.6);
    const chunkR = r * (0.09 + hash(sd + 7) * 0.08) * (1 - u * 0.4);
    g.save();
    g.translate(ex, ey);
    g.rotate(sd + age * (5 + hash(sd + 8) * 6) * side);
    g.fillStyle = rgba(trueColor(0.34 + u * 0.44), alpha * fade * 0.85);
    g.beginPath();
    for (let v = 0; v <= 6; v++) {
      const va = (v / 6) * Math.PI * 2;
      const vr = chunkR * (0.72 + hash(sd + v * 3.31) * 0.5);
      const vx2 = Math.cos(va) * vr * 1.35;
      const vy2 = Math.sin(va) * vr * 0.8;
      if (v === 0) g.moveTo(vx2, vy2);
      else g.lineTo(vx2, vy2);
    }
    g.closePath();
    g.fill();
    g.fillStyle = rgba(trueColor(0.08 + u * 0.3), alpha * fade * 0.8);
    g.beginPath();
    g.ellipse(chunkR * 0.3, 0, chunkR * 0.5, chunkR * 0.3, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  // embers shed off the skin, streaming back along the fall line
  for (let i = 0; i < Math.round(34 * density); i++) {
    const sd = seed + 9000 + i * 13.31;
    const life = 0.3 + hash(sd + 1) * 0.38;
    const raw = time / life + hash(sd + 2);
    const cycle = Math.floor(raw);
    const u = raw - cycle;
    const age = u * life;
    const a0 = tailAng + (cycleHash(sd, cycle, 3) - 0.5) * 2.6;
    const sx = cx + Math.cos(a0) * r * 0.85;
    const sy = cy + Math.sin(a0) * r * 0.85;
    const vx = tx * r * (3.6 + cycleHash(sd, cycle, 5) * 3.2);
    const vy = ty * r * (3.6 + cycleHash(sd, cycle, 5) * 3.2) - r * 0.8;
    const ex = sx + vx * age + Math.sin(age * 12 + sd) * r * 0.16 * u;
    const ey = sy + vy * age - age * age * r * 1.3;
    emberStreak(g, ex, ey, vx, vy - age * r * 2.6, u, alpha * (1 - u) * 0.62, 1.7 + hash(sd + 7) * 1.5);
  }
  g.restore();
}
