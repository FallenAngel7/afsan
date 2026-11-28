import LoadingSkeleton from './LoadingSkeleton';
import { Activity, ArrowLeft, BookOpen, CalendarDays, Flame, HeartPulse, Link2, Network, PenLine, ScrollText, Sparkles, Users } from 'lucide-react';
import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, useAccount } from './account';
import AiLoreDrawer from './AiLoreDrawer';
import { entityTypes } from './connectedLore';
import { LoreAvatar } from './LoreProfile';
import WorldNavigation, { worldNumber } from './WorldNavigation';
import { onRouteClick, worldPath, worldsPath, type Navigate } from './routes';
import type { CustomEntityType, WorldView } from './worlds';
import { fetchWritingHeatmap, type WritingHeatmap } from './storyMusic';
import './worldPages.css';

type HealthItem = {
  id: string; type: number; name: string; avatarUrl?: string | null; tab: string; parentId?: string | null;
};
type Analytics = {
  name: string;
  counts: {
    maps: number; places: number; characters: number; groups: number; customEntities: number;
    events: number; stories: number; chapters: number; relations: number; words: number;
    customByType: CustomEntityType[];
  };
  writingTrend: {
    days: { date: string; wordsAdded: number; totalWordCount: number }[];
    chapterStatuses: { status: string; count: number }[];
  };
  healthIssues: {
    orphanEntities: HealthItem[];
    emptyLore: HealthItem[];
    unpinnedPlaces: HealthItem[];
  };
};

const statusLabels: Record<string, string> = {
  outline: 'طرح', draft: 'پیش‌نویس', revised: 'بازبینی', final: 'نهایی',
};
const healthTabs = [
  ['orphanEntities', 'موجودیت‌های یتیم'],
  ['emptyLore', 'لور خالی'],
  ['unpinnedPlaces', 'مکان‌های بدون نقشه'],
] as const;

