import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from 'react';
import { createWritingSprint, fetchTrackBlobUrl, type MusicTrack } from './storyMusic';
import { isChimePreset, playSprintChime, type ChimePreset } from './sprintSounds';

const SPRINT_STORAGE_KEY = 'afsan.studio.sprint.v1';

export type SprintMode = 'focus' | 'break';
export type SprintStatus = 'idle' | 'running' | 'paused';
export type { ChimePreset };

type ToastTone = 'status' | 'error';
type ToastState = { text: string; tone: ToastTone } | null;

type SprintPersist = {
  mode: SprintMode;
  status: SprintStatus;
  endTimeMs: number | null;
  remainingSeconds: number;
  durationMinutes: number;
  chimeEnabled: boolean;
  chimePreset: ChimePreset;
  sprintStartWords: number;
  sprintWordsWritten: number;
  sprintStartedAtUtc: string | null;
};

type StudioSessionValue = {
  /** Last stories-studio location (return-to-chapter). */
  activeWorldId?: string;
  activeStoryId?: string;
  activeStoryTitle?: string;
  activeChapterId?: string;
  setStoryLocation: (worldId: string, storyId: string | undefined, storyTitle: string | undefined, chapterId: string | undefined) => void;
  setActiveChapter: (chapterId: string | undefined) => void;

  /** Story that owns the active playback playlist (may differ from return location). */
  musicStoryId?: string;
  playlist: MusicTrack[];
  currentTrackIndex: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isLooping: boolean;
  isShuffled: boolean;
  currentTrack: MusicTrack | undefined;
  loadStoryPlaylist: (worldId: string, storyId: string, storyTitle: string, tracks: MusicTrack[]) => void;
  play: () => Promise<void>;
  pause: () => void;
  togglePlay: () => Promise<void>;
  nextTrack: () => Promise<void>;
  prevTrack: () => Promise<void>;
  seek: (seconds: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  toggleLoop: () => void;
  toggleShuffle: () => void;
  selectTrack: (index: number) => Promise<void>;
  playTrackFromStory: (worldId: string, storyId: string, storyTitle: string, tracks: MusicTrack[], trackId: string) => Promise<void>;

  mode: SprintMode;
  durationMinutes: number;
  status: SprintStatus;
  endTimeMs: number | null;
  remainingSeconds: number;
  chimeEnabled: boolean;
  chimePreset: ChimePreset;
  sprintStartWords: number;
  sprintWordsWritten: number;
  setSprintMode: (mode: SprintMode) => void;
  setDurationMinutes: (minutes: number) => void;
  setChimeEnabled: (enabled: boolean) => void;
  setChimePreset: (preset: ChimePreset) => void;
  previewChime: (preset?: ChimePreset) => void;
  startSprint: (liveWords: number) => void;
  pauseSprint: () => void;
  resumeSprint: () => void;
  resetSprint: () => void;
  updateLiveWords: (liveWords: number) => void;

  showToast: (text: string, tone?: ToastTone) => void;
};

const StudioSessionContext = createContext<StudioSessionValue | null>(null);

export function useStudioSession() {
  const value = useContext(StudioSessionContext);
  if (!value) throw new Error('StudioSessionProvider is required.');
  return value;
}

function readSprintPersist(): SprintPersist | null {
  try {
    const raw = localStorage.getItem(SPRINT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SprintPersist>;
    if (!parsed || typeof parsed !== 'object') return null;
    const mode = parsed.mode === 'break' ? 'break' : 'focus';
    const status = parsed.status === 'running' || parsed.status === 'paused' ? parsed.status : 'idle';
    const durationMinutes = Math.min(180, Math.max(1, Number(parsed.durationMinutes) || 25));
    const remainingSeconds = Math.max(0, Math.floor(Number(parsed.remainingSeconds) || durationMinutes * 60));
    return {
      mode,
      status,
      endTimeMs: typeof parsed.endTimeMs === 'number' ? parsed.endTimeMs : null,
      remainingSeconds,
      durationMinutes,
      chimeEnabled: parsed.chimeEnabled !== false,
      chimePreset: isChimePreset(parsed.chimePreset) ? parsed.chimePreset : 'harp',
      sprintStartWords: Math.max(0, Number(parsed.sprintStartWords) || 0),
      sprintWordsWritten: Math.max(0, Number(parsed.sprintWordsWritten) || 0),
      sprintStartedAtUtc: typeof parsed.sprintStartedAtUtc === 'string' ? parsed.sprintStartedAtUtc : null,
    };
  } catch {
    return null;
  }
}

function writeSprintPersist(state: SprintPersist) {
  try {
    localStorage.setItem(SPRINT_STORAGE_KEY, JSON.stringify(state));
  } catch { /* ignore quota / private mode */ }
}

function remainingFromEnd(endTimeMs: number | null) {
  if (endTimeMs == null) return 0;
  return Math.max(0, Math.ceil((endTimeMs - Date.now()) / 1000));
}

function resolveInitialSprint() {
  const saved = readSprintPersist();
  if (!saved) {
    return {
      mode: 'focus' as SprintMode,
      status: 'idle' as SprintStatus,
      endTimeMs: null as number | null,
      remainingSeconds: 25 * 60,
      durationMinutes: 25,
      chimeEnabled: true,
      chimePreset: 'harp' as ChimePreset,
      sprintStartWords: 0,
      sprintWordsWritten: 0,
      sprintStartedAtUtc: null as string | null,
      pendingComplete: false,
    };
  }
  if (saved.status === 'running' && saved.endTimeMs != null) {
    const left = remainingFromEnd(saved.endTimeMs);
    if (left <= 0) {
      return {
        ...saved,
        status: 'idle' as SprintStatus,
        endTimeMs: null,
        remainingSeconds: 0,
        pendingComplete: true,
      };
    }
    return { ...saved, remainingSeconds: left, pendingComplete: false };
  }
  if (saved.status === 'paused') {
    return { ...saved, endTimeMs: null, remainingSeconds: saved.remainingSeconds, pendingComplete: false };
  }
  return {
    ...saved,
    status: 'idle' as SprintStatus,
    endTimeMs: null,
    remainingSeconds: saved.durationMinutes * 60,
    pendingComplete: false,
  };
}

export function StudioSessionProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrls = useRef(new Map<string, string>());
  const playlistRef = useRef<MusicTrack[]>([]);
  const currentIndexRef = useRef(0);
  const isLoopingRef = useRef(false);
  const isShuffledRef = useRef(false);
  const musicWorldIdRef = useRef<string | undefined>(undefined);
  const musicStoryIdRef = useRef<string | undefined>(undefined);
  const chimeEnabledRef = useRef(true);
  const chimePresetRef = useRef<ChimePreset>('harp');
  const volumeRef = useRef(0.8);
  const isMutedRef = useRef(false);
  const isPlayingRef = useRef(false);
  const duckFactorRef = useRef(1);
  const duckTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const duckRafRef = useRef<number | undefined>(undefined);
  const sprintStartWordsRef = useRef(0);
  const liveWordsRef = useRef(0);
  const completingRef = useRef(false);
  const remainingSecondsRef = useRef(25 * 60);
  const modeRef = useRef<SprintMode>('focus');
  const statusRef = useRef<SprintStatus>('idle');
  const durationMinutesRef = useRef(25);
  const sprintStartedAtUtcRef = useRef<string | null>(null);
  const activeWorldIdRef = useRef<string | undefined>(undefined);
  const activeStoryIdForSprintRef = useRef<string | undefined>(undefined);
  const activeChapterIdRef = useRef<string | undefined>(undefined);
  const persistedSprintIdsRef = useRef(new Set<string>());

  const initialSprint = useMemo(() => resolveInitialSprint(), []);

  const [activeWorldId, setActiveWorldId] = useState<string>();
  const [activeStoryId, setActiveStoryId] = useState<string>();
  const [activeStoryTitle, setActiveStoryTitle] = useState<string>();
  const [activeChapterId, setActiveChapterIdState] = useState<string>();
  const [musicStoryId, setMusicStoryId] = useState<string>();
  const [sprintStartedAtUtc, setSprintStartedAtUtc] = useState<string | null>(initialSprint.sprintStartedAtUtc);

  const [playlist, setPlaylist] = useState<MusicTrack[]>([]);
  const [currentTrackIndex, setCurrentTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.8);
  const [isMuted, setIsMuted] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [isShuffled, setIsShuffled] = useState(false);

  const [mode, setMode] = useState<SprintMode>(initialSprint.mode);
  const [durationMinutes, setDurationMinutesState] = useState(initialSprint.durationMinutes);
  const [status, setStatus] = useState<SprintStatus>(initialSprint.status);
  const [endTimeMs, setEndTimeMs] = useState<number | null>(initialSprint.endTimeMs);
  const [remainingSeconds, setRemainingSeconds] = useState(initialSprint.remainingSeconds);
  const [chimeEnabled, setChimeEnabledState] = useState(initialSprint.chimeEnabled);
  const [chimePreset, setChimePresetState] = useState<ChimePreset>(initialSprint.chimePreset);
  const [sprintStartWords, setSprintStartWords] = useState(initialSprint.sprintStartWords);
  const [sprintWordsWritten, setSprintWordsWritten] = useState(initialSprint.sprintWordsWritten);

  const [toast, setToast] = useState<ToastState>(null);

  playlistRef.current = playlist;
  currentIndexRef.current = currentTrackIndex;
  isLoopingRef.current = isLooping;
  isShuffledRef.current = isShuffled;
  chimeEnabledRef.current = chimeEnabled;
  chimePresetRef.current = chimePreset;
  volumeRef.current = volume;
  isMutedRef.current = isMuted;
  isPlayingRef.current = isPlaying;
  sprintStartWordsRef.current = sprintStartWords;
  remainingSecondsRef.current = remainingSeconds;
  modeRef.current = mode;
  statusRef.current = status;
  durationMinutesRef.current = durationMinutes;
  sprintStartedAtUtcRef.current = sprintStartedAtUtc;
  activeWorldIdRef.current = activeWorldId;
  activeStoryIdForSprintRef.current = activeStoryId;
  activeChapterIdRef.current = activeChapterId;

  const applyAudioVolume = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const base = isMutedRef.current ? 0 : volumeRef.current;
    audio.volume = Math.min(1, Math.max(0, base * duckFactorRef.current));
  }, []);

  const showToast = useCallback((text: string, tone: ToastTone = 'status') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.tone === 'error' ? 6500 : 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => () => {
    for (const url of blobUrls.current.values()) URL.revokeObjectURL(url);
    blobUrls.current.clear();
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.loop = isLooping;
    applyAudioVolume();
  }, [isLooping, isMuted, volume, applyAudioVolume]);

  useEffect(() => () => {
    window.clearTimeout(duckTimerRef.current);
    if (duckRafRef.current != null) cancelAnimationFrame(duckRafRef.current);
  }, []);

  const duckMusicForCelebration = useCallback((durationSec: number) => {
    const audio = audioRef.current;
    if (!audio || audio.paused || isMutedRef.current || volumeRef.current <= 0) return;

    window.clearTimeout(duckTimerRef.current);
    if (duckRafRef.current != null) cancelAnimationFrame(duckRafRef.current);

    const duckTo = 0.5;
    const holdMs = Math.max(400, durationSec * 1000);
    const fadeMs = 450;
    const from = duckFactorRef.current;

    const fade = (to: number, onDone?: () => void) => {
      const origin = duckFactorRef.current;
      const began = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - began) / fadeMs);
        const eased = t * (2 - t);
        duckFactorRef.current = origin + (to - origin) * eased;
        applyAudioVolume();
        if (t < 1) duckRafRef.current = requestAnimationFrame(step);
        else onDone?.();
      };
      duckRafRef.current = requestAnimationFrame(step);
    };

    fade(duckTo, () => {
      duckTimerRef.current = window.setTimeout(() => fade(from > 0.99 ? 1 : from), holdMs);
    });
  }, [applyAudioVolume]);

  const playCelebration = useCallback((preset?: ChimePreset) => {
    const chosen = preset ?? chimePresetRef.current;
    const duration = playSprintChime(chosen);
    if (duration > 0 && isPlayingRef.current) duckMusicForCelebration(2.5);
  }, [duckMusicForCelebration]);

  const ensureBlob = useCallback(async (worldId: string, trackId: string) => {
    const key = `${worldId}:${trackId}`;
    const cached = blobUrls.current.get(key);
    if (cached) return cached;
    const url = await fetchTrackBlobUrl(worldId, trackId);
    blobUrls.current.set(key, url);
    return url;
  }, []);

  const playIndex = useCallback(async (index: number) => {
    const audio = audioRef.current;
    const tracks = playlistRef.current;
    const worldId = musicWorldIdRef.current;
    if (!audio || !worldId || index < 0 || index >= tracks.length) return;
    const track = tracks[index];
    try {
      setCurrentTrackIndex(index);
      currentIndexRef.current = index;
      const url = await ensureBlob(worldId, track.id);
      if (audio.src !== url) {
        audio.src = url;
        audio.load();
      }
      await audio.play();
      setIsPlaying(true);
    } catch (error) {
      setIsPlaying(false);
      showToast(error instanceof Error ? error.message : 'پخش ناموفق بود.', 'error');
    }
  }, [ensureBlob, showToast]);

  const nextTrack = useCallback(async () => {
    const tracks = playlistRef.current;
    if (!tracks.length) return;
    const index = currentIndexRef.current;
    let nextIndex = 0;
    if (isShuffledRef.current) nextIndex = Math.floor(Math.random() * tracks.length);
    else nextIndex = index < 0 ? 0 : (index + 1) % tracks.length;
    await playIndex(nextIndex);
  }, [playIndex]);

  const prevTrack = useCallback(async () => {
    const tracks = playlistRef.current;
    if (!tracks.length) return;
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const index = currentIndexRef.current;
    let prevIndex = 0;
    if (isShuffledRef.current) prevIndex = Math.floor(Math.random() * tracks.length);
    else prevIndex = index <= 0 ? tracks.length - 1 : index - 1;
    await playIndex(prevIndex);
  }, [playIndex]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => {
      setCurrentTime(audio.currentTime);
      setDuration(audio.duration || 0);
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      if (isLoopingRef.current) return;
      void nextTrack();
    };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
    };
  }, [nextTrack]);

  /**
   * Sync playlist for a story without interrupting playback when returning to the same story.
   * Viewing a different story does not replace the active playlist until an explicit play.
   */
  const loadStoryPlaylist = useCallback((
    worldId: string,
    storyId: string,
    _storyTitle: string,
    tracks: MusicTrack[],
  ) => {
    const currentMusicStory = musicStoryIdRef.current;
    if (currentMusicStory && currentMusicStory !== storyId) {
      // Different story — leave active playback playlist alone.
      return;
    }

    musicWorldIdRef.current = worldId;
    musicStoryIdRef.current = storyId;
    setMusicStoryId(storyId);

    const prevTrack = playlistRef.current[currentIndexRef.current];
    playlistRef.current = tracks;
    setPlaylist(tracks);

    if (prevTrack) {
      const found = tracks.findIndex(item => item.id === prevTrack.id);
      if (found >= 0) {
        currentIndexRef.current = found;
        setCurrentTrackIndex(found);
        return;
      }
    }
    if (tracks.length && currentIndexRef.current >= tracks.length) {
      currentIndexRef.current = 0;
      setCurrentTrackIndex(0);
    }
  }, []);

  const play = useCallback(async () => {
    const tracks = playlistRef.current;
    if (!tracks.length) return;
    await playIndex(currentIndexRef.current);
  }, [playIndex]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
    setIsPlaying(false);
  }, []);

  const togglePlay = useCallback(async () => {
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      pause();
      return;
    }
    await play();
  }, [pause, play]);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = seconds;
    setCurrentTime(seconds);
  }, []);

  const setVolume = useCallback((v: number) => {
    const next = Math.min(1, Math.max(0, v));
    setVolumeState(next);
    setIsMuted(next === 0);
  }, []);

  const toggleMute = useCallback(() => setIsMuted(value => !value), []);
  const toggleLoop = useCallback(() => setIsLooping(value => !value), []);
  const toggleShuffle = useCallback(() => setIsShuffled(value => !value), []);

  const selectTrack = useCallback(async (index: number) => {
    await playIndex(index);
  }, [playIndex]);

  /** Explicit play from a story — switches active playlist when the story differs. */
  const playTrackFromStory = useCallback(async (
    worldId: string,
    storyId: string,
    _storyTitle: string,
    tracks: MusicTrack[],
    trackId: string,
  ) => {
    const index = tracks.findIndex(item => item.id === trackId);
    if (index < 0) return;

    musicWorldIdRef.current = worldId;
    musicStoryIdRef.current = storyId;
    setMusicStoryId(storyId);
    setPlaylist(tracks);
    playlistRef.current = tracks;
    await playIndex(index);
  }, [playIndex]);

  const setStoryLocation = useCallback((
    worldId: string,
    storyId: string | undefined,
    storyTitle: string | undefined,
    chapterId: string | undefined,
  ) => {
    setActiveWorldId(worldId);
    if (storyId) {
      setActiveStoryId(storyId);
      if (storyTitle) setActiveStoryTitle(storyTitle);
    }
    setActiveChapterIdState(chapterId);
  }, []);

  const setActiveChapter = useCallback((chapterId: string | undefined) => {
    setActiveChapterIdState(chapterId);
  }, []);

  const persistFocusSprint = useCallback((options: {
    completed: boolean;
    wordsWritten: number;
    remainingSeconds: number;
    startedAtUtc: string | null;
  }) => {
    if (modeRef.current !== 'focus') return;
    const worldId = activeWorldIdRef.current;
    if (!worldId) return;

    const targetMinutes = Math.max(1, durationMinutesRef.current);
    const elapsedSeconds = Math.max(0, targetMinutes * 60 - Math.max(0, options.remainingSeconds));
    const focusMinutes = Math.floor(elapsedSeconds / 60);
    if (focusMinutes < 1) return;

    const endedAt = new Date();
    const startedAt = options.startedAtUtc
      ? new Date(options.startedAtUtc)
      : new Date(endedAt.getTime() - focusMinutes * 60_000);
    const dedupeKey = `${worldId}:${startedAt.toISOString()}:${options.completed}:${focusMinutes}`;
    if (persistedSprintIdsRef.current.has(dedupeKey)) return;
    persistedSprintIdsRef.current.add(dedupeKey);

    void createWritingSprint(worldId, {
      storyId: activeStoryIdForSprintRef.current,
      chapterId: activeChapterIdRef.current,
      startedAtUtc: startedAt.toISOString(),
      endedAtUtc: endedAt.toISOString(),
      focusMinutes,
      targetMinutes,
      wordsWritten: Math.max(0, options.wordsWritten),
      completed: options.completed,
    }).catch(error => {
      console.warn('Writing sprint persist failed', error);
      persistedSprintIdsRef.current.delete(dedupeKey);
    });
  }, []);

  const completeSprint = useCallback((wordsWritten: number) => {
    if (completingRef.current) return;
    completingRef.current = true;
    const startedAt = sprintStartedAtUtcRef.current;
    persistFocusSprint({
      completed: true,
      wordsWritten,
      remainingSeconds: 0,
      startedAtUtc: startedAt,
    });
    setStatus('idle');
    setEndTimeMs(null);
    setRemainingSeconds(0);
    remainingSecondsRef.current = 0;
    setSprintWordsWritten(wordsWritten);
    setSprintStartedAtUtc(null);
    sprintStartedAtUtcRef.current = null;
    if (chimeEnabledRef.current) playCelebration();
    showToast(`تمرکز تمام شد · ${wordsWritten.toLocaleString('fa-IR')} واژه نوشته شد`);
    window.setTimeout(() => { completingRef.current = false; }, 0);
  }, [persistFocusSprint, playCelebration, showToast]);

  useEffect(() => {
    if (!initialSprint.pendingComplete) return;
    completeSprint(Math.max(0, initialSprint.sprintWordsWritten));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once on mount
  }, []);

  useEffect(() => {
    if (status !== 'running' || endTimeMs == null) return;
    const tick = () => {
      const left = remainingFromEnd(endTimeMs);
      setRemainingSeconds(left);
      remainingSecondsRef.current = left;
      if (left <= 0) {
        const written = Math.max(0, liveWordsRef.current - sprintStartWordsRef.current);
        completeSprint(written);
      }
    };
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [status, endTimeMs, completeSprint]);

  useEffect(() => {
    writeSprintPersist({
      mode,
      status,
      endTimeMs,
      remainingSeconds,
      durationMinutes,
      chimeEnabled,
      chimePreset,
      sprintStartWords,
      sprintWordsWritten,
      sprintStartedAtUtc,
    });
  }, [mode, status, endTimeMs, remainingSeconds, durationMinutes, chimeEnabled, chimePreset, sprintStartWords, sprintWordsWritten, sprintStartedAtUtc]);

  const setSprintMode = useCallback((next: SprintMode) => {
    setMode(next);
    setStatus(current => {
      if (current !== 'idle') return current;
      const minutes = next === 'break' ? 5 : 25;
      setDurationMinutesState(minutes);
      setRemainingSeconds(minutes * 60);
      remainingSecondsRef.current = minutes * 60;
      return current;
    });
  }, []);

  const setDurationMinutes = useCallback((minutes: number) => {
    const next = Math.min(180, Math.max(1, minutes));
    setDurationMinutesState(next);
    setStatus(current => {
      if (current === 'idle') {
        setRemainingSeconds(next * 60);
        remainingSecondsRef.current = next * 60;
      }
      return current;
    });
  }, []);

  const setChimeEnabled = useCallback((enabled: boolean) => {
    setChimeEnabledState(enabled);
  }, []);

  const setChimePreset = useCallback((preset: ChimePreset) => {
    setChimePresetState(preset);
    chimePresetRef.current = preset;
  }, []);

  const previewChime = useCallback((preset?: ChimePreset) => {
    playCelebration(preset ?? chimePresetRef.current);
  }, [playCelebration]);

  const startSprint = useCallback((liveWords: number) => {
    liveWordsRef.current = liveWords;
    setSprintStartWords(liveWords);
    sprintStartWordsRef.current = liveWords;
    setSprintWordsWritten(0);
    completingRef.current = false;
    const startedAt = new Date().toISOString();
    if (modeRef.current === 'focus') {
      setSprintStartedAtUtc(startedAt);
      sprintStartedAtUtcRef.current = startedAt;
    } else {
      setSprintStartedAtUtc(null);
      sprintStartedAtUtcRef.current = null;
    }
    const total = Math.max(1, durationMinutes) * 60;
    setRemainingSeconds(total);
    remainingSecondsRef.current = total;
    setEndTimeMs(Date.now() + total * 1000);
    setStatus('running');
  }, [durationMinutes]);

  const pauseSprint = useCallback(() => {
    setStatus(current => {
      if (current !== 'running') return current;
      setEndTimeMs(end => {
        const left = end != null ? remainingFromEnd(end) : remainingSecondsRef.current;
        remainingSecondsRef.current = left;
        setRemainingSeconds(left);
        return null;
      });
      return 'paused';
    });
  }, []);

  const resumeSprint = useCallback(() => {
    setStatus(current => {
      if (current !== 'paused') return current;
      const left = Math.max(0, remainingSecondsRef.current);
      setEndTimeMs(Date.now() + left * 1000);
      setRemainingSeconds(left);
      return 'running';
    });
  }, []);

  const resetSprint = useCallback(() => {
    const wasActive = statusRef.current === 'running' || statusRef.current === 'paused';
    if (wasActive) {
      const written = Math.max(0, liveWordsRef.current - sprintStartWordsRef.current);
      persistFocusSprint({
        completed: false,
        wordsWritten: written,
        remainingSeconds: remainingSecondsRef.current,
        startedAtUtc: sprintStartedAtUtcRef.current,
      });
    }
    completingRef.current = false;
    setStatus('idle');
    setEndTimeMs(null);
    const total = durationMinutes * 60;
    setRemainingSeconds(total);
    remainingSecondsRef.current = total;
    setSprintWordsWritten(0);
    setSprintStartWords(0);
    setSprintStartedAtUtc(null);
    sprintStartedAtUtcRef.current = null;
  }, [durationMinutes, persistFocusSprint]);

  const updateLiveWords = useCallback((liveWords: number) => {
    liveWordsRef.current = liveWords;
    if (status === 'running' || status === 'paused') {
      setSprintWordsWritten(Math.max(0, liveWords - sprintStartWordsRef.current));
    }
  }, [status]);

  const currentTrack = playlist[currentTrackIndex] ?? playlist[0];

  const value = useMemo<StudioSessionValue>(() => ({
    activeWorldId,
    activeStoryId,
    activeStoryTitle,
    activeChapterId,
    setStoryLocation,
    setActiveChapter,

    musicStoryId,
    playlist,
    currentTrackIndex,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isLooping,
    isShuffled,
    currentTrack,
    loadStoryPlaylist,
    play,
    pause,
    togglePlay,
    nextTrack,
    prevTrack,
    seek,
    setVolume,
    toggleMute,
    toggleLoop,
    toggleShuffle,
    selectTrack,
    playTrackFromStory,

    mode,
    durationMinutes,
    status,
    endTimeMs,
    remainingSeconds,
    chimeEnabled,
    chimePreset,
    sprintStartWords,
    sprintWordsWritten,
    setSprintMode,
    setDurationMinutes,
    setChimeEnabled,
    setChimePreset,
    previewChime,
    startSprint,
    pauseSprint,
    resumeSprint,
    resetSprint,
    updateLiveWords,

    showToast,
  }), [
    activeWorldId, activeStoryId, activeStoryTitle, activeChapterId,
    setStoryLocation, setActiveChapter,
    musicStoryId, playlist, currentTrackIndex, isPlaying, currentTime, duration, volume, isMuted, isLooping, isShuffled,
    currentTrack, loadStoryPlaylist, play, pause, togglePlay, nextTrack, prevTrack, seek,
    setVolume, toggleMute, toggleLoop, toggleShuffle, selectTrack, playTrackFromStory,
    mode, durationMinutes, status, endTimeMs, remainingSeconds, chimeEnabled, chimePreset,
    sprintStartWords, sprintWordsWritten, setSprintMode, setDurationMinutes, setChimeEnabled,
    setChimePreset, previewChime, startSprint, pauseSprint, resumeSprint, resetSprint, updateLiveWords, showToast,
  ]);

  return <StudioSessionContext.Provider value={value}>
    <audio ref={audioRef} preload="none"/>
    {children}
    {toast && <p className={'studio-session-toast' + (toast.tone === 'error' ? ' is-error' : '')}
      role={toast.tone === 'error' ? 'alert' : 'status'}>{toast.text}</p>}
  </StudioSessionContext.Provider>;
}
