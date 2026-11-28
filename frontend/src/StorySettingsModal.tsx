import { Trash2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useActionDialog } from './ActionDialog';
import { deleteStory, storyStatuses, updateStory, type StorySummary } from './timeline';

export default function StorySettingsModal({ world, story, close, saved, deleted }: {
  world: string; story: StorySummary; close: () => void;
  saved: (next: StorySummary) => void; deleted: () => void;
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const ask = useActionDialog();
  const [title, setTitle] = useState(story.title);
  const [synopsis, setSynopsis] = useState(story.synopsis ?? '');
  const [coverUrl, setCoverUrl] = useState(story.coverUrl ?? '');
  const [status, setStatus] = useState(story.status);
  const [version, setVersion] = useState(story.version);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  async function dismiss() {
    if (busy) return;
    if (dirty && !await ask({
      title: 'کنار گذاشتن تغییرات',
      message: 'تغییرات ذخیره‌نشدهٔ تنظیمات داستان کنار گذاشته شوند؟',
      actionLabel: 'کنار گذاشتن',
    })) return;
    dialog.current?.close();
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !title.trim()) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await updateStory(world, story.id, {
        title: title.trim(), synopsis: synopsis.trim() || null, coverUrl: coverUrl.trim() || null,
        status, version,
      });
      setVersion(result.version);
      setDirty(false);
      saved({
        ...story, title: title.trim(), synopsis: synopsis.trim() || null,
        coverUrl: coverUrl.trim() || null, status, version: result.version,
      });
      dialog.current?.close();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'ذخیرهٔ داستان ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy || !await ask({
      title: 'حذف داستان',
      message: `داستان «${story.title}» و همهٔ فصل‌هایش حذف می‌شوند.`,
      actionLabel: 'حذف داستان',
    })) return;
    setBusy(true);
    setMessage('');
    try {
      await deleteStory(world, story.id, version);
      deleted();
      dialog.current?.close();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'حذف داستان ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="action-dialog publication-dialog" dir="rtl" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); void dismiss(); }} onClose={close}>
    <form onSubmit={event => void save(event)}>
      <header>
        <h2 id={titleId}>تنظیمات داستان</h2>
        <button type="button" className="icon-button" aria-label="بستن" disabled={busy}
          onClick={() => void dismiss()}><X size={18}/></button>
      </header>
      <div className="story-settings-fields">
        <label>عنوان
          <input dir="auto" maxLength={200} required value={title} disabled={busy}
            onChange={event => { setTitle(event.target.value); setDirty(true); }}/>
        </label>
        <label>وضعیت
          <select value={status} disabled={busy}
            onChange={event => { setStatus(event.target.value as StorySummary['status']); setDirty(true); }}>
            {Object.entries(storyStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label>خلاصه داستان
          <textarea dir="auto" rows={3} maxLength={1000} value={synopsis} disabled={busy}
            onChange={event => { setSynopsis(event.target.value); setDirty(true); }}/>
        </label>
        <label>نشانی تصویر جلد
          <input dir="ltr" maxLength={500} value={coverUrl} disabled={busy}
            onChange={event => { setCoverUrl(event.target.value); setDirty(true); }}/>
        </label>
      </div>
      {message && <p role="alert">{message}</p>}
      <footer className="story-settings-actions">
        <button type="button" className="secondary-button" disabled={busy} onClick={() => void dismiss()}>انصراف</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => void remove()}>
          <Trash2 size={14}/> حذف داستان
        </button>
        <button type="submit" className="primary-button" disabled={busy || !title.trim()}>
          {busy ? 'در حال ذخیره…' : 'ذخیره'}
        </button>
      </footer>
    </form>
  </dialog>;
}
