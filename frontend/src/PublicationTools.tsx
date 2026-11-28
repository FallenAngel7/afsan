import LoadingSkeleton from './LoadingSkeleton';
import { CalendarDays, Download, Link2, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api } from './account';
import { useActionDialog } from './ActionDialog';
import { listChapters, listEvents, listStories, type ChapterSummary, type StorySummary, type WorldEventSummary } from './timeline';
import {
  calendarPath, downloadPublication, emptyCalendar, loadCalendar, saveCalendar, sectionLabels, sharePath,
  type ShareLink, type ShareSection, type ShareSettings, type WorldCalendar,
} from './publication';
import './publication.css';

const sections = Object.keys(sectionLabels) as ShareSection[];
const bibleTypes = sections.filter(key => key !== 'maps' && key !== 'stories');
const errorText = (error: unknown) => error instanceof Error ? error.message : 'درخواست ناموفق بود.';
const json = (method: string, body: object) => ({ method, body: JSON.stringify(body) });
const emptyShare = (): ShareSettings => ({
  title: '', accessMode: 'public', maxStoryId: null, maxChapterOrder: null, maxTimelineSortOrder: null,
  allowedSections: { maps: false, places: false, characters: false, groups: false, customEntities: false, events: false, stories: false },
});

export function PublicationActions({ world, beforeCalendar, calendarSaved }: {
  world: string; beforeCalendar: () => Promise<boolean>; calendarSaved: () => void;
}) {
  const [panel, setPanel] = useState<'calendar' | 'share' | 'export'>();
  const close = () => setPanel(undefined);
  return <>
    <button type="button" className="secondary-button" aria-haspopup="dialog" onClick={async () => {
      if (await beforeCalendar()) setPanel('calendar');
    }}><CalendarDays size={16}/> تقویم جهان</button>
    <button type="button" className="secondary-button" aria-haspopup="dialog" onClick={() => setPanel('share')}><Link2 size={16}/> اشتراک‌گذاری</button>
    <button type="button" className="secondary-button" aria-haspopup="dialog" onClick={() => setPanel('export')}><Download size={16}/> خروجی دفتر جهان</button>
    {panel === 'calendar' && <CalendarDialog world={world} close={close} saved={calendarSaved}/>}
    {panel === 'share' && <ShareDialog world={world} close={close}/>}
    {panel === 'export' && <ExportDialog world={world} close={close}/>}
  </>;
}

