// Card face artwork: the actual card faces from the five selection
// sheets the user approved (高级控制 / 高级伤害 / 传说控制 / 传说伤害 /
// 普通卡）. Each card was cropped whole — frame, name plate, main
// illustration and effect preview — out of its sheet in
// ~/workspace/games/elf-tower-defense/models/, so the face in the deck
// builder, the card panel and the battle hand is the very card the
// user picked, not a colour approximation.

import skill1 from "./assets/cards/skill-1.webp";
import skill2 from "./assets/cards/skill-2.webp";
import skill3 from "./assets/cards/skill-3.webp";
import skill4 from "./assets/cards/skill-4.webp";
import skill5 from "./assets/cards/skill-5.webp";
import skill6 from "./assets/cards/skill-6.webp";
import skill7 from "./assets/cards/skill-7.webp";
import skill8 from "./assets/cards/skill-8.webp";
import skill9 from "./assets/cards/skill-9.webp";
import skill10 from "./assets/cards/skill-10.webp";
import skill11 from "./assets/cards/skill-11.webp";
import skill12 from "./assets/cards/skill-12.webp";
import skill13 from "./assets/cards/skill-13.webp";
import skill14 from "./assets/cards/skill-14.webp";
import skill15 from "./assets/cards/skill-15.webp";
import skill16 from "./assets/cards/skill-16.webp";
import normal1 from "./assets/cards/normal-1.webp";
import normal2 from "./assets/cards/normal-2.webp";
import normal3 from "./assets/cards/normal-3.webp";
import normal4 from "./assets/cards/normal-4.webp";
import normal5 from "./assets/cards/normal-5.webp";
import normal7 from "./assets/cards/normal-7.webp";

export const SKILL_ART: Record<number, string> = {
  1: skill1,
  2: skill2,
  3: skill3,
  4: skill4,
  5: skill5,
  6: skill6,
  7: skill7,
  8: skill8,
  9: skill9,
  10: skill10,
  11: skill11,
  12: skill12,
  13: skill13,
  14: skill14,
  15: skill15,
  16: skill16,
};

// Six normal cards. 疾风波 (id 6) reuses the wave card's artwork
// (the old 击退波 face, a wind/water crest) — 修复术 and 箭矢齐射
// faces are gone with their cards.
export const NORMAL_ART: Record<number, string> = {
  1: normal1,
  2: normal2,
  3: normal3,
  4: normal4,
  5: normal5,
  6: normal7,
};
