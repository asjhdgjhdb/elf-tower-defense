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
  };
}

// Leaderboard score: best waves held per level, weighted by the
// level's fixed difficulty band (levels 1-30 普通 x1, 31-65 困难 x2,
// 66-200 噩梦 x5). highestLevel is the highest FULLY cleared level.
function scoreWeightForLevel(level: number): number {
  if (level <= 30) return 1;
  if (level <= 65) return 2;
  return 5;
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

const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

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
  const [account] = await db.select().from(schema.accounts).where(eq(schema.accounts.id, session.accountId));
  if (!account) throw new Error("账号不存在，请重新登录");
  return account;
}

async function loadSave(ctx: Ctx, accountId: number): Promise<z.infer<typeof saveResponse>> {
  const db = ctx.db<typeof schema>();
  const [row] = await db.select().from(schema.saves).where(eq(schema.saves.accountId, accountId));
  if (!row) {
    const fresh = defaultSave();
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
  const data = parsed.success ? parsed.data : defaultSave();
  return {
    ...data,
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
      const save = await loadSave(ctx, account.id);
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
      const save = await loadSave(ctx, account.id);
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
      const save = await loadSave(ctx, account.id);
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
      const cleanSave: SaveData = {
        ...args.save,
        normalRanks: normalizeNormalRanks(args.save.normalRanks),
        progress: normalizeProgress(args.save.progress),
      };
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
    description: "Returns the top 50 players ranked by leaderboard score (best waves held per level, weighted by each level's fixed difficulty band), plus the caller's own rank when logged in.",
    request: z.object({ token: z.string().max(128).optional() }),
    response: z.object({
      entries: z.array(
        z.object({
          rank: z.number(),
          username: z.string(),
          score: z.number(),
          totalWaves: z.number(),
          highestLevel: z.number(),
          isMe: z.boolean(),
        }),
      ),
      myRank: z.number().nullable(),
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
        })
        .from(schema.saves)
        .innerJoin(schema.accounts, eq(schema.accounts.id, schema.saves.accountId))
        .orderBy(desc(schema.saves.score), desc(schema.saves.totalStars), desc(schema.saves.highestLevel));
      const ranked = rows.map((row, i) => ({
        rank: i + 1,
        username: row.username,
        score: row.score,
        totalWaves: row.totalStars,
        highestLevel: row.highestLevel,
        isMe: myId !== null && row.accountId === myId,
      }));
      const mine = ranked.find((r) => r.isMe);
      return {
        entries: ranked.slice(0, 50),
        myRank: mine ? mine.rank : null,
        totalPlayers: ranked.length,
      };
    },
  }),
} satisfies ActionsModule;
