import LoadingSkeleton from './LoadingSkeleton';
import { Plus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from './account';
import { useActionDialog } from './ActionDialog';
import { matchWorldEntries, type CustomEntityType, type NamedEntry } from './worlds';
import { type LoreDraft, type LoreProfile, type OpenEntity } from './connectedLore';
import { initialLore, LoreAvatar, LoreConnections, LoreFieldsEditor, LoreHeader, LoreStory } from './LoreProfile';

type EntitySummary = NamedEntry & {
  aliases?: string[];
  subtitle?: string | null; summary?: string | null; avatarUrl?: string | null; customEntityTypeId: string;
};
type EntityEntry = EntitySummary & LoreProfile & {
  notes: string; version: string; singularName?: string;
  attributeSchemaJson?: { key: string; placeholder?: string }[] | null;
};

const collection = (worldId: string) => '/worlds/' + worldId + '/custom-entities';

function useQuery<T>(path: string | null, revision: number) {
  const [response, setResponse] = useState<{ path: string; revision: number; data?: T; error?: string }>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const start = window.setTimeout(() => {
      void api<T>(path, { signal: controller.signal }).then(data => {
        if (!controller.signal.aborted) setResponse({ path, revision, data });
      }).catch(error => {
        if (!controller.signal.aborted)
          setResponse({ path, revision, error: error instanceof Error ? error.message : 'دریافت اطلاعات ناموفق بود.' });
      });
    }, 0);
    return () => { window.clearTimeout(start); controller.abort(); };
  }, [path, revision]);
  const current = response?.path === path && response.revision === revision ? response : undefined;
  function update(change: (data: T) => T) {
    setResponse(previous => previous?.path === path && previous.revision === revision && previous.data !== undefined
      ? { ...previous, data: change(previous.data) } : previous);
  }
  return { ...current, update, loading: Boolean(path && !current) };
}

