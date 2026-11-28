import LoadingSkeleton from './LoadingSkeleton';
import {
  Archive, ArchiveRestore, Check, ChevronRight, Crown, GitBranch, ListChecks, Mic, Plus, ScrollText, Shield, Sparkles,
  Swords, X, type LucideIcon,
} from 'lucide-react';
import { avatarStudio } from './avatarStudio';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import CharacterEditHero from './CharacterEditHero';
import { liveCompleteness } from './characterEditProgress';
import CharacterArc, { type CharacterArcValue } from './CharacterArc';
import { ChipList, MaskTruthEditor, MaskTruthView, TraitBars, TraitsSection, VoiceEditor, VoiceView } from './CharacterDepth';
import CharacterRoster, { StatusPill, TierBadge } from './CharacterRoster';
import { AvatarStudioLauncher, AvatarStudioPanel, type AvatarChange } from './CharacterAvatarStudioModal';
import { api } from './account';
import { useActionDialog } from './ActionDialog';
import { faDigits } from './characters';
import {
  attributeTemplates, statusLabels, tierLabels,
  type CharacterRosterRow, type CharacterStatus, type CharacterTier, type CharacterTraits, type CharacterVoice,
} from './characterRosterData';
import { matchWorldEntries, type LoreKind, type NamedEntry } from './worlds';
import { type LoreDraft, type LoreProfile, type OpenEntity } from './connectedLore';
import {
  initialLore, LoreAttributesEditor, LoreAvatar, LoreConnections, LoreFieldsEditor, LoreHeader, LoreStory, LoreStoryEditor,
} from './LoreProfile';

type LoreSummary = NamedEntry & { aliases: string[]; summary: string | null; subtitle?: string | null; avatarUrl?: string | null }
  & Partial<Omit<CharacterRosterRow, 'id' | 'name' | 'aliases' | 'summary' | 'subtitle' | 'avatarUrl'>>;
type Relationship = NamedEntry & { role: string };
type CharacterDepthFields = {
  status?: CharacterStatus; tier?: CharacterTier; voice?: CharacterVoice | null; traits?: CharacterTraits | null;
  publicMask?: string | null; hiddenTruth?: string | null;
};
type LoreEntry = LoreSummary & LoreProfile & CharacterDepthFields & {
  notes: string; version: string; location: NamedEntry | null;
  memberships?: Relationship[]; members?: Relationship[];
  characterArc?: CharacterArcValue | null;
  isArchived?: boolean;
};
type Membership = { factionId: string; role: string };
type LoreFields = LoreDraft & CharacterDepthFields & {
  name: string; aliases: string[]; summary: string; subtitle: string; locationId: string | null; memberships?: Membership[];
  characterArc?: CharacterArcValue | null;
};

const kindLabels = {
  characters: { singular: 'شخصیت', plural: 'شخصیت‌ها', subtitle: 'نقش در داستان', place: 'خانه' },
  factions: { singular: 'گروه', plural: 'گروه‌ها', subtitle: 'هدف گروه', place: 'پایگاه' },
};
const lorePath = (worldId: string, kind: LoreKind) => '/worlds/' + worldId + '/' + kind;
const loreQueryCache = new Map<string, unknown>();
const loreError = (error: unknown) => error instanceof Error ? error.message : 'خطا در ارتباط با سرور.';

function useLoreQuery<T>(path: string | null, revision: number) {
  const [response, setResponse] = useState<{ path: string; revision: number; data?: T; error?: string }>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    // Let the development mount replay finish before issuing a request.
    const start = window.setTimeout(() => {
      void api<T>(path, { signal: controller.signal }).then(data => {
        if (controller.signal.aborted) return;
        loreQueryCache.set(path, data);
        setResponse({ path, revision, data });
      }).catch(error => {
        if (!controller.signal.aborted)
          setResponse({ path, revision, error: loreError(error) });
      });
    }, 0);
    return () => { window.clearTimeout(start); controller.abort(); };
  }, [path, revision]);
  const current = response?.path === path && response.revision === revision ? response : undefined;
  const cached = path ? loreQueryCache.get(path) as T | undefined : undefined;
  const data = current?.data ?? cached;
  function update(change: (data: T) => T) {
    setResponse(previous => {
      const base = previous?.path === path && previous.revision === revision && previous.data !== undefined
        ? previous.data : cached;
      if (!path || base === undefined) return previous;
      const next = change(base);
      loreQueryCache.set(path, next);
      return { path, revision, data: next };
    });
  }
  function setData(next: T) {
    if (!path) return;
    loreQueryCache.set(path, next);
    setResponse({ path, revision, data: next });
  }
  return { data, error: current?.error, update, setData, loading: Boolean(path && data === undefined && !current?.error) };
}

