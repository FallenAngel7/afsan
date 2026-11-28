import { useEffect, useId, useRef, type ReactNode } from 'react';

export default function StatusBarPopover({ open, onClose, label, children, className }: {
  open: boolean; onClose: () => void; label: string; children: ReactNode; className?: string;
}) {
  const panelId = useId();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && panel.current && !panel.current.contains(target) &&
        !(event.target as HTMLElement | null)?.closest?.('.story-status-pill')) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointer);
    };
  }, [open, onClose]);

  if (!open) return null;
  return <div ref={panel} id={panelId} role="dialog" aria-label={label}
    className={'story-status-popover' + (className ? ` ${className}` : '')}>
    {children}
  </div>;
}
