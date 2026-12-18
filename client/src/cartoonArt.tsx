// cartoonArt.tsx — B 卡通夸张风 DOM/SVG 素材（2026-12-17 全游戏换
// 风格）：首页主角立绘、UI 图标、22 张卡面主体、怪物小图，全部
// 粗描边（ink）+ 平涂大色块，与战斗 canvas 的 cartoon.ts 同一
// 视觉语言。旧贴图素材保留在 assets/ 作回退，不再引用。

import { memo, useEffect, useRef } from "react";
import { drawCartoonMonsterPortrait } from "./cartoon";

export const INK = "#241133";
const SW = 5; // 主描边宽（viewBox 100 单位）

// ---------- 主角立绘（首页/登录） ----------

/** 卡通精灵法师立绘：大头、金发大团、尖耳、青绿斗篷、白裙、法杖蓝宝珠。 */
function CartoonElfSvgInner(props: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 300"
      className={props.className}
      role="img"
      aria-label="主角：精灵法师（卡通夸张风）"
    >
      {/* 斗篷 */}
      <path d="M78 96 L34 210 L44 282 L84 268 L92 150 Z" fill="#0ca678" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      <path d="M78 96 L56 200 L66 272 L84 268 L92 150 Z" fill="#12b886" />
      {/* 腿与鞋 */}
      <path d="M88 232 L86 278" stroke="#ffd8a8" strokeWidth="15" strokeLinecap="round" />
      <path d="M112 232 L116 278" stroke="#ffd8a8" strokeWidth="15" strokeLinecap="round" />
      <ellipse cx="82" cy="284" rx="17" ry="9" fill="#845ef7" stroke={INK} strokeWidth={SW} />
      <ellipse cx="122" cy="284" rx="17" ry="9" fill="#845ef7" stroke={INK} strokeWidth={SW} />
      {/* 裙子 */}
      <path
        d="M72 118 L128 118 L146 232 L122 220 L100 234 L78 220 L56 232 Z"
        fill="#f1f3f5"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <path d="M100 118 L128 118 L146 232 L122 220 L100 234 Z" fill="#dee2e6" />
      {/* 腰带月亮扣 */}
      <rect x="70" y="112" width="60" height="17" rx="8" fill="#4dabf7" stroke={INK} strokeWidth={SW} />
      <circle cx="100" cy="120" r="10" fill="#ffd23f" stroke={INK} strokeWidth="4" />
      <circle cx="105" cy="117" r="8.4" fill="#4dabf7" />
      {/* 左臂 */}
      <path d="M74 128 L52 178" stroke="#ffd8a8" strokeWidth="15" strokeLinecap="round" />
      <circle cx="50" cy="184" r="10" fill="#ffd8a8" stroke={INK} strokeWidth="4" />
      {/* 法杖（右手高举） */}
      <path d="M150 252 L132 62" stroke="#8a5a2b" strokeWidth="11" strokeLinecap="round" />
      <path d="M150 252 L132 62" stroke={INK} strokeWidth="15" strokeLinecap="round" opacity="0.18" />
      <path d="M126 128 L146 96" stroke="#ffd8a8" strokeWidth="15" strokeLinecap="round" />
      <circle cx="148" cy="92" r="10" fill="#ffd8a8" stroke={INK} strokeWidth="4" />
      {/* 宝珠星芒 */}
      <path
        d="M130 6 L139 34 L168 42 L139 50 L130 78 L121 50 L92 42 L121 34 Z"
        fill="#a5d8ff"
        stroke={INK}
        strokeWidth="4"
        strokeLinejoin="round"
        opacity="0.75"
      />
      <circle cx="130" cy="42" r="24" fill="#4dabf7" stroke={INK} strokeWidth={SW} />
      <circle cx="121" cy="33" r="8" fill="#d0ebff" />
      <circle cx="139" cy="51" r="6" fill="#1971c2" opacity="0.85" />
      {/* 尖耳 */}
      <path d="M66 66 L30 48 L58 88 Z" fill="#ffd8a8" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      <path d="M134 66 L168 44 L142 88 Z" fill="#ffd8a8" stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
      {/* 头 */}
      <circle cx="100" cy="76" r="40" fill="#ffe3c2" stroke={INK} strokeWidth={SW} />
      {/* 金发大团 + 垂发 */}
      <path
        d="M58 70 Q52 22 100 18 Q148 22 142 70 Q128 44 100 46 Q72 44 58 70 Z"
        fill="#ffd23f"
        stroke={INK}
        strokeWidth={SW}
        strokeLinejoin="round"
      />
      <ellipse cx="60" cy="104" rx="15" ry="34" fill="#fab005" stroke={INK} strokeWidth="4" />
      <ellipse cx="140" cy="100" rx="14" ry="30" fill="#fab005" stroke={INK} strokeWidth="4" />
      <ellipse cx="86" cy="34" rx="24" ry="13" fill="#ffe066" />
      {/* 月亮额饰 */}
      <circle cx="100" cy="50" r="10" fill="#e7f5ff" stroke={INK} strokeWidth="4" />
      <circle cx="105" cy="47" r="8.4" fill="#ffd23f" />
      {/* 脸 */}
      <ellipse cx="84" cy="80" rx="6.4" ry="9" fill={INK} />
      <ellipse cx="116" cy="80" rx="6.4" ry="9" fill={INK} />
      <circle cx="86.4" cy="76" r="2.6" fill="#ffffff" />
      <circle cx="118.4" cy="76" r="2.6" fill="#ffffff" />
      <ellipse cx="70" cy="96" rx="9" ry="5.6" fill="#ffa8a8" />
      <ellipse cx="130" cy="96" rx="9" ry="5.6" fill="#ffa8a8" />
      <path d="M91 96 Q100 105 109 96" fill="none" stroke={INK} strokeWidth="4.4" strokeLinecap="round" />
    </svg>
  );
}

// ---------- UI 图标 ----------

export type CartoonIconName =
  | "levels"
  | "shop"
  | "activity"
  | "codex"
  | "cards"
  | "messages"
  | "rank"
  | "profile"
  | "training"
  | "lottery"
  | "pet";

