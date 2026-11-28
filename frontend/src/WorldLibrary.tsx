import { Activity, Archive, ArchiveRestore, ArrowLeft, BookOpen, ChevronDown, Filter, Globe2, LayoutGrid, List, Map as MapIcon, MoreHorizontal, Network, Plus, RefreshCw, Search, Settings2, Trash2, UserRound, UsersRound } from 'lucide-react';
import { useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { SavedMap } from './account';
import LoadingSkeleton from './LoadingSkeleton';
import { dashboardPath, onRouteClick, worldPath, type Navigate } from './routes';
import WorldMapPreview from './WorldMapPreview';
import { worldDate, worldNumber, worldSectionKeys, worldSections } from './WorldNavigation';
import { matchWorldEntries, type World, type WorldView } from './worlds';
import './worldLibrary.css';

type Props = {
  worlds: World[];
  maps: SavedMap[];
  active?: World;
  mapId?: string | null;
  signedIn: boolean;
  loading: boolean;
  busy: boolean;
  message: string;
  heading: RefObject<HTMLHeadingElement | null>;
  form: ReactNode;
  navigate: Navigate;
  managementPath: (id: string) => string;
  onCreate: () => void;
  onSettings: (world: World) => void;
  onEditor: () => void;
  onRefresh: () => void;
  onArchive: (world: World) => void;
  onDelete: (world: World) => void;
  onOpenMap: (id: string) => void;
};

const sections = [
  ['dashboard', 'نمای کلی', Activity],
  ['stories', 'داستان‌ها و فصل‌ها', BookOpen],
  ['maps', 'نقشه‌ها', MapIcon],
  ['characters', 'شخصیت‌ها', UserRound],
  ['factions', 'گروه‌ها', UsersRound],
  ['boards', 'تخته روابط', Network],
] as const satisfies readonly (readonly [WorldView | 'dashboard', string, typeof MapIcon])[];

const subtitle = 'نقشه‌ها، مکان‌ها و پرونده‌های هر جهان';
const recentFirst = (a: SavedMap, b: SavedMap) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt);

function Thumbnail({ map }: { map?: SavedMap }) {
  return <div className="library-thumbnail afsan-thumb">
    <WorldMapPreview key={map && map.id + ':' + map.version} mapId={map?.id} version={map?.version}/>
  </div>;
}

function WorldCard({ world, cover, busy, navigate, onArchive, onDelete }: {
  world: World;
  cover?: SavedMap;
  busy: boolean;
  navigate: Navigate;
  onArchive: Props['onArchive'];
  onDelete: Props['onDelete'];
}) {
  const overviewHref = dashboardPath(world.id);

  return <li className="library-card afsan-card flex min-w-0 flex-col rounded-xl">
    <div className="library-card-cover relative h-28 overflow-hidden">
      <WorldMapPreview key={cover && cover.id + ':' + cover.version} mapId={cover?.id} version={cover?.version}/>
      <span className="library-card-emblem" aria-hidden="true"><Globe2 size={20}/></span>
      {cover && <time className="library-card-date" dateTime={cover.updatedAt} title="آخرین به‌روزرسانی نقشه">
        {worldDate.format(new Date(cover.updatedAt))}
      </time>}
    </div>
    <header className="relative z-10 -mt-5 min-w-0 px-4">
      <h2 className="text-base font-bold"><bdi>{world.name}</bdi></h2>
      <p className="truncate text-xs" dir="auto">{cover?.title || subtitle}</p>
    </header>
    <dl className="library-card-stats mx-4 mt-3 grid grid-cols-4 rounded-lg py-2 text-center">
      {worldSectionKeys.map(key => <div key={key} className="flex min-w-0 flex-col-reverse">
        <dt className="text-[11px]">{worldSections[key].label}</dt>
        <dd className="text-sm font-semibold">{world.counts ? worldNumber(world.counts[key]) : '—'}</dd>
      </div>)}
    </dl>
    <div className="mt-auto grid grid-cols-[1fr_auto] gap-2 p-4 pt-3">
      <a className="primary-button afsan-btn-primary" aria-label={'نمای کلی ' + world.name} href={overviewHref}
        onClick={event => onRouteClick(event, () => void navigate(overviewHref))}><Activity size={15}/> نمای کلی</a>
      <WorldCardActions world={world} busy={busy} onArchive={onArchive} onDelete={onDelete}/>
    </div>
  </li>;
}

