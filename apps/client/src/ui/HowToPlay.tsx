import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LOCALES, getIntroPage } from '@bomb-squad/shared';
import PageRenderer from '../manual/PageRenderer.js';
import { LOCALE_LABELS } from '../manual/localeLabels.js';
import { useUiStore } from '../store/uiStore.js';
import { useGameStore } from '../store/gameStore.js';
import { HOW_TO_PLAY, INTRO_CLOSE, INTRO_CLOSE_HINT, INTRO_KICKER, INTRO_LANGUAGE } from './copy.js';

/**
 * The new-player introduction ("How to Play"), opened from Landing and the
 * Lobby. A modal sheet over whatever screen opened it: the screen underneath
 * stays mounted (the socket, the lobby roster and every form field are left
 * exactly as they were) and comes back on close.
 *
 * Behaviour:
 * - Esc, the Close button, or a click on the desk around the sheet closes it.
 * - Focus moves into the dialog on open, Tab stays inside it, and focus goes
 *   back to the control that opened it on close.
 * - Only the sheet's text scrolls; the page behind is locked while it is open.
 * - If the session changes phase while it is open (the Facilitator opens
 *   preparation), it closes — the player is never left reading over a screen
 *   that has moved on. (The Lobby unmounting would close it too.)
 *
 * Language: follows the stored manual language (`uiStore.manualLocale`) and
 * offers the same choices as the manual (`LOCALES`), writing the same stored
 * preference — choosing a language here also sets the Experts' manual
 * language, and the other way round. The page text itself falls back to
 * English for any language the introduction does not have.
 */

/** Paper grain — the same noise texture as the manual sheet (ManualViewer). */
const PAPER_GRAIN_URL =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.045'/%3E%3C/svg%3E\")";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** Locks the page behind a modal: neither the window nor the body scrolls while mounted. */
function useScrollLock(): void {
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const before = { html: html.style.overflow, body: body.style.overflow };
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      html.style.overflow = before.html;
      body.style.overflow = before.body;
    };
  }, []);
}

export function IntroDialog({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const manualLocale = useUiStore((s) => s.manualLocale);
  const setManualLocale = useUiStore((s) => s.setManualLocale);
  const page = useMemo(() => getIntroPage(manualLocale), [manualLocale]);
  const status = useGameStore((s) => s.session?.status ?? null);
  const openedIn = useRef(status);
  const close = useRef(onClose);
  close.current = onClose;

  useScrollLock();

  // Focus in on open; back to whatever opened it on close.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  // Esc closes from anywhere while open (capture, so nothing underneath reacts too).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close.current();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  // The session moved on (e.g. the Facilitator opened preparation): close.
  useEffect(() => {
    if (status !== openedIn.current) close.current();
  }, [status]);

  // Keep Tab inside the dialog.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || dialogRef.current === null) return;
    const items = [...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === dialogRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden px-10 py-8 font-body text-ink-primary [@media(max-height:860px)]:py-4"
      style={{
        background:
          'radial-gradient(120% 90% at 30% 0%, rgba(33,29,36,0.97) 0%, rgba(22,20,25,0.97) 55%, rgba(12,11,14,0.98) 100%)',
      }}
      data-testid="intro-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        data-testid="intro-dialog"
        className="relative flex h-full max-h-full flex-col rounded-sm border bg-surface-manual px-14 pb-5 pt-7 text-ink-manual outline-none focus-visible:outline-none [@media(max-height:860px)]:px-12 [@media(max-height:860px)]:pt-5"
        style={{
          width: 'min(980px, 100%)',
          borderColor: '#C9BC9D',
          boxShadow: 'var(--panel-manual-shadow), 0 30px 70px rgba(0,0,0,0.45)',
        }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-50 mix-blend-multiply"
          style={{ backgroundImage: PAPER_GRAIN_URL }}
        />

        <div className="relative flex items-center justify-between gap-6 border-b-2 pb-2.5" style={{ borderColor: '#211A12' }}>
          <span className="font-mono text-xs uppercase tracking-[0.18em]" style={{ color: '#8A7A5E' }}>
            {INTRO_KICKER}
          </span>
          <div className="flex items-center gap-4">
            <div className="inline-flex gap-1 rounded-md border p-0.5" role="group" aria-label={INTRO_LANGUAGE} style={{ borderColor: '#C9BC9D' }}>
              {LOCALES.map((loc) => {
                const active = manualLocale === loc;
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setManualLocale(loc)}
                    aria-pressed={active}
                    className={`rounded-[3px] px-2.5 py-1 font-mono text-xs uppercase tracking-wider transition-colors ${
                      active ? 'bg-ink-manual font-semibold text-surface-manual' : 'text-[#5A4F3E] hover:bg-black/5'
                    }`}
                  >
                    {LOCALE_LABELS[loc]}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 rounded-md border px-3 py-1 font-mono text-xs uppercase tracking-wider text-[#3A3024] transition-colors hover:bg-black/5"
              style={{ borderColor: '#A8946C' }}
            >
              <span aria-hidden className="text-base leading-none">×</span>
              {INTRO_CLOSE}
            </button>
          </div>
        </div>

        <h2 id={titleId} className="relative mb-1 mt-4 font-manual text-[36px] font-bold leading-tight tracking-[-0.01em] [@media(max-height:860px)]:mt-3 [@media(max-height:860px)]:text-[30px]">
          {page.chapterTitle}
        </h2>

        {/* The one scrolling region; overscroll stays inside the sheet. */}
        <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain pr-2 pt-2" data-testid="intro-scroll">
          <PageRenderer page={page} />
        </div>

        <div className="relative mt-3 flex justify-end border-t pt-3" style={{ borderColor: '#C9BC9D' }}>
          <span className="font-mono text-xs tracking-[0.1em]" style={{ color: '#8A7A5E' }}>
            {INTRO_CLOSE_HINT}
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * The "How to play" control plus the dialog it opens. Open state is local to
 * the screen that shows the control, so it never touches session or lobby state.
 */
export default function HowToPlayButton({
  className,
  children = HOW_TO_PLAY,
  defaultOpen = false,
}: {
  className?: string;
  children?: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={className}
      >
        {children}
      </button>
      {open && <IntroDialog onClose={() => setOpen(false)} />}
    </>
  );
}
