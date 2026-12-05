import { describe, expect, it } from "vitest";
import { scoreLineup, scoreSlot, scoreStatLine } from "./engine";
import { DEFAULT_PPR_RULES } from "./rules";
import type { Play, ScoringRules, Slot } from "./types";

const RB1: Slot = { id: "RB1", accepts: ["RB"] };
const T = (min: number) => Date.UTC(2026, 11, 6, 18, 0) + min * 60_000; // minutes after kickoff

const plays: Play[] = [
  // Barkley (starter) before he's hurt
  { id: "p1", gameId: "PHI-DAL", wallClock: T(5), period: 1, stats: { barkley: { rushYds: 40, rushTd: 1 } } },
  { id: "p2", gameId: "PHI-DAL", wallClock: T(20), period: 2, stats: { barkley: { rec: 1, recYds: 14 } } },
  // Warren (bench) playing in another game, before and after the swap at T(30)
  { id: "p3", gameId: "PIT-CLE", wallClock: T(25), period: 1, stats: { warren: { rushYds: 21 } } },
  { id: "p4", gameId: "PIT-CLE", wallClock: T(30), period: 1, stats: { warren: { rushYds: 9 } } },
  { id: "p5", gameId: "PIT-CLE", wallClock: T(45), period: 2, stats: { warren: { rec: 2, recYds: 30, recTd: 1 } } },
];

describe("scoreSlot", () => {
  it("counts the starter's whole game when there is no swap", () => {
    const s = scoreSlot({ slot: RB1, starterId: "barkley" }, plays, DEFAULT_PPR_RULES);
    // 40 rush yds (4) + TD (6) + 1 rec (1) + 14 rec yds (1.4)
    expect(s.total).toBe(12.4);
    expect(s.segments).toHaveLength(1);
  });

  it("splits points at the moment of the swap", () => {
    const s = scoreSlot(
      { slot: RB1, starterId: "barkley", swap: { inPlayerId: "warren", at: T(30) } },
      plays,
      DEFAULT_PPR_RULES,
    );
    const [starter, sub] = s.segments;
    expect(starter.points).toBe(12.4); // Barkley keeps everything before the swap
    // Warren: the play at exactly T(30) counts, the T(25) play doesn't.
    // 9 rush yds (0.9) + 2 rec (2) + 30 rec yds (3) + TD (6)
    expect(sub.points).toBe(11.9);
    expect(s.total).toBe(24.3);
  });

  it("drops the starter's plays after the swap (swaps are final)", () => {
    const withLatePlay: Play[] = [
      ...plays,
      { id: "p6", gameId: "PHI-DAL", wallClock: T(60), period: 3, stats: { barkley: { rushTd: 1 } } },
    ];
    const s = scoreSlot(
      { slot: RB1, starterId: "barkley", swap: { inPlayerId: "warren", at: T(30) } },
      withLatePlay,
      DEFAULT_PPR_RULES,
    );
    expect(s.segments[0].points).toBe(12.4);
  });
});

describe("scoreStatLine", () => {
  const rules: ScoringRules = {
    ...DEFAULT_PPR_RULES,
    bonuses: [{ stat: "rushYds", threshold: 100, points: 3 }],
  };

  it("applies bonuses to a partial stat line on its own", () => {
    // 60 yards before + 50 after a swap: neither part reaches 100
    expect(scoreStatLine({ rushYds: 60 }, rules)).toBe(6);
    expect(scoreStatLine({ rushYds: 50 }, rules)).toBe(5);
    expect(scoreStatLine({ rushYds: 110 }, rules)).toBe(14);
  });

  it("supports whole points per 10 yards", () => {
    const perTen: ScoringRules = { ...DEFAULT_PPR_RULES, yardsMode: "perTen" };
    expect(scoreStatLine({ rushYds: 29 }, perTen)).toBe(2);
    expect(scoreStatLine({ passYds: 260 }, perTen)).toBe(10); // 1 per 25
  });

  it("handles negatives", () => {
    expect(scoreStatLine({ passInt: 1, fumblesLost: 1 }, DEFAULT_PPR_RULES)).toBe(-4);
  });
});

describe("scoreLineup", () => {
  it("sums the slots", () => {
    const res = scoreLineup(
      [
        { slot: RB1, starterId: "barkley", swap: { inPlayerId: "warren", at: T(30) } },
        { slot: { id: "FLEX", accepts: ["RB", "WR", "TE"] }, starterId: "nobody" },
      ],
      plays,
      DEFAULT_PPR_RULES,
    );
    expect(res.total).toBe(24.3);
  });
});
