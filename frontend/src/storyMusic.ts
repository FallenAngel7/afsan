import { api, useAccount } from './account';

export type MusicTrack = {
  id: string;
  title: string;
  artist?: string | null;
  fileUrl: string;
  contentType: string;
  durationSeconds?: number | null;
  fileSizeBytes: number;
  createdAtUtc: string;
  orderIndex?: number;
  version: string;
};

export type WritingToday = {
  date: string;
  wordsAdded: number;
  totalWordCount: number;
};

export type WritingSprintPayload = {
  storyId?: string;
  chapterId?: string;
  startedAtUtc: string;
  endedAtUtc: string;
  focusMinutes: number;
  targetMinutes: number;
  wordsWritten: number;
  completed: boolean;
};

export type WritingSprintResult = {
  id: string;
  todayFocusMinutes: number;
  todaySprintsCompleted: number;
};

export type WritingHeatmap = {
  days: { date: string; wordsAdded: number; focusMinutes: number; sprintsCompleted: number }[];
  summary: {
    totalWords: number;
    totalFocusMinutes: number;
    totalSprints: number;
    currentStreakDays: number;
    longestStreakDays: number;
    activeDaysCount: number;
  };
};

export const MAX_MUSIC_BYTES = 50 * 1024 * 1024;

const musicPath = (world: string) => `/worlds/${world}/music`;
const storyMusicPath = (world: string, storyId: string) => `/worlds/${world}/stories/${storyId}/music`;

export function listWorldMusic(world: string, signal?: AbortSignal) {
  return api<MusicTrack[]>(musicPath(world), { signal });
}

export function listStoryMusic(world: string, storyId: string, signal?: AbortSignal) {
  return api<MusicTrack[]>(storyMusicPath(world, storyId), { signal });
}

export function setStoryMusic(world: string, storyId: string, trackIds: string[]) {
  return api<void>(storyMusicPath(world, storyId), {
    method: 'PUT',
    body: JSON.stringify({ trackIds }),
  });
}

export function deleteWorldMusic(world: string, trackId: string) {
  return api<void>(`${musicPath(world)}/${trackId}`, { method: 'DELETE' });
}

export function fetchWritingToday(world: string, signal?: AbortSignal) {
  return api<WritingToday>(`/worlds/${world}/writing-today`, { signal });
}

export function createWritingSprint(world: string, body: WritingSprintPayload) {
  return api<WritingSprintResult>(`/worlds/${world}/writing-sprints`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function fetchWritingHeatmap(world: string, days = 365, signal?: AbortSignal) {
  const query = days === 365 ? '' : `?days=${days}`;
  return api<WritingHeatmap>(`/worlds/${world}/writing-heatmap${query}`, { signal });
}

export function uploadWorldMusic(
  world: string,
  file: File,
  options: {
    title?: string;
    artist?: string;
    durationSeconds?: number;
    storyId?: string;
    onProgress?: (ratio: number) => void;
  } = {},
) {
  const form = new FormData();
  form.append('audio', file);
  if (options.title) form.append('title', options.title);
  if (options.artist) form.append('artist', options.artist);
  if (options.durationSeconds != null) form.append('durationSeconds', String(options.durationSeconds));
  if (options.storyId) form.append('storyId', options.storyId);

  const token = useAccount.getState().token;
  return new Promise<MusicTrack>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api${musicPath(world)}`);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = event => {
      if (!options.onProgress || !event.lengthComputable) return;
      options.onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as MusicTrack);
        } catch {
          reject(new Error('پاسخ بارگذاری نامعتبر بود.'));
        }
        return;
      }
      if (xhr.status === 401) {
        useAccount.getState().logout();
        reject(new Error('ورود نامعتبر یا منقضی است؛ دوباره وارد شوید.'));
        return;
      }
      let message = 'بارگذاری قطعه ناموفق بود.';
      try {
        message = (JSON.parse(xhr.responseText) as { message?: string }).message ?? message;
      } catch { /* keep default */ }
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error('بارگذاری قطعه ناموفق بود.'));
    xhr.send(form);
  });
}

export async function fetchTrackBlobUrl(world: string, trackId: string, signal?: AbortSignal) {
  const token = useAccount.getState().token;
  const response = await fetch(`/api${musicPath(world)}/${trackId}/file`, {
    signal,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    if (response.status === 401) {
      useAccount.getState().logout();
      throw new Error('ورود نامعتبر یا منقضی است؛ دوباره وارد شوید.');
    }
    throw new Error('دریافت فایل صوتی ناموفق بود.');
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}
