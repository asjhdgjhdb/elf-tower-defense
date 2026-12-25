// Game data for 精灵守塔完整版. All values come from the confirmed design
// record (~/workspace/games/elf-tower-defense/DESIGN.md) and the tuned
// prototype: 16 skill cards, 6 normal cards, 9 weapons, 14 monster types,
// 20 generated levels.

export type CardTarget = "position" | "target" | "line" | "full" | "instant";

export interface SkillCard {
  id: number;
  name: string;
  tier: "高级" | "传说";
  type: "控制" | "伤害";
  cd: number;
  target: CardTarget;
  desc: string;
  icon: string;
}

export const SKILL_CARDS: SkillCard[] = [
  { id: 1, name: "月光藤蔓", tier: "高级", type: "控制", cd: 11, target: "position", desc: "藤蔓破土交织成牢笼困住一片怪物，空中怪物同样被伸高的藤蔓缠住：缠绕减速、持续掉血并削控制抵抗", icon: "🌿" },
  { id: 2, name: "恶魔齿轮", tier: "高级", type: "控制", cd: 12, target: "position", desc: "释放位置上方浮现紫黑恶魔头，吐出锁链相连的冰蓝齿轮砸落地面；齿轮碰到的怪物全部冻结（Boss 也一样），齿轮停留数秒后被锁链拉回恶魔嘴中，沿途再冻一片；恶魔头不会消失，会一直挂在原地待命，冷却一到就再次吐出齿轮；升阶增加齿轮数量与停留时长", icon: "⚙️" },
  { id: 3, name: "圣光锁链", tier: "高级", type: "控制", cd: 13, target: "target", desc: "地面圣光阵法成形后，五条锁链从地面伸出锁住同一只怪不能移动和攻击，并削减它的控制抵抗", icon: "⛓️" },
  { id: 4, name: "迷雾领域", tier: "高级", type: "控制", cd: 14, target: "position", desc: "固定迷雾：怪物减速、远程攻击容易落空，并持续受到水雾侵蚀伤害（持续伤害也能按连锁池触发元素反应）", icon: "🌫️" },
  { id: 5, name: "爆裂火球", tier: "高级", type: "伤害", cd: 9, target: "position", desc: "指定位置爆炸，命中怪物持续燃烧", icon: "🔥" },
  { id: 6, name: "雷电连锁", tier: "高级", type: "伤害", cd: 10, target: "target", desc: "闪电在多只怪之间连锁，并麻痹命中怪物", icon: "⚡" },
  { id: 7, name: "奥术箭雨", tier: "高级", type: "伤害", cd: 13, target: "position", desc: "主角从左侧连射奥术箭，沿抛物线飞入固定区域多段打击，附带百分比生命伤害", icon: "🏹" },
  { id: 8, name: "精灵贯穿箭", tier: "高级", type: "伤害", cd: 11, target: "line", desc: "左侧展开法阵，三支贯穿箭依次拉弓射出，贯穿整排怪物", icon: "➶" },
  { id: 9, name: "时间停滞", tier: "传说", type: "控制", cd: 34, target: "full", desc: "全屏怪物停滞，不能移动不能攻击（Boss 大幅减速）", icon: "⏳" },
  { id: 10, name: "世界树根须", tier: "传说", type: "控制", cd: 32, target: "full", desc: "每只怪脚下都窜出粗大根须缠绕捆绑，缠绕期间持续消耗掉血", icon: "🌳" },
  { id: 11, name: "月蚀领域", tier: "传说", type: "控制", cd: 30, target: "position", desc: "月蚀领域内怪物受到的卡牌伤害大幅增加，并持续受到月蚀侵蚀伤害（持续伤害也能按连锁池触发元素反应）", icon: "🌘" },
  { id: 12, name: "放逐之门", tier: "传说", type: "控制", cd: 36, target: "target", desc: "召唤地狱之门，门中锁链伸出将锁定的精英怪拖入地狱，数秒后放回并受到重创", icon: "🌀" },
  { id: 13, name: "陨星坠落", tier: "传说", type: "伤害", cd: 34, target: "full", desc: "五颗陨星拖着流动的火焰高低错落、接连坠落覆盖全场，全屏伤害，落地后多处岩浆池并排铺满地面持续灼烧", icon: "☄️" },
  { id: 14, name: "圣光审判", tier: "传说", type: "伤害", cd: 36, target: "full", desc: "光明巨剑从天而降、垂直插在场地正中——下落时只有巨剑本身，插地瞬间才引发全屏审判，对精英和 Boss 额外增伤", icon: "✨" },
  { id: 15, name: "古龙吐息", tier: "传说", type: "伤害", cd: 32, target: "full", desc: "召唤古龙常驻屏幕左上角盘旋，龙身分段游动、双翼扇动；每次释放都由这同一条古龙吐一次龙炎扫过全场并新增一道冷却循环，冷却一到它就再吐一次，重复释放不会出现第二条龙；命中的怪物持续灼烧", icon: "🐉" },
  { id: 16, name: "终焉之箭", tier: "传说", type: "伤害", cd: 28, target: "line", desc: "一箭贯穿全屏，贯穿整条路上所有怪物", icon: "🎯" },
];

export interface NormalCard {
  id: number;
  name: string;
  target: CardTarget;
  desc: string;
  icon: string;
}

// Normal cards: SIX only. 修复术 and 箭矢齐射 were removed by design
// (2026-12-11 card-by-card redesign); 疾风波 (id 6, formerly 击退波
// id 7) is the wind card. Ids are contiguous 1-6 — legacy saves with
// the old 8-card rank array are converted on the server (old index 6
// = 击退波 becomes the new 疾风波 rank; the two removed cards' ranks
// are dropped).
// Four-star designs (user-fixed 2026-12-17, one shape per star):
//   小火球   1 单发小爆 · 2 范围加大 · 3 落地燃烧 · 4 三连火球大爆
//   冰锥术   1 一根 · 2 两根 · 3 三根范围加大 · 4 全屏冻结
//   藤蔓毒刺 1 小范围地刺 · 2 范围加大 · 3 范围加大+减速+中毒掉血
//            · 4 地面长满毒刺，减速+中毒（毒藤，不再缠绕，避免与
//            世界树根须撞型）
//   闪电箭   1 连锁 3 只 · 2 连锁 5 只 · 3 连锁+麻痹 · 4 全屏雷暴麻痹
//   毒雾     1 小范围叠毒 · 2 范围加大叠毒更快 · 3 毒雾停留持续叠毒
//            · 4 全屏毒雾，全体直接满层
//   疾风波   1 微击退 · 2 击退更远 · 3 强击退 · 4 三阵龙卷依次向右
//            吹，概率卷起怪物向后抛
export const NORMAL_CARDS: NormalCard[] = [
  { id: 1, name: "小火球", target: "position", desc: "1星单发小爆，2星爆炸范围加大，3星落地燃烧，4星三连火球大爆", icon: "🔥" },
  { id: 2, name: "冰锥术", target: "position", desc: "冰锥从天而降冻结怪物：1星一根，2星两根，3星三根范围加大，4星全屏冻结", icon: "🧊" },
  { id: 3, name: "藤蔓毒刺", target: "position", desc: "有毒藤蔓在地面长出毒刺：1星小范围地刺，2星范围加大，3星减速并中毒掉血，4星地面长满毒刺", icon: "🌿" },
  { id: 4, name: "闪电箭", target: "target", desc: "闪电箭在怪物间连锁：1星连锁3只，2星连锁5只，3星连锁麻痹，4星全屏雷暴麻痹", icon: "⚡" },
  { id: 5, name: "毒雾", target: "position", desc: "毒雾叠毒，毒层越高掉血越快：1星小范围，2星范围加大叠毒更快，3星毒雾停留持续叠毒，4星全屏毒雾直接满层", icon: "☠️" },
  { id: 6, name: "疾风波", target: "position", desc: "风浪击退怪物：1星微击退，2星击退更远，3星强击退，4星三阵龙卷依次向右吹，概率卷起怪物向后抛", icon: "🌪️" },
];

// Per-star area radii (world units), shared by the engine's hit
// tests, the drag-preview ring and the card faces so the ring the
// player aims with is the area that actually lands. Index = star-1.
// A radius of 600+ means the shape covers the whole road (the gold
// 4-star forms), centred mid-field by the engine.
export const NORMAL_FIRE_R = [64, 112, 118, 118];
export const NORMAL_THORN_R = [78, 128, 140, 620];
export const NORMAL_POISON_R = [72, 118, 128, 640];
export const NORMAL_WIND_R = [90, 145, 190, 600];

// Full-field cards (user, 2026-12-22: 全屏伤害的卡牌无需给手指的
// 范围提示框）: while dragging one of these, Battle shows NO range
// hint at the finger — no full-screen dashed frame, no range ring,
// no landing box, no ground-band highlight or snap guide. Only the
// card ghost and the 松手释放/松手取消 label follow the finger;
// release, element cost, CD loops and effects are unchanged.
// Membership follows the engine's real hit tests (castSkillAt /
// castNormalAt in engine.ts), not the card-face wording:
//   skill target "full" — 时间停滞 / 世界树根须 / 陨星坠落 /
//     圣光审判 / 古龙吐息 hit or bind every monster on the field;
//   skill target "line" — 精灵贯穿箭 / 终焉之箭 pierce the whole
//     road width (every monster in the row, |m.y - groundY| < 85);
//   normal 4★ forms — 冰锥术全屏冻结 (r=1250 blast), 藤蔓毒刺地面
//     长满 (r=620 zone centred mid-field), 闪电箭全屏雷暴 (every
//     monster struck), 毒雾全屏满层 (r=640 zone centred mid-field),
//     疾风波三阵龙卷 (funnels travel the whole road, every monster
//     reached is gusted).
// Everything else keeps its finger range preview, whose radius
// mirrors the engine (Battle.previewRadius): position/target skill
// cards, normal cards at 1-3★, and 小火球 4★ (three local bursts,
// not full-field).
export function isFullFieldCard(kind: "skill" | "normal", id: number, star = 1): boolean {
  if (kind === "skill") {
    const target = SKILL_CARDS.find((c) => c.id === id)?.target;
    return target === "full" || target === "line";
  }
  return star >= 4 && [2, 3, 4, 5, 6].includes(id);
}

// 藤蔓毒刺 ground-spike damage per second while a monster stands on
// the thorns, and (3★+) the poison each stack ticks for.
export function thornSpikeDps(star: number, rank: number): number {
  return (400 + 240 * star) * normalRankMult(rank);
}
export function thornPoisonDps(star: number, rank: number): number {
  return (star >= 4 ? 320 : 240) * normalRankMult(rank);
}

// In-battle normal-card star level (user rule, 2026-12-17): merging
// tops out at 4 stars, and each star wears its own colour —
// 1★ white, 2★ blue, 3★ purple, 4★ gold. The card face (frame +
// star pips, cards.tsx) and the merge cap (engine.ts) both read
// these, so the colour the player sees is the star they hold.
export const NORMAL_STAR_MAX = 4;
export interface NormalStarMeta {
  label: string;
  star: string;
  light: string;
  main: string;
  deep: string;
  glow: string;
}
export const NORMAL_STAR_META: NormalStarMeta[] = [
  { label: "白色", star: "#ffffff", light: "#ffffff", main: "#e2e8f0", deep: "#94a3b8", glow: "rgba(248,250,252,0.35)" }, // 1 星 · 白
  { label: "蓝色", star: "#60a5fa", light: "#bae6fd", main: "#3b82f6", deep: "#1e40af", glow: "rgba(96,165,250,0.45)" }, // 2 星 · 蓝
  { label: "紫色", star: "#c084fc", light: "#e9d5ff", main: "#a855f7", deep: "#581c87", glow: "rgba(192,132,252,0.5)" }, // 3 星 · 紫
  { label: "金色", star: "#fbbf24", light: "#fef9c3", main: "#f59e0b", deep: "#92400e", glow: "rgba(251,191,36,0.55)" }, // 4 星 · 金
];

export type WeaponMode = "single" | "pierce" | "splash" | "chain" | "eclipse" | "frost" | "holy" | "dragon" | "thunder";

export interface Weapon {
  id: number;
  name: string;
  cost: number;
  dmg: number;
  rate: number;
  mode: WeaponMode;
  desc: string;
  activity?: boolean;
  icon: string;
}

// ---------- 全游戏战斗数值量级 (2026-12-25, user-fixed) ----------
// 满配世界 Boss 单场约 200 万 -> 暂定 2000 亿：全游戏伤害与承伤
// 数值同步放大 10000 倍，平衡比例 / 三层分工 / 难度曲线 / 倒计时
// 一字不变，只把数字量级拉高。实现上所有基础表（武器 / 怪物 /
// 技能卡 / 普通卡 / 宠物）仍存放大前的基准值，引擎在结算点统一
// 乘 COMBAT_SCALE：damageMonster 的固定伤害部分、spawnMonster 的
// 怪物生命/护盾/伤害、高塔基础生命与抽奖固定加成。百分比部分
// （%最大生命、治疗/护盾/吸血的比例、反应倍率）本来就以已放大的
// 生命/实际伤害为基数，自动同步、绝不二次放大。战力口径不变
// （战力是养成进度标尺，不是伤害），货币/奖励不变，存档不存
// 战斗数值所以不清档、无需迁移存档字段。
export const COMBAT_SCALE = 10_000;

// 大数字显示：万 / 亿 / 兆，避免战斗飘字与面板被十几位数字撑爆。
// <1 万原样带千分位；万/亿保留至多 2 位小数（去尾零），兆同理。
// 例：9200000 -> 920万，1597400000 -> 15.97亿，
// 200000000000 -> 2000亿，1678000000000 -> 1.68兆。
export function formatCombatNumber(n: number): string {
  const v = Math.round(n);
  const sign = v < 0 ? "-" : "";
  const a = Math.abs(v);
  const trim = (x: number) => {
    const s = x.toFixed(2).replace(/\.?0+$/, "");
    return s === "" ? "0" : s;
  };
  if (a >= 1_000_000_000_000) return `${sign}${trim(a / 1_000_000_000_000)}兆`;
  if (a >= 100_000_000) return `${sign}${trim(a / 100_000_000)}亿`;
  if (a >= 10_000) return `${sign}${trim(a / 10_000)}万`;
  return `${sign}${a.toLocaleString("en-US")}`;
}

// Weapon 平A damage table stores pre-COMBAT_SCALE base values (see
// the balance note above TOWER_BASE_HP): 普通法杖 base 920/hit
// against a base 3,680-HP 骷髅士兵 at level 1 — the same 4 hits
// at any scale; in game both read x10000 （伤害 920万 / 生命 3680万）.
export const WEAPONS: Weapon[] = [
  { id: 0, name: "普通法杖", cost: 0, dmg: 920, rate: 0.67, mode: "single", desc: "没有任何特殊效果，只能造成伤害", icon: "🪄" },
  { id: 1, name: "贯穿法杖", cost: 120, dmg: 840, rate: 0.73, mode: "pierce", desc: "平 A 贯穿最多 3 只怪", icon: "🪄" },
  { id: 2, name: "爆裂法杖", cost: 220, dmg: 1080, rate: 0.9, mode: "splash", desc: "平 A 命中后小范围爆炸", icon: "🪄" },
  { id: 3, name: "连锁法杖", cost: 340, dmg: 880, rate: 0.8, mode: "chain", desc: "平 A 在 3 只怪之间连锁", icon: "🪄" },
  { id: 4, name: "月蚀法杖", cost: 0, dmg: 1200, rate: 0.75, mode: "eclipse", desc: "活动武器：爆炸；镶嵌「术法灭小」宝石时，平 A 秒杀小怪几率 +8 个百分点", activity: true, icon: "🌙" },
  { id: 5, name: "寒霜法杖", cost: 450, dmg: 1040, rate: 0.73, mode: "frost", desc: "平 A 减速并短暂冻结目标", icon: "❄️" },
  { id: 6, name: "圣光法杖", cost: 0, dmg: 1200, rate: 0.73, mode: "holy", desc: "活动武器：对黑暗生物造成额外伤害", activity: true, icon: "✨" },
  // 古龙法杖数值下调 (2026-12-24, user: 能力还行就是数值太高）:
  // mechanism unchanged (main-target ignite + 50% splash), panel
  // 1440/0.96s -> 1080/0.92s and burn 480 -> 320/s (engine), power
  // 1,500,000 -> 450,000 (WEAPON_POWER) — about the Lv30 recommended
  // TOTAL power (460,000), so the free Lv15 claim no longer jumps
  // the player past the next fifteen levels. The shop staffs above
  // it （寒霜 720,000 / 雷霆 1,200,000) keep their purchase value;
  // the dragon staff stays competitive as an area/burn sidegrade,
  // not a power upgrade over 圣光/月蚀.
  { id: 7, name: "古龙法杖", cost: 0, dmg: 1080, rate: 0.92, mode: "dragon", desc: "活动武器：主目标点燃 320万/秒持续 2.5 秒，周围怪物吃 50% 溅射", activity: true, icon: "🐉" },
  { id: 8, name: "雷霆法杖", cost: 650, dmg: 1120, rate: 0.8, mode: "thunder", desc: "平 A 连锁并短暂麻痹", icon: "⚡" },
];

export interface MonsterType {
  key: string;
  name: string;
  // The appearance variant chosen for this monster (建模选型).
  model: string;
  tier: "小怪" | "普通" | "精英" | "Boss";
  kind: "近战" | "远程" | "混合";
  hp: number;
  speed: number;
  dmg: number;
  range: number;
  coin: number;
  color: string;
  r: number;
  fly?: boolean;
  shield?: number;
  dark?: boolean;
  // 世界 Boss only: fixed at its spawn point for the whole fight —
  // never walks toward the tower, never gets knocked / lifted /
  // banished out of position; it attacks the tower from range.
  stationary?: boolean;
  desc: string;
}

// Monster strength curve (2026-12-20, user: 继续增强怪物单位，
// 现在的基础上提升五倍；Boss 继续增强；随后纠正：前期变简单一些，
// 哪有游戏前期就这么难的）. The x5 is therefore NOT applied flat
// from level 1. It is the late-game OVERALL threat relative to the
// pre-x5 tuning, split evenly between durability and damage
// (HP/shield and damage each take the square root of the curve, so
// their product is the curve — never HP x5 AND damage x5, which
// would compound to ~x25):
//   level 1 x0.85 (a touch BELOW pre-x5 strength — the first levels
//   are for learning, and a 190,000-power new account starts above
//   the 150,000 recommendation), 10 x0.96, 30 x1.34, 65 x2.23,
//   100 x3.29, 150 x5.00, then flat x5 through 200.
// The Boss's extra tier ramps on the same progress instead of
// landing in full on the first Boss: it starts as a discount
// (x0.70 HP / x0.75 damage — early Boss HP otherwise doubles by
// level 3 on log growth alone and walls a new account), crosses
// x1.00 around level 80, and reaches +62%/+25% at level 150
// (HP tier raised 1.35 -> 1.62 on 2026-12-21: with card-pool
// multi-reactions a full-build double-crit double-vulnerability
// two-legendary volley removed 51.4% of the level-200 Boss).
// Permanent proportional immunity
// climbs 10% (level 1) -> 22% (30) -> 39% (65) -> 56% (100) ->
// 82% (150) -> 90% (200, raised from 88% in the same pass; the
// volley above now removes 40.5% and a pre-stacked-loop full
// build needs 131-178 s of CD rounds — multi-round, no one-shot).
// Control resistance and the three-layer
// resistances （术法护体 / 精英韧性 / 平A减伤） likewise only grow
// into their late caps (monsterBuffs), so the early game teaches
// the loop and farms resources while the late game keeps the full
// x5 + Boss tier exactly as calibrated: level 200 is unchanged.
export const MONSTER_STRENGTH_MULT = 5; // late-game overall threat cap
export const MONSTER_STRENGTH_FULL_LEVEL = 150;
export const MONSTER_HP_MULT = Math.sqrt(MONSTER_STRENGTH_MULT); // late cap ≈2.236
export const MONSTER_DMG_MULT = Math.sqrt(MONSTER_STRENGTH_MULT); // late cap ≈2.236
export const BOSS_EXTRA_HP_MULT = 1.62; // late cap, ramped in below (was 1.35 pre-multi-reaction)
export const BOSS_EXTRA_DMG_MULT = 1.25; // late cap, ramped in below
export const BOSS_WARD_BASE = 0.1; // level-1 Boss permanent immunity
export const BOSS_WARD_MAX = 0.90; // level-200 Boss permanent immunity (was 0.88)
export const BOSS_CTRL_RESIST_MAX = 85;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// 0 at level 1, 1 from level 150 on. `wave` lets monsterBuffs roll
// the Boss tier in smoothly inside a level as well as across levels.
export function monsterStrengthProgress(level: number, wave = 30): number {
  const lv = Math.max(1, Math.floor(level) || 1);
  const wv = Math.min(30, Math.max(1, Math.floor(wave) || 30));
  return clamp01((lv - 1 + (wv - 1) / 30) / (MONSTER_STRENGTH_FULL_LEVEL - 1));
}

// Overall monster threat vs the pre-x5 tuning at this level. The
// exponent keeps levels 1-30 gentle, then pressure builds through
// 31-65 and 66-100 with no cliff at any difficulty-band boundary.
export function monsterStrengthMult(level: number): number {
  const q = clamp01((Math.max(1, level) - 1) / (MONSTER_STRENGTH_FULL_LEVEL - 1));
  return 0.85 + (MONSTER_STRENGTH_MULT - 0.85) * Math.pow(q, 1.3);
}

// Per-stat split of the curve above (HP/shield and damage alike).
export function monsterStrengthSplit(level: number): number {
  return Math.sqrt(monsterStrengthMult(level));
}

