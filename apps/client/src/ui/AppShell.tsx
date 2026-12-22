import type { ReactNode } from 'react';

interface AppShellProps {
  /** Optional operator-world header content (title bar / nav). */
  header?: ReactNode;
  children: ReactNode;
}

/**
 * Operator-world (non-diegetic) frame for landing / lobby / dashboard surfaces.
 *
 * Uses ONLY the operator palette (surface + cream ink, body font). Bomb-world
 * tokens (bakelite / brass / led-* / timer-*) are reserved for the R3F chassis
 * and HUD in Epic 4 — never use them here (DESIGN.md "Don'ts").
 *
 * Thin layout primitive: a full-viewport column with an optional header slot.
 *
 * Two modes, chosen by what is mounted inside. Ordinary surfaces (lobby,
 * scoreboards) are as tall as their content and the page scrolls. A surface
 * that has its own scrolling regions and must never move as a whole — the
 * Expert's manual, the spectator lounge — marks its root `data-fills-viewport`;
 * the shell then locks to exactly the window height, so that surface gets the
 * space under the header and nothing more (it uses `flex-1`, never `h-screen`,
 * which would ignore the header and push the page past the window).
 */
export default function AppShell({ header, children }: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-surface font-body text-ink-primary has-[[data-fills-viewport]]:h-dvh has-[[data-fills-viewport]]:overflow-hidden">
      {header != null && (
        <header className="flex-none border-b border-surface-raised px-8 py-4">{header}</header>
      )}
      <main className="flex flex-1 flex-col has-[[data-fills-viewport]]:min-h-0">{children}</main>
    </div>
  );
}
