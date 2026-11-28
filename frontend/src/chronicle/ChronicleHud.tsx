import { ListChecks } from 'lucide-react';
import type { ChronicleView } from './types';
import type { TimelineStats } from '../timeline';

const views: { id: ChronicleView; label: string }[] = [
  { id: 'timeline', label: 'گاه‌شمار تصویری' },
  { id: 'calendar', label: 'تقویم جهان' },
  { id: 'dual', label: 'نقشه داستان و زمان' },
];

export default function ChronicleHud({ stats, view, onView, onOpenQuest }: {
  stats?: TimelineStats; view: ChronicleView; onView: (view: ChronicleView) => void; onOpenQuest: () => void;
}) {
  const questCount = (stats?.unanchoredChapters.length ?? 0) + (stats?.undatedEventCount ?? 0);
  const questLabel = !stats ? 'بارگذاری مأموریت‌ها…'
    : stats.unanchoredChapters.length > 0
      ? `${stats.unanchoredChapters.length.toLocaleString('fa-IR')} فصل بدون تاریخ`
      : stats.undatedEventCount > 0
        ? `${stats.undatedEventCount.toLocaleString('fa-IR')} رویداد بدون تاریخ`
        : 'همه مأموریت‌ها انجام شده';

  return <header className="chronicle-hud" aria-label="وضعیت گاه‌نگاری">
    <div className="chronicle-hud-top">
      <div className="chronicle-rank">
        <strong>{stats?.rank?.title ?? 'تازه‌کار گاه‌نگار'}</strong>
        <small>امتیاز پیوستگی { (stats?.loreScore ?? 0).toLocaleString('fa-IR') } از ۱۰۰</small>
        <div className="chronicle-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={stats?.loreScore ?? 0}>
          <span style={{ width: `${stats?.loreScore ?? 0}%` }}/>
        </div>
      </div>
      <div className="chronicle-badges" aria-label="نشان‌ها">
        {(stats?.milestones ?? []).map(item =>
          <button key={item.id} type="button" className={'chronicle-badge' + (item.unlocked ? ' is-unlocked' : '')}
            data-tip={`${item.condition} · ${item.progress.toLocaleString('fa-IR')}٪`}
            aria-label={`${item.title}: ${item.condition}`}>
            {item.title}
          </button>)}
      </div>
      <button type="button" className="chronicle-quest-pill" onClick={onOpenQuest}
        disabled={!questCount}>
        <ListChecks size={14}/> {questLabel}
      </button>
    </div>
    <nav className="chronicle-views" aria-label="نمای گاه‌نگار">
      {views.map(item =>
        <button key={item.id} type="button" aria-pressed={view === item.id}
          onClick={() => onView(item.id)}>{item.label}</button>)}
    </nav>
  </header>;
}
