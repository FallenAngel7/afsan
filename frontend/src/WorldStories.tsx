import LoadingSkeleton from './LoadingSkeleton';
import {
  DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy, rectSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  Focus, GripVertical, LayoutGrid, PenLine, Plus, Settings, Sparkles, Trash2,
} from 'lucide-react';
import { api } from './account';
import { useActionDialog } from './ActionDialog';
import { loreDocument, searchEntities, type EntityRef, type EntityResult, type OpenEntity } from './connectedLore';
import { LoreAvatar } from './LoreProfile';
import { ChapterContinuity, ChapterExtraction } from './ChapterAi';
import ChapterArtStudio from './ChapterArtStudio';
import ChapterSummaryPanel from './ChapterSummaryPanel';
import ChapterCastPanel from './ChapterCastPanel';
import StoryArcMatrix from './StoryArcMatrix';
import LoreQuickPeek from './LoreQuickPeek';
import { ManuscriptExport } from './PublicationTools';
import StorySettingsModal from './StorySettingsModal';
import StoryStatusBar from './storyStudio/StoryStatusBar';
import AiProviderPill from './AiProviderPill';
import AuthImage from './AuthImage';
import { readPreferredProvider, type AiProviderId } from './aiProviders';
import { fontFamilyStacks, readAppearance, type EditorAppearance } from './storyStudio/EditorAppearanceWidget';
import type { CustomEntityType } from './worlds';
import { castRoleLabels, getChapterCast, type ChapterCastResponse } from './chapterArcs';
import { createQuickCharacter, invalidateDossier, listCharacters, type CharacterLite, type DossierAppearance } from './characters';
import CharacterHoverCard, { useCharacterHover } from './CharacterHoverCard';
import CharacterCodexModal from './CharacterCodexModal';
import {
  chapterStatuses, chaptersPath, chapterText, countWords, emptyDoc, getChapter, getStoryRecap,
  listChapters, listStories, storiesPath, storyStatuses, type ChapterDetail, type ChapterSummary,
  type StoryRecapChapter, type StorySummary,
} from './timeline';

const LoreEditor = lazy(() => import('./LoreEditor'));

type StudioStats = { chapterWords: number; storyWords: number; sessionDelta: number; liveWords: number };

type Mode = 'write' | 'board';
type DockTab = 'summary' | 'lore' | 'details' | 'art';
type SummarySub = 'summary' | 'cast';
type BoardView = 'cards' | 'arcs';
type MobilePane = 'chapters' | 'editor' | 'context';

const staleMessage = 'نسخه تغییر کرده است';

