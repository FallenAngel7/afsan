import { RotateCcw, Volume2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStudioSession } from '../StudioSessionContext';
import { CHIME_PRESETS, type ChimePreset } from '../sprintSounds';
import StatusBarPopover from './StatusBarPopover';

const presets = [15, 25, 45] as const;

function formatClock(totalSeconds: number) {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function WritingSprintWidget({ liveWords }: { liveWords: number }) {
  const session = useStudioSession();
  const [open, setOpen] = useState(false);

  const {
    mode, durationMinutes, status, remainingSeconds, chimeEnabled, chimePreset,
    sprintWordsWritten, setSprintMode, setDurationMinutes, setChimeEnabled, setChimePreset,
    previewChime, startSprint, pauseSprint, resumeSprint, resetSprint, updateLiveWords,
  } = session;

  useEffect(() => {
    updateLiveWords(liveWords);
  }, [liveWords, updateLiveWords]);

  const running = status === 'running';
  const paused = status === 'paused';
  const active = running || paused;
  const totalSeconds = Math.max(1, durationMinutes * 60);
  const sprintDelta = active ? sprintWordsWritten : 0;
  const elapsedMinutes = Math.max(1 / 60, (totalSeconds - remainingSeconds) / 60);
  const pace = Math.round(Math.max(0, sprintDelta) / elapsedMinutes);
  const progress = 1 - remainingSeconds / totalSeconds;
  const largeRing = 2 * Math.PI * 54;
  const ringSubtitle = mode === 'break' ? 'در حال استراحت' : 'دقیقه تمرکز';

  function selectPreset(preset: ChimePreset) {
    setChimePreset(preset);
    previewChime(preset);
  }

  return <div className="story-status-widget">
    <button type="button" className={'story-status-pill story-sprint-pill' + (running ? ' is-running' : '')}
      aria-expanded={open} aria-pressed={running}
      onClick={() => setOpen(value => !value)}>
      <svg className="story-sprint-mini-ring" viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="16" pathLength={1}/>
        <circle cx="18" cy="18" r="16" pathLength={1}
          style={{ strokeDasharray: `${progress} ${1 - progress}` }}/>
      </svg>
      <span className="story-sprint-time">{formatClock(remainingSeconds)}</span>
      {active && <span className="story-sprint-delta">
        {sprintDelta >= 0 ? '+' : '−'}{Math.abs(sprintDelta).toLocaleString('fa-IR')} واژه
      </span>}
    </button>
    <StatusBarPopover open={open} onClose={() => setOpen(false)} label="تایمر تمرکز" className="story-sprint-popover story-glass-popover">
      <div className="story-sprint-modes" role="group" aria-label="حالت تایمر">
        <button type="button" aria-pressed={mode === 'focus'} onClick={() => setSprintMode('focus')}>تمرکز</button>
        <button type="button" aria-pressed={mode === 'break'} onClick={() => setSprintMode('break')}>استراحت</button>
      </div>

      <div className="story-sprint-ring-wrap" aria-live="polite">
        <svg className="story-sprint-ring" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="54"/>
          <circle cx="60" cy="60" r="54"
            style={{ strokeDasharray: `${progress * largeRing} ${largeRing}` }}/>
        </svg>
        <div className="story-sprint-ring-label">
          <strong className="story-sprint-clock">{formatClock(remainingSeconds)}</strong>
          <small>{ringSubtitle}</small>
        </div>
      </div>

      <div className="story-sprint-presets">
        {presets.map(minutes => <button key={minutes} type="button" aria-pressed={durationMinutes === minutes}
          disabled={active}
          onClick={() => setDurationMinutes(minutes)}>{minutes.toLocaleString('fa-IR')} د</button>)}
        <input className="story-sprint-custom" type="number" min={1} max={180} value={durationMinutes}
          aria-label="مدت سفارشی به دقیقه" title="دقیقه" placeholder="دقیقه" disabled={active}
          onChange={event => {
            const next = Math.min(180, Math.max(1, Number(event.target.value) || 1));
            setDurationMinutes(next);
          }}/>
      </div>

      <div className="story-sprint-actions">
        {status === 'idle' && <button type="button" className="primary-button story-sprint-primary"
          onClick={() => { startSprint(liveWords); setOpen(false); }}>شروع</button>}
        {running && <button type="button" className="secondary-button story-sprint-primary"
          onClick={() => pauseSprint()}>توقف</button>}
        {paused && <button type="button" className="primary-button story-sprint-primary"
          onClick={() => resumeSprint()}>ادامه</button>}
        <button type="button" className="secondary-button story-sprint-reset" onClick={() => resetSprint()}>
          <RotateCcw size={14}/> بازنشانی
        </button>
      </div>

      <div className="story-sprint-chime">
        <span>زنگ ملایم پایان</span>
        <button type="button" className="story-toggle" role="switch" aria-checked={chimeEnabled}
          aria-label="زنگ ملایم پایان"
          onClick={() => setChimeEnabled(!chimeEnabled)}>
          <span className="story-toggle-thumb" aria-hidden="true"/>
        </button>
      </div>

      {chimeEnabled && <div className="story-sprint-chime-presets" role="group" aria-label="صدای پایان تمرکز">
        {CHIME_PRESETS.map(item => <button key={item.id} type="button"
          className="story-sprint-chime-chip" aria-pressed={chimePreset === item.id}
          onClick={() => selectPreset(item.id)}>
          {item.label}
        </button>)}
        <button type="button" className="story-sprint-chime-preview" aria-label="پخش پیش‌نمایش زنگ"
          title="پیش‌نمایش" onClick={() => previewChime(chimePreset)}>
          <Volume2 size={14}/>
        </button>
      </div>}

      <footer className="story-sprint-stats">
        <span>{Math.max(0, sprintDelta).toLocaleString('fa-IR')} واژهٔ این نشست</span>
        <span>{pace.toLocaleString('fa-IR')} واژه/دقیقه</span>
      </footer>
    </StatusBarPopover>
  </div>;
}
