import { useEffect } from 'react';
import { createSocket } from './net/socket.js';
import { bindServerEvents } from './net/bindServerEvents.js';
import { applyAuthFromIdentity, getIdentity } from './net/identity.js';
import { createProductionModuleDispatch } from './net/productionDispatch.js';
import { setModuleActionDispatch } from './modules/dispatch.js';
import { useGameStore } from './store/gameStore.js';
import {
  ActiveRound,
  AppShell,
  Landing,
  Lobby,
  LoadingScreen,
  PlatformGate,
  Preparation,
  Scoreboard,
  FinalScoreboard,
} from './ui/index.js';
import { CONNECTING } from './ui/copy.js';
import DevBombHarness from './scenes/DevBombHarness.js';
import SandboxHarness from './sandbox/SandboxHarness.js';
import DevManualHarness from './manual/DevManualHarness.js';
import DevSoundHarness from './audio/DevSoundHarness.js';
import DevShowcaseHarness from './scenes/DevShowcaseHarness.js';
import DevIntroHarness from './ui/DevIntroHarness.js';
import { installDetonationWatch, useDetonationPhase } from './scenes/detonation.js';
import { installUiSounds } from './audio/installUiSounds.js';
import SoundControl from './ui/SoundControl.js';
import FacilitatorMenu from './ui/FacilitatorMenu.js';
import SessionCodeChip from './ui/SessionCodeChip.js';
import SeatReclaim from './ui/SeatReclaim.js';
import { registerE2eStateHook } from './scenes/E2eSceneHook.js';

// e2e state hook (TD-6) — dev builds only; registration, not logic. Canvas-
// independent so Playwright waits can read session status across surface swaps.
if (import.meta.env.DEV) registerE2eStateHook();

// Stamp the moment the bomb goes off (presentation state; scenes/detonation.ts).
installDetonationWatch();

// Production builds are served through Caddy, which proxies /socket.io/* to
// the game server — same-origin works on any domain without baking a URL into
// the image. Host-run dev serves client (5173) and server (3001) separately,
// so dev keeps the explicit localhost default.
// `||` (not `??`) so an empty VITE_SERVER_URL= line in .env also falls back.
const SERVER_URL =
  import.meta.env.VITE_SERVER_URL ||
  (import.meta.env.DEV ? 'http://localhost:3001' : window.location.origin);