export default function WorldStories({ world, storyId, chapterId, onSelectStory, onSelectChapter, onOpen, onDirty, approveDiscard,
  customTypes, onLoreCommitted }: {
  world: string; storyId?: string; chapterId?: string;
  onSelectStory: (id?: string) => void; onSelectChapter: (storyId: string, chapterId?: string) => void;
  onOpen: OpenEntity; onDirty: (dirty: boolean) => void; approveDiscard: () => Promise<boolean>;
  customTypes: CustomEntityType[]; onLoreCommitted: () => void;
}) {
  const ask = useActionDialog();
  const [stories, setStories] = useState<StorySummary[]>([]);
  const [chapters, setChapters] = useState<ChapterSummary[]>([]);
  const [chapter, setChapter] = useState<ChapterDetail | null>(null);
  const [recap, setRecap] = useState<StoryRecapChapter[]>([]);
  const [mode, setMode] = useState<Mode>('write');
  const [zen, setZen] = useState(false);
  const [characters, setCharacters] = useState<CharacterLite[]>([]);
  const [charactersTick, setCharactersTick] = useState(0);
  const [codexId, setCodexId] = useState<string | null>(null);
  const [castSignature, setCastSignature] = useState('');
  const [castNonce, setCastNonce] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [dirty, setLocalDirty] = useState(false);
  const [appearance, setAppearance] = useState<EditorAppearance>(() => readAppearance(world));
  const [stats, setStats] = useState<StudioStats>({ chapterWords: 0, storyWords: 0, sessionDelta: 0, liveWords: 0 });
  const activeStory = stories.find(item => item.id === storyId);

  useEffect(() => {
    setAppearance(readAppearance(world));
  }, [world]);

  useEffect(() => {
    const storyWords = chapters.reduce((sum, item) => sum + item.wordCount, 0);
    const chapterWords = chapters.find(item => item.id === chapterId)?.wordCount
      ?? chapter?.wordCount ?? 0;
    setStats(prev => ({
      ...prev,
      chapterWords,
      storyWords,
      liveWords: storyWords + Math.max(0, prev.sessionDelta),
    }));
  }, [chapters, chapterId, chapter?.wordCount]);

  function markDirty(value: boolean) {
    setLocalDirty(value);
    onDirty(value);
  }

  async function changeMode(next: Mode) {
    if (next === mode || (dirty && !await approveDiscard())) return;
    markDirty(false);
    setMode(next);
  }

  async function reloadStories(signal?: AbortSignal) {
    const rows = await listStories(world, signal);
    if (!signal?.aborted) setStories(rows);
    return rows;
  }

  function syncStoryStats(targetStoryId: string, nextChapters: ChapterSummary[]) {
    const chapterCount = nextChapters.length;
    const wordCount = nextChapters.reduce((sum, item) => sum + item.wordCount, 0);
    setStories(rows => rows.map(item => item.id === targetStoryId
      ? { ...item, chapterCount, wordCount }
      : item));
  }

  async function reloadRecap(story: string, signal?: AbortSignal) {
    try {
      const rows = await getStoryRecap(world, story, signal);
      if (!signal?.aborted) setRecap(rows);
    } catch {
      if (!signal?.aborted) setRecap([]);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    void reloadStories(controller.signal).catch(error => {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : 'بارگذاری داستان‌ها ناموفق بود.');
    }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [world]);

  useEffect(() => {
    if (!stories.length) return;
    if (storyId && stories.some(item => item.id === storyId)) return;
    const controller = new AbortController();
    void (async () => {
      if (chapterId) {
        for (const story of stories) {
          const rows = await listChapters(world, story.id, controller.signal);
          if (controller.signal.aborted) return;
          if (rows.some(item => item.id === chapterId)) {
            onSelectChapter(story.id, chapterId);
            return;
          }
        }
      }
      onSelectStory(stories[0].id);
    })().catch(error => {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : 'بارگذاری داستان‌ها ناموفق بود.');
    });
    return () => controller.abort();
  }, [world, stories, storyId, chapterId]);

  useEffect(() => {
    if (!storyId) { setChapters([]); setChapter(null); setRecap([]); return; }
    const controller = new AbortController();
    void listChapters(world, storyId, controller.signal).then(rows => {
      if (controller.signal.aborted) return;
      setChapters(rows);
      if (!chapterId && rows[0]) onSelectChapter(storyId, rows[0].id);
      if (chapterId && !rows.some(row => row.id === chapterId) && rows[0]) onSelectChapter(storyId, rows[0].id);
    }).catch(error => {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : 'بارگذاری فصل‌ها ناموفق بود.');
    });
    void reloadRecap(storyId, controller.signal);
    return () => controller.abort();
  }, [world, storyId]);

  useEffect(() => {
    if (!storyId || !chapterId) { setChapter(null); return; }
    const controller = new AbortController();
    void getChapter(world, storyId, chapterId, controller.signal).then(entry => {
      if (!controller.signal.aborted) { setChapter(entry); markDirty(false); }
    }).catch(error => {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : 'فصل پیدا نشد.');
    });
    return () => controller.abort();
  }, [world, storyId, chapterId]);

  async function createStory() {
    if (!await approveDiscard()) return;
    setBusy(true);
    try {
      const created = await api<{ id: string }>(storiesPath(world), {
        method: 'POST', body: JSON.stringify({ title: 'داستان تازه', status: 'draft' }),
      });
      await reloadStories();
      onSelectStory(created.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ساخت داستان ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  async function createChapter() {
    if (!storyId || !await approveDiscard()) return;
    setBusy(true);
    try {
      const created = await api<{ id: string }>(chaptersPath(world, storyId), {
        method: 'POST', body: JSON.stringify({ title: 'فصل تازه', status: 'outline' }),
      });
      const rows = await listChapters(world, storyId);
      setChapters(rows);
      syncStoryStats(storyId, rows);
      await reloadRecap(storyId);
      onSelectChapter(storyId, created.id);
      setMode('write');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ساخت فصل ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  async function reorder(orderedIds: string[]) {
    if (!storyId) return;
    const previous = chapters;
    setChapters(orderedIds.map((id, orderIndex) => {
      const row = previous.find(item => item.id === id)!;
      return { ...row, orderIndex };
    }));
    try {
      await api(chaptersPath(world, storyId) + '/reorder', {
        method: 'PUT', body: JSON.stringify({ orderedIds }),
      });
      await reloadRecap(storyId);
    } catch (error) {
      setChapters(previous);
      setMessage(error instanceof Error ? error.message : 'مرتب‌سازی فصل‌ها ناموفق بود.');
    }
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = chapters.findIndex(item => item.id === active.id);
    const newIndex = chapters.findIndex(item => item.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    void reorder(arrayMove(chapters, oldIndex, newIndex).map(item => item.id));
  }

  async function selectChapter(id: string) {
    if (!storyId) return;
    if (id === chapterId) return;
    if (!await approveDiscard()) return;
    markDirty(false);
    onSelectChapter(storyId, id);
  }

  async function openChapterInWrite(id: string) {
    if (!await approveDiscard()) return;
    markDirty(false);
    if (storyId) onSelectChapter(storyId, id);
    setMode('write');
  }

  async function patchChapterStatus(id: string, status: ChapterSummary['status']) {
    if (!storyId) return;
    const row = chapters.find(item => item.id === id);
    if (!row || row.status === status) return;
    try {
      const detail = row.id === chapter?.id ? chapter : await getChapter(world, storyId, id);
      const saved = await api<{ version: string; wordCount: number }>(chaptersPath(world, storyId, id), {
        method: 'PUT',
        body: JSON.stringify({
          title: detail.title, summary: detail.summary, contentJson: detail.contentJson,
          povCharacterId: detail.povCharacterId, placeId: detail.placeId, timelineEventId: detail.timelineEventId,
          status, version: detail.version,
        }),
      });
      setChapters(rows => {
        const next = rows.map(item => item.id === id
          ? { ...item, status, version: saved.version, wordCount: saved.wordCount }
          : item);
        syncStoryStats(storyId, next);
        return next;
      });
      if (chapter?.id === id) setChapter({ ...detail, status, version: saved.version, wordCount: saved.wordCount });
      await reloadRecap(storyId);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'به‌روزرسانی وضعیت فصل ناموفق بود.');
    }
  }

  async function removeChapter() {
    if (!storyId || !chapter || !await ask({
      title: 'حذف فصل',
      message: `فصل «${chapter.title}» حذف می‌شود.`,
      actionLabel: 'حذف فصل',
    })) return;
    setBusy(true);
    try {
      await api(chaptersPath(world, storyId, chapter.id), {
        method: 'DELETE', headers: { 'If-Match': chapter.version },
      });
      markDirty(false);
      const rows = await listChapters(world, storyId);
      setChapters(rows);
      syncStoryStats(storyId, rows);
      await reloadRecap(storyId);
      onSelectChapter(storyId, rows[0]?.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'حذف فصل ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void listCharacters(world, controller.signal).then(rows => {
      if (!controller.signal.aborted) setCharacters(rows);
    }).catch(() => {
      if (!controller.signal.aborted) setCharacters([]);
    });
    return () => controller.abort();
  }, [world, charactersTick]);

  function jumpToAppearance(row: DossierAppearance) {
    if (row.storyId === storyId) void openChapterInWrite(row.chapterId);
    else onOpen({ id: row.chapterId, type: 6, parentId: row.storyId });
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const recapMap = new Map(recap.map(item => [item.chapterId, item]));

  const paperStyle = {
    '--story-font-size': `${appearance.fontSize}px`,
    '--story-line-height': String(appearance.lineHeight),
    '--story-measure': `${appearance.columnWidth}ch`,
    '--editor-font-family': fontFamilyStacks[appearance.fontFamily],
    '--story-font-family': fontFamilyStacks[appearance.fontFamily],
  } as CSSProperties;

  return <section className={'world-stories story-studio-shell' + (zen ? ' story-zen' : '')
    + ` story-paper-${appearance.paperTint}`} style={paperStyle} aria-label="داستان‌ها">
    <header className="story-studio-bar">
      <div className="story-select">
        <label>
          <span className="visually-hidden">انتخاب داستان</span>
          <select value={storyId ?? ''} disabled={busy || !stories.length}
            onChange={async event => {
              const next = event.target.value || undefined;
              if (!next || next === storyId) return;
              if (!await approveDiscard()) return;
              markDirty(false);
              onSelectStory(next);
            }}>
            {!stories.length && <option value="">بدون داستان</option>}
            {stories.map(story => <option key={story.id} value={story.id}>{story.title}</option>)}
          </select>
        </label>
        {activeStory && <span className="story-select-badge">
          {activeStory.chapterCount.toLocaleString('fa-IR')} فصل · {activeStory.wordCount.toLocaleString('fa-IR')} واژه
        </span>}
      </div>
      <div className="story-studio-actions">
        {activeStory && <button type="button" className="icon-button" aria-label="تنظیمات داستان" disabled={busy}
          onClick={async () => {
            if (dirty && !await approveDiscard()) return;
            setSettingsOpen(true);
          }}><Settings size={16}/></button>}
        <button type="button" className="primary-button" disabled={busy} onClick={() => void createStory()}>
          <Plus size={16}/> داستان تازه
        </button>
        <div className="story-mode-toggle" role="group" aria-label="حالت کارگاه">
          <button type="button" aria-pressed={mode === 'write'} onClick={() => void changeMode('write')}><PenLine size={15}/> نوشتن</button>
          <button type="button" aria-pressed={mode === 'board'} onClick={() => void changeMode('board')}><LayoutGrid size={15}/> تخته فصل‌ها</button>
        </div>
        <button type="button" className="secondary-button" aria-pressed={zen} onClick={() => setZen(value => !value)}>
          <Focus size={15}/> حالت تمرکز
        </button>
        {activeStory && <ManuscriptExport world={world} story={activeStory.id} disabled={busy || dirty}
          chapters={chapters.filter(x => x.storyId === activeStory.id)}/>}
      </div>
    </header>
    {message && <p role="alert" className="story-studio-alert">{message}</p>}
    <div className="story-studio-body stories-body">
      {!stories.length ? <div className="story-empty-card">
        <span className="story-empty-icon" aria-hidden="true"><PenLine size={28}/></span>
        <h3>هنوز داستانی ساخته نشده است</h3>
        <p>کارگاه نوشتن آماده است. اولین داستان این جهان را بسازید.</p>
        <button type="button" className="primary-button" disabled={busy} onClick={() => void createStory()}>
          <Plus size={16}/> ساخت اولین داستان
        </button>
      </div> :
        !activeStory ? <LoadingSkeleton label="در حال انتخاب داستان…" variant="editor"/> :
        mode === 'board' ? <BeatBoard world={world} storyId={activeStory.id} chapters={chapters} selected={chapterId}
          sensors={sensors} recap={recapMap}
          onDragEnd={onDragEnd} onSelect={id => void selectChapter(id)} onEdit={id => void openChapterInWrite(id)}
          onStatus={patchChapterStatus} onCreate={() => void createChapter()} busy={busy}/> :
          <WritingView key={world + ':' + activeStory.id + ':' + chapterId} world={world} story={activeStory} chapters={chapters}
            chapter={chapter?.id === chapterId ? chapter : null} selected={chapterId} recap={recap} zen={zen}
            sensors={sensors} busy={busy} dirty={dirty}
            onDragEnd={onDragEnd} onSelectChapter={id => void selectChapter(id)} onCreateChapter={() => void createChapter()}
            onRemoveChapter={() => void removeChapter()} onOpen={onOpen}
            onDirty={markDirty} onSaved={(next, rows) => {
              setChapter(next);
              if (rows) {
                setChapters(rows);
                syncStoryStats(activeStory.id, rows);
              }
            }}
            onMessage={setMessage} customTypes={customTypes}
            onLoreCommitted={() => { onLoreCommitted(); setCharactersTick(tick => tick + 1); }}
            characters={characters} onCharacterOpen={setCodexId}
            onCastChanged={signature => { invalidateDossier(); setCastSignature(signature); }}
            castNonce={castNonce}
            onCharacterCreated={created => setCharacters(rows => rows.some(row => row.id === created.id) ? rows : [...rows, created])}
            onRecapChanged={() => { if (storyId) void reloadRecap(storyId); }}
            onStats={setStats}/>}
    </div>
    {codexId && <CharacterCodexModal world={world} characterId={codexId} chapterId={chapterId} storyId={storyId}
      refreshKey={castSignature} onSwitchCharacter={setCodexId} onClose={() => setCodexId(null)} onOpen={onOpen}
      onJumpChapter={jumpToAppearance} onCastEdited={() => setCastNonce(value => value + 1)}/>}
    <StoryStatusBar world={world} storyId={activeStory?.id} storyTitle={activeStory?.title}
      chapterId={chapterId} chapterWords={stats.chapterWords}
      storyWords={stats.storyWords} sessionDelta={stats.sessionDelta} liveWords={stats.liveWords}
      appearance={appearance} onAppearanceChange={setAppearance} zen={zen}/>
    {settingsOpen && activeStory && <StorySettingsModal world={world} story={activeStory}
      close={() => setSettingsOpen(false)}
      saved={next => setStories(rows => rows.map(item => item.id === next.id ? { ...item, ...next } : item))}
      deleted={async () => {
        markDirty(false);
        const rows = await reloadStories();
        onSelectStory(rows[0]?.id);
      }}/>}
  </section>;
}

function WritingView({ world, story, chapters, chapter, selected, recap, zen, sensors, busy, dirty, onDragEnd, onSelectChapter,
  onCreateChapter, onRemoveChapter, onOpen, onDirty, onSaved, onMessage, customTypes, onLoreCommitted, onRecapChanged, onStats,
  characters, onCharacterOpen, onCastChanged, castNonce, onCharacterCreated }: {
  world: string; story: StorySummary; chapters: ChapterSummary[]; chapter: ChapterDetail | null; selected?: string;
  recap: StoryRecapChapter[]; zen: boolean;
  sensors: ReturnType<typeof useSensors>; busy: boolean; dirty: boolean;
  onDragEnd: (event: DragEndEvent) => void; onSelectChapter: (id: string) => void; onCreateChapter: () => void;
  onRemoveChapter: () => void; onOpen: OpenEntity; onDirty: (dirty: boolean) => void;
  onSaved: (chapter: ChapterDetail, chapters?: ChapterSummary[]) => void; onMessage: (message: string) => void;
  customTypes: CustomEntityType[]; onLoreCommitted: () => void; onRecapChanged: () => void;
  onStats: (stats: StudioStats) => void;
  characters: CharacterLite[]; onCharacterOpen: (id: string) => void; onCastChanged: (signature: string) => void;
  castNonce: number; onCharacterCreated: (character: CharacterLite) => void;
}) {
  const hover = useCharacterHover();
  const [draft, setDraft] = useState<ChapterDetail | null>(chapter);
  const [extraction, setExtraction] = useState<string>();
  const [dockTab, setDockTab] = useState<DockTab>('summary');
  const [summarySub, setSummarySub] = useState<SummarySub>('summary');
  const [mobilePane, setMobilePane] = useState<MobilePane>('editor');
  const [providerId, setProviderId] = useState<AiProviderId | undefined>(() => readPreferredProvider());
  const [bannerCollapsed, setBannerCollapsed] = useState(false);
  const [peek, setPeek] = useState<EntityRef | EntityResult | null>(null);
  const [castData, setCastData] = useState<ChapterCastResponse>({ cast: [], sceneRelations: [] });
  const [castRefreshKey, setCastRefreshKey] = useState(0);
  const [castBusy, setCastBusy] = useState(false);
  const [chapterFilter, setChapterFilter] = useState('');
  const [conflict, setConflict] = useState(false);
  const [baselineWords, setBaselineWords] = useState(chapter?.wordCount ?? 0);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const versionRef = useRef(chapter?.version);
  const saving = useRef(false);
  const queued = useRef<ChapterDetail | null>(null);
  const lifetime = useRef<AbortController | null>(null);
  const forceNext = useRef(false);
  const recognizedIds = useRef('');
  const recognizedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const cast = castData.cast;

  function refreshCast() {
    setCastRefreshKey(key => key + 1);
  }

  useEffect(() => {
    setDraft(chapter);
    versionRef.current = chapter?.version;
    setConflict(false);
    setBaselineWords(chapter?.wordCount ?? 0);
    setSummarySub('summary');
    recognizedIds.current = '';
    window.clearTimeout(recognizedTimer.current);
  }, [chapter?.id]);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => {
      window.clearTimeout(saveTimer.current);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!draft?.id) {
      setCastData({ cast: [], sceneRelations: [] });
      setCastBusy(false);
      return;
    }
    const controller = new AbortController();
    setCastBusy(true);
    void getChapterCast(world, draft.id, controller.signal).then(row => {
      if (controller.signal.aborted) return;
      setCastData(row);
      onCastChanged(row.cast.map(member => [member.characterId, member.role, member.emotionalState ?? '',
        member.arcNote ?? ''].join('|')).join(';'));
    }).catch(() => {
      if (!controller.signal.aborted) setCastData({ cast: [], sceneRelations: [] });
    }).finally(() => {
      if (!controller.signal.aborted) setCastBusy(false);
    });
    return () => controller.abort();
  }, [world, draft?.id, castRefreshKey, castNonce]);

  useEffect(() => () => window.clearTimeout(recognizedTimer.current), []);

  function onRecognizedCharacters(ids: string[]) {
    const key = ids.join(',');
    if (key === recognizedIds.current) return;
    recognizedIds.current = key;
    // Land after autosave (~800ms) so GET /cast sees newly upserted plain-text rows.
    window.clearTimeout(recognizedTimer.current);
    recognizedTimer.current = window.setTimeout(() => refreshCast(), 900);
  }

  function queueSave(next: ChapterDetail) {
    onDirty(true);
    queued.current = next;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = undefined;
      void persist();
    }, 800);
  }

  async function persist() {
    const signal = lifetime.current?.signal;
    const next = queued.current;
    if (saving.current || !next || signal?.aborted) return;
    saving.current = true;
    queued.current = null;
    try {
      if (forceNext.current) {
        const latest = await getChapter(world, story.id, next.id, signal);
        versionRef.current = latest.version;
        forceNext.current = false;
      }
      const saved = await api<{ version: string; wordCount: number }>(chaptersPath(world, story.id, next.id), {
        method: 'PUT', signal,
        body: JSON.stringify({
          title: next.title, summary: next.summary, contentJson: next.contentJson,
          povCharacterId: next.povCharacterId, placeId: next.placeId, timelineEventId: next.timelineEventId,
          status: next.status, version: versionRef.current,
        }),
      });
      versionRef.current = saved.version;
      setConflict(false);
      const refreshed = { ...next, version: saved.version, wordCount: saved.wordCount };
      if (!queued.current) {
        setDraft(refreshed);
        onSaved(refreshed, chapters.map(item => item.id === refreshed.id ? { ...item,
          title: refreshed.title, wordCount: refreshed.wordCount, status: refreshed.status, summary: refreshed.summary,
          pov: refreshed.pov, povCharacterId: refreshed.povCharacterId, place: refreshed.place, placeId: refreshed.placeId,
          timelineEvent: refreshed.timelineEvent, timelineEventId: refreshed.timelineEventId,
          version: refreshed.version } : item));
        onDirty(false);
        refreshCast();
      }
    } catch (error) {
      if (signal?.aborted) return;
      const text = error instanceof Error ? error.message : 'ذخیرهٔ خودکار فصل ناموفق بود.';
      if (text.includes(staleMessage) || text.toLowerCase().includes('stale')) {
        setConflict(true);
        onMessage(text);
      } else onMessage(text);
    } finally {
      saving.current = false;
      if (queued.current && !saveTimer.current && !signal?.aborted) void persist();
    }
  }

  async function reloadRemote() {
    if (!draft) return;
    try {
      const latest = await getChapter(world, story.id, draft.id);
      setDraft(latest);
      versionRef.current = latest.version;
      setConflict(false);
      onSaved(latest);
      onDirty(false);
      onMessage('نسخهٔ تازه از سرور بارگذاری شد.');
    } catch (error) {
      onMessage(error instanceof Error ? error.message : 'بارگذاری نسخهٔ جدید ناموفق بود.');
    }
  }

  function forceSave() {
    if (!draft) return;
    forceNext.current = true;
    queued.current = draft;
    void persist();
  }

  function patch(partial: Partial<ChapterDetail>) {
    if (!draft) return;
    const next = { ...draft, ...partial };
    if (partial.contentJson) next.wordCount = countWords(partial.contentJson);
    setDraft(next);
    queueSave(next);
  }

  function openPeek(entity: EntityRef | EntityResult) {
    setPeek(entity);
    setDockTab('lore');
    setMobilePane('context');
  }

  const filtered = chapters.filter(item => {
    const query = chapterFilter.trim();
    if (!query) return true;
    return item.title.includes(query) || chapterStatuses[item.status].includes(query) || item.status.includes(query);
  });
  const sessionDelta = (draft?.wordCount ?? 0) - baselineWords;
  const liveStoryWords = chapters.reduce((sum, item) => sum + (item.id === draft?.id ? draft.wordCount : item.wordCount), 0);

  useEffect(() => {
    onStats({
      chapterWords: draft?.wordCount ?? 0,
      storyWords: liveStoryWords,
      sessionDelta,
      liveWords: liveStoryWords,
    });
  }, [draft?.wordCount, liveStoryWords, sessionDelta, onStats]);

  const hasChapters = chapters.length > 0;
  const showDock = Boolean(draft) && hasChapters;
  const railClass = 'story-chapter-rail' + (zen ? ' is-collapsed' : '') + (mobilePane === 'chapters' ? ' is-mobile-active' : '');
  const dockClass = 'story-context-dock' + (zen || !showDock ? ' is-collapsed' : '')
    + (mobilePane === 'context' ? ' is-mobile-active' : '');
  const editorClass = 'story-editor-pane' + (mobilePane === 'editor' ? ' is-mobile-active' : '');

  return <div className={'story-writing story-cockpit' + (!showDock ? ' no-dock' : '')}>
    <div className="story-mobile-panes" role="tablist" aria-label="بخش‌های کارگاه">
      <button type="button" role="tab" aria-selected={mobilePane === 'chapters'} onClick={() => setMobilePane('chapters')}>فصل‌ها</button>
      <button type="button" role="tab" aria-selected={mobilePane === 'editor'} onClick={() => setMobilePane('editor')}>نوشتن</button>
      {showDock && <button type="button" role="tab" aria-selected={mobilePane === 'context'} onClick={() => setMobilePane('context')}>زمینه</button>}
    </div>
    <aside className={railClass} aria-label="فهرست فصل‌ها">
      <div className="world-section-header">
        <h3>فصل‌ها</h3>
        <button type="button" className="icon-button" aria-label="فصل تازه" disabled={busy} onClick={onCreateChapter}>
          <Plus size={16}/>
        </button>
      </div>
      <input className="story-chapter-filter" type="search" dir="auto" placeholder="جستجوی فصل…"
        value={chapterFilter} onChange={event => setChapterFilter(event.target.value)}/>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={filtered.map(item => item.id)} strategy={verticalListSortingStrategy}>
          <ul className="story-chapter-list">
            {filtered.map(item => <SortableChapter key={item.id} item={item} selected={selected === item.id}
              hasAiSummary={recap.find(row => row.chapterId === item.id)?.hasAiSummary}
              onSelect={() => onSelectChapter(item.id)}/>)}
          </ul>
        </SortableContext>
      </DndContext>
      <footer className="story-rail-footer">
        <span>{liveStoryWords.toLocaleString('fa-IR')} واژهٔ داستان</span>
        <span className={'story-session-delta' + (sessionDelta > 0 ? ' is-up' : sessionDelta === 0 ? ' is-flat' : '')}>
          نشست: {sessionDelta > 0 ? '+' : sessionDelta < 0 ? '−' : ''}
          {Math.abs(sessionDelta).toLocaleString('fa-IR')}
        </span>
      </footer>
    </aside>
    <div className={editorClass}>
      {!hasChapters ? <div className="story-empty-card">
        <span className="story-empty-icon" aria-hidden="true"><PenLine size={28}/></span>
        <h3>هنوز فصلی ندارید</h3>
        <p>اولین فصل را بسازید و نوشتن را از همین‌جا شروع کنید.</p>
        <button type="button" className="primary-button" disabled={busy} onClick={onCreateChapter}>
          <Plus size={16}/> ساخت اولین فصل
        </button>
      </div> : !draft ? <p className="world-notice">یک فصل را انتخاب کنید.</p> : <div className="story-document">
        {draft.coverImageUrl && !bannerCollapsed && <div className="story-chapter-banner">
          <AuthImage src={draft.coverImageUrl} alt="" />
          <button type="button" className="secondary-button" onClick={() => setBannerCollapsed(true)}>جمع کردن کاور</button>
        </div>}
        {draft.coverImageUrl && bannerCollapsed && <button type="button" className="story-banner-restore"
          onClick={() => setBannerCollapsed(false)}>نمایش کاور فصل</button>}
        <div className="story-doc-title-row">
          <input className="story-doc-title" dir="auto" maxLength={200} value={draft.title}
            aria-label="عنوان فصل"
            onChange={event => patch({ title: event.target.value })}
            placeholder="عنوان فصل"/>
          {!draft.coverImageUrl && <button type="button" className="story-add-cover"
            onClick={() => { setDockTab('art'); setMobilePane('context'); }}>
            + افزودن کاور فصل
          </button>}
        </div>
        <div className="story-doc-meta story-meta-fade">
          <label className={'story-chip story-chip-status status-' + draft.status}>
            <span className={'story-status-dot status-' + draft.status} aria-hidden="true"/>
            <select aria-label="وضعیت فصل" value={draft.status}
              onChange={event => patch({ status: event.target.value as ChapterDetail['status'] })}>
              {Object.entries(chapterStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <MetaPicker label="شخصیت راوی" world={world} types="Character" value={draft.pov}
            onPick={item => patch({ povCharacterId: item?.id ?? null, pov: item ?? null })}
            onPeek={item => item && openPeek(item)}/>
          {cast.length > 0 && <button type="button" className="story-cast-stack"
            title={cast.map(member => member.name).join('، ')}
            aria-label={'شخصیت‌های فصل: ' + cast.map(member => member.name).join('، ')}
            onClick={() => {
              setDockTab('summary');
              setSummarySub('cast');
              setMobilePane('context');
            }}>
            {cast.slice(0, 4).map((member, index) =>
              <span key={member.characterId} className="story-cast-stack-avatar" style={{ zIndex: 4 - index }}>
                <LoreAvatar name={member.name} url={member.avatarUrl}/>
              </span>)}
            {cast.length > 4 && <span className="story-cast-stack-more">+{(cast.length - 4).toLocaleString('fa-IR')}</span>}
          </button>}
          <MetaPicker label="مکان" world={world} types="Place" value={draft.place}
            onPick={item => patch({ placeId: item?.id ?? null, place: item ?? null })}
            onPeek={item => item && openPeek(item)}/>
          <MetaPicker label="رویداد مرتبط" world={world} types="Event" value={draft.timelineEvent}
            onPick={item => patch({ timelineEventId: item?.id ?? null, timelineEvent: item ?? null })}
            onPeek={item => item && openPeek(item)}/>
          <small className="story-doc-save">
            {dirty ? 'در حال ذخیره…' : 'ذخیره‌شده'} · {draft.wordCount.toLocaleString('fa-IR')} واژه
          </small>
        </div>
        {conflict && <div className="story-conflict-banner" role="alert">
          <p>نسخهٔ فصل در سرور تغییر کرده است.</p>
          <button type="button" className="secondary-button" onClick={() => void reloadRemote()}>بارگذاری نسخه جدید</button>
          <button type="button" className="primary-button" onClick={forceSave}>بازنویسی با نسخه من</button>
        </div>}
        <Suspense fallback={<LoadingSkeleton label="در حال آماده‌سازی ویرایشگر…" variant="editor"/>}>
          <LoreEditor key={draft.id} variant="document" world={world}
            value={loreDocument({ contentJson: draft.contentJson ?? emptyDoc(), notes: '' })}
            onChange={value => patch({ contentJson: value })} onOpen={openPeek}
            onExtractSelection={text => { if (text.trim()) setExtraction(text); }}
            characters={characters} onCharacterOpen={id => { hover.close(); onCharacterOpen(id); }}
            onCreateCharacter={async input => {
              const created = await createQuickCharacter(world, input);
              onCharacterCreated(created);
              return created;
            }}
            onCharacterHover={hover.hoverWord}
            onRecognizedCharacters={onRecognizedCharacters}/>
        </Suspense>
        {hover.target && (() => {
          const target = hover.target;
          const character = characters.find(item => item.id === target.id);
          if (!character) return null;
          const member = cast.find(item => item.characterId === target.id);
          return <CharacterHoverCard world={world} chapterId={selected} target={target} character={character} emotionalState={member?.emotionalState}
            roleLabel={member ? castRoleLabels[member.role] : undefined}
            onOpenDossier={id => { hover.close(); onCharacterOpen(id); }}
            onPointerEnter={hover.keepOpen} onPointerLeave={hover.scheduleClose} onClose={hover.close}/>;
        })()}
        {extraction && <ChapterExtraction world={world} chapter={draft.id} text={extraction} customTypes={customTypes}
          providerId={providerId}
          close={() => setExtraction(undefined)} committed={() => {
            onLoreCommitted();
            onMessage('موارد انتخاب‌شده در دفتر جهان ثبت شد.');
          }}/>}
      </div>}
    </div>
    {showDock && <aside className={dockClass} aria-label="زمینه و هوش مصنوعی">
      <header className="story-dock-header">
        <div className="story-dock-meta">
          <h3 className="story-dock-title">دستیار فصل</h3>
          <AiProviderPill compact value={providerId} onChange={setProviderId}/>
        </div>
        <div className="story-dock-tabs" role="tablist" aria-label="بخش‌های دستیار فصل">
          <button type="button" role="tab" aria-selected={dockTab === 'summary'} onClick={() => setDockTab('summary')}>خلاصه</button>
          <button type="button" role="tab" aria-selected={dockTab === 'lore'} onClick={() => setDockTab('lore')}>بازبینی</button>
          <button type="button" role="tab" aria-selected={dockTab === 'art'} onClick={() => setDockTab('art')}>تصویر</button>
          <button type="button" role="tab" aria-selected={dockTab === 'details'} onClick={() => setDockTab('details')}>تنظیمات</button>
        </div>
      </header>
      <div className="story-dock-body">
        {dockTab === 'summary' && draft && <div className="story-summary-dock">
          <div className="story-summary-subtabs" role="tablist" aria-label="زیربخش خلاصه">
            <button type="button" role="tab" aria-selected={summarySub === 'summary'}
              onClick={() => setSummarySub('summary')}>خلاصه فصل</button>
            <button type="button" role="tab" aria-selected={summarySub === 'cast'}
              onClick={() => setSummarySub('cast')}>شخصیت‌های فصل</button>
          </div>
          {summarySub === 'summary' ? <ChapterSummaryPanel world={world} chapterId={draft.id} chapterTitle={draft.title}
            previousRecap={recap} providerId={providerId}
            onChanged={() => { onRecapChanged(); refreshCast(); }}
            onApplied={logline => patch({ summary: logline })}/> :
            <ChapterCastPanel world={world} chapterId={draft.id}
              cast={castData.cast} sceneRelations={castData.sceneRelations} busy={castBusy}
              onJumpChapter={onSelectChapter}
              onChanged={refreshCast}/>}
        </div>}
        {dockTab === 'lore' && draft && <div className="story-dock-lore">
          <LoreQuickPeek world={world} entity={peek} onOpen={onOpen}/>
          <div className="story-dock-lore-actions">
            <button type="button" className="secondary-button" disabled={busy || !chapterText(draft.contentJson).trim()}
              onClick={() => setExtraction(chapterText(draft.contentJson))}><Sparkles size={15}/> استخراج به دفتر جهان</button>
          </div>
          <ChapterContinuity embedded world={world} chapter={draft.id} version={versionRef.current ?? draft.version}
            canCheck={!dirty} providerId={providerId} onProviderChange={setProviderId}/>
        </div>}
        {dockTab === 'art' && draft && <ChapterArtStudio world={world} chapter={draft}
          providerId={providerId}
          onCoverChange={url => {
            const next = { ...draft, coverImageUrl: url };
            setDraft(next);
            onSaved(next, chapters.map(item => item.id === next.id ? { ...item, coverImageUrl: url } : item));
            if (url) setBannerCollapsed(false);
          }}/>}
        {dockTab === 'details' && draft && <div className="story-dock-details">
          <label className="story-summary-field">خلاصه فصل
            <textarea dir="auto" rows={4} maxLength={500} value={draft.summary ?? ''}
              onChange={event => patch({ summary: event.target.value })}/>
          </label>
          <p>{draft.wordCount.toLocaleString('fa-IR')} واژه · وضعیت {chapterStatuses[draft.status]}</p>
          <button type="button" className="secondary-button" disabled={busy} onClick={onRemoveChapter}>
            <Trash2 size={14}/> حذف فصل
          </button>
        </div>}
      </div>
    </aside>}
  </div>;
}

function BeatBoard({ world, storyId, chapters, selected, sensors, recap, onDragEnd, onSelect, onEdit, onStatus, onCreate, busy }: {
  world: string; storyId: string;
  chapters: ChapterSummary[]; selected?: string; sensors: ReturnType<typeof useSensors>;
  recap: Map<string, StoryRecapChapter>;
  onDragEnd: (event: DragEndEvent) => void; onSelect: (id: string) => void; onEdit: (id: string) => void;
  onStatus: (id: string, status: ChapterSummary['status']) => void; onCreate: () => void; busy: boolean;
}) {
  const [boardView, setBoardView] = useState<BoardView>('cards');
  return <div className="story-beat-board">
    <div className="world-section-header">
      <h3>تخته فصل‌ها</h3>
      <div className="story-beat-header-actions">
        <div className="story-mode-toggle" role="group" aria-label="نمای تخته فصل‌ها">
          <button type="button" aria-pressed={boardView === 'cards'} onClick={() => setBoardView('cards')}>کارت فصل‌ها</button>
          <button type="button" aria-pressed={boardView === 'arcs'} onClick={() => setBoardView('arcs')}>مسیر شخصیت‌ها</button>
        </div>
        <button type="button" className="primary-button" disabled={busy} onClick={onCreate}><Plus size={16}/> فصل تازه</button>
      </div>
    </div>
    {boardView === 'arcs' ? <StoryArcMatrix world={world} storyId={storyId} onOpenChapter={onEdit}/> :
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={chapters.map(item => item.id)} strategy={rectSortingStrategy}>
          <ul className="story-beat-grid">
            {chapters.map(item => <SortableBeat key={item.id} item={item} selected={selected === item.id}
              logline={recap.get(item.id)?.logline}
              onSelect={() => onSelect(item.id)} onEdit={() => onEdit(item.id)}
              onStatus={status => onStatus(item.id, status)}/>)}
          </ul>
        </SortableContext>
      </DndContext>}
  </div>;
}

function SortableChapter({ item, selected, hasAiSummary, onSelect }: {
  item: ChapterSummary; selected: boolean; hasAiSummary?: boolean; onSelect: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  return <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? .7 : 1 }}>
    <button type="button" className="story-chapter-item" aria-current={selected ? 'true' : undefined} onClick={onSelect}>
      <span className="story-drag" {...attributes} {...listeners}><GripVertical size={14}/></span>
      <span className={'story-status-dot status-' + item.status}/>
      <span>
        <bdi>{item.title}</bdi>
        <small>
          {item.wordCount.toLocaleString('fa-IR')} واژه
          {hasAiSummary && <Sparkles size={11} className="story-ai-spark" aria-label="دارای خلاصه هوشمند"/>}
        </small>
      </span>
    </button>
  </li>;
}

function SortableBeat({ item, selected, logline, onSelect, onEdit, onStatus }: {
  item: ChapterSummary; selected: boolean; logline?: string | null;
  onSelect: () => void; onEdit: () => void; onStatus: (status: ChapterSummary['status']) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const blurb = item.summary || logline;
  return <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? .7 : 1 }}>
    <article className={'story-beat-card' + (selected ? ' is-selected' : '')} aria-current={selected ? 'true' : undefined}
      onDoubleClick={onEdit}>
      {item.coverImageUrl && <button type="button" className="story-beat-cover" onClick={onSelect}>
        <AuthImage src={item.coverImageUrl} alt="" />
      </button>}
      <div className="story-beat-card-head" {...attributes} {...listeners}>
        <span className={'story-status-dot status-' + item.status}/>
        <strong dir="auto">{item.title}</strong>
      </div>
      {blurb && <p dir="auto" onClick={onSelect}>{blurb}</p>}
      <small>
        {item.pov && <LoreAvatar name={item.pov.name} url={item.pov.avatarUrl}/>}
        {item.place && <span>{item.place.name}</span>}
      </small>
      <div className="story-beat-card-actions">
        <select aria-label="وضعیت فصل" value={item.status}
          onChange={event => onStatus(event.target.value as ChapterSummary['status'])}
          onClick={event => event.stopPropagation()}>
          {Object.entries(chapterStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <button type="button" className="secondary-button" onClick={onEdit}>ویرایش فصل</button>
      </div>
    </article>
  </li>;
}

function MetaPicker({ label, world, types, value, onPick, onPeek }: {
  label: string; world: string; types: string; value?: EntityResult | null;
  onPick: (item?: EntityResult) => void; onPeek?: (item?: EntityResult) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<EntityResult[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) { setItems([]); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void searchEntities(world, query, controller.signal, types).then(setItems).catch(() => setItems([]));
    }, 160);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [world, query, types, open]);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return <div className="story-meta-chip" ref={root}>
    {value ? <span className="story-chip is-filled">
      <button type="button" className="story-chip-value" onClick={() => onPeek?.(value)}>
        <bdi>{value.name}</bdi>
      </button>
      <button type="button" className="story-chip-x" aria-label={'پاک کردن ' + label}
        onClick={() => onPick(undefined)}>×</button>
      <button type="button" className="story-chip-edit" aria-label={'تغییر ' + label}
        aria-expanded={open} onClick={() => { setOpen(true); setQuery(''); }}>⌕</button>
    </span> : <button type="button" className="story-chip" aria-expanded={open}
      onClick={() => { setOpen(true); setQuery(''); }}>
      + {label}
    </button>}
    {open && <div className="story-meta-popover" role="dialog" aria-label={label}>
      <input type="search" dir="auto" autoFocus value={query} maxLength={160}
        placeholder={'جستجوی ' + label + '…'}
        onChange={event => setQuery(event.target.value)}/>
      <ul className="story-meta-results">
        {!items.length && <li className="story-meta-empty">موردی پیدا نشد.</li>}
        {items.map(item => <li key={item.id}>
          <button type="button" onClick={() => {
            onPick(item); setQuery(''); setItems([]); setOpen(false);
          }}><bdi>{item.name}</bdi></button>
        </li>)}
      </ul>
    </div>}
  </div>;
}
