// 衣服 panel (2026-12-18): six slots （王冠/上衣/裤子/鞋子/斗篷/
// 饰品）, no sets, no quality tiers, levels 1-5 only. Three ways
// to get pieces, all user-fixed: buy with 游戏币 in the shop tab,
// from 世界挑战 (world-boss damage leaderboard top 3), or trade with other
// players in the 拍卖行 (server-escrowed auction, actions.ts).
// Worn pieces are always on in battle and fill the 1,500,000
// clothing power slot at six Lv5 pieces.

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { GameTextField } from "./gameKeyboard";
import {
AUCTION_MAX_PRICE,
AUCTION_MIN_PRICE,
CHALLENGE_RUNS_PER_DAY,
WORLD_BOSS_SECONDS,
WORLD_BOSS_CYCLE_DAYS,
WORLD_BOSS_REWARD_TABLE,
CLOTHING_INVENTORY_MAX,
CLOTHING_LEVEL_BG,
CLOTHING_LEVEL_COLORS,
CLOTHING_LEVEL_MAX,
CLOTHING_SLOTS,
POWER_CAPS,
clothingCompareValue,
clothingDecomposeValue,
clothingEffectText,
clothingPieceName,
clothingPiecePower,
clothingPower,
clothingPrice,
clothingSlotById,
clothingStats,
equippedClothes,
formatPower,
formatCombatNumber,
isSpecialClothing,
SPECIAL_CLOTHING_EFFECT_MULT,
type ClothingInstance,
} from "./gameData";
import {
challengeRunsUsedToday,
stripSave,
type SaveData,
type SavePayload,
} from "./saveUtil";

type ClothingTab = "wardrobe" | "shop" | "challenge" | "auction";

const TABS: { key: ClothingTab; label: string }[] = [
  { key: "wardrobe", label: "👗 衣柜" },
  { key: "shop", label: "🛒 金币商店" },
  { key: "challenge", label: "🌍 世界挑战" },
  { key: "auction", label: "🔨 拍卖行" },
];

