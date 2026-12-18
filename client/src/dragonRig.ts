// 古龙吐息 resident dragon — C-model （黑曜石熔岩裂纹绯红火焰）
// cut-part skeletal rig (2026-12-16, user chose model C from the
// selection sheet and approved trying image-part skeletal animation
// instead of the code-drawn dragon).
//
// Artwork: the selection-sheet crop truncates C's wing and tail, so
// the full-body sprite was regenerated from the chosen C panel as
// reference (raw under assets/raw/media-generation-recreate-only-
// dragon-c-*), border-flood keyed off its black backing, and split
// into six overlapping parts under assets/dragon-c/: far wing, near
// wing, tail, torso+legs, neck+head, lower jaw. The neck+head mask
// excludes the jaw so the jaw can rotate open with no ghost mouth.
//
// Animation is skeletal, not a pasted picture: every part rotates
// about its joint (shoulder / tail base / neck base / jaw hinge)
// and the moving parts are drawn through a triangle mesh whose
// vertices take a distance-weighted share of the joint rotation
// (plus membrane lag on the wings and a travelling wave on the
// tail), so joints bend and stretch instead of cracking open.
// draw.ts's dragonPose still owns the behaviour timeline （悬停起伏 /
// 探头张望打哈欠 / 盘旋 / 舒展甩尾 crossfades, breath swoop + sweep);
// this module only turns that pose into part transforms. During a
// breath the mouth is pinned to the pose maw point, so the flame
// root always sits inside the open jaw.

import { cachedImage } from "./imgQueue";
import farWingUrl from "./assets/dragon-c/far-wing.webp";
import nearWingUrl from "./assets/dragon-c/near-wing.webp";
import tailUrl from "./assets/dragon-c/tail.webp";
import torsoUrl from "./assets/dragon-c/torso.webp";
import neckHeadUrl from "./assets/dragon-c/neck-head.webp";
import jawUrl from "./assets/dragon-c/jaw.webp";

export const DRAGON_PART_URLS: string[] = [
  farWingUrl,
  nearWingUrl,
  tailUrl,
  torsoUrl,
  neckHeadUrl,
  jawUrl,
];

// Master sprite is 1280x960; part bboxes and joint points below are
// in normalized master coords (x: fraction of width, y: fraction of
// height). S is the sprite's on-screen width in logical px; the
// dragon body itself spans ~0.69 of that (~208px wide, ~204 tall).
// S came down 332 -> 302 during the 2026-12-16 camera passes
// (user: 龙有点挡到主角） and stays there now that the camera has
// pulled back to widen the player's field of view （视野变大）:
// the raised idle anchor below keeps the body mass above the
// elf's head (elf top y≈219; idle torso bottom ≈211), and the
// extra sky in frame gives the wings clear headroom.
const S = 302;
const ASPECT = 0.75; // master height / width

interface PartDef {
  url: string;
  /** bbox in normalized master coords [x0, y0, x1, y1] */
  bbox: [number, number, number, number];
  cols: number;
  rows: number;
}

const FAR_WING: PartDef = { url: farWingUrl, bbox: [0.468, 0.15, 0.643, 0.4479], cols: 7, rows: 6 };
const NEAR_WING: PartDef = { url: nearWingUrl, bbox: [0.1242, 0.0469, 0.6031, 0.5271], cols: 9, rows: 7 };
const TAIL: PartDef = { url: tailUrl, bbox: [0.2062, 0.4896, 0.6102, 0.949], cols: 9, rows: 7 };
const TORSO: PartDef = { url: torsoUrl, bbox: [0.3195, 0.3521, 0.757, 0.8281], cols: 7, rows: 7 };
const NECK_HEAD: PartDef = { url: neckHeadUrl, bbox: [0.5492, 0.1198, 0.818, 0.6521], cols: 8, rows: 8 };
const JAW: PartDef = { url: jawUrl, bbox: [0.6891, 0.3719, 0.8078, 0.4646], cols: 1, rows: 1 };

