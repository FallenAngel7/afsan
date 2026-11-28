import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Compass, Hand, Magnet, Map as MapIcon, MapPin, Maximize, Minimize, Minus, PanelRight, Plus, Redo2, Scan, Search, Sparkles, Undo2 } from 'lucide-react';
import AccountPanel from './AccountPanel';
import { ActionDialogProvider } from './ActionDialog';
import { restoreSession, useAccount } from './account';
import CommandPalette, { CommandPaletteTrigger } from './CommandPalette';
import { NewMap } from './EditorControls';
import ExportPanel from './ExportPanel';
import IllustratePanel from './IllustratePanel';
import MapCanvas from './MapCanvas';
import MapFiles from './MapFiles';
import MapStoryOverlay, { visibleStoryRoutes, type StoryInteraction } from './MapStoryOverlay';
import StudioInspector, { studioTools } from './StudioInspector';
import { StudioSessionProvider } from './StudioSessionContext';
import GlobalStudioPill from './storyStudio/GlobalStudioPill';
import type { ExportOptions } from './exportPolicy';
import { recoveredDraft, startDraftAutosave, useEditor } from './store';
import { fetchTemplate } from './template';
import WorldWorkspace from './WorldWorkspace';
import WorldDashboard from './WorldDashboard';
import { placeMapMarker, type FeatureTarget, type PlaceOnMap, type WorldLocation } from './worlds';
import { editorPath, onRouteClick, useAppRoute, worldPath, worldsPath, type Navigate } from './routes';
import { forgetIllustration } from './illustrate';
import type { MapRoutePoint, OverlayRoute, StoryLayerKey } from './mapStory';
import { ThemeSwitcher, useTheme, type PlatformTheme } from './ThemeSwitcher';


const fa = (n: number) => n.toLocaleString('fa-IR');

export default function App() {
  const { theme, setTheme } = useTheme();
  return <div className="studio" data-appearance={theme === 'parchment' ? 'light' : 'dark'} dir="rtl"><ActionDialogProvider>
    <StudioSessionProvider>
      <Studio theme={theme} onThemeChange={setTheme}/>
    </StudioSessionProvider>
  </ActionDialogProvider></div>;
}