export default function App() {
  const connection = useGameStore((s) => s.connection);
  const session = useGameStore((s) => s.session);

  useEffect(() => {
    // StrictMode double-invokes this effect in dev — autoConnect:false + explicit
    // connect/disconnect makes the lifecycle idempotent.
    useGameStore.getState().setConnection('connecting');
    const socket = createSocket(SERVER_URL);
    const unbind = bindServerEvents(socket);
    // Story 2.7: replay a stored reattach token via the handshake auth so a
    // refresh re-attaches to the same player record (set BEFORE connect). Seed
    // the reactive self-id from storage so the "You" tag is correct on the very
    // first render after a refresh (before SESSION_IDENTITY re-arrives).
    applyAuthFromIdentity(socket);
    useGameStore.getState().setMyPlayerId(getIdentity()?.playerId ?? null);
    socket.connect();

    // Production module-action backend (Story 4.7): DefuserView dispatches become
    // MODULE_INTERACT emits the server reduces/broadcasts. NEVER on /dev/sandbox —
    // that route installs its own LOCAL reducer backend (SandboxHarness) and must
    // not be overwritten. Resets to null on teardown (symmetry with unbind) so a
    // stale socket can't be emitted into after disconnect.
    const onSandboxRoute =
      window.location.pathname === '/dev/sandbox' || window.location.pathname === '/dev/showcase';
    if (!onSandboxRoute) setModuleActionDispatch(createProductionModuleDispatch());

    return () => {
      // unbind() removes the 'disconnect' listener before disconnect() fires it,
      // so reflect the teardown in the store explicitly.
      unbind();
      if (!onSandboxRoute) setModuleActionDispatch(null);
      socket.disconnect();
      useGameStore.getState().setConnection('disconnected');
    };
  }, []);

  // Sound effects (Story 10.1). Not on the audition page, which runs its own
  // player and must not have every Play button tap over the sound it plays.
  useEffect(
    () => (window.location.pathname === '/dev/sounds' ? undefined : installUiSounds()),
    [],
  );

  // Dev harness for the bomb scene (Story 4.1) — no router exists yet; the
  // real round flow mounts the scene from session state in later stories.
  // Known gap: `vite preview` has no SPA fallback, so this 404s in the prod
  // container (deferred-work.md) — acceptable for a dev-mode harness.
  const isBombDevRoute =
    window.location.pathname === '/dev/bomb' &&
    (import.meta.env.DEV || connection === 'connected');

  // Module sandbox (Story 5.1) — same dev-route pattern and the same known
  // `vite preview` SPA-fallback gap as /dev/bomb (deferred-work.md).
  const isSandboxDevRoute =
    window.location.pathname === '/dev/sandbox' &&
    (import.meta.env.DEV || connection === 'connected');

  // Dev harness for the manual viewer (Story 5.2) — same pattern, same known
  // vite-preview SPA-fallback gap as /dev/bomb.
  const isManualDevRoute =
    window.location.pathname === '/dev/manual' &&
    (import.meta.env.DEV || connection === 'connected');

  // Sound audition page (Story 10.1) — same pattern, same known gap.
  const isSoundsDevRoute =
    window.location.pathname === '/dev/sounds' &&
    (import.meta.env.DEV || connection === 'connected');

  // Whole-bomb showcase (every module on the production scene, local reducers
  // like the sandbox) — same pattern, same known gap.
  const isShowcaseDevRoute =
    window.location.pathname === '/dev/showcase' &&
    (import.meta.env.DEV || connection === 'connected');

  // The new-player introduction on its own, for review — same pattern, same gap.
  const isIntroDevRoute =
    window.location.pathname === '/dev/intro' &&
    (import.meta.env.DEV || connection === 'connected');

  // The server enters 'between-rounds' in the same tick it announces an
  // explosion. Keep the round surface up while the blast plays, then let the
  // scoreboard in (scenes/detonation.ts).
  const blast = useDetonationPhase();
  const holdingForBlast = blast === 'blast' || blast === 'aftermath';

  // Precedence: platform gate → loading screen → app shell.
  return (
    <PlatformGate>
      {isSandboxDevRoute ? (
        <SandboxHarness />
      ) : isShowcaseDevRoute ? (
        <DevShowcaseHarness />
      ) : isBombDevRoute ? (
        <DevBombHarness />
      ) : isManualDevRoute ? (
        <DevManualHarness />
      ) : isSoundsDevRoute ? (
        <DevSoundHarness />
      ) : isIntroDevRoute ? (
        <DevIntroHarness />
      ) : connection !== 'connected' ? (
        <LoadingScreen status={CONNECTING} />
      ) : (
        <AppShell
          header={
            <div className="flex items-center justify-between gap-6">
              <div className="flex items-center gap-8">
                <h1 className="font-display text-lg font-semibold">Bomb Squad</h1>
                <SessionCodeChip />
              </div>
              <div className="flex items-center gap-4">
                <FacilitatorMenu />
                <SoundControl />
              </div>
            </div>
          }
        >
          {/* Surface derives from the server snapshot — no router, no URL state.
              'ended' shows the final scoreboard (Story 8.10). */}
          {session === null ? (
            <Landing />
          ) : session.status === 'preparation' ? (
            <Preparation />
          ) : session.status === 'active' || (session.status === 'between-rounds' && holdingForBlast) ? (
            <ActiveRound />
          ) : session.status === 'between-rounds' ? (
            <Scoreboard />
          ) : session.status === 'ended' ? (
            <FinalScoreboard />
          ) : (
            <Lobby />
          )}
          {/* Seat reclaim: fixed-position, over whichever surface is up — a
              rejoin request can arrive in any phase (and on Landing, for the joiner). */}
          <SeatReclaim />
        </AppShell>
      )}
    </PlatformGate>
  );
}
