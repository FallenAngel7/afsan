import { api } from './account';
import type { CastLastSeen, CastRole, CastSource } from './chapterArcs';
import type { EntityType } from './connectedLore';
import type { CharacterArcValue } from './CharacterArc';
import type { CharacterStatus, CharacterTier, CharacterVoice } from './characterRosterData';

export type CharacterLite = {
  id: string;
  name: string;
  aliases: string[];
  avatarUrl?: string | null;
  shortBio?: string | null;
  subtitle?: string | null;
  status?: CharacterStatus;
};

type CharacterListRow = { id: string; name: string; aliases?: string[] | null; summary?: string | null;
  subtitle?: string | null; avatarUrl?: string | null; status?: CharacterStatus };

export async function listCharacters(world: string, signal?: AbortSignal): Promise<CharacterLite[]> {
  const rows = await api<CharacterListRow[]>('/worlds/' + world + '/characters', { signal });
  return (rows ?? []).map(row => ({
    id: row.id, name: row.name, aliases: row.aliases ?? [], avatarUrl: row.avatarUrl,
    shortBio: row.summary, subtitle: row.subtitle, status: row.status,
  }));
}

/** Creates a minimal character (name, role/subtitle, tier) from the story studio and returns its lite shape. */
export async function createQuickCharacter(world: string, input: { name: string; subtitle?: string; tier: CharacterTier }) {
  const name = input.name.trim();
  const subtitle = input.subtitle?.trim() || undefined;
  const created = await api<{ id: string }>('/worlds/' + world + '/characters', {
    method: 'POST',
    body: JSON.stringify({ name, subtitle, tier: input.tier }),
  });
  return { id: created.id, name, aliases: [], subtitle: subtitle ?? null, status: 'Alive' } satisfies CharacterLite;
}

export type QuickNoteResult = { version: string; continuityNote?: string | null; status: CharacterStatus };

/** Partial update from the Codex: `continuityNote` ("" clears) and/or `status`. Needs the dossier's `version`. */
export function patchCharacterQuickNote(world: string, characterId: string,
  body: { version: string; continuityNote?: string; status?: CharacterStatus }) {
  return api<QuickNoteResult>('/worlds/' + world + '/characters/' + characterId + '/quick-note', {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export type DossierRelation = {
  relationId: string;
  targetId: string;
  targetName: string;
  targetType: EntityType;
  targetParentId?: string | null;
  targetAvatarUrl?: string | null;
  targetSubtitle?: string | null;
  relationLabel: string;
  relationType: string;
  isBidirectional: boolean;
  direction: 'in' | 'out' | 'both';
};

export type DossierAppearance = {
  storyId: string;
  storyTitle: string;
  chapterId: string;
  chapterTitle: string;
  orderIndex: number;
  role: CastRole;
};

export type CharacterDossier = {
  id: string;
  name: string;
  aliases: string[];
  avatarUrl?: string | null;
  roleOrTitle?: string | null;
  shortBio?: string | null;
  fullDescription?: string | null;
  attributes: { key: string; value: string }[];
  home?: { id: string; name: string } | null;
  factions: { id: string; name: string; avatarUrl?: string | null; role: string }[];
  relations: DossierRelation[];
  version: string;
  status: CharacterStatus;
  tier: CharacterTier;
  continuityNote?: string | null;
  characterArc?: CharacterArcValue | null;
  voice?: CharacterVoice | null;
  publicMask?: string | null;
  hiddenTruth?: string | null;
  relationToPov?: {
    povId: string; povName: string; povAvatarUrl?: string | null;
    labels: { relationLabel: string; direction: 'in' | 'out' | 'both' }[];
  } | null;
  currentChapterArc?: { role: CastRole; emotionalState?: string | null; arcNote?: string | null; source: CastSource;
    version: string } | null;
  lastSeen?: (CastLastSeen & { role?: CastRole }) | null;
  appearances: DossierAppearance[];
  appearanceCount: number;
};

const dossierCache = new Map<string, CharacterDossier>();
const dossierKey = (characterId: string, chapterId?: string | null) => characterId + ':' + (chapterId ?? '');

/** Last dossier fetched for this character/chapter, shared by the hover pill and the Codex. */
export function cachedDossier(characterId: string, chapterId?: string | null) {
  return dossierCache.get(dossierKey(characterId, chapterId));
}

/** Drops cached dossiers (one character, or all) after an edit so the next read is fresh. */
export function invalidateDossier(characterId?: string) {
  if (!characterId) { dossierCache.clear(); return; }
  for (const key of [...dossierCache.keys()]) if (key.startsWith(characterId + ':')) dossierCache.delete(key);
}

export async function getCharacterDossier(world: string, characterId: string, chapterId?: string | null, signal?: AbortSignal) {
  const query = chapterId ? '?chapterId=' + encodeURIComponent(chapterId) : '';
  const row = await api<CharacterDossier>('/worlds/' + world + '/characters/' + characterId + '/dossier' + query, { signal });
  if (!signal?.aborted) dossierCache.set(dossierKey(characterId, chapterId), row);
  return row;
}

export function faDigits(value: number) {
  return value.toLocaleString('fa-IR');
}
