import { Eye, EyeOff, LockKeyhole, LockKeyholeOpen, MapPin, Mountain, MousePointer2, Paintbrush, Route, Trees, Type, X, RotateCcw, Pentagon } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { cityRoadKind, isCityPath, mapFrameStyle, type FrameStyle } from './model';
import { cityPathPresets, cityPathWidth, defaultCityPathWidth } from './cityPaths';
import StampLibrary, { type Collection } from './StampLibrary';
import { EntityInspector } from './EditorControls';
import LabelEditor from './LabelEditor';
import { useEditor } from './store';
import { resolveTheme, themes, themeKey, type ThemeId } from './themes';
import { isFeatureTarget, type FeatureTarget } from './worlds';
import { cityVariantPool, cityCollection, cityStamps } from './data/stamps/cityStamps';
import { isModularTile, variationGroup } from './data/stamps/cityTiles';

export const studioTools = [
  {id:'select', name:'انتخاب', shortcut:'V', icon:MousePointer2},
  {id:'land', name:'خشکی', shortcut:'L', icon:Mountain},
  {id:'biome', name:'اقلیم', shortcut:'B', icon:Paintbrush},
  {id:'stamp', name:'مهرها', shortcut:'S', icon:Trees},
  {id:'path', name:'مسیر', shortcut:'P', icon:Route},
  {id:'region', name:'قلمرو', shortcut:'G', icon:Pentagon},
  {id:'text', name:'نوشته', shortcut:'T', icon:Type},
] as const;

const layers = [
  ['labels','نوشته‌ها'], ['stamps','مهرها'], ['paths','مسیرها'],
  ['regions','قلمروها'], ['biomes','اقلیم'], ['land','خشکی'], ['ocean','اقیانوس'],
] as const;
const biomes = [
  ['grassland','چمنزار'], ['desert','بیابان'], ['snow','برف'], ['forest','جنگل'], ['volcanic','آتشفشانی'], ['park','چمنزار و پارک'],
] as const;

const fa = (n: number) => n.toLocaleString('fa-IR');

function Segments<T extends string>({label, choices, value, onChange}: {
  label: string; choices: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void;
}) {
  return <div className="segments" role="group" aria-label={label}>
    {choices.map(([id, name]) => <button key={id} aria-pressed={value === id} onClick={() => onChange(id)}>{name}</button>)}
  </div>;
}

function Slider({label, value, min, max, step = 1, disabled, onChange}: {
  label: string; value: number; min: number; max: number; step?: number; disabled?: boolean; onChange: (value: number) => void;
}) {
  return <label className="slider-row"><span>{label}</span><output>{fa(value)}</output>
    <input type="range" aria-label={label} {...{value,min,max,step,disabled}} onChange={event => onChange(event.target.valueAsNumber)}/>
  </label>;
}

