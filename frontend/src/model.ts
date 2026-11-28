import type { LandmassBrushStroke } from './components/canvas/Landmass25DLayer';
export type Layer = { id: string; visible: boolean; locked: boolean; opacity: number };
export type BrushStroke = { id: string; points: number[]; radius: number; erase: boolean; jitter: number };
export type BiomeStroke = { id: string; points: number[]; radius: number; kind: string; mode?: 'paint' | 'erase'; opacity: number };
export type MapLabel = {id: string; text: string; x: number; y: number; fontSize: number; fontFamily: string; direction: string; curved: boolean; fill: string; halo: string; arch?: number};
export type FrameStyle = 'none' | 'classic' | 'ornate';
export type MapRegion = { id:string; points:number[]; name:string; color:string; opacity:number; label?:{x:number;y:number} };
export type MapDocument = {
 frameStyle?: FrameStyle;
 themeId?: import('./themes').ThemeId;
 schemaVersion: number; title: string; width: number; height: number; layers: Layer[];
 landmassStrokes?: LandmassBrushStroke[];
 landStrokes?: BrushStroke[]; biomeStrokes?: BiomeStroke[];
 regions?: MapRegion[];
 ocean: {colors: string[]; texture: string};
 landmasses: {id: string; points: number[]; biome: string; kind?: 'island' | 'water'; rounded?: boolean}[];
 stamps: {id: string; assetId: string; x: number; y: number; scale: number; rotation: number; flipX?: boolean;
  /** Vertical stretch relative to `scale` (Shift-resize); 1 when absent. */ aspect?: number;
  /** Manual draw-order tier that overrides Y-sorting; 0 when absent. */ z?: number}[];
 labels: MapLabel[];
 paths: {id: string; kind: string; points: number[]; width: number; dash?: number[]}[];
 [key: string]: unknown;
};
export function mapFrameStyle(document: MapDocument): FrameStyle {
 return document.frameStyle === 'classic' || document.frameStyle === 'ornate' ? document.frameStyle : 'none';
}
export type Tool = 'select' | 'land' | 'biome' | 'stamp' | 'path' | 'text' | 'region';
export const cityRoadKind = 'city-road';
export const cityDirtKind = 'city-dirt';
export const cityRiverKind = 'city-river';
export const cityCanalKind = 'city-canal';
export const isCityPath = (kind:string) => kind===cityRoadKind || kind===cityDirtKind || kind===cityRiverKind || kind===cityCanalKind;
export const isCityWater = (kind:string) => kind===cityRiverKind || kind===cityCanalKind;
export const cityRoadWidths = {avenue:24, alley:12} as const;

