import { useEffect, useState } from 'react';
import { fetchWritingToday } from '../storyMusic';
import StatusBarPopover from './StatusBarPopover';

function storageKey(world: string) {
  return `afsan.story.wordGoal.v1:${world}`;
}

function readGoal(world: string) {
  try {
    const raw = Number(localStorage.getItem(storageKey(world)));
    return Number.isFinite(raw) && raw > 0 ? raw : 1000;
  } catch {
    return 1000;
  }
}

export default function WordGoalWidget({ world, sessionDelta, chapterWords, storyWords }: {
  world: string; sessionDelta: number; chapterWords: number; storyWords: number;
}) {
  const [open, setOpen] = useState(false);
  const [goal, setGoal] = useState(() => readGoal(world));
  const [todayAdded, setTodayAdded] = useState(0);
  const [draftGoal, setDraftGoal] = useState(String(goal));

  useEffect(() => {
    setGoal(readGoal(world));
    setDraftGoal(String(readGoal(world)));
  }, [world]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchWritingToday(world, controller.signal).then(row => {
      if (!controller.signal.aborted) setTodayAdded(row.wordsAdded);
    }).catch(() => {
      if (!controller.signal.aborted) setTodayAdded(0);
    });
    return () => controller.abort();
  }, [world, sessionDelta]);

  const current = Math.max(0, todayAdded + Math.max(0, sessionDelta));
  const ratio = Math.min(1, current / Math.max(1, goal));
  const radius = 9;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - ratio);

  function saveGoal() {
    const next = Math.max(100, Math.min(100_000, Number(draftGoal) || goal));
    setGoal(next);
    setDraftGoal(String(next));
    try {
      localStorage.setItem(storageKey(world), String(next));
    } catch { /* ignore */ }
  }

  return <div className="story-status-widget">
    <button type="button" className="story-status-pill story-goal-pill" aria-expanded={open}
      onClick={() => setOpen(value => !value)}>
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r={radius} fill="none" stroke="var(--border)" strokeWidth="2.5"/>
        <circle cx="12" cy="12" r={radius} fill="none" stroke="var(--accent)" strokeWidth="2.5"
          strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round"
          transform="rotate(-90 12 12)"/>
      </svg>
      <span>{current.toLocaleString('fa-IR')} / {goal.toLocaleString('fa-IR')} واژه</span>
    </button>
    <StatusBarPopover open={open} onClose={() => setOpen(false)} label="هدف روزانه واژه" className="story-goal-popover">
      <label>هدف روزانه
        <input type="number" min={100} max={100000} step={50} value={draftGoal} dir="ltr"
          onChange={event => setDraftGoal(event.target.value)}/>
      </label>
      <button type="button" className="primary-button" onClick={saveGoal}>ذخیره هدف</button>
      <dl className="story-goal-stats">
        <div><dt>فصل جاری</dt><dd>{chapterWords.toLocaleString('fa-IR')}</dd></div>
        <div><dt>کل داستان</dt><dd>{storyWords.toLocaleString('fa-IR')}</dd></div>
      </dl>
    </StatusBarPopover>
  </div>;
}