export function ManuscriptExport({ world, story, chapters, disabled }: {
  world: string; story: string; chapters: ChapterSummary[]; disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="secondary-button" disabled={disabled || !chapters.length} aria-haspopup="dialog"
      onClick={() => setOpen(true)}><Download size={16}/> خروجی</button>
    {open && <ExportDialog world={world} story={story} chapters={chapters} close={() => setOpen(false)}/>}
  </>;
}

function Dialog({ title, close, busy, dirty, children }: {
  title: string; close: () => void; busy?: boolean; dirty?: boolean; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const name = useId();
  const ask = useActionDialog();
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  async function dismiss() {
    if (busy || dirty && !await ask({ title: 'کنار گذاشتن تغییرات',
      message: 'تغییرات ذخیره‌نشده کنار گذاشته شوند؟', actionLabel: 'کنار گذاشتن' })) return;
    dialog.current?.close();
  }
  return <dialog ref={dialog} className="action-dialog publication-dialog" dir="rtl" aria-labelledby={name}
    onCancel={event => { event.preventDefault(); void dismiss(); }} onClose={close}>
    <header><h2 id={name}>{title}</h2><button type="button" className="icon-button" disabled={busy}
      aria-label="بستن" onClick={() => void dismiss()}><X size={18}/></button></header>
    {children}
  </dialog>;
}

export function CalendarDialog({ world, close, saved }: { world: string; close: () => void; saved: () => void }) {
  const [calendar, setCalendar] = useState<WorldCalendar>();
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void loadCalendar(world, controller.signal).then(value => setCalendar(value ?? emptyCalendar()))
      .catch(error => { if (!controller.signal.aborted) setMessage(errorText(error)); });
    return () => controller.abort();
  }, [world]);
  function change(next: Partial<WorldCalendar>) {
    setCalendar(current => current && { ...current, ...next });
    setDirty(true);
    setMessage('');
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!calendar || busy) return;
    setBusy(true);
    try {
      await saveCalendar(world, calendar);
      saved();
      close();
    } catch (error) { setMessage(errorText(error)); }
    finally { setBusy(false); }
  }
  return <Dialog title="تقویم جهان" close={close} busy={busy} dirty={dirty}>
    {message && <p role="alert">{message}</p>}
    {!calendar ? !message && <LoadingSkeleton label="در حال دریافت تقویم…" variant="detail"/> : <form className="world-form" onSubmit={event => void save(event)}>
      <fieldset disabled={busy}>
        <label>نام تقویم<input required maxLength={150} value={calendar.name} onChange={event => change({ name: event.target.value })}/></label>
        <h3>عصرها</h3>
        {calendar.eras.map((era, index) => {
          function update(next: Partial<typeof era>) {
            change({ eras: calendar!.eras.map((item, i) => i === index ? { ...item, ...next } : item) });
          }
          return <div className="publication-row" key={era.id}>
            <label>نام عصر<input required maxLength={100} value={era.name} onChange={event => update({ name: event.target.value })}/></label>
            <label>کوتاه‌نوشت<input required maxLength={24} value={era.abbreviation} onChange={event => update({ abbreviation: event.target.value })}/></label>
            <label>سال آغاز<input required type="number" value={era.startYearOffset} onChange={event => update({ startYearOffset: Number(event.target.value) })}/></label>
            <button type="button" className="icon-button" aria-label="برداشتن عصر" disabled={calendar.eras.length === 1}
              onClick={() => change({ eras: calendar.eras.filter((_, i) => i !== index) })}><Trash2 size={15}/></button>
          </div>;
        })}
        <button type="button" className="secondary-button" onClick={() => change({ eras: [...calendar.eras,
          { id: crypto.randomUUID(), name: '', abbreviation: '', startYearOffset: (calendar.eras.at(-1)?.startYearOffset ?? -1) + 1 }] })}>
          <Plus size={15}/> عصر تازه
        </button>
        <h3>ماه‌ها</h3>
        {calendar.months.map((month, index) => <div className="publication-row" key={index}>
          <label>نام ماه<input required maxLength={40} value={month.name} onChange={event => change({ months: calendar.months.map(
            (item, i) => i === index ? { ...item, name: event.target.value } : item) })}/></label>
          <label>تعداد روز<input required type="number" min={1} max={1000} value={month.days} onChange={event => change({
            months: calendar.months.map((item, i) => i === index ? { ...item, days: Number(event.target.value) } : item),
          })}/></label>
          <button type="button" className="icon-button" aria-label="برداشتن ماه" disabled={calendar.months.length === 1}
            onClick={() => change({ months: calendar.months.filter((_, i) => i !== index) })}><Trash2 size={15}/></button>
        </div>)}
        <button type="button" className="secondary-button" onClick={() => change({ months: [...calendar.months, { name: '', days: 30 }] })}>
          <Plus size={15}/> ماه تازه
        </button>
        <label>روز در هر هفته<input required type="number" min={1} max={100} value={calendar.daysPerWeek} onChange={event => {
          const count = Number(event.target.value);
          change({ daysPerWeek: count, weekdays: calendar.weekdays && Array.from({ length: Math.max(0, Math.min(count, 100)) },
            (_, i) => calendar.weekdays?.[i] ?? '') });
        }}/></label>
        <label className="publication-check"><input type="checkbox" checked={calendar.weekdays !== null} onChange={event =>
          change({ weekdays: event.target.checked ?
            Array.from({ length: Math.max(0, Math.min(calendar.daysPerWeek, 100)) }, () => '') : null })}/> نام روزهای هفته</label>
        {calendar.weekdays?.map((day, index) => <label key={index}>روز {(index + 1).toLocaleString('fa-IR')}
          <input required maxLength={40} value={day} onChange={event => change({ weekdays: calendar.weekdays!.map(
            (item, i) => i === index ? event.target.value : item) })}/></label>)}
      </fieldset>
      <button className="primary-button" type="submit" disabled={busy || !dirty}>ذخیرهٔ تقویم</button>
    </form>}
  </Dialog>;
}

