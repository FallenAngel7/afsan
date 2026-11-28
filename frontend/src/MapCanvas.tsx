import { isChainStamp, snapCityStamp } from './data/stamps/cityWalls';
import {Landmass25DLayer} from './components/canvas/Landmass25DLayer';
import { resolveTheme, themeKey } from './themes';
import { authorizeExport } from './account';
import MapFrame from './MapFrame';
import { stampUrl } from './stamps';
import { cityVariantPool, cityStamps } from './data/stamps/cityStamps';
import { isModularTile, isoGridLines, snapTile, stampFrame, stampNodeRotation, variationGroup, type TileSnap } from './data/stamps/cityTiles';
import StampSelectionToolbar from './StampSelectionToolbar';
import { cachedCityStamp, loadCityStamp, preloadCityStamps } from './data/stamps/cityPalettes';
import CityRoad, { cityPathTension } from './CityRoad';
import { simplifyPoints } from './cityPaths';
import MapLabel from './MapLabel';
import { captureReference, exportMap } from './exportMap';
import type { ExportOptions, ExportPlan } from './exportPolicy';
import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import Konva from 'konva';
import { Stage, Layer, Line, Image as KImage, Group, Circle, Arrow, Transformer } from 'react-konva';
import { useEditor, type EditableOutline } from './store';
import { isCityPath, isCityWater, type MapDocument } from './model';
import { canEdit, nearestSegmentInsertion, shorelinePoints, spacedPoints, sortStamps, sampleSpline, type Point } from './geometry';
import { renderRegions, renderTerrain } from './terrain';
import { useCityTextures } from './cityTextures';
import { routeDash, type MapRoutePoint, type OverlayRoute } from './mapStory';
const targetLayer = {select:'stamps',land:'land',biome:'biomes',stamp:'stamps',path:'paths',text:'labels',region:'regions'};
type StampData=MapDocument['stamps'][number];
/** Point halfway along each span of a line drawn with `tension`, for the insert-point ghost handles. */
function splineMidpoints(points:number[],tension:number):Point[]{
 const count=points.length/2;
 if(count<2)return [];
 if(!tension||count<3)return Array.from({length:count-1},(_,i)=>({x:(points[i*2]+points[i*2+2])/2,y:(points[i*2+1]+points[i*2+3])/2}));
 const line=new Konva.Line({points,tension}) as Konva.Line&{_eachTensionSegment:(q:(...v:number[])=>void,c:(...v:number[])=>void)=>void};
 const mids:Point[]=[];
 line._eachTensionSegment(
   (x0,y0,cx,cy,x,y)=>mids.push({x:.25*x0+.5*cx+.25*x,y:.25*y0+.5*cy+.25*y}),
   (x0,y0,ax,ay,bx,by,x,y)=>mids.push({x:.125*x0+.375*ax+.375*bx+.125*x,y:.125*y0+.375*ay+.375*by+.125*y}));
 line.destroy();
 return mids;
}
type StampPatch=Partial<Pick<StampData,'x'|'y'|'scale'|'rotation'|'aspect'>>;
function Stamp({stamp,themeId,interactive=false,preview=false,onMove,select,snap,onTransformed,onInteract}:{
 stamp:StampData; themeId?:string; interactive?:boolean; preview?:boolean;
 select?:()=>void; onMove?:(x:number,y:number)=>void;
 /** Snaps a dragged position; `free` is true while Alt is held. */
 snap?:(stamp:StampData,free:boolean)=>StampData|null;
 onTransformed?:(patch:StampPatch)=>void; onInteract?:(active:boolean)=>void;
}) {
 const city=cityStamps.get(stamp.assetId);
 const style=city?themeKey(themeId):undefined;
 const yaw=city&&!city.art?stamp.rotation:0;
 const pose=[stamp.assetId,style,yaw].join(':');
 const [loaded,setLoaded]=useState<{pose:string;image:HTMLImageElement|HTMLCanvasElement}>();
 const cached=city?cachedCityStamp(stamp.assetId,style,yaw):undefined;
 const image=cached ?? (loaded?.pose===pose ? loaded.image : undefined);
 useEffect(()=>{
   let alive=true;
   const cityImage=style?loadCityStamp(stamp.assetId,style,yaw):undefined;
   if(cityImage){
     void cityImage.ready.then(()=>{if(alive)setLoaded({pose,image:cityImage.image});},()=>{});
   }else{
     const img=new Image();
     img.onload=()=>{if(alive)setLoaded({pose,image:img});};
     img.src=stampUrl(stamp.assetId);
   }
   return()=>{alive=false;};
 },[pose,stamp.assetId,style,yaw]);
 const frame=stampFrame(stamp);
 const flip=stamp.flipX?-1:1;
 const rotation=stampNodeRotation(stamp);
 // The outer group carries position, rotation and the transformer; only the inner image mirrors, around its
 // centre (offsetX = width/2), so flipping never shifts the stamp and the rotate handle stays on top.
 return <Group name={preview?'editorOnly':undefined} entityId={stamp.id} entityKind="stamps" onPointerDown={select}
   x={stamp.x} y={stamp.y} rotation={rotation} opacity={preview ? .55 : 1}
   draggable={interactive} listening={interactive}
   onDragStart={()=>onInteract?.(true)}
   onDragMove={e=>{
     const next=snap?.({...stamp,x:e.target.x(),y:e.target.y()},e.evt.altKey);
     if(next)e.target.position({x:next.x,y:next.y});
   }}
   onDragEnd={e=>{onInteract?.(false);onMove?.(e.target.x(),e.target.y());}}
   onTransformStart={()=>onInteract?.(true)}
   onTransformEnd={e=>{
     const node=e.target,sx=Math.abs(node.scaleX()),sy=Math.abs(node.scaleY());
     const aspect=Math.round(Math.max(.25,Math.min(4,(stamp.aspect??1)*sy/sx))*100)/100;
     const patch:StampPatch={x:node.x(),y:node.y(),
       scale:Math.round(Math.max(.1,Math.min(4,stamp.scale*sx))*100)/100,
       rotation:Math.round((((node.rotation()+180)%360+360)%360-180)*10)/10,
       aspect:aspect===1?undefined:aspect};
     // Hand the node back to React: props that did not change are not re-applied.
     node.setAttrs({x:stamp.x,y:stamp.y,rotation,scaleX:1,scaleY:1});
     onInteract?.(false);
     onTransformed?.(patch);
   }}>
   <KImage image={image} scaleX={flip} offsetX={frame.offsetX} offsetY={frame.offsetY} width={frame.width} height={frame.height}
     shadowEnabled={!city&&!preview} shadowColor="#16352d" shadowOpacity={.4} shadowBlur={5} shadowOffsetY={4}/>
 </Group>;
}
/** Reads a theme CSS variable and follows theme switches on <html data-theme>. */
function useCssVariable(name:string,fallback:string){
 return useSyncExternalStore(change=>{
   const observer=new MutationObserver(change);
   observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','class','style']});
   return()=>observer.disconnect();
 },()=>getComputedStyle(document.documentElement).getPropertyValue(name).trim()||fallback,()=>fallback);
}
export type StoryRouteView = { route: OverlayRoute; active: boolean };
export type MapOutput = { exportFile: (options: ExportOptions, plan?: ExportPlan) => Promise<void>; capture: () => Promise<Blob> };
export default function MapCanvas({onReady,actionHost,suspended=false,storyRoutes=[],draftRoutePoints=[],selectedRouteId=null,onSelectStoryRoute,onMoveDraftPoint}:{
 actionHost:RefObject<HTMLDivElement|null>;onReady:(output:MapOutput|null)=>void;suspended?:boolean;
 storyRoutes?: StoryRouteView[]; draftRoutePoints?: MapRoutePoint[]; selectedRouteId?: string | null;
 onSelectStoryRoute?: (id: string | null) => void;
 onMoveDraftPoint?: (index: number, point: MapRoutePoint) => void;
}) {
 const s=useEditor();const host=useRef<HTMLDivElement>(null);const stage=useRef<Konva.Stage>(null);
 const [width,setWidth]=useState(1000);const [draft,setDraft]=useState<MapDocument|null>(null);const [pathPoints,setPath]=useState<number[]>([]);const path=pathPoints;const [cursor,setCursor]=useState<Point|null>(null);
 const outline=useRef<Konva.Transformer>(null);
 const handles=useRef<Konva.Transformer>(null);
 const accent=useCssVariable('--accent-primary','#e5b567');
 const surface=useCssVariable('--bg-surface-elevated','#1b202e');
 const [pointDraft,setPointDraft]=useState<{id:string;points:number[]}|null>(null);
 const movingPoint=useRef<Konva.Node|null>(null);
 const selection=s.selection;
 const outlineTarget:EditableOutline|null=selection?.kind==='paths'||selection?.kind==='landmasses'||selection?.kind==='regions'?{kind:selection.kind,id:selection.id}:null;
 const selectedOutline=outlineTarget?s.document[outlineTarget.kind]?.find(item=>item.id===outlineTarget.id):undefined;
 const drawingRegion=s.tool==='region';
 const drawingShore=s.tool==='land'&&s.landShape!=='brush';
 const drawingShape=drawingRegion||drawingShore;
 const minimumPoints=drawingShape?6:4;
 useEffect(()=>{
   if(!outline.current || !stage.current)return;
   const node=stage.current.findOne((n:Konva.Node)=>!!s.selection && n.attrs.entityId===s.selection.id && n.attrs.entityKind===s.selection.kind);
   const stamp=s.selection?.kind==='stamps'&&s.tool==='select';
   outline.current.nodes(node&&!stamp?[node]:[]);
   handles.current?.nodes(node&&stamp?[node]:[]);
 },[s.selection,s.tool,s.document,s.stampPreview,width]);
 const labelHit=useRef(false);
 const gesture=useRef<MapDocument|null>(null);const last=useRef<Point|null>(null);
 const base=draft??s.document;
 const d=useMemo(()=>{
   if(!selection||pointDraft?.id!==selection.id)return base;
   if(selection.kind==='landmasses')return {...base,landmasses:base.landmasses.map(shape=>shape.id===pointDraft.id?{...shape,points:pointDraft.points}:shape)};
   if(selection.kind==='regions')return {...base,regions:base.regions?.map(region=>region.id===pointDraft.id?{...region,points:pointDraft.points}:region)};
   return base;
 },[base,selection,pointDraft]);
 const theme=resolveTheme(d.themeId);
 const style=themeKey(d.themeId);
 useEffect(()=>{preloadCityStamps(style);},[style]);
 const terrainDocument=selection?.kind==='landmasses'?d:base;
 const textures=useCityTextures();
 const terrain=useMemo(()=>renderTerrain(terrainDocument,s.activeLandmassStroke),[terrainDocument,s.activeLandmassStroke,textures]);
 const regionRaster=useMemo(()=>renderRegions(d,terrain.mask),[d,terrain.mask]);
 const scale=width/d.width;
 // چسبندگی: Alt held while placing or dragging places freely.
 const [free,setFree]=useState(false);
 const [interacting,setInteracting]=useState(false);
 const [dragTile,setDragTile]=useState<Point|null>(null);
 const [guide,setGuide]=useState<Point|null>(null);
 const guideTimer=useRef<number|undefined>(undefined);
 useEffect(()=>()=>window.clearTimeout(guideTimer.current),[]);
 const flashGuide=(point:Point)=>{
   setGuide(point);window.clearTimeout(guideTimer.current);
   guideTimer.current=window.setTimeout(()=>setGuide(null),700);
 };
 const tileSnap=(stamp:StampData,placed:readonly StampData[],bypass:boolean):TileSnap=>
   s.snapEnabled&&!bypass&&isModularTile(stamp.assetId)?snapTile(stamp,placed,18/scale):{stamp};
 const dragSnap=(stamp:StampData,bypass:boolean)=>{
   if(!isModularTile(stamp.assetId))return null;
   const result=tileSnap(stamp,d.stamps,bypass);
   setDragTile(s.snapEnabled&&!bypass?result.stamp:null);
   if(result.guide)flashGuide(result.guide);
   return {...result.stamp,x:Math.max(0,Math.min(d.width,result.stamp.x)),y:Math.max(0,Math.min(d.height,result.stamp.y))};
 };
 const props=(id:string)=>{const l=d.layers.find(l=>l.id===id)!;return {visible:l.visible,opacity:l.opacity};};
 const busy=useRef(false);
 busy.current=!!(gesture.current||path.length||pointDraft||s.stampPreview);
 const editable=(drawingRegion&&!s.document.layers.some(layer=>layer.id==='regions'))||canEdit(s.document.layers,targetLayer[s.tool]);
 useEffect(()=>{const observer=new ResizeObserver(entries=>setWidth(entries[0].contentRect.width));observer.observe(host.current!);return()=>observer.disconnect();},[]);
 useEffect(()=>{onReady({
  exportFile: async options=>{if(busy.current||Konva.isDragging())throw new Error('ابتدا ترسیم یا مسیر را تکمیل یا لغو کنید.');const plan=await authorizeExport(options);if(busy.current||Konva.isDragging()||useEditor.getState().document!==s.document)throw new Error('نقشه تغییر کرد؛ دوباره خروجی بگیرید.');await exportMap(stage.current!,s.document,options,plan);},
  capture: async()=>{if(!stage.current)throw new Error('بوم هنوز آماده نیست.');if(busy.current||Konva.isDragging())throw new Error('ابتدا ترسیم یا مسیر را تکمیل یا لغو کنید.');if(useEditor.getState().document!==s.document)throw new Error('نقشه تغییر کرد؛ دوباره تلاش کنید.');return captureReference(stage.current,s.document);}
 });return()=>onReady(null);},[onReady,s.document]);
 // قلم آزاد: the stroke being captured, simplified on release.
 const freehand=useRef<number[]|null>(null);
 const freehandPath=s.tool==='path'&&s.pathMode==='freehand';
 const cancel=()=>{freehand.current=null;const handle=movingPoint.current;movingPoint.current=null;handle?.stopDrag();gesture.current=null;last.current=null;setDraft(null);setPointDraft(null);setPath([]);useEditor.getState().setActiveLandmassStroke(null);};
 const finishPath=(path:number[]=pathPoints)=>{
   if(path.length>=minimumPoints&&editable){
     const id=crypto.randomUUID();
     if(drawingRegion){
       s.commit(doc=>{
         if(!doc.layers.some(layer=>layer.id==='regions'))doc.layers.push({id:'regions',visible:true,locked:false,opacity:1});
         (doc.regions??=[]).push({id,points:path,name:'قلمرو تازه',color:'#9a3b63',opacity:.32});
       });
     }else if(drawingShore){
       const kind=s.landShape==='water'?'water':'island';
       s.commit(doc=>doc.landmasses.push({id,kind,biome:'grassland',points:path,rounded:true}));
     }else{
       const kind=s.pathKind;
       const width=isCityPath(kind)?s.cityRoadWidth:kind==='river'?9:3;
       const dash=kind==='road'?[12,8]:kind==='border'?[4,5]:undefined;
       s.commit(doc=>doc.paths.push({id,kind,points:path,width,...(dash?{dash}:{})}));
     }
     s.setTool('select');
     s.select({kind:drawingRegion?'regions':drawingShore?'landmasses':'paths',id});
   }
   setPath([]);
 };
 useEffect(()=>{cancel();},[s.tool,s.document,s.landShape,s.landMode,s.biome,s.biomeMode,s.biomeOpacity,s.asset,s.stampMode,s.stampSpacing,s.stampSpread,s.stampScale,s.radius,s.pathKind,s.pathMode,s.roughness,s.organic]);
 useEffect(()=>{
   if(suspended)return;
   const key=(e:KeyboardEvent)=>{
     if(e.defaultPrevented||e.isComposing||(e.target as HTMLElement).closest('input,textarea,select,button,dialog,[contenteditable=true]'))return;
     if(e.key==='Escape'){cancel();if(selectedOutline)s.select(null);}
     if(e.key==='Enter'&&(path.length||selectedOutline)){
       e.preventDefault();
       if(path.length>=minimumPoints)finishPath();
       else if(!path.length&&!movingPoint.current)s.select(null);
     }
   };
   window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 });
 const insertPoint=(target:EditableOutline,points:number[])=>{
   const location=stage.current?.getRelativePointerPosition();
   if(location)s.changeOutlinePoint(target,nearestSegmentInsertion(points,location,target.kind!=='paths'),'insert',location);
 };
 const point=(e:React.PointerEvent<HTMLDivElement>)=>{const rect=host.current!.getBoundingClientRect();const local=stage.current!.getAbsoluteTransform().copy().invert().point({x:e.clientX-rect.left,y:e.clientY-rect.top});return {x:Math.max(0,Math.min(d.width,local.x)),y:Math.max(0,Math.min(d.height,local.y))};};
 const addStamp=(doc:MapDocument,p:Point)=>{
   const scatter=s.stampMode==='brush'&&!isChainStamp(s.asset);
   const offset=()=>scatter?(Math.random()*2-1)*(s.stampSpread<0?s.radius*.25:s.stampSpread):0;
   let assetId=s.asset, rotation=s.placementRotation;
   const pool=s.autoHouseVariant?cityVariantPool(assetId):undefined;
   if(pool){
     const lastAsset=doc.stamps.at(-1)?.assetId;
     const variants=pool.filter(id=>id!==assetId&&id!==lastAsset);
     assetId=variants[Math.floor(Math.random()*variants.length)];
     // 2.5D bitmaps keep the chosen rotation exactly; only procedural pieces get a slight random yaw.
     if(!cityStamps.get(assetId)?.art)rotation=(rotation+Math.floor(Math.random()*17)-8+540)%360-180;
   }
   // تنوع اندازه: city stamps vary on every click when enabled, world stamps only along a brush stroke.
   const vary=s.sizeVariation[variationGroup(assetId)]&&(scatter||cityStamps.has(assetId));
   let stamp=snapCityStamp({
     id:crypto.randomUUID(), assetId,
     x:Math.max(0,Math.min(doc.width,p.x+offset())), y:Math.max(0,Math.min(doc.height,p.y+offset())),
     scale:vary?Math.round(s.stampScale*(.85+Math.random()*.3)*100)/100:s.stampScale, rotation,
     ...(s.placementFlip?{flipX:true}:{}),
   },doc.stamps);
   if(isChainStamp(assetId)&&doc.stamps.some(other=>isChainStamp(other.assetId)&&Math.hypot(other.x-stamp.x,other.y-stamp.y)<12*stamp.scale))return;
   if(isModularTile(assetId)){
     stamp=tileSnap(stamp,doc.stamps,free).stamp;
     stamp={...stamp,x:Math.max(0,Math.min(doc.width,stamp.x)),y:Math.max(0,Math.min(doc.height,stamp.y))};
     if(doc.stamps.some(other=>other.assetId===assetId&&Math.hypot(other.x-stamp.x,other.y-stamp.y)<4*stamp.scale))return;
   }
   doc.stamps.push(stamp);
 };
 const down=(e:React.PointerEvent<HTMLDivElement>)=>{
 if(e.button!==0 || !editable || s.tool==='select')return;
 const p=point(e);if(!p)return;
 setFree(e.altKey);
 if(s.tool==='text'){if((e.target as HTMLElement).tagName==='CANVAS' && !labelHit.current){const id=crypto.randomUUID();s.commit(doc=>doc.labels.push({id,text:'نام تازه',x:p.x,y:p.y,fontSize:28,fontFamily:'Lalezar',direction:'rtl',curved:false,fill:'#f5edce',halo:'#374c45'}));s.selectLabel(id);}labelHit.current=false;return;}
 e.currentTarget.setPointerCapture(e.pointerId);
 if(freehandPath){freehand.current=[p.x,p.y];setPath([p.x,p.y]);return;}
 if(s.tool==='path'||drawingShape){setPath(old=>[...old,p.x,p.y]);return;}
 const doc=structuredClone(s.document);last.current=p;
 if(s.tool==='land')s.setActiveLandmassStroke({points:[p],radius:s.radius,roughness:s.organic?s.roughness:0,mode:s.landMode,seed:crypto.getRandomValues(new Uint32Array(1))[0]});
 if(s.tool==='biome')(doc.biomeStrokes??=[]).push({id:crypto.randomUUID(),points:[p.x,p.y],radius:s.radius,kind:s.biome,mode:s.biomeMode,opacity:s.biomeMode==='erase'?1:s.biomeOpacity/100});
 if(s.tool==='stamp')addStamp(doc,p);
 gesture.current=doc;setDraft(structuredClone(doc));
 };
 const move=(e:React.PointerEvent<HTMLDivElement>)=>{const p=point(e);setCursor(p);setFree(e.altKey);
 const stroke=freehand.current;
 if(stroke&&p){
   if(Math.hypot(p.x-stroke.at(-2)!,p.y-stroke.at(-1)!)>2/scale){stroke.push(p.x,p.y);setPath(stroke.slice());}
   return;
 }
 if(!gesture.current||!p||!last.current)return;
 const doc=gesture.current;
 if(s.tool==='stamp') {if(s.stampMode==='single')return;
 if(isChainStamp(s.asset)){
   const probe={id:'',assetId:s.asset,...p,rotation:s.placementRotation,scale:s.stampScale};
   if(snapCityStamp(probe,doc.stamps)===probe)return;
   addStamp(doc,p);last.current=p;setDraft(structuredClone(doc));return;
 }
 const samples=spacedPoints(last.current,p,s.stampSpacing || Math.max(12,s.radius*.7));samples.forEach(p=>addStamp(doc,p));if(samples.length)last.current=samples.at(-1)!;}
 else if(Math.hypot(p.x-last.current.x,p.y-last.current.y)>2){
  if(s.tool==='land'){const active=useEditor.getState().activeLandmassStroke;if(active)s.setActiveLandmassStroke({...active,points:[...active.points,p]});}
  else doc.biomeStrokes?.at(-1)?.points.push(p.x,p.y);
  last.current=p;
 }
 if(s.tool!=='land')setDraft(structuredClone(doc));
 };
 const up=()=>{
 const stroke=freehand.current;
 if(stroke){freehand.current=null;finishPath(simplifyPoints(stroke,4/scale));return;}
 const doc=gesture.current,active=useEditor.getState().activeLandmassStroke;gesture.current=null;last.current=null;
 if(doc && canEdit(useEditor.getState().document.layers,targetLayer[s.tool])) {
  if(s.tool==='land'&&active)s.commit(current=>{(current.landmassStrokes??=[]).push(active);});
  else if(s.tool==='biome'&&doc.biomeStrokes?.length)s.addBiomeStroke(doc.biomeStrokes.at(-1)!);
  else s.commit(current=>Object.assign(current,doc));
 }
 s.setActiveLandmassStroke(null);setDraft(null);
 };
 const placement=cursor&&s.tool==='stamp'&&editable&&!draft&&!suspended
   ? tileSnap(snapCityStamp({...cursor,id:'',assetId:s.asset,scale:s.stampScale,rotation:s.placementRotation,...(s.placementFlip?{flipX:true}:{})},d.stamps),d.stamps,free).stamp
   : null;
 const gridCenter=!s.snapEnabled||free||suspended?null
   : dragTile ?? (placement&&isModularTile(placement.assetId)?placement:null);
 const selectedStampId=s.tool==='select'&&s.selection?.kind==='stamps'?s.selection.id:null;
 return <><div ref={host} style={{filter:d.themeId==='ink'?'grayscale(1)':undefined}} className={`konva-host tool-${s.tool}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onDoubleClick={()=>{
   if(s.tool!=='path'||freehandPath||!path.length)return;
   // The second click of the double-click placed a duplicate point; drop it.
   const n=path.length,points=n>=4&&Math.hypot(path[n-2]-path[n-4],path[n-1]-path[n-3])<6/scale?path.slice(0,-2):path;
   if(points.length>=minimumPoints)finishPath(points);
 }} onLostPointerCapture={()=>{if(gesture.current)cancel();}} onPointerLeave={()=>setCursor(null)} role="application" aria-label="بوم تعاملی نقشه؛ تکمیل مسیر با Enter و لغو با Escape">
 <Stage onPointerDown={e=>{labelHit.current=!!e.target.attrs.mapLabel;if(s.tool==='select'&&e.target===stage.current)s.select(null);}} ref={stage} width={width} height={width*d.height/d.width} scaleX={scale} scaleY={scale}>
 <Landmass25DLayer themeId={d.themeId} width={d.width} height={d.height} strokes={d.landmassStrokes??[]} activeStroke={s.activeLandmassStroke} mask={terrain.mask} oceanStyle={props('ocean')} landStyle={props('land')}/>
  <Layer name="editorOnly" listening={s.tool==='select'&&canEdit(d.layers,'land')}>
   {d.landmasses.map(shape=><Line key={shape.id} points={shorelinePoints(shape.points,shape.rounded)} closed
     stroke={selection?.kind==='landmasses'&&selection.id===shape.id?'#ffce70':'transparent'} strokeWidth={1.5/scale} hitStrokeWidth={18/scale}
     onPointerDown={()=>s.select({kind:'landmasses',id:shape.id})}
     onDblClick={()=>insertPoint({kind:'landmasses',id:shape.id},shape.points)}
     onDblTap={()=>insertPoint({kind:'landmasses',id:shape.id},shape.points)}/>)}
 </Layer>
 <Layer {...props('biomes')} listening={false}><KImage image={terrain.biomes}/></Layer>
 {regionRaster&&<Layer {...props('regions')} listening={s.tool==='select'&&canEdit(d.layers,'regions')}>
   <KImage image={regionRaster} listening={false}/>
   {d.regions!.map(region=>{
     const target={kind:'regions',id:region.id} as const;
     const center=region.points.reduce((total,value,index)=>{
       if(index%2)total.y+=value;else total.x+=value;
       return total;
     },{x:0,y:0});
     const position=region.label??{x:center.x*2/region.points.length,y:center.y*2/region.points.length};
     return <Group key={region.id}>
       <Line name="editorOnly" closed points={region.points}
         stroke={selection?.kind==='regions'&&selection.id===region.id?'#ffce70':'transparent'} strokeWidth={1.5/scale}
         hitStrokeWidth={18/scale} onPointerDown={()=>s.select(target)}
         onDblClick={()=>insertPoint(target,region.points)} onDblTap={()=>insertPoint(target,region.points)}/>
       {region.name&&<MapLabel label={{id:region.id,text:region.name,...position,fontSize:26,fontFamily:'Lalezar',direction:'rtl',curved:false,fill:theme.paper,halo:theme.ink}}
         interactive={s.tool==='select'&&canEdit(d.layers,'regions')} select={()=>s.select(target)}
         move={(x,y)=>s.updateRegion(region.id,{label:{x:Math.max(0,Math.min(d.width,x)),y:Math.max(0,Math.min(d.height,y))}})}/>}
     </Group>;
   })}
 </Layer>}
 <Layer {...props('paths')} listening={s.tool==='select'&&canEdit(d.layers,'paths')}>{d.paths.map(original=>{
 const p=pointDraft?.id===original.id?{...original,points:pointDraft.points}:original;
 return <Group key={p.id} onPointerDown={()=>s.select({kind:'paths',id:p.id})} onDblClick={()=>insertPoint({kind:'paths',id:p.id},p.points)} onDblTap={()=>insertPoint({kind:'paths',id:p.id},p.points)}>{p.kind==='river'?sampleSpline(p.points).map((point,i,all)=>{
 if(i===0)return null;const previous=all[i-1];const width=p.width*(1-.65*i/all.length);
 return <Group key={i}><Line points={[...previous,...point]} stroke={theme.river} strokeWidth={width} lineCap="round"/><Line points={[...previous,...point]} stroke={theme.highlight} strokeWidth={width*.45} lineCap="round"/></Group>;
 }):isCityPath(p.kind)?<CityRoad kind={p.kind} points={p.points} width={p.width} themeId={style}/>:<Line points={p.points} tension={.45} stroke={p.kind==='border'?theme.border:theme.road} strokeWidth={p.width} dash={p.dash} lineCap="round" lineJoin="round"/>}<Line name="editorOnly" points={p.kind==='river'?sampleSpline(p.points).flat():p.points} tension={p.kind==='river'?0:isCityPath(p.kind)?cityPathTension:.45} stroke="transparent" strokeWidth={1} hitStrokeWidth={Math.max(p.width+(isCityPath(p.kind)?(isCityWater(p.kind)?12:6):0),24/scale)}/></Group>;})}</Layer>
 <Layer {...props('stamps')}>{sortStamps(d.stamps).map(stamp=><Stamp key={stamp.id} stamp={s.selection?.kind==='stamps'&&s.selection.id===stamp.id?{...stamp,...s.stampPreview}:stamp} themeId={style} select={()=>s.select({kind:'stamps',id:stamp.id})} interactive={s.tool==='select'&&canEdit(d.layers,'stamps')}
   snap={dragSnap} onInteract={active=>{setInteracting(active);if(!active)setDragTile(null);}}
   onMove={(x,y)=>s.commit(doc=>{const item=doc.stamps.find(a=>a.id===stamp.id);if(!item||!canEdit(doc.layers,'stamps'))return;item.x=Math.max(0,Math.min(d.width,x));item.y=Math.max(0,Math.min(d.height,y));})}
   onTransformed={patch=>s.commit(doc=>{const item=doc.stamps.find(a=>a.id===stamp.id);if(!item||!canEdit(doc.layers,'stamps'))return;
     Object.assign(item,patch,{x:Math.max(0,Math.min(d.width,patch.x??item.x)),y:Math.max(0,Math.min(d.height,patch.y??item.y))});
     if(item.aspect===undefined)delete item.aspect;})}/>)}</Layer>
 <Layer {...props('labels')}>{d.labels.map(l=><MapLabel key={l.id} label={l} interactive={['text','select'].includes(s.tool)&&canEdit(d.layers,'labels')} select={()=>{labelHit.current=true;s.selectLabel(l.id);}} move={(x,y)=>s.commit(doc=>{const label=doc.labels.find(a=>a.id===l.id);if(!label||!canEdit(doc.layers,'labels'))return;label.x=Math.max(0,Math.min(d.width,x));label.y=Math.max(0,Math.min(d.height,y));})}/>)}{cursor&&!drawingShape&&['land','biome','stamp'].includes(s.tool)&&<Circle name="editorOnly" x={cursor.x} y={cursor.y} radius={s.tool==='stamp'?(s.stampMode==='single'?4/scale:Math.max(4/scale,s.stampSpread<0?s.radius:s.stampSpread)):s.radius} stroke={editable?'#fff4d1':'#ff9999'} strokeWidth={1.5/scale} dash={[4/scale,4/scale]} listening={false}/>}</Layer>
 <MapFrame document={d}/>
 {(storyRoutes.length>0||draftRoutePoints.length>0)&&<Layer name="editorOnly storyOverlay" listening={!suspended}>
  {storyRoutes.map(({route,active})=>{
   const points=route.points.flatMap(p=>[p.x,p.y]);
   if(points.length<4)return null;
   const selected=selectedRouteId===route.id;
   return <Group key={route.id} opacity={active?1:.28} onPointerDown={e=>{e.cancelBubble=true;onSelectStoryRoute?.(route.id);}}>
    <Line points={points} tension={.4} stroke={route.color} strokeWidth={(selected?4:3)/scale}
      dash={routeDash(route.strokeStyle,scale)} lineCap="round" lineJoin="round" hitStrokeWidth={18/scale}/>
    <Arrow points={points.slice(-4)} pointerLength={10/scale} pointerWidth={10/scale} fill={route.color} stroke={route.color} strokeWidth={1/scale} listening={false}/>
    {selected&&route.points.map((point,index)=><Circle key={route.id+':'+index} x={point.x} y={point.y} radius={5/scale}
      fill="#fff7da" stroke={route.color} strokeWidth={1.5/scale} listening={false}/>)}
   </Group>;
  })}
  {draftRoutePoints.length>0&&<>
   <Line points={draftRoutePoints.flatMap(p=>[p.x,p.y])} tension={.4} stroke="#ffe0a0" strokeWidth={3/scale}
     dash={[8/scale,6/scale]} lineCap="round" lineJoin="round" listening={false}/>
   {draftRoutePoints.map((point,index)=><Circle key={'draft:'+index} x={point.x} y={point.y} radius={5/scale}
     fill="#fff7da" stroke="#eac183" strokeWidth={1.5/scale}
     draggable={!suspended} onDragEnd={e=>onMoveDraftPoint?.(index,{...point,x:e.target.x(),y:e.target.y()})}/>)}
  </>}
 </Layer>}
 <Layer name="editorOnly"><Transformer ref={outline} listening={false} resizeEnabled={false} rotateEnabled={false} padding={4} borderStroke="#ffce70"/>
 <Transformer ref={handles} keepRatio shiftBehavior="inverted" flipEnabled={false}
   enabledAnchors={['top-left','top-right','bottom-left','bottom-right']} padding={3} ignoreStroke
   borderStroke={accent} borderStrokeWidth={1.5} anchorStroke={accent} anchorFill={surface} anchorStrokeWidth={1.5}
   anchorSize={10} anchorCornerRadius={5} rotateAnchorOffset={26} rotateAnchorCursor="grab"
   boundBoxFunc={(previous,next)=>Math.abs(next.width)<8||Math.abs(next.height)<8?previous:next}/>
 {gridCenter&&<Group listening={false} opacity={.32} clipFunc={context=>{context.arc(gridCenter.x,gridCenter.y,150,0,Math.PI*2);}}>
   {isoGridLines(gridCenter,150).map((points,index)=><Line key={index} points={points} stroke={accent} strokeWidth={.75/scale}/>)}
 </Group>}
 {placement&&<Stamp preview themeId={style} stamp={placement}/>}
 {guide&&<Group listening={false}>
   <Circle x={guide.x} y={guide.y} radius={9/scale} stroke={accent} strokeWidth={2/scale} opacity={.9}
     shadowColor={accent} shadowBlur={10} shadowOpacity={.9}/>
   <Circle x={guide.x} y={guide.y} radius={3.5/scale} fill={accent} shadowColor={accent} shadowBlur={14} shadowOpacity={1}/>
 </Group>}
 {path.length>0&&(s.tool==='path'&&isCityPath(s.pathKind)
   ? <CityRoad kind={s.pathKind} points={cursor&&!freehandPath?[...path,cursor.x,cursor.y]:path} width={s.cityRoadWidth} themeId={style}/>
   : <Line points={cursor&&!freehandPath?[...path,cursor.x,cursor.y]:path} closed={drawingShape&&path.length>=4} tension={drawingShape?0:.45} stroke="#fff2bf" strokeWidth={2/scale} dash={[6/scale,5/scale]} listening={false}/>)}
 {outlineTarget&&selectedOutline?.points.map((_,index)=>{
   if(index%2) return null;
   const points=pointDraft?.id===selectedOutline.id?pointDraft.points:selectedOutline.points;
   function coordinates(node:Konva.Node) {
     const next=selectedOutline!.points.slice();
     next[index]=Math.max(0,Math.min(d.width,node.x()));
     next[index+1]=Math.max(0,Math.min(d.height,node.y()));
     return next;
   }
   const remove=()=>s.changeOutlinePoint(outlineTarget,index,'remove');
   return <Circle key={selectedOutline.id+index} x={points[index]} y={points[index+1]} radius={5/scale} hitStrokeWidth={20/scale} fill="#fff7da" stroke="#724822" draggable
     onDblClick={remove} onDblTap={remove}
     // Alt+Click or right-click removes the point.
     onClick={e=>{if(e.evt.altKey)remove();}}
     onContextMenu={e=>{e.evt.preventDefault();e.cancelBubble=true;remove();}}
     onDragStart={e=>{if(e.evt?.altKey){e.target.stopDrag();return;}movingPoint.current=e.target;}}
     onDragMove={e=>setPointDraft({id:selectedOutline.id,points:coordinates(e.target)})}
     onDragEnd={e=>{
       if(movingPoint.current!==e.target)return;
       movingPoint.current=null;
       setPointDraft(null);
       s.changeOutlinePoint(outlineTarget,index,'move',{x:e.target.x(),y:e.target.y()});
     }}/>;
 })}
 {outlineTarget?.kind==='paths'&&selectedOutline&&!pointDraft&&splineMidpoints(selectedOutline.points,
   isCityPath((selectedOutline as MapDocument['paths'][number]).kind)?cityPathTension:(selectedOutline as MapDocument['paths'][number]).kind==='river'?0:.45)
   .map((mid,segment)=><Circle key={selectedOutline.id+':mid:'+segment} x={mid.x} y={mid.y} radius={4/scale} hitStrokeWidth={16/scale}
     fill={accent} opacity={.55} stroke="#724822" strokeWidth={1/scale} dash={[2/scale,2/scale]}
     onMouseEnter={e=>e.target.opacity(.95)} onMouseLeave={e=>e.target.opacity(.55)}
     onPointerDown={e=>{e.cancelBubble=true;}}
     onClick={e=>{if(e.evt.button===0)s.changeOutlinePoint(outlineTarget,segment*2+2,'insert',mid);}}
     onTap={()=>s.changeOutlinePoint(outlineTarget,segment*2+2,'insert',mid)}/>)}
 </Layer>
 </Stage></div>{selectedStampId&&!suspended&&<StampSelectionToolbar stage={stage} stampId={selectedStampId}
   hidden={interacting} layout={[d,s.stampPreview,width,s.zoom]}/>}{(path.length>0 || selectedOutline)&&actionHost.current&&createPortal(<div className="path-actions" role="group" aria-label="ویرایش خط یا شکل"><button className="primary-button" disabled={path.length>0&&path.length<minimumPoints} onClick={()=>path.length?finishPath():s.select(null)}>تأیید <kbd>Enter</kbd></button><button onClick={()=>{cancel();if(selectedOutline)s.select(null);}}>لغو <kbd>Esc</kbd></button></div>,actionHost.current)}</>;
}



