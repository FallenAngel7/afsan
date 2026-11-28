import LoadingSkeleton from './LoadingSkeleton';
import { Archive, LayoutGrid, Plus, Table2 } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { faDigits } from './characters';
import {
  activeFacetCount, completenessChecklist, completenessLabels, emptyFacets, filterRoster, statusLabels, tierLabels, toggle,
  type CharacterRosterRow, type CharacterStatus, type CharacterTier, type RosterFacets,
} from './characterRosterData';
import { AvatarStudioLauncher } from './CharacterAvatarStudioModal';
import { LoreAvatar } from './LoreProfile';
import './characterRoster.css';

type View = 'cards' | 'table';
const viewKey = 'afsan.characters.view';
const tiers = Object.keys(tierLabels) as CharacterTier[];
const statuses = Object.keys(statusLabels) as CharacterStatus[];

function storedView(): View {
  try { return localStorage.getItem(viewKey) === 'table' ? 'table' : 'cards'; } catch { return 'cards'; }
}

export default function CharacterRoster({ rows, loading, createDisabled, onOpen, onCreate, worldId, onAvatarChanged }: {
  rows?: CharacterRosterRow[];
  loading: boolean;
  createDisabled: boolean;
  onOpen: (id: string) => void;
  onCreate: () => void;
  worldId?: string;
  onAvatarChanged?: () => void;
}) {
  const [view, setView] = useState<View>(storedView);
  const [query, setQuery] = useState('');
  const [facets, setFacets] = useState<RosterFacets>(emptyFacets);
  const all = useMemo(() => rows ?? [], [rows]);
  const factionOptions = useMemo(() => uniqueOptions(all.flatMap(row => row.factions)), [all]);
  const placeOptions = useMemo(() => uniqueOptions(all.flatMap(row =>
    row.homePlaceId && row.homePlaceName ? [{ id: row.homePlaceId, name: row.homePlaceName }] : [])), [all]);
  const visible = filterRoster(all, facets, query);
  const archivedCount = all.filter(row => row.isArchived).length;
  const narrowing = activeFacetCount(facets);

  function changeView(next: View) {
    setView(next);
    try { localStorage.setItem(viewKey, next); } catch { /* storage unavailable */ }
  }

  return <section className="character-roster" aria-label="فهرست شخصیت‌ها">
    <div className="roster-toolbar">
      <button type="button" className="primary-button" disabled={createDisabled} onClick={onCreate}><Plus size={15}/> شخصیت تازه</button>
      <label className="roster-search"><span className="visually-hidden">جست‌وجوی شخصیت</span>
        <input type="search" dir="auto" placeholder="جست‌وجوی نام یا نام دیگر…" value={query}
          onChange={event => setQuery(event.target.value)}/></label>
      <div className="roster-view-toggle" role="group" aria-label="نمای فهرست">
        <button type="button" aria-pressed={view === 'cards'} onClick={() => changeView('cards')}><LayoutGrid size={15}/> کارت‌ها</button>
        <button type="button" aria-pressed={view === 'table'} onClick={() => changeView('table')}><Table2 size={15}/> جدول</button>
      </div>
    </div>

    <div className="roster-facets" aria-label="فیلترها" role="group">
      {factionOptions.length > 0 && <FacetMenu label="گروه" options={factionOptions} selected={facets.factions}
        onToggle={id => setFacets({ ...facets, factions: toggle(facets.factions, id) })}/>}
      {placeOptions.length > 0 && <FacetMenu label="خانه" options={placeOptions} selected={facets.places}
        onToggle={id => setFacets({ ...facets, places: toggle(facets.places, id) })}/>}
      <span className="roster-facet-group" role="group" aria-label="سطح">
        {tiers.map(tier => <button key={tier} type="button" className="roster-pill" data-tier={tier}
          aria-pressed={facets.tiers.includes(tier)} onClick={() => setFacets({ ...facets, tiers: toggle(facets.tiers, tier) })}>
          {tierLabels[tier]}</button>)}
      </span>
      <span className="roster-facet-group" role="group" aria-label="وضعیت">
        {statuses.map(status => <button key={status} type="button" className="roster-pill" data-status={status}
          aria-pressed={facets.statuses.includes(status)}
          onClick={() => setFacets({ ...facets, statuses: toggle(facets.statuses, status) })}>{statusLabels[status]}</button>)}
      </span>
      <button type="button" className="roster-pill" aria-pressed={facets.missingAvatar}
        onClick={() => setFacets({ ...facets, missingAvatar: !facets.missingAvatar })}>بدون تصویر</button>
      <button type="button" className="roster-pill" aria-pressed={facets.unused}
        onClick={() => setFacets({ ...facets, unused: !facets.unused })}>بی‌حضور در داستان</button>
      <button type="button" className="roster-pill" aria-pressed={facets.archived} disabled={!archivedCount && !facets.archived}
        onClick={() => setFacets({ ...facets, archived: !facets.archived })}><Archive size={13}/> نمایش بایگانی‌شده‌ها
        {archivedCount > 0 && <small> ({faDigits(archivedCount)})</small>}</button>
      {(narrowing > 0 || facets.archived) && <button type="button" className="roster-clear" onClick={() => setFacets(emptyFacets)}>
        پاک کردن فیلترها{narrowing > 0 && ' (' + faDigits(narrowing) + ')'}</button>}
    </div>

    {loading && <LoadingSkeleton label="در حال دریافت فهرست…" variant="list"/>}
    {rows && <p className="roster-count" role="status">{faDigits(visible.length)} شخصیت
      {visible.length !== all.length && ' از ' + faDigits(all.length)}</p>}
    {rows && visible.length === 0 && <p>{all.length ? 'شخصیتی با این فیلترها پیدا نشد.' : 'هنوز شخصیتی ثبت نشده است.'}</p>}
    {visible.length > 0 && (view === 'cards'
      ? <ul className="roster-cards">{visible.map(row => <li key={row.id}>
        <CharacterCard row={row} onOpen={onOpen} worldId={worldId} onAvatarChanged={onAvatarChanged}/></li>)}</ul>
      : <CharacterTable rows={visible} onOpen={onOpen}/>)}
  </section>;
}