function newUid(): string {
  return `cloth-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function pieceLabel(piece: { slot: number; level: number; special?: boolean }): string {
  const slot = clothingSlotById(piece.slot);
  return `${slot.icon} ${isSpecialClothing(piece) ? "✨特殊·" : ""}${clothingPieceName(piece)}（${slot.name} · ${piece.level} 级）`;
}

// 世界挑战特殊衣服外观：棱彩描边 + 深紫底 + 外发光，与商店普通
// 衣服按等级着色明确区分。
function specialPieceStyle(piece: { special?: boolean }) {
  return isSpecialClothing(piece)
    ? {
        borderColor: "#f0abfc",
        background:
          "linear-gradient(135deg, rgba(88,28,135,0.95), rgba(30,27,75,0.95) 55%, rgba(12,74,110,0.95))",
        boxShadow: "0 0 0 2px #241133, 0 0 12px rgba(240,171,252,0.65)",
      }
    : null;
}

function timeLeftText(endsAtIso: string): string {
  const ms = new Date(endsAtIso).getTime() - Date.now();
  if (ms <= 0) return "即将结算";
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  if (hours >= 1) return `剩 ${hours} 小时 ${minutes} 分`;
  return `剩 ${Math.max(1, minutes)} 分钟`;
}

export function ClothingPanel(props: {
  token: string;
  save: SaveData;
  onChange: (next: SavePayload) => void;
  onReplaceSave: (next: SaveData) => void;
  onStartChallenge: () => void;
}) {
  const { save } = props;
  const [tab, setTab] = useState<ClothingTab>("wardrobe");
  const [notice, setNotice] = useState("");
  const [confirmDecompose, setConfirmDecompose] = useState<string | null>(null);
  const [listingUid, setListingUid] = useState<string | null>(null);
  const [startPriceText, setStartPriceText] = useState("");
  const [buyoutPriceText, setBuyoutPriceText] = useState("");
  const [bidTexts, setBidTexts] = useState<Record<number, string>>({});
  const queryClient = useQueryClient();

  const worn = equippedClothes(save.clothes, save.equippedClothes);
  const wornBySlot = new Map(worn.map((e) => [e.slot, e.piece]));
  const power = clothingPower(save.clothes, save.equippedClothes);
  const stats = clothingStats(save.clothes, save.equippedClothes);
  const runsLeft = CHALLENGE_RUNS_PER_DAY - challengeRunsUsedToday(save);

  const statChips: { label: string; value: string }[] = [
    { label: "💥 暴击伤害（王冠）", value: `+${Math.round(stats.critDmg * 100)}%` },
    { label: "🃏 卡牌伤害（上衣）", value: `+${Math.round(stats.cardDmg * 100)}%` },
    { label: "🏰 高塔血量（裤子）", value: `+${Math.round(stats.towerHpPct * 100)}%` },
    { label: "⚡ 攻击速度（鞋子）", value: `+${Math.round(stats.attackSpeed * 100)}%` },
    { label: "🔮 元素获取（斗篷）", value: `+${Math.round(stats.elementGain * 100)}%` },
    { label: "✨ 暴击率（饰品）", value: `+${Math.round(stats.critRate * 100)}%` },
  ].filter((chip) => chip.value !== "+0%");

  const equippedArray = () =>
    Array.from({ length: 6 }, (_, i) => save.equippedClothes[i] ?? null);

  const equip = (piece: ClothingInstance) => {
    const equipped = equippedArray();
    equipped[piece.slot - 1] = piece.uid;
    props.onChange({ ...stripSave(save), equippedClothes: equipped });
    setNotice(
      `已穿上${pieceLabel(piece)}（${clothingEffectText(piece)}），衣服战力 ${formatPower(
        clothingPower(save.clothes, equipped),
      )} / ${formatPower(POWER_CAPS.clothing)}。`,
    );
  };

  const autoBest = () => {
    const equipped = CLOTHING_SLOTS.map((slot) => {
      const best = save.clothes
        .filter((c) => c.slot === slot.id)
        .reduce<ClothingInstance | null>(
          (a, b) => (!a || clothingCompareValue(b) > clothingCompareValue(a) ? b : a),
          null,
        );
      return best?.uid ?? null;
    });
    props.onChange({ ...stripSave(save), equippedClothes: equipped });
    setNotice(
      `已一键穿上每个部位效果最强的一件（特殊衣服按 ×${SPECIAL_CLOTHING_EFFECT_MULT} 比较，共 ${equipped.filter(Boolean).length} 件），衣服战力 ${formatPower(
        clothingPower(save.clothes, equipped),
      )} / ${formatPower(POWER_CAPS.clothing)}。`,
    );
  };

  const decompose = (piece: ClothingInstance) => {
    const value = clothingDecomposeValue(piece);
    const clothes = save.clothes.filter((c) => c.uid !== piece.uid);
    const equipped = equippedArray().map((uid) => (uid === piece.uid ? null : uid));
    props.onChange({
      ...stripSave(save),
      coins: save.coins + value,
      clothes,
      equippedClothes: equipped,
    });
    setConfirmDecompose(null);
    setNotice(`分解了${pieceLabel(piece)}，返还 ${value} 金币，余额 ${save.coins + value}。`);
  };

  const buy = (slotId: number, level: number) => {
    const price = clothingPrice(level);
    const slot = clothingSlotById(slotId);
    if (save.coins < price) {
      setNotice(
        `金币不足：${slot.icon} ${slot.pieceNames[level - 1]}（${slot.name} ${level} 级）要 ${price} 金币，你有 ${save.coins}。先去闯关赚金币，或打世界挑战冲排行榜拿奖励。`,
      );
      return;
    }
    if (save.clothes.length >= CLOTHING_INVENTORY_MAX) {
      setNotice(`衣柜满了（上限 ${CLOTHING_INVENTORY_MAX} 件），先分解一些低等级衣服再买。`);
      return;
    }
    const piece: ClothingInstance & { special: boolean } = { uid: newUid(), slot: slotId, level, special: false };
    const clothes = [...save.clothes, piece];
    const equipped = equippedArray();
    const wornPiece = wornBySlot.get(slotId);
    const autoWorn = !wornPiece || clothingCompareValue(piece) > clothingCompareValue(wornPiece);
    if (autoWorn) equipped[slotId - 1] = piece.uid;
    props.onChange({
      ...stripSave(save),
      coins: save.coins - price,
      clothes,
      equippedClothes: equipped,
    });
    setNotice(
      `买下${pieceLabel(piece)}（${clothingEffectText(piece)}），花了 ${price} 金币` +
        (autoWorn ? "，已自动穿上。" : "，已放进衣柜。") +
        `衣服战力 ${formatPower(clothingPower(clothes, equipped))} / ${formatPower(POWER_CAPS.clothing)}。`,
    );
  };

  // ---------- 拍卖行 ----------
  const auction = useQuery({
    queryKey: ["auction", props.token],
    queryFn: () => api.auctionList({ token: props.token }),
    enabled: tab === "auction",
    refetchInterval: tab === "auction" ? 15000 : false,
  });
  // 世界挑战 world boss: the one shared HP bar + cycle damage
  // leaderboard, read from the server (settles an expired/dead
  // cycle on read). Polls while the tab is open so the bar moves
  // as other players report damage.
  const worldBoss = useQuery({
    queryKey: ["worldBoss", props.token],
    queryFn: () => api.worldBossState({ token: props.token }),
    enabled: tab === "challenge",
    refetchInterval: tab === "challenge" ? 15000 : false,
  });
  const ackRewards = useMutation({
    mutationFn: () => api.worldBossAckRewards({ token: props.token }),
    onSuccess: (res) => {
      props.onReplaceSave(res.save);
      void queryClient.invalidateQueries({ queryKey: ["worldBoss"] });
      setNotice("世界挑战结算奖励已确认，奖励已在存档里（衣服在衣柜，货币已到账）。");
    },
    onError: (error) => setNotice(`确认奖励失败：${error.message}`),
  });
  // The list response carries the freshest server save (settled
  // auctions may have moved coins/pieces since our last persist).
  // Adopt it whenever its version is newer than our working copy —
  // a plain list refresh (manual or the 15s poll) must surface
  // lazy-expiry settlement coins/pieces exactly like the mutation
  // responses do. The version guard keeps a slow list response
  // from clobbering newer local progress; App's adopt additionally
  // defers while a persist is in flight/queued.
  const listSave = auction.data?.save;
  useEffect(() => {
    if (listSave && listSave.version > save.version) {
      props.onReplaceSave(listSave);
      setNotice("已同步最新存档：拍卖结算的金币/衣服如有到账，余额与衣柜已更新。");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listSave, save.version]);
  const syncFromAuction = (nextSave: SaveData) => {
    if (nextSave.version > save.version) props.onReplaceSave(nextSave);
    void queryClient.invalidateQueries({ queryKey: ["auction", props.token] });
  };
  const auctionError = (e: unknown) =>
    setNotice(e instanceof Error ? e.message : "拍卖行操作失败，请重试");

  const createListing = useMutation({
    mutationFn: (args: { uid: string; startPrice: number; buyoutPrice: number | null }) =>
      api.auctionCreate({ token: props.token, ...args }),
    onSuccess: (result) => {
      syncFromAuction(result.save);
      setListingUid(null);
      setStartPriceText("");
      setBuyoutPriceText("");
      setTab("auction");
      setNotice("已上架拍卖行，24 小时内有人出价就开拍，到期最高价成交；没人出价到期自动退回衣柜。");
    },
    onError: auctionError,
  });
  const bid = useMutation({
    mutationFn: (args: { listingId: number; amount: number }) =>
      api.auctionBid({ token: props.token, ...args }),
    onSuccess: (result) => {
      syncFromAuction(result.save);
      setNotice(
        result.boughtOut
          ? "出价达到一口价，已直接买下，衣服进了你的衣柜。"
          : "出价成功，金币已托管；被别人超过会自动退回，到期没人超你就成交。",
      );
    },
    onError: auctionError,
  });
  const buyout = useMutation({
    mutationFn: (listingId: number) => api.auctionBuyout({ token: props.token, listingId }),
    onSuccess: (result) => {
      syncFromAuction(result.save);
      setNotice("一口价买下，衣服进了你的衣柜，去衣柜穿上吧。");
    },
    onError: auctionError,
  });
  const cancel = useMutation({
    mutationFn: (listingId: number) => api.auctionCancel({ token: props.token, listingId }),
    onSuccess: (result) => {
      syncFromAuction(result.save);
      setNotice("已下架，衣服退回了你的衣柜。");
    },
    onError: auctionError,
  });
  const auctionBusy =
    createListing.isPending || bid.isPending || buyout.isPending || cancel.isPending;

  const submitListing = (piece: ClothingInstance) => {
    const startPrice = Math.floor(Number(startPriceText));
    const buyoutPrice = buyoutPriceText.trim() ? Math.floor(Number(buyoutPriceText)) : null;
    if (!Number.isFinite(startPrice) || startPrice < AUCTION_MIN_PRICE || startPrice > AUCTION_MAX_PRICE) {
      setNotice(`起拍价要填 ${AUCTION_MIN_PRICE} 到 ${formatPower(AUCTION_MAX_PRICE)} 之间的金币数。`);
      return;
    }
    if (
      buyoutPrice !== null &&
      (!Number.isFinite(buyoutPrice) || buyoutPrice <= startPrice || buyoutPrice > AUCTION_MAX_PRICE)
    ) {
      setNotice("一口价要高于起拍价（不想设一口价就留空）。");
      return;
    }
    if (!auctionBusy) createListing.mutate({ uid: piece.uid, startPrice, buyoutPrice });
  };

  const sortedClothes = [...save.clothes].sort(
    (a, b) => a.slot - b.slot || clothingCompareValue(b) - clothingCompareValue(a),
  );
  const listings = auction.data?.listings ?? [];

  const pieceCard = (piece: ClothingInstance) => {
    const slot = clothingSlotById(piece.slot);
    const special = isSpecialClothing(piece);
    const color = special ? "#f0abfc" : CLOTHING_LEVEL_COLORS[piece.level - 1]!;
    const isWorn = save.equippedClothes[piece.slot - 1] === piece.uid;
    return (
      <div
        key={piece.uid}
        className="rounded-xl border-[3px] px-2.5 py-2"
        style={
          specialPieceStyle(piece) ?? {
            borderColor: color,
            background: CLOTHING_LEVEL_BG[piece.level - 1],
          }
        }
        aria-label={`${pieceLabel(piece)}，${clothingEffectText(piece)}${isWorn ? "，已穿上" : ""}`}
      >
        <div className="flex items-baseline justify-between gap-1">
          <span className="truncate font-display text-[13px] font-bold">
            {slot.icon} {clothingPieceName(piece)}
            {special && (
              <span className="ml-1 rounded bg-fuchsia-300 px-1 py-px text-[9px] font-bold text-fuchsia-950">
                ✨ 特殊
              </span>
            )}
          </span>
          <span className="shrink-0 text-[11px] font-bold" style={{ color }}>
            {piece.level} 级
          </span>
        </div>
        <div className="mt-0.5 text-xs font-bold" style={{ color }}>
          {clothingEffectText(piece)}
          <span className="ml-1.5 text-[10px] font-normal text-[var(--dim)]">
            {slot.name} · 战力 {formatPower(clothingPiecePower(piece.level))}
          </span>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {isWorn ? (
            <span className="rounded-md bg-emerald-800 px-2 py-1 text-[11px] font-bold text-emerald-100">
              ✔ 已穿上
            </span>
          ) : (
            <button
              type="button"
              onClick={() => equip(piece)}
              aria-label={`穿上${pieceLabel(piece)}`}
              className="rounded-md bg-[var(--accent)] px-2 py-1 text-[11px] font-bold text-white transition hover:brightness-110"
            >
              穿上
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setListingUid(listingUid === piece.uid ? null : piece.uid);
              setStartPriceText(String(clothingPrice(piece.level)));
              setBuyoutPriceText("");
            }}
            aria-label={`把${pieceLabel(piece)}上架拍卖行`}
            aria-expanded={listingUid === piece.uid}
            className="rounded-md bg-[var(--surface-2)] px-2 py-1 text-[11px] font-bold transition hover:text-[var(--accent-2)]"
          >
            🔨 上架拍卖
          </button>
          <button
            type="button"
            onClick={() =>
              confirmDecompose === piece.uid ? decompose(piece) : setConfirmDecompose(piece.uid)
            }
            aria-label={
              confirmDecompose === piece.uid
                ? `确认分解${pieceLabel(piece)}，返还 ${clothingDecomposeValue(piece)} 金币`
                : `分解${pieceLabel(piece)}，返还 ${clothingDecomposeValue(piece)} 金币`
            }
            className="rounded-md bg-[var(--surface-2)] px-2 py-1 text-[11px] font-bold transition hover:text-[var(--accent-2)]"
          >
            {confirmDecompose === piece.uid
              ? `确认分解？返 ${clothingDecomposeValue(piece)}`
              : `♻️ 分解 ${clothingDecomposeValue(piece)}`}
          </button>
        </div>
        {listingUid === piece.uid && (
          <div className="mt-2 rounded-lg bg-black/30 p-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <label className="flex items-center gap-1">
                起拍价
                <GameTextField
                  config={{
                    id: `auction-start-${piece.uid}`,
                    label: `${pieceLabel(piece)}起拍价（金币）`,
                    value: startPriceText,
                    placeholder: "起拍价",
                    maxLength: String(AUCTION_MAX_PRICE).length,
                    mode: "num",
                    submitLabel: "完成",
                    onChange: setStartPriceText,
                  }}
                  className="w-20 rounded-md border-[3px] border-[#241133] bg-[var(--surface-2)] px-1.5 py-1 text-xs text-white"
                />
              </label>
              <label className="flex items-center gap-1">
                一口价（可空）
                <GameTextField
                  config={{
                    id: `auction-buyout-${piece.uid}`,
                    label: `${pieceLabel(piece)}一口价（金币，可留空）`,
                    value: buyoutPriceText,
                    placeholder: "可留空",
                    maxLength: String(AUCTION_MAX_PRICE).length,
                    mode: "num",
                    submitLabel: "完成",
                    onChange: setBuyoutPriceText,
                  }}
                  className="w-20 rounded-md border-[3px] border-[#241133] bg-[var(--surface-2)] px-1.5 py-1 text-xs text-white"
                />
              </label>
              <button
                type="button"
                disabled={auctionBusy}
                onClick={() => submitListing(piece)}
                aria-label={`确认上架${pieceLabel(piece)}到拍卖行`}
                className="rounded-md bg-[var(--accent-2)] px-2.5 py-1.5 text-xs font-bold text-amber-950 transition hover:brightness-110 disabled:opacity-60"
              >
                {createListing.isPending ? "上架中…" : "确认上架"}
              </button>
            </div>
            <p className="mt-1 text-[11px] text-[var(--dim)]">
              上架后这件衣服离开衣柜（穿着的会自动脱下），24 小时到期最高价成交，金币直接进你的存档；没人出价到期退回衣柜。
                {isSpecialClothing(piece)
                  ? `这是世界挑战特殊衣服，商店买不到；同等级普通衣服商店价 ${clothingPrice(piece.level)} 金币仅作参考。`
                  : `商店价 ${clothingPrice(piece.level)} 金币。`}
            </p>
          </div>
        )}
      </div>
    );
  };

  return (
    <section aria-label="衣服" className="mt-3 flex flex-col gap-3">
      <div className="gothic-panel p-3">
        <p className="text-sm leading-relaxed">
          衣服<b>不按套装</b>，就 6 个部位：👑 王冠 · 👕 上衣 · 👖 裤子 · 👟 鞋子 · 🧥 斗篷 · 💍 饰品，
          <b>不分品质、只分 1-5 级</b>，等级越高加成越高（5 级：暴击伤害 +60% / 卡牌伤害 +40% /
          高塔血量 +50% / 攻击速度 +30% / 元素获取 +60% / 暴击率 +20%）。
          王冠暴伤与饰品暴击率和抽奖、宝石叠加时走递减（暴伤合计 +20% 内全额、超出按 1/8 生效、倍率上限 200%；
          暴击率合计 30% 内全额、超出减半、上限 50%）。穿上的衣服战斗全生效，并计入总战力衣服分项（上限 {formatPower(POWER_CAPS.clothing)}，
          6 件 5 级正好满）。获取：<b>金币商店买普通衣服</b>、<b>世界挑战排行榜前三得特殊衣服</b>、<b>拍卖行跟其他玩家拍</b>。
          世界挑战前三名得的是<b>✨特殊衣服</b>（世界星冕/星袍/星裤/星靴/星斗篷/星坠），名称、外观都和商店不同，
          主属性是同部位同等级普通衣服的 <b>{SPECIAL_CLOTHING_EFFECT_MULT} 倍</b>（如特殊 5 级王冠暴击伤害 +72%，商店 5 级 +60%），
          <b>商店买不到</b>；战力仍按等级算，6 件特殊 5 级同样填满衣服战力上限。
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span>
            🪙 金币 <b className="text-[var(--accent-2)]">{save.coins}</b>
          </span>
          <span>
            👗 衣服战力 <b className="text-[var(--accent-2)]">{formatPower(power)}</b>
            <span className="text-[var(--dim)]"> / {formatPower(POWER_CAPS.clothing)}</span>
          </span>
          <span className="text-[var(--dim)]">
            已穿 {worn.length}/6 件 · 衣柜 {save.clothes.length}/{CLOTHING_INVENTORY_MAX} 件 ·
            世界挑战今日剩 {runsLeft} 次
          </span>
        </div>
        <div
          className="mt-2 h-2.5 overflow-hidden rounded-full bg-black/40"
          role="progressbar"
          aria-label={`衣服战力 ${formatPower(power)}，上限 ${formatPower(POWER_CAPS.clothing)}`}
          aria-valuenow={power}
          aria-valuemin={0}
          aria-valuemax={POWER_CAPS.clothing}
        >
          <div
            className="h-full rounded-full bg-[var(--accent-2)]"
            style={{ width: `${Math.min(100, (power / POWER_CAPS.clothing) * 100)}%` }}
          />
        </div>
        {/* 已穿 6 部位 */}
        <div className="mt-2.5 grid grid-cols-3 gap-1.5 @min-[640px]:grid-cols-6" aria-label="已穿衣服">
          {CLOTHING_SLOTS.map((slot) => {
            const piece = wornBySlot.get(slot.id);
            const color = piece
              ? isSpecialClothing(piece)
                ? "#f0abfc"
                : CLOTHING_LEVEL_COLORS[piece.level - 1]!
              : "var(--dim)";
            return (
              <div
                key={slot.id}
                className="rounded-xl border-[3px] px-2 py-1.5 text-center"
                style={
                  (piece && specialPieceStyle(piece)) || {
                    borderColor: color,
                    background: piece
                      ? CLOTHING_LEVEL_BG[piece.level - 1]
                      : "rgba(0,0,0,0.25)",
                  }
                }
                aria-label={
                  piece
                    ? `${slot.name}已穿${pieceLabel(piece)}，${clothingEffectText(piece)}`
                    : `${slot.name}还没穿衣服`
                }
              >
                <div className="text-xl leading-tight" aria-hidden>
                  {slot.icon}
                </div>
                <div className="truncate text-[11px] font-bold" style={{ color }}>
                  {piece
                    ? `${isSpecialClothing(piece) ? "✨" : ""}${clothingPieceName(piece)} ${piece.level}级`
                    : `${slot.name} · 空`}
                </div>
                <div className="truncate text-[10px] text-[var(--dim)]">
                  {piece ? clothingEffectText(piece) : `${slot.statLabel} +0%`}
                </div>
              </div>
            );
          })}
        </div>
        {statChips.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5" aria-label="衣服总加成">
            {statChips.map((chip) => (
              <span key={chip.label} className="rounded-lg bg-black/30 px-2 py-1 text-[11px]">
                {chip.label} <b className="text-[var(--accent-2)]">{chip.value}</b>
              </span>
            ))}
          </div>
        )}
        <div className="mt-2.5 flex flex-wrap gap-2" role="tablist" aria-label="衣服页签">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              aria-label={`打开衣服${t.label}页签`}
              onClick={() => setTab(t.key)}
              className={`rounded-lg px-3.5 py-2 text-sm font-bold transition ${
                tab === t.key
                  ? "bg-[var(--accent)] text-white"
                  : "bg-[var(--surface-2)] hover:text-[var(--accent-2)]"
              }`}
            >
              {t.label}
              {t.key === "challenge" && runsLeft > 0 && (
                <span className="ml-1.5 rounded bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  剩 {runsLeft} 次
                </span>
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={autoBest}
            disabled={save.clothes.length === 0}
            aria-label="一键穿上每个部位等级最高的一件衣服"
            className="rounded-lg bg-[var(--surface-2)] px-3.5 py-2 text-sm font-bold transition hover:text-[var(--accent-2)] disabled:opacity-50"
          >
            ✨ 一键穿最佳
          </button>
        </div>
        {notice && (
          <p role="status" className="mt-2 rounded-lg bg-black/30 px-3 py-2 text-sm text-[var(--accent-2)]">
            {notice}
          </p>
        )}
      </div>

      {tab === "wardrobe" && (
        <div className="gothic-panel p-3">
          <h3 className="font-display text-sm font-bold">
            👗 我的衣柜（{save.clothes.length} 件）
          </h3>
          {sortedClothes.length === 0 ? (
            <p className="mt-1.5 text-sm text-[var(--dim)]">
              衣柜是空的。去金币商店买一件，或打世界挑战冲前三得特殊衣服，或上拍卖行拍其他玩家的。
            </p>
          ) : (
            <div className="mt-2 grid grid-cols-1 gap-1.5 @min-[640px]:grid-cols-2 @min-[900px]:grid-cols-3">
              {sortedClothes.map(pieceCard)}
            </div>
          )}
          <p className="mt-2 text-[11px] text-[var(--dim)]">
            普通衣服分解返还商店价的 30%；✨特殊衣服商店买不到，分解按同等级普通衣服商店价的 30% 参考返还。
            重复的低等级衣服可以分解换金币，或上架拍卖行卖给其他玩家。
          </p>
        </div>
      )}

      {tab === "shop" && (
        <div className="gothic-panel p-3">
          <h3 className="font-display text-sm font-bold">🛒 金币商店（游戏币购买）</h3>
          <p className="mt-1 text-xs text-[var(--dim)]">
            这里只卖<b>普通衣服</b>：同一部位 1-5 级明码标价，买下后效果强于身上穿的时自动穿上。
            <b>世界挑战特殊衣服不在商店出售</b>，任何部位、任何等级都买不到，只能靠世界挑战伤害排行榜前三名结算获得（或在拍卖行拍其他玩家上架的）。
          </p>
          <div className="mt-2 flex flex-col gap-2.5">
            {CLOTHING_SLOTS.map((slot) => (
              <div key={slot.id}>
                <div className="text-xs font-bold text-[var(--dim)]">
                  {slot.icon} {slot.name} · {slot.statLabel}（每级 +{slot.perLevel}%）
                  {wornBySlot.get(slot.id) && (
                    <span className="ml-1.5">
                      已穿{isSpecialClothing(wornBySlot.get(slot.id)!) ? "✨特殊" : ""}{" "}
                      {wornBySlot.get(slot.id)!.level} 级
                    </span>
                  )}
                </div>
                <div className="mt-1 grid grid-cols-2 gap-1.5 @min-[640px]:grid-cols-5">
                  {Array.from({ length: CLOTHING_LEVEL_MAX }, (_, i) => i + 1).map((level) => {
                    const price = clothingPrice(level);
                    const color = CLOTHING_LEVEL_COLORS[level - 1]!;
                    const afford = save.coins >= price;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => buy(slot.id, level)}
                        aria-label={`购买${slot.pieceNames[level - 1]}（${slot.name} ${level} 级，${slot.statLabel} +${slot.perLevel * level}%），需要 ${price} 金币${afford ? "" : "，金币不足"}`}
                        className="rounded-xl border-[3px] px-2 py-1.5 text-left transition hover:brightness-125"
                        style={{ borderColor: color, background: CLOTHING_LEVEL_BG[level - 1] }}
                      >
                        <span className="flex items-baseline justify-between gap-1">
                          <span className="truncate text-xs font-bold">
                            {slot.icon} {slot.pieceNames[level - 1]}
                          </span>
                          <span className="shrink-0 text-[11px] font-bold" style={{ color }}>
                            {level} 级
                          </span>
                        </span>
                        <span className="mt-0.5 block text-[11px]" style={{ color }}>
                          {slot.statLabel} +{slot.perLevel * level}%
                          <span className="text-[var(--dim)]">
                            {" "}
                            · 战力 {formatPower(clothingPiecePower(level))}
                          </span>
                        </span>
                        <span className={`mt-0.5 block text-xs font-bold ${afford ? "text-[var(--accent-2)]" : "text-[var(--dim)]"}`}>
                          🪙 {price}
                          {!afford && "（金币不足）"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "challenge" && (
        <div className="gothic-panel p-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-bold">🌍 世界挑战 · 星渊魔君（全服共打一条血）</h3>
            <button
              type="button"
              onClick={() => void worldBoss.refetch()}
              aria-label="刷新星渊魔君血量和伤害排行榜"
              className="rounded-lg bg-[var(--surface-2)] px-3 py-1.5 text-xs font-bold transition hover:text-[var(--accent-2)]"
            >
              🔄 刷新
            </button>
          </div>
          <p className="mt-1.5 text-sm leading-relaxed">
            全服只有<b>一只世界 Boss「星渊魔君」、一条共享血条</b>。它端坐在战场右侧的星骸王座上，
            <b>全程不移动位置，远程发射星核弹轰击你的高塔</b>——用的是你自己的真实高塔血量，
            塔血清空本场提前结束，<b>已打伤害照常计入</b>。每天 <b>{CHALLENGE_RUNS_PER_DAY} 次</b>，
            每次 <b>{WORLD_BOSS_SECONDS} 秒</b>，本场伤害直接扣全服同一条血，并累计进你的本周期总伤害。
            一轮 {WORLD_BOSS_CYCLE_DAYS} 天，<b>星渊魔君被打死或周期结束就结算</b>：前三名得✨特殊衣服
            （世界星冕/星袍/星裤/星靴/星斗篷/星坠，主属性同等级普通衣服 ×{SPECIAL_CLOTHING_EFFECT_MULT}，
            商店买不到），其余名次奖励品质依次递减（见下表）。结算后新一轮刷新，血量按上一轮全服输出缩放。
            打到一半主动退出不扣次数、不计伤害。管理员测验号可以打，但伤害不计入血条和排行榜。
          </p>
          {worldBoss.isPending ? (
            <p className="mt-2 text-sm text-[var(--dim)]">正在读取星渊魔君血量…</p>
          ) : worldBoss.isError ? (
            <p role="alert" className="mt-2 text-sm text-red-300">
              星渊魔君血量读取失败，点刷新重试。
            </p>
          ) : worldBoss.data ? (
            <>
              {worldBoss.data.unseenRewards.length > 0 && (
                <div className="mt-2.5 rounded-xl border-[3px] border-[#f0abfc] bg-black/30 p-2.5 text-sm">
                  <div className="font-bold text-[#f0abfc]">🎁 上一周期结算奖励已到账</div>
                  <ul className="mt-1 space-y-0.5">
                    {worldBoss.data.unseenRewards.map((r) => (
                      <li key={r.cycleId}>
                        第 {r.cycleId} 周期第 {r.rank} 名（总伤害 {formatCombatNumber(r.damage)}）：{r.rewardText}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    disabled={ackRewards.isPending}
                    onClick={() => ackRewards.mutate()}
                    aria-label="确认世界挑战结算奖励"
                    className="mt-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50"
                  >
                    知道了，同步存档
                  </button>
                </div>
              )}
              <div
                className="mt-2.5"
                aria-label={`星渊魔君剩余血量 ${formatCombatNumber(worldBoss.data.hpRemaining)} / ${formatCombatNumber(worldBoss.data.maxHp)}，剩余 ${((worldBoss.data.hpRemaining / worldBoss.data.maxHp) * 100).toFixed(2)}%`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm font-bold">
                  <span>
                    👑 星渊魔君（第 {worldBoss.data.cycleId} 周期）剩余{" "}
                    {((worldBoss.data.hpRemaining / worldBoss.data.maxHp) * 100).toFixed(2)}%
                  </span>
                  <span className="text-xs text-[var(--dim)]">
                    {formatCombatNumber(worldBoss.data.hpRemaining)} /{" "}
                    {formatCombatNumber(worldBoss.data.maxHp)} · 结算{" "}
                    {new Date(worldBoss.data.endsAt).toLocaleString("zh-CN", {
                      month: "numeric",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    · 已有 {worldBoss.data.participants} 人参战
                  </span>
                </div>
                <div className="mt-1 h-4 overflow-hidden rounded-full border-[3px] border-[#241133] bg-black/50">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-600 via-red-500 to-amber-400 transition-all"
                    style={{
                      width: `${Math.max(0, Math.min(100, (worldBoss.data.hpRemaining / worldBoss.data.maxHp) * 100))}%`,
                    }}
                  />
                </div>
                <div className="mt-1.5 text-sm">
                  我的本周期总伤害：
                  <b className="text-[var(--accent-2)]">
                    {formatCombatNumber(worldBoss.data.myDamage)}
                  </b>
                  {worldBoss.data.myRank
                    ? ` · 当前第 ${worldBoss.data.myRank} 名`
                    : worldBoss.data.isAdmin
                      ? " · 管理员测验号不进排行榜"
                      : " · 还没上榜，打一场就上榜"}
                  {" · "}今日还剩 {Math.min(runsLeft, worldBoss.data.runsLeftToday)} 次
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={runsLeft <= 0 || worldBoss.data.runsLeftToday <= 0}
                  onClick={props.onStartChallenge}
                  aria-label={
                    runsLeft > 0
                      ? `进入世界挑战打星渊魔君，今天还剩 ${runsLeft} 次，每次 ${WORLD_BOSS_SECONDS} 秒，真实高塔血量`
                      : "世界挑战今天 3 次已打完"
                  }
                  className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-50"
                >
                  {runsLeft > 0 && worldBoss.data.runsLeftToday > 0
                    ? `⚔️ 打星渊魔君（今日剩 ${Math.min(runsLeft, worldBoss.data.runsLeftToday)} 次）`
                    : "今天 3 次已打完，明天再来"}
                </button>
                <span className="text-xs text-[var(--dim)]">
                  {WORLD_BOSS_SECONDS} 秒 · 站桩远程 Boss 打你的真实高塔 · 伤害扣全服血条并进排行榜
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 @min-[640px]:grid-cols-2">
                <div>
                  <h4 className="text-sm font-bold">🏆 本周期伤害排行榜</h4>
                  {worldBoss.data.entries.length === 0 ? (
                    <p className="mt-1 text-sm text-[var(--dim)]">
                      还没有人打过这一轮的星渊魔君，你来打第一场。
                    </p>
                  ) : (
                    <ol className="mt-1 space-y-1 text-sm">
                      {worldBoss.data.entries.map((e) => (
                        <li
                          key={e.rank}
                          className={`flex items-baseline justify-between gap-2 rounded-lg px-2 py-1 ${
                            e.isMe ? "bg-[var(--accent)]/25 font-bold" : "bg-black/25"
                          }`}
                        >
                          <span className="min-w-0 truncate">
                            {e.rank === 1 ? "🥇" : e.rank === 2 ? "🥈" : e.rank === 3 ? "🥉" : `第 ${e.rank} 名`}{" "}
                            {e.username}
                            {e.isMe ? "（我）" : ""}
                            {e.rank <= 3 && <span className="text-[#f0abfc]"> ✨特殊衣服区</span>}
                          </span>
                          <span className="shrink-0 font-bold text-[var(--accent-2)]">
                            {formatCombatNumber(e.damage)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
                <div>
                  <h4 className="text-sm font-bold">🎁 结算奖励表（名次越靠后品质越低）</h4>
                  <ul className="mt-1 space-y-1 text-sm">
                    {WORLD_BOSS_REWARD_TABLE.map((row) => (
                      <li
                        key={row.rank}
                        className="flex items-baseline justify-between gap-2 rounded-lg bg-black/25 px-2 py-1"
                      >
                        <span className="shrink-0 font-bold">{row.rank}</span>
                        <span className="text-right">{row.reward}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
                    特殊衣服部位随机、结算直接进衣柜（衣柜满则按同等级普通衣服参考价分解成金币）；
                    金币/水晶球/碎片结算直接到账。单场伤害有服务端上限，防刷。
                  </p>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {tab === "auction" && (
        <div className="gothic-panel p-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-sm font-bold">🔨 拍卖行（玩家拍卖衣服）</h3>
            <button
              type="button"
              onClick={() => void auction.refetch()}
              aria-label="刷新拍卖行列表"
              className="rounded-lg bg-[var(--surface-2)] px-3 py-1.5 text-xs font-bold transition hover:text-[var(--accent-2)]"
            >
              🔄 刷新
            </button>
            <span className="text-xs text-[var(--dim)]">
              出价金币先托管，被超过自动退回；到期最高价成交，刷新列表即可同步到账金币/衣服。衣柜上限 {CLOTHING_INVENTORY_MAX} 件，满柜时返还的衣服自动分解为金币到账，不会消失。想卖衣服去衣柜点「上架拍卖」。✨特殊衣服也可以上架拍卖，成交、取消或到期退回后特殊标记都保留。
            </span>
          </div>
          {auction.isPending ? (
            <p className="mt-2 text-sm text-[var(--dim)]">正在读取拍卖行…</p>
          ) : auction.isError ? (
            <p role="alert" className="mt-2 text-sm text-red-300">
              拍卖行读取失败，点刷新重试。
            </p>
          ) : listings.length === 0 ? (
            <p className="mt-2 text-sm text-[var(--dim)]">
              拍卖行现在没有衣服在拍。去衣柜把用不上的衣服上架，或等其他玩家上架。
            </p>
          ) : (
            <div className="mt-2 grid grid-cols-1 gap-1.5 @min-[640px]:grid-cols-2">
              {listings.map((listing) => {
                const piece = { slot: listing.slot, level: listing.level, special: listing.special };
                const slot = clothingSlotById(listing.slot);
                const color = listing.special
                  ? "#f0abfc"
                  : CLOTHING_LEVEL_COLORS[listing.level - 1]!;
                const minNext =
                  listing.currentBid > 0 ? listing.currentBid + 1 : listing.startPrice;
                const bidText = bidTexts[listing.id] ?? String(minNext);
                return (
                  <div
                    key={listing.id}
                    className="rounded-xl border-[3px] px-2.5 py-2"
                    style={
                      specialPieceStyle(piece) ?? {
                        borderColor: color,
                        background: CLOTHING_LEVEL_BG[listing.level - 1],
                      }
                    }
                    aria-label={`拍卖${pieceLabel(piece)}，卖家 ${listing.sellerName}，当前价 ${listing.currentBid || listing.startPrice} 金币`}
                  >
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="truncate font-display text-[13px] font-bold">
                        {slot.icon} {clothingPieceName(piece)}
                        {listing.special && (
                          <span className="ml-1 rounded bg-fuchsia-300 px-1 py-px text-[9px] font-bold text-fuchsia-950">
                            ✨ 特殊
                          </span>
                        )}
                        {listing.isMine && (
                          <span className="ml-1 rounded bg-[var(--accent)] px-1 py-px text-[9px] font-bold text-white">
                            我上架的
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-[11px] font-bold" style={{ color }}>
                        {listing.level} 级 · {timeLeftText(listing.endsAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs font-bold" style={{ color }}>
                      {clothingEffectText(piece)}
                      <span className="ml-1.5 text-[10px] font-normal text-[var(--dim)]">
                        {slot.name} · 战力 {formatPower(clothingPiecePower(listing.level))} · 卖家{" "}
                        {listing.sellerName}
                      </span>
                    </div>
                    <div className="mt-1 text-xs">
                      {listing.currentBid > 0 ? (
                        <>
                          当前价 <b className="text-[var(--accent-2)]">🪙 {listing.currentBid}</b>
                          <span className="text-[var(--dim)]">
                            （{listing.iAmBidder ? "你出价最高" : `${listing.bidderName ?? "有人"} 出价最高`}）
                          </span>
                        </>
                      ) : (
                        <>
                          起拍价 <b className="text-[var(--accent-2)]">🪙 {listing.startPrice}</b>
                          <span className="text-[var(--dim)]">（还没人出价）</span>
                        </>
                      )}
                      {listing.buyoutPrice !== null && (
                        <span className="ml-1.5">
                          一口价 <b className="text-[var(--accent-2)]">🪙 {listing.buyoutPrice}</b>
                        </span>
                      )}
                    </div>
                    {listing.isMine ? (
                      <div className="mt-1.5">
                        {listing.currentBid > 0 ? (
                          <span className="text-[11px] text-[var(--dim)]">
                            已有人出价，到期自动成交，金币进你的存档。
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={auctionBusy}
                            onClick={() => cancel.mutate(listing.id)}
                            aria-label={`下架我拍卖的${pieceLabel(piece)}`}
                            className="rounded-md bg-[var(--surface-2)] px-2.5 py-1.5 text-[11px] font-bold transition hover:text-[var(--accent-2)] disabled:opacity-60"
                          >
                            下架退回衣柜
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <label className="flex items-center gap-1 text-xs">
                          出价
                          <GameTextField
                            config={{
                              id: `auction-bid-${listing.id}`,
                              label: `给${pieceLabel(piece)}出价（金币，至少 ${minNext}）`,
                              value: bidText,
                              placeholder: `至少 ${minNext}`,
                              maxLength: String(AUCTION_MAX_PRICE).length,
                              mode: "num",
                              submitLabel: "完成",
                              onChange: (v) =>
                                setBidTexts((prev) => ({ ...prev, [listing.id]: v })),
                            }}
                            className="w-20 rounded-md border-[3px] border-[#241133] bg-[var(--surface-2)] px-1.5 py-1 text-xs text-white"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={auctionBusy}
                          onClick={() => {
                            const amount = Math.floor(Number(bidText));
                            if (!Number.isFinite(amount) || amount < minNext) {
                              setNotice(`出价至少要 ${minNext} 金币。`);
                              return;
                            }
                            bid.mutate({ listingId: listing.id, amount });
                          }}
                          aria-label={`确认出价竞拍${pieceLabel(piece)}`}
                          className="rounded-md bg-[var(--accent)] px-2.5 py-1.5 text-[11px] font-bold text-white transition hover:brightness-110 disabled:opacity-60"
                        >
                          🔨 出价
                        </button>
                        {listing.buyoutPrice !== null && (
                          <button
                            type="button"
                            disabled={auctionBusy}
                            onClick={() => buyout.mutate(listing.id)}
                            aria-label={`一口价 ${listing.buyoutPrice} 金币买下${pieceLabel(piece)}`}
                            className="rounded-md bg-[var(--accent-2)] px-2.5 py-1.5 text-[11px] font-bold text-amber-950 transition hover:brightness-110 disabled:opacity-60"
                          >
                            一口价 🪙 {listing.buyoutPrice}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
