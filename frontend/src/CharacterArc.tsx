import { ChevronDown, GitBranch, Milestone, Trash2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useActionDialog } from './ActionDialog';
import './characterArc.css';

export const arcTypes = [
  { value: 'Positive', label: 'مثبت', hint: 'از دروغ عبور می‌کند و حقیقت را می‌پذیرد.' },
  { value: 'Negative', label: 'منفی', hint: 'به دروغ چنگ می‌زند و حقیقت را رد می‌کند.' },
  { value: 'Flat', label: 'ثابت', hint: 'حقیقت را می‌داند و با آن جهان را تغییر می‌دهد.' },
] as const;

export const flaw = [
  ['ghost', 'زخم گذشته', 'زخم یا رویداد شکل‌دهندهٔ گذشته که نگاه او را به جهان ساخته است.'],
  ['lie', 'دروغ', 'باور نادرستی دربارهٔ خود یا جهان که از زخم گذشته سرچشمه می‌گیرد.'],
  ['want', 'خواسته', 'هدف ملموس بیرونی که به انگیزهٔ دروغ دنبال می‌کند.'],
] as const;

export const resolution = [
  ['truth', 'حقیقت', 'واقعیت عمیق‌تری که سرانجام باید با آن روبه‌رو شود.'],
  ['need', 'نیاز', 'آنچه در درون خود برای التیام، رشد یا آرامش به آن نیاز دارد.'],
] as const;

export const milestones = [
  ['startingState', 'وضعیت آغازین', 'در آغاز داستان چه کسی است؟'],
  ['turningPoint', 'نقطهٔ عطف', 'چه اتفاقی باور نادرست او را به چالش می‌کشد؟'],
  ['climaxChoice', 'انتخاب در اوج', 'در لحظهٔ تعیین‌کننده میان دروغ و حقیقت چه انتخابی می‌کند؟'],
  ['endingState', 'وضعیت پایانی', 'در پایان داستان به چه کسی تبدیل می‌شود؟'],
] as const;

type ArcType = typeof arcTypes[number]['value'];
type ArcField = (typeof flaw | typeof resolution | typeof milestones)[number][0];
export type CharacterArcValue = { arcType: ArcType | null } & Partial<Record<ArcField, string | null>>;

type ArcValue = CharacterArcValue | null;

type Props = {
  name?: string;
  value: ArcValue;
  disabled?: boolean;
  staged?: boolean;
  onSave: (value: ArcValue) => void | Promise<void>;
  onDraftChange?: (dirty: boolean) => void;
};

const coreFields = [...flaw, ...resolution];
export const pillarCount = (value: ArcValue) => coreFields.filter(([key]) => value?.[key]?.trim()).length;
const progressText = (count: number) => count.toLocaleString('fa-IR') + ' از ۵ رکن اصلی';

export default function CharacterArc({ name, value, disabled, ...editor }: Props) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const type = arcTypes.find(item => item.value === value?.arcType);
  return <section className="arc-launcher" aria-label="قوس شخصیت">
    <span className="arc-emblem"><GitBranch size={21} aria-hidden="true"/></span>
    <div className="arc-launcher-copy">
      <h4>قوس شخصیت</h4>
      <p>{value ? [type?.label, progressText(pillarCount(value))].filter(Boolean).join(' · ')
        : 'مسیر تغییر شخصیت را بنویسید.'}</p>
    </div>
    <button ref={trigger} type="button" className="secondary-button" aria-haspopup="dialog" disabled={disabled && !host}
      onClick={event => setHost(event.currentTarget.closest<HTMLElement>('.studio'))}>
      {value ? 'ویرایش قوس' : 'آغاز قوس'}
    </button>
    {host && createPortal(<ArcDialog {...editor} name={name} value={value} onClose={() => {
      setHost(null);
      trigger.current?.focus();
    }}/>, host)}
  </section>;
}

