// Forced-landscape stage: the whole game (login, home, levels, deck,
// shop, codex, activities, leaderboard, battle, results) is designed for
// landscape. Some phones / WebViews never rotate — orientation lock, or
// the Muse client keeping the page portrait — so instead of asking the
// player to rotate, the stage measures the visible area and, when that
// area is portrait, swaps its width/height and rotates itself 90° so
// every screen still renders as landscape inside the upright phone.
// When the area is already landscape the stage renders unrotated at
// full size. Pointer events, scrolling and layout all live inside the
// stage, so they follow the rotation natively; the battle canvas maps
// taps back through the rotation (see Battle.tsx onCanvasTap).
//
// The stage is also a CSS container (@container): responsive variants in
// the screens are container queries against the stage width
// (@min-[640px]: etc.), because viewport media queries keep seeing the
// portrait phone width even while the stage is rotated wide.

import { useEffect, useRef, useState, type ReactNode } from "react";

export function LandscapeStage({ children }: { children: ReactNode }) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>(() =>
    typeof window !== "undefined"
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 0, h: 0 },
  );

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      if (w > 0 && h > 0) {
        setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  const rotated = size.h > size.w;
  const stageW = rotated ? size.h : size.w;
  const stageH = rotated ? size.w : size.h;

  return (
    <div
      ref={boxRef}
      className="fixed left-0 right-0 overflow-hidden bg-[#05060f]"
      style={{
        // The visible content area: below the host header / top inset and
        // above the host bottom bar — the same offsets OneScreen applies.
        top: "calc(var(--header-height, 0px) + var(--twsa-safe-area-inset-top, 0px))",
        bottom:
          "max(var(--bottom-padding, 0px), var(--twsa-safe-area-inset-bottom, 0px))",
      }}
    >
      <div
        data-landscape-stage
        className="@container absolute overflow-hidden"
        style={{
          width: stageW,
          height: stageH,
          left: "50%",
          top: "50%",
          transform: rotated
            ? "translate(-50%, -50%) rotate(90deg)"
            : "translate(-50%, -50%)",
        }}
      >
        {children}
      </div>
    </div>
  );
}
