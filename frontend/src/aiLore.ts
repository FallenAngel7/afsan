import { api } from './account';
import type { EntityRef, LoreAttribute } from './connectedLore';
import type { ChapterAiSummary, CharacterArcNote } from './timeline';

export type ChatThread = { id: string; title: string; updatedAt: string };
export type Citation = EntityRef & { name: string };
export type ChatMessage = {
  id: string; role: 'user' | 'assistant'; content: string; citedEntities: Citation[];
};
export type ContinuityIssue = {
  id: string; severity: 'high' | 'medium' | 'low';
  category: 'timeline' | 'relation' | 'character_state' | 'location' | 'other';
  status: 'open' | 'resolved' | 'dismissed'; quote?: string; explanation: string; suggestedFix?: string;
};
export type LoreType = 1 | 2 | 3 | 5 | 8;
export type DraftEntity = {
  draftId: string; type: LoreType; name: string; subtitle?: string | null; summary?: string | null;
  attributes?: LoreAttribute[] | null; customEntityTypeId?: string | null;
  existingMatchId?: string | null; existingMatchName?: string | null; reuseId?: string | null;
};
export type DraftRelation = {
  draftId: string; sourceDraftId: string; targetDraftId: string; sourceName: string; targetName: string;
  relationType: string; label: string; isBidirectional: boolean;
};
export type LoreProposals = { entities: DraftEntity[]; relations: DraftRelation[] };

const aiPath = (world: string) => '/worlds/' + world + '/ai';
const threadsPath = (world: string) => aiPath(world) + '/threads';
const threadPath = (world: string, thread: string) => threadsPath(world) + '/' + thread;
const chapterPath = (world: string, chapter: string) => '/worlds/' + world + '/chapters/' + chapter;

function write<T>(path: string, body: unknown, signal?: AbortSignal, method = 'POST') {
  return api<T>(path, { method, body: JSON.stringify(body), signal });
}

export const loreAi = {
  threads: (world: string, signal?: AbortSignal) => api<ChatThread[]>(threadsPath(world), { signal }),
  newThread: (world: string, signal?: AbortSignal) => write<ChatThread>(threadsPath(world), {}, signal),
  deleteThread: (world: string, thread: string, signal?: AbortSignal) =>
    api<void>(threadPath(world, thread), { method: 'DELETE', signal }),
  messages: (world: string, thread: string, signal?: AbortSignal) =>
    api<ChatMessage[]>(threadPath(world, thread) + '/messages', { signal }),
  send: (world: string, thread: string, content: string, providerId?: string, signal?: AbortSignal) =>
    write<{ userMessage: ChatMessage; assistantMessage: ChatMessage }>(
      threadPath(world, thread) + '/messages', { content, providerId }, signal),
  issues: (world: string, chapter: string, signal?: AbortSignal) =>
    api<ContinuityIssue[]>(chapterPath(world, chapter) + '/continuity-issues', { signal }),
  check: (world: string, chapter: string, version: string, providerId?: string, signal?: AbortSignal) =>
    write<ContinuityIssue[]>(chapterPath(world, chapter) + '/continuity-check', { version, providerId }, signal),
  updateIssue: (world: string, chapter: string, issue: string, status: 'resolved' | 'dismissed', signal?: AbortSignal) =>
    write<void>(chapterPath(world, chapter) + '/continuity-issues/' + issue, { status }, signal, 'PATCH'),
  extract: (world: string, chapter: string, text: string, providerId?: string, signal?: AbortSignal) =>
    write<LoreProposals>(aiPath(world) + '/extract-lore', { text, sourceChapterId: chapter, providerId }, signal),
  commit: (world: string, chapter: string, proposals: LoreProposals, signal?: AbortSignal) =>
    write<{ entities: (EntityRef & { draftId: string })[]; relationIds: string[] }>(
      aiPath(world) + '/extract-lore/commit', { ...proposals, sourceChapterId: chapter }, signal),
  getChapterAiSummary: async (world: string, chapter: string, signal?: AbortSignal) => {
    const data = await api<ChapterAiSummary | { summary: ChapterAiSummary | null; isStale?: boolean } | null>(
      chapterPath(world, chapter) + '/ai-summary', { signal });
    if (data == null) return null;
    if (typeof data === 'object' && 'summary' in data) return data.summary ?? null;
    return data;
  },
  generateChapterAiSummary: (world: string, chapter: string, providerId?: string, signal?: AbortSignal) =>
    write<ChapterAiSummary>(chapterPath(world, chapter) + '/ai-summary', { providerId }, signal),
  updateChapterAiSummary: (world: string, chapter: string, body: {
    logline: string; keyBeats: string[]; characterArcs: CharacterArcNote[]; openThreads: string[];
    toneAndPacing?: string | null; version: string; syncToChapterSummary?: boolean;
  }, signal?: AbortSignal) =>
    write<ChapterAiSummary>(chapterPath(world, chapter) + '/ai-summary', body, signal, 'PUT'),
};

export function aiError(error: unknown) {
  return error instanceof Error ? error.message : 'درخواست دستیار ناموفق بود.';
}
