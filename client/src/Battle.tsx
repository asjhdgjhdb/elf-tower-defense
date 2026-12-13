// Battle screen: landscape canvas battlefield with the card bar inside the
// game screen — bottom-left toggle between normal and skill cards, normal
// card countdown at the bottom-right, pause / speed / fullscreen controls.

import { useEffect, useRef, useState } from "react";
import {
ELEMENT_META,
ELEMENT_ORDER,
MONSTER_TYPES,
NORMAL_CARD_INTERVAL,
NORMAL_HAND_LIMIT,
PARTICLES_PER_ELEMENT,
normalById,
skillById,
skillRankMults,
type ElementKey,
type LevelDef,
} from "./gameData";
import {
GROUND_BOTTOM,
GROUND_TOP,
H,
ROAD_Y,
W,
clearTrainingEffects,
isAreaCardTarget,
createBattle,
createTraining,
resetTrainingCooldowns,
resetTrainingDummies,
selectNormal,
selectSkill,
stepBattle,
tapBattle,
type BattlePhase,
type BattleState,
type HandCard,
} from "./engine";
import { drawScene } from "./draw";
import { SPRITE_URLS } from "./sprites";
import { NormalCardFace, SkillOrb } from "./cards";
import { SKILL_ART, NORMAL_ART } from "./cardArt";
import { audio } from "./audio";
import battleBg from "./assets/battle-bg-v4.webp";

export interface BattleResult {
  won: boolean;
  wavesCleared: number;
  totalWaves: number;
  coinsEarned: number;
  seenTypes: string[];
}

interface Hud {
  towerHp: number;
  towerMax: number;
  remaining: number;
  total: number;
  wave: number;
  totalWaves: number;
  nextWaveIn: number | null;
  controlledCount: number;
  coins: number;
  normalTimer: number;
  nextNormalId: number;
  hand: HandCard[];
  cooldowns: Record<number, number>;
  loops: { uid: number; id: number; t: number }[];
  elements: Record<ElementKey, number>;
  particles: Record<ElementKey, number>;
  castingSkill: number | null;
  castingNormalUid: number | null;
  paused: boolean;
  speed: number;
  message: string;
  phase: BattlePhase;
}

function snapshot(s: BattleState): Hud {
  return {
    towerHp: Math.ceil(s.towerHp),
    towerMax: s.towerMax,
    remaining: s.queue.length + s.monsters.length,
    total: s.queue.length + s.monsters.length,
    wave: s.wave,
    totalWaves: s.totalWaves,
    nextWaveIn: s.waveResting ? Math.max(0, Math.ceil(s.waveTimer)) : null,
    controlledCount: s.monsters.filter((m) => !m.dead && (m.freeze > 0 || m.root > 0 || m.stun > 0)).length,
    coins: s.coinsEarned,
    // Raw seconds remaining until the next normal card is dealt; the
    // bottom-right gauge turns this into a bottom-up fill fraction.
    normalTimer: Math.max(0, s.normalTimer),
    nextNormalId: s.nextNormalId,
    hand: [...s.hand],
    cooldowns: { ...s.cooldowns },
    loops: s.loops.map((l) => ({ uid: l.uid, id: l.id, t: l.t })),
    elements: { ...s.elements },
    particles: { ...s.particles },
    castingSkill: s.castingSkill,
    castingNormalUid: s.castingNormalUid,
    paused: s.paused,
    speed: s.speed,
    message: s.messageT > 0 ? s.message : "",
    phase: s.phase,
  };
}

// ---------- drag-to-cast ----------

interface DragInfo {
  kind: "skill" | "normal";
  id: number;
  uid: number | null;
  star: number;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
  worldX: number;
  worldY: number;
  valid: boolean;
  scale: number;
  ox: number;
  oy: number;
}

// Ground-target radius a card will actually use, for the drag preview
// ring (mirrors the engine's base values, rank/star scaling included).
function previewRadius(kind: "skill" | "normal", id: number, star: number, rank: number): number {
  if (kind === "skill") {
    const base: Record<number, number> = { 1: 95, 2: 80, 4: 105, 5: 95, 7: 100, 11: 140, 12: 120, 13: 120 };
    const r = base[id];
    return r ? r * skillRankMults(rank).range : 0;
  }
  switch (id) {
    case 1:
      return 60 + star * 12;
    case 2: {
      // 冰锥术： each cone freezes within coneR of its landing point;
      // the ring covers the whole cone spread (mirrors engine case 2).
      const coneR = 78 * (1 + 0.05 * (rank - 1));
      return coneR * (star === 1 ? 1 : star === 2 ? 1.85 : 2.5);
    }
    case 3:
      return (70 + star * 12) * (1 + 0.05 * (rank - 1));
    case 5:
      return 80 * (1 + 0.05 * (rank - 1));
    case 6:
      // 疾风波： 1★/2★ areas from the engine; 3★ is a full-screen
      // gale, so the preview ring spans the battlefield.
      return star >= 3 ? 600 : star === 2 ? 145 : 90;
    default:
      return 0;
  }
}

function playFx(name: string) {
  switch (name) {
    case "shoot": audio.shoot(); break;
    case "hit": audio.hit(); break;
    case "explosion": audio.explosion(); break;
    case "freeze": audio.freeze(); break;
    case "thunder": audio.thunder(); break;
    case "heal": audio.heal(); break;
    case "towerHit": audio.towerHit(); break;
    case "cardDraw": audio.cardDraw(); break;
    case "merge": audio.merge(); break;
    case "victory": audio.victory(); break;
    case "defeat": audio.defeat(); break;
  }
}

