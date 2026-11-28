import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {useEditor} from './store';
import {readDraft,draftWriter} from './draft';
import starter from '../../docs/starter-map.json';
import {mapFrameStyle, type MapDocument} from './model';
import {resolveTheme,themes,labelPresets} from './themes';
import {blankMap} from './EditorControls';
import {parseTemplate} from './template';

const editor = useEditor.getState;
it('opens version 1 scenes without a frame and preserves frame changes through round-trip and history',()=>{
  const legacy = parseTemplate(structuredClone(starter));
  editor().loadTemplate(legacy);
  expect(mapFrameStyle(legacy)).toBe('none');
  editor().setFrameStyle('none');
  expect(editor().past).toHaveLength(0);
  editor().setFrameStyle('classic');
  editor().setFrameStyle('classic');
  expect(editor().past).toHaveLength(1);
  expect(mapFrameStyle(parseTemplate(JSON.parse(JSON.stringify(editor().document))))).toBe('classic');
  editor().setFrameStyle('ornate');
  expect(editor().past).toHaveLength(2);
  editor().undo();
  expect(mapFrameStyle(editor().document)).toBe('classic');
  editor().undo();
  expect(editor().document.frameStyle).toBeUndefined();
  editor().redo();
  editor().redo();
  expect(mapFrameStyle(editor().document)).toBe('ornate');
  editor().setFrameStyle('none');
  expect(mapFrameStyle(editor().document)).toBe('none');
});
beforeEach(()=>editor().loadTemplate(starter as MapDocument));
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();});
it.each(['stamps','paths','labels'] as const)('deletes one selected %s entity and respects layer locks',kind=>{
  const id=editor().document[kind][0].id;
  editor().select({kind,id}); editor().deleteSelected();
  expect(editor().past).toHaveLength(1);
  expect(editor().document[kind].some(item=>item.id===id)).toBe(false);
  editor().undo(); editor().select({kind,id}); editor().updateLayer(kind,{locked:true});
  editor().deleteSelected();
  expect(editor().document[kind].some(item=>item.id===id)).toBe(true);
  expect(editor().selection).toBeNull();
});
it('commits stamp flip once and restores the legacy stamp on undo',()=>{
  editor().select({kind:'stamps',id:starter.stamps[0].id});
  editor().updateStamp({flipX:true}); editor().updateStamp({flipX:true});
  expect(editor().past).toHaveLength(1);
  expect(editor().document.stamps[0].flipX).toBe(true);
  editor().undo(); expect(editor().document.stamps[0].flipX).toBeUndefined();
});
it('commits path reshaping, biome erasure and theme changes separately',()=>{
 const path=editor().document.paths[0];
 editor().movePathPoint(path.id,0,50,60);
 const erase={id:'erase',points:[40,55],radius:18,kind:'forest',mode:'erase' as const,opacity:1};
 editor().addBiomeStroke(erase);
 editor().setTheme('ink');editor().setTheme('ink');
 expect(editor().past).toHaveLength(3);
 const restored=parseTemplate(JSON.parse(JSON.stringify(editor().document)));
 expect(restored.paths[0].points.slice(0,2)).toEqual([50,60]);
 expect(restored.biomeStrokes?.at(-1)).toEqual(erase);
 expect(restored.themeId).toBe('ink');
 editor().undo();expect(editor().document.themeId).toBeUndefined();
 editor().undo();expect(editor().document.biomeStrokes).toBeUndefined();
 editor().undo();expect(editor().document.paths[0]).toEqual(path);
 editor().redo();expect(editor().document.paths[0].points[0]).toBe(50);
});
it('applies all four typography properties in one reversible edit',()=>{
 const label=editor().document.labels[0];
 editor().select({kind:'labels',id:label.id});
 editor().applyLabelPreset(labelPresets[1]);
 expect(editor().document.labels[0]).toEqual({...label,fontSize:32,fontFamily:'Noto Naskh Arabic',fill:themes.classic.ink,halo:themes.classic.paper});
 expect(editor().past).toHaveLength(1);editor().undo();
 expect(editor().document.labels[0]).toEqual(label);
});
it('reads legacy routes and preserves extension fields through edits',()=>{
 const legacy=parseTemplate({...starter,landmassStrokes:undefined,extra:{custom:true},themeId:'unknown'});
 editor().loadTemplate(legacy);editor().rename('جهان من');
 const doc=editor().document;
 expect(resolveTheme(doc.themeId)).toBe(themes.classic);
 expect(doc.extra).toEqual({custom:true});expect(doc.paths.some(p=>p.kind==='trade')).toBe(true);
});
it('creates valid empty and continent scenes in portrait dimensions',()=>{
  for(const continent of [true,false]){
    const doc=blankMap('جهان',1200,1800,continent);
    expect(parseTemplate(doc).landmassStrokes).toHaveLength(continent?1:0);
    expect(doc.stamps).toHaveLength(0);
  }
});
it('falls back when a syntactically valid draft has malformed nested scene data',()=>{
 vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify({...starter,paths:[{points:null}]})});
 expect(readDraft()).toBeNull();
});
it('restores scene content without saving account identity or edit history',()=>{
 vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify(starter)});
 expect(readDraft()).toEqual(starter);
});
it('debounces the latest scene, flushes immediately and survives storage failures',()=>{
  vi.useFakeTimers();
  const setItem=vi.fn(); const failed=vi.fn();
  vi.stubGlobal('localStorage',{setItem,getItem:()=>'{broken'});
  expect(readDraft()).toBeNull();
  const writer=draftWriter(failed);
  writer.schedule(editor().document);editor().rename('جدید');writer.schedule(editor().document);
  vi.advanceTimersByTime(499);expect(setItem).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);expect(JSON.parse(setItem.mock.calls[0][1]).title).toBe('جدید');
  writer.schedule(editor().document);setItem.mockImplementationOnce(()=>{throw Error();});
  writer.flush();expect(failed).toHaveBeenLastCalledWith(true);
  writer.flush();expect(failed).toHaveBeenLastCalledWith(false);
});
