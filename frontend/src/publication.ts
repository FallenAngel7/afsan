import { api, useAccount } from './account';

export type Era = { id: string; name: string; abbreviation: string; startYearOffset: number };
export type Month = { name: string; days: number };
export type CalendarCounts = {
  byEra: { eraId: string; count: number }[];
  byMonth: { eraId: string; year: number; month: number; count: number }[];
};
export type WorldCalendar = {
  name: string; eras: Era[]; months: Month[]; daysPerWeek: number; weekdays: string[] | null;
  counts?: CalendarCounts;
};
export type CalendarDate = { calendarEraId: string; calendarYear: number; calendarMonth: number; calendarDay: number };
export const sectionLabels = {
  maps: 'نقشه‌ها', places: 'مکان‌ها', characters: 'شخصیت‌ها', groups: 'گروه‌ها',
  customEntities: 'پرونده‌های سفارشی', events: 'گاه‌شمار', stories: 'داستان‌ها',
} as const;
export type ShareSection = keyof typeof sectionLabels;
export type ShareSections = Record<ShareSection, boolean>;
export type ShareSettings = {
  title: string; accessMode: 'public' | 'password'; maxStoryId: string | null; maxChapterOrder: number | null;
  maxTimelineSortOrder: number | null; allowedSections: ShareSections;
};
export type ShareLink = ShareSettings & { id: string; slug: string; createdAt: string };
const worldPath = (world: string) => '/worlds/' + world;
export const calendarPath = (world: string) => worldPath(world) + '/calendar';
export const sharePath = (world: string, id?: string) => worldPath(world) + '/share-links' + (id ? '/' + id : '');
export const loadCalendar = (world: string, signal?: AbortSignal) => api<WorldCalendar | undefined>(calendarPath(world), { signal });

export function saveCalendar(world: string, calendar: WorldCalendar, signal?: AbortSignal) {
  const { counts: _counts, ...body } = calendar;
  return api<WorldCalendar>(calendarPath(world), {
    method: 'PUT', body: JSON.stringify(body), signal,
  });
}

export function calendarLabel(calendar: WorldCalendar, date: CalendarDate) {
  const index = calendar.eras.findIndex(era => era.id === date.calendarEraId);
  const era = calendar.eras[index];
  const month = calendar.months[date.calendarMonth - 1];
  if (!era || !month || date.calendarYear < 1 || date.calendarDay < 1 || date.calendarDay > month.days) return undefined;
  const year = era.startYearOffset + date.calendarYear - 1;
  if (calendar.eras[index + 1] && year >= calendar.eras[index + 1].startYearOffset) return undefined;
  return {
    label: date.calendarDay.toLocaleString('fa-IR', { useGrouping: false }) + ' ' + month.name + ' ' +
      date.calendarYear.toLocaleString('fa-IR', { useGrouping: false }) + ' ' + era.abbreviation,
    sort: year * calendar.months.reduce((sum, item) => sum + item.days, 0) +
      calendar.months.slice(0, date.calendarMonth - 1).reduce((sum, item) => sum + item.days, 0) + date.calendarDay - 1,
  };
}

export function emptyCalendar(): WorldCalendar {
  return {
    name: '', daysPerWeek: 7, weekdays: null,
    eras: [{ id: crypto.randomUUID(), name: '', abbreviation: '', startYearOffset: 0 }],
    months: [{ name: '', days: 30 }],
  };
}

export type CalendarPresetId = 'fantasy12' | 'lunar' | 'blank';

export function calendarPreset(kind: CalendarPresetId): WorldCalendar {
  if (kind === 'lunar') {
    return {
      name: 'تقویم قمری',
      daysPerWeek: 7,
      weekdays: ['یکم', 'دوم', 'سوم', 'چهارم', 'پنجم', 'ششم', 'هفتم'],
      eras: [{ id: crypto.randomUUID(), name: 'عصر ماه', abbreviation: 'ق.م', startYearOffset: 0 }],
      months: Array.from({ length: 13 }, (_, i) => ({
        name: 'ماه ' + (i + 1).toLocaleString('fa-IR'), days: 28,
      })),
    };
  }
  if (kind === 'blank') return emptyCalendar();
  const persianMonths = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  return {
    name: 'تقویم افسانه',
    daysPerWeek: 7,
    weekdays: ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'],
    eras: [
      { id: crypto.randomUUID(), name: 'عصر کهن', abbreviation: 'ک', startYearOffset: 0 },
      { id: crypto.randomUUID(), name: 'عصر نو', abbreviation: 'ن', startYearOffset: 1000 },
    ],
    months: persianMonths.map((name, i) => ({ name, days: i < 6 ? 31 : i < 11 ? 30 : 29 })),
  };
}

export async function downloadPublication(world: string, story: string | undefined, payload: object, signal: AbortSignal) {
  const path = story ? '/stories/' + story + '/export' : '/export-bible';
  const token = useAccount.getState().token;
  const response = await fetch('/api' + worldPath(world) + path, {
    method: 'POST', signal, body: JSON.stringify(payload),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  }).catch(error => {
    if (signal.aborted) throw error;
    throw new Error('ارتباط با سرور برای دانلود فایل برقرار نشد.');
  });
  if (!response.ok) {
    if (response.status === 401 && useAccount.getState().token === token) useAccount.getState().logout();
    const error = await response.json().catch(() => ({})) as { message?: string };
    throw new Error(error.message || 'آماده‌سازی فایل ناموفق بود.');
  }
  const header = response.headers.get('Content-Disposition') ?? '';
  const encoded = header.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const fallback = header.match(/filename="?([^";]+)/i)?.[1] ?? 'afsan';
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  try { link.download = encoded ? decodeURIComponent(encoded) : fallback; }
  catch { link.download = fallback; }
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
