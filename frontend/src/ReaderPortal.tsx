import LoadingSkeleton from './LoadingSkeleton';
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { JSONContent } from '@tiptap/react';
import { BookOpen, LockKeyhole, Moon, Search, Sun } from 'lucide-react';
import { entityTypes, type EntityRef, type EntityType } from './connectedLore';
import { sectionLabels, type ShareSection, type ShareSections } from './publication';
import type { PublicMap } from './ReaderMap';
import './publication.css';

const LoreEditor = lazy(() => import('./LoreEditor'));
const ReaderMap = lazy(() => import('./ReaderMap'));
type Entry = EntityRef & { name: string };
type Chapter = { id: string; title: string; orderIndex: number };
type Story = { id: string; title: string; chapters: Chapter[] };
type TimelineEntry = { id: string; name: string; era?: string; dateLabel?: string; sortOrder: number };
type Overview = {
  worldTitle: string; title: string; allowedSections: ShareSections; maxStoryId?: string; maxChapterOrder?: number;
  maps: Entry[]; entities: Entry[]; stories: Story[]; timeline: TimelineEntry[];
};
type EntityDetail = Entry & { summary?: string; dateLabel?: string; era?: string; contentJson?: JSONContent;
  relations: { source: Entry; target: Entry; label?: string; isBidirectional: boolean }[]; mentionedIn: Entry[] };
type ChapterDetail = Chapter & { storyId: string; contentJson?: JSONContent };
type Limits = { readerStoryId?: string; readerMaxChapter?: number; readerMaxSortOrder?: number };
type Target = { kind: 'chapter'; chapter: string; story: string } | { kind: 'entity'; entity: EntityRef };
type Detail = { kind: 'chapter'; item: ChapterDetail } | { kind: 'entity'; item: EntityDetail } | { kind: 'map'; item: PublicMap };
type Load<T> = { key: string; value?: T; error?: string; locked?: boolean };

class ReaderError extends Error {
  constructor(readonly code: number, message: string) { super(message); }
}
function limitsQuery(limits: Limits) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(limits)) if (value !== undefined) params.set(key, String(value));
  return params.size ? '?' + params.toString() : '';
}
async function read<T>(slug: string, path: string, signal: AbortSignal, password?: string): Promise<T> {
  const response = await fetch('/api/public/worlds/' + slug + path, {
    signal, cache: 'no-store', credentials: 'same-origin',
    ...(password === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }) }),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { message?: string };
    throw new ReaderError(response.status, error.message ?? (response.status === 404 ?
      'این پیوند یا نوشته در دسترس نیست.' : response.status === 429 ? 'کمی صبر کنید و دوباره تلاش کنید.' : 'دریافت اطلاعات ناموفق بود.'));
  }
  return response.status === 204 ? undefined as T : response.json();
}
const keyFor = (slug: string) => 'afsan-reader-shield:' + slug;
function storedLimits(slug: string): Limits {
  try {
    const value = JSON.parse(sessionStorage.getItem(keyFor(slug)) ?? '{}') as Limits;
    return {
      readerStoryId: typeof value.readerStoryId === 'string' ? value.readerStoryId : undefined,
      readerMaxChapter: Number.isInteger(value.readerMaxChapter) && value.readerMaxChapter! >= -1 ? value.readerMaxChapter : undefined,
      readerMaxSortOrder: Number.isFinite(value.readerMaxSortOrder) ? value.readerMaxSortOrder : undefined,
    };
  } catch { return {}; }
}
const tabTypes: Partial<Record<ShareSection, EntityType>> = { places: 1, characters: 2, groups: 3, customEntities: 8 };
const allTabs = Object.keys(sectionLabels) as ShareSection[];
function matching(text: string, query: string) {
  const normalize = (value: string) => value.toLocaleLowerCase().replaceAll('ي', 'ی').replaceAll('ك', 'ک').trim();
  return normalize(text).includes(normalize(query));
}

