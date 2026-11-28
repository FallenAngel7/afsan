import { BaseEdge, EdgeLabelRenderer, Handle, NodeResizer, Position, getBezierPath, useViewport,
  type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react';
import { DoorOpen, Image as ImageIcon, Map as MapIcon, MapPin, Network } from 'lucide-react';
import { LoreAvatar } from './LoreProfile';
import { entityTypes } from './connectedLore';
import type { BoardNode, DisplayMode, NodePosition } from './boardData';
import { placeKinds, type PlaceKind } from './worlds';
import WorldMapPreview from './WorldMapPreview';

export type GraphNodeData = {
  card: BoardNode;
  resize: (position: NodePosition) => void;
  zoomMode?: DisplayMode;
  dimmed?: boolean;
  onPortal?: (boardId: string) => void;
};
export type GraphNode = Node<GraphNodeData, 'entity' | 'note' | 'frame' | 'portal' | 'image' | 'map'>;
export type GraphEdgeData = {
  bend: number;
  open: (x: number, y: number) => void;
  color?: string;
  strokeStyle?: 'dashed' | 'dotted' | 'solid';
  scratchpad?: boolean;
  dimmed?: boolean;
};
export type GraphEdge = Edge<GraphEdgeData, 'relation'>;

export const cardWidth = 226;
export const cardHeight = 78;
export const compactWidth = 148;
export const compactHeight = 42;
export const expandedWidth = 280;
export const expandedHeight = 220;

export function entitySubtitle(type: number, subtitle?: string | null) {
  return type === 1 && subtitle ? placeKinds[subtitle as PlaceKind] ?? subtitle : subtitle;
}

export function graphType(kind: BoardNode['nodeKind']): GraphNode['type'] {
  return kind === 1 ? 'entity' : kind === 2 ? 'note' : kind === 3 ? 'frame'
    : kind === 4 ? 'portal' : kind === 5 ? 'image' : 'map';
}

function useZoomMode(override?: DisplayMode | null): DisplayMode {
  const { zoom } = useViewport();
  if (override === 'compact' || override === 'standard' || override === 'expanded') return override;
  if (zoom < 0.55) return 'compact';
  if (zoom > 1.45) return 'expanded';
  return 'standard';
}

function EntityCard({ data }: NodeProps<GraphNode>) {
  const entity = data.card.entity;
  const mode = useZoomMode(data.card.displayMode ?? data.zoomMode);
  if (!entity) return <div className="board-entity board-missing" dir="rtl" data-dimmed={data.dimmed || undefined}>
    <Handle type="target" position={Position.Left}/><MapPin size={18}/> موجودیت در دسترس نیست
    <Handle type="source" position={Position.Right}/>
  </div>;
  const extras = entity.extras as { sortOrder?: number; era?: string; dateLabel?: string; orderIndex?: number; status?: string } | null | undefined;
  return <div className="board-entity" data-type={entity.type} data-mode={mode} data-dimmed={data.dimmed || undefined} dir="rtl">
    <Handle type="target" position={Position.Left} aria-label="مقصد رابطه"/>
    <LoreAvatar name={entity.name} url={entity.avatarUrl}/>
    <div>
      <strong dir="auto">{entity.name}</strong>
      {mode !== 'compact' && <small dir="auto">{entitySubtitle(entity.type, entity.subtitle) || entityTypes[entity.type].label}</small>}
      {mode === 'standard' && entity.summary && <p className="board-entity-summary" dir="auto">{entity.summary}</p>}
      {mode === 'expanded' && <>
        {entity.summary && <p className="board-entity-summary" dir="auto">{entity.summary}</p>}
        {extras?.dateLabel && <small dir="auto">{extras.dateLabel}</small>}
        {extras?.era && <small dir="auto">{extras.era}</small>}
        {extras?.orderIndex != null && <small>فصل {extras.orderIndex + 1}</small>}
        {extras?.status && <small>{extras.status}</small>}
      </>}
    </div>
    <Handle type="source" position={Position.Right} aria-label="مبدأ رابطه"/>
  </div>;
}

function Annotation({ id, data, selected }: NodeProps<GraphNode>) {
  const { card } = data;
  const frame = card.nodeKind === 3;
  return <div className={frame ? 'board-frame' : 'board-note'} data-tint={card.color || (frame ? 'slate' : 'amber')}
    data-dimmed={data.dimmed || undefined} data-bound={frame && card.boundEntityId ? 'true' : undefined} dir="rtl">
    <NodeResizer isVisible={selected} minWidth={frame ? 260 : 160} minHeight={frame ? 180 : 100}
      maxWidth={10000} maxHeight={10000}
      onResizeEnd={(_, size) => data.resize({ id, ...size })}/>
    <Handle type="target" position={Position.Left} aria-label="مقصد یادداشت"/>
    <Handle type="source" position={Position.Right} aria-label="مبدأ یادداشت"/>
    {frame
      ? <header className="board-frame-handle"><Network size={15}/><bdi>{card.text || 'قاب گروه'}</bdi>
        {card.boundEntityId && <small>قاب هوشمند</small>}</header>
      : <p dir="auto">{card.text || 'یادداشت'}</p>}
  </div>;
}

function PortalNode({ data }: NodeProps<GraphNode>) {
  const portal = data.card.portal;
  return <div className="board-portal" data-dimmed={data.dimmed || undefined} dir="rtl"
    onDoubleClick={() => portal && data.onPortal?.(portal.targetBoardId)}>
    <Handle type="target" position={Position.Left}/>
    <DoorOpen size={18}/>
    <div>
      <strong dir="auto">{portal?.targetTitle || data.card.text || 'درگاه تخته'}</strong>
      <small>{(portal?.nodeCount ?? 0).toLocaleString('fa-IR')} کارت</small>
    </div>
    <Handle type="source" position={Position.Right}/>
  </div>;
}

function ImageNode({ id, data, selected }: NodeProps<GraphNode>) {
  const caption = data.card.text || (data.card.configJson?.caption as string | undefined) || 'تصویر مرجع';
  return <div className="board-image" data-dimmed={data.dimmed || undefined} dir="rtl">
    <NodeResizer isVisible={selected} minWidth={140} minHeight={120} keepAspectRatio
      onResizeEnd={(_, size) => data.resize({ id, ...size })}/>
    <Handle type="target" position={Position.Left}/>
    <Handle type="source" position={Position.Right}/>
    {data.card.mediaUrl
      ? <img src={data.card.mediaUrl} alt={caption} draggable={false}/>
      : <div className="board-image-empty"><ImageIcon size={22}/> بدون تصویر</div>}
    <figcaption dir="auto">{caption}</figcaption>
  </div>;
}

function MapSnippetNode({ id, data, selected }: NodeProps<GraphNode>) {
  const snippet = data.card.mapSnippet;
  const zoom = snippet?.config.zoom ?? 1;
  return <div className="board-map-snippet" data-dimmed={data.dimmed || undefined} dir="rtl">
    <NodeResizer isVisible={selected} minWidth={180} minHeight={140}
      onResizeEnd={(_, size) => data.resize({ id, ...size })}/>
    <Handle type="target" position={Position.Left}/>
    <Handle type="source" position={Position.Right}/>
    <header><MapIcon size={14}/><bdi>{snippet?.title || 'برش نقشه'}</bdi></header>
    <div className="board-map-crop" style={{
      transform: `translate(${-(snippet?.config.x ?? 0)}px, ${-(snippet?.config.y ?? 0)}px) scale(${zoom})`,
      transformOrigin: 'top left',
    }}>
      <WorldMapPreview mapId={snippet?.mapId} eager/>
    </div>
  </div>;
}

function dashFor(style?: string | null) {
  if (style === 'dotted') return '2 6';
  if (style === 'dashed') return '8 6';
  return undefined;
}

function RelationEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition,
  markerStart, markerEnd, label, selected, data }: EdgeProps<GraphEdge>) {
  const bend = data?.bend ?? 0;
  const [curve, labelX, labelY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  const xBend = (targetX - sourceX) * .25;
  const path = bend ? `M ${sourceX} ${sourceY} C ${sourceX + xBend} ${sourceY + bend}, ${targetX - xBend} ${targetY + bend}, ${targetX} ${targetY}` : curve;
  const color = data?.color || (selected ? 'var(--accent)' : data?.scratchpad ? '#9a8f7a' : 'var(--board-edge)');
  return <>
    <BaseEdge id={id} path={path} markerStart={markerStart} markerEnd={markerEnd}
      style={{
        stroke: color, strokeWidth: selected ? 2.5 : 1.7, strokeDasharray: dashFor(data?.strokeStyle),
        opacity: data?.dimmed ? 0.18 : 1,
      }}/>
    <EdgeLabelRenderer>
      <button type="button" className="board-edge-label nodrag nopan" data-scratch={data?.scratchpad || undefined} dir="auto"
        title={typeof label === 'string' ? label : undefined}
        style={{
          transform: `translate(-50%, -50%) translate(${labelX}px,${labelY + bend * .75}px)`,
          borderColor: color, color, opacity: data?.dimmed ? 0.2 : 1,
        }}
        onClick={event => data?.open(event.clientX, event.clientY)}>{label}</button>
    </EdgeLabelRenderer>
  </>;
}

export const nodeTypes = {
  entity: EntityCard, note: Annotation, frame: Annotation, portal: PortalNode, image: ImageNode, map: MapSnippetNode,
};
export const edgeTypes = { relation: RelationEdge };
