import type Konva from 'konva';
import { BringToFront, Copy, FlipHorizontal2, SendToBack, Trash2, type LucideIcon } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useEditor } from './store';

// Above the stamp the pill clears the transformer's rotate handle (26px offset + anchor); below it only the box.
const gapAbove = 44, gapBelow = 14, margin = 8;
type Action = { label: string; shortcut?: string; icon: LucideIcon; run: () => void; danger?: boolean; disabled?: boolean };

/**
 * Compact pill of one-click actions floating above the selected stamp, kept inside the visible map viewport.
 * `layout` lists whatever can move the stamp on screen (document, zoom, canvas width) so the pill follows it.
 */
export default function StampSelectionToolbar({ stage, stampId, hidden, layout }: {
  stage: RefObject<Konva.Stage | null>; stampId: string; hidden: boolean; layout: unknown[];
}) {
  const bar = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const s = useEditor();
  const z = s.document.stamps.find(stamp => stamp.id === stampId)?.z ?? 0;

  useLayoutEffect(() => {
    const container = stage.current?.container();
    const viewport = container?.closest('.map-viewport') ?? container;
    function place() {
      const node = stage.current?.findOne((item: Konva.Node) => item.attrs.entityId === stampId && item.attrs.entityKind === 'stamps');
      if (!node || !container || !viewport || !bar.current) return setPosition(null);
      const box = node.getClientRect(), origin = container.getBoundingClientRect(), view = viewport.getBoundingClientRect();
      const { width, height } = bar.current.getBoundingClientRect();
      let top = origin.top + box.y - height - gapAbove;
      // No room above the stamp: drop below it instead.
      if (top < view.top + margin) top = origin.top + box.y + box.height + gapBelow;
      const left = origin.left + box.x + box.width / 2 - width / 2;
      setPosition({
        left: Math.max(view.left + margin, Math.min(view.right - width - margin, left)),
        top: Math.max(view.top + margin, Math.min(view.bottom - height - margin, top)),
      });
    }
    place();
    viewport?.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    return () => {
      viewport?.removeEventListener('scroll', place);
      window.removeEventListener('resize', place);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, stampId, hidden, ...layout]);

  const actions: Action[] = [
    { label: 'قرینه افقی', shortcut: 'F', icon: FlipHorizontal2, run: s.flipSelected },
    { label: 'تکثیر', shortcut: 'Ctrl+D', icon: Copy, run: s.duplicateSelected },
    { label: 'آوردن به جلو', icon: BringToFront, run: () => s.shiftStampOrder(1), disabled: z >= 9 },
    { label: 'فرستادن به عقب', icon: SendToBack, run: () => s.shiftStampOrder(-1), disabled: z <= -9 },
    { label: 'حذف', shortcut: 'Delete', icon: Trash2, run: s.deleteSelected, danger: true },
  ];
  return createPortal(<div ref={bar} className="stamp-toolbar afsan-glass-panel" dir="rtl" role="toolbar" aria-label="ابزار مهر انتخاب‌شده"
    hidden={hidden} style={position ? { left: position.left, top: position.top } : { visibility: 'hidden' }}>
    {actions.map(({ label, shortcut, icon: Icon, run, danger, disabled }, index) => <button key={label} type="button"
      className={'icon-button' + (danger ? ' danger' : '')} aria-label={label} aria-keyshortcuts={shortcut?.replace('Ctrl', 'Control')}
      data-tooltip={shortcut ? `${label} (${shortcut})` : label} disabled={disabled}
      data-divider={index === 2 || index === 4 ? '' : undefined} onClick={run}>
      <Icon size={16} aria-hidden="true"/>
    </button>)}
    {z !== 0 && <output className="stamp-toolbar-depth" aria-label="جابه‌جایی ترتیب نمایش">{z > 0 ? '+' : '−'}{Math.abs(z).toLocaleString('fa-IR')}</output>}
  </div>, document.body);
}
