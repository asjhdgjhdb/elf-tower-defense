// Shared save-shape helpers: the cloud-save types, the payload
// builder every persist goes through, and the daily-run counters.
// Extracted from App.tsx so panels in their own files (clothing)
// share exactly the same save writing path.

import type { ApiResponse } from "./api";
import { api } from "./api";
import {
CHALLENGE_RUNS_PER_DAY,
CLOTHING_INVENTORY_MAX,
GEM_INVENTORY_MAX,
GEM_SOCKET_COUNT,
PET_DUNGEON_RUNS_PER_DAY,
SWEEP_RUNS_PER_LEVEL_PER_DAY,
normalizeNormalRankTracks,
} from "./gameData";

export type SaveData = ApiResponse<typeof api, "getSave">["save"];
// version/updatedAt are server-owned: version is sent separately
// as baseVersion on saveProgress, never inside the payload.
export type SavePayload = Omit<SaveData, "updatedAt" | "version">;

export function stripSave(save: SaveData): SavePayload {
  return {
    coins: save.coins,
    progress: save.progress.map((p) => ({ level: p.level, waves: p.waves })),
    weapons: save.weapons,
    equippedWeapon: save.equippedWeapon,
    towerLevel: save.towerLevel,
    activitiesClaimed: save.activitiesClaimed,
    seenMonsters: save.seenMonsters,
    fragments: save.fragments,
    normalRanks: normalizeNormalRankTracks(save.normalRanks),
    skillRanks: [...save.skillRanks],
    powerMilestonesClaimed: [...save.powerMilestonesClaimed],
    powerPeak: save.powerPeak,
    lotteryLevels: [...save.lotteryLevels],
    lotteryPity: save.lotteryPity,
    lotteryDraws: save.lotteryDraws,
    crystalBalls: save.crystalBalls,
    ballBuyDate: save.ballBuyDate,
    ballBoughtToday: save.ballBoughtToday,
    petCoins: save.petCoins,
    pets: save.pets.map((pet) => ({ ...pet })),
    equippedPetUid: save.formationPetUids[0] ?? null,
    formationPetUids: [0, 1, 2].map((slot) => save.formationPetUids[slot] ?? null),
    petDungeonDate: save.petDungeonDate,
    petDungeonCount: save.petDungeonCount,
    petIdleAt: save.petIdleAt,
    gems: save.gems.map((gem) => ({ ...gem })),
    gemSockets: Array.from({ length: GEM_SOCKET_COUNT }, (_, i) => save.gemSockets[i] ?? null),
    gemPity: save.gemPity,
    gemDraws: save.gemDraws,
    // 管理员测验号 one-time grant flags — carried through so the
    // server knows the pet/gem grants already landed.
    adminPetGrantV1: save.adminPetGrantV1,
    adminGemGrantV1: save.adminGemGrantV1,
    clothes: save.clothes.map((piece) => ({ ...piece, special: piece.special === true })),
    equippedClothes: Array.from({ length: 6 }, (_, i) => save.equippedClothes[i] ?? null),
    challengeDate: save.challengeDate,
    challengeCount: save.challengeCount,
    adminClothingGrantV1: save.adminClothingGrantV1,
    // 挂机奖励 / 一键扫荡 / 特殊装备 (2026-12-24). Legacy saves parse
    // with idleRewardAt 0 (timer starts on first open, no back-pay),
    // empty sweep counts, and no special gear.
    idleRewardAt: save.idleRewardAt,
    sweepDate: save.sweepDate,
    sweepCounts: Array.from({ length: 200 }, (_, i) => save.sweepCounts[i] ?? 0),
    specialGearOwned: save.specialGearOwned,
    specialGearOn: save.specialGearOn,
    // 卡组云端： null = legacy save, deck not migrated yet.
    deck: save.deck ? [...save.deck] : save.deck,
  };
}

// 钳制 (clamping, user-fixed 2026-12-18): every persist passes
// through here first — a currency/counter over its cap is cut back
// to the cap (only the overflow is lost) and over-long arrays are
// truncated, so the local save the player sees matches what the
// server stores. The server schema clamps the same caps again on
// saveProgress, so no single over-cap field can ever reject the
// whole save and silently stop recording progress. Caps mirror
// saveDataSchema in server/src/actions.ts — keep the two in sync.
function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.floor(value) || 0));
}

