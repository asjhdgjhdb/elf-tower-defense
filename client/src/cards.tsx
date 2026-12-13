// Card modeling for 精灵守塔: the physical look of a card, shared by the
// deck builder, the home card-selection panel and the in-battle card
// bar. The face itself is the actual artwork cropped from the five
// selection sheets the user approved (see ./cardArt.ts) — frame, name
// plate, illustration and effect preview are the picked card, not a
// re-draw. Around it this module adds only the live game information
// the sheet does not know: the permanent rank pips, the in-battle star
// level, the selected check and the cooldown veil, all kept to the
// card's edges so the artwork's subject stays clear. In battle
// (variant "mini") the hand shows the bare face only — no rank for
// any card, stars only for normal cards (user request); rank stays
// on the selection / codex faces outside battle.
//
// The outer frame still carries the card's element colour (from the
// per-card themes below): legendary cards keep the ornate gold frame
// with an element halo, advanced frames brighten with rank (IV glows,
// V turns gold-edged), and normal cards wear the simple teal frame
// that upgrades with star level.

import type { CSSProperties } from "react";
import { NORMAL_ART, SKILL_ART } from "./cardArt";
import {
ELEMENT_META,
ELEMENT_ORDER,
RANK_MAX,
RANK_NAMES,
SKILL_COSTS,
normalStatLine,
skillStatLine,
type ElementKey,
type NormalCard,
type SkillCard,
} from "./gameData";

// The whole-element cost of a skill card's first manual cast, as
// coloured element glyphs (金3 水2 …). Used on both card-face sizes.
export function CostGlyphs(props: { cardId: number; className?: string }) {
  const cost = SKILL_COSTS[props.cardId] ?? {};
  const entries = ELEMENT_ORDER.filter((key) => (cost[key] ?? 0) > 0);
  if (!entries.length) return null;
  return (
    <span className={`inline-flex items-center gap-[3px] font-bold leading-none ${props.className ?? ""}`}>
      {entries.map((key: ElementKey) => (
        <span key={key} style={{ color: ELEMENT_META[key].color }}>
          {ELEMENT_META[key].label}
          {cost[key]}
        </span>
      ))}
    </span>
  );
}

export interface CardTheme {
  bg: string;
  glow: string;
  accent: string;
  soft: string;
}

