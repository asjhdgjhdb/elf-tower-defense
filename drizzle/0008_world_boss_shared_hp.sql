CREATE TABLE world_boss_cycles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  max_hp INTEGER NOT NULL,
  hp_remaining INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  settled INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE world_boss_damage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cycle_id INTEGER NOT NULL,
  account_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  damage INTEGER NOT NULL DEFAULT 0,
  run_date TEXT NOT NULL DEFAULT '',
  runs_today INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX world_boss_damage_cycle_account ON world_boss_damage (cycle_id, account_id);
--> statement-breakpoint
CREATE TABLE world_boss_rewards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cycle_id INTEGER NOT NULL,
  account_id INTEGER NOT NULL,
  rank INTEGER NOT NULL,
  damage INTEGER NOT NULL,
  reward_text TEXT NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX world_boss_rewards_cycle_account ON world_boss_rewards (cycle_id, account_id);
