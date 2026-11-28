import { api } from './account';
import type { JSONContent } from '@tiptap/react';
import type { WorldView } from './worlds';

export type EntityType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type EntityRef = { id: string; type: EntityType; parentId?: string | null };
export type EntityResult = EntityRef & {
  name: string; subtitle?: string | null; avatarUrl?: string | null;
  customTypeName?: string | null; icon?: string | null;
};
export type EntityRelation = {
  id: string; source: EntityResult; target: EntityResult; relationType: string; label: string; isBidirectional: boolean; notes: string;
  stylePreset?: string | null; color?: string | null; startSortOrder?: number | null; endSortOrder?: number | null;
};
export type LoreAppearance = {
  kind: 'event' | 'chapter'; id: string; title: string; storyId?: string | null;
  dateLabel?: string | null; status?: string | null; era?: string | null;
};
export type LoreAttribute = { key: string; value: string };
export type LoreProfile = {
  summary?: string | null;
  avatarUrl?: string | null;
  contentJson?: JSONContent | null;
  attributesJson?: LoreAttribute[] | null;
  relations?: EntityRelation[];
  mentionedIn?: { source: EntityResult; snippet: string }[];
  appearances?: LoreAppearance[];
};
export type LoreDraft = { contentJson: JSONContent; attributesJson: LoreAttribute[] };
export type OpenEntity = (entity: EntityRef) => void;

export const relationTypes = [
  ['related', 'مرتبط با'], ['ally', 'هم‌پیمان'], ['rival', 'رقیب'],
  ['located', 'در این مکان'], ['custom', 'سفارشی'],
] as const;

export const entityTypes: Record<EntityType, { label: string; tab: WorldView }> = {
  1: { label: 'مکان', tab: 'places' },
  2: { label: 'شخصیت', tab: 'characters' },
  3: { label: 'گروه', tab: 'factions' },
  4: { label: 'نقشه', tab: 'maps' },
  5: { label: 'رویداد', tab: 'events' },
  6: { label: 'فصل', tab: 'stories' },
  7: { label: 'داستان', tab: 'stories' },
  8: { label: 'سفارشی', tab: 'customs' },
  9: { label: 'تخته روابط', tab: 'boards' },
};

export function entityPath(world: string, entity: EntityRef) {
  return '/worlds/' + world + '/entities/' + entity.type + '/' + entity.id;
}

export function searchEntities(world: string, query: string, signal?: AbortSignal, types?: string) {
  const params = new URLSearchParams({ q: query });
  if (types) params.set('types', types);
  return api<EntityResult[]>('/worlds/' + world + '/entities/search?' + params, { signal });
}

export function loreDocument(entry?: LoreProfile & { notes?: string }): JSONContent {
  if (entry?.contentJson) return entry.contentJson;
  return { type: 'doc', content: (entry?.notes ?? '').split(/\r?\n/).map(line => ({
    type: 'paragraph', ...(line ? { content: [{ type: 'text', text: line }] } : {}),
  })) };
}