export function clampSave(next: SavePayload): SavePayload {
  return {
    ...next,
    coins: clampInt(next.coins, 0, 99999999),
    progress: next.progress.slice(0, 400),
    weapons: next.weapons.slice(0, 9),
    equippedWeapon: clampInt(next.equippedWeapon, 0, 8),
    towerLevel: clampInt(next.towerLevel, 1, 10),
    activitiesClaimed: next.activitiesClaimed.slice(0, 20),
    seenMonsters: next.seenMonsters.slice(0, 32),
    fragments: clampInt(next.fragments, 0, 999999),
    normalRanks: next.normalRanks.slice(0, 24),
    skillRanks: next.skillRanks.slice(0, 16),
    powerMilestonesClaimed: next.powerMilestonesClaimed.slice(0, 20),
    powerPeak: clampInt(next.powerPeak, 0, 99999999),
    lotteryLevels: next.lotteryLevels.slice(0, 30),
    lotteryPity: clampInt(next.lotteryPity, 0, 29),
    lotteryDraws: clampInt(next.lotteryDraws, 0, 1000000),
    crystalBalls: clampInt(next.crystalBalls, 0, 999999),
    ballBoughtToday: clampInt(next.ballBoughtToday, 0, 999),
    petCoins: clampInt(next.petCoins, 0, 99999999),
    pets: next.pets.slice(0, 300),
    formationPetUids: next.formationPetUids.slice(0, 3),
    petDungeonCount: clampInt(next.petDungeonCount, 0, 99),
    petIdleAt: clampInt(next.petIdleAt, 0, 9999999999999),
    gems: next.gems.slice(0, GEM_INVENTORY_MAX),
    gemSockets: next.gemSockets.slice(0, 15),
    gemPity: clampInt(next.gemPity, 0, 59),
    gemDraws: clampInt(next.gemDraws, 0, 1000000),
    clothes: next.clothes
      .slice(0, CLOTHING_INVENTORY_MAX)
      .map((piece) => ({ ...piece, special: piece.special === true })),
    equippedClothes: next.equippedClothes.slice(0, 6),
    challengeCount: clampInt(next.challengeCount, 0, 99),
    idleRewardAt: clampInt(next.idleRewardAt, 0, 9999999999999),
    sweepCounts: Array.from({ length: 200 }, (_, i) =>
      clampInt(next.sweepCounts[i] ?? 0, 0, SWEEP_RUNS_PER_LEVEL_PER_DAY),
    ),
    specialGearOn: next.specialGearOwned === true && next.specialGearOn === true,
    deck:
      next.deck == null
        ? null
        : [...new Set(next.deck.filter((id) => Number.isInteger(id) && id >= 1 && id <= 16))].slice(0, 8),
  };
}

// Today's date key (local) for the crystal-ball daily purchase limit.
export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Balls already bought today (0 once the stored date rolls over).
export function ballsBoughtToday(save: SaveData): number {
  return save.ballBuyDate === todayKey() ? save.ballBoughtToday : 0;
}

// 每日副本 runs already used today (3 a day since 2026-12-18). A
// legacy save stamped with today's date but count 0 used its single
// old once-a-day run, so it reads as 1 and keeps the other 2.
export function dungeonRunsUsedToday(save: SaveData): number {
  if (save.petDungeonDate !== todayKey()) return 0;
  return Math.min(PET_DUNGEON_RUNS_PER_DAY, Math.max(1, save.petDungeonCount));
}

// 世界挑战 runs already used today (3 a day).
export function challengeRunsUsedToday(save: SaveData): number {
  if (save.challengeDate !== todayKey()) return 0;
  return Math.min(CHALLENGE_RUNS_PER_DAY, Math.max(0, save.challengeCount));
}

// Sweeps already used today on one level (3 per cleared level per
// day). A stale sweepDate means every count has rolled over.
export function sweepRunsUsedToday(save: SaveData, level: number): number {
  if (save.sweepDate !== todayKey()) return 0;
  const used = save.sweepCounts[level - 1] ?? 0;
  return Math.max(0, Math.min(SWEEP_RUNS_PER_LEVEL_PER_DAY, Math.floor(used) || 0));
}

