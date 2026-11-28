import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LoreAvatar } from './LoreProfile';
import { cachedDossier, getCharacterDossier, type CharacterDossier, type CharacterLite } from './characters';
import { statusLabels } from './characterRosterData';

export type CharacterHoverTarget = { id: string; anchor: HTMLElement };

const OPEN_DELAY = 250;
const CLOSE_GRACE = 150;
const GAP = 8;

/**
 * Hover state machine for highlighted names: opens after a short dwell, stays open while the
 * pointer travels from the word onto the card, and never takes focus away from the manuscript.
 */
export function useCharacterHover() {
  const [target, setTarget] = useState<CharacterHoverTarget | null>(null);
  const openTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);

  const clear = () => { window.clearTimeout(openTimer.current); window.clearTimeout(closeTimer.current); };
  useEffect(() => clear, []);

  function hoverWord(id: string | null, anchor: HTMLElement | null) {
    window.clearTimeout(openTimer.current);
    if (id && anchor) {
      window.clearTimeout(closeTimer.current);
      openTimer.current = window.setTimeout(() => setTarget({ id, anchor }), OPEN_DELAY);
    } else scheduleClose();
  }
  function scheduleClose() {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setTarget(null), CLOSE_GRACE);
  }
  function keepOpen() { window.clearTimeout(closeTimer.current); }
  function close() { clear(); setTarget(null); }

  return { target, hoverWord, scheduleClose, keepOpen, close };
}

const arrows = { both: '↔', out: '←', in: '→' } as const;

/**
 * "Memory pill": identity, status, one-line hook, where the character was last seen, and how they
 * relate to the chapter's POV. Memory fields come from the shared dossier cache and load on dwell.
 */
export default function CharacterHoverCard({ world, chapterId, target, character, emotionalState, roleLabel, onOpenDossier,
  onPointerEnter, onPointerLeave, onClose }: {
  world: string; chapterId?: string | null;
  target: CharacterHoverTarget; character: CharacterLite; emotionalState?: string | null; roleLabel?: string;
  onOpenDossier: (id: string) => void; onPointerEnter: () => void; onPointerLeave: () => void; onClose: () => void;
}) {
  const card = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number; placement: 'above' | 'below' } | null>(null);
  const [dossier, setDossier] = useState<CharacterDossier | null>(() => cachedDossier(character.id, chapterId) ?? null);

  useEffect(() => {
    setDossier(cachedDossier(character.id, chapterId) ?? null);
    const controller = new AbortController();
    void getCharacterDossier(world, character.id, chapterId, controller.signal).then(row => {
      if (!controller.signal.aborted) setDossier(row);
    }).catch(() => { /* the pill still shows the roster fields */ });
    return () => controller.abort();
  }, [world, character.id, chapterId]);

  useLayoutEffect(() => {
    function place() {
      const element = card.current;
      if (!element || !target.anchor.isConnected) return;
      const word = target.anchor.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      const above = word.top - box.height - GAP;
      const placement = above >= 8 || word.bottom + box.height + GAP > window.innerHeight ? 'above' : 'below';
      const top = placement === 'above' ? Math.max(8, above) : word.bottom + GAP;
      const centered = word.left + word.width / 2 - box.width / 2;
      const left = Math.min(Math.max(8, centered), window.innerWidth - box.width - 8);
      setPosition({ top, left, placement });
    }
    place();
    const observer = typeof ResizeObserver === 'undefined' || !card.current ? null : new ResizeObserver(place);
    if (observer && card.current) observer.observe(card.current);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place);
    };
  }, [target]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const bio = character.subtitle || character.shortBio;
  const status = dossier?.status ?? character.status;
  const seen = dossier?.lastSeen;
  const pov = dossier?.relationToPov;
  return <div ref={card} role="tooltip" className={'character-hover-card' + (position ? ' is-visible is-' + position.placement : '')}
    style={position ? { top: position.top, left: position.left } : { top: -9999, left: -9999 }}
    onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
    <div className="character-hover-head">
      <LoreAvatar name={character.name} url={character.avatarUrl}/>
      <div className="character-hover-title">
        <strong><bdi>{character.name}</bdi>
          {status && <span className={'character-hover-status is-' + status.toLowerCase()}>{statusLabels[status]}</span>}
        </strong>
        {bio && <p>{bio}</p>}
      </div>
    </div>
    {(emotionalState || roleLabel) && <div className="character-hover-badges">
      {roleLabel && <span className="character-hover-role">{roleLabel}</span>}
      {emotionalState && <span className="character-hover-mood">{emotionalState}</span>}
    </div>}
    {(seen || pov) && <dl className="character-hover-memory">
      {seen && <div>
        <dt>آخرین حضور</dt>
        <dd><bdi>{seen.chapterTitle}</bdi>{seen.emotionalState && <> · <span className="character-hover-mood">{seen.emotionalState}</span></>}</dd>
      </div>}
      {pov && <div>
        <dt>نسبت با راوی</dt>
        <dd><bdi>{pov.povName}</bdi> {pov.labels.map((label, index) => <span key={index} className="character-hover-relation">
          {arrows[label.direction]} {label.relationLabel}
        </span>)}</dd>
      </div>}
    </dl>}
    <button type="button" className="character-hover-open" onMouseDown={event => event.preventDefault()}
      onClick={() => onOpenDossier(character.id)}>باز کردن پرونده شخصیت ↗</button>
  </div>;
}
