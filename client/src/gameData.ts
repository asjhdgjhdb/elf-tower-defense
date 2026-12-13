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
  { id: 1, name: "月光藤蔓", tier: "高级", type: "控制", cd: 11, target: "position", desc: "藤蔓破土交织成牢笼困住一片怪物：缠绕减速、持续掉血并削控制抵抗", icon: "🌿" },
  { id: 2, name: "恶魔齿轮", tier: "高级", type: "控制", cd: 12, target: "position", desc: "释放位置上方浮现紫黑恶魔头，吐出锁链相连的冰蓝齿轮砸落地面；齿轮碰到的怪物全部冻结（Boss 也一样），齿轮停留数秒后被锁链拉回恶魔嘴中，沿途再冻一片；恶魔头不会消失，会一直挂在原地待命，冷却一到就再次吐出齿轮；升阶增加齿轮数量与停留时长", icon: "⚙️" },
  { id: 3, name: "圣光锁链", tier: "高级", type: "控制", cd: 13, target: "target", desc: "多条圣光锁链从不同方向飞来汇聚，锁住同一只怪不能移动和攻击，并削减它的控制抵抗", icon: "⛓️" },
  { id: 4, name: "迷雾领域", tier: "高级", type: "控制", cd: 14, target: "position", desc: "固定迷雾：怪物减速，远程攻击容易落空", icon: "🌫️" },
  { id: 5, name: "爆裂火球", tier: "高级", type: "伤害", cd: 9, target: "position", desc: "指定位置爆炸，命中怪物持续燃烧", icon: "🔥" },
  { id: 6, name: "雷电连锁", tier: "高级", type: "伤害", cd: 10, target: "target", desc: "闪电在多只怪之间连锁，并麻痹命中怪物", icon: "⚡" },
  { id: 7, name: "奥术箭雨", tier: "高级", type: "伤害", cd: 13, target: "position", desc: "主角从左侧连射奥术箭，沿抛物线飞入固定区域多段打击，附带百分比生命伤害", icon: "🏹" },
  { id: 8, name: "精灵贯穿箭", tier: "高级", type: "伤害", cd: 11, target: "line", desc: "左侧展开法阵，从法阵中一次射出多支贯穿箭，贯穿整排怪物", icon: "➶" },
  { id: 9, name: "时间停滞", tier: "传说", type: "控制", cd: 34, target: "full", desc: "全屏怪物停滞，不能移动不能攻击（Boss 大幅减速）", icon: "⏳" },
  { id: 10, name: "世界树根须", tier: "传说", type: "控制", cd: 32, target: "full", desc: "每只怪脚下都窜出粗大根须缠绕捆绑，缠绕期间持续消耗掉血", icon: "🌳" },
  { id: 11, name: "月蚀领域", tier: "传说", type: "控制", cd: 30, target: "position", desc: "月蚀领域内怪物受到的卡牌伤害大幅增加", icon: "🌘" },
  { id: 12, name: "放逐之门", tier: "传说", type: "控制", cd: 36, target: "target", desc: "召唤地狱之门，门中锁链伸出将锁定的精英怪拖入地狱，数秒后放回并受到重创", icon: "🌀" },
  { id: 13, name: "陨星坠落", tier: "传说", type: "伤害", cd: 34, target: "position", desc: "大陨星从主角一侧的屏幕外坠向目标砸下爆炸，落地后地面只留一片岩浆持续灼烧", icon: "☄️" },
  { id: 14, name: "圣光审判", tier: "传说", type: "伤害", cd: 36, target: "full", desc: "光明巨剑从天而降、垂直插在场地正中——下落时只有巨剑本身，插地瞬间才引发全屏审判，对精英和 Boss 额外增伤", icon: "✨" },
  { id: 15, name: "古龙吐息", tier: "传说", type: "伤害", cd: 32, target: "line", desc: "古龙从屏幕外游入，只露龙头与一截龙身，龙身如游龙般摆动，喷吐扇形龙炎，扇形内怪物持续灼烧", icon: "🐉" },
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
export const NORMAL_CARDS: NormalCard[] = [
  { id: 1, name: "小火球", target: "position", desc: "抛物线丢出，小范围爆炸", icon: "🔥" },
  { id: 2, name: "冰锥术", target: "position", desc: "小冰锥从天而降，碰到的怪物全部冻结；星级越高冰锥越多", icon: "🧊" },
  { id: 3, name: "藤蔓束缚", target: "position", desc: "范围缠绕一片怪物", icon: "🌿" },
  { id: 4, name: "闪电箭", target: "target", desc: "抛物线射出，在怪物间连锁跳跃", icon: "⚡" },
  { id: 5, name: "毒雾", target: "position", desc: "毒雾叠毒：毒层越高掉血越快", icon: "☠️" },
  { id: 6, name: "疾风波", target: "position", desc: "风浪击退怪物；3 星全屏大风强力击退，并使所有怪物受伤增加", icon: "🌪️" },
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

export const WEAPONS: Weapon[] = [
  { id: 0, name: "普通法杖", cost: 0, dmg: 23, rate: 0.67, mode: "single", desc: "没有任何特殊效果，只能造成伤害", icon: "🪄" },
  { id: 1, name: "贯穿法杖", cost: 120, dmg: 21, rate: 0.73, mode: "pierce", desc: "平 A 贯穿最多 3 只怪", icon: "🪄" },
  { id: 2, name: "爆裂法杖", cost: 220, dmg: 27, rate: 0.9, mode: "splash", desc: "平 A 命中后小范围爆炸", icon: "🪄" },
  { id: 3, name: "连锁法杖", cost: 340, dmg: 22, rate: 0.8, mode: "chain", desc: "平 A 在 3 只怪之间连锁", icon: "🪄" },
  { id: 4, name: "月蚀法杖", cost: 0, dmg: 30, rate: 0.75, mode: "eclipse", desc: "活动武器：爆炸，平 A 有 25% 几率秒杀小怪", activity: true, icon: "🌙" },
  { id: 5, name: "寒霜法杖", cost: 450, dmg: 26, rate: 0.73, mode: "frost", desc: "平 A 减速并短暂冻结目标", icon: "❄️" },
  { id: 6, name: "圣光法杖", cost: 0, dmg: 30, rate: 0.73, mode: "holy", desc: "活动武器：对黑暗生物造成额外伤害", activity: true, icon: "✨" },
  { id: 7, name: "古龙法杖", cost: 0, dmg: 36, rate: 0.96, mode: "dragon", desc: "活动武器：爆炸并点燃怪物", activity: true, icon: "🐉" },
  { id: 8, name: "雷霆法杖", cost: 650, dmg: 28, rate: 0.8, mode: "thunder", desc: "平 A 连锁并短暂麻痹", icon: "⚡" },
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
  desc: string;
}

export const MONSTER_TYPES: Record<string, MonsterType> = {
  bat: { key: "bat", name: "墓园蝙蝠", model: "A 紫黑墓园蝙蝠", tier: "小怪", kind: "近战", hp: 38, speed: 82, dmg: 7, range: 265, coin: 8, color: "#3b1163", r: 19, fly: true, dark: true, desc: "紫黑墓园蝙蝠：破损的紫黑翅膀、血红眼睛、尖牙与尖刺项圈，成群飞扑到塔下咬塔，数量多但血量低。" },
  thrower: { key: "thrower", name: "小骷髅投手", model: "B 墓园投手", tier: "小怪", kind: "远程", hp: 48, speed: 55, dmg: 8, range: 520, coin: 9, color: "#e7e5e4", r: 19, dark: true, desc: "戴破铁盔、背着装满骨头的布袋，幽绿眼睛的小骷髅投手，站在远处扔骨头，不杀掉会一直攻击高塔。" },
  spider: { key: "spider", name: "墓穴蜘蛛", model: "B 骨纹蜘蛛", tier: "小怪", kind: "近战", hp: 44, speed: 96, dmg: 9, range: 264, coin: 9, color: "#4b5563", r: 18, dark: true, desc: "背甲带骨白骷髅纹的墓穴蜘蛛，移动最快的小怪，贴塔后造成一次伤害消失。" },
  skeleton: { key: "skeleton", name: "骷髅士兵", model: "C 青铜骷髅士兵", tier: "普通", kind: "近战", hp: 92, speed: 48, dmg: 12, range: 268, coin: 13, color: "#b0793c", r: 23, dark: true, desc: "全套青铜盔甲、弯刀与镶蓝宝石的圆盾，幽蓝眼睛的骷髅士兵，亡灵军团的基础步兵。" },
  zombie: { key: "zombie", name: "墓碑行尸", model: "A 背墓碑行尸", tier: "普通", kind: "近战", hp: 165, speed: 34, dmg: 17, range: 270, coin: 17, color: "#65a30d", r: 26, dark: true, desc: "背着整块刻十字墓碑的行尸，血厚速度慢，撞塔伤害高。" },
  archer: { key: "archer", name: "骷髅弓箭手", model: "A 兜帽骷髅弓箭手", tier: "普通", kind: "远程", hp: 80, speed: 46, dmg: 13, range: 610, coin: 16, color: "#a8a29e", r: 22, dark: true, desc: "披兜帽的骷髅弓箭手，射程很远，停在后排持续射箭。" },
  cultist: { key: "cultist", name: "黑暗信徒", model: "A 紫袍信徒", tier: "普通", kind: "远程", hp: 105, speed: 44, dmg: 16, range: 575, coin: 20, color: "#5b21b6", r: 23, dark: true, desc: "紫袍蒙面的黑暗信徒，面容藏在兜帽阴影里，吟唱黑暗法术攻击高塔。" },
  gargoyle: { key: "gargoyle", name: "石像鬼", model: "B 黑曜石石像鬼", tier: "精英", kind: "近战", hp: 285, speed: 36, dmg: 24, range: 278, coin: 45, color: "#171a26", r: 31, shield: 130, desc: "黑曜石身躯上长满紫色水晶，带石盾挡在前面保护后排，先破盾再打本体。" },
  werewolf: { key: "werewolf", name: "狼人", model: "C 白狼王", tier: "精英", kind: "近战", hp: 320, speed: 58, dmg: 27, range: 272, coin: 50, color: "#e8ecf4", r: 29, desc: "雪白毛发、银色肩甲与额冠、寒气环绕的四足白狼王，残血后会加速冲塔，留控制卡防它最后一扑。" },
  vampire: { key: "vampire", name: "吸血鬼贵族", model: "C 血月女王", tier: "精英", kind: "远程", hp: 300, speed: 45, dmg: 22, range: 560, coin: 55, color: "#991b1b", r: 27, dark: true, desc: "血月光环下的吸血鬼女王：红色长发、蝙蝠翅膀与血色王冠，释放血魔法并回复自身生命。" },
  necromancer: { key: "necromancer", name: "亡灵法师", model: "C 幽魂亡灵法师", tier: "精英", kind: "远程", hp: 275, speed: 40, dmg: 19, range: 590, coin: 55, color: "#67e8f9", r: 27, dark: true, desc: "半透明的幽魂亡灵法师：无面幽光、灵魂锁链缠身，会不断召唤骷髅士兵，优先击杀。" },
  knight: { key: "knight", name: "死亡骑士", model: "C 血月死亡骑士", tier: "精英", kind: "近战", hp: 430, speed: 42, dmg: 34, range: 276, coin: 70, color: "#7f1d1d", r: 30, shield: 180, dark: true, desc: "黑红重甲、血月胸纹、金色眼睛与红色巨剑的死亡骑士，重甲带盾，撞塔伤害极高。" },
  banshee: { key: "banshee", name: "女妖", model: "C 幽魂女妖", tier: "精英", kind: "远程", hp: 310, speed: 52, dmg: 25, range: 600, coin: 65, color: "#a5f3fc", r: 26, fly: true, dark: true, desc: "半透明的幽魂女妖：白色长发、灵魂锁链缠身，飘在空中尖啸攻击，移动较快。" },
  boss: { key: "boss", name: "骨龙", model: "C 血月骨龙", tier: "Boss", kind: "混合", hp: 1900, speed: 27, dmg: 38, range: 430, coin: 220, color: "#7c1d26", r: 58, dark: true, desc: "血月骨龙：深红黑骨、金色龙角、翼膜带血月纹路。近战与远程混合，远处喷亡灵火焰，靠近后爪击，还能召唤小怪。胸腔的血红心脏是弱点。" },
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
}

// Smooth per-level strength: every level is a little harder than the one
// before it. Monster HP / damage / count / kill coins / clear reward all
// rise monotonically with the level number and the spawn interval
// shrinks, as continuous curves — no steps at the 普通/困难/噩梦 bands.
export function levelScaling(level: number): LevelScaling {
  const t = Math.min(1, Math.max(0, (level - 1) / (TOTAL_LEVELS - 1)));
  return {
    hpMul: 1 + 1.9 * Math.pow(t, 1.25),
    dmgMul: 1 + 0.9 * Math.pow(t, 1.2),
    coinMul: 1 + 1.1 * t,
    countMul: 1 + 0.7 * t,
    rewardMul: 1 + 1.6 * t,
    spawnInterval: 1.15 * (1 - 0.37 * t),
  };
}

export const TOTAL_LEVELS = 200;
// Every level is exactly 30 waves — no star ratings any more. Progress
// stores the best wave count reached per level; a level counts as
// cleared at 30/30 waves.
export const WAVES_PER_LEVEL = 30;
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
//   waves 11-21 : a few elites mixed in (~12% of slots);
//   waves 22-30 : elites grow common (~26%, final wave ~34%).
// The bone-dragon Boss appears ONLY in the final wave of milestone
// levels (every 5th level; two at level 200) — never anywhere else.
export function buildWaves(level: number): string[][] {
  const pool = poolForLevel(level);
  const scaling = levelScaling(level);
  const total = Math.round((52 + Math.min(level, 140) * 0.75) * scaling.countMul);
  const byTier = (tier: string) => pool.filter((k) => MONSTER_TYPES[k]!.tier === tier);
  let smalls = byTier("小怪");
  let normals = byTier("普通");
  const poolElites = byTier("精英");
  if (smalls.length === 0) smalls = normals;
  if (normals.length === 0) normals = smalls;
  const basic = [...smalls, ...normals];
  const elites = poolElites.length > 0 ? poolElites : ELITE_KEYS;
  const waves: string[][] = [];
  let eliteCursor = level % elites.length;
  for (let i = 0; i < WAVES_PER_LEVEL; i++) {
    const f = i / (WAVES_PER_LEVEL - 1);
    const weight = 0.55 + 1.5 * Math.pow(f, 1.15);
    const size = Math.max(2, Math.round((total / WAVES_PER_LEVEL) * weight * 1.35));
    const eliteChance = i === WAVES_PER_LEVEL - 1 ? 0.34 : f < 0.34 ? 0 : f < 0.7 ? 0.12 : 0.26;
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
  if (isMilestoneLevel(level)) {
    waves[WAVES_PER_LEVEL - 1]!.push("boss");
    if (level === 200) waves[WAVES_PER_LEVEL - 1]!.push("boss");
  }
  return waves;
}

// ---------- late-game monster buffs ----------
// Buffs grow on ONE smooth progress curve p in [0,1] that combines the
// level and the wave, so nothing ever jumps suddenly: p = ((level-1)
// + (wave-1)/30) / 199. Effects:
//   hpPct      — +% max HP for every monster (up to +260%);
//   ctrlResist — elites / bosses only: control durations are cut by
//                this % (elites up to 55%, bosses up to 70%); control
//                cards can shred it back down;
//   ctrlImmune — full hard-control immunity, ONLY for the final-wave
//                Boss of milestone levels from level 150 on (slows
//                still work);
//   aaResist   — the elf's auto-attack (平A) damage is cut by this %
//                for every monster (up to 65%): late game the 平A only
//                finishes off stragglers, cards do the real damage.
export interface MonsterBuffs {
  hpPct: number;
  ctrlResist: number;
  ctrlImmune: boolean;
  aaResist: number;
}

export function buffProgress(level: number, wave: number): number {
  const raw = (level - 1 + (wave - 1) / WAVES_PER_LEVEL) / (TOTAL_LEVELS - 1);
  return Math.min(1, Math.max(0, raw));
}

export function monsterBuffs(level: number, wave: number, tier: string): MonsterBuffs {
  const p = buffProgress(level, wave);
  const hpPct = Math.round(260 * Math.pow(p, 1.3));
  const aaResist = Math.round(65 * Math.pow(p, 1.2));
  let ctrlResist = 0;
  if (tier === "精英") ctrlResist = Math.round(55 * Math.max(0, (p - 0.15) / 0.85));
  if (tier === "Boss") ctrlResist = Math.round(70 * Math.max(0, (p - 0.1) / 0.9));
  const ctrlImmune = tier === "Boss" && level >= 150 && wave >= WAVES_PER_LEVEL && isMilestoneLevel(level);
  return { hpPct, ctrlResist, ctrlImmune, aaResist };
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
  1: { ctrl: 5, shred: 15, zoneDps: 12 }, // 月光藤蔓 A： 缠绕消耗
  2: { dmg: 55, ctrl: 1.6, shred: 10 }, // 恶魔齿轮： 齿轮砸落伤害 + 接触冻结（齿轮数/停留时长随阶位，见 engine)
  3: { ctrl: 3, shred: 25 }, // 圣光锁链 A： 束缚削抗
  4: { ctrl: 6 }, // 迷雾领域 A： 减速落空
  5: { dmg: 120, shieldMul: 1.5, zoneDps: 25 }, // 爆裂火球 A： 爆炸燃烧（zoneDps = 燃烧/秒）
  6: { dmg: 90, eliteMul: 1.3, ctrl: 0.6 }, // 雷电连锁 A： 连锁麻痹（ctrl = 麻痹秒数）
  7: { zoneDps: 30, pct: 0.01 }, // 奥术箭雨 A： 多段百分比（pct = 每秒最大生命 %)
  8: { dmg: 65, shieldMul: 2 }, // 精灵贯穿箭 C： 多重贯穿箭（dmg = 每支）
  9: { ctrl: 3, shred: 20 }, // 时间停滞 A： 全屏停滞
  10: { ctrl: 2.5, shred: 20 }, // 世界树根须 A： 全屏缠绕消耗
  11: { vuln: 0.3, ctrl: 6 }, // 月蚀领域 C： 月蚀增伤（领域内卡牌伤害 +30%)
  12: { dmg: 120, pct: 0.15 }, // 放逐之门 A： 放逐精英（回归伤害 = dmg + pct×最大生命）
  13: { dmg: 260, pct: 0.04, shieldMul: 1.5, zoneDps: 30 }, // 陨星坠落 A： 陨星燃烧
  14: { dmg: 110, darkDmg: 160, eliteMul: 1.6 }, // 圣光审判 C： 审判精英
  15: { dmg: 80, eliteMul: 1.2, zoneDps: 40 }, // 古龙吐息 A： 扇形灼烧（zoneDps = 燃烧/秒）
  16: { dmg: 260, pct: 0.06, eliteMul: 1.4 }, // 终焉之箭 B： 贯穿全屏（每只命中）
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
// by star in the engine; merging to 2★/3★ is meant to hit noticeably
// harder, and the rank multiplier stacks on top).
export const NORMAL_NUMBERS: Record<number, NormalNumbers> = {
  1: { dmg: 55, shieldMul: 1.3 }, // 小火球 B： 抛物线小范围爆炸
  2: { dmg: 40, pct: 0.01, ctrl: 0.9 }, // 冰锥术： 天降冰锥冻结（根数 = 星级，ctrl 另 +0.3/星）
  3: { ctrl: 2.5, shred: 10 }, // 藤蔓束缚 B： 范围缠绕（ctrl 另 +0.7/星）
  4: { dmg: 40, eliteMul: 1.2 }, // 闪电箭 B： 抛物线连锁闪电
  5: { zoneDps: 9 }, // 毒雾 C： 叠毒（zoneDps = 每层毒/秒，最高 5 层）
  6: { dmg: 20 }, // 疾风波： 风系击退（范围/距离随星级，3 星全屏 + 易伤）
};

// Human-readable stat line for card faces / codex, computed from the
// same constants the engine uses (rank/star scaling included).
export function skillStatLine(id: number, rank: number): string {
  const n = SKILL_NUMBERS[id] ?? {};
  const M = skillRankMults(rank);
  const parts: string[] = [];
  if (n.dmg) parts.push(`伤害 ${Math.round(n.dmg * M.dmg)}`);
  if (n.darkDmg) parts.push(`对黑暗 ${Math.round(n.darkDmg * M.dmg)}`);
  if (n.zoneDps) parts.push(`持续 ${Math.round(n.zoneDps * M.dmg)}/秒`);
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
  if (id === 12) parts.push("锁链拖入地狱 · 放逐 3 秒后回归");
  return parts.join(" · ");
}

export function normalStatLine(id: number, star: number, rank: number): string {
  const n = NORMAL_NUMBERS[id] ?? {};
  const RM = normalRankMult(rank);
  const parts: string[] = [];
  if (id === 5) {
    // 毒雾 C 叠毒： per-stack dps, up to 5 stacks.
    parts.push(`每层毒 ${Math.round((n.zoneDps ?? 9) * star * RM)}/秒 · 最高 5 层`);
    return parts.join(" · ");
  }
  if (id === 6) {
    // 疾风波： knockback shape is the card's identity, per star.
    if (n.dmg) parts.push(`伤害 ${Math.round(n.dmg * star * RM)}`);
    if (star === 1) parts.push("小范围微微击退");
    else if (star === 2) parts.push("范围变大 · 击退更远");
    else parts.push("全屏大风强力击退 · 全体受伤 +25%（Boss 按免控几率击退）");
    return parts.join(" · ");
  }
  if (n.dmg) parts.push(`伤害 ${Math.round(n.dmg * star * RM)}`);
  if (n.heal) parts.push(`回高塔 ${Math.round(n.heal * star * RM)}`);
  if (n.zoneDps) parts.push(`持续 ${Math.round(n.zoneDps * star * RM)}/秒`);
  if (n.pct) parts.push(`+目标生命上限 ${(n.pct * star * 100).toFixed(1)}% 伤害`);
  if (n.shieldMul && n.shieldMul > 1) parts.push(`破盾 ×${n.shieldMul}`);
  if (n.eliteMul && n.eliteMul > 1) parts.push(`精英/Boss 增伤 +${Math.round((n.eliteMul - 1) * 100)}%`);
  if (n.ctrl) {
    const secs = id === 2 ? (0.9 + star * 0.3) * RM : n.ctrl + (id === 3 ? star * 0.7 : 0);
    parts.push(`${id === 2 ? "冻结" : "控制"} ${secs.toFixed(1)} 秒`);
  }
  if (id === 2) parts.push(`冰锥 ${star} 根`);
  if (n.shred) parts.push(`削控制抵抗 ${n.shred}%`);
  return parts.join(" · ");
}

export interface Activity {
  level: number;
  text: string;
  weapon?: number;
  coins?: number;
}

export const ACTIVITIES: Activity[] = [
  { level: 2, text: "通关第 2 关：120 游戏币", coins: 120 },
  { level: 5, text: "通关第 5 关：月蚀法杖", weapon: 4 },
  { level: 10, text: "通关第 10 关：圣光法杖", weapon: 6 },
  { level: 15, text: "通关第 15 关：古龙法杖", weapon: 7 },
  { level: 20, text: "通关第 20 关：500 游戏币", coins: 500 },
];

export const TOWER_BASE_HP = 520;
export const TOWER_HP_PER_LEVEL = 90;
export const TOWER_UPGRADE_COST = (level: number) => 150 + (level - 1) * 120;
export const LEVEL_REWARD = (levelIndex: number) => 100 + Math.round(Math.sqrt(levelIndex) * 60);
// Normal-card draw interval (user rule, 2026-12-11: slowed to 8s
// per card). At 8s per card (plus the 3-card opening hand and the
// merge bonuses) the element economy runs slower than the original
// 3s tuning — the first 高级 skill card takes a few minutes of
// draws and merges to afford, legendaries later still.
export const NORMAL_CARD_INTERVAL = 8;
// In-battle hand cap (user rule, 2026-12-11): at most 10 normal
// cards in hand; when full, the draw timer waits for a free slot
// instead of dealing. Merging is automatic — 3 same name+star fuse
// into the next star the moment they exist, chaining included.
export const NORMAL_HAND_LIMIT = 10;

// ---------- elements （金木水火土） & particles （颗粒） ----------
// Gaining a normal card grants particles of that card's element;
// merging grants bonus particles; every 10 particles convert into 1
// whole element (overflow particles are kept). A skill card's FIRST
// manual cast in a battle consumes whole elements (SKILL_COSTS); its
// automatic re-casts from the top bar are free.
// Six elements: the classic 金木水火土 plus 风 (wind), added when
// 击退波 was redesigned into the wind card 疾风波. No skill card
// costs wind yet — wind particles/elements simply accumulate from
// 疾风波 gains and merges like the other five.
export type ElementKey = "metal" | "wood" | "water" | "fire" | "earth" | "wind";

export const ELEMENT_ORDER: ElementKey[] = ["metal", "wood", "water", "fire", "earth", "wind"];

export const ELEMENT_META: Record<ElementKey, { label: string; color: string }> = {
  metal: { label: "金", color: "#facc15" },
  wood: { label: "木", color: "#4ade80" },
  water: { label: "水", color: "#38bdf8" },
  fire: { label: "火", color: "#fb923c" },
  earth: { label: "土", color: "#d6a35c" },
  wind: { label: "风", color: "#5eead4" },
};

export const PARTICLES_PER_ELEMENT = 10;
export const PARTICLES_PER_CARD_GAIN = 5;
export const PARTICLES_MERGE_TO_2 = 5;
export const PARTICLES_MERGE_TO_3 = 10;

// Which element each normal card belongs to (user-fixed mapping;
// 修复术/箭矢齐射 removed, 疾风波 is the wind card).
export const NORMAL_ELEMENT: Record<number, ElementKey> = {
  1: "fire", // 小火球
  2: "water", // 冰锥术
  3: "wood", // 藤蔓束缚
  4: "metal", // 闪电箭
  5: "earth", // 毒雾
  6: "wind", // 疾风波（风系）
};

// Whole-element cost of a skill card's first manual cast per battle
// (user-fixed table). Auto re-casts never consume elements.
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

// ---------- card ranks （升阶） ----------
// Every skill card and normal card has a permanent rank from 1 to 5, stored
// in the account save. Ranks are bought with 卡牌碎片 (card fragments),
// which are granted at battle settlement. In battle, a normal card also has
// a temporary star level from merging; the permanent rank is the base and
// always applies on top of the star level.

export const RANK_MAX = 5;
export const RANK_NAMES = ["一阶", "二阶", "三阶", "四阶", "五阶"];

// Cost in fragments to go from `rank` to `rank + 1`.
export function skillRankUpCost(card: SkillCard, rank: number): number {
  return (card.tier === "传说" ? 25 : 15) * rank;
}
export function normalRankUpCost(rank: number): number {
  return 8 * rank;
}

// Fragments granted at settlement: a full 30-wave clear pays the
// most (scaled by the level's difficulty band); a loss still pays a
// little, growing with the waves survived.
export function fragmentReward(won: boolean, wavesCleared: number, level: number): number {
  const diffBonus = { normal: 0, hard: 3, nightmare: 10 }[difficultyForLevel(level)];
  if (!won) return 3 + Math.floor(wavesCleared / 6);
  return 14 + diffBonus;
}

// Battle multipliers from a card's permanent rank.
export function skillRankMults(rank: number): { dmg: number; ctrl: number; range: number; cd: number } {
  const r = Math.max(1, Math.min(RANK_MAX, rank)) - 1;
  return { dmg: 1 + 0.15 * r, ctrl: 1 + 0.12 * r, range: 1 + 0.06 * r, cd: 1 - 0.04 * r };
}
export function normalRankMult(rank: number): number {
  const r = Math.max(1, Math.min(RANK_MAX, rank)) - 1;
  return 1 + 0.2 * r;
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