const SKILL_THEMES: Record<number, CardTheme> = {
  1: { bg: "radial-gradient(circle at 50% 32%, #3f9142 0%, #14532d 55%, #071a0e 100%)", glow: "#86efac", accent: "#4ade80", soft: "#bbf7d0" }, // 月光藤蔓 · 藤蔓月光
  2: { bg: "radial-gradient(circle at 50% 32%, #7dd3fc 0%, #4c1d95 52%, #12041f 100%)", glow: "#bae6fd", accent: "#a78bfa", soft: "#c4b5fd" }, // 恶魔齿轮 · 紫黑恶魔头 + 冰蓝齿轮
  3: { bg: "radial-gradient(circle at 50% 32%, #fde68a 0%, #b45309 55%, #2a1503 100%)", glow: "#fef3c7", accent: "#f59e0b", soft: "#fde68a" }, // 圣光锁链 · 圣光
  4: { bg: "radial-gradient(circle at 50% 32%, #cbd5e1 0%, #475569 55%, #0f172a 100%)", glow: "#e2e8f0", accent: "#94a3b8", soft: "#e2e8f0" }, // 迷雾领域 · 迷雾
  5: { bg: "radial-gradient(circle at 50% 32%, #fdba74 0%, #c2410c 55%, #2a0a04 100%)", glow: "#fdba74", accent: "#fb923c", soft: "#fed7aa" }, // 爆裂火球 · 火
  6: { bg: "radial-gradient(circle at 50% 32%, #ddd6fe 0%, #6d28d9 55%, #1e1033 100%)", glow: "#e9d5ff", accent: "#a78bfa", soft: "#ddd6fe" }, // 雷电连锁 · 紫电
  7: { bg: "radial-gradient(circle at 50% 32%, #d8b4fe 0%, #7c3aed 55%, #2e1065 100%)", glow: "#e9d5ff", accent: "#a78bfa", soft: "#ddd6fe" }, // 奥术箭雨 · 奥术
  8: { bg: "radial-gradient(circle at 50% 32%, #eff6ff 0%, #2563eb 55%, #0a1633 100%)", glow: "#dbeafe", accent: "#93c5fd", soft: "#bfdbfe" }, // 精灵贯穿箭 · 蓝白星光
  9: { bg: "radial-gradient(circle at 50% 32%, #fef3c7 0%, #b45309 55%, #241103 100%)", glow: "#fde68a", accent: "#fbbf24", soft: "#fde68a" }, // 时间停滞 · 金色时钟
  10: { bg: "radial-gradient(circle at 50% 32%, #86efac 0%, #15803d 55%, #052e16 100%)", glow: "#bbf7d0", accent: "#4ade80", soft: "#bbf7d0" }, // 世界树根须 · 世界树
  11: { bg: "radial-gradient(circle at 50% 32%, #e9d5ff 0%, #6d28d9 55%, #170b2e 100%)", glow: "#ddd6fe", accent: "#c4b5fd", soft: "#ede9fe" }, // 月蚀领域 · 月蚀
  12: { bg: "radial-gradient(circle at 50% 32%, #f87171 0%, #7f1d1d 52%, #0c0505 100%)", glow: "#fca5a5", accent: "#ef4444", soft: "#fecaca" }, // 放逐之门 · 黑曜石地狱之门 + 深红锁链
  13: { bg: "radial-gradient(circle at 50% 32%, #fed7aa 0%, #dc2626 55%, #1c0505 100%)", glow: "#fecaca", accent: "#f97316", soft: "#ffedd5" }, // 陨星坠落 · 陨星
  14: { bg: "radial-gradient(circle at 50% 32%, #fef9c3 0%, #f59e0b 55%, #451a03 100%)", glow: "#ffffff", accent: "#fbbf24", soft: "#fef9c3" }, // 圣光审判 · 圣光
  15: { bg: "radial-gradient(circle at 50% 32%, #fdba74 0%, #b91c1c 55%, #1c0505 100%)", glow: "#fed7aa", accent: "#f97316", soft: "#ffedd5" }, // 古龙吐息 · 绯红熔金龙焰
  16: { bg: "radial-gradient(circle at 50% 32%, #f8fafc 0%, #3b82f6 55%, #0a1430 100%)", glow: "#eff6ff", accent: "#bfdbfe", soft: "#dbeafe" }, // 终焉之箭 · 蓝白月光
};

// Five rank pips, filled up to the card's permanent rank. `compact`
// drops the rank-name text (the small battle-hand faces have no room
// for it; the pips alone still read clearly).
export function RankPips(props: { rank: number; className?: string; compact?: boolean }) {
  const rank = Math.max(1, Math.min(RANK_MAX, props.rank));
  return (
    <span className={`inline-flex items-center gap-[2px] ${props.className ?? ""}`} aria-label={RANK_NAMES[rank - 1]}>
      {Array.from({ length: RANK_MAX }, (_, i) => (
        <span
          key={i}
          className={`inline-block h-[5px] w-[5px] rotate-45 ${i < rank ? "bg-amber-300" : "bg-white/25"}`}
        />
      ))}
      {!props.compact && <span className="ml-0.5 text-[9px] font-bold text-amber-200">{RANK_NAMES[rank - 1]}</span>}
    </span>
  );
}

export const TARGET_LABEL: Record<SkillCard["target"], string> = {
  position: "范围",
  target: "单体",
  line: "直线",
  full: "全屏",
  instant: "立即",
};

export interface SkillFaceProps {
  card: SkillCard;
  variant?: "full" | "mini" | "compact";
  rank?: number;
  selected?: boolean;
  armed?: boolean;
  cooldown?: number;
  onClick?: () => void;
  ariaLabel?: string;
}