function WorldCardActions({ world, busy, onArchive, onDelete }: {
  world: World;
  busy: boolean;
  onArchive: Props['onArchive'];
  onDelete: Props['onDelete'];
}) {
  const menuId = useId();
  const menu = useRef<HTMLDivElement>(null);

  return <>
    <button type="button" className="secondary-button" popoverTarget={menuId} disabled={busy}
      aria-label={'اقدامات ' + world.name}><MoreHorizontal size={17}/></button>
    <div id={menuId} ref={menu} popover="auto" dir="rtl" role="group" className="library-card-actions afsan-glass-panel"
      aria-label={'اقدامات ' + world.name}>
      <button className="secondary-button" type="button" disabled={busy} onClick={() => {
        menu.current?.hidePopover();
        onArchive(world);
      }}>
        {world.isArchived ? <><ArchiveRestore size={15}/> بازگردانی جهان</> : <><Archive size={15}/> بایگانی جهان</>}
      </button>
      {world.canDelete ? <button className="secondary-button library-delete-world" type="button" disabled={busy}
        onClick={() => {
          menu.current?.hidePopover();
          onDelete(world);
        }}><Trash2 size={15}/> حذف دائمی جهان</button>
        : <small>فقط جهان خالی را می‌توان حذف کرد.</small>}
    </div>
  </>;
}

