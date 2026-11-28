import { CalendarDays, ChevronLeft, ChevronRight, Plus, Settings2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  calendarLabel, calendarPreset, saveCalendar, type CalendarDate, type CalendarPresetId, type WorldCalendar,
} from '../publication';
import type { WorldEventSummary } from '../timeline';

export default function CalendarGrid({ world, calendar, events, busy, selectedDay, onSelectDay, onOpenSettings,
  onCreateOnDay, onForged, onSelectEvent }: {
  world: string; calendar?: WorldCalendar; events: WorldEventSummary[]; busy: boolean;
  selectedDay?: CalendarDate; onSelectDay: (day?: CalendarDate) => void;
  onOpenSettings: () => void; onCreateOnDay: (day: CalendarDate) => void;
  onForged: (calendar: WorldCalendar) => void; onSelectEvent: (id: string) => void;
}) {
  const [forging, setForging] = useState(false);
  const [message, setMessage] = useState('');
  const [eraId, setEraId] = useState(calendar?.eras[0]?.id ?? '');
  const [year, setYear] = useState(1);
  const [month, setMonth] = useState(1);

  const activeEraId = calendar?.eras.some(e => e.id === eraId) ? eraId : calendar?.eras[0]?.id ?? '';
  const monthInfo = calendar?.months[month - 1];
  const weekdays = calendar?.weekdays?.length === calendar?.daysPerWeek
    ? calendar!.weekdays!
    : Array.from({ length: calendar?.daysPerWeek ?? 7 }, (_, i) =>
      'روز ' + (i + 1).toLocaleString('fa-IR'));

  const dayEvents = useMemo(() => {
    const map = new Map<number, WorldEventSummary[]>();
    for (const event of events) {
      if (event.calendarEraId !== activeEraId || event.calendarYear !== year || event.calendarMonth !== month) continue;
      const day = event.calendarDay ?? 0;
      const list = map.get(day) ?? [];
      list.push(event);
      map.set(day, list);
    }
    return map;
  }, [events, activeEraId, year, month]);

  const selectedEvents = selectedDay
    ? dayEvents.get(selectedDay.calendarDay) ?? []
    : [];

  async function forge(kind: CalendarPresetId) {
    setForging(true);
    setMessage('');
    try {
      const preset = calendarPreset(kind);
      if (kind === 'blank') preset.name = 'تقویم جهان';
      const saved = await saveCalendar(world, preset);
      onForged(saved);
      setEraId(saved.eras[0]?.id ?? '');
      setYear(1);
      setMonth(1);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ساخت تقویم ناموفق بود.');
    } finally {
      setForging(false);
    }
  }

  if (!calendar) {
    return <div className="chronicle-forge" aria-label="ساخت تقویم جهان">
      <h3>تقویم جهان خود را بسازید</h3>
      <p>با یک الگوی آماده شروع کنید یا تقویم خالی بسازید؛ بعداً می‌توانید همه جزئیات را تنظیم کنید.</p>
      {message && <p role="alert">{message}</p>}
      <div className="chronicle-forge-actions">
        <button type="button" className="primary-button" disabled={forging || busy}
          onClick={() => void forge('fantasy12')}>۱۲ ماههٔ افسانه‌ای</button>
        <button type="button" className="secondary-button" disabled={forging || busy}
          onClick={() => void forge('lunar')}>قمری ۱۳×۲۸</button>
        <button type="button" className="secondary-button" disabled={forging || busy}
          onClick={() => void forge('blank')}>سفارشی خالی</button>
      </div>
    </div>;
  }

  const days = monthInfo?.days ?? 0;
  const lead = 0;

  return <div className="chronicle-calendar">
    <div className="chronicle-toolbar">
      <div className="chronicle-cal-nav">
        <label>عصر
          <select value={activeEraId} onChange={event => { setEraId(event.target.value); onSelectDay(undefined); }}>
            {calendar.eras.map(era => <option key={era.id} value={era.id}>{era.name}</option>)}
          </select>
        </label>
        <label>سال
          <input type="number" min={1} value={year}
            onChange={event => { setYear(Math.max(1, Number(event.target.value) || 1)); onSelectDay(undefined); }}/>
        </label>
        <div className="world-actions">
          <button type="button" className="icon-button" aria-label="ماه قبل" disabled={month <= 1}
            onClick={() => { setMonth(month - 1); onSelectDay(undefined); }}><ChevronRight size={16}/></button>
          <strong>{monthInfo?.name ?? '—'}</strong>
          <button type="button" className="icon-button" aria-label="ماه بعد" disabled={month >= calendar.months.length}
            onClick={() => { setMonth(month + 1); onSelectDay(undefined); }}><ChevronLeft size={16}/></button>
        </div>
      </div>
      <div className="world-actions">
        <button type="button" className="secondary-button" onClick={onOpenSettings}>
          <Settings2 size={15}/> تنظیمات تقویم
        </button>
      </div>
    </div>
    {calendar.counts?.byEra?.length ? <p className="chronicle-meta-row">
      <CalendarDays size={14}/>
      {calendar.counts.byEra.map(row => {
        const era = calendar.eras.find(item => item.id === row.eraId);
        return <span key={row.eraId}>{era?.name ?? 'عصر'}: {row.count.toLocaleString('fa-IR')}</span>;
      })}
    </p> : null}
    <div className="chronicle-cal-grid" style={{ ['--chronicle-weekdays' as string]: String(weekdays.length) }}>
      {weekdays.map(day => <div key={day} className="chronicle-weekday">{day}</div>)}
      {Array.from({ length: lead }, (_, i) => <div key={'pad-' + i} className="chronicle-day is-empty"/>)}
      {Array.from({ length: days }, (_, index) => {
        const day = index + 1;
        const date: CalendarDate = {
          calendarEraId: activeEraId, calendarYear: year, calendarMonth: month, calendarDay: day,
        };
        const rows = dayEvents.get(day) ?? [];
        const current = selectedDay?.calendarEraId === date.calendarEraId
          && selectedDay.calendarYear === date.calendarYear
          && selectedDay.calendarMonth === date.calendarMonth
          && selectedDay.calendarDay === date.calendarDay;
        return <button key={day} type="button" className="chronicle-day" aria-current={current ? 'true' : undefined}
          onClick={() => onSelectDay(date)}>
          <span className="chronicle-day-num">{day.toLocaleString('fa-IR')}</span>
          <span className="chronicle-day-dots">
            {rows.slice(0, 4).map(item =>
              <span key={item.id} style={item.color ? { background: item.color } : undefined} title={item.title}/>)}
          </span>
        </button>;
      })}
    </div>
    {selectedDay && <div className="chronicle-day-panel">
      <div className="world-section-header">
        <h4>{calendarLabel(calendar, selectedDay)?.label ?? 'روز انتخاب‌شده'}</h4>
        <button type="button" className="primary-button" disabled={busy}
          onClick={() => onCreateOnDay(selectedDay)}>
          <Plus size={15}/> رویداد در این روز
        </button>
      </div>
      {!selectedEvents.length ? <p className="world-notice">رویدادی در این روز نیست.</p> :
        <ul className="timeline-list">{selectedEvents.map(item =>
          <li key={item.id}>
            <button type="button" className="timeline-card" onClick={() => onSelectEvent(item.id)}>
              <strong dir="auto">{item.title}</strong>
              {item.summary && <small dir="auto">{item.summary}</small>}
            </button>
          </li>)}</ul>}
    </div>}
  </div>;
}
