import { create } from 'zustand';
import { useEditor } from './store';
import { parseTemplate } from './template';
import { guestPlan,type ExportPlan,type ExportOptions } from './exportPolicy';
type User={id:string;displayName:string;email:string};
type Plan={id:string;nameFa:string;maxMaps:number;maxResolution:number;allowGrid:boolean;allowCommercialUse:boolean;watermark:boolean};
export type SavedMap={id:string;title:string;width:number;height:number;version:string;updatedAt:string;worldId?:string|null;mapJson?:string};
interface Account {token:string|null;user:User|null;plan:Plan|null;mapId:string|null;version:string|null;savedJson:string;logout:()=>void}
const storageKey='afsan.account.v1';
type StoredAccount={token:string;user:User;plan:Plan|null;mapId:string|null;version:string|null;savedJson:string};
function storage(){
 try{return typeof localStorage==='undefined'?null:localStorage;}catch{return null;}
}
function readStored():Partial<Account>{
 try{
  const raw=storage()?.getItem(storageKey);if(!raw)return{};
  const data=JSON.parse(raw) as Partial<StoredAccount>;
  if(typeof data.token!=='string'||!data.token||!data.user||typeof data.user.id!=='string')return{};
  return{
   token:data.token,
   user:data.user,
   plan:data.plan??null,
   mapId:typeof data.mapId==='string'?data.mapId:null,
   version:typeof data.version==='string'?data.version:null,
   savedJson:typeof data.savedJson==='string'?data.savedJson:'',
  };
 }catch{return{};}
}
function writeStored(state:Account){
 try{
  const store=storage();if(!store)return;
  if(!state.token||!state.user){store.removeItem(storageKey);return;}
  const payload:StoredAccount={token:state.token,user:state.user,plan:state.plan,mapId:state.mapId,version:state.version,savedJson:state.savedJson};
  store.setItem(storageKey,JSON.stringify(payload));
 }catch{/* Session can still work in-memory. */}
}
const cleared={token:null,user:null,plan:null,mapId:null,version:null,savedJson:''} as const;
export const useAccount=create<Account>()(set=>({
 ...cleared,
 ...readStored(),
 logout:()=>{try{storage()?.removeItem(storageKey);}catch{/* ignore */}set({...cleared});},
}));
useAccount.subscribe(state=>writeStored(state));
export async function api<T>(path:string,init:RequestInit={}):Promise<T>{
 const token=useAccount.getState().token;
 const response=await fetch('/api'+path,{...init,headers:{...(init.body instanceof FormData?{}:{'Content-Type':'application/json'}),...(token?{Authorization:`Bearer ${token}`} :{}),...init.headers}});
 if(init.signal?.aborted) throw new DOMException('The operation was aborted.','AbortError');
 if(!response.ok){
  if(response.status===401){if(useAccount.getState().token===token)useAccount.getState().logout();throw new Error('ورود نامعتبر یا منقضی است؛ دوباره وارد شوید.');}
  if(response.status===499) throw new DOMException('The operation was aborted.','AbortError');
  let message='درخواست ناموفق بود.';try{message=(await response.json()).message??message;}catch{}
  if(response.status===429)message='تعداد تلاش‌ها زیاد است؛ یک دقیقه دیگر تلاش کنید.';
  throw new Error(message);
 }
 if(response.status===204)return undefined as T;
 const text=await response.text();
 if(!text)return undefined as T;
 try{return JSON.parse(text) as T;}catch{throw new Error('پاسخ سرور نامعتبر بود.');}
}
export async function restoreSession(){
 const token=useAccount.getState().token;if(!token)return;
 try{
  const me=await api<{user:User;plan:Plan}>('/me');
  useAccount.setState({user:me.user,plan:me.plan});
 }catch{/* logout already ran on 401; other errors leave the cached session for retry. */}
}
export async function authenticate(mode:'login'|'register',email:string,password:string,displayName:string){
 const previous=useAccount.getState();
 const result=await api<{accessToken:string;user:User}>('/auth/'+mode,{method:'POST',body:JSON.stringify({email,password,displayName})});
 // Keep the open map identity when the same account re-authenticates in this browser.
 const sameUser=previous.user?.id===result.user.id;
 useAccount.setState({
  token:result.accessToken,
  user:result.user,
  mapId:sameUser?previous.mapId:null,
  version:sameUser?previous.version:null,
  savedJson:sameUser?previous.savedJson:'',
 });
 try{const me=await api<{user:User;plan:Plan}>('/me');useAccount.setState(me);}catch(e){useAccount.getState().logout();throw e;}
}
let saving=false;
export async function saveMap(copy=false,worldId?:string):Promise<SavedMap>{
 if(saving)throw new Error('ذخیره در حال انجام است.');
 const generation=useEditor.getState().generation;
 const account=useAccount.getState();if(!account.token)throw new Error('برای ذخیره وارد شوید.');
 saving=true;
 try{
 const doc=useEditor.getState().document;const json=JSON.stringify(doc);const id=copy?null:account.mapId;
 const result=await api<SavedMap>(id?'/maps/'+id:'/maps',{method:id?'PUT':'POST',body:JSON.stringify({title:doc.title,width:doc.width,height:doc.height,mapJson:json,version:id?account.version:null,copyFromMapId:copy?account.mapId:null,worldId:!id&&!copy?worldId:undefined})});
 if(useEditor.getState().generation!==generation||useAccount.getState().token!==account.token)throw new Error('نشست تغییر کرده است.');
 useAccount.setState({mapId:result.id,version:result.version,savedJson:json});return result;
 }finally{saving=false;}
}
export async function openMap(id:string){
 const editor=useEditor.getState();
 const token=useAccount.getState().token;const map=await api<SavedMap>('/maps/'+id);const doc=parseTemplate(JSON.parse(map.mapJson!));
 const current=useEditor.getState();
 if(current.generation!==editor.generation||current.document!==editor.document||useAccount.getState().token!==token)throw new Error('نقشه یا نشست تغییر کرده است. دوباره تلاش کنید.');
 useEditor.getState().loadTemplate(doc);useAccount.setState({mapId:id,version:map.version,savedJson:JSON.stringify(doc)});
}
export async function authorizeExport(options:ExportOptions):Promise<ExportPlan>{
 if(!useAccount.getState().token)return guestPlan;
 const map=await saveMap();return api<ExportPlan>(`/maps/${map.id}/exports/authorize`,{method:'POST',body:JSON.stringify({format:options.format,resolution:options.longEdge,grid:options.grid})});
}
