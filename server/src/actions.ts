// Actions for 精灵守塔完整版: account registration/login with salted PBKDF2
// password hashing, token sessions, per-account cloud saves, and the global
// leaderboard derived from those saves.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, desc, eq, isNull, lt, sql } from "drizzle-orm";
import * as schema from "./schema";

// ---------- shared shapes ----------

// Progress is stored per level as the best WAVE count held (every
// level is 30 waves; 30 = cleared). Legacy saves stay parseable and
// are converted, never wiped: entries written by older builds carry
// per-(level, difficulty) star ratings (including the removed "hell"
// tier) — any entry with stars > 0 meant the level was cleared, so
// it converts to a full 30 waves.
const legacyDifficultySchema = z.enum(["normal", "hard", "hell", "nightmare"]);

const WAVES_PER_LEVEL = 30;

// Inventory caps, unified 2026-12-21 at the higher of the old
// client/server numbers so no owned item is dropped: clothes and
// gems both 300 everywhere (client gameData CLOTHING/GEM_
// INVENTORY_MAX, saveUtil clamp, this schema, auction return).
const CLOTHING_INVENTORY_MAX = 300;
const GEM_INVENTORY_MAX = 300;

// 钳制 (clamping, user-fixed 2026-12-18): a save field over its
// cap is truncated/clamped down to the cap — only the overflow is
// cut, every other field saves as usual. No cap in this schema may
// reject the whole save again (the powerPeak 10M cap did exactly
// that and silently stopped recording all progress). The same
// schemas parse stored saves on load, so an already-stored
// over-cap value also reads back clamped instead of resetting to
// its default. Under-length guards on the fixed-size rank arrays
// stay: a truncated payload must not wipe ranks to 1阶.
function clampedInt(min: number, max: number) {
  return z
    .number()
    .transform((value) => Math.max(min, Math.min(max, Math.floor(value))));
}

function clampedArray<Item extends z.ZodTypeAny>(item: Item, max: number) {
  return z.array(item).transform((items) => items.slice(0, max));
}

function clampedString(max: number) {
  return z.string().transform((value) => value.slice(0, max));
}

function clampedIdString(max: number) {
  return z
    .string()
    .min(1)
    .transform((value) => value.slice(0, max));
}

const progressEntrySchema = z.object({
  level: clampedInt(1, 200),
  waves: clampedInt(0, WAVES_PER_LEVEL).optional(),
  stars: clampedInt(0, 3).optional(),
  difficulty: legacyDifficultySchema.optional(),
});

const progressOutSchema = z.object({
  level: z.number().int().min(1).max(200),
  waves: z.number().int().min(0).max(WAVES_PER_LEVEL),
});

type ProgressEntry = z.infer<typeof progressEntrySchema>;

function normalizeProgress(entries: ProgressEntry[]): z.infer<typeof progressOutSchema>[] {
  const best = new Map<number, number>();
  for (const entry of entries) {
    const waves = entry.waves ?? (entry.stars && entry.stars > 0 ? WAVES_PER_LEVEL : 0);
    if (waves <= 0) continue;
    if (waves > (best.get(entry.level) ?? 0)) best.set(entry.level, waves);
  }
  return [...best.entries()]
    .map(([level, waves]) => ({ level, waves }))
    .sort((a, b) => a.level - b.level);
}

const saveDataSchema = z.object({
  coins: clampedInt(0, 99999999),
  progress: clampedArray(progressEntrySchema, 400),
  weapons: clampedArray(clampedInt(0, 8), 9),
  equippedWeapon: clampedInt(0, 8),
  towerLevel: clampedInt(1, 10),
  activitiesClaimed: clampedArray(clampedInt(1, 20), 20),
  seenMonsters: clampedArray(clampedIdString(32), 32),
  // Card progression: fragment balance plus per-card permanent ranks
  // (normal cards 1-100 PER STAR LEVEL since 2026-12-18 — 6 cards x
  // 4 stars = 24 tracks at index (cardId-1)*4 + (star-1); skill
  // cards 1-5, skillRanks by skill card id - 1, 16 cards). Legacy
  // saves carry 6 entries (one rank per normal card, replicated
  // over the four stars) or 8 (pre-2026-12-11 redesign); every
  // length parses here and is converted by normalizeNormalRanks
  // below — never rejected, never wiped.
  fragments: clampedInt(0, 999999).default(0),
  normalRanks: z
    .array(clampedInt(1, 100))
    .min(6)
    .transform((ranks) => ranks.slice(0, 24))
    .default(Array.from({ length: 24 }, () => 1)),
  skillRanks: z
    .array(clampedInt(1, 5))
    .min(16)
    .transform((ranks) => ranks.slice(0, 16))
    .default([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]),
  // Claimed 战力里程碑 thresholds (one-time rewards). Legacy saves
  // predate the field and parse with the empty default.
  powerMilestonesClaimed: clampedArray(clampedInt(0, 99999999), 20).default([]),
  // 历史最高战力： the highest total power this account has ever
  // reached (kept even if a weaker weapon is equipped later).
  // At the old 10,000,000 hard cap, any account whose total
  // crossed 10M had EVERY saveProgress rejected by schema
  // validation, so its progress silently stopped recording
  // (2026-12-18 玩家001 report). The cap now clamps instead of
  // rejecting (see clampedInt above).
  powerPeak: clampedInt(0, 99999999).default(0),
  // 抽奖加成： levels (0-10) of the 30 lottery bonuses, indexed by
  // LOTTERY_BONUSES order in client/src/gameData.ts (红5 金7 紫8
  // 蓝6 白4). lotteryPity counts draws since the last gold-or-
  // better (30 = guaranteed); lotteryDraws is the lifetime total.
  // Legacy saves predate all three and parse with the defaults.
  lotteryLevels: z
    .array(clampedInt(0, 10))
    .min(30)
    .transform((levels) => levels.slice(0, 30))
    .default(Array.from({ length: 30 }, () => 0)),
  lotteryPity: clampedInt(0, 29).default(0),
  lotteryDraws: clampedInt(0, 1000000).default(0),
  // 魔法水晶球 (crystal balls): the lottery currency — bought with
  // coins up to a daily limit (ballBuyDate "YYYY-MM-DD" + how many
  // were bought that day) and granted by level rewards. Legacy saves
  // predate all three and parse with the defaults.
  crystalBalls: clampedInt(0, 999999).default(0),
  ballBuyDate: clampedString(10).default(""),
  ballBoughtToday: clampedInt(0, 999).default(0),
  // 宠物系统： petCoins is the pet shop's special currency (battle
  // settlement; legacy saves get the 50-coin starter grant once via
  // this default, then the stored balance rules). pets is the whole
  // inventory — speciesId 1-7, realm 0-5 （恶魔..魔神）, points 0-9
  // toward the next realm; equippedPetUid is the 出战 pet (null =
  // none). Legacy saves predate all three and parse with defaults.
  petCoins: clampedInt(0, 99999999).default(50),
  pets: clampedArray(
    z.object({
      uid: clampedIdString(64),
      speciesId: clampedInt(1, 7),
      realm: clampedInt(0, 5),
      points: clampedInt(0, 9),
    }),
    300,
  ).default([]),
  equippedPetUid: clampedString(64).nullable().default(null),
  // 阵法： three formation slots (uid or null per slot, scales
  // 100%/70%/40%). Legacy saves carry only equippedPetUid; loadSave
  // folds it into slot 1. equippedPetUid is kept in sync as slot 1
  // for older clients.
  formationPetUids: clampedArray(clampedString(64).nullable(), 3).default([]),
  // 每日副本 last run date "YYYY-MM-DD" (local), how many of the
  // day's 3 runs were used on that date (2026-12-18: 每天3次； a
  // legacy save with today's date but count 0 used its single old
  // run — the client reads that as 1), and 挂机 idle accrual anchor
  // (epoch ms, 0 = timer not started yet).
  petDungeonDate: clampedString(10).default(""),
  petDungeonCount: clampedInt(0, 99).default(0),
  petIdleAt: clampedInt(0, 9999999999999).default(0),
  // 武器核心宝石： the whole gem inventory (kindId 1-15 encodes the
  // category: 1-5 攻击 / 6-10 控制 / 11-15 生存； quality 0-7 =
  // 白绿蓝紫橙金红彩虹； points 0-9 = swallow progress toward the
  // next quality, 吞噬同品质宝石升品质）, the 15 socket uids (5 per
  // category), the draw pity counter (draws since the last 橙色+)
  // and the lifetime draw total. Legacy saves predate all four (and
  // pre-swallow saves predate points) and parse with the defaults —
  // never rejected, never wiped.
  gems: clampedArray(
    z.object({
      uid: clampedIdString(64),
      kindId: clampedInt(1, 15),
      quality: clampedInt(0, 7),
      points: clampedInt(0, 9).default(0),
    }),
    GEM_INVENTORY_MAX,
  ).default([]),
  gemSockets: clampedArray(clampedString(64).nullable(), 15).default([]),
  gemPity: clampedInt(0, 59).default(0),
  gemDraws: clampedInt(0, 1000000).default(0),
  // 管理员测验号 one-time grants (2026-12-18): 玩家001 was granted
  // 3x 魔神 (max realm) of every pet species and a full socketed
  // set of 彩虹 (max quality) core gems. Each flag flips true when
  // its grant lands so it never re-fires and wipes later testing
  // (buying / swallowing / unsocketing). Legacy saves parse false.
  adminPetGrantV1: z.boolean().default(false),
  adminGemGrantV1: z.boolean().default(false),
  // 衣服 (clothing, 2026-12-18): the whole wardrobe — slot 1-6
  // （王冠/上衣/裤子/鞋子/斗篷/饰品）, level 1-5, no quality tiers —
  // plus the six worn uids (index = slot - 1, null = empty).
  // 世界挑战 daily runs: last run date + runs used that day (3/day).
  // Legacy saves predate all four and parse with the defaults.
  clothes: clampedArray(
    z.object({
      uid: clampedIdString(64),
      slot: clampedInt(1, 6),
      level: clampedInt(1, 5),
      // 世界挑战特殊衣服 (2026-12-24): true only for challenge drops;
      // legacy/shop pieces parse false and stay ordinary clothes.
      special: z.boolean().default(false),
    }),
    CLOTHING_INVENTORY_MAX,
  ).default([]),
  equippedClothes: clampedArray(clampedString(64).nullable(), 6).default([]),
  challengeDate: clampedString(10).default(""),
  challengeCount: clampedInt(0, 99).default(0),
  adminClothingGrantV1: z.boolean().default(false),
  // 挂机奖励 / 一键扫荡 / 特殊装备 (2026-12-24). Legacy saves parse
  // with the idle timer unstarted (0 — first open starts it, no
  // back-pay), no sweeps used, and no special gear owned/carried.
  idleRewardAt: clampedInt(0, 9999999999999).default(0),
  sweepDate: clampedString(10).default(""),
  sweepCounts: clampedArray(clampedInt(0, 3), 200).default([]),
  specialGearOwned: z.boolean().default(false),
  specialGearOn: z.boolean().default(false),
  // 卡组云端 (2026-12-18): the 8 skill-card ids brought into battle,
  // stored in the cloud save instead of only localStorage. null =
  // a legacy save that predates the field (client migrates its
  // local deck up once); [] is a real, intentionally emptied deck.
  deck: clampedArray(clampedInt(1, 16), 8).nullable().default(null),
});

