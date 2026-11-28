import type { MapDocument } from './model';
export function parseTemplate(value:unknown):MapDocument {
 if(!value||typeof value!=='object')throw new Error('Invalid template');
 const d=value as MapDocument;
 if(d.schemaVersion!==1||!Number.isFinite(d.width)||!Number.isFinite(d.height)||d.width<1||d.height<1||d.width>8192||d.height>8192)throw new Error('Invalid dimensions');
 for(const key of ['landmasses','paths','stamps','labels','layers'])if(!Array.isArray(d[key]))throw new Error('Invalid scene');
 for(const id of ['ocean','land','biomes','paths','stamps','labels'])if(!d.layers.some(l=>l.id===id&&typeof l.visible==='boolean'&&typeof l.locked==='boolean'&&Number.isFinite(l.opacity)))throw new Error('Invalid layers');
 if(d.landmasses.some(shape=>!shape||typeof shape.id!=='string'||!Array.isArray(shape.points)||
   shape.points.length<6||shape.points.length%2||!shape.points.every(Number.isFinite)||
   (shape.rounded!==undefined&&typeof shape.rounded!=='boolean')||
   (shape.kind!==undefined&&shape.kind!=='island'&&shape.kind!=='water')))throw new Error('Invalid shoreline');
 if(d.regions!==undefined&&(!Array.isArray(d.regions)||
   !d.layers.some(layer=>layer.id==='regions'&&typeof layer.visible==='boolean'&&typeof layer.locked==='boolean'&&Number.isFinite(layer.opacity))||
   d.regions.some(region=>!region||typeof region.id!=='string'||typeof region.name!=='string'||region.name.length>80||
     !/^#[0-9a-f]{6}$/i.test(region.color)||!Number.isFinite(region.opacity)||region.opacity<0||region.opacity>1||
     !Array.isArray(region.points)||region.points.length<6||region.points.length%2||!region.points.every(Number.isFinite)||
     (region.label!==undefined&&(!Number.isFinite(region.label?.x)||!Number.isFinite(region.label?.y))))))throw new Error('Invalid regions');
 if(d.landmassStrokes!==undefined){
  if(!Array.isArray(d.landmassStrokes)||d.landmassStrokes.some(s=>!['add','erase'].includes(s.mode)||!Number.isFinite(s.seed)||!Number.isFinite(s.radius)||s.radius<1||s.radius>120||!Number.isFinite(s.roughness)||s.roughness<0||s.roughness>.45||!Array.isArray(s.points)||s.points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y))))throw new Error('Invalid landmass strokes');
 }
 return d;
}
export async function fetchTemplate(signal:AbortSignal):Promise<MapDocument> {
 const response=await fetch('/api/templates',{signal});if(!response.ok)throw new Error('Template unavailable');
 const rows=await response.json();if(!Array.isArray(rows)||!rows.length)throw new Error('Template unavailable');
 return parseTemplate(JSON.parse(rows[0].mapJson));
}
