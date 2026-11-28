import { resolveTheme, type ThemeId } from '../../themes';
import { useMemo } from 'react';
import { Layer, Shape } from 'react-konva';
import { createParchmentPattern, paintLandmassStrokes } from './landmassMask';
export interface LandmassBrushStroke {
 points:{x:number;y:number}[];
 radius:number;
 roughness:number;
 mode:'add'|'erase';
 seed:number;
}
interface Landmass25DLayerProps {
 width:number; height:number; strokes:LandmassBrushStroke[]; activeStroke:LandmassBrushStroke|null;
 /** Shared silhouette also clips biomes and preserves legacy maps. */
 themeId?:ThemeId;
 mask?:HTMLCanvasElement;
 oceanStyle?:{visible:boolean;opacity:number};
 landStyle?:{visible:boolean;opacity:number};
}
function makeCanvas(width:number,height:number){const c=document.createElement('canvas');c.width=width;c.height=height;return c;}
export function Landmass25DLayer({width,height,strokes,activeStroke,mask,themeId,oceanStyle,landStyle}:Landmass25DLayerProps){
 const theme=resolveTheme(themeId);
 const parchmentTile=useMemo(()=>createParchmentPattern(),[]);
 const maskCanvas=useMemo(()=>{
  if(mask)return mask;
  const c=makeCanvas(width,height);paintLandmassStrokes(c.getContext('2d')!,activeStroke?[...strokes,activeStroke]:strokes);return c;
 },[width,height,mask,strokes,activeStroke]);
 const fillCanvas=useMemo(()=>{
  const c=makeCanvas(width,height),ctx=c.getContext('2d')!;
  ctx.drawImage(maskCanvas,0,0);ctx.globalCompositeOperation='source-in';
  const gradient=ctx.createLinearGradient(0,0,0,height);gradient.addColorStop(0,theme.land[0]);gradient.addColorStop(.5,theme.land[1]);gradient.addColorStop(1,theme.land[2]);
  ctx.fillStyle=gradient;ctx.fillRect(0,0,width,height);
  const pattern=ctx.createPattern(parchmentTile,'repeat');
  if(pattern){ctx.globalCompositeOperation='multiply';ctx.globalAlpha=theme.grain;ctx.fillStyle=pattern;ctx.fillRect(0,0,width,height);}
  // Multiplication can paint outside the silhouette: clip again, then reset state.
  ctx.globalAlpha=1;ctx.globalCompositeOperation='destination-in';ctx.drawImage(maskCanvas,0,0);ctx.globalCompositeOperation='source-over';return c;
 },[width,height,maskCanvas,parchmentTile,theme]);
 return <>
 <Layer listening={false} {...oceanStyle}><Shape sceneFunc={ctx=>{
  const sea=ctx.createRadialGradient(width*.5,height*.45,width*.1,width*.5,height*.5,width*.85);sea.addColorStop(0,theme.sea[0]);sea.addColorStop(1,theme.sea[1]);ctx.fillStyle=sea;ctx.fillRect(0,0,width,height);
  const pattern=ctx.createPattern(parchmentTile,'repeat');if(pattern){ctx.save();ctx.globalCompositeOperation='multiply';ctx.globalAlpha=theme.grain*.5;ctx.fillStyle=pattern;ctx.fillRect(0,0,width,height);ctx.restore();}
  const vignette=ctx.createRadialGradient(width*.5,height*.5,width*.32,width*.5,height*.5,width*.78);vignette.addColorStop(0,'rgba(0,0,0,0)');vignette.addColorStop(1,`rgba(10,12,18,${theme.vignette})`);ctx.fillStyle=vignette;ctx.fillRect(0,0,width,height);
 }}/></Layer>
 <Layer listening={false} {...landStyle}><Shape sceneFunc={ctx=>{
  ctx.save();ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;
  ctx.shadowBlur=42;ctx.shadowColor=theme.shore[0];ctx.drawImage(maskCanvas,0,0);
  ctx.shadowBlur=16;ctx.shadowColor=theme.shore[1];ctx.drawImage(maskCanvas,0,0);
  ctx.shadowBlur=4;ctx.shadowColor=theme.shore[2];ctx.drawImage(maskCanvas,0,0);ctx.restore();
  ctx.save();ctx.shadowBlur=0;ctx.shadowOffsetX=0;
  ctx.shadowOffsetY=12;ctx.shadowColor=theme.cliff[0];ctx.drawImage(maskCanvas,0,0);
  ctx.shadowOffsetY=6;ctx.shadowColor=theme.cliff[1];ctx.drawImage(maskCanvas,0,0);ctx.restore();
  ctx.drawImage(fillCanvas,0,0);
 }}/></Layer>
 </>;
}