type SaveData = z.infer<typeof saveDataSchema>;

// Converts a normal-card rank array to the current 24-track layout
// (6 cards x 4 star levels, index (cardId-1)*4 + (star-1)).
// Legacy 8-card order: [小火球， 冰锥术， 藤蔓束缚， 闪电箭， 毒雾，
// 修复术（removed), 击退波， 箭矢齐射（removed)] — the removed cards'
// ranks are dropped and 击退波's rank carries over to its redesign,
// 疾风波 (new id 6). A legacy 6-entry array replicates each card's
// rank over its four star tracks. Anything unexpected falls back
// to padded 1阶 tracks instead of failing the save.
function normalizeNormalRanks(ranks: number[]): number[] {
  const clamp = (r: number | undefined) =>
    Math.max(1, Math.min(100, Math.floor(r ?? 1) || 1));
  if (ranks.length >= 24) return ranks.slice(0, 24).map(clamp);
  const species =
    ranks.length === 8
      ? [ranks[0], ranks[1], ranks[2], ranks[3], ranks[4], ranks[6]]
      : ranks.slice(0, 6);
  return Array.from({ length: 6 }, (_, card) =>
    Array.from({ length: 4 }, () => clamp(species[card])),
  ).flat();
}

const saveResponse = z.object({
  coins: z.number(),
  progress: z.array(progressOutSchema),
  weapons: z.array(z.number()),
  equippedWeapon: z.number(),
  towerLevel: z.number(),
  activitiesClaimed: z.array(z.number()),
  seenMonsters: z.array(z.string()),
  fragments: z.number(),
  normalRanks: z.array(z.number()),
  skillRanks: z.array(z.number()),
  powerMilestonesClaimed: z.array(z.number()),
  powerPeak: z.number(),
  lotteryLevels: z.array(z.number()),
  lotteryPity: z.number(),
  lotteryDraws: z.number(),
  crystalBalls: z.number(),
  ballBuyDate: z.string(),
  ballBoughtToday: z.number(),
  petCoins: z.number(),
  pets: z.array(
    z.object({
      uid: z.string(),
      speciesId: z.number(),
      realm: z.number(),
      points: z.number(),
    }),
  ),
  equippedPetUid: z.string().nullable(),
  formationPetUids: z.array(z.string().nullable()),
  petDungeonDate: z.string(),
  petDungeonCount: z.number(),
  petIdleAt: z.number(),
  gems: z.array(
    z.object({ uid: z.string(), kindId: z.number(), quality: z.number(), points: z.number() }),
  ),
  gemSockets: z.array(z.string().nullable()),
  gemPity: z.number(),
  gemDraws: z.number(),
  adminPetGrantV1: z.boolean(),
  adminGemGrantV1: z.boolean(),
  clothes: z.array(
    z.object({
      uid: z.string(),
      slot: z.number(),
      level: z.number(),
      special: z.boolean(),
    }),
  ),
  equippedClothes: z.array(z.string().nullable()),
  challengeDate: z.string(),
  challengeCount: z.number(),
  adminClothingGrantV1: z.boolean(),
  idleRewardAt: z.number(),
  sweepDate: z.string(),
  sweepCounts: z.array(z.number()),
  specialGearOwned: z.boolean(),
  specialGearOn: z.boolean(),
  deck: z.array(z.number()).nullable(),
  // 存档版本号： bumped on every server write; the client sends it
  // back as baseVersion on saveProgress (see schema.ts).
  version: z.number(),
  updatedAt: z.string(),
});

const authResponse = z.object({
  token: z.string(),
  username: z.string(),
  save: saveResponse,
});

function defaultSave(): SaveData {
  return {
    coins: 0,
    progress: [],
    weapons: [0],
    equippedWeapon: 0,
    towerLevel: 1,
    activitiesClaimed: [],
    seenMonsters: [],
    fragments: 0,
    normalRanks: Array.from({ length: 24 }, () => 1),
    skillRanks: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    powerMilestonesClaimed: [],
    powerPeak: 0,
    lotteryLevels: Array.from({ length: 30 }, () => 0),
    lotteryPity: 0,
    lotteryDraws: 0,
    crystalBalls: 0,
    ballBuyDate: "",
    ballBoughtToday: 0,
    petCoins: 50,
    pets: [],
    equippedPetUid: null,
    formationPetUids: [null, null, null],
    petDungeonDate: "",
    petDungeonCount: 0,
    petIdleAt: 0,
    gems: [],
    gemSockets: Array.from({ length: 15 }, () => null),
    gemPity: 0,
    gemDraws: 0,
    adminPetGrantV1: false,
    adminGemGrantV1: false,
    clothes: [],
    equippedClothes: [null, null, null, null, null, null],
    challengeDate: "",
    challengeCount: 0,
    adminClothingGrantV1: false,
    idleRewardAt: 0,
    sweepDate: "",
    sweepCounts: Array.from({ length: 200 }, () => 0),
    specialGearOwned: false,
    specialGearOn: false,
    deck: [1, 5, 6, 8, 9, 13, 14, 16],
  };
}

// 卡组 cleanup: unique skill ids 1-16, at most 8; null stays null
// (legacy save, deck not migrated yet).
function normalizeDeck(deck: number[] | null | undefined): number[] | null {
  if (deck == null) return null;
  return [...new Set(deck.filter((id) => Number.isInteger(id) && id >= 1 && id <= 16))].slice(0, 8);
}

// Sweep counts: exactly 200 entries (index = level - 1), each
// clamped 0-3. Legacy saves carry [] and read as all-zero.
function normalizeSweepCounts(data: SaveData): number[] {
  return Array.from({ length: 200 }, (_, i) =>
    Math.max(0, Math.min(3, Math.floor(data.sweepCounts?.[i] ?? 0) || 0)),
  );
}

// Clothing cleanup: unique uids (first wins). Mirrors
// equippedClothes in client gameData.
function normalizeClothes(data: SaveData): SaveData["clothes"] {
  const seen = new Set<string>();
  return (data.clothes ?? []).filter((piece) => {
    if (seen.has(piece.uid)) return false;
    seen.add(piece.uid);
    return true;
  });
}

// Worn pieces: exactly six entries (index = slot - 1), only uids
// that exist in the wardrobe and belong to that slot.
function normalizeEquippedClothes(data: SaveData): Array<string | null> {
  const byUid = new Map(normalizeClothes(data).map((c) => [c.uid, c]));
  return Array.from({ length: 6 }, (_, i) => {
    const uid = data.equippedClothes?.[i] ?? null;
    if (!uid) return null;
    const piece = byUid.get(uid);
    return piece && piece.slot === i + 1 ? uid : null;
  });
}

// Gem inventory cleanup: unique uids (first wins) and swallow
// points clamped to 0-9, zeroed at 彩虹 (quality 7, the cap).
function normalizeGems(data: SaveData): SaveData["gems"] {
  const seen = new Set<string>();
  return (data.gems ?? []).filter((gem) => {
    if (seen.has(gem.uid)) return false;
    seen.add(gem.uid);
    return true;
  }).map((gem) => ({
    ...gem,
    points: gem.quality >= 7 ? 0 : Math.max(0, Math.min(9, Math.floor(gem.points) || 0)),
  }));
}

// Gem sockets: exactly 15 entries, only uids that exist in the
// inventory, each gem in a socket of its own category (sockets
// 0-4 攻击 / 5-9 控制 / 10-14 生存； kindId 1-5 / 6-10 / 11-15),
// no gem socketed twice, and one kind socketed at most once (the
// first socket wins). Mirrors socketedGems in client gameData.
function normalizeGemSockets(data: SaveData): Array<string | null> {
  const byUid = new Map(normalizeGems(data).map((g) => [g.uid, g]));
  const seenUid = new Set<string>();
  const seenKind = new Set<number>();
  return Array.from({ length: 15 }, (_, socket) => {
    const uid = data.gemSockets?.[socket] ?? null;
    if (!uid || seenUid.has(uid)) return null;
    const gem = byUid.get(uid);
    if (!gem) return null;
    const socketCat = socket < 5 ? 0 : socket < 10 ? 1 : 2;
    const kindCat = gem.kindId <= 5 ? 0 : gem.kindId <= 10 ? 1 : 2;
    if (socketCat !== kindCat || seenKind.has(gem.kindId)) return null;
    seenUid.add(uid);
    seenKind.add(gem.kindId);
    return uid;
  });
}

// Leaderboard score: best waves held per level, weighted by the
// level's fixed difficulty band (levels 1-30 普通 x1, 31-65 困难 x2,
// 66-200 噩梦 x5). highestLevel is the highest FULLY cleared level.
function scoreWeightForLevel(level: number): number {
  if (level <= 30) return 1;
  if (level <= 65) return 2;
  return 5;
}

// Total 战力 (combat power) derived from a save, mirroring
// computePower in client/src/gameData.ts — keep the two in sync.
// Full build = 11,620,000 (gems +500,000, normal cards to 100阶
// +720,000 and clothing raised to 1,500,000 on top of the
// original 10,000,000).
// All 22 cards count by permanent rank (skill ids 1-8 高级， 9-16
// 传说）, plus the equipped weapon, the 30 抽奖加成 bonus levels
// (红5 金7 紫8 蓝6 白4 by LOTTERY_BONUSES index; per-level power
// 8000/4000/2500/1500/750, slot max exactly 1,000,000) and the pet
// body (the formation's three pets at 100%/70%/40%, capped at
// the 2,700,000 pet slot; the 700,000
// 阵法 reserve contributes 0 until that system exists; 衣服
// counts the six worn pieces by level, 250,000 at Lv5).
// A new account = 190,000.
const RANK_POWER_FRACTION = [0.04, 0.12, 0.28, 0.55, 1];
const WEAPON_POWER: Record<number, number> = {
  0: 30000,
  1: 180000,
  2: 360000,
  3: 540000,
  4: 750000,
  5: 720000,
  6: 975000,
  7: 450000, // 古龙法杖 (cut from 1500000, 2026-12-24)
  8: 1200000,
};

