// Battle engine for 精灵守塔完整版: pure game logic, no React.
// Rules (from the confirmed design):
// - The elf auto-attacks the monster nearest the tower with the equipped weapon.
// - Melee monsters hit the tower once and disappear; ranged monsters keep
//   shooting until killed. Tower HP reaching 0 loses the battle.
// - Skill cards: 8 chosen before battle, cooldown-based, player picks the
//   position/target. Normal cards arrive on a timer, 3 of a kind+star
//   merge up to the next star, topping out at 4★ (1 white / 2 blue /
//   3 purple / 4 gold).

import {
COMBAT_SCALE,
formatCombatNumber,
WORLD_BOSS_WARD_PCT,
WORLD_BOSS_HP_MUL,
ELEMENT_META,
MONSTER_TYPES,
NORMAL_CARDS,
NORMAL_CARD_INTERVAL,
NORMAL_ELEMENT,
NORMAL_STAR_MAX,
PARTICLES_MERGE_TO_2,
PARTICLES_MERGE_TO_3,
PARTICLES_MERGE_TO_4,
PARTICLES_PER_CARD_GAIN,
PARTICLES_PER_ELEMENT,
SKILL_CARDS,
SKILL_COSTS,
SPECIAL_GEAR_OPENING_CARDS,
SPECIAL_GEAR_STAR_WEIGHTS,
WIND_SUBSTITUTE_RATE,
SKILL_NUMBERS,
NORMAL_NUMBERS,
NORMAL_FIRE_R,
NORMAL_WIND_R,
thornPoisonDps,
thornSpikeDps,
WEAPONS,
MAX_FIELD_MONSTERS,
WAVE_CLEAR_REST_SECONDS,
levelTimeLimit,
waveIntervalSeconds,
monsterBuffs,
normalById,
normalRankMult,
normalRankOf,
normalRankRangeMult,
normalZoneRadius,
skillById,
skillRankMults,
weaponById,
lotteryStats,
gemStats,
clothingStats,
critMultiplier,
effectiveCritRate,
MOON_STAFF_EXECUTE_BONUS,
LOOP_STACK_FACTOR,
REACTION_ELEMENT_META,
SKILL_REACTION_ELEMENT,
NORMAL_REACTION_ELEMENT,
ELEMENT_ORDER,
petSkillDesc,
petSkillNumbers,
petSpeciesById,
PET_REALMS,
type ElementKey,
type PetInstance,
type LotteryStats,
type GemStats,
type ClothingStats,
type ReactionElement,
type ReactionKey,
type Weapon,
} from "./gameData";

export const W = 1000;
export const H = 500;
// Battle camera (user, 2026-12-16: 龙有点挡到主角，可以再稍微
// 往左上一点，或者把战斗页面整体放大一点 — then, after two
// zoom-IN passes, the correction: 你理解错了，是玩家的视野变大；
// same day, after the first pull-back to 0.8x: 视野再大一些）:
// the camera pulls BACK to 0.68x, so the visible window is
// ~1471x735 world units starting at (-254, -132) —
// x -254..1217, y -132..603 — about 47% more battlefield in each
// dimension than the original 1000x500 framing (the first step,
// 0.8x / 1250x625 at (-135, -70), was 25%): extra sky above the
// dragon and tower spire, the tower's full left flank, road
// running on past the spawn edge (monsters walk in from the
// right margin instead of popping at the frame edge), and mist
// below the road's front face for the card bar to sit over. The
// margins keep the 0.8x step's proportions, so the composition
// (road height on screen, dragon/elf clearance) is unchanged —
// everything just reads smaller with more battlefield around it.
// draw.ts paints the backdrop, road and full-screen overlays
// across this whole view rect, never just the 1000x500 world
// box, so no margin ever shows empty. Battle.tsx applies this
// in BOTH the canvas transform and the pointer -> world mapping
// (clientToLocal), so drag targeting stays exact.
export const BATTLE_ZOOM = 0.68;
// Card-effect size compensation (user, 2026-12-16: 够了，把所有
// 卡牌特效也跟上视野变大）: every card effect was staged at the
// original 1.0x framing, so at the widened 0.68x camera each one
// read 32% smaller on screen. FX_SCALE restores the exact
// on-screen size the effects were tuned at: every effect SUBJECT
// (painting / sequence frame / sprite / particle field / ring /
// seal / gear / flame width) is drawn FX_SCALE times larger in
// world units, about its own anchor. What deliberately does NOT
// scale: landing points, travel paths and timing (damage still
// settles on the frame the effect visibly arrives), reach geometry
// (dragon-flame length, bolt/chain spans between two points), the
// drag-preview ring (the true gameplay radius), body-fit wraps
// (holy-chain torso span, burning-monster flames), the elf's
// auto-attack, monsters, tower and dragon body. The draw helpers
// in draw.ts / geminiFx.ts / seqFx.ts / flameFx.ts apply this
// internally, so callers always pass the original staged sizes;
// distance-derived sizes (a bolt stretched between two points)
// are compensated at their call sites. If the camera ever moves
// again, this one constant follows it.
export const FX_SCALE = 1 / BATTLE_ZOOM;
export const BATTLE_VIEW_X = -254;
export const BATTLE_VIEW_Y = -132;
export const BATTLE_VIEW_W = W / BATTLE_ZOOM;
export const BATTLE_VIEW_H = H / BATTLE_ZOOM;
// Drop-centre rule (user, 2026-12-22: 所有卡牌只要手指范围的中心
// 不超出屏幕就能释放）: a drag release is legal iff the CENTRE of
// the finger's range is inside the visible battlefield rect above
// (world x -254..~1216.6, y -132..~603.3) — the centre may sit
// right against any screen edge, and the preview ring / effect may
// hang half off-screen; the radius never pulls the centre inward.
// Only a centre outside the screen is illegal. This replaces the
// legacy 0..W / 0..H world-box clamp, which predated the 0.68x
// camera widening and silently forbade the rightmost ~14.7% of the
// visible road (world x > 1000, past ~85.3% of screen width) even
// after monsters started walking in from the screen's right edge.
// Battle.tsx applies this in drag move/end and canvas tap, on top
// of its card-bar cancel zone; ground cards still snap to the road,
// and CD-loop auto re-casts reuse the player's original centre.
export function isDropCenterOnScreen(x: number, y: number): boolean {
  return (
    x >= BATTLE_VIEW_X &&
    x <= BATTLE_VIEW_X + BATTLE_VIEW_W &&
    y >= BATTLE_VIEW_Y &&
    y <= BATTLE_VIEW_Y + BATTLE_VIEW_H
  );
}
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
// 陨星坠落 timing (audit fix, 2026-12-13; restaged 2026-12-14;
// full-map rain 2026-12-15 — user: 它是全图范围伤害，不能只有一个
// 陨星坠落，坠落后地面也不能只有一块岩浆；staggered fall
// 2026-12-15 — user: 所有陨星不要同一速度同一高度的坠落，要有
// 落差和时间差，但是时间差不要太大): the card is FULL-SCREEN.
// Five meteors rain on the points below (tower foot to spawn
// edge, pools shoulder to shoulder across the whole road), but
// NO two share a start height, entry run, fall duration or
// gravity curve (METEOR_FALLS, aligned with METEOR_IMPACT_XS):
// the centre rock starts highest and falls fastest, the fourth
// starts lowest and drifts down slowest, and they land one by
// one 0.06 s apart in scrambled spatial order (0.82–1.06 s, a
// tight 0.24 s spread — staggered, never a slow wave). Each
// landing fires only its own beat via meteorQueue: the monsters
// nearest that impact point take the full-screen hit (every
// monster exactly once — the last rock sweeps any remainder),
// that point's lava (burn) pool forms, and its explosion sound
// and shake land — nothing about a point's eruption exists
// before its own rock lands. The landing visual per meteor is
// unchanged, just started on its own landing frame; draw.ts /
// geminiFx.ts read these same tables so picture and settlement
// can never drift apart.
export const METEOR_IMPACT_XS = [252, 428, 604, 780, 932];
export const METEOR_FALLS = [
  { delay: 0.02, landT: 0.88, topY: -44, back: 306, ease: 2.2, size: 1.02 },
  { delay: 0.0, landT: 1.0, topY: 52, back: 218, ease: 2.45, size: 0.94 },
  { delay: 0.04, landT: 0.82, topY: -72, back: 336, ease: 1.9, size: 1.08 },
  { delay: 0.07, landT: 1.06, topY: 64, back: 202, ease: 2.55, size: 0.9 },
  { delay: 0.01, landT: 0.94, topY: -14, back: 268, ease: 2.05, size: 0.98 },
] as const;
export const METEOR_FIRST_LAND_T = Math.min(...METEOR_FALLS.map((f) => f.landT));
export const METEOR_LAST_LAND_T = Math.max(...METEOR_FALLS.map((f) => f.landT));
// Whole effect: the last rock's landing visual still gets its
// full 1.96 s (the pre-stagger 2.9 s was 0.94 + 1.96).
export const METEOR_DUR = METEOR_LAST_LAND_T + 1.96;
// 终焉之箭 timing (audit fix, 2026-12-13): a giant array charges
// for DOOM_CHARGE_T (user 2026-12-15: 箭类统一法阵蓄势射出）, then
// the single giant arrow truly travels the road in DOOM_TRAVEL_T
// (no fullscreen dimming — removed 2026-12-18 at the user's word).
// Reworked 2026-12-17 (user: 还是没有飞行的
// 动作，是因为箭的建模太大导致和怪物之间的距离太短了吗 — yes: the
// sequence frame was staged 760 wide, x FX_SCALE = 1118 world units
// = 76% of the view width and 86% of its height, so at launch the
// arrow body already covered the whole road and its 980-unit tip
// travel read as swelling in place, never as a projectile flying).
// The arrow subject is now staged at 350 (geminiFx.ts, ~515 world
// units, still far bulkier than the slim pierce arrows) and the
// flight is lengthened so the tip crosses more than twice the
// arrow's own length in view. The tip's exact start/end x live
// here and geminiFx.ts draws from the same constants, so a monster
// is struck on the frame the visible tip reaches it — the old
// delay math measured orb->W while the tip flew orb+86 -> W+260,
// landing every burst 145-227 units behind the tip.
export const DOOM_CHARGE_T = 0.34;
export const DOOM_TRAVEL_T = 0.9;
export const DOOM_DUR = 1.42;
/** Tip x at release, relative to the elf's staff orb (effect x). */
export const DOOM_TIP_START_OFF = 86;
/** Tip x where the flight ends (past the right view edge). */
export const DOOM_TIP_END_X = W + 260;
export function doomDelayForX(x: number, fromX: number): number {
  const tipStart = fromX + DOOM_TIP_START_OFF;
  const frac = Math.min(
    1,
    Math.max(0, (x - tipStart) / Math.max(1, DOOM_TIP_END_X - tipStart)),
  );
  return DOOM_CHARGE_T + DOOM_TRAVEL_T * frac;
}

// ---------- full-roster timing audit #2 (2026-12-13, user report:
// "卡牌的特效还没碰到怪物呢怪物怎么就掉血了") ----------
// EVERY card's damage / control now lands at or after the frame its
// visual reaches the monster. The four cards fixed in audit #1
// (陨星 / 圣光审判 / 终焉之箭 / 放逐之门) already defer through
// meteorQueue / judgmentQueue / doomQueue / banishChainT. The
// constants below are read straight off draw.ts's staged timelines
// (effect duration × the beat fraction at which the visual arrives),
// and the deferred work runs through hitQueue / blastQueue /
// timeStopQueue / worldRootQueue / Zone.armT in stepBattle.
// 爆裂火球 (skill 5, reworked 2026-12-14 — user: 法阵起手）: effect
// 2.2 s. A fire array forms rotating ABOVE the elf's head
// (0–0.38 s), the ball condenses in its centre (0.25–0.52 s),
// launches out of the array at 0.52 s and rides its parabola to the
// landing point, touching down at 1.12 s — damage, burn and the
// explosion sound all wait for that landing frame.
export const FIREBALL_DUR = 2.2;
export const FIREBALL_LAUNCH_T = 0.52;
export const FIREBALL_FLY_T = 1.12;
// 奥术箭雨 (skill 7, reworked 2026-12-14 — user: 删贴图层，只留逐支
// 箭）: ONE coherent volley, no backdrop artwork. Arrows leave the
// elf's staff orb one by one on a fixed cadence, each rides its own
// parabola into the zone, and the zone's damage is dealt per arrow
// ON ITS LANDING FRAME (dps × cadence per arrow, so the total over
// the volley matches the old per-second rate) — never while the
// arrows are still in the air. draw.ts plays the identical schedule.
export const ARROWRAIN_FIRST_LAUNCH_T = 0.45;
export const ARROWRAIN_INTERVAL_T = 0.14;
export const ARROWRAIN_FLIGHT_T = 0.75;
export const ARROWRAIN_DUR = 4.3;
// 小火球 (normal 1): effect 1.8 s, flight beat k 0.07–0.47 → lands
// at 0.47 × 1.8 ≈ 0.85 s.
export const ARCFIRE_FLY_T = 0.85;
// 冰锥术 (normal 2): effect 1.75 s, fall beat k 0.1–0.55 → each cone
// lands at 0.55 × 1.75 ≈ 0.96 s.
export const ICEFALL_FALL_T = 0.96;
// 圣光锁链 (skill 3): effect 1.55 s; the ground formation forms
// over k 0–0.22, then five chains extend out of the ground
// (staggered) and land at k = 0.40, i.e. 0.62 s — only then do
// root / stun / shred apply, when the chains have actually
// reached and locked the monster.
export const HOLYCHAIN_BIND_T = 0.62;
// 雷电连锁 (skill 6): each lightning effect lasts 0.8 s and its
// leader ignites along the channel over k < 0.28 → a hop's strike
// lands 0.28 × 0.8 ≈ 0.22 s after that hop's bolt is drawn. Hops
// are sequential: hop i is struck at (i + 1) × CHAIN_HOP_T, and
// hop i + 1's bolt is only drawn when hop i lands.
// 闪电箭 (normal 4) chain hops use its 0.72 s lightning effects:
// 0.28 × 0.72 ≈ 0.20 s per hop, after the arrow's own flight.
export const CHAIN_HOP_T = 0.22;
export const CHAIN_HOP2_T = 0.2;
// 闪电箭 (normal 4): the arclight effect lasts 0.9 s and its head
// arrives at k = 0.8 → 0.72 s to the first monster.
export const ARCLIGHT_FLY_T = 0.77;
// 精灵贯穿箭 (skill 8, user 2026-12-15: 分开射出、3 支箭射出的
// 时间差距不要太大、要有射箭动作就是向后拉然后射出）: the three
// arrows are nocked one by one inside the launch array. Each arrow
// condenses forward in the array (PIERCE_NOCK_FWD px ahead of its
// rest point), draws BACK PIERCE_PULL px over PIERCE_DRAW_T —
// settling into a brief full-draw hold — then releases and truly
// travels the road in PIERCE_TRAVEL_T at one fixed size. Arrow i
// starts its draw at i × PIERCE_STAGGER_T and launches
// PIERCE_DRAW_T later, so the shots leave 0.09 s apart: clearly
// separate, but tight. A monster at world x is struck by arrow i
// when that arrow's head reaches x — draw time included, never on
// cast, and each arrow settles its own third of the damage.
export const PIERCE_DRAW_T = 0.3;
export const PIERCE_STAGGER_T = 0.09;
export const PIERCE_TRAVEL_T = 0.48;
export const PIERCE_NOCK_FWD = 30;
export const PIERCE_PULL = 58;
export function pierceLaunchT(arrow: number): number {
  return PIERCE_DRAW_T + arrow * PIERCE_STAGGER_T;
}
export function pierceDelayForX(x: number, fromX: number, arrow = 0): number {
  // the head releases from its fully drawn-back point, behind the
  // rest point, and flies from there to the far edge
  const launchX = fromX + PIERCE_NOCK_FWD - PIERCE_PULL;
  const frac = Math.min(1, Math.max(0, (x - launchX) / Math.max(1, W - launchX)));
  return pierceLaunchT(arrow) + PIERCE_TRAVEL_T * frac;
}
// 时间停滞 (skill 9): the timecircle effect lasts 2.1 s — gather
// k < 0.14, the clock SLAMS home over k 0.12–0.32 and the stop-wave
// is born at k 0.26. The field only freezes when the slam completes:
// 0.32 × 2.1 ≈ 0.67 s.
export const TIMESTOP_FORM_T = 0.67;
// 世界树根须 (skill 10): the roots at each monster's feet grow on
// rootBindT, which saturates at 0.45 s (see the monster pass) —
// the binding (and the shred) starts only once they have grown in.
export const WORLDROOT_GROW_T = 0.45;
// 古龙吐息 (skill 15, redesigned 2026-12-15 — user: 释放后一只
// 古龙在屏幕左上角盘旋，CD 满吐一次龙炎；不管释放几次都只有最
// 开始那条龙，这条龙享受所有古龙吐息 CD 循环；古龙灵动分段游
// 动、翅膀扇动，不能贴图平移）. ONE ancient dragon is summoned by
// the first cast and then lives at the top-left for the whole
// battle, circling on the ellipse below (draw.ts's pose timeline
// drives the C-model cut-part skeletal rig in dragonRig.ts —
// joint rotations + mesh deformation, never a translated picture). Every cast — manual
// or from any of its looping CD instances — queues ONE breath on
// that same dragon; breaths play strictly one at a time (a queue,
// never overlapping flames, never a second dragon). A breath:
// the dragon swoops from its circle to the breath anchor
// (DRAGON_SWOOP_T), charges its throat, ignites at
// DRAGON_IGNITE_T and RAKES the flame across the field — the axis
// sweeps from steep-down at the near road (DRAGON_SWEEP_A0) up to
// the far edge (DRAGON_SWEEP_A1) over DRAGON_SWEEP_T, the flame
// length always ending on the road while the axis is steep
// (dragonFlameLength) and stretching past the right edge as it
// shallows. A monster is struck on the frame the sweeping axis
// (plus the cone's slack) reaches its bearing AND the flame front
// has pushed out to its distance — dragonDelayForMonster inverts
// the exact sweep easing draw.ts plays, so damage never lands
// before the fire visibly arrives.
export const DRAGON_CIRCLE_X = 314;
export const DRAGON_CIRCLE_Y = 120;
export const DRAGON_CIRCLE_RX = 66;
export const DRAGON_CIRCLE_RY = 21;
export const DRAGON_CIRCLE_PERIOD = 7.2;
// Breath anchor: the head centre the dragon swoops to; the nominal
// maw the bearing math is done from (draw.ts places the real maw
// on the head's facing arc around this anchor, a few px either
// side of the nominal point as the head pitches through the sweep).
export const DRAGON_HEAD_X = 284;
export const DRAGON_HEAD_Y = 92;
export const DRAGON_MAW_X = 320;
export const DRAGON_MAW_Y = 122;
export const DRAGON_SWEEP_A0 = 1.34;
export const DRAGON_SWEEP_A1 = 0.1;
// Cone slack: a monster this far (radians) outside the swept axis
// range is still inside the flame cone's edge when the axis is at
// its nearest extreme.
export const DRAGON_CONE_SLACK = 0.2;
export const DRAGON_ENTRANCE_T = 0.85;
export const DRAGON_SWOOP_T = 0.45;
export const DRAGON_IGNITE_T = 0.62;
export const DRAGON_PUSH_T = 0.24;
export const DRAGON_SWEEP_T = 1.15;
// Whole breath effect (swoop + charge + sweep + flame die-out);
// the dragon then blends back into its circle. The next queued
// breath may start DRAGON_BREATH_CYCLE after this one started.
export const DRAGON_DUR = 2.35;
export const DRAGON_BREATH_CYCLE = 2.55;
// Flame reach along an axis angle: while the axis is steep the
// flame ends where it splashes onto the road; as it shallows it
// stretches to the full 840 px, past the right edge.
export function dragonFlameLength(angle: number): number {
  const sin = Math.sin(angle);
  if (sin <= 0.12) return 840;
  return Math.min(700, (ROAD_Y + 34 - DRAGON_MAW_Y) / sin);
}
// Seconds after breath start at which the flame reaches a monster
// at (x, y), or null when it stands outside the swept cone (behind
// the maw, hard against the tower foot). Draw.ts plays the axis as
// A0 + (A1-A0) * smooth01(p) over the sweep; this inverts it.
export function dragonDelayForMonster(x: number, y: number): number | null {
  const bearing = Math.atan2(y - DRAGON_MAW_Y, x - DRAGON_MAW_X);
  if (bearing > DRAGON_SWEEP_A0 + DRAGON_CONE_SLACK) return null;
  if (bearing < DRAGON_SWEEP_A1 - DRAGON_CONE_SLACK) return null;
  const frac = Math.min(1, Math.max(0, (DRAGON_SWEEP_A0 - bearing) / (DRAGON_SWEEP_A0 - DRAGON_SWEEP_A1)));
  // inverse of smooth01(p) = p²(3−2p)
  const p = 0.5 - Math.sin(Math.asin(1 - 2 * frac) / 3);
  const sweepT = DRAGON_IGNITE_T + DRAGON_SWEEP_T * p;
  const dist = Math.hypot(x - DRAGON_MAW_X, y - DRAGON_MAW_Y);
  // the flame front pushes out on the same smooth01 easing, so
  // invert it too: the front reaches this distance exactly then
  const frontFrac = Math.min(1, dist / dragonFlameLength(bearing));
  const frontP = 0.5 - Math.sin(Math.asin(1 - 2 * frontFrac) / 3);
  const frontT = DRAGON_IGNITE_T + DRAGON_PUSH_T * frontP;
  return Math.max(sweepT, frontT);
}
// 疾风波 (normal 6, 1★–3★): effect 1.3 s; the wind wall's front
// starts at castX − 24 and advances 255 × sc px over the effect
// (sc = 1 / 1.45 / 1.9 by star — mirrors draw.ts windwave). The
// 4★ form is three travelling tornadoes instead (see Tornado).
export function windDelayForX(mx: number, castX: number, star: number): number {
  const sc = star >= 3 ? 1.9 : star === 2 ? 1.45 : 1;
  const frac = Math.min(1, Math.max(0, (mx - (castX - 24)) / (255 * sc)));
  return frac * 1.3;
}
// 疾风波 3★ (normal 6): the stormwind front sweeps from x = −210
// across 1440 px over its 1.7 s effect.
export function stormDelayForX(mx: number): number {
  const frac = Math.min(1, Math.max(0, (mx + 210) / 1440));
  return frac * 1.7;
}
// Zone formation times (seconds after the cast before a zone may
// hurt / slow / bind anything): read off drawZone's birth beats —
// vinecage / vine grow out of the ground over zAge 0.16 of their
// lives (the normal vine's vineburst snaps at ≈0.6 s; the moonlight
// cage has no vineburst layer), mist condenses over
// zAge 0.14 of 6 s, the eclipse moon descends over zAge 0.16 of
// 6 s, and the poison pool spreads over zAge 0.14 of 4 s.
// （奥术箭雨 left this table in the 2026-12-14 rework: its damage is
// per-arrow on each landing frame, not a zone tick after a delay.)
export const ZONE_FORM_T: Record<string, number> = {
  vinecage: 0.7,
  vine: 0.6,
  mist: 0.8,
  eclipse: 0.9,
  poison: 0.55,
  // 藤蔓毒刺 thorns punch out of the soil over ~0.45 s; the
  // 小火球 3★+ burning patch ignites on the landing frame itself
  // (it is spawned by the blast, so no formation delay).
  thorn: 0.45,
  firepatch: 0,
};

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
// just right of the tall tower — TOWER_X is her anchor, and melee
// monsters stop just outside it (their stop line re-anchors on
// TOWER_X in spawnMonster, so it moves with the group).
// Moved hard against the left edge 2026-12-17 (user: 高塔和主角
// 位置向左移动紧靠左边）: the 0.68x widened camera (view x
// -254..1217) had left the group floating mid-frame — tower sprite
// at 15-24% of screen width, elf at 27-32%. The group now shifts
// 228 world units left from the old anchor (164): the tower sprite
// runs -266..-125, its left flank just cut by the screen edge as
// originally designed （贴最左、只露部分塔身）, the gate door sits
// at -181..-131 and the elf's feet at -64 (~13% of screen width).
// draw.ts translates the tower/gate/pet-rune artwork by
// TOWER_X - 164 so every code-drawn gate coordinate follows; the
// elf, her staff orb (elfPos) and every projectile origin follow
// TOWER_X directly. The ancient dragon's circle is NOT part of
// the group and stays where it was.
// 世界 Boss throne point: right side of the visible field, clear
// of the draw pile / card bar, in range of every card drop zone.
export const WORLD_BOSS_X = 880;
export const TOWER_X = -64;
// Monster entry (user, 2026-12-20: 怪物得从屏幕最右侧走进来）:
// monsters spawn just OUTSIDE the visible right edge
// (BATTLE_VIEW_X + BATTLE_VIEW_W ≈ 1217) and walk in, instead of
// the old SPAWN_X = 985, which sat at ~84% of the screen width
// after the 0.68x camera widening — monsters popped into view
// mid-road. spawnMonster offsets each type by roughly its own
// half body width so the whole sprite starts off-screen and
// enters nose-first with no slice pop and no long invisible
// walk. SPAWN_X itself is now the rightmost point a monster can
// occupy (the knockback / tornado-throw cap), set past the
// widest spawn offset (the Boss) so a knockback can push a
// monster back out the way it came but never teleport it left.
export const SPAWN_X = BATTLE_VIEW_X + BATTLE_VIEW_W + 110;

