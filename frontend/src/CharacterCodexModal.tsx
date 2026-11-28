import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowRight, ExternalLink, Pin, PinOff, X } from 'lucide-react';
import { LoreAvatar } from './LoreProfile';
import { castRoleLabels, upsertCastMember, type CastRole } from './chapterArcs';
import { entityTypes, type EntityType, type OpenEntity } from './connectedLore';
import {
  cachedDossier, faDigits, getCharacterDossier, invalidateDossier, patchCharacterQuickNote,
  type CharacterDossier, type DossierAppearance,
} from './characters';
import { statusLabels, type CharacterStatus } from './characterRosterData';
import { arcTypes, flaw, milestones, resolution } from './CharacterArc';
import { worldPath } from './routes';

type Tab = 'overview' | 'arc' | 'relations' | 'timeline';
type Position = { x: number; y: number };

const positionKey = 'afsan.codex.pos';
const pinKey = 'afsan.codex.pinned';
const WIDTH = 380;
const NOTE_LIMIT = 2000;
const AUTOSAVE_MS = 900;
const statusOrder = Object.keys(statusLabels) as CharacterStatus[];

function readPosition(): Position | null {
  try {
    const value = JSON.parse(localStorage.getItem(positionKey) ?? 'null') as Position | null;
    return value && Number.isFinite(value.x) && Number.isFinite(value.y) ? value : null;
  } catch { return null; }
}

function clamp(position: Position, element: HTMLElement | null): Position {
  const width = element?.offsetWidth ?? WIDTH;
  const height = element?.offsetHeight ?? 200;
  return {
    x: Math.min(Math.max(8, position.x), Math.max(8, window.innerWidth - width - 8)),
    y: Math.min(Math.max(8, position.y), Math.max(8, window.innerHeight - Math.min(height, 120))),
  };
}

/**
 * Non-blocking "Character Codex" sheet: fixed, draggable and pinnable, so the author can keep
 * reading and typing in the manuscript while it is open. It is deliberately not a modal <dialog>.
 */
