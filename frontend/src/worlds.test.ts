import { describe, expect, it } from 'vitest';
import { matchWorldEntries, featurePosition, type PlaceSummary } from './worlds';
import { blankMap } from './EditorControls';

describe('world encyclopedia', () => {
  it('finds names and aliases across Persian and Arabic letter variants', () => {
    const places: PlaceSummary[] = [
      { id: 'harbor', name: 'بندر سپید', aliases: ['كَيان'], kind: 'settlement' },
      { id: 'plain', name: 'دشت سبز', aliases: [], kind: 'region' },
    ];
    expect(matchWorldEntries(places, 'کیان')).toEqual([places[0]]);
    expect(matchWorldEntries(places, 'بندر   سپید')).toEqual([places[0]]);
    expect(matchWorldEntries(places, 'نام دیگر')).toEqual([]);
  });

  it('resolves a region by stable ID and uses its moved label when present', () => {
    const scene = blankMap('نقشه', 1200, 720, false);
    const region = { id: 'region', points: [3, 3, 12, 3, 6, 15], name: 'ناحیه', color: '#333333', opacity: 1 };
    const target = { kind: 'regions', id: 'region' } as const;
    expect(featurePosition(scene, target)).toBeNull();
    expect(featurePosition({ ...scene, regions: [region] }, target)).toEqual({ x: 7, y: 7 });
    expect(featurePosition({ ...scene, regions: [{ ...region, name: 'نام تازه', label: { x: 40, y: 50 } }] }, target))
      .toEqual({ x: 40, y: 50 });
  });
});
