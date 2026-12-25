// Battle screen: landscape canvas battlefield with a moonlight-crystal
// HUD — shield HP + WAVE plaques top-left, the round looping-CD row at
// the top centre, three round buttons top-right; the bottom bar holds
// ONE crystal card zone at a time (user, 2026-12-14: back to the
// original single-zone layout, never both zones on screen together):
// the bottom-left toggle button switches the zone between the
// normal-card hand and the advanced/legendary skill medallions, the
// six-element counter strip stays pinned above the zone either way,
// and the far-right draw pile generates the next normal card
// bottom-up with no seconds shown anywhere.

import { useEffect, useRef, useState } from "react";
import {
ELEMENT_META,
ELEMENT_ORDER,
MONSTER_TYPES,
NORMAL_CARD_INTERVAL,
NORMAL_FIRE_R,
currentHandLimit,
NORMAL_WIND_R,
PARTICLES_PER_ELEMENT,
WIND_SUBSTITUTE_RATE,
REACTION_ELEMENT_META,
coinReward,
crystalBallReward,
fragmentReward,
lotteryStats,
normalById,
isFullFieldCard,
petSkillDesc,
petSpeciesById,
PET_REALMS,
skillById,
normalRankOf,
normalRankRangeMult,
normalZoneRadius,
skillRankMults,
formatCombatNumber,
type ElementKey,
type GemStats,
type ClothingStats,
type LevelDef,
} from "./gameData";
import {
BATTLE_VIEW_H,
BATTLE_VIEW_W,
BATTLE_VIEW_X,
BATTLE_VIEW_Y,
BATTLE_ZOOM,
castPetSkill,
GROUND_BOTTOM,
GROUND_TOP,
H,
PET_SKILL_HITS_PER_CHARGE,
PET_SKILL_MAX_CHARGES,
ROAD_Y,
W,
clearTrainingEffects,
isAreaCardTarget,
isDropCenterOnScreen,
createBattle,
createTraining,
resetTrainingCooldowns,
resetTrainingDummies,
selectNormal,
selectSkill,
stepBattle,
type FormationPet,
tapBattle,
type BattlePhase,
type BattleState,
type HandCard,
} from "./engine";
import { drawScene } from "./draw";
import { NormalCardFace, SkillOrb } from "./cards";
import { CardMotif, CartoonMonsterThumb, PetPortrait } from "./cartoonArt";
import { audio } from "./audio";

export interface BattleResult {
  won: boolean;
  // Waves held: earliest uncleared wave - 1 (engine heldWaves).
  wavesCleared: number;
  totalWaves: number;
  coinsEarned: number;
  bossKills: number;
  // Actual damage dealt to Boss-tier monsters (世界挑战上报用）.
  bossDamage: number;
  // 元素反应本局触发次数 + 五种分项（结算页显示）。
  reactionCount: number;
  reactionCounts: Record<string, number>;
  seenTypes: string[];
  // Lost because the level time limit ran out (not the tower).
  timedOut: boolean;
}

interface Hud {
  towerHp: number;
  towerMax: number;
  remaining: number;
  total: number;
  wave: number;
  totalWaves: number;
  wavesCleared: number;
  // Seconds until the next wave starts spawning on its countdown
  // (null on the final wave / in training). The next wave comes
  // whether or not the current one is cleared.
  nextWaveIn: number | null;
  // Seconds left on the whole-level time limit (null = untimed).
  timeLeft: number | null;
  // Boss warning state: final wave incoming, or the Boss is out.
  bossIncoming: boolean;
  bossAlive: boolean;
  // Field cap: too many monsters alive — spawning and the wave
  // countdown are paused (level time limit keeps running).
  spawnPaused: boolean;
  aliveCount: number;
  controlledCount: number;
  coins: number;
  bossDamage: number;
  normalTimer: number;
  nextNormalId: number;
  hand: HandCard[];
  cooldowns: Record<number, number>;
  loops: { uid: number; id: number; t: number }[];
  elements: Record<ElementKey, number>;
  particles: Record<ElementKey, number>;
  castingSkill: number | null;
  castingNormalUid: number | null;
  paused: boolean;
  speed: number;
  petCharges: number;
  petChargeFrac: number;
  // 元素反应计数牌：本局触发总数 + 最近一种（null = 还没触发过），
  // 加连锁池当前元素与各自剩余秒数（卡牌自动判定，2026-12-21）。
  reactionCount: number;
  lastReactionName: string | null;
  lastReactionColor: string | null;
  reactionPool: Array<{ element: string; remain: number }>;
  towerShield: number;
  phoenixRevivePct: number;
  message: string;
  phase: BattlePhase;
  timedOut: boolean;
}

function snapshot(s: BattleState): Hud {
  return {
    towerHp: Math.ceil(s.towerHp),
    towerMax: s.towerMax,
    remaining: s.queue.length + s.monsters.length,
    total: s.queue.length + s.monsters.length,
    wave: s.wave,
    totalWaves: s.totalWaves,
    wavesCleared: s.wavesCleared,
    nextWaveIn:
      !s.training && s.wave < s.totalWaves ? Math.max(0, Math.ceil(s.waveTimer)) : null,
    timeLeft: s.timeLimit !== null ? Math.max(0, Math.ceil(s.timeLimit - s.elapsed)) : null,
    bossIncoming: !s.training && s.wave === s.totalWaves - 1,
    bossAlive: s.monsters.some((m) => !m.dead && !m.dummy && m.tier === "Boss"),
    spawnPaused: s.spawnPaused,
    aliveCount: s.monsters.reduce((n, m) => n + (m.dead ? 0 : 1), 0),
    controlledCount: s.monsters.filter((m) => !m.dead && (m.freeze > 0 || m.root > 0 || m.stun > 0)).length,
    coins: s.coinsEarned,
    bossDamage: Math.round(s.bossDamageDealt),
    // Raw seconds remaining until the next normal card is dealt; the
    // bottom-right gauge turns this into a bottom-up fill fraction.
    // Quantised so hudEqual can skip no-op HUD renders (gauge
    // fill moves in 0.04s steps, still smooth at 8 updates/s).
    normalTimer: Math.round(Math.max(0, s.normalTimer) / 0.04) * 0.04,
    nextNormalId: s.nextNormalId,
    hand: [...s.hand],
    cooldowns: { ...s.cooldowns },
    loops: s.loops.map((l) => ({ uid: l.uid, id: l.id, t: Math.ceil(l.t) })),
    elements: { ...s.elements },
    particles: { ...s.particles },
    castingSkill: s.castingSkill,
    castingNormalUid: s.castingNormalUid,
    paused: s.paused,
    speed: s.speed,
    petCharges: s.petCharges,
    petChargeFrac:
      s.petCharges >= PET_SKILL_MAX_CHARGES
        ? 1
        : Math.round(Math.min(1, s.petChargeHits / PET_SKILL_HITS_PER_CHARGE) / 0.02) * 0.02,
    reactionCount: s.reactionCount,
    lastReactionName: s.lastReactionName,
    lastReactionColor: s.lastReactionColor,
    reactionPool: s.reactionPool
      .filter((e) => e.expiresAt > s.elapsed)
      .map((e) => ({ element: e.element, remain: Math.ceil(e.expiresAt - s.elapsed) })),
    towerShield: Math.round(s.towerShield),
    phoenixRevivePct: s.phoenixRevivePct,
    message: s.messageT > 0 ? s.message : "",
    phase: s.phase,
    timedOut: s.timedOut,
  };
}

// HUD equality (2026-12-18 卡顿优化）: the loop snapshots the HUD
// ~8x/s; when nothing the player can see changed, skip the React
// render entirely instead of reconciling the whole card bar.
function hudEqual(a: Hud | null, b: Hud): boolean {
  if (!a) return false;
  const scalarKeys = [
    "towerHp", "towerMax", "remaining", "total", "wave", "totalWaves",
    "wavesCleared", "nextWaveIn", "timeLeft", "bossIncoming", "bossAlive",
    "spawnPaused", "aliveCount", "controlledCount", "coins", "bossDamage", "normalTimer",
    "nextNormalId", "castingSkill", "castingNormalUid", "paused", "speed",
    "petCharges", "petChargeFrac", "reactionCount", "lastReactionName",
    "lastReactionColor", "towerShield", "phoenixRevivePct",
    "message", "phase", "timedOut",
  ] as const;
  for (const k of scalarKeys) if (!Object.is(a[k], b[k])) return false;
  if (a.hand.length !== b.hand.length) return false;
  for (let i = 0; i < a.hand.length; i++) {
    const x = a.hand[i]!;
    const y = b.hand[i]!;
    if (x.uid !== y.uid || x.id !== y.id || x.star !== y.star) return false;
  }
  if (a.loops.length !== b.loops.length) return false;
  for (let i = 0; i < a.loops.length; i++) {
    const x = a.loops[i]!;
    const y = b.loops[i]!;
    if (x.uid !== y.uid || x.id !== y.id || x.t !== y.t) return false;
  }
  for (const k of ELEMENT_ORDER) {
    if (a.elements[k] !== b.elements[k] || a.particles[k] !== b.particles[k]) return false;
  }
  if (a.reactionPool.length !== b.reactionPool.length) return false;
  for (let i = 0; i < a.reactionPool.length; i++) {
    const x = a.reactionPool[i]!;
    const y = b.reactionPool[i]!;
    if (x.element !== y.element || x.remain !== y.remain) return false;
  }
  const cdKeys = Object.keys(b.cooldowns);
  if (Object.keys(a.cooldowns).length !== cdKeys.length) return false;
  for (const k of cdKeys) if (a.cooldowns[Number(k)] !== b.cooldowns[Number(k)]) return false;
  return true;
}

// ---------- drag-to-cast ----------

interface DragInfo {
  kind: "skill" | "normal";
  id: number;
  uid: number | null;
  star: number;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
  worldX: number;
  worldY: number;
  valid: boolean;
  scale: number;
  ox: number;
  oy: number;
  // Training-camp skill row: a mostly-horizontal swipe inside the
  // card bar is a SCROLL through all 16 cards, not a cast drag.
  scrollLocked?: boolean;
}

// Ground-target radius a card will actually use, for the drag preview
// ring (mirrors the engine's base values, rank/star scaling included).
function previewRadius(kind: "skill" | "normal", id: number, star: number, rank: number): number {
  if (kind === "skill") {
    const base: Record<number, number> = { 1: 95, 2: 80, 4: 105, 5: 95, 7: 100, 11: 140, 12: 120, 13: 120 };
    const r = base[id];
    return r ? r * skillRankMults(rank).range : 0;
  }
  // Four-star full-field forms (ids 2-6) never reach this ring —
  // isFullFieldCard suppresses their preview entirely (2026-12-22);
  // the 600-class values below only mirror their actual coverage.
  // 小火球 4★ is three local bursts and keeps its ring.
  switch (id) {
    case 1:
      return NORMAL_FIRE_R[star - 1] ?? 64;
    case 2: {
      if (star === 4) return 600; // 全屏冻结
      const coneR = (star === 3 ? 98 : 78) * normalRankRangeMult(rank);
      return coneR * (star === 1 ? 1 : star === 2 ? 1.85 : 2.45);
    }
    case 3:
    case 5:
      // Same function the engine casts with: preview == actual.
      return normalZoneRadius(id, star, rank);
    case 6:
      return NORMAL_WIND_R[star - 1] ?? 90;
    default:
      return 0;
  }
}

