// 精灵守塔完整版: account login/register, cloud-save hall (200 levels with
// difficulty tiers, weapon shop, tower upgrades, codex, activities,
// score leaderboard), pre-battle deck building (choose 8 of 16 skill
// cards), the battle screen, and results.

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { LandscapeStage } from "./stage";
import { GameTextField, useGameKeyboard, type GameFieldConfig } from "./gameKeyboard";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import {
  ballsBoughtToday,
  challengeRunsUsedToday,
  clampSave,
  dungeonRunsUsedToday,
  stripSave,
  sweepRunsUsedToday,
  todayKey,
  type SaveData,
  type SavePayload,
} from "./saveUtil";
import { ClothingPanel } from "./ClothingPanel";
import {
  ACTIVITIES,
  DIFFICULTIES,
  LEVELS,
  MONSTER_TYPES,
  NORMAL_CARDS,
  NORMAL_RANK_MAX,
  RANK_MAX,
  RANK_NAMES,
  SKILL_CARDS,
  TOWER_BASE_HP,
  TOWER_HP_PER_LEVEL,
  BOSS_DAMAGE_IMMUNITY,
  BOSS_WARD_BASE,
  TOWER_UPGRADE_COST,
  WEAPONS,
  anyCleared,
  buildWaves,
  computePower,
  difficultyForLevel,
  formatPower,
  formatPowerShort,
  fragmentReward,
  isUnlocked, levelScaling, monsterBuffs, normalCardPower, normalRankIndex, normalRankLabel, normalRankOf, normalRankUpCost, normalStatLine, normalizeNormalRankTracks, NORMAL_STAR_MAX,
  claimableMilestones,
  coinReward,
  CRYSTAL_BALL_DAILY_LIMIT,
  CRYSTAL_BALL_PRICE,
  crystalBallReward,
  effectiveTowerMax,
  fullCoinReward,
  fullCrystalBallReward,
  fullFragmentReward,
  levelTimeLimit,
  MAX_FIELD_MONSTERS,
  waveIntervalSeconds,
  LOTTERY_BONUSES,
  LOTTERY_MAX_LEVEL,
  LOTTERY_PITY_LIMIT,
  LOTTERY_QUALITY_META,
  LOTTERY_QUALITY_ORDER,
  lotteryEffectText,
  lotteryPerLevelText,
  lotteryPower,
  lotteryRemaining,
  lotteryStats,
  currentHandLimit,
  rollLottery,
  POWER_CAPS,
  POWER_MAX_TOTAL,
  POWER_MILESTONES,
  recommendedPower,
  skillById, skillCardPower, skillStatLine,
  skillRankUpCost,
  totalScoreOf,
  totalWavesOf,
  wavesAt,
  weaponById,
  weaponPower,
  WAVES_PER_LEVEL,
  PET_SPECIES,
  PET_QUALITY_META,
  PET_QUALITY_ORDER,
  PET_REALMS,
  PET_REALM_COLORS,
  PET_REALM_MAX,
  PET_POINTS_PER_REALM,
  PET_INVENTORY_MAX,
  FORMATION_SLOT_NAMES,
  FORMATION_SLOT_SCALES,
  formationPets,
  bestPetOfSpecies,
  fullPetCoinReward,
  petCoinReward,
  SPECIAL_GEAR_OPENING_CARDS,
  SPECIAL_GEAR_PRICE,
  SPECIAL_GEAR_STAR_WEIGHTS,
  SWEEP_RUNS_PER_LEVEL_PER_DAY,
  WIND_SUBSTITUTE_RATE,
  clearRewardTotal,
  fullClearReward,
  highestClearedLevel,
  idleAccruedMs,
  idleClaimReward,
  idleHourlyReward,
  remainingRankFragments, petInstancePower,
  petPower,
  petPrice,
  petSkillDesc,
  petSpeciesById,
  PET_COIN_BOSS_KILL,
  PET_DUNGEON_REWARD,
  PET_DUNGEON_RUNS_PER_DAY,
  PET_DUNGEON_DROPS_PER_RUN,
  petDungeonDropCount,
  rollPetDungeonDrops,
  PET_IDLE_CAP,
  idlePetClaim,
  idlePetCoins,
  petDecomposeValue,
  swallowPet,
  GEM_CATEGORY_META,
  GEM_DRAW_PRICE,
  GEM_DRAW_TEN_PRICE,
  GEM_INVENTORY_MAX,
  GEM_KINDS,
  GEM_PITY_LIMIT,
  GEM_POINTS_PER_QUALITY,
  GEM_QUALITIES,
  GEM_QUALITY_MAX,
  GEM_SOCKET_COUNT,
  REACTIONS,
  gemCategoryOfKind,
  gemDecomposeValue,
  gemEffectText,
  gemInstancePower,
  gemKindById,
  gemPower,
  gemSocketCategory,
  gemStats,
  rollGem,
  socketedGems,
  swallowGem, clothingPower, clothingStats,
  equippedClothes,
  CHALLENGE_RUNS_PER_DAY,
  WORLD_BOSS_SECONDS,
  WORLD_BOSS_LEVEL,
  WORLD_BOSS_HP_MUL,
  WORLD_BOSS_DMG_FACTOR,
  COMBAT_SCALE,
  formatCombatNumber,
  type GemCategory,
  type GemInstance, type PetInstance,
  type PetQuality,
  type Difficulty,
  type LevelDef
} from "./gameData";
import type { BattleResult } from "./Battle";
import { CostGlyphs, NormalCardFace, RankPips, SkillCardFace, TARGET_LABEL } from "./cards";
import { audio } from "./audio";
import { HeroElf } from "./HeroElf";
import { CardMotif, CartoonIcon, CartoonMonsterThumb, CartoonSky, PetPortrait } from "./cartoonArt";
// Home-button icons: the user-selected A 月光水晶风 set, cropped as-is
// from the button-icon style sheet (blue-white crystal diamonds), not
// redrawn approximations.

// Battle code (engine + draw + effect modules, the bulk of the JS)
// loads as its own chunk, warmed in the background once the player
// is in the hall — the login/home entry no longer parses ~1 MB of
// battle code before first paint (2026-12-15 loading fix).
const BattleScreen = lazy(() =>
  import("./Battle").then((m) => ({ default: m.BattleScreen })),
);
function BattleLoading() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#2c2470]" role="status" aria-label="战斗加载中">
      <span className="font-display text-lg font-bold tracking-widest text-sky-100">战斗加载中…</span>
    </div>
  );
}

// Codex portrait: the monster's actual selected-model artwork (the same
// sprite the battle renders), not a drawing or a colour dot. Unseen
// monsters show the same artwork as a greyed-out silhouette.
function MonsterPortrait(props: { type: string; seen: boolean }) {
  return (
    <span
      className={`flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-xl border-[3px] border-[#241133] bg-[#4a3aa8] shadow-[0_3px_0_#241133] ${props.seen ? "" : "opacity-45 grayscale"}`}
    >
      <CartoonMonsterThumb type={props.type} size={48} />
    </span>
  );
}

const FIELDS = actionFields<typeof Actions>();


interface Session {
  token: string;
  username: string;
}

// Boot-critical request timeout (2026-12-22): a hung request (slow
// VPN, half-open connection) used to leave auto-login pending
// forever — no error, no retry, just "正在读取云端存档…". Racing a
// timeout turns a hang into a normal error the existing retry /
// error-message paths already handle. The underlying request may
// still land later; its result is ignored, and the save-version
// guard keeps a late snapshot from clobbering newer progress.
function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_resolve, reject) => {
      window.setTimeout(() => reject(new Error(message)), ms);
    }),
  ]);
}

const SESSION_KEY = "elf-tower-session";
// Last logged-in username, kept even after logout / token expiry so
// the login form prefills it — only the password is ever retyped.
const USERNAME_KEY = "elf-tower-username";
const SETTINGS_KEY = "elf-tower-settings";
const DECK_KEY = "elf-tower-deck";

function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Session;
    return parsed.token && parsed.username ? parsed : null;
  } catch {
    return null;
  }
}

// 管理员测验号 (server-enforced in actions.ts): 玩家001 has every
// currency topped up and never appears on the leaderboard.
const ADMIN_USERNAME = "玩家001";

type Screen = "hall" | "deck" | "battle" | "result" | "training" | "dungeon" | "challenge";
type HomeView = "home" | "levels" | "shop" | "codex" | "activity" | "rank" | "deck" | "profile" | "lottery" | "pets" | "gems" | "clothes";

interface ResultInfo extends BattleResult {
  level: LevelDef;
  difficulty: Difficulty;
  reward: number;
  scoreGained: number;
  fragmentsGained: number;
  ballsGained: number;
  petCoinsGained: number;
  // 每日副本 result: pet coins + dropped high-realm pets, no level
  // progress. dungeonDrops are the pets that entered the inventory;
  // overflow past the 300 cap auto-decomposes into dungeonOverflowCoins.
  dungeon?: boolean;
  dungeonDrops?: PetInstance[];
  dungeonOverflowCoins?: number;
  dungeonRunsLeft?: number;
  // 世界挑战 world-boss result: this run's boss damage, what the
  // server counted (after the per-run clamp; 0 for admin), the
  // player's cycle total/rank and the shared bar after deduction.
  challenge?: boolean;
  challengeDamage?: number;
  challengeCounted?: number;
  challengeMyTotal?: number;
  challengeRank?: number | null;
  challengeHpRemaining?: number;
  challengeMaxHp?: number;
  challengeKilled?: boolean;
  challengeReportError?: string;
  challengeRunsLeft?: number;
}

const LEVEL_RANGES: { label: string; from: number; to: number }[] = [
  { label: "1–50", from: 1, to: 50 },
  { label: "51–100", from: 51, to: 100 },
  { label: "101–150 噩梦", from: 101, to: 150 },
  { label: "151–200 噩梦", from: 151, to: 200 },
];

// The whole game renders inside LandscapeStage (see stage.tsx): when the
// visible area is portrait the stage rotates itself 90°, so every screen
// is landscape even on phones whose WebView never rotates.

export function App() {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(() => loadSession());
  const [save, setSave] = useState<SaveData | null>(null);
  const [saveError, setSaveError] = useState("");
  const [screen, setScreen] = useState<Screen>("hall");
  const [level, setLevel] = useState<LevelDef>(LEVELS[0]!);
  const [rangeIdx, setRangeIdx] = useState(0);
  const [battleWaves, setBattleWaves] = useState<string[][]>([]);
  const [deck, setDeck] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(DECK_KEY);
      const parsed = raw ? (JSON.parse(raw) as number[]) : null;
      if (Array.isArray(parsed)) {
        // A deck the player left partially filled (deselected a card,
        // has not picked the replacement yet) is kept as-is instead
        // of snapping back to the default eight.
        const valid = [...new Set(parsed.filter((id) => Number.isInteger(id) && id >= 1 && id <= 16))];
        if (valid.length <= 8) return valid;
      }
    } catch {
      /* fall through */
    }
    return [1, 5, 6, 8, 9, 13, 14, 16];
  });
  useEffect(() => {
    try {
      localStorage.setItem(DECK_KEY, JSON.stringify(deck));
    } catch {
      /* storage unavailable; deck still works for this session */
    }
  }, [deck]);
  // 存档串行 + 卡组云端 refs (2026-12-18): deckRef/saveRef/sessionRef
  // let stable callbacks read the freshest values; saveVersionRef is
  // the last server-acknowledged save version (sent as baseVersion);
  // persistInFlightRef/pendingPayloadRef serialize save writes so a
  // slow older request can never land after a newer one.
  const deckRef = useRef(deck);
  deckRef.current = deck;
  const saveRef = useRef<SaveData | null>(null);
  const sessionRef = useRef<Session | null>(session);
  const saveVersionRef = useRef<number | null>(null);
  const persistInFlightRef = useRef(false);
  const pendingPayloadRef = useRef<SavePayload | null>(null);
  const deferredAdoptRef = useRef<SaveData | null>(null);
  const persistRef = useRef<((next: SavePayload) => void) | null>(null);
  // Functional toggle (bug fix 2026-12-18: 取消自动选后不能选别的
  // 高级卡）. Card faces are memoized and their onClick closures can
  // be one deck-state old; a toggle that reads the captured deck
  // sees the old full 8/8 and refuses every other card. This toggle
  // reads only the previous state, so any closure age is correct.
  const toggleDeckCard = useCallback((id: number) => {
    const prev = deckRef.current;
    const next = prev.includes(id)
      ? prev.filter((d) => d !== id)
      : prev.length < 8
        ? [...prev, id]
        : prev;
    if (next === prev) return;
    deckRef.current = next;
    setDeck(next);
    // 卡组云端： the deck lives in the cloud save now (localStorage
    // is only a cache), so it follows the account across devices.
    if (saveRef.current) {
      persistRef.current?.({ ...stripSave(saveRef.current), deck: next });
    }
  }, []);
  const [result, setResult] = useState<ResultInfo | null>(null);
  const [settings, setSettings] = useState<{ sound: boolean; music: boolean }>(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) return JSON.parse(raw) as { sound: boolean; music: boolean };
    } catch {
      /* fall through */
    }
    return { sound: true, music: true };
  });
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Battle warm-up (2026-12-18 加载/卡顿优化): the B 卡通夸张风
  // battle draws everything in code — background, tower, elf,
  // monsters and all 22 card effects — so there is no effect art
  // to preload any more. The old deck prep still background-
  // fetched + decoded the retired sequence frames / paintings
  // (tens of MB per deck) that nothing draws since the restyle;
  // that decode storm in the hall was a main cause of the slow
  // entry and the slight stutter. Only the battle JS chunk is
  // warmed on idle now, so entering a fight never waits on code.
  useEffect(() => {
    if (!session) return;
    if (screen === "battle" || screen === "training") return;
    const idle = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | undefined;
    const start = () => {
      void import("./Battle");
    };
    const timer = window.setTimeout(() => {
      if (idle.requestIdleCallback) {
        idleId = idle.requestIdleCallback(start, { timeout: 1500 });
      } else {
        start();
      }
    }, 700);
    return () => {
      window.clearTimeout(timer);
      if (idleId !== undefined) idle.cancelIdleCallback?.(idleId);
    };
  }, [session, screen]);

  useEffect(() => {
    audio.setSound(settings.sound);
    audio.setMusic(settings.music);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  // Adopts a server save as the working copy: records its version
  // for the next baseVersion, syncs the deck from the cloud, and
  // migrates a legacy local deck up once (server deck null). While
  // a persist is in flight/queued the adopt is deferred until the
  // queue drains — adopting mid-flight would let the queued stale
  // payload overwrite the fresher server state it never saw.
  const adoptServerSave = (serverSave: SaveData) => {
    if (persistInFlightRef.current || pendingPayloadRef.current) {
      deferredAdoptRef.current = serverSave;
      return;
    }
    saveVersionRef.current = serverSave.version;
    setSave(serverSave);
    setSaveError("");
    if (serverSave.deck != null) {
      deckRef.current = serverSave.deck;
      setDeck(serverSave.deck);
    }
    // One-time migrations on first adopt: legacy local deck up to
    // the cloud, and the idle-reward timer starts NOW for legacy /
    // new saves (idleRewardAt 0) — never a giant back-pay for time
    // before this feature existed.
    if (serverSave.deck == null || serverSave.idleRewardAt === 0) {
      persistRef.current?.({
        ...stripSave(serverSave),
        deck: serverSave.deck ?? [...deckRef.current],
        idleRewardAt:
          serverSave.idleRewardAt === 0 ? Date.now() : serverSave.idleRewardAt,
      });
    }
  };

  // Auto-login (user-fixed 2026-12-18): the stored session restores
  // on open and the save loads by itself — no re-login. A failed
  // request (network blip, server restarting) must NEVER log the
  // player out: retry with backoff, then keep retrying every 5s
  // until it lands. Only a definitive auth rejection from the
  // server （登录已过期 / 账号不存在） clears the stored session.
  const saveQuery = useQuery({
    queryKey: ["save", session?.token],
    queryFn: () =>
      withTimeout(
        api.getSave({ token: session!.token }),
        12000,
        "读取存档超时，网络可能太慢",
      ),
    enabled: !!session,
    // The local save is the working copy (every change persists
    // through saveProgress); a focus/reconnect refetch must never
    // overwrite it with an older server snapshot and make progress
    // vanish on screen.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    refetchInterval: (query) =>
      query.state.status === "error" && !query.state.data ? 5000 : false,
  });
  useEffect(() => {
    if (!saveQuery.data) return;
    const serverSave = saveQuery.data.save;
    // Only adopt a snapshot newer than what we already acked (or the
    // first load): a same-version refetch must not clobber local
    // edits that have not persisted yet.
    if (!saveRef.current || serverSave.version > (saveVersionRef.current ?? -1)) {
      adoptServerSave(serverSave);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveQuery.data]);
  useEffect(() => {
    if (!saveQuery.error || !session) return;
    const message = saveQuery.error.message ?? "";
    if (message.includes("登录已过期") || message.includes("账号不存在")) {
      setSession(null);
      setSave(null);
      localStorage.removeItem(SESSION_KEY);
    } else if (!save) {
      setSaveError(`自动登录没连上服务器，正在自动重试，不用重新登录…（${message}）`);
    }
  }, [saveQuery.error, session, save]);

  const saveProgress = useMutation({
    mutationFn: async (args: { token: string; payload: SavePayload; baseVersion: number }) => {
      if (!args.token) throw new Error("未登录");
      return await api.saveProgress({
        token: args.token,
        save: args.payload,
        baseVersion: args.baseVersion,
      });
    },
    // A version conflict will never succeed on retry — resync instead.
    retry: (count, error) => count < 2 && !error.message.includes("存档冲突"),
    retryDelay: (attempt) => 1000 * 2 ** attempt,
    onError: (error) => {
      if (error.message.includes("存档冲突")) {
        // 存档防覆盖： our payload was based on a stale version and
        // the server refused it rather than冲掉 newer progress.
        // Drop anything queued on the same stale base and adopt the
        // freshest server save.
        pendingPayloadRef.current = null;
        deferredAdoptRef.current = null;
        const token = sessionRef.current?.token;
        if (token) {
          void api
            .getSave({ token })
            .then((fresh) => {
              persistInFlightRef.current = false;
              adoptServerSave(fresh.save);
              setSaveError("存档已在别处更新，已同步最新存档，刚才那一步请重做一次");
            })
            .catch(() => setSaveError(`存档同步失败：${error.message}`));
        }
        return;
      }
      setSaveError(`存档同步失败：${error.message}`);
    },
    onSuccess: (data) => {
      saveVersionRef.current = data.version;
      setSaveError("");
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    },
    onSettled: () => {
      persistInFlightRef.current = false;
      const pending = pendingPayloadRef.current;
      pendingPayloadRef.current = null;
      if (pending) {
        sendPersist(pending);
        return;
      }
      const deferred = deferredAdoptRef.current;
      deferredAdoptRef.current = null;
      if (deferred && deferred.version > (saveVersionRef.current ?? -1)) {
        adoptServerSave(deferred);
      }
    },
  });
  const saveProgressRef = useRef(saveProgress.mutate);
  saveProgressRef.current = saveProgress.mutate;
  // Serialized persist queue （存档串行）: one saveProgress in flight
  // at a time; changes made meanwhile coalesce into the newest
  // pending payload, sent with the freshly acked baseVersion. An
  // older request can therefore never land after a newer one.
  const sendPersist = (payload: SavePayload) => {
    persistInFlightRef.current = true;
    saveProgressRef.current({
      token: sessionRef.current?.token ?? "",
      payload,
      // baseVersion is required server-side: always send the last
      // acked version (0 for a fresh account's first save). If we
      // somehow have none, 0 makes the server answer with a
      // conflict and the onError path resyncs the freshest save
      // instead of overwriting it.
      baseVersion: saveVersionRef.current ?? saveRef.current?.version ?? 0,
    });
  };

  const persist = (next: SavePayload) => {
    // 钳制 first (user-fixed 2026-12-18): anything over its cap is
    // cut back to the cap, only the overflow is lost — the rest of
    // the progress saves as usual, locally and on the server.
    const clamped = clampSave(next);
    // 历史最高战力 only ever rises: every save write folds the new
    // total into the peak, so equipping a weaker weapon later never
    // lowers the recorded best.
    // 管理员测验号玩家001: currencies refill to cap on every write
    // (the server enforces the same), so spending never sticks.
    const topped: SavePayload =
      session?.username === ADMIN_USERNAME
        ? { ...clamped, coins: 99999999, fragments: 999999, crystalBalls: 999999, petCoins: 99999999, normalRanks: Array.from({ length: 24 }, () => 100) }
        : clamped;
    const withPeak: SavePayload = {
      ...topped,
      powerPeak: Math.min(
        99999999,
        Math.max(topped.powerPeak, computePower(topped).total),
      ),
    };
    setSave({
      ...withPeak,
      version: saveVersionRef.current ?? saveRef.current?.version ?? 0,
      updatedAt: new Date().toISOString(),
    });
    if (persistInFlightRef.current) {
      pendingPayloadRef.current = withPeak;
    } else {
      sendPersist(withPeak);
    }
  };
  persistRef.current = persist;
  saveRef.current = save;
  sessionRef.current = session;

  // Bumped on every fresh login / registration: the home hero plays
  // her magic-circle summon entrance for the new nonce (a restored
  // session on page reload does not replay it).
  const [summonNonce, setSummonNonce] = useState(0);

  const onAuthed = (token: string, username: string, serverSave: SaveData) => {
    const sess = { token, username };
    localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
    localStorage.setItem(USERNAME_KEY, username);
    sessionRef.current = sess;
    setSession(sess);
    adoptServerSave(serverSave);
    setScreen("hall");
    setSummonNonce((n) => n + 1);
    audio.unlock();
    if (settingsRef.current.music) audio.startMusic("menu");
  };

  const logout = useMutation({
    mutationFn: async () => {
      if (session) return await api.logout({ token: session.token });
      return { ok: true as const };
    },
    onError: () => {},
    onSettled: () => {
      localStorage.removeItem(SESSION_KEY);
      sessionRef.current = null;
      saveVersionRef.current = null;
      pendingPayloadRef.current = null;
      deferredAdoptRef.current = null;
      setSession(null);
      setSave(null);
      setScreen("hall");
      audio.stopMusic();
    },
  });

  const leaderboard = useQuery({
    queryKey: ["leaderboard", session?.token],
    queryFn: () => api.leaderboard({ token: session?.token }),
    enabled: !!session && screen === "hall",
  });

  const totalWaves = useMemo(() => (save ? totalWavesOf(save.progress) : 0), [save]);
  const totalScore = useMemo(() => (save ? totalScoreOf(save.progress) : 0), [save]);
  const towerMax = save
    ? effectiveTowerMax(
        TOWER_BASE_HP + (save.towerLevel - 1) * TOWER_HP_PER_LEVEL,
        save.lotteryLevels,
        gemStats(save.gems, save.gemSockets).towerHpPct,
        clothingStats(save.clothes, save.equippedClothes).towerHpPct,
      )
    : TOWER_BASE_HP;

  const openLevel = (lv: LevelDef) => {
    setLevel(lv);
    setScreen("deck");
  };

  // Spend fragments to raise one card's permanent rank (persisted to the
  // cloud save). Normal cards rank per star level (star 1-4, each
  // its own 1-100阶 track). Returns false when maxed or short.
  const rankUp = (kind: "skill" | "normal", id: number, star = 1): boolean => {
    if (!save) return false;
    const ranks =
      kind === "skill" ? save.skillRanks : normalizeNormalRankTracks(save.normalRanks);
    const idx = kind === "skill" ? id - 1 : normalRankIndex(id, star);
    const cur = ranks[idx] ?? 1;
    if (cur >= (kind === "skill" ? RANK_MAX : NORMAL_RANK_MAX)) return false;
    const cost =
      kind === "skill" ? skillRankUpCost(skillById(id), cur) : normalRankUpCost(cur);
    if (save.fragments < cost) return false;
    const nextRanks = ranks.map((r, i) => (i === idx ? cur + 1 : r));
    persist({
      ...stripSave(save),
      fragments: save.fragments - cost,
      ...(kind === "skill" ? { skillRanks: nextRanks } : { normalRanks: nextRanks }),
    });
    return true;
  };

  const startBattle = () => {
    setBattleWaves(buildWaves(level.id));
    audio.unlock();
    setScreen("battle");
  };

  // 每日副本 (user-fixed 2026-12-18): 3 runs a day, a 30-wave fight
  // scaled near the player's progress (highest cleared + 5, clamped
  // 5..65). Each run pays 宠物币 (full clear PET_DUNGEON_REWARD, a
  // loss the wave share, plus the Boss-kill bonus) and drops 8 pets
  // at high realms directly (魔将/魔王/魔尊/魔皇， gameData drop
  // table; a loss drops the wave share of 8). The run is counted on
  // finish, so backing out mid-fight does not consume one.
  const [dungeonLevel, setDungeonLevel] = useState(5);
  const startDungeon = () => {
    if (!save || dungeonRunsUsedToday(save) >= PET_DUNGEON_RUNS_PER_DAY) return;
    const highestCleared = save.progress.reduce(
      (max, entry) => (entry.waves >= WAVES_PER_LEVEL && entry.level > max ? entry.level : max),
      0,
    );
    const lv = Math.max(5, Math.min(65, highestCleared + 5));
    setDungeonLevel(lv);
    setBattleWaves(buildWaves(lv));
    audio.unlock();
    setScreen("dungeon");
  };
  const handleDungeonFinish = (r: BattleResult) => {
    const lv = LEVELS[dungeonLevel - 1]!;
    if (save) {
      const petCoinsGained =
        Math.floor((PET_DUNGEON_REWARD * r.wavesCleared) / WAVES_PER_LEVEL) +
        r.bossKills * PET_COIN_BOSS_KILL;
      // High-realm pet drops: 8 on a full clear, the wave share on a
      // loss. Drops past the 300 inventory cap auto-decompose into
      // pet coins so a full bag never eats the reward.
      const rolled = rollPetDungeonDrops(petDungeonDropCount(r.won, r.wavesCleared));
      const room = Math.max(0, PET_INVENTORY_MAX - save.pets.length);
      const stamp = Date.now().toString(36);
      const dungeonDrops: PetInstance[] = rolled.slice(0, room).map((drop, i) => ({
        uid: `pet-${stamp}-${i}-${Math.floor(Math.random() * 1e9).toString(36)}`,
        speciesId: drop.speciesId,
        realm: drop.realm,
        points: 0,
      }));
      const dungeonOverflowCoins = rolled
        .slice(room)
        .reduce((sum, drop) => sum + petDecomposeValue({ ...drop, points: 0 }), 0);
      const pets = [...save.pets, ...dungeonDrops];
      // Auto-fill empty formation slots with the best drops, same as
      // buying in the shop.
      const formationPetUids = [0, 1, 2].map((slot) => save.formationPetUids[slot] ?? null);
      const bestFirst = [...dungeonDrops].sort(
        (a, b) =>
          b.realm - a.realm ||
          petSpeciesById(b.speciesId).powerMax - petSpeciesById(a.speciesId).powerMax,
      );
      for (const pet of bestFirst) {
        const empty = formationPetUids.indexOf(null);
        if (empty < 0) break;
        formationPetUids[empty] = pet.uid;
      }
      const runsUsed = Math.min(
        PET_DUNGEON_RUNS_PER_DAY,
        dungeonRunsUsedToday(save) + 1,
      );
      persist({
        ...stripSave(save),
        coins: save.coins + r.coinsEarned,
        petCoins: save.petCoins + petCoinsGained + dungeonOverflowCoins,
        pets,
        formationPetUids,
        equippedPetUid: formationPetUids[0] ?? null,
        petDungeonDate: todayKey(),
        petDungeonCount: runsUsed,
        seenMonsters: Array.from(new Set([...save.seenMonsters, ...r.seenTypes])),
      });
      setResult({
        ...r,
        level: lv,
        difficulty: difficultyForLevel(lv.id),
        reward: 0,
        scoreGained: 0,
        fragmentsGained: 0,
        ballsGained: 0,
        petCoinsGained,
        dungeon: true,
        dungeonDrops,
        dungeonOverflowCoins,
        dungeonRunsLeft: PET_DUNGEON_RUNS_PER_DAY - runsUsed,
      });
    }
    setScreen("result");
    if (settingsRef.current.music) audio.startMusic("menu");
  };

  // 世界挑战 · 世界Boss (2026-12-24 redesign): one very strong
  // boss, one shared server HP bar. The boss is its own monster
  // （星渊魔君）: stationary on its throne at the right side,
  // bombarding the tower from range. A run is 90 seconds at fixed
  // level-200 growth scaling with the player's REAL tower HP
  // (same formula as a normal level — no training-camp invincible
  // tower); if the tower falls the run ends early and the damage
  // dealt still counts. The run's boss damage is reported to the
  // server, deducted from the shared bar and accumulated for the
  // cycle damage leaderboard. 3 runs a day, counted on finish
  // (server enforces the same cap). Backing out mid-fight costs
  // nothing and reports nothing.
  const startChallenge = () => {
    if (!save || challengeRunsUsedToday(save) >= CHALLENGE_RUNS_PER_DAY) return;
    setBattleWaves([["worldboss"]]);
    audio.unlock();
    setScreen("challenge");
  };
  const handleChallengeFinish = (r: BattleResult) => {
    const lv = LEVELS[WORLD_BOSS_LEVEL - 1]!;
    const runsUsed = save
      ? Math.min(CHALLENGE_RUNS_PER_DAY, challengeRunsUsedToday(save) + 1)
      : CHALLENGE_RUNS_PER_DAY;
    const finishWith = (
      base: SaveData | null,
      extra: Partial<ResultInfo>,
    ) => {
      if (base) {
        persist({
          ...stripSave(base),
          coins: base.coins + r.coinsEarned,
          challengeDate: todayKey(),
          challengeCount: runsUsed,
          seenMonsters: Array.from(new Set([...base.seenMonsters, ...r.seenTypes])),
        });
      }
      setResult({
        ...r,
        level: lv,
        difficulty: difficultyForLevel(lv.id),
        reward: 0,
        scoreGained: 0,
        fragmentsGained: 0,
        ballsGained: 0,
        petCoinsGained: 0,
        challenge: true,
        challengeDamage: r.bossDamage,
        challengeRunsLeft: CHALLENGE_RUNS_PER_DAY - runsUsed,
        ...extra,
      });
      setScreen("result");
      if (settingsRef.current.music) audio.startMusic("menu");
    };
    if (!save || !session) {
      finishWith(save, {});
      return;
    }
    // Report first: the server deducts the shared bar and may
    // settle the cycle (boss killed) paying rewards into the save
    // it returns; local run bookkeeping then persists on top of
    // that freshest save, so nothing overwrites the rewards.
    void api
      .worldBossReport({ token: session.token, damage: r.bossDamage })
      .then((res) => {
        adoptServerSave(res.save);
        void queryClient.invalidateQueries({ queryKey: ["worldBoss"] });
        finishWith(res.save, {
          challengeCounted: res.countedDamage,
          challengeMyTotal: res.state.myDamage,
          challengeRank: res.state.myRank,
          challengeHpRemaining: res.state.hpRemaining,
          challengeMaxHp: res.state.maxHp,
          challengeKilled: res.bossKilled,
        });
      })
      .catch((error: Error) => {
        finishWith(save, { challengeReportError: error.message });
      });
  };

  const handleFinish = (r: BattleResult) => {
    const difficulty = difficultyForLevel(level.id);
    const diff = DIFFICULTIES[difficulty];
    if (save) {
      const lotStats = lotteryStats(save.lotteryLevels);
      // Settlement (user rule, 2026-12-18): no star ratings — a full
      // 30-wave clear pays the FULL coin / fragment / crystal-ball
      // reward; a loss (tower down or timeout) pays the same reward
      // scaled by waves held / 30, held being based on the earliest
      // wave not fully killed. Kill coins are always paid in full.
      const reward = coinReward(r.won, r.wavesCleared, level.id, lotStats.coinGain);
      const fragmentsGained = Math.round(
        fragmentReward(r.won, r.wavesCleared, level.id) * (1 + lotStats.fragmentGain),
      );
      const ballsGained = crystalBallReward(r.won, r.wavesCleared, level.id);
      const petCoinsGained =
        petCoinReward(r.won, r.wavesCleared, level.id) + r.bossKills * PET_COIN_BOSS_KILL;
      const next: SavePayload = {
        ...stripSave(save),
        coins: save.coins + r.coinsEarned + reward,
        fragments: save.fragments + fragmentsGained,
        crystalBalls: save.crystalBalls + ballsGained,
        petCoins: save.petCoins + petCoinsGained,
        seenMonsters: Array.from(new Set([...save.seenMonsters, ...r.seenTypes])),
        // Idle rewards start when the first level is cleared: time
        // spent before any clear never converts into a lump sum.
        // Later clears keep the existing anchor.
        idleRewardAt:
          save.idleRewardAt === 0 ||
          (r.won && highestClearedLevel(save.progress) === 0)
            ? Date.now()
            : save.idleRewardAt,
      };
      // Progress is best-waves based now (no stars): any run — win or
      // lose — that holds more waves than the stored best raises the
      // record, and the leaderboard score grows by the difference.
      let scoreGained = 0;
      const prev = wavesAt(next.progress, level.id);
      if (r.wavesCleared > prev) {
        scoreGained = (r.wavesCleared - prev) * diff.scoreWeight;
        next.progress = [
          ...next.progress.filter((p) => p.level !== level.id),
          { level: level.id, waves: r.wavesCleared },
        ];
      }
      persist(next);
      setResult({ ...r, level, difficulty, reward, scoreGained, fragmentsGained, ballsGained, petCoinsGained });
    } else {
      setResult({ ...r, level, difficulty, reward: 0, scoreGained: 0, fragmentsGained: 0, ballsGained: 0, petCoinsGained: 0 });
    }
    setScreen("result");
    if (settingsRef.current.music) audio.startMusic("menu");
  };

  if (!session) {
    return (
      <LandscapeStage>
        <AuthScreen onAuthed={onAuthed} />
      </LandscapeStage>
    );
  }

  if (screen === "battle") {
    const diff = DIFFICULTIES[difficultyForLevel(level.id)];
    const scaling = levelScaling(level.id);
    return (
      <LandscapeStage>
        <div className="h-full w-full">
          <Suspense fallback={<BattleLoading />}>
          <BattleScreen
            level={level}
            difficultyLabel={diff.label}
            waves={battleWaves}
            mods={{
              hpMul: scaling.hpMul,
              dmgMul: scaling.dmgMul,
              coinMul: scaling.coinMul,
              spawnInterval: scaling.spawnInterval,
            }}
            deck={deck}
            weaponId={save?.equippedWeapon ?? 0}
            towerMax={towerMax}
            skillRanks={save?.skillRanks ?? Array.from({ length: 16 }, () => 1)}
            normalRanks={save?.normalRanks ?? Array.from({ length: 24 }, () => 1)}
            lotteryLevels={save?.lotteryLevels}
            gemStats={save ? gemStats(save.gems, save.gemSockets) : undefined}
            clothingStats={save ? clothingStats(save.clothes, save.equippedClothes) : undefined}
            specialGearOn={save ? save.specialGearOwned && save.specialGearOn : false}
            formation={save ? formationPets(save.pets, save.formationPetUids).map((e) => ({ pet: e.pet, scale: e.scale })) : []}
            onFinish={handleFinish}
            onExit={() => {
              setScreen("deck");
              if (settingsRef.current.music) audio.startMusic("menu");
            }}
          />
          </Suspense>
        </div>
      </LandscapeStage>
    );
  }

  if (screen === "dungeon") {
    const scaling = levelScaling(dungeonLevel);
    return (
      <LandscapeStage>
        <div className="h-full w-full">
          <Suspense fallback={<BattleLoading />}>
          <BattleScreen
            level={LEVELS[dungeonLevel - 1]!}
            difficultyLabel="每日副本"
            waves={battleWaves}
            mods={{
              hpMul: scaling.hpMul,
              dmgMul: scaling.dmgMul,
              coinMul: scaling.coinMul,
              spawnInterval: scaling.spawnInterval,
            }}
            deck={deck}
            weaponId={save?.equippedWeapon ?? 0}
            towerMax={towerMax}
            skillRanks={save?.skillRanks ?? Array.from({ length: 16 }, () => 1)}
            normalRanks={save?.normalRanks ?? Array.from({ length: 24 }, () => 1)}
            lotteryLevels={save?.lotteryLevels}
            gemStats={save ? gemStats(save.gems, save.gemSockets) : undefined}
            clothingStats={save ? clothingStats(save.clothes, save.equippedClothes) : undefined}
            specialGearOn={save ? save.specialGearOwned && save.specialGearOn : false}
            formation={save ? formationPets(save.pets, save.formationPetUids).map((e) => ({ pet: e.pet, scale: e.scale })) : []}
            onFinish={handleDungeonFinish}
            onExit={() => {
              setScreen("hall");
              if (settingsRef.current.music) audio.startMusic("menu");
            }}
          />
          </Suspense>
        </div>
      </LandscapeStage>
    );
  }

  if (screen === "challenge") {
    const scaling = levelScaling(WORLD_BOSS_LEVEL);
    return (
      <LandscapeStage>
        <div className="h-full w-full">
          <Suspense fallback={<BattleLoading />}>
          <BattleScreen
            level={LEVELS[WORLD_BOSS_LEVEL - 1]!}
            difficultyLabel="世界挑战"
            waves={battleWaves}
            mods={{
              hpMul: scaling.hpMul * WORLD_BOSS_HP_MUL,
              // 星渊魔君远程伤害单独校准（不套 200 关骨龙伤害）:
              // full tower survives 90s under pressure, new tower
              // falls partway with damage still counted.
              dmgMul: scaling.dmgMul * WORLD_BOSS_DMG_FACTOR,
              coinMul: 0,
              spawnInterval: scaling.spawnInterval,
            }}
            deck={deck}
            weaponId={save?.equippedWeapon ?? 0}
            towerMax={towerMax}
            skillRanks={save?.skillRanks ?? Array.from({ length: 16 }, () => 1)}
            normalRanks={save?.normalRanks ?? Array.from({ length: 24 }, () => 1)}
            lotteryLevels={save?.lotteryLevels}
            gemStats={save ? gemStats(save.gems, save.gemSockets) : undefined}
            clothingStats={save ? clothingStats(save.clothes, save.equippedClothes) : undefined}
            specialGearOn={save ? save.specialGearOwned && save.specialGearOn : false}
            formation={save ? formationPets(save.pets, save.formationPetUids).map((e) => ({ pet: e.pet, scale: e.scale })) : []}
            worldBossSeconds={WORLD_BOSS_SECONDS}
            onFinish={handleChallengeFinish}
            onExit={() => {
              setScreen("hall");
              if (settingsRef.current.music) audio.startMusic("menu");
            }}
          />
          </Suspense>
        </div>
      </LandscapeStage>
    );
  }

  if (screen === "training") {
    // Training camp: all 22 cards available against dummy targets.
    // It never calls handleFinish and never persists anything.
    return (
      <LandscapeStage>
        <div className="h-full w-full">
          <Suspense fallback={<BattleLoading />}>
          <BattleScreen
            training
            preloadDeck={deck}
            level={LEVELS[0]!}
            difficultyLabel="训练"
            waves={[]}
            mods={{ hpMul: 1, dmgMul: 1, coinMul: 1, spawnInterval: 1 }}
            deck={SKILL_CARDS.map((c) => c.id)}
            weaponId={save?.equippedWeapon ?? 0}
            towerMax={9999999 * COMBAT_SCALE}
            skillRanks={save?.skillRanks ?? Array.from({ length: 16 }, () => 1)}
            normalRanks={save?.normalRanks ?? Array.from({ length: 24 }, () => 1)}
            lotteryLevels={save?.lotteryLevels}
            gemStats={save ? gemStats(save.gems, save.gemSockets) : undefined}
            clothingStats={save ? clothingStats(save.clothes, save.equippedClothes) : undefined}
            formation={save ? formationPets(save.pets, save.formationPetUids).map((e) => ({ pet: e.pet, scale: e.scale })) : []}
            onFinish={() => {}}
            onExit={() => {
              setScreen("hall");
              if (settingsRef.current.music) audio.startMusic("menu");
            }}
          />
          </Suspense>
        </div>
      </LandscapeStage>
    );
  }

  return (
    <LandscapeStage>
    <div className="flex h-full flex-col overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      {screen === "result" && result ? (
        <ResultScreen
          result={result}
          onReplay={() => setScreen("deck")}
          onDungeonAgain={result.dungeon ? startDungeon : null}
          onChallengeAgain={result.challenge ? startChallenge : null}
          onNextLevel={
            !result.dungeon && result.won && result.level.id < 200 && save && anyCleared(save.progress, result.level.id)
              ? () => {
                  const next = LEVELS[result.level.id];
                  if (next) openLevel(next);
                }
              : null
          }
          onHall={() => setScreen("hall")}
        />
      ) : screen === "deck" ? (
        <DeckScreen
          level={level}
          progress={save?.progress ?? []}
          deck={deck}
          onToggleDeck={toggleDeckCard}
          weapon={weaponById(save?.equippedWeapon ?? 0)}
          towerMax={towerMax}
          skillRanks={save?.skillRanks ?? Array.from({ length: 16 }, () => 1)}
          fragments={save?.fragments ?? 0}
          lotteryLevels={save?.lotteryLevels}
          myPower={save ? computePower(save).total : 0}
          save={save}
          onPersist={persist}
          onRankUp={(id) => rankUp("skill", id)}
          onBack={() => setScreen("hall")}
          onStart={startBattle}
        />
      ) : (
        <HomeScreen
          username={session.username}
          token={session.token}
          summonNonce={summonNonce}
          save={save}
          totalWaves={totalWaves}
          totalScore={totalScore}
          onTraining={() => setScreen("training")}
          onStartDungeon={startDungeon}
          onStartChallenge={startChallenge}
          onReplaceSave={adoptServerSave}
          towerMax={towerMax}
          settings={settings}
          onToggleMusic={() => setSettings((v) => ({ ...v, music: !v.music }))}
          onToggleSound={() => setSettings((v) => ({ ...v, sound: !v.sound }))}
          onLogout={() => logout.mutate()}
          saveError={saveError}
          saveLoading={saveQuery.isPending}
          leaderboard={leaderboard}
          rangeIdx={rangeIdx}
          setRangeIdx={setRangeIdx}
          onOpenLevel={openLevel}
          onPersist={persist}
          deck={deck}
          onToggleDeck={toggleDeckCard}
          onRankUp={rankUp}
        />
      )}
    </div>
    </LandscapeStage>
  );
}

