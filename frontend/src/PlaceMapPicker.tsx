import LoadingSkeleton from './LoadingSkeleton';
import { MapPin, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api, type SavedMap } from './account';
import { parseTemplate } from './template';
import { stamps } from './stamps';
import { featureKinds, featurePosition, type FeatureLink, type FeatureTarget, type MapLink } from './worlds';

const stampNames = new Map(stamps.map(([, id, name]) => [id as string, name]));
type Choice = FeatureLink & { name: string; occupied: boolean };

export default function PlaceMapPicker({ maps, onLink, onPlace, onMaps }: {
  maps: SavedMap[];
  onLink: (feature: FeatureLink) => void;
  onPlace: (map: SavedMap) => void;
  onMaps: () => void;
}) {
  const [mapId, setMapId] = useState('');
  const [choices, setChoices] = useState<Choice[]>([]);
  const [value, setValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef<AbortController | null>(null);
  const map = maps.find(item => item.id === mapId);
  const choice = value ? choices[Number(value)] : undefined;

  useEffect(() => () => pending.current?.abort(), []);

  async function selectMap(id: string) {
    pending.current?.abort();
    setMapId(id);
    setChoices([]);
    setValue('');
    setError('');
    setLoading(Boolean(id));
    if (!id) return;
    const controller = new AbortController();
    pending.current = controller;
    try {
      const init = { signal: controller.signal };
      const [saved, links] = await Promise.all([
        api<SavedMap>('/maps/' + id, init),
        api<MapLink[]>('/maps/' + id + '/place-links', init),
      ]);
      if (controller.signal.aborted) return;
      const scene = parseTemplate(JSON.parse(saved.mapJson!));
      const occupied = new Set(links.map(link => link.kind + ':' + link.featureId));
      const groups: [FeatureTarget['kind'], { id: string; name: string; x?: number; y?: number }[]][] = [
        ['labels', scene.labels.filter(Boolean).map(label => ({ id: label.id, name: label.text, x: label.x, y: label.y }))],
        ['stamps', scene.stamps.filter(Boolean).map(stamp => ({ id: stamp.id, x: stamp.x, y: stamp.y, name: stampNames.get(stamp.assetId) ?? stamp.assetId }))],
        ['regions', (scene.regions ?? []).map(region => ({ id: region.id, name: region.name }))],
      ];
      setChoices(groups.flatMap(([kind, features]) => features.flatMap(feature => {
        if (!feature.id) return [];
        const position = kind === 'regions' ? featurePosition(scene, { kind, id: feature.id }) :
          typeof feature.x === 'number' && typeof feature.y === 'number' ? { x: feature.x, y: feature.y } : null;
        const coordinates = position
          ? ' · ' + Math.round(position.x).toLocaleString('fa-IR') + '، ' + Math.round(position.y).toLocaleString('fa-IR') : '';
        return [{
          mapId: id, kind, id: feature.id, name: (feature.name || featureKinds[kind]) + coordinates,
          occupied: occupied.has(kind + ':' + feature.id),
        }];
      })));
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'بارگذاری عناصر نقشه ناموفق بود.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  if (!maps.length) return <div className="world-notice">
    <p>برای پیوند، ابتدا نقشه‌ای در این جهان بسازید یا اضافه کنید.</p>
    <button className="secondary-button" type="button" onClick={onMaps}>رفتن به نقشه‌ها</button>
  </div>;

  return <form className="world-link-form" onSubmit={event => {
    event.preventDefault();
    if (choice && !choice.occupied) onLink({ mapId: choice.mapId, kind: choice.kind, id: choice.id });
  }}>
    <label>نقشه برای پیوند<select aria-label="نقشه برای پیوند" value={mapId} onChange={event => void selectMap(event.currentTarget.value)}>
      <option value="">یک نقشه انتخاب کنید</option>
      {maps.map(map => <option key={map.id} value={map.id}>{map.title}</option>)}
    </select></label>
    {loading && <LoadingSkeleton label="در حال دریافت عناصر نقشه…" variant="map"/>}
    {error && <p role="alert">{error}</p>}
    {map && !loading && <>
      {choices.length > 0 ? <label>عنصر نقشه<select aria-label="عنصر نقشه" value={value} onChange={event => setValue(event.currentTarget.value)}>
        <option value="">نوشته، مهر یا قلمرو را انتخاب کنید</option>
        {(Object.keys(featureKinds) as FeatureTarget['kind'][]).map(kind => {
          const group = choices.flatMap((item, index) => item.kind === kind ? [{ item, index }] : []);
          return group.length > 0 && <optgroup key={kind} label={featureKinds[kind]}>
            {group.map(({ item, index }) => <option key={item.id} value={index} disabled={item.occupied}>
              {item.name}{item.occupied ? ' (پیوند دارد)' : ''}
            </option>)}
          </optgroup>;
        })}
      </select></label> : !error && <p>این نقشه هنوز نوشته، مهر یا قلمرو ندارد. می‌توانید روی آن نشان بگذارید.</p>}
      <div className="world-actions">
        {choices.length > 0 && <button className="primary-button" type="submit" disabled={!choice || choice.occupied}>
          <MapPin size={15}/> پیوند دادن
        </button>}
        <button className={choices.length ? 'secondary-button' : 'primary-button'} type="button" onClick={() => onPlace(map)}>
          <Plus size={15}/> گذاشتن نشان تازه روی نقشه
        </button>
      </div>
    </>}
  </form>;
}
