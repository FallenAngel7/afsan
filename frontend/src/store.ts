import type {LandmassBrushStroke} from './components/canvas/Landmass25DLayer';
import { create } from 'zustand';
import starter from '../../docs/starter-map.json';
import type { MapDocument, MapRegion, Layer, Tool } from './model';
import { canEdit } from './geometry';
import { labelPresets, resolveTheme } from './themes';
import { readDraft, draftWriter } from './draft';
import { cityRoadWidths } from './model';
import { tileStep, type VariationGroup } from './data/stamps/cityTiles';

export type Selection = {kind: 'labels' | 'stamps' | 'paths' | 'landmasses' | 'regions'; id: string};
export type EditableOutline = {kind: 'paths' | 'landmasses' | 'regions'; id: string};
function validSelection(doc: MapDocument, selection: Selection | null) {
  return selection && canEdit(doc.layers, selection.kind==='landmasses'?'land':selection.kind) &&
    doc[selection.kind]?.some(item => item.id === selection.id) ? selection : null;
}
export const recoveredDraft = typeof window !== 'undefined' ? readDraft() : null;
import { mapFrameStyle, type FrameStyle } from './model';
const LIMIT = 100;
interface EditorState {
 activeLandmassStroke:LandmassBrushStroke|null; setActiveLandmassStroke:(stroke:LandmassBrushStroke|null)=>void; roughness:number; setRoughness:(value:number)=>void;
 stampPreview: {scale?:number;rotation?:number}|null;
 selection: Selection | null;
 select: (selection: Selection | null) => void;
 applyLabelPreset: (preset:typeof labelPresets[number])=>void;
 setFrameStyle: (style: FrameStyle) => void;
 setTheme: (theme: import('./themes').ThemeId) => void;
 addBiomeStroke: (stroke: NonNullable<MapDocument['biomeStrokes']>[number]) => void;
 movePathPoint: (id:string,index:number,x:number,y:number) => void;
 changeOutlinePoint: (target:EditableOutline,index:number,operation:'move'|'insert'|'remove',point?:{x:number;y:number}) => void;
 updatePath: (id:string,width:number) => void;
 setRoundedShoreline: (id:string,rounded:boolean) => void;
 updateRegion: (id:string,patch:Partial<Pick<MapRegion,'name'|'color'|'opacity'|'label'>>) => void;
 deleteSelected: () => void;
 updateStamp: (patch: Partial<Pick<MapDocument['stamps'][number], 'x' | 'y' | 'scale' | 'rotation' | 'flipX' | 'aspect' | 'z'>>) => void;
 /** Selected-stamp actions; each one is a single undo step. */
 flipSelected: () => void; rotateSelected: (delta: number) => void; duplicateSelected: () => void; shiftStampOrder: (delta: 1 | -1) => void;
 biomeMode: 'paint' | 'erase';
 biomeOpacity: number;
 landShape: 'brush' | 'island' | 'water';
 generation: number;
 storageFailed: boolean;
  selectLabel: (id: string | null) => void; loadTemplate: (doc: MapDocument) => void;
 document: MapDocument; past: MapDocument[]; future: MapDocument[];
 landMode: 'add' | 'erase'; organic: boolean; biome: string; asset: string; stampScale: number; stampMode: 'single' | 'brush'; stampSpacing: number; stampSpread: number; pathKind: string;
 placementRotation: number; rotatePlacement: (delta: number) => void;
 placementFlip: boolean; togglePlacementFlip: () => void;
 /** چسبندگی: isometric grid and neighbour snapping for modular city tiles. */
 snapEnabled: boolean;
 /** تنوع اندازه, remembered separately for organic (foliage, world) and built (architecture, roads) stamps. */
 sizeVariation: Record<VariationGroup, boolean>;
 autoHouseVariant: boolean; cityRoadWidth: number;
 /** Path tool: قلم آزاد (freehand, simplified on release) or click-to-place points. */
 pathMode: 'freehand' | 'points';
 stampCollection: typeof import('./stamps').stampCollections[number][0];
 settings: (patch: Partial<Pick<EditorState, 'landShape' | 'landMode' | 'biomeMode' | 'biomeOpacity' | 'organic' | 'biome' | 'asset' | 'stampScale' | 'stampMode' | 'stampSpacing' | 'stampSpread' | 'pathKind' | 'autoHouseVariant' | 'cityRoadWidth' | 'stampCollection' | 'snapEnabled' | 'sizeVariation' | 'pathMode'>>) => void;
 tool: Tool; radius: number; zoom: number; selectedLayer: string;
 commit: (change: (draft: MapDocument) => void) => void;
 rename: (title: string) => void; updateLayer: (id: string, patch: Partial<Layer>) => void;
 undo: () => void; redo: () => void; setTool: (tool: Tool) => void;
 setRadius: (radius: number) => void; setZoom: (zoom: number) => void;
 selectLayer: (id: string) => void; reset: () => void;
}
const normalizeAngle = (angle: number) => ((angle + 180) % 360 + 360) % 360 - 180;
function selectedStamp(doc: MapDocument, selection: Selection | null) {
  const target = validSelection(doc, selection);
  return target?.kind === 'stamps' ? doc.stamps.find(item => item.id === target.id) : undefined;
}
export const useEditor = create<EditorState>()((set, get) => ({
 activeLandmassStroke:null,setActiveLandmassStroke:activeLandmassStroke=>set({activeLandmassStroke}),roughness:.18,setRoughness:value=>set({roughness:Math.max(0,Math.min(.45,value))}),
 stampPreview:null, selection: null, biomeMode:'paint', biomeOpacity:50, generation:recoveredDraft?1:0, storageFailed:false,
 placementRotation:0, placementFlip:false, snapEnabled:true, sizeVariation:{organic:true,built:false}, autoHouseVariant:false, stampCollection:'all', cityRoadWidth:cityRoadWidths.avenue, pathMode:'points',
 rotatePlacement:delta=>set(s=>({placementRotation:normalizeAngle(s.placementRotation+delta)})),
 togglePlacementFlip:()=>set(s=>({placementFlip:!s.placementFlip})),
 select: selection => {
   const target = validSelection(get().document, selection);
   set({stampPreview:null,selection:target, ...(target && {selectedLayer:target.kind==='landmasses'?'land':target.kind})});
 },
 applyLabelPreset: preset => get().commit(doc=>{
   const target=validSelection(doc,get().selection);
   if(target?.kind!=='labels')return;
   const label=doc.labels.find(item=>item.id===target.id)!;
   const theme=resolveTheme(doc.themeId);
   Object.assign(label,{fontFamily:preset.fontFamily,fontSize:preset.fontSize,fill:theme.ink,halo:theme.paper});
 }),
 setFrameStyle: style => {
   if (mapFrameStyle(get().document) !== style) get().commit(doc => { doc.frameStyle = style; });
 },
 setTheme: theme => {if ((get().document.themeId??'classic')!==theme)get().commit(doc=>{doc.themeId=theme;});},
 selectLabel: id => get().select(id ? {kind:'labels',id} : null),
 addBiomeStroke: stroke => get().commit(doc=>{
   if(canEdit(doc.layers,'biomes'))(doc.biomeStrokes??=[]).push(stroke);
 }),
 movePathPoint: (id,index,x,y) => get().changeOutlinePoint({kind:'paths',id},index,'move',{x,y}),
 changeOutlinePoint: (target,index,operation,point) => get().commit(doc=>{
   if(!validSelection(doc,target))return;
   const {points}=doc[target.kind]!.find(item=>item.id===target.id)!;
   if(!Number.isInteger(index)||index<0||index%2||index>points.length)return;
   if(operation==='remove'){
     if(index<points.length&&points.length>(target.kind==='paths'?4:6))points.splice(index,2);
     return;
   }
   if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y)||operation==='move'&&index===points.length)return;
   points.splice(index,operation==='move'?2:0,Math.max(0,Math.min(doc.width,point.x)),Math.max(0,Math.min(doc.height,point.y)));
 }),
 updatePath: (id,width) => get().commit(doc=>{
   if(!canEdit(doc.layers,'paths')||!Number.isFinite(width))return;
   const path=doc.paths.find(item=>item.id===id);
   if(path)path.width=Math.max(1,Math.min(48,width));
 }),
 setRoundedShoreline: (id,rounded) => get().commit(doc=>{
   if(!canEdit(doc.layers,'land'))return;
   const shape=doc.landmasses.find(item=>item.id===id);
   if(shape)shape.rounded=rounded;
 }),
 updateRegion: (id,patch) => get().commit(doc=>{
   if(!canEdit(doc.layers,'regions'))return;
   const region=doc.regions?.find(item=>item.id===id);
   if(region)Object.assign(region,patch);
 }),
 deleteSelected: () => get().commit(doc => {
   const target = validSelection(doc, get().selection);
   if (target) {
     const items = doc[target.kind]!;
     items.splice(items.findIndex(item => item.id === target.id), 1);
   }
 }),
 updateStamp: patch => get().commit(doc => {
   const target = validSelection(doc,get().selection);
   if (target?.kind === 'stamps') Object.assign(doc.stamps.find(item => item.id === target.id)!,patch);
 }),
 flipSelected: () => get().commit(doc => {
   const stamp = selectedStamp(doc, get().selection);
   if (stamp) stamp.flipX = !stamp.flipX;
 }),
 rotateSelected: delta => get().commit(doc => {
   const stamp = selectedStamp(doc, get().selection);
   if (stamp) stamp.rotation = normalizeAngle(stamp.rotation + delta);
 }),
 duplicateSelected: () => {
   let id: string | undefined;
   get().commit(doc => {
     const stamp = selectedStamp(doc, get().selection);
     if (!stamp) return;
     // Modular tiles continue the chain end-to-end; anything else lands just beside the original.
     const step = tileStep(stamp) ?? {x: 24 * stamp.scale, y: 16 * stamp.scale};
     id = crypto.randomUUID();
     doc.stamps.push({...stamp, id, x: Math.max(0, Math.min(doc.width, stamp.x + step.x)), y: Math.max(0, Math.min(doc.height, stamp.y + step.y))});
   });
   if (id) get().select({kind: 'stamps', id});
 },
 shiftStampOrder: delta => get().commit(doc => {
   const stamp = selectedStamp(doc, get().selection);
   if (!stamp) return;
   const z = Math.max(-9, Math.min(9, (stamp.z ?? 0) + delta));
   if (z) stamp.z = z; else delete stamp.z;
 }),
 loadTemplate: document => set(s=>({document:structuredClone(document),past:[],future:[],selection:null,stampPreview:null,activeLandmassStroke:null,generation:s.generation+1})),
 landShape:'brush', landMode: 'add', organic: true, biome: 'forest', asset: 'mountain', stampScale: 1, stampMode: 'brush', stampSpacing: 0, stampSpread: -1, pathKind: 'river', settings: patch => set(patch),
 document: recoveredDraft ?? structuredClone(starter) as MapDocument, past: [], future: [], tool: 'select', radius: 32, zoom: 1, selectedLayer: 'land',
 commit: change => { const current = get().document; const next = structuredClone(current); change(next);
 if (JSON.stringify(current) === JSON.stringify(next)) return;
 set(s => ({ stampPreview:null, activeLandmassStroke:null, document: next, selection:validSelection(next,s.selection), past: [...s.past, current].slice(-LIMIT), future: [] })); },
 rename: title => { if (title.trim()) get().commit(d => { d.title = title.trim(); }); },
 updateLayer: (id, patch) => get().commit(d => { const layer = d.layers.find(l => l.id === id); if (layer) Object.assign(layer, patch, { id }); }),
 undo: () => set(s => s.past.length ? { stampPreview:null, activeLandmassStroke:null, selection:null, document: s.past.at(-1)!, past: s.past.slice(0,-1), future: [s.document,...s.future] } : {}),
 redo: () => set(s => s.future.length ? { stampPreview:null, activeLandmassStroke:null, selection:null, document: s.future[0], past: [...s.past,s.document].slice(-LIMIT), future: s.future.slice(1) } : {}),
 setTool: tool => set({tool, stampPreview:null, selection:null, selectedLayer: ({select:'land',land:'land',biome:'biomes',stamp:'stamps',path:'paths',text:'labels',region:'regions'})[tool]}), setRadius: radius => set({radius: Math.min(120,Math.max(3,radius))}),
 setZoom: zoom => set({zoom: Math.min(2,Math.max(.5,zoom))}), selectLayer: selectedLayer => set({selectedLayer}),
 reset: () => get().commit(d => { Object.keys(d).forEach(key => { delete d[key]; }); Object.assign(d, structuredClone(starter)); }),
}));

export function startDraftAutosave() {
 const writer=draftWriter(storageFailed=>useEditor.setState({storageFailed}));
 const unsubscribe=useEditor.subscribe((s,previous)=>{if(s.document!==previous.document)writer.schedule(s.document);});
 window.addEventListener('pagehide',writer.flush);
 const visibility=()=>{if(document.hidden)writer.flush();};
 document.addEventListener('visibilitychange',visibility);
 return ()=>{
   unsubscribe();
   window.removeEventListener('pagehide',writer.flush);
   document.removeEventListener('visibilitychange',visibility);
   writer.flush();
 };
}

