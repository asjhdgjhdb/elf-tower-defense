// Selected-model artwork: the elf, the tower and every monster are the
// actual figures the user picked from the model-option sheets in
// ~/workspace/games/elf-tower-defense/models/. Each chosen figure was
// cropped out of its *-model-options-*.webp sheet and its studio
// background removed; the PNGs live in ./assets/models/. Nothing in the
// game is a hand-drawn approximation of these models any more.

import elfUrl from "./assets/models/elf.png";
import elf34Url from "./assets/models/elf-34.png";
import elf34CastUrl from "./assets/models/elf-34-cast.png";
import elfSideUrl from "./assets/models/elf-side.png";
import elfSideCastUrl from "./assets/models/elf-side-cast.png";
import terraceUrl from "./assets/models/terrace.png";
import towerTerraceUrl from "./assets/models/tower-terrace.png";
import towerTallUrl from "./assets/models/tower-tall.png";
import towerUrl from "./assets/models/tower.png";
import batUrl from "./assets/models/bat.png";
import throwerUrl from "./assets/models/thrower.png";
import skeletonUrl from "./assets/models/skeleton.png";
import zombieUrl from "./assets/models/zombie.png";
import archerUrl from "./assets/models/archer.png";
import gargoyleUrl from "./assets/models/gargoyle.png";
import werewolfUrl from "./assets/models/werewolf.png";
import vampireUrl from "./assets/models/vampire.png";
import necromancerUrl from "./assets/models/necromancer.png";
import knightUrl from "./assets/models/knight.png";
import bansheeUrl from "./assets/models/banshee.png";
import bossUrl from "./assets/models/boss.png";
import spiderUrl from "./assets/models/spider.png";
import cultistUrl from "./assets/models/cultist.png";
import batDownUrl from "./assets/models/bat-down.png";
import spiderBUrl from "./assets/models/spider-b.png";
import throwerThrowUrl from "./assets/models/thrower-throw.png";
import skeletonBUrl from "./assets/models/skeleton-b.png";
import zombieBUrl from "./assets/models/zombie-b.png";

export const ELF_URL = elfUrl;
export const TOWER_URL = towerUrl;

// The A 月光石露天台 (user-selected terrace design): a wide side-view
// moonstone terrace — white-grey stone brick, teal spire ornaments,
// glowing blue window runes, a hanging moon banner — with NO tower
// shaft under it; the slab floats above the road and its broad deck
// leaves a marked standing spot for the future pet.
export const TERRACE_URL = terraceUrl;

// Step-2 artwork (user prompt, 2026-12-13): half a weathered moonstone
// tower at the far left — arched doorway, glowing pale-blue wall
// torches, carved silver crescent crest — with a flat cobblestone
// terrace extending rightward behind low battlements, and a glowing
// moon-rune circle inlaid in the terrace floor as the pet slot.
// Generated on a pitch-black backdrop, then border flood-fill keyed to
// transparency (the black was only for generation/viewing; in game the
// piece is a transparent sprite over the stage background, no black
// blocks). Measured on the 1600x499 master: tower right edge at
// x≈0.2075 of the width, the floor walking line at y≈0.80 of the
// height, the rune circle centred at (0.565, 0.80).
export const TOWER_TERRACE_URL = towerTerraceUrl;

// Tall tower artwork (user correction, 2026-12-13: NO elevated
// terrace and NO invented layout differences — the battle page
// follows the reference image literally): one complete tall
// moonstone tower — crenellated battlements at the top, silver
// crescent crest over an arched door at the base, pale-blue wall
// torches — generated on pitch black and border flood-fill keyed to
// transparency. In game it stands at the far-left edge with its base
// flat ON the same cobblestone road the monsters walk: no pier, no
// steps, no raised deck anywhere.
export const TOWER_TALL_URL = towerTallUrl;

// The elf in battle: a strict side-profile pair of frames of the same
// A 月光精灵法师 — idle (staff planted at her side) and casting (only
// the staff arm raised, orb lit). Both frames share one crop box, so
// swapping them moves nothing but the arm and staff: her body, head
// and feet stay planted on the terrace deck.
export const ELF_SIDE_URL = elfSideUrl;
export const ELF_SIDE_CAST_URL = elfSideCastUrl;

// The elf in battle: a three-quarter-view pair of frames of the same A
// 月光精灵法师 — idle (staff lowered at her side) and casting (only the
// staff arm raised, orb lit). The two frames are registered to the same
// crop box, so swapping them moves nothing but the arm and staff: her
// body, head and feet stay planted on the tower terrace. The front-view
// ELF_URL above remains the home / login portrait.
export const ELF34_URL = elf34Url;
export const ELF34_CAST_URL = elf34CastUrl;

// Animation frames beyond each monster's base sprite: the bat's
// wings-down flap frame, opposite-stride walk frames for the spider /
// skeleton / zombie, and the thrower's throw-release frame. All were
// generated from the selected model artwork, so the character, palette
// and gear are identical — only the moving parts change pose.
export const BAT_DOWN_URL = batDownUrl;
export const THROWER_THROW_URL = throwerThrowUrl;
export const WALK_FRAME_B: Record<string, string> = {
  spider: spiderBUrl,
  skeleton: skeletonBUrl,
  zombie: zombieBUrl,
};

// Monster type key (gameData MONSTER_TYPES) -> selected model artwork.
export const SPRITE_URLS: Record<string, string> = {
  bat: batUrl,
  thrower: throwerUrl,
  spider: spiderUrl,
  skeleton: skeletonUrl,
  zombie: zombieUrl,
  archer: archerUrl,
  cultist: cultistUrl,
  gargoyle: gargoyleUrl,
  werewolf: werewolfUrl,
  vampire: vampireUrl,
  necromancer: necromancerUrl,
  knight: knightUrl,
  banshee: bansheeUrl,
  boss: bossUrl,
};
