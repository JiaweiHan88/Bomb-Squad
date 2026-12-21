import type { SessionState } from '../types/index.js';

/**
 * Identifier of the CURRENT GAME within a session. One lobby can play several
 * games back to back (`SESSION_RESTART`) while `sessionId` — and with it the join
 * code, sockets, voice rooms and reattach tokens — stays the same, and
 * `roundNumber` restarts from 0 each game. Anything that must be unique PER GAME
 * therefore keys on this, never on the bare `sessionId`:
 *  - the bomb/chapter seed chain (else game 2 replays game 1's exact bombs);
 *  - the Postgres archive row (its `session_id` primary key is
 *    `ON CONFLICT DO NOTHING`, so a reused id would silently drop game 2's result).
 *
 * The first game's id IS the `sessionId`, so existing seeds and archive rows are
 * unchanged. '#' appears in neither a session UUID nor the seed chain's ':' format.
 */
export function gameScopeId(session: Pick<SessionState, 'sessionId' | 'gameNumber'>): string {
  const gameNumber = session.gameNumber ?? 1;
  return gameNumber <= 1 ? session.sessionId : `${session.sessionId}#${gameNumber}`;
}
