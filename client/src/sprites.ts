// Selected-model artwork: the elf, the tower and every monster are the
// actual figures the user picked from the model-option sheets in
// ~/workspace/games/elf-tower-defense/models/. Each chosen figure was
// cropped out of its *-model-options-*.webp sheet and its studio
// background removed; the PNGs live in ./assets/models/. Nothing in the
// game is a hand-drawn approximation of these models any more.
// 2026-12-15 loading fix: the game loads same-size WebP encodes
// (q92, alpha lossless) of those PNGs — models+fx+icons dropped
// 25.7 MB -> 7.1 MB on the wire with no dimension or art change.
// The PNG originals stay on disk unimported. Retired pieces nothing
// draws any more (terrace, tower-terrace, elf-34 pair, old tower)
// are no longer imported either, so they are not shipped.

import elfUrl from "./assets/models/elf.webp";
import elfSideUrl from "./assets/models/elf-side.webp";
import elfSideCastUrl from "./assets/models/elf-side-cast.webp";
import towerTallUrl from "./assets/models/tower-tall.webp";
import batUrl from "./assets/models/bat.webp";
import throwerUrl from "./assets/models/thrower.webp";
import skeletonUrl from "./assets/models/skeleton.webp";
import zombieUrl from "./assets/models/zombie.webp";
import archerUrl from "./assets/models/archer.webp";
import gargoyleUrl from "./assets/models/gargoyle.webp";
import werewolfUrl from "./assets/models/werewolf.webp";
import vampireUrl from "./assets/models/vampire.webp";
import necromancerUrl from "./assets/models/necromancer.webp";
import knightUrl from "./assets/models/knight.webp";
import bansheeUrl from "./assets/models/banshee.webp";
import bossUrl from "./assets/models/boss.webp";
import spiderUrl from "./assets/models/spider.webp";
import cultistUrl from "./assets/models/cultist.webp";
import batDownUrl from "./assets/models/bat-down.webp";
import spiderBUrl from "./assets/models/spider-b.webp";
import throwerThrowUrl from "./assets/models/thrower-throw.webp";
import skeletonBUrl from "./assets/models/skeleton-b.webp";
import zombieBUrl from "./assets/models/zombie-b.webp";

export const ELF_URL = elfUrl;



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
