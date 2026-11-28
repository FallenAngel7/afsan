import { Activity, ArrowLeft, BookOpen, Globe2, History, Map as MapIcon, MapPin, Network, PenLine, Plus, Shapes, UserRound, UsersRound } from 'lucide-react';
import type { CSSProperties } from 'react';
import { resolveLucideIcon } from './IconPicker';
import { dashboardPath, onRouteClick, worldPath, worldsPath, type Navigate } from './routes';
import type { CustomEntityType, WorldCounts, WorldView } from './worlds';

export const worldSections = {
  maps: { label: 'نقشه‌ها', icon: MapIcon },
  places: { label: 'مکان‌ها', icon: MapPin },
  characters: { label: 'شخصیت‌ها', icon: UserRound },
  factions: { label: 'گروه‌ها', icon: UsersRound },
} satisfies Record<keyof WorldCounts, { label: string; icon: typeof MapIcon }>;
export const worldSectionKeys = Object.keys(worldSections) as (keyof WorldCounts)[];
export const worldNumber = (value: number) => value.toLocaleString('fa-IR');
export const worldDate = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' });
const studioTabs = new Set<WorldView>(['boards', 'events', 'stories', 'customs']);

export default function WorldNavigation({ world, name, current, counts, navigate, onSection, customTypes, customTypeId, onNewCustomType, compact }: {
  world: string; name: string; current: WorldView | 'dashboard'; counts?: WorldCounts; navigate: Navigate;
  onSection?: (section: WorldView, typeId?: string) => void;
  customTypes?: CustomEntityType[];
  customTypeId?: string;
  onNewCustomType?: () => void;
  compact?: boolean;
}) {
  const compactCustoms = (customTypes?.length ?? 0) > 3;
  const sections = [
    ['dashboard', 'نمای کلی', Activity] as const,
    ...worldSectionKeys.map(key => [key, worldSections[key].label, worldSections[key].icon] as const),
  ];
  return <aside className={'world-navigation' + (compact ? ' is-compact' : '')} aria-label={compact ? 'ناوبری فشرده جهان' : undefined}>
    <a className="world-navigation-brand" href={worldsPath} title={name}
      onClick={event => onRouteClick(event, () => void navigate(worldsPath))}>
      <span><Globe2 size={20}/></span>
      <div><small>دفتر جهان</small><strong dir="auto">{name}</strong></div>
      <ArrowLeft size={15}/>
    </a>
    <nav aria-label="بخش‌های دفتر جهان">
      {sections.map(([key, label, Icon]) => {
        const href = key === 'dashboard' ? dashboardPath(world) : worldPath(world, key);
        return <a key={key} href={href} aria-current={current === key ? 'page' : undefined} title={label}
          onClick={event => onRouteClick(event, () => {
            if (key !== 'dashboard' && onSection) onSection(key);
            else void navigate(href);
          })}><Icon size={17}/><span>{label}</span>
          {counts && key !== 'dashboard' && !studioTabs.has(key as WorldView) &&
            <small>{worldNumber(counts[key as keyof WorldCounts])}</small>}</a>;
      })}
      {(customTypes?.length || onNewCustomType) && <>
        {compactCustoms ? <div className="world-nav-customs">
          <span className="world-nav-customs-label"><Shapes size={15}/> بخش‌های سفارشی</span>
          <select aria-label="بخش‌های سفارشی" value={current === 'customs' ? customTypeId ?? '' : ''}
            onChange={event => {
              const id = event.target.value;
              if (id && onSection) onSection('customs', id);
            }}>
            <option value="">انتخاب نوع…</option>
            {customTypes?.map(type => <option key={type.id} value={type.id}>{type.name}</option>)}
          </select>
        </div> : customTypes?.map(type => {
          const href = worldPath(world, 'customs', undefined, type.id);
          const TypeIcon = resolveLucideIcon(type.icon);
          return <a key={type.id} href={href}
            aria-current={current === 'customs' && customTypeId === type.id ? 'page' : undefined}
            onClick={event => onRouteClick(event, () => {
              if (onSection) onSection('customs', type.id);
              else void navigate(href);
            })} style={{ '--custom-type-color': type.color } as CSSProperties}>
            <TypeIcon size={17}/><span>{type.name}</span>
            {typeof type.entityCount === 'number' && <small>{worldNumber(type.entityCount)}</small>}
          </a>;
        })}
        {onNewCustomType && <button type="button" className="world-nav-new-type" title="نوع جدید"
          aria-label="نوع جدید" onClick={onNewCustomType}>
          <Plus size={15}/><span>نوع جدید</span>
        </button>}
      </>}
      <a href={worldPath(world, 'boards')} aria-current={current === 'boards' ? 'page' : undefined} title="تخته روابط"
        onClick={event => onRouteClick(event, () => {
          if (onSection) onSection('boards');
          else void navigate(worldPath(world, 'boards'));
        })}><Network size={17}/><span>تخته روابط</span></a>
      <a href={worldPath(world, 'events')} aria-current={current === 'events' ? 'page' : undefined} title="رویدادها"
        onClick={event => onRouteClick(event, () => {
          if (onSection) onSection('events');
          else void navigate(worldPath(world, 'events'));
        })}><History size={17}/><span>رویدادها</span></a>
      <a href={worldPath(world, 'stories')} aria-current={current === 'stories' ? 'page' : undefined} title="داستان‌ها"
        onClick={event => onRouteClick(event, () => {
          if (onSection) onSection('stories');
          else void navigate(worldPath(world, 'stories'));
        })}><PenLine size={17}/><span>داستان‌ها</span></a>
    </nav>
    <a className="world-navigation-library" href={worldsPath} title="همهٔ جهان‌ها"
      onClick={event => onRouteClick(event, () => void navigate(worldsPath))}>
      <BookOpen size={16}/><span>همهٔ جهان‌ها</span>
    </a>
  </aside>;
}