export function SkillCardFace(props: SkillFaceProps) {
  const { card } = props;
  const mini = props.variant === "mini";
  const compact = props.variant === "compact";
  const legendary = card.tier === "传说";
  const rank = Math.max(1, Math.min(RANK_MAX, props.rank ?? 1));
  const theme = SKILL_THEMES[card.id] ?? {
    bg: "",
    glow: "#c4b5fd",
    accent: "#7c5cd6",
    soft: "#a5b4fc",
  };
  let frameCls = "";
  let frameStyle: CSSProperties | undefined;
  if (legendary) {
    frameCls = "bg-gradient-to-b from-[#f6e2a0] via-[#c9962e] to-[#7c5410]";
    frameStyle = { boxShadow: `0 0 16px ${theme.accent}66, 0 0 8px rgba(232,196,118,0.5)` };
  } else if (rank >= 5) {
    frameStyle = {
      background: `linear-gradient(to bottom, #f6e2a0, ${theme.accent} 55%, #232046)`,
      boxShadow: `0 0 14px ${theme.accent}80`,
    };
  } else if (rank >= 4) {
    frameStyle = {
      background: `linear-gradient(to bottom, ${theme.soft}, ${theme.accent} 55%, #232046)`,
      boxShadow: `0 0 12px ${theme.accent}66`,
    };
  } else {
    frameStyle = { background: `linear-gradient(to bottom, ${theme.soft}, ${theme.accent} 55%, #232046)` };
  }
  if (mini) {
    // Battle page, scheme A （月光蓝白）: the small in-battle faces all
    // wear one unified moonlight blue-white crystal frame, whatever
    // the card's own colours are (full-size faces keep theirs).
    // Polish pass: the frame gradient runs slightly translucent and
    // its glow is softer, so the hand reads as fine moonlit filigree
    // over the deepened lane instead of a bright solid rim.
    frameCls = "";
    frameStyle = legendary
      ? {
          background:
            "linear-gradient(to bottom, rgba(255,255,255,0.60), rgba(186,230,253,0.52) 55%, rgba(37,99,235,0.55))",
          boxShadow: "0 0 8px rgba(191,219,254,0.30)",
        }
      : {
          background:
            "linear-gradient(to bottom, rgba(240,249,255,0.55), rgba(147,197,253,0.48) 55%, rgba(30,64,175,0.55))",
          boxShadow: "0 0 5px rgba(147,197,253,0.18)",
        };
  }
  const cd = props.cooldown ?? 0;
  const art = SKILL_ART[card.id];
  const inner = (
    <>
      <div className={`relative overflow-hidden rounded-[8px] bg-[#10142a] ${legendary ? "card-sheen" : ""}`}>
        {art && (
          <img
            src={art}
            alt=""
            draggable={false}
            className="pointer-events-none block w-full select-none"
          />
        )}
        {compact ? (
          // Compact face for the card-selection screens: the picked
          // artwork plus one slim info strip (tier/type, rank, CD,
          // element cost) — no description / stat paragraphs, so a
          // whole grid of cards stays small.
          <div className="px-1 py-0.5">
            <div className="flex items-center justify-between gap-0.5">
              <span
                className={`whitespace-nowrap rounded px-0.5 py-px text-[8px] font-bold ${legendary ? "bg-amber-400 text-amber-950" : "text-[#141830]"}`}
                style={legendary ? undefined : { background: theme.accent }}
              >
                {card.tier}·{card.type}
              </span>
              <RankPips rank={rank} compact />
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-0.5 text-[8px] text-white/55">
              <span className="whitespace-nowrap">冷却 {card.cd} 秒</span>
              <CostGlyphs cardId={card.id} className="text-[8px]" />
            </div>
            {props.selected !== undefined && (
              <div className={`mt-0.5 text-right text-[8px] ${props.selected ? "font-bold text-emerald-300" : "text-white/45"}`}>
                {props.selected ? "✓ 已带入" : "点击选择"}
              </div>
            )}
          </div>
        ) : mini ? // In battle the hand shows the bare card face only
          // (user request): no rank pips, no tier badge, no cost strip
          // — rank lives on the selection / codex faces outside battle.
          null : (
          <div className="px-2 py-1.5">
            <div className="flex items-center justify-between">
              <span
                className={`whitespace-nowrap rounded px-1 py-px text-[9px] font-bold ${legendary ? "bg-amber-400 text-amber-950" : "text-[#141830]"}`}
                style={legendary ? undefined : { background: theme.accent }}
              >
                {card.tier}·{card.type}
              </span>
              <span className="whitespace-nowrap text-[9px] text-white/60">{TARGET_LABEL[card.target]}</span>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <RankPips rank={rank} />
              <span className="text-[9px] text-white/55">冷却 {card.cd} 秒</span>
            </div>
            <p className="mt-1 line-clamp-2 min-h-7 text-[10px] leading-snug text-white/70">{card.desc}</p>
            <div className="mt-1 flex items-center gap-1 text-[9px] text-white/55">
              <span>每次释放消耗</span>
              <CostGlyphs cardId={card.id} className="text-[10px]" />
              <span className="text-white/40">卡牌不消失，可重复释放</span>
            </div>
            <div className="mt-1 border-t border-white/10 pt-1 text-[9px] leading-snug text-sky-200/90">
              {skillStatLine(card.id, rank)}
            </div>
            <div className="mt-0.5 flex items-center justify-between text-[9px] text-white/55">
              <span>实际数值（含当前阶位，另随关卡/波数成长）</span>
              {props.selected !== undefined && (
                <span className={props.selected ? "font-bold text-emerald-300" : ""}>
                  {props.selected ? "✓ 已带入" : "点击选择"}
                </span>
              )}
            </div>
          </div>
        )}
        {cd > 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60">
            <span className="text-lg font-bold text-white">{Math.ceil(cd)}</span>
            <span className="text-[9px] text-white/70">冷却中</span>
          </div>
        )}
      </div>
      {props.selected && (
        <span className="absolute -right-1 -top-1 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-400 text-[11px] font-bold text-emerald-950 shadow">
          ✓
        </span>
      )}
    </>
  );
  const cls = `relative block rounded-[10px] ${mini ? "p-[1px]" : "p-[2px]"} text-left transition ${frameCls} ${
    props.armed ? "armed-glow -translate-y-1" : ""
  } ${cd > 0 ? "opacity-70" : ""} ${props.selected === false ? "opacity-75 hover:opacity-100" : ""}`;
  if (props.onClick) {
    return (
      <button
        type="button"
        aria-label={props.ariaLabel ?? `技能卡 ${card.name}`}
        aria-pressed={props.selected}
        disabled={cd > 0}
        onClick={props.onClick}
        className={`${cls} w-full`}
        style={frameStyle}
      >
        {inner}
      </button>
    );
  }
  return (
    <div className={cls} style={frameStyle}>
      {inner}
    </div>
  );
}