export default function CharacterCodexModal({ world, characterId, chapterId, storyId, refreshKey, onSwitchCharacter,
  onClose, onOpen, onJumpChapter, onCastEdited }: {
  world: string; characterId: string; chapterId?: string | null; storyId?: string | null; refreshKey?: string | number;
  onSwitchCharacter: (id: string) => void; onClose: () => void; onOpen: OpenEntity;
  onJumpChapter: (appearance: DossierAppearance) => void;
  /** Called after the current chapter's cast row was edited here, so the cast panel can reload. */
  onCastEdited?: () => void;
}) {
  const sheet = useRef<HTMLElement>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [dossier, setDossier] = useState<CharacterDossier | null>(() => cachedDossier(characterId, chapterId) ?? null);
  const [error, setError] = useState<string | null>(null);
  const [quickError, setQuickError] = useState<string | null>(null);
  // Latest known version per character; PATCHes are chained so back-to-back saves never conflict with each other.
  const versionRef = useRef<{ id: string; version: string } | null>(null);
  const saveChain = useRef<Promise<unknown>>(Promise.resolve());
  const [reload, setReload] = useState(0);
  const [history, setHistory] = useState<string[]>([]);
  const [pinned, setPinned] = useState(() => localStorage.getItem(pinKey) === '1');
  const [position, setPosition] = useState<Position | null>(() => readPosition());
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const lastCharacter = useRef(characterId);

  useEffect(() => {
    const cached = cachedDossier(characterId, chapterId);
    if (cached) setDossier(cached);
    else if (dossier?.id !== characterId) setDossier(null);
    setError(null);
    setQuickError(null);
    const controller = new AbortController();
    void getCharacterDossier(world, characterId, chapterId, controller.signal).then(row => {
      if (controller.signal.aborted) return;
      versionRef.current = { id: row.id, version: row.version };
      setDossier(row);
    }).catch(reason => {
      if (controller.signal.aborted) return;
      setError(reason instanceof Error ? reason.message : 'پرونده شخصیت بارگذاری نشد.');
    });
    return () => controller.abort();
  }, [world, characterId, chapterId, refreshKey, reload]);

  useEffect(() => {
    if (lastCharacter.current !== characterId) { lastCharacter.current = characterId; setTab('overview'); }
  }, [characterId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || pinned || event.defaultPrevented) return;
      if (document.querySelector('dialog[open]')) return; // an in-app dialog owns Escape first
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pinned, onClose]);

  useEffect(() => {
    const onResize = () => setPosition(current => current ? clamp(current, sheet.current) : current);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  function togglePin() {
    setPinned(value => {
      localStorage.setItem(pinKey, value ? '0' : '1');
      return !value;
    });
  }

  function startDrag(event: ReactPointerEvent<HTMLElement>) {
    if (pinned || event.button !== 0 || (event.target as Element).closest('button')) return;
    const rect = sheet.current?.getBoundingClientRect();
    if (!rect) return;
    drag.current = { dx: event.clientX - rect.left, dy: event.clientY - rect.top };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveDrag(event: ReactPointerEvent<HTMLElement>) {
    if (!drag.current) return;
    setPosition(clamp({ x: event.clientX - drag.current.dx, y: event.clientY - drag.current.dy }, sheet.current));
  }
  function endDrag(event: ReactPointerEvent<HTMLElement>) {
    if (!drag.current) return;
    drag.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
    setPosition(current => {
      if (current) localStorage.setItem(positionKey, JSON.stringify(current));
      return current;
    });
  }

  const switchTo = useCallback((id: string) => {
    if (id === characterId) return;
    setHistory(stack => [...stack, characterId].slice(-12));
    onSwitchCharacter(id);
  }, [characterId, onSwitchCharacter]);

  function goBack() {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory(stack => stack.slice(0, -1));
    onSwitchCharacter(previous);
  }

  const dossierRef = useRef(dossier);
  dossierRef.current = dossier;

  /** Continuity note / status PATCH. Throws the server's Persian message so callers can show it inline. */
  function saveQuick(body: { continuityNote?: string; status?: CharacterStatus }) {
    const id = characterId;
    const run = async () => {
      const known = versionRef.current?.id === id ? versionRef.current.version : dossierRef.current?.id === id ? dossierRef.current.version : null;
      if (!known) throw new Error('پرونده هنوز بارگذاری نشده است.');
      const result = await patchCharacterQuickNote(world, id, { version: known, ...body });
      versionRef.current = { id, version: result.version };
      invalidateDossier(id);
      setDossier(current => current && current.id === id
        ? { ...current, version: result.version, status: result.status, continuityNote: result.continuityNote ?? null }
        : current);
    };
    const next = saveChain.current.then(run, run);
    saveChain.current = next.catch(() => undefined);
    return next;
  }

  async function changeStatus(status: CharacterStatus) {
    setQuickError(null);
    try { await saveQuick({ status }); }
    catch (reason) { setQuickError(reason instanceof Error ? reason.message : 'وضعیت ذخیره نشد.'); }
  }

  async function saveCast(input: { role?: CastRole; emotionalState: string; arcNote: string }) {
    if (!chapterId || !dossier) return;
    await upsertCastMember(world, chapterId, dossier.id, {
      ...input, version: dossier.currentChapterArc?.version,
    });
    invalidateDossier(dossier.id);
    setReload(value => value + 1);
    onCastEdited?.();
  }

  const style = pinned ? undefined : position ? { left: position.x, top: position.y } : undefined;
  const titleId = 'codex-title-' + characterId;
  const arc = dossier?.currentChapterArc;

  return <section ref={sheet} className={'codex' + (pinned ? ' is-pinned' : '') + (position && !pinned ? ' is-placed' : '')}
    style={style} role="dialog" aria-modal="false" aria-labelledby={titleId}>
    <header className="codex-header" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag}
      onPointerCancel={endDrag} title={pinned ? undefined : 'برای جابه‌جایی بکشید'}>
      {history.length > 0 && <button type="button" className="icon-button codex-back" aria-label="شخصیت قبلی" onClick={goBack}>
        <ArrowRight size={16}/>
      </button>}
      <div className={'codex-portrait' + (arc ? ' is-active' : '')}>
        <LoreAvatar large name={dossier?.name ?? '؟'} url={dossier?.avatarUrl}/>
      </div>
      <div className="codex-heading">
        <h2 id={titleId}><bdi>{dossier?.name ?? 'پرونده شخصیت'}</bdi></h2>
        {dossier?.roleOrTitle && <p className="codex-banner">{dossier.roleOrTitle}</p>}
        {dossier && <span className="codex-count">حضور در {faDigits(dossier.appearanceCount)} فصل</span>}
        {dossier && <select className="codex-status" aria-label="وضعیت شخصیت" value={dossier.status}
          onPointerDown={event => event.stopPropagation()} onChange={event => void changeStatus(event.target.value as CharacterStatus)}>
          {statusOrder.map(status => <option key={status} value={status}>{statusLabels[status]}</option>)}
        </select>}
      </div>
      <div className="codex-header-actions">
        <button type="button" className="icon-button" aria-pressed={pinned}
          aria-label={pinned ? 'برداشتن سنجاق' : 'سنجاق به کنار صفحه'} onClick={togglePin}>
          {pinned ? <PinOff size={16}/> : <Pin size={16}/>}
        </button>
        <button type="button" className="icon-button" aria-label="بستن پرونده" onClick={onClose}><X size={16}/></button>
      </div>
    </header>

    {dossier && <Scratchpad key={dossier.id} note={dossier.continuityNote ?? ''} onSave={value => saveQuick({ continuityNote: value })}/>}
    {quickError && <p className="codex-error codex-quick-error" role="alert">{quickError}</p>}

    <div className="codex-tabs" role="tablist" aria-label="بخش‌های پرونده">
      <button type="button" role="tab" aria-selected={tab === 'overview'} onClick={() => setTab('overview')}>نمای کلی</button>
      <button type="button" role="tab" aria-selected={tab === 'arc'} onClick={() => setTab('arc')}>قطب‌نمای قوس</button>
      <button type="button" role="tab" aria-selected={tab === 'relations'} onClick={() => setTab('relations')}>
        روابط{dossier ? ' ' + faDigits(dossier.relations.length + dossier.factions.length) : ''}
      </button>
      <button type="button" role="tab" aria-selected={tab === 'timeline'} onClick={() => setTab('timeline')}>حضور در فصل‌ها</button>
    </div>

    <div className="codex-body" role="tabpanel">
      {error && <div className="codex-error" role="alert">
        <p>{error}</p>
        <button type="button" className="secondary-button" onClick={() => setReload(value => value + 1)}>تلاش دوباره</button>
      </div>}
      {!dossier && !error && <div className="codex-skeleton" role="status" aria-label="در حال بارگذاری پرونده">
        <span/><span/><span/>
      </div>}
      {dossier && tab === 'overview' && <Overview dossier={dossier} canEditCast={Boolean(chapterId)} onSaveCast={saveCast} onOpen={onOpen}/>}
      {dossier && tab === 'arc' && <ArcCompass dossier={dossier} editHref={worldPath(world, 'characters', characterId)}/>}
      {dossier && tab === 'relations' && <Relations dossier={dossier} onSwitch={switchTo} onOpen={onOpen}/>}
      {dossier && tab === 'timeline' && <Timeline dossier={dossier} chapterId={chapterId} storyId={storyId}
        onJump={onJumpChapter}/>}
    </div>

    <footer className="codex-footer">
      <a className="secondary-button" href={worldPath(world, 'characters', characterId)} target="_blank" rel="noopener">
        <ExternalLink size={15}/> ویرایش در دفتر جهان
      </a>
      <button type="button" className="secondary-button" onClick={togglePin}>{pinned ? 'رها کردن' : 'سنجاق'}</button>
    </footer>
  </section>;
}

/** Pinned continuity note: autosaves shortly after typing stops and on blur. */
function Scratchpad({ note, onSave }: { note: string; onSave: (value: string) => Promise<void> }) {
  const [value, setValue] = useState(note);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const dirty = useRef(false);
  const latest = useRef(value);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => { if (!dirty.current) { setValue(note); latest.current = note; } }, [note]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function commit() {
    window.clearTimeout(timer.current);
    if (!dirty.current) return;
    const sent = latest.current;
    dirty.current = false;
    setState('saving');
    try {
      await onSave(sent.trim());
      setState('saved');
      setMessage('');
    } catch (reason) {
      if (latest.current === sent) dirty.current = true;
      setState('error');
      setMessage(reason instanceof Error ? reason.message : 'یادداشت ذخیره نشد.');
    }
  }

  function change(next: string) {
    latest.current = next;
    dirty.current = true;
    setValue(next);
    setState('idle');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void commit(), AUTOSAVE_MS);
  }

  return <section className="codex-scratchpad" aria-label="یادداشت پیوستگی">
    <label>
      <span>یادداشت پیوستگی
        <small role="status">{state === 'saving' ? 'در حال ذخیره…' : state === 'saved' ? 'ذخیره شد' : ''}</small>
      </span>
      <textarea value={value} rows={2} maxLength={NOTE_LIMIT} dir="rtl" placeholder="مثلاً: زخم شانهٔ چپش هنوز خوب نشده؛ از دیدار با پدر خبر ندارد…"
        onChange={event => change(event.target.value)} onBlur={() => void commit()}/>
    </label>
    {state === 'error' && <p className="codex-error" role="alert">{message}
      <button type="button" className="secondary-button" onClick={() => { dirty.current = true; void commit(); }}>تلاش دوباره</button>
    </p>}
  </section>;
}