// The tower gatehouse door (cartoon.ts drawCartoonTower): the arch
// spans x -196..-118 with its base on the road at y = ROAD_Y + 12.
// The elf's battle spot is TOWER_X (-64), feet y 343 (draw.ts
// ELF_FEET_Y); the pet spot is PET_X/PET_Y below.
// (Shifted with the tower group, 2026-12-17: -228 from 72/118.)
export const TOWER_DOOR_MOUTH = { x: -156, y: 341 };
export const TOWER_DOOR_EXIT = { x: -110, y: 352 };

// ---- Battle-start walk-out entrance (user, 2026-12-22) ----
// The elf does NOT start standing on her battle spot: the door
// opens first and she is only a silhouette in the dark doorway,
// then she walks out with a real stride (alternating legs, body
// bob, skirt/cape/hair/staff swinging with the steps — cartoon.ts
// drawCartoonElf walk pose), settles onto her spot, and the door
// closes behind her. The equipped pet follows her out of the same
// doorway to its rune circle. Total ~1.5 s so the opening is not
// dragged out; the first wave still spawns and walks in from the
// right on its normal clock, and tower-damage timing is untouched.
// The only gameplay gate: no auto-attack before she is in place
// (stepBattle holds attackCool at a hair above zero until then, so
// the first shot leaves right after she plants her staff).
// Training camp runs the identical sequence (createTraining builds
// on createBattle, elapsed starts at 0 there too).
export const ENTRANCE_DOOR_OPEN_END_T = 0.36; // door fully open
export const ENTRANCE_WALK_START_T = 0.22; // first step (door ~3/4 open)
export const ENTRANCE_HERO_IN_PLACE_T = 1.18; // elf reaches TOWER_X
export const ENTRANCE_PET_WALK_START_T = 0.3; // pet follows a beat later
export const ENTRANCE_PET_IN_PLACE_T = 1.26; // pet reaches its circle
export const ENTRANCE_DOOR_CLOSE_START_T = 1.2; // both clear of the arch
export const ENTRANCE_END_T = 1.52; // door shut, sequence over

export interface EntrancePose {
  active: boolean;
  doorOpen: number; // 0 shut .. 1 fully open
  heroX: number;
  heroY: number; // feet y
  heroWalkPhase: number; // stride phase, radians
  heroWalkAmp: number; // 0 standing .. 1 full stride
  heroSettle: number; // 0..1 stop-and-plant pulse after arrival
  heroInPlace: boolean;
  petX: number;
  petY: number; // feet y
  petWalkPhase: number;
  petWalkAmp: number;
  // Darkness of the doorway interior overlay (drawn over whoever is
  // still inside the arch, under the door leaves): deep enough that
  // whoever is still inside reads as a dark silhouette only. The
  // overlay is clipped to the arch, so the boundary is spatial —
  // the part of her that has stepped out is already full colour —
  // which is why this stays constant for the whole sequence instead
  // of fading out on a clock (a 0.5 shade over the old translucent
  // yellow doorway glow read as yellow glass, 2026-12-22).
  doorwayShade: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const seg01 = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const smooth01 = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
// Mild ease-in-out for the walk itself: she pushes off, strides at
// full pace mid-doorway, and decelerates into her spot instead of
// stopping dead at constant speed.
const walkEase = (p: number) => p * p * (3 - 2 * p) * 0.55 + p * 0.45;

export function entrancePose(elapsed: number): EntrancePose {
  const t = Math.max(0, elapsed);
  const doorOpen =
    t < ENTRANCE_DOOR_CLOSE_START_T
      ? smooth01(seg01(t, 0.02, ENTRANCE_DOOR_OPEN_END_T))
      : 1 - smooth01(seg01(t, ENTRANCE_DOOR_CLOSE_START_T, ENTRANCE_END_T));
  // Hero: from inside the arch (feet centre x -160, so cape, hair
  // and staff orb all sit within the -196..-118 doorway) to her
  // battle spot. 2.5 stride cycles over the ~96 px walk; the phase
  // is tied to eased distance so feet and ground stay in sync, and
  // it ends on a whole multiple of PI (feet together) for the stop.
  const heroP = seg01(t, ENTRANCE_WALK_START_T, ENTRANCE_HERO_IN_PLACE_T);
  const heroE = walkEase(heroP);
  const heroAmp =
    smooth01(seg01(heroP, 0, 0.14)) * (1 - smooth01(seg01(heroP, 0.8, 1)));
  const settleP = seg01(t, ENTRANCE_HERO_IN_PLACE_T, ENTRANCE_HERO_IN_PLACE_T + 0.18);
  // Pet: starts deeper in the doorway, behind her left side, and
  // trots/hops out to the rune circle with quicker, smaller steps.
  const petP = seg01(t, ENTRANCE_PET_WALK_START_T, ENTRANCE_PET_IN_PLACE_T);
  const petE = walkEase(petP);
  const petAmp =
    smooth01(seg01(petP, 0, 0.14)) * (1 - smooth01(seg01(petP, 0.8, 1)));
  return {
    active: t < ENTRANCE_END_T,
    doorOpen,
    heroX: -160 + (TOWER_X + 160) * heroE,
    heroY: ROAD_Y + 12 - 4 * heroE, // door base 347 -> battle feet 343
    heroWalkPhase: heroE * Math.PI * 5,
    heroWalkAmp: heroAmp,
    heroSettle: Math.sin(settleP * Math.PI) * (1 - settleP * 0.4),
    heroInPlace: t >= ENTRANCE_HERO_IN_PLACE_T,
    petX: -172 + (-98 + 172) * petE,
    petY: ROAD_Y + 13 + 2 * petE, // doorway base 348 -> PET_Y 350
    petWalkPhase: petE * Math.PI * 6,
    petWalkAmp: petAmp,
    doorwayShade: 0.82,
  };
}

// Pet skill (button placeholder 2026-12-14, real pets 2026-12-18):
// the equipped pet stands on the paw-rune circle beside the elf
// (PET_X/PET_Y, matching cartoon.ts) and its skill casts from the
// bottom-right button — one tap spends one charge, charges
// stockpile up to four, and charging comes from the elf's
// auto-attack landing hits: every PET_SKILL_HITS_PER_CHARGE landed
// 平A hits bank one charge (multi-target weapons land several hits
// per swing and charge faster; hits landed while full bank
// nothing). Skill numbers live in gameData petSkillNumbers and grow
// with the pet's realm （恶魔..魔神）.
export const PET_SKILL_MAX_CHARGES = 4;
export const PET_SKILL_HITS_PER_CHARGE = 100;
export const PET_X = -98;
export const PET_Y = 350;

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
  // 打击感分档 (2026-12-20): visual-only flinch. hitKick is a px
  // offset away from the tower applied at draw time (the monster's
  // real x never moves, so balance / targeting are untouched) and
  // hitSquashT drives the squash-and-jitter beat. Both decay in
  // the monster pass.
  hitKick: number;
  hitSquashT: number;
  // Late-game buffs rolled at spawn (see monsterBuffs in gameData):
  // +% HP already folded into hp/maxHp; these drive the head icons,
  // control resistance and the 平A damage cut.
  buffHpPct: number;
  ctrlResist: number;
  ctrlImmune: boolean;
  aaResist: number;
  // 术法护体 (小怪 only): % of EVERY conventional damage instance
  // immunized late-game; only the weapon core's 术法灭小 instant-kill
  // bypasses it. 0 for 普通 / 精英 / Boss.
  coreWardPct: number;
  // 精英韧性 (精英 only): % of every conventional damage instance cut
  // late-game. Elites never eat instant-kill; this is what makes
  // them a tower-tank + control-chain + legendary-pour problem
  // instead of dying to accumulated loops on the walk in.
  eliteWardPct: number;
  // Boss permanent proportional immunity （免伤一直有）: % of every
  // conventional damage instance immunized from spawn to death,
  // 10% on the first Boss, ramping to 90% at level 200 wave 30.
  bossWardPct: number;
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
  // 元素反应 (card-pool auto-judgment, 2026-12-21): monsters no
  // longer carry an aura. reactionLockUntil is the per-reaction
  // same-type lockout (battle-elapsed stamp) so one multi-hit card
  // cannot spam the SAME reaction, while different reactions may
  // fire simultaneously / back-to-back. reactionRecent holds the
  // elapsed stamps of reactions triggered on this monster inside
  // the diminishing window. reactionBurn* is the 燃烧 reaction's
  // clean-settlement burn (see applyElementHit). gemShred is the
  // 破抗 gem's standing control-resistance shred, stamped at spawn.
  reactionLockUntil: Partial<Record<ReactionKey, number>>;
  reactionRecent: number[];
  reactionBurnDps: number;
  reactionBurnT: number;
  reactionBurnAcc: number;
  gemShred: number;
  // 麒麟祥瑞镇压 vulnerability: multiplies ALL damage taken (unlike
  // the card-only vulnPct above) while petVulnT lasts. Bosses only.
  petVulnPct: number;
  petVulnT: number;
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
  // Whether the cast that banished this monster was a CD-loop
  // auto re-cast (打击感降一档： no banner, softer impact).
  banishAuto?: boolean;
  // World-tree roots （世界树根须）: seconds this monster has been
  // wrapped by roots bursting out at its own feet (saturates at
  // 0.45, decays when the hold ends) — draw.ts grows and tightens
  // the root cluster at the monster's position from this clock.
  rootBindT: number;
  // Moonlight vines （月光藤蔓）: seconds this monster has stood inside
  // a vine-cage zone (saturates at 0.7, the zone's arm/grow time,
  // decays after leaving) — geminiFx grows THIS monster's own cage,
  // scaled to its body, from this clock.
  vineBindT: number;
  // 疾风波 4★ tornado lift: while liftT > 0 the monster is caught
  // in the funnel — carried from liftFromX to liftToX (thrown back
  // toward the spawn side) on a high arc off its lane height
  // liftBaseY, unable to move or attack until it lands.
  liftT: number;
  liftDur: number;
  liftFromX: number;
  liftToX: number;
  liftBaseY: number;
  // Training-camp dummy: never moves or attacks, refills instead of dying.
  dummy: boolean;
  // 世界 Boss （星渊魔君）: fixed at its throne point for the whole
  // fight. Movement, knockback, tornado lift and banish haul all
  // skip it; it attacks the tower from range where it sits.
  stationary: boolean;
  // %-of-max-HP damage base override （世界 Boss only): its local
  // HP is multiplied up so a 90s run can never kill/truncate, but
  // %-of-max-HP cards settle against the un-multiplied level-200
  // Boss HP, so raising the local bar does not inflate damage.
  pctHpBase?: number;
  // The wave this monster belongs to (1-based). Waves overlap now —
  // the next wave spawns on its countdown whether or not this one is
  // cleared — so every monster carries its wave for the held-waves
  // accounting (earliest uncleared wave decides the record).
  wave: number;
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
  // Reaction element carried by this zone's damage ticks
  // （月光藤蔓木 / 迷雾领域水 / 月蚀领域水）: each tick is judged
  // against the 连锁池 like a card hit, under the same 1.2 s
  // same-reaction lock and 4 s diminishing ladder, so a standing
  // zone can trigger reactions but never frame-spam them.
  element?: ReactionElement;
  // Per-second % of max HP added as damage （奥术箭雨 A 多段百分比）.
  pct?: number;
  // Normal-card star that made this zone (visual density/scale:
  // 藤蔓毒刺 thorn count, 毒雾 4★ full-screen wash).
  star?: number;
  // 藤蔓毒刺 3★+: speed factor while standing on the thorns, and
  // the per-stack poison dps the thorns inflict (stacks like 毒雾）.
  slowFactor?: number;
  poisonDps?: number;
  // 毒雾： seconds between poison stacks while standing in the
  // cloud (2★ stacks faster); burstStacks is applied once, the
  // frame the zone arms （毒雾 4★: everyone starts at max stacks).
  stackInterval?: number;
  burstStacks?: number;
  // Formation delay (timing audit #2): seconds after creation
  // during which the zone is still VISIBLY forming (vines growing,
  // fog condensing, the eclipse moon descending, the poison pool
  // spreading, the arrow rain's first volley still in flight) and
  // must not damage, stack, slow, bind or expose anything yet.
  armT?: number;
  // Same-card loop stacking factor for skill zones （月光藤蔓 shred /
  // 迷雾 slow / 月蚀 vulnerability scale with it; dps already does).
  factor?: number;
  // 打击感分档： the impact beat fired the frame this zone finishes
  // forming (armT crossing to 0) — never at cast time.
  feel?: FeelKind;
  feelColor?: string;
}

// A single monster's deferred card hit (timing audit #2): queued at
// cast time with the delay at which the card's visual reaches that
// monster, applied by the queue pass in stepBattle on the arrival
// frame — never at cast time. Covers 精灵贯穿箭 (per-x arrow
// arrival), 雷电连锁 / 闪电箭 (per-hop leader arrival, with the
// next hop's bolt drawn only when this hit lands), 古龙吐息 (flame
// front arrival, burn included), 圣光锁链 (control + shred when
// the chains close), and 疾风波 (wind front arrival, knockback
// and vulnerability included).
export interface PendingHit {
  t: number;
  uid: number;
  dmg: number;
  color: string;
  pctMaxHp?: number;
  eliteMul?: number;
  shieldMul?: number;
  burnDps?: number;
  burnTime?: number;
  ctrlKind?: "freeze" | "root" | "stun";
  ctrlDur?: number;
  ctrlKind2?: "freeze" | "root" | "stun";
  ctrlDur2?: number;
  shred?: number;
  shredDur?: number;
  knockback?: number;
  vulnPct?: number;
  vulnDur?: number;
  // One-shot effect spawned at the monster's LIVE position on the
  // arrival frame (e.g. the pierce arrows' moonburst).
  burstKind?: string;
  burstMag?: number;
  // Chain-lightning linkage: when this hit lands, the bolt to the
  // entry with hop + 1 of the same chain is drawn (from this
  // monster's live position), so a chain's visuals stay sequential.
  chainId?: number;
  hop?: number;
  boltDur?: number;
  // 普通卡闪电箭的星级：连锁通道据此走 normalFx 的代码电弧
  // （技能雷电连锁不带此字段，视觉不变）。
  boltMag?: number;
  // 元素反应 element this card hit carries on arrival (pool judgment).
  element?: ReactionElement;
  // 打击感分档： impact beat fired at this hit's arrival frame, at
  // the monster's live position (first hop / bind frame only —
  // later hops get flinch + spark, not another full impact).
  feel?: FeelKind;
  feelColor?: string;
}

// A deferred AREA blast (timing audit #2): queued at cast time,
// resolved against the monsters standing in the area on the frame
// the projectile LANDS — 爆裂火球 / 小火球 (flight beat end) and
// 冰锥术 (each cone's fall beat end; cones of one cast share a
// `group` so a monster overlapped by two cones is still hit once,
// exactly as the old cast-time hitSet deduped it).
export interface PendingBlast {
  t: number;
  x: number;
  y: number;
  r: number;
  dmg: number;
  color: string;
  shieldMul?: number;
  pctMaxHp?: number;
  freezeDur?: number;
  burnDps?: number;
  burnTime?: number;
  // Sound pushed when the blast lands (not at cast time).
  sound?: string;
  // Screen shake applied on the landing frame (not at cast time —
  // the array forming / ball flying must not shake the field).
  shake?: number;
  group?: number;
  // Zone left on the ground by the landing itself （小火球 3★+
  // 落地燃烧： a burning patch where the ball burst).
  spawnZone?: { kind: string; r: number; dur: number; dps: number; star?: number };
  // 元素反应 element this card blast carries on landing (pool judgment).
  element?: ReactionElement;
  // 打击感分档： impact beat fired on the landing frame.
  feel?: FeelKind;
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

// The ONE ancient dragon （古龙吐息， redesigned 2026-12-15): the
// first cast summons it and it then circles the top-left corner
// for the rest of the battle. There is never a second one — every
// later cast and every looping CD instance of the card queues its
// breath on THIS dragon (breathQueue holds each pending breath's
// rank damage multiplier), and breaths play strictly one at a
// time: breathStart is the battle-elapsed time the current breath
// began (-999 while idle), nextBreathAt the earliest the next
// queued breath may start. `born` drives the one-off fly-in.
export interface AncientDragon {
  born: number;
  // manual = queued by a hand cast (vs a CD loop); breaths always
  // play the dragonBreath impact tier, never the full banner.
  breathQueue: Array<{ mul: number; manual: boolean }>;
  breathStart: number;
  nextBreathAt: number;
  breaths: number;
}

function gearOffsets(count: number, spread: number): number[] {
  if (count <= 1) return [0];
  // spread widened with the enlarged gear disc (2026-12-17) so
  // neighbouring gears read as separate discs, not one merged mass
  if (count === 2) return [-spread * 1.25, spread * 1.25];
  return [-spread * 1.95, 0, spread * 1.95];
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
  // 圣光锁链 only: the monster the ground chains are extending
  // toward. tickVisuals keeps x2/y2 on its live body so the chain
  // heads land on the monster itself (it keeps moving until the
  // bind frame), while x/y stay at the ground seal's cast point.
  targetUid?: number;
  // Seconds before this effect starts playing (staggered volleys:
  // 小火球 4★ three balls, 冰锥术 4★ cone rain, 闪电箭 4★ storm
  // bolts). While delay > 0 the effect is not drawn and its own
  // clock does not run.
  delay?: number;
}

// 疾风波 4★ tornado: a funnel that travels rightward across the
// whole road. Three spawn in sequence （三阵依次向右吹）; each
// monster it reaches takes the gust damage once per tornado, is
// knocked back, and with a probability is caught and thrown back
// (Monster lift fields). Live state like the demon gears, so the
// funnel the player sees is the funnel that hits.
export interface Tornado {
  x: number;
  // Seconds until this funnel touches down and starts travelling.
  delay: number;
  dmg: number;
  hitUids: Set<number>;
  spin: number;
  // 打击感： the 4★ impact beat fires once per funnel, on its
  // first monster contact.
  feelDone?: boolean;
}

export interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  t: number;
  // 打击感： crit / execute numbers render bigger with an outline.
  scale?: number;
  // 元素反应可视化： triggered reactions get their own plated
  // rendering in draw.ts, drawn after the ambient
  // dimming layers and protected from the float cap below, so a
  // screen full of damage numbers can never squeeze them out.
  kind?: "reaction";
  dur?: number;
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
  // all waves; `queue` is the unspawned remainder (each entry tagged
  // with its wave, since waves overlap). Every wave runs on a
  // countdown (`waveTimer` seconds to the next wave): when it ends
  // the next wave starts spawning whether or not the previous wave
  // is cleared (user rule, 2026-12-18). Clearing the field early
  // only shortens the countdown to a short breather.
  // `waveRemaining[i]` counts wave i+1's monsters not yet dead
  // (unspawned + alive, Boss summons included); `wavesCleared` is
  // the held count — earliest uncleared wave - 1 — refreshed every
  // tick and used for the record and the partial-reward share.
  waves: string[][];
  wave: number;
  totalWaves: number;
  wavesCleared: number;
  waveTimer: number;
  waveRemaining: number[];
  // Field-cap pause: too many monsters alive — spawning and the
  // wave countdown hold until the field thins (the level time
  // limit keeps running).
  spawnPaused: boolean;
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
  // 疾风波 4★ travelling tornadoes (three per cast, sequential).
  tornadoes: Tornado[];
  demons: Demon[];
  // 古龙吐息's resident dragon: null until the card's first cast
  // summons it, then the same single dragon for the whole battle.
  dragon: AncientDragon | null;
  projectiles: Projectile[];
  effects: Effect[];
  floats: FloatText[];
  queue: Array<{ type: string; wave: number }>;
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
  judgmentQueue: Array<{ t: number; mul: number; auto?: boolean }>;
  // 陨星坠落： pending impacts, one entry per meteor. The cast
  // only calls the rocks down; each entry's damage beat, lava
  // zone, explosion sound and shake land on that rock's own
  // landing frame (METEOR_FALLS landT) — never at cast time
  // (audit fix, 2026-12-13). Entries from one cast share the
  // `struck` set so the full-screen hit lands on every monster
  // exactly once across the five staggered landings.
  meteorQueue: Array<{ t: number; x: number; mul: number; pct?: number; rangeMul: number; struck: Set<number>; auto?: boolean }>;
  // 终焉之箭： pending per-monster strikes. The cast only looses the
  // arrow; each monster is damaged (and its doomburst spawned) at
  // the moment the arrow's head reaches its x — nearer monsters are
  // struck first, far ones later, none before the arrow arrives
  // (audit fix, 2026-12-13).
  doomQueue: Array<{
    t: number;
    uid: number;
    dmg: number;
    pct?: number;
    eliteMul?: number;
    rk: number;
    auto?: boolean;
    // Shared per cast: the legendary impact beat fires on the
    // first monster the arrow actually strikes.
    feel?: { done: boolean };
  }>;
  // Timing audit #2 deferred work (see PendingHit / PendingBlast /
  // ZONE_FORM_T above): per-monster card hits and area blasts that
  // land when their visuals arrive, plus the two full-screen
  // control activations that must wait for their visuals to form
  // （时间停滞's clock slam, 世界树根须's root growth).
  hitQueue: PendingHit[];
  blastQueue: PendingBlast[];
  // Deferred launch beats: a sound (and optional small shake) that
  // belongs to a visual moment after the cast — e.g. each pierce
  // arrow's release frame, staggered per arrow — never to the cast
  // frame itself.
  soundQueue: Array<{
    t: number;
    snd: string;
    shake?: number;
    // 打击感： a full impact beat riding this deferred moment
    // （古龙吐息点火帧）.
    feel?: FeelKind;
    feelX?: number;
    feelY?: number;
    feelColor?: string;
  }>;
  timeStopQueue: Array<{ t: number; dur: number; shred: number; auto?: boolean }>;
  worldRootQueue: Array<{ t: number; dur: number; shred: number; auto?: boolean }>;
  // Element economy: whole elements available to spend on casts,
  // and the particle progress (0-9) toward the next one, per element.
  elements: Record<ElementKey, number>;
  particles: Record<ElementKey, number>;
  deck: number[];
  skillRanks: number[];
  normalRanks: number[];
  // 抽奖加成 aggregated multipliers for this battle (gameData
  // lotteryStats); every bonus is always on, training included.
  lottery: LotteryStats;
  // 武器核心宝石 aggregated multipliers for this battle (gameData
  // gemStats from the 15 socketed gems); always on, training too.
  gems: GemStats;
  // 衣服 aggregated multipliers for this battle (gameData
  // clothingStats from the six worn pieces); always on, training too.
  clothing: ClothingStats;
  // Seconds since the elf last began an attack (auto-attack or card cast);
  // draw.ts plays her staff wind-up / thrust pose from this clock.
  elfAttackT: number;
  // Tower door override: while non-null it pins the big door's
  // open amount (0..1) instead of the walk-out entrance timeline
  // (entrancePose above). Nothing sets it in normal play; it stays
  // as a staging/testing hook.
  doorOverride: number | null;
  // Pet skill charges (0..PET_SKILL_MAX_CHARGES) and the landed
  // auto-attack hits banked toward the next charge.
  petCharges: number;
  petChargeHits: number;
  // Formation pets in slot order (scales 100%/70%/40%). Only the
  // first is drawn beside the elf (user, 2026-12-18: 战斗只显示
  // 第一只宠物）; slots 2/3 give power + skill effect and trigger
  // together with slot 1 on one pet-button tap. `pet` mirrors
  // formation[0] for drawing. petCastT counts down from the cast
  // for the first pet's cast pose / burst in draw.ts.
  formation: FormationPet[];
  pet: PetInstance | null;
  petCastT: number;
  // 小蝙蝠血蝠噬咬 shield pool: absorbs tower damage before HP.
  towerShield: number;
  // 凤凰涅槃之羽： armed revive fraction of tower max HP (0 = not
  // armed). Consumed when tower HP would hit 0.
  phoenixRevivePct: number;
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
  // 世界树根须 formation clock (timing audit #2): counts down from
  // WORLDROOT_GROW_T at cast time while the roots VISIBLY grow in
  // (rootBindT advances under it); the binding itself only starts
  // when worldRootQueue fires worldRoot at the end of the warmup.
  worldRootWarmup: number;
  // screen-shake magnitude (world px), set by heavy card impacts and
  // decayed in stepBattle; drawScene offsets the whole frame by it.
  // The shake lives INSIDE the canvas only — the DOM HUD / card bar
  // and the drag coordinate mapping never move with it.
  shake: number;
  // ---- 打击感分档 (2026-12-20) ----
  // Hitstop: real seconds the whole simulation freezes on an
  // impact frame (consumed in stepBattle before dt is scaled).
  // Everything freezes together — monsters, CD loops, wave timer,
  // effects — so no timer gains or loses against another; the
  // battle simply holds its breath for 16-90 ms.
  hitstopT: number;
  lastHitstopAt: number;
  // Slow motion: real seconds left, and the uniform dt scale while
  // active. Uniform = every clock (CD / waves / time limit /
  // monsters / effects) slows by the same factor, so relative
  // timing and balance are unchanged; only the player's reaction
  // window widens for a beat on a legendary impact.
  slowmoT: number;
  slowmoScale: number;
  // Legendary manual-cast banner （卡面特写 + 名牌 + 光柱）, drawn by
  // draw.ts. Auto CD re-casts never raise it. It is a plate, not a
  // fullscreen dim/flash — 终焉之箭 keeps its no-dim rule.
  legendBanner: { id: number; name: string; color: string; t: number; dur: number } | null;
  // Per-category impact-sound / ring throttles (battle-elapsed
  // stamps) so multi-target hits never stack into 音爆 or a ring
  // per monster.
  feelSoundAt: Record<string, number>;
  feelRingAt: Record<string, number>;
  aaSparkAt: number;
  coinsEarned: number;
  // 元素反应本局计数： total triggers, per-reaction breakdown for
  // the settlement screen, and the most recent reaction for the
  // battle HUD chip （元素反应 ×N · 最近：蒸发）.
  reactionCount: number;
  reactionCounts: Record<ReactionKey, number>;
  lastReactionName: string | null;
  lastReactionColor: string | null;
  // 连锁池 (card-pool auto-judgment, 2026-12-21): the distinct
  // elements of cards released recently (manual casts, normal
  // cards and CD-loop auto re-casts alike), each with its expiry
  // stamp. A new elemental card hit is judged against this pool
  // and every pairing reaction fires at once (applyElementHit).
  reactionPool: Array<{ element: ReactionElement; expiresAt: number }>;
  kills: number;
  // Bosses killed this battle — settlement pays 宠物币 per Boss.
  bossKills: number;
  // Actual damage dealt to Boss-tier monsters this battle (shield
  // absorbed + HP removed, overkill excluded). 世界挑战 reports
  // this to the server, where it is deducted from the one shared
  // world-boss HP bar and accumulated for the damage leaderboard.
  bossDamageDealt: number;
  // 小怪 killed by the weapon core's 术法灭小 instant-kill this
  // battle (balance telemetry; not shown in the HUD).
  smallExecuteKills: number;
  phase: BattlePhase;
  paused: boolean;
  speed: number;
  message: string;
  messageT: number;
  fx: string[];
  seenTypes: Set<string>;
  elapsed: number;
  // Whole-battle time cap in seconds (null = untimed; see
  // levelTimeLimit). `timedOut` marks a loss by the clock so the
  // result screen can say so.
  timeLimit: number | null;
  timedOut: boolean;
  // 世界挑战 run (waves contain the stationary 星渊魔君）: timeout
  // is the normal end of the 90-second run, tower fall ends it
  // early — either way bossDamageDealt is reported and counted.
  worldBoss: boolean;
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
  // Same-card stacking strength of this instance: 1 for the first
  // loop of the card, LOOP_STACK_FACTOR^n for later ones. Every
  // automatic re-cast of this instance fires at this strength.
  factor: number;
  // 恶魔齿轮 only: the persistent demon head this instance owns. The
  // head hangs at the cast spot for the whole battle (that hanging
  // IS the visible CD); each automatic re-cast spits gears from this
  // same head instead of materialising a new one.
  demonUid?: number;
}

