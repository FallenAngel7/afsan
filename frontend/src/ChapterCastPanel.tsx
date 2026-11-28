import LoadingSkeleton from './LoadingSkeleton';
import { Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from './account';
import { useActionDialog } from './ActionDialog';
import {
  castRoleLabels, removeCastMember, upsertCastMember,
  type CastRole, type ChapterCastMember, type SceneRelation,
} from './chapterArcs';
import { searchEntities, type EntityResult } from './connectedLore';
import { LoreAvatar } from './LoreProfile';

type CharacterPeek = {
  summary?: string | null;
  notes?: string | null;
  attributesJson?: { key?: string; value?: string }[] | null;
};

export default function ChapterCastPanel({ world, chapterId, cast, sceneRelations, busy = false, onJumpChapter, onChanged }: {
  world: string; chapterId: string;
  cast: ChapterCastMember[];
  sceneRelations: SceneRelation[];
  busy?: boolean;
  onJumpChapter: (chapterId: string) => void;
  onChanged?: () => void;
}) {
  const ask = useActionDialog();
  const [message, setMessage] = useState('');
  const [expandedId, setExpandedId] = useState<string>();
  const [peek, setPeek] = useState<CharacterPeek | null>(null);
  const [editingId, setEditingId] = useState<string>();
  const [editEmotion, setEditEmotion] = useState('');
  const [editNote, setEditNote] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    setMessage('');
    setExpandedId(undefined);
    setPeek(null);
    setEditingId(undefined);
    setAdding(false);
  }, [world, chapterId]);

  async function toggleRole(member: ChapterCastMember) {
    if (member.role === 'pov') return;
    const next: CastRole = member.role === 'present' ? 'mentioned' : 'present';
    try {
      await upsertCastMember(world, chapterId, member.characterId, {
        role: next, version: member.version,
      });
      onChanged?.();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'تغییر نقش ناموفق بود.');
    }
  }

  function beginEdit(member: ChapterCastMember) {
    setEditingId(member.characterId);
    setEditEmotion(member.emotionalState ?? '');
    setEditNote(member.arcNote ?? '');
  }

  async function saveEdit(member: ChapterCastMember) {
    try {
      await upsertCastMember(world, chapterId, member.characterId, {
        emotionalState: editEmotion.trim() || null,
        arcNote: editNote.trim() || null,
        version: member.version,
      });
      setEditingId(undefined);
      onChanged?.();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ذخیره مسیر ناموفق بود.');
    }
  }

  async function togglePeek(member: ChapterCastMember) {
    if (expandedId === member.characterId) {
      setExpandedId(undefined);
      setPeek(null);
      return;
    }
    setExpandedId(member.characterId);
    setPeek(null);
    try {
      const profile = await api<CharacterPeek>('/worlds/' + world + '/characters/' + member.characterId);
      setPeek(profile);
    } catch {
      setPeek({ summary: member.shortBio ?? null, notes: null, attributesJson: null });
    }
  }

  async function addCharacter(item: EntityResult) {
    setAdding(false);
    if (cast.some(row => row.characterId === item.id)) return;
    try {
      await upsertCastMember(world, chapterId, item.id, { role: 'present' });
      onChanged?.();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'افزودن شخصیت ناموفق بود.');
    }
  }

  async function removeMember(member: ChapterCastMember) {
    if (!await ask({
      title: 'حذف از شخصیت‌های فصل',
      message: `«${member.name}» از فهرست این فصل حذف می‌شود.`,
      actionLabel: 'حذف',
      destructive: true,
    })) return;
    try {
      await removeCastMember(world, chapterId, member.characterId);
      onChanged?.();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'حذف ناموفق بود.');
    }
  }

  const relations = sceneRelations;

  return <div className="story-cast-panel">
    {message && <p role="alert" className="story-summary-feedback">{message}</p>}
    {busy && !cast.length && <LoadingSkeleton label="در حال بارگذاری شخصیت‌ها…" variant="list"/>}
    {!busy && !cast.length && <p className="story-summary-empty-note">
      هنوز شخصیتی تشخیص داده نشده. راوی را انتخاب کنید، نام شخصیت‌ها را در متن بنویسید، یا با @ ذکر کنید.
    </p>}
    <ul className="story-cast-list">
      {cast.map(member => {
        const editing = editingId === member.characterId;
        const expanded = expandedId === member.characterId;
        const traits = (peek?.attributesJson ?? [])
          .filter(row => row?.key && row?.value)
          .slice(0, 4);
        return <li key={member.characterId} className="story-cast-card">
          <header className="story-cast-card-head">
            <LoreAvatar name={member.name} url={member.avatarUrl}/>
            <button type="button" className="story-cast-name" onClick={() => void togglePeek(member)}>
              <bdi>{member.name}</bdi>
            </button>
            <button type="button" className={'story-cast-role role-' + member.role}
              disabled={member.role === 'pov'}
              title={member.role === 'pov' ? 'نقش راوی از فرادادهٔ فصل تنظیم می‌شود' : 'تغییر نقش'}
              onClick={() => void toggleRole(member)}>
              {castRoleLabels[member.role]}
            </button>
            <button type="button" className="story-cast-remove" aria-label={'حذف ' + member.name}
              onClick={() => void removeMember(member)}><X size={12}/></button>
          </header>

          {member.lastSeen && <div className="story-cast-last-seen">
            <span>
              از فصل قبل: فصل {(member.lastSeen.orderIndex + 1).toLocaleString('fa-IR')}
              {member.lastSeen.arcNote ? ` — ${member.lastSeen.arcNote}` : ''}
              {member.lastSeen.emotionalState ? ` — ${member.lastSeen.emotionalState}` : ''}
            </span>
            <button type="button" className="story-cast-jump"
              onClick={() => onJumpChapter(member.lastSeen!.chapterId)}>رفتن</button>
          </div>}

          <div className="story-cast-arc">
            <span className="story-cast-arc-label">مسیر در این فصل</span>
            {editing ? <div className="story-cast-edit">
              <input dir="auto" maxLength={120} placeholder="حالت احساسی…"
                value={editEmotion} onChange={e => setEditEmotion(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') { e.preventDefault(); void saveEdit(member); }
                  if (e.key === 'Escape') setEditingId(undefined);
                }}/>
              <input dir="auto" maxLength={500} placeholder="یادداشت مسیر…"
                value={editNote} onChange={e => setEditNote(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') { e.preventDefault(); void saveEdit(member); }
                  if (e.key === 'Escape') setEditingId(undefined);
                }}/>
              <div className="story-cast-edit-actions">
                <button type="button" className="secondary-button" onClick={() => setEditingId(undefined)}>انصراف</button>
                <button type="button" className="primary-button" onClick={() => void saveEdit(member)}>ذخیره</button>
              </div>
            </div> : <button type="button" className="story-cast-arc-body" onClick={() => beginEdit(member)}>
              {member.emotionalState && <span className="story-cast-emotion" dir="auto">{member.emotionalState}</span>}
              <span dir="auto">{member.arcNote?.trim() || 'برای افزودن مسیر کلیک کنید…'}</span>
            </button>}
          </div>

          {expanded && <div className="story-cast-peek">
            {(peek?.summary || member.shortBio) && <p dir="auto">{peek?.summary || member.shortBio}</p>}
            {traits.length > 0 && <ul className="story-cast-traits">
              {traits.map(row => <li key={row.key}><b>{row.key}</b>: {row.value}</li>)}
            </ul>}
            {peek?.notes?.trim() && <p className="story-cast-secret" dir="auto">{peek.notes.trim().slice(0, 220)}</p>}
            {!peek?.summary && !member.shortBio && !traits.length && !peek?.notes?.trim() &&
              <p className="story-summary-empty-note">پروندهٔ کوتاهی ثبت نشده است.</p>}
          </div>}
        </li>;
      })}
    </ul>

    {relations.length > 0 && <section className="story-cast-relations" aria-label="روابط در این صحنه">
      <h4>روابط در این صحنه</h4>
      <ul>
        {relations.map((rel: SceneRelation) => <li key={rel.fromCharacterId + ':' + rel.toCharacterId + ':' + rel.label}>
          <span dir="auto">{rel.fromName}</span>
          <span aria-hidden="true"> ↔ </span>
          <span dir="auto">{rel.toName}</span>
          <span className="story-cast-rel-label"> • {rel.label}</span>
        </li>)}
      </ul>
    </section>}

    <div className="story-cast-add">
      {adding ? <CastAddPicker world={world} excludeIds={cast.map(c => c.characterId)}
        onPick={item => void addCharacter(item)} onCancel={() => setAdding(false)}/> :
        <button type="button" className="story-cast-add-btn" onClick={() => setAdding(true)}>
          <Plus size={14}/> افزودن دستی شخصیت
        </button>}
    </div>
  </div>;
}

