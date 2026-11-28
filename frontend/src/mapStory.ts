import { api } from './account';
import type { EntityType } from './connectedLore';

export type StrokeStyle = 'solid' | 'dashed' | 'dotted';

export type MapRoutePoint = {
  x: number; y: number; placeId?: string | null; label?: string | null; sortOrder?: number | null;
};

export type OverlayPlace = {
  id: string; name: string; summary?: string | null; avatarUrl?: string | null;
  x: number; y: number;
  characters: { id: string; name: string; avatarUrl?: string | null }[];
  eventCount: number; chapterCount: number;
};

export type OverlayRoute = {
  id: string; title: string; entityType?: EntityType | null; entityId?: string | null;
  storyId?: string | null; color: string; strokeStyle: StrokeStyle;
  startSortOrder?: number | null; endSortOrder?: number | null; notes?: string | null;
  points: MapRoutePoint[]; entityName?: string | null; entityAvatarUrl?: string | null;
};

export type OverlayStoryPin = {
  id: string; pinType: 5 | 6; targetId: string; x: number; y: number; color?: string | null;
  title: string; summary?: string | null; era?: string | null; dateLabel?: string | null;
  sortOrder: number; category?: string | null; status?: string | null; storyId?: string | null;
};

export type TimelineMeta = {
  minSortOrder: number; maxSortOrder: number;
  eras: string[]; stories: { id: string; title: string }[];
};

export type StoryOverlay = {
  places: OverlayPlace[];
  routes: OverlayRoute[];
  storyPins: OverlayStoryPin[];
  timelineMeta: TimelineMeta;
};

export type RouteWrite = {
  title: string; entityType?: EntityType | null; entityId?: string | null; storyId?: string | null;
  color: string; strokeStyle: StrokeStyle; startSortOrder?: number | null; endSortOrder?: number | null;
  points: MapRoutePoint[]; notes?: string | null;
};

export type PinWrite = {
  pinType: 5 | 6; targetId: string; x: number; y: number; color?: string | null;
};

export type StoryLayerKey = 'places' | 'routes' | 'events' | 'chapters';

export const storyOverlayPath = (worldId: string, mapId: string) =>
  `/worlds/${worldId}/maps/${mapId}/story-overlay`;
export const mapRoutesPath = (worldId: string, mapId: string, routeId?: string) =>
  `/worlds/${worldId}/maps/${mapId}/routes` + (routeId ? `/${routeId}` : '');
export const storyPinsPath = (worldId: string, mapId: string, pinId?: string) =>
  `/worlds/${worldId}/maps/${mapId}/story-pins` + (pinId ? `/${pinId}` : '');

export function fetchStoryOverlay(worldId: string, mapId: string, signal?: AbortSignal) {
  return api<StoryOverlay>(storyOverlayPath(worldId, mapId), { signal });
}

export function createMapRoute(worldId: string, mapId: string, body: RouteWrite) {
  return api<{ id: string }>(mapRoutesPath(worldId, mapId), { method: 'POST', body: JSON.stringify(body) });
}

export function updateMapRoute(worldId: string, mapId: string, routeId: string, body: RouteWrite) {
  return api<{ id: string }>(mapRoutesPath(worldId, mapId, routeId), { method: 'PUT', body: JSON.stringify(body) });
}

export function deleteMapRoute(worldId: string, mapId: string, routeId: string) {
  return api<void>(mapRoutesPath(worldId, mapId, routeId), { method: 'DELETE' });
}

export function createStoryPin(worldId: string, mapId: string, body: PinWrite) {
  return api<{ id: string }>(storyPinsPath(worldId, mapId), { method: 'POST', body: JSON.stringify(body) });
}

export function updateStoryPin(worldId: string, mapId: string, pinId: string, body: PinWrite) {
  return api<{ id: string }>(storyPinsPath(worldId, mapId, pinId), { method: 'PUT', body: JSON.stringify(body) });
}

export function deleteStoryPin(worldId: string, mapId: string, pinId: string) {
  return api<void>(storyPinsPath(worldId, mapId, pinId), { method: 'DELETE' });
}

export function routeDash(style: StrokeStyle, scale = 1): number[] | undefined {
  if (style === 'dashed') return [14 / scale, 10 / scale];
  if (style === 'dotted') return [3 / scale, 8 / scale];
  return undefined;
}

export function routeActiveAt(route: OverlayRoute, cursor: number | null) {
  if (cursor == null) return true;
  const start = route.startSortOrder;
  const end = route.endSortOrder;
  if (start == null && end == null) return true;
  if (start != null && end != null) return cursor >= start && cursor <= end;
  if (start != null) return cursor >= start;
  return cursor <= end!;
}

export function pinActiveAt(pin: OverlayStoryPin, cursor: number | null) {
  if (cursor == null) return true;
  return Math.abs(pin.sortOrder - cursor) <= Math.max(0.5, Math.abs(cursor) * 0.02 + 0.25);
}

export async function resolveMapWorldId(mapId: string) {
  const map = await api<{ worldId?: string | null }>(`/maps/${mapId}`);
  return map.worldId ?? null;
}