// Boss extra tier, ramped: a discount on the first Bosses
// (x0.70 HP / x0.75 damage), crossing x1.00 around level 80 and
// reaching the full x1.62 HP / x1.25 damage from level 150 on.
export function bossExtraHpMult(level: number, wave = 30): number {
  return 0.7 + (BOSS_EXTRA_HP_MULT - 0.7) * Math.pow(monsterStrengthProgress(level, wave), 1.1);
}
export function bossExtraDmgMult(level: number, wave = 30): number {
  return 0.75 + (BOSS_EXTRA_DMG_MULT - 0.75) * Math.pow(monsterStrengthProgress(level, wave), 1.1);
}

// Boss permanent proportional immunity in percent. Always on from
// the first Boss, but only 10% there; the last eight points arrive
// across 150-200 so the level-200 Boss keeps its full 90%.
export function bossWardPct(level: number, wave = 30): number {
  const q = Math.pow(monsterStrengthProgress(level, wave), 1.1);
  const tail = clamp01((Math.max(1, level) - MONSTER_STRENGTH_FULL_LEVEL) / 50);
  return Math.round(BOSS_WARD_BASE * 100 + 72 * q + (BOSS_WARD_MAX * 100 - BOSS_WARD_BASE * 100 - 72) * tail);
}

// Base HP / damage / shield on the x40 balance scale (see the
// balance note above TOWER_BASE_HP). Level growth multiplies these
// in engine spawnMonster, and levelScaling folds in the strength
// curve above, so at level 200 wave 30 the 骨龙 ends at
// ~16,780,000 HP with 90% permanent immunity hitting the tower
// for ~36,400 raw (~20,400 through a full build's 44% armor),
// while level 1 monsters sit slightly below their pre-x5 values.
export const MONSTER_TYPES: Record<string, MonsterType> = {
  bat: { key: "bat", name: "墓园蝙蝠", model: "A 紫黑墓园蝙蝠", tier: "小怪", kind: "近战", hp: 1520, speed: 82, dmg: 280, range: 265, coin: 8, color: "#3b1163", r: 19, fly: true, dark: true, desc: "紫黑墓园蝙蝠：破损的紫黑翅膀、血红眼睛、尖牙与尖刺项圈，成群飞扑到塔下咬塔，数量多但血量低。" },
  thrower: { key: "thrower", name: "小骷髅投手", model: "B 墓园投手", tier: "小怪", kind: "远程", hp: 1920, speed: 55, dmg: 320, range: 520, coin: 9, color: "#e7e5e4", r: 19, dark: true, desc: "戴破铁盔、背着装满骨头的布袋，幽绿眼睛的小骷髅投手，站在远处扔骨头，不杀掉会一直攻击高塔。" },
  spider: { key: "spider", name: "墓穴蜘蛛", model: "B 骨纹蜘蛛", tier: "小怪", kind: "近战", hp: 1760, speed: 96, dmg: 360, range: 264, coin: 9, color: "#4b5563", r: 18, dark: true, desc: "背甲带骨白骷髅纹的墓穴蜘蛛，移动最快的小怪，贴塔后造成一次伤害消失。" },
  skeleton: { key: "skeleton", name: "骷髅士兵", model: "C 青铜骷髅士兵", tier: "普通", kind: "近战", hp: 3680, speed: 48, dmg: 480, range: 268, coin: 13, color: "#b0793c", r: 23, dark: true, desc: "全套青铜盔甲、弯刀与镶蓝宝石的圆盾，幽蓝眼睛的骷髅士兵，亡灵军团的基础步兵。" },
  zombie: { key: "zombie", name: "墓碑行尸", model: "A 背墓碑行尸", tier: "普通", kind: "近战", hp: 6600, speed: 34, dmg: 680, range: 270, coin: 17, color: "#65a30d", r: 26, dark: true, desc: "背着整块刻十字墓碑的行尸，血厚速度慢，撞塔伤害高。" },
  archer: { key: "archer", name: "骷髅弓箭手", model: "A 兜帽骷髅弓箭手", tier: "普通", kind: "远程", hp: 3200, speed: 46, dmg: 520, range: 610, coin: 16, color: "#a8a29e", r: 22, dark: true, desc: "披兜帽的骷髅弓箭手，射程很远，停在后排持续射箭。" },
  cultist: { key: "cultist", name: "黑暗信徒", model: "A 紫袍信徒", tier: "普通", kind: "远程", hp: 4200, speed: 44, dmg: 640, range: 575, coin: 20, color: "#5b21b6", r: 23, dark: true, desc: "紫袍蒙面的黑暗信徒，面容藏在兜帽阴影里，吟唱黑暗法术攻击高塔。" },
  gargoyle: { key: "gargoyle", name: "石像鬼", model: "B 黑曜石石像鬼", tier: "精英", kind: "近战", hp: 11400, speed: 36, dmg: 960, range: 278, coin: 45, color: "#171a26", r: 31, shield: 5200, desc: "黑曜石身躯上长满紫色水晶，带石盾挡在前面保护后排，先破盾再打本体。" },
  werewolf: { key: "werewolf", name: "狼人", model: "C 白狼王", tier: "精英", kind: "近战", hp: 12800, speed: 58, dmg: 1080, range: 272, coin: 50, color: "#e8ecf4", r: 29, desc: "雪白毛发、银色肩甲与额冠、寒气环绕的四足白狼王，残血后会加速冲塔，留控制卡防它最后一扑。" },
  vampire: { key: "vampire", name: "吸血鬼贵族", model: "C 血月女王", tier: "精英", kind: "远程", hp: 12000, speed: 45, dmg: 880, range: 560, coin: 55, color: "#991b1b", r: 27, dark: true, desc: "血月光环下的吸血鬼女王：红色长发、蝙蝠翅膀与血色王冠，释放血魔法并回复自身生命。" },
  necromancer: { key: "necromancer", name: "亡灵法师", model: "C 幽魂亡灵法师", tier: "精英", kind: "远程", hp: 11000, speed: 40, dmg: 760, range: 590, coin: 55, color: "#67e8f9", r: 27, dark: true, desc: "半透明的幽魂亡灵法师：无面幽光、灵魂锁链缠身，会不断召唤骷髅士兵，优先击杀。" },
  knight: { key: "knight", name: "死亡骑士", model: "C 血月死亡骑士", tier: "精英", kind: "近战", hp: 17200, speed: 42, dmg: 1360, range: 276, coin: 70, color: "#7f1d1d", r: 30, shield: 7200, dark: true, desc: "黑红重甲、血月胸纹、金色眼睛与红色巨剑的死亡骑士，重甲带盾，撞塔伤害极高。" },
  banshee: { key: "banshee", name: "女妖", model: "C 幽魂女妖", tier: "精英", kind: "远程", hp: 12400, speed: 52, dmg: 1000, range: 600, coin: 65, color: "#a5f3fc", r: 26, fly: true, dark: true, desc: "半透明的幽魂女妖：白色长发、灵魂锁链缠身，飘在空中尖啸攻击，移动较快。" },
  boss: { key: "boss", name: "骨龙", model: "C 血月骨龙", tier: "Boss", kind: "混合", hp: 76000, speed: 27, dmg: 1520, range: 430, coin: 220, color: "#7c1d26", r: 58, dark: true, desc: "血月骨龙：深红黑骨、金色龙角、翼膜带血月纹路。近战与远程混合，远处喷亡灵火焰，靠近后爪击，还能召唤小怪。胸腔的血红心脏是弱点。" },
  // 世界挑战独立 Boss (2026-12-25, user: 世界boss是单独的boss，
  // 具有远程攻击手段，不会移动位置）: NOT the level 骨龙 — its own
  // name/model （星渊魔君：黑紫魔铠 + 星冕 + 巨翼 + 胸口星核，坐在
  // 右侧星骸王座上）, stationary at the right side of the field and
  // bombarding the tower from range with 星核弹. It never walks,
  // never summons, and displacement (knockback / tornado lift /
  // banish haul) cannot move it; hard control and element
  // reactions still work on it under the Boss rules, with its own
  // ward (WORLD_BOSS_WARD_PCT, not the level-200 90%). Base hp/dmg
  // match the 骨龙 base so %-of-max-HP damage reads the same; the
  // world-boss run applies its own hp/dmg multipliers on top.
  worldboss: { key: "worldboss", name: "星渊魔君", model: "独立建模 · 星渊魔君（星骸王座）", tier: "Boss", kind: "远程", hp: 76000, speed: 0, dmg: 1520, range: 1400, coin: 0, color: "#5b21b6", r: 64, dark: true, stationary: true, desc: "世界挑战专属 Boss：黑紫魔铠、星冕巨翼、胸口星核的星渊魔君，端坐在战场右侧的星骸王座上，全程不移动位置，远程发射星核弹轰击高塔。高塔血量清空本场结束，已打伤害照常计入全服共享血条。击退、龙卷、放逐都挪不动它，只能靠控制链拖住它的攻击节奏。" },
};

export interface LevelDef {
  id: number;
  name: string;
  chapter: string;
  monsterNames: string[];
}

export type Difficulty = "normal" | "hard" | "nightmare";

export interface DifficultyDef {
  key: Difficulty;
  label: string;
  scoreWeight: number;
  desc: string;
}

// Every level has exactly ONE fixed difficulty, assigned by design:
// levels 1-30 普通， 31-65 困难， 66-200 噩梦. The label only bands the
// levels — the actual strength grows smoothly level by level (see
// levelScaling), never jumping at a band boundary.
export const DIFFICULTIES: Record<Difficulty, DifficultyDef> = {
  normal: { key: "normal", label: "普通", scoreWeight: 1, desc: "标准强度" },
  hard: { key: "hard", label: "困难", scoreWeight: 2, desc: "怪物明显更强" },
  nightmare: { key: "nightmare", label: "噩梦", scoreWeight: 5, desc: "怪物最强，分数权重最高" },
};

export function difficultyForLevel(level: number): Difficulty {
  if (level <= 30) return "normal";
  if (level <= 65) return "hard";
  return "nightmare";
}

export interface LevelScaling {
  hpMul: number;
  dmgMul: number;
  coinMul: number;
  countMul: number;
  rewardMul: number;
  spawnInterval: number;
  // Overall threat vs pre-x5 tuning (monsterStrengthMult) and the
  // final-wave Boss tier at this level, for the 备战说明 readout.
  strengthMult: number;
  bossExtraHpMult: number;
  bossExtraDmgMult: number;
  bossWardPct: number;
}

// Smooth per-level strength: every level is a little harder than the one
// before it. Monster HP / damage / count / kill coins / clear reward all
// rise monotonically with the level number and the spawn interval
// shrinks, as continuous curves — no steps at the 普通/困难/噩梦 bands.
// The shared growth (hpMul x2.6 / dmgMul x1.9 at level 200) is
// multiplied by the strength curve's per-stat split, which is
// ~x0.92 at level 1 and only reaches x√5 from level 150 on — so
// hpMul tops
// out at x5.81 and dmgMul at x4.25 exactly as before, but the
// early game no longer pays the late-game multiplier.
export function levelScaling(level: number): LevelScaling {
  const t = Math.min(1, Math.max(0, (level - 1) / (TOTAL_LEVELS - 1)));
  const split = monsterStrengthSplit(level);
  return {
    hpMul: (1 + 1.6 * Math.pow(t, 1.25)) * split,
    dmgMul: (1 + 0.9 * Math.pow(t, 1.2)) * split,
    coinMul: 1 + 1.1 * t,
    countMul: 1 + 0.7 * t,
    rewardMul: 1 + 1.6 * t,
    spawnInterval: 1.15 * (1 - 0.37 * t),
    strengthMult: monsterStrengthMult(level),
    bossExtraHpMult: bossExtraHpMult(level),
    bossExtraDmgMult: bossExtraDmgMult(level),
    bossWardPct: bossWardPct(level),
  };
}

export const TOTAL_LEVELS = 200;
// Every level is exactly 30 waves — no star ratings any more: a level
// is either cleared （通关， all 30 waves held) or not. Progress stores
// the best wave count held per level; on a loss the recorded count is
// based on the EARLIEST wave that was not fully killed (held =
// earliest uncleared wave - 1), even if later waves were already
// spawning on top of its survivors.
export const WAVES_PER_LEVEL = 30;
// Wave countdown (user rule, 2026-12-18): every wave runs on a
// countdown — when it ends the next wave starts spawning whether or
// not the previous wave is cleared. Clearing the field early only
// shortens the wait to a short breather; it never gates the next wave.
export const WAVE_CLEAR_REST_SECONDS = 4;
// Level time limit + wave interval (user rules, 2026-12-18): levels
// 75-125 cap the whole battle at 3500 s with ~110 s between waves,
// levels past 125 cap at 1500 s with ~41 s between waves — either
// way 29 intervals leave ~300 s for the final Boss wave
// (29x110+300=3490, 29x41+300=1489). Running out of time loses the
// battle (settled by waves held). Earlier levels are untimed with a
// 30 s wave countdown.
export function levelTimeLimit(level: number): number | null {
  if (level > 125) return 1500;
  if (level >= 75) return 3500;
  return null;
}

export function waveIntervalSeconds(level: number): number {
  if (level > 125) return 41;
  if (level >= 75) return 110;
  return 30;
}

// Field cap (user rule, 2026-12-18): with this many monsters alive,
// spawning and the wave countdown pause until the field thins out —
// but the whole-level time limit keeps running.
export const MAX_FIELD_MONSTERS = 40;
export const MAX_WAVES = TOTAL_LEVELS * WAVES_PER_LEVEL;

export function isMilestoneLevel(level: number): boolean {
  return level % 5 === 0;
}

export interface ProgressEntry {
  level: number;
  waves: number;
}

export function wavesAt(progress: ProgressEntry[], level: number): number {
  return progress.find((p) => p.level === level)?.waves ?? 0;
}

export function anyCleared(progress: ProgressEntry[], level: number): boolean {
  return wavesAt(progress, level) >= WAVES_PER_LEVEL;
}

// Sequential unlock: level 1 is open; every later level opens once the
// previous level has been fully cleared (all 30 waves).
export function isUnlocked(progress: ProgressEntry[], level: number): boolean {
  return level <= 1 || anyCleared(progress, level - 1);
}

export function totalWavesOf(progress: ProgressEntry[]): number {
  return progress.reduce((sum, p) => sum + p.waves, 0);
}

// Leaderboard score: best waves held per level x the level's difficulty
// band weight （普通 1 / 困难 2 / 噩梦 5).
export function totalScoreOf(progress: ProgressEntry[]): number {
  return progress.reduce(
    (sum, p) => sum + p.waves * DIFFICULTIES[difficultyForLevel(p.level)].scoreWeight,
    0,
  );
}

const CHAPTERS = [
  "墓园小径", "石像鬼守路", "血月贵族", "骨龙压境", "蜘蛛墓穴",
  "黑暗信徒", "死亡骑士", "女妖哀嚎", "血月再临", "骨龙巢穴",
  "亡灵军团", "石像鬼军阵", "狼人猎场", "吸血鬼城堡", "骨龙王座",
  "深渊裂隙", "亡灵法师议会", "死亡骑士团", "终焉之夜", "骨龙君主",
];

const POOLS: string[][] = [
  ["bat", "skeleton", "thrower"],
  ["skeleton", "archer", "zombie", "gargoyle"],
  ["werewolf", "vampire", "necromancer", "archer"],
  ["bat", "archer", "skeleton"],
  ["spider", "bat", "thrower", "skeleton"],
  ["cultist", "zombie", "archer", "spider"],
  ["knight", "skeleton", "cultist", "gargoyle"],
  ["banshee", "spider", "archer", "werewolf"],
  ["vampire", "cultist", "knight", "bat"],
  ["necromancer", "banshee", "zombie", "archer"],
];

function poolForLevel(lv: number): string[] {
  // Later stretches mix two neighbouring pools for variety.
  const base = POOLS[(lv - 1) % POOLS.length]!;
  if (lv > 40 && lv % 3 === 0) {
    const extra = POOLS[lv % POOLS.length]!;
    return Array.from(new Set([...base, extra[0]!, extra[1]!]));
  }
  return base;
}

export const LEVELS: LevelDef[] = (() => {
  const arr: LevelDef[] = [];
  for (let lv = 1; lv <= TOTAL_LEVELS; lv++) {
    const pool = poolForLevel(lv);
    const chapter = CHAPTERS[(lv - 1) % CHAPTERS.length]!;
    arr.push({
      id: lv,
      name: `第 ${lv} 关`,
      chapter: lv > 100 ? `噩梦·${chapter}` : chapter,
      monsterNames: Array.from(new Set(pool)).map((k) => MONSTER_TYPES[k]!.name),
    });
  }
  return arr;
})();

const ELITE_KEYS = ["gargoyle", "werewolf", "vampire", "necromancer", "knight", "banshee"];

// Small deterministic RNG (mulberry32) so the deck screen's preview
// and the actual battle build the exact same waves for a level.
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Builds the 30 waves of one battle. Every level has exactly
// WAVES_PER_LEVEL waves; later waves are bigger than early ones, and
// the total monster count grows with the level (base x smooth
// countMul). Distribution is tier-aware and always safe early:
//   waves 1-10  : only 小怪 / 普通 — NEVER an elite in wave 1 (or any
//                 of the first ten waves);
//   waves 11-21 : a few elites mixed in (up to ~12% of slots);
//   waves 22-30 : elites grow common (up to ~26%, final ~34%).
// The elite share itself also ramps with the strength curve
// (x0.40 of those rates at level 1, full rates from level 150),
// so early final waves are not elite walls for a new account.
// Every level has exactly ONE bone-dragon Boss, and it appears ONLY
// in the final wave (wave 30) — never anywhere else, never two
// (user rule, 2026-12-18).
export function buildWaves(level: number): string[][] {
  const pool = poolForLevel(level);
  const scaling = levelScaling(level);
  const total = Math.round((52 + Math.min(level, 140) * 0.75) * scaling.countMul);
  const byTier = (tier: string) => pool.filter((k) => MONSTER_TYPES[k]!.tier === tier);
  let smalls = byTier("小怪");
  let normals = byTier("普通");
  const poolElites = byTier("精英");
  // Every level fields real 小怪 (2026-12-20 three-layer balance):
  // several chapter pools contain none — level 200's pool was
  // necromancer/banshee/zombie/archer, so the final level had no
  // 术法护体 fodder at all and the weapon core's 术法灭小 had
  // nothing to do there. A rotating small type joins those pools.
  if (smalls.length === 0) smalls = [["bat", "thrower", "spider"][level % 3]!];
  if (normals.length === 0) normals = smalls;
  const basic = [...smalls, ...normals];
  const elites = poolElites.length > 0 ? poolElites : ELITE_KEYS;
  const waves: string[][] = [];
  const eliteShare = 0.4 + 0.6 * monsterStrengthProgress(level);
  let eliteCursor = level % elites.length;
  for (let i = 0; i < WAVES_PER_LEVEL; i++) {
    const f = i / (WAVES_PER_LEVEL - 1);
    const weight = 0.55 + 1.5 * Math.pow(f, 1.15);
    const size = Math.max(2, Math.round((total / WAVES_PER_LEVEL) * weight * 1.35));
    const eliteChance = (i === WAVES_PER_LEVEL - 1 ? 0.34 : f < 0.34 ? 0 : f < 0.7 ? 0.12 : 0.26) * eliteShare;
    const rand = seededRandom(level * 1000 + i * 37 + 11);
    const wave: string[] = [];
    for (let j = 0; j < size; j++) {
      if (eliteChance > 0 && rand() < eliteChance) {
        wave.push(elites[eliteCursor % elites.length]!);
        eliteCursor++;
      } else if (f < 0.2 && smalls.length > 0 && rand() < 0.7) {
        wave.push(smalls[(j + i + level) % smalls.length]!);
      } else {
        wave.push(basic[(j * 2 + level + i * 3) % basic.length]!);
      }
    }
    waves.push(wave);
  }
  waves[WAVES_PER_LEVEL - 1]!.push("boss");
  return waves;
}

// ---------- late-game monster buffs ----------
// Buffs grow on ONE smooth progress curve p in [0,1] that combines the
// level and the wave, so nothing ever jumps suddenly: p = ((level-1)
// + (wave-1)/30) / 199. The three combat layers the user fixed on
// 2026-12-20 are deliberately different:
//   小怪 — late HP grows far past the shared curve and 术法护体 cuts
//          EVERY conventional damage source (平A / cards / DoT /
//          reactions / pets / %-of-max-HP) by up to 98%. Conventional
//          damage only scratches them; the weapon core （术法核心）
//          「术法灭小」gem's 平A instant-kill is the real kill path,
//          with cards mainly buying control time. Without that core
//          effect a late build is meant to visibly stall.
//   精英 — NO instant-kill rule at all. Late elites instead get much
//          more HP (+750% at 200/30), up to 60% conventional-damage
//          toughness （精英韧性）, up to 78% control resistance, +20%
//          damage and faster feet, so they reach the tower and are
//          killed by tower HP tanking + a shred/control chain +
//          several legendary-card CD rounds pouring damage in — not
//          by one burst and not for free.
//   Boss — NO instant-kill either; permanent proportional immunity
//          applies to every hit from the first Boss on, and on top
//          of the strength curve it carries one extra tier — both
//          ramped with progress (bossExtraHpMult / bossWardPct
//          above): extra HP/damage ~+0% early up to +62%/+25% from
//          level 150, immunity 10% -> 90%, control resistance up
//          to 85%. Nothing about the Boss lands in full early.
// Shared effects:
//   hpPct      — +% max HP (shared up to +200%, then tier extras;
//                the Boss's total is then multiplied by its ramped
//                extra-HP tier, +629% at 200/30);
//   ctrlResist — elites up to 78%, bosses up to 85%; control cards
//                and the 破抗 gem shred it back down;
//   ctrlImmune — full hard-control immunity, ONLY for the final-wave
//                Boss from level 150 on (slows still work);
//   aaResist   — 平A damage cut for every monster (up to 35%);
//   coreWardPct— 小怪 only, conventional-damage cut (up to 98%);
//   eliteWardPct— 精英 only late conventional-damage cut (up to 60%);
//   bossWardPct — Boss only permanent proportional immunity on every
//                hit, 10% on the first Boss up to 90% at 200/30;
//   damageMul  — 精英 late damage multiplier (up to x1.20) and the
//                Boss's ramped extra tier (x1.00 early -> x1.25);
//   speedMul   — 精英 / Boss late speed multiplier, so the two tiers
//                that must be tanked actually reach tower range
//                instead of dying on the walk in at full build.
export interface MonsterBuffs {
  hpPct: number;
  ctrlResist: number;
  ctrlImmune: boolean;
  aaResist: number;
  coreWardPct: number;
  eliteWardPct: number;
  bossWardPct: number;
  damageMul: number;
  speedMul: number;
}

