import LoadingSkeleton from './LoadingSkeleton';
import { ArrowLeft, BookOpen, FolderOpen, Globe2, Map as MapIcon, MapPin, Network, PanelLeft, Plus, Search, Settings2 } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { api, openMap, saveMap, useAccount, type SavedMap } from './account';
import { useActionDialog } from './ActionDialog';
import { recoveredDraft, useEditor } from './store';
import { MapSetupForm } from './EditorControls';
import { canEdit } from './geometry';
import PlaceMapPicker from './PlaceMapPicker';
import WorldLore from './WorldLore';
import WorldCustomEntities from './WorldCustomEntities';
import CustomTypeManager from './CustomTypeManager';
import AiLoreDrawer from './AiLoreDrawer';
import { PublicationActions } from './PublicationTools';
import { entityTypes, type EntityRef } from './connectedLore';
import { initialLore, LoreAvatar, LoreConnections, LoreFieldsEditor, LoreHeader, LoreStory } from './LoreProfile';
import WorldNavigation, { worldDate, worldNumber } from './WorldNavigation';
import WorldLibrary from './WorldLibrary';
import WorldMapPreview from './WorldMapPreview';
import { dashboardPath, onRouteClick, worldPath, worldsPath, type Navigate } from './routes';
import {
  assignMap, createWorldMap, featureKinds, featurePosition, linkPlace, mapFeature, matchWorldEntries, onWorldUpdated, placeKinds, placePath,
  type CustomEntityType, type FeatureLink, type FeatureTarget, type MapLink, type Place, type PlaceFields,
  type LoreKind, type PlaceKind, type PlaceLink, type PlaceOnMap, type PlaceSummary, type World, type WorldLocation, type WorldView,
} from './worlds';
import './worldPages.css';

const LoreBoards = lazy(() => import('./LoreBoards'));
const WorldEvents = lazy(() => import('./WorldEvents'));
const WorldStories = lazy(() => import('./WorldStories'));
const studioViews = new Set<WorldView>(['boards', 'events', 'stories']);
const sectionTitle: Record<WorldView | 'link', string> = {
  maps: 'نقشه‌ها', places: 'مکان‌ها', characters: 'شخصیت‌ها', factions: 'گروه‌ها',
  boards: 'تخته روابط', events: 'رویدادها', stories: 'داستان‌ها', customs: 'بخش‌های سفارشی', link: 'مکان‌ها',
};

type Props = {
  target?: FeatureTarget;
  address?: { worldId: string; tab: WorldView; entry?: string; type?: string };
  previous?: WorldLocation;
  lastWorldId?: string;
  onLibraryWorld: (id?: string) => void;
  navigate: Navigate;
  onDirty: (dirty: boolean) => void;
  flushBoard: RefObject<(() => Promise<boolean>) | null>;
  onClose: (location: WorldLocation) => void;
  onJump: (target: FeatureTarget, position: { x: number; y: number }) => void;
  onPlaceOnMap: (destination: PlaceOnMap, location: WorldLocation) => void;
};
type View = WorldView | 'link';
const errorText = (error: unknown) => error instanceof Error ? error.message : 'خطا در ارتباط با سرور.';
const json = (method: string, body: object) => ({ method, body: JSON.stringify(body) });

