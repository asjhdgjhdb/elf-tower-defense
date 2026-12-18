// Battle VFX sprites: the actual effect artwork the user picked from
// the effect-option sheets in ~/workspace/games/elf-tower-defense/models/.
// Each chosen panel's effect subject was cropped out and its background
// removed (the four subjects that were inseparable from a monster in
// their panel — vine cage, vine bind, world roots, holy chain — were
// regenerated clean from the chosen panel as reference). draw.ts plays
// these as animated sprites (scale / fade / rotation / trails / shake)
// instead of the old hand-drawn line-and-circle effects.
//
// De-sticker pass (user: the pasted-image look was still too obvious):
// every sprite's alpha now melts into the scene — cut edges are
// gaussian-softened, anything the crop truncated at the image border
// fades to zero before the border, fringe pixels are decontaminated,
// and the three sprites whose crops carried foreign content (the
// portal's picture frame, the time clock's castle backdrop, the demon
// gear's circular matte disc) were regenerated as clean black-backed
// art and luminance-keyed (originals under assets/raw/).
//
// Prompt-based regeneration round (2026-12-12, user-supplied prompts
// in ~/workspace/games/elf-tower-defense/VFX-PROMPTS.md — common
// gothic-VFX prefix/suffix around each card's own description):
// vinecage, roots, holychain, fog-eyes, eclipse-moon, eclipse-circle,
// timeclock, fireball-ball, explosion, bolt, arrowrain, ice-crystal,
// poison-drips and windwall were regenerated as clean black-backed
// art and luminance-keyed with the same de-sticker treatment (raws
// under assets/raw/media-generation-vfx2-*). Two sprites are NEW so
// paired cards stop sharing one picture: fireball-small （小火球，
// compact) split from fireball-ball （爆裂火球， heavy molten ball),
// and bolt-blue （闪电箭， blue-white) split from bolt （雷电连锁，
// violet branching chain).
//
// FULL-version regeneration round (2026-12-12, user-supplied complete
// prompts in ~/workspace/games/elf-tower-defense/VFX-PROMPTS-FULL.md —
// one detailed prompt per card, all 22): every sprite above was
// regenerated from its card's full prompt (raws under
// assets/raw/media-generation-vfx3-*) and re-keyed with the same
// pipeline, each stretched onto its predecessor's exact pixel size so
// every draw.ts anchor fraction is unchanged (holychain seal at ~87%,
// dragon sheet maw at ~30%, bottom-anchored ground sprites). The two
// dark-subject sprites (demon-head, demon-gear) use a border flood
// key so their obsidian / dark-steel plates survive; dragon-head was
// re-cropped from the new dragon-breath art (maw at 86% / 47% of the
// crop, right edge melting into the flame). Per the full prompt the
// dragon breath is now crimson / molten-gold, and the pierce sprite
// is a single slim arrow (the engine draws the three arrows itself).
//
// Make-up round (2026-12-13, user caught that the FULL round had in
// fact skipped two items): portal-rift — which still held the old
// blue-white ice rift from the retired spacetime-rift design — is now
// the obsidian HELL GATE of VFX-PROMPTS-FULL #12 (raw under
// assets/raw/media-generation-fx-hellgate-source-*), border-flood
// keyed like the other dark subjects and drawn by drawHellGate as the
// banish gate's body (the live haul chains stay procedural); the old
// never-emitted "portal" effect paths were removed from draw.ts. The
// battle background was likewise actually redrawn this round per
// BATTLE-PAGE-PROMPTS module 1 (raw under
// assets/raw/media-generation-battle-bg-gothic-source-*).
//
// Handbook round (2026-12-13, user's Gemini FX handbook in
// ~/workspace/games/elf-tower-defense/gemini-fx/ — 22 verbatim prompts
// plus 22 style-reference stills): EVERY sprite below was regenerated
// from its handbook prompt with the matching style still as the form /
// colour reference (raws under assets/raw/media-generation-vfx4-*),
// then keyed off the pure-black backing with the same de-sticker
// pipeline and stretched onto its predecessor's exact pixel size —
// the black backing is a keying convenience only and never ships:
// in game only the effect itself shows, alpha-blended / screen-blended
// into the battlefield. Split-layer pieces per the handbook: demon
// head / gear generated separately (chains stay procedural), the hell
// gate generated chain-free (haul chains stay procedural), the
// judgment sword generated blade-only (shockwave stays procedural),
// the pierce sprite is one single arrow the engine draws three times.
// New this round: lava-pool — the handbook's whole-frame meteor-lava
// overlay, drawn by drawLavaPool under its procedural cracks/bubbles.
// The dragon head was re-cropped from the new breath sheet at measured
// geometry (310x315, maw at 0.68 / 0.52) and draw.ts's maw constants
// were updated to match.

