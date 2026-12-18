// 精灵守塔完整版: account login/register, cloud-save hall (200 levels with
// difficulty tiers, weapon shop, tower upgrades, codex, activities,
// score leaderboard), pre-battle deck building (choose 8 of 16 skill
// cards), the battle screen, and results.

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { LandscapeStage } from "./stage";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import {
ACTIVITIES,
DIFFICULTIES,
LEVELS,
MONSTER_TYPES,
NORMAL_CARDS,
RANK_MAX,
RANK_NAMES,
SKILL_CARDS,
TOWER_BASE_HP,
TOWER_HP_PER_LEVEL,
TOWER_UPGRADE_COST,
WEAPONS,
anyCleared,
buildWaves,
computePower,
difficultyForLevel,
formatPower,
formatPowerShort,
fragmentReward,
isUnlocked, levelScaling, monsterBuffs, normalCardPower, normalRankUpCost, normalStatLine,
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
petInstancePower,
petPower,
petPrice,
petSkillDesc,
petSpeciesById,
PET_COIN_BOSS_KILL,
PET_DUNGEON_REWARD,
PET_IDLE_CAP,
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
swallowGem,
type GemCategory,
type GemInstance,
type PetInstance,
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

type SaveData = ApiResponse<typeof api, "getSave">["save"];
type SavePayload = Omit<SaveData, "updatedAt">;

interface Session {
  token: string;
  username: string;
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

function stripSave(save: SaveData): SavePayload {
  return {
    coins: save.coins,
    progress: save.progress.map((p) => ({ level: p.level, waves: p.waves })),
    weapons: save.weapons,
    equippedWeapon: save.equippedWeapon,
    towerLevel: save.towerLevel,
    activitiesClaimed: save.activitiesClaimed,
    seenMonsters: save.seenMonsters,
    fragments: save.fragments,
    normalRanks: [...save.normalRanks],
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
    petIdleAt: save.petIdleAt,
    gems: save.gems.map((gem) => ({ ...gem })),
    gemSockets: Array.from({ length: GEM_SOCKET_COUNT }, (_, i) => save.gemSockets[i] ?? null),
    gemPity: save.gemPity,
    gemDraws: save.gemDraws,
  };
}

// 管理员测验号 (server-enforced in actions.ts): 玩家001 has every
// currency topped up and never appears on the leaderboard.
const ADMIN_USERNAME = "玩家001";

type Screen = "hall" | "deck" | "battle" | "result" | "training" | "dungeon";
type HomeView = "home" | "levels" | "shop" | "codex" | "activity" | "rank" | "deck" | "profile" | "lottery" | "pets" | "gems";

interface ResultInfo extends BattleResult {
  level: LevelDef;
  difficulty: Difficulty;
  reward: number;
  scoreGained: number;
  fragmentsGained: number;
  ballsGained: number;
  petCoinsGained: number;
  // 每日副本 result: pet coins only, no level progress.
  dungeon?: boolean;
}

// Today's date key (local) for the crystal-ball daily purchase limit.
function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Balls already bought today (0 once the stored date rolls over).
function ballsBoughtToday(save: SaveData): number {
  return save.ballBuyDate === todayKey() ? save.ballBoughtToday : 0;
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
      if (Array.isArray(parsed) && parsed.length === 8) return parsed;
    } catch {
      /* fall through */
    }
    return [1, 5, 6, 8, 9, 13, 14, 16];
  });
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

  // Deck prep preload (2026-12-14, user; reworked 2026-12-15 for
  // the loading slowdown): as soon as a deck is chosen, background-
  // fetch + decode its effect frames/paintings through the global
  // load queue (imgQueue.ts — capped parallel, core art first)
  // while the player is still in the hall / deck screen, so battle
  // entry rarely waits. Only the current 8-card deck — never the
  // whole roster; frames of cards swapped OUT are released so
  // decoded art does not accumulate. Debounced so flipping cards in
  // the deck builder does not start a preload storm per tap, and
  // the effect modules themselves load dynamically so the login
  // entry carries none of this code.
  useEffect(() => {
    if (!session) return;
    if (screen === "battle" || screen === "training") return;
    let cancelled = false;
    const start = () => {
      // Warm the battle chunk in the background too, so entering a
      // fight never waits on JS either.
      void import("./Battle");
      void Promise.all([import("./seqFx"), import("./geminiFx")]).then(
        ([seq, gem]) => {
          if (cancelled) return;
          // ImageBitmap trial: time-stasis frames live as closeable
          // bitmaps; out of the deck they are released immediately
          // instead of holding ~59 MB decoded (releaseSeqNotInDeck
          // covers it along with every other non-deck card).
          seq.releaseSeqNotInDeck(deck);
          seq.preloadSeqForSkills(deck);
          gem.preloadGeminiForSkills(deck);
        },
      );
    };
    const idle = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    // 700 ms debounce first (deck edits), then idle time.
    let idleId: number | undefined;
    const timer = window.setTimeout(() => {
      if (idle.requestIdleCallback) {
        idleId = idle.requestIdleCallback(start, { timeout: 1500 });
      } else {
        start();
      }
    }, 700);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (idleId !== undefined) idle.cancelIdleCallback?.(idleId);
    };
  }, [deck, session, screen]);

  useEffect(() => {
    audio.setSound(settings.sound);
    audio.setMusic(settings.music);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  // Auto-login (user-fixed 2026-12-18): the stored session restores
  // on open and the save loads by itself — no re-login. A failed
  // request (network blip, server restarting) must NEVER log the
  // player out: retry with backoff, then keep retrying every 5s
  // until it lands. Only a definitive auth rejection from the
  // server （登录已过期 / 账号不存在） clears the stored session.
  const saveQuery = useQuery({
    queryKey: ["save", session?.token],
    queryFn: () => api.getSave({ token: session!.token }),
    enabled: !!session,
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    refetchInterval: (query) =>
      query.state.status === "error" && !query.state.data ? 5000 : false,
  });
  useEffect(() => {
    if (saveQuery.data) {
      setSave(saveQuery.data.save);
      setSaveError("");
    }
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
    mutationFn: async (payload: SavePayload) => {
      if (!session) throw new Error("未登录");
      return await api.saveProgress({ token: session.token, save: payload });
    },
    onError: (error) => setSaveError(`存档同步失败：${error.message}`),
    onSuccess: () => {
      setSaveError("");
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    },
  });
  const saveProgressRef = useRef(saveProgress.mutate);
  saveProgressRef.current = saveProgress.mutate;

  const persist = (next: SavePayload) => {
    // 历史最高战力 only ever rises: every save write folds the new
    // total into the peak, so equipping a weaker weapon later never
    // lowers the recorded best.
    // 管理员测验号玩家001: currencies refill to cap on every write
    // (the server enforces the same), so spending never sticks.
    const topped: SavePayload =
      session?.username === ADMIN_USERNAME
        ? { ...next, coins: 99999999, fragments: 999999, crystalBalls: 999999, petCoins: 99999999 }
        : next;
    const withPeak: SavePayload = {
      ...topped,
      powerPeak: Math.max(topped.powerPeak, computePower(topped).total),
    };
    setSave({ ...withPeak, updatedAt: new Date().toISOString() });
    saveProgressRef.current(withPeak);
  };

  // Bumped on every fresh login / registration: the home hero plays
  // her magic-circle summon entrance for the new nonce (a restored
  // session on page reload does not replay it).
  const [summonNonce, setSummonNonce] = useState(0);

  const onAuthed = (token: string, username: string, serverSave: SaveData) => {
    const sess = { token, username };
    localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
    localStorage.setItem(USERNAME_KEY, username);
    setSession(sess);
    setSave(serverSave);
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
      )
    : TOWER_BASE_HP;

  const openLevel = (lv: LevelDef) => {
    setLevel(lv);
    setScreen("deck");
  };

  // Spend fragments to raise one card's permanent rank (persisted to the
  // cloud save). Returns false when maxed or fragments are short.
  const rankUp = (kind: "skill" | "normal", id: number): boolean => {
    if (!save) return false;
    const ranks = kind === "skill" ? save.skillRanks : save.normalRanks;
    const cur = ranks[id - 1] ?? 1;
    if (cur >= RANK_MAX) return false;
    const cost =
      kind === "skill" ? skillRankUpCost(skillById(id), cur) : normalRankUpCost(cur);
    if (save.fragments < cost) return false;
    const nextRanks = ranks.map((r, i) => (i === id - 1 ? cur + 1 : r));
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

  // 每日副本： once a day, a 30-wave fight scaled near the player's
  // progress (highest cleared + 5, clamped 5..65), paying 宠物币
  // only — full clear PET_DUNGEON_REWARD, a loss the wave share,
  // plus the usual Boss-kill bonus. The date is stamped on finish,
  // so backing out mid-fight does not consume the day.
  const [dungeonLevel, setDungeonLevel] = useState(5);
  const startDungeon = () => {
    if (!save || save.petDungeonDate === todayKey()) return;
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
      persist({
        ...stripSave(save),
        coins: save.coins + r.coinsEarned,
        petCoins: save.petCoins + petCoinsGained,
        petDungeonDate: todayKey(),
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
      });
    }
    setScreen("result");
    if (settingsRef.current.music) audio.startMusic("menu");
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
            normalRanks={save?.normalRanks ?? Array.from({ length: 6 }, () => 1)}
            lotteryLevels={save?.lotteryLevels}
            gemStats={save ? gemStats(save.gems, save.gemSockets) : undefined}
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
            normalRanks={save?.normalRanks ?? Array.from({ length: 6 }, () => 1)}
            lotteryLevels={save?.lotteryLevels}
            gemStats={save ? gemStats(save.gems, save.gemSockets) : undefined}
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
            towerMax={999999}
            skillRanks={save?.skillRanks ?? Array.from({ length: 16 }, () => 1)}
            normalRanks={save?.normalRanks ?? Array.from({ length: 6 }, () => 1)}
            lotteryLevels={save?.lotteryLevels}
            gemStats={save ? gemStats(save.gems, save.gemSockets) : undefined}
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
          setDeck={(d) => {
            setDeck(d);
            localStorage.setItem(DECK_KEY, JSON.stringify(d));
          }}
          weapon={weaponById(save?.equippedWeapon ?? 0)}
          towerMax={towerMax}
          skillRanks={save?.skillRanks ?? Array.from({ length: 16 }, () => 1)}
          fragments={save?.fragments ?? 0}
          lotteryLevels={save?.lotteryLevels}
          myPower={save ? computePower(save).total : 0}
          onRankUp={(id) => rankUp("skill", id)}
          onBack={() => setScreen("hall")}
          onStart={startBattle}
        />
      ) : (
        <HomeScreen
          username={session.username}
          summonNonce={summonNonce}
          save={save}
          totalWaves={totalWaves}
          totalScore={totalScore}
          onTraining={() => setScreen("training")}
          onStartDungeon={startDungeon}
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
          setDeck={(d) => {
            setDeck(d);
            localStorage.setItem(DECK_KEY, JSON.stringify(d));
          }}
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
// button opening the 个人信息 panel; 消息 is a small rectangle of
// the same h-9 single-row style pinned to the bottom-left. Between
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

interface HomeMessage {
  icon: string;
  text: string;
  view: HomeView;
}

function nextLevelOf(save: SaveData): LevelDef {
  for (const lv of LEVELS) {
    if (isUnlocked(save.progress, lv.id) && !anyCleared(save.progress, lv.id)) return lv;
  }
  return LEVELS[LEVELS.length - 1]!;
}

function buildMessages(save: SaveData, myRank: number | null): HomeMessage[] {
  const msgs: HomeMessage[] = [];
  const claimable = ACTIVITIES.filter(
    (a) => anyCleared(save.progress, a.level) && !save.activitiesClaimed.includes(a.level),
  );
  if (claimable.length > 0) {
    msgs.push({ icon: "🎁", text: `有 ${claimable.length} 个活动奖励可以领取`, view: "activity" });
  }
  const milestoneClaimable = claimableMilestones(computePower(save).total, save.powerMilestonesClaimed);
  if (milestoneClaimable.length > 0) {
    msgs.push({
      icon: "🏅",
      text: `总战力 ${formatPower(computePower(save).total)}，有 ${milestoneClaimable.length} 个战力里程碑奖励可以领取`,
      view: "profile",
    });
  }
  if (save.crystalBalls > 0 && lotteryRemaining(save.lotteryLevels) > 0) {
    msgs.push({
      icon: "🔮",
      text: `魔法水晶球 ${save.crystalBalls} 个，可以去抽奖加成（1 球抽 1 次，抽奖战力 ${formatPower(lotteryPower(save.lotteryLevels))} / ${formatPower(POWER_CAPS.lottery)}）`,
      view: "lottery",
    });
  } else if (
    save.coins >= CRYSTAL_BALL_PRICE &&
    ballsBoughtToday(save) < CRYSTAL_BALL_DAILY_LIMIT &&
    lotteryRemaining(save.lotteryLevels) > 0
  ) {
    msgs.push({
      icon: "🔮",
      text: `金币 ${save.coins}，可以限量购买魔法水晶球抽奖（${CRYSTAL_BALL_PRICE} 金币/个，每天限购 ${CRYSTAL_BALL_DAILY_LIMIT} 个，通关也奖励水晶球）`,
      view: "lottery",
    });
  }
  if (save.petDungeonDate !== todayKey()) {
    msgs.push({
      icon: "🗝️",
      text: `每日副本还没打，通关得 ${PET_DUNGEON_REWARD} 宠物币（每天约 8 只星尘宠物靠它）`,
      view: "pets",
    });
  }
  const idleReady = idlePetCoins(save.petIdleAt, Date.now());
  if (idleReady >= PET_IDLE_CAP) {
    msgs.push({ icon: "💤", text: `挂机宠物币攒满 ${idleReady} 个了，去宠物页领取`, view: "pets" });
  }
  if (save.pets.length === 0 && save.petCoins >= 10) {
    msgs.push({
      icon: "🐾",
      text: `宠物币 ${save.petCoins} 个，可以去宠物商店买第一只宠物上阵（星尘宠物 10 币）`,
      view: "pets",
    });
  } else if (save.pets.length > 0 && formationPets(save.pets, save.formationPetUids).length < 3) {
    msgs.push({
      icon: "🐾",
      text: `阵法还没上满（${formationPets(save.pets, save.formationPetUids).length}/3 只），去宠物页把三只宠物上阵到阵法，战力 100%/70%/40%`,
      view: "pets",
    });
  }
  if (save.gems.length === 0 && save.coins >= GEM_DRAW_PRICE) {
    msgs.push({
      icon: "💎",
      text: `武器核心还没镶宝石：${GEM_DRAW_PRICE} 金币抽 1 颗，攻击/控制/生存各 5 孔共 15 孔，冷却缩减、控制时长、吸血都在宝石里`,
      view: "gems",
    });
  } else if (socketedGems(save.gems, save.gemSockets).length < GEM_SOCKET_COUNT && save.gems.length > socketedGems(save.gems, save.gemSockets).length) {
    msgs.push({
      icon: "💎",
      text: `武器核心镶了 ${socketedGems(save.gems, save.gemSockets).length}/15 颗宝石，背包里还有没镶上的，去武器核心镶满`,
      view: "gems",
    });
  }
  const next = nextLevelOf(save);
  const clearedCount = LEVELS.filter((lv) => anyCleared(save.progress, lv.id)).length;
  if (clearedCount < 200) {
    msgs.push({ icon: "⚔️", text: `下一关：第 ${next.id} 关 · ${next.chapter} 等你挑战`, view: "levels" });
  } else {
    msgs.push({ icon: "👑", text: "200 关已全部通关，可以重刷任意关卡，或去训练营试卡牌特效", view: "levels" });
  }
  if (save.towerLevel < 10 && save.coins >= TOWER_UPGRADE_COST(save.towerLevel)) {
    msgs.push({
      icon: "🏰",
      text: `金币足够升级高塔（${TOWER_UPGRADE_COST(save.towerLevel)} 金币）`,
      view: "shop",
    });
  }
  const affordableSkill = SKILL_CARDS.find((c) => {
    const r = save.skillRanks[c.id - 1] ?? 1;
    return r < RANK_MAX && save.fragments >= skillRankUpCost(c, r);
  });
  const affordableNormal = NORMAL_CARDS.find((c) => {
    const r = save.normalRanks[c.id - 1] ?? 1;
    return r < RANK_MAX && save.fragments >= normalRankUpCost(r);
  });
  const affordable = affordableSkill ?? affordableNormal;
  if (affordable) {
    msgs.push({ icon: "🧩", text: `卡牌碎片足够给「${affordable.name}」升阶`, view: "deck" });
  }
  if (myRank) {
    msgs.push({ icon: "🏆", text: `你现在是排行榜第 ${myRank} 名`, view: "rank" });
  }
  msgs.push({
    icon: "📖",
    text: `怪物图鉴已收集 ${save.seenMonsters.length} / ${Object.keys(MONSTER_TYPES).length}`,
    view: "codex",
  });
  return msgs.slice(0, 5);
}

function RankUpButton(props: {
  name: string;
  rank: number;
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
  if (props.rank >= RANK_MAX || props.cost === null) {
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
  return <CartoonIcon name="codex" className="h-7 w-7" />;
}

function DeckIcon() {
  return <CartoonIcon name="cards" className="h-7 w-7" />;
}

function HomeScreen(props: {
  username: string;
  summonNonce: number;
  save: SaveData | null;
  totalWaves: number;
  totalScore: number;
  onTraining: () => void;
  onStartDungeon: () => void;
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
  setDeck: (d: number[]) => void;
  onRankUp: (kind: "skill" | "normal", id: number) => boolean;
}) {
  const [view, setView] = useState<HomeView>("home");
  const save = props.save;
  const next = save ? nextLevelOf(save) : LEVELS[0]!;
  const claimableCount = save
    ? ACTIVITIES.filter((a) => anyCleared(save.progress, a.level) && !save.activitiesClaimed.includes(a.level)).length
    : 0;
  const messages = save ? buildMessages(save, props.leaderboard.data?.myRank ?? null) : [];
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
            <span className="ml-auto rounded-lg bg-black/30 px-2.5 py-1.5 text-xs">
              🐾 宠物币 <b className="text-[var(--accent-2)]">{save.petCoins}</b>
              <span className="mx-1.5 text-[var(--dim)]">·</span>
              宠物战力 <b className="text-[var(--accent-2)]">{formatPower(petPower(save.pets, save.formationPetUids))}</b>
              <span className="text-[var(--dim)]"> / {formatPower(POWER_CAPS.pet)}</span>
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
        </div>
        <div className="slim-scroll mx-auto min-h-0 w-full max-w-5xl flex-1 overflow-y-auto px-3 pb-5">
          {view === "levels" && save && (
            <LevelsPanel save={save} rangeIdx={props.rangeIdx} setRangeIdx={props.setRangeIdx} onOpenLevel={props.onOpenLevel} />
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
          {view === "rank" && <RankPanel leaderboard={props.leaderboard} />}
          {view === "deck" && save && (
            <DeckPanel save={save} deck={props.deck} setDeck={props.setDeck} onRankUp={props.onRankUp} />
          )}
          {!save && <p className="mt-4 text-sm text-[var(--dim)]">正在读取云端存档…</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <CartoonSky className="absolute inset-0 h-full w-full" />
      <div className="slim-scroll relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2 [&>*]:shrink-0 @min-[640px]:grid @min-[640px]:grid-cols-[176px_minmax(0,1fr)_268px] @min-[640px]:grid-rows-[minmax(0,1fr)] @min-[640px]:overflow-hidden @min-[640px]:p-2">
                <div className="flex min-h-0 flex-col gap-2 @min-[640px]:col-start-1">
{/* 个人信息 — top-left: small rectangle (176px column width),
            avatar + name + 总战力. The whole bar is a button: tapping
            it opens the 个人信息 panel (战力分项， 闯关波数， 卡牌图鉴）. */}
        <div className="relative">
          <button
            type="button"
            aria-label={`打开个人信息：${props.username}，总战力 ${power ? formatPower(power.total) : "读取中"}，查看战力分项与闯关波数`}
            title="个人信息：总战力 · 战力分项 · 闯关波数 · 设置"
            onClick={() => setView("profile")}
            className="gothic-panel flex h-[52px] w-full items-center gap-2 px-2.5 text-left transition hover:border-[var(--accent)]"
          >
            <CartoonIcon name="profile" className="h-9 w-9 shrink-0" />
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
                    {formatPower(power.total)}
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
            column, between 个人信息 (top) and 消息 (bottom), flush
            against the screen's left edge (items-start). The
            leaderboard is no longer shown inline on the home
            screen; its button opens the full 排行榜 panel. */}
        <div className="flex flex-col items-start gap-2 py-1">
          <button
            type="button"
            aria-label={
              props.leaderboard.data?.myRank
                ? `打开排行榜：你现在第 ${props.leaderboard.data.myRank} 名`
                : "打开排行榜"
            }
            title="排行榜：守塔分数排名"
            onClick={() => setView("rank")}
            className="gothic-panel relative flex h-14 w-14 flex-col items-center justify-center gap-0 transition hover:border-[var(--accent)]"
          >
            <CartoonIcon name="rank" className="h-8 w-8" />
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
            className="gothic-panel flex h-14 w-14 flex-col items-center justify-center gap-0 transition hover:border-[var(--accent)]"
          >
            <ShopIcon className="h-8 w-8" />
            <span className="font-display text-[10px] font-bold leading-tight">商城</span>
          </button>
          <button
            type="button"
            aria-label={claimableCount > 0 ? `打开活动：活动奖励，${claimableCount} 个可领取` : "打开活动：活动奖励"}
            title="活动：通关指定关卡领武器与金币"
            onClick={() => setView("activity")}
            className="gothic-panel relative flex h-14 w-14 flex-col items-center justify-center gap-0 transition hover:border-[var(--accent)]"
          >
            <ActivityIcon className="h-8 w-8" />
            <span className="font-display text-[10px] font-bold leading-tight">活动</span>
            {claimableCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                {claimableCount}
              </span>
            )}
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
            className="gothic-panel relative flex h-14 w-14 flex-col items-center justify-center gap-0 transition hover:border-[var(--accent)]"
          >
            <CartoonIcon name="pet" className="h-8 w-8" />
            <span className="font-display text-[10px] font-bold leading-tight">宠物</span>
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
            className="gothic-panel relative flex h-14 w-14 flex-col items-center justify-center gap-0 transition hover:border-[var(--accent)]"
          >
            <CartoonIcon name="lottery" className="h-8 w-8" />
            <span className="font-display text-[10px] font-bold leading-tight">抽奖</span>
            {save && save.crystalBalls > 0 && lotteryRemaining(save.lotteryLevels) > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                {Math.min(save.crystalBalls, lotteryRemaining(save.lotteryLevels))}
              </span>
            )}
          </button>
        </div>

        {/* Spacer: keeps 消息 pinned to the bottom-left, below
            the 排行榜 / 商城 / 活动 button stack. */}
        <div className="flex-1" />

        {/* 消息 — bottom-left: small rectangle at the very bottom of
            the left column, below 个人信息，靠左对齐；fixed 176px width
            (same as the 个人信息 bar) and fixed h-9 height, one
            compact single row, one-line summary */}
        <section aria-label="消息" className="gothic-panel flex h-9 w-[176px] items-center gap-2 px-2.5">
          <h3 className="flex shrink-0 items-center gap-1 font-display text-xs font-bold">
            <CartoonIcon name="messages" className="h-6 w-6" />
            消息
          </h3>
          {messages.length > 0 ? (
            <button
              type="button"
              onClick={() => setView(messages[0]!.view)}
              className="flex min-h-0 min-w-0 flex-1 items-center gap-1.5 rounded-md px-1 py-0 text-left text-[11px] transition hover:bg-white/5"
            >
              <span aria-hidden>{messages[0]!.icon}</span>
              <span className="min-w-0 flex-1 truncate">{messages[0]!.text}</span>
              {messages.length > 1 && <span className="shrink-0 text-[var(--dim)]">等 {messages.length} 条</span>}
              <span className="shrink-0 text-[var(--dim)]">→</span>
            </button>
          ) : (
            <span className="truncate text-[11px] text-[var(--dim)]">暂无消息</span>
          )}
        </section>
        </div>

{/* Center: hero portrait (主角 月光精灵法师） as the visual center + bottom entries */}
        <div className="flex min-h-0 flex-col items-center justify-between gap-2 py-1 @min-[640px]:col-start-2">
          <div className="flex w-full min-h-0 flex-col items-center justify-center @min-[640px]:flex-1">
            {/* Frameless hero: no border / backdrop / nameplate — just
                the portrait and its idle animation. Deliberately
                SMALLER than before (max-h 29vh, was 38vh) and shifted
                clearly left and down in the center column, so the full
                figure — rounded hair crown, whole staff, both feet —
                sits well inside the stage with slack on every side,
                even mid-breath/sway (kept clear of the left 个人信息 /
                消息 column). */}
            <div className="relative min-h-0 -translate-x-8 translate-y-2 overflow-visible @min-[640px]:h-full @min-[640px]:max-h-[29vh] @min-[640px]:-translate-x-20 @min-[640px]:translate-y-5">
              <HeroElf
                summonNonce={props.summonNonce}
                className="mx-auto h-40 drop-shadow-[0_6px_18px_rgba(56,189,248,0.35)] @min-[640px]:h-full"
              />
            </div>
          </div>
          {/* 图鉴 / 卡牌选择 — two short icon bars, just a bit taller
              than the h-9 消息 bar (h-12), icon + label in one row:
              gothic tome for 图鉴， fanned cards for 卡牌选择 */}
          <div className="flex justify-center gap-3">
            <button
              type="button"
              aria-label="打开图鉴：怪物与卡牌图鉴"
              title="图鉴：怪物与卡牌图鉴"
              onClick={() => setView("codex")}
              className="gothic-panel flex h-12 items-center justify-center gap-1.5 px-4 transition hover:border-[var(--accent)]"
            >
              <CodexIcon />
              <span className="font-display text-xs font-bold">图鉴</span>
            </button>
            <button
              type="button"
              aria-label="打开卡牌选择：选择卡组与升阶"
              title="卡牌选择：选择卡组 · 升阶"
              onClick={() => setView("deck")}
              className="gothic-panel flex h-12 items-center justify-center gap-1.5 px-4 transition hover:border-[var(--accent)]"
            >
              <DeckIcon />
              <span className="font-display text-xs font-bold">卡牌选择</span>
            </button>
            <button
              type="button"
              aria-label="进入训练营：练习战场看全部卡牌特效"
              title="训练营：木桩练习场，高级/传说 16 张 + 普通卡 6 张 × 1-4 星全星级随便试，不计存档"
              onClick={() => props.onTraining()}
              className="gothic-panel flex h-12 items-center justify-center gap-1.5 px-4 transition hover:border-[var(--accent)]"
            >
              <CartoonIcon name="training" className="h-7 w-7" />
              <span className="font-display text-xs font-bold">训练营</span>
            </button>
          </div>
        </div>

                <div className="flex min-h-0 flex-col gap-2 @min-[640px]:col-start-3">
{/* 关卡入口 — top-right */}
        <section aria-label="关卡入口" className="gothic-panel p-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold">
              <CartoonIcon name="levels" className="h-7 w-7" />
              关卡入口
            </h3>
            <span className="text-[11px] text-[var(--dim)]">已通关 {clearedCount}/200</span>
          </div>
          <p className="mt-1 text-xs leading-snug text-[var(--dim)]">
            每关只有一个固定难度：第 1–30 关普通、31–65 关困难、66–200 关噩梦；怪物强度逐关递增，越往后奖励和分数权重越高。
          </p>
          {power && (
            <p className="mt-1.5 text-xs leading-snug">
              第 {next.id} 关推荐战力{" "}
              <b className="text-[var(--accent-2)]">{formatPower(recommendedPower(next.id))}</b>
              <span className="text-[var(--dim)]"> · 我的战力 {formatPower(power.total)}</span>
              {power.total < recommendedPower(next.id) && (
                <span className="mt-0.5 block font-bold text-orange-300" role="status">
                  ⚠️ 战力不足，还差 {formatPower(recommendedPower(next.id) - power.total)}
                  ，建议先升阶卡牌或换更强武器，也可以直接硬闯
                </span>
              )}
            </p>
          )}
          <div className="mt-2 flex gap-1.5">
            <button
              type="button"
              onClick={() => props.onOpenLevel(next)}
              className="flex-1 rounded-lg bg-[var(--accent)] py-2 text-sm font-bold text-white transition hover:brightness-110"
            >
              进入第 {next.id} 关
            </button>
            <button
              type="button"
              onClick={() => setView("levels")}
              className="flex-1 rounded-lg bg-[var(--surface-2)] py-2 text-sm font-bold transition hover:text-[var(--accent-2)]"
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
          className="gothic-panel flex items-center gap-2.5 p-3 text-left transition hover:border-[var(--accent)]"
        >
          <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center text-3xl">💎</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2">
              <span className="font-display text-sm font-bold">武器核心</span>
              <span className="text-[11px] text-[var(--dim)]">
                🪙 {save ? save.coins : "…"} · {GEM_DRAW_PRICE} 金币 1 抽
              </span>
            </span>
            <span className="mt-0.5 block truncate text-[11px] leading-snug text-[var(--dim)]">
              15 孔宝石 · 攻击/控制/生存各 5 · 冷却·控制·吸血
            </span>
            <span className="mt-1 block text-[11px]">
              💎 宝石战力{" "}
              <b className="text-[var(--accent-2)]">
                {save ? formatPower(gemPower(save.gems, save.gemSockets)) : "…"}
              </b>
              <span className="text-[var(--dim)]"> / {formatPower(POWER_CAPS.gems)}</span>
              {save && socketedGems(save.gems, save.gemSockets).length < GEM_SOCKET_COUNT && (
                <span className="ml-1.5 rounded bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  已镶 {socketedGems(save.gems, save.gemSockets).length}/15
                </span>
              )}
            </span>
          </span>
          <span aria-hidden className="shrink-0 text-xs text-[var(--dim)]">›</span>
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
    { label: "👗 衣服", note: "未开放", value: power.clothing, cap: POWER_CAPS.clothing, locked: true },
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
            月光精灵法师 · 当前武器 {weapon.icon} {weapon.name}（伤害 {weapon.dmg}）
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
          16 张高级 / 传说卡 + 6 张普通卡的阶位全部计入，不管本局带不带；武器按当前装备计，抽奖加成按 30 项等级计，宠物按阵法三只计（100%/70%/40%，合计上限 270 万），武器核心宝石按镶嵌的 15 颗品质计（上限 50 万）。衣服开放后也会加进来。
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
                    const rank = save.normalRanks[c.id - 1] ?? 1;
                    return { key: `n${c.id}`, name: `${c.icon} ${c.name}`, rank, value: normalCardPower(rank), max: normalCardPower(RANK_MAX) };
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
                      {r.rank !== null && <span className="shrink-0 text-[var(--dim)]">{RANK_NAMES[r.rank - 1]}</span>}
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
            （已镶 {socketedGems(save.gems, save.gemSockets).length}/15 颗，去首页右侧武器核心抽宝石镶嵌）。
            衣服（上限 {formatPower(POWER_CAPS.clothing)}）尚未开放，当前为 0；宠物含阵法上限{" "}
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
            <div className="text-[11px] text-[var(--dim)]">其中五阶 {normalAtRank(5)} 张 · 三阶以上 {normalAtRank(3)} 张</div>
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
  const dungeonDoneToday = save.petDungeonDate === todayKey();

  const claimIdle = () => {
    if (idleCoins <= 0) return;
    props.onChange({
      ...stripSave(save),
      petCoins: save.petCoins + idleCoins,
      petIdleAt: Date.now(),
    });
    setNotice(`领取挂机宠物币 +${idleCoins}，余额 ${save.petCoins + idleCoins} 个。挂机每 30 分钟攒 1 个，上限 ${PET_IDLE_CAP} 个，记得回来领。`);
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
  const selected = save.pets.find((pet) => pet.uid === selectedUid) ?? null;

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
  const foodList = selected
    ? save.pets
        .filter((pet) => pet.uid !== selected.uid && pet.realm === selected.realm)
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
      <div className="gothic-panel flex items-center gap-3 p-3">
        <CartoonIcon name="pet" className="h-14 w-14 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="font-display text-base font-bold">
            🐾 宠物币 <span className="text-[var(--accent-2)]">{save.petCoins}</span>
            <span className="ml-2 text-xs font-normal text-[var(--dim)]">
              宠物战力 {formatPower(power)} / {formatPower(POWER_CAPS.pet)}
              （阵法上三只，战力 100% / 70% / 40% 递减，三只合计上限 {formatPower(POWER_CAPS.pet)}）
            </span>
          </div>
          <p className="mt-0.5 text-xs leading-snug text-[var(--dim)]">
            宠物币是宠物商店的特殊货币，来源：通关结算（普通 +20 / 困难 +30 / 噩梦 +50，失败按波数比例）、击杀
            Boss 每只 +{PET_COIN_BOSS_KILL}、活动奖励、每日副本、挂机、分解宠物。每天打满约 84 币 ≈ 8 只星尘宠物：
            每日副本 {PET_DUNGEON_REWARD} + 挂机 {PET_IDLE_CAP} + 通关 1 关 20。
            {formation.length > 0
              ? `阵法已上阵 ${formation.length}/3 只：${formation.map((e) => `${FORMATION_SLOT_NAMES[e.slot]} ${PET_REALMS[e.pet.realm]}·${petSpeciesById(e.pet.speciesId).name}（${Math.round(e.scale * 100)}%）`).join("、")}。战斗只显示一号位那只，二三号位只给战力和技能效果，随一号位一起触发：点右下宠物按钮三只技能一起放（平A命中攒充能，100 次命中攒 1 次，最多攒 4 次）。`
              : "阵法还没有宠物，买宠物后自动上阵到空位，战斗里能放宠物技能。"}
          </p>
          <p className="mt-0.5 text-xs leading-snug text-[var(--dim)]">
            境界：恶魔 → 魔将 → 魔王 → 魔尊 → 魔皇 → 魔神。升境界靠吞噬同境界宠物（品质不同也可以吞，只看境界）：满 10 点升一境，吞 1 只 +1 点再加上被吞宠物已有的点数，10% 概率暴击额外 +5 点，1% 概率直接升境界。境界越高技能越强、战力越高。
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 @min-[640px]:grid-cols-2">
        <div className="gothic-panel flex items-center gap-2.5 p-3">
          <span className="text-3xl" aria-hidden>🗝️</span>
          <div className="min-w-0 flex-1">
            <div className="font-display text-sm font-bold">每日副本</div>
            <div className="text-[11px] leading-snug text-[var(--dim)]">
              每天 1 次，30 波按你的进度定强度。通关 +{PET_DUNGEON_REWARD} 宠物币，失败按守住波数比例给，击杀 Boss 另加。
            </div>
          </div>
          <button
            type="button"
            disabled={dungeonDoneToday}
            aria-label={dungeonDoneToday ? "每日副本今天已完成，明天再来" : `进入每日副本，通关得 ${PET_DUNGEON_REWARD} 宠物币`}
            onClick={() => props.onStartDungeon()}
            className={`shrink-0 rounded-lg px-3 py-2 text-xs font-bold transition ${
              dungeonDoneToday
                ? "bg-[var(--surface-2)] text-[var(--dim)]"
                : "bg-[var(--accent)] text-white hover:brightness-110"
            }`}
          >
            {dungeonDoneToday ? "今日已完成" : "进入副本"}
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
              不在线也攒：每 30 分钟 +1，上限 {PET_IDLE_CAP} 个（12 小时攒满）。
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
            <>
              <div className="flex flex-wrap gap-1.5" aria-label="按品质筛选宠物">
                {(["全部", ...PET_QUALITY_ORDER] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    aria-pressed={filter === q}
                    onClick={() => setFilter(q)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      filter === q
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--surface)] text-[var(--dim)] hover:text-white"
                    }`}
                  >
                    {q}
                    {q !== "全部" &&
                      `（${save.pets.filter((pet) => petSpeciesById(pet.speciesId).quality === q).length}）`}
                  </button>
                ))}
                <span className="ml-auto self-center text-[11px] text-[var(--dim)]">
                  点一只宠物选中它，可上阵到阵法一/二/三号位，或在下方吞噬同境界宠物升境界
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 @min-[640px]:grid-cols-3 @min-[900px]:grid-cols-4">
                {visiblePets.map((pet) => {
                  const species = petSpeciesById(pet.speciesId);
                  const petSlot = slotOf(pet.uid);
                  const isEquipped = petSlot >= 0;
                  const isSelected = pet.uid === selectedUid;
                  return (
                    <div
                      key={pet.uid}
                      className={`gothic-panel p-2.5 ${isSelected ? "outline outline-2 outline-[var(--accent-2)]" : ""}`}
                      style={{ background: PET_QUALITY_META[species.quality].bg }}
                    >
                      <button
                        type="button"
                        aria-label={`选中${PET_REALMS[pet.realm]}境界${species.name}${pet.realm < PET_REALM_MAX ? `，${pet.points}/${PET_POINTS_PER_REALM} 点` : ""}${isEquipped ? `，阵法${FORMATION_SLOT_NAMES[petSlot]}中` : ""}`}
                        aria-pressed={isSelected}
                        onClick={() => {
                          setSelectedUid(pet.uid);
                          setConfirmFoodUid(null);
                          setConfirmBatch(false);
                          setConfirmDecompose(false);
                        }}
                        className="flex w-full flex-col items-center gap-1 text-center"
                      >
                        <span className="relative flex h-16 w-16 items-center justify-center rounded-xl border-[3px] border-[#241133] bg-[#4a3aa8]">
                          <PetPortrait speciesId={species.id} className="h-14 w-14" />
                          {isEquipped && (
                            <span className="absolute -right-2 -top-2 rounded-full bg-red-500 px-1.5 py-0.5 text-[9px] font-bold text-white">
                              {FORMATION_SLOT_NAMES[petSlot]}
                            </span>
                          )}
                        </span>
                        <span className="font-display text-sm font-bold leading-tight">
                          {species.name}
                          <span className="ml-1 text-[10px]" style={{ color: PET_QUALITY_META[species.quality].color }}>
                            {species.quality}
                          </span>
                        </span>
                        {realmBadge(pet)}
                        <span className="h-1.5 w-full overflow-hidden rounded-full bg-black/40">
                          <span
                            className="block h-full rounded-full"
                            style={{
                              width: `${pet.realm >= PET_REALM_MAX ? 100 : (pet.points / PET_POINTS_PER_REALM) * 100}%`,
                              background: PET_REALM_COLORS[pet.realm],
                            }}
                          />
                        </span>
                        <span className="text-[10px] leading-tight text-[var(--dim)]">
                          {isEquipped
                            ? `战力计 ${formatPower(Math.round(petInstancePower(pet) * (FORMATION_SLOT_SCALES[petSlot] ?? 0)))}（${Math.round((FORMATION_SLOT_SCALES[petSlot] ?? 0) * 100)}%）`
                            : `本体战力 ${formatPower(petInstancePower(pet))}`}
                        </span>
                      </button>
                      <div className="mt-1.5 flex gap-1">
                        {[0, 1, 2].map((slot) => {
                          const active = petSlot === slot;
                          return (
                            <button
                              key={slot}
                              type="button"
                              disabled={active}
                              aria-label={
                                active
                                  ? `${species.name}已在阵法${FORMATION_SLOT_NAMES[slot]}`
                                  : `让${PET_REALMS[pet.realm]}境界${species.name}上阵阵法${FORMATION_SLOT_NAMES[slot]}，战力与技能 ${Math.round((FORMATION_SLOT_SCALES[slot] ?? 0) * 100)}%`
                              }
                              onClick={() => setSlot(pet, slot)}
                              className={`flex-1 rounded-md py-1 text-[10px] font-bold transition ${
                                active
                                  ? "bg-emerald-800 text-emerald-100"
                                  : "bg-[var(--accent)] text-white hover:brightness-110"
                              }`}
                            >
                              {active ? `✔ ${slot + 1}号位` : `上${slot + 1}号位`}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {selected && (
                <div className="gothic-panel p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl border-[3px] border-[#241133] bg-[#4a3aa8]">
                      <PetPortrait speciesId={selected.speciesId} className="h-10 w-10" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-display text-sm font-bold">
                        {PET_REALMS[selected.realm]}·{petSpeciesById(selected.speciesId).name}
                        <span className="ml-1.5">{realmBadge(selected)}</span>
                      </div>
                      <div className="text-[11px] leading-snug text-[var(--dim)]">
                        技能「{petSpeciesById(selected.speciesId).skillName}」：
                        {petSkillDesc(
                          petSpeciesById(selected.speciesId),
                          selected.realm,
                          slotOf(selected.uid) >= 0
                            ? (FORMATION_SLOT_SCALES[slotOf(selected.uid)] ?? 1)
                            : 1,
                        )}
                        {slotOf(selected.uid) >= 0
                          ? `（阵法${FORMATION_SLOT_NAMES[slotOf(selected.uid)]}，${Math.round((FORMATION_SLOT_SCALES[slotOf(selected.uid)] ?? 0) * 100)}% 效果）`
                          : "（未上阵，上阵后按位置比例生效）"}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="阵法上阵位置">
                    {[0, 1, 2].map((slot) => {
                      const active = slotOf(selected.uid) === slot;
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
                          onClick={() => setSlot(selected, slot)}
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
                    {slotOf(selected.uid) >= 0 && (
                      <button
                        type="button"
                        aria-label="让这只宠物下阵"
                        onClick={() => leaveFormation(selected)}
                        className="rounded-lg bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-bold text-[var(--dim)] hover:text-white"
                      >
                        下阵
                      </button>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-label={
                        confirmDecompose
                          ? `确认分解${PET_REALMS[selected.realm]}境界${petSpeciesById(selected.speciesId).name}，返还 ${petDecomposeValue(selected)} 宠物币`
                          : `分解这只宠物，返还 ${petDecomposeValue(selected)} 宠物币`
                      }
                      onClick={() =>
                        confirmDecompose ? decompose(selected) : setConfirmDecompose(true)
                      }
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        confirmDecompose
                          ? "bg-red-500 text-white"
                          : "bg-[var(--surface-2)] text-[var(--dim)] hover:text-white"
                      }`}
                    >
                      {confirmDecompose
                        ? `确认分解？返还 🐾 ${petDecomposeValue(selected)}（宠物消失）`
                        : `♻️ 分解返还 🐾 ${petDecomposeValue(selected)}`}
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
                      分解返还半价 + 境界/点数价值，不想要的宠物分解换币再买。
                    </span>
                  </div>
                  {selected.realm >= PET_REALM_MAX ? (
                    <p className="mt-2 text-xs text-[var(--accent-2)]">
                      👑 已是魔神满境界，技能与战力都拉满了。
                    </p>
                  ) : (
                    <>
                      <p className="mt-2 text-xs leading-snug text-[var(--dim)]">
                        吞噬同为{PET_REALMS[selected.realm]}境界的宠物升境界（品质不同也可以吞，只看境界）：满 {PET_POINTS_PER_REALM} 点升到
                        {PET_REALMS[selected.realm + 1]}，现在 {selected.points}/{PET_POINTS_PER_REALM} 点，还差{" "}
                        {PET_POINTS_PER_REALM - selected.points} 点。吞 1 只 +1 点再加上被吞宠物已有的点数，10% 暴击额外
                        +5 点，1% 直接升境界。被吞的宠物会消失。
                      </p>
                      {foodList.length === 0 ? (
                        <p className="mt-2 text-xs text-[var(--dim)]">
                          没有其他{PET_REALMS[selected.realm]}境界宠物可吞，去宠物商店再买几只（买来的都是恶魔境界；
                          {selected.realm > 0 ? "高境界宠物要先把买来的宠物吞噬升到同境界才能当食物" : "正好同境界"}）。
                        </p>
                      ) : (
                        <>
                          <div className="mt-2 flex flex-wrap gap-1.5">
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
                                    confirming ? swallowOne(selected, food) : setConfirmFoodUid(food.uid)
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
                                  ? `确认批量吞噬，直到升到${PET_REALMS[selected.realm + 1]}境界或食物吃完`
                                  : `批量吞噬同境界宠物，直到升到${PET_REALMS[selected.realm + 1]}境界`
                              }
                              onClick={() =>
                                confirmBatch ? swallowBatch(selected) : setConfirmBatch(true)
                              }
                              className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
                                confirmBatch
                                  ? "bg-red-500 text-white"
                                  : "bg-amber-400 text-amber-950 hover:brightness-110"
                              }`}
                            >
                              {confirmBatch
                                ? `确认批量吞噬？（一只只吞，升到${PET_REALMS[selected.realm + 1]}就停，阵法三只不吞）`
                                : `⚡ 批量吞噬升${PET_REALMS[selected.realm + 1]}（可吞 ${foodList.filter((f) => slotOf(f.uid) < 0).length} 只）`}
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
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

// ---------- Gem panel （武器核心 · 宝石） ----------
// User-fixed design (2026-12-18): the weapon core has 15 sockets
// （攻击5 / 控制5 / 生存5), gems are drawn with coins in eight
// qualities 白绿蓝紫橙金红彩虹， one kind socketed at most once.
// 冷却缩减 / 控制时长 / 吸血 live here. Drawn gems auto-socket
// into an empty matching socket when their kind is not socketed
// yet, so the first draws work immediately. Quality rises by
// swallowing same-quality gems (any kind; the food's effect is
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
  // (same quality, any kind) disappears and its effect is NOT
  // inherited. Mirrors the pet swallow handlers.
  const feedGem = feedUid ? gemByUid.get(feedUid) : undefined;
  const foodList = feedGem
    ? save.gems
        .filter((g) => g.uid !== feedGem.uid && g.quality === feedGem.quality)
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

  // Batch: keep swallowing same-quality gems (socketed ones
  // protected) until the target rises a quality or food runs out.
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
          (g) => g.uid !== cur.uid && g.quality === cur.quality && socketOf(g.uid) < 0,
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
        `没有可吞的${GEM_QUALITIES[target.quality]!.label}宝石了（镶在孔里的不会被批量吞噬），抽更多宝石，或先把低品质宝石吞噬升到同品质当食物。`,
      );
      return;
    }
    gems = gems.map((g) => (g.uid === cur.uid ? cur : g));
    const gainPower = gemPower(gems, save.gemSockets) - power;
    props.onChange({ ...stripSave(save), gems });
    const kind = gemKindById(target.kindId);
    setNotice(
      `批量吞噬 ${eaten} 颗${GEM_QUALITIES[startQuality]!.label}宝石` +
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
    { label: "🌈 反应伤害", value: `+${Math.round(stats.reactionDmg * 100)}%` },
    { label: "⛓️ 控制时长", value: `+${Math.round(stats.ctrlDur * 100)}%` },
    { label: "🐌 减速强化", value: `+${Math.round(stats.slowPotency * 100)}%` },
    { label: "🛡️ 破抗", value: `-${Math.round(stats.shred)} 点` },
    { label: "🫧 附着延长", value: `+${Math.round(stats.auraDur * 100)}%` },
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
          {weapon.icon} 当前武器「{weapon.name}」的核心有 <b>15 个宝石孔</b>：攻击 5、控制 5、生存 5，
          孔只能镶同类宝石，同种宝石只能镶一颗。宝石用金币抽，8 种品质
          <b> 白→绿→蓝→紫→橙→金→红→彩虹</b>，品质越高效果越强。冷却缩减、控制时长、吸血都在宝石里，
          镶上的宝石战斗全生效，并计入总战力宝石分项（上限 {formatPower(POWER_CAPS.gems)}，15 颗彩虹正好满）。
          升品质靠<b>吞噬同品质宝石</b>（种类不限，被吞宝石的效果不继承，只保留吞噬者自己的效果升品质）：
          满 {GEM_POINTS_PER_QUALITY} 点升一品质，吞 1 颗 +1 点再加上被吞宝石已有的点数，10% 暴击额外 +5 点，
          1% 直接升品质。点一颗宝石的「吞噬升级」选中它，再喂同品质宝石。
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
              aria-label={`选中${gemKindById(selectedGem.kindId).name}宝石吞噬升级，喂同品质宝石升品质`}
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
                吞噬同为{GEM_QUALITIES[feedGem.quality]!.label}的宝石升品质（种类不限，被吞宝石的效果不继承，
                只保留{gemKindById(feedGem.kindId).name}自己的效果）：满 {GEM_POINTS_PER_QUALITY} 点升到
                {GEM_QUALITIES[feedGem.quality + 1]!.label}（{gemEffectText({ ...feedGem, quality: feedGem.quality + 1 })}），
                现在 {feedGem.points}/{GEM_POINTS_PER_QUALITY} 点，还差 {GEM_POINTS_PER_QUALITY - feedGem.points} 点。
                吞 1 颗 +1 点再加上被吞宝石已有的点数，10% 暴击额外 +5 点，1% 直接升品质。被吞的宝石会消失。
              </p>
              {foodList.length === 0 ? (
                <p className="mt-1.5 text-xs text-[var(--dim)]">
                  没有其他{GEM_QUALITIES[feedGem.quality]!.label}宝石可吞。抽更多宝石，
                  {feedGem.quality > 0
                    ? `或先把${GEM_QUALITIES[feedGem.quality - 1]!.label}宝石吞噬升到${GEM_QUALITIES[feedGem.quality]!.label}再当食物。`
                    : "抽到的白色宝石正好同品质。"}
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
                          : `批量吞噬同品质宝石，直到升到${GEM_QUALITIES[feedGem.quality + 1]!.label}`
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
                            : `选中${quality.label}${kind.name}宝石吞噬升级，喂同品质宝石升品质，当前 ${gem.points}/${GEM_POINTS_PER_QUALITY} 点`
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

      <div className="gothic-panel p-3" aria-label="元素反应说明">
        <h3 className="font-display text-sm font-bold">🌈 元素反应（5 种）</h3>
        <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
          怪物身上一次只挂一种元素附着（头顶有标记，持续 6 秒）。再用配对元素打中它就触发反应并消耗附着；
          风单独打中不附着、也不触发，必须先有别的附着。带元素的卡：小火球/爆裂火球/陨星/古龙吐息/放逐之门是火，
          迷雾/月蚀是水，冰锥/恶魔齿轮是冰，闪电箭/雷电连锁是雷，藤蔓/毒刺/根须是木，疾风波是风；
          寒霜法杖平A带冰、古龙法杖带火、雷霆法杖带雷。站在迷雾/藤笼/毒刺/燃烧地面里也会挂上对应附着。
        </p>
        <div className="mt-2 grid grid-cols-1 gap-2 @min-[560px]:grid-cols-2 @min-[860px]:grid-cols-3">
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
      </div>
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

function LevelsPanel(props: {
  save: SaveData;
  rangeIdx: number;
  setRangeIdx: (i: number) => void;
  onOpenLevel: (lv: LevelDef) => void;
}) {
  const { save } = props;
  const range = LEVEL_RANGES[props.rangeIdx]!;
  const visibleLevels = LEVELS.filter((lv) => lv.id >= range.from && lv.id <= range.to);
  const myPower = computePower(save).total;
  return (
    <section aria-label="关卡选择" className="mt-3">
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
          ，关卡下方是该关推荐战力，橙色表示战力不足（只是提示，不拦你打）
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
          return (
            <button
              key={lv.id}
              type="button"
              disabled={!unlocked}
              title={`推荐战力 ${formatPower(rec)}${underPower ? "（战力不足）" : ""}`}
              aria-label={`第 ${lv.id} 关 ${lv.chapter}，${diffLabel}难度，共 ${WAVES_PER_LEVEL} 波，推荐战力 ${formatPower(rec)}${underPower ? "，你的战力不足" : ""}${!unlocked ? "，未解锁" : ""}${cleared ? "，已通关" : waves > 0 ? `，最佳守住 ${waves} 波` : ""}`}
              onClick={() => props.onOpenLevel(lv)}
              className={`gothic-panel px-1 py-2 text-center transition ${
                !unlocked ? "opacity-40" : "hover:border-[var(--accent)]"
              } ${cleared ? "border-emerald-600" : waves > 0 ? "border-sky-800" : ""}`}
            >
              <div className="font-display text-base font-bold leading-tight">{lv.id}</div>
              <div className="truncate text-[9px] text-[var(--dim)]">{lv.chapter.replace("噩梦·", "")}</div>
              <div className={`text-[10px] leading-tight ${cleared ? "text-emerald-300" : "text-sky-300"}`}>
                {cleared ? "✔ 通关" : !unlocked ? "🔒" : waves > 0 ? `${waves}/${WAVES_PER_LEVEL} 波` : `${WAVES_PER_LEVEL} 波`}
              </div>
              <div
                className={`text-[8px] font-bold leading-tight ${
                  diffLabel === "噩梦" ? "text-red-300" : diffLabel === "困难" ? "text-orange-300" : "text-emerald-300"
                }`}
              >
                {diffLabel}
              </div>
              <div className={`text-[8px] leading-tight ${underPower ? "font-bold text-orange-300" : "text-[var(--dim)]"}`}>
                ⚔{formatPowerShort(rec)}
                {underPower ? " 不足" : ""}
              </div>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
        共 200 关顺序解锁，守满上一关 30 波才能打下一关。每关只有一个固定难度：第 1–30 关普通、31–65 关困难、66–200
        关噩梦；难度标签只是分段，怪物的生命、伤害、数量和出怪速度都随关卡编号逐关平滑递增，通关奖励也随之递增。每关固定
        30 波：前 10 波只有小怪和普通怪，中段开始少量精英，后段精英增多；每关只有一只骨龙 Boss，只在最后一波（第 30
        波）出现。每波都有倒计时，倒计时结束下一波直接出发，不管上一波清没清完；失败时记录的波数以最早没打死的那波为准。
        通关不分星：通关全给奖励（金币、卡牌碎片、魔法水晶球），失败按守住波数比例给。75–125 关每关限时 3500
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
            按总战力排名：22 张卡的阶位全部计入（不管带不带）+ 当前装备的武器 + 抽奖加成 + 阵法三只宠物 + 武器核心宝石，满配 {formatPower(POWER_MAX_TOTAL)}。共{" "}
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
  setDeck: (d: number[]) => void;
  onRankUp: (kind: "skill" | "normal", id: number) => boolean;
}) {
  const { save } = props;
  const [notice, setNotice] = useState("");
  const toggle = (id: number) => {
    if (props.deck.includes(id)) {
      props.setDeck(props.deck.filter((d) => d !== id));
    } else if (props.deck.length < 8) {
      props.setDeck([...props.deck, id]);
    }
  };
  return (
    <section aria-label="卡牌选择与升阶" className="mt-3">
      <p className="text-sm text-[var(--dim)]">
        卡牌碎片 <b className="text-[var(--accent-2)]">🧩 {save.fragments}</b>
        （每局结算发放，胜利更多）。碎片给卡牌升阶：一阶 → 五阶，阶位永久保存到账号存档。
        技能卡升阶提升伤害 / 控制时长 / 范围并缩短冷却；普通卡升阶提升基础效果，战斗内的星级是在永久阶位之上的临时合成。
        16 张高级 / 传说卡 + 6 张普通卡的阶位全部计入总战力，不管本局带不带，升任何一张都涨战力。
      </p>
      {notice && (
        <p role="status" className="mt-2 rounded-lg bg-[var(--surface)] px-3 py-2 text-sm text-[var(--accent-2)]">
          {notice}
        </p>
      )}
      <h3 className="font-display mt-4 text-base font-bold">
        高级卡卡组（已选 {props.deck.length} / 8，点卡面带入或取消）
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
                onClick={() => toggle(card.id)}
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
      <h3 className="font-display mt-5 text-base font-bold">普通卡成长（永久阶位）</h3>
      <p className="text-xs text-[var(--dim)]">
        普通卡在战斗中由右下角倒计时随机发放（手牌上限 10 张，满了等空位），3 张同名同星会自动合成升星，最高 4 星（1 星白、2 星蓝、3 星紫、4 星金，本局临时）；这里的阶位是永久成长，换设备登录也不会丢。
      </p>
      <div className="mt-2 grid grid-cols-5 gap-1 @min-[640px]:grid-cols-8">
        {NORMAL_CARDS.map((card) => {
          const rank = save.normalRanks[card.id - 1] ?? 1;
          return (
            <div key={card.id} className="flex flex-col gap-1">
              <NormalCardFace card={card} star={1} rank={rank} variant="compact" />
              <RankUpButton
                name={card.name}
                rank={rank}
                cost={rank < RANK_MAX ? normalRankUpCost(rank) : null}
                fragments={save.fragments}
                powerGain={normalCardPower(rank + 1) - normalCardPower(rank)}
                onRankUp={() => props.onRankUp("normal", card.id)}
                onDone={setNotice}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------- Auth ----------

function AuthScreen(props: {
  onAuthed: (token: string, username: string, save: SaveData) => void;
}) {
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

  const auth = useMutation({
    mutationFn: async () => {
      if (mode === "register") return await api.register({ username: username.trim(), password });
      return await api.login({ username: username.trim(), password });
    },
    onSuccess: (data) => props.onAuthed(data.token, data.username, data.save),
    onError: (e) => setError(e.message),
  });

  const submit = () => {
    setError("");
    if (username.trim().length < 2) {
      setError("用户名至少 2 个字符");
      return;
    }
    if (password.length < 6) {
      setError("密码至少 6 位");
      return;
    }
    audio.unlock();
    auth.mutate();
  };

  return (
    <div className="slim-scroll relative h-full overflow-y-auto bg-[var(--bg)] text-[var(--text)]">
      <CartoonSky className="absolute inset-0 h-full w-full" />
      <main className="relative mx-auto flex min-h-full w-full max-w-md flex-col justify-center px-4 py-6 @min-[640px]:max-w-4xl @min-[640px]:flex-row @min-[640px]:items-center @min-[640px]:gap-10">
        <div className="@min-[640px]:flex-1">
          <h1 className="font-display text-center text-3xl font-bold tracking-wide text-white drop-shadow-lg @min-[640px]:text-left @min-[640px]:text-5xl">
            恶魔童话镇
          </h1>
          <p className="mt-1 text-center text-sm text-white/80 @min-[640px]:text-left">
            卡通童话夜 · 200 关 · 每关固定难度 · 强度逐关递增
          </p>
          <p className="mt-3 hidden max-w-sm text-sm leading-relaxed text-white/65 @min-[640px]:block">
            精灵法师立于童话镇高塔旁的石板路上，怪物分 30 波沿路压境。用 8 张高级卡与不断发放的普通卡守住高塔，守得越久分越高、登上排行榜。
          </p>
          <HeroElf className="mx-auto mt-2 h-44 drop-shadow-[0_6px_18px_rgba(56,189,248,0.35)] @min-[640px]:mx-0 @min-[640px]:mt-4 @min-[640px]:h-60" />
        </div>
        <div className="gothic-panel mt-6 p-5 @min-[640px]:mt-0 @min-[640px]:w-[380px] @min-[640px]:shrink-0">
          <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-black/30 p-1" role="tablist" aria-label="登录或注册">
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
            className="flex flex-col gap-3"
          >
            {mode === "register" ? (
              <>
                <div>
                  <label htmlFor="auth-username" className="mb-1 block text-sm text-[var(--dim)]">
                    用户名
                  </label>
                  <input
                    id="auth-username"
                    {...FIELDS.register.username}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    placeholder="2–16 个字符，可用中文"
                    className="w-full rounded-lg border border-[var(--border)] bg-black/30 px-3 py-2.5 text-white placeholder:text-white/35 focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-password" className="mb-1 block text-sm text-[var(--dim)]">
                    密码
                  </label>
                  <input
                    id="auth-password"
                    {...FIELDS.register.password}
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="至少 6 位"
                    className="w-full rounded-lg border border-[var(--border)] bg-black/30 px-3 py-2.5 text-white placeholder:text-white/35 focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label htmlFor="auth-username" className="mb-1 block text-sm text-[var(--dim)]">
                    用户名
                  </label>
                  <input
                    id="auth-username"
                    {...FIELDS.login.username}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="username"
                    placeholder="2–16 个字符，可用中文"
                    className="w-full rounded-lg border border-[var(--border)] bg-black/30 px-3 py-2.5 text-white placeholder:text-white/35 focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="auth-password" className="mb-1 block text-sm text-[var(--dim)]">
                    密码
                  </label>
                  <input
                    id="auth-password"
                    {...FIELDS.login.password}
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    placeholder="至少 6 位"
                    className="w-full rounded-lg border border-[var(--border)] bg-black/30 px-3 py-2.5 text-white placeholder:text-white/35 focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </>
            )}
            {error && (
              <p role="alert" className="rounded-lg bg-red-950/70 px-3 py-2 text-sm text-red-200">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={auth.isPending}
              className="mt-1 rounded-lg bg-[var(--accent)] py-3 font-display text-base font-bold text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {auth.isPending ? "请稍候…" : mode === "login" ? "登录并读取云端存档" : "注册并开始守塔"}
            </button>
          </form>
          <p className="mt-3 text-center text-xs leading-relaxed text-[var(--dim)]">
            账号与存档保存在服务器上，换设备登录同一账号即可继续。密码经加盐哈希存储，不会明文保存。登录一次后本机会记住登录信息，下次点开自动登录，不用重登。
          </p>
        </div>
      </main>
    </div>
  );
}

// ---------- Deck / pre-battle ----------

function DeckScreen(props: {
  level: LevelDef;
  progress: SaveData["progress"];
  deck: number[];
  setDeck: (d: number[]) => void;
  weapon: ReturnType<typeof weaponById>;
  towerMax: number;
  skillRanks: number[];
  fragments: number;
  lotteryLevels?: number[];
  myPower: number;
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
  const myWaves = wavesAt(props.progress, level.id);
  const myCleared = myWaves >= WAVES_PER_LEVEL;

  const toggle = (id: number) => {
    if (props.deck.includes(id)) {
      props.setDeck(props.deck.filter((d) => d !== id));
    } else if (props.deck.length < 8) {
      props.setDeck([...props.deck, id]);
    }
  };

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
          当前武器：{props.weapon.icon} {props.weapon.name}（伤害 {props.weapon.dmg}）· 高塔生命 {props.towerMax}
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
          本关强度（随关卡逐关、逐波递增）：怪物生命 ×{scaling.hpMul.toFixed(2)}、伤害 ×{scaling.dmgMul.toFixed(2)}、数量 ×
          {scaling.countMul.toFixed(2)}。后期怪物带 Buff：生命百分比加成、精英/Boss 控制抵抗、平 A 减伤，越靠后越强。
          卡牌碎片 🧩 {props.fragments}，可在卡面下方直接升阶。
        </p>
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
        <h3 className="font-display text-base font-bold">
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
                  onClick={() => toggle(card.id)}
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
    setNotice(`高塔已升到 ${save.towerLevel + 1} 级，生命提升到 ${nextHp}`);
  };

  return (
    <section aria-label="武器商店" className="mt-3">
      <div className="gothic-panel flex flex-wrap items-center gap-3 p-3">
        <div className="min-w-0 flex-1">
          <div className="font-display font-bold">🏰 高塔升级（当前 {save.towerLevel} 级）</div>
          <div className="text-xs text-[var(--dim)]">
            {upgradeCost !== null
              ? `升级后高塔生命 ${TOWER_BASE_HP + (save.towerLevel - 1) * TOWER_HP_PER_LEVEL} → ${nextHp}，需要 ${upgradeCost} 金币`
              : "高塔已满级，生命 1330"}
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
                    伤害 {w.dmg} · 攻速间隔 {w.rate} 秒 · 战力{" "}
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
      <div>
        <h3 className="font-display text-base font-bold">怪物图鉴（已遇见 {save.seenMonsters.length} / {Object.keys(MONSTER_TYPES).length}）</h3>
        <p className="mt-1 text-xs leading-snug text-[var(--dim)]">
          后期 Buff（随关卡与波数平滑递增，战斗中显示在怪物头顶）：所有怪物获得百分比生命加成（最高 +260%）与平 A 减伤（最高
          65%，后期主要靠卡牌输出）；精英 / Boss 额外获得控制抵抗（控制时长按百分比削减，精英最高 55%、Boss 最高
          70%），只有 150 关后最后一波的 Boss 完全免疫硬控制（减速仍有效）。每关只有一只骨龙 Boss，只在最后一波出现。控制卡可以削减控制抵抗，
          多张控制卡错开释放时机能形成无缝控制链：被硬控的怪物不能移动、不能攻击，还会持续掉血。
        </p>
        <div className="mt-2 grid grid-cols-1 gap-2 @min-[640px]:grid-cols-2 @min-[1024px]:grid-cols-3">
          {Object.values(MONSTER_TYPES).map((m) => {
            const seen = seenSet.has(m.key);
            const late = monsterBuffs(200, WAVES_PER_LEVEL, m.tier);
            return (
              <div key={m.key} className={`gothic-panel p-3 ${seen ? "" : "opacity-55"}`}>
                <div className="flex items-center gap-2">
                  <MonsterPortrait type={m.key} seen={seen} />
                  <div>
                    <div className="font-bold">{seen ? m.name : "？？？"}</div>
                    <div className="text-[11px] text-[var(--dim)]">
                      {seen ? `建模：${m.model} · ` : ""}{m.tier} · {m.kind} · 生命 {m.hp} · 伤害 {m.dmg}
                      {m.shield ? ` · 护盾 ${m.shield}` : ""}
                    </div>
                    {seen && (
                      <div className="text-[11px] text-violet-300">
                        后期 Buff（200 关末波）：生命 +{late.hpPct}% · 平A减伤 {late.aaResist}%
                        {late.ctrlResist > 0 && ` · 抗控 ${late.ctrlResist}%`}
                        {late.ctrlImmune && " · 硬控免疫"}
                      </div>
                    )}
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
          战斗中由倒计时随机发放（手牌上限 10 张）；阶位是永久成长，星级是本局内 3 张同名同星自动合成的临时强化（最高 4 星：1 白、2 蓝、3 紫、4 金），以永久阶位为基础。图鉴只供查看，升阶请去「卡牌选择」。
        </p>
        <div className="mt-2 grid grid-cols-1 gap-2 @min-[640px]:grid-cols-2 @min-[1024px]:grid-cols-3">
          {NORMAL_CARDS.map((c) => {
            const rank = save.normalRanks[c.id - 1] ?? 1;
            return (
              <div key={c.id} className="gothic-panel p-3">
                <div className="flex items-center gap-2">
                  <CardCodexThumb kind="normal" id={c.id} label={`普通卡 ${c.name} 卡图`} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-bold">{c.icon} {c.name}</span>
                      <RankPips rank={rank} />
                    </div>
                    <div className="text-[11px] text-[var(--dim)]">
                      普通卡 · {TARGET_LABEL[c.target]} · 永久{RANK_NAMES[rank - 1]}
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
          {r.dungeon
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
          {r.dungeon ? `每日副本（按${r.level.name}强度）· 今天的副本已完成，明天再来` : `${r.level.name} · ${r.level.chapter} · ${diff.label}难度`}
        </p>
        <div className="mt-3 text-xl font-bold text-sky-200" aria-label={`守住 ${r.wavesCleared} / ${r.totalWaves} 波`}>
          🌊 守住 {r.wavesCleared} / {r.totalWaves} 波
          {r.won ? " · 全波守住！" : ""}
        </div>
        <div className="gothic-panel mt-5 w-full p-4 text-left text-sm leading-7">
          <div>
            击杀金币：<b className="text-[var(--accent-2)]">🪙 +{r.coinsEarned}</b>
          </div>
          {!r.dungeon && (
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
          <div>
            宠物币：<b className="text-[var(--accent-2)]">🐾 +{r.petCoinsGained}</b>
            <span className="text-[var(--dim)]">
              （{r.dungeon ? `每日副本奖励${r.bossKills > 0 ? ` + 击杀 Boss ${r.bossKills} 只` : ""}` : `通关结算${r.bossKills > 0 ? ` + 击杀 Boss ${r.bossKills} 只 ×${PET_COIN_BOSS_KILL}` : ""}`}，去宠物商店买宠物吞噬升境界）
            </span>
          </div>
          {!r.won && !r.dungeon && (
            <div className="text-[var(--dim)]">
              通关全给：🪙 +{fullCoinReward(r.level.id)} · 🧩 +{fullFragmentReward(r.level.id)} · 🔮 +
              {fullCrystalBallReward(r.level.id)} · 🐾 +{fullPetCoinReward(r.level.id)}
              （不含抽奖加成）。记录波数以最早没打死的那波为准。
            </div>
          )}
          {!r.dungeon && (
            <div>
              排行榜分数：<b className="text-[var(--accent-2)]">+{r.scoreGained}</b>
              {r.scoreGained === 0 && "（本关最佳波数没有超过历史记录）"}
            </div>
          )}
          {!r.won && !r.dungeon && (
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
        {!r.dungeon && (
          <button
            type="button"
            onClick={props.onReplay}
            className="w-full rounded-xl bg-[var(--surface-2)] py-3 font-display text-base font-bold text-white transition hover:brightness-110"
          >
            再来一局（调整卡组）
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
