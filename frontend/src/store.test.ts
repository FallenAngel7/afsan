import {cityRoadKind, cityRoadWidths, type MapDocument} from './model';
import { beforeEach, describe, expect, it } from 'vitest';
import { useEditor } from './store';
import starter from '../../docs/starter-map.json';
beforeEach(()=>useEditor.setState({ document: structuredClone(starter) as MapDocument, past: [], future: [], zoom: 1, radius: 32 }));
describe('editor history',()=>{
 it('restores layer visibility and title across undo and redo',()=>{
  const original=useEditor.getState().document.title;
  useEditor.getState().rename('سرزمین تازه');
  useEditor.getState().updateLayer('land',{visible:false});
  useEditor.getState().undo();
  expect(useEditor.getState().document.layers.find(l=>l.id==='land')?.visible).toBe(true);
  expect(useEditor.getState().document.title).toBe('سرزمین تازه');
  useEditor.getState().undo(); expect(useEditor.getState().document.title).toBe(original);
  useEditor.getState().redo(); expect(useEditor.getState().document.title).toBe('سرزمین تازه');
 });
 it('clears redo after a divergent edit, ignores no-ops, and keeps snapshots isolated',()=>{
  useEditor.getState().rename('الف'); const snapshot=useEditor.getState().document;
  useEditor.getState().updateLayer('land',{locked:true});
  expect(snapshot.layers.find(l=>l.id==='land')?.locked).toBe(false);
  useEditor.getState().undo(); useEditor.getState().rename('ب');
  expect(useEditor.getState().future).toHaveLength(0);
  const count=useEditor.getState().past.length; useEditor.getState().rename('ب');
  expect(useEditor.getState().past).toHaveLength(count);
 });
 it('bounds history and keeps view settings outside document history',()=>{
  for(let i=0;i<110;i++)useEditor.getState().rename(`جهان ${i}`);
  expect(useEditor.getState().past).toHaveLength(100);
  useEditor.getState().setZoom(20); useEditor.getState().setRadius(-3);
  expect(useEditor.getState().zoom).toBe(2); expect(useEditor.getState().radius).toBe(3);
  expect(useEditor.getState().past).toHaveLength(100);
 });
});

it('undoes a whole land gesture and resets optional paint data',()=>{
 useEditor.getState().commit(d=>{d.landStrokes=[{id:'stroke',points:[10,20,30,40],radius:20,erase:false,jitter:2}];});
 useEditor.getState().undo(); expect(useEditor.getState().document.landStrokes).toBeUndefined();
 useEditor.getState().redo();expect(useEditor.getState().document.landStrokes).toHaveLength(1);
 useEditor.getState().reset();expect(useEditor.getState().document.landStrokes).toBeUndefined();
});

it('restores label content and curvature with undo and redo',()=>{
 const original=useEditor.getState().document.labels[0].text;
 useEditor.getState().commit(d=>{d.labels[0].text='سرزمین ۱۲ · East';d.labels[0].curved=true;d.labels[0].arch=40;});
 useEditor.getState().undo();expect(useEditor.getState().document.labels[0].text).toBe(original);
 useEditor.getState().redo();expect(useEditor.getState().document.labels[0]).toMatchObject({text:'سرزمین ۱۲ · East',arch:40});
});

it('commits a seeded organic gesture as one undoable saved document change',()=>{
 const original=useEditor.getState().document.landmassStrokes!.length;
 const stroke={points:[{x:100,y:100},{x:160,y:140}],radius:40,roughness:.3,mode:'add' as const,seed:412};
 useEditor.getState().setActiveLandmassStroke(stroke);
 expect(useEditor.getState().past).toHaveLength(0);
 expect(useEditor.getState().document.landmassStrokes).toHaveLength(original);
 useEditor.getState().commit(d=>{(d.landmassStrokes??=[]).push(stroke);});
 expect(useEditor.getState().activeLandmassStroke).toBeNull();
 expect(JSON.parse(JSON.stringify(useEditor.getState().document)).landmassStrokes.at(-1)).toEqual(stroke);
 useEditor.getState().undo();expect(useEditor.getState().document.landmassStrokes).toHaveLength(original);
 useEditor.getState().redo();expect(useEditor.getState().document.landmassStrokes).toHaveLength(original+1);
});

it('keeps city tool settings out of history and restores saved city edits on redo',()=>{
 const original=useEditor.getState().document;
 useEditor.getState().rename('شهر تازه');
 useEditor.getState().undo();
 const s=useEditor.getState();
 s.settings({asset:'city-cottage',autoHouseVariant:true,cityRoadWidth:cityRoadWidths.alley});
 s.rotatePlacement(15);
 expect(useEditor.getState().past).toHaveLength(0);
 expect(useEditor.getState().future).toHaveLength(1);
 const {asset,placementRotation}=useEditor.getState();
 const stamp={id:'house',assetId:asset,x:100,y:120,scale:1,rotation:placementRotation};
 const road={id:'alley',kind:cityRoadKind,points:[100,150,130,155,170,150],width:cityRoadWidths.alley};
 s.commit(doc=>doc.stamps.push(stamp));
 s.commit(doc=>doc.paths.push(road));
 s.setTheme('dark');
 s.undo();
 s.undo();
 s.undo();
 expect(useEditor.getState().document).toEqual(original);
 s.redo();
 s.redo();
 s.redo();
 expect(useEditor.getState().document.stamps.at(-1)).toEqual(stamp);
 expect(useEditor.getState().document.paths.at(-1)).toEqual(road);
 expect(useEditor.getState().document.themeId).toBe('dark');
});