function ArcCompass({ dossier, editHref }: { dossier: CharacterDossier; editHref: string }) {
  const arc = dossier.characterArc;
  const rows = [...flaw, ...resolution, ...milestones].filter(([key]) => arc?.[key]?.trim());
  const type = arcTypes.find(item => item.value === arc?.arcType);
  if (!type && !rows.length) return <div className="codex-empty">
    <p className="codex-muted">برای این شخصیت هنوز قوسی ثبت نشده است.</p>
    <a className="secondary-button" href={editHref} target="_blank" rel="noopener">تعریف قوس در دفتر جهان</a>
  </div>;
  return <div className="codex-arc">
    {type && <p className="codex-arc-type"><span className="codex-role">قوس {type.label}</span> <small className="codex-muted">{type.hint}</small></p>}
    <dl>
      {rows.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{arc?.[key]}</dd></div>)}
    </dl>
    <a className="codex-jump" href={editHref} target="_blank" rel="noopener">ویرایش قوس در دفتر جهان ↗</a>
  </div>;
}

/** Edit form for this chapter's cast row. POV rows keep their role (it comes from the chapter). */
function CastEditor({ arc, onSave }: {
  arc: CharacterDossier['currentChapterArc']; onSave: (input: { role?: CastRole; emotionalState: string; arcNote: string }) => Promise<void>;
}) {
  const [role, setRole] = useState<CastRole>(arc?.role ?? 'present');
  const [mood, setMood] = useState(arc?.emotionalState ?? '');
  const [note, setNote] = useState(arc?.arcNote ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isPov = arc?.role === 'pov';
  const dirty = role !== (arc?.role ?? 'present') || mood !== (arc?.emotionalState ?? '') || note !== (arc?.arcNote ?? '') || !arc;
  useEffect(() => {
    setRole(arc?.role ?? 'present'); setMood(arc?.emotionalState ?? ''); setNote(arc?.arcNote ?? '');
  }, [arc?.role, arc?.emotionalState, arc?.arcNote, arc?.version]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(null);
    try { await onSave({ role: isPov ? undefined : role, emotionalState: mood.trim(), arcNote: note.trim() }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'ذخیره نشد.'); }
    finally { setBusy(false); }
  }

  return <form className="codex-cast-form" onSubmit={event => void submit(event)}>
    <label>نقش در فصل
      {isPov ? <output>{castRoleLabels.pov}</output>
        : <select value={role} onChange={event => setRole(event.target.value as CastRole)}>
          <option value="present">{castRoleLabels.present}</option>
          <option value="mentioned">{castRoleLabels.mentioned}</option>
        </select>}
    </label>
    <label>حالت احساسی
      <input value={mood} maxLength={120} onChange={event => setMood(event.target.value)} placeholder="مثلاً: مضطرب"/>
    </label>
    <label>یادداشت قوس در این فصل
      <textarea value={note} rows={2} maxLength={500} onChange={event => setNote(event.target.value)}/>
    </label>
    {error && <p className="codex-error" role="alert">{error}</p>}
    <button type="submit" className="primary-button" disabled={busy || !dirty}>{arc ? 'ذخیره در فصل' : 'افزودن به فصل'}</button>
  </form>;
}

function Overview({ dossier, canEditCast, onSaveCast, onOpen }: {
  dossier: CharacterDossier; canEditCast: boolean; onOpen: OpenEntity;
  onSaveCast: (input: { role?: CastRole; emotionalState: string; arcNote: string }) => Promise<void>;
}) {
  const arc = dossier.currentChapterArc;
  const seen = dossier.lastSeen;
  const description = dossier.fullDescription || dossier.shortBio;
  return <div className="codex-overview">
    {description && <p className="codex-bio">{description}</p>}
    {(dossier.attributes.length > 0 || dossier.aliases.length > 0 || dossier.home) && <div className="codex-stats">
      {dossier.attributes.map(attribute => <span className="codex-stat" key={attribute.key}>
        <small>{attribute.key}</small>{attribute.value && <b>{attribute.value}</b>}
      </span>)}
      {dossier.aliases.map(alias => <span className="codex-stat is-alias" key={'alias:' + alias}>
        <small>نام دیگر</small><b><bdi>{alias}</bdi></b>
      </span>)}
      {dossier.home && <button type="button" className="codex-stat is-link" onClick={() => onOpen({ id: dossier.home!.id, type: 1 })}>
        <small>خاستگاه</small><b><bdi>{dossier.home.name}</bdi></b>
      </button>}
    </div>}
    <section className="codex-callout" aria-label="وضعیت در این فصل">
      <div>
        <h3>وضعیت در این فصل</h3>
        {canEditCast ? <CastEditor arc={arc} onSave={onSaveCast}/> : arc ? <>
          <span className="codex-role">{castRoleLabels[arc.role] ?? arc.role}</span>
          {arc.emotionalState && <span className="codex-mood">{arc.emotionalState}</span>}
          {arc.arcNote && <p>{arc.arcNote}</p>}
          {!arc.emotionalState && !arc.arcNote && <p className="codex-muted">هنوز حالت یا یادداشتی ثبت نشده است.</p>}
        </> : <p className="codex-muted">در این فصل حضور ثبت‌شده‌ای ندارد.</p>}
      </div>
      <div>
        <h3>از فصل قبل</h3>
        {seen ? <>
          <span className="codex-muted"><bdi>{seen.chapterTitle}</bdi></span>
          {seen.emotionalState && <span className="codex-mood">{seen.emotionalState}</span>}
          {seen.arcNote && <p>{seen.arcNote}</p>}
        </> : <p className="codex-muted">پیش از این فصل دیده نشده است.</p>}
      </div>
    </section>
  </div>;
}

function Relations({ dossier, onSwitch, onOpen }: { dossier: CharacterDossier; onSwitch: (id: string) => void; onOpen: OpenEntity }) {
  if (!dossier.relations.length && !dossier.factions.length)
    return <p className="codex-muted codex-empty">هنوز رابطه‌ای برای این شخصیت ثبت نشده است.</p>;
  const arrow = (direction: string) => direction === 'both' ? '↔' : direction === 'out' ? '←' : '→';
  return <ul className="codex-relations">
    {dossier.relations.map(relation => <li key={relation.relationId}>
      <button type="button" onClick={() => relation.targetType === 2
        ? onSwitch(relation.targetId)
        : onOpen({ id: relation.targetId, type: relation.targetType as EntityType, parentId: relation.targetParentId ?? undefined })}>
        <LoreAvatar name={relation.targetName} url={relation.targetAvatarUrl}/>
        <span className="codex-relation-text">
          <strong><bdi>{relation.targetName}</bdi></strong>
          <small>{entityTypes[relation.targetType]?.label ?? ''}</small>
        </span>
        <span className="codex-relation-badge">
          <bdi>{dossier.name}</bdi> {arrow(relation.direction)} <bdi>{relation.targetName}</bdi>
          {relation.relationLabel && <> • {relation.relationLabel}</>}
        </span>
      </button>
    </li>)}
    {dossier.factions.map(faction => <li key={'faction:' + faction.id}>
      <button type="button" onClick={() => onOpen({ id: faction.id, type: 3 })}>
        <LoreAvatar name={faction.name} url={faction.avatarUrl}/>
        <span className="codex-relation-text">
          <strong><bdi>{faction.name}</bdi></strong>
          <small>{entityTypes[3].label}</small>
        </span>
        <span className="codex-relation-badge">عضویت{faction.role ? ' • ' + faction.role : ''}</span>
      </button>
    </li>)}
  </ul>;
}

function Timeline({ dossier, chapterId, storyId, onJump }: {
  dossier: CharacterDossier; chapterId?: string | null; storyId?: string | null; onJump: (appearance: DossierAppearance) => void;
}) {
  if (!dossier.appearances.length) return <p className="codex-muted codex-empty">هنوز در هیچ فصلی حضور نداشته است.</p>;
  const groups: { storyId: string; title: string; rows: DossierAppearance[] }[] = [];
  for (const row of dossier.appearances) {
    const last = groups[groups.length - 1];
    if (last?.storyId === row.storyId) last.rows.push(row);
    else groups.push({ storyId: row.storyId, title: row.storyTitle, rows: [row] });
  }
  return <div className="codex-timeline">
    {groups.map(group => <section key={group.storyId}>
      <h3><bdi>{group.title}</bdi>{group.storyId === storyId && <small> (داستان فعلی)</small>}</h3>
      <ol>
        {group.rows.map(row => <li key={row.chapterId} className={row.chapterId === chapterId ? 'is-current' : undefined}>
          <span className="codex-timeline-dot" aria-hidden="true"/>
          <span className="codex-timeline-title">
            <small>فصل {faDigits(row.orderIndex + 1)}</small> <bdi>{row.chapterTitle}</bdi>
          </span>
          <span className={'codex-role is-' + row.role}>{castRoleLabels[row.role] ?? row.role}</span>
          {row.chapterId !== chapterId
            ? <button type="button" className="codex-jump" onClick={() => onJump(row)}>رفتن</button>
            : <span className="codex-here">همین فصل</span>}
        </li>)}
      </ol>
    </section>)}
  </div>;
}
