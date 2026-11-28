import { describe, expect, it } from 'vitest';
import { dashboardPath, editorPath, parseRoute, worldPath, worldsPath } from './routes';

const worldId = '1a3794ef-b4f7-4f54-a1b5-90ed8bea6da2';
const characterId = '22305ccb-c25c-4bf7-9270-551b86c18db5';

describe('application routes', () => {
  it('distinguishes the editor, world library, management and overview', () => {
    expect(parseRoute('/')).toEqual({ kind: 'worlds' });
    expect(parseRoute(worldsPath)).toEqual({ kind: 'worlds' });
    expect(parseRoute('/worlds/')).toEqual({ kind: 'worlds' });
    expect(parseRoute(editorPath)).toEqual({ kind: 'editor' });
    expect(parseRoute('/editor/')).toEqual({ kind: 'editor' });
    expect(parseRoute(worldPath(worldId))).toMatchObject({ kind: 'manage', worldId, tab: 'maps' });
    expect(parseRoute(dashboardPath(worldId))).toEqual({ kind: 'dashboard', worldId });
  });

  it('opens a dashboard link in the right management tab and ignores unknown query values', () => {
    expect(parseRoute(worldPath(worldId, 'characters', characterId))).toEqual({
      kind: 'manage', worldId, tab: 'characters', entry: characterId, type: undefined,
    });
    expect(parseRoute(worldPath(worldId) + '?tab=unknown&entry=bad'))
      .toEqual({ kind: 'manage', worldId, tab: 'maps', entry: undefined, type: undefined });
    expect(parseRoute('/worlds/not-a-world/dashboard')).toEqual({ kind: 'missing' });
  });

  it('preserves a direct link to a relationship board', () => {
    expect(parseRoute(worldPath(worldId, 'boards', characterId))).toEqual({
      kind: 'manage', worldId, tab: 'boards', entry: characterId, type: undefined,
    });
  });

  it('opens timeline and story studio tabs', () => {
    expect(parseRoute(worldPath(worldId, 'events', characterId))).toEqual({
      kind: 'manage', worldId, tab: 'events', entry: characterId, type: undefined,
    });
    expect(parseRoute(worldPath(worldId, 'stories', characterId))).toEqual({
      kind: 'manage', worldId, tab: 'stories', entry: characterId, type: undefined,
    });
  });

  it('opens custom entity tabs with type query', () => {
    expect(parseRoute(worldPath(worldId, 'customs', characterId, worldId))).toEqual({
      kind: 'manage', worldId, tab: 'customs', entry: characterId, type: worldId,
    });
  });
});
