import { matchWorldEntries } from './worlds';

export type CharacterStatus = 'Alive' | 'Deceased' | 'Missing' | 'Unknown' | 'Retired';
export type CharacterTier = 'Main' | 'Supporting' | 'Minor' | 'Historical';
export type CompletenessTier = 'Sketch' | 'FleshedOut' | 'Living' | 'Complete';
export type CompletenessKey = 'avatar' | 'subtitle' | 'summary' | 'story' | 'home' | 'faction' | 'attributes'
  | 'voice' | 'traits' | 'arc' | 'mask' | 'appearance';

export type CharacterVoice = { tone?: string | null; catchphrases?: string[] | null; mannerisms?: string[] | null };
export type TraitKey = 'introversion' | 'caution' | 'warmth' | 'order' | 'idealism' | 'pride';
export type CharacterTraits = Partial<Record<TraitKey, number | null>>;

export type CharacterRosterRow = {
  id: string;
  name: string;
  aliases: string[];
  summary: string | null;
  subtitle?: string | null;
  avatarUrl?: string | null;
  status: CharacterStatus;
  tier: CharacterTier;
  isArchived: boolean;
  homePlaceId?: string | null;
  homePlaceName?: string | null;
  factions: { id: string; name: string; role: string }[];
  appearanceCount: number;
  arcType?: string | null;
  completenessScore: number;
  completenessTier: CompletenessTier;
  completenessMissing: CompletenessKey[];
};

export const statusLabels: Record<CharacterStatus, string> = {
  Alive: 'زنده', Deceased: 'درگذشته', Missing: 'ناپدید', Unknown: 'نامعلوم', Retired: 'بازنشسته',
};
export const tierLabels: Record<CharacterTier, string> = {
  Main: 'اصلی', Supporting: 'مکمل', Minor: 'فرعی', Historical: 'تاریخی',
};
export const completenessLabels: Record<CompletenessTier, string> = {
  Sketch: 'طرح اولیه', FleshedOut: 'پرورده', Living: 'زنده و جاندار', Complete: 'کامل',
};

/** Checklist in display order, with the weight each item adds to the score (mirrors CharacterCompleteness.cs). */
export const completenessChecklist: { key: CompletenessKey; label: string; weight: number }[] = [
  { key: 'avatar', label: 'تصویر پرونده', weight: 10 },
  { key: 'subtitle', label: 'نقش در داستان', weight: 10 },
  { key: 'summary', label: 'خلاصه', weight: 10 },
  { key: 'story', label: 'شرح و داستان (دست‌کم ۳۰ واژه)', weight: 10 },
  { key: 'home', label: 'خانه', weight: 5 },
  { key: 'faction', label: 'عضویت در گروه', weight: 5 },
  { key: 'attributes', label: 'دست‌کم ۳ ویژگی پرشده', weight: 10 },
  { key: 'voice', label: 'لحن یا تکیه‌کلام', weight: 10 },
  { key: 'traits', label: 'دست‌کم ۳ ویژگی شخصیتی', weight: 10 },
  { key: 'arc', label: 'نوع قوس و ۳ ستون آن', weight: 10 },
  { key: 'mask', label: 'نقاب عمومی یا حقیقت پنهان', weight: 5 },
  { key: 'appearance', label: 'حضور در دست‌کم یک فصل', weight: 5 },
];

export const traitAxes: { key: TraitKey; low: string; high: string }[] = [
  { key: 'introversion', low: 'درون‌گرا', high: 'برون‌گرا' },
  { key: 'caution', low: 'محتاط', high: 'بی‌پروا' },
  { key: 'warmth', low: 'سرد', high: 'گرم' },
  { key: 'order', low: 'آشوب‌گر', high: 'منظم' },
  { key: 'idealism', low: 'بدبین', high: 'آرمان‌گرا' },
  { key: 'pride', low: 'فروتن', high: 'مغرور' },
];

export const attributeTemplates: { label: string; keys: string[] }[] = [
  { label: 'ظاهر', keys: ['سن', 'قد', 'رنگ چشم', 'نشانهٔ بارز'] },
  { label: 'پیشینه', keys: ['زادگاه', 'خانواده', 'شغل', 'رازِ گذشته'] },
  { label: 'جنگجو', keys: ['سلاح', 'سبک نبرد', 'زخم‌ها', 'استاد'] },
  { label: 'جادوگر', keys: ['منبع جادو', 'توان', 'بها و محدودیت', 'استاد'] },
  { label: 'اشرافی', keys: ['لقب', 'خاندان', 'دارایی', 'رقیب'] },
];

export const maxAttributes = 30;

/** Appends template keys that are not already present; never overwrites and never exceeds the attribute cap. */
export function applyAttributeTemplate(attributes: { key: string; value: string }[], keys: string[]) {
  const existing = new Set(attributes.map(item => item.key.trim()));
  const added = keys.filter(key => !existing.has(key)).map(key => ({ key, value: '' }));
  return [...attributes, ...added].slice(0, Math.max(attributes.length, maxAttributes));
}

export function traitsSet(traits?: CharacterTraits | null) {
  return traitAxes.filter(axis => typeof traits?.[axis.key] === 'number').length;
}

export type RosterFacets = {
  factions: string[];
  places: string[];
  tiers: CharacterTier[];
  statuses: CharacterStatus[];
  missingAvatar: boolean;
  unused: boolean;
  archived: boolean;
};

export const emptyFacets: RosterFacets = {
  factions: [], places: [], tiers: [], statuses: [], missingAvatar: false, unused: false, archived: false,
};

/** Number of active narrowing filters (showing archived widens the list, so it is not counted). */
export function activeFacetCount(facets: RosterFacets) {
  return facets.factions.length + facets.places.length + facets.tiers.length + facets.statuses.length
    + Number(facets.missingAvatar) + Number(facets.unused);
}

export function filterRoster(rows: CharacterRosterRow[], facets: RosterFacets, query: string) {
  return matchWorldEntries(rows, query).filter(row =>
    (facets.archived || !row.isArchived) &&
    (!facets.factions.length || row.factions.some(item => facets.factions.includes(item.id))) &&
    (!facets.places.length || (row.homePlaceId != null && facets.places.includes(row.homePlaceId))) &&
    (!facets.tiers.length || facets.tiers.includes(row.tier)) &&
    (!facets.statuses.length || facets.statuses.includes(row.status)) &&
    (!facets.missingAvatar || !row.avatarUrl) &&
    (!facets.unused || row.appearanceCount === 0));
}

export function toggle<T>(values: T[], value: T) {
  return values.includes(value) ? values.filter(item => item !== value) : [...values, value];
}
