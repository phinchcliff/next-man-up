import type { ScoringRules } from "./types";

/** Standard full-PPR scoring. Leagues will be able to override any value. */
export const DEFAULT_PPR_RULES: ScoringRules = {
  perStat: {
    passYds: 0.04,
    passTd: 4,
    passInt: -2,
    rushYds: 0.1,
    rushTd: 6,
    rec: 1,
    recYds: 0.1,
    recTd: 6,
    fumblesLost: -2,
    twoPt: 2,
    xpMade: 1,
    fg0_39: 3,
    fg40_49: 4,
    fg50Plus: 5,
  },
  bonuses: [],
  yardsMode: "fractional",
};
