import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen, ChevronDown, ChevronUp, Eye, EyeOff, MapPinned, Pause, Play, Route as RouteIcon, Search, X,
} from 'lucide-react';
import { useActionDialog } from './ActionDialog';
import { searchEntities, type EntityResult } from './connectedLore';
import { worldPath } from './routes';
import {
  createMapRoute, createStoryPin, deleteMapRoute, deleteStoryPin, fetchStoryOverlay, pinActiveAt,
  resolveMapWorldId, routeActiveAt, updateMapRoute, type MapRoutePoint, type OverlayPlace,
  type OverlayRoute, type OverlayStoryPin, type StoryLayerKey, type StoryOverlay, type StrokeStyle,
} from './mapStory';
import { useEditor } from './store';

export type StoryInteraction = 'idle' | 'draw-route' | 'drop-pin';

type Props = {
  mapId: string;
  active: boolean;
  onActiveChange: (active: boolean) => void;
  interaction: StoryInteraction;
  onInteractionChange: (mode: StoryInteraction) => void;
  onOpenNotebook: (url: string) => void;
  draftPoints: MapRoutePoint[];
  onDraftPointsChange: (points: MapRoutePoint[]) => void;
  routes: OverlayRoute[];
  onRoutesChange: (routes: OverlayRoute[]) => void;
  selectedRouteId: string | null;
  onSelectRoute: (id: string | null) => void;
  timelineCursor: number | null;
  onTimelineCursor: (value: number | null) => void;
  layers: Record<StoryLayerKey, boolean>;
  onLayersChange: (layers: Record<StoryLayerKey, boolean>) => void;
};