export function buffProgress(level: number, wave: number): number {
  const raw = (level - 1 + (wave - 1) / WAVES_PER_LEVEL) / (TOTAL_LEVELS - 1);
  return Math.min(1, Math.max(0, raw));
}

export function monsterBuffs(level: number, wave: number, tier: string): MonsterBuffs {
  const p = buffProgress(level, wave);
  // The tier split only bites in the back half of the game, so early
  // and mid levels keep their old feel and the core gem has time to
  // grow into its job before 术法护体 becomes near-total.
  const late = Math.min(1, Math.max(0, (p - 0.35) / 0.65));
  let hpPct = Math.round(200 * Math.pow(p, 1.3));
  if (tier === "小怪") hpPct += Math.round(450 * Math.pow(late, 1.2));
  if (tier === "精英") hpPct += Math.round(550 * Math.pow(late, 1.2));
  if (tier === "Boss") {
    hpPct += Math.round(150 * Math.pow(late, 1.2));
    // Boss extra tier, ramped with the strength curve: x0.70 on
    // the first Boss, the full x1.62 from level 150 on
    // (200/30 +350% -> +629%).
    hpPct = Math.round(((1 + hpPct / 100) * bossExtraHpMult(level, wave) - 1) * 100);
  }
  const aaResist = Math.round(35 * Math.pow(p, 1.2));
  const coreWardPct = tier === "小怪" ? Math.round(98 * Math.pow(late, 1.35)) : 0;
  const eliteWardPct = tier === "精英" ? Math.round(60 * Math.pow(late, 1.2)) : 0;
  const bossWard = tier === "Boss" ? bossWardPct(level, wave) : 0;
  const damageMul =
    tier === "精英" ? 1 + 0.2 * Math.pow(late, 1.2) : tier === "Boss" ? bossExtraDmgMult(level, wave) : 1;
  const speedMul =
    tier === "精英" ? 1 + 0.15 * late : tier === "Boss" ? 1 + 0.35 * late : 1;
  let ctrlResist = 0;
  if (tier === "精英") ctrlResist = Math.round(78 * Math.max(0, (p - 0.15) / 0.85));
  if (tier === "Boss") ctrlResist = Math.round(BOSS_CTRL_RESIST_MAX * Math.max(0, (p - 0.1) / 0.9));
  const ctrlImmune = tier === "Boss" && level >= 150 && wave >= WAVES_PER_LEVEL;
  return { hpPct, ctrlResist, ctrlImmune, aaResist, coreWardPct, eliteWardPct, bossWardPct: bossWard, damageMul, speedMul };
}

// ---------- card numbers (single source for engine + card faces) ----------
// Base damage / control numbers for every card, BEFORE rank, star,
// level and wave scaling. The engine reads these exact constants and
// the card faces display them, so what the player reads is what hits.
// pct = % of the target's max HP added as damage; shieldMul = damage
// multiplier against shields （破盾）; eliteMul = damage multiplier vs
// 精英 / Boss; ctrl = base control seconds; shred = control-resistance
// shred the card applies (percentage points).
export interface SkillNumbers {
  dmg?: number;
  darkDmg?: number;
  pct?: number;
  shieldMul?: number;
  eliteMul?: number;
  ctrl?: number;
  shred?: number;
  zoneDps?: number;
  // Fraction of extra CARD damage monsters in the zone take （月蚀增伤）.
  vuln?: number;
}

// Redesigned card-by-card with the user (2026-12-11). Each entry is
// the A/B/C pick the user made for that card.
export const SKILL_NUMBERS: Record<number, SkillNumbers> = {
  1: { ctrl: 5, shred: 15, zoneDps: 480 }, // 月光藤蔓 A： 缠绕消耗
  2: { dmg: 2200, ctrl: 1.6, shred: 10 }, // 恶魔齿轮： 齿轮砸落伤害 + 接触冻结（齿轮数/停留时长随阶位，见 engine)
  3: { ctrl: 3, shred: 25 }, // 圣光锁链 A： 束缚削抗
  4: { ctrl: 6, zoneDps: 420 }, // 迷雾领域 A： 减速落空 + 水雾持续侵蚀（tick 带水元素触发反应）
  5: { dmg: 4800, shieldMul: 1.5, zoneDps: 1000 }, // 爆裂火球 A： 爆炸燃烧（zoneDps = 燃烧/秒）
  6: { dmg: 3600, eliteMul: 1.3, ctrl: 0.6 }, // 雷电连锁 A： 连锁麻痹（ctrl = 麻痹秒数）
  7: { zoneDps: 1200, pct: 0.01 }, // 奥术箭雨 A： 多段百分比（pct = 每秒最大生命 %)
  8: { dmg: 2600, shieldMul: 2 }, // 精灵贯穿箭 C： 多重贯穿箭（dmg = 每支）
  9: { ctrl: 3, shred: 20 }, // 时间停滞 A： 全屏停滞
  10: { ctrl: 2.5, shred: 20 }, // 世界树根须 A： 全屏缠绕消耗
  11: { vuln: 0.3, ctrl: 6, zoneDps: 900 }, // 月蚀领域 C： 月蚀增伤（领域内卡牌伤害 +30%）+ 月蚀持续侵蚀（tick 带水元素触发反应）
  // Legendary damage was cut on 2026-12-20 together with the Boss's
  // permanent proportional immunity (user: balance BOTH sides —
  // lower legendaries AND buff the Boss, neither alone). Flat/zone
  // damage is down 10%; the %-of-max-HP parts, which were the real
  // Boss-killing outliers once card/Boss bonuses, crit and
  // vulnerability stacked on them, are down 50-67%. Against elites
  // and normal monsters the cards still hit like legendaries; the
  // Boss fight is what now needs several CD rounds.
  12: { dmg: 4320, pct: 0.05 }, // 放逐之门 A： 放逐精英（回归伤害 = dmg + pct×最大生命；原 4800 + 15%）
  13: { dmg: 9360, pct: 0.02, shieldMul: 1.5, zoneDps: 1080 }, // 陨星坠落 A： 陨星燃烧（原 10400 + 4% + 1200/秒）
  14: { dmg: 3960, darkDmg: 5760, eliteMul: 1.6 }, // 圣光审判 C： 审判精英（原 4400 / 对黑暗 6400）
  15: { dmg: 2880, eliteMul: 1.2, zoneDps: 1440 }, // 古龙吐息： 常驻古龙每道冷却吐一次、扫射全场灼烧（zoneDps = 燃烧/秒；原 3200 + 1600/秒）
  16: { dmg: 9360, pct: 0.025, eliteMul: 1.4 }, // 终焉之箭 B： 贯穿全屏（每只命中；原 10400 + 6%）
};

export interface NormalNumbers {
  dmg?: number;
  pct?: number;
  shieldMul?: number;
  eliteMul?: number;
  ctrl?: number;
  shred?: number;
  heal?: number;
  zoneDps?: number;
}

// Per-star base numbers for normal cards (damage already multiplies
// by star in the engine; merging to 2★/3★/4★ is meant to hit
// noticeably harder, and the rank multiplier stacks on top).
export const NORMAL_NUMBERS: Record<number, NormalNumbers> = {
  1: { dmg: 2200, shieldMul: 1.3, zoneDps: 480 }, // 小火球： 单发小爆/范围加大/落地燃烧（zoneDps×星 = 燃烧地面/秒）/三连大爆
  2: { dmg: 1600, pct: 0.01, ctrl: 0.9 }, // 冰锥术： 1/2/3 根冻结（3 星范围加大），4 星全屏冻结（ctrl 另 +0.3/星）
  3: { zoneDps: 640 }, // 藤蔓毒刺： 地面毒刺（实际每秒见 thornSpikeDps，3 星起加减速+中毒）
  4: { dmg: 1600, eliteMul: 1.2, ctrl: 0.8 }, // 闪电箭： 连锁 3/5 只，3 星起麻痹（ctrl 秒），4 星全屏雷暴
  5: { zoneDps: 360 }, // 毒雾： 叠毒（zoneDps×星 = 每层毒/秒，最高 5 层；4 星全屏满层）
  6: { dmg: 800 }, // 疾风波： 微击退/击退更远/强击退，4 星三阵龙卷（每阵 dmg×2）
};

// Thousands separators for the x40 balance scale's five-figure
// card numbers on card faces / codex lines.
// Card-face numbers are pre-scale base values; display them at the
// in-game x10000 magnitude with 万/亿/兆 formatting.
const fmtNum = (n: number): string => formatCombatNumber(n * COMBAT_SCALE);

// Human-readable stat line for card faces / codex, computed from the
// same constants the engine uses (rank/star scaling included).
export function skillStatLine(id: number, rank: number): string {
  const n = SKILL_NUMBERS[id] ?? {};
  const M = skillRankMults(rank);
  const parts: string[] = [];
  const el = SKILL_REACTION_ELEMENT[id];
  if (el) parts.push(`${REACTION_ELEMENT_META[el].icon}${REACTION_ELEMENT_META[el].label}元素`);
  if (n.dmg) parts.push(`伤害 ${fmtNum(n.dmg * M.dmg)}`);
  if (n.darkDmg) parts.push(`对黑暗 ${fmtNum(n.darkDmg * M.dmg)}`);
  if (n.zoneDps) parts.push(`持续 ${fmtNum(n.zoneDps * M.dmg)}/秒`);
  if (n.pct) parts.push(`+目标生命上限 ${Math.round(n.pct * 100)}% 伤害`);
  if (n.shieldMul && n.shieldMul > 1) parts.push(`破盾 ×${n.shieldMul}`);
  if (n.eliteMul && n.eliteMul > 1) parts.push(`精英/Boss 增伤 +${Math.round((n.eliteMul - 1) * 100)}%`);
  if (n.ctrl) parts.push(`控制 ${(+((n.ctrl * M.ctrl).toFixed(1)))} 秒`);
  if (n.shred) parts.push(`削控制抵抗 ${n.shred}%`);
  if (n.vuln) parts.push(`领域内卡牌伤害 +${Math.round(n.vuln * 100)}%`);
  if (id === 2) {
    const gears = rank >= 5 ? 3 : rank >= 3 ? 2 : 1;
    parts.push(`齿轮 ${gears} 枚 · 地面停留 ${(2.2 + 0.5 * (rank - 1)).toFixed(1)} 秒${rank >= 2 ? " · 冻结范围加大" : ""}${rank >= 4 ? " · 冻结更久" : ""}`);
  }
  if (id === 8) parts.push("贯穿箭 3 支");
  if (id === 15) parts.push("古龙常驻左上角 · 每道冷却各吐一次");
  if (id === 12) parts.push("锁链拖入地狱 · 放逐 3 秒后回归");
  return parts.join(" · ");
}

// Per-star stat line: each star is its own shape (user-fixed
// 2026-12-17), so the line names that star's form first, then the
// numbers the engine will actually deal at this star + rank.
export function normalStatLine(id: number, star: number, rank: number): string {
  const el = NORMAL_REACTION_ELEMENT[id];
  const tag = el ? `${REACTION_ELEMENT_META[el].icon}${REACTION_ELEMENT_META[el].label}元素 · ` : "";
  return tag + normalStatLineInner(id, star, rank);
}

function normalStatLineInner(id: number, star: number, rank: number): string {
  const n = NORMAL_NUMBERS[id] ?? {};
  const RM = normalRankMult(rank);
  const dmg = Math.round((n.dmg ?? 0) * star * RM);
  switch (id) {
    case 1: { // 小火球
      if (star === 1) return `单发小爆 · 伤害 ${fmtNum(dmg)} · 破盾 ×${n.shieldMul}`;
      if (star === 2) return `爆炸范围加大 · 伤害 ${fmtNum(dmg)} · 破盾 ×${n.shieldMul}`;
      const burn = Math.round((n.zoneDps ?? 480) * star * RM);
      if (star === 3) return `落地燃烧 · 伤害 ${fmtNum(dmg)} · 燃烧地面 ${fmtNum(burn)}/秒持续 3 秒`;
      return `三连火球大爆 · 每发伤害 ${fmtNum((n.dmg ?? 2200) * 2 * RM)} · 落地燃烧 ${fmtNum(burn)}/秒`;
    }
    case 2: { // 冰锥术
      const freeze = ((0.9 + star * 0.3) * RM).toFixed(1);
      if (star === 4) return `全屏冻结 · 全体伤害 ${fmtNum(dmg)} · 冻结 ${freeze} 秒`;
      const cones = star === 1 ? "一根冰锥" : star === 2 ? "两根冰锥" : "三根冰锥 · 范围加大";
      return `${cones} · 伤害 ${fmtNum(dmg)} · 冻结 ${freeze} 秒`;
    }
    case 3: { // 藤蔓毒刺
      const spike = Math.round(thornSpikeDps(star, rank));
      if (star === 1) return `小范围地刺 · 站上毒刺 ${fmtNum(spike)}/秒 · 持续 3.5 秒`;
      if (star === 2) return `地刺范围加大 · 站上毒刺 ${fmtNum(spike)}/秒 · 持续 3.5 秒`;
      const poison = Math.round(thornPoisonDps(star, rank));
      if (star === 3)
        return `毒刺范围加大 · 减速 45% · 地刺 ${fmtNum(spike)}/秒 · 中毒每层 ${fmtNum(poison)}/秒最高 5 层 · 持续 4.5 秒`;
      return `地面长满毒刺 · 全场地面减速 50% · 地刺 ${fmtNum(spike)}/秒 · 中毒每层 ${fmtNum(poison)}/秒最高 5 层 · 持续 5.5 秒`;
    }
    case 4: { // 闪电箭
      if (star === 1) return `连锁 3 只 · 伤害 ${fmtNum(dmg)} · 精英/Boss 增伤 +20%`;
      if (star === 2) return `连锁 5 只 · 伤害 ${fmtNum(dmg)} · 精英/Boss 增伤 +20%`;
      if (star === 3) return `连锁 5 只并麻痹 · 伤害 ${fmtNum(dmg)} · 麻痹 ${(n.ctrl ?? 0.8).toFixed(1)} 秒`;
      return `全屏雷暴 · 全体伤害 ${fmtNum(dmg)} · 麻痹 1.1 秒`;
    }
    case 5: { // 毒雾
      const per = Math.round((n.zoneDps ?? 360) * star * RM);
      if (star === 1) return `小范围叠毒 · 每层毒 ${fmtNum(per)}/秒 · 最高 5 层`;
      if (star === 2) return `范围加大 · 叠毒更快 · 每层毒 ${fmtNum(per)}/秒 · 最高 5 层`;
      if (star === 3) return `毒雾停留 7 秒持续叠毒 · 每层毒 ${fmtNum(per)}/秒 · 最高 5 层`;
      return `全屏毒雾 · 全体直接满层 5 层 · 每层毒 ${fmtNum(per)}/秒`;
    }
    case 6: { // 疾风波
      if (star === 1) return `小范围微击退 · 伤害 ${fmtNum(dmg)}`;
      if (star === 2) return `范围变大 · 击退更远 · 伤害 ${fmtNum(dmg)}`;
      if (star === 3) return `大范围强击退 · 伤害 ${fmtNum(dmg)}`;
      return `三阵龙卷依次向右吹 · 每阵伤害 ${fmtNum((n.dmg ?? 800) * 2 * RM)} · 概率卷起怪物向后抛`;
    }
    default:
      return "";
  }
}

export interface Activity {
  level: number;
  text: string;
  weapon?: number;
  coins?: number;
  // 宠物币 activity reward (pet shop currency).
  petCoins?: number;
}

export const ACTIVITIES: Activity[] = [
  { level: 2, text: "通关第 2 关：120 游戏币 + 30 宠物币", coins: 120, petCoins: 30 },
  { level: 5, text: "通关第 5 关：月蚀法杖 + 40 宠物币", weapon: 4, petCoins: 40 },
  { level: 10, text: "通关第 10 关：圣光法杖 + 60 宠物币", weapon: 6, petCoins: 60 },
  { level: 15, text: "通关第 15 关：古龙法杖 + 80 宠物币", weapon: 7, petCoins: 80 },
  { level: 20, text: "通关第 20 关：500 游戏币 + 100 宠物币", coins: 500, petCoins: 100 },
];

// ---------- balance scale (2026-12-20, user: 高塔满配最少15万血，
// 怪物血量/伤害、高塔血量、主角平A、卡牌伤害做平衡） ----------
// Every combat number (tower HP, monster HP/damage/shield, weapon
// 平A, card damage/DoT, pet damage, flat lottery bonuses) sits on
// one x40 scale vs the original tuning, so early-game ratios are
// unchanged (level 1: tower 20,800, 骷髅士兵 3,680 HP, 平A 920 =
// 4 hits, 蝙蝠 leak 280) while the full build lands where the user
// asked: tower level 10 + flat bonus + all % bonuses =
// (53,200 + 12,000) x 2.45 = 159,740 HP (>= 150,000).
// The late-game curves were rebalanced on top of the rescale,
// because the old growth rates had drifted apart (level 200 full
// build before: tower 3,994 vs Boss 103,229 HP hitting for 96
// after armor = 42 hits, 平A 104/hit = ~1,000 hits on the Boss,
// max card ~60,000 = 58% of Boss HP):
//   - monster HP growth trimmed (levelScaling hpMul x2.9 -> x2.6,
//     buff hpPct +260% -> +200%): Boss ~3,085,000 HP at 200/30;
//   - monster damage gains a late boost (engine spawnMonster
//     x(1 + 0.9t^2)): Boss hits ~13,000 raw / ~7,300 through full
//     armor = ~22 hits on the full tower, elite leaks ~4% each;
//   - 平A growth raised (engine aaScale + 6.5t^2, aaResist cap
//     65% -> 35%, flatAa 120/level): full 平A ~23,600/hit
//     (蝙蝠 2.6 hits, 骷髅 6.3 hits, Boss ~82 hits solo);
//   - card growth trimmed (engine powerScale 0.5 -> 0.42 log
//     coefficient, wave factor 3.5% -> 1.5%/wave, %-of-max-HP
//     damage no longer double-scaled by powerScale): full
//     终焉之箭 ~1,382,000 = ~45% of Boss HP, 爆裂火球 ~100,000
//     per target. Anchors verified by simulation at levels
//     1/3/5/30/65/100/150/200, new / mid / full builds.
// Later the same day the user fixed the three-layer endgame on top
// of this scale (see monsterBuffs / BOSS_DAMAGE_IMMUNITY / the
// 术法灭小 gem): late 小怪 are conventionally unkillable and die to
// the weapon core's instant-kill, 精英 never eat instant-kill and
// are tanked + control-chained + poured down by legendaries, and
// Bosses immunize 45%->80% of every hit while legendary damage came
// down — so the 蝙蝠 2.6-hits / 终焉 45% anchors above describe the
// pre-layer scale, not the current late game.
// Tower HP constants carry COMBAT_SCALE directly (2026-12-25
// x10000 magnitude pass): base 20,800 -> 2.08亿， per level
// 3,600 -> 3600万， full build 159,740 -> 15.97亿. Ratios against
// monster damage are exactly as calibrated above.
export const TOWER_BASE_HP = 20800 * COMBAT_SCALE;
export const TOWER_HP_PER_LEVEL = 3600 * COMBAT_SCALE;
export const TOWER_UPGRADE_COST = (level: number) => 150 + (level - 1) * 120;
export const LEVEL_REWARD = (levelIndex: number) => 100 + Math.round(Math.sqrt(levelIndex) * 60);
// Normal-card draw interval (user rule, 2026-12-11: slowed to 8s
// per card). At 8s per card (plus the 3-card opening hand and the
// merge bonuses) the element economy runs slower than the original
// 3s tuning — the first 高级 skill card takes a few minutes of
// draws and merges to afford, legendaries later still.
export const NORMAL_CARD_INTERVAL = 8;
// In-battle hand cap (user rule, 2026-12-21): a new player starts
// at 6 normal cards; the 抽奖「手牌上限」bonus raises it slowly to
// 10 (Lv0-2: 6, Lv3-4: 7, Lv5-7: 8, Lv8-9: 9, Lv10: 10 — see
// handLimitForLevel). The draw timer keeps running on a full hand
// and a card drawn into a full hand is discarded outright （不存、
// 不合成、错过就没了）. Merging is immediate （三张立刻合成）: 3 same
// name+star in hand fuse at once (chaining included), full hand or
// not; only the card drawn into an already-full hand is discarded
// unmerged.
export const NORMAL_HAND_LIMIT_BASE = 6;
export const NORMAL_HAND_LIMIT_MAX = 10;

// Hand cap for a 抽奖「手牌上限」level (0-10). Thresholds at
// Lv3/5/8/10, +1 card each: 6 -> 7 -> 8 -> 9 -> 10.
export function handLimitForLevel(level: number): number {
  const lv = Math.max(0, Math.min(10, Math.floor(level) || 0));
  if (lv >= 10) return 10;
  if (lv >= 8) return 9;
  if (lv >= 5) return 8;
  if (lv >= 3) return 7;
  return NORMAL_HAND_LIMIT_BASE;
}

// Next level at which the hand cap grows (null at max), so the
// lottery card can always show what the next threshold buys —
// levels between thresholds are never a silent dead档.
export function handLimitNextThreshold(
  level: number,
): { level: number; limit: number } | null {
  const lv = Math.max(0, Math.min(10, Math.floor(level) || 0));
  for (const threshold of [3, 5, 8, 10]) {
    if (lv < threshold) return { level: threshold, limit: handLimitForLevel(threshold) };
  }
  return null;
}