/** 粗描边大色块 UI 图标（viewBox 100）。 */
function CartoonIconInner(props: { name: CartoonIconName; className?: string }) {
  const s = { stroke: INK, strokeWidth: SW, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const body = (() => {
    switch (props.name) {
      case "levels":
        return (
          <>
            <rect x="26" y="38" width="48" height="52" rx="6" fill="#c9bdf2" {...s} />
            <rect x="20" y="24" width="14" height="20" rx="4" fill="#c9bdf2" {...s} />
            <rect x="43" y="24" width="14" height="20" rx="4" fill="#c9bdf2" {...s} />
            <rect x="66" y="24" width="14" height="20" rx="4" fill="#c9bdf2" {...s} />
            <path d="M38 38 L50 10 L62 38 Z" fill="#ff5d8f" {...s} />
            <path d="M42 90 L42 68 Q50 58 58 68 L58 90 Z" fill="#8a5a2b" {...s} />
            <circle cx="50" cy="50" r="6" fill="#ffd23f" {...s} />
          </>
        );
      case "shop":
        return (
          <>
            <path d="M24 36 L76 36 L70 88 Q50 96 30 88 Z" fill="#ff922b" {...s} />
            <path d="M36 36 Q36 16 50 16 Q64 16 64 36" fill="none" {...s} />
            <circle cx="50" cy="62" r="13" fill="#ffd23f" {...s} />
            <path d="M50 54 L50 70 M44 58 Q50 54 56 58 Q50 64 44 66 Q50 70 56 66" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
          </>
        );
      case "activity":
        return (
          <>
            <rect x="22" y="42" width="56" height="46" rx="7" fill="#ff5d8f" {...s} />
            <rect x="16" y="30" width="68" height="17" rx="7" fill="#e0447c" {...s} />
            <rect x="44" y="30" width="12" height="58" fill="#ffd23f" {...s} />
            <ellipse cx="38" cy="20" rx="12" ry="8" fill="#ffd23f" {...s} transform="rotate(-24 38 20)" />
            <ellipse cx="62" cy="20" rx="12" ry="8" fill="#ffd23f" {...s} transform="rotate(24 62 20)" />
          </>
        );
      case "codex":
        return (
          <>
            <path d="M50 26 Q34 14 18 20 L18 84 Q34 78 50 88 Q66 78 82 84 L82 20 Q66 14 50 26 Z" fill="#4dabf7" {...s} />
            <path d="M50 26 L50 88" fill="none" {...s} />
            <path d="M28 36 Q38 32 44 36 M28 50 Q38 46 44 50 M56 36 Q66 32 72 36 M56 50 Q66 46 72 50" fill="none" stroke="#e7f5ff" strokeWidth="5" strokeLinecap="round" />
            <path d="M50 8 L54 18 L64 18 L56 24 L59 34 L50 28 L41 34 L44 24 L36 18 L46 18 Z" fill="#ffd23f" {...s} />
          </>
        );
      case "cards":
        return (
          <>
            <rect x="16" y="30" width="40" height="56" rx="8" fill="#9775fa" {...s} transform="rotate(-13 36 58)" />
            <rect x="44" y="30" width="40" height="56" rx="8" fill="#ffd23f" {...s} transform="rotate(13 64 58)" />
            <rect x="30" y="20" width="40" height="58" rx="8" fill="#ff5d8f" {...s} />
            <path d="M50 34 L55 47 L69 47 L58 56 L62 69 L50 60 L38 69 L42 56 L31 47 L45 47 Z" fill="#ffffff" {...s} />
          </>
        );
      case "messages":
        return (
          <>
            <rect x="14" y="28" width="72" height="50" rx="10" fill="#69db7c" {...s} />
            <path d="M16 34 L50 60 L84 34" fill="none" {...s} />
            <circle cx="78" cy="24" r="13" fill="#fa5252" {...s} />
            <path d="M78 17 L78 27 M78 31 L78 32" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" />
          </>
        );
      case "rank":
        return (
          <>
            <path d="M32 16 L68 16 L66 44 Q64 60 50 62 Q36 60 34 44 Z" fill="#ffd23f" {...s} />
            <path d="M32 24 Q14 22 18 38 Q21 50 36 50 M68 24 Q86 22 82 38 Q79 50 64 50" fill="none" {...s} />
            <rect x="44" y="62" width="12" height="12" fill="#fab005" {...s} />
            <rect x="30" y="74" width="40" height="12" rx="5" fill="#8a5a2b" {...s} />
            <path d="M50 26 L54 36 L64 36 L56 42 L59 52 L50 46 L41 52 L44 42 L36 36 L46 36 Z" fill="#ff922b" {...s} />
          </>
        );
      case "profile":
        return (
          <>
            <circle cx="50" cy="50" r="40" fill="#a5d8ff" {...s} />
            <path d="M34 44 L20 34 L30 56 Z" fill="#ffd8a8" {...s} />
            <path d="M66 44 L80 34 L70 56 Z" fill="#ffd8a8" {...s} />
            <circle cx="50" cy="52" r="22" fill="#ffe3c2" {...s} />
            <path d="M28 50 Q26 24 50 22 Q74 24 72 50 Q62 34 50 35 Q38 34 28 50 Z" fill="#ffd23f" {...s} />
            <ellipse cx="42" cy="54" rx="3.4" ry="5" fill={INK} />
            <ellipse cx="58" cy="54" rx="3.4" ry="5" fill={INK} />
            <path d="M44 66 Q50 71 56 66" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
          </>
        );
      case "lottery":
        return (
          <>
            <rect x="18" y="22" width="56" height="66" rx="10" fill="#ff5d8f" {...s} />
            <rect x="26" y="32" width="40" height="26" rx="6" fill="#fff8e6" {...s} />
            <path d="M36 38 L38.5 44 L45 44.5 L40 48.5 L41.5 55 L36 51.5 L30.5 55 L32 48.5 L27 44.5 L33.5 44 Z" fill="#ffd23f" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
            <circle cx="56" cy="46" r="7" fill="#fa5252" {...s} />
            <rect x="30" y="66" width="32" height="12" rx="6" fill="#ffd23f" {...s} />
            <path d="M74 34 L86 20" fill="none" {...s} />
            <circle cx="88" cy="17" r="8" fill="#4dabf7" {...s} />
            <circle cx="38" cy="72" r="3" fill="#241133" />
            <circle cx="50" cy="72" r="3" fill="#241133" />
          </>
        );
      case "pet":
        return (
          <>
            <ellipse cx="50" cy="64" rx="21" ry="16" fill="#ff5d8f" {...s} />
            <ellipse cx="22" cy="44" rx="9" ry="12" fill="#ff5d8f" {...s} transform="rotate(-18 22 44)" />
            <ellipse cx="40" cy="30" rx="9.5" ry="13" fill="#ff5d8f" {...s} transform="rotate(-6 40 30)" />
            <ellipse cx="60" cy="30" rx="9.5" ry="13" fill="#ff5d8f" {...s} transform="rotate(6 60 30)" />
            <ellipse cx="78" cy="44" rx="9" ry="12" fill="#ff5d8f" {...s} transform="rotate(18 78 44)" />
            <ellipse cx="44" cy="58" rx="7" ry="4.6" fill="#ffc2d4" />
          </>
        );
      case "training":
        return (
          <>
            <path d="M50 18 L90 86 L10 86 Z" fill="#37b24d" {...s} />
            <path d="M50 18 L90 86 L62 86 L50 52 Z" fill="#2f9e44" />
            <path d="M50 50 L66 86 L34 86 Z" fill="#2c1a4d" {...s} />
            <path d="M50 18 L50 6" fill="none" {...s} />
            <path d="M50 6 L70 11 L50 17 Z" fill="#fa5252" {...s} />
          </>
        );
    }
  })();
  return (
    <svg viewBox="0 0 100 100" className={props.className} aria-hidden>
      {body}
    </svg>
  );
}

// ---------- 卡面主体（22 张） ----------

/** 每张卡的大色块主体 motif（viewBox 100），粗描边。 */
function CardMotifInner(props: { kind: "skill" | "normal"; id: number; className?: string }) {
  const s = { stroke: INK, strokeWidth: SW, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const key = `${props.kind}-${props.id}`;
  const body = (() => {
    switch (key) {
      case "skill-1": // 月光藤蔓：藤笼
        return (
          <>
            <ellipse cx="50" cy="86" rx="34" ry="9" fill="#2b8a3e" {...s} />
            {[28, 40, 52, 64, 74].map((x, i) => (
              <path key={x} d={`M${x} 86 Q${x + (i % 2 ? 7 : -7)} 52 ${x + (i - 2) * 3} 22`} fill="none" stroke={i % 2 ? "#37b24d" : "#2f9e44"} strokeWidth="9" strokeLinecap="round" />
            ))}
            <ellipse cx="30" cy="20" rx="11" ry="7" fill="#69db7c" {...s} transform="rotate(-24 30 20)" />
            <ellipse cx="70" cy="18" rx="11" ry="7" fill="#69db7c" {...s} transform="rotate(24 70 18)" />
            <circle cx="50" cy="12" r="9" fill="#ffe9a8" {...s} />
            <circle cx="54" cy="9" r="7.4" fill="#2b8a3e" opacity="0.35" />
          </>
        );
      case "skill-2": // 恶魔齿轮
        return (
          <>
            <path d="M30 30 L14 10 L38 18 Z" fill="#ffd23f" {...s} />
            <path d="M70 30 L86 10 L62 18 Z" fill="#ffd23f" {...s} />
            <circle cx="50" cy="42" r="27" fill="#5f3dc4" {...s} />
            <ellipse cx="40" cy="38" rx="6" ry="8" fill="#ffffff" {...s} />
            <ellipse cx="60" cy="38" rx="6" ry="8" fill="#ffffff" {...s} />
            <circle cx="40" cy="39" r="3.4" fill="#22b8cf" />
            <circle cx="60" cy="39" r="3.4" fill="#22b8cf" />
            <ellipse cx="50" cy="56" rx="13" ry="9" fill="#2c1a4d" {...s} />
            <path d="M40 50 L45 50 L42.5 59 Z M55 50 L60 50 L57.5 59 Z" fill="#ffffff" {...s} />
            <g transform="translate(50 82)">
              <path d="M-16 -6 L-10 -14 L-4 -8 L2 -16 L8 -8 L15 -13 L14 -4 L20 2 L12 6 L16 14 L7 13 L4 20 L-3 14 L-11 18 L-12 9 L-20 8 L-15 1 Z" fill="#74c0fc" {...s} />
              <circle r="7" fill="#e7f5ff" {...s} />
            </g>
          </>
        );
      case "skill-3": // 圣光锁链
        return (
          <>
            <ellipse cx="50" cy="86" rx="34" ry="9" fill="#ffd23f" {...s} />
            {[24, 38, 62, 76].map((x) => (
              <path key={x} d={`M${x} 84 Q${x + (50 - x) * 0.4} 58 50 44`} fill="none" stroke="#fab005" strokeWidth="8" strokeLinecap="round" strokeDasharray="1 13" />
            ))}
            <circle cx="50" cy="40" r="17" fill="#ffe066" {...s} />
            <path d="M50 28 L50 52 M40 36 L60 36" stroke={INK} strokeWidth="5" strokeLinecap="round" />
            <path d="M22 18 L26 28 L36 28 L28 34 L31 44 L22 38 L14 44 L17 34 L9 28 L19 28 Z" fill="#ffd23f" {...s} />
            <path d="M80 12 L83 20 L91 20 L85 25 L87 33 L80 28 L73 33 L75 25 L69 20 L77 20 Z" fill="#ffd23f" {...s} />
          </>
        );
      case "skill-4": // 迷雾领域
        return (
          <>
            <ellipse cx="36" cy="58" rx="28" ry="20" fill="#b197fc" {...s} />
            <ellipse cx="64" cy="50" rx="30" ry="22" fill="#9775fa" {...s} />
            <ellipse cx="50" cy="74" rx="36" ry="17" fill="#7048e8" {...s} />
            <ellipse cx="42" cy="52" rx="5" ry="7" fill="#ffe066" {...s} />
            <ellipse cx="60" cy="52" rx="5" ry="7" fill="#ffe066" {...s} />
            <ellipse cx="70" cy="70" rx="4" ry="5.6" fill="#ffe066" {...s} />
            <ellipse cx="84" cy="70" rx="4" ry="5.6" fill="#ffe066" {...s} />
          </>
        );
      case "skill-5": // 爆裂火球
        return (
          <>
            <path d="M50 6 L59 30 L84 22 L68 42 L90 52 L66 58 L76 82 L56 68 L50 92 L42 68 L22 82 L32 58 L9 52 L31 42 L15 22 L40 30 Z" fill="#e8590c" {...s} />
            <circle cx="50" cy="52" r="24" fill="#ff922b" {...s} />
            <circle cx="50" cy="52" r="14" fill="#ffd23f" {...s} />
            <circle cx="43" cy="45" r="5.4" fill="#fff3bf" />
          </>
        );
      case "skill-6": // 雷电连锁
        return (
          <>
            <path d="M56 6 L26 54 L44 54 L34 94 L74 40 L54 40 L68 6 Z" fill="#ffe066" {...s} />
            <path d="M20 30 L10 48 L18 48 L12 66 L30 44 L21 44 L28 30 Z" fill="#b197fc" {...s} />
            <path d="M82 52 L74 66 L81 66 L76 80 L90 62 L82 62 L88 52 Z" fill="#b197fc" {...s} />
          </>
        );
      case "skill-7": // 奥术箭雨
        return (
          <>
            <ellipse cx="52" cy="88" rx="34" ry="8" fill="#5f3dc4" {...s} />
            {[
              [22, 66],
              [40, 76],
              [58, 70],
              [74, 80],
              [48, 58],
            ].map(([x, y], i) => (
              <g key={i} transform={`translate(${x} ${y}) rotate(38)`}>
                <path d="M0 -34 L0 6" stroke="#9775fa" strokeWidth="7" strokeLinecap="round" />
                <path d="M0 16 L-9 2 L9 2 Z" fill="#e5dbff" {...s} />
                <path d="M0 -34 L-10 -46 L-2 -40 Z M0 -34 L10 -46 L2 -40 Z" fill="#b197fc" {...s} />
              </g>
            ))}
          </>
        );
      case "skill-8": // 精灵贯穿箭
        return (
          <>
            <circle cx="24" cy="50" r="17" fill="none" stroke="#4dabf7" strokeWidth="7" />
            <circle cx="24" cy="50" r="17" fill="none" stroke={INK} strokeWidth="10" opacity="0.18" />
            {[32, 50, 68].map((y) => (
              <g key={y}>
                <path d={`M18 ${y} L74 ${y}`} stroke="#4dabf7" strokeWidth="8" strokeLinecap="round" />
                <path d={`M92 ${y} L70 ${y - 10} L76 ${y} L70 ${y + 10} Z`} fill="#e7f5ff" {...s} />
                <path d={`M22 ${y - 3} L10 ${y - 13} L16 ${y - 2} Z M22 ${y + 3} L10 ${y + 13} L16 ${y + 2} Z`} fill="#74c0fc" {...s} />
              </g>
            ))}
          </>
        );
      case "skill-9": // 时间停滞
        return (
          <>
            <circle cx="50" cy="52" r="38" fill="#fff3bf" {...s} />
            <circle cx="50" cy="52" r="30" fill="#ffe8a3" {...s} />
            {[0, 90, 180, 270].map((deg) => (
              <rect key={deg} x="46" y="10" width="8" height="12" rx="3" fill="#fab005" {...s} transform={`rotate(${deg} 50 52)`} />
            ))}
            <path d="M50 52 L50 32 M50 52 L66 60" stroke={INK} strokeWidth="7" strokeLinecap="round" />
            <circle cx="50" cy="52" r="7" fill="#ffd23f" {...s} />
          </>
        );
      case "skill-10": // 世界树根须
        return (
          <>
            <path d="M50 88 L50 44" stroke="#8a5a2b" strokeWidth="15" strokeLinecap="round" />
            <path d="M50 88 Q30 74 20 88 M50 88 Q70 74 82 88 M50 84 Q38 66 28 62 M50 84 Q64 66 74 60" fill="none" stroke="#a98467" strokeWidth="10" strokeLinecap="round" />
            <ellipse cx="50" cy="30" rx="30" ry="22" fill="#37b24d" {...s} />
            <ellipse cx="32" cy="40" rx="18" ry="14" fill="#69db7c" {...s} />
            <ellipse cx="68" cy="40" rx="18" ry="14" fill="#2f9e44" {...s} />
            <circle cx="42" cy="28" r="5" fill="#ffd23f" {...s} />
            <circle cx="60" cy="36" r="5" fill="#ffd23f" {...s} />
          </>
        );
      case "skill-11": // 月蚀领域
        return (
          <>
            <path d="M50 8 L56 26 L74 18 L64 34 L82 40 L64 46 L74 62 L56 54 L50 72 L44 54 L26 62 L36 46 L18 40 L36 34 L26 18 L44 26 Z" fill="#9775fa" {...s} />
            <circle cx="50" cy="40" r="21" fill="#241133" {...s} />
            <circle cx="43" cy="33" r="5" fill="#3b2d8f" />
            <ellipse cx="50" cy="88" rx="34" ry="9" fill="#5f3dc4" {...s} />
            <ellipse cx="50" cy="86" rx="22" ry="6" fill="#9775fa" {...s} />
          </>
        );
      case "skill-12": // 放逐之门
        return (
          <>
            <rect x="18" y="30" width="15" height="60" rx="6" fill="#343a40" {...s} />
            <rect x="67" y="30" width="15" height="60" rx="6" fill="#343a40" {...s} />
            <path d="M14 34 Q50 2 86 34 L78 46 Q50 22 22 46 Z" fill="#343a40" {...s} />
            <path d="M28 20 L16 4 L36 12 Z M72 20 L84 4 L64 12 Z" fill="#ffd23f" {...s} />
            <path d="M33 90 L33 48 Q50 32 67 48 L67 90 Z" fill="#2c1a4d" {...s} />
            <path d="M50 78 Q34 66 44 54 Q54 44 62 56" fill="none" stroke="#9775fa" strokeWidth="8" strokeLinecap="round" />
            <ellipse cx="50" cy="86" rx="16" ry="7" fill="#e8590c" {...s} />
            <ellipse cx="42" cy="26" rx="4.6" ry="6" fill="#fa5252" {...s} />
            <ellipse cx="58" cy="26" rx="4.6" ry="6" fill="#fa5252" {...s} />
          </>
        );
      case "skill-13": // 陨星坠落
        return (
          <>
            <path d="M78 8 L40 52 L58 44 L34 74 L66 58 L52 84 L84 40 L64 46 L88 22 Z" fill="#ff922b" {...s} opacity="0.9" />
            <circle cx="38" cy="66" r="23" fill="#862e2e" {...s} />
            <circle cx="32" cy="60" r="13" fill="#c92a2a" {...s} />
            <circle cx="28" cy="55" r="5.4" fill="#ff922b" {...s} />
            <circle cx="46" cy="72" r="4.6" fill="#ffd23f" {...s} />
            <ellipse cx="44" cy="92" rx="32" ry="7" fill="#e8590c" {...s} />
          </>
        );
      case "skill-14": // 圣光审判
        return (
          <>
            <path d="M42 22 L58 22 L54 72 L50 88 L46 72 Z" fill="#e7f5ff" {...s} />
            <path d="M50 22 L58 22 L54 72 L50 88 Z" fill="#a5d8ff" />
            <rect x="28" y="14" width="44" height="11" rx="5" fill="#ffd23f" {...s} />
            <path d="M50 14 L50 4" stroke="#8a5a2b" strokeWidth="9" strokeLinecap="round" />
            <circle cx="50" cy="6" r="6" fill="#ffd23f" {...s} />
            <ellipse cx="50" cy="90" rx="36" ry="8" fill="#ffd23f" {...s} />
            <ellipse cx="24" cy="66" rx="11" ry="5.4" fill="#ffffff" {...s} transform="rotate(-28 24 66)" />
            <ellipse cx="78" cy="58" rx="11" ry="5.4" fill="#ffffff" {...s} transform="rotate(24 78 58)" />
          </>
        );
      case "skill-15": // 古龙吐息
        return (
          <>
            <path d="M52 44 L96 30 L88 52 L96 74 L52 62 Z" fill="#e8590c" {...s} />
            <path d="M54 48 L88 42 L82 54 L88 66 L54 58 Z" fill="#ffd23f" {...s} />
            <path d="M22 30 L6 8 L30 18 Z M38 26 L30 2 L48 18 Z" fill="#ffd23f" {...s} />
            <ellipse cx="36" cy="48" rx="27" ry="23" fill="#343a40" {...s} />
            <ellipse cx="56" cy="54" rx="16" ry="12" fill="#495057" {...s} />
            <ellipse cx="54" cy="66" rx="14" ry="7" fill="#343a40" {...s} />
            <path d="M46 60 L51 60 L48.5 69 Z M58 60 L63 60 L60.5 69 Z" fill="#ffffff" {...s} />
            <ellipse cx="36" cy="42" rx="6.4" ry="7.6" fill="#ffffff" {...s} />
            <circle cx="38.4" cy="42" r="3.6" fill="#e03131" />
            <path d="M26 30 L46 36" stroke={INK} strokeWidth="6" strokeLinecap="round" />
            <circle cx="66" cy="50" r="4.4" fill="#212529" {...s} />
          </>
        );
      case "skill-16": // 终焉之箭
        return (
          <>
            <circle cx="22" cy="50" r="18" fill="none" stroke="#845ef7" strokeWidth="8" />
            <path d="M14 50 L72 50" stroke="#5f3dc4" strokeWidth="11" strokeLinecap="round" />
            <path d="M96 50 L68 34 L76 50 L68 66 Z" fill="#f3f0ff" {...s} />
            <path d="M20 44 L4 28 L14 46 Z M20 56 L4 72 L14 54 Z" fill="#9775fa" {...s} />
            <circle cx="30" cy="50" r="9" fill="#9775fa" {...s} />
            <path d="M30 34 L34 44 L44 44 L36 50 L39 60 L30 54 L21 60 L24 50 L16 44 L26 44 Z" fill="#d0bfff" {...s} />
          </>
        );
      case "normal-1": // 小火球
        return (
          <>
            <circle cx="54" cy="54" r="27" fill="#ff922b" {...s} />
            <circle cx="54" cy="54" r="17" fill="#ffd23f" {...s} />
            <circle cx="46" cy="46" r="6.4" fill="#fff3bf" />
            <path d="M30 40 Q14 34 8 20 Q24 24 34 30 Z M28 62 Q12 64 6 76 Q22 76 32 70 Z" fill="#e8590c" {...s} />
          </>
        );
      case "normal-2": // 冰锥术
        return (
          <>
            <path d="M50 92 L32 30 L68 30 Z" fill="#a5d8ff" {...s} />
            <path d="M50 92 L50 30 L68 30 Z" fill="#74c0fc" />
            <path d="M24 78 L14 44 L36 44 Z" fill="#d0ebff" {...s} />
            <path d="M78 78 L66 44 L88 44 Z" fill="#d0ebff" {...s} />
            <path d="M50 8 L54 18 L64 18 L56 24 L59 34 L50 28 L41 34 L44 24 L36 18 L46 18 Z" fill="#e7f5ff" {...s} />
          </>
        );
      case "normal-3": // 藤蔓毒刺
        return (
          <>
            <ellipse cx="50" cy="88" rx="36" ry="9" fill="#5c7c4c" {...s} />
            {[26, 40, 52, 64, 76].map((x, i) => (
              <path key={x} d={`M${x - 8} 88 L${x} ${34 + (i % 2) * 14} L${x + 8} 88 Z`} fill={i % 2 ? "#69db7c" : "#37b24d"} {...s} />
            ))}
            <circle cx="40" cy="52" r="5" fill="#b197fc" {...s} />
            <circle cx="64" cy="60" r="5" fill="#b197fc" {...s} />
          </>
        );
      case "normal-4": // 闪电箭
        return (
          <>
            <path d="M14 74 L66 30" stroke="#9775fa" strokeWidth="9" strokeLinecap="round" />
            <path d="M86 16 L60 22 L72 34 Z" fill="#ffe066" {...s} />
            <path d="M18 70 L6 58 L20 60 Z M24 78 L12 84 L22 68 Z" fill="#b197fc" {...s} />
            <path d="M52 58 L38 80 L48 80 L42 94 L64 70 L53 70 L60 58 Z" fill="#ffe066" {...s} />
          </>
        );
      case "normal-5": // 毒雾
        return (
          <>
            <ellipse cx="36" cy="62" rx="27" ry="19" fill="#a9e34b" {...s} />
            <ellipse cx="64" cy="54" rx="29" ry="21" fill="#94d82d" {...s} />
            <ellipse cx="50" cy="78" rx="35" ry="15" fill="#74b816" {...s} />
            <circle cx="40" cy="58" r="6" fill="#e9fac8" {...s} />
            <circle cx="62" cy="48" r="7.4" fill="#e9fac8" {...s} />
            <circle cx="56" cy="72" r="5" fill="#d8f5a2" {...s} />
            <path d="M78 24 Q86 36 78 42 Q70 36 78 24 Z" fill="#a9e34b" {...s} />
          </>
        );
      case "normal-6": // 疾风波
        return (
          <>
            <path d="M14 34 Q52 18 84 34 Q58 44 30 40 Q52 50 86 46" fill="none" stroke="#3bc9db" strokeWidth="11" strokeLinecap="round" />
            <path d="M10 62 Q48 46 82 62 Q56 72 28 68" fill="none" stroke="#66d9e8" strokeWidth="11" strokeLinecap="round" />
            <path d="M26 86 Q56 74 84 84" fill="none" stroke="#99e9f2" strokeWidth="10" strokeLinecap="round" />
            <path d="M84 20 Q94 34 84 46 Q76 34 84 20 Z" fill="#e3fafc" {...s} />
          </>
        );
      default:
        return <circle cx="50" cy="50" r="30" fill="#9775fa" {...s} />;
    }
  })();
  return (
    <svg viewBox="0 0 100 100" className={props.className} aria-hidden>
      {body}
    </svg>
  );
}

// ---------- 怪物小图 / 卡通背景 ----------

/** 怪物小图：canvas 绘制同一套卡通怪物（下一波预告/图鉴用）。 */
function CartoonMonsterThumbInner(props: { type: string; className?: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const size = props.size ?? 72;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const g = canvas.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, size * 2, size * 2);
    g.save();
    g.scale(2, 2);
    drawCartoonMonsterPortrait(g, props.type, size, performance.now());
    g.restore();
  }, [props.type, size]);
  return (
    <canvas
      ref={ref}
      width={size * 2}
      height={size * 2}
      className={props.className}
      style={{ width: size, height: size }}
      aria-hidden
    />
  );
}

