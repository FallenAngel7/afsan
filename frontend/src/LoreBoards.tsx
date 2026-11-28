import LoadingSkeleton from './LoadingSkeleton';
import { Background, Controls, MarkerType, MiniMap, ReactFlow, ReactFlowProvider, SelectionMode, useReactFlow,
  type Connection, type FinalConnectionState, type NodeChangeset } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import dagre from '@dagrejs/dagre';
import { forceCenter, forceLink, forceManyBody, forceSimulation, type SimulationNodeDatum } from 'd3-force';
import { toPng, toSvg } from 'html-to-image';
import {
  Activity, AlignCenterHorizontal, AlignLeft, AlignStartVertical, ArrowRight, Bookmark, DoorOpen, Download, Filter,
  Focus, Grid2X2, Image as ImageIcon, Map as MapIcon, Network, Plus, Search, Settings2, Sparkles, SquareDashed, StickyNote,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { api } from './account';
import { useActionDialog } from './ActionDialog';
import { entityPath, entityTypes, relationTypes, type EntityRelation, type EntityResult, type EntityType, type OpenEntity } from './connectedLore';
import {
  cardHeight, cardWidth, edgeTypes, graphType, nodeTypes, type GraphEdge, type GraphNode,
} from './LoreBoardGraph';
import {
  BoardForm, BoardInspector, BoardRelationForm, EntityPicker, SpawnPopover, type RelationDraft, type RelationEditor,
} from './LoreBoardPanels';
import {
  boardsPath, entityKey, stylePresets, useBoardLayout, type Board, type BoardBookmark, type BoardDetail, type BoardNode,
  type NodeCreate, type NodePosition, type ScratchpadEdge,
} from './boardData';
import './loreBoards.css';

type Panel = 'search' | 'create' | 'rename' | 'layout' | 'bookmarks' | 'export' | { card: string } | { edge: RelationEditor };
type SpawnState = { x: number; y: number; flowX: number; flowY: number; sourceId: string };
type ContextMenu = { x: number; y: number; nodeId: string };
type Props = {
  world: string; worldName: string; selected?: string; onBack: () => void; onDashboard: () => void;
  onSelect: (id: string) => void; onOpen: OpenEntity; onDirty: (dirty: boolean) => void;
  approveDiscard: () => Promise<boolean>; flushRef: RefObject<(() => Promise<boolean>) | null>;
};
const colorsByType: Record<number, string> = {
  1: '#69c8a5', 2: '#e5b775', 3: '#c098e5', 4: '#7eb8e8', 5: '#e8b86d', 6: '#c9a0e8', 8: '#9ad0bf',
};
const message = (error: unknown) => error instanceof Error ? error.message : 'انجام عملیات ناموفق بود.';
const pinTypes: EntityType[] = [1, 2, 3, 4, 5, 6, 8];

function graphNode(card: BoardNode, resize: GraphNode['data']['resize'], onPortal?: (id: string) => void): GraphNode {
  const type = graphType(card.nodeKind);
  return {
    id: card.id, type, position: { x: card.x, y: card.y }, data: { card, resize, onPortal },
    width: card.width ?? (type === 'entity' ? cardWidth : type === 'note' ? 220 : type === 'frame' ? 480 : type === 'portal' ? 220 : 240),
    height: card.height ?? (type === 'entity' ? cardHeight : type === 'note' ? 146 : type === 'frame' ? 280 : type === 'portal' ? 72 : 180),
    zIndex: type === 'frame' ? -1 : 1,
    dragHandle: type === 'frame' ? '.board-frame-handle' : undefined,
    connectable: true,
    ariaLabel: card.entity?.name ?? card.portal?.targetTitle ?? card.mapSnippet?.title ?? card.text
      ?? (type === 'note' ? 'یادداشت' : type === 'frame' ? 'قاب گروه' : type === 'portal' ? 'درگاه تخته'
        : type === 'image' ? 'تصویر مرجع' : type === 'map' ? 'برش نقشه' : 'موجودیت در دسترس نیست'),
  };
}

function position(node: GraphNode): NodePosition {
  return {
    id: node.id, ...node.position,
    width: node.type === 'entity' ? null : node.width ?? null,
    height: node.type === 'entity' ? null : node.height ?? null,
  };
}

function neighborIds(focus: string, edges: { source: string; target: string }[]) {
  const first = new Set<string>([focus]);
  for (const edge of edges) {
    if (edge.source === focus) first.add(edge.target);
    if (edge.target === focus) first.add(edge.source);
  }
  const second = new Set(first);
  for (const edge of edges) {
    if (first.has(edge.source)) second.add(edge.target);
    if (first.has(edge.target)) second.add(edge.source);
  }
  return second;
}

export default function LoreBoards(props: Props) {
  const { world, selected, onSelect } = props;
  const path = boardsPath(world);
  const [boards, setBoards] = useState<Board[]>();
  const [board, setBoard] = useState<BoardDetail>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [trail, setTrail] = useState<{ id: string; title: string }[]>([]);
  const active = boards?.find(item => item.id === selected) ?? boards?.[0];
  const id = active?.id;

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void api<Board[]>(path, { signal: controller.signal }).then(items => {
        if (!controller.signal.aborted) setBoards(items);
      }, error => { if (!controller.signal.aborted) setError(message(error)); });
    }, 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [path, attempt]);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void api<BoardDetail>(path + '/' + id, { signal: controller.signal }).then(detail => {
        if (!controller.signal.aborted) setBoard(detail);
      }, error => { if (!controller.signal.aborted) setError(message(error)); });
    }, 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [path, id, attempt]);

  useEffect(() => {
    if (id && id !== selected) onSelect(id);
  }, [id, selected, onSelect]);

  async function saveBoard(fields: { title: string; description: string; templateType?: string }, editing: boolean) {
    if (!editing && fields.templateType && fields.templateType !== 'blank') {
      const saved = await api<Board>(path + '/from-template', {
        method: 'POST', body: JSON.stringify({ templateType: fields.templateType, title: fields.title || null }),
      });
      setBoards(items => [...(items ?? []), saved]);
      onSelect(saved.id);
      return;
    }
    const saved = await api<Board>(editing ? path + '/' + id : path, {
      method: editing ? 'PUT' : 'POST', body: JSON.stringify({ title: fields.title, description: fields.description }),
    });
    setBoards(items => editing ? items?.map(item => item.id === saved.id ? saved : item) : [...(items ?? []), saved]);
    if (!editing) onSelect(saved.id);
  }

  async function removeBoard() {
    await api(path + '/' + id, { method: 'DELETE' });
    const items = await api<Board[]>(path);
    setBoards(items);
    if (items[0]) onSelect(items[0].id);
  }

  function openBoard(nextId: string, pushTrail = false) {
    if (pushTrail && active) setTrail(items => [...items, { id: active.id, title: active.title }]);
    onSelect(nextId);
  }

  if (error || !active || !board || board.id !== active.id) return <div className="world-board-loading">
    <button type="button" className="secondary-button" onClick={props.onBack}><ArrowRight size={16}/> دفتر جهان</button>
    {error ? <div className="world-notice"><p role="alert">{error}</p>
      <button type="button" className="secondary-button" onClick={() => { setError(''); setAttempt(value => value + 1); }}>تلاش دوباره</button>
    </div> : <LoadingSkeleton label="در حال دریافت تخته…" variant="map"/>}
  </div>;
  return <ReactFlowProvider key={active.id}>
    <BoardStudio {...props} board={board} active={active} boards={boards ?? []} trail={trail} setTrail={setTrail}
      openBoard={openBoard} saveBoard={saveBoard} removeBoard={removeBoard}/>
  </ReactFlowProvider>;
}

