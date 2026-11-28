import { api } from './account';
import type { chapterStatuses } from './timeline';

export type CastRole = 'pov' | 'present' | 'mentioned';
export type CastSource = 'auto' | 'ai' | 'manual';

export type CastLastSeen = {
  chapterId: string;
  chapterTitle: string;
  orderIndex: number;
  emotionalState?: string | null;
  arcNote?: string | null;
};

export type ChapterCastMember = {
  characterId: string;
  name: string;
  avatarUrl?: string | null;
  shortBio?: string | null;
  role: CastRole;
  emotionalState?: string | null;
  arcNote?: string | null;
  source: CastSource;
  version: string;
  lastSeen?: CastLastSeen | null;
};

export type SceneRelation = {
  fromCharacterId: string;
  toCharacterId: string;
  fromName: string;
  toName: string;
  label: string;
};

export type ChapterCastResponse = {
  cast: ChapterCastMember[];
  sceneRelations: SceneRelation[];
};

export type CastUpsertInput = {
  role?: CastRole;
  emotionalState?: string | null;
  arcNote?: string | null;
  version?: string;
};

export type CastUpsertResult = {
  characterId: string;
  role: CastRole;
  emotionalState?: string | null;
  arcNote?: string | null;
  source: CastSource;
  version: string;
};

export type StoryArcChapter = {
  id: string;
  orderIndex: number;
  title: string;
  status: keyof typeof chapterStatuses;
};

export type StoryArcCell = {
  chapterId: string;
  role?: CastRole | null;
  emotionalState?: string | null;
  arcNote?: string | null;
};

export type StoryArcCharacter = {
  characterId: string;
  name: string;
  avatarUrl?: string | null;
  appearanceCount: number;
  chaptersSinceLastAppearance: number;
  chapters: StoryArcCell[];
};

export type StoryCharacterArcsResponse = {
  chapters: StoryArcChapter[];
  characters: StoryArcCharacter[];
};

const castPath = (world: string, chapter: string, characterId?: string) =>
  '/worlds/' + world + '/chapters/' + chapter + '/cast' + (characterId ? '/' + characterId : '');

const storyArcsPath = (world: string, story: string) =>
  '/worlds/' + world + '/stories/' + story + '/character-arcs';

export function getChapterCast(world: string, chapter: string, signal?: AbortSignal) {
  return api<ChapterCastResponse>(castPath(world, chapter), { signal });
}

export function upsertCastMember(world: string, chapter: string, characterId: string, body: CastUpsertInput) {
  return api<CastUpsertResult>(castPath(world, chapter, characterId), {
    method: 'PUT',
    body: JSON.stringify(body),
  });
}

export function removeCastMember(world: string, chapter: string, characterId: string) {
  return api(castPath(world, chapter, characterId), { method: 'DELETE' });
}

export function getStoryCharacterArcs(world: string, story: string, signal?: AbortSignal) {
  return api<StoryCharacterArcsResponse>(storyArcsPath(world, story), { signal });
}

export const castRoleLabels: Record<CastRole, string> = {
  pov: 'راوی',
  present: 'حاضر',
  mentioned: 'نام‌برده',
};
