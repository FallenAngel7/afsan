import { parseTemplate } from './template';
import type { MapDocument } from './model';

const key = 'afsan.editor.draft.v1';
export function usableDraft(d:MapDocument) {
  const points = (value:unknown) => Array.isArray(value) && value.length%2===0 && value.every(Number.isFinite);
  return typeof d.title==='string' &&
    d.stamps.every(s=>typeof s.id==='string' && typeof s.assetId==='string' && [s.x,s.y,s.scale,s.rotation].every(Number.isFinite)) &&
    d.paths.every(p=>points(p.points) && Number.isFinite(p.width)) &&
    d.labels.every(l=>typeof l.text==='string' && [l.x,l.y,l.fontSize].every(Number.isFinite)) &&
    d.landmasses.every(l=>points(l.points)) &&
    [d.biomes,d.biomeStrokes,d.landStrokes].every(list=>list===undefined || (Array.isArray(list) && list.every(s=>s && points(s.points))));
}
export function readDraft() {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const doc=parseTemplate(JSON.parse(raw));
    return usableDraft(doc) ? doc : null;
  } catch { return null; }
}

export function draftWriter(onFailure: (failed: boolean) => void) {
  let pending: MapDocument | null = null;
  let timer: ReturnType<typeof setTimeout>;
  function flush() {
    clearTimeout(timer);
    if (!pending) return;
    try {
      localStorage.setItem(key, JSON.stringify(pending));
      pending = null;
      onFailure(false);
    } catch { onFailure(true); }
  }
  return {
    flush,
    schedule(document: MapDocument) {
      pending = document;
      clearTimeout(timer);
      timer = setTimeout(flush, 500);
    },
  };
}
