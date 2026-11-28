import { useEffect, useRef, useState } from 'react';
import { Minus, Plus, Scan } from 'lucide-react';
import { isCityWater, type MapDocument } from './model';
import { renderTerrain } from './terrain';
import { useCityTextures } from './cityTextures';
import { resolveTheme } from './themes';
import type { EntityRef } from './connectedLore';

export type PublicMap = Pick<MapDocument, 'landmassStrokes' | 'landStrokes' | 'biomeStrokes'> & {
  id: string; title: string; width: number; height: number; themeId: MapDocument['themeId'];
  landmasses: Omit<MapDocument['landmasses'][number], 'id'>[];
  paths: Omit<MapDocument['paths'][number], 'id'>[];
  markers: { placeId: string; name: string; x: number; y: number }[];
};
type View = { x: number; y: number; zoom: number };
const start = { x: 0, y: 0, zoom: 1 };

export default function ReaderMap({ map, onOpen }: { map: PublicMap; onOpen: (entry: EntityRef) => void }) {
  const [view, setView] = useState<View>(start);
  const [image, setImage] = useState('');
  const [place, setPlace] = useState<PublicMap['markers'][number]>();
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const theme = resolveTheme(map.themeId);
  const width = map.width / view.zoom;
  const height = map.height / view.zoom;

  const textures = useCityTextures();
  useEffect(() => {
    setView(start); setPlace(undefined);
    if (map.width <= 0 || map.height <= 0) return;
    const scene: MapDocument = {
      width: map.width, height: map.height, title: map.title, themeId: map.themeId, schemaVersion: 1,
      layers: [], ocean: { colors: [], texture: '' }, stamps: [], paths: [], labels: [],
      landmasses: map.landmasses.map((row, index) => ({ ...row, id: 'l' + index })),
      landmassStrokes: map.landmassStrokes, landStrokes: map.landStrokes, biomeStrokes: map.biomeStrokes,
    };
    const scale = Math.min(1, 1400 / Math.max(map.width, map.height));
    const { mask, biomes } = renderTerrain(scene, null, scale);
    const canvas = document.createElement('canvas');
    canvas.width = mask.width; canvas.height = mask.height;
    const context = canvas.getContext('2d');
    if (!context) return;
    const land = document.createElement('canvas');
    land.width = mask.width; land.height = mask.height;
    const landContext = land.getContext('2d')!;
    landContext.drawImage(mask, 0, 0);
    landContext.globalCompositeOperation = 'source-in';
    landContext.fillStyle = theme.land[0];
    landContext.fillRect(0, 0, land.width, land.height);
    context.fillStyle = theme.sea[0];
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(land, 0, 0);
    context.drawImage(biomes, 0, 0);
    setImage(canvas.toDataURL());
  }, [map, theme, textures]);

  function clamp(next: View): View {
    return { ...next, x: Math.max(0, Math.min(map.width - map.width / next.zoom, next.x)),
      y: Math.max(0, Math.min(map.height - map.height / next.zoom, next.y)) };
  }
  function zoom(amount: number) {
    setView(previous => {
      const next = Math.min(6, Math.max(1, previous.zoom * amount));
      return clamp({ x: previous.x + (map.width / previous.zoom - map.width / next) / 2,
        y: previous.y + (map.height / previous.zoom - map.height / next) / 2, zoom: next });
    });
  }
  function move(x: number, y: number) {
    setView(previous => clamp({ ...previous, x: previous.x + x, y: previous.y + y }));
  }

  return <section className="reader-map">
    <h2 dir="auto">{map.title}</h2>
    <div className="reader-map-actions">
      <button type="button" aria-label="بزرگ‌نمایی" onClick={() => zoom(1.4)} disabled={view.zoom >= 6}><Plus size={18}/></button>
      <button type="button" aria-label="کوچک‌نمایی" onClick={() => zoom(1 / 1.4)} disabled={view.zoom <= 1}><Minus size={18}/></button>
      <button type="button" aria-label="نمای کامل نقشه" onClick={() => setView(start)}><Scan size={18}/></button>
    </div>
    <svg ref={svg} viewBox={[view.x, view.y, width, height].join(' ')} tabIndex={0} aria-label="نقشهٔ خواندنی"
      onKeyDown={event => {
        const step = { ArrowLeft: [-width / 8, 0], ArrowRight: [width / 8, 0],
          ArrowUp: [0, -height / 8], ArrowDown: [0, height / 8] }[event.key];
        if (step) { event.preventDefault(); move(step[0], step[1]); }
      }} onPointerDown={event => {
        if (event.button !== 0 || view.zoom <= 1 || (event.target as Element).closest('[data-marker]')) return;
        drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
        event.currentTarget.setPointerCapture(event.pointerId);
      }} onPointerMove={event => {
        const previous = drag.current;
        const scale = svg.current?.getScreenCTM()?.a;
        if (!previous || previous.id !== event.pointerId || !scale) return;
        move((previous.x - event.clientX) / scale, (previous.y - event.clientY) / scale);
        drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
      }} onLostPointerCapture={() => { drag.current = null; }}>
      {image && <image href={image} width={map.width} height={map.height}/>}
      {map.paths.filter(path => path.points.length >= 4).map((path, index) => <polyline key={index}
        points={path.points.join(' ')} fill="none" stroke={path.kind === 'river' || isCityWater(path.kind) ? theme.river : theme.road}
        strokeWidth={path.width} strokeLinecap="round"/>)}
      {map.markers.map(marker => <g key={marker.placeId} transform={'translate(' + marker.x + ' ' + marker.y + ')'}
        data-marker="true" role="button" tabIndex={0} aria-label={marker.name} onClick={() => setPlace(marker)}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setPlace(marker); } }}>
        <circle r={Math.max(map.width, map.height) / (85 * view.zoom)} fill="#ffc068" stroke="#3d2512"
          strokeWidth={Math.max(map.width, map.height) / (400 * view.zoom)}/>
      </g>)}
    </svg>
    {place && <div className="reader-map-popover"><strong dir="auto">{place.name}</strong>
      <button type="button" onClick={() => onOpen({ type: 1, id: place.placeId })}>پروندهٔ مکان</button>
      <button type="button" onClick={() => setPlace(undefined)}>بستن</button></div>}
  </section>;
}