export default function WorldLore({ worldId, kind, places, selected, onSelect, onPlace, onLore, onEntity,
  dirty, onDirty, approveDiscard, run }: {
  worldId: string;
  kind: LoreKind;
  places: NamedEntry[];
  selected?: string;
  onSelect: (id?: string) => void;
  onPlace: (id: string) => void;
  onLore: (kind: LoreKind, id: string) => void;
  onEntity: OpenEntity;
  dirty: boolean;
  onDirty: (dirty: boolean) => void;
  approveDiscard: () => Promise<boolean>;
  run: (action: () => Promise<void>) => Promise<void>;
}) {
  const ask = useActionDialog();
  const labels = kindLabels[kind];
  const collection = lorePath(worldId, kind);
  const [revision, setRevision] = useState(0);
  const list = useLoreQuery<LoreSummary[]>(collection, revision);
  const factions = useLoreQuery<LoreSummary[]>(kind === 'characters' ? lorePath(worldId, 'factions') : null, revision);
  const detail = useLoreQuery<LoreEntry>(selected ? collection + '/' + selected : null, revision);
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<'create' | 'edit' | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
  const toastTimer = useRef(0);
  const entry = detail.data;
  const entityType = kind === 'characters' ? 2 : 3;
  const matches = matchWorldEntries(list.data ?? [], query);
  const reload = () => setRevision(value => value + 1);

  function showToast(text: string, tone: 'ok' | 'error' = 'ok') {
    setToast({ text, tone });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3400);
  }

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  async function select(id?: string, nextForm: 'create' | 'edit' | null = null) {
    // Characters open in the editor by default; pass null only when leaving a selection.
    const resolved = nextForm ?? (kind === 'characters' && id ? 'edit' : null);
    if (id === selected && resolved === form) return;
    if (!await approveDiscard()) return;
    onDirty(false);
    setForm(resolved);
    onSelect(id);
  }

  async function cancelEdit() {
    if (!await approveDiscard()) return;
    setForm(null);
    onDirty(false);
  }

  /** Save in the background: no workspace busy/fieldset disable, no full list remount. */
  async function save(fields: LoreFields) {
    if (saving) return;
    const edit = form === 'edit' ? entry : undefined;
    setSaving(true);
    try {
      const saved = await api<{ id: string } | undefined>(edit ? collection + '/' + edit.id : collection, {
        method: edit ? 'PUT' : 'POST',
        body: JSON.stringify({ ...fields, version: edit?.version }),
      });
      const id = edit?.id ?? saved?.id;
      if (!id) throw new Error('ذخیره ناموفق بود.');

      const [freshDetail, freshList] = await Promise.all([
        api<LoreEntry>(collection + '/' + id),
        api<LoreSummary[]>(collection),
      ]);
      loreQueryCache.set(collection + '/' + id, freshDetail);
      list.setData(freshList);
      if (edit) detail.setData(freshDetail);
      else {
        onSelect(id);
        // Seed cache before the detail hook switches path so the editor stays mounted.
      }
      onDirty(false);
      setForm(kind === 'characters' ? 'edit' : null);
      showToast(labels.singular + ' ذخیره شد.');
    } catch (error) {
      showToast(loreError(error), 'error');
    } finally {
      setSaving(false);
    }
  }

  // Deep links / external selection should land on the character editor, not the dossier.
  useEffect(() => {
    if (kind !== 'characters' || !selected) return;
    setForm(current => current === 'create' ? current : 'edit');
  }, [kind, selected]);

  async function remove(item: LoreEntry) {
    if (!await ask({
      title: 'حذف ' + labels.singular,
      message: kind === 'characters'
        ? 'شخصیت «' + item.name + '» و عضویت‌های او حذف می‌شوند.'
        : 'گروه «' + item.name + '» و عضویت‌های آن حذف می‌شوند. شخصیت‌ها در دفتر جهان می‌مانند.',
      actionLabel: 'حذف ' + labels.singular,
      destructive: true,
    })) return;
    await run(async () => {
      await api(collection + '/' + item.id, { method: 'DELETE', headers: { 'If-Match': item.version } });
      onSelect();
      onDirty(false);
      reload();
    });
  }

  async function setArchived(item: LoreEntry, isArchived: boolean) {
    if (isArchived && !await ask({
      title: 'بایگانی شخصیت',
      message: 'شخصیت «' + item.name + '» از فهرست اصلی پنهان می‌شود، اما همهٔ اطلاعات، روابط و حضورش در فصل‌ها می‌ماند و هر زمان می‌توانید آن را بازگردانید.',
      actionLabel: 'بایگانی شخصیت',
    })) return;
    await run(async () => {
      const updated = await api<{ version: string; isArchived: boolean }>(collection + '/' + item.id + '/archive', {
        method: 'PATCH', body: JSON.stringify({ version: item.version, isArchived }),
      });
      detail.update(current => ({ ...current, ...updated }));
      list.update(items => items.map(row => row.id === item.id ? { ...row, isArchived: updated.isArchived } : row));
    });
  }

  const relations = kind === 'characters' ? entry?.memberships : entry?.members;
  const relationKind = kind === 'characters' ? 'factions' : 'characters';
  const loadError = list.error ?? detail.error ?? factions.error;
  const createDisabled = factions.loading || Boolean(factions.error);
  const errorNotice = loadError && <div className="world-notice">
    <p role="alert">{loadError}</p>
    <button className="secondary-button" type="button" onClick={reload}>تلاش دوباره</button>
  </div>;

  if (kind === 'characters' && !selected && form !== 'create') return <>
    {errorNotice}
    <CharacterRoster rows={list.data as CharacterRosterRow[] | undefined} loading={list.loading} createDisabled={createDisabled}
      onOpen={id => void select(id)} onCreate={() => void select(undefined, 'create')}
      worldId={worldId} onAvatarChanged={reload}/>
  </>;

  // Beside an open dossier, archived characters stay out of the compact list unless one is the open entry.
  const indexItems = kind === 'characters' ? matches.filter(item => !item.isArchived || item.id === selected) : matches;
  return <div className="world-places">
    {toast && <div className={'world-toast' + (toast.tone === 'error' ? ' is-error' : '')} role="status">{toast.text}</div>}
    <section className="world-index" aria-label={'فهرست ' + labels.plural}>
      <div className="world-index-toolbar">
        {kind === 'characters' && <button type="button" className="icon-button"
          aria-label="بازگشت به فهرست شخصیت‌ها" title="بازگشت به فهرست شخصیت‌ها"
          onClick={() => void select(undefined)}><ChevronRight size={16}/></button>}
        <button type="button" className="primary-button" disabled={createDisabled || saving}
          onClick={() => void select(undefined, 'create')}><Plus size={15}/> {labels.singular} تازه</button>
      </div>
      <label>جست‌وجوی {labels.singular}<input type="search" dir="auto" value={query}
        onChange={event => setQuery(event.target.value)}/></label>
      {list.loading && <LoadingSkeleton label="در حال دریافت فهرست…" variant="list"/>}
      {list.data && indexItems.length === 0 && <p>{query ? 'نتیجه‌ای پیدا نشد.' : 'هنوز موردی ثبت نشده است.'}</p>}
      <ul>{indexItems.map(item => <li key={item.id}>
        <button type="button" aria-label={item.name} aria-pressed={item.id === selected}
          onClick={() => void select(item.id)}><span className="connected-list-item">
            <LoreAvatar name={item.name} url={item.avatarUrl}/><span>
              <span className="character-index-name"><bdi>{item.name}</bdi>
                {item.status && <span className="status-dot" data-status={item.status} title={statusLabels[item.status]}/>}</span>
              {(item.subtitle || item.summary) && <small dir="auto">{item.subtitle || item.summary}</small>}</span>
          </span></button>
      </li>)}</ul>
    </section>
    <section className="world-detail" aria-label={'جزئیات ' + labels.singular}>
      {errorNotice}
      {form && (form === 'create' || entry) ? <LoreForm key={form + (entry?.id ?? '')}
        world={worldId} kind={kind} entry={form === 'edit' ? entry : undefined} places={places}
        factions={factions.data ?? []} dirty={dirty} saving={saving} onDirty={onDirty}
        onSave={fields => void save(fields)} onCancel={() => void cancelEdit()}
        onAvatarChanged={change => {
          // Patch in place: a refetch would unmount the form and drop unsaved edits.
          detail.update(current => ({ ...current, ...change }));
          list.update(items => items.map(item => item.id === entry?.id ? { ...item, avatarUrl: change.avatarUrl } : item));
        }}/>
        : entry ? <>
          <LoreHeader key={'header:' + entry.id} world={worldId} entity={{ id: entry.id, type: entityType }}
            profile={entry} subtitle={entry.subtitle} dirty={dirty} onDirty={onDirty} onReload={reload}
            onSummarySaved={updated => {
              detail.update(current => ({ ...current, ...updated }));
              list.update(items => items.map(item => item.id === entry.id ? { ...item, summary: updated.summary } : item));
            }}>
            <div className="world-actions">
              <button className="secondary-button" type="button" disabled={createDisabled}
                onClick={() => void select(entry.id, 'edit')}>ویرایش {labels.singular}</button>
              {kind === 'characters' && !dirty && <AvatarStudioLauncher world={worldId} characterId={entry.id}
                name={entry.name} onChanged={reload}/>}
              {kind === 'characters' && <button className="secondary-button" type="button" disabled={dirty}
                onClick={() => void setArchived(entry, !entry.isArchived)}>
                {entry.isArchived ? <><ArchiveRestore size={15}/> بازگردانی از بایگانی</> : <><Archive size={15}/> بایگانی شخصیت</>}
              </button>}
              <button className="danger" type="button" onClick={() => void remove(entry)}>حذف {labels.singular}</button>
            </div>
          </LoreHeader>
          {kind === 'characters' && entry.status && entry.tier && <div className="character-pills">
            <TierBadge tier={entry.tier}/><StatusPill status={entry.status}/>
            {entry.isArchived && <span className="archived-tag"><Archive size={12}/> بایگانی</span>}
          </div>}
          {entry.aliases.length > 0 && <p dir="auto">{entry.aliases.join('، ')}</p>}
          <LoreStory key={'story:' + entry.id + ':' + entry.version} world={worldId} profile={entry} onOpen={onEntity}/>
          {kind === 'characters' && <>
            <VoiceView value={entry.voice}/>
            <MaskTruthView key={'mask:' + entry.id} mask={entry.publicMask} truth={entry.hiddenTruth}/>
            <TraitsSection value={entry.traits}/>
          </>}
          {kind === 'characters' && <CharacterArc key={entry.id} name={entry.name}
            value={entry.characterArc ?? null} disabled={dirty} onDraftChange={onDirty}
            onSave={async characterArc => {
              const updated = await api<{ version: string; characterArc: CharacterArcValue | null }>(
                collection + '/' + entry.id, {
                  method: 'PATCH',
                  body: JSON.stringify({ version: entry.version, characterArc }),
                });
              detail.update(current => ({ ...current, ...updated }));
            }}/>}
          <section className="lore-connections" aria-label={labels.place}>
            <h4>{labels.place}</h4>
            {entry.location ? <button className="secondary-button" type="button"
              onClick={() => onPlace(entry.location!.id)}><bdi>{entry.location.name}</bdi></button> : <p>هنوز تعیین نشده است.</p>}
          </section>
          <LoreConnections key={'connections:' + entry.id} world={worldId}
            entity={{ id: entry.id, type: entityType }} profile={entry} blocked={dirty} onDirty={onDirty} onOpen={onEntity}/>
          <section className="lore-connections" aria-label={kind === 'characters' ? 'عضویت‌ها' : 'اعضا'}>
            <h4>{kind === 'characters' ? 'عضویت‌ها' : 'اعضا'}</h4>
            {relations?.length ? <ul className="lore-links">{relations.map(item => <li key={item.id}>
              <button className="secondary-button" type="button" onClick={() => onLore(relationKind, item.id)}><bdi>{item.name}</bdi></button>
              {item.role && <small dir="auto">{item.role}</small>}
            </li>)}</ul> : <p>{kind === 'characters' ? 'این شخصیت هنوز عضو گروهی نیست.' : 'این گروه هنوز عضوی ندارد.'}</p>}
            {kind === 'factions' && <p>برای افزودن عضو، عضویت را در پروندهٔ شخصیت ثبت کنید.</p>}
          </section>
        </> : detail.loading ? <LoadingSkeleton label="در حال دریافت پرونده…" variant="detail"/> : !loadError &&
          <p>پرونده‌ای از فهرست انتخاب کنید یا {labels.singular} تازه‌ای بسازید.</p>}
    </section>
  </div>;
}

