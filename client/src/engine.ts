// Battle engine for 精灵守塔完整版: pure game logic, no React.
// Rules (from the confirmed design):
// - The elf auto-attacks the monster nearest the tower with the equipped weapon.
// - Melee monsters hit the tower once and disappear; ranged monsters keep
//   shooting until killed. Tower HP reaching 0 loses the battle.
// - Skill cards: 8 chosen before battle, cooldown-based, player picks the
//   position/target. Normal cards arrive every 5s, 3 of a kind+star merge up.

import {
ELEMENT_META,
MONSTER_TYPES,
NORMAL_CARDS,
NORMAL_CARD_INTERVAL,
NORMAL_HAND_LIMIT,
NORMAL_ELEMENT,
PARTICLES_MERGE_TO_2,
PARTICLES_MERGE_TO_3,
PARTICLES_PER_CARD_GAIN,
PARTICLES_PER_ELEMENT,
SKILL_CARDS,
SKILL_COSTS,
SKILL_NUMBERS,
NORMAL_NUMBERS,
WEAPONS,
monsterBuffs,
normalById,
normalRankMult,
skillById,
skillRankMults,
weaponById,
type ElementKey,
type Weapon,
} from "./gameData";

export const W = 1000;
export const H = 500;
export const ROAD_Y = 335;
// Ground-only casting (user rule, 2026-12-11): every AREA card
// (target === "position") can only be cast on the ground road. Its
// landing point is always snapped to the road surface line
// (GROUND_Y = ROAD_Y), never floating in the air where the flying
// lane runs (flyers cruise at ROAD_Y - 100). The ground band below
// is the legal drop area the drag UI highlights: from just above
// the walking monsters' centres down through the road deck.
// Target / line / full-screen cards are not area drops and keep
// their own aiming.
export const GROUND_Y = ROAD_Y;
export const GROUND_TOP = ROAD_Y - 55;
export const GROUND_BOTTOM = ROAD_Y + 45;

// 放逐之门 (user redesign, 2026-12-12): the cast no longer banishes
// instantly — a hell gate tears open beside the locked target, its
// chains lash out and HAUL the monster into the gate over this many
// seconds, and only then does the off-field banish clock start.
export const BANISH_PULL_T = 0.9;
// Timing audit fix (2026-12-13): the haul must NOT start at cast
// time. The gate's chains need this long to FLY from the gate mouth
// to the monster (draw.ts plays the chain reach over the first 15%
// of the 1.75 s hellgate effect ≈ 0.26 s); only when they land and
// bite does the drag begin. During the flight the monster keeps
// acting normally and the chains chase its live position.
export const BANISH_CHAIN_T = 0.28;
// 陨星坠落 timing (audit fix, 2026-12-13): the meteor effect lasts
// 1.8 s and its flight beat is k < 0.52 in draw.ts, so the rock
// physically lands 0.52 × 1.8 ≈ 0.94 s after the cast. Impact
// damage, the lava (burn) zone, the explosion sound and the screen
// shake are ALL deferred to this moment via meteorQueue — nothing
// about the landing may exist on the field before the rock arrives.
export const METEOR_FALL_T = 0.94;
// 终焉之箭 timing (audit fix, 2026-12-13): the doom-arrow effect
// lasts 1.05 s; its head travels on seg(k, 0.07, 0.9), i.e. it
// leaves the staff at 0.07 × 1.05 s and exits the right edge at
// 0.9 × 1.05 s. A monster at world x is struck when the head's
// travel fraction reaches it — see doomDelayForX.
export const DOOM_DUR = 1.05;
export function doomDelayForX(x: number, fromX: number): number {
  const frac = Math.min(1, Math.max(0, (x - fromX) / Math.max(1, W - fromX)));
  return DOOM_DUR * (0.07 + 0.83 * frac);
}

export function isAreaCardTarget(target: string): boolean {
  return target === "position";
}

export function snapGroundY(_y: number): number {
  return GROUND_Y;
}

export function isOnGround(y: number): boolean {
  return y >= GROUND_TOP && y <= GROUND_BOTTOM;
}
// The elf's feet on the road stones. She stands on the SAME
// cobblestone road the monsters walk (draw.ts: her boots and the
// ground monsters' sprite feet share the ROAD_Y standing line),
// just right of the tall tower at the far-left edge — TOWER_X is
// her anchor, and melee monsters stop just outside it.
// The whole tower group (tower + elf) sits a step further left than
// the original layout so it no longer juts into the battlefield.
export const TOWER_X = 164;
export const SPAWN_X = 985;

export interface Monster {
  uid: number;
  type: string;
  name: string;
  tier: string;
  kind: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  speed: number;
  dmg: number;
  range: number;
  stopX: number;
  coin: number;
  color: string;
  r: number;
  fly: boolean;
  dark: boolean;
  attackCool: number;
  summonCool: number;
  freeze: number;
  root: number;
  stun: number;
  slowTime: number;
  slowFactor: number;
  burnDps: number;
  burnTime: number;
  silenced: boolean;
  inMist: boolean;
  hitFlash: number;
  // Late-game buffs rolled at spawn (see monsterBuffs in gameData):
  // +% HP already folded into hp/maxHp; these drive the head icons,
  // control resistance and the 平A damage cut.
  buffHpPct: number;
  ctrlResist: number;
  ctrlImmune: boolean;
  aaResist: number;
  // Control-resistance shred applied by control cards (percentage
  // points), with its remaining duration.
  resistShred: number;
  resistShredT: number;
  // Poison stacking （毒雾 C): stacks grow while standing in poison,
  // each stack ticks its own dps for a few seconds after leaving.
  poisonStacks: number;
  poisonT: number;
  poisonDps: number;
  poisonAcc: number;
  // Vulnerability （月蚀增伤 / 疾风波 3★): card damage taken is
  // multiplied by (1 + vulnPct) while vulnT lasts.
  vulnPct: number;
  vulnT: number;
  // Banished （放逐之门）: off-field while > 0 — cannot move, attack,
  // be targeted or take damage; takes return damage when it ends.
  // Reached only after the hell gate's chains haul the monster in
  // (see banishPullT below).
  banishedT: number;
  // Pending return damage for the current banish (flat + % max HP),
  // captured at cast time with the card's rank scaling baked in.
  banishDmg: number;
  banishPct: number;
  // Hell-gate haul: while > 0 the gate's chains have latched this
  // monster and are dragging it toward the gate mouth at
  // banishGateX; when the haul completes, banishedT starts.
  // banishFromX/Y is where the chains latched — the haul eases from
  // there, a dragged flyer is pulled down to the road, and on
  // return it is restored to its original lane height.
  banishPullT: number;
  // Hell-gate chain flight: while > 0 the gate is up and its chains
  // are still FLYING toward this monster — it is not grabbed yet,
  // moves and attacks normally, and banishFromX/Y are only captured
  // at the moment the chains land (then banishPullT starts).
  banishChainT: number;
  banishGateX: number;
  banishFromX: number;
  banishFromY: number;
  // World-tree roots （世界树根须）: seconds this monster has been
  // wrapped by roots bursting out at its own feet (saturates at
  // 0.45, decays when the hold ends) — draw.ts grows and tightens
  // the root cluster at the monster's position from this clock.
  rootBindT: number;
  // Training-camp dummy: never moves or attacks, refills instead of dying.
  dummy: boolean;
  // Accumulator so hard-control damage-over-time ticks twice a second
  // instead of spraying a float text every frame.
  ctrlAcc: number;
  walkPhase: number;
  // Attack-pose timer: set to attackDur at the moment the monster strikes
  // or fires, counts down to 0; draw.ts turns it into a lunge / throw /
  // cast pose synced with the actual hit or projectile.
  attackT: number;
  attackDur: number;
  dead: boolean;
}

export interface Zone {
  kind: string;
  x: number;
  y: number;
  r: number;
  t: number;
  dur: number;
  dps: number;
  tickAcc: number;
  // Per-second % of max HP added as damage （奥术箭雨 A 多段百分比）.
  pct?: number;
}

// 恶魔齿轮 (skill card 2, redesigned from 寒霜陷阱 with a whole new
// mechanic): a purple-black demon head materialises above the drop
// point and spits ice-blue gears on glowing chains. A gear falls from
// the head's mouth (drop), slams into the ground dealing damage, rests
// there for stayDur seconds (stay), then the chain reels it back up
// (rise). In EVERY phase, any monster the gear touches is frozen —
// Bosses included (their control resistance still shortens it, like
// every other control). One cast shares a `group` id (the owning
// demon's uid) so draw.ts can render the head above its gears.
//
// The HEAD itself is a persistent entity (see Demon below): once a
// cast materialises it, it hangs above its drop point for the rest of
// the battle. When its gears have been reeled back the card is in
// CD — the head stays right there, idle, spitting nothing — and when
// the CD instance fires again, the SAME head spits the next round.
export const GEAR_DROP_T = 0.55;
export const GEAR_RISE_T = 0.6;

export interface DemonGear {
  x: number;
  y: number;
  // The ground slot this gear arcs out to: it leaves the demon's
  // mouth at (groupX, mouthY) and flies a true projectile parabola
  // — uniform horizontal travel, gravity bowing the path skyward
  // off the chord so it steepens into (restX, restY); the rise
  // reels it back along the same arc reversed.
  restX: number;
  restY: number;
  mouthY: number;
  groundY: number;
  group: number;
  groupX: number;
  phase: "drop" | "stay" | "rise";
  t: number;
  stayDur: number;
  freezeDur: number;
  dmg: number;
  shred: number;
  contactR: number;
  spin: number;
  // Last time (battle elapsed) each monster uid was (re-)frozen by
  // this gear, so contact re-application stays throttled.
  hitAt: Map<number, number>;
}

// A materialised demon head （恶魔齿轮）: created by the first cast at
// a spot, owned by that cast's CD loop (SkillLoop.demonUid), and
// never removed while the battle runs — gears come and go, the head
// stays hanging. `born` is the battle-elapsed time it appeared, for
// the one-off materialise-in fade.
export interface Demon {
  uid: number;
  x: number;
  mouthY: number;
  groundY: number;
  born: number;
}

function gearOffsets(count: number, spread: number): number[] {
  if (count <= 1) return [0];
  if (count === 2) return [-spread * 0.95, spread * 0.95];
  return [-spread * 1.7, 0, spread * 1.7];
}

export interface Projectile {
  x: number;
  y: number;
  target: Monster | null;
  dmg: number;
  weaponId: number;
  hostile: boolean;
  dud: boolean;
  kind: string;
  dead: boolean;
  // Distance flown since the last trail sparkle (moon-orb star trail).
  trailAcc?: number;
}

export interface Effect {
  kind: string;
  x: number;
  y: number;
  x2: number;
  y2: number;
  t: number;
  dur: number;
  color: string;
  // Magnitude carried for merged flight+impact effects (fireball /
  // arcfire / icefall): the casting card's rank (skills) or in-battle
  // star (normals), so the impact beat can scale itself after the
  // flight beat ends — one effect, one continuous timeline.
  mag?: number;
}

export interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  t: number;
}

export interface HandCard {
  uid: number;
  id: number;
  star: number;
}

// Skill cards (高级 / 传说） never leave the player's deck row: every
// cast is a fresh manual drag, costs that card's elements again and
// restarts its cooldown, and any number of the same card's zones /
// effects may be live on the field at once. There is no auto re-cast.

export type BattlePhase = "fighting" | "won" | "lost";

