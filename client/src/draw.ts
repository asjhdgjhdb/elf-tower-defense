// Canvas rendering for the battle (B 卡通夸张风, 2026-12-17 style;
// old sprite modules and assets removed 2026-12-24 — rollback is the
// platform v144 backup, not dead code in the bundle). The scene is
// code-drawn: cartoon.ts owns the background, tower, elf, monsters,
// pets, dragon and skill effects; normalFx.ts owns the six normal
// cards. This file keeps scene orchestration, monster bars/badges,
// floating texts, reaction plates, ambience, the legendary banner
// (the one place a card-face image is drawn) and the dragon pose
// timing the cartoon dragon follows.

import {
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
  FX_SCALE,
  METEOR_FALLS,
  PET_X,
  PET_Y,
  ROAD_Y,
  TOWER_X,
  W,
  entrancePose,
  type BattleState,
  type Monster,
} from "./engine";
import { drawNormalEffect, drawNormalTornadoes, drawNormalZone } from "./normalFx";
import { formatCombatNumber } from "./gameData";
import { SKILL_ART } from "./cardArt";
import {
  drawCartoonBackground,
  drawCartoonDemon,
  drawCartoonDragon,
  drawCartoonEffect,
  drawCartoonElf,
  drawCartoonMonster,
  drawCartoonPet,
  drawCartoonProjectile,
  drawCartoonRoots,
  drawCartoonTower,
  drawCartoonVineFront,
  drawCartoonZone,
  drawTowerDoorwayOverlay,
} from "./cartoon";

export interface DrawAssets {
  bg: HTMLImageElement | null;
}

// Minimal image cache for the legendary banner card faces — the only
// raster art the battle still draws.
const cardFaceCache = new Map<string, HTMLImageElement>();
function spriteImage(url: string): HTMLImageElement {
  let img = cardFaceCache.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    cardFaceCache.set(url, img);
  }
  return img;
}

function imgReady(img: HTMLImageElement): boolean {
  return img.complete && img.naturalWidth > 0;
}


// Alpha envelope over an effect's life k∈[0,1]: fast attack, long
// luminous body, soft decay.
function fxEnv(k: number): number {
  return Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, k))), 0.62);
}


// Smoothstep on [0, 1]: the ease-in-out curve every pose crossfade and
// blend in this file follows, so motion starts and settles gently
// instead of snapping between keyframes.
function smooth01(v: number): number {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
}

// Segment progress: where k sits inside [a, b], clamped to [0, 1].
function seg(k: number, a: number, b: number): number {
  return Math.min(1, Math.max(0, (k - a) / (b - a)));
}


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


function drawAncientDragon(g: CanvasRenderingContext2D, s: BattleState, now: number) {
  const pose = dragonPose(s);
  if (!pose) return;
  // B 卡通夸张风古龙（cartoon.ts）：pose 时序/火焰轴向与结算不变。
  drawCartoonDragon(g, pose, now, s.elapsed);
}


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
    drawCartoonZone(g, z.kind, z.x, z.y, z.r, z.t / z.dur, now, z.dur - z.t);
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
  // Effects: normal cards (normalFx) and skill cards (cartoon) are
  // single-subject code-drawn visuals. The only kind neither layer
  // owns is the eclipse staff's auto-attack mooncircle below.
  for (const e of s.effects) {
    if (e.delay && e.delay > 0) continue; // staggered volley beat not due yet
    const k = 1 - e.t / e.dur;
    if (drawNormalEffect(g, e, k, now)) continue;
    if (drawCartoonEffect(g, s, e, k, now)) continue;
        if (e.kind === "mooncircle") {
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
    const label = f.text.replace(/\d{4,}/g, (m) => formatCombatNumber(Number(m)));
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
    // 迷雾领域 stage dimming: while a mist zone holds, the whole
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
    if (mistDim > 0.02) {
      g.fillStyle = `rgba(4, 6, 18, ${Math.min(0.65, 0.16 * mistDim)})`;
      g.fillRect(BATTLE_VIEW_X, BATTLE_VIEW_Y, BATTLE_VIEW_W, BATTLE_VIEW_H);
    }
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
    const label = f.text.replace(/\d{4,}/g, (mm) => formatCombatNumber(Number(mm)));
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

const ELF_H = 124;
const ELF_FEET_Y = 343;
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
}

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
  worldboss: 1.08,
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
  worldboss: 3.6,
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
    g.fillText(
      m.stationary
        ? `${m.name} · ${formatCombatNumber(Math.max(0, m.hp))}/${formatCombatNumber(m.maxHp)}`
        : m.name,
      m.x,
      by - 12,
    );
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
  if (m.stationary) badges.push({ text: "王座站桩·远程", color: "#c4b5fd" });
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

