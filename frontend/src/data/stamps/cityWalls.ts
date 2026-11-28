import type { MapDocument } from '../../model';
import { ground } from './citySvg';

type Stamp=MapDocument['stamps'][number];
const wallSockets:Record<string, [number,number][]> = {
 'city-wall-straight':[[-44,0],[44,0]],
 'city-wall-corner':[[-32,-16],[29,28]],
};
const roadSockets:Record<string,[number,number][]>={
 'city-cobblestone':[[-40,-7],[40,-7]],
 'city-dirt-alley':[[-40,-7],[40,-7]],
};
const sockets:Record<string,[number,number][]>={
 ...roadSockets,
 ...wallSockets,
 'city-gate':[[-42,0],[42,0]],
 'city-watchtower':[[-15,0],[15,0],[0,-15],[0,15]],
};
export const isCityWall=(id:string)=>Object.hasOwn(wallSockets,id);
export const isCityRoadStamp=(id:string)=>Object.hasOwn(roadSockets,id);
export const isChainStamp=(id:string)=>isCityWall(id)||isCityRoadStamp(id);
function endpoints(stamp:Stamp){
 return sockets[stamp.assetId].map(([x,z])=>{
   const [u,v]=ground(x,z,stamp.rotation);
   return {x:stamp.x+u*stamp.scale*(stamp.flipX?-1:1), y:stamp.y+v*stamp.scale};
 });
}
export function snapCityStamp(stamp:Stamp,placed:Stamp[]){
 if(!Object.hasOwn(sockets,stamp.assetId))return stamp;
 let result=stamp, distance=16*stamp.scale;
 const road=isCityRoadStamp(stamp.assetId);
 for(const existing of placed){
   if(road ? !isCityRoadStamp(existing.assetId)
      : !Object.hasOwn(sockets,existing.assetId)||(!isCityWall(stamp.assetId)&&!isCityWall(existing.assetId)))continue;
   const step=road?180:90;
   const rotation=existing.rotation+Math.round((stamp.rotation-existing.rotation)/step)*step;
   const aligned={...stamp,rotation};
   for(const a of endpoints(aligned))for(const b of endpoints(existing)){
     const dx=b.x-a.x,dy=b.y-a.y,error=Math.hypot(dx,dy);
     if(error>=distance)continue;
     const x=stamp.x+dx,y=stamp.y+dy;
     if(Math.hypot(x-existing.x,y-existing.y)<.1)continue;
     result={...aligned,x,y};distance=error;
   }
 }
 return result;
}
