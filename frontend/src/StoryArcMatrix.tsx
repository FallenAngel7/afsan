import LoadingSkeleton from './LoadingSkeleton';
import { useEffect, useState } from 'react';
import {
  getStoryCharacterArcs, castRoleLabels,
  type CastRole, type StoryCharacterArcsResponse, type StoryArcCell, type StoryArcChapter,
} from './chapterArcs';
import { LoreAvatar } from './LoreProfile';

export default function StoryArcMatrix({ world, storyId, onOpenChapter }: {
  world: string; storyId: string; onOpenChapter: (chapterId: string) => void;
}) {
  const [data, setData] = useState<StoryCharacterArcsResponse | null>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [active, setActive] = useState<{ characterId: string; chapterId: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setMessage('');
    setData(undefined);
    setActive(null);
    void getStoryCharacterArcs(world, storyId, controller.signal).then(row => {
      if (controller.signal.aborted) return;
      setData(row);
    }).catch(error => {
      if (controller.signal.aborted) return;
      setData({ chapters: [], characters: [] });
      setMessage(error instanceof Error ? error.message : 'بارگذاری مسیر شخصیت‌ها ناموفق بود.');
    }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [world, storyId]);

  const chapters = data?.chapters ?? [];
  const characters = data?.characters ?? [];
  const activeCell = active
    ? findCell(data, active.characterId, active.chapterId)
    : null;
  const activeChapter = active
    ? chapters.find(c => c.id === active.chapterId)
    : null;
  const activeCharacter = active
    ? characters.find(c => c.characterId === active.characterId)
    : null;

  return <div className="story-arc-matrix-wrap">
    {message && <p role="alert" className="story-summary-feedback">{message}</p>}
    {busy && data === undefined && <LoadingSkeleton label="در حال بارگذاری ماتریس…" variant="detail"/>}
    {!busy && data && !characters.length && <p className="story-summary-empty-note">
      هنوز شخصیتی در فصل‌های این داستان ثبت نشده است.
    </p>}
    {!!characters.length && <div className="story-arc-matrix-scroll" dir="rtl">
      <table className="story-arc-matrix">
        <thead>
          <tr>
            <th className="story-arc-matrix-corner">شخصیت</th>
            {chapters.map((chapter, index) => <th key={chapter.id} title={chapter.title}>
              فصل {(index + 1).toLocaleString('fa-IR')}
            </th>)}
          </tr>
        </thead>
        <tbody>
          {characters.map(character => <tr key={character.characterId}>
            <th scope="row" className="story-arc-matrix-name">
              <LoreAvatar name={character.name} url={character.avatarUrl}/>
              <span>
                <bdi>{character.name}</bdi>
                <small>{character.appearanceCount.toLocaleString('fa-IR')} حضور</small>
              </span>
              {character.chaptersSinceLastAppearance >= 3 &&
                <span className="story-arc-gap">غیبت {character.chaptersSinceLastAppearance.toLocaleString('fa-IR')} فصل</span>}
            </th>
            {character.chapters.map(cell => {
              const role = cell.role as CastRole | null | undefined;
              const selected = active?.characterId === character.characterId && active.chapterId === cell.chapterId;
              return <td key={cell.chapterId}>
                <button type="button"
                  className={'story-arc-cell' + (role ? ' has-role role-' + role : '') + (selected ? ' is-active' : '')}
                  aria-label={role ? castRoleLabels[role] : 'بدون حضور'}
                  disabled={!role}
                  onClick={() => setActive({ characterId: character.characterId, chapterId: cell.chapterId })}>
                  <span className={'story-arc-dot' + (role ? ' role-' + role : '')}/>
                </button>
              </td>;
            })}
          </tr>)}
        </tbody>
      </table>
    </div>}

    {active && activeCell?.role && activeChapter && activeCharacter && <div className="story-arc-popover" role="dialog"
      aria-label="جزئیات مسیر شخصیت">
      <header>
        <strong dir="auto">{activeCharacter.name}</strong>
        <span>· {chapterLabel(activeChapter, chapters)}</span>
        <button type="button" className="story-chip-x" aria-label="بستن" onClick={() => setActive(null)}>×</button>
      </header>
      <p className="story-arc-popover-role">{castRoleLabels[activeCell.role as CastRole]}</p>
      {activeCell.emotionalState && <p dir="auto"><b>حالت:</b> {activeCell.emotionalState}</p>}
      {activeCell.arcNote && <p dir="auto"><b>مسیر:</b> {activeCell.arcNote}</p>}
      {!activeCell.emotionalState && !activeCell.arcNote &&
        <p className="story-summary-empty-note">یادداشتی برای این فصل ثبت نشده است.</p>}
      <button type="button" className="primary-button"
        onClick={() => onOpenChapter(active.chapterId)}>رفتن به فصل</button>
    </div>}
  </div>;
}

function findCell(data: StoryCharacterArcsResponse | null | undefined, characterId: string, chapterId: string): StoryArcCell | null {
  const character = data?.characters.find(c => c.characterId === characterId);
  return character?.chapters.find(c => c.chapterId === chapterId) ?? null;
}

function chapterLabel(chapter: StoryArcChapter, chapters: StoryArcChapter[]) {
  const index = chapters.findIndex(c => c.id === chapter.id);
  return 'فصل ' + (index + 1).toLocaleString('fa-IR') + ' — ' + chapter.title;
}