// ---------- elements （金木水火土风） & particles （颗粒） ----------
// Gaining a normal card grants particles of that card's element;
// merging grants bonus particles; every 10 particles convert into 1
// whole element (overflow particles are kept). EVERY manual cast
// of a skill card consumes whole elements (SKILL_COSTS); only the
// automatic CD-loop re-casts from the top bar are free.
// Six elements: the classic 金木水火土 plus 风 (wind), added when
// 击退波 was redesigned into the wind card 疾风波. No skill card's
// printed cost includes wind; instead, wind is the universal
// substitute (2026-12-24): after paying every printed element the
// player actually has, each missing printed element can be covered
// by WIND_SUBSTITUTE_RATE wind elements. This gives 疾风波 output a
// real sink without rewriting any card's cost table or slowing the
// existing deck rhythm.
export type ElementKey = "metal" | "wood" | "water" | "fire" | "earth" | "wind";

export const ELEMENT_ORDER: ElementKey[] = ["metal", "wood", "water", "fire", "earth", "wind"];

export const ELEMENT_META: Record<ElementKey, { label: string; color: string }> = {
  metal: { label: "金", color: "#facc15" },
  wood: { label: "木", color: "#4ade80" },
  water: { label: "水", color: "#38bdf8" },
  fire: { label: "火", color: "#c25e33" },
  earth: { label: "土", color: "#d6a35c" },
  wind: { label: "风", color: "#5eead4" },
};

export const PARTICLES_PER_ELEMENT = 10;
export const PARTICLES_PER_CARD_GAIN = 5;
export const PARTICLES_MERGE_TO_2 = 5;
export const PARTICLES_MERGE_TO_3 = 10;
export const PARTICLES_MERGE_TO_4 = 15;

// Which element each normal card belongs to (user-fixed mapping;
// 修复术/箭矢齐射 removed, 疾风波 is the wind card).
export const NORMAL_ELEMENT: Record<number, ElementKey> = {
  1: "fire", // 小火球
  2: "water", // 冰锥术
  3: "wood", // 藤蔓毒刺
  4: "metal", // 闪电箭
  5: "earth", // 毒雾
  6: "wind", // 疾风波（风系）
};

// Whole-element cost charged on EVERY manual cast of a skill card
// (user-fixed table). Auto CD-loop re-casts never consume elements.
export const SKILL_COSTS: Record<number, Partial<Record<ElementKey, number>>> = {
  1: { wood: 3, water: 2 }, // 月光藤蔓
  2: { water: 4, metal: 1 }, // 恶魔齿轮
  3: { metal: 3, fire: 2 }, // 圣光锁链
  4: { water: 3, earth: 2 }, // 迷雾领域
  5: { fire: 3, earth: 2 }, // 爆裂火球
  6: { metal: 3, water: 2 }, // 雷电连锁
  7: { metal: 2, wood: 2, water: 1 }, // 奥术箭雨
  8: { wood: 3, metal: 2 }, // 精灵贯穿箭
  9: { metal: 3, water: 3, earth: 2 }, // 时间停滞
  10: { wood: 5, earth: 3 }, // 世界树根须
  11: { water: 4, earth: 2, fire: 2 }, // 月蚀领域
  12: { earth: 3, fire: 3, metal: 2 }, // 放逐之门
  13: { fire: 4, earth: 4 }, // 陨星坠落
  14: { metal: 4, fire: 3 }, // 圣光审判
  15: { wood: 3, fire: 3, earth: 2 }, // 古龙吐息
  16: { metal: 4, wood: 2, earth: 2 }, // 终焉之箭
};

// Wind substitute rate: 2 wind elements cover 1 missing printed
// element on a manual skill cast. Printed wind (if a future card
// ever costs wind directly) is paid first and never double-counted.
export const WIND_SUBSTITUTE_RATE = 2;

// 特殊装备 · 开局抽卡匣 (user design 2026-12-16, implemented
// 2026-12-24): a one-time coin purchase. When carried into a real
// battle (formal level / daily dungeon / world challenge, not the
// training camp), it draws 6 extra normal cards on top of the usual
// 3-card opening hand. Elements are uniform random; stars are
// 1★ 70% / 2★ 25% / 3★ 5% and never the 4★ maximum. The cards are
// ordinary hand cards: they grant their element particles and take
// part in the immediate three-of-a-kind merge.
export const SPECIAL_GEAR_PRICE = 600;
export const SPECIAL_GEAR_OPENING_CARDS = 6;
export const SPECIAL_GEAR_STAR_WEIGHTS = [70, 25, 5] as const; // 1★ / 2★ / 3★

// ---------- card ranks （升阶） ----------
// Skill cards （高级/传说） have a permanent rank from 1 to 5; normal
// cards go 1 to 100 (user-fixed 2026-12-18: 普通卡阶位增加到100阶）.
// Ranks are stored in the account save and bought with 卡牌碎片
// (card fragments), granted at battle settlement. In battle, a
// normal card also has a temporary star level from merging; the
// permanent rank is the base and always applies on top of the star
// level. Normal ranks 1-5 keep their original numbers exactly
// (effect multiplier, power, and the old 五阶 = 120,000 power), so
// nobody is nerfed; ranks 6-100 are the long tail on top.

export const RANK_MAX = 5; // skill cards （高级/传说）
export const NORMAL_RANK_MAX = 100; // normal cards, per star level
export const RANK_NAMES = ["一阶", "二阶", "三阶", "四阶", "五阶"];

// Normal-card ranks are PER STAR LEVEL (user-fixed 2026-12-18:
// 不同星数都要能升阶）: each of the 6 normal cards has four
// independent rank tracks (1星白/2星蓝/3星紫/4星金）, 24 tracks in
// all, stored flat at index (cardId-1)*4 + (star-1). Battle reads
// the track matching the hand card's current star. Legacy saves
// carry 6 entries (one rank per card); that rank seeds all four
// star tracks, so existing progress and power are preserved.
export function normalRankIndex(cardId: number, star: number): number {
  const s = Math.max(1, Math.min(NORMAL_STAR_MAX, Math.floor(star) || 1));
  return (cardId - 1) * NORMAL_STAR_MAX + (s - 1);
}

export function normalRankOf(ranks: number[] | undefined, cardId: number, star: number): number {
  if (!ranks) return 1;
  const value =
    ranks.length >= NORMAL_CARDS.length * NORMAL_STAR_MAX
      ? ranks[normalRankIndex(cardId, star)]
      : ranks[cardId - 1];
  return Math.max(1, Math.min(NORMAL_RANK_MAX, Math.floor(value ?? 1) || 1));
}

// Any stored shape -> the current 24-track layout (legacy 6-entry
// ranks replicate across the four stars; missing entries = 1阶）.
export function normalizeNormalRankTracks(ranks: number[] | undefined): number[] {
  return NORMAL_CARDS.flatMap((card) =>
    Array.from({ length: NORMAL_STAR_MAX }, (_, i) => normalRankOf(ranks, card.id, i + 1)),
  );
}

// Display label for a normal card's rank (1阶 .. 100阶）.
export function normalRankLabel(rank: number): string {
  return `${Math.max(1, Math.min(NORMAL_RANK_MAX, Math.floor(rank) || 1))}阶`;
}

// Cost in fragments to go from `rank` to `rank + 1`.
export function skillRankUpCost(card: SkillCard, rank: number): number {
  return (card.tier === "传说" ? 25 : 15) * rank;
}
// Normal cards: 4 + rank/5 fragments (1→2阶 4 碎片， 99→100阶 23
// 碎片； 1→100阶 one card totals 1,346 fragments — a long-term
// grind at ~14-24 fragments per clear,拟定待调）.
export function normalRankUpCost(rank: number): number {
  return 4 + Math.floor(Math.max(1, rank) / 5);
}

// ---------- settlement rewards （通关全给 / 失败按波数比例） ----------
// No star ratings: clearing all 30 waves pays the FULL reward; a loss
// pays the same reward scaled by waves held / 30 (held = earliest
// uncleared wave - 1, see engine heldWaves). One rule for all three
// currencies — coins, fragments and crystal balls — so the result
// screen can state it in one line.
export function rewardShare(won: boolean, wavesHeld: number): number {
  if (won) return 1;
  return Math.max(0, Math.min(WAVES_PER_LEVEL, wavesHeld)) / WAVES_PER_LEVEL;
}

// Full-clear coin reward before the lottery 金币获取 multiplier.
export function fullCoinReward(level: number): number {
  return Math.round(LEVEL_REWARD(level - 1) * levelScaling(level).rewardMul);
}

export function coinReward(won: boolean, wavesHeld: number, level: number, coinGain = 0): number {
  return Math.floor(fullCoinReward(level) * (1 + coinGain) * rewardShare(won, wavesHeld));
}

// Full-clear fragments, scaled by the level's difficulty band.
export function fullFragmentReward(level: number): number {
  const diffBonus = { normal: 0, hard: 3, nightmare: 10 }[difficultyForLevel(level)];
  return 14 + diffBonus;
}

export function fragmentReward(won: boolean, wavesHeld: number, level: number): number {
  return Math.floor(fullFragmentReward(level) * rewardShare(won, wavesHeld));
}

// 魔法水晶球 (crystal balls): the lottery currency. Bought with coins
// in limited quantity (daily cap below) and granted by level rewards —
// full clear pays the band amount, a loss pays the wave share.
export const CRYSTAL_BALL_PRICE = 60;
export const CRYSTAL_BALL_DAILY_LIMIT = 30;

export function fullCrystalBallReward(level: number): number {
  return { normal: 3, hard: 5, nightmare: 8 }[difficultyForLevel(level)];
}

export function crystalBallReward(won: boolean, wavesHeld: number, level: number): number {
  return Math.floor(fullCrystalBallReward(level) * rewardShare(won, wavesHeld));
}

// 宠物币 (pet coins): the pet shop's special currency — earned from
// battle settlement only (never bought with coins), full clear pays
// the band amount, a loss pays the wave share, same rule as above.
export function fullPetCoinReward(level: number): number {
  return { normal: 20, hard: 30, nightmare: 50 }[difficultyForLevel(level)];
}

export function petCoinReward(won: boolean, wavesHeld: number, level: number): number {
  return Math.floor(fullPetCoinReward(level) * rewardShare(won, wavesHeld));
}

// 宠物币 sources (user, 2026-12-18): 通关 settlement above, Boss
// kills, 活动 rewards (ACTIVITIES petCoins), 每日副本 (3 runs a day,
// full clear pays PET_DUNGEON_REWARD, a loss pays the wave share),
// 挂机 idle accrual, and 分解 (decomposing a pet refunds coins).
// Daily coin budget ≈ 每日副本 40x3 + 挂机 24 + one normal clear 20
// = 164, before Boss/activity extras. The dungeon is also the main
// pet source now: each run drops PET_DUNGEON_DROPS_PER_RUN pets at
// high realms directly (user-fixed 2026-12-18 — 每天3次、每把8只、
// 直接掉高境界宠物，10点升境界保持不变； drop table below by
// PET_SPECIES), so realm progression no longer needs years of
// swallowing shop-bought 恶魔 pets.
export const PET_COIN_BOSS_KILL = 10;
export const PET_DUNGEON_REWARD = 40;
export const PET_DUNGEON_RUNS_PER_DAY = 3;
export const PET_DUNGEON_DROPS_PER_RUN = 8;
// 挂机： 1 coin per 30 minutes, accrual capped at 24 (12 hours).
// Claiming only advances the anchor by the whole 30-minute blocks
// actually paid out, so a sub-30-minute remainder keeps accruing
// toward the next coin （零头保留）. Once the cap is full, further
// offline time does NOT accrue （满后不再累计）: a claim that pays
// the cap after over-cap time resets the anchor to now, and the
// panel copy says so.
export const PET_IDLE_MS_PER_COIN = 30 * 60 * 1000;
export const PET_IDLE_CAP = 24;

export function idlePetCoins(lastClaimAt: number, now: number): number {
  if (!lastClaimAt || lastClaimAt > now) return 0;
  return Math.min(PET_IDLE_CAP, Math.floor((now - lastClaimAt) / PET_IDLE_MS_PER_COIN));
}

// One idle claim: coins paid plus the anchor to store. Below the
// cap the anchor moves forward by exactly coins x 30min, keeping
// the remainder; past the cap the over-cap time is dropped
// （满后不再累计） and the anchor restarts at `now`.
export function idlePetClaim(
  lastClaimAt: number,
  now: number,
): { coins: number; nextAnchor: number; capped: boolean } {
  if (!lastClaimAt || lastClaimAt > now) return { coins: 0, nextAnchor: lastClaimAt, capped: false };
  const raw = Math.floor((now - lastClaimAt) / PET_IDLE_MS_PER_COIN);
  if (raw > PET_IDLE_CAP) return { coins: PET_IDLE_CAP, nextAnchor: now, capped: true };
  return {
    coins: raw,
    nextAnchor: lastClaimAt + raw * PET_IDLE_MS_PER_COIN,
    capped: raw >= PET_IDLE_CAP,
  };
}

// ---------- 挂机奖励 + 一键扫荡 (2026-12-24) ----------
// The long level countdowns stay exactly as designed (75-125:
// 3500 s, 126+: 1500 s — they stop a complete control chain from
// grinding a level forever). What changes is that cleared levels
// now keep paying without replaying them:
//   * 扫荡： each cleared level can be swept 3 times a day for its
//     full-clear settlement reward, instantly. Sweeping never
//     changes progress and never pays activity first-clear rewards.
//   * 挂机奖励： based on the HIGHEST cleared level, accrues online
//     and offline up to 24 hours, then stops until claimed.
// Rates are deliberately per-currency: fragments (the 35,504-piece
// full-rank grind) pay 200% of a clear per hour so the output
// finally matches the designed battle length, while crystal balls
// and pet coins — currencies with their own shops/caps — pay a
// smaller share so idle time cannot blow through those economies.
// Coins and fragments include the same 抽奖 gains as a real clear.
export const SWEEP_RUNS_PER_LEVEL_PER_DAY = 3;
export const IDLE_REWARD_CAP_MS = 24 * 60 * 60 * 1000;
export const IDLE_COIN_RATE = 0.5;
export const IDLE_FRAGMENT_RATE = 2;
export const IDLE_CRYSTAL_BALL_RATE = 0.25;
export const IDLE_PET_COIN_RATE = 0.2;

export interface ClearReward {
  coins: number;
  fragments: number;
  crystalBalls: number;
  petCoins: number;
}

const ZERO_CLEAR_REWARD: ClearReward = {
  coins: 0,
  fragments: 0,
  crystalBalls: 0,
  petCoins: 0,
};

export function highestClearedLevel(
  progress: Array<{ level: number; waves: number }> | undefined,
): number {
  return (progress ?? []).reduce(
    (max, entry) =>
      entry.waves >= WAVES_PER_LEVEL && entry.level > max ? entry.level : max,
    0,
  );
}

// The exact full-clear settlement a sweep pays: same coin/fragment
// lottery gains as handleFinish, full crystal balls, and full pet
// coins including the single Boss kill. Kill coins and activity
// rewards are not part of a sweep.
export function fullClearReward(
  level: number,
  coinGain = 0,
  fragmentGain = 0,
): ClearReward {
  const lv = Math.max(1, Math.min(200, Math.floor(level) || 1));
  return {
    coins: coinReward(true, WAVES_PER_LEVEL, lv, coinGain),
    fragments: Math.round(fullFragmentReward(lv) * (1 + fragmentGain)),
    crystalBalls: fullCrystalBallReward(lv),
    petCoins: fullPetCoinReward(lv) + PET_COIN_BOSS_KILL,
  };
}

// Idle output per hour at the highest cleared level. Pet coins use
// the clear's base amount (not the Boss bonus); crystal balls pay
// at least 1/hour once any level is cleared.
export function idleHourlyReward(
  highestCleared: number,
  coinGain = 0,
  fragmentGain = 0,
): ClearReward {
  if (highestCleared < 1) return { ...ZERO_CLEAR_REWARD };
  const lv = Math.min(200, Math.floor(highestCleared));
  return {
    coins: Math.floor(fullCoinReward(lv) * IDLE_COIN_RATE * (1 + coinGain)),
    fragments: Math.floor(
      fullFragmentReward(lv) * IDLE_FRAGMENT_RATE * (1 + fragmentGain),
    ),
    crystalBalls: Math.max(
      1,
      Math.floor(fullCrystalBallReward(lv) * IDLE_CRYSTAL_BALL_RATE),
    ),
    petCoins: Math.floor(fullPetCoinReward(lv) * IDLE_PET_COIN_RATE),
  };
}

export function idleAccruedMs(idleRewardAt: number, now: number): number {
  if (!idleRewardAt || idleRewardAt > now) return 0;
  return Math.min(IDLE_REWARD_CAP_MS, now - idleRewardAt);
}

export function idleClaimReward(
  highestCleared: number,
  idleRewardAt: number,
  now: number,
  coinGain = 0,
  fragmentGain = 0,
): ClearReward {
  const hours = idleAccruedMs(idleRewardAt, now) / 3_600_000;
  const hourly = idleHourlyReward(highestCleared, coinGain, fragmentGain);
  return {
    coins: Math.floor(hourly.coins * hours),
    fragments: Math.floor(hourly.fragments * hours),
    crystalBalls: Math.floor(hourly.crystalBalls * hours),
    petCoins: Math.floor(hourly.petCoins * hours),
  };
}

export function clearRewardTotal(reward: ClearReward): number {
  return reward.coins + reward.fragments + reward.crystalBalls + reward.petCoins;
}

// Fragments still needed to max every card: all 24 normal-card
// star tracks to 100阶 plus all 16 skill cards to 五阶. A fresh
// account needs 35,504 (32,304 normal + 3,200 skill).
export function remainingRankFragments(
  normalRanks: number[] | undefined,
  skillRanks: number[] | undefined,
): number {
  let total = 0;
  for (const rank of normalizeNormalRankTracks(normalRanks)) {
    for (let r = rank; r < NORMAL_RANK_MAX; r++) total += normalRankUpCost(r);
  }
  for (const card of SKILL_CARDS) {
    const rank = Math.max(
      1,
      Math.min(RANK_MAX, Math.floor(skillRanks?.[card.id - 1] ?? 1) || 1),
    );
    for (let r = rank; r < RANK_MAX; r++) total += skillRankUpCost(card, r);
  }
  return total;
}

// 分解 refund: half the shop price back, plus realm/points value —
// a 魔神永恒 decomposes for 60 + 75 = 135.
export function petDecomposeValue(pet: { speciesId: number; realm: number; points: number }): number {
  const species = PET_SPECIES.find((sp) => sp.id === pet.speciesId);
  const price = species ? PET_QUALITY_META[species.quality].price : 10;
  return Math.floor(price / 2) + Math.max(0, Math.min(5, pet.realm)) * 15 + Math.max(0, Math.min(9, pet.points));
}

// Battle multipliers from a card's permanent rank.
export function skillRankMults(rank: number): { dmg: number; ctrl: number; range: number; cd: number } {
  const r = Math.max(1, Math.min(RANK_MAX, rank)) - 1;
  return { dmg: 1 + 0.15 * r, ctrl: 1 + 0.12 * r, range: 1 + 0.06 * r, cd: 1 - 0.04 * r };
}
export function normalRankMult(rank: number): number {
  const r = Math.max(1, Math.min(NORMAL_RANK_MAX, rank));
  // Ranks 1-5 keep the original curve (五阶 = 1.8x); each rank past
  // 5 adds +3.5%, so 100阶 = 1.8 + 0.035*95 ≈ 5.13x base effect.
  return r <= RANK_MAX ? 1 + 0.2 * (r - 1) : 1.8 + 0.035 * (r - RANK_MAX);
}

// Radius growth for the area normal cards （冰锥/毒刺/毒雾）: ranks
// 1-5 keep the original +5%/rank （五阶 = 1.2x), past 5 only
// +0.5%/rank so 100阶 = 1.675x instead of a screen-wide 5.95x.
// Engine cast radius and the Battle drag preview both read this.
export function normalRankRangeMult(rank: number): number {
  const r = Math.max(1, Math.min(NORMAL_RANK_MAX, rank));
  return r <= RANK_MAX ? 1 + 0.05 * (r - 1) : 1.2 + 0.005 * (r - RANK_MAX);
}

// Single source of truth for the ground-zone radius of 藤蔓毒刺 (3)
// and 毒雾 (5): the engine's cast zone and the Battle drag-preview
// ring both call this, so preview == actual at every rank/star.
// 4-star forms cover the whole road at their fixed base radius;
// 1-3 stars grow only by the capped normalRankRangeMult (100阶 =
// 1.675x), never the old uncapped 1 + 0.05*(rank-1) (100阶 = 5.95x)
// the engine used while the preview already showed the cap.
export function normalZoneRadius(cardId: number, star: number, rank: number): number {
  const table = cardId === 3 ? NORMAL_THORN_R : NORMAL_POISON_R;
  const base = table[star - 1] ?? (cardId === 3 ? 78 : 72);
  return star >= 4 ? base : base * normalRankRangeMult(rank);
}

