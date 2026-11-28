import { isCityWater } from './model';
import { Compass, Map as MapIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api, type SavedMap } from './account';
import { parseTemplate } from './template';
import { renderTerrain } from './terrain';
import { useCityTextures } from './cityTextures';
import { resolveTheme } from './themes';

export default function WorldMapPreview({ mapId, version, eager = false }: {
  mapId?: string; version?: string; eager?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const textures = useCityTextures();

  useEffect(() => {
    if (!mapId || !host.current) return;
    const controller = new AbortController();
    let observer: IntersectionObserver | undefined;
    function load() {
      observer?.disconnect();
      void api<SavedMap>('/maps/' + mapId, { signal: controller.signal }).then(saved => {
        if (controller.signal.aborted || !canvas.current || !saved.mapJson) return;
        const scene = parseTemplate(JSON.parse(saved.mapJson));
        const scale = Math.min(1, 680 / Math.max(scene.width, scene.height));
        const { mask, biomes } = renderTerrain(scene, null, scale);
        const output = canvas.current;
        output.width = mask.width;
        output.height = mask.height;
        const ctx = output.getContext('2d');
        if (!ctx) return;
        const theme = resolveTheme(scene.themeId);
        const ocean = ctx.createLinearGradient(0, 0, output.width, output.height);
        ocean.addColorStop(0, theme.sea[0]);
        ocean.addColorStop(1, theme.sea[1]);
        ctx.fillStyle = ocean;
        ctx.fillRect(0, 0, output.width, output.height);
        if (scene.layers.some(layer => layer.id === 'land' && layer.visible)) {
          const land = document.createElement('canvas');
          land.width = output.width;
          land.height = output.height;
          const paint = land.getContext('2d')!;
          paint.drawImage(mask, 0, 0);
          paint.globalCompositeOperation = 'source-in';
          paint.fillStyle = theme.land[0];
          paint.fillRect(0, 0, output.width, output.height);
          ctx.shadowColor = theme.shore[2];
          ctx.shadowBlur = 5;
          ctx.drawImage(land, 0, 0);
          ctx.shadowBlur = 0;
        }
        if (scene.layers.some(layer => layer.id === 'biomes' && layer.visible)) ctx.drawImage(biomes, 0, 0);
        if (scene.layers.some(layer => layer.id === 'paths' && layer.visible)) {
          ctx.save();
          ctx.scale(scale, scale);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (const path of scene.paths) {
            if (!path?.points?.length) continue;
            ctx.beginPath();
            ctx.moveTo(path.points[0], path.points[1]);
            for (let i = 2; i < path.points.length; i += 2) ctx.lineTo(path.points[i], path.points[i + 1]);
            ctx.strokeStyle = path.kind === 'river' || isCityWater(path.kind) ? theme.river : theme.road;
            ctx.lineWidth = Math.max(1 / scale, path.width);
            ctx.stroke();
          }
          ctx.restore();
        }
        setReady(true);
      }).catch(() => { if (!controller.signal.aborted) setReady(false); });
    }
    if (eager || typeof IntersectionObserver === 'undefined') {
      const timer = window.setTimeout(load, 0);
      return () => { window.clearTimeout(timer); controller.abort(); };
    }
    observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) load(); }, { rootMargin: '80px' });
    observer.observe(host.current);
    return () => { observer?.disconnect(); controller.abort(); };
  }, [mapId, version, eager, textures]);

  return <div className="world-map-preview" ref={host} aria-hidden="true" data-preview-ready={ready || undefined}>
    <canvas ref={canvas}/>
    {!ready && (mapId ? <MapIcon size={35}/> : <Compass size={84} strokeWidth={.85}/>)}
  </div>;
}
