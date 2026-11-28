import LoadingSkeleton from './LoadingSkeleton';
import { useEffect, useState, type CSSProperties } from 'react';
import { Plus, X } from 'lucide-react';
import { api } from './account';
import { entityPath, entityTypes, relationTypes, searchEntities,
  type EntityRelation, type EntityResult, type LoreProfile, type OpenEntity } from './connectedLore';
import { LoreAvatar, LoreStory } from './LoreProfile';
import { boardTemplates, colors, entityKey, stylePresets, type Board, type BoardNode } from './boardData';
import { entitySubtitle } from './LoreBoardGraph';

export function BoardForm({ board, busy, onDirty, onClose, onSave, templates }: {
  board?: Board; busy: boolean; onDirty: () => void; onClose: () => void;
  onSave: (fields: { title: string; description: string; templateType?: string }) => void;
  templates?: boolean;
}) {
  const [template, setTemplate] = useState('blank');
  return <form className="world-form" onChange={onDirty} onSubmit={event => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    onSave({
      title: String(values.get('title')).trim(),
      description: String(values.get('description')).trim(),
      templateType: templates ? template : undefined,
    });
  }}>
    <h3>{board ? 'تنظیمات تخته' : 'تخته تازه'}</h3>
    {templates && !board && <>
      <label>قالب<select value={template} onChange={event => setTemplate(event.target.value)}>
        {boardTemplates.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
    </>}
    <label>نام تخته<input name="title" dir="auto" required maxLength={200} defaultValue={board?.title}/></label>
    <label>توضیحات<textarea name="description" dir="auto" rows={2} maxLength={500} defaultValue={board?.description ?? ''}/></label>
    <div className="world-actions">
      <button type="submit" className="primary-button" disabled={busy}>ذخیرهٔ تخته</button>
      <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>لغو</button>
    </div>
  </form>;
}

export function EntityPicker({ world, existing, busy, onAdd, onClose, types }: {
  world: string; existing: Set<string>; busy: boolean; onAdd: (entry: EntityResult) => void; onClose: () => void;
  types?: string;
}) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ query: string; items: EntityResult[]; error?: boolean }>();
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void searchEntities(world, query, controller.signal, types).then(items => {
        if (!controller.signal.aborted) setResult({ query, items });
      }, () => {
        if (!controller.signal.aborted) setResult({ query, items: [], error: true });
      });
    }, 160);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [world, query, types]);
  const current = result?.query === query ? result : undefined;
  return <section className="world-form" aria-label="افزودن موجودیت">
    <div className="world-section-header"><h3>افزودن موجودیت</h3>
      <button type="button" className="icon-button" aria-label="بستن جست‌وجو" disabled={busy} onClick={onClose}><X size={17}/></button>
    </div>
    <label>جست‌وجوی موجودیت<input type="search" autoFocus dir="auto" value={query} maxLength={160}
      onChange={event => setQuery(event.target.value)}/></label>
    {current?.error ? <p role="alert">جست‌وجو ناموفق بود.</p> :
      !current ? <p role="status">در حال جست‌وجو…</p> : current.items.length === 0 && <p>موجودیتی پیدا نشد.</p>}
    <ul className="board-picker-results">{current?.items.map(item => {
      const added = existing.has(entityKey(item));
      return <li key={entityKey(item)}><button type="button" className="secondary-button" disabled={busy || added}
        onClick={() => onAdd(item)}>
        <LoreAvatar name={item.name} url={item.avatarUrl}/>
        <span><bdi>{item.name}</bdi><small>{entityTypes[item.type].label}{added ? ' · روی تخته' : ''}</small></span>
        {!added && <Plus size={14}/>}
      </button></li>;
    })}</ul>
  </section>;
}

export type RelationDraft = {
  relationType: string; label: string; isBidirectional: boolean; reverseDirection: boolean;
  stylePreset?: string | null; color?: string | null; startSortOrder?: number | null; endSortOrder?: number | null;
  scratchpad?: boolean;
};
export type RelationEditor = {
  source: EntityResult; target: EntityResult; relation?: EntityRelation; x: number; y: number;
  scratchpad?: boolean; sourceNodeId?: string; targetNodeId?: string; scratchpadId?: string;
  allowCanon?: boolean;
};