function playFx(name: string) {
  switch (name) {
    case "shoot": audio.shoot(); break;
    case "hit": audio.hit(); break;
    case "explosion": audio.explosion(); break;
    case "freeze": audio.freeze(); break;
    case "thunder": audio.thunder(); break;
    case "heal": audio.heal(); break;
    case "towerHit": audio.towerHit(); break;
    case "cardDraw": audio.cardDraw(); break;
    case "merge": audio.merge(); break;
    case "victory": audio.victory(); break;
    case "defeat": audio.defeat(); break;
    // 打击感分档 tier sounds (engine impact()).
    case "aaHit": audio.aaHit(); break;
    case "aaCrit": audio.aaCrit(); break;
    case "normalImpact1": audio.normalImpact(1); break;
    case "normalImpact2": audio.normalImpact(2); break;
    case "normalImpact3": audio.normalImpact(3); break;
    case "normalImpact4": audio.normalImpact(4); break;
    case "advancedCast": audio.advancedCast(); break;
    case "advancedImpact": audio.advancedImpact(); break;
    case "legendaryCast": audio.legendaryCast(); break;
    case "legendaryImpact": audio.legendaryImpact(); break;
    case "dragonBreath": audio.dragonBreath(); break;
    // 元素反应触发音：五种各有专属短音（engine noteReaction）。
    case "reaction-vaporize": audio.reaction("vaporize"); break;
    case "reaction-overload": audio.reaction("overload"); break;
    case "reaction-freeze": audio.reaction("freeze"); break;
    case "reaction-burning": audio.reaction("burning"); break;
    case "reaction-swirl": audio.reaction("swirl"); break;
  }
}

