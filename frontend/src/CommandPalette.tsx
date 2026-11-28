import { Command } from 'cmdk';
import { BookOpen, History, Map as MapIcon, MapPin, Network, PenLine, Search, UserRound, UsersRound } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { searchEntities, type EntityResult, type EntityType } from './connectedLore';
import { editorPath, worldPath, type Navigate } from './routes';
import './commandPalette.css';

const groupOrder: { type: EntityType; label: string }[] = [
  { type: 2, label: 'شخصیت‌ها' },
  { type: 1, label: 'مکان‌ها' },
  { type: 3, label: 'گروه‌ها' },
  { type: 4, label: 'نقشه‌ها' },
  { type: 5, label: 'رویدادها' },
  { type: 6, label: 'فصل‌ها' },
  { type: 7, label: 'داستان‌ها' },
  { type: 9, label: 'تخته‌های روابط' },
];

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  worldId?: string;
  initialQuery?: string;
  navigate: Navigate;
};

export default function CommandPalette({ open, onOpenChange, worldId, initialQuery = '', navigate }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<EntityResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => { setQuery(open ? initialQuery : ''); }, [open, initialQuery]);

  useEffect(() => {
    if (!open) {
      setLoading(false);
      setResults([]);
      return;
    }
    if (!worldId) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      void searchEntities(worldId, query, controller.signal).then(items => {
        if (!controller.signal.aborted) setResults(items);
      }, () => {
        if (!controller.signal.aborted) setResults([]);
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    }, query ? 160 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [open, query, worldId]);

  const grouped = useMemo(() => {
    const customs = new Map<string, EntityResult[]>();
    const buckets = new Map<EntityType, EntityResult[]>();
    for (const item of results) {
      if (item.type === 8) {
        const key = item.customTypeName || 'سفارشی';
        const list = customs.get(key) ?? [];
        list.push(item);
        customs.set(key, list);
        continue;
      }
      const list = buckets.get(item.type) ?? [];
      list.push(item);
      buckets.set(item.type, list);
    }
    return { buckets, customs };
  }, [results]);

  async function go(url: string) {
    onOpenChange(false);
    await navigate(url);
  }

  async function openResult(item: EntityResult) {
    if (!worldId) return;
    if (item.type === 8)
      return go(worldPath(worldId, 'customs', item.id, item.parentId ?? undefined));
    if (item.type === 6)
      return go(worldPath(worldId, 'stories', item.id, item.parentId ?? undefined));
    if (item.type === 7)
      return go(worldPath(worldId, 'stories', undefined, item.id));
    if (item.type === 9)
      return go(worldPath(worldId, 'boards', item.id));
    const tab = ({ 1: 'places', 2: 'characters', 3: 'factions', 4: 'maps', 5: 'events' } as const)[item.type as 1 | 2 | 3 | 4 | 5];
    if (tab) await go(worldPath(worldId, tab, item.id));
  }

  if (!open) return null;

  return <div className="command-palette-root">
    <button type="button" className="command-palette-backdrop" aria-label="بستن جست‌وجو" onClick={() => onOpenChange(false)}/>
    <Command className="command-palette" label="جست‌وجوی سراسری افسان" shouldFilter={false} loop>
      <div className="command-palette-input">
        <Search size={16} aria-hidden="true"/>
        <Command.Input value={query} onValueChange={setQuery} placeholder="جست‌وجو در جهان…" dir="auto" autoFocus/>
        <kbd>Esc</kbd>
      </div>
      <Command.List>
        <Command.Empty>{loading ? 'در حال جست‌وجو…' : worldId ? 'نتیجه‌ای پیدا نشد.' : 'برای جست‌وجو، یک جهان را باز کنید.'}</Command.Empty>
        <Command.Group heading="اقدامات سریع">
          {worldId && <>
            <Command.Item onSelect={() => void go(worldPath(worldId, 'characters'))}>+ شخصیت تازه</Command.Item>
            <Command.Item onSelect={() => void go(worldPath(worldId, 'places'))}>+ مکان تازه</Command.Item>
            <Command.Item onSelect={() => void go(worldPath(worldId, 'events'))}>+ رویداد تازه</Command.Item>
            <Command.Item onSelect={() => void go(worldPath(worldId, 'stories'))}>+ فصل تازه</Command.Item>
          </>}
          <Command.Item onSelect={() => void go(editorPath)}>باز کردن ویرایشگر نقشه</Command.Item>
        </Command.Group>
        {groupOrder.map(group => {
          const items = grouped.buckets.get(group.type);
          if (!items?.length) return null;
          return <Command.Group key={group.type} heading={group.label}>
            {items.map(item => <Command.Item key={item.type + ':' + item.id} value={item.name + ' ' + item.id}
              onSelect={() => void openResult(item)}>
              <ResultIcon type={item.type}/><span><bdi>{item.name}</bdi>
                {item.subtitle && <small dir="auto">{item.subtitle}</small>}</span>
            </Command.Item>)}
          </Command.Group>;
        })}
        {[...grouped.customs.entries()].map(([label, items]) =>
          <Command.Group key={label} heading={label}>
            {items.map(item => <Command.Item key={item.id} value={item.name + ' ' + item.id}
              onSelect={() => void openResult(item)}>
              <ShapesIcon/><span><bdi>{item.name}</bdi>
                {item.subtitle && <small dir="auto">{item.subtitle}</small>}</span>
            </Command.Item>)}
          </Command.Group>)}
      </Command.List>
    </Command>
  </div>;
}

function ResultIcon({ type }: { type: EntityType }) {
  const Icon = type === 1 ? MapPin : type === 2 ? UserRound : type === 3 ? UsersRound : type === 4 ? MapIcon
    : type === 5 ? History : type === 6 || type === 7 ? PenLine : type === 9 ? Network : BookOpen;
  return <Icon size={15} aria-hidden="true"/>;
}

function ShapesIcon() {
  return <BookOpen size={15} aria-hidden="true"/>;
}

export function CommandPaletteTrigger({ onClick }: { onClick: () => void }) {
  return <button type="button" className="icon-button command-palette-trigger" title="جست‌وجو · Ctrl+K"
    aria-label="جست‌وجوی سراسری" onClick={onClick}>
    <Search size={17}/><kbd>Ctrl K</kbd>
  </button>;
}