export default function WorldLibrary({ worlds, maps, active, mapId, signedIn, loading, busy, message, heading,
  form, navigate, managementPath, onCreate, onSettings, onEditor, onRefresh, onOpenMap, onArchive, onDelete }: Props) {
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [havingMaps, setHavingMaps] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const filterId = useId();
  const recent = [...maps].sort(recentFirst);
  const worldNames = new Map(worlds.map(world => [world.id, world.name]));
  const covers = new Map<string, SavedMap>();
  for (const map of recent) {
    if (map.worldId && !covers.has(map.worldId)) covers.set(map.worldId, map);
  }
  const listedWorlds = worlds.filter(world => Boolean(world.isArchived) === showArchived);
  const visible = matchWorldEntries(listedWorlds.map(world => ({ ...world, aliases: [] })), query)
    .filter(world => !havingMaps || (world.counts?.maps ?? Number(covers.has(world.id))) > 0);
  const link = (href: string) => ({ href, onClick: (event: React.MouseEvent<HTMLAnchorElement>) =>
    onRouteClick(event, () => void navigate(href)) });
  const mapWorld = (map: SavedMap) => worldNames.get(map.worldId ?? '') ?? 'بدون جهان';

  return <main dir="rtl" className="world-workspace world-library afsan-ambient-bg" aria-labelledby="world-workspace-title">
    <div className="library-layout min-h-full">
      <nav className="library-rail afsan-sidebar flex flex-col items-center gap-2 py-5" aria-label="ناوبری جهان فعال">
        {sections.map(([section, label, Icon]) => {
          const props = { title: label, 'aria-label': label, className: 'library-icon-button',
            'data-highlighted': section === 'maps' || undefined };
          return active ? <a key={section} {...props}
            {...link(section === 'dashboard' ? dashboardPath(active.id) : worldPath(active.id, section))}><Icon size={19}/></a>
            : <button key={section} type="button" disabled {...props}><Icon size={19}/></button>;
        })}
        <button className="library-icon-button" title="تنظیمات جهان" aria-label="تنظیمات جهان" type="button"
          disabled={!active || busy} onClick={() => active && onSettings(active)}><Settings2 size={19}/></button>
      </nav>
      <aside className="library-spotlight afsan-sidebar" aria-label="جهان فعال">
        {loading ? <LoadingSkeleton label="در حال دریافت جهان فعال…"/> : active ? <>
          <Thumbnail map={covers.get(active.id)}/>
          <h2 dir="auto">{active.name}</h2>
          <p>{subtitle}</p>
          <a className="secondary-button" {...link(managementPath(active.id))}>رفتن به جهان <ArrowLeft size={15}/></a>
        </> : <p>جهان فعالی وجود ندارد.</p>}
      </aside>
      <div className="library-main min-w-0">
        <header className="library-hero afsan-glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl">
          <div className="flex items-center gap-3">
            <span className="library-emblem"><Globe2 size={27}/></span>
            <div>
              <h1 id="world-workspace-title" ref={heading} tabIndex={-1}>جهان‌ها</h1>
              <p>{subtitle}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {signedIn && <button type="button" className="primary-button" disabled={busy} onClick={onCreate}><Plus size={16}/> جهان تازه</button>}
            <button type="button" className="secondary-button" disabled={busy} onClick={onEditor}>بازگشت به ویرایشگر نقشه <ArrowLeft size={16}/></button>
          </div>
        </header>
        {!signedIn ? <p className="world-notice mt-4">برای ساخت جهان و ذخیرهٔ مکان‌ها، از بخش حساب کاربری وارد شوید.</p> :
          <fieldset className="world-body" disabled={busy} aria-busy={busy}>
            {form}
            <section aria-label="جهان‌های من">
              <div className="library-toolbar flex flex-wrap items-center gap-2">
                <label className="library-search">
                  <Search size={16} aria-hidden="true"/>
                  <input type="search" aria-label="جست‌وجوی جهان" placeholder="جست‌وجوی جهان" value={query}
                    onChange={event => setQuery(event.target.value)}/>
                </label>
                <details className="library-filter">
                  <summary className="secondary-button" aria-controls={filterId}><Filter size={15}/> فیلترها <ChevronDown size={13}/></summary>
                  <div id={filterId} className="library-filter-menu">
                    <label><input type="checkbox" checked={havingMaps} onChange={event => setHavingMaps(event.target.checked)}/> فقط جهان‌های دارای نقشه</label>
                  </div>
                </details>
                <button className="secondary-button" type="button" aria-pressed={showArchived}
                  onClick={() => setShowArchived(value => !value)}><Archive size={15}/> بایگانی</button>
                <div className="ms-auto flex gap-1" role="group" aria-label="چیدمان جهان‌ها">
                  <button className="library-icon-button" type="button" aria-label="نمای شبکه‌ای" aria-pressed={view === 'grid'} onClick={() => setView('grid')}><LayoutGrid size={17}/></button>
                  <button className="library-icon-button" type="button" aria-label="نمای فهرستی" aria-pressed={view === 'list'} onClick={() => setView('list')}><List size={17}/></button>
                </div>
              </div>
              {loading ? <LoadingSkeleton label="در حال دریافت جهان‌ها…" variant="list"/> : visible.length ? (
                <ul className="library-cards grid gap-3" data-view={view}>
                  {visible.map(world => <WorldCard key={world.id} world={world} cover={covers.get(world.id)}
                    busy={busy} navigate={navigate} onArchive={onArchive} onDelete={onDelete}/>)}
                </ul>
              ) : <p className="world-notice">{query || havingMaps ? 'جهانی با این جست‌وجو یا فیلتر پیدا نشد.' : showArchived ? 'جهان بایگانی‌شده‌ای وجود ندارد.' : 'جهان فعالی وجود ندارد.'}</p>}
            </section>
            <section className="library-maps" aria-labelledby="library-maps-title">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="library-maps-title" className="flex items-center gap-2"><MapIcon size={20}/> نقشه‌های ذخیره‌شده</h2>
                <button className="secondary-button" type="button" onClick={onRefresh}><RefreshCw size={15}/> تازه‌سازی نقشه‌ها</button>
              </div>
              {loading ? <LoadingSkeleton label="در حال دریافت نقشه‌ها…" variant="list"/> : maps.length ? <ul className="grid gap-2">
                {maps.map(map => <li className="library-map-row afsan-row rounded-xl" id={'world-map-' + map.id} key={map.id}>
                  <Thumbnail map={map}/>
                  <div className="min-w-0"><h3 dir="auto">{map.title}</h3><p dir="auto">{mapWorld(map)}</p></div>
                  <div className="library-map-meta"><time dateTime={map.updatedAt}>{worldDate.format(new Date(map.updatedAt))}</time>
                    {map.id === mapId && <span>باز در ویرایشگر</span>}</div>
                  <button className="primary-button" type="button" aria-label={'باز کردن نقشهٔ ' + map.title}
                    onClick={() => onOpenMap(map.id)}>باز کردن نقشه</button>
                </li>)}
              </ul> : <p className="world-notice">هنوز نقشه‌ای ذخیره نکرده‌اید. در ویرایشگر نقشه بسازید یا یک جهان تازه بسازید.</p>}
            </section>
          </fieldset>}
        {(message || (busy && !loading)) && <p className="world-status" role="status">{busy ? 'در حال دریافت یا ذخیره…' : message}</p>}
      </div>
      <aside className="library-activity afsan-sidebar" aria-labelledby="library-activity-title">
        <h2 id="library-activity-title">آخرین فعالیت‌ها</h2>
        {loading ? <LoadingSkeleton label="در حال دریافت فعالیت‌ها…"/> : !recent.length ? <p>فعالیتی برای نمایش وجود ندارد.</p> :
          <ul>{recent.slice(0, 6).map(map => <li key={map.id}>
            <span className="library-emblem"><MapIcon size={18}/></span>
            <div className="min-w-0"><strong dir="auto">{map.title}</strong>
              <p dir="auto">{mapWorld(map)}</p>
              <time dateTime={map.updatedAt}>{worldDate.format(new Date(map.updatedAt))}</time></div>
          </li>)}</ul>}
      </aside>
    </div>
  </main>;
}
