import { useEffect, useState } from 'react';
import type { ErrorPayload, PlayerInfo, PlayerRole, TeamId } from '@bomb-squad/shared';
import { undersizedTeams, unreadyPlayers, lobbyDefuserId, isSessionFacilitator } from '@bomb-squad/shared';
import { useGameStore } from '../store/gameStore.js';
import { selectIsFacilitator } from './selectors.js';
import { useVoiceStore } from '../store/voiceStore.js';
import { getSocket } from '../net/socket.js';
import Button from './Button.js';
import ConfirmButton from './ConfirmButton.js';
import LobbyMicCheck from './LobbyMicCheck.js';
import { isVoiceEnabled } from '../voice/voiceEnabled.js';
import RoundConfigPanel from './RoundConfigPanel.js';
import { buildShareLink } from './shareLink.js';
import CopyLinkButton from './CopyLinkButton.js';
import HowToPlayButton from './HowToPlay.js';
import {
  OPEN_PREPARATION,
  PREP_NEEDS_TEAM,
  PREP_TEAM_TOO_SMALL,
  PREP_WAITING_READY,
  LOBBY_ROTATION_HINT,
  BRING_THEM_IN,
  SHARE_SUB,
  TEAM_ROSTER,
  YOU_TAG,
  HOST_TAG,
  ROLE_FACILITATOR,
  ROLE_DEFUSER,
  ROLE_EXPERT,
  ROLE_SPECTATOR,
  TEAM_A,
  TEAM_B,
  UNASSIGNED,
  REMOVE_PLAYER,
  REMOVE_CONFIRM,
  MARK_READY,
  UNDO_READY,
  READY_INDICATOR,
  NOT_READY_INDICATOR,
  READY_SELF_PROMPT,
  READY_SELF_DONE,
  WAITING_FOR_TEAM,
  SPEAKING,
  MIC_QUIET,
} from './copy.js';

const ROLE_LABELS: Record<PlayerInfo['role'], string> = {
  facilitator: ROLE_FACILITATOR,
  defuser: ROLE_DEFUSER,
  expert: ROLE_EXPERT,
  spectator: ROLE_SPECTATOR,
};

const TEAM_LABELS: Record<TeamId, string> = { A: TEAM_A, B: TEAM_B };

const TEAM_IDS: readonly TeamId[] = ['A', 'B'];

/** Roles a facilitator may assign — the facilitator seat itself is mint-only. */
const ASSIGNABLE_ROLES: readonly PlayerRole[] = ['defuser', 'expert', 'spectator'];

/**
 * Error codes the assignment surface owns. The lobby socket can in principle
 * receive an ERROR from any future flow; the inline banner must only reflect
 * TEAM_ASSIGN rejections, never an unrelated code.
 */
const ASSIGN_ERROR_CODES: ReadonlySet<string> = new Set([
  'INVALID_PAYLOAD',
  'NOT_IN_SESSION',
  'NOT_FACILITATOR',
  'PLAYER_NOT_FOUND',
  'INVALID_ASSIGNMENT',
  'NOT_IN_LOBBY',
  'TEAM_ASSIGN_FAILED',
  // PREPARATION_OPEN rejections (Story 8.3) — emitted from this surface, so
  // its error banner owns them too.
  'CANNOT_OPEN_PREP',
  'PREPARATION_OPEN_FAILED',
  'PLAYERS_NOT_READY',
  // PLAYER_REMOVE rejections (Story 2.7) — facilitator-only control on this surface.
  'INVALID_REMOVAL',
  'PLAYER_REMOVE_FAILED',
  // PLAYER_READY rejection (Story 2.5) — the self-toggle shares this banner.
  'PLAYER_READY_FAILED',
  // ROUND_CONFIGURE rejections (Story 8.1) — the round-config panel emits from
  // this surface (NOT_FACILITATOR / INVALID_PAYLOAD / NOT_IN_SESSION already listed).
  'NOT_IN_CONFIGURABLE_PHASE',
  'ROUND_CONFIGURE_FAILED',
]);

/**
 * Facilitator first, then by name — a stable order across roster broadcasts.
 * Story 9.5: the host is identified by the durable-id FLAG, not the role (once
 * they opt onto a team their role is a play role), so a teamed facilitator still
 * sorts to the top.
 */
