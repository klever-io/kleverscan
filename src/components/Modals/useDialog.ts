import { useEffect, useRef } from 'react';

// Moves focus into the dialog on open, restores it on close, and maps Escape to onEscape.
export const useDialog = (open: boolean, onEscape: () => void) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const escapeRef = useRef(onEscape);
  escapeRef.current = onEscape;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    // The overlay fades in from visibility:hidden; focus is refused until it has started to show.
    const timer = setTimeout(
      () => dialogRef.current?.focus({ preventScroll: true }),
      60,
    );
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') escapeRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, [open]);

  return dialogRef;
};
