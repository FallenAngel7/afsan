import { ImagePlus, Palette, RefreshCw, Sparkles, Trash2, Wand2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { api } from './account';
import { useActionDialog } from './ActionDialog';
import AiProviderPill from './AiProviderPill';
import { aiError } from './aiLore';
import type { AiProviderId } from './aiProviders';
import AuthImage from './AuthImage';
import AvatarCropper from './AvatarCropper';
import {
  avatarStudio, avatarStyles, chipFields, emptyChips, saveWorldArtStyle, type AvatarChips, type AvatarHistoryItem,
} from './avatarStudio';
import type { World } from './worlds';
import './avatarStudio.css';

type Step = 1 | 2 | 3;

/** Button that opens the Avatar Studio for one character. Rendered next to the avatar or on a roster card. */
export function AvatarStudioLauncher({ world, characterId, name, onChanged, compact, className, children }: {
  world: string; characterId: string; name: string; onChanged: (change: AvatarChange) => void; compact?: boolean;
  /** Custom trigger styling and content, e.g. a clickable portrait. */
  className?: string; children?: ReactNode;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const custom = children !== undefined;
  return <>
    <button ref={trigger} type="button" aria-haspopup="dialog"
      className={className ?? (compact ? 'icon-button avatar-studio-launch' : 'secondary-button avatar-studio-launch')}
      aria-label={compact || custom ? 'استودیوی تصویر ' + name : undefined}
      title={compact || custom ? 'استودیوی تصویر' : undefined}
      onClick={event => setHost(event.currentTarget.closest<HTMLElement>('.studio'))}>
      {custom ? children : <><Wand2 size={15} aria-hidden="true"/>{!compact && ' استودیوی تصویر'}</>}
    </button>
    {host && createPortal(<AvatarStudioModal world={world} characterId={characterId} name={name}
      onChanged={onChanged}
      onClose={() => { setHost(null); trigger.current?.focus(); }}/>, host)}
  </>;
}

export type AvatarChange = { avatarUrl: string; version: string };

export default function AvatarStudioModal(props: {
  world: string; characterId: string; name: string; onClose: () => void; onChanged: (change: AvatarChange) => void;
}) {
  return <AvatarStudio {...props} inline={false}/>;
}

/** The studio rendered inside a page (e.g. the character sheet) instead of a modal dialog. */
export function AvatarStudioPanel(props: {
  world: string; characterId: string; name: string;
  /** Latest character version known by the page; keeps activation in step with form saves. */
  version?: string;
  onChanged: (change: AvatarChange) => void;
  onHistory?: (count: number) => void;
}) {
  return <AvatarStudio {...props} inline/>;
}

function AvatarStudio({ world, characterId, name, onClose, onChanged, inline, version: knownVersion, onHistory }: {
  world: string; characterId: string; name: string; onClose?: () => void; onChanged: (change: AvatarChange) => void;
  inline: boolean; version?: string; onHistory?: (count: number) => void;
}) {
  const id = useId();
  const ask = useActionDialog();
  const dialog = useRef<HTMLDialogElement>(null);
  const exportCrop = useRef<(() => Promise<Blob>) | null>(null);
  const [step, setStep] = useState<Step>(1);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [providerId, setProviderId] = useState<AiProviderId | undefined>();
  const [chips, setChips] = useState<AvatarChips>(emptyChips);
  const [tweak, setTweak] = useState('');
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState<string>('hand_painted_fantasy');
  const [styleTouched, setStyleTouched] = useState(false);
  const [saveDefault, setSaveDefault] = useState(false);
  const [worldInfo, setWorldInfo] = useState<World>();
  const [version, setVersion] = useState('');
  const [history, setHistory] = useState<AvatarHistoryItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [generated, setGenerated] = useState(0);
  const selected = history.find(item => item.id === selectedId);
  const hasChips = Object.values(chips).some(value => value.trim());
  const reportHistory = useRef(onHistory);
  reportHistory.current = onHistory;

  useEffect(() => { if (knownVersion) setVersion(knownVersion); }, [knownVersion]);
  useEffect(() => { reportHistory.current?.(history.length); }, [history.length]);

  useEffect(() => {
    if (!inline && dialog.current && !dialog.current.open) dialog.current.showModal();
    const controller = new AbortController();
    void Promise.all([
      avatarStudio.history(world, characterId, controller.signal),
      api<{ version: string }>(`/worlds/${world}/characters/${characterId}`, { signal: controller.signal }),
      api<World[]>('/worlds', { signal: controller.signal }),
    ]).then(([rows, character, worlds]) => {
      if (controller.signal.aborted) return;
      setHistory(rows);
      setSelectedId(rows.find(item => item.isActive)?.id ?? rows[0]?.id);
      setVersion(character.version);
      const current = worlds.find(item => item.id === world);
      setWorldInfo(current);
      if (current?.defaultArtStyle) setStyle(current.defaultArtStyle);
    }).catch(error => {
      if (!controller.signal.aborted) setMessage(aiError(error));
    });
    return () => controller.abort();
  }, [world, characterId, inline]);

  async function close() {
    if (busy) return;
    if (prompt.trim() && !generated && !await ask({
      title: 'کنار گذاشتن پرامپت',
      message: 'پرامپت و ویژگی‌های این نوبت ذخیره نشده‌اند و کنار گذاشته می‌شوند.',
      actionLabel: 'کنار گذاشتن',
    })) return;
    dialog.current?.close();
    onClose?.();
  }

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try { await task(); } catch (error) { setMessage(aiError(error)); } finally { setBusy(false); }
  }

  const draft = (instruction?: string) => run(async () => {
    const result = await avatarStudio.draftPrompt(world, characterId, {
      providerId,
      refinementInstruction: instruction?.trim() || undefined,
      currentChips: hasChips ? chips : undefined,
    });
    setPrompt(result.prompt);
    setChips(result.chips);
    setTweak('');
    if (!styleTouched && result.defaultArtStyle) setStyle(result.defaultArtStyle);
  });

  const generate = () => run(async () => {
    if (saveDefault && worldInfo && worldInfo.defaultArtStyle !== style) {
      setWorldInfo(await saveWorldArtStyle(worldInfo, style));
    }
    const { avatar } = await avatarStudio.generate(world, characterId, { providerId, prompt: prompt.trim(), style });
    setHistory(rows => [avatar, ...rows]);
    setSelectedId(avatar.id);
    setGenerated(count => count + 1);
    setStep(3);
  });

  const activate = (item: AvatarHistoryItem) => run(async () => {
    const result = await avatarStudio.activate(world, characterId, item.id, version);
    setVersion(result.version);
    setHistory(rows => rows.map(row => ({ ...row, isActive: row.id === item.id })));
    onChanged(result);
  });

  const applyCropped = () => run(async () => {
    if (!selected || !exportCrop.current) return;
    const blob = await exportCrop.current();
    const { avatar } = await avatarStudio.uploadCropped(world, characterId, blob, selected.style, selected.label ?? undefined);
    const result = await avatarStudio.activate(world, characterId, avatar.id, version);
    setVersion(result.version);
    setHistory(rows => [{ ...avatar, isActive: true }, ...rows.map(row => ({ ...row, isActive: false }))]);
    setSelectedId(avatar.id);
    onChanged(result);
  });

  const uploadFile = (file: File) => run(async () => {
    const body = new FormData();
    body.append('image', file);
    const result = await api<AvatarChange>(`/worlds/${world}/entities/2/${characterId}/avatar`, {
      method: 'POST', headers: { 'If-Match': version }, body,
    });
    setVersion(result.version);
    const rows = await avatarStudio.history(world, characterId);
    setHistory(rows);
    setSelectedId(rows.find(item => item.isActive)?.id ?? rows[0]?.id);
    onChanged(result);
  });

  async function remove(item: AvatarHistoryItem) {
    if (!await ask({
      title: 'حذف تصویر از آلبوم',
      message: 'این تصویر برای همیشه از آلبوم شخصیت حذف می‌شود.',
      actionLabel: 'حذف تصویر',
      destructive: true,
    })) return;
    await run(async () => {
      await avatarStudio.remove(world, characterId, item.id);
      setHistory(rows => rows.filter(row => row.id !== item.id));
      if (selectedId === item.id) setSelectedId(undefined);
    });
  }

  const content = <>
    <header className="avatar-studio-header">
      <span className="arc-emblem"><Palette size={22} aria-hidden="true"/></span>
      <div className="arc-dialog-title">
        {inline ? <h4 id={id}>استودیوی تصویر شخصیت</h4> : <h2 id={id}>استودیوی تصویر شخصیت</h2>}
        <p><bdi>{name}</bdi></p>
      </div>
      {inline && <label className="secondary-button avatar-upload"><ImagePlus size={15} aria-hidden="true"/> بارگذاری تصویر
        <input type="file" accept="image/png,image/jpeg" disabled={busy || !version} onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void uploadFile(file);
        }}/>
      </label>}
      <AiProviderPill compact value={providerId} onChange={setProviderId}/>
      {!inline && <button type="button" className="icon-button" aria-label="بستن استودیوی تصویر" disabled={busy}
        onClick={() => void close()}><X size={19} aria-hidden="true"/></button>}
    </header>

    <div className="story-art-steps" role="tablist" aria-label="مراحل ساخت تصویر">
      <button type="button" role="tab" aria-selected={step === 1} onClick={() => setStep(1)}>۱. پرامپت</button>
      <button type="button" role="tab" aria-selected={step === 2} onClick={() => setStep(2)}>۲. سبک</button>
      <button type="button" role="tab" aria-selected={step === 3} onClick={() => setStep(3)}>۳. تولید و برش</button>
    </div>

    <div className="avatar-studio-body">
      {step === 1 && <section className="story-art-panel">
        <button type="button" className="primary-button" disabled={busy} onClick={() => void draft()}>
          <Sparkles size={15} aria-hidden="true"/> تولید پرامپت از اطلاعات شخصیت
        </button>
        {busy && <p role="status">در حال نوشتن پرامپت…</p>}
        <div className="avatar-chips">
          {chipFields.map(field => <label key={field.key}>{field.label}
            <input dir="auto" maxLength={200} value={chips[field.key]} disabled={busy}
              onChange={event => setChips(current => ({ ...current, [field.key]: event.target.value }))}/>
          </label>)}
        </div>
        <label>تغییر سریع
          <div className="avatar-tweak">
            <input dir="auto" maxLength={300} value={tweak} disabled={busy}
              placeholder="مثلاً: پیرترش کن و زخم اضافه کن"
              onChange={event => setTweak(event.target.value)}
              onKeyDown={event => { if (event.key === 'Enter' && tweak.trim() && !busy) void draft(tweak); }}/>
            <button type="button" className="secondary-button" disabled={busy || (!tweak.trim() && !hasChips)}
              onClick={() => void draft(tweak)}><RefreshCw size={14} aria-hidden="true"/> به‌روزرسانی پرامپت</button>
          </div>
        </label>
        <label>پرامپت نهایی
          <textarea dir="ltr" rows={6} maxLength={2000} value={prompt} onChange={event => setPrompt(event.target.value)}/>
        </label>
      </section>}

      {step === 2 && <section className="story-art-panel">
        <fieldset>
          <legend>سبک هنری</legend>
          <div className="story-art-styles">
            {avatarStyles.map(item => <button key={item.id} type="button" className="story-art-style"
              aria-pressed={style === item.id} onClick={() => { setStyle(item.id); setStyleTouched(true); }}>
              <strong>{item.label}</strong>
              <span>{item.blurb}</span>
              {worldInfo?.defaultArtStyle === item.id && <small>سبک پیش‌فرض جهان</small>}
            </button>)}
          </div>
        </fieldset>
        <label className="avatar-default-toggle">
          <input type="checkbox" checked={saveDefault} disabled={!worldInfo}
            onChange={event => setSaveDefault(event.target.checked)}/>
          ذخیره به عنوان سبک پیش‌فرض جهان
        </label>
      </section>}

      {step === 3 && <section className="story-art-panel">
        <button type="button" className="primary-button" disabled={busy || prompt.trim().length < 11}
          onClick={() => void generate()}>
          <Sparkles size={15} aria-hidden="true"/> {generated ? 'تولید دوباره' : 'تولید تصویر'}
        </button>
        {prompt.trim().length < 11 && <small>ابتدا در مرحلهٔ اول پرامپت را بنویسید.</small>}
        {busy && <div className="story-art-shimmer" aria-busy="true">در حال کار روی تصویر…</div>}
        {selected && <div className="avatar-crop-area">
          <AvatarCropper src={selected.url} exportRef={exportCrop}/>
          <div className="avatar-crop-actions">
            <button type="button" className="primary-button" disabled={busy} onClick={() => void applyCropped()}>
              برش و تنظیم به عنوان تصویر شخصیت
            </button>
            <button type="button" className="secondary-button" disabled={busy || selected.isActive}
              onClick={() => void activate(selected)}>
              {selected.isActive ? 'تصویر فعال فعلی' : 'تنظیم بدون برش'}
            </button>
          </div>
        </div>}
        {!!history.length && <div className="story-art-gallery">
          <h5>آلبوم شخصیت</h5>
          <ul>
            {history.map(item => <li key={item.id}>
              <button type="button" aria-pressed={item.id === selectedId} aria-label={item.label || 'تصویر آلبوم'}
                onClick={() => setSelectedId(item.id)}>
                <AuthImage src={item.url} alt=""/>
                {item.isActive && <span>فعال</span>}
              </button>
              <button type="button" className="icon-button" aria-label="حذف تصویر" disabled={busy || item.isActive}
                onClick={() => void remove(item)}><Trash2 size={13} aria-hidden="true"/></button>
            </li>)}
          </ul>
        </div>}
      </section>}
    </div>

    <footer className="avatar-studio-footer">
      {message && <p className="arc-error" role="alert">{message}</p>}
      <div className="arc-dialog-actions">
        {step > 1 && <button type="button" className="secondary-button" disabled={busy}
          onClick={() => setStep(current => (current - 1) as Step)}>مرحلهٔ قبل</button>}
        {step < 3 && <button type="button" className="primary-button" disabled={busy || (step === 1 && !prompt.trim())}
          onClick={() => setStep(current => (current + 1) as Step)}>مرحلهٔ بعد</button>}
        {step === 3 && !inline && <button type="button" className="secondary-button" disabled={busy}
          onClick={() => void close()}>بستن</button>}
      </div>
    </footer>
  </>;

  if (inline) return <section className="avatar-studio avatar-studio-inline" aria-labelledby={id}
    onChange={event => event.stopPropagation()}>{content}</section>;
  return <dialog ref={dialog} className="avatar-studio" aria-labelledby={id}
    onChange={event => event.stopPropagation()}
    onCancel={event => { event.preventDefault(); void close(); }}>{content}</dialog>;
}
