import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {createCanvas} from '@napi-rs/canvas';
import starter from '../../docs/starter-map.json';
import type {MapDocument} from './model';
import {renderRegions,renderTerrain} from './terrain';
import {createParchmentPattern} from './components/canvas/landmassMask';
beforeEach(()=>vi.stubGlobal('document',{createElement:()=>createCanvas(1,1)}));
afterEach(()=>vi.unstubAllGlobals());
function scene():MapDocument {return {...structuredClone(starter),width:240,height:160,landmasses:[],biomes:[],landmassStrokes:[{points:[{x:120,y:80}],radius:45,roughness:0,mode:'add',seed:123}],biomeStrokes:[{id:'paint',points:[0,80,240,80],radius:25,kind:'forest',opacity:.5}]} as MapDocument;}
const pixel=(c:HTMLCanvasElement,x:number,y:number)=>[...c.getContext('2d')!.getImageData(x,y,1,1).data];
it('cuts an editable lake through both island land and biome paint',()=>{
 const d=scene();
 d.landmasses=[
  {id:'island',kind:'island',biome:'grassland',points:[20,30,220,30,220,125,20,125]},
  {id:'lake',kind:'water',biome:'grassland',points:[95,65,145,65,145,95,95,95]},
 ];
 const {mask,biomes}=renderTerrain(d);
 expect(pixel(mask,120,80)[3]).toBe(0);
 expect(pixel(biomes,120,80)[3]).toBe(0);
 expect(pixel(mask,160,80)[3]).toBe(255);
 expect(pixel(biomes,160,80)[3]).toBeGreaterThan(0);
});
it('clips political territory to land without coloring lakes or ocean',()=>{
 const d=scene();
 d.landmasses=[{id:'lake',kind:'water',biome:'grassland',points:[105,65,135,65,135,95,105,95]}];
 d.regions=[{id:'region',name:'قلمرو',color:'#9a3b63',opacity:.4,points:[20,20,220,20,220,140,20,140]}];
 const overlay=renderRegions(d,renderTerrain(d).mask)!;
 expect(pixel(overlay,25,30)[3]).toBe(0);
 expect(pixel(overlay,120,80)[3]).toBe(0);
 expect(pixel(overlay,150,80)[3]).toBeCloseTo(102,0);
});
it('feathers paint, erases seeded and painted biome coverage, and permits repaint',()=>{
 const d=scene();d.landmassStrokes![0].radius=75;
 const paint=d.biomeStrokes![0];paint.opacity=1;
 const original=renderTerrain(d);
 const edge=pixel(original.biomes,120,106)[3];
 expect(edge).toBeGreaterThan(0);expect(edge).toBeLessThan(255);
 d.biomes=[{kind:'snow',opacity:1,points:[80,40,160,40,160,120,80,120]}];
 d.biomeStrokes!.push({...paint,mode:'erase',radius:18,points:[120,80]});
 const erased=renderTerrain(d);
 expect(pixel(erased.mask,120,80)[3]).toBe(255);expect(pixel(erased.biomes,120,80)[3]).toBeLessThan(4);
 d.biomeStrokes!.push({...paint,kind:'desert'});
 expect(pixel(renderTerrain(d).biomes,120,80)[3]).toBeGreaterThan(250);
});
it('clips biome paint to the organic mask and respects erased interior water',()=>{
 const d=scene();d.landmassStrokes!.push({points:[{x:120,y:80}],radius:15,roughness:0,mode:'erase',seed:45});
 const {mask,biomes}=renderTerrain(d);
 expect(pixel(mask,120,80)[3]).toBe(0);expect(pixel(biomes,120,80)[3]).toBe(0);
 expect(pixel(mask,150,80)[3]).toBe(255);expect(pixel(biomes,150,80)[3]).toBeGreaterThan(0);
 expect(pixel(biomes,20,80)[3]).toBe(0);
});
it('renders live stroke previews without changing the saved mask or document',()=>{
 const d=scene();const saved=JSON.stringify(d);
 const preview=renderTerrain(d,{points:[{x:20,y:20}],radius:15,roughness:0,mode:'add',seed:9});
 expect(pixel(preview.mask,20,20)[3]).toBe(255);
 expect(pixel(renderTerrain(d).mask,20,20)[3]).toBe(0);expect(JSON.stringify(d)).toBe(saved);
});
it('replays seeded noise and parchment identically after redraws',()=>{
 const d=scene();d.landmassStrokes![0].roughness=.4;
 const bytes=(c:HTMLCanvasElement)=>c.getContext('2d')!.getImageData(0,0,c.width,c.height).data;
 expect(bytes(renderTerrain(d).mask)).toEqual(bytes(renderTerrain(d).mask));
 const original=bytes(renderTerrain(d).mask);d.landmassStrokes![0].seed=456;
 expect(bytes(renderTerrain(d).mask)).not.toEqual(original);
 expect(bytes(createParchmentPattern())).toEqual(bytes(createParchmentPattern()));
});
it('interpolates widely spaced brush points without gaps',()=>{
 const d=scene();d.landmassStrokes=[{points:[{x:20,y:80},{x:220,y:80}],radius:15,roughness:0,mode:'add',seed:0}];
 const {mask}=renderTerrain(d);for(let x=20;x<=220;x+=5)expect(pixel(mask,x,80)[3]).toBe(255);
});
