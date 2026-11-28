import { themeKey, type ThemeId } from '../../themes';
import { cityArtUrl, cityStamps, drawCityStamp } from './cityStamps';

type Token = 'INK' | 'ROOF_PRIMARY' | 'ROOF_SHADE' | 'STONE' | 'ACCENT' | 'SHADOW' | 'FOLIAGE';
export const cityPalettes = {
  classic: { INK:'#2b2118', ROOF_PRIMARY:'#b86b4b', ROOF_SHADE:'#8f4f35', STONE:'#d6c7a9', ACCENT:'#4a7c7e', FOLIAGE:'#74914d', SHADOW:'#1a140e' },
  parchment: { INK:'#3d2c1e', ROOF_PRIMARY:'#a8845c', ROOF_SHADE:'#876643', STONE:'#dfd2b5', ACCENT:'#6e7f68', FOLIAGE:'#859461', SHADOW:'#2b1e12' },
  ink: { INK:'#18181b', ROOF_PRIMARY:'#e4e4e7', ROOF_SHADE:'#c4c4cc', STONE:'#f4f4f5', ACCENT:'#71717a', FOLIAGE:'#87878e', SHADOW:'#09090b' },
  dark: { INK:'#e5b567', ROOF_PRIMARY:'#262c3d', ROOF_SHADE:'#181c29', STONE:'#323a4f', ACCENT:'#7c6aef', FOLIAGE:'#477c70', SHADOW:'#040508' },
} satisfies Record<ThemeId, Record<Token, string>>;

/** Per-pixel colour grade applied to the illustrated PNG stamps so they blend with each map style. */
const artGrades: Record<ThemeId, ((rgb: number[]) => void) | null> = {
  // اطلس کلاسیک: original colours.
  classic: null,
  // پوست قدیمی: subtle warm sepia tint.
  parchment: rgb => {
    const [r, g, b] = rgb;
    const mix = .45;
    rgb[0] = r + (r * .393 + g * .769 + b * .189 - r) * mix;
    rgb[1] = g + (r * .349 + g * .686 + b * .168 - g) * mix;
    rgb[2] = b + (r * .272 + g * .534 + b * .131 - b) * mix;
  },
  // جوهر و کاغذ: high-contrast grayscale.
  ink: rgb => {
    const lum = rgb[0] * .299 + rgb[1] * .587 + rgb[2] * .114;
    const value = (lum - 128) * 1.4 + 128 + 6;
    rgb[0] = rgb[1] = rgb[2] = value;
  },
  // فانتزی تاریک: darkened contrast, cool-indigo shadows and gold highlights.
  dark: rgb => {
    const lum = (rgb[0] * .299 + rgb[1] * .587 + rgb[2] * .114) / 255;
    const shadow = 1 - lum, light = lum * lum;
    for (let c = 0; c < 3; c++) rgb[c] = (rgb[c] - 128) * 1.18 + 128 - 52;
    rgb[0] += -8 * shadow + 30 * light;
    rgb[1] += -2 * shadow + 18 * light;
    rgb[2] += 26 * shadow - 6 * light;
  },
};

/** CSS approximation of the grades above, for the <img> thumbnails in the stamp library. */
export const cityArtCssFilter = (themeId: unknown) => ({
  classic: 'none',
  parchment: 'sepia(.45)',
  ink: 'grayscale(1) contrast(1.4)',
  dark: 'brightness(.68) contrast(1.18) saturate(.85) sepia(.15) hue-rotate(185deg)',
})[themeKey(themeId)];

const urls = new Map<string, string>();
function cityKey(id: string, themeId: unknown, yaw=0) {
  // Illustrated bitmaps have a single fixed heading.
  return `${id}:${themeKey(themeId)}:${cityStamps.get(id)?.art ? 0 : yaw}`;
}

export function cityStampUrl(id: string, themeId: unknown, yaw=0) {
  const stamp = cityStamps.get(id);
  if (!stamp) return undefined;
  if (stamp.art) return cityArtUrl(stamp.art.file);
  const key = cityKey(id, themeId, yaw);
  const cached = urls.get(key);
  if (cached) return cached;
  const palette = cityPalettes[themeKey(themeId)];
  const svg = drawCityStamp(id,yaw).replace(/\{\{([A-Z_]+)\}\}/g, (_, token: Token) => palette[token]);
  const url = 'data:image/svg+xml,' + encodeURIComponent(svg);
  if(urls.size>=256) urls.delete(urls.keys().next().value!);
  urls.set(key, url);
  return url;
}

type CityBitmap = HTMLImageElement | HTMLCanvasElement;
type CityEntry = { image: CityBitmap; ready: Promise<void>; done: boolean };
const images = new Map<string, CityEntry>();
const artSources = new Map<string, Promise<HTMLImageElement>>();

export function cachedCityStamp(id: string, themeId: unknown, yaw=0) {
  const entry = images.get(cityKey(id, themeId, yaw));
  return entry?.done ? entry.image : undefined;
}

function loadArtSource(file: string) {
  let source = artSources.get(file);
  if (!source) {
    const image = new Image();
    image.src = cityArtUrl(file);
    source = image.decode().then(() => image);
    source.catch(() => artSources.delete(file));
    artSources.set(file, source);
  }
  return source;
}

function bakeArt(id: string, style: ThemeId, art: { file: string; width: number; height: number }): CityEntry {
  const canvas = document.createElement('canvas');
  canvas.width = art.width;
  canvas.height = art.height;
  const entry: CityEntry = { image: canvas, done: false, ready: undefined as unknown as Promise<void> };
  entry.ready = loadArtSource(art.file).then(source => {
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    context.drawImage(source, 0, 0, art.width, art.height);
    const grade = artGrades[style];
    if (grade) {
      const frame = context.getImageData(0, 0, art.width, art.height);
      const { data } = frame;
      const rgb = [0, 0, 0];
      for (let i = 0; i < data.length; i += 4) {
        if (!data[i + 3]) continue;
        rgb[0] = data[i]; rgb[1] = data[i + 1]; rgb[2] = data[i + 2];
        grade(rgb);
        data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; // Uint8ClampedArray clamps
      }
      context.putImageData(frame, 0, 0);
    }
    entry.done = true;
  });
  entry.ready.catch(() => images.delete(cityKey(id, style)));
  return entry;
}

export function loadCityStamp(id: string, themeId: unknown, yaw=0) {
  const key = cityKey(id, themeId, yaw);
  const cached = images.get(key);
  if (cached) return cached;
  const stamp = cityStamps.get(id);
  if (!stamp) return undefined;
  let entry: CityEntry;
  if (stamp.art) {
    entry = bakeArt(id, themeKey(themeId), stamp.art);
  } else {
    const url = cityStampUrl(id, themeId, yaw);
    if (!url) return undefined;
    const image = new Image();
    image.src = url;
    const ready = image.decode().then(() => { entry.done = true; }, error => {
      images.delete(key);
      throw error;
    });
    entry = { image, ready, done: false };
  }
  if(images.size>=256) images.delete(images.keys().next().value!);
  images.set(key, entry);
  return entry;
}

export function preloadCityStamps(themeId: unknown) {
  const current = themeKey(themeId);
  const order = [current, ...Object.keys(cityPalettes).filter(id => id !== current)];
  for (const theme of order) {
    for (const [id, stamp] of cityStamps) {
      // Baked bitmaps are large; only the active style is prepared ahead of time.
      if (stamp.art && theme !== current) continue;
      void loadCityStamp(id, theme)?.ready.catch(() => {});
    }
  }
}