export function BoardRelationForm({ editor, busy, onDirty, onSave, onDelete, onClose }: {
  editor: RelationEditor; busy: boolean; onDirty: () => void; onSave: (fields: RelationDraft) => void;
  onDelete: () => void; onClose: () => void;
}) {
  const scratchOnly = editor.scratchpad || editor.allowCanon === false;
  const [scratchpad, setScratchpad] = useState(scratchOnly || Boolean(editor.scratchpadId));
  const [type, setType] = useState(editor.relation?.relationType ?? 'related');
  const [label, setLabel] = useState(editor.relation?.label ?? relationTypes[0][1]);
  const [direction, setDirection] = useState(editor.relation?.isBidirectional ? 'both' : 'forward');
  const [preset, setPreset] = useState(editor.relation?.stylePreset ?? '');
  const presets = relationTypes.some(([key]) => key === type) ? relationTypes : [...relationTypes, [type, type] as const];
  return <form className="world-form board-relation-form" role="dialog" aria-label={editor.relation || editor.scratchpadId ? 'ویرایش یال' : 'یال تازه'}
    onChange={onDirty} onKeyDown={event => {
      if (event.key === 'Escape' && !busy) { event.stopPropagation(); onClose(); }
    }} onSubmit={event => {
      event.preventDefault();
      const style = stylePresets.find(([key]) => key === preset);
      onSave({
        relationType: type, label: label.trim(), isBidirectional: direction === 'both', reverseDirection: direction === 'reverse',
        stylePreset: preset || null, color: style?.[2] ?? editor.relation?.color ?? null, scratchpad,
      });
    }}>
    <h3>{editor.relation || editor.scratchpadId ? 'ویرایش یال' : 'یال تازه'}</h3>
    <p><bdi>{editor.source.name}</bdi> · <bdi>{editor.target.name}</bdi></p>
    {!scratchOnly && <div className="board-edge-mode" role="group" aria-label="نوع یال">
      <button type="button" className={!scratchpad ? 'primary-button' : 'secondary-button'} disabled={busy || Boolean(editor.relation || editor.scratchpadId)}
        onClick={() => setScratchpad(false)}>رابطه رسمی</button>
      <button type="button" className={scratchpad ? 'primary-button' : 'secondary-button'} disabled={busy || Boolean(editor.relation || editor.scratchpadId)}
        onClick={() => setScratchpad(true)}>یادداشت موقت</button>
    </div>}
    {!scratchpad && <>
      <label>نوع رابطه<select value={type} onChange={event => {
        const next = event.target.value;
        setType(next);
        setLabel(next === 'custom' ? '' : presets.find(([key]) => key === next)?.[1] ?? '');
      }}>{presets.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
      <div className="board-style-chips" role="group" aria-label="سبک معنایی">
        {stylePresets.map(([key, name, color]) => <button key={key} type="button" className="board-style-chip"
          data-active={preset === key || undefined} style={{ '--chip': color } as CSSProperties}
          onClick={() => setPreset(preset === key ? '' : key)}>{name}</button>)}
      </div>
    </>}
    <label>عنوان<input autoFocus dir="auto" value={label} required={!scratchpad} maxLength={scratchpad ? 200 : 160}
      onChange={event => setLabel(event.target.value)}/></label>
    <label>جهت<select value={direction} onChange={event => setDirection(event.target.value)}>
      <option value="forward">{editor.source.name} به {editor.target.name}</option>
      <option value="reverse">{editor.target.name} به {editor.source.name}</option>
      <option value="both">دوسویه</option>
    </select></label>
    <div className="world-actions">
      <button type="submit" className="primary-button" disabled={busy || (!scratchpad && !label.trim())}>ذخیره</button>
      <button type="button" className="secondary-button" disabled={busy} onClick={onClose}>لغو</button>
      {(editor.relation || editor.scratchpadId) && <button type="button" className="danger" disabled={busy} onClick={onDelete}>حذف</button>}
    </div>
  </form>;
}

export function BoardInspector({ world, card, busy, onDirty, onClose, onSave, onRemove, onRelated, onOpen, onExpand, onFocus }: {
  world: string; card: BoardNode; busy: boolean; onDirty: () => void; onClose: () => void;
  onSave: (fields: Record<string, unknown>) => void; onRemove: () => void;
  onRelated: (entity: EntityResult) => void; onOpen: OpenEntity;
  onExpand?: (mode: 'relations' | 'chapters') => void; onFocus?: () => void;
}) {
  const entity = card.entity;
  const [profile, setProfile] = useState<LoreProfile & { notes?: string }>();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!entity) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const catalog = entity.type === 8
        ? '/worlds/' + world + '/custom-entities/' + entity.id
        : entity.type === 5 ? '/worlds/' + world + '/events/' + entity.id
          : entity.type === 6 && entity.parentId
            ? '/worlds/' + world + '/stories/' + entity.parentId + '/chapters/' + entity.id
            : '/worlds/' + world + '/' + entityTypes[entity.type].tab + '/' + entity.id;
      const result = entity.type === 4
        ? api<EntityRelation[]>(entityPath(world, entity) + '/relations', { signal: controller.signal }).then(relations => ({ relations }))
        : api<LoreProfile & { notes?: string }>(catalog, { signal: controller.signal }).catch(() =>
          api<EntityRelation[]>(entityPath(world, entity) + '/relations', { signal: controller.signal }).then(relations => ({ relations })));
      void result.then(value => { if (!controller.signal.aborted) setProfile(value); },
        () => { if (!controller.signal.aborted) setError(true); });
    }, 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [world, entity]);

  const title = entity ? entity.name
    : card.nodeKind === 1 ? 'موجودیت در دسترس نیست'
      : card.nodeKind === 2 ? 'یادداشت'
        : card.nodeKind === 3 ? 'قاب گروه'
          : card.nodeKind === 4 ? 'درگاه تخته'
            : card.nodeKind === 5 ? 'تصویر مرجع' : 'برش نقشه';

  return <aside className="board-inspector" aria-label="جزئیات کارت" dir="rtl">
    <div className="world-section-header"><h3>{title}
      </h3>
      <button type="button" className="icon-button" aria-label="بستن جزئیات کارت" disabled={busy} onClick={onClose}><X size={17}/></button>
    </div>
    {entity && <>
      <div className="board-inspector-identity"><LoreAvatar name={entity.name} url={entity.avatarUrl} large/>
        <div><small>{entityTypes[entity.type].label}</small>
          {entity.subtitle && <p dir="auto">{entitySubtitle(entity.type, entity.subtitle)}</p>}</div>
      </div>
      {(profile?.summary ?? entity.summary) && <p className="board-inspector-summary" dir="auto">{profile?.summary ?? entity.summary}</p>}
      <div className="world-actions">
        <button type="button" className="primary-button" disabled={busy} onClick={() => onOpen(entity)}>باز کردن در دفتر جهان</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => onRelated(entity)}>افزودن همه مرتبط‌ها</button>
        {onExpand && <button type="button" className="secondary-button" disabled={busy} onClick={() => onExpand('chapters')}>افزودن هم‌فصل‌ها</button>}
        {onFocus && <button type="button" className="secondary-button" disabled={busy} onClick={onFocus}>تمرکز شبکه</button>}
      </div>
      {error ? <p role="alert">دریافت پرونده ناموفق بود.</p> : !profile && <LoadingSkeleton label="در حال دریافت پرونده…" variant="detail"/>}
      {profile && <>
        {'contentJson' in profile || 'notes' in profile
          ? <div className="board-story-preview"><LoreStory world={world} profile={{ ...profile, notes: profile.notes ?? '' }} onOpen={onOpen}/></div>
          : null}
        <section className="lore-connections" aria-label="روابط موجودیت"><h4>روابط</h4>
          {profile.relations?.length ? <ul className="connected-relation-list">{profile.relations.map(relation => {
            const partner = entityKey(relation.source) === entityKey(entity) ? relation.target : relation.source;
            return <li key={relation.id}><button type="button" className="entity-mention" data-entity-type={partner.type}
              onClick={() => onOpen(partner)}>{partner.name}</button><small dir="auto">{relation.label}</small></li>;
          })}</ul> : <p>هنوز رابطه‌ای ثبت نشده است.</p>}
        </section>
      </>}
    </>}
    {card.nodeKind !== 1 && <form className="world-form" onChange={onDirty} onSubmit={event => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      const fields: Record<string, unknown> = {
        text: String(values.get('text') ?? card.text ?? ''),
        color: String(values.get('color') ?? card.color ?? 'amber'),
        displayMode: String(values.get('displayMode') || card.displayMode || 'standard'),
      };
      if (card.nodeKind === 3) {
        const bind = String(values.get('bind') || '');
        if (!bind) {
          fields.boundEntityType = null;
          fields.boundEntityId = '00000000-0000-0000-0000-000000000000';
        } else {
          const [type, id] = bind.split(':');
          fields.boundEntityType = Number(type);
          fields.boundEntityId = id;
        }
      }
      onSave(fields);
    }}>
      {card.nodeKind === 2 || card.nodeKind === 5
        ? <label>{card.nodeKind === 5 ? 'عنوان تصویر' : 'متن یادداشت'}
          <textarea name="text" dir="auto" rows={card.nodeKind === 5 ? 2 : 7} maxLength={16000} defaultValue={card.text ?? ''}/></label>
        : <label>عنوان<input name="text" dir="auto" maxLength={200} defaultValue={card.text ?? ''}/></label>}
      {(card.nodeKind === 2 || card.nodeKind === 3) && <label>رنگ<select name="color" defaultValue={card.color ?? (card.nodeKind === 2 ? 'amber' : 'slate')}>
        {colors.map(([key, name]) => <option value={key} key={key}>{name}</option>)}
      </select></label>}
      {card.nodeKind === 3 && <FrameBindField world={world} card={card}/>}
      <label>حالت نمایش<select name="displayMode" defaultValue={card.displayMode ?? 'standard'}>
        <option value="compact">فشرده</option>
        <option value="standard">استاندارد</option>
        <option value="expanded">گسترده</option>
      </select></label>
      <button type="submit" className="primary-button" disabled={busy}>ذخیره تغییرات</button>
    </form>}
    {entity && <form className="world-form" onChange={onDirty} onSubmit={event => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      onSave({ displayMode: String(values.get('displayMode') || 'standard') });
    }}>
      <label>حالت نمایش<select name="displayMode" defaultValue={card.displayMode ?? 'standard'}>
        <option value="compact">فشرده</option>
        <option value="standard">استاندارد</option>
        <option value="expanded">گسترده</option>
      </select></label>
      <button type="submit" className="primary-button" disabled={busy}>ذخیره نمایش</button>
    </form>}
    {card.portal && <p className="board-inspector-summary">درگاه به «{card.portal.targetTitle}» با {(card.portal.nodeCount).toLocaleString('fa-IR')} کارت</p>}
    {card.mapSnippet && <p className="board-inspector-summary">برش از نقشه «{card.mapSnippet.title}»</p>}
    <button type="button" className="danger board-remove-card" disabled={busy} onClick={onRemove}>برداشتن از تخته</button>
  </aside>;
}