export default function WorldDashboard({ worldId, navigate }: { worldId: string; navigate: Navigate }) {
  const userId = useAccount(state => state.user?.id);
  const [result, setResult] = useState<Analytics>();
  const [customTypes, setCustomTypes] = useState<CustomEntityType[]>([]);
  const [error, setError] = useState('');
  const [heatmap, setHeatmap] = useState<WritingHeatmap>();
  const [heatmapError, setHeatmapError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [healthTab, setHealthTab] = useState<(typeof healthTabs)[number][0]>('orphanEntities');

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void Promise.all([
        api<Analytics>('/worlds/' + worldId + '/analytics', { signal: controller.signal }),
        api<CustomEntityType[]>('/worlds/' + worldId + '/custom-types', { signal: controller.signal }),
      ]).then(([data, types]) => {
        if (controller.signal.aborted) return;
        setResult(data);
        setCustomTypes(types);
      }, err => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'دریافت نمای کلی ناموفق بود.');
      });
    }, 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [worldId, userId, attempt]);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    setHeatmap(undefined);
    setHeatmapError(false);
    void fetchWritingHeatmap(worldId, 365, controller.signal).then(setHeatmap, () => {
      if (!controller.signal.aborted) setHeatmapError(true);
    });
    return () => controller.abort();
  }, [worldId, userId]);

  const chartData = useMemo(() => {
    if (!result) return [];
    const byDate = new Map(result.writingTrend.days.map(day => [day.date.slice(0, 10), day]));
    const rows = [];
    for (let i = 29; i >= 0; i--) {
      const date = new Date();
      date.setUTCDate(date.getUTCDate() - i);
      const key = date.toISOString().slice(0, 10);
      const row = byDate.get(key);
      rows.push({
        date: key,
        label: date.toLocaleDateString('fa-IR', { month: 'numeric', day: 'numeric' }),
        wordsAdded: row?.wordsAdded ?? 0,
        totalWordCount: row?.totalWordCount ?? 0,
      });
    }
    return rows;
  }, [result]);

  function link(path: string) {
    return { href: path, onClick: (event: MouseEvent<HTMLAnchorElement>) => onRouteClick(event, () => void navigate(path)) };
  }

  function healthPath(item: HealthItem) {
    if (item.tab === 'customs') return worldPath(worldId, 'customs', item.id, item.parentId ?? undefined);
    return worldPath(worldId, item.tab as WorldView, item.id);
  }

  if (!result || !userId) return <main className="world-workspace world-page-loading">
    <div className="world-notice">
      <h1>نمای کلی جهان</h1>
      {!userId ? <p>برای دیدن نمای کلی جهان، وارد حساب کاربری شوید.</p>
        : error ? <p role="alert">{error}</p> : <LoadingSkeleton label="در حال دریافت نمای کلی جهان…" variant="detail"/>}
      <div className="world-actions">
        {error && <button className="secondary-button" type="button"
          onClick={() => { setError(''); setAttempt(value => value + 1); }}>تلاش دوباره</button>}
        <a className="secondary-button" {...link(worldsPath)}>همهٔ جهان‌ها</a>
      </div>
    </div>
  </main>;

  const totalEntities = result.counts.places + result.counts.characters + result.counts.groups
    + result.counts.customEntities + result.counts.events;
  const relationDensity = totalEntities === 0 ? 0 : result.counts.relations / totalEntities;
  const healthItems = result.healthIssues[healthTab];
  const affected = new Set(Object.values(result.healthIssues).flat().map(item => `${item.type}:${item.id}`)).size;
  const health = totalEntities ? Math.max(0, Math.round((totalEntities - affected) / totalEntities * 100)) : 100;
  const xp = Math.floor(result.counts.words / 10) + totalEntities * 25 + result.counts.stories * 100;
  const level = Math.min(10, Math.floor(xp / 500) + 1);
  const xpProgress = level === 10 ? 100 : (xp % 500) / 5;
  const titles = ['جهان‌ساز نوآغاز', 'قصه‌پرداز', 'نگهبان لور', 'معمار جهان', 'روایت‌گر', 'استاد داستان', 'فرمانروای قلم', 'حافظ قلمرو', 'آفریننده جهان', 'استاد قلمرو'];
  const milestones = [
    { label: 'کل موجودیت‌ها', value: worldNumber(totalEntities), progress: (totalEntities % 10) * 10, hint: `هدف بعدی: ${worldNumber((Math.floor(totalEntities / 10) + 1) * 10)}`, icon: Users },
    { label: 'کلمات نوشته‌شده', value: worldNumber(result.counts.words), progress: (result.counts.words % 1000) / 10, hint: `هدف بعدی: ${worldNumber((Math.floor(result.counts.words / 1000) + 1) * 1000)} کلمه`, icon: PenLine },
    { label: 'داستان‌های فعال', value: worldNumber(result.counts.stories), progress: (result.counts.stories % 5) * 20, hint: `هدف بعدی: ${worldNumber((Math.floor(result.counts.stories / 5) + 1) * 5)}`, icon: ScrollText },
    { label: 'تراکم روابط', value: relationDensity.toLocaleString('fa-IR', { maximumFractionDigits: 2 }), progress: Math.min(100, relationDensity * 100), hint: 'هدف: ۱ رابطه برای هر موجودیت', icon: Network },
  ];
  const peak = Math.max(1, ...(heatmap?.days.map(day => day.wordsAdded) ?? []));

  return <main className="world-workspace world-cabinet afsan-ambient-bg" dir="rtl" aria-labelledby="dashboard-title">
    <div className="world-cabinet-grid">
      <WorldNavigation world={worldId} name={result.name} current="dashboard" navigate={navigate}
        customTypes={customTypes}
        counts={{
          maps: result.counts.maps,
          places: result.counts.places,
          characters: result.counts.characters,
          factions: result.counts.groups,
        }}/>
      <div className="world-cabinet-content world-overview">
        <header className="world-overview-hero afsan-glass-panel">
          <div className="world-overview-copy">
            <div className="world-overview-label"><Activity size={16}/> نمای کلی جهان</div>
            <h1 id="dashboard-title" dir="auto">{result.name}</h1>
            <div className="world-actions">
              <AiLoreDrawer world={worldId} onOpen={entity => {
                const tab = entityTypes[entity.type].tab;
                const entry = entity.type === 7 ? undefined : entity.id;
                const parent = entity.type === 7 ? entity.id : entity.parentId ?? undefined;
                void navigate(worldPath(worldId, tab, entry, parent));
              }}/>
              <a className="primary-button afsan-btn-primary" {...link(worldPath(worldId))}><BookOpen size={16}/> مدیریت جهان</a>
              <a className="secondary-button afsan-btn-secondary" {...link(worldPath(worldId, 'boards'))}><Network size={16}/> باز کردن تخته روابط</a>
            </div>
          </div>
          <div className="realm-mastery">
            <div className="realm-mastery-heading"><span><Sparkles size={16}/> استادی قلمرو</span><span>سطح {worldNumber(level)} از ۱۰</span></div>
            <strong>{titles[level - 1]}</strong>
            <div className="realm-progress" role="progressbar" aria-label="پیشرفت سطح" aria-valuemin={0} aria-valuemax={100} aria-valuenow={xpProgress}><i style={{ width: `${xpProgress}%` }}/></div>
            <div className="realm-progress-caption"><span>{worldNumber(xp)} XP</span><span>{level === 10 ? 'بالاترین سطح' : `${worldNumber(500 - xp % 500)} XP تا سطح بعد`}</span></div>
            <div className="realm-pills"><span><Flame size={15}/> استمرار: {heatmap ? `${worldNumber(heatmap.summary.currentStreakDays)} روز` : '—'}</span><span><HeartPulse size={15}/> سلامت: {worldNumber(health)}٪</span></div>
          </div>
        </header>

        <section className="world-overview-kpis" aria-label="شاخص‌های جهان">
          {milestones.map(({ label, value, progress, hint, icon: Icon }) => <article className="afsan-card" key={label}>
            <div className="realm-kpi-top"><span>{label}</span><span className="realm-kpi-icon"><Icon size={17}/></span></div>
            <strong>{value}</strong><small>{hint}</small>
            <div className="realm-progress realm-progress-small" role="progressbar" aria-label={hint} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><i style={{ width: `${progress}%` }}/></div>
          </article>)}
        </section>

        <section className="world-overview-panel afsan-card realm-heatmap" aria-labelledby="activity-title">
          <header><h2 id="activity-title"><CalendarDays size={18}/> تقویم فعالیت و استمرار</h2><span>یک سال گذشته</span></header>
          {heatmap ? <><div className="realm-heatmap-scroll"><div className="realm-heatmap-grid" dir="ltr" aria-label="فعالیت روزانه در سال گذشته">
            {heatmap.days.map(day => {
              const intensity = day.wordsAdded > 0 ? Math.max(1, Math.ceil(day.wordsAdded / peak * 4)) : day.focusMinutes > 0 ? 1 : 0;
              const date = new Date(`${day.date.slice(0, 10)}T12:00:00Z`).toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
              const label = `${date}: ${worldNumber(day.wordsAdded)} کلمه، ${worldNumber(day.focusMinutes)} دقیقه تمرکز`;
              return <span key={day.date} className={`realm-heat-cell realm-heat-${intensity}`} title={label} aria-label={label}/>;
            })}
          </div></div><div className="realm-heatmap-footer"><span>{worldNumber(heatmap.summary.activeDaysCount)} روز فعال</span><span>کمتر <i className="realm-heat-cell realm-heat-0"/><i className="realm-heat-cell realm-heat-1"/><i className="realm-heat-cell realm-heat-2"/><i className="realm-heat-cell realm-heat-3"/><i className="realm-heat-cell realm-heat-4"/> بیشتر</span></div></> : <p className="realm-muted">{heatmapError ? 'دریافت تقویم فعالیت ناموفق بود.' : 'در حال دریافت تقویم فعالیت…'}</p>}
        </section>

        <div className="world-overview-columns">
          <section className="world-overview-panel afsan-card" aria-labelledby="writing-title">
            <header><h2 id="writing-title"><PenLine size={18}/> روند نگارش</h2></header>
            <div className="world-writing-chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs><linearGradient id="realm-writing-gradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#e5b567" stopOpacity={0.55}/><stop offset="100%" stopColor="#d1963e" stopOpacity={0.02}/></linearGradient></defs>
                  <CartesianGrid stroke="var(--border)" strokeDasharray="3 3"/>
                  <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 11 }}/>
                  <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} width={36}/>
                  <Tooltip contentStyle={{ background: 'var(--panel)', border: '1px solid var(--border)' }}/>
                  <Area type="monotone" dataKey="wordsAdded" name="کلمات افزوده‌شده" stroke="var(--accent)"
                    fill="url(#realm-writing-gradient)"/>
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="world-chapter-status" aria-label="وضعیت فصل‌ها">
              {result.writingTrend.chapterStatuses.map(item =>
                <span key={item.status} data-status={item.status}><i/>{statusLabels[item.status] ?? item.status}: {worldNumber(item.count)}</span>)}
            </div>
          </section>

          <section className="world-overview-panel afsan-card" aria-labelledby="health-title">
            <header><h2 id="health-title"><HeartPulse size={18}/> سلامت جهان</h2></header>
            <div className="realm-health-progress"><span>پیشرفت سلامت جهان</span><strong>{worldNumber(health)}٪</strong></div>
            <div className="realm-progress realm-progress-small" role="progressbar" aria-label="سلامت جهان" aria-valuemin={0} aria-valuemax={100} aria-valuenow={health}><i style={{ width: `${health}%` }}/></div>
            <p className="realm-health-hint">بر اساس موجودیت‌های دارای موارد نیازمند رسیدگی</p>
            <div className="world-health-tabs" role="tablist" aria-label="بررسی سلامت">
              {healthTabs.map(([key, label]) => <button key={key} type="button" className={`secondary-button ${healthTab === key ? 'afsan-nav-active' : 'afsan-btn-secondary'}`}
                role="tab" aria-selected={healthTab === key} onClick={() => setHealthTab(key)}>
                {label} ({worldNumber(result.healthIssues[key].length)})
              </button>)}
            </div>
            {healthItems.length ? <ul className="world-health-list">
              {healthItems.map(item => <li key={item.type + ':' + item.id}>
                <a className="afsan-row" {...link(healthPath(item))}>
                  <LoreAvatar name={item.name} url={item.avatarUrl}/>
                  <span className="realm-quest-name"><bdi>{item.name}</bdi></span><span className="realm-reward">+۱۵ XP</span>
                  <ArrowLeft size={14}/>
                </a>
              </li>)}
            </ul> : <p className="world-notice">موردی در این دسته نیست.</p>}
          </section>

          <section className="world-overview-panel afsan-card world-overview-links" aria-labelledby="connections-title">
            <header><h2 id="connections-title"><Link2 size={19}/> پیوندهای جهان</h2></header>
            <div className="world-link-stats">
              <a {...link(worldPath(worldId, 'boards'))}><Network size={17}/><span>روابط ثبت‌شده</span>
                <strong>{worldNumber(result.counts.relations)}</strong></a>
              <a {...link(worldPath(worldId, 'stories'))}><PenLine size={17}/><span>فصل‌ها</span>
                <strong>{worldNumber(result.counts.chapters)}</strong></a>
            </div>
          </section>
        </div>
      </div>
    </div>
  </main>;
}
