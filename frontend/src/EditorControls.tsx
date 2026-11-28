import { FilePlus2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useEditor, type Selection } from './store';
import { useAccount } from './account';
import type { MapDocument } from './model';
import { useActionDialog } from './ActionDialog';

const sizes = [[1200,720],[1200,1800],[1920,1080]] as const;
export function blankMap(title: string, width: number, height: number, continent: boolean): MapDocument {
  const radius = Math.min(120, Math.round(Math.min(width,height)*.16));
  return {
    schemaVersion:1, title, width, height, ocean:{colors:['#184e68','#0b2538'],texture:'grain'},
    layers:['ocean','land','biomes','paths','stamps','labels'].map(id=>({id,visible:true,locked:false,opacity:1})),
    landmasses:[], paths:[], stamps:[], labels:[],
    landmassStrokes:continent ? [{radius,seed:86,roughness:.24,mode:'add',
      points:[[.35,.5],[.46,.43],[.55,.54],[.65,.48]].map(([x,y])=>({x:x*width,y:y*height}))}] : [],
  };
}
export function NewMap() {
  const dialog = useRef<HTMLDialogElement>(null);
  const ask = useActionDialog();
  return <><button className="header-button new-map-button" aria-label="نقشه جدید" title="نقشه جدید" onClick={()=>dialog.current?.showModal()}><FilePlus2 size={16}/><span>نقشه جدید</span></button>
    <dialog ref={dialog} aria-labelledby="new-map-title">
    <h2 id="new-map-title">نقشه جدید</h2>
    <MapSetupForm onCancel={() => dialog.current?.close()} onCreate={async document => {
      const editor = useEditor.getState();
      const saved = useAccount.getState().savedJson;
      if ((editor.past.length || saved && saved!==JSON.stringify(editor.document) || !saved && editor.generation>0)
        && !await ask({
          title: 'جایگزینی نقشهٔ کنونی',
          message: 'نقشهٔ جدید جای نقشهٔ کنونی را در ویرایشگر می‌گیرد. ویرایش‌های ذخیره‌نشده کنار گذاشته می‌شوند.',
          actionLabel: 'جایگزینی و ساخت نقشه',
        })) return;
      editor.loadTemplate(document);
      useAccount.setState({mapId:null,version:null,savedJson:''});
      editor.setZoom(1);
      dialog.current?.close();
    }}/></dialog></>;
}

export function MapSetupForm({ onCreate, onCancel, onChange }: {
  onCreate: (document: MapDocument) => void;
  onCancel: () => void;
  onChange?: () => void;
}) {
  return <form onChange={onChange} onSubmit={event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const [width, height] = sizes[Number(fields.get('size'))];
    onCreate(blankMap(String(fields.get('title')).trim() || 'نقشهٔ تازه', width, height, fields.get('base') === 'land'));
  }}>
      <label>نام نقشه<input name="title" defaultValue="نقشهٔ تازه" maxLength={240}/></label>
      <label>اندازه<select name="size"><option value="0">استاندارد · ۱۲۰۰ × ۷۲۰</option><option value="1">صفحهٔ کتاب · ۱۲۰۰ × ۱۸۰۰</option><option value="2">عریض · ۱۹۲۰ × ۱۰۸۰</option></select></label>
      <label>زمین آغازین<select name="base"><option value="ocean">اقیانوس خالی</option><option value="land">قارهٔ مرکزی</option></select></label>
      <div className="world-actions"><button className="primary-button" type="submit">ساخت نقشه</button>
        <button className="secondary-button" type="button" onClick={onCancel}>لغو</button></div>
    </form>;
}

