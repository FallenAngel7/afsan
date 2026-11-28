import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {api,authenticate,restoreSession,saveMap,useAccount} from './account';
import {useEditor} from './store';
const response=(body:unknown,status=200)=>({ok:status>=200&&status<300,status,json:async()=>body});
const storageKey='afsan.account.v1';
const memory=new Map<string,string>();
const fakeStorage={
 getItem:(key:string)=>memory.get(key)??null,
 setItem:(key:string,value:string)=>{memory.set(key,value);},
 removeItem:(key:string)=>{memory.delete(key);},
 clear:()=>{memory.clear();},
};
beforeEach(()=>{
 memory.clear();
 vi.stubGlobal('localStorage',fakeStorage);
 useAccount.getState().logout();
});
afterEach(()=>vi.unstubAllGlobals());
it('loads plan from the server after authentication and persists the token',async()=>{
 const fetch=vi.fn().mockResolvedValueOnce(response({accessToken:'test-token',user:{id:'a',displayName:'A',email:'a@example.invalid'}})).mockResolvedValueOnce(response({user:{id:'a',displayName:'A',email:'a@example.invalid'},plan:{maxMaps:3,maxResolution:2048,allowGrid:false,watermark:true}}));
 vi.stubGlobal('fetch',fetch);await authenticate('login','a@example.invalid','test-password','');
 expect(useAccount.getState().plan?.maxMaps).toBe(3);
 expect(fetch.mock.calls[1][1].headers.Authorization).toBe('Bearer test-token');
 expect(JSON.parse(memory.get(storageKey)!).token).toBe('test-token');
});
it('restores a cached session through /me',async()=>{
 useAccount.setState({token:'cached',user:{id:'a',displayName:'A',email:'a@example.invalid'},mapId:'map-1',version:'v1',savedJson:'{}'});
 const fetch=vi.fn().mockResolvedValue(response({user:{id:'a',displayName:'A',email:'a@example.invalid'},plan:{id:'p',nameFa:'پایه',maxMaps:5,maxResolution:2048,allowGrid:false,allowCommercialUse:false,watermark:true}}));
 vi.stubGlobal('fetch',fetch);await restoreSession();
 expect(useAccount.getState().plan?.maxMaps).toBe(5);
 expect(useAccount.getState().mapId).toBe('map-1');
 expect(fetch.mock.calls[0][0]).toBe('/api/me');
});
it('keeps map identity when the same user logs in again',async()=>{
 useAccount.setState({token:'old',user:{id:'a',displayName:'A',email:'a@example.invalid'},mapId:'map-1',version:'v1',savedJson:'{"schemaVersion":1}'});
 const fetch=vi.fn().mockResolvedValueOnce(response({accessToken:'fresh',user:{id:'a',displayName:'A',email:'a@example.invalid'}})).mockResolvedValueOnce(response({user:{id:'a',displayName:'A',email:'a@example.invalid'},plan:{maxMaps:3}}));
 vi.stubGlobal('fetch',fetch);await authenticate('login','a@example.invalid','test-password','');
 expect(useAccount.getState().mapId).toBe('map-1');
 expect(useAccount.getState().token).toBe('fresh');
});
it('sends the current row version and preserves it when a save conflicts',async()=>{
 useAccount.setState({token:'token',mapId:'map',version:'old-version'});
 const fetch=vi.fn().mockResolvedValue(response({message:'stale'},409));vi.stubGlobal('fetch',fetch);
 await expect(saveMap()).rejects.toThrow('stale');
 expect(JSON.parse(fetch.mock.calls[0][1].body).version).toBe('old-version');
 expect(useAccount.getState().version).toBe('old-version');
});
it('updates saved metadata only after a successful save',async()=>{
 useAccount.setState({token:'token'});vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response({id:'map',version:'new-version'})));
 await saveMap();expect(useAccount.getState().savedJson).toBe(JSON.stringify(useEditor.getState().document));expect(useAccount.getState().version).toBe('new-version');
});
it('expires authentication and map identity on a 401',async()=>{
 useAccount.setState({token:'expired',mapId:'map'});vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response({},401)));
 await expect(api('/maps')).rejects.toThrow();expect(useAccount.getState().token).toBeNull();expect(useAccount.getState().mapId).toBeNull();
 expect(memory.get(storageKey)).toBeUndefined();
});