export interface FormationPet {
  pet: PetInstance;
  scale: number; // 1 / 0.7 / 0.4 by formation slot
}

let uidCounter = 1;
const nextUid = () => uidCounter++;

// 特殊装备 star roll: 1★ 70% / 2★ 25% / 3★ 5%, never 4★.
export function rollSpecialGearStar(rng: () => number = Math.random): number {
  const total = SPECIAL_GEAR_STAR_WEIGHTS.reduce((a, b) => a + b, 0);
  let roll = rng() * total;
  for (let i = 0; i < SPECIAL_GEAR_STAR_WEIGHTS.length; i++) {
    roll -= SPECIAL_GEAR_STAR_WEIGHTS[i]!;
    if (roll < 0) return i + 1;
  }
  return SPECIAL_GEAR_STAR_WEIGHTS.length;
}

export interface ElementPaymentPlan {
  ok: boolean;
  deductions: Record<ElementKey, number>;
  missing: Array<{ key: ElementKey; short: number }>;
  missingTotal: number;
  windUsed: number;
  windShort: number;
}

// Wind substitute payment (2026-12-24): printed elements are paid
// first; every missing printed element (other than wind itself)
// can be covered by WIND_SUBSTITUTE_RATE wind elements. The cast
// check and the actual deduction both use this one plan, so a
// failed cast deducts nothing and a successful cast deducts
// exactly what was checked. CD-loop re-casts and training never
// call this (they are free).
export function elementPaymentPlan(
  cost: Partial<Record<ElementKey, number>>,
  elements: Record<ElementKey, number>,
): ElementPaymentPlan {
  const deductions: Record<ElementKey, number> = {
    metal: 0,
    wood: 0,
    water: 0,
    fire: 0,
    earth: 0,
    wind: 0,
  };
  const missing: Array<{ key: ElementKey; short: number }> = [];
  let missingTotal = 0;
  for (const key of ELEMENT_ORDER) {
    const need = Math.max(0, Math.floor(cost[key] ?? 0));
    if (need === 0) continue;
    const have = Math.max(0, Math.floor(elements[key] ?? 0));
    deductions[key] = Math.min(have, need);
    if (have < need) {
      missing.push({ key, short: need - have });
      if (key !== "wind") missingTotal += need - have;
    }
  }
  const windNeed = missingTotal * WIND_SUBSTITUTE_RATE;
  const windAvailable = Math.max(
    0,
    Math.floor(elements.wind ?? 0) - deductions.wind,
  );
  const windShortage = missing.find((m) => m.key === "wind")?.short ?? 0;
  const windShort = Math.max(0, windNeed - windAvailable);
  const ok = windShortage === 0 && windShort === 0;
  if (ok) deductions.wind += windNeed;
  return {
    ok,
    deductions,
    missing,
    missingTotal,
    windUsed: ok ? windNeed : 0,
    windShort,
  };
}

export function createBattle(
  levelId: number,
  waves: string[][],
  deck: number[],
  weaponId: number,
  towerMax: number,
  mods: BattleMods = { hpMul: 1, dmgMul: 1, coinMul: 1, spawnInterval: 1.15 },
  ranks?: { skill: number[]; normal: number[] },
  lotteryLevels?: number[],
  formation?: FormationPet[],
  gems?: GemStats,
  clothing?: ClothingStats,
  options?: { specialGear?: boolean; rng?: () => number; timeLimitSec?: number },
): BattleState {
  const lottery = lotteryStats(lotteryLevels);
  const clothes = clothing ?? clothingStats(undefined, undefined);
  const rng = options?.rng ?? Math.random;
  const randomNormalId = () =>
    NORMAL_CARDS[Math.floor(rng() * NORMAL_CARDS.length)]!.id;
  const hand: HandCard[] = [
    { uid: nextUid(), id: randomNormalId(), star: 1 },
    { uid: nextUid(), id: randomNormalId(), star: 1 },
    { uid: nextUid(), id: randomNormalId(), star: 1 },
  ];
  // 特殊装备 · 开局抽卡匣： 6 EXTRA normal cards on top of the
  // usual opening 3 (9 total before merges). Random element,
  // 1-3 stars only; each grants the usual 5 element particles
  // below and the whole hand merges immediately. The opening hand
  // may exceed the draw hand cap — those cards stay, and timer
  // draws are discarded until the hand drops below the cap.
  if (options?.specialGear) {
    for (let i = 0; i < SPECIAL_GEAR_OPENING_CARDS; i++) {
      hand.push({
        uid: nextUid(),
        id: randomNormalId(),
        star: rollSpecialGearStar(rng),
      });
    }
  }
  // The opening hand already counts as "gained" cards: each grants its
  // element's particles (applied to the fresh state just below).
  const elements: Record<ElementKey, number> = { metal: 0, wood: 0, water: 0, fire: 0, earth: 0, wind: 0 };
  const particles: Record<ElementKey, number> = { metal: 0, wood: 0, water: 0, fire: 0, earth: 0, wind: 0 };
  for (const h of hand) {
    const el = NORMAL_ELEMENT[h.id];
    if (el) particles[el] += PARTICLES_PER_CARD_GAIN * (1 + lottery.elementGain + clothes.elementGain);
  }
  // 开局颗粒 (lottery): every element starts with bonus particles.
  if (lottery.openingParticles > 0) {
    for (const key of Object.keys(particles) as ElementKey[]) particles[key] += lottery.openingParticles;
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
    // Card damage grows gently with level so late-game / nightmare
    // stays playable (2026-12-20 balance: log coefficient 0.5 ->
    // 0.42, x4.21 at level 200). The 平A scale keeps its old early
    // curve and adds a late term (+6.5t^2, x9.18 at 200) so the
    // auto-attack stays real sustained damage late instead of
    // falling ~600x behind a max card; see the balance note above
    // TOWER_BASE_HP in gameData.
    powerScale: 1 + Math.log2(levelId) * 0.42,
    aaScale:
      1 + Math.log2(levelId) * 0.22 + 6.5 * Math.pow(Math.min(1, Math.max(0, (levelId - 1) / 199)), 2),
    waves,
    wave: 1,
    totalWaves: waves.length,
    wavesCleared: 0,
    waveTimer: waves.length > 1 ? waveIntervalSeconds(levelId) : 0,
    waveRemaining: waves.map((w) => w.length),
    spawnPaused: false,
    training: false,
    worldBoss: waves.some((w) => w.includes("worldboss")),
    weapon: weaponById(weaponId),
    towerHp: towerMax,
    towerMax,
    towerFlash: 0,
    monsters: [],
    zones: [],
    gears: [],
    tornadoes: [],
    demons: [],
    dragon: null,
    projectiles: [],
    effects: [],
    floats: [],
    queue: (waves[0] ?? []).map((type) => ({ type, wave: 1 })),
    spawnTimer: 1.2,
    cooldowns: {},
    loops: [],
    judgmentQueue: [],
    meteorQueue: [],
    doomQueue: [],
    hitQueue: [],
    blastQueue: [],
    soundQueue: [],
    timeStopQueue: [],
    worldRootQueue: [],
    elements,
    particles,
    elfAttackT: 99,
    doorOverride: null,
    petCharges: 0,
    petChargeHits: 0,
    formation: formation ?? [],
    pet: formation?.[0]?.pet ?? null,
    petCastT: 0,
    towerShield: 0,
    phoenixRevivePct: 0,
    deck: [...deck],
    skillRanks: ranks?.skill ?? Array.from({ length: 16 }, () => 1),
    normalRanks: ranks?.normal ?? Array.from({ length: 24 }, () => 1),
    lottery,
    gems: gems ?? gemStats(undefined, undefined),
    clothing: clothes,
    castingSkill: null,
    castingNormalUid: null,
    hand,
    normalTimer: NORMAL_CARD_INTERVAL / (1 + lottery.drawSpeed),
    nextNormalId: randomNormalId(),
    attackCool: 0.3,
    timeStop: 0,
    timeStopMax: 0,
    worldRoot: 0,
    worldRootWarmup: 0,
    shake: 0,
    hitstopT: 0,
    lastHitstopAt: -99,
    slowmoT: 0,
    slowmoScale: 1,
    legendBanner: null,
    feelSoundAt: {},
    feelRingAt: {},
    aaSparkAt: -99,
    coinsEarned: 0,
    reactionCount: 0,
    reactionCounts: { vaporize: 0, overload: 0, freeze: 0, burning: 0, swirl: 0 },
    lastReactionName: null,
    lastReactionColor: null,
    reactionPool: [],
    kills: 0,
    bossKills: 0,
    bossDamageDealt: 0,
    smallExecuteKills: 0,
    phase: "fighting",
    paused: false,
    speed: 1,
    message: "主角会自动平 A 最近的怪，把卡牌拖到战场上松手释放",
    messageT: 4,
    fx: [],
    seenTypes: new Set(),
    elapsed: 0,
    timeLimit: options?.timeLimitSec ?? levelTimeLimit(levelId),
    timedOut: false,
  };
  // 三张立刻合成 (2026-12-21, restored): if the opening cards
  // happen to be the same card+star, they fuse at once (chains too).
  mergeHand(state);
  if (options?.specialGear) {
    state.message = `特殊装备开局抽卡：额外抽到 ${SPECIAL_GEAR_OPENING_CARDS} 张普通卡（1-3 星），已给元素颗粒并自动合成；手牌超过上限时新抽到的牌会直接丢弃`;
    state.messageT = 5;
  }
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
  lotteryLevels?: number[],
  formation?: FormationPet[],
  gems?: GemStats,
  clothing?: ClothingStats,
): BattleState {
  // Training tower stays invincible (dummies never attack), at
  // the x10000 magnitude so its HUD reads on the same scale.
  const s = createBattle(1, [], deck, weaponId, 9999999 * COMBAT_SCALE, { hpMul: 1, dmgMul: 1, coinMul: 1, spawnInterval: 1 }, ranks, lotteryLevels, formation, gems, clothing);
  s.training = true;
  s.totalWaves = 0;
  // Training camp: pet charges start full so the formation skills
  // can be tapped freely (auto-attack hits refill them).
  s.petCharges = PET_SKILL_MAX_CHARGES;
  s.petChargeHits = 0;
  s.message = "训练营：连着放不同元素的卡进连锁池（右上看池子），再放能配对的卡，系统自动同时触发多个反应";
  s.messageT = 8;
  // Every normal card at every star up front (user 2026-12-17:
  // 训练营把普通卡所有星级都给我，6张×1-4星可直接选放验）: 24
  // cards grouped by name, 1★→4★ inside each group. Casting one
  // in training deals a fresh copy of the same card+star back
  // (castNormalAt), and the draw timer never deals here, so the
  // full set is always selectable.
  s.hand = NORMAL_CARDS.flatMap((c) =>
    [1, 2, 3, 4].map((star) => ({ uid: nextUid(), id: c.id, star })),
  );
  sortHand(s);
  resetTrainingDummies(s);
  return s;
}

export function resetTrainingDummies(s: BattleState) {
  s.monsters = s.monsters.filter((m) => !m.dummy);
  // Dummy row spread across the road (the widened 0.68x camera
  // shows x -254..1217, so the full original spread fits with
  // margin on both sides).
  const xs = [470, 610, 745, 845, 690];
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
    m.reactionLockUntil = {};
    m.reactionRecent = [];
    m.reactionBurnDps = 0;
    m.reactionBurnT = 0;
    m.reactionBurnAcc = 0;
    m.petVulnPct = 0;
    m.petVulnT = 0;
    m.hitKick = 0;
    m.hitSquashT = 0;
    m.hitFlash = 0;
    m.banishedT = 0;
    m.banishPullT = 0;
    m.banishChainT = 0;
    m.rootBindT = 0;
    m.vineBindT = 0;
    m.liftT = 0;
    m.y = m.fly ? ROAD_Y - 100 : ROAD_Y - 28;
  }
}

export function resetTrainingCooldowns(s: BattleState) {
  s.cooldowns = {};
  s.petCharges = PET_SKILL_MAX_CHARGES;
  s.petChargeHits = 0;
  s.loops = [];
  // The loops own the hanging demon heads, so resetting the CDs
  // dismisses the heads too.
  s.demons = [];
  // Same for the resident ancient dragon: no loops, no dragon —
  // the next cast summons it fresh.
  s.dragon = null;
}

export function clearTrainingEffects(s: BattleState) {
  s.effects = [];
  s.zones = [];
  s.gears = [];
  s.tornadoes = [];
  // A clean rehearsal field also drops the chain pool / reaction
  // floats, so the next combo starts from a visibly blank dummy.
  s.reactionPool = [];
  s.floats = [];
  for (const m of s.monsters) {
    m.reactionLockUntil = {};
    m.reactionRecent = [];
    m.reactionBurnDps = 0;
    m.reactionBurnT = 0;
    m.reactionBurnAcc = 0;
  }
  for (const m of s.monsters) {
    if (m.liftT > 0) {
      m.liftT = 0;
      m.y = m.liftBaseY || m.y;
    }
  }
  // a cleared judgment sword never lands, so its blast is off too;
  // the same holds for a cleared meteor and a cleared doom arrow —
  // their deferred impacts must never fire after the field is wiped
  s.judgmentQueue = [];
  s.meteorQueue = [];
  s.doomQueue = [];
  s.hitQueue = [];
  s.blastQueue = [];
  s.soundQueue = [];
  s.timeStopQueue = [];
  s.worldRootQueue = [];
  // Hanging demon heads clear with the field; a surviving CD loop
  // simply materialises its head again at the same spot on re-cast.
  s.demons = [];
  // The ancient dragon itself stays circling (it is a resident,
  // not an effect), but a breath in flight and any queued breaths
  // clear with the field — their deferred hits are already wiped
  // above, so the flame must not play on without them.
  if (s.dragon) {
    s.dragon.breathQueue = [];
    s.dragon.breathStart = -999;
    s.dragon.nextBreathAt = s.elapsed;
  }
  s.projectiles = s.projectiles.filter((p) => p.hostile);
  s.floats = [];
  s.legendBanner = null;
  s.hitstopT = 0;
  s.slowmoT = 0;
  s.slowmoScale = 1;
  s.shake = 0;
  s.timeStop = 0;
  s.worldRoot = 0;
  s.worldRootWarmup = 0;
}

function say(s: BattleState, text: string) {
  s.message = text;
  s.messageT = 3;
}

function addFloat(
  s: BattleState,
  x: number,
  y: number,
  text: string,
  color: string,
  scale?: number,
  opts?: { kind?: FloatText["kind"]; dur?: number },
) {
  const dur = opts?.dur ?? (scale && scale > 1 ? 1.05 : 0.9);
  s.floats.push({ x, y, text, color, t: dur, dur, scale, kind: opts?.kind });
  // Cap the float list without ever evicting a triggered-reaction
  // plate first: ordinary damage numbers go, and only a field of
  // pure reaction plates drops the oldest reaction.
  while (s.floats.length > 40) {
    const idx = s.floats.findIndex((f) => !f.kind);
    s.floats.splice(idx >= 0 ? idx : 0, 1);
  }
}

// Pet skill cast: one tap, one charge, EVERY formation pet's skill
// fires together — slot 1 at 100%, slot 2 at 70%, slot 3 at 40%
// (user, 2026-12-18: 二三只只给战力和技能效果，随第一只触发而
// 触发）. A pet whose skill would do nothing right now （独角兽塔血
// 已满 / 麒麟场上没 Boss / 凤凰涅槃已预置 / 小蝙蝠·史莱姆·古龙
// 场上没怪） is skipped; the charge is spent only if at least one
// skill actually fires, and a full no-op tap says why.
function petSkillBlockReason(s: BattleState, pet: PetInstance): string | null {
  const species = petSpeciesById(pet.speciesId);
  const alive = s.monsters.filter((m) => !m.dead && m.banishedT <= 0);
  if ((pet.speciesId === 1 || pet.speciesId === 2 || pet.speciesId === 5) && alive.length === 0) {
    return `场上没有怪物，${species.name}的「${species.skillName}」先留着`;
  }
  if (pet.speciesId === 3 && s.towerHp >= s.towerMax) {
    return "高塔血量已满，独角兽的「圣光治愈」先留着";
  }
  if (pet.speciesId === 6 && s.phoenixRevivePct > 0) {
    return `涅槃已经预置（复活至 ${s.phoenixRevivePct}% 塔血），不用重复释放`;
  }
  if (pet.speciesId === 7 && !alive.some((m) => m.tier === "Boss")) {
    return "场上没有 Boss，麒麟的「祥瑞镇压」等 Boss 出来再放";
  }
  return null;
}

// The share of a conventional damage instance that actually lands
// after the tier rules (2026-12-20 three-layer endgame): Bosses
// immunize their bossWardPct share of every hit, late 小怪 immunize
// their 术法护体 share, late 精英 cut their 精英韧性 share, 普通 take
// it all. Training dummies are exempt so the camp shows true
// numbers. The ONLY bypass is the weapon core's 术法灭小
// instant-kill in damageMonster, and it only ever applies to 小怪.
function conventionalDamageFactor(m: Monster): number {
  if (m.dummy) return 1;
  if (m.tier === "Boss") return 1 - m.bossWardPct / 100;
  if (m.tier === "小怪") return 1 - m.coreWardPct / 100;
  if (m.tier === "精英") return 1 - m.eliteWardPct / 100;
  return 1;
}

function castOnePetSkill(s: BattleState, entry: FormationPet): string {
  const { pet, scale } = entry;
  const species = petSpeciesById(pet.speciesId);
  const realmName = PET_REALMS[Math.max(0, Math.min(PET_REALMS.length - 1, pet.realm))] ?? "恶魔";
  const n = petSkillNumbers(pet.speciesId, pet.realm, scale);
  const alive = s.monsters.filter((m) => !m.dead && m.banishedT <= 0);
  let detail = "";
  switch (pet.speciesId) {
    case 1: {
      const targets = [...alive].sort((a, b) => b.maxHp - a.maxHp).slice(0, n.targets);
      let drained = 0;
      for (const m of targets) {
        // The drain is conventional damage: Boss immunity and the
        // 小怪 术法护体 cut what actually comes out (and therefore
        // what the tower shield gains) exactly like any other hit,
        // and the monster's shield absorbs first — the bite never
        // bypasses 护盾 straight into HP. Only HP actually drained
        // feeds the tower shield.
        const bite = (((m.pctHpBase ?? m.maxHp) * n.drainPct) / 100) * conventionalDamageFactor(m);
        if (bite <= 0) continue;
        const absorbed = Math.min(m.shield, bite);
        m.shield -= absorbed;
        const hpDrained = Math.min(m.hp, bite - absorbed);
        m.hp -= hpDrained;
        drained += hpDrained;
        m.hitFlash = 0.12;
        if (absorbed > 0) addFloat(s, m.x, m.y - m.r - 32, `盾-${Math.round(absorbed)}`, "#93c5fd");
        addFloat(s, m.x, m.y - m.r - 18, `吸血 -${formatCombatNumber(hpDrained)}`, "#e599f7");
        addEffect(s, "burst", m.x, m.y, 0, 0, 0.4, "#9775fa");
        damageMonster(s, m, 0, "#e599f7");
      }
      const cap = (s.towerMax * n.shieldCapPct) / 100;
      const before = s.towerShield;
      s.towerShield = Math.min(Math.max(cap, s.towerShield), s.towerShield + drained);
      detail = `吸取 ${formatCombatNumber(drained)} 血量，高塔护盾 +${formatCombatNumber(s.towerShield - before)}（当前护盾 ${formatCombatNumber(s.towerShield)}）`;
      s.fx.push("heal");
      break;
    }
    case 2: {
      for (const m of alive) {
        m.slowFactor = Math.min(m.slowFactor, 1 - n.slowPct / 100);
        m.slowTime = Math.max(m.slowTime, n.slowDur);
        addFloat(s, m.x, m.y - m.r - 14, `减速 ${n.slowPct}%`, "#69db7c");
      }
      detail = `全场 ${alive.length} 只怪物减速 ${n.slowPct}%，持续 ${n.slowDur} 秒`;
      s.fx.push("hit");
      break;
    }
    case 3: {
      const heal = Math.min(s.towerMax - s.towerHp, (s.towerMax * n.healPct) / 100);
      s.towerHp += heal;
      addFloat(s, TOWER_X + 30, 188, `圣光治愈 +${formatCombatNumber(heal)}`, "#8ce99a");
      addEffect(s, "burst", TOWER_X + 10, 280, 0, 0, 0.7, "#f783ac");
      detail = `高塔回复 ${formatCombatNumber(heal)} 点生命（${formatCombatNumber(s.towerHp)}/${formatCombatNumber(s.towerMax)}）`;
      s.fx.push("heal");
      break;
    }
    case 4: {
      for (const el of ELEMENT_ORDER) gainParticles(s, el, n.particles);
      detail = `六种元素各 +${n.particles} 颗粒`;
      s.fx.push("cardDraw");
      break;
    }
    case 5: {
      for (const m of [...alive]) {
        m.burnDps = Math.max(m.burnDps, n.burnDps);
        m.burnTime = Math.max(m.burnTime, 3);
        addEffect(s, "burst", m.x, m.y, 0, 0, 0.45, "#ff922b");
        damageMonster(s, m, n.dmg, "#ffa94d");
      }
      s.shake = Math.max(s.shake, 5);
      detail = `龙息扫过全场 ${alive.length} 只怪物，${n.dmg} 点伤害并点燃 ${n.burnDps}/秒`;
      s.fx.push("explosion");
      break;
    }
    case 6: {
      s.phoenixRevivePct = Math.max(s.phoenixRevivePct, n.revivePct);
      addFloat(s, TOWER_X + 30, 188, `涅槃预置 · 复活 ${s.phoenixRevivePct}%`, "#ffd43b");
      detail = `高塔血量归零时浴火复活至 ${s.phoenixRevivePct}% 生命`;
      s.fx.push("heal");
      break;
    }
    case 7: {
      const bosses = alive.filter((m) => m.tier === "Boss");
      for (const m of bosses) {
        m.petVulnPct = Math.max(m.petVulnPct, n.vulnPct / 100);
        m.petVulnT = Math.max(m.petVulnT, n.vulnDur);
        addFloat(s, m.x, m.y - m.r - 22, `易伤 +${n.vulnPct}%`, "#ffd43b");
        addEffect(s, "burst", m.x, m.y, 0, 0, 0.6, "#ffd43b");
      }
      detail = `Boss 受到的全部伤害提高 ${n.vulnPct}%，持续 ${n.vulnDur} 秒`;
      s.fx.push("explosion");
      break;
    }
    default:
      detail = petSkillDesc(species, pet.realm, scale);
  }
  const scaleTag = scale >= 1 ? "" : `（${Math.round(scale * 100)}%）`;
  return `${species.icon} ${realmName}·${species.name}「${species.skillName}」${scaleTag}：${detail}`;
}