function uniqueOptions(items: { id: string; name: string }[]) {
  const byId = new Map<string, string>();
  for (const item of items) byId.set(item.id, item.name);
  return [...byId].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'fa'));
}

function FacetMenu({ label, options, selected, onToggle }: {
  label: string; options: { id: string; name: string }[]; selected: string[]; onToggle: (id: string) => void;
}) {
  return <details className="roster-facet-menu" data-active={selected.length > 0 || undefined}>
    <summary className="roster-pill">{label}{selected.length > 0 && ' (' + faDigits(selected.length) + ')'}</summary>
    <div className="roster-facet-options">{options.map(option => <label key={option.id}>
      <input type="checkbox" checked={selected.includes(option.id)} onChange={() => onToggle(option.id)}/>
      <bdi>{option.name}</bdi>
    </label>)}</div>
  </details>;
}

export function StatusPill({ status }: { status: CharacterStatus }) {
  return <span className="status-pill" data-status={status}>{statusLabels[status]}</span>;
}

export function TierBadge({ tier }: { tier: CharacterTier }) {
  return <span className="tier-badge" data-tier={tier}>{tierLabels[tier]}</span>;
}

function CharacterCard({ row, onOpen, worldId, onAvatarChanged }: {
  row: CharacterRosterRow; onOpen: (id: string) => void; worldId?: string; onAvatarChanged?: () => void;
}) {
  const shown = row.factions.slice(0, 3);
  return <article className="roster-card" data-archived={row.isArchived || undefined} data-tier={row.tier}>
    <button type="button" className="roster-card-open" onClick={() => onOpen(row.id)} aria-label={'باز کردن پروندهٔ ' + row.name}>
      <span className="tier-ring" data-tier={row.tier}><LoreAvatar name={row.name} url={row.avatarUrl} large/></span>
      <span className="roster-card-name"><bdi>{row.name}</bdi>
        {(row.subtitle || row.summary) && <small dir="auto">{row.subtitle || row.summary}</small>}</span>
    </button>
    <div className="roster-card-meta">
      <StatusPill status={row.status}/>
      <TierBadge tier={row.tier}/>
      {row.isArchived && <span className="archived-tag"><Archive size={12}/> بایگانی</span>}
    </div>
    {shown.length > 0 && <ul className="faction-badges" aria-label="گروه‌ها">
      {shown.map(item => <li key={item.id} title={item.role || undefined}><bdi>{item.name}</bdi></li>)}
      {row.factions.length > shown.length && <li>+{faDigits(row.factions.length - shown.length)}</li>}
    </ul>}
    <div className="roster-card-foot">
      <span className="appearance-count" data-empty={row.appearanceCount === 0 || undefined}>
        {row.appearanceCount ? faDigits(row.appearanceCount) + ' فصل' : 'بی‌حضور'}</span>
      {worldId && <AvatarStudioLauncher compact world={worldId} characterId={row.id} name={row.name}
        onChanged={() => onAvatarChanged?.()}/>}
      <CompletenessRing row={row}/>
    </div>
  </article>;
}