function ExportDialog({ world, story, chapters = [], close }: {
  world: string; story?: string; chapters?: ChapterSummary[]; close: () => void;
}) {
  const [format, setFormat] = useState('pdf');
  const [includeSummaries, setIncludeSummaries] = useState(true);
  const [includeToc, setIncludeToc] = useState(true);
  const [selected, setSelected] = useState<string[]>(story ? chapters.map(item => item.id) : bibleTypes);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function download(event: FormEvent) {
    event.preventDefault();
    if (busy || !selected.length) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setMessage('');
    try {
      await downloadPublication(world, story, story ? { format, includeSummaries, includeToc, chapterIds: selected } :
        { format, includeTypes: selected }, controller.signal);
      if (!controller.signal.aborted) close();
    } catch (error) { if (!controller.signal.aborted) setMessage(errorText(error)); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  const items = story ? chapters.map(x => [x.id, x.title]) : bibleTypes.map(x => [x, sectionLabels[x]]);
  return <Dialog title={story ? 'خروجی و چاپ دست‌نوشته' : 'خروجی و چاپ دفتر جهان'} close={close} busy={busy}>
    <form className="world-form" onSubmit={event => void download(event)}>
      <fieldset disabled={busy}>
        <label>قالب<select value={format} onChange={event => setFormat(event.target.value)}>
          <option value="pdf">PDF</option>
          {story ? <><option value="docx">DOCX</option><option value="markdown">Markdown</option></> :
            <option value="markdown_zip">Markdown (ZIP)</option>}
        </select></label>
        {story && <>
          <label className="publication-check"><input type="checkbox" checked={includeSummaries} onChange={event => setIncludeSummaries(event.target.checked)}/> خلاصه‌ها</label>
          <label className="publication-check"><input type="checkbox" checked={includeToc} onChange={event => setIncludeToc(event.target.checked)}/> فهرست</label>
        </>}
        <h3>{story ? 'فصل‌ها' : 'بخش‌های دفتر جهان'}</h3>
        {items.map(([id, label]) => <label className="publication-check" key={id}>
          <input type="checkbox" checked={selected.includes(id)} onChange={event => setSelected(current =>
            event.target.checked ? [...current, id] : current.filter(item => item !== id))}/><bdi>{label}</bdi>
        </label>)}
      </fieldset>
      {message && <p role="alert">{message}</p>}
      <button type="submit" className="primary-button" disabled={busy || !selected.length}>{busy ? 'در حال آماده‌سازی…' : 'دانلود فایل'}</button>
    </form>
  </Dialog>;
}

function ShareDialog({ world, close }: { world: string; close: () => void }) {
  const ask = useActionDialog();
  const [rows, setRows] = useState<ShareLink[]>([]);
  const [stories, setStories] = useState<StorySummary[]>([]);
  const [chapters, setChapters] = useState<ChapterSummary[]>([]);
  const [events, setEvents] = useState<WorldEventSummary[]>([]);
  const [edit, setEdit] = useState<ShareSettings>();
  const [editing, setEditing] = useState<string>();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const story = edit?.maxStoryId;
  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([api<ShareLink[]>(sharePath(world), { signal: controller.signal }), listStories(world, controller.signal),
      listEvents(world, {}, controller.signal)]).then(([links, storyRows, eventRows]) => {
      setRows(links); setStories(storyRows); setEvents(eventRows);
    }).catch(reason => { if (!controller.signal.aborted) setError(errorText(reason)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [world]);
  useEffect(() => {
    setChapters([]);
    if (!story) return;
    const controller = new AbortController();
    void listChapters(world, story, controller.signal).then(result => setChapters(result.filter(x => x.status === 'final')))
      .catch(reason => { if (!controller.signal.aborted) setError(errorText(reason)); });
    return () => controller.abort();
  }, [world, story]);
  function update(change: Partial<ShareSettings>) {
    setEdit(previous => previous && { ...previous, ...change });
    setDirty(true);
  }
  async function start(row?: ShareLink) {
    if (dirty && !await ask({ title: 'کنار گذاشتن تغییرات', message: 'ویرایش پیوند جاری کنار گذاشته شود؟', actionLabel: 'کنار گذاشتن' })) return;
    setEditing(row?.id);
    setEdit(row ?? emptyShare());
    setPassword('');
    setDirty(false);
    setStatus('');
    setError('');
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!edit || busy) return;
    setBusy(true); setError(''); setStatus('');
    try {
      const saved = await api<ShareLink>(sharePath(world, editing), json(editing ? 'PUT' : 'POST', { ...edit, password }));
      setRows(previous => [saved, ...previous.filter(row => row.id !== saved.id)]);
      setEdit(undefined); setDirty(false); setPassword('');
      setStatus('پیوند ذخیره شد.');
    } catch (reason) { setError(errorText(reason)); }
    finally { setBusy(false); }
  }
  async function revoke(row: ShareLink) {
    if (!await ask({ title: 'لغو پیوند', message: 'خوانندگان دیگر با این پیوند دسترسی نخواهند داشت.',
      actionLabel: 'لغو پیوند', destructive: true })) return;
    setBusy(true); setError(''); setStatus('');
    try {
      await api(sharePath(world, row.id), { method: 'DELETE' });
      setRows(previous => previous.filter(item => item.id !== row.id));
      if (editing === row.id) { setEdit(undefined); setDirty(false); setPassword(''); }
      setStatus('دسترسی پیوند لغو شد.');
    } catch (reason) { setError(errorText(reason)); }
    finally { setBusy(false); }
  }
  async function copy(slug: string) {
    try {
      await navigator.clipboard.writeText(new URL('/w/' + slug, location.origin).href);
      setStatus('پیوند کپی شد.');
    } catch (reason) { setError(errorText(reason)); }
  }
  return <Dialog title="اشتراک‌گذاری" close={close} busy={busy} dirty={dirty}>
    {error && <p role="alert">{error}</p>}
    {status && <p role="status">{status}</p>}
    {loading && <LoadingSkeleton label="در حال دریافت پیوندها…" variant="list"/>}
    <ul className="publication-links">{rows.map(row => <li key={row.id}>
      <strong dir="auto">{row.title}</strong>
      <a href={'/w/' + row.slug} target="_blank" rel="noreferrer">باز کردن</a>
      <button type="button" className="secondary-button" onClick={() => void copy(row.slug)}>کپی پیوند</button>
      <button type="button" className="secondary-button" disabled={busy} onClick={() => void start(row)}>ویرایش</button>
      <button type="button" className="secondary-button" disabled={busy || dirty} onClick={() => void revoke(row)}>لغو پیوند</button>
    </li>)}</ul>
    <button type="button" className="secondary-button" disabled={busy || loading} onClick={() => void start()}><Plus size={15}/> پیوند تازه</button>
    {edit && <form className="world-form" onSubmit={event => void save(event)}>
      <fieldset disabled={busy}>
        <label>عنوان پیوند<input required maxLength={200} value={edit.title} onChange={event => update({ title: event.target.value })}/></label>
        <label>دسترسی<select value={edit.accessMode} onChange={event => {
          update({ accessMode: event.target.value === 'password' ? 'password' : 'public' }); setPassword('');
        }}><option value="public">عمومی</option><option value="password">با رمز عبور</option></select></label>
        {edit.accessMode === 'password' && <label>رمز عبور<input type="password" autoComplete="new-password" minLength={12} maxLength={128}
          required={!rows.some(row => row.id === editing && row.accessMode === 'password')} value={password}
          onChange={event => { setPassword(event.target.value); setDirty(true); }}/></label>}
        <h3>بخش‌های قابل مشاهده</h3>
        {sections.map(section => <label className="publication-check" key={section}><input type="checkbox" checked={edit.allowedSections[section]}
          onChange={event => update({ allowedSections: { ...edit.allowedSections, [section]: event.target.checked } })}/>{sectionLabels[section]}</label>)}
        <p>در بخش داستان‌ها، فصل‌های نهایی در محدودهٔ سپر منتشر می‌شوند.</p>
        <h3>سپر اسپویلر</h3>
        <label>داستان<select value={edit.maxStoryId ?? ''} onChange={event => update({ maxStoryId: event.target.value || null, maxChapterOrder: null })}>
          <option value="">همهٔ داستان‌ها</option>{stories.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        {edit.maxStoryId && <label>آخرین فصل قابل مشاهده<select value={edit.maxChapterOrder ?? ''} onChange={event =>
          update({ maxChapterOrder: event.target.value === '' ? null : Number(event.target.value) })}>
          <option value="">همهٔ فصل‌های نهایی</option>
          {edit.maxChapterOrder != null && !chapters.some(row => row.orderIndex === edit.maxChapterOrder) &&
            <option value={edit.maxChapterOrder}>فصل {(edit.maxChapterOrder + 1).toLocaleString('fa-IR')}</option>}
          {chapters.map(item => <option key={item.id} value={item.orderIndex}>{item.title}</option>)}
        </select></label>}
        <label>حد ترتیب زمانی<input type="number" step="any" list="publication-event-cutoffs" value={edit.maxTimelineSortOrder ?? ''}
          onChange={event => update({ maxTimelineSortOrder: event.target.value === '' ? null : Number(event.target.value) })}/>
          <datalist id="publication-event-cutoffs">{events.map(event => <option key={event.id} value={event.sortOrder}>{event.title}</option>)}</datalist>
        </label>
      </fieldset>
      <button className="primary-button" type="submit" disabled={busy}>ذخیرهٔ پیوند</button>
    </form>}
  </Dialog>;
}
