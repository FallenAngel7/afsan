import { expect, it } from 'vitest';
import { cityPathPresets, cityPathStrokes, simplifyPoints } from './cityPaths';
import { cityCanalKind, cityDirtKind, cityRiverKind, cityRoadKind, isCityPath } from './model';

it('offers four city presets, each a textured stroke stack that follows the map style', () => {
  expect(cityPathPresets.map(preset => preset.name)).toEqual(['جاده سنگ‌فرش', 'کوچه خاکی', 'رودخانه شهری', 'کانال سنگی']);
  expect(cityPathPresets.every(preset => isCityPath(preset.kind))).toBe(true);
  const road = cityPathStrokes(cityRoadKind, 'classic');
  expect(road.map(stroke => stroke.extra)).toEqual([12, 4, 0]);
  expect(road[2].pattern).toBe('cobblestone');
  const dirt = cityPathStrokes(cityDirtKind, 'classic');
  expect(dirt.map(stroke => stroke.extra)).toEqual([8, 0]);
  expect(dirt[0].feather).toBeGreaterThan(0);
  expect(dirt[1].pattern).toBe('dirt');
  for (const kind of [cityRiverKind, cityCanalKind]) {
    const water = cityPathStrokes(kind, 'classic');
    expect(water.map(stroke => stroke.extra)).toEqual([12, 4, 0]);
    expect(water[2].pattern).toBe('water');
  }
  const waterFill = (theme: string) => cityPathStrokes(cityRiverKind, theme)[2].color;
  expect(new Set(['classic', 'parchment', 'ink', 'dark'].map(waterFill)).size).toBe(4);
});

it('simplifies a freehand stroke but keeps its ends and corners', () => {
  const wobbly = Array.from({ length: 50 }, (_, i) => [i * 4, Math.sin(i) * .6]).flat();
  const corner = [...wobbly, 200, 50, 200, 100];
  const simple = simplifyPoints(corner, 2);
  expect(simple.slice(0, 2)).toEqual([0, 0]);
  expect(simple.slice(-2)).toEqual([200, 100]);
  expect(simple.length).toBeLessThan(12);
});
