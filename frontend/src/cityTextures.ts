import { useEffect, useSyncExternalStore } from 'react';
import { themeKey, type ThemeId } from './themes';

/** The four hand-drawn 256×256 tiles in `public/textures/city/`. */
export type CityTextureId = 'cobblestone' | 'dirt' | 'water' | 'grass';
const textureIds: readonly CityTextureId[] = ['cobblestone', 'dirt', 'water', 'grass'];
const files: Record<CityTextureId, string> = {
  cobblestone: 'cobblestone-tile.png', dirt: 'dirt-tile.png', water: 'water-tile.png', grass: 'grass-tile.png',
};
/** Matches the 2.5D buildings: a 256px tile covers ~90 map units. */
export const textureScale = .35;

/**
 * Per-style grading. Every tile is multiplied by a tone (white leaves it untouched); ink also drops all colour first.
 * Built once for every style up front, so switching the map style only swaps which cached canvas is used.
 */
const grading: Record<ThemeId, { desaturate?: boolean; tone: Record<CityTextureId, string> }> = {
  // اطلس کلاسیک
  classic: { tone: { cobblestone: '#f6eedb', dirt: '#ffffff', water: '#d4ecea', grass: '#eaf3da' } },
  // پوست قدیمی
  parchment: { tone: { cobblestone: '#f1dfb8', dirt: '#ead3a6', water: '#c9d4dc', grass: '#e8e2b6' } },
  // جوهر و کاغذ
  ink: { desaturate: true, tone: { cobblestone: '#ffffff', dirt: '#e6e6e6', water: '#f4f4f4', grass: '#dedede' } },
  // فانتزی تاریک
  dark: { tone: { cobblestone: '#7d7890', dirt: '#74645a', water: '#4d5794', grass: '#587462' } },
};

const images = new Map<CityTextureId, HTMLImageElement>();
const graded = new Map<string, HTMLCanvasElement>();
const listeners = new Set<() => void>();
let version = 0;
let loading: Promise<void> | undefined;

function load(id: CityTextureId) {
  return new Promise<void>(resolve => {
    const image = new Image();
    image.onload = () => { images.set(id, image); resolve(); };
    // A missing tile leaves the flat colour fallback in place instead of breaking the map.
    image.onerror = () => resolve();
    image.src = `${import.meta.env.BASE_URL}textures/city/${files[id]}`;
  });
}

function grade(image: HTMLImageElement, style: ThemeId, id: CityTextureId) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  if (grading[style].desaturate) {
    context.globalCompositeOperation = 'saturation';
    context.fillStyle = '#808080';
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.globalCompositeOperation = 'multiply';
  context.fillStyle = grading[style].tone[id];
  context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Loads the tiles and caches a graded offscreen canvas per texture and map style. Safe to call repeatedly. */
export function preloadCityTextures(): Promise<void> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return Promise.resolve();
  return loading ??= Promise.all(textureIds.map(load)).then(() => {
    for (const style of Object.keys(grading) as ThemeId[]) for (const id of textureIds) {
      const image = images.get(id);
      if (image) graded.set(`${style}:${id}`, grade(image, style, id));
    }
    version++;
    listeners.forEach(listener => listener());
  });
}

/** The cached tile for a map style, or undefined while it is still loading (callers fall back to a flat colour). */
export const cityTexture = (id: CityTextureId, themeId: unknown) => graded.get(`${themeKey(themeId)}:${id}`);

/** A repeating pattern for `context`, scaled by `textureScale` so stones and ripples match the buildings. */
export function texturePattern(context: CanvasRenderingContext2D, tile: HTMLCanvasElement): CanvasPattern | null {
  const pattern = context.createPattern(tile, 'repeat');
  if (pattern && typeof DOMMatrix !== 'undefined') pattern.setTransform(new DOMMatrix().scale(textureScale));
  return pattern;
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
/** Starts loading on first use and re-renders the caller once the tiles are ready. Returns a version for memo/key deps. */
export function useCityTextures() {
  useEffect(() => { void preloadCityTextures(); }, []);
  return useSyncExternalStore(subscribe, () => version, () => 0);
}
