import { CopyPlus, Save, UserRound, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { api, authenticate, openMap, saveMap, useAccount, type SavedMap } from './account';
import { useActionDialog } from './ActionDialog';
import { useEditor } from './store';

export default function AccountPanel({ workspace = false }: { workspace?: boolean }) {
  const account = useAccount();
  const document = useEditor(state => state.document);
  const ask = useActionDialog();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [maps, setMaps] = useState<SavedMap[]>([]);
  const dirty = JSON.stringify(document) !== account.savedJson;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try { await action(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'خطا در ارتباط با سرور.'); }
    finally { setBusy(false); }
  }

  async function refresh() {
    setMaps(await api<SavedMap[]>('/maps'));
  }

  function showAccount() {
    setOpen(true);
    setMessage('');
    dialog.current?.showModal();
    if (account.user && !workspace) void run(refresh);
  }

  function saveCurrent(copy = false) {
    return run(async () => {
      await saveMap(copy);
      if (open) await refresh();
      setMessage(copy ? 'نسخهٔ تازه ذخیره شد.' : 'نقشه ذخیره شد.');
    });
  }

  async function openSavedMap(map: SavedMap) {
    if (dirty && !await ask({
      title: 'ویرایش‌های ذخیره‌نشدهٔ نقشه',
      message: 'برای باز کردن «' + map.title + '»، ویرایش‌های ذخیره‌نشدهٔ نقشهٔ جاری کنار گذاشته می‌شوند.',
      actionLabel: 'کنار گذاشتن و باز کردن نقشه',
    })) return;
    await run(async () => {
      await openMap(map.id);
      setMessage('نقشه باز شد.');
    });
  }

  async function deleteSavedMap(map: SavedMap) {
    if (!await ask({
      title: 'حذف نقشه',
      message: 'نقشهٔ «' + map.title + '»، نگاره‌ها و پیوندهای آن حذف می‌شوند. یادداشت‌های مکان‌ها در دفتر جهان می‌مانند.',
      actionLabel: 'حذف نقشه',
      destructive: true,
    })) return;
    await run(async () => {
      await api('/maps/' + map.id, { method: 'DELETE', headers: { 'If-Match': map.version } });
      if (useAccount.getState().mapId === map.id)
        useAccount.setState({ mapId: null, version: null, savedJson: '' });
      await refresh();
    });
  }

  return <div className="account-area">
    {!workspace && <>
      <button className="header-button save-button" disabled={busy}
        title={dirty ? 'ذخیرهٔ نقشه' : 'نقشه ذخیره شده است'}
        onClick={() => account.user ? void saveCurrent() : showAccount()}
        aria-label={dirty ? 'ذخیرهٔ نقشه؛ ویرایش ذخیره‌نشده' : 'نقشه ذخیره شده است'}>
        <Save size={15}/><span>{busy && !open ? 'در حال ذخیره…' : 'ذخیره'}</span>
        {dirty && <i className="unsaved-dot" aria-hidden="true"/>}
      </button>
      {account.user && <button className="icon-button" title="ذخیرهٔ نسخهٔ تازه" aria-label="ذخیرهٔ نسخهٔ تازه"
        disabled={busy} onClick={() => void saveCurrent(true)}><CopyPlus size={16}/></button>}
    </>}
    <button className="icon-button" title={account.user?.displayName ?? 'حساب کاربری'}
      aria-label="حساب کاربری" aria-haspopup="dialog" onClick={showAccount}><UserRound size={17}/></button>
    <dialog ref={dialog} className="account-panel" aria-label="حساب و نقشه‌ها" onClose={() => setOpen(false)}>
      <button className="icon-button close-panel" aria-label="بستن حساب" onClick={() => dialog.current?.close()}><X size={17}/></button>
      {!account.user ? <form onSubmit={event => {
        event.preventDefault();
        void run(async () => {
          await authenticate(mode, email, password, name);
          setPassword('');
          if (!workspace) await refresh();
          setMessage('خوش آمدید؛ نقشهٔ جاری آمادهٔ ذخیره است.');
        });
      }}>
        <h2>{mode === 'login' ? 'ورود به افسان' : 'آغاز یک جهان تازه'}</h2>
        <label>ایمیل<input required type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)}/></label>
        {mode === 'register' && <label>نام نمایشی<input required maxLength={160} value={name} onChange={event => setName(event.target.value)}/></label>}
        <label>رمز عبور<input required type="password" minLength={mode === 'register' ? 12 : 1} maxLength={128}
          autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          value={password} onChange={event => setPassword(event.target.value)}/></label>
        {mode === 'register' && <small>حداقل ۱۲ نویسه</small>}
        <button className="primary-button" disabled={busy}>{busy ? 'لطفاً صبر کنید…' : mode === 'login' ? 'ورود' : 'ساخت حساب'}</button>
        <button type="button" className="secondary-button" onClick={() => {
          setMode(mode === 'login' ? 'register' : 'login');
          setMessage('');
        }}>{mode === 'login' ? 'حساب ندارم' : 'حساب دارم'}</button>
      </form> : <>
        <h2>{workspace ? 'حساب کاربری' : 'نقشه‌های من'}</h2>
        <p>{account.plan?.nameFa} · حداکثر {account.plan?.maxMaps.toLocaleString('fa-IR')} نقشه</p>
        {!workspace && <>
          <div className="account-actions">
            <button disabled={busy} onClick={() => void saveCurrent()}>ذخیره</button>
            <button disabled={busy} onClick={() => void saveCurrent(true)}>ذخیرهٔ نسخهٔ تازه</button>
            <button disabled={busy} onClick={() => void run(refresh)}>تازه‌سازی</button>
          </div>
          <ul className="saved-maps">{maps.map(map => <li key={map.id}>
            <span>{map.title}{map.id === account.mapId ? ' ✓' : ''}</span>
            <button disabled={busy} onClick={() => void openSavedMap(map)}>باز کردن</button>
            <button disabled={busy} onClick={() => void deleteSavedMap(map)}>حذف</button>
          </li>)}</ul>
        </>}
        <button disabled={busy} className="secondary-button" onClick={() => {
          account.logout();
          setMaps([]);
          setMessage('از حساب خارج شدید. نقشهٔ جاری روی بوم باقی ماند.');
        }}>خروج</button>
      </>}
      <p role="status">{message}</p>
      <small>ورود در این مرورگر نگه داشته می‌شود تا خارج شوید یا توکن منقضی شود.</small>
    </dialog>
    {!open && message && <span className="save-message" role="status">{message}</span>}
  </div>;
}