export function BattleScreen(props: {
  level: LevelDef;
  difficultyLabel: string;
  waves: string[][];
  mods: { hpMul: number; dmgMul: number; coinMul: number; spawnInterval: number };
  deck: number[];
  weaponId: number;
  towerMax: number;
  skillRanks: number[];
  normalRanks: number[];
  // Training camp mode: practice field with dummies, all cards free,
  // no finish callback ever fires and nothing is saved.
  training?: boolean;
  onFinish: (r: BattleResult) => void;
  onExit: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<BattleState | null>(null);
  const finishRef = useRef(props.onFinish);
  finishRef.current = props.onFinish;
  const [hud, setHud] = useState<Hud | null>(null);
  // Training camp: the left zone's skill row switches between 高级 and
  // 传说 with two small tabs. Real battles have no toggle at all —
  // the bottom bar always shows both zones side by side (skill
  // medallions left, normal hand right), as in the reference image.
  const [trainTab, setTrainTab] = useState<"advanced" | "legendary">("advanced");
  // Tap feedback: the tapped card (and only it) lifts a little and stays
  // highlighted so the player can see which card they touched. Purely
  // visual — a tap never casts, consumes or starts a cooldown; casting
  // is drag-only. Key: "s<skillId>" or "n<handUid>".
  const [raised, setRaised] = useState<string | null>(null);

  useEffect(() => {
    const s = props.training
      ? createTraining(props.deck, props.weaponId, { skill: props.skillRanks, normal: props.normalRanks })
      : createBattle(props.level.id, props.waves, props.deck, props.weaponId, props.towerMax, props.mods, {
          skill: props.skillRanks,
          normal: props.normalRanks,
        });
    stateRef.current = s;
    setHud(snapshot(s));
    audio.startMusic("battle");
    const img = new Image();
    img.src = battleBg;
    const assets = { bg: img };
    // Render scale for the canvas bitmap: the element is CSS-scaled
    // (object-contain), so size the bitmap to the displayed size times
    // the device pixel ratio (capped for frame budget) and draw the
    // world through a matching transform — sprites stay sharp on dense
    // phone screens instead of being upscaled from a small bitmap.
    let renderScale = 1;
    const fitCanvas = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const cw = canvas.offsetWidth;
      const ch = canvas.offsetHeight;
      if (cw <= 0 || ch <= 0) return;
      const contain = Math.min(cw / W, ch / H);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      renderScale = Math.max(1, Math.min(1.75, contain * dpr));
      const bw = Math.round(W * renderScale);
      const bh = Math.round(H * renderScale);
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
    };
    fitCanvas();
    const ro = new ResizeObserver(fitCanvas);
    if (canvasRef.current) ro.observe(canvasRef.current);
    let raf = 0;
    let last = performance.now();
    let hudAcc = 1;
    let finished = false;
    let alive = true;
    const loop = (now: number) => {
      if (!alive) return;
      // Clamp at 0 as well as at 0.1: a frame timestamp that ever
      // lands behind the previous one (clock restore, throttled tab)
      // must idle the frame, never run the simulation backwards.
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      // Substep the simulation at a fixed 120 Hz so movement, strides
      // and attack poses advance in small even increments whatever the
      // display's refresh rate or frame-time jitter — motion never
      // lurches when a frame arrives late.
      const steps = Math.max(1, Math.min(8, Math.ceil(dt / (1 / 120))));
      const sub = dt / steps;
      for (let i = 0; i < steps; i++) stepBattle(s, sub);
      for (const f of s.fx) playFx(f);
      s.fx.length = 0;
      const canvas = canvasRef.current;
      const g = canvas?.getContext("2d");
      if (g) {
        g.setTransform(renderScale, 0, 0, renderScale, 0, 0);
        drawScene(g, s, assets, now);
      }
      hudAcc += dt;
      if (hudAcc > 0.12) {
        hudAcc = 0;
        setHud(snapshot(s));
      }
      if (s.phase !== "fighting" && !finished) {
        finished = true;
        setHud(snapshot(s));
        const result: BattleResult = {
          won: s.phase === "won",
          wavesCleared: s.wavesCleared,
          totalWaves: s.totalWaves,
          coinsEarned: s.coinsEarned,
          seenTypes: Array.from(s.seenTypes),
        };
        window.setTimeout(() => {
          if (alive) finishRef.current(result);
        }, 1400);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sync = () => {
    const s = stateRef.current;
    if (s) setHud(snapshot(s));
  };

  // Map a client (screen) point into stage-local CSS pixels plus world
  // coordinates. The canvas is a landscape box; when the stage has
  // rotated the game 90° (portrait phone), getBoundingClientRect
  // returns the rotated bounding box with the axes swapped, so map the
  // point back through the rotation (stage uses rotate(90deg), so local
  // (x, y) lands at screen offset (dispH - y, x) inside the box).
  // Without the stage rotation the rect is the box itself. The canvas
  // uses object-fit: contain, so map through the letterboxed area.
  const clientToLocal = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    let px: number;
    let py: number;
    let dispW: number;
    let dispH: number;
    if (rect.height > rect.width) {
      dispW = rect.height;
      dispH = rect.width;
      px = clientY - rect.top;
      py = dispH - (clientX - rect.left);
    } else {
      dispW = rect.width;
      dispH = rect.height;
      px = clientX - rect.left;
      py = clientY - rect.top;
    }
    const scale = Math.min(dispW / W, dispH / H);
    if (!(scale > 0) || !Number.isFinite(scale)) return null;
    const ox = (dispW - W * scale) / 2;
    const oy = (dispH - H * scale) / 2;
    return { px, py, scale, ox, oy, worldX: (px - ox) / scale, worldY: (py - oy) / scale };
  };

  const onCanvasTap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s) return;
    audio.unlock();
    // Tapping open ground just lowers any raised card.
    setRaised(null);
    const loc = clientToLocal(e.clientX, e.clientY);
    if (!loc) return;
    if (loc.worldX < 0 || loc.worldX > W || loc.worldY < 0 || loc.worldY > H) return;
    tapBattle(s, loc.worldX, loc.worldY);
    sync();
  };

  const cardBarRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<(DragInfo & { move: (e: PointerEvent) => void; end: (e: PointerEvent) => void }) | null>(null);
  const suppressClickRef = useRef(false);
  const [dragUi, setDragUi] = useState<DragInfo | null>(null);

  useEffect(() => {
    return () => {
      const d = dragRef.current;
      if (d) {
        window.removeEventListener("pointermove", d.move);
        window.removeEventListener("pointerup", d.end);
        window.removeEventListener("pointercancel", d.end);
        dragRef.current = null;
      }
    };
  }, []);

  const castDragged = (d: DragInfo, x: number, y: number) => {
    const s = stateRef.current;
    if (!s) return;
    audio.unlock();
    if (d.kind === "skill") {
      const card = skillById(d.id);
      if (card.target === "full") {
        selectSkill(s, d.id); // full-screen cards cast on select
      } else {
        // Area cards can only land on the ground road: snap the drop
        // Y to the road surface here too (the engine snaps again).
        const castY = isAreaCardTarget(card.target) ? ROAD_Y : y;
        // Arm exactly this card (never toggle it off), then release at
        // the drop point through the normal tap path.
        if (s.castingSkill !== d.id) selectSkill(s, d.id);
        if (s.castingSkill === d.id) tapBattle(s, x, castY);
        // If the cast failed (no valid target at the drop point), the
        // engine leaves the card armed — disarm it, so a failed drag
        // changes nothing and a later tap can never release it.
        if (s.castingSkill === d.id) selectSkill(s, d.id);
      }
    } else if (d.uid !== null) {
      const card = normalById(d.id);
      if (card.target === "instant") {
        selectNormal(s, d.uid); // instant cards cast on select
      } else {
        const castY = isAreaCardTarget(card.target) ? ROAD_Y : y;
        if (s.castingNormalUid !== d.uid) selectNormal(s, d.uid);
        if (s.castingNormalUid === d.uid) tapBattle(s, x, castY);
      }
    }
    // The arming helpers post a "selected" hint; in the drag flow that
    // hint is stale the moment it appears — drop it.
    if (s.message.includes("松手释放")) s.messageT = 0;
    sync();
  };

  // Press-and-drag a hand card onto the battlefield to cast it there:
  // the card ghost follows the finger with a landing/range preview,
  // releasing over the battlefield casts, and releasing back over the
  // card bar (or outside the world) cancels with no cost, no cooldown.
  // Works for touch and mouse. A plain tap keeps the old behaviour
  // (arm the card, then tap the battlefield).
  const beginDrag = (
    e: React.PointerEvent,
    info: { kind: "skill" | "normal"; id: number; uid: number | null; star: number },
  ) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const s = stateRef.current;
    if (!s || s.paused || s.phase !== "fighting") return;
    // Skill cards are never drag-blocked by their looping CD
    // instances — only the element cost gates a fresh cast (the
    // engine checks that at cast time).
    const loc = clientToLocal(e.clientX, e.clientY);
    if (!loc) return;
    const d: DragInfo = {
      ...info,
      pointerId: e.pointerId,
      startX: loc.px,
      startY: loc.py,
      x: loc.px,
      y: loc.py,
      active: false,
      worldX: loc.worldX,
      worldY: loc.worldY,
      valid: false,
      scale: loc.scale,
      ox: loc.ox,
      oy: loc.oy,
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== d.pointerId) return;
      const l = clientToLocal(ev.clientX, ev.clientY);
      if (!l) return;
      d.x = l.px;
      d.y = l.py;
      d.worldX = l.worldX;
      d.worldY = l.worldY;
      d.scale = l.scale;
      d.ox = l.ox;
      d.oy = l.oy;
      if (!d.active && Math.hypot(l.px - d.startX, l.py - d.startY) > 12) d.active = true;
      if (d.active) {
        const barTop = cardBarRef.current?.offsetTop ?? Number.POSITIVE_INFINITY;
        d.valid = l.worldX >= 0 && l.worldX <= W && l.worldY >= 0 && l.worldY <= H && l.py < barTop - 2;
        setDragUi({ ...d });
      }
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== d.pointerId) return;
      // Decide cast-vs-cancel from the RELEASE point itself, mapped
      // through the same equal-ratio conversion: the last move event
      // can lag where the finger actually left the screen, and a
      // release over the card bar or outside the world must cancel
      // even if the final move still looked valid.
      const l = clientToLocal(ev.clientX, ev.clientY);
      if (l) {
        d.x = l.px;
        d.y = l.py;
        d.worldX = l.worldX;
        d.worldY = l.worldY;
        d.scale = l.scale;
        d.ox = l.ox;
        d.oy = l.oy;
        if (d.active) {
          const barTop = cardBarRef.current?.offsetTop ?? Number.POSITIVE_INFINITY;
          d.valid = l.worldX >= 0 && l.worldX <= W && l.worldY >= 0 && l.worldY <= H && l.py < barTop - 2;
        }
      }
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      dragRef.current = null;
      setDragUi(null);
      if (d.active) {
        // The dragged card settles back into the hand row either way.
        setRaised(null);
        // The browser still fires the card's click after pointerup;
        // swallow exactly that one so a drag never also arms the card.
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
        if (d.valid) castDragged(d, d.worldX, d.worldY);
      }
    };
    dragRef.current = { ...d, move, end };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
      return;
    }
    // Fullscreen the whole stage (not just the battle wrap) so the forced
    // landscape rotation stays applied in fullscreen too.
    const el =
      document.querySelector<HTMLElement>("[data-landscape-stage]") ?? wrapRef.current;
    if (el) void el.requestFullscreen().catch(() => {});
  };

  const s = stateRef.current;
  // Bottom bar zones (reference layout): the left zone always shows
  // the skill deck as round medallions, the right zone always shows
  // the normal-card hand — both on screen at once, no toggle. In the
  // training camp the left zone's deck is filtered to 高级 or 传说
  // by the tab; the normal hand (all six cards, auto-refilled) stays
  // in the right zone either way.
  const skillList = props.training
    ? props.deck.filter((id) => (skillById(id).tier === "传说") === (trainTab === "legendary"))
    : props.deck;
  // Shield-plaque HP fill (top-left HUD): eased nowhere — it mirrors
  // the raw HUD snapshot; the canvas crystal cluster does the easing.
  const hpFrac = Math.max(
    0,
    Math.min(1, (hud?.towerHp ?? props.towerMax) / Math.max(1, hud?.towerMax ?? props.towerMax)),
  );
  const hpLow = hpFrac <= 0.3;

  // Next-wave preview (P0): while the battle rests between waves,
  // summarise the incoming wave from the level's own wave table —
  // monster types with counts, plus elite / Boss flags — so the
  // player can decide which control card and elements to hold.
  // hud.wave is the 1-based wave just cleared, so the next wave's
  // composition sits at that same 0-based index in props.waves.
  const nextWaveComp = (() => {
    if (!hud || props.training || hud.nextWaveIn === null) return null;
    const list = props.waves[hud.wave];
    if (!list || list.length === 0) return null;
    const counts = new Map<string, number>();
    for (const k of list) counts.set(k, (counts.get(k) ?? 0) + 1);
    const entries = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const elites = list.filter((k) => MONSTER_TYPES[k]?.tier === "精英").length;
    const boss = list.some((k) => MONSTER_TYPES[k]?.tier === "Boss");
    return { entries, total: list.length, elites, boss };
  })();

  return (
    <div ref={wrapRef} className="relative h-full w-full select-none overflow-hidden bg-[#050a18]">
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        role="button"
        className="block h-full w-full touch-none object-contain"
        onPointerDown={onCanvasTap}
        aria-label="战场：把手牌拖到战场上松手释放，范围卡只能落在地面道路上"
      />

      {/* Top HUD — reference-image layout, flush to the edges: shield
          HP plaque + WAVE plaque alone at the top-left, the round CD
          slot row always present at the top centre, and exactly three
          round buttons (pause / speed / fullscreen) at the top-right.
          No caption line, no coin text row, no exit pill (exiting
          lives in the pause panel). The bar itself lets canvas taps
          pass through; only the buttons take pointer events. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 px-1.5 pb-4 pt-1.5">
        {/* Looping CD instances, centered at the top of the screen:
            one small circle per manual skill cast — the card's
            artwork cropped round plus its countdown seconds, nothing
            else. When a circle's seconds run out the card re-casts
            itself at its original spot and the countdown restarts.
            The row is ALWAYS on screen: when fewer than five loops
            are running, empty dim medallion slots fill it out to
            five, exactly as the reference shows. Kept tiny and
            tightly packed so a long late-game battle can hold many
            of them. */}
        <div
          className="absolute left-1/2 top-1.5 flex max-w-[430px] -translate-x-1/2 flex-wrap justify-center gap-1"
          aria-label="循环释放中的技能卡冷却"
        >
          {(hud?.loops ?? []).map((l) => {
              const art = SKILL_ART[l.id];
              const legendary = skillById(l.id).tier === "传说";
              return (
                <span
                  key={l.uid}
                  className={`relative block h-[26px] w-[26px] shrink-0 overflow-hidden rounded-full border ${
                    legendary
                      ? "border-amber-300/40 shadow-[0_0_7px_rgba(251,191,36,0.45)]"
                      : "border-sky-200/25 shadow-[0_0_7px_rgba(125,211,252,0.35)]"
                  }`}
                >
                  {art && <img src={art} alt="" draggable={false} className="block h-full w-full object-cover" />}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-[11px] font-bold leading-none text-white">
                    {Math.max(1, Math.ceil(l.t))}
                  </span>
                </span>
              );
            })}
          {Array.from({ length: Math.max(0, 5 - (hud?.loops.length ?? 0)) }, (_, i) => (
            <span
              key={`cdslot-${i}`}
              aria-hidden
              className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full border border-sky-200/15 bg-[#0a1830]/35 text-[10px] leading-none text-sky-100/30 shadow-[inset_0_1px_0_rgba(219,234,254,0.10)]"
            >
              ☾
            </span>
          ))}
        </div>
        {hud?.message && (
          <div className="absolute left-1/2 top-[38px] max-w-[72%] -translate-x-1/2 truncate rounded-md border border-white/10 bg-[#0b1e3d]/55 px-2 py-0.5 text-center text-xs text-sky-100/90">
            {hud.message}
          </div>
        )}
        {/* Shield HP plaque + WAVE plaque, flush at the top-left —
            the only HP readout on the whole page (the duplicate
            crystal cluster at the tower base is gone) and no
            caption line under them, exactly as in the reference. */}
        <div className="flex items-stretch gap-1.5">
            {/* Shield plaque: silver-blue metal frame (double ring +
                end rivets), a gradient shield with a crescent facet,
                tabular numbers with thousand separators, and a
                taller glossed fill bar with a pale damage-ghost that
                drains behind the real fill. Under 30% the whole
                plaque shifts to a pulsing red warning. */}
            <div
              className={`relative flex items-center gap-[7px] rounded-[7px] border py-[5px] pl-[5px] pr-[9px] ${
                hpLow
                  ? "hp-low-pulse border-rose-300/60 bg-[#2a0d18]/70"
                  : "border-sky-100/45 bg-[#0a1830]/70"
              } shadow-[inset_0_1px_0_rgba(219,234,254,0.28),inset_0_0_0_1px_rgba(10,24,48,0.55),0_2px_8px_rgba(0,0,0,0.45)] backdrop-blur-[2px]`}
              aria-label={`高塔生命 ${hud?.towerHp ?? props.towerMax} / ${hud?.towerMax ?? props.towerMax}`}
            >
              <span aria-hidden className="absolute -left-[3px] top-1/2 h-[5px] w-[5px] -translate-y-1/2 rotate-45 border border-sky-100/50 bg-[#7ea6d8] shadow-[0_0_4px_rgba(125,211,252,0.6)]" />
              <span aria-hidden className="absolute -right-[3px] top-1/2 h-[5px] w-[5px] -translate-y-1/2 rotate-45 border border-sky-100/50 bg-[#7ea6d8] shadow-[0_0_4px_rgba(125,211,252,0.6)]" />
              <svg
                aria-hidden
                viewBox="0 0 24 28"
                className="h-[27px] w-[23px] shrink-0 drop-shadow-[0_0_6px_rgba(125,211,252,0.65)]"
              >
                <defs>
                  <linearGradient id="hpShieldMetal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#dbeafe" />
                    <stop offset="45%" stopColor="#8fb4e2" />
                    <stop offset="100%" stopColor="#4a6fa0" />
                  </linearGradient>
                  <linearGradient id="hpShieldFace" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={hpLow ? "#fb7185" : "#60a5fa"} />
                    <stop offset="55%" stopColor={hpLow ? "#be123c" : "#2563eb"} />
                    <stop offset="100%" stopColor={hpLow ? "#881337" : "#172f66"} />
                  </linearGradient>
                </defs>
                <path d="M12 1.2 21.2 4.4v8.3c0 6.6-3.5 11-9.2 13.7C6.3 23.7 2.8 19.3 2.8 12.7V4.4Z" fill="url(#hpShieldMetal)" />
                <path d="M12 3.6 18.9 6v6.7c0 5.2-2.8 8.9-6.9 11.2-4.1-2.3-6.9-6-6.9-11.2V6Z" fill="url(#hpShieldFace)" />
                <path d="M14.9 7.2a5.4 5.4 0 1 0 2.1 8.1 6.4 6.4 0 1 1-2.1-8.1Z" fill="#e0f2fe" opacity="0.9" />
                <path d="M12 3.6 18.9 6v6.7c0 .5 0 1-.1 1.5C15.9 11 13.6 7.4 12 3.6Z" fill="#ffffff" opacity="0.14" />
              </svg>
              <span className="flex flex-col gap-[4px]">
                <span
                  className="whitespace-nowrap text-[10px] font-bold leading-none tracking-[0.14em] text-sky-100/85"
                  style={{ textShadow: "0 1px 3px rgba(0,0,0,0.85)" }}
                >
                  HP{" "}
                  <span className={`text-[13px] tracking-normal ${hpLow ? "text-rose-100" : "text-white"}`}>
                    {(hud?.towerHp ?? props.towerMax).toLocaleString("en-US")}
                  </span>
                  <span className="tracking-normal text-sky-200/75">
                    {" "}/ {(hud?.towerMax ?? props.towerMax).toLocaleString("en-US")}
                  </span>
                </span>
                <span className="relative h-[7px] w-[118px] overflow-hidden rounded-full border border-sky-100/25 bg-[#04101f]/90 shadow-[inset_0_2px_3px_rgba(0,0,0,0.75)]">
                  <span
                    aria-hidden
                    className="absolute inset-y-0 left-0 rounded-full bg-rose-100/45 transition-[width] duration-700 ease-out"
                    style={{ width: `${hpFrac * 100}%` }}
                  />
                  <span
                    className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-200 ease-out"
                    style={{
                      width: `${hpFrac * 100}%`,
                      background: hpLow
                        ? "linear-gradient(180deg,#fda4af 0%,#f43f5e 45%,#be123c 100%)"
                        : "linear-gradient(180deg,#e0f2fe 0%,#7dd3fc 38%,#0284c7 100%)",
                      boxShadow: hpLow
                        ? "0 0 7px rgba(244,63,94,0.75), inset 0 1px 0 rgba(255,255,255,0.5)"
                        : "0 0 7px rgba(56,189,248,0.65), inset 0 1px 0 rgba(255,255,255,0.55)",
                    }}
                  />
                  <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-b from-white/35 to-transparent" />
                </span>
              </span>
            </div>
            {/* WAVE banner: same metal frame language as the HP
                plaque, cut into a hanging banner with a pointed
                bottom tip and a crescent under the count. */}
            <div
              className="p-[1.5px] shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
              style={{
                clipPath: "polygon(0 0, 100% 0, 100% 76%, 50% 100%, 0 76%)",
                background: "linear-gradient(180deg, rgba(219,234,254,0.55), rgba(96,125,180,0.35))",
              }}
            >
              <div
                className="flex h-full flex-col items-center justify-start gap-[3px] bg-[#0a1830]/85 px-[9px] pb-[9px] pt-[5px]"
                style={{ clipPath: "polygon(0 0, 100% 0, 100% 76%, 50% 100%, 0 76%)" }}
                aria-label={`第 ${hud?.wave ?? 1} 波，共 ${hud?.totalWaves ?? props.waves.length} 波`}
              >
                <span className="text-[8px] font-bold leading-none tracking-[0.24em] text-sky-200/85">WAVE</span>
                <span
                  className="whitespace-nowrap text-[12px] font-bold leading-none text-white"
                  style={{ textShadow: "0 1px 3px rgba(0,0,0,0.85)" }}
                >
                  {hud?.wave ?? 1}
                  <span className="text-sky-200/75"> / {hud?.totalWaves ?? props.waves.length}</span>
                </span>
                <span aria-hidden className="-mt-[1px] text-[8px] leading-none text-sky-200/80">☾</span>
              </div>
            </div>
        </div>
        {/* Exactly three round medallion buttons at the top-right
            (pause / speed / fullscreen) — no text row above them and
            no exit pill; exiting lives in the pause panel. */}
        <div className="pointer-events-auto ml-auto flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              aria-label={hud?.paused ? "继续战斗" : "暂停战斗"}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-sky-200/25 bg-[#0d2142]/55 text-[13px] text-sky-50 shadow-[inset_0_1px_0_rgba(219,234,254,0.18),0_0_7px_rgba(125,211,252,0.18)] backdrop-blur transition hover:bg-[#16305c]/80"
              onClick={() => {
                if (s) {
                  s.paused = !s.paused;
                  sync();
                }
              }}
            >
              {hud?.paused ? "▶" : "⏸"}
            </button>
            <button
              type="button"
              aria-label="切换战斗速度"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-sky-200/25 bg-[#0d2142]/55 text-[11px] font-bold text-sky-50 shadow-[inset_0_1px_0_rgba(219,234,254,0.18),0_0_7px_rgba(125,211,252,0.18)] backdrop-blur transition hover:bg-[#16305c]/80"
              onClick={() => {
                if (s) {
                  s.speed = s.speed === 1 ? 2 : 1;
                  sync();
                }
              }}
            >
              {hud?.speed === 2 ? "2x" : "1x"}
            </button>
            <button
              type="button"
              aria-label="全屏"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-sky-200/25 bg-[#0d2142]/55 text-[13px] text-sky-50 shadow-[inset_0_1px_0_rgba(219,234,254,0.18),0_0_7px_rgba(125,211,252,0.18)] backdrop-blur transition hover:bg-[#16305c]/80"
              onClick={toggleFullscreen}
            >
              ⛶
            </button>
        </div>
      </div>

      {/* Training toolbar: reset the dummies, reset every cooldown,
          or clear all lingering effects/zones so the next card's
          effect can be watched on a clean field. */}
      {props.training && (
        <div className="absolute left-2 top-[64px] flex gap-1.5">
          <button
            type="button"
            aria-label="重置木桩"
            className="rounded-md border border-sky-200/35 bg-sky-400/75 px-2.5 py-1 text-xs font-bold text-white backdrop-blur transition hover:bg-sky-400/95"
            onClick={() => {
              if (s) {
                resetTrainingDummies(s);
                sync();
              }
            }}
          >
            🪵 重置木桩
          </button>
          <button
            type="button"
            aria-label="重置全部卡牌冷却"
            className="rounded-md border border-white/10 bg-[#0d2142]/40 px-2.5 py-1 text-xs font-bold text-sky-50 backdrop-blur transition hover:bg-[#16305c]/75"
            onClick={() => {
              if (s) {
                resetTrainingCooldowns(s);
                sync();
              }
            }}
          >
            ⏱ 重置 CD
          </button>
          <button
            type="button"
            aria-label="清空场上特效"
            className="rounded-md border border-white/10 bg-[#0d2142]/40 px-2.5 py-1 text-xs font-bold text-sky-50 backdrop-blur transition hover:bg-[#16305c]/75"
            onClick={() => {
              if (s) {
                clearTrainingEffects(s);
                sync();
              }
            }}
          >
            🧹 清空特效
          </button>
        </div>
      )}

      {/* Paused / ended overlay. The pause panel is also where the
          exit lives now — the top bar carries no exit control. */}
      {hud?.paused && hud.phase === "fighting" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/35">
          <div className="flex flex-col items-center gap-3 rounded-xl border border-sky-200/20 bg-[#081630]/85 px-6 py-4 shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
            <span className="font-display text-2xl font-bold tracking-widest text-white">已暂停</span>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="继续战斗"
                className="rounded-lg border border-sky-200/35 bg-[#16305c]/80 px-4 py-1.5 text-sm font-bold text-sky-50 transition hover:bg-[#1d4076]"
                onClick={() => {
                  if (s) {
                    s.paused = false;
                    sync();
                  }
                }}
              >
                ▶ 继续战斗
              </button>
              <button
                type="button"
                aria-label="退出战斗"
                className="rounded-lg border border-rose-300/25 bg-[#3d1220]/60 px-4 py-1.5 text-sm font-bold text-rose-100 transition hover:bg-[#571a2c]/80"
                onClick={props.onExit}
              >
                退出战斗
              </button>
            </div>
          </div>
        </div>
      )}
      {hud && hud.phase !== "fighting" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span
            className={`font-display rounded-lg px-6 py-3 text-3xl font-bold tracking-widest ${
              hud.phase === "won" ? "bg-amber-400/85 text-amber-950" : "bg-red-900/85 text-red-100"
            }`}
          >
            {hud.phase === "won" ? "守塔成功" : "高塔陷落"}
          </span>
        </div>
      )}

      {/* Next-wave preview chip: only during the between-wave rest,
          tucked under the top-left plaques — no existing element
          moves. Icons are the monsters' own model artwork. */}
      {nextWaveComp && (
        <div
          className="pointer-events-none absolute left-1.5 top-[52px] z-10 flex max-w-[52%] items-center gap-1.5 rounded-md border border-sky-100/20 bg-[#0a1830]/70 px-1.5 py-1 shadow-[0_2px_8px_rgba(0,0,0,0.45)] backdrop-blur-[2px]"
          aria-label={`下一波预告：共 ${nextWaveComp.total} 只怪物${nextWaveComp.entries
            .map(([k, n]) => `${MONSTER_TYPES[k]?.name ?? k} ${n} 只`)
            .join("、")}${nextWaveComp.elites > 0 ? `，含精英 ${nextWaveComp.elites} 只` : ""}${nextWaveComp.boss ? "，含 Boss" : ""}`}
        >
          <span className="shrink-0 whitespace-nowrap text-[10px] font-bold leading-none text-sky-100/90">
            下一波 {hud?.nextWaveIn ?? ""}s
          </span>
          <span className="flex items-center gap-1">
            {nextWaveComp.entries.slice(0, 4).map(([k, n]) => (
              <span key={k} className="flex items-center gap-0.5" title={MONSTER_TYPES[k]?.name ?? k}>
                {SPRITE_URLS[k] && (
                  <img src={SPRITE_URLS[k]} alt="" draggable={false} className="h-[18px] w-[18px] object-contain" />
                )}
                <span className="text-[10px] font-bold leading-none text-white">×{n}</span>
              </span>
            ))}
            {nextWaveComp.entries.length > 4 && <span className="text-[10px] leading-none text-sky-200/80">…</span>}
          </span>
          {nextWaveComp.elites > 0 && (
            <span className="shrink-0 whitespace-nowrap rounded-sm bg-amber-400/20 px-1 py-px text-[9px] font-bold leading-none text-amber-200">
              精英×{nextWaveComp.elites}
            </span>
          )}
          {nextWaveComp.boss && (
            <span className="shrink-0 whitespace-nowrap rounded-sm bg-rose-500/25 px-1 py-px text-[9px] font-bold leading-none text-rose-200">
              Boss
            </span>
          )}
        </div>
      )}

      {/* Drag-to-cast preview: landing/range indicator on the battlefield
          plus a card ghost following the finger. */}
      {dragUi?.active &&
        (() => {
          const isSkill = dragUi.kind === "skill";
          const card = isSkill ? skillById(dragUi.id) : normalById(dragUi.id);
          const rank = isSkill ? props.skillRanks[dragUi.id - 1] ?? 1 : props.normalRanks[dragUi.id - 1] ?? 1;
          const color = dragUi.valid ? (isSkill ? "#bfdbfe" : "#7dd3fc") : "#f87171";
          const cx = dragUi.ox + dragUi.worldX * dragUi.scale;
          // Area cards can only land on the ground road: their preview
          // ring is pinned to the road surface, and when the finger is
          // up in the air a guide line shows the point snapping down
          // to the ground (releasing there still casts — on the ground).
          const groundCard = isAreaCardTarget(card.target);
          const groundY = groundCard ? ROAD_Y : Math.max(240, Math.min(ROAD_Y, dragUi.worldY));
          const cyGround = dragUi.oy + groundY * dragUi.scale;
          const cyFree = dragUi.oy + dragUi.worldY * dragUi.scale;
          const snapped = groundCard && dragUi.worldY < GROUND_TOP;
          const r = previewRadius(dragUi.kind, dragUi.id, dragUi.star, rank);
          return (
            <>
              {groundCard && (
                <div
                  className="pointer-events-none absolute z-10"
                  style={{
                    left: dragUi.ox,
                    top: dragUi.oy + GROUND_TOP * dragUi.scale,
                    width: W * dragUi.scale,
                    height: (GROUND_BOTTOM - GROUND_TOP) * dragUi.scale,
                    background: `${color}10`,
                    borderTop: `1px dashed ${color}88`,
                    borderBottom: `1px dashed ${color}88`,
                  }}
                />
              )}
              {snapped && dragUi.valid && (
                <div
                  className="pointer-events-none absolute z-10"
                  style={{
                    left: cx - 1,
                    top: cyFree,
                    width: 0,
                    height: Math.max(0, cyGround - cyFree),
                    borderLeft: `2px dashed ${color}`,
                  }}
                />
              )}
              {card.target === "full" || card.target === "instant" ? (
                <div
                  className="pointer-events-none absolute z-10 rounded-md border-2 border-dashed"
                  style={{
                    left: dragUi.ox,
                    top: dragUi.oy,
                    width: W * dragUi.scale,
                    height: H * dragUi.scale,
                    borderColor: color,
                    background: `${color}14`,
                  }}
                />
              ) : card.target === "line" ? (
                <div
                  className="pointer-events-none absolute z-10"
                  style={{
                    left: dragUi.ox,
                    top: cyGround - 15 * dragUi.scale,
                    width: W * dragUi.scale,
                    height: 30 * dragUi.scale,
                    background: `linear-gradient(to bottom, transparent, ${color}55, transparent)`,
                    borderTop: `1px solid ${color}`,
                    borderBottom: `1px solid ${color}`,
                  }}
                />
              ) : card.target === "target" ? (
                <div
                  className="pointer-events-none absolute z-10 rounded-full border-2"
                  style={{
                    left: cx - 17 * dragUi.scale,
                    top: cyFree - 17 * dragUi.scale,
                    width: 34 * dragUi.scale,
                    height: 34 * dragUi.scale,
                    borderColor: color,
                    background: `${color}18`,
                  }}
                />
              ) : (
                <div
                  className="pointer-events-none absolute z-10 rounded-full border-2"
                  style={{
                    left: cx - r * dragUi.scale,
                    top: cyGround - r * dragUi.scale,
                    width: r * 2 * dragUi.scale,
                    height: r * 2 * dragUi.scale,
                    borderColor: color,
                    background: `${color}18`,
                  }}
                />
              )}
              <div className="pointer-events-none absolute z-30 w-[54px]" style={{ left: dragUi.x - 27, top: dragUi.y - 106 }}>
                <div
                  className={dragUi.valid ? "" : "opacity-80"}
                  style={dragUi.valid ? undefined : { filter: "drop-shadow(0 0 7px rgba(248,113,113,0.95))" }}
                >
                  {isSkill ? (
                    <div className="h-[54px] w-[54px]">
                      <SkillOrb card={skillById(dragUi.id)} />
                    </div>
                  ) : (
                    <NormalCardFace card={normalById(dragUi.id)} star={dragUi.star} rank={rank} variant="mini" />
                  )}
                </div>
                <div className="mt-1 rounded px-1 text-center text-[10px] font-bold" style={{ color, background: "rgba(0,0,0,0.55)" }}>
                  {dragUi.valid ? (snapped ? "范围卡只能在地面 · 已吸附到地面，松手释放" : groundCard ? "地面释放 · 松手释放" : "松手释放") : "松手取消"}
                </div>
              </div>
            </>
          );
        })()}

      {/* Card bar inside the game screen — reference layout: two
          zones side by side, always both on screen, no toggle.
          Left zone: the six-element counter strip over the skill
          deck's round medallions. Right zone: the normal-card hand
          (rectangular faces, same-name cards adjacent — the engine
          keeps the hand sorted — up to ten). Far right: the draw
          pile, as tall as the zones, the next card generating from
          the bottom up inside it, no seconds anywhere. */}
      <div
        ref={cardBarRef}
        className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#050f22]/60 via-[#081a36]/35 to-transparent px-2 pb-2 pt-1.5"
      >
        <div className="flex items-stretch gap-2">
          {props.training && (
            <div className="flex shrink-0 flex-col justify-center gap-1" role="tablist" aria-label="训练营技能卡切换">
              {(
                [
                  ["advanced", "高级卡"],
                  ["legendary", "传说卡"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={trainTab === key}
                  aria-label={`训练营查看${label}`}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                    trainTab === key
                      ? "border-sky-200/45 bg-[#12294d]/60 text-sky-100 shadow-[inset_0_1px_0_rgba(219,234,254,0.18)]"
                      : "border-white/10 bg-[#0d2142]/40 text-sky-100/70 hover:text-white"
                  }`}
                  onClick={() => {
                    setRaised(null);
                    setTrainTab(key);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {/* Left zone: six-element stockpile strip on top (whole
              elements + particle progress toward the next one, 10
              particles = 1 element), the skill deck's round
              medallions below. Training casts are free, so the
              strip only shows in real battles. */}
          <div className="flex shrink-0 flex-col justify-end gap-1 rounded-xl border border-sky-200/15 bg-[#060f22]/55 px-1.5 pb-1 pt-1 shadow-[inset_0_1px_0_rgba(186,230,253,0.10),0_0_14px_rgba(2,8,23,0.25)]">
            {!props.training && (
              <div className="flex items-center gap-x-2.5 px-0.5" aria-label="元素存量">
                {ELEMENT_ORDER.map((key) => {
                  const meta = ELEMENT_META[key];
                  const count = hud?.elements[key] ?? 0;
                  const pts = hud?.particles[key] ?? 0;
                  return (
                    <span
                      key={key}
                      className="flex items-center gap-1 text-[10px] text-sky-50"
                      title={`${meta.label}元素 ${count} 个，颗粒 ${pts}/${PARTICLES_PER_ELEMENT}`}
                    >
                      <span
                        className="h-2.5 w-2.5 rotate-45 rounded-[3px] border border-white/30"
                        style={{ background: meta.color, boxShadow: `0 0 5px ${meta.color}` }}
                      />
                      <b className="text-[11px] leading-none">{count}</b>
                      <span className="relative h-1 w-5 overflow-hidden rounded-full bg-sky-100/15">
                        <span
                          className="absolute inset-y-0 left-0 rounded-full"
                          style={{ width: `${(pts / PARTICLES_PER_ELEMENT) * 100}%`, background: meta.color }}
                        />
                      </span>
                    </span>
                  );
                })}
              </div>
            )}
            {/* pt-3 leaves headroom so a tap-raised medallion is
                never clipped by the row's overflow box. */}
            <div className="flex gap-1.5 pb-0.5 pt-3">
              {skillList.map((id) => {
                const card = skillById(id);
                const isRaised = raised === `s${id}`;
                return (
                  <div
                    key={id}
                    className={`h-[52px] w-[52px] shrink-0 touch-none transition-transform duration-150 ${
                      isRaised ? "-translate-y-2" : ""
                    } ${dragUi?.active && dragUi.kind === "skill" && dragUi.id === id ? "opacity-40" : ""}`}
                    onPointerDown={(e) => beginDrag(e, { kind: "skill", id, uid: null, star: 0 })}
                  >
                    <SkillOrb
                      card={card}
                      armed={isRaised}
                      ariaLabel={`技能卡 ${card.name}，拖到战场释放`}
                      onClick={() => {
                        if (suppressClickRef.current) return;
                        // A tap only raises/lowers the card — casting
                        // is drag-only.
                        setRaised((prev) => (prev === `s${id}` ? null : `s${id}`));
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right zone: the normal-card hand. The engine deals up
              to ten cards and keeps same-name cards adjacent,
              star-sorted within a name; each card takes its own
              slot, nothing overlaps. */}
          <div className="flex min-w-0 flex-1 flex-col justify-end rounded-xl border border-sky-200/15 bg-[#060f22]/55 px-1.5 pb-1 pt-1 shadow-[inset_0_1px_0_rgba(186,230,253,0.10),0_0_14px_rgba(2,8,23,0.25)]">
            <div className="flex min-w-0 gap-1.5 overflow-x-auto pb-0.5 pt-3">
              {(hud?.hand ?? []).map((h) => {
                const card = normalById(h.id);
                const isRaised = raised === `n${h.uid}`;
                return (
                  <div
                    key={h.uid}
                    className={`w-[54px] shrink-0 touch-none transition-transform duration-150 ${
                      isRaised ? "-translate-y-2" : ""
                    } ${dragUi?.active && dragUi.kind === "normal" && dragUi.uid === h.uid ? "opacity-40" : ""}`}
                    onPointerDown={(e) => beginDrag(e, { kind: "normal", id: h.id, uid: h.uid, star: h.star })}
                  >
                    <NormalCardFace
                      card={card}
                      star={h.star}
                      rank={props.normalRanks[h.id - 1] ?? 1}
                      variant="mini"
                      armed={isRaised}
                      ariaLabel={`普通卡 ${card.name} ${h.star} 星，拖到战场释放`}
                      onClick={() => {
                        if (suppressClickRef.current) return;
                        // A tap only raises/lowers the card — casting
                        // is drag-only.
                        setRaised((prev) => (prev === `n${h.uid}` ? null : `n${h.uid}`));
                      }}
                    />
                  </div>
                );
              })}
              {(hud?.hand.length ?? 0) === 0 && (
                <p className="px-2 py-3 text-xs text-white/70">暂无普通卡，等右侧牌堆生成发放</p>
              )}
            </div>
          </div>

          {/* Draw pile, far right: a card-back stack as tall as the
              two zones (offset edge lines on its right side sell the
              stack). The NEXT card's own face generates from the
              bottom up inside it — a faint full-face ghost sits
              underneath and the real face is clipped in from the
              bottom edge as generation progresses. No seconds
              number; the corner badge carries the hand count. Full
              hand = face fully revealed, generation waits. */}
          {(() => {
            const handCount = hud?.hand.length ?? 0;
            const handFull = handCount >= NORMAL_HAND_LIMIT;
            const fillPct = handFull
              ? 100
              : Math.min(
                  100,
                  Math.max(
                    0,
                    (1 - (hud?.normalTimer ?? NORMAL_CARD_INTERVAL) / NORMAL_CARD_INTERVAL) * 100,
                  ),
                );
            const nextArt = hud ? NORMAL_ART[hud.nextNormalId] : undefined;
            const nextName = hud ? normalById(hud.nextNormalId).name : "";
            return (
              <div
                role="progressbar"
                aria-label={`下一张普通卡${nextName ? `「${nextName}」` : ""}生成进度，手牌 ${handCount}/${NORMAL_HAND_LIMIT}`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(fillPct)}
                className="relative mr-[5px] w-[44px] shrink-0 self-stretch overflow-hidden rounded-md border border-sky-200/20 bg-[#0b1e3d]/55 shadow-[0_0_10px_rgba(125,211,252,0.30),inset_0_1px_0_rgba(219,234,254,0.15),3px_0_0_-1px_rgba(8,18,38,0.95),3px_0_0_0_rgba(147,197,253,0.28),6px_0_0_-1px_rgba(8,18,38,0.9),6px_0_0_0_rgba(147,197,253,0.16)]"
              >
                {nextArt ? (
                  <>
                    <img
                      src={nextArt}
                      alt=""
                      draggable={false}
                      className="absolute inset-0 h-full w-full object-cover opacity-25 saturate-50"
                    />
                    <img
                      src={nextArt}
                      alt=""
                      draggable={false}
                      className="absolute inset-0 h-full w-full object-cover"
                      style={{ clipPath: `inset(${100 - fillPct}% 0 0 0)` }}
                    />
                    <div
                      className="pointer-events-none absolute inset-x-0 h-[2px] bg-sky-100/90 shadow-[0_0_6px_rgba(186,230,253,0.9)]"
                      style={{ bottom: `calc(${fillPct}% - 1px)` }}
                    />
                  </>
                ) : (
                  <span aria-hidden className="absolute inset-0 flex items-center justify-center text-lg text-sky-100/60">
                    ☾
                  </span>
                )}
                <div className="pointer-events-none absolute inset-[3px] rounded-[4px] border border-sky-100/12" />
                {/* Crescent emblem on the pile, as on the reference's
                    far-right card-back slot. */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 top-[3px] z-10 text-center text-[11px] leading-none text-sky-100/75"
                  style={{ textShadow: "0 0 6px rgba(125,211,252,0.9)" }}
                >
                  ☾
                </span>
                <span className="absolute bottom-1 right-1 z-10 flex h-4 min-w-4 items-center justify-center rounded-full border border-sky-100/35 bg-[#081226]/90 px-1 text-[9px] font-bold leading-none text-sky-50">
                  {handCount}
                </span>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
}
