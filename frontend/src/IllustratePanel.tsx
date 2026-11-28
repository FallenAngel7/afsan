import { saveMap, useAccount } from './account';
import { useActionDialog } from './ActionDialog';
import {
  createIllustration, deleteIllustration, downloadBlob, fetchIllustrationFile, fetchIllustrationOptions,
  fetchIllustrationStatus, fetchIllustrations, forgetIllustration, illustrationFileName, illustrationObjectUrl,
  illustrationStyles, IllustrationRequestError, rememberIllustration, selectedIllustration,
  type IllustrationOptions, type IllustrationProvider, type IllustrationRecord, type IllustrationStyle,
  type ProviderOption,
} from './illustrate';
import { useEditor } from './store';
import { Download, Expand, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';

const styleName = (style: string) => illustrationStyles.find(item => item.id === style)?.name ?? style;
const providerNames: Record<string, string> = { openai: 'OpenAI', gemini: 'Gemini', grok: 'Grok' };
const providerName = (provider: string) => providerNames[provider] ?? provider;
const fa = (value: number) => value.toLocaleString('fa-IR');
const fallbackProviders: ProviderOption[] = [
  { id: 'openai', nameFa: 'OpenAI', ready: false },
  { id: 'gemini', nameFa: 'Gemini', ready: false },
  { id: 'grok', nameFa: 'Grok', ready: false },
];

type Lightbox = { src: string; alt: string; label?: string };
type PanelProps = {
  capture: () => Promise<Blob>;
  open: boolean;
  onClose: () => void;
  host: RefObject<HTMLDivElement|null>;
  expanded: boolean;
  visible: boolean;
  onExpand: (expanded:boolean) => void;
  restoreFocus: RefObject<HTMLButtonElement|null>;
};

export default function IllustratePanel({ capture, open, onClose, host, expanded, visible, onExpand, restoreFocus }: PanelProps) {
  const account = useAccount();
  const ask = useActionDialog();
  const viewer = useRef<HTMLElement>(null);
  const returnButton = useRef<HTMLButtonElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const active = useRef(true);
  const galleryRequest = useRef(0);
  const lightboxDialog = useRef<HTMLDialogElement>(null);
  const previewUrl = useRef<string | null>(null);
  const thumbsRef = useRef<Record<string, string>>({});
  const [style, setStyle] = useState<IllustrationStyle>('atlas');
  const [provider, setProvider] = useState<IllustrationProvider>('openai');
  const [options, setOptions] = useState<IllustrationOptions | null>(null);
  const [providers, setProviders] = useState<ProviderOption[]>(fallbackProviders);
  const [dailyLimit, setDailyLimit] = useState(8);
  const [savedGallery, setGallery] = useState<{mapId:string;items:IllustrationRecord[]}|null>(null);
  const gallery=savedGallery?.mapId===account.mapId?savedGallery?.items??[]:[];
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<{ id: string; mapId: string; url: string; contentType: string; label: string } | null>(null);
  const [lightbox, setLightbox] = useState<Lightbox | null>(null);
  const [busy, setBusy] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    active.current=true;
    return () => {
      active.current=false;
      galleryRequest.current++;
      if(previewUrl.current)URL.revokeObjectURL(previewUrl.current);
      for(const url of Object.values(thumbsRef.current))URL.revokeObjectURL(url);
      previewUrl.current=null;
      thumbsRef.current={};
      onExpand(false);
    };
  }, [onExpand]);

  function closeViewer() {
    if(viewer.current&&document.fullscreenElement===viewer.current)void document.exitFullscreen().catch(()=>{});
    if (account.user && account.mapId) forgetIllustration(account.user.id, account.mapId);
    onExpand(false);
    requestAnimationFrame(()=>(open?expandButton.current:restoreFocus.current)?.focus());
  }

  useEffect(() => {
    const sync=()=>setFullscreen(!!viewer.current&&document.fullscreenElement===viewer.current);
    document.addEventListener('fullscreenchange',sync);
    return()=>document.removeEventListener('fullscreenchange',sync);
  }, []);

  useEffect(() => {
    if(!visible||!expanded||!preview)return;
    returnButton.current?.focus();
    const cancel=(event:KeyboardEvent)=>{
      if(event.key==='Escape'&&!document.fullscreenElement&&!document.querySelector('dialog[open]')){
        event.preventDefault();
        closeViewer();
      }
    };
    window.addEventListener('keydown',cancel);
    return()=>window.removeEventListener('keydown',cancel);
  }, [visible,expanded,preview,open]);

  useEffect(() => {
    if(preview&&preview.mapId!==account.mapId){
      if(previewUrl.current)URL.revokeObjectURL(previewUrl.current);
      previewUrl.current=null;
      setPreview(null);
      onExpand(false);
    }
  }, [account.mapId,preview,onExpand]);

  useEffect(() => {
    const { mapId, token } = account;
    const ownerId = account.user?.id;
    if (!mapId || !token || !ownerId) return;
    const selection = selectedIllustration(ownerId, mapId);
    if (!selection) return;
    const controller = new AbortController();
    const start = window.setTimeout(() => {
      void fetchIllustrationFile(selection.id, controller.signal).then(blob => {
        if (controller.signal.aborted || !sameMap(mapId, token) ||
            selectedIllustration(ownerId, mapId)?.id !== selection.id) return;
        if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
        const url = URL.createObjectURL(blob);
        previewUrl.current = url;
        setPreview({ ...selection, mapId, url, contentType: blob.type || selection.contentType });
        onExpand(true);
      }).catch(error => {
        if (controller.signal.aborted || !sameMap(mapId, token) ||
            selectedIllustration(ownerId, mapId)?.id !== selection.id) return;
        if (error instanceof IllustrationRequestError && error.status === 404) forgetIllustration(ownerId, mapId);
      });
    }, 0);
    return () => { window.clearTimeout(start); controller.abort(); };
  }, [account.mapId, account.token, account.user?.id, onExpand]);

  useEffect(() => {
    if(open && visible)void refresh();
  }, [open,visible,account.mapId,account.token]);

  useEffect(() => {
    const node = lightboxDialog.current;
    if (!node) return;
    if (lightbox) {
      if (!node.open) node.showModal();
    } else if (node.open) {
      node.close();
    }
  }, [lightbox]);

  function showUrl(item:IllustrationRecord, mapId:string, url:string, contentType:string) {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = url;
    const next = {id:item.id,mapId,url,contentType,label:styleName(item.style)+' · '+providerName(item.provider)};
    setPreview(next);
    viewIllustration(next);
  }

  function viewIllustration(selection: NonNullable<typeof preview>) {
    const current = useAccount.getState();
    if (current.user && current.mapId === selection.mapId)
      rememberIllustration(current.user.id, current.mapId, selection);
    onExpand(true);
  }

  function adoptProviders(next: ProviderOption[]) {
    setProviders(next);
    setProvider(current => next.some(item => item.id === current && item.ready)
      ? current
      : next.find(item => item.ready)?.id ?? current);
  }

  function sameMap(mapId:string|null, token:string|null) {
    const current=useAccount.getState();
    return active.current&&current.mapId===mapId&&current.token===token;
  }

  async function loadGallery(mapId:string|null,token:string|null) {
    const request=++galleryRequest.current;
    if(!mapId||!token){
      setGallery(null);
      return;
    }
    try {
      const items=await fetchIllustrations(mapId);
      if(request!==galleryRequest.current||!sameMap(mapId,token))return;
      setGallery({mapId,items});
      const keep=new Set(items.map(item=>item.id));
      for(const [id,url] of Object.entries(thumbsRef.current)){
        if(!keep.has(id)){
          URL.revokeObjectURL(url);
          delete thumbsRef.current[id];
        }
      }
      setThumbs({...thumbsRef.current});
      const missing=items.slice(0,12).filter(item=>!thumbsRef.current[item.id]);
      await Promise.all(missing.map(async item=>{
        try {
          const blob=await fetchIllustrationFile(item.id);
          if(request!==galleryRequest.current||!sameMap(mapId,token)||thumbsRef.current[item.id])return;
          thumbsRef.current[item.id]=URL.createObjectURL(blob);
          setThumbs({...thumbsRef.current});
        } catch { /* Stored images can still be opened individually. */ }
      }));
    } catch { /* Opening the panel again retries loading the gallery. */ }
  }

  async function refresh() {
    const {mapId,token}=useAccount.getState();
    void loadGallery(mapId,token);
    try {
      const next=token?await fetchIllustrationOptions():await fetchIllustrationStatus();
      if(!sameMap(mapId,token))return;
      setOptions('usedToday' in next?next as IllustrationOptions:null);
      setDailyLimit(next.dailyLimit);
      adoptProviders(next.providers);
    } catch (error) {
      if(!sameMap(mapId,token))return;
      setOptions(null);
      setProviders(fallbackProviders);
      setMessage(error instanceof Error?error.message:'سرویس نگاره در دسترس نیست.');
    }
  }

  async function generate() {
    const {token}=useAccount.getState();
    if(!token||busy)return;
    setBusy(true);
    setMessage('نقشه ذخیره می‌شود…');
    try {
      const image=await capture();
      if(!active.current||useAccount.getState().token!==token)return;
      const saved=await saveMap();
      if(!sameMap(saved.id,token))return;
      setMessage('نگاره در حال کشیده شدن است…');
      const result=await createIllustration(saved.id,image,provider,style);
      if(!sameMap(saved.id,token))return;
      showUrl(result,saved.id,illustrationObjectUrl(result.imageBase64,result.contentType),result.contentType);
      setMessage('نگاره در گالری این نقشه ذخیره شد.');
      void refresh();
    } catch (error) {
      if(active.current)setMessage(error instanceof Error?error.message:'ساخت نگاره ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  async function openStored(item: IllustrationRecord) {
    const {mapId,token}=useAccount.getState();
    if(!mapId||!token)return;
    setBusy(true);
    setMessage('');
    try {
      const blob=await fetchIllustrationFile(item.id);
      if(!sameMap(mapId,token))return;
      if(!thumbsRef.current[item.id]){
        thumbsRef.current[item.id]=URL.createObjectURL(blob);
        setThumbs({...thumbsRef.current});
      }
      showUrl(item,mapId,URL.createObjectURL(blob),blob.type||item.contentType);
    } catch (error) {
      setMessage(error instanceof Error?error.message:'نمایش نگاره ناموفق بود.');
    } finally { setBusy(false); }
  }

  function downloadPreview() {
    if(!preview)return;
    const link=document.createElement('a');
    link.href=preview.url;
    link.download=illustrationFileName(useEditor.getState().document.title,preview.contentType);
    link.click();
  }

  async function downloadStored(item: IllustrationRecord) {
    setBusy(true);
    setMessage('');
    try {
      const blob = await fetchIllustrationFile(item.id);
      downloadBlob(blob, illustrationFileName(useEditor.getState().document.title, blob.type || item.contentType));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'دانلود نگاره ناموفق بود.');
    } finally { setBusy(false); }
  }

  async function remove(item: IllustrationRecord) {
    if (!await ask({
      title: 'حذف نگاره',
      message: 'این نگاره از گنجینهٔ نقشه حذف می‌شود.',
      actionLabel: 'حذف نگاره',
      destructive: true,
    })) return;
    const current = useAccount.getState();
    if (!active.current || current.mapId !== account.mapId || current.token !== account.token) return;
    setBusy(true);
    setMessage('');
    try {
      await deleteIllustration(item.id);
      if (current.user && current.mapId && selectedIllustration(current.user.id, current.mapId)?.id === item.id)
        forgetIllustration(current.user.id, current.mapId);
      if (preview?.id === item.id) {
        if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
        previewUrl.current = null;
        setPreview(null);
        onExpand(false);
      }
      const thumb = thumbsRef.current[item.id];
      if (thumb) {
        URL.revokeObjectURL(thumb);
        delete thumbsRef.current[item.id];
        setThumbs({ ...thumbsRef.current });
      }
      galleryRequest.current++;
      setGallery(current => current&&{...current,items:current.items.filter(entry => entry.id !== item.id)});
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'حذف نگاره ناموفق بود.');
    } finally { setBusy(false); }
  }

  const selected = providers.find(item => item.id === provider);
  const remaining = options ? Math.max(0, options.dailyLimit - options.usedToday) : null;
  const blockReason = !account.token
    ? 'از دکمهٔ حساب وارد شوید، سپس ساخت نگاره فعال می‌شود.'
    : busy
      ? ''
      : !selected?.ready
        ? 'این سرویس روی سرور کلید ندارد یا API در دسترس نیست.'
        : remaining === 0
          ? 'سقف نگاره‌های ۲۴ ساعت اخیر پر شده است.'
          : '';
  const blocked = busy || !!blockReason;
  const selectedStyle = illustrationStyles.find(item => item.id === style);

  return <>
    <aside id="studio-illustration" className="inspector illustrate-panel" aria-labelledby="illustrate-title" aria-busy={busy} hidden={!open}>
      <div className="inspector-heading">
        <Sparkles size={16}/><h2 id="illustrate-title">نگاره</h2>
        <button className="icon-button" aria-label="بستن نگاره" onClick={onClose}><X size={17}/></button>
      </div>
      <div className="illustrate-body">
        {preview && <figure className="illustration-result">
          <button ref={expandButton} type="button" className="result-frame" onClick={()=>viewIllustration(preview)}>
            <img src={preview.url} alt="نگارهٔ نقشه"/>
            <span><Expand size={14}/> نمایش روی بوم</span>
          </button>
          <figcaption>{preview.label}</figcaption>
          <button className="secondary-button" type="button" onClick={downloadPreview}><Download size={15}/> دانلود نگاره</button>
        </figure>}
        {message && <p className="illustrate-status" role="status">{message}</p>}
        {blockReason && <p className="illustrate-hint">{blockReason}</p>}

        <section className="illustrate-section">
          <div className="illustrate-section-head">
            <h3>سبک مرجع</h3>
            <small>برای تمام‌صفحه، روی گوشهٔ نمونه بزنید</small>
          </div>
          <div className="style-choices" role="group" aria-label="سبک نگاره">
            {illustrationStyles.map(item =>
              <div key={item.id} className="style-card" data-selected={style === item.id}>
                <button type="button" className="style-pick" aria-pressed={style === item.id} onClick={() => setStyle(item.id)}>
                  <img src={item.sample} alt=""/>
                  <strong>{item.name}</strong>
                  <small>{item.blurb}</small>
                </button>
                <button
                  type="button"
                  className="style-expand"
                  aria-label={`نمایش تمام‌صفحهٔ ${item.name}`}
                  onClick={event => {
                    event.stopPropagation();
                    setLightbox({ src: item.sample, alt: item.name, label: item.blurb });
                  }}
                >
                  <Expand size={14}/>
                </button>
              </div>)}
          </div>
        </section>

        <section className="illustrate-section">
          <div className="illustrate-section-head">
            <h3>سرویس تصویر</h3>
            {selectedStyle && <small>سبک انتخابی: {selectedStyle.name}</small>}
          </div>
          <div className="provider-choices" role="group" aria-label="سرویس تصویر">
            {providers.map(item =>
              <button key={item.id} type="button" aria-pressed={provider === item.id} disabled={!item.ready}
                title={item.ready ? item.nameFa : 'کلید این سرویس روی سرور تنظیم نشده'}
                onClick={() => setProvider(item.id)}>{item.nameFa}</button>)}
          </div>
          {options
            ? <p className="illustrate-quota">{fa(remaining ?? 0)} نگاره از {fa(options.dailyLimit)} در ۲۴ ساعت اخیر مانده</p>
            : account.token ? null : <p className="illustrate-quota">سقف روزانه پس از ورود · {fa(dailyLimit)} نگاره در روز</p>}
        </section>

        <div className="illustrate-actions">
          <button className="primary-button" type="button" disabled={blocked} onClick={() => void generate()}>
            <Sparkles size={15}/> {busy ? 'در حال ساخت…' : 'ساخت نگاره'}
          </button>
        </div>

        <section className="illustrate-section illustration-gallery">
          <div className="illustrate-section-head">
            <h3>گالری نگاره‌ها</h3>
            <small>{gallery.length ? `${fa(gallery.length)} نگاره برای این نقشه` : 'هنوز نگاره‌ای ساخته نشده'}</small>
          </div>
          {gallery.length > 0
            ? <ul className="gallery-grid">
              {gallery.map(item => {
                const thumb=thumbs[item.id];
                return <li key={item.id} className="gallery-card">
                  <button type="button" className="gallery-thumb" aria-label={styleName(item.style)} aria-pressed={preview?.id===item.id} disabled={busy} onClick={() => void openStored(item)}>
                    {thumb
                      ? <img src={thumb} alt=""/>
                      : <span className="gallery-placeholder"><Sparkles size={18}/></span>}
                  </button>
                  <div className="gallery-meta">
                    <strong>{styleName(item.style)}</strong>
                    <small>{providerName(item.provider)} · {new Date(item.createdAt).toLocaleString('fa-IR')}</small>
                  </div>
                  <div className="gallery-tools">
                    <button type="button" className="gallery-tool" disabled={busy} aria-label="دانلود" title="دانلود" onClick={() => void downloadStored(item)}><Download size={14}/></button>
                    <button type="button" className="gallery-tool" disabled={busy} aria-label="حذف" title="حذف" onClick={() => void remove(item)}><Trash2 size={14}/></button>
                  </div>
                </li>;
              })}
            </ul>
            : <div className="gallery-empty">پس از ساخت، نگاره‌ها اینجا جمع می‌شوند.</div>}
        </section>

      </div>
    </aside>
    {visible&&expanded&&preview&&host.current&&createPortal(
      <section ref={viewer} className="illustration-viewer" aria-label="پیش‌نمایش نگاره روی بوم">
        <header className="illustration-viewer-bar">
          <button ref={returnButton} className="secondary-button" type="button" onClick={closeViewer}>بازگشت به بوم</button>
          <span>{preview.label}</span>
          <button className="icon-button" type="button" aria-label="دانلود نگارهٔ نمایش‌داده‌شده" onClick={downloadPreview}><Download size={17}/></button>
          {document.fullscreenEnabled&&<button className="icon-button" type="button"
            aria-label={fullscreen?'خروج از تمام‌صفحه':'تمام‌صفحهٔ مرورگر'} onClick={()=>{
            if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
            else void viewer.current?.requestFullscreen().catch(()=>{});
          }}><Expand size={17}/></button>}
        </header>
        <img src={preview.url} alt="نگارهٔ نقشه در اندازهٔ بزرگ"/>
      </section>,host.current)}
    <dialog
      ref={lightboxDialog}
      className="illustrate-lightbox"
      aria-label="نمایش تمام‌صفحه"
      onClose={() => setLightbox(null)}
      onClick={event => { if (event.target === event.currentTarget) setLightbox(null); }}
    >
      {lightbox && <>
        <button type="button" className="icon-button lightbox-close" aria-label="بستن" onClick={() => setLightbox(null)}><X size={18}/></button>
        <figure>
          <img src={lightbox.src} alt={lightbox.alt}/>
          {(lightbox.label || lightbox.alt) && <figcaption>{lightbox.label ?? lightbox.alt}</figcaption>}
        </figure>
      </>}
    </dialog>
  </>;
}

