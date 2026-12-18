// Drizzle schema for 精灵守塔完整版: accounts, login sessions, per-account
// cloud saves, and world-channel chat messages. The save payload
// itself is a JSON document (game progress); total_stars /
// highest_level are denormalized for the leaderboard query.

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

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
