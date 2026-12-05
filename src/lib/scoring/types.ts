/**
 * Core types for scoring and injury subs.
 * Times are epoch milliseconds (UTC) taken from the data feed's real-world
 * play timestamps ("wall clock"), never from when our server received them.
 */

export type Position = "QB" | "RB" | "WR" | "TE" | "K" | "DEF";

/** A lineup slot and the positions it accepts (FLEX accepts several). */
export interface Slot {
  id: string; // e.g. "RB1", "FLEX"
  accepts: Position[];
}

export type StatKey =
  | "passYds"
  | "passTd"
  | "passInt"
  | "rushYds"
  | "rushTd"
  | "rec"
  | "recYds"
  | "recTd"
  | "fumblesLost"
  | "twoPt"
  | "xpMade"
  | "fg0_39"
  | "fg40_49"
  | "fg50Plus";

export type StatLine = Partial<Record<StatKey, number>>;

/** One play from the feed, with the stats each player earned on it. */
export interface Play {
  id: string;
  gameId: string;
  /** Real-world time the play happened (feed's wall_clock), epoch ms. */
  wallClock: number;
  period: number;
  stats: Record<string, StatLine>; // playerId -> stats on this play
}

export interface Bonus {
  stat: StatKey;
  threshold: number; // awarded when the (partial) line reaches this
  points: number;
}

export interface ScoringRules {
  perStat: Partial<Record<StatKey, number>>;
  bonuses: Bonus[];
  /**
   * "fractional": 0.1 per rushing yard etc.
   * "perTen": whole points per full 10 yards (25 yards -> 2 points).
   */
  yardsMode: "fractional" | "perTen";
}

/** A slot's lineup for one week: its starter and, if made, its one swap. */
export interface SlotAssignment {
  slot: Slot;
  starterId: string;
  swap?: {
    inPlayerId: string;
    /** When the manager confirmed the swap, epoch ms. */
    at: number;
  };
}

export interface ScoreSegment {
  playerId: string;
  role: "starter" | "sub";
  stats: StatLine;
  points: number;
}

export interface SlotScore {
  slotId: string;
  total: number;
  segments: ScoreSegment[];
}