export default function ReaderPortal({ slug }: { slug: string }) {
  const [limits, setLimits] = useState<Limits>(() => storedLimits(slug));
  const [revision, setRevision] = useState(0);
  const [overview, setOverview] = useState<Load<Overview>>();
  const [detail, setDetail] = useState<Load<Detail>>();
  const [target, setTarget] = useState<Target>();
  const [tab, setTab] = useState<ShareSection>();
  const [query, setQuery] = useState('');
  const [dark, setDark] = useState(() => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches);
  const [password, setPassword] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [storyChoice, setStoryChoice] = useState('');
  const [chapterChoice, setChapterChoice] = useState(limits.readerMaxChapter == null ? '' : String(limits.readerMaxChapter + 1));
  const [timeChoice, setTimeChoice] = useState(String(limits.readerMaxSortOrder ?? ''));
  const shield = limitsQuery(limits);
  const requestKey = slug + shield + ':' + revision;
  const current = overview?.key === requestKey ? overview : undefined;
  const data = current?.value;
  const focused = useRef<HTMLElement>(null);
  const unlock = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void read<Overview>(slug, '/overview' + shield, controller.signal).then(value => {
      if (!controller.signal.aborted) setOverview({ key: requestKey, value });
    }).catch(error => {
      if (!controller.signal.aborted) setOverview({ key: requestKey, error: error.message, locked: error.code === 401 });
    });
    return () => controller.abort();
  }, [slug, shield, requestKey]);
  useEffect(() => () => unlock.current?.abort(), []);

  const detailPath = target?.kind === 'chapter' ? '/stories/' + target.story + '/chapters/' + target.chapter :
    target?.kind === 'entity' ? '/entities/' + target.entity.type + '/' + target.entity.id : '';
  const detailKey = requestKey + detailPath;
  useEffect(() => {
    if (!detailPath || !target || !data) return;
    const controller = new AbortController();
    const kind = target.kind === 'chapter' ? 'chapter' : target.entity.type === 4 ? 'map' : 'entity';
    void read<ChapterDetail | EntityDetail | PublicMap>(slug, detailPath + shield, controller.signal).then(item => {
      if (!controller.signal.aborted) setDetail({ key: detailKey, value: { kind, item } as Detail });
    }).catch(error => {
      if (controller.signal.aborted) return;
      if (error.code === 401) {
        setOverview({ key: requestKey, error: error.message, locked: true });
        setTarget(undefined);
      } else setDetail({ key: detailKey, error: error.message });
    });
    return () => controller.abort();
  }, [data, detailKey, detailPath, requestKey, shield, slug, target]);

  const visibleDetail = detail?.key === detailKey ? detail : undefined;
  useEffect(() => { if (visibleDetail?.value) focused.current?.focus(); }, [visibleDetail?.value]);
  const openEntity = useCallback((entity: EntityRef) => {
    if (!data) return;
    if (entity.type === 6) {
      const story = data.stories.find(row => row.chapters.some(chapter => chapter.id === entity.id));
      if (story) setTarget({ kind: 'chapter', story: story.id, chapter: entity.id });
    } else if (entity.type === 7) {
      setTarget(undefined); setTab('stories'); setQuery(data.stories.find(x => x.id === entity.id)?.title ?? '');
    } else setTarget({ kind: 'entity', entity });
  }, [data]);
  const mentionHref = useCallback(() => '#reader-detail', []);

  function apply(next: Limits) {
    try { sessionStorage.setItem(keyFor(slug), JSON.stringify(next)); } catch { /* current view still updates */ }
    setTarget(undefined);
    setDetail(undefined);
    setLimits(next);
  }

  async function submitPassword(event: FormEvent) {
    event.preventDefault();
    if (unlocking) return;
    const controller = new AbortController();
    unlock.current = controller;
    setUnlocking(true); setUnlockError('');
    try {
      await read(slug, '/unlock', controller.signal, password);
      setPassword('');
      setRevision(value => value + 1);
    } catch (error) { if (!controller.signal.aborted) setUnlockError(error instanceof Error ? error.message : 'باز کردن پیوند ناموفق بود.'); }
    finally { if (!controller.signal.aborted) setUnlocking(false); }
  }

  const story = data?.maxStoryId ?? (storyChoice || limits.readerStoryId || data?.stories[0]?.id || '');
  const enabled = data ? allTabs.filter(key => data.allowedSections[key]) : [];
  const active = tab && enabled.includes(tab) ? tab : enabled[0];
  return <main className="reader-portal" dir="rtl" data-theme={dark ? 'dark' : 'light'}>
    <header className="reader-toolbar afsan-glass-panel">
      <div className="reader-brand"><BookOpen size={22}/><strong dir="auto">{data?.worldTitle ?? 'کتاب‌خوان افسان'}</strong></div>
      {data && <label className="reader-search"><Search size={17}/><input type="search" dir="auto" value={query}
        onChange={event => { setQuery(event.target.value); setTarget(undefined); }} aria-label="جست‌وجو در محتوای خواندنی" placeholder="جست‌وجو"/></label>}
      <button type="button" aria-label={dark ? 'نمای روشن' : 'نمای تاریک'} onClick={() => setDark(value => !value)}>{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
    </header>
    {!current ? <LoadingSkeleton label="در حال دریافت دفتر جهان…" variant="detail"/> : current.locked ?
      <form className="reader-gate afsan-glass-panel" onSubmit={event => void submitPassword(event)}>
        <LockKeyhole size={26}/><h1>پیوند محافظت‌شده</h1>
        <label>رمز عبور<input type="password" autoComplete="current-password" required maxLength={128} value={password}
          onChange={event => setPassword(event.target.value)}/></label>
        {unlockError && <p role="alert">{unlockError}</p>}
        <button type="submit" disabled={unlocking}>باز کردن</button>
      </form> : !data ? <div className="reader-gate afsan-glass-panel"><p role="alert">{current.error}</p>
        <button type="button" onClick={() => { apply({}); setRevision(value => value + 1); }}>تلاش دوباره</button></div> : <>
      <header className="reader-title"><h1 dir="auto">{data.title}</h1></header>
      {(data.stories.length > 0 || limits.readerMaxChapter !== undefined || data.allowedSections.events) &&
        <details className="reader-shield" open={Object.values(limits).some(value => value !== undefined) || undefined}>
          <summary>سپر اسپویلر</summary>
          <form onSubmit={event => {
            event.preventDefault();
            apply({ readerStoryId: (chapterChoice !== '' ? story : storyChoice || limits.readerStoryId) || undefined,
              readerMaxChapter: story && chapterChoice !== '' ? Number(chapterChoice) - 1 : undefined,
              readerMaxSortOrder: timeChoice === '' ? undefined : Number(timeChoice) });
          }}>
            {data.stories.length > 0 && !data.maxStoryId && <label>داستان<select value={story}
              onChange={event => setStoryChoice(event.target.value)}>
              {data.stories.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
            </select></label>}
            {story && <label>تا کدام فصل خوانده‌اید؟<input type="number" placeholder="۰ برای پیش از فصل اول"
              min={0} max={data.maxChapterOrder == null ? undefined : data.maxChapterOrder + 1}
              value={chapterChoice} onChange={event => setChapterChoice(event.target.value)}/></label>}
            {data.allowedSections.events && <label>حد ترتیب زمانی<input type="number" step="any" value={timeChoice}
              onChange={event => setTimeChoice(event.target.value)}/></label>}
            <button type="submit">اعمال سپر</button>
            <button type="button" onClick={() => { setStoryChoice(''); setChapterChoice(''); setTimeChoice(''); apply({}); }}>پاک کردن محدودیت شخصی</button>
          </form>
        </details>}
      {enabled.length > 0 && <nav className="reader-tabs" aria-label="بخش‌های خواندنی">{enabled.map(key => <button
        type="button" key={key} aria-current={key === active ? 'page' : undefined} onClick={() => { setTab(key); setQuery(''); setTarget(undefined); }}>
        {sectionLabels[key]}
      </button>)}</nav>}
      <div className="reader-content">
        {!target && query.trim() && <SearchResults data={data} query={query} onOpen={openEntity}
          onChapter={(story, chapter) => setTarget({ kind: 'chapter', story, chapter })}/>}
        {!target && !query.trim() && active && <ReaderIndex data={data} tab={active} onOpen={openEntity}
          onChapter={(story, chapter) => setTarget({ kind: 'chapter', story, chapter })}/>}
        {!target && !query.trim() && !active && <p>بخشی برای خواندن در این پیوند فعال نیست.</p>}
        {target && <article id="reader-detail" className="reader-detail afsan-glass-panel" ref={focused} tabIndex={-1}>
          <button type="button" onClick={() => setTarget(undefined)}>بازگشت به فهرست</button>
          {!visibleDetail ? <LoadingSkeleton label="در حال دریافت…" variant="detail"/> : visibleDetail.error ? <p role="alert">{visibleDetail.error}</p> :
            visibleDetail.value && <DetailView detail={visibleDetail.value} slug={slug} onOpen={openEntity} mentionHref={mentionHref}/>}
        </article>}
      </div>
    </>}
  </main>;
}

function SearchResults({ data, query, onOpen, onChapter }: {
  data: Overview; query: string; onOpen: (entry: EntityRef) => void; onChapter: (story: string, chapter: string) => void;
}) {
  const entities = [...data.entities, ...data.maps, ...data.timeline.map(row => ({ type: 5 as const, id: row.id, name: row.name }))]
    .filter(row => matching(row.name, query));
  const chapters = data.stories.flatMap(story => story.chapters.filter(chapter =>
    matching(chapter.title, query) || matching(story.title, query)).map(chapter => ({ chapter, story })));
  if (!entities.length && !chapters.length) return <p>موردی پیدا نشد.</p>;
  return <ul className="reader-index">
    {entities.map(row => <li key={row.type + ':' + row.id}>
      <button type="button" onClick={() => onOpen(row)}><bdi>{row.name}</bdi></button> <small>{entityTypes[row.type].label}</small>
    </li>)}
    {chapters.map(({ chapter, story }) => <li key={chapter.id}>
      <button type="button" onClick={() => onChapter(story.id, chapter.id)}><bdi>{chapter.title}</bdi></button> <small dir="auto">{story.title}</small>
    </li>)}
  </ul>;
}

function ReaderIndex({ data, tab, onOpen, onChapter }: {
  data: Overview; tab: ShareSection; onOpen: (entry: EntityRef) => void;
  onChapter: (story: string, chapter: string) => void;
}) {
  if (tab === 'stories') {
    const rows = data.stories;
    return rows.length ? <div className="reader-index">{rows.map(story => <section key={story.id}><h2 dir="auto">{story.title}</h2>
      <ol>{story.chapters.map(chapter => <li key={chapter.id} value={chapter.orderIndex + 1}>
        <button type="button" onClick={() => onChapter(story.id, chapter.id)}><bdi>{chapter.title}</bdi></button>
      </li>)}</ol></section>)}</div> : <p>فصلی در این محدوده پیدا نشد.</p>;
  }
  if (tab === 'events') {
    const rows = data.timeline;
    return rows.length ? <ol className="reader-timeline">{rows.map(row => <li key={row.id}>
      <button type="button" onClick={() => onOpen({ type: 5, id: row.id })}><bdi>{row.name}</bdi></button>
      <small>{[row.era, row.dateLabel].filter(Boolean).join(' · ')}</small>
    </li>)}</ol> : <p>رویدادی در این محدوده پیدا نشد.</p>;
  }
  const rows = tab === 'maps' ? data.maps : data.entities.filter(row => row.type === tabTypes[tab]);
  return rows.length ? <ul className="reader-index">{rows.map(row => <li key={row.id}>
    <button type="button" onClick={() => onOpen(row)}><bdi>{row.name}</bdi></button>
  </li>)}</ul> : <p>موردی پیدا نشد.</p>;
}

function DetailView({ detail, slug, onOpen, mentionHref }: {
  detail: Detail; slug: string; onOpen: (entry: EntityRef) => void; mentionHref: () => string;
}) {
  if (detail.kind === 'map') return <Suspense fallback={<LoadingSkeleton label="در حال آماده‌سازی نقشه…" variant="map"/>}>
    <ReaderMap map={detail.item} onOpen={onOpen}/>
  </Suspense>;
  const { item } = detail;
  return <>
    <h2 dir="auto">{'name' in item ? item.name : item.title}</h2>
    {'name' in item && <>{item.dateLabel && <p>{item.dateLabel}</p>}{item.summary && <p dir="auto">{item.summary}</p>}</>}
    {item.contentJson && <Suspense fallback={<LoadingSkeleton label="در حال آماده‌سازی متن…" variant="editor"/>}>
      <LoreEditor key={item.id} world={slug} value={item.contentJson} onOpen={onOpen} mentionHref={mentionHref}/>
    </Suspense>}
    {detail.kind === 'entity' && <>
      {detail.item.relations.length > 0 && <section><h3>روابط</h3><ul>{detail.item.relations.map((relation, i) => {
        const other = relation.source.id === item.id ? relation.target : relation.source;
        return <li key={other.id + ':' + i}><button type="button" onClick={() => onOpen(other)}>
          <bdi>{other.name}</bdi></button> <small>{relation.label ?? entityTypes[other.type].label}</small></li>;
      })}</ul></section>}
      {detail.item.mentionedIn.length > 0 && <section><h3>ارجاع‌ها</h3><ul>{detail.item.mentionedIn.map(entry => <li
        key={entry.type + ':' + entry.id}><button type="button" onClick={() => onOpen(entry)}><bdi>{entry.name}</bdi></button></li>)}</ul></section>}
    </>}
  </>;
}
