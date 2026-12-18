// Actions for 精灵守塔完整版: account registration/login with salted PBKDF2
// password hashing, token sessions, per-account cloud saves, and the global
// leaderboard derived from those saves.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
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

const progressEntrySchema = z.object({
  level: z.number().int().min(1).max(200),
  waves: z.number().int().min(0).max(WAVES_PER_LEVEL).optional(),
  stars: z.number().int().min(0).max(3).optional(),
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
  coins: z.number().int().min(0).max(99999999),
  progress: z.array(progressEntrySchema).max(400),
  weapons: z.array(z.number().int().min(0).max(8)).max(9),
  equippedWeapon: z.number().int().min(0).max(8),
  towerLevel: z.number().int().min(1).max(10),
  activitiesClaimed: z.array(z.number().int().min(1).max(20)).max(20),
  seenMonsters: z.array(z.string().min(1).max(32)).max(32),
  // Card progression: fragment balance plus per-card permanent ranks
  // (1-5). normalRanks is indexed by normal card id - 1 (6 cards since
  // the 2026-12-11 redesign removed 修复术/箭矢齐射）, skillRanks by
  // skill card id - 1 (16 cards). Legacy saves carry an 8-entry
  // normalRanks array; both lengths parse here and are converted by
  // normalizeNormalRanks below — never rejected, never wiped.
  fragments: z.number().int().min(0).max(999999).default(0),
  normalRanks: z
    .array(z.number().int().min(1).max(5))
    .min(6)
    .max(8)
    .default([1, 1, 1, 1, 1, 1]),
  skillRanks: z
    .array(z.number().int().min(1).max(5))
    .length(16)
    .default([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]),
  // Claimed 战力里程碑 thresholds (one-time rewards). Legacy saves
  // predate the field and parse with the empty default.
  powerMilestonesClaimed: z
    .array(z.number().int().min(0).max(10000000))
    .max(20)
    .default([]),
  // 历史最高战力： the highest total power this account has ever
  // reached (kept even if a weaker weapon is equipped later).
  powerPeak: z.number().int().min(0).max(10000000).default(0),
  // 抽奖加成： levels (0-10) of the 30 lottery bonuses, indexed by
  // LOTTERY_BONUSES order in client/src/gameData.ts (红5 金7 紫8
  // 蓝6 白4). lotteryPity counts draws since the last gold-or-
  // better (30 = guaranteed); lotteryDraws is the lifetime total.
  // Legacy saves predate all three and parse with the defaults.
  lotteryLevels: z
    .array(z.number().int().min(0).max(10))
    .length(30)
    .default(Array.from({ length: 30 }, () => 0)),
  lotteryPity: z.number().int().min(0).max(29).default(0),
  lotteryDraws: z.number().int().min(0).max(1000000).default(0),
  // 魔法水晶球 (crystal balls): the lottery currency — bought with
  // coins up to a daily limit (ballBuyDate "YYYY-MM-DD" + how many
  // were bought that day) and granted by level rewards. Legacy saves
  // predate all three and parse with the defaults.
  crystalBalls: z.number().int().min(0).max(999999).default(0),
  ballBuyDate: z.string().max(10).default(""),
  ballBoughtToday: z.number().int().min(0).max(999).default(0),
  // 宠物系统： petCoins is the pet shop's special currency (battle
  // settlement; legacy saves get the 50-coin starter grant once via
  // this default, then the stored balance rules). pets is the whole
  // inventory — speciesId 1-7, realm 0-5 （恶魔..魔神）, points 0-9
  // toward the next realm; equippedPetUid is the 出战 pet (null =
  // none). Legacy saves predate all three and parse with defaults.
  petCoins: z.number().int().min(0).max(99999999).default(50),
  pets: z
    .array(
      z.object({
        uid: z.string().min(1).max(64),
        speciesId: z.number().int().min(1).max(7),
        realm: z.number().int().min(0).max(5),
        points: z.number().int().min(0).max(9),
      }),
    )
    .max(300)
    .default([]),
  equippedPetUid: z.string().max(64).nullable().default(null),
  // 阵法： three formation slots (uid or null per slot, scales
  // 100%/70%/40%). Legacy saves carry only equippedPetUid; loadSave
  // folds it into slot 1. equippedPetUid is kept in sync as slot 1
  // for older clients.
  formationPetUids: z.array(z.string().max(64).nullable()).max(3).default([]),
  // 每日副本 last completed date "YYYY-MM-DD" (local) and 挂机 idle
  // accrual anchor (epoch ms, 0 = timer not started yet).
  petDungeonDate: z.string().max(10).default(""),
  petIdleAt: z.number().int().min(0).max(9999999999999).default(0),
  // 武器核心宝石： the whole gem inventory (kindId 1-15 encodes the
  // category: 1-5 攻击 / 6-10 控制 / 11-15 生存； quality 0-7 =
  // 白绿蓝紫橙金红彩虹； points 0-9 = swallow progress toward the
  // next quality, 吞噬同品质宝石升品质）, the 15 socket uids (5 per
  // category), the draw pity counter (draws since the last 橙色+)
  // and the lifetime draw total. Legacy saves predate all four (and
  // pre-swallow saves predate points) and parse with the defaults —
  // never rejected, never wiped.
  gems: z
    .array(
      z.object({
        uid: z.string().min(1).max(64),
        kindId: z.number().int().min(1).max(15),
        quality: z.number().int().min(0).max(7),
        points: z.number().int().min(0).max(9).default(0),
      }),
    )
    .max(300)
    .default([]),
  gemSockets: z.array(z.string().max(64).nullable()).max(15).default([]),
  gemPity: z.number().int().min(0).max(59).default(0),
  gemDraws: z.number().int().min(0).max(1000000).default(0),
});

