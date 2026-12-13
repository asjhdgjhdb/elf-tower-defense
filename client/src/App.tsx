// 精灵守塔完整版: account login/register, cloud-save hall (200 levels with
// difficulty tiers, weapon shop, tower upgrades, codex, activities,
// score leaderboard), pre-battle deck building (choose 8 of 16 skill
// cards), the battle screen, and results.

import { useEffect, useMemo, useRef, useState } from "react";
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
LEVEL_REWARD,
WEAPONS,
anyCleared,
buildWaves,
difficultyForLevel,
fragmentReward,
isUnlocked, levelScaling, monsterBuffs, normalRankUpCost, normalStatLine,
skillById, skillStatLine,
skillRankUpCost,
totalScoreOf,
totalWavesOf,
wavesAt,
weaponById,
WAVES_PER_LEVEL,
type Difficulty,
type LevelDef
} from "./gameData";
import { BattleScreen, type BattleResult } from "./Battle";
import { CostGlyphs, NormalCardFace, RankPips, SkillCardFace, TARGET_LABEL } from "./cards";
import { NORMAL_ART, SKILL_ART } from "./cardArt";
import { audio } from "./audio";
import heroImg from "./assets/hero.webp";
import { SPRITE_URLS } from "./sprites";
import { HeroElf } from "./HeroElf";
// Home-button icons: the user-selected A 月光水晶风 set, cropped as-is
// from the button-icon style sheet (blue-white crystal diamonds), not
// redrawn approximations.
import iconLevels from "./assets/icons/icon-levels.png";
import iconShop from "./assets/icons/icon-shop.png";
import iconActivity from "./assets/icons/icon-activity.png";
import iconCodex from "./assets/icons/icon-codex.png";
import iconCards from "./assets/icons/icon-cards.png";
import iconMessages from "./assets/icons/icon-messages.png";
import iconRank from "./assets/icons/icon-rank.png";
import iconProfile from "./assets/icons/icon-profile.png";
import iconTraining from "./assets/icons/icon-training.png";

