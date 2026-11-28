import { useMemo } from 'react';
import Konva from 'konva';
import { Group, Line } from 'react-konva';
import { cityPathStrokes } from './cityPaths';
import { cityTexture, texturePattern, useCityTextures } from './cityTextures';
import { cityDirtKind, cityRoadKind } from './model';

export const cityPathTension = .4;
type TensionLine = Konva.Line & {
  _eachTensionSegment: (
    quadratic: (x0: number, y0: number, cpx: number, cpy: number, x: number, y: number) => void,
    cubic: (x0: number, y0: number, cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number) => void,
  ) => void;
};

/**
 * Strokes the line's own tension spline with a tiled texture. Konva shapes only take fill patterns (there is no
 * `strokePatternImage`), so this traces the curve exactly as Konva.Line does and strokes it natively. The pattern
 * repeats in map coordinates, scaled by `textureScale`.
 */
function patternScene(tile: HTMLCanvasElement, width: number) {
  let cached: { context: CanvasRenderingContext2D; style: CanvasPattern | null } | undefined;
  return (context: Konva.Context, shape: Konva.Shape) => {
    const line = shape as TensionLine, points = line.points(), native = context._context;
    if (points.length < 4) return;
    if (cached?.context !== native) cached = { context: native, style: texturePattern(native, tile) };
    native.beginPath();
    native.moveTo(points[0], points[1]);
    if (points.length > 4) line._eachTensionSegment(
      (_x0, _y0, cpx, cpy, x, y) => native.quadraticCurveTo(cpx, cpy, x, y),
      (_x0, _y0, a, b, c, d, x, y) => native.bezierCurveTo(a, b, c, d, x, y));
    else native.lineTo(points[2], points[3]);
    native.lineWidth = width;
    native.lineCap = 'round';
    native.lineJoin = 'round';
    native.strokeStyle = cached.style ?? '#888';
    native.stroke();
  };
}

/** A close-up city road, alley, river or canal: 2–3 stacked strokes along one shared spline. */
export default function CityRoad({ points, width, themeId, kind = cityRoadKind, dirt = false }: {
  points: number[]; width: number; themeId?: string; kind?: string;
  /** @deprecated use `kind`. */ dirt?: boolean;
}) {
  const preset = dirt ? cityDirtKind : kind;
  // Re-renders once when the tiles finish loading; until then the fills use their flat fallback colours.
  const textures = useCityTextures();
  const strokes = useMemo(() => cityPathStrokes(preset, themeId), [preset, themeId]);
  return <Group listening={false}>
    {strokes.map((stroke, index) => {
      const strokeWidth = width + stroke.extra;
      const tile = stroke.pattern ? cityTexture(stroke.pattern, themeId) : undefined;
      const common = { points, tension: cityPathTension, lineCap: 'round', lineJoin: 'round', opacity: stroke.opacity,
        strokeWidth, stroke: stroke.color, dash: stroke.dash, dashOffset: stroke.dashOffset, perfectDrawEnabled: false,
        ...(stroke.feather ? { shadowColor: stroke.color, shadowBlur: stroke.feather, shadowOpacity: 1 } : {}) } as const;
      return tile
        ? <Line key={`${index}:${themeId}:${textures}`} {...common} sceneFunc={patternScene(tile, strokeWidth)}/>
        : <Line key={index} {...common}/>;
    })}
  </Group>;
}
