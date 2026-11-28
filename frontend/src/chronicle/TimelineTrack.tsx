import LoadingSkeleton from '../LoadingSkeleton';
import {
  DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, MapPin, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { LoreAvatar } from '../LoreProfile';
import { calendarLabel, type WorldCalendar } from '../publication';
import { eventCategories, isStructuredEvent, type WorldEventSummary } from '../timeline';
import type { OpenEntity } from '../connectedLore';
import { EventFilters, type EventFiltersState } from './EventFiltersShared';

type TrackItem =
  | { kind: 'era'; key: string; label: string }
  | { kind: 'event'; key: string; event: WorldEventSummary };

export default function TimelineTrack({ world, events, selected, calendar, filters, onFilters, busy, compact, onCompact,
  onSelect, onOpen, onCreate, onReorder }: {
  world: string; events: WorldEventSummary[]; selected?: string; calendar?: WorldCalendar;
  filters: EventFiltersState; onFilters: (next: EventFiltersState) => void;
  busy: boolean; compact: boolean; onCompact: (value: boolean) => void;
  onSelect: (id: string) => void; onOpen: OpenEntity; onCreate: () => void;
  onReorder: (orderedIds: string[]) => Promise<void>;
}) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const [localOrder, setLocalOrder] = useState<string[] | null>(null);

  const freeIds = useMemo(() =>
    events.filter(e => !isStructuredEvent(e)).map(e => e.id), [events]);
  const orderedFree = localOrder ?? freeIds;

  const stream = useMemo(() => {
    const byId = new Map(events.map(e => [e.id, e]));
    const freeSet = new Set(orderedFree);
    const freeQueue = orderedFree.map(id => byId.get(id)).filter(Boolean) as WorldEventSummary[];
    let freeIndex = 0;
    const merged: WorldEventSummary[] = [];
    for (const event of events) {
      if (isStructuredEvent(event) || !freeSet.has(event.id)) merged.push(event);
      else {
        const next = freeQueue[freeIndex++];
        if (next) merged.push(next);
      }
    }
    while (freeIndex < freeQueue.length) merged.push(freeQueue[freeIndex++]);

    const items: TrackItem[] = [];
    let lastEra = '';
    for (const event of merged) {
      const era = event.era?.trim() || 'بدون عصر';
      if (era !== lastEra) {
        items.push({ kind: 'era', key: 'era:' + era + ':' + event.id, label: era });
        lastEra = era;
      }
      items.push({ kind: 'event', key: event.id, event });
    }
    return items;
  }, [events, orderedFree]);

  async function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = orderedFree.indexOf(String(active.id));
    const newIndex = orderedFree.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;
    const next = arrayMove(orderedFree, oldIndex, newIndex);
    setLocalOrder(next);
    try {
      await onReorder(next);
      setLocalOrder(null);
    } catch {
      setLocalOrder(null);
    }
  }

  return <div className="chronicle-timeline-pane">
    <div className="chronicle-toolbar">
      <EventFilters world={world} filters={filters} onChange={onFilters}/>
      <div className="world-actions">
        <button type="button" className="secondary-button" aria-pressed={compact}
          onClick={() => onCompact(!compact)}>{compact ? 'کارت گسترده' : 'کارت فشرده'}</button>
        <button type="button" className="primary-button" disabled={busy} onClick={onCreate}>
          <Plus size={16}/> رویداد تازه
        </button>
      </div>
    </div>
    {busy && !events.length ? <LoadingSkeleton label="در حال بارگذاری…" variant="detail"/> :
      !events.length ? <p className="world-notice">هنوز رویدادی ثبت نشده است.</p> :
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={event => void onDragEnd(event)}>
          <SortableContext items={orderedFree} strategy={verticalListSortingStrategy}>
            <div className="chronicle-track" role="list">
              {stream.map(item => item.kind === 'era'
                ? <div key={item.key} className="chronicle-era-banner" role="presentation">{item.label}</div>
                : <TimelineCard key={item.key} event={item.event} selected={selected === item.event.id}
                  calendar={calendar} compact={compact} sortable={!isStructuredEvent(item.event)}
                  onSelect={() => onSelect(item.event.id)} onOpen={onOpen}/>)}
            </div>
          </SortableContext>
        </DndContext>}
  </div>;
}

function TimelineCard({ event, selected, calendar, compact, sortable, onSelect, onOpen }: {
  event: WorldEventSummary; selected: boolean; calendar?: WorldCalendar; compact: boolean; sortable: boolean;
  onSelect: () => void; onOpen: OpenEntity;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: event.id, disabled: !sortable,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const formatted = calendar && event.calendarEraId && event.calendarYear && event.calendarMonth && event.calendarDay
    ? calendarLabel(calendar, {
      calendarEraId: event.calendarEraId, calendarYear: event.calendarYear,
      calendarMonth: event.calendarMonth, calendarDay: event.calendarDay,
    })
    : undefined;
  const dateText = formatted?.label ?? event.dateLabel ?? null;

  return <div ref={setNodeRef} style={style} role="listitem">
    <button type="button"
      className={'chronicle-event' + (compact ? ' is-compact' : '') + (isDragging ? ' is-dragging' : '')}
      aria-current={selected ? 'true' : undefined} onClick={onSelect}>
      {sortable
        ? <span className="chronicle-drag" aria-label="جابه‌جایی" {...attributes} {...listeners}
          onClick={click => click.stopPropagation()}><GripVertical size={14}/></span>
        : <span className="chronicle-dot" style={event.color ? { background: event.color } : undefined}/>}
      <div className="chronicle-event-body">
        <strong dir="auto">{event.title}</strong>
        <div className="chronicle-meta-row">
          {dateText && <span>{dateText}</span>}
          {event.category && <span className="timeline-badge">{eventCategories[event.category]}</span>}
          {event.isMapPinned && <span title="پین روی نقشه"><MapPin size={12}/></span>}
          {event.place && <button type="button" className="chronicle-chip" data-entity-type={1}
            onClick={click => { click.stopPropagation(); onOpen(event.place!); }}>{event.place.name}</button>}
        </div>
        {!compact && event.summary && <small dir="auto">{event.summary}</small>}
        {!compact && (event.participants?.length ?? 0) > 0 && <span className="chronicle-avatars">
          {event.participants.slice(0, 5).map(p => p.entity &&
            <LoreAvatar key={p.entityType + ':' + p.entityId} name={p.entity.name} url={p.entity.avatarUrl}/>)}
        </span>}
        {!compact && (event.linkedChapters?.length ?? 0) > 0 && <div className="chronicle-meta-row">
          {event.linkedChapters!.map(chapter =>
            <button key={chapter.id} type="button" className="chronicle-chip"
              onClick={click => {
                click.stopPropagation();
                onOpen({ id: chapter.id, type: 6, parentId: chapter.storyId });
              }}>
              {chapter.title}
            </button>)}
        </div>}
      </div>
    </button>
  </div>;
}
