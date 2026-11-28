import LoadingSkeleton from '../LoadingSkeleton';
import { useEffect, useMemo, useState } from 'react';
import type { OpenEntity } from '../connectedLore';
import {
  listChapters, listStories, type ChapterSummary, type WorldEventSummary,
} from '../timeline';

type DualChapter = ChapterSummary & { storyTitle: string };

export default function DualTrack({ world, events, selectedEventId, busy, onSelectEvent, onOpen, onAnchor }: {
  world: string; events: WorldEventSummary[]; selectedEventId?: string; busy: boolean;
  onSelectEvent: (id: string) => void; onOpen: OpenEntity;
  onAnchor: (chapter: DualChapter, eventId: string) => Promise<void>;
}) {
  const [chapters, setChapters] = useState<DualChapter[]>([]);
  const [selectedChapter, setSelectedChapter] = useState<string>();
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    void (async () => {
      try {
        const storyRows = await listStories(world, controller.signal);
        if (controller.signal.aborted) return;
        const chapterGroups = await Promise.all(storyRows.map(async story => {
          const rows = await listChapters(world, story.id, controller.signal);
          return rows.map(row => ({ ...row, storyTitle: story.title }));
        }));
        if (controller.signal.aborted) return;
        setChapters(chapterGroups.flat().sort((a, b) =>
          a.storyTitle.localeCompare(b.storyTitle, 'fa') || a.orderIndex - b.orderIndex));
      } catch (error) {
        if (!controller.signal.aborted)
          setMessage(error instanceof Error ? error.message : 'بارگذاری داستان‌ها ناموفق بود.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [world, reloadToken]);

  const eventById = useMemo(() => new Map(events.map(e => [e.id, e])), [events]);
  const chronoEvents = useMemo(() =>
    [...events].sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title, 'fa')), [events]);

  const annotated = useMemo(() => {
    let previousSort: number | undefined;
    return chapters.map(chapter => {
      const linked = chapter.timelineEventId ? eventById.get(chapter.timelineEventId) : undefined;
      const sort = linked?.sortOrder;
      let flag: 'unlinked' | 'flashback' | 'skip' | 'ok' = linked ? 'ok' : 'unlinked';
      if (linked && previousSort != null) {
        if (sort! < previousSort) flag = 'flashback';
        else if (sort! - previousSort > 25) flag = 'skip';
      }
      if (sort != null) previousSort = sort;
      return { chapter, linked, flag };
    });
  }, [chapters, eventById]);

  const selected = chapters.find(c => c.id === selectedChapter);

  async function linkSelected() {
    if (!selected || !selectedEventId) return;
    await onAnchor(selected, selectedEventId);
    setReloadToken(value => value + 1);
  }

  return <div className="chronicle-dual" aria-label="نقشه داستان و زمان">
    {message && <p role="alert">{message}</p>}
    <section className="chronicle-rail" aria-label="ترتیب روایی">
      <h4>ترتیب روایی</h4>
      {loading ? <LoadingSkeleton label="در حال بارگذاری…" variant="detail"/> :
        !annotated.length ? <p className="world-notice">هنوز فصلی نیست.</p> :
          annotated.map(({ chapter, linked, flag }) =>
            <button key={chapter.id} type="button"
              className={'chronicle-chapter-row'
                + (flag === 'unlinked' ? ' is-unlinked' : '')
                + (flag === 'flashback' ? ' is-flashback' : '')
                + (flag === 'skip' ? ' is-skip' : '')}
              aria-current={selectedChapter === chapter.id ? 'true' : undefined}
              onClick={() => setSelectedChapter(chapter.id)}
              onDoubleClick={() => onOpen({ id: chapter.id, type: 6, parentId: chapter.storyId })}>
              <strong dir="auto">{chapter.title}</strong>
              <small>{chapter.storyTitle} · {(chapter.orderIndex + 1).toLocaleString('fa-IR')}</small>
              <small>{linked ? linked.title : 'بدون اتصال زمانی'}
                {flag === 'flashback' ? ' · بازگشت زمانی' : flag === 'skip' ? ' · پرش زمانی' : ''}</small>
            </button>)}
    </section>
    <section className="chronicle-rail" aria-label="ترتیب گاه‌شماری">
      <h4>ترتیب گاه‌شماری جهان</h4>
      {!chronoEvents.length ? <p className="world-notice">رویدادی برای اتصال نیست.</p> :
        chronoEvents.map(event =>
          <button key={event.id} type="button" className="chronicle-event-row"
            aria-current={selectedEventId === event.id ? 'true' : undefined}
            onClick={() => onSelectEvent(event.id)}>
            <strong dir="auto">{event.title}</strong>
            <small>{event.dateLabel || event.era || 'بدون برچسب تاریخ'}</small>
          </button>)}
      {selected && <div className="chronicle-day-panel">
        <p>فصل «{selected.title}» را به رویداد انتخاب‌شده وصل کنید.</p>
        <button type="button" className="primary-button" disabled={busy || !selectedEventId}
          onClick={() => void linkSelected()}>اتصال فصل به رویداد</button>
      </div>}
    </section>
  </div>;
}
