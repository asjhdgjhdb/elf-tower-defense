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
// seamless wrap-blended horizontal fire band, UV-scrolled fast
// along X inside a fan clip) + flame-haze (its blurred desaturated
// twin, scrolled slower and offset as heat shimmer) under the
// existing sliced swimming dragon-head, with big ember particles
// sprayed from the maw. All six were generated on pure black and keyed
// off it (flood key for the dark subjects, luminance for the flame);
// the black never ships.

import arrowrainUrl from "./assets/fx/arrowrain.png";
import chainClawUrl from "./assets/fx/chain-claw.png";
import chainLinkUrl from "./assets/fx/chain-link.png";
import flameBandUrl from "./assets/fx/flame-band.png";
import flameHazeUrl from "./assets/fx/flame-haze.png";
import portalFrameUrl from "./assets/fx/portal-frame.png";
import portalVortexUrl from "./assets/fx/portal-vortex.png";
import boltUrl from "./assets/fx/bolt.png";
import boltBlueUrl from "./assets/fx/bolt-blue.png";
import demonGearUrl from "./assets/fx/demon-gear.png";
import demonHeadUrl from "./assets/fx/demon-head.png";
import doomArrowUrl from "./assets/fx/doom-arrow.png";
import dragonBreathUrl from "./assets/fx/dragon-breath.png";
import dragonHeadUrl from "./assets/fx/dragon-head.png";
import eclipseCircleUrl from "./assets/fx/eclipse-circle.png";
import eclipseMoonUrl from "./assets/fx/eclipse-moon.png";
import explosionUrl from "./assets/fx/explosion.png";
import fireballBallUrl from "./assets/fx/fireball-ball.png";
import fireballSmallUrl from "./assets/fx/fireball-small.png";
import fogEyesUrl from "./assets/fx/fog-eyes.png";
import holychainUrl from "./assets/fx/holychain.png";
import iceCrystalUrl from "./assets/fx/ice-crystal.png";
import judgmentSwordUrl from "./assets/fx/judgment-sword.png";
import lavaPoolUrl from "./assets/fx/lava-pool.png";
import meteorBallUrl from "./assets/fx/meteor-ball.png";
import pierceArrowUrl from "./assets/fx/pierce-arrow.png";
import poisonDripsUrl from "./assets/fx/poison-drips.png";
import portalRiftUrl from "./assets/fx/portal-rift.png";
import rootsUrl from "./assets/fx/roots.png";
import starBurstUrl from "./assets/fx/star-burst.png";
import timeclockUrl from "./assets/fx/timeclock.png";
import vinebindUrl from "./assets/fx/vinebind.png";
import vinecageUrl from "./assets/fx/vinecage.png";
import windwallUrl from "./assets/fx/windwall.png";

export const FX_URLS: Record<string, string> = {
  "arrowrain": arrowrainUrl,
  "bolt": boltUrl,
  "bolt-blue": boltBlueUrl,
  "demon-gear": demonGearUrl,
  "demon-head": demonHeadUrl,
  "doom-arrow": doomArrowUrl,
  "dragon-breath": dragonBreathUrl,
  "dragon-head": dragonHeadUrl,
  "eclipse-circle": eclipseCircleUrl,
  "eclipse-moon": eclipseMoonUrl,
  "explosion": explosionUrl,
  "fireball-ball": fireballBallUrl,
  "fireball-small": fireballSmallUrl,
  "fog-eyes": fogEyesUrl,
  "holychain": holychainUrl,
  "ice-crystal": iceCrystalUrl,
  "judgment-sword": judgmentSwordUrl,
  "lava-pool": lavaPoolUrl,
  "meteor-ball": meteorBallUrl,
  "pierce-arrow": pierceArrowUrl,
  "poison-drips": poisonDripsUrl,
  "portal-rift": portalRiftUrl,
  "portal-vortex": portalVortexUrl,
  "portal-frame": portalFrameUrl,
  "chain-link": chainLinkUrl,
  "chain-claw": chainClawUrl,
  "flame-band": flameBandUrl,
  "flame-haze": flameHazeUrl,
  "roots": rootsUrl,
  "star-burst": starBurstUrl,
  "timeclock": timeclockUrl,
  "vinebind": vinebindUrl,
  "vinecage": vinecageUrl,
  "windwall": windwallUrl,
};
