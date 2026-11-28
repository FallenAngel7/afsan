import { expect, it, vi } from 'vitest';
import { forgetIllustration, illustrationFileName, rememberIllustration, selectedIllustration } from './illustrate';

it('builds a safe download name from the map title', () => {
  expect(illustrationFileName('سرزمین: شمال/شرق', 'image/png')).toBe('سرزمین- شمال-شرق.png');
  expect(illustrationFileName('   ', 'image/jpeg')).toBe('afsan-map.jpg');
  expect(illustrationFileName('a'.repeat(120), 'image/webp')).toBe('a'.repeat(80) + '.png');
});

it('remembers a selected image separately for each owner and map', () => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    setItem: (key: string, value: string) => storage.set(key, value),
    getItem: (key: string) => storage.get(key) ?? null,
    removeItem: (key: string) => storage.delete(key),
  });
  try {
    const chosen = { id: 'illustration', label: 'اطلس', contentType: 'image/png' };
    rememberIllustration('owner', 'map-a', chosen);
    expect(selectedIllustration('owner', 'map-a')).toEqual(chosen);
    expect(selectedIllustration('owner', 'map-b')).toBeNull();
    expect(selectedIllustration('another-user', 'map-a')).toBeNull();
    forgetIllustration('owner', 'map-a');
    expect(selectedIllustration('owner', 'map-a')).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});