type SaveData = z.infer<typeof saveDataSchema>;

// Converts a normal-card rank array to the current 6-card layout.
// Legacy 8-card order: [小火球， 冰锥术， 藤蔓束缚， 闪电箭， 毒雾，
// 修复术（removed), 击退波， 箭矢齐射（removed)] — the removed cards'
// ranks are dropped and 击退波's rank carries over to its redesign,
// 疾风波 (new id 6, index 5). Anything unexpected falls back to a
// padded 6-entry array instead of failing the save.
function normalizeNormalRanks(ranks: number[]): number[] {
  if (ranks.length === 8) {
    return [ranks[0]!, ranks[1]!, ranks[2]!, ranks[3]!, ranks[4]!, ranks[6]!];
  }
  if (ranks.length === 6) return [...ranks];
  const out = [1, 1, 1, 1, 1, 1];
  ranks.slice(0, 6).forEach((r, i) => {
    out[i] = r;
  });
  return out;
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
  petIdleAt: z.number(),
  gems: z.array(
    z.object({ uid: z.string(), kindId: z.number(), quality: z.number(), points: z.number() }),
  ),
  gemSockets: z.array(z.string().nullable()),
  gemPity: z.number(),
  gemDraws: z.number(),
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
    normalRanks: [1, 1, 1, 1, 1, 1],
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
    petIdleAt: 0,
    gems: [],
    gemSockets: Array.from({ length: 15 }, () => null),
    gemPity: 0,
    gemDraws: 0,
  };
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
// Full build = 10,500,000 (gems added 500,000 on top).
// All 22 cards count by permanent rank (skill ids 1-8 高级， 9-16
// 传说）, plus the equipped weapon, the 30 抽奖加成 bonus levels
// (红5 金7 紫8 蓝6 白4 by LOTTERY_BONUSES index; per-level power
// 8000/4000/2500/1500/750, slot max exactly 1,000,000) and the pet
// body (the formation's three pets at 100%/70%/40%, capped at
// the 2,700,000 pet slot; the 700,000
// 阵法 reserve and 衣服 contribute 0 until those systems exist).
// Full build = 10,000,000; a new account = 190,000.
const RANK_POWER_FRACTION = [0.04, 0.12, 0.28, 0.55, 1];
const WEAPON_POWER: Record<number, number> = {
  0: 30000,
  1: 180000,
  2: 360000,
  3: 540000,
  4: 750000,
  5: 720000,
  6: 975000,
  7: 1500000,
  8: 1200000,
};