// Joints / anchors, normalized master coords.
const MOUTH: [number, number] = [0.788, 0.408];
const MOUTH_INNER: [number, number] = [0.758, 0.41];
const NOSTRIL: [number, number] = [0.802, 0.372];
const EYE: [number, number] = [0.763, 0.352];
const JAW_JOINT: [number, number] = [0.712, 0.405];
const NECK_PIVOT: [number, number] = [0.618, 0.415];
const NEAR_SHOULDER: [number, number] = [0.448, 0.418];
const FAR_SHOULDER: [number, number] = [0.548, 0.4];
const TAIL_BASE: [number, number] = [0.392, 0.555];
const TORSO_PIVOT: [number, number] = [0.53, 0.53];
const THROAT: [number, number] = [0.685, 0.475];

export interface DragonRigPose {
  /** battle elapsed seconds */
  t: number;
  /** spine head position from dragonPose (drives root travel) */
  headX: number;
  headY: number;
  headAng: number;
  jaw: number;
  blend: number;
  charge: number;
  flameAlpha: number;
  flap: number;
  flapLag: number;
  spread: number;
  frill: number;
  yawn: number;
  snort: number;
  tailFlare: number;
  mawX: number;
  mawY: number;
}

type Pt = [number, number];

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function smooth01(v: number): number {
  const c = clamp(v, 0, 1);
  return c * c * (3 - 2 * c);
}

/** Normalized master point -> logical px relative to sprite origin. */
function local(nx: number, ny: number): Pt {
  return [nx * S, ny * S * ASPECT];
}

/** Rotate a logical point about a logical pivot. */
function rotAbout(p: Pt, pivot: Pt, ang: number): Pt {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const dx = p[0] - pivot[0];
  const dy = p[1] - pivot[1];
  return [pivot[0] + dx * c - dy * s, pivot[1] + dx * s + dy * c];
}

/** Aspect-corrected normalized distance between two master points. */
function ndist(a: Pt, b: Pt): number {
  return Math.hypot(a[0] - b[0], (a[1] - b[1]) * ASPECT);
}

// Downscaled per-part canvases (~2x display size) so the per-frame
// triangle warps sample a small source instead of the full art.
const partCanvasCache = new Map<string, HTMLCanvasElement>();

function partCanvas(def: PartDef): HTMLCanvasElement | null {
  const img = cachedImage(def.url);
  if (!img.complete || img.naturalWidth === 0) return null;
  let cv = partCanvasCache.get(def.url);
  if (!cv) {
    cv = document.createElement("canvas");
    cv.width = Math.max(2, Math.round((def.bbox[2] - def.bbox[0]) * S * 2));
    cv.height = Math.max(2, Math.round((def.bbox[3] - def.bbox[1]) * S * ASPECT * 2));
    const cg = cv.getContext("2d");
    if (!cg) return null;
    cg.imageSmoothingEnabled = true;
    cg.imageSmoothingQuality = "high";
    cg.drawImage(img, 0, 0, cv.width, cv.height);
    partCanvasCache.set(def.url, cv);
  }
  return cv;
}

/**
 * Draw one part through a triangle mesh. `vertex` maps a normalized
 * master point to its logical screen position; vertices near a
 * joint take only part of its rotation (the caller bakes that
 * weighting into `vertex`), which is what makes the joint bend
 * like flesh instead of hinging like cardboard.
 */