// ---------- Home （首页） ----------
// Landscape home (the stage guarantees a landscape area): 个人信息
// top-left is a small rectangle (176px column width, fixed h-9
// height, one compact row, avatar + name only) and is itself a
// button opening the 个人信息 panel; 世界频道 (world chat) is a
// small rectangle of the same h-9 single-row style pinned to the
// bottom-left, opening a chat panel above it. Between
// those two bars, tight against the screen's left edge, sits a
// vertical stack of three small square buttons — 排行榜 (opens
// the full leaderboard panel; the board is no longer rendered
// inline on the home screen), 商城 and 活动. 关卡入口 sits alone
// at the top-right. The hero portrait
// （月光精灵法师） is the center visual, and 图鉴 / 卡牌选择 /
// 训练营 run along the bottom center. Each entry opens its full
// panel as an overlay view. Only a genuinely narrow landscape
// window falls back to one scrolling column.

type LeaderboardData = ApiResponse<typeof api, "leaderboard">;

function nextLevelOf(save: SaveData): LevelDef {
  for (const lv of LEVELS) {
    if (isUnlocked(save.progress, lv.id) && !anyCleared(save.progress, lv.id)) return lv;
  }
  return LEVELS[LEVELS.length - 1]!;
}

function RankUpButton(props: {
  name: string;
  rank: number;
  // Rank cap for this card kind: skill cards 5阶， normal cards 100阶.
  maxRank?: number;
  cost: number | null;
  fragments: number;
  // 战力 this rank-up adds to the total (every card counts, deck or not).
  powerGain: number;
  onRankUp: () => boolean;
  onDone: (text: string) => void;
}) {
  // 战力涨幅飘字： on a successful rank-up, "+X 战力" floats up from
  // the button and fades (power-gain-float in theme.css). gainKey
  // re-mounts the span so repeat rank-ups replay the animation; the
  // gain value is snapshotted because props.powerGain moves on to
  // the next rank's gain as soon as the save updates.
  const [gain, setGain] = useState<{ key: number; value: number } | null>(null);
  useEffect(() => {
    if (!gain) return;
    const t = setTimeout(() => setGain(null), 1450);
    return () => clearTimeout(t);
  }, [gain]);
  if (props.rank >= (props.maxRank ?? RANK_MAX) || props.cost === null) {
    return (
      <div className="relative py-0.5 text-center text-[10px] font-bold text-amber-300">
        ✦ 已满阶
        {gain && (
          <span
            key={gain.key}
            aria-hidden
            className="power-gain-float pointer-events-none absolute left-1/2 top-0 z-10 whitespace-nowrap font-display text-xs font-bold text-[var(--accent-2)] drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
          >
            ⚔ +{formatPower(gain.value)} 战力
          </span>
        )}
      </div>
    );
  }
  const afford = props.fragments >= props.cost;
  return (
    <div className="relative">
      {gain && (
        <span
          key={gain.key}
          aria-hidden
          className="power-gain-float pointer-events-none absolute left-1/2 top-0 z-10 whitespace-nowrap font-display text-xs font-bold text-[var(--accent-2)] drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]"
        >
          ⚔ +{formatPower(gain.value)} 战力
        </span>
      )}
      <button
        type="button"
        disabled={!afford}
        aria-label={`给${props.name}升阶，需要 ${props.cost} 个卡牌碎片，战力加 ${formatPower(props.powerGain)}`}
        title={`升阶后总战力 +${formatPower(props.powerGain)}`}
        onClick={() => {
          if (props.onRankUp()) {
            setGain({ key: Date.now(), value: props.powerGain });
            props.onDone(`「${props.name}」升到 ${props.rank + 1} 阶，总战力 +${formatPower(props.powerGain)}`);
          }
        }}
        className={`w-full rounded-md py-1 text-[10px] font-bold leading-tight transition ${
          afford
            ? "bg-amber-400 text-amber-950 hover:brightness-110"
            : "bg-[var(--surface-2)] text-[var(--dim)]"
        }`}
      >
        升阶 · 🧩 {props.cost}
        {!afford && "（碎片不足）"}
      </button>
    </div>
  );
}

// Entry icons for the home buttons: the actual A 月光水晶风 artwork
// cropped from the user's selected style sheet (see the imports at
// the top of this file) — 商城 crystal cart and 活动 banner in the
// two square buttons, 图鉴 book and 卡牌选择 cards in the bottom bars.
function ShopIcon(props: { className?: string }) {
  return <CartoonIcon name="shop" className={props.className ?? "h-11 w-11"} />;
}

function ActivityIcon(props: { className?: string }) {
  return <CartoonIcon name="activity" className={props.className ?? "h-11 w-11"} />;
}

function CodexIcon() {
  return <CartoonIcon name="codex" className="h-6 w-6" />;
}

function DeckIcon() {
  return <CartoonIcon name="cards" className="h-6 w-6" />;
}