export interface BattleMods {
  hpMul: number;
  dmgMul: number;
  coinMul: number;
  // Seconds between spawns; shrinks smoothly as levels climb.
  spawnInterval: number;
}

export interface BattleState {
  levelId: number;
  levelIndex: number;
  mods: BattleMods;
  powerScale: number;
  // Auto-attack damage scale: grows much more slowly than the card
  // scale, and monster aaResist cuts it further — late game the 平A
  // only finishes stragglers while cards do the real damage.
  aaScale: number;
  // Wave system: every level is WAVES_PER_LEVEL waves. `waves` holds
  // all waves; `queue` is the current wave's unspawned remainder.
  waves: string[][];
  wave: number;
  totalWaves: number;
  wavesCleared: number;
  waveResting: boolean;
  waveTimer: number;
  waveElapsed: number;
  // Training camp: dummies on the field, no waves, no win/lose, no
  // element costs; cooldowns and effects are identical to a real
  // battle. Never touches saves.
  training: boolean;
  weapon: Weapon;
  towerHp: number;
  towerMax: number;
  towerFlash: number;
  monsters: Monster[];
  zones: Zone[];
  gears: DemonGear[];
  demons: Demon[];
  projectiles: Projectile[];
  effects: Effect[];
  floats: FloatText[];
  queue: string[];
  spawnTimer: number;
  cooldowns: Record<number, number>;
  // Top-of-screen CD instances: every manual cast of a skill card
  // leaves one of these behind. It counts down, then re-casts the
  // card at its original position for free and starts counting down
  // again — an endless loop until the battle ends. The same card can
  // hold many instances at once (one per manual cast); the hand card
  // itself is never blocked by them, only by its element cost.
  loops: SkillLoop[];
  // 圣光审判： pending impacts. The cast only calls the sword down;
  // the full-screen damage lands the moment the blade plants in the
  // ground (0.71 s later, synced with the effect's landing frame),
  // so each entry carries its cast's damage multiplier.
  judgmentQueue: Array<{ t: number; mul: number }>;
  // 陨星坠落： pending impacts. The cast only calls the meteor down;
  // its damage, lava zone, explosion sound and shake land at
  // METEOR_FALL_T, the frame the rock physically hits the road in
  // draw.ts — never at cast time (audit fix, 2026-12-13).
  meteorQueue: Array<{ t: number; x: number; mul: number; rangeMul: number }>;
  // 终焉之箭： pending per-monster strikes. The cast only looses the
  // arrow; each monster is damaged (and its doomburst spawned) at
  // the moment the arrow's head reaches its x — nearer monsters are
  // struck first, far ones later, none before the arrow arrives
  // (audit fix, 2026-12-13).
  doomQueue: Array<{ t: number; uid: number; dmg: number; pct?: number; eliteMul?: number; rk: number }>;
  // Element economy: whole elements available to spend on casts,
  // and the particle progress (0-9) toward the next one, per element.
  elements: Record<ElementKey, number>;
  particles: Record<ElementKey, number>;
  deck: number[];
  skillRanks: number[];
  normalRanks: number[];
  // Seconds since the elf last began an attack (auto-attack or card cast);
  // draw.ts plays her staff wind-up / thrust pose from this clock.
  elfAttackT: number;
  // Tower door override for the future walk-out entrance: while
  // non-null it pins the big door's open amount (0..1) — the elf /
  // pet entrance sequence will drive it (open, cross, close)
  // instead of the battle-start open/close cycle in draw.ts.
  doorOverride: number | null;
  castingSkill: number | null;
  castingNormalUid: number | null;
  hand: HandCard[];
  normalTimer: number;
  // The normal card the draw timer will deal next, pre-rolled when
  // the previous one is dealt so the bottom-right gauge can show
  // this exact card's face rising as the fill grows.
  nextNormalId: number;
  attackCool: number;
  timeStop: number;
  // The duration the current timeStop was cast with, so draw.ts can
  // stage the frozen-field backdrop's own beats (form → freeze →
  // thaw) from the stop's age instead of popping it in whole.
  timeStopMax: number;
  worldRoot: number;
  // screen-shake magnitude (world px), set by heavy card impacts and
  // decayed in stepBattle; drawScene offsets the whole frame by it
  shake: number;
  coinsEarned: number;
  kills: number;
  phase: BattlePhase;
  paused: boolean;
  speed: number;
  message: string;
  messageT: number;
  fx: string[];
  seenTypes: Set<string>;
  elapsed: number;
}

export interface SkillLoop {
  uid: number;
  id: number;
  // The position the manual cast landed on (ground-snapped for area
  // cards); every automatic re-cast fires exactly here.
  x: number;
  y: number;
  // Seconds left until the automatic re-cast, and the full cycle
  // length it restarts with after each successful re-cast.
  t: number;
  dur: number;
  // 恶魔齿轮 only: the persistent demon head this instance owns. The
  // head hangs at the cast spot for the whole battle (that hanging
  // IS the visible CD); each automatic re-cast spits gears from this
  // same head instead of materialising a new one.
  demonUid?: number;
}

let uidCounter = 1;
const nextUid = () => uidCounter++;

export function createBattle(
  levelId: number,
  waves: string[][],
  deck: number[],
  weaponId: number,
  towerMax: number,
  mods: BattleMods = { hpMul: 1, dmgMul: 1, coinMul: 1, spawnInterval: 1.15 },
  ranks?: { skill: number[]; normal: number[] },
): BattleState {
  const randomNormalId = () => NORMAL_CARDS[Math.floor(Math.random() * NORMAL_CARDS.length)]!.id;
  const hand: HandCard[] = [
    { uid: nextUid(), id: randomNormalId(), star: 1 },
    { uid: nextUid(), id: randomNormalId(), star: 1 },
    { uid: nextUid(), id: randomNormalId(), star: 1 },
  ];
  // The opening hand already counts as "gained" cards: each grants its
  // element's particles (applied to the fresh state just below).
  const elements: Record<ElementKey, number> = { metal: 0, wood: 0, water: 0, fire: 0, earth: 0, wind: 0 };
  const particles: Record<ElementKey, number> = { metal: 0, wood: 0, water: 0, fire: 0, earth: 0, wind: 0 };
  for (const h of hand) {
    const el = NORMAL_ELEMENT[h.id];
    if (el) particles[el] += PARTICLES_PER_CARD_GAIN;
  }
  for (const key of Object.keys(particles) as ElementKey[]) {
    while (particles[key] >= PARTICLES_PER_ELEMENT) {
      particles[key] -= PARTICLES_PER_ELEMENT;
      elements[key]++;
    }
  }
  const state: BattleState = {
    levelId,
    levelIndex: levelId - 1,
    mods,
    // Card damage grows gently with level so late-game / nightmare stays playable.
    powerScale: 1 + Math.log2(levelId) * 0.5,
    aaScale: 1 + Math.log2(levelId) * 0.22,
    waves,
    wave: 1,
    totalWaves: waves.length,
    wavesCleared: 0,
    waveResting: false,
    waveTimer: 0,
    waveElapsed: 0,
    training: false,
    weapon: weaponById(weaponId),
    towerHp: towerMax,
    towerMax,
    towerFlash: 0,
    monsters: [],
    zones: [],
    gears: [],
    demons: [],
    projectiles: [],
    effects: [],
    floats: [],
    queue: [...(waves[0] ?? [])],
    spawnTimer: 1.2,
    cooldowns: {},
    loops: [],
    judgmentQueue: [],
    meteorQueue: [],
    doomQueue: [],
    elements,
    particles,
    elfAttackT: 99,
    doorOverride: null,
    deck: [...deck],
    skillRanks: ranks?.skill ?? Array.from({ length: 16 }, () => 1),
    normalRanks: ranks?.normal ?? Array.from({ length: 6 }, () => 1),
    castingSkill: null,
    castingNormalUid: null,
    hand,
    normalTimer: NORMAL_CARD_INTERVAL,
    nextNormalId: randomNormalId(),
    attackCool: 0.3,
    timeStop: 0,
    timeStopMax: 0,
    worldRoot: 0,
    shake: 0,
    coinsEarned: 0,
    kills: 0,
    phase: "fighting",
    paused: false,
    speed: 1,
    message: "主角会自动平 A 最近的怪，把卡牌拖到战场上松手释放",
    messageT: 4,
    fx: [],
    seenTypes: new Set(),
    elapsed: 0,
  };
  // The opening hand obeys the same auto-merge rule as drawn cards.
  mergeHand(state);
  return state;
}

// ---------- training camp ----------
// A practice field with dummy targets: every card can be dragged out
// and watched, casts cost no elements, cooldowns are the real battle
// values (and can be reset from the training toolbar), dummies never
// move or attack and
// refill instead of dying. Nothing here touches saves or the
// leaderboard — the state is built fresh and thrown away on exit.
export const TRAINING_DUMMY_TYPES = ["skeleton", "zombie", "gargoyle", "boss", "bat"];

export function createTraining(
  deck: number[],
  weaponId: number,
  ranks?: { skill: number[]; normal: number[] },
): BattleState {
  const s = createBattle(1, [], deck, weaponId, 999999, { hpMul: 1, dmgMul: 1, coinMul: 1, spawnInterval: 1 }, ranks);
  s.training = true;
  s.totalWaves = 0;
  s.message = "训练营：把任意卡牌拖到战场上看特效，木桩不会还手";
  s.messageT = 6;
  // A full set of 1-star normal cards up front (the draw timer keeps
  // refilling the hand; merges still work for watching 2-3 star forms).
  s.hand = NORMAL_CARDS.map((c) => ({ uid: nextUid(), id: c.id, star: 1 }));
  sortHand(s);
  resetTrainingDummies(s);
  return s;
}

export function resetTrainingDummies(s: BattleState) {
  s.monsters = s.monsters.filter((m) => !m.dummy);
  const xs = [470, 610, 745, 880, 690];
  TRAINING_DUMMY_TYPES.forEach((key, i) => {
    spawnMonster(s, key, xs[i] ?? 700, true);
  });
  for (const m of s.monsters) {
    m.hp = m.maxHp;
    m.shield = m.maxShield;
    m.freeze = 0;
    m.root = 0;
    m.stun = 0;
    m.burnTime = 0;
    m.resistShred = 0;
    m.resistShredT = 0;
    m.poisonStacks = 0;
    m.poisonT = 0;
    m.poisonAcc = 0;
    m.vulnPct = 0;
    m.vulnT = 0;
    m.banishedT = 0;
    m.banishPullT = 0;
    m.banishChainT = 0;
    m.rootBindT = 0;
  }
}

export function resetTrainingCooldowns(s: BattleState) {
  s.cooldowns = {};
  s.loops = [];
  // The loops own the hanging demon heads, so resetting the CDs
  // dismisses the heads too.
  s.demons = [];
}

export function clearTrainingEffects(s: BattleState) {
  s.effects = [];
  s.zones = [];
  s.gears = [];
  // a cleared judgment sword never lands, so its blast is off too;
  // the same holds for a cleared meteor and a cleared doom arrow —
  // their deferred impacts must never fire after the field is wiped
  s.judgmentQueue = [];
  s.meteorQueue = [];
  s.doomQueue = [];
  // Hanging demon heads clear with the field; a surviving CD loop
  // simply materialises its head again at the same spot on re-cast.
  s.demons = [];
  s.projectiles = s.projectiles.filter((p) => p.hostile);
  s.floats = [];
  s.timeStop = 0;
  s.worldRoot = 0;
}

function say(s: BattleState, text: string) {
  s.message = text;
  s.messageT = 3;
}