function powerOf(save: SaveData): number {
  const rankPower = (maxPerCard: number, rank: number) => {
    const r = Math.max(1, Math.min(5, Math.floor(rank) || 1));
    return Math.round(maxPerCard * RANK_POWER_FRACTION[r - 1]!);
  };
  let total = WEAPON_POWER[save.equippedWeapon] ?? WEAPON_POWER[0]!;
  // Normal cards 1-100阶 per star track (24 tracks): ranks 1-5 a
  // quarter of the original table （五阶 30,000/track), then linear
  // to 60,000 at 100阶 (mirrors normalCardPower in client gameData).
  for (const rank of normalizeNormalRanks(save.normalRanks)) {
    const r = Math.max(1, Math.min(100, Math.floor(rank) || 1));
    total += r <= 5 ? rankPower(30000, r) : 30000 + Math.round(((r - 5) / 95) * 30000);
  }
  save.skillRanks.forEach((rank, i) => {
    total += rankPower(i < 8 ? 160000 : 250000, rank);
  });
  // 抽奖加成 per-level power by index band: 0-4 红， 5-11 金，
  // 12-19 紫， 20-25 蓝， 26-29 白 (mirrors LOTTERY_BONUSES order).
  const lotteryPerLevel = (i: number) =>
    i < 5 ? 8000 : i < 12 ? 4000 : i < 20 ? 2500 : i < 26 ? 1500 : 750;
  (save.lotteryLevels ?? []).forEach((lv, i) => {
    total += lotteryPerLevel(i) * Math.max(0, Math.min(10, Math.floor(lv) || 0));
  });
  // Pet+formation: three formation slots at 100%/70%/40%.
  // Per-species 魔神 power by speciesId 1-7 （星尘小蝙蝠/史莱姆
  // 900k, 月光独角兽/精灵龙 1,400k, 永恒古龙/凤凰/麒麟 2,000k), realm
  // fraction 恶魔2% 魔将6% 魔王14% 魔尊30% 魔皇58% 魔神100% with
  // banked points interpolating toward the next realm.
  const petPowerMax: Record<number, number> = {
    1: 900000,
    2: 900000,
    3: 1400000,
    4: 1400000,
    5: 2000000,
    6: 2000000,
    7: 2000000,
  };
  const realmFraction = [0.02, 0.06, 0.14, 0.3, 0.58, 1];
  // Formation: three slots at 100%/70%/40%, capped at 2,700,000.
  const slotScales = [1, 0.7, 0.4];
  let formationTotal = 0;
  const seenFormation = new Set<string>();
  normalizeFormation(save).forEach((uid, slot) => {
    if (!uid || seenFormation.has(uid)) return;
    seenFormation.add(uid);
    const pet = (save.pets ?? []).find((x) => x.uid === uid);
    if (!pet) return;
    const max = petPowerMax[pet.speciesId] ?? 0;
    const realm = Math.max(0, Math.min(5, Math.floor(pet.realm) || 0));
    const here = realmFraction[realm]!;
    const next = realmFraction[Math.min(5, realm + 1)]!;
    const frac =
      realm >= 5 ? 1 : here + (next - here) * (Math.max(0, Math.min(9, pet.points)) / 10);
    formationTotal += Math.round(Math.round(max * frac) * (slotScales[slot] ?? 0));
  });
  total += Math.min(2700000, formationTotal);
  // 武器核心宝石： socketed gems by quality （白667 绿1667 蓝3333
  // 紫6000 橙10000 金16667 红25000 彩虹33334), banked swallow
  // points interpolating toward the next quality, capped at the
  // 500,000 gem slot (mirrors gemPower in client gameData).
  const gemPowerByQuality = [667, 1667, 3333, 6000, 10000, 16667, 25000, 33334];
  const gemByUid = new Map(normalizeGems(save).map((g) => [g.uid, g]));
  let gemTotal = 0;
  for (const uid of normalizeGemSockets(save)) {
    if (!uid) continue;
    const gem = gemByUid.get(uid);
    if (!gem) continue;
    const q = Math.max(0, Math.min(7, Math.floor(gem.quality) || 0));
    const here = gemPowerByQuality[q] ?? 0;
    gemTotal +=
      q >= 7 ? here : Math.round(here + ((gemPowerByQuality[q + 1] ?? here) - here) * (gem.points / 10));
  }
  total += Math.min(500000, gemTotal);
  // 衣服： the six worn pieces by level (Lv1 10,000 / Lv2 30,000 /
  // Lv3 70,000 / Lv4 137,500 / Lv5 250,000), capped at the
  // 1,500,000 clothing slot (mirrors clothingPower in gameData).
  const clothingFraction = [0.04, 0.12, 0.28, 0.55, 1];
  const clothesByUid = new Map(normalizeClothes(save).map((c) => [c.uid, c]));
  let clothingTotal = 0;
  normalizeEquippedClothes(save).forEach((uid) => {
    if (!uid) return;
    const piece = clothesByUid.get(uid);
    if (!piece) return;
    const lv = Math.max(1, Math.min(5, Math.floor(piece.level) || 1));
    clothingTotal += Math.round(250000 * clothingFraction[lv - 1]!);
  });
  total += Math.min(1500000, clothingTotal);
  return total;
}

function statsOf(save: SaveData): { totalWaves: number; score: number; highestLevel: number } {
  let totalWaves = 0;
  let score = 0;
  let highestLevel = 0;
  for (const entry of normalizeProgress(save.progress)) {
    totalWaves += entry.waves;
    score += entry.waves * scoreWeightForLevel(entry.level);
    if (entry.waves >= WAVES_PER_LEVEL && entry.level > highestLevel) highestLevel = entry.level;
  }
  return { totalWaves, score, highestLevel };
}

// ---------- crypto helpers (WebCrypto PBKDF2, no plaintext passwords) ----------

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

async function hashPassword(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const salt = new Uint8Array(saltHex.match(/.{2}/g)!.map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
    key,
    256,
  );
  return toHex(new Uint8Array(bits));
}

// Login sessions last a year and slide forward on use (see
// requireAccount), so an active player who opens the game is
// auto-logged-in and never asked to re-login (user-fixed
// 2026-12-18). Only a manual logout or a year of absence ends one.
const SESSION_MS = 365 * 24 * 60 * 60 * 1000;

async function createSession(ctx: Ctx, accountId: number): Promise<string> {
  const db = ctx.db<typeof schema>();
  const token = randomHex(32);
  const now = new Date();
  await db.insert(schema.sessions).values({
    token,
    accountId,
    createdAt: now,
    expiresAt: new Date(now.getTime() + SESSION_MS),
  });
  return token;
}

async function requireAccount(ctx: Ctx, token: string) {
  const db = ctx.db<typeof schema>();
  const [session] = await db.select().from(schema.sessions).where(eq(schema.sessions.token, token));
  if (!session || session.expiresAt.getTime() < Date.now()) {
    throw new Error("登录已过期，请重新登录");
  }
  // Sliding renewal: once half the session's life is used, push the
  // expiry a full year out again — opening the game keeps the
  // login alive indefinitely.
  if (session.expiresAt.getTime() - Date.now() < SESSION_MS / 2) {
    await db
      .update(schema.sessions)
      .set({ expiresAt: new Date(Date.now() + SESSION_MS) })
      .where(eq(schema.sessions.token, token));
  }
  const [account] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, session.accountId));
  if (!account) throw new Error("账号不存在，请重新登录");
  return account;
}

// Formation slots: exactly three entries, deduped, only uids that
// exist in the inventory; a legacy equippedPetUid becomes slot 1.
function normalizeFormation(data: SaveData): Array<string | null> {
  const owned = new Set((data.pets ?? []).map((pet) => pet.uid));
  const raw =
    data.formationPetUids && data.formationPetUids.length > 0
      ? data.formationPetUids
      : [data.equippedPetUid ?? null, null, null];
  const seen = new Set<string>();
  return [0, 1, 2].map((slot) => {
    const uid = raw[slot] ?? null;
    if (!uid || !owned.has(uid) || seen.has(uid)) return null;
    seen.add(uid);
    return uid;
  });
}

// 管理员测验号 (user-fixed 2026-12-18): the account named 玩家001
// is an admin test account — every currency is topped up to its
// cap on load and on every save (spending never sticks), and the
// account is excluded from both leaderboards. Testing only. On top
// of that, two one-time grants (same day): every pet species x3 at
// 魔神 (max realm) and every core-gem kind at 彩虹 (max quality),
// socketed in all 15 sockets. Grants replace the pet/gem
// inventories once (the test account was sitting on 300 麒麟） and
// then never re-fire — the flags in the save record that they
// landed, so later buying/swallowing/unsocketing tests stick.
export const ADMIN_USERNAME = "玩家001";

function isAdmin(username: string): boolean {
  return username === ADMIN_USERNAME;
}

function topUpAdminCurrencies(data: SaveData): SaveData {
  return {
    ...data,
    coins: 99999999,
    fragments: 999999,
    crystalBalls: 999999,
    petCoins: 99999999,
    // 普通卡阶位拉满 (user-fixed 2026-12-18): all 24 normal-card
    // rank tracks (6 cards x 4 star levels) at 100阶， refilled on
    // every load/save like the currencies above.
    normalRanks: Array.from({ length: 24 }, () => 100),
  };
}

// Pet grant: species 1-7 （小蝙蝠/史莱姆/独角兽/精灵龙/古龙/凤凰/
// 麒麟）, three copies each, all realm 5 （魔神）. The formation
// keeps whatever species sat in each slot (mapped onto distinct
// granted copies); an empty formation defaults to the three 永恒
// pets so the battle effect is visible immediately.
function grantAdminPets(data: SaveData): SaveData {
  const pets = Array.from({ length: 7 }, (_, i) => i + 1).flatMap((speciesId) =>
    [1, 2, 3].map((n) => ({
      uid: `admin-pet-${speciesId}-${n}`,
      speciesId,
      realm: 5,
      points: 0,
    })),
  );
  const oldByUid = new Map((data.pets ?? []).map((pet) => [pet.uid, pet]));
  const used = new Set<string>();
  let formation = normalizeFormation(data).map((uid) => {
    const speciesId = uid ? oldByUid.get(uid)?.speciesId : undefined;
    if (!speciesId) return null;
    const copy = pets.find((pet) => pet.speciesId === speciesId && !used.has(pet.uid));
    if (!copy) return null;
    used.add(copy.uid);
    return copy.uid;
  });
  if (formation.every((uid) => uid === null)) {
    formation = ["admin-pet-5-1", "admin-pet-6-1", "admin-pet-7-1"];
  }
  return {
    ...data,
    pets,
    formationPetUids: formation,
    equippedPetUid: formation[0] ?? null,
    adminPetGrantV1: true,
  };
}

// Gem grant: kindId 1-15, one 彩虹 (quality 7) gem each, socketed
// in order — sockets 0-4 攻击 (kinds 1-5), 5-9 控制 (6-10),
// 10-14 生存 (11-15) — for the full 500,000 gem-slot power.
function grantAdminGems(data: SaveData): SaveData {
  const gems = Array.from({ length: 15 }, (_, i) => ({
    uid: `admin-gem-${i + 1}`,
    kindId: i + 1,
    quality: 7,
    points: 0,
  }));
  return {
    ...data,
    gems,
    gemSockets: gems.map((gem) => gem.uid),
    adminGemGrantV1: true,
  };
}