// Split-layer round (2026-12-13, user spec): two effects stop being
// single frozen pictures and become PROGRAM-DRIVEN layered stacks.
// 放逐之门 = portal-vortex (the abyss swirl alone, spun CCW +
// pulse-scaled by the engine) BEHIND portal-frame (the empty gothic
// rim alone, crack-open ScaleX in / shrink out), with chain-link
// (one tileable 3-link iron segment) + chain-claw (the barbed hook)
// flown at the monster by interpolation and tiled along the haul
// path, plus procedural portal particles (dark-red embers + violet
// arcs) sprayed over the layer edges. 古龙吐息 = flame-band (a
// seamless wrap-blended horizontal fire band) drawn as ONE
// slice-deformed flowing flame body under the sliced swimming
// dragon-head (alpha solidified, jaw articulated in draw.ts),
// with ember particles sprayed from the maw; the old flame-haze
// twin layer was removed in the 2026-12-14 single-subject rework.
// Solid-head round (2026-12-14, user: the cropped dragon head was
// incomplete, with hollow gaps): dragon-head is now dedicated
// artwork — one complete solid head + thick horizontal neck, no
// holes or dissolving fragments (raw under assets/raw/
// media-generation-dragon-head-solid-horizontal-*), border-flood
// keyed off black with the neck-truncation edge sealed against
// leaks into the dark scales, 1058×456, maw at 0.877 / 0.60.
// All six were generated on pure black and keyed
// off it (flood key for the dark subjects, luminance for the flame);
// the black never ships.

import chainClawUrl from "./assets/fx/chain-claw.webp";
import chainLinkUrl from "./assets/fx/chain-link.webp";
import portalFrameUrl from "./assets/fx/portal-frame.webp";
import portalVortexUrl from "./assets/fx/portal-vortex.webp";
import arcaneArrowUrl from "./assets/fx/arcane-arrow.webp";
import boltUrl from "./assets/fx/bolt.webp";
import boltBlueUrl from "./assets/fx/bolt-blue.webp";
import demonGearUrl from "./assets/fx/demon-gear.webp";
import demonHeadUrl from "./assets/fx/demon-head.webp";
import doomArrowUrl from "./assets/fx/doom-arrow.webp";
import dragonFlameUrl from "./assets/fx/dragon-flame.webp";
import eclipseCircleUrl from "./assets/fx/eclipse-circle.webp";
import eclipseMoonUrl from "./assets/fx/eclipse-moon.webp";
import fireArrayUrl from "./assets/fx/fire-array.webp";
import fogEyesUrl from "./assets/fx/fog-eyes.webp";
import holychainUrl from "./assets/fx/holychain.webp";
import iceCrystalUrl from "./assets/fx/ice-crystal.webp";
import judgmentSwordUrl from "./assets/fx/judgment-sword.webp";
import judgmentSwordCleanUrl from "./assets/fx/judgment-sword-clean.webp";
import pierceArrowUrl from "./assets/fx/pierce-arrow.webp";
import poisonDripsUrl from "./assets/fx/poison-drips.webp";
import portalRiftUrl from "./assets/fx/portal-rift.webp";
import rootsUrl from "./assets/fx/roots.webp";
import starBurstUrl from "./assets/fx/star-burst.webp";
import timeclockUrl from "./assets/fx/timeclock.webp";
import vinebindUrl from "./assets/fx/vinebind.webp";
import vinecageUrl from "./assets/fx/vinecage.webp";
import windwallUrl from "./assets/fx/windwall.webp";
import userImpactFloorUrl from "./assets/fx/user-impact-floor.webp";
import userImpactRingUrl from "./assets/fx/user-impact-ring.webp";
import userPoolSurfaceUrl from "./assets/fx/user-pool-surface.webp";
import userPoolTonguesUrl from "./assets/fx/user-pool-tongues.webp";
import userTalismanRingsUrl from "./assets/fx/user-talisman-rings.webp";
import userTalismanSealUrl from "./assets/fx/user-talisman-seal.webp";
import userTalismanVortexUrl from "./assets/fx/user-talisman-vortex.webp";

