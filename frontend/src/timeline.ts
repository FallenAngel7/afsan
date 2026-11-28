import { api } from './account';
import type { JSONContent } from '@tiptap/react';
import type { EntityResult, EntityType } from './connectedLore';

export const eventCategories = {
  battle: 'نبرد',
  political: 'سیاسی',
  personal: 'شخصی',
  myth: 'اسطوره',
  other: 'سایر',
} as const;
export type EventCategory = keyof typeof eventCategories;

export const storyStatuses = {
  draft: 'پیش‌نویس',
  in_progress: 'در حال نوشتن',
  completed: 'تمام‌شده',
} as const;

export const chapterStatuses = {
  outline: 'طرح',
  draft: 'پیش‌نویس',
  revised: 'بازنویسی',
  final: 'نهایی',
} as const;

export type EventParticipant = {
  entityType: EntityType; entityId: string; role?: string | null; entity?: EntityResult | null;
};

export type LinkedChapter = {
  id: string; storyId: string; title: string; orderIndex: number;
};

export type WorldEventSummary = {
  id: string; title: string; summary?: string | null; era?: string | null; dateLabel?: string | null;
  sortOrder: number; category?: EventCategory | null; color?: string | null;
  calendarEraId?: string | null; calendarYear?: number | null; calendarMonth?: number | null; calendarDay?: number | null;
  place?: EntityResult | null; participants: EventParticipant[];
  linkedChapters?: LinkedChapter[]; isMapPinned?: boolean; version: string;
};

export type WorldEventDetail = WorldEventSummary & {
  contentJson?: JSONContent | null; placeId?: string | null;
};

export type StorySummary = {
  id: string; title: string; synopsis?: string | null; coverUrl?: string | null;
  status: keyof typeof storyStatuses; chapterCount: number; wordCount: number; version: string;
};

export type ChapterSummary = {
  id: string; storyId: string; title: string; orderIndex: number; summary?: string | null;
  wordCount: number; status: keyof typeof chapterStatuses;
  coverImageUrl?: string | null;
  povCharacterId?: string | null; placeId?: string | null; timelineEventId?: string | null;
  pov?: EntityResult | null; place?: EntityResult | null; timelineEvent?: EntityResult | null;
  version: string;
};

export type ChapterDetail = ChapterSummary & { contentJson?: JSONContent | null };

export type CharacterArcNote = { name: string; change: string; emotionalState?: string | null };

export type ChapterAiSummary = {
  id: string; chapterId: string; worldId: string; logline: string;
  keyBeats: string[]; characterArcs: CharacterArcNote[]; openThreads: string[];
  toneAndPacing?: string | null; sourceWordCount: number; sourceContentHash: string;
  generatedAtUtc: string; updatedAtUtc: string; isStale: boolean; version: string;
};

export type StoryRecapChapter = {
  chapterId: string; orderIndex: number; title: string;
  status: keyof typeof chapterStatuses; wordCount: number;
  logline?: string | null; keyBeats: string[]; hasAiSummary: boolean; isStale: boolean;
};

export type ChronicleMilestone = {
  id: string; title: string; condition: string; unlocked: boolean; progress: number;
};

export type UnanchoredChapter = {
  id: string; storyId: string; storyTitle: string; title: string; orderIndex: number;
  summary?: string | null; status: string;
  povCharacterId?: string | null; placeId?: string | null; version: string;
};

export type TimelineStats = {
  totalEvents: number; structuredDateCount: number; structuredCoveragePct: number;
  eraCount: number; linkedChapters: number; totalChapters: number; mapPinnedEvents: number;
  undatedEventCount: number; hasCalendar: boolean; loreScore: number;
  rank: { id: string; title: string } | null;
  milestones: ChronicleMilestone[];
  unanchoredChapters: UnanchoredChapter[];
};

export const eventsPath = (world: string, id?: string) =>
  '/worlds/' + world + '/events' + (id ? '/' + id : '');
