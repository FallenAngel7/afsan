import LoadingSkeleton from './LoadingSkeleton';
import { ImagePlus, Plus, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { api, useAccount } from './account';
import { useActionDialog } from './ActionDialog';
import { entityPath, entityTypes, loreDocument, relationTypes, searchEntities, type EntityRef, type EntityRelation,
  type EntityResult, type LoreAppearance, type LoreDraft, type LoreProfile, type OpenEntity } from './connectedLore';
import { chapterStatuses } from './timeline';
import { applyAttributeTemplate, maxAttributes } from './characterRosterData';

const LoreEditor = lazy(() => import('./LoreEditor'));

export function LoreAvatar({ name, url, large }: { name: string; url?: string | null; large?: boolean }) {
  const token = useAccount(state => state.token);
  const [image, setImage] = useState<{ source: string; token: string; blob: string }>();
  useEffect(() => {
    if (!url?.startsWith('/api/worlds/') || !token) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    // Strict Mode replays mounting effects in development. Start after that replay.
    const start = window.setTimeout(() => {
      void fetch(url, { headers: { Authorization: 'Bearer ' + token }, signal: controller.signal })
        .then(response => response.ok ? response.blob() : null).then(blob => {
          if (!blob || controller.signal.aborted) return;
          objectUrl = URL.createObjectURL(blob);
          setImage({ source: url, token, blob: objectUrl });
        }).catch(() => {});
    }, 0);
    return () => {
      window.clearTimeout(start);
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, token]);
  return <span className={large ? 'lore-avatar lore-avatar-large' : 'lore-avatar'} aria-hidden="true">
    {image && url === image.source && token === image.token ? <img src={image.blob} alt=""/> : Array.from(name.trim())[0] ?? '؟'}
  </span>;
}

export function LoreHeader({ world, entity, profile, subtitle, dirty, onDirty, onReload, onSummarySaved, children }: {
  world: string; entity: EntityRef; profile: LoreProfile & { name: string; version: string }; onReload: () => void;
  subtitle?: string | null; dirty: boolean; onDirty: (dirty: boolean) => void; children: ReactNode;
  onSummarySaved: (updated: { summary: string | null; version: string }) => void;
}) {
  const ask = useActionDialog();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const summaryRequest = useRef<AbortController | null>(null);
  const saved = profile.summary ?? '';
  const changed = dirty && draft !== null;
  useEffect(() => () => summaryRequest.current?.abort(), []);
  useEffect(() => {
    if (!dirty) setDraft(null);
  }, [dirty]);

  async function discardSummary() {
    if (!await ask({
      title: 'ویرایش ذخیره‌نشدهٔ خلاصه',
      message: 'تغییرات این خلاصه کنار گذاشته می‌شوند.',
      actionLabel: 'کنار گذاشتن تغییرات',
    })) return;
    setDraft(null);
    setError('');
    onDirty(false);
  }

  return <>
    <div className="connected-profile-header">
      <LoreAvatar name={profile.name} url={profile.avatarUrl} large/>
      <div className="connected-profile-name">
        <h3 dir="auto">{profile.name}</h3>
        {subtitle && <small dir="auto">{subtitle}</small>}
      </div>
      <label className="secondary-button avatar-upload"><ImagePlus size={15}/> تصویر پرونده
        <input type="file" accept="image/png,image/jpeg" disabled={busy || dirty} onChange={async event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (!file) return;
          setBusy(true);
          setError('');
          try {
            const body = new FormData();
            body.append('image', file);
            await api(entityPath(world, entity) + '/avatar', {
              method: 'POST', headers: { 'If-Match': profile.version }, body,
            });
            onReload();
          } catch (error) { setError(error instanceof Error ? error.message : 'بارگذاری تصویر ناموفق بود.'); }
          finally { setBusy(false); }
        }}/>
      </label>
    </div>
    <form className="lore-summary" onSubmit={async event => {
      event.preventDefault();
      if (!changed || busy) return;
      const controller = new AbortController();
      summaryRequest.current = controller;
      setBusy(true);
      setError('');
      try {
        const updated = await api<{ summary: string | null; version: string }>(entityPath(world, entity) + '/summary', {
          method: 'PATCH', headers: { 'If-Match': profile.version }, body: JSON.stringify({ summary: draft }),
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setDraft(null);
        onDirty(false);
        onSummarySaved(updated);
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'ذخیرهٔ خلاصه ناموفق بود.');
      } finally {
        if (!controller.signal.aborted) setBusy(false);
        summaryRequest.current = null;
      }
    }}>
      <label>خلاصه<textarea dir="auto" rows={2} maxLength={500} value={changed ? draft ?? saved : saved}
        disabled={busy || (dirty && !changed)} onChange={event => {
          const value = event.target.value;
          setDraft(value === saved ? null : value);
          onDirty(value !== saved);
        }}/></label>
      {changed && <div className="world-actions">
        <button type="submit" className="primary-button" disabled={busy}>ذخیرهٔ خلاصه</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => void discardSummary()}>لغو</button>
      </div>}
    </form>
    {error && <p role="alert">{error}</p>}
    {children}
  </>;
}

export function initialLore(entry?: LoreProfile & { notes?: string }): LoreDraft {
  return { contentJson: loreDocument(entry), attributesJson: entry?.attributesJson ?? [] };
}

export function LoreStoryEditor({ world, draft, onChange }: {
  world: string; draft: LoreDraft; onChange: (draft: LoreDraft) => void;
}) {
  return <section className="connected-section" aria-label="شرح و داستان">
    <h4>شرح و داستان</h4>
    <Suspense fallback={<LoadingSkeleton label="در حال آماده‌سازی ویرایشگر…" variant="editor"/>}>
      <LoreEditor world={world} value={draft.contentJson} onChange={contentJson => onChange({ ...draft, contentJson })}/>
    </Suspense>
  </section>;
}

export function LoreAttributesEditor({ draft, onChange, templates }: {
  draft: LoreDraft; onChange: (draft: LoreDraft) => void;
  templates?: { label: string; keys: string[] }[];
}) {
  const attributes = draft.attributesJson;
  const applyTemplate = (keys: string[]) => onChange({ ...draft, attributesJson: applyAttributeTemplate(attributes, keys) });
  return <section className="connected-section lore-attributes-editor" aria-label="ویژگی‌های سفارشی">
    <div className="lore-attributes-header">
      <h4>ویژگی‌های سفارشی</h4>
      {templates?.length ? <div className="template-chips" role="group" aria-label="الگوهای آماده">
        {templates.map(template => {
          const missing = template.keys.filter(key => !attributes.some(item => item.key.trim() === key));
          return <button key={template.label} type="button" className="roster-pill" disabled={!missing.length || attributes.length >= maxAttributes}
            title={template.keys.join('، ')} onClick={() => applyTemplate(template.keys)}><Plus size={12}/> {template.label}</button>;
        })}
      </div> : null}
    </div>
    {attributes.map((item, index) => <div className="attribute-row" key={index}>
      <input aria-label={'نام ویژگی ' + (index + 1)} placeholder="نام ویژگی" required maxLength={100} value={item.key}
        onChange={event => onChange({ ...draft, attributesJson: attributes.map((value, i) => i === index ? { ...value, key: event.target.value } : value) })}/>
      <input aria-label={'مقدار ویژگی ' + (index + 1)} placeholder="مقدار" maxLength={500} value={item.value}
        onChange={event => onChange({ ...draft, attributesJson: attributes.map((value, i) => i === index ? { ...value, value: event.target.value } : value) })}/>
      <button type="button" className="icon-button attribute-remove" aria-label={'برداشتن ویژگی ' + (index + 1)}
        onClick={() => onChange({ ...draft, attributesJson: attributes.filter((_, i) => i !== index) })}><X size={14}/></button>
    </div>)}
    <button type="button" className="secondary-button" disabled={attributes.length >= 30} onClick={() =>
      onChange({ ...draft, attributesJson: [...attributes, { key: '', value: '' }] })}><Plus size={14}/> ویژگی تازه</button>
  </section>;
}

export function LoreFieldsEditor({ world, draft, onChange, templates, children }: {
  world: string; draft: LoreDraft; onChange: (draft: LoreDraft) => void;
  /** One-click presets that append missing attribute keys (existing keys are never overwritten). */
  templates?: { label: string; keys: string[] }[];
  /** Extra sections rendered between the story editor and the custom attributes. */
  children?: ReactNode;
}) {
  return <>
    <LoreStoryEditor world={world} draft={draft} onChange={onChange}/>
    {children}
    <LoreAttributesEditor draft={draft} onChange={onChange} templates={templates}/>
  </>;
}

export function LoreStory({ world, profile, onOpen }: {
  world: string; profile: LoreProfile & { notes: string }; onOpen: OpenEntity;
}) {
  if (!profile.contentJson && !profile.notes) return null;
  return <section className="connected-section" aria-label="شرح و داستان">
    <h4>شرح و داستان</h4>
    {profile.contentJson ? <Suspense fallback={<LoadingSkeleton label="در حال دریافت متن…" variant="editor"/>}>
      <LoreEditor world={world} value={profile.contentJson} onOpen={onOpen}/>
    </Suspense>
      : <div className="place-notes" dir="auto">{profile.notes}</div>}
  </section>;
}

export function LoreConnections({ world, entity, profile, onOpen, onDirty, blocked }: {
  world: string; entity: EntityRef; profile: LoreProfile; onOpen: OpenEntity; onDirty: (dirty: boolean) => void; blocked: boolean;
}) {
  const ask = useActionDialog();
  const [relations, setRelations] = useState(profile.relations ?? []);
  const [editing, setEditing] = useState<EntityRelation | 'new' | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const popoverId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const adding = editing === 'new';
  useEffect(() => setRelations(profile.relations ?? []), [profile.relations]);
  useEffect(() => {
    if (adding) popover.current?.querySelector('input')?.focus();
  }, [adding]);
  useEffect(() => {
    if (dirty && !blocked) {
      setEditing(null);
      setDirty(false);
    }
  }, [dirty, blocked]);
  const collection = entityPath(world, entity) + '/relations';
  const outgoing = (relation: EntityRelation) => relation.source.type === entity.type && relation.source.id === entity.id;
  const partner = (relation: EntityRelation) => outgoing(relation) ? relation.target : relation.source;

  function markDirty(value: boolean) {
    setDirty(value);
    onDirty(value);
  }

  async function cancelRelation() {
    if (dirty && !await ask({
      title: 'ویرایش‌های ذخیره‌نشدهٔ رابطه',
      message: 'ویرایش‌های این رابطه کنار گذاشته می‌شوند.',
      actionLabel: 'کنار گذاشتن تغییرات',
    })) return;
    setEditing(null);
    if (dirty) markDirty(false);
    if (adding) trigger.current?.focus();
  }

  async function mutate(path: string, init: RequestInit) {
    setBusy(true);
    setError('');
    try {
      await api(path, init);
      setEditing(null);
      markDirty(false);
      setRelations(await api<EntityRelation[]>(collection));
      if (adding) requestAnimationFrame(() => trigger.current?.focus());
    } catch (error) { setError(error instanceof Error ? error.message : 'ذخیرهٔ رابطه ناموفق بود.'); }
    finally { setBusy(false); }
  }

  const form = editing && <RelationForm key={typeof editing === 'object' ? editing.id : 'new'} world={world} entity={entity}
    relation={typeof editing === 'object' ? editing : undefined} target={typeof editing === 'object' ? partner(editing) : undefined}
    busy={busy} blocked={blocked && !dirty} onChange={() => markDirty(true)} onCancel={() => void cancelRelation()} onSave={data => void mutate(
      typeof editing === 'object' ? collection + '/' + editing.id : collection,
      { method: typeof editing === 'object' ? 'PUT' : 'POST', body: JSON.stringify(data) })}/>;
  return <>
    <section className="lore-connections" aria-label="روابط">
      <div className="world-section-header"><h4>روابط</h4>
        <div className="relation-anchor">
          <button ref={trigger} className="secondary-button" type="button"
            disabled={busy || (!adding && (blocked || Boolean(editing)))} aria-expanded={adding}
            aria-haspopup="dialog" aria-controls={adding ? popoverId : undefined}
            onClick={() => {
              if (adding) void cancelRelation();
              else {
                setError('');
                setEditing('new');
              }
            }}><Plus size={14}/> افزودن رابطه</button>
          {adding && <div ref={popover} id={popoverId} className="relation-popover" role="dialog" aria-label="افزودن رابطه"
            onKeyDown={event => {
              if (event.key !== 'Escape' || busy) return;
              event.stopPropagation();
              event.preventDefault();
              void cancelRelation();
            }}>
            {form}
            {error && <p role="alert">{error}</p>}
          </div>}
        </div>
      </div>
      {!adding && form}
      {!adding && error && <p role="alert">{error}</p>}
      {relations.length ? <ul className="connected-relation-list">{relations.map(item => {
        const other = partner(item);
        return <li key={item.id}>
          <button type="button" className="entity-mention" data-entity-type={other.type} onClick={() => onOpen(other)}>{other.name}</button>
          <small>{entityTypes[other.type].label} · {item.label} · {item.isBidirectional ? 'دوسویه' : outgoing(item) ? 'خروجی' : 'ورودی'}</small>
          {item.notes && <p dir="auto">{item.notes}</p>}
          <button className="secondary-button" type="button" disabled={busy || blocked || Boolean(editing)} onClick={() => setEditing(item)}>ویرایش رابطه</button>
          <button className="danger" type="button" disabled={busy || blocked || Boolean(editing)} onClick={async () => {
            if (await ask({ title: 'حذف رابطه', message: 'این رابطه از هر دو پرونده برداشته می‌شود.', actionLabel: 'حذف رابطه', destructive: true }))
              await mutate(collection + '/' + item.id, { method: 'DELETE' });
          }}>حذف رابطه</button>
        </li>;
      })}</ul> : <p>هنوز رابطه‌ای ثبت نشده است.</p>}
    </section>
    <section className="lore-connections" aria-label="ویژگی‌های سفارشی">
      <h4>ویژگی‌های سفارشی</h4>
      {profile.attributesJson?.length ? <dl className="connected-attributes">{profile.attributesJson.map((item, index) => <div key={index}>
        <dt dir="auto">{item.key}</dt><dd dir="auto">{item.value}</dd>
      </div>)}</dl> : <p>هنوز ویژگی‌ای ثبت نشده است.</p>}
    </section>
    <section className="lore-connections" aria-label="ارجاع‌ها">
      <h4>ارجاع‌ها</h4>
      {profile.mentionedIn?.length ? <ul className="connected-relation-list">{profile.mentionedIn.map(({ source, snippet }) => <li key={source.type + ':' + source.id}>
        <button type="button" className="entity-mention" data-entity-type={source.type} onClick={() => onOpen({
          ...source, parentId: source.parentId,
        })}>{source.name}</button>
        <small>{entityTypes[source.type].label}</small><p dir="auto">{snippet}</p>
      </li>)}</ul> : <p>هنوز پرونده‌ای به این مورد ارجاع نداده است.</p>}
    </section>
    <LoreAppearances items={profile.appearances} onOpen={onOpen}/>
  </>;
}

export function LoreAppearances({ items, onOpen }: {
  items?: LoreAppearance[]; onOpen: OpenEntity;
}) {
  return <section className="lore-connections" aria-label="رویدادها و فصل‌های مرتبط">
    <h4>رویدادها و فصل‌های مرتبط</h4>
    {items?.length ? <ul className="connected-relation-list">{items.map(item => <li key={item.kind + ':' + item.id}>
      <button type="button" className="entity-mention" data-entity-type={item.kind === 'event' ? 5 : 6}
        onClick={() => onOpen({
          id: item.id, type: item.kind === 'event' ? 5 : 6, parentId: item.storyId,
        })}>{item.title}</button>
      <small>
        {item.kind === 'event' ? 'رویداد' : 'فصل'}
        {item.dateLabel ? ' · ' + item.dateLabel : ''}
        {item.era ? ' · ' + item.era : ''}
        {item.status ? ' · ' + (chapterStatuses[item.status as keyof typeof chapterStatuses] ?? item.status) : ''}
      </small>
    </li>)}</ul> : <p>هنوز رویداد یا فصلی به این پرونده پیوند ندارد.</p>}
  </section>;
}

function RelationForm({ world, entity, relation, target, busy, blocked, onSave, onCancel, onChange }: {
  world: string; entity: EntityRef; relation?: EntityRelation; target?: EntityResult; busy: boolean; blocked: boolean;
  onSave: (data: object) => void; onCancel: () => void; onChange: () => void;
}) {
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState(target);
  const [results, setResults] = useState<EntityResult[]>([]);
  const [error, setError] = useState('');
  const [type, setType] = useState(relation?.relationType ?? 'related');
  const [label, setLabel] = useState(relation?.label ?? relationTypes[0][1]);
  useEffect(() => {
    if (chosen) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setError('');
      void searchEntities(world, query, controller.signal).then(items => {
        if (!controller.signal.aborted) setResults(items.filter(item => item.id !== entity.id || item.type !== entity.type));
      }).catch(() => { if (!controller.signal.aborted) setError('جست‌وجو ناموفق بود.'); });
    }, 120);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [world, query, chosen, entity.id, entity.type]);
  return <form className="world-form relation-form" onChange={event => {
    if (!(event.target instanceof HTMLInputElement) || event.target.type !== 'search') onChange();
  }} onSubmit={event => {
    event.preventDefault();
    if (!chosen || busy || blocked) return;
    const values = new FormData(event.currentTarget);
    onSave({ targetType: chosen.type, targetId: chosen.id, relationType: type, label,
      isBidirectional: values.has('bidirectional'), notes: values.get('notes') });
  }}>
    <fieldset className="relation-fields" disabled={busy || blocked}>
    {chosen ? <div className="world-actions"><bdi>{chosen.name}</bdi><small>{entityTypes[chosen.type].label}</small>
      <button type="button" className="secondary-button" onClick={() => { setChosen(undefined); onChange(); }}>تغییر مقصد</button>
    </div> : <>
      <label>جست‌وجوی مقصد<input type="search" value={query} onChange={event => { setResults([]); setQuery(event.target.value); }}/></label>
      {error && <p role="alert">{error}</p>}
      <div className="world-actions relation-results">{results.map(item => <button key={item.type + ':' + item.id} type="button"
        className="secondary-button" onClick={() => { setChosen(item); onChange(); }}>{item.name} · {entityTypes[item.type].label}</button>)}</div>
    </>}
    <label>نوع رابطه<select value={type} onChange={event => {
      setType(event.target.value);
      setLabel(relationTypes.find(item => item[0] === event.target.value)?.[1] ?? '');
    }}>{relationTypes.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
    <label>عنوان رابطه<input dir="auto" value={label} required maxLength={160} onChange={event => setLabel(event.target.value)}/></label>
    <label className="relation-checkbox"><input type="checkbox" name="bidirectional" defaultChecked={relation?.isBidirectional}/> رابطهٔ دوسویه</label>
    <label>یادداشت رابطه<textarea name="notes" rows={2} maxLength={2000} defaultValue={relation?.notes}/></label>
    </fieldset>
    <div className="world-actions">
      <button type="submit" className="primary-button" disabled={!chosen || busy || blocked}>ذخیرهٔ رابطه</button>
      <button type="button" className="secondary-button" disabled={busy} onClick={onCancel}>لغو</button>
    </div>
  </form>;
}