function FrameBindField({ world, card }: { world: string; card: BoardNode }) {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<EntityResult[]>([]);
  const current = card.boundEntityType && card.boundEntityId
    ? `${card.boundEntityType}:${card.boundEntityId}` : '';
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void searchEntities(world, query, controller.signal, 'Place,Group').then(setItems, () => setItems([]));
    }, 160);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [world, query]);
  return <>
    <label>جست‌وجوی اتصال هوشمند<input type="search" dir="auto" value={query} onChange={event => setQuery(event.target.value)}/></label>
    <label>اتصال به گروه/مکان<select name="bind" defaultValue={current}>
      <option value="">بدون اتصال</option>
      {current && !items.some(item => entityKey(item) === current) && <option value={current}>اتصال فعلی</option>}
      {items.map(item => <option key={entityKey(item)} value={entityKey(item)}>{item.name} · {entityTypes[item.type].label}</option>)}
    </select></label>
  </>;
}

export function SpawnPopover({ world, x, y, busy, existing, onClose, onPick, onNote }: {
  world: string; x: number; y: number; busy: boolean; existing: Set<string>;
  onClose: () => void; onPick: (entry: EntityResult) => void; onNote: () => void;
}) {
  return <div className="board-spawn-popover" style={{ left: x, top: y }} role="dialog" aria-label="ایجاد اتصال">
    <EntityPicker world={world} existing={existing} busy={busy} onAdd={onPick} onClose={onClose}
      types="Place,Character,Group,Map,Event,Chapter,CustomEntity"/>
    <button type="button" className="secondary-button" disabled={busy} onClick={onNote}>یادداشت تازه</button>
  </div>;
}
