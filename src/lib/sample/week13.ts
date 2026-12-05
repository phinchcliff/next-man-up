/**
 * Sample data for the demo matchup page until the live feed is wired up.
 * Times are minutes after a 11:00 AM MT kickoff on Sun Dec 6, 2026.
 */
import type { Play, Position, SlotAssignment } from "@/lib/scoring";

const KICKOFF = Date.UTC(2026, 11, 6, 18, 0);
export const at = (min: number) => KICKOFF + min * 60_000;

export interface SamplePlayer {
  id: string;
  name: string;
  position: Position;
  game: string;
  badge?: "OUT" | "Q";
}

export const players: Record<string, SamplePlayer> = {
  hurts: { id: "hurts", name: "Jalen Hurts", position: "QB", game: "PHI vs DAL · Q2 6:12" },
  barkley: { id: "barkley", name: "Saquon Barkley", position: "RB", game: "PHI vs DAL · Q2 6:12", badge: "OUT" },
  swift: { id: "swift", name: "D'Andre Swift", position: "RB", game: "CHI at MIN · Q4" },
  robinson: { id: "robinson", name: "Bijan Robinson", position: "RB", game: "ATL vs NO · Q3" },
  stbrown: { id: "stbrown", name: "Amon-Ra St. Brown", position: "WR", game: "DET vs GB · Final" },
  wilson: { id: "wilson", name: "Garrett Wilson", position: "WR", game: "NYJ at MIA · Sun 2:25 PM" },
  laporta: { id: "laporta", name: "Sam LaPorta", position: "TE", game: "DET vs GB · Final", badge: "Q" },
  cook: { id: "cook", name: "James Cook", position: "RB", game: "BUF vs KC · Q3 9:40" },
};

export const lineup: SlotAssignment[] = [
  { slot: { id: "QB", accepts: ["QB"] }, starterId: "hurts" },
  { slot: { id: "RB1", accepts: ["RB"] }, starterId: "barkley" },
  // Swift was ruled out earlier; Robinson came in at minute 95
  { slot: { id: "RB2", accepts: ["RB"] }, starterId: "swift", swap: { inPlayerId: "robinson", at: at(95) } },
  { slot: { id: "WR1", accepts: ["WR"] }, starterId: "stbrown" },
  { slot: { id: "WR2", accepts: ["WR"] }, starterId: "wilson" },
  { slot: { id: "TE", accepts: ["TE"] }, starterId: "laporta" },
  { slot: { id: "FLEX", accepts: ["RB", "WR", "TE"] }, starterId: "cook" },
];

export const plays: Play[] = [
  { id: "1", gameId: "PHI-DAL", wallClock: at(8), period: 1, stats: { hurts: { passYds: 165, passTd: 1, rushYds: 22 } } },
  { id: "2", gameId: "PHI-DAL", wallClock: at(30), period: 2, stats: { hurts: { rushTd: 1 } } },
  { id: "3", gameId: "PHI-DAL", wallClock: at(12), period: 1, stats: { barkley: { rushYds: 34 } } },
  { id: "4", gameId: "PHI-DAL", wallClock: at(26), period: 2, stats: { barkley: { rec: 2, recYds: 20 } } },
  { id: "5", gameId: "CHI-MIN", wallClock: at(40), period: 2, stats: { swift: { rushYds: 31 } } },
  { id: "6", gameId: "ATL-NO", wallClock: at(80), period: 2, stats: { robinson: { rushYds: 25 } } }, // before the swap: doesn't count
  { id: "7", gameId: "ATL-NO", wallClock: at(100), period: 3, stats: { robinson: { rushYds: 51, rec: 3 } } },
  { id: "8", gameId: "DET-GB", wallClock: at(50), period: 2, stats: { stbrown: { rec: 9, recYds: 119, recTd: 1 } } },
  { id: "9", gameId: "DET-GB", wallClock: at(55), period: 2, stats: { laporta: { rec: 3, recYds: 33 } } },
  { id: "10", gameId: "BUF-KC", wallClock: at(70), period: 2, stats: { cook: { rushYds: 68, rec: 3 } } },
];

export const opponent = { name: "Sunday Scaries", record: "7–5 · 5th place", score: 91.2, projected: 109.3 };
export const me = { name: "Gridiron Kings", record: "8–4 · 3rd place", projected: 118.6 };
export const league = { name: "The Dirty Dozen", week: 13 };
export const subAlert = {
  playerName: "Saquon Barkley",
  injury: "an ankle injury",
  timeLeft: "6:12 left in Q2",
  position: "RB",
};