/** 页面卡通夜空背景：平涂色带 + 大月亮 + 星芒 + 云团 + 远山。 */
function CartoonSkyInner(props: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1200 675"
      preserveAspectRatio="xMidYMid slice"
      className={props.className}
      aria-hidden
    >
      <rect width="1200" height="290" fill="#2c2470" />
      <rect y="290" width="1200" height="200" fill="#3b2d8f" />
      <rect y="490" width="1200" height="185" fill="#4a3aa8" />
      {([
        [90, 70, 13], [240, 130, 10], [420, 60, 12], [610, 110, 9], [760, 56, 12],
        [150, 220, 9], [520, 200, 10], [690, 180, 8], [1080, 210, 10], [980, 80, 9],
        [330, 300, 8], [860, 290, 9],
      ] as Array<[number, number, number]>).map(([x, y, r], i) => (
        <path
          key={i}
          d={`M${x} ${y - r} L${x + r * 0.32} ${y - r * 0.32} L${x + r} ${y} L${x + r * 0.32} ${y + r * 0.32} L${x} ${y + r} L${x - r * 0.32} ${y + r * 0.32} L${x - r} ${y} L${x - r * 0.32} ${y - r * 0.32} Z`}
          fill={i % 4 === 0 ? "#ffd23f" : "#fff3c4"}
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="round"
        />
      ))}
      <circle cx="1010" cy="128" r="86" fill="#ffe9a8" opacity="0.28" />
      <circle cx="1010" cy="128" r="68" fill="#ffe9a8" stroke={INK} strokeWidth="6" />
      <circle cx="982" cy="150" r="13" fill="#f5cf7a" stroke={INK} strokeWidth="4" />
      <circle cx="1040" cy="100" r="10" fill="#f5cf7a" stroke={INK} strokeWidth="4" />
      <path d="M978 118 Q990 106 1002 118 M1022 118 Q1034 106 1046 118" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      <path d="M992 142 Q1010 158 1028 142" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      <g fill="#6a5acd" stroke={INK} strokeWidth="5">
        <ellipse cx="300" cy="150" rx="105" ry="34" />
        <ellipse cx="238" cy="162" rx="64" ry="26" />
        <ellipse cx="368" cy="160" rx="70" ry="28" />
        <ellipse cx="304" cy="126" rx="60" ry="28" />
      </g>
      <g fill="#5b4bb3" stroke={INK} strokeWidth="5">
        <ellipse cx="760" cy="250" rx="88" ry="28" />
        <ellipse cx="706" cy="260" rx="54" ry="22" />
        <ellipse cx="818" cy="258" rx="58" ry="23" />
      </g>
      <path
        d="M0 675 L0 520 Q160 430 320 505 Q480 420 640 500 Q820 425 980 505 Q1100 455 1200 500 L1200 675 Z"
        fill="#3f3690"
        stroke={INK}
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <path
        d="M0 675 L0 600 Q200 530 400 592 Q620 525 830 595 Q1030 535 1200 590 L1200 675 Z"
        fill="#2e7d6b"
        stroke={INK}
        strokeWidth="6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ---------- 宠物肖像（7 只，B 卡通夸张风） ----------
// viewBox 100，粗描边平涂，与战斗 canvas 的 drawCartoonPet 同一
// 造型语言：小蝙蝠 / 史莱姆 / 独角兽 / 精灵龙 / 古龙 / 凤凰 / 麒麟。
function PetPortraitInner(props: { speciesId: number; className?: string }) {
  const s = { stroke: INK, strokeWidth: SW, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const eyes = (x1: number, x2: number, y: number, r = 4.6) => (
    <>
      <ellipse cx={x1} cy={y} rx={r} ry={r * 1.35} fill={INK} />
      <ellipse cx={x2} cy={y} rx={r} ry={r * 1.35} fill={INK} />
      <circle cx={x1 + 1.6} cy={y - 2.4} r={1.7} fill="#ffffff" />
      <circle cx={x2 + 1.6} cy={y - 2.4} r={1.7} fill="#ffffff" />
    </>
  );
  const body = (() => {
    switch (props.speciesId) {
      case 1: // 小蝙蝠：紫团身 + 大耳 + 扇贝翅 + 小尖牙
        return (
          <>
            <path d="M34 44 L8 30 Q14 48 8 58 Q20 56 22 68 Q30 58 36 62 Z" fill="#7048e8" {...s} />
            <path d="M66 44 L92 30 Q86 48 92 58 Q80 56 78 68 Q70 58 64 62 Z" fill="#7048e8" {...s} />
            <path d="M36 30 L30 8 L48 22 Z" fill="#9775fa" {...s} />
            <path d="M64 30 L70 8 L52 22 Z" fill="#9775fa" {...s} />
            <path d="M37 26 L34 15 L44 22 Z" fill="#ffa8c5" />
            <path d="M63 26 L66 15 L56 22 Z" fill="#ffa8c5" />
            <ellipse cx="50" cy="56" rx="24" ry="27" fill="#9775fa" {...s} />
            <ellipse cx="50" cy="66" rx="13" ry="15" fill="#d0bfff" />
            {eyes(41, 59, 50)}
            <ellipse cx="34" cy="60" rx="5.4" ry="3.6" fill="#ffa8c5" />
            <ellipse cx="66" cy="60" rx="5.4" ry="3.6" fill="#ffa8c5" />
            <path d="M42 62 Q50 68 58 62 L55 62 L53.5 69 L50 63.5 L46.5 69 L45 62 Z" fill="#ffffff" {...s} strokeWidth="3.4" />
          </>
        );
      case 2: // 史莱姆：果冻穹顶 + 头顶泡泡
        return (
          <>
            <circle cx="50" cy="16" r="8" fill="#b2f2bb" {...s} />
            <circle cx="47" cy="13" r="2.6" fill="#ffffff" />
            <path d="M14 84 Q10 40 50 30 Q90 40 86 84 Q68 76 50 84 Q32 76 14 84 Z" fill="#51cf66" {...s} />
            <path d="M50 30 Q90 40 86 84 Q68 76 50 84 Z" fill="#40c057" opacity="0.75" />
            <ellipse cx="34" cy="48" rx="10" ry="15" fill="#b2f2bb" opacity="0.85" transform="rotate(-18 34 48)" />
            {eyes(39, 61, 60, 5)}
            <ellipse cx="28" cy="70" rx="6" ry="4" fill="#ffa8a8" />
            <ellipse cx="72" cy="70" rx="6" ry="4" fill="#ffa8a8" />
            <path d="M43 70 Q50 76 57 70" fill="none" {...s} strokeWidth="4" />
          </>
        );
      case 3: // 独角兽：白头 + 粉鬃 + 金角
        return (
          <>
            <path d="M28 34 Q12 52 20 88 Q30 74 34 88 Q38 60 34 40 Z" fill="#f783ac" {...s} />
            <path d="M72 34 Q88 52 80 88 Q70 74 66 88 Q62 60 66 40 Z" fill="#f783ac" {...s} />
            <path d="M50 4 L58 34 L42 34 Z" fill="#ffd23f" {...s} />
            <path d="M45 18 L55 15 M44 26 L56 23" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
            <ellipse cx="50" cy="58" rx="26" ry="30" fill="#fff5f7" {...s} />
            <path d="M28 44 Q34 24 50 26 Q66 24 72 44 Q60 34 50 40 Q40 34 28 44 Z" fill="#ffa8c5" {...s} />
            {eyes(40, 60, 56)}
            <ellipse cx="50" cy="76" rx="13" ry="9" fill="#ffd6e0" {...s} strokeWidth="4" />
            <circle cx="45" cy="76" r="2.2" fill={INK} />
            <circle cx="55" cy="76" r="2.2" fill={INK} />
            <ellipse cx="31" cy="68" rx="5.4" ry="3.6" fill="#ffa8c5" />
            <ellipse cx="69" cy="68" rx="5.4" ry="3.6" fill="#ffa8c5" />
          </>
        );
      case 4: // 精灵龙：薄荷小龙 + 翅膀 + 肚皮
        return (
          <>
            <path d="M30 48 L8 34 Q16 52 10 62 Q24 60 30 66 Z" fill="#99f6e4" {...s} />
            <path d="M70 48 L92 34 Q84 52 90 62 Q76 60 70 66 Z" fill="#99f6e4" {...s} />
            <path d="M36 28 L30 10 L46 20 Z" fill="#ffd23f" {...s} />
            <path d="M64 28 L70 10 L54 20 Z" fill="#ffd23f" {...s} />
            <ellipse cx="50" cy="58" rx="25" ry="28" fill="#63e6be" {...s} />
            <ellipse cx="50" cy="70" rx="13" ry="15" fill="#e6fcf5" {...s} strokeWidth="4" />
            <path d="M40 64 L60 64 M41 72 L59 72 M43 80 L57 80" stroke="#96f2d7" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M38 34 Q50 24 62 34 Q56 30 50 36 Q44 30 38 34 Z" fill="#12b886" {...s} strokeWidth="4" />
            {eyes(41, 59, 52)}
            <ellipse cx="50" cy="62" rx="7" ry="4.6" fill="#e6fcf5" />
            <circle cx="47" cy="62" r="1.8" fill={INK} />
            <circle cx="53" cy="62" r="1.8" fill={INK} />
            <ellipse cx="33" cy="62" rx="5" ry="3.4" fill="#ffa8a8" />
            <ellipse cx="67" cy="62" rx="5" ry="3.4" fill="#ffa8a8" />
          </>
        );
      case 5: // 古龙：黑曜石龙头 + 熔岩裂纹 + 红眼
        return (
          <>
            <path d="M34 30 L14 8 L42 18 Z" fill="#e9ecef" {...s} />
            <path d="M66 30 L86 8 L58 18 Z" fill="#e9ecef" {...s} />
            <path d="M26 44 Q26 20 50 18 Q74 20 74 44 L78 72 Q64 88 50 88 Q36 88 22 72 Z" fill="#343a40" {...s} />
            <path d="M50 18 Q74 20 74 44 L78 72 Q64 88 50 88 Z" fill="#212529" opacity="0.8" />
            <path d="M34 34 L42 46 L36 56 M64 32 L58 44 L66 54 M50 66 L46 76 L54 82" fill="none" stroke="#ff922b" strokeWidth="4" strokeLinecap="round" />
            <path d="M30 48 L46 44 M70 48 L54 44" stroke={INK} strokeWidth="6" strokeLinecap="round" />
            <ellipse cx="39" cy="54" rx="5" ry="6.4" fill="#fa5252" {...s} strokeWidth="3.4" />
            <ellipse cx="61" cy="54" rx="5" ry="6.4" fill="#fa5252" {...s} strokeWidth="3.4" />
            <circle cx="39" cy="54" r="2" fill="#ffe066" />
            <circle cx="61" cy="54" r="2" fill="#ffe066" />
            <path d="M34 74 Q50 82 66 74 L62 74 L60 82 L55 76 L50 83 L45 76 L40 82 L38 74 Z" fill="#f1f3f5" {...s} strokeWidth="3.4" />
            <circle cx="43" cy="68" r="2.4" fill="#ff922b" />
            <circle cx="57" cy="68" r="2.4" fill="#ff922b" />
          </>
        );
      case 6: // 凤凰：火焰冠 + 红金羽翼尾
        return (
          <>
            <path d="M30 62 Q8 70 12 92 Q24 80 30 90 Q30 74 36 68 Z" fill="#e8590c" {...s} />
            <path d="M70 62 Q92 70 88 92 Q76 80 70 90 Q70 74 64 68 Z" fill="#e8590c" {...s} />
            <path d="M50 6 Q58 20 52 30 Q66 18 64 34 Q76 28 70 44 L30 44 Q24 28 36 34 Q34 18 48 30 Q42 20 50 6 Z" fill="#ff922b" {...s} />
            <ellipse cx="50" cy="62" rx="24" ry="26" fill="#fa5252" {...s} />
            <ellipse cx="50" cy="72" rx="12" ry="14" fill="#ffd43b" />
            <path d="M28 56 Q14 62 20 78 Q30 72 34 66 Z" fill="#e03131" {...s} />
            <path d="M72 56 Q86 62 80 78 Q70 72 66 66 Z" fill="#e03131" {...s} />
            {eyes(41, 59, 56)}
            <path d="M43 64 L57 64 L50 74 Z" fill="#ffd23f" {...s} strokeWidth="4" />
            <ellipse cx="33" cy="66" rx="5" ry="3.4" fill="#ffa94d" />
            <ellipse cx="67" cy="66" rx="5" ry="3.4" fill="#ffa94d" />
          </>
        );
      case 7: // 麒麟：金角 + 青绿鬃 + 胡须
        return (
          <>
            <path d="M34 30 Q22 16 12 20 Q22 24 20 34 Q28 30 30 40 Z" fill="#ffd43b" {...s} />
            <path d="M66 30 Q78 16 88 20 Q78 24 80 34 Q72 30 70 40 Z" fill="#ffd43b" {...s} />
            <path d="M24 52 Q12 66 22 88 Q28 74 32 86 Q30 64 34 52 Z" fill="#2f9e44" {...s} />
            <path d="M76 52 Q88 66 78 88 Q72 74 68 86 Q70 64 66 52 Z" fill="#2f9e44" {...s} />
            <ellipse cx="50" cy="58" rx="26" ry="29" fill="#ffe066" {...s} />
            <path d="M30 42 Q38 24 50 30 Q62 24 70 42 Q60 34 50 40 Q40 34 30 42 Z" fill="#40c057" {...s} />
            <circle cx="50" cy="30" r="6" fill="#fa5252" {...s} strokeWidth="4" />
            {eyes(40, 60, 56)}
            <ellipse cx="50" cy="74" rx="13" ry="10" fill="#fff3bf" {...s} strokeWidth="4" />
            <circle cx="45" cy="72" r="2.2" fill={INK} />
            <circle cx="55" cy="72" r="2.2" fill={INK} />
            <path d="M38 82 Q36 92 42 94 M50 84 Q50 94 56 94 M62 82 Q64 92 58 94" fill="none" stroke="#f1f3f5" strokeWidth="4.4" strokeLinecap="round" />
            <ellipse cx="31" cy="68" rx="5" ry="3.4" fill="#ffa94d" />
            <ellipse cx="69" cy="68" rx="5" ry="3.4" fill="#ffa94d" />
          </>
        );
      default:
        return <circle cx="50" cy="50" r="30" fill="#9775fa" {...s} />;
    }
  })();
  return (
    <svg viewBox="0 0 100 100" className={props.className} aria-hidden>
      {body}
    </svg>
  );
}

export const CartoonElfSvg = memo(CartoonElfSvgInner);

export const CartoonIcon = memo(CartoonIconInner);

export const CardMotif = memo(CardMotifInner);

export const CartoonSky = memo(CartoonSkyInner);

export const PetPortrait = memo(PetPortraitInner);

export const CartoonMonsterThumb = memo(CartoonMonsterThumbInner);
