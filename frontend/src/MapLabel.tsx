import { useMemo } from 'react';
import { Shape, Text } from 'react-konva';
import type { MapLabel as Label } from './model';
export default function MapLabel({label:l,interactive,select,move}:{label:Label;interactive:boolean;select:()=>void;move:(x:number,y:number)=>void}) {
 const shaped=useMemo(()=>{
  if(!l.curved)return null;
  const canvas=document.createElement('canvas');const ctx=canvas.getContext('2d')!;const ratio=3;
  ctx.font=`${l.fontSize}px "${l.fontFamily}"`;const width=Math.ceil(ctx.measureText(l.text).width)+16;const height=l.fontSize*2+16;
  canvas.width=width*ratio;canvas.height=height*ratio;ctx.scale(ratio,ratio);ctx.font=`${l.fontSize}px "${l.fontFamily}"`;ctx.direction='rtl';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeStyle=l.halo;ctx.fillStyle=l.fill;ctx.strokeText(l.text,width/2,height/2);ctx.fillText(l.text,width/2,height/2);
  return {canvas,width,height,ratio};
 },[l.text,l.fontSize,l.fontFamily,l.fill,l.halo,l.curved]);
 const events={entityKind:'labels',entityId:l.id,mapLabel:true,onPointerDown:select,draggable:interactive,listening:interactive,onClick:select,onTap:select,onDragStart:select,onDragEnd:(e:import('konva').default.KonvaEventObject<DragEvent>)=>move(e.target.x(),e.target.y())};
 if(shaped){
  const arch=l.arch??24;
  const left=shaped.width/2;
  const top=shaped.height/2+Math.max(arch,0);
  return <Shape fill="#000" x={l.x} y={l.y} offsetX={left} offsetY={top} width={shaped.width} height={shaped.height+Math.abs(arch)} {...events} sceneFunc={ctx=>{
  ctx.save();ctx.translate(left,top);
  // Warp strips from one fully shaped RTL run, preserving cursive connections and BiDi order.
  const {canvas,width,height,ratio}=shaped;const arch=l.arch??24;
  for(let x=0;x<width;x++){const y=arch*(Math.pow((x-width/2)/(width/2),2)-1);ctx.drawImage(canvas,x*ratio,0,ratio,height*ratio,x-width/2,y-height/2,1.25,height);}
  ctx.restore();
 }} hitFunc={(ctx,shape)=>{ctx.beginPath();ctx.rect(0,0,shaped.width,shaped.height+Math.abs(arch));ctx.closePath();ctx.fillStrokeShape(shape);}}/>;
 }
 return <Text x={l.x} y={l.y} offsetX={180} offsetY={l.fontSize} width={360} text={l.text} direction="rtl" align="center" fontFamily={l.fontFamily} fontSize={l.fontSize} fill={l.fill} stroke={l.halo} strokeWidth={2} fillAfterStrokeEnabled {...events}/>;
}