// ---------- 暴击上限 (crit caps, 2026-12-20, user: 压暴伤上限，
// 别让终焉一发秒 Boss，平衡暴击堆叠） ----------
// Crit rate / crit damage stack from THREE systems (lottery +
// gems + clothing). Uncapped, a full build reached 58% crit rate
// and a 3.8x crit multiplier (base 150% + lottery 80% + rainbow
// gem 90% + Lv5 crown 60%), so a crit 终焉之箭 (~1,382,000
// non-crit = 45% of the level-200 Boss's ~3,085,000 HP) dealt
// ~5,250,000 and one-shot the Boss. The three sources keep their
// printed values, but the SUMMED bonus now diminishes:
//   - crit damage bonus: the first +20% counts in full, the
//     excess counts at 1/8, hard cap +50% (multiplier cap 200%).
//     Full build: raw +230% -> effective +46.25% -> 196% crits,
//     and every source still adds something (no dead stat).
//   - crit rate: the first 30% counts in full, the excess at
//     1/2, hard cap 50%. Full build: raw 58% -> effective 44%.
// A full-build crit 终焉之箭 is then ~2,712,000 = 88% of Boss HP
// — still no one-shot, but 月蚀领域易伤 (+30% card damage) or
// 麒麟易伤 (+60% all damage) stacked on top could push one hit
// past 100%. The first fix was an 85% single-hit cap; the user
// corrected that on 2026-12-20: Boss 免伤 means PERMANENT
// proportional immunity on every hit (their example: 100 damage
// in, 90% immunized, 10 dealt — the 90% was only an example).
// So the cap is gone and Bosses instead immunize a permanent
// share of every conventional damage instance from spawn to
// death — 10% on the first Boss, ramping with the strength curve
// to 90% at level 200 wave 30 (the x5 + Boss extra tier only land
// in full late; see monsterStrengthMult / bossWardPct above)
// (monsterBuffs bossWardPct; BOSS_DAMAGE_IMMUNITY is that late
// maximum) — 平A, skill and normal cards, DoT, control drain,
// pet damage, %-of-max-HP damage and banish return damage alike;
// reaction damage settles clean off the triggering hit's actual
// dealt damage, so the ward is honoured exactly once there too —
// while legendary flat/zone damage came down 10%
// and legendary %-of-max-HP damage 50-67% at the same time
// (SKILL_NUMBERS), sustained DoT/control ticks halved, and
// same-card CD loops stack with diminishing returns
// (LOOP_STACK_FACTOR). Neither side carries the balance alone:
// the two strongest legendaries （终焉之箭 + 放逐之门） at full
// build vs the level-200 Boss removed 4.0% non-crit and 13.1%
// double-crit under 月蚀 + 麒麟 double vulnerability at the old
// 13,980,506 HP / 88% immunity. Card-pool multi-reactions
// (2026-12-21) pushed a 陨星+终焉 double-crit double-vulnerability
// volley with a full pool to 51.4%, so the Boss tier was raised
// instead of nerfing reactions: 16.78M HP / 90% immunity, volley
// 40.5%, pre-stacked-loop full-build kill 131-178 s — the
// countdown/CD loops still run for several rounds, by design. Training dummies are exempt so the camp still
// shows true card numbers; elites get 精英韧性 instead (see
// monsterBuffs), and no instant-kill effect ever applies to a
// Boss or an elite.
export const CRIT_BASE_MULT = 1.5;
export const CRIT_DMG_FULL_BONUS = 0.2;
export const CRIT_DMG_EXCESS_RATE = 1 / 8;
export const CRIT_DMG_BONUS_CAP = 0.5; // multiplier cap 200%
export const CRIT_RATE_FULL = 0.3;
export const CRIT_RATE_EXCESS_RATE = 1 / 2;
export const CRIT_RATE_CAP = 0.5;
export const BOSS_DAMAGE_IMMUNITY = BOSS_WARD_MAX; // 0.90, level-200 cap
// Same-card CD-loop stacking diminishing returns (2026-12-20): the
// first loop of a card is full strength, each additional loop of
// the SAME card multiplies damage / control / %-of-max-HP / shred
// by another 0.78. Multiple instances still coexist and loop
// forever (the countdown design), but five stacked 终焉之箭 loops
// no longer delete a Boss in the two seconds after it spawns —
// the loops have to keep running through several rounds.
export const LOOP_STACK_FACTOR = 0.78;
// 月蚀法杖 no longer instant-kills on its own (that bypassed the
// weapon core entirely); it amplifies the core gem instead, and
// only when the gem is actually socketed.
export const MOON_STAFF_EXECUTE_BONUS = 0.08;

// Effective crit-damage bonus from the summed raw bonus of all
// three systems (fraction: 0.4625 = +46.25% over the 150% base).
export function effectiveCritDmgBonus(rawBonus: number): number {
  const b = Math.max(0, rawBonus);
  const eff =
    b <= CRIT_DMG_FULL_BONUS
      ? b
      : CRIT_DMG_FULL_BONUS + (b - CRIT_DMG_FULL_BONUS) * CRIT_DMG_EXCESS_RATE;
  return Math.min(CRIT_DMG_BONUS_CAP, eff);
}

export function critMultiplier(rawBonus: number): number {
  return CRIT_BASE_MULT + effectiveCritDmgBonus(rawBonus);
}

// Effective crit rate from the summed raw rate of all three
// systems (fraction: 0.44 = 44%).
export function effectiveCritRate(rawRate: number): number {
  const r = Math.max(0, rawRate);
  const eff =
    r <= CRIT_RATE_FULL ? r : CRIT_RATE_FULL + (r - CRIT_RATE_FULL) * CRIT_RATE_EXCESS_RATE;
  return Math.min(CRIT_RATE_CAP, eff);
}

// ---------- 抽奖加成 (lottery bonuses, 2026-12-18) ----------
// 30 permanent bonuses in five qualities (user-fixed split):
// 红 5 / 金 7 / 紫 8 / 蓝 6 / 白 4. The five reds are the user's:
// 多目标攻击 / 暴击伤害 / 卡牌伤害 / Boss增伤 / 元素获取.
// 冷却缩减 / 控制时长 / 吸血 deliberately do NOT live here — the
// user is putting those three in another system.
// Each bonus levels 0..10 by drawing with 魔法水晶球 (crystal balls:
// bought with coins up to a daily limit, plus level-clear rewards —
// see CRYSTAL_BALL_* above; one ball per draw). Every level is a
// permanent, always-on effect in battle (engine.ts reads
// lotteryStats) and feeds the 抽奖加成 1,000,000 power slot:
// a maxed red is worth 80,000, gold 40,000, purple 25,000,
// blue 15,000, white 7,500 — 5×80k + 7×40k + 8×25k + 6×15k +
// 4×7.5k = exactly 1,000,000.
// The array ORDER is part of the save format (lotteryLevels is
// indexed by position) and of the server mirror in actions.ts —
// append-only, never reorder.
export type LotteryQuality = "red" | "gold" | "purple" | "blue" | "white";

export const LOTTERY_QUALITY_META: Record<
  LotteryQuality,
  { label: string; color: string; bg: string; powerMax: number; chance: number }
> = {
  red: { label: "红色", color: "#ff6b6b", bg: "rgba(250,82,82,0.16)", powerMax: 80_000, chance: 0.03 },
  gold: { label: "金色", color: "#ffd23f", bg: "rgba(255,210,63,0.14)", powerMax: 40_000, chance: 0.09 },
  purple: { label: "紫色", color: "#c084fc", bg: "rgba(192,132,252,0.14)", powerMax: 25_000, chance: 0.18 },
  blue: { label: "蓝色", color: "#60a5fa", bg: "rgba(96,165,250,0.14)", powerMax: 15_000, chance: 0.3 },
  white: { label: "白色", color: "#e2e8f0", bg: "rgba(226,232,240,0.10)", powerMax: 7_500, chance: 0.4 },
};

export const LOTTERY_QUALITY_ORDER: LotteryQuality[] = ["red", "gold", "purple", "blue", "white"];
export const LOTTERY_MAX_LEVEL = 10;
// Pity: this many draws without a gold-or-better forces the next
// draw to be gold or red (stored as lotteryPity in the save).
export const LOTTERY_PITY_LIMIT = 30;

export interface LotteryBonus {
  key: string;
  name: string;
  quality: LotteryQuality;
  icon: string;
  // Effect gained per level, in the unit `format` renders. Two
  // bonuses are threshold-shaped instead (multiTarget / handLimit)
  // and carry perLevel 0 with their own total formatter below.
  perLevel: number;
  unit: "%" | "flat" | "special";
  desc: string;
}

export const LOTTERY_BONUSES: LotteryBonus[] = [
  // 红 5（用户定）
  { key: "multiTarget", name: "多目标攻击", quality: "red", icon: "🎯", perLevel: 0, unit: "special", desc: "平A额外锁定更多目标（额外目标造成70%伤害；贯穿/连锁武器同步多打）" },
  { key: "critDmg", name: "暴击伤害", quality: "red", icon: "💥", perLevel: 8, unit: "%", desc: "暴击时伤害更高（基础暴击150%；三系统暴伤合计+20%内全额、超出按1/8生效，暴击倍率上限200%）" },
  { key: "cardDmg", name: "卡牌伤害", quality: "red", icon: "🃏", perLevel: 4, unit: "%", desc: "全部22张卡牌造成的伤害提高" },
  { key: "bossDmg", name: "Boss增伤", quality: "red", icon: "🐉", perLevel: 6, unit: "%", desc: "对Boss造成的全部伤害提高" },
  { key: "elementGain", name: "元素获取", quality: "red", icon: "🔮", perLevel: 6, unit: "%", desc: "获得元素颗粒时额外多得（发牌与合成都算）" },
  // 金 7
  { key: "critRate", name: "暴击率", quality: "gold", icon: "✨", perLevel: 2, unit: "%", desc: "平A与卡牌直接伤害有几率暴击（持续伤害不暴击；三系统暴击率合计30%内全额、超出减半，上限50%）" },
  { key: "attackSpeed", name: "攻击速度", quality: "gold", icon: "⚡", perLevel: 3, unit: "%", desc: "主角平A出手更快" },
  { key: "aaDmg", name: "平A伤害", quality: "gold", icon: "🪄", perLevel: 5, unit: "%", desc: "主角平A伤害提高" },
  { key: "eliteDmg", name: "精英增伤", quality: "gold", icon: "👑", perLevel: 5, unit: "%", desc: "对精英怪造成的全部伤害提高" },
  { key: "towerHp", name: "高塔血量", quality: "gold", icon: "🏰", perLevel: 5, unit: "%", desc: "高塔生命上限提高" },
  { key: "drawSpeed", name: "发牌速度", quality: "gold", icon: "🎴", perLevel: 4, unit: "%", desc: "普通卡发牌间隔缩短" },
  { key: "mergeParticles", name: "合成颗粒", quality: "gold", icon: "🧬", perLevel: 8, unit: "%", desc: "普通卡合成时额外多得元素颗粒" },
  // 紫 8
  { key: "coinGain", name: "金币获取", quality: "purple", icon: "🪙", perLevel: 6, unit: "%", desc: "击杀金币与通关金币奖励提高" },
  { key: "fragmentGain", name: "碎片获取", quality: "purple", icon: "🧩", perLevel: 6, unit: "%", desc: "战斗结算的卡牌碎片提高" },
  { key: "shieldBreak", name: "破盾", quality: "purple", icon: "🛡️", perLevel: 8, unit: "%", desc: "对怪物护盾造成的伤害提高" },
  { key: "dotDmg", name: "持续伤害", quality: "purple", icon: "🔥", perLevel: 6, unit: "%", desc: "燃烧、中毒等持续伤害提高" },
  { key: "controlDmg", name: "受控伤害", quality: "purple", icon: "⛓️", perLevel: 8, unit: "%", desc: "怪物被冻结/缠绕/麻痹期间持续掉血提高" },
  { key: "petCharge", name: "宠物充能", quality: "purple", icon: "🐾", perLevel: 10, unit: "%", desc: "平A命中给宠物技能充能更快" },
  { key: "towerRegen", name: "高塔回复", quality: "purple", icon: "💚", perLevel: 0.05, unit: "%", desc: "高塔每秒回复生命上限的一小部分" },
  { key: "towerArmor", name: "高塔减伤", quality: "purple", icon: "🧱", perLevel: 2, unit: "%", desc: "高塔受到的伤害降低" },
  // 蓝 6
  { key: "openingParticles", name: "开局颗粒", quality: "blue", icon: "🌱", perLevel: 1, unit: "flat", desc: "每局开局六种元素各多得颗粒" },
  { key: "handLimit", name: "手牌上限", quality: "blue", icon: "🖐️", perLevel: 0, unit: "special", desc: "普通卡手牌上限：新玩家基础 6 张，本加成 0–2 级 6 张、3–4 级 7 张、5–7 级 8 张、8–9 级 9 张、10 级 10 张；凑齐 3 张同名同星立刻合成升星，满手后右下角继续抽，抽到的直接丢弃" },
  { key: "waveHeal", name: "波次回复", quality: "blue", icon: "🌊", perLevel: 0.4, unit: "%", desc: "每守住一波，高塔回复生命" },
  { key: "splashRadius", name: "溅射范围", quality: "blue", icon: "💦", perLevel: 4, unit: "%", desc: "爆裂/月蚀/古龙法杖平A爆炸范围变大" },
  { key: "chainRange", name: "连锁范围", quality: "blue", icon: "🔗", perLevel: 4, unit: "%", desc: "连锁类平A与闪电卡跳跃得更远" },
  { key: "slowPotency", name: "减速效果", quality: "blue", icon: "🐌", perLevel: 3, unit: "%", desc: "所有减速效果更强（迷雾/藤蔓/寒霜等）" },
  // 白 4
  { key: "flatAa", name: "平A攻击", quality: "white", icon: "⚔️", perLevel: 120, unit: "flat", desc: "主角平A固定伤害提高" },
  { key: "flatTowerHp", name: "高塔生命", quality: "white", icon: "❤️", perLevel: 1200, unit: "flat", desc: "高塔生命上限固定提高" },
  { key: "eliteCoin", name: "精英金币", quality: "white", icon: "💰", perLevel: 8, unit: "%", desc: "击杀精英怪的金币提高" },
  { key: "bossCoin", name: "Boss金币", quality: "white", icon: "👛", perLevel: 10, unit: "%", desc: "击杀Boss的金币提高" },
];

// Extra 平A targets from 多目标攻击 level: thresholds, not linear
// (+1 at Lv1, +2 at Lv4, +3 at Lv7, +4 at Lv10).
export function multiTargetExtra(level: number): number {
  if (level >= 10) return 4;
  if (level >= 7) return 3;
  if (level >= 4) return 2;
  if (level >= 1) return 1;
  return 0;
}

export function lotteryLevelOf(levels: number[] | undefined, key: string): number {
  const idx = LOTTERY_BONUSES.findIndex((b) => b.key === key);
  if (idx < 0) return 0;
  return Math.max(0, Math.min(LOTTERY_MAX_LEVEL, Math.floor(levels?.[idx] ?? 0)));
}

// The player's current normal-card hand cap from their lottery
// levels (base 6, up to 10 at 手牌上限 Lv10). Every surface —
// battle draw pile, codex, deck panel — reads this, never a
// hard-coded 10.
export function currentHandLimit(levels: number[] | undefined): number {
  return handLimitForLevel(lotteryLevelOf(levels, "handLimit"));
}

// Human-readable total effect of one bonus at a level ("+24%",
// "+3 目标", "手牌上限 +1", …). Level 0 renders "未获得".
export function lotteryEffectText(bonus: LotteryBonus, level: number): string {
  if (bonus.key === "handLimit") {
    // Always show the live cap plus the next threshold, so levels
    // between thresholds (Lv1-2 still 6, Lv6-7 still 8…) say
    // exactly when the next card slot arrives.
    const limit = handLimitForLevel(level);
    const next = handLimitNextThreshold(level);
    return next
      ? `手牌上限 ${limit} 张（${next.level}级→${next.limit}张）`
      : `手牌上限 ${limit} 张（满级）`;
  }
  if (level <= 0) return "未获得";
  if (bonus.key === "multiTarget") return `平A额外 +${multiTargetExtra(level)} 个目标`;
  const total = bonus.perLevel * level;
  const num = Number.isInteger(total) ? total.toLocaleString("en-US") : total.toFixed(2).replace(/0$/, "");
  if (bonus.key === "towerRegen") return `每秒回复 ${num}% 塔血`;
  if (bonus.key === "waveHeal") return `每波回复 ${num}% 塔血`;
  if (bonus.key === "openingParticles") return `开局每种元素 +${num} 颗粒`;
  // Combat flat bonuses （平A攻击 / 高塔生命） display at the x10000
  // in-game magnitude; their table values stay pre-scale base.
  if (bonus.key === "flatAa" || bonus.key === "flatTowerHp")
    return `+${formatCombatNumber(total * COMBAT_SCALE)}`;
  return bonus.unit === "%" ? `+${num}%` : `+${num}`;
}

export function lotteryPerLevelText(bonus: LotteryBonus): string {
  if (bonus.key === "multiTarget") return "1/4/7/10级各+1目标";
  if (bonus.key === "handLimit") return "3/5/8/10级各+1张（6→10）";
  if (bonus.key === "flatAa" || bonus.key === "flatTowerHp")
    return `每级 +${formatCombatNumber(bonus.perLevel * COMBAT_SCALE)}`;
  const num = Number.isInteger(bonus.perLevel) ? `${bonus.perLevel}` : `${bonus.perLevel}`;
  return bonus.unit === "%" ? `每级 +${num}%` : `每级 +${num}`;
}

// Power from lottery levels alone (the 1,000,000 slot).
export function lotteryPower(levels: number[] | undefined): number {
  let total = 0;
  LOTTERY_BONUSES.forEach((b, i) => {
    const lv = Math.max(0, Math.min(LOTTERY_MAX_LEVEL, Math.floor(levels?.[i] ?? 0)));
    total += (LOTTERY_QUALITY_META[b.quality].powerMax / LOTTERY_MAX_LEVEL) * lv;
  });
  return Math.round(total);
}

export function lotteryRemaining(levels: number[]): number {
  return LOTTERY_BONUSES.reduce(
    (sum, _b, i) => sum + Math.max(0, LOTTERY_MAX_LEVEL - Math.floor(levels[i] ?? 0)),
    0,
  );
}

// One draw: pick a quality by the published chances (pity forces
// gold-or-better), then a uniform not-yet-maxed bonus of that
// quality; if that quality is fully maxed, fall through to the
// next quality that still has room. Returns the bonus index, or
// -1 when everything is maxed. `rng` is injectable for tests.
export function rollLottery(
  levels: number[],
  pity: number,
  rng: () => number = Math.random,
): { index: number; pity: number } {
  const room = (q: LotteryQuality) =>
    LOTTERY_BONUSES.map((b, i) => ({ b, i })).filter(
      ({ b, i }) => b.quality === q && Math.floor(levels[i] ?? 0) < LOTTERY_MAX_LEVEL,
    );
  if (lotteryRemaining(levels) <= 0) return { index: -1, pity };
  let quality: LotteryQuality;
  if (pity >= LOTTERY_PITY_LIMIT - 1) {
    // Guaranteed gold-or-better: red keeps its share of the pair.
    const redShare = LOTTERY_QUALITY_META.red.chance /
      (LOTTERY_QUALITY_META.red.chance + LOTTERY_QUALITY_META.gold.chance);
    quality = rng() < redShare ? "red" : "gold";
  } else {
    const roll = rng();
    let acc = 0;
    quality = "white";
    for (const q of LOTTERY_QUALITY_ORDER) {
      acc += LOTTERY_QUALITY_META[q].chance;
      if (roll < acc) {
        quality = q;
        break;
      }
    }
  }
  // Fall through qualities (best first from the rolled one down,
  // then wrap to the top) until one has a non-maxed bonus.
  const start = LOTTERY_QUALITY_ORDER.indexOf(quality);
  for (let step = 0; step < LOTTERY_QUALITY_ORDER.length; step++) {
    const q = LOTTERY_QUALITY_ORDER[(start + step) % LOTTERY_QUALITY_ORDER.length]!;
    const candidates = room(q);
    if (candidates.length) {
      const pick = candidates[Math.floor(rng() * candidates.length)]!;
      const gotGoldPlus = pick.b.quality === "red" || pick.b.quality === "gold";
      return { index: pick.i, pity: gotGoldPlus ? 0 : pity + 1 };
    }
  }
  return { index: -1, pity };
}

// Aggregated battle multipliers from the save's lottery levels.
// Fractions are plain ratios (0.24 = +24%); engine.ts and the
// settlement in App.tsx read exactly these fields.
export interface LotteryStats {
  multiTarget: number;
  critDmg: number;
  cardDmg: number;
  bossDmg: number;
  elementGain: number;
  critRate: number;
  attackSpeed: number;
  aaDmg: number;
  eliteDmg: number;
  towerHpPct: number;
  drawSpeed: number;
  mergeParticles: number;
  coinGain: number;
  fragmentGain: number;
  shieldBreak: number;
  dotDmg: number;
  controlDmg: number;
  petCharge: number;
  towerRegenPct: number;
  towerArmor: number;
  openingParticles: number;
  // Normal-card hand cap for this battle (base 6 + 手牌上限 bonus,
  // max 10) and the bonus part alone.
  handLimit: number;
  handLimitBonus: number;
  waveHealPct: number;
  splashRadius: number;
  chainRange: number;
  slowPotency: number;
  flatAa: number;
  flatTowerHp: number;
  eliteCoin: number;
  bossCoin: number;
}

export function lotteryStats(levels: number[] | undefined): LotteryStats {
  const lv = (key: string) => lotteryLevelOf(levels, key);
  const pct = (key: string) => {
    const bonus = LOTTERY_BONUSES.find((b) => b.key === key)!;
    return (bonus.perLevel * lv(key)) / 100;
  };
  return {
    multiTarget: multiTargetExtra(lv("multiTarget")),
    critDmg: pct("critDmg"),
    cardDmg: pct("cardDmg"),
    bossDmg: pct("bossDmg"),
    elementGain: pct("elementGain"),
    critRate: pct("critRate"),
    attackSpeed: pct("attackSpeed"),
    aaDmg: pct("aaDmg"),
    eliteDmg: pct("eliteDmg"),
    towerHpPct: pct("towerHp"),
    drawSpeed: pct("drawSpeed"),
    mergeParticles: pct("mergeParticles"),
    coinGain: pct("coinGain"),
    fragmentGain: pct("fragmentGain"),
    shieldBreak: pct("shieldBreak"),
    dotDmg: pct("dotDmg"),
    controlDmg: pct("controlDmg"),
    petCharge: pct("petCharge"),
    towerRegenPct: pct("towerRegen"),
    towerArmor: pct("towerArmor"),
    openingParticles: lv("openingParticles"),
    handLimit: handLimitForLevel(lv("handLimit")),
    handLimitBonus: handLimitForLevel(lv("handLimit")) - NORMAL_HAND_LIMIT_BASE,
    waveHealPct: pct("waveHeal"),
    splashRadius: pct("splashRadius"),
    chainRange: pct("chainRange"),
    slowPotency: pct("slowPotency"),
    // flatAa stays pre-scale base (damageMonster scales the whole
    // flat 平A sum once); flatTowerHp joins the already-scaled
    // tower base, so it carries COMBAT_SCALE here.
    flatAa: 120 * lv("flatAa"),
    flatTowerHp: 1200 * lv("flatTowerHp") * COMBAT_SCALE,
    eliteCoin: pct("eliteCoin"),
    bossCoin: pct("bossCoin"),
  };
}