function addFloat(s: BattleState, x: number, y: number, text: string, color: string) {
  s.floats.push({ x, y, text, color, t: 0.9 });
  if (s.floats.length > 40) s.floats.splice(0, s.floats.length - 40);
}

function addEffect(s: BattleState, kind: string, x: number, y: number, x2 = 0, y2 = 0, dur = 0.4, color = "#fff", mag?: number) {
  s.effects.push({ kind, x, y, x2, y2, t: dur, dur, color, mag });
  // heavy impacts kick the whole frame (decayed in stepBattle).
  // NOTE (timing audit, 2026-12-13): meteor / judgment / doomarrow
  // are deliberately ABSENT here — their effects are created at
  // cast time but their impacts land later (meteor fall, sword
  // planting, arrow arrival), so their shakes are applied by the
  // queue passes in stepBattle at the true impact frame. Shaking
  // at cast time was the "没插地先闪震" bug.
  const SHAKE: Record<string, number> = {
    explosion: 7.5,
    fireball: 6,
    arcfire: 3.5,
    stormwind: 8.5,
    dragonfire: 4,
    holychain: 3.5,
    timecircle: 4.5,
    portal: 4,
    hellgate: 6.5,
    pierce: 3,
  };
  const kick = SHAKE[kind];
  if (kick) s.shake = Math.max(s.shake, kick);
}

// Element particles: every 10 particles of an element convert into 1
// whole element (overflow kept). Conversions announce themselves with
// a floating note at the top of the field.
function gainParticles(s: BattleState, el: ElementKey, points: number) {
  s.particles[el] += points;
  while (s.particles[el] >= PARTICLES_PER_ELEMENT) {
    s.particles[el] -= PARTICLES_PER_ELEMENT;
    s.elements[el]++;
    addFloat(s, W / 2, 66, `${ELEMENT_META[el].label}元素 +1`, ELEMENT_META[el].color);
  }
}

// Gaining a normal card (opening hand handled in createBattle, timer
// draws here) grants its element's particles.
function gainNormalCardParticles(s: BattleState, cardId: number) {
  const el = NORMAL_ELEMENT[cardId];
  if (el) gainParticles(s, el, PARTICLES_PER_CARD_GAIN);
}

function spawnMonster(s: BattleState, typeKey: string, atX?: number, dummy = false) {
  const t = MONSTER_TYPES[typeKey];
  if (!t) return;
  // Logarithmic level growth keeps 200 levels playable; difficulty multiplies on top.
  const lv = s.levelId;
  const hpScale = (1 + Math.log2(lv) * 0.55) * s.mods.hpMul;
  // Late-game buffs (smooth level+wave curve): +% HP folded in here,
  // control resistance / immunity and the 平A cut ride along as fields.
  const buffs = dummy
    ? { hpPct: 0, ctrlResist: 0, ctrlImmune: false, aaResist: 0 }
    : monsterBuffs(lv, s.wave, t.tier);
  const buffMul = 1 + buffs.hpPct / 100;
  const hp = dummy ? 100000 : Math.round(t.hp * hpScale * buffMul);
  const jitter = Math.random() * (t.kind === "近战" ? 26 : 60);
  const m: Monster = {
    uid: nextUid(),
    type: typeKey,
    name: t.name,
    tier: t.tier,
    kind: t.kind,
    x: atX ?? SPAWN_X,
    y: t.fly ? ROAD_Y - 100 : ROAD_Y - 28,
    hp,
    maxHp: hp,
    shield: Math.round((t.shield ?? 0) * hpScale * buffMul),
    maxShield: Math.round((t.shield ?? 0) * hpScale * buffMul),
    buffHpPct: buffs.hpPct,
    ctrlResist: buffs.ctrlResist,
    ctrlImmune: buffs.ctrlImmune,
    aaResist: buffs.aaResist,
    resistShred: 0,
    resistShredT: 0,
    poisonStacks: 0,
    poisonT: 0,
    poisonDps: 0,
    poisonAcc: 0,
    vulnPct: 0,
    vulnT: 0,
    banishedT: 0,
    banishDmg: 0,
    banishPct: 0,
    banishPullT: 0,
    banishChainT: 0,
    banishGateX: 0,
    banishFromX: 0,
    banishFromY: 0,
    rootBindT: 0,
    dummy,
    ctrlAcc: 0,
    speed: t.speed,
    dmg: Math.round(t.dmg * (1 + Math.log2(lv) * 0.18) * s.mods.dmgMul),
    range: t.range,
    // Monster "range" values were tuned as absolute stop positions
    // against the old tower anchor (x=200); re-anchor them on the
    // current TOWER_X so the whole stop line moves with the tower.
    stopX: TOWER_X + (t.range - 200) + jitter,
    coin: Math.round(t.coin * (1 + Math.log2(lv) * 0.3) * s.mods.coinMul),
    color: t.color,
    r: t.r,
    fly: !!t.fly,
    dark: !!t.dark,
    attackCool: 1 + Math.random() * 0.5,
    summonCool: 5,
    freeze: 0,
    root: 0,
    stun: 0,
    slowTime: 0,
    slowFactor: 1,
    burnDps: 0,
    burnTime: 0,
    silenced: false,
    inMist: false,
    hitFlash: 0,
    walkPhase: Math.random() * 6,
    attackT: 0,
    attackDur: 0.35,
    dead: false,
  };
  s.monsters.push(m);
  s.seenTypes.add(typeKey);
}

function towerDamage(s: BattleState, dmg: number) {
  if (s.phase !== "fighting") return;
  s.towerHp -= dmg;
  s.towerFlash = 0.3;
  s.fx.push("towerHit");
  addFloat(s, TOWER_X + 30, 205, `-${dmg}`, "#f87171");
  if (s.towerHp <= 0) {
    s.towerHp = 0;
    s.phase = "lost";
    s.fx.push("defeat");
  }
}

export interface DamageOpts {
  // "aa" = the elf's weapon auto-attack: slower growth curve AND cut
  // by the monster's aaResist buff. Everything else is a card.
  source?: "aa" | "card";
  // Adds this fraction of the target's MAX HP as damage (before shield).
  pctMaxHp?: number;
  // Damage multiplier against shields (>1 = 破盾）.
  shieldMul?: number;
  // Damage multiplier when the target is 精英 / Boss.
  eliteMul?: number;
}

export function damageMonster(s: BattleState, m: Monster, rawDmg: number, color = "#fde68a", opts?: DamageOpts) {
  if (m.dead || m.banishedT > 0) return;
  const source = opts?.source ?? "card";
  // Card damage scales with level AND the current wave; auto-attack
  // damage grows more slowly and is cut by the monster's aaResist.
  // Vulnerability （月蚀领域 / 疾风波 3★) multiplies CARD damage only.
  let rest =
    source === "aa"
      ? rawDmg * s.aaScale * (1 - m.aaResist / 100)
      : rawDmg * s.powerScale * (1 + (s.wave - 1) * 0.035) * (m.vulnT > 0 ? 1 + m.vulnPct : 1);
  if (opts?.pctMaxHp) rest += m.maxHp * opts.pctMaxHp * (source === "aa" ? 1 : s.powerScale * 0.6);
  if (opts?.eliteMul && (m.tier === "精英" || m.tier === "Boss")) rest *= opts.eliteMul;
  if (m.shield > 0) {
    const shieldMul = opts?.shieldMul ?? 1;
    const absorbed = Math.min(m.shield, rest * shieldMul);
    m.shield -= absorbed;
    rest -= absorbed / shieldMul;
    addFloat(s, m.x, m.y - m.r - 16, `盾-${Math.round(absorbed)}`, "#93c5fd");
  }
  if (rest > 0) {
    m.hp -= rest;
    addFloat(s, m.x, m.y - m.r - 4, `-${Math.round(rest)}`, color);
  }
  m.hitFlash = 0.12;
  if (m.hp <= 0) {
    if (m.dummy) {
      // Training dummies refill instead of dying, so effects can be
      // watched again and again on the same target.
      m.hp = m.maxHp;
      m.shield = m.maxShield;
      addFloat(s, m.x, m.y - m.r - 30, "木桩已重置", "#a7f3ea");
      return;
    }
    m.dead = true;
    s.kills++;
    s.coinsEarned += m.coin;
    s.fx.push(m.tier === "Boss" ? "explosion" : "hit");
    addEffect(s, "burst", m.x, m.y, 0, 0, 0.35, m.color);
  }
}

// ---------- control: resistance, shred, hard-control application ----------

// Effective control resistance after card shreds: immunity (late
// final-wave Bosses only) always wins; otherwise base resist minus
// shred, floored at 0 and capped at 85% so a control chain can never
// be fully nullified by resistance alone.
export function effCtrlResist(m: Monster): number {
  if (m.ctrlImmune) return 1;
  return Math.min(0.85, Math.max(0, m.ctrlResist / 100 - m.resistShred / 100));
}

export function isHardControlled(m: Monster): boolean {
  return m.freeze > 0 || m.root > 0 || m.stun > 0;
}

// Applies a hard control (freeze / root / stun) through the monster's
// resistance. Returns the effective seconds applied.
export function applyControl(s: BattleState, m: Monster, kind: "freeze" | "root" | "stun", dur: number): number {
  if (m.banishedT > 0) return 0;
  if (m.ctrlImmune) {
    addFloat(s, m.x, m.y - m.r - 30, "控制免疫", "#c4b5fd");
    return 0;
  }
  const eff = dur * (1 - effCtrlResist(m));
  if (eff <= 0.05) {
    addFloat(s, m.x, m.y - m.r - 30, "抵抗", "#c4b5fd");
    return 0;
  }
  m[kind] = Math.max(m[kind], eff);
  return eff;
}

// Control cards shred control resistance (percentage points) for a
// while, so late-game chains stay possible with enough control cards.
export function shredResist(m: Monster, points: number, dur: number) {
  m.resistShred = Math.max(m.resistShred, points);
  m.resistShredT = Math.max(m.resistShredT, dur);
}

function monstersIn(s: BattleState, x: number, y: number, r: number): Monster[] {
  return s.monsters.filter((m) => !m.dead && m.banishedT <= 0 && Math.hypot(m.x - x, m.y - y) <= r + m.r * 0.4);
}

