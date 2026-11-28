import type { MapDocument } from '../../model';
import { cityArtId, cityStampCatalog, cityStamps, type SnapAnchor } from './cityStamps';

type Stamp = MapDocument['stamps'][number];
export type Point = { x: number; y: number };

/** Size and ground anchor of a stamp node, exactly as the canvas draws it (before flip and rotation). */
export function stampFrame(stamp: Pick<Stamp, 'assetId' | 'scale' | 'aspect'>) {
  const city = cityStamps.get(stamp.assetId);
  const size = (city ? city.size : 48) * stamp.scale;
  const aspect = stamp.aspect ?? 1;
  // Illustrated bitmaps keep their aspect ratio (longest side = size) and sit on a ground anchor near the base.
  const art = city?.art;
  const fit = art ? size / Math.max(art.width, art.height) : 0;
  const width = art ? art.width * fit : size;
  const height = (art ? art.height * fit : size) * aspect;
  const offsetY = art ? height * .82 : (city ? size * .70 : 40 * stamp.scale) * aspect;
  return { width, height, offsetX: width / 2, offsetY };
}

/** Procedural city stamps bake their rotation into the drawing as a yaw; everything else rotates the node. */
export const stampNodeRotation = (stamp: Pick<Stamp, 'assetId' | 'rotation'>) => {
  const city = cityStamps.get(stamp.assetId);
  return city && !city.art ? 0 : stamp.rotation;
};

// Modular 2.5D tiles: pieces of one family join end to end. Their open ends are `snapAnchors` in cityStamps.ts.
type Family = 'wall' | 'hedge' | 'road' | 'fence' | 'field-wall';
const tiles: Record<string, Family> = {
  [cityArtId('wood-fence-straight')]: 'fence',
  [cityArtId('wood-fence-corner')]: 'fence',
  [cityArtId('farm-gate')]: 'fence',
  [cityArtId('mossy-stone-wall')]: 'field-wall',
  [cityArtId('wall-straight')]: 'wall',
  [cityArtId('wall-corner')]: 'wall',
  [cityArtId('hedge-straight')]: 'hedge',
  [cityArtId('hedge-corner')]: 'hedge',
  [cityArtId('road-cobble-straight')]: 'road',
  [cityArtId('alley-dirt')]: 'road',
  [cityArtId('road-cobble-curve')]: 'road',
  [cityArtId('road-cobble-cross')]: 'road',
};
export const tileFamily = (assetId: string): Family | undefined => tiles[assetId];
export const isModularTile = (assetId: string) => Object.hasOwn(tiles, assetId) && !!cityStamps.get(assetId)?.snapAnchors;
/** Joined tiles overlap by this much (world px at scale 1) along the joint so no seam shows. */
export const tileOverlap = 4;

/** The transform chain the canvas applies to a stamp's bitmap: image offset and size, then node scale, rotation and position. */
export type NodeTransform = { x: number; y: number; scaleX: number; scaleY: number; rotation: number; offsetX: number; offsetY: number; width: number; height: number };
export function stampTransform(stamp: Stamp): NodeTransform {
  const frame = stampFrame(stamp);
  return { x: stamp.x, y: stamp.y, scaleX: stamp.flipX ? -1 : 1, scaleY: 1, rotation: stampNodeRotation(stamp), ...frame };
}
/** World position of a normalized (0..1) point on a node's image. */
export function localAnchorToWorld(anchor: SnapAnchor, t: NodeTransform): Point {
  const x = (anchor.x * t.width - t.offsetX) * t.scaleX, y = (anchor.y * t.height - t.offsetY) * t.scaleY;
  const angle = t.rotation * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  return { x: t.x + x * cos - y * sin, y: t.y + x * sin + y * cos };
}

/** World positions of a tile's open ends, following its scale, stretch, flip and rotation. */
export function tileAnchors(stamp: Stamp): Point[] {
  const anchors = tiles[stamp.assetId] && cityStamps.get(stamp.assetId)?.snapAnchors;
  if (!anchors) return [];
  const transform = stampTransform(stamp);
  return anchors.map(anchor => localAnchorToWorld(anchor, transform));
}

