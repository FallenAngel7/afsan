import { labelPresets } from './themes';
import { useEditor } from './store';
import { canEdit } from './geometry';
import type { MapLabel } from './model';
export default function LabelEditor({compact = false}: {compact?: boolean}) {
 const s=useEditor();const label=s.document.labels.find(l=>s.selection?.kind==='labels'&&l.id===s.selection.id);const editable=canEdit(s.document.layers,'labels');
 const update=(patch:Partial<MapLabel>)=>{if(editable)s.commit(d=>{const l=d.labels.find(l=>s.selection?.kind==='labels'&&l.id===s.selection.id);if(l)Object.assign(l,patch);});};
 return <section className="label-editor">{!compact && <><p>برای افزودن نام، روی نقشه کلیک کنید.</p><label>انتخاب نوشته<select value={label?.id??''} onChange={e=>s.selectLabel(e.target.value||null)}><option value="">نوشته را انتخاب کنید</option>{s.document.labels.map(l=><option key={l.id} value={l.id}>{l.text}</option>)}</select></label></>}{label&&<fieldset disabled={!editable}>
 <div className="presets">{labelPresets.map(preset=><button key={preset.name} onClick={()=>s.applyLabelPreset(preset)}><span style={{fontFamily:preset.fontFamily}}>آ</span>{preset.name}</button>)}</div>
 <label>متن نام<input aria-label="متن نام" value={label.text} maxLength={160} onChange={e=>update({text:e.target.value.replace(/\n/g,' ')})}/></label>
 <label>قلم<select value={label.fontFamily} onChange={e=>update({fontFamily:e.target.value})}><option>Vazirmatn</option><option>Lalezar</option><option>Noto Naskh Arabic</option></select></label>
 <label>اندازه<input aria-label="اندازهٔ نوشته" type="range" min="12" max="72" value={label.fontSize} onChange={e=>update({fontSize:Number(e.target.value)})}/></label>
 <label><input type="checkbox" checked={label.curved} onChange={e=>update({curved:e.target.checked})}/> نام کمانی</label>
 {label.curved&&<label>خمیدگی<input aria-label="خمیدگی" type="range" min="-60" max="60" value={label.arch??24} onChange={e=>update({arch:Number(e.target.value)})}/></label>}
 <div className="color-fields"><label>رنگ<input type="color" value={label.fill} onChange={e=>update({fill:e.target.value})}/></label><label>هاله<input type="color" value={label.halo} onChange={e=>update({halo:e.target.value})}/></label></div>
 <button className="danger" onClick={s.deleteSelected}>حذف نوشته</button></fieldset>}{!editable&&<p role="status">لایهٔ نوشته‌ها پنهان یا قفل شده است.</p>}</section>;
}