function CastAddPicker({ world, excludeIds, onPick, onCancel }: {
  world: string; excludeIds: string[];
  onPick: (item: EntityResult) => void; onCancel: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<EntityResult[]>([]);
  const excludeKey = excludeIds.join(',');

  useEffect(() => {
    const excluded = new Set(excludeKey.split(',').filter(Boolean));
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void searchEntities(world, query, controller.signal, 'Character')
        .then(rows => setItems(rows.filter(row => !excluded.has(row.id))))
        .catch(() => setItems([]));
    }, 160);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [world, query, excludeKey]);

  useEffect(() => {
    function onPointer(event: PointerEvent) {
      if (root.current && !root.current.contains(event.target as Node)) onCancel();
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onCancel();
    }
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [onCancel]);

  return <div className="story-cast-add-picker" ref={root}>
    <input type="search" dir="auto" autoFocus value={query} maxLength={160}
      placeholder="جستجوی شخصیت…"
      onChange={event => setQuery(event.target.value)}/>
    <ul>
      {!items.length && <li className="story-meta-empty">موردی پیدا نشد.</li>}
      {items.map(item => <li key={item.id}>
        <button type="button" onClick={() => onPick(item)}><bdi>{item.name}</bdi></button>
      </li>)}
    </ul>
  </div>;
}
