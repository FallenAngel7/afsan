import { cityGroundArtIds } from './data/stamps/cityStamps';
export type Point = { x: number; y: number };
export function shorelinePoints(points:number[], rounded?:boolean) {
 if(!rounded)return points;
 const outline:number[]=[];
 for(let index=0;index<points.length;index+=2){
  const previous=(index+points.length-2)%points.length;
  const next=(index+2)%points.length;
  const x=points[index],y=points[index+1];
  const entryX=x+(points[previous]-x)*.22,entryY=y+(points[previous+1]-y)*.22;
  const exitX=x+(points[next]-x)*.22,exitY=y+(points[next+1]-y)*.22;
  for(let step=0;step<=6;step++){
   const t=step/6,u=1-t;
   outline.push(u*u*entryX+2*u*t*x+t*t*exitX,u*u*entryY+2*u*t*y+t*t*exitY);
  }
 }
 return outline;
}
export function nearestSegmentInsertion(points:number[], point:Point, closed:boolean) {
 let index=2;
 let best=Infinity;
 for(let i=0;i<points.length-(closed?0:2);i+=2){
  const next=(i+2)%points.length;
  const x=points[i],y=points[i+1],dx=points[next]-x,dy=points[next+1]-y;
  const lengthSquared=dx*dx+dy*dy;
  const t=lengthSquared?Math.max(0,Math.min(1,((point.x-x)*dx+(point.y-y)*dy)/lengthSquared)):0;
  const distance=Math.hypot(point.x-x-t*dx,point.y-y-t*dy);
  if(distance<best){best=distance;index=i+2;}
 }
 return index;
}
export function spacedPoints(a: Point, b: Point, spacing: number): Point[] {
 const distance = Math.hypot(b.x-a.x,b.y-a.y);
 const count = Math.floor(distance / spacing);
 return Array.from({length:count},(_,i)=>({x:a.x+(b.x-a.x)*(i+1)*spacing/distance,y:a.y+(b.y-a.y)*(i+1)*spacing/distance}));
}
export function organicPoints(points: number[], jitter: number): number[] {
 return points.map((v,i)=>v + Math.sin(i * 2.399 + points[0] * .03) * jitter);
}
export function canEdit(layers: {id:string;visible:boolean;locked:boolean}[], id:string) {
 return layers.some(l=>l.id===id && l.visible && !l.locked);
}
// Manual draw-order tiers (from the floating toolbar) outrank any y difference; ground pieces keep their own sub-layer.
const tier=1e6, groundDepth=-1e9;
export function sortStamps<T extends {y:number;scale:number;assetId?:string;z?:number}>(stamps:T[]): T[] {
 const depth=(stamp:T)=>{
   const offset=(stamp.z??0)*tier;
   if(stamp.assetId==='city-cobblestone'||stamp.assetId==='city-dirt-alley'||cityGroundArtIds.has(stamp.assetId??''))return groundDepth+offset/100;
   return offset+(stamp.assetId?.startsWith('city-')?stamp.y:stamp.y+8*stamp.scale);
 };
 return [...stamps].sort((a,b)=>depth(a)-depth(b));
}

// Sample a Catmull-Rom spline so river segments can vary in width.
export function sampleSpline(points:number[], steps=10): number[][] {
 const pairs=Array.from({length:points.length/2},(_,i)=>[points[i*2],points[i*2+1]]);
 if(pairs.length<2)return [];
 const output:number[][]=[];
 for(let i=0;i<pairs.length-1;i++) {
  const a=pairs[Math.max(0,i-1)], b=pairs[i], c=pairs[i+1], d=pairs[Math.min(pairs.length-1,i+2)];
  for(let j=0;j<steps;j++){const t=j/steps;output.push([0,1].map(k=>.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t)));}
 }
 output.push(pairs.at(-1)!);return output;
}
