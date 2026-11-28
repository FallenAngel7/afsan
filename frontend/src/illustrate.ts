import { useAccount } from './account';

export type IllustrationProvider = 'openai' | 'gemini' | 'grok';
export type IllustrationStyle = 'storybook' | 'atlas' | 'painted' | 'treasure' | 'chronicle';
export type ProviderOption = { id: IllustrationProvider; nameFa: string; ready: boolean };
export type IllustrationStatus = { dailyLimit: number; providers: ProviderOption[] };
export type IllustrationOptions = IllustrationStatus & { usedToday: number };
export type IllustrationRecord = {
  id: string; provider: IllustrationProvider; style: IllustrationStyle;
  width: number; height: number; createdAt: string; contentType: string;
};
export type IllustrationResult = IllustrationRecord & { imageBase64: string };
export type IllustrationSelection = { id: string; label: string; contentType: string };

const selectionKey = (ownerId: string, mapId: string) => 'afsan.active-illustration.v1:' + ownerId + ':' + mapId;

export function selectedIllustration(ownerId: string, mapId: string): IllustrationSelection | null {
  try {
    const raw = localStorage.getItem(selectionKey(ownerId, mapId));
    if (!raw) return null;
    const selection = JSON.parse(raw) as Partial<IllustrationSelection>;
    return typeof selection?.id === 'string' && typeof selection.label === 'string' && typeof selection.contentType === 'string'
      ? { id: selection.id, label: selection.label, contentType: selection.contentType } : null;
  } catch { return null; }
}

export function rememberIllustration(ownerId: string, mapId: string, { id, label, contentType }: IllustrationSelection) {
  try { localStorage.setItem(selectionKey(ownerId, mapId), JSON.stringify({ id, label, contentType })); }
  catch { /* The preview remains available in this tab. */ }
}

export function forgetIllustration(ownerId: string, mapId: string) {
  try { localStorage.removeItem(selectionKey(ownerId, mapId)); }
  catch { /* Returning to the map still works with storage disabled. */ }
}

export class IllustrationRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export const illustrationStyles: { id: IllustrationStyle; name: string; sample: string; blurb: string }[] = [
  { id: 'storybook', name: 'قصهٔ شب', sample: '/samples/1.jpg', blurb: 'آسمان پرستاره، قلعه و رنگ داستان' },
  { id: 'atlas', name: 'اطلس نام‌دار', sample: '/samples/2.jpg', blurb: 'نام‌ها، قطب‌نما و رنگ اقلیم‌ها' },
  { id: 'painted', name: 'قارهٔ نقاشی', sample: '/samples/3.jpg', blurb: 'نقش‌برجسته با قاب زینتی' },
  { id: 'treasure', name: 'گنج‌نامه', sample: '/samples/4.jpg', blurb: 'پوست کهنه و مرکب نقشهٔ گنج' },
  { id: 'chronicle', name: 'تواریخ کهن', sample: '/samples/5.webp', blurb: 'طومار کلاسیک با دریا و نام‌ها' },
];

export function illustrationFileName(title: string, contentType: string) {
  const clean = title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim().slice(0, 80) || 'afsan-map';
  return clean + (contentType === 'image/jpeg' ? '.jpg' : '.png');
}

export function illustrationObjectUrl(base64: string, contentType: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return URL.createObjectURL(new Blob([bytes], { type: contentType || 'image/png' }));
}

async function fail(response: Response) {
  if (response.status === 401) {
    useAccount.getState().logout();
    throw new Error('ورود نامعتبر یا منقضی است؛ دوباره وارد شوید.');
  }
  let message = response.status === 429
    ? 'ساخت نگاره زیاد تکرار شده است؛ کمی بعد دوباره تلاش کنید.'
    : 'درخواست ناموفق بود.';
  try { message = (await response.json()).message ?? message; } catch { /* The status is enough. */ }
  throw new IllustrationRequestError(message, response.status);
}

function authorized() {
  const token = useAccount.getState().token;
  if (!token) throw new Error('برای ساخت نگاره وارد شوید.');
  return { Authorization: `Bearer ${token}` };
}

export async function fetchIllustrationStatus() {
  const response = await fetch('/api/illustrations/status');
  if (!response.ok) {
    let message = 'سرویس نگاره در دسترس نیست.';
    try { message = (await response.json()).message ?? message; } catch { /* Status text is enough. */ }
    throw new Error(message);
  }
  return response.json() as Promise<IllustrationStatus>;
}

export async function fetchIllustrationOptions() {
  const response = await fetch('/api/illustrations/options', { headers: authorized() });
  if (!response.ok) await fail(response);
  return response.json() as Promise<IllustrationOptions>;
}

export async function fetchIllustrations(mapId: string) {
  const response = await fetch('/api/maps/' + mapId + '/illustrations', { headers: authorized() });
  if (!response.ok) await fail(response);
  return response.json() as Promise<IllustrationRecord[]>;
}

export async function createIllustration(mapId: string, image: Blob, provider: IllustrationProvider, style: IllustrationStyle) {
  const body = new FormData();
  body.set('provider', provider);
  body.set('style', style);
  body.set('image', image, 'map.png');
  const response = await fetch('/api/maps/' + mapId + '/illustrations', { method: 'POST', headers: authorized(), body });
  if (!response.ok) await fail(response);
  return response.json() as Promise<IllustrationResult>;
}

export async function fetchIllustrationFile(id: string, signal?: AbortSignal) {
  const token = useAccount.getState().token;
  const response = await fetch('/api/illustrations/' + id + '/file', { headers: authorized(), signal });
  if (response.status === 401 && useAccount.getState().token !== token)
    throw new IllustrationRequestError('نشست تغییر کرده است.', response.status);
  if (!response.ok) await fail(response);
  return response.blob();
}

export async function deleteIllustration(id: string) {
  const response = await fetch('/api/illustrations/' + id, { method: 'DELETE', headers: authorized() });
  if (!response.ok) await fail(response);
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
