import { useEffect, useRef, useState } from 'react';
import { useStudioSession } from '../StudioSessionContext';
import EditorAppearanceWidget, { type EditorAppearance } from './EditorAppearanceWidget';
import ScratchpadWidget from './ScratchpadWidget';
import StoryMusicWidget from './StoryMusicWidget';
import WordGoalWidget from './WordGoalWidget';
import WritingSprintWidget from './WritingSprintWidget';

export default function StoryStatusBar({ world, storyId, storyTitle, chapterId, chapterWords, storyWords, sessionDelta, liveWords,
  appearance, onAppearanceChange, zen }: {
  world: string; storyId?: string; storyTitle?: string; chapterId?: string;
  chapterWords: number; storyWords: number; sessionDelta: number;
  liveWords: number; appearance: EditorAppearance; onAppearanceChange: (next: EditorAppearance) => void;
  zen: boolean;
}) {
  const { setStoryLocation } = useStudioSession();
  const [dimmed, setDimmed] = useState(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    setStoryLocation(world, storyId, storyTitle, chapterId);
  }, [world, storyId, storyTitle, chapterId, setStoryLocation]);

  useEffect(() => {
    const bump = () => {
      setDimmed(false);
      window.clearTimeout(idleTimer.current);
      idleTimer.current = window.setTimeout(() => setDimmed(true), 4000);
    };
    bump();
    window.addEventListener('pointermove', bump);
    window.addEventListener('keydown', bump);
    return () => {
      window.clearTimeout(idleTimer.current);
      window.removeEventListener('pointermove', bump);
      window.removeEventListener('keydown', bump);
    };
  }, []);

  return <footer className={'story-status-bar' + (dimmed ? ' is-dimmed' : '') + (zen ? ' is-zen' : '')}
    aria-label="نوار وضعیت نویسنده">
    <div className="story-status-group story-status-group--music">
      <StoryMusicWidget world={world} storyId={storyId} storyTitle={storyTitle}/>
    </div>
    <div className="story-status-spacer"/>
    <div className="story-status-group">
      <WritingSprintWidget liveWords={liveWords}/>
      <WordGoalWidget world={world} sessionDelta={sessionDelta} chapterWords={chapterWords} storyWords={storyWords}/>
    </div>
    <div className="story-status-group">
      <EditorAppearanceWidget world={world} value={appearance} onChange={onAppearanceChange}/>
      <ScratchpadWidget storyId={storyId}/>
    </div>
  </footer>;
}
