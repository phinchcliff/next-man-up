import { DEFAULT_PPR_RULES, scoreLineup } from "@/lib/scoring";
import { league, lineup, me, opponent, players, plays, subAlert } from "@/lib/sample/week13";
import s from "./matchup.module.css";

const fmt = (n: number) => n.toFixed(1);

/**
 * Live matchup (demo). Scores come from the real scoring engine run over
 * sample plays; swap the sample module for Supabase queries when data is live.
 */
export default function MatchupPage() {
  const { total, slots } = scoreLineup(lineup, plays, DEFAULT_PPR_RULES);

  return (
    <main className={s.page}>
      <header className={s.board}>
        <div className={s.boardTop}>
          <div>
            <div className={s.boardMuted}>{league.name}</div>
            <h1 className={s.boardTitle}>Week {league.week} matchup</h1>
          </div>
        </div>
        <div className={s.teams}>
          <div className={s.team}>
            <span className={s.you}>YOU</span>
            <span className={s.teamName}>{me.name}</span>
            <span className={s.boardMuted}>{me.record}</span>
            <span className={s.score}>{fmt(total)}</span>
            <span className={`${s.boardMuted} ${s.proj}`}>
              Proj <b className="num">{fmt(me.projected)}</b>
            </span>
          </div>
          <div className={`${s.team} ${s.teamRight}`}>
            <span className={s.spacer} />
            <span className={s.teamName}>{opponent.name}</span>
            <span className={s.boardMuted}>{opponent.record}</span>
            <span className={s.score}>{fmt(opponent.score)}</span>
            <span className={`${s.boardMuted} ${s.proj}`}>
              Proj <b className="num">{fmt(opponent.projected)}</b>
            </span>
          </div>
        </div>
      </header>

      <section role="alert" className={s.alert}>
        <div className={s.alertTop}>
          <span className={s.alertKicker}>STARTER OUT</span>
          <span className={s.alertTime}>{subAlert.timeLeft}</span>
        </div>
        <h2 className={s.alertTitle}>{subAlert.playerName} is out</h2>
        <p className={s.alertBody}>
          Ruled out with {subAlert.injury}. He keeps the points he&apos;s scored. Pick a bench {subAlert.position} before the
          quarter ends; your sub scores from the moment you swap.
        </p>
        <button type="button" className={s.primaryButton}>
          Pick a sub
        </button>
      </section>

      <section className={s.card} aria-labelledby="starters">
        <div className={s.cardHead}>
          <h2 id="starters" className={s.cardTitle}>
            Your starters
          </h2>
          <span className="muted">Pts</span>
        </div>
        {slots.map((slot) => {
          const assignment = lineup.find((a) => a.slot.id === slot.slotId)!;
          const current = players[assignment.swap?.inPlayerId ?? assignment.starterId];
          const split = slot.segments.length > 1 ? slot.segments : null;
          return (
            <div key={slot.slotId} className={s.row}>
              <span className={s.pos}>{slot.slotId.replace(/\d$/, "")}</span>
              <div className={s.who}>
                <span className={s.name}>
                  {current.name}
                  {current.badge === "OUT" && <span className={`${s.badge} ${s.badgeOut}`}>OUT</span>}
                  {current.badge === "Q" && <span className={`${s.badge} ${s.badgeQ}`}>Q</span>}
                  {split && <span className={`${s.badge} ${s.badgeSub}`}>Subbed in</span>}
                </span>
                <span className={`${s.meta} num`}>
                  {split
                    ? `${players[split[0].playerId].name.split(" ").pop()} ${fmt(split[0].points)} → ${current.name
                        .split(" ")
                        .pop()} ${fmt(split[1].points)}`
                    : current.game}
                </span>
              </div>
              <span className={s.pts}>{fmt(slot.total)}</span>
            </div>
          );
        })}
      </section>
    </main>
  );
}
