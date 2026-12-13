// Drizzle schema for 精灵守塔完整版: accounts, login sessions, and per-account
// cloud saves. The save payload itself is a JSON document (game progress);
// total_stars / highest_level are denormalized for the leaderboard query.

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
  totalStars: integer("total_stars").notNull().default(0),
  score: integer("score").notNull().default(0),
  highestLevel: integer("highest_level").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