// Effective tower max HP with lottery bonuses, the 高塔血量 gem
// and the 裤子 (clothing) bonus folded in.
export function effectiveTowerMax(
  base: number,
  levels: number[] | undefined,
  gemTowerHpPct = 0,
  clothingTowerHpPct = 0,
): number {
  const st = lotteryStats(levels);
  return Math.round(
    (base + st.flatTowerHp) * (1 + st.towerHpPct + gemTowerHpPct + clothingTowerHpPct),
  );
}


// ---------- 宠物系统 (pets, 2026-12-18) ----------
// User-fixed design: three qualities 星尘 / 月光 / 永恒； seven species
// （星尘： 小蝙蝠、史莱姆； 月光： 独角兽、精灵龙； 永恒： 古龙、凤凰、
// 麒麟）; six realms 恶魔 → 魔将 → 魔王 → 魔尊 → 魔皇 → 魔神. A pet
// rises a realm by SWALLOWING pets of the SAME realm (any species):
// 10 points per realm, one swallowed pet grants 1 + the points that
// pet itself had banked, a 10% crit grants +5 extra points, and a 1%
// roll raises the realm directly (banked points are kept). Overflow
// points carry into the next realm. Pets are bought in the pet shop
// with 宠物币 (pet coins, battle-settlement currency above); one pet
// is equipped （出战） and fights beside the elf, its skill cast from
// the battle pet button on the existing charge rule (100 landed 平A
// hits per charge, stockpile 4). Skill strength grows with realm.
export type PetQuality = "星尘" | "月光" | "永恒";

export const PET_QUALITY_META: Record<
  PetQuality,
  { color: string; bg: string; price: number }
> = {
  "星尘": { color: "#74c0fc", bg: "rgba(116,192,252,0.14)", price: 10 },
  "月光": { color: "#b197fc", bg: "rgba(177,151,252,0.14)", price: 40 },
  "永恒": { color: "#ffd23f", bg: "rgba(255,210,63,0.14)", price: 120 },
};
export const PET_QUALITY_ORDER: PetQuality[] = ["星尘", "月光", "永恒"];

// Realms 0..5. PET_REALM_MAX is 魔神 — nothing swallows past it.
export const PET_REALMS = ["恶魔", "魔将", "魔王", "魔尊", "魔皇", "魔神"] as const;
export const PET_REALM_MAX = PET_REALMS.length - 1;
export const PET_REALM_COLORS = ["#adb5bd", "#51cf66", "#4dabf7", "#9775fa", "#ff922b", "#fa5252"];
export const PET_POINTS_PER_REALM = 10;
export const PET_SWALLOW_CRIT_CHANCE = 0.1; // +5 extra points
export const PET_SWALLOW_DIRECT_CHANCE = 0.01; // realm up on the spot
export const PET_SWALLOW_CRIT_BONUS = 5;
// Starter grant so a fresh (or pre-pet-system) account can buy its
// first pet before its first clear; stored once, then it is just a
// balance like any other.
export const PET_COIN_STARTER = 50;
export const PET_INVENTORY_MAX = 300;

export interface PetSpecies {
  id: number;
  name: string;
  quality: PetQuality;
  icon: string;
  color: string;
  skillName: string;
  // Instance power at 魔神 before the formation slot scale
  // (100%/70%/40%): 星尘 900,000 / 月光 1,400,000 / 永恒
  // 2,000,000; the three slots together cap at 2,700,000.
  powerMax: number;
  desc: string;
}

export const PET_SPECIES: PetSpecies[] = [
  { id: 1, name: "小蝙蝠", quality: "星尘", icon: "🦇", color: "#9775fa", skillName: "血蝠噬咬", powerMax: 900_000, desc: "吸取多只怪物的血量，化作高塔护盾" },
  { id: 2, name: "史莱姆", quality: "星尘", icon: "💚", color: "#51cf66", skillName: "粘液喷吐", powerMax: 900_000, desc: "吐出粘液糊满全场，怪物全体减速" },
  { id: 3, name: "独角兽", quality: "月光", icon: "🦄", color: "#f783ac", skillName: "圣光治愈", powerMax: 1_400_000, desc: "圣光洒落，治疗高塔生命" },
  { id: 4, name: "精灵龙", quality: "月光", icon: "🐲", color: "#63e6be", skillName: "元素涌动", powerMax: 1_400_000, desc: "六种元素颗粒同时涌入，攒元素放技能" },
  { id: 5, name: "古龙", quality: "永恒", icon: "🐉", color: "#ff922b", skillName: "龙息喷吐", powerMax: 2_000_000, desc: "一口龙息扫过全场，伤害并点燃全体怪物" },
  { id: 6, name: "凤凰", quality: "永恒", icon: "🦅", color: "#fa5252", skillName: "涅槃之羽", powerMax: 2_000_000, desc: "预置涅槃：高塔血量归零时浴火复活" },
  { id: 7, name: "麒麟", quality: "永恒", icon: "🦁", color: "#ffd43b", skillName: "祥瑞镇压", powerMax: 2_000_000, desc: "祥瑞威压给 Boss 上易伤，受到的全部伤害提高" },
];

export function petSpeciesById(id: number): PetSpecies {
  return PET_SPECIES.find((p) => p.id === id) ?? PET_SPECIES[0]!;
}

export function petPrice(species: PetSpecies): number {
  return PET_QUALITY_META[species.quality].price;
}

// 每日副本 pet drops (user-fixed 2026-12-18): 3 runs a day, 8 pets
// per full clear, dropped at high realms directly — swallowing
// stays 10 points per realm, this is the output side that makes it
// reachable. Realm chances are a fitted starting point (待放验后调）:
// 魔将 55% / 魔王 32% / 魔尊 11% / 魔皇 2%, never 魔神 (the top realm
// is still earned by swallowing) and never 恶魔 (the shop sells
// those). Species is uniform over all 7. At 24 drops a day that is
// roughly 魔将 13 + 魔王 8 + 魔尊 2.6 + 魔皇 0.5 a day, putting one
// 魔神 at about two weeks of daily runs once crits/direct-ups count.
// A loss drops the wave share of 8 (same rule as the coin reward),
// so entering and dying on purpose farms nothing.
export const PET_DUNGEON_DROP_TABLE: { realm: number; chance: number }[] = [
  { realm: 1, chance: 0.55 }, // 魔将
  { realm: 2, chance: 0.32 }, // 魔王
  { realm: 3, chance: 0.11 }, // 魔尊
  { realm: 4, chance: 0.02 }, // 魔皇
];

export interface PetDungeonDrop {
  speciesId: number;
  realm: number;
}

export function petDungeonDropCount(won: boolean, wavesHeld: number): number {
  return Math.floor(PET_DUNGEON_DROPS_PER_RUN * rewardShare(won, wavesHeld));
}

export function rollPetDungeonDrops(
  count: number,
  rng: () => number = Math.random,
): PetDungeonDrop[] {
  return Array.from({ length: Math.max(0, Math.floor(count)) }, () => {
    let roll = rng();
    let realm = PET_DUNGEON_DROP_TABLE[PET_DUNGEON_DROP_TABLE.length - 1]!.realm;
    for (const entry of PET_DUNGEON_DROP_TABLE) {
      if (roll < entry.chance) {
        realm = entry.realm;
        break;
      }
      roll -= entry.chance;
    }
    const species = PET_SPECIES[Math.min(PET_SPECIES.length - 1, Math.floor(rng() * PET_SPECIES.length))]!;
    return { speciesId: species.id, realm };
  });
}

// One owned pet. `points` is progress toward the next realm (0..9);
// at 魔神 it is always 0. The save stores the whole inventory plus
// the equipped pet's uid.
export interface PetInstance {
  uid: string;
  speciesId: number;
  realm: number;
  points: number;
}

export interface SwallowResult {
  realm: number;
  points: number;
  // Points this swallow granted (0 on a direct realm-up roll).
  gain: number;
  kind: "normal" | "crit" | "direct";
  realmsUp: number;
}

// One swallow, user rules: food must be the same realm as the target
// (the caller enforces it); gain = 1 + food's banked points, 10%
// crit +5 extra, 1% direct realm-up keeping banked points. Overflow
// carries over, so one big swallow can cross two realms. `rng` is
// injectable for tests. Returns null at 魔神 (nothing left to gain).
export function swallowPet(
  target: PetInstance,
  food: PetInstance,
  rng: () => number = Math.random,
): SwallowResult | null {
  if (target.realm >= PET_REALM_MAX) return null;
  const roll = rng();
  if (roll < PET_SWALLOW_DIRECT_CHANCE) {
    const realm = target.realm + 1;
    return {
      realm,
      points: realm >= PET_REALM_MAX ? 0 : target.points,
      gain: 0,
      kind: "direct",
      realmsUp: 1,
    };
  }
  const crit = roll < PET_SWALLOW_DIRECT_CHANCE + PET_SWALLOW_CRIT_CHANCE;
  const gain = 1 + Math.max(0, Math.min(9, Math.floor(food.points) || 0)) + (crit ? PET_SWALLOW_CRIT_BONUS : 0);
  let realm = target.realm;
  let points = target.points + gain;
  while (points >= PET_POINTS_PER_REALM && realm < PET_REALM_MAX) {
    points -= PET_POINTS_PER_REALM;
    realm += 1;
  }
  if (realm >= PET_REALM_MAX) points = 0;
  return { realm, points, gain, kind: crit ? "crit" : "normal", realmsUp: realm - target.realm };
}

// Skill numbers at a realm — the single source the battle engine and
// every description read, so the panel text is the battle truth.
export interface PetSkillNumbers {
  targets: number; // 小蝙蝠 drain targets
  drainPct: number; // 小蝙蝠 % of each target's max HP drained
  shieldCapPct: number; // 小蝙蝠 shield cap, % of tower max HP
  slowPct: number; // 史莱姆 slow %
  slowDur: number; // 史莱姆 slow seconds
  healPct: number; // 独角兽 heal, % of tower max HP
  particles: number; // 精灵龙 particles per element
  dmg: number; // 古龙 full-field damage
  burnDps: number; // 古龙 burn dps (3s)
  revivePct: number; // 凤凰 revive at % of tower max HP
  vulnPct: number; // 麒麟 Boss vulnerability %
  vulnDur: number; // 麒麟 vulnerability seconds
}

export function petSkillNumbers(speciesId: number, realm: number, scale = 1): PetSkillNumbers {
  const r = Math.max(0, Math.min(PET_REALM_MAX, Math.floor(realm) || 0));
  void speciesId; // numbers are realm-driven; species picks the fields it uses
  // Formation slot scale （阵法 100%/70%/40%): every number scales,
  // counts round (at least 1 target / particle batch stays whole).
  const k = Math.max(0, Math.min(1, scale));
  const pct = (v: number) => Math.round(v * k * 10) / 10;
  return {
    targets: Math.max(1, Math.round((3 + r) * k)),
    drainPct: pct(3 + r),
    shieldCapPct: pct(15 + 3 * r),
    slowPct: Math.round((30 + 5 * r) * k),
    slowDur: pct(3 + 0.5 * r),
    healPct: pct(8 + 3 * r),
    particles: Math.max(1, Math.round((15 + 10 * r) * k)),
    dmg: Math.round((2400 + 1600 * r) * k),
    burnDps: Math.round((1000 + 600 * r) * k),
    revivePct: Math.round((25 + 7 * r) * k),
    vulnPct: Math.round((20 + 8 * r) * k),
    vulnDur: pct(6 + r),
  };
}

// 阵法 (formation, user 2026-12-18): ONE formation, THREE pets —
// slot power/skill scales 100% / 70% / 40%. Battle shows only the
// first pet; one pet-button tap casts all three skills at their
// slot scale. Total pet+formation power caps at the 2,700,000 slot.
export const FORMATION_SLOT_SCALES = [1, 0.7, 0.4] as const;
export const FORMATION_SLOT_NAMES = ["一号位", "二号位", "三号位"] as const;
export const PET_FORMATION_POWER_CAP = 2_700_000;

export function petSkillDesc(species: PetSpecies, realm: number, scale = 1): string {
  const n = petSkillNumbers(species.id, realm, scale);
  switch (species.id) {
    case 1:
      return `吸取 ${n.targets} 只怪物各 ${n.drainPct}% 最大生命，吸到的血量全额化作高塔护盾（护盾上限为塔血上限的 ${n.shieldCapPct}%）`;
    case 2:
      return `全场怪物减速 ${n.slowPct}%，持续 ${n.slowDur} 秒`;
    case 3:
      return `治疗高塔 ${n.healPct}% 生命上限`;
    case 4:
      return `六种元素各获得 ${n.particles} 颗粒（10 颗粒合成 1 个元素）`;
    case 5:
      return `全场怪物受到 ${formatCombatNumber(n.dmg * COMBAT_SCALE)} 点伤害，并点燃 ${formatCombatNumber(n.burnDps * COMBAT_SCALE)}/秒、持续 3 秒`;
    case 6:
      return `预置涅槃：高塔血量归零时浴火复活至 ${n.revivePct}% 生命（每局触发一次后需重新释放）`;
    case 7:
      return `Boss 受到的全部伤害提高 ${n.vulnPct}%，持续 ${n.vulnDur} 秒`;
    default:
      return species.desc;
  }
}

// Cumulative share of a species' powerMax at each realm; banked
// points interpolate toward the next realm, so every swallow moves
// the total a little and 魔神 is the big final jump.
const PET_REALM_POWER_FRACTION = [0.02, 0.06, 0.14, 0.3, 0.58, 1];

export function petInstancePower(pet: PetInstance): number {
  const species = petSpeciesById(pet.speciesId);
  const realm = Math.max(0, Math.min(PET_REALM_MAX, Math.floor(pet.realm) || 0));
  const here = PET_REALM_POWER_FRACTION[realm]!;
  const next = PET_REALM_POWER_FRACTION[Math.min(PET_REALM_MAX, realm + 1)]!;
  const frac =
    realm >= PET_REALM_MAX
      ? 1
      : here + (next - here) * (Math.max(0, Math.min(9, pet.points)) / PET_POINTS_PER_REALM);
  return Math.round(species.powerMax * frac);
}

// Pet+formation power: the three formation pets count at
// 100%/70%/40% of their instance power, capped at the 2,700,000
// slot. Pets outside the formation add 0.
export const PET_BODY_POWER_CAP = 2_000_000;
export const FORMATION_POWER_RESERVE = 700_000;

export function formationPets(
  pets: PetInstance[] | undefined,
  formationPetUids?: Array<string | null> | undefined,
): Array<{ pet: PetInstance; slot: number; scale: number }> {
  if (!pets?.length || !formationPetUids?.length) return [];
  const out: Array<{ pet: PetInstance; slot: number; scale: number }> = [];
  const seen = new Set<string>();
  formationPetUids.slice(0, 3).forEach((uid, slot) => {
    if (!uid || seen.has(uid)) return;
    const pet = pets.find((x) => x.uid === uid);
    if (!pet) return;
    seen.add(uid);
    out.push({ pet, slot, scale: FORMATION_SLOT_SCALES[slot] ?? 0 });
  });
  return out;
}

export function petPower(
  pets: PetInstance[] | undefined,
  formationPetUids?: Array<string | null> | undefined,
): number {
  const total = formationPets(pets, formationPetUids).reduce(
    (sum, entry) => sum + Math.round(petInstancePower(entry.pet) * entry.scale),
    0,
  );
  return Math.min(PET_FORMATION_POWER_CAP, total);
}

export function bestPetOfSpecies(pets: PetInstance[], speciesId: number): PetInstance | null {
  let best: PetInstance | null = null;
  for (const pet of pets) {
    if (pet.speciesId !== speciesId) continue;
    if (!best || pet.realm > best.realm || (pet.realm === best.realm && pet.points > best.points)) best = pet;
  }
  return best;
}

// ---------- 元素反应 (elemental reactions, 2026-12-18; card-pool
// auto-judgment 2026-12-21) ----------
// User-fixed set of exactly FIVE reactions. The system judges the
// CARDS the player releases: every elemental card release (normal,
// skill, CD-loop auto re-cast) puts its element into a 连锁池 for
// 10 s, and when an elemental card hit lands, every pairing
// reaction between the hit element and the pool fires at once on
// the monster hit — several different reactions simultaneously.
// Wind alone in an empty pool triggers nothing （风不能单元素触发）;
// with anything else in the pool it swirls. Reaction elements are
// their own axis, separate from the 金木水火土风 element economy
// above: 雷 is its own element here (the economy folds lightning
// into 金）, and 冰 is distinct from 水 so 冰+水 can freeze.
export type ReactionElement = "fire" | "water" | "ice" | "thunder" | "wood" | "wind";

export const REACTION_ELEMENT_META: Record<
  ReactionElement,
  { label: string; icon: string; color: string }
> = {
  fire: { label: "火", icon: "🔥", color: "#ff922b" },
  water: { label: "水", icon: "💧", color: "#4dabf7" },
  ice: { label: "冰", icon: "🧊", color: "#a5f3fc" },
  thunder: { label: "雷", icon: "⚡", color: "#b197fc" },
  wood: { label: "木", icon: "🌿", color: "#69db7c" },
  wind: { label: "风", icon: "🌪️", color: "#5eead4" },
};

export type ReactionKey = "vaporize" | "overload" | "freeze" | "burning" | "swirl";

export interface ReactionDef {
  key: ReactionKey;
  name: string;
  combo: string;
  desc: string;
  color: string;
}

// The five reactions and what the engine does with each (numbers
// in engine.ts REACTION_MULT; damage is a multiple of the
// triggering hit's ACTUAL dealt damage, settled clean — no second
// round of bonuses/ward; 术法灭小宝石放大全部反应伤害）.
export const REACTIONS: ReactionDef[] = [
  { key: "vaporize", name: "蒸发", combo: "水 + 火", desc: "额外造成触发一击实际伤害 250% 的伤害", color: "#ffa94d" },
  { key: "overload", name: "超载", combo: "雷 + 火", desc: "原地爆炸：周围怪物各受触发一击实际伤害 180% 并被击退", color: "#e599f7" },
  { key: "freeze", name: "冻结", combo: "冰 + 水", desc: "冻结 1.6 秒（吃控制抵抗，控制时长宝石延长）并造成触发一击实际伤害 100%", color: "#a5f3fc" },
  { key: "burning", name: "燃烧", combo: "木 + 火", desc: "点燃 4 秒，合计造成触发一击实际伤害 200%", color: "#ff6b6b" },
  { key: "swirl", name: "扩散", combo: "风 + 任意元素", desc: "把连锁池里的元素扩散开：周围怪物各受触发一击实际伤害 120%，并刷新池中元素时间；池子空时风单独不触发", color: "#5eead4" },
];

// Which reaction element each card carries into the 连锁池 on
// release and on its hits (null = elementless for reactions:
// holy light, arrows, time, poison — never enters the pool).
export const SKILL_REACTION_ELEMENT: Record<number, ReactionElement | null> = {
  1: "wood", // 月光藤蔓
  2: "ice", // 恶魔齿轮（冰齿轮）
  3: null, // 圣光锁链
  4: "water", // 迷雾领域（水雾）
  5: "fire", // 爆裂火球
  6: "thunder", // 雷电连锁
  7: null, // 奥术箭雨
  8: null, // 精灵贯穿箭
  9: null, // 时间停滞
  10: "wood", // 世界树根须
  11: "water", // 月蚀领域
  12: "fire", // 放逐之门（地狱火）
  13: "fire", // 陨星坠落
  14: null, // 圣光审判
  15: "fire", // 古龙吐息
  16: null, // 终焉之箭
};

export const NORMAL_REACTION_ELEMENT: Record<number, ReactionElement | null> = {
  1: "fire", // 小火球
  2: "ice", // 冰锥术
  3: "wood", // 藤蔓毒刺
  4: "thunder", // 闪电箭
  5: null, // 毒雾
  6: "wind", // 疾风波
};

// Auto-attacks and pet skills are not cards: they neither enter
// the 连锁池 nor trigger reactions (2026-12-21 user rule — the
// system judges the cards the player releases).

// ---------- 武器核心 · 宝石 (weapon core gems, 2026-12-18) ----------
// The weapon core IS the original 术法核心 design (user correction,
// 2026-12-20): late 小怪 carry 术法护体 that conventional damage
// cannot meaningfully hurt (monsterBuffs), and the core's
// 「术法灭小」gem (kind 5) is what actually kills them — 平A hits
// roll a chance to instantly kill a 小怪-tier monster, bypassing
// the ward. 普通 / 精英 / Boss never eat that rule: elites are
// tanked + control-chained + poured down by legendary cards, and
// Bosses carry permanent proportional immunity instead.
// User-fixed design: the weapon has a CORE with 15 gem sockets —
// 攻击 5 / 控制 5 / 生存 5. Gems are DRAWN (coins), come in eight
// qualities 白绿蓝紫橙金红彩虹， and each socket only takes a gem
// of its own category. 冷却缩减 / 控制时长 / 吸血 live here (kept
// out of the lottery pool on purpose). One kind of gem can only be
// socketed once, so the 15 sockets are 15 different effects at
// their best drawn quality. Kind ids encode the category:
// 1-5 攻击， 6-10 控制， 11-15 生存 (the server mirror relies on it).
// Quality rises by SWALLOWING gems of the SAME category AND the
// SAME quality (different categories cannot swallow each other —
// user-fixed 2026-12-18), mirroring the pet numbers: 10 points
// per quality, one swallowed gem grants 1 + the points that gem
// itself had banked, a 10% crit grants +5 extra points, and a 1%
// roll raises the quality directly (banked points are kept).
// Overflow points carry into the next quality; 彩虹 is the cap.
export type GemCategory = "attack" | "control" | "survival";

