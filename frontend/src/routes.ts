import { useCallback, useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react';
import { useActionDialog } from './ActionDialog';
import type { WorldView } from './worlds';

export const editorPath = '/editor';
export const worldsPath = '/worlds';
const tabs: WorldView[] = ['maps', 'places', 'characters', 'factions', 'boards', 'events', 'stories', 'customs'];
const guid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const indexKey = 'afsanHistoryIndex';

export function worldPath(id: string, tab: WorldView = 'maps', entry?: string, type?: string) {
  const query = new URLSearchParams();
  if (tab !== 'maps') query.set('tab', tab);
  if (type && guid.test(type)) query.set('type', type);
  if (entry) query.set('entry', entry);
  return worldsPath + '/' + id + (query.size ? '?' + query : '');
}

export const dashboardPath = (id: string) => worldsPath + '/' + id + '/dashboard';

export function parseRoute(url: string) {
  const { pathname, searchParams } = new URL(url, 'http://afsan.local');
  const path = pathname.replace(/\/+$/, '');
  // Platform home is the world library; bare `/` and trailing-slash roots resolve there.
  if (!path || path === worldsPath) return { kind: 'worlds' } as const;
  if (path === editorPath) return { kind: 'editor' } as const;
  const [, section, id, page, extra] = path.split('/');
  if (section === 'w' && !page && !extra && /^[a-f0-9]{32}$/.test(id ?? '')) return { kind: 'reader', slug: id } as const;
  if (section !== 'worlds' || !id || !guid.test(id) || extra) return { kind: 'missing' } as const;
  if (page === 'dashboard') return { kind: 'dashboard', worldId: id } as const;
  if (page) return { kind: 'missing' } as const;
  const tab = tabs.find(item => item === searchParams.get('tab')) ?? 'maps';
  const entry = searchParams.get('entry') ?? '';
  const type = searchParams.get('type') ?? '';
  return {
    kind: 'manage', worldId: id, tab, entry: guid.test(entry) ? entry : undefined,
    type: guid.test(type) ? type : undefined,
  } as const;
}

function readHistory() {
  return { url: window.location.pathname + window.location.search, index: Number(window.history.state?.[indexKey] ?? 0) };
}

export type Navigate = (url: string, options?: { replace?: boolean; approved?: boolean }) => Promise<boolean>;

export function onRouteClick(event: MouseEvent<HTMLAnchorElement>, navigate: () => void) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate();
}

export function useAppRoute(dirty: boolean, beforeLeave?: RefObject<(() => Promise<boolean>) | null>) {
  const ask = useActionDialog();
  const [url, setUrl] = useState(() => readHistory().url);
  const current = useRef(readHistory());
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const restoring = useRef<number | null>(null);
  const approvedPop = useRef(false);

  const approve = useCallback(() => ask({
    title: 'ویرایش‌های ذخیره‌نشدهٔ دفتر جهان',
    message: 'با ادامه دادن، تغییرات ذخیره‌نشدهٔ این فرم کنار گذاشته می‌شوند.',
    actionLabel: 'کنار گذاشتن تغییرات',
  }), [ask]);

  useEffect(() => {
    if (window.history.state?.[indexKey] === undefined)
      window.history.replaceState({ ...window.history.state, [indexKey]: current.current.index }, '');
    // Keep the address bar on the canonical home when someone lands on `/`.
    const path = window.location.pathname.replace(/\/+$/, '');
    if (!path) {
      const index = current.current.index;
      window.history.replaceState({ ...window.history.state, [indexKey]: index }, '', worldsPath);
      current.current = { url: worldsPath, index };
      setUrl(worldsPath);
    }
  }, []);

  useEffect(() => {
    function pop() {
      const next = readHistory();
      if (restoring.current !== null && next.index === current.current.index) {
        const movement = restoring.current;
        restoring.current = null;
        void (async () => {
          if (dirtyRef.current && !await approve()) return;
          if (await beforeLeave?.current?.() === false) return;
          approvedPop.current = true;
          window.history.go(movement);
        })();
        return;
      }
      const movement = next.index - current.current.index;
      if ((dirtyRef.current || beforeLeave?.current) && movement && !approvedPop.current) {
        restoring.current = movement;
        window.history.go(-movement);
        return;
      }
      approvedPop.current = false;
      current.current = next;
      setUrl(next.url);
    }
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, [approve, beforeLeave]);

  const navigate = useCallback<Navigate>(async (next, options) => {
    const previous = current.current;
    if (next === previous.url) return true;
    if (!options?.approved) {
      if (dirtyRef.current && !await approve()) return false;
      if (await beforeLeave?.current?.() === false) return false;
    }
    const index = previous.index + (options?.replace ? 0 : 1);
    if (options?.replace) window.history.replaceState({ ...window.history.state, [indexKey]: index }, '', next);
    else window.history.pushState({ [indexKey]: index }, '', next);
    current.current = { url: next, index };
    setUrl(next);
    return true;
  }, [approve, beforeLeave]);

  return { route: parseRoute(url), navigate };
}
