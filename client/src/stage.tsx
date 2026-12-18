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
// portrait phone width even while the stage is rotated wide. Its
// container-type is size (not just inline-size) so cqh units measure
// the stage height too — vh would see the portrait viewport height
// and oversize anything height-capped inside the rotated stage.
//
// Keyboard (user report 2026-12-18): the system keyboard always
// opens upright in portrait and can never line up with this rotated
// landscape stage, so text entry uses the in-game landscape keyboard
// (gameKeyboard.tsx, mounted inside the stage below) and no native
// input ever opens the system keyboard. The size freeze in
// nextStageSize is kept only as a guard: if a native field ever
// appears again, its same-width height shrink must not flip the
// stage unrotated portrait.

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { GameKeyboardProvider } from "./gameKeyboard";

export interface StageSize {
  w: number;
  h: number;
}

// Decides the stage size after a measured resize. `editing` = a text
// field currently has focus. Exported for offline tests.
export function nextStageSize(
  prev: StageSize,
  next: StageSize,
  editing: boolean,
): StageSize {
  if (next.w <= 0 || next.h <= 0) return prev;
  const keyboardShrink =
    editing &&
    prev.h > prev.w &&
    Math.abs(next.w - prev.w) <= 2 &&
    next.h < prev.h * 0.85;
  return keyboardShrink ? prev : next;
}

export interface StageInfo {
  rotated: boolean;
  stageW: number;
  stageH: number;
}

const StageContext = createContext<StageInfo>({
  rotated: false,
  stageW: 0,
  stageH: 0,
});

export function useStage(): StageInfo {
  return useContext(StageContext);
}

function isEditingText(): boolean {
  const el = document.activeElement;
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLElement && el.isContentEditable)
  );
}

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
        setSize((prev) => nextStageSize(prev, { w, h }, isEditingText()));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    window.visualViewport?.addEventListener("resize", update);
    // After the field blurs and the keyboard closes, re-measure even
    // if no resize event fires; the delay lets the keyboard finish
    // closing so the stage does not flicker portrait mid-animation.
    let blurTimer = 0;
    const onFocusOut = () => {
      window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(update, 350);
    };
    document.addEventListener("focusout", onFocusOut);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      window.visualViewport?.removeEventListener("resize", update);
      document.removeEventListener("focusout", onFocusOut);
      window.clearTimeout(blurTimer);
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
          containerType: "size",
          left: "50%",
          // Anchored to the (possibly frozen) full height, not 50%
          // of the box: when the keyboard shrinks the box, the
          // stage stays put instead of re-centering and clipping
          // its top edge. Equal to 50% whenever not frozen.
          top: size.h / 2,
          transform: rotated
            ? "translate(-50%, -50%) rotate(90deg)"
            : "translate(-50%, -50%)",
        }}
      >
        <StageContext.Provider value={{ rotated, stageW, stageH }}>
          <GameKeyboardProvider>{children}</GameKeyboardProvider>
        </StageContext.Provider>
      </div>
    </div>
  );
}