export const GEM_CATEGORY_META: Record<GemCategory, { label: string; icon: string; color: string }> = {
  attack: { label: "攻击", icon: "⚔️", color: "#ff8787" },
  control: { label: "控制", icon: "⛓️", color: "#74c0fc" },
  survival: { label: "生存", icon: "💚", color: "#69db7c" },
};

export const GEM_SOCKET_COUNT = 15;
export const GEM_SOCKETS_PER_CATEGORY = 5;

export function gemSocketCategory(socket: number): GemCategory {
  return socket < 5 ? "attack" : socket < 10 ? "control" : "survival";
}

// Eight qualities, 白 → 彩虹. `mult` scales a kind's base value;
// `chance` is the draw probability; `power` is the 战力 one
// socketed gem of this quality contributes (15 rainbow gems fill
// the 500,000 武器核心 slot exactly).
export interface GemQuality {
  label: string;
  color: string;
  bg: string;
  mult: number;
  chance: number;
  power: number;
  decompose: number; // coins refunded on 分解
}

export const GEM_QUALITIES: GemQuality[] = [
  { label: "白色", color: "#e2e8f0", bg: "rgba(226,232,240,0.10)", mult: 1, chance: 0.45, power: 667, decompose: 10 },
  { label: "绿色", color: "#69db7c", bg: "rgba(105,219,124,0.14)", mult: 1.8, chance: 0.28, power: 1667, decompose: 20 },
  { label: "蓝色", color: "#60a5fa", bg: "rgba(96,165,250,0.14)", mult: 3, chance: 0.15, power: 3333, decompose: 40 },
  { label: "紫色", color: "#c084fc", bg: "rgba(192,132,252,0.14)", mult: 4.8, chance: 0.07, power: 6000, decompose: 80 },
  { label: "橙色", color: "#ffa94d", bg: "rgba(255,169,77,0.16)", mult: 7.5, chance: 0.03, power: 10000, decompose: 160 },
  { label: "金色", color: "#ffd23f", bg: "rgba(255,210,63,0.14)", mult: 12, chance: 0.014, power: 16667, decompose: 320 },
  { label: "红色", color: "#ff6b6b", bg: "rgba(255,107,107,0.16)", mult: 19, chance: 0.005, power: 25000, decompose: 640 },
  { label: "彩虹", color: "#f783ac", bg: "linear-gradient(120deg,rgba(255,107,107,0.20),rgba(255,210,63,0.20),rgba(105,219,124,0.20),rgba(96,165,250,0.20),rgba(192,132,252,0.20))", mult: 30, chance: 0.001, power: 33334, decompose: 1280 },
];

export const GEM_DRAW_PRICE = 100; // coins per draw
export const GEM_DRAW_TEN_PRICE = 900;
export const GEM_PITY_LIMIT = 60; // draws without 橙色+ force the next to 橙色+
// Inventory cap unified at 300 (2026-12-21): the server schema and
// save clamp already allowed 300 gems/clothes while the client
// blocked gains at 200/100 — the higher number wins so no owned
// item is ever dropped by unifying. Mirrors the 300 in
// server/src/actions.ts (schema + auction return) and saveUtil.
export const GEM_INVENTORY_MAX = 300;

// Swallow-to-upgrade （吞噬升品质）, same numbers as the pet system.
export const GEM_QUALITY_MAX = GEM_QUALITIES.length - 1; // 彩虹
export const GEM_POINTS_PER_QUALITY = 10;
export const GEM_SWALLOW_CRIT_CHANCE = 0.1; // +5 extra points
export const GEM_SWALLOW_DIRECT_CHANCE = 0.01; // quality up on the spot
export const GEM_SWALLOW_CRIT_BONUS = 5;

export interface GemKind {
  id: number;
  key: string;
  name: string;
  category: GemCategory;
  icon: string;
  // Effect at 白色 quality, in percentage points (shred: resist
  // points). Scaled by GEM_QUALITIES[quality].mult.
  base: number;
  // 术法灭小 only: 平A instant-kill chance vs 小怪 at 白色 quality,
  // in percentage points, scaled by the same quality multiplier
  // (白色 0.5% → 彩虹 15%). Rides on kind 5 alongside its original
  // reaction-damage bonus so existing saves keep both effects and
  // the swallow / socket / 战力 accounting is untouched.
  executeBase?: number;
  desc: string;
}

export const GEM_KINDS: GemKind[] = [
  // 攻击 5
  { id: 1, key: "cdr", name: "冷却缩减", category: "attack", icon: "⏱️", base: 0.5, desc: "技能卡冷却循环转得更快（顶部 CD 实例与训练营冷却都缩短，上限 40%）" },
  { id: 2, key: "critRate", name: "暴击率", category: "attack", icon: "✨", base: 0.6, desc: "平A与卡牌直接伤害有几率暴击（与抽奖/饰品叠加，合计30%内全额、超出减半，上限50%）" },
  { id: 3, key: "critDmg", name: "暴击伤害", category: "attack", icon: "💥", base: 3, desc: "暴击时伤害更高（基础暴击150%；三系统暴伤合计+20%内全额、超出按1/8生效，倍率上限200%）" },
  { id: 4, key: "cardDmg", name: "卡牌伤害", category: "attack", icon: "🃏", base: 1.2, desc: "全部 22 张卡牌造成的伤害提高" },
  { id: 5, key: "reactionDmg", name: "术法灭小", category: "attack", icon: "☠️", base: 4, executeBase: 0.5, desc: "武器核心（术法核心）的核心效果：平 A 命中时有几率直接秒杀小怪（无视后期小怪的术法护体；只秒小怪这一层，普通怪/精英/Boss 都不吃秒杀），同时五种元素反应（蒸发/超载/冻结/燃烧/扩散）的伤害提高" },
  // 控制 5
  { id: 6, key: "ctrlDur", name: "控制时长", category: "control", icon: "⛓️", base: 2, desc: "冻结/缠绕/麻痹等硬控制持续更久（反应冻结也算）" },
  { id: 7, key: "slowPotency", name: "减速强化", category: "control", icon: "🐌", base: 2, desc: "所有减速效果更强（迷雾/藤蔓/寒霜等）" },
  { id: 8, key: "shred", name: "破抗", category: "control", icon: "🛡️", base: 1, desc: "常驻削减怪物控制抵抗（百分点，精英/Boss 的抗性也吃）" },
  { id: 9, key: "auraDur", name: "连锁延长", category: "control", icon: "🫧", base: 3, desc: "释放卡牌的元素在连锁池里停留更久（基础 10 秒），更容易同时凑出多个反应" },
  { id: 10, key: "knockback", name: "击退强化", category: "control", icon: "💨", base: 3, desc: "击退距离更远（疾风波/超载爆炸等）" },
  // 生存 5
  { id: 11, key: "lifesteal", name: "吸血", category: "survival", icon: "🩸", base: 0.15, desc: "造成伤害时按比例回复高塔生命（上限 8%）" },
  { id: 12, key: "towerHp", name: "高塔血量", category: "survival", icon: "🏰", base: 1.5, desc: "高塔生命上限提高" },
  { id: 13, key: "towerArmor", name: "高塔减伤", category: "survival", icon: "🧱", base: 0.8, desc: "高塔受到的伤害降低（上限 60%）" },
  { id: 14, key: "towerRegen", name: "高塔回复", category: "survival", icon: "💚", base: 0.01, desc: "高塔每秒回复生命上限的一小部分" },
  { id: 15, key: "waveHeal", name: "波次回复", category: "survival", icon: "🌊", base: 0.3, desc: "每守住一波，高塔回复生命" },
];

export function gemKindById(id: number): GemKind {
  return GEM_KINDS.find((k) => k.id === id) ?? GEM_KINDS[0]!;
}

export function gemCategoryOfKind(kindId: number): GemCategory {
  return kindId <= 5 ? "attack" : kindId <= 10 ? "control" : "survival";
}

// One owned gem. `points` is swallow progress toward the next
// quality (0..9); at 彩虹 it is always 0. The save stores the whole
// inventory plus the 15 socket uids (null = empty socket).
export interface GemInstance {
  uid: string;
  kindId: number;
  quality: number; // 0-7 into GEM_QUALITIES
  points: number;
}

export interface GemSwallowResult {
  quality: number;
  points: number;
  // Points this swallow granted (0 on a direct quality-up roll).
  gain: number;
  kind: "normal" | "crit" | "direct";
  qualitiesUp: number;
}

// One swallow, user rules (2026-12-18): food must be the same
// CATEGORY （攻击/控制/生存 — different categories cannot swallow
// each other) and the same QUALITY as the target; the food's kind /
// effect is NOT inherited — the target keeps its own effect and
// only its quality rises. Gain = 1 + food's banked points, 10%
// crit +5 extra, 1% direct quality-up keeping banked points.
// Overflow carries over, so one big swallow can cross two
// qualities. `rng` is injectable for tests. Returns null at 彩虹
// and on a category/quality mismatch.
export function swallowGem(
  target: GemInstance,
  food: GemInstance,
  rng: () => number = Math.random,
): GemSwallowResult | null {
  if (target.quality >= GEM_QUALITY_MAX) return null;
  if (food.quality !== target.quality) return null;
  if (gemCategoryOfKind(food.kindId) !== gemCategoryOfKind(target.kindId)) return null;
  const roll = rng();
  if (roll < GEM_SWALLOW_DIRECT_CHANCE) {
    const quality = target.quality + 1;
    return {
      quality,
      points: quality >= GEM_QUALITY_MAX ? 0 : target.points,
      gain: 0,
      kind: "direct",
      qualitiesUp: 1,
    };
  }
  const crit = roll < GEM_SWALLOW_DIRECT_CHANCE + GEM_SWALLOW_CRIT_CHANCE;
  const gain =
    1 + Math.max(0, Math.min(9, Math.floor(food.points) || 0)) + (crit ? GEM_SWALLOW_CRIT_BONUS : 0);
  let quality = target.quality;
  let points = target.points + gain;
  while (points >= GEM_POINTS_PER_QUALITY && quality < GEM_QUALITY_MAX) {
    points -= GEM_POINTS_PER_QUALITY;
    quality += 1;
  }
  if (quality >= GEM_QUALITY_MAX) points = 0;
  return { quality, points, gain, kind: crit ? "crit" : "normal", qualitiesUp: quality - target.quality };
}

// 战力 of one gem: its quality's power, with banked points
// interpolating toward the next quality (like pet realm points),
// so every swallow moves the number. 彩虹 = 33,334 exactly.
export function gemInstancePower(gem: GemInstance): number {
  const q = Math.max(0, Math.min(GEM_QUALITY_MAX, Math.floor(gem.quality) || 0));
  const here = GEM_QUALITIES[q]!.power;
  if (q >= GEM_QUALITY_MAX) return here;
  const next = GEM_QUALITIES[q + 1]!.power;
  const points = Math.max(0, Math.min(9, Math.floor(gem.points) || 0));
  return Math.round(here + (next - here) * (points / GEM_POINTS_PER_QUALITY));
}

// 分解 refund: the quality's base value plus banked points, so a
// gem fed partway up is never worth less than a fresh one.
export function gemDecomposeValue(gem: GemInstance): number {
  const q = GEM_QUALITIES[Math.max(0, Math.min(GEM_QUALITY_MAX, Math.floor(gem.quality) || 0))]!;
  return q.decompose + Math.max(0, Math.min(9, Math.floor(gem.points) || 0));
}

// Effect value of one gem in percentage points (shred: points).
export function gemValue(gem: GemInstance): number {
  const kind = gemKindById(gem.kindId);
  const q = GEM_QUALITIES[Math.max(0, Math.min(7, Math.floor(gem.quality) || 0))]!;
  return kind.base * q.mult;
}

// 术法灭小 instant-kill chance of one gem as a fraction
// (0.005 = 0.5% at 白色 … 0.15 = 15% at 彩虹）; 0 for other kinds.
export function gemExecuteChance(gem: GemInstance): number {
  const kind = gemKindById(gem.kindId);
  if (!kind.executeBase) return 0;
  const q = GEM_QUALITIES[Math.max(0, Math.min(7, Math.floor(gem.quality) || 0))]!;
  return (kind.executeBase * q.mult) / 100;
}

export function gemEffectText(gem: GemInstance): string {
  const kind = gemKindById(gem.kindId);
  const v = gemValue(gem);
  const num = Number.isInteger(v) ? `${v}` : v.toFixed(2).replace(/0$/, "");
  if (kind.executeBase) {
    const pct = gemExecuteChance(gem) * 100;
    const pctText = Number.isInteger(pct) ? `${pct}` : pct.toFixed(2).replace(/0$/, "");
    return `平A秒小怪 ${pctText}% · 反应伤害 +${num}%`;
  }
  if (kind.key === "shred") return `削控制抵抗 ${num} 点`;
  if (kind.key === "towerRegen") return `每秒回复 ${num}% 塔血`;
  if (kind.key === "waveHeal") return `每波回复 ${num}% 塔血`;
  return `+${num}%`;
}

// One draw: quality by the published chances (pity forces 橙色+,
// keeping the relative shares inside that band), kind uniform over
// the 15. Returns the drawn kind/quality and the new pity count
// (draws since the last 橙色+). `rng` is injectable for tests.
export function rollGem(
  pity: number,
  rng: () => number = Math.random,
): { kindId: number; quality: number; pity: number } {
  let quality: number;
  if (pity >= GEM_PITY_LIMIT - 1) {
    const band = GEM_QUALITIES.slice(4);
    const total = band.reduce((sum, q) => sum + q.chance, 0);
    let roll = rng() * total;
    quality = 7;
    for (let i = 0; i < band.length; i++) {
      roll -= band[i]!.chance;
      if (roll < 0) {
        quality = 4 + i;
        break;
      }
    }
  } else {
    let roll = rng();
    quality = 0;
    for (let i = 0; i < GEM_QUALITIES.length; i++) {
      roll -= GEM_QUALITIES[i]!.chance;
      if (roll < 0) {
        quality = i;
        break;
      }
      quality = i;
    }
  }
  const kindId = 1 + Math.floor(rng() * GEM_KINDS.length);
  return { kindId, quality, pity: quality >= 4 ? 0 : pity + 1 };
}

// The gems actually socketed (valid uid, right category for the
// socket, one per kind — the best copy wins if a save somehow
// holds duplicates). Everything downstream reads this.
export function socketedGems(
  gems: GemInstance[] | undefined,
  sockets: Array<string | null> | undefined,
): Array<{ gem: GemInstance; socket: number }> {
  if (!gems?.length || !sockets?.length) return [];
  const byUid = new Map(gems.map((g) => [g.uid, g]));
  const bestByKind = new Map<number, { gem: GemInstance; socket: number }>();
  sockets.slice(0, GEM_SOCKET_COUNT).forEach((uid, socket) => {
    if (!uid) return;
    const gem = byUid.get(uid);
    if (!gem || gemCategoryOfKind(gem.kindId) !== gemSocketCategory(socket)) return;
    const prev = bestByKind.get(gem.kindId);
    if (
      !prev ||
      gem.quality > prev.gem.quality ||
      (gem.quality === prev.gem.quality && (gem.points ?? 0) > (prev.gem.points ?? 0))
    ) {
      bestByKind.set(gem.kindId, { gem, socket });
    }
  });
  return [...bestByKind.values()].sort((a, b) => a.socket - b.socket);
}

// Aggregated battle multipliers from the socketed gems. Fractions
// are plain ratios (0.24 = +24%) except shred (resist points).
export interface GemStats {
  cdr: number;
  critRate: number;
  critDmg: number;
  cardDmg: number;
  reactionDmg: number;
  // 术法灭小： fraction chance for a landed 平A hit to instantly
  // kill a 小怪-tier monster (0 without the gem socketed).
  smallExecuteChance: number;
  ctrlDur: number;
  slowPotency: number;
  shred: number;
  auraDur: number;
  knockback: number;
  lifesteal: number;
  towerHpPct: number;
  towerArmor: number;
  towerRegenPct: number;
  waveHealPct: number;
}

export function gemStats(
  gems: GemInstance[] | undefined,
  sockets: Array<string | null> | undefined,
): GemStats {
  const st: GemStats = {
    cdr: 0, critRate: 0, critDmg: 0, cardDmg: 0, reactionDmg: 0, smallExecuteChance: 0,
    ctrlDur: 0, slowPotency: 0, shred: 0, auraDur: 0, knockback: 0,
    lifesteal: 0, towerHpPct: 0, towerArmor: 0, towerRegenPct: 0, waveHealPct: 0,
  };
  for (const { gem } of socketedGems(gems, sockets)) {
    const kind = gemKindById(gem.kindId);
    const v = gemValue(gem) / 100;
    st.smallExecuteChance += gemExecuteChance(gem);
    switch (kind.key) {
      case "cdr": st.cdr += v; break;
      case "critRate": st.critRate += v; break;
      case "critDmg": st.critDmg += v; break;
      case "cardDmg": st.cardDmg += v; break;
      case "reactionDmg": st.reactionDmg += v; break;
      case "ctrlDur": st.ctrlDur += v; break;
      case "slowPotency": st.slowPotency += v; break;
      case "shred": st.shred += gemValue(gem); break;
      case "auraDur": st.auraDur += v; break;
      case "knockback": st.knockback += v; break;
      case "lifesteal": st.lifesteal += v; break;
      case "towerHp": st.towerHpPct += v; break;
      case "towerArmor": st.towerArmor += v; break;
      case "towerRegen": st.towerRegenPct += v; break;
      case "waveHeal": st.waveHealPct += v; break;
    }
  }
  st.cdr = Math.min(0.4, st.cdr);
  st.towerArmor = Math.min(0.6, st.towerArmor);
  st.lifesteal = Math.min(0.08, st.lifesteal);
  st.smallExecuteChance = Math.min(0.25, st.smallExecuteChance);
  return st;
}

// 战力 from socketed gems alone (the 500,000 武器核心 slot).
// Banked swallow points interpolate toward the next quality
// (gemInstancePower); 15 rainbow gems still fill it exactly.
export function gemPower(
  gems: GemInstance[] | undefined,
  sockets: Array<string | null> | undefined,
): number {
  const total = socketedGems(gems, sockets).reduce((sum, { gem }) => sum + gemInstancePower(gem), 0);
  return Math.min(500_000, total);
}

// ---------- 衣服 (clothing, 2026-12-18) ----------
// User-fixed design: NOT set-based （不按套装） — six single slots
// 王冠 / 上衣 / 裤子 / 鞋子 / 斗篷 / 饰品， no quality tiers, only
// levels 1-5 （不同价值的衣服有不同的等级）; bonuses a notch higher
// than the comparable lottery/gem lines （加成稍微高一点） and the
// clothing power slot raised 800,000 → 1,500,000 (six Lv5 pieces
// at 250,000 each fill it exactly). One stat per slot, always on
// in battle like lottery/gems. Acquisition (user-fixed): bought
// with 游戏币 in the clothing shop (price by level, any slot),
// dropped by 世界挑战 (daily challenge battle, below), and traded
// player-to-player in the 拍卖行 (auction house, server actions).
// Duplicates decompose back into coins at 30% of the shop price.
// 世界挑战 drops are NOT shop clothes at another level: they are
// independent 特殊衣服 (user correction 2026-12-24) with their own
// names, a 1.2x main-stat effect and prismatic styling, and the
// shop never sells them. Legacy pieces have no `special` flag and
// stay ordinary shop clothes — nothing is recalled or renamed.
export type ClothingStatKey =
  | "critDmg"
  | "cardDmg"
  | "towerHpPct"
  | "attackSpeed"
  | "elementGain"
  | "critRate";

export interface ClothingSlot {
  id: number; // 1-6, save format — append-only, never reorder
  name: string;
  icon: string;
  stat: ClothingStatKey;
  statLabel: string;
  // Effect per level in percentage points (Lv5 = 5x this).
  perLevel: number;
  // Display name of the piece at each level 1-5.
  pieceNames: string[];
}

export const CLOTHING_SLOTS: ClothingSlot[] = [
  { id: 1, name: "王冠", icon: "👑", stat: "critDmg", statLabel: "暴击伤害", perLevel: 12, pieceNames: ["小银冠", "月光冠", "星辉王冠", "恶魔王冠", "童话至尊冠"] },
  { id: 2, name: "上衣", icon: "👕", stat: "cardDmg", statLabel: "卡牌伤害", perLevel: 8, pieceNames: ["粗布上衣", "月光长袍", "星纹法袍", "恶魔礼服", "童话至尊袍"] },
  { id: 3, name: "裤子", icon: "👖", stat: "towerHpPct", statLabel: "高塔血量", perLevel: 10, pieceNames: ["粗布长裤", "月光长裤", "星纹长裤", "恶魔长裤", "童话至尊裤"] },
  { id: 4, name: "鞋子", icon: "👟", stat: "attackSpeed", statLabel: "攻击速度", perLevel: 6, pieceNames: ["布鞋", "月光靴", "星纹战靴", "恶魔战靴", "童话至尊靴"] },
  { id: 5, name: "斗篷", icon: "🧥", stat: "elementGain", statLabel: "元素获取", perLevel: 12, pieceNames: ["灰斗篷", "月光斗篷", "星辉斗篷", "恶魔斗篷", "童话至尊斗篷"] },
  { id: 6, name: "饰品", icon: "💍", stat: "critRate", statLabel: "暴击率", perLevel: 4, pieceNames: ["木坠饰", "月光坠饰", "星辉项链", "恶魔之心", "童话至尊饰"] },
];