// Circular skill icon for the battle bar (reference-image layout):
// the card's artwork cropped into a round silver-blue medallion —
// gold ring for legendary cards — with the element cost as a small
// badge at the top-left rim and a crescent notch at the bottom.
// No rank, no name plate: the battle hand stays icon-only, exactly
// like the reference's left card zone.
export function SkillOrb(props: {
  card: SkillCard;
  armed?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}) {
  const { card } = props;
  const legendary = card.tier === "传说";
  const art = SKILL_ART[card.id];
  const inner = (
    <>
      <span
        className="block h-full w-full overflow-hidden rounded-full border border-sky-100/25 bg-[#0b1526]"
        style={{ boxShadow: "inset 0 0 0 1px rgba(2,8,23,0.55), inset 0 -8px 12px rgba(2,8,23,0.45)" }}
      >
        {art && (
          <img
            src={art}
            alt=""
            draggable={false}
            className="pointer-events-none block h-full w-full select-none object-cover object-[center_18%]"
          />
        )}
      </span>
      <span className="absolute -left-0.5 -top-0.5 z-10 rounded-full border border-sky-100/30 bg-[#081226]/90 px-1 py-px shadow">
        <CostGlyphs cardId={card.id} className="text-[8px]" />
      </span>
      <span
        aria-hidden
        className="absolute -bottom-0.5 left-1/2 z-10 -translate-x-1/2 text-[9px] leading-none text-sky-100/85"
        style={{ textShadow: "0 0 4px rgba(125,211,252,0.9)" }}
      >
        ☾
      </span>
    </>
  );
  const cls = `relative block h-full w-full rounded-full p-[2px] transition ${
    legendary
      ? "bg-gradient-to-b from-[#f6e2a0] via-[#c9962e] to-[#7c5410] shadow-[0_0_9px_rgba(232,196,118,0.45)]"
      : "bg-gradient-to-b from-[#e8f3ff] via-[#8fb8e8] to-[#2b4d8f] shadow-[0_0_6px_rgba(147,197,253,0.30)]"
  } ${props.armed ? "armed-glow -translate-y-1" : ""}`;
  if (props.onClick) {
    return (
      <button
        type="button"
        aria-label={props.ariaLabel ?? `技能卡 ${card.name}`}
        onClick={props.onClick}
        className={cls}
      >
        {inner}
      </button>
    );
  }
  return <div className={cls}>{inner}</div>;
}