export default function WorldCustomEntities({ worldId, type, selected, onSelect, onEntity,
  dirty, onDirty, approveDiscard, run }: {
  worldId: string;
  type: CustomEntityType;
  selected?: string;
  onSelect: (id?: string) => void;
  onEntity: OpenEntity;
  dirty: boolean;
  onDirty: (dirty: boolean) => void;
  approveDiscard: () => Promise<boolean>;
  run: (action: () => Promise<void>) => Promise<void>;
}) {
  const ask = useActionDialog();
  const listPath = collection(worldId) + '?customEntityTypeId=' + type.id;
  const [revision, setRevision] = useState(0);
  const list = useQuery<EntitySummary[]>(listPath, revision);
  const detail = useQuery<EntityEntry>(selected ? collection(worldId) + '/' + selected : null, revision);
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<'create' | 'edit' | null>(null);
  const entry = detail.data;
  const matches = matchWorldEntries((list.data ?? []).map(item => ({ ...item, aliases: item.aliases ?? [] })), query);
  const reload = () => setRevision(value => value + 1);

  async function select(id?: string, nextForm: 'create' | 'edit' | null = null) {
    if (id === selected && nextForm === form) return;
    if (!await approveDiscard()) return;
    onDirty(false);
    setForm(nextForm);
    onSelect(id);
  }

  async function cancelEdit() {
    if (!await approveDiscard()) return;
    setForm(null);
    onDirty(false);
  }

  function save(fields: LoreDraft & { name: string; subtitle: string; summary: string }) {
    const edit = form === 'edit' ? entry : undefined;
    void run(async () => {
      const saved = await api<{ id: string } | undefined>(edit ? collection(worldId) + '/' + edit.id : collection(worldId), {
        method: edit ? 'PUT' : 'POST',
        body: JSON.stringify({
          customEntityTypeId: type.id,
          name: fields.name,
          subtitle: fields.subtitle,
          summary: fields.summary,
          contentJson: fields.contentJson,
          attributesJson: fields.attributesJson,
          version: edit?.version,
        }),
      });
      onSelect(edit?.id ?? saved?.id);
      onDirty(false);
      setForm(null);
      reload();
    });
  }

  async function remove(item: EntityEntry) {
    if (!await ask({
      title: 'حذف ' + type.singularName,
      message: type.singularName + ' «' + item.name + '» از دفتر جهان حذف می‌شود.',
      actionLabel: 'حذف ' + type.singularName,
      destructive: true,
    })) return;
    await run(async () => {
      await api(collection(worldId) + '/' + item.id, { method: 'DELETE', headers: { 'If-Match': item.version } });
      onSelect();
      onDirty(false);
      reload();
    });
  }

  const loadError = list.error ?? detail.error;
  return <div className="world-places">
    <section className="world-index" aria-label={'فهرست ' + type.name}>
      <button type="button" className="primary-button" onClick={() => void select(undefined, 'create')}>
        <Plus size={15}/> {type.singularName} تازه
      </button>
      <label>جست‌وجوی {type.singularName}<input type="search" dir="auto" value={query}
        onChange={event => setQuery(event.target.value)}/></label>
      {list.loading && <LoadingSkeleton label="در حال دریافت فهرست…" variant="list"/>}
      {list.data && matches.length === 0 && <p>{query ? 'نتیجه‌ای پیدا نشد.' : 'هنوز موردی ثبت نشده است.'}</p>}
      <ul>{matches.map(item => <li key={item.id}>
        <button type="button" aria-label={item.name} aria-pressed={item.id === selected}
          onClick={() => void select(item.id)}><span className="connected-list-item">
            <LoreAvatar name={item.name} url={item.avatarUrl}/><span><bdi>{item.name}</bdi>
              {(item.subtitle || item.summary) && <small dir="auto">{item.subtitle || item.summary}</small>}</span>
          </span></button>
      </li>)}</ul>
    </section>
    <section className="world-detail" aria-label={'جزئیات ' + type.singularName}>
      {loadError && <div className="world-notice">
        <p role="alert">{loadError}</p>
        <button className="secondary-button" type="button" onClick={reload}>تلاش دوباره</button>
      </div>}
      {form && (form === 'create' || entry) ? <CustomEntityForm key={form + (entry?.id ?? '') + type.id}
        world={worldId} type={type} entry={form === 'edit' ? entry : undefined}
        onChange={() => onDirty(true)} onSave={save} onCancel={() => void cancelEdit()}/>
        : entry ? <>
          <LoreHeader key={'header:' + entry.id} world={worldId} entity={{ id: entry.id, type: 8 }}
            profile={entry} subtitle={entry.subtitle} dirty={dirty} onDirty={onDirty} onReload={reload}
            onSummarySaved={updated => {
              detail.update(current => ({ ...current, ...updated }));
              list.update(items => items.map(item => item.id === entry.id ? { ...item, summary: updated.summary } : item));
            }}>
            <div className="world-actions">
              <button className="secondary-button" type="button" onClick={() => void select(entry.id, 'edit')}>
                ویرایش {type.singularName}
              </button>
              <button className="danger" type="button" onClick={() => void remove(entry)}>حذف {type.singularName}</button>
            </div>
          </LoreHeader>
          <LoreStory key={'story:' + entry.id + ':' + entry.version} world={worldId} profile={entry} onOpen={onEntity}/>
          <LoreConnections key={'connections:' + entry.id} world={worldId}
            entity={{ id: entry.id, type: 8 }} profile={entry} blocked={dirty} onDirty={onDirty} onOpen={onEntity}/>
        </> : detail.loading ? <LoadingSkeleton label="در حال دریافت پرونده…" variant="detail"/> : !loadError &&
          <p>پرونده‌ای از فهرست انتخاب کنید یا {type.singularName} تازه‌ای بسازید.</p>}
    </section>
  </div>;
}

function CustomEntityForm({ world, type, entry, onChange, onSave, onCancel }: {
  world: string;
  type: CustomEntityType;
  entry?: EntityEntry;
  onChange: () => void;
  onSave: (fields: LoreDraft & { name: string; subtitle: string; summary: string }) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(() => {
    const base = initialLore(entry);
    if (entry) return base;
    const keys = type.attributeSchemaJson ?? [];
    return {
      ...base,
      attributesJson: keys.map(row => ({ key: row.key, value: '' })),
    };
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    onSave({
      name: String(values.get('name')),
      subtitle: String(values.get('subtitle')),
      summary: String(values.get('summary')),
      ...draft,
    });
  }

  return <form className="place-form lore-form" onChange={onChange} onSubmit={submit}>
    <h3>{entry ? 'ویرایش ' + type.singularName : type.singularName + ' تازه'}</h3>
    <label>نام {type.singularName}<input name="name" dir="auto" required maxLength={200} defaultValue={entry?.name}/></label>
    <label>زیرعنوان<input name="subtitle" dir="auto" maxLength={200} defaultValue={entry?.subtitle ?? ''}/></label>
    <label>خلاصه<textarea name="summary" dir="auto" rows={2} maxLength={500} defaultValue={entry?.summary ?? ''}/></label>
    <LoreFieldsEditor world={world} draft={draft} onChange={value => { setDraft(value); onChange(); }}/>
    <div className="world-actions">
      <button className="primary-button" type="submit">ذخیرهٔ {type.singularName}</button>
      <button className="secondary-button" type="button" onClick={onCancel}>لغو</button>
    </div>
  </form>;
}
