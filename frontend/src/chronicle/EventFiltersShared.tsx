import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { searchEntities, type EntityResult } from '../connectedLore';
import { eventCategories } from '../timeline';

export type EventFiltersState = {
  era: string; category: string; placeId: string; characterId: string;
  place?: EntityResult; character?: EntityResult;
};

export const blankFilters = (): EventFiltersState =>
  ({ era: '', category: '', placeId: '', characterId: '' });

export function EventFilters({ world, filters, onChange }: {
  world: string; filters: EventFiltersState; onChange: (next: EventFiltersState) => void;
}) {
  return <div className="timeline-filters">
    <label>عصر<input dir="auto" value={filters.era} maxLength={100}
      onChange={event => onChange({ ...filters, era: event.target.value })}/></label>
    <label>دسته<select value={filters.category} onChange={event => onChange({ ...filters, category: event.target.value })}>
      <option value="">همه</option>
      {Object.entries(eventCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>
    <EntityFilter label="مکان" world={world} types="Place" value={filters.place}
      onPick={item => onChange({ ...filters, placeId: item?.id ?? '', place: item })}/>
    <EntityFilter label="شخصیت" world={world} types="Character" value={filters.character}
      onPick={item => onChange({ ...filters, characterId: item?.id ?? '', character: item })}/>
  </div>;
}

function EntityFilter({ label, world, types, value, onPick }: {
  label: string; world: string; types: string; value?: EntityResult; onPick: (item?: EntityResult) => void;
}) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<EntityResult[]>([]);
  useEffect(() => {
    if (!query.trim()) { setItems([]); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void searchEntities(world, query, controller.signal, types).then(setItems).catch(() => setItems([]));
    }, 160);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [world, query, types]);
  return <label>{label}
    {value ? <span className="timeline-filter-chip">
      <button type="button" className="entity-mention" data-entity-type={value.type}>{value.name}</button>
      <button type="button" className="icon-button" aria-label="پاک کردن" onClick={() => onPick(undefined)}><X size={14}/></button>
    </span> : <>
      <input type="search" dir="auto" value={query} maxLength={160} onChange={event => setQuery(event.target.value)}/>
      {items.length > 0 && <ul className="timeline-suggest">{items.map(item =>
        <li key={item.id}><button type="button" onClick={() => { onPick(item); setQuery(''); setItems([]); }}>
          <bdi>{item.name}</bdi></button></li>)}</ul>}
    </>}
  </label>;
}

export { EntityFilter };
