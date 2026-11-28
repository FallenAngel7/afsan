import { api } from './account';
import { notifyWorldUpdated, type World } from './worlds';
import type { ArtStyle } from './chapterArt';

export type AvatarChips = {
  ageBuild: string; faceHair: string; clothing: string; moodLighting: string; background: string;
};
export type AvatarHistoryItem = {
  id: string; url: string; prompt?: string | null; style?: string | null; label?: string | null;
  source: 'generated' | 'uploaded' | 'cropped'; createdAt: string; isActive: boolean;
};
export type DraftResult = { prompt: string; chips: AvatarChips; defaultArtStyle?: string | null };

export const emptyChips: AvatarChips = { ageBuild: '', faceHair: '', clothing: '', moodLighting: '', background: '' };
export const chipFields: { key: keyof AvatarChips; label: string }[] = [
  { key: 'ageBuild', label: 'سن و ساختار بدن' },
  { key: 'faceHair', label: 'چهره و مو' },
  { key: 'clothing', label: 'لباس' },
  { key: 'moodLighting', label: 'حال‌وهوا و نور' },
  { key: 'background', label: 'پس‌زمینه' },
];

export const avatarStyles: { id: ArtStyle; label: string; blurb: string }[] = [
  { id: 'hand_painted_fantasy', label: 'نقاشی دستی فانتزی', blurb: 'ضربه‌های قلم‌مو و رنگ‌های گرم' },
  { id: 'cel_shaded_anime', label: 'انیمهٔ سل‌شید دوبعدی', blurb: 'خط‌های تمیز و رنگ تخت' },
  { id: 'dark_fantasy', label: 'جوهر تیره و گوتیک', blurb: 'تضاد شدید و سایه‌های سنگین' },
  { id: 'cinematic_concept', label: 'کانسپت‌آرت سینمایی', blurb: 'نور نمایشی و واقع‌گرایی نقاشانه' },
  { id: 'ink_watercolor', label: 'آبرنگ کتاب قصه', blurb: 'لکه‌های نرم آبرنگ و جوهر' },
];

const base = (world: string, character: string) => `/worlds/${world}/characters/${character}/avatar`;

function write<T>(path: string, body: unknown, signal?: AbortSignal, method = 'POST') {
  return api<T>(path, { method, body: JSON.stringify(body), signal });
}

export const avatarStudio = {
  history: (world: string, character: string, signal?: AbortSignal) =>
    api<AvatarHistoryItem[]>(base(world, character) + '/history', { signal }),
  draftPrompt: (world: string, character: string, body: {
    providerId?: string; refinementInstruction?: string; currentChips?: AvatarChips;
  }, signal?: AbortSignal) => write<DraftResult>(base(world, character) + '/draft-prompt', body, signal),
  generate: (world: string, character: string, body: {
    providerId?: string; prompt: string; style: string; label?: string;
  }, signal?: AbortSignal) =>
    write<{ avatar: AvatarHistoryItem }>(base(world, character) + '/generate', body, signal),
  uploadCropped: (world: string, character: string, image: Blob, style?: string | null, label?: string) => {
    const body = new FormData();
    body.append('image', image, 'portrait.jpg');
    if (style) body.append('style', style);
    if (label) body.append('label', label);
    return api<{ avatar: AvatarHistoryItem }>(base(world, character) + '/history', { method: 'POST', body });
  },
  activate: (world: string, character: string, avatarId: string, version: string) =>
    write<{ avatarUrl: string; version: string }>(
      base(world, character) + '/history/' + avatarId + '/activate', { version }),
  remove: (world: string, character: string, avatarId: string) =>
    api<void>(base(world, character) + '/history/' + avatarId, { method: 'DELETE' }),
};

/** Saves (or clears) the world-wide default art style and tells the workspace about the new version. */
export async function saveWorldArtStyle(world: World, style: string | null) {
  const saved = await api<World>('/worlds/' + world.id, {
    method: 'PUT',
    body: JSON.stringify({ name: world.name, version: world.version, defaultArtStyle: style ?? '' }),
  });
  notifyWorldUpdated({ ...world, ...saved });
  return { ...world, ...saved };
}