export const FX_URLS: Record<string, string> = {
  "arcane-arrow": arcaneArrowUrl,
  "fire-array": fireArrayUrl,
  "bolt": boltUrl,
  "bolt-blue": boltBlueUrl,
  "demon-gear": demonGearUrl,
  "demon-head": demonHeadUrl,
  "doom-arrow": doomArrowUrl,
  // 古龙吐息 flame painting (the dragon itself is code-built in
  // draw.ts drawAncientDragon since the 2026-12-15 resident-
  // dragon redesign — segmented spine, flapping wings, no head
  // artwork; the old dragon-head-solid painting stays on disk
  // unused and out of the bundle). dragon-flame is the user's
  // 1920x1080 native flame painting on a pure #000000 backing
  // (original under assets/raw/dragon-flame-source.jpg), kept
  // black-backed on purpose: draw.ts plays it under 'lighter'
  // at alpha 0.95 so the black adds nothing and the bright core
  // saturates as solid as the dragon drawn over its root.
  // 2026-12-15 ghost-mouth fix (user: 为什么会有一个龙嘴的虚
  // 影）: the flame painting carried a remnant snout + teeth
  // above its root and a faint lower jaw below it; both erased
  // to black with feathered polygons (upper x520-632/y338-504,
  // lower x520-596/y608-704; root core untouched), webp q92.
  "dragon-flame": dragonFlameUrl,
  "eclipse-circle": eclipseCircleUrl,
  "eclipse-moon": eclipseMoonUrl,
  "fog-eyes": fogEyesUrl,
  "holychain": holychainUrl,
  "ice-crystal": iceCrystalUrl,
  "judgment-sword": judgmentSwordUrl,
  // 圣光审判 falling body (2026-12-15, user: 带着特效落地 / 所有
  // 卡牌落地或接触怪物才释放特效）: the whole sword cut out of
  // sequence frame 02 with the ground blast, wisps and halo masked
  // off — during the fall ONLY this clean sword shows, and every
  // effect is born on the planting frame. 280x610, centre x 0.5,
  // tip fy 0.98.
  "judgment-sword-clean": judgmentSwordCleanUrl,
  // 陨星坠落 fall body: RETIRED 2026-12-15 (user: 坠落的过程中
  // 不是贴图吗？改掉让它流动起来） — the meteor-ball painting
  // translating with ghost copies was the sticker; the fall is
  // five true-flame meteors now (flameFx drawTrueMeteorFall),
  // landing unchanged. The PNG stays on disk unused.
  "pierce-arrow": pierceArrowUrl,
  "poison-drips": poisonDripsUrl,
  "portal-rift": portalRiftUrl,
  "portal-vortex": portalVortexUrl,
  "portal-frame": portalFrameUrl,
  "chain-link": chainLinkUrl,
  "chain-claw": chainClawUrl,
  "roots": rootsUrl,
  "star-burst": starBurstUrl,
  "timeclock": timeclockUrl,
  "vinebind": vinebindUrl,
  "vinecage": vinecageUrl,
  "windwall": windwallUrl,
  "user-impact-floor": userImpactFloorUrl,
  "user-impact-ring": userImpactRingUrl,
  "user-pool-surface": userPoolSurfaceUrl,
  "user-pool-tongues": userPoolTonguesUrl,
  "user-talisman-rings": userTalismanRingsUrl,
  "user-talisman-seal": userTalismanSealUrl,
  "user-talisman-vortex": userTalismanVortexUrl,
};

// Fire-array round (2026-12-14, user: 爆裂火球从主角头顶法阵释放，
// 落地特效优化；奥术箭雨删贴图层只留逐支箭）: fire-array (the
// front-facing rune array that forms rotating above the elf's head,
// hollow centre — draw.ts splits it radially so the outer and inner
// rings counter-rotate), fire-pillar (the eruption column on
// landing), fire-shockwave (the flat elliptical ground ring that
// races outward) and arcane-arrow (ONE violet crystal arrow, flown
// individually per shot) were generated on pure black and
// luminance-keyed like the rounds above (raws under assets/raw/
// media-generation-fire-*-source-* / arcane-arrow-source-*). The
// old arrowrain backdrop sprite is retired: the volley is now only
// the individual arrows, one coherent layer.

// Particle-fire round (2026-12-14, user: 所有火焰卡牌不许贴图切片
// 左右移冒充流动）: explosion, fireball-ball, fireball-small,
// meteor-ball, flame-band, dragon-breath, fire-pillar,
// fire-shockwave and lava-pool are RETIRED from the registry —
// every flame in the game is now true particle fire (flameFx.ts:
// particles born, rising/streaming, curling and cooling on their
// own trajectories). The PNG files stay on disk unused; the
// dragon HEAD and the fire ARRAY (a rune circle, not a flame
// body) remain artwork.

// User-prompt painting round (2026-12-14, user: 只能说你就是描着
// 画了个形状内容一点都不对 — 禁止代码描形状）: 爆裂火球 and
// 陨星坠落 stop being code-drawn shapes / particle stand-ins.
// Four hand-painted effects were generated from the user's own
// four English prompts verbatim (raws under assets/raw/
// media-generation-user-fireball-blast-source-*,
// media-generation-user-meteor-talisman-source-*,
// media-generation-user-ground-impact-source-*,
// media-generation-user-karmic-pool-source-*), the pitch-black
// backing luminance-keyed off, and each painting split into
// layers with soft spatial masks so draw.ts can animate the
// parts on separate beats (mesh-warp flow, edge melt into the
// night, ground contact and particle stitching in draw.ts —
// never band-sliced sideways shifting, never a rigid sticker):
//   user-fireball-ball / -pillar / -ground   爆裂火球 painting
//     — RETIRED 2026-12-15 (user: 释放时是个贴图飞来飞去 /
//     火焰流动感): flight and landing are true flame tongues
//     now (flameFx.ts); the split layers stay on disk unused
//     and are out of the registry so they never load again.
//   user-talisman-seal / -rings / -vortex    陨星坠落 painting
//   user-impact-ring / -floor                落地撞击 painting
//   user-pool-tongues / -surface             业火池残留 painting
// The black backing never ships; in game only the painted
// effect shows over the battlefield.
