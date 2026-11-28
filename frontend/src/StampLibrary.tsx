import { ChevronDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { stampCollections, stamps, stampUrl } from './stamps';
import { stampSubjects, type StampSubject } from './stampSubjects';
import { cityCollection, cityStampCatalog, citySubjects, villageCollection, villageSubjects } from './data/stamps/cityStamps';
import { cityArtCssFilter } from './data/stamps/cityPalettes';

type Stamp = typeof stamps[number] | typeof cityStampCatalog[number];
type Subject = StampSubject | typeof citySubjects[number][0] | typeof villageSubjects[number][0];
export type Collection = typeof stampCollections[number][0];

const pageSize = 36;
const fa = new Intl.NumberFormat('fa-IR');
const classicCollections = new Set(['terrain', 'nature', 'civilization', 'cartography']);

function normalize(text: string) {
  return text.normalize('NFKC').toLowerCase()
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
    .replace(/[\u064b-\u065f\u0670]/g, '')
    .replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) - (digit >= '۰' ? 0x06f0 : 0x0660)))
    .replace(/[-_\u200c]+/g, ' ').trim();
}

const searchableStamps = [...stamps, ...cityStampCatalog].map(stamp => ({stamp, search:normalize(stamp[1]+' '+stamp[2])}));

function StampGrid({items, active, onSelect, themeId}: {items:Stamp[];active:string;onSelect:(id:string)=>void;themeId?:string}) {
  const [visible, setVisible] = useState(pageSize);
  return <>
    <div className="asset-grid" role="group" aria-label="گنجینهٔ مهرها">
      {items.slice(0,visible).map(([,id,name]) => (
        <button type="button" key={id} title={name} aria-pressed={active===id} onClick={()=>onSelect(id)}>
          <img src={stampUrl(id, themeId)} alt="" loading="lazy" decoding="async"
            style={id.startsWith('city-art-')?{filter:cityArtCssFilter(themeId)}:undefined}/>
          <span>{name}</span>
        </button>
      ))}
    </div>
    {visible<items.length&&<button className="stamp-more" type="button" onClick={()=>setVisible(visible+pageSize)}>
      نمایش مهرهای بیشتر <small>({fa.format(items.length-visible)})</small>
    </button>}
  </>;
}

export default function StampLibrary({active,onSelect,hidden,themeId,collection,onCollectionChange}: {
  active:string;onSelect:(id:string)=>void;hidden:boolean;themeId?:string;
  collection:Collection;onCollectionChange:(value:Collection)=>void;
}) {
  const [search,setSearch]=useState('');
  const [openSubject,setOpenSubject]=useState<Subject|null|undefined>(undefined);
  const query=normalize(search);
  const groups=useMemo(()=>{
    const grouped=new Map<Subject,Stamp[]>();
    const words=query.split(/\s+/).filter(Boolean);
    for(const {stamp,search} of searchableStamps){
      const [source,,,subject]=stamp;
      if (collection==='all' && (source===cityCollection||source===villageCollection)) continue;
      if(collection!=='all'&&source!==collection&&!(collection==='classic'&&classicCollections.has(source)))continue;
      if(!words.every(word=>search.includes(word)))continue;
      const group=grouped.get(subject);
      if(group)group.push(stamp);
      else grouped.set(subject,[stamp]);
    }
    const subjects:readonly (readonly [Subject,string])[]=collection===cityCollection?citySubjects:collection===villageCollection?villageSubjects:stampSubjects;
    return subjects.flatMap(([id,name])=>{
      const items=grouped.get(id);
      return items?[{id,name,items}]:[];
    });
  },[collection,query]);
  const expanded=openSubject===undefined?(query||collection===cityCollection||collection===villageCollection?groups[0]?.id:null):openSubject;
  const count=groups.reduce((total,group)=>total+group.items.length,0);

  return <section className="stamp-library" aria-label="کتابخانهٔ مهرها" hidden={hidden}>
    <label>مجموعه<select value={collection} onChange={event=>{
      onCollectionChange(event.target.value as Collection);
      setOpenSubject(undefined);
    }}>
      {stampCollections.map(([id,name])=><option key={id} value={id}>{name}</option>)}
    </select></label>
    <label>جست‌وجوی مهر<input type="search" value={search} onChange={event=>{
      setSearch(event.target.value);
      setOpenSubject(undefined);
    }}/></label>
    <p className="stamp-result-count" role="status">{count?fa.format(count)+' مهر':'مهری پیدا نشد.'}</p>
    {groups.map(({id,name,items})=><section key={id} className="stamp-group">
      <h3><button type="button" aria-expanded={expanded===id} aria-controls={'stamp-subject-'+id}
        onClick={()=>setOpenSubject(expanded===id?null:id)}>
        <ChevronDown size={14} aria-hidden="true"/><span>{name}</span><small>{fa.format(items.length)}</small>
      </button></h3>
      <div id={'stamp-subject-'+id} hidden={expanded!==id}>
        {expanded===id&&<StampGrid key={collection+':'+query+':'+id} {...{items,active,onSelect,themeId}}/>}
      </div>
    </section>)}
  </section>;
}