export const CLOTHING_LEVEL_MAX = 5;
export const CLOTHING_INVENTORY_MAX = 300; // unified with server/auction cap (see GEM_INVENTORY_MAX)
// Shop price in 游戏币 by piece level (index = level - 1); the
// same table prices every slot. 拟定待调 against coin income
// (a clear pays ~100 early to ~2,500 at level 200 plus kill coins).
export const CLOTHING_PRICES = [200, 600, 1_500, 3_200, 6_500];
// Level colours for display only (levels, not quality tiers):
// 1 白 2 蓝 3 紫 4 金 5 红， like the normal-card star colours.
export const CLOTHING_LEVEL_COLORS = ["#e2e8f0", "#60a5fa", "#c084fc", "#ffd23f", "#ff6b6b"];
export const CLOTHING_LEVEL_BG = [
  "rgba(226,232,240,0.10)",
  "rgba(96,165,250,0.14)",
  "rgba(192,132,252,0.14)",
  "rgba(255,210,63,0.14)",
  "rgba(255,107,107,0.16)",
];

export interface ClothingInstance {
  uid: string;
  slot: number; // 1-6 into CLOTHING_SLOTS
  level: number; // 1-5
  // 世界挑战特殊衣服 only. Absent/false = ordinary shop clothing
  // (including every legacy piece); the shop never creates these.
  special?: boolean;
}

// Special-clothing identity: one independent name per slot (level
// is shown separately), main stat at 1.2x the shop piece of the
// same slot+level. 战力 stays level-based, so six special Lv5
// pieces still fill — and never exceed — the 1,500,000 slot.
export const SPECIAL_CLOTHING_NAMES: Record<number, string> = {
  1: "世界星冕",
  2: "世界星袍",
  3: "世界星裤",
  4: "世界星靴",
  5: "世界星斗篷",
  6: "世界星坠",
};
export const SPECIAL_CLOTHING_EFFECT_MULT = 1.2;

export function isSpecialClothing(piece: { special?: boolean }): boolean {
  return piece.special === true;
}

// Strength comparison for auto-wear / 一键穿最佳： a special piece
// counts as 1.2 levels, so special Lv5 is never displaced by an
// ordinary Lv5 and special Lv4 (4.8) still loses to ordinary Lv5.
export function clothingCompareValue(piece: {
  level: number;
  special?: boolean;
}): number {
  const lv = Math.max(1, Math.min(CLOTHING_LEVEL_MAX, Math.floor(piece.level) || 1));
  return lv * (piece.special ? SPECIAL_CLOTHING_EFFECT_MULT : 1);
}

export function clothingSlotById(id: number): ClothingSlot {
  return CLOTHING_SLOTS.find((s) => s.id === id) ?? CLOTHING_SLOTS[0]!;
}

export function clothingPieceName(piece: {
  slot: number;
  level: number;
  special?: boolean;
}): string {
  const slot = clothingSlotById(piece.slot);
  if (piece.special) return SPECIAL_CLOTHING_NAMES[slot.id] ?? `世界星${slot.name}`;
  const lv = Math.max(1, Math.min(CLOTHING_LEVEL_MAX, Math.floor(piece.level) || 1));
  return slot.pieceNames[lv - 1] ?? slot.name;
}

export function clothingPrice(level: number): number {
  const lv = Math.max(1, Math.min(CLOTHING_LEVEL_MAX, Math.floor(level) || 1));
  return CLOTHING_PRICES[lv - 1]!;
}

// 分解 refund: 30% of the shop price of that level.
export function clothingDecomposeValue(piece: { level: number }): number {
  return Math.round(clothingPrice(piece.level) * 0.3);
}

// 战力 of one equipped piece by level: a Lv5 piece is 250,000
// (six of them fill the 1,500,000 clothing slot), lower levels
// take the same cumulative share as card ranks (4/12/28/55/100%).
const CLOTHING_POWER_FRACTION = [0.04, 0.12, 0.28, 0.55, 1];
export function clothingPiecePower(level: number): number {
  const lv = Math.max(1, Math.min(CLOTHING_LEVEL_MAX, Math.floor(level) || 1));
  return Math.round(250_000 * CLOTHING_POWER_FRACTION[lv - 1]!);
}

// The pieces actually worn: one per slot, valid uid and matching
// slot (the server normalizes the same way). Everything
// downstream — stats, power, UI — reads this.
export function equippedClothes(
  clothes: ClothingInstance[] | undefined,
  equipped: Array<string | null> | undefined,
): Array<{ piece: ClothingInstance; slot: number }> {
  if (!clothes?.length || !equipped?.length) return [];
  const byUid = new Map(clothes.map((c) => [c.uid, c]));
  const out: Array<{ piece: ClothingInstance; slot: number }> = [];
  CLOTHING_SLOTS.forEach((slotDef, i) => {
    const uid = equipped[i];
    if (!uid) return;
    const piece = byUid.get(uid);
    if (!piece || piece.slot !== slotDef.id) return;
    out.push({ piece, slot: slotDef.id });
  });
  return out;
}

// Aggregated battle multipliers from the worn pieces. Fractions
// are plain ratios (0.4 = +40%).
export interface ClothingStats {
  critDmg: number;
  cardDmg: number;
  towerHpPct: number;
  attackSpeed: number;
  elementGain: number;
  critRate: number;
}

export function clothingStats(
  clothes: ClothingInstance[] | undefined,
  equipped: Array<string | null> | undefined,
): ClothingStats {
  const st: ClothingStats = {
    critDmg: 0, cardDmg: 0, towerHpPct: 0, attackSpeed: 0, elementGain: 0, critRate: 0,
  };
  for (const { piece } of equippedClothes(clothes, equipped)) {
    const slot = clothingSlotById(piece.slot);
    const lv = Math.max(1, Math.min(CLOTHING_LEVEL_MAX, Math.floor(piece.level) || 1));
    const mult = piece.special ? SPECIAL_CLOTHING_EFFECT_MULT : 1;
    st[slot.stat] += (slot.perLevel * lv * mult) / 100;
  }
  return st;
}

// 战力 from worn clothing alone (the 1,500,000 slot).
export function clothingPower(
  clothes: ClothingInstance[] | undefined,
  equipped: Array<string | null> | undefined,
): number {
  const total = equippedClothes(clothes, equipped).reduce(
    (sum, { piece }) => sum + clothingPiecePower(piece.level),
    0,
  );
  return Math.min(1_500_000, total);
}

export function clothingEffectText(piece: {
  slot: number;
  level: number;
  special?: boolean;
}): string {
  const slot = clothingSlotById(piece.slot);
  const lv = Math.max(1, Math.min(CLOTHING_LEVEL_MAX, Math.floor(piece.level) || 1));
  const pct = slot.perLevel * lv * (piece.special ? SPECIAL_CLOTHING_EFFECT_MULT : 1);
  const shown = Number.isInteger(pct) ? String(pct) : pct.toFixed(1).replace(/\.0$/, "");
  return `${slot.statLabel} +${shown}%${piece.special ? "（特殊衣服 ×1.2）" : ""}`;
}

// 世界挑战 · 世界Boss (2026-12-24 redesign, user-fixed form;
// 2026-12-25 rework): ONE very strong boss for the whole server
// with ONE shared HP bar stored on the server. The boss is its
// OWN monster （星渊魔君， MONSTER_TYPES.worldboss): stationary on
// its throne at the right side of the field, bombarding the tower
// from range — it never walks toward the tower and cannot be
// displaced. A run is 90 seconds against it at fixed level-200
// growth scaling (same numbers for everyone, so damage is
// comparable) with the player's REAL tower HP (same formula as a
// normal level): its ranged hits damage the tower, and if the
// tower falls the run ends early with the damage dealt so far
// still counted. The run's boss damage is reported to the
// server, deducted from the shared bar and accumulated into the
// cycle damage leaderboard. The cycle settles when the boss dies
// or the 7-day window ends: ranks 1-3 receive 特殊衣服 (above),
// lower ranks descending rewards, then a fresh boss spawns with
// HP scaled from the last cycle. Daily runs stay 3 (enforced
// server-side too). Admin 玩家001 may fight but its damage is not
// counted.
//
// 2026-12-25 recalibration (user real-device anchor: full build
// ~200万/run against the old borrowed 骨龙 at 90% ward, shared HP
// 2亿 unreachable): the whole game moved to the x10000 magnitude
// (COMBAT_SCALE) AND the world boss gets its own 50% ward instead
// of the level-200 boss 90% — the formal levels' three-layer
// ward is untouched. Net full-build run lands in the 2000亿
// magnitude the user fixed. Its ranged damage is its own factor
// of the level-200 scaling so a full tower survives the 90s under
// pressure while a new account's tower falls partway (damage
// still counted). Shared HP / run cap are in actions.ts at the
// same magnitude; numbers marked 拟定 are tuning values.
export const CHALLENGE_RUNS_PER_DAY = 3;
export const WORLD_BOSS_SECONDS = 90; // 单场时长（秒）
export const WORLD_BOSS_LEVEL = 200; // 固定成长强度，保证伤害可比
export const WORLD_BOSS_HP_MUL = 10; // 本地 Boss 血量倍率（90 秒打不死，不截断伤害；%最大生命伤害按未乘倍率的 200 关 Boss 血量结算，不随此倍率膨胀）
export const WORLD_BOSS_WARD_PCT = 50; // 独立常驻免伤（不套 200 关 Boss 的 90%）
export const WORLD_BOSS_DMG_FACTOR = 0.055; // 远程伤害 = 200 关伤害倍率 × 此系数（单独校准）
export const WORLD_BOSS_RUN_DAMAGE_CAP = 1_000_000_000_000; // 服务端单场钳制 1兆（防刷，约为合法满配模拟上限 3 倍）
export const WORLD_BOSS_CYCLE_DAYS = 7; // 一轮周期
// 拟定奖励表 — must match worldBossRewardForRank in actions.ts.
export const WORLD_BOSS_REWARD_TABLE: { rank: string; reward: string }[] = [
  { rank: "第 1 名", reward: "✨特殊衣服 5 级 1 件 + 🪙20000 + 🔮50 + 🧩500" },
  { rank: "第 2 名", reward: "✨特殊衣服 4 级 1 件 + 🪙15000 + 🔮30 + 🧩400" },
  { rank: "第 3 名", reward: "✨特殊衣服 4 级 1 件 + 🪙12000 + 🔮25 + 🧩300" },
  { rank: "第 4–10 名", reward: "🪙8000 + 🔮20 + 🧩300" },
  { rank: "第 11–50 名", reward: "🪙4000 + 🔮10 + 🧩150" },
  { rank: "第 51–100 名", reward: "🪙2000 + 🔮5 + 🧩80" },
  { rank: "其余参与", reward: "参与奖 🪙1000 + 🔮2 + 🧩30" },
];

// 拍卖行 (auction house): player listings run 24 hours; the
// server (actions.ts) owns escrow/settlement. These bounds are
// shared by the UI inputs and the server request schemas.
export const AUCTION_DURATION_MS = 24 * 60 * 60 * 1000;
export const AUCTION_MIN_PRICE = 10;
export const AUCTION_MAX_PRICE = 9_999_999;

// ---------- 战力 (combat power) ----------
// One total power number per player, derived entirely from the save
// (no extra stored field, so existing accounts get their power the
// moment this ships). Full build = 11,620,000 since the 古龙法杖
// power cut (2026-12-24; the shop 雷霆法杖 at 1,200,000 is now the
// highest-power weapon), split by system
// (user-fixed 2026-12-18; 武器核心宝石 +500,000, normal cards
// to 100阶 +720,000 and 衣服 raised 800,000 → 1,500,000 the same
// day without shrinking any existing slot):
//   卡阶 4,720,000 — ALL 22 cards count: 6 normal (100阶） + 8 高级
//     + 8 传说，
//     every card's permanent rank counts whether or not the card is
//     in the 8-card deck brought into a battle.
//   武器 1,200,000 — the currently EQUIPPED weapon only; swapping
//     weapons moves the total.
//   抽奖加成 1,000,000 — the 30 lottery bonuses above, by level
//     and quality (lotteryPower).
//   宠物（含阵法）2,700,000 — the one formation's three pets at
//     100%/70%/40% of their instance power, capped at the slot.
//   武器核心宝石 500,000 — the 15 socketed gems by quality
//     (gemPower; 15 rainbow gems fill it exactly).
//   衣服 1,500,000 — the six worn pieces （王冠/上衣/裤子/鞋子/
//     斗篷/饰品） by level (clothingPower; six Lv5 fill it exactly).
// A brand-new account (all cards 一阶 + 普通法杖） starts at exactly
// 190,000.
export const POWER_MAX_TOTAL = 11_620_000;

export const POWER_CAPS = {
  normalCards: 1_440_000, // 6 张 × 4 星 × 60,000 (100阶/条）
  advancedCards: 1_280_000, // 8 张高级 × 160,000
  legendaryCards: 2_000_000, // 8 张传说 × 250,000
  weapon: 1_200_000, // 雷霆法杖 (shop) is the highest-power weapon
  clothing: 1_500_000, // 6 部位 × 250,000 (Lv5)
  lottery: 1_000_000,
  pet: 2_700_000, // 宠物含阵法
  gems: 500_000, // 武器核心 15 颗宝石
} as const;

// Cumulative share of a skill card's max power at each permanent
// rank （一阶 → 五阶）: early ranks are cheap, the last rank is the
// big jump, so a 五阶 card is worth 25x its 一阶 self.
const RANK_POWER_FRACTION = [0.04, 0.12, 0.28, 0.55, 1];

function rankPower(maxPerCard: number, rank: number): number {
  const r = Math.max(1, Math.min(RANK_MAX, Math.floor(rank) || 1));
  return Math.round(maxPerCard * RANK_POWER_FRACTION[r - 1]!);
}

// Normal cards (100阶 per star track): ONE track's power. Ranks
// 1-5 keep a quarter of the original per-card table （五阶 =
// 30,000/track, so a legacy 五阶 card replicated over four stars
// still totals the original 120,000 — no nerf), then power climbs
// linearly to 60,000 at 100阶. 24 tracks fill the 1,440,000 slot.
// The server mirror in actions.ts must match this exactly.
export function normalCardPower(rank: number): number {
  const r = Math.max(1, Math.min(NORMAL_RANK_MAX, Math.floor(rank) || 1));
  if (r <= RANK_MAX) return rankPower(30_000, r);
  return 30_000 + Math.round(((r - RANK_MAX) / (NORMAL_RANK_MAX - RANK_MAX)) * 30_000);
}

export function skillCardPower(card: SkillCard, rank: number): number {
  return rankPower(card.tier === "传说" ? 250_000 : 160_000, rank);
}

// Power of each weapon while equipped. Shop weapons climb with
// their price and 雷霆法杖 (650 coins) tops the slot at 1,200,000.
// Activity weapons: 月蚀 750,000 (Lv5) and 圣光 975,000 (Lv10) sit
// high; 古龙 was cut 1,500,000 -> 450,000 on 2026-12-24 so its free
// Lv15 claim matches the Lv30 recommended total (460,000) instead
// of jumping past it — it is an area/burn sidegrade now, and the
// shop staffs above it keep their value.
export const WEAPON_POWER: Record<number, number> = {
  0: 30_000, // 普通法杖
  1: 180_000, // 贯穿法杖
  2: 360_000, // 爆裂法杖
  3: 540_000, // 连锁法杖
  4: 750_000, // 月蚀法杖（活动）
  5: 720_000, // 寒霜法杖
  6: 975_000, // 圣光法杖（活动）
  7: 450_000, // 古龙法杖（活动，2026-12-24 自 1,500,000 下调）
  8: 1_200_000, // 雷霆法杖
};

export function weaponPower(weaponId: number): number {
  return WEAPON_POWER[weaponId] ?? WEAPON_POWER[0]!;
}

export interface PowerBreakdown {
  normalCards: number;
  advancedCards: number;
  legendaryCards: number;
  cards: number;
  weapon: number;
  clothing: number;
  lottery: number;
  pet: number; // 宠物含阵法
  gems: number; // 武器核心宝石
  total: number;
  maxTotal: number;
}

export function computePower(save: {
  normalRanks: number[];
  skillRanks: number[];
  equippedWeapon: number;
  lotteryLevels?: number[];
  pets?: PetInstance[];
  formationPetUids?: Array<string | null>;
  gems?: GemInstance[];
  gemSockets?: Array<string | null>;
  clothes?: ClothingInstance[];
  equippedClothes?: Array<string | null>;
}): PowerBreakdown {
  const normalCards = NORMAL_CARDS.reduce(
    (sum, c) =>
      sum +
      Array.from({ length: NORMAL_STAR_MAX }, (_, i) =>
        normalCardPower(normalRankOf(save.normalRanks, c.id, i + 1)),
      ).reduce((a, b) => a + b, 0),
    0,
  );
  let advancedCards = 0;
  let legendaryCards = 0;
  for (const c of SKILL_CARDS) {
    const p = skillCardPower(c, save.skillRanks[c.id - 1] ?? 1);
    if (c.tier === "传说") legendaryCards += p;
    else advancedCards += p;
  }
  const cards = normalCards + advancedCards + legendaryCards;
  const weapon = weaponPower(save.equippedWeapon);
  // 抽奖加成 feeds its slot from the 30 bonus levels; 宠物 feeds
  // its slot from the formation's three pets at 100%/70%/40%;
  // 衣服 feeds its slot from the six worn pieces by level.
  const clothing = clothingPower(save.clothes, save.equippedClothes);
  const lottery = lotteryPower(save.lotteryLevels);
  const pet = petPower(save.pets, save.formationPetUids);
  const gems = gemPower(save.gems, save.gemSockets);
  return {
    normalCards,
    advancedCards,
    legendaryCards,
    cards,
    weapon,
    clothing,
    lottery,
    pet,
    gems,
    total: cards + weapon + clothing + lottery + pet + gems,
    maxTotal: POWER_MAX_TOTAL,
  };
}

export function formatPower(n: number): string {
  return n.toLocaleString("zh-CN");
}

// Compact 万 form for tight spots (level grid tiles): 885,000 → 88.5万.
export function formatPowerShort(n: number): string {
  if (n < 10_000) return formatPower(n);
  const wan = n / 10_000;
  return `${Number.isInteger(wan) ? wan : wan.toFixed(1)}万`;
}

// Recommended total power for a level, following the strength
// curve (monsterStrengthMult): gentle while the player learns and
// farms (levels 1-30), building pressure through 31-65 and 66-100,
// and only reaching the full-build cap once the x5 + Boss tier are
// fully online late. Anchors (log-interpolated between, so growth
// is smooth with no cliff): 1:150,000 (a new account's 190,000
// starts ABOVE it — no 战力不足 warning on the first levels),
// 10:205,000, 30:460,000, 65:1,550,000, 100:3,350,000,
// 150:7,600,000, 200:11,620,000 (full-build cap; autoplay
// calibration 2026-12-20: full build clears 200 with almost
// nothing to spare, hence the recommendation sits at the cap).
// The late game needs the weapon core's 术法灭小 gem for late
// 小怪， plus 衣服 / 宠物（含阵法）/ 抽奖加成 to tank elites and
// pour legendary damage through 90% Boss immunity. It is a guide,
// never a gate: below it the game warns 战力不足 but still lets
// you fight.
const RECOMMENDED_POWER_ANCHORS: Array<[number, number]> = [
  [1, 150_000],
  [10, 205_000],
  [30, 460_000],
  [65, 1_550_000],
  [100, 3_350_000],
  [150, 7_600_000],
  [200, POWER_MAX_TOTAL],
];

export function recommendedPower(level: number): number {
  const lv = Math.min(TOTAL_LEVELS, Math.max(1, Math.floor(level) || 1));
  for (let i = 1; i < RECOMMENDED_POWER_ANCHORS.length; i++) {
    const [hiLevel, hiPower] = RECOMMENDED_POWER_ANCHORS[i]!;
    if (lv <= hiLevel) {
      const [loLevel, loPower] = RECOMMENDED_POWER_ANCHORS[i - 1]!;
      const f = (lv - loLevel) / (hiLevel - loLevel);
      const raw = Math.exp(Math.log(loPower) + (Math.log(hiPower) - Math.log(loPower)) * f);
      return Math.round(raw / 5_000) * 5_000;
    }
  }
  return POWER_MAX_TOTAL;
}

// 战力里程碑： one-time rewards for crossing total-power thresholds,
// claimed from the 个人信息 panel and stored in the save
// (powerMilestonesClaimed holds the claimed thresholds). The first
// tiers are reachable with cards + weapon alone (cap 5,500,000);
// the last ones wait for 衣服 / 宠物（含阵法） to open.
export interface PowerMilestone {
  power: number;
  coins: number;
  fragments: number;
}

export const POWER_MILESTONES: PowerMilestone[] = [
  { power: 300_000, coins: 100, fragments: 10 },
  { power: 600_000, coins: 200, fragments: 20 },
  { power: 1_000_000, coins: 300, fragments: 30 },
  { power: 1_600_000, coins: 500, fragments: 50 },
  { power: 2_400_000, coins: 800, fragments: 80 },
  { power: 3_600_000, coins: 1_200, fragments: 120 },
  { power: 5_000_000, coins: 2_000, fragments: 200 },
  { power: 5_500_000, coins: 3_000, fragments: 300 },
  { power: 7_500_000, coins: 5_000, fragments: 500 },
  { power: 9_000_000, coins: 8_000, fragments: 800 },
  { power: 10_000_000, coins: 15_000, fragments: 1_500 },
  { power: 11_920_000, coins: 30_000, fragments: 3_000 },
];

export function claimableMilestones(totalPower: number, claimed: number[]): PowerMilestone[] {
  return POWER_MILESTONES.filter((m) => totalPower >= m.power && !claimed.includes(m.power));
}

export function skillById(id: number): SkillCard {
  return SKILL_CARDS.find((c) => c.id === id) ?? SKILL_CARDS[0]!;
}
export function normalById(id: number): NormalCard {
  return NORMAL_CARDS.find((c) => c.id === id) ?? NORMAL_CARDS[0]!;
}
export function weaponById(id: number): Weapon {
  return WEAPONS.find((w) => w.id === id) ?? WEAPONS[0]!;
}
