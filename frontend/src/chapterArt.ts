import { api } from './account';

export type ArtStyle =
  | 'hand_painted_fantasy'
  | 'dark_fantasy'
  | 'ink_watercolor'
  | 'cel_shaded_anime'
  | 'cinematic_concept';

export type AspectRatio = '16:9' | '3:4' | '1:1';

export type SceneIdea = {
  id: string;
  title: string;
  sceneDescription: string;
  mood: string;
  focalSubject: string;
};

export type ChapterImage = {
  id: string;
  chapterId: string;
  worldId: string;
  imageUrl: string;
  promptUsed: string;
  style: string;
  aspectRatio: AspectRatio;
  isCover: boolean;
  createdAtUtc: string;
};

export const artStyles: { id: ArtStyle; label: string; blurb: string }[] = [
  { id: 'hand_painted_fantasy', label: 'نقاشی فانتزی', blurb: 'رنگ روغن و بافت دستی' },
  { id: 'dark_fantasy', label: 'فانتزی تاریک', blurb: 'سایه، مه و تضاد دراماتیک' },
  { id: 'ink_watercolor', label: 'آبرنگ و جوهر', blurb: 'خطوط مرکبی با شست‌وشوی نرم' },
  { id: 'cel_shaded_anime', label: 'انیمه سل‌شید', blurb: 'رنگ تخت و خطوط واضح' },
  { id: 'cinematic_concept', label: 'کانسپت سینمایی', blurb: 'نورپردازی فیلمی و عمق میدان' },
];

export const aspectRatios: { id: AspectRatio; label: string }[] = [
  { id: '16:9', label: '۱۶:۹ بنر' },
  { id: '3:4', label: '۳:۴ کاور' },
  { id: '1:1', label: '۱:۱ مربع' },
];

const imagesPath = (world: string, chapter: string) =>
  `/worlds/${world}/chapters/${chapter}/images`;

function write<T>(path: string, body: unknown, signal?: AbortSignal, method = 'POST') {
  return api<T>(path, { method, body: JSON.stringify(body), signal });
}

export const chapterArt = {
  list: (world: string, chapter: string, signal?: AbortSignal) =>
    api<ChapterImage[]>(imagesPath(world, chapter), { signal }),
  suggestIdeas: (world: string, chapter: string, providerId?: string, signal?: AbortSignal) =>
    write<SceneIdea[]>(imagesPath(world, chapter) + '/suggest-ideas', { providerId }, signal),
  craftPrompt: (world: string, chapter: string, body: {
    providerId?: string; ideaTitle: string; sceneDescription: string; artStyle: ArtStyle; aspectRatio: AspectRatio;
  }, signal?: AbortSignal) =>
    write<{ enhancedPrompt: string }>(imagesPath(world, chapter) + '/craft-prompt', body, signal),
  generate: (world: string, chapter: string, body: {
    providerId?: string; prompt: string; artStyle: ArtStyle; aspectRatio: AspectRatio; setAsCover?: boolean;
  }, signal?: AbortSignal) =>
    write<ChapterImage>(imagesPath(world, chapter) + '/generate', body, signal),
  setCover: (world: string, chapter: string, imageId: string, signal?: AbortSignal) =>
    write<ChapterImage>(imagesPath(world, chapter) + '/' + imageId + '/set-cover', {}, signal, 'PUT'),
  remove: (world: string, chapter: string, imageId: string, signal?: AbortSignal) =>
    api<void>(imagesPath(world, chapter) + '/' + imageId, { method: 'DELETE', signal }),
};