// Clothing grant: one Lv5 piece per slot, worn — the full
// 1,500,000 clothing slot for testing. Extra pieces for auction
// tests can be bought with the topped-up coins.
function grantAdminClothes(data: SaveData): SaveData {
  const clothes = [1, 2, 3, 4, 5, 6].map((slot) => ({
    uid: `admin-cloth-${slot}`,
    slot,
    level: 5,
    special: false,
  }));
  return {
    ...data,
    clothes,
    equippedClothes: clothes.map((piece) => piece.uid),
    adminClothingGrantV1: true,
  };
}

// Applies whichever admin grants have not landed yet.
function applyAdminGrants(data: SaveData): SaveData {
  let next = data;
  if (!next.adminPetGrantV1) next = grantAdminPets(next);
  if (!next.adminGemGrantV1) next = grantAdminGems(next);
  if (!next.adminClothingGrantV1) next = grantAdminClothes(next);
  return next;
}

// Field-by-field salvage of a stored save that failed full schema
// validation: every field that still parses is kept exactly, only
// broken/missing fields take their defaults.
function salvageSave(json: string): SaveData {
  const fallback = defaultSave();
  let obj: Record<string, unknown> = {};
  try {
    const parsedJson: unknown = JSON.parse(json);
    if (parsedJson && typeof parsedJson === "object" && !Array.isArray(parsedJson)) {
      obj = parsedJson as Record<string, unknown>;
    }
  } catch {
    return fallback;
  }
  const out: Record<string, unknown> = { ...fallback };
  for (const [key, fieldSchema] of Object.entries(saveDataSchema.shape)) {
    if (!(key in obj)) continue;
    const result = (fieldSchema as z.ZodTypeAny).safeParse(obj[key]);
    if (result.success) out[key] = result.data;
  }
  return out as SaveData;
}

async function loadSave(
  ctx: Ctx,
  account: { id: number; username: string },
): Promise<z.infer<typeof saveResponse>> {
  const accountId = account.id;
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(schema.saves).where(eq(schema.saves.accountId, accountId));
  if (!row) {
    const fresh = isAdmin(account.username)
      ? topUpAdminCurrencies(applyAdminGrants(defaultSave()))
      : defaultSave();
    const now = new Date();
    await db.insert(schema.saves).values({
      accountId,
      data: JSON.stringify(fresh),
      totalStars: 0,
      score: 0,
      highestLevel: 0,
      updatedAt: now,
    });
    return {
      ...fresh,
      progress: normalizeProgress(fresh.progress),
      sweepCounts: normalizeSweepCounts(fresh),
      specialGearOn: fresh.specialGearOwned && fresh.specialGearOn,
      deck: normalizeDeck(fresh.deck),
      version: 0,
      updatedAt: now.toISOString(),
    };
  }
  const parsed = saveDataSchema.safeParse(JSON.parse(row.data));
  // A stored save that fails full validation (one field out of
  // bounds after a cap change, say) is salvaged field by field —
  // only the broken field falls back to its default. Returning a
  // fresh default save here would let the client's next persist
  // overwrite the real progress with a new-account save.
  const raw = parsed.success ? parsed.data : salvageSave(row.data);
  let data = raw;
  let version = row.version;
  if (isAdmin(account.username)) {
    // Land any pending one-time grants and persist them right away,
    // so the grant flags stick even if the player never saves. A
    // save that needed salvaging is left untouched on disk — never
    // wiped by a grant.
    if (
      parsed.success &&
      (!raw.adminPetGrantV1 || !raw.adminGemGrantV1 || !raw.adminClothingGrantV1)
    ) {
      data = topUpAdminCurrencies(applyAdminGrants(raw));
      version = row.version + 1;
      await db
        .update(schema.saves)
        .set({ data: JSON.stringify(data), version, updatedAt: new Date() })
        .where(eq(schema.saves.accountId, accountId));
    } else {
      data = topUpAdminCurrencies(raw);
    }
  }
  return {
    ...data,
    clothes: normalizeClothes(data),
    equippedClothes: normalizeEquippedClothes(data),
    gems: normalizeGems(data),
    gemSockets: normalizeGemSockets(data),
    formationPetUids: normalizeFormation(data),
    normalRanks: normalizeNormalRanks(data.normalRanks),
    progress: normalizeProgress(data.progress),
    sweepCounts: normalizeSweepCounts(data),
    specialGearOn: data.specialGearOwned && data.specialGearOn,
    deck: normalizeDeck(data.deck),
    version,
    updatedAt: row.updatedAt.toISOString(),
  };
}

// ---------- 拍卖行 (auction house, 2026-12-18) ----------
// Player-to-player clothing auctions. The piece is escrowed out
// of the seller's wardrobe while listed and the current bid is
// escrowed out of the bidder's coins; outbidding refunds the
// previous bidder on the spot. Listings run 24 hours and settle
// lazily (on the next auctionList / bid touching them): winner
// gets the piece, seller gets the bid; no bids returns the piece.
// A buyout price settles instantly. All coin/item movement edits
// the stored save JSON server-side and the acting client replaces
// its local save with the returned one, so the client-authoritative
// saveProgress never resurrects a listed piece. Bounds mirror
// AUCTION_* in client gameData.
const AUCTION_DURATION_MS = 24 * 60 * 60 * 1000;
const COIN_CAP = 99999999;

type AuctionListingRow = typeof schema.auctionListings.$inferSelect;

async function readSaveData(ctx: Ctx, accountId: number): Promise<SaveData | null> {
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(schema.saves).where(eq(schema.saves.accountId, accountId));
  if (!row) return null;
  const parsed = saveDataSchema.safeParse(JSON.parse(row.data));
  return parsed.success ? parsed.data : salvageSave(row.data);
}

// Normalizes a save JSON the way saveProgress does (admin currency
// top-up, power peak, leaderboard stats are derived at write time).
function cleanSaveData(account: { id: number; username: string }, data: SaveData): SaveData {
  let clean: SaveData = {
    ...data,
    clothes: normalizeClothes(data),
    equippedClothes: normalizeEquippedClothes(data),
    gems: normalizeGems(data),
    gemSockets: normalizeGemSockets(data),
    formationPetUids: normalizeFormation(data),
    equippedPetUid: normalizeFormation(data)[0] ?? null,
    normalRanks: normalizeNormalRanks(data.normalRanks),
    progress: normalizeProgress(data.progress),
    sweepCounts: normalizeSweepCounts(data),
    specialGearOn: data.specialGearOwned && data.specialGearOn,
    deck: normalizeDeck(data.deck),
    coins: Math.max(0, Math.min(COIN_CAP, Math.floor(data.coins) || 0)),
  };
  if (isAdmin(account.username)) clean = topUpAdminCurrencies(clean);
  return {
    ...clean,
    powerPeak: Math.min(99999999, Math.max(clean.powerPeak, powerOf(clean))),
  };
}

// Server-side save mutation with optimistic concurrency （拍卖并发
// 修复 2026-12-18): read row + version, apply the transform to the
// FRESHEST data, write back only if the version is unchanged
// (conditional UPDATE ... WHERE version = old). A concurrent write
// (another auction settlement, a client saveProgress) makes the
// update match 0 rows and the whole read-transform-write retries
// on the new data, so concurrent coin/item movements can never
// silently overwrite each other. The transform must be pure and
// safe to re-run on fresher data; returning null aborts (false).
async function mutateSaveData(
  ctx: Ctx,
  account: { id: number; username: string },
  transform: (data: SaveData) => SaveData | null,
): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  for (let attempt = 0; attempt < 10; attempt++) {
    const [row] = await db
      .select()
      .from(schema.saves)
      .where(eq(schema.saves.accountId, account.id));
    if (!row) return false;
    const parsed = saveDataSchema.safeParse(JSON.parse(row.data));
    const data = parsed.success ? parsed.data : salvageSave(row.data);
    const next = transform(data);
    if (!next) return false;
    const clean = cleanSaveData(account, next);
    const { totalWaves, score, highestLevel } = statsOf(clean);
    const updated = await db
      .update(schema.saves)
      .set({
        data: JSON.stringify(clean),
        totalStars: totalWaves,
        score,
        highestLevel,
        version: row.version + 1,
        updatedAt: new Date(),
      })
      .where(
        and(eq(schema.saves.accountId, account.id), eq(schema.saves.version, row.version)),
      )
      .returning({ accountId: schema.saves.accountId });
    if (updated.length > 0) return true;
    // Version moved under us: retry on the freshest save.
  }
  return false;
}

async function accountById(ctx: Ctx, accountId: number) {
  const db = ctx.db<typeof schema>();
  const [account] = await db
    .select()
    .from(schema.accounts)
    .where(eq(schema.accounts.id, accountId));
  return account ?? null;
}

// Moves coins into (positive) or out of (negative) an account's
// save, atomically against the freshest balance. Returns false
// when the account/save is missing or the balance cannot cover a
// deduction.
async function adjustCoins(ctx: Ctx, accountId: number, delta: number): Promise<boolean> {
  const account = await accountById(ctx, accountId);
  if (!account) return false;
  return mutateSaveData(ctx, account, (data) => {
    if (delta < 0 && !isAdmin(account.username) && data.coins < -delta) return null;
    return { ...data, coins: data.coins + delta };
  });
}

// Puts a piece back into an account's wardrobe (auction win /
// cancel / expiry return). A wardrobe already at the schema cap
// converts the piece to its decompose value in coins instead of
// losing it. Idempotent: a piece already present is a no-op, so a
// retried settlement can never duplicate it.
async function givePiece(
  ctx: Ctx,
  accountId: number,
  piece: { uid: string; slot: number; level: number; special: boolean },
): Promise<void> {
  const account = await accountById(ctx, accountId);
  if (!account) return;
  await mutateSaveData(ctx, account, (data) => {
    const clothes = normalizeClothes(data);
    if (clothes.some((c) => c.uid === piece.uid)) return data;
    if (clothes.length >= CLOTHING_INVENTORY_MAX) {
      const prices = [200, 600, 1500, 3200, 6500];
      const refund = Math.round((prices[Math.max(1, Math.min(5, piece.level)) - 1] ?? 200) * 0.3);
      return { ...data, coins: data.coins + refund };
    }
    return { ...data, clothes: [...clothes, piece] };
  });
}