function drawWarped(
  g: CanvasRenderingContext2D,
  def: PartDef,
  vertex: (nx: number, ny: number) => Pt,
): boolean {
  const cv = partCanvas(def);
  if (!cv) return false;
  const [x0, y0, x1, y1] = def.bbox;
  const cols = def.cols;
  const rows = def.rows;
  // destination grid
  const dst: Pt[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      dst.push(vertex(x0 + ((x1 - x0) * i) / cols, y0 + ((y1 - y0) * j) / rows));
    }
  }
  const srcPt = (i: number, j: number): Pt => [(cv.width * i) / cols, (cv.height * j) / rows];
  g.save();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i;
      const tris: Array<[number, number, number, Pt, Pt, Pt]> = [
        [a, a + 1, a + cols + 1, srcPt(i, j), srcPt(i + 1, j), srcPt(i, j + 1)],
        [a + 1, a + cols + 2, a + cols + 1, srcPt(i + 1, j), srcPt(i + 1, j + 1), srcPt(i, j + 1)],
      ];
      for (const [ia, ib, ic, sa, sb, sc] of tris) {
        const da = dst[ia]!;
        const db = dst[ib]!;
        const dc = dst[ic]!;
        // affine map source triangle -> destination triangle
        const denom = (sb[1] - sc[1]) * (sa[0] - sc[0]) + (sc[0] - sb[0]) * (sa[1] - sc[1]);
        if (Math.abs(denom) < 1e-6) continue;
        const m11 = ((sb[1] - sc[1]) * (da[0] - dc[0]) + (sc[0] - sb[0]) * (da[1] - dc[1])) / denom;
        const m12 = ((sc[1] - sa[1]) * (da[0] - dc[0]) + (sa[0] - sc[0]) * (da[1] - dc[1])) / denom;
        const m21 = ((sb[1] - sc[1]) * (db[0] - dc[0]) + (sc[0] - sb[0]) * (db[1] - dc[1])) / denom;
        const m22 = ((sc[1] - sa[1]) * (db[0] - dc[0]) + (sa[0] - sc[0]) * (db[1] - dc[1])) / denom;
        const m31 = dc[0] - m11 * sc[0] - m21 * sc[1];
        const m32 = dc[1] - m12 * sc[0] - m22 * sc[1];
        // clip to the destination triangle, grown a hair about its
        // centroid so neighbouring triangles never leave hairline gaps
        const cx = (da[0] + db[0] + dc[0]) / 3;
        const cy = (da[1] + db[1] + dc[1]) / 3;
        const grow = (p: Pt): Pt => [cx + (p[0] - cx) * 1.04, cy + (p[1] - cy) * 1.04];
        const ga = grow(da);
        const gb = grow(db);
        const gc = grow(dc);
        g.save();
        g.beginPath();
        g.moveTo(ga[0], ga[1]);
        g.lineTo(gb[0], gb[1]);
        g.lineTo(gc[0], gc[1]);
        g.closePath();
        g.clip();
        // Compose with the caller's transform (Battle.tsx scales the
        // canvas by renderScale ~2.4-2.8 on phones): transform()
        // multiplies the current matrix, while setTransform() would
        // replace it and shrink every warped part into the canvas's
        // top-left corner at 1/renderScale size — the 2026-12-16 bug
        // where only the rigidly-drawn jaw was visible in game.
        g.transform(m11, m12, m21, m22, m31, m32);
        g.drawImage(cv, 0, 0);
        g.restore();
      }
    }
  }
  g.restore();
  return true;
}

/**
 * Draw the resident C dragon for this pose. Returns false when the
 * part art has not landed yet (the caller then shows only the
 * flame/charge glow — never a code-drawn stand-in dragon).
 */