export const storiesPath = (world: string, id?: string) =>
  '/worlds/' + world + '/stories' + (id ? '/' + id : '');
export const chaptersPath = (world: string, story: string, id?: string) =>
  storiesPath(world, story) + '/chapters' + (id ? '/' + id : '');
export const timelineStatsPath = (world: string) => '/worlds/' + world + '/timeline/stats';

export function listEvents(world: string, filters: {
  era?: string; category?: string; placeId?: string; characterId?: string;
} = {}, signal?: AbortSignal) {
  const params = new URLSearchParams();
  if (filters.era) params.set('era', filters.era);
  if (filters.category) params.set('category', filters.category);
  if (filters.placeId) params.set('placeId', filters.placeId);
  if (filters.characterId) params.set('characterId', filters.characterId);
  const query = params.size ? '?' + params : '';
  return api<WorldEventSummary[]>(eventsPath(world) + query, { signal });
}

export function getEvent(world: string, id: string, signal?: AbortSignal) {
  return api<WorldEventDetail>(eventsPath(world, id), { signal });
}

export function reorderEvents(world: string, orderedIds: string[], signal?: AbortSignal) {
  return api<void>(eventsPath(world) + '/reorder', {
    method: 'PUT', body: JSON.stringify({ orderedIds }), signal,
  });
}

export function loadTimelineStats(world: string, signal?: AbortSignal) {
  return api<TimelineStats>(timelineStatsPath(world), { signal });
}

export function listStories(world: string, signal?: AbortSignal) {
  return api<StorySummary[]>(storiesPath(world), { signal });
}

export function listChapters(world: string, story: string, signal?: AbortSignal) {
  return api<ChapterSummary[]>(chaptersPath(world, story), { signal });
}

export function getChapter(world: string, story: string, id: string, signal?: AbortSignal) {
  return api<ChapterDetail>(chaptersPath(world, story, id), { signal });
}

export function updateChapterTimeline(world: string, story: string, chapter: UnanchoredChapter | ChapterSummary,
  timelineEventId: string | null, signal?: AbortSignal) {
  return api<{ version: string; wordCount: number }>(chaptersPath(world, story, chapter.id), {
    method: 'PUT',
    body: JSON.stringify({
      title: chapter.title,
      summary: chapter.summary ?? null,
      povCharacterId: chapter.povCharacterId ?? null,
      placeId: chapter.placeId ?? null,
      timelineEventId,
      status: chapter.status,
      version: chapter.version,
    }),
    signal,
  });
}

export function updateStory(world: string, id: string, body: {
  title: string; synopsis?: string | null; coverUrl?: string | null; status: keyof typeof storyStatuses; version: string;
}, signal?: AbortSignal) {
  return api<{ version: string }>(storiesPath(world, id), { method: 'PUT', body: JSON.stringify(body), signal });
}

export function deleteStory(world: string, id: string, version: string, signal?: AbortSignal) {
  return api<void>(storiesPath(world, id), { method: 'DELETE', headers: { 'If-Match': version }, signal });
}

export function getStoryRecap(world: string, story: string, signal?: AbortSignal) {
  return api<StoryRecapChapter[]>(storiesPath(world, story) + '/recap', { signal });
}

export function emptyDoc(): JSONContent {
  return { type: 'doc', content: [{ type: 'paragraph' }] };
}

export function countWords(doc: JSONContent | null | undefined) {
  const text = chapterText(doc).trim();
  return text ? text.split(/\s+/).length : 0;
}

export function chapterText(node: JSONContent | null | undefined): string {
  if (!node) return '';
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'entityMention') return '@' + (node.attrs?.label ?? '');
  if (node.type === 'hardBreak') return '\n';
  const text = (node.content ?? []).map(chapterText).join('');
  return node.type === 'paragraph' || node.type === 'heading' || node.type === 'codeBlock' ? text + '\n' : text;
}

export function isStructuredEvent(event: Pick<WorldEventSummary, 'calendarEraId'>) {
  return Boolean(event.calendarEraId);
}
