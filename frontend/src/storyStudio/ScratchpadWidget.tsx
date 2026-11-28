import { useEffect, useState } from 'react';
import { NotebookPen } from 'lucide-react';
import StatusBarPopover from './StatusBarPopover';

function storageKey(storyId: string) {
  return `afsan.story.scratch.v1:${storyId}`;
}

export default function ScratchpadWidget({ storyId }: { storyId?: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');

  useEffect(() => {
    if (!storyId) {
      setText('');
      return;
    }
    try {
      setText(localStorage.getItem(storageKey(storyId)) ?? '');
    } catch {
      setText('');
    }
  }, [storyId]);

  useEffect(() => {
    if (!storyId) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(storageKey(storyId), text);
      } catch { /* ignore */ }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [storyId, text]);

  return <div className="story-status-widget">
    <button type="button" className="story-status-pill" aria-expanded={open} disabled={!storyId}
      onClick={() => setOpen(value => !value)}>
      <NotebookPen size={14}/> چرک‌نویس
    </button>
    <StatusBarPopover open={open && Boolean(storyId)} onClose={() => setOpen(false)} label="چرک‌نویس"
      className="story-scratch-popover">
      <textarea dir="auto" rows={8} placeholder="دیالوگ، اسم شخصیت، ایده صحنه…"
        value={text} onChange={event => setText(event.target.value)}/>
      <small>ذخیره خودکار برای این داستان</small>
    </StatusBarPopover>
  </div>;
}