export function drawDragonRig(g: CanvasRenderingContext2D, pose: DragonRigPose): boolean {
  const t = pose.t;
  const blend = clamp(pose.blend, 0, 1);

  // ---- joint angles from the behaviour pose ----
  // Head: scan while looking around, rake with the flame sweep
  // while breathing, tip back for the yawn / charge rear-up.
  const headRot =
    clamp(pose.headAng - 0.14, -0.38, 0.62) * (0.55 + 0.45 * blend) -
    pose.yawn * 0.14 -
    pose.charge * 0.07;
  const jawOpen = clamp(pose.jaw, 0, 0.8);
  const jawRot = jawOpen * 0.52 + pose.flameAlpha * 0.1;
  // Wings: flap raises/folds them, spread opens the glide, the
  // membrane lags the beat (flapLag) so it ripples.
  const nearWingRot = pose.flap * 0.34 + (pose.spread - 1) * 0.55 - pose.frill * 0.04;
  const farWingRot = pose.flap * 0.27 + (pose.spread - 1) * 0.45 - 0.05;
  const wingScale = 0.93 + 0.1 * pose.spread;
  // Tail: slow sway, bigger travelling flick while gliding.
  const tailRot = Math.sin(t * 1.9) * 0.045 + pose.tailFlare * Math.sin(t * 3.1) * 0.08;
  // Torso: gentle pitch + breathing.
  const torsoRot = Math.sin(t * 2.35 + 0.6) * 0.016 + blend * 0.035;
  const breathe = 1 + 0.009 * Math.sin(t * 2.2);

  // ---- root placement ----
  // Idle root follows the spine head (hover bob, look-around sway,
  // the circling ellipse, the entrance sweep-in); on a breath the
  // mouth is pinned exactly to the flame origin.
  const neckPivotL = local(NECK_PIVOT[0], NECK_PIVOT[1]);
  const mouthL = local(MOUTH[0], MOUTH[1]);
  const mouthRotated = rotAbout(mouthL, neckPivotL, headRot);
  const idleMouthX = 356 + (pose.headX - 374) * 0.55;
  const idleMouthY = 116 + (pose.headY - 126) * 0.55;
  const rootIdle: Pt = [idleMouthX - mouthL[0], idleMouthY - mouthL[1]];
  const rootBreath: Pt = [pose.mawX - mouthRotated[0], pose.mawY - mouthRotated[1]];
  const root: Pt = [lerp(rootIdle[0], rootBreath[0], blend), lerp(rootIdle[1], rootBreath[1], blend)];

  const toScreen = (p: Pt): Pt => [root[0] + p[0], root[1] + p[1]];

  // Vertex transforms per part (normalized master -> screen).
  const wingVertex = (shoulder: Pt, rot: number, lag: number) => (nx: number, ny: number): Pt => {
    const d = ndist([nx, ny], shoulder);
    const w = 0.22 + 0.78 * smooth01(d / 0.34);
    const ang = rot * w + lag * 0.11 * w * w;
    const shL = local(shoulder[0], shoulder[1]);
    let p = local(nx, ny);
    // spread scale about the shoulder, then the weighted rotation
    p = [shL[0] + (p[0] - shL[0]) * wingScale, shL[1] + (p[1] - shL[1]) * wingScale];
    return toScreen(rotAbout(p, shL, ang));
  };
  const tailVertex = (nx: number, ny: number): Pt => {
    const d = ndist([nx, ny], TAIL_BASE);
    const w = smooth01(d / 0.3);
    const baseL = local(TAIL_BASE[0], TAIL_BASE[1]);
    let p = rotAbout(local(nx, ny), baseL, tailRot * w);
    // travelling wave down the tail, amplitude grows toward the tip
    const wave = Math.sin(t * 3.4 - d * 7.5) * (2.5 + 9 * pose.tailFlare) * w * w;
    p = [p[0] + wave * 0.55, p[1] + wave];
    return toScreen(p);
  };
  const torsoVertex = (nx: number, ny: number): Pt => {
    const pivL = local(TORSO_PIVOT[0], TORSO_PIVOT[1]);
    let p = local(nx, ny);
    p = [pivL[0] + (p[0] - pivL[0]) * breathe, pivL[1] + (p[1] - pivL[1]) * breathe];
    p = rotAbout(p, pivL, torsoRot);
    // dangling legs swing a little under the body
    if (ny > 0.56) {
      const legW = smooth01((ny - 0.56) / 0.22);
      p = [p[0] + Math.sin(t * 2.0 + nx * 4) * 4.5 * legW, p[1]];
    }
    return toScreen(p);
  };
  const neckVertex = (nx: number, ny: number): Pt => {
    const d = ndist([nx, ny], NECK_PIVOT);
    // head takes the full rotation, chest barely moves: the neck bends
    const w = 0.12 + 0.88 * smooth01(d / 0.2);
    return toScreen(rotAbout(local(nx, ny), neckPivotL, headRot * w));
  };

  // warm ember halo so the obsidian body separates from the sky
  const torsoC = toScreen(local(0.52, 0.5));
  const halo = g.createRadialGradient(torsoC[0], torsoC[1], 10, torsoC[0], torsoC[1], 175);
  halo.addColorStop(0, "rgba(214,84,32,0.13)");
  halo.addColorStop(1, "rgba(214,84,32,0)");
  g.save();
  g.globalCompositeOperation = "lighter";
  g.fillStyle = halo;
  g.beginPath();
  g.arc(torsoC[0], torsoC[1], 175, 0, Math.PI * 2);
  g.fill();
  g.restore();

  let ready = true;
  ready = drawWarped(g, FAR_WING, wingVertex(FAR_SHOULDER, farWingRot, pose.flapLag * 0.7)) && ready;
  ready = drawWarped(g, NEAR_WING, wingVertex(NEAR_SHOULDER, nearWingRot, pose.flapLag)) && ready;
  ready = drawWarped(g, TAIL, tailVertex) && ready;
  ready = drawWarped(g, TORSO, torsoVertex) && ready;
  ready = drawWarped(g, NECK_HEAD, neckVertex) && ready;

  // mouth interior glow, revealed as the jaw drops (also the charge
  // light gathering in the throat before ignition)
  const mouthInnerS = toScreen(rotAbout(local(MOUTH_INNER[0], MOUTH_INNER[1]), neckPivotL, headRot));
  const glowA = clamp(0.22 + jawOpen * 0.55 + pose.charge * 0.5 + pose.flameAlpha * 0.4, 0, 1);
  g.save();
  g.globalCompositeOperation = "lighter";
  const mg = g.createRadialGradient(mouthInnerS[0], mouthInnerS[1], 1, mouthInnerS[0], mouthInnerS[1], 17 + jawOpen * 12);
  mg.addColorStop(0, `rgba(255,196,110,${0.85 * glowA})`);
  mg.addColorStop(0.45, `rgba(255,90,30,${0.55 * glowA})`);
  mg.addColorStop(1, "rgba(255,60,20,0)");
  g.fillStyle = mg;
  g.beginPath();
  g.ellipse(mouthInnerS[0], mouthInnerS[1], 17 + jawOpen * 12, 10 + jawOpen * 8, headRot, 0, Math.PI * 2);
  g.fill();
  if (pose.charge > 0.03 || pose.flameAlpha > 0.02) {
    const throatS = toScreen(rotAbout(local(THROAT[0], THROAT[1]), neckPivotL, headRot * 0.4));
    const tg = g.createRadialGradient(throatS[0], throatS[1], 2, throatS[0], throatS[1], 34);
    const ta = 0.34 * Math.max(pose.charge, pose.flameAlpha);
    tg.addColorStop(0, `rgba(255,120,44,${ta})`);
    tg.addColorStop(1, "rgba(255,80,30,0)");
    g.fillStyle = tg;
    g.beginPath();
    g.arc(throatS[0], throatS[1], 34, 0, Math.PI * 2);
    g.fill();
  }
  // eye ember
  const eyeS = toScreen(rotAbout(local(EYE[0], EYE[1]), neckPivotL, headRot));
  const eg = g.createRadialGradient(eyeS[0], eyeS[1], 0.5, eyeS[0], eyeS[1], 7);
  eg.addColorStop(0, `rgba(255,150,70,${0.5 + 0.4 * Math.max(pose.charge, pose.flameAlpha)})`);
  eg.addColorStop(1, "rgba(255,80,30,0)");
  g.fillStyle = eg;
  g.beginPath();
  g.arc(eyeS[0], eyeS[1], 7, 0, Math.PI * 2);
  g.fill();
  g.restore();

  // lower jaw: rigid part hinged at the jaw joint, carried by the
  // head rotation so it never detaches from the skull
  const jawCv = partCanvas(JAW);
  if (jawCv) {
    const jointL = local(JAW_JOINT[0], JAW_JOINT[1]);
    const jointS = toScreen(rotAbout(jointL, neckPivotL, headRot));
    g.save();
    g.translate(jointS[0], jointS[1]);
    g.rotate(headRot + jawRot);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    g.drawImage(
      jawCv,
      (JAW.bbox[0] - JAW_JOINT[0]) * S * 1,
      (JAW.bbox[1] - JAW_JOINT[1]) * S * ASPECT,
      (JAW.bbox[2] - JAW.bbox[0]) * S,
      (JAW.bbox[3] - JAW.bbox[1]) * S * ASPECT,
    );
    g.restore();
  } else {
    ready = false;
  }

  // snort smoke after the yawn （探头张望 beat)
  if (pose.snort > 0.02) {
    const nostrilS = toScreen(rotAbout(local(NOSTRIL[0], NOSTRIL[1]), neckPivotL, headRot));
    g.save();
    for (let i = 0; i < 7; i++) {
      const f = (i / 7 + pose.snort * 0.55) % 1;
      const px = nostrilS[0] + 8 + f * 46;
      const py = nostrilS[1] + 4 + f * 20 - Math.sin(f * 5 + i) * 4;
      const r = 3 + f * 9;
      g.globalAlpha = pose.snort * 0.3 * (1 - f);
      g.fillStyle = "#9aa3b8";
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  return ready;
}