function StampRange({field,value,min,max,step,label}:{field:'scale'|'rotation';value:number;min:number;max:number;step:number;label:string}) {
  const [preview,setPreview] = useState<number|null>(null);
  const finish = (input: HTMLInputElement) => {
    if(preview===null)return;
    useEditor.getState().updateStamp({[field]:input.valueAsNumber});
    setPreview(null);
    useEditor.setState({stampPreview:null});
  };
  return <label>{label}<input type="range" min={min} max={max} step={step} value={preview??value}
    onChange={e=>{const next=e.target.valueAsNumber;setPreview(next);useEditor.setState({stampPreview:{[field]:next}});}}
    onPointerUp={e=>finish(e.currentTarget)} onKeyUp={e=>finish(e.currentTarget)} onBlur={e=>{if(preview!==null)finish(e.currentTarget);}}
    onPointerCancel={()=>{setPreview(null);useEditor.setState({stampPreview:null});}}/></label>;
}
export function EntityInspector({selection}:{selection:Selection|null}) {
  const s=useEditor();
  if (!selection) return <p>یک مهر، نوشته، مسیر، قلمرو یا خط ساحلی را انتخاب کنید.</p>;
  const stamp = selection.kind==='stamps' && s.document.stamps.find(item=>item.id===selection.id);
  const path = selection.kind==='paths' && s.document.paths.find(item=>item.id===selection.id);
  const shore = selection.kind==='landmasses' && s.document.landmasses.find(item=>item.id===selection.id);
  const region = selection.kind==='regions' && s.document.regions?.find(item=>item.id===selection.id);
  return <>{stamp && <>
    <StampRange field="scale" label="اندازهٔ مهر" value={stamp.scale} min={0.1} max={4} step={.01}/>
    <StampRange field="rotation" label="چرخش مهر" value={stamp.rotation} min={-180} max={180} step={1}/>
    <label><input type="checkbox" checked={stamp.flipX??false} onChange={e=>s.updateStamp({flipX:e.target.checked})}/> وارونه‌سازی افقی</label>
  </>}{path && <label>ضخامت مسیر<input type="number" min={1} max={48} step={1}
    key={path.width} defaultValue={path.width} onBlur={event=>{
      s.updatePath(path.id,event.currentTarget.valueAsNumber);
      event.currentTarget.value=String(useEditor.getState().document.paths.find(item=>item.id===path.id)?.width??path.width);
    }} onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}}/></label>}
  {shore && <label><input type="checkbox" checked={shore.rounded??false}
    onChange={event=>s.setRoundedShoreline(shore.id,event.target.checked)}/> گوشه‌های گرد ساحل</label>}
  {region && <>
    <label>نام قلمرو<input type="text" defaultValue={region.name} maxLength={80}
      onBlur={event=>s.updateRegion(region.id,{name:event.currentTarget.value.trim()})}
      onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();}}/></label>
    <label>رنگ قلمرو<input type="color" value={region.color} onChange={event=>s.updateRegion(region.id,{color:event.target.value})}/></label>
    <label>غلظت رنگ قلمرو<input type="range" min={0} max={100} defaultValue={region.opacity*100}
      onPointerUp={event=>s.updateRegion(region.id,{opacity:event.currentTarget.valueAsNumber/100})}
      onKeyUp={event=>s.updateRegion(region.id,{opacity:event.currentTarget.valueAsNumber/100})}
      onBlur={event=>s.updateRegion(region.id,{opacity:event.currentTarget.valueAsNumber/100})}/></label>
    <p>نام را روی نقشه بکشید تا جایش تغییر کند.</p>
  </>}
  {(path||shore||region) && <p>{path
    ? 'نقطه‌ها را بکشید تا مسیر دور بناها و پل‌ها خم شود. برای افزودن نقطه روی دایرهٔ میانی کلیک کنید؛ برای حذف، روی نقطه Alt+کلیک یا کلیک راست کنید.'
    : 'نقطه‌ها را بکشید. برای افزودن نقطه روی خط و برای حذف آن روی خود نقطه دوبار کلیک کنید.'}</p>}
  <button className="danger" onClick={s.deleteSelected}>حذف {{stamps:'مهر',paths:'مسیر',labels:'نوشته',landmasses:'شکل ساحلی',regions:'قلمرو'}[selection.kind]}</button></>;
}
