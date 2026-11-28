import { describe, expect, it } from 'vitest';
import { calendarLabel, type WorldCalendar } from './publication';
import { parseRoute } from './routes';

describe('publication calendars and routes', () => {
  const calendar: WorldCalendar = {
    name: 'تقویم', daysPerWeek: 7, weekdays: null,
    eras: [{ id: 'first', name: 'آغاز', abbreviation: 'آغ', startYearOffset: -2 },
      { id: 'second', name: 'نو', abbreviation: 'نو', startYearOffset: 0 }],
    months: [{ name: 'سپید', days: 30 }, { name: 'زرین', days: 20 }],
  };

  it('matches server chronology at an era boundary', () => {
    expect(calendarLabel(calendar, { calendarEraId: 'first', calendarYear: 2, calendarMonth: 2, calendarDay: 20 }))
      .toEqual({ label: '۲۰ زرین ۲ آغ', sort: -1 });
    expect(calendarLabel(calendar, { calendarEraId: 'second', calendarYear: 1, calendarMonth: 1, calendarDay: 1 })?.sort).toBe(0);
    expect(calendarLabel(calendar, { calendarEraId: 'first', calendarYear: 3, calendarMonth: 1, calendarDay: 1 })).toBeUndefined();
    expect(calendarLabel(calendar, { calendarEraId: 'second', calendarYear: 1, calendarMonth: 2, calendarDay: 21 })).toBeUndefined();
  });

  it('recognizes only a reader slug at the public route', () => {
    const slug = '01ab'.repeat(8);
    expect(parseRoute('/w/' + slug)).toEqual({ kind: 'reader', slug });
    expect(parseRoute('/w/' + slug + '/edit')).toEqual({ kind: 'missing' });
    expect(parseRoute('/w/short')).toEqual({ kind: 'missing' });
  });
});
