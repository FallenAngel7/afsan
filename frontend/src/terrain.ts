import {resolveTheme} from './themes';
import {paintLandmassStrokes} from './components/canvas/landmassMask';
import type {LandmassBrushStroke} from './components/canvas/Landmass25DLayer';
import type { MapDocument } from './model';
import { organicPoints, shorelinePoints } from './geometry';
import { cityTexture, texturePattern } from './cityTextures';
export const biomeColors: Record<string,string> = {grassland:'#a6bc79', desert:'#dfbf7c', snow:'#e0eeee', forest:'#366d4b', volcanic:'#705052', park:'#8fb06a'};
function canvas(d:MapDocument,scale=1) { const c=document.createElement('canvas'); c.width=Math.ceil(d.width*scale);c.height=Math.ceil(d.height*scale);return c; }
function polygon(ctx:CanvasRenderingContext2D,points:number[]) { ctx.beginPath();ctx.moveTo(points[0],points[1]);for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);ctx.closePath(); }
export function renderRegions(d:MapDocument,mask:HTMLCanvasElement) {
 if(!d.regions?.length)return undefined;
 const result=canvas(d),ctx=result.getContext('2d')!;
 ctx.lineWidth=2;
 ctx.lineJoin='round';
 for(const region of d.regions){
  polygon(ctx,region.points);
  ctx.fillStyle=ctx.strokeStyle=region.color;
  ctx.globalAlpha=region.opacity;
  ctx.fill();
  ctx.globalAlpha=Math.min(1,region.opacity*2);
  ctx.stroke();
 }
 ctx.globalAlpha=1;
 ctx.globalCompositeOperation='destination-in';
 ctx.drawImage(mask,0,0);
 return result;
}
function stroke(ctx:CanvasRenderingContext2D,points:number[],radius:number) {
 ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=radius*2;
 ctx.beginPath();ctx.moveTo(points[0],points[1]);for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
 if(points.length===2){ctx.arc(points[0],points[1],radius,0,Math.PI*2);ctx.fill();}else ctx.stroke();
}
export function renderTerrain(d:MapDocument,activeStroke:LandmassBrushStroke|null=null,scale=1) {
 const colors:Record<string,string>=resolveTheme(d.themeId).biomes;
 const mask=canvas(d,scale),ctx=mask.getContext('2d')!;
 ctx.scale(scale,scale);
 for(const shape of d.landmasses) {
  if(shape.kind==='water')continue;
  ctx.fillStyle=biomeColors[shape.biome]??biomeColors.grassland;
  polygon(ctx,shorelinePoints(shape.points,shape.rounded));ctx.fill();
 }
 d.landStrokes?.forEach(s=>{ctx.globalCompositeOperation=s.erase?'destination-out':'source-over';ctx.fillStyle=ctx.strokeStyle=biomeColors.grassland;stroke(ctx,organicPoints(s.points,s.jitter),s.radius);});
 paintLandmassStrokes(ctx,activeStroke?[...(d.landmassStrokes??[]),activeStroke]:(d.landmassStrokes??[]));
 ctx.globalCompositeOperation='destination-out';
 for(const shape of d.landmasses) {
  if(shape.kind==='water'){polygon(ctx,shorelinePoints(shape.points,shape.rounded));ctx.fill();}
 }
 const biomes=canvas(d,scale),b=biomes.getContext('2d')!;
 b.scale(scale,scale);
 const seeded=d.biomes as {points:number[];kind:string;opacity:number}[]|undefined;
 seeded?.forEach(s=>{b.filter='blur(6px)';b.globalAlpha=s.opacity;b.fillStyle=colors[s.kind]??colors.forest;polygon(b,s.points);b.fill();});
  d.biomeStrokes?.forEach(s=>{
  // چمنزار و پارک: the hand-drawn grass tile, 55–75% opaque with a wide feathered edge so patches melt into the land.
  const tile=s.kind==='park'&&s.mode!=='erase'?cityTexture('grass',d.themeId):undefined;
  b.globalCompositeOperation=s.mode==='erase'?'destination-out':'source-over';
  b.globalAlpha=tile ? .55+.2*Math.max(0,Math.min(1,s.opacity)) : s.opacity;
  b.strokeStyle=b.fillStyle=(tile&&texturePattern(b,tile))||colors[s.kind]||colors.forest;
  b.filter=`blur(${Math.max(1,s.radius*(tile ? .3 : .18))}px)`;
  stroke(b,s.points,s.radius);
 });
 b.filter='none';b.globalAlpha=1;b.shadowBlur=0;b.globalCompositeOperation='destination-in';b.setTransform(1,0,0,1,0,0);b.drawImage(mask,0,0);
 return {biomes,mask};
}
