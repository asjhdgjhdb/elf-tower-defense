// Per-frame sequence registry (2026-12-14 user ZIPs; atlas trial
// reverted 2026-12-15 at the user's request — the packed 4x4 WebP
// atlases made the game lag on phone, so playback is back to the
// individual frame files). Each card ships 16 keyed-alpha WebP
// frames at native size (1280x720, or 960x540 for moonlight-vines
// — no downscale, no sharpening) under
// assets/seq/<card>/01.webp-16.webp. Playback, deck preload and the
// battle-entry loading gate live in seqFx.ts + Battle.tsx, so a
// first cast still never plays a half-loaded effect. 恶魔齿轮 and
// 圣光锁链 were rolled back to their pre-sequence split-layer art
// (2026-12-15), so their frames are no longer registered or bundled.

import moonlightVines01 from "./assets/seq/moonlight-vines/01.webp";
import moonlightVines02 from "./assets/seq/moonlight-vines/02.webp";
import moonlightVines03 from "./assets/seq/moonlight-vines/03.webp";
import moonlightVines04 from "./assets/seq/moonlight-vines/04.webp";
import moonlightVines05 from "./assets/seq/moonlight-vines/05.webp";
import moonlightVines06 from "./assets/seq/moonlight-vines/06.webp";
import moonlightVines07 from "./assets/seq/moonlight-vines/07.webp";
import moonlightVines08 from "./assets/seq/moonlight-vines/08.webp";
import moonlightVines09 from "./assets/seq/moonlight-vines/09.webp";
import moonlightVines10 from "./assets/seq/moonlight-vines/10.webp";
import moonlightVines11 from "./assets/seq/moonlight-vines/11.webp";
import moonlightVines12 from "./assets/seq/moonlight-vines/12.webp";
import moonlightVines13 from "./assets/seq/moonlight-vines/13.webp";
import moonlightVines14 from "./assets/seq/moonlight-vines/14.webp";
import moonlightVines15 from "./assets/seq/moonlight-vines/15.webp";
import moonlightVines16 from "./assets/seq/moonlight-vines/16.webp";


import timeStasis01 from "./assets/seq/time-stasis/01.webp";
import timeStasis02 from "./assets/seq/time-stasis/02.webp";
import timeStasis03 from "./assets/seq/time-stasis/03.webp";
import timeStasis04 from "./assets/seq/time-stasis/04.webp";
import timeStasis05 from "./assets/seq/time-stasis/05.webp";
import timeStasis06 from "./assets/seq/time-stasis/06.webp";
import timeStasis07 from "./assets/seq/time-stasis/07.webp";
import timeStasis08 from "./assets/seq/time-stasis/08.webp";
import timeStasis09 from "./assets/seq/time-stasis/09.webp";
import timeStasis10 from "./assets/seq/time-stasis/10.webp";
import timeStasis11 from "./assets/seq/time-stasis/11.webp";
import timeStasis12 from "./assets/seq/time-stasis/12.webp";
import timeStasis13 from "./assets/seq/time-stasis/13.webp";
import timeStasis14 from "./assets/seq/time-stasis/14.webp";
import timeStasis15 from "./assets/seq/time-stasis/15.webp";
import timeStasis16 from "./assets/seq/time-stasis/16.webp";

import worldTreeRoots01 from "./assets/seq/world-tree-roots/01.webp";
import worldTreeRoots02 from "./assets/seq/world-tree-roots/02.webp";
import worldTreeRoots03 from "./assets/seq/world-tree-roots/03.webp";
import worldTreeRoots04 from "./assets/seq/world-tree-roots/04.webp";
import worldTreeRoots05 from "./assets/seq/world-tree-roots/05.webp";
import worldTreeRoots06 from "./assets/seq/world-tree-roots/06.webp";
import worldTreeRoots07 from "./assets/seq/world-tree-roots/07.webp";
import worldTreeRoots08 from "./assets/seq/world-tree-roots/08.webp";
import worldTreeRoots09 from "./assets/seq/world-tree-roots/09.webp";
import worldTreeRoots10 from "./assets/seq/world-tree-roots/10.webp";
import worldTreeRoots11 from "./assets/seq/world-tree-roots/11.webp";
import worldTreeRoots12 from "./assets/seq/world-tree-roots/12.webp";
import worldTreeRoots13 from "./assets/seq/world-tree-roots/13.webp";
import worldTreeRoots14 from "./assets/seq/world-tree-roots/14.webp";
import worldTreeRoots15 from "./assets/seq/world-tree-roots/15.webp";
import worldTreeRoots16 from "./assets/seq/world-tree-roots/16.webp";

