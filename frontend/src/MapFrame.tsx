import { Group, Layer, Line, Path, Rect } from 'react-konva';
import { mapFrameStyle, type MapDocument } from './model';
import { themeKey } from './themes';

const frameColors = {
  classic: ['#38271e', '#c6ad77'],
  parchment: ['#422d20', '#dbc69a'],
  ink: ['#171717', '#c7c7c7'],
  dark: ['#c6a372', '#6c5559'],
} as const;

export default function MapFrame({document}: {document: MapDocument}) {
  const { width, height } = document;
  const style = mapFrameStyle(document);
  if (style === 'none') return null;

  // Draw in document coordinates so the stage clone exports the same frame.
  const unit = Math.min(width, height) / 720;
  const w = width / unit;
  const h = height / unit;
  const [ink, accent] = frameColors[themeKey(document.themeId)];
  const border = (inset: number, stroke: string, strokeWidth: number) =>
    <Rect x={inset} y={inset} width={w - 2 * inset} height={h - 2 * inset} {...{stroke, strokeWidth}}/>;
  const tickBand = (length: number) => Array.from({length: 16}, (_, index) => {
    const segment = (length - 28) / 16;
    const x = 14 + segment * index;
    return <Line key={index} points={[x, 0, x + segment, 0]} stroke={index % 2 ? accent : ink} strokeWidth={3.2}/>;
  });

  return <Layer listening={false} name="map-frame-overlay"><Group scaleX={unit} scaleY={unit}>
    {border(7, accent, 4)}
    {border(7, ink, 1.8)}
    {border(17, accent, 3)}
    {border(17, ink, 1.1)}
    {style === 'classic' ? <>
      <Group y={12}>{tickBand(w)}</Group>
      <Group y={h - 12}>{tickBand(w)}</Group>
      <Group x={12} rotation={90}>{tickBand(h)}</Group>
      <Group x={w - 12} rotation={90}>{tickBand(h)}</Group>
    </> : <>
      {border(21, accent, .8)}
      {[[0, 0, 1, 1], [w, 0, -1, 1], [0, h, 1, -1], [w, h, -1, -1]].map(([x,y,scaleX,scaleY]) =>
        <Group key={x + ':' + y} {...{x,y,scaleX,scaleY}}>
          <Path data="M23 55C25 37 36 27 53 27C48 19 37 19 29 26C21 35 21 46 23 55Z" fill={accent} stroke={ink} strokeWidth={1.1}/>
          <Path data="M55 23C37 25 27 36 27 53C19 48 19 37 26 29C35 21 46 21 55 23Z" fill={accent} stroke={ink} strokeWidth={1.1}/>
          <Path data="M22 22L29 25L32 32L25 29Z M31 52Q39 39 52 31M53 26Q62 25 67 20M26 53Q25 62 20 67" stroke={ink} strokeWidth={1.2} fill={accent}/>
        </Group>)}
    </>}
  </Group></Layer>;
}