/** Unit vector pointing out of a tile through one of its open ends. */
function outward(anchor: Point, all: readonly Point[]): Point {
  const cx = all.reduce((sum, p) => sum + p.x, 0) / all.length, cy = all.reduce((sum, p) => sum + p.y, 0) / all.length;
  const dx = anchor.x - cx, dy = anchor.y - cy, length = Math.hypot(dx, dy);
  return length ? { x: dx / length, y: dy / length } : { x: 0, y: 0 };
}

/** Offset that lays an identical copy of a tile end-to-end with the original, overlapping the joint slightly. */
export function tileStep(stamp: Stamp): Point | undefined {
  const all = tileAnchors(stamp);
  const [a, b] = all;
  if (!a || !b) return undefined;
  // The copy's first end meets the original's second end, then pushes past it into the original.
  const push = outward(a, all), overlap = tileOverlap * stamp.scale;
  return { x: b.x - a.x + push.x * overlap, y: b.y - a.y + push.y * overlap };
}

// Isometric step grid: lattice spanned by the 30° and 150° screen diagonals.
export const isoStep = 16;
const isoCos = Math.cos(Math.PI / 6), isoSin = .5;
export function isoSnap(point: Point, step = isoStep): Point {
  const u = point.x / (isoCos * step), v = -point.y / (isoSin * step);
  const a = Math.round((u + v) / 2), b = Math.round((v - u) / 2);
  return { x: (a - b) * isoCos * step, y: -(a + b) * isoSin * step };
}
/** Short 30°/150° grid segments around a point, for a faint guide under the cursor. */
export function isoGridLines(center: Point, radius: number, step = isoStep): number[][] {
  const lines: number[][] = [];
  const origin = isoSnap(center, step);
  const count = Math.ceil(radius / (step * isoSin)) + 1;
  for (const [dx, dy] of [[isoCos, -isoSin], [-isoCos, -isoSin]]) {
    // Neighbouring parallel lines are one lattice step apart along the other diagonal.
    const [nx, ny] = [-dx, dy];
    for (let k = -count; k <= count; k++) {
      const cx = origin.x + nx * step * k, cy = origin.y + ny * step * k;
      lines.push([cx - dx * radius, cy - dy * radius, cx + dx * radius, cy + dy * radius]);
    }
  }
  return lines;
}

export type TileSnap = { stamp: Stamp; guide?: Point };
/**
 * Snap a modular tile: when one of its open ends comes within `threshold` of a same-family neighbour's open end,
 * join the two ends (overlapping by `tileOverlap` so no seam shows); otherwise sit on the isometric grid.
 * Other stamps pass through untouched.
 */
export function snapTile(stamp: Stamp, placed: readonly Stamp[], threshold: number): TileSnap {
  const family = tileFamily(stamp.assetId);
  const mine = tileAnchors(stamp);
  if (!family || !mine.length) return { stamp };
  let best = threshold, result: TileSnap | undefined;
  for (const other of placed) {
    if (other.id === stamp.id || tileFamily(other.assetId) !== family) continue;
    for (const b of tileAnchors(other)) for (const a of mine) {
      const dx = b.x - a.x, dy = b.y - a.y, error = Math.hypot(dx, dy);
      if (error >= best) continue;
      const push = outward(a, mine), overlap = tileOverlap * stamp.scale;
      const x = stamp.x + dx + push.x * overlap, y = stamp.y + dy + push.y * overlap;
      if (Math.hypot(x - other.x, y - other.y) < 1) continue; // would sit on top of the neighbour
      best = error;
      result = { stamp: { ...stamp, x, y }, guide: b };
    }
  }
  return result ?? { stamp: { ...stamp, ...isoSnap(stamp) } };
}

// Size variation: foliage and world stamps vary by default; buildings, walls, roads and hedges stay exact.
const citySubject = new Map<string, string>(cityStampCatalog.map(([, id, , subject]) => [id, subject]));
export type VariationGroup = 'organic' | 'built';
// Village stamps that read as natural clutter rather than built pieces: size variation applies to them like foliage.
const organicVillageIds: ReadonlySet<string> = new Set(['haystacks', 'fruit-orchard'].map(cityArtId));
export function variationGroup(assetId: string): VariationGroup {
  if (!cityStamps.has(assetId)) return 'organic';
  if (organicVillageIds.has(assetId)) return 'organic';
  return !isModularTile(assetId) && citySubject.get(assetId) === 'city-foliage' ? 'organic' : 'built';
}