import lunarEclipse01 from "./assets/seq/lunar-eclipse/01.webp";
import lunarEclipse02 from "./assets/seq/lunar-eclipse/02.webp";
import lunarEclipse03 from "./assets/seq/lunar-eclipse/03.webp";
import lunarEclipse04 from "./assets/seq/lunar-eclipse/04.webp";
import lunarEclipse05 from "./assets/seq/lunar-eclipse/05.webp";
import lunarEclipse06 from "./assets/seq/lunar-eclipse/06.webp";
import lunarEclipse07 from "./assets/seq/lunar-eclipse/07.webp";
import lunarEclipse08 from "./assets/seq/lunar-eclipse/08.webp";
import lunarEclipse09 from "./assets/seq/lunar-eclipse/09.webp";
import lunarEclipse10 from "./assets/seq/lunar-eclipse/10.webp";
import lunarEclipse11 from "./assets/seq/lunar-eclipse/11.webp";
import lunarEclipse12 from "./assets/seq/lunar-eclipse/12.webp";
import lunarEclipse13 from "./assets/seq/lunar-eclipse/13.webp";
import lunarEclipse14 from "./assets/seq/lunar-eclipse/14.webp";
import lunarEclipse15 from "./assets/seq/lunar-eclipse/15.webp";
import lunarEclipse16 from "./assets/seq/lunar-eclipse/16.webp";

import banishGate01 from "./assets/seq/banish-gate/01.webp";
import banishGate02 from "./assets/seq/banish-gate/02.webp";
import banishGate03 from "./assets/seq/banish-gate/03.webp";
import banishGate04 from "./assets/seq/banish-gate/04.webp";
import banishGate05 from "./assets/seq/banish-gate/05.webp";
import banishGate06 from "./assets/seq/banish-gate/06.webp";
import banishGate07 from "./assets/seq/banish-gate/07.webp";
import banishGate08 from "./assets/seq/banish-gate/08.webp";
import banishGate09 from "./assets/seq/banish-gate/09.webp";
import banishGate10 from "./assets/seq/banish-gate/10.webp";
import banishGate11 from "./assets/seq/banish-gate/11.webp";
import banishGate12 from "./assets/seq/banish-gate/12.webp";
import banishGate13 from "./assets/seq/banish-gate/13.webp";
import banishGate14 from "./assets/seq/banish-gate/14.webp";
import banishGate15 from "./assets/seq/banish-gate/15.webp";
import banishGate16 from "./assets/seq/banish-gate/16.webp";

import meteorFall01 from "./assets/seq/meteor-fall/01.webp";
import meteorFall02 from "./assets/seq/meteor-fall/02.webp";
import meteorFall03 from "./assets/seq/meteor-fall/03.webp";
import meteorFall04 from "./assets/seq/meteor-fall/04.webp";
import meteorFall05 from "./assets/seq/meteor-fall/05.webp";
import meteorFall06 from "./assets/seq/meteor-fall/06.webp";
import meteorFall07 from "./assets/seq/meteor-fall/07.webp";
import meteorFall08 from "./assets/seq/meteor-fall/08.webp";
import meteorFall09 from "./assets/seq/meteor-fall/09.webp";
import meteorFall10 from "./assets/seq/meteor-fall/10.webp";
import meteorFall11 from "./assets/seq/meteor-fall/11.webp";
import meteorFall12 from "./assets/seq/meteor-fall/12.webp";
import meteorFall13 from "./assets/seq/meteor-fall/13.webp";
import meteorFall14 from "./assets/seq/meteor-fall/14.webp";
import meteorFall15 from "./assets/seq/meteor-fall/15.webp";
import meteorFall16 from "./assets/seq/meteor-fall/16.webp";

import holyJudgment01 from "./assets/seq/holy-judgment/01.webp";
import holyJudgment02 from "./assets/seq/holy-judgment/02.webp";
import holyJudgment03 from "./assets/seq/holy-judgment/03.webp";
import holyJudgment04 from "./assets/seq/holy-judgment/04.webp";
import holyJudgment05 from "./assets/seq/holy-judgment/05.webp";
import holyJudgment06 from "./assets/seq/holy-judgment/06.webp";
import holyJudgment07 from "./assets/seq/holy-judgment/07.webp";
import holyJudgment08 from "./assets/seq/holy-judgment/08.webp";
import holyJudgment09 from "./assets/seq/holy-judgment/09.webp";
import holyJudgment10 from "./assets/seq/holy-judgment/10.webp";
import holyJudgment11 from "./assets/seq/holy-judgment/11.webp";
import holyJudgment12 from "./assets/seq/holy-judgment/12.webp";
import holyJudgment13 from "./assets/seq/holy-judgment/13.webp";
import holyJudgment14 from "./assets/seq/holy-judgment/14.webp";
import holyJudgment15 from "./assets/seq/holy-judgment/15.webp";
import holyJudgment16 from "./assets/seq/holy-judgment/16.webp";

