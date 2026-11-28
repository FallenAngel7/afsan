import LoadingSkeleton from './LoadingSkeleton';
import { ScanText, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useActionDialog } from './ActionDialog';
import AiProviderPill from './AiProviderPill';
import { aiError, loreAi, type ContinuityIssue, type DraftEntity, type LoreProposals, type LoreType } from './aiLore';
import { readPreferredProvider, type AiProviderId } from './aiProviders';
import { entityTypes, type LoreAttribute } from './connectedLore';
import type { CustomEntityType } from './worlds';
import './aiLore.css';

const severities = { high: 'بالا', medium: 'متوسط', low: 'کم' } satisfies Record<ContinuityIssue['severity'], string>;
const categories = {
  timeline: 'گاه‌شمار', relation: 'رابطه', character_state: 'وضعیت شخصیت', location: 'مکان', other: 'سایر',
} satisfies Record<ContinuityIssue['category'], string>;
const loreTypes: LoreType[] = [2, 1, 3, 5, 8];
const placeKinds = { other: 'سایر', settlement: 'آبادی', region: 'ناحیه', landmark: 'نشان جغرافیایی' };
const eventFields = { era: 'دوره', dateLabel: 'تاریخ', category: 'دسته', color: 'رنگ' };

export function ChapterContinuity({ world, chapter, version, canCheck, close, embedded, providerId, onProviderChange }: {
  world: string; chapter: string; version: string; canCheck: boolean; close?: () => void; embedded?: boolean;
  providerId?: AiProviderId; onProviderChange?: (id: AiProviderId | undefined) => void;
}) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const lifetime = useRef<AbortController | null>(null);
  const [issues, setIssues] = useState<ContinuityIssue[]>();
  const [filter, setFilter] = useState<'all' | ContinuityIssue['severity']>('all');
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState<string>();
  const [message, setMessage] = useState('');
  const [localProvider, setLocalProvider] = useState<AiProviderId | undefined>(providerId ?? readPreferredProvider());
  const activeProvider = providerId ?? localProvider;
  const opening = useRef({ canCheck, version });

  useEffect(() => {
    if (!embedded) {
      const element = dialog.current!;
      if (!element.open) element.showModal();
    }
    const controller = new AbortController();
    lifetime.current = controller;
    void (async () => {
      try {
        setIssues(await loreAi.issues(world, chapter, controller.signal));
        if (!embedded && opening.current.canCheck && !controller.signal.aborted)
          await check(opening.current.version, controller.signal);
      } catch (error) {
        if (!controller.signal.aborted) setMessage(aiError(error));
      }
    })();
    return () => controller.abort();
  }, [world, chapter, embedded]);

  async function check(savedVersion: string, signal?: AbortSignal) {
    setChecking(true);
    setMessage('');
    try { setIssues(await loreAi.check(world, chapter, savedVersion, activeProvider, signal)); }
    catch (error) { if (!signal?.aborted) setMessage(aiError(error)); }
    finally { if (!signal?.aborted) setChecking(false); }
  }

  async function update(issue: ContinuityIssue, status: 'resolved' | 'dismissed') {
    const signal = lifetime.current?.signal;
    setSaving(issue.id);
    setMessage('');
    try {
      await loreAi.updateIssue(world, chapter, issue.id, status, signal);
      setIssues(rows => rows?.map(row => row.id === issue.id ? { ...row, status } : row));
    } catch (error) { if (!signal?.aborted) setMessage(aiError(error)); }
    finally { if (!signal?.aborted) setSaving(undefined); }
  }

  const active = (issues?.filter(issue => issue.status === 'open') ?? [])
    .filter(issue => filter === 'all' || issue.severity === filter);
  const reviewed = issues?.filter(issue => issue.status !== 'open') ?? [];
  const body = <>
    {!embedded && <header className="ai-lore-header">
      <h2 id={title}>بررسی تناقض‌ها</h2>
      <button type="button" className="icon-button" aria-label="بستن بررسی تناقض‌ها"
        onClick={() => dialog.current?.close()}><X size={19}/></button>
    </header>}
    {embedded && <header className="story-dock-section-header">
      <h4 id={title}>تناقض‌های تداوم</h4>
      <select aria-label="فیلتر شدت" value={filter} onChange={event => setFilter(event.target.value as typeof filter)}>
        <option value="all">همه</option>
        {(Object.keys(severities) as ContinuityIssue['severity'][]).map(key =>
          <option key={key} value={key}>{severities[key]}</option>)}
      </select>
    </header>}
    {!embedded && <AiProviderPill compact value={activeProvider} onChange={id => {
      setLocalProvider(id);
      onProviderChange?.(id);
    }}/>}
    <button type="button" className="secondary-button" disabled={checking || Boolean(saving) || !canCheck}
      onClick={() => void check(version, lifetime.current?.signal)}><ScanText size={16}/> بررسی دوباره</button>
    {!canCheck && <p role="status" className="ai-lore-feedback">پس از ذخیرهٔ فصل، بررسی را اجرا کنید.</p>}
    {checking && <p role="status" className="ai-lore-feedback">در حال بررسی متن فصل و دفتر جهان…</p>}
    {!issues && !message && <LoadingSkeleton label="در حال دریافت نتیجه‌ها…" variant="detail"/>}
    {message && <p role="alert" className="ai-lore-feedback">{message}</p>}
    <div className={embedded ? 'story-continuity-scroll' : 'ai-lore-scroll'}>
      {issues && !active.length && !checking && <p>مورد بازی برای بررسی وجود ندارد.</p>}
      {(Object.keys(severities) as ContinuityIssue['severity'][]).map(severity => {
        const group = active.filter(issue => issue.severity === severity);
        return group.length > 0 && <section key={severity} className="ai-issue-group" data-severity={severity}>
          <h3>{severities[severity]}</h3>
          {group.map(issue => <article key={issue.id} className="ai-lore-card">
            <strong>{categories[issue.category]}</strong>
            {issue.quote && <blockquote dir="auto">{issue.quote}</blockquote>}
            <p dir="auto">{issue.explanation}</p>
            {issue.suggestedFix && <p><small>پیشنهاد اصلاح</small><br/><bdi>{issue.suggestedFix}</bdi></p>}
            <div className="ai-lore-actions">
              <button type="button" className="secondary-button" disabled={checking || Boolean(saving)}
                onClick={() => void update(issue, 'resolved')}>حل شد</button>
              <button type="button" className="secondary-button" disabled={checking || Boolean(saving)}
                onClick={() => void update(issue, 'dismissed')}>نادیده گرفتن</button>
            </div>
          </article>)}
        </section>;
      })}
      {reviewed.length > 0 && <details>
        <summary>موارد بررسی‌شده ({reviewed.length.toLocaleString('fa-IR')})</summary>
        {reviewed.map(issue => <article key={issue.id} className="ai-lore-card">
          <small>{issue.status === 'resolved' ? 'حل شد' : 'نادیده گرفته شد'}</small>
          <p dir="auto">{issue.explanation}</p>
        </article>)}
      </details>}
    </div>
  </>;

  if (embedded) return <div className="story-continuity-embed" aria-labelledby={title}>{body}</div>;

  return <dialog ref={dialog} dir="rtl" className="ai-lore-dialog ai-lore-drawer ai-continuity" aria-labelledby={title}
    onClose={close} onCancel={event => { event.preventDefault(); dialog.current?.close(); }}>
    {body}
  </dialog>;
}