export interface NormalFaceProps {
  card: NormalCard;
  star: number;
  rank?: number;
  variant?: "full" | "mini" | "compact";
  armed?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

export function NormalCardFace(props: NormalFaceProps) {
  const { card, star } = props;
  const mini = props.variant === "mini";
  const compact = props.variant === "compact";
  const rank = Math.max(1, Math.min(RANK_MAX, props.rank ?? 1));
  // Battle-page mini faces follow scheme A （月光蓝白） unified frames;
  // full faces keep the teal star frames.
  const frame = mini
    ? star >= 3
      ? "bg-gradient-to-b from-white/60 via-[#7dd3fc]/55 to-[#1d4ed8]/60 shadow-[0_0_8px_rgba(191,219,254,0.28)]"
      : star === 2
        ? "bg-gradient-to-b from-[#e0f2fe]/55 via-[#93c5fd]/50 to-[#1e40af]/60"
        : "bg-gradient-to-b from-[#bfdbfe]/55 via-[#60a5fa]/50 to-[#1e3a8a]/60"
    : star >= 3
      ? "bg-gradient-to-b from-[#f6e2a0] via-[#0d9488] to-[#134e4a] shadow-[0_0_14px_rgba(45,212,191,0.5)]"
      : star === 2
        ? "bg-gradient-to-b from-[#99f6e4] via-[#0f766e] to-[#134e4a]"
        : "bg-gradient-to-b from-[#2dd4bf] to-[#115e59]";
  const art = NORMAL_ART[card.id];
  const stars = (
    <span className="whitespace-nowrap text-[10px] leading-none text-amber-300" aria-label={`本局 ${star} 星`}>
      {"★".repeat(star)}
      <span className="text-white/30">{"★".repeat(3 - star)}</span>
    </span>
  );
  const inner = (
    <div className={`relative overflow-hidden rounded-[8px] bg-[#0d1f22] ${star >= 3 ? "card-sheen" : ""}`}>
      {art && (
        <img
          src={art}
          alt=""
          draggable={false}
          className="pointer-events-none block w-full select-none"
        />
      )}
      {compact ? (
        // Compact face for the card-selection screens: artwork plus a
        // slim strip (rank pips + star level), no description text.
        <div className="flex items-center justify-between px-1 py-0.5">
          <RankPips rank={rank} compact />
          {stars}
        </div>
      ) : mini ? (
        // In battle the hand shows the bare card face plus the
        // in-battle star level only — no rank pips (user request).
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-end bg-gradient-to-t from-black/75 via-black/25 to-transparent px-1 pb-1 pt-4">
          <span className="rounded bg-black/55 px-1 py-px">{stars}</span>
        </div>
      ) : (
        <div className="px-2 py-1.5">
          <div className="flex items-center justify-between">
            <span className="whitespace-nowrap rounded bg-teal-800 px-1 py-px text-[9px] font-bold text-teal-100">普通卡</span>
            {stars}
          </div>
          <div className="mt-1 flex items-center justify-between">
            <RankPips rank={rank} />
            <span className="text-[9px] text-white/50">永久阶位</span>
          </div>
          <p className="mt-1 line-clamp-2 min-h-7 text-[10px] leading-snug text-white/70">{card.desc}</p>
          <div className="mt-1 border-t border-white/10 pt-1 text-[9px] leading-snug text-sky-200/90">
            {normalStatLine(card.id, star, rank)}
          </div>
          <div className="mt-0.5 text-[9px] text-white/55">
            实际数值（含阶位与星级）；星级是本局临时合成，3 张同名同星合成升星
          </div>
        </div>
      )}
    </div>
  );
  const cls = `relative block rounded-[10px] ${mini ? "p-[1px]" : "p-[2px]"} text-left transition ${frame} ${props.armed ? "armed-glow -translate-y-1" : ""}`;
  if (props.onClick) {
    return (
      <button
        type="button"
        aria-label={props.ariaLabel ?? `普通卡 ${card.name} ${star} 星`}
        onClick={props.onClick}
        className={`${cls} w-full`}
      >
        {inner}
      </button>
    );
  }
  return <div className={cls}>{inner}</div>;
}
