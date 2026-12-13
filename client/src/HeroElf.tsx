// 首页主角待机动画: the selected A 月光精灵法师 portrait stays a single
// untouched image (no layered duplicates, so no ghosting); life comes
// from smooth transform/opacity motion only — a slow breathing rise of
// the whole figure, a barely-there sway that reads as hair / cloak
// drift, a moonlight glow breathing over the staff orb (which sits at
// ~20.5% x, ~10.5% y of the 614x944 portrait), twinkling star motes by
// the orb, and light-dust particles floating up around her. The stage
// keeps the portrait's own aspect ratio, so percentage positions map
// exactly onto the artwork at any size. All motion is disabled under
// prefers-reduced-motion (see theme.css).
//
// NOTE: the portrait was re-cut from the original model sheet — the
// earlier 359x559 cutout had the crown of her hair sliced flat (its
// alpha topped out in a straight line at y=24 across the head), which
// read on the home screen as "头顶缺了一块". The 614x944 cutout keeps
// the full rounded hair dome, the whole staff and both feet.

import { useEffect, useRef, useState } from "react";
import { ELF_URL } from "./sprites";

const MOTES: { left: string; top: string; size: number; duration: number; delay: number }[] = [
  { left: "7%", top: "42%", size: 6, duration: 8.5, delay: -1.2 },
  { left: "88%", top: "34%", size: 5, duration: 7.2, delay: -3.4 },
  { left: "80%", top: "62%", size: 7, duration: 9.6, delay: -5.1 },
  { left: "13%", top: "70%", size: 5, duration: 7.8, delay: -2.6 },
  { left: "68%", top: "20%", size: 4, duration: 6.4, delay: -0.8 },
  { left: "28%", top: "86%", size: 6, duration: 10.4, delay: -6.3 },
  { left: "93%", top: "80%", size: 5, duration: 8.9, delay: -4.2 },
  { left: "46%", top: "12%", size: 4, duration: 6.9, delay: -2.1 },
];

const TWINKLES: { left: string; top: string; size: number; duration: number; delay: number }[] = [
  { left: "5%", top: "4%", size: 13, duration: 3.1, delay: -0.6 },
  { left: "31%", top: "17%", size: 9, duration: 2.6, delay: -1.7 },
  { left: "12%", top: "24%", size: 8, duration: 3.6, delay: -2.3 },
];

// Module-level, so the summon plays once per login even though the
// home screen unmounts / remounts when the player dips into a battle
// and comes back.
let lastSummonNonce = 0;

const SUMMON_SPARKS: { left: string; bottom: string; size: number; delay: number }[] = [
  { left: "16%", bottom: "4%", size: 5, delay: 0.25 },
  { left: "30%", bottom: "2%", size: 4, delay: 0.55 },
  { left: "47%", bottom: "5%", size: 6, delay: 0.4 },
  { left: "63%", bottom: "3%", size: 4, delay: 0.7 },
  { left: "78%", bottom: "5%", size: 5, delay: 0.5 },
  { left: "88%", bottom: "2%", size: 4, delay: 0.85 },
];

// Summon entrance (login only): a moonlight magic circle unfolds and
// slowly turns at her feet, a soft light pillar rises, sparks drift
// up, and she fades in while rising out of the circle — then the
// circle dissolves and the normal idle layers (breath / sway / orb)
// carry on, so the handoff never pops. Driven by `summonNonce`:
// App bumps it on every successful login / registration.
export function HeroElf(props: { className?: string; summonNonce?: number }) {
  const nonce = props.summonNonce ?? 0;
  const [summoning, setSummoning] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (nonce > 0 && nonce !== lastSummonNonce) {
      lastSummonNonce = nonce;
      setSummoning(true);
      timer.current = setTimeout(() => setSummoning(false), 2700);
    }
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [nonce]);

  return (
    // p-[6%] insets the absolutely positioned figure layers (their
    // containing block is this padding box), so the breathing scale /
    // sway can never push the head, staff tip or feet past the stage
    // edge and get clipped by an overflow-hidden ancestor.
    <div className={`relative aspect-[614/944] overflow-visible p-[6%] ${props.className ?? ""}`}>
      {summoning && (
        <>
          {/* Light pillar rising out of the circle. */}
          <div aria-hidden className="hero-summon-beam" />
          {/* The magic circle itself: two rune rings and a star,
              drawn as one SVG so it scales cleanly with the stage. */}
          <svg aria-hidden viewBox="0 0 200 200" className="hero-summon-circle">
            <circle cx="100" cy="100" r="96" fill="none" stroke="#bae6fd" strokeWidth="1.6" opacity="0.9" />
            <circle cx="100" cy="100" r="86" fill="none" stroke="#7dd3fc" strokeWidth="5" strokeDasharray="10 7" opacity="0.75" />
            <circle cx="100" cy="100" r="66" fill="none" stroke="#e0f2fe" strokeWidth="1.2" opacity="0.9" />
            <polygon
              points="100,38 114,86 164,86 124,116 138,164 100,134 62,164 76,116 36,86 86,86"
              fill="none"
              stroke="#93c5fd"
              strokeWidth="1.4"
              opacity="0.85"
            />
            <circle cx="100" cy="100" r="10" fill="rgba(186,230,253,0.5)" stroke="#e0f2fe" strokeWidth="1" />
          </svg>
          {SUMMON_SPARKS.map((s, i) => (
            <span
              key={`summon-spark-${i}`}
              aria-hidden
              className="hero-summon-spark"
              style={{
                left: s.left,
                bottom: s.bottom,
                width: s.size,
                height: s.size,
                animationDelay: `${s.delay}s`,
              }}
            />
          ))}
        </>
      )}
      {/* Summon rise layer: she fades in while lifting out of the
          circle; the idle sway/breath layers nest inside, so when
          this one-shot ends the idle motion is already running. */}
      <div className={`absolute inset-0 ${summoning ? "hero-summon-rise" : ""}`}>
      {/* Sway layer: a slow ±0.5° rock around the feet, so the long
          hair and cloak hems drift side to side. */}
      <div className="hero-sway absolute inset-0">
        {/* Breath layer: the figure swells a touch and lifts as she
            breathes in, settles back as she breathes out. */}
        <div className="hero-breathe absolute inset-0">
          <img
            src={ELF_URL}
            alt="主角：月光精灵法师（选定的 A 建模原图）"
            className="h-full w-full object-contain"
            draggable={false}
          />
          {/* Staff-orb moonlight: a soft halo plus a bright core,
              pulsing on the same slow rhythm as the breath. */}
          <div aria-hidden className="hero-orb-halo" />
          <div aria-hidden className="hero-orb-core" />
        </div>
      </div>
      {TWINKLES.map((t, i) => (
        <span
          key={`twinkle-${i}`}
          aria-hidden
          className="hero-twinkle"
          style={{
            left: t.left,
            top: t.top,
            width: t.size,
            height: t.size,
            animationDuration: `${t.duration}s`,
            animationDelay: `${t.delay}s`,
          }}
        />
      ))}
      {MOTES.map((m, i) => (
        <span
          key={`mote-${i}`}
          aria-hidden
          className="hero-mote"
          style={{
            left: m.left,
            top: m.top,
            width: m.size,
            height: m.size,
            animationDuration: `${m.duration}s`,
            animationDelay: `${m.delay}s`,
          }}
        />
      ))}
      </div>
    </div>
  );
}