function powerOf(save: SaveData): number {
  const rankPower = (maxPerCard: number, rank: number) => {
    const r = Math.max(1, Math.min(5, Math.floor(rank) || 1));
    return Math.round(maxPerCard * RANK_POWER_FRACTION[r - 1]!);
  };
  let total = WEAPON_POWER[save.equippedWeapon] ?? WEAPON_POWER[0]!;
  for (const rank of normalizeNormalRanks(save.normalRanks)) total += rankPower(120000, rank);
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
// account is excluded from both leaderboards. Testing only.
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
  };
}

async function loadSave(
  ctx: Ctx,
  account: { id: number; username: string },
): Promise<z.infer<typeof saveResponse>> {
  const accountId = account.id;
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(schema.saves).where(eq(schema.saves.accountId, accountId));
  if (!row) {
    const fresh = isAdmin(account.username) ? topUpAdminCurrencies(defaultSave()) : defaultSave();
    const now = new Date();
    await db.insert(schema.saves).values({
      accountId,
      data: JSON.stringify(fresh),
      totalStars: 0,
      score: 0,
      highestLevel: 0,
      updatedAt: now,
    });
    return { ...fresh, progress: normalizeProgress(fresh.progress), updatedAt: now.toISOString() };
  }
  const parsed = saveDataSchema.safeParse(JSON.parse(row.data));
  const raw = parsed.success ? parsed.data : defaultSave();
  const data = isAdmin(account.username) ? topUpAdminCurrencies(raw) : raw;
  return {
    ...data,
    gems: normalizeGems(data),
    gemSockets: normalizeGemSockets(data),
    formationPetUids: normalizeFormation(data),
    normalRanks: normalizeNormalRanks(data.normalRanks),
    progress: normalizeProgress(data.progress),
    updatedAt: row.updatedAt.toISOString(),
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
    description: "Overwrites the logged-in account's cloud save with the latest game progress and refreshes its leaderboard stats.",
    request: z.object({ token: z.string().min(1).max(128), save: saveDataSchema }),
    response: z.object({ ok: z.literal(true), updatedAt: z.string() }),
    async handler(ctx, args): Promise<{ ok: true; updatedAt: string }> {
      const account = await requireAccount(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const baseSave: SaveData = {
        ...args.save,
        gems: normalizeGems(args.save),
        gemSockets: normalizeGemSockets(args.save),
        formationPetUids: normalizeFormation(args.save),
        equippedPetUid: normalizeFormation(args.save)[0] ?? null,
        normalRanks: normalizeNormalRanks(args.save.normalRanks),
        progress: normalizeProgress(args.save.progress),
      };
      // 管理员测验号： currencies refill to cap on every save.
      const cleanSave = isAdmin(account.username) ? topUpAdminCurrencies(baseSave) : baseSave;
      const { totalWaves, score, highestLevel } = statsOf(cleanSave);
      const now = new Date();
      await db
        .insert(schema.saves)
        .values({
          accountId: account.id,
          data: JSON.stringify(cleanSave),
          // The total_stars column now stores total WAVES held (the
          // game dropped star ratings); the column name is historical.
          totalStars: totalWaves,
          score,
          highestLevel,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: schema.saves.accountId,
          set: {
            data: JSON.stringify(cleanSave),
            totalStars: totalWaves,
            score,
            highestLevel,
            updatedAt: now,
          },
        });
      ctx.invalidateQueries();
      return { ok: true, updatedAt: now.toISOString() };
    },
  }),

  leaderboard: defineAction({
    description: "Returns two top-50 boards: leaderboard score (best waves held per level, weighted by each level's fixed difficulty band) and total 战力 (combat power from card ranks and the equipped weapon), plus the caller's own ranks when logged in.",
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
          data: schema.saves.data,
        })
        .from(schema.saves)
        .innerJoin(schema.accounts, eq(schema.accounts.id, schema.saves.accountId))
        .orderBy(desc(schema.saves.score), desc(schema.saves.totalStars), desc(schema.saves.highestLevel));
      // 管理员测验号不上排行榜： excluded from both boards and the
      // player count, so test progress never pollutes the ranks.
      const visibleRows = rows.filter((row) => !isAdmin(row.username));
      const withPower = visibleRows.map((row) => {
        let power = 0;
        try {
          const parsed = saveDataSchema.safeParse(JSON.parse(row.data));
          if (parsed.success) power = powerOf(parsed.data);
        } catch {
          power = 0;
        }
        return { ...row, power };
      });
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