export function ChapterExtraction({ world, chapter, text, customTypes, close, committed, providerId }: {
  world: string; chapter: string; text: string; customTypes: CustomEntityType[]; close: () => void;
  committed: () => void; providerId?: AiProviderId;
}) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const lifetime = useRef<AbortController | null>(null);
  const [proposals, setProposals] = useState<LoreProposals>();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [edited, setEdited] = useState(false);
  const [busy, setBusy] = useState<'extracting' | 'committing'>();
  const [message, setMessage] = useState('');
  const [localProvider, setLocalProvider] = useState<AiProviderId | undefined>(providerId ?? readPreferredProvider());
  const ask = useActionDialog();
  const activeProvider = providerId ?? localProvider;

  useEffect(() => {
    const element = dialog.current!;
    if (!element.open) element.showModal();
    const controller = new AbortController();
    lifetime.current = controller;
    void extract(controller.signal);
    return () => controller.abort();
  }, [world, chapter, text]);

  async function extract(signal?: AbortSignal) {
    setBusy('extracting');
    setMessage('');
    try {
      const rows = await loreAi.extract(world, chapter, text, activeProvider, signal);
      setProposals({ ...rows, entities: rows.entities.map(entity => ({ ...entity, reuseId: entity.existingMatchId })) });
      setSelected(new Set());
      setEdited(false);
    } catch (error) { if (!signal?.aborted) setMessage(aiError(error)); }
    finally { if (!signal?.aborted) setBusy(undefined); }
  }

  async function dismiss() {
    if (busy === 'committing') return;
    if (edited && !await ask({ title: 'بستن مرور استخراج',
      message: 'ویرایش‌ها و انتخاب‌های این پیش‌نویس کنار گذاشته می‌شوند.', actionLabel: 'کنار گذاشتن' })) return;
    dialog.current?.close();
  }

  function update(id: string, change: Partial<DraftEntity>) {
    setEdited(true);
    setProposals(previous => previous && { ...previous,
      entities: previous.entities.map(item => item.draftId === id ? { ...item, ...change } : item) });
  }

  function toggle(id: string, checked: boolean) {
    setEdited(true);
    setSelected(previous => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else {
        next.delete(id);
        for (const relation of proposals?.relations ?? []) {
          if (relation.sourceDraftId === id || relation.targetDraftId === id) next.delete(relation.draftId);
        }
      }
      return next;
    });
  }

  const entities = proposals?.entities.filter(item => selected.has(item.draftId)) ?? [];
  const relations = proposals?.relations.filter(item => selected.has(item.draftId) &&
    selected.has(item.sourceDraftId) && selected.has(item.targetDraftId)) ?? [];
  const names = new Map(proposals?.entities.map(item => [item.draftId, item.reuseId ? item.existingMatchName : item.name]));
  const canCommit = entities.every(item => item.reuseId ||
    (item.name.trim() && (item.type !== 8 || item.customEntityTypeId))) &&
    (entities.some(item => !item.reuseId) || relations.length > 0);

  async function commit(event: FormEvent) {
    event.preventDefault();
    if (busy || !canCommit) return;
    const signal = lifetime.current?.signal;
    setBusy('committing');
    setMessage('');
    try {
      await loreAi.commit(world, chapter, { entities, relations }, signal);
      committed();
      dialog.current?.close();
    } catch (error) { if (!signal?.aborted) setMessage(aiError(error)); }
    finally { if (!signal?.aborted) setBusy(undefined); }
  }

  return <dialog ref={dialog} dir="rtl" className="ai-lore-dialog ai-extract" aria-labelledby={title}
    onClose={close} onCancel={event => { event.preventDefault(); void dismiss(); }}>
    <form onSubmit={event => void commit(event)}>
      <header className="ai-lore-header">
        <h2 id={title}>استخراج به دفتر جهان</h2>
        <AiProviderPill compact value={activeProvider} onChange={setLocalProvider}/>
        <button type="button" className="icon-button" aria-label="بستن مرور استخراج" disabled={busy === 'committing'}
          onClick={() => void dismiss()}><X size={19}/></button>
      </header>
      <div className="ai-lore-scroll">
        {busy === 'extracting' && <p role="status">در حال استخراج پیشنهادها…</p>}
        {proposals && proposals.entities.length === 0 && <p>موردی برای ثبت پیشنهاد نشد.</p>}
        {proposals && proposals.entities.length > 0 && <fieldset disabled={Boolean(busy)}>
          <legend>پرونده‌های پیشنهادی</legend>
          {proposals.entities.map(item => <article key={item.draftId} className="ai-lore-card">
            <label className="ai-lore-check"><input type="checkbox" checked={selected.has(item.draftId)}
              onChange={event => toggle(item.draftId, event.target.checked)}/>
              <bdi>{item.name}</bdi><small>{entityTypes[item.type].label}</small>
            </label>
            {item.existingMatchId && <div className="ai-lore-match">
              <span>مشابه در دفتر جهان <bdi>{item.existingMatchName}</bdi></span>
              <label>روش ثبت <select value={item.reuseId ? 'reuse' : 'create'} onChange={event =>
                update(item.draftId, { reuseId: event.target.value === 'reuse' ? item.existingMatchId : null })}>
                <option value="reuse">استفاده از پروندهٔ موجود در رابطه‌ها</option>
                <option value="create">ساخت پرونده با نام متمایز</option>
              </select></label>
            </div>}
            {!item.reuseId && <div className="ai-lore-fields">
              <label>نام<input dir="auto" maxLength={item.type === 5 || item.type === 8 ? 200 : 160}
                value={item.name} onChange={event => update(item.draftId, { name: event.target.value })}/></label>
              <label>نوع<select value={item.type} onChange={event => {
                const type = Number(event.target.value) as LoreType;
                update(item.draftId, { type, customEntityTypeId: type === 8 ? item.customEntityTypeId : null,
                  subtitle: type === 1 ? 'other' : item.type === 1 ? '' : item.subtitle,
                  ...(type !== item.type ? { existingMatchId: null, existingMatchName: null } : {}) });
              }}>{loreTypes.map(type => <option key={type} value={type}>{entityTypes[type].label}</option>)}</select></label>
              {item.type === 8 && <label>نوع سفارشی<select value={item.customEntityTypeId ?? ''}
                onChange={event => update(item.draftId, { customEntityTypeId: event.target.value || null })}>
                <option value="">انتخاب نوع</option>
                {customTypes.map(type => <option key={type.id} value={type.id}>{type.singularName}</option>)}
              </select></label>}
              {item.type === 1 ? <label>نوع مکان<select value={item.subtitle ?? 'other'} onChange={event =>
                update(item.draftId, { subtitle: event.target.value })}>
                {Object.entries(placeKinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label> : <label>{item.type === 5 ? 'برچسب تاریخ' : 'عنوان فرعی'}
                <input dir="auto" value={item.subtitle ?? ''} maxLength={item.type === 5 ? 100 : item.type === 8 ? 200 : 500}
                  onChange={event => update(item.draftId, { subtitle: event.target.value })}/></label>}
              <label className="ai-lore-full">خلاصه<textarea rows={2} dir="auto" maxLength={500} value={item.summary ?? ''}
                onChange={event => update(item.draftId, { summary: event.target.value })}/></label>
              {!!item.attributes?.length && <div className="ai-lore-full">
                <small>ویژگی‌ها</small>
                {item.attributes.map((field, index) => <AttributeInput key={index} field={field} eventField={item.type === 5}
                  onChange={next => update(item.draftId, { attributes: item.attributes?.map((attr, at) => at === index ? next : attr) })}
                  onRemove={() => update(item.draftId, { attributes: item.attributes?.filter((_, at) => at !== index) })}/>)}
              </div>}
            </div>}
          </article>)}
        </fieldset>}
        {!!proposals?.relations.length && <fieldset disabled={Boolean(busy)}>
          <legend>روابط پیشنهادی</legend>
          {proposals.relations.map(relation => <label className="ai-lore-card ai-lore-check" key={relation.draftId}>
            <input type="checkbox" checked={selected.has(relation.draftId)}
              disabled={!selected.has(relation.sourceDraftId) || !selected.has(relation.targetDraftId)}
              onChange={event => toggle(relation.draftId, event.target.checked)}/>
            <span><bdi>{names.get(relation.sourceDraftId)}</bdi> {relation.isBidirectional ? '↔' : '←'} <bdi>{names.get(relation.targetDraftId)}</bdi></span>
            <small dir="auto">{relation.label}</small>
          </label>)}
        </fieldset>}
      </div>
      {message && <p role="alert" className="ai-lore-feedback">{message}</p>}
      <footer className="ai-lore-actions">
        <button type="button" className="secondary-button" disabled={busy === 'committing'} onClick={() => void dismiss()}>انصراف</button>
        {message && !proposals && <button type="button" className="secondary-button" disabled={Boolean(busy)}
          onClick={() => void extract(lifetime.current?.signal)}>تلاش دوباره</button>}
        {!!proposals?.entities.length && <button type="submit" className="primary-button" disabled={Boolean(busy) || !canCommit}>
          {busy === 'committing' ? 'در حال ثبت…' : 'ثبت موارد انتخاب‌شده'}
        </button>}
      </footer>
    </form>
  </dialog>;
}

function AttributeInput({ field, eventField, onChange, onRemove }: {
  field: LoreAttribute; eventField: boolean; onChange: (next: LoreAttribute) => void; onRemove: () => void;
}) {
  return <div className="ai-lore-attribute">
    {eventField ? <select aria-label="نوع ویژگی" value={field.key} onChange={event => onChange({ ...field, key: event.target.value })}>
      {!Object.hasOwn(eventFields, field.key) && <option value={field.key}>{field.key}</option>}
      {Object.entries(eventFields).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select> : <input aria-label="نام ویژگی" dir="auto" maxLength={100} value={field.key}
      onChange={event => onChange({ ...field, key: event.target.value })}/>}
    <input aria-label="مقدار ویژگی" dir="auto" maxLength={500} value={field.value}
      onChange={event => onChange({ ...field, value: event.target.value })}/>
    <button type="button" className="icon-button" aria-label="حذف ویژگی از پیش‌نویس" onClick={onRemove}><X size={15}/></button>
  </div>;
}