export default function StudioInspector({ onClose, onOpenPlace }: {
  onClose: () => void;
  onOpenPlace: (target: FeatureTarget) => void;
}) {
  const s = useEditor();
  const collection=s.stampCollection;
  const cityMode=collection===cityCollection;
  const cityPaths=cityPathPresets.map(preset=>[preset.kind,preset.name] as const);
  const changeCollection=(value:Collection)=>{
    s.settings(value===cityCollection&&!isCityPath(s.pathKind)
      ? {stampCollection:value,pathKind:cityRoadKind,cityRoadWidth:defaultCityPathWidth(cityRoadKind)}
      : {stampCollection:value});
  };
  const [mapTab, setMapTab] = useState<'styles' | 'layers'>('styles');
  const active = studioTools.find(tool => tool.id === s.tool)!;
  const theme = resolveTheme(s.document.themeId);
  const brush = <Slider label="شعاع قلم‌مو" value={s.radius} min={3} max={120} onChange={s.setRadius}/>;
  return <aside className="inspector" id="studio-inspector" aria-label="پنل ویرایش">
    <div className="inspector-heading"><active.icon size={16}/><h2>{active.name}</h2><kbd>{active.shortcut}</kbd>
      <button className="icon-button" onClick={onClose} aria-label="بستن پنل ویرایش"><X size={17}/></button>
    </div>
    <section className="tool-options" aria-label="تنظیمات ابزار">
      {s.tool === 'select' && (s.selection?.kind === 'labels'
        ? <LabelEditor compact/>
        : <EntityInspector key={s.selection?.id} selection={s.selection}/>)}
      {s.tool === 'land' && <>
        <Segments label="ابزار ترسیم ساحل" choices={ [['brush','قلم خشکی'],['island','جزیره'],['water','دریاچه']] as const } value={s.landShape} onChange={landShape => s.settings({landShape})}/>
        {s.landShape==='brush'?<>
        <Segments label="حالت قلم خشکی" choices={ [['add','افزودن'],['erase','پاک‌کن']] as const } value={s.landMode} onChange={landMode => s.settings({landMode})}/>
        {brush}
        <label className="check-row"><input type="checkbox" checked={s.organic} onChange={e => s.settings({organic:e.target.checked})}/> ساحل طبیعی</label>
        <Slider label="زبری ساحل" value={s.roughness} min={0} max={.45} step={.01} disabled={!s.organic} onChange={s.setRoughness}/>
        </>:<p>دست‌کم سه نقطه روی بوم بگذارید و Enter را بزنید.</p>}
      </>}
      {s.tool === 'biome' && <>
        <Segments label="حالت قلم اقلیم" choices={ [['paint','رنگ‌آمیزی'],['erase','پاک‌کن']] as const } value={s.biomeMode} onChange={biomeMode => s.settings({biomeMode})}/>
        {brush}
        {s.biomeMode==='paint'&&<Slider label="غلظت رنگ اقلیم" value={s.biomeOpacity} min={5} max={100} onChange={biomeOpacity=>s.settings({biomeOpacity})}/>}
        <div className="biome-grid" role="group" aria-label="رنگ و بافت اقلیم">
          {biomes.map(([id,name]) => <button key={id} aria-pressed={s.biomeMode === 'paint' && s.biome === id} onClick={() => s.settings({biome:id,biomeMode:'paint'})}>
            <span className="biome-preview" style={{backgroundColor:theme.biomes[id]}}/>{name}
          </button>)}
        </div>
      </>}
      {s.tool === 'stamp' && <>
        <Segments label="روش مهرگذاری" choices={ [['single','تکی'],['brush','قلم‌مو']] as const } value={s.stampMode} onChange={stampMode => s.settings({stampMode})}/>
        {s.stampMode === 'brush' && <>
          {brush}
          <Slider label="فاصلهٔ مهرها" value={s.stampSpacing || Math.round(Math.max(12,s.radius*.7))} min={8} max={120} onChange={stampSpacing => s.settings({stampSpacing})}/>
          <Slider label="پراکندگی مهرها" value={s.stampSpread<0?Math.round(s.radius*.25):s.stampSpread} min={0} max={80} onChange={stampSpread => s.settings({stampSpread})}/>
        </>}
        <Slider label="اندازهٔ پایهٔ مهر" value={s.stampScale} min={.4} max={2.5} step={.1} onChange={stampScale => s.settings({stampScale})}/>
        {cityVariantPool(s.asset) &&<label className="check-row">
          <input type="checkbox" checked={s.autoHouseVariant} onChange={event=>s.settings({autoHouseVariant:event.target.checked})}/> تنوع خودکار
        </label>}
        <label className="check-row" title="بناها، دیوارها و جاده‌ها همیشه با اندازهٔ پایه گذاشته می‌شوند مگر این گزینه روشن باشد.">
          <input type="checkbox" checked={s.sizeVariation[variationGroup(s.asset)]}
            onChange={event=>s.settings({sizeVariation:{...s.sizeVariation,[variationGroup(s.asset)]:event.target.checked}})}/> تنوع اندازه
        </label>
        {cityStamps.has(s.asset)&&<label className="check-row" title="Alt را نگه دارید تا آزادانه جای‌گذاری شود.">
          <input type="checkbox" checked={s.snapEnabled} onChange={event=>s.settings({snapEnabled:event.target.checked})}/> چسبندگی
          {isModularTile(s.asset)&&<small>(شبکهٔ ایزومتریک)</small>}
        </label>}
        <p>چرخش پیش‌نمایش <output>{fa(s.placementRotation)}°</output> <kbd>R</kbd> / <kbd>Shift+R</kbd></p>
        <p>قرینهٔ افقی <output>{s.placementFlip?'روشن':'خاموش'}</output> <kbd>F</kbd></p>
      </>}
      <StampLibrary {...{collection,onCollectionChange:changeCollection}} active={s.asset} onSelect={asset=>s.settings({asset})} hidden={s.tool!=='stamp'} themeId={s.document.themeId}/>
      {s.tool === 'path' && <>
        <Segments label="نوع مسیر" choices={cityMode?cityPaths:[['river','رودخانه'],['road','جاده'],['border','مرز'],...cityPaths]}
          value={s.pathKind} onChange={pathKind => s.settings(isCityPath(pathKind)
            ? {pathKind,cityRoadWidth:defaultCityPathWidth(pathKind)}
            : {pathKind})}/>
        {isCityPath(s.pathKind) &&
          <Slider label="ضخامت" value={s.cityRoadWidth} min={cityPathWidth.min} max={cityPathWidth.max} onChange={cityRoadWidth=>s.settings({cityRoadWidth})}/>}
        <Segments label="روش ترسیم مسیر" choices={[['points','نقطه‌گذاری'],['freehand','قلم آزاد']] as const}
          value={s.pathMode} onChange={pathMode => s.settings({pathMode})}/>
        <p>{s.pathMode==='freehand'
          ? 'مسیر را با کشیدن موس بکشید؛ با رها کردن، خط صاف و هموار می‌شود.'
          : 'نقطه‌های مسیر را روی نقشه بگذارید و Enter یا دوبار کلیک را بزنید.'}</p>
      </>}
      {s.tool === 'text' && <LabelEditor/>}
      {s.tool === 'region' && <p>حداقل سه نقطه برای مرز قلمرو بگذارید و Enter را بزنید. رنگ روی خشکی نمایش داده می‌شود.</p>}
      {isFeatureTarget(s.selection) && (s.tool === 'select' || s.tool === 'text' || s.tool === 'region') &&
        <button type="button" className="secondary-button world-feature-button"
          onClick={() => { if (isFeatureTarget(s.selection)) onOpenPlace(s.selection); }}><MapPin size={15}/> مکان در دفتر جهان</button>}
    </section>
    <div className="inspector-tabs" role="group" aria-label="تنظیمات نقشه">
      <button aria-pressed={mapTab === 'styles'} onClick={() => setMapTab('styles')}>سبک نقشه</button>
      <button aria-pressed={mapTab === 'layers'} onClick={() => setMapTab('layers')}>لایه‌ها</button>
    </div>
    {mapTab === 'styles'
      ? <><div className="theme-grid">
        {(Object.keys(themes) as ThemeId[]).map(id => {
          const style = themes[id];
          return <button key={id} aria-pressed={themeKey(s.document.themeId) === id} onClick={() => s.setTheme(id)}>
            <span className="theme-preview" aria-hidden="true" style={{
              '--sea': style.sea[0], '--deep': style.sea[1], '--shore': style.shore[2],
              '--land': style.land[0], '--ground': style.land[2], '--cliff': style.cliff[0],
            } as CSSProperties}><i/><i/></span>{style.name}
          </button>;
        })}
      </div>
        <div className="frame-settings"><h3>قاب نقشه</h3>
          <Segments<FrameStyle> label="قاب نقشه" choices={ [['none','بدون قاب'],['classic','قاب کلاسیک'],['ornate','قاب فانتزی']] }
            value={mapFrameStyle(s.document)} onChange={s.setFrameStyle}/>
        </div></>
      : <div className="layer-list">
        {layers.map(([id, name]) => {
          const layer = s.document.layers.find(item => item.id === id);
          if(!layer)return null;
          return <div className="layer-row" key={id} data-selected={s.selectedLayer === id}>
            <button className="layer-name" onClick={() => s.selectLayer(id)} aria-pressed={s.selectedLayer === id}>{name}</button>
            <input type="range" min={0} max={100} value={Math.round(layer.opacity * 100)}
              aria-label={'شفافیت لایهٔ ' + name} title={fa(Math.round(layer.opacity * 100)) + '٪'}
              onChange={event => s.updateLayer(id, {opacity: event.target.valueAsNumber / 100})}/>
            <button className="icon-button" aria-label={(layer.visible ? 'پنهان کردن ' : 'نمایش ') + name}
              onClick={() => s.updateLayer(id, {visible:!layer.visible})}>{layer.visible ? <Eye size={15}/> : <EyeOff size={15}/>}</button>
            <button className="icon-button" aria-label={(layer.locked ? 'باز کردن قفل ' : 'قفل کردن ') + name}
              onClick={() => s.updateLayer(id, {locked:!layer.locked})}>{layer.locked ? <LockKeyhole size={15}/> : <LockKeyholeOpen size={15}/>}</button>
          </div>;
        })}
      </div>}
    <button className="reset-map" onClick={s.reset}><RotateCcw size={13}/> بازنشانی نقشهٔ آغازین</button>
  </aside>;
}

