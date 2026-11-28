import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './account';
import type { EntityRelation, EntityResult, EntityType } from './connectedLore';
import type { Viewport } from '@xyflow/react';

export type DisplayMode = 'compact' | 'standard' | 'expanded';
export type NodeKind = 1 | 2 | 3 | 4 | 5 | 6;
export type BoardBookmark = { id: string; title: string; x: number; y: number; zoom: number };
export type ScratchpadEdge = {
  id: string; boardId?: string; sourceNodeId: string; targetNodeId: string;
  label: string | null; color: string | null; strokeStyle: 'dashed' | 'dotted' | 'solid';
  isBidirectional: boolean;
};
export type PortalMeta = { targetBoardId: string; targetTitle: string; nodeCount: number };
export type MapSnippetMeta = {
  mapId: string; title: string; thumbnailUrl?: string | null; width?: number | null; height?: number | null;
  config: { x: number; y: number; zoom: number };
};
export type Board = {
  id: string; worldId: string; title: string; description: string | null; isDefault: boolean;
  templateType?: string | null;
};
export type BoardNode = {
  id: string; nodeKind: NodeKind; entityType: EntityType | null; entityId: string | null;
  x: number; y: number; width: number | null; height: number | null;
  color: string | null; text: string | null; displayMode?: DisplayMode | null;
  parentFrameId?: string | null; boundEntityType?: EntityType | null; boundEntityId?: string | null;
  targetBoardId?: string | null; mediaUrl?: string | null;
  configJson?: Record<string, unknown> | null;
  entity: (EntityResult & { summary?: string | null; extras?: Record<string, unknown> | null }) | null;
  portal?: PortalMeta | null; mapSnippet?: MapSnippetMeta | null;
};
export type TimelineMeta = { minSortOrder: number; maxSortOrder: number };
export type BoardDetail = Board & {
  viewportJson: Viewport | null; nodes: BoardNode[]; edges: EntityRelation[];
  scratchpadEdges?: ScratchpadEdge[]; bookmarksJson?: BoardBookmark[] | null; timelineMeta?: TimelineMeta | null;
};
export type NodePosition = Pick<BoardNode, 'id' | 'x' | 'y' | 'width' | 'height'>;
export type NodeCreate = Pick<BoardNode, 'nodeKind' | 'entityType' | 'entityId' | 'x' | 'y' | 'width' | 'height' | 'color' | 'text'> & {
  displayMode?: DisplayMode | null; parentFrameId?: string | null; boundEntityType?: EntityType | null;
  boundEntityId?: string | null; targetBoardId?: string | null; mediaUrl?: string | null;
  configJson?: string | Record<string, unknown> | null;
};

export const boardsPath = (world: string) => '/worlds/' + world + '/boards';
export const entityKey = (entity: { id: string; type: EntityType }) => entity.type + ':' + entity.id;
export const colors = [
  ['amber', 'کهربایی'], ['emerald', 'زمردی'], ['violet', 'بنفش'], ['sky', 'آبی'], ['slate', 'خاکستری'],
] as const;
export const stylePresets = [
  ['bloodline', 'خویشاوندی', '#d4a017'],
  ['ally', 'هم‌پیمان', '#3f9f6e'],
  ['rival', 'دشمنی', '#c45c5c'],
  ['secret', 'راز', '#8b6bb5'],
  ['hierarchy', 'سلسله‌مراتب', '#4a7fb5'],
] as const;
export const boardTemplates = [
  ['blank', 'تخته خالی'],
  ['family_tree', 'شجره‌نامه'],
  ['faction_web', 'سیاست جناح‌ها'],
  ['mystery_board', 'تخته معما'],
  ['three_act_plot', 'ساختار سه‌پرده‌ای'],
] as const;

type LayoutBatch = { nodes: Map<string, NodePosition>; viewport?: Viewport };

export function useBoardLayout(path: string) {
  const pending = useRef<LayoutBatch>({ nodes: new Map() });
  const request = useRef<Promise<boolean> | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const mounted = useRef(false);
  const pageClosing = useRef(false);
  const [status, setStatus] = useState<'idle' | 'pending' | 'saving' | 'saved' | 'error'>('idle');

  const flush = useCallback(async function save(): Promise<boolean> {
    window.clearTimeout(timer.current);
    if (request.current) {
      if (!await request.current) return false;
      return save();
    }
    const batch = pending.current;
    if (!batch.nodes.size && !batch.viewport) return true;
    pending.current = { nodes: new Map() };
    if (mounted.current) setStatus('saving');
    const sending = api(path + '/layout', {
      method: 'PUT',
      body: JSON.stringify({ nodes: [...batch.nodes.values()], viewportJson: batch.viewport }),
      keepalive: (!mounted.current || pageClosing.current) && batch.nodes.size < 100,
    }).then(() => true, () => {
      const next = pending.current;
      next.nodes = new Map([...batch.nodes, ...next.nodes]);
      next.viewport ??= batch.viewport;
      if (mounted.current) setStatus('error');
      return false;
    });
    request.current = sending;
    const saved = await sending;
    request.current = null;
    if (!saved) return false;
    if (pending.current.nodes.size || pending.current.viewport) return save();
    if (mounted.current) setStatus('saved');
    return true;
  }, [path]);

  useEffect(() => {
    mounted.current = true;
    const close = () => { pageClosing.current = true; void flush(); };
    const reopen = () => { pageClosing.current = false; };
    window.addEventListener('pagehide', close);
    window.addEventListener('pageshow', reopen);
    return () => {
      mounted.current = false;
      window.removeEventListener('pagehide', close);
      window.removeEventListener('pageshow', reopen);
      void flush();
    };
  }, [flush]);

  function queue(nodes: NodePosition[], viewport?: Viewport) {
    for (const node of nodes) pending.current.nodes.set(node.id, node);
    if (viewport) pending.current.viewport = viewport;
    setStatus('pending');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 350);
  }

  return { queue, flush, status };
}