export function BattleScreen(props: {
  level: LevelDef;
  difficultyLabel: string;
  waves: string[][];
  mods: { hpMul: number; dmgMul: number; coinMul: number; spawnInterval: number };
  deck: number[];
  weaponId: number;
  towerMax: number;
  skillRanks: number[];
  normalRanks: number[];
  // 抽奖加成 levels from the save (30 bonuses, always on).
  lotteryLevels?: number[];
  // 武器核心宝石 aggregated stats from the 15 socketed gems.
  gemStats?: GemStats;
  // 衣服 aggregated stats from the six worn pieces.
  clothingStats?: ClothingStats;
  // 特殊装备 · 开局抽卡匣 carried into this battle (formal level /
  // dungeon / challenge only; training never stacks it).
  specialGearOn?: boolean;
  // 世界挑战 world-boss run: timed pure-output battle against the
  // single boss; the HUD shows 本场伤害 + countdown, and the result
  // carries bossDamage for the server report.
  worldBossSeconds?: number;
  // Formation pets in slot order (100%/70%/40%). Battle shows only
  // the first beside the elf; the pet button casts all three
  // skills together at their slot scales.
  formation?: FormationPet[];
  // Training camp mode: practice field with dummies, all cards free,
  // no finish callback ever fires and nothing is saved.
  training?: boolean;
  // The player's real deck, for preload priority in training (where
  // `deck` itself is the full 16-card roster): deck cards load
  // first, the rest of the roster trickles in behind them.
  preloadDeck?: number[];
  onFinish: (r: BattleResult) => void;
  onExit: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<BattleState | null>(null);
  const finishRef = useRef(props.onFinish);
  finishRef.current = props.onFinish;
  const [hud, setHud] = useState<Hud | null>(null);
  const lastHudRef = useRef<Hud | null>(null);
  // Single card zone (original layout, restored 2026-12-14): the
  // bottom-left toggle button switches the one zone between the
  // normal-card hand and the advanced/legendary skill medallions —
  // the two are never on screen together. The battle opens on the
  // normal hand (skill cards need elements the hand earns first).
  const [cardZone, setCardZone] = useState<"normal" | "skill">("normal");
  // Tap feedback: the tapped card (and only it) lifts a little and stays
  // highlighted so the player can see which card they touched. Purely
  // visual — a tap never casts, consumes or starts a cooldown; casting
  // is drag-only. Key: "s<skillId>" or "n<handUid>".
  const [raised, setRaised] = useState<string | null>(null);
  // Effect-loading gate (2026-12-14, user: first cast must never
  // play a half-loaded effect): a real battle holds the simulation
  // until the deck's sequence frames + paintings have decoded, showing
  // progress; prep already started the download (App.tsx), so this
  // is usually instant. Training never gates — it background-
  // preloads the full set on entry instead.
  const [fxLoad, setFxLoad] = useState<{ done: number; total: number } | null>(null);
  const fxReadyRef = useRef(false);

  useEffect(() => {
    const s = props.training
      ? createTraining(props.deck, props.weaponId, { skill: props.skillRanks, normal: props.normalRanks }, props.lotteryLevels, props.formation ?? [], props.gemStats, props.clothingStats)
      : createBattle(props.level.id, props.waves, props.deck, props.weaponId, props.towerMax, props.mods, {
          skill: props.skillRanks,
          normal: props.normalRanks,
        }, props.lotteryLevels, props.formation ?? [], props.gemStats, props.clothingStats, {
          specialGear: props.specialGearOn === true,
          timeLimitSec: props.worldBossSeconds,
        });
    stateRef.current = s;
    // Battle core first (2026-12-15 loading fix): background, tower,
    // elf and only this fight's monster types load at core priority,
    // ahead of every effect frame in the queue — the field is never
    // again left half-empty behind megabytes of sequence art.
    // B 卡通夸张风：背景/高塔/主角/怪物/22 张特效全部代码绘制，
    // 没有贴图预载与加载门，开战即完整、首放即完整。
    fxReadyRef.current = true;
    setFxLoad(null);
    lastHudRef.current = snapshot(s);
    setHud(lastHudRef.current);
    audio.startMusic("battle");
    const assets = { bg: null };
    // Render scale for the canvas bitmap: the element is CSS-scaled
    // (object-contain), so size the bitmap to the displayed size times
    // the device pixel ratio and draw the world through a matching
    // transform — the bitmap matches the screen's native pixels 1:1.
    // Clarity pass (2026-12-14, user: this version is good but blurry):
    // the old caps (dpr 2, renderScale 1.75) left the bitmap ~1.5x
    // smaller than a dense phone screen in each dimension, so the
    // browser upscaled the WHOLE battle — dragon, elf, monsters, bg —
    // and everything read soft. Caps are now 3 / 3, which covers
    // phones (dpr ~2.6-3, contain ~0.85-0.95 => scale ~2.4-2.8) at
    // native resolution while still bounding huge desktop windows.
    let renderScale = 1;
    // Dynamic resolution (2026-12-18 卡顿优化）: start at the full
    // clarity scale; if frames sustainably miss the display
    // interval, step the bitmap scale down (0.85x per step, floor
    // 0.55x) until motion is smooth again, and step back up when
    // there is clear headroom. Slight softness only ever trades
    // against actual stutter, never against a smooth fight.
    let scaleFactor = 1;
    const fitCanvas = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const cw = canvas.offsetWidth;
      const ch = canvas.offsetHeight;
      if (cw <= 0 || ch <= 0) return;
      const contain = Math.min(cw / W, ch / H);
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      renderScale = Math.max(0.8, Math.max(1, Math.min(3, contain * dpr)) * scaleFactor);
      const bw = Math.round(W * renderScale);
      const bh = Math.round(H * renderScale);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
    };
    fitCanvas();
    const ro = new ResizeObserver(fitCanvas);
    if (canvasRef.current) ro.observe(canvasRef.current);
    let raf = 0;
    let last = performance.now();
    let hudAcc = 1;
    let finished = false;
    let alive = true;
    // Dynamic-resolution bookkeeping: EMA of frame interval and of
    // step+draw work, judged every 45 fighting frames.
    let intervalEma = 16.7;
    let workEma = 4;
    let judgeFrames = 0;
    let judgeCooldown = 60;
    let upStreak = 0;
    const loop = (now: number) => {
      if (!alive) return;
      const frameStart = performance.now();
      // Clamp at 0 as well as at 0.1: a frame timestamp that ever
      // lands behind the previous one (clock restore, throttled tab)
      // must idle the frame, never run the simulation backwards.
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      // Substep the simulation at a fixed 120 Hz so movement, strides
      // and attack poses advance in small even increments whatever the
      // display's refresh rate or frame-time jitter — motion never
      // lurches when a frame arrives late.
      const steps = Math.max(1, Math.min(8, Math.ceil(dt / (1 / 120))));
      const sub = dt / steps;
      if (fxReadyRef.current) {
        for (let i = 0; i < steps; i++) stepBattle(s, sub);
      }
      for (const f of s.fx) playFx(f);
      s.fx.length = 0;
      const canvas = canvasRef.current;
      const g = canvas?.getContext("2d");
      if (g) {
        // Battle camera (engine BATTLE_ZOOM/VIEW): pulled back to
        // 0.68x so the player's field of view widens — the visible
        // window starts at world (-254, -132) and spans ~1471x735;
        // clientToLocal inverts the same transform for taps/drags.
        const zs = renderScale * BATTLE_ZOOM;
        g.setTransform(zs, 0, 0, zs, -BATTLE_VIEW_X * zs, -BATTLE_VIEW_Y * zs);
        drawScene(g, s, assets, now);
      }
      hudAcc += dt;
      if (hudAcc > 0.12) {
        hudAcc = 0;
        const next = snapshot(s);
        if (!hudEqual(lastHudRef.current, next)) {
          lastHudRef.current = next;
          setHud(next);
        }
      }
      if (s.phase !== "fighting" && !finished) {
        finished = true;
        lastHudRef.current = snapshot(s);
        setHud(lastHudRef.current);
        const result: BattleResult = {
          won: s.phase === "won",
          wavesCleared: s.wavesCleared,
          totalWaves: s.totalWaves,
          coinsEarned: s.coinsEarned,
          bossKills: s.bossKills,
          bossDamage: Math.round(s.bossDamageDealt),
          reactionCount: s.reactionCount,
          reactionCounts: { ...s.reactionCounts },
          seenTypes: Array.from(s.seenTypes),
          timedOut: s.timedOut,
        };
        window.setTimeout(() => {
          if (alive) finishRef.current(result);
        }, 1400);
      }
      // Judge frame health (fighting only; pause/menu frames say
      // nothing about battle load).
      if (s.phase === "fighting" && !s.paused && dt > 0 && dt < 0.09) {
        intervalEma += (dt * 1000 - intervalEma) * 0.08;
        workEma += (performance.now() - frameStart - workEma) * 0.08;
        if (judgeCooldown > 0) {
          judgeCooldown -= 1;
        } else if (++judgeFrames >= 45) {
          judgeFrames = 0;
          if (intervalEma > 19 && scaleFactor > 0.55) {
            scaleFactor = Math.max(0.55, scaleFactor * 0.85);
            fitCanvas();
            judgeCooldown = 90;
            upStreak = 0;
          } else if (workEma < 5 && intervalEma < 17.5 && scaleFactor < 1) {
            if (++upStreak >= 3) {
              scaleFactor = Math.min(1, scaleFactor * 1.12);
              fitCanvas();
              judgeCooldown = 90;
              upStreak = 0;
            }
          } else {
            upStreak = 0;
          }
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sync = () => {
    const s = stateRef.current;
    if (!s) return;
    const next = snapshot(s);
    if (!hudEqual(lastHudRef.current, next)) {
      lastHudRef.current = next;
      setHud(next);
    }
  };

  // Map a client (screen) point into stage-local CSS pixels plus world
  // coordinates. The canvas is a landscape box; when the stage has
  // rotated the game 90° (portrait phone), getBoundingClientRect
  // returns the rotated bounding box with the axes swapped, so map the
  // point back through the rotation (stage uses rotate(90deg), so local
  // (x, y) lands at screen offset (dispH - y, x) inside the box).
  // Without the stage rotation the rect is the box itself. The canvas
  // uses object-fit: contain, so map through the letterboxed area.
  // Short-lived rect cache (2026-12-18 卡顿优化）: pointermove
  // bursts during a drag each forced a layout read; the canvas
  // box cannot move mid-drag, so reuse the rect for 400 ms.
  const rectCacheRef = useRef<{ rect: DOMRect; at: number } | null>(null);
  const clientToLocal = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const nowMs = performance.now();
    let rect: DOMRect;
    if (rectCacheRef.current && nowMs - rectCacheRef.current.at < 400) {
      rect = rectCacheRef.current.rect;
    } else {
      rect = canvas.getBoundingClientRect();
      rectCacheRef.current = { rect, at: nowMs };
    }
    let px: number;
    let py: number;
    let dispW: number;
    let dispH: number;
    if (rect.height > rect.width) {
      dispW = rect.height;
      dispH = rect.width;
      px = clientY - rect.top;
      py = dispH - (clientX - rect.left);
    } else {
      dispW = rect.width;
      dispH = rect.height;
      px = clientX - rect.left;
      py = clientY - rect.top;
    }
    // Invert the battle camera: the letterboxed contain scale
    // times BATTLE_ZOOM, with the origin shifted by the view
    // window offset, so worldX/worldY and the drag overlay's
    // ox + worldX * scale math land exactly where the widened
    // scene draws them.
    const contain = Math.min(dispW / W, dispH / H);
    const scale = contain * BATTLE_ZOOM;
    if (!(scale > 0) || !Number.isFinite(scale)) return null;
    const ox = (dispW - W * contain) / 2 - BATTLE_VIEW_X * scale;
    const oy = (dispH - H * contain) / 2 - BATTLE_VIEW_Y * scale;
    return { px, py, scale, ox, oy, worldX: (px - ox) / scale, worldY: (py - oy) / scale };
  };

  const onCanvasTap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s) return;
    // A second finger tapping the field mid-drag must not release
    // or disarm anything under the dragging finger.
    if (dragRef.current && dragRef.current.pointerId !== e.pointerId) return;
    audio.unlock();
    // Tapping open ground just lowers any raised card.
    setRaised(null);
    const loc = clientToLocal(e.clientX, e.clientY);
    if (!loc) return;
    if (!isDropCenterOnScreen(loc.worldX, loc.worldY)) return;
    tapBattle(s, loc.worldX, loc.worldY);
    sync();
  };

  const cardBarRef = useRef<HTMLDivElement | null>(null);
  const skillRowRef = useRef<HTMLDivElement | null>(null);
  const normalRowRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<(DragInfo & { move: (e: PointerEvent) => void; end: (e: PointerEvent) => void; cancel: (e: PointerEvent) => void }) | null>(null);
  const suppressClickRef = useRef(false);
  const [dragUi, setDragUi] = useState<DragInfo | null>(null);
  const dragRafRef = useRef(0);

  useEffect(() => {
    return () => {
      const d = dragRef.current;
      if (d) {
        window.removeEventListener("pointermove", d.move);
        window.removeEventListener("pointerup", d.end);
        window.removeEventListener("pointercancel", d.cancel);
        dragRef.current = null;
      }
    };
  }, []);

  const castDragged = (d: DragInfo, x: number, y: number) => {
    const s = stateRef.current;
    if (!s) return;
    audio.unlock();
    if (d.kind === "skill") {
      const card = skillById(d.id);
      if (card.target === "full") {
        selectSkill(s, d.id); // full-screen cards cast on select
      } else {
        // Area cards can only land on the ground road: snap the drop
        // Y to the road surface here too (the engine snaps again).
        const castY = isAreaCardTarget(card.target) ? ROAD_Y : y;
        // Arm exactly this card (never toggle it off), then release at
        // the drop point through the normal tap path.
        if (s.castingSkill !== d.id) selectSkill(s, d.id);
        if (s.castingSkill === d.id) tapBattle(s, x, castY);
        // If the cast failed (no valid target at the drop point), the
        // engine leaves the card armed — disarm it, so a failed drag
        // changes nothing and a later tap can never release it.
        if (s.castingSkill === d.id) selectSkill(s, d.id);
      }
    } else if (d.uid !== null) {
      const card = normalById(d.id);
      if (card.target === "instant") {
        selectNormal(s, d.uid); // instant cards cast on select
      } else {
        const castY = isAreaCardTarget(card.target) ? ROAD_Y : y;
        if (s.castingNormalUid !== d.uid) selectNormal(s, d.uid);
        if (s.castingNormalUid === d.uid) tapBattle(s, x, castY);
      }
    }
    // The arming helpers post a "selected" hint; in the drag flow that
    // hint is stale the moment it appears — drop it.
    if (s.message.includes("松手释放")) s.messageT = 0;
    sync();
  };

  // Press-and-drag a hand card onto the battlefield to cast it there:
  // the card ghost follows the finger with a landing/range preview,
  // releasing over the battlefield casts, and releasing back over the
  // card bar (or with the drop centre outside the visible screen,
  // isDropCenterOnScreen) cancels with no cost, no cooldown. The
  // centre may hug any screen edge; the range ring may hang off it.
  // Works for touch and mouse. A plain tap keeps the old behaviour
  // (arm the card, then tap the battlefield).
  const beginDrag = (
    e: React.PointerEvent,
    info: { kind: "skill" | "normal"; id: number; uid: number | null; star: number },
  ) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // Multi-touch guard: while one finger owns a drag, a second
    // finger pressing another card must not steal or overwrite the
    // drag state (its move/up/cancel are ignored entirely).
    if (dragRef.current) return;
    const s = stateRef.current;
    if (!s || s.paused || s.phase !== "fighting") return;
    // Skill cards are never drag-blocked by their looping CD
    // instances — only the element cost gates a fresh cast (the
    // engine checks that at cast time).
    const loc = clientToLocal(e.clientX, e.clientY);
    if (!loc) return;
    const d: DragInfo = {
      ...info,
      pointerId: e.pointerId,
      startX: loc.px,
      startY: loc.py,
      x: loc.px,
      y: loc.py,
      active: false,
      worldX: loc.worldX,
      worldY: loc.worldY,
      valid: false,
      scale: loc.scale,
      ox: loc.ox,
      oy: loc.oy,
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== d.pointerId) return;
      const l = clientToLocal(ev.clientX, ev.clientY);
      if (!l) return;
      const stepX = l.px - d.x;
      d.x = l.px;
      d.y = l.py;
      d.worldX = l.worldX;
      d.worldY = l.worldY;
      d.scale = l.scale;
      d.ox = l.ox;
      d.oy = l.oy;
      if (d.scrollLocked) {
        // Manual row scrolling: the finger's local-X travel moves
        // the row the opposite way, 1:1, so every card stays
        // reachable without the browser ever owning the gesture.
        const el = d.kind === "skill" ? skillRowRef.current : normalRowRef.current;
        if (el) {
          el.scrollLeft -= stepX;
        }
        return;
      }
      if (!d.active && Math.hypot(l.px - d.startX, l.py - d.startY) > 12) {
        const barTop0 = cardBarRef.current?.offsetTop ?? Number.POSITIVE_INFINITY;
        if (
          props.training &&
          Math.abs(l.px - d.startX) > Math.abs(l.py - d.startY) * 1.4 &&
          l.py >= barTop0 - 2
        ) {
          // Horizontal swipe along a training row scrolls through
          // all 16 skill cards / all 24 normal cards (6 x 1-4
          // stars); never casts.
          // This MUST stay manual (touch-none on the cards): the
          // stage is rotate(90deg) on a portrait phone, so native
          // touch-pan-x matches the CAST direction on screen (local
          // up = screen sideways) — the browser hijacked every
          // drag-out as a pan, fired pointercancel, and no training
          // skill card could be released (2026-12-14).
          d.scrollLocked = true;
          const el = d.kind === "skill" ? skillRowRef.current : normalRowRef.current;
          if (el) {
            el.scrollLeft -= l.px - d.startX;
            }
          return;
        }
        d.active = true;
      }
      if (d.active) {
        const barTop = cardBarRef.current?.offsetTop ?? Number.POSITIVE_INFINITY;
        d.valid = isDropCenterOnScreen(l.worldX, l.worldY) && l.py < barTop - 2;
        // Coalesce to one React render per animation frame
        // (2026-12-18 卡顿优化）: pointermove can fire far faster
        // than the display, and each setDragUi reconciled the
        // whole HUD. The ghost still tracks the finger 1:1 at
        // display rate; the release point is recomputed in end().
        if (!dragRafRef.current) {
          dragRafRef.current = requestAnimationFrame(() => {
            dragRafRef.current = 0;
            if (dragRef.current?.pointerId === d.pointerId) setDragUi({ ...d });
          });
        }
      }
    };
    // Shared teardown for pointerup / pointercancel. Only `end`
    // (a real pointerup) may cast; `cancel` never does.
    const cleanupDrag = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", cancel);
      if (dragRef.current?.pointerId === d.pointerId) dragRef.current = null;
      if (dragRafRef.current) {
        cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = 0;
      }
      setDragUi(null);
      if (d.scrollLocked || d.active) {
        // Swallow the click the browser may still fire on the card
        // the gesture started on, so neither a scroll swipe nor a
        // cancelled drag raises/arms it.
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
      }
      if (d.active) setRaised(null);
    };
    // pointercancel (browser took the gesture over: scroll hijack,
    // system gesture, touch interrupted) only cancels the drag —
    // it must NEVER release the card, however valid the last
    // position looked (2026-12-21).
    const cancel = (ev: PointerEvent) => {
      if (ev.pointerId !== d.pointerId) return;
      cleanupDrag();
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== d.pointerId) return;
      // Decide cast-vs-cancel from the RELEASE point itself, mapped
      // through the same equal-ratio conversion: the last move event
      // can lag where the finger actually left the screen, and a
      // release over the card bar or with the centre off-screen must cancel
      // even if the final move still looked valid.
      const l = clientToLocal(ev.clientX, ev.clientY);
      if (l) {
        d.x = l.px;
        d.y = l.py;
        d.worldX = l.worldX;
        d.worldY = l.worldY;
        d.scale = l.scale;
        d.ox = l.ox;
        d.oy = l.oy;
        if (d.active) {
          const barTop = cardBarRef.current?.offsetTop ?? Number.POSITIVE_INFINITY;
          d.valid = isDropCenterOnScreen(l.worldX, l.worldY) && l.py < barTop - 2;
        }
      }
      cleanupDrag();
      if (d.active && d.valid) castDragged(d, d.worldX, d.worldY);
    };
    dragRef.current = { ...d, move, end, cancel };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", cancel);
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
      return;
    }
    // Fullscreen the whole stage (not just the battle wrap) so the forced
    // landscape rotation stays applied in fullscreen too.
    const el =
      document.querySelector<HTMLElement>("[data-landscape-stage]") ?? wrapRef.current;
    if (el) void el.requestFullscreen().catch(() => {});
  };

  const s = stateRef.current;
  // Bottom bar single zone: whichever card family the bottom-left
  // toggle has selected fills the one zone — the normal hand, or
  // the skill deck as round medallions (8 in a real battle; all 16
  // advanced + legendary in the training camp, shrunk a step and
  // horizontally scrollable so every card stays reachable).
  const skillList = props.deck;
  // Card heights for the battle bar: normal cards first took the
  // advanced/legendary medallion height (user, 2026-12-14), then
  // read a touch small at that size, so the normal hand sits one
  // step larger, keeping the portrait aspect (width scales with
  // height) instead of being cropped or stretched. (Briefly bumped
  // up with the 2026-12-16 zoom-in passes; restored when the user
  // corrected the direction — 视野变大， chrome stays compact so
  // the widened battlefield is what grows.)
  const cardHeight = props.training ? 46 : 52;
  const normalCardHeight = props.training ? 52 : 60;
  const normalCardWidth = props.training ? 40 : 46;
  // Shield-plaque HP fill (top-left HUD): eased nowhere — it mirrors
  // the raw HUD snapshot; the canvas crystal cluster does the easing.
  const hpFrac = Math.max(
    0,
    Math.min(1, (hud?.towerHp ?? props.towerMax) / Math.max(1, hud?.towerMax ?? props.towerMax)),
  );
  const hpLow = hpFrac <= 0.3;

  // Next-wave preview: in the last 10 s of the wave countdown,
  // summarise the incoming wave from the level's own wave table —
  // monster types with counts, plus elite / Boss flags — so the
  // player can decide which control card and elements to hold. The
  // next wave spawns when the countdown ends whether or not the
  // current wave is cleared. hud.wave is the 1-based current wave,
  // so the next wave's composition sits at that same 0-based index.
  const nextWaveComp = (() => {
    if (!hud || props.training || hud.nextWaveIn === null || hud.nextWaveIn > 10) return null;
    const list = props.waves[hud.wave];
    if (!list || list.length === 0) return null;
    const counts = new Map<string, number>();
    for (const k of list) counts.set(k, (counts.get(k) ?? 0) + 1);
    const entries = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const elites = list.filter((k) => MONSTER_TYPES[k]?.tier === "精英").length;
    const boss = list.some((k) => MONSTER_TYPES[k]?.tier === "Boss");
    return { entries, total: list.length, elites, boss };
  })();

  return (
    <div ref={wrapRef} className="relative h-full w-full select-none overflow-hidden bg-[#050a18]">
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        role="button"
        className="block h-full w-full touch-none object-contain"
        onPointerDown={onCanvasTap}
        aria-label="战场：把手牌拖到战场上松手释放，范围卡只能落在地面道路上"
      />

      {/* Top HUD — reference-image layout, flush to the edges: shield
          HP plaque alone at the top-left, WAVE banner flush against
          the top edge at the horizontal centre, the round CD
          slot row always present below it at the top centre, and exactly three
          round buttons (pause / speed / fullscreen) at the top-right.
          No caption line, no coin text row, no exit pill (exiting
          lives in the pause panel). The bar itself lets canvas taps
          pass through; only the buttons take pointer events. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 px-1.5 pb-4 pt-1.5">
        {/* Looping CD instances, centered just below the top HUD row
            (clear of the HP / WAVE plaques so they never cover it):
            one small circle per manual skill cast — the card's
            artwork cropped round plus its countdown seconds, nothing
            else. When a circle's seconds run out the card re-casts
            itself at its original spot and the countdown restarts.
            The row is ALWAYS on screen: when fewer than five loops
            are running, empty dim medallion slots fill it out to
            five, exactly as the reference shows. Kept tiny and
            tightly packed so a long late-game battle can hold many
            of them. */}
        <div
          className="absolute left-1/2 top-[50px] flex max-w-[430px] -translate-x-1/2 flex-wrap justify-center gap-1"
          aria-label="循环释放中的技能卡冷却"
        >
          {(hud?.loops ?? []).map((l) => {
              const legendary = skillById(l.id).tier === "传说";
              return (
                <span
                  key={l.uid}
                  className={`relative block h-[28px] w-[28px] shrink-0 overflow-hidden rounded-full border-[3px] border-[#241133] shadow-[0_3px_0_#241133] ${
                    legendary ? "bg-[#ffd23f]" : "bg-[#4a3aa8]"
                  }`}
                >
                  <span className="absolute inset-0 bg-[#4a3aa8]">
                    <CardMotif kind="skill" id={l.id} className="h-full w-full" />
                  </span>
                  <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-[11px] font-bold leading-none text-white">
                    {Math.max(1, Math.ceil(l.t))}
                  </span>
                </span>
              );
            })}
          {Array.from({ length: Math.max(0, 5 - (hud?.loops.length ?? 0)) }, (_, i) => (
            <span
              key={`cdslot-${i}`}
              aria-hidden
              className="crystal-btn flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-[10px] leading-none text-sky-100/40"
            >
              ☾
            </span>
          ))}
        </div>
        {hud?.message && (
          <div className="crystal-panel absolute left-1/2 top-[84px] max-w-[72%] -translate-x-1/2 truncate rounded-md px-2 py-0.5 text-center text-xs text-sky-100/90">
            {hud.message}
          </div>
        )}
        {/* 世界挑战 world-boss run: live 本场伤害 counter — this is
            what gets deducted from the one shared server HP bar. */}
        {props.worldBossSeconds && hud && (
          <div
            aria-label={`世界挑战本场已对星渊魔君造成 ${formatCombatNumber(hud.bossDamage)} 点伤害，剩余 ${hud.timeLeft ?? 0} 秒`}
            className="crystal-panel absolute left-1/2 top-[110px] -translate-x-1/2 whitespace-nowrap rounded-md px-3 py-1.5 text-center text-sm font-bold leading-none text-rose-100"
          >
            🌍 星渊魔君 本场伤害 {formatCombatNumber(hud.bossDamage)}
            <span className="ml-2 text-sky-100/90">⏱ {hud.timeLeft ?? 0} 秒</span>
          </div>
        )}
        {/* Boss warning: final wave (the level's only Boss) is next
            on the countdown, or the Boss is already on the field. */}
        {!props.training && !props.worldBossSeconds && hud && hud.phase === "fighting" && (hud.bossAlive || (hud.bossIncoming && hud.nextWaveIn !== null && hud.nextWaveIn <= 10)) && (
          <div
            role="alert"
            aria-label={
              hud.bossAlive
                ? "警告：骨龙 Boss 正在场上"
                : "警告：下一波是最后一波，骨龙 Boss 将随波次出现"
            }
            className="absolute left-1/2 top-[110px] -translate-x-1/2 whitespace-nowrap rounded-md border border-rose-300/60 bg-[#3d1220]/85 px-2.5 py-1 text-[11px] font-bold leading-none text-rose-100 shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
          >
            {hud.bossAlive
              ? "⚠️ 骨龙 Boss 在场！"
              : "⚠️ 下一波是 Boss 波（最后一波）"}
          </div>
        )}
        {/* Whole-level time limit (levels past 75 / 125): remaining
            time, red under a minute — timeout loses the battle. */}
        {hud?.timeLeft !== null && hud?.timeLeft !== undefined && (
          <div
            aria-label={`本关剩余时间 ${Math.floor(hud.timeLeft / 60)} 分 ${hud.timeLeft % 60} 秒，超时失败`}
            className={`crystal-panel absolute right-1.5 top-[46px] rounded-md px-2 py-1 text-[11px] font-bold leading-none ${
              hud.timeLeft <= 60 ? "text-rose-300" : "text-sky-100/90"
            }`}
          >
            ⏱ {Math.floor(hud.timeLeft / 60)}:{String(hud.timeLeft % 60).padStart(2, "0")}
          </div>
        )}
        {/* 元素反应计数牌 + 连锁池 (2026-12-21 card-pool
            auto-judgment): always on screen under the top-right
            buttons (below the time chip when the level is timed).
            Line 1 confirms reactions triggered; line 2 shows the
            pool of recently released card elements the system will
            judge the next elemental hit against. */}
        <div
          aria-label={`本局元素反应已触发 ${hud?.reactionCount ?? 0} 次${hud?.lastReactionName ? `，最近一次是${hud.lastReactionName}` : "，还没有触发过"}。连锁池里有${hud?.reactionPool?.length ? hud.reactionPool.map((e) => REACTION_ELEMENT_META[e.element as keyof typeof REACTION_ELEMENT_META]?.label ?? e.element).join("、") : "没有元素"}：释放带元素的卡进池，再放能配对的卡命中怪物，系统自动同时触发多个反应`}
          className={`crystal-panel absolute right-1.5 rounded-md px-2 py-1 text-[11px] font-bold leading-none text-sky-100/90 ${
            hud?.timeLeft !== null && hud?.timeLeft !== undefined ? "top-[74px]" : "top-[46px]"
          }`}
          style={
            hud?.lastReactionColor
              ? { borderColor: hud.lastReactionColor, boxShadow: `0 3px 0 #241133, 0 0 10px ${hud.lastReactionColor}66` }
              : undefined
          }
        >
          <span key={hud?.reactionCount ?? 0} className="reaction-chip-pop whitespace-nowrap">
            🌈 元素反应 ×{hud?.reactionCount ?? 0}
            <span style={hud?.lastReactionColor ? { color: hud.lastReactionColor } : undefined}>
              {" "}· 最近：{hud?.lastReactionName ?? "—"}
            </span>
          </span>
          <span className="mt-1 block whitespace-nowrap text-[10px] leading-none text-sky-100/85">
            连锁池：
            {hud?.reactionPool?.length
              ? hud.reactionPool.map((e) => {
                  const meta = REACTION_ELEMENT_META[e.element as keyof typeof REACTION_ELEMENT_META];
                  return (
                    <span key={e.element} style={{ color: meta?.color }} className="ml-1 font-bold">
                      {meta?.icon}
                      {meta?.label} {e.remain}s
                    </span>
                  );
                })
              : "空（放带元素的卡入池）"}
          </span>
        </div>
        {/* Shield HP plaque flush at the top-left (the WAVE banner
            inside this row is absolutely pinned to the top centre) —
            the only HP readout on the whole page (the duplicate
            crystal cluster at the tower base is gone) and no
            caption line under them, exactly as in the reference. */}
        <div className="flex items-stretch gap-1.5">
            {/* Shield plaque: silver-blue metal frame (double ring +
                end rivets), a gradient shield with a crescent facet,
                tabular numbers with thousand separators, and a
                taller glossed fill bar with a pale damage-ghost that
                drains behind the real fill. Under 30% the whole
                plaque shifts to a pulsing red warning. */}
            <div
              className={`relative flex items-center gap-[7px] rounded-[7px] py-[5px] pl-[5px] pr-[9px] ${
                hpLow
                  ? "hp-low-pulse border border-rose-300/60 bg-[#2a0d18]/70 shadow-[inset_0_1px_0_rgba(254,205,211,0.28),0_2px_8px_rgba(0,0,0,0.45)] backdrop-blur-[2px]"
                  : "crystal-panel"
              }`}
              aria-label={`高塔生命 ${formatCombatNumber(hud?.towerHp ?? props.towerMax)} / ${formatCombatNumber(hud?.towerMax ?? props.towerMax)}`}
            >
              <span aria-hidden className="absolute -left-[3px] top-1/2 h-[5px] w-[5px] -translate-y-1/2 rotate-45 border border-sky-100/50 bg-[#7ea6d8] shadow-[0_0_4px_rgba(125,211,252,0.6)]" />
              <span aria-hidden className="absolute -right-[3px] top-1/2 h-[5px] w-[5px] -translate-y-1/2 rotate-45 border border-sky-100/50 bg-[#7ea6d8] shadow-[0_0_4px_rgba(125,211,252,0.6)]" />
              <svg
                aria-hidden
                viewBox="0 0 24 28"
                className="h-[27px] w-[23px] shrink-0 drop-shadow-[0_0_6px_rgba(125,211,252,0.65)]"
              >
                <defs>
                  <linearGradient id="hpShieldMetal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#dbeafe" />
                    <stop offset="45%" stopColor="#8fb4e2" />
                    <stop offset="100%" stopColor="#4a6fa0" />
                  </linearGradient>
                  <linearGradient id="hpShieldFace" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={hpLow ? "#fb7185" : "#60a5fa"} />
                    <stop offset="55%" stopColor={hpLow ? "#be123c" : "#2563eb"} />
                    <stop offset="100%" stopColor={hpLow ? "#881337" : "#172f66"} />
                  </linearGradient>
                </defs>
                <path d="M12 1.2 21.2 4.4v8.3c0 6.6-3.5 11-9.2 13.7C6.3 23.7 2.8 19.3 2.8 12.7V4.4Z" fill="url(#hpShieldMetal)" />
                <path d="M12 3.6 18.9 6v6.7c0 5.2-2.8 8.9-6.9 11.2-4.1-2.3-6.9-6-6.9-11.2V6Z" fill="url(#hpShieldFace)" />
                <path d="M14.9 7.2a5.4 5.4 0 1 0 2.1 8.1 6.4 6.4 0 1 1-2.1-8.1Z" fill="#e0f2fe" opacity="0.9" />
                <path d="M12 3.6 18.9 6v6.7c0 .5 0 1-.1 1.5C15.9 11 13.6 7.4 12 3.6Z" fill="#ffffff" opacity="0.14" />
              </svg>
              <span className="flex flex-col gap-[4px]">
                <span
                  className="whitespace-nowrap text-[10px] font-bold leading-none tracking-[0.14em] text-sky-100/85"
                  style={{ textShadow: "0 1px 3px rgba(0,0,0,0.85)" }}
                >
                  HP{" "}
                  <span className={`text-[13px] tracking-normal ${hpLow ? "text-rose-100" : "text-white"}`}>
                    {formatCombatNumber(hud?.towerHp ?? props.towerMax)}
                  </span>
                  <span className="tracking-normal text-sky-200/75">
                    {" "}/ {formatCombatNumber(hud?.towerMax ?? props.towerMax)}
                  </span>
                </span>
                <span className="relative h-[7px] w-[118px] overflow-hidden rounded-full border border-sky-100/25 bg-[#04101f]/90 shadow-[inset_0_2px_3px_rgba(0,0,0,0.75)]">
                  <span
                    aria-hidden
                    className="absolute inset-y-0 left-0 rounded-full bg-rose-100/45 transition-[width] duration-700 ease-out"
                    style={{ width: `${hpFrac * 100}%` }}
                  />
                  <span
                    className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-200 ease-out"
                    style={{
                      width: `${hpFrac * 100}%`,
                      background: hpLow
                        ? "linear-gradient(180deg,#fda4af 0%,#f43f5e 45%,#be123c 100%)"
                        : "linear-gradient(180deg,#e0f2fe 0%,#7dd3fc 38%,#0284c7 100%)",
                      boxShadow: hpLow
                        ? "0 0 7px rgba(244,63,94,0.75), inset 0 1px 0 rgba(255,255,255,0.5)"
                        : "0 0 7px rgba(56,189,248,0.65), inset 0 1px 0 rgba(255,255,255,0.55)",
                    }}
                  />
                  <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-b from-white/35 to-transparent" />
                </span>
                {((hud?.towerShield ?? 0) > 0 || (hud?.phoenixRevivePct ?? 0) > 0) && (
                  <span className="whitespace-nowrap text-[9px] font-bold leading-none text-sky-100/90">
                    {(hud?.towerShield ?? 0) > 0 && <span className="text-sky-300">🛡️护盾 {hud?.towerShield}</span>}
                    {(hud?.towerShield ?? 0) > 0 && (hud?.phoenixRevivePct ?? 0) > 0 && " · "}
                    {(hud?.phoenixRevivePct ?? 0) > 0 && (
                      <span className="text-amber-300">🔥涅槃 {hud?.phoenixRevivePct}%</span>
                    )}
                  </span>
                )}
              </span>
            </div>
            {/* 波数牌 — B 卡通夸张风 (user-fixed 2026-12-18): flat
                yellow block, thick dark outline, hard shadow and
                chunky display type, matching the home panels; the
                old thin metal-gradient pointed banner is gone.
                Still pinned flush to the top edge, centred, and
                short enough that the CD row at top-[50px] stays
                clear below it. */}
            <div
              className="absolute left-1/2 top-0 z-10 flex -translate-x-1/2 flex-col items-center gap-[1px] rounded-b-[16px] border-[3px] border-t-0 border-[#241133] bg-[#ffd23f] px-3 pb-1.5 pt-1 shadow-[0_4px_0_#241133]"
              aria-label={`第 ${hud?.wave ?? 1} 波，共 ${hud?.totalWaves ?? props.waves.length} 波${
                hud?.spawnPaused
                  ? `，场上怪物过多（${hud.aliveCount} 只），暂停出怪和波次倒计时，总限时照常走`
                  : hud?.nextWaveIn !== null && hud?.nextWaveIn !== undefined
                    ? `，下一波 ${hud.nextWaveIn} 秒后到来，不管这一波清没清完`
                    : "，最后一波"
              }`}
            >
              <span className="whitespace-nowrap font-display text-[15px] font-black leading-none text-[#241133]">
                🌊 第{" "}
                <span key={hud?.wave ?? 1} className="power-pop text-[18px] text-[#c9184a]">
                  {hud?.wave ?? 1}
                </span>
                <span className="text-[12px]">/{hud?.totalWaves ?? props.waves.length} 波</span>
              </span>
              {/* Wave countdown: the next wave spawns when this
                  hits zero, cleared or not. */}
              <span
                className={`whitespace-nowrap rounded-full px-1.5 py-px text-[9px] font-black leading-none ${
                  hud?.nextWaveIn !== null && hud?.nextWaveIn !== undefined && hud.nextWaveIn <= 5
                    ? "bg-[#fa5252] text-white"
                    : "bg-[#241133]/10 text-[#5b4a00]"
                }`}
              >
                {props.training
                  ? "训练营"
                  : hud?.spawnPaused
                    ? "暂停出怪 · 怪太多"
                    : hud?.nextWaveIn !== null && hud?.nextWaveIn !== undefined
                      ? `下一波 ${hud.nextWaveIn}s`
                      : "最后一波 · Boss"}
              </span>
            </div>
        </div>
        {/* Exactly three round medallion buttons at the top-right
            (pause / speed / fullscreen) — no text row above them and
            no exit pill; exiting lives in the pause panel. */}
        <div className="pointer-events-auto ml-auto flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              aria-label={hud?.paused ? "继续战斗" : "暂停战斗"}
              className="crystal-btn flex h-9 w-9 items-center justify-center rounded-full text-[13px] text-sky-50 transition hover:brightness-125"
              onClick={() => {
                if (s) {
                  s.paused = !s.paused;
                  sync();
                }
              }}
            >
              {hud?.paused ? "▶" : "⏸"}
            </button>
            <button
              type="button"
              aria-label="切换战斗速度"
              className="crystal-btn flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-bold text-sky-50 transition hover:brightness-125"
              onClick={() => {
                if (s) {
                  s.speed = s.speed === 1 ? 2 : 1;
                  sync();
                }
              }}
            >
              {hud?.speed === 2 ? "2x" : "1x"}
            </button>
            <button
              type="button"
              aria-label="全屏"
              className="crystal-btn flex h-9 w-9 items-center justify-center rounded-full text-[13px] text-sky-50 transition hover:brightness-125"
              onClick={toggleFullscreen}
            >
              ⛶
            </button>
        </div>
      </div>

      {/* Training toolbar: reset the dummies, reset every cooldown,
          or clear all lingering effects/zones so the next card's
          effect can be watched on a clean field. */}
      {props.training && (
        <div className="absolute left-2 top-[64px] flex gap-1.5">
          <button
            type="button"
            aria-label="重置木桩"
            className="crystal-btn rounded-md px-2.5 py-1 text-xs font-bold text-sky-50 transition hover:brightness-125"
            onClick={() => {
              if (s) {
                resetTrainingDummies(s);
                sync();
              }
            }}
          >
            🪵 重置木桩
          </button>
          <button
            type="button"
            aria-label="重置全部卡牌冷却"
            className="crystal-btn rounded-md px-2.5 py-1 text-xs font-bold text-sky-50 transition hover:brightness-125"
            onClick={() => {
              if (s) {
                resetTrainingCooldowns(s);
                sync();
              }
            }}
          >
            ⏱ 重置 CD
          </button>
          <button
            type="button"
            aria-label="清空场上特效"
            className="crystal-btn rounded-md px-2.5 py-1 text-xs font-bold text-sky-50 transition hover:brightness-125"
            onClick={() => {
              if (s) {
                clearTrainingEffects(s);
                sync();
              }
            }}
          >
            🧹 清空特效
          </button>
        </div>
      )}

      {/* Training-only reaction rehearsal hint: how to set up each
          of the five reactions on the dummies and where the
          confirmation shows (big plate + counter chip top-right). */}
      {props.training && (
        <div
          aria-label="元素反应练习说明：连着释放不同元素的卡进连锁池，右上角看池子，再释放能配对的卡打中木桩，系统自动同时触发多个反应。蒸发水加火，超载雷加火，冻结冰加水，燃烧木加火，扩散风加任意元素。触发时木桩头顶飘大字，右上角计数增加"
          className="crystal-panel pointer-events-none absolute left-2 top-[98px] max-w-[318px] rounded-md px-2 py-1 text-[10px] font-bold leading-tight text-sky-100/95"
        >
          🌈 反应练习：连放不同元素的卡进连锁池（右上看池），再放配对卡打中木桩，系统自动同时触发多个
          <br />
          蒸发 水+火 · 超载 雷+火 · 冻结 冰+水 · 燃烧 木+火 · 扩散 风+任意元素
        </div>
      )}

      {/* Effect-loading gate: the battlefield is visible but the
          fight does not start (and cards cannot be cast) until the
          deck's effect frames/paintings have decoded. */}
      {fxLoad && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-black/45"
          role="status"
          aria-label={`特效加载中 ${fxLoad.done} / ${fxLoad.total}`}
        >
          <div className="crystal-panel crystal-cut flex w-[240px] flex-col items-center gap-2 px-5 py-4">
            <span className="font-display text-lg font-bold tracking-widest text-white">特效加载中</span>
            <span className="h-[7px] w-full overflow-hidden rounded-full border border-sky-100/25 bg-[#04101f]/90">
              <span
                className="block h-full rounded-full bg-gradient-to-b from-sky-100 via-sky-300 to-sky-600 transition-[width] duration-200"
                style={{ width: `${fxLoad.total ? Math.round((fxLoad.done / fxLoad.total) * 100) : 100}%` }}
              />
            </span>
            <span className="text-xs text-sky-100/85">
              {fxLoad.done} / {fxLoad.total} · 加载完自动开战（慢网最多等 9 秒）
            </span>
          </div>
        </div>
      )}

      {/* Paused / ended overlay. The pause panel is also where the
          exit lives now — the top bar carries no exit control. */}
      {hud?.paused && hud.phase === "fighting" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/35">
          <div className="crystal-panel crystal-cut flex flex-col items-center gap-3 px-6 py-4">
            <span className="font-display text-2xl font-bold tracking-widest text-white">已暂停</span>
            {/* Failure-reward preview: what settling right now pays,
                by waves held (earliest uncleared wave - 1); clearing
                all waves pays the full amounts. */}
            {!props.training && hud && (
              <div
                className="rounded-lg bg-black/30 px-3 py-2 text-center text-xs leading-relaxed text-sky-100/90"
                aria-label={`已守住 ${hud.wavesCleared} 波，现在失败可得金币奖励 ${coinReward(false, hud.wavesCleared, props.level.id, lotteryStats(props.lotteryLevels).coinGain)}、卡牌碎片 ${Math.round(fragmentReward(false, hud.wavesCleared, props.level.id) * (1 + lotteryStats(props.lotteryLevels).fragmentGain))}、魔法水晶球 ${crystalBallReward(false, hud.wavesCleared, props.level.id)} 个，通关全给`}
              >
                已守住 <b className="text-white">{hud.wavesCleared} / {hud.totalWaves} 波</b>
                （以最早没打死的那波为准）
                <br />
                现在失败可得：🪙 +
                {coinReward(false, hud.wavesCleared, props.level.id, lotteryStats(props.lotteryLevels).coinGain)}
                {" · "}🧩 +{Math.round(fragmentReward(false, hud.wavesCleared, props.level.id) * (1 + lotteryStats(props.lotteryLevels).fragmentGain))}
                {" · "}🔮 +{crystalBallReward(false, hud.wavesCleared, props.level.id)}
                <span className="text-sky-200/70">（另加击杀金币；通关全给）</span>
              </div>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="继续战斗"
                className="rounded-lg border border-sky-200/35 bg-[#16305c]/80 px-4 py-1.5 text-sm font-bold text-sky-50 transition hover:bg-[#1d4076]"
                onClick={() => {
                  if (s) {
                    s.paused = false;
                    sync();
                  }
                }}
              >
                ▶ 继续战斗
              </button>
              <button
                type="button"
                aria-label="退出战斗"
                className="rounded-lg border border-rose-300/25 bg-[#3d1220]/60 px-4 py-1.5 text-sm font-bold text-rose-100 transition hover:bg-[#571a2c]/80"
                onClick={props.onExit}
              >
                退出战斗
              </button>
            </div>
          </div>
        </div>
      )}
      {hud && hud.phase !== "fighting" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span
            className={`font-display rounded-lg px-6 py-3 text-3xl font-bold tracking-widest ${
              hud.phase === "won" ? "bg-amber-400/85 text-amber-950" : "bg-red-900/85 text-red-100"
            }`}
          >
            {props.worldBossSeconds
              ? hud.phase === "won"
                ? "星渊魔君倒下！"
                : hud.timedOut
                  ? "90 秒到 · 结算伤害"
                  : "高塔陷落 · 伤害照常计入"
              : hud.phase === "won"
                ? "守塔成功"
                : "高塔陷落"}
          </span>
        </div>
      )}

      {/* Next-wave preview chip: only during the between-wave rest,
          tucked under the top-left plaques — no existing element
          moves. Icons are the monsters' own model artwork. */}
      {nextWaveComp && (
        <div
          className="crystal-panel pointer-events-none absolute left-1.5 top-[52px] z-10 flex max-w-[52%] items-center gap-1.5 rounded-md px-1.5 py-1"
          aria-label={`下一波预告：共 ${nextWaveComp.total} 只怪物${nextWaveComp.entries
            .map(([k, n]) => `${MONSTER_TYPES[k]?.name ?? k} ${n} 只`)
            .join("、")}${nextWaveComp.elites > 0 ? `，含精英 ${nextWaveComp.elites} 只` : ""}${nextWaveComp.boss ? "，含 Boss" : ""}`}
        >
          <span className="shrink-0 whitespace-nowrap text-[10px] font-bold leading-none text-sky-100/90">
            下一波
          </span>
          <span className="flex items-center gap-1">
            {nextWaveComp.entries.slice(0, 4).map(([k, n]) => (
              <span key={k} className="flex items-center gap-0.5" title={MONSTER_TYPES[k]?.name ?? k}>
                <CartoonMonsterThumb type={k} size={20} className="h-[20px] w-[20px]" />
                <span className="text-[10px] font-bold leading-none text-white">×{n}</span>
              </span>
            ))}
            {nextWaveComp.entries.length > 4 && <span className="text-[10px] leading-none text-sky-200/80">…</span>}
          </span>
          {nextWaveComp.elites > 0 && (
            <span className="shrink-0 whitespace-nowrap rounded-sm bg-amber-400/20 px-1 py-px text-[9px] font-bold leading-none text-amber-200">
              精英×{nextWaveComp.elites}
            </span>
          )}
          {nextWaveComp.boss && (
            <span className="shrink-0 whitespace-nowrap rounded-sm bg-rose-500/25 px-1 py-px text-[9px] font-bold leading-none text-rose-200">
              Boss
            </span>
          )}
        </div>
      )}

      {/* Drag-to-cast preview: landing/range indicator on the battlefield
          plus a card ghost following the finger. Full-field cards
          (isFullFieldCard, user 2026-12-22) get NO range hint at the
          finger — no frame/ring/landing box/ground band/snap guide —
          only the card ghost and its 松手释放/松手取消 label. */}
      {dragUi?.active &&
        (() => {
          const isSkill = dragUi.kind === "skill";
          const card = isSkill ? skillById(dragUi.id) : normalById(dragUi.id);
          const rank = isSkill
            ? props.skillRanks[dragUi.id - 1] ?? 1
            : normalRankOf(props.normalRanks, dragUi.id, dragUi.star);
          const color = dragUi.valid ? (isSkill ? "#bfdbfe" : "#7dd3fc") : "#f87171";
          const cx = dragUi.ox + dragUi.worldX * dragUi.scale;
          // Area cards can only land on the ground road: their preview
          // ring is pinned to the road surface, and when the finger is
          // up in the air a guide line shows the point snapping down
          // to the ground (releasing there still casts — on the ground).
          const fullField = isFullFieldCard(dragUi.kind, dragUi.id, dragUi.star);
          const groundCard = isAreaCardTarget(card.target);
          const groundY = groundCard ? ROAD_Y : Math.max(240, Math.min(ROAD_Y, dragUi.worldY));
          const cyGround = dragUi.oy + groundY * dragUi.scale;
          const cyFree = dragUi.oy + dragUi.worldY * dragUi.scale;
          const snapped = !fullField && groundCard && dragUi.worldY < GROUND_TOP;
          const r = fullField ? 0 : previewRadius(dragUi.kind, dragUi.id, dragUi.star, rank);
          return (
            <>
              {!fullField && groundCard && (
                <div
                  className="pointer-events-none absolute z-10"
                  style={{
                    left: dragUi.ox + BATTLE_VIEW_X * dragUi.scale,
                    top: dragUi.oy + GROUND_TOP * dragUi.scale,
                    width: BATTLE_VIEW_W * dragUi.scale,
                    height: (GROUND_BOTTOM - GROUND_TOP) * dragUi.scale,
                    background: `${color}10`,
                    borderTop: `1px dashed ${color}88`,
                    borderBottom: `1px dashed ${color}88`,
                  }}
                />
              )}
              {snapped && dragUi.valid && (
                <div
                  className="pointer-events-none absolute z-10"
                  style={{
                    left: cx - 1,
                    top: cyFree,
                    width: 0,
                    height: Math.max(0, cyGround - cyFree),
                    borderLeft: `2px dashed ${color}`,
                  }}
                />
              )}
              {fullField ? null : card.target === "full" || card.target === "instant" ? (
                <div
                  className="pointer-events-none absolute z-10 rounded-md border-2 border-dashed"
                  style={{
                    left: dragUi.ox + BATTLE_VIEW_X * dragUi.scale,
                    top: dragUi.oy + BATTLE_VIEW_Y * dragUi.scale,
                    width: BATTLE_VIEW_W * dragUi.scale,
                    height: BATTLE_VIEW_H * dragUi.scale,
                    borderColor: color,
                    background: `${color}14`,
                  }}
                />
              ) : card.target === "line" ? (
                <div
                  className="pointer-events-none absolute z-10"
                  style={{
                    left: dragUi.ox + BATTLE_VIEW_X * dragUi.scale,
                    top: cyGround - 15 * dragUi.scale,
                    width: BATTLE_VIEW_W * dragUi.scale,
                    height: 30 * dragUi.scale,
                    background: `linear-gradient(to bottom, transparent, ${color}55, transparent)`,
                    borderTop: `1px solid ${color}`,
                    borderBottom: `1px solid ${color}`,
                  }}
                />
              ) : card.target === "target" ? (
                <div
                  className="pointer-events-none absolute z-10 rounded-full border-2"
                  style={{
                    left: cx - 17 * dragUi.scale,
                    top: cyFree - 17 * dragUi.scale,
                    width: 34 * dragUi.scale,
                    height: 34 * dragUi.scale,
                    borderColor: color,
                    background: `${color}18`,
                  }}
                />
              ) : (
                <div
                  className="pointer-events-none absolute z-10 rounded-full border-2"
                  style={{
                    left: cx - r * dragUi.scale,
                    top: cyGround - r * dragUi.scale,
                    width: r * 2 * dragUi.scale,
                    height: r * 2 * dragUi.scale,
                    borderColor: color,
                    background: `${color}18`,
                  }}
                />
              )}
              <div
                className="pointer-events-none absolute z-30 w-[54px]"
                style={{ left: dragUi.x - 27, top: dragUi.y - (isSkill ? 106 : 114) }}
              >
                <div
                  className={dragUi.valid ? "" : "opacity-80"}
                  style={dragUi.valid ? undefined : { filter: "drop-shadow(0 0 7px rgba(248,113,113,0.95))" }}
                >
                  {isSkill ? (
                    <div className="h-[54px] w-[54px]">
                      <SkillOrb card={skillById(dragUi.id)} />
                    </div>
                  ) : (
                    // Drag ghost one step up from the hand size,
                    // like the skill ghost.
                    <div className="mx-auto h-[62px] w-[48px]">
                      <NormalCardFace card={normalById(dragUi.id)} star={dragUi.star} rank={rank} variant="mini" />
                    </div>
                  )}
                </div>
                <div className="mt-1 rounded px-1 text-center text-[10px] font-bold" style={{ color, background: "rgba(0,0,0,0.55)" }}>
                  {dragUi.valid ? (fullField ? "松手释放" : snapped ? "范围卡只能在地面 · 已吸附到地面，松手释放" : groundCard ? "地面释放 · 松手释放" : "松手释放") : "松手取消"}
                </div>
              </div>
            </>
          );
        })()}

      {/* Card bar inside the game screen — original single-zone
          layout (restored 2026-12-14): ONE zone shows either the
          normal-card hand or the advanced/legendary skill
          medallions, never both together. The cards sit directly
          on the battlefield with no outer panel or frame around
          them (user, 2026-12-14). The toggle button sits at the
          bottom-left corner and names the zone it switches TO;
          the six-element counter strip stays pinned above the
          cards in both states; the draw pile keeps the right
          side, the next card generating from the bottom up inside
          it, no seconds anywhere, and the pet-skill button holds
          the bottom-right corner. Dragging a card out of whichever
          zone is showing casts it, exactly as before. */}
      <div ref={cardBarRef} className="absolute inset-x-0 bottom-0 px-2 pb-2 pt-1.5">
        <div className="flex items-stretch gap-2">
          {/* Bottom-left zone toggle: one button, labelled with the
              card family it switches to, with the current family
              named small underneath so the state is never ambiguous. */}
          <button
            type="button"
            aria-label={cardZone === "normal" ? "切换到高级/传说卡" : "切换到普通卡"}
            aria-pressed={cardZone === "skill"}
            className="crystal-btn flex w-[62px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-sky-50 transition hover:brightness-125 active:brightness-150"
            onClick={() => {
              setRaised(null);
              setCardZone((z) => (z === "normal" ? "skill" : "normal"));
            }}
          >
            <span aria-hidden className="text-[15px] leading-none text-sky-200">
              ⇄
            </span>
            <span className="text-center text-[11px] font-bold leading-tight">
              {cardZone === "normal" ? (
                <>
                  高级
                  <br />
                  传说卡
                </>
              ) : (
                "普通卡"
              )}
            </span>
            <span className="text-[9px] leading-none text-sky-100/60">
              {cardZone === "normal" ? "当前普通卡" : "当前技能卡"}
            </span>
          </button>

          {/* The single card zone, frameless: six-element stockpile
              strip on top (whole elements + particle progress
              toward the next one, 10 particles = 1 element —
              always visible, whichever family is showing), the
              selected family's cards below, both floating directly
              over the battlefield. */}
          <div className="flex min-w-0 flex-1 flex-col justify-end gap-1 px-1.5 pb-1 pt-1">
            <div
              className="flex items-center gap-x-2 px-0.5 [text-shadow:0_1px_3px_rgba(0,0,0,0.9),0_0_6px_rgba(0,0,0,0.7)]"
              aria-label="元素存量"
            >
              {ELEMENT_ORDER.map((key) => {
                const meta = ELEMENT_META[key];
                const count = hud?.elements[key] ?? 0;
                const pts = hud?.particles[key] ?? 0;
                return (
                  <span
                    key={key}
                    className="flex items-center gap-1 text-[10px] text-sky-50"
                    title={
                      key === "wind"
                        ? `风元素 ${count} 个，颗粒 ${Math.floor(pts)}/${PARTICLES_PER_ELEMENT}；释放技能卡时 ${WIND_SUBSTITUTE_RATE} 风可自动抵 1 个缺口元素`
                        : `${meta.label}元素 ${count} 个，颗粒 ${Math.floor(pts)}/${PARTICLES_PER_ELEMENT}`
                    }
                    aria-label={
                      key === "wind"
                        ? `风元素 ${count} 个，${WIND_SUBSTITUTE_RATE} 风可抵 1 个缺口元素`
                        : `${meta.label}元素 ${count} 个`
                    }
                  >
                    <span
                      aria-hidden
                      className="h-3 w-3 shrink-0"
                      style={{
                        clipPath: "polygon(50% 0%, 100% 38%, 50% 100%, 0% 38%)",
                        background: `linear-gradient(180deg, rgba(255,255,255,0.92) 0%, ${meta.color} 42%, ${meta.color} 100%)`,
                        filter: `drop-shadow(0 0 4px ${meta.color})`,
                      }}
                    />
                    <span className="text-[10px] font-bold leading-none" style={{ color: meta.color }}>
                      {meta.label}
                    </span>
                    <b className="text-[11px] leading-none">{count}</b>
                    <span className="relative h-1 w-4 overflow-hidden rounded-full bg-slate-950/55 shadow-[inset_0_1px_2px_rgba(0,0,0,0.6),0_0_0_1px_rgba(186,230,253,0.18)]">
                      <span
                        className="absolute inset-y-0 left-0 rounded-full"
                        style={{
                          width: `${(pts / PARTICLES_PER_ELEMENT) * 100}%`,
                          background: `linear-gradient(180deg, rgba(255,255,255,0.75), ${meta.color})`,
                        }}
                      />
                    </span>
                  </span>
                );
              })}
              <span className="ml-auto shrink-0 text-[10px] font-bold leading-none text-sky-100/70">
                {cardZone === "normal"
                  ? props.training
                    ? "普通卡 · 6 张 × 1-4 星（横滑选星）"
                    : "普通卡"
                  : props.training
                    ? `高级 / 传说卡 · ${skillList.length} 张`
                    : "高级 / 传说卡"}
              </span>
            </div>
            {/* pt-3 leaves headroom so a tap-raised card is never
                clipped by the row's overflow box. */}
            {cardZone === "skill" ? (
              // Training camp: press-and-swipe left/right along the
              // row to browse all 16 cards, drag up onto the
              // battlefield to cast — no arrow paging (2026-12-14).
              <div
                ref={skillRowRef}
                aria-label={props.training ? `高级/传说卡共 ${skillList.length} 张，按住左右滑动查看全部，向上拖到战场释放` : undefined}
                className="slim-scroll flex min-w-0 flex-1 touch-none gap-1.5 overflow-x-auto pb-0.5 pt-3"
                onWheel={(e) => {
                  const el = skillRowRef.current;
                  if (props.training && el && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                    el.scrollLeft += e.deltaY;
                  }
                }}
              >
                {skillList.map((id) => {
                  const card = skillById(id);
                  const isRaised = raised === `s${id}`;
                  return (
                    <div
                      key={id}
                      style={{ height: cardHeight, width: cardHeight }}
                      className={`shrink-0 touch-none transition-transform duration-150 ${
                        isRaised ? "-translate-y-2" : ""
                      } ${dragUi?.active && dragUi.kind === "skill" && dragUi.id === id ? "opacity-40" : ""}`}
                      onPointerDown={(e) => beginDrag(e, { kind: "skill", id, uid: null, star: 0 })}
                    >
                      <SkillOrb
                        card={card}
                        armed={isRaised}
                        ariaLabel={`技能卡 ${card.name}，拖到战场释放`}
                        onClick={() => {
                          if (suppressClickRef.current) return;
                          // A tap only raises/lowers the card — casting
                          // is drag-only.
                          setRaised((prev) => (prev === `s${id}` ? null : `s${id}`));
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div
                ref={normalRowRef}
                aria-label={props.training ? "普通卡共 24 张，6 张各 1 到 4 星，按住左右滑动选星级，向上拖到战场释放" : undefined}
                className={`slim-scroll flex min-w-0 gap-1.5 overflow-x-auto pb-0.5 pt-3 ${props.training ? "touch-none justify-start" : "justify-center"}`}
                onWheel={(e) => {
                  const el = normalRowRef.current;
                  if (props.training && el && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                    el.scrollLeft += e.deltaY;
                  }
                }}
              >
                {(hud?.hand ?? []).map((h) => {
                  const card = normalById(h.id);
                  const isRaised = raised === `n${h.uid}`;
                  return (
                    <div
                      key={h.uid}
                      style={{ height: normalCardHeight, width: normalCardWidth }}
                      className={`shrink-0 touch-none transition-transform duration-150 ${
                        isRaised ? "-translate-y-2" : ""
                      } ${dragUi?.active && dragUi.kind === "normal" && dragUi.uid === h.uid ? "opacity-40" : ""}`}
                      onPointerDown={(e) => beginDrag(e, { kind: "normal", id: h.id, uid: h.uid, star: h.star })}
                    >
                      <NormalCardFace
                        card={card}
                        star={h.star}
                        rank={normalRankOf(props.normalRanks, h.id, h.star)}
                        variant="mini"
                        armed={isRaised}
                        ariaLabel={`普通卡 ${card.name} ${h.star} 星，拖到战场释放`}
                        onClick={() => {
                          if (suppressClickRef.current) return;
                          // A tap only raises/lowers the card — casting
                          // is drag-only.
                          setRaised((prev) => (prev === `n${h.uid}` ? null : `n${h.uid}`));
                        }}
                      />
                    </div>
                  );
                })}
                {(hud?.hand.length ?? 0) === 0 && (
                  <p
                    style={{ height: normalCardHeight }}
                    className="flex items-center px-2 text-xs text-white/70"
                  >
                    暂无普通卡，等右侧牌堆生成发放
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Draw pile, far right: a card-back stack as tall as the
              card zone (offset edge lines on its right side sell the
              stack). The NEXT card's own face generates from the
              bottom up inside it — a faint full-face ghost sits
              underneath and the real face is clipped in from the
              bottom edge as generation progresses. No seconds
              number; the corner badge carries the hand count. The
              pile keeps generating even on a full hand — a card
              drawn into a full hand is discarded on the spot, so the fill
              keeps cycling and the pile flags 满 in rose. */}
          {!props.training && (() => {
            const handCount = hud?.hand.length ?? 0;
            const handLimit = currentHandLimit(props.lotteryLevels);
            const handFull = handCount >= handLimit;
            const fillPct = Math.min(
              100,
              Math.max(
                0,
                (1 - (hud?.normalTimer ?? NORMAL_CARD_INTERVAL) / NORMAL_CARD_INTERVAL) * 100,
              ),
            );
            const nextArt = hud ? hud.nextNormalId : undefined;
            const nextName = hud ? normalById(hud.nextNormalId).name : "";
            return (
              <div
                role="progressbar"
                aria-label={`下一张普通卡${nextName ? `「${nextName}」` : ""}生成进度，手牌 ${handCount}/${handLimit}${handFull ? "，已满，抽到的直接丢弃" : ""}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(fillPct)}
                className={`relative mr-[5px] w-[48px] shrink-0 self-stretch overflow-hidden rounded-md border bg-[linear-gradient(165deg,rgba(30,52,102,0.72),rgba(7,17,38,0.82)_55%,rgba(13,32,68,0.75))] ${handFull ? "border-rose-300/80 shadow-[0_0_12px_rgba(244,63,94,0.55),inset_0_1px_0_rgba(254,205,211,0.3),inset_0_0_12px_rgba(244,63,94,0.18),3px_0_0_-1px_rgba(8,18,38,0.95),3px_0_0_0_rgba(251,113,133,0.35),6px_0_0_-1px_rgba(8,18,38,0.9),6px_0_0_0_rgba(251,113,133,0.2)]" : "border-sky-100/35 shadow-[0_0_12px_rgba(125,211,252,0.35),inset_0_1px_0_rgba(224,242,254,0.3),inset_0_0_12px_rgba(56,130,246,0.15),3px_0_0_-1px_rgba(8,18,38,0.95),3px_0_0_0_rgba(147,197,253,0.28),6px_0_0_-1px_rgba(8,18,38,0.9),6px_0_0_0_rgba(147,197,253,0.16)]"}`}
              >
                {nextArt ? (
                  <>
                    <span className="absolute inset-0 bg-[#3b2d8f] opacity-60">
                      <CardMotif kind="normal" id={nextArt} className="h-full w-full opacity-40 saturate-50" />
                    </span>
                    <span
                      className="absolute inset-0 bg-[#4a3aa8]"
                      style={{ clipPath: `inset(${100 - fillPct}% 0 0 0)` }}
                    >
                      <CardMotif kind="normal" id={nextArt} className="h-full w-full" />
                    </span>
                    <div
                      className="pointer-events-none absolute inset-x-0 h-[2px] bg-sky-100/90 shadow-[0_0_6px_rgba(186,230,253,0.9)]"
                      style={{ bottom: `calc(${fillPct}% - 1px)` }}
                    />
                  </>
                ) : (
                  <span aria-hidden className="absolute inset-0 flex items-center justify-center text-lg text-sky-100/60">
                    ☾
                  </span>
                )}
                <div className="pointer-events-none absolute inset-[3px] rounded-[4px] border border-sky-100/12" />
                {/* Crescent emblem on the pile, as on the reference's
                    far-right card-back slot. */}
                <span
                  aria-hidden
                  className={`pointer-events-none absolute inset-x-0 top-[3px] z-10 text-center text-[11px] font-bold leading-none ${handFull ? "text-rose-200" : "text-sky-100/75"}`}
                  style={{ textShadow: handFull ? "0 0 6px rgba(244,63,94,0.95)" : "0 0 6px rgba(125,211,252,0.9)" }}
                >
                  {handFull ? "满·丢弃" : "☾"}
                </span>
                <span className={`absolute bottom-1 right-1 z-10 flex h-4 min-w-4 items-center justify-center rounded-full border px-1 text-[9px] font-bold leading-none ${handFull ? "border-rose-300/70 bg-[#4a0f22]/90 text-rose-100" : "border-sky-100/35 bg-[#2c2470]/90 text-sky-50"}`}>
                  {handCount}/{handLimit}
                </span>
              </div>
            );
          })()}
          {/* Pet skill button, bottom-right corner: casts every
              formation pet's skill together (100%/70%/40%) — one
              tap spends one charge,
              charges stockpile to four (the pips under the
              portrait), charging comes from the elf's auto-attack
              landing hits, and the ring fills hit by hit toward
              the next charge. No pet equipped: the paw stays and
              tapping explains where to get one. */}
          {(() => {
            const charges = hud?.petCharges ?? 0;
            const frac = hud?.petChargeFrac ?? 0;
            const formation = props.formation ?? [];
            const firstPet = formation[0]?.pet ?? null;
            const ready = charges > 0 && formation.length > 0;
            const ringC = 2 * Math.PI * 21;
            const petSpecies = firstPet ? petSpeciesById(firstPet.speciesId) : null;
            const formationDesc = formation
              .map((e, i) => {
                const sp = petSpeciesById(e.pet.speciesId);
                return `${["一号位", "二号位", "三号位"][i]} ${PET_REALMS[e.pet.realm] ?? "恶魔"}·${sp.name}「${sp.skillName}」${Math.round(e.scale * 100)}%：${petSkillDesc(sp, e.pet.realm, e.scale)}`;
              })
              .join("；");
            return (
              <button
                type="button"
                aria-label={
                  petSpecies && firstPet
                    ? `宠物阵法技能：${formationDesc}。充能 ${charges}/${PET_SKILL_MAX_CHARGES}，主角平A命中攒充能，点击三只技能一起释放一次`
                    : "宠物技能：阵法还没有宠物，点击查看怎么获得"
                }
                title={
                  petSpecies && firstPet
                    ? formationDesc
                    : "阵法还没有宠物：回首页点「宠物」购买并上阵"
                }
                className={`flex w-[58px] shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1 transition hover:brightness-125 active:brightness-150 ${
                  ready ? "crystal-btn" : "border border-sky-100/15 bg-[#0a1830]/60"
                }`}
                onClick={() => {
                  const st = stateRef.current;
                  if (!st) return;
                  audio.unlock();
                  castPetSkill(st);
                  sync();
                }}
              >
                <span className="relative block h-[46px] w-[46px]">
                  <svg aria-hidden viewBox="0 0 48 48" className="absolute inset-0 h-full w-full -rotate-90">
                    <circle cx="24" cy="24" r="21" fill="none" stroke="rgba(147,197,253,0.18)" strokeWidth="3" />
                    <circle
                      cx="24"
                      cy="24"
                      r="21"
                      fill="none"
                      stroke={ready ? "#7dd3fc" : "#38bdf8"}
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={ringC}
                      strokeDashoffset={ringC * (1 - frac)}
                      style={{ filter: "drop-shadow(0 0 4px rgba(125,211,252,0.8))" }}
                    />
                  </svg>
                  {petSpecies ? (
                    <span
                      aria-hidden
                      className={`absolute inset-[3px] ${ready ? "" : "opacity-55 saturate-50"}`}
                      style={ready ? { filter: "drop-shadow(0 0 5px rgba(125,211,252,0.75))" } : undefined}
                    >
                      <PetPortrait speciesId={petSpecies.id} className="h-full w-full" />
                    </span>
                  ) : (
                    <svg
                      aria-hidden
                      viewBox="0 0 48 48"
                      className="absolute inset-0 h-full w-full opacity-45 saturate-50"
                    >
                      <g fill="#7d94b8">
                        <ellipse cx="24" cy="30" rx="7.5" ry="5.8" />
                        <ellipse cx="12.5" cy="21" rx="3.1" ry="4.2" transform="rotate(-18 12.5 21)" />
                        <ellipse cx="18.5" cy="15.5" rx="3.3" ry="4.6" transform="rotate(-6 18.5 15.5)" />
                        <ellipse cx="29.5" cy="15.5" rx="3.3" ry="4.6" transform="rotate(6 29.5 15.5)" />
                        <ellipse cx="35.5" cy="21" rx="3.1" ry="4.2" transform="rotate(18 35.5 21)" />
                      </g>
                    </svg>
                  )}
                </span>
                <span className={`max-w-full truncate text-[10px] font-bold leading-none ${ready ? "text-sky-50" : "text-sky-100/55"}`}>
                  {petSpecies ? petSpecies.skillName : "宠物技能"}
                </span>
                <span className="flex items-center gap-1" aria-hidden>
                  {Array.from({ length: PET_SKILL_MAX_CHARGES }, (_, i) => (
                    <span
                      key={i}
                      className={`h-[7px] w-[7px] rounded-full border ${
                        i < charges
                          ? "border-sky-100/80 bg-sky-300 shadow-[0_0_6px_rgba(125,211,252,0.95)]"
                          : "border-sky-100/25 bg-[#0a1830]/80"
                      }`}
                    />
                  ))}
                </span>
              </button>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