function Studio({ theme, onThemeChange }: { theme: PlatformTheme; onThemeChange: (theme: PlatformTheme) => void }) {
  useEffect(startDraftAutosave, []);
  useEffect(() => { void restoreSession(); }, []);
  const s = useEditor();
  const [panel, setPanel] = useState<'tools'|'illustration'|null>(() => innerWidth>=1024?'tools':null);
  const [showIllustration, setShowIllustration] = useState(false);
  const onIllustrationExpand = useCallback((expanded: boolean) => {
    setShowIllustration(expanded);
    if (expanded) setPanel('illustration');
  }, []);
  const previewHost = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  const [canvasFullscreen, setCanvasFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const illustrationButton = useRef<HTMLButtonElement>(null);
  const owner = useAccount(state=>state.user?.id);
  const [available, setAvailable] = useState({ width: 0, height: 0 });
  const [templateStatus, setTemplateStatus] = useState('در حال دریافت نقشهٔ آغازین…');
  const pathActions = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [hand, setHand] = useState(false);
  const [navigationDirty, setNavigationDirty] = useState(false);
  const flushBoard = useRef<(() => Promise<boolean>) | null>(null);
  const { route, navigate } = useAppRoute(navigationDirty, flushBoard);
  const [worldTarget, setWorldTarget] = useState<FeatureTarget>();
  const pageNavigate = useCallback<Navigate>(async (url, options) => {
    if (!await navigate(url, options)) return false;
    if (url === editorPath || url === worldsPath && !options?.approved || url.endsWith('/dashboard')) setWorldTarget(undefined);
    return true;
  }, [navigate]);
  const isEditor = route.kind === 'editor';
  const worldResume = useRef<{ owner?: string; location: WorldLocation } | null>(null);
  const [placement, setPlacement] = useState<(PlaceOnMap & { id: string; point?: { x: number; y: number } }) | null>(null);
  const [placing, setPlacing] = useState(false);
  const [placementError, setPlacementError] = useState('');
  const [focusRoom, setFocusRoom] = useState<number | null>(null);
  const [mapFocus, setMapFocus] = useState<{ x: number; y: number; generation: number } | null>(null);
  const mapId = useAccount(state => state.mapId);
  const [storyMode, setStoryMode] = useState(false);
  const [storyInteraction, setStoryInteraction] = useState<StoryInteraction>('idle');
  const [storyRoutes, setStoryRoutes] = useState<OverlayRoute[]>([]);
  const [draftRoutePoints, setDraftRoutePoints] = useState<MapRoutePoint[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [timelineCursor, setTimelineCursor] = useState<number | null>(null);
  const [storyLayers, setStoryLayers] = useState<Record<StoryLayerKey, boolean>>({
    places: true, routes: true, events: true, chapters: true,
  });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [paletteSeed, setPaletteSeed] = useState('');
  useEffect(() => {
    if (!paletteOpen) setPaletteSeed('');
  }, [paletteOpen]);
  const [libraryWorldId, setLibraryWorldId] = useState<string>();
  const lastWorld = useRef<{ owner?: string; id: string } | null>(null);
  useEffect(() => {
    if (route.kind === 'manage' || route.kind === 'dashboard') lastWorld.current = { owner, id: route.worldId };
  }, [owner, route]);
  const paletteWorldId = route.kind === 'manage' || route.kind === 'dashboard' ? route.worldId
    : route.kind === 'worlds' ? libraryWorldId
    : worldResume.current && worldResume.current.owner === owner
      ? worldResume.current.location.worldId : undefined;
  const focusMarker = useRef<HTMLSpanElement>(null);
  const pan = useRef<{id:number;x:number;y:number;left:number;top:number}|null>(null);
  const exporter = useRef<{ exportFile: (options: ExportOptions) => Promise<void>; capture: () => Promise<Blob> } | null>(null);
  const registerExport = useCallback((run: typeof exporter.current) => { exporter.current = run; }, []);
  const storyBusy = storyInteraction !== 'idle';


  useEffect(() => {
    const element = viewport.current!;
    const observer = new ResizeObserver(() => setAvailable({
      width: element.clientWidth,
      height: element.clientHeight,
    }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (recoveredDraft) { setTemplateStatus('پیش‌نویس محلی بازیابی شد.'); return; }
    const controller = new AbortController();
    const initial = useEditor.getState().document;
    void fetchTemplate(controller.signal).then(doc => {
      const editor = useEditor.getState();
      if (editor.document === initial && editor.past.length === 0) {
        editor.loadTemplate(doc);
        setTemplateStatus('نقشهٔ آغازین از سرور بارگذاری شد.');
      } else setTemplateStatus('ویرایش‌های محلی حفظ شدند.');
    }).catch(() => {
      if (!controller.signal.aborted) setTemplateStatus('نقشهٔ محلی');
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    function onPalette(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat) return;
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 'k') return;
      const target = event.target;
      if (target instanceof HTMLElement &&
          (target.isContentEditable || target.closest('input, textarea, select, dialog'))) return;
      event.preventDefault();
      setPaletteOpen(value => !value);
    }
    window.addEventListener('keydown', onPalette);
    return () => window.removeEventListener('keydown', onPalette);
  }, []);

  useEffect(() => {
    if (!isEditor || placement) return;
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing ||
          (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest('input, textarea, select, dialog')))) return;
      if (!event.ctrlKey && !event.metaKey && !event.altKey && event.code === 'KeyI' && !event.repeat) {
        event.preventDefault();
        setPanel(current => current === 'illustration' ? null : 'illustration');
        return;
      }
      if (showIllustration) return;
      const editor = useEditor.getState();
      const key = event.key.toLowerCase();
      if (event.ctrlKey || event.metaKey) {
        if (event.altKey || !['z', 'y', 'd'].includes(key)) return;
        if (key === 'd') {
          if (editor.selection?.kind !== 'stamps') return;
          event.preventDefault();
          if (!event.repeat) editor.duplicateSelected();
          return;
        }
        event.preventDefault();
        if (key === 'y' || event.shiftKey) editor.redo();
        else editor.undo();
        return;
      }
      if (event.altKey) return;
      const stampSelected = editor.tool === 'select' && editor.selection?.kind === 'stamps';
      if ((editor.tool === 'stamp' || stampSelected) && (event.code === 'KeyR' || key === 'r')) {
        event.preventDefault();
        if (event.repeat) return;
        if (stampSelected) editor.rotateSelected(event.shiftKey ? -15 : 15);
        else editor.rotatePlacement(event.shiftKey ? -15 : 15);
        return;
      }
      if ((editor.tool === 'stamp' || stampSelected) && (event.code === 'KeyF' || key === 'f')) {
        event.preventDefault();
        if (event.repeat) return;
        if (stampSelected) editor.flipSelected();
        else editor.togglePlacementFlip();
        return;
      }
      const tool = studioTools.find(item => 'Key' + item.shortcut === event.code || item.shortcut.toLowerCase() === key);
      if (tool) {
        event.preventDefault();
        if (!event.repeat && editor.tool !== tool.id) editor.setTool(tool.id);
      } else if ((event.key === 'Delete' || event.key === 'Backspace') && editor.selection) {
        event.preventDefault();
        editor.deleteSelected();
      } else if (event.code === 'BracketLeft' || event.code === 'BracketRight' || key === '[' || key === ']') {
        event.preventDefault();
        editor.setRadius(editor.radius + (event.code === 'BracketLeft' || key === '[' ? -5 : 5));
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showIllustration, isEditor, placement]);

  const aspect = s.document.width / s.document.height;
  const fittedWidth = Math.max(1, Math.min(available.width - 40, (available.height - 88) * aspect));
  const changeZoom = (zoom: number) => s.setZoom(Math.round(zoom * 100) / 100);
  function focusFeature(target: FeatureTarget, position: { x: number; y: number }) {
    const editor = useEditor.getState();
    const account = useAccount.getState();
    if (account.user && account.mapId) forgetIllustration(account.user.id, account.mapId);
    setShowIllustration(false);
    editor.setTool('select');
    editor.select(target);
    editor.setZoom(Math.max(editor.zoom, 1.5));
    setPanel('tools');
    setHand(false);
    setFocusRoom(editor.generation);
    setMapFocus({
      x: position.x / editor.document.width,
      y: position.y / editor.document.height,
      generation: editor.generation,
    });
  }

  function openWorld(target?: FeatureTarget) {
    setWorldTarget(target);
    const remembered = worldResume.current?.owner === owner ? worldResume.current?.location : undefined;
    const entry = remembered?.view === 'places' ? remembered.placeId : remembered?.view === 'boards' ? remembered.boardId :
      remembered?.view === 'events' ? remembered.eventId :
      remembered?.view === 'stories' ? remembered.chapterId :
      remembered?.view === 'characters' || remembered?.view === 'factions' ? remembered.loreIds?.[remembered.view] : undefined;
    void navigate(!target && remembered?.worldId ? worldPath(remembered.worldId, remembered.view, entry) : worldsPath, { approved: true });
  }

  function closeWorld(location: WorldLocation, returnFocus = true) {
    worldResume.current = { owner, location };
    setWorldTarget(undefined);
    void navigate(editorPath, { approved: true });
    if (returnFocus) requestAnimationFrame(() => viewport.current?.focus({ preventScroll: true }));
  }

  function startPlacement(destination: PlaceOnMap, location: WorldLocation) {
    closeWorld(location, false);
    setHand(false);
    setPanel(null);
    setPlacementError('');
    setPlacement({ ...destination, id: crypto.randomUUID() });
    requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.place-on-map-hit')?.focus());
  }

  async function confirmPlacement() {
    if (!placement?.point || placing) return;
    setPlacing(true);
    setPlacementError('');
    try {
      await placeMapMarker(placement, placement.id, placement.point);
      setPlacement(null);
      openWorld();
    } catch (error) {
      setPlacementError(error instanceof Error ? error.message : 'ذخیرهٔ نشان ناموفق بود.');
    } finally {
      setPlacing(false);
    }
  }

  useEffect(() => {
    if (!mapFocus || mapFocus.generation !== s.generation) return;
    const frame = requestAnimationFrame(() => {
      const view = viewport.current;
      const marker = focusMarker.current;
      if (!view || !marker) return;
      const area = view.getBoundingClientRect();
      const point = marker.getBoundingClientRect();
      view.scrollTo(view.scrollLeft + point.left + point.width / 2 - area.left - view.clientWidth / 2,
        view.scrollTop + point.top + point.height / 2 - area.top - view.clientHeight / 2);
      view.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [fittedWidth, mapFocus, s.generation, s.zoom]);

  useEffect(() => {
    if (!mapFocus) return;
    const timer = setTimeout(() => setMapFocus(null), 3000);
    return () => clearTimeout(timer);
  }, [mapFocus]);
  const activeTool = studioTools.find(tool => tool.id === s.tool)!;
  useEffect(() => {
    const sync=()=>setCanvasFullscreen(document.fullscreenElement===stage.current);
    document.addEventListener('fullscreenchange',sync);
    return()=>document.removeEventListener('fullscreenchange',sync);
  }, []);
  async function toggleCanvasFullscreen() {
    setFullscreenError(false);
    try {
      if(document.fullscreenElement===stage.current)await document.exitFullscreen();
      else await stage.current?.requestFullscreen();
    } catch {
      setFullscreenError(true);
    }
  }

  useEffect(() => {
    if (isEditor || route.kind === 'dashboard') setWorldTarget(undefined);
    if (!isEditor) {
      setPlacement(null);
      setStoryMode(false);
      setStoryInteraction('idle');
      setDraftRoutePoints([]);
    }
  }, [isEditor, route.kind]);

  useEffect(() => {
    setStoryMode(false);
    setStoryInteraction('idle');
    setDraftRoutePoints([]);
    setStoryRoutes([]);
    setSelectedRouteId(null);
    setTimelineCursor(null);
  }, [mapId]);

  const displayingIllustration = showIllustration && !placement;
  const storyRouteViews = visibleStoryRoutes(storyRoutes, storyLayers.routes, timelineCursor);
  return <>
    <header className="topbar" hidden={route.kind === 'manage' && route.tab === 'boards'}>
      <a className="brand" href={worldsPath} aria-label="افسان، خانه" onClick={event =>
        onRouteClick(event, () => void pageNavigate(worldsPath))}><Compass size={22}/><span>افسان</span></a>
      {!placement && <nav className="app-nav" aria-label="ناوبری اصلی">
        <a href={worldsPath} aria-current={route.kind === 'worlds' || route.kind === 'manage' || route.kind === 'dashboard' ? 'page' : undefined}
          onClick={event => onRouteClick(event, () => void pageNavigate(worldsPath))}><BookOpen size={17}/><span>جهان‌ها</span></a>
        <a href={editorPath} aria-current={isEditor ? 'page' : undefined} onClick={event =>
          onRouteClick(event, () => void pageNavigate(editorPath))}><MapIcon size={17}/><span>ویرایشگر</span></a>
      </nav>}
      {isEditor && !placement && <div className="editor-topbar-tools">
      <input className="map-title" aria-label="نام نقشه" key={s.document.title} defaultValue={s.document.title}
        onBlur={event => { s.rename(event.currentTarget.value); event.currentTarget.value = useEditor.getState().document.title; }}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}/>
      <NewMap/>
      <MapFiles/>
      <div className="history" role="group" aria-label="تاریخچهٔ ویرایش">
        <button className="icon-button" title="واگرد · Ctrl+Z" aria-label="واگرد" disabled={!s.past.length} onClick={s.undo}><Undo2 size={16}/></button>
        <button className="icon-button" title="از نو · Ctrl+Shift+Z" aria-label="از نو" disabled={!s.future.length} onClick={s.redo}><Redo2 size={16}/></button>
      </div>
      </div>}
      {placement && <div className="placement-actions">
        <MapPin size={18} aria-hidden="true"/>
        <span>جای «<bdi>{placement.name}</bdi>» را روی نقشه انتخاب کنید.</span>
        <button className="primary-button" type="button" disabled={!placement.point || placing}
          onClick={() => void confirmPlacement()}>{placing ? 'در حال ذخیره…' : 'ذخیرهٔ نشان و پیوند'}</button>
        <button className="secondary-button" type="button" disabled={placing} onClick={() => {
          setPlacement(null);
          openWorld();
        }}>لغو</button>
        {placementError && <p role="alert">{placementError}</p>}
      </div>}
      <div className="header-actions">
        {route.kind === 'worlds' && <form className="library-global-search" role="search" onSubmit={event => {
          event.preventDefault();
          setPaletteSeed(globalSearch.trim());
          setPaletteOpen(true);
        }}>
          <input type="search" dir="auto" aria-label="جست‌وجوی سراسری" placeholder="جست‌وجوی سراسری"
            value={globalSearch} onChange={event => setGlobalSearch(event.target.value)}/>
          <button type="submit" aria-label="اجرای جست‌وجو"><Search size={17}/></button>
        </form>}
        {!placement && <AccountPanel workspace={!isEditor}/>}
        {!placement && <CommandPaletteTrigger onClick={() => setPaletteOpen(true)}/>}
        {isEditor && !placement && <>
        <ExportPanel disabled={displayingIllustration} run={async options => {
          if (!exporter.current) throw new Error('بوم هنوز آماده نیست.');
          await exporter.current.exportFile(options);
        }}/>
        </>}
        <ThemeSwitcher theme={theme} onChange={onThemeChange}/>
      </div>
    </header>
    <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} worldId={paletteWorldId ?? undefined} initialQuery={paletteSeed}
      navigate={pageNavigate}/>
    <main className="workspace" hidden={!isEditor} data-inspector={panel ? 'open' : 'closed'} data-preview={displayingIllustration}>
      <nav className="tool-dock" aria-label="ابزارهای نقشه" inert={Boolean(placement) || storyBusy}>
        {studioTools.map(tool => <button key={tool.id} className="dock-button" aria-label={tool.name} disabled={displayingIllustration}
          aria-keyshortcuts={tool.shortcut} aria-pressed={tool.id === s.tool}
          onClick={() => { setHand(false); if (tool.id !== s.tool) s.setTool(tool.id); setPanel('tools'); }}>
          <tool.icon size={19}/><span className="dock-tooltip" aria-hidden="true">{tool.name}<kbd>{tool.shortcut}</kbd></span>
        </button>)}
        <button className="dock-button inspector-toggle" aria-expanded={panel==='tools'} disabled={displayingIllustration}
          aria-label="پنل ویرایش" onClick={() => setPanel(panel==='tools'?null:'tools')}>
          <PanelRight size={18}/><span className="dock-tooltip" aria-hidden="true">پنل ویرایش</span>
        </button>
        <button ref={illustrationButton} className="dock-button dock-illustrate" aria-label="نگاره" aria-keyshortcuts="I"
          aria-controls="studio-illustration" aria-expanded={panel === 'illustration'}
          onClick={() => setPanel(current => current === 'illustration' ? null : 'illustration')}>
          <Sparkles size={19}/><span className="dock-tooltip" aria-hidden="true">نگاره<kbd>I</kbd></span>
        </button>
      </nav>
      <section ref={stage} className="stage-area" aria-label="بوم نقشه">
        <div className="canvas-workspace" inert={displayingIllustration}>
        <div className="map-viewport" ref={viewport} tabIndex={-1} data-hand={hand} onPointerDownCapture={event => {
          if (event.button !== 1 && (!hand || event.button !== 0)) return;
          event.preventDefault();
          event.stopPropagation();
          const view=event.currentTarget;
          pan.current={id:event.pointerId,x:event.clientX,y:event.clientY,left:view.scrollLeft,top:view.scrollTop};
          view.setPointerCapture(event.pointerId);
        }} onPointerMove={event => {
          const start=pan.current;
          if(start?.id!==event.pointerId)return;
          event.currentTarget.scrollTo(start.left+start.x-event.clientX,start.top+start.y-event.clientY);
        }} onLostPointerCapture={event => { if(pan.current?.id===event.pointerId)pan.current=null; }}>
          <div className="map-space" style={focusRoom === s.generation
            ? { paddingInline: available.width / 2, paddingBlock: available.height / 2 } : undefined}>
            <div className="map-frame" style={{width: fittedWidth * s.zoom, aspectRatio: aspect}}>
              <MapCanvas onReady={registerExport} actionHost={pathActions}
                suspended={displayingIllustration || !isEditor || Boolean(placement) || storyBusy}
                storyRoutes={storyMode ? storyRouteViews : []}
                draftRoutePoints={storyMode ? draftRoutePoints : []}
                selectedRouteId={selectedRouteId}
                onSelectStoryRoute={setSelectedRouteId}
                onMoveDraftPoint={(index, point) => setDraftRoutePoints(points =>
                  points.map((item, i) => i === index ? point : item))}/>
              {isEditor && !placement && mapId && <MapStoryOverlay
                mapId={mapId} active={storyMode} onActiveChange={setStoryMode}
                interaction={storyInteraction} onInteractionChange={setStoryInteraction}
                draftPoints={draftRoutePoints} onDraftPointsChange={setDraftRoutePoints}
                routes={storyRoutes} onRoutesChange={setStoryRoutes}
                selectedRouteId={selectedRouteId} onSelectRoute={setSelectedRouteId}
                timelineCursor={timelineCursor} onTimelineCursor={setTimelineCursor}
                layers={storyLayers} onLayersChange={setStoryLayers}
                onOpenNotebook={url => void pageNavigate(url)}/>}
              {placement && <>
                <button type="button" className="place-on-map-hit" disabled={placing}
                  aria-label="انتخاب جای نشان روی نقشه؛ با صفحه‌کلید، مرکز نقشه"
                  onClick={event => {
                    const bounds = event.currentTarget.getBoundingClientRect();
                    const x = event.detail === 0 ? .5 : (event.clientX - bounds.left) / bounds.width;
                    const y = event.detail === 0 ? .5 : (event.clientY - bounds.top) / bounds.height;
                    setPlacement({ ...placement, point: {
                      x: Math.round(Math.max(0, Math.min(1, x)) * s.document.width),
                      y: Math.round(Math.max(0, Math.min(1, y)) * s.document.height),
                    } });
                  }}/>
                {placement.point && <span className="place-on-map-pin" aria-hidden="true" style={{
                  left: (placement.point.x / s.document.width * 100) + '%',
                  top: (placement.point.y / s.document.height * 100) + '%',
                }}><MapPin size={28}/></span>}
              </>}
              {mapFocus?.generation === s.generation && <span ref={focusMarker} className="world-map-focus" aria-hidden="true"
                style={{ left: (mapFocus.x * 100) + '%', top: (mapFocus.y * 100) + '%' }}/>}
            </div>
          </div>
        </div>
        <div ref={pathActions}/>
        <div className="canvas-footer">
        <span className="canvas-status-tool" dir="rtl">{activeTool.name}</span>
        <div className="canvas-status" role="status">
          <bdi>{fa(s.document.width)} × {fa(s.document.height)}</bdi>
          <span className="canvas-status-message">{fullscreenError?'نمای تمام‌صفحه در دسترس نیست.':s.storageFailed?'ذخیرهٔ محلی در دسترس نیست':templateStatus}</span>
        </div>
        <div className="zoom-pill" role="group" aria-label="بزرگ‌نمایی">
          <button className="icon-button" aria-label="جابه‌جایی نما" title="جابه‌جایی نما" aria-pressed={hand} onClick={()=>setHand(!hand)}><Hand size={15}/></button>
          <button className="icon-button" aria-label="چسبندگی" title="چسبندگی مهرهای شهری به شبکهٔ ایزومتریک و مهرهای کناری (Alt برای جای‌گذاری آزاد)"
            aria-pressed={s.snapEnabled} onClick={()=>s.settings({snapEnabled:!s.snapEnabled})}><Magnet size={15}/></button>
          <button className="icon-button" aria-label="کوچک‌نمایی" disabled={s.zoom <= .5} onClick={() => changeZoom(s.zoom - .1)}><Minus size={15}/></button>
          <output>{fa(Math.round(s.zoom * 100))}٪</output>
          <button className="icon-button" aria-label="بزرگ‌نمایی" disabled={s.zoom >= 2} onClick={() => changeZoom(s.zoom + .1)}><Plus size={15}/></button>
          <button className="icon-button fit-button" aria-label="نمایش کامل" title="جا دادن نقشه در بوم" onClick={() => {
            setMapFocus(null);
            setFocusRoom(null);
            s.setZoom(1);
            viewport.current?.scrollTo({ top: 0, left: 0 });
          }}><Scan size={15}/></button>
          <button className="icon-button" aria-label={canvasFullscreen?'خروج از تمام‌صفحهٔ بوم':'تمام‌صفحهٔ بوم'}
            title={canvasFullscreen?'خروج از تمام‌صفحهٔ بوم':'تمام‌صفحهٔ بوم'}
            disabled={!document.fullscreenEnabled} onClick={()=>void toggleCanvasFullscreen()}>
            {canvasFullscreen?<Minimize size={15}/>:<Maximize size={15}/>}
          </button>
        </div>
        </div>
        </div>
        <div ref={previewHost}/>
      </section>
      {panel==='tools' && <StudioInspector onClose={() => setPanel(null)} onOpenPlace={openWorld}/>}
      <IllustratePanel key={String(owner)+':'+s.generation} open={panel==='illustration'} onClose={()=>setPanel(null)}
        host={previewHost} expanded={displayingIllustration} visible={isEditor && !placement}
        onExpand={onIllustrationExpand} restoreFocus={illustrationButton}
        capture={async () => {
          if (!exporter.current) throw new Error('بوم هنوز آماده نیست.');
          return exporter.current.capture();
        }}/>
    </main>
    {(route.kind === 'worlds' || route.kind === 'manage') && <WorldWorkspace
      key={(owner ?? 'guest') + ':' + (route.kind === 'manage' ? route.worldId : 'worlds')}
      target={worldTarget} address={route.kind === 'manage' ? route : undefined}
      onLibraryWorld={setLibraryWorldId} lastWorldId={lastWorld.current?.owner === owner ? lastWorld.current?.id : undefined}
      previous={worldResume.current?.owner === owner ? worldResume.current?.location : undefined}
      navigate={pageNavigate} onDirty={setNavigationDirty} flushBoard={flushBoard}
      onClose={closeWorld} onJump={focusFeature} onPlaceOnMap={startPlacement}/>}
    {route.kind === 'dashboard' && <WorldDashboard key={(owner ?? 'guest') + ':' + route.worldId}
      worldId={route.worldId} navigate={pageNavigate}/>}
    {route.kind === 'missing' && <main className="world-workspace"><div className="world-layout">
      <h1>صفحه پیدا نشد</h1><a className="secondary-button" href={worldsPath}>جهان‌ها</a>
    </div></main>}
    <GlobalStudioPill onStoriesTab={route.kind === 'manage' && route.tab === 'stories'} navigate={pageNavigate}/>
  </>;
}
