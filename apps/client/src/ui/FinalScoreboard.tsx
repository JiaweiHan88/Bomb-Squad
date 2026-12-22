import { useEffect, useState } from 'react';
import type { ErrorPayload, TeamId } from '@bomb-squad/shared';
import { buildFinalScoreboard } from '@bomb-squad/shared';
import { useGameStore } from '../store/gameStore.js';
import { getSocket } from '../net/socket.js';
import { formatTimerDisplay } from '../scenes/timerLcd.js';
import ConfirmButton from './ConfirmButton.js';
import RoundOutcomeMark from './RoundOutcomeMark.js';
import RoundModuleTally from './RoundModuleTally.js';
import { selectIsFacilitator } from './selectors.js';
import {
  FINAL_EYEBROW,
  FINAL_HEADING,
  FINAL_WINNER,
  FINAL_DRAW,
  FINAL_COMPLETE,
  FINAL_WINNER_BADGE,
  NEW_GAME,
  NEW_GAME_HINT,
  NEW_GAME_WAITING,
  FINAL_ENDED_EARLY,
  SCOREBOARD_TOTAL,
  SCOREBOARD_ROUND_LABEL,
  TEAM_A,
  TEAM_B,
} from './copy.js';

const TEAM_LABELS: Record<TeamId, string> = { A: TEAM_A, B: TEAM_B };

/** SESSION_RESTART rejections this surface owns. */
const RESTART_ERROR_CODES: ReadonlySet<string> = new Set([
  'NOT_IN_SESSION',
  'NOT_FACILITATOR',
  'SESSION_NOT_ENDED',
  'SESSION_RESTART_FAILED',
]);

/**
 * Final scoreboard (Story 8.10). Shown to ALL roles once the session reaches
 * `status === 'ended'` (the Facilitator's SESSION_END archived the run). Distinct
 * from the between-rounds preview: this is AUTHORITATIVE — the winner headline reads
 * "wins"/"final", and each round carries its defused ✓ / detonated ✗ outcome.
 *
 * Derived from the SHARED `buildFinalScoreboard(session)` so the client winner can
 * never drift from the server's archived winner. Plain DOM (HUD overlay, no R3F).
 *
 * The Facilitator can start a new game from here (SESSION_RESTART); the server's
 * SESSION_STATE broadcast then moves everyone back to the lobby.
 */
export default function FinalScoreboard() {
  const session = useGameStore((s) => s.session);
  const selfId = useGameStore((s) => s.myPlayerId);
  const [restartError, setRestartError] = useState<string | null>(null);

  // SESSION_RESTART has no ack — rejections arrive as typed ERRORs.
  useEffect(() => {
    const socket = getSocket();
    const onError = (payload: ErrorPayload) => {
      if (RESTART_ERROR_CODES.has(payload.code)) setRestartError(payload.message);
    };
    socket.on('ERROR', onError);
    return () => {
      socket.off('ERROR', onError);
    };
  }, []);

  if (session === null) return null;

  const restart = () => {
    setRestartError(null);
    getSocket().emit('SESSION_RESTART');
  };

  const final = buildFinalScoreboard(session);

  const headline =
    final.winnerTeamId !== undefined
      ? FINAL_WINNER(TEAM_LABELS[final.winnerTeamId])
      : final.isDraw
        ? FINAL_DRAW
        : FINAL_COMPLETE;

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center p-8">
      <p className="mb-2 font-mono text-xs uppercase tracking-[0.34em] text-brass">{FINAL_EYEBROW}</p>
      <h2 className="mb-2 font-display text-3xl font-bold">{FINAL_HEADING}</h2>
      {/* Winner headline — the display font (UX-DR: "display headline font"). */}
      <p
        data-testid="final-headline"
        className={`font-display text-4xl font-bold text-brass ${session.endedEarly === true ? 'mb-3' : 'mb-8'}`}
      >
        {headline}
      </p>
      {session.endedEarly === true && (
        <p data-testid="final-ended-early" className="mb-8 max-w-xl text-center text-sm text-ink-muted">
          {FINAL_ENDED_EARLY(final.matchedRounds)}
        </p>
      )}

      <div className="grid w-full max-w-3xl gap-4 sm:grid-cols-2" data-testid="final-teams">
        {final.teams.map((team) => {
          const isWinner = team.teamId === final.winnerTeamId;
          return (
            <section
              key={team.teamId}
              data-testid={`final-team-${team.teamId}`}
              className={`rounded-lg bg-surface-raised p-6 ${isWinner ? 'ring-1 ring-brass' : ''}`}
            >
              <header className="mb-4 flex items-center justify-between">
                <span className="font-display text-xl font-bold">{TEAM_LABELS[team.teamId]}</span>
                {isWinner && (
                  <span
                    data-testid={`final-winner-${team.teamId}`}
                    className="rounded-full border border-brass px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-brass"
                  >
                    {FINAL_WINNER_BADGE}
                  </span>
                )}
              </header>

              <ol className="mb-4 flex flex-col gap-1.5">
                {team.rounds.map((round, i) => (
                  <li
                    key={i}
                    data-testid={`final-round-${team.teamId}-${i}`}
                    className="flex items-center justify-between text-sm text-ink-muted"
                  >
                    <span className="flex items-center gap-2 font-mono uppercase tracking-wide">
                      <RoundOutcomeMark outcome={round.outcome} />
                      {SCOREBOARD_ROUND_LABEL} {i + 1}
                    </span>
                    <span className="flex items-center gap-4">
                      <RoundModuleTally tally={round.modules} />
                      <span className="font-mono tabular-nums text-ink-primary">
                        {formatTimerDisplay(round.elapsedMs)}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>

              <div className="flex items-center justify-between border-t border-ink-muted/20 pt-3">
                <span className="font-mono text-xs uppercase tracking-widest text-ink-muted">
                  {SCOREBOARD_TOTAL}
                </span>
                <span className="font-mono text-lg font-bold tabular-nums">
                  {formatTimerDisplay(team.cumulativeTimeMs)}
                </span>
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-8 flex flex-col items-center gap-3">
        {restartError !== null && (
          <p role="alert" className="text-sm text-led-red">
            {restartError}
          </p>
        )}
        {selectIsFacilitator(session, selfId) ? (
          <>
            {/* Two-step: this takes the results off everyone's screen. */}
            <ConfirmButton label={NEW_GAME} onConfirm={restart} />
            <p className="text-sm text-ink-muted">{NEW_GAME_HINT}</p>
          </>
        ) : (
          <p className="text-sm text-ink-muted">{NEW_GAME_WAITING}</p>
        )}
      </div>
    </div>
  );
}
