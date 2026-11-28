import LoadingSkeleton from './LoadingSkeleton';
import { Bookmark, ChevronDown, Pencil, RefreshCw, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { aiError, loreAi } from './aiLore';
import type { AiProviderId } from './aiProviders';
import type { ChapterAiSummary, CharacterArcNote, StoryRecapChapter } from './timeline';

export default function ChapterSummaryPanel({ world, chapterId, chapterTitle, previousRecap, providerId, onApplied, onChanged }: {
  world: string; chapterId: string; chapterTitle: string;
  previousRecap: StoryRecapChapter[];
  providerId?: AiProviderId;
  onApplied: (logline: string) => void;
  onChanged: () => void;
}) {
  const [summary, setSummary] = useState<ChapterAiSummary | null>();
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState('');
  const [logline, setLogline] = useState('');
  const [keyBeats, setKeyBeats] = useState('');
  const [characterArcs, setCharacterArcs] = useState('');
  const [openThreads, setOpenThreads] = useState('');
  const [tone, setTone] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setMessage('');
    setEditing(false);
    setSummary(undefined);
    void loreAi.getChapterAiSummary(world, chapterId, controller.signal).then(row => {
      if (controller.signal.aborted) return;
      setSummary(row ?? null);
      hydrate(row ?? null);
    }).catch(error => {
      if (controller.signal.aborted) return;
      setSummary(null);
      setMessage(aiError(error));
    }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [world, chapterId]);

  function hydrate(row: ChapterAiSummary | null | undefined) {
    setLogline(row?.logline ?? '');
    setKeyBeats((row?.keyBeats ?? []).join('\n'));
    setCharacterArcs((row?.characterArcs ?? []).map(arc => `${arc.name}: ${arc.change}`).join('\n'));
    setOpenThreads((row?.openThreads ?? []).join('\n'));
    setTone(row?.toneAndPacing ?? '');
  }

  function parseArcs(text: string): CharacterArcNote[] {
    return text.split('\n').map(line => line.trim()).filter(Boolean).map(line => {
      const split = line.indexOf(':');
      if (split < 0) return { name: line, change: '—' };
      return { name: line.slice(0, split).trim(), change: line.slice(split + 1).trim() || '—' };
    }).filter(arc => arc.name);
  }

  async function generate() {
    setBusy(true);
    setMessage('');
    setEditing(false);
    try {
      const row = await loreAi.generateChapterAiSummary(world, chapterId, providerId);
      setSummary(row);
      hydrate(row);
      onChanged();
    } catch (error) {
      setMessage(aiError(error));
    } finally {
      setBusy(false);
    }
  }

  async function save(syncToChapterSummary = false) {
    if (!summary || saving) return;
    setSaving(true);
    setMessage('');
    try {
      const row = await loreAi.updateChapterAiSummary(world, chapterId, {
        logline: logline.trim(),
        keyBeats: keyBeats.split('\n').map(line => line.trim()).filter(Boolean),
        characterArcs: parseArcs(characterArcs),
        openThreads: openThreads.split('\n').map(line => line.trim()).filter(Boolean),
        toneAndPacing: tone.trim() || null,
        version: summary.version,
        syncToChapterSummary,
      });
      setSummary(row);
      hydrate(row);
      setEditing(false);
      if (syncToChapterSummary) onApplied(row.logline);
      onChanged();
    } catch (error) {
      setMessage(aiError(error));
    } finally {
      setSaving(false);
    }
  }

  function cancelEdit() {
    hydrate(summary);
    setEditing(false);
    setMessage('');
  }

  const prior = previousRecap.filter(item => item.chapterId !== chapterId);
  const beats = summary?.keyBeats ?? [];
  const arcs = summary?.characterArcs ?? [];
  const threads = summary?.openThreads ?? [];
  const toneText = summary?.toneAndPacing?.trim();

  return <div className={'story-summary-panel' + (editing ? ' is-editing' : '')}>
    {message && <p role="alert" className="story-summary-feedback">{message}</p>}
    {busy && summary === undefined && <LoadingSkeleton label="در حال بارگذاری خلاصه…" variant="detail"/>}
    {!busy && summary == null && <div className="story-summary-empty">
      <p>برای «{chapterTitle}» هنوز خلاصهٔ هوشمندی ساخته نشده است.</p>
      <button type="button" className="primary-button" disabled={busy} onClick={() => void generate()}>
        <Sparkles size={15}/> ساخت خلاصه هوشمند فصل
      </button>
    </div>}

    {summary && !editing && <div className="story-summary-read">
      <header className="story-summary-panel-header">
        <div className="story-summary-heading">
          <h3>خلاصه هوشمند فصل</h3>
          {summary.isStale && <span className="story-stale-badge">نیاز به بروزرسانی</span>}
        </div>
        <div className="story-summary-header-actions">
          <button type="button" className="story-summary-text-action" disabled={busy || saving}
            onClick={() => setEditing(true)}>
            <Pencil size={13}/> ویرایش
          </button>
          <button type="button" className="story-summary-text-action" disabled={busy || saving}
            onClick={() => void generate()}>
            <RefreshCw size={13}/> تولید دوباره
          </button>
        </div>
      </header>

      <section className="story-summary-section" aria-label="خط داستان">
        <h4>خط داستان</h4>
        <blockquote className="story-summary-logline" dir="auto">
          {summary.logline || 'خط داستانی ثبت نشده است.'}
        </blockquote>
      </section>

      <section className="story-summary-section" aria-label="نقاط کلیدی">
        <h4>نقاط کلیدی</h4>
        {!beats.length ? <p className="story-summary-empty-note">نقطهٔ کلیدی ثبت نشده است.</p> :
          <ul className="story-summary-beats">
            {beats.map((beat, index) => <li key={index} dir="auto">{beat}</li>)}
          </ul>}
      </section>

      <section className="story-summary-section" aria-label="تغییرات شخصیت‌ها">
        <h4>تغییرات شخصیت‌ها</h4>
        {!arcs.length ? <p className="story-summary-empty-note">تغییر شخصیتی ثبت نشده است.</p> :
          <ul className="story-summary-arcs">
            {arcs.map((arc, index) => <li key={index} dir="auto">
              <strong>{arc.name}</strong>
              <span>{arc.change}</span>
            </li>)}
          </ul>}
      </section>

      <section className="story-summary-section" aria-label="سرنخ‌های باز">
        <h4>سرنخ‌های باز</h4>
        {!threads.length ? <p className="story-summary-empty-note">سرنخ بازی ثبت نشده است.</p> :
          <ul className="story-summary-threads">
            {threads.map((thread, index) => <li key={index} dir="auto">
              <Bookmark size={13} aria-hidden="true"/>
              <span>{thread}</span>
            </li>)}
          </ul>}
      </section>

      <section className="story-summary-section" aria-label="ریتم و لحن">
        <h4>ریتم و لحن</h4>
        {toneText
          ? <div className="story-summary-tone-row"><span className="story-summary-tone-pill" dir="auto">{toneText}</span></div>
          : <p className="story-summary-empty-note">لحن ثبت نشده است.</p>}
      </section>

      <button type="button" className="secondary-button story-summary-apply" disabled={saving || !summary.logline.trim()}
        onClick={() => void save(true)}>
        اعمال در خلاصه فصل
      </button>
    </div>}

    {summary && editing && <div className="story-summary-edit">
      <header className="story-summary-panel-header">
        <h3>ویرایش خلاصه</h3>
        {summary.isStale && <span className="story-stale-badge">نیاز به بروزرسانی</span>}
      </header>
      <label className="story-summary-edit-field">خط داستان
        <textarea dir="auto" rows={2} maxLength={500} value={logline} disabled={saving}
          onChange={event => setLogline(event.target.value)}/>
      </label>
      <label className="story-summary-edit-field">نقاط کلیدی
        <textarea dir="auto" rows={3} value={keyBeats} disabled={saving}
          onChange={event => setKeyBeats(event.target.value)}
          placeholder="هر نقطه در یک خط"/>
      </label>
      <label className="story-summary-edit-field">تغییرات شخصیت‌ها
        <textarea dir="auto" rows={3} value={characterArcs} disabled={saving}
          onChange={event => setCharacterArcs(event.target.value)}
          placeholder="نام: تغییر"/>
      </label>
      <label className="story-summary-edit-field">سرنخ‌های باز
        <textarea dir="auto" rows={3} value={openThreads} disabled={saving}
          onChange={event => setOpenThreads(event.target.value)}
          placeholder="هر سرنخ در یک خط"/>
      </label>
      <label className="story-summary-edit-field">ریتم و لحن
        <textarea dir="auto" rows={2} maxLength={300} value={tone} disabled={saving}
          onChange={event => setTone(event.target.value)}/>
      </label>
      <div className="story-summary-edit-bar">
        <button type="button" className="secondary-button" disabled={saving} onClick={cancelEdit}>انصراف</button>
        <button type="button" className="primary-button" disabled={saving || !logline.trim()}
          onClick={() => void save(false)}>ذخیره ویرایش</button>
      </div>
    </div>}

    <details className="story-recap-accordion">
      <summary><ChevronDown size={14}/> مرور فصل‌های قبل</summary>
      {!prior.length ? <p className="world-notice">فصل قبلی برای مرور وجود ندارد.</p> :
        <ul className="story-recap-list">
          {prior.map(item => <li key={item.chapterId}>
            <strong dir="auto">{item.title}</strong>
            {item.isStale && <span className="story-stale-badge">کهنه</span>}
            <p dir="auto">{item.logline || 'بدون خط داستان ذخیره‌شده.'}</p>
            {!!item.keyBeats?.length && <details>
              <summary>نقاط کلیدی</summary>
              <ul>{item.keyBeats.map((beat, index) => <li key={index} dir="auto">{beat}</li>)}</ul>
            </details>}
          </li>)}
        </ul>}
    </details>
  </div>;
}