function sortRoster(
  players: Record<string, PlayerInfo>,
  facilitatorPlayerId: string | undefined,
): PlayerInfo[] {
  return Object.values(players).sort((a, b) => {
    const aFac = a.playerId === facilitatorPlayerId;
    const bFac = b.playerId === facilitatorPlayerId;
    if (aFac && !bFac) return -1;
    if (bFac && !aFac) return 1;
    return a.displayName.localeCompare(b.displayName);
  });
}

/**
 * Lobby (operator world): roster (name + team + role + "You"), the facilitator's
 * round setup, and a bottom action bar (Ready, Open preparation). The join code
 * sits in the app header (SessionCodeChip); alone, the roster shows the
 * "Bring them in" invite in its place. Renders
 * purely from the last SESSION_STATE snapshot in gameStore; every join and
 * assignment re-broadcasts it, so the roster updates in real time for free.
 *
 * Facilitators additionally get per-row assignment controls (Story 2.4):
 * Team A/B toggle chips and a role select that emit TEAM_ASSIGN. Controls are
 * server-truth-driven — their state derives from the snapshot and the emit's
 * effect arrives via the room broadcast; no optimistic flips.
 *
 * Story 2.5 adds the last lobby pieces: a self-toggle Ready control + per-row
 * ready indicators (PLAYER_READY → SESSION_STATE; every seated player must be ready
 * before the facilitator can open preparation),
 * per-row speaker dots driven by `voiceStore.activeSpeakers` (the LobbyMicCheck
 * affordance joins the shared lobby voice room), and the single-player empty
 * state. Ready/indicators/dots derive purely from snapshots — no optimistic flips.
 */