export function castPetSkill(s: BattleState): boolean {
  if (s.paused || s.phase !== "fighting") return false;
  if (s.formation.length === 0) {
    say(s, "阵法里还没有宠物：回首页点「宠物」，用宠物币在宠物商店买宠物并上阵到阵法");
    return false;
  }
  const first = s.formation[0]!;
  const firstSpecies = petSpeciesById(first.pet.speciesId);
  if (s.petCharges <= 0) {
    say(s, `宠物技能充能中：主角平A命中攒充能（${Math.floor(s.petChargeHits)}/${PET_SKILL_HITS_PER_CHARGE}）`);
    return false;
  }
  // Pre-check: spend the charge only if at least one skill fires.
  const reasons = s.formation.map((entry) => petSkillBlockReason(s, entry.pet));
  if (reasons.every((r) => r !== null)) {
    say(s, reasons[0] ?? "宠物技能现在放不出来");
    return false;
  }
  s.petCharges -= 1;
  s.petCastT = 0.7;
  addEffect(s, "burst", PET_X, PET_Y - 26, 0, 0, 0.55, firstSpecies.color);
  addFloat(s, PET_X + 6, PET_Y - 74, `${firstSpecies.icon} ${firstSpecies.skillName}`, firstSpecies.color);
  const lines: string[] = [];
  for (const entry of s.formation) {
    // Re-check per pet: an earlier skill may have changed the field
    // （龙息清场 / 涅槃已预置 / 塔血回满）.
    if (petSkillBlockReason(s, entry.pet)) continue;
    lines.push(castOnePetSkill(s, entry));
  }
  say(s, `${lines.join("；")} · 剩余充能 ${s.petCharges}/${PET_SKILL_MAX_CHARGES}`);
  return true;
}

function addEffect(s: BattleState, kind: string, x: number, y: number, x2 = 0, y2 = 0, dur = 0.4, color = "#fff", mag?: number, targetUid?: number, delay?: number) {
  s.effects.push({ kind, x, y, x2, y2, t: dur, dur, color, mag, targetUid, delay });
  // No shake here (打击感分档， 2026-12-20): effects are created at
  // cast time, but shake / hitstop / impact sound belong to the
  // LANDING or CONTACT frame. Every card's impact beat goes
  // through impact() below, fired by the queue passes in
  // stepBattle when the visual actually arrives. The old
  // cast-time SHAKE map (holychain / timecircle / hellgate shook
  // the frame the card was released, before anything landed) is
  // gone for exactly that reason.
}

// ---------- 打击感分档 (impact-feel tiers, 2026-12-20) ----------
// Four tiers, feedback only — no damage, control time, CD,
// element, difficulty or save value changes anywhere in here:
//   平A            flash + flinch + spark + tick sound, micro
//                  hitstop; crit clearly stronger. Multi-target
//                  hits share one throttled sound / hitstop, and
//                  平A never shakes the screen (crit: a nudge).
//   普通卡 1-4★    landing/contact impact: small shake, short
//                  hitstop, ground shockwave ring, tier sound —
//                  strictly increasing with star, 4★ still below
//                  高级卡.
//   高级卡         cast charge ring at the staff orb (manual
//                  only), landing/bind impact: mid shake,
//                  shockwave, hitstop, tier sound. Control cards
//                  get the same confirmation beat as damage cards.
//   传说卡         manual cast: card-face banner + charge +
//                  legendary cast sound; impact: big shake,
//                  fullscreen-width shockwave, long hitstop and a
//                  brief uniform slow-motion. CD-loop auto
//                  re-casts drop one tier (legendaryReplay: no
//                  banner, smaller shake/hitstop, shorter and
//                  shallower slow-mo) so stacked loops never
//                  spam the full演出. 古龙吐息 breaths use the
//                  dragonBreath tier every time — legendary-grade
//                  contact feedback, never a banner per breath.
// 终焉之箭 keeps its hard rule: no fullscreen dim, white flash or
// vignette is added for it anywhere — its weight comes from the
// charge, the banner plate, first-contact slow-mo, shockwave and
// sound. 迷雾领域's existing dimming is untouched.
export type FeelKind =
  | "aa"
  | "aaCrit"
  | "normal1"
  | "normal2"
  | "normal3"
  | "normal4"
  | "advancedSoft"
  | "advanced"
  | "legendaryReplay"
  | "legendary"
  | "dragonBreath";

export interface FeelSpec {
  shake: number; // world px, canvas-internal only
  hitstop: number; // real seconds frozen (at 1x speed)
  ring: number; // shockwave radius px (0 = none)
  ringDur: number;
  sound: string; // fx name routed in Battle.tsx playFx
  slowmoT?: number; // real seconds (at 1x)
  slowmoScale?: number;
}

export const FEEL_SPECS: Record<FeelKind, FeelSpec> = {
  aa: { shake: 0, hitstop: 0.016, ring: 0, ringDur: 0, sound: "aaHit" },
  aaCrit: { shake: 1.4, hitstop: 0.034, ring: 52, ringDur: 0.3, sound: "aaCrit" },
  normal1: { shake: 2, hitstop: 0.016, ring: 74, ringDur: 0.34, sound: "normalImpact1" },
  normal2: { shake: 2.9, hitstop: 0.023, ring: 92, ringDur: 0.36, sound: "normalImpact2" },
  normal3: { shake: 3.9, hitstop: 0.031, ring: 114, ringDur: 0.4, sound: "normalImpact3" },
  normal4: { shake: 5.1, hitstop: 0.042, ring: 156, ringDur: 0.46, sound: "normalImpact4" },
  advancedSoft: { shake: 4.6, hitstop: 0.036, ring: 176, ringDur: 0.46, sound: "advancedImpact" },
  advanced: { shake: 7, hitstop: 0.055, ring: 216, ringDur: 0.52, sound: "advancedImpact" },
  legendaryReplay: {
    shake: 8.6, hitstop: 0.05, ring: 320, ringDur: 0.58, sound: "legendaryImpact",
    slowmoT: 0.16, slowmoScale: 0.55,
  },
  legendary: {
    shake: 12, hitstop: 0.09, ring: 480, ringDur: 0.7, sound: "legendaryImpact",
    slowmoT: 0.42, slowmoScale: 0.32,
  },
  dragonBreath: { shake: 8, hitstop: 0.045, ring: 270, ringDur: 0.55, sound: "dragonBreath" },
};

export function normalFeelKind(star: number): FeelKind {
  return star >= 4 ? "normal4" : star === 3 ? "normal3" : star === 2 ? "normal2" : "normal1";
}

export function legendaryFeelKind(auto: boolean | undefined): FeelKind {
  return auto ? "legendaryReplay" : "legendary";
}

// Theme colour per skill card for the banner plate / charge ring /
// shockwave tint (matches the card faces' own palettes).
export const SKILL_FEEL_COLOR: Record<number, string> = {
  1: "#a7f3d0", 2: "#7dd3fc", 3: "#fbbf24", 4: "#c4b5fd",
  5: "#fb923c", 6: "#a78bfa", 7: "#c4b5fd", 8: "#93c5fd",
  9: "#7dd3fc", 10: "#86efac", 11: "#c084fc", 12: "#f87171",
  13: "#fb923c", 14: "#fde68a", 15: "#fbbf24", 16: "#bfdbfe",
};

const FEEL_SOUND_GAP: Record<string, number> = {
  aaHit: 0.07, aaCrit: 0.09,
  normalImpact1: 0.06, normalImpact2: 0.06, normalImpact3: 0.06, normalImpact4: 0.07,
  advancedImpact: 0.09, legendaryImpact: 0.16, dragonBreath: 0.2,
};

// One impact beat at (x, y): shake + hitstop + shockwave ring +
// tier sound (+ slow-mo for legendary tiers), all throttled so a
// multi-target frame produces ONE beat, not one per monster. A
// strictly bigger beat may always override the hitstop throttle.
export function impact(s: BattleState, kind: FeelKind, x: number, y: number, color: string) {
  const spec = FEEL_SPECS[kind];
  if (spec.shake > 0) s.shake = Math.max(s.shake, spec.shake);
  if (spec.hitstop > 0) {
    const want = spec.hitstop / Math.max(0.5, s.speed);
    if (s.elapsed - s.lastHitstopAt > 0.1 || want > s.hitstopT + 0.015) {
      s.hitstopT = Math.max(s.hitstopT, want);
      s.lastHitstopAt = s.elapsed;
    }
  }
  if (spec.ring > 0 && s.elapsed - (s.feelRingAt[kind] ?? -99) > 0.055) {
    s.feelRingAt[kind] = s.elapsed;
    // x2 carries the shockwave radius; cartoon.ts draws the ring.
    addEffect(s, "impactring", x, y, spec.ring, 0, spec.ringDur, color);
  }
  const gap = FEEL_SOUND_GAP[spec.sound] ?? 0.08;
  if (s.elapsed - (s.feelSoundAt[spec.sound] ?? -99) > gap) {
    s.feelSoundAt[spec.sound] = s.elapsed;
    s.fx.push(spec.sound);
  }
  if (spec.slowmoT && spec.slowmoScale) {
    const want = spec.slowmoT / Math.max(0.5, s.speed);
    const active = s.slowmoT > 0;
    s.slowmoT = Math.max(s.slowmoT, want);
    s.slowmoScale = active ? Math.min(s.slowmoScale, spec.slowmoScale) : spec.slowmoScale;
  }
}

// Visual flinch: flash + draw-time knock offset + squash. The
// monster's real position never changes. Bigger tiers flinch
// less; dummies flinch in place so training shows the same beat.
export function flinch(m: Monster, amp: number) {
  const tierScale = m.tier === "Boss" ? 0.16 : m.tier === "精英" ? 0.42 : m.tier === "普通" ? 0.78 : 1;
  // Stationary world boss: flash/squash only, zero positional kick
  // — it visibly never leaves its throne point.
  if (!m.stationary) m.hitKick = Math.min(14, Math.max(m.hitKick, amp * tierScale));
  m.hitSquashT = 0.16;
  m.hitFlash = Math.max(m.hitFlash, 0.13);
}