// Atomically claims a listing for settlement: the DELETE ...
// RETURNING is the gate — exactly one concurrent settler (expiry
// sweep, cancel, buyout) gets the row back, everyone else gets
// null and must not move coins or the piece again （拍卖并发双结
// 修复 2026-12-18). With requireNoBids the claim only succeeds
// while nobody has bid (cancel path).
async function claimListing(
  ctx: Ctx,
  listingId: number,
  requireNoBids = false,
): Promise<AuctionListingRow | null> {
  const db = ctx.db<typeof schema>();
  const condition = requireNoBids
    ? and(eq(schema.auctionListings.id, listingId), eq(schema.auctionListings.currentBid, 0))
    : eq(schema.auctionListings.id, listingId);
  const [claimed] = await db
    .delete(schema.auctionListings)
    .where(condition)
    .returning();
  return claimed ?? null;
}

// Settles one listing at its current bid (or returns the piece to
// the seller when nobody bid). Returns false when another settler
// already claimed it — the piece/coins move exactly once.
async function settleListing(
  ctx: Ctx,
  listing: AuctionListingRow,
  requireNoBids = false,
): Promise<boolean> {
  const claimed = await claimListing(ctx, listing.id, requireNoBids);
  if (!claimed) return false;
  const piece = {
    uid: claimed.itemUid,
    slot: claimed.slot,
    level: claimed.level,
    special: claimed.special === 1,
  };
  if (claimed.bidderId && claimed.currentBid > 0) {
    await givePiece(ctx, claimed.bidderId, piece);
    await adjustCoins(ctx, claimed.sellerId, claimed.currentBid);
  } else {
    await givePiece(ctx, claimed.sellerId, piece);
  }
  return true;
}

// Lazy expiry: every auction read/write first settles listings
// whose 24 hours are up.
async function settleExpiredListings(ctx: Ctx): Promise<void> {
  const db = ctx.db<typeof schema>();
  const expired = await db
    .select()
    .from(schema.auctionListings)
    .where(lt(schema.auctionListings.endsAt, new Date()));
  for (const listing of expired) await settleListing(ctx, listing);
}

// Instant buyout settlement: the buyer's coins are escrowed FIRST
// (atomic deduction), then the listing is claimed with DELETE ...
// RETURNING — if a concurrent settler beat us, the escrow refunds
// and nothing else moves. On a successful claim the escrowed
// current bid (from the claimed row, the freshest state) refunds
// to its bidder, the piece goes to the buyer and the price to the
// seller, each exactly once.
async function buyoutListing(
  ctx: Ctx,
  buyer: { id: number; username: string },
  listing: AuctionListingRow,
): Promise<z.infer<typeof saveResponse>> {
  const price = listing.buyoutPrice;
  if (price == null) throw new Error("这件衣服没有一口价，只能竞拍");
  const data = await readSaveData(ctx, buyer.id);
  if (!data) throw new Error("存档读取失败，请重新登录");
  const alreadyEscrowed = listing.bidderId === buyer.id ? listing.currentBid : 0;
  if (!isAdmin(buyer.username) && data.coins + alreadyEscrowed < price) {
    throw new Error(`金币不足：一口价 ${price}，你有 ${data.coins}`);
  }
  const paid = await adjustCoins(ctx, buyer.id, -price);
  if (!paid) throw new Error("金币不足，购买失败");
  const claimed = await claimListing(ctx, listing.id);
  if (!claimed) {
    await adjustCoins(ctx, buyer.id, price);
    throw new Error("这件衣服已经拍完了或下架了");
  }
  if (claimed.bidderId && claimed.currentBid > 0) {
    await adjustCoins(ctx, claimed.bidderId, claimed.currentBid);
  }
  await givePiece(ctx, buyer.id, {
    uid: claimed.itemUid,
    slot: claimed.slot,
    level: claimed.level,
    special: claimed.special === 1,
  });
  await adjustCoins(ctx, claimed.sellerId, price);
  ctx.invalidateQueries();
  return loadSave(ctx, buyer);
}

const auctionListingOut = z.object({
  id: z.number(),
  sellerName: z.string(),
  slot: z.number(),
  level: z.number(),
  special: z.boolean(),
  startPrice: z.number(),
  buyoutPrice: z.number().nullable(),
  currentBid: z.number(),
  bidderName: z.string().nullable(),
  endsAt: z.string(),
  isMine: z.boolean(),
  iAmBidder: z.boolean(),
});

function listingOut(listing: AuctionListingRow, myId: number) {
  return {
    id: listing.id,
    sellerName: listing.sellerName,
    slot: listing.slot,
    level: listing.level,
    special: listing.special === 1,
    startPrice: listing.startPrice,
    buyoutPrice: listing.buyoutPrice,
    currentBid: listing.currentBid,
    bidderName: listing.bidderName,
    endsAt: listing.endsAt.toISOString(),
    isMine: listing.sellerId === myId,
    iAmBidder: listing.bidderId === myId,
  };
}


// ---------- 世界挑战 · 世界Boss (2026-12-24 redesign;
// 2026-12-25 星渊魔君 rework) ----------
// User-fixed form: ONE very strong boss for the whole server, ONE
// shared HP bar (world_boss_cycles.hp_remaining). The boss is its
// own stationary ranged monster （星渊魔君） fighting the player's
// real tower HP (client); each player runs 90 seconds (or until
// the tower falls), the run's boss damage is reported here,
// deducted from the shared bar and accumulated per account for
// the cycle damage leaderboard.
// The cycle settles when the boss dies or the 7-day window ends
// (lazy, on the next world-boss read/report): ranks 1-3 receive
// 特殊衣服 (the independent special pieces, never sold in the
// shop), lower ranks receive descending rewards （拟定表 below,
// shown in-game), then a fresh boss spawns with HP scaled from
// the last cycle's total output / kill speed. Daily runs stay 3,
// enforced here per Asia/Shanghai date. Admin 玩家001 may fight
// for testing but its damage is NOT counted: no shared-bar
// deduction, no leaderboard row, no rank reward （明示 in-game).
// Per-run damage is clamped server-side as an anti-cheat bound.
const WORLD_BOSS_CYCLE_MS = 7 * 24 * 60 * 60 * 1000;
// 2026-12-25 magnitude recalibration: whole game x10000 and the
// world boss ward 90% -> 50%, so a full-build run lands in the
// 2000亿 magnitude (user anchor: ~200万/run before; autoplay sim
// full-build median 2019亿 control deck / 2818亿 damage deck,
// mid ~289亿, new ~10亿). Shared HP 6兆 = a few players' week of
// runs (3/day) — one full player alone does not finish it,
// ordinary players still move the bar visibly. SQLite
// INTEGER is 64-bit and JS numbers stay exact far past these
// values, so no column change is needed.
const WORLD_BOSS_INITIAL_HP = 6_000_000_000_000; // 首轮血量 6兆
const WORLD_BOSS_RUN_DAMAGE_CAP = 1_000_000_000_000; // 单场上报钳制 1兆（防刷）
const WORLD_BOSS_NEXT_HP_MIN = 100_000_000_000; // 下一轮血量下限 1000亿
const WORLD_BOSS_NEXT_HP_MAX = 100_000_000_000_000; // 下一轮血量上限 100兆
const WORLD_BOSS_RUNS_PER_DAY = 3;

// 拟定奖励表 (shown verbatim in the 世界挑战 panel): special
// clothing only for the top 3, then descending currency tiers.
function worldBossRewardForRank(rank: number): {
  specialLevel: number; // 0 = no special piece
  coins: number;
  crystalBalls: number;
  fragments: number;
  text: string;
} {
  if (rank === 1) return { specialLevel: 5, coins: 20000, crystalBalls: 50, fragments: 500, text: "✨特殊衣服 5 级 1 件 + 🪙20000 + 🔮50 + 🧩500" };
  if (rank === 2) return { specialLevel: 4, coins: 15000, crystalBalls: 30, fragments: 400, text: "✨特殊衣服 4 级 1 件 + 🪙15000 + 🔮30 + 🧩400" };
  if (rank === 3) return { specialLevel: 4, coins: 12000, crystalBalls: 25, fragments: 300, text: "✨特殊衣服 4 级 1 件 + 🪙12000 + 🔮25 + 🧩300" };
  if (rank <= 10) return { specialLevel: 0, coins: 8000, crystalBalls: 20, fragments: 300, text: "🪙8000 + 🔮20 + 🧩300" };
  if (rank <= 50) return { specialLevel: 0, coins: 4000, crystalBalls: 10, fragments: 150, text: "🪙4000 + 🔮10 + 🧩150" };
  if (rank <= 100) return { specialLevel: 0, coins: 2000, crystalBalls: 5, fragments: 80, text: "🪙2000 + 🔮5 + 🧩80" };
  return { specialLevel: 0, coins: 1000, crystalBalls: 2, fragments: 30, text: "参与奖 🪙1000 + 🔮2 + 🧩30" };
}

