import {expect,it} from 'vitest';
import starter from '../../docs/starter-map.json';
import {parseTemplate} from './template';
it('accepts the seeded version and rejects missing layers and oversized maps',()=>{
 expect(parseTemplate(starter).title).toBe(starter.title);
 expect(()=>parseTemplate({...starter,width:99999})).toThrow();
 expect(()=>parseTemplate({...starter,layers:[]})).toThrow();
 expect(()=>parseTemplate({...starter,schemaVersion:3})).toThrow();
});

it('validates organic strokes and keeps legacy polygon scenes readable',()=>{
 expect(parseTemplate(starter).landmassStrokes).toHaveLength(2);
 expect(()=>parseTemplate({...starter,landmassStrokes:[{...starter.landmassStrokes[0],roughness:1}]})).toThrow();
 const legacy={...starter,landmassStrokes:undefined,landmasses:[{id:'old',points:[0,0,100,0,100,100],biome:'grassland'}]};
 expect(parseTemplate(legacy).landmasses).toHaveLength(1);
});
