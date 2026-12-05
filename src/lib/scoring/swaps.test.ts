import { describe, expect, it } from "vitest";
import { checkSwap, swapDeadline, type GameState, type SwapRequest } from "./swaps";

const MIN = 60_000;
const KICKOFF = Date.UTC(2026, 11, 6, 18, 0);
const at = (m: number) => KICKOFF + m * MIN;

const liveGame = (over: Partial<GameState> = {}): GameState => ({
  id: "PHI-DAL",
  status: "inprogress",
  periodEndedAt: {},
  ...over,
});

const base = (over: Partial<SwapRequest> = {}): SwapRequest => ({
  now: at(40),
  slot: { id: "RB1", accepts: ["RB"] },
  slotAlreadySwapped: false,
  starterStatus: { playerId: "barkley", gameId: "PHI-DAL", status: "out", reportedAt: at(35), period: 2, reason: "injury" },
  starterGame: liveGame(),
  sub: { playerId: "warren", position: "RB", rosterSpot: "bench" },
  subGame: liveGame({ id: "PIT-CLE" }),
  ...over,
});

describe("checkSwap", () => {
  it("allows a valid swap while the quarter is still going", () => {
    expect(checkSwap(base())).toEqual({ ok: true, deadline: null });
  });

  it("requires an official Out", () => {
    const req = base({ starterStatus: { ...base().starterStatus!, status: "questionable" } });
    expect(checkSwap(req)).toEqual({ ok: false, reason: "STARTER_NOT_RULED_OUT" });
  });

  it("can be configured to also accept Doubtful", () => {
    const req = base({ starterStatus: { ...base().starterStatus!, status: "doubtful" } });
    expect(checkSwap(req, { triggerStatuses: ["doubtful", "out"], minWindowMs: 10 * MIN }).ok).toBe(true);
  });

  it("refuses ejections", () => {
    const req = base({ starterStatus: { ...base().starterStatus!, reason: "ejection" } });
    expect(checkSwap(req)).toEqual({ ok: false, reason: "NOT_AN_INJURY" });
  });

  it("allows one swap per slot", () => {
    expect(checkSwap(base({ slotAlreadySwapped: true }))).toEqual({ ok: false, reason: "SLOT_ALREADY_SWAPPED" });
  });

  it("closes at the end of the quarter of the ruling", () => {
    const starterGame = liveGame({ periodEndedAt: { 2: at(60) } });
    expect(checkSwap(base({ starterGame, now: at(59) })).ok).toBe(true);
    expect(checkSwap(base({ starterGame, now: at(61) }))).toEqual({ ok: false, reason: "WINDOW_CLOSED" });
  });

  it("always leaves at least 10 minutes after the ruling", () => {
    // Ruled out 1 minute before the quarter ended
    const starterGame = liveGame({ periodEndedAt: { 2: at(36) } });
    expect(checkSwap(base({ starterGame, now: at(44) })).ok).toBe(true);
    expect(checkSwap(base({ starterGame, now: at(46) }))).toEqual({ ok: false, reason: "WINDOW_CLOSED" });
    expect(swapDeadline(base().starterStatus!, starterGame)).toBe(at(45));
  });

  it("gives no sub when ruled out after the game ended", () => {
    const starterGame = liveGame({ status: "final", finalAt: at(30) });
    expect(checkSwap(base({ starterGame }))).toEqual({ ok: false, reason: "RULED_OUT_AFTER_GAME" });
  });

  it("only takes bench players, never IR", () => {
    expect(checkSwap(base({ sub: { playerId: "cmc", position: "RB", rosterSpot: "ir" } }))).toEqual({ ok: false, reason: "SUB_ON_IR" });
    expect(checkSwap(base({ sub: { playerId: "cook", position: "RB", rosterSpot: "starter" } }))).toEqual({ ok: false, reason: "SUB_NOT_ON_BENCH" });
  });

  it("requires the same position, except FLEX", () => {
    const wr = { playerId: "jsn", position: "WR" as const, rosterSpot: "bench" as const };
    expect(checkSwap(base({ sub: wr }))).toEqual({ ok: false, reason: "POSITION_NOT_ELIGIBLE" });
    expect(checkSwap(base({ sub: wr, slot: { id: "FLEX", accepts: ["RB", "WR", "TE"] } })).ok).toBe(true);
  });

  it("won't bring in a player whose game is over", () => {
    expect(checkSwap(base({ subGame: liveGame({ id: "TEN-HOU", status: "final", finalAt: at(20) }) }))).toEqual({
      ok: false,
      reason: "SUB_GAME_FINISHED",
    });
  });
});
