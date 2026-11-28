import { X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { TimelineStats, UnanchoredChapter, WorldEventSummary } from '../timeline';

export default function QuestDrawer({ open, stats, events, busy, onClose, onAnchor }: {
  open: boolean; stats?: TimelineStats; events: WorldEventSummary[]; busy: boolean;
  onClose: () => void; onAnchor: (chapter: UnanchoredChapter, eventId: string) => Promise<void>;
}) {
  const [picked, setPicked] = useState<Record<string, string>>({});
  const sortedEvents = useMemo(() =>
    [...events].sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title, 'fa')), [events]);

  if (!open) return null;
  return <>
    <button type="button" className="chronicle-drawer-backdrop" aria-label="بستن مأموریت‌ها" onClick={onClose}/>
    <aside className="chronicle-drawer" dir="rtl" role="dialog" aria-label="مأموریت اتصال فصل‌ها">
      <header>
        <h3>فهرست مأموریت‌ها</h3>
        <button type="button" className="icon-button" aria-label="بستن" onClick={onClose}><X size={16}/></button>
      </header>
      <div className="chronicle-quest-list">
        {!stats?.unanchoredChapters.length
          ? <p className="world-notice">همه فصل‌ها به گاه‌شمار وصل شده‌اند.</p>
          : stats.unanchoredChapters.map(chapter =>
            <div key={chapter.id} className="chronicle-quest-item">
              <strong dir="auto">{chapter.title}</strong>
              <small>{chapter.storyTitle} · فصل {(chapter.orderIndex + 1).toLocaleString('fa-IR')}</small>
              <label>رویداد مرتبط
                <select value={picked[chapter.id] ?? ''} disabled={busy || !sortedEvents.length}
                  onChange={event => setPicked(current => ({ ...current, [chapter.id]: event.target.value }))}>
                  <option value="">انتخاب رویداد…</option>
                  {sortedEvents.map(item =>
                    <option key={item.id} value={item.id}>{item.title}</option>)}
                </select>
              </label>
              <button type="button" className="primary-button" disabled={busy || !picked[chapter.id]}
                onClick={() => void onAnchor(chapter, picked[chapter.id]!)}>
                اتصال یک‌کلیکی
              </button>
            </div>)}
        {(stats?.undatedEventCount ?? 0) > 0 &&
          <p className="world-notice">
            {(stats!.undatedEventCount).toLocaleString('fa-IR')} رویداد هنوز تاریخ ساخت‌یافته یا برچسب تاریخی ندارد.
          </p>}
      </div>
    </aside>
  </>;
}
