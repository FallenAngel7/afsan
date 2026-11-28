import type { JSONContent } from '@tiptap/react';
import type { LoreAttribute } from './connectedLore';
import {
  completenessChecklist, traitsSet,
  type CharacterTraits, type CharacterVoice, type CompletenessKey, type CompletenessTier,
} from './characterRosterData';
import type { CharacterArcValue } from './CharacterArc';

export type CharacterEditSnapshot = {
  hasAvatar: boolean;
  subtitle: string;
  summary: string;
  content: JSONContent;
  hasHome: boolean;
  factionCount: number;
  attributes: LoreAttribute[];
  voice: CharacterVoice;
  traits: CharacterTraits;
  arc: CharacterArcValue | null;
  publicMask: string;
  hiddenTruth: string;
  appearanceCount: number;
};

const storyWords = 30;
const filled = (value?: string | null) => Boolean(value?.trim());

function documentText(node: JSONContent | undefined): string {
  if (!node) return '';
  if (typeof node.text === 'string') return node.text;
  return (node.content ?? []).map(documentText).join(' ');
}

export const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Client-side mirror of CharacterCompleteness.cs so the editor can show progress before saving. */
export function liveCompleteness(input: CharacterEditSnapshot) {
  const arcPillars = (['ghost', 'lie', 'want', 'truth', 'need'] as const)
    .filter(key => filled(input.arc?.[key])).length;
  const done: Record<CompletenessKey, boolean> = {
    avatar: input.hasAvatar,
    subtitle: filled(input.subtitle),
    summary: filled(input.summary),
    story: wordCount(documentText(input.content)) >= storyWords,
    home: input.hasHome,
    faction: input.factionCount > 0,
    attributes: input.attributes.filter(item => filled(item.key) && filled(item.value)).length >= 3,
    voice: filled(input.voice.tone) || Boolean(input.voice.catchphrases?.length),
    traits: traitsSet(input.traits) >= 3,
    arc: Boolean(input.arc?.arcType) && arcPillars >= 3,
    mask: filled(input.publicMask) || filled(input.hiddenTruth),
    appearance: input.appearanceCount > 0,
  };
  const score = completenessChecklist.reduce((sum, item) => sum + (done[item.key] ? item.weight : 0), 0);
  const tier: CompletenessTier = score < 40 ? 'Sketch' : score < 70 ? 'FleshedOut' : score < 90 ? 'Living' : 'Complete';
  return { score, tier, done, arcPillars };
}
