import { expect, it } from 'vitest';
import { sortStamps } from '../../geometry';
import { cityArtId, cityStamps } from './cityStamps';
import { isoSnap, localAnchorToWorld, snapTile, stampFrame, tileAnchors, tileOverlap, tileStep, variationGroup } from './cityTiles';

const wall = (x: number, y: number, extra = {}) => ({ id: crypto.randomUUID(), assetId: cityArtId('wall-straight'), x, y, scale: 1, rotation: 0, ...extra });

it('locks size for architecture, roads and hedges but lets foliage and world stamps vary', () => {
  expect(variationGroup(cityArtId('grand-castle'))).toBe('built');
  expect(variationGroup(cityArtId('road-cobble-straight'))).toBe('built');
  expect(variationGroup(cityArtId('hedge-straight'))).toBe('built');
  expect(variationGroup(cityArtId('oak-tree'))).toBe('organic');
  expect(variationGroup('pine')).toBe('organic');
});

it('snaps to the 30°/150° isometric lattice', () => {
  const p = isoSnap({ x: 101, y: 47 });
  expect(isoSnap(p)).toEqual(p);
  expect(Math.hypot(p.x - 101, p.y - 47)).toBeLessThan(16);
});

it('joins a dragged wall end-to-end with its neighbour inside the threshold', () => {
  const placed = wall(300, 300);
  const step = tileStep(placed)!;
  const { stamp, guide } = snapTile(wall(300 + step.x + 5, 300 + step.y - 4), [placed], 12);
  expect(stamp.x).toBeCloseTo(300 + step.x);
  expect(stamp.y).toBeCloseTo(300 + step.y);
  expect(guide).toBeDefined();
  // Too far: falls back to the grid instead.
  expect(snapTile(wall(300 + step.x + 40, 300 + step.y), [placed], 12).guide).toBeUndefined();
});

it('mirrors tile anchors around the stamp centre when flipped', () => {
  const [a] = tileAnchors(wall(200, 200));
  const [b] = tileAnchors(wall(200, 200, { flipX: true }));
  expect(b.x - 200).toBeCloseTo(200 - a.x);
  expect(b.y).toBeCloseTo(a.y);
  expect(stampFrame({ assetId: cityArtId('wall-straight'), scale: 1, aspect: 2 }).height)
    .toBeCloseTo(2 * stampFrame({ assetId: cityArtId('wall-straight'), scale: 1 }).height);
});

it('lets a manual z tier override y-sorting while ground pieces stay underneath', () => {
  const front = { assetId: cityArtId('temple'), y: 500, scale: 1 };
  const back = { assetId: cityArtId('tavern-inn'), y: 100, scale: 1, z: 1 };
  const road = { assetId: cityArtId('road-cobble-straight'), y: 900, scale: 1, z: 9 };
  expect(sortStamps([back, front, road])).toEqual([road, front, back]);
});

it('reads snap anchors from the stamp definitions and overlaps joined ends', () => {
  for (const file of ['wall-straight', 'wall-corner', 'hedge-straight', 'hedge-corner'])
    expect(cityStamps.get(cityArtId(file))?.snapAnchors).toHaveLength(2);
  const placed = wall(300, 300);
  const [, end] = tileAnchors(placed);
  const { stamp, guide } = snapTile(wall(300 + tileStep(placed)!.x + 6, 300 + tileStep(placed)!.y), [placed], 18);
  const [start] = tileAnchors(stamp);
  expect(guide).toEqual(end);
  // The dragged wall's open end pushes 4px past the neighbour's end, along the wall.
  expect(Math.hypot(start.x - end.x, start.y - end.y)).toBeCloseTo(tileOverlap);
});

it('maps normalized anchors through flip, scale, rotation and offset', () => {
  const t = { x: 100, y: 50, scaleX: -1, scaleY: 2, rotation: 90, offsetX: 10, offsetY: 20, width: 20, height: 40 };
  // Local (0,-20) → flipped (0,-40 after scaleY) → rotated 90° → (40, 0).
  const p = localAnchorToWorld({ x: .5, y: 0 }, t);
  expect(p.x).toBeCloseTo(140);
  expect(p.y).toBeCloseTo(50);
});
