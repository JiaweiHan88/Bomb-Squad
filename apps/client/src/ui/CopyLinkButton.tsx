import { useEffect, useRef, useState } from 'react';
import Button, { type ButtonVariant } from './Button.js';
import { COPIED, COPY_LINK } from './copy.js';

/**
 * "Copy link" that flips to "Copied" for a moment. Presentation state only.
 * Copy can fail outside a secure context; the code stays visible to read out,
 * so a failure is silent.
 */
export default function CopyLinkButton({
  link,
  variant = 'primary',
  className,
}: {
  link: string;
  variant?: ButtonVariant;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current !== null) clearTimeout(resetTimer.current);
    },
    [],
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      if (resetTimer.current !== null) clearTimeout(resetTimer.current);
      resetTimer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      // Copy unavailable: the code and link stay visible for manual sharing.
    }
  };

  return (
    <Button variant={variant} className={className} onClick={() => void copy()}>
      {copied ? COPIED : COPY_LINK}
    </Button>
  );
}