// Element particles: every 10 particles of an element convert into 1
// whole element (overflow kept). Conversions announce themselves with
// a floating note at the top of the field.
function gainParticles(s: BattleState, el: ElementKey, points: number) {
  // 元素获取 (lottery red + 斗篷）: every particle source pays out more.
  s.particles[el] += points * (1 + s.lottery.elementGain + s.clothing.elementGain);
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

// `wave` is the wave this monster belongs to. Queue spawns pass
// their queued wave (already counted in waveRemaining at battle
// start); Boss summons pass nothing, inherit the current wave and
// are counted into it here, so the win check waits for them too.
function spawnMonster(s: BattleState, typeKey: string, atX?: number, dummy = false, wave?: number) {
  const t = MONSTER_TYPES[typeKey];
  if (!t) return;
  const monsterWave = wave ?? s.wave;
  if (!dummy && wave === undefined && monsterWave >= 1 && monsterWave <= s.totalWaves) {
    s.waveRemaining[monsterWave - 1] = (s.waveRemaining[monsterWave - 1] ?? 0) + 1;
  }
  // Logarithmic level growth keeps 200 levels playable; difficulty multiplies on top.
  const lv = s.levelId;
  const hpScale = (1 + Math.log2(lv) * 0.55) * s.mods.hpMul;
  // Late-game buffs (smooth level+wave curve): +% HP folded in here,
  // control resistance / immunity and the 平A cut ride along as fields.
  const buffs = dummy
    ? { hpPct: 0, ctrlResist: 0, ctrlImmune: false, aaResist: 0, coreWardPct: 0, eliteWardPct: 0, bossWardPct: 0, damageMul: 1, speedMul: 1 }
    : monsterBuffs(lv, monsterWave, t.tier);
  const buffMul = 1 + buffs.hpPct / 100;
  // Training dummies carry late-Boss-scale HP so full-build cards
  // can be watched without instantly refilling the dummy. All
  // monster HP / shield / damage carry COMBAT_SCALE (x10000
  // magnitude pass, 2026-12-25): base tables stay pre-scale.
  const hp = dummy ? 3200000 * COMBAT_SCALE : Math.round(t.hp * hpScale * buffMul * COMBAT_SCALE);
  const jitter = t.stationary ? 0 : Math.random() * (t.kind === "近战" ? 26 : 60);
  const m: Monster = {
    uid: nextUid(),
    type: typeKey,
    name: t.name,
    tier: t.tier,
    kind: t.kind,
    // Default entry: just past the visible right edge, offset by
    // ~half the drawn body width (draw.ts dispW ≈ r * 2.55) plus
    // a small margin, so every type walks in from the screen's
    // rightmost edge. Explicit atX (training dummies, Boss
    // summons beside the Boss) is unchanged.
    // Stationary world boss spawns ON its throne point at the
    // right side of the field and never moves from it.
    x: t.stationary ? WORLD_BOSS_X : atX ?? BATTLE_VIEW_X + BATTLE_VIEW_W + t.r * 1.4 + 12,
    y: t.fly ? ROAD_Y - 100 : ROAD_Y - 28,
    hp,
    maxHp: hp,
    shield: Math.round((t.shield ?? 0) * hpScale * buffMul * COMBAT_SCALE),
    maxShield: Math.round((t.shield ?? 0) * hpScale * buffMul * COMBAT_SCALE),
    buffHpPct: buffs.hpPct,
    ctrlResist: buffs.ctrlResist,
    ctrlImmune: buffs.ctrlImmune,
    aaResist: buffs.aaResist,
    coreWardPct: buffs.coreWardPct,
    eliteWardPct: buffs.eliteWardPct,
    // 世界 Boss carries its OWN ward (50%), not the level-200
    // boss ramp's 90% — formal levels are untouched.
    bossWardPct: t.stationary ? WORLD_BOSS_WARD_PCT : buffs.bossWardPct,
    resistShred: 0,
    resistShredT: 0,
    poisonStacks: 0,
    poisonT: 0,
    poisonDps: 0,
    poisonAcc: 0,
    vulnPct: 0,
    reactionLockUntil: {},
    reactionRecent: [],
    reactionBurnDps: 0,
    reactionBurnT: 0,
    reactionBurnAcc: 0,
    gemShred: s.gems.shred,
    petVulnPct: 0,
    petVulnT: 0,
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
    vineBindT: 0,
    liftT: 0,
    liftDur: 0,
    liftFromX: 0,
    liftToX: 0,
    liftBaseY: 0,
    dummy,
    stationary: !!t.stationary,
    pctHpBase: t.stationary ? hp / WORLD_BOSS_HP_MUL : undefined,
    wave: monsterWave,
    ctrlAcc: 0,
    speed: t.stationary ? 0 : t.speed * buffs.speedMul,
    // Monster damage: log growth x difficulty (mods.dmgMul folds
    // in the strength curve split, x1 early -> x√5 late), plus a
    // late boost (x1.9 at
    // level 200) — the level-200 Boss lands ~36,440 raw (~20,400
    // through a full build's 44% armor, ~8 hits on a 159,740-HP
    // tower). Elites get a further late multiplier
    // (buffs.damageMul, x1.20 at 200/30) and the Boss its ramped
    // extra tier (x1.00 early -> x1.25 late): neither eats
    // instant-kill, so while
    // the control chain and legendary loops pour them down the
    // tower must visibly pay for every second they spend in range.
    dmg: Math.round(
      t.dmg *
        (1 + Math.log2(lv) * 0.18) *
        s.mods.dmgMul *
        buffs.damageMul *
        (1 + 0.9 * Math.pow(Math.min(1, Math.max(0, (lv - 1) / 199)), 2)) *
        COMBAT_SCALE,
    ),
    range: t.range,
    // Monster "range" values were tuned as absolute stop positions
    // against the old tower anchor (x=200); re-anchor them on the
    // current TOWER_X so the whole stop line moves with the tower.
    stopX: t.stationary ? WORLD_BOSS_X : TOWER_X + (t.range - 200) + jitter,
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
    hitKick: 0,
    hitSquashT: 0,
    walkPhase: Math.random() * 6,
    attackT: 0,
    attackDur: 0.35,
    dead: false,
  };
  s.monsters.push(m);
  s.seenTypes.add(typeKey);
  // Boss warning: the one Boss of the level announces itself the
  // moment it steps onto the field (final wave only).
  if (!dummy && t.stationary) {
    say(s, "👑 星渊魔君降临！它坐在星骸王座上远程轰击高塔，不会移动——守住高塔，90 秒内打出最高伤害");
    s.fx.push("explosion");
    s.shake = Math.max(s.shake, 6);
  } else if (!dummy && t.tier === "Boss") {
    say(s, "⚠️ 骨龙 Boss 出现！集火它，别让它召唤小怪");
    s.fx.push("explosion");
    s.shake = Math.max(s.shake, 6);
  }
}

// A monster leaves the field for good (killed, or a melee monster
// that spent itself on the tower): its wave's remaining count drops.
// Called exactly once per monster, at the dead-flag transition.
function noteMonsterGone(s: BattleState, m: Monster) {
  if (m.dummy) return;
  const i = m.wave - 1;
  if (i >= 0 && i < s.waveRemaining.length) {
    s.waveRemaining[i] = Math.max(0, (s.waveRemaining[i] ?? 0) - 1);
  }
}

// Waves held so far: every wave before the earliest not-yet-cleared
// wave. With overlapping waves a straggler from wave 12 holds the
// record at 11 even if waves 13+ are already dead — the record is
// based on the earliest wave that was not fully killed (user rule).
export function heldWaves(s: BattleState): number {
  for (let i = 0; i < s.totalWaves; i++) {
    if ((s.waveRemaining[i] ?? 0) > 0) return i;
  }
  return s.totalWaves;
}

function towerDamage(s: BattleState, rawDmg: number) {
  if (s.phase !== "fighting") return;
  // 高塔减伤 (lottery + gem): the tower shrugs off a share of
  // every hit (combined, capped so the tower always takes some).
  const armor = Math.min(0.75, s.lottery.towerArmor + s.gems.towerArmor);
  let dmg = Math.max(1, Math.round(rawDmg * (1 - armor)));
  // 小蝙蝠护盾 absorbs before HP; the float reports what got through
  // (or the shield bite when nothing did).
  if (s.towerShield > 0 && dmg > 0) {
    const absorbed = Math.min(s.towerShield, dmg);
    s.towerShield -= absorbed;
    dmg -= absorbed;
    addFloat(s, TOWER_X + 30, 188, `护盾-${formatCombatNumber(absorbed)}`, "#93c5fd");
    if (dmg <= 0) {
      s.fx.push("towerHit");
      return;
    }
  }
  s.towerHp -= dmg;
  s.towerFlash = 0.3;
  s.fx.push("towerHit");
  addFloat(s, TOWER_X + 30, 205, `-${dmg}`, "#f87171");
  if (s.towerHp <= 0) {
    // 凤凰涅槃之羽： an armed revive catches the tower at the
    // brink instead of losing, once per cast.
    if (s.phoenixRevivePct > 0) {
      s.towerHp = Math.max(1, Math.round((s.towerMax * s.phoenixRevivePct) / 100));
      s.phoenixRevivePct = 0;
      s.shake = Math.max(s.shake, 6);
      s.fx.push("explosion");
      addEffect(s, "burst", PET_X, PET_Y - 30, 0, 0, 0.8, "#ff922b");
      addFloat(s, TOWER_X + 30, 170, `涅槃复活！塔血 ${Math.ceil(s.towerHp)}`, "#ffd43b");
      say(s, "🔥 凤凰涅槃！高塔浴火复活，继续守住！");
      return;
    }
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
  // Damage-over-time tick （燃烧/中毒/区域）: 持续伤害 bonus applies,
  // never crits. Control-drain ticks pass ctrl instead.
  dot?: boolean;
  // Hard-control drain tick: 受控伤害 bonus applies, never crits.
  ctrl?: boolean;
  // 元素反应 element carried by this card hit: judged against the
  // chain pool on landing; every pairing reaction fires at once.
  element?: ReactionElement;
  // This damage IS a reaction's damage: rawDmg is already the final
  // clean-settlement amount (a multiple of the triggering hit's
  // actual dealt damage) — no bonuses, crit, ward or lifesteal are
  // applied a second time, and it never triggers further reactions.
  reaction?: boolean;
}

// ---------- 元素反应 (card-pool auto-judgment, 2026-12-21) ----------
// User rule: 让它自己判定玩家释放的卡牌能够构成元素反应了就直接
// 自动触发. The system judges the CARDS, not monster auras:
//   - every successful elemental card release (normal card, skill
//     card, and every CD-loop auto re-cast) puts its element into
//     the 连锁池 for REACTION_POOL_T seconds (连锁延长 gem stretches
//     it); re-releasing the same element refreshes it. Elementless
//     cards （圣光/箭雨/贯穿/时间/审判/终焉/毒雾） never enter.
//   - when an elemental card HIT lands, the hit element is judged
//     against every distinct element in the pool and EVERY pairing
//     reaction fires at once on the monster hit — e.g. pool
//     水+雷+木 and a fire card lands: 蒸发+超载+燃烧 simultaneously.
//     Wind in the pool pairs with any hit element as 扩散； a wind
//     hit swirls every non-wind element in the pool. Wind alone in
//     an empty pool still triggers nothing （风不能单元素触发）.
//   - pool elements are NOT consumed: the pool is a rolling window
//     of what the player has been releasing, so continuous casting
//     keeps reactions flowing. Two guards stop multi-hit / CD-loop
//     spam from melting a target: the SAME reaction cannot re-fire
//     on the same monster inside REACTION_SAME_LOCK_T (different
//     reactions are never blocked by each other), and reactions on
//     one monster diminish inside a rolling window
//     (100% / 70% / 50% / 35% / 25%).
//   - settlement is CLEAN: a reaction deals a multiple of the
//     triggering hit's ACTUAL dealt damage (shield + HP removed,
//     already after crit / vulnerability / the tier ward). It does
//     not re-apply card bonuses, powerScale or the ward a second
//     time (damageMonster's reaction path is flat), so the Boss's
//     permanent proportional immunity is honoured exactly once and
//     late 小怪 — whose dealt damage is already ~2% through 术法护体
//     — stay the weapon core's job, never the reactions'.
// Auto-attacks and pet skills are not cards: they neither enter
// the pool nor trigger reactions.
export const REACTION_POOL_T = 10;
export const REACTION_SAME_LOCK_T = 1.2;
export const REACTION_DIMINISH_WINDOW_T = 4;
const REACTION_DIMINISH = [1, 0.7, 0.5, 0.35, 0.25];
// Multiples of the triggering hit's actual dealt damage.
const REACTION_MULT: Record<ReactionKey, number> = {
  vaporize: 2.5, // 蒸发： single-target burst
  overload: 1.8, // 超载： AoE around the target + knockback
  burning: 2.0, // 燃烧： total over 4 s
  freeze: 1.0, // 冻结： plus the hard freeze
  swirl: 1.2, // 扩散： AoE to neighbours, refreshes the spread element
};

// Put a released card's element into the chain pool (or refresh it).
export function noteCardReleased(s: BattleState, element: ReactionElement | null | undefined) {
  if (!element) return;
  const expiresAt = s.elapsed + REACTION_POOL_T * (1 + s.gems.auraDur);
  const existing = s.reactionPool.find((e) => e.element === element);
  if (existing) existing.expiresAt = expiresAt;
  else s.reactionPool.push({ element, expiresAt });
}

// Distinct pool elements still inside their window (prunes expired).
function livePoolElements(s: BattleState): ReactionElement[] {
  s.reactionPool = s.reactionPool.filter((e) => e.expiresAt > s.elapsed);
  return s.reactionPool.map((e) => e.element);
}

function reactionPair(a: ReactionElement, b: ReactionElement): ReactionKey | null {
  if (a === "wind" || b === "wind") return a === b ? null : "swirl";
  const key = [a, b].sort().join("+");
  if (key === "fire+water") return "vaporize";
  if (key === "fire+thunder") return "overload";
  if (key === "ice+water") return "freeze";
  if (key === "fire+wood") return "burning";
  return null;
}

// One triggered reaction = one unmissable plate over the monster,
// one distinct sound, and one tick on the battle counter / HUD chip.
// Simultaneous reactions stack upward (stackIndex) so three plates
// never print on top of each other. The damage in the plate is the
// ACTUAL damage the reaction dealt, never the nominal number.
function noteReaction(
  s: BattleState,
  m: Monster,
  key: ReactionKey,
  name: string,
  color: string,
  label: string,
  stackIndex = 0,
) {
  s.reactionCount++;
  s.reactionCounts[key]++;
  s.lastReactionName = name;
  s.lastReactionColor = color;
  s.fx.push(`reaction-${key}`);
  addFloat(s, m.x, m.y - m.r - 58 - stackIndex * 38, label, color, 1.65, { kind: "reaction", dur: 1.65 });
}

function reactionDamageText(dmg: number): string {
  return dmg > 0 ? ` -${formatCombatNumber(dmg)}` : "";
}

// Judge one landed elemental card hit against the chain pool and
// fire every pairing reaction at once. dealtDmg is the hit's actual
// dealt damage (shield + HP), the clean settlement base.
export function applyElementHit(
  s: BattleState,
  m: Monster,
  element: ReactionElement,
  dealtDmg: number,
) {
  if (m.dead || m.banishedT > 0 || dealtDmg <= 0) return;
  const pool = livePoolElements(s);
  if (!pool.length) return;
  // Every distinct pairing, strongest first so the diminishing
  // ladder spends its 100% rung on the biggest reaction. A wind hit
  // swirls EACH non-wind pool element as its own reaction (settled
  // separately, diminishing ladder advancing per element); the
  // 1.2 s same-reaction lock is judged once for the whole volley,
  // so a locked swirl blocks all of them and an unlocked volley
  // fires every element.
  const pending: Array<{ key: ReactionKey; partner: ReactionElement }> = [];
  for (const partner of pool) {
    if (partner === element) continue;
    const key = reactionPair(partner, element);
    if (key) pending.push({ key, partner });
  }
  if (!pending.length) return;
  pending.sort((a, b) => REACTION_MULT[b.key] - REACTION_MULT[a.key]);
  const rd = 1 + s.gems.reactionDmg;
  m.reactionRecent = m.reactionRecent.filter((at) => s.elapsed - at < REACTION_DIMINISH_WINDOW_T);
  let stack = 0;
  const swirlWasLocked = (m.reactionLockUntil.swirl ?? 0) > s.elapsed;
  const swirledNeighbours = new Set<number>();
  for (const { key, partner } of pending) {
    // A killing blow still blows overload/swirl over the
    // neighbours (base already capped at the target's remaining
    // life); self-reactions on a corpse are skipped.
    if (m.dead && !m.dummy && key !== "overload" && key !== "swirl") continue;
    if (key === "swirl" ? swirlWasLocked : (m.reactionLockUntil[key] ?? 0) > s.elapsed) continue;
    const factor = REACTION_DIMINISH[Math.min(m.reactionRecent.length, REACTION_DIMINISH.length - 1)] ?? 0.25;
    const amount = dealtDmg * REACTION_MULT[key] * rd * factor;
    m.reactionLockUntil[key] = s.elapsed + REACTION_SAME_LOCK_T;
    m.reactionRecent.push(s.elapsed);
    if (key === "vaporize") {
      addEffect(s, "burst", m.x, m.y, 0, 0, 0.4, "#ffa94d");
      const dealt = damageMonster(s, m, amount, "#ffa94d", { reaction: true });
      noteReaction(s, m, key, "蒸发", "#ffa94d", `💨 蒸发！${reactionDamageText(dealt)}`, stack++);
    } else if (key === "overload") {
      addEffect(s, "burst", m.x, m.y, 0, 0, 0.55, "#e599f7");
      s.shake = Math.max(s.shake, 4);
      let total = 0;
      for (const other of monstersIn(s, m.x, m.y, 125)) {
        // Neighbours share the same-type lockout, so hitting adds
        // around a Boss cannot splash overload onto it repeatedly.
        if (other !== m && (other.reactionLockUntil[key] ?? 0) > s.elapsed) continue;
        other.reactionLockUntil[key] = s.elapsed + REACTION_SAME_LOCK_T;
        total += damageMonster(s, other, amount, "#e599f7", { reaction: true });
        if (!other.dead && !other.ctrlImmune && !other.stationary) {
          other.x = Math.min(
            SPAWN_X,
            other.x + 65 * (1 + s.gems.knockback) * (1 - effCtrlResist(other)),
          );
        }
      }
      noteReaction(s, m, key, "超载", "#e599f7", `💥 超载！${reactionDamageText(total)}`, stack++);
    } else if (key === "freeze") {
      addEffect(s, "frostburst", m.x, m.y, 2, 0, 0.8, "#7dd3fc");
      applyControl(s, m, "freeze", 1.6);
      const dealt = damageMonster(s, m, amount, "#a5f3fc", { reaction: true });
      noteReaction(s, m, key, "冻结", "#a5f3fc", `🧊 冻结！${reactionDamageText(dealt)}`, stack++);
    } else if (key === "burning") {
      addEffect(s, "burst", m.x, m.y, 0, 0, 0.45, "#ff6b6b");
      // Clean burn: amount is the 4 s total, ticked flat (the old
      // burnDps path re-applied bonuses + ward + dot halving).
      m.reactionBurnDps = Math.max(m.reactionBurnDps, amount / 4);
      m.reactionBurnT = Math.max(m.reactionBurnT, 4);
      // The plate shows the burn's ACTUAL damage: the 4 s total
      // capped by what the target still has (shield + remaining
      // HP), never the nominal overkill total.
      const burnActual = Math.min(amount, m.shield + Math.max(0, m.hp));
      noteReaction(s, m, key, "燃烧", "#ff6b6b", `🔥 燃烧！点燃 4s${reactionDamageText(burnActual)}`, stack++);
    } else {
      // 扩散： this one element is blown over the neighbours — they
      // take the swirl damage and that element's pool window
      // refreshes, so a wind card extends the chain. A wind hit
      // settles one swirl per non-wind pool element (see above).
      const spreadList = element === "wind" ? [partner] : [element];
      const spreadLabel = spreadList.map((e) => `${REACTION_ELEMENT_META[e].icon}${REACTION_ELEMENT_META[e].label}`).join("");
      addEffect(s, "burst", m.x, m.y, 0, 0, 0.45, "#5eead4");
      let total = 0;
      for (const other of monstersIn(s, m.x, m.y, 175)) {
        if (other === m) continue;
        // A neighbour locked before this volley stays out of every
        // element's swirl; one locked BY this volley still takes
        // each remaining element's swirl.
        if ((other.reactionLockUntil[key] ?? 0) > s.elapsed && !swirledNeighbours.has(other.uid)) continue;
        swirledNeighbours.add(other.uid);
        other.reactionLockUntil[key] = s.elapsed + REACTION_SAME_LOCK_T;
        total += damageMonster(s, other, amount, "#5eead4", { reaction: true });
      }
      for (const spread of spreadList) noteCardReleased(s, spread);
      noteReaction(s, m, key, "扩散", "#5eead4", `🌪️ 扩散！${spreadLabel}${reactionDamageText(total)}`, stack++);
    }
  }
}

// Returns the actual damage this instance removed (shield absorbed
// + HP damage after every bonus/ward), so reaction plates can show
// the real number. Reaction damage itself stays float-silent here —
// noteReaction draws one big plate with the summed total instead of
// a second ordinary damage number under it.
export function damageMonster(s: BattleState, m: Monster, rawDmg: number, color = "#fde68a", opts?: DamageOpts): number {
  if (m.dead || m.banishedT > 0) return 0;
  const source = opts?.source ?? "card";
  // Card damage scales with level AND the current wave; auto-attack
  // damage grows more slowly and is cut by the monster's aaResist.
  // Vulnerability （月蚀领域 / 疾风波 3★) multiplies CARD damage only.
  const L = s.lottery;
  const G = s.gems;
  const C = s.clothing;
  // 术法灭小 (weapon core = 术法核心）: a landed 平A hit — primary,
  // splash, chain, pierce, multi-target alike — rolls the socketed
  // gem's chance to instantly kill a 小怪-tier monster, bypassing
  // its late-game 术法护体. This is the ONLY instant-kill in the
  // game and it never applies to 普通 / 精英 / Boss: elites are
  // tanked + control-chained + poured down by legendary cards,
  // Bosses carry permanent proportional immunity. 月蚀法杖 only
  // amplifies the gem (+8 points) and does nothing without it, so
  // a no-core build cannot bypass the core requirement. An execute
  // deals no conventional damage: no crit, no element reaction,
  // no lifesteal off the removed HP — the pet-charge credit below
  // still counts the landed hit.
  const executeChance =
    source === "aa" && m.tier === "小怪" && rawDmg > 0 && G.smallExecuteChance > 0
      ? Math.min(0.35, G.smallExecuteChance + (s.weapon.mode === "eclipse" ? MOON_STAFF_EXECUTE_BONUS : 0))
      : 0;
  const executed = executeChance > 0 && Math.random() < executeChance;
  let crit = false;
  let rest = 0;
  let shieldDamage = 0;
  if (executed) {
    rest = m.hp;
    shieldDamage = m.shield;
    m.shield = 0;
  } else if (opts?.reaction) {
    // Clean settlement (see DamageOpts.reaction): the amount is
    // final; only the shield still absorbs its share first.
    rest = rawDmg;
    if (m.shield > 0 && rest > 0) {
      const absorbed = Math.min(m.shield, rest);
      m.shield -= absorbed;
      shieldDamage = absorbed;
      rest -= absorbed;
    }
  } else {
    // Flat damage carries COMBAT_SCALE here — the single
    // settlement point for 平A / cards / pets / DoT / control
    // ticks, whose tables all store pre-scale base values. The
    // %-of-max-HP part below reads the already-scaled maxHp and
    // is NOT scaled again; reaction clean settlement (above)
    // already works in scaled actual damage.
    rest =
      (source === "aa"
        ? (rawDmg + L.flatAa) * (1 + L.aaDmg) * s.aaScale * (1 - m.aaResist / 100)
        : rawDmg * (1 + L.cardDmg + G.cardDmg + C.cardDmg) * s.powerScale * (1 + (s.wave - 1) * 0.015) * (m.vulnT > 0 ? 1 + m.vulnPct : 1)) *
      COMBAT_SCALE;
    // %-of-max-HP damage already scales with monster HP growth, so
    // it takes the card-damage bonuses but NOT powerScale again
    // (the old powerScale x0.6 double-counted late HP inflation).
    if (opts?.pctMaxHp)
      rest += (m.pctHpBase ?? m.maxHp) * opts.pctMaxHp * (source === "aa" ? 1 : 1 + L.cardDmg + G.cardDmg + C.cardDmg);
    if (opts?.eliteMul && (m.tier === "精英" || m.tier === "Boss")) rest *= opts.eliteMul;
    // Lottery tier bonuses: 精英增伤 / Boss增伤 stack on every source.
    if (m.tier === "精英") rest *= 1 + L.eliteDmg;
    if (m.tier === "Boss") rest *= 1 + L.bossDmg;
    if (opts?.dot) rest *= 1 + L.dotDmg;
    if (opts?.ctrl) rest *= 1 + L.controlDmg;
    // Sustained ticks take the full card-damage stack above, which
    // made late poison / burn / control-drain out-DPS the legendary
    // direct hits they are meant to support (full-build 5-stack
    // poison was ~860k/s into an elite). Halve every DoT / control
    // tick after bonuses so direct legendary rounds stay the main
    // elite/Boss kill path and ticks are pressure, not the melt.
    if (opts?.dot || opts?.ctrl) rest *= 0.5;
    // 麒麟易伤 amplifies every source, ticks included.
    if (m.petVulnT > 0) rest *= 1 + m.petVulnPct;
    // 暴击率 / 暴击伤害 (lottery + gems + 饰品/王冠）: direct hits
    // only, base crit 150%. The three systems' summed rate/bonus
    // diminish past a threshold (gameData 暴击上限： rate 30% full
    // then half, cap 50%; damage bonus +20% full then 1/8, crit
    // multiplier cap 200%) so a full build crits at 44% / 196%
    // instead of 58% / 380%. Reaction damage never crits.
    const critRate = effectiveCritRate(L.critRate + G.critRate + C.critRate);
    if (!opts?.dot && !opts?.ctrl && !opts?.reaction && critRate > 0 && rest > 0 && Math.random() < critRate) {
      crit = true;
      rest *= critMultiplier(L.critDmg + G.critDmg + C.critDmg);
    }
    // Tier immunity, applied AFTER every bonus / crit / vulnerability
    // so no stacking combination dilutes it: Bosses immunize their
    // bossWardPct share of every conventional hit from spawn to
    // death （免伤一直有 — not a single-hit cap), late 小怪 immunize
    // their 术法护体 share, late 精英 their 精英韧性 share.
    rest *= conventionalDamageFactor(m);
    if (m.shield > 0) {
      const shieldMul = (opts?.shieldMul ?? 1) * (1 + L.shieldBreak);
      const absorbed = Math.min(m.shield, rest * shieldMul);
      m.shield -= absorbed;
      shieldDamage = absorbed;
      rest -= absorbed / shieldMul;
      if (!opts?.reaction)
        addFloat(s, m.x, m.y - m.r - 16, `盾-${formatCombatNumber(absorbed)}`, "#93c5fd");
    }
  }
  // Actual HP this instance removes, capped by remaining life:
  // overkill never counts — not in the returned dealt total, and
  // not in the reaction base below.
  const hpBefore = m.hp;
  const actualRest = Math.min(Math.max(0, rest), Math.max(0, hpBefore));
  if (rest > 0) {
    m.hp -= rest;
    // Direct hits on an immunizing tier name the cut, so the player
    // can see the Boss's permanent 免伤 / the 小怪's 护体 working
    // instead of wondering where the damage went. Ticks stay quiet.
    const immunityTag =
      !executed && !opts?.dot && !opts?.ctrl && !opts?.reaction && !m.dummy
        ? m.tier === "Boss"
          ? `（免伤${m.bossWardPct}%）`
          : m.tier === "小怪" && m.coreWardPct >= 20
            ? `（护体${m.coreWardPct}%）`
            : m.tier === "精英" && m.eliteWardPct >= 20
              ? `（韧性${m.eliteWardPct}%）`
              : ""
        : "";
    if (!opts?.reaction)
      addFloat(
        s,
        m.x,
        m.y - m.r - 4,
        executed
          ? "☠️ 术法灭小！"
          : `${crit ? "暴击 " : ""}-${formatCombatNumber(rest)}${immunityTag}`,
        executed ? "#f0abfc" : crit ? "#fb923c" : color,
        executed ? 1.35 : crit ? 1.5 : undefined,
      );
    // 吸血 (gem): a share of conventional damage dealt patches the
    // tower. Executes do not lifesteal off the removed HP.
    if (!executed && !opts?.reaction && G.lifesteal > 0 && s.towerHp > 0 && s.towerHp < s.towerMax) {
      s.towerHp = Math.min(s.towerMax, s.towerHp + rest * G.lifesteal);
    }
  }
  m.hitFlash = crit || executed ? 0.2 : 0.12;
  // 打击感分档： direct hits flinch the monster (flash + visual
  // knock offset + squash); DoT / control-drain ticks do not, so
  // a burning monster does not jitter every tick. 平A additionally
  // throws a small hit spark and its throttled tick sound /
  // micro-hitstop beat — one beat per frame however many targets
  // the weapon splashed, chained or pierced. Crits and 术法灭小
  // hit visibly and audibly harder.
  if (!opts?.dot && !opts?.ctrl && (rawDmg > 0 || executed)) {
    flinch(m, executed ? 9 : crit ? 7.5 : source === "aa" ? 3.6 : 5);
    if (source === "aa") {
      if (crit || executed || s.elapsed - s.aaSparkAt > 0.045) {
        s.aaSparkAt = s.elapsed;
        addEffect(s, "hitspark", m.x - m.r * 0.35, m.y - 12, 0, 0, 0.22, crit || executed ? "#fdba74" : "#bfe3ff", crit || executed ? 2 : 1);
      }
      impact(s, crit || executed ? "aaCrit" : "aa", m.x, m.y, crit || executed ? "#fdba74" : "#bfe3ff");
    }
  }
  // 元素反应： a landed elemental CARD hit is judged against the
  // chain pool and every pairing reaction fires at once (dummies
  // included, so reactions can be watched in the training camp;
  // a monster this hit just killed does not react). The base is
  // the hit's actual dealt damage, shield included.
  // Direct card hits and elemental zone ticks （月光藤蔓/迷雾/月蚀
  // 持续伤害， dot + element) both judge against the pool; the
  // 1.2 s lock + diminishing ladder keep ticks from spamming.
  if (!executed && source === "card" && opts?.element && !opts.ctrl && !opts.reaction && (m.hp > 0 || m.dummy || hpBefore > 0)) {
    applyElementHit(s, m, opts.element, shieldDamage + actualRest);
  }
  // Pet skill charging: every landed auto-attack hit banks
  // progress; PET_SKILL_HITS_PER_CHARGE hits make one charge,
  // stockpiling to PET_SKILL_MAX_CHARGES. Hits landed while full
  // bank nothing.
  if (source === "aa" && s.petCharges < PET_SKILL_MAX_CHARGES) {
    s.petChargeHits += 1 + s.lottery.petCharge;
    if (s.petChargeHits >= PET_SKILL_HITS_PER_CHARGE) {
      s.petChargeHits = 0;
      s.petCharges += 1;
      addFloat(s, PET_X + 6, PET_Y - 58, `宠物充能 ${s.petCharges}/${PET_SKILL_MAX_CHARGES}`, "#7dd3fc");
    }
  }
  if (m.hp <= 0 && !m.dead) {
    if (m.dummy) {
      // Training dummies refill instead of dying, so effects can be
      // watched again and again on the same target.
      m.hp = m.maxHp;
      m.shield = m.maxShield;
      addFloat(s, m.x, m.y - m.r - 30, "木桩已重置", "#a7f3ea");
      if (m.tier === "Boss") s.bossDamageDealt += shieldDamage + actualRest;
      return shieldDamage + actualRest;
    }
    m.dead = true;
    noteMonsterGone(s, m);
    s.kills++;
    if (executed) s.smallExecuteKills++;
    if (m.tier === "Boss") s.bossKills++;
    // 金币获取 / 精英金币 / Boss金币 (lottery) stack on kill coins.
    s.coinsEarned += Math.round(
      m.coin * (1 + L.coinGain + (m.tier === "精英" ? L.eliteCoin : m.tier === "Boss" ? L.bossCoin : 0)),
    );
    s.fx.push(m.tier === "Boss" ? "explosion" : "hit");
    addEffect(s, "burst", m.x, m.y, 0, 0, 0.35, m.color);
  }
  if (m.tier === "Boss") s.bossDamageDealt += shieldDamage + actualRest;
  return shieldDamage + actualRest;
}

// ---------- control: resistance, shred, hard-control application ----------

// Effective control resistance after card shreds: immunity (late
// final-wave Bosses only) always wins; otherwise base resist minus
// shred, floored at 0 and capped at 85% so a control chain can never
// be fully nullified by resistance alone.
export function effCtrlResist(m: Monster): number {
  if (m.ctrlImmune) return 1;
  // 破抗 gem (gemShred, stamped at spawn) shreds standingly, on
  // top of card shreds.
  return Math.min(0.85, Math.max(0, m.ctrlResist / 100 - (m.resistShred + m.gemShred) / 100));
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
  // 控制时长 gem stretches every hard control before resistance.
  const eff = dur * (1 + s.gems.ctrlDur) * (1 - effCtrlResist(m));
  if (eff <= 0.05) {
    addFloat(s, m.x, m.y - m.r - 30, "抵抗", "#c4b5fd");
    return 0;
  }
  m[kind] = Math.max(m[kind], eff);
  // 打击感： a landed hard control confirms itself on the body —
  // flash + flinch — so control cards read as hits, not as
  // nothing happening. (Resisted / immune already float text.)
  flinch(m, 4.2);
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

// 月光藤蔓 cage column (user 2026-12-14): the cage is a tall dome
// (drawn 3.32r high from z.y + 30), not a ground circle — a monster
// anywhere inside that column is inside the cage, FLYERS included.
// The old circle test (centre on the road, radius r) put the flying
// lane (ROAD_Y - 100) almost entirely outside the zone, so bats and
// banshees were effectively never bound. Horizontal reach stays
// z.r; vertical reach is the cage's drawn height.
function inVineCage(z: Zone, m: Monster): boolean {
  return (
    Math.abs(m.x - z.x) <= z.r + m.r * 0.4 &&
    m.y <= z.y + m.r &&
    m.y >= z.y + 30 - z.r * 3.32
  );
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

// Nearest monster to (x, y) that is NOT in `exclude` — chain
// lightning's hop search. (The plain nearestMonster search from a
// monster's own position returns that monster itself at distance
// 0, which silently truncated every card chain to its first
// target; the hop search must skip the monsters already hit.)
function nearestOtherMonster(s: BattleState, x: number, y: number, maxDist: number, exclude: Monster[]): Monster | null {
  let best: Monster | null = null;
  let bestD = maxDist;
  for (const m of s.monsters) {
    if (m.dead || m.banishedT > 0 || exclude.includes(m)) continue;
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
  // Only monsters that have actually walked in from the right
  // edge (centre past the visible boundary) are auto-attack
  // targets: the 平A has no range limit, so without this gate
  // the elf would snipe each wave off-screen during its entry
  // walk and waves would clear before a monster was ever seen
  // (2026-12-20, with the spawn moved outside the right edge).
  const enteredX = BATTLE_VIEW_X + BATTLE_VIEW_W;
  const alive = s.monsters.filter((m) => !m.dead && m.banishedT <= 0 && m.x <= enteredX);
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
        .slice(0, 3 + s.lottery.multiTarget);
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
      for (let i = 0; i < 2 + s.lottery.multiTarget; i++) {
        // Hop search must exclude monsters already hit: searching
        // from cur's own position with the plain nearest search
        // returns cur itself at distance 0 and truncates the chain
        // to the first target （连锁/雷霆法杖只打一只，2026-12-21).
        const next = nearestOtherMonster(s, cur.x, cur.y, 190 * (1 + s.lottery.chainRange), hitSet);
        if (!next) break;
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
      // 多目标攻击 (lottery, red): extra bolts seek the next
      // monsters nearest the tower at 70% damage each.
      const targets = [...alive].sort((a, b) => a.x - b.x).slice(0, 1 + s.lottery.multiTarget);
      targets.forEach((tgt, i) => {
        s.projectiles.push({
          x: from.x,
          y: from.y,
          target: tgt,
          dmg: i === 0 ? dmg : dmg * 0.7,
          weaponId: w.id,
          hostile: false,
          dud: false,
          kind: "bolt",
          dead: false,
        });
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
      addEffect(s, "burst", m.x, m.y, 0, 0, 0.3, "#cf5a26");
      for (const other of monstersIn(s, m.x, m.y, 70 * (1 + s.lottery.splashRadius))) {
        if (other !== m) damageMonster(s, other, p.dmg * 0.6, "#fde68a", { source: "aa" });
      }
      // 月蚀法杖 has no instant-kill of its own any more: it only
      // amplifies the weapon core's 术法灭小 gem inside
      // damageMonster, and only when that gem is socketed.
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
      // Mechanism unchanged (ignite + 50% splash); burn cut
      // 480 -> 320/s with the panel/power cut (2026-12-24).
      damageMonster(s, m, p.dmg, "#e0a05c", { source: "aa" });
      m.burnDps = Math.max(m.burnDps, 320);
      m.burnTime = Math.max(m.burnTime, 2.5);
      for (const other of monstersIn(s, m.x, m.y, 70 * (1 + s.lottery.splashRadius))) {
        if (other !== m) damageMonster(s, other, p.dmg * 0.5, "#fde68a", { source: "aa" });
      }
      addEffect(s, "burst", m.x, m.y, 0, 0, 0.3, "#9c3a22");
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
function castSkillAt(s: BattleState, id: number, x: number, y: number, auto = false, demonUid?: number, loopFactor?: number): boolean {
  const card = skillById(id);
  // Element cost: charged on every manual cast, deducted only after
  // the cast actually succeeds (a failed target check costs nothing).
  // Automatic re-casts from a CD instance are always free.
  const paysCost = !s.training && !auto;
  const cost = SKILL_COSTS[id] ?? {};
  const payment = paysCost ? elementPaymentPlan(cost, s.elements) : null;
  if (payment && !payment.ok) {
    const missing = payment.missing.map(
      (m) => `${ELEMENT_META[m.key].label}×${m.short}`,
    );
    say(
      s,
      `元素不足，还缺 ${missing.join("、")}；你有风元素 ${s.elements.wind} 个，${WIND_SUBSTITUTE_RATE} 风可抵 1 个缺口元素${payment.windShort > 0 ? `，还差 ${payment.windShort} 风` : ""}（攒普通卡得颗粒，10 颗粒 = 1 元素）`,
    );
    return false;
  }
  // Ground-only rule: area cards (target "position") always land on
  // the road surface — the drop Y is snapped to GROUND_Y whatever
  // height the player released at, so a zone can never float in the
  // flying lane. Other target types keep the legacy clamped row.
  const areaCard = isAreaCardTarget(card.target);
  const groundY = areaCard ? GROUND_Y : Math.max(240, Math.min(ROAD_Y, y));
  // Permanent rank scaling: damage / control time / zone radius / cooldown.
  const rk = s.skillRanks[id - 1] ?? 1;
  const rankM = skillRankMults(rk);
  // Same-card loop stacking diminishing returns: a manual cast is
  // weakened by every loop of this card already running; an
  // automatic re-cast keeps the strength its instance was created
  // with. Damage and control time scale here; %-of-max-HP and
  // shred scale at their call sites below.
  const factor = auto ? (loopFactor ?? 1) : Math.pow(LOOP_STACK_FACTOR, s.loops.filter((l) => l.id === id).length);
  const M = { ...rankM, dmg: rankM.dmg * factor, ctrl: rankM.ctrl * factor };
  // 恶魔齿轮： set when this cast materialises a NEW demon head; the
  // CD instance created below then owns that head for the battle.
  let spawnedDemonUid: number | undefined;
  // 古龙 first summon (banner) vs later manual casts (no banner).
  let spawnedDragon = false;
  switch (id) {
    case 1: // 月光藤蔓 — vines burst out of the ground at the drop point
      // The vine zone now also drains HP and shreds control resistance
      // of everything standing in it (see the zone-influence pass).
      // Only the blue-white vine cage (user 2026-12-14): no green
      // vineburst overlay on this card — that green layer belongs to
      // the normal 藤蔓束缚 alone.
      s.zones.push({ kind: "vinecage", x, y: groundY, r: 95 * M.range, t: 5 * M.ctrl, dur: 5 * M.ctrl, dps: (SKILL_NUMBERS[1]?.zoneDps ?? 480) * M.dmg, tickAcc: 0, element: "wood", armT: ZONE_FORM_T["vinecage"], factor, feel: "advancedSoft", feelColor: SKILL_FEEL_COLOR[1] });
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
        // Head hangs high (user 2026-12-17: 位置向上移动，链子加长，
        // 齿轮加大）: mouth 288 above the road (was 196), so the chain
        // run mouth -> resting gear stretches ~1/3 longer; the head
        // art still clears the widened view's top edge.
        demon = { uid: nextUid(), x, mouthY: groundY - 288, groundY, born: s.elapsed };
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
          // centre sits higher so the enlarged gear disc (geminiFx
          // 128) rests its rim on the road instead of sinking through
          restY: groundY - 40,
          mouthY,
          groundY,
          group,
          groupX: demon.x,
          phase: "drop",
          t: 0,
          stayDur,
          freezeDur,
          dmg: (SKILL_NUMBERS[2]?.dmg ?? 2200) * M.dmg,
          shred: (SKILL_NUMBERS[2]?.shred ?? 10) * factor,
          contactR,
          spin: Math.random() * Math.PI * 2,
          hitAt: new Map(),
        });
      }
      s.fx.push("freeze");
      break;
    }
    case 3: { // 圣光锁链 — formation forms, chains extend out of it onto the target
      const m = nearestMonster(s, x, y, 110);
      if (!m) {
        if (!auto) say(s, "点一只怪物来锁链它");
        return false;
      }
      // Timing audit #2: the cast only forms the ground seal.
      // Root / stun / shred land when the chains extending out of
      // the formation have reached the monster (HOLYCHAIN_BIND_T,
      // synced with drawHolyBinding's reach staging) — the monster
      // keeps acting while the formation forms and chains extend.
      s.hitQueue.push({
        t: HOLYCHAIN_BIND_T,
        uid: m.uid,
        dmg: 0,
        color: "#fbbf24",
        ctrlKind: "root",
        ctrlDur: 3 * M.ctrl,
        ctrlKind2: "stun",
        ctrlDur2: 3 * M.ctrl,
        shred: (SKILL_NUMBERS[3]?.shred ?? 25) * factor,
        shredDur: 8,
        feel: "advanced",
        feelColor: SKILL_FEEL_COLOR[3],
      });
      // 圣光锁链 (user 2026-12-15): several chains extend out of
      // the GROUND and lock the monster unit. The formation forms
      // on the road under the target and five chains shoot out of
      // ground anchors around it, wrapping the SAME target's body
      // (effect anchors: x/y = the target's GROUND point for the
      // seal — always GROUND_Y, never floating at the height the
      // player released at; x2/y2 = the target itself, flyers
      // included — the chains reach up from the ground; mag =
      // rank for scale, targetUid keeps the chain heads tracking
      // the live body until the bind frame).
      addEffect(s, "holychain", m.x, GROUND_Y, m.x, m.y, 1.55, "#fbbf24", rk, m.uid);
      s.fx.push("heal");
      break;
    }
    case 4: // 迷雾领域 — the violet-grey vortex fog itself is the visual
      s.zones.push({ kind: "mist", x, y: groundY, r: 105 * M.range, t: 6 * M.ctrl, dur: 6 * M.ctrl, dps: (SKILL_NUMBERS[4]?.zoneDps ?? 420) * M.dmg, tickAcc: 0, element: "water", armT: ZONE_FORM_T["mist"], factor, feel: "advancedSoft", feelColor: SKILL_FEEL_COLOR[4] });
      break;
    case 5: { // 爆裂火球 A — ONE merged effect on one clock: the
      // fire array forms above her head, the ball condenses in it,
      // launches out of it and the blast only ignites the frame it
      // lands. Then hit monsters keep burning. The damage rides
      // blastQueue and resolves against whoever stands in the blast
      // on the landing frame (FIREBALL_FLY_T), burn and sound
      // included — nothing hurts anything while the array is still
      // forming or the ball is still in the air.
      addEffect(s, "fireball", elfPos().x, elfPos().y, x, groundY, FIREBALL_DUR, "#cf5a26", rk);
      s.blastQueue.push({
        t: FIREBALL_FLY_T,
        x,
        y: groundY,
        r: 95 * M.range,
        dmg: (SKILL_NUMBERS[5]?.dmg ?? 4800) * M.dmg,
        color: "#e0a05c",
        shieldMul: SKILL_NUMBERS[5]?.shieldMul,
        burnDps: (SKILL_NUMBERS[5]?.zoneDps ?? 1000) * M.dmg,
        burnTime: 3,
        element: "fire",
        sound: "explosion",
        feel: "advanced",
      });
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
        const next = nearestOtherMonster(s, cur.x, cur.y, 200 * (1 + s.lottery.chainRange), hitSet);
        if (!next) break;
        hitSet.push(next);
        cur = next;
      }
      // Timing audit #2: damage + paralysis land hop by hop, each
      // when that hop's bolt leader reaches its monster. Only the
      // FIRST bolt is drawn at cast time; each later bolt is drawn
      // by the queue pass at the moment the previous hop lands
      // (from that monster's live position), so the chain's
      // visuals and its damage stay in lockstep.
      const chainId = nextUid();
      addEffect(s, "lightning", elfPos().x, elfPos().y, first.x, first.y, 0.8, "#a78bfa");
      hitSet.forEach((m, i) => {
        s.hitQueue.push({
          t: CHAIN_HOP_T * (i + 1),
          uid: m.uid,
          dmg: (SKILL_NUMBERS[6]?.dmg ?? 3600) * M.dmg,
          color: "#fef08a",
          eliteMul: SKILL_NUMBERS[6]?.eliteMul,
          // A 连锁麻痹： every hop also paralyses briefly.
          ctrlKind: "stun",
          ctrlDur: (SKILL_NUMBERS[6]?.ctrl ?? 0.6) * M.ctrl,
          element: "thunder",
          chainId,
          hop: i,
          boltDur: 0.8,
          feel: i === 0 ? "advanced" : undefined,
          feelColor: SKILL_FEEL_COLOR[6],
        });
      });
      s.fx.push("thunder");
      break;
    }
    case 7: // 奥术箭雨 A — multi-hit arrow rain with % max-HP damage.
      // No armT: damage is per-arrow on each landing frame (see the
      // arrowrain branch in stepBattle), tickAcc counts landed arrows.
      s.zones.push({ kind: "arrowrain", x, y: groundY, r: 100 * M.range, t: ARROWRAIN_DUR, dur: ARROWRAIN_DUR, dps: (SKILL_NUMBERS[7]?.zoneDps ?? 1200) * M.dmg, tickAcc: 0, pct: (SKILL_NUMBERS[7]?.pct ?? 0.01) * M.dmg });
      break;
    case 8: { // 精灵贯穿箭 C — THREE crystal arrows, drawn and loosed one by one
      const row = s.monsters
        .filter((m) => !m.dead && m.banishedT <= 0 && Math.abs(m.y - groundY) < 85)
        .sort((a, b) => a.x - b.x);
      // a rune array blooms open at the LEFT, beside her staff orb,
      // and the three arrows are nocked inside it one by one: each
      // draws BACK over PIERCE_DRAW_T, holds at full draw for a
      // beat, then releases — arrow a launches at pierceLaunchT(a),
      // 0.09 s after the previous shot (user 2026-12-15: 分开射出，
      // 时间差距不要太大，要有向后拉然后射出的动作）. The arrow's
      // index rides in mag so draw.ts stages its draw on its own
      // clock; rows spread ±30 px so the three parallel arrows
      // read as three distinct spears, not one thick blob.
      addEffect(s, "piercecircle", elfPos().x + 36, elfPos().y, rk, 0, 1.3, "#93c5fd");
      for (let a = 0; a < 3; a++) {
        addEffect(s, "pierce", elfPos().x, elfPos().y - 30 + a * 30, W, groundY - 30 + a * 30, 1.35, "#93c5fd", a);
        // the shot sound and its small shake belong to THIS
        // arrow's release frame, not to the cast
        s.soundQueue.push({ t: pierceLaunchT(a), snd: "shoot", shake: 2.2 });
      }
      // Each arrow settles its own third of the damage when ITS
      // head reaches the monster (pierceDelayForX per arrow), so a
      // monster in the row is struck three times, 0.09 s apart, as
      // the three arrows pass through it — the total is unchanged
      // (3 × dmg, decaying 0.9 per monster down the row). The
      // moonburst spawns at each arrival frame, at the monster's
      // live position.
      row.forEach((m, i) => {
        for (let a = 0; a < 3; a++) {
          s.hitQueue.push({
            t: pierceDelayForX(m.x, elfPos().x, a),
            uid: m.uid,
            dmg: (SKILL_NUMBERS[8]?.dmg ?? 2600) * M.dmg * Math.pow(0.9, i),
            color: "#bbf7d0",
            shieldMul: SKILL_NUMBERS[8]?.shieldMul,
            burstKind: "moonburst",
            burstMag: rk,
            feel: a === 0 && i === 0 ? "advancedSoft" : undefined,
            feelColor: SKILL_FEEL_COLOR[8],
          });
        }
      });
      break;
    }
    case 9: // 时间停滞 — the great blue clock array freezes the field.
      // Timing audit #2: the field froze on the cast frame, while
      // the clock was still gathering / slamming into place for
      // its first ~0.67 s. The stop (and its shred) now starts
      // when the slam completes (TIMESTOP_FORM_T, timeStopQueue).
      s.timeStopQueue.push({ t: TIMESTOP_FORM_T, dur: 3 * M.ctrl, shred: (SKILL_NUMBERS[9]?.shred ?? 20) * factor, auto });
      addEffect(s, "timecircle", W / 2, 185, rk, 0, 2.1, "#7dd3fc");
      s.fx.push("freeze");
      break;
    case 10: // 世界树根须 — roots burst out at EVERY monster's feet and bind it where it stands (drawn per-monster while worldRoot lasts).
      // Timing audit #2: the binding started on the cast frame,
      // but the roots at each monster's feet need WORLDROOT_GROW_T
      // to grow in (rootBindT saturating) — worldRoot (and its
      // shred) now starts through worldRootQueue at that frame.
      s.worldRootQueue.push({ t: WORLDROOT_GROW_T, dur: 2.5 * M.ctrl, shred: (SKILL_NUMBERS[10]?.shred ?? 20) * factor, auto });
      s.worldRootWarmup = WORLDROOT_GROW_T;
      break;
    case 11: // 月蚀领域 C — black moon disc + rune circle; monsters inside
      // take amplified CARD damage (applied in the zone-influence pass).
      s.zones.push({ kind: "eclipse", x, y: groundY, r: 140 * M.range, t: 6 * M.ctrl, dur: 6 * M.ctrl, dps: (SKILL_NUMBERS[11]?.zoneDps ?? 900) * M.dmg, tickAcc: 0, element: "water", armT: ZONE_FORM_T["eclipse"], factor, feel: legendaryFeelKind(auto), feelColor: SKILL_FEEL_COLOR[11] });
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
      if (target.stationary) {
        // 星渊魔君锚定在星骸王座上：放逐之门拖不动它、也吞不掉它，
        // 锁链只能原地束缚（按 Boss 抗控结算眩晕），放逐伤害照常
        // 结算，位置一寸不移。
        addEffect(s, "hellgate", Math.min(W - 55, target.x + 105), GROUND_Y, target.uid, rk, 1.75, "#f87171");
        addFloat(s, target.x, target.y - target.r - 26, "王座锚定！锁链原地束缚", "#fca5a5");
        applyControl(s, target, "stun", 3);
        damageMonster(s, target, (SKILL_NUMBERS[12]?.dmg ?? 4800) * M.dmg, "#fca5a5", {
          pctMaxHp: (SKILL_NUMBERS[12]?.pct ?? 0.15) * factor,
          element: "fire",
        });
        s.fx.push("explosion");
        break;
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
      target.banishAuto = auto;
      target.banishDmg = (SKILL_NUMBERS[12]?.dmg ?? 4800) * M.dmg;
      target.banishPct = (SKILL_NUMBERS[12]?.pct ?? 0.15) * factor;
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
    case 13: { // 陨星坠落 — FULL-SCREEN (2026-12-15): the cast ONLY
      // calls the five meteors down over the whole road
      // (METEOR_IMPACT_XS), each from its own height at its own
      // speed (METEOR_FALLS). Damage, lava pools, explosion
      // sounds and shakes are deferred per rock to its own
      // landing frame via meteorQueue (audit fix, 2026-12-13:
      // damage and lava used to apply at cast time, before the
      // rocks arrived — "岩浆先铺").
      addEffect(s, "meteor", W / 2, GROUND_Y, rk, 0, METEOR_DUR, "#9c3a22");
      const struck = new Set<number>();
      METEOR_IMPACT_XS.forEach((ix, i) => {
        s.meteorQueue.push({
          t: METEOR_FALLS[i]?.landT ?? METEOR_LAST_LAND_T,
          x: ix,
          mul: M.dmg,
          pct: (SKILL_NUMBERS[13]?.pct ?? 0) * factor,
          rangeMul: M.range,
          struck,
          auto,
        });
      });
      break;
    }
    case 14: // 圣光审判 — the cross-sword falls and plants itself
      // upright in the MIDDLE of the ground; the full-screen damage
      // fires at the planting moment (see judgmentQueue in
      // stepBattle), not at cast time
      addEffect(s, "judgment", W / 2, ROAD_Y, rk, 0, 1.85, "#fde68a");
      s.judgmentQueue.push({ t: 0.71, mul: M.dmg, auto });
      s.fx.push("heal");
      break;
    case 15: { // 古龙吐息 (redesigned 2026-12-15) — ONE resident
      // dragon. The first cast summons it to circle the top-left
      // corner for the rest of the battle; every cast after that —
      // manual or from any looping CD instance of this card — does
      // NOT summon another dragon, it queues one more breath on
      // the same dragon (the dragon enjoys every CD loop the
      // player stacks on it). The breath itself starts from the
      // dragon pass in stepBattle (startDragonBreath), strictly
      // one at a time, so two loops maturing together still read
      // as the one dragon breathing twice in turn.
      if (!s.dragon) {
        spawnedDragon = true;
        s.dragon = {
          born: s.elapsed,
          breathQueue: [],
          breathStart: -999,
          // first breath waits for the fly-in to mostly land
          nextBreathAt: s.elapsed + DRAGON_ENTRANCE_T * 0.82,
          breaths: 0,
        };
        addFloat(s, DRAGON_CIRCLE_X, DRAGON_CIRCLE_Y + 66, "古龙降临！", "#fbbf24");
        if (!auto) say(s, "古龙已常驻左上角盘旋，冷却一到就吐一次龙炎");
      } else if (!auto) {
        const loops = s.loops.filter((l) => l.id === 15).length + 1;
        addFloat(s, DRAGON_CIRCLE_X, DRAGON_CIRCLE_Y + 66, `冷却循环 +1 · 共 ${loops} 道`, "#fbbf24");
        say(s, `还是同一条古龙：它现在背着 ${loops} 道冷却循环，逐道吐息`);
      }
      s.dragon.breathQueue.push({ mul: M.dmg, manual: !auto });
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
      const doomFeel = { done: false };
      row.forEach((m, i) => {
        s.doomQueue.push({
          t: doomDelayForX(m.x, elfPos().x),
          uid: m.uid,
          dmg: (SKILL_NUMBERS[16]?.dmg ?? 10400) * M.dmg * Math.pow(0.92, i),
          pct: (SKILL_NUMBERS[16]?.pct ?? 0) * factor,
          eliteMul: SKILL_NUMBERS[16]?.eliteMul,
          rk,
          auto,
          feel: doomFeel,
        });
      });
      s.fx.push("thunder");
      break;
    }
    default:
      return false;
  }
  s.elfAttackT = 0; // she swings her staff for card casts too
  // 打击感分档 — 起势： a manual cast charges at the staff orb
  // (converging ring, tier cast sound); a manual legendary cast
  // additionally raises the card-face banner. This is the wind-up
  // only: damage, shake, hitstop and slow-mo still wait for the
  // landing / contact frame via impact(). CD-loop auto re-casts
  // get neither charge nor banner （降一档）, and repeat manual
  // 古龙 casts skip the banner too — only the first summon earns
  // it; every breath still lands at the dragonBreath tier.
  if (!auto) {
    const orb = elfPos();
    const legendary = card.tier === "传说";
    addEffect(s, "chargering", orb.x, orb.y, 0, 0, legendary ? 0.55 : 0.38, SKILL_FEEL_COLOR[id] ?? "#fff", legendary ? 2 : 1);
    if (legendary && (id !== 15 || spawnedDragon)) {
      s.legendBanner = { id, name: card.name, color: SKILL_FEEL_COLOR[id] ?? "#fbbf24", t: 1.2, dur: 1.2 };
      s.fx.push("legendaryCast");
    } else if (!legendary) {
      s.fx.push("advancedCast");
    }
  }
  if (payment) {
    for (const key of ELEMENT_ORDER) {
      s.elements[key] -= payment.deductions[key];
    }
    if (payment.windUsed > 0) {
      addFloat(
        s,
        W / 2,
        92,
        `风元素抵扣 ${payment.windUsed} 个（${WIND_SUBSTITUTE_RATE} 风抵 1 缺口）`,
        ELEMENT_META.wind.color,
      );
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
  const cdSet = Math.round(card.cd * M.cd * (1 - s.gems.cdr) * 10) / 10;
  if (s.training) s.cooldowns[id] = cdSet;
  if (!auto) {
    s.loops.push({ uid: nextUid(), id, x, y: groundY, t: cdSet, dur: cdSet, factor, demonUid: spawnedDemonUid });
    if (factor < 1) addFloat(s, x, groundY - 90, `循环强度 ${Math.round(factor * 100)}%`, "#c4b5fd");
  }
  // 元素反应连锁池： a successful release (manual or CD-loop auto
  // re-cast) puts the card's element into the pool for judgment.
  noteCardReleased(s, SKILL_REACTION_ELEMENT[id]);
  s.castingSkill = null;
  return true;
}

function castNormalAt(s: BattleState, item: HandCard, x: number, y: number) {
  const card = normalById(item.id);
  const star = item.star;
  // Permanent rank is the base growth, read from this card's own
  // star-level track （不同星数分别升阶）; the in-battle star form
  // multiplies on top of it.
  const rk = normalRankOf(s.normalRanks, item.id, star);
  const RM = normalRankMult(rk);
  // Ground-only rule, same as skill cards: area (position) normal
  // cards always land on the road surface, never in the air.
  const groundY = isAreaCardTarget(card.target) ? GROUND_Y : Math.max(240, Math.min(ROAD_Y, y));
  const consume = () => {
    s.hand = s.hand.filter((h) => h.uid !== item.uid);
  };
  // Four-star shapes (user-fixed 2026-12-17): every star is its own
  // form, not just a bigger number — see NORMAL_CARDS in gameData.
  // Damage/control still settle on the frame the visual arrives
  // (blastQueue / hitQueue / zone armT), never at cast time.
  switch (item.id) {
    case 1: { // 小火球 — 1 单发小爆 / 2 范围加大 / 3 落地燃烧 / 4 三连大爆
      const balls = star === 4 ? 3 : 1;
      const r = NORMAL_FIRE_R[star - 1] ?? 64;
      // Per-ball damage: 1-3★ scale with star; the 4★ volley deals
      // 2x base per ball across three balls.
      const dmg = (NORMAL_NUMBERS[1]?.dmg ?? 2200) * (star === 4 ? 2 : star) * RM;
      for (let i = 0; i < balls; i++) {
        const delay = i * 0.38;
        const tx = x + (balls === 3 ? (i - 1) * 44 : 0);
        addEffect(s, "arcfire", elfPos().x, elfPos().y, tx, groundY, 1.8, "#cf5a26", star, undefined, delay);
        s.blastQueue.push({
          t: ARCFIRE_FLY_T + delay,
          x: tx,
          y: groundY,
          r,
          dmg,
          color: "#e0a05c",
          shieldMul: NORMAL_NUMBERS[1]?.shieldMul,
          element: "fire",
          sound: "explosion",
          feel: normalFeelKind(star),
          // 3★+ 落地燃烧： the burst leaves a burning patch on the
          // road where it landed.
          spawnZone:
            star >= 3
              ? {
                  kind: "firepatch",
                  r: r * 0.88,
                  dur: 3,
                  dps: (NORMAL_NUMBERS[1]?.zoneDps ?? 480) * star * RM,
                  star,
                }
              : undefined,
        });
      }
      if (star === 4) say(s, "小火球 4 星：三连火球大爆！");
      break;
    }
    case 2: { // 冰锥术 — 1 一根 / 2 两根 / 3 三根范围加大 / 4 全屏冻结
      const dmg = (NORMAL_NUMBERS[2]?.dmg ?? 1600) * star * RM;
      const freezeDur = (0.9 + star * 0.3) * RM;
      if (star === 4) {
        // 全屏冻结： cones rain across the whole road in sequence
        // and every monster on the field is frozen when they land,
        // wherever the card was dropped.
        const xs = [30, 185, 340, 495, 650, 805, 955];
        xs.forEach((cx, i) => {
          addEffect(s, "icefall", cx, groundY, star, 0, 1.75, "#7dd3fc", star, undefined, i * 0.06);
        });
        s.blastQueue.push({
          t: ICEFALL_FALL_T + 0.12,
          x: W / 2,
          y: groundY,
          r: 1250,
          dmg,
          color: "#a5f3fc",
          pctMaxHp: (NORMAL_NUMBERS[2]?.pct ?? 0) * star,
          freezeDur,
          element: "ice",
          sound: "freeze",
          feel: normalFeelKind(star),
        });
        say(s, "冰锥术 4 星：全屏冻结！");
        break;
      }
      // 3★ cones freeze a wider patch each （范围加大）.
      const coneR = (star === 3 ? 98 : 78) * normalRankRangeMult(rk);
      const offsets =
        star === 1 ? [0] : star === 2 ? [-coneR * 0.85, coneR * 0.85] : [-coneR * 1.45, 0, coneR * 1.45];
      const coneGroup = nextUid();
      for (const off of offsets) {
        const cx = x + off;
        addEffect(s, "icefall", cx, groundY, star, 0, 1.75, "#7dd3fc", star);
        s.blastQueue.push({
          t: ICEFALL_FALL_T,
          x: cx,
          y: groundY,
          r: coneR,
          dmg,
          color: "#a5f3fc",
          pctMaxHp: (NORMAL_NUMBERS[2]?.pct ?? 0) * star,
          freezeDur,
          element: "ice",
          sound: "freeze",
          group: coneGroup,
          feel: normalFeelKind(star),
        });
      }
      break;
    }
    case 3: { // 藤蔓毒刺 — 1 小范围地刺 / 2 范围加大 / 3 +减速+中毒 / 4 地面长满毒刺
      // Poison-vine ground thorns, NOT a root cage (that would copy
      // 世界树根须）: monsters standing on the thorns take spike
      // damage; 3★+ also slows them and stacks poison. Ground
      // units only — the thorns never reach the flying lane. 4★
      // covers the whole road wherever it was dropped.
      const r = normalZoneRadius(3, star, rk); // shared with drag preview
      const dur = star === 4 ? 5.5 : star === 3 ? 4.5 : 3.5;
      s.zones.push({
        kind: "thorn",
        x: star === 4 ? W / 2 : x,
        y: groundY,
        r,
        t: dur,
        dur,
        dps: thornSpikeDps(star, rk),
        tickAcc: 0,
        armT: ZONE_FORM_T["thorn"],
        star,
        slowFactor: star === 4 ? 0.5 : star === 3 ? 0.55 : undefined,
        poisonDps: star >= 3 ? thornPoisonDps(star, rk) : undefined,
        stackInterval: 0.5,
        feel: normalFeelKind(star),
        feelColor: "#a3e635",
      });
      s.fx.push("hit");
      if (star === 4) say(s, "藤蔓毒刺 4 星：地面长满毒刺！");
      break;
    }
    case 4: { // 闪电箭 — 1 连锁3 / 2 连锁5 / 3 连锁麻痹 / 4 全屏雷暴麻痹
      const first = nearestMonster(s, x, y, 130);
      if (!first) return say(s, "点一只怪物释放闪电箭");
      const dmg = (NORMAL_NUMBERS[4]?.dmg ?? 1600) * star * RM;
      if (star === 4) {
        // 全屏雷暴： the arrow calls the storm down and lightning
        // strikes every monster on the field in sequence, each
        // bolt landing with its damage + paralysis.
        addEffect(s, "arclight", elfPos().x, elfPos().y, first.x, first.y, 0.9, "#a78bfa", star);
        addEffect(s, "stormcloud", W / 2, 60, star, 0, 2.4, "#a78bfa", star);
        const targets = s.monsters
          .filter((m) => !m.dead && m.banishedT <= 0)
          .sort((a, b) => b.x - a.x);
        targets.forEach((m, i) => {
          const delay = ARCLIGHT_FLY_T + i * 0.09;
          addEffect(s, "lightning", m.x + 34, 26, m.x, m.y, 0.72, "#a78bfa", star, undefined, delay - CHAIN_HOP2_T);
          s.hitQueue.push({
            t: delay,
            uid: m.uid,
            dmg,
            color: "#fef08a",
            eliteMul: NORMAL_NUMBERS[4]?.eliteMul,
            ctrlKind: "stun",
            ctrlDur: 1.1,
            element: "thunder",
            burstKind: "moonburst",
            burstMag: 0,
            feel: i === 0 ? normalFeelKind(star) : undefined,
            feelColor: "#a78bfa",
          });
        });
        say(s, "闪电箭 4 星：全屏雷暴！");
        s.fx.push("thunder");
        break;
      }
      addEffect(s, "arclight", elfPos().x, elfPos().y, first.x, first.y, 0.9, "#a78bfa", star);
      const chainCount = star === 1 ? 3 : 5;
      const hitSet: Monster[] = [first];
      let cur = first;
      for (let i = 1; i < chainCount; i++) {
        const next = nearestOtherMonster(s, cur.x, cur.y, (star >= 2 ? 215 : 180) * (1 + s.lottery.chainRange), hitSet);
        if (!next) break;
        hitSet.push(next);
        cur = next;
      }
      const chainId = nextUid();
      hitSet.forEach((m, i) => {
        s.hitQueue.push({
          t: ARCLIGHT_FLY_T + CHAIN_HOP2_T * i,
          uid: m.uid,
          dmg,
          color: "#fef08a",
          eliteMul: NORMAL_NUMBERS[4]?.eliteMul,
          // 3★ 连锁麻痹： every hop paralyses.
          ctrlKind: star === 3 ? "stun" : undefined,
          ctrlDur: star === 3 ? (NORMAL_NUMBERS[4]?.ctrl ?? 0.8) : undefined,
          element: "thunder",
          chainId,
          hop: i,
          boltDur: 0.72,
          boltMag: star,
          feel: i === 0 ? normalFeelKind(star) : undefined,
          feelColor: "#a78bfa",
        });
      });
      s.fx.push("thunder");
      break;
    }
    case 5: { // 毒雾 — 1 小范围叠毒 / 2 范围加大叠快 / 3 停留叠毒 / 4 全屏满层
      const r = normalZoneRadius(5, star, rk); // shared with drag preview
      const dur = star === 3 ? 7 : star === 4 ? 6 : 4;
      s.zones.push({
        kind: "poison",
        x: star === 4 ? W / 2 : x,
        y: groundY,
        r,
        t: dur,
        dur,
        dps: (NORMAL_NUMBERS[5]?.zoneDps ?? 360) * star * RM,
        tickAcc: 0,
        armT: ZONE_FORM_T["poison"],
        star,
        // 2★ stacks fastest; 3★ lingers instead; 4★ starts full.
        stackInterval: star === 2 ? 0.28 : star === 3 ? 0.35 : 0.5,
        burstStacks: star === 4 ? 5 : undefined,
        feel: normalFeelKind(star),
        feelColor: "#bef264",
      });
      if (star === 4) say(s, "毒雾 4 星：全屏毒雾，全体满层中毒！");
      break;
    }
    case 6: { // 疾风波 — 1 微击退 / 2 击退更远 / 3 强击退 / 4 三阵龙卷
      const dmg = (NORMAL_NUMBERS[6]?.dmg ?? 800) * star * RM;
      if (star === 4) {
        // 三阵龙卷依次向右吹： three funnels touch down in sequence
        // at the tower side and travel the whole road rightward;
        // each monster a funnel reaches is gusted back and may be
        // caught and thrown (see the tornado pass in stepBattle).
        for (let i = 0; i < 3; i++) {
          s.tornadoes.push({
            x: -90,
            delay: i * 0.85,
            dmg: (NORMAL_NUMBERS[6]?.dmg ?? 800) * 2 * RM,
            hitUids: new Set(),
            spin: i * 2.1,
          });
        }
        say(s, "疾风波 4 星：三阵龙卷依次向右吹！");
        s.fx.push("shoot");
        break;
      }
      const r = NORMAL_WIND_R[star - 1] ?? 90;
      const pushDist = (star === 1 ? 45 : star === 2 ? 115 : 215) * RM;
      addEffect(s, "windwave", x, groundY, star, 0, 1.3, "#5eead4");
      // Sorted front-first: the wind front travels left to right,
      // so the impact beat rides the first monster it reaches.
      monstersIn(s, x, groundY, r).sort((a, b) => a.x - b.x).forEach((m, i) => {
        s.hitQueue.push({
          t: windDelayForX(m.x, x, star),
          uid: m.uid,
          dmg,
          color: "#ccfbf1",
          element: "wind",
          knockback: m.ctrlImmune ? 0 : pushDist * (1 - effCtrlResist(m)),
          feel: i === 0 ? normalFeelKind(star) : undefined,
          feelColor: "#5eead4",
        });
      });
      s.fx.push("shoot");
      break;
    }
    default:
      return;
  }
  void card;
  // No generic cast / impact rings for normal cards either: each case
  // above shows exactly the form its card face shows.
  // 元素反应连锁池： the released normal card's element enters the pool.
  noteCardReleased(s, NORMAL_REACTION_ELEMENT[item.id]);
  s.elfAttackT = 0;
  consume();
  // Training camp: the full 6x4 set stays selectable — a fresh copy
  // of the same card+star is dealt straight back for the next 放验.
  if (s.training) {
    s.hand.push({ uid: nextUid(), id: item.id, star: item.star });
    sortHand(s);
  }
}

// ---------- normal card merging ----------

export function canMergeHand(s: BattleState): boolean {
  // 三张立刻合成：any triple in hand merges, full or not.
  const counts = new Map<string, number>();
  for (const h of s.hand) {
    if (h.star >= NORMAL_STAR_MAX) continue;
    const key = `${h.id}:${h.star}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  for (const v of counts.values()) if (v >= 3) return true;
  return false;
}

export function mergeHand(s: BattleState): boolean {
  // 三张立刻合成 (2026-12-21, user restored the original rule):
  // the moment the hand holds 3 of the same name+star they fuse
  // into the next star, chain merges included — no waiting for a
  // full hand. The full-hand rule that stays: a card drawn
  // into an already-full hand is discarded before it can join, so
  // it can never complete a triple (see the draw timer in step()).
  let merged = false;
  for (;;) {
    const groups = new Map<string, HandCard[]>();
    for (const h of s.hand) {
      if (h.star >= NORMAL_STAR_MAX) continue;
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
        // particles of the card's element, 2★→3★ grants 10,
        // 3★→4★ grants 15.
        const el = NORMAL_ELEMENT[first.id];
        const baseBonus =
          first.star === 1 ? PARTICLES_MERGE_TO_2 : first.star === 2 ? PARTICLES_MERGE_TO_3 : PARTICLES_MERGE_TO_4;
        // 合成颗粒 (lottery) stacks under 元素获取 inside gainParticles.
        const bonus = Math.round(baseBonus * (1 + s.lottery.mergeParticles));
        if (el) gainParticles(s, el, baseBonus * (1 + s.lottery.mergeParticles));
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

// Starts one breath of the resident ancient dragon: the swoop /
// charge / sweep timeline is draw.ts's (driven off breathStart),
// the dragonfire effect carries the ambient light, and every
// monster inside the swept cone is queued to be struck on the
// frame the raking flame axis reaches its bearing
// (dragonDelayForMonster) — burn included, never on the cast
// frame while the dragon is still swooping in.
function startDragonBreath(s: BattleState, mul: number, _manual = false) {
  const dragon = s.dragon;
  if (!dragon) return;
  // Each breath is a release of the fire card: refresh 火 in the pool
  // (a queued breath may start long after its cast registered).
  noteCardReleased(s, "fire");
  dragon.breathStart = s.elapsed;
  dragon.nextBreathAt = s.elapsed + DRAGON_BREATH_CYCLE;
  dragon.breaths++;
  addEffect(s, "dragonfire", DRAGON_MAW_X, DRAGON_MAW_Y, W, ROAD_Y, DRAGON_DUR, "#cf5a26");
  for (const m of s.monsters) {
    if (m.dead || m.banishedT > 0) continue;
    const delay = dragonDelayForMonster(m.x, m.y);
    if (delay === null) continue;
    s.hitQueue.push({
      t: delay,
      uid: m.uid,
      dmg: (SKILL_NUMBERS[15]?.dmg ?? 3200) * mul,
      color: "#e0a05c",
      eliteMul: SKILL_NUMBERS[15]?.eliteMul,
      burnDps: (SKILL_NUMBERS[15]?.zoneDps ?? 1600) * mul,
      burnTime: 3,
      element: "fire",
      // Contact spark as the flame front reaches each monster.
      burstKind: "hitspark",
      burstMag: 2,
    });
  }
  // 点火帧 impact: legendary-grade beat on EVERY breath (manual
  // or CD loop), but never a banner / slow-mo per breath.
  s.soundQueue.push({
    t: DRAGON_IGNITE_T,
    snd: "explosion",
    feel: "dragonBreath",
    feelX: DRAGON_MAW_X + 190,
    feelY: ROAD_Y - 30,
    feelColor: SKILL_FEEL_COLOR[15],
  });
}

export function stepBattle(s: BattleState, rawDt: number) {
  if (s.paused || s.phase !== "fighting") {
    // Still tick down visual effects while paused-ended states settle.
    tickVisuals(s, rawDt);
    return;
  }
  // 打击感 hitstop: freeze the WHOLE simulation for a few real
  // milliseconds on an impact frame. Every clock (monsters, CD
  // loops, wave countdown, level time limit, effects) holds
  // together, so nothing gains or loses against anything else.
  // The shake keeps rendering during the freeze — that is the
  // point of the beat.
  if (s.hitstopT > 0) {
    s.hitstopT = Math.max(0, s.hitstopT - rawDt);
    return;
  }
  let dt = Math.min(rawDt, 0.05) * s.speed;
  // 打击感 slow motion (legendary impacts): uniform dt scale —
  // all clocks slow by the same factor, relative timing and
  // balance unchanged. Consumed in real seconds.
  if (s.slowmoT > 0) {
    s.slowmoT = Math.max(0, s.slowmoT - rawDt);
    dt *= s.slowmoScale;
    if (s.slowmoT <= 0) s.slowmoScale = 1;
  }
  // Shake decays in real time (not slowed dt) so a legendary
  // shake does not linger through the whole slow-mo.
  s.shake = Math.max(0, s.shake - rawDt * 16);
  s.elapsed += dt;
  s.elfAttackT += dt;
  s.petCastT = Math.max(0, s.petCastT - dt);

  // Wave flow (user rule, 2026-12-18): every wave runs on a
  // countdown — when it ends the next wave starts spawning whether
  // or not the previous wave is cleared; survivors stay on the field
  // and later waves pile in on top of them. Clearing everything
  // early only shortens the countdown to a short breather. The
  // battle is won when every wave's monsters are all dead (final
  // wave Boss and its summons included). Training camp has no waves.
  if (!s.training) {
    // Field cap (user rule, 2026-12-18): with too many monsters
    // alive, spawning AND the wave countdown pause until the field
    // thins out — the whole-level time limit below keeps running.
    const aliveCount = s.monsters.reduce((n, m) => n + (m.dead ? 0 : 1), 0);
    const capped = aliveCount >= MAX_FIELD_MONSTERS;
    if (capped && !s.spawnPaused) {
      say(s, `场上怪物太多了（${aliveCount} 只），暂停出怪和波次倒计时，先清怪！`);
    } else if (!capped && s.spawnPaused) {
      say(s, "怪物减少了，继续出怪");
    }
    s.spawnPaused = capped;
    // Spawn whatever is queued (entries carry their own wave).
    if (!capped && s.queue.length) {
      s.spawnTimer -= dt;
      if (s.spawnTimer <= 0) {
        const next = s.queue.shift();
        if (next) spawnMonster(s, next.type, undefined, false, next.wave);
        s.spawnTimer = s.mods.spawnInterval * 0.6;
      }
    }
    // Held-waves accounting: earliest uncleared wave - 1. When it
    // rises, 波次回复 (lottery) patches the tower per newly held wave.
    const held = heldWaves(s);
    if (held > s.wavesCleared) {
      const newlyHeld = held - s.wavesCleared;
      s.wavesCleared = held;
      const waveHealPct = s.lottery.waveHealPct + s.gems.waveHealPct;
      if (waveHealPct > 0 && s.towerHp < s.towerMax) {
        const heal = Math.round(s.towerMax * waveHealPct) * newlyHeld;
        s.towerHp = Math.min(s.towerMax, s.towerHp + heal);
        addFloat(s, TOWER_X + 30, 205, `+${heal}`, "#4ade80");
      }
    }
    if (s.wave >= s.totalWaves) {
      // Final wave is out: win once nothing of any wave remains.
      if (held >= s.totalWaves && s.queue.length === 0) {
        s.phase = "won";
        s.fx.push("victory");
      }
    } else if (!capped) {
      // Field fully clear before the countdown ends: shorten the
      // wait to a breather instead of idling out the full countdown.
      const fieldClear = s.queue.length === 0 && s.monsters.every((m) => m.dead);
      if (fieldClear && s.waveTimer > WAVE_CLEAR_REST_SECONDS) {
        s.waveTimer = WAVE_CLEAR_REST_SECONDS;
        // No seconds in the banner: it is a static message and
        // would freeze at the rest length while the real countdown
        // keeps ticking. The top WAVE plaque (hud.nextWaveIn, from
        // s.waveTimer) is the single live countdown readout.
        say(s, `第 ${s.wave} 波守住了！`);
      }
      s.waveTimer -= dt;
      if (s.waveTimer <= 0) {
        const survivors = s.monsters.some((m) => !m.dead) || s.queue.length > 0;
        s.wave++;
        for (const type of s.waves[s.wave - 1] ?? []) s.queue.push({ type, wave: s.wave });
        s.waveTimer = waveIntervalSeconds(s.levelId);
        s.spawnTimer = Math.min(s.spawnTimer, 0.3);
        if (s.wave >= s.totalWaves) {
          say(s, `⚠️ 第 ${s.wave} 波 · Boss 波来了！骨龙 Boss 只在这一波出现`);
          s.fx.push("explosion");
        } else {
          say(s, survivors ? `第 ${s.wave} 波来了！上一波还没清完，顶住！` : `第 ${s.wave} 波来了！`);
        }
      }
    }
    // Level time limit (user rule, 2026-12-18): levels 75-125 cap
    // at 3500 s total, levels past 125 at 1500 s — running out of
    // time loses the battle, settled by waves held like any other
    // loss. This clock never pauses for the field cap.
    if (s.phase === "fighting" && s.timeLimit !== null && s.elapsed >= s.timeLimit) {
      s.phase = "lost";
      s.timedOut = true;
      s.fx.push("defeat");
      say(s, s.worldBoss ? "⏰ 90 秒到！本场伤害结算中" : "⏰ 超时了！本关挑战失败");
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
      loop.t = castSkillAt(s, loop.id, loop.x, loop.y, true, loop.demonUid, loop.factor) ? loop.dur : 1.5;
    }
  }

  // 古龙吐息 resident dragon: queued breaths (manual casts + every
  // matured CD loop of the card) start strictly one at a time on
  // the single dragon. Runs after the loop pass so a loop that
  // matured this tick breathes this tick.
  if (s.dragon && s.dragon.breathQueue.length && s.elapsed >= s.dragon.nextBreathAt) {
    const breath = s.dragon.breathQueue.shift();
    if (breath) startDragonBreath(s, breath.mul, breath.manual);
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
          damageMonster(s, m, (m.dark ? (SKILL_NUMBERS[14]?.darkDmg ?? 6400) : (SKILL_NUMBERS[14]?.dmg ?? 4400)) * j.mul, "#fef9c3", {
            eliteMul: SKILL_NUMBERS[14]?.eliteMul,
          });
      }
      // the impact belongs to THIS frame — the planting — not to
      // the cast 0.71 s earlier (timing audit, 2026-12-13)
      impact(s, legendaryFeelKind(j.auto), W / 2, ROAD_Y, SKILL_FEEL_COLOR[14] ?? "#fde68a");
      s.fx.push("explosion");
    }
  }

  // 陨星坠落 impacts: each rock lands on its own frame
  // (METEOR_FALLS, 0.82–1.06 s, 0.06 s apart). That landing
  // strikes the monsters nearest its impact point — across the
  // five landings the FULL-SCREEN damage still reaches every
  // monster on the field (flyers included) exactly once: the
  // shared `struck` set bars repeats, and the last rock sweeps
  // any remainder (a monster that crossed into an already-fired
  // stretch, or spawned mid-rain). Its lava pool forms at its
  // own point on the same frame, with its own explosion sound
  // and shake — nothing a frame before its rock arrives.
  if (s.meteorQueue.length) {
    for (const q of s.meteorQueue) q.t -= dt;
    // A long frame can step over two landings: fire them in
    // landing order (most overdue first), not queue order.
    const fired = s.meteorQueue.filter((q) => q.t <= 0).sort((a, b) => a.t - b.t);
    s.meteorQueue = s.meteorQueue.filter((q) => q.t > 0);
    for (const q of fired) {
      const firstOfCast = q.struck.size === 0;
      const castFired = fired.filter((o) => o.struck === q.struck);
      const isLastOfCast =
        !s.meteorQueue.some((o) => o.struck === q.struck) && q === castFired[castFired.length - 1];
      for (const m of s.monsters) {
        if (m.dead || m.banishedT > 0 || q.struck.has(m.uid)) continue;
        if (!isLastOfCast) {
          const nearest = METEOR_IMPACT_XS.reduce(
            (best, cx) => (Math.abs(m.x - cx) < Math.abs(m.x - best) ? cx : best),
            METEOR_IMPACT_XS[0] ?? q.x,
          );
          if (nearest !== q.x) continue;
        }
        q.struck.add(m.uid);
        damageMonster(s, m, (SKILL_NUMBERS[13]?.dmg ?? 10400) * q.mul, "#e0a05c", {
          pctMaxHp: q.pct,
          shieldMul: SKILL_NUMBERS[13]?.shieldMul,
          element: "fire",
        });
      }
      s.zones.push({ kind: "burn", x: q.x, y: GROUND_Y, r: 88 * q.rangeMul, t: 4, dur: 4, dps: (SKILL_NUMBERS[13]?.zoneDps ?? 1200) * q.mul, tickAcc: 0 });
      // 打击感： first rock = the legendary beat, last rock = a
      // heavy advanced-grade beat, middle rocks shake + ring
      // only (no repeated hitstop/slow-mo per rock).
      if (firstOfCast) impact(s, legendaryFeelKind(q.auto), q.x, GROUND_Y, SKILL_FEEL_COLOR[13] ?? "#fb923c");
      else if (isLastOfCast) impact(s, "advanced", q.x, GROUND_Y, SKILL_FEEL_COLOR[13] ?? "#fb923c");
      else {
        s.shake = Math.max(s.shake, 6);
        addEffect(s, "impactring", q.x, GROUND_Y, 190, 0, 0.45, "#fb923c");
      }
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
    for (const q of fired) {
      const m = s.monsters.find((mm) => mm.uid === q.uid);
      if (!m || m.dead || m.banishedT > 0) continue;
      addEffect(s, "doomburst", m.x, m.y, q.rk, 0, 1.0, "#bfdbfe");
      damageMonster(s, m, q.dmg, "#e9d5ff", { pctMaxHp: q.pct, eliteMul: q.eliteMul });
      // 打击感： the legendary beat fires on the FIRST monster the
      // arrow actually strikes — slow-mo stretches the rest of
      // the pass. No dim / white flash / vignette for this card,
      // ever (user rule); weight comes from charge + banner +
      // shockwave + slow-mo + sound.
      if (q.feel && !q.feel.done) {
        q.feel.done = true;
        impact(s, legendaryFeelKind(q.auto), m.x, GROUND_Y, SKILL_FEEL_COLOR[16] ?? "#bfdbfe");
      }
    }
  }

  // Deferred launch beats (soundQueue): each entry fires on the
  // frame its visual moment happens — a pierce arrow's release —
  // so the shot sound and its small shake land with the arrow,
  // staggered per arrow, not all at cast time.
  if (s.soundQueue.length) {
    for (const q of s.soundQueue) q.t -= dt;
    const fired = s.soundQueue.filter((q) => q.t <= 0);
    s.soundQueue = s.soundQueue.filter((q) => q.t > 0);
    for (const q of fired) {
      s.fx.push(q.snd);
      if (q.shake) s.shake = Math.max(s.shake, q.shake);
      if (q.feel) impact(s, q.feel, q.feelX ?? W / 2, q.feelY ?? ROAD_Y, q.feelColor ?? "#fff");
    }
  }

  // Timing audit #2 — deferred per-monster hits: each entry fires
  // on the frame its card's visual reaches that monster (pierce /
  // doom-style per-x arrival, chain-lightning per-hop arrival with
  // the next bolt drawn HERE at the previous hop's landing frame,
  // dragon-breath front arrival, holy-chain binding frame, wind
  // front arrival). A monster that died or was banished before
  // the visual arrived is passed through untouched.
  if (s.hitQueue.length) {
    for (const q of s.hitQueue) q.t -= dt;
    const fired = s.hitQueue.filter((q) => q.t <= 0);
    s.hitQueue = s.hitQueue.filter((q) => q.t > 0);
    for (const q of fired) {
      const m = s.monsters.find((mm) => mm.uid === q.uid);
      if (!m || m.dead || m.banishedT > 0) continue;
      if (q.shred) shredResist(m, q.shred, q.shredDur ?? 6);
      if (q.ctrlKind && q.ctrlDur) applyControl(s, m, q.ctrlKind, q.ctrlDur);
      if (q.ctrlKind2 && q.ctrlDur2) applyControl(s, m, q.ctrlKind2, q.ctrlDur2);
      if (q.dmg > 0 || q.pctMaxHp) {
        damageMonster(s, m, q.dmg, q.color, { pctMaxHp: q.pctMaxHp, eliteMul: q.eliteMul, shieldMul: q.shieldMul, element: q.element });
      }
      if (q.burnDps) {
        m.burnDps = Math.max(m.burnDps, q.burnDps);
        m.burnTime = Math.max(m.burnTime, q.burnTime ?? 3);
      }
      if (q.knockback && !m.stationary) m.x = Math.min(SPAWN_X, m.x + q.knockback * (1 + s.gems.knockback));
      if (q.vulnPct) {
        m.vulnPct = Math.max(m.vulnPct, q.vulnPct);
        m.vulnT = Math.max(m.vulnT, q.vulnDur ?? 6);
      }
      if (q.burstKind) addEffect(s, q.burstKind, m.x, m.y, q.burstMag ?? 0, 0, 0.3, q.color);
      if (q.feel) impact(s, q.feel, m.x, Math.min(m.y + m.r, GROUND_Y), q.feelColor ?? q.color);
      // Chain lightning: this hop has landed — only NOW is the
      // next hop's bolt drawn, from this monster's live position
      // to the next target's live position.
      if (q.chainId !== undefined && q.hop !== undefined) {
        const hop = q.hop;
        const nextEntry = s.hitQueue.find((h) => h.chainId === q.chainId && h.hop === hop + 1);
        const nm = nextEntry ? s.monsters.find((mm) => mm.uid === nextEntry.uid) : undefined;
        if (nextEntry && nm && !nm.dead && nm.banishedT <= 0) {
          addEffect(s, "lightning", m.x, m.y, nm.x, nm.y, q.boltDur ?? 0.8, "#a78bfa", q.boltMag);
        }
      }
    }
  }

  // Timing audit #2 — deferred area blasts: resolved against the
  // monsters standing in the area on the LANDING frame (fireball /
  // arcfire flight end, ice-cone fall end), freeze / burn / sound
  // included. Cones of one cast share a group so an overlapped
  // monster is hit once, as the old cast-time hitSet deduped it.
  if (s.blastQueue.length) {
    for (const b of s.blastQueue) b.t -= dt;
    const fired = s.blastQueue.filter((b) => b.t <= 0);
    s.blastQueue = s.blastQueue.filter((b) => b.t > 0);
    const groupHits = new Map<number, Set<number>>();
    const sounds = new Set<string>();
    for (const b of fired) {
      for (const m of monstersIn(s, b.x, b.y, b.r)) {
        if (b.group !== undefined) {
          let set = groupHits.get(b.group);
          if (!set) {
            set = new Set();
            groupHits.set(b.group, set);
          }
          if (set.has(m.uid)) continue;
          set.add(m.uid);
        }
        damageMonster(s, m, b.dmg, b.color, { shieldMul: b.shieldMul, pctMaxHp: b.pctMaxHp, element: b.element });
        if (b.freezeDur) applyControl(s, m, "freeze", b.freezeDur);
        if (b.burnDps) {
          m.burnDps = Math.max(m.burnDps, b.burnDps);
          m.burnTime = Math.max(m.burnTime, b.burnTime ?? 3);
        }
      }
      if (b.sound) sounds.add(b.sound);
      if (b.shake) s.shake = Math.max(s.shake, b.shake);
      if (b.feel) impact(s, b.feel, b.x, b.y, b.color);
      // 小火球 3★+ 落地燃烧： the burning patch forms on the
      // landing frame, where the ball burst.
      if (b.spawnZone) {
        s.zones.push({
          kind: b.spawnZone.kind,
          x: b.x,
          y: b.y,
          r: b.spawnZone.r,
          t: b.spawnZone.dur,
          dur: b.spawnZone.dur,
          dps: b.spawnZone.dps,
          tickAcc: 0,
          armT: 0,
          star: b.spawnZone.star,
        });
      }
    }
    for (const snd of sounds) s.fx.push(snd);
  }

  // Timing audit #2 — 时间停滞 activation: the field freezes only
  // when the great clock has slammed into place (TIMESTOP_FORM_T
  // after the cast), shred included.
  if (s.timeStopQueue.length) {
    for (const q of s.timeStopQueue) q.t -= dt;
    const fired = s.timeStopQueue.filter((q) => q.t <= 0);
    s.timeStopQueue = s.timeStopQueue.filter((q) => q.t > 0);
    for (const q of fired) {
      s.timeStop = Math.max(s.timeStop, q.dur);
      s.timeStopMax = q.dur;
      for (const m of s.monsters) if (!m.dead) shredResist(m, q.shred, 8);
      // Clock-slam frame = the legendary impact beat.
      impact(s, legendaryFeelKind(q.auto), W / 2, ROAD_Y, SKILL_FEEL_COLOR[9] ?? "#7dd3fc");
      for (const m of s.monsters) if (!m.dead && m.banishedT <= 0) flinch(m, 5);
    }
  }

  // Timing audit #2 — 世界树根须 activation: the binding starts
  // only once the roots at every monster's feet have grown in
  // (WORLDROOT_GROW_T after the cast), shred included.
  if (s.worldRootQueue.length) {
    for (const q of s.worldRootQueue) q.t -= dt;
    const fired = s.worldRootQueue.filter((q) => q.t <= 0);
    s.worldRootQueue = s.worldRootQueue.filter((q) => q.t > 0);
    for (const q of fired) {
      s.worldRoot = Math.max(s.worldRoot, q.dur);
      for (const m of s.monsters) {
        if (m.dead) continue;
        shredResist(m, q.shred, 8);
      }
      // Roots fully grown = the legendary impact beat.
      impact(s, legendaryFeelKind(q.auto), W / 2, ROAD_Y, SKILL_FEEL_COLOR[10] ?? "#86efac");
      for (const m of s.monsters) if (!m.dead && m.banishedT <= 0) flinch(m, 5);
    }
  }

  // Global control timers
  s.timeStop = Math.max(0, s.timeStop - dt);
  s.worldRoot = Math.max(0, s.worldRoot - dt);
  s.worldRootWarmup = Math.max(0, s.worldRootWarmup - dt);
  s.towerFlash = Math.max(0, s.towerFlash - dt);
  // 高塔回复 (lottery + gem): slow steady patch, capped at max.
  const regenPct = s.lottery.towerRegenPct + s.gems.towerRegenPct;
  if (regenPct > 0 && s.towerHp > 0 && s.towerHp < s.towerMax) {
    s.towerHp = Math.min(s.towerMax, s.towerHp + s.towerMax * regenPct * dt);
  }
  s.messageT = Math.max(0, s.messageT - dt);

  // Normal card timer: the pile keeps drawing on its interval no
  // matter what. The hand cap is the player's current limit (base
  // 6, up to 10 via 抽奖「手牌上限」; s.lottery.handLimit) — a card
  // drawn into a full hand is DISCARDED on the spot: not stored, no
  // particles, and it never merges with the hand (错过就没了）. A
  // card drawn into a
  // non-full hand joins it and 三张立刻合成： mergeHand runs right
  // away and loops so chain merges resolve in the same tick.
  // Training camp never deals: the hand is the fixed 6 cards x 1-4
  // stars set, replenished in place on cast.
  if (!s.training) s.normalTimer -= dt;
  if (!s.training && s.normalTimer <= 0) {
    s.normalTimer = NORMAL_CARD_INTERVAL / (1 + s.lottery.drawSpeed);
    const drawnId = s.nextNormalId;
    s.nextNormalId = NORMAL_CARDS[Math.floor(Math.random() * NORMAL_CARDS.length)]!.id;
    const handLimit = s.lottery.handLimit;
    if (s.hand.length < handLimit) {
      const drawn = { uid: nextUid(), id: drawnId, star: 1 };
      s.hand.push(drawn);
      gainNormalCardParticles(s, drawn.id);
      s.fx.push("cardDraw");
      const merged = mergeHand(s);
      if (!merged && s.hand.length >= handLimit) {
        say(s, `手牌已满（${handLimit} 张），右下角继续抽，抽到的直接丢弃`);
      }
    } else {
      say(s, `手牌已满，「${normalById(drawnId).name}」抽到直接丢弃`);
    }
  }

  // Elf auto attack. Walk-out entrance gate (2026-12-22): she does
  // not shoot while still coming through the door — the cooldown
  // drains normally but is held a hair above zero until she is in
  // place, so the first shot leaves right after she plants her
  // staff. Monsters, waves and tower damage run on their usual
  // clocks throughout; only her trigger waits.
  s.attackCool -= dt;
  if (s.elapsed < ENTRANCE_HERO_IN_PLACE_T) {
    s.attackCool = Math.max(s.attackCool, 0.04);
  }
  if (s.attackCool <= 0) {
    fireWeapon(s);
    s.attackCool = s.weapon.rate / (1 + s.lottery.attackSpeed + s.clothing.attackSpeed);
  }

  // Zones
  for (const z of s.zones) {
    z.t -= dt;
    // Timing audit #2: a forming zone (armT counting down) deals
    // nothing yet — its dps ticks and poison stacking only start
    // once the visual has formed (ZONE_FORM_T at creation).
    const wasForming = !!z.armT && z.armT > 0;
    if (wasForming) z.armT = Math.max(0, (z.armT ?? 0) - dt);
    const armed = !z.armT || z.armT <= 0;
    // 打击感： the frame the zone finishes forming is its contact
    // beat — shockwave + shake + hitstop + tier sound, and every
    // monster caught inside flinches (control cards confirm too).
    if (wasForming && armed && z.feel) {
      impact(s, z.feel, z.x, GROUND_Y, z.feelColor ?? "#fff");
      for (const m of monstersIn(s, z.x, z.y, z.r)) flinch(m, 4.5);
    }
    if (z.kind === "trap") {
      const trigger = s.monsters.find((m) => !m.dead && Math.hypot(m.x - z.x, m.y - z.y) <= z.r);
      if (trigger) {
        z.t = 0;
        addEffect(s, "frostburst", z.x, z.y, 2, 0, 1.1, "#7dd3fc");
        for (const m of monstersIn(s, z.x, z.y, 95)) {
          applyControl(s, m, "freeze", SKILL_NUMBERS[2]?.ctrl ?? 1.2);
          shredResist(m, SKILL_NUMBERS[2]?.shred ?? 20, 6);
          damageMonster(s, m, SKILL_NUMBERS[2]?.dmg ?? 2200, "#cffafe", { element: "ice" });
        }
        s.fx.push("freeze");
      }
      continue;
    }
    if (!armed) {
      // still forming — no stacking, no ticks (the trap branch
      // above is a legacy kind no card creates any more)
      continue;
    }
    if (z.kind === "arrowrain") {
      // Per-arrow damage on the landing frame (2026-12-14 rework):
      // arrow i launches at FIRST + i×INTERVAL and lands FLIGHT
      // later — the exact schedule draw.ts flies. tickAcc counts
      // how many arrows have landed; each landing deals
      // dps × INTERVAL (plus the % max-HP share) to the zone, so a
      // monster is only ever hurt by an arrow that has arrived.
      const age = z.dur - z.t;
      let landed = Math.floor(z.tickAcc);
      while (
        ARROWRAIN_FIRST_LAUNCH_T + landed * ARROWRAIN_INTERVAL_T + ARROWRAIN_FLIGHT_T <= age &&
        ARROWRAIN_FIRST_LAUNCH_T + landed * ARROWRAIN_INTERVAL_T + ARROWRAIN_FLIGHT_T <= z.dur
      ) {
        for (const m of monstersIn(s, z.x, z.y, z.r))
          damageMonster(s, m, z.dps * ARROWRAIN_INTERVAL_T, "#c4b5fd", { dot: true, ...(z.pct ? { pctMaxHp: z.pct * ARROWRAIN_INTERVAL_T } : {}) });
        // 打击感： first arrow to land = the advanced beat; later
        // arrows just spark where they stick into the road.
        if (landed === 0) impact(s, "advancedSoft", z.x, GROUND_Y, SKILL_FEEL_COLOR[7] ?? "#c4b5fd");
        else addEffect(s, "hitspark", z.x + ((landed * 53) % 150) - 75, GROUND_Y - 4, 0, 0, 0.2, "#c4b5fd", 1);
        landed++;
      }
      z.tickAcc = landed;
    } else if (z.kind === "poison") {
      // 毒雾叠毒： standing in the cloud adds a stack every
      // stackInterval (2★ faster; max 5); the damage ticks
      // per-monster from its stack count, and lingers after leaving.
      // 4★ 全屏满层： the frame the fog arms, everyone on the field
      // is already at max stacks.
      if (z.burstStacks) {
        for (const m of monstersIn(s, z.x, z.y, z.r)) {
          m.poisonStacks = Math.max(m.poisonStacks, z.burstStacks);
          m.poisonDps = Math.max(m.poisonDps, z.dps);
          m.poisonT = 4;
          addFloat(s, m.x, m.y - m.r - 22, "满层中毒", "#bef264");
        }
        z.burstStacks = undefined;
      }
      const interval = z.stackInterval ?? 0.5;
      z.tickAcc += dt;
      while (z.tickAcc >= interval) {
        z.tickAcc -= interval;
        for (const m of monstersIn(s, z.x, z.y, z.r)) {
          m.poisonStacks = Math.min(5, m.poisonStacks + 1);
          m.poisonDps = Math.max(m.poisonDps, z.dps);
          m.poisonT = 4;
        }
      }
    } else if (z.kind === "thorn") {
      // 藤蔓毒刺： ground thorns — spike damage ticks twice a
      // second to ground monsters standing on them (flyers pass
      // over untouched); 3★+ the thorns also stack poison on the
      // same cadence. The slow lives in the zone-influence pass.
      z.tickAcc += dt;
      while (z.tickAcc >= 0.5) {
        z.tickAcc -= 0.5;
        for (const m of monstersIn(s, z.x, z.y, z.r)) {
          if (m.fly) continue;
          damageMonster(s, m, z.dps * 0.5, "#a3e635", { dot: true });
          if (z.poisonDps && !m.dead) {
            m.poisonStacks = Math.min(5, m.poisonStacks + 1);
            m.poisonDps = Math.max(m.poisonDps, z.poisonDps);
            m.poisonT = 4;
          }
        }
      }
    } else if (z.dps > 0) {
      z.tickAcc += dt;
      while (z.tickAcc >= 0.5) {
        z.tickAcc -= 0.5;
        // 月光藤蔓 ticks everything inside its cage column, flyers
        // included; 小火球's burning patch is ground fire (ground
        // monsters only); other dps zones keep the circle test.
        const tickTargets =
          z.kind === "vinecage"
            ? s.monsters.filter((m) => !m.dead && m.banishedT <= 0 && inVineCage(z, m))
            : monstersIn(s, z.x, z.y, z.r).filter((m) => z.kind !== "firepatch" || !m.fly);
        for (const m of tickTargets)
          damageMonster(s, m, z.dps * 0.5, z.kind === "firepatch" ? "#fb923c" : "#bef264", { dot: true, ...(z.element ? { element: z.element } : {}), ...(z.pct ? { pctMaxHp: z.pct * 0.5 } : {}) });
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
    // 自转角逐帧累加：吐出快转、停留稳转、拉回反转。spin 出生时
    // 只是随机初相位，此前从不累加，旧绘制层靠额外加时间项才转，
    // 卡通层直接 rotate(spin) 后齿轮就不转了——累加收回引擎，
    // 所有绘制层读到的都是同一个真实角度，换阶段也不跳变。
    gear.spin += dt * (gear.phase === "stay" ? 2.4 : gear.phase === "rise" ? -7 : 7);
    if (gear.phase === "drop") {
      const f = Math.min(1, gear.t / GEAR_DROP_T);
      // a true projectile spit: uniform horizontal travel, vertical
      // travel on the chord plus the gravity bulge toward the sky —
      // the gear leaves the mouth on its launch tangent and steepens
      // into its ground slot (mirrors draw.ts projArc)
      gear.x = gear.groupX + (gear.restX - gear.groupX) * f;
      gear.y = gear.mouthY + (gear.restY - gear.mouthY) * f - 4 * 18 * f * (1 - f);
      if (f >= 1) {
        gear.phase = "stay";
        gear.t = 0;
        addEffect(s, "frostburst", gear.x, gear.groundY, 2, 0, 1.1, "#7dd3fc");
        for (const m of monstersIn(s, gear.x, gear.groundY, gear.contactR + 16)) {
          damageMonster(s, m, gear.dmg, "#cffafe", { element: "ice" });
        }
        s.fx.push("freeze");
        // Gear slam frame = the advanced impact beat.
        impact(s, "advanced", gear.x, gear.groundY, SKILL_FEEL_COLOR[2] ?? "#7dd3fc");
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
      gear.y = gear.restY + (gear.mouthY - gear.restY) * f - 4 * 18 * f * (1 - f);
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

  // 疾风波 4★ tornadoes: each funnel touches down after its delay
  // and travels rightward across the whole road (~640 u/s). Every
  // monster it reaches takes the gust damage once per funnel and
  // is knocked back; with a probability it is caught, lifted and
  // thrown back toward the spawn side (lift fields, monster pass).
  // Elites resist the catch more, Bosses most; a control-immune
  // Boss is only gusted. Dummies can be caught too, so the throw
  // can be watched in the training camp.
  for (const tor of s.tornadoes) {
    if (tor.delay > 0) {
      tor.delay -= dt;
      continue;
    }
    tor.x += 640 * dt;
    tor.spin += dt * 14;
    for (const m of s.monsters) {
      if (m.dead || m.banishedT > 0 || tor.hitUids.has(m.uid)) continue;
      if (Math.abs(m.x - tor.x) > 58 + m.r * 0.4) continue;
      tor.hitUids.add(m.uid);
      damageMonster(s, m, tor.dmg, "#ccfbf1", { element: "wind" });
      if (!tor.feelDone) {
        tor.feelDone = true;
        impact(s, "normal4", tor.x, ROAD_Y, "#5eead4");
      }
      if (m.dead) continue;
      const catchChance = m.ctrlImmune || m.stationary
        ? 0
        : (m.tier === "Boss" ? 0.14 : m.tier === "精英" ? 0.32 : 0.48) * (1 - effCtrlResist(m));
      if (Math.random() < catchChance) {
        m.liftDur = 0.85;
        m.liftT = m.liftDur;
        m.liftFromX = m.x;
        m.liftToX = Math.min(SPAWN_X, m.x + 270);
        m.liftBaseY = m.fly ? ROAD_Y - 100 : ROAD_Y - 28;
        addFloat(s, m.x, m.y - m.r - 26, "卷起！", "#99f6e4");
      } else if (!m.ctrlImmune && !m.stationary) {
        m.x = Math.min(SPAWN_X, m.x + 95 * (1 + s.gems.knockback) * (1 - effCtrlResist(m)));
      }
    }
  }
  s.tornadoes = s.tornadoes.filter((tor) => tor.delay > 0 || tor.x < W + 160);

  // Monsters
  for (const m of s.monsters) {
    if (m.dead) continue;
    m.hitFlash = Math.max(0, m.hitFlash - dt);
    // 打击感 flinch decay (visual only).
    m.hitSquashT = Math.max(0, m.hitSquashT - dt);
    if (m.hitKick > 0) m.hitKick = Math.max(0, m.hitKick - dt * 55);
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
        damageMonster(s, m, m.banishDmg, "#fca5a5", { pctMaxHp: m.banishPct, element: "fire" });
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
        // Chains bite = the legendary contact beat.
        impact(s, legendaryFeelKind(m.banishAuto), m.x, GROUND_Y, SKILL_FEEL_COLOR[12] ?? "#f87171");
        flinch(m, 6);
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
        addEffect(s, "impactring", m.banishGateX, GROUND_Y, 150, 0, 0.42, "#f87171");
        addFloat(s, m.x, m.y - 34, "吞入地狱！", "#f87171");
      }
      continue;
    }
    // Tornado lift （疾风波 4★ 卷起后抛）: carried on a high arc
    // from liftFromX to liftToX; cannot move or attack mid-flight
    // (the movement/attack gate below reads liftT), lands back on
    // its lane height. Runs for dummies too so training can watch.
    if (m.liftT > 0) {
      m.liftT -= dt;
      const p = 1 - Math.max(0, m.liftT) / Math.max(0.01, m.liftDur);
      const ease = p * p * (3 - 2 * p);
      m.x = m.liftFromX + (m.liftToX - m.liftFromX) * ease;
      m.y = m.liftBaseY - Math.sin(p * Math.PI) * 118;
      if (m.liftT <= 0) {
        m.liftT = 0;
        m.x = m.liftToX;
        m.y = m.liftBaseY;
        addEffect(s, "burst", m.x, m.y + 16, 0, 0, 0.3, "#99f6e4");
      }
    }
    // Vulnerability timer （月蚀增伤）.
    if (m.vulnT > 0) {
      m.vulnT -= dt;
      if (m.vulnT <= 0) m.vulnPct = 0;
    }
    // 麒麟易伤 timer.
    if (m.petVulnT > 0) {
      m.petVulnT -= dt;
      if (m.petVulnT <= 0) m.petVulnPct = 0;
    }
    // 燃烧 reaction burn: clean-settlement ticks, batched twice a
    // second with a small float so the burn reads as damage dealt.
    if (m.reactionBurnT > 0) {
      m.reactionBurnT -= dt;
      m.reactionBurnAcc += dt;
      while (m.reactionBurnAcc >= 0.5) {
        m.reactionBurnAcc -= 0.5;
        const dealt = damageMonster(s, m, m.reactionBurnDps * 0.5, "#ff6b6b", { reaction: true, dot: true });
        if (dealt > 0) addFloat(s, m.x, m.y - m.r - 20, `🔥 -${formatCombatNumber(dealt)}`, "#ff8787");
        if (m.dead) break;
      }
      if (m.reactionBurnT <= 0) {
        m.reactionBurnDps = 0;
        m.reactionBurnAcc = 0;
      }
      if (m.dead) continue;
    }
    // Stacking poison ticks from the monster's own stack count,
    // batched twice a second so the floats stay readable.
    if (m.poisonT > 0 && m.poisonStacks > 0) {
      m.poisonT -= dt;
      m.poisonAcc += dt;
      while (m.poisonAcc >= 0.5) {
        m.poisonAcc -= 0.5;
        damageMonster(s, m, m.poisonStacks * m.poisonDps * 0.5, "#bef264", { dot: true });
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
    // summonCool ticks only while the monster could actually
    // summon (see the Summons gate below): hard control and
    // 时间停滞 hold the summon clock instead of letting it fire
    // the instant control ends.
    if (m.slowTime > 0) {
      m.slowTime -= dt;
      if (m.slowTime <= 0) m.slowFactor = 1;
    }
    if (m.burnTime > 0) {
      m.burnTime -= dt;
      damageMonster(s, m, m.burnDps * dt, "#e0a05c", { dot: true });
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
        damageMonster(s, m, (400 + s.levelId * 20 + s.wave * 48) * 0.5, "#a5f3fc", { ctrl: true });
        if (m.dead) break;
      }
      if (m.dead) continue;
    }
    // World-root binding clock: runs for dummies too (it is the
    // VISUAL growth of the roots at this monster's feet; the root
    // itself is applied in the zone-influence pass below).
    if ((s.worldRoot > 0 || s.worldRootWarmup > 0) && !m.ctrlImmune) {
      m.rootBindT = Math.min(0.45, m.rootBindT + dt);
    } else if (m.rootBindT > 0) {
      m.rootBindT = Math.max(0, m.rootBindT - dt * 2.2);
    }
    // Moonlight-vine cage clock (visual growth of the per-monster
    // cage; runs for dummies too, and during the zone's arm time so
    // the cage finishes growing exactly when binding starts).
    if (m.banishedT <= 0 && s.zones.some((z) => z.kind === "vinecage" && inVineCage(z, m))) {
      m.vineBindT = Math.min(0.7, m.vineBindT + dt);
    } else if (m.vineBindT > 0) {
      m.vineBindT = Math.max(0, m.vineBindT - dt * 2.2);
    }
    // Training dummies never move, attack or summon.
    if (m.dummy) continue;

    // Zone influence
    let slow = m.slowFactor;
    m.silenced = false;
    m.inMist = false;
    for (const z of s.zones) {
      // Timing audit #2: a still-forming zone exerts no influence
      // (no vine root / mist slow / eclipse vulnerability) until
      // its visual has formed — see Zone.armT.
      if (z.armT && z.armT > 0) continue;
      // 月光藤蔓 tests its cage column (flyers inside it are bound);
      // every other zone keeps the ground-circle test.
      const inZone =
        z.kind === "vinecage" ? inVineCage(z, m) : Math.hypot(m.x - z.x, m.y - z.y) <= z.r + m.r * 0.4;
      if (!inZone) continue;
      if (z.kind === "thorn") {
        // 藤蔓毒刺 3★+: the thorn bed drags at ground monsters'
        // feet (flyers pass over it untouched).
        if (!m.fly && z.slowFactor) slow = Math.min(slow, z.slowFactor);
      } else if (z.kind === "vine" || z.kind === "vinecage") {
        slow = Math.min(slow, 1 - 0.55 * (z.factor ?? 1));
        // Ground melee are rooted crossing the vines; a FLYER caught
        // in the 月光藤蔓 cage is rooted whatever its kind (the vines
        // reach up and hold it — banshee included), while ground
        // ranged units keep the old slow-only rule.
        if ((m.kind === "近战" || (z.kind === "vinecage" && m.fly)) && !m.ctrlImmune)
          m.root = Math.max(m.root, 0.15);
        shredResist(m, (SKILL_NUMBERS[1]?.shred ?? 15) * (z.factor ?? 1), 0.6);
      } else if (z.kind === "mist") {
        slow = Math.min(slow, 1 - 0.3 * (z.factor ?? 1));
        m.inMist = true;
      } else if (z.kind === "eclipse") {
        // 月蚀领域 C 月蚀增伤： monsters inside take amplified card
        // damage (refreshed while they stand in the zone).
        m.vulnPct = Math.max(m.vulnPct, (SKILL_NUMBERS[11]?.vuln ?? 0.3) * (z.factor ?? 1));
        m.vulnT = Math.max(m.vulnT, 0.7);
        slow = Math.min(slow, 1 - 0.15 * (z.factor ?? 1));
      }
    }
    if (s.worldRoot > 0 && !m.ctrlImmune) m.root = Math.max(m.root, 0.1);
    // 减速效果 (lottery + 减速强化 gem): every slow bites deeper,
    // floored so a slowed monster still crawls.
    const slowPotency = s.lottery.slowPotency + s.gems.slowPotency;
    if (slow < 1 && slowPotency > 0) {
      slow = Math.max(0.12, 1 - (1 - slow) * (1 + slowPotency));
    }
    let speedMul = slow;
    if (m.freeze > 0 || m.root > 0 || m.stun > 0 || m.liftT > 0) speedMul = 0;
    // 星渊魔君站桩远程：攻击时钟在硬控期间照常走（控制链只能拖住
    // 发射、不能把它的攻击节奏整体推迟），控制一结束星核弹立刻
    // 出膛——满配控制链下高塔也要持续承压。
    if (m.stationary && !m.silenced) m.attackCool -= dt;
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
      m.liftT <= 0 &&
      (speedMul > 0 || m.kind === "远程") &&
      !(s.timeStop > 0 && m.tier !== "Boss")
    ) {
      // In range: attack the tower. A hard-controlled monster can
      // neither move nor attack — that is the whole point of a
      // control chain (ranged monsters included).
      if (!m.silenced) {
        if (!m.stationary) m.attackCool -= dt;
        if (m.attackCool <= 0) {
          m.attackCool = m.tier === "Boss" ? 1.3 : 1.6;
          if (m.kind === "近战" && m.tier !== "Boss") {
            towerDamage(s, m.dmg);
            m.dead = true; // melee monsters disappear after one hit on the tower
            noteMonsterGone(s, m);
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
              kind: m.type === "worldboss" ? "starburst" : m.type === "boss" ? "fire" : m.type === "archer" || m.type === "thrower" ? "arrow" : "blood",
              dead: false,
            });
            if (m.type === "vampire") {
              // Lifesteal heal = 55% of this attack's damage.
              // m.dmg already carries the level log-growth, the
              // difficulty curve and the elite damage tier, so the
              // heal grows with the level instead of staying at a
              // flat 480 (≈480 at level 1, where dmg ≈ 880).
              const heal = Math.min(m.maxHp - m.hp, Math.round(m.dmg * 0.55));
              if (heal > 0) {
                m.hp += heal;
                addFloat(s, m.x, m.y - m.r - 18, `吸血回复 +${formatCombatNumber(heal)}`, "#fda4af");
              }
            }
          }
        }
      }
    }

    // Summons: frozen / rooted / stunned monsters and anything
    // under 时间停滞 cannot summon (the clock above holds too),
    // and the Boss does not summon before it has fully entered
    // the field (whole body inside the right edge).
    const canSummon = !isHardControlled(m) && s.timeStop <= 0 && m.liftT <= 0;
    if (canSummon) m.summonCool -= dt;
    if (canSummon && m.type === "necromancer" && m.summonCool <= 0 && m.x < 920) {
      m.summonCool = 7;
      spawnMonster(s, "skeleton", m.x + 45);
      say(s, "亡灵法师召唤了骷髅士兵");
    }
    const bossFullyEntered = m.x + m.r * 1.3 <= BATTLE_VIEW_X + BATTLE_VIEW_W;
    if (canSummon && m.type === "boss" && m.summonCool <= 0 && bossFullyEntered) {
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
  for (const e of s.effects) {
    // 圣光锁链： the seal stays planted at its ground cast point,
    // but the extending chains track the target's live body — the
    // monster keeps moving until the bind frame roots it, and the
    // chain heads must land on it, not on where it stood at cast.
    if (e.kind === "holychain" && e.targetUid !== undefined) {
      const m = s.monsters.find((mm) => mm.uid === e.targetUid && !mm.dead && mm.banishedT <= 0);
      if (m) {
        e.x2 = m.x;
        e.y2 = m.y;
      }
    }
    // Staggered volleys: the delay burns first, the effect's own
    // clock (and its drawing) starts only when it elapses.
    if (e.delay && e.delay > 0) {
      e.delay -= dt;
      continue;
    }
    e.t -= dt;
  }
  s.effects = s.effects.filter((e) => e.t > 0);
  if (s.legendBanner) {
    s.legendBanner.t -= dt;
    if (s.legendBanner.t <= 0) s.legendBanner = null;
  }
  for (const f of s.floats) {
    f.t -= dt;
    f.y -= (f.kind === "reaction" ? 20 : 34) * dt;
  }
  s.floats = s.floats.filter((f) => f.t > 0);
}

export { SKILL_CARDS, WEAPONS };
