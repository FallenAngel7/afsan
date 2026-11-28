import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.fn();
vi.mock('./account', () => ({ api: (...args: unknown[]) => api(...args) }));
const { avatarStudio, saveWorldArtStyle } = await import('./avatarStudio');
const { onWorldUpdated } = await import('./worlds');

beforeEach(() => api.mockReset());

describe('avatarStudio client', () => {
  it('drafts a prompt with chips and refinement', async () => {
    api.mockResolvedValueOnce({ prompt: 'p', chips: {} });
    const chips = { ageBuild: 'a', faceHair: 'b', clothing: 'c', moodLighting: 'd', background: 'e' };
    await avatarStudio.draftPrompt('w', 'c', { providerId: 'openai', refinementInstruction: 'پیرترش کن', currentChips: chips });
    const [path, init] = api.mock.calls[0];
    expect(path).toBe('/worlds/w/characters/c/avatar/draft-prompt');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ providerId: 'openai', refinementInstruction: 'پیرترش کن', currentChips: chips });
  });

  it('activates with the character version and removes by id', async () => {
    api.mockResolvedValue({});
    await avatarStudio.activate('w', 'c', 'a1', 'v9');
    expect(api.mock.calls[0][0]).toBe('/worlds/w/characters/c/avatar/history/a1/activate');
    expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ version: 'v9' });
    await avatarStudio.remove('w', 'c', 'a1');
    expect(api.mock.calls[1][0]).toBe('/worlds/w/characters/c/avatar/history/a1');
    expect(api.mock.calls[1][1].method).toBe('DELETE');
  });

  it('uploads the cropped portrait as multipart without a JSON content type', async () => {
    api.mockResolvedValueOnce({ avatar: {} });
    await avatarStudio.uploadCropped('w', 'c', new Blob(['x'], { type: 'image/jpeg' }), 'dark_fantasy', 'زرهی');
    const [path, init] = api.mock.calls[0];
    expect(path).toBe('/worlds/w/characters/c/avatar/history');
    expect(init.body).toBeInstanceOf(FormData);
    expect(init.body.get('style')).toBe('dark_fantasy');
    expect(init.headers).toBeUndefined();
  });

  it('saves the world default style (empty string clears) and notifies the workspace', async () => {
    const world = { id: 'w', name: 'جهان', version: 'v1' };
    api.mockResolvedValueOnce({ ...world, version: 'v2', defaultArtStyle: null });
    const heard: unknown[] = [];
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('CustomEvent', class extends Event {
      detail: unknown;
      constructor(type: string, init?: { detail?: unknown }) { super(type); this.detail = init?.detail; }
    });
    const stop = onWorldUpdated(updated => heard.push(updated));
    try {
      const saved = await saveWorldArtStyle(world, null);
      expect(JSON.parse(api.mock.calls[0][1].body)).toEqual({ name: 'جهان', version: 'v1', defaultArtStyle: '' });
      expect(api.mock.calls[0][1].method).toBe('PUT');
      expect(saved.version).toBe('v2');
      expect(heard).toHaveLength(1);
    } finally {
      stop();
      vi.unstubAllGlobals();
    }
  });
});