function BoardStudio({ world, worldName, active, board, boards, trail, setTrail, openBoard, onBack, onDashboard, onSelect, onOpen, onDirty, approveDiscard, flushRef, saveBoard, removeBoard }: Props & {
  active: Board; board: BoardDetail; boards: Board[]; trail: { id: string; title: string }[];
  setTrail: (items: { id: string; title: string }[] | ((prev: { id: string; title: string }[]) => { id: string; title: string }[])) => void;
  openBoard: (id: string, pushTrail?: boolean) => void;
  saveBoard: (fields: { title: string; description: string; templateType?: string }, editing: boolean) => Promise<void>;
  removeBoard: () => Promise<void>;
}) {
  const path = boardsPath(world) + '/' + board.id;
  const ask = useActionDialog();
  const flow = useReactFlow<GraphNode, GraphEdge>();
  const surface = useRef<HTMLDivElement>(null);
  const layout = useBoardLayout(path);
  const resize = useRef<GraphNode['data']['resize']>(layoutPosition => layout.queue([layoutPosition]));
  resize.current = layoutPosition => {
    setNodes(items => items.map(node => node.id === layoutPosition.id ? {
      ...node, position: { x: layoutPosition.x, y: layoutPosition.y },
      width: layoutPosition.width ?? undefined, height: layoutPosition.height ?? undefined,
    } : node));
    layout.queue([layoutPosition]);
  };
  const [nodes, setNodes] = useState(() => board.nodes.map(card => graphNode(card, value => resize.current(value), id => openBoard(id, true))));
  const [relations, setRelations] = useState(board.edges);
  const [scratchpad, setScratchpad] = useState<ScratchpadEdge[]>(board.scratchpadEdges ?? []);
  const [bookmarks, setBookmarks] = useState<BoardBookmark[]>(board.bookmarksJson ?? []);
  const [panel, setPanel] = useState<Panel>();
  const [selectedNode, setSelectedNode] = useState<string>();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [snap, setSnap] = useState(true);
  const [filters, setFilters] = useState(false);
  const [hiddenTypes, setHiddenTypes] = useState<EntityType[]>([]);
  const [hiddenRelations, setHiddenRelations] = useState<string[]>([]);
  const [hiddenPresets, setHiddenPresets] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const mutation = useRef(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [spotlight, setSpotlight] = useState<string>();
  const [timeline, setTimeline] = useState<number | null>(board.timelineMeta ? board.timelineMeta.minSortOrder : null);
  const [spawn, setSpawn] = useState<SpawnState>();
  const [menu, setMenu] = useState<ContextMenu>();
  const selectedCard = typeof panel === 'object' && 'card' in panel ? panel.card : undefined;
  const editor = typeof panel === 'object' && 'edge' in panel ? panel.edge : undefined;
  const card = nodes.find(node => node.id === selectedCard)?.data.card;
  const onBoard = useMemo(() => new Map(nodes.flatMap(node => {
    const entity = node.data.card.entity;
    return entity ? [[entityKey(entity), node] as const] : [];
  })), [nodes]);
  const filterKinds = new Map<string, string>(relationTypes);
  for (const relation of relations) if (!filterKinds.has(relation.relationType)) filterKinds.set(relation.relationType, relation.relationType);
  const timelineMeta = board.timelineMeta;

  useEffect(() => {
    const beforeLeave = async () => {
      if (!mutation.current) return layout.flush();
      setNotice('صبر کنید تا تغییر تخته ذخیره شود.');
      return false;
    };
    flushRef.current = beforeLeave;
    return () => { if (flushRef.current === beforeLeave) flushRef.current = null; };
  }, [flushRef, layout.flush]);

  async function changePanel(next?: Panel) {
    if (mutation.current || !await approveDiscard()) return false;
    onDirty(false);
    setError('');
    setFilters(false);
    setMenu(undefined);
    setPanel(next);
    return true;
  }

  async function run(action: () => Promise<void>) {
    if (mutation.current) return;
    mutation.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch (error) { setError(message(error)); }
    finally { setBusy(false); mutation.current = false; }
  }

  async function refreshEdges() {
    const detail = await api<BoardDetail>(path);
    setRelations(detail.edges);
    setScratchpad(detail.scratchpadEdges ?? []);
  }

  function openRelation(source: EntityResult, target: EntityResult, x: number, y: number, extra?: Partial<RelationEditor>) {
    const bounds = surface.current?.getBoundingClientRect();
    if (!bounds) return;
    void changePanel({
      edge: {
        source, target, ...extra,
        x: Math.max(8, Math.min(x - bounds.left, bounds.width - 330)),
        y: Math.max(8, Math.min(y - bounds.top, bounds.height - 400)),
      },
    });
  }

  function connect(connection: Connection) {
    const source = nodes.find(node => node.id === connection.source);
    const target = nodes.find(node => node.id === connection.target);
    if (!source || !target || source.id === target.id) return;
    const sourceEntity = source.data.card.entity;
    const targetEntity = target.data.card.entity;
    const canon = Boolean(sourceEntity && targetEntity);
    const anchor = flow.flowToScreenPosition({
      x: (source.position.x + target.position.x + cardWidth) / 2,
      y: (source.position.y + target.position.y + cardHeight) / 2,
    });
    if (canon && sourceEntity && targetEntity) {
      openRelation(sourceEntity, targetEntity, anchor.x, anchor.y, {
        allowCanon: true, sourceNodeId: source.id, targetNodeId: target.id,
      });
      return;
    }
    openRelation(
      sourceEntity ?? { id: source.id, type: 9, name: source.data.card.text || source.ariaLabel || 'کارت' },
      targetEntity ?? { id: target.id, type: 9, name: target.data.card.text || target.ariaLabel || 'کارت' },
      anchor.x, anchor.y,
      { scratchpad: true, allowCanon: false, sourceNodeId: source.id, targetNodeId: target.id },
    );
  }

  function onConnectEnd(_: MouseEvent | TouchEvent, state: FinalConnectionState) {
    if (state.isValid || !state.fromNode || state.toNode) return;
    const event = _ as MouseEvent;
    const point = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const bounds = surface.current?.getBoundingClientRect();
    if (!bounds) return;
    setSpawn({
      sourceId: state.fromNode.id,
      flowX: point.x, flowY: point.y,
      x: Math.max(8, Math.min(event.clientX - bounds.left, bounds.width - 340)),
      y: Math.max(8, Math.min(event.clientY - bounds.top, bounds.height - 420)),
    });
  }

  async function mutateRelation(fields?: RelationDraft) {
    if (!editor) return;
    const record = editor.relation;
    const scratchId = editor.scratchpadId;
    if (!fields && !await ask({
      title: scratchId ? 'حذف یادداشت موقت' : 'حذف رابطه',
      message: scratchId ? 'این یال موقت فقط از این تخته حذف می‌شود.' : 'این رابطه از تخته‌ها و هر دو پرونده برداشته می‌شود.',
      actionLabel: 'حذف', destructive: true,
    })) return;
    await run(async () => {
      if (!fields) {
        if (scratchId) await api(path + '/scratchpad-edges/' + scratchId, { method: 'DELETE' });
        else await api(entityPath(world, editor.source) + '/relations/' + record!.id, { method: 'DELETE' });
      } else if (fields.scratchpad || editor.scratchpad || !editor.allowCanon) {
        const body = {
          sourceNodeId: editor.sourceNodeId, targetNodeId: editor.targetNodeId,
          label: fields.label || null, color: fields.color || null, strokeStyle: 'dashed',
          isBidirectional: fields.isBidirectional,
        };
        if (scratchId) await api(path + '/scratchpad-edges/' + scratchId, { method: 'PUT', body: JSON.stringify(body) });
        else await api(path + '/scratchpad-edges', { method: 'POST', body: JSON.stringify(body) });
      } else {
        await api(entityPath(world, editor.source) + '/relations' + (record ? '/' + record.id : ''), {
          method: record ? 'PUT' : 'POST',
          body: JSON.stringify({
            ...fields, targetId: editor.target.id, targetType: editor.target.type, notes: record?.notes ?? '',
            stylePreset: fields.stylePreset, color: fields.color,
          }),
        });
      }
      onDirty(false);
      setPanel(undefined);
      await refreshEdges();
    });
  }

  function changes(items: NodeChangeset<GraphNode>) {
    setNodes(current => items.applyTo(current));
    const selected = items.toArray().flatMap(item => item.type === 'select' && item.selected ? [item.id] : []);
    if (items.toArray().some(item => item.type === 'select')) {
      setSelectedIds(items.applyTo(nodes).filter(node => node.selected).map(node => node.id));
    }
    const positions = items.toArray().flatMap(item => {
      if (item.type !== 'position' || !item.position || item.dragging) return [];
      if (items.getForNode(item.id).some(change => change.type === 'dimensions' && change.resizing)) return [];
      const node = nodes.find(node => node.id === item.id);
      return node ? [{ ...position(node), ...item.position }] : [];
    });
    if (positions.length) layout.queue(positions);
    void selected;
  }

  async function maybeBindToFrame(dragged: GraphNode[]) {
    for (const node of dragged) {
      if (node.data.card.nodeKind !== 1 || !node.data.card.entity) continue;
      const entity = node.data.card.entity;
      const frame = nodes.find(item => item.data.card.nodeKind === 3 && item.data.card.boundEntityId
        && node.position.x >= item.position.x && node.position.y >= item.position.y
        && node.position.x <= item.position.x + (item.width ?? 480)
        && node.position.y <= item.position.y + (item.height ?? 280));
      if (!frame?.data.card.boundEntityType || !frame.data.card.boundEntityId) continue;
      const group = {
        id: frame.data.card.boundEntityId, type: frame.data.card.boundEntityType,
        name: frame.data.card.text || 'گروه/مکان',
      } as EntityResult;
      if (!await ask({
        title: 'اتصال به قاب هوشمند',
        message: `آیا «${entity.name}» به «${group.name}» متصل شود؟`,
        actionLabel: 'ایجاد رابطه',
      })) continue;
      await api(entityPath(world, entity) + '/relations', {
        method: 'POST',
        body: JSON.stringify({
          targetType: group.type, targetId: group.id, relationType: 'related', label: 'عضو / وابسته',
          isBidirectional: false, notes: '',
        }),
      });
      await api(path + '/nodes/' + node.id, { method: 'PUT', body: JSON.stringify({ parentFrameId: frame.id }) });
      await refreshEdges();
      setNotice(`رابطهٔ «${entity.name}» ثبت شد.`);
    }
  }

  function placement(occupied: GraphNode[], width: number, height: number, origin?: { x: number; y: number }) {
    const bounds = surface.current?.getBoundingClientRect();
    const center = origin ?? (bounds
      ? flow.screenToFlowPosition({ x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 })
      : { x: 300, y: 200 });
    const start = { x: Math.round((center.x - width / 2) / 20) * 20, y: Math.round((center.y - height / 2) / 20) * 20 };
    for (let i = 0; i <= occupied.length; i++) {
      const x = start.x + ((i % 3) - (i ? 1 : 0)) * (width + 40);
      const y = start.y + Math.ceil(i / 3) * (height + 40);
      if (!occupied.some(node => node.type !== 'frame' && x < node.position.x + (node.width ?? cardWidth) + 18
        && x + width + 18 > node.position.x && y < node.position.y + (node.height ?? cardHeight) + 18
        && y + height + 18 > node.position.y)) return { x, y };
    }
    return { x: start.x, y: Math.max(start.y, ...occupied.map(node => node.position.y + (node.height ?? cardHeight))) + 40 };
  }

  async function add(input: NodeCreate) {
    const body = {
      ...input,
      configJson: typeof input.configJson === 'string' || input.configJson == null
        ? input.configJson : JSON.stringify(input.configJson),
    };
    const saved = await api<BoardNode>(path + '/nodes', { method: 'POST', body: JSON.stringify(body) });
    const node = graphNode(saved, value => resize.current(value), id => openBoard(id, true));
    setNodes(items => items.some(item => item.id === saved.id) ? items : [...items, node]);
    return node;
  }

  function addEntity(entry: EntityResult, occupied: GraphNode[], at?: { x: number; y: number }) {
    return add({
      ...(at ?? placement(occupied, cardWidth, cardHeight)), nodeKind: 1, entityType: entry.type, entityId: entry.id,
      width: null, height: null, text: null, color: null,
    });
  }

  function reveal(node: GraphNode) {
    const width = node.width ?? cardWidth;
    const height = node.height ?? cardHeight;
    const bounds = surface.current?.getBoundingClientRect();
    const zoom = bounds ? Math.min(flow.getViewport().zoom, (bounds.width - 40) / width, (bounds.height - 40) / height) : 1;
    void flow.setCenter(node.position.x + width / 2, node.position.y + height / 2, { zoom, duration: 200 });
  }

  function addAnnotation(kind: 2 | 3 | 4 | 5 | 6) {
    void (async () => {
      if (!await changePanel()) return;
      await run(async () => {
        if (kind === 4) {
          const target = boards.find(item => item.id !== active.id);
          if (!target) { setNotice('برای درگاه، ابتدا تخته دیگری بسازید.'); return; }
          const at = placement(nodes, 220, 72);
          const node = await add({
            ...at, nodeKind: 4, entityType: null, entityId: null, width: 220, height: 72,
            color: 'sky', text: target.title, targetBoardId: target.id,
          });
          setSelectedNode(node.id); setPanel({ card: node.id }); reveal(node); return;
        }
        if (kind === 5) {
          const input = document.createElement('input');
          input.type = 'file'; input.accept = 'image/png,image/jpeg';
          input.onchange = () => {
            const file = input.files?.[0];
            if (!file) return;
            void run(async () => {
              const form = new FormData();
              form.append('image', file);
              const uploaded = await api<{ url: string }>(path + '/media', { method: 'POST', body: form });
              const at = placement(nodes, 240, 180);
              const node = await add({
                ...at, nodeKind: 5, entityType: null, entityId: null, width: 240, height: 180,
                color: 'amber', text: file.name.replace(/\.[^.]+$/, ''), mediaUrl: uploaded.url,
              });
              setSelectedNode(node.id); setPanel({ card: node.id }); reveal(node);
            });
          };
          input.click();
          return;
        }
        if (kind === 6) {
          const maps = (await api<{ id: string; title: string; worldId?: string | null }[]>('/maps'))
            .filter(item => item.worldId === world);
          const map = maps[0];
          if (!map) { setNotice('نقشه‌ای در این جهان نیست.'); return; }
          const at = placement(nodes, 260, 180);
          const node = await add({
            ...at, nodeKind: 6, entityType: null, entityId: null, width: 260, height: 180,
            color: 'sky', text: map.title, configJson: { mapId: map.id, x: 0, y: 0, zoom: 1 },
          });
          setSelectedNode(node.id); setPanel({ card: node.id }); reveal(node); return;
        }
        const [width, height] = kind === 2 ? [220, 146] : [480, 280];
        const at = placement(kind === 3 ? [] : nodes, width, height);
        const node = await add({
          ...at, nodeKind: kind, entityType: null, entityId: null, width, height,
          color: kind === 2 ? 'amber' : 'slate', text: '',
        });
        setSelectedNode(node.id); setPanel({ card: node.id }); reveal(node);
      });
    })();
  }

  async function expandNode(nodeId: string, mode: 'relations' | 'chapters') {
    await run(async () => {
      const items = await api<EntityResult[]>(path + '/expand-node/' + nodeId + '?mode=' + mode);
      const occupied = [...nodes];
      for (const entry of items) occupied.push(await addEntity(entry, occupied));
      await refreshEdges();
      setNotice(items.length
        ? `${items.length.toLocaleString('fa-IR')} موجودیت به تخته اضافه شد.`
        : 'مورد جدیدی برای افزودن نبود.');
    });
  }

  async function addRelated(entity: EntityResult) {
    const node = onBoard.get(entityKey(entity));
    if (node) return expandNode(node.id, 'relations');
    await run(async () => {
      const links = await api<EntityRelation[]>(entityPath(world, entity) + '/relations');
      const missing = new Map<string, EntityResult>();
      for (const link of links) {
        const partner = entityKey(link.source) === entityKey(entity) ? link.target : link.source;
        if (!onBoard.has(entityKey(partner))) missing.set(entityKey(partner), partner);
      }
      const occupied = [...nodes];
      for (const partner of missing.values()) occupied.push(await addEntity(partner, occupied));
      await refreshEdges();
      setNotice(missing.size ? `${missing.size.toLocaleString('fa-IR')} موجودیت به تخته اضافه شد.` : 'همهٔ موجودیت‌های مرتبط روی تخته هستند.');
    });
  }

  async function removeCard(node: BoardNode) {
    if (!await ask({
      title: 'برداشتن کارت از تخته',
      message: node.nodeKind === 1
        ? 'کارت از این تخته برداشته می‌شود. پرونده و روابط آن در دفتر جهان می‌مانند.'
        : 'این کارت از تخته برداشته می‌شود.',
      actionLabel: 'برداشتن کارت', destructive: true,
    })) return;
    await run(async () => {
      await api(path + '/nodes/' + node.id, { method: 'DELETE' });
      setNodes(items => items.filter(item => item.id !== node.id));
      setScratchpad(items => items.filter(item => item.sourceNodeId !== node.id && item.targetNodeId !== node.id));
      setSelectedNode(undefined);
      setPanel(undefined);
      onDirty(false);
      await refreshEdges();
    });
  }

  async function setDisplayMode(nodeId: string, displayMode: string) {
    await run(async () => {
      await api(path + '/nodes/' + nodeId, { method: 'PUT', body: JSON.stringify({ displayMode }) });
      setNodes(items => items.map(node => node.id === nodeId
        ? { ...node, data: { ...node.data, card: { ...node.data.card, displayMode: displayMode as BoardNode['displayMode'] } } }
        : node));
    });
  }

  function applyLayout(kind: 'tree' | 'radial' | 'cluster') {
    const entities = nodes.filter(node => node.type === 'entity');
    if (!entities.length) return;
    const edgeList = [
      ...relations.flatMap(relation => {
        const source = onBoard.get(entityKey(relation.source));
        const target = onBoard.get(entityKey(relation.target));
        return source && target ? [{ source: source.id, target: target.id }] : [];
      }),
      ...scratchpad.map(edge => ({ source: edge.sourceNodeId, target: edge.targetNodeId })),
    ];
    let next = nodes;
    if (kind === 'tree') {
      const graph = new dagre.graphlib.Graph().setGraph({ rankdir: 'TB', nodesep: 42, ranksep: 90 }).setDefaultEdgeLabel(() => ({}));
      entities.forEach(node => graph.setNode(node.id, { width: cardWidth, height: cardHeight }));
      edgeList.forEach(edge => graph.setEdge(edge.source, edge.target));
      dagre.layout(graph);
      next = nodes.map(node => {
        if (!graph.hasNode(node.id)) return node;
        const { x, y } = graph.node(node.id);
        const point = { x: x - cardWidth / 2, y: y - cardHeight / 2 };
        return { ...node, position: snap ? { x: Math.round(point.x / 20) * 20, y: Math.round(point.y / 20) * 20 } : point };
      });
    } else if (kind === 'radial') {
      const focus = nodes.find(node => node.id === selectedNode && node.type === 'entity') ?? entities[0];
      const radius = 220;
      const others = entities.filter(node => node.id !== focus.id);
      next = nodes.map(node => {
        if (node.id === focus.id) return { ...node, position: { x: 0, y: 0 } };
        const index = others.findIndex(item => item.id === node.id);
        if (index < 0) return node;
        const angle = (Math.PI * 2 * index) / Math.max(others.length, 1) - Math.PI / 2;
        return { ...node, position: { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius } };
      });
    } else {
      type SimNode = SimulationNodeDatum & { id: string };
      const simNodes: SimNode[] = entities.map(node => ({
        id: node.id, x: node.position.x + cardWidth / 2, y: node.position.y + cardHeight / 2,
      }));
      const simEdges = edgeList
        .filter(edge => simNodes.some(n => n.id === edge.source) && simNodes.some(n => n.id === edge.target))
        .map(edge => ({ source: edge.source, target: edge.target }));
      const simulation = forceSimulation(simNodes)
        .force('charge', forceManyBody().strength(-420))
        .force('center', forceCenter(0, 0))
        .force('link', forceLink(simEdges).id((node: SimulationNodeDatum) => (node as SimNode).id).distance(160))
        .stop();
      for (let i = 0; i < 180; i++) simulation.tick();
      const placed = new Map(simNodes.map(node => [node.id, node]));
      next = nodes.map(node => {
        const point = placed.get(node.id);
        if (!point) return node;
        return { ...node, position: { x: (point.x ?? 0) - cardWidth / 2, y: (point.y ?? 0) - cardHeight / 2 } };
      });
    }
    setNodes(next);
    layout.queue(next.filter(node => node.type === 'entity').map(position));
    requestAnimationFrame(() => void flow.fitView({ duration: 280, padding: .16, maxZoom: 1.15 }));
    setPanel(undefined);
  }

  async function saveBookmark() {
    const viewport = flow.getViewport();
    const item: BoardBookmark = {
      id: crypto.randomUUID(), title: `نما ${(bookmarks.length + 1).toLocaleString('fa-IR')}`,
      x: viewport.x, y: viewport.y, zoom: viewport.zoom,
    };
    const next = [...bookmarks, item];
    await run(async () => {
      await api(path + '/bookmarks', { method: 'PUT', body: JSON.stringify(next) });
      setBookmarks(next);
      setNotice('نمای فعلی ذخیره شد.');
    });
  }

  async function removeBookmark(id: string) {
    const next = bookmarks.filter(item => item.id !== id);
    await run(async () => {
      await api(path + '/bookmarks', { method: 'PUT', body: JSON.stringify(next) });
      setBookmarks(next);
    });
  }

  function flyTo(item: BoardBookmark) {
    void flow.setViewport({ x: item.x, y: item.y, zoom: item.zoom }, { duration: 450 });
  }

  function alignSelected(mode: 'left' | 'center' | 'top' | 'distribute') {
    const selected = nodes.filter(node => selectedIds.includes(node.id));
    if (selected.length < 2) return;
    let next = nodes;
    if (mode === 'left') {
      const x = Math.min(...selected.map(node => node.position.x));
      next = nodes.map(node => selectedIds.includes(node.id) ? { ...node, position: { ...node.position, x } } : node);
    } else if (mode === 'center') {
      const mid = selected.reduce((sum, node) => sum + node.position.x + (node.width ?? cardWidth) / 2, 0) / selected.length;
      next = nodes.map(node => selectedIds.includes(node.id)
        ? { ...node, position: { ...node.position, x: mid - (node.width ?? cardWidth) / 2 } } : node);
    } else if (mode === 'top') {
      const y = Math.min(...selected.map(node => node.position.y));
      next = nodes.map(node => selectedIds.includes(node.id) ? { ...node, position: { ...node.position, y } } : node);
    } else {
      const ordered = [...selected].sort((a, b) => a.position.x - b.position.x);
      const start = ordered[0].position.x;
      const end = ordered[ordered.length - 1].position.x;
      const step = (end - start) / Math.max(ordered.length - 1, 1);
      const xs = new Map(ordered.map((node, index) => [node.id, start + step * index]));
      next = nodes.map(node => xs.has(node.id) ? { ...node, position: { ...node.position, x: xs.get(node.id)! } } : node);
    }
    setNodes(next);
    layout.queue(next.filter(node => selectedIds.includes(node.id)).map(position));
  }

  async function exportBoard(format: 'png' | 'svg') {
    const host = surface.current?.querySelector('.react-flow__viewport') as HTMLElement | null;
    if (!host) return;
    await run(async () => {
      const data = format === 'png'
        ? await toPng(host, { cacheBust: true, pixelRatio: 2, backgroundColor: '#13161d' })
        : await toSvg(host, { cacheBust: true, backgroundColor: '#13161d' });
      const link = document.createElement('a');
      link.download = `${active.title}.${format}`;
      link.href = data;
      link.click();
      setNotice('خروجی تخته آماده شد.');
      setPanel(undefined);
    });
  }

  function analyzeCluster() {
    const selected = nodes.filter(node => selectedIds.includes(node.id) && node.data.card.entity);
    if (!selected.length) { setNotice('ابتدا چند کارت را با Shift بکشید.'); return; }
    const names = selected.map(node => node.data.card.entity!.name).join('، ');
    window.dispatchEvent(new CustomEvent('afsan:ai-cluster', {
      detail: { prompt: `این خوشه از تخته روابط را تحلیل کن: ${names}` },
    }));
    setNotice('درخواست تحلیل برای دستیار هوش مصنوعی ارسال شد.');
  }

  const allEdgePairs = useMemo(() => {
    const pairs = new Map<string, { kind: 'canon' | 'scratch'; item: EntityRelation | ScratchpadEdge; sourceId: string; targetId: string }[]>();
    for (const relation of relations) {
      const source = onBoard.get(entityKey(relation.source));
      const target = onBoard.get(entityKey(relation.target));
      if (!source || !target) continue;
      if (hiddenRelations.includes(relation.relationType)) continue;
      if (relation.stylePreset && hiddenPresets.includes(relation.stylePreset)) continue;
      const pair = [source.id, target.id].sort().join('|');
      const items = pairs.get(pair) ?? [];
      items.push({ kind: 'canon', item: relation, sourceId: source.id, targetId: target.id });
      pairs.set(pair, items);
    }
    for (const edge of scratchpad) {
      const pair = [edge.sourceNodeId, edge.targetNodeId].sort().join('|');
      const items = pairs.get(pair) ?? [];
      items.push({ kind: 'scratch', item: edge, sourceId: edge.sourceNodeId, targetId: edge.targetNodeId });
      pairs.set(pair, items);
    }
    return pairs;
  }, [relations, scratchpad, onBoard, hiddenRelations, hiddenPresets]);

  const graphEdgesForFocus = useMemo(() => [...allEdgePairs.values()].flatMap(items => items.map(item => ({
    source: item.sourceId, target: item.targetId,
  }))), [allEdgePairs]);
  const bright = spotlight ? neighborIds(spotlight, graphEdgesForFocus) : null;

  const visibleNodes = nodes.map(node => {
    const type = node.data.card.entityType;
    const filtered = type !== null && hiddenTypes.includes(type);
    const dimmed = filtered || (bright ? !bright.has(node.id) : false);
    return {
      ...node,
      selected: node.id === selectedNode || selectedIds.includes(node.id),
      data: { ...node.data, dimmed },
      style: { ...(node.style ?? {}), opacity: dimmed ? 0.15 : 1 },
    };
  });

  const arrow = { type: MarkerType.ArrowClosed, color: '#a5aab7', width: 18, height: 18 };
  const edges: GraphEdge[] = [];
  for (const items of allEdgePairs.values()) {
    items.forEach((entry, index) => {
      const bend = (index - (items.length - 1) / 2) * 38;
      if (entry.kind === 'canon') {
        const relation = entry.item as EntityRelation;
        const activeAtTime = timeline == null || (
          (relation.startSortOrder == null || relation.startSortOrder <= timeline)
          && (relation.endSortOrder == null || relation.endSortOrder >= timeline)
        );
        const style = stylePresets.find(([key]) => key === relation.stylePreset);
        const dimmed = Boolean(bright && !bright.has(entry.sourceId) && !bright.has(entry.targetId)) || !activeAtTime;
        edges.push({
          id: relation.id, source: entry.sourceId, target: entry.targetId, label: relation.label, type: 'relation',
          markerStart: relation.isBidirectional ? arrow : undefined, markerEnd: arrow,
          selected: editor?.relation?.id === relation.id,
          data: {
            bend, color: relation.color || style?.[2] || undefined, strokeStyle: 'solid', dimmed,
            open: (x, y) => openRelation(relation.source, relation.target, x, y, {
              relation, sourceNodeId: entry.sourceId, targetNodeId: entry.targetId, allowCanon: true,
            }),
          },
        });
        return;
      }
      const edge = entry.item as ScratchpadEdge;
      const sourceNode = nodes.find(node => node.id === edge.sourceNodeId);
      const targetNode = nodes.find(node => node.id === edge.targetNodeId);
      const dimmed = Boolean(bright && !bright.has(entry.sourceId) && !bright.has(entry.targetId));
      edges.push({
        id: edge.id, source: entry.sourceId, target: entry.targetId, label: edge.label || 'یادداشت', type: 'relation',
        markerStart: edge.isBidirectional ? arrow : undefined, markerEnd: arrow,
        selected: editor?.scratchpadId === edge.id,
        data: {
          bend, color: edge.color || undefined, strokeStyle: edge.strokeStyle, scratchpad: true, dimmed,
          open: (x, y) => openRelation(
            sourceNode?.data.card.entity ?? { id: edge.sourceNodeId, type: 9, name: sourceNode?.ariaLabel || 'کارت' },
            targetNode?.data.card.entity ?? { id: edge.targetNodeId, type: 9, name: targetNode?.ariaLabel || 'کارت' },
            x, y, {
              scratchpad: true, allowCanon: false, scratchpadId: edge.id,
              sourceNodeId: edge.sourceNodeId, targetNodeId: edge.targetNodeId,
            },
          ),
        },
      });
    });
  }

  let overlay: ReactNode;
  if (panel === 'create' || panel === 'rename') {
    overlay = <div className="board-toolbar-panel"><BoardForm key={panel} board={panel === 'rename' ? active : undefined}
      templates={panel === 'create'} busy={busy} onDirty={() => onDirty(true)} onClose={() => void changePanel()}
      onSave={fields => void run(async () => {
        await saveBoard(fields, panel === 'rename');
        onDirty(false);
        setPanel(undefined);
      })}/>
      {panel === 'rename' && <button type="button" className="danger board-delete" disabled={busy} onClick={async () => {
        if (!await ask({ title: 'حذف تخته', message: 'تخته و چیدمان کارت‌های آن از فهرست برداشته می‌شوند.',
          actionLabel: 'حذف تخته', destructive: true })) return;
        await run(async () => {
          if (!await layout.flush()) throw new Error('چیدمان ذخیره نشد. دوباره تلاش کنید.');
          onDirty(false);
          await removeBoard();
        });
      }}>حذف تخته</button>}
    </div>;
  } else if (panel === 'search') {
    overlay = <div className="board-toolbar-panel"><EntityPicker world={world} existing={new Set(onBoard.keys())} busy={busy}
      types="Place,Character,Group,Map,Event,Chapter,CustomEntity"
      onClose={() => void changePanel()} onAdd={entry => void run(async () => { await addEntity(entry, nodes); await refreshEdges(); })}/></div>;
  } else if (panel === 'layout') {
    overlay = <div className="board-toolbar-panel board-layout-menu" role="menu">
      <h3>چیدمان خودکار</h3>
      <button type="button" className="secondary-button" onClick={() => applyLayout('tree')}>درختی</button>
      <button type="button" className="secondary-button" onClick={() => applyLayout('radial')}>شعاعی</button>
      <button type="button" className="secondary-button" onClick={() => applyLayout('cluster')}>خوشه‌ای</button>
    </div>;
  } else if (panel === 'bookmarks') {
    overlay = <div className="board-toolbar-panel" role="dialog" aria-label="نشانک‌های نما">
      <div className="world-section-header"><h3>نشانک‌ها</h3>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => void saveBookmark()}>+ ذخیره نمای فعلی</button>
      </div>
      <ul className="board-bookmark-list">{bookmarks.map(item => <li key={item.id}>
        <button type="button" className="secondary-button" onClick={() => flyTo(item)}><bdi>{item.title}</bdi></button>
        <button type="button" className="icon-button" aria-label="حذف نشانک" onClick={() => void removeBookmark(item.id)}>×</button>
      </li>)}</ul>
    </div>;
  } else if (panel === 'export') {
    overlay = <div className="board-toolbar-panel board-layout-menu">
      <h3>خروجی</h3>
      <button type="button" className="secondary-button" disabled={busy} onClick={() => void exportBoard('png')}>PNG با وضوح بالا</button>
      <button type="button" className="secondary-button" disabled={busy} onClick={() => void exportBoard('svg')}>SVG برداری</button>
    </div>;
  }

  return <section className="lore-board" aria-label="تخته روابط" data-inspector={card ? 'open' : undefined}>
    <header className="board-toolbar">
      <button type="button" className="icon-button board-back" title="بازگشت به دفتر جهان" aria-label="بازگشت به دفتر جهان"
        onClick={onBack}><ArrowRight size={21}/></button>
      <div className="board-context">
        <span><bdi>{worldName}</bdi><span aria-hidden="true">/</span> تخته روابط</span>
        {trail.length > 0 && <nav className="board-breadcrumb" aria-label="مسیر تخته">
          {trail.map((item, index) => <button key={item.id + index} type="button" className="board-crumb" onClick={() => {
            setTrail(items => items.slice(0, index));
            onSelect(item.id);
          }}>{item.title}</button>).reduce<ReactNode[]>((acc, button, index) => {
            if (index) acc.push(<span key={'sep' + index}>←</span>);
            acc.push(button);
            return acc;
          }, [])}
          <span>←</span><span className="board-crumb-current">{active.title}</span>
        </nav>}
        <select aria-label="تخته" title={active.description || active.title} value={active.id} disabled={busy} onChange={async event => {
          const id = event.target.value;
          if (await changePanel()) { setTrail([]); onSelect(id); }
        }}>{boards.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
      </div>
      <button type="button" className="icon-button" aria-label="تخته تازه" title="تخته تازه" disabled={busy}
        onClick={() => void changePanel('create')}><Plus size={19}/></button>
      <button type="button" className="icon-button" disabled={busy} aria-label="تنظیمات تخته" title="تنظیمات تخته"
        onClick={() => void changePanel('rename')}><Settings2 size={18}/></button>
      <button type="button" className="icon-button" aria-label="نمای کلی جهان" title="نمای کلی جهان"
        onClick={onDashboard}><Activity size={18}/></button>
    </header>
    <div className="board-toolbar-tools" role="group" aria-label="ابزارهای تخته روابط">
      <button type="button" className="primary-button" aria-label="افزودن موجودیت" title="افزودن موجودیت" disabled={busy}
        onClick={() => void changePanel('search')}><Search size={20}/><span>موجودیت</span></button>
      <button type="button" className="icon-button" aria-label="یادداشت" title="یادداشت" disabled={busy}
        onClick={() => addAnnotation(2)}><StickyNote size={20}/><span>یادداشت</span></button>
      <button type="button" className="icon-button" aria-label="قاب گروه" title="قاب گروه" disabled={busy}
        onClick={() => addAnnotation(3)}><SquareDashed size={20}/><span>قاب</span></button>
      <button type="button" className="icon-button" aria-label="درگاه تخته" title="درگاه تخته" disabled={busy}
        onClick={() => addAnnotation(4)}><DoorOpen size={20}/><span>درگاه</span></button>
      <button type="button" className="icon-button" aria-label="تصویر مرجع" title="تصویر مرجع" disabled={busy}
        onClick={() => addAnnotation(5)}><ImageIcon size={20}/><span>تصویر</span></button>
      <button type="button" className="icon-button" aria-label="برش نقشه" title="برش نقشه" disabled={busy}
        onClick={() => addAnnotation(6)}><MapIcon size={20}/><span>نقشه</span></button>
      <hr/>
      <button type="button" className="icon-button" aria-label="فیلترها" title="فیلترها" aria-expanded={filters}
        onClick={async () => {
          if (filters) setFilters(false);
          else if (await changePanel()) setFilters(true);
        }}><Filter size={20}/><span>فیلتر</span></button>
      <button type="button" className="icon-button" aria-label="شبکهٔ چیدمان" title="شبکهٔ چیدمان" aria-pressed={snap}
        onClick={() => setSnap(value => !value)}><Grid2X2 size={20}/><span>شبکه</span></button>
      <button type="button" className="icon-button" aria-label="چیدمان خودکار" title="چیدمان خودکار"
        onClick={() => void changePanel('layout')}><Network size={20}/><span>چیدمان</span></button>
      <button type="button" className="icon-button" aria-label="نشانک‌ها" title="نشانک‌ها"
        onClick={() => void changePanel('bookmarks')}><Bookmark size={20}/><span>نشانک</span></button>
      <button type="button" className="icon-button" aria-label="تمرکز شبکه" title="تمرکز شبکه (F)" aria-pressed={Boolean(spotlight)}
        onClick={() => setSpotlight(value => value ? undefined : selectedNode)}><Focus size={20}/><span>تمرکز</span></button>
      <button type="button" className="icon-button" aria-label="خروجی" title="خروجی"
        onClick={() => void changePanel('export')}><Download size={20}/><span>خروجی</span></button>
    </div>
    {overlay}
    {filters && <div className="board-filters">
      <fieldset><legend>نوع موجودیت</legend>{pinTypes.map(type => <label key={type}><input type="checkbox"
        checked={!hiddenTypes.includes(type)} onChange={event =>
          setHiddenTypes(types => event.target.checked ? types.filter(item => item !== type) : [...types, type])}/>
        {entityTypes[type].label}</label>)}</fieldset>
      <fieldset><legend>نوع رابطه</legend>{[...filterKinds].map(([key, label]) => <label key={key}><input type="checkbox"
        checked={!hiddenRelations.includes(key)} onChange={event =>
          setHiddenRelations(types => event.target.checked ? types.filter(item => item !== key) : [...types, key])}/>{label}</label>)}</fieldset>
      <fieldset><legend>سبک یال</legend>{stylePresets.map(([key, label]) => <label key={key}><input type="checkbox"
        checked={!hiddenPresets.includes(key)} onChange={event =>
          setHiddenPresets(types => event.target.checked ? types.filter(item => item !== key) : [...types, key])}/>{label}</label>)}</fieldset>
    </div>}
    {selectedIds.length > 1 && <div className="board-align-bar" role="toolbar" aria-label="تراز انتخاب">
      <button type="button" className="icon-button" title="تراز چپ" onClick={() => alignSelected('left')}><AlignLeft size={16}/></button>
      <button type="button" className="icon-button" title="تراز مرکز" onClick={() => alignSelected('center')}><AlignCenterHorizontal size={16}/></button>
      <button type="button" className="icon-button" title="تراز بالا" onClick={() => alignSelected('top')}><AlignStartVertical size={16}/></button>
      <button type="button" className="secondary-button" onClick={() => alignSelected('distribute')}>فاصله یکنواخت</button>
      <button type="button" className="secondary-button" onClick={analyzeCluster}><Sparkles size={14}/> تحلیل این خوشه با هوش مصنوعی</button>
    </div>}
    {(error || notice || layout.status === 'error' || layout.status === 'saving' || layout.status === 'saved') && <div className="board-status">
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {layout.status === 'error' ? <><p role="alert">ذخیرهٔ چیدمان ناموفق بود.</p>
        <button className="secondary-button" type="button" onClick={() => void layout.flush()}>تلاش دوباره</button></>
        : layout.status === 'saving' ? <p role="status">در حال ذخیرهٔ چیدمان…</p> :
          layout.status === 'saved' && <p role="status">چیدمان ذخیره شد.</p>}
    </div>}
    <div className="board-surface" ref={surface} onKeyDown={event => {
      if (event.key === 'Escape') {
        if (spotlight) { setSpotlight(undefined); return; }
        if (menu) { setMenu(undefined); return; }
        if (spawn) { setSpawn(undefined); return; }
        if (card) void changePanel();
      }
      if ((event.key === 'f' || event.key === 'F') && !event.ctrlKey && !event.metaKey && selectedNode) {
        event.preventDefault();
        setSpotlight(value => value === selectedNode ? undefined : selectedNode);
      }
    }}>
      <ReactFlow<GraphNode, GraphEdge> nodes={visibleNodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
        forceColorMode="dark" dir="ltr" minZoom={.15} maxZoom={3} defaultViewport={board.viewportJson ?? { x: 0, y: 0, zoom: 1 }}
        snapToGrid={snap} snapGrid={[20, 20]} deleteKeyCode={null} nodesConnectable={!busy} connectionRadius={22}
        selectionOnDrag={false} selectionMode={SelectionMode.Partial} multiSelectionKeyCode="Shift"
        panOnDrag={[1, 2]} elevateNodesOnSelect={false} elevateEdgesOnSelect={false}
        onNodesChange={changes} onConnect={connect} onConnectEnd={onConnectEnd}
        isValidConnection={connection => connection.source !== connection.target}
        onNodeClick={async (_, node) => {
          setMenu(undefined);
          if (node.id !== selectedCard && await changePanel({ card: node.id })) setSelectedNode(node.id);
        }}
        onNodeContextMenu={(event, node) => {
          event.preventDefault();
          const bounds = surface.current?.getBoundingClientRect();
          if (!bounds) return;
          setSelectedNode(node.id);
          setMenu({
            x: Math.max(8, Math.min(event.clientX - bounds.left, bounds.width - 220)),
            y: Math.max(8, Math.min(event.clientY - bounds.top, bounds.height - 260)),
            nodeId: node.id,
          });
        }}
        onEdgeClick={(event, edge) => edge.data?.open(event.clientX, event.clientY)}
        onMoveEnd={(_, viewport) => layout.queue([], viewport)} onPaneClick={async () => {
          setMenu(undefined); setSpawn(undefined);
          if ((card || editor) && !await changePanel()) return;
          setSelectedNode(undefined);
        }}
        onNodeDragStop={(_, node, dragged) => {
          layout.queue((dragged.length ? dragged : [node]).map(position));
          void maybeBindToFrame(dragged.length ? dragged : [node]);
        }}
        onNodeDoubleClick={(_, node) => {
          if (node.data.card.nodeKind === 4 && node.data.card.portal) openBoard(node.data.card.portal.targetBoardId, true);
        }}
        ariaLabelConfig={{
          'controls.ariaLabel': 'کنترل‌های بوم', 'controls.zoomIn.ariaLabel': 'بزرگ‌نمایی', 'controls.zoomOut.ariaLabel': 'کوچک‌نمایی',
          'controls.fitView.ariaLabel': 'نمایش همهٔ کارت‌ها', 'minimap.ariaLabel': 'نقشهٔ کوچک تخته',
          'node.a11yDescription.default': 'کارت را با ماوس یا کلیدهای جهت‌دار جابه‌جا کنید.',
          'node.a11yDescription.keyboardDisabled': 'برای انتخاب کارت، کلید ورود یا فاصله را بزنید.',
          'edge.a11yDescription.default': 'برای ویرایش رابطه، برچسب آن را باز کنید.',
        }}
        aria-label="بوم روابط">
        <Background gap={20} size={1} color={snap ? '#373c49' : '#272a34'}/>
        <MiniMap<GraphNode> pannable zoomable position="bottom-right" nodeColor={node => {
          const type = node.data.card.entityType;
          return type ? colorsByType[type] : '#79706f';
        }}/>
        <Controls position="bottom-left" showInteractive={false} fitViewOptions={{ padding: .18, maxZoom: 1.15 }}/>
      </ReactFlow>
      {!nodes.length && <p className="board-empty">برای شروع، یک موجودیت یا یادداشت به تخته اضافه کنید.</p>}
      {timelineMeta && <div className="board-timeline" dir="rtl">
        <label>خط زمان
          <input type="range" min={timelineMeta.minSortOrder} max={timelineMeta.maxSortOrder} step="any"
            value={timeline ?? timelineMeta.minSortOrder}
            onChange={event => setTimeline(Number(event.target.value))}/>
        </label>
      </div>}
      {editor && <div className="board-edge-popover" style={{ left: editor.x, top: editor.y }}>
        <BoardRelationForm key={editor.relation?.id ?? editor.scratchpadId ?? entityKey(editor.source) + entityKey(editor.target)}
          editor={editor} busy={busy} onDirty={() => onDirty(true)} onSave={fields => void mutateRelation(fields)}
          onDelete={() => void mutateRelation()} onClose={() => void changePanel()}/>
      </div>}
      {spawn && <SpawnPopover world={world} x={spawn.x} y={spawn.y} busy={busy} existing={new Set(onBoard.keys())}
        onClose={() => setSpawn(undefined)}
        onNote={() => void run(async () => {
          const node = await add({
            x: spawn.flowX, y: spawn.flowY, nodeKind: 2, entityType: null, entityId: null, width: 220, height: 146,
            color: 'amber', text: '',
          });
          await api(path + '/scratchpad-edges', {
            method: 'POST',
            body: JSON.stringify({
              sourceNodeId: spawn.sourceId, targetNodeId: node.id, label: 'یادداشت', strokeStyle: 'dashed', isBidirectional: false,
            }),
          });
          setSpawn(undefined);
          await refreshEdges();
          setSelectedNode(node.id);
        })}
        onPick={entry => void run(async () => {
          const node = await addEntity(entry, nodes, { x: spawn.flowX, y: spawn.flowY });
          const source = nodes.find(item => item.id === spawn.sourceId);
          if (source?.data.card.entity && node.data.card.entity) {
            openRelation(source.data.card.entity, node.data.card.entity, spawn.x + 40, spawn.y + 40, {
              allowCanon: true, sourceNodeId: source.id, targetNodeId: node.id,
            });
          } else {
            await api(path + '/scratchpad-edges', {
              method: 'POST',
              body: JSON.stringify({
                sourceNodeId: spawn.sourceId, targetNodeId: node.id, label: 'پیوند', strokeStyle: 'dashed', isBidirectional: false,
              }),
            });
            await refreshEdges();
          }
          setSpawn(undefined);
        })}/>}
      {menu && (() => {
        const target = nodes.find(node => node.id === menu.nodeId);
        if (!target) return null;
        return <div className="board-context-menu" style={{ left: menu.x, top: menu.y }} role="menu">
          <button type="button" role="menuitem" onClick={() => { void setDisplayMode(target.id, 'compact'); setMenu(undefined); }}>فشرده</button>
          <button type="button" role="menuitem" onClick={() => { void setDisplayMode(target.id, 'standard'); setMenu(undefined); }}>استاندارد</button>
          <button type="button" role="menuitem" onClick={() => { void setDisplayMode(target.id, 'expanded'); setMenu(undefined); }}>گسترده</button>
          {target.data.card.entity && <>
            <button type="button" role="menuitem" onClick={() => { void expandNode(target.id, 'relations'); setMenu(undefined); }}>افزودن همه مرتبط‌ها</button>
            <button type="button" role="menuitem" onClick={() => { void expandNode(target.id, 'chapters'); setMenu(undefined); }}>افزودن هم‌فصل‌ها</button>
            <button type="button" role="menuitem" onClick={() => { setSpotlight(target.id); setMenu(undefined); }}>تمرکز شبکه (F)</button>
            <button type="button" role="menuitem" onClick={() => { onOpen(target.data.card.entity!); setMenu(undefined); }}>باز کردن در دفتر جهان</button>
          </>}
          <button type="button" role="menuitem" className="danger" onClick={() => { void removeCard(target.data.card); setMenu(undefined); }}>حذف از تخته</button>
        </div>;
      })()}
      {card && <BoardInspector key={card.id} world={world} card={card} busy={busy} onDirty={() => onDirty(true)}
        onClose={() => void changePanel()} onRemove={() => void removeCard(card)}
        onOpen={onOpen} onRelated={entity => void addRelated(entity)}
        onExpand={mode => void expandNode(card.id, mode)} onFocus={() => setSpotlight(card.id)}
        onSave={fields => void run(async () => {
          const body = card.nodeKind === 1
            ? { displayMode: fields.displayMode }
            : fields;
          await api(path + '/nodes/' + card.id, { method: 'PUT', body: JSON.stringify(body) });
          setNodes(items => items.map(node => node.id === card.id ? {
            ...node,
            data: { ...node.data, card: { ...node.data.card, ...fields } as BoardNode },
            ariaLabel: String(fields.text || card.entity?.name || card.text || node.ariaLabel),
          } : node));
          onDirty(false);
          setNotice('کارت ذخیره شد.');
        })}/>}
    </div>
  </section>;
}
