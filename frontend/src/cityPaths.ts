import { cityPalettes } from './data/stamps/cityPalettes';
import { cityCanalKind, cityDirtKind, cityRiverKind, cityRoadKind } from './model';
import { themeKey, type ThemeId } from './themes';

/** The four close-up city path presets, in the order the path tool lists them. */
export const cityPathPresets = [
  { kind: cityRoadKind, name: 'جاده سنگ‌فرش', width: 24 },
  { kind: cityDirtKind, name: 'کوچه خاکی', width: 12 },
  { kind: cityRiverKind, name: 'رودخانه شهری', width: 28 },
  { kind: cityCanalKind, name: 'کانال سنگی', width: 20 },
] as const;
export const cityPathWidth = { min: 4, max: 48 } as const;
export const defaultCityPathWidth = (kind: string) => cityPathPresets.find(preset => preset.kind === kind)?.width ?? 24;

/** Per-style colours that are not already in the stamp palettes. */
const tones: Record<ThemeId, { shoulder: string; dirt: string; bank: string; embankment: string; water: string }> = {
  // اطلس کلاسیک
  classic: { shoulder: '#9c8456', dirt: '#c4a068', bank: '#8f7a52', embankment: '#a79d88', water: '#5d8f94' },
  // پوست قدیمی
  parchment: { shoulder: '#a88b5d', dirt: '#c29f6d', bank: '#9c8560', embankment: '#b5a687', water: '#7b8c9b' },
  // جوهر و کاغذ
  ink: { shoulder: '#a3a3a3', dirt: '#cfcfcf', bank: '#9c9c9c', embankment: '#b8b8b8', water: '#dadada' },
  // فانتزی تاریک
  dark: { shoulder: '#3a332f', dirt: '#5b4b3c', bank: '#2f2b2e', embankment: '#454c63', water: '#1f2547' },
};

/** One stroke of a layered path, drawn bottom to top along the same spline. */
export type PathStroke = {
  /** Added to the path's own width. */
  extra: number; color: string; opacity: number; dash?: number[]; dashOffset?: number;
  /** Soft blurred edge (shadow radius) so the stroke fades into the parchment. */
  feather?: number;
  /** Strokes with the hand-drawn tile for the map style; `color` is the fallback until the tile has loaded. */
  pattern?: 'cobblestone' | 'dirt' | 'water';
};

export function cityPathStrokes(kind: string, themeId: unknown): PathStroke[] {
  const style = themeKey(themeId), palette = cityPalettes[style], tone = tones[style];
  switch (kind) {
    case cityDirtKind: return [
      { extra: 8, color: tone.shoulder, opacity: .3, feather: 6 },
      { extra: 0, color: tone.dirt, opacity: 1, pattern: 'dirt' },
    ];
    case cityRiverKind: case cityCanalKind: {
      const canal = kind === cityCanalKind;
      return [
        { extra: 12, color: canal ? tone.embankment : tone.bank, opacity: canal ? 1 : .5 },
        { extra: 4, color: palette.INK, opacity: canal ? .85 : .7 },
        { extra: 0, color: tone.water, opacity: 1, pattern: 'water' },
      ];
    }
    default: return [
      { extra: 12, color: tone.shoulder, opacity: .3 },
      { extra: 4, color: palette.INK, opacity: .9 },
      { extra: 0, color: palette.STONE, opacity: 1, pattern: 'cobblestone' },
    ];
  }
}

/** Ramer–Douglas–Peucker: drop points closer than `tolerance` to the line through their neighbours. */
export function simplifyPoints(points: readonly number[], tolerance: number): number[] {
  const count = points.length / 2;
  if (count <= 2) return points.slice();
  const keep = new Uint8Array(count);
  keep[0] = keep[count - 1] = 1;
  const stack: [number, number][] = [[0, count - 1]];
  while (stack.length) {
    const [first, last] = stack.pop()!;
    const ax = points[first * 2], ay = points[first * 2 + 1], dx = points[last * 2] - ax, dy = points[last * 2 + 1] - ay;
    const length = Math.hypot(dx, dy);
    let worst = -1, distance = 0;
    for (let i = first + 1; i < last; i++) {
      const px = points[i * 2] - ax, py = points[i * 2 + 1] - ay;
      const d = length ? Math.abs(px * dy - py * dx) / length : Math.hypot(px, py);
      if (d > distance) { distance = d; worst = i; }
    }
    if (worst >= 0 && distance > tolerance) {
      keep[worst] = 1;
      stack.push([first, worst], [worst, last]);
    }
  }
  return Array.from(keep).flatMap((kept, i) => kept ? [points[i * 2], points[i * 2 + 1]] : []);
}
