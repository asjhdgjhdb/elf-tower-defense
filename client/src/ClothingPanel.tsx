// 衣服 panel (2026-12-18): six slots （王冠/上衣/裤子/鞋子/斗篷/
// 饰品）, no sets, no quality tiers, levels 1-5 only. Three ways
// to get pieces, all user-fixed: buy with 游戏币 in the shop tab,
// drop from 世界挑战 (daily challenge battle), or trade with other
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
CHALLENGE_DROP_WEIGHTS,
CHALLENGE_LOSS_MIN_WAVES,
CHALLENGE_RUNS_PER_DAY,
CLOTHING_INVENTORY_MAX,
CLOTHING_LEVEL_BG,
CLOTHING_LEVEL_COLORS,
CLOTHING_LEVEL_MAX,
CLOTHING_SLOTS,
POWER_CAPS,
WAVES_PER_LEVEL,
challengeLevelFor,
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

function pieceLabel(piece: { slot: number; level: number }): string {
  const slot = clothingSlotById(piece.slot);
  return `${slot.icon} ${clothingPieceName(piece)}（${slot.name} · ${piece.level} 级）`;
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
  const highestCleared = save.progress.reduce(
    (max, entry) => (entry.waves >= WAVES_PER_LEVEL && entry.level > max ? entry.level : max),
    0,
  );
  const challengeLevel = challengeLevelFor(highestCleared);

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
          (a, b) => (!a || b.level > a.level ? b : a),
          null,
        );
      return best?.uid ?? null;
    });
    props.onChange({ ...stripSave(save), equippedClothes: equipped });
    setNotice(
      `已一键穿上每个部位等级最高的一件（共 ${equipped.filter(Boolean).length} 件），衣服战力 ${formatPower(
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
        `金币不足：${slot.icon} ${slot.pieceNames[level - 1]}（${slot.name} ${level} 级）要 ${price} 金币，你有 ${save.coins}。先去闯关赚金币，或打世界挑战掉衣服。`,
      );
      return;
    }
    if (save.clothes.length >= CLOTHING_INVENTORY_MAX) {
      setNotice(`衣柜满了（上限 ${CLOTHING_INVENTORY_MAX} 件），先分解一些低等级衣服再买。`);
      return;
    }
    const piece: ClothingInstance = { uid: newUid(), slot: slotId, level };
    const clothes = [...save.clothes, piece];
    const equipped = equippedArray();
    const wornPiece = wornBySlot.get(slotId);
    const autoWorn = !wornPiece || level > wornPiece.level;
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
    (a, b) => a.slot - b.slot || b.level - a.level,
  );
  const listings = auction.data?.listings ?? [];

  const pieceCard = (piece: ClothingInstance) => {
    const slot = clothingSlotById(piece.slot);
    const color = CLOTHING_LEVEL_COLORS[piece.level - 1]!;
    const isWorn = save.equippedClothes[piece.slot - 1] === piece.uid;
    return (
      <div
        key={piece.uid}
        className="rounded-xl border-[3px] px-2.5 py-2"
        style={{ borderColor: color, background: CLOTHING_LEVEL_BG[piece.level - 1] }}
        aria-label={`${pieceLabel(piece)}，${clothingEffectText(piece)}${isWorn ? "，已穿上" : ""}`}
      >
        <div className="flex items-baseline justify-between gap-1">
          <span className="truncate font-display text-[13px] font-bold">
            {slot.icon} {clothingPieceName(piece)}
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
              上架后这件衣服离开衣柜（穿着的会自动脱下），24 小时到期最高价成交，金币直接进你的存档；没人出价到期退回衣柜。商店价 {clothingPrice(piece.level)} 金币。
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
          6 件 5 级正好满）。获取：<b>金币商店买</b>、<b>世界挑战掉</b>、<b>拍卖行跟其他玩家拍</b>。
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
            const color = piece ? CLOTHING_LEVEL_COLORS[piece.level - 1]! : "var(--dim)";
            return (
              <div
                key={slot.id}
                className="rounded-xl border-[3px] px-2 py-1.5 text-center"
                style={{
                  borderColor: color,
                  background: piece ? CLOTHING_LEVEL_BG[piece.level - 1] : "rgba(0,0,0,0.25)",
                }}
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
                  {piece ? `${clothingPieceName(piece)} ${piece.level}级` : `${slot.name} · 空`}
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
              衣柜是空的。去金币商店买一件，或打世界挑战掉衣服，或上拍卖行拍其他玩家的。
            </p>
          ) : (
            <div className="mt-2 grid grid-cols-1 gap-1.5 @min-[640px]:grid-cols-2 @min-[900px]:grid-cols-3">
              {sortedClothes.map(pieceCard)}
            </div>
          )}
          <p className="mt-2 text-[11px] text-[var(--dim)]">
            分解返还商店价的 30%。重复的低等级衣服可以分解换金币，或上架拍卖行卖给其他玩家。
          </p>
        </div>
      )}

      {tab === "shop" && (
        <div className="gothic-panel p-3">
          <h3 className="font-display text-sm font-bold">🛒 金币商店（游戏币购买）</h3>
          <p className="mt-1 text-xs text-[var(--dim)]">
            不同价值的衣服有不同的等级：同一部位 1-5 级明码标价，买下自动穿上（比身上穿的等级高时）。
          </p>
          <div className="mt-2 flex flex-col gap-2.5">
            {CLOTHING_SLOTS.map((slot) => (
              <div key={slot.id}>
                <div className="text-xs font-bold text-[var(--dim)]">
                  {slot.icon} {slot.name} · {slot.statLabel}（每级 +{slot.perLevel}%）
                  {wornBySlot.get(slot.id) && (
                    <span className="ml-1.5">
                      已穿 {wornBySlot.get(slot.id)!.level} 级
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
          <h3 className="font-display text-sm font-bold">🌍 世界挑战（掉衣服）</h3>
          <p className="mt-1.5 text-sm leading-relaxed">
            每天 <b>{CHALLENGE_RUNS_PER_DAY} 次</b>的挑战战斗，按你的进度定强度（当前按第 {challengeLevel}{" "}
            关强度，怪物血量 ×1.5、伤害 ×1.3）。<b>通关必掉 1 件衣服</b>（部位随机，等级概率：
            1级 {CHALLENGE_DROP_WEIGHTS[0]}% / 2级 {CHALLENGE_DROP_WEIGHTS[1]}% / 3级{" "}
            {CHALLENGE_DROP_WEIGHTS[2]}% / 4级 {CHALLENGE_DROP_WEIGHTS[3]}% / 5级{" "}
            {CHALLENGE_DROP_WEIGHTS[4]}%）；失败守满 {CHALLENGE_LOSS_MIN_WAVES} 波也掉 1 件 1-2
            级。打到一半退出不扣次数，打完结算才扣。
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={runsLeft <= 0}
              onClick={props.onStartChallenge}
              aria-label={
                runsLeft > 0
                  ? `进入世界挑战，今天还剩 ${runsLeft} 次，按第 ${challengeLevel} 关强度`
                  : "世界挑战今天 3 次已打完"
              }
              className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-50"
            >
              {runsLeft > 0 ? `⚔️ 进入世界挑战（今日剩 ${runsLeft} 次）` : "今天 3 次已打完，明天再来"}
            </button>
            <span className="text-xs text-[var(--dim)]">
              当前挑战强度：第 {challengeLevel} 关（最高通关 {highestCleared} 关 + 15，上限 100 关）
            </span>
          </div>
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
              出价金币先托管，被超过自动退回；到期最高价成交，刷新列表即可同步到账金币/衣服。衣柜上限 {CLOTHING_INVENTORY_MAX} 件，满柜时返还的衣服自动分解为金币到账，不会消失。想卖衣服去衣柜点「上架拍卖」。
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
                const piece = { slot: listing.slot, level: listing.level };
                const slot = clothingSlotById(listing.slot);
                const color = CLOTHING_LEVEL_COLORS[listing.level - 1]!;
                const minNext =
                  listing.currentBid > 0 ? listing.currentBid + 1 : listing.startPrice;
                const bidText = bidTexts[listing.id] ?? String(minNext);
                return (
                  <div
                    key={listing.id}
                    className="rounded-xl border-[3px] px-2.5 py-2"
                    style={{ borderColor: color, background: CLOTHING_LEVEL_BG[listing.level - 1] }}
                    aria-label={`拍卖${pieceLabel(piece)}，卖家 ${listing.sellerName}，当前价 ${listing.currentBid || listing.startPrice} 金币`}
                  >
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="truncate font-display text-[13px] font-bold">
                        {slot.icon} {clothingPieceName(piece)}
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
