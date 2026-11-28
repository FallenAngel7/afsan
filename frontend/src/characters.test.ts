import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.fn();
vi.mock('./account', () => ({ api: (...args: unknown[]) => api(...args) }));

const { cachedDossier, createQuickCharacter, getCharacterDossier, invalidateDossier, patchCharacterQuickNote } = await import('./characters');

const dossier = (id: string) => ({ id, name: id, version: 'v1' });

describe('dossier cache', () => {
  beforeEach(() => { api.mockReset(); invalidateDossier(); });

  it('stores a fetched dossier per character and chapter', async () => {
    api.mockResolvedValueOnce(dossier('a'));
    await getCharacterDossier('w', 'a', 'c1');
    expect(cachedDossier('a', 'c1')?.id).toBe('a');
    expect(cachedDossier('a', 'c2')).toBeUndefined();
    expect(cachedDossier('a')).toBeUndefined();
  });

  it('does not cache an aborted fetch', async () => {
    const controller = new AbortController();
    api.mockImplementationOnce(async () => { controller.abort(); return dossier('a'); });
    await getCharacterDossier('w', 'a', 'c1', controller.signal);
    expect(cachedDossier('a', 'c1')).toBeUndefined();
  });

  it('invalidates one character across chapters, or everything', async () => {
    api.mockResolvedValue(dossier('a'));
    await getCharacterDossier('w', 'a', 'c1');
    await getCharacterDossier('w', 'a', null);
    api.mockResolvedValue(dossier('b'));
    await getCharacterDossier('w', 'b', 'c1');
    invalidateDossier('a');
    expect(cachedDossier('a', 'c1')).toBeUndefined();
    expect(cachedDossier('a')).toBeUndefined();
    expect(cachedDossier('b', 'c1')).toBeDefined();
    invalidateDossier();
    expect(cachedDossier('b', 'c1')).toBeUndefined();
  });
});

describe('quick character calls', () => {
  beforeEach(() => api.mockReset());

  it('creates with a trimmed name, optional subtitle and tier, and returns the lite shape', async () => {
    api.mockResolvedValueOnce({ id: 'new' });
    const created = await createQuickCharacter('w', { name: '  نیلا ', subtitle: ' ', tier: 'Minor' });
    const [path, init] = api.mock.calls[0];
    expect(path).toBe('/worlds/w/characters');
    expect(JSON.parse(init.body)).toEqual({ name: 'نیلا', tier: 'Minor' });
    expect(created).toMatchObject({ id: 'new', name: 'نیلا', subtitle: null, status: 'Alive' });
  });

  it('patches the quick-note endpoint with the version', async () => {
    api.mockResolvedValueOnce({ version: 'v2', continuityNote: 'x', status: 'Alive' });
    await patchCharacterQuickNote('w', 'a', { version: 'v1', continuityNote: 'x' });
    const [path, init] = api.mock.calls[0];
    expect(path).toBe('/worlds/w/characters/a/quick-note');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body)).toEqual({ version: 'v1', continuityNote: 'x' });
  });
});
