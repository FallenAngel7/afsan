import { api, useAccount, type SavedMap } from './account';
import type { MapDocument } from './model';
import { useEditor, type Selection } from './store';
import { parseTemplate } from './template';
import type { LoreDraft, LoreProfile } from './connectedLore';
import { normalizeSearch } from './characterMatcher';

export const placeKinds = {
  settlement: 'آبادی',
  region: 'ناحیه',
  landmark: 'نشانهٔ جغرافیایی',
  other: 'سایر',
} as const;
export type PlaceKind = keyof typeof placeKinds;
export type FeatureTarget = { kind: 'labels' | 'stamps' | 'regions'; id: string };
export type FeatureLink = FeatureTarget & { mapId: string };
export type WorldCounts = Record<Exclude<WorldView, 'boards' | 'events' | 'stories' | 'customs'>, number>;
export type World = {
  id: string; name: string; version: string; counts?: WorldCounts; defaultArtStyle?: string | null;
  isArchived?: boolean; canDelete?: boolean;
};

const worldUpdated = 'afsan:world-updated';
/** Lets deep UI (e.g. the avatar studio) refresh the workspace's world list after saving world settings. */
export function notifyWorldUpdated(world: World) {
  window.dispatchEvent(new CustomEvent<World>(worldUpdated, { detail: world }));
}
export function onWorldUpdated(listener: (world: World) => void) {
  const handler = (event: Event) => listener((event as CustomEvent<World>).detail);
  window.addEventListener(worldUpdated, handler);
  return () => window.removeEventListener(worldUpdated, handler);
}
export type PlaceSummary = { id: string; name: string; aliases: string[]; kind: PlaceKind; summary?: string | null; avatarUrl?: string | null };
export type NamedEntry = { id: string; name: string };
export type PlaceFields = Omit<PlaceSummary, 'id' | 'avatarUrl'> & LoreDraft;
export type PlaceLink = {
  id: string; mapId: string; mapTitle: string; kind: FeatureTarget['kind']; featureId: string; available: boolean;
};
export type Place = PlaceSummary & LoreProfile & {
  notes: string; version: string; links: PlaceLink[]; characters: NamedEntry[]; factions: NamedEntry[];
};
export type MapLink = { id: string; placeId: string; kind: FeatureTarget['kind']; featureId: string };
export type LoreKind = 'characters' | 'factions';
export type WorldView = 'maps' | 'places' | 'boards' | 'events' | 'stories' | 'customs' | LoreKind;
export type CustomEntityType = {
  id: string; name: string; singularName: string; icon: string; color: string; sortOrder: number;
  attributeSchemaJson?: { key: string; placeholder?: string }[] | null; entityCount?: number;
};
export type WorldLocation = {
  worldId: string; view: WorldView; placeId?: string; boardId?: string; eventId?: string;
  storyId?: string; chapterId?: string; customTypeId?: string; customEntityId?: string;
  loreIds?: Partial<Record<LoreKind, string>>;
};
export type PlaceOnMap = { worldId: string; placeId: string; name: string; mapId: string };
export const featureKinds = { labels: 'نوشته', stamps: 'مهر', regions: 'قلمرو' } as const;

export const placePath = (worldId: string, placeId?: string) =>
  '/worlds/' + worldId + '/places' + (placeId ? '/' + placeId : '');

export function linkPlace(worldId: string, placeId: string, feature: FeatureLink) {
  return api<void>(placePath(worldId, placeId) + '/links', {
    method: 'POST',
    body: JSON.stringify(feature),
  });
}

export function createWorldMap(worldId: string, scene: MapDocument) {
  return api<SavedMap>('/maps', {
    method: 'POST',
    body: JSON.stringify({
      worldId, title: scene.title, width: scene.width, height: scene.height, mapJson: JSON.stringify(scene),
    }),
  });
}

export async function placeMapMarker(destination: PlaceOnMap, id: string, point: { x: number; y: number }) {
  const account = useAccount.getState();
  const editor = useEditor.getState();
  if (account.mapId !== destination.mapId || JSON.stringify(editor.document) !== account.savedJson)
    throw new Error('ابتدا تغییرات نقشه را ذخیره کنید.');
  const saved = await api<SavedMap>(placePath(destination.worldId, destination.placeId) + '/markers', {
    method: 'POST',
    body: JSON.stringify({ mapId: destination.mapId, id, ...point, version: account.version }),
  });
  const current = useAccount.getState();
  const next = useEditor.getState();
  if (current.token !== account.token || current.mapId !== account.mapId || next.document !== editor.document)
    throw new Error('نقشه یا نشست تغییر کرده است. نقشه را دوباره باز کنید.');
  const scene = parseTemplate(JSON.parse(saved.mapJson!));
  next.commit(doc => Object.assign(doc, scene));
  useAccount.setState({ version: saved.version, savedJson: JSON.stringify(useEditor.getState().document) });
}

export function isFeatureTarget(selection: Selection | null): selection is FeatureTarget {
  return selection?.kind === 'labels' || selection?.kind === 'stamps' || selection?.kind === 'regions';
}

export function mapFeature(scene: MapDocument, target: FeatureTarget) {
  return scene[target.kind]?.find(feature => feature?.id === target.id);
}

export function featurePosition(scene: MapDocument, target: FeatureTarget) {
  const feature = mapFeature(scene, target);
  if (!feature) return null;
  if ('x' in feature && 'y' in feature) {
    return Number.isFinite(feature.x) && Number.isFinite(feature.y) ? { x: feature.x, y: feature.y } : null;
  }
  if (!('points' in feature)) return null;
  if (feature.label) return feature.label;
  let x = 0;
  let y = 0;
  for (let index = 0; index < feature.points.length; index += 2) {
    x += feature.points[index];
    y += feature.points[index + 1];
  }
  const count = feature.points.length / 2;
  return count && Number.isFinite(x) && Number.isFinite(y) ? { x: x / count, y: y / count } : null;
}


export function matchWorldEntries<T extends { name: string; aliases: string[] }>(entries: T[], query: string) {
  const search = normalizeSearch(query);
  if (!search) return entries;
  return entries.filter(entry => [entry.name, ...entry.aliases]
    .some(name => normalizeSearch(name).includes(search)));
}

export async function assignMap(map: SavedMap, worldId: string | null) {
  const token = useAccount.getState().token;
  const result = await api<SavedMap>('/maps/' + map.id + '/world', {
    method: 'PUT',
    body: JSON.stringify({ worldId, version: map.version }),
  });
  const account = useAccount.getState();
  if (account.token === token && account.mapId === map.id && account.version === map.version)
    useAccount.setState({ version: result.version });
  return result;
}