function cleanVoice(voice: CharacterVoice): CharacterVoice | null {
  const tone = voice.tone?.trim() || null;
  const catchphrases = voice.catchphrases?.length ? voice.catchphrases : null;
  const mannerisms = voice.mannerisms?.length ? voice.mannerisms : null;
  return tone || catchphrases || mannerisms ? { tone, catchphrases, mannerisms } : null;
}

type CharacterEditTab = 'identity' | 'personality' | 'attributes' | 'arc' | 'avatar';

const characterEditTabs: { id: CharacterEditTab; label: string; icon: LucideIcon }[] = [
  { id: 'identity', label: 'هویت و داستان', icon: ScrollText },
  { id: 'personality', label: 'شخصیت و صدا', icon: Mic },
  { id: 'attributes', label: 'ویژگی‌ها و گروه‌ها', icon: ListChecks },
  { id: 'arc', label: 'قوس شخصیت', icon: GitBranch },
  { id: 'avatar', label: 'آواتار و ظاهر', icon: Sparkles },
];

const tierIcons: Record<CharacterTier, LucideIcon> = { Main: Crown, Supporting: Swords, Minor: Shield, Historical: ScrollText };

/** Compact radio-style pills. State lives in the parent, so the save payload no longer depends on form inputs. */
function PillSelect<T extends string>({ label, value, options, onChange, icons, kind }: {
  label: string; value: T; options: Record<T, string>; onChange: (value: T) => void;
  icons?: Record<string, LucideIcon>; kind: 'tier' | 'status';
}) {
  const labelId = useId();
  return <div className="lore-pill-field">
    <span id={labelId} className="lore-pill-label">{label}</span>
    <div className="lore-pills" role="radiogroup" aria-labelledby={labelId}>
      {(Object.keys(options) as T[]).map(option => {
        const Icon = icons?.[option];
        const active = option === value;
        return <button key={option} type="button" role="radio" aria-checked={active}
          className={'lore-pill' + (active ? ' is-active' : '')}
          {...{ [kind === 'tier' ? 'data-tier' : 'data-status']: option }}
          onClick={() => { if (!active) onChange(option); }}>
          {Icon ? <Icon size={14} aria-hidden="true"/> : <span className="lore-pill-dot" aria-hidden="true"/>}
          {options[option]}
        </button>;
      })}
    </div>
  </div>;
}

