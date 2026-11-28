import {
  Anchor, Axe, BookOpen, Bone, Castle, Church, Compass, Crown, Feather, Flame, FlaskConical,
  Footprints, Gem, Ghost, Globe2, Hammer, Heart, KeyRound, Landmark, Leaf, Map as MapIcon,
  MapPin, Moon, Mountain, Network, PawPrint, ScrollText, Search, Shield, Ship, Shapes, Skull,
  Sparkles, Star, Sun, Swords, Tent, Trees, UserRound, UsersRound, WandSparkles, type LucideIcon,
} from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import './iconPicker.css';

export const iconCatalog = [
  ['Shapes', 'اشکال', Shapes],
  ['BookOpen', 'کتاب', BookOpen],
  ['ScrollText', 'طومار', ScrollText],
  ['UserRound', 'شخص', UserRound],
  ['UsersRound', 'گروه', UsersRound],
  ['Crown', 'تاج', Crown],
  ['Shield', 'سپر', Shield],
  ['Swords', 'شمشیر', Swords],
  ['Axe', 'تبر', Axe],
  ['WandSparkles', 'عصا', WandSparkles],
  ['Sparkles', 'جادو', Sparkles],
  ['FlaskConical', 'معجون', FlaskConical],
  ['Gem', 'گوهر', Gem],
  ['KeyRound', 'کلید', KeyRound],
  ['MapPin', 'مکان', MapPin],
  ['Map', 'نقشه', MapIcon],
  ['Globe2', 'جهان', Globe2],
  ['Compass', 'قطب‌نما', Compass],
  ['Mountain', 'کوه', Mountain],
  ['Trees', 'جنگل', Trees],
  ['Leaf', 'برگ', Leaf],
  ['Landmark', 'بنای تاریخی', Landmark],
  ['Castle', 'قلعه', Castle],
  ['Church', 'معبد', Church],
  ['Tent', 'اردوگاه', Tent],
  ['Ship', 'کشتی', Ship],
  ['Anchor', 'لنگر', Anchor],
  ['Flame', 'آتش', Flame],
  ['Moon', 'ماه', Moon],
  ['Sun', 'خورشید', Sun],
  ['Star', 'ستاره', Star],
  ['Heart', 'دل', Heart],
  ['Ghost', 'روح', Ghost],
  ['Skull', 'جمجمه', Skull],
  ['Bone', 'استخوان', Bone],
  ['PawPrint', 'پنجه', PawPrint],
  ['Feather', 'پر', Feather],
  ['Footprints', 'رد پا', Footprints],
  ['Hammer', 'چکش', Hammer],
  ['Network', 'شبکه', Network],
] as const satisfies ReadonlyArray<readonly [string, string, LucideIcon]>;

export type IconKey = (typeof iconCatalog)[number][0];

const iconMap = Object.fromEntries(iconCatalog.map(([key, , Icon]) => [key, Icon])) as Record<string, LucideIcon>;

export function resolveLucideIcon(key?: string | null): LucideIcon {
  return (key && iconMap[key]) || Shapes;
}

export default function IconPicker({ value, onChange, label = 'آیکون', id }: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  id?: string;
}) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const [query, setQuery] = useState('');
  const Selected = resolveLucideIcon(value);
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک');
    if (!term) return iconCatalog;
    return iconCatalog.filter(([key, name]) =>
      key.toLowerCase().includes(term) || name.includes(term));
  }, [query]);

  return <div className="icon-picker">
    <div className="icon-picker-header">
      <label htmlFor={fieldId}>{label}</label>
      <span className="icon-picker-preview" aria-hidden="true" title={value || 'Shapes'}>
        <Selected size={18}/>
      </span>
    </div>
    <div className="icon-picker-search">
      <Search size={15} aria-hidden="true"/>
      <input id={fieldId} type="search" dir="auto" value={query} placeholder="جست‌وجوی آیکون…"
        onChange={event => setQuery(event.target.value)}/>
    </div>
    <div className="icon-picker-grid" role="listbox" aria-label={label}>
      {matches.map(([key, name, Icon]) => {
        const selected = value === key;
        return <button key={key} type="button" role="option" aria-selected={selected}
          className="icon-picker-option" title={name} aria-label={name}
          onClick={() => onChange(key)}>
          <Icon size={18}/>
        </button>;
      })}
      {matches.length === 0 && <p className="icon-picker-empty">آیکونی پیدا نشد.</p>}
    </div>
  </div>;
}