export default function MapStoryOverlay({
  mapId, active, onActiveChange, interaction, onInteractionChange, onOpenNotebook,
  draftPoints, onDraftPointsChange, routes, onRoutesChange, selectedRouteId, onSelectRoute,
  timelineCursor, onTimelineCursor, layers, onLayersChange,
}: Props) {
  const ask = useActionDialog();
  const document = useEditor(s => s.document);
  const [worldId, setWorldId] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<StoryOverlay | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [pinId, setPinId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [storyFilter, setStoryFilter] = useState('');
  const [routeForm, setRouteForm] = useState({
    title: '', color: '#eac183', strokeStyle: 'solid' as StrokeStyle,
    entityType: '' as '' | '2' | '3', entityId: '', storyId: '',
    startSortOrder: '', endSortOrder: '',
  });
  const [entityQuery, setEntityQuery] = useState('');
  const [entityHits, setEntityHits] = useState<EntityResult[]>([]);
  const [pinPicker, setPinPicker] = useState<{ x: number; y: number } | null>(null);
  const [pinQuery, setPinQuery] = useState('');
  const [pinHits, setPinHits] = useState<EntityResult[]>([]);
  const [pinType, setPinType] = useState<5 | 6>(5);
  const [saving, setSaving] = useState(false);
  const reloadToken = useRef(0);
  const cursorRef = useRef(timelineCursor);
  cursorRef.current = timelineCursor;

  const reload = useCallback(async (wid: string) => {
    const token = ++reloadToken.current;
    setLoading(true);
    setError('');
    try {
      const data = await fetchStoryOverlay(wid, mapId);
      if (reloadToken.current !== token) return;
      setOverlay(data);
      onRoutesChange(data.routes);
      if (cursorRef.current == null && data.timelineMeta.minSortOrder !== data.timelineMeta.maxSortOrder)
        onTimelineCursor(data.timelineMeta.minSortOrder);
    } catch (err) {
      if (reloadToken.current !== token) return;
      setError(err instanceof Error ? err.message : 'بارگذاری لایهٔ داستان ناموفق بود.');
    } finally {
      if (reloadToken.current === token) setLoading(false);
    }
  }, [mapId, onRoutesChange, onTimelineCursor]);

  useEffect(() => {
    if (!active || !mapId) return;
    let cancelled = false;
    void (async () => {
      try {
        const wid = await resolveMapWorldId(mapId);
        if (cancelled) return;
        if (!wid) {
          setWorldId(null);
          setError('این نقشه به جهانی پیوند نشده است.');
          return;
        }
        setWorldId(wid);
        await reload(wid);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'شناسهٔ جهان پیدا نشد.');
      }
    })();
    return () => { cancelled = true; };
  }, [active, mapId, reload]);

  useEffect(() => {
    if (!playing || !overlay) return;
    const { minSortOrder, maxSortOrder } = overlay.timelineMeta;
    if (minSortOrder === maxSortOrder) { setPlaying(false); return; }
    const step = Math.max(0.25, (maxSortOrder - minSortOrder) / 40);
    const timer = window.setInterval(() => {
      const base = cursorRef.current ?? minSortOrder;
      const next = base + step;
      if (next >= maxSortOrder) {
        setPlaying(false);
        onTimelineCursor(maxSortOrder);
        return;
      }
      onTimelineCursor(next);
    }, 450);
    return () => window.clearInterval(timer);
  }, [playing, overlay, onTimelineCursor]);


  useEffect(() => {
    if (!worldId || !entityQuery.trim()) { setEntityHits([]); return; }
    const controller = new AbortController();
    const types = routeForm.entityType || '2,3';
    const timer = window.setTimeout(() => {
      void searchEntities(worldId, entityQuery, controller.signal, types)
        .then(setEntityHits).catch(() => setEntityHits([]));
    }, 220);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [worldId, entityQuery, routeForm.entityType]);

  useEffect(() => {
    if (!worldId || !pinPicker) { setPinHits([]); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void searchEntities(worldId, pinQuery, controller.signal, String(pinType))
        .then(setPinHits).catch(() => setPinHits([]));
    }, 220);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [worldId, pinQuery, pinType, pinPicker]);

  const places = overlay?.places ?? [];
  const pins = useMemo(() => {
    const rows = overlay?.storyPins ?? [];
    return rows.filter(pin => {
      if (pin.pinType === 5 && !layers.events) return false;
      if (pin.pinType === 6 && !layers.chapters) return false;
      if (storyFilter && pin.storyId && pin.storyId !== storyFilter) return false;
      return true;
    });
  }, [overlay, layers.events, layers.chapters, storyFilter]);

  const meta = overlay?.timelineMeta;
  const activeEra = useMemo(() => {
    if (!overlay || timelineCursor == null) return null;
    const near = [...overlay.storyPins]
      .sort((a, b) => Math.abs(a.sortOrder - timelineCursor) - Math.abs(b.sortOrder - timelineCursor))[0];
    return near ?? null;
  }, [overlay, timelineCursor]);

  const selectedPlace = places.find(p => p.id === placeId) ?? null;
  const selectedPin = pins.find(p => p.id === pinId) ?? null;
  const selectedRoute = routes.find(r => r.id === selectedRouteId) ?? null;

  function toggleLayer(key: StoryLayerKey) {
    onLayersChange({ ...layers, [key]: !layers[key] });
  }

  async function finishRoute() {
    if (!worldId || draftPoints.length < 2) return;
    setSaving(true);
    setError('');
    try {
      const body = {
        title: routeForm.title.trim() || 'مسیر تازه',
        color: routeForm.color,
        strokeStyle: routeForm.strokeStyle,
        entityType: routeForm.entityType ? Number(routeForm.entityType) as 2 | 3 : null,
        entityId: routeForm.entityId || null,
        storyId: routeForm.storyId || null,
        startSortOrder: routeForm.startSortOrder === '' ? null : Number(routeForm.startSortOrder),
        endSortOrder: routeForm.endSortOrder === '' ? null : Number(routeForm.endSortOrder),
        points: draftPoints,
        notes: null as string | null,
      };
      if (selectedRouteId) await updateMapRoute(worldId, mapId, selectedRouteId, body);
      else await createMapRoute(worldId, mapId, body);
      onDraftPointsChange([]);
      onInteractionChange('idle');
      setRouteForm({
        title: '', color: '#eac183', strokeStyle: 'solid', entityType: '', entityId: '',
        storyId: '', startSortOrder: '', endSortOrder: '',
      });
      await reload(worldId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ذخیرهٔ مسیر ناموفق بود.');
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    if (interaction !== 'draw-route') return;
    function onKey(event: KeyboardEvent) {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (event.key === 'Enter') {
        event.preventDefault();
        void finishRoute();
      }
      if (event.key === 'Escape') {
        onInteractionChange('idle');
        onDraftPointsChange([]);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  async function removeRoute(id: string) {
    if (!worldId) return;
    if (!await ask({
      title: 'حذف مسیر',
      message: 'این مسیر از لایهٔ داستان پنهان می‌شود.',
      actionLabel: 'حذف مسیر',
      destructive: true,
    })) return;
    setSaving(true);
    try {
      await deleteMapRoute(worldId, mapId, id);
      if (selectedRouteId === id) onSelectRoute(null);
      await reload(worldId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حذف مسیر ناموفق بود.');
    } finally {
      setSaving(false);
    }
  }

  async function savePin(target: EntityResult) {
    if (!worldId || !pinPicker) return;
    setSaving(true);
    setError('');
    try {
      await createStoryPin(worldId, mapId, {
        pinType: pinType, targetId: target.id, x: pinPicker.x, y: pinPicker.y,
        color: pinType === 5 ? '#d08a4c' : '#7aa2c8',
      });
      setPinPicker(null);
      onInteractionChange('idle');
      await reload(worldId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ذخیرهٔ پین ناموفق بود.');
    } finally {
      setSaving(false);
    }
  }

  async function removePin(id: string) {
    if (!worldId) return;
    if (!await ask({
      title: 'حذف پین',
      message: 'این پین رویداد/فصل از نقشه پنهان می‌شود.',
      actionLabel: 'حذف پین',
      destructive: true,
    })) return;
    setSaving(true);
    try {
      await deleteStoryPin(worldId, mapId, id);
      if (pinId === id) setPinId(null);
      await reload(worldId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حذف پین ناموفق بود.');
    } finally {
      setSaving(false);
    }
  }

  function startEditRoute(route: OverlayRoute) {
    onSelectRoute(route.id);
    onDraftPointsChange(route.points.map(p => ({ ...p })));
    setRouteForm({
      title: route.title,
      color: route.color,
      strokeStyle: route.strokeStyle,
      entityType: route.entityType === 2 || route.entityType === 3 ? String(route.entityType) as '2' | '3' : '',
      entityId: route.entityId ?? '',
      storyId: route.storyId ?? '',
      startSortOrder: route.startSortOrder == null ? '' : String(route.startSortOrder),
      endSortOrder: route.endSortOrder == null ? '' : String(route.endSortOrder),
    });
    onInteractionChange('draw-route');
  }

  if (!active) {
    return <button type="button" className="story-mode-pill" aria-pressed={false}
      onClick={() => onActiveChange(true)}>
      <BookOpen size={15}/> حالت داستان
    </button>;
  }

  return <>
    <div className="story-layer-controls" dir="rtl">
      <button type="button" className="story-mode-pill" aria-pressed={true}
        onClick={() => {
          onActiveChange(false);
          onInteractionChange('idle');
          onDraftPointsChange([]);
          setPinPicker(null);
        }}>
        <BookOpen size={15}/> لایه داستان
      </button>
      {([
        ['places', 'مکان‌ها'],
        ['routes', 'مسیرها'],
        ['events', 'رویدادها'],
        ['chapters', 'فصل‌ها'],
      ] as const).map(([key, label]) => (
        <button key={key} type="button" className="story-layer-toggle" aria-pressed={layers[key]}
          onClick={() => toggleLayer(key)}>
          {layers[key] ? <Eye size={14}/> : <EyeOff size={14}/>}{label}
        </button>
      ))}
      <button type="button" className="story-tool-button" aria-pressed={interaction === 'draw-route'}
        disabled={!worldId}
        onClick={() => {
          if (interaction === 'draw-route') {
            onInteractionChange('idle');
            onDraftPointsChange([]);
            return;
          }
          setPinPicker(null);
          onSelectRoute(null);
          onDraftPointsChange([]);
          onInteractionChange('draw-route');
        }}>
        <RouteIcon size={14}/> مسیر سفر
      </button>
      <button type="button" className="story-tool-button" aria-pressed={interaction === 'drop-pin'}
        disabled={!worldId}
        onClick={() => {
          if (interaction === 'drop-pin') {
            onInteractionChange('idle');
            setPinPicker(null);
            return;
          }
          onDraftPointsChange([]);
          onInteractionChange('drop-pin');
        }}>
        <MapPinned size={14}/> پین رویداد/فصل
      </button>
    </div>

    {layers.places && places.map(place => (
      <button key={place.id} type="button" className={'story-place-pin' + (placeId === place.id ? ' selected' : '')}
        style={{ left: (place.x / document.width) * 100 + '%', top: (place.y / document.height) * 100 + '%' }}
        aria-label={place.name}
        onClick={event => {
          event.stopPropagation();
          if (interaction !== 'idle') return;
          setPinId(null);
          setPlaceId(place.id === placeId ? null : place.id);
        }}/>
    ))}


    {pins.map(pin => {
      const dimmed = !pinActiveAt(pin, timelineCursor);
      return <button key={pin.id} type="button"
        className={'story-event-pin' + (pin.pinType === 6 ? ' chapter' : '') + (dimmed ? ' dimmed' : '')}
        style={{
          left: (pin.x / document.width) * 100 + '%',
          top: (pin.y / document.height) * 100 + '%',
          background: pin.color || undefined,
        }}
        aria-label={pin.title}
        onClick={event => {
          event.stopPropagation();
          if (interaction !== 'idle') return;
          setPlaceId(null);
          setPinId(pin.id === pinId ? null : pin.id);
        }}/>;
    })}

    {selectedPlace && worldId && <PlaceCard place={selectedPlace} worldId={worldId}
      documentWidth={document.width} documentHeight={document.height}
      onClose={() => setPlaceId(null)} onOpen={url => onOpenNotebook(url)}/>}

    {selectedPin && worldId && <PinCard pin={selectedPin} worldId={worldId}
      documentWidth={document.width} documentHeight={document.height}
      onClose={() => setPinId(null)} onOpen={url => onOpenNotebook(url)}
      onDelete={() => void removePin(selectedPin.id)}/>}

    {(interaction === 'draw-route' || selectedRoute) && <aside className="story-route-form" dir="rtl">
      <header>
        <strong>{selectedRouteId ? 'ویرایش مسیر' : 'مسیر تازه'}</strong>
        <button type="button" className="icon-button" aria-label="بستن"
          onClick={() => { onInteractionChange('idle'); onDraftPointsChange([]); onSelectRoute(null); }}>
          <X size={15}/>
        </button>
      </header>
      <p className="story-hint">روی نقشه کلیک کنید تا نقطه اضافه شود. دابل‌کلیک یا Enter برای پایان.</p>
      <label>عنوان<input value={routeForm.title} onChange={e => setRouteForm({ ...routeForm, title: e.target.value })}/></label>
      <label>رنگ<input type="color" value={routeForm.color}
        onChange={e => setRouteForm({ ...routeForm, color: e.target.value })}/></label>
      <label>سبک خط
        <select value={routeForm.strokeStyle}
          onChange={e => setRouteForm({ ...routeForm, strokeStyle: e.target.value as StrokeStyle })}>
          <option value="solid">پیوسته</option>
          <option value="dashed">خط‌چین</option>
          <option value="dotted">نقطه‌چین</option>
        </select>
      </label>
      <label>شخصیت/گروه
        <select value={routeForm.entityType}
          onChange={e => setRouteForm({ ...routeForm, entityType: e.target.value as '' | '2' | '3', entityId: '' })}>
          <option value="">بدون پیوند</option>
          <option value="2">شخصیت</option>
          <option value="3">گروه</option>
        </select>
      </label>
      {routeForm.entityType && <>
        <label>جستجو
          <input value={entityQuery} onChange={e => setEntityQuery(e.target.value)} placeholder="نام…"/>
        </label>
        <ul className="story-search-list">
          {entityHits.map(hit => (
            <li key={hit.id}>
              <button type="button" onClick={() => {
                setRouteForm({ ...routeForm, entityId: hit.id });
                setEntityQuery(hit.name);
              }}>{hit.name}</button>
            </li>
          ))}
        </ul>
      </>}
      {meta && meta.stories.length > 0 && <label>داستان
        <select value={routeForm.storyId}
          onChange={e => setRouteForm({ ...routeForm, storyId: e.target.value })}>
          <option value="">بدون داستان</option>
          {meta.stories.map(story => <option key={story.id} value={story.id}>{story.title}</option>)}
        </select>
      </label>}
      <div className="story-form-row">
        <label>شروع<input inputMode="decimal" value={routeForm.startSortOrder}
          onChange={e => setRouteForm({ ...routeForm, startSortOrder: e.target.value })}/></label>
        <label>پایان<input inputMode="decimal" value={routeForm.endSortOrder}
          onChange={e => setRouteForm({ ...routeForm, endSortOrder: e.target.value })}/></label>
      </div>
      <p className="story-hint">{draftPoints.length} نقطه</p>
      <div className="story-form-actions">
        <button type="button" className="primary-button" disabled={saving || draftPoints.length < 2}
          onClick={() => void finishRoute()}>{saving ? 'در حال ذخیره…' : 'ذخیرهٔ مسیر'}</button>
        {selectedRouteId && <button type="button" className="secondary-button" disabled={saving}
          onClick={() => void removeRoute(selectedRouteId)}>حذف</button>}
      </div>
      {routes.length > 0 && <ul className="story-route-list">
        {routes.map(route => (
          <li key={route.id}>
            <button type="button" onClick={() => startEditRoute(route)}>
              <span style={{ background: route.color }}/>{route.title}
            </button>
          </li>
        ))}
      </ul>}
    </aside>}

    {pinPicker && <aside className="story-pin-picker" dir="rtl">
      <header>
        <strong>انتخاب رویداد یا فصل</strong>
        <button type="button" className="icon-button" aria-label="بستن"
          onClick={() => { setPinPicker(null); onInteractionChange('idle'); }}><X size={15}/></button>
      </header>
      <div className="story-form-row">
        <button type="button" className="secondary-button" aria-pressed={pinType === 5}
          onClick={() => setPinType(5)}>رویداد</button>
        <button type="button" className="secondary-button" aria-pressed={pinType === 6}
          onClick={() => setPinType(6)}>فصل</button>
      </div>
      <label><Search size={14}/> جستجو
        <input value={pinQuery} onChange={e => setPinQuery(e.target.value)} placeholder="عنوان…"/>
      </label>
      <ul className="story-search-list">
        {pinHits.map(hit => (
          <li key={hit.id}>
            <button type="button" disabled={saving} onClick={() => void savePin(hit)}>{hit.name}
              {hit.subtitle ? <small>{hit.subtitle}</small> : null}
            </button>
          </li>
        ))}
      </ul>
    </aside>}

    {meta && <div className={'story-timeline' + (collapsed ? ' collapsed' : '')} dir="rtl">
      <button type="button" className="story-timeline-toggle" aria-expanded={!collapsed}
        onClick={() => setCollapsed(value => !value)}>
        {collapsed ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
        خط زمان
      </button>
      {!collapsed && <>
        <div className="story-timeline-meta">
          <strong>{activeEra?.era || activeEra?.dateLabel || activeEra?.title || 'همهٔ دوران‌ها'}</strong>
          {meta.stories.length > 0 && <select value={storyFilter} aria-label="فیلتر داستان"
            onChange={e => setStoryFilter(e.target.value)}>
            <option value="">همهٔ داستان‌ها</option>
            {meta.stories.map(story => <option key={story.id} value={story.id}>{story.title}</option>)}
          </select>}
        </div>
        <div className="story-timeline-controls">
          <button type="button" className="icon-button" aria-label={playing ? 'توقف' : 'پخش'}
            onClick={() => setPlaying(value => !value)}>
            {playing ? <Pause size={15}/> : <Play size={15}/>}
          </button>
          <input type="range" min={meta.minSortOrder} max={meta.maxSortOrder || meta.minSortOrder + 1}
            step="any" value={timelineCursor ?? meta.minSortOrder}
            onChange={e => { setPlaying(false); onTimelineCursor(Number(e.target.value)); }}/>
          <output>{fa(timelineCursor ?? meta.minSortOrder)}</output>
        </div>
      </>}
    </div>}

    {(interaction === 'draw-route' || interaction === 'drop-pin') && (
      <button type="button" className="story-map-hit" aria-label="افزودن نقطه روی نقشه"
        onClick={event => {
          const bounds = event.currentTarget.getBoundingClientRect();
          const x = ((event.clientX - bounds.left) / bounds.width) * document.width;
          const y = ((event.clientY - bounds.top) / bounds.height) * document.height;
          const snapped = snapToPlace(places, x, y);
          if (interaction === 'draw-route') {
            onDraftPointsChange([...draftPoints, snapped]);
            return;
          }
          setPinPicker(snapped);
        }}
        onDoubleClick={event => {
          if (interaction !== 'draw-route') return;
          event.preventDefault();
          void finishRoute();
        }}
      />
    )}

    {error && <p className="story-overlay-error" role="alert">{error}</p>}
    {loading && <p className="story-overlay-status">در حال بارگذاری لایهٔ داستان…</p>}
  </>;
}

function PlaceCard({ place, worldId, documentWidth, documentHeight, onClose, onOpen }: {
  place: OverlayPlace; worldId: string; documentWidth: number; documentHeight: number;
  onClose: () => void; onOpen: (url: string) => void;
}) {
  return <article className="story-popover" style={{
    left: (place.x / documentWidth) * 100 + '%',
    top: (place.y / documentHeight) * 100 + '%',
  }}>
    <header>
      {place.avatarUrl ? <img src={place.avatarUrl} alt=""/> : <span className="story-avatar-fallback"/>}
      <div>
        <strong><bdi>{place.name}</bdi></strong>
        {place.summary && <p>{place.summary}</p>}
      </div>
      <button type="button" className="icon-button" aria-label="بستن" onClick={onClose}><X size={14}/></button>
    </header>
    {place.characters.length > 0 && <ul className="story-chip-list">
      {place.characters.map(character => <li key={character.id}><bdi>{character.name}</bdi></li>)}
    </ul>}
    <p className="story-counts">{fa(place.eventCount)} رویداد · {fa(place.chapterCount)} فصل</p>
    <button type="button" className="primary-button"
      onClick={() => onOpen(worldPath(worldId, 'places', place.id))}>
      مشاهده در دفتر جهان
    </button>
  </article>;
}

function PinCard({ pin, worldId, documentWidth, documentHeight, onClose, onOpen, onDelete }: {
  pin: OverlayStoryPin; worldId: string; documentWidth: number; documentHeight: number;
  onClose: () => void; onOpen: (url: string) => void; onDelete: () => void;
}) {
  const tab = pin.pinType === 5 ? 'events' : 'stories';
  return <article className="story-popover" style={{
    left: (pin.x / documentWidth) * 100 + '%',
    top: (pin.y / documentHeight) * 100 + '%',
  }}>
    <header>
      <div>
        <strong><bdi>{pin.title}</bdi></strong>
        <p>{[pin.era, pin.dateLabel, pin.status, pin.category].filter(Boolean).join(' · ')}</p>
        {pin.summary && <p>{pin.summary}</p>}
      </div>
      <button type="button" className="icon-button" aria-label="بستن" onClick={onClose}><X size={14}/></button>
    </header>
    <div className="story-form-actions">
      <button type="button" className="primary-button"
        onClick={() => onOpen(worldPath(worldId, tab, pin.targetId))}>
        مشاهده در دفتر جهان
      </button>
      <button type="button" className="secondary-button" onClick={onDelete}>حذف پین</button>
    </div>
  </article>;
}


function snapToPlace(places: OverlayPlace[], x: number, y: number) {
  let best: OverlayPlace | null = null;
  let bestDist = 28;
  for (const place of places) {
    const dist = Math.hypot(place.x - x, place.y - y);
    if (dist < bestDist) { best = place; bestDist = dist; }
  }
  if (!best) return { x, y };
  return { x: best.x, y: best.y, placeId: best.id, label: best.name };
}

const fa = (n: number) => n.toLocaleString('fa-IR');

export function visibleStoryRoutes(routes: OverlayRoute[], layersOn: boolean, cursor: number | null) {
  if (!layersOn) return [];
  return routes.map(route => ({ route, active: routeActiveAt(route, cursor) }));
}
