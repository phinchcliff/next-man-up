# Next Man Up

Fantasy football for The Dirty Dozen, with one twist: when a starter is officially ruled out mid-game, you can sub in a player from your bench. The starter keeps the points he scored; the sub scores from the moment you swap.

Built with Next.js (App Router, TypeScript) and Supabase. Mobile-first, installable as a PWA.

## What's here

| Path | What it is |
|---|---|
| `src/lib/scoring/` | The scoring engine and injury-sub rules. Pure TypeScript, no database or UI. **Start here.** |
| `src/lib/scoring/*.test.ts` | Tests for the engine and every sub rule (`npm test`). |
| `supabase/migrations/` | Database schema: leagues, teams, rosters, lineups, swaps, draft picks, NFL games/plays/stats, injury statuses, plus security rules. |
| `src/lib/supabase/` | Supabase clients for the browser and the server. |
| `src/styles/tokens.css` | Colors, spacing and sizes from the Next Man Up design system (light and dark). |
| `src/app/page.tsx` | Demo live matchup screen. Scores are calculated by the real engine from sample plays in `src/lib/sample/`. |
| `src/app/manifest.ts`, `public/icon-*.png` | PWA manifest and placeholder icons. |

## Run it

```bash
npm install
npm test          # scoring engine + sub rules
npm run dev       # http://localhost:3000
```

The demo page works without Supabase.

## Set up Supabase

1. Create a project at supabase.com.
2. Copy `.env.example` to `.env.local` and fill in the URL and keys from **Project Settings → API**.
3. Apply the schema, either:
   - with the Supabase CLI: `npx supabase link --project-ref YOUR-REF` then `npx supabase db push`, or
   - by pasting `supabase/migrations/20261205000000_init.sql` into the SQL editor and running it.

Never put `SUPABASE_SERVICE_ROLE_KEY` in anything that runs in the browser.

## Create the repo

```bash
git add -A
git commit -m "Next Man Up starter"
git remote add origin git@github.com:YOUR-ACCOUNT/next-man-up.git
git push -u origin main
```

## How the sub rule is enforced

All in `src/lib/scoring/`, matching `injury-sub-rules.md` in the Claude project:

- **Trigger:** only the statuses in the league's `subTriggerStatuses` (launch: `out`; `doubtful` can be switched on later). Ejections and suspensions don't qualify.
- **Window:** until the end of the quarter the ruling arrived in, never less than 10 minutes. Ruled out after the game ended: no sub.
- **Who can come in:** bench players only (never IR), same position (FLEX takes RB/WR/TE), whose game isn't over.
- **One swap per slot**, and swaps are final (the database rejects edits and deletes).
- **Scoring split:** each play has the real-world time it happened (`wall_clock` from the feed). Plays before the swap go to the starter, plays at or after it go to the sub. Each part is scored on its own, so a 100-yard bonus needs 100 yards on one side of the swap.

## Not built yet

- Sign-in screens and session refresh (`src/proxy.ts`, Supabase's Next.js guide)
- Server actions that write swaps and draft picks (call `checkSwap()` first, insert with the service role)
- The stats worker: a small always-on process that holds the data feed's push connection and writes `plays`, `play_stats`, `injury_status_events` and game period end times. Serverless hosting can't hold that connection.
- Real-time subscriptions on phones (the tables are already published)
- Service worker for push notifications ("Barkley is out — pick a sub")
- The remaining screens from the mockups: pick a sub, my team, draft room, desktop layouts
- Kicker distance buckets and team defense scoring in the engine
