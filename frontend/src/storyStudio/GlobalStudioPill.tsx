import { Pause, Play, SkipForward } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useStudioSession } from '../StudioSessionContext';
import { worldPath, type Navigate } from '../routes';

function formatClock(totalSeconds: number) {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function MiniVinyl({ spinning }: { spinning: boolean }) {
  return <span className={'story-music-mini-vinyl' + (spinning ? ' is-spinning' : '')} aria-hidden="true">
    <span className="story-music-mini-vinyl-grooves"/>
    <span className="story-music-mini-vinyl-dot"/>
  </span>;
}

export default function GlobalStudioPill({ onStoriesTab, navigate }: {
  onStoriesTab: boolean;
  navigate: Navigate;
}) {
  const session = useStudioSession();
  const musicActive = session.isPlaying;
  const timerActive = session.status === 'running';
  const showMusic = musicActive || (timerActive && session.playlist.length > 0);
  const title = session.currentTrack?.title ?? session.activeStoryTitle ?? 'موسیقی';
  const textRef = useRef<HTMLSpanElement>(null);
  const [titleOverflow, setTitleOverflow] = useState(false);

  useLayoutEffect(() => {
    const el = textRef.current;
    const mask = el?.parentElement;
    if (!el || !mask) return;
    const measure = () => {
      const delta = Math.max(0, el.scrollWidth - mask.clientWidth);
      setTitleOverflow(delta > 1);
      mask.style.setProperty('--marquee-distance', `${delta}px`);
    };
    measure();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(mask);
    return () => observer?.disconnect();
  }, [title, showMusic]);

  if (onStoriesTab || (!musicActive && !timerActive)) return null;

  const canReturn = Boolean(session.activeWorldId && session.activeStoryId);

  return <div className={'global-studio-pill' + (musicActive ? ' is-playing' : '')}
    role="region" aria-label="پخش و تایمر استودیو">
    {showMusic && <div className={'global-studio-pill-music' + (session.isPlaying ? ' is-playing' : '')}>
      <MiniVinyl spinning={session.isPlaying}/>
      {session.isPlaying && <span className="story-eq story-eq--mini" aria-hidden="true"><i/><i/><i/></span>}
      <span className="story-music-title-mask global-studio-pill-title-mask">
        <span ref={textRef}
          className={'story-music-title-text' + (titleOverflow ? ' is-overflow' : '') + (session.isPlaying ? ' is-playing' : '')}
          dir="auto" title={title}>{title}</span>
      </span>
      <button type="button" className="story-music-ctl story-music-ctl--play"
        aria-label={session.isPlaying ? 'توقف' : 'پخش'}
        onClick={() => void session.togglePlay()}>
        {session.isPlaying
          ? <Pause size={13} strokeWidth={2.4} fill="currentColor"/>
          : <Play size={13} strokeWidth={2.4} fill="currentColor"/>}
      </button>
      <button type="button" className="story-music-ctl story-music-ctl--next" aria-label="قطعه بعد"
        disabled={!session.playlist.length}
        onClick={() => void session.nextTrack()}>
        <SkipForward size={13} strokeWidth={2.4} fill="currentColor"/>
      </button>
    </div>}
    {timerActive && <div className="global-studio-pill-timer">
      <span className="global-studio-pill-clock">{formatClock(session.remainingSeconds)}</span>
      <button type="button" className="story-music-ctl" aria-label="توقف تایمر"
        onClick={() => session.pauseSprint()}>
        <Pause size={13} strokeWidth={2.4} fill="currentColor"/>
      </button>
    </div>}
    {canReturn && <button type="button" className="global-studio-pill-return"
      onClick={() => void navigate(
        worldPath(session.activeWorldId!, 'stories', session.activeChapterId, session.activeStoryId),
        { approved: true },
      )}>
      «بازگشت به فصل»
    </button>}
  </div>;
}