import eternityArrow01 from "./assets/seq/eternity-arrow/01.webp";
import eternityArrow02 from "./assets/seq/eternity-arrow/02.webp";
import eternityArrow03 from "./assets/seq/eternity-arrow/03.webp";
import eternityArrow04 from "./assets/seq/eternity-arrow/04.webp";
import eternityArrow05 from "./assets/seq/eternity-arrow/05.webp";
import eternityArrow06 from "./assets/seq/eternity-arrow/06.webp";
import eternityArrow07 from "./assets/seq/eternity-arrow/07.webp";
import eternityArrow08 from "./assets/seq/eternity-arrow/08.webp";
import eternityArrow09 from "./assets/seq/eternity-arrow/09.webp";
import eternityArrow10 from "./assets/seq/eternity-arrow/10.webp";
import eternityArrow11 from "./assets/seq/eternity-arrow/11.webp";
import eternityArrow12 from "./assets/seq/eternity-arrow/12.webp";
import eternityArrow13 from "./assets/seq/eternity-arrow/13.webp";
import eternityArrow14 from "./assets/seq/eternity-arrow/14.webp";
import eternityArrow15 from "./assets/seq/eternity-arrow/15.webp";
import eternityArrow16 from "./assets/seq/eternity-arrow/16.webp";

/** Card -> its 16 frame URLs, in playback order. */
export const SEQ_FRAME_URLS: Record<string, string[]> = {
  "moonlight-vines": [moonlightVines01, moonlightVines02, moonlightVines03, moonlightVines04, moonlightVines05, moonlightVines06, moonlightVines07, moonlightVines08, moonlightVines09, moonlightVines10, moonlightVines11, moonlightVines12, moonlightVines13, moonlightVines14, moonlightVines15, moonlightVines16],
  "time-stasis": [timeStasis01, timeStasis02, timeStasis03, timeStasis04, timeStasis05, timeStasis06, timeStasis07, timeStasis08, timeStasis09, timeStasis10, timeStasis11, timeStasis12, timeStasis13, timeStasis14, timeStasis15, timeStasis16],
  "world-tree-roots": [worldTreeRoots01, worldTreeRoots02, worldTreeRoots03, worldTreeRoots04, worldTreeRoots05, worldTreeRoots06, worldTreeRoots07, worldTreeRoots08, worldTreeRoots09, worldTreeRoots10, worldTreeRoots11, worldTreeRoots12, worldTreeRoots13, worldTreeRoots14, worldTreeRoots15, worldTreeRoots16],
  "lunar-eclipse": [lunarEclipse01, lunarEclipse02, lunarEclipse03, lunarEclipse04, lunarEclipse05, lunarEclipse06, lunarEclipse07, lunarEclipse08, lunarEclipse09, lunarEclipse10, lunarEclipse11, lunarEclipse12, lunarEclipse13, lunarEclipse14, lunarEclipse15, lunarEclipse16],
  "banish-gate": [banishGate01, banishGate02, banishGate03, banishGate04, banishGate05, banishGate06, banishGate07, banishGate08, banishGate09, banishGate10, banishGate11, banishGate12, banishGate13, banishGate14, banishGate15, banishGate16],
  "meteor-fall": [meteorFall01, meteorFall02, meteorFall03, meteorFall04, meteorFall05, meteorFall06, meteorFall07, meteorFall08, meteorFall09, meteorFall10, meteorFall11, meteorFall12, meteorFall13, meteorFall14, meteorFall15, meteorFall16],
  "holy-judgment": [holyJudgment01, holyJudgment02, holyJudgment03, holyJudgment04, holyJudgment05, holyJudgment06, holyJudgment07, holyJudgment08, holyJudgment09, holyJudgment10, holyJudgment11, holyJudgment12, holyJudgment13, holyJudgment14, holyJudgment15, holyJudgment16],
  "eternity-arrow": [eternityArrow01, eternityArrow02, eternityArrow03, eternityArrow04, eternityArrow05, eternityArrow06, eternityArrow07, eternityArrow08, eternityArrow09, eternityArrow10, eternityArrow11, eternityArrow12, eternityArrow13, eternityArrow14, eternityArrow15, eternityArrow16],
};