function shanghaiDateKey(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

type WorldBossCycleRow = typeof schema.worldBossCycles.$inferSelect;

async function spawnWorldBossCycle(ctx: Ctx, maxHp: number): Promise<WorldBossCycleRow> {
  const db = ctx.db<typeof schema>();
  const now = new Date();
  const [row] = await db
    .insert(schema.worldBossCycles)
    .values({
      maxHp,
      hpRemaining: maxHp,
      startedAt: now,
      endsAt: new Date(now.getTime() + WORLD_BOSS_CYCLE_MS),
      settled: 0,
    })
    .returning();
  return row!;
}

// Settles a finished cycle exactly once (the settled 0->1 flip is
// the claim), pays rank rewards into saves, records reward rows
// for the in-game notice, and spawns the next boss. Next HP （拟定
// 缩放）: killed early -> project the kill pace over a full week
// (+10%); survived the week -> 1.2x the damage actually dealt, so
// the bar stays reachable; kill-pace projection capped at 3x
// the damage dealt, HP clamped to [1000亿, 100兆] at the
// 2026-12-25 magnitude. No participants keeps the same HP.
async function settleWorldBossCycle(ctx: Ctx, cycle: WorldBossCycleRow): Promise<void> {
  const db = ctx.db<typeof schema>();
  const claimed = await db
    .update(schema.worldBossCycles)
    .set({ settled: 1 })
    .where(and(eq(schema.worldBossCycles.id, cycle.id), eq(schema.worldBossCycles.settled, 0)))
    .returning({ id: schema.worldBossCycles.id });
  if (claimed.length === 0) return; // another settler won
  const rows = await db
    .select()
    .from(schema.worldBossDamage)
    .where(eq(schema.worldBossDamage.cycleId, cycle.id))
    .orderBy(desc(schema.worldBossDamage.damage));
  const ranked = rows.filter((r) => r.damage > 0 && !isAdmin(r.username));
  const totalDamage = ranked.reduce((sum, r) => sum + r.damage, 0);
  for (let i = 0; i < ranked.length; i++) {
    const entry = ranked[i]!;
    const rank = i + 1;
    const reward = worldBossRewardForRank(rank);
    const account = await accountById(ctx, entry.accountId);
    if (account) {
      await mutateSaveData(ctx, account, (data) => ({
        ...data,
        coins: data.coins + reward.coins,
        crystalBalls: data.crystalBalls + reward.crystalBalls,
        fragments: data.fragments + reward.fragments,
      }));
      if (reward.specialLevel > 0) {
        // Deterministic slot/uid per cycle+account: a retried
        // settlement can never duplicate the piece (givePiece is
        // uid-idempotent and converts to coins when the wardrobe
        // is full).
        await givePiece(ctx, entry.accountId, {
          uid: `wb-${cycle.id}-${entry.accountId}`,
          slot: ((cycle.id * 7 + rank * 3) % 6) + 1,
          level: reward.specialLevel,
          special: true,
        });
      }
    }
    await db
      .insert(schema.worldBossRewards)
      .values({
        cycleId: cycle.id,
        accountId: entry.accountId,
        rank,
        damage: entry.damage,
        rewardText: reward.text,
        seen: 0,
      })
      .onConflictDoNothing();
  }
  const elapsedMs = Math.max(60_000, Date.now() - cycle.startedAt.getTime());
  let nextHp = cycle.maxHp;
  if (totalDamage > 0) {
    nextHp =
      cycle.hpRemaining <= 0
        ? Math.round(totalDamage * Math.min(3, WORLD_BOSS_CYCLE_MS / elapsedMs) * 1.1)
        : Math.round(totalDamage * 1.2);
    nextHp = Math.max(WORLD_BOSS_NEXT_HP_MIN, Math.min(WORLD_BOSS_NEXT_HP_MAX, nextHp));
  }
  await spawnWorldBossCycle(ctx, nextHp);
  ctx.invalidateQueries();
}

// Returns the live cycle, settling + respawning first when the
// boss is dead or the week is over, and spawning the very first
// boss on a fresh server.
async function ensureWorldBoss(ctx: Ctx): Promise<WorldBossCycleRow> {
  const db = ctx.db<typeof schema>();
  for (let attempt = 0; attempt < 4; attempt++) {
    const [live] = await db
      .select()
      .from(schema.worldBossCycles)
      .where(eq(schema.worldBossCycles.settled, 0))
      .orderBy(desc(schema.worldBossCycles.id));
    if (!live) return spawnWorldBossCycle(ctx, WORLD_BOSS_INITIAL_HP);
    if (live.hpRemaining > 0 && live.endsAt.getTime() > Date.now()) return live;
    await settleWorldBossCycle(ctx, live);
  }
  const [live] = await db
    .select()
    .from(schema.worldBossCycles)
    .where(eq(schema.worldBossCycles.settled, 0))
    .orderBy(desc(schema.worldBossCycles.id));
  return live ?? spawnWorldBossCycle(ctx, WORLD_BOSS_INITIAL_HP);
}

const worldBossStateOut = z.object({
  cycleId: z.number(),
  maxHp: z.number(),
  hpRemaining: z.number(),
  endsAt: z.string(),
  participants: z.number(),
  myDamage: z.number(),
  myRank: z.number().nullable(),
  runsLeftToday: z.number(),
  isAdmin: z.boolean(),
  entries: z.array(
    z.object({
      rank: z.number(),
      username: z.string(),
      damage: z.number(),
      isMe: z.boolean(),
    }),
  ),
  unseenRewards: z.array(
    z.object({
      cycleId: z.number(),
      rank: z.number(),
      damage: z.number(),
      rewardText: z.string(),
    }),
  ),
});

async function worldBossStateFor(
  ctx: Ctx,
  account: { id: number; username: string },
): Promise<z.infer<typeof worldBossStateOut>> {
  const db = ctx.db<typeof schema>();
  const cycle = await ensureWorldBoss(ctx);
  const rows = await db
    .select()
    .from(schema.worldBossDamage)
    .where(eq(schema.worldBossDamage.cycleId, cycle.id))
    .orderBy(desc(schema.worldBossDamage.damage));
  const ranked = rows.filter((r) => r.damage > 0 && !isAdmin(r.username));
  const mine = rows.find((r) => r.accountId === account.id);
  const myIndex = ranked.findIndex((r) => r.accountId === account.id);
  const today = shanghaiDateKey();
  const runsUsed = mine && mine.runDate === today ? mine.runsToday : 0;
  const unseen = await db
    .select()
    .from(schema.worldBossRewards)
    .where(
      and(
        eq(schema.worldBossRewards.accountId, account.id),
        eq(schema.worldBossRewards.seen, 0),
      ),
    )
    .orderBy(desc(schema.worldBossRewards.id));
  return {
    cycleId: cycle.id,
    maxHp: cycle.maxHp,
    hpRemaining: cycle.hpRemaining,
    endsAt: cycle.endsAt.toISOString(),
    participants: ranked.length,
    myDamage: mine?.damage ?? 0,
    myRank: myIndex >= 0 ? myIndex + 1 : null,
    runsLeftToday: Math.max(0, WORLD_BOSS_RUNS_PER_DAY - runsUsed),
    isAdmin: isAdmin(account.username),
    entries: ranked.slice(0, 50).map((r, i) => ({
      rank: i + 1,
      username: r.username,
      damage: r.damage,
      isMe: r.accountId === account.id,
    })),
    unseenRewards: unseen.map((r) => ({
      cycleId: r.cycleId,
      rank: r.rank,
      damage: r.damage,
      rewardText: r.rewardText,
    })),
  };
}

// ---------- actions ----------

export const Actions = {
  register: defineAction({
    description: "Creates a new game account with a unique username and returns a session token plus a fresh cloud save.",
    request: z.object({
      username: z
        .string()
        .trim()
        .min(2, "用户名至少 2 个字符")
        .max(16, "用户名最多 16 个字符")
        .regex(/^[\p{L}\p{N}_]+$/u, "用户名只能包含文字、数字和下划线"),
      password: z.string().min(6, "密码至少 6 位").max(32, "密码最多 32 位"),
    }),
    response: authResponse,
    async handler(ctx, args): Promise<z.infer<typeof authResponse>> {
      const db = ctx.db<typeof schema>();
      const [existing] = await db
        .select()
        .from(schema.accounts)
        .where(eq(schema.accounts.username, args.username));
      if (existing) throw new Error("这个用户名已经被注册了，换一个试试");
      const salt = randomHex(16);
      const passwordHash = await hashPassword(args.password, salt);
      const [account] = await db
        .insert(schema.accounts)
        .values({ username: args.username, passwordHash, salt })
        .returning();
      if (!account) throw new Error("注册失败，请重试");
      const token = await createSession(ctx, account.id);
      const save = await loadSave(ctx, account);
      ctx.invalidateQueries();
      return { token, username: account.username, save };
    },
  }),

  login: defineAction({
    description: "Logs in with username and password, returning a session token and the account's cloud save.",
    request: z.object({
      username: z.string().trim().min(1).max(16),
      password: z.string().min(1).max(32),
    }),
    response: authResponse,
    async handler(ctx, args): Promise<z.infer<typeof authResponse>> {
      const db = ctx.db<typeof schema>();
      const [account] = await db
        .select()
        .from(schema.accounts)
        .where(eq(schema.accounts.username, args.username));
      if (!account) throw new Error("用户名或密码不正确");
      const hash = await hashPassword(args.password, account.salt);
      if (hash !== account.passwordHash) throw new Error("用户名或密码不正确");
      const token = await createSession(ctx, account.id);
      const save = await loadSave(ctx, account);
      return { token, username: account.username, save };
    },
  }),

  logout: defineAction({
    description: "Invalidates the given session token.",
    request: z.object({ token: z.string().min(1).max(128) }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.sessions).where(eq(schema.sessions.token, args.token));
      return { ok: true };
    },
  }),

  getSave: defineAction({
    description: "Returns the logged-in account's current cloud save.",
    request: z.object({ token: z.string().min(1).max(128) }),
    response: z.object({ username: z.string(), save: saveResponse }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const save = await loadSave(ctx, account);
      return { username: account.username, save };
    },
  }),

  saveProgress: defineAction({
    description: "Overwrites the logged-in account's cloud save with the latest game progress and refreshes its leaderboard stats; baseVersion must match the stored save version or the write is rejected as a conflict instead of overwriting newer progress.",
    request: z.object({
      token: z.string().min(1).max(128),
      save: saveDataSchema,
      // 存档版本号 the payload was based on — REQUIRED (2026-12-21):
      // a write without it must never overwrite the stored save.
      // The custom message carries 存档冲突 so the client treats a
      // missing/invalid version exactly like a version mismatch:
      // drop the stale payload and sync the freshest server save.
      // A fresh account's first save sends 0 (loadSave creates the
      // row at version 0); legacy rows already at version 0 match
      // a baseVersion of 0 and migrate up on their next save.
      baseVersion: z
        .number({ error: "存档冲突：缺少存档版本号，已为你同步最新存档" })
        .int("存档冲突：存档版本号无效，已为你同步最新存档")
        .min(0, "存档冲突：存档版本号无效，已为你同步最新存档"),
    }),
    response: z.object({ ok: z.literal(true), updatedAt: z.string(), version: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; updatedAt: string; version: number }> {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const baseSave: SaveData = {
        ...args.save,
        clothes: normalizeClothes(args.save),
        equippedClothes: normalizeEquippedClothes(args.save),
        gems: normalizeGems(args.save),
        gemSockets: normalizeGemSockets(args.save),
        formationPetUids: normalizeFormation(args.save),
        equippedPetUid: normalizeFormation(args.save)[0] ?? null,
        normalRanks: normalizeNormalRanks(args.save.normalRanks),
        progress: normalizeProgress(args.save.progress),
        deck: normalizeDeck(args.save.deck),
      };
      const [existingRow] = await db
        .select()
        .from(schema.saves)
        .where(eq(schema.saves.accountId, account.id));
      // 存档防覆盖： a payload based on an older version than the
      // stored save is stale (a slow/retried request, another
      // device, an auction settlement) — reject it instead of
      // letting it冲掉 newer progress. The client refetches and
      // adopts the freshest save on this error.
      if (!Number.isInteger(args.baseVersion) || args.baseVersion < 0) {
        throw new Error("存档冲突：缺少存档版本号，已为你同步最新存档");
      }
      if (existingRow && existingRow.version !== args.baseVersion) {
        throw new Error("存档冲突：存档已在别处更新，已为你同步最新存档");
      }
      // No stored row yet: only a first save based on version 0
      // may create it; anything else is based on a save that no
      // longer exists here and must resync instead of recreating.
      if (!existingRow && args.baseVersion !== 0) {
        throw new Error("存档冲突：存档已在别处更新，已为你同步最新存档");
      }
      // 管理员测验号： currencies refill to cap on every save. The
      // one-time pet/gem grant flags are read from the STORED save,
      // not the client's payload, so an old client that doesn't send
      // them can't re-trigger a grant and wipe later testing; a
      // grant that hasn't landed yet lands on this save instead.
      let cleanSave: SaveData;
      if (isAdmin(account.username)) {
        const existing = existingRow;
        let storedFlags = {
          adminPetGrantV1: false,
          adminGemGrantV1: false,
          adminClothingGrantV1: false,
        };
        if (existing) {
          // Salvage read: a stored save with one out-of-bounds
          // field must not read as "grants never landed" and
          // re-fire them over later testing.
          const stored = salvageSave(existing.data);
          storedFlags = {
            adminPetGrantV1: stored.adminPetGrantV1,
            adminGemGrantV1: stored.adminGemGrantV1,
            adminClothingGrantV1: stored.adminClothingGrantV1,
          };
        }
        cleanSave = topUpAdminCurrencies(applyAdminGrants({ ...baseSave, ...storedFlags }));
      } else {
        cleanSave = {
          ...baseSave,
          adminPetGrantV1: false,
          adminGemGrantV1: false,
          adminClothingGrantV1: false,
        };
      }
      const { totalWaves, score, highestLevel } = statsOf(cleanSave);
      const now = new Date();
      let version: number;
      if (!existingRow) {
        version = 1;
        await db.insert(schema.saves).values({
          accountId: account.id,
          data: JSON.stringify(cleanSave),
          version,
          // The total_stars column now stores total WAVES held (the
          // game dropped star ratings); the column name is historical.
          totalStars: totalWaves,
          score,
          highestLevel,
          updatedAt: now,
        });
      } else {
        // Conditional write: only lands if the version is still the
        // one we read — a write that raced us in between turns this
        // into a conflict instead of an overwrite.
        version = existingRow.version + 1;
        const updated = await db
          .update(schema.saves)
          .set({
            data: JSON.stringify(cleanSave),
            version,
            totalStars: totalWaves,
            score,
            highestLevel,
            updatedAt: now,
          })
          .where(
            and(
              eq(schema.saves.accountId, account.id),
              eq(schema.saves.version, existingRow.version),
            ),
          )
          .returning({ accountId: schema.saves.accountId });
        if (updated.length === 0) {
          throw new Error("存档冲突：存档已在别处更新，已为你同步最新存档");
        }
      }
      ctx.invalidateQueries();
      return { ok: true, updatedAt: now.toISOString(), version };
    },
  }),

  worldChatList: defineAction({
    description: "Returns the latest 50 世界频道 (world channel) chat messages, oldest first.",
    request: z.object({ token: z.string().min(1).max(128) }),
    response: z.object({
      messages: z.array(
        z.object({
          id: z.number(),
          username: z.string(),
          body: z.string(),
          createdAt: z.string(),
          isMe: z.boolean(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.worldMessages)
        .orderBy(desc(schema.worldMessages.id))
        .limit(50);
      return {
        messages: rows.reverse().map((row) => ({
          id: row.id,
          username: row.username,
          body: row.body,
          createdAt: row.createdAt.toISOString(),
          isMe: row.accountId === account.id,
        })),
      };
    },
  }),

  worldChatPost: defineAction({
    description: "Posts one message (1-120 characters) to the 世界频道 world channel as the logged-in account.",
    request: z.object({
      token: z.string().min(1).max(128),
      body: z.string().trim().min(1, "消息不能为空").max(120, "消息最多 120 个字"),
    }),
    response: z.object({ ok: z.literal(true), id: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; id: number }> {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      // Simple anti-spam: one message per account every 2 seconds.
      const [last] = await db
        .select()
        .from(schema.worldMessages)
        .where(eq(schema.worldMessages.accountId, account.id))
        .orderBy(desc(schema.worldMessages.id))
        .limit(1);
      if (last && Date.now() - last.createdAt.getTime() < 2000) {
        throw new Error("发太快了，歇两秒再发");
      }
      const [row] = await db
        .insert(schema.worldMessages)
        .values({ accountId: account.id, username: account.username, body: args.body })
        .returning();
      if (!row) throw new Error("发送失败，请重试");
      // Keep only the latest 500 messages.
      await db.delete(schema.worldMessages).where(lt(schema.worldMessages.id, row.id - 499));
      ctx.invalidateQueries();
      return { ok: true, id: row.id };
    },
  }),

  auctionList: defineAction({
    description: "Returns the live 拍卖行 (auction house) clothing listings after settling any expired ones, plus the caller's fresh cloud save.",
    request: z.object({ token: z.string().min(1).max(128) }),
    response: z.object({
      listings: z.array(auctionListingOut),
      save: saveResponse,
    }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      await settleExpiredListings(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.auctionListings)
        .orderBy(schema.auctionListings.endsAt)
        .limit(100);
      const save = await loadSave(ctx, account);
      return { listings: rows.map((row) => listingOut(row, account.id)), save };
    },
  }),

  auctionCreate: defineAction({
    description: "Lists one owned clothing piece in the 拍卖行 for 24 hours with a start price and optional buyout price; the piece leaves the wardrobe while listed.",
    request: z.object({
      token: z.string().min(1).max(128),
      uid: z.string().min(1).max(64),
      startPrice: z.number().int().min(10, "起拍价至少 10 金币").max(9999999),
      buyoutPrice: z.number().int().min(10).max(9999999).nullable().optional(),
    }),
    response: z.object({ ok: z.literal(true), listingId: z.number(), save: saveResponse }),
    async handler(ctx, args): Promise<{ ok: true; listingId: number; save: z.infer<typeof saveResponse> }> {
      const account = await requireAccount(ctx, args.token);
      if (args.buyoutPrice != null && args.buyoutPrice <= args.startPrice) {
        throw new Error("一口价要高于起拍价");
      }
      const data = await readSaveData(ctx, account.id);
      if (!data) throw new Error("存档读取失败，请重新登录");
      const piece = normalizeClothes(data).find((c) => c.uid === args.uid);
      if (!piece) throw new Error("这件衣服不在你的衣柜里（可能已经上架或卖掉了）");
      // Escrow FIRST, atomically: removing the piece from the
      // wardrobe is the gate — two concurrent creates for the same
      // uid, only the one that actually removes it proceeds, so a
      // piece can never be listed twice （拍卖并发修复）.
      const escrowed = await mutateSaveData(ctx, account, (fresh) => {
        if (!normalizeClothes(fresh).some((c) => c.uid === piece.uid)) return null;
        return {
          ...fresh,
          clothes: normalizeClothes(fresh).filter((c) => c.uid !== piece.uid),
          equippedClothes: normalizeEquippedClothes(fresh).map((uid) =>
            uid === piece.uid ? null : uid,
          ),
        };
      });
      if (!escrowed) throw new Error("这件衣服不在你的衣柜里（可能已经上架或卖掉了）");
      const db = ctx.db<typeof schema>();
      let row: AuctionListingRow | undefined;
      try {
        [row] = await db
          .insert(schema.auctionListings)
          .values({
            sellerId: account.id,
            sellerName: account.username,
            itemUid: piece.uid,
            slot: piece.slot,
            level: piece.level,
            special: piece.special ? 1 : 0,
            startPrice: args.startPrice,
            buyoutPrice: args.buyoutPrice ?? null,
            currentBid: 0,
            bidderId: null,
            bidderName: null,
            endsAt: new Date(Date.now() + AUCTION_DURATION_MS),
          })
          .returning();
      } catch {
        row = undefined;
      }
      if (!row) {
        await givePiece(ctx, account.id, piece);
        throw new Error("上架失败，请重试");
      }
      ctx.invalidateQueries();
      return { ok: true, listingId: row.id, save: await loadSave(ctx, account) };
    },
  }),

  auctionBid: defineAction({
    description: "Bids coins on a 拍卖行 listing; the bid is escrowed, the previous bidder is refunded, and bidding at or above the buyout price settles instantly.",
    request: z.object({
      token: z.string().min(1).max(128),
      listingId: z.number().int().min(1),
      amount: z.number().int().min(10).max(9999999),
    }),
    response: z.object({
      ok: z.literal(true),
      boughtOut: z.boolean(),
      save: saveResponse,
    }),
    async handler(ctx, args): Promise<{ ok: true; boughtOut: boolean; save: z.infer<typeof saveResponse> }> {
      const account = await requireAccount(ctx, args.token);
      await settleExpiredListings(ctx);
      const db = ctx.db<typeof schema>();
      const [listing] = await db
        .select()
        .from(schema.auctionListings)
        .where(eq(schema.auctionListings.id, args.listingId));
      if (!listing) throw new Error("这件衣服已经拍完了或下架了");
      if (listing.sellerId === account.id) throw new Error("不能竞拍自己上架的衣服");
      const minNext = listing.currentBid > 0 ? listing.currentBid + 1 : listing.startPrice;
      if (args.amount < minNext) throw new Error(`出价至少要 ${minNext} 金币`);
      // Bidding at/above the buyout price is a buyout at that price.
      if (listing.buyoutPrice != null && args.amount >= listing.buyoutPrice) {
        return { ok: true, boughtOut: true, save: await buyoutListing(ctx, account, listing) };
      }
      const data = await readSaveData(ctx, account.id);
      if (!data) throw new Error("存档读取失败，请重新登录");
      // Raising my own bid only escrows the difference.
      const alreadyEscrowed = listing.bidderId === account.id ? listing.currentBid : 0;
      if (!isAdmin(account.username) && data.coins + alreadyEscrowed < args.amount) {
        throw new Error(`金币不足：出价 ${args.amount}，你有 ${data.coins}`);
      }
      // Escrow my bid first, then claim the lead with a conditional
      // update on the exact state I read (currentBid + bidder). Two
      // concurrent bids: only one conditional update lands; the
      // loser is refunded in full and the previous bidder is
      // refunded exactly once, by the winner （拍卖并发修复）.
      const paid = await adjustCoins(ctx, account.id, -args.amount);
      if (!paid) throw new Error("金币不足，出价失败");
      const bidderCondition =
        listing.bidderId == null
          ? isNull(schema.auctionListings.bidderId)
          : eq(schema.auctionListings.bidderId, listing.bidderId);
      const claimed = await db
        .update(schema.auctionListings)
        .set({ currentBid: args.amount, bidderId: account.id, bidderName: account.username })
        .where(
          and(
            eq(schema.auctionListings.id, listing.id),
            eq(schema.auctionListings.currentBid, listing.currentBid),
            bidderCondition,
          ),
        )
        .returning({ id: schema.auctionListings.id });
      if (claimed.length === 0) {
        await adjustCoins(ctx, account.id, args.amount);
        throw new Error("出价已被别人超过，刷新后再出价");
      }
      if (listing.bidderId && listing.currentBid > 0) {
        await adjustCoins(ctx, listing.bidderId, listing.currentBid);
      }
      ctx.invalidateQueries();
      return { ok: true, boughtOut: false, save: await loadSave(ctx, account) };
    },
  }),

  auctionBuyout: defineAction({
    description: "Buys a 拍卖行 listing instantly at its buyout price; the current bidder is refunded and the seller receives the coins.",
    request: z.object({
      token: z.string().min(1).max(128),
      listingId: z.number().int().min(1),
    }),
    response: z.object({ ok: z.literal(true), save: saveResponse }),
    async handler(ctx, args): Promise<{ ok: true; save: z.infer<typeof saveResponse> }> {
      const account = await requireAccount(ctx, args.token);
      await settleExpiredListings(ctx);
      const db = ctx.db<typeof schema>();
      const [listing] = await db
        .select()
        .from(schema.auctionListings)
        .where(eq(schema.auctionListings.id, args.listingId));
      if (!listing) throw new Error("这件衣服已经拍完了或下架了");
      if (listing.sellerId === account.id) throw new Error("不能买自己上架的衣服");
      if (listing.buyoutPrice == null) throw new Error("这件衣服没有一口价，只能竞拍");
      return { ok: true, save: await buyoutListing(ctx, account, listing) };
    },
  }),

  auctionCancel: defineAction({
    description: "Cancels the caller's own 拍卖行 listing that has no bids yet and returns the piece to the wardrobe.",
    request: z.object({
      token: z.string().min(1).max(128),
      listingId: z.number().int().min(1),
    }),
    response: z.object({ ok: z.literal(true), save: saveResponse }),
    async handler(ctx, args): Promise<{ ok: true; save: z.infer<typeof saveResponse> }> {
      const account = await requireAccount(ctx, args.token);
      await settleExpiredListings(ctx);
      const db = ctx.db<typeof schema>();
      const [listing] = await db
        .select()
        .from(schema.auctionListings)
        .where(eq(schema.auctionListings.id, args.listingId));
      if (!listing) throw new Error("这件衣服已经拍完了或下架了");
      if (listing.sellerId !== account.id) throw new Error("只能下架自己上架的衣服");
      if (listing.currentBid > 0) throw new Error("已经有人出价了，不能下架");
      // Claim only while still bid-free: a bid landing in between
      // makes the claim fail instead of cancelling under the bidder.
      const settled = await settleListing(ctx, listing, true);
      if (!settled) throw new Error("已经有人出价了，不能下架");
      ctx.invalidateQueries();
      return { ok: true, save: await loadSave(ctx, account) };
    },
  }),


  worldBossState: defineAction({
    description: "Returns the 世界挑战 world boss: the one shared HP bar (remaining/max, cycle end), the cycle damage leaderboard (top 50), the caller's accumulated damage, rank and runs left today, and any unseen settlement rewards; settles an expired/dead cycle and spawns the next boss first.",
    request: z.object({ token: z.string().min(1).max(128) }),
    response: worldBossStateOut,
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      return worldBossStateFor(ctx, account);
    },
  }),

  worldBossReport: defineAction({
    description: "Reports one finished 世界挑战 run's boss damage: clamps it to the per-run cap, deducts it from the shared world-boss HP bar, accumulates it into the caller's cycle damage for the leaderboard, and enforces 3 runs per day server-side; admin 玩家001 damage is not counted. Returns the fresh world-boss state plus the counted damage.",
    request: z.object({
      token: z.string().min(1).max(128),
      damage: z.number().min(0).max(10_000_000_000_000),
    }),
    response: z.object({
      countedDamage: z.number(),
      clamped: z.boolean(),
      bossKilled: z.boolean(),
      state: worldBossStateOut,
      save: saveResponse,
    }),
    async handler(ctx, args) {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const cycle = await ensureWorldBoss(ctx);
      if (isAdmin(account.username)) {
        return {
          countedDamage: 0,
          clamped: false,
          bossKilled: false,
          state: await worldBossStateFor(ctx, account),
          save: await loadSave(ctx, account),
        };
      }
      const today = shanghaiDateKey();
      const [mine] = await db
        .select()
        .from(schema.worldBossDamage)
        .where(
          and(
            eq(schema.worldBossDamage.cycleId, cycle.id),
            eq(schema.worldBossDamage.accountId, account.id),
          ),
        );
      const runsUsed = mine && mine.runDate === today ? mine.runsToday : 0;
      if (runsUsed >= WORLD_BOSS_RUNS_PER_DAY) {
        throw new Error("世界挑战今天 3 次已打完，明天再来");
      }
      const raw = Math.floor(args.damage);
      const counted = Math.min(raw, WORLD_BOSS_RUN_DAMAGE_CAP);
      await db
        .insert(schema.worldBossDamage)
        .values({
          cycleId: cycle.id,
          accountId: account.id,
          username: account.username,
          damage: counted,
          runDate: today,
          runsToday: 1,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [schema.worldBossDamage.cycleId, schema.worldBossDamage.accountId],
          set: {
            damage: sql`${schema.worldBossDamage.damage} + ${counted}`,
            username: account.username,
            runsToday: sql`CASE WHEN ${schema.worldBossDamage.runDate} = ${today} THEN ${schema.worldBossDamage.runsToday} + 1 ELSE 1 END`,
            runDate: today,
            updatedAt: new Date(),
          },
        });
      const [after] = await db
        .update(schema.worldBossCycles)
        .set({
          hpRemaining: sql`MAX(0, ${schema.worldBossCycles.hpRemaining} - ${counted})`,
        })
        .where(
          and(
            eq(schema.worldBossCycles.id, cycle.id),
            eq(schema.worldBossCycles.settled, 0),
          ),
        )
        .returning();
      const bossKilled = !!after && after.hpRemaining <= 0;
      if (bossKilled) await settleWorldBossCycle(ctx, after);
      ctx.invalidateQueries();
      return {
        countedDamage: counted,
        clamped: raw > counted,
        bossKilled,
        state: await worldBossStateFor(ctx, account),
        save: await loadSave(ctx, account),
      };
    },
  }),

  worldBossAckRewards: defineAction({
    description: "Marks the caller's 世界挑战 settlement reward notices as seen and returns the fresh cloud save (rewards themselves were already paid into the save at settlement).",
    request: z.object({ token: z.string().min(1).max(128) }),
    response: z.object({ ok: z.literal(true), save: saveResponse }),
    async handler(ctx, args): Promise<{ ok: true; save: z.infer<typeof saveResponse> }> {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.worldBossRewards)
        .set({ seen: 1 })
        .where(eq(schema.worldBossRewards.accountId, account.id));
      ctx.invalidateQueries();
      return { ok: true, save: await loadSave(ctx, account) };
    },
  }),

  leaderboard: defineAction({
    description: "Returns two top-50 boards: leaderboard score (best waves held per level, weighted by each level's fixed difficulty band) and total 战力 (all 22 card ranks + equipped weapon + 抽奖 lottery bonuses + formation pets + weapon-core gems + worn clothing, recomputed from each save; admin 玩家001 excluded), plus the caller's own ranks when logged in.",
    request: z.object({ token: z.string().max(128).optional() }),
    response: z.object({
      entries: z.array(
        z.object({
          rank: z.number(),
          username: z.string(),
          score: z.number(),
          totalWaves: z.number(),
          highestLevel: z.number(),
          power: z.number(),
          isMe: z.boolean(),
        }),
      ),
      powerEntries: z.array(
        z.object({
          rank: z.number(),
          username: z.string(),
          power: z.number(),
          highestLevel: z.number(),
          isMe: z.boolean(),
        }),
      ),
      myRank: z.number().nullable(),
      myPowerRank: z.number().nullable(),
      totalPlayers: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      let myId: number | null = null;
      if (args.token) {
        const [session] = await db
          .select()
          .from(schema.sessions)
          .where(eq(schema.sessions.token, args.token));
        if (session && session.expiresAt.getTime() >= Date.now()) myId = session.accountId;
      }
      const rows = await db
        .select({
          accountId: schema.saves.accountId,
          username: schema.accounts.username,
          score: schema.saves.score,
          totalStars: schema.saves.totalStars,
          highestLevel: schema.saves.highestLevel,
          version: schema.saves.version,
          data: schema.saves.data,
        })
        .from(schema.saves)
        .innerJoin(schema.accounts, eq(schema.accounts.id, schema.saves.accountId));
      // Denormalized stats are recomputed from each save's content
      // on every read (2026-12-21): rows written by older builds
      // (or before a stats-formula change) carry stale
      // score/total_stars/highest_level, so the board ranks by the
      // recomputed values and refreshes the stored columns when
      // they differ. The refresh is version-guarded and does not
      // bump the save version, so it can never clobber a concurrent
      // saveProgress or make a client's baseVersion stale. Power
      // likewise comes from the save content; a save that needs
      // salvage is scored from its salvaged fields, never silently
      // zeroed.
      const recomputed = await Promise.all(
        rows.map(async (row) => {
          let data: SaveData;
          try {
            const parsed = saveDataSchema.safeParse(JSON.parse(row.data));
            data = parsed.success ? parsed.data : salvageSave(row.data);
          } catch {
            data = salvageSave(row.data);
          }
          const stats = statsOf(data);
          if (
            stats.score !== row.score ||
            stats.totalWaves !== row.totalStars ||
            stats.highestLevel !== row.highestLevel
          ) {
            await db
              .update(schema.saves)
              .set({
                score: stats.score,
                totalStars: stats.totalWaves,
                highestLevel: stats.highestLevel,
              })
              .where(
                and(
                  eq(schema.saves.accountId, row.accountId),
                  eq(schema.saves.version, row.version),
                ),
              );
          }
          return {
            accountId: row.accountId,
            username: row.username,
            score: stats.score,
            totalStars: stats.totalWaves,
            highestLevel: stats.highestLevel,
            power: powerOf(data),
          };
        }),
      );
      // 管理员测验号不上排行榜： excluded from both boards and the
      // player count, so test progress never pollutes the ranks.
      const withPower = recomputed
        .filter((row) => !isAdmin(row.username))
        .sort(
          (a, b) =>
            b.score - a.score || b.totalStars - a.totalStars || b.highestLevel - a.highestLevel,
        );
      const ranked = withPower.map((row, i) => ({
        rank: i + 1,
        username: row.username,
        score: row.score,
        totalWaves: row.totalStars,
        highestLevel: row.highestLevel,
        power: row.power,
        isMe: myId !== null && row.accountId === myId,
      }));
      const powerRanked = [...withPower]
        .sort((a, b) => b.power - a.power || b.score - a.score)
        .map((row, i) => ({
          rank: i + 1,
          username: row.username,
          power: row.power,
          highestLevel: row.highestLevel,
          isMe: myId !== null && row.accountId === myId,
        }));
      const mine = ranked.find((r) => r.isMe);
      const myPower = powerRanked.find((r) => r.isMe);
      return {
        entries: ranked.slice(0, 50),
        powerEntries: powerRanked.slice(0, 50),
        myRank: mine ? mine.rank : null,
        myPowerRank: myPower ? myPower.rank : null,
        totalPlayers: ranked.length,
      };
    },
  }),
} satisfies ActionsModule;