export function CompletenessRing({ row, size = 38 }: {
  row: Pick<CharacterRosterRow, 'completenessScore' | 'completenessTier' | 'completenessMissing'>; size?: number;
}) {
  const tipId = useId();
  const stroke = 4;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const missing = new Set(row.completenessMissing);
  return <span className="completeness">
    <button type="button" className="completeness-ring" data-tier={row.completenessTier} aria-describedby={tipId}
      aria-label={'کامل بودن ' + faDigits(row.completenessScore) + ' از ۱۰۰ · ' + completenessLabels[row.completenessTier]}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="completeness-track" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke}/>
        <circle className="completeness-value" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke}
          strokeDasharray={circumference} strokeDashoffset={circumference * (1 - row.completenessScore / 100)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}/>
      </svg>
      <span aria-hidden="true">{faDigits(row.completenessScore)}</span>
    </button>
    <span id={tipId} role="tooltip" className="completeness-tip">
      <strong>{completenessLabels[row.completenessTier]} · {faDigits(row.completenessScore)}٪</strong>
      <ul>{completenessChecklist.map(item => <li key={item.key} data-done={!missing.has(item.key) || undefined}>
        <span aria-hidden="true">{missing.has(item.key) ? '○' : '✓'}</span> {item.label}
        <small>{missing.has(item.key) ? '+' + faDigits(item.weight) : ''}</small>
      </li>)}</ul>
    </span>
  </span>;
}

type SortKey = 'name' | 'tier' | 'status' | 'factions' | 'home' | 'appearances' | 'completeness';
const tierOrder: Record<CharacterTier, number> = { Main: 0, Supporting: 1, Minor: 2, Historical: 3 };

function CharacterTable({ rows, onOpen }: { rows: CharacterRosterRow[]; onOpen: (id: string) => void }) {
  const [sort, setSort] = useState<{ key: SortKey; descending: boolean }>({ key: 'name', descending: false });
  const sorted = [...rows].sort((a, b) => {
    const value = compare(a, b, sort.key);
    return sort.descending ? -value : value;
  });
  const columns: [SortKey, string][] = [
    ['name', 'نام'], ['tier', 'سطح'], ['status', 'وضعیت'], ['factions', 'گروه‌ها'], ['home', 'خانه'],
    ['appearances', 'حضور'], ['completeness', 'کامل بودن'],
  ];
  return <div className="roster-table-wrap"><table className="roster-table">
    <thead><tr>{columns.map(([key, label]) => <th key={key} scope="col"
      aria-sort={sort.key === key ? (sort.descending ? 'descending' : 'ascending') : 'none'}>
      <button type="button" onClick={() => setSort(current => ({ key, descending: current.key === key && !current.descending }))}>
        {label}{sort.key === key && <span aria-hidden="true">{sort.descending ? ' ▾' : ' ▴'}</span>}</button>
    </th>)}</tr></thead>
    <tbody>{sorted.map(row => <tr key={row.id} data-archived={row.isArchived || undefined}>
      <th scope="row"><button type="button" className="roster-table-name" onClick={() => onOpen(row.id)}>
        <span className="tier-ring tier-ring-small" data-tier={row.tier}><LoreAvatar name={row.name} url={row.avatarUrl}/></span>
        <span><bdi>{row.name}</bdi>{row.subtitle && <small dir="auto">{row.subtitle}</small>}</span>
      </button></th>
      <td><TierBadge tier={row.tier}/></td>
      <td><StatusPill status={row.status}/>{row.isArchived && <span className="archived-tag">بایگانی</span>}</td>
      <td>{row.factions.length ? row.factions.map(item => item.name).join('، ') : '—'}</td>
      <td>{row.homePlaceName ?? '—'}</td>
      <td>{row.appearanceCount ? faDigits(row.appearanceCount) + ' فصل' : '—'}</td>
      <td><CompletenessRing row={row} size={30}/></td>
    </tr>)}</tbody>
  </table></div>;
}

function compare(a: CharacterRosterRow, b: CharacterRosterRow, key: SortKey) {
  switch (key) {
    case 'tier': return tierOrder[a.tier] - tierOrder[b.tier] || a.name.localeCompare(b.name, 'fa');
    case 'status': return statusLabels[a.status].localeCompare(statusLabels[b.status], 'fa');
    case 'factions': return b.factions.length - a.factions.length;
    case 'home': return (a.homePlaceName ?? '￿').localeCompare(b.homePlaceName ?? '￿', 'fa');
    case 'appearances': return b.appearanceCount - a.appearanceCount;
    case 'completeness': return b.completenessScore - a.completenessScore;
    default: return a.name.localeCompare(b.name, 'fa');
  }
}
