import type { Position, Slot } from "./types";

/** In-game statuses as the feed reports them (Sportradar's in_game_status). */
export type InGameStatus =
  | "active"
  | "probable"
  | "questionable"
  | "doubtful"
  | "out"
  | "benched"
  | "unknown";

export interface InjuryStatusEvent {
  playerId: string;
  gameId: string;
  status: InGameStatus;
  /** When the status reached us from the feed, epoch ms. */
  reportedAt: number;
  /** Game period (quarter) when it was reported; 5+ = overtime. */
  period: number;
  /** Why, when the feed says. Only injuries qualify for a sub. */
  reason?: "injury" | "ejection" | "suspension" | "other";
}

export interface GameState {
  id: string;
  status: "scheduled" | "inprogress" | "final";
  /** When each period ended, epoch ms (only for periods that have ended). */
  periodEndedAt: Record<number, number>;
  /** When the game went final, epoch ms. */
  finalAt?: number;
}

export interface SwapConfig {
  /** Statuses that open a swap. Launch: ["out"]; later maybe ["doubtful", "out"]. */
  triggerStatuses: InGameStatus[];
  /** The window always stays open at least this long after the ruling. */
  minWindowMs: number;
}

export const DEFAULT_SWAP_CONFIG: SwapConfig = {
  triggerStatuses: ["out"],
  minWindowMs: 10 * 60 * 1000,
};

export type SwapRefusal =
  | "SLOT_ALREADY_SWAPPED"
  | "STARTER_NOT_RULED_OUT"
  | "NOT_AN_INJURY"
  | "RULED_OUT_AFTER_GAME"
  | "WINDOW_CLOSED"
  | "SUB_ON_IR"
  | "SUB_NOT_ON_BENCH"
  | "POSITION_NOT_ELIGIBLE"
  | "SUB_GAME_FINISHED";

export const SWAP_REFUSAL_MESSAGES: Record<SwapRefusal, string> = {
  SLOT_ALREADY_SWAPPED: "This slot already has a sub this week. Each slot gets one.",
  STARTER_NOT_RULED_OUT: "Your starter hasn't been officially ruled out.",
  NOT_AN_INJURY: "Only injuries qualify. Ejections and suspensions don't.",
  RULED_OUT_AFTER_GAME: "He was ruled out after his game ended, so there's no sub.",
  WINDOW_CLOSED: "The sub window has closed.",
  SUB_ON_IR: "Players on IR can't come in as subs.",
  SUB_NOT_ON_BENCH: "Subs have to come from your bench.",
  POSITION_NOT_ELIGIBLE: "That player can't play this slot.",
  SUB_GAME_FINISHED: "His game is over, so he can't come in.",
};

export interface SwapRequest {
  now: number;
  slot: Slot;
  slotAlreadySwapped: boolean;
  /** The starter's latest in-game status event. */
  starterStatus: InjuryStatusEvent | undefined;
  starterGame: GameState;
  sub: {
    playerId: string;
    position: Position;
    rosterSpot: "bench" | "ir" | "starter";
  };
  subGame: GameState;
}

export type SwapCheck = { ok: true; deadline: number | null } | { ok: false; reason: SwapRefusal };

/**
 * When the sub window closes: the end of the quarter the ruling came in,
 * but never sooner than minWindowMs after the ruling.
 * Returns null while that quarter is still being played (deadline not known yet).
 */
export function swapDeadline(
  status: InjuryStatusEvent,
  game: GameState,
  config: SwapConfig = DEFAULT_SWAP_CONFIG,
): number | null {
  const minimum = status.reportedAt + config.minWindowMs;
  const periodEnd = game.periodEndedAt[status.period];
  if (periodEnd === undefined) return null;
  return Math.max(periodEnd, minimum);
}

/** Checks every injury-sub rule; see claude/injury-sub-rules.md in the project. */
export function checkSwap(req: SwapRequest, config: SwapConfig = DEFAULT_SWAP_CONFIG): SwapCheck {
  const { now, slot, starterStatus, starterGame, sub, subGame } = req;

  if (req.slotAlreadySwapped) return { ok: false, reason: "SLOT_ALREADY_SWAPPED" };

  if (!starterStatus || !config.triggerStatuses.includes(starterStatus.status)) {
    return { ok: false, reason: "STARTER_NOT_RULED_OUT" };
  }
  if (starterStatus.reason && starterStatus.reason !== "injury") {
    return { ok: false, reason: "NOT_AN_INJURY" };
  }
  if (starterGame.finalAt !== undefined && starterStatus.reportedAt >= starterGame.finalAt) {
    return { ok: false, reason: "RULED_OUT_AFTER_GAME" };
  }

  const deadline = swapDeadline(starterStatus, starterGame, config);
  if (deadline !== null && now > deadline) return { ok: false, reason: "WINDOW_CLOSED" };

  if (sub.rosterSpot === "ir") return { ok: false, reason: "SUB_ON_IR" };
  if (sub.rosterSpot !== "bench") return { ok: false, reason: "SUB_NOT_ON_BENCH" };
  if (!slot.accepts.includes(sub.position)) return { ok: false, reason: "POSITION_NOT_ELIGIBLE" };
  if (subGame.status === "final") return { ok: false, reason: "SUB_GAME_FINISHED" };

  return { ok: true, deadline };
}