export default function Lobby() {
  const session = useGameStore((s) => s.session);
  // Reactive self-id (Story 2.7) — updates the moment SESSION_IDENTITY lands, so
  // the "You" tag appears on first join, not only after a refresh.
  const selfId = useGameStore((s) => s.myPlayerId);
  // Speaker presence (Story 2.5) — reactive so a dot lights/clears live. Empty
  // until this client joins the mic check (you can't see speakers in a room you
  // haven't joined); voice-only, never game-authoritative.
  const activeSpeakers = useVoiceStore((s) => s.activeSpeakers);
  // Presentation state only — never Zustand (2.1 rule).
  const [assignError, setAssignError] = useState<string | null>(null);

  // Server rejections (TEAM_ASSIGN has no ack): surface the typed ERROR's
  // human-readable message inline. Landing's listener is unmounted by now —
  // this is the lobby's own error surface. Only assignment-class codes paint
  // the banner; an unrelated ERROR to this socket must not show up here.
  useEffect(() => {
    const socket = getSocket();
    const onError = (payload: ErrorPayload) => {
      if (ASSIGN_ERROR_CODES.has(payload.code)) setAssignError(payload.message);
    };
    socket.on('ERROR', onError);
    return () => {
      socket.off('ERROR', onError);
    };
  }, []);

  if (session === null) return null;

  const link = buildShareLink(window.location.origin, session.joinCode);
  const isFacilitator = selectIsFacilitator(session, selfId); // Story 9.5: flag, not role
  const roster = sortRoster(session.players, session.facilitatorPlayerId);
  const self = selfId !== null ? session.players[selfId] : undefined;

  // Prep can only open once someone can defuse — at least one team must hold a
  // rostered player. Mirrors the server's hasPopulatedTeam guard so the button
  // disables before the emit ever fails (the server stays the authority).
  const hasPopulatedTeam = Object.values(session.teams).some((team) =>
    team.relayOrder.some((id) => session.players[id] !== undefined),
  );
  // Min-team-size gate (Story 8.9 follow-up): a populated team of 1 can't play (a
  // lone Defuser with no Expert). Uses the SAME shared predicate the server gates
  // on. A single-team session is allowed if its one team has ≥2.
  const tooSmallTeams = undersizedTeams(session);
  const waitingOn = unreadyPlayers(session);
  const canOpenPrep = hasPopulatedTeam && tooSmallTeams.length === 0 && waitingOn.length === 0;
  const prepHint = !hasPopulatedTeam
    ? PREP_NEEDS_TEAM
    : tooSmallTeams.length > 0
      ? PREP_TEAM_TOO_SMALL
      : PREP_WAITING_READY(waitingOn.map((p) => p.displayName));

  // Clear any stale rejection on the facilitator's own next action — not on
  // room broadcasts, which fire for any participant's activity (a join would
  // otherwise wipe an unread rejection). A failed assign re-sets it; a silent
  // idempotent no-op leaves a clean slate either way.
  const assign = (playerId: string, teamId: TeamId, role: PlayerRole) => {
    setAssignError(null);
    getSocket().emit('TEAM_ASSIGN', { playerId, teamId, role });
  };

  // Adding a player to a team must not take the Defuser seat from whoever holds it
  // (the server refuses that too). Deciding it here keeps a double-click on a team
  // chip from reading as "add", then "make this one the Defuser".
  const addToTeam = (player: PlayerInfo, teamId: TeamId, role: PlayerRole) => {
    const holder = lobbyDefuserId(session, teamId);
    const seatTaken = holder !== undefined && holder !== player.playerId;
    assign(player.playerId, teamId, role === 'defuser' && seatTaken ? 'expert' : role);
  };

  // Story 2.7: the facilitator removes a player (server re-broadcasts the roster;
  // the removed client receives SESSION_REMOVED and drops to Landing). The
  // secondary confirm is the ConfirmButton's two-step affordance.
  const remove = (playerId: string) => {
    setAssignError(null);
    getSocket().emit('PLAYER_REMOVE', { playerId });
  };

  // Story 2.5: a player toggles their OWN ready (no playerId on the wire — the
  // server resolves the caller). Server-truth-driven: the button's label and
  // aria-pressed derive from the snapshot, never an optimistic flip.
  const toggleReady = (currentIsReady: boolean) => {
    setAssignError(null);
    getSocket().emit('PLAYER_READY', { isReady: !currentIsReady });
  };

  // Story 8.3: the facilitator ends the lobby by opening preparation. Server
  // truth drives the surface change — the SESSION_STATE broadcast flips
  // status to 'preparation' and App.tsx swaps Lobby out; no optimistic flip.
  const openPreparation = () => {
    setAssignError(null);
    getSocket().emit('PREPARATION_OPEN');
  };

  // Layout (playtest 2026-12-22): the join code lives in the app header, and the
  // Ready / Open preparation actions sit in a bar pinned to the bottom of the
  // viewport, so neither depends on how far a long roster or round setup has
  // scrolled. Roster comes first in the DOM (first when stacked on narrow
  // screens); on wide screens row-reverse puts round setup on the left.
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col items-center gap-6 p-8 lg:flex-row-reverse lg:items-start lg:justify-center">
        <section className="w-full min-w-0 max-w-2xl rounded-lg bg-surface-raised p-6 lg:flex-1">
          <div className="mb-4 flex min-h-10 items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold">
              {TEAM_ROSTER}
              {roster.length > 1 && (
                <span className="ml-2 font-mono text-sm font-medium text-ink-muted">{roster.length}</span>
              )}
            </h2>
            {/* Mic check (Story 2.5): a gesture-driven join into the shared lobby
                voice room. Non-blocking — a voice failure never gates the lobby.
                Hidden while the viewer is alone: a solo player has no one to check
                against (review decision 2026-06-15). */}
            <div className="flex items-center gap-3">
              {isVoiceEnabled() && roster.length > 1 && <LobbyMicCheck />}
              {/* The new-player introduction, for every role. Lives in this row so
                  it never pushes the roster or the pinned action bar around. */}
              <HowToPlayButton className="cursor-pointer whitespace-nowrap rounded-md border border-ink-muted px-2.5 py-1 text-sm text-ink-muted transition-colors hover:border-ink-primary hover:text-ink-primary" />
            </div>
          </div>
          {isFacilitator && roster.length > 1 && (
            <p className="mb-3 text-sm text-ink-muted">{LOBBY_ROTATION_HINT}</p>
          )}
          {assignError !== null && (
            <p role="alert" className="mb-3 text-sm text-led-red">
              {assignError}
            </p>
          )}
          {roster.length <= 1 ? (
            // Empty state (AC 3): the viewer is alone. Show the message in place of
            // a lonely one-row roster; the share panel stays so they can invite the
            // team. Count the roster (not "players minus me") — a solo facilitator
            // and a solo joiner both see it. (EXPERIENCE.md §Empty states.) `<= 1`
            // (not `=== 1`) so an unexpected empty-players snapshot can't fall
            // through to a blank roster `<ul>` with no message.
            // Alone in the lobby, the invite IS the next step: show it big here
            // (the header carries the same code for later).
            <div className="rounded-md bg-surface px-6 py-8 text-center">
              <p className="font-display text-lg font-semibold">{BRING_THEM_IN}</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-ink-muted">{SHARE_SUB}</p>
              <p className="my-6 font-mono text-3xl tracking-[0.3em]" data-testid="empty-join-code">
                {session.joinCode}
              </p>
              <div className="mx-auto flex max-w-md items-center gap-3">
                <span className="min-w-0 flex-1 truncate rounded-md border-2 border-ink-muted px-3 py-2.5 text-left font-mono text-sm text-ink-muted">
                  {link}
                </span>
                <CopyLinkButton link={link} />
              </div>
              <p className="mt-6 text-sm text-ink-muted">{WAITING_FOR_TEAM}</p>
            </div>
          ) : (
          <ul className="flex flex-col gap-2" data-testid="roster">
            {roster.map((player) => {
              // Story 9.5: the host is the FLAG-holder (role may now be a play role).
              const isFacilitatorRow = isSessionFacilitator(session, player.playerId);
              // The <select>/chip assign role must be an ASSIGNABLE role; a still-
              // 'facilitator' host row defaults to 'defuser' so opting in emits a
              // valid TEAM_ASSIGN (the server whitelist rejects 'facilitator').
              const rowAssignRole: PlayerRole = ASSIGNABLE_ROLES.includes(player.role)
                ? player.role
                : 'defuser';
              return (
              <li
                key={player.playerId}
                className="flex items-center justify-between gap-4 rounded-md bg-surface px-4 py-2.5"
              >
                <span className="flex items-center gap-2.5 font-semibold">
                  {/* Speaker dot (AC 2): green when this player is transmitting in
                      the mic check, gray otherwise. Name is ALWAYS shown beside it
                      (colorblind floor — never icon-only). Green is the lobby's only
                      sanctioned LED use ("audible"); under reduced motion it's a
                      solid green with no pulse (motion-safe gates the pulse). */}
                  {(() => {
                    const isSpeaking = activeSpeakers.includes(player.playerId);
                    return (
                      <span
                        aria-label={`${player.displayName} ${isSpeaking ? SPEAKING : MIC_QUIET}`}
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          isSpeaking ? 'bg-speaker-active motion-safe:animate-pulse' : 'bg-ink-muted/40'
                        }`}
                      />
                    );
                  })()}
                  {player.displayName}
                  {player.playerId === selfId && (
                    // speaker-self cool blue is reserved for "this is you" — identity,
                    // exactly its sanctioned use (DESIGN.md color reservations).
                    <span className="font-mono text-xs font-medium uppercase tracking-widest text-speaker-self">
                      {YOU_TAG}
                    </span>
                  )}
                  {/* Story 9.5: "Host" chip keyed on the facilitator FLAG (not role) —
                      a teamed facilitator's role reads Defuser/Expert, so this keeps
                      the session owner identifiable. Sits with the name (it says
                      who, not what) to keep the control side of the row short. */}
                  {isFacilitatorRow && (
                    <span className="whitespace-nowrap rounded-full border border-brass px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-widest text-brass">
                      {HOST_TAG}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {!isFacilitator && (!isFacilitatorRow || player.teamId !== undefined) && (
                    // Team badge for non-facilitator views — the facilitator's A/B
                    // chips already show the team, so a badge there only doubled the
                    // row. Neutral ink only (LED colors are reserved semantics).
                    // Hidden for the still-teamless facilitator (on no team yet).
                    <span className="whitespace-nowrap rounded-full border border-ink-muted px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-ink-muted">
                      {player.teamId !== undefined ? TEAM_LABELS[player.teamId] : UNASSIGNED}
                    </span>
                  )}
                  {isFacilitator ? (
                    // Story 9.5: the facilitator manages every row INCLUDING their own —
                    // team chips + role select on the host's row let them opt in and
                    // re-role themselves like any player. Remove is hidden on the host's
                    // own row (the server refuses removing the facilitator anyway, DD4).
                    <>
                      <span
                        className="flex gap-1"
                        role="group"
                        aria-label={`Assign ${player.displayName} to a team`}
                      >
                        {TEAM_IDS.map((teamId) => (
                          <button
                            key={teamId}
                            type="button"
                            aria-pressed={player.teamId === teamId}
                            onClick={() => addToTeam(player, teamId, rowAssignRole)}
                            className={`h-7 w-7 cursor-pointer rounded-md border-2 text-xs font-semibold transition-colors ${
                              player.teamId === teamId
                                ? 'border-brass text-ink-primary'
                                : 'border-ink-muted text-ink-muted hover:text-ink-primary'
                            }`}
                          >
                            {teamId}
                          </button>
                        ))}
                      </span>
                      {/* Role changes need a team on the wire (TeamAssignPayload.teamId
                          is required) — mockup 6 likewise has no role select in the
                          unassigned pool, so it stays disabled until a team is set.
                          Value is sanitised to an ASSIGNABLE role so the still-'facilitator'
                          host row never renders an out-of-list <select> value. */}
                      <select
                        value={rowAssignRole}
                        disabled={player.teamId === undefined}
                        aria-label={`Role for ${player.displayName}`}
                        onChange={(event) => {
                          if (player.teamId !== undefined) {
                            assign(player.playerId, player.teamId, event.target.value as PlayerRole);
                          }
                        }}
                        className="cursor-pointer rounded-md border border-ink-muted bg-surface px-2 py-1 text-sm text-ink-primary disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {ASSIGNABLE_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABELS[role]}
                          </option>
                        ))}
                      </select>
                      {/* Remove (Story 2.7): two-step confirm; server re-validates
                          facilitator authority + rejects self-removal. Hidden on the
                          host's own row (Story 9.5 DD4). */}
                      {!isFacilitatorRow && (
                        <span aria-label={`Remove ${player.displayName}`}>
                          <ConfirmButton
                            label={REMOVE_PLAYER}
                            confirmLabel={REMOVE_CONFIRM}
                            onConfirm={() => remove(player.playerId)}
                            compact
                          />
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="whitespace-nowrap font-mono text-xs uppercase tracking-widest text-ink-muted">
                      {ROLE_LABELS[player.role]}
                    </span>
                  )}
                  {/* Ready status (AC 1) on EVERY row, the viewer's included — a
                      read-only pill, never a control (the toggle lives in the
                      self-ready strip above). Both states render so "not ready"
                      is visible, not just the absence of a tag. Neutral ink and
                      brass, never LED green/red (those are reserved). */}
                  <span
                    data-testid={`ready-${player.playerId}`}
                    className={`whitespace-nowrap rounded-md px-2 py-1 font-mono text-[10px] uppercase tracking-widest ${
                      player.isReady
                        ? 'border border-brass text-ink-primary'
                        : 'border border-dashed border-ink-muted/60 text-ink-muted'
                    }`}
                  >
                    {player.isReady ? `✓ ${READY_INDICATOR}` : NOT_READY_INDICATOR}
                  </span>
                </span>
              </li>
              );
            })}
          </ul>
          )}
        </section>

        {/* Facilitator round-setup (Story 8.1) — self-gated; renders null for
            non-facilitators and once a round is running. */}
        <RoundConfigPanel />
      </div>

      {/* Action bar: pinned to the viewport bottom while the lobby scrolls. */}
      <div
        data-testid="lobby-action-bar"
        className="sticky bottom-0 z-10 border-t border-surface-raised bg-surface/95 px-8 py-4 backdrop-blur"
      >
        <div className="mx-auto flex max-w-[65.5rem] flex-wrap items-center justify-between gap-x-6 gap-y-3">
          {self !== undefined ? (
            // The viewer's ONE ready control (Story 2.5): a full-size button
            // with a sentence beside it. Label + aria-pressed derive from the
            // snapshot (server truth, no optimistic flip).
            <div data-testid="self-ready" className="flex items-center gap-4">
              <Button
                variant={self.isReady ? 'secondary' : 'primary'}
                aria-pressed={self.isReady}
                onClick={() => toggleReady(self.isReady)}
              >
                {self.isReady ? UNDO_READY : MARK_READY}
              </Button>
              <p className="text-sm text-ink-primary">
                {self.isReady ? READY_SELF_DONE : READY_SELF_PROMPT}
              </p>
            </div>
          ) : (
            <span />
          )}
          {isFacilitator && (
            // Two-step confirm: opening prep moves every player off the lobby —
            // major phase change, same affordance grammar as other commits.
            <div className="ml-auto flex items-center gap-4">
              {!canOpenPrep && (
                <p data-testid="prep-hint" className="max-w-sm text-right text-sm text-ink-muted">
                  {prepHint}
                </p>
              )}
              <ConfirmButton
                label={OPEN_PREPARATION}
                onConfirm={openPreparation}
                disabled={!canOpenPrep}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