/** Cap aliases so total payload stays near the old 3220-char textarea budget (200 chars each). */
const aliasLimit = 16;

function LoreForm({ world, kind, entry, places, factions, dirty, saving, onDirty, onSave, onCancel, onAvatarChanged }: {
  world: string;
  kind: LoreKind;
  entry?: LoreEntry;
  places: NamedEntry[];
  factions: NamedEntry[];
  dirty: boolean;
  saving?: boolean;
  onDirty: (dirty: boolean) => void;
  onSave: (fields: LoreFields) => void;
  onCancel: () => void;
  onAvatarChanged: (change: AvatarChange) => void;
}) {
  const formId = useId();
  const labels = kindLabels[kind];
  const onChange = () => onDirty(true);
  const [draft, setDraft] = useState(() => initialLore(entry));
  const [arc, setArc] = useState<CharacterArcValue | null>(() => entry?.characterArc ?? null);
  const [memberships, setMemberships] = useState<Membership[]>(() =>
    (entry?.memberships ?? []).map(item => ({ factionId: item.id, role: item.role })));
  const [voice, setVoice] = useState<CharacterVoice>(() => entry?.voice ?? {});
  const [traits, setTraits] = useState<CharacterTraits>(() => entry?.traits ?? {});
  const [mask, setMask] = useState(() => ({ publicMask: entry?.publicMask ?? '', hiddenTruth: entry?.hiddenTruth ?? '' }));
  const [aliases, setAliases] = useState<string[]>(() => entry?.aliases ?? []);
  const [name, setName] = useState(() => entry?.name ?? '');
  const [editTab, setEditTab] = useState<CharacterEditTab>('identity');
  const [avatarVisited, setAvatarVisited] = useState(false);
  const [albumCount, setAlbumCount] = useState(0);
  const characterId = kind === 'characters' ? entry?.id : undefined;
  useEffect(() => {
    if (!characterId) return;
    const controller = new AbortController();
    avatarStudio.history(world, characterId, controller.signal)
      .then(rows => { if (!controller.signal.aborted) setAlbumCount(rows.length); }).catch(() => {});
    return () => controller.abort();
  }, [world, characterId]);
  const [tier, setTier] = useState<CharacterTier>(() => entry?.tier ?? 'Supporting');
  const [status, setStatus] = useState<CharacterStatus>(() => entry?.status ?? 'Alive');
  // Mirrors of uncontrolled-looking fields so the hero and tab badges can react while typing.
  const [fields, setFields] = useState(() => ({
    subtitle: entry?.subtitle ?? '', summary: entry?.summary ?? '', locationId: entry?.location?.id ?? '',
  }));
  const factionsById = new Map(factions.map(item => [item.id, item.name]));
  const characters = kind === 'characters';

  function changeMemberships(next: Membership[]) {
    setMemberships(next);
    onChange();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    onSave({
      name: characters ? name.trim() : String(values.get('name')),
      aliases: characters ? aliases : String(values.get('aliases')).split(/\r?\n/).map(alias => alias.trim()).filter(Boolean),
      summary: String(values.get('summary')),
      subtitle: String(values.get('subtitle')),
      ...draft,
      locationId: String(values.get('locationId') ?? '') || null,
      memberships: characters ? memberships : undefined,
      characterArc: characters ? arc : undefined,
      ...(characters ? {
        status,
        tier,
        voice: cleanVoice(voice),
        traits: Object.values(traits).some(value => typeof value === 'number') ? traits : null,
        publicMask: mask.publicMask,
        hiddenTruth: mask.hiddenTruth,
      } : {}),
    });
  }

  if (!characters) {
    return <form className="place-form lore-form" onChange={onChange} onSubmit={submit}>
      <h3>{entry ? 'ویرایش ' + labels.singular : labels.singular + ' تازه'}</h3>
      <label>نام {labels.singular}<input name="name" dir="auto" required maxLength={160} defaultValue={entry?.name}/></label>
      <label>نام‌های دیگر <small>هر نام در یک سطر</small>
        <textarea name="aliases" dir="auto" rows={2} maxLength={3220} defaultValue={entry?.aliases.join('\n')}/>
      </label>
      <label>{labels.subtitle}<input name="subtitle" dir="auto" maxLength={500} defaultValue={entry?.subtitle ?? ''}/></label>
      <label>خلاصه<textarea name="summary" dir="auto" rows={2} maxLength={500} defaultValue={entry?.summary ?? ''}/></label>
      <label>{labels.place}<select name="locationId" defaultValue={entry?.location?.id ?? ''}>
        <option value="">تعیین نشده</option>
        {places.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}
      </select></label>
      <LoreFieldsEditor world={world} draft={draft} onChange={value => { setDraft(value); onChange(); }}/>
      <div className="world-actions">
        <button className="primary-button" type="submit" disabled={saving}>
          {saving ? 'در حال ذخیره…' : 'ذخیرهٔ ' + labels.singular}</button>
        <button className="secondary-button" type="button" onClick={onCancel} disabled={saving}>لغو</button>
      </div>
    </form>;
  }

  const progress = liveCompleteness({
    hasAvatar: Boolean(entry?.avatarUrl),
    subtitle: fields.subtitle,
    summary: fields.summary,
    content: draft.contentJson,
    hasHome: Boolean(fields.locationId),
    factionCount: memberships.length,
    attributes: draft.attributesJson,
    voice,
    traits,
    arc,
    publicMask: mask.publicMask,
    hiddenTruth: mask.hiddenTruth,
    appearanceCount: entry?.appearanceCount ?? entry?.appearances?.length ?? 0,
  });
  const tabKeys: Record<Exclude<CharacterEditTab, 'avatar'>, (keyof typeof progress.done)[]> = {
    identity: ['subtitle', 'summary', 'story', 'home'],
    personality: ['voice', 'traits', 'mask'],
    attributes: ['attributes', 'faction'],
    arc: ['arc'],
  };

  function tabBadge(tab: CharacterEditTab) {
    if (tab === 'avatar') {
      const has = Boolean(entry?.avatarUrl);
      return { complete: has, text: albumCount ? faDigits(albumCount) : '۰',
        label: has ? 'تصویر دارد' : faDigits(albumCount) + ' تصویر در آلبوم' };
    }
    const keys = tabKeys[tab];
    const total = tab === 'arc' ? 5 : keys.length;
    const count = tab === 'arc' ? progress.arcPillars : keys.filter(key => progress.done[key]).length;
    const complete = tab === 'arc' ? progress.done.arc : count === total;
    return { complete, text: faDigits(count) + '/' + faDigits(total),
      label: faDigits(count) + ' از ' + faDigits(total) + (complete ? ' کامل' : '') };
  }

  function openTab(tab: CharacterEditTab) {
    setEditTab(tab);
    if (tab === 'avatar') setAvatarVisited(true);
  }

  return <div className="lore-edit">
    <CharacterEditHero characterId={entry?.id} avatarUrl={entry?.avatarUrl} name={name}
      subtitle={fields.subtitle} tier={tier} score={progress.score} completenessTier={progress.tier}
      dirty={dirty} saving={saving} formId={formId} onCancel={onCancel} onPortrait={() => openTab('avatar')}/>
    <h3 className="visually-hidden">{entry ? 'ویرایش شخصیت' + (name.trim() ? ': ' + name.trim() : '') : 'شخصیت تازه'}</h3>
    <div className="lore-form-tabs" role="tablist" aria-label="بخش‌های ویرایش شخصیت">
      {characterEditTabs.map(tab => {
        const selected = editTab === tab.id;
        const badge = tabBadge(tab.id);
        const Icon = tab.icon;
        return <button key={tab.id} type="button" role="tab" aria-selected={selected} title={tab.label}
          className={'lore-form-tab' + (selected ? ' is-active' : '')} data-complete={badge.complete || undefined}
          onClick={() => openTab(tab.id)}>
          <Icon size={15} aria-hidden="true"/><span className="lore-form-tab-label">{tab.label}</span>
          <span className="lore-form-tab-badge" data-complete={badge.complete || undefined} aria-label={badge.label}>
            {badge.complete ? <Check size={11} aria-hidden="true"/> : badge.text}
          </span>
        </button>;
      })}
    </div>
  <form id={formId} className="place-form lore-form lore-form-compact" onChange={onChange} onSubmit={submit}
    hidden={editTab === 'avatar'}>
    <div className="lore-form-panels">
      <div className="lore-form-panel" role="tabpanel" hidden={editTab !== 'identity'}>
        <div className="lore-form-grid-3">
          <label>نام شخصیت<input name="name" dir="auto" required maxLength={160} value={name}
            onChange={event => { setName(event.target.value); onChange(); }}/></label>
          <label>{labels.subtitle}<input name="subtitle" dir="auto" maxLength={500} value={fields.subtitle}
            onChange={event => setFields({ ...fields, subtitle: event.target.value })}/></label>
          <label>{labels.place}<select name="locationId" value={fields.locationId}
            onChange={event => setFields({ ...fields, locationId: event.target.value })}>
            <option value="">تعیین نشده</option>
            {places.map(place => <option key={place.id} value={place.id}>{place.name}</option>)}
          </select></label>
        </div>
        <div className="lore-form-pills">
          <PillSelect kind="tier" label="سطح اهمیت" value={tier} options={tierLabels} icons={tierIcons}
            onChange={value => { setTier(value); onChange(); }}/>
          <PillSelect kind="status" label="وضعیت" value={status} options={statusLabels}
            onChange={value => { setStatus(value); onChange(); }}/>
        </div>
        <div className="lore-form-aliases">
          <ChipList label="نام‌های دیگر" compact limit={aliasLimit} placeholder="نام مستعار بنویسید و Enter بزنید..."
            items={aliases} onChange={value => { setAliases(value); onChange(); }}/>
        </div>
        <label>خلاصه<textarea name="summary" dir="auto" rows={2} maxLength={500} value={fields.summary}
          onChange={event => setFields({ ...fields, summary: event.target.value })}/></label>
        <LoreStoryEditor world={world} draft={draft} onChange={value => { setDraft(value); onChange(); }}/>
      </div>

      <div className="lore-form-panel" role="tabpanel" hidden={editTab !== 'personality'}>
        <MaskTruthEditor mask={mask.publicMask} truth={mask.hiddenTruth} onChange={value => { setMask(value); onChange(); }}/>
        <fieldset className="character-depth-fields trait-bars-edit">
          <legend>ویژگی‌های شخصیتی</legend>
          <TraitBars value={traits} onChange={value => { setTraits(value); onChange(); }}/>
        </fieldset>
        <VoiceEditor value={voice} onChange={value => { setVoice(value); onChange(); }}/>
      </div>

      <div className="lore-form-panel" role="tabpanel" hidden={editTab !== 'attributes'}>
        <LoreAttributesEditor draft={draft} onChange={value => { setDraft(value); onChange(); }} templates={attributeTemplates}/>
        <fieldset className="lore-memberships">
          <legend>عضویت در گروه‌ها</legend>
          {memberships.map(item => {
            const factionName = factionsById.get(item.factionId) ?? 'گروه در دسترس نیست';
            return <div key={item.factionId} className="lore-membership-row">
              <label>نقش در <bdi>{factionName}</bdi><input dir="auto" maxLength={160} value={item.role}
                onChange={event => {
                  const role = event.target.value;
                  changeMemberships(memberships.map(link => link.factionId === item.factionId ? { ...link, role } : link));
                }}/></label>
              <button type="button" className="icon-button" aria-label={'برداشتن عضویت در ' + factionName}
                onClick={() => changeMemberships(memberships.filter(link => link.factionId !== item.factionId))}><X size={14}/></button>
            </div>;
          })}
          {factions.length ? <label>افزودن گروه<select value="" disabled={memberships.length >= 100} onChange={event => {
            const factionId = event.target.value;
            if (factionId) changeMemberships([...memberships, { factionId, role: '' }]);
          }}>
            <option value="">انتخاب گروه</option>
            {factions.filter(item => !memberships.some(link => link.factionId === item.id))
              .map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label> : <p>گروه‌ها پس از ثبت در برگهٔ گروه‌ها در اینجا نمایش داده می‌شوند.</p>}
        </fieldset>
      </div>

      <div className="lore-form-panel" role="tabpanel" hidden={editTab !== 'arc'}>
        <CharacterArc name={name || entry?.name} value={arc} staged
          onDraftChange={changed => onDirty(changed || dirty)} onSave={value => { setArc(value); onChange(); }}/>
      </div>
    </div>
  </form>
    {/* Outside the <form>: studio inputs must not submit the character or mark it unsaved. */}
    <div className="lore-form-panel lore-avatar-panel" role="tabpanel" hidden={editTab !== 'avatar'}>
      {entry ? avatarVisited && <AvatarStudioPanel world={world} characterId={entry.id} name={name || entry.name}
        version={entry.version} onChanged={onAvatarChanged} onHistory={setAlbumCount}/>
        : <p className="lore-avatar-note">ابتدا شخصیت را ذخیره کنید تا استودیو آواتار فعال شود.</p>}
    </div>
  </div>;
}