// ---------- 世界频道 (world channel, bottom-left of home) ----------
// Replaced the old system-tips 消息 bar (user-fixed 2026-12-18):
// the bottom-left bar shows the latest world message; tapping it
// opens the channel panel above the bar — read the latest 50
// messages from all players and post your own (1-120 chars, one
// per 2 seconds server-side). Polls every 4s while open, 15s for
// the bar preview while closed.
function WorldChat(props: { token: string; username: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();
  const chat = useQuery({
    queryKey: ["worldChat", props.token],
    queryFn: () => api.worldChatList({ token: props.token }),
    refetchInterval: open ? 4000 : 15000,
  });
  const messages = chat.data?.messages ?? [];
  const latest = messages[messages.length - 1];
  const post = useMutation({
    mutationFn: (body: string) => api.worldChatPost({ token: props.token, body }),
    onSuccess: () => {
      setDraft("");
      setError("");
      void queryClient.invalidateQueries({ queryKey: ["worldChat", props.token] });
    },
    onError: (e) => setError(e instanceof Error ? e.message : "发送失败，请重试"),
  });
  // Keep the newest message in view while the panel is open.
  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, messages.length]);
  const send = (raw?: string) => {
    const body = (raw ?? draft).trim();
    if (!body) {
      setError("先写点什么再发送");
      return;
    }
    if (!post.isPending) post.mutate(body);
  };
  const timeLabel = (iso: string) => {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  return (
    <div className="relative">
      {open && (
        <section
          aria-label="世界频道"
          // The panel stays horizontal with the landscape game; typing
          // happens on the in-game landscape keyboard (gameKeyboard.tsx),
          // never the portrait system keyboard.
          className="gothic-panel absolute bottom-[calc(100%+8px)] left-0 z-40 flex h-[min(340px,88cqh)] w-[min(420px,92cqw)] flex-col p-3"
        >
          <div className="flex items-center gap-2">
            <h3 className="font-display text-sm font-bold">🌍 世界频道</h3>
            <span className="text-[11px] text-[var(--dim)]">全服玩家都能看到</span>
            <button
              type="button"
              aria-label="关闭世界频道"
              onClick={() => setOpen(false)}
              className="ml-auto rounded-md bg-[var(--surface-2)] px-2 py-1 text-xs font-bold text-[var(--dim)] transition hover:text-white"
            >
              ✕ 关闭
            </button>
          </div>
          <div
            ref={listRef}
            aria-label="世界频道消息列表"
            className="slim-scroll mt-2 min-h-0 flex-1 overflow-y-auto rounded-lg bg-black/25 px-2.5 py-2"
          >
            {chat.isPending ? (
              <p className="text-xs text-[var(--dim)]">正在读取世界频道…</p>
            ) : messages.length === 0 ? (
              <p className="text-xs text-[var(--dim)]">世界频道还没有消息，发第一条吧。</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {messages.map((m) => (
                  <li key={m.id} className="text-xs leading-snug">
                    <span className="mr-1 text-[10px] text-[var(--dim)]">{timeLabel(m.createdAt)}</span>
                    <span
                      className={`font-bold ${m.isMe ? "text-[var(--accent-2)]" : "text-sky-200"}`}
                    >
                      {m.username}
                      {m.username === ADMIN_USERNAME && (
                        <span className="ml-1 rounded bg-[var(--accent)] px-1 py-px text-[9px] font-bold text-white">
                          管理员
                        </span>
                      )}
                      ：
                    </span>
                    <span className="break-words">{m.body}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {error && (
            <p role="alert" className="mt-1.5 text-[11px] text-red-300">
              {error}
            </p>
          )}
          <div className="mt-2 flex items-center gap-1.5">
            <GameTextField
              config={{
                id: "world-chat",
                label: "世界频道消息输入框",
                value: draft,
                placeholder: `以 ${props.username} 的身份说点什么…`,
                maxLength: FIELDS.worldChatPost.body.maxLength,
                mode: "zh",
                submitLabel: "发送",
                onChange: setDraft,
                onSubmit: (value) => send(value),
              }}
              className="min-w-0 flex-1 rounded-lg border-[3px] border-[#241133] bg-[var(--surface-2)] px-2.5 py-1.5 text-sm text-white"
            />
            <button
              type="button"
              aria-label="发送世界频道消息"
              disabled={post.isPending}
              onClick={() => send()}
              className="shrink-0 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-60"
            >
              {post.isPending ? "发送中…" : "发送"}
            </button>
          </div>
        </section>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-label={
          latest
            ? `打开世界频道，最新消息 ${latest.username}：${latest.body}`
            : "打开世界频道，暂无消息"
        }
        onClick={() => setOpen((v) => !v)}
        className="gothic-panel flex h-10 w-full items-center gap-2 px-2.5 text-left transition hover:border-[var(--accent)]"
      >
        <span className="flex shrink-0 items-center gap-1 font-display text-xs font-bold">
          🌍 世界频道
        </span>
        <span className="min-w-0 flex-1 truncate text-[11px] text-[var(--dim)]">
          {latest ? `${latest.username}：${latest.body}` : "暂无消息，来聊聊"}
        </span>
      </button>
    </div>
  );
}

function HomeScreen(props: {
  username: string;
  token: string;
  summonNonce: number;
  save: SaveData | null;
  totalWaves: number;
  totalScore: number;
  onTraining: () => void;
  onStartDungeon: () => void;
  onStartChallenge: () => void;
  onReplaceSave: (next: SaveData) => void;
  towerMax: number;
  settings: { sound: boolean; music: boolean };
  onToggleMusic: () => void;
  onToggleSound: () => void;
  onLogout: () => void;
  saveError: string;
  saveLoading: boolean;
  leaderboard: { data: LeaderboardData | undefined; isPending: boolean; error: Error | null };
  rangeIdx: number;
  setRangeIdx: (i: number) => void;
  onOpenLevel: (lv: LevelDef) => void;
  onPersist: (next: SavePayload) => void;
  deck: number[];
  onToggleDeck: (id: number) => void;
  onRankUp: (kind: "skill" | "normal", id: number, star?: number) => boolean;
}) {
  const [view, setView] = useState<HomeView>("home");
  // 宠物币说明弹窗（user-fixed 2026-12-18): the explanation block
  // that used to sit at the top of the pet page now opens only
  // when the 宠物币 chip in the pet-page header is tapped.
  const [showPetCoinInfo, setShowPetCoinInfo] = useState(false);
  const save = props.save;
  const next = save ? nextLevelOf(save) : LEVELS[0]!;
  const claimableCount = save
    ? ACTIVITIES.filter((a) => anyCleared(save.progress, a.level) && !save.activitiesClaimed.includes(a.level)).length
    : 0;
  const clearedCount = save ? LEVELS.filter((lv) => anyCleared(save.progress, lv.id)).length : 0;
  const power = save ? computePower(save) : null;

  const VIEW_TITLES: Record<Exclude<HomeView, "home">, string> = {
    levels: "⚔️ 关卡选择（200 关）",
    shop: "🛒 武器商店 · 高塔升级",
    codex: "📖 图鉴",
    activity: "🎁 活动奖励",
    rank: "🏆 守塔排行榜",
    deck: "🃏 卡牌选择 · 升阶",
    profile: "👤 个人信息",
    lottery: "🎰 抽奖加成（30 项）",
    pets: "🐾 宠物 · 宠物商店",
    gems: "💎 武器核心 · 宝石",
    clothes: "👗 衣服 · 世界挑战 · 拍卖行",
  };

  if (view !== "home") {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center gap-2 px-3 pt-3">
          <button
            type="button"
            onClick={() => setView("home")}
            className="rounded-lg bg-[var(--surface)] px-3 py-2 text-sm text-[var(--dim)] transition hover:text-white"
          >
            ← 返回首页
          </button>
          <h2 className="font-display text-lg font-bold">{VIEW_TITLES[view]}</h2>
          {view === "lottery" && save && (
            <span className="ml-auto rounded-lg bg-black/30 px-2.5 py-1.5 text-xs">
              🔮 水晶球 <b className="text-[var(--accent-2)]">{save.crystalBalls}</b>
              <span className="mx-1.5 text-[var(--dim)]">·</span>
              🪙 金币 <b className="text-[var(--accent-2)]">{save.coins}</b>
            </span>
          )}
          {view === "pets" && save && (
            <span className="ml-auto flex items-center rounded-lg bg-black/30 px-2.5 py-1.5 text-xs">
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`宠物币 ${save.petCoins} 个，点击查看宠物币说明`}
                title="点击查看宠物币说明"
                onClick={() => setShowPetCoinInfo(true)}
                className="min-h-0 rounded px-0.5 transition hover:bg-white/10"
              >
                🐾 宠物币 <b className="text-[var(--accent-2)]">{save.petCoins}</b>{" "}
                <span aria-hidden className="text-[var(--dim)]">ⓘ</span>
              </button>
              <span className="mx-1.5 text-[var(--dim)]">·</span>
              <span>
                宠物战力 <b className="text-[var(--accent-2)]">{formatPower(petPower(save.pets, save.formationPetUids))}</b>
                <span className="text-[var(--dim)]"> / {formatPower(POWER_CAPS.pet)}</span>
              </span>
            </span>
          )}
          {view === "deck" && save && (
            <span className="ml-auto rounded-lg bg-black/30 px-2.5 py-1.5 text-xs">
              🧩 卡牌碎片 <b className="text-[var(--accent-2)]">{save.fragments}</b>
            </span>
          )}
          {view === "gems" && save && (
            <span className="ml-auto rounded-lg bg-black/30 px-2.5 py-1.5 text-xs">
              🪙 金币 <b className="text-[var(--accent-2)]">{save.coins}</b>
              <span className="mx-1.5 text-[var(--dim)]">·</span>
              宝石战力 <b className="text-[var(--accent-2)]">{formatPower(gemPower(save.gems, save.gemSockets))}</b>
              <span className="text-[var(--dim)]"> / {formatPower(POWER_CAPS.gems)}</span>
            </span>
          )}
          {view === "clothes" && save && (
            <span className="ml-auto rounded-lg bg-black/30 px-2.5 py-1.5 text-xs">
              🪙 金币 <b className="text-[var(--accent-2)]">{save.coins}</b>
              <span className="mx-1.5 text-[var(--dim)]">·</span>
              衣服战力 <b className="text-[var(--accent-2)]">{formatPower(clothingPower(save.clothes, save.equippedClothes))}</b>
              <span className="text-[var(--dim)]"> / {formatPower(POWER_CAPS.clothing)}</span>
            </span>
          )}
        </div>
        <div className="slim-scroll mx-auto min-h-0 w-full max-w-5xl flex-1 overflow-y-auto px-3 pb-5">
          {view === "levels" && save && (
            <LevelsPanel save={save} rangeIdx={props.rangeIdx} setRangeIdx={props.setRangeIdx} onOpenLevel={props.onOpenLevel} onPersist={props.onPersist} />
          )}
          {view === "shop" && save && <ShopPanel save={save} onChange={props.onPersist} />}
          {view === "codex" && save && <CodexPanel save={save} />}
          {view === "profile" && save && (
            <ProfilePanel
              username={props.username}
              save={save}
              totalWaves={props.totalWaves}
              totalScore={props.totalScore}
              myRank={props.leaderboard.data?.myRank ?? null}
              settings={props.settings}
              onToggleMusic={props.onToggleMusic}
              onToggleSound={props.onToggleSound}
              onLogout={props.onLogout}
              onPersist={props.onPersist}
              leaderboard={props.leaderboard.data}
            />
          )}
          {view === "activity" && save && <ActivityPanel save={save} onChange={props.onPersist} />}
          {view === "lottery" && save && <LotteryPanel save={save} onChange={props.onPersist} />}
          {view === "pets" && save && (
            <PetPanel save={save} onChange={props.onPersist} onStartDungeon={props.onStartDungeon} />
          )}
          {view === "gems" && save && <GemPanel save={save} onChange={props.onPersist} />}
          {view === "clothes" && save && (
            <ClothingPanel
              token={props.token}
              save={save}
              onChange={props.onPersist}
              onReplaceSave={props.onReplaceSave}
              onStartChallenge={props.onStartChallenge}
            />
          )}
          {view === "rank" && <RankPanel leaderboard={props.leaderboard} />}
          {view === "deck" && save && (
            <DeckPanel save={save} deck={props.deck} onToggleDeck={props.onToggleDeck} onRankUp={props.onRankUp} />
          )}
          {!save && <p className="mt-4 text-sm text-[var(--dim)]">正在读取云端存档…</p>}
        </div>
        {view === "pets" && save && showPetCoinInfo && (
          <PetCoinInfoModal save={save} onClose={() => setShowPetCoinInfo(false)} />
        )}
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <CartoonSky className="absolute inset-0 h-full w-full" />
      <div className="slim-scroll relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2 [&>*]:shrink-0 @min-[640px]:grid @min-[640px]:grid-cols-[160px_minmax(0,1fr)_268px] @min-[640px]:grid-rows-[minmax(0,1fr)_auto] @min-[640px]:overflow-hidden @min-[640px]:p-2">
                <div className="flex min-h-0 flex-col gap-2 @min-[640px]:col-start-1 @min-[640px]:row-span-2">
{/* 个人信息 — top-left: small rectangle (176px column width),
            avatar + name + 总战力. The whole bar is a button: tapping
            it opens the 个人信息 panel (战力分项， 闯关波数， 卡牌图鉴）. */}
        <div className="relative">
          <button
            type="button"
            aria-label={`打开个人信息：${props.username}，总战力 ${power ? formatPower(power.total) : "读取中"}，查看战力分项与闯关波数`}
            title="个人信息：总战力 · 战力分项 · 闯关波数 · 设置"
            onClick={() => setView("profile")}
            className="gothic-panel flex h-11 w-full items-center gap-1.5 px-2 text-left transition hover:border-[var(--accent)]"
          >
            <CartoonIcon name="profile" className="h-7 w-7 shrink-0" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-display text-xs font-bold leading-tight">
                {props.username}
                {props.username === ADMIN_USERNAME && (
                  <span className="ml-1 rounded bg-red-500 px-1 py-px text-[9px] font-bold text-white">管理员</span>
                )}
              </span>
              <span className="truncate font-display text-[11px] font-bold leading-tight text-[var(--accent-2)]">
                ⚔ 总战力{" "}
                {power ? (
                  <span key={power.total} className="power-pop">
                    {formatPowerShort(power.total)}
                  </span>
                ) : (
                  "…"
                )}
              </span>
            </span>
            <span aria-hidden className="shrink-0 text-xs text-[var(--dim)]">›</span>
          </button>
          {props.saveError && (
            <p role="alert" className="absolute left-0 top-full z-10 mt-1 w-full rounded-md bg-red-950/90 px-2 py-1 text-[11px] text-red-200 shadow-lg">
              {props.saveError}
            </p>
          )}
        </div>

        {/* 左侧竖排小按钮 — 排行榜 / 商城 / 活动： three small square
            icon buttons (h-14 w-14) stacked vertically in the left
            column, between 个人信息 (top) and 世界频道 (bottom), flush
            against the screen's left edge (items-start). The
            leaderboard is no longer shown inline on the home
            screen; its button opens the full 排行榜 panel. */}
        <div className="flex min-h-0 flex-1 flex-col items-start gap-1.5 py-0.5">
          <button
            type="button"
            aria-label={
              props.leaderboard.data?.myRank
                ? `打开排行榜：你现在第 ${props.leaderboard.data.myRank} 名`
                : "打开排行榜"
            }
            title="排行榜：守塔分数排名"
            onClick={() => setView("rank")}
            className="gothic-panel relative flex min-h-0 w-14 max-h-14 flex-1 flex-col items-center justify-center gap-0 transition hover:border-[var(--accent)]"
          >
            <CartoonIcon name="rank" className="h-7 w-7 shrink-0" />
            <span className="font-display text-[10px] font-bold leading-tight">排行榜</span>
            {props.leaderboard.data?.myRank ? (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-bold text-white">
                {props.leaderboard.data.myRank}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            aria-label="打开商城：武器商店与高塔升级"
            title="商城：武器商店 · 高塔升级"
            onClick={() => setView("shop")}
            className="gothic-panel flex min-h-0 w-14 max-h-14 flex-1 flex-col items-center justify-center gap-0 transition hover:border-[var(--accent)]"
          >
            <ShopIcon className="h-7 w-7 shrink-0" />
            <span className="font-display text-[10px] font-bold leading-tight">商城</span>
          </button>
          <button
            type="button"
            aria-label={claimableCount > 0 ? `打开活动：活动奖励，${claimableCount} 个可领取` : "打开活动：活动奖励"}
            title="活动：通关指定关卡领武器与金币"
            onClick={() => setView("activity")}
            className="gothic-panel relative flex min-h-0 w-14 max-h-14 flex-1 flex-col items-center justify-center gap-0 transition hover:border-[var(--accent)]"
          >
            <ActivityIcon className="h-7 w-7 shrink-0" />
            <span className="font-display text-[10px] font-bold leading-tight">活动</span>
            {claimableCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                {claimableCount}
              </span>
            )}
          </button>
        </div>

        {/* 世界频道 — bottom-left (replaced the old 消息 tips bar,
            user-fixed 2026-12-18): latest world message preview,
            tap to open the channel panel and chat. */}
        <WorldChat token={props.token} username={props.username} />
        </div>

{/* Center: hero portrait (主角 月光精灵法师） as the visual center + bottom entries */}
        <div className="flex min-h-0 flex-col items-center justify-between gap-2 py-1 @min-[640px]:col-start-2">
          <div className="flex w-full min-h-0 flex-col items-center justify-center @min-[640px]:flex-1">
            {/* Frameless hero: no border / backdrop / nameplate — just
                the portrait and its idle animation. Height is capped
                in cqh (stage height), never vh: inside the rotated
                stage vh sees the portrait phone height and oversizes
                her into the bottom buttons (2026-12-18 首页做坏
                report). Shifted left in the center column so the
                full figure — hair crown, staff, both feet — sits
                inside the stage with slack on every side. */}
            <div className="relative min-h-0 -translate-x-8 translate-y-2 overflow-visible @min-[640px]:h-full @min-[640px]:max-h-[min(68cqh,340px)] @min-[640px]:-translate-x-14 @min-[640px]:translate-y-2">
              <HeroElf
                summonNonce={props.summonNonce}
                className="mx-auto h-40 drop-shadow-[0_6px_18px_rgba(56,189,248,0.35)] @min-[640px]:h-full"
              />
            </div>
          </div>
          {/* Bottom entry bar: 图鉴 / 卡牌选择 / 训练营 / 宠物 / 抽奖
              in one row under the center+right columns only. The
              left column spans both rows, so 世界频道 stays flush
              at the bottom-left level with this row instead of
              being pushed up by it (user report 2026-12-18). */}
        </div>

                <div className="flex min-h-0 flex-col gap-2 @min-[640px]:col-start-3">
{/* 关卡入口 — top-right */}
        <section aria-label="关卡入口" className="gothic-panel shrink-0 p-2.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold">
              <CartoonIcon name="levels" className="h-7 w-7" />
              关卡入口
            </h3>
            <span className="text-[11px] text-[var(--dim)]">已通关 {clearedCount}/200</span>
          </div>
          <p className="mt-1 text-xs leading-snug text-[var(--dim)]">
            1–30 关普通、31–65 关困难、66–200 关噩梦，越往后奖励和分数权重越高。
          </p>
          {power && (
            <p className="mt-1.5 truncate text-xs leading-snug">
              第 {next.id} 关推荐战力{" "}
              <b className="text-[var(--accent-2)]">{formatPowerShort(recommendedPower(next.id))}</b>
              <span className="text-[var(--dim)]"> · 我的战力 {formatPowerShort(power.total)}</span>
              {power.total < recommendedPower(next.id) && (
                <span className="mt-0.5 block truncate font-bold text-orange-300" role="status">
                  ⚠️ 战力不足，还差 {formatPowerShort(recommendedPower(next.id) - power.total)}，建议先升阶/换武器
                </span>
              )}
            </p>
          )}
          <div className="mt-2 flex gap-1.5">
            <button
              type="button"
              onClick={() => props.onOpenLevel(next)}
              className="min-w-0 flex-1 whitespace-nowrap rounded-lg bg-[var(--accent)] py-2 text-sm font-bold text-white transition hover:brightness-110"
            >
              进入第 {next.id} 关
            </button>
            <button
              type="button"
              onClick={() => setView("levels")}
              className="min-w-0 flex-1 whitespace-nowrap rounded-lg bg-[var(--surface-2)] py-2 text-sm font-bold transition hover:text-[var(--accent-2)]"
            >
              全部关卡
            </button>
          </div>
        </section>

        {/* 武器核心入口 — right column under 关卡入口 (抽奖入口已挪到
            左侧竖排按钮，2026-12-18): 15 个宝石孔（攻击/控制/生存
            各 5），抽宝石镶嵌，计入战力宝石分项（上限 50 万）。 */}
        <button
          type="button"
          aria-label={
            save
              ? `打开武器核心：15个宝石孔攻击控制生存各5个，已镶 ${socketedGems(save.gems, save.gemSockets).length} 颗，宝石战力 ${formatPower(gemPower(save.gems, save.gemSockets))}，上限 ${formatPower(POWER_CAPS.gems)}，金币 ${save.coins}，${GEM_DRAW_PRICE} 金币抽 1 颗宝石`
              : "打开武器核心"
          }
          title="武器核心：抽宝石镶嵌，8 品质白绿蓝紫橙金红彩虹，冷却缩减/控制时长/吸血都在宝石里"
          onClick={() => setView("gems")}
          className="gothic-panel flex h-12 shrink-0 items-center gap-2 px-2 py-1 text-left transition hover:border-[var(--accent)]"
        >
          <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center text-lg">💎</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="shrink-0 whitespace-nowrap font-display text-[13px] font-bold leading-tight">武器核心</span>
              <span className="min-w-0 truncate text-right text-[10px] leading-tight text-[var(--dim)]">
                🪙{save ? save.coins : "…"}·{GEM_DRAW_PRICE}/抽
              </span>
            </span>
            <span className="block truncate text-[10px] leading-tight">
              💎 宝石战力{" "}
              <b className="text-[var(--accent-2)]">
                {save ? formatPowerShort(gemPower(save.gems, save.gemSockets)) : "…"}
              </b>
              <span className="text-[var(--dim)]"> / {formatPowerShort(POWER_CAPS.gems)}</span>
              {save && socketedGems(save.gems, save.gemSockets).length < GEM_SOCKET_COUNT && (
                <span className="ml-1 rounded bg-red-500 px-1 py-px text-[9px] font-bold text-white">
                  已镶 {socketedGems(save.gems, save.gemSockets).length}/15
                </span>
              )}
            </span>
          </span>
          <span aria-hidden className="shrink-0 text-xs text-[var(--dim)]">›</span>
        </button>

        {/* 衣服入口 — right column under 武器核心 (2026-12-18):
            6 部位（王冠/上衣/裤子/鞋子/斗篷/饰品）不按套装、不分
            品质只分 1-5 级，金币购买 + 世界挑战排行榜前三得特殊衣服 + 拍卖行交易，
            计入战力衣服分项（上限 150 万）。 */}
        <button
          type="button"
          aria-label={
            save
              ? `打开衣服：王冠上衣裤子鞋子斗篷饰品6个部位，已穿 ${equippedClothes(save.clothes, save.equippedClothes).length} 件，衣服战力 ${formatPower(clothingPower(save.clothes, save.equippedClothes))}，上限 ${formatPower(POWER_CAPS.clothing)}，金币 ${save.coins}，世界挑战今日还剩 ${CHALLENGE_RUNS_PER_DAY - challengeRunsUsedToday(save)} 次`
              : "打开衣服"
          }
          title="衣服：6 部位 1-5 级，金币买、世界挑战前三得特殊衣服、拍卖行拍，穿上战斗全生效"
          onClick={() => setView("clothes")}
          className="gothic-panel flex h-12 shrink-0 items-center gap-2 px-2 py-1 text-left transition hover:border-[var(--accent)]"
        >
          <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center text-lg">👗</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="shrink-0 whitespace-nowrap font-display text-[13px] font-bold leading-tight">衣服</span>
              <span className="min-w-0 truncate text-right text-[10px] leading-tight text-[var(--dim)]">
                🪙{save ? save.coins : "…"} · 挑战剩
                {save ? CHALLENGE_RUNS_PER_DAY - challengeRunsUsedToday(save) : "…"}次
              </span>
            </span>
            <span className="block truncate text-[10px] leading-tight">
              👗 衣服战力{" "}
              <b className="text-[var(--accent-2)]">
                {save ? formatPowerShort(clothingPower(save.clothes, save.equippedClothes)) : "…"}
              </b>
              <span className="text-[var(--dim)]"> / {formatPowerShort(POWER_CAPS.clothing)}</span>
              {save && equippedClothes(save.clothes, save.equippedClothes).length < 6 && (
                <span className="ml-1 rounded bg-red-500 px-1 py-px text-[9px] font-bold text-white">
                  已穿 {equippedClothes(save.clothes, save.equippedClothes).length}/6
                </span>
              )}
            </span>
          </span>
          <span aria-hidden className="shrink-0 text-xs text-[var(--dim)]">›</span>
        </button>

                </div>
          <div className="flex shrink-0 flex-wrap items-center justify-center gap-1.5 @min-[640px]:col-start-2 @min-[640px]:col-span-2 @min-[640px]:flex-nowrap">
            <button
              type="button"
              aria-label="打开图鉴：怪物与卡牌图鉴"
              title="图鉴：怪物与卡牌图鉴"
              onClick={() => setView("codex")}
              className="gothic-panel flex h-10 shrink-0 items-center justify-center gap-1.5 px-2.5 transition hover:border-[var(--accent)]"
            >
              <CodexIcon />
              <span className="whitespace-nowrap font-display text-xs font-bold">图鉴</span>
            </button>
            <button
              type="button"
              aria-label="打开卡牌选择：选择卡组与升阶"
              title="卡牌选择：选择卡组 · 升阶"
              onClick={() => setView("deck")}
              className="gothic-panel flex h-10 shrink-0 items-center justify-center gap-1.5 px-2.5 transition hover:border-[var(--accent)]"
            >
              <DeckIcon />
              <span className="whitespace-nowrap font-display text-xs font-bold">卡牌选择</span>
            </button>
            <button
              type="button"
              aria-label="进入训练营：练习战场看全部卡牌特效"
              title="训练营：木桩练习场，高级/传说 16 张 + 普通卡 6 张 × 1-4 星全星级随便试，不计存档"
              onClick={() => props.onTraining()}
              className="gothic-panel flex h-10 shrink-0 items-center justify-center gap-1.5 px-2.5 transition hover:border-[var(--accent)]"
            >
              <CartoonIcon name="training" className="h-6 w-6" />
              <span className="whitespace-nowrap font-display text-xs font-bold">训练营</span>
            </button>
                    <button
            type="button"
            aria-label={
              save
                ? `打开宠物：宠物商店与我的宠物，宠物币 ${save.petCoins} 个，已有宠物 ${save.pets.length} 只，宠物战力 ${formatPower(petPower(save.pets, save.formationPetUids))}`
                : "打开宠物"
            }
            title="宠物：宠物商店 · 吞噬升境界 · 阵法上阵"
            onClick={() => setView("pets")}
            className="gothic-panel relative flex h-10 shrink-0 items-center justify-center gap-1.5 px-2.5 transition hover:border-[var(--accent)]"
          >
            <CartoonIcon name="pet" className="h-6 w-6 shrink-0" />
            <span className="whitespace-nowrap font-display text-xs font-bold">宠物</span>
            {save && save.pets.length === 0 && save.petCoins >= 10 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                !
              </span>
            )}
          </button>
          <button
            type="button"
            aria-label={
              save
                ? `打开抽奖加成：30项永久加成，抽奖战力 ${formatPower(lotteryPower(save.lotteryLevels))}，上限 ${formatPower(POWER_CAPS.lottery)}，魔法水晶球 ${save.crystalBalls} 个，1 球抽 1 次`
                : "打开抽奖加成"
            }
            title="抽奖加成：30项加成（红5金7紫8蓝6白4），战斗全生效，计入战力"
            onClick={() => setView("lottery")}
            className="gothic-panel relative flex h-10 shrink-0 items-center justify-center gap-1.5 px-2.5 transition hover:border-[var(--accent)]"
          >
            <CartoonIcon name="lottery" className="h-6 w-6 shrink-0" />
            <span className="whitespace-nowrap font-display text-xs font-bold">抽奖</span>
            {save && save.crystalBalls > 0 && lotteryRemaining(save.lotteryLevels) > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                {Math.min(save.crystalBalls, lotteryRemaining(save.lotteryLevels))}
              </span>
            )}
          </button>
          </div>
      </div>
    </div>
  );
}

// ---------- Profile panel （个人信息， from the top-left bar) ----------
// Shows the account itself, the player's 闯关波数 record (total waves
// held, levels cleared, best level, leaderboard score / rank), the
// 卡牌图鉴 counts (16 skill + 8 normal cards, plus the monster codex
// count), resources, and the sound / music / logout controls.

function ProfilePanel(props: {
  username: string;
  save: SaveData;
  totalWaves: number;
  totalScore: number;
  myRank: number | null;
  settings: { sound: boolean; music: boolean };
  onToggleMusic: () => void;
  onToggleSound: () => void;
  onLogout: () => void;
  onPersist: (next: SavePayload) => void;
  leaderboard: LeaderboardData | undefined;
}) {
  const { save } = props;
  const [milestoneNotice, setMilestoneNotice] = useState("");
  const clearedCount = LEVELS.filter((lv) => anyCleared(save.progress, lv.id)).length;
  const highestCleared = save.progress.reduce(
    (max, p) => (p.waves >= WAVES_PER_LEVEL && p.level > max ? p.level : max),
    0,
  );
  const weapon = weaponById(save.equippedWeapon);
  const skillAtRank = (r: number) => save.skillRanks.filter((x) => x >= r).length;
  const normalAtRank = (r: number) => save.normalRanks.filter((x) => x >= r).length;
  const power = computePower(save);
  const powerRows: { label: string; note: string; value: number; cap: number; locked?: boolean }[] = [
    { label: "🃏 普通卡", note: "6 张全算", value: power.normalCards, cap: POWER_CAPS.normalCards },
    { label: "✨ 高级卡", note: "8 张全算，不管带不带", value: power.advancedCards, cap: POWER_CAPS.advancedCards },
    { label: "👑 传说卡", note: "8 张全算，不管带不带", value: power.legendaryCards, cap: POWER_CAPS.legendaryCards },
    { label: "🪄 武器", note: `当前装备 ${weapon.name}`, value: power.weapon, cap: POWER_CAPS.weapon },
    {
      label: "👗 衣服",
      note: `6 部位已穿 ${equippedClothes(save.clothes, save.equippedClothes).length} 件 · 1-5 级`,
      value: power.clothing,
      cap: POWER_CAPS.clothing,
    },
    { label: "🎰 抽奖加成", note: `30 项加成 · 已抽 ${save.lotteryDraws} 次`, value: power.lottery, cap: POWER_CAPS.lottery },
    {
      label: "🐾 宠物（含阵法）",
      note: "阵法三只 100%/70%/40%",
      value: power.pet,
      cap: POWER_CAPS.pet,
    },
    {
      label: "💎 武器核心宝石",
      note: `15 孔已镶 ${socketedGems(save.gems, save.gemSockets).length} 颗 · 已抽 ${save.gemDraws} 次`,
      value: power.gems,
      cap: POWER_CAPS.gems,
    },
  ];

  const stats: { label: string; value: string }[] = [
    { label: "累计守住波数", value: `${props.totalWaves} 波` },
    { label: "已通关关卡", value: `${clearedCount} / 200 关` },
    { label: "最高通关关卡", value: highestCleared > 0 ? `第 ${highestCleared} 关` : "尚未通关" },
    { label: "排行榜分数", value: `${props.totalScore} 分` },
    { label: "排行榜名次", value: props.myRank ? `第 ${props.myRank} 名` : "暂未上榜" },
    { label: "高塔等级", value: `${save.towerLevel} 级` },
  ];

  return (
    <section aria-label="个人信息" className="mt-3 flex flex-col gap-3">
      <div className="gothic-panel flex items-center gap-3 p-3">
        <CartoonIcon name="profile" className="h-14 w-14 shrink-0" />
        <div className="min-w-0">
          <div className="truncate font-display text-lg font-bold">
            {props.username}
            {props.username === ADMIN_USERNAME && (
              <span className="ml-1.5 rounded bg-red-500 px-1.5 py-0.5 align-middle text-[10px] font-bold text-white">
                管理员测验号 · 货币拉满 · 不上排行榜
              </span>
            )}
          </div>
          <div className="text-xs text-[var(--dim)]">
            月光精灵法师 · 当前武器 {weapon.icon} {weapon.name}（伤害 {formatCombatNumber(weapon.dmg * COMBAT_SCALE)}）
          </div>
          <div className="mt-0.5 text-xs">
            金币 <b className="text-[var(--accent-2)]">{save.coins}</b>
            <span className="mx-1.5 text-[var(--dim)]">·</span>
            魔法水晶球 <b className="text-[var(--accent-2)]">🔮 {save.crystalBalls}</b>
            <span className="mx-1.5 text-[var(--dim)]">·</span>
            卡牌碎片 <b className="text-[var(--accent-2)]">🧩 {save.fragments}</b>
            <span className="mx-1.5 text-[var(--dim)]">·</span>
            宠物币 <b className="text-[var(--accent-2)]">🐾 {save.petCoins}</b>
            <span className="mx-1.5 text-[var(--dim)]">·</span>
            已拥有武器 <b className="text-[var(--accent-2)]">{save.weapons.length} / {WEAPONS.length}</b>
          </div>
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h3 className="font-display text-base font-bold">⚔️ 总战力</h3>
          <span key={power.total} className="power-pop font-display text-2xl font-bold text-[var(--accent-2)]">
            {formatPower(power.total)}
          </span>
          <span className="text-xs text-[var(--dim)]">
            / 满配 {formatPower(power.maxTotal)}（{((power.total / power.maxTotal) * 100).toFixed(1)}%）
          </span>
        </div>
        <p className="mt-0.5 text-xs text-[var(--dim)]">
          16 张高级 / 传说卡 + 6 张普通卡的阶位全部计入，不管本局带不带；武器按当前装备计，抽奖加成按 30 项等级计，宠物按阵法三只计（100%/70%/40%，合计上限 270 万），武器核心宝石按镶嵌的 15 颗品质计（上限 50 万），衣服按穿上的 6 件等级计（上限 150 万，6 件 5 级正好满）。
        </p>
        {(() => {
          const peak = Math.max(save.powerPeak, power.total);
          const next = nextLevelOf(save);
          const rec = recommendedPower(next.id);
          const top = props.leaderboard?.powerEntries[0];
          const myPowerRank = props.leaderboard?.myPowerRank ?? null;
          const totalPlayers = props.leaderboard?.totalPlayers ?? 0;
          const beatPct =
            myPowerRank && totalPlayers > 1
              ? Math.round(((totalPlayers - myPowerRank) / (totalPlayers - 1)) * 100)
              : null;
          const compare: { label: string; value: string; sub: string }[] = [
            {
              label: "🏔️ 历史最高战力",
              value: formatPower(peak),
              sub:
                power.total >= peak
                  ? "当前就是历史最高 🎉"
                  : `当前距历史最高还差 ${formatPower(peak - power.total)}`,
            },
            {
              label: `⚔️ 第 ${next.id} 关推荐`,
              value: formatPower(rec),
              sub:
                power.total >= rec
                  ? `已达标，超出 ${formatPower(power.total - rec)}`
                  : `⚠️ 还差 ${formatPower(rec - power.total)}`,
            },
            {
              label: "👑 满配战力",
              value: formatPower(power.maxTotal),
              sub: `已达成 ${((power.total / power.maxTotal) * 100).toFixed(1)}%，还差 ${formatPower(power.maxTotal - power.total)}`,
            },
            {
              label: "🏆 排行榜第一名",
              value: top ? formatPower(top.power) : "—",
              sub: top
                ? top.isMe
                  ? "你就是第一名 👑"
                  : `距第一名还差 ${formatPower(Math.max(0, top.power - power.total))}${
                      myPowerRank ? ` · 你第 ${myPowerRank} 名` : ""
                    }${beatPct !== null ? ` · 超过约 ${beatPct}% 玩家` : ""}`
                : "暂无排行数据",
            },
          ];
          return (
            <div className="mt-2 grid grid-cols-2 gap-2 @min-[640px]:grid-cols-4">
              {compare.map((c) => (
                <div key={c.label} className="gothic-panel px-3 py-2.5">
                  <div className="text-[11px] text-[var(--dim)]">{c.label}</div>
                  <div className="mt-0.5 font-display text-base font-bold text-[var(--accent-2)]">{c.value}</div>
                  <div className="text-[11px] leading-snug text-[var(--dim)]">{c.sub}</div>
                </div>
              ))}
            </div>
          );
        })()}
        <h4 className="mt-3 font-display text-sm font-bold">🧩 战力构成</h4>
        <div className="mt-2 grid grid-cols-1 gap-2 @min-[640px]:grid-cols-2">
          {powerRows.map((row) => (
            <div key={row.label} className={`gothic-panel px-3 py-2.5 ${row.locked ? "opacity-60" : ""}`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-sm font-bold">
                  {row.label}
                  <span className="ml-1.5 text-[11px] font-normal text-[var(--dim)]">{row.note}</span>
                </span>
                <span className="shrink-0 text-xs">
                  <b className="text-[var(--accent-2)]">{formatPower(row.value)}</b>
                  <span className="text-[var(--dim)]">
                    {" "}
                    / {formatPower(row.cap)}
                    {power.total > 0 && row.value > 0 && ` · 占 ${((row.value / power.total) * 100).toFixed(1)}%`}
                  </span>
                </span>
              </div>
              <div
                className="mt-1.5 h-2 overflow-hidden rounded-full bg-black/40"
                role="progressbar"
                aria-label={`${row.label}战力 ${formatPower(row.value)}，上限 ${formatPower(row.cap)}`}
                aria-valuenow={row.value}
                aria-valuemin={0}
                aria-valuemax={row.cap}
              >
                <div
                  className={`h-full rounded-full ${row.locked ? "bg-[var(--dim)]" : "bg-[var(--accent-2)]"}`}
                  style={{ width: `${Math.min(100, (row.value / row.cap) * 100)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <details className="gothic-panel mt-2 px-3 py-2.5">
          <summary className="cursor-pointer font-display text-sm font-bold">
            📋 构成明细：22 张卡逐张战力 + 当前武器 + 抽奖加成 + 上阵宠物 + 宝石
          </summary>
          <div className="mt-2 grid grid-cols-1 gap-x-4 gap-y-3 @min-[640px]:grid-cols-2">
            {(
              [
                {
                  title: `👑 传说卡（8 张全算）· 小计 ${formatPower(power.legendaryCards)}`,
                  rows: SKILL_CARDS.filter((c) => c.tier === "传说").map((c) => {
                    const rank = save.skillRanks[c.id - 1] ?? 1;
                    return { key: `s${c.id}`, name: `${c.icon} ${c.name}`, rank, value: skillCardPower(c, rank), max: skillCardPower(c, RANK_MAX) };
                  }),
                },
                {
                  title: `✨ 高级卡（8 张全算）· 小计 ${formatPower(power.advancedCards)}`,
                  rows: SKILL_CARDS.filter((c) => c.tier === "高级").map((c) => {
                    const rank = save.skillRanks[c.id - 1] ?? 1;
                    return { key: `s${c.id}`, name: `${c.icon} ${c.name}`, rank, value: skillCardPower(c, rank), max: skillCardPower(c, RANK_MAX) };
                  }),
                },
                {
                  title: `🃏 普通卡（6 张全算）· 小计 ${formatPower(power.normalCards)}`,
                  rows: NORMAL_CARDS.map((c) => {
                    const tracks = Array.from({ length: NORMAL_STAR_MAX }, (_, i) =>
                      normalRankOf(save.normalRanks, c.id, i + 1),
                    );
                    return {
                      key: `n${c.id}`,
                      name: `${c.icon} ${c.name}`,
                      rank: Math.max(...tracks),
                      rankLabel: `四星 ${tracks.map((t) => `${t}阶`).join("/")}`,
                      value: tracks.reduce((sum, t) => sum + normalCardPower(t), 0),
                      max: normalCardPower(NORMAL_RANK_MAX) * NORMAL_STAR_MAX,
                    };
                  }),
                },
                {
                  title: `🐾 宠物阵法（三只上阵，战力 100%/70%/40%，上限 ${formatPower(POWER_CAPS.pet)}）· 小计 ${formatPower(power.pet)}`,
                  rows: [0, 1, 2].map((slot) => {
                    const entry = formationPets(save.pets, save.formationPetUids).find((e) => e.slot === slot);
                    const scale = FORMATION_SLOT_SCALES[slot] ?? 0;
                    if (!entry) {
                      return {
                        key: `pet-slot-${slot}`,
                        name: `🐾 ${FORMATION_SLOT_NAMES[slot]}（${Math.round(scale * 100)}%）· 空位`,
                        rank: null as number | null,
                        realmLabel: "未上阵",
                        value: 0,
                        max: Math.round(2_000_000 * scale),
                      };
                    }
                    const species = petSpeciesById(entry.pet.speciesId);
                    return {
                      key: `pet-slot-${slot}`,
                      name: `${species.icon} ${species.name}（${species.quality} · ${FORMATION_SLOT_NAMES[slot]} ${Math.round(scale * 100)}%）`,
                      rank: null as number | null,
                      realmLabel: PET_REALMS[entry.pet.realm],
                      value: Math.round(petInstancePower(entry.pet) * scale),
                      max: Math.round(species.powerMax * scale),
                    };
                  }),
                },
                {
                  title: `🪄 武器（当前装备）· 小计 ${formatPower(power.weapon)}`,
                  rows: [
                    {
                      key: "weapon",
                      name: `${weapon.icon} ${weapon.name}`,
                      rank: null as number | null,
                      value: power.weapon,
                      max: POWER_CAPS.weapon,
                    },
                  ],
                },
              ] as const
            ).map((group) => (
              <div key={group.title}>
                <div className="text-xs font-bold text-[var(--dim)]">{group.title}</div>
                <ul className="mt-1 divide-y divide-[var(--border)]">
                  {group.rows.map((r) => (
                    <li key={r.key} className="flex items-baseline gap-2 py-1 text-xs">
                      <span className="min-w-0 flex-1 truncate">{r.name}</span>
                      {r.rank !== null && (
                        <span className="shrink-0 text-[var(--dim)]">
                          {"rankLabel" in r && r.rankLabel ? r.rankLabel : RANK_NAMES[r.rank - 1]}
                        </span>
                      )}
                      {"realmLabel" in r && r.realmLabel && (
                        <span className="shrink-0 text-[var(--dim)]">{r.realmLabel}境界</span>
                      )}
                      <span className="shrink-0">
                        <b className="text-[var(--accent-2)]">{formatPower(r.value)}</b>
                        <span className="text-[var(--dim)]"> / {formatPower(r.max)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-[var(--dim)]">
            抽奖加成小计 {formatPower(power.lottery)} / {formatPower(POWER_CAPS.lottery)}
            （已获得 {save.lotteryLevels.filter((lv) => lv > 0).length} / 30 项，去首页左侧抽奖里逐项看等级与效果）；
            武器核心宝石小计 {formatPower(power.gems)} / {formatPower(POWER_CAPS.gems)}
            （已镶 {socketedGems(save.gems, save.gemSockets).length}/15 颗，去首页右侧武器核心抽宝石镶嵌）；
            衣服小计 {formatPower(power.clothing)} / {formatPower(POWER_CAPS.clothing)}
            （已穿 {equippedClothes(save.clothes, save.equippedClothes).length}/6 件，去首页右侧衣服里金币买、打世界挑战或上拍卖行拍）。
            宠物含阵法上限{" "}
            {formatPower(POWER_CAPS.pet)}，阵法三只按 100% / 70% / 40% 计入，合计封顶。
          </p>
        </details>

        <h4 className="mt-3 font-display text-sm font-bold">
          🏅 战力里程碑
          {claimableMilestones(power.total, save.powerMilestonesClaimed).length > 0 && (
            <span className="ml-1.5 rounded bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {claimableMilestones(power.total, save.powerMilestonesClaimed).length} 个可领取
            </span>
          )}
        </h4>
        {milestoneNotice && (
          <p role="status" className="mt-1.5 rounded-lg bg-[var(--surface)] px-3 py-2 text-sm text-[var(--accent-2)]">
            {milestoneNotice}
          </p>
        )}
        <div className="mt-2 grid grid-cols-1 gap-2 @min-[640px]:grid-cols-2">
          {POWER_MILESTONES.map((m) => {
            const claimed = save.powerMilestonesClaimed.includes(m.power);
            const reached = power.total >= m.power;
            return (
              <div
                key={m.power}
                className={`gothic-panel flex items-center gap-2 px-3 py-2 ${!reached && !claimed ? "opacity-60" : ""}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="font-display text-sm font-bold">
                    ⚔ {formatPower(m.power)}
                    {m.power === power.maxTotal && <span className="ml-1 text-[11px] text-[var(--accent-2)]">满配</span>}
                  </div>
                  <div className="text-[11px] text-[var(--dim)]">
                    奖励 金币 {formatPower(m.coins)} · 卡牌碎片 🧩 {formatPower(m.fragments)}
                    {!reached && !claimed && ` · 还差 ${formatPower(m.power - power.total)} 战力`}
                  </div>
                </div>
                {claimed ? (
                  <span className="shrink-0 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-bold text-emerald-100">
                    ✔ 已领取
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!reached}
                    aria-label={`领取战力 ${formatPower(m.power)} 里程碑奖励：金币 ${m.coins}，卡牌碎片 ${m.fragments}`}
                    onClick={() => {
                      props.onPersist({
                        ...stripSave(save),
                        coins: save.coins + m.coins,
                        fragments: save.fragments + m.fragments,
                        powerMilestonesClaimed: [...save.powerMilestonesClaimed, m.power],
                      });
                      setMilestoneNotice(
                        `已领取战力 ${formatPower(m.power)} 里程碑：金币 +${formatPower(m.coins)}，卡牌碎片 +${formatPower(m.fragments)}`,
                      );
                    }}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      reached
                        ? "bg-[var(--accent)] text-white hover:brightness-110"
                        : "bg-[var(--surface-2)] text-[var(--dim)]"
                    }`}
                  >
                    {reached ? "领取" : "未达成"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="font-display text-base font-bold">🌊 闯关波数</h3>
        <div className="mt-2 grid grid-cols-2 gap-2 @min-[640px]:grid-cols-3">
          {stats.map((s) => (
            <div key={s.label} className="gothic-panel px-3 py-2.5">
              <div className="text-[11px] text-[var(--dim)]">{s.label}</div>
              <div className="mt-0.5 font-display text-base font-bold">{s.value}</div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="font-display text-base font-bold">🃏 卡牌图鉴个数</h3>
        <div className="mt-2 grid grid-cols-2 gap-2 @min-[640px]:grid-cols-4">
          <div className="gothic-panel px-3 py-2.5">
            <div className="text-[11px] text-[var(--dim)]">卡牌图鉴总数</div>
            <div className="mt-0.5 font-display text-base font-bold">
              {SKILL_CARDS.length + NORMAL_CARDS.length} 张
            </div>
          </div>
          <div className="gothic-panel px-3 py-2.5">
            <div className="text-[11px] text-[var(--dim)]">高级 / 传说卡</div>
            <div className="mt-0.5 font-display text-base font-bold">{SKILL_CARDS.length} 张</div>
            <div className="text-[11px] text-[var(--dim)]">其中五阶 {skillAtRank(5)} 张 · 三阶以上 {skillAtRank(3)} 张</div>
          </div>
          <div className="gothic-panel px-3 py-2.5">
            <div className="text-[11px] text-[var(--dim)]">普通卡</div>
            <div className="mt-0.5 font-display text-base font-bold">{NORMAL_CARDS.length} 张</div>
            <div className="text-[11px] text-[var(--dim)]">四星阶位共 24 条 · 100阶满阶 {normalAtRank(NORMAL_RANK_MAX)} 条 · 50阶以上 {normalAtRank(50)} 条</div>
          </div>
          <div className="gothic-panel px-3 py-2.5">
            <div className="text-[11px] text-[var(--dim)]">怪物图鉴</div>
            <div className="mt-0.5 font-display text-base font-bold">
              {save.seenMonsters.length} / {Object.keys(MONSTER_TYPES).length} 只
            </div>
          </div>
        </div>
      </div>

      <div className="gothic-panel flex flex-wrap items-center gap-2 p-3">
        <span className="font-display text-sm font-bold">设置</span>
        <button
          type="button"
          aria-pressed={props.settings.music}
          aria-label={`音乐${props.settings.music ? "已开启" : "已关闭"}，点击切换`}
          onClick={props.onToggleMusic}
          className="rounded-lg bg-[var(--surface-2)] px-3 py-2 text-sm transition hover:text-white"
        >
          🎵 音乐 {props.settings.music ? "开" : "关"}
        </button>
        <button
          type="button"
          aria-pressed={props.settings.sound}
          aria-label={`音效${props.settings.sound ? "已开启" : "已关闭"}，点击切换`}
          onClick={props.onToggleSound}
          className="rounded-lg bg-[var(--surface-2)] px-3 py-2 text-sm transition hover:text-white"
        >
          🔊 音效 {props.settings.sound ? "开" : "关"}
        </button>
        <button
          type="button"
          onClick={props.onLogout}
          className="ml-auto rounded-lg bg-red-950/70 px-3 py-2 text-sm font-bold text-red-200 transition hover:bg-red-900/70"
        >
          退出登录
        </button>
      </div>
    </section>
  );
}

// ---------- Pet panel （宠物 · 宠物商店， from the home left stack) ----------
// 7 species in 3 qualities （星尘小蝙蝠/史莱姆， 月光独角兽/精灵龙，
// 永恒古龙/凤凰/麒麟） bought with 宠物币 (battle-settlement special
// currency). Realms 恶魔→魔将→魔王→魔尊→魔皇→魔神 rise by swallowing
// same-realm pets: 10 points per realm, one pet = 1 + its banked
// points, 10% crit +5, 1% direct realm-up (gameData swallowPet).
// Formation pets cast together in battle from the
// pet button; the one formation fields three pets at 100%/70%/40%
// power + skill scale, capped at the 2,700,000 slot. Battle shows
// only the first pet; slots 2/3 trigger together with it.
// 「我的宠物」three columns (user-fixed 2026-12-18): owned pets in a
// scrolling list on the left, the selected pet's model in the
// middle with realm + progress above it, info intro (stats, skill,
// formation, swallow, decompose) on the right.

// 宠物币说明弹窗： the explanation block that used to head the pet
// page (宠物币来源 / 阵法 / 境界吞噬 rules), now shown only when the
// 宠物币 chip in the pet-page header is tapped (user-fixed
// 2026-12-18). Backdrop tap, ✕, 知道了 and Esc all close it.
function PetCoinInfoModal(props: { save: SaveData; onClose: () => void }) {
  const { save } = props;
  const power = petPower(save.pets, save.formationPetUids);
  const formation = formationPets(save.pets, save.formationPetUids);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props]);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3"
      onClick={props.onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="宠物币说明"
        className="gothic-panel slim-scroll max-h-full w-full max-w-2xl overflow-y-auto p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <CartoonIcon name="pet" className="h-14 w-14 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="font-display text-base font-bold">
              🐾 宠物币 <span className="text-[var(--accent-2)]">{save.petCoins}</span>
            </div>
            <div className="mt-0.5 text-xs text-[var(--dim)]">
              宠物战力 {formatPower(power)} / {formatPower(POWER_CAPS.pet)}
              （阵法上三只，战力 100% / 70% / 40% 递减，三只合计上限 {formatPower(POWER_CAPS.pet)}）
            </div>
          </div>
          <button
            type="button"
            aria-label="关闭宠物币说明"
            onClick={props.onClose}
            className="shrink-0 rounded-lg bg-black/30 px-2.5 py-1.5 text-sm text-[var(--dim)] transition hover:text-white"
          >
            ✕
          </button>
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
          宠物币是宠物商店的特殊货币，来源：通关结算（普通 +20 / 困难 +30 / 噩梦 +50，失败按波数比例）、击杀
          Boss 每只 +{PET_COIN_BOSS_KILL}、活动奖励、每日副本、挂机、分解宠物。每天打满约{" "}
          {PET_DUNGEON_REWARD * PET_DUNGEON_RUNS_PER_DAY + PET_IDLE_CAP + 20} 币：每日副本{" "}
          {PET_DUNGEON_REWARD}×{PET_DUNGEON_RUNS_PER_DAY} + 挂机 {PET_IDLE_CAP} + 通关 1 关 20。
          每日副本每天 {PET_DUNGEON_RUNS_PER_DAY} 次，每把通关直接掉 {PET_DUNGEON_DROPS_PER_RUN}{" "}
          只高境界宠物（魔将 55% / 魔王 32% / 魔尊 11% / 魔皇 2%，种类随机，失败按守住波数比例掉），是升境界的主要来源。
          {formation.length > 0
            ? `阵法已上阵 ${formation.length}/3 只：${formation.map((e) => `${FORMATION_SLOT_NAMES[e.slot]} ${PET_REALMS[e.pet.realm]}·${petSpeciesById(e.pet.speciesId).name}（${Math.round(e.scale * 100)}%）`).join("、")}。战斗只显示一号位那只，二三号位只给战力和技能效果，随一号位一起触发：点右下宠物按钮三只技能一起放（平A命中攒充能，100 次命中攒 1 次，最多攒 4 次）。`
            : "阵法还没有宠物，买宠物后自动上阵到空位，战斗里能放宠物技能。"}
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
          境界：恶魔 → 魔将 → 魔王 → 魔尊 → 魔皇 → 魔神。升境界靠吞噬同境界宠物（品质不同也可以吞，只看境界）：满 10 点升一境，吞 1 只 +1 点再加上被吞宠物已有的点数，10% 概率暴击额外 +5 点，1% 概率直接升境界。境界越高技能越强、战力越高。
        </p>
        <button
          type="button"
          onClick={props.onClose}
          className="mt-4 w-full rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-bold text-white transition hover:brightness-110"
        >
          知道了
        </button>
      </div>
    </div>
  );
}

function PetPanel(props: {
  save: SaveData;
  onChange: (next: SavePayload) => void;
  onStartDungeon: () => void;
}) {
  const { save } = props;
  const [tab, setTab] = useState<"shop" | "mine">(save.pets.length === 0 ? "shop" : "mine");
  const [filter, setFilter] = useState<PetQuality | "全部">("全部");
  const [selectedUid, setSelectedUid] = useState<string | null>(save.formationPetUids[0] ?? null);
  const [confirmFoodUid, setConfirmFoodUid] = useState<string | null>(null);
  const [confirmBatch, setConfirmBatch] = useState(false);
  const [confirmDecompose, setConfirmDecompose] = useState(false);
  const [notice, setNotice] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  // 挂机计时第一次打开宠物页自动开始（之后离线也照样攒，上限 24）。
  useEffect(() => {
    if (save.petIdleAt === 0) {
      props.onChange({ ...stripSave(save), petIdleAt: Date.now() });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const idleCoins = idlePetCoins(save.petIdleAt, nowMs);
  const dungeonRunsUsed = dungeonRunsUsedToday(save);
  const dungeonRunsLeft = PET_DUNGEON_RUNS_PER_DAY - dungeonRunsUsed;

  const claimIdle = () => {
    // Recompute at click time; the anchor only advances by the
    // whole 30-minute blocks paid out, so the sub-30-minute
    // remainder keeps accruing （零头保留）. Past the cap, over-cap
    // time does not accrue （满后不再累计）.
    const claim = idlePetClaim(save.petIdleAt, Date.now());
    if (claim.coins <= 0) return;
    props.onChange({
      ...stripSave(save),
      petCoins: save.petCoins + claim.coins,
      petIdleAt: claim.nextAnchor,
    });
    setNotice(
      `领取挂机宠物币 +${claim.coins}，余额 ${save.petCoins + claim.coins} 个。挂机每 30 分钟攒 1 个、上限 ${PET_IDLE_CAP} 个；不足 30 分钟的零头已保留继续攒` +
        (claim.capped ? "；这次已攒满，满后的离线时间不再累计，记得早点回来领。" : "。"),
    );
  };

  const decompose = (pet: PetInstance) => {
    const species = petSpeciesById(pet.speciesId);
    const value = petDecomposeValue(pet);
    const pets = save.pets.filter((x) => x.uid !== pet.uid);
    const wasSlot = save.formationPetUids.indexOf(pet.uid);
    const formationPetUids = save.formationPetUids.map((uid) => (uid === pet.uid ? null : uid));
    props.onChange({
      ...stripSave(save),
      pets,
      formationPetUids,
      equippedPetUid: formationPetUids[0] ?? null,
      petCoins: save.petCoins + value,
    });
    setConfirmDecompose(false);
    setSelectedUid(formationPetUids[0] ?? null);
    setNotice(
      `分解了${PET_REALMS[pet.realm]}·${species.name}，返还 ${value} 宠物币，余额 ${save.petCoins + value} 个` +
        (wasSlot >= 0 ? `。它原本在阵法${FORMATION_SLOT_NAMES[wasSlot]}，该位置已空。` : ""),
    );
  };
  const power = petPower(save.pets, save.formationPetUids);
  const formation = formationPets(save.pets, save.formationPetUids);
  const slotOf = (uid: string) => save.formationPetUids.indexOf(uid);

  const newUid = () =>
    `pet-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;

  const buy = (speciesId: number, count: number) => {
    const species = petSpeciesById(speciesId);
    const cost = petPrice(species) * count;
    if (save.petCoins < cost) {
      setNotice(`宠物币不够：买 ${count} 只${species.name}需要 ${cost} 宠物币，你有 ${save.petCoins} 个。打关卡结算能得宠物币（通关普通 20 / 困难 30 / 噩梦 50）。`);
      return;
    }
    if (save.pets.length + count > PET_INVENTORY_MAX) {
      setNotice(`宠物栏满了（上限 ${PET_INVENTORY_MAX} 只），先吞噬掉一些再买。`);
      return;
    }
    const bought: PetInstance[] = Array.from({ length: count }, () => ({
      uid: newUid(),
      speciesId,
      realm: 0,
      points: 0,
    }));
    const pets = [...save.pets, ...bought];
    // Auto-fill empty formation slots with the new pets, in order.
    const formationPetUids = [0, 1, 2].map((slot) => save.formationPetUids[slot] ?? null);
    let filled = 0;
    for (const pet of bought) {
      const empty = formationPetUids.indexOf(null);
      if (empty < 0) break;
      formationPetUids[empty] = pet.uid;
      filled += 1;
    }
    props.onChange({
      ...stripSave(save),
      petCoins: save.petCoins - cost,
      pets,
      formationPetUids,
      equippedPetUid: formationPetUids[0] ?? null,
    });
    setSelectedUid(bought[0]!.uid);
    setNotice(
      `买下 ${count} 只${species.quality}·${species.name}（恶魔境界），花了 ${cost} 宠物币，剩余 ${save.petCoins - cost} 个` +
        (filled > 0
          ? `，其中 ${filled} 只已自动上阵到阵法空位。战斗里点右下宠物按钮，三只技能一起放。`
          : "。阵法已满，去「我的宠物」可以换阵或吞噬升境界。"),
    );
  };

  const setSlot = (pet: PetInstance, slot: number) => {
    const species = petSpeciesById(pet.speciesId);
    const formationPetUids = [0, 1, 2].map((i) => {
      if (i === slot) return pet.uid;
      const uid = save.formationPetUids[i] ?? null;
      return uid === pet.uid ? null : uid;
    });
    props.onChange({
      ...stripSave(save),
      formationPetUids,
      equippedPetUid: formationPetUids[0] ?? null,
    });
    setSelectedUid(pet.uid);
    const scale = FORMATION_SLOT_SCALES[slot] ?? 0;
    setNotice(
      `${PET_REALMS[pet.realm]}·${species.name} 已上阵阵法${FORMATION_SLOT_NAMES[slot]}（${Math.round(scale * 100)}%）：战力计 ${formatPower(Math.round(petInstancePower(pet) * scale))}，技能「${species.skillName}」按 ${Math.round(scale * 100)}% 效果随一号位一起触发${slot === 0 ? "，战斗里站在主角旁边显示" : "（战斗里不单独显示）"}。`,
    );
  };

  const leaveFormation = (pet: PetInstance) => {
    const species = petSpeciesById(pet.speciesId);
    const formationPetUids = save.formationPetUids.map((uid) => (uid === pet.uid ? null : uid));
    props.onChange({
      ...stripSave(save),
      formationPetUids,
      equippedPetUid: formationPetUids[0] ?? null,
    });
    setNotice(`${species.name} 已下阵，阵法该位置空出来了，可以换别的宠物上。`);
  };

  const swallowOne = (target: PetInstance, food: PetInstance) => {
    const result = swallowPet(target, food);
    if (!result) {
      setNotice("已经是魔神境界，吞不下去了。");
      return;
    }
    const species = petSpeciesById(target.speciesId);
    const foodSpecies = petSpeciesById(food.speciesId);
    const pets = save.pets
      .filter((pet) => pet.uid !== food.uid)
      .map((pet) =>
        pet.uid === target.uid ? { ...pet, realm: result.realm, points: result.points } : pet,
      );
    const foodSlot = save.formationPetUids.indexOf(food.uid);
    const formationPetUids = save.formationPetUids.map((uid) => (uid === food.uid ? null : uid));
    const gainPower = petPower(pets, formationPetUids) - power;
    props.onChange({
      ...stripSave(save),
      pets,
      formationPetUids,
      equippedPetUid: formationPetUids[0] ?? null,
    });
    setConfirmFoodUid(null);
    const head =
      result.kind === "direct"
        ? `🎉 1% 直接升境界！${species.name}吞掉${foodSpecies.name}，直接升到${PET_REALMS[result.realm]}境界`
        : result.kind === "crit"
          ? `💥 暴击！${species.name}吞掉${foodSpecies.name}，+${result.gain} 点（含暴击额外 +5）`
          : `${species.name}吞掉${foodSpecies.name}，+${result.gain} 点（1 + 被吞的 ${food.points} 点）`;
    setNotice(
      `${head}，现在是${PET_REALMS[result.realm]}境界` +
        (result.realm >= PET_REALM_MAX
          ? "，已达魔神满境界"
          : ` · ${result.points}/${PET_POINTS_PER_REALM} 点，距${PET_REALMS[result.realm + 1]}还差 ${PET_POINTS_PER_REALM - result.points} 点`) +
        (gainPower > 0 ? `，宠物战力 +${formatPower(gainPower)}` : "") +
        (foodSlot >= 0 ? `。被吞的宠物原本在阵法${FORMATION_SLOT_NAMES[foodSlot]}，该位置已空，记得补一只上阵。` : ""),
    );
  };

  // Batch: keep swallowing same-realm pets (equipped one protected)
  // until the target rises a realm or the food runs out. Every
  // swallow rolls its own crit/direct chance, same as single.
  const swallowBatch = (target: PetInstance) => {
    let cur: PetInstance = { ...target };
    let pets = [...save.pets];
    let eaten = 0;
    let crits = 0;
    let direct = false;
    const startRealm = target.realm;
    while (cur.realm === startRealm && cur.realm < PET_REALM_MAX) {
      const food = pets
        .filter(
          (pet) =>
            pet.uid !== cur.uid && pet.realm === cur.realm && !save.formationPetUids.includes(pet.uid),
        )
        .sort((a, b) => a.points - b.points)[0];
      if (!food) break;
      const result = swallowPet(cur, food);
      if (!result) break;
      eaten += 1;
      if (result.kind === "crit") crits += 1;
      if (result.kind === "direct") direct = true;
      cur = { ...cur, realm: result.realm, points: result.points };
      pets = pets.filter((pet) => pet.uid !== food.uid);
    }
    setConfirmBatch(false);
    if (eaten === 0) {
      setNotice(`没有可吞的${PET_REALMS[target.realm]}境界宠物了（阵法里的三只不会被批量吞噬），去宠物商店再买一些。`);
      return;
    }
    pets = pets.map((pet) => (pet.uid === cur.uid ? cur : pet));
    const gainPower = petPower(pets, save.formationPetUids) - power;
    props.onChange({ ...stripSave(save), pets });
    const species = petSpeciesById(target.speciesId);
    setNotice(
      `批量吞噬 ${eaten} 只${PET_REALMS[startRealm]}境界宠物` +
        (crits > 0 ? `，暴击 ${crits} 次` : "") +
        (direct ? "，还触发了 1% 直接升境界" : "") +
        `：${species.name}现在是${PET_REALMS[cur.realm]}境界` +
        (cur.realm >= PET_REALM_MAX
          ? "，已达魔神满境界"
          : ` · ${cur.points}/${PET_POINTS_PER_REALM} 点`) +
        (gainPower > 0 ? `，宠物战力 +${formatPower(gainPower)}` : ""),
    );
  };

  const sortedPets = [...save.pets].sort((a, b) => {
    const slotA = save.formationPetUids.indexOf(a.uid);
    const slotB = save.formationPetUids.indexOf(b.uid);
    if (slotA >= 0 || slotB >= 0) return (slotA < 0 ? 9 : slotA) - (slotB < 0 ? 9 : slotB);
    return (
      b.realm - a.realm ||
      b.points - a.points ||
      petSpeciesById(b.speciesId).powerMax - petSpeciesById(a.speciesId).powerMax
    );
  });
  const visiblePets = sortedPets.filter(
    (pet) => filter === "全部" || petSpeciesById(pet.speciesId).quality === filter,
  );
  // 三栏布局当前展示的宠物：选中的那只（须在当前筛选里），
  // 否则列表第一只；中间建模与右侧信息都读它。
  const shown = visiblePets.find((pet) => pet.uid === selectedUid) ?? visiblePets[0] ?? null;
  const shownSpecies = shown ? petSpeciesById(shown.speciesId) : null;
  const foodList = shown
    ? save.pets
        .filter((pet) => pet.uid !== shown.uid && pet.realm === shown.realm)
        .sort((a, b) => a.points - b.points)
    : [];

  const realmBadge = (pet: PetInstance) => (
    <span
      className="rounded px-1.5 py-0.5 text-[10px] font-bold text-[#241133]"
      style={{ background: PET_REALM_COLORS[pet.realm] }}
    >
      {PET_REALMS[pet.realm]}
      {pet.realm < PET_REALM_MAX ? ` ${pet.points}/${PET_POINTS_PER_REALM}` : " 满"}
    </span>
  );

  return (
    <section aria-label="宠物" className="mt-3 flex flex-col gap-3">
      {/* 宠物币说明不在页面常驻：点页眉的宠物币查看（PetCoinInfoModal）。 */}
      <div className="grid grid-cols-1 gap-2 @min-[640px]:grid-cols-2">
        <div className="gothic-panel flex items-center gap-2.5 p-3">
          <span className="text-3xl" aria-hidden>🗝️</span>
          <div className="min-w-0 flex-1">
            <div className="font-display text-sm font-bold">
              每日副本{" "}
              <span className="text-[var(--accent-2)]">
                今日 {dungeonRunsUsed}/{PET_DUNGEON_RUNS_PER_DAY} 次
              </span>
            </div>
            <div className="text-[11px] leading-snug text-[var(--dim)]">
              每天 {PET_DUNGEON_RUNS_PER_DAY} 次，30 波按你的进度定强度。每把通关掉 {PET_DUNGEON_DROPS_PER_RUN}{" "}
              只高境界宠物（魔将 55% / 魔王 32% / 魔尊 11% / 魔皇 2%，种类随机）+{PET_DUNGEON_REWARD}{" "}
              宠物币；失败按守住波数比例掉，击杀 Boss 另加宠物币。
            </div>
          </div>
          <button
            type="button"
            disabled={dungeonRunsLeft <= 0}
            aria-label={
              dungeonRunsLeft <= 0
                ? `每日副本今天 ${PET_DUNGEON_RUNS_PER_DAY} 次已打完，明天再来`
                : `进入每日副本，今天还剩 ${dungeonRunsLeft} 次，通关掉 ${PET_DUNGEON_DROPS_PER_RUN} 只高境界宠物和 ${PET_DUNGEON_REWARD} 宠物币`
            }
            onClick={() => props.onStartDungeon()}
            className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition ${
              dungeonRunsLeft <= 0
                ? "bg-[var(--surface-2)] text-[var(--dim)]"
                : "bg-[var(--accent)] text-white hover:brightness-110"
            }`}
          >
            {dungeonRunsLeft <= 0 ? "今日已打完" : `进入副本（剩 ${dungeonRunsLeft} 次）`}
          </button>
        </div>
        <div className="gothic-panel flex items-center gap-2.5 p-3">
          <span className="text-3xl" aria-hidden>💤</span>
          <div className="min-w-0 flex-1">
            <div className="font-display text-sm font-bold">
              挂机宠物币{" "}
              <span className="text-[var(--accent-2)]">
                {idleCoins} / {PET_IDLE_CAP}
              </span>
            </div>
            <div className="text-[11px] leading-snug text-[var(--dim)]">
              不在线也攒：每 30 分钟 +1，上限 {PET_IDLE_CAP} 个（12 小时攒满）；领取后不足 30
              分钟的零头保留继续攒，攒满后不再累计、满后的离线时间不补。
              {idleCoins >= PET_IDLE_CAP ? "已经攒满了，快领走继续攒。" : ""}
            </div>
          </div>
          <button
            type="button"
            disabled={idleCoins <= 0}
            aria-label={idleCoins > 0 ? `领取挂机宠物币 ${idleCoins} 个` : "挂机宠物币还没攒够 1 个"}
            onClick={claimIdle}
            className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition ${
              idleCoins > 0
                ? "bg-amber-400 text-amber-950 hover:brightness-110"
                : "bg-[var(--surface-2)] text-[var(--dim)]"
            }`}
          >
            {idleCoins > 0 ? `领取 +${idleCoins}` : "攒取中"}
          </button>
        </div>
      </div>

      <div aria-label="宠物阵法">
        <div className="font-display text-sm font-bold">
          🐾 阵法（上三只 · 战力与技能 100% / 70% / 40%）
          <span className="ml-2 text-[11px] font-normal text-[var(--dim)]">
            战斗只显示一号位，二三号位随一号位一起触发技能
          </span>
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-2">
          {[0, 1, 2].map((slot) => {
            const entry = formation.find((e) => e.slot === slot);
            const scale = FORMATION_SLOT_SCALES[slot] ?? 0;
            if (!entry) {
              return (
                <div
                  key={slot}
                  className="gothic-panel flex flex-col items-center justify-center gap-1 p-2.5 text-center opacity-70"
                >
                  <span className="text-2xl" aria-hidden>🐾</span>
                  <span className="font-display text-xs font-bold">
                    {FORMATION_SLOT_NAMES[slot]} · {Math.round(scale * 100)}%
                  </span>
                  <span className="text-[10px] text-[var(--dim)]">空位，去「我的宠物」选一只上阵</span>
                </div>
              );
            }
            const species = petSpeciesById(entry.pet.speciesId);
            return (
              <button
                key={slot}
                type="button"
                aria-label={`阵法${FORMATION_SLOT_NAMES[slot]} ${Math.round(scale * 100)}%：${PET_REALMS[entry.pet.realm]}境界${species.name}，战力计 ${formatPower(Math.round(petInstancePower(entry.pet) * scale))}，技能${species.skillName}按 ${Math.round(scale * 100)}% 效果，点击选中它`}
                onClick={() => {
                  setTab("mine");
                  setSelectedUid(entry.pet.uid);
                }}
                className="gothic-panel flex flex-col items-center gap-1 p-2.5 text-center"
                style={{ background: PET_QUALITY_META[species.quality].bg }}
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-xl border-[3px] border-[#241133] bg-[#4a3aa8]">
                  <PetPortrait speciesId={species.id} className="h-12 w-12" />
                </span>
                <span className="font-display text-xs font-bold leading-tight">
                  {FORMATION_SLOT_NAMES[slot]} · {Math.round(scale * 100)}%
                </span>
                <span className="text-xs font-bold leading-tight">
                  {species.name}
                  <span className="ml-1 text-[10px]" style={{ color: PET_QUALITY_META[species.quality].color }}>
                    {species.quality}
                  </span>
                </span>
                {realmBadge(entry.pet)}
                <span className="text-[10px] leading-tight text-[var(--dim)]">
                  战力计 {formatPower(Math.round(petInstancePower(entry.pet) * scale))}
                  <br />
                  「{species.skillName}」{Math.round(scale * 100)}% 效果
                  {slot === 0 ? " · 战斗显示" : " · 随一号位触发"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex gap-2" role="tablist" aria-label="宠物页签">
        {(
          [
            { key: "shop", label: "🛒 宠物商店" },
            { key: "mine", label: `🐾 我的宠物（${save.pets.length}）` },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`flex-1 rounded-lg py-2 font-display text-sm font-bold transition ${
              tab === t.key
                ? "bg-[var(--accent)] text-white"
                : "bg-[var(--surface)] text-[var(--dim)] hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {notice && (
        <p role="status" className="rounded-lg bg-[var(--surface)] px-3 py-2 text-sm text-[var(--accent-2)]">
          {notice}
        </p>
      )}

      {tab === "shop" && (
        <div className="flex flex-col gap-3">
          {PET_QUALITY_ORDER.map((quality) => (
            <div key={quality}>
              <h3 className="font-display text-sm font-bold" style={{ color: PET_QUALITY_META[quality].color }}>
                {quality}品质 · {PET_QUALITY_META[quality].price} 宠物币/只
              </h3>
              <div className="mt-1.5 grid grid-cols-1 gap-2 @min-[640px]:grid-cols-2 @min-[900px]:grid-cols-3">
                {PET_SPECIES.filter((sp) => sp.quality === quality).map((species) => {
                  const owned = save.pets.filter((pet) => pet.speciesId === species.id);
                  const best = bestPetOfSpecies(save.pets, species.id);
                  const price = petPrice(species);
                  return (
                    <div
                      key={species.id}
                      className="gothic-panel p-3"
                      style={{ background: PET_QUALITY_META[quality].bg }}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-[3px] border-[#241133] bg-[#4a3aa8]">
                          <PetPortrait speciesId={species.id} className="h-14 w-14" />
                        </span>
                        <div className="min-w-0">
                          <div className="font-display text-base font-bold">
                            {species.icon} {species.name}
                            <span
                              className="ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold text-[#241133]"
                              style={{ background: PET_QUALITY_META[quality].color }}
                            >
                              {quality}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--dim)]">
                            已有 {owned.length} 只
                            {best ? ` · 最高 ${PET_REALMS[best.realm]}境界` : ""} · 魔神战力{" "}
                            {formatPower(species.powerMax)}
                          </div>
                          <div className="text-[11px] font-bold text-[var(--accent-2)]">
                            技能「{species.skillName}」
                          </div>
                        </div>
                      </div>
                      <p className="mt-1.5 text-xs leading-snug text-[var(--dim)]">
                        {species.desc}。恶魔境界：{petSkillDesc(species, 0)}（境界越高越强）
                      </p>
                      <div className="mt-2 flex gap-1.5">
                        {[1, 10].map((count) => {
                          const cost = price * count;
                          const afford = save.petCoins >= cost;
                          return (
                            <button
                              key={count}
                              type="button"
                              disabled={!afford}
                              aria-label={`买 ${count} 只${species.name}，需要 ${cost} 宠物币${afford ? "" : "，宠物币不够"}`}
                              onClick={() => buy(species.id, count)}
                              className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition ${
                                afford
                                  ? "bg-amber-400 text-amber-950 hover:brightness-110"
                                  : "bg-[var(--surface-2)] text-[var(--dim)]"
                              }`}
                            >
                              买 {count} 只 · 🐾 {cost}
                              {!afford && "（不够）"}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "mine" && (
        <div className="flex flex-col gap-3">
          {save.pets.length === 0 ? (
            <div className="gothic-panel p-4 text-center text-sm text-[var(--dim)]">
              还没有宠物。去「宠物商店」用宠物币买第一只（星尘宠物 10 币，你有 {save.petCoins} 币），买下自动上阵到阵法。
            </div>
          ) : (
            /* 三栏（用户定版 2026-12-18）：左 = 我拥有的宠物滑动列表，
               中 = 宠物建模（上方境界 + 进度），右 = 宠物信息介绍。
               窄屏竖排：建模在上、列表横向滑动、信息在下。 */
            <div className="grid grid-cols-1 gap-2 @min-[760px]:h-[560px] @min-[760px]:grid-cols-[224px_minmax(0,1fr)_308px]">
              {/* 左：拥有的宠物，上下滑动查看 */}
              <div className="gothic-panel order-2 flex min-h-0 flex-col p-2.5 @min-[760px]:order-1">
                <div className="font-display text-sm font-bold">
                  🐾 我的宠物（{save.pets.length}）
                  <span className="ml-1.5 text-[10px] font-normal text-[var(--dim)]">
                    滑动选一只
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1" aria-label="按品质筛选宠物">
                  {(["全部", ...PET_QUALITY_ORDER] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      aria-pressed={filter === q}
                      onClick={() => setFilter(q)}
                      className={`rounded-md px-2 py-1 text-[11px] font-bold transition ${
                        filter === q
                          ? "bg-[var(--accent)] text-white"
                          : "bg-[var(--surface-2)] text-[var(--dim)] hover:text-white"
                      }`}
                    >
                      {q}
                      {q !== "全部" &&
                        `（${save.pets.filter((pet) => petSpeciesById(pet.speciesId).quality === q).length}）`}
                    </button>
                  ))}
                </div>
                <div
                  aria-label="拥有的宠物列表，滑动查看"
                  className="slim-scroll mt-2 flex min-h-0 flex-1 gap-1.5 overflow-x-auto pb-1 @min-[760px]:flex-col @min-[760px]:overflow-x-hidden @min-[760px]:overflow-y-auto @min-[760px]:pb-0 @min-[760px]:pr-1"
                >
                  {visiblePets.length === 0 && (
                    <p className="p-2 text-xs text-[var(--dim)]">
                      这个品质还没有宠物，换个筛选看看，或去宠物商店买。
                    </p>
                  )}
                  {visiblePets.map((pet) => {
                    const species = petSpeciesById(pet.speciesId);
                    const petSlot = slotOf(pet.uid);
                    const isEquipped = petSlot >= 0;
                    const isSelected = shown?.uid === pet.uid;
                    return (
                      <button
                        key={pet.uid}
                        type="button"
                        aria-label={`选中${PET_REALMS[pet.realm]}境界${species.name}${pet.realm < PET_REALM_MAX ? `，${pet.points}/${PET_POINTS_PER_REALM} 点` : ""}${isEquipped ? `，阵法${FORMATION_SLOT_NAMES[petSlot]}中` : ""}`}
                        aria-pressed={isSelected}
                        onClick={() => {
                          setSelectedUid(pet.uid);
                          setConfirmFoodUid(null);
                          setConfirmBatch(false);
                          setConfirmDecompose(false);
                        }}
                        className={`flex w-36 shrink-0 items-center gap-2 rounded-xl border-[3px] p-1.5 text-left transition @min-[760px]:w-full ${
                          isSelected
                            ? "border-[var(--accent-2)]"
                            : "border-[#241133] hover:brightness-125"
                        }`}
                        style={{ background: PET_QUALITY_META[species.quality].bg }}
                      >
                        <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border-2 border-[#241133] bg-[#4a3aa8]">
                          <PetPortrait speciesId={species.id} className="h-9 w-9" />
                          {isEquipped && (
                            <span className="absolute -right-1.5 -top-1.5 rounded-full bg-red-500 px-1 py-px text-[8px] font-bold leading-none text-white">
                              {petSlot + 1}号位
                            </span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-display text-xs font-bold leading-tight">
                            {species.name}
                            <span
                              className="ml-1 text-[9px]"
                              style={{ color: PET_QUALITY_META[species.quality].color }}
                            >
                              {species.quality}
                            </span>
                          </span>
                          <span className="mt-0.5 block">{realmBadge(pet)}</span>
                          <span className="mt-0.5 block truncate text-[9px] leading-tight text-[var(--dim)]">
                            {isEquipped
                              ? `战力计 ${formatPower(Math.round(petInstancePower(pet) * (FORMATION_SLOT_SCALES[petSlot] ?? 0)))}`
                              : `本体战力 ${formatPower(petInstancePower(pet))}`}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 中：境界 + 进度在上，宠物建模在下 */}
              <div
                className="gothic-panel order-1 flex min-h-0 flex-col p-3 @min-[760px]:order-2"
                style={
                  shownSpecies
                    ? { background: PET_QUALITY_META[shownSpecies.quality].bg }
                    : undefined
                }
              >
                {shown && shownSpecies ? (
                  <>
                    <div className="flex flex-wrap items-center justify-center gap-2 text-center">
                      <span
                        className="rounded-lg px-2.5 py-1 font-display text-base font-bold text-[#241133]"
                        style={{ background: PET_REALM_COLORS[shown.realm] }}
                      >
                        {PET_REALMS[shown.realm]}境界
                      </span>
                      <span className="text-xs font-bold text-[var(--dim)]">
                        {shown.realm >= PET_REALM_MAX
                          ? "👑 已达魔神满境界"
                          : `进度 ${shown.points}/${PET_POINTS_PER_REALM} 点 · 距${PET_REALMS[shown.realm + 1]}还差 ${PET_POINTS_PER_REALM - shown.points} 点`}
                      </span>
                    </div>
                    <div
                      className="mx-auto mt-2 h-3 w-full max-w-sm overflow-hidden rounded-full border-2 border-[#241133] bg-black/40"
                      role="progressbar"
                      aria-label={`境界进度 ${shown.realm >= PET_REALM_MAX ? "已满" : `${shown.points}/${PET_POINTS_PER_REALM} 点`}`}
                      aria-valuemin={0}
                      aria-valuemax={PET_POINTS_PER_REALM}
                      aria-valuenow={shown.realm >= PET_REALM_MAX ? PET_POINTS_PER_REALM : shown.points}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${shown.realm >= PET_REALM_MAX ? 100 : (shown.points / PET_POINTS_PER_REALM) * 100}%`,
                          background: PET_REALM_COLORS[shown.realm],
                        }}
                      />
                    </div>
                    <div
                      className="mt-1.5 flex flex-wrap items-center justify-center gap-1 text-[10px] font-bold"
                      aria-label="境界阶梯：恶魔、魔将、魔王、魔尊、魔皇、魔神"
                    >
                      {PET_REALMS.map((realmName, i) => (
                        <span key={realmName} className="flex items-center gap-1">
                          {i > 0 && <span className="text-[var(--dim)]">→</span>}
                          <span
                            className={
                              i === shown.realm
                                ? "rounded px-1.5 py-0.5 text-[#241133]"
                                : i < shown.realm
                                  ? "text-[var(--text)]"
                                  : "text-[var(--dim)] opacity-60"
                            }
                            style={
                              i === shown.realm
                                ? { background: PET_REALM_COLORS[i] }
                                : undefined
                            }
                          >
                            {realmName}
                          </span>
                        </span>
                      ))}
                    </div>
                    <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center py-2">
                      <div className="hero-breathe">
                        <PetPortrait
                          speciesId={shownSpecies.id}
                          className="h-52 w-52 @min-[900px]:h-72 @min-[900px]:w-72"
                        />
                      </div>
                      <div
                        aria-hidden
                        className="mt-1 h-4 w-44 rounded-[50%] bg-black/35 @min-[900px]:w-60"
                      />
                    </div>
                    <div className="text-center">
                      <div className="font-display text-xl font-bold leading-tight">
                        {shownSpecies.icon} {shownSpecies.name}
                        <span
                          className="ml-2 rounded px-1.5 py-0.5 align-middle text-[10px] font-bold text-[#241133]"
                          style={{ background: PET_QUALITY_META[shownSpecies.quality].color }}
                        >
                          {shownSpecies.quality}品质
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--dim)]">
                        {slotOf(shown.uid) >= 0
                          ? `阵法${FORMATION_SLOT_NAMES[slotOf(shown.uid)]} · 战力与技能 ${Math.round((FORMATION_SLOT_SCALES[slotOf(shown.uid)] ?? 0) * 100)}%${slotOf(shown.uid) === 0 ? " · 战斗里站在主角旁边" : " · 随一号位一起触发"}`
                          : "未上阵 · 在右侧信息栏选位置上阵"}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center text-sm text-[var(--dim)]">
                    <span className="text-5xl" aria-hidden>🐾</span>
                    左侧选一只宠物，这里显示它的建模和境界进度。
                  </div>
                )}
              </div>

              {/* 右：宠物信息介绍 + 上阵 / 分解 / 吞噬 */}
              <div className="gothic-panel slim-scroll order-3 min-h-0 overflow-y-auto p-3 @min-[760px]:max-h-full">
                {shown && shownSpecies ? (
                  <>
                    <div className="font-display text-sm font-bold">
                      📖 {shownSpecies.name} · 信息介绍
                    </div>
                    <p className="mt-1 text-xs leading-snug text-[var(--dim)]">
                      {shownSpecies.desc}。
                    </p>
                    <dl className="mt-2 grid grid-cols-2 gap-1.5 text-center">
                      {[
                        ["品质", `${shownSpecies.quality}品质`],
                        [
                          "境界",
                          shown.realm >= PET_REALM_MAX
                            ? `${PET_REALMS[shown.realm]}（满）`
                            : `${PET_REALMS[shown.realm]} ${shown.points}/${PET_POINTS_PER_REALM} 点`,
                        ],
                        ["本体战力", formatPower(petInstancePower(shown))],
                        [
                          slotOf(shown.uid) >= 0 ? "战力计入" : "阵法位置",
                          slotOf(shown.uid) >= 0
                            ? `${formatPower(Math.round(petInstancePower(shown) * (FORMATION_SLOT_SCALES[slotOf(shown.uid)] ?? 0)))}（${Math.round((FORMATION_SLOT_SCALES[slotOf(shown.uid)] ?? 0) * 100)}%）`
                            : "未上阵",
                        ],
                        ["魔神战力上限", formatPower(shownSpecies.powerMax)],
                        ["商店价", `${petPrice(shownSpecies)} 宠物币/只`],
                      ].map(([label, value]) => (
                        <div key={label} className="rounded-lg bg-black/25 px-2 py-1.5">
                          <dt className="text-[10px] text-[var(--dim)]">{label}</dt>
                          <dd className="font-display text-xs font-bold leading-tight">{value}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="mt-2 rounded-lg bg-black/25 px-2.5 py-2">
                      <div className="text-xs font-bold text-[var(--accent-2)]">
                        技能「{shownSpecies.skillName}」
                        <span className="ml-1.5 text-[10px] font-normal text-[var(--dim)]">
                          {PET_REALMS[shown.realm]}境界
                          {slotOf(shown.uid) >= 0
                            ? ` · 阵法${FORMATION_SLOT_NAMES[slotOf(shown.uid)]} ${Math.round((FORMATION_SLOT_SCALES[slotOf(shown.uid)] ?? 0) * 100)}% 效果`
                            : " · 未上阵，上阵后按位置比例生效"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs leading-snug text-[var(--dim)]">
                        {petSkillDesc(
                          shownSpecies,
                          shown.realm,
                          slotOf(shown.uid) >= 0
                            ? (FORMATION_SLOT_SCALES[slotOf(shown.uid)] ?? 1)
                            : 1,
                        )}
                        （境界越高越强）
                      </p>
                    </div>

                    <div className="mt-3 font-display text-xs font-bold">阵法上阵</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5" aria-label="阵法上阵位置">
                      {[0, 1, 2].map((slot) => {
                        const active = slotOf(shown.uid) === slot;
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={active}
                            aria-label={
                              active
                                ? `已在阵法${FORMATION_SLOT_NAMES[slot]}`
                                : `上阵到阵法${FORMATION_SLOT_NAMES[slot]}，战力与技能 ${Math.round((FORMATION_SLOT_SCALES[slot] ?? 0) * 100)}%`
                            }
                            onClick={() => setSlot(shown, slot)}
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                              active
                                ? "bg-emerald-800 text-emerald-100"
                                : "bg-[var(--accent)] text-white hover:brightness-110"
                            }`}
                          >
                            {active
                              ? `✔ ${FORMATION_SLOT_NAMES[slot]} ${Math.round((FORMATION_SLOT_SCALES[slot] ?? 0) * 100)}%`
                              : `上${FORMATION_SLOT_NAMES[slot]} ${Math.round((FORMATION_SLOT_SCALES[slot] ?? 0) * 100)}%`}
                          </button>
                        );
                      })}
                      {slotOf(shown.uid) >= 0 && (
                        <button
                          type="button"
                          aria-label="让这只宠物下阵"
                          onClick={() => leaveFormation(shown)}
                          className="rounded-lg bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-bold text-[var(--dim)] hover:text-white"
                        >
                          下阵
                        </button>
                      )}
                    </div>

                    <div className="mt-3 font-display text-xs font-bold">吞噬升境界</div>
                    {shown.realm >= PET_REALM_MAX ? (
                      <p className="mt-1 text-xs text-[var(--accent-2)]">
                        👑 已是魔神满境界，技能与战力都拉满了。
                      </p>
                    ) : (
                      <>
                        <p className="mt-1 text-xs leading-snug text-[var(--dim)]">
                          吞噬同为{PET_REALMS[shown.realm]}境界的宠物升境界（品质不同也可以吞，只看境界）：满 {PET_POINTS_PER_REALM} 点升到
                          {PET_REALMS[shown.realm + 1]}，现在 {shown.points}/{PET_POINTS_PER_REALM} 点，还差{" "}
                          {PET_POINTS_PER_REALM - shown.points} 点。吞 1 只 +1 点再加上被吞宠物已有的点数，10% 暴击额外
                          +5 点，1% 直接升境界。被吞的宠物会消失。
                        </p>
                        {foodList.length === 0 ? (
                          <p className="mt-1.5 text-xs text-[var(--dim)]">
                            没有其他{PET_REALMS[shown.realm]}境界宠物可吞，去宠物商店再买几只（买来的都是恶魔境界；
                            {shown.realm > 0 ? "高境界宠物要先把买来的宠物吞噬升到同境界才能当食物" : "正好同境界"}）。
                          </p>
                        ) : (
                          <>
                            <div className="slim-scroll mt-1.5 flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
                              {foodList.map((food) => {
                                const foodSpecies = petSpeciesById(food.speciesId);
                                const confirming = confirmFoodUid === food.uid;
                                return (
                                  <button
                                    key={food.uid}
                                    type="button"
                                    aria-label={
                                      confirming
                                        ? `确认吞掉${PET_REALMS[food.realm]}境界${foodSpecies.name}，预计加 ${1 + food.points} 点`
                                        : `吞掉${PET_REALMS[food.realm]}境界${foodSpecies.name}（已有 ${food.points} 点），预计加 ${1 + food.points} 点`
                                    }
                                    onClick={() =>
                                      confirming ? swallowOne(shown, food) : setConfirmFoodUid(food.uid)
                                    }
                                    className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                                      confirming
                                        ? "bg-red-500 text-white"
                                        : "bg-[var(--surface-2)] text-white hover:brightness-125"
                                    }`}
                                  >
                                    <PetPortrait speciesId={food.speciesId} className="h-6 w-6" />
                                    {confirming
                                      ? `确认吞掉${foodSpecies.name}？+${1 + food.points} 点`
                                      : `${foodSpecies.name} ${food.points}点 → +${1 + food.points}`}
                                    {slotOf(food.uid) >= 0 && !confirming && (
                                      <span className="rounded bg-red-500 px-1 text-[9px] text-white">
                                        {FORMATION_SLOT_NAMES[slotOf(food.uid)]}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                aria-label={
                                  confirmBatch
                                    ? `确认批量吞噬，直到升到${PET_REALMS[shown.realm + 1]}境界或食物吃完`
                                    : `批量吞噬同境界宠物，直到升到${PET_REALMS[shown.realm + 1]}境界`
                                }
                                onClick={() =>
                                  confirmBatch ? swallowBatch(shown) : setConfirmBatch(true)
                                }
                                className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                                  confirmBatch
                                    ? "bg-red-500 text-white"
                                    : "bg-amber-400 text-amber-950 hover:brightness-110"
                                }`}
                              >
                                {confirmBatch
                                  ? `确认批量吞噬？（一只只吞，升到${PET_REALMS[shown.realm + 1]}就停，阵法三只不吞）`
                                  : `⚡ 批量吞噬升${PET_REALMS[shown.realm + 1]}（可吞 ${foodList.filter((f) => slotOf(f.uid) < 0).length} 只）`}
                              </button>
                              {(confirmFoodUid || confirmBatch) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmFoodUid(null);
                                    setConfirmBatch(false);
                                  }}
                                  className="rounded-lg bg-[var(--surface-2)] px-3 py-2 text-xs font-bold text-[var(--dim)]"
                                >
                                  取消
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-black/30 pt-3">
                      <button
                        type="button"
                        aria-label={
                          confirmDecompose
                            ? `确认分解${PET_REALMS[shown.realm]}境界${shownSpecies.name}，返还 ${petDecomposeValue(shown)} 宠物币`
                            : `分解这只宠物，返还 ${petDecomposeValue(shown)} 宠物币`
                        }
                        onClick={() =>
                          confirmDecompose ? decompose(shown) : setConfirmDecompose(true)
                        }
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                          confirmDecompose
                            ? "bg-red-500 text-white"
                            : "bg-[var(--surface-2)] text-[var(--dim)] hover:text-white"
                        }`}
                      >
                        {confirmDecompose
                          ? `确认分解？返还 🐾 ${petDecomposeValue(shown)}（宠物消失）`
                          : `♻️ 分解返还 🐾 ${petDecomposeValue(shown)}`}
                      </button>
                      {confirmDecompose && (
                        <button
                          type="button"
                          onClick={() => setConfirmDecompose(false)}
                          className="rounded-lg bg-[var(--surface-2)] px-3 py-1.5 text-xs font-bold text-[var(--dim)]"
                        >
                          取消
                        </button>
                      )}
                      <span className="text-[11px] text-[var(--dim)]">
                        分解返还半价 + 境界/点数价值。
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="py-6 text-center text-sm text-[var(--dim)]">
                    左侧选一只宠物，这里显示它的信息介绍。
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}


// ---------- 元素反应说明 (2026-12-21) ----------
// The reactions need no menu entry — they trigger automatically in
// battle — but that was invisible: the only explanation sat at the
// bottom of the weapon-core page. This guide now leads the codex,
// sits over the pre-battle deck picker (where the player chooses
// which elements to bring), and replaces the old gem-panel block.
function ReactionGuide(props: { compact?: boolean }) {
  const elementCards: { label: string; color: string; cards: string }[] = [
    { label: "🔥 火", color: "#ff922b", cards: "小火球 · 爆裂火球 · 放逐之门 · 陨星坠落 · 古龙吐息" },
    { label: "💧 水", color: "#4dabf7", cards: "迷雾领域 · 月蚀领域" },
    { label: "🧊 冰", color: "#a5f3fc", cards: "冰锥术 · 恶魔齿轮" },
    { label: "⚡ 雷", color: "#b197fc", cards: "闪电箭 · 雷电连锁" },
    { label: "🌿 木", color: "#69db7c", cards: "藤蔓毒刺 · 月光藤蔓 · 世界树根须" },
    { label: "🌪️ 风", color: "#5eead4", cards: "疾风波（风进池后，任意元素命中都会扩散）" },
  ];
  return (
    <div className="gothic-panel p-3" aria-label="元素反应说明：不用选择，战斗中自动触发">
      <h3 className="font-display text-sm font-bold">🌈 元素反应（5 种）· 系统看你释放的卡自动判定，可同时触发多个</h3>
      <ol className="mt-1.5 flex flex-col gap-1 text-xs leading-relaxed text-[var(--dim)]">
        <li>
          <b className="text-[var(--text)]">① 放卡进连锁池：</b>
          你每释放一张带元素的卡（普通卡、高级/传说卡、顶部 CD 自动重放都算），它的元素就进「连锁池」停留 10 秒
          （「连锁延长」宝石可以更久），同元素再放会刷新。战斗右上角计数牌第二行能看到池里现在有哪些元素、各剩几秒。不用盯着怪物算附着。
        </li>
        <li>
          <b className="text-[var(--text)]">② 系统自动判定，同时触发多个：</b>
          一张带元素的卡打中怪物时，系统拿它的元素和连锁池里所有元素配对，能构成的反应全部同时触发。比如池里有水、雷、木，
          你再放火卡打中怪，蒸发、超载、燃烧三个一起爆。池子里的元素不会被消耗，连续出牌就能连续触发；同一种反应对同一只怪有 1.2 秒间隔，
          短时间连爆伤害会递减（100%→70%→50%…），防止多段技能刷爆。月光藤蔓、迷雾领域、月蚀领域的持续伤害也能这样触发（同样遵守 1.2 秒间隔与递减）。
          风单独在池里不触发；扩散按池中非风元素个数分别结算，池里元素越多扩散打得越多。平A和宠物技能不是卡，不进池也不触发。
        </li>
        <li>
          <b className="text-[var(--text)]">③ 看确认：</b>
          触发时怪头顶飘大字牌（多个反应上下叠着飘，比如「💨 蒸发！-12,345」）并有专属音效；战斗右上角「🌈 元素反应 ×N · 最近：蒸发」
          计数牌会增加，结算页也会显示本局触发次数。反应伤害按触发那一击实际打出的伤害折算，Boss 免伤照常生效。想练连招，去首页「训练营」打木桩。
        </li>
      </ol>
      <div className={`mt-2 grid grid-cols-1 gap-2 @min-[560px]:grid-cols-2 ${props.compact ? "" : "@min-[860px]:grid-cols-3"}`}>
        {REACTIONS.map((r) => (
          <div
            key={r.key}
            className="rounded-xl border-[3px] px-2.5 py-2"
            style={{ borderColor: r.color, background: "rgba(0,0,0,0.25)" }}
          >
            <div className="font-display text-[13px] font-bold" style={{ color: r.color }}>
              {r.combo} → {r.name}
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-[var(--dim)]">{r.desc}</p>
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-col gap-0.5 text-[11px] leading-snug text-[var(--dim)]">
        {elementCards.map((e) => (
          <div key={e.label}>
            <b style={{ color: e.color }}>{e.label}：</b>
            {e.cards}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Gem panel （武器核心 · 宝石） ----------
// User-fixed design (2026-12-18): the weapon core has 15 sockets
// （攻击5 / 控制5 / 生存5), gems are drawn with coins in eight
// qualities 白绿蓝紫橙金红彩虹， one kind socketed at most once.
// 冷却缩减 / 控制时长 / 吸血 live here. Drawn gems auto-socket
// into an empty matching socket when their kind is not socketed
// yet, so the first draws work immediately. Quality rises by
// swallowing same-category, same-quality gems (different
// categories cannot swallow each other; the food's effect is
// NOT inherited — the swallower keeps its own effect), same
// numbers as pet swallowing: 10 points per quality, gain =
// 1 + food's points, 10% crit +5, 1% direct quality-up.
function GemPanel(props: { save: SaveData; onChange: (next: SavePayload) => void }) {
  const { save } = props;
  const [notice, setNotice] = useState("");
  const [results, setResults] = useState<GemInstance[] | null>(null);
  const [drawKey, setDrawKey] = useState(0);
  const [filter, setFilter] = useState<GemCategory | "全部">("全部");
  const [selectedSocket, setSelectedSocket] = useState<number>(() => {
    const empty = save.gemSockets.findIndex((uid) => !uid);
    return empty >= 0 ? empty : 0;
  });
  const [confirmDecompose, setConfirmDecompose] = useState<string | null>(null);
  const [confirmBatch, setConfirmBatch] = useState(false);
  // 吞噬升级： the gem being fed (selected from the backpack or a
  // socket), plus two-step confirms like the pet panel.
  const [feedUid, setFeedUid] = useState<string | null>(null);
  const [confirmFoodUid, setConfirmFoodUid] = useState<string | null>(null);
  const [confirmSwallowBatch, setConfirmSwallowBatch] = useState(false);
  const weapon = weaponById(save.equippedWeapon);
  const socketed = socketedGems(save.gems, save.gemSockets);
  const power = gemPower(save.gems, save.gemSockets);
  const stats = gemStats(save.gems, save.gemSockets);
  const socketOf = (uid: string) => save.gemSockets.indexOf(uid);
  const gemByUid = new Map(save.gems.map((g) => [g.uid, g]));
  const newUid = () =>
    `gem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  const draw = (count: number) => {
    const price = count === 10 ? GEM_DRAW_TEN_PRICE : GEM_DRAW_PRICE * count;
    if (save.coins < price) {
      setNotice(`金币不足：抽 ${count} 颗宝石需要 ${price} 金币，你有 ${save.coins}。先去闯关赚金币吧。`);
      return;
    }
    if (save.gems.length + count > GEM_INVENTORY_MAX) {
      setNotice(`宝石背包满了（上限 ${GEM_INVENTORY_MAX} 颗），先分解一些低品质宝石再抽。`);
      return;
    }
    let pity = save.gemPity;
    const drawn: GemInstance[] = [];
    for (let i = 0; i < count; i++) {
      const roll = rollGem(pity);
      pity = roll.pity;
      drawn.push({ uid: newUid(), kindId: roll.kindId, quality: roll.quality, points: 0 });
    }
    const gems = [...save.gems, ...drawn];
    // Auto-socket: a drawn gem whose kind is not socketed yet goes
    // straight into the first empty socket of its category.
    const gemSockets = Array.from({ length: GEM_SOCKET_COUNT }, (_, i) => save.gemSockets[i] ?? null);
    const socketedKinds = new Set(
      gemSockets
        .map((uid) => (uid ? gemByUid.get(uid)?.kindId : undefined))
        .filter((k): k is number => k !== undefined),
    );
    let autoSocketed = 0;
    for (const gem of drawn) {
      if (socketedKinds.has(gem.kindId)) continue;
      const cat = gemCategoryOfKind(gem.kindId);
      const empty = gemSockets.findIndex(
        (uid, i) => !uid && gemSocketCategory(i) === cat,
      );
      if (empty >= 0) {
        gemSockets[empty] = gem.uid;
        socketedKinds.add(gem.kindId);
        autoSocketed++;
      }
    }
    const best = drawn.reduce((a, b) => (b.quality > a.quality ? b : a), drawn[0]!);
    const bestKind = gemKindById(best.kindId);
    props.onChange({
      ...stripSave(save),
      coins: save.coins - price,
      gems,
      gemSockets,
      gemPity: pity,
      gemDraws: save.gemDraws + count,
    });
    setResults(drawn);
    setDrawKey((k) => k + 1);
    setNotice(
      `抽了 ${count} 颗宝石，花了 ${price} 金币。最好的是${GEM_QUALITIES[best.quality]!.label}·${bestKind.name}（${gemEffectText(best)}）` +
        (autoSocketed > 0 ? `，其中 ${autoSocketed} 颗已自动镶进空孔。` : "。") +
        `宝石战力 ${formatPower(gemPower(gems, gemSockets))} / ${formatPower(POWER_CAPS.gems)}。`,
    );
  };

  const socketGem = (gem: GemInstance) => {
    const kind = gemKindById(gem.kindId);
    const cat = gemCategoryOfKind(gem.kindId);
    const gemSockets = Array.from({ length: GEM_SOCKET_COUNT }, (_, i) => save.gemSockets[i] ?? null);
    // Same kind already socketed: replace that socket's gem.
    const sameKindSocket = gemSockets.findIndex((uid) => uid && gemByUid.get(uid)?.kindId === gem.kindId);
    let target = sameKindSocket;
    if (target < 0) {
      target =
        gemSocketCategory(selectedSocket) === cat && !gemSockets[selectedSocket]
          ? selectedSocket
          : gemSockets.findIndex((uid, i) => !uid && gemSocketCategory(i) === cat);
    }
    if (target < 0) {
      setNotice(`${GEM_CATEGORY_META[cat].label}的 5 个孔都满了，先点一个孔卸下宝石，或直接镶同种宝石替换。`);
      return;
    }
    const replacedUid = gemSockets[target];
    gemSockets[target] = gem.uid;
    setSelectedSocket(target);
    props.onChange({ ...stripSave(save), gemSockets });
    setNotice(
      `已把${GEM_QUALITIES[gem.quality]!.label}·${kind.name}（${gemEffectText(gem)}）镶进${GEM_CATEGORY_META[cat].label}孔` +
        (replacedUid && replacedUid !== gem.uid ? "，换下的宝石回到了背包。" : "。") +
        `宝石战力 ${formatPower(gemPower(save.gems, gemSockets))}。`,
    );
  };

  const unsocket = (socket: number) => {
    const uid = save.gemSockets[socket];
    if (!uid) return;
    const gem = gemByUid.get(uid);
    const gemSockets = Array.from({ length: GEM_SOCKET_COUNT }, (_, i) =>
      i === socket ? null : (save.gemSockets[i] ?? null),
    );
    props.onChange({ ...stripSave(save), gemSockets });
    setNotice(
      gem
        ? `已卸下${GEM_QUALITIES[gem.quality]!.label}·${gemKindById(gem.kindId).name}，宝石回到背包。`
        : "已卸下宝石。",
    );
  };

  const autoBest = () => {
    const gemSockets: Array<string | null> = Array.from({ length: GEM_SOCKET_COUNT }, () => null);
    const byCategory: Record<GemCategory, number> = { attack: 0, control: 5, survival: 10 };
    for (const kind of GEM_KINDS) {
      const best = save.gems
        .filter((g) => g.kindId === kind.id)
        .reduce<GemInstance | null>(
          (a, b) =>
            !a || b.quality > a.quality || (b.quality === a.quality && b.points > a.points) ? b : a,
          null,
        );
      if (!best) continue;
      const slot = byCategory[kind.category]++;
      if (slot < GEM_SOCKET_COUNT) gemSockets[slot] = best.uid;
    }
    props.onChange({ ...stripSave(save), gemSockets });
    setNotice(
      `已一键镶嵌每种宝石里品质最高的一颗（共 ${gemSockets.filter(Boolean).length} 颗），宝石战力 ${formatPower(gemPower(save.gems, gemSockets))} / ${formatPower(POWER_CAPS.gems)}。`,
    );
  };

  const decompose = (gem: GemInstance) => {
    const value = gemDecomposeValue(gem);
    const gems = save.gems.filter((g) => g.uid !== gem.uid);
    const gemSockets = save.gemSockets.map((uid) => (uid === gem.uid ? null : uid));
    props.onChange({ ...stripSave(save), coins: save.coins + value, gems, gemSockets });
    setConfirmDecompose(null);
    if (feedUid === gem.uid) setFeedUid(null);
    setNotice(
      `分解了${GEM_QUALITIES[gem.quality]!.label}·${gemKindById(gem.kindId).name}，返还 ${value} 金币，余额 ${save.coins + value}。`,
    );
  };

  const batchCandidates = save.gems.filter(
    (g) => g.quality <= 1 && socketOf(g.uid) < 0,
  );
  const decomposeBatch = () => {
    const value = batchCandidates.reduce((sum, g) => sum + gemDecomposeValue(g), 0);
    const remove = new Set(batchCandidates.map((g) => g.uid));
    const gems = save.gems.filter((g) => !remove.has(g.uid));
    props.onChange({ ...stripSave(save), coins: save.coins + value, gems });
    setConfirmBatch(false);
    setNotice(`分解了 ${batchCandidates.length} 颗未镶嵌的白色/绿色宝石，返还 ${value} 金币，余额 ${save.coins + value}。`);
  };

  // 吞噬升品质： the target keeps its own kind/effect; the food
  // must be the SAME category （攻击/控制/生存 — different
  // categories cannot swallow each other, user-fixed 2026-12-18)
  // and the same quality; it disappears and its effect is NOT
  // inherited. Mirrors the pet swallow handlers.
  const feedGem = feedUid ? gemByUid.get(feedUid) : undefined;
  const foodList = feedGem
    ? save.gems
        .filter(
          (g) =>
            g.uid !== feedGem.uid &&
            g.quality === feedGem.quality &&
            gemCategoryOfKind(g.kindId) === gemCategoryOfKind(feedGem.kindId),
        )
        .sort((a, b) => a.points - b.points || a.kindId - b.kindId)
    : [];

  const swallowOne = (target: GemInstance, food: GemInstance) => {
    const result = swallowGem(target, food);
    if (!result) {
      setNotice("已经是彩虹品质，吞不下去了。");
      return;
    }
    const kind = gemKindById(target.kindId);
    const foodKind = gemKindById(food.kindId);
    const gems = save.gems
      .filter((g) => g.uid !== food.uid)
      .map((g) =>
        g.uid === target.uid ? { ...g, quality: result.quality, points: result.points } : g,
      );
    const foodSlot = socketOf(food.uid);
    const gemSockets = save.gemSockets.map((uid) => (uid === food.uid ? null : uid));
    const gainPower = gemPower(gems, gemSockets) - power;
    props.onChange({ ...stripSave(save), gems, gemSockets });
    setConfirmFoodUid(null);
    const head =
      result.kind === "direct"
        ? `🎉 1% 直接升品质！${kind.name}吞掉${foodKind.name}，直接升到${GEM_QUALITIES[result.quality]!.label}`
        : result.kind === "crit"
          ? `💥 暴击！${kind.name}吞掉${foodKind.name}，+${result.gain} 点（含暴击额外 +5）`
          : `${kind.name}吞掉${foodKind.name}，+${result.gain} 点（1 + 被吞的 ${food.points} 点）`;
    setNotice(
      `${head}，现在是${GEM_QUALITIES[result.quality]!.label}·${kind.name}（${gemEffectText({ ...target, quality: result.quality, points: result.points })}）` +
        (result.quality >= GEM_QUALITY_MAX
          ? "，已达彩虹满品质"
          : ` · ${result.points}/${GEM_POINTS_PER_QUALITY} 点，距${GEM_QUALITIES[result.quality + 1]!.label}还差 ${GEM_POINTS_PER_QUALITY - result.points} 点`) +
        (gainPower > 0 ? `，宝石战力 +${formatPower(gainPower)}` : "") +
        (foodSlot >= 0 ? "。被吞的宝石原本镶在孔里，该孔已空，记得补镶一颗。" : ""),
    );
  };

  // Batch: keep swallowing same-category, same-quality gems
  // (socketed ones protected) until the target rises a quality
  // or food runs out.
  const swallowBatch = (target: GemInstance) => {
    let cur: GemInstance = { ...target };
    let gems = [...save.gems];
    let eaten = 0;
    let crits = 0;
    let direct = false;
    const startQuality = target.quality;
    while (cur.quality === startQuality && cur.quality < GEM_QUALITY_MAX) {
      const food = gems
        .filter(
          (g) =>
            g.uid !== cur.uid &&
            g.quality === cur.quality &&
            gemCategoryOfKind(g.kindId) === gemCategoryOfKind(cur.kindId) &&
            socketOf(g.uid) < 0,
        )
        .sort((a, b) => a.points - b.points)[0];
      if (!food) break;
      const result = swallowGem(cur, food);
      if (!result) break;
      eaten += 1;
      if (result.kind === "crit") crits += 1;
      if (result.kind === "direct") direct = true;
      cur = { ...cur, quality: result.quality, points: result.points };
      gems = gems.filter((g) => g.uid !== food.uid);
    }
    setConfirmSwallowBatch(false);
    if (eaten === 0) {
      setNotice(
        `没有可吞的${GEM_CATEGORY_META[gemCategoryOfKind(target.kindId)].label}类${GEM_QUALITIES[target.quality]!.label}宝石了（不同分类不能互吞，镶在孔里的不会被批量吞噬），抽更多${GEM_CATEGORY_META[gemCategoryOfKind(target.kindId)].label}类宝石，或先把同类低品质宝石吞噬升到同品质当食物。`,
      );
      return;
    }
    gems = gems.map((g) => (g.uid === cur.uid ? cur : g));
    const gainPower = gemPower(gems, save.gemSockets) - power;
    props.onChange({ ...stripSave(save), gems });
    const kind = gemKindById(target.kindId);
    setNotice(
      `批量吞噬 ${eaten} 颗${GEM_CATEGORY_META[gemCategoryOfKind(target.kindId)].label}类${GEM_QUALITIES[startQuality]!.label}宝石` +
        (crits > 0 ? `，暴击 ${crits} 次` : "") +
        (direct ? "，还触发了 1% 直接升品质" : "") +
        `：${kind.name}现在是${GEM_QUALITIES[cur.quality]!.label}（${gemEffectText(cur)}）` +
        (cur.quality >= GEM_QUALITY_MAX
          ? "，已达彩虹满品质"
          : ` · ${cur.points}/${GEM_POINTS_PER_QUALITY} 点`) +
        (gainPower > 0 ? `，宝石战力 +${formatPower(gainPower)}` : ""),
    );
  };

  const statChips: { label: string; value: string }[] = [
    { label: "⏱️ 冷却缩减", value: `-${(stats.cdr * 100).toFixed(1)}%` },
    { label: "✨ 暴击率", value: `+${(stats.critRate * 100).toFixed(1)}%` },
    { label: "💥 暴击伤害", value: `+${Math.round(stats.critDmg * 100)}%` },
    { label: "🃏 卡牌伤害", value: `+${(stats.cardDmg * 100).toFixed(1)}%` },
    { label: "☠️ 术法灭小", value: `${(stats.smallExecuteChance * 100).toFixed(1)}%` },
    { label: "🌈 反应伤害", value: `+${Math.round(stats.reactionDmg * 100)}%` },
    { label: "⛓️ 控制时长", value: `+${Math.round(stats.ctrlDur * 100)}%` },
    { label: "🐌 减速强化", value: `+${Math.round(stats.slowPotency * 100)}%` },
    { label: "🛡️ 破抗", value: `-${Math.round(stats.shred)} 点` },
    { label: "🫧 连锁延长", value: `+${Math.round(stats.auraDur * 100)}%` },
    { label: "💨 击退强化", value: `+${Math.round(stats.knockback * 100)}%` },
    { label: "🩸 吸血", value: `${(stats.lifesteal * 100).toFixed(2)}%` },
    { label: "🏰 高塔血量", value: `+${(stats.towerHpPct * 100).toFixed(1)}%` },
    { label: "🧱 高塔减伤", value: `-${(stats.towerArmor * 100).toFixed(1)}%` },
    { label: "💚 高塔回复", value: `${(stats.towerRegenPct * 100).toFixed(2)}%/秒` },
    { label: "🌊 波次回复", value: `${(stats.waveHealPct * 100).toFixed(1)}%/波` },
  ].filter((chip) => !/^[+-]?0(\.0+)?%?$/.test(chip.value) && chip.value !== "-0 点");

  const visibleGems = [...save.gems]
    .filter((g) => filter === "全部" || gemCategoryOfKind(g.kindId) === filter)
    .sort((a, b) => b.quality - a.quality || b.points - a.points || a.kindId - b.kindId);
  const selectedGemUid = save.gemSockets[selectedSocket] ?? null;
  const selectedGem = selectedGemUid ? gemByUid.get(selectedGemUid) : undefined;

  const gemCard = (gem: GemInstance, index: number) => {
    const kind = gemKindById(gem.kindId);
    const quality = GEM_QUALITIES[gem.quality]!;
    const slot = socketOf(gem.uid);
    return (
      <div
        key={`${drawKey}-${gem.uid}-${index}`}
        className="lottery-pop rounded-xl border-[3px] px-2.5 py-2"
        style={{
          borderColor: quality.color,
          background: quality.bg,
          animationDelay: `${index * 70}ms`,
        }}
        aria-label={`${quality.label}宝石 ${kind.name}，${gemEffectText(gem)}${slot >= 0 ? "，已镶嵌" : ""}`}
      >
        <div className="flex items-baseline justify-between gap-1">
          <span className="truncate font-display text-[13px] font-bold">
            {kind.icon} {kind.name}
          </span>
          <span className="shrink-0 text-[11px] font-bold" style={{ color: quality.color }}>
            {quality.label}
          </span>
        </div>
        <div className="mt-0.5 text-xs font-bold" style={{ color: quality.color }}>
          {gemEffectText(gem)}
          <span className="ml-1.5 text-[10px] font-normal text-[var(--dim)]">
            {GEM_CATEGORY_META[kind.category].label} · 战力 {formatPower(quality.power)}
          </span>
        </div>
      </div>
    );
  };

  return (
    <section aria-label="武器核心宝石" className="mt-3 flex flex-col gap-3">
      <div className="gothic-panel p-3">
        <p className="text-sm leading-relaxed">
          {weapon.icon} 当前武器「{weapon.name}」的核心（就是<b>术法核心</b>）有 <b>15 个宝石孔</b>：攻击 5、控制 5、生存 5，
          孔只能镶同类宝石，同种宝石只能镶一颗。后期小怪带<b>术法护体</b>，平 A 和卡牌的常规伤害只能刮痧，
          主要靠攻击孔的<b>「术法灭小」宝石</b>：平 A 命中时有几率直接秒杀小怪（白色 0.5% → 彩虹 15%，只秒小怪这一层，普通怪/精英/Boss 都不吃秒杀）。
          宝石用金币抽，8 种品质
          <b> 白→绿→蓝→紫→橙→金→红→彩虹</b>，品质越高效果越强。冷却缩减、控制时长、吸血都在宝石里，
          镶上的宝石战斗全生效，并计入总战力宝石分项（上限 {formatPower(POWER_CAPS.gems)}，15 颗彩虹正好满）。
          升品质靠<b>吞噬同类同品质宝石</b>（攻击/控制/生存不同分类不能互吞；被吞宝石的效果不继承，只保留吞噬者自己的效果升品质）：
          满 {GEM_POINTS_PER_QUALITY} 点升一品质，吞 1 颗 +1 点再加上被吞宝石已有的点数，10% 暴击额外 +5 点，
          1% 直接升品质。点一颗宝石的「吞噬升级」选中它，再喂同类同品质宝石。
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span>
            🪙 金币 <b className="text-[var(--accent-2)]">{save.coins}</b>
          </span>
          <span>
            💎 宝石战力{" "}
            <b className="text-[var(--accent-2)]">{formatPower(power)}</b>
            <span className="text-[var(--dim)]"> / {formatPower(POWER_CAPS.gems)}</span>
          </span>
          <span className="text-[var(--dim)]">
            已镶 {socketed.length}/15 颗 · 背包 {save.gems.length}/{GEM_INVENTORY_MAX} 颗 · 已抽 {save.gemDraws} 次
          </span>
        </div>
        <div
          className="mt-2 h-2.5 overflow-hidden rounded-full bg-black/40"
          role="progressbar"
          aria-label={`宝石战力 ${formatPower(power)}，上限 ${formatPower(POWER_CAPS.gems)}`}
          aria-valuenow={power}
          aria-valuemin={0}
          aria-valuemax={POWER_CAPS.gems}
        >
          <div
            className="h-full rounded-full bg-[var(--accent-2)]"
            style={{ width: `${Math.min(100, (power / POWER_CAPS.gems) * 100)}%` }}
          />
        </div>
        <p className="mt-1.5 text-[11px] text-[var(--dim)]">
          概率：{GEM_QUALITIES.map((q) => `${q.label} ${(q.chance * 100).toFixed(q.chance < 0.01 ? 1 : 0)}%`).join(" · ")}；
          种类在 15 种里均匀抽。{GEM_PITY_LIMIT} 抽没出橙色以上，下一抽必出橙/金/红/彩虹
          （保底进度 {save.gemPity}/{GEM_PITY_LIMIT}）。抽到的宝石如果那种还没镶过，会自动镶进空孔。
        </p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => draw(1)}
            aria-label={`单抽一颗宝石，需要 ${GEM_DRAW_PRICE} 金币`}
            className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white transition hover:brightness-110"
          >
            💎 单抽 · 🪙 {GEM_DRAW_PRICE}
          </button>
          <button
            type="button"
            onClick={() => draw(10)}
            aria-label={`十连抽宝石，需要 ${GEM_DRAW_TEN_PRICE} 金币`}
            className="rounded-lg bg-[var(--accent-2)] px-4 py-2 text-sm font-bold text-amber-950 transition hover:brightness-110"
          >
            💎 十连抽 · 🪙 {GEM_DRAW_TEN_PRICE}
          </button>
          <button
            type="button"
            onClick={autoBest}
            disabled={save.gems.length === 0}
            aria-label="一键镶嵌每种宝石里品质最高的一颗"
            className="rounded-lg bg-[var(--surface-2)] px-4 py-2 text-sm font-bold transition hover:text-[var(--accent-2)] disabled:opacity-50"
          >
            ✨ 一键镶嵌最佳
          </button>
          {batchCandidates.length > 0 && (
            <button
              type="button"
              onClick={() => (confirmBatch ? decomposeBatch() : setConfirmBatch(true))}
              aria-label={
                confirmBatch
                  ? `确认分解 ${batchCandidates.length} 颗未镶嵌的白色绿色宝石`
                  : `分解未镶嵌的白色绿色宝石，共 ${batchCandidates.length} 颗`
              }
              className="rounded-lg bg-[var(--surface-2)] px-4 py-2 text-sm font-bold transition hover:text-[var(--accent-2)]"
            >
              {confirmBatch
                ? `确认分解 ${batchCandidates.length} 颗白绿宝石？`
                : `♻️ 分解白绿宝石（${batchCandidates.length} 颗）`}
            </button>
          )}
        </div>
        {notice && (
          <p role="status" className="mt-2 rounded-lg bg-black/30 px-3 py-2 text-sm text-[var(--accent-2)]">
            {notice}
          </p>
        )}
        {results && results.length > 0 && (
          <div className="mt-2.5" aria-label="本次抽宝石结果">
            <div className="text-xs font-bold text-[var(--dim)]">本次抽到（已自动镶进空孔的会标已镶嵌）：</div>
            <div className="mt-1.5 grid grid-cols-2 gap-2 @min-[560px]:grid-cols-3 @min-[860px]:grid-cols-5">
              {results.map((gem, i) => gemCard(gem, i))}
            </div>
          </div>
        )}
        {statChips.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="已镶嵌宝石总效果">
            {statChips.map((chip) => (
              <span key={chip.label} className="rounded-full bg-black/30 px-2 py-1 text-[11px]">
                {chip.label} <b className="text-[var(--accent-2)]">{chip.value}</b>
              </span>
            ))}
          </div>
        )}
      </div>

      <div aria-label="宝石孔">
        {(["attack", "control", "survival"] as GemCategory[]).map((cat) => {
          const meta = GEM_CATEGORY_META[cat];
          const base = cat === "attack" ? 0 : cat === "control" ? 5 : 10;
          return (
            <div key={cat} className="mt-2">
              <h3 className="font-display text-sm font-bold" style={{ color: meta.color }}>
                {meta.icon} {meta.label}孔 ×5
              </h3>
              <div className="mt-1.5 grid grid-cols-5 gap-2">
                {Array.from({ length: 5 }, (_, i) => {
                  const socket = base + i;
                  const uid = save.gemSockets[socket] ?? null;
                  const gem = uid ? gemByUid.get(uid) : undefined;
                  const kind = gem ? gemKindById(gem.kindId) : null;
                  const quality = gem ? GEM_QUALITIES[gem.quality]! : null;
                  const selected = selectedSocket === socket;
                  return (
                    <button
                      key={socket}
                      type="button"
                      onClick={() => setSelectedSocket(socket)}
                      aria-label={
                        gem && kind && quality
                          ? `${meta.label}孔 ${i + 1}：${quality.label}·${kind.name}，${gemEffectText(gem)}${gem.quality < GEM_QUALITY_MAX ? `，吞噬进度 ${gem.points}/${GEM_POINTS_PER_QUALITY} 点` : "，彩虹满品质"}，点击选中`
                          : `${meta.label}孔 ${i + 1}：空孔，点击选中后从背包镶嵌${meta.label}宝石`
                      }
                      className={`flex min-h-[74px] flex-col items-center justify-center gap-0.5 rounded-xl border-[3px] px-1 py-1.5 text-center transition ${
                        selected ? "outline outline-2 outline-[var(--accent-2)]" : ""
                      } ${gem ? "" : "border-dashed opacity-70"}`}
                      style={{
                        borderColor: quality ? quality.color : "var(--border)",
                        background: quality ? quality.bg : "rgba(0,0,0,0.25)",
                      }}
                    >
                      {gem && kind && quality ? (
                        <>
                          <span aria-hidden className="text-xl leading-none">{kind.icon}</span>
                          <span className="font-display text-[11px] font-bold leading-tight">{kind.name}</span>
                          <span className="text-[10px] font-bold leading-tight" style={{ color: quality.color }}>
                            {quality.label} · {gemEffectText(gem)}
                            {gem.quality < GEM_QUALITY_MAX ? ` · ${gem.points}/${GEM_POINTS_PER_QUALITY}点` : " · 满"}
                          </span>
                        </>
                      ) : (
                        <>
                          <span aria-hidden className="text-xl leading-none opacity-50">💎</span>
                          <span className="text-[10px] leading-tight text-[var(--dim)]">空孔</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-[var(--dim)]">
            已选{GEM_CATEGORY_META[gemSocketCategory(selectedSocket)].label}孔：
            {selectedGem
              ? `${GEM_QUALITIES[selectedGem.quality]!.label}·${gemKindById(selectedGem.kindId).name}（${gemEffectText(selectedGem)}${selectedGem.quality < GEM_QUALITY_MAX ? `，吞噬进度 ${selectedGem.points}/${GEM_POINTS_PER_QUALITY} 点` : "，彩虹满品质"}）`
              : "空孔，去下方背包点一颗同类宝石的「镶嵌」"}
          </span>
          {selectedGem && selectedGem.quality < GEM_QUALITY_MAX && (
            <button
              type="button"
              onClick={() => {
                setFeedUid(selectedGem.uid);
                setConfirmFoodUid(null);
                setConfirmSwallowBatch(false);
              }}
              aria-label={`选中${gemKindById(selectedGem.kindId).name}宝石吞噬升级，喂同类同品质宝石升品质`}
              className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-bold text-white transition hover:brightness-110"
            >
              🌀 吞噬升级这颗
            </button>
          )}
          {selectedGem && (
            <button
              type="button"
              onClick={() => unsocket(selectedSocket)}
              aria-label={`卸下${gemKindById(selectedGem.kindId).name}宝石`}
              className="rounded-lg bg-[var(--surface-2)] px-3 py-1.5 text-xs font-bold transition hover:text-[var(--accent-2)]"
            >
              卸下这颗
            </button>
          )}
        </div>
      </div>

      {feedGem && (
        <div className="gothic-panel p-3" aria-label="宝石吞噬升级">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-bold">
              🌀 吞噬升级：{gemKindById(feedGem.kindId).icon} {gemKindById(feedGem.kindId).name}
              <span className="ml-1.5" style={{ color: GEM_QUALITIES[feedGem.quality]!.color }}>
                {GEM_QUALITIES[feedGem.quality]!.label} · {gemEffectText(feedGem)}
              </span>
              {socketOf(feedGem.uid) >= 0 && (
                <span className="ml-1.5 text-[11px] font-normal text-[var(--dim)]">（已镶嵌，升品质后直接生效）</span>
              )}
            </h3>
            <button
              type="button"
              onClick={() => {
                setFeedUid(null);
                setConfirmFoodUid(null);
                setConfirmSwallowBatch(false);
              }}
              aria-label="取消选中吞噬升级的宝石"
              className="rounded-lg bg-[var(--surface-2)] px-2.5 py-1 text-xs font-bold text-[var(--dim)] transition hover:text-white"
            >
              取消选中
            </button>
          </div>
          {feedGem.quality >= GEM_QUALITY_MAX ? (
            <p className="mt-1.5 text-xs text-[var(--accent-2)]">
              👑 已是彩虹满品质，效果与战力都拉满了。
            </p>
          ) : (
            <>
              <div
                className="mt-2 h-2.5 overflow-hidden rounded-full bg-black/40"
                role="progressbar"
                aria-label={`吞噬进度 ${feedGem.points}/${GEM_POINTS_PER_QUALITY} 点，满点升到${GEM_QUALITIES[feedGem.quality + 1]!.label}`}
                aria-valuenow={feedGem.points}
                aria-valuemin={0}
                aria-valuemax={GEM_POINTS_PER_QUALITY}
              >
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${(feedGem.points / GEM_POINTS_PER_QUALITY) * 100}%`,
                    background: GEM_QUALITIES[feedGem.quality]!.color,
                  }}
                />
              </div>
              <p className="mt-1.5 text-xs leading-snug text-[var(--dim)]">
                吞噬同为{GEM_CATEGORY_META[gemCategoryOfKind(feedGem.kindId)].label}类{GEM_QUALITIES[feedGem.quality]!.label}的宝石升品质（不同分类不能互吞，被吞宝石的效果不继承，
                只保留{gemKindById(feedGem.kindId).name}自己的效果）：满 {GEM_POINTS_PER_QUALITY} 点升到
                {GEM_QUALITIES[feedGem.quality + 1]!.label}（{gemEffectText({ ...feedGem, quality: feedGem.quality + 1 })}），
                现在 {feedGem.points}/{GEM_POINTS_PER_QUALITY} 点，还差 {GEM_POINTS_PER_QUALITY - feedGem.points} 点。
                吞 1 颗 +1 点再加上被吞宝石已有的点数，10% 暴击额外 +5 点，1% 直接升品质。被吞的宝石会消失。
              </p>
              {foodList.length === 0 ? (
                <p className="mt-1.5 text-xs text-[var(--dim)]">
                  没有其他{GEM_CATEGORY_META[gemCategoryOfKind(feedGem.kindId)].label}类{GEM_QUALITIES[feedGem.quality]!.label}宝石可吞（不同分类不能互吞）。抽更多{GEM_CATEGORY_META[gemCategoryOfKind(feedGem.kindId)].label}类宝石，
                  {feedGem.quality > 0
                    ? `或先把同类${GEM_QUALITIES[feedGem.quality - 1]!.label}宝石吞噬升到${GEM_QUALITIES[feedGem.quality]!.label}再当食物。`
                    : "抽到的同类白色宝石正好能吞。"}
                </p>
              ) : (
                <>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {foodList.map((food) => {
                      const foodKind = gemKindById(food.kindId);
                      const confirming = confirmFoodUid === food.uid;
                      return (
                        <button
                          key={food.uid}
                          type="button"
                          aria-label={
                            confirming
                              ? `确认吞掉${GEM_QUALITIES[food.quality]!.label}${foodKind.name}宝石，预计加 ${1 + food.points} 点，被吞宝石的效果不继承`
                              : `吞掉${GEM_QUALITIES[food.quality]!.label}${foodKind.name}宝石（已有 ${food.points} 点），预计加 ${1 + food.points} 点`
                          }
                          onClick={() =>
                            confirming ? swallowOne(feedGem, food) : setConfirmFoodUid(food.uid)
                          }
                          className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                            confirming
                              ? "bg-red-500 text-white"
                              : "bg-[var(--surface-2)] text-white hover:brightness-125"
                          }`}
                        >
                          <span aria-hidden>{foodKind.icon}</span>
                          {confirming
                            ? `确认吞掉${foodKind.name}？+${1 + food.points} 点`
                            : `${foodKind.name} ${food.points}点 → +${1 + food.points}`}
                          {socketOf(food.uid) >= 0 && !confirming && (
                            <span className="rounded bg-red-500 px-1 text-[9px] text-white">已镶嵌</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-label={
                        confirmSwallowBatch
                          ? `确认批量吞噬，直到升到${GEM_QUALITIES[feedGem.quality + 1]!.label}或食物吃完`
                          : `批量吞噬同类同品质宝石，直到升到${GEM_QUALITIES[feedGem.quality + 1]!.label}`
                      }
                      onClick={() =>
                        confirmSwallowBatch ? swallowBatch(feedGem) : setConfirmSwallowBatch(true)
                      }
                      className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                        confirmSwallowBatch
                          ? "bg-red-500 text-white"
                          : "bg-amber-400 text-amber-950 hover:brightness-110"
                      }`}
                    >
                      {confirmSwallowBatch
                        ? `确认批量吞噬？（一颗颗吞，升到${GEM_QUALITIES[feedGem.quality + 1]!.label}就停，镶在孔里的不吞）`
                        : `⚡ 批量吞噬升${GEM_QUALITIES[feedGem.quality + 1]!.label}（可吞 ${foodList.filter((f) => socketOf(f.uid) < 0).length} 颗）`}
                    </button>
                    {(confirmFoodUid || confirmSwallowBatch) && (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmFoodUid(null);
                          setConfirmSwallowBatch(false);
                        }}
                        className="rounded-lg bg-[var(--surface-2)] px-3 py-2 text-xs font-bold text-[var(--dim)]"
                      >
                        取消
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-sm font-bold">🎒 宝石背包（{save.gems.length} 颗）</h3>
          <div className="flex gap-1.5" role="tablist" aria-label="按类别筛选宝石">
            {(["全部", "attack", "control", "survival"] as const).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                onClick={() => setFilter(key)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  filter === key ? "bg-[var(--accent)] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"
                }`}
              >
                {key === "全部" ? "全部" : `${GEM_CATEGORY_META[key].icon} ${GEM_CATEGORY_META[key].label}`}
              </button>
            ))}
          </div>
        </div>
        {save.gems.length === 0 ? (
          <div className="gothic-panel mt-2 p-4 text-center text-sm text-[var(--dim)]">
            还没有宝石。上面 {GEM_DRAW_PRICE} 金币抽第一颗，抽到就会自动镶进武器核心。
          </div>
        ) : visibleGems.length === 0 ? (
          <div className="gothic-panel mt-2 p-4 text-center text-sm text-[var(--dim)]">
            这个类别还没有宝石，抽宝石时种类是随机出的。
          </div>
        ) : (
          <div className="mt-2 grid grid-cols-2 gap-2 @min-[560px]:grid-cols-3 @min-[860px]:grid-cols-5">
            {visibleGems.map((gem) => {
              const kind = gemKindById(gem.kindId);
              const quality = GEM_QUALITIES[gem.quality]!;
              const slot = socketOf(gem.uid);
              const confirming = confirmDecompose === gem.uid;
              const feeding = feedUid === gem.uid;
              return (
                <div
                  key={gem.uid}
                  className={`rounded-xl border-[3px] px-2.5 py-2 ${feeding ? "outline outline-2 outline-[var(--accent-2)]" : ""}`}
                  style={{ borderColor: quality.color, background: quality.bg }}
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="truncate font-display text-[13px] font-bold">
                      {kind.icon} {kind.name}
                    </span>
                    <span className="shrink-0 text-[11px] font-bold" style={{ color: quality.color }}>
                      {quality.label}
                      {gem.quality < GEM_QUALITY_MAX
                        ? ` · ${gem.points}/${GEM_POINTS_PER_QUALITY}点`
                        : " · 满"}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs font-bold" style={{ color: quality.color }}>
                    {gemEffectText(gem)}
                    <span className="ml-1.5 text-[10px] font-normal text-[var(--dim)]">
                      {GEM_CATEGORY_META[kind.category].label} · 战力 {formatPower(gemInstancePower(gem))}
                      {slot >= 0 ? " · 已镶嵌" : ""}
                      {feeding ? " · 吞噬中" : ""}
                    </span>
                  </div>
                  {gem.quality < GEM_QUALITY_MAX && gem.points > 0 && (
                    <div
                      className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/40"
                      role="progressbar"
                      aria-label={`${kind.name}吞噬进度 ${gem.points}/${GEM_POINTS_PER_QUALITY} 点`}
                      aria-valuenow={gem.points}
                      aria-valuemin={0}
                      aria-valuemax={GEM_POINTS_PER_QUALITY}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${(gem.points / GEM_POINTS_PER_QUALITY) * 100}%`,
                          background: quality.color,
                        }}
                      />
                    </div>
                  )}
                  <p className="mt-0.5 text-[10px] leading-snug text-[var(--dim)]">{kind.desc}</p>
                  <div className="mt-1.5 flex gap-1.5">
                    {slot < 0 && (
                      <button
                        type="button"
                        onClick={() => socketGem(gem)}
                        aria-label={`镶嵌${quality.label}${kind.name}宝石，${gemEffectText(gem)}`}
                        className="flex-1 rounded-md bg-[var(--accent)] py-1 text-[11px] font-bold text-white transition hover:brightness-110"
                      >
                        镶嵌
                      </button>
                    )}
                    {gem.quality < GEM_QUALITY_MAX && (
                      <button
                        type="button"
                        onClick={() => {
                          setFeedUid(feeding ? null : gem.uid);
                          setConfirmFoodUid(null);
                          setConfirmSwallowBatch(false);
                        }}
                        aria-label={
                          feeding
                            ? `取消选中${kind.name}宝石吞噬升级`
                            : `选中${quality.label}${kind.name}宝石吞噬升级，喂同类同品质宝石升品质，当前 ${gem.points}/${GEM_POINTS_PER_QUALITY} 点`
                        }
                        aria-pressed={feeding}
                        className={`flex-1 rounded-md py-1 text-[11px] font-bold transition ${
                          feeding
                            ? "bg-[var(--accent-2)] text-amber-950"
                            : "bg-[var(--surface-2)] hover:text-[var(--accent-2)]"
                        }`}
                      >
                        {feeding ? "🌀 吞噬中" : "🌀 吞噬升级"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => (confirming ? decompose(gem) : setConfirmDecompose(gem.uid))}
                      aria-label={
                        confirming
                          ? `确认分解${quality.label}${kind.name}宝石，返还 ${gemDecomposeValue(gem)} 金币`
                          : `分解${quality.label}${kind.name}宝石，返还 ${gemDecomposeValue(gem)} 金币`
                      }
                      className="flex-1 rounded-md bg-[var(--surface-2)] py-1 text-[11px] font-bold transition hover:text-[var(--accent-2)]"
                    >
                      {confirming ? `确认分解？+${gemDecomposeValue(gem)}🪙` : `分解 +${gemDecomposeValue(gem)}🪙`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ReactionGuide />
    </section>
  );
}

// ---------- Lottery panel （抽奖加成， from the home right column) ----------
// 30 permanent bonuses （红5 金7 紫8 蓝6 白4), each Lv0-10, drawn
// with 魔法水晶球 (crystal balls, 1 per draw): bought with coins up
// to a daily limit, plus level-clear rewards (partial on a loss by
// waves held). Every level is always on in battle (engine lottery
// stats) and feeds the 抽奖加成 1,000,000 power slot. Chances:
// 红3% 金9% 紫18% 蓝30% 白40%; 30 draws without gold-or-better
// guarantees the next one is gold or red (pity stored in save).
// 冷却缩减 / 控制时长 / 吸血 live in the 武器核心宝石 instead.

interface LotteryDrawResult {
  index: number;
  from: number;
  to: number;
}

function LotteryPanel(props: { save: SaveData; onChange: (next: SavePayload) => void }) {
  const { save } = props;
  const [results, setResults] = useState<LotteryDrawResult[] | null>(null);
  const [notice, setNotice] = useState("");
  const [drawKey, setDrawKey] = useState(0);
  const power = lotteryPower(save.lotteryLevels);
  const remaining = lotteryRemaining(save.lotteryLevels);
  const owned = save.lotteryLevels.filter((lv) => lv > 0).length;
  const totalLevels = save.lotteryLevels.reduce((a, b) => a + b, 0);
  const maxLevels = LOTTERY_BONUSES.length * LOTTERY_MAX_LEVEL;
  const allMaxed = remaining <= 0;

  const boughtToday = ballsBoughtToday(save);
  const buyableToday = Math.max(0, CRYSTAL_BALL_DAILY_LIMIT - boughtToday);

  const buyBalls = (count: number) => {
    const n = Math.min(count, buyableToday, Math.floor(save.coins / CRYSTAL_BALL_PRICE));
    if (n <= 0) {
      setNotice(
        buyableToday <= 0
          ? `今天限购的 ${CRYSTAL_BALL_DAILY_LIMIT} 个水晶球已经买完了，明天再来；通关奖励也能拿水晶球。`
          : `金币不足：1 个水晶球 ${CRYSTAL_BALL_PRICE} 金币，你有 ${save.coins}。先去闯关赚金币吧。`,
      );
      return;
    }
    props.onChange({
      ...stripSave(save),
      coins: save.coins - n * CRYSTAL_BALL_PRICE,
      crystalBalls: save.crystalBalls + n,
      ballBuyDate: todayKey(),
      ballBoughtToday: boughtToday + n,
    });
    setNotice(
      `买了 ${n} 个魔法水晶球，花了 ${n * CRYSTAL_BALL_PRICE} 金币（今日已买 ${boughtToday + n}/${CRYSTAL_BALL_DAILY_LIMIT}）。`,
    );
    audio.cardDraw();
  };

  const draw = (count: number) => {
    const effective = Math.min(count, remaining);
    if (effective <= 0) {
      setNotice("30 项加成已经全部满级，抽奖池抽空了 🎉");
      return;
    }
    if (save.crystalBalls < effective) {
      setNotice(
        `水晶球不足：抽 ${effective} 次需要 ${effective} 个魔法水晶球，你有 ${save.crystalBalls} 个。可以金币限量购买（${CRYSTAL_BALL_PRICE} 金币/个，每天限购 ${CRYSTAL_BALL_DAILY_LIMIT} 个），通关也奖励水晶球。`,
      );
      return;
    }
    const levels = [...save.lotteryLevels];
    let pity = save.lotteryPity;
    const drawn: LotteryDrawResult[] = [];
    for (let i = 0; i < effective; i++) {
      const roll = rollLottery(levels, pity);
      if (roll.index < 0) break;
      pity = roll.pity;
      const from = levels[roll.index] ?? 0;
      levels[roll.index] = from + 1;
      drawn.push({ index: roll.index, from, to: from + 1 });
    }
    const gain = lotteryPower(levels) - power;
    props.onChange({
      ...stripSave(save),
      crystalBalls: save.crystalBalls - drawn.length,
      lotteryLevels: levels,
      lotteryPity: pity,
      lotteryDraws: save.lotteryDraws + drawn.length,
    });
    setResults(drawn);
    setDrawKey((k) => k + 1);
    const best = drawn
      .map((d) => LOTTERY_BONUSES[d.index]!)
      .sort(
        (a, b) =>
          LOTTERY_QUALITY_ORDER.indexOf(a.quality) - LOTTERY_QUALITY_ORDER.indexOf(b.quality),
      )[0];
    setNotice(
      `抽了 ${drawn.length} 次，用了 ${drawn.length} 个魔法水晶球，抽奖战力 +${formatPower(gain)}` +
        (best && (best.quality === "red" || best.quality === "gold")
          ? `，最好的是${LOTTERY_QUALITY_META[best.quality].label}「${best.name}」🎉`
          : ""),
    );
    audio.cardDraw();
  };

  return (
    <section aria-label="抽奖加成" className="mt-3 flex flex-col gap-3">
      <div className="gothic-panel p-3">
        <div className="flex flex-wrap items-center gap-3">
          <CartoonIcon name="lottery" className="h-14 w-14 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="font-display text-base font-bold">
              30 项永久加成 · 红5 金7 紫8 蓝6 白4
            </div>
            <p className="mt-0.5 text-xs leading-snug text-[var(--dim)]">
              用魔法水晶球抽奖，1 球抽 1 次。水晶球可以金币限量购买（{CRYSTAL_BALL_PRICE} 金币/个，每天限购{" "}
              {CRYSTAL_BALL_DAILY_LIMIT} 个），通关奖励也给水晶球（失败按守住波数比例给）。每项最高 {LOTTERY_MAX_LEVEL}{" "}
              级，抽到就永久生效、战斗全开，并计入总战力的抽奖加成分项（上限 {formatPower(POWER_CAPS.lottery)}
              ）。概率：红 3% · 金 9% · 紫 18% · 蓝 30% · 白 40%；{LOTTERY_PITY_LIMIT} 抽没出金以上，下一抽必出金或红。
            </p>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
              <span>
                🔮 魔法水晶球 <b className="text-[var(--accent-2)]">{save.crystalBalls}</b> 个
              </span>
              <span>
                🪙 金币 <b className="text-[var(--accent-2)]">{save.coins}</b>
              </span>
              <span className="text-[var(--dim)]">
                今日限购已买 {boughtToday}/{CRYSTAL_BALL_DAILY_LIMIT}
              </span>
              <span>
                🎰 抽奖战力{" "}
                <b className="text-[var(--accent-2)]">{formatPower(power)}</b>
                <span className="text-[var(--dim)]"> / {formatPower(POWER_CAPS.lottery)}</span>
              </span>
              <span className="text-[var(--dim)]">
                已获得 {owned}/30 项 · 总等级 {totalLevels}/{maxLevels} · 已抽 {save.lotteryDraws} 次
              </span>
              <span className="text-[var(--dim)]">
                保底进度 {save.lotteryPity}/{LOTTERY_PITY_LIMIT}
                {save.lotteryPity >= LOTTERY_PITY_LIMIT - 1 ? "（下一抽必出金以上）" : ""}
              </span>
            </div>
            <div
              className="mt-1.5 h-2 overflow-hidden rounded-full bg-black/40"
              role="progressbar"
              aria-label={`抽奖战力 ${formatPower(power)}，上限 ${formatPower(POWER_CAPS.lottery)}`}
              aria-valuenow={power}
              aria-valuemin={0}
              aria-valuemax={POWER_CAPS.lottery}
            >
              <div
                className="h-full rounded-full bg-[var(--accent)]"
                style={{ width: `${Math.min(100, (power / POWER_CAPS.lottery) * 100)}%` }}
              />
            </div>
          </div>
          <div className="flex shrink-0 flex-col gap-2">
            <button
              type="button"
              disabled={allMaxed}
              aria-label="单抽一次，需要 1 个魔法水晶球"
              onClick={() => draw(1)}
              className={`rounded-lg px-5 py-2.5 font-display text-sm font-bold transition ${
                allMaxed
                  ? "bg-[var(--surface-2)] text-[var(--dim)]"
                  : "bg-[var(--accent)] text-white hover:brightness-110"
              }`}
            >
              {allMaxed ? "已全部满级" : "单抽 · 1 🔮"}
            </button>
            <button
              type="button"
              disabled={allMaxed}
              aria-label="十连抽，需要 10 个魔法水晶球"
              onClick={() => draw(10)}
              className={`rounded-lg px-5 py-2.5 font-display text-sm font-bold transition ${
                allMaxed
                  ? "bg-[var(--surface-2)] text-[var(--dim)]"
                  : "bg-[var(--accent-2)] text-amber-950 hover:brightness-110"
              }`}
            >
              十连 · 10 🔮
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label={`购买 1 个魔法水晶球，需要 ${CRYSTAL_BALL_PRICE} 金币，今日还可买 ${buyableToday} 个`}
                onClick={() => buyBalls(1)}
                className="flex-1 rounded-lg bg-[var(--surface-2)] px-3 py-2 text-xs font-bold transition hover:brightness-110"
              >
                买 1 球 · {CRYSTAL_BALL_PRICE} 🪙
              </button>
              <button
                type="button"
                aria-label={`购买 10 个魔法水晶球，需要 ${CRYSTAL_BALL_PRICE * 10} 金币，今日还可买 ${buyableToday} 个`}
                onClick={() => buyBalls(10)}
                className="flex-1 rounded-lg bg-[var(--surface-2)] px-3 py-2 text-xs font-bold transition hover:brightness-110"
              >
                买 10 球 · {CRYSTAL_BALL_PRICE * 10} 🪙
              </button>
            </div>
            <span className="text-center text-[10px] text-[var(--dim)]">
              限量购买：每天限购 {CRYSTAL_BALL_DAILY_LIMIT} 个 · 今日已买 {boughtToday} 个
            </span>
          </div>
        </div>
        {notice && (
          <p role="status" className="mt-2 rounded-lg bg-black/30 px-3 py-2 text-sm text-[var(--accent-2)]">
            {notice}
          </p>
        )}
        {results && results.length > 0 && (
          <div
            key={drawKey}
            className="mt-2 grid grid-cols-2 gap-2 @min-[560px]:grid-cols-5"
            aria-label="本次抽奖结果"
          >
            {results.map((r, i) => {
              const bonus = LOTTERY_BONUSES[r.index]!;
              const meta = LOTTERY_QUALITY_META[bonus.quality];
              return (
                <div
                  key={`${drawKey}-${i}`}
                  className="lottery-pop rounded-xl border-[3px] px-2.5 py-2"
                  style={{
                    borderColor: meta.color,
                    background: meta.bg,
                    animationDelay: `${i * 70}ms`,
                  }}
                >
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="truncate font-display text-sm font-bold">
                      {bonus.icon} {bonus.name}
                    </span>
                    <span className="shrink-0 text-[10px] font-bold" style={{ color: meta.color }}>
                      {meta.label}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--dim)]">
                    Lv.{r.from} → <b className="text-[var(--text)]">Lv.{r.to}</b>
                    {r.to >= LOTTERY_MAX_LEVEL && <span className="ml-1 font-bold text-[var(--accent-2)]">满级</span>}
                  </div>
                  <div className="text-[11px] font-bold" style={{ color: meta.color }}>
                    {lotteryEffectText(bonus, r.to)}
                  </div>
                  <div className="text-[10px] text-[var(--dim)]">
                    战力 +{formatPower(meta.powerMax / LOTTERY_MAX_LEVEL)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {LOTTERY_QUALITY_ORDER.map((quality) => {
        const meta = LOTTERY_QUALITY_META[quality];
        const group = LOTTERY_BONUSES.map((bonus, index) => ({ bonus, index })).filter(
          ({ bonus }) => bonus.quality === quality,
        );
        return (
          <div key={quality}>
            <h3 className="font-display text-sm font-bold" style={{ color: meta.color }}>
              {meta.label}加成 · {group.length} 项
              <span className="ml-2 text-[11px] font-normal text-[var(--dim)]">
                概率 {Math.round(meta.chance * 100)}% · 满级每项战力 {formatPower(meta.powerMax)}
              </span>
            </h3>
            <div className="mt-1.5 grid grid-cols-2 gap-2 @min-[560px]:grid-cols-3 @min-[860px]:grid-cols-5">
              {group.map(({ bonus, index }) => {
                const level = save.lotteryLevels[index] ?? 0;
                return (
                  <div
                    key={bonus.key}
                    className={`rounded-xl border-[3px] px-2.5 py-2 ${level <= 0 ? "opacity-55" : ""}`}
                    style={{ borderColor: level > 0 ? meta.color : "var(--border)", background: meta.bg }}
                    aria-label={`${meta.label}加成 ${bonus.name}，等级 ${level} / ${LOTTERY_MAX_LEVEL}，${lotteryEffectText(bonus, level)}`}
                  >
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="truncate font-display text-[13px] font-bold">
                        {bonus.icon} {bonus.name}
                      </span>
                      <span className="shrink-0 text-[11px] font-bold" style={{ color: meta.color }}>
                        Lv.{level}/{LOTTERY_MAX_LEVEL}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs font-bold" style={{ color: meta.color }}>
                      {lotteryEffectText(bonus, level)}
                      <span className="ml-1.5 text-[10px] font-normal text-[var(--dim)]">
                        {lotteryPerLevelText(bonus)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] leading-snug text-[var(--dim)]">{bonus.desc}</p>
                    <div className="mt-1.5 flex gap-[3px]" aria-hidden>
                      {Array.from({ length: LOTTERY_MAX_LEVEL }, (_, i) => (
                        <span
                          key={i}
                          className="h-1.5 flex-1 rounded-full"
                          style={{ background: i < level ? meta.color : "rgba(0,0,0,0.4)" }}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      <p className="text-[11px] text-[var(--dim)]">
        冷却缩减、控制时长、吸血不在抽奖池里，在武器核心的宝石里（首页右侧入口）。抽满全部 30 项（共 {maxLevels}{" "}
        级）时抽奖战力正好 {formatPower(POWER_CAPS.lottery)}。
      </p>
    </section>
  );
}

// ---------- Levels panel ----------

function formatIdleDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours} 小时 ${minutes} 分 ${seconds} 秒`;
  if (minutes > 0) return `${minutes} 分 ${seconds} 秒`;
  return `${seconds} 秒`;
}

function LevelsPanel(props: {
  save: SaveData;
  rangeIdx: number;
  setRangeIdx: (i: number) => void;
  onOpenLevel: (lv: LevelDef) => void;
  onPersist: (next: SavePayload) => void;
}) {
  const { save } = props;
  const range = LEVEL_RANGES[props.rangeIdx]!;
  const visibleLevels = LEVELS.filter((lv) => lv.id >= range.from && lv.id <= range.to);
  const myPower = computePower(save).total;
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const highestCleared = highestClearedLevel(save.progress);
  const lot = lotteryStats(save.lotteryLevels);
  const hourly = idleHourlyReward(highestCleared, lot.coinGain, lot.fragmentGain);
  const accruedMs = idleAccruedMs(save.idleRewardAt, now);
  const idleFull = accruedMs >= 24 * 60 * 60 * 1000;
  const claimable = idleClaimReward(
    highestCleared,
    save.idleRewardAt,
    now,
    lot.coinGain,
    lot.fragmentGain,
  );
  const claimableTotal = clearRewardTotal(claimable);
  const remainingFragments = remainingRankFragments(save.normalRanks, save.skillRanks);
  const highestSweepFragments =
    highestCleared > 0
      ? fullClearReward(highestCleared, lot.coinGain, lot.fragmentGain).fragments
      : 0;
  const dailyFragments =
    hourly.fragments * 24 +
    highestSweepFragments * SWEEP_RUNS_PER_LEVEL_PER_DAY;
  const estimatedDays =
    remainingFragments <= 0
      ? 0
      : dailyFragments > 0
        ? Math.ceil(remainingFragments / dailyFragments)
        : null;

  const claimIdle = () => {
    const claimNow = Date.now();
    const reward = idleClaimReward(
      highestCleared,
      save.idleRewardAt,
      claimNow,
      lot.coinGain,
      lot.fragmentGain,
    );
    if (clearRewardTotal(reward) <= 0) return;
    props.onPersist({
      ...stripSave(save),
      coins: save.coins + reward.coins,
      fragments: save.fragments + reward.fragments,
      crystalBalls: save.crystalBalls + reward.crystalBalls,
      petCoins: save.petCoins + reward.petCoins,
      idleRewardAt: claimNow,
    });
    setNow(claimNow);
    setNotice(
      `挂机奖励已领取：🪙 +${reward.coins} · 🧩 +${reward.fragments} · 🔮 +${reward.crystalBalls} · 🐾 +${reward.petCoins}，已清零重新累计。`,
    );
  };

  const sweep = (lv: LevelDef) => {
    if (!anyCleared(save.progress, lv.id)) return;
    const used = sweepRunsUsedToday(save, lv.id);
    if (used >= SWEEP_RUNS_PER_LEVEL_PER_DAY) return;
    const reward = fullClearReward(lv.id, lot.coinGain, lot.fragmentGain);
    const counts = Array.from({ length: 200 }, (_, i) =>
      save.sweepDate === todayKey() ? (save.sweepCounts[i] ?? 0) : 0,
    );
    counts[lv.id - 1] = used + 1;
    props.onPersist({
      ...stripSave(save),
      coins: save.coins + reward.coins,
      fragments: save.fragments + reward.fragments,
      crystalBalls: save.crystalBalls + reward.crystalBalls,
      petCoins: save.petCoins + reward.petCoins,
      sweepDate: todayKey(),
      sweepCounts: counts,
    });
    setNotice(
      `扫荡第 ${lv.id} 关完成：🪙 +${reward.coins} · 🧩 +${reward.fragments} · 🔮 +${reward.crystalBalls} · 🐾 +${reward.petCoins}。今日该关还剩 ${SWEEP_RUNS_PER_LEVEL_PER_DAY - used - 1} 次；通关进度和活动奖励不变。`,
    );
  };

  return (
    <section aria-label="关卡选择" className="mt-3">
      {/* 挂机奖励： highest cleared level keeps paying online and
          offline, capped at 24 hours. Rates are shown, not hidden. */}
      <div
        className="gothic-panel mb-3 p-3"
        aria-label={`挂机奖励，最高已通关 ${highestCleared || "无"} 关，已累计 ${formatIdleDuration(accruedMs)}${idleFull ? "，已满 24 小时" : ""}，可领金币 ${claimable.coins}、碎片 ${claimable.fragments}、水晶球 ${claimable.crystalBalls}、宠物币 ${claimable.petCoins}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-display text-base font-bold">⏳ 挂机奖励</h3>
          <span className="rounded bg-black/30 px-2 py-1 text-[11px]">
            最高已通关：
            <b className="text-[var(--accent-2)]">
              {highestCleared > 0 ? `第 ${highestCleared} 关` : "尚未通关"}
            </b>
          </span>
          <span
            className={`rounded px-2 py-1 text-[11px] font-bold ${
              idleFull ? "bg-red-500 text-white" : "bg-black/30"
            }`}
          >
            已累计 {formatIdleDuration(accruedMs)} / 24 小时
            {idleFull ? " · 已满，不再增长" : ""}
          </span>
          <button
            type="button"
            onClick={claimIdle}
            disabled={claimableTotal <= 0}
            aria-label={`一键领取挂机奖励，金币 ${claimable.coins}，碎片 ${claimable.fragments}，水晶球 ${claimable.crystalBalls}，宠物币 ${claimable.petCoins}`}
            className="ml-auto rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-50"
          >
            一键领取
          </button>
        </div>
        {highestCleared > 0 ? (
          <>
            <div className="mt-2 grid grid-cols-2 gap-1.5 text-xs @min-[640px]:grid-cols-4">
              <span className="rounded-lg bg-black/25 px-2 py-1.5">
                🪙 每小时 <b className="text-[var(--accent-2)]">{hourly.coins}</b>
                <span className="block text-[10px] text-[var(--dim)]">
                  可领 {claimable.coins} · 通关金币的 50%
                </span>
              </span>
              <span className="rounded-lg bg-black/25 px-2 py-1.5">
                🧩 每小时 <b className="text-[var(--accent-2)]">{hourly.fragments}</b>
                <span className="block text-[10px] text-[var(--dim)]">
                  可领 {claimable.fragments} · 通关碎片的 200%
                </span>
              </span>
              <span className="rounded-lg bg-black/25 px-2 py-1.5">
                🔮 每小时 <b className="text-[var(--accent-2)]">{hourly.crystalBalls}</b>
                <span className="block text-[10px] text-[var(--dim)]">
                  可领 {claimable.crystalBalls} · 通关水晶球的 25%（至少 1）
                </span>
              </span>
              <span className="rounded-lg bg-black/25 px-2 py-1.5">
                🐾 每小时 <b className="text-[var(--accent-2)]">{hourly.petCoins}</b>
                <span className="block text-[10px] text-[var(--dim)]">
                  可领 {claimable.petCoins} · 通关宠物币基础值的 20%
                </span>
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-[var(--dim)]">
              在线、离线都累计，上限 24 小时，满了不再涨；领取后清零重新累计。
              金币与碎片含抽奖加成；不含击杀金币和活动首通奖励。全部卡牌还差{" "}
              <b className="text-white">{remainingFragments.toLocaleString("zh-CN")} 碎片</b>
              满阶；按每天领满 24 小时挂机、并扫荡最高已通关关 {SWEEP_RUNS_PER_LEVEL_PER_DAY}{" "}
              次估算，每天约 {dailyFragments} 碎片，
              {estimatedDays === 0
                ? "已经满阶。"
                : estimatedDays !== null
                  ? `预计约 ${estimatedDays} 天满阶（不含扫荡其他关和真打）。`
                  : "暂无法估算。"}
            </p>
          </>
        ) : (
          <p className="mt-1.5 text-xs leading-snug text-[var(--dim)]">
            先通关任意一关，挂机奖励就会按最高已通关关卡开始累计；通关前的等待时间不会一次性补发。
            已通关关卡还可以一键扫荡，每关每天 {SWEEP_RUNS_PER_LEVEL_PER_DAY} 次。
          </p>
        )}
        {notice && (
          <p role="status" className="mt-2 rounded-lg bg-black/30 px-3 py-2 text-sm text-[var(--accent-2)]">
            {notice}
          </p>
        )}
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {LEVEL_RANGES.map((r, i) => (
          <button
            key={r.label}
            type="button"
            aria-label={`显示第 ${r.label} 关`}
            aria-pressed={props.rangeIdx === i}
            onClick={() => props.setRangeIdx(i)}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              props.rangeIdx === i
                ? "bg-[var(--accent-2)] text-amber-950"
                : "bg-[var(--surface)] text-[var(--dim)] hover:text-white"
            }`}
          >
            {r.label}
          </button>
        ))}
        <span className="ml-1 text-xs text-[var(--dim)]">
          每关只有一个固定难度：1–30 关普通、31–65 关困难、66–200 关噩梦，强度逐关递增。我的总战力{" "}
          <b className="text-[var(--accent-2)]">{formatPower(myPower)}</b>
          ，关卡下方是该关推荐战力，橙色表示战力不足（只是提示，不拦你打）。已通关关卡可一键扫荡，
          每关每天 {SWEEP_RUNS_PER_LEVEL_PER_DAY} 次，立即拿通关全额奖励。
        </span>
      </div>
      <div className="grid grid-cols-5 gap-2 @min-[640px]:grid-cols-8 @min-[1024px]:grid-cols-10">
        {visibleLevels.map((lv) => {
          const unlocked = isUnlocked(save.progress, lv.id);
          const waves = wavesAt(save.progress, lv.id);
          const cleared = waves >= WAVES_PER_LEVEL;
          const diffLabel = DIFFICULTIES[difficultyForLevel(lv.id)].label;
          const rec = recommendedPower(lv.id);
          const underPower = unlocked && !cleared && myPower < rec;
          const sweepUsed = sweepRunsUsedToday(save, lv.id);
          const sweepLeft = SWEEP_RUNS_PER_LEVEL_PER_DAY - sweepUsed;
          const sweepReward = cleared
            ? fullClearReward(lv.id, lot.coinGain, lot.fragmentGain)
            : null;
          return (
            <div
              key={lv.id}
              className={`gothic-panel flex flex-col px-1 py-1.5 text-center ${
                !unlocked ? "opacity-40" : ""
              } ${cleared ? "border-emerald-600" : waves > 0 ? "border-sky-800" : ""}`}
            >
              <button
                type="button"
                disabled={!unlocked}
                title={`推荐战力 ${formatPower(rec)}${underPower ? "（战力不足）" : ""}`}
                aria-label={`进入第 ${lv.id} 关 ${lv.chapter}，${diffLabel}难度，共 ${WAVES_PER_LEVEL} 波，推荐战力 ${formatPower(rec)}${underPower ? "，你的战力不足" : ""}${!unlocked ? "，未解锁" : ""}${cleared ? "，已通关" : waves > 0 ? `，最佳守住 ${waves} 波` : ""}`}
                onClick={() => props.onOpenLevel(lv)}
                className="min-h-0 w-full flex-1 rounded-md px-0.5 py-0.5 transition hover:bg-white/10 disabled:cursor-not-allowed"
              >
                <span className="block font-display text-base font-bold leading-tight">{lv.id}</span>
                <span className="block truncate text-[9px] text-[var(--dim)]">
                  {lv.chapter.replace("噩梦·", "")}
                </span>
                <span
                  className={`block text-[10px] leading-tight ${
                    cleared ? "text-emerald-300" : "text-sky-300"
                  }`}
                >
                  {cleared ? "✔ 通关" : !unlocked ? "🔒" : waves > 0 ? `${waves}/${WAVES_PER_LEVEL} 波` : `${WAVES_PER_LEVEL} 波`}
                </span>
                <span
                  className={`block text-[8px] font-bold leading-tight ${
                    diffLabel === "噩梦"
                      ? "text-red-300"
                      : diffLabel === "困难"
                        ? "text-orange-300"
                        : "text-emerald-300"
                  }`}
                >
                  {diffLabel}
                </span>
                <span
                  className={`block text-[8px] leading-tight ${
                    underPower ? "font-bold text-orange-300" : "text-[var(--dim)]"
                  }`}
                >
                  ⚔{formatPowerShort(rec)}
                  {underPower ? " 不足" : ""}
                </span>
              </button>
              <button
                type="button"
                disabled={!cleared || sweepLeft <= 0}
                onClick={() => sweep(lv)}
                aria-label={
                  !cleared
                    ? `第 ${lv.id} 关未通关，不能扫荡`
                    : sweepLeft <= 0
                      ? `第 ${lv.id} 关今日扫荡次数已用完`
                      : `一键扫荡第 ${lv.id} 关，今日还剩 ${sweepLeft} 次，立即获得金币 ${sweepReward?.coins}、碎片 ${sweepReward?.fragments}、水晶球 ${sweepReward?.crystalBalls}、宠物币 ${sweepReward?.petCoins}`
                }
                title={
                  sweepReward
                    ? `扫荡奖励：🪙${sweepReward.coins} 🧩${sweepReward.fragments} 🔮${sweepReward.crystalBalls} 🐾${sweepReward.petCoins}`
                    : "通关后可扫荡"
                }
                className={`mt-1 min-h-0 w-full rounded-md px-0.5 py-1 text-[10px] font-bold leading-tight transition ${
                  cleared && sweepLeft > 0
                    ? "bg-[var(--accent)] text-white hover:brightness-110"
                    : "bg-black/30 text-[var(--dim)]"
                } disabled:cursor-not-allowed disabled:opacity-60`}
              >
                {cleared
                  ? sweepLeft > 0
                    ? `扫荡 · 剩${sweepLeft}次`
                    : "扫荡 · 已用完"
                  : "扫荡 · 未通关"}
              </button>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
        共 200 关顺序解锁，守满上一关 30 波才能打下一关。每关只有一个固定难度：第 1–30 关普通、31–65 关困难、66–200
        关噩梦；难度标签只是分段，怪物的生命、伤害、数量和出怪速度都随关卡编号逐关平滑递增，通关奖励也随之递增。每关固定
        30 波：前 10 波只有小怪和普通怪，中段开始少量精英，后段精英增多；每关只有一只骨龙 Boss，只在最后一波（第 30
        波）出现。每波都有倒计时，倒计时结束下一波直接出发，不管上一波清没清完；失败时记录的波数以最早没打死的那波为准。
        通关不分星：通关全给奖励（金币、卡牌碎片、魔法水晶球、宠物币），失败按守住波数比例给。
        已通关关卡可一键扫荡（每关每天 {SWEEP_RUNS_PER_LEVEL_PER_DAY} 次，立即结算通关全额奖励，不改变通关进度，
        不重复发活动首通奖励）。75–125 关每关限时 3500
        秒、波间隔约 110 秒，125 关后限时 1500 秒、波间隔约 41 秒（Boss 波都剩约 300 秒），超时失败；场上怪物达到{" "}
        {MAX_FIELD_MONSTERS} 只时暂停出怪和波次倒计时，总限时照常走，怪减少后继续。排行榜分数 = 每关最佳守住波数 ×
        该关难度权重（普通 1、困难 2、噩梦 5）。
      </p>
    </section>
  );
}

// ---------- Rank panel ----------

function RankPanel(props: {
  leaderboard: { data: LeaderboardData | undefined; isPending: boolean; error: Error | null };
}) {
  const lb = props.leaderboard;
  const [tab, setTab] = useState<"score" | "power">("score");
  const medal = (rank: number) => (rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : rank);
  return (
    <section aria-label="排行榜" className="gothic-panel mt-3 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-display text-base font-bold">🏆 排行榜</h3>
        <div className="ml-auto flex gap-1.5" role="tablist" aria-label="排行榜类型">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "score"}
            onClick={() => setTab("score")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              tab === "score" ? "bg-[var(--accent-2)] text-amber-950" : "bg-[var(--surface-2)] text-[var(--dim)] hover:text-white"
            }`}
          >
            🌊 守塔分数
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "power"}
            onClick={() => setTab("power")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              tab === "power" ? "bg-[var(--accent-2)] text-amber-950" : "bg-[var(--surface-2)] text-[var(--dim)] hover:text-white"
            }`}
          >
            ⚔️ 总战力
          </button>
        </div>
      </div>
      <p className="mt-1 text-xs text-[var(--dim)]">
        {tab === "score" ? (
          <>
            按排行榜分数排名：分数 = 每关最佳守住波数 × 该关难度权重（第 1–30 关普通 ×1、31–65 关困难 ×2、66–200 关噩梦 ×5）。共{" "}
            {lb.data?.totalPlayers ?? 0} 名玩家
            {lb.data?.myRank ? `，你现在第 ${lb.data.myRank} 名` : ""}。
          </>
        ) : (
          <>
            按总战力排名：22 张卡的阶位全部计入（不管带不带）+ 当前装备的武器 + 抽奖加成 + 阵法三只宠物 + 武器核心宝石 + 穿上的 6 件衣服，满配 {formatPower(POWER_MAX_TOTAL)}。共{" "}
            {lb.data?.totalPlayers ?? 0} 名玩家
            {lb.data?.myPowerRank ? `，你现在第 ${lb.data.myPowerRank} 名` : ""}。
          </>
        )}
      </p>
      {lb.isPending && <p className="mt-2 text-sm text-[var(--dim)]">正在加载排行榜…</p>}
      {lb.error && <p className="mt-2 text-sm text-red-300">排行榜加载失败，返回首页再进来重试。</p>}
      {tab === "score" ? (
        <ol className="mt-2 divide-y divide-[var(--border)]">
          {lb.data?.entries.map((e) => (
            <li
              key={e.rank}
              className={`flex items-center gap-3 py-2 text-sm ${e.isMe ? "font-bold text-[var(--accent-2)]" : ""}`}
            >
              <span className="w-8 text-center font-display text-base">{medal(e.rank)}</span>
              <span className="min-w-0 flex-1 truncate">
                {e.username}
                {e.isMe && "（我）"}
              </span>
              <span className="font-bold text-[var(--accent-2)]">{e.score} 分</span>
              <span className="hidden text-[var(--dim)] @min-[640px]:inline">⚔ {formatPower(e.power)}</span>
              <span className="text-sky-300">🌊 {e.totalWaves} 波</span>
              <span className="text-[var(--dim)]">最高第 {e.highestLevel} 关</span>
            </li>
          ))}
        </ol>
      ) : (
        <ol className="mt-2 divide-y divide-[var(--border)]">
          {lb.data?.powerEntries.map((e) => (
            <li
              key={e.rank}
              className={`flex items-center gap-3 py-2 text-sm ${e.isMe ? "font-bold text-[var(--accent-2)]" : ""}`}
            >
              <span className="w-8 text-center font-display text-base">{medal(e.rank)}</span>
              <span className="min-w-0 flex-1 truncate">
                {e.username}
                {e.isMe && "（我）"}
              </span>
              <span className="font-display font-bold text-[var(--accent-2)]">⚔ {formatPower(e.power)}</span>
              <span className="text-[var(--dim)]">最高第 {e.highestLevel} 关</span>
            </li>
          ))}
        </ol>
      )}
      {lb.data && lb.data.entries.length === 0 && (
        <p className="mt-2 text-sm text-[var(--dim)]">还没有玩家上榜，先通关一关占个第一名。</p>
      )}
    </section>
  );
}

// ---------- Deck panel (home card selection + rank-ups) ----------

function DeckPanel(props: {
  save: SaveData;
  deck: number[];
  onToggleDeck: (id: number) => void;
  onRankUp: (kind: "skill" | "normal", id: number, star?: number) => boolean;
}) {
  const { save } = props;
  const [notice, setNotice] = useState("");
  return (
    <section aria-label="卡牌选择与升阶" className="mt-3">
      <p className="text-sm text-[var(--dim)]">
        卡牌碎片 <b className="text-[var(--accent-2)]">🧩 {save.fragments}</b>
        （每局结算发放，胜利更多）。碎片给卡牌升阶，阶位永久保存到账号存档：高级 / 传说卡一阶 → 五阶，
        普通卡每个星数（1/2/3/4 星）各自 1 阶 → 100 阶、分别升阶。技能卡升阶提升伤害 / 控制时长 / 范围并缩短冷却；普通卡升阶提升基础效果
        （5 阶是原来的 1.8 倍，之后每阶再 +3.5%，100 阶约 5.13 倍），战斗内的星级是在永久阶位之上的临时合成。
        16 张高级 / 传说卡 + 6 张普通卡的阶位全部计入总战力，不管本局带不带，升任何一张都涨战力。
      </p>
      {notice && (
        <p role="status" className="mt-2 rounded-lg bg-[var(--surface)] px-3 py-2 text-sm text-[var(--accent-2)]">
          {notice}
        </p>
      )}
      <h3 className="font-display mt-4 text-base font-bold">
        高级卡卡组（已选 {props.deck.length} / 8，点卡面带入或取消
        {props.deck.length >= 8 ? "；卡组已满，先点已选卡取消，再选别的" : ""}）
      </h3>
      <div className="mt-2 grid grid-cols-4 gap-1 @min-[640px]:grid-cols-6 @min-[1024px]:grid-cols-8">
        {SKILL_CARDS.map((card) => {
          const rank = save.skillRanks[card.id - 1] ?? 1;
          const selected = props.deck.includes(card.id);
          return (
            <div key={card.id} className="flex flex-col gap-1">
              <SkillCardFace
                card={card}
                rank={rank}
                variant="compact"
                selected={selected}
                ariaLabel={`${selected ? "取消选择" : "选择"}技能卡 ${card.name}`}
                onClick={() => props.onToggleDeck(card.id)}
              />
              <RankUpButton
                name={card.name}
                rank={rank}
                cost={rank < RANK_MAX ? skillRankUpCost(card, rank) : null}
                fragments={save.fragments}
                powerGain={skillCardPower(card, rank + 1) - skillCardPower(card, rank)}
                onRankUp={() => props.onRankUp("skill", card.id)}
                onDone={setNotice}
              />
            </div>
          );
        })}
      </div>
      <h3 className="font-display mt-5 text-base font-bold">普通卡成长（每星单独升阶 · 最高 100 阶）</h3>
      <p className="text-xs text-[var(--dim)]">
        普通卡在战斗中由右下角倒计时随机发放（你当前手牌上限 {currentHandLimit(save.lotteryLevels)} 张：新玩家基础 6 张，抽奖「手牌上限」3/5/8/10 级各 +1、最高 10 张；满手后右下角继续抽，抽到的直接丢弃、不存不合成，错过就没了），凑齐 3 张同名同星立刻自动合成升星（不用等满手，连锁合成），最高 4 星（1 星白、2 星蓝、3 星紫、4 星金，本局临时）；这里的阶位是永久成长，不同星数各自一条 1 → 100 阶、分别升阶，战斗里按手牌当前星数读对应阶位，换设备登录也不会丢。升阶消耗 4 + 当前阶位÷5 个碎片（1→2 阶 4 个，99→100 阶 23 个，升满一条约 1,346 个）；战力每条 5 阶 30,000、100 阶 60,000，6 张四星全满共 1,440,000。
      </p>
      <div className="mt-2 grid grid-cols-4 gap-1 @min-[640px]:grid-cols-6 @min-[1024px]:grid-cols-8">
        {NORMAL_CARDS.flatMap((card) =>
          Array.from({ length: NORMAL_STAR_MAX }, (_, i) => i + 1).map((star) => {
            const rank = normalRankOf(save.normalRanks, card.id, star);
            return (
              <div key={`${card.id}-${star}`} className="flex flex-col gap-1">
                <NormalCardFace card={card} star={star} rank={rank} variant="compact" />
                <RankUpButton
                  name={`${card.name}${star}星`}
                  rank={rank}
                  maxRank={NORMAL_RANK_MAX}
                  cost={rank < NORMAL_RANK_MAX ? normalRankUpCost(rank) : null}
                  fragments={save.fragments}
                  powerGain={normalCardPower(rank + 1) - normalCardPower(rank)}
                  onRankUp={() => props.onRankUp("normal", card.id, star)}
                  onDone={setNotice}
                />
              </div>
            );
          }),
        )}
      </div>
    </section>
  );
}

// ---------- Auth ----------

function AuthScreen(props: {
  onAuthed: (token: string, username: string, save: SaveData) => void;
}) {
  const keyboard = useGameKeyboard();
  const [mode, setMode] = useState<"login" | "register">("login");
  // Prefill the last username: after a manual logout or a truly
  // expired token, only the password needs retyping.
  const [username, setUsername] = useState(() => {
    try {
      return localStorage.getItem(USERNAME_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  // Refs mirror the fields: the landscape keyboard stores field
  // configs whose closures can predate typing, so submit reads the
  // refs (and the value the keyboard hands it), never stale state.
  const usernameRef = useRef(username);
  const passwordRef = useRef(password);
  const setUsernameBoth = (v: string) => {
    usernameRef.current = v;
    setUsername(v);
  };
  const setPasswordBoth = (v: string) => {
    passwordRef.current = v;
    setPassword(v);
  };

  const auth = useMutation({
    mutationFn: async (vars: { username: string; password: string }) => {
      // Timeout (2026-12-22): a hung login/register request must
      // surface as an error the player can retry, not a button
      // stuck pending forever. A register that timed out may still
      // have created the account server-side — say so.
      if (mode === "register")
        return await withTimeout(
          api.register(vars),
          15000,
          "注册请求超时，网络可能太慢。若账号其实已创建，切到「登录」试试。",
        );
      return await withTimeout(
        api.login(vars),
        15000,
        "登录请求超时，网络可能太慢，检查网络后再试一次。",
      );
    },
    onSuccess: (data) => props.onAuthed(data.token, data.username, data.save),
    onError: (e) => setError(e.message),
  });

  const submit = (typedPassword?: string) => {
    const name = usernameRef.current.trim();
    const pw = typedPassword ?? passwordRef.current;
    setError("");
    if (name.length < 2) {
      setError("用户名至少 2 个字符");
      return;
    }
    if (pw.length < 6) {
      setError("密码至少 6 位");
      return;
    }
    audio.unlock();
    auth.mutate({ username: name, password: pw });
  };

  const passwordConfig: GameFieldConfig = {
    id: "auth-password",
    label: "密码",
    value: password,
    placeholder: "至少 6 位",
    maxLength:
      mode === "register" ? FIELDS.register.password.maxLength : FIELDS.login.password.maxLength,
    mode: "en",
    password: true,
    submitLabel: mode === "login" ? "登录" : "注册",
    onChange: setPasswordBoth,
    onSubmit: (value) => submit(value),
  };
  const usernameConfig: GameFieldConfig = {
    id: "auth-username",
    label: "用户名",
    value: username,
    placeholder: "2–16 个字符，可用中文",
    maxLength:
      mode === "register" ? FIELDS.register.username.maxLength : FIELDS.login.username.maxLength,
    mode: "zh",
    filter: (ch) => /^[\p{L}\p{N}_]$/u.test(ch),
    submitLabel: "下一步",
    onChange: setUsernameBoth,
    onSubmit: () => keyboard.open(passwordConfig),
  };

  return (
    <div className="slim-scroll relative h-full overflow-y-auto bg-[var(--bg)] text-[var(--text)]">
      <CartoonSky className="absolute inset-0 h-full w-full" />
      {/* The login panel stays horizontal with the landscape game;
          typing happens on the in-game landscape keyboard
          (gameKeyboard.tsx), never the portrait system keyboard. */}
      <main className="relative mx-auto flex min-h-full w-full max-w-md flex-col justify-center px-4 py-3 @min-[640px]:max-w-4xl @min-[640px]:flex-row @min-[640px]:items-center @min-[640px]:gap-6">
        <div className="@min-[640px]:flex-1">
          <h1 className="whitespace-nowrap text-center font-display text-3xl font-bold tracking-wide text-white drop-shadow-lg @min-[640px]:text-left @min-[640px]:text-4xl">
            恶魔童话镇
          </h1>
          <p className="mt-1 text-center text-sm text-white/80 @min-[640px]:text-left">
            卡通童话夜 · 200 关 · 每关固定难度 · 强度逐关递增
          </p>
          <p className="mt-2 hidden max-w-sm text-[13px] leading-snug text-white/65 @min-[640px]:block">
            精灵法师立于童话镇高塔旁的石板路上，怪物分 30 波沿路压境。用 8 张高级卡与不断发放的普通卡守住高塔，守得越久分越高、登上排行榜。
          </p>
          <HeroElf className="mx-auto mt-2 h-44 drop-shadow-[0_6px_18px_rgba(56,189,248,0.35)] @min-[640px]:mx-0 @min-[640px]:mt-2 @min-[640px]:h-[min(15rem,42cqh)]" />
        </div>
        <div className="gothic-panel mt-4 p-4 @min-[640px]:mt-0 @min-[640px]:w-[380px] @min-[640px]:shrink-0">
          <div className="mb-3 grid grid-cols-2 gap-1 rounded-lg bg-black/30 p-1" role="tablist" aria-label="登录或注册">
            {(["login", "register"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => {
                  setMode(m);
                  setError("");
                }}
                className={`rounded-md py-2 text-sm font-bold transition ${
                  mode === m ? "bg-[var(--accent)] text-white" : "text-[var(--dim)] hover:text-white"
                }`}
              >
                {m === "login" ? "登录" : "注册新账号"}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="flex flex-col gap-2.5"
          >
            <div>
              <span className="mb-1 block text-sm text-[var(--dim)]">用户名</span>
              <GameTextField
                config={usernameConfig}
                className="w-full rounded-lg border border-[var(--border)] bg-black/30 px-3 py-2 text-white"
                placeholderClassName="text-white/35"
              />
            </div>
            <div>
              <span className="mb-1 block text-sm text-[var(--dim)]">密码</span>
              <GameTextField
                config={passwordConfig}
                className="w-full rounded-lg border border-[var(--border)] bg-black/30 px-3 py-2 text-white"
                placeholderClassName="text-white/35"
              />
            </div>
            {error && (
              <p role="alert" className="rounded-lg bg-red-950/70 px-3 py-2 text-sm text-red-200">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={auth.isPending}
              className="mt-1 rounded-lg bg-[var(--accent)] py-2.5 font-display text-base font-bold text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {auth.isPending ? "请稍候…" : mode === "login" ? "登录并读取云端存档" : "注册并开始守塔"}
            </button>
          </form>
          <p className="mt-2 text-center text-[11px] leading-snug text-[var(--dim)]">
            账号与存档保存在服务器上，换设备登录同一账号即可继续；密码加盐哈希存储。登录一次后自动记住，不用重登。
          </p>
        </div>
      </main>
    </div>
  );
}

// ---------- 特殊装备 · 开局抽卡匣 ----------
// One-time 600-coin purchase (price fitted to the existing shop:
// 寒霜法杖 450 / 雷霆法杖 650). Carried into formal levels, the
// daily dungeon and world challenge — never the training camp,
// which already deals every normal card at every star.
function SpecialGearPanel(props: {
  save: SaveData;
  onChange: (next: SavePayload) => void;
}) {
  const { save } = props;
  const [notice, setNotice] = useState("");
  const owned = save.specialGearOwned;
  const on = owned && save.specialGearOn;
  const buy = () => {
    if (owned) return;
    if (save.coins < SPECIAL_GEAR_PRICE) {
      setNotice(
        `金币不足：特殊装备需要 ${SPECIAL_GEAR_PRICE} 金币，你有 ${save.coins}。先闯关或扫荡已通关关卡赚金币。`,
      );
      return;
    }
    props.onChange({
      ...stripSave(save),
      coins: save.coins - SPECIAL_GEAR_PRICE,
      specialGearOwned: true,
      specialGearOn: true,
    });
    setNotice("已买下特殊装备 · 开局抽卡匣，并自动携带进下一场战斗。");
  };
  const toggle = () => {
    if (!owned) return;
    props.onChange({ ...stripSave(save), specialGearOn: !on });
    setNotice(
      on
        ? "已设为不携带：开局恢复原来的 3 张普通卡。"
        : "已携带：开局额外随机抽 6 张普通卡。",
    );
  };
  return (
    <div
      className="mt-2 rounded-xl border-[3px] border-[#241133] bg-[#4a3aa8] px-3 py-2.5 shadow-[0_3px_0_#241133]"
      aria-label={`特殊装备开局抽卡匣，${owned ? (on ? "已携带" : "已拥有，未携带") : `未购买，价格 ${SPECIAL_GEAR_PRICE} 金币`}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span aria-hidden className="text-xl">🎴</span>
        <span className="font-display text-sm font-bold">特殊装备 · 开局抽卡匣</span>
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
            on
              ? "bg-emerald-500 text-emerald-950"
              : owned
                ? "bg-slate-300 text-slate-900"
                : "bg-[var(--accent-2)] text-amber-950"
          }`}
        >
          {on ? "已携带" : owned ? "未携带" : `${SPECIAL_GEAR_PRICE} 金币`}
        </span>
      </div>
      <p className="mt-1 text-[11px] leading-snug text-[var(--dim)]">
        携带进正式关卡、每日副本、世界挑战时，开局在原有 3 张之外
        <b className="text-white">额外随机抽 {SPECIAL_GEAR_OPENING_CARDS} 张普通卡</b>
        （共 9 张）：元素随机，星级 1 星 {SPECIAL_GEAR_STAR_WEIGHTS[0]}% / 2 星{" "}
        {SPECIAL_GEAR_STAR_WEIGHTS[1]}% / 3 星 {SPECIAL_GEAR_STAR_WEIGHTS[2]}%，
        <b className="text-white">永不抽到 4 星</b>。抽到的卡正常进手牌、每张给对应元素
        5 颗粒、三张同名同星立刻合成；手牌超过上限时牌堆新抽到的牌按满手规则直接丢弃。
        训练营不叠加。一次性购买、永久拥有，可随时切换带或不带。
      </p>
      <p className="mt-1 text-[11px] leading-snug text-teal-200">
        🌪️ 风元素出口：释放技能卡时先扣卡面元素，缺口可用风元素自动抵扣，
        {WIND_SUBSTITUTE_RATE} 风抵 1 个缺口元素；对应元素足够时不扣风，顶部 CD 自动重放仍免费。
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {owned ? (
          <button
            type="button"
            onClick={toggle}
            aria-pressed={on}
            aria-label={on ? "特殊装备设为不携带" : "携带特殊装备开局抽卡匣"}
            className={`rounded-lg px-3.5 py-2 text-sm font-bold transition ${
              on
                ? "bg-emerald-600 text-white hover:brightness-110"
                : "bg-[var(--surface-2)] hover:text-[var(--accent-2)]"
            }`}
          >
            {on ? "✔ 已携带（点此不带）" : "携带特殊装备"}
          </button>
        ) : (
          <button
            type="button"
            onClick={buy}
            disabled={save.coins < SPECIAL_GEAR_PRICE}
            aria-label={`购买特殊装备开局抽卡匣，需要 ${SPECIAL_GEAR_PRICE} 金币，你有 ${save.coins} 金币`}
            className="rounded-lg bg-[var(--accent)] px-3.5 py-2 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-50"
          >
            购买并携带（{SPECIAL_GEAR_PRICE} 金币）
          </button>
        )}
        <span className="text-[11px] text-[var(--dim)]">
          🪙 金币 <b className="text-[var(--accent-2)]">{save.coins}</b>
          {!owned && save.coins < SPECIAL_GEAR_PRICE
            ? `，还差 ${SPECIAL_GEAR_PRICE - save.coins}`
            : ""}
        </span>
      </div>
      {notice && (
        <p role="status" className="mt-2 rounded-lg bg-black/30 px-2.5 py-1.5 text-xs text-[var(--accent-2)]">
          {notice}
        </p>
      )}
    </div>
  );
}

// ---------- Deck / pre-battle ----------

function DeckScreen(props: {
  level: LevelDef;
  progress: SaveData["progress"];
  deck: number[];
  onToggleDeck: (id: number) => void;
  weapon: ReturnType<typeof weaponById>;
  towerMax: number;
  skillRanks: number[];
  fragments: number;
  lotteryLevels?: number[];
  myPower: number;
  save: SaveData | null;
  onPersist: (next: SavePayload) => void;
  onRankUp: (id: number) => boolean;
  onBack: () => void;
  onStart: () => void;
}) {
  const { level } = props;
  const [notice, setNotice] = useState("");
  const waves = useMemo(() => buildWaves(level.id), [level.id]);
  const flatQueue = useMemo(() => waves.flat(), [waves]);
  const bossCount = flatQueue.filter((q) => q === "boss").length;
  const diff = DIFFICULTIES[difficultyForLevel(level.id)];
  const scaling = levelScaling(level.id);
  const smallBuff = monsterBuffs(level.id, WAVES_PER_LEVEL, "小怪");
  const eliteBuff = monsterBuffs(level.id, WAVES_PER_LEVEL, "精英");
  const bossBuff = monsterBuffs(level.id, WAVES_PER_LEVEL, "Boss");
  const myWaves = wavesAt(props.progress, level.id);
  const myCleared = myWaves >= WAVES_PER_LEVEL;



  return (
    <div className="flex min-h-0 flex-1 flex-col @min-[640px]:flex-row">
      {/* Left rail: level, difficulty, start (landscape layout) */}
      <aside className="slim-scroll shrink-0 px-3 pb-2 pt-3 @min-[640px]:w-80 @min-[640px]:overflow-y-auto @min-[640px]:pb-3">
        <button
          type="button"
          onClick={props.onBack}
          className="rounded-lg bg-[var(--surface)] px-3 py-2 text-sm text-[var(--dim)] transition hover:text-white"
        >
          ← 返回首页
        </button>
        <h2 className="font-display mt-3 text-2xl font-bold">
          {level.name} · {level.chapter}
        </h2>
        <p className="mt-1 text-sm leading-snug text-[var(--dim)]">
          本关怪物：{level.monsterNames.join("、")}
          {bossCount > 0 && `，以及 ${bossCount} 只骨龙 Boss（只在第 ${WAVES_PER_LEVEL} 波）`}。共 {WAVES_PER_LEVEL} 波 · {flatQueue.length} 只怪物
          （前 10 波无精英，中段少量精英，后段精英增多）。
          当前武器：{props.weapon.icon} {props.weapon.name}（伤害 {formatCombatNumber(props.weapon.dmg * COMBAT_SCALE)}）· 高塔生命 {formatCombatNumber(props.towerMax)}
        </p>
        <h3 className="font-display mt-4 text-base font-bold">本关难度</h3>
        <div
          className={`mt-2 rounded-xl border px-3 py-2.5 ${
            diff.key === "nightmare"
              ? "border-red-400 bg-red-950/70"
              : diff.key === "hard"
                ? "border-orange-400/70 bg-orange-950/40"
                : "border-[var(--accent)] bg-[#2a2150]"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="font-display text-base font-bold">
              {diff.key === "nightmare" ? "💀 " : ""}{diff.label}
            </span>
            <span className="text-xs text-sky-300">{myCleared ? "✔ 已通关" : myWaves > 0 ? `最佳 ${myWaves}/${WAVES_PER_LEVEL} 波` : ""}</span>
            <span className="text-[11px] text-[var(--dim)]">每关固定，不可更改</span>
          </div>
          <div className="mt-0.5 text-[11px] leading-snug text-[var(--dim)]">
            {diff.desc}；通关奖励 ×{scaling.rewardMul.toFixed(1)}，排行榜分数权重 ×{diff.scoreWeight}
            {levelTimeLimit(level.id) !== null &&
              `；⏱ 本关限时 ${levelTimeLimit(level.id)} 秒（${Math.floor((levelTimeLimit(level.id) ?? 0) / 60)} 分钟），波间隔约 ${waveIntervalSeconds(level.id)} 秒，Boss 波剩约 300 秒，超时失败；场上怪满 ${MAX_FIELD_MONSTERS} 只暂停出怪和波次倒计时，总限时照常走`}
          </div>
        </div>
        {/* Reward preview: full clear pays everything; a loss pays
            the same reward scaled by waves held / 30. */}
        {(() => {
          const lot = lotteryStats(props.lotteryLevels);
          const fullCoins = coinReward(true, WAVES_PER_LEVEL, level.id, lot.coinGain);
          const fullFrags = Math.round(fullFragmentReward(level.id) * (1 + lot.fragmentGain));
          const fullBalls = fullCrystalBallReward(level.id);
          const at = (held: number) =>
            `守住 ${held} 波：🪙 +${coinReward(false, held, level.id, lot.coinGain)} · 🧩 +${Math.round(fragmentReward(false, held, level.id) * (1 + lot.fragmentGain))} · 🔮 +${crystalBallReward(false, held, level.id)}`;
          return (
            <div
              className="mt-2 rounded-xl border border-[var(--border)] bg-black/20 px-3 py-2.5"
              aria-label={`本关奖励预览：通关全给金币 ${fullCoins}、卡牌碎片 ${fullFrags}、魔法水晶球 ${fullBalls} 个；失败按守住波数比例给，${at(10)}；${at(20)}；${at(29)}`}
            >
              <div className="font-display text-sm font-bold">
                🎁 通关奖励（全给）：🪙 +{fullCoins} · 🧩 +{fullFrags} · 🔮 +{fullBalls}
              </div>
              <div className="mt-0.5 text-[11px] leading-snug text-[var(--dim)]">
                通关不分星，守满 30 波全给；失败按守住波数比例给（另加击杀金币），波数以最早没打死的那波为准：
                <br />
                {at(10)}；{at(20)}；{at(29)}。
              </div>
            </div>
          );
        })()}
        {(() => {
          const rec = recommendedPower(level.id);
          const under = props.myPower < rec;
          return (
            <div
              role={under ? "alert" : undefined}
              className={`mt-2 rounded-xl border px-3 py-2.5 ${
                under ? "border-orange-400 bg-orange-950/50" : "border-emerald-700 bg-emerald-950/40"
              }`}
            >
              <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="font-display font-bold">⚔ 推荐战力 {formatPower(rec)}</span>
                <span className="text-xs text-[var(--dim)]">我的战力 {formatPower(props.myPower)}</span>
              </div>
              <div className={`mt-0.5 text-xs leading-snug ${under ? "font-bold text-orange-200" : "text-emerald-200"}`}>
                {under
                  ? `⚠️ 战力不足，还差 ${formatPower(rec - props.myPower)}。建议先升阶卡牌或换更强武器再来，也可以直接硬闯。`
                  : "✅ 战力达标，放心开打。"}
              </div>
            </div>
          );
        })()}
        <p className="mt-3 text-xs leading-snug text-[var(--dim)]">
          本关强度（随关卡逐关、逐波平滑递增，无断崖）：怪物整体强度 ×{scaling.strengthMult.toFixed(2)}（相对增强前，生命与伤害各分摊其平方根；
          曲线为 1 关 ×0.85、30 关 ×1.34、65 关 ×2.23、100 关 ×3.29、150 关后 ×5.00），含关卡成长的生命系数 ×{scaling.hpMul.toFixed(2)}、
          伤害系数 ×{scaling.dmgMul.toFixed(2)}、数量 ×{scaling.countMul.toFixed(2)}。
          本关末波三层抗性：小怪术法护体 {smallBuff.coreWardPct}%（后期最高 98%，常规伤害打不死、靠武器核心「术法灭小」概率秒杀）；
          精英韧性 {eliteBuff.eliteWardPct}%、抗控 {eliteBuff.ctrlResist}%（后期最高 60%/78%，不吃秒杀，靠高塔硬抗、控制链拖住、传说卡多轮灌死）；
          Boss 在整体强度外另有一档（本关生命 ×{scaling.bossExtraHpMult.toFixed(2)}、伤害 ×{scaling.bossExtraDmgMult.toFixed(2)}，
          前期为削弱档、后期最高 +62%/+25%），常驻比例免伤 {scaling.bossWardPct}%（1 关 {Math.round(BOSS_WARD_BASE * 100)}% → 200 关 {Math.round(BOSS_DAMAGE_IMMUNITY * 100)}%，
          每一击都先免疫掉该比例再扣血，抗控 {bossBuff.ctrlResist}%、最高 85%），后期两张传说卡秒不掉，必须走倒计时/CD 循环；同一张卡叠多道循环时，
          后叠的循环强度逐道递减（第二道 78%、第三道 61%……）。
          卡牌碎片 🧩 {props.fragments}，可在卡面下方直接升阶。
        </p>
        {props.save && (
          <SpecialGearPanel save={props.save} onChange={props.onPersist} />
        )}
        {notice && (
          <p role="status" className="mt-2 rounded-lg bg-[var(--surface)] px-3 py-2 text-sm text-[var(--accent-2)]">
            {notice}
          </p>
        )}
        <button
          type="button"
          disabled={props.deck.length !== 8}
          onClick={props.onStart}
          className="font-display mt-4 w-full rounded-xl bg-[var(--accent)] py-3.5 text-lg font-bold text-white transition hover:brightness-110 disabled:opacity-40"
        >
          {props.deck.length === 8
            ? `开始战斗（${level.name} · ${diff.label}）`
            : `还差 ${8 - props.deck.length} 张卡`}
        </button>
      </aside>
      {/* Right: the 16 skill cards as modeled faces with ranks */}
      <div className="slim-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-4 @min-[640px]:pt-3">
        <ReactionGuide compact />
        <h3 className="font-display mt-3 text-base font-bold">
          选择 8 张高级卡带入本关（已选 {props.deck.length} / 8）
        </h3>
        <div className="mt-2 grid grid-cols-4 gap-1 @min-[768px]:grid-cols-6 @min-[1280px]:grid-cols-8">
          {SKILL_CARDS.map((card) => {
            const selected = props.deck.includes(card.id);
            const rank = props.skillRanks[card.id - 1] ?? 1;
            return (
              <div key={card.id} className="flex flex-col gap-1">
                <SkillCardFace
                  card={card}
                  rank={rank}
                  variant="compact"
                  selected={selected}
                  ariaLabel={`${selected ? "取消选择" : "选择"}技能卡 ${card.name}`}
                  onClick={() => props.onToggleDeck(card.id)}
                />
                <RankUpButton
                  name={card.name}
                  rank={rank}
                  cost={rank < RANK_MAX ? skillRankUpCost(card, rank) : null}
                  fragments={props.fragments}
                  powerGain={skillCardPower(card, rank + 1) - skillCardPower(card, rank)}
                  onRankUp={() => props.onRankUp(card.id)}
                  onDone={setNotice}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ---------- Shop ----------

function ShopPanel(props: { save: SaveData; onChange: (next: SavePayload) => void }) {
  const { save } = props;
  const [notice, setNotice] = useState("");
  const upgradeCost = save.towerLevel < 10 ? TOWER_UPGRADE_COST(save.towerLevel) : null;
  const nextHp = TOWER_BASE_HP + save.towerLevel * TOWER_HP_PER_LEVEL;

  const buy = (w: (typeof WEAPONS)[number]) => {
    const delta = weaponPower(w.id) - weaponPower(save.equippedWeapon);
    const deltaText = delta === 0 ? "" : `，总战力 ${delta > 0 ? "+" : "−"}${formatPower(Math.abs(delta))}`;
    if (save.weapons.includes(w.id)) {
      props.onChange({ ...stripSave(save), equippedWeapon: w.id });
      setNotice(`已装备 ${w.name}${deltaText}`);
      return;
    }
    if (save.coins < w.cost) {
      setNotice(`金币不足：${w.name} 需要 ${w.cost} 金币，你有 ${save.coins}`);
      return;
    }
    props.onChange({
      ...stripSave(save),
      coins: save.coins - w.cost,
      weapons: [...save.weapons, w.id],
      equippedWeapon: w.id,
    });
    setNotice(`已购买并装备 ${w.name}${deltaText}`);
  };

  const upgradeTower = () => {
    if (upgradeCost === null) return;
    if (save.coins < upgradeCost) {
      setNotice(`金币不足：升级高塔需要 ${upgradeCost} 金币，你有 ${save.coins}`);
      return;
    }
    props.onChange({
      ...stripSave(save),
      coins: save.coins - upgradeCost,
      towerLevel: save.towerLevel + 1,
    });
    setNotice(`高塔已升到 ${save.towerLevel + 1} 级，生命提升到 ${formatCombatNumber(nextHp)}`);
  };

  return (
    <section aria-label="武器商店" className="mt-3">
      <div className="gothic-panel flex flex-wrap items-center gap-3 p-3">
        <div className="min-w-0 flex-1">
          <div className="font-display font-bold">🏰 高塔升级（当前 {save.towerLevel} 级）</div>
          <div className="text-xs text-[var(--dim)]">
            {upgradeCost !== null
              ? `升级后高塔生命 ${formatCombatNumber(TOWER_BASE_HP + (save.towerLevel - 1) * TOWER_HP_PER_LEVEL)} → ${formatCombatNumber(nextHp)}，需要 ${upgradeCost} 金币（另吃抽奖/宝石/衣服的百分比加成）`
              : `高塔已满级，基础生命 ${formatCombatNumber(TOWER_BASE_HP + 9 * TOWER_HP_PER_LEVEL)}（另吃抽奖/宝石/衣服的百分比加成，满配 15.97亿）`}
          </div>
        </div>
        <div className="text-sm">
          金币 <b className="text-[var(--accent-2)]">{save.coins}</b>
        </div>
        <button
          type="button"
          disabled={upgradeCost === null}
          onClick={upgradeTower}
          aria-label="升级高塔"
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-40"
        >
          {upgradeCost !== null ? `升级（${upgradeCost} 金币）` : "已满级"}
        </button>
      </div>
      {notice && (
        <p role="status" className="mt-2 rounded-lg bg-[var(--surface)] px-3 py-2 text-sm text-[var(--accent-2)]">
          {notice}
        </p>
      )}
      <SpecialGearPanel save={save} onChange={props.onChange} />
      <div className="mt-2 grid grid-cols-1 gap-2 @min-[640px]:grid-cols-2 @min-[1024px]:grid-cols-3">
        {WEAPONS.map((w) => {
          const owned = save.weapons.includes(w.id);
          const equipped = save.equippedWeapon === w.id;
          return (
            <div key={w.id} className="gothic-panel p-3">
              <div className="flex items-center gap-2">
                <span className="text-2xl">{w.icon}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold">
                    {w.name}
                    {w.activity && (
                      <span className="ml-1.5 rounded bg-amber-400 px-1 py-0.5 text-[10px] font-bold text-amber-950">活动</span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--dim)]">
                    伤害 {formatCombatNumber(w.dmg * COMBAT_SCALE)} · 攻速间隔 {w.rate} 秒 · 战力{" "}
                    <b className="text-[var(--accent-2)]">{formatPower(weaponPower(w.id))}</b>
                  </div>
                </div>
              </div>
              <p className="mt-1.5 text-xs leading-snug text-[var(--dim)]">{w.desc}</p>
              <button
                type="button"
                onClick={() => buy(w)}
                disabled={equipped || (w.activity === true && !owned)}
                aria-label={owned ? `装备 ${w.name}` : `购买 ${w.name}`}
                className={`mt-2 w-full rounded-lg py-2 text-sm font-bold transition ${
                  equipped
                    ? "bg-emerald-800 text-emerald-100"
                    : w.activity && !owned
                      ? "bg-[var(--surface-2)] text-[var(--dim)]"
                      : "bg-[var(--accent)] text-white hover:brightness-110"
                }`}
              >
                {equipped
                  ? "已装备"
                  : owned
                    ? "装备"
                    : w.activity
                      ? "通关活动关卡领取"
                      : `购买（${w.cost} 金币）`}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------- Codex ----------
// All three codex sections share the monster-codex entry style:
// a gothic panel with a 52px portrait thumb on the left, name + meta
// line + stat line beside it, and the description underneath. The
// codex is view-only — cards are NOT ranked up here; 升阶 lives only
// in 卡牌选择 (DeckPanel / pre-battle DeckScreen).

function CardCodexThumb(props: { kind: "skill" | "normal"; id: number; label: string }) {
  return (
    <span
      role="img"
      aria-label={props.label}
      className="flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-xl border-[3px] border-[#241133] bg-[#4a3aa8] shadow-[0_3px_0_#241133]"
    >
      <CardMotif kind={props.kind} id={props.id} className="h-[92%] w-[92%]" />
    </span>
  );
}

function CodexPanel(props: { save: SaveData }) {
  const { save } = props;
  const seenSet = new Set(save.seenMonsters);
  return (
    <section aria-label="图鉴" className="mt-3 flex flex-col gap-4">
      <ReactionGuide />
      <div>
        <h3 className="font-display text-base font-bold">怪物图鉴（已遇见 {save.seenMonsters.length} / {Object.keys(MONSTER_TYPES).length}）</h3>
        <p className="mt-1 text-xs leading-snug text-[var(--dim)]">
          怪物强度按关卡曲线爬坡，不是一上来就五倍：整体强度相对增强前为 1 关 ×0.85、10 关 ×0.96、30 关 ×1.34、65 关 ×2.23、100 关 ×3.29、
          150 关后 ×5.00（生命与伤害各分摊其平方根，后期各 ×√5≈2.24，乘积为五倍）。下方生命/伤害为基础值，另随关卡成长与强度曲线放大。
          后期 Buff（随关卡与波数平滑递增，战斗中显示在怪物头顶），三层分工不同，前期抗性都很低、后期才拉满：
          <b>小怪</b>生命最高 +650% 并带<b>术法护体</b>（最高免疫 98% 常规伤害，平 A/卡牌/持续伤害/宠物伤害都只能刮痧），
          主要靠武器核心（术法核心）的「术法灭小」宝石让平 A 概率直接秒杀，卡牌负责控制拖时间；
          <b>普通怪</b>不吃秒杀、也没有护体/韧性，靠平 A 与卡牌正常打死，血量与伤害随强度曲线同步爬坡；
          <b>精英</b>不吃秒杀，生命最高 +750%、<b>精英韧性</b>最高免疫 60% 常规伤害、抗控最高 78%、伤害最高 +20%、移速最高 +15%，
          只能靠高塔血量硬抗、削抗加控制链拖住、传说卡多轮 CD 把伤害灌死；<b>Boss</b>也不吃秒杀，在强度曲线之外另有一档（前期为削弱档：生命 ×0.70、伤害 ×0.75，150 关后最高 +62% 生命、+25% 伤害），精英占比也随关卡爬坡（前期约为后期四成），
          常驻<b>比例免伤</b>（1 关 {Math.round(BOSS_WARD_BASE * 100)}% → 30 关 22% → 65 关 39% → 100 关 56% → 150 关 82% → 200 关末波 {Math.round(BOSS_DAMAGE_IMMUNITY * 100)}%，每一击都先免疫掉该比例再扣血，从出场到死亡一直有），
          两张传说卡直接秒不掉，必须走倒计时/CD 循环；同一张卡叠多道循环时后叠的强度逐道递减（78%/道）。所有怪物另有平 A 减伤（最高 35%）；Boss 抗控最高 85%，只有 150 关后最后一波的 Boss
          完全免疫硬控制（减速仍有效）。每关第 30 波（最后一波）只有一只骨龙 Boss。被硬控的怪物不能移动、不能攻击，还会持续掉血。
        </p>
        <div className="mt-2 grid grid-cols-1 gap-2 @min-[640px]:grid-cols-2 @min-[1024px]:grid-cols-3">
          {Object.values(MONSTER_TYPES).map((m) => {
            const seen = seenSet.has(m.key);
            const late = monsterBuffs(200, WAVES_PER_LEVEL, m.tier);
            // Raw base stats before per-level growth and the
            // strength curve (level 1 sits at these values; the
            // late x5 split and Boss tier multiply on top).
            const baseHp = m.hp * COMBAT_SCALE;
            const baseDmg = m.dmg * COMBAT_SCALE;
            const baseShield = (m.shield ?? 0) * COMBAT_SCALE;
            return (
              <div key={m.key} className={`gothic-panel p-3 ${seen ? "" : "opacity-55"}`}>
                <div className="flex items-center gap-2">
                  <MonsterPortrait type={m.key} seen={seen} />
                  <div>
                    <div className="font-bold">{seen ? m.name : "？？？"}</div>
                    <div className="text-[11px] text-[var(--dim)]">
                      {seen ? `建模：${m.model} · ` : ""}{m.tier} · {m.kind} · 基础生命 {formatCombatNumber(baseHp)} · 基础伤害 {formatCombatNumber(baseDmg)}
                      {baseShield ? ` · 基础护盾 ${formatCombatNumber(baseShield)}` : ""}
                    </div>
                    {seen && m.key === "worldboss" ? (
                      <div className="text-[11px] text-violet-300">
                        世界挑战专属：王座站桩不移动 · 远程星核弹打真实高塔 · 常驻免伤 50%（不套 200 关 Boss 的 90%）·
                        抗控 85% · 击退/龙卷/放逐挪不动它 · 不吃秒杀
                      </div>
                    ) : seen ? (
                      <div className="text-[11px] text-violet-300">
                        后期 Buff（200 关末波）：生命 +{late.hpPct}% · 平A减伤 {late.aaResist}%
                        {late.coreWardPct > 0 && ` · 术法护体 ${late.coreWardPct}%（靠术法灭小秒杀）`}
                        {late.eliteWardPct > 0 && ` · 精英韧性 ${late.eliteWardPct}%`}
                        {m.tier === "精英" && ` · 伤害 +${Math.round((late.damageMul - 1) * 100)}% · 移速 +${Math.round((late.speedMul - 1) * 100)}% · 不吃秒杀`}
                        {late.ctrlResist > 0 && ` · 抗控 ${late.ctrlResist}%`}
                        {late.ctrlImmune && " · 硬控免疫"}
                        {m.tier === "Boss" && ` · 常驻免伤 ${late.bossWardPct}%（1 关 ${Math.round(BOSS_WARD_BASE * 100)}% 起，随关卡爬坡）· 额外伤害 +${Math.round((late.damageMul - 1) * 100)}% · 移速 +${Math.round((late.speedMul - 1) * 100)}% · 不吃秒杀`}
                      </div>
                    ) : null}
                  </div>
                </div>
                <p className="mt-1 text-xs leading-snug text-[var(--dim)]">
                  {seen ? m.desc : "在战斗中遇见后解锁图鉴。"}
                </p>
              </div>
            );
          })}
        </div>
      </div>
      <div>
        <h3 className="font-display text-base font-bold">普通卡图鉴（共 {NORMAL_CARDS.length} 张 · 含永久阶位）</h3>
        <p className="mt-1 text-xs text-[var(--dim)]">
          战斗中由倒计时随机发放（你当前手牌上限 {currentHandLimit(save.lotteryLevels)} 张：新玩家基础 6 张，抽奖「手牌上限」3/5/8/10 级各 +1、最高 10 张；满手继续抽、抽到直接丢弃）；阶位是永久成长，星级是本局内凑齐 3 张同名同星立刻自动合成的临时强化（最高 4 星：1 白、2 蓝、3 紫、4 金），以永久阶位为基础。图鉴只供查看，升阶请去「卡牌选择」。
        </p>
        <div className="mt-2 grid grid-cols-1 gap-2 @min-[640px]:grid-cols-2 @min-[1024px]:grid-cols-3">
          {NORMAL_CARDS.map((c) => {
            const rank = normalRankOf(save.normalRanks, c.id, 1);
            return (
              <div key={c.id} className="gothic-panel p-3">
                <div className="flex items-center gap-2">
                  <CardCodexThumb kind="normal" id={c.id} label={`普通卡 ${c.name} 卡图`} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-bold">{c.icon} {c.name}</span>
                      <RankPips rank={rank} max={NORMAL_RANK_MAX} />
                    </div>
                    <div className="text-[11px] text-[var(--dim)]">
                      普通卡 · {TARGET_LABEL[c.target]} · 每星单独升阶（最高 {NORMAL_RANK_MAX} 阶）
                    </div>
                    <div className="text-[11px] text-[var(--dim)]">
                      永久阶位：
                      {Array.from({ length: NORMAL_STAR_MAX }, (_, i) => i + 1)
                        .map((star) => `${star}星${normalRankLabel(normalRankOf(save.normalRanks, c.id, star))}`)
                        .join(" · ")}
                    </div>
                    <div className="text-[11px] text-sky-200/90">{normalStatLine(c.id, 1, rank)}</div>
                  </div>
                </div>
                <p className="mt-1 text-xs leading-snug text-[var(--dim)]">{c.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
      <div>
        <h3 className="font-display text-base font-bold">高级卡图鉴（共 {SKILL_CARDS.length} 张，每场选 8 张 · 含永久阶位）</h3>
        <p className="mt-1 text-xs text-[var(--dim)]">图鉴只供查看，升阶请去「卡牌选择」。</p>
        <div className="mt-2 grid grid-cols-1 gap-2 @min-[640px]:grid-cols-2 @min-[1024px]:grid-cols-3">
          {SKILL_CARDS.map((c) => {
            const rank = save.skillRanks[c.id - 1] ?? 1;
            return (
              <div key={c.id} className="gothic-panel p-3">
                <div className="flex items-center gap-2">
                  <CardCodexThumb kind="skill" id={c.id} label={`技能卡 ${c.name} 卡图`} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-bold">{c.icon} {c.name}</span>
                      <RankPips rank={rank} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-[var(--dim)]">
                      <span>
                        {c.tier} · {c.type} · {TARGET_LABEL[c.target]} · 冷却 {c.cd} 秒 · 永久{RANK_NAMES[rank - 1]}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-[var(--dim)]">
                      <span>每次释放消耗</span>
                      <CostGlyphs cardId={c.id} className="text-[11px]" />
                      <span className="text-sky-200/90">{skillStatLine(c.id, rank)}</span>
                    </div>
                  </div>
                </div>
                <p className="mt-1 text-xs leading-snug text-[var(--dim)]">{c.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ---------- Activities ----------

function ActivityPanel(props: { save: SaveData; onChange: (next: SavePayload) => void }) {
  const { save } = props;
  const claim = (a: (typeof ACTIVITIES)[number]) => {
    const next: SavePayload = {
      ...stripSave(save),
      activitiesClaimed: [...save.activitiesClaimed, a.level],
    };
    if (a.coins) next.coins = save.coins + a.coins;
    if (a.petCoins) next.petCoins = save.petCoins + a.petCoins;
    if (a.weapon !== undefined && !save.weapons.includes(a.weapon)) {
      next.weapons = [...save.weapons, a.weapon];
    }
    props.onChange(next);
  };
  return (
    <section aria-label="活动奖励" className="gothic-panel mt-3 p-3">
      <h3 className="font-display text-base font-bold">🎁 活动奖励</h3>
      <ul className="mt-2 flex flex-col gap-2">
        {ACTIVITIES.map((a) => {
          const done = anyCleared(save.progress, a.level);
          const claimed = save.activitiesClaimed.includes(a.level);
          return (
            <li key={a.level} className="flex items-center gap-3 rounded-lg bg-black/20 px-3 py-2.5">
              <span className="min-w-0 flex-1 text-sm">{a.text}</span>
              <span className="shrink-0 text-xs text-[var(--dim)]">
                {claimed ? "已领取" : done ? "可领取" : "未完成（任意难度通关即可）"}
              </span>
              <button
                type="button"
                disabled={!done || claimed}
                onClick={() => claim(a)}
                aria-label={`领取活动奖励：${a.text}`}
                className="shrink-0 rounded-lg bg-amber-400 px-3 py-1.5 text-sm font-bold text-amber-950 transition disabled:bg-[var(--surface-2)] disabled:text-[var(--dim)]"
              >
                {claimed ? "已领取" : "领取"}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------- Result ----------

function ResultScreen(props: {
  result: ResultInfo;
  onReplay: () => void;
  onNextLevel: (() => void) | null;
  onDungeonAgain: (() => void) | null;
  onChallengeAgain: (() => void) | null;
  onHall: () => void;
}) {
  const r = props.result;
  const diff = DIFFICULTIES[r.difficulty];
  const scaling = levelScaling(r.level.id);
  return (
    <main className="slim-scroll mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col items-center gap-5 overflow-y-auto px-4 py-6 text-center @min-[640px]:flex-row @min-[640px]:items-start @min-[640px]:text-left">
      <div className="flex w-full flex-col items-center @min-[640px]:w-1/2 @min-[640px]:items-start">
        <div className="text-5xl">{r.won ? "🏆" : r.timedOut ? "⏰" : "💀"}</div>
        <h2 className="font-display mt-3 text-3xl font-bold">
          {r.challenge
            ? "世界挑战 · 输出结算"
            : r.dungeon
              ? r.won
                ? "每日副本 · 通关"
                : "每日副本 · 结算"
              : r.won
                ? "守塔成功 · 通关"
                : r.timedOut
                  ? "超时失败"
                  : "高塔陷落"}
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {r.challenge
            ? `全服共打星渊魔君（站桩远程，高塔血量清空本场结束、伤害照常计入）· ${r.challengeRunsLeft && r.challengeRunsLeft > 0 ? `今天还剩 ${r.challengeRunsLeft} 次` : "今天 3 次已打完，明天再来"}`
            : r.dungeon
              ? `每日副本（按${r.level.name}强度）· ${r.dungeonRunsLeft && r.dungeonRunsLeft > 0 ? `今天还剩 ${r.dungeonRunsLeft} 次` : "今天 3 次已打完，明天再来"}`
              : `${r.level.name} · ${r.level.chapter} · ${diff.label}难度`}
        </p>
        {r.challenge ? (
          <div
            className="mt-3 text-xl font-bold text-rose-200"
            aria-label={`本场对星渊魔君造成 ${formatCombatNumber(r.challengeDamage ?? 0)} 点伤害`}
          >
            🌍 本场伤害 {formatCombatNumber(r.challengeDamage ?? 0)}
          </div>
        ) : (
          <div className="mt-3 text-xl font-bold text-sky-200" aria-label={`守住 ${r.wavesCleared} / ${r.totalWaves} 波`}>
            🌊 守住 {r.wavesCleared} / {r.totalWaves} 波
            {r.won ? " · 全波守住！" : ""}
          </div>
        )}
        <div className="gothic-panel mt-5 w-full p-4 text-left text-sm leading-7">
          <div>
            击杀金币：<b className="text-[var(--accent-2)]">🪙 +{r.coinsEarned}</b>
          </div>
          <div aria-label={`本局元素反应触发 ${r.reactionCount} 次`}>
            🌈 元素反应：<b className="text-[var(--accent-2)]">触发 {r.reactionCount} 次</b>
            {r.reactionCount > 0 ? (
              <span className="text-[var(--dim)]">
                （{REACTIONS.filter((x) => (r.reactionCounts[x.key] ?? 0) > 0)
                  .map((x) => `${x.name}×${r.reactionCounts[x.key]}`)
                  .join(" · ")}）
              </span>
            ) : (
              <span className="text-[var(--dim)]">（连着释放不同元素的卡进连锁池，再放配对卡命中，系统自动同时触发，图鉴里有五种配对说明）</span>
            )}
          </div>
          {!r.dungeon && !r.challenge && (
            <>
              <div>
                {r.won ? "通关奖励" : `失败奖励（守住 ${r.wavesCleared}/${r.totalWaves} 波，按波数比例）`}：
                <b className="text-[var(--accent-2)]">🪙 +{r.reward}</b>
                <span className="text-[var(--dim)]">（含关卡奖励 ×{scaling.rewardMul.toFixed(1)} 加成）</span>
              </div>
              <div>
                卡牌碎片：<b className="text-[var(--accent-2)]">🧩 +{r.fragmentsGained}</b>
                <span className="text-[var(--dim)]">（用于普通卡与技能卡升阶）</span>
              </div>
              <div>
                魔法水晶球：<b className="text-[var(--accent-2)]">🔮 +{r.ballsGained}</b>
                <span className="text-[var(--dim)]">（去抽奖加成里 1 球抽 1 次）</span>
              </div>
            </>
          )}
          {!r.challenge && (
          <div>
            宠物币：<b className="text-[var(--accent-2)]">🐾 +{r.petCoinsGained}</b>
            <span className="text-[var(--dim)]">
              （{r.dungeon ? `每日副本奖励${r.bossKills > 0 ? ` + 击杀 Boss ${r.bossKills} 只` : ""}` : `通关结算${r.bossKills > 0 ? ` + 击杀 Boss ${r.bossKills} 只 ×${PET_COIN_BOSS_KILL}` : ""}`}，去宠物商店买宠物吞噬升境界）
            </span>
          </div>
          )}
          {r.challenge && (
            <div>
              {r.challengeReportError ? (
                <div className="text-rose-300">
                  ⚠️ 本场伤害上报失败（{r.challengeReportError}），没有计入全服血条和排行榜。
                </div>
              ) : (
                <>
                  <div>
                    计入全服血条：
                    <b className="text-[var(--accent-2)]">
                      {" "}
                      -{formatCombatNumber(r.challengeCounted ?? 0)} 点
                    </b>
                    {(r.challengeCounted ?? 0) === 0 && (
                      <span className="text-[var(--dim)]">
                        （管理员测验号伤害不计入血条和排行榜）
                      </span>
                    )}
                  </div>
                  <div>
                    本周期我的总伤害：
                    <b className="text-[var(--accent-2)]">
                      {" "}
                      {formatCombatNumber(r.challengeMyTotal ?? 0)}
                    </b>
                    {r.challengeRank ? ` · 当前第 ${r.challengeRank} 名` : ""}
                  </div>
                  {r.challengeKilled ? (
                    <div className="font-bold text-rose-200">
                      🎉 星渊魔君已被全服击杀！本周期已结算发奖，新一轮世界 Boss 已刷新，去衣服页世界挑战看奖励。
                    </div>
                  ) : (
                    <div className="text-[var(--dim)]">
                      星渊魔君剩余血量 {formatCombatNumber(r.challengeHpRemaining ?? 0)} /{" "}
                      {formatCombatNumber(r.challengeMaxHp ?? 0)}（
                      {r.challengeMaxHp
                        ? (((r.challengeHpRemaining ?? 0) / r.challengeMaxHp) * 100).toFixed(2)
                        : "0"}
                      %）。结算时前三名得✨特殊衣服，其余名次奖励依次递减。
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          {r.dungeon && (
            <div>
              <div>
                掉落宠物：<b className="text-[var(--accent-2)]">🐾 {r.dungeonDrops?.length ?? 0} 只</b>
                <span className="text-[var(--dim)]">
                  （通关掉 {PET_DUNGEON_DROPS_PER_RUN} 只高境界宠物，失败按守住波数比例；去宠物页吞噬同境界宠物升境界，满 10 点升一境）
                </span>
              </div>
              {(r.dungeonDrops?.length ?? 0) > 0 && (
                <ul
                  className="mt-1.5 grid grid-cols-4 gap-1.5"
                  aria-label={`本次副本掉落 ${r.dungeonDrops!.length} 只宠物`}
                >
                  {[...r.dungeonDrops!]
                    .sort((a, b) => b.realm - a.realm)
                    .map((pet) => {
                      const species = petSpeciesById(pet.speciesId);
                      return (
                        <li
                          key={pet.uid}
                          className="flex flex-col items-center gap-0.5 rounded-lg bg-black/25 px-1 py-1.5 text-center"
                        >
                          <PetPortrait speciesId={species.id} className="h-10 w-10" />
                          <span
                            className="rounded px-1 py-px text-[10px] font-bold leading-tight text-[#241133]"
                            style={{ background: PET_REALM_COLORS[pet.realm] }}
                          >
                            {PET_REALMS[pet.realm]}
                          </span>
                          <span className="text-[11px] leading-tight">
                            {species.name}
                            <span style={{ color: PET_QUALITY_META[species.quality].color }}>
                              {" "}
                              {species.quality}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                </ul>
              )}
              {(r.dungeonOverflowCoins ?? 0) > 0 && (
                <div className="text-[var(--dim)]">
                  宠物栏已满（上限 {PET_INVENTORY_MAX} 只），装不下的掉落已自动分解为 🐾 +
                  {r.dungeonOverflowCoins} 宠物币。
                </div>
              )}
            </div>
          )}
          {!r.won && !r.dungeon && !r.challenge && (
            <div className="text-[var(--dim)]">
              通关全给：🪙 +{fullCoinReward(r.level.id)} · 🧩 +{fullFragmentReward(r.level.id)} · 🔮 +
              {fullCrystalBallReward(r.level.id)} · 🐾 +{fullPetCoinReward(r.level.id)}
              （不含抽奖加成）。记录波数以最早没打死的那波为准。
            </div>
          )}
          {!r.dungeon && !r.challenge && (
            <div>
              排行榜分数：<b className="text-[var(--accent-2)]">+{r.scoreGained}</b>
              {r.scoreGained === 0 && "（本关最佳波数没有超过历史记录）"}
            </div>
          )}
          {!r.won && !r.dungeon && !r.challenge && (
            <div className="text-[var(--dim)]">
              {r.timedOut
                ? "本关限时用完了。提高输出、少拖波次：波次倒计时结束下一波直接出发，堆怪只会更难清。"
                : "高塔血量清空了。换一套针对本关怪物的卡组，或先升级高塔、换更强的武器再来；也可以先去训练营熟悉卡牌特效。"}
            </div>
          )}
        </div>
      </div>
      <div className="flex w-full flex-col gap-2 @min-[640px]:w-1/2 @min-[640px]:pt-16">
        {props.onNextLevel && (
          <button
            type="button"
            onClick={props.onNextLevel}
            className="w-full rounded-xl bg-[var(--accent)] py-3 font-display text-base font-bold text-white transition hover:brightness-110"
          >
            进入第 {r.level.id + 1} 关
          </button>
        )}
        {!r.dungeon && !r.challenge && (
          <button
            type="button"
            onClick={props.onReplay}
            className="w-full rounded-xl bg-[var(--surface-2)] py-3 font-display text-base font-bold text-white transition hover:brightness-110"
          >
            再来一局（调整卡组）
          </button>
        )}
        {r.challenge && props.onChallengeAgain && (r.challengeRunsLeft ?? 0) > 0 && (
          <button
            type="button"
            onClick={props.onChallengeAgain}
            aria-label={`再进世界挑战，今天还剩 ${r.challengeRunsLeft} 次`}
            className="w-full rounded-xl bg-[var(--accent)] py-3 font-display text-base font-bold text-white transition hover:brightness-110"
          >
            再战世界挑战（今日还剩 {r.challengeRunsLeft} 次）
          </button>
        )}
        {r.dungeon && props.onDungeonAgain && (r.dungeonRunsLeft ?? 0) > 0 && (
          <button
            type="button"
            onClick={props.onDungeonAgain}
            aria-label={`再进每日副本，今天还剩 ${r.dungeonRunsLeft} 次`}
            className="w-full rounded-xl bg-[var(--accent)] py-3 font-display text-base font-bold text-white transition hover:brightness-110"
          >
            再进副本（今日还剩 {r.dungeonRunsLeft} 次）
          </button>
        )}
        <button
          type="button"
          onClick={props.onHall}
          className="w-full rounded-xl bg-[var(--surface)] py-3 text-sm font-bold text-[var(--dim)] transition hover:text-white"
        >
          返回首页
        </button>
      </div>
    </main>
  );
}
