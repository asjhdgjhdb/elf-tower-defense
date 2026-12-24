// Drizzle schema for 精灵守塔完整版: accounts, login sessions, per-account
// cloud saves, and world-channel chat messages. The save payload
// itself is a JSON document (game progress); total_stars /
// highest_level are denormalized for the leaderboard query.

import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const accounts = sqliteTable("accounts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  salt: text("salt").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const sessions = sqliteTable("sessions", {
  token: text("token").primaryKey(),
  accountId: integer("account_id").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

export const saves = sqliteTable("saves", {
  accountId: integer("account_id").primaryKey(),
  data: text("data").notNull(),
  // Optimistic-concurrency version (2026-12-18 存档防覆盖）: every
  // write bumps it; saveProgress must present the version it based
  // its payload on, so a stale request can never overwrite newer
  // progress (another device, or a server-side auction settlement).
  version: integer("version").notNull().default(0),
  totalStars: integer("total_stars").notNull().default(0),
  score: integer("score").notNull().default(0),
  highestLevel: integer("highest_level").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// 世界频道 (world channel, 2026-12-18): one row per chat message,
// username denormalized for display. Only the latest few hundred
// rows are kept (pruned on post in actions.ts).
export const worldMessages = sqliteTable("world_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id").notNull(),
  username: text("username").notNull(),
  body: text("body").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// 拍卖行 (auction house, 2026-12-18): one row per live clothing
// listing. The piece itself is escrowed out of the seller's save
// while listed (slot/level/uid snapshot here); the current bid is
// escrowed out of the bidder's coins. Settlement (expiry, buyout,
// cancel) moves item/coins between saves in actions.ts and deletes
// the row — there is no history table.
export const auctionListings = sqliteTable("auction_listings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sellerId: integer("seller_id").notNull(),
  sellerName: text("seller_name").notNull(),
  itemUid: text("item_uid").notNull(),
  slot: integer("slot").notNull(),
  level: integer("level").notNull(),
  // 世界挑战特殊衣服 flag (2026-12-24): 1 = special piece, so the
  // marker survives listing/settlement. Legacy listings default 0.
  special: integer("special").notNull().default(0),
  startPrice: integer("start_price").notNull(),
  buyoutPrice: integer("buyout_price"),
  currentBid: integer("current_bid").notNull().default(0),
  bidderId: integer("bidder_id"),
  bidderName: text("bidder_name"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  endsAt: integer("ends_at", { mode: "timestamp_ms" }).notNull(),
});

// 世界挑战 · 世界Boss (2026-12-24 redesign): ONE very strong boss
// for the whole server, ONE shared HP bar stored here. Every
// player's timed run reports its damage, which is deducted from
// hp_remaining and accumulated per account for the cycle's damage
// leaderboard. A cycle settles when the boss dies or ends_at
// passes (lazy, on the next world-boss read/report): top 3 get
// 特殊衣服， lower ranks get descending rewards, then a fresh
// cycle spawns with HP scaled from the last cycle's output.
export const worldBossCycles = sqliteTable("world_boss_cycles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  maxHp: integer("max_hp").notNull(),
  hpRemaining: integer("hp_remaining").notNull(),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
  endsAt: integer("ends_at", { mode: "timestamp_ms" }).notNull(),
  // 0 = live, 1 = settled (rewards paid, next cycle spawned).
  // Settlement claims the cycle by flipping this exactly once.
  settled: integer("settled").notNull().default(0),
});

export const worldBossDamage = sqliteTable(
  "world_boss_damage",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    cycleId: integer("cycle_id").notNull(),
    accountId: integer("account_id").notNull(),
    username: text("username").notNull(),
    damage: integer("damage").notNull().default(0),
    // Server-side daily run cap (3/day, Asia/Shanghai date key).
    runDate: text("run_date").notNull().default(""),
    runsToday: integer("runs_today").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("world_boss_damage_cycle_account").on(t.cycleId, t.accountId)],
);

// One row per settled reward, so the player sees what they won
// (and at what rank) next time they open 世界挑战； seen flips on ack.
export const worldBossRewards = sqliteTable(
  "world_boss_rewards",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    cycleId: integer("cycle_id").notNull(),
    accountId: integer("account_id").notNull(),
    rank: integer("rank").notNull(),
    damage: integer("damage").notNull(),
    rewardText: text("reward_text").notNull(),
    seen: integer("seen").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("world_boss_rewards_cycle_account").on(t.cycleId, t.accountId)],
);
