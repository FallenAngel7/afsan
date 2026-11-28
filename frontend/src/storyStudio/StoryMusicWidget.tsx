import {
  DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Disc3, GripVertical, Pause, Play, Repeat, Shuffle, SkipBack, SkipForward, Upload, Volume2, VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DragEvent } from 'react';
import { useActionDialog } from '../ActionDialog';
import { useStudioSession } from '../StudioSessionContext';
import {
  deleteWorldMusic, listStoryMusic, listWorldMusic, MAX_MUSIC_BYTES, setStoryMusic,
  uploadWorldMusic, type MusicTrack,
} from '../storyMusic';
import StatusBarPopover from './StatusBarPopover';

type Tab = 'playlist' | 'library';

function formatTime(total: number) {
  if (!Number.isFinite(total) || total <= 0) return '0:00';
  const minutes = Math.floor(total / 60);
  const seconds = Math.floor(total % 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function MiniVinyl({ spinning }: { spinning: boolean }) {
  return <span className={'story-music-mini-vinyl' + (spinning ? ' is-spinning' : '')} aria-hidden="true">
    <span className="story-music-mini-vinyl-grooves"/>
    <span className="story-music-mini-vinyl-dot"/>
  </span>;
}

function useTitleMarquee(title: string) {
  const textRef = useRef<HTMLSpanElement>(null);
  const [overflow, setOverflow] = useState(false);
  useLayoutEffect(() => {
    const el = textRef.current;
    const mask = el?.parentElement;
    if (!el || !mask) return;
    const measure = () => {
      const delta = Math.max(0, el.scrollWidth - mask.clientWidth);
      setOverflow(delta > 1);
      mask.style.setProperty('--marquee-distance', `${delta}px`);
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(mask);
    return () => observer?.disconnect();
  }, [title]);
  return { textRef, overflow };
}

export default function StoryMusicWidget({ world, storyId, storyTitle }: {
  world: string; storyId?: string; storyTitle?: string;
}) {
  const ask = useActionDialog();
  const session = useStudioSession();
  const {
    musicStoryId, playlist: sessionPlaylist, currentTrackIndex,
    isPlaying, currentTime, duration: sessionDuration, volume, isMuted: muted,
    isLooping: loop, isShuffled: shuffle, loadStoryPlaylist, playTrackFromStory, togglePlay: sessionTogglePlay,
    nextTrack, prevTrack, seek, setVolume, toggleMute, toggleLoop, toggleShuffle, pause, showToast,
    activeStoryTitle,
  } = session;
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('playlist');
  const [playlist, setPlaylist] = useState<MusicTrack[]>([]);
  const [library, setLibrary] = useState<MusicTrack[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const viewingActiveMusic = Boolean(storyId && musicStoryId === storyId);
  const hasSessionPlayback = sessionPlaylist.length > 0;
  const localCurrent = playlist[0];
  const sessionNow = sessionPlaylist[currentTrackIndex] ?? sessionPlaylist[0];
  // Compact pill always reflects global session when audio is loaded; popover list stays story-local.
  const current = (hasSessionPlayback ? sessionNow : localCurrent) ?? localCurrent;
  const playing = isPlaying;
  const progress = hasSessionPlayback ? currentTime : 0;
  const duration = hasSessionPlayback ? sessionDuration : 0;
  const title = current?.title ?? 'بدون قطعه';
  const resolvedTitle = storyTitle ?? activeStoryTitle ?? '';

  const reportError = useCallback((text: string) => {
    setMessage(text);
    showToast(text, 'error');
  }, [showToast]);

  useEffect(() => {
    const controller = new AbortController();
    void listWorldMusic(world, controller.signal).then(rows => {
      if (!controller.signal.aborted) setLibrary(rows);
    }).catch(() => { /* keep previous */ });
    return () => controller.abort();
  }, [world]);

  useEffect(() => {
    if (!storyId) {
      setPlaylist([]);
      return;
    }
    const controller = new AbortController();
    void listStoryMusic(world, storyId, controller.signal).then(rows => {
      if (controller.signal.aborted) return;
      setPlaylist(rows);
      loadStoryPlaylist(world, storyId, resolvedTitle, rows);
    }).catch(error => {
      if (!controller.signal.aborted)
        reportError(error instanceof Error ? error.message : 'بارگذاری فهرست موسیقی ناموفق بود.');
    });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, storyId, resolvedTitle]);

  async function playTrack(trackId: string) {
    if (!storyId) return;
    const tracks = playlist.some(item => item.id === trackId)
      ? playlist
      : [...playlist, library.find(item => item.id === trackId)].filter(Boolean) as MusicTrack[];
    if (!tracks.some(item => item.id === trackId)) return;
    await playTrackFromStory(world, storyId, resolvedTitle, tracks, trackId);
  }

  async function togglePlay() {
    if (hasSessionPlayback && (viewingActiveMusic || isPlaying || !storyId)) {
      await sessionTogglePlay();
      return;
    }
    if (!storyId) return;
    const track = playlist[0];
    if (!track) return;
    await playTrack(track.id);
  }

  async function syncPlaylist(next: MusicTrack[]) {
    if (!storyId) return;
    setPlaylist(next);
    try {
      await setStoryMusic(world, storyId, next.map(item => item.id));
      loadStoryPlaylist(world, storyId, resolvedTitle, next);
    } catch (error) {
      reportError(error instanceof Error ? error.message : 'ذخیره فهرست پخش ناموفق بود.');
      const rows = await listStoryMusic(world, storyId);
      setPlaylist(rows);
      loadStoryPlaylist(world, storyId, resolvedTitle, rows);
    }
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = playlist.findIndex(item => item.id === active.id);
    const newIndex = playlist.findIndex(item => item.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    void syncPlaylist(arrayMove(playlist, oldIndex, newIndex));
  }

  async function toggleLink(track: MusicTrack, linked: boolean) {
    if (!storyId) return;
    const next = linked
      ? [...playlist, track]
      : playlist.filter(item => item.id !== track.id);
    await syncPlaylist(next);
  }

  async function onUpload(file: File | undefined) {
    if (!file || !storyId) return;
    setMessage('');
    if (file.size > MAX_MUSIC_BYTES) {
      reportError('فایل صوتی باید کمتر از ۵۰ مگابایت باشد.');
      return;
    }
    setBusy(true);
    setUploadProgress(0);
    try {
      const track = await uploadWorldMusic(world, file, {
        storyId,
        onProgress: ratio => setUploadProgress(ratio),
      });
      setLibrary(rows => [track, ...rows.filter(item => item.id !== track.id)]);
      const next = [...playlist, track];
      setPlaylist(next);
      loadStoryPlaylist(world, storyId, resolvedTitle, next);
      setTab('playlist');
      setMessage('');
      showToast(`«${track.title}» بارگذاری شد.`);
    } catch (error) {
      reportError(error instanceof Error ? error.message : 'بارگذاری قطعه ناموفق بود.');
    } finally {
      setBusy(false);
      setUploadProgress(null);
    }
  }

  async function removeTrack(track: MusicTrack) {
    if (!await ask({
      title: 'حذف قطعه',
      message: `قطعه «${track.title}» از کتابخانه جهان حذف می‌شود.`,
      actionLabel: 'حذف',
    })) return;
    try {
      await deleteWorldMusic(world, track.id);
      setLibrary(rows => rows.filter(item => item.id !== track.id));
      const next = playlist.filter(item => item.id !== track.id);
      setPlaylist(next);
      loadStoryPlaylist(world, storyId!, resolvedTitle, next);
      if (sessionPlaylist[currentTrackIndex]?.id === track.id) pause();
    } catch (error) {
      reportError(error instanceof Error ? error.message : 'حذف قطعه ناموفق بود.');
    }
  }

  const progressRatio = duration > 0 ? Math.min(1, progress / duration) : 0;
  const volumeValue = muted ? 0 : volume;
  const controlsEnabled = hasSessionPlayback;
  const activeTrackId = viewingActiveMusic ? sessionNow?.id : undefined;
  const { textRef, overflow: titleOverflow } = useTitleMarquee(title);

  function onDropFiles(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    void onUpload(file);
  }

  return <div className="story-status-widget story-music-widget">
    <div className={'story-music-pill story-status-pill' + (playing ? ' is-playing' : '')} aria-expanded={open}>
      <MiniVinyl spinning={playing}/>
      {playing && <span className="story-eq story-eq--mini" aria-hidden="true"><i/><i/><i/></span>}
      <button type="button" className="story-music-title" onClick={() => setOpen(value => !value)} title={title}>
        <span className="story-music-title-mask">
          <span ref={textRef} className={'story-music-title-text' + (titleOverflow ? ' is-overflow' : '')}
            dir="auto">{title}</span>
        </span>
      </button>
      <button type="button" className="story-music-ctl story-music-ctl--play"
        aria-label={playing ? 'توقف' : 'پخش'}
        disabled={!current && !playlist.length} onClick={() => void togglePlay()}>
        {playing ? <Pause size={13} strokeWidth={2.4} fill="currentColor"/> : <Play size={13} strokeWidth={2.4} fill="currentColor"/>}
      </button>
      <button type="button" className="story-music-ctl story-music-ctl--next" aria-label="قطعه بعد"
        disabled={!controlsEnabled}
        onClick={() => void nextTrack()}>
        <SkipForward size={13} strokeWidth={2.4} fill="currentColor"/>
      </button>
      <span className="story-music-progress" aria-hidden="true"
        style={{ ['--music-progress' as string]: `${progressRatio * 100}%` }}/>
    </div>
    <StatusBarPopover open={open} onClose={() => setOpen(false)} label="موسیقی داستان"
      className="story-music-popover story-glass-popover">
      <div className="story-music-now">
        <div className="story-music-now-head">
          <span className={'story-music-vinyl' + (playing ? ' is-playing' : '')} aria-hidden="true">
            <Disc3 size={20} className={playing ? 'is-spin' : undefined}/>
          </span>
          <div>
            <strong dir="auto">{title}</strong>
            <small dir="auto">{current?.artist || 'قطعه‌ای انتخاب نشده'}</small>
          </div>
        </div>

        <div className="story-music-controls" role="group" aria-label="کنترل پخش">
          <button type="button" className="story-music-toggle" aria-pressed={shuffle} aria-label="تصادفی"
            onClick={() => toggleShuffle()}>
            <Shuffle size={15}/>
          </button>
          <button type="button" className="story-music-skip" aria-label="قطعه قبل"
            disabled={!controlsEnabled}
            onClick={() => void prevTrack()}>
            <SkipBack size={16}/>
          </button>
          <button type="button" className="story-music-play" aria-label={playing ? 'توقف' : 'پخش'}
            disabled={!current && !playlist.length} onClick={() => void togglePlay()}>
            {playing ? <Pause size={18}/> : <Play size={18}/>}
          </button>
          <button type="button" className="story-music-skip" aria-label="قطعه بعد"
            disabled={!controlsEnabled}
            onClick={() => void nextTrack()}>
            <SkipForward size={16}/>
          </button>
          <button type="button" className="story-music-toggle" aria-pressed={loop} aria-label="تکرار"
            onClick={() => toggleLoop()}>
            <Repeat size={15}/>
          </button>
        </div>

        <div className="story-music-scrub" dir="ltr">
          <input type="range" min={0} max={duration || 1} step={0.1} value={progress}
            aria-label="پیشرفت پخش" disabled={!controlsEnabled}
            style={{ ['--range-fill' as string]: `${progressRatio * 100}%` }}
            onChange={event => seek(Number(event.target.value))}/>
          <div className="story-music-times">
            <span>{formatTime(progress)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        <div className="story-music-volume" dir="ltr">
          <button type="button" className="story-music-toggle" aria-label={muted || volume === 0 ? 'صدا روشن' : 'بی‌صدا'}
            onClick={() => toggleMute()}>
            {muted || volume === 0 ? <VolumeX size={15}/> : <Volume2 size={15}/>}
          </button>
          <input type="range" min={0} max={1} step={0.05} value={volumeValue} aria-label="بلندی صدا"
            style={{ ['--range-fill' as string]: `${volumeValue * 100}%` }}
            onChange={event => setVolume(Number(event.target.value))}/>
        </div>
      </div>

      <div className="story-music-tabs" role="tablist" aria-label="بخش‌های موسیقی">
        <button type="button" role="tab" aria-selected={tab === 'playlist'} onClick={() => setTab('playlist')}>
          پلی‌لیست داستان
        </button>
        <button type="button" role="tab" aria-selected={tab === 'library'} onClick={() => setTab('library')}>
          کتابخانه و آپلود
        </button>
      </div>

      {message && <p role="alert" className="story-music-feedback is-error">{message}</p>}

      {tab === 'playlist' && <>
        {!storyId ? <p className="world-notice">داستانی انتخاب نشده است.</p> :
          !playlist.length ? <p className="world-notice">هنوز قطعه‌ای به این داستان پیوند نشده است.</p> :
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={playlist.map(item => item.id)} strategy={verticalListSortingStrategy}>
                <ul className="story-music-list">
                  {playlist.map(item => <SortableTrack key={item.id} item={item}
                    active={item.id === activeTrackId}
                    onPlay={() => void playTrack(item.id)}/>)}
                </ul>
              </SortableContext>
            </DndContext>}
      </>}

      {tab === 'library' && <>
        <label className="story-music-dropzone"
          onDragOver={event => event.preventDefault()}
          onDrop={onDropFiles}>
          <Upload size={18} aria-hidden="true"/>
          <strong>آپلود فایل صوتی</strong>
          <span dir="ltr">MP3 · WAV · OGG</span>
          <input type="file" accept=".mp3,.ogg,.wav,.m4a,audio/*" disabled={busy || !storyId}
            onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void onUpload(file);
            }}/>
        </label>
        {uploadProgress != null && <p role="status" className="story-music-feedback">
          بارگذاری… {Math.round(uploadProgress * 100)}٪
        </p>}
        <ul className="story-music-list">
          {library.map(item => {
            const linked = playlist.some(row => row.id === item.id);
            return <li key={item.id}>
              <label>
                <input type="checkbox" checked={linked} disabled={!storyId}
                  onChange={event => void toggleLink(item, event.target.checked)}/>
                <button type="button" className="story-music-track-btn" dir="auto"
                  onClick={() => void playTrack(item.id)}>{item.title}</button>
              </label>
              <button type="button" className="secondary-button" onClick={() => void removeTrack(item)}>حذف</button>
            </li>;
          })}
        </ul>
      </>}
    </StatusBarPopover>
  </div>;
}

function SortableTrack({ item, active, onPlay }: {
  item: MusicTrack; active: boolean; onPlay: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  return <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.7 : 1 }}
    className={active ? 'is-active' : undefined}>
    <button type="button" className="story-drag" aria-label="جابه‌جایی" {...attributes} {...listeners}>
      <GripVertical size={14}/>
    </button>
    <button type="button" className="story-music-track-btn" dir="auto" onClick={onPlay}>{item.title}</button>
  </li>;
}