function ArcDialog({ name, value, staged, onSave, onDraftChange, onClose }: Props & { onClose: () => void }) {
  const id = useId();
  const ask = useActionDialog();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const saveDraft = useRef(onSave);
  const reportDirty = useRef(onDraftChange);
  const [draft, setDraft] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const changed = draft !== value;
  const completed = pillarCount(draft);

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    closeButton.current?.focus();
  }, []);

  function change(next: ArcValue) {
    setDraft(next);
    setError('');
    reportDirty.current?.(next !== value);
  }

  function close(restoreDirty = true) {
    dialog.current?.close();
    if (restoreDirty) reportDirty.current?.(false);
    onClose();
  }

  async function cancel() {
    if (busy) return;
    if (changed && !await ask({
      title: 'کنار گذاشتن تغییرات قوس',
      message: 'نوشته‌های این نوبت کنار گذاشته می‌شوند.',
      actionLabel: 'کنار گذاشتن تغییرات',
    })) return;
    close();
  }

  async function save() {
    setBusy(true);
    setError('');
    try {
      await saveDraft.current(draft);
      close(!staged);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'ذخیرهٔ قوس ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    if (await ask({
      title: 'پاک کردن قوس شخصیت',
      message: 'با ذخیره، نوع قوس و نوشته‌های آن پاک می‌شوند.',
      actionLabel: 'پاک کردن قوس',
      destructive: true,
    })) change(null);
  }

  function field([key, label, guide]: readonly [ArcField, string, string]) {
    const hint = key === 'truth' && draft?.arcType === 'Negative'
      ? 'واقعیت عمیق‌تری که با آن روبه‌رو می‌شود و سرانجام آن را رد می‌کند.'
      : guide;
    const inputId = id + '-' + key;
    const text = draft?.[key] ?? '';
    return <li key={key}>
      <label htmlFor={inputId}>{label}</label>
      <small id={inputId + '-hint'}>{hint}</small>
      <div className="arc-grow">
        <span aria-hidden="true" dir="auto">{text + ' '}</span>
        <textarea id={inputId} aria-describedby={inputId + '-hint'} dir="auto" rows={2}
          disabled={busy} value={text}
          onChange={event => change({ arcType: null, ...draft, [key]: event.target.value || null })}/>
      </div>
    </li>;
  }

  return <dialog ref={dialog} className="arc-dialog" aria-labelledby={id}
    onChange={event => event.stopPropagation()}
    onCancel={event => { event.preventDefault(); void cancel(); }}>
    <header className="arc-dialog-header">
      <span className="arc-emblem"><GitBranch size={24} aria-hidden="true"/></span>
      <div className="arc-dialog-title">
        <h2 id={id}>قوس شخصیت</h2>
        {name && <p><bdi>{name}</bdi></p>}
      </div>
      <button ref={closeButton} className="icon-button arc-close" type="button" disabled={busy}
        aria-label="بستن قوس شخصیت" onClick={() => void cancel()}><X size={19} aria-hidden="true"/></button>
    </header>

    <div className="arc-dialog-scroll">
      <fieldset className="arc-types" disabled={busy}>
        <legend>{draft ? 'نوع قوس' : 'برای آغاز، نوع قوس را انتخاب کنید.'}</legend>
        {arcTypes.map(type => <label key={type.value} data-arc={type.value}>
          <input type="radio" name={id + '-type'} checked={draft?.arcType === type.value}
            onChange={() => change({ ...draft, arcType: type.value })}/>
          <span><strong>{type.label}</strong><small>{type.hint}</small></span>
        </label>)}
      </fieldset>

      {!draft && value && <p className="arc-clear-note" role="status">با ذخیره، قوس فعلی پاک می‌شود.</p>}
      {draft && <>
        <div className="arc-core-header">
          <h3>ارکان اصلی</h3>
          <div className="arc-progress">
            <meter min={0} max={5} value={completed} aria-label={progressText(completed)}/>
            <small>{progressText(completed)}</small>
          </div>
        </div>
        <div className="arc-pillars">
          <section><h4>نقص و انگیزه</h4><ol>{flaw.map(field)}</ol></section>
          <section><h4>رویارویی و رشد</h4><ol>{resolution.map(field)}</ol></section>
        </div>
        <details className="arc-milestones">
          <summary><span><Milestone size={17} aria-hidden="true"/> نقاط عطف قوس</span>
            <ChevronDown size={17} aria-hidden="true"/></summary>
          <ol>{milestones.map(field)}</ol>
        </details>
      </>}
    </div>

    <footer className="arc-dialog-footer">
      {error && <p className="arc-error" role="alert">{error}</p>}
      {draft && <button type="button" className="secondary-button arc-clear" disabled={busy}
        onClick={() => void clear()}><Trash2 size={15} aria-hidden="true"/> پاک کردن قوس</button>}
      <div className="arc-dialog-actions">
        <button type="button" className="secondary-button" disabled={busy} onClick={() => void cancel()}>لغو</button>
        <button type="button" className="primary-button" disabled={busy || !changed} onClick={() => void save()}>
          {busy ? 'در حال ذخیره…' : staged ? 'افزودن به پیش‌نویس شخصیت' : 'ذخیرهٔ قوس'}
        </button>
      </div>
    </footer>
  </dialog>;
}
