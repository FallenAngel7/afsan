import LoadingSkeleton from './LoadingSkeleton';
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { Trash2, X } from 'lucide-react';
import { api } from './account';
import { useActionDialog } from './ActionDialog';
import { loreDocument, searchEntities, type EntityResult, type OpenEntity } from './connectedLore';
import { CalendarDialog } from './PublicationTools';
import {
  calendarLabel, loadCalendar, type CalendarDate, type WorldCalendar,
} from './publication';
import {
  emptyDoc, eventCategories, eventsPath, getEvent, isStructuredEvent, listEvents,
  loadTimelineStats, reorderEvents, updateChapterTimeline,
  type EventCategory, type EventParticipant, type TimelineStats, type UnanchoredChapter,
  type WorldEventDetail, type WorldEventSummary,
} from './timeline';
import ChronicleHud from './chronicle/ChronicleHud';
import CalendarGrid from './chronicle/CalendarGrid';
import DualTrack from './chronicle/DualTrack';
import QuestDrawer from './chronicle/QuestDrawer';
import TimelineTrack from './chronicle/TimelineTrack';
import { blankFilters, EntityFilter, type EventFiltersState } from './chronicle/EventFiltersShared';
import type { ChronicleView } from './chronicle/types';
import './chronicle/chronicle.css';

const LoreEditor = lazy(() => import('./LoreEditor'));

const isAbortError = (error: unknown) =>
  (error instanceof DOMException && error.name === 'AbortError') ||
  (error instanceof Error && error.name === 'AbortError');