// Codex portrait: the monster's actual selected-model artwork (the same
// sprite the battle renders), not a drawing or a colour dot. Unseen
// monsters show the same artwork as a greyed-out silhouette.
function MonsterPortrait(props: { type: string; seen: boolean }) {
  const url = SPRITE_URLS[props.type];
  return (
    <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-[#12142a]">
      {url && (
        <img
          src={url}
          alt=""
          aria-hidden
          className={`max-h-full max-w-full object-contain ${props.seen ? "" : "opacity-40 brightness-[0.55] grayscale"}`}
        />
      )}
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
  };
}

type Screen = "hall" | "deck" | "battle" | "result" | "training";
type HomeView = "home" | "levels" | "shop" | "codex" | "activity" | "rank" | "deck" | "profile";

interface ResultInfo extends BattleResult {
  level: LevelDef;
  difficulty: Difficulty;
  reward: number;
  scoreGained: number;
  fragmentsGained: number;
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

  useEffect(() => {
    audio.setSound(settings.sound);
    audio.setMusic(settings.music);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  const saveQuery = useQuery({
    queryKey: ["save", session?.token],
    queryFn: () => api.getSave({ token: session!.token }),
    enabled: !!session,
    retry: false,
  });
  useEffect(() => {
    if (saveQuery.data) {
      setSave(saveQuery.data.save);
      setSaveError("");
    }
  }, [saveQuery.data]);
  useEffect(() => {
    if (saveQuery.error && session) {
      setSession(null);
      setSave(null);
      localStorage.removeItem(SESSION_KEY);
    }
  }, [saveQuery.error, session]);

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
    setSave({ ...next, updatedAt: new Date().toISOString() });
    saveProgressRef.current(next);
  };

  // Bumped on every fresh login / registration: the home hero plays
  // her magic-circle summon entrance for the new nonce (a restored
  // session on page reload does not replay it).
  const [summonNonce, setSummonNonce] = useState(0);

  const onAuthed = (token: string, username: string, serverSave: SaveData) => {
    const sess = { token, username };
    localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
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
  const towerMax = save ? TOWER_BASE_HP + (save.towerLevel - 1) * TOWER_HP_PER_LEVEL : TOWER_BASE_HP;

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

  const handleFinish = (r: BattleResult) => {
    const difficulty = difficultyForLevel(level.id);
    const diff = DIFFICULTIES[difficulty];
    const scaling = levelScaling(level.id);
    if (save) {
      const reward = r.won ? Math.round(LEVEL_REWARD(level.id - 1) * scaling.rewardMul) : 0;
      const fragmentsGained = fragmentReward(r.won, r.wavesCleared, level.id);
      const next: SavePayload = {
        ...stripSave(save),
        coins: save.coins + r.coinsEarned + reward,
        fragments: save.fragments + fragmentsGained,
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
      setResult({ ...r, level, difficulty, reward, scoreGained, fragmentsGained });
    } else {
      setResult({ ...r, level, difficulty, reward: 0, scoreGained: 0, fragmentsGained: 0 });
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
            onFinish={handleFinish}
            onExit={() => {
              setScreen("deck");
              if (settingsRef.current.music) audio.startMusic("menu");
            }}
          />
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
          <BattleScreen
            training
            level={LEVELS[0]!}
            difficultyLabel="训练"
            waves={[]}
            mods={{ hpMul: 1, dmgMul: 1, coinMul: 1, spawnInterval: 1 }}
            deck={SKILL_CARDS.map((c) => c.id)}
            weaponId={save?.equippedWeapon ?? 0}
            towerMax={999999}
            skillRanks={save?.skillRanks ?? Array.from({ length: 16 }, () => 1)}
            normalRanks={save?.normalRanks ?? Array.from({ length: 6 }, () => 1)}
            onFinish={() => {}}
            onExit={() => {
              setScreen("hall");
              if (settingsRef.current.music) audio.startMusic("menu");
            }}
          />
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
            result.won && result.level.id < 200 && save && anyCleared(save.progress, result.level.id)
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
  onRankUp: () => boolean;
  onDone: (text: string) => void;
}) {
  if (props.rank >= RANK_MAX || props.cost === null) {
    return <div className="py-0.5 text-center text-[10px] font-bold text-amber-300">✦ 已满阶</div>;
  }
  const afford = props.fragments >= props.cost;
  return (
    <button
      type="button"
      disabled={!afford}
      aria-label={`给${props.name}升阶，需要 ${props.cost} 个卡牌碎片`}
      onClick={() => {
        if (props.onRankUp()) props.onDone(`「${props.name}」升到 ${props.rank + 1} 阶`);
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
  );
}

// Entry icons for the home buttons: the actual A 月光水晶风 artwork
// cropped from the user's selected style sheet (see the imports at
// the top of this file) — 商城 crystal cart and 活动 banner in the
// two square buttons, 图鉴 book and 卡牌选择 cards in the bottom bars.
function ShopIcon(props: { className?: string }) {
  return <img src={iconShop} alt="" aria-hidden className={`${props.className ?? "h-11 w-11"} object-contain`} draggable={false} />;
}

function ActivityIcon(props: { className?: string }) {
  return <img src={iconActivity} alt="" aria-hidden className={`${props.className ?? "h-11 w-11"} object-contain`} draggable={false} />;
}

function CodexIcon() {
  return <img src={iconCodex} alt="" aria-hidden className="h-7 w-7 object-contain" draggable={false} />;
}

function DeckIcon() {
  return <img src={iconCards} alt="" aria-hidden className="h-7 w-7 object-contain" draggable={false} />;
}

function HomeScreen(props: {
  username: string;
  summonNonce: number;
  save: SaveData | null;
  totalWaves: number;
  totalScore: number;
  onTraining: () => void;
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

  const VIEW_TITLES: Record<Exclude<HomeView, "home">, string> = {
    levels: "⚔️ 关卡选择（200 关）",
    shop: "🛒 武器商店 · 高塔升级",
    codex: "📖 图鉴",
    activity: "🎁 活动奖励",
    rank: "🏆 守塔排行榜",
    deck: "🃏 卡牌选择 · 升阶",
    profile: "👤 个人信息",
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
          {view === "deck" && save && (
            <span className="ml-auto rounded-lg bg-black/30 px-2.5 py-1.5 text-xs">
              🧩 卡牌碎片 <b className="text-[var(--accent-2)]">{save.fragments}</b>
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
            />
          )}
          {view === "activity" && save && <ActivityPanel save={save} onChange={props.onPersist} />}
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
      <img
        src={heroImg}
        alt=""
        className="absolute inset-0 h-full w-full object-cover object-[center_25%] opacity-30"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#0b0e1e]/70 via-[#0b0e1e]/35 to-[#0b0e1e]/85" />
      <div className="slim-scroll relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2 [&>*]:shrink-0 @min-[640px]:grid @min-[640px]:grid-cols-[176px_minmax(0,1fr)_268px] @min-[640px]:grid-rows-[minmax(0,1fr)] @min-[640px]:overflow-hidden @min-[640px]:p-2">
                <div className="flex min-h-0 flex-col gap-2 @min-[640px]:col-start-1">
{/* 个人信息 — top-left: small rectangle (176px column width,
            fixed h-9 height, single compact row), avatar + name only.
            The whole bar is a button: tapping it opens the 个人信息
            panel (account info, 闯关波数， 卡牌图鉴个数）. */}
        <div className="relative">
          <button
            type="button"
            aria-label={`打开个人信息：${props.username}，查看闯关波数与卡牌图鉴`}
            title="个人信息：闯关波数 · 卡牌图鉴 · 设置"
            onClick={() => setView("profile")}
            className="gothic-panel flex h-9 w-full items-center gap-2 px-2.5 text-left transition hover:border-[var(--accent)]"
          >
            <img src={iconProfile} alt="" aria-hidden className="h-7 w-7 shrink-0 object-contain" draggable={false} />
            <span className="min-w-0 flex-1 truncate font-display text-xs font-bold">{props.username}</span>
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
            <img src={iconRank} alt="" aria-hidden className="h-8 w-8 object-contain" draggable={false} />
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
            <img src={iconMessages} alt="" aria-hidden className="h-6 w-6 object-contain" draggable={false} />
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
              title="训练营：木桩练习场，22 张卡随便试，不计存档"
              onClick={() => props.onTraining()}
              className="gothic-panel flex h-12 items-center justify-center gap-1.5 px-4 transition hover:border-[var(--accent)]"
            >
              <img src={iconTraining} alt="" aria-hidden className="h-7 w-7 object-contain" draggable={false} />
              <span className="font-display text-xs font-bold">训练营</span>
            </button>
          </div>
        </div>

                <div className="flex min-h-0 flex-col gap-2 @min-[640px]:col-start-3">
{/* 关卡入口 — top-right */}
        <section aria-label="关卡入口" className="gothic-panel p-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold">
              <img src={iconLevels} alt="" aria-hidden className="h-7 w-7 object-contain" draggable={false} />
              关卡入口
            </h3>
            <span className="text-[11px] text-[var(--dim)]">已通关 {clearedCount}/200</span>
          </div>
          <p className="mt-1 text-xs leading-snug text-[var(--dim)]">
            每关只有一个固定难度：第 1–30 关普通、31–65 关困难、66–200 关噩梦；怪物强度逐关递增，越往后奖励和分数权重越高。
          </p>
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

        {/* The right column holds only the 关卡入口 panel; the
            排行榜 / 商城 / 活动 buttons live in the left column,
            tight against the screen's left edge (see above). */}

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
}) {
  const { save } = props;
  const clearedCount = LEVELS.filter((lv) => anyCleared(save.progress, lv.id)).length;
  const highestCleared = save.progress.reduce(
    (max, p) => (p.waves >= WAVES_PER_LEVEL && p.level > max ? p.level : max),
    0,
  );
  const weapon = weaponById(save.equippedWeapon);
  const skillAtRank = (r: number) => save.skillRanks.filter((x) => x >= r).length;
  const normalAtRank = (r: number) => save.normalRanks.filter((x) => x >= r).length;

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
        <img src={iconProfile} alt="" aria-hidden className="h-14 w-14 shrink-0 object-contain" draggable={false} />
        <div className="min-w-0">
          <div className="truncate font-display text-lg font-bold">{props.username}</div>
          <div className="text-xs text-[var(--dim)]">
            月光精灵法师 · 当前武器 {weapon.icon} {weapon.name}（伤害 {weapon.dmg}）
          </div>
          <div className="mt-0.5 text-xs">
            金币 <b className="text-[var(--accent-2)]">{save.coins}</b>
            <span className="mx-1.5 text-[var(--dim)]">·</span>
            卡牌碎片 <b className="text-[var(--accent-2)]">🧩 {save.fragments}</b>
            <span className="mx-1.5 text-[var(--dim)]">·</span>
            已拥有武器 <b className="text-[var(--accent-2)]">{save.weapons.length} / {WEAPONS.length}</b>
          </div>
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
          每关只有一个固定难度：1–30 关普通、31–65 关困难、66–200 关噩梦，强度逐关递增
        </span>
      </div>
      <div className="grid grid-cols-5 gap-2 @min-[640px]:grid-cols-8 @min-[1024px]:grid-cols-10">
        {visibleLevels.map((lv) => {
          const unlocked = isUnlocked(save.progress, lv.id);
          const waves = wavesAt(save.progress, lv.id);
          const cleared = waves >= WAVES_PER_LEVEL;
          const diffLabel = DIFFICULTIES[difficultyForLevel(lv.id)].label;
          return (
            <button
              key={lv.id}
              type="button"
              disabled={!unlocked}
              aria-label={`第 ${lv.id} 关 ${lv.chapter}，${diffLabel}难度，共 ${WAVES_PER_LEVEL} 波${!unlocked ? "，未解锁" : ""}${cleared ? "，已通关" : waves > 0 ? `，最佳守住 ${waves} 波` : ""}`}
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
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
        共 200 关顺序解锁，守满上一关 30 波才能打下一关。每关只有一个固定难度：第 1–30 关普通、31–65 关困难、66–200
        关噩梦；难度标签只是分段，怪物的生命、伤害、数量和出怪速度都随关卡编号逐关平滑递增，通关奖励也随之递增。每关固定
        30 波：前 10 波只有小怪和普通怪，中段开始少量精英，后段精英增多，Boss 只在每 5 关一次的里程碑关最后一波出现。
        排行榜分数 = 每关最佳守住波数 × 该关难度权重（普通 1、困难 2、噩梦 5）。
      </p>
    </section>
  );
}

// ---------- Rank panel ----------

function RankPanel(props: {
  leaderboard: { data: LeaderboardData | undefined; isPending: boolean; error: Error | null };
}) {
  const lb = props.leaderboard;
  return (
    <section aria-label="排行榜" className="gothic-panel mt-3 p-3">
      <h3 className="font-display text-base font-bold">🏆 守塔排行榜</h3>
      <p className="mt-1 text-xs text-[var(--dim)]">
        按排行榜分数排名：分数 = 每关最佳守住波数 × 该关难度权重（第 1–30 关普通 ×1、31–65 关困难 ×2、66–200 关噩梦 ×5）。共{" "}
        {lb.data?.totalPlayers ?? 0} 名玩家
        {lb.data?.myRank ? `，你现在第 ${lb.data.myRank} 名` : ""}。
      </p>
      {lb.isPending && <p className="mt-2 text-sm text-[var(--dim)]">正在加载排行榜…</p>}
      {lb.error && <p className="mt-2 text-sm text-red-300">排行榜加载失败，返回首页再进来重试。</p>}
      <ol className="mt-2 divide-y divide-[var(--border)]">
        {lb.data?.entries.map((e) => (
          <li
            key={e.rank}
            className={`flex items-center gap-3 py-2 text-sm ${e.isMe ? "font-bold text-[var(--accent-2)]" : ""}`}
          >
            <span className="w-8 text-center font-display text-base">
              {e.rank === 1 ? "🥇" : e.rank === 2 ? "🥈" : e.rank === 3 ? "🥉" : e.rank}
            </span>
            <span className="min-w-0 flex-1 truncate">
              {e.username}
              {e.isMe && "（我）"}
            </span>
            <span className="font-bold text-[var(--accent-2)]">{e.score} 分</span>
            <span className="text-sky-300">🌊 {e.totalWaves} 波</span>
            <span className="text-[var(--dim)]">最高第 {e.highestLevel} 关</span>
          </li>
        ))}
      </ol>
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
                onRankUp={() => props.onRankUp("skill", card.id)}
                onDone={setNotice}
              />
            </div>
          );
        })}
      </div>
      <h3 className="font-display mt-5 text-base font-bold">普通卡成长（永久阶位）</h3>
      <p className="text-xs text-[var(--dim)]">
        普通卡在战斗中由右下角倒计时随机发放（手牌上限 10 张，满了等空位），3 张同名同星会自动合成升星（本局临时）；这里的阶位是永久成长，换设备登录也不会丢。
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
  const [username, setUsername] = useState("");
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
      <img src={heroImg} alt="" className="absolute inset-0 h-full w-full object-cover opacity-45" />
      <div className="absolute inset-0 bg-gradient-to-b from-[#0b0e1e]/60 via-[#0b0e1e]/40 to-[#0b0e1e]" />
      <main className="relative mx-auto flex min-h-full w-full max-w-md flex-col justify-center px-4 py-6 @min-[640px]:max-w-4xl @min-[640px]:flex-row @min-[640px]:items-center @min-[640px]:gap-10">
        <div className="@min-[640px]:flex-1">
          <h1 className="font-display text-center text-3xl font-bold tracking-wide text-white drop-shadow-lg @min-[640px]:text-left @min-[640px]:text-5xl">
            精灵守塔
          </h1>
          <p className="mt-1 text-center text-sm text-white/80 @min-[640px]:text-left">
            哥特月夜 · 200 关 · 每关固定难度 · 强度逐关递增
          </p>
          <p className="mt-3 hidden max-w-sm text-sm leading-relaxed text-white/65 @min-[640px]:block">
            月光精灵法师立于高塔旁的石板路上，怪物分 30 波沿路压境。用 8 张高级卡与不断发放的普通卡守住高塔，守得越久分越高、登上排行榜。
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
            账号与存档保存在服务器上，换设备登录同一账号即可继续。密码经加盐哈希存储，不会明文保存。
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
          </div>
        </div>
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
    if (save.weapons.includes(w.id)) {
      props.onChange({ ...stripSave(save), equippedWeapon: w.id });
      setNotice(`已装备 ${w.name}`);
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
    setNotice(`已购买并装备 ${w.name}`);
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
                    伤害 {w.dmg} · 攻速间隔 {w.rate} 秒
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

function CardCodexThumb(props: { art: string | undefined; label: string }) {
  return (
    <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-[#12142a]">
      {props.art && (
        <img src={props.art} alt={props.label} className="h-full w-full object-cover object-top" draggable={false} />
      )}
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
          70%），只有 150 关后里程碑关最后一波的 Boss 完全免疫硬控制（减速仍有效）。控制卡可以削减控制抵抗，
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
          战斗中由倒计时随机发放（手牌上限 10 张）；阶位是永久成长，星级是本局内 3 张同名同星自动合成的临时强化，以永久阶位为基础。图鉴只供查看，升阶请去「卡牌选择」。
        </p>
        <div className="mt-2 grid grid-cols-1 gap-2 @min-[640px]:grid-cols-2 @min-[1024px]:grid-cols-3">
          {NORMAL_CARDS.map((c) => {
            const rank = save.normalRanks[c.id - 1] ?? 1;
            return (
              <div key={c.id} className="gothic-panel p-3">
                <div className="flex items-center gap-2">
                  <CardCodexThumb art={NORMAL_ART[c.id]} label={`普通卡 ${c.name} 卡图`} />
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
                  <CardCodexThumb art={SKILL_ART[c.id]} label={`技能卡 ${c.name} 卡图`} />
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
        <div className="text-5xl">{r.won ? "🏆" : "💀"}</div>
        <h2 className="font-display mt-3 text-3xl font-bold">{r.won ? "守塔成功" : "高塔陷落"}</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {r.level.name} · {r.level.chapter} · {diff.label}难度
        </p>
        <div className="mt-3 text-xl font-bold text-sky-200" aria-label={`守住 ${r.wavesCleared} / ${r.totalWaves} 波`}>
          🌊 守住 {r.wavesCleared} / {r.totalWaves} 波
          {r.won ? " · 全波守住！" : ""}
        </div>
        <div className="gothic-panel mt-5 w-full p-4 text-left text-sm leading-7">
          <div>
            击杀金币：<b className="text-[var(--accent-2)]">+{r.coinsEarned}</b>
          </div>
          <div>
            卡牌碎片：<b className="text-[var(--accent-2)]">🧩 +{r.fragmentsGained}</b>
            <span className="text-[var(--dim)]">（结算发放，用于普通卡与技能卡升阶，存账号存档）</span>
          </div>
          {r.won && (
            <>
              <div>
                通关奖励：<b className="text-[var(--accent-2)]">+{r.reward}</b>（含关卡奖励 ×{scaling.rewardMul.toFixed(1)} 加成）
              </div>
              <div>
                排行榜分数：<b className="text-[var(--accent-2)]">+{r.scoreGained}</b>
                {r.scoreGained === 0 && "（本关最佳波数没有超过历史记录）"}
              </div>
            </>
          )}
          {!r.won && (
            <>
              <div>
                排行榜分数：<b className="text-[var(--accent-2)]">+{r.scoreGained}</b>
                {r.scoreGained === 0 && "（本关最佳波数没有超过历史记录）"}
              </div>
              <div className="text-[var(--dim)]">高塔血量清空了。换一套针对本关怪物的卡组，或先升级高塔、换更强的武器再来；也可以先去训练营熟悉卡牌特效。</div>
            </>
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
        <button
          type="button"
          onClick={props.onReplay}
          className="w-full rounded-xl bg-[var(--surface-2)] py-3 font-display text-base font-bold text-white transition hover:brightness-110"
        >
          再来一局（调整卡组）
        </button>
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
