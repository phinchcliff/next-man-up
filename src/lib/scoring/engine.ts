import type {
  Play,
  ScoreSegment,
  ScoringRules,
  SlotAssignment,
  SlotScore,
  StatKey,
  StatLine,
} from "./types";

const YARD_STATS: StatKey[] = ["passYds", "rushYds", "recYds"];

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Adds up one player's stats across the plays that pass `include`. */
export function sumStats(
  plays: Play[],
  playerId: string,
  include: (play: Play) => boolean = () => true,
): StatLine {
  const total: StatLine = {};
  for (const play of plays) {
    const line = play.stats[playerId];
    if (!line || !include(play)) continue;
    for (const [key, value] of Object.entries(line) as [StatKey, number][]) {
      total[key] = (total[key] ?? 0) + value;
    }
  }
  return total;
}

/**
 * Scores one stat line on its own. A partial line (before or after a swap)
 * is scored independently: bonuses and rounding apply to that part only.
 */
export function scoreStatLine(line: StatLine, rules: ScoringRules): number {
  let points = 0;
  for (const [key, value] of Object.entries(line) as [StatKey, number][]) {
    const per = rules.perStat[key] ?? 0;
    if (rules.yardsMode === "perTen" && YARD_STATS.includes(key)) {
      // e.g. 0.1 per yard -> 1 point per full 10 yards (passing: 0.04 -> 1 per 25)
      const yardsPerPoint = per !== 0 ? 1 / Math.abs(per) : Infinity;
      points += Math.sign(per) * Math.floor(value / yardsPerPoint);
    } else {
      points += per * value;
    }
  }
  for (const bonus of rules.bonuses) {
    if ((line[bonus.stat] ?? 0) >= bonus.threshold) points += bonus.points;
  }
  return round2(points);
}

/**
 * Scores one lineup slot for the week.
 * - No swap: the starter's whole game counts.
 * - Swap made at time T: the starter keeps plays before T; the sub earns
 *   only plays at or after T (a sub whose game hasn't started gets it all).
 */
export function scoreSlot(
  assignment: SlotAssignment,
  plays: Play[],
  rules: ScoringRules,
): SlotScore {
  const { slot, starterId, swap } = assignment;
  const segments: ScoreSegment[] = [];

  const starterStats = sumStats(
    plays,
    starterId,
    swap ? (p) => p.wallClock < swap.at : undefined,
  );
  segments.push({
    playerId: starterId,
    role: "starter",
    stats: starterStats,
    points: scoreStatLine(starterStats, rules),
  });

  if (swap) {
    const subStats = sumStats(plays, swap.inPlayerId, (p) => p.wallClock >= swap.at);
    segments.push({
      playerId: swap.inPlayerId,
      role: "sub",
      stats: subStats,
      points: scoreStatLine(subStats, rules),
    });
  }

  return {
    slotId: slot.id,
    total: round2(segments.reduce((sum, s) => sum + s.points, 0)),
    segments,
  };
}

/** Scores a whole lineup; the team total is the sum of its slots. */
export function scoreLineup(
  assignments: SlotAssignment[],
  plays: Play[],
  rules: ScoringRules,
): { total: number; slots: SlotScore[] } {
  const slots = assignments.map((a) => scoreSlot(a, plays, rules));
  return { total: round2(slots.reduce((sum, s) => sum + s.total, 0)), slots };
}