export default function WorldEvents({ world, selected, onSelect, onOpen, onDirty, approveDiscard }: {
  world: string; selected?: string; onSelect: (id?: string) => void; onOpen: OpenEntity;
  onDirty: (dirty: boolean) => void; approveDiscard: () => Promise<boolean>;
}) {
  const ask = useActionDialog();
  const [view, setView] = useState<ChronicleView>('timeline');
  const [events, setEvents] = useState<WorldEventSummary[]>([]);
  const [detail, setDetail] = useState<WorldEventDetail | null>(null);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createDate, setCreateDate] = useState<CalendarDate>();
  const [filters, setFilters] = useState<EventFiltersState>(blankFilters);
  const [applied, setApplied] = useState<EventFiltersState>(blankFilters);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [, setLocalDirty] = useState(false);
  const [calendar, setCalendar] = useState<WorldCalendar>();
  const [stats, setStats] = useState<TimelineStats>();
  const [questOpen, setQuestOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [selectedDay, setSelectedDay] = useState<CalendarDate>();
  const [toast, setToast] = useState<{ text: string; milestone?: boolean } | null>(null);
  const toastTimer = useRef(0);
  const prevUnlocked = useRef<Set<string>>(new Set());

  function showToast(text: string, milestone = false) {
    setToast({ text, milestone });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  async function refreshStats(signal?: AbortSignal) {
    const next = await loadTimelineStats(world, signal);
    if (signal?.aborted) return next;
    const unlocked = new Set(next.milestones.filter(m => m.unlocked).map(m => m.id));
    for (const id of unlocked) {
      if (!prevUnlocked.current.has(id) && prevUnlocked.current.size > 0) {
        const milestone = next.milestones.find(m => m.id === id);
        if (milestone) showToast('نشان باز شد: ' + milestone.title, true);
      }
    }
    prevUnlocked.current = unlocked;
    setStats(next);
    return next;
  }

  async function refreshEvents(signal?: AbortSignal) {
    const rows = await listEvents(world, {
      era: applied.era.trim() || undefined,
      category: applied.category || undefined,
      placeId: applied.placeId || undefined,
      characterId: applied.characterId || undefined,
    }, signal);
    if (!signal?.aborted) setEvents(rows);
    return rows;
  }

  useEffect(() => {
    const controller = new AbortController();
    void loadCalendar(world, controller.signal).then(value => {
      if (!controller.signal.aborted) setCalendar(value);
    }).catch(error => {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : 'دریافت تقویم ناموفق بود.');
    });
    void refreshStats(controller.signal).catch(error => {
      if (!controller.signal.aborted && !isAbortError(error))
        setMessage(error instanceof Error ? error.message : 'دریافت آمار گاه‌نگار ناموفق بود.');
    });
    return () => controller.abort();
  }, [world]);

  function markDirty(value: boolean) {
    setLocalDirty(value);
    onDirty(value);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setApplied(filters), 280);
    return () => window.clearTimeout(timer);
  }, [filters]);

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setMessage('');
    void refreshEvents(controller.signal).catch(error => {
      if (controller.signal.aborted || isAbortError(error)) return;
      setMessage(error instanceof Error ? error.message : 'بارگذاری رویدادها ناموفق بود.');
    }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [world, applied.era, applied.category, applied.placeId, applied.characterId]);

  useEffect(() => {
    if (!selected || creating) { setDetail(null); setEditing(false); return; }
    const controller = new AbortController();
    void getEvent(world, selected, controller.signal).then(entry => {
      if (!controller.signal.aborted) { setDetail(entry); setEditing(false); markDirty(false); }
    }).catch(error => {
      if (controller.signal.aborted || isAbortError(error)) return;
      setMessage(error instanceof Error ? error.message : 'رویداد پیدا نشد.');
    });
    return () => controller.abort();
  }, [world, selected, creating]);

  async function openEvent(id: string) {
    if (!await approveDiscard()) return;
    setCreating(false);
    setEditing(false);
    setCreateDate(undefined);
    markDirty(false);
    onSelect(id);
  }

  async function startCreate(date?: CalendarDate) {
    if (!await approveDiscard()) return;
    setCreating(true);
    setEditing(true);
    setDetail(null);
    setCreateDate(date);
    markDirty(false);
    onSelect(undefined);
  }

  async function save(fields: EventFormState) {
    setBusy(true);
    setMessage('');
    try {
      const body = {
        title: fields.title, summary: fields.summary || null, era: fields.era || null,
        dateLabel: fields.dateLabel || null, sortOrder: Number(fields.sortOrder) || 0,
        category: fields.category || null, color: fields.color || null, placeId: fields.placeId || null,
        contentJson: fields.contentJson, version: fields.version,
        ...(fields.date ? { ...fields.date, useStructuredDate: true } :
          calendar ? { useStructuredDate: false } : {}),
        participants: fields.participants.map(p => ({
          entityType: p.entityType, entityId: p.entityId, role: p.role || null,
        })),
      };
      if (creating) {
        const created = await api<{ id: string; version: string }>(eventsPath(world), {
          method: 'POST', body: JSON.stringify(body),
        });
        markDirty(false);
        setCreating(false);
        setCreateDate(undefined);
        await refreshEvents();
        await refreshStats();
        onSelect(created.id);
      } else if (detail) {
        const saved = await api<{ version: string }>(eventsPath(world, detail.id), {
          method: 'PUT', body: JSON.stringify(body),
        });
        markDirty(false);
        setEditing(false);
        const next = await getEvent(world, detail.id);
        setDetail({ ...next, version: saved.version });
        await refreshEvents();
        await refreshStats();
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ذخیرهٔ رویداد ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!detail || !await ask({
      title: 'حذف رویداد',
      message: `رویداد «${detail.title}» از گاه‌شمار برداشته می‌شود.`,
      actionLabel: 'حذف رویداد',
    })) return;
    setBusy(true);
    try {
      await api(eventsPath(world, detail.id), {
        method: 'DELETE', headers: { 'If-Match': detail.version },
      });
      markDirty(false);
      setDetail(null);
      onSelect(undefined);
      await refreshEvents();
      await refreshStats();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'حذف رویداد ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReorder(orderedIds: string[]) {
    setBusy(true);
    setMessage('');
    try {
      await reorderEvents(world, orderedIds);
      await refreshEvents();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'مرتب‌سازی رویدادها ناموفق بود.');
      throw error;
    } finally {
      setBusy(false);
    }
  }

  async function anchorChapter(chapter: UnanchoredChapter | {
    id: string; storyId: string; title: string; summary?: string | null; status: string;
    povCharacterId?: string | null; placeId?: string | null; version: string;
  }, eventId: string) {
    setBusy(true);
    setMessage('');
    try {
      await updateChapterTimeline(world, chapter.storyId, chapter as UnanchoredChapter, eventId);
      showToast('فصل به گاه‌شمار وصل شد.');
      await refreshStats();
      await refreshEvents();
      setQuestOpen(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'اتصال فصل ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="world-places world-timeline chronicle-hub" aria-label="گاه‌نگار جهان">
    <div className="chronicle-main">
      <ChronicleHud stats={stats} view={view} onView={setView} onOpenQuest={() => setQuestOpen(true)}/>
      {message && <p role="alert">{message}</p>}
      {view === 'timeline' &&
        <TimelineTrack world={world} events={events} selected={selected} calendar={calendar}
          filters={filters} onFilters={setFilters} busy={busy} compact={compact} onCompact={setCompact}
          onSelect={id => void openEvent(id)} onOpen={onOpen} onCreate={() => void startCreate()}
          onReorder={handleReorder}/>}
      {view === 'calendar' &&
        <CalendarGrid world={world} calendar={calendar} events={events} busy={busy}
          selectedDay={selectedDay} onSelectDay={setSelectedDay}
          onOpenSettings={() => void approveDiscard().then(ok => { if (ok) setSettingsOpen(true); })}
          onCreateOnDay={day => void startCreate(day)}
          onForged={next => {
            setCalendar(next);
            showToast('تقویم جهان ساخته شد.');
            void refreshStats();
          }}
          onSelectEvent={id => void openEvent(id)}/>}
      {view === 'dual' &&
        <DualTrack world={world} events={events} selectedEventId={selected} busy={busy}
          onSelectEvent={id => void openEvent(id)} onOpen={onOpen}
          onAnchor={(chapter, eventId) => anchorChapter(chapter, eventId)}/>}
    </div>
    <div className="world-detail">
      {(creating || editing) && (creating || detail) ? <EventEditor
        world={world} calendar={calendar} busy={busy}
        initial={creating ? null : detail} presetDate={creating ? createDate : undefined}
        onDirty={() => markDirty(true)}
        onCancel={async () => {
          if (!await approveDiscard()) return;
          setCreating(false);
          setEditing(false);
          setCreateDate(undefined);
          markDirty(false);
        }}
        onSave={fields => void save(fields)} onOpen={onOpen}/> :
        detail ? <EventReader world={world} event={detail} calendar={calendar} onOpen={onOpen}
          onEdit={() => setEditing(true)} onDelete={() => void remove()} busy={busy}/> :
          <p className="world-notice">یک رویداد را از گاه‌شمار انتخاب کنید یا رویداد تازه‌ای بسازید.</p>}
    </div>
    <QuestDrawer open={questOpen} stats={stats} events={events} busy={busy}
      onClose={() => setQuestOpen(false)}
      onAnchor={(chapter, eventId) => anchorChapter(chapter, eventId)}/>
    {settingsOpen && <CalendarDialog world={world} close={() => setSettingsOpen(false)} saved={() => {
      setSettingsOpen(false);
      void loadCalendar(world).then(setCalendar);
      void refreshStats();
      void refreshEvents();
    }}/>}
    {toast && <div className={'chronicle-toast' + (toast.milestone ? ' is-milestone' : '')} role="status">
      {toast.text}
    </div>}
  </section>;
}

function EventReader({ world, event, calendar, onOpen, onEdit, onDelete, busy }: {
  world: string; event: WorldEventDetail; calendar?: WorldCalendar; onOpen: OpenEntity;
  onEdit: () => void; onDelete: () => void; busy: boolean;
}) {
  const formatted = calendar && isStructuredEvent(event) && event.calendarYear && event.calendarMonth && event.calendarDay
    ? calendarLabel(calendar, {
      calendarEraId: event.calendarEraId!, calendarYear: event.calendarYear,
      calendarMonth: event.calendarMonth, calendarDay: event.calendarDay,
    })
    : undefined;
  return <>
    <div className="world-section-header">
      <h3 dir="auto">{event.title}</h3>
      <div className="world-actions">
        <button type="button" className="secondary-button" disabled={busy} onClick={onEdit}>ویرایش</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={onDelete}><Trash2 size={15}/> حذف</button>
      </div>
    </div>
    <p className="timeline-meta">
      {(formatted?.label || event.era) && <span>{formatted?.label || event.era}</span>}
      {!formatted && event.dateLabel && <span>{event.dateLabel}</span>}
      {event.category && <span className="timeline-badge">{eventCategories[event.category]}</span>}
      {event.place && <button type="button" className="entity-mention" data-entity-type={1}
        onClick={() => onOpen(event.place!)}>{event.place.name}</button>}
    </p>
    {event.summary && <p dir="auto">{event.summary}</p>}
    {(event.linkedChapters?.length ?? 0) > 0 && <div className="chronicle-meta-row">
      {event.linkedChapters!.map(chapter =>
        <button key={chapter.id} type="button" className="chronicle-chip"
          onClick={() => onOpen({ id: chapter.id, type: 6, parentId: chapter.storyId })}>
          {chapter.title}
        </button>)}
    </div>}
    {event.participants?.length > 0 && <ul className="timeline-participants">
      {event.participants.map(p => p.entity && <li key={p.entityType + ':' + p.entityId}>
        <button type="button" className="entity-mention" data-entity-type={p.entityType}
          onClick={() => onOpen(p.entity!)}>{p.entity.name}</button>
        {p.role && <small>{p.role}</small>}
      </li>)}
    </ul>}
    <Suspense fallback={<LoadingSkeleton label="در حال آماده‌سازی ویرایشگر…" variant="editor"/>}>
      <LoreEditor world={world} value={loreDocument({ contentJson: event.contentJson, notes: '' })} onOpen={onOpen}/>
    </Suspense>
  </>;
}

type EventFormState = {
  title: string; summary: string; era: string; dateLabel: string; sortOrder: string;
  category: EventCategory | ''; color: string; placeId: string; place?: EntityResult;
  contentJson: ReturnType<typeof emptyDoc>; participants: EventParticipant[]; version?: string;
  date?: CalendarDate;
};

function EventEditor({ world, calendar, busy, initial, presetDate, onDirty, onCancel, onSave, onOpen }: {
  world: string; calendar?: WorldCalendar; busy: boolean; initial: WorldEventDetail | null;
  presetDate?: CalendarDate; onDirty: () => void;
  onCancel: () => void; onSave: (fields: EventFormState) => void; onOpen: OpenEntity;
}) {
  const [fields, setFields] = useState<EventFormState>(() => ({
    title: initial?.title ?? '', summary: initial?.summary ?? '', era: initial?.era ?? '',
    dateLabel: initial?.dateLabel ?? '', sortOrder: String(initial?.sortOrder ?? 0),
    category: (initial?.category ?? '') as EventCategory | '', color: initial?.color ?? '',
    placeId: initial?.placeId ?? initial?.place?.id ?? '', place: initial?.place ?? undefined,
    contentJson: loreDocument({ contentJson: initial?.contentJson, notes: '' }),
    participants: initial?.participants ?? [], version: initial?.version,
    date: initial?.calendarEraId && initial.calendarYear && initial.calendarMonth && initial.calendarDay ? {
      calendarEraId: initial.calendarEraId, calendarYear: initial.calendarYear,
      calendarMonth: initial.calendarMonth, calendarDay: initial.calendarDay,
    } : presetDate,
  }));

  function update<K extends keyof EventFormState>(key: K, value: EventFormState[K]) {
    setFields(current => ({ ...current, [key]: value }));
    onDirty();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!fields.date || formatted) onSave(fields);
  }
  const formatted = calendar && fields.date ? calendarLabel(calendar, fields.date) : undefined;

  return <form className="world-form" onSubmit={submit}>
    <div className="world-section-header">
      <h3>{initial ? 'ویرایش رویداد' : 'رویداد تازه'}</h3>
    </div>
    <label>عنوان<input dir="auto" required maxLength={200} value={fields.title}
      onChange={event => update('title', event.target.value)}/></label>
    <label>خلاصه<textarea dir="auto" rows={2} maxLength={500} value={fields.summary}
      onChange={event => update('summary', event.target.value)}/></label>
    <div className="timeline-form-grid">
      {calendar && <label className="publication-check"><input type="checkbox" checked={Boolean(fields.date)}
        onChange={event => update('date', event.target.checked ? (presetDate ?? {
          calendarEraId: calendar.eras[0].id, calendarYear: 1, calendarMonth: 1, calendarDay: 1,
        }) : undefined)}/> تاریخ تقویم جهان</label>}
      {calendar && fields.date ? <>
        <label>عصر<select value={fields.date.calendarEraId} onChange={event =>
          update('date', { ...fields.date!, calendarEraId: event.target.value })}>
          {calendar.eras.map(era => <option key={era.id} value={era.id}>{era.name}</option>)}
        </select></label>
        <label>سال<input type="number" required min={1} value={fields.date.calendarYear} onChange={event =>
          update('date', { ...fields.date!, calendarYear: Number(event.target.value) })}/></label>
        <label>ماه<select value={fields.date.calendarMonth} onChange={event => {
          const month = Number(event.target.value);
          update('date', { ...fields.date!, calendarMonth: month, calendarDay: Math.min(fields.date!.calendarDay, calendar.months[month - 1].days) });
        }}>{calendar.months.map((month, index) => <option key={index} value={index + 1}>{month.name}</option>)}</select></label>
        <label>روز<input type="number" required min={1} max={calendar.months[fields.date.calendarMonth - 1]?.days}
          value={fields.date.calendarDay} onChange={event => update('date', { ...fields.date!, calendarDay: Number(event.target.value) })}/></label>
        <output aria-live="polite">{formatted ? formatted.label + ' · ' + formatted.sort.toLocaleString('fa-IR') : 'تاریخ نامعتبر است.'}</output>
      </> : <>
      <label>عصر<input dir="auto" maxLength={100} value={fields.era}
        onChange={event => update('era', event.target.value)}/></label>
      <label>تاریخ داستانی<input dir="auto" maxLength={100} value={fields.dateLabel}
        onChange={event => update('dateLabel', event.target.value)}/></label>
      <label>ترتیب زمانی<input type="number" step="any" value={fields.sortOrder}
        onChange={event => update('sortOrder', event.target.value)}/></label>
      </>}
      <label>دسته<select value={fields.category} onChange={event => update('category', event.target.value as EventCategory | '')}>
        <option value="">—</option>
        {Object.entries(eventCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>رنگ<input type="color" value={fields.color || '#eac183'}
        onChange={event => update('color', event.target.value)}/></label>
    </div>
    <EntityFilter label="مکان اصلی" world={world} types="Place" value={fields.place}
      onPick={item => {
        setFields(current => ({ ...current, placeId: item?.id ?? '', place: item }));
        onDirty();
      }}/>
    <ParticipantEditor world={world} participants={fields.participants} onOpen={onOpen}
      onChange={next => update('participants', next)}/>
    <label>شرح رویداد
      <Suspense fallback={<LoadingSkeleton label="در حال آماده‌سازی ویرایشگر…" variant="editor"/>}>
        <LoreEditor world={world} value={fields.contentJson}
          onChange={value => update('contentJson', value)} onOpen={onOpen}/>
      </Suspense>
    </label>
    <div className="world-actions">
      <button type="submit" className="primary-button" disabled={busy || !fields.title.trim()}>ذخیره</button>
      <button type="button" className="secondary-button" disabled={busy} onClick={onCancel} autoFocus>لغو</button>
    </div>
  </form>;
}

function ParticipantEditor({ world, participants, onChange, onOpen }: {
  world: string; participants: EventParticipant[]; onChange: (next: EventParticipant[]) => void; onOpen: OpenEntity;
}) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<EntityResult[]>([]);
  useEffect(() => {
    if (!query.trim()) { setItems([]); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void searchEntities(world, query, controller.signal, 'Character,Group').then(setItems).catch(() => setItems([]));
    }, 160);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [world, query]);

  return <section className="timeline-participants-editor" aria-label="شرکت‌کنندگان">
    <h4>شرکت‌کنندگان</h4>
    <ul>{participants.map(p => <li key={p.entityType + ':' + p.entityId}>
      <button type="button" className="entity-mention" data-entity-type={p.entityType}
        onClick={() => p.entity && onOpen(p.entity)}>{p.entity?.name ?? p.entityId}</button>
      <input dir="auto" maxLength={100} placeholder="نقش" value={p.role ?? ''}
        onChange={event => onChange(participants.map(item =>
          item.entityId === p.entityId && item.entityType === p.entityType
            ? { ...item, role: event.target.value } : item))}/>
      <button type="button" className="icon-button" aria-label="حذف شرکت‌کننده"
        onClick={() => onChange(participants.filter(item =>
          !(item.entityId === p.entityId && item.entityType === p.entityType)))}><X size={14}/></button>
    </li>)}</ul>
    <label>افزودن شخصیت یا گروه
      <input type="search" dir="auto" value={query} maxLength={160} onChange={event => setQuery(event.target.value)}/>
    </label>
    {items.length > 0 && <ul className="timeline-suggest">{items.map(item => {
      const exists = participants.some(p => p.entityId === item.id && p.entityType === item.type);
      return <li key={item.type + ':' + item.id}>
        <button type="button" disabled={exists} onClick={() => {
          onChange([...participants, { entityType: item.type, entityId: item.id, role: '', entity: item }]);
          setQuery('');
          setItems([]);
        }}><bdi>{item.name}</bdi><small>{item.type === 2 ? 'شخصیت' : 'گروه'}</small></button>
      </li>;
    })}</ul>}
  </section>;
}