function nearestMonster(s: BattleState, x: number, y: number, maxDist: number): Monster | null {
  let best: Monster | null = null;
  let bestD = maxDist;
  for (const m of s.monsters) {
    if (m.dead || m.banishedT > 0) continue;
    const d = Math.hypot(m.x - x, m.y - y);
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  return best;
}

// ---------- weapon auto-attack ----------

// The elf stands three-quarter-on on the road beside the tower, staff
// toward the monsters; projectiles and beams leave from her moon-orb
// staff tip, which draw.ts places at this point.
// The moon orb of the raised staff in the elf's side-view casting frame:
// she stands on the road (feet at TOWER_X, y=343 in draw.ts) and
// the orb sits up at her raised hand, so shots leave from here.
function elfPos(): { x: number; y: number } {
  return { x: TOWER_X + 30, y: 248 };
}

function fireWeapon(s: BattleState) {
  const alive = s.monsters.filter((m) => !m.dead && m.banishedT <= 0);
  if (!alive.length) return;
  const target = alive.reduce((a, b) => (a.x < b.x ? a : b));
  const w = s.weapon;
  const from = elfPos();
  s.elfAttackT = 0; // restart her staff-swing pose in sync with this shot
  s.fx.push("shoot");
  // Chosen auto-attack style: a blue-white moonlight rune circle blooms
  // at the staff orb on every shot (vortex array form, moon palette).
  addEffect(s, "mooncircle", from.x, from.y, 0, 0, 0.38, "#bfe3ff");
  const dmg = w.dmg;
  switch (w.mode) {
    case "pierce": {
      const row = alive
        .filter((m) => Math.abs(m.y - target.y) < 70)
        .sort((a, b) => a.x - b.x)
        .slice(0, 3);
      row.forEach((m, i) => {
        addEffect(s, "beam", from.x, from.y, m.x, m.y, 0.18, "#c4b5fd");
        addEffect(s, "moonburst", m.x, m.y, 0, 0, 0.26, "#bfe3ff");
        damageMonster(s, m, dmg * (1 - i * 0.2), "#fde68a", { source: "aa" });
      });
      break;
    }
    case "chain":
    case "thunder": {
      const hitSet: Monster[] = [target];
      let cur = target;
      for (let i = 0; i < 2; i++) {
        const next = nearestMonster(s, cur.x, cur.y, 190);
        if (!next || hitSet.includes(next)) break;
        hitSet.push(next);
        cur = next;
      }
      let prev = from;
      for (const m of hitSet) {
        addEffect(s, "beam", prev.x, prev.y, m.x, m.y, 0.2, "#facc15");
        addEffect(s, "moonburst", m.x, m.y, 0, 0, 0.26, "#bfe3ff");
        damageMonster(s, m, dmg, "#fde68a", { source: "aa" });
        if (w.mode === "thunder") applyControl(s, m, "stun", 0.4);
        prev = m;
      }
      if (w.mode === "thunder") s.fx.push("thunder");
      break;
    }
    default: {
      s.projectiles.push({
        x: from.x,
        y: from.y,
        target,
        dmg,
        weaponId: w.id,
        hostile: false,
        dud: false,
        kind: "bolt",
        dead: false,
      });
    }
  }
}

function applyWeaponHit(s: BattleState, p: Projectile) {
  const w = weaponById(p.weaponId);
  const m = p.target;
  if (!m || m.dead) return;
  switch (w.mode) {
    case "splash":
    case "eclipse": {
      damageMonster(s, m, p.dmg, "#fde68a", { source: "aa" });
      addEffect(s, "burst", m.x, m.y, 0, 0, 0.3, "#fb923c");
      for (const other of monstersIn(s, m.x, m.y, 70)) {
        if (other !== m) damageMonster(s, other, p.dmg * 0.6, "#fde68a", { source: "aa" });
      }
      if (w.mode === "eclipse" && m.tier === "小怪" && !m.dead && Math.random() < 0.25) {
        damageMonster(s, m, 99999, "#e9d5ff", { source: "aa" });
        say(s, "月蚀法杖秒杀了小怪");
      }
      s.fx.push("explosion");
      break;
    }
    case "frost": {
      addEffect(s, "moonburst", m.x, m.y, 0, 0, 0.3, "#bfe3ff");
      damageMonster(s, m, p.dmg, "#a5f3fc", { source: "aa" });
      m.slowTime = Math.max(m.slowTime, 1.5);
      m.slowFactor = Math.min(m.slowFactor, 0.6);
      if (Math.random() < 0.2) applyControl(s, m, "freeze", 0.7);
      break;
    }
    case "holy": {
      addEffect(s, "moonburst", m.x, m.y, 0, 0, 0.3, "#bfe3ff");
      damageMonster(s, m, m.dark ? p.dmg * 1.6 : p.dmg, "#fef08a", { source: "aa" });
      break;
    }
    case "dragon": {
      damageMonster(s, m, p.dmg, "#fdba74", { source: "aa" });
      m.burnDps = Math.max(m.burnDps, 12);
      m.burnTime = Math.max(m.burnTime, 2.5);
      for (const other of monstersIn(s, m.x, m.y, 70)) {
        if (other !== m) damageMonster(s, other, p.dmg * 0.5, "#fde68a", { source: "aa" });
      }
      addEffect(s, "burst", m.x, m.y, 0, 0, 0.3, "#f97316");
      break;
    }
    default:
      // Chosen auto-attack hit style: blue-white moonlight burst.
      addEffect(s, "moonburst", m.x, m.y, 0, 0, 0.32, "#bfe3ff");
      damageMonster(s, m, p.dmg, "#fde68a", { source: "aa" });
  }
}

// ---------- card casting ----------

// Every card's cast visual is the form its own card face shows (vine,
// ice-crystal trap, holy chains, vortex fog, fireball, lightning, arrow
// rain, crystal arrow, clock, world roots, eclipse, void gate, meteor,
// light pillars, dragon breath, doom arrow — and the eight normal-card
// forms). The per-card colours live in the addEffect calls themselves.

export function selectSkill(s: BattleState, id: number): boolean {
  if (s.phase !== "fighting" || s.paused) return false;
  // No cooldown gate: a skill card can be cast again the moment its
  // element cost is payable, however many of its CD instances are
  // already looping at the top of the screen.
  const card = skillById(id);
  s.castingNormalUid = null;
  if (card.target === "full") {
    castSkillAt(s, id, W / 2, ROAD_Y);
    return true;
  }
  s.castingSkill = s.castingSkill === id ? null : id;
  if (s.castingSkill)
    say(
      s,
      card.target === "position"
        ? `已选中「${card.name}」，拖到地面道路上松手释放（范围卡只能在地面释放）`
        : `已选中「${card.name}」，拖到战场上松手释放`,
    );
  return true;
}

export function selectNormal(s: BattleState, uid: number): boolean {
  if (s.phase !== "fighting" || s.paused) return false;
  const item = s.hand.find((h) => h.uid === uid);
  if (!item) return false;
  const card = normalById(item.id);
  s.castingSkill = null;
  if (card.target === "instant") {
    castNormalAt(s, item, W / 2, ROAD_Y);
    return true;
  }
  s.castingNormalUid = s.castingNormalUid === uid ? null : uid;
  if (s.castingNormalUid)
    say(
      s,
      card.target === "position"
        ? `已选中「${card.name}」${item.star}星，拖到地面道路上松手释放（范围卡只能在地面释放）`
        : `已选中「${card.name}」${item.star}星，点战场释放`,
    );
  return true;
}

export function tapBattle(s: BattleState, x: number, y: number) {
  if (s.phase !== "fighting" || s.paused) return;
  if (s.castingSkill) {
    castSkillAt(s, s.castingSkill, x, y);
    return;
  }
  if (s.castingNormalUid) {
    const item = s.hand.find((h) => h.uid === s.castingNormalUid);
    if (item) castNormalAt(s, item, x, y);
    s.castingNormalUid = null;
  }
}

// Casts a skill card at (x, y). Returns false when the cast cannot
// happen (not enough elements, or a targeted card finds no monster
// near the point) — in that case nothing is consumed and no instance
// is created. A MANUAL cast pays the card's element cost (training
// camp casts are free) and leaves a CD instance at the top of the
// screen: when that instance's countdown ends it re-casts the card
// at this same position for free (auto = true) and restarts its
// countdown, looping for the rest of the battle. The card itself
// never leaves the deck row and is never blocked by its instances —
// the player can drag it out again as soon as the element cost is
// payable, to the same spot or a different one, and every cast adds
// another looping instance; multiple zones / effects of the same
// card can be live on the field at once.
// There is deliberately NO generic cast ring / impact ring any more:
// each case below produces exactly the visual its card face shows.
function castSkillAt(s: BattleState, id: number, x: number, y: number, auto = false, demonUid?: number): boolean {
  const card = skillById(id);
  // Element cost: charged on every manual cast, deducted only after
  // the cast actually succeeds (a failed target check costs nothing).
  // Automatic re-casts from a CD instance are always free.
  const paysCost = !s.training && !auto;
  const cost = SKILL_COSTS[id] ?? {};
  if (paysCost) {
    const missing: string[] = [];
    for (const key of Object.keys(cost) as ElementKey[]) {
      const need = cost[key] ?? 0;
      const have = s.elements[key];
      if (have < need) missing.push(`${ELEMENT_META[key].label}×${need - have}`);
    }
    if (missing.length) {
      say(s, `元素不足，还缺 ${missing.join("、")}（攒普通卡得颗粒，10 颗粒 = 1 元素）`);
      return false;
    }
  }
  // Ground-only rule: area cards (target "position") always land on
  // the road surface — the drop Y is snapped to GROUND_Y whatever
  // height the player released at, so a zone can never float in the
  // flying lane. Other target types keep the legacy clamped row.
  const areaCard = isAreaCardTarget(card.target);
  const groundY = areaCard ? GROUND_Y : Math.max(240, Math.min(ROAD_Y, y));
  // Permanent rank scaling: damage / control time / zone radius / cooldown.
  const rk = s.skillRanks[id - 1] ?? 1;
  const M = skillRankMults(rk);
  // 恶魔齿轮： set when this cast materialises a NEW demon head; the
  // CD instance created below then owns that head for the battle.
  let spawnedDemonUid: number | undefined;
  switch (id) {
    case 1: // 月光藤蔓 — vines burst out of the ground at the drop point
      // The vine zone now also drains HP and shreds control resistance
      // of everything standing in it (see the zone-influence pass).
      s.zones.push({ kind: "vinecage", x, y: groundY, r: 95 * M.range, t: 5 * M.ctrl, dur: 5 * M.ctrl, dps: (SKILL_NUMBERS[1]?.zoneDps ?? 12) * M.dmg, tickAcc: 0 });
      addEffect(s, "vineburst", x, groundY, rk, 0, 1.15, "#4ade80");
      break;
    case 2: {
      // 恶魔齿轮 (skill 2 redesigned from 寒霜陷阱， new mechanic): the
      // demon head appears above the drop point and spits its chained
      // ice gears down (see the DemonGear loop in stepBattle for the
      // drop / stay / rise cycle and the contact freeze). Rank ladder
      // (user-fixed): 1阶 1 枚 / 2阶 1 枚冻结范围加大 / 3阶 2 枚 /
      // 4阶 2 枚冻结更久 / 5阶 3 枚；地面停留时长每阶 +0.5 秒.
      const gearCount = rk >= 5 ? 3 : rk >= 3 ? 2 : 1;
      const contactR = (rk >= 2 ? 66 : 54) * M.range;
      const stayDur = 2.2 + 0.5 * (rk - 1);
      const freezeDur = (rk >= 4 ? 2.2 : 1.6) * M.ctrl;
      // The demon head is persistent: an automatic re-cast finds the
      // head its CD instance owns (demonUid) and spits from THAT
      // head; a first cast (or a head dismissed by a training reset)
      // materialises a fresh one at the drop point. Either way the
      // head then hangs at its spot for the rest of the battle —
      // gears reeled back means CD, not disappearance.
      let demon = demonUid !== undefined ? s.demons.find((d) => d.uid === demonUid) : undefined;
      if (!demon) {
        demon = { uid: nextUid(), x, mouthY: groundY - 196, groundY, born: s.elapsed };
        s.demons.push(demon);
        spawnedDemonUid = demon.uid;
      }
      const group = demon.uid;
      const mouthY = demon.mouthY;
      for (const off of gearOffsets(gearCount, contactR)) {
        s.gears.push({
          // starts IN the demon's mouth; the drop phase arcs it out
          // to its ground slot (restX) on a parabola
          x: demon.x,
          y: mouthY,
          restX: demon.x + off,
          restY: groundY - 8,
          mouthY,
          groundY,
          group,
          groupX: demon.x,
          phase: "drop",
          t: 0,
          stayDur,
          freezeDur,
          dmg: (SKILL_NUMBERS[2]?.dmg ?? 55) * M.dmg,
          shred: SKILL_NUMBERS[2]?.shred ?? 10,
          contactR,
          spin: Math.random() * Math.PI * 2,
          hitAt: new Map(),
        });
      }
      s.fx.push("freeze");
      break;
    }
    case 3: { // 圣光锁链 — golden chains converge on the target from many directions
      const m = nearestMonster(s, x, y, 110);
      if (!m) {
        if (!auto) say(s, "点一只怪物来锁链它");
        return false;
      }
      applyControl(s, m, "root", 3 * M.ctrl);
      applyControl(s, m, "stun", 3 * M.ctrl);
      shredResist(m, SKILL_NUMBERS[3]?.shred ?? 25, 8);
      // 圣光锁链： multiple chains fly in from DIFFERENT directions
      // and converge on the SAME target, locking its body (effect
      // anchors: x/y = the target's GROUND point for the seal — the
      // seal always lies on the road under the target (GROUND_Y),
      // never floating at the height the player released at; x2/y2
      // = the target itself for the converging chains), wrapped in
      // golden runes.
      addEffect(s, "holychain", m.x, GROUND_Y, m.x, m.y, 1.55, "#fbbf24");
      s.fx.push("heal");
      break;
    }
    case 4: // 迷雾领域 — the violet-grey vortex fog itself is the visual
      s.zones.push({ kind: "mist", x, y: groundY, r: 105 * M.range, t: 6 * M.ctrl, dur: 6 * M.ctrl, dps: 0, tickAcc: 0 });
      break;
    case 5: { // 爆裂火球 A — ONE merged effect: the ball's flight is
      // the 过程 beat and the blast only ignites the frame it lands
      // (the old pair ran on independent clocks and the blast fired
      // before the ball arrived). Then hit monsters keep burning.
      addEffect(s, "fireball", elfPos().x, elfPos().y, x, groundY, 1.6, "#fb923c", rk);
      for (const m of monstersIn(s, x, groundY, 95 * M.range)) {
        damageMonster(s, m, (SKILL_NUMBERS[5]?.dmg ?? 120) * M.dmg, "#fdba74", { shieldMul: SKILL_NUMBERS[5]?.shieldMul });
        m.burnDps = Math.max(m.burnDps, (SKILL_NUMBERS[5]?.zoneDps ?? 25) * M.dmg);
        m.burnTime = Math.max(m.burnTime, 3);
      }
      s.fx.push("explosion");
      break;
    }
    case 6: { // 雷电连锁 — branching lightning hops monster to monster
      const first = nearestMonster(s, x, y, 120);
      if (!first) {
        if (!auto) say(s, "点一只怪物释放雷电连锁");
        return false;
      }
      const hitSet: Monster[] = [first];
      let cur = first;
      for (let i = 0; i < 3; i++) {
        const next = nearestMonster(s, cur.x, cur.y, 200);
        if (!next || hitSet.includes(next)) break;
        hitSet.push(next);
        cur = next;
      }
      let prev = elfPos();
      for (const m of hitSet) {
        addEffect(s, "lightning", prev.x, prev.y, m.x, m.y, 0.8, "#a78bfa");
        damageMonster(s, m, (SKILL_NUMBERS[6]?.dmg ?? 90) * M.dmg, "#fef08a", { eliteMul: SKILL_NUMBERS[6]?.eliteMul });
        // A 连锁麻痹： every hop also paralyses briefly.
        applyControl(s, m, "stun", (SKILL_NUMBERS[6]?.ctrl ?? 0.6) * M.ctrl);
        prev = m;
      }
      s.fx.push("thunder");
      break;
    }
    case 7: // 奥术箭雨 A — multi-hit arrow rain with % max-HP damage per second
      s.zones.push({ kind: "arrowrain", x, y: groundY, r: 100 * M.range, t: 4, dur: 4, dps: (SKILL_NUMBERS[7]?.zoneDps ?? 30) * M.dmg, tickAcc: 0, pct: (SKILL_NUMBERS[7]?.pct ?? 0.01) * M.dmg });
      break;
    case 8: { // 精灵贯穿箭 C — THREE crystal arrows spear the row at once
      const row = s.monsters
        .filter((m) => !m.dead && m.banishedT <= 0 && Math.abs(m.y - groundY) < 85)
        .sort((a, b) => a.x - b.x);
      // a rune array blooms open at the LEFT, beside her staff orb,
      // and the three arrows shoot out of it (drawn in draw.ts; the
      // arrows' own launch points sit inside the array's disc)
      addEffect(s, "piercecircle", elfPos().x + 36, elfPos().y, rk, 0, 1.15, "#93c5fd");
      for (let a = 0; a < 3; a++) {
        // rows spread ±22px so the three parallel arrows read as
        // three distinct spears, not one thick blob
        addEffect(s, "pierce", elfPos().x, elfPos().y - 22 + a * 22, W, groundY - 22 + a * 22, 1.1, "#93c5fd");
      }
      row.forEach((m, i) =>
        damageMonster(s, m, (SKILL_NUMBERS[8]?.dmg ?? 65) * M.dmg * 3 * Math.pow(0.9, i), "#bbf7d0", { shieldMul: SKILL_NUMBERS[8]?.shieldMul }),
      );
      s.fx.push("shoot");
      break;
    }
    case 9: // 时间停滞 — the great blue clock array freezes the field
      s.timeStop = 3 * M.ctrl;
      s.timeStopMax = s.timeStop;
      for (const m of s.monsters) if (!m.dead) shredResist(m, SKILL_NUMBERS[9]?.shred ?? 20, 8);
      addEffect(s, "timecircle", W / 2, 185, rk, 0, 2.1, "#7dd3fc");
      s.fx.push("freeze");
      break;
    case 10: // 世界树根须 — roots burst out at EVERY monster's feet and bind it where it stands (drawn per-monster while worldRoot lasts)
      s.worldRoot = 2.5 * M.ctrl;
      for (const m of s.monsters) if (!m.dead) shredResist(m, SKILL_NUMBERS[10]?.shred ?? 20, 8);
      break;
    case 11: // 月蚀领域 C — black moon disc + rune circle; monsters inside
      // take amplified CARD damage (applied in the zone-influence pass).
      s.zones.push({ kind: "eclipse", x, y: groundY, r: 140 * M.range, t: 6 * M.ctrl, dur: 6 * M.ctrl, dps: 0, tickAcc: 0 });
      break;
    case 12: { // 放逐之门 — a HELL GATE tears open beside the locked
      // target, chains lash out of its mouth, wrap the monster and
      // HAUL it into the gate; it then stays off-field for 3 s, and
      // the gate spits it back at the same spot, heavily wounded.
      const near = monstersIn(s, x, groundY, 150 * M.range).filter((m) => m.banishPullT <= 0 && m.banishChainT <= 0);
      const elite = near
        .filter((m) => m.tier === "精英" || m.tier === "Boss")
        .sort((a, b) => b.maxHp - a.maxHp)[0];
      const target = elite ?? near.sort((a, b) => b.maxHp - a.maxHp)[0];
      if (!target) {
        if (!auto) say(s, "放逐之门要指着一只怪物释放（优先放逐精英）");
        return false;
      }
      // the gate rises on the road just BEHIND the target (away
      // from the tower), so the haul drags it backwards into the
      // gate mouth; near the right edge it flips to the other side
      let gateX = target.x + 105;
      if (gateX > W - 55) gateX = Math.max(150, target.x - 105);
      // Timing audit fix: the cast only raises the gate and sends
      // the chains FLYING (banishChainT). The monster is NOT grabbed
      // yet — banishFromX/Y are captured when the chains land (see
      // the monster pass in stepBattle), and only then does the
      // haul (banishPullT) begin. Starting the drag here was the
      // "怪先动、链后到" bug.
      target.banishChainT = BANISH_CHAIN_T;
      target.banishGateX = gateX;
      target.banishFromX = target.x;
      target.banishFromY = target.y;
      target.banishDmg = (SKILL_NUMBERS[12]?.dmg ?? 120) * M.dmg;
      target.banishPct = SKILL_NUMBERS[12]?.pct ?? 0.15;
      target.freeze = 0;
      target.root = 0;
      target.stun = 0;
      // anchors: x/y = the gate's ground point (the gate STANDS on
      // the road), x2 = the target's uid (draw.ts chains the LIVE
      // monster to the gate as it is hauled), y2 = rank
      addEffect(s, "hellgate", gateX, GROUND_Y, target.uid, rk, 1.75, "#f87171");
      addFloat(s, target.x, target.y - 30, "放逐！", "#fca5a5");
      s.fx.push("explosion");
      break;
    }
    case 13: // 陨星坠落 — the cast ONLY calls the meteor down. Its
      // damage, the lava (burn) zone, the explosion sound and the
      // shake are deferred to the landing frame via meteorQueue
      // (audit fix, 2026-12-13: damage and lava used to apply at
      // cast time, ~0.94 s before the rock arrived — "岩浆先铺").
      addEffect(s, "meteor", x, groundY, rk, 0, 1.8, "#f97316");
      s.meteorQueue.push({ t: METEOR_FALL_T, x, mul: M.dmg, rangeMul: M.range });
      break;
    case 14: // 圣光审判 — the cross-sword falls and plants itself
      // upright in the MIDDLE of the ground; the full-screen damage
      // fires at the planting moment (see judgmentQueue in
      // stepBattle), not at cast time
      addEffect(s, "judgment", W / 2, ROAD_Y, rk, 0, 1.85, "#fde68a");
      s.judgmentQueue.push({ t: 0.71, mul: M.dmg });
      s.fx.push("heal");
      break;
    case 15: { // 古龙吐息 A — FAN-shaped breath: the cone widens with
      // distance from the elf, and everything inside keeps burning.
      const from = elfPos();
      const fan = s.monsters.filter((m) => {
        if (m.dead || m.banishedT > 0 || m.x < from.x) return false;
        const halfW = 55 + (m.x - from.x) * 0.38;
        return Math.abs(m.y - groundY) < halfW;
      });
      addEffect(s, "dragonfire", from.x, from.y, W, groundY, 1.65, "#fb923c");
      for (const m of fan) {
        damageMonster(s, m, (SKILL_NUMBERS[15]?.dmg ?? 80) * M.dmg, "#fdba74", { eliteMul: SKILL_NUMBERS[15]?.eliteMul });
        m.burnDps = Math.max(m.burnDps, (SKILL_NUMBERS[15]?.zoneDps ?? 40) * M.dmg);
        m.burnTime = Math.max(m.burnTime, 3);
      }
      s.fx.push("explosion");
      break;
    }
    case 16: { // 终焉之箭 B — one arrow pierces the WHOLE road: every
      // monster on the line is hit, nearer ones slightly harder.
      // Timing audit fix (2026-12-13): the cast only LOOSES the
      // arrow. Each monster's damage AND its doomburst are deferred
      // to the frame the arrow's head reaches that monster's x
      // (doomQueue, delays from doomDelayForX, matching the flight
      // the doomarrow effect draws) — bursts used to erupt on every
      // monster at cast time, long before the arrow arrived
      // ("箭没到先爆").
      const row = s.monsters
        .filter((m) => !m.dead && m.banishedT <= 0 && Math.abs(m.y - groundY) < 85)
        .sort((a, b) => a.x - b.x);
      addEffect(s, "doomarrow", elfPos().x, elfPos().y, W, groundY, DOOM_DUR, "#bfdbfe");
      row.forEach((m, i) => {
        s.doomQueue.push({
          t: doomDelayForX(m.x, elfPos().x),
          uid: m.uid,
          dmg: (SKILL_NUMBERS[16]?.dmg ?? 260) * M.dmg * Math.pow(0.92, i),
          pct: SKILL_NUMBERS[16]?.pct,
          eliteMul: SKILL_NUMBERS[16]?.eliteMul,
          rk,
        });
      });
      s.fx.push("thunder");
      break;
    }
    default:
      return false;
  }
  s.elfAttackT = 0; // she swings her staff for card casts too
  if (paysCost) {
    for (const key of Object.keys(cost) as ElementKey[]) {
      s.elements[key] -= cost[key] ?? 0;
    }
  }
  // A manual cast ALWAYS leaves a top-of-screen CD instance — in a
  // real battle and in the training camp alike: when the instance's
  // countdown ends it re-casts this card at this position for free
  // and restarts its own countdown, looping for the rest of the
  // battle (see the loop pass in stepBattle). An automatic re-cast
  // creates nothing — its instance just restarts. The training camp
  // uses the exact same cooldown as a real battle (the user asked
  // for it to go back to normal), and the legacy training cooldown
  // record is kept alongside for the toolbar's CD reset.
  const cdSet = Math.round(card.cd * M.cd * 10) / 10;
  if (s.training) s.cooldowns[id] = cdSet;
  if (!auto) {
    s.loops.push({ uid: nextUid(), id, x, y: groundY, t: cdSet, dur: cdSet, demonUid: spawnedDemonUid });
  }
  s.castingSkill = null;
  return true;
}

function castNormalAt(s: BattleState, item: HandCard, x: number, y: number) {
  const card = normalById(item.id);
  const star = item.star;
  // Permanent rank is the base growth; the in-battle star level multiplies
  // on top of it (rank always wins as the persistent foundation).
  const rk = s.normalRanks[item.id - 1] ?? 1;
  const RM = normalRankMult(rk);
  // Ground-only rule, same as skill cards: area (position) normal
  // cards always land on the road surface, never in the air.
  const groundY = isAreaCardTarget(card.target) ? GROUND_Y : Math.max(240, Math.min(ROAD_Y, y));
  const consume = () => {
    s.hand = s.hand.filter((h) => h.uid !== item.uid);
  };
  switch (item.id) {
    case 1: // 小火球 B — ONE merged effect: high PARABOLA flight,
      // then the explosion ignites on the landing frame (star in mag)
      addEffect(s, "arcfire", elfPos().x, elfPos().y, x, groundY, 1.8, "#fb923c", star);
      for (const m of monstersIn(s, x, groundY, 60 + star * 12))
        damageMonster(s, m, (NORMAL_NUMBERS[1]?.dmg ?? 55) * star * RM, "#fdba74", { shieldMul: NORMAL_NUMBERS[1]?.shieldMul });
      s.fx.push("explosion");
      break;
    case 2: { // 冰锥术 — small ice cones fall from the sky; EVERY monster
      // a cone touches is frozen. Cone count = star (1★ 1 根 / 2★ 2 根 /
      // 3★ 3 根), spread around the drop point.
      const coneR = 78 * (1 + 0.05 * (rk - 1));
      const offsets = star === 1 ? [0] : star === 2 ? [-coneR * 0.85, coneR * 0.85] : [-coneR * 1.5, 0, coneR * 1.5];
      const hitSet = new Set<Monster>();
      for (const off of offsets) {
        const cx = x + off;
        // ONE merged effect per cone: the fall is the 过程 beat, the
        // crystal eruption starts on the landing frame (the old
        // shatter effect started growing while the cone was still
        // in the air)
        addEffect(s, "icefall", cx, groundY, star, 0, 1.75, "#7dd3fc", star);
        for (const m of monstersIn(s, cx, groundY, coneR)) hitSet.add(m);
      }
      for (const m of hitSet) {
        damageMonster(s, m, (NORMAL_NUMBERS[2]?.dmg ?? 40) * star * RM, "#a5f3fc", { pctMaxHp: (NORMAL_NUMBERS[2]?.pct ?? 0) * star });
        applyControl(s, m, "freeze", (0.9 + star * 0.3) * RM);
      }
      s.fx.push("freeze");
      break;
    }
    case 3: // 藤蔓束缚 B — area root: vines burst out, then the zone holds a patch
      s.zones.push({ kind: "vine", x, y: groundY, r: (70 + star * 12) * (1 + 0.05 * (rk - 1)), t: (2.5 + star * 0.7) * RM, dur: (2.5 + star * 0.7) * RM, dps: 6 * star * RM, tickAcc: 0 });
      addEffect(s, "vineburst", x, groundY, star, 0, 1.1, "#4ade80");
      break;
    case 4: { // 闪电箭 B — the arrow flies a PARABOLA to the first monster
      // (arclight effect), then lightning chains between monsters.
      const first = nearestMonster(s, x, y, 130);
      if (!first) return say(s, "点一只怪物释放闪电箭");
      addEffect(s, "arclight", elfPos().x, elfPos().y, first.x, first.y, 0.9, "#a78bfa");
      const hitSet: Monster[] = [first];
      let cur = first;
      for (let i = 0; i < 1 + star; i++) {
        const next = nearestMonster(s, cur.x, cur.y, 180);
        if (!next || hitSet.includes(next)) break;
        hitSet.push(next);
        cur = next;
      }
      let prev: { x: number; y: number } = first;
      for (const m of hitSet) {
        if (m !== first) addEffect(s, "lightning", prev.x, prev.y, m.x, m.y, 0.72, "#a78bfa");
        damageMonster(s, m, (NORMAL_NUMBERS[4]?.dmg ?? 40) * star * RM, "#fef08a", { eliteMul: NORMAL_NUMBERS[4]?.eliteMul });
        prev = m;
      }
      s.fx.push("thunder");
      break;
    }
    case 5: // 毒雾 C — stacking poison: dps is applied per-stack in the
      // zone pass (dps field unused for poison zones; see stepBattle).
      s.zones.push({ kind: "poison", x, y: groundY, r: 80 * (1 + 0.05 * (rk - 1)), t: 4, dur: 4, dps: (NORMAL_NUMBERS[5]?.zoneDps ?? 9) * star * RM, tickAcc: 0 });
      break;
    case 6: { // 疾风波 — wind knockback, shaped by star (user-fixed):
      // 1★ small area, gentle push / 2★ bigger area, farther push /
      // 3★ FULL-SCREEN gale: strong push on everything (Boss only by
      // its control-resist chance) and every monster takes +25%
      // damage for a while, Boss included.
      if (star >= 3) {
        addEffect(s, "stormwind", W / 2, groundY, star, 0, 1.7, "#5eead4");
        for (const m of s.monsters) {
          if (m.dead || m.banishedT > 0) continue;
          m.vulnPct = Math.max(m.vulnPct, 0.25);
          m.vulnT = Math.max(m.vulnT, 6);
          const push = m.tier === "Boss" ? (Math.random() < 1 - effCtrlResist(m) ? 190 * RM : 0) : 190 * RM * (1 - effCtrlResist(m));
          if (push > 0) m.x = Math.min(SPAWN_X, m.x + push);
          damageMonster(s, m, (NORMAL_NUMBERS[6]?.dmg ?? 20) * star * RM, "#ccfbf1");
        }
        say(s, "疾风波 3 星：全屏大风！所有怪物受伤增加");
      } else {
        const r = star === 1 ? 90 : 145;
        const pushDist = (star === 1 ? 45 : 115) * RM;
        addEffect(s, "windwave", x, groundY, star, 0, 1.3, "#5eead4");
        for (const m of monstersIn(s, x, groundY, r)) {
          if (!m.ctrlImmune) m.x = Math.min(SPAWN_X, m.x + pushDist * (1 - effCtrlResist(m)));
          damageMonster(s, m, (NORMAL_NUMBERS[6]?.dmg ?? 20) * star * RM, "#ccfbf1");
        }
      }
      s.fx.push("shoot");
      break;
    }
    default:
      return;
  }
  void card;
  // No generic cast / impact rings for normal cards either: each case
  // above shows exactly the form its card face shows.
  s.elfAttackT = 0;
  consume();
}

// ---------- normal card merging ----------

export function canMergeHand(s: BattleState): boolean {
  const counts = new Map<string, number>();
  for (const h of s.hand) {
    if (h.star >= 3) continue;
    const key = `${h.id}:${h.star}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  for (const v of counts.values()) if (v >= 3) return true;
  return false;
}

export function mergeHand(s: BattleState): boolean {
  let merged = false;
  for (;;) {
    const groups = new Map<string, HandCard[]>();
    for (const h of s.hand) {
      if (h.star >= 3) continue;
      const key = `${h.id}:${h.star}`;
      const arr = groups.get(key) ?? [];
      arr.push(h);
      groups.set(key, arr);
    }
    let did = false;
    for (const [, arr] of groups) {
      if (arr.length >= 3) {
        const first = arr[0]!;
        const removeUids = new Set(arr.slice(0, 3).map((h) => h.uid));
        s.hand = s.hand.filter((h) => !removeUids.has(h.uid));
        s.hand.push({ uid: nextUid(), id: first.id, star: first.star + 1 });
        // Merging also feeds the element economy: 1★→2★ grants 5
        // particles of the card's element, 2★→3★ grants 10.
        const el = NORMAL_ELEMENT[first.id];
        const bonus = first.star === 1 ? PARTICLES_MERGE_TO_2 : PARTICLES_MERGE_TO_3;
        if (el) gainParticles(s, el, bonus);
        say(
          s,
          el
            ? `「${normalById(first.id).name}」合成为 ${first.star + 1} 星，${ELEMENT_META[el].label}颗粒 +${bonus}`
            : `「${normalById(first.id).name}」合成为 ${first.star + 1} 星`,
        );
        s.fx.push("merge");
        did = true;
        merged = true;
        break;
      }
    }
    if (!did) break;
  }
  sortHand(s);
  return merged;
}

// Keeps the normal-card hand tidy: same-name cards sit next to each
// other, ordered by star inside each name group. Every card keeps
// its own slot in the row — grouping is by adjacency, never by
// stacking cards on top of each other. Runs after every draw /
// merge, so the row re-sorts itself as cards come and go.
export function sortHand(s: BattleState) {
  s.hand.sort((a, b) => a.id - b.id || a.star - b.star || a.uid - b.uid);
}

// ---------- main step ----------

export function stepBattle(s: BattleState, rawDt: number) {
  if (s.paused || s.phase !== "fighting") {
    // Still tick down visual effects while paused-ended states settle.
    tickVisuals(s, rawDt);
    return;
  }
  const dt = Math.min(rawDt, 0.05) * s.speed;
  s.elapsed += dt;
  s.elfAttackT += dt;

  // Wave flow: monsters arrive wave by wave, never as one endless
  // stream. A wave is cleared when everything it spawned is dead;
  // then a short breather counts down to the next wave. If a wave
  // drags past the cap, the next wave joins anyway (pressure, not a
  // stall). Training camp has no waves at all.
  if (!s.training) {
    if (s.waveResting) {
      s.waveTimer -= dt;
      if (s.waveTimer <= 0) {
        s.wave++;
        s.queue = [...(s.waves[s.wave - 1] ?? [])];
        s.waveResting = false;
        s.waveElapsed = 0;
        s.spawnTimer = 0.3;
        say(s, `第 ${s.wave} 波来了！`);
      }
    } else {
      s.waveElapsed += dt;
      if (s.queue.length) {
        s.spawnTimer -= dt;
        if (s.spawnTimer <= 0) {
          const next = s.queue.shift();
          if (next) spawnMonster(s, next);
          s.spawnTimer = s.mods.spawnInterval * 0.6;
        }
      } else if (s.monsters.length === 0) {
        s.wavesCleared = Math.max(s.wavesCleared, s.wave);
        if (s.wave >= s.totalWaves) {
          s.phase = "won";
          s.fx.push("victory");
        } else {
          s.waveResting = true;
          s.waveTimer = 4;
          say(s, `第 ${s.wave} 波守住了！下一波 4 秒后到来`);
        }
      } else if (s.waveElapsed > 30 && s.wave < s.totalWaves) {
        // Overtime: the next wave piles in on top of the survivors.
        s.wave++;
        s.queue = [...(s.waves[s.wave - 1] ?? [])];
        s.waveElapsed = 0;
        s.spawnTimer = 0.3;
        say(s, `第 ${s.wave} 波提前压上来了！`);
      }
    }
  }

  // Cooldowns
  for (const key of Object.keys(s.cooldowns)) {
    const id = Number(key);
    s.cooldowns[id] = Math.max(0, (s.cooldowns[id] ?? 0) - dt);
  }

  // Top-of-screen CD instances: each one counts down and, at zero,
  // re-casts its card at its original position for free, then starts
  // its countdown over — an endless loop until the battle ends. A
  // targeted card whose spot currently has no monster in reach does
  // not restart the whole cycle; it retries shortly instead.
  for (const loop of s.loops) {
    loop.t -= dt;
    if (loop.t <= 0) {
      loop.t = castSkillAt(s, loop.id, loop.x, loop.y, true, loop.demonUid) ? loop.dur : 1.5;
    }
  }

  // 圣光审判 impacts: when a falling sword's timer runs out — the
  // moment it plants in the middle of the ground — its full-screen
  // judgment damage hits every monster on the field.
  if (s.judgmentQueue.length) {
    for (const j of s.judgmentQueue) j.t -= dt;
    const fired = s.judgmentQueue.filter((j) => j.t <= 0);
    s.judgmentQueue = s.judgmentQueue.filter((j) => j.t > 0);
    for (const j of fired) {
      for (const m of s.monsters) {
        if (!m.dead)
          damageMonster(s, m, (m.dark ? (SKILL_NUMBERS[14]?.darkDmg ?? 200) : (SKILL_NUMBERS[14]?.dmg ?? 110)) * j.mul, "#fef9c3", {
            eliteMul: SKILL_NUMBERS[14]?.eliteMul,
          });
      }
      // the shake belongs to THIS frame — the planting — not to
      // the cast 0.71 s earlier (timing audit, 2026-12-13)
      s.shake = Math.max(s.shake, 10);
      s.fx.push("explosion");
    }
  }

  // 陨星坠落 impacts: when a falling meteor's timer runs out — the
  // frame the rock slams into the road in draw.ts — its damage, the
  // lava zone it leaves behind, the explosion sound and the shake
  // all happen at once, and not a frame earlier.
  if (s.meteorQueue.length) {
    for (const q of s.meteorQueue) q.t -= dt;
    const fired = s.meteorQueue.filter((q) => q.t <= 0);
    s.meteorQueue = s.meteorQueue.filter((q) => q.t > 0);
    for (const q of fired) {
      for (const m of monstersIn(s, q.x, GROUND_Y, 120 * q.rangeMul))
        damageMonster(s, m, (SKILL_NUMBERS[13]?.dmg ?? 260) * q.mul, "#fdba74", {
          pctMaxHp: SKILL_NUMBERS[13]?.pct,
          shieldMul: SKILL_NUMBERS[13]?.shieldMul,
        });
      s.zones.push({ kind: "burn", x: q.x, y: GROUND_Y, r: 110 * q.rangeMul, t: 4, dur: 4, dps: (SKILL_NUMBERS[13]?.zoneDps ?? 30) * q.mul, tickAcc: 0 });
      s.shake = Math.max(s.shake, 13);
      s.fx.push("explosion");
    }
  }

  // 终焉之箭 strikes: each queued entry fires when the arrow's head
  // reaches that monster. The burst is spawned at the monster's
  // LIVE position on that frame, so the visual and the damage can
  // never precede the arrow — and a monster that died or was
  // banished before the arrow arrived is simply passed through.
  if (s.doomQueue.length) {
    for (const q of s.doomQueue) q.t -= dt;
    const fired = s.doomQueue.filter((q) => q.t <= 0);
    s.doomQueue = s.doomQueue.filter((q) => q.t > 0);
    let anyHit = false;
    for (const q of fired) {
      const m = s.monsters.find((mm) => mm.uid === q.uid);
      if (!m || m.dead || m.banishedT > 0) continue;
      addEffect(s, "doomburst", m.x, m.y, q.rk, 0, 1.0, "#bfdbfe");
      damageMonster(s, m, q.dmg, "#e9d5ff", { pctMaxHp: q.pct, eliteMul: q.eliteMul });
      anyHit = true;
    }
    // one soft kick as the great arrow finishes its pass
    if (anyHit && s.doomQueue.length === 0) s.shake = Math.max(s.shake, 5);
  }

  // Global control timers
  s.timeStop = Math.max(0, s.timeStop - dt);
  s.shake = Math.max(0, s.shake - dt * 15);
  s.worldRoot = Math.max(0, s.worldRoot - dt);
  s.towerFlash = Math.max(0, s.towerFlash - dt);
  s.messageT = Math.max(0, s.messageT - dt);

  // Normal card timer: deals up to the 10-card hand cap; when the
  // hand is full the timer simply waits for a free slot (and says so
  // once in a while). Every gain is followed by AUTO-MERGE: 3 cards
  // of the same name+star fuse into the next star immediately, and
  // mergeHand loops so chain merges resolve in the same tick — the
  // player never has to press a merge button.
  s.normalTimer -= dt;
  if (s.normalTimer <= 0) {
    s.normalTimer = NORMAL_CARD_INTERVAL;
    if (s.hand.length < NORMAL_HAND_LIMIT) {
      const drawn = { uid: nextUid(), id: s.nextNormalId, star: 1 };
      s.nextNormalId = NORMAL_CARDS[Math.floor(Math.random() * NORMAL_CARDS.length)]!.id;
      s.hand.push(drawn);
      gainNormalCardParticles(s, drawn.id);
      s.fx.push("cardDraw");
      mergeHand(s);
    } else if (s.messageT <= 0) {
      say(s, `手牌已满（${NORMAL_HAND_LIMIT} 张），用掉一些后继续发卡`);
    }
  }

  // Elf auto attack
  s.attackCool -= dt;
  if (s.attackCool <= 0) {
    fireWeapon(s);
    s.attackCool = s.weapon.rate;
  }

  // Zones
  for (const z of s.zones) {
    z.t -= dt;
    if (z.kind === "trap") {
      const trigger = s.monsters.find((m) => !m.dead && Math.hypot(m.x - z.x, m.y - z.y) <= z.r);
      if (trigger) {
        z.t = 0;
        addEffect(s, "frostburst", z.x, z.y, 2, 0, 1.1, "#7dd3fc");
        for (const m of monstersIn(s, z.x, z.y, 95)) {
          applyControl(s, m, "freeze", SKILL_NUMBERS[2]?.ctrl ?? 1.2);
          shredResist(m, SKILL_NUMBERS[2]?.shred ?? 20, 6);
          damageMonster(s, m, SKILL_NUMBERS[2]?.dmg ?? 40, "#cffafe");
        }
        s.fx.push("freeze");
      }
      continue;
    }
    if (z.kind === "poison") {
      // 毒雾 C 叠毒： standing in the cloud adds a stack every half
      // second (max 5); the damage itself ticks per-monster from its
      // stack count (see the monster loop), so more stacks = faster
      // drain, and the poison lingers briefly after leaving.
      z.tickAcc += dt;
      while (z.tickAcc >= 0.5) {
        z.tickAcc -= 0.5;
        for (const m of monstersIn(s, z.x, z.y, z.r)) {
          m.poisonStacks = Math.min(5, m.poisonStacks + 1);
          m.poisonDps = Math.max(m.poisonDps, z.dps);
          m.poisonT = 4;
        }
      }
    } else if (z.dps > 0) {
      z.tickAcc += dt;
      while (z.tickAcc >= 0.5) {
        z.tickAcc -= 0.5;
        for (const m of monstersIn(s, z.x, z.y, z.r))
          damageMonster(s, m, z.dps * 0.5, "#bef264", z.pct ? { pctMaxHp: z.pct * 0.5 } : undefined);
      }
    }
  }
  s.zones = s.zones.filter((z) => z.t > 0);

  // 恶魔齿轮 cycle: drop (the head SPITS the gear out on a true
  // projectile parabola — uniform horizontal travel, gravity
  // steepening the fall into its ground slot) -> stay (resting on
  // the ground) -> rise (the chain reels it back along the same
  // arc reversed). Landing
  // deals the gear's damage once; in every phase, any monster the
  // gear touches is frozen — Bosses included — re-applied at most
  // twice a second per monster per gear so a gear resting on a
  // monster keeps it frozen until the gear leaves, plus the freeze
  // duration after last contact.
  for (const gear of s.gears) {
    gear.t += dt;
    if (gear.phase === "drop") {
      const f = Math.min(1, gear.t / GEAR_DROP_T);
      // a true projectile spit: uniform horizontal travel, vertical
      // travel on the chord plus the gravity bulge toward the sky —
      // the gear leaves the mouth on its launch tangent and steepens
      // into its ground slot (mirrors draw.ts projArc)
      gear.x = gear.groupX + (gear.restX - gear.groupX) * f;
      gear.y = gear.mouthY + (gear.restY - gear.mouthY) * f - 4 * 14 * f * (1 - f);
      if (f >= 1) {
        gear.phase = "stay";
        gear.t = 0;
        addEffect(s, "frostburst", gear.x, gear.groundY, 2, 0, 1.1, "#7dd3fc");
        for (const m of monstersIn(s, gear.x, gear.groundY, gear.contactR + 16)) {
          damageMonster(s, m, gear.dmg, "#cffafe");
        }
        s.fx.push("freeze");
      }
    } else if (gear.phase === "stay") {
      if (gear.t >= gear.stayDur) {
        gear.phase = "rise";
        gear.t = 0;
      }
    } else {
      const f = Math.min(1, gear.t / GEAR_RISE_T);
      // the chain reels the gear back along the SAME projectile arc
      // it flew out on, reversed
      gear.x = gear.restX + (gear.groupX - gear.restX) * f;
      gear.y = gear.restY + (gear.mouthY - gear.restY) * f - 4 * 14 * f * (1 - f);
    }
    for (const m of s.monsters) {
      if (m.dead || m.banishedT > 0) continue;
      if (Math.hypot(m.x - gear.x, m.y - gear.y) > gear.contactR + m.r * 0.4) continue;
      const last = gear.hitAt.get(m.uid) ?? -99;
      if (s.elapsed - last < 0.5) continue;
      gear.hitAt.set(m.uid, s.elapsed);
      applyControl(s, m, "freeze", gear.freezeDur);
      shredResist(m, gear.shred, 6);
    }
  }
  s.gears = s.gears.filter((gear) => !(gear.phase === "rise" && gear.t >= GEAR_RISE_T));

  // Monsters
  for (const m of s.monsters) {
    if (m.dead) continue;
    m.hitFlash = Math.max(0, m.hitFlash - dt);
    // Banished monsters are off-field: no timers, no movement, no
    // attacks — the banish clock is all that runs, and when it ends
    // the monster returns and immediately takes its return damage.
    if (m.banishedT > 0) {
      m.banishedT -= dt;
      if (m.banishedT <= 0) {
        m.banishedT = 0;
        // the hell gate reopens on the road at the swallow spot and
        // spits the monster back out (a dragged flyer returns to
        // its own lane height); the return damage lands at once
        m.y = m.banishFromY;
        addEffect(s, "hellgate", m.x, GROUND_Y, -1, 2, 1.25, "#f87171");
        addFloat(s, m.x, m.y - 30, "放逐回归", "#fca5a5");
        damageMonster(s, m, m.banishDmg, "#fca5a5", { pctMaxHp: m.banishPct });
      }
      continue;
    }
    // Hell-gate chain flight: the gate is up and its chains are
    // still flying toward this monster. It is NOT grabbed yet —
    // this block only runs the flight clock (the monster's normal
    // movement / attacks below proceed untouched), and the grab
    // point is captured from its LIVE position on the frame the
    // chains land. Only then does the haul below start.
    if (m.banishChainT > 0) {
      m.banishChainT -= dt;
      if (m.banishChainT <= 0) {
        m.banishChainT = 0;
        m.banishFromX = m.x;
        m.banishFromY = m.y;
        m.banishPullT = BANISH_PULL_T;
        addFloat(s, m.x, m.y - m.r - 26, "锁链缠住了！", "#fca5a5");
      }
    }
    // Hell-gate haul: the gate's chains have this monster — it
    // cannot move, attack or cast while being dragged, its timers
    // hold, and when the haul completes it leaves the field and
    // the banish clock starts.
    if (m.banishPullT > 0) {
      m.banishPullT -= dt;
      const p = 1 - Math.max(0, m.banishPullT) / BANISH_PULL_T;
      // the chains latch for the first beat, then the haul
      // accelerates and slams home in the last stretch
      const t = Math.min(1, Math.max(0, (p - 0.2) / 0.8));
      const ease = t * t * (3 - 2 * t);
      m.x = m.banishFromX + (m.banishGateX - m.banishFromX) * ease;
      m.y = m.banishFromY + (GROUND_Y - 28 - m.banishFromY) * ease;
      if (m.banishPullT <= 0) {
        m.banishPullT = 0;
        m.x = m.banishGateX;
        m.y = GROUND_Y - 28;
        m.banishedT = 3;
        s.shake = Math.max(s.shake, 4.5);
        addFloat(s, m.x, m.y - 34, "吞入地狱！", "#f87171");
      }
      continue;
    }
    // Vulnerability timer （月蚀增伤 / 疾风波 3★ 易伤）.
    if (m.vulnT > 0) {
      m.vulnT -= dt;
      if (m.vulnT <= 0) m.vulnPct = 0;
    }
    // Stacking poison ticks from the monster's own stack count,
    // batched twice a second so the floats stay readable.
    if (m.poisonT > 0 && m.poisonStacks > 0) {
      m.poisonT -= dt;
      m.poisonAcc += dt;
      while (m.poisonAcc >= 0.5) {
        m.poisonAcc -= 0.5;
        damageMonster(s, m, m.poisonStacks * m.poisonDps * 0.5, "#bef264");
        if (m.dead) break;
      }
      if (m.poisonT <= 0) {
        m.poisonStacks = 0;
        m.poisonAcc = 0;
      }
      if (m.dead) continue;
    }
    m.attackT = Math.max(0, m.attackT - dt);
    m.freeze = Math.max(0, m.freeze - dt);
    m.root = Math.max(0, m.root - dt);
    m.stun = Math.max(0, m.stun - dt);
    m.summonCool -= dt;
    if (m.slowTime > 0) {
      m.slowTime -= dt;
      if (m.slowTime <= 0) m.slowFactor = 1;
    }
    if (m.burnTime > 0) {
      m.burnTime -= dt;
      damageMonster(s, m, m.burnDps * dt, "#fdba74");
      if (m.dead) continue;
    }
    // Control-resistance shred wears off.
    if (m.resistShredT > 0) {
      m.resistShredT -= dt;
      if (m.resistShredT <= 0) m.resistShred = 0;
    }
    // Hard-control drain: while a monster is frozen / rooted / stunned
    // it cannot move or attack (see the attack gate below) and keeps
    // taking control damage — this is what makes control chains a
    // real playstyle instead of a brief pause.
    if (isHardControlled(m)) {
      m.ctrlAcc += dt;
      while (m.ctrlAcc >= 0.5) {
        m.ctrlAcc -= 0.5;
        damageMonster(s, m, (10 + s.levelId * 0.5 + s.wave * 1.2) * 0.5, "#a5f3fc");
        if (m.dead) break;
      }
      if (m.dead) continue;
    }
    // World-root binding clock: runs for dummies too (it is the
    // VISUAL growth of the roots at this monster's feet; the root
    // itself is applied in the zone-influence pass below).
    if (s.worldRoot > 0 && !m.ctrlImmune) {
      m.rootBindT = Math.min(0.45, m.rootBindT + dt);
    } else if (m.rootBindT > 0) {
      m.rootBindT = Math.max(0, m.rootBindT - dt * 2.2);
    }
    // Training dummies never move, attack or summon.
    if (m.dummy) continue;

    // Zone influence
    let slow = m.slowFactor;
    m.silenced = false;
    m.inMist = false;
    for (const z of s.zones) {
      if (Math.hypot(m.x - z.x, m.y - z.y) > z.r + m.r * 0.4) continue;
      if (z.kind === "vine" || z.kind === "vinecage") {
        slow = Math.min(slow, 0.45);
        if (m.kind === "近战" && !m.ctrlImmune) m.root = Math.max(m.root, 0.15);
        shredResist(m, SKILL_NUMBERS[1]?.shred ?? 15, 0.6);
      } else if (z.kind === "mist") {
        slow = Math.min(slow, 0.7);
        m.inMist = true;
      } else if (z.kind === "eclipse") {
        // 月蚀领域 C 月蚀增伤： monsters inside take amplified card
        // damage (refreshed while they stand in the zone).
        m.vulnPct = Math.max(m.vulnPct, SKILL_NUMBERS[11]?.vuln ?? 0.3);
        m.vulnT = Math.max(m.vulnT, 0.7);
        slow = Math.min(slow, 0.85);
      }
    }
    if (s.worldRoot > 0 && !m.ctrlImmune) m.root = Math.max(m.root, 0.1);
    let speedMul = slow;
    if (m.freeze > 0 || m.root > 0 || m.stun > 0) speedMul = 0;
    if (s.timeStop > 0) speedMul *= m.tier === "Boss" ? 0.25 : 0;
    if (m.type === "werewolf" && m.hp < m.maxHp * 0.35) speedMul *= 1.5;

    // Stride phase advances with distance actually travelled, so each
    // monster's step cycle matches its own speed (spiders scuttle, zombies
    // lumber); rooted / frozen monsters only sway faintly.
    m.walkPhase += dt * (speedMul > 0 ? m.speed * speedMul * 0.1 : 1.2);
    if (m.x > m.stopX) {
      m.x -= m.speed * speedMul * dt;
    } else if (
      !isHardControlled(m) &&
      (speedMul > 0 || m.kind === "远程") &&
      !(s.timeStop > 0 && m.tier !== "Boss")
    ) {
      // In range: attack the tower. A hard-controlled monster can
      // neither move nor attack — that is the whole point of a
      // control chain (ranged monsters included).
      if (!m.silenced) {
        m.attackCool -= dt;
        if (m.attackCool <= 0) {
          m.attackCool = m.tier === "Boss" ? 1.3 : 1.6;
          if (m.kind === "近战" && m.tier !== "Boss") {
            towerDamage(s, m.dmg);
            m.dead = true; // melee monsters disappear after one hit on the tower
            addEffect(s, "burst", m.x, m.y, 0, 0, 0.3, "#f87171");
            continue;
          }
          if (m.kind === "近战") {
            // Boss melee claw: stays in place, with a lunge pose.
            m.attackT = m.attackDur = 0.35;
            towerDamage(s, m.dmg);
            addEffect(s, "burst", TOWER_X + 60, 330, 0, 0, 0.3, "#f87171");
          } else {
            // Ranged attack pose starts exactly as the projectile leaves.
            m.attackT = m.attackDur = 0.35;
            s.projectiles.push({
              x: m.x - m.r,
              y: m.y - 6,
              target: null,
              dmg: m.dmg,
              weaponId: -1,
              hostile: true,
              dud: m.inMist && Math.random() < 0.55,
              kind: m.type === "boss" ? "fire" : m.type === "archer" || m.type === "thrower" ? "arrow" : "blood",
              dead: false,
            });
            if (m.type === "vampire") {
              m.hp = Math.min(m.maxHp, m.hp + 12);
            }
          }
        }
      }
    }

    // Summons
    if (m.type === "necromancer" && m.summonCool <= 0 && m.x < 920) {
      m.summonCool = 7;
      spawnMonster(s, "skeleton", m.x + 45);
      say(s, "亡灵法师召唤了骷髅士兵");
    }
    if (m.type === "boss" && m.summonCool <= 0) {
      m.summonCool = 9;
      spawnMonster(s, "bat", m.x + 60);
      spawnMonster(s, "skeleton", m.x + 90);
      say(s, "骨龙召唤了援军");
    }
  }
  s.monsters = s.monsters.filter((m) => !m.dead);

  // Projectiles
  for (const p of s.projectiles) {
    if (p.hostile) {
      const tx = TOWER_X + 30;
      const ty = 260;
      const dx = tx - p.x;
      const dy = ty - p.y;
      const dist = Math.hypot(dx, dy);
      const step = 340 * dt;
      if (dist <= step + 6) {
        p.dead = true;
        if (!p.dud) towerDamage(s, p.dmg);
        else addFloat(s, tx, ty - 30, "落空", "#93c5fd");
      } else {
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
      }
    } else {
      const t = p.target;
      if (!t || t.dead) {
        p.dead = true;
        continue;
      }
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      const dist = Math.hypot(dx, dy);
      const step = 640 * dt;
      if (dist <= step + t.r * 0.5) {
        p.dead = true;
        applyWeaponHit(s, p);
      } else {
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
        // Moon-orb star trail: sparkles shed on a helical phase around
        // the flight path, so the trail reads as a swirling vortex.
        if (p.kind === "bolt") {
          p.trailAcc = (p.trailAcc ?? 0) + step;
          if (p.trailAcc > 11) {
            p.trailAcc = 0;
            const ph = (p.x + p.y) * 0.055;
            addEffect(s, "star", p.x + Math.cos(ph) * 7, p.y + Math.sin(ph) * 7, 0, 0, 0.3, "#bfe3ff");
          }
        }
      }
    }
  }
  s.projectiles = s.projectiles.filter((p) => !p.dead);
  s.monsters = s.monsters.filter((m) => !m.dead);

  tickVisuals(s, dt);
  // Winning is decided by the wave flow above: clearing the final
  // wave sets phase = "won". Losing is decided in towerDamage.
}

function tickVisuals(s: BattleState, dt: number) {
  for (const e of s.effects) e.t -= dt;
  s.effects = s.effects.filter((e) => e.t > 0);
  for (const f of s.floats) {
    f.t -= dt;
    f.y -= 34 * dt;
  }
  s.floats = s.floats.filter((f) => f.t > 0);
}

export { SKILL_CARDS, WEAPONS };