export default function WorldWorkspace({ target, address, previous, lastWorldId, onLibraryWorld, navigate, onDirty, flushBoard, onClose, onJump, onPlaceOnMap }: Props) {
  const ask = useActionDialog();
  const heading = useRef<HTMLHeadingElement>(null);
  const userId = useAccount(state => state.user?.id);
  const mapId = useAccount(state => state.mapId);
  const initialMapId = useRef(mapId);
  const initialAddress = useRef(address);
  const seenAddress = useRef(address && worldPath(address.worldId, address.tab, address.entry, address.type));
  const localAddress = useRef<string | undefined>(undefined);
  type CabinetView = Exclude<WorldView, 'boards' | 'events' | 'stories'>;
  const previousSection = useRef<CabinetView>(
    address?.tab && !studioViews.has(address.tab) ? address.tab as CabinetView : 'maps');
  const [worlds, setWorlds] = useState<World[]>([]);
  // The avatar studio saves the world's default art style; keep our copy (and its rowversion) current.
  useEffect(() => onWorldUpdated(saved =>
    setWorlds(list => list.map(item => item.id === saved.id ? { ...item, ...saved, counts: item.counts } : item))), []);
  const [maps, setMaps] = useState<SavedMap[]>([]);
  const [worldId, setWorldId] = useState('');
  const [places, setPlaces] = useState<PlaceSummary[]>([]);
  const [place, setPlace] = useState<Place | null>(null);
  const [boardId, setBoardId] = useState(address?.tab === 'boards' ? address.entry : undefined);
  const [eventId, setEventId] = useState(address?.tab === 'events' ? address.entry : previous?.eventId);
  const [storyId, setStoryId] = useState(address?.tab === 'stories' ? address.type : previous?.storyId);
  const [chapterId, setChapterId] = useState(address?.tab === 'stories' ? address.entry : previous?.chapterId);
  const [customTypes, setCustomTypes] = useState<CustomEntityType[]>([]);
  const [customTypeId, setCustomTypeId] = useState(address?.tab === 'customs' ? address.type ?? previous?.customTypeId : previous?.customTypeId);
  const [customEntityId, setCustomEntityId] = useState(address?.tab === 'customs' ? address.entry : previous?.customEntityId);
  const [typeManager, setTypeManager] = useState<{ open: boolean; editing?: CustomEntityType | null }>({ open: false });
  const [loreIds, setLoreIds] = useState<Partial<Record<LoreKind, string>>>(() => {
    const initial = previous?.worldId === address?.worldId ? previous?.loreIds : undefined;
    return address?.tab === 'characters' || address?.tab === 'factions'
      ? { ...initial, [address.tab]: address.entry ?? initial?.[address.tab] } : initial ?? {};
  });
  const [view, setView] = useState<View>(target ? 'link' : address?.tab ?? 'maps');
  const [worldForm, setWorldForm] = useState<'create' | 'rename' | null>(null);
  const [placeForm, setPlaceForm] = useState<'create' | 'edit' | null>(null);
  const [mapForm, setMapForm] = useState(false);
  const [linkPicker, setLinkPicker] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [query, setQuery] = useState('');
  const [renameWorldId, setRenameWorldId] = useState<string>();
  const [initialized, setInitialized] = useState(false);
  const [mapQuery, setMapQuery] = useState('');
  const [busy, setBusy] = useState(Boolean(userId));
  const [message, setMessage] = useState('');
  const [calendarRevision, setCalendarRevision] = useState(0);
  const [storiesNavExpanded, setStoriesNavExpanded] = useState(false);
  const world = worlds.find(item => item.id === worldId);
  const storiesFocus = view === 'stories' && Boolean(world);
  const charactersFocus = view === 'characters' && Boolean(world);
  const currentMap = maps.find(map => map.id === mapId);
  const worldMaps = maps.filter(map => worldId && map.worldId === worldId);
  const otherMaps = maps.filter(map => !worldId || map.worldId !== worldId);
  const candidates = matchWorldEntries(places, query);
  const activeCustomType = customTypes.find(type => type.id === customTypeId) ?? customTypes[0];
  const location: WorldLocation = {
    worldId, view: view === 'link' ? 'places' : view, placeId: place?.id, boardId, eventId, storyId, chapterId,
    customTypeId, customEntityId, loreIds,
  };
  const isLibrary = !address;
  const visibleMaps = matchWorldEntries(worldMaps.map(map => ({ ...map, name: map.title, aliases: [] })), mapQuery);
  const activeWorlds = worlds.filter(item => !item.isArchived);
  const spotlightWorld = activeWorlds.find(item => item.id === (lastWorldId ?? previous?.worldId))
    ?? activeWorlds.find(item => item.id === currentMap?.worldId)
    ?? activeWorlds[0];
  const formWorld = worlds.find(item => item.id === renameWorldId) ?? world;

  useEffect(() => {
    if (isLibrary) onLibraryWorld(spotlightWorld?.id);
  }, [isLibrary, onLibraryWorld, spotlightWorld?.id]);

  useEffect(() => {
    if (!isLibrary) heading.current?.focus();
  }, [isLibrary]);
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty, onDirty]);
  useEffect(() => {
    if (!busy && initialAddress.current?.tab === 'maps' && initialAddress.current.entry) {
      document.getElementById('world-map-' + initialAddress.current.entry)?.scrollIntoView({ block: 'nearest' });
    }
  }, [busy]);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    async function initialize() {
      try {
        const [nextWorlds, nextMaps] = await Promise.all([
          api<World[]>('/worlds', { signal: controller.signal }),
          api<SavedMap[]>('/maps', { signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;
        const selected = nextMaps.find(map => map.id === initialMapId.current);
        const requested = initialAddress.current;
        const active = nextWorlds.find(item => item.id === requested?.worldId)?.id ?? '';
        if (target && !requested) {
          const destination = nextWorlds.find(item => item.id === selected?.worldId)?.id ?? nextWorlds[0]?.id;
          if (destination) {
            await navigate(worldPath(destination, 'places'), { replace: true, approved: true });
            return;
          }
        }
        const [nextPlaces, nextLinks, nextCustomTypes] = await Promise.all([
          active ? api<PlaceSummary[]>(placePath(active), { signal: controller.signal }) : [],
          target && selected?.worldId
            ? api<MapLink[]>('/maps/' + selected.id + '/place-links', { signal: controller.signal }) : [],
          active ? api<CustomEntityType[]>('/worlds/' + active + '/custom-types', { signal: controller.signal }) : [],
        ]);
        const featureLink = nextLinks.find(link => link.kind === target?.kind && link.featureId === target.id);
        const requestedPlace = requested?.tab === 'places' ? requested.entry ?? previous?.placeId : undefined;
        const entryId = featureLink?.placeId ?? nextPlaces.find(item => item.id === requestedPlace)?.id;
        const entry = entryId ? await api<Place>(placePath(active, entryId), { signal: controller.signal }) : null;
        if (controller.signal.aborted) return;
        setWorlds(nextWorlds);
        setMaps(nextMaps);
        setWorldId(active);
        setPlaces(nextPlaces);
        setCustomTypes(nextCustomTypes);
        if (requested?.tab === 'customs') {
          setCustomTypeId(requested.type ?? nextCustomTypes[0]?.id);
          setCustomEntityId(requested.entry);
        } else if (!customTypeId && nextCustomTypes[0]) setCustomTypeId(nextCustomTypes[0].id);
        setPlace(entry);
        if (featureLink) {
          setView('places');
          void navigate(worldPath(active, 'places', featureLink.placeId), { replace: true, approved: true });
        }
        if (requested && !active) setMessage('این جهان پیدا نشد یا به آن دسترسی ندارید.');
      } catch (error) {
        if (!controller.signal.aborted) setMessage(errorText(error));
      } finally {
        if (!controller.signal.aborted) { setBusy(false); setInitialized(true); }
      }
    }
    // Strict Mode replays setup and cleanup in development. Start only after that cycle.
    const start = window.setTimeout(() => void initialize(), 0);
    return () => {
      window.clearTimeout(start);
      controller.abort();
    };
  }, [userId, target, previous, navigate]);

  const addressKey = address && worldPath(address.worldId, address.tab, address.entry, address.type);
  useEffect(() => {
    if (!address || address.worldId !== worldId || !addressKey || addressKey === seenAddress.current) return;
    seenAddress.current = addressKey;
    if (addressKey === localAddress.current) return;
    const { tab, entry, type } = address;
    setView(tab);
    if (!studioViews.has(tab)) previousSection.current = tab as CabinetView;
    setDirty(false);
    setWorldForm(null);
    setPlaceForm(null);
    setMapForm(false);
    setLinkPicker(false);
    if (tab === 'boards') setBoardId(entry);
    if (tab === 'events') setEventId(entry);
    if (tab === 'stories') {
      setStoryId(type);
      setChapterId(entry);
    }
    if (tab === 'customs') {
      setCustomTypeId(type ?? customTypes[0]?.id);
      setCustomEntityId(entry);
    }
    if (tab === 'characters' || tab === 'factions') setLoreIds(ids => ({ ...ids, [tab]: entry }));
    if (tab === 'maps' && entry) requestAnimationFrame(() => document.getElementById('world-map-' + entry)?.scrollIntoView({ block: 'nearest' }));
    if (tab !== 'places') return;
    setPlace(null);
    if (!entry) return;
    const controller = new AbortController();
    void api<Place>(placePath(worldId, entry), { signal: controller.signal }).then(item => {
      if (!controller.signal.aborted) setPlace(item);
    }, error => { if (!controller.signal.aborted) setMessage(errorText(error)); });
    return () => controller.abort();
  }, [addressKey, worldId]);

  async function run(action: () => Promise<void>) {
    setMessage('');
    setBusy(true);
    try { await action(); }
    catch (error) { setMessage(errorText(error)); }
    finally { setBusy(false); }
  }

  async function approveDiscard() {
    if (dirty && !await ask({
      title: 'ویرایش‌های ذخیره‌نشدهٔ دفتر جهان',
      message: 'با ادامه دادن، تغییرات ذخیره‌نشدهٔ این فرم کنار گذاشته می‌شوند.',
      actionLabel: 'کنار گذاشتن تغییرات',
    })) return false;
    return await flushBoard.current?.() ?? true;
  }

  async function close() {
    if (!busy && await approveDiscard()) onClose(location);
  }

  async function cancelForm(closeForm: () => void) {
    if (!await approveDiscard()) return;
    closeForm();
    setDirty(false);
  }

  async function openWorldForm(form: 'create' | 'rename', id?: string) {
    if (!await approveDiscard()) return;
    setPlaceForm(null);
    setMapForm(false);
    setRenameWorldId(id);
    setWorldForm(form);
    setDirty(false);
  }

  function setAddress(section: WorldView, entry?: string, replace = true, type?: string) {
    if (!worldId) return;
    const path = worldPath(worldId, section, entry, type ?? (section === 'customs' ? customTypeId : undefined));
    localAddress.current = path;
    void navigate(path, { replace, approved: true });
  }

  async function reloadCustomTypes() {
    if (!worldId) return;
    const rows = await api<CustomEntityType[]>('/worlds/' + worldId + '/custom-types');
    setCustomTypes(rows);
    if (!rows.some(row => row.id === customTypeId)) setCustomTypeId(rows[0]?.id);
  }

  function managementPath(id: string) {
    if (previous?.worldId !== id) return worldPath(id);
    const section = previous.view;
    const entry = section === 'places' ? previous.placeId : section === 'boards' ? previous.boardId :
      section === 'events' ? previous.eventId : section === 'stories' ? previous.chapterId :
      section === 'maps' ? undefined : previous.loreIds?.[section as LoreKind];
    return worldPath(id, section, entry);
  }

  async function openPlace(id: string) {
    const entry = await api<Place>(placePath(worldId, id));
    setPlace(entry);
    setPlaceForm(null);
    setLinkPicker(false);
    setWorldForm(null);
    setDirty(false);
    setView('places');
    setAddress('places', id, view !== 'boards');
  }

  async function changeView(next: View, typeId?: string) {
    if (view === next && (next !== 'customs' || (typeId ?? customTypeId) === customTypeId) && next !== 'link')
      return true;
    if (!await approveDiscard()) return false;
    setPlaceForm(null);
    setWorldForm(null);
    setMapForm(false);
    setLinkPicker(false);
    setDirty(false);
    setMessage('');
    setView(next);
    if (next === 'customs') {
      const nextType = typeId ?? customTypeId ?? customTypes[0]?.id;
      if (nextType) setCustomTypeId(nextType);
    }
    if (!studioViews.has(next as WorldView) && next !== 'link') previousSection.current = next as CabinetView;
    if (next !== 'link') setAddress(next, next === 'places' ? place?.id : next === 'boards' ? boardId :
      next === 'events' ? eventId : next === 'stories' ? chapterId :
      next === 'customs' ? customEntityId :
      next === 'maps' ? undefined : loreIds[next as LoreKind], view === next,
      next === 'customs' ? typeId ?? customTypeId : next === 'stories' ? storyId : undefined);
    return true;
  }

  async function followLore(kind: LoreKind, id: string) {
    if (await changeView(kind)) {
      setLoreIds(ids => ({ ...ids, [kind]: id }));
      setAddress(kind, id);
    }
  }

  async function openEntity(entity: EntityRef) {
    const tab = entityTypes[entity.type].tab;
    if (tab === 'places') {
      if (await approveDiscard()) void run(() => openPlace(entity.id));
    } else if (tab === 'maps') {
      if (await changeView(tab)) {
        setMapQuery('');
        setAddress(tab, entity.id);
        requestAnimationFrame(() => document.getElementById('world-map-' + entity.id)?.scrollIntoView({ block: 'nearest' }));
      }
    } else if (tab === 'events') {
      if (await changeView('events')) {
        setEventId(entity.id);
        setAddress('events', entity.id);
      }
    } else if (tab === 'stories') {
      if (view === 'stories') {
        if (entity.type === 6 ? entity.id === chapterId : entity.id === storyId) return;
        if (!await approveDiscard()) return;
      }
      if (await changeView('stories')) {
        const parent = entity.type === 7 ? entity.id : entity.parentId ?? storyId;
        if (parent) setStoryId(parent);
        const chapter = entity.type === 6 ? entity.id : undefined;
        setChapterId(chapter);
        setAddress('stories', chapter, true, parent);
      }
    } else if (tab === 'characters' || tab === 'factions') {
      await followLore(tab, entity.id);
    } else if (tab === 'customs') {
      const typeId = entity.parentId ?? customTypeId;
      if (await changeView('customs', typeId ?? undefined)) {
        setCustomEntityId(entity.id);
        setAddress('customs', entity.id, true, typeId ?? undefined);
      }
    } else if (tab === 'boards') {
      if (await changeView('boards')) {
        setBoardId(entity.id);
        setAddress('boards', entity.id);
      }
    }
  }

  function submitWorld(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name'));
    const editing = worldForm === 'rename' && formWorld;
    void run(async () => {
      const saved = await api<World>(editing ? '/worlds/' + editing.id : '/worlds',
        json(editing ? 'PUT' : 'POST', { name, version: editing ? editing.version : null }));
      setWorlds(list => editing ? list.map(item => item.id === saved.id ? { ...item, ...saved } : item) : [...list, saved]);
      setDirty(false);
      setWorldForm(null);
      if (!editing && (view !== 'link' || !currentMap?.worldId)) {
        await navigate(worldPath(saved.id, view === 'link' ? 'places' : 'maps'), { approved: true });
      }
    });
  }

  function savedFeature(): FeatureLink {
    if (!target || !mapFeature(useEditor.getState().document, target))
      throw new Error('عنصر انتخاب‌شده روی نقشه موجود نیست.');
    const account = useAccount.getState();
    if (!account.mapId || !targetInSavedScene(target))
      throw new Error('برای پیوند دادن این عنصر، ابتدا نقشه را ذخیره کنید.');
    return { ...target, mapId: account.mapId };
  }

  function updateMap(saved: SavedMap) {
    setMaps(list => [saved, ...list.filter(item => item.id !== saved.id)]);
  }

  function changeMembership(map: SavedMap, id: string | null) {
    return run(async () => {
      updateMap(await assignMap(map, id));
      setMessage('عضویت نقشه ذخیره شد.');
    });
  }

  function mapCard(map: SavedMap, inWorld: boolean) {
    const title = map.title;
    return <li key={map.id} id={'world-map-' + map.id} className={inWorld ? 'world-atlas-card' : 'world-map-card'}
      data-highlighted={address?.tab === 'maps' && address.entry === map.id || undefined}>
      {inWorld ? <WorldMapPreview key={map.version} mapId={map.id} version={map.version}/> : <MapIcon aria-hidden="true" size={19}/>}
      <div className={inWorld ? 'world-atlas-card-title' : undefined}>
        <h3 dir="auto">{title}</h3>
        <small>{map.id === mapId ? 'نقشهٔ باز در ویرایشگر' : !inWorld
          ? worlds.find(item => item.id === map.worldId)?.name ?? 'بدون جهان'
          : <bdi>{map.width.toLocaleString('fa-IR')} × {map.height.toLocaleString('fa-IR')}</bdi>}</small>
        {inWorld && <time dateTime={map.updatedAt}>{worldDate.format(new Date(map.updatedAt))}</time>}
      </div>
      <div className={inWorld ? 'world-actions world-atlas-card-actions' : 'world-actions'}>
        <button type="button" className="primary-button" aria-label={'باز کردن نقشهٔ ' + title}
          onClick={async () => {
            if (await approveDiscard()) void run(async () => { if (await openInStudio(map.id)) onClose(location); });
          }}>باز کردن نقشه</button>
        {world && !map.worldId && <button className="secondary-button" type="button"
          aria-label={'افزودن نقشهٔ ' + title + ' به این جهان'}
          onClick={() => void changeMembership(map, worldId)}>افزودن به این جهان</button>}
      </div>
      {world && map.worldId && <details className={inWorld ? 'world-map-membership world-atlas-membership' : 'world-map-membership'}>
        <summary>عضویت جهان</summary>
        <form key={map.version} onSubmit={event => {
          event.preventDefault();
          const id = String(new FormData(event.currentTarget).get('worldId'));
          void changeMembership(map, id || null);
        }}>
          <label>جهان نقشه<select name="worldId" defaultValue={map.worldId}>
            <option value="">بدون جهان</option>
            {worlds.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <button className="secondary-button" type="submit">ذخیرهٔ عضویت</button>
        </form>
      </details>}
    </li>;
  }

  function submitPlace(fields: PlaceFields) {
    const editing = placeForm === 'edit' && place;
    void run(async () => {
      const feature = !editing && view === 'link' ? savedFeature() : undefined;
      const path = placePath(worldId, editing ? place.id : undefined);
      const saved = await api<{ id: string }>(path, json(editing ? 'PUT' : 'POST', {
        ...fields, version: editing ? place.version : null, feature,
      }));
      const id = editing ? place.id : saved.id;
      setPlaces(list => [...list.filter(item => item.id !== id), {
        id, name: fields.name.trim(), kind: fields.kind, summary: fields.summary, avatarUrl: editing ? place.avatarUrl : null,
        aliases: [...new Set(fields.aliases.map(alias => alias.trim()))],
      }]);
      setPlace(null);
      setDirty(false);
      setPlaceForm(null);
      setView('places');
      await openPlace(id);
    });
  }

  async function openInStudio(id: string) {
    const account = useAccount.getState();
    const editor = useEditor.getState();
    if (account.mapId !== id) {
      const dirtyMap = account.mapId ? JSON.stringify(editor.document) !== account.savedJson
        : editor.past.length > 0 || editor.generation > 1 || recoveredDraft;
      if (dirtyMap && !await ask({
        title: 'ویرایش‌های ذخیره‌نشدهٔ نقشه',
        message: 'برای باز کردن نقشهٔ انتخاب‌شده، ویرایش‌های ذخیره‌نشدهٔ نقشهٔ جاری کنار گذاشته می‌شوند.',
        actionLabel: 'کنار گذاشتن و باز کردن نقشه',
      })) return false;
      await openMap(id);
      useEditor.getState().setZoom(1);
    }
    return true;
  }

  async function jump(link: PlaceLink) {
    if (!await openInStudio(link.mapId)) return;
    const feature = { kind: link.kind, id: link.featureId };
    const position = featurePosition(useEditor.getState().document, feature);
    if (!position) throw new Error('این عنصر در نسخهٔ کنونی نقشه موجود نیست.');
    onJump(feature, position);
    onClose(location);
  }

  const featureSaved = target ? targetInSavedScene(target) : false;
  function archiveWorld(item: World) {
    const archived = !item.isArchived;
    return run(async () => {
      const saved = await api<World>('/worlds/' + item.id + '/archive',
        json('PUT', { isArchived: archived, version: item.version }));
      setWorlds(list => list.map(entry => entry.id === saved.id ? { ...entry, ...saved } : entry));
      setMessage(archived ? 'جهان بایگانی شد.' : 'جهان از بایگانی بازگردانده شد.');
      heading.current?.focus();
    });
  }

  async function deleteWorld(item: World) {
    if (!item.canDelete || !await ask({
      title: 'حذف دائمی جهان',
      message: 'جهان «' + item.name + '» برای همیشه حذف می‌شود. این کار قابل بازگشت نیست.',
      actionLabel: 'حذف جهان',
      destructive: true,
    })) return;

    await run(async () => {
      try {
        await api<void>('/worlds/' + item.id, { method: 'DELETE', headers: { 'If-Match': item.version } });
        setWorlds(list => list.filter(entry => entry.id !== item.id));
        setMessage('جهان حذف شد.');
        heading.current?.focus();
      } catch (error) {
        // Refresh the list if content or the world version changed after it was loaded.
        const latest = await api<World[]>('/worlds').catch(() => undefined);
        if (latest) setWorlds(latest);
        throw error;
      }
    });
  }

  const worldFormMarkup = worldForm && <form className="world-form" onSubmit={submitWorld} key={worldForm + (formWorld?.id ?? '')}>
          <label>نام جهان<input name="name" dir="auto" required maxLength={160}
            defaultValue={worldForm === 'rename' ? formWorld?.name : ''} onChange={() => setDirty(true)}/></label>
          <div className="world-actions">
            <button className="primary-button" type="submit">{worldForm === 'create' ? 'ساخت جهان' : 'ذخیرهٔ نام'}</button>
            <button className="secondary-button" type="button" onClick={() => void cancelForm(() => setWorldForm(null))}>لغو</button>
          </div>
        </form>;
  if (isLibrary && !target) return <WorldLibrary worlds={worlds} maps={maps} active={spotlightWorld}
    mapId={mapId} signedIn={Boolean(userId)} loading={Boolean(userId) && !initialized} busy={busy}
    message={message} heading={heading} form={worldFormMarkup} navigate={navigate} managementPath={managementPath}
    onCreate={() => void openWorldForm('create')} onSettings={item => void openWorldForm('rename', item.id)}
    onArchive={archiveWorld} onDelete={deleteWorld}
    onEditor={close} onRefresh={() => void run(async () => setMaps(await api<SavedMap[]>('/maps')))}
    onOpenMap={async id => {
      if (await approveDiscard()) void run(async () => { if (await openInStudio(id)) onClose(location); });
    }}/>;

  const savedTarget = featureSaved && currentMap?.worldId;
  const selectedFeature = target && mapFeature(useEditor.getState().document, target);
  if (view === 'boards' && address) return <main className="world-workspace world-board-workspace" dir="rtl" aria-label="تخته روابط">
    {world && userId ? <Suspense fallback={<BoardLoading onBack={() => void changeView(previousSection.current)}>در حال آماده‌سازی تخته روابط…</BoardLoading>}>
      <LoreBoards key={worldId} world={worldId} worldName={world.name} selected={boardId} onSelect={id => {
        setBoardId(id);
        setAddress('boards', id);
      }} onBack={() => void changeView(previousSection.current)} onDashboard={() => void navigate(dashboardPath(worldId))}
        onOpen={entity => void openEntity(entity)} onDirty={setDirty} approveDiscard={approveDiscard} flushRef={flushBoard}/>
      <div className="ai-lore-board-launch"><AiLoreDrawer key={worldId} world={worldId} onOpen={entity => void openEntity(entity)}/></div>
    </Suspense> : <BoardLoading onBack={() => void navigate(worldsPath)}>
      {message || (userId ? 'در حال دریافت جهان…' : 'برای باز کردن تخته وارد حساب کاربری شوید.')}
    </BoardLoading>}
  </main>;
  return <main className={isLibrary ? 'world-workspace' : 'world-workspace world-cabinet'
    + (storiesFocus ? ' world-cabinet--stories' : '') + (charactersFocus ? ' world-cabinet--characters' : '')}
    dir="rtl" aria-labelledby="world-workspace-title">
    <div className={isLibrary ? 'world-layout' : 'world-cabinet-grid' + (storiesFocus ? ' world-cabinet-grid--stories' : '')
      + (charactersFocus ? ' world-cabinet-grid--characters' : '')
      + (storiesFocus && !storiesNavExpanded ? ' is-nav-collapsed' : '')}>
    {!isLibrary && world && <WorldNavigation world={world.id} name={world.name}
      current={view === 'link' ? 'places' : view} navigate={navigate}
      customTypes={customTypes} customTypeId={customTypeId}
      compact={storiesFocus && !storiesNavExpanded}
      onNewCustomType={() => setTypeManager({ open: true })}
      onSection={(section, typeId) => { if (!busy) void changeView(section, typeId); }}/>}
    <div className={isLibrary ? undefined : 'world-cabinet-content world-management'
      + (storiesFocus ? ' world-cabinet-content--stories' : '')
      + (charactersFocus ? ' world-cabinet-content--characters' : '')}>
    {storiesFocus ? <header className="world-stories-crumb">
      <button type="button" className="icon-button" aria-pressed={storiesNavExpanded}
        aria-label={storiesNavExpanded ? 'جمع‌کردن ناوبری' : 'گسترش ناوبری'}
        onClick={() => setStoriesNavExpanded(value => !value)}><PanelLeft size={16}/></button>
      <nav aria-label="مسیر داستان‌ها">
        <button type="button" className="linkish" onClick={() => void changeView('maps')}>
          <bdi>{world?.name}</bdi>
        </button>
        <span aria-hidden="true">‹</span>
        <strong id="world-workspace-title">داستان‌ها</strong>
      </nav>
      <div className="world-stories-crumb-actions">
        {userId && world && <AiLoreDrawer key={worldId} world={worldId} onOpen={entity => void openEntity(entity)}/>}
        <button className="secondary-button" type="button" onClick={close} disabled={busy}>
          بازگشت <ArrowLeft size={14}/>
        </button>
      </div>
    </header> : charactersFocus ? <h1 ref={heading} tabIndex={-1} id="world-workspace-title" className="visually-hidden">
      <bdi>{world?.name}</bdi>
    </h1> : <header className={isLibrary ? 'world-hero' : 'world-manager-header'}>
      <div className="world-hero-title">
        <span className="world-hero-icon">{isLibrary ? <Globe2 size={27}/> : <BookOpen size={27}/>}</span>
        <div><h1 ref={heading} tabIndex={-1} id="world-workspace-title">{world ? <bdi>{world.name}</bdi> : isLibrary ? 'جهان‌ها' : 'مدیریت جهان'}</h1>
          {isLibrary && <p>نقشه‌ها، مکان‌ها و پرونده‌های هر جهان</p>}
          {!isLibrary && <small>مدیریت جهان</small>}</div>
      </div>
      <div className="world-actions">
        {userId && world && <AiLoreDrawer key={worldId} world={worldId} onOpen={entity => void openEntity(entity)}/>}
        {userId && world && <PublicationActions key={'publication:' + worldId} world={worldId} beforeCalendar={approveDiscard}
          calendarSaved={() => {
            if (view === 'events') setDirty(false);
            setCalendarRevision(value => value + 1);
          }}/>}
        {userId && <button type="button" className={world ? 'secondary-button' : 'primary-button'} disabled={busy}
          onClick={() => void openWorldForm(world ? 'rename' : 'create')}>
          {world ? <Settings2 size={16}/> : <Plus size={16}/>} {world ? 'تغییر نام جهان' : 'جهان تازه'}
        </button>}
        <button className="secondary-button world-back-editor" type="button" onClick={close} disabled={busy}>بازگشت به ویرایشگر نقشه <ArrowLeft size={16}/></button>
      </div>
    </header>}
    {!userId ? <p>برای ساخت جهان و ذخیرهٔ مکان‌ها، از بخش حساب کاربری وارد شوید.</p> :
      <fieldset className={'world-body' + (storiesFocus ? ' world-body--stories' : '')} disabled={busy} aria-busy={busy}>
        {worldFormMarkup}
        {world && view !== 'maps' && view !== 'boards' && view !== 'stories' && view !== 'characters' && <header className="world-manager-section-title">
          <h2>{view === 'customs' ? activeCustomType?.name ?? sectionTitle.customs : sectionTitle[view]}</h2>
          {view === 'customs' && activeCustomType && <button type="button" className="secondary-button"
            onClick={() => setTypeManager({ open: true, editing: activeCustomType })}>ویرایش نوع</button>}
        </header>}
        {(view === 'characters' || view === 'factions') && (world
          ? <WorldLore key={worldId + ':' + view} worldId={worldId} kind={view} places={places} selected={loreIds[view]}
            onSelect={id => { setLoreIds(ids => ({ ...ids, [view]: id })); setAddress(view, id); }}
            onLore={(kind, id) => void followLore(kind, id)}
            onEntity={entity => void openEntity(entity)}
            onPlace={async id => { if (await approveDiscard()) void run(() => openPlace(id)); }}
            dirty={dirty} onDirty={setDirty} approveDiscard={approveDiscard} run={run}/>
          : <p className="world-notice">برای ثبت شخصیت‌ها و گروه‌ها، یک جهان بسازید.</p>)}
        {view === 'customs' && (world && activeCustomType
          ? <WorldCustomEntities key={worldId + ':' + activeCustomType.id} worldId={worldId} type={activeCustomType}
            selected={customEntityId} onSelect={id => {
              setCustomEntityId(id); setAddress('customs', id, true, activeCustomType.id);
            }} onEntity={entity => void openEntity(entity)}
            dirty={dirty} onDirty={setDirty} approveDiscard={approveDiscard} run={run}/>
          : <p className="world-notice">{world
            ? 'هنوز نوع سفارشی‌ای نساخته‌اید. از «نوع جدید» شروع کنید.'
            : 'برای ساخت بخش‌های سفارشی، یک جهان بسازید.'}</p>)}
        {view === 'events' && (world
          ? <Suspense fallback={<LoadingSkeleton label="در حال آماده‌سازی گاه‌شمار…" variant="detail"/>}>
              <WorldEvents key={worldId + ':' + calendarRevision} world={worldId} selected={eventId} onSelect={id => {
                setEventId(id); setAddress('events', id);
              }} onOpen={entity => void openEntity(entity)} onDirty={setDirty} approveDiscard={approveDiscard}/>
            </Suspense>
          : <p className="world-notice">برای ثبت رویدادها، یک جهان بسازید.</p>)}
        {view === 'stories' && (world
          ? <Suspense fallback={<LoadingSkeleton label="در حال آماده‌سازی کارگاه داستان…" variant="editor"/>}>
              <WorldStories world={worldId} storyId={storyId} chapterId={chapterId}
                onSelectStory={id => { setStoryId(id); setChapterId(undefined); setAddress('stories', undefined, true, id); }}
                onSelectChapter={(nextStory, nextChapter) => {
                  setStoryId(nextStory); setChapterId(nextChapter); setAddress('stories', nextChapter, true, nextStory);
                }}
                onOpen={entity => void openEntity(entity)} onDirty={setDirty} approveDiscard={approveDiscard}
                customTypes={customTypes} onLoreCommitted={() => {
                  void api<PlaceSummary[]>(placePath(worldId)).then(setPlaces).catch(error => setMessage(errorText(error)));
                }}/>
            </Suspense>
          : <p className="world-notice">برای نوشتن داستان، یک جهان بسازید.</p>)}
        {view === 'maps' && (world || isLibrary) && <>
          {world && <section className="world-atlas" aria-labelledby="world-maps-title">
            <div className="world-manager-section-title">
              <h2 id="world-maps-title">نقشه‌ها <small>{worldNumber(worldMaps.length)}</small></h2>
              <div className="world-actions">
                {!currentMap && <button className="secondary-button" type="button" onClick={async () => {
                  if (!await approveDiscard()) return;
                  setMapForm(false);
                  setWorldForm(null);
                  setDirty(false);
                  void run(async () => {
                    const saved = await saveMap(false, worldId);
                    updateMap(saved);
                    setMessage('نقشهٔ جاری در این جهان ذخیره شد.');
                  });
                }}>ذخیرهٔ نقشهٔ جاری در این جهان</button>}
                <button className="primary-button" type="button" onClick={async () => {
                  if (!await approveDiscard()) return;
                  setWorldForm(null);
                  setMapForm(true);
                  setDirty(false);
                }}><Plus size={16}/> نقشهٔ تازه</button>
              </div>
            </div>
            {worldMaps.length > 0 && <label className="world-search atlas-search"><Search size={17}/>
              <input type="search" dir="auto" aria-label="جست‌وجوی نقشه" placeholder="جست‌وجوی نقشه"
                value={mapQuery} onChange={event => setMapQuery(event.target.value)}/>
            </label>}
            {mapForm && <div className="world-form world-map-form">
              <h3>ساخت نقشه در <bdi>{world.name}</bdi></h3>
              <MapSetupForm onChange={() => setDirty(true)} onCancel={() => void cancelForm(() => setMapForm(false))}
                onCreate={scene => void run(async () => {
                  const saved = await createWorldMap(worldId, scene);
                  updateMap(saved);
                  setMapForm(false);
                  setDirty(false);
                  setMessage('نقشه ساخته شد. برای ویرایش، آن را از فهرست باز کنید.');
                })}/>
            </div>}
            {visibleMaps.length ? <ul className="world-atlas-grid">
              {visibleMaps.map(map => mapCard(map, true))}
            </ul> : !mapForm && <div className="world-atlas-empty"><MapIcon size={33}/>
              <p>{mapQuery ? 'نقشه‌ای با این نام پیدا نشد.' : 'هنوز نقشه‌ای در این جهان نیست.'}</p>
            </div>}
          </section>}
          {(otherMaps.length > 0 || !world) && (world ? <details className="world-other-maps">
            <summary><FolderOpen size={17}/><span>نقشه‌های خارج از این جهان</span><small>{worldNumber(otherMaps.length)}</small></summary>
            <ul className="world-maps">{otherMaps.map(map => mapCard(map, false))}</ul>
          </details> : <section aria-labelledby="other-maps-title">
            <div className="world-section-header">
              <h2 id="other-maps-title">{world ? 'سایر نقشه‌های ذخیره‌شده' : 'نقشه‌های ذخیره‌شده'}</h2>
              <button className="secondary-button" type="button" onClick={() => void run(async () => {
                setMaps(await api<SavedMap[]>('/maps'));
              })}>تازه‌سازی نقشه‌ها</button>
            </div>
            {otherMaps.length ? <ul className="world-maps">{otherMaps.map(map => mapCard(map, false))}</ul>
              : <p className="world-notice">هنوز نقشه‌ای ذخیره نکرده‌اید. در ویرایشگر نقشه بسازید یا یک جهان تازه بسازید.</p>}
          </section>)}
        </>}
        {view === 'places' && !world && <p className="world-notice">برای ثبت مکان، یک جهان بسازید.</p>}
        {view === 'link' && <section className="world-link-setup">
          <h3><MapPin size={17}/> پیوند عنصر انتخاب‌شده به مکان</h3>
          {!selectedFeature ? <p>عنصر انتخاب‌شده روی نقشه موجود نیست.</p> : <>
            {!world && <p>ابتدا یک جهان بسازید تا عنصر و مکان در همان جهان باشند.</p>}
            {world && (!mapId || !featureSaved) && <button type="button" className="primary-button"
              onClick={() => void run(async () => { updateMap(await saveMap(false, worldId)); })}>ذخیرهٔ نقشه برای پیوند</button>}
            {featureSaved && !currentMap?.worldId && world && currentMap && <button type="button" className="primary-button"
              onClick={() => void run(async () => {
                updateMap(await assignMap(currentMap, world.id));
              })}>افزودن این نقشه به «{world.name}»</button>}
            {savedTarget && <p>مکانی از فهرست انتخاب کنید یا مکان تازه‌ای بسازید.</p>}
          </>}
        </section>}
        {world && (view === 'places' || view === 'link' && savedTarget && selectedFeature) &&
          <div className="world-places">
            <section className="world-index" aria-label="فهرست مکان‌ها">
              <button type="button" className="primary-button" onClick={async () => {
                if (!await approveDiscard()) return;
                setWorldForm(null);
                setPlaceForm('create');
                setPlace(null);
                setDirty(false);
              }}><Plus size={15}/> مکان تازه</button>
              <label>جست‌وجوی مکان<input type="search" value={query} dir="auto"
                onChange={event => setQuery(event.target.value)}/></label>
              {!busy && candidates.length === 0 && <p>{query ? 'مکانی پیدا نشد.' : 'هنوز مکانی ثبت نشده است.'}</p>}
              <ul>
                {candidates.map(item => <li key={item.id}>
                  <button type="button" aria-pressed={view === 'places' ? place?.id === item.id : undefined}
                    aria-label={view === 'link' ? 'پیوند به ' + item.name : item.name} onClick={async () => {
                    if (!await approveDiscard()) return;
                    if (view === 'places') void run(() => openPlace(item.id));
                    else void run(async () => {
                      await linkPlace(worldId, item.id, savedFeature());
                      setView('places');
                      await openPlace(item.id);
                    });
                  }}><span className="connected-list-item"><LoreAvatar name={item.name} url={item.avatarUrl}/><span>
                    {view === 'link' && 'پیوند به '}<bdi>{item.name}</bdi><small>{placeKinds[item.kind]}</small>
                  </span></span></button>
                </li>)}
              </ul>
            </section>
            <section className="world-detail" aria-label="جزئیات مکان">
              {placeForm ? <PlaceForm key={placeForm + (place?.id ?? '')} world={worldId}
                place={placeForm === 'edit' ? place : null}
                name={view === 'link' && selectedFeature
                  ? ('text' in selectedFeature ? selectedFeature.text : 'name' in selectedFeature ? selectedFeature.name : '') : ''}
                onChange={() => setDirty(true)}
                onCancel={() => void cancelForm(() => setPlaceForm(null))}
                onSubmit={submitPlace}/> : place ? <>
                <LoreHeader key={'header:' + place.id} world={worldId} entity={{ id: place.id, type: 1 }}
                  profile={place} subtitle={placeKinds[place.kind]} dirty={dirty} onDirty={setDirty} onReload={() => {
                    void run(async () => {
                      await openPlace(place.id);
                      setPlaces(await api<PlaceSummary[]>(placePath(worldId)));
                    });
                  }} onSummarySaved={updated => {
                    setPlace(current => current?.id === place.id ? { ...current, ...updated } : current);
                    setPlaces(items => items.map(item => item.id === place.id ? { ...item, summary: updated.summary } : item));
                  }}>
                  <div className="world-actions">
                    <button type="button" className="secondary-button" onClick={async () => {
                      if (!await approveDiscard()) return;
                      setWorldForm(null);
                      setPlaceForm('edit');
                      setDirty(false);
                    }}>ویرایش مکان</button>
                    <button type="button" className="secondary-button" onClick={async () => {
                      if (await approveDiscard()) void run(() => openPlace(place.id));
                    }}>تازه‌سازی مکان</button>
                    <button type="button" className="danger" onClick={async () => {
                      if (!await ask({
                        title: 'حذف مکان',
                        message: 'مکان «' + place.name + '» و پیوندهایش حذف می‌شوند. شخصیت‌ها و گروه‌های وابسته در دفتر جهان می‌مانند.',
                        actionLabel: 'حذف مکان',
                        destructive: true,
                      })) return;
                      void run(async () => {
                        await api(placePath(worldId, place.id), { method: 'DELETE', headers: { 'If-Match': place.version } });
                        setPlaces(list => list.filter(item => item.id !== place.id));
                        setPlace(null);
                        setDirty(false);
                      });
                    }}>حذف مکان</button>
                  </div>
                </LoreHeader>
                {place.aliases.length > 0 && <p dir="auto">{place.aliases.join('، ')}</p>}
                <LoreStory key={'story:' + place.id + ':' + place.version} world={worldId} profile={place} onOpen={entity => void openEntity(entity)}/>
                <div className="world-section-header place-link-header">
                  <h4>پیوندهای نقشه</h4>
                  <button className="primary-button" type="button" aria-expanded={linkPicker} disabled={dirty && !linkPicker}
                    onClick={() => setLinkPicker(open => !open)}><MapPin size={15}/>
                    {linkPicker ? 'بستن انتخاب نقشه' : 'پیوند به نقشه'}
                  </button>
                </div>
                {linkPicker && <PlaceMapPicker key={place.id} maps={worldMaps}
                  onMaps={() => changeView('maps')}
                  onLink={async feature => {
                    if (!await approveDiscard()) return;
                    await run(async () => {
                      await linkPlace(worldId, place.id, feature);
                      setLinkPicker(false);
                      await openPlace(place.id);
                      setMessage('پیوند مکان روی نقشه ذخیره شد.');
                    });
                  }}
                  onPlace={map => void run(async () => {
                    if (!await approveDiscard()) return;
                    if (!await openInStudio(map.id)) return;
                    const document = useEditor.getState().document;
                    if (!canEdit(document.layers, 'labels'))
                      throw new Error('برای افزودن نشان، لایهٔ نوشته‌ها را نمایش دهید و قفل آن را باز کنید.');
                    if (JSON.stringify(document) !== useAccount.getState().savedJson) {
                      if (!await ask({
                        title: 'ذخیرهٔ نقشه پیش از گذاشتن نشان',
                        message: 'برای گذاشتن نشان، ابتدا تغییرات نقشهٔ جاری ذخیره می‌شوند.',
                        actionLabel: 'ذخیره و ادامه',
                      })) return;
                      await saveMap();
                    }
                    onPlaceOnMap({ mapId: map.id, worldId, placeId: place.id, name: place.name }, location);
                  })}/>}
                {place.links.length === 0 && <p>هنوز به نقشه‌ای پیوند ندارد.</p>}
                <ul className="place-links">
                  {place.links.map(link => <li key={link.id}>
                    <span><bdi>{link.mapTitle}</bdi> <small>· {featureKinds[link.kind]}</small></span>
                    {link.available
                      ? <button type="button" className="secondary-button" onClick={async () => {
                        if (await approveDiscard()) void run(() => jump(link));
                      }}>نمایش روی نقشه</button>
                      : <small>عنصر روی نقشه موجود نیست</small>}
                    <button type="button" className="secondary-button" onClick={async () => {
                      if (!await ask({
                        title: 'برداشتن پیوند نقشه',
                        message: 'پیوند این مکان با «' + link.mapTitle + '» برداشته می‌شود.',
                        actionLabel: 'برداشتن پیوند', destructive: true,
                      })) return;
                      void run(async () => {
                        await api(placePath(worldId, place.id) + '/links/' + link.id, { method: 'DELETE' });
                        setPlace(current => current?.id === place.id
                          ? { ...current, links: current.links.filter(item => item.id !== link.id) } : current);
                      });
                    }}>برداشتن پیوند</button>
                  </li>)}
                </ul>
                <LoreConnections key={'connections:' + place.id} world={worldId}
                  entity={{ id: place.id, type: 1 }} profile={place} blocked={dirty}
                  onDirty={setDirty} onOpen={entity => void openEntity(entity)}/>
                <section className="lore-connections" aria-label="شخصیت‌های این مکان">
                  <h4>شخصیت‌های این مکان</h4>
                  {place.characters.length ? <ul className="lore-links">{place.characters.map(item => <li key={item.id}>
                    <button className="secondary-button" type="button" onClick={() => void followLore('characters', item.id)}><bdi>{item.name}</bdi></button>
                  </li>)}</ul> : <p>خانهٔ هیچ شخصیتی در این مکان ثبت نشده است.</p>}
                </section>
                <section className="lore-connections" aria-label="گروه‌های این مکان">
                  <h4>گروه‌های این مکان</h4>
                  {place.factions.length ? <ul className="lore-links">{place.factions.map(item => <li key={item.id}>
                    <button className="secondary-button" type="button" onClick={() => void followLore('factions', item.id)}><bdi>{item.name}</bdi></button>
                  </li>)}</ul> : <p>پایگاه هیچ گروهی در این مکان ثبت نشده است.</p>}
                </section>
              </> : view !== 'link' && <p className="world-notice">برای دیدن یادداشت‌ها یا تعیین جای یک مکان روی نقشه، آن را از فهرست انتخاب کنید.</p>}
            </section>
          </div>}
      </fieldset>}
    {(busy || message) && <p className="world-status" role="status">{busy ? 'در حال دریافت یا ذخیره…' : message}</p>}
    </div>
    </div>
    {worldId && <CustomTypeManager worldId={worldId} open={typeManager.open} editing={typeManager.editing}
      onClose={() => setTypeManager({ open: false })} onSaved={() => void reloadCustomTypes()}/>}
  </main>;
}

function BoardLoading({ onBack, children }: { onBack: () => void; children: string }) {
  return <div className="world-board-loading">
    <button type="button" className="secondary-button" onClick={onBack}><ArrowLeft size={16}/> دفتر جهان</button>
    {children.startsWith('در حال') ? <LoadingSkeleton label={children} variant="map"/> : <p role="status">{children}</p>}
  </div>;
}

function targetInSavedScene(target: FeatureTarget) {
  const { savedJson } = useAccount.getState();
  try { return Boolean(savedJson && mapFeature(JSON.parse(savedJson), target)); }
  catch { return false; }
}

function PlaceForm({ world, place, name, onChange, onCancel, onSubmit }: {
  world: string;
  place: Place | null;
  name: string;
  onChange: () => void;
  onCancel: () => void;
  onSubmit: (fields: PlaceFields) => void;
}) {
  const [draft, setDraft] = useState(() => initialLore(place ?? undefined));
  return <form className="place-form" onChange={onChange} onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onSubmit({
      name: String(data.get('name')),
      aliases: String(data.get('aliases')).split(/\r?\n/).map(alias => alias.trim()).filter(Boolean),
      kind: String(data.get('kind')) as PlaceKind,
      summary: String(data.get('summary')),
      ...draft,
    });
  }}>
    <h3>{place ? 'ویرایش مکان' : 'مکان تازه'}</h3>
    <label>نام مکان<input name="name" dir="auto" defaultValue={place?.name ?? name} maxLength={160} required/></label>
    <label>نوع مکان<select name="kind" defaultValue={place?.kind ?? 'other'}>
      {Object.entries(placeKinds).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
    </select></label>
    <label>نام‌های دیگر <small>هر نام در یک سطر</small>
      <textarea dir="auto" name="aliases" rows={2} maxLength={3220} defaultValue={place?.aliases.join('\n')}/>
    </label>
    <label>خلاصه<input name="summary" dir="auto" maxLength={500} defaultValue={place?.summary ?? ''}/></label>
    <LoreFieldsEditor world={world} draft={draft} onChange={value => { setDraft(value); onChange(); }}/>
    <div className="world-actions">
      <button className="primary-button" type="submit">ذخیرهٔ مکان</button>
      <button className="secondary-button" type="button" onClick={onCancel}>لغو</button>
    </div>
  </form>;
}
